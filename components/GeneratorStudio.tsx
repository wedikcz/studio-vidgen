'use client';

import React, { useState, useRef } from 'react';
import {
  Sparkles,
  Wand2,
  Sliders,
  Play,
  Pause,
  RotateCcw,
  Film,
  Video,
  Image as ImageIcon,
  Check,
  Zap,
  Layers,
  Ratio,
  Clock,
  Palette,
  Camera,
  Download,
  Volume2,
  VolumeX,
  Plus,
  Trash2,
  Shuffle,
  LayoutGrid,
  Square,
  AlertCircle,
  Upload,
  X,
  Globe,
  Cpu,
  Music,
  GitCompare,
  FolderOpen,
  Rocket,
} from 'lucide-react';
import { MediaType, MediaItem } from '@/lib/types';
import {
  CHECKPOINTS,
  ASPECT_RATIOS,
  GRADIENTS,
  VIDEO_STYLES,
  VIDEO_DURATIONS,
  CAMERA_MOTIONS,
} from '@/lib/data';
import {
  DIRECTOR_VIDEO_MODELS,
  DirectorVideoModelId,
} from '@/lib/directorTypes';
import {
  createSyntheticVideoResult,
  detectSupportedVideoFormats,
  detectVideoExtension,
  type InterpolationMode,
  type SupportedVideoFormatInfo,
  type VideoExportFormat,
} from '@/lib/videoSynth';
import { createSyntheticImageDataUrl } from '@/lib/imageSynth';
import {
  checkContentModeration,
  getStoredModerationQueue,
  saveStoredModerationQueue,
} from '@/lib/moderation';
import { useAuth } from '@/lib/auth';
import { useOpenWeightPreferences } from '@/lib/openWeightModels';
import { useLanguage } from '@/lib/storageHooks';
import StudioTemplatesPanel from './StudioTemplatesPanel';
import StudioAudioPanel from './StudioAudioPanel';
import StudioComparePanel from './StudioComparePanel';
import StudioAssetTray from './StudioAssetTray';
import VideoGenShipPanel from './VideoGenShipPanel';
import AdaptiveSupportPanel, {
  ADAPTIVE_PROFILES,
  type AdaptiveProfileId,
} from './AdaptiveSupportPanel';
import type { StudioInjectionPayload, SuperpowerTab } from './AISuperpowersModal';

const subscribeStudioNoop = () => () => {};
const getStudioFormatsClient = () => JSON.stringify(detectSupportedVideoFormats());
const getStudioFormatsServer = () =>
  JSON.stringify([
    {
      id: 'auto',
      label: 'Auto (MP4 / WebM)',
      mimeType: 'video/webm',
      extension: 'webm',
      supported: true,
    },
  ]);

interface GeneratorStudioProps {
  initialMode?: MediaType;
  remixSource?: MediaItem | null;
  galleryAssets?: MediaItem[];
  injectedSuperpower?: StudioInjectionPayload | null;
  onOpenSuperpowers?: (tab?: SuperpowerTab) => void;
  onGenerationComplete: (newItem: MediaItem) => void;
  onGenerationFailed?: (failedAttempt: {
    mode: MediaType;
    prompt: string;
    negativePrompt: string;
    checkpoint: string;
    aspectRatio: string;
    resolution: string;
    errorMessage: string;
  }) => void;
  onClose?: () => void;
}

interface EnhancedMetadata {
  lightingStyle?: string;
  cameraShot?: string;
}

interface BatchSlot {
  id: string;
  prompt: string;
  seed: string;
  status: 'idle' | 'enhancing' | 'generating' | 'done' | 'error';
  progress: number;
  stage: string;
  enhancedMeta?: EnhancedMetadata;
  error?: string;
  result?: MediaItem;
}

const MAX_BATCH_SLOTS = 4;

const INITIAL_BATCH_SLOTS: BatchSlot[] = [
  {
    id: 'slot-1',
    prompt:
      'cinematic portrait, luxury silk lingerie, soft studio rim lighting, 85mm f/1.4 shallow depth of field',
    seed: '48291042',
    status: 'idle',
    progress: 0,
    stage: 'Ready',
  },
  {
    id: 'slot-2',
    prompt:
      'low-angle 35mm anamorphic shot, velvet evening gown, neon magenta rim bounce, atmospheric haze',
    seed: '73910485',
    status: 'idle',
    progress: 0,
    stage: 'Ready',
  },
];

function generateRandomSeedString(): string {
  return String(Math.floor(10000000 + Math.random() * 89999999));
}

function parseSeedValue(seedStr: string): number {
  const cleaned = seedStr.replace(/[^\d]/g, '');
  if (!cleaned) {
    return Math.floor(10000000 + Math.random() * 89999999);
  }
  const parsed = parseInt(cleaned, 10);
  return Number.isFinite(parsed) && parsed > 0
    ? parsed
    : Math.floor(10000000 + Math.random() * 89999999);
}

function extractTagsFromPrompt(prompt: string, mode: MediaType): string[] {
  const words = prompt.toLowerCase().split(/[ ,]+/);
  const matchedTags: string[] = mode === 'video' ? ['video'] : [];
  ['milf', 'blowjob', 'cumshot', 'big tits', 'anal', 'bbw', 'teen', 'cartoon'].forEach((t) => {
    if (words.some((w) => w.includes(t.replace(' ', '')) || prompt.toLowerCase().includes(t))) {
      matchedTags.push(t);
    }
  });
  if (mode === 'video' && matchedTags.length <= 1) {
    matchedTags.push('cinematic', '60fps');
  } else if (matchedTags.length === 0) {
    matchedTags.push('photoreal', 'glamour');
  }
  return matchedTags;
}

