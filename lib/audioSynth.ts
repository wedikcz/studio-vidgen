/**
 * Client-side procedural WAV audio, ambient music & SFX synthesizer
 * Generates real playable & downloadable audio/wav Data URLs completely free
 * in-browser with zero external audio API keys.
 */

export type MusicMoodId = 'ambient' | 'cyber' | 'warm' | 'cinema' | 'lofi';
export type SfxPresetId = 'whoosh' | 'riser' | 'impact' | 'rain' | 'shimmer' | 'heartbeat';

function writeString(view: DataView, offset: number, str: string) {
  for (let i = 0; i < str.length; i++) {
    view.setUint8(offset + i, str.charCodeAt(i));
  }
}

function encodeWavFromSamples(samples: Float32Array, sampleRate: number): string {
  const buffer = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(buffer);

  writeString(view, 0, 'RIFF');
  view.setUint32(4, 36 + samples.length * 2, true);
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
  view.setUint32(40, samples.length * 2, true);

  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-0.95, Math.min(0.95, samples[i]));
    view.setInt16(44 + i * 2, Math.floor(s * 32767), true);
  }

  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return `data:audio/wav;base64,${btoa(binary)}`;
}

export function createAmbientSoundtrackDataUrl(
  mood: string = 'Downtempo Analog Synth',
  durationSec: number = 6
): string {
  if (typeof window === 'undefined') return '';

  const lower = mood.toLowerCase();
  const mapped: MusicMoodId =
    lower.includes('cyber') || lower.includes('neon')
      ? 'cyber'
      : lower.includes('golden') || lower.includes('warm')
      ? 'warm'
      : lower.includes('cinema') || lower.includes('epic')
      ? 'cinema'
      : lower.includes('lofi') || lower.includes('chill')
      ? 'lofi'
      : 'ambient';

  return createMusicTrackWavDataUrl(mapped, durationSec);
}

export function createMusicTrackWavDataUrl(
  mood: MusicMoodId = 'ambient',
  durationSec: number = 8
): string {
  if (typeof window === 'undefined') return '';

  const sampleRate = 22050;
  const clamped = Math.min(Math.max(durationSec, 3), 20);
  const totalSamples = Math.floor(clamped * sampleRate);
  const out = new Float32Array(totalSamples);

  const rootHz =
    mood === 'cyber'
      ? 65.41
      : mood === 'warm'
      ? 73.42
      : mood === 'cinema'
      ? 55.0
      : mood === 'lofi'
      ? 87.31
      : 61.74;

  const fifthHz = rootHz * 1.498;
  const thirdHz = mood === 'warm' || mood === 'lofi' ? rootHz * 1.26 : rootHz * 1.189;
  const octaveHz = rootHz * 2.0;
  const arpRate = mood === 'cyber' ? 2.5 : mood === 'cinema' ? 1.0 : 1.5;

  let lp = 0;
  for (let i = 0; i < totalSamples; i++) {
    const t = i / sampleRate;
    const envIn = Math.min(1, t / 0.8);
    const envOut = Math.min(1, (totalSamples - i) / (sampleRate * 0.9));
    const envelope = envIn * envOut;

    const lfo = 0.5 + 0.5 * Math.sin(2 * Math.PI * 0.25 * t);
    let sig =
      Math.sin(2 * Math.PI * rootHz * t) * 0.34 +
      Math.sin(2 * Math.PI * fifthHz * t) * (0.18 + 0.08 * lfo) +
      Math.sin(2 * Math.PI * thirdHz * 2 * t) * (0.11 * (1 - lfo * 0.4));

    if (mood === 'cyber' || mood === 'cinema') {
      const pulse = Math.pow(Math.max(0, Math.sin(2 * Math.PI * arpRate * t)), 3);
      sig += Math.sin(2 * Math.PI * octaveHz * t) * pulse * 0.16;
    } else if (mood === 'lofi') {
      const crackle = Math.random() > 0.9992 ? (Math.random() - 0.5) * 0.28 : 0;
      const chordPulse = 0.7 + 0.3 * Math.sin(2 * Math.PI * 0.5 * t);
      sig = sig * chordPulse + crackle;
    }

    // Gentle one-pole low-pass for analog warmth
    const alpha = mood === 'cyber' ? 0.28 : 0.16;
    lp += alpha * (sig - lp);
    out[i] = lp * envelope * 0.65;
  }

  return encodeWavFromSamples(out, sampleRate);
}

