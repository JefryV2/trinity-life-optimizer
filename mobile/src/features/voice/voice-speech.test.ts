/**
 * Run with: node --experimental-strip-types src/features/voice/voice-speech.test.ts
 */
import {
  cleanForSpeech,
  pcmFromAudioContent,
  splitSpeechChunks,
} from './voice-speech.ts';

let failures = 0;
const check = (name: string, condition: boolean) => {
  if (!condition) {
    failures += 1;
    console.error(`FAIL ${name}`);
  } else {
    console.log(`ok ${name}`);
  }
};

const cleaned = cleanForSpeech('Logged · mood — calm');
check('cleans separators', cleaned === 'Logged, mood, calm');

const chunks = splitSpeechChunks(
  'Good morning. You slept seven hours and forty minutes, and your recovery is steady. Water, plus two hundred and fifty millilitres.',
  60,
);
check('splits into more than one chunk', chunks.length > 1);
check('keeps every chunk under the limit', chunks.every((chunk) => chunk.length <= 60));
check(
  'keeps the full reply',
  chunks.join(' ') ===
    'Good morning. You slept seven hours and forty minutes, and your recovery is steady. Water, plus two hundred and fifty millilitres.',
);
check('does not split decimals', splitSpeechChunks('Your score is 3.5 out of 10.').length === 1);
check('empty copy makes no chunks', splitSpeechChunks('   ').length === 0);

const samples = new Uint8Array([0, 0, 1, 0, 255, 255, 0, 0]);
const header = new Uint8Array(44);
const ascii = (offset: number, value: string) => {
  for (let i = 0; i < value.length; i += 1) header[offset + i] = value.charCodeAt(i);
};
ascii(0, 'RIFF');
ascii(8, 'WAVE');
ascii(12, 'fmt ');
header[16] = 16;
header[20] = 1;
header[22] = 1;
header[24] = 0xc0;
header[25] = 0x5d;
header[26] = 0;
header[27] = 0;
ascii(36, 'data');
header[40] = samples.length;
const wav = new Uint8Array(header.length + samples.length);
wav.set(header);
wav.set(samples, header.length);

const pcm = pcmFromAudioContent(globalThis.btoa(String.fromCharCode(...wav)));
check('reads the WAV sample rate', pcm.sampleRate === 24000);
check('reads the WAV channels', pcm.channels === 1);
check(
  'strips the WAV header',
  pcm.base64 === globalThis.btoa(String.fromCharCode(...samples)),
);

if (failures > 0) {
  console.error(`${failures} voice speech checks failed`);
  process.exit(1);
}
