/**
 * Client-side procedural WAV ambient score synthesizer
 * Generates a real playable audio/wav Blob URL matching the project's soundtrack mood
 * completely free in-browser with zero external audio API keys.
 */

function writeString(view: DataView, offset: number, str: string) {
  for (let i = 0; i < str.length; i++) {
    view.setUint8(offset + i, str.charCodeAt(i));
  }
}

export function createAmbientSoundtrackDataUrl(
  mood: string = 'Downtempo Analog Synth',
  durationSec: number = 6
): string {
  if (typeof window === 'undefined') return '';

  const sampleRate = 22050;
  const totalSamples = Math.min(Math.max(durationSec, 3), 12) * sampleRate;
  const buffer = new ArrayBuffer(44 + totalSamples * 2);
  const view = new DataView(buffer);

  // RIFF WAV header (22.05kHz, mono, 16-bit PCM)
  writeString(view, 0, 'RIFF');
  view.setUint32(4, 36 + totalSamples * 2, true);
  writeString(view, 8, 'WAVE');
  writeString(view, 12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeString(view, 36, 'data');
  view.setUint32(40, totalSamples * 2, true);

  const lower = mood.toLowerCase();
  const rootHz = lower.includes('cyber') || lower.includes('neon')
    ? 65.41 // C2
    : lower.includes('golden') || lower.includes('warm')
    ? 73.42 // D2
    : 55.0; // A1

  const fifthHz = rootHz * 1.498;
  const minorThirdHz = rootHz * 2.378;

  for (let i = 0; i < totalSamples; i++) {
    const t = i / sampleRate;
    const envIn = Math.min(1, t / 0.8);
    const envOut = Math.min(1, (totalSamples - i) / (sampleRate * 0.8));
    const envelope = envIn * envOut;

    const lfo = 0.5 + 0.5 * Math.sin(2 * Math.PI * 0.25 * t);
    const pad =
      Math.sin(2 * Math.PI * rootHz * t) * 0.36 +
      Math.sin(2 * Math.PI * fifthHz * t) * (0.18 + 0.08 * lfo) +
      Math.sin(2 * Math.PI * minorThirdHz * t) * (0.12 * lfo);

    // Subtle analog warmth
    const sample = Math.max(-0.9, Math.min(0.9, pad * envelope * 0.42));
    view.setInt16(44 + i * 2, Math.floor(sample * 32767), true);
  }

  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return `data:audio/wav;base64,${btoa(binary)}`;
}
