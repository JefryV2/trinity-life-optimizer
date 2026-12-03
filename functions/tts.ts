// @ts-nocheck
// This file runs in the Nhost function runtime (Deno), not in the Vite/Node toolchain.
/**
 * Nhost Function: POST /v1/tts
 *
 * The Google Cloud Text-to-Speech key lives only in this server-side function.
 * The app sends one sentence-sized chunk plus the user's Nhost access token;
 * the function verifies the token, reserves a quota slot, asks Chirp 3 HD for
 * Achernar, and returns WAV-wrapped LINEAR16 as base64.
 *
 * Nhost environment:
 * GOOGLE_TTS_API_KEY required
 * GOOGLE_TTS_VOICE default en-US-Chirp3-HD-Achernar
 * TTS_DAILY_LIMIT default 200
 * TTS_MONTHLY_LIMIT default 2000
 * TTS_GLOBAL_DAILY_LIMIT default 2500
 * TTS_TIMEOUT_MS default 8000
 *
 * NHOST_* environment variables are injected automatically.
 */

type RequestLike = {
  method?: string;
  headers: Record<string, string | string[] | undefined>;
  body?: unknown;
};

type ResponseLike = {
  status: (code: number) => ResponseLike;
  set: (name: string, value: string) => ResponseLike;
  json: (body: unknown) => void;
};

type Usage = {
  allowed: boolean;
  reason: string | null;
  usedToday: number;
  remainingToday: number;
  usedMonth: number;
  remainingMonth: number;
  globalRemaining: number;
};

const FEATURE = "voice_tts";
const DEFAULT_VOICE = "en-US-Chirp3-HD-Achernar";
const DEFAULT_DAILY = 200;
const DEFAULT_MONTHLY = 2000;
const DEFAULT_GLOBAL = 2500;
const DEFAULT_TIMEOUT = 8000;
const MAX_TEXT = 700;

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

const intEnv = (name: string, fallback: number, min: number, max: number) => {
  const value = Number(process.env[name]);
  if (!Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, Math.round(value)));
};

const header = (req: RequestLike, name: string) => {
  const value = req.headers[name] ?? req.headers[name.toLowerCase()];
  return Array.isArray(value) ? value[0] : value;
};

const jsonRes = (res: ResponseLike, status: number, body: unknown) => {
  res.status(status).set("content-type", "application/json");
  res.json(body);
};

const authUser = async (req: RequestLike) => {
  const authorization = header(req, "authorization");
  if (!authorization?.startsWith("Bearer ")) return null;

  const token = authorization.slice(7).trim();
  if (!token) return null;

  const bases = [
    process.env.NHOST_AUTH_URL?.replace(/\/$/, ""),
    process.env.NHOST_SUBDOMAIN && process.env.NHOST_REGION
      ? `https://${process.env.NHOST_SUBDOMAIN}.auth.${process.env.NHOST_REGION}.nhost.run/v1/auth`
      : null,
    process.env.NHOST_SUBDOMAIN && process.env.NHOST_REGION
      ? `https://${process.env.NHOST_SUBDOMAIN}.auth.${process.env.NHOST_REGION}.nhost.run/v1`
      : null,
  ].filter(Boolean) as string[];

  for (const base of bases) {
    try {
      const response = await fetch(`${base}/user`, {
        headers: {
          authorization: `Bearer ${token}`,
          accept: "application/json",
        },
        signal: AbortSignal.timeout(3000),
      });
      if (!response.ok) continue;
      const payload = (await response.json()) as {
        id?: string;
        user?: { id?: string };
      };
      const id = payload.id ?? payload.user?.id;
      if (id && /^[0-9a-f-]{36}$/i.test(id)) return id;
    } catch {
      // Try the next auth URL shape.
    }
  }
  return null;
};

const hasuraBases = () => {
  const raw =
    process.env.NHOST_HASURA_URL ?? process.env.NHOST_GRAPHQL_URL ?? "";
  const internal = raw
    .replace(/\/v1\/graphql\/?$/, "")
    .replace(/\/v2\/query\/?$/, "")
    .replace(/\/v1\/?$/, "")
    .replace(/\/$/, "");
  const publicBase =
    process.env.NHOST_SUBDOMAIN && process.env.NHOST_REGION
      ? `https://${process.env.NHOST_SUBDOMAIN}.hasura.${process.env.NHOST_REGION}.nhost.run`
      : "";
  return [internal, publicBase].filter(Boolean);
};

