'use client';

import { useSyncExternalStore } from 'react';

export type OpenWeightCategory = 'text' | 'image' | 'video' | 'audio';

export interface OpenWeightModelSpec {
  id: string;
  name: string;
  family: string;
  category: OpenWeightCategory;
  providerId: string; // ID sent to Pollinations / zero-key router
  hfRepo: string;
  hfSpace?: string;
  description: string;
  license: string;
  badge: string;
}

export const OPEN_WEIGHT_MODELS: OpenWeightModelSpec[] = [
  // TEXT & SCRIPT
  {
    id: 'qwen-2.5',
    name: 'Qwen 2.5 72B',
    family: 'Alibaba Qwen',
    category: 'text',
    providerId: 'qwen-coder',
    hfRepo: 'Qwen/Qwen2.5-72B-Instruct',
    hfSpace: 'Qwen/Qwen2.5-72B-Instruct',
    description: 'Strong multilingual scripting, JSON storyboards, and Czech/English direction.',
    license: 'Apache 2.0',
    badge: 'Best JSON',
  },
  {
    id: 'deepseek-r1',
    name: 'DeepSeek R1',
    family: 'DeepSeek',
    category: 'text',
    providerId: 'deepseek',
    hfRepo: 'deepseek-ai/DeepSeek-R1',
    hfSpace: 'deepseek-ai/DeepSeek-R1',
    description: 'Deep reasoning for multi-scene narrative arcs, pacing, and shot choreography.',
    license: 'MIT',
    badge: 'Reasoning',
  },
  {
    id: 'llama-3.3',
    name: 'Llama 3.3 70B',
    family: 'Meta Llama',
    category: 'text',
    providerId: 'llama',
    hfRepo: 'meta-llama/Llama-3.3-70B-Instruct',
    hfSpace: 'huggingface-projects/llama-3-2-3b-instruct',
    description: 'Balanced creative writing and natural conversational AI Director dialogue.',
    license: 'Llama 3.3',
    badge: 'Balanced',
  },
  {
    id: 'mistral-small',
    name: 'Mistral Small 24B',
    family: 'Mistral AI',
    category: 'text',
    providerId: 'mistral',
    hfRepo: 'mistralai/Mistral-Small-24B-Instruct-2501',
    hfSpace: 'mistralai/Mistral-Small-3.1-24B-Instruct-2503',
    description: 'Fast low-latency open-weight model ideal for live full-duplex SSE streaming.',
    license: 'Apache 2.0',
    badge: 'Fastest',
  },

  // IMAGE
  {
    id: 'flux',
    name: 'FLUX.1',
    family: 'Black Forest Labs',
    category: 'image',
    providerId: 'flux',
    hfRepo: 'black-forest-labs/FLUX.1-schnell',
    hfSpace: 'black-forest-labs/FLUX.1-schnell',
    description: 'Flagship open-weight prompt adherence and high-contrast composition.',
    license: 'Apache 2.0',
    badge: 'Flagship',
  },
  {
    id: 'flux-realism',
    name: 'FLUX Realism',
    family: 'Black Forest Labs',
    category: 'image',
    providerId: 'flux-realism',
    hfRepo: 'XLabs-AI/flux-RealismLora',
    hfSpace: 'black-forest-labs/FLUX.1-dev',
    description: 'Photorealistic lighting, skin texture fidelity, and 35mm cinema optics.',
    license: 'Open Weights',
    badge: 'Photoreal',
  },
  {
    id: 'flux-anime',
    name: 'FLUX Anime',
    family: 'Community FLUX',
    category: 'image',
    providerId: 'flux-anime',
    hfRepo: 'cagliostrolab/animagine-xl-4.0',
    hfSpace: 'cagliostrolab/animagine-xl-4.0',
    description: 'Crisp cel-shaded anime keyframes and vibrant stylized illustration.',
    license: 'Open Weights',
    badge: 'Anime',
  },
  {
    id: 'sdxl-turbo',
    name: 'SDXL Turbo',
    family: 'Stability AI',
    category: 'image',
    providerId: 'turbo',
    hfRepo: 'stabilityai/sdxl-turbo',
    hfSpace: 'stabilityai/SDXL-Flash',
    description: 'Ultra-fast real-time preview diffusion for rapid storyboard iteration.',
    license: 'Open RAIL++',
    badge: 'Instant',
  },

  // VIDEO
  {
    id: 'wan-2.2',
    name: 'Wan 2.2',
    family: 'Alibaba Wan-AI',
    category: 'video',
    providerId: 'flux-realism',
    hfRepo: 'Wan-AI/Wan2.2-T2V-A14B',
    hfSpace: 'Wan-AI/Wan2.1',
    description: 'Fluid human motion, natural physics, and rich cinematic color depth.',
    license: 'Apache 2.0',
    badge: 'Best Motion',
  },
  {
    id: 'ltx-2.5',
    name: 'LTX-2.5',
    family: 'Lightricks',
    category: 'video',
    providerId: 'turbo',
    hfRepo: 'Lightricks/LTX-Video',
    hfSpace: 'Lightricks/ltx-video-distilled',
    description: 'High-speed real-time video synthesis built for fast iterative previews.',
    license: 'Apache 2.0',
    badge: '60fps Fast',
  },
  {
    id: 'hunyuan-video',
    name: 'HunyuanVideo',
    family: 'Tencent',
    category: 'video',
    providerId: 'flux',
    hfRepo: 'tencent/HunyuanVideo',
    hfSpace: 'tencent/HunyuanVideo',
    description: 'Large open-weight cinema video generator with strong temporal coherence.',
    license: 'Apache 2.0',
    badge: 'Cinema',
  },
  {
    id: 'cogvideox-5b',
    name: 'CogVideoX-5B',
    family: 'THUDM',
    category: 'video',
    providerId: 'flux',
    hfRepo: 'THUDM/CogVideoX-5b',
    hfSpace: 'zai-org/CogVideoX-5B-Space',
    description: 'Open-weight 5B video transformer with strong text-to-motion alignment.',
    license: 'Apache 2.0',
    badge: '5B Open',
  },
  {
    id: 'mochi-1',
    name: 'Mochi-1',
    family: 'Genmo',
    category: 'video',
    providerId: 'turbo',
    hfRepo: 'genmo/mochi-1-preview',
    hfSpace: 'genmo/mochi-1-preview',
    description: 'Smooth motion dynamics and expressive camera movement under Apache 2.0.',
    license: 'Apache 2.0',
    badge: 'Smooth',
  },

  // VOICE & AUDIO
  {
    id: 'kokoro-tts',
    name: 'Kokoro TTS 82M',
    family: 'Hexgrad',
    category: 'audio',
    providerId: 'kokoro',
    hfRepo: 'hexgrad/Kokoro-82M',
    hfSpace: 'hexgrad/Kokoro-TTS',
    description: 'Lightweight studio-quality open-weight narration with natural pacing.',
    license: 'Apache 2.0',
    badge: 'Studio TTS',
  },
  {
    id: 'edge-web-speech',
    name: 'Edge / Web Speech',
    family: 'Browser Local',
    category: 'audio',
    providerId: 'webspeech',
    hfRepo: 'microsoft/speecht5_tts',
    description: 'Zero-latency instant browser voiceover with no network queue or API key.',
    license: 'Built-in Free',
    badge: 'Zero Latency',
  },
  {
    id: 'bark',
    name: 'Bark',
    family: 'Suno',
    category: 'audio',
    providerId: 'bark',
    hfRepo: 'suno/bark',
    hfSpace: 'suno/bark',
    description: 'Expressive voice generation with ambient cues, laughs, and cinematic tone.',
    license: 'MIT',
    badge: 'Expressive',
  },
  {
    id: 'f5-tts',
    name: 'F5-TTS',
    family: 'SWivid',
    category: 'audio',
    providerId: 'f5-tts',
    hfRepo: 'SWivid/F5-TTS',
    hfSpace: 'mrfakename/E2-F5-TTS',
    description: 'Zero-shot diffusion speech synthesis with smooth prosody and clarity.',
    license: 'MIT',
    badge: 'Zero-Shot',
  },
];

