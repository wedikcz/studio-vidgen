import { OPEN_WEIGHT_MODELS, type OpenWeightCategory } from './openWeightCatalog';

export interface VideoEngineSpec {
  id: string;
  name: string;
  family: string;
  hfRepo: string;
  hfSpace?: string;
  modes: Array<'T2V' | 'I2V' | 'Extend' | 'Keyframe'>;
  maxRes: string;
  fps: string;
  typicalClipSec: string;
  minVramLocal: string;
  license: string;
  zeroKeyPath: string;
  promptStyle: string;
  strengths: string;
}

export interface CameraMotionPreset {
  id: string;
  label: string;
  promptCue: string;
  bestFor: string;
}

export interface LutGradePreset {
  id: string;
  label: string;
  cssFilter: string;
  overlayOpacity: number;
  vignetteOpacity: number;
  promptCue: string;
}

export interface ProviderRegistryEntry {
  id: string;
  name: string;
  tier: 'Zero-Key Cloud' | 'Self-Hosted Local' | 'In-Browser Free';
  capabilities: Array<'text' | 'image' | 'video' | 'audio' | 'osint'>;
  authRequired: 'None' | 'Optional local URL';
  endpointHint: string;
  priorityOrder: number;
  notes: string;
}

export interface VideoWorkflowTemplate {
  id: string;
  title: string;
  summary: string;
  steps: string[];
  recommendedEngineId: string;
  recommendedCameraId: string;
  recommendedLutId: string;
  samplePrompt: string;
  cost: 'Free ($0)';
}

