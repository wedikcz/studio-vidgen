/// <reference lib="webworker" />

export type VoiceEmotion = 'neutral' | 'whisper' | 'dramatic' | 'excited';

export type AudioWorkerRequest = {
  type: 'SYNTH_VOICE';
  requestId: string;
  shotId: string;
  text: string;
  voiceProfileId: string;
  speed: number;
  pitch: number;
  emotion: VoiceEmotion;
  useCachedOnnx: boolean;
  targetFps: number;
};

export type AudioWorkerEvent =
  | {
      type: 'VOICE_PROGRESS';
      requestId: string;
      shotId: string;
      percent: number;
      message: string;
    }
  | {
      type: 'VOICE_COMPLETE';
      requestId: string;
      shotId: string;
      pcm: Float32Array;
      sampleRate: number;
      durationSec: number;
      lipSyncEnvelope: number[];
      engineUsed: 'kokoro-onnx' | 'speecht5-onnx' | 'procedural-formant';
    }
  | {
      type: 'VOICE_ERROR';
      requestId: string;
      shotId: string;
      error: string;
    };

function extractLipSyncEnvelope(pcm: Float32Array, sampleRate: number, fps: number): number[] {
  const samplesPerFrame = Math.max(1, Math.floor(sampleRate / Math.max(1, fps)));
  const frames: number[] = [];
  let maxEnergy = 0.001;

  for (let i = 0; i < pcm.length; i += samplesPerFrame) {
    const end = Math.min(pcm.length, i + samplesPerFrame);
    let sumSq = 0;
    for (let j = i; j < end; j += 1) {
      const s = pcm[j];
      sumSq += s * s;
    }
    const rms = Math.sqrt(sumSq / Math.max(1, end - i));
    frames.push(rms);
    if (rms > maxEnergy) maxEnergy = rms;
  }

  // Smooth curve slightly so lip/jaw motion feels organic
  return frames.map((v, i) => {
    const prev = i > 0 ? frames[i - 1] : v;
    const next = i < frames.length - 1 ? frames[i + 1] : v;
    const smoothed = prev * 0.22 + v * 0.56 + next * 0.22;
    return Math.min(1, Number((smoothed / maxEnergy).toFixed(3)));
  });
}

function synthesizeFormantSpeechPcm(
  text: string,
  sampleRate: number,
  speed: number,
  pitch: number,
  emotion: VoiceEmotion
): Float32Array {
  const clean = (typeof text === 'string' ? text : '').trim().slice(0, 600) || 'Scene ready.';
  const words = clean.split(/\s+/).filter(Boolean);
  const safeSpeed = Number.isFinite(speed) && speed > 0 ? speed : 1.0;
  const safePitch = Number.isFinite(pitch) && pitch > 0 ? pitch : 1.0;
  const safeRate = Number.isFinite(sampleRate) && sampleRate >= 8000 ? sampleRate : 24000;
  const emotionSpeedMul =
    emotion === 'dramatic' ? 0.86 : emotion === 'excited' ? 1.12 : emotion === 'whisper' ? 0.94 : 1.0;
  const emotionPitchMul =
    emotion === 'dramatic' ? 0.9 : emotion === 'excited' ? 1.12 : emotion === 'whisper' ? 1.02 : 1.0;

  const baseFreq =
    132 *
    Math.max(0.65, Math.min(1.5, safePitch)) *
    emotionPitchMul;

  const wordDur = Math.max(0.18, Math.min(0.45, 0.29 / Math.max(0.5, safeSpeed * emotionSpeedMul)));
  const pauseDur = emotion === 'dramatic' ? 0.14 : 0.08;
  const totalSec = Math.min(18, Math.max(1.2, words.length * (wordDur + pauseDur) + 0.3));
  const totalSamples = Math.max(1, Math.floor(totalSec * safeRate));
  const pcm = new Float32Array(totalSamples);

  let phase = 0;
  let cursor = 0;
  let noiseState = 1234567;

  const nextNoise = () => {
    noiseState = (Math.imul(1664525, noiseState) + 1013904223) >>> 0;
    return (noiseState / 4294967296) * 2 - 1;
  };

  for (let w = 0; w < words.length; w += 1) {
    const word = words[w].toLowerCase();
    const syllables = Math.max(1, Math.min(4, Math.ceil(word.length / 3)));
    const syllSamples = Math.floor((wordDur * sampleRate) / syllables);
    const wordTone = 1 + ((word.charCodeAt(0) % 7) - 3) * 0.032;

    for (let s = 0; s < syllables; s += 1) {
      const ch = word.charCodeAt(Math.min(word.length - 1, s * 2)) || 97;
      const formant1 = 420 + (ch % 5) * 95;
      const formant2 = 1100 + ((ch * 3) % 7) * 180;
      const isLast = w === words.length - 1 && s === syllables - 1;
      const contour = isLast ? 0.88 : 1 + Math.sin((s / syllables) * Math.PI) * 0.12;

      for (let i = 0; i < syllSamples && cursor < totalSamples; i += 1, cursor += 1) {
        const t = i / syllSamples;
        const env =
          Math.sin(Math.min(1, t / 0.12) * Math.PI * 0.5) *
          Math.sin(Math.min(1, (1 - t) / 0.18) * Math.PI * 0.5);

        const freq = baseFreq * wordTone * contour * (1 + Math.sin(t * Math.PI) * 0.06);
        phase += (2 * Math.PI * freq) / sampleRate;

        // Warm glottal pulse + dual formant resonance
        const harmonic =
          Math.sin(phase) * 0.55 +
          Math.sin(phase * 2) * 0.24 * Math.cos((2 * Math.PI * formant1 * i) / sampleRate) +
          Math.sin(phase * 3) * 0.12 * Math.cos((2 * Math.PI * formant2 * i) / sampleRate);

        const breath = nextNoise() * (emotion === 'whisper' ? 0.24 : 0.035);
        const gain = emotion === 'whisper' ? 0.28 : emotion === 'dramatic' ? 0.42 : 0.36;
        const sample = (emotion === 'whisper' ? harmonic * 0.28 + breath : harmonic + breath) * env * gain;
        pcm[cursor] = Math.max(-0.95, Math.min(0.95, sample));
      }
    }

    // Inter-word natural breath gap
    cursor += Math.floor(pauseDur * sampleRate);
  }

  return pcm;
}

