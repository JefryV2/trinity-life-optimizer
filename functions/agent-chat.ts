/**
 * Nhost Function: POST /v1/agent-chat
 *
 * A small text proxy for the Auxo marketing swarm. The Gemini key stays in
 * Nhost (same GEMINI_API_KEY as meal-vision). The dashboard calls this
 * endpoint instead of Google directly, so no key ever ships to a browser.
 *
 * Nhost environment:
 *   GEMINI_API_KEY                 required (same as meal-vision)
 *   GEMINI_MODEL                   default gemini-2.5-flash
 *   MARKETING_SWARM_SECRET          optional shared secret; if set, callers
 *                                  must send it in the X-Marketing-Secret
 *                                  header. Unset = open (dev only).
 *
 * Request:  { "system": "...", "instruction": "...", "model": "..." }
 * Response: { "text": "..." }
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
  end: () => void;
};

const header = (req: RequestLike, name: string) => {
  const value = req.headers[name] ?? req.headers[name.toLowerCase()];
  return Array.isArray(value) ? value[0] : value;
};

const jsonRes = (res: ResponseLike, status: number, body: unknown) => {
  res.status(status).set('content-type', 'application/json');
  res.json(body);
};

const DEFAULT_MODEL = 'gemini-3.5-flash-lite';

export default async function handler(req: RequestLike, res: ResponseLike) {
  res.set('access-control-allow-origin', '*');
  res.set('access-control-allow-headers', 'authorization, content-type, x-marketing-secret');
  res.set('access-control-allow-methods', 'POST, OPTIONS');

  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }
  if (req.method !== 'POST') {
    jsonRes(res, 405, { error: 'method_not_allowed' });
    return;
  }

  const secret = process.env.MARKETING_SWARM_SECRET?.trim();
  if (secret) {
    const provided = header(req, 'x-marketing-secret')?.trim();
    if (provided !== secret) {
      jsonRes(res, 401, { error: 'unauthorized', message: 'Missing or wrong marketing secret.' });
      return;
    }
  }

  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key) {
    jsonRes(res, 503, { error: 'missing_key', message: 'GEMINI_API_KEY is not configured in Nhost.' });
    return;
  }

  const body = (req.body ?? {}) as { system?: unknown; instruction?: unknown; model?: unknown };
  const system = typeof body.system === 'string' ? body.system.trim() : '';
  const instruction = typeof body.instruction === 'string' ? body.instruction.trim() : '';
  if (!instruction) {
    jsonRes(res, 400, { error: 'missing_instruction', message: 'An instruction is required.' });
    return;
  }

  const model = (typeof body.model === 'string' && body.model.trim()) || process.env.GEMINI_MODEL?.trim() || DEFAULT_MODEL;

  let response: Response;
  try {
    response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-goog-api-key': key,
        },
        body: JSON.stringify({
          systemInstruction: system ? { parts: [{ text: system }] } : undefined,
          contents: [{ role: 'user', parts: [{ text: instruction }] }],
          generationConfig: { temperature: 1.0, topP: 0.95, maxOutputTokens: 400 },
        }),
        signal: AbortSignal.timeout(8_000),
      },
    );
  } catch (error) {
    const name = (error as { name?: string })?.name;
    const code = name === 'TimeoutError' || name === 'AbortError' ? 'timeout' : 'network';
    jsonRes(res, 503, { error: code, message: 'Could not reach Gemini.' });
    return;
  }

  if (!response.ok) {
    const text = await response.text().catch(() => '');
    jsonRes(res, 502, { error: 'provider', message: `Gemini returned ${response.status}`, detail: text.slice(0, 300) });
    return;
  }

  const payload = (await response.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  const text = (payload?.candidates?.[0]?.content?.parts || [])
    .map((p) => p.text ?? '')
    .join(' ')
    .trim()
    .replace(/\*\*/g, '')
    .replace(/^#{1,6}\s*/gm, '')
    .replace(/\s+/g, ' ')
    .slice(0, 900);

  if (!text) {
    jsonRes(res, 502, { error: 'empty', message: 'Gemini returned no text.' });
    return;
  }

  jsonRes(res, 200, { text });
}
