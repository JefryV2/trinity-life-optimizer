import * as Speech from "expo-speech";
import { getTotalMemorySync } from "react-native-device-info";
import {
  AudioContext,
  decodePCMInBase64,
  type AudioBuffer,
  type AudioBufferSourceNode,
} from "react-native-audio-api";
import {
  createKokoroTextToSpeech,
  download,
  models,
  type KokoroTextToSpeech,
} from "react-native-executorch";

import { isDemoMode } from "@/lib/demo/demo-mode";
import { getNhost, getStoredSession } from "@/lib/nhost";

import {
  cleanForSpeech,
  pcmFromAudioContent,
  splitSpeechChunks,
} from "./voice-speech";

/**
 * Auxo's voice.
 *
 * Kokoro-82M with the Bella voice is the default: it is warm, natural, and
 * runs on-device with no per-reply cost. Google Chirp 3 HD remains the fallback
 * while the model is downloading (or if the device cannot run it), proxied
 * through the Nhost `tts` function so the provider key never reaches the
 * bundle. The platform voice is the last resort so the assistant is never mute.
 */
const KOKORO_VOICE = "af_bella" as const;
const KOKORO_MODEL = {
  ...models.textToSpeech.KOKORO.EN_US.DEFAULT,
  // The installed executorch preset only lists Heart/River/Sarah. Bella is the
  // same Apache-2.0 Kokoro voice tensor from the kokoro-js release, pinned so a
  // package update cannot silently change how Auxo sounds.
  voices: {
    [KOKORO_VOICE]:
      "https://cdn.jsdelivr.net/npm/kokoro-js@1.2.1/voices/af_bella.bin",
  },
} as const;
const KOKORO_SPEED = 1;
// Kokoro needs roughly a gigabyte of headroom while it synthesizes. On a very
// small device the cloud voice is a safer fallback than a native out-of-memory
// crash, which JS cannot catch.
const KOKORO_MIN_DEVICE_MEMORY = 3 * 1024 * 1024 * 1024;

const CLOUD_VOICE = "en-US-Chirp3-HD-Achernar";
const CLOUD_SAMPLE_RATE = 24000;
const CLOUD_TIMEOUT_MS = 9000;
const CLOUD_CACHE_LIMIT = 24;

type Runner = KokoroTextToSpeech<typeof KOKORO_VOICE>;

let runner: Runner | null = null;
let runnerPromise: Promise<Runner | null> | null = null;
let progressListener: ((progress: number) => void) | null = null;
let audioContext: AudioContext | null = null;
let sourceNode: AudioBufferSourceNode | null = null;
let speechId = 0;
let cloudAbort: AbortController | null = null;
let cloudDisabled = false;

const cloudCache = new Map<string, AudioBuffer>();

export type VoiceEngine = "cloud" | "natural" | "system";

const context = () => {
  if (!audioContext) audioContext = new AudioContext();
  return audioContext;
};

const concat = (chunks: Float32Array[]) => {
  const length = chunks.reduce((total, chunk) => total + chunk.length, 0);
  const samples = new Float32Array(length);
  let offset = 0;
  for (const chunk of chunks) {
    samples.set(chunk, offset);
    offset += chunk.length;
  }
  return samples;
};

const playBuffer = (buffer: AudioBuffer, id: number) =>
  new Promise<void>((resolve, reject) => {
    if (id !== speechId) {
      resolve();
      return;
    }
    try {
      const ctx = context();
      void ctx.resume();
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(ctx.destination);
      sourceNode = source;

      let settled = false;
      const finish = () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        if (sourceNode === source) sourceNode = null;
        resolve();
      };
      const timer = setTimeout(finish, buffer.duration * 1000 + 1500);
      source.onended = finish;
      source.start();
    } catch (error) {
      reject(error);
    }
  });

const playSamples = (samples: Float32Array, sampleRate: number, id: number) => {
  const ctx = context();
  const buffer = ctx.createBuffer(1, samples.length, sampleRate);
  buffer.copyToChannel(new Float32Array(samples), 0, 0);
  return playBuffer(buffer, id);
};

const speakWithSystem = (text: string) =>
  new Promise<void>((resolve, reject) => {
    Speech.stop();
    Speech.speak(text, {
      language: "en-US",
      rate: 0.98,
      pitch: 1.02,
      onDone: () => resolve(),
      onStopped: () => resolve(),
      onError: (error) => reject(error),
    });
  });

const speakWithKokoro = async (text: string, id: number) => {
  const voice = await ensureRunner();
  if (!voice) throw new Error("Natural voice is not available yet.");
  if (id !== speechId) return;

  const chunks: Float32Array[] = [];
  let sampleRate = 24000;

  for await (const chunk of voice.synthesize(text, {
    voice: KOKORO_VOICE,
    speed: KOKORO_SPEED,
  })) {
    if (id !== speechId) {
      voice.synthesizeStop();
      return;
    }
    sampleRate = chunk.sampleRate;
    chunks.push(chunk.audio);
  }

  if (id !== speechId || chunks.length === 0) return;
  await playSamples(concat(chunks), sampleRate, id);
};