export const VIDEO_ENGINE_REGISTRY: VideoEngineSpec[] = [
  {
    id: 'wan-2.2',
    name: 'Wan 2.2 (T2V / A14B)',
    family: 'Alibaba Wan-AI',
    hfRepo: 'Wan-AI/Wan2.2-T2V-A14B',
    hfSpace: 'Wan-AI/Wan2.1',
    modes: ['T2V', 'I2V', 'Keyframe'],
    maxRes: '720p / 1080p',
    fps: '24–30 fps',
    typicalClipSec: '5–8s',
    minVramLocal: '12 GB (FP8 / GGUF)',
    license: 'Apache 2.0',
    zeroKeyPath: 'Pollinations dual-keyframe + HF Space Gradio',
    promptStyle: 'Subject + action + lighting + lens + natural motion physics',
    strengths: 'Natural human motion, cloth physics, and stable cinematic color.',
  },
  {
    id: 'ltx-2.5',
    name: 'LTX-2.5 Distilled',
    family: 'Lightricks',
    hfRepo: 'Lightricks/LTX-Video',
    hfSpace: 'Lightricks/ltx-video-distilled',
    modes: ['T2V', 'I2V', 'Extend'],
    maxRes: '768x512 / 720p',
    fps: '24–30 fps',
    typicalClipSec: '4–6s',
    minVramLocal: '8 GB',
    license: 'Apache 2.0',
    zeroKeyPath: 'Pollinations Turbo keyframes + HF ZeroGPU Space',
    promptStyle: 'Fast shot description with concrete camera verbs',
    strengths: 'Fastest iteration loop for previews and storyboard animatics.',
  },
  {
    id: 'hunyuan-video',
    name: 'HunyuanVideo',
    family: 'Tencent',
    hfRepo: 'tencent/HunyuanVideo',
    hfSpace: 'tencent/HunyuanVideo',
    modes: ['T2V', 'I2V'],
    maxRes: '720p',
    fps: '24 fps',
    typicalClipSec: '5–6s',
    minVramLocal: '16 GB (FP8 offload)',
    license: 'Apache 2.0',
    zeroKeyPath: 'Pollinations FLUX keyframes + HF Space Gradio',
    promptStyle: 'Rich multi-sentence scene setup with mood and atmosphere',
    strengths: 'Feature-film framing, dramatic volumetric lighting, temporal stability.',
  },
  {
    id: 'cogvideox-5b',
    name: 'CogVideoX-5B',
    family: 'THUDM / Zhipu',
    hfRepo: 'THUDM/CogVideoX-5b',
    hfSpace: 'zai-org/CogVideoX-5B-Space',
    modes: ['T2V', 'I2V'],
    maxRes: '720x480 / 720p',
    fps: '8–24 fps (interp)',
    typicalClipSec: '6s',
    minVramLocal: '10 GB (int8)',
    license: 'Apache 2.0',
    zeroKeyPath: 'Pollinations FLUX keyframes + HF Space Gradio',
    promptStyle: 'Clear chronological start-to-end event sequence',
    strengths: 'Reliable text-to-motion adherence on complex action prompts.',
  },
  {
    id: 'mochi-1',
    name: 'Mochi-1 Preview',
    family: 'Genmo',
    hfRepo: 'genmo/mochi-1-preview',
    hfSpace: 'genmo/mochi-1-preview',
    modes: ['T2V'],
    maxRes: '848x480 / 720p',
    fps: '30 fps',
    typicalClipSec: '5s',
    minVramLocal: '16 GB (quantized)',
    license: 'Apache 2.0',
    zeroKeyPath: 'Pollinations Turbo keyframes + HF Space Gradio',
    promptStyle: 'Fluid organic movement and camera tracking focus',
    strengths: 'Expressive camera fluidity and smooth organic subject dynamics.',
  },
  {
    id: 'framepack-i2v',
    name: 'FramePack I2V',
    family: 'lllyasviel',
    hfRepo: 'lllyasviel/FramePackI2V_HY',
    hfSpace: 'lllyasviel/FramePack',
    modes: ['I2V', 'Extend', 'Keyframe'],
    maxRes: '720p',
    fps: '30 fps',
    typicalClipSec: '10–30s progressive',
    minVramLocal: '6 GB',
    license: 'Apache 2.0',
    zeroKeyPath: 'User I2V frame + in-browser 30fps WebM compositor',
    promptStyle: 'Motion delta from reference keyframe (subject moves, camera tracks)',
    strengths: 'Longer clips with low memory overhead using next-frame packing.',
  },
  {
    id: 'skyreels-v2',
    name: 'SkyReels V2 DF',
    family: 'Skywork AI',
    hfRepo: 'Skywork/SkyReels-V2-DF-14B-540P',
    hfSpace: 'Skywork/SkyReels-V2',
    modes: ['T2V', 'I2V', 'Extend'],
    maxRes: '540p / 720p',
    fps: '24 fps',
    typicalClipSec: '8–20s infinite-style',
    minVramLocal: '12 GB (FP8)',
    license: 'Skywork Open',
    zeroKeyPath: 'Dual-keyframe synthesis + multi-scene timeline merge',
    promptStyle: 'Cinematic shot list beats with continuity notes',
    strengths: 'Autoregressive diffusion forcing built for continuous storytelling.',
  },
  {
    id: 'svd-xt',
    name: 'Stable Video Diffusion XT',
    family: 'Stability AI',
    hfRepo: 'stabilityai/stable-video-diffusion-img2vid-xt',
    hfSpace: 'multimodalart/stable-video-diffusion',
    modes: ['I2V'],
    maxRes: '1024x576',
    fps: '24 fps',
    typicalClipSec: '4s loopable',
    minVramLocal: '8 GB',
    license: 'Open RAIL',
    zeroKeyPath: 'Reference image upload + Ken Burns / depth motion synth',
    promptStyle: 'Use crisp high-contrast starter image for clean parallax',
    strengths: 'Dependable image-to-motion baseline for loops and product shots.',
  },
];

export const CAMERA_MOTION_PRESETS: CameraMotionPreset[] = [
  {
    id: 'dynamic-push',
    label: 'Dynamic Push-In',
    promptCue: 'slow cinematic dolly push-in on 35mm lens, shallow depth of field',
    bestFor: 'Hero reveals, emotional close-ups',
  },
  {
    id: 'orbit-360',
    label: 'Smooth Orbit',
    promptCue: 'smooth 180-degree orbital tracking shot around subject, volumetric rim light',
    bestFor: 'Products, characters, architecture',
  },
  {
    id: 'slow-pan',
    label: 'Lateral Pan',
    promptCue: 'steady lateral slider pan across foreground parallax layers',
    bestFor: 'Establishing shots, landscapes',
  },
  {
    id: 'handheld-pov',
    label: 'Handheld POV',
    promptCue: 'natural handheld first-person camera drift, authentic film grain',
    bestFor: 'Documentary realism, immersive action',
  },
  {
    id: 'zoom-reveal',
    label: 'Slow Zoom Out',
    promptCue: 'gradual wide pull-back revealing expansive atmospheric environment',
    bestFor: 'Scene finales, scale contrast',
  },
  {
    id: 'locked-macro',
    label: 'Locked Tripod',
    promptCue: 'locked-off tripod composition, subtle wind and light movement',
    bestFor: 'Seamless loops, studio lighting studies',
  },
];