export function createSfxWavDataUrl(preset: SfxPresetId): string {
  if (typeof window === 'undefined') return '';

  const sampleRate = 22050;
  const durSec =
    preset === 'rain' ? 5 : preset === 'riser' ? 3.2 : preset === 'heartbeat' ? 3.0 : 2.2;
  const totalSamples = Math.floor(durSec * sampleRate);
  const out = new Float32Array(totalSamples);

  let lp = 0;
  let phase = 0;
  for (let i = 0; i < totalSamples; i++) {
    const t = i / sampleRate;
    const p = i / Math.max(1, totalSamples - 1);

    if (preset === 'whoosh') {
      const noise = Math.random() * 2 - 1;
      const env = Math.sin(p * Math.PI);
      const alpha = 0.03 + env * 0.25;
      lp += alpha * (noise - lp);
      out[i] = lp * env * 0.85;
    } else if (preset === 'riser') {
      const freq = 90 + Math.pow(p, 2.2) * 960;
      phase += (2 * Math.PI * freq) / sampleRate;
      const noise = (Math.random() * 2 - 1) * 0.25 * p;
      const env = Math.min(1, p * 1.4) * Math.min(1, (1 - p) * 10);
      out[i] = (Math.sin(phase) * 0.45 + noise) * env * 0.7;
    } else if (preset === 'impact') {
      const env = Math.exp(-t * 3.8);
      const freq = 140 * Math.exp(-t * 5.2) + 38;
      phase += (2 * Math.PI * freq) / sampleRate;
      const punch = (Math.random() * 2 - 1) * Math.exp(-t * 18) * 0.5;
      out[i] = (Math.sin(phase) * 0.85 + punch) * env;
    } else if (preset === 'rain') {
      const noise = Math.random() * 2 - 1;
      lp += 0.14 * (noise - lp);
      const drop = Math.random() > 0.996 ? (Math.random() - 0.5) * 0.45 : 0;
      const env = Math.min(1, t / 0.4) * Math.min(1, (durSec - t) / 0.4);
      out[i] = (lp * 0.35 + drop) * env;
    } else if (preset === 'shimmer') {
      const env = Math.sin(p * Math.PI);
      const tone =
        Math.sin(2 * Math.PI * 523.25 * t) * 0.25 +
        Math.sin(2 * Math.PI * 659.25 * t) * 0.2 +
        Math.sin(2 * Math.PI * 783.99 * t) * 0.18 +
        Math.sin(2 * Math.PI * 1046.5 * t) * 0.14 * (0.5 + 0.5 * Math.sin(2 * Math.PI * 4 * t));
      out[i] = tone * env * 0.6;
    } else {
      // heartbeat
      const beatCycle = t % 0.85;
      const lub = beatCycle < 0.16 ? Math.sin(beatCycle * Math.PI * 6.25) * Math.exp(-beatCycle * 14) : 0;
      const dub =
        beatCycle > 0.24 && beatCycle < 0.38
          ? Math.sin((beatCycle - 0.24) * Math.PI * 7.2) * Math.exp(-(beatCycle - 0.24) * 16) * 0.72
          : 0;
      const freq = 52;
      out[i] = Math.sin(2 * Math.PI * freq * t) * (lub + dub) * 0.9;
    }
  }

  return encodeWavFromSamples(out, sampleRate);
}
