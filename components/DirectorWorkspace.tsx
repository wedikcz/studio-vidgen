'use client';

import React, { useState, useRef, useEffect, useMemo } from 'react';
import {
  Play,
  Pause,
  Volume2,
  VolumeX,
  SkipBack,
  SkipForward,
  Film,
  FileText,
  Layers,
  Plus,
  Trash2,
  Download,
  Check,
  Loader2,
  Cpu,
  Video,
  UploadCloud,
  Wand2,
  Palette,
  SlidersHorizontal,
  Eye,
  EyeOff,
  RotateCcw,
  FileDown,
  Mic,
  Globe,
  Music,
  Clapperboard,
} from 'lucide-react';
import type { SuperpowerTab } from './AISuperpowersModal';
import {
  DEFAULT_COLOR_GRADE,
  DIRECTOR_LUT_PRESETS,
  DIRECTOR_VIDEO_MODELS,
  DirectorColorGrade,
  DirectorLutId,
  DirectorScriptProject,
  DirectorVideoModelId,
  StoryboardScene,
  computeColorGradeVisuals,
} from '@/lib/directorTypes';
import { CAMERA_MOTIONS, GRADIENTS } from '@/lib/data';
import {
  createSyntheticVideoResult,
  createMasterTimelineVideoResult,
  detectVideoExtension,
} from '@/lib/videoSynth';
import { createAmbientSoundtrackDataUrl } from '@/lib/audioSynth';
import { MediaItem } from '@/lib/types';
import { useTranslations } from '@/lib/i18n';
import { useOpenWeightPreferences } from '@/lib/openWeightModels';
import DirectorProjectSwitcher from './DirectorProjectSwitcher';

interface DirectorWorkspaceProps {
  project: DirectorScriptProject;
  projects: DirectorScriptProject[];
  activeProjectId: string;
  onProjectChange: (next: DirectorScriptProject) => void;
  onSwitchProject: (projectId: string) => void;
  onCreateProject: (title?: string) => void;
  onDuplicateProject: (projectId: string) => void;
  onDeleteProject: (projectId: string) => void;
  onPublishMedia: (item: MediaItem) => void;
  onOpenSuperpowers?: (tab?: SuperpowerTab) => void;
  onLogFailedGeneration?: (info: {
    prompt: string;
    checkpoint: string;
    aspectRatio: string;
    resolution: string;
    errorMessage: string;
  }) => void;
}

function formatTimecode(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  const tenths = Math.floor((seconds % 1) * 10);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
}

