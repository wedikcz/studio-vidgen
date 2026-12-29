'use client';

export type SfxPresetId =
  | 'none'
  | 'rain'
  | 'wind'
  | 'sci-fi-hum'
  | 'cinematic-riser'
  | 'impact-hit';

export interface SfxPresetSpec {
  id: SfxPresetId;
  label: string;
  description: string;
  defaultDurationSec: number;
}

export const SFX_PRESETS: SfxPresetSpec[] = [
  { id: 'none', label: 'No SFX', description: 'Voiceover or silent track only', defaultDurationSec: 4 },
  { id: 'rain', label: 'Midnight Rain', description: 'Filtered pink-noise rain with droplet transients', defaultDurationSec: 5 },
  { id: 'wind', label: 'Alpine Wind', description: 'Sweeping bandpass gusts & airy resonance', defaultDurationSec: 5 },
  { id: 'sci-fi-hum', label: 'Sci-Fi Drone Hum', description: 'Detuned low saw/sine harmonic turbine pad', defaultDurationSec: 5 },
  { id: 'cinematic-riser', label: 'Cinematic Riser', description: 'Escalating tension pitch & filter sweep', defaultDurationSec: 4 },
  { id: 'impact-hit', label: 'Sub Impact Hit', description: 'Deep trailer boom with metallic tail decay', defaultDurationSec: 3 },
];