const consumeQuota = async (
  userId: string,
  daily: number,
  monthly: number,
  globalDaily: number,
) => {
  const bases = hasuraBases();
  const secret = process.env.NHOST_ADMIN_SECRET;
  if (!bases.length || !secret)
    throw new Error("Hasura admin environment is missing.");

  const sql = `select public.consume_ai_scan('${userId}'::uuid, '${FEATURE}', ${daily}, ${monthly}, ${globalDaily})::text as usage`;
  for (const base of bases) {
    for (const path of ["/v2/query", "/v1/query"]) {
      try {
        const response = await fetch(`${base}${path}`, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "x-hasura-admin-secret": secret,
          },
          body: JSON.stringify({
            type: "run_sql",
            args: { source: "default", read_only: false, sql },
          }),
          signal: AbortSignal.timeout(4000),
        });
        if (!response.ok) continue;
        const payload = (await response.json()) as { result?: unknown[][] };
        const raw = payload.result?.[1]?.[0];
        if (typeof raw !== "string") continue;
        return JSON.parse(raw) as Usage;
      } catch {
        // Try the next transport.
      }
    }
  }
  throw new Error("Could not reserve the voice quota.");
};

export default async function handler(
  req: RequestLike,
  res: ResponseLike,
) {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (req.method !== "POST") {
    jsonRes(res, 405, { error: "method", message: "Use POST." });
    return;
  }

  try {
    const userId = await authUser(req);
    if (!userId) {
      jsonRes(res, 401, {
        error: "auth",
        message: "Sign in again to use the natural voice.",
      });
      return;
    }

    const body =
      typeof req.body === "string"
        ? (JSON.parse(req.body) as { text?: unknown })
        : (req.body as { text?: unknown } | undefined);
    const text =
      typeof body?.text === "string"
        ? body.text.replace(/\s+/g, " ").trim()
        : "";
    if (!text) {
      jsonRes(res, 400, { error: "input", message: "Text is required." });
      return;
    }
    if (text.length > MAX_TEXT) {
      jsonRes(res, 400, {
        error: "input",
        message: "Text is too long for one voice request.",
      });
      return;
    }

    const key = process.env.GOOGLE_TTS_API_KEY;
    if (!key) {
      jsonRes(res, 503, {
        error: "config",
        code: "provider_config",
        message: "Natural voice is not configured yet.",
      });
      return;
    }

    const daily = intEnv("TTS_DAILY_LIMIT", DEFAULT_DAILY, 1, 2000);
    const monthly = intEnv("TTS_MONTHLY_LIMIT", DEFAULT_MONTHLY, 1, 20000);
    const globalDaily = intEnv(
      "TTS_GLOBAL_DAILY_LIMIT",
      DEFAULT_GLOBAL,
      1,
      20000,
    );
    const usage = await consumeQuota(userId, daily, monthly, globalDaily);
    if (!usage.allowed) {
      jsonRes(res, 429, {
        error: "limit",
        code: usage.reason ?? "daily_limit",
        message:
          "The natural voice allowance is used up for now. The device voice still works.",
        usage,
      });
      return;
    }

    const voice = process.env.GOOGLE_TTS_VOICE?.trim() || DEFAULT_VOICE;
    const controller = new AbortController();
    const timer = setTimeout(
      () => controller.abort(),
      intEnv("TTS_TIMEOUT_MS", DEFAULT_TIMEOUT, 2000, 9000),
    );
    let provider: Response;
    try {
      provider = await fetch(
        "https://texttospeech.googleapis.com/v1/text:synthesize",
        {
          method: "POST",
          headers: {
            "content-type": "application/json",
            accept: "application/json",
            "x-goog-api-key": key,
          },
          body: JSON.stringify({
            input: { text },
            voice: { languageCode: "en-US", name: voice },
            audioConfig: {
              audioEncoding: "LINEAR16",
              sampleRateHertz: 24000,
              speakingRate: 0.98,
              pitch: 0,
            },
          }),
          signal: controller.signal,
        },
      );
    } catch {
      jsonRes(res, 502, {
        error: "provider",
        message:
          "The natural voice is taking too long. The device voice still works.",
      });
      return;
    } finally {
      clearTimeout(timer);
    }

    if (!provider.ok) {
      const detail = await provider.text().catch(() => "");
      console.error("Google TTS error", provider.status, detail.slice(0, 300));
      if (provider.status === 401 || provider.status === 403) {
        jsonRes(res, 503, {
          error: "config",
          code: "provider_config",
          message: "Natural voice is not configured correctly yet.",
        });
        return;
      }
      if (provider.status === 429) {
        jsonRes(res, 429, {
          error: "provider_busy",
          code: "provider_busy",
          message: "The natural voice is busy. The device voice still works.",
        });
        return;
      }
      jsonRes(res, 502, {
        error: "provider",
        message:
          "The natural voice could not speak just now. The device voice still works.",
      });
      return;
    }

    const payload = (await provider.json()) as { audioContent?: unknown };
    if (typeof payload.audioContent !== "string" || !payload.audioContent) {
      jsonRes(res, 502, {
        error: "provider",
        message: "The natural voice returned no audio.",
      });
      return;
    }

    jsonRes(res, 200, {
      audioContent: payload.audioContent,
      sampleRate: 24000,
      voice,
      usage,
    });
  } catch (error) {
    console.error(
      "TTS function error",
      error instanceof Error ? error.message : String(error),
    );
    jsonRes(res, 500, {
      error: "server",
      message:
        "Natural voice is unavailable right now. The device voice still works.",
    });
  }
}
