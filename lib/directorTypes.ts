export type DirectorVideoModelId =
  | 'wan-2.2'
  | 'ltx-2.5'
  | 'minimax-h3'
  | 'hunyuan-video'
  | 'cogvideox-5b'
  | 'mochi-1'
  | 'skyreels-v2';

export type DirectorApiProvider = 'opensource' | 'gemini';

export type DirectorLutId =
  | 'none'
  | 'kodak-2383'
  | 'teal-orange'
  | 'cyber-neon'
  | 'noir-silver'
  | 'golden-hour'
  | 'bleach-bypass';

export interface DirectorLutPreset {
  id: DirectorLutId;
  name: string;
  shortLabel: string;
  description: string;
  contrastMul: number;
  saturateMul: number;
  brightnessMul: number;
  sepiaPct: number;
  hueRotateDeg: number;
  overlayGradient: string;
  overlayBlendMode: 'multiply' | 'screen' | 'overlay' | 'soft-light' | 'color';
  baseOverlayOpacity: number;
  swatchColors: [string, string, string];
}

export interface DirectorColorGrade {
  lutId: DirectorLutId;
  intensity: number; // 0 - 100
  contrast: number; // 75 - 140 (100 = neutral)
  saturation: number; // 0 - 160 (100 = neutral)
  vignette: number; // 0 - 100
}

export const DEFAULT_COLOR_GRADE: DirectorColorGrade = {
  lutId: 'none',
  intensity: 85,
  contrast: 100,
  saturation: 100,
  vignette: 20,
};

export const DIRECTOR_LUT_PRESETS: DirectorLutPreset[] = [
  {
    id: 'none',
    name: 'Rec.709 Natural',
    shortLabel: 'Natural',
    description: 'Neutral sensor baseline with balanced contrast and true color',
    contrastMul: 1,
    saturateMul: 1,
    brightnessMul: 1,
    sepiaPct: 0,
    hueRotateDeg: 0,
    overlayGradient: 'none',
    overlayBlendMode: 'soft-light',
    baseOverlayOpacity: 0,
    swatchColors: ['#1e2230', '#6d738a', '#e6e8f0'],
  },
  {
    id: 'kodak-2383',
    name: 'Kodak 2383 Print',
    shortLabel: '2383 Film',
    description: 'Rich theatrical print curve with warm highlights and cool shadows',
    contrastMul: 1.16,
    saturateMul: 1.12,
    brightnessMul: 0.98,
    sepiaPct: 12,
    hueRotateDeg: -4,
    overlayGradient: 'linear-gradient(135deg, rgba(16, 48, 66, 0.55) 0%, rgba(235, 168, 92, 0.42) 100%)',
    overlayBlendMode: 'soft-light',
    baseOverlayOpacity: 0.52,
    swatchColors: ['#103042', '#8f5f47', '#eba85c'],
  },
  {
    id: 'teal-orange',
    name: 'Teal & Orange',
    shortLabel: 'Teal/Orange',
    description: 'Blockbuster split-tone separating warm skin tones from cyan shadows',
    contrastMul: 1.18,
    saturateMul: 1.24,
    brightnessMul: 1,
    sepiaPct: 8,
    hueRotateDeg: -8,
    overlayGradient: 'linear-gradient(145deg, rgba(0, 148, 178, 0.52) 0%, rgba(255, 128, 56, 0.48) 100%)',
    overlayBlendMode: 'overlay',
    baseOverlayOpacity: 0.44,
    swatchColors: ['#006c84', '#249ea8', '#ff8038'],
  },
  {
    id: 'cyber-neon',
    name: 'Cyberpunk Neon',
    shortLabel: 'Cyber Neon',
    description: 'High-voltage magenta highlights, electric violet mids, deep obsidian blacks',
    contrastMul: 1.22,
    saturateMul: 1.38,
    brightnessMul: 1.02,
    sepiaPct: 0,
    hueRotateDeg: 14,
    overlayGradient: 'linear-gradient(135deg, rgba(123, 92, 255, 0.55) 0%, rgba(226, 59, 226, 0.55) 100%)',
    overlayBlendMode: 'screen',
    baseOverlayOpacity: 0.34,
    swatchColors: ['#210b3b', '#7b5cff', '#e23be2'],
  },
  {
    id: 'golden-hour',
    name: 'Golden Hour 35mm',
    shortLabel: 'Golden 35mm',
    description: 'Warm amber halation, creamy lifted blacks, and sunlit editorial glow',
    contrastMul: 1.08,
    saturateMul: 1.18,
    brightnessMul: 1.04,
    sepiaPct: 26,
    hueRotateDeg: -6,
    overlayGradient: 'linear-gradient(160deg, rgba(255, 174, 72, 0.58) 0%, rgba(120, 42, 68, 0.35) 100%)',
    overlayBlendMode: 'soft-light',
    baseOverlayOpacity: 0.5,
    swatchColors: ['#5b2434', '#d97b38', '#ffcf70'],
  },
  {
    id: 'bleach-bypass',
    name: 'Bleach Bypass',
    shortLabel: 'Bleach',
    description: 'Gritty silver-retention look with punchy contrast and muted chroma',
    contrastMul: 1.32,
    saturateMul: 0.62,
    brightnessMul: 0.96,
    sepiaPct: 6,
    hueRotateDeg: 0,
    overlayGradient: 'linear-gradient(180deg, rgba(200, 212, 224, 0.28) 0%, rgba(12, 16, 24, 0.62) 100%)',
    overlayBlendMode: 'overlay',
    baseOverlayOpacity: 0.45,
    swatchColors: ['#141820', '#5a6370', '#cbd5e1'],
  },
  {
    id: 'noir-silver',
    name: 'Noir Monochrome',
    shortLabel: 'Noir B&W',
    description: 'High-contrast 35mm silver halide black & white with deep shadow rolloff',
    contrastMul: 1.34,
    saturateMul: 0.04,
    brightnessMul: 0.98,
    sepiaPct: 4,
    hueRotateDeg: 0,
    overlayGradient: 'linear-gradient(180deg, rgba(255, 255, 255, 0.14) 0%, rgba(0, 0, 0, 0.55) 100%)',
    overlayBlendMode: 'multiply',
    baseOverlayOpacity: 0.4,
    swatchColors: ['#09090d', '#525260', '#f4f4f6'],
  },
];