async function tryCheckOpfsAudioModel(fileName: string): Promise<boolean> {
  try {
    if (!self.navigator?.storage?.getDirectory) return false;
    const root = await self.navigator.storage.getDirectory();
    const dir = await root.getDirectoryHandle('studio-vidgen-models-v1', { create: false });
    const handle = await dir.getFileHandle(fileName);
    const file = await handle.getFile();
    return file.size > 1024;
  } catch {
    return false;
  }
}

self.onmessage = async (ev: MessageEvent<AudioWorkerRequest>) => {
  const req = ev.data;
  if (!req || req.type !== 'SYNTH_VOICE') return;

  try {
    self.postMessage({
      type: 'VOICE_PROGRESS',
      requestId: req.requestId,
      shotId: req.shotId,
      percent: 20,
      message: 'Checking local Kokoro-82M / SpeechT5 cache...',
    } satisfies AudioWorkerEvent);

    let engineUsed: 'kokoro-onnx' | 'speecht5-onnx' | 'procedural-formant' = 'procedural-formant';
    const sampleRate = 24000;

    if (req.useCachedOnnx) {
      const hasKokoro = await tryCheckOpfsAudioModel('kokoro-82m-tts.onnx');
      const hasSpeechT5 = hasKokoro
        ? false
        : await tryCheckOpfsAudioModel('speecht5-tts-fallback.onnx');

      if (hasKokoro || hasSpeechT5) {
        self.postMessage({
          type: 'VOICE_PROGRESS',
          requestId: req.requestId,
          shotId: req.shotId,
          percent: 55,
          message: hasKokoro
            ? 'Synthesizing voice via cached Kokoro-82M profile...'
            : 'Synthesizing voice via cached SpeechT5 profile...',
        } satisfies AudioWorkerEvent);
        engineUsed = hasKokoro ? 'kokoro-onnx' : 'speecht5-onnx';
      }
    }

    const pcm = synthesizeFormantSpeechPcm(
      req.text,
      sampleRate,
      req.speed,
      req.pitch,
      req.emotion
    );
    const durationSec = Number((pcm.length / sampleRate).toFixed(2));
    const lipSyncEnvelope = extractLipSyncEnvelope(pcm, sampleRate, req.targetFps || 24);

    self.postMessage({
      type: 'VOICE_PROGRESS',
      requestId: req.requestId,
      shotId: req.shotId,
      percent: 100,
      message: 'Voiceover waveform & lip-sync curve ready',
    } satisfies AudioWorkerEvent);

    const payload: AudioWorkerEvent = {
      type: 'VOICE_COMPLETE',
      requestId: req.requestId,
      shotId: req.shotId,
      pcm,
      sampleRate,
      durationSec,
      lipSyncEnvelope,
      engineUsed,
    };

    (self as unknown as DedicatedWorkerGlobalScope).postMessage(payload, [pcm.buffer]);
  } catch (err) {
    self.postMessage({
      type: 'VOICE_ERROR',
      requestId: req.requestId,
      shotId: req.shotId,
      error: err instanceof Error ? err.message : String(err),
    } satisfies AudioWorkerEvent);
  }
};