const ensureRunner = () => {
  if (runner) return Promise.resolve(runner);
  if (!runnerPromise) {
    runnerPromise = (async () => {
      try {
        const deviceMemory = getTotalMemorySync();
        if (deviceMemory > 0 && deviceMemory < KOKORO_MIN_DEVICE_MEMORY) {
          return null;
        }
        const local = await download(KOKORO_MODEL, {
          onProgress: (progress) => {
            progressListener?.(progress);
          },
        });
        const created = await createKokoroTextToSpeech(local);
        runner = created;
        progressListener?.(1);
        return created;
      } catch {
        // Missing native module, no network, or a device that cannot run the
        // model. The caller falls back to the system voice.
        return null;
      } finally {
        runnerPromise = null;
      }
    })();
  }
  return runnerPromise;
};

const cloudEndpoint = () => {
  const configured = process.env.EXPO_PUBLIC_TTS_ENDPOINT?.trim();
  if (configured) return configured;
  const subdomain = process.env.EXPO_PUBLIC_NHOST_SUBDOMAIN;
  const region = process.env.EXPO_PUBLIC_NHOST_REGION;
  if (!subdomain || !region) return null;
  return `https://${subdomain}.functions.${region}.nhost.run/v1/tts`;
};

const accessToken = () => {
  try {
    return (
      getNhost().sessionStorage.get()?.accessToken ??
      getStoredSession()?.accessToken ??
      null
    );
  } catch {
    return getStoredSession()?.accessToken ?? null;
  }
};

export const isCloudVoiceConfigured = () =>
  !cloudDisabled && !isDemoMode() && Boolean(cloudEndpoint());

type CloudFailureCode = "auth" | "config" | "limit" | "network" | "provider";

class CloudVoiceError extends Error {
  readonly code: CloudFailureCode;
  readonly remaining: string;

  constructor(code: CloudFailureCode, message: string, remaining = "") {
    super(message);
    this.name = "CloudVoiceError";
    this.code = code;
    this.remaining = remaining;
  }
}

const requestCloudChunk = async (text: string, controller: AbortController) => {
  const endpoint = cloudEndpoint();
  const token = accessToken();
  if (!endpoint)
    throw new CloudVoiceError("config", "Natural voice is not configured.");
  if (!token)
    throw new CloudVoiceError("auth", "Sign in to use the natural voice.");

  // A sentence should arrive in well under a second. If the provider hangs,
  // fall back instead of leaving the voice pill stuck in 'speaking'.
  const timer = setTimeout(() => controller.abort(), CLOUD_TIMEOUT_MS);
  let response: Response;
  try {
    response = await fetch(endpoint, {
      method: "POST",
      headers: {
        accept: "application/json",
        "content-type": "application/json",
        authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ text, voice: CLOUD_VOICE }),
      signal: controller.signal,
    });
  } catch {
    if (controller.signal.aborted) {
      throw new CloudVoiceError("network", "Natural voice took too long.");
    }
    throw new CloudVoiceError("network", "Natural voice could not be reached.");
  } finally {
    clearTimeout(timer);
  }

  if (!response.ok) {
    const payload = (await response.json().catch(() => null)) as {
      message?: unknown;
      code?: unknown;
    } | null;
    const message =
      typeof payload?.message === "string"
        ? payload.message
        : "Natural voice is unavailable.";

    if (response.status === 401) {
      throw new CloudVoiceError("auth", message);
    }
    if (response.status === 429) {
      cloudDisabled = true;
      throw new CloudVoiceError("limit", message);
    }
    if (response.status === 404 || response.status === 503) {
      cloudDisabled = true;
      throw new CloudVoiceError("config", message);
    }
    throw new CloudVoiceError("provider", message);
  }

  const payload = (await response.json()) as {
    audioContent?: unknown;
    sampleRate?: unknown;
  };
  if (typeof payload.audioContent !== "string" || !payload.audioContent) {
    throw new CloudVoiceError("provider", "Natural voice returned no audio.");
  }

  return {
    audioContent: payload.audioContent,
    sampleRate:
      typeof payload.sampleRate === "number" && payload.sampleRate > 0
        ? payload.sampleRate
        : CLOUD_SAMPLE_RATE,
  };
};