export function computeColorGradeVisuals(
  grade: DirectorColorGrade | undefined,
  bypass: boolean = false
): {
  preset: DirectorLutPreset;
  cssFilter: string;
  overlayBackground: string;
  overlayBlendMode: DirectorLutPreset['overlayBlendMode'];
  overlayOpacity: number;
  vignetteOpacity: number;
} {
  const safe = grade || DEFAULT_COLOR_GRADE;
  const preset =
    DIRECTOR_LUT_PRESETS.find((p) => p.id === safe.lutId) || DIRECTOR_LUT_PRESETS[0];

  if (bypass) {
    return {
      preset,
      cssFilter: 'none',
      overlayBackground: 'none',
      overlayBlendMode: 'soft-light',
      overlayOpacity: 0,
      vignetteOpacity: 0,
    };
  }

  const mix = Math.max(0, Math.min(100, safe.intensity)) / 100;
  const lerp = (neutral: number, target: number) => neutral + (target - neutral) * mix;

  const totalContrast =
    lerp(1, preset.contrastMul) * (Math.max(50, Math.min(160, safe.contrast)) / 100);
  const totalSaturate =
    lerp(1, preset.saturateMul) * (Math.max(0, Math.min(200, safe.saturation)) / 100);
  const totalBrightness = lerp(1, preset.brightnessMul);
  const totalSepia = lerp(0, preset.sepiaPct);
  const totalHue = lerp(0, preset.hueRotateDeg);

  const cssFilter = [
    `contrast(${totalContrast.toFixed(3)})`,
    `saturate(${totalSaturate.toFixed(3)})`,
    `brightness(${totalBrightness.toFixed(3)})`,
    totalSepia > 0.2 ? `sepia(${totalSepia.toFixed(1)}%)` : '',
    Math.abs(totalHue) > 0.2 ? `hue-rotate(${totalHue.toFixed(1)}deg)` : '',
  ]
    .filter(Boolean)
    .join(' ');

  return {
    preset,
    cssFilter,
    overlayBackground: preset.overlayGradient,
    overlayBlendMode: preset.overlayBlendMode,
    overlayOpacity: Number((preset.baseOverlayOpacity * mix).toFixed(3)),
    vignetteOpacity: Number(((Math.max(0, Math.min(100, safe.vignette)) / 100) * 0.72).toFixed(3)),
  };
}

export interface DirectorVideoModelSpec {
  id: DirectorVideoModelId;
  name: string;
  engineLabel: string;
  specialty: string;
  fps: number;
  maxSceneDuration: number;
}

export const DIRECTOR_VIDEO_MODELS: DirectorVideoModelSpec[] = [
  {
    id: 'wan-2.2',
    name: 'Wan 2.2',
    engineLabel: 'Wan 2.2 14B Open',
    specialty: 'Fluid character physics & long-range temporal coherence',
    fps: 30,
    maxSceneDuration: 10,
  },
  {
    id: 'ltx-2.5',
    name: 'LTX-2.5',
    engineLabel: 'LTX-2.5 Open 60fps',
    specialty: 'Fast keyframe rendering, crisp lighting & stylized cuts',
    fps: 60,
    maxSceneDuration: 8,
  },
  {
    id: 'minimax-h3',
    name: 'MiniMax-H3',
    engineLabel: 'MiniMax-H3 Cinema',
    specialty: 'Anamorphic depth, photoreal skin & atmospheric shadows',
    fps: 30,
    maxSceneDuration: 10,
  },
  {
    id: 'hunyuan-video',
    name: 'HunyuanVideo',
    engineLabel: 'Tencent Hunyuan 13B',
    specialty: 'High-dynamic-range cinema lighting & realistic fluid motion',
    fps: 24,
    maxSceneDuration: 10,
  },
  {
    id: 'cogvideox-5b',
    name: 'CogVideoX-5B',
    engineLabel: 'THUDM CogVideoX-5B',
    specialty: 'Long-context narrative continuity & rich camera trajectories',
    fps: 24,
    maxSceneDuration: 8,
  },
  {
    id: 'mochi-1',
    name: 'Mochi 1',
    engineLabel: 'Genmo Mochi-1 Open',
    specialty: 'Photoreal human motion fidelity & natural fabric physics',
    fps: 30,
    maxSceneDuration: 8,
  },
  {
    id: 'skyreels-v2',
    name: 'SkyReels-V2',
    engineLabel: 'SkyReels-V2 Director',
    specialty: 'Storyboard-native multi-shot composition & transition flow',
    fps: 30,
    maxSceneDuration: 10,
  },
];