export const LUT_GRADE_PRESETS: LutGradePreset[] = [
  {
    id: 'clean-natural',
    label: 'Clean Natural',
    cssFilter: 'contrast(1.04) saturate(1.05)',
    overlayOpacity: 0,
    vignetteOpacity: 0.25,
    promptCue: 'balanced natural color rendition, true skin tones',
  },
  {
    id: 'kodak-2383',
    label: 'Kodak 2383 Film',
    cssFilter: 'contrast(1.12) saturate(1.1) sepia(0.08)',
    overlayOpacity: 0.08,
    vignetteOpacity: 0.45,
    promptCue: 'Kodak 2383 print emulation, rich shadow roll-off, warm highlights',
  },
  {
    id: 'teal-amber',
    label: 'Teal & Amber',
    cssFilter: 'contrast(1.14) saturate(1.16) hue-rotate(-4deg)',
    overlayOpacity: 0.12,
    vignetteOpacity: 0.42,
    promptCue: 'cool slate shadows paired with warm tungsten practical highlights',
  },
  {
    id: 'golden-hour',
    label: 'Golden Hour',
    cssFilter: 'contrast(1.06) saturate(1.18) brightness(1.03) sepia(0.14)',
    overlayOpacity: 0.1,
    vignetteOpacity: 0.3,
    promptCue: 'low late-afternoon sun, atmospheric haze, soft amber backlight',
  },
  {
    id: 'bleach-bypass',
    label: 'Bleach Bypass',
    cssFilter: 'contrast(1.24) saturate(0.68)',
    overlayOpacity: 0.06,
    vignetteOpacity: 0.55,
    promptCue: 'high-contrast desaturated silver retention cinema stock',
  },
  {
    id: 'noir-mono',
    label: 'Crisp Monochrome',
    cssFilter: 'grayscale(1) contrast(1.22)',
    overlayOpacity: 0,
    vignetteOpacity: 0.6,
    promptCue: 'high-contrast black and white 35mm film photography',
  },
];

export const PROVIDER_REGISTRY: ProviderRegistryEntry[] = [
  {
    id: 'pollinations-zero-key',
    name: 'Pollinations Open Router',
    tier: 'Zero-Key Cloud',
    capabilities: ['text', 'image', 'video'],
    authRequired: 'None',
    endpointHint: 'https://text.pollinations.ai/openai & image.pollinations.ai',
    priorityOrder: 1,
    notes: 'Primary zero-key backend powering scripts, prompts, and dual-keyframe video starts.',
  },
  {
    id: 'huggingface-public',
    name: 'Hugging Face Public Hub & ZeroGPU Spaces',
    tier: 'Zero-Key Cloud',
    capabilities: ['text', 'image', 'video', 'audio', 'osint'],
    authRequired: 'None',
    endpointHint: 'https://huggingface.co/api/{models,spaces} & *.hf.space/gradio_api',
    priorityOrder: 2,
    notes: 'Live open-weight discovery, Space runtime health checks, and Gradio SSE endpoints.',
  },
  {
    id: 'ollama-self-hosted',
    name: 'Self-Hosted Ollama / llama.cpp',
    tier: 'Self-Hosted Local',
    capabilities: ['text'],
    authRequired: 'Optional local URL',
    endpointHint: 'OLLAMA_BASE_URL (default port 11434)',
    priorityOrder: 3,
    notes: 'Connect any local or free-tier ARM VPS running Qwen 2.5, DeepSeek R1, or Llama 3.3.',
  },
  {
    id: 'comfyui-self-hosted',
    name: 'Self-Hosted ComfyUI Video/Diffusion',
    tier: 'Self-Hosted Local',
    capabilities: ['image', 'video'],
    authRequired: 'Optional local URL',
    endpointHint: 'COMFYUI_BASE_URL (default port 8188)',
    priorityOrder: 4,
    notes: 'Ideal for full local Wan 2.2, LTX-Video, FramePack, and ControlNet workflows.',
  },
  {
    id: 'browser-webm-composer',
    name: 'In-Browser 30fps WebM Video Synthesizer',
    tier: 'In-Browser Free',
    capabilities: ['video'],
    authRequired: 'None',
    endpointHint: 'Canvas captureStream(30) + MediaRecorder VP9/VP8',
    priorityOrder: 5,
    notes: 'Compiles keyframes, camera transforms, LUT grades, and transitions directly into downloadable WebM.',
  },
  {
    id: 'browser-speech-audio',
    name: 'Web Speech & Kokoro TTS Pipeline',
    tier: 'In-Browser Free',
    capabilities: ['audio'],
    authRequired: 'None',
    endpointHint: 'Browser SpeechSynthesis + hexgrad/Kokoro-TTS Space',
    priorityOrder: 6,
    notes: 'Instant zero-latency narration plus open-weight neural TTS fallback.',
  },
];

