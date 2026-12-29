export type LocalModelTask =
  | 'keyframe-image'
  | 'depth-estimation'
  | 'inpainting'
  | 'tts-voice';

export interface LocalModelSpec {
  id: string;
  label: string;
  shortName: string;
  task: LocalModelTask;
  repoId: string;
  fallbackRepoId?: string;
  quantization: 'FP16' | 'INT8' | 'Q4F16' | 'FP32';
  estimatedSizeMb: number;
  estimatedVramMb: number;
  recommendedTier: 'TIER_1_DISCRETE_GPU' | 'TIER_2_INTEGRATED_LAPTOP' | 'ALL';
  runtime: 'onnxruntime-web' | 'transformers-js';
  primaryFileUrl: string;
  description: string;
  license: string;
}

export const VERIFIED_MODEL_REGISTRY: LocalModelSpec[] = [
  {
    id: 'sd-turbo-ort',
    label: 'SD-Turbo Keyframe Anchor',
    shortName: 'SD-Turbo',
    task: 'keyframe-image',
    repoId: 'schmuell/sd-turbo-ort-web',
    fallbackRepoId: 'Xenova/sd-turbo',
    quantization: 'FP16',
    estimatedSizeMb: 480,
    estimatedVramMb: 1150,
    recommendedTier: 'TIER_2_INTEGRATED_LAPTOP',
    runtime: 'onnxruntime-web',
    primaryFileUrl:
      'https://huggingface.co/schmuell/sd-turbo-ort-web/resolve/main/unet/model.onnx',
    description:
      'Lightweight 1–4 step ONNX diffusion anchor model tuned for fast 384x256 keyframe generation and character lock.',
    license: 'Stability AI Open',
  },
  {
    id: 'sd-turbo-xenova',
    label: 'SD-Turbo Transformers (Alt)',
    shortName: 'SD-Turbo Xenova',
    task: 'keyframe-image',
    repoId: 'Xenova/sd-turbo',
    quantization: 'INT8',
    estimatedSizeMb: 420,
    estimatedVramMb: 980,
    recommendedTier: 'TIER_2_INTEGRATED_LAPTOP',
    runtime: 'onnxruntime-web',
    primaryFileUrl:
      'https://huggingface.co/Xenova/sd-turbo/resolve/main/vae_decoder/model_quantized.onnx',
    description:
      'Quantized INT8 alternate checkpoint for SD-Turbo VAE/UNet decoding on shared-VRAM laptops.',
    license: 'Stability AI Open',
  },
  {
    id: 'depth-anything-v2-small',
    label: 'Depth Anything V2 Small',
    shortName: 'Depth-V2',
    task: 'depth-estimation',
    repoId: 'onnx-community/depth-anything-v2-small',
    quantization: 'FP16',
    estimatedSizeMb: 52,
    estimatedVramMb: 280,
    recommendedTier: 'ALL',
    runtime: 'transformers-js',
    primaryFileUrl:
      'https://huggingface.co/onnx-community/depth-anything-v2-small/resolve/main/onnx/model_fp16.onnx',
    description:
      'Fast monocular depth estimation for 2.5D camera parallax, 85mm bokeh depth-of-field, and orbit rigs.',
    license: 'Apache 2.0',
  },
  {
    id: 'lama-inpaint-onnx',
    label: 'LaMa Object Removal ONNX',
    shortName: 'LaMa-ONNX',
    task: 'inpainting',
    repoId: 'Carve/LaMa-ONNX',
    quantization: 'FP32',
    estimatedSizeMb: 198,
    estimatedVramMb: 540,
    recommendedTier: 'TIER_2_INTEGRATED_LAPTOP',
    runtime: 'onnxruntime-web',
    primaryFileUrl:
      'https://huggingface.co/Carve/LaMa-ONNX/resolve/main/lama_fp32.onnx',
    description:
      'Large Mask Inpainting network for removing unwanted objects painted in the canvas mask editor before animating.',
    license: 'Apache 2.0',
  },
  {
    id: 'kokoro-82m-tts',
    label: 'Kokoro-82M Neural Voice',
    shortName: 'Kokoro-82M',
    task: 'tts-voice',
    repoId: 'onnx-community/Kokoro-82M-v1.0-ONNX',
    fallbackRepoId: 'Xenova/speecht5_tts',
    quantization: 'Q4F16',
    estimatedSizeMb: 92,
    estimatedVramMb: 240,
    recommendedTier: 'ALL',
    runtime: 'transformers-js',
    primaryFileUrl:
      'https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX/resolve/main/onnx/model_q4f16.onnx',
    description:
      'Compact 82M-parameter browser TTS engine supporting multi-voice narration with speed, pitch, and emotion tuning.',
    license: 'Apache 2.0',
  },
  {
    id: 'speecht5-tts-fallback',
    label: 'SpeechT5 TTS (Fallback)',
    shortName: 'SpeechT5',
    task: 'tts-voice',
    repoId: 'Xenova/speecht5_tts',
    quantization: 'INT8',
    estimatedSizeMb: 118,
    estimatedVramMb: 290,
    recommendedTier: 'ALL',
    runtime: 'transformers-js',
    primaryFileUrl:
      'https://huggingface.co/Xenova/speecht5_tts/resolve/main/onnx/encoder_model_quantized.onnx',
    description:
      'Verified fallback neural speech synthesizer for browser-local narration when Kokoro weights are unavailable.',
    license: 'MIT',
  },
];

export const PROCEDURAL_FALLBACK_SPEC = {
  id: 'procedural-fallback',
  label: 'Mathematical Canvas & WebAudio Engine',
  description:
    'Built-in offline renderer synthesizing deterministic cinematic keyframes, layered depth maps, patch-inpainting, voice cadence envelopes, and ambient soundscapes with zero downloads.',
  estimatedSizeMb: 0,
  estimatedVramMb: 48,
} as const;

export const LOCAL_VOICE_PROFILES = [
  { id: 'af_heart', label: 'Aria (Warm Narrator)', pitch: 1.0, rate: 1.0, gender: 'female' },
  { id: 'am_adam', label: 'Marcus (Cinema Trailer)', pitch: 0.84, rate: 0.94, gender: 'male' },
  { id: 'af_bella', label: 'Elena (Editorial Soft)', pitch: 1.08, rate: 0.98, gender: 'female' },
  { id: 'am_michael', label: 'Victor (Documentary)', pitch: 0.92, rate: 1.0, gender: 'male' },
  { id: 'bf_emma', label: 'Clara (British Studio)', pitch: 1.04, rate: 0.97, gender: 'female' },
  { id: 'bm_george', label: 'Arthur (Deep Baritone)', pitch: 0.78, rate: 0.92, gender: 'male' },
] as const;

export type VoiceProfileId = (typeof LOCAL_VOICE_PROFILES)[number]['id'];

export function getModelById(id: string): LocalModelSpec | undefined {
  return VERIFIED_MODEL_REGISTRY.find((m) => m.id === id);
}

export function getDefaultModelForTask(task: LocalModelTask): LocalModelSpec {
  const match = VERIFIED_MODEL_REGISTRY.find((m) => m.task === task);
  if (!match) {
    throw new Error(`No registered model found for task: ${task}`);
  }
  return match;
}

export function getTotalRegistrySizeMb(): number {
  return VERIFIED_MODEL_REGISTRY.reduce((sum, m) => sum + m.estimatedSizeMb, 0);
}