export default function DirectorWorkspace({
  project,
  projects,
  activeProjectId,
  onProjectChange,
  onSwitchProject,
  onCreateProject,
  onDuplicateProject,
  onDeleteProject,
  onPublishMedia,
  onOpenSuperpowers,
  onLogFailedGeneration,
}: DirectorWorkspaceProps) {
  const t = useTranslations();
  const { prefs: openWeightPrefs } = useOpenWeightPreferences();
  const [activeSection, setActiveSection] = useState<'storyboard' | 'script'>('storyboard');
  const [activeSceneIndex, setActiveSceneIndex] = useState<number>(0);
  const [isTimelinePlaying, setIsTimelinePlaying] = useState<boolean>(false);
  const [isMuted, setIsMuted] = useState<boolean>(true);
  const [sceneElapsedSec, setSceneElapsedSec] = useState<number>(0);
  const [isRenderingAll, setIsRenderingAll] = useState<boolean>(false);
  const [renderStatusText, setRenderStatusText] = useState<string>('');
  const [publishedToast, setPublishedToast] = useState<boolean>(false);
  const [enhancingSceneId, setEnhancingSceneId] = useState<string | null>(null);
  const [voicingSceneId, setVoicingSceneId] = useState<string | null>(null);
  const [sceneEnhanceError, setSceneEnhanceError] = useState<{
    sceneId: string;
    message: string;
  } | null>(null);
  const [isLutBypassed, setIsLutBypassed] = useState<boolean>(false);
  const [showGradeTune, setShowGradeTune] = useState<boolean>(false);
  const [isExportingScene, setIsExportingScene] = useState<boolean>(false);
  const [isExportingMaster, setIsExportingMaster] = useState<boolean>(false);
  const [ambientScoreEnabled, setAmbientScoreEnabled] = useState<boolean>(true);
  const [ambientAudioUrl, setAmbientAudioUrl] = useState<string>('');

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const ambientAudioRef = useRef<HTMLAudioElement | null>(null);

  const colorGrade = project.colorGrade || DEFAULT_COLOR_GRADE;
  const gradeVisuals = useMemo(
    () => computeColorGradeVisuals(colorGrade, isLutBypassed),
    [colorGrade, isLutBypassed]
  );

  const safeSceneIndex =
    project.scenes.length === 0
      ? 0
      : Math.min(activeSceneIndex, project.scenes.length - 1);
  const activeScene = project.scenes[safeSceneIndex] || null;

  const totalDurationSec = useMemo(
    () => project.scenes.reduce((sum, s) => sum + (s.durationSec || 5), 0),
    [project.scenes]
  );

  const elapsedOffsetBeforeActive = useMemo(
    () =>
      project.scenes
        .slice(0, safeSceneIndex)
        .reduce((sum, s) => sum + (s.durationSec || 5), 0),
    [project.scenes, safeSceneIndex]
  );

  const totalPlayheadSec = elapsedOffsetBeforeActive + sceneElapsedSec;
  const readyCount = project.scenes.filter((s) => s.status === 'ready' && s.videoUrl).length;

  // Draft timer fallback when timeline plays across unrendered scenes
  useEffect(() => {
    if (!isTimelinePlaying || !activeScene) return;
    if (activeScene.videoUrl) return; // driven by HTML5 <video> events

    const interval = setInterval(() => {
      setSceneElapsedSec((prev) => {
        const next = prev + 0.1;
        if (next >= activeScene.durationSec) {
          if (safeSceneIndex < project.scenes.length - 1) {
            setActiveSceneIndex(safeSceneIndex + 1);
          } else {
            setIsTimelinePlaying(false);
            setActiveSceneIndex(0);
          }
          return 0;
        }
        return next;
      });
    }, 100);

    return () => clearInterval(interval);
  }, [isTimelinePlaying, activeScene, safeSceneIndex, project.scenes.length]);

  // Sync HTML5 video play/pause when active scene has videoUrl
  useEffect(() => {
    const vid = videoRef.current;
    if (!vid || !activeScene?.videoUrl) return;
    vid.muted = isMuted;
    if (isTimelinePlaying) {
      vid.play().catch(() => {});
    } else {
      vid.pause();
    }
  }, [isTimelinePlaying, activeScene?.id, activeScene?.videoUrl, isMuted]);

  // Sync AI voiceover audio playback with timeline & mute toggle
  useEffect(() => {
    const aud = audioRef.current;
    if (!aud || !activeScene?.audioUrl) return;
    aud.muted = isMuted;
    if (isTimelinePlaying && !isMuted) {
      aud.currentTime = 0;
      aud.play().catch(() => {});
    } else {
      aud.pause();
    }
  }, [isTimelinePlaying, activeScene?.id, activeScene?.audioUrl, isMuted]);

  // Procedural free WAV ambient soundtrack matched to project mood
  useEffect(() => {
    let cancelled = false;
    Promise.resolve().then(() => {
      if (cancelled) return;
      if (!ambientScoreEnabled) {
        setAmbientAudioUrl('');
        return;
      }
      const url = createAmbientSoundtrackDataUrl(project.soundtrackMood, 8);
      setAmbientAudioUrl(url);
    });
    return () => {
      cancelled = true;
    };
  }, [project.soundtrackMood, ambientScoreEnabled]);

  useEffect(() => {
    const amb = ambientAudioRef.current;
    if (!amb || !ambientAudioUrl) return;
    amb.volume = 0.32;
    amb.muted = isMuted || !ambientScoreEnabled;
    if (isTimelinePlaying && !isMuted && ambientScoreEnabled) {
      amb.play().catch(() => {});
    } else {
      amb.pause();
    }
  }, [isTimelinePlaying, isMuted, ambientScoreEnabled, ambientAudioUrl]);

  const handleGenerateSceneVoiceover = async (scene: StoryboardScene) => {
    if (voicingSceneId) return;
    const scriptText = (scene.audioCue || scene.visualPrompt).trim();
    if (!scriptText) return;

    setVoicingSceneId(scene.id);
    setSceneEnhanceError(null);
    try {
      const res = await fetch('/api/gemini/voiceover', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: scriptText,
          voiceName: scene.voiceName || 'Kore',
          style: 'Intimate cinematic film narrator',
          audioModelId: openWeightPrefs.audioModelId,
          hfSpacesEnabled: openWeightPrefs.hfSpacesEnabled,
        }),
      });
      const data = await res.json();
      if (!res.ok || data.error) {
        throw new Error(data.error || 'Voiceover synthesis failed');
      }

      if (!data.simulated && data.audioUrl) {
        handleUpdateScene(scene.id, {
          audioUrl: data.audioUrl,
          voiceName: data.voiceName || 'Kore',
        });
        setIsMuted(false);
      } else if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
        window.speechSynthesis.speak(new SpeechSynthesisUtterance(scriptText));
        setIsMuted(false);
      }
    } catch (err) {
      setSceneEnhanceError({
        sceneId: scene.id,
        message: err instanceof Error ? err.message : 'Unable to generate scene voiceover.',
      });
    } finally {
      setVoicingSceneId(null);
    }
  };

  const handleSelectGlobalModel = (modelId: DirectorVideoModelId) => {
    onProjectChange({
      ...project,
      selectedModelId: modelId,
      scenes: project.scenes.map((s) => ({ ...s, modelId })),
      updatedAt: new Date().toISOString(),
    });
  };

  const handleUpdateScene = (sceneId: string, patch: Partial<StoryboardScene>) => {
    onProjectChange({
      ...project,
      scenes: project.scenes.map((s) => (s.id === sceneId ? { ...s, ...patch } : s)),
      updatedAt: new Date().toISOString(),
    });
  };

  const handleUpdateColorGrade = (patch: Partial<DirectorColorGrade>) => {
    setIsLutBypassed(false);
    onProjectChange({
      ...project,
      colorGrade: {
        ...colorGrade,
        ...patch,
      },
      updatedAt: new Date().toISOString(),
    });
  };

  const handleResetColorGrade = () => {
    setIsLutBypassed(false);
    onProjectChange({
      ...project,
      colorGrade: DEFAULT_COLOR_GRADE,
      updatedAt: new Date().toISOString(),
    });
  };

  const handleEnhanceScenePrompt = async (scene: StoryboardScene) => {
    if (!scene.visualPrompt.trim() || enhancingSceneId) return;
    setEnhancingSceneId(scene.id);
    setSceneEnhanceError(null);
    try {
      const res = await fetch('/api/gemini/enhance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: scene.visualPrompt,
          mode: 'video',
          checkpoint: scene.modelId,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to enhance scene prompt');
      }
      if (data.enhancedPrompt) {
        handleUpdateScene(scene.id, {
          visualPrompt: data.enhancedPrompt,
          lighting: data.lightingStyle || scene.lighting,
        });
      }
    } catch (err) {
      setSceneEnhanceError({
        sceneId: scene.id,
        message: err instanceof Error ? err.message : 'Unable to enhance scene prompt.',
      });
    } finally {
      setEnhancingSceneId(null);
    }
  };

  const handleAddScene = () => {
    const nextNum = project.scenes.length + 1;
    const newScene: StoryboardScene = {
      id: `scene-${Date.now()}`,
      sceneNumber: nextNum,
      title: `Scene ${nextNum}`,
      visualPrompt:
        'Atmospheric cinematic transition shot, soft rim lighting, 35mm depth of field, 60fps smooth tracking',
      cameraMotion: CAMERA_MOTIONS[0].name,
      lighting: 'Soft Volumetric Rim Light',
      audioCue: 'Subtle ambient texture transition',
      durationSec: 5,
      modelId: project.selectedModelId,
      transition: 'Cross Dissolve',
      status: 'draft',
      hue: nextNum % GRADIENTS.length,
    };
    onProjectChange({
      ...project,
      scenes: [...project.scenes, newScene],
      updatedAt: new Date().toISOString(),
    });
  };

  const handleDeleteScene = (sceneId: string) => {
    if (project.scenes.length <= 1) return;
    const remaining = project.scenes
      .filter((s) => s.id !== sceneId)
      .map((s, idx) => ({ ...s, sceneNumber: idx + 1 }));
    onProjectChange({
      ...project,
      scenes: remaining,
      updatedAt: new Date().toISOString(),
    });
    if (safeSceneIndex >= remaining.length) {
      setActiveSceneIndex(Math.max(0, remaining.length - 1));
    }
  };

  const renderSingleScene = async (
    scene: StoryboardScene,
    currentScenes: StoryboardScene[]
  ): Promise<{ updatedScenes: StoryboardScene[]; generatedItem?: MediaItem }> => {
    const modelSpec =
      DIRECTOR_VIDEO_MODELS.find((m) => m.id === scene.modelId) || DIRECTOR_VIDEO_MODELS[0];

    const markRendering = currentScenes.map((s) =>
      s.id === scene.id ? { ...s, status: 'rendering' as const } : s
    );
    onProjectChange({ ...project, scenes: markRendering });

    try {
      // Call free open-source video diffusion route for AI start & end keyframes
      let keyframes: string[] = [scene.keyframeUrl, scene.endKeyframeUrl].filter(
        (u): u is string => Boolean(u)
      );

      try {
        const genRes = await fetch('/api/video/generate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            prompt: `${scene.visualPrompt}, ${project.visualStyle}, ${scene.lighting}`,
            aspectRatio: project.aspectRatio,
            duration: `${Math.min(Math.max(scene.durationSec, 5), 15)}s`,
            style: modelSpec.name,
            cameraMotion: scene.cameraMotion,
            resolution: project.resolution,
            modelId: scene.modelId,
            seed: scene.sceneNumber * 1000 + scene.hue + 42,
            referenceImageUrl: scene.keyframeUrl || undefined,
          }),
        });
        if (genRes.ok) {
          const genData = await genRes.json();
          if (Array.isArray(genData.keyframes) && genData.keyframes.length > 0) {
            keyframes = genData.keyframes;
            if (genData.provider) {
              setRenderStatusText(
                genData.fallbackUsed
                  ? `${genData.provider} · encoding motion…`
                  : `Frames via ${genData.provider} · encoding…`
              );
            }
          } else {
            setRenderStatusText('Local motion synthesizer fallback · encoding…');
          }
        }
      } catch {
        setRenderStatusText('Local motion synthesizer fallback · encoding…');
      }

      const synth = await createSyntheticVideoResult(
        scene.visualPrompt,
        `${modelSpec.name} · ${scene.title}`,
        scene.cameraMotion,
        scene.durationSec,
        project.aspectRatio,
        scene.hue,
        {
          engineLabel: modelSpec.name,
          interpolationMode: 'smooth-morph',
          includeAudio: ambientScoreEnabled,
          audioMood: 'ambient',
          exportFormat: 'auto',
        },
        keyframes
      );
      const videoUrl = synth?.url || '';

      const updatedScenes = markRendering.map((s) =>
        s.id === scene.id
          ? {
              ...s,
              status: 'ready' as const,
              videoUrl,
              keyframeUrl: keyframes[0] || s.keyframeUrl,
              endKeyframeUrl: keyframes[1] || s.endKeyframeUrl,
            }
          : s
      );

      onProjectChange({
        ...project,
        scenes: updatedScenes,
        updatedAt: new Date().toISOString(),
      });

      const publishedItem: MediaItem = {
        id: Date.now() + scene.sceneNumber,
        prompt: scene.visualPrompt,
        negativePrompt: 'jitter, flicker, low frame rate, artifacts',
        tags: ['director', modelSpec.id, 'storyboard'],
        likes: '1',
        numericLikes: 1,
        hue: scene.hue,
        mediaType: 'video',
        checkpoint: modelSpec.engineLabel,
        aspectRatio: project.aspectRatio,
        createdAt: 'Just now',
        timestamp: new Date().toISOString(),
        featured: true,
        resolution: `${project.resolution} ${modelSpec.fps}fps`,
        duration: `${scene.durationSec}s`,
        style: project.visualStyle,
        cameraMotion: scene.cameraMotion,
        videoUrl,
        imageUrl: keyframes[0] || undefined,
        fps: modelSpec.fps,
        seed: Math.floor(Math.random() * 99999999),
      };

      onPublishMedia(publishedItem);

      return { updatedScenes, generatedItem: publishedItem };
    } catch (err) {
      const errorScenes = markRendering.map((s) =>
        s.id === scene.id ? { ...s, status: 'error' as const } : s
      );
      onProjectChange({ ...project, scenes: errorScenes });
      onLogFailedGeneration?.({
        prompt: scene.visualPrompt,
        checkpoint: modelSpec.engineLabel,
        aspectRatio: project.aspectRatio,
        resolution: project.resolution,
        errorMessage: err instanceof Error ? err.message : 'Scene render failed.',
      });
      return { updatedScenes: errorScenes };
    }
  };

  const handleRenderSceneClick = async (scene: StoryboardScene) => {
    if (isRenderingAll || scene.status === 'rendering') return;
    setRenderStatusText(`Rendering Scene ${scene.sceneNumber} (${scene.modelId.toUpperCase()})…`);
    await renderSingleScene(scene, project.scenes);
    setRenderStatusText('');
  };

  const handleRenderFullTimeline = async () => {
    if (isRenderingAll || project.scenes.length === 0) return;
    setIsRenderingAll(true);

    let workingScenes = [...project.scenes];
    for (let i = 0; i < workingScenes.length; i++) {
      const scene = workingScenes[i];
      setActiveSceneIndex(i);
      setSceneElapsedSec(0);
      setRenderStatusText(
        `Rendering Scene ${i + 1} of ${workingScenes.length} with ${scene.modelId.toUpperCase()}…`
      );
      const res = await renderSingleScene(scene, workingScenes);
      workingScenes = res.updatedScenes;
    }

    setIsRenderingAll(false);
    setRenderStatusText('');
    setActiveSceneIndex(0);
    setSceneElapsedSec(0);
    setIsTimelinePlaying(true);
  };

  const handleDownloadMasterOrScene = async () => {
    if (!activeScene?.videoUrl || isExportingScene) return;
    const isDefaultGrade =
      isLutBypassed ||
      (colorGrade.lutId === DEFAULT_COLOR_GRADE.lutId &&
        colorGrade.contrast === DEFAULT_COLOR_GRADE.contrast &&
        colorGrade.saturation === DEFAULT_COLOR_GRADE.saturation &&
        colorGrade.vignette === DEFAULT_COLOR_GRADE.vignette);

    setIsExportingScene(true);
    let downloadUrl = activeScene.videoUrl;
    let downloadExt: 'mp4' | 'webm' = detectVideoExtension(activeScene.videoUrl);
    let shouldRevoke = false;

    try {
      if (!isDefaultGrade) {
        const modelSpec =
          DIRECTOR_VIDEO_MODELS.find((m) => m.id === activeScene.modelId) ||
          DIRECTOR_VIDEO_MODELS[0];
        const gradedResult = await createSyntheticVideoResult(
          activeScene.visualPrompt,
          `${modelSpec.name} · ${activeScene.title}`,
          activeScene.cameraMotion,
          activeScene.durationSec,
          project.aspectRatio,
          activeScene.hue,
          {
            cssFilter: gradeVisuals.cssFilter,
            overlayBackground: gradeVisuals.overlayBackground,
            overlayOpacity: gradeVisuals.overlayOpacity,
            vignetteOpacity: gradeVisuals.vignetteOpacity,
            engineLabel: modelSpec.name,
            interpolationMode: 'smooth-morph',
            includeAudio: ambientScoreEnabled,
            audioMood: 'ambient',
            exportFormat: 'auto',
          },
          [activeScene.keyframeUrl, activeScene.endKeyframeUrl].filter(
            (u): u is string => Boolean(u)
          )
        );
        if (gradedResult?.url) {
          downloadUrl = gradedResult.url;
          downloadExt = gradedResult.extension;
          shouldRevoke = true;
        }
      }

      const a = document.createElement('a');
      a.href = downloadUrl;
      const slug = (project.title || 'director-project')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-');
      a.download = `${slug}-scene-${activeScene.sceneNumber}.${downloadExt}`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    } finally {
      if (shouldRevoke) {
        setTimeout(() => URL.revokeObjectURL(downloadUrl), 5000);
      }
      setIsExportingScene(false);
    }
  };

  const handleExportMasterFilm = async () => {
    if (isExportingMaster || project.scenes.length === 0) return;
    setIsExportingMaster(true);
    setRenderStatusText(`Stitching ${project.scenes.length} scenes into Master Film (MP4/WebM)…`);
    let masterUrl = '';
    try {
      const masterResult = await createMasterTimelineVideoResult(
        project.scenes.map((s) => ({
          title: s.title,
          visualPrompt: s.visualPrompt,
          cameraMotion: s.cameraMotion,
          durationSec: s.durationSec,
          modelId: s.modelId,
          transition: s.transition,
          hue: s.hue,
          keyframes: [s.keyframeUrl, s.endKeyframeUrl].filter((u): u is string => Boolean(u)),
        })),
        project.aspectRatio,
        {
          ...(isLutBypassed
            ? {}
            : {
                cssFilter: gradeVisuals.cssFilter,
                overlayBackground: gradeVisuals.overlayBackground,
                overlayOpacity: gradeVisuals.overlayOpacity,
                vignetteOpacity: gradeVisuals.vignetteOpacity,
              }),
          interpolationMode: 'smooth-morph',
          includeAudio: ambientScoreEnabled,
          audioMood: 'ambient',
          exportFormat: 'auto',
        }
      );

      if (masterResult?.url) {
        masterUrl = masterResult.url;
        const a = document.createElement('a');
        a.href = masterUrl;
        const slug = (project.title || 'director-master')
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-');
        a.download = `${slug}-master-film.${masterResult.extension}`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
      }
    } finally {
      if (masterUrl) {
        setTimeout(() => URL.revokeObjectURL(masterUrl), 5000);
      }
      setRenderStatusText('');
      setIsExportingMaster(false);
    }
  };

  const handleExportScriptMarkdown = () => {
    const activeLut = gradeVisuals.preset;
    const lines: string[] = [
      `# ${project.title || 'Untitled AI Director Project'}`,
      '',
      `- **Logline:** ${project.logline}`,
      `- **Visual & Color Direction:** ${project.visualStyle}`,
      `- **Soundtrack & Audio Mood:** ${project.soundtrackMood}`,
      `- **Format:** ${project.aspectRatio} · ${project.resolution} · ${totalDurationSec}s total (${project.scenes.length} scenes)`,
      `- **Color Grade / LUT:** ${isLutBypassed ? 'Bypassed (Raw)' : `${activeLut.name} (Intensity ${colorGrade.intensity}%, Contrast ${colorGrade.contrast}%, Saturation ${colorGrade.saturation}%, Vignette ${colorGrade.vignette}%)`}`,
      '',
      '---',
      '',
      '## Storyboard Scene Breakdown',
      '',
      ...project.scenes.flatMap((scene) => [
        `### Scene ${String(scene.sceneNumber).padStart(2, '0')}: ${scene.title} (${scene.durationSec}s)`,
        `- **Model:** ${scene.modelId}`,
        `- **Camera Motion:** ${scene.cameraMotion}`,
        `- **Lighting:** ${scene.lighting}`,
        `- **Transition:** ${scene.transition}`,
        `- **Audio Cue:** ${scene.audioCue}`,
        `- **Visual Prompt:** ${scene.visualPrompt}`,
        '',
      ]),
    ];

    const blob = new Blob([lines.join('\n')], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const slug = (project.title || 'director-script')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-');
    a.download = `${slug}-script.md`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 3000);
  };

  const handlePublishTimelineToGallery = () => {
    if (!activeScene) return;
    const modelSpec =
      DIRECTOR_VIDEO_MODELS.find((m) => m.id === activeScene.modelId) || DIRECTOR_VIDEO_MODELS[0];
    onPublishMedia({
      id: Date.now(),
      prompt: `${project.title}: ${project.scenes.map((s) => s.title).join(' → ')} — ${activeScene.visualPrompt}`,
      tags: ['director-cut', modelSpec.id, 'timeline'],
      likes: '1',
      numericLikes: 1,
      hue: activeScene.hue,
      mediaType: 'video',
      checkpoint: modelSpec.engineLabel,
      aspectRatio: project.aspectRatio,
      createdAt: 'Just now',
      timestamp: new Date().toISOString(),
      featured: true,
      resolution: `${project.resolution} ${modelSpec.fps}fps`,
      duration: `${totalDurationSec}s`,
      style: project.visualStyle,
      cameraMotion: activeScene.cameraMotion,
      videoUrl: activeScene.videoUrl,
      fps: modelSpec.fps,
      seed: Math.floor(Math.random() * 99999999),
    });
    setPublishedToast(true);
    setTimeout(() => setPublishedToast(false), 2500);
  };

  const handleSelectTimelineScene = (idx: number) => {
    setActiveSceneIndex(idx);
    setSceneElapsedSec(0);
  };

  const handlePrevScene = () => {
    setSceneElapsedSec(0);
    setActiveSceneIndex((prev) => (prev > 0 ? prev - 1 : project.scenes.length - 1));
  };

  const handleNextScene = () => {
    setSceneElapsedSec(0);
    setActiveSceneIndex((prev) => (prev < project.scenes.length - 1 ? prev + 1 : 0));
  };

  return (
    <section className="flex flex-col h-full bg-[#0a0a0f] overflow-hidden">
      {/* Top Execution Workspace Header */}
      <div className="px-5 py-3 border-b border-[#1f1f2d] bg-[#111118] flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <DirectorProjectSwitcher
              projects={projects}
              activeProjectId={activeProjectId}
              onSwitchProject={onSwitchProject}
              onCreateProject={onCreateProject}
              onDuplicateProject={onDuplicateProject}
              onDeleteProject={onDeleteProject}
              onSaveProject={() =>
                onProjectChange({ ...project, updatedAt: new Date().toISOString() })
              }
            />
            <input
              type="text"
              value={project.title}
              onChange={(e) =>
                onProjectChange({
                  ...project,
                  title: e.target.value,
                  updatedAt: new Date().toISOString(),
                })
              }
              aria-label="Project title"
              suppressHydrationWarning
              className="text-sm sm:text-base font-bold text-white bg-transparent border border-transparent hover:border-[#2a2a3e] focus:border-[#e23be2]/60 focus:bg-[#0b0b10] rounded-md px-1.5 py-0.5 focus:outline-none truncate max-w-xs sm:max-w-sm flex-1 min-w-[140px] transition-colors"
            />
            <span className="hidden 2xl:inline-flex items-center gap-1 text-[11px] font-medium text-emerald-400/90 shrink-0">
              <Check className="w-3 h-3" />
              <span>{t.director.autoSaved}</span>
            </span>
          </div>
          <div className="text-xs text-[#9494a8] font-mono tabular-nums flex items-center gap-2 mt-0.5">
            <span>
              {project.scenes.length} {t.director.scenes}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {totalDurationSec}s {t.director.total}
            </span>
            <span aria-hidden="true">·</span>
            <span>{project.aspectRatio}</span>
            <span aria-hidden="true">·</span>
            <span>{project.resolution}</span>
            <span aria-hidden="true">·</span>
            <span>
              {readyCount}/{project.scenes.length} {t.director.rendered}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {/* Aspect Ratio & Resolution */}
          <div className="hidden sm:flex items-center p-0.5 rounded-lg bg-[#0b0b10] border border-[#1f1f2d]">
            {(['16:9', '9:16'] as const).map((ar) => (
              <button
                key={ar}
                type="button"
                onClick={() => onProjectChange({ ...project, aspectRatio: ar })}
                className={`px-2.5 py-1 rounded-md text-xs font-mono font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  project.aspectRatio === ar
                    ? 'bg-[#1c1c28] text-white'
                    : 'text-[#9494a8] hover:text-white'
                }`}
              >
                {ar}
              </button>
            ))}
          </div>

          <div className="hidden sm:flex items-center p-0.5 rounded-lg bg-[#0b0b10] border border-[#1f1f2d]">
            {(['720p', '1080p'] as const).map((res) => (
              <button
                key={res}
                type="button"
                onClick={() => onProjectChange({ ...project, resolution: res })}
                className={`px-2.5 py-1 rounded-md text-xs font-mono font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  project.resolution === res
                    ? 'bg-[#1c1c28] text-white'
                    : 'text-[#9494a8] hover:text-white'
                }`}
              >
                {res}
              </button>
            ))}
          </div>

          {onOpenSuperpowers && (
            <>
              <button
                type="button"
                onClick={() => onOpenSuperpowers('osint')}
                className="px-2.5 py-2 rounded-lg bg-[#171726] hover:bg-[#222236] border border-[#262636] hover:border-[#7b5cff]/45 text-xs font-bold text-white flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <Globe className="w-3.5 h-3.5 text-[#7b5cff]" />
                <span>OSINT Hub</span>
              </button>
              <button
                type="button"
                onClick={() => onOpenSuperpowers('vision')}
                className="px-3 py-2 rounded-lg bg-[#171726] hover:bg-[#222236] border border-[#7b5cff]/45 text-xs font-bold text-white flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <Wand2 className="w-3.5 h-3.5 text-[#e23be2]" />
                <span>AI Superpowers</span>
              </button>
            </>
          )}

          <button
            type="button"
            onClick={handleRenderFullTimeline}
            disabled={isRenderingAll || project.scenes.length === 0}
            className="px-4 py-2 rounded-lg bg-gradient-to-r from-[#e23be2] to-[#7b5cff] hover:brightness-110 text-xs font-bold text-white flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            {isRenderingAll ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>{t.director.renderingTimeline}</span>
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>{t.director.renderTimeline}</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Scrollable Execution Workspace Body */}
      <div className="flex-1 overflow-y-auto p-5 space-y-6">
        {/* 1. Open-Source Video Model Selection Strip */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold text-[#c6c6d8] flex items-center gap-1.5">
              <Cpu className="w-3.5 h-3.5 text-[#7b5cff]" />
              <span>Open-Source Video Generation Models (100% Free)</span>
            </h3>
            {renderStatusText && (
              <span className="text-xs font-mono text-[#e23be2]">{renderStatusText}</span>
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-2.5">
            {DIRECTOR_VIDEO_MODELS.map((model) => {
              const isSelected = project.selectedModelId === model.id;
              return (
                <button
                  key={model.id}
                  type="button"
                  onClick={() => handleSelectGlobalModel(model.id)}
                  className={`text-left p-3 rounded-xl border transition-all cursor-pointer ${
                    isSelected
                      ? 'bg-[#151522] border-[#e23be2]'
                      : 'bg-[#111118] border-[#1f1f2d] hover:border-[#32324a]'
                  }`}
                >
                  <span className="flex items-center justify-between gap-2 mb-1">
                    <span className="text-xs sm:text-sm font-bold text-white truncate">
                      {model.name}
                    </span>
                    <span className="text-[10px] font-mono tabular-nums text-[#9494a8] shrink-0">
                      {model.fps} fps
                    </span>
                  </span>
                  <span className="block text-[11px] text-[#9494a8] leading-snug line-clamp-2">
                    {model.specialty}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* 2. Final Timeline Player */}
        <div className="rounded-xl bg-[#111118] border border-[#1f1f2d] overflow-hidden">
          <div className="px-4 py-2.5 border-b border-[#1f1f2d] flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold text-white">
              <Film className="w-4 h-4 text-[#e23be2]" />
              <span>Final Timeline Player</span>
              {activeScene && (
                <span className="text-[#9494a8] font-normal">
                  · Scene {activeScene.sceneNumber}: {activeScene.title}
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {activeScene?.videoUrl && (
                <button
                  type="button"
                  onClick={handleDownloadMasterOrScene}
                  disabled={isExportingScene}
                  className="px-2.5 py-1 rounded-lg bg-[#171724] hover:bg-[#202030] border border-[#262636] text-xs font-semibold text-white flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap disabled:opacity-60"
                >
                  {isExportingScene ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-[#e23be2]" />
                      <span>Baking LUT…</span>
                    </>
                  ) : (
                    <>
                      <Download className="w-3.5 h-3.5" />
                      <span>Save Scene (.webm)</span>
                    </>
                  )}
                </button>
              )}

              <button
                type="button"
                onClick={handleExportMasterFilm}
                disabled={isExportingMaster || isRenderingAll || project.scenes.length === 0}
                className="px-2.5 py-1 rounded-lg bg-[#171726] hover:bg-[#232338] border border-[#e23be2]/45 text-xs font-semibold text-white flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap disabled:opacity-50"
              >
                {isExportingMaster ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-[#e23be2]" />
                    <span>Stitching Film…</span>
                  </>
                ) : (
                  <>
                    <Clapperboard className="w-3.5 h-3.5 text-[#e23be2]" />
                    <span>Export Master Film</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handlePublishTimelineToGallery}
                disabled={!activeScene}
                className="px-2.5 py-1 rounded-lg bg-[#171724] hover:bg-[#202030] border border-[#262636] text-xs font-semibold text-white flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap disabled:opacity-45"
              >
                {publishedToast ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Published</span>
                  </>
                ) : (
                  <>
                    <UploadCloud className="w-3.5 h-3.5 text-[#7b5cff]" />
                    <span>Publish to Gallery</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Video Monitor Viewport with Real-Time Color Grading & LUT Filter Overlay */}
          <div className="bg-black flex items-center justify-center p-4 min-h-[240px]">
            {activeScene ? (
              <div
                className={`relative rounded-lg border border-[#232332] overflow-hidden bg-black ${
                  project.aspectRatio === '9:16'
                    ? 'aspect-[9/16] h-[290px]'
                    : 'aspect-video w-full max-w-2xl max-h-[300px]'
                }`}
              >
                {/* Graded Visual Layer */}
                <div
                  className="w-full h-full transition-[filter] duration-150"
                  style={{ filter: gradeVisuals.cssFilter }}
                >
                  {activeScene.videoUrl ? (
                    <video
                      ref={videoRef}
                      key={activeScene.videoUrl}
                      src={activeScene.videoUrl}
                      playsInline
                      muted={isMuted}
                      onTimeUpdate={(e) => {
                        setSceneElapsedSec(e.currentTarget.currentTime);
                      }}
                      onEnded={() => {
                        if (safeSceneIndex < project.scenes.length - 1) {
                          setActiveSceneIndex(safeSceneIndex + 1);
                          setSceneElapsedSec(0);
                        } else {
                          setIsTimelinePlaying(false);
                          setActiveSceneIndex(0);
                          setSceneElapsedSec(0);
                        }
                      }}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div
                      className="w-full h-full relative flex flex-col items-center justify-center p-6 text-center"
                      style={{
                        background: GRADIENTS[activeScene.hue % GRADIENTS.length],
                      }}
                    >
                      {activeScene.keyframeUrl && (
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img
                          src={activeScene.keyframeUrl}
                          alt={activeScene.title}
                          className="absolute inset-0 w-full h-full object-cover"
                        />
                      )}
                      <div className="absolute inset-0 bg-black/50" />
                      <div className="relative z-10 max-w-md space-y-2">
                        <div className="text-xs font-mono text-white/80">
                          Scene {activeScene.sceneNumber} of {project.scenes.length} ·{' '}
                          {activeScene.modelId.toUpperCase()} · {activeScene.durationSec}s
                        </div>
                        <h4 className="text-base font-bold text-white">{activeScene.title}</h4>
                        <p className="text-xs text-white/85 line-clamp-3 leading-relaxed">
                          {activeScene.visualPrompt}
                        </p>
                        <div className="pt-2">
                          <button
                            type="button"
                            onClick={() => handleRenderSceneClick(activeScene)}
                            disabled={activeScene.status === 'rendering' || isRenderingAll}
                            className="px-3.5 py-1.5 rounded-lg bg-black/70 hover:bg-black/90 border border-white/25 text-xs font-bold text-white inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                          >
                            {activeScene.status === 'rendering' ? (
                              <>
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                <span>Rendering Video…</span>
                              </>
                            ) : (
                              <>
                                <Video className="w-3.5 h-3.5 text-[#e23be2]" />
                                <span>Render Scene Preview</span>
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                  {activeScene.audioUrl && (
                    <audio
                      ref={audioRef}
                      key={activeScene.audioUrl}
                      src={activeScene.audioUrl}
                      muted={isMuted}
                      className="hidden"
                    />
                  )}
                  {ambientAudioUrl && (
                    <audio
                      ref={ambientAudioRef}
                      src={ambientAudioUrl}
                      loop
                      muted={isMuted || !ambientScoreEnabled}
                      className="hidden"
                    />
                  )}
                </div>

                {/* Real-Time LUT Color Blend Overlay */}
                {gradeVisuals.overlayOpacity > 0 && gradeVisuals.overlayBackground !== 'none' && (
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 pointer-events-none transition-opacity duration-150"
                    style={{
                      background: gradeVisuals.overlayBackground,
                      mixBlendMode: gradeVisuals.overlayBlendMode,
                      opacity: gradeVisuals.overlayOpacity,
                    }}
                  />
                )}

                {/* Real-Time Cinema Vignette Overlay */}
                {gradeVisuals.vignetteOpacity > 0 && (
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 pointer-events-none"
                    style={{
                      background:
                        'radial-gradient(circle at center, transparent 48%, rgba(0, 0, 0, 0.92) 100%)',
                      opacity: gradeVisuals.vignetteOpacity,
                    }}
                  />
                )}

                {/* Active Grade HUD Readout */}
                <div className="absolute top-2.5 right-2.5 pointer-events-none px-2 py-0.5 rounded bg-black/70 border border-white/15 text-[10px] font-mono tabular-nums text-white/90">
                  {isLutBypassed
                    ? 'LUT: Bypassed (Raw)'
                    : `LUT: ${gradeVisuals.preset.shortLabel} · ${colorGrade.intensity}%`}
                </div>
              </div>
            ) : null}
          </div>

          {/* Transport Controls & Multi-Scene Scrubber Track */}
          <div className="px-4 py-3 border-t border-[#1f1f2d] bg-[#0e0e15] space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handlePrevScene}
                  className="p-1.5 rounded-lg bg-[#171724] hover:bg-[#222234] border border-[#232332] text-white transition-colors cursor-pointer"
                  aria-label="Previous scene"
                >
                  <SkipBack className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setIsTimelinePlaying(!isTimelinePlaying)}
                  className="px-3 py-1.5 rounded-lg bg-[#e23be2] hover:brightness-110 text-white text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer"
                >
                  {isTimelinePlaying ? (
                    <>
                      <Pause className="w-3.5 h-3.5" />
                      <span>Pause</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-3.5 h-3.5 fill-current" />
                      <span>Play</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={handleNextScene}
                  className="p-1.5 rounded-lg bg-[#171724] hover:bg-[#222234] border border-[#232332] text-white transition-colors cursor-pointer"
                  aria-label="Next scene"
                >
                  <SkipForward className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setIsMuted(!isMuted)}
                  className="p-1.5 rounded-lg bg-[#171724] hover:bg-[#222234] border border-[#232332] text-[#9494a8] hover:text-white transition-colors cursor-pointer"
                  aria-label={isMuted ? 'Unmute' : 'Mute'}
                >
                  {isMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAmbientScoreEnabled((prev) => !prev);
                    if (isMuted) setIsMuted(false);
                  }}
                  className={`px-2 py-1 rounded-lg border text-[11px] font-semibold flex items-center gap-1 transition-colors cursor-pointer ${
                    ambientScoreEnabled
                      ? 'bg-[#171726] border-[#7b5cff]/45 text-white'
                      : 'bg-[#171724] border-[#232332] text-[#9494a8]'
                  }`}
                >
                  <Music className="w-3 h-3 text-[#7b5cff]" />
                  <span className="hidden sm:inline">Ambient Score</span>
                </button>
              </div>

              <div className="text-xs font-mono tabular-nums text-[#c6c6d8]">
                {formatTimecode(totalPlayheadSec)} / {formatTimecode(totalDurationSec)}
              </div>
            </div>

            {/* Proportional NLE Sequence Track */}
            <div className="flex items-stretch gap-1.5 w-full overflow-x-auto pb-0.5">
              {project.scenes.map((scene, idx) => {
                const isActive = idx === safeSceneIndex;
                const widthPct =
                  totalDurationSec > 0
                    ? Math.max((scene.durationSec / totalDurationSec) * 100, 14)
                    : 100 / project.scenes.length;

                return (
                  <button
                    key={scene.id}
                    type="button"
                    onClick={() => handleSelectTimelineScene(idx)}
                    style={{ width: `${widthPct}%` }}
                    className={`min-w-[110px] text-left px-3 py-2 rounded-lg border transition-all cursor-pointer ${
                      isActive
                        ? 'bg-[#1b1b2b] border-[#e23be2]'
                        : 'bg-[#13131c] border-[#1f1f2d] hover:border-[#32324a]'
                    }`}
                  >
                    <span className="flex items-center justify-between gap-1 text-[11px] font-semibold text-white">
                      <span className="truncate">
                        S{scene.sceneNumber}. {scene.title}
                      </span>
                      <span className="font-mono tabular-nums text-[#9494a8] shrink-0">
                        {scene.durationSec}s
                      </span>
                    </span>
                    <span className="flex items-center justify-between gap-1 text-[10px] text-[#9494a8] mt-0.5 font-mono">
                      <span>{scene.modelId}</span>
                      <span
                        className={
                          scene.status === 'ready'
                            ? 'text-emerald-400'
                            : scene.status === 'rendering'
                            ? 'text-[#e23be2]'
                            : 'text-[#6d6d85]'
                        }
                      >
                        {scene.status === 'ready'
                          ? 'Ready'
                          : scene.status === 'rendering'
                          ? 'Rendering'
                          : 'Draft'}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Real-Time Color Grading & LUT Filter Overlay Selector */}
            <div className="pt-3 border-t border-[#1c1c28] space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold text-white">
                  <Palette className="w-3.5 h-3.5 text-[#e23be2]" />
                  <span>Color Grading &amp; LUT Overlay</span>
                  <span className="text-[11px] font-normal text-[#9494a8] hidden sm:inline">
                    · {gradeVisuals.preset.name}
                  </span>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setIsLutBypassed((prev) => !prev)}
                    className={`px-2.5 py-1 rounded-md border text-[11px] font-semibold flex items-center gap-1 transition-colors cursor-pointer ${
                      isLutBypassed
                        ? 'bg-amber-500/15 border-amber-500/40 text-amber-300'
                        : 'bg-[#151521] hover:bg-[#1e1e2e] border-[#262636] text-[#c6c6d8]'
                    }`}
                  >
                    {isLutBypassed ? (
                      <>
                        <EyeOff className="w-3 h-3" />
                        <span>Bypassed</span>
                      </>
                    ) : (
                      <>
                        <Eye className="w-3 h-3 text-[#7b5cff]" />
                        <span>A/B Compare</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => setShowGradeTune((prev) => !prev)}
                    className={`px-2.5 py-1 rounded-md border text-[11px] font-semibold flex items-center gap-1 transition-colors cursor-pointer ${
                      showGradeTune
                        ? 'bg-[#1c1c2c] border-[#7b5cff] text-white'
                        : 'bg-[#151521] hover:bg-[#1e1e2e] border-[#262636] text-[#c6c6d8]'
                    }`}
                  >
                    <SlidersHorizontal className="w-3 h-3 text-[#e23be2]" />
                    <span>Fine-Tune</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleResetColorGrade}
                    title="Reset color grade to Rec.709 Natural"
                    className="p-1.5 rounded-md bg-[#151521] hover:bg-[#1e1e2e] border border-[#262636] text-[#9494a8] hover:text-white transition-colors cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                  </button>
                </div>
              </div>

              {/* Horizontal LUT Preset Selector */}
              <div className="flex items-stretch gap-2 overflow-x-auto pb-1">
                {DIRECTOR_LUT_PRESETS.map((lut) => {
                  const isActive = colorGrade.lutId === lut.id;
                  return (
                    <button
                      key={lut.id}
                      type="button"
                      onClick={() =>
                        handleUpdateColorGrade({ lutId: lut.id as DirectorLutId })
                      }
                      title={lut.description}
                      className={`shrink-0 w-28 p-2 rounded-lg border text-left transition-all cursor-pointer ${
                        isActive
                          ? 'bg-[#1a1a2a] border-[#e23be2]'
                          : 'bg-[#13131c] border-[#222234] hover:border-[#36364e]'
                      }`}
                    >
                      <span
                        className="block w-full h-3 rounded-sm mb-1.5 border border-white/10"
                        style={{
                          background: `linear-gradient(90deg, ${lut.swatchColors[0]} 0%, ${lut.swatchColors[1]} 50%, ${lut.swatchColors[2]} 100%)`,
                        }}
                      />
                      <span className="block text-[11px] font-bold text-white truncate">
                        {lut.shortLabel}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Expandable Fine-Tuning Sliders */}
              {showGradeTune && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-[#1c1c28]">
                  <div>
                    <div className="flex justify-between text-[11px] mb-1">
                      <span className="text-[#9494a8]">LUT Intensity</span>
                      <span className="font-mono tabular-nums text-white">
                        {colorGrade.intensity}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min="0"
                      max="100"
                      step="5"
                      value={colorGrade.intensity}
                      onChange={(e) =>
                        handleUpdateColorGrade({ intensity: parseInt(e.target.value, 10) })
                      }
                      suppressHydrationWarning
                      className="w-full accent-[#e23be2]"
                    />
                  </div>

                  <div>
                    <div className="flex justify-between text-[11px] mb-1">
                      <span className="text-[#9494a8]">Contrast</span>
                      <span className="font-mono tabular-nums text-white">
                        {colorGrade.contrast}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min="75"
                      max="140"
                      step="5"
                      value={colorGrade.contrast}
                      onChange={(e) =>
                        handleUpdateColorGrade({ contrast: parseInt(e.target.value, 10) })
                      }
                      suppressHydrationWarning
                      className="w-full accent-[#7b5cff]"
                    />
                  </div>

                  <div>
                    <div className="flex justify-between text-[11px] mb-1">
                      <span className="text-[#9494a8]">Saturation</span>
                      <span className="font-mono tabular-nums text-white">
                        {colorGrade.saturation}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min="0"
                      max="160"
                      step="5"
                      value={colorGrade.saturation}
                      onChange={(e) =>
                        handleUpdateColorGrade({ saturation: parseInt(e.target.value, 10) })
                      }
                      suppressHydrationWarning
                      className="w-full accent-[#e23be2]"
                    />
                  </div>

                  <div>
                    <div className="flex justify-between text-[11px] mb-1">
                      <span className="text-[#9494a8]">Vignette</span>
                      <span className="font-mono tabular-nums text-white">
                        {colorGrade.vignette}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min="0"
                      max="100"
                      step="5"
                      value={colorGrade.vignette}
                      onChange={(e) =>
                        handleUpdateColorGrade({ vignette: parseInt(e.target.value, 10) })
                      }
                      suppressHydrationWarning
                      className="w-full accent-[#7b5cff]"
                    />
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* 3. Segmented Switcher: Storyboard Scenes | Script Breakdown */}
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1f1f2d] pb-3">
            <div className="flex items-center gap-1 p-1 rounded-lg bg-[#111118] border border-[#1f1f2d]">
              <button
                type="button"
                onClick={() => setActiveSection('storyboard')}
                className={`px-3 py-1.5 rounded-md text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                  activeSection === 'storyboard'
                    ? 'bg-[#1c1c28] text-white'
                    : 'text-[#9494a8] hover:text-white'
                }`}
              >
                <Layers className="w-3.5 h-3.5 text-[#e23be2]" />
                <span>Storyboard Scenes ({project.scenes.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveSection('script')}
                className={`px-3 py-1.5 rounded-md text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                  activeSection === 'script'
                    ? 'bg-[#1c1c28] text-white'
                    : 'text-[#9494a8] hover:text-white'
                }`}
              >
                <FileText className="w-3.5 h-3.5 text-[#7b5cff]" />
                <span>Script Breakdown</span>
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleExportScriptMarkdown}
                className="px-3 py-1.5 rounded-lg bg-[#111118] hover:bg-[#1a1a26] border border-[#232332] text-xs font-semibold text-[#c6c6d8] hover:text-white flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
              >
                <FileDown className="w-3.5 h-3.5 text-[#7b5cff]" />
                <span>Export Script (.md)</span>
              </button>

              <button
                type="button"
                onClick={handleAddScene}
                className="px-3 py-1.5 rounded-lg bg-[#111118] hover:bg-[#1a1a26] border border-[#232332] text-xs font-semibold text-white flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5 text-[#e23be2]" />
                <span>Add Scene</span>
              </button>
            </div>
          </div>

          {activeSection === 'storyboard' ? (
            /* Storyboard Scenes Grid */
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
              {project.scenes.map((scene, idx) => {
                const isSelected = idx === safeSceneIndex;
                return (
                  <div
                    key={scene.id}
                    className={`rounded-xl bg-[#111118] border p-4 space-y-3 transition-colors ${
                      isSelected ? 'border-[#7b5cff]' : 'border-[#1f1f2d]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <button
                          type="button"
                          onClick={() => handleSelectTimelineScene(idx)}
                          className="block text-left text-xs font-mono text-[#9494a8] hover:text-white transition-colors cursor-pointer"
                        >
                          Scene {String(scene.sceneNumber).padStart(2, '0')} · {scene.transition}
                        </button>
                        <input
                          type="text"
                          value={scene.title}
                          onChange={(e) =>
                            handleUpdateScene(scene.id, { title: e.target.value })
                          }
                          aria-label={`Scene ${scene.sceneNumber} title`}
                          suppressHydrationWarning
                          className="mt-0.5 w-full text-sm font-bold text-white bg-transparent border border-transparent hover:border-[#2a2a3e] focus:border-[#7b5cff]/60 focus:bg-[#0b0b10] rounded px-1.5 py-0.5 -ml-1.5 focus:outline-none truncate transition-colors"
                        />
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleRenderSceneClick(scene)}
                          disabled={scene.status === 'rendering' || isRenderingAll}
                          className="px-2.5 py-1 rounded-lg bg-[#191926] hover:bg-[#232336] border border-[#2c2c40] text-xs font-semibold text-white flex items-center gap-1 transition-colors cursor-pointer disabled:opacity-50"
                        >
                          {scene.status === 'rendering' ? (
                            <>
                              <Loader2 className="w-3 h-3 animate-spin text-[#e23be2]" />
                              <span>Rendering</span>
                            </>
                          ) : scene.status === 'ready' ? (
                            <>
                              <Check className="w-3 h-3 text-emerald-400" />
                              <span>Re-render</span>
                            </>
                          ) : (
                            <>
                              <Play className="w-3 h-3 text-[#e23be2]" />
                              <span>Render</span>
                            </>
                          )}
                        </button>

                        {project.scenes.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleDeleteScene(scene.id)}
                            className="p-1.5 rounded-lg bg-[#171722] hover:bg-rose-500/15 border border-[#232332] text-[#9494a8] hover:text-rose-400 transition-colors cursor-pointer"
                            aria-label={`Delete Scene ${scene.sceneNumber}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Live Graded Storyboard Preview Thumbnail */}
                    <button
                      type="button"
                      onClick={() => handleSelectTimelineScene(idx)}
                      className="w-full h-24 rounded-lg overflow-hidden relative border border-[#232332] bg-black text-left cursor-pointer group block"
                    >
                      <span
                        className="block w-full h-full transition-[filter] duration-150"
                        style={{ filter: gradeVisuals.cssFilter }}
                      >
                        {scene.videoUrl ? (
                          <video
                            src={scene.videoUrl}
                            muted
                            playsInline
                            className="w-full h-full object-cover"
                          />
                        ) : scene.keyframeUrl ? (
                          /* eslint-disable-next-line @next/next/no-img-element */
                          <img
                            src={scene.keyframeUrl}
                            alt={scene.title}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <span
                            className="block w-full h-full"
                            style={{
                              background: GRADIENTS[scene.hue % GRADIENTS.length],
                            }}
                          />
                        )}
                      </span>

                      {gradeVisuals.overlayOpacity > 0 &&
                        gradeVisuals.overlayBackground !== 'none' && (
                          <span
                            aria-hidden="true"
                            className="absolute inset-0 pointer-events-none block"
                            style={{
                              background: gradeVisuals.overlayBackground,
                              mixBlendMode: gradeVisuals.overlayBlendMode,
                              opacity: gradeVisuals.overlayOpacity,
                            }}
                          />
                        )}

                      {gradeVisuals.vignetteOpacity > 0 && (
                        <span
                          aria-hidden="true"
                          className="absolute inset-0 pointer-events-none block"
                          style={{
                            background:
                              'radial-gradient(circle at center, transparent 48%, rgba(0, 0, 0, 0.92) 100%)',
                            opacity: gradeVisuals.vignetteOpacity,
                          }}
                        />
                      )}

                      <span className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent flex items-end justify-between p-2.5">
                        <span className="text-[11px] font-mono text-white/90 truncate max-w-[72%]">
                          {scene.cameraMotion} · {scene.durationSec}s
                        </span>
                        <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-black/65 text-white/90 border border-white/15 shrink-0">
                          {isLutBypassed ? 'Raw' : gradeVisuals.preset.shortLabel}
                        </span>
                      </span>
                    </button>

                    {/* Visual Prompt Editor with embedded AI Prompt Enhancer */}
                    <div className="rounded-lg bg-[#0b0b10] border border-[#1f1f2d] focus-within:border-[#e23be2]/60 overflow-hidden transition-colors">
                      <textarea
                        rows={3}
                        value={scene.visualPrompt}
                        onChange={(e) =>
                          handleUpdateScene(scene.id, {
                            visualPrompt: e.target.value,
                            status: scene.videoUrl ? 'ready' : 'draft',
                          })
                        }
                        autoComplete="off"
                        spellCheck="false"
                        suppressHydrationWarning
                        className="w-full p-2.5 pb-1.5 bg-transparent focus:outline-none text-xs text-[#e4e4ef] leading-relaxed resize-none"
                      />
                      <div className="px-2.5 py-1.5 border-t border-[#181824] bg-[#0e0e16] flex items-center justify-between gap-2">
                        <span className="text-[10px] text-[#9494a8] truncate">
                          {sceneEnhanceError?.sceneId === scene.id ? (
                            <span className="text-rose-400">{sceneEnhanceError.message}</span>
                          ) : (
                            'Expand scene keywords with lighting & camera optics'
                          )}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleEnhanceScenePrompt(scene)}
                          disabled={enhancingSceneId === scene.id || !scene.visualPrompt.trim()}
                          className="px-2 py-1 rounded-md bg-[#171726] hover:bg-[#222236] border border-[#7b5cff]/40 text-[10px] font-bold text-white flex items-center gap-1 transition-colors cursor-pointer disabled:opacity-45 shrink-0"
                        >
                          <Wand2
                            className={`w-3 h-3 text-[#e23be2] ${
                              enhancingSceneId === scene.id ? 'animate-spin' : ''
                            }`}
                          />
                          <span>
                            {enhancingSceneId === scene.id ? 'Enhancing…' : 'Prompt Enhancer'}
                          </span>
                        </button>
                      </div>
                    </div>

                    {/* Per-Scene Controls Row */}
                    <div className="grid grid-cols-3 gap-2">
                      <div>
                        <label className="block text-[10px] text-[#9494a8] mb-1">Model</label>
                        <select
                          value={scene.modelId}
                          onChange={(e) =>
                            handleUpdateScene(scene.id, {
                              modelId: e.target.value as DirectorVideoModelId,
                            })
                          }
                          suppressHydrationWarning
                          className="w-full px-2 py-1.5 rounded-lg bg-[#0b0b10] border border-[#1f1f2d] text-xs font-medium text-white focus:outline-none cursor-pointer"
                        >
                          {DIRECTOR_VIDEO_MODELS.map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.name}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-[10px] text-[#9494a8] mb-1">Camera</label>
                        <select
                          value={scene.cameraMotion}
                          onChange={(e) =>
                            handleUpdateScene(scene.id, { cameraMotion: e.target.value })
                          }
                          suppressHydrationWarning
                          className="w-full px-2 py-1.5 rounded-lg bg-[#0b0b10] border border-[#1f1f2d] text-xs font-medium text-white focus:outline-none cursor-pointer"
                        >
                          {CAMERA_MOTIONS.map((cm) => (
                            <option key={cm.id} value={cm.name}>
                              {cm.name}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-[10px] text-[#9494a8] mb-1">Duration</label>
                        <select
                          value={scene.durationSec}
                          onChange={(e) =>
                            handleUpdateScene(scene.id, {
                              durationSec: parseInt(e.target.value, 10) || 5,
                            })
                          }
                          suppressHydrationWarning
                          className="w-full px-2 py-1.5 rounded-lg bg-[#0b0b10] border border-[#1f1f2d] text-xs font-mono text-white focus:outline-none cursor-pointer"
                        >
                          {[3, 4, 5, 6, 8, 10].map((sec) => (
                            <option key={sec} value={sec}>
                              {sec}s
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="text-[11px] text-[#9494a8] flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-[#1c1c28]">
                      <div className="min-w-0 flex-1 truncate">
                        <span>{scene.lighting}</span>
                        <span aria-hidden="true"> · </span>
                        <span className="font-mono text-[10px]">{scene.audioCue}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleGenerateSceneVoiceover(scene)}
                        disabled={voicingSceneId === scene.id}
                        className="px-2 py-1 rounded-md bg-[#171726] hover:bg-[#222236] border border-[#2c2c40] text-[10px] font-semibold text-white flex items-center gap-1 transition-colors cursor-pointer disabled:opacity-50 shrink-0"
                      >
                        {voicingSceneId === scene.id ? (
                          <>
                            <Loader2 className="w-3 h-3 animate-spin text-[#e23be2]" />
                            <span>Voicing…</span>
                          </>
                        ) : scene.audioUrl ? (
                          <>
                            <Volume2 className="w-3 h-3 text-emerald-400" />
                            <span>Audio Attached</span>
                          </>
                        ) : (
                          <>
                            <Mic className="w-3 h-3 text-[#7b5cff]" />
                            <span>AI Voiceover</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            /* Script Breakdown View */
            <div className="space-y-4">
              {/* Project Script Overview */}
              <div className="rounded-xl bg-[#111118] border border-[#1f1f2d] p-4 space-y-3">
                <div>
                  <div className="text-xs font-semibold text-[#9494a8] mb-1">Logline</div>
                  <p className="text-sm text-white leading-relaxed">{project.logline}</p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[#1f1f2d] text-xs">
                  <div>
                    <span className="text-[#9494a8] block mb-0.5">Visual &amp; Color Direction</span>
                    <span className="text-white font-medium">{project.visualStyle}</span>
                  </div>
                  <div>
                    <span className="text-[#9494a8] block mb-0.5">Soundtrack &amp; Audio Mood</span>
                    <span className="text-white font-medium">{project.soundtrackMood}</span>
                  </div>
                </div>
              </div>

              {/* Itemized Script Breakdown Table */}
              <div className="rounded-xl bg-[#111118] border border-[#1f1f2d] overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#1f1f2d] text-[11px] font-semibold text-[#9494a8]">
                      <th className="py-3 px-4">#</th>
                      <th className="py-3 px-4">Scene &amp; Action Beat</th>
                      <th className="py-3 px-4">Camera &amp; Lighting</th>
                      <th className="py-3 px-4">Audio Cue</th>
                      <th className="py-3 px-4">Model</th>
                      <th className="py-3 px-4 text-right">Duration</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#1a1a26] text-xs">
                    {project.scenes.map((scene, idx) => (
                      <tr
                        key={scene.id}
                        onClick={() => handleSelectTimelineScene(idx)}
                        className={`hover:bg-[#171724] transition-colors cursor-pointer ${
                          idx === safeSceneIndex ? 'bg-[#151522]' : ''
                        }`}
                      >
                        <td className="py-3 px-4 font-mono tabular-nums text-[#9494a8] align-top">
                          {String(scene.sceneNumber).padStart(2, '0')}
                        </td>
                        <td className="py-3 px-4 align-top max-w-xs">
                          <div className="font-bold text-white mb-0.5">{scene.title}</div>
                          <div className="text-[#9494a8] leading-relaxed">{scene.visualPrompt}</div>
                        </td>
                        <td className="py-3 px-4 align-top text-[#c6c6d8]">
                          <div>{scene.cameraMotion}</div>
                          <div className="text-[11px] text-[#9494a8] mt-0.5">{scene.lighting}</div>
                        </td>
                        <td className="py-3 px-4 align-top text-[#9494a8]">{scene.audioCue}</td>
                        <td className="py-3 px-4 align-top font-mono text-white whitespace-nowrap">
                          {scene.modelId}
                        </td>
                        <td className="py-3 px-4 align-top text-right font-mono tabular-nums text-white whitespace-nowrap">
                          {scene.durationSec}s
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