export function encodePcmToWavBlob(pcm: Float32Array, sampleRate: number): Blob {
  const numChannels = 1;
  const bitsPerSample = 16;
  const bytesPerSample = bitsPerSample / 8;
  const blockAlign = numChannels * bytesPerSample;
  const dataByteLength = pcm.length * bytesPerSample;
  const buffer = new ArrayBuffer(44 + dataByteLength);
  const view = new DataView(buffer);

  const writeStr = (offset: number, value: string) => {
    for (let i = 0; i < value.length; i += 1) {
      view.setUint8(offset + i, value.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataByteLength, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // Linear PCM
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitsPerSample, true);
  writeStr(36, 'data');
  view.setUint32(40, dataByteLength, true);

  let offset = 44;
  for (let i = 0; i < pcm.length; i += 1) {
    const sample = Math.max(-1, Math.min(1, pcm[i]));
    view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
    offset += 2;
  }

  return new Blob([buffer], { type: 'audio/wav' });
}

export function extractLipSyncFromPcm(
  pcm: Float32Array,
  sampleRate: number,
  fps: number = 24
): number[] {
  const step = Math.max(1, Math.floor(sampleRate / Math.max(1, fps)));
  const out: number[] = [];
  let maxVal = 0.001;
  for (let i = 0; i < pcm.length; i += step) {
    const end = Math.min(pcm.length, i + step);
    let sum = 0;
    for (let j = i; j < end; j += 1) {
      sum += pcm[j] * pcm[j];
    }
    const rms = Math.sqrt(sum / Math.max(1, end - i));
    out.push(rms);
    if (rms > maxVal) maxVal = rms;
  }
  return out.map((v, i) => {
    const prev = i > 0 ? out[i - 1] : v;
    const next = i < out.length - 1 ? out[i + 1] : v;
    return Math.min(1, Number(((prev * 0.2 + v * 0.6 + next * 0.2) / maxVal).toFixed(3)));
  });
}

export function synthesizeProceduralSfxPcm(
  preset: SfxPresetId,
  durationSec: number,
  sampleRate: number = 24000
): Float32Array {
  const len = Math.max(sampleRate, Math.floor(durationSec * sampleRate));
  const out = new Float32Array(len);
  if (preset === 'none') return out;

  let seed = 987654321;
  const rand = () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return (seed / 4294967296) * 2 - 1;
  };

  let lp = 0;
  let b0 = 0;
  let b1 = 0;
  let b2 = 0;

  for (let i = 0; i < len; i += 1) {
    const t = i / sampleRate;
    const p = i / len;
    const fadeIn = Math.min(1, t / 0.15);
    const fadeOut = Math.min(1, (durationSec - t) / 0.35);
    const win = Math.max(0, Math.min(fadeIn, fadeOut));
    let val = 0;

    if (preset === 'rain') {
      const white = rand();
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.95 * b2 + white * 0.048;
      const droplet = rand() > 0.9985 ? rand() * 0.38 : 0;
      val = (b0 + b1 + b2 + white * 0.04 + droplet) * 0.52 * win;
    } else if (preset === 'wind') {
      const white = rand();
      const mod = 0.08 + 0.06 * Math.sin(2 * Math.PI * 0.22 * t) + 0.04 * Math.sin(2 * Math.PI * 0.51 * t);
      lp += mod * (white - lp);
      val = lp * (0.45 + 0.35 * Math.sin(2 * Math.PI * 0.17 * t)) * win;
    } else if (preset === 'sci-fi-hum') {
      const s1 = Math.sin(2 * Math.PI * 55 * t);
      const s2 = Math.sin(2 * Math.PI * 82.4 * t) * 0.55;
      const s3 = Math.sin(2 * Math.PI * 110.6 * t + Math.sin(2 * Math.PI * 0.8 * t) * 0.4) * 0.28;
      const lfo = 0.72 + 0.28 * Math.sin(2 * Math.PI * 0.45 * t);
      val = (s1 + s2 + s3) * 0.24 * lfo * win;
    } else if (preset === 'cinematic-riser') {
      const freq = 60 * Math.pow(10, p * 1.15);
      const tone = Math.sin(2 * Math.PI * freq * t * 0.5);
      const hiss = rand() * Math.pow(p, 2.2) * 0.35;
      val = (tone * 0.32 * p + hiss) * (p < 0.97 ? 1 : (1 - p) / 0.03);
    } else if (preset === 'impact-hit') {
      const hitT = t % Math.max(1.5, durationSec);
      const env = Math.exp(-hitT * 2.4);
      const dropFreq = 120 * Math.exp(-hitT * 3.8) + 34;
      const sub = Math.sin(2 * Math.PI * dropFreq * hitT);
      const crunch = rand() * Math.exp(-hitT * 14) * 0.42;
      val = (sub * 0.72 * env + crunch) * Math.min(1, hitT / 0.008);
    }

    out[i] = Math.max(-0.92, Math.min(0.92, val));
  }

  return out;
}

export function mixPcmTracks(
  voicePcm: Float32Array | null,
  sfxPcm: Float32Array | null,
  voiceGain: number = 0.95,
  sfxGain: number = 0.38
): Float32Array {
  const len = Math.max(voicePcm?.length || 0, sfxPcm?.length || 0);
  if (len === 0) return new Float32Array(2400);
  const out = new Float32Array(len);
  for (let i = 0; i < len; i += 1) {
    const v = voicePcm && i < voicePcm.length ? voicePcm[i] * voiceGain : 0;
    const s = sfxPcm && i < sfxPcm.length ? sfxPcm[i] * sfxGain : 0;
    out[i] = Math.max(-0.98, Math.min(0.98, Math.tanh(v + s)));
  }
  return out;
}

export async function decodeAudioUrlToPcm(
  url: string,
  targetSampleRate: number = 24000
): Promise<{ pcm: Float32Array; sampleRate: number } | null> {
  if (typeof window === 'undefined' || !url) return null;
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const arr = await res.arrayBuffer();
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx({ sampleRate: targetSampleRate });
    const decoded = await ctx.decodeAudioData(arr.slice(0));
    const channelData = decoded.getChannelData(0).slice();
    await ctx.close();
    return { pcm: channelData, sampleRate: decoded.sampleRate };
  } catch {
    return null;
  }
}

export function playAudioPreviewBlob(blob: Blob): HTMLAudioElement {
  const url = URL.createObjectURL(blob);
  const audio = new Audio(url);
  const cleanup = () => URL.revokeObjectURL(url);
  audio.onended = cleanup;
  audio.onerror = cleanup;
  void audio.play().catch(() => cleanup());
  return audio;
}

export function generateProceduralSpeechViaWebAudio(
  preset: SfxPresetId,
  durationSec: number = 4
): { blob: Blob; pcm: Float32Array; sampleRate: number } {
  const sampleRate = 24000;
  const pcm = synthesizeProceduralSfxPcm(preset, durationSec, sampleRate);
  const blob = encodePcmToWavBlob(pcm, sampleRate);
  return { blob, pcm, sampleRate };
}

export function getBrowserSpeechPreview(
  text: string,
  rate: number = 1,
  pitch: number = 1
): boolean {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return false;
  try {
    window.speechSynthesis.cancel();
    const utt = new SpeechSynthesisUtterance(text);
    utt.rate = Math.max(0.5, Math.min(2, rate));
    utt.pitch = Math.max(0.5, Math.min(2, pitch));
    window.speechSynthesis.speak(utt);
    return true;
  } catch {
    return false;
  }
}