export interface OpenWeightPreferences {
  textModelId: string;
  imageModelId: string;
  videoModelId: string;
  audioModelId: string;
  fullDuplexSse: boolean;
  hfSpacesEnabled: boolean;
}

export const DEFAULT_OPEN_WEIGHT_PREFS: OpenWeightPreferences = {
  textModelId: 'qwen-2.5',
  imageModelId: 'flux-realism',
  videoModelId: 'wan-2.2',
  audioModelId: 'kokoro-tts',
  fullDuplexSse: true,
  hfSpacesEnabled: true,
};

const STORAGE_KEY = 'ow_model_prefs_v1';
const EVENT_KEY = 'ow-model-prefs-changed';
const DEFAULT_JSON = JSON.stringify(DEFAULT_OPEN_WEIGHT_PREFS);

export function getModelsByCategory(category: OpenWeightCategory): OpenWeightModelSpec[] {
  return OPEN_WEIGHT_MODELS.filter((m) => m.category === category);
}

export function findOpenWeightModel(id: string | undefined, fallbackCategory: OpenWeightCategory): OpenWeightModelSpec {
  const match = id ? OPEN_WEIGHT_MODELS.find((m) => m.id === id) : undefined;
  if (match) return match;
  return OPEN_WEIGHT_MODELS.find((m) => m.category === fallbackCategory) || OPEN_WEIGHT_MODELS[0];
}

function subscribePrefs(callback: () => void) {
  if (typeof window === 'undefined') return () => {};
  window.addEventListener('storage', callback);
  window.addEventListener(EVENT_KEY, callback);
  return () => {
    window.removeEventListener('storage', callback);
    window.removeEventListener(EVENT_KEY, callback);
  };
}

function getPrefsSnapshot(): string {
  if (typeof window === 'undefined') return DEFAULT_JSON;
  try {
    return localStorage.getItem(STORAGE_KEY) || DEFAULT_JSON;
  } catch {
    return DEFAULT_JSON;
  }
}

export function useOpenWeightPreferences(): {
  prefs: OpenWeightPreferences;
  updatePrefs: (patch: Partial<OpenWeightPreferences>) => void;
} {
  const json = useSyncExternalStore(subscribePrefs, getPrefsSnapshot, () => DEFAULT_JSON);
  let prefs = DEFAULT_OPEN_WEIGHT_PREFS;
  try {
    prefs = { ...DEFAULT_OPEN_WEIGHT_PREFS, ...(JSON.parse(json) as Partial<OpenWeightPreferences>) };
  } catch {
    prefs = DEFAULT_OPEN_WEIGHT_PREFS;
  }

  const updatePrefs = (patch: Partial<OpenWeightPreferences>) => {
    const next: OpenWeightPreferences = { ...prefs, ...patch };
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      window.dispatchEvent(new Event(EVENT_KEY));
    } catch {
      // ignore storage errors
    }
  };

  return { prefs, updatePrefs };
}
