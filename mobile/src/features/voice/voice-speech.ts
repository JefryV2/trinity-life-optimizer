export const VOICE_CHUNK_CHARS = 220;

/** Spoken copy without shorthand a TTS engine would misread. */
export const cleanForSpeech = (text: string) =>
  text
    .replace(/[·•]/g, ", ")
    .replace(/[—–]/g, ", ")
    .replace(/\s+([,.;:!?])/g, "$1")
    .replace(/\s+/g, " ")
    .trim();

const splitLongPiece = (piece: string, max: number) => {
  const words = piece.split(" ");
  const parts: string[] = [];
  let current = "";
  for (const word of words) {
    if (!word) continue;
    if (current && current.length + 1 + word.length > max) {
      parts.push(current);
      current = word;
    } else {
      current = current ? `${current} ${word}` : word;
    }
  }
  if (current) parts.push(current);
  return parts;
};

/**
 * Split a reply into sentence-sized requests. The first clause can start
 * playing while the next is still being synthesized, so the assistant never
 * waits for a whole paragraph before it makes a sound.
 */
export const splitSpeechChunks = (text: string, max = VOICE_CHUNK_CHARS) => {
  const spoken = cleanForSpeech(text);
  if (!spoken) return [];

  const sentences = spoken.match(/[^.!?]+[.!?]+(?=\s|$)|[^.!?]+$/g) ?? [spoken];
  const chunks: string[] = [];
  let current = "";

  const push = (piece: string) => {
    const trimmed = piece.trim();
    if (trimmed) chunks.push(trimmed);
  };

  for (const raw of sentences) {
    const sentence = raw.trim();
    if (!sentence) continue;

    for (const piece of splitLongPiece(sentence, max)) {
      if (current && current.length + 1 + piece.length > max) {
        push(current);
        current = piece;
      } else {
        current = current ? `${current} ${piece}` : piece;
      }
    }
  }
  push(current);
  return chunks;
};

const bytesFromBase64 = (base64: string) => {
  const binary = globalThis.atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
};

const base64FromBytes = (bytes: Uint8Array) => {
  let binary = "";
  const step = 0x8000;
  for (let offset = 0; offset < bytes.length; offset += step) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + step));
  }
  return globalThis.btoa(binary);
};

const ascii = (bytes: Uint8Array, offset: number, length: number) => {
  let value = "";
  for (let i = 0; i < length; i += 1)
    value += String.fromCharCode(bytes[offset + i] ?? 0);
  return value;
};

const uint32 = (bytes: Uint8Array, offset: number) =>
  (bytes[offset] ?? 0) |
  ((bytes[offset + 1] ?? 0) << 8) |
  ((bytes[offset + 2] ?? 0) << 16) |
  ((bytes[offset + 3] ?? 0) << 24);

export interface PcmAudio {
  base64: string;
  sampleRate: number;
  channels: number;
}

/**
 * Google returns WAV-wrapped LINEAR16. Strip the RIFF header so the audio
 * engine can take headerless 16-bit PCM, which is the format it is fastest at.
 */
export const pcmFromAudioContent = (
  audioContent: string,
  fallbackSampleRate = 24000,
): PcmAudio => {
  const bytes = bytesFromBase64(audioContent);
  if (ascii(bytes, 0, 4) !== "RIFF" || ascii(bytes, 8, 4) !== "WAVE") {
    return {
      base64: audioContent,
      sampleRate: fallbackSampleRate,
      channels: 1,
    };
  }

  let offset = 12;
  let sampleRate = fallbackSampleRate;
  let channels = 1;
  while (offset + 8 <= bytes.length) {
    const id = ascii(bytes, offset, 4);
    const size = uint32(bytes, offset + 4);
    if (id === "fmt " && size >= 16 && offset + 24 <= bytes.length) {
      channels = Math.max(1, Math.min(2, bytes[offset + 10] ?? 1));
      const rate = uint32(bytes, offset + 12);
      if (rate > 0) sampleRate = rate;
    }
    if (id === "data") {
      const start = offset + 8;
      const end = Math.min(bytes.length, start + size);
      return {
        base64: base64FromBytes(bytes.subarray(start, end)),
        sampleRate,
        channels,
      };
    }
    offset += 8 + size + (size % 2);
  }

  return { base64: audioContent, sampleRate, channels };
};