export const VIDEO_WORKFLOW_REGISTRY: VideoWorkflowTemplate[] = [
  {
    id: 't2v-fast',
    title: 'Text-to-Video Cinema Shot',
    summary: 'Turn one brief into a graded 16:9 or 9:16 WebM clip using dual zero-key AI keyframes.',
    steps: [
      'Enhance prompt with optics, lighting, and motion cues via video_prompt_director',
      'Synthesize opening and climax keyframes via Pollinations open-weight fallback chain',
      'Apply camera motion transform + LUT color grade in the 30fps WebM compositor',
      'Download WebM or save directly to the IndexedDB-backed gallery',
    ],
    recommendedEngineId: 'wan-2.2',
    recommendedCameraId: 'dynamic-push',
    recommendedLutId: 'kodak-2383',
    samplePrompt: 'Rain-slicked architectural courtyard at dusk, warm interior glass reflections, lone figure holding an umbrella walking slowly past stone columns, 35mm cinema depth',
    cost: 'Free ($0)',
  },
  {
    id: 'i2v-morph',
    title: 'Image-to-Video Keyframe Motion',
    summary: 'Upload any reference frame and animate it smoothly with an AI-generated end frame.',
    steps: [
      'Provide a clean local reference image (stored client-side as data URL)',
      'Generate a matching climax frame tailored to the selected camera move',
      'Blend both frames seamlessly at 30fps with overscan and vignette',
      'Export looping WebM clip for reels or product previews',
    ],
    recommendedEngineId: 'framepack-i2v',
    recommendedCameraId: 'orbit-360',
    recommendedLutId: 'clean-natural',
    samplePrompt: 'Minimalist matte ceramic espresso cup on travertine stone, delicate rising steam catching morning side light, gentle circular camera motion',
    cost: 'Free ($0)',
  },
  {
    id: 'osint-to-storyboard',
    title: 'OSINT Research to Multi-Scene Film',
    summary: 'Research a real topic across Wikimedia, arXiv, and GitHub, then build a shotlist.',
    steps: [
      'Run osint_wikimedia_summary or osint_arxiv_search through /api/v10/mcp',
      'Generate a 3–5 scene JSON shotlist via video_storyboard_planner',
      'Send beats into AI Director for batch keyframe rendering and voiceover',
      'Merge all scenes with Cross Dissolve or Whip Pan transitions',
    ],
    recommendedEngineId: 'hunyuan-video',
    recommendedCameraId: 'slow-pan',
    recommendedLutId: 'teal-amber',
    samplePrompt: 'Deep-sea hydrothermal vent illuminated by submersible floodlights, drifting mineral plumes, crisp documentary optics',
    cost: 'Free ($0)',
  },
  {
    id: 'vertical-social',
    title: 'Fast 9:16 Vertical Preview',
    summary: 'High-speed vertical clip pipeline tuned for rapid concept testing.',
    steps: [
      'Select LTX-2.5 distilled profile and 9:16 vertical aspect ratio',
      'Generate high-contrast vertical start/end keyframes',
      'Apply Golden Hour grade and slow pull-back motion',
      'Export compact 540x960 WebM clip ready to share',
    ],
    recommendedEngineId: 'ltx-2.5',
    recommendedCameraId: 'zoom-reveal',
    recommendedLutId: 'golden-hour',
    samplePrompt: 'Wind-swept alpine ridge at sunrise, mist weaving between dark pine silhouettes, golden rim light across snow peaks',
    cost: 'Free ($0)',
  },
];

export function getFullRegistrySummary() {
  const byCategory: Record<OpenWeightCategory, number> = {
    text: 0,
    image: 0,
    video: 0,
    audio: 0,
  };
  for (const m of OPEN_WEIGHT_MODELS) {
    byCategory[m.category] += 1;
  }
  return {
    videoEngines: VIDEO_ENGINE_REGISTRY.length,
    models: OPEN_WEIGHT_MODELS.length,
    modelsByCategory: byCategory,
    providers: PROVIDER_REGISTRY.length,
    workflows: VIDEO_WORKFLOW_REGISTRY.length,
    cameraPresets: CAMERA_MOTION_PRESETS.length,
    lutPresets: LUT_GRADE_PRESETS.length,
  };
}