export default function GeneratorStudio({
  initialMode = 'image',
  remixSource = null,
  galleryAssets = [],
  injectedSuperpower = null,
  onOpenSuperpowers,
  onGenerationComplete,
  onGenerationFailed,
}: GeneratorStudioProps) {
  const { currentUser } = useAuth();
  const [selectedLang] = useLanguage();
  const isCs = selectedLang.code === 'cs';
  const { prefs: openWeightPrefs } = useOpenWeightPreferences();
  const formatsJson = React.useSyncExternalStore(
    subscribeStudioNoop,
    getStudioFormatsClient,
    getStudioFormatsServer
  );
  const supportedFormats = React.useMemo<SupportedVideoFormatInfo[]>(() => {
    try {
      return JSON.parse(formatsJson) as SupportedVideoFormatInfo[];
    } catch {
      return [];
    }
  }, [formatsJson]);
  const [mode, setMode] = useState<MediaType>(
    injectedSuperpower?.mode || remixSource?.mediaType || initialMode
  );
  const [studioView, setStudioView] = useState<
    'image' | 'video' | 'flick' | 'ship' | 'audio' | 'compare' | 'assets'
  >(injectedSuperpower?.mode || remixSource?.mediaType || initialMode);
  const [isBatchMode, setIsBatchMode] = useState<boolean>(false);

  // Single Prompt states
  const [prompt, setPrompt] = useState<string>(
    injectedSuperpower?.prompt ||
      remixSource?.prompt ||
      (initialMode === 'video'
        ? 'sensual cinematic slow-motion video, camera panning over silky velvet dress, soft focus rim lighting'
        : 'cinematic portrait, milf, luxury silk lingerie, soft studio rim lighting, 8k raw photo')
  );
  const [singleSeed, setSingleSeed] = useState<string>(
    remixSource?.seed ? String(remixSource.seed) : '48291042'
  );
  const [singleEnhancedMeta, setSingleEnhancedMeta] = useState<EnhancedMetadata | null>(
    injectedSuperpower?.lightingStyle || injectedSuperpower?.cameraShot
      ? {
          lightingStyle: injectedSuperpower.lightingStyle,
          cameraShot: injectedSuperpower.cameraShot,
        }
      : null
  );
  const [enhanceError, setEnhanceError] = useState<string | null>(null);
  const [moderationNotice, setModerationNotice] = useState<string | null>(null);

  // Batch Queue states (up to 4 parallel prompts)
  const [batchSlots, setBatchSlots] = useState<BatchSlot[]>(INITIAL_BATCH_SLOTS);
  const [isBatchGenerating, setIsBatchGenerating] = useState<boolean>(false);
  const [isBatchEnhancing, setIsBatchEnhancing] = useState<boolean>(false);

  // Shared model & canvas settings
  const [negativePrompt, setNegativePrompt] = useState<string>(
    injectedSuperpower?.negativePrompt ||
      remixSource?.negativePrompt ||
      'blurry, low quality, distorted anatomy, watermark, text, jitter'
  );
  const [checkpoint, setCheckpoint] = useState<string>(
    remixSource?.checkpoint ||
      (initialMode === 'video'
        ? DIRECTOR_VIDEO_MODELS[0].engineLabel
        : initialMode === 'flick'
        ? 'Anime Desire Illustrious v2.4'
        : CHECKPOINTS[0].name)
  );
  const [videoModelId, setVideoModelId] = useState<DirectorVideoModelId>('wan-2.2');
  const [i2vReferenceUrl, setI2vReferenceUrl] = useState<string>('');
  const [i2vEndReferenceUrl, setI2vEndReferenceUrl] = useState<string>('');
  const i2vInputRef = useRef<HTMLInputElement | null>(null);
  const i2vEndInputRef = useRef<HTMLInputElement | null>(null);
  const [aspectRatio, setAspectRatio] = useState<string>(remixSource?.aspectRatio || '16:9');
  const [resolution, setResolution] = useState<string>('1080p');

  // Video-specific options
  const [videoDuration, setVideoDuration] = useState<'5s' | '10s' | '15s'>('10s');
  const [videoStyle, setVideoStyle] = useState<string>(VIDEO_STYLES[0].name);
  const [cameraMotion, setCameraMotion] = useState<string>(CAMERA_MOTIONS[0].name);
  const [tryHfGradio, setTryHfGradio] = useState<boolean>(true);
  const [interpolationMode, setInterpolationMode] = useState<InterpolationMode>('smooth-morph');
  const [includeAudio, setIncludeAudio] = useState<boolean>(true);
  const [audioMood, setAudioMood] = useState<'ambient' | 'warm' | 'pulse'>('ambient');
  const [exportFormat, setExportFormat] = useState<VideoExportFormat>('auto');
  const [speedMultiplier, setSpeedMultiplier] = useState<number>(1);
  const [motionIntensity, setMotionIntensity] = useState<number>(1);
  const [captionText, setCaptionText] = useState<string>('');
  const [adaptiveProfile, setAdaptiveProfile] = useState<AdaptiveProfileId>('balanced');

  const selectedVideoModel =
    DIRECTOR_VIDEO_MODELS.find((m) => m.id === videoModelId) || DIRECTOR_VIDEO_MODELS[0];

  // Advanced options
  const [guidanceScale, setGuidanceScale] = useState<number>(7.5);
  const [loraStrength, setLoraStrength] = useState<number>(0.85);
  const [showAdvanced, setShowAdvanced] = useState<boolean>(false);

  // Single execution status & preview states
  const [isEnhancing, setIsEnhancing] = useState<boolean>(false);
  const [isGenerating, setIsGenerating] = useState<boolean>(false);
  const [generationStage, setGenerationStage] = useState<string>('Initializing...');
  const [progress, setProgress] = useState<number>(0);
  const [generatedPreview, setGeneratedPreview] = useState<MediaItem | null>(null);

  // Video player controls (single preview)
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [isPlaying, setIsPlaying] = useState<boolean>(true);
  const [isMuted, setIsMuted] = useState<boolean>(true);

  const nextSlotSeqRef = useRef<number>(3);

  const handleI2vUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setI2vReferenceUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleI2vEndUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setI2vEndReferenceUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSelectMode = (newMode: MediaType) => {
    setMode(newMode);
    setStudioView(newMode);
    if (newMode === 'video') {
      if (aspectRatio !== '16:9' && aspectRatio !== '9:16') {
        setAspectRatio('16:9');
      }
      setCheckpoint(selectedVideoModel.engineLabel);
      if (prompt.includes('portrait, milf') && !prompt.includes('video')) {
        setPrompt(
          'sensual cinematic slow-motion video, camera panning over silky velvet dress, soft focus rim lighting'
        );
      }
    } else if (newMode === 'flick') {
      setCheckpoint('Anime Desire Illustrious v2.4');
    } else if (DIRECTOR_VIDEO_MODELS.some((m) => m.engineLabel === checkpoint)) {
      setCheckpoint(CHECKPOINTS[0].name);
    }
  };

  // Call /api/gemini/enhance to expand short keywords into cinematic prompt with lighting & camera angles
  const requestPromptEnhancement = async (rawPrompt: string) => {
    const res = await fetch('/api/gemini/enhance', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        prompt: rawPrompt,
        mode,
        checkpoint: mode === 'video' ? selectedVideoModel.engineLabel : checkpoint,
      }),
    });

    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Prompt enhancement failed');
    }

    return data as {
      enhancedPrompt: string;
      negativePrompt?: string;
      lightingStyle?: string;
      cameraShot?: string;
    };
  };

  const handleEnhanceSinglePrompt = async () => {
    if (!prompt.trim() || isEnhancing) return;
    setIsEnhancing(true);
    setEnhanceError(null);
    try {
      const data = await requestPromptEnhancement(prompt);
      if (data.enhancedPrompt) {
        setPrompt(data.enhancedPrompt);
      }
      if (data.negativePrompt) {
        setNegativePrompt(data.negativePrompt);
      }
      setSingleEnhancedMeta({
        lightingStyle: data.lightingStyle,
        cameraShot: data.cameraShot,
      });
    } catch (err) {
      setEnhanceError(err instanceof Error ? err.message : 'Unable to enhance prompt right now.');
    } finally {
      setIsEnhancing(false);
    }
  };

  const handleEnhanceBatchSlot = async (slotId: string) => {
    const target = batchSlots.find((s) => s.id === slotId);
    if (!target || !target.prompt.trim() || target.status === 'enhancing') return;

    setBatchSlots((prev) =>
      prev.map((s) =>
        s.id === slotId ? { ...s, status: 'enhancing', error: undefined, stage: 'Enhancing…' } : s
      )
    );

    try {
      const data = await requestPromptEnhancement(target.prompt);
      setBatchSlots((prev) =>
        prev.map((s) =>
          s.id === slotId
            ? {
                ...s,
                prompt: data.enhancedPrompt || s.prompt,
                status: 'idle',
                stage: 'Enhanced',
                enhancedMeta: {
                  lightingStyle: data.lightingStyle,
                  cameraShot: data.cameraShot,
                },
              }
            : s
        )
      );
      if (data.negativePrompt) {
        setNegativePrompt(data.negativePrompt);
      }
    } catch (err) {
      setBatchSlots((prev) =>
        prev.map((s) =>
          s.id === slotId
            ? {
                ...s,
                status: 'error',
                error: err instanceof Error ? err.message : 'Enhancement failed',
                stage: 'Error',
              }
            : s
        )
      );
    }
  };

  const handleEnhanceAllBatchSlots = async () => {
    const activeSlots = batchSlots.filter((s) => s.prompt.trim().length > 0);
    if (activeSlots.length === 0 || isBatchEnhancing || isBatchGenerating) return;
    setIsBatchEnhancing(true);
    await Promise.all(activeSlots.map((slot) => handleEnhanceBatchSlot(slot.id)));
    setIsBatchEnhancing(false);
  };

  const handleAddBatchSlot = () => {
    if (batchSlots.length >= MAX_BATCH_SLOTS) return;
    const seq = nextSlotSeqRef.current++;
    const basePrompt = batchSlots[0]?.prompt || prompt;
    setBatchSlots((prev) => [
      ...prev,
      {
        id: `slot-${seq}-${Date.now()}`,
        prompt: basePrompt,
        seed: generateRandomSeedString(),
        status: 'idle',
        progress: 0,
        stage: 'Ready',
      },
    ]);
  };

  const handleRemoveBatchSlot = (slotId: string) => {
    if (batchSlots.length <= 1) return;
    setBatchSlots((prev) => prev.filter((s) => s.id !== slotId));
  };

  const handleUpdateBatchSlot = (slotId: string, patch: Partial<BatchSlot>) => {
    setBatchSlots((prev) => prev.map((s) => (s.id === slotId ? { ...s, ...patch } : s)));
  };

  const handleCreateSeedVariations = () => {
    const sourcePrompt =
      batchSlots.find((s) => s.prompt.trim())?.prompt.trim() || prompt.trim();
    if (!sourcePrompt) return;

    const existingSeeds = new Set<string>();
    const nextSlots: BatchSlot[] = Array.from({ length: MAX_BATCH_SLOTS }, (_, idx) => {
      let seed = generateRandomSeedString();
      while (existingSeeds.has(seed)) {
        seed = generateRandomSeedString();
      }
      existingSeeds.add(seed);

      const seq = nextSlotSeqRef.current++;
      return {
        id: `slot-var-${idx + 1}-${seq}`,
        prompt: sourcePrompt,
        seed,
        status: 'idle',
        progress: 0,
        stage: `Seed variation #${idx + 1}`,
      };
    });

    setBatchSlots(nextSlots);
  };

  // Core reusable single-item synthesis pipeline supporting custom seeds
  const executeGenerationTask = async (
    taskPrompt: string,
    seedValue: number,
    slotOffset: number,
    onProgress: (pct: number, stage: string) => void
  ): Promise<MediaItem> => {
    const trimmedPrompt = taskPrompt.trim();
    const hue = Math.abs(seedValue + slotOffset) % GRADIENTS.length;
    const matchedTags = extractTagsFromPrompt(trimmedPrompt, mode);
    const itemId = Date.now() + slotOffset * 17;

    if (mode === 'video') {
      const validRatio: '16:9' | '9:16' = aspectRatio === '9:16' ? '9:16' : '16:9';

      if (tryHfGradio && !i2vReferenceUrl && !i2vEndReferenceUrl) {
        onProgress(16, `Checking HF Gradio Space (${selectedVideoModel.name})…`);
        try {
          const hfRes = await fetch('/api/video/hf-clip', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ modelId: videoModelId, prompt: trimmedPrompt }),
          });
          const hfData = (await hfRes.json()) as { ok?: boolean; videoUrl?: string; provider?: string };
          if (
            hfRes.ok &&
            hfData.ok &&
            typeof hfData.videoUrl === 'string' &&
            hfData.videoUrl.startsWith('https://')
          ) {
            onProgress(100, `Real clip ready from ${hfData.provider || 'Hugging Face Space'}`);
            return {
              id: itemId,
              prompt: trimmedPrompt,
              negativePrompt: negativePrompt.trim(),
              tags: [...matchedTags, selectedVideoModel.id, 'hf-space'],
              likes: '1.5k',
              numericLikes: 1500,
              hue,
              mediaType: 'video',
              checkpoint: selectedVideoModel.engineLabel,
              aspectRatio: validRatio,
              createdAt: 'Just now',
              timestamp: new Date().toISOString(),
              featured: true,
              resolution: `${resolution} ${selectedVideoModel.fps}fps`,
              seed: seedValue,
              duration: videoDuration,
              style: videoStyle,
              cameraMotion,
              videoUrl: hfData.videoUrl,
              fps: selectedVideoModel.fps,
            };
          }
        } catch {
          // continue seamlessly to keyframe interpolation
        }
      }

      onProgress(24, `Synthesizing AI Keyframes (${selectedVideoModel.name})…`);

      const videoPayload = {
        prompt: trimmedPrompt,
        negativePrompt: negativePrompt.trim(),
        aspectRatio: validRatio,
        duration: videoDuration,
        style: videoStyle,
        cameraMotion,
        resolution: resolution === '720p' ? '720p' : '1080p',
        modelId: videoModelId,
        seed: seedValue,
        referenceImageUrl: i2vReferenceUrl || undefined,
        endReferenceImageUrl: i2vEndReferenceUrl || undefined,
      };

      let keyframes: string[] = [i2vReferenceUrl, i2vEndReferenceUrl].filter(Boolean);
      let videoProviderLabel = selectedVideoModel.name;
      try {
        const genRes = await fetch('/api/video/generate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(videoPayload),
        });
        const genData = await genRes.json();
        if (genData.provider) {
          videoProviderLabel = genData.provider;
        }
        if (Array.isArray(genData.keyframes) && genData.keyframes.length > 0) {
          const nextStart = i2vReferenceUrl || genData.keyframes[0];
          const nextEnd = i2vEndReferenceUrl || genData.keyframes[1] || genData.keyframes[0];
          keyframes = [nextStart, nextEnd].filter(Boolean);
        }
      } catch {
        videoProviderLabel = 'Local Motion Synthesizer (Fallback)';
      }

      onProgress(64, `Rendering ${selectedVideoModel.name} via ${videoProviderLabel}…`);
      const durSec = parseInt(videoDuration.replace('s', ''), 10) || 10;
      const synthResult = await createSyntheticVideoResult(
        trimmedPrompt,
        `${selectedVideoModel.name} · ${videoStyle}`,
        cameraMotion,
        durSec,
        validRatio,
        hue,
        {
          engineLabel: selectedVideoModel.name,
          interpolationMode,
          includeAudio,
          audioMood,
          exportFormat,
          speedMultiplier,
          motionIntensity,
          captionText: captionText.trim() || undefined,
          fpsOverride: ADAPTIVE_PROFILES[adaptiveProfile].fps,
          videoBitsPerSecond: ADAPTIVE_PROFILES[adaptiveProfile].bitrate,
        },
        keyframes
      );
      const outExt = synthResult?.extension || 'webm';

      onProgress(
        100,
        `Finalized ${outExt.toUpperCase()} clip${synthResult?.hasAudio ? ' + audio' : ''}`
      );

      return {
        id: itemId,
        prompt: trimmedPrompt,
        negativePrompt: negativePrompt.trim(),
        tags: [...matchedTags, selectedVideoModel.id],
        likes: '1.4k',
        numericLikes: 1400,
        hue,
        mediaType: 'video',
        checkpoint: selectedVideoModel.engineLabel,
        aspectRatio: validRatio,
        createdAt: 'Just now',
        timestamp: new Date().toISOString(),
        featured: true,
        resolution: `${resolution} ${selectedVideoModel.fps}fps`,
        seed: seedValue,
        duration: videoDuration,
        style: videoStyle,
        cameraMotion,
        videoUrl: synthResult?.url || '',
        imageUrl: keyframes[0] || undefined,
        fps: selectedVideoModel.fps,
      };
    }

    // Image / Flick mode: Real AI image generation endpoint with local canvas fallback
    onProgress(22, `Sampling ${checkpoint} (seed ${seedValue})…`);
    const resLabel = mode === 'flick' ? 'GIF / Flick' : resolution;
    let imageDataUrl = '';
    let imageProviderLabel = 'Local Canvas Synthesizer (Fallback)';

    try {
      onProgress(54, 'Running neural diffusion with fallback chain…');
      const imgRes = await fetch('/api/image/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: trimmedPrompt,
          negativePrompt: negativePrompt.trim(),
          aspectRatio,
          seed: seedValue,
          checkpoint,
          mode,
          modelId: openWeightPrefs.imageModelId,
        }),
      });
      const imgData = await imgRes.json();
      if (imgData.provider) {
        imageProviderLabel = imgData.provider;
      }
      if (imgRes.ok && !imgData.simulated && imgData.imageUrl) {
        imageDataUrl = imgData.imageUrl;
      }
    } catch {
      imageProviderLabel = 'Local Canvas Synthesizer (Fallback)';
    }

    if (!imageDataUrl) {
      onProgress(82, `Upstream unavailable — ${imageProviderLabel}…`);
      imageDataUrl = createSyntheticImageDataUrl({
        id: itemId,
        prompt: trimmedPrompt,
        checkpoint,
        aspectRatio,
        resolution: resLabel,
        seed: seedValue,
        hue,
        mediaType: mode,
      });
    }

    onProgress(100, `Rendered via ${imageProviderLabel}`);

    return {
      id: itemId,
      prompt: trimmedPrompt,
      negativePrompt: negativePrompt.trim(),
      tags: matchedTags,
      likes: '1.2k',
      numericLikes: 1200,
      hue,
      mediaType: mode,
      checkpoint,
      aspectRatio,
      createdAt: 'Just now',
      timestamp: new Date().toISOString(),
      featured: true,
      resolution: resLabel,
      seed: seedValue,
      duration: mode === 'flick' ? '0:04 loop' : undefined,
      imageUrl: imageDataUrl || undefined,
    };
  };

  const flagBlockedPrompt = (blockedPrompt: string, reason: string, riskScore: number) => {
    const queue = getStoredModerationQueue();
    saveStoredModerationQueue([
      {
        id: `mod-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        prompt: blockedPrompt,
        negativePrompt: negativePrompt.trim(),
        userId: currentUser?.id || 'guest-user',
        userEmail: currentUser?.email || 'guest@aethercut.studio',
        riskScore,
        reason,
        status: 'pending_review',
        createdAt: 'Just now',
      },
      ...queue,
    ]);
    onGenerationFailed?.({
      mode,
      prompt: blockedPrompt,
      negativePrompt: negativePrompt.trim(),
      checkpoint: mode === 'video' ? selectedVideoModel.engineLabel : checkpoint,
      aspectRatio,
      resolution,
      errorMessage: reason,
    });
  };

  // Single Prompt Generation
  const handleGenerateSingle = async () => {
    if (!prompt.trim() || isGenerating) return;

    setModerationNotice(null);
    const modCheck = checkContentModeration(prompt, negativePrompt);
    if (modCheck.isFlagged) {
      setModerationNotice(modCheck.reason);
      flagBlockedPrompt(prompt.trim(), modCheck.reason, modCheck.riskScore);
      return;
    }

    setIsGenerating(true);
    setProgress(5);
    setGenerationStage(
      mode === 'video'
        ? `Connecting to Free ${selectedVideoModel.name} Engine...`
        : 'Initializing Diffusion Checkpoint...'
    );

    const seedValue = parseSeedValue(singleSeed);

    try {
      const newItem = await executeGenerationTask(prompt, seedValue, 0, (pct, stage) => {
        setProgress(pct);
        setGenerationStage(stage);
      });
      setGeneratedPreview(newItem);
      setIsGenerating(false);
      onGenerationComplete(newItem);
    } catch (error) {
      console.error('Generation failure:', error);
      onGenerationFailed?.({
        mode,
        prompt: prompt.trim(),
        negativePrompt: negativePrompt.trim(),
        checkpoint: mode === 'video' ? selectedVideoModel.engineLabel : checkpoint,
        aspectRatio,
        resolution,
        errorMessage: error instanceof Error ? error.message : 'Generation request failed.',
      });
      setIsGenerating(false);
      setProgress(0);
    }
  };

  // Parallel Batch Generation (up to 4 prompts concurrently with custom seed variations)
  const handleGenerateBatch = async () => {
    const validSlots = batchSlots.slice(0, MAX_BATCH_SLOTS).filter((s) => s.prompt.trim().length > 0);
    if (validSlots.length === 0 || isBatchGenerating) return;

    setModerationNotice(null);
    setIsBatchGenerating(true);

    // Pre-screen each slot via automated moderation
    const allowedSlots: BatchSlot[] = [];
    for (const slot of validSlots) {
      const modCheck = checkContentModeration(slot.prompt, negativePrompt);
      if (modCheck.isFlagged) {
        flagBlockedPrompt(slot.prompt.trim(), modCheck.reason, modCheck.riskScore);
        handleUpdateBatchSlot(slot.id, {
          status: 'error',
          progress: 0,
          stage: 'Blocked by Moderation',
          error: modCheck.reason,
        });
      } else {
        allowedSlots.push(slot);
      }
    }

    if (allowedSlots.length === 0) {
      setModerationNotice('All queued prompts were flagged for compliance review.');
      setIsBatchGenerating(false);
      return;
    }

    // Initialize queued states for allowed slots
    setBatchSlots((prev) =>
      prev.map((slot) =>
        allowedSlots.some((a) => a.id === slot.id)
          ? {
              ...slot,
              status: 'generating',
              progress: 8,
              stage: 'Queued in parallel worker…',
              error: undefined,
            }
          : slot
      )
    );

    await Promise.all(
      allowedSlots.map(async (slot, idx) => {
        const resolvedSeed = parseSeedValue(slot.seed);
        if (!slot.seed.trim()) {
          handleUpdateBatchSlot(slot.id, { seed: String(resolvedSeed) });
        }

        try {
          const item = await executeGenerationTask(
            slot.prompt,
            resolvedSeed,
            idx + 1,
            (pct, stage) => {
              handleUpdateBatchSlot(slot.id, {
                progress: pct,
                stage,
                status: 'generating',
              });
            }
          );

          handleUpdateBatchSlot(slot.id, {
            status: 'done',
            progress: 100,
            stage: 'Published to Gallery',
            seed: String(resolvedSeed),
            result: item,
          });
          onGenerationComplete(item);
        } catch (err) {
          const message = err instanceof Error ? err.message : 'Batch slot failed.';
          handleUpdateBatchSlot(slot.id, {
            status: 'error',
            progress: 0,
            stage: 'Failed',
            error: message,
          });
          onGenerationFailed?.({
            mode,
            prompt: slot.prompt.trim(),
            negativePrompt: negativePrompt.trim(),
            checkpoint: mode === 'video' ? selectedVideoModel.engineLabel : checkpoint,
            aspectRatio,
            resolution,
            errorMessage: message,
          });
        }
      })
    );

    setIsBatchGenerating(false);
  };

  const togglePlay = () => {
    if (!videoRef.current) return;
    if (videoRef.current.paused) {
      videoRef.current.play();
      setIsPlaying(true);
    } else {
      videoRef.current.pause();
      setIsPlaying(false);
    }
  };

  const toggleMute = () => {
    if (!videoRef.current) return;
    videoRef.current.muted = !isMuted;
    setIsMuted(!isMuted);
  };

  const activeBatchCount = batchSlots.filter((s) => s.prompt.trim().length > 0).length;
  const completedBatchCount = batchSlots.filter((s) => s.status === 'done').length;

  return (
    <div
      id="generate"
      className="w-full rounded-2xl bg-[#13131c] border border-[#262636] p-5 sm:p-7 shadow-2xl relative overflow-hidden"
    >
      {/* Decorative Glow */}
      <div className="absolute top-0 right-0 w-80 h-80 bg-gradient-to-b from-[#e23be2]/10 to-transparent rounded-full blur-3xl pointer-events-none" />

      {/* Embedded Quick-Launch Prompt Templates & Agent Workflows Library */}
      {(studioView === 'image' || studioView === 'video' || studioView === 'flick') && (
        <StudioTemplatesPanel
          onApplyTemplate={(tpl) => {
            handleSelectMode(tpl.mode);
            setPrompt(tpl.prompt);
            setNegativePrompt(tpl.negativePrompt);
            setAspectRatio(tpl.aspectRatio);
            if (tpl.mode === 'video') {
              const matchModel = DIRECTOR_VIDEO_MODELS.find((m) => m.id === tpl.recommendedModelId);
              if (matchModel) setVideoModelId(matchModel.id);
            }
            setIsBatchMode(false);
          }}
          onApplyWorkflow={(wf) => {
            handleSelectMode(wf.mode);
            setPrompt(wf.starterPrompt);
            setNegativePrompt(wf.negativePrompt);
            setAspectRatio(wf.aspectRatio);
            setVideoDuration(wf.duration);
            if (wf.mode === 'video') {
              const matchModel = DIRECTOR_VIDEO_MODELS.find((m) => m.id === wf.recommendedModelId);
              if (matchModel) setVideoModelId(matchModel.id);
            }
            setIsBatchMode(false);
          }}
        />
      )}

      {/* Header */}
      <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4 mb-6 pb-4 border-b border-[#262636]">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#e23be2] to-[#7b5cff] shadow-[0_0_15px_#e23be2] flex items-center justify-center text-white shrink-0">
            {mode === 'video' ? <Video className="w-5 h-5" /> : <Sparkles className="w-5 h-5" />}
          </div>
          <div>
            <h2 className="text-xl font-bold text-white tracking-tight flex flex-wrap items-center gap-2">
              <span>
                {mode === 'video'
                  ? isCs
                    ? 'Open-Source Video Generátor'
                    : 'Open-Source Video Generator'
                  : isCs
                  ? 'AI Generační Studio'
                  : 'AI Generation Studio'}
              </span>
              <span className="text-xs px-2 py-0.5 rounded bg-[#171724] text-[#e23be2] border border-[#262636] font-mono font-bold">
                {mode === 'video' ? `${selectedVideoModel.name} · Free` : 'Open Diffusion · Free'}
              </span>
            </h2>
            <p className="text-xs text-[#9a9ab0]">
              {isBatchMode
                ? isCs
                  ? 'Fronta až 4 paralelních promptů s vlastními seed variacemi.'
                  : 'Queue up to 4 parallel prompts with custom seed variations and cinematic AI expansion.'
                : mode === 'video'
                ? isCs
                  ? 'Zero-key open-weight video pipeline s HF klipy, interpolací, audiem a MP4/WebM exportem.'
                  : '100% free open-source video diffusion with HF clips, interpolation, audio, and MP4/WebM export.'
                : isCs
                ? 'Vytvářejte obrázky, videa a smyčky se šablonami, ComfyUI i lokálním ukládáním do Galerie.'
                : 'Create high-resolution photos, videos, and looping flicks with free AI prompt expansion.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {onOpenSuperpowers && (
            <>
              <button
                type="button"
                onClick={() => onOpenSuperpowers('osint')}
                className="px-3 py-2 rounded-xl bg-[#171726] hover:bg-[#222236] border border-[#262636] hover:border-[#7b5cff]/45 text-xs font-bold text-white flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Globe className="w-3.5 h-3.5 text-[#7b5cff]" />
                <span>OSINT Hub</span>
              </button>
              <button
                type="button"
                onClick={() => onOpenSuperpowers('vision')}
                className="px-3 py-2 rounded-xl bg-[#171726] hover:bg-[#222236] border border-[#7b5cff]/45 text-xs font-bold text-white flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Wand2 className="w-3.5 h-3.5 text-[#e23be2]" />
                <span>AI Superpowers</span>
              </button>
            </>
          )}

          {/* Single vs Batch Mode Switcher */}
          {(studioView === 'image' || studioView === 'video' || studioView === 'flick') && (
            <div className="flex items-center p-1 rounded-xl bg-[#171724] border border-[#262636]">
              <button
                type="button"
                onClick={() => setIsBatchMode(false)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                  !isBatchMode
                    ? 'bg-[#26263a] text-white shadow-sm'
                    : 'text-[#9a9ab0] hover:text-white'
                }`}
              >
                <Square className="w-3.5 h-3.5" />
                <span>Single</span>
              </button>
              <button
                type="button"
                onClick={() => setIsBatchMode(true)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                  isBatchMode
                    ? 'bg-gradient-to-r from-[#e23be2] to-[#7b5cff] text-white shadow-sm'
                    : 'text-[#9a9ab0] hover:text-white'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                <span>Batch (4)</span>
              </button>
            </div>
          )}

          {/* Unified OpenGen-style Workspace Mode Switcher */}
          <div className="flex items-center p-1 rounded-xl bg-[#171724] border border-[#262636] overflow-x-auto max-w-full">
            {(
              [
                { id: 'image', label: isCs ? 'Obraz' : 'Image', icon: ImageIcon, isMedia: true },
                { id: 'video', label: isCs ? 'Video' : 'Open Video', icon: Video, isMedia: true },
                { id: 'ship', label: 'VideoGen Ship', icon: Rocket, isMedia: false },
                { id: 'flick', label: 'Flick', icon: Film, isMedia: true },
                { id: 'audio', label: isCs ? 'Audio & SFX' : 'Audio & SFX', icon: Music, isMedia: false },
                { id: 'compare', label: isCs ? 'Arena 2×' : 'Compare', icon: GitCompare, isMedia: false },
                { id: 'assets', label: isCs ? 'Assety' : 'Assets', icon: FolderOpen, isMedia: false },
              ] as const
            ).map((m) => {
              const Icon = m.icon;
              const isActive = studioView === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    if (m.isMedia) {
                      handleSelectMode(m.id as MediaType);
                    } else {
                      setStudioView(m.id);
                    }
                  }}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                    isActive
                      ? 'bg-gradient-to-r from-[#e23be2] to-[#7b5cff] text-white shadow-sm'
                      : 'text-[#9a9ab0] hover:text-white'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{m.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {studioView === 'ship' ? (
        <VideoGenShipPanel
          defaultPrompt={prompt}
          aspectRatio={aspectRatio}
          galleryAssets={galleryAssets}
          onPublishMaster={(item) => onGenerationComplete(item)}
        />
      ) : studioView === 'audio' ? (
        <StudioAudioPanel />
      ) : studioView === 'compare' ? (
        <StudioComparePanel
          defaultPrompt={prompt}
          aspectRatio={aspectRatio}
          onUseWinnerAsStartFrame={(imageUrl, nextPrompt) => {
            setI2vReferenceUrl(imageUrl);
            if (nextPrompt.trim()) setPrompt(nextPrompt.trim());
            handleSelectMode('video');
            setIsBatchMode(false);
          }}
        />
      ) : studioView === 'assets' ? (
        <StudioAssetTray
          assets={galleryAssets}
          onPickStartFrame={(imageUrl) => {
            setI2vReferenceUrl(imageUrl);
            handleSelectMode('video');
            setIsBatchMode(false);
          }}
          onPickEndFrame={(imageUrl) => {
            setI2vEndReferenceUrl(imageUrl);
            handleSelectMode('video');
            setIsBatchMode(false);
          }}
          onLoadPrompt={(item) => {
            setPrompt(item.prompt);
            if (item.negativePrompt) setNegativePrompt(item.negativePrompt);
            if (item.aspectRatio) setAspectRatio(item.aspectRatio);
            handleSelectMode(item.mediaType);
            setIsBatchMode(false);
          }}
        />
      ) : (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Form Controls (7 cols) */}
        <div className="lg:col-span-7 space-y-4">
          {!isBatchMode ? (
            <>
              {/* Single Prompt Input with embedded AI 'Prompt Enhancer' button inside the text input area */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="text-xs font-bold text-white flex items-center gap-1.5">
                    <span>{mode === 'video' ? 'Video Prompt Description' : 'Prompt Description'}</span>
                    <span className="text-[#e23be2]">*</span>
                  </label>

                  {/* Custom Seed control for single mode */}
                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] text-[#9a9ab0] font-medium">Seed</span>
                    <input
                      type="text"
                      value={singleSeed}
                      onChange={(e) => setSingleSeed(e.target.value.replace(/[^\d]/g, '').slice(0, 10))}
                      placeholder="Auto"
                      aria-label="Custom seed"
                      suppressHydrationWarning
                      className="w-24 px-2 py-1 rounded-lg bg-[#171724] border border-[#262636] focus:border-[#e23be2] focus:outline-none text-[11px] font-mono tabular-nums text-white"
                    />
                    <button
                      type="button"
                      onClick={() => setSingleSeed(generateRandomSeedString())}
                      title="Randomize seed"
                      className="p-1.5 rounded-lg bg-[#171724] hover:bg-[#1e1e2f] border border-[#262636] text-[#9a9ab0] hover:text-white transition-colors cursor-pointer"
                    >
                      <Shuffle className="w-3 h-3" />
                    </button>
                  </div>
                </div>

                {/* Unified Text Input Wrapper with embedded AI Prompt Enhancer button */}
                <div className="rounded-xl bg-[#171724] border border-[#262636] focus-within:border-[#e23be2] transition-colors overflow-hidden">
                  <textarea
                    rows={3}
                    value={prompt}
                    onChange={(e) => setPrompt(e.target.value)}
                    autoComplete="off"
                    autoCorrect="off"
                    spellCheck="false"
                    suppressHydrationWarning
                    placeholder={
                      mode === 'video'
                        ? 'Enter short keywords or scene beats (e.g. "cyberpunk alley rain neon") and click Prompt Enhancer…'
                        : 'Enter short keywords (e.g. "sunset balcony silk portrait") and click Prompt Enhancer…'
                    }
                    className="w-full p-3.5 pb-2 bg-transparent text-white text-sm placeholder-[#9a9ab0]/60 focus:outline-none resize-none leading-relaxed"
                  />

                  {/* Embedded Bottom Action Bar inside Text Input Area */}
                  <div className="px-3 py-2 border-t border-[#222234] bg-[#141420] flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#9a9ab0] min-w-0">
                      {singleEnhancedMeta?.cameraShot || singleEnhancedMeta?.lightingStyle ? (
                        <span className="truncate font-mono text-[#c6c6d8]">
                          {[singleEnhancedMeta.cameraShot, singleEnhancedMeta.lightingStyle]
                            .filter(Boolean)
                            .join(' · ')}
                        </span>
                      ) : (
                        <span>Expand short keywords with cinematic lighting &amp; camera angles</span>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={handleEnhanceSinglePrompt}
                      disabled={isEnhancing || !prompt.trim()}
                      className="text-xs font-bold px-3 py-1.5 rounded-lg bg-gradient-to-r from-[#7b5cff]/25 to-[#e23be2]/25 hover:from-[#7b5cff]/40 hover:to-[#e23be2]/40 text-white border border-[#7b5cff]/45 flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-45 shrink-0"
                    >
                      <Wand2
                        className={`w-3.5 h-3.5 text-[#e23be2] ${isEnhancing ? 'animate-spin' : ''}`}
                      />
                      <span>{isEnhancing ? 'Enhancing…' : 'Prompt Enhancer'}</span>
                    </button>
                  </div>
                </div>

                {enhanceError && (
                  <div className="mt-2 px-3 py-2 rounded-lg bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300 flex items-center gap-2">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>{enhanceError}</span>
                  </div>
                )}
              </div>

              {/* Quick presets */}
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                <span className="text-[11px] font-bold text-[#9a9ab0] shrink-0 mr-1">
                  {mode === 'video' ? 'Video Ideas:' : 'Quick Ideas:'}
                </span>
                {(mode === 'video'
                  ? [
                      'sensual slow-motion pan velvet lingerie',
                      'cyberpunk neon dance 360 orbit camera',
                      'beach sunset waves golden hour push-in',
                      'milf office chair dramatic lighting',
                      'anime illustrious action clip 60fps',
                    ]
                  : [
                      'milf luxury lingerie studio 8k',
                      'anime desireillustrious cyberpunk',
                      'big tits glamour sunset balcony',
                      'BBW photoreal natural sunlight',
                      'cumshot glistening 35mm film',
                    ]
                ).map((preset, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setPrompt(preset)}
                    className="px-2.5 py-1 rounded-lg bg-[#171724] hover:bg-[#1e1e2f] border border-[#262636] text-[11px] text-[#9a9ab0] hover:text-white shrink-0 transition-colors cursor-pointer"
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </>
          ) : (
            /* Batch Queue Mode: Up to 4 Parallel Prompts with Custom Seed Variations */
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-white">Parallel Prompt Queue</span>
                  <span className="text-xs font-mono tabular-nums px-2 py-0.5 rounded bg-[#171724] border border-[#262636] text-[#c6c6d8]">
                    {batchSlots.length} / {MAX_BATCH_SLOTS} slots
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleCreateSeedVariations}
                    disabled={isBatchGenerating}
                    className="px-2.5 py-1.5 rounded-lg bg-[#171724] hover:bg-[#1e1e2f] border border-[#262636] text-xs font-semibold text-[#c6c6d8] hover:text-white flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-45"
                  >
                    <Shuffle className="w-3.5 h-3.5 text-[#7b5cff]" />
                    <span>4× Seed Variations</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleEnhanceAllBatchSlots}
                    disabled={isBatchEnhancing || isBatchGenerating || activeBatchCount === 0}
                    className="px-2.5 py-1.5 rounded-lg bg-[#171724] hover:bg-[#1e1e2f] border border-[#7b5cff]/40 text-xs font-semibold text-white flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-45"
                  >
                    <Wand2
                      className={`w-3.5 h-3.5 text-[#e23be2] ${isBatchEnhancing ? 'animate-spin' : ''}`}
                    />
                    <span>{isBatchEnhancing ? 'Enhancing All…' : 'Enhance All'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleAddBatchSlot}
                    disabled={batchSlots.length >= MAX_BATCH_SLOTS || isBatchGenerating}
                    className="px-2.5 py-1.5 rounded-lg bg-[#e23be2]/15 hover:bg-[#e23be2]/25 border border-[#e23be2]/40 text-xs font-bold text-white flex items-center gap-1 transition-colors cursor-pointer disabled:opacity-40"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Prompt</span>
                  </button>
                </div>
              </div>

              <div className="space-y-3">
                {batchSlots.map((slot, index) => (
                  <div
                    key={slot.id}
                    className="rounded-xl bg-[#171724] border border-[#262636] focus-within:border-[#e23be2] transition-colors overflow-hidden"
                  >
                    {/* Slot Top Bar: Index + Custom Seed + Remove */}
                    <div className="px-3 py-2 bg-[#13131f] border-b border-[#222234] flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-mono font-bold text-[#e23be2]">
                          Slot #{index + 1}
                        </span>
                        <span className="text-[11px] text-[#9a9ab0]">
                          {slot.status === 'generating'
                            ? `${slot.progress}% · ${slot.stage}`
                            : slot.status === 'done'
                            ? 'Completed'
                            : slot.status === 'error'
                            ? 'Error'
                            : slot.stage}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <label
                          htmlFor={`seed-${slot.id}`}
                          className="text-[11px] text-[#9a9ab0] font-medium"
                        >
                          Seed
                        </label>
                        <input
                          id={`seed-${slot.id}`}
                          type="text"
                          value={slot.seed}
                          onChange={(e) =>
                            handleUpdateBatchSlot(slot.id, {
                              seed: e.target.value.replace(/[^\d]/g, '').slice(0, 10),
                            })
                          }
                          disabled={isBatchGenerating}
                          placeholder="Auto"
                          suppressHydrationWarning
                          className="w-24 px-2 py-1 rounded-md bg-[#0f0f17] border border-[#262636] focus:border-[#7b5cff] focus:outline-none text-[11px] font-mono tabular-nums text-white"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            handleUpdateBatchSlot(slot.id, { seed: generateRandomSeedString() })
                          }
                          disabled={isBatchGenerating}
                          title="Randomize seed"
                          className="p-1 rounded-md bg-[#0f0f17] hover:bg-[#1e1e2f] border border-[#262636] text-[#9a9ab0] hover:text-white transition-colors cursor-pointer disabled:opacity-45"
                        >
                          <Shuffle className="w-3 h-3" />
                        </button>

                        {batchSlots.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleRemoveBatchSlot(slot.id)}
                            disabled={isBatchGenerating}
                            title="Remove prompt slot"
                            className="p-1 rounded-md bg-[#0f0f17] hover:bg-rose-500/15 border border-[#262636] text-[#9a9ab0] hover:text-rose-400 transition-colors cursor-pointer disabled:opacity-45"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Textarea + Embedded In-Input Prompt Enhancer */}
                    <textarea
                      rows={2}
                      value={slot.prompt}
                      onChange={(e) =>
                        handleUpdateBatchSlot(slot.id, {
                          prompt: e.target.value,
                          status: slot.status === 'error' ? 'idle' : slot.status,
                          error: undefined,
                        })
                      }
                      disabled={isBatchGenerating}
                      autoComplete="off"
                      spellCheck="false"
                      suppressHydrationWarning
                      placeholder={`Prompt #${index + 1} keywords or cinematic description…`}
                      className="w-full px-3 pt-2.5 pb-1.5 bg-transparent text-white text-xs sm:text-sm placeholder-[#9a9ab0]/55 focus:outline-none resize-none leading-relaxed"
                    />

                    <div className="px-3 py-1.5 border-t border-[#222234]/80 bg-[#141420] flex flex-wrap items-center justify-between gap-2">
                      <div className="text-[11px] text-[#9a9ab0] truncate max-w-[65%]">
                        {slot.error ? (
                          <span className="text-rose-400">{slot.error}</span>
                        ) : slot.enhancedMeta?.cameraShot || slot.enhancedMeta?.lightingStyle ? (
                          <span className="font-mono text-[#c6c6d8]">
                            {[slot.enhancedMeta.cameraShot, slot.enhancedMeta.lightingStyle]
                              .filter(Boolean)
                              .join(' · ')}
                          </span>
                        ) : (
                          <span>Custom seed variation &amp; lighting cues</span>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => handleEnhanceBatchSlot(slot.id)}
                        disabled={
                          slot.status === 'enhancing' || isBatchGenerating || !slot.prompt.trim()
                        }
                        className="text-[11px] font-bold px-2.5 py-1 rounded-md bg-gradient-to-r from-[#7b5cff]/25 to-[#e23be2]/25 hover:from-[#7b5cff]/40 hover:to-[#e23be2]/40 text-white border border-[#7b5cff]/45 flex items-center gap-1 transition-all cursor-pointer disabled:opacity-45 shrink-0"
                      >
                        <Wand2
                          className={`w-3 h-3 text-[#e23be2] ${
                            slot.status === 'enhancing' ? 'animate-spin' : ''
                          }`}
                        />
                        <span>
                          {slot.status === 'enhancing' ? 'Enhancing…' : 'Prompt Enhancer'}
                        </span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Video Specific Controls: Open-Source Engine, I2V Reference Frame, Duration, Aspect Ratio, Style & Motion */}
          {mode === 'video' ? (
            <div className="space-y-3.5 pt-1">
              <div>
                <label className="text-xs font-bold text-white mb-1.5 flex items-center gap-1.5">
                  <Cpu className="w-3.5 h-3.5 text-[#e23be2]" />
                  <span>{isCs ? 'Open-Source Video Model' : 'Open-Source Video Model'}</span>
                </label>
                <select
                  value={videoModelId}
                  onChange={(e) => {
                    const nextId = e.target.value as DirectorVideoModelId;
                    setVideoModelId(nextId);
                    const spec = DIRECTOR_VIDEO_MODELS.find((m) => m.id === nextId);
                    if (spec) setCheckpoint(spec.engineLabel);
                  }}
                  suppressHydrationWarning
                  className="w-full p-2.5 rounded-xl bg-[#171724] border border-[#262636] text-xs font-semibold text-white focus:outline-none focus:border-[#e23be2] cursor-pointer"
                >
                  {DIRECTOR_VIDEO_MODELS.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} — {m.engineLabel}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="text-xs font-bold text-white mb-1.5 flex items-center gap-1.5">
                    <ImageIcon className="w-3.5 h-3.5 text-[#7b5cff]" />
                    <span>{isCs ? 'I2V Start Frame' : 'I2V Start Frame'}</span>
                  </label>
                  <input
                    ref={i2vInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleI2vUpload}
                    className="hidden"
                  />
                  {i2vReferenceUrl ? (
                    <div className="flex items-center justify-between gap-2 p-1.5 rounded-xl bg-[#171724] border border-[#e23be2]/50">
                      <div className="flex items-center gap-2 min-w-0">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={i2vReferenceUrl}
                          alt="I2V start frame"
                          className="w-8 h-8 rounded-lg object-cover shrink-0"
                        />
                        <span className="text-xs text-white truncate">
                          {isCs ? 'Start snímek zamčen' : 'Start Frame Locked'}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setI2vReferenceUrl('')}
                        aria-label="Clear I2V start frame image"
                        className="p-1.5 rounded-lg hover:bg-[#262636] text-[#9a9ab0] hover:text-white cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => i2vInputRef.current?.click()}
                      className="w-full p-2.5 rounded-xl bg-[#171724] hover:bg-[#1e1e2f] border border-dashed border-[#34344c] hover:border-[#e23be2] text-xs font-semibold text-[#c6c6d8] hover:text-white flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Upload className="w-3.5 h-3.5 text-[#e23be2]" />
                      <span>{isCs ? 'Nahrát Start Frame' : 'Upload Start Frame'}</span>
                    </button>
                  )}
                </div>

                <div>
                  <label className="text-xs font-bold text-white mb-1.5 flex items-center gap-1.5">
                    <ImageIcon className="w-3.5 h-3.5 text-[#e23be2]" />
                    <span>{isCs ? 'I2V End Frame (volitelné)' : 'I2V End Frame (Optional)'}</span>
                  </label>
                  <input
                    ref={i2vEndInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleI2vEndUpload}
                    className="hidden"
                  />
                  {i2vEndReferenceUrl ? (
                    <div className="flex items-center justify-between gap-2 p-1.5 rounded-xl bg-[#171724] border border-[#7b5cff]/50">
                      <div className="flex items-center gap-2 min-w-0">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={i2vEndReferenceUrl}
                          alt="I2V end frame"
                          className="w-8 h-8 rounded-lg object-cover shrink-0"
                        />
                        <span className="text-xs text-white truncate">
                          {isCs ? 'End snímek zamčen' : 'End Frame Locked'}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setI2vEndReferenceUrl('')}
                        aria-label="Clear I2V end frame image"
                        className="p-1.5 rounded-lg hover:bg-[#262636] text-[#9a9ab0] hover:text-white cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => i2vEndInputRef.current?.click()}
                      className="w-full p-2.5 rounded-xl bg-[#171724] hover:bg-[#1e1e2f] border border-dashed border-[#34344c] hover:border-[#7b5cff] text-xs font-semibold text-[#c6c6d8] hover:text-white flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Upload className="w-3.5 h-3.5 text-[#7b5cff]" />
                      <span>{isCs ? 'Nahrát End Frame' : 'Upload End Frame'}</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="text-xs font-bold text-white mb-1.5 flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-[#e23be2]" />
                    <span>Video Clip Length</span>
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {VIDEO_DURATIONS.map((dur) => (
                      <button
                        key={dur.value}
                        type="button"
                        onClick={() => setVideoDuration(dur.value as '5s' | '10s' | '15s')}
                        className={`p-2 rounded-xl text-xs font-bold transition-all cursor-pointer border text-center ${
                          videoDuration === dur.value
                            ? 'bg-[#1e1e2f] text-[#e23be2] border-[#e23be2] shadow-sm'
                            : 'bg-[#171724] text-[#9a9ab0] border-[#262636] hover:text-white'
                        }`}
                      >
                        <span className="block text-white text-xs">{dur.label}</span>
                        <span className="block text-[10px] text-[#9a9ab0]">{dur.name}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="text-xs font-bold text-white mb-1.5 flex items-center gap-1.5">
                    <Ratio className="w-3.5 h-3.5 text-[#7b5cff]" />
                    <span>Video Aspect Ratio</span>
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    {[
                      { label: '16:9', name: 'Cinematic Landscape' },
                      { label: '9:16', name: 'Story / Reel Vertical' },
                    ].map((ar) => (
                      <button
                        key={ar.label}
                        type="button"
                        onClick={() => setAspectRatio(ar.label)}
                        className={`p-2 rounded-xl text-xs font-bold transition-all cursor-pointer border text-center ${
                          aspectRatio === ar.label
                            ? 'bg-[#1e1e2f] text-[#e23be2] border-[#e23be2] shadow-sm'
                            : 'bg-[#171724] text-[#9a9ab0] border-[#262636] hover:text-white'
                        }`}
                      >
                        <span className="block text-white text-xs">{ar.label}</span>
                        <span className="block text-[10px] text-[#9a9ab0] truncate">{ar.name}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="text-xs font-bold text-white mb-1.5 flex items-center gap-1.5">
                    <Palette className="w-3.5 h-3.5 text-[#e23be2]" />
                    <span>Video Style</span>
                  </label>
                  <select
                    value={videoStyle}
                    onChange={(e) => setVideoStyle(e.target.value)}
                    autoComplete="off"
                    suppressHydrationWarning
                    className="w-full p-2.5 rounded-xl bg-[#171724] border border-[#262636] text-xs font-semibold text-white focus:outline-none focus:border-[#e23be2] cursor-pointer"
                  >
                    {VIDEO_STYLES.map((st) => (
                      <option key={st.id} value={st.name}>
                        {st.name} ({st.desc.slice(0, 25)}…)
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-xs font-bold text-white mb-1.5 flex items-center gap-1.5">
                    <Camera className="w-3.5 h-3.5 text-[#7b5cff]" />
                    <span>Camera Motion Style</span>
                  </label>
                  <select
                    value={cameraMotion}
                    onChange={(e) => setCameraMotion(e.target.value)}
                    autoComplete="off"
                    suppressHydrationWarning
                    className="w-full p-2.5 rounded-xl bg-[#171724] border border-[#262636] text-xs font-semibold text-white focus:outline-none focus:border-[#e23be2] cursor-pointer"
                  >
                    {CAMERA_MOTIONS.map((cm) => (
                      <option key={cm.id} value={cm.name}>
                        {cm.name} ({cm.desc.slice(0, 25)}…)
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Unified Interpolation, Audio, Export Format & HF Space Controls */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-2 border-t border-[#222234]">
                <div>
                  <label className="text-xs font-bold text-white mb-1.5 block">
                    {isCs ? 'Interpolace snímků' : 'Frame Interpolation'}
                  </label>
                  <select
                    value={interpolationMode}
                    onChange={(e) => setInterpolationMode(e.target.value as InterpolationMode)}
                    className="w-full p-2.5 rounded-xl bg-[#171724] border border-[#262636] text-xs font-semibold text-white"
                  >
                    <option value="smooth-morph">Smooth morph (optical ease)</option>
                    <option value="directional-blend">Directional blend wipe</option>
                    <option value="ken-burns">Ken Burns cut + dissolve</option>
                  </select>
                </div>

                <div>
                  <label className="text-xs font-bold text-white mb-1.5 block">
                    {isCs ? 'Výstupní formát' : 'Export Container'}
                  </label>
                  <select
                    value={exportFormat}
                    onChange={(e) => setExportFormat(e.target.value as VideoExportFormat)}
                    className="w-full p-2.5 rounded-xl bg-[#171724] border border-[#262636] text-xs font-semibold text-white"
                  >
                    {supportedFormats.map((fmt) => (
                      <option key={fmt.id} value={fmt.id}>
                        {fmt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <label className="flex items-center gap-2 text-xs text-[#e4e4ef] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={tryHfGradio}
                    onChange={(e) => setTryHfGradio(e.target.checked)}
                    className="accent-[#e23be2]"
                  />
                  <span>
                    {isCs
                      ? 'Nejdřív zkusit reálný klip z HF Space'
                      : 'Try HF Gradio Space for real clip first'}
                  </span>
                </label>

                <div className="flex items-center gap-2">
                  <label className="flex items-center gap-2 text-xs text-[#e4e4ef] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={includeAudio}
                      onChange={(e) => setIncludeAudio(e.target.checked)}
                      className="accent-[#7b5cff]"
                    />
                    <span>{isCs ? 'Ambientní zvuk' : 'Audio track'}</span>
                  </label>
                  {includeAudio && (
                    <select
                      value={audioMood}
                      onChange={(e) => setAudioMood(e.target.value as 'ambient' | 'warm' | 'pulse')}
                      className="px-2 py-1 rounded-lg bg-[#171724] border border-[#262636] text-[11px] text-white"
                    >
                      <option value="ambient">Ambient</option>
                      <option value="warm">Warm</option>
                      <option value="pulse">Pulse</option>
                    </select>
                  )}
                </div>
              </div>

              {/* Advanced Shot Controls + Adaptive Support inside Video Mode */}
              <div className="rounded-xl bg-[#101018] border border-[#262636] p-3 space-y-2.5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px] text-[#9a9ab0]">
                      <span>{isCs ? 'Rychlost videa' : 'Playback Speed'}</span>
                      <span className="font-mono tabular-nums text-white">{speedMultiplier.toFixed(2)}×</span>
                    </div>
                    <input
                      type="range"
                      min={0.5}
                      max={1.75}
                      step={0.05}
                      value={speedMultiplier}
                      onChange={(e) => setSpeedMultiplier(Number(e.target.value))}
                      className="w-full accent-[#e23be2]"
                    />
                  </div>
                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px] text-[#9a9ab0]">
                      <span>{isCs ? 'Intenzita pohybu kamery' : 'Motion Intensity'}</span>
                      <span className="font-mono tabular-nums text-white">{Math.round(motionIntensity * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      min={0.2}
                      max={1.5}
                      step={0.05}
                      value={motionIntensity}
                      onChange={(e) => setMotionIntensity(Number(e.target.value))}
                      className="w-full accent-[#7b5cff]"
                    />
                  </div>
                </div>
                <input
                  type="text"
                  value={captionText}
                  onChange={(e) => setCaptionText(e.target.value)}
                  placeholder={isCs ? 'Volitelný titulek přímo do videa…' : 'Optional baked-in subtitle / caption…'}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-[#171724] border border-[#262636] text-xs text-white placeholder-[#9a9ab0]/60 focus:outline-none focus:border-[#e23be2]"
                />
              </div>

              <AdaptiveSupportPanel
                prompt={prompt}
                activeProfile={adaptiveProfile}
                compact
                onApplyProfile={(spec) => {
                  setAdaptiveProfile(spec.id);
                  setExportFormat(spec.exportFormat);
                }}
                onApplyModel={(modelId) => {
                  setVideoModelId(modelId);
                  const found = DIRECTOR_VIDEO_MODELS.find((m) => m.id === modelId);
                  if (found) setCheckpoint(found.engineLabel);
                }}
              />
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-1">
                <div>
                  <label className="text-xs font-bold text-white mb-1.5 flex items-center gap-1.5">
                    <Layers className="w-3.5 h-3.5 text-[#e23be2]" />
                    <span>Model Checkpoint</span>
                  </label>
                  <select
                    value={checkpoint}
                    onChange={(e) => setCheckpoint(e.target.value)}
                    autoComplete="off"
                    suppressHydrationWarning
                    className="w-full p-2.5 rounded-xl bg-[#171724] border border-[#262636] text-xs font-semibold text-white focus:outline-none focus:border-[#e23be2] cursor-pointer"
                  >
                    {CHECKPOINTS.map((cp) => (
                      <option key={cp.id} value={cp.name}>
                        {cp.name} ({cp.tag})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-xs font-bold text-white mb-1.5 flex items-center gap-1.5">
                    <Zap className="w-3.5 h-3.5 text-[#7b5cff]" />
                    <span>Quality / Resolution</span>
                  </label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {['1K', '2K', '4K'].map((res) => (
                      <button
                        key={res}
                        type="button"
                        onClick={() => setResolution(res)}
                        className={`py-2 rounded-xl text-xs font-bold transition-all cursor-pointer border ${
                          resolution === res
                            ? 'bg-[#1e1e2f] text-[#e23be2] border-[#e23be2]'
                            : 'bg-[#171724] text-[#9a9ab0] border-[#262636] hover:text-white'
                        }`}
                      >
                        {res}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-white mb-1.5 flex items-center gap-1.5">
                  <Ratio className="w-3.5 h-3.5 text-[#e23be2]" />
                  <span>Aspect Ratio</span>
                </label>
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                  {ASPECT_RATIOS.map((ar) => (
                    <button
                      key={ar.label}
                      type="button"
                      onClick={() => setAspectRatio(ar.label)}
                      className={`flex flex-col items-center justify-center p-2 rounded-xl border text-center transition-all cursor-pointer ${
                        aspectRatio === ar.label
                          ? 'bg-[#1e1e2f] border-[#e23be2] text-white shadow-sm'
                          : 'bg-[#171724] border-[#262636] text-[#9a9ab0] hover:text-white'
                      }`}
                    >
                      <span className="text-xs font-bold text-white">{ar.label}</span>
                      <span className="text-[10px] text-[#9a9ab0] truncate">{ar.name}</span>
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}

          {/* Toggle Advanced Options */}
          <div>
            <button
              type="button"
              onClick={() => setShowAdvanced(!showAdvanced)}
              className="text-xs text-[#9a9ab0] hover:text-white flex items-center gap-1.5 font-semibold py-1 cursor-pointer"
            >
              <Sliders className="w-3.5 h-3.5 text-[#7b5cff]" />
              <span>
                {showAdvanced
                  ? 'Hide Advanced Options'
                  : 'Show Advanced Options (LoRA, CFG, Negative)'}
              </span>
            </button>

            {showAdvanced && (
              <div className="mt-3 p-3.5 rounded-xl bg-[#171724]/70 border border-[#262636] space-y-3 animate-in fade-in duration-150">
                <div>
                  <label className="text-xs font-medium text-[#9a9ab0] mb-1 block">
                    Negative Prompt
                  </label>
                  <input
                    type="text"
                    value={negativePrompt}
                    onChange={(e) => setNegativePrompt(e.target.value)}
                    autoComplete="off"
                    autoCorrect="off"
                    spellCheck="false"
                    suppressHydrationWarning
                    className="w-full p-2.5 rounded-lg bg-[#13131c] border border-[#262636] text-xs text-white placeholder-[#9a9ab0]/50"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <div className="flex justify-between text-xs mb-1">
                      <span className="text-[#9a9ab0]">LoRA Strength</span>
                      <span className="text-white font-bold font-mono tabular-nums">
                        {loraStrength.toFixed(2)}
                      </span>
                    </div>
                    <input
                      type="range"
                      min="0.1"
                      max="1.5"
                      step="0.05"
                      value={loraStrength}
                      onChange={(e) => setLoraStrength(parseFloat(e.target.value))}
                      suppressHydrationWarning
                      className="w-full accent-[#e23be2]"
                    />
                  </div>

                  <div>
                    <div className="flex justify-between text-xs mb-1">
                      <span className="text-[#9a9ab0]">CFG Guidance</span>
                      <span className="text-white font-bold font-mono tabular-nums">
                        {guidanceScale.toFixed(1)}
                      </span>
                    </div>
                    <input
                      type="range"
                      min="3"
                      max="15"
                      step="0.5"
                      value={guidanceScale}
                      onChange={(e) => setGuidanceScale(parseFloat(e.target.value))}
                      suppressHydrationWarning
                      className="w-full accent-[#7b5cff]"
                    />
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Moderation Safety Alert */}
          {moderationNotice && (
            <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/35 text-amber-200 text-xs flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-400" />
              <span>{moderationNotice}</span>
            </div>
          )}

          {/* Action Generate Button */}
          <div className="pt-2">
            {isBatchMode ? (
              <button
                type="button"
                onClick={handleGenerateBatch}
                disabled={isBatchGenerating || activeBatchCount === 0}
                className="w-full py-3.5 px-6 rounded-xl font-bold text-white text-base bg-gradient-to-r from-[#e23be2] to-[#7b5cff] hover:brightness-110 active:scale-[0.99] transition-all shadow-[0_4px_25px_rgba(226,59,226,0.35)] flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                {isBatchGenerating ? (
                  <>
                    <RotateCcw className="w-5 h-5 animate-spin" />
                    <span>Running {activeBatchCount} Parallel Generations…</span>
                  </>
                ) : (
                  <>
                    <LayoutGrid className="w-4 h-4" />
                    <span>
                      Generate Batch ({activeBatchCount}{' '}
                      {activeBatchCount === 1 ? 'Prompt' : 'Parallel Prompts'})
                    </span>
                  </>
                )}
              </button>
            ) : (
              <button
                type="button"
                onClick={handleGenerateSingle}
                disabled={isGenerating || !prompt.trim()}
                className="w-full py-3.5 px-6 rounded-xl font-bold text-white text-base bg-gradient-to-r from-[#e23be2] to-[#7b5cff] hover:brightness-110 active:scale-[0.99] transition-all shadow-[0_4px_25px_rgba(226,59,226,0.35)] flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                {isGenerating ? (
                  <>
                    <RotateCcw className="w-5 h-5 animate-spin" />
                    <span>
                      {mode === 'video' ? `Generating ${selectedVideoModel.name}` : 'Synthesizing'} ({progress}%)…
                    </span>
                  </>
                ) : (
                  <>
                    <Play className="w-4 h-4 fill-white" />
                    <span>
                      {mode === 'video'
                        ? `Generate Free Video (${videoDuration})`
                        : `Generate Free ${mode.toUpperCase()}`}
                    </span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>

        {/* Right Live Preview Canvas (5 cols) */}
        <div className="lg:col-span-5 flex flex-col justify-center p-4 rounded-xl bg-[#171724] border border-[#262636] min-h-[380px]">
          {isBatchMode ? (
            /* 2x2 Parallel Batch Preview Grid */
            <div className="w-full h-full flex flex-col justify-between space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-white flex items-center gap-1.5">
                  <LayoutGrid className="w-3.5 h-3.5 text-[#e23be2]" />
                  <span>Parallel Batch Matrix</span>
                </span>
                <span className="font-mono tabular-nums text-[#9a9ab0]">
                  {completedBatchCount}/{batchSlots.length} ready
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 flex-1">
                {batchSlots.map((slot, idx) => (
                  <div
                    key={slot.id}
                    className="rounded-xl bg-[#11111a] border border-[#262636] overflow-hidden flex flex-col justify-between min-h-[175px]"
                  >
                    {slot.status === 'done' && slot.result ? (
                      <div className="flex flex-col h-full">
                        <div className="relative flex-1 bg-black flex items-center justify-center overflow-hidden min-h-[125px]">
                          {slot.result.mediaType === 'video' && slot.result.videoUrl ? (
                            <video
                              src={slot.result.videoUrl}
                              autoPlay
                              loop
                              muted
                              playsInline
                              controls
                              className="w-full h-full max-h-[160px] object-cover"
                            />
                          ) : slot.result.imageUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={slot.result.imageUrl}
                              alt={slot.result.prompt}
                              className="w-full h-full max-h-[160px] object-cover"
                            />
                          ) : (
                            <div
                              className="w-full h-full flex items-center justify-center p-3 text-center"
                              style={{
                                background: GRADIENTS[slot.result.hue % GRADIENTS.length],
                              }}
                            >
                              <span className="text-[11px] font-bold text-white line-clamp-2">
                                {slot.result.prompt}
                              </span>
                            </div>
                          )}

                          <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded bg-black/70 text-[10px] font-mono text-white border border-white/15">
                            #{idx + 1}
                          </span>
                        </div>

                        <div className="px-2.5 py-2 border-t border-[#222234] flex items-center justify-between gap-2 text-[10px] text-[#9a9ab0]">
                          <span className="font-mono tabular-nums truncate">
                            Seed: {slot.result.seed}
                          </span>
                          <span className="text-emerald-400 font-semibold shrink-0">Ready</span>
                        </div>
                      </div>
                    ) : slot.status === 'generating' ? (
                      <div className="p-3.5 flex flex-col justify-between h-full">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="font-mono font-bold text-[#e23be2]">Slot #{idx + 1}</span>
                          <span className="font-mono tabular-nums text-white">{slot.progress}%</span>
                        </div>

                        <div className="my-auto space-y-2 text-center py-2">
                          <RotateCcw className="w-5 h-5 text-[#e23be2] animate-spin mx-auto" />
                          <p className="text-[11px] text-[#c6c6d8] line-clamp-2">{slot.stage}</p>
                        </div>

                        <div className="space-y-1.5">
                          <div className="w-full h-1.5 rounded-full bg-[#1b1b29] overflow-hidden">
                            <div
                              className="h-full bg-gradient-to-r from-[#e23be2] to-[#7b5cff] transition-all duration-200"
                              style={{ width: `${slot.progress}%` }}
                            />
                          </div>
                          <div className="text-[10px] font-mono tabular-nums text-[#9a9ab0]">
                            Seed: {slot.seed || 'Auto'}
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="p-3.5 flex flex-col justify-between h-full">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="font-mono font-bold text-[#c6c6d8]">Slot #{idx + 1}</span>
                          <span className="font-mono tabular-nums text-[#9a9ab0]">
                            Seed: {slot.seed || 'Auto'}
                          </span>
                        </div>

                        <p className="text-xs text-[#9a9ab0] line-clamp-3 my-auto">
                          {slot.prompt.trim() || 'Empty prompt slot — enter keywords on the left.'}
                        </p>

                        <div className="text-[10px] text-[#6d6d85] font-mono">
                          {slot.status === 'error' ? (
                            <span className="text-rose-400">{slot.error}</span>
                          ) : (
                            <span>Queued for parallel run</span>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          ) : isGenerating ? (
            <div className="w-full flex flex-col items-center justify-center text-center p-6 space-y-4">
              <div className="relative w-20 h-20 flex items-center justify-center">
                <div className="absolute inset-0 rounded-full border-4 border-[#262636]" />
                <div
                  className="absolute inset-0 rounded-full border-4 border-[#e23be2] border-t-transparent animate-spin"
                  style={{ animationDuration: '0.8s' }}
                />
                {mode === 'video' ? (
                  <Video className="w-7 h-7 text-[#e23be2]" />
                ) : (
                  <Sparkles className="w-7 h-7 text-[#e23be2]" />
                )}
              </div>
              <div>
                <h4 className="text-sm font-bold text-white mb-1">
                  {mode === 'video'
                    ? `Synthesizing ${selectedVideoModel.name} Clip…`
                    : 'Generating high-fidelity output…'}
                </h4>
                <p className="text-xs text-[#9a9ab0] max-w-xs mx-auto">{generationStage}</p>
              </div>

              <div className="w-full bg-[#13131c] h-2 rounded-full overflow-hidden border border-[#262636]">
                <div
                  className="bg-gradient-to-r from-[#e23be2] to-[#7b5cff] h-full transition-all duration-300"
                  style={{ width: `${progress}%` }}
                />
              </div>

              <div className="flex items-center gap-3 text-[11px] text-[#9a9ab0] font-mono tabular-nums">
                <span>Aspect: {aspectRatio}</span>
                <span>·</span>
                <span>{mode === 'video' ? `Length: ${videoDuration}` : `Quality: ${resolution}`}</span>
                <span>·</span>
                <span>Seed: {singleSeed || 'Auto'}</span>
              </div>
            </div>
          ) : generatedPreview ? (
            <div className="w-full flex flex-col items-center space-y-3">
              {generatedPreview.mediaType === 'video' && generatedPreview.videoUrl ? (
                <div className="w-full rounded-xl overflow-hidden bg-black border border-[#262636] relative shadow-2xl group">
                  <video
                    ref={videoRef}
                    src={generatedPreview.videoUrl}
                    autoPlay
                    loop
                    muted={isMuted}
                    playsInline
                    className={`w-full ${
                      generatedPreview.aspectRatio === '9:16'
                        ? 'aspect-[9/16] max-h-[360px] object-cover mx-auto'
                        : 'aspect-[16/9] object-cover'
                    }`}
                  />

                  <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col justify-between p-3">
                    <div className="flex items-center justify-between text-xs text-white">
                      <span className="px-2 py-0.5 rounded bg-black/60 backdrop-blur-sm border border-white/20 font-mono text-[10px]">
                        {generatedPreview.checkpoint} · {generatedPreview.fps || 30} FPS
                      </span>
                      <span className="px-2 py-0.5 rounded bg-black/60 text-[10px] text-white">
                        {generatedPreview.duration}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={togglePlay}
                          className="p-2 rounded-full bg-white/20 hover:bg-white/30 text-white backdrop-blur-sm transition-colors cursor-pointer"
                        >
                          {isPlaying ? (
                            <Pause className="w-4 h-4" />
                          ) : (
                            <Play className="w-4 h-4 fill-white" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={toggleMute}
                          className="p-2 rounded-full bg-white/20 hover:bg-white/30 text-white backdrop-blur-sm transition-colors cursor-pointer"
                        >
                          {isMuted ? (
                            <VolumeX className="w-4 h-4" />
                          ) : (
                            <Volume2 className="w-4 h-4" />
                          )}
                        </button>
                      </div>

                      <a
                        href={generatedPreview.videoUrl}
                        download={`aethercut-video-${generatedPreview.id}.${detectVideoExtension(generatedPreview.videoUrl)}`}
                        className="px-2.5 py-1.5 rounded-lg bg-[#e23be2] hover:bg-[#e23be2]/80 text-white text-xs font-bold flex items-center gap-1 transition-colors cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>
                          {isCs ? 'Stáhnout' : 'Download'} {detectVideoExtension(generatedPreview.videoUrl).toUpperCase()}
                        </span>
                      </a>
                    </div>
                  </div>
                </div>
              ) : generatedPreview.imageUrl ? (
                <div className="w-full rounded-xl overflow-hidden bg-black border border-[#262636] shadow-2xl">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={generatedPreview.imageUrl}
                    alt={generatedPreview.prompt}
                    className="w-full max-h-[340px] object-contain mx-auto"
                  />
                </div>
              ) : (
                <div
                  className="w-full aspect-[3/4] max-h-[300px] rounded-xl overflow-hidden shadow-2xl relative flex items-center justify-center p-4"
                  style={{
                    background: GRADIENTS[generatedPreview.hue % GRADIENTS.length],
                  }}
                >
                  <div className="absolute inset-0 bg-black/20" />
                  <div className="relative text-center p-4 z-10">
                    <span className="text-xs font-black tracking-widest uppercase px-3 py-1 rounded bg-black/40 text-white backdrop-blur-sm border border-white/20">
                      AI {generatedPreview.mediaType.toUpperCase()} READY
                    </span>
                    <p className="text-xs text-white/90 mt-3 font-medium line-clamp-3 max-w-xs">
                      &ldquo;{generatedPreview.prompt}&rdquo;
                    </p>
                    <div className="mt-4 flex items-center justify-center gap-2 text-[11px] text-white/80">
                      <span className="px-2 py-0.5 rounded bg-black/30">
                        {generatedPreview.resolution}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-black/30">
                        {generatedPreview.aspectRatio}
                      </span>
                    </div>
                  </div>
                </div>
              )}

              <div className="w-full flex items-center justify-between text-xs text-[#9a9ab0] px-1">
                <span className="text-[#2ecc71] flex items-center gap-1 font-bold">
                  <Check className="w-3.5 h-3.5" /> Published to Community Gallery
                </span>
                <span className="font-mono tabular-nums">Seed: {generatedPreview.seed}</span>
              </div>
            </div>
          ) : (
            <div className="text-center p-6 space-y-3 mx-auto">
              <div className="w-14 h-14 mx-auto rounded-2xl bg-[#13131c] border border-[#262636] flex items-center justify-center text-[#7b5cff]">
                {mode === 'video' ? <Video className="w-7 h-7" /> : <ImageIcon className="w-7 h-7" />}
              </div>
              <div>
                <h4 className="text-sm font-bold text-white mb-1">
                  {mode === 'video' ? `${selectedVideoModel.name} Player` : 'Canvas Preview'}
                </h4>
                <p className="text-xs text-[#9a9ab0] max-w-xs">
                  {mode === 'video'
                    ? 'Free open-source video diffusion clips with AI keyframe motion and I2V support will appear here.'
                    : `Your generated ${mode} will appear here and automatically publish to the community feed.`}
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
      )}
    </div>
  );
}