export type SceneRenderStatus = 'draft' | 'rendering' | 'ready' | 'error';

export interface StoryboardScene {
  id: string;
  sceneNumber: number;
  title: string;
  visualPrompt: string;
  cameraMotion: string;
  lighting: string;
  audioCue: string;
  audioUrl?: string;
  voiceName?: string;
  keyframeUrl?: string;
  endKeyframeUrl?: string;
  durationSec: number;
  modelId: DirectorVideoModelId;
  transition: 'Cut' | 'Cross Dissolve' | 'Whip Pan' | 'Match Cut';
  status: SceneRenderStatus;
  videoUrl?: string;
  hue: number;
}

export interface DirectorScriptProject {
  id: string;
  title: string;
  logline: string;
  visualStyle: string;
  soundtrackMood: string;
  styleDna?: string;
  aspectRatio: '16:9' | '9:16';
  resolution: '720p' | '1080p';
  selectedModelId: DirectorVideoModelId;
  colorGrade?: DirectorColorGrade;
  scenes: StoryboardScene[];
  updatedAt: string;
}

export interface DirectorExecutionStep {
  label: string;
  status: 'done' | 'active';
}

export interface DirectorChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  executionSteps?: DirectorExecutionStep[];
  projectSnapshot?: DirectorScriptProject;
  providerUsed?: string;
}

export const INITIAL_DIRECTOR_PROJECT: DirectorScriptProject = {
  id: 'proj-initial-1',
  title: 'Midnight Velvet — Luxury Editorial Reel',
  logline:
    'An atmospheric three-shot visual study tracing golden rim light across velvet textures, rain-streaked glass, and slow anamorphic motion.',
  visualStyle: '35mm Anamorphic Cinema · Warm Amber & Deep Obsidian',
  soundtrackMood: 'Downtempo Analog Synth · Sub-Bass Pulse',
  aspectRatio: '16:9',
  resolution: '1080p',
  selectedModelId: 'wan-2.2',
  colorGrade: DEFAULT_COLOR_GRADE,
  updatedAt: '2026-12-09T10:00:00.000Z',
  scenes: [
    {
      id: 'scene-init-1',
      sceneNumber: 1,
      title: 'Establishing Silhouette',
      visualPrompt:
        'Wide anamorphic shot of a penthouse suite overlooking midnight city rain, warm golden rim light cutting through sheer silk curtains, shallow depth of field, 35mm film grain',
      cameraMotion: 'Smooth Cinematic Pan',
      lighting: 'Golden Backlight & Cool Rain Ambience',
      audioCue: 'Soft rain patter on glass, warm analog pad swell',
      durationSec: 5,
      modelId: 'wan-2.2',
      transition: 'Cross Dissolve',
      status: 'draft',
      hue: 0,
    },
    {
      id: 'scene-init-2',
      sceneNumber: 2,
      title: 'Close Motion Study',
      visualPrompt:
        'Slow-motion push-in on velvet fabric catching subtle amber specular highlights, delicate bokeh orbs drifting in foreground, photorealistic 8k cinema texture',
      cameraMotion: 'Dynamic Push-In',
      lighting: 'Softbox Key Light · Rim Accent',
      audioCue: 'Rhythmic sub-bass pulse enters',
      durationSec: 6,
      modelId: 'minimax-h3',
      transition: 'Match Cut',
      status: 'draft',
      hue: 2,
    },
    {
      id: 'scene-init-3',
      sceneNumber: 3,
      title: 'Final Orbit Reveal',
      visualPrompt:
        'Graceful 180-degree orbital camera sweep around subject framed by reflective twilight skyline, crisp neon reflections, high temporal coherence 60fps',
      cameraMotion: 'Orbit 360 Rotation',
      lighting: 'Violet & Magenta Skyline Rim',
      audioCue: 'Atmospheric synth resolve & fade out',
      durationSec: 5,
      modelId: 'ltx-2.5',
      transition: 'Cut',
      status: 'draft',
      hue: 1,
    },
  ],
};