const loadCloudChunk = async (text: string, controller: AbortController) => {
  const cached = cloudCache.get(text);
  if (cached) return cached;

  const payload = await requestCloudChunk(text, controller);
  const pcm = pcmFromAudioContent(payload.audioContent, payload.sampleRate);
  const buffer = await decodePCMInBase64(
    pcm.base64,
    pcm.sampleRate,
    pcm.channels,
    true,
  );

  if (cloudCache.size >= CLOUD_CACHE_LIMIT) {
    const oldest = cloudCache.keys().next().value;
    if (oldest) cloudCache.delete(oldest);
  }
  cloudCache.set(text, buffer);
  return buffer;
};

const speakWithCloud = async (text: string, id: number) => {
  const chunks = splitSpeechChunks(text);
  if (!chunks.length) return;

  const controller = new AbortController();
  cloudAbort = controller;
  let played = 0;

  let next = loadCloudChunk(chunks[0]!, controller);
  next.catch(() => undefined);

  try {
    for (let index = 0; index < chunks.length; index += 1) {
      const buffer = await next;
      if (id !== speechId) return;

      if (index + 1 < chunks.length) {
        next = loadCloudChunk(chunks[index + 1]!, controller);
        next.catch(() => undefined);
      }

      await playBuffer(buffer, id);
      if (id !== speechId) return;
      played = index + 1;
    }
  } catch (error) {
    if (id !== speechId) return;
    const remaining = chunks.slice(played).join(" ");
    if (error instanceof CloudVoiceError) {
      throw new CloudVoiceError(error.code, error.message, remaining);
    }
    throw new CloudVoiceError(
      "network",
      "Natural voice could not be reached.",
      remaining,
    );
  } finally {
    if (cloudAbort === controller) cloudAbort = null;
  }
};

/**
 * Download and warm the natural voice. Safe to call repeatedly. Resolves false
 * when the device cannot run Kokoro, in which case the system voice is used.
 */
export const preloadNaturalVoice = async (
  onProgress?: (progress: number) => void,
) => {
  if (onProgress) progressListener = onProgress;
  if (runner) return true;
  const created = await ensureRunner();
  return Boolean(created);
};

export const isNaturalVoiceReady = () => Boolean(runner);

export const warmVoicePlayback = () => {
  try {
    const ctx = context();
    void ctx.resume();
  } catch {
    // Audio is unavailable; speakVoice will use the platform voice.
  }
};

const haltPlayback = () => {
  try {
    cloudAbort?.abort();
  } catch {
    // Controller may already be aborted.
  }
  cloudAbort = null;
  try {
    runner?.synthesizeStop();
  } catch {
    // Runner may already be disposed.
  }
  try {
    sourceNode?.stop();
  } catch {
    // Source may already have ended.
  }
  sourceNode = null;
  void Speech.stop();
};

/**
 * Speak a response. Resolves after playback finishes (or after switching to the
 * fallback). Stopping bumps the generation so no stale callback can close a
 * newer pill.
 */
export const speakVoice = async (
  text: string,
  handlers?: {
    onEngine?: (engine: VoiceEngine) => void;
    onDone?: () => void;
    onError?: () => void;
  },
) => {
  const spoken = cleanForSpeech(text);
  if (!spoken) {
    handlers?.onDone?.();
    return;
  }

  haltPlayback();
  const id = ++speechId;
  try {
    // Kokoro is the voice people chose, so it wins whenever it is loaded.
    // While the one-time model download is still running, Chirp keeps the
    // assistant natural instead of falling straight to the platform voice.
    if (runner) {
      handlers?.onEngine?.("natural");
      try {
        await speakWithKokoro(spoken, id);
        if (id === speechId) handlers?.onDone?.();
        return;
      } catch {
        if (id !== speechId) return;
        // Fall through to Chirp, then the platform voice.
      }
    }

    if (isCloudVoiceConfigured() && accessToken()) {
      handlers?.onEngine?.("cloud");
      try {
        await speakWithCloud(spoken, id);
        if (id === speechId) handlers?.onDone?.();
        return;
      } catch (error) {
        if (id !== speechId) return;
        const remaining =
          error instanceof CloudVoiceError ? error.remaining : spoken;

        if (runner && remaining) {
          handlers?.onEngine?.("natural");
          try {
            await speakWithKokoro(remaining, id);
            if (id === speechId) handlers?.onDone?.();
            return;
          } catch {
            // Fall through to the system voice.
          }
        }

        handlers?.onEngine?.("system");
        if (remaining) await speakWithSystem(remaining);
        if (id === speechId) handlers?.onDone?.();
        return;
      }
    }

    handlers?.onEngine?.("system");
    // Prepare Bella for the next reply without delaying this one.
    void preloadNaturalVoice();
    await speakWithSystem(spoken);
    if (id === speechId) handlers?.onDone?.();
  } catch {
    if (id === speechId) handlers?.onError?.();
  }
};

export const stopVoice = () => {
  speechId += 1;
  haltPlayback();
};
