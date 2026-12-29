'use client';

import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  X,
  Eye,
  Dna,
  Mic,
  Sparkles,
  Upload,
  Loader2,
  Check,
  Wand2,
  Download,
  ArrowRight,
  AlertCircle,
  Volume2,
  Globe,
  ExternalLink,
  Search,
  Cpu,
  RefreshCw,
} from 'lucide-react';
import {
  DEFAULT_COLOR_GRADE,
  DIRECTOR_LUT_PRESETS,
  DirectorLutId,
  DirectorScriptProject,
  DirectorVideoModelId,
} from '@/lib/directorTypes';
import { MediaType } from '@/lib/types';
import { motion } from 'motion/react';
import {
  computeTabDirection,
  type SlideDirection,
  TAB_INDICATOR_SPRING,
} from '@/lib/tabMotion';
import AnimatedTabPanel from './AnimatedTabPanel';

export type SuperpowerTab = 'vision' | 'dna' | 'voice' | 'optimizer' | 'osint';
const SUPERPOWER_TABS: readonly SuperpowerTab[] = ['vision', 'dna', 'voice', 'optimizer', 'osint'];

export interface StudioInjectionPayload {
  prompt: string;
  negativePrompt?: string;
  mode?: MediaType;
  lightingStyle?: string;
  cameraShot?: string;
}

interface AISuperpowersModalProps {
  isOpen: boolean;
  initialTab?: SuperpowerTab;
  onClose: () => void;
  project: DirectorScriptProject;
  onUpdateProject: (next: DirectorScriptProject) => void;
  onSendToStudio: (payload: StudioInjectionPayload) => void;
}

interface VisionAnalysisResult {
  extractedPrompt: string;
  negativePrompt: string;
  styleDna: string;
  lighting: string;
  cameraShot: string;
  cameraMotion: string;
  colorPalette: string[];
  recommendedLutId: DirectorLutId;
  recommendedModel: DirectorVideoModelId;
  tags: string[];
  provider: string;
}

interface StoryboardOptimizationPreview {
  summary: string;
  recommendedLutId: DirectorLutId;
  recommendedModel: DirectorVideoModelId;
  visualStyle: string;
  soundtrackMood: string;
  provider: string;
  scenes: Array<{
    id: string;
    title: string;
    visualPrompt: string;
    cameraMotion: string;
    lighting: string;
    audioCue: string;
    modelId: DirectorVideoModelId;
    transition: 'Cut' | 'Cross Dissolve' | 'Whip Pan' | 'Match Cut';
    durationSec: number;
  }>;
}

const VOICE_OPTIONS = [
  { id: 'Kore', label: 'Kore — Warm Studio Narrator' },
  { id: 'Zephyr', label: 'Zephyr — Bright Cinematic Editorial' },
  { id: 'Charon', label: 'Charon — Deep Atmospheric Bass' },
  { id: 'Fenrir', label: 'Fenrir — Dramatic Trailer Tone' },
  { id: 'Puck', label: 'Puck — Crisp Dynamic Lead' },
];

export default function AISuperpowersModal({
  isOpen,
  initialTab = 'vision',
  onClose,
  project,
  onUpdateProject,
  onSendToStudio,
}: AISuperpowersModalProps) {
  const [activeTab, setActiveTab] = useState<SuperpowerTab>(initialTab);
  const [tabDirection, setTabDirection] = useState<SlideDirection>(1);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  // Tab 1: Vision Reverse-Prompt state
  const [uploadedPreviewUrl, setUploadedPreviewUrl] = useState<string>('');
  const [visionReferenceText, setVisionReferenceText] = useState<string>('');
  const [isAnalyzingVision, setIsAnalyzingVision] = useState<boolean>(false);
  const [visionResult, setVisionResult] = useState<VisionAnalysisResult | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Tab 2: Style DNA & Shot Choreography state
  const [styleDnaInput, setStyleDnaInput] = useState<string>(
    project.styleDna ||
      '35mm anamorphic prime optics, warm amber rim backlight, obsidian shadows, tactile silk textures'
  );
  const [choreographySeedPrompt, setChoreographySeedPrompt] = useState<string>(
    project.scenes[0]?.visualPrompt || ''
  );
  const [isApplyingDna, setIsApplyingDna] = useState<boolean>(false);
  const [isChoreographing, setIsChoreographing] = useState<boolean>(false);
  const [choreographyResult, setChoreographyResult] = useState<{
    enhancedPrompt: string;
    negativePrompt: string;
    lightingRig: string;
    cameraTrajectory: string;
    lensSpec: string;
    provider: string;
  } | null>(null);

  // Tab 3: AI Voiceover & Audio Director state
  const [selectedSceneId, setSelectedSceneId] = useState<string>(
    project.scenes[0]?.id || ''
  );
  const [voiceName, setVoiceName] = useState<string>('Kore');
  const [voiceStyle, setVoiceStyle] = useState<string>(
    'Intimate, measured cinematic narrator with soft studio presence'
  );
  const [narrationText, setNarrationText] = useState<string>(
    project.scenes[0]?.audioCue || ''
  );
  const [isSynthesizingVoice, setIsSynthesizingVoice] = useState<boolean>(false);
  const [voiceOutputUrl, setVoiceOutputUrl] = useState<string>('');
  const [voiceProvider, setVoiceProvider] = useState<string>('');

  // Tab 4: Script & Pacing Optimizer state
  const [optimizationGoal, setOptimizationGoal] = useState<string>(
    'Tighten pacing, harmonize lighting transitions, and route each beat to its strongest video model'
  );
  const [isOptimizing, setIsOptimizing] = useState<boolean>(false);
  const [optimizationPreview, setOptimizationPreview] =
    useState<StoryboardOptimizationPreview | null>(null);

  // Tab 5: OSINT & Open-Source Video Hub state
  const [osintModels, setOsintModels] = useState<
    Array<{
      id: string;
      name: string;
      downloads: number;
      likes: number;
      tags: string[];
      url: string;
      directorModelId?: DirectorVideoModelId;
      specialty: string;
      license: string;
    }>
  >([]);
  const [osintModelsSource, setOsintModelsSource] = useState<string>('');
  const [isLoadingOsintModels, setIsLoadingOsintModels] = useState<boolean>(false);
  const [osintQuery, setOsintQuery] = useState<string>('Tokyo Shinjuku rain neon');
  const [isScoutingOsint, setIsScoutingOsint] = useState<boolean>(false);
  const [osintScoutResult, setOsintScoutResult] = useState<{
    query: string;
    wiki: { title: string; extract: string; pageUrl: string } | null;
    visuals: Array<{ title: string; imageUrl: string; thumbUrl: string; sourceUrl: string }>;
    cinematicPrompt: string;
    negativePrompt: string;
    lightingNotes: string;
    cameraPlan: string;
    recommendedModel: DirectorVideoModelId;
    recommendedLutId: DirectorLutId;
    provider: string;
  } | null>(null);

  const loadOsintModels = useCallback(async () => {
    setIsLoadingOsintModels(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/osint/research', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'models' }),
      });
      const data = await res.json();
      if (Array.isArray(data.models)) {
        setOsintModels(data.models);
        setOsintModelsSource(
          data.source === 'huggingface-live' ? 'Live Hugging Face API' : 'Open-Weights Hub Index'
        );
      }
    } catch {
      setErrorMsg('Unable to query Hugging Face Open Video Hub right now.');
    } finally {
      setIsLoadingOsintModels(false);
    }
  }, []);

  useEffect(() => {
    if (!isOpen || activeTab !== 'osint' || osintModels.length > 0) return;
    let cancelled = false;
    fetch('/api/osint/research', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'models' }),
    })
      .then((r) => r.json())
      .then((data) => {
        if (!cancelled && Array.isArray(data.models)) {
          setOsintModels(data.models);
          setOsintModelsSource(
            data.source === 'huggingface-live' ? 'Live Hugging Face API' : 'Open-Weights Hub Index'
          );
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [isOpen, activeTab, osintModels.length]);

  if (!isOpen) return null;

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setErrorMsg('Please select a valid image file (PNG, JPG, WebP).');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setUploadedPreviewUrl(reader.result);
        setErrorMsg(null);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleRunVisionAnalysis = async () => {
    if (!uploadedPreviewUrl && !visionReferenceText.trim()) {
      setErrorMsg('Upload a reference image or describe a visual frame first.');
      return;
    }
    setErrorMsg(null);
    setStatusMessage(null);
    setIsAnalyzingVision(true);
    try {
      const res = await fetch('/api/gemini/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageDataUrl: uploadedPreviewUrl,
          referenceText: visionReferenceText,
        }),
      });
      const data = await res.json();
      if (!res.ok || data.error) {
        throw new Error(data.error || 'Vision analysis failed');
      }
      setVisionResult(data);
      if (data.styleDna) {
        setStyleDnaInput(data.styleDna);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to analyze reference.');
    } finally {
      setIsAnalyzingVision(false);
    }
  };

  const handleApplyVisionToDirector = () => {
    if (!visionResult) return;
    const baseGrade = project.colorGrade || DEFAULT_COLOR_GRADE;
    onUpdateProject({
      ...project,
      styleDna: visionResult.styleDna,
      selectedModelId: visionResult.recommendedModel,
      colorGrade: {
        ...baseGrade,
        lutId: visionResult.recommendedLutId,
      },
      scenes: project.scenes.map((s, idx) =>
        idx === 0
          ? {
              ...s,
              visualPrompt: visionResult.extractedPrompt,
              lighting: visionResult.lighting,
              cameraMotion: visionResult.cameraMotion,
              modelId: visionResult.recommendedModel,
            }
          : s
      ),
      updatedAt: new Date().toISOString(),
    });
    setStatusMessage('Vision DNA & LUT synced to Scene 1 in AI Director.');
  };

  const handleLockStyleDnaAcrossScenes = async () => {
    if (!styleDnaInput.trim()) return;
    setErrorMsg(null);
    setStatusMessage(null);
    setIsApplyingDna(true);
    try {
      const res = await fetch('/api/gemini/superpowers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'style-dna',
          styleDna: styleDnaInput,
          project,
        }),
      });
      const data = await res.json();
      if (!res.ok || data.error) {
        throw new Error(data.error || 'Failed to apply Style DNA lock');
      }

      const lockedMap = new Map<string, { visualPrompt: string; lighting: string }>();
      if (Array.isArray(data.lockedScenes)) {
        data.lockedScenes.forEach(
          (item: { id: string; visualPrompt: string; lighting: string }) => {
            lockedMap.set(item.id, item);
          }
        );
      }

      onUpdateProject({
        ...project,
        styleDna: data.styleDna || styleDnaInput.trim(),
        scenes: project.scenes.map((s) => {
          const patch = lockedMap.get(s.id);
          return patch
            ? {
                ...s,
                visualPrompt: patch.visualPrompt || s.visualPrompt,
                lighting: patch.lighting || s.lighting,
              }
            : s;
        }),
        updatedAt: new Date().toISOString(),
      });
      setStatusMessage(data.summary || 'Style DNA locked across all storyboard scenes.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to lock Style DNA.');
    } finally {
      setIsApplyingDna(false);
    }
  };

  const handleRunShotChoreography = async () => {
    if (!choreographySeedPrompt.trim()) return;
    setErrorMsg(null);
    setStatusMessage(null);
    setIsChoreographing(true);
    try {
      const res = await fetch('/api/gemini/superpowers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'shot-choreography',
          prompt: `${choreographySeedPrompt.trim()} (${styleDnaInput.trim()})`,
          checkpoint: project.selectedModelId,
          mode: 'video',
        }),
      });
      const data = await res.json();
      if (!res.ok || data.error) {
        throw new Error(data.error || 'Shot choreography failed');
      }
      setChoreographyResult(data);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to choreograph shot.');
    } finally {
      setIsChoreographing(false);
    }
  };

  const handleSelectVoiceScene = (sceneId: string) => {
    setSelectedSceneId(sceneId);
    const found = project.scenes.find((s) => s.id === sceneId);
    if (found) {
      setNarrationText(found.audioCue || found.visualPrompt);
      setVoiceOutputUrl(found.audioUrl || '');
    }
  };

  const handleGenerateVoiceover = async () => {
    if (!narrationText.trim()) return;
    setErrorMsg(null);
    setStatusMessage(null);
    setIsSynthesizingVoice(true);
    try {
      const res = await fetch('/api/gemini/voiceover', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: narrationText,
          voiceName,
          style: voiceStyle,
        }),
      });
      const data = await res.json();
      if (!res.ok || data.error) {
        throw new Error(data.error || 'Voiceover generation failed');
      }
      setVoiceProvider(data.provider || 'AI TTS');

      if (!data.simulated && data.audioUrl) {
        setVoiceOutputUrl(data.audioUrl);
        if (selectedSceneId) {
          onUpdateProject({
            ...project,
            scenes: project.scenes.map((s) =>
              s.id === selectedSceneId
                ? {
                    ...s,
                    audioCue: narrationText.trim(),
                    audioUrl: data.audioUrl,
                    voiceName,
                  }
                : s
            ),
            updatedAt: new Date().toISOString(),
          });
        }
        setStatusMessage('WAV voiceover synthesized and attached to the selected scene.');
      } else {
        setVoiceOutputUrl('');
        if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
          window.speechSynthesis.cancel();
          const utterance = new SpeechSynthesisUtterance(narrationText.trim());
          utterance.rate = 0.96;
          window.speechSynthesis.speak(utterance);
        }
        if (selectedSceneId) {
          onUpdateProject({
            ...project,
            scenes: project.scenes.map((s) =>
              s.id === selectedSceneId
                ? { ...s, audioCue: narrationText.trim(), voiceName }
                : s
            ),
            updatedAt: new Date().toISOString(),
          });
        }
        setStatusMessage(
          'Playing narration via browser speech synthesizer and saved cue to scene.'
        );
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to generate voiceover.');
    } finally {
      setIsSynthesizingVoice(false);
    }
  };

  const handleRunStoryboardOptimizer = async () => {
    setErrorMsg(null);
    setStatusMessage(null);
    setIsOptimizing(true);
    try {
      const res = await fetch('/api/gemini/superpowers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'auto-storyboard-polish',
          project,
          goal: optimizationGoal,
        }),
      });
      const data = await res.json();
      if (!res.ok || data.error) {
        throw new Error(data.error || 'Storyboard optimization failed');
      }
      setOptimizationPreview(data);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to optimize storyboard.');
    } finally {
      setIsOptimizing(false);
    }
  };

  const handleApplyOptimization = () => {
    if (!optimizationPreview) return;
    const baseGrade = project.colorGrade || DEFAULT_COLOR_GRADE;
    const patchMap = new Map(optimizationPreview.scenes.map((s) => [s.id, s]));

    onUpdateProject({
      ...project,
      visualStyle: optimizationPreview.visualStyle || project.visualStyle,
      soundtrackMood: optimizationPreview.soundtrackMood || project.soundtrackMood,
      selectedModelId: optimizationPreview.recommendedModel || project.selectedModelId,
      colorGrade: {
        ...baseGrade,
        lutId: optimizationPreview.recommendedLutId || baseGrade.lutId,
      },
      scenes: project.scenes.map((s) => {
        const next = patchMap.get(s.id);
        return next
          ? {
              ...s,
              title: next.title || s.title,
              visualPrompt: next.visualPrompt || s.visualPrompt,
              cameraMotion: next.cameraMotion || s.cameraMotion,
              lighting: next.lighting || s.lighting,
              audioCue: next.audioCue || s.audioCue,
              modelId: next.modelId || s.modelId,
              transition: next.transition || s.transition,
              durationSec:
                next.durationSec >= 3 && next.durationSec <= 12
                  ? next.durationSec
                  : s.durationSec,
            }
          : s;
      }),
      updatedAt: new Date().toISOString(),
    });
    setStatusMessage('All storyboard scenes, models, and LUT grade upgraded in AI Director.');
  };

  const handleRunOsintScout = async () => {
    if (!osintQuery.trim()) return;
    setErrorMsg(null);
    setStatusMessage(null);
    setIsScoutingOsint(true);
    try {
      const res = await fetch('/api/osint/research', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'scout',
          query: osintQuery.trim(),
          targetModel: project.selectedModelId,
        }),
      });
      const data = await res.json();
      if (!res.ok || data.error) {
        throw new Error(data.error || 'OSINT visual scout failed');
      }
      setOsintScoutResult(data);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to execute OSINT research.');
    } finally {
      setIsScoutingOsint(false);
    }
  };

  const handleSelectOsintModelForDirector = (modelId: DirectorVideoModelId, label: string) => {
    onUpdateProject({
      ...project,
      selectedModelId: modelId,
      scenes: project.scenes.map((s) => ({ ...s, modelId })),
      updatedAt: new Date().toISOString(),
    });
    setStatusMessage(`Routed AI Director & all storyboard scenes to ${label} (${modelId}).`);
  };

  const handleApplyOsintScoutToDirector = () => {
    if (!osintScoutResult) return;
    const baseGrade = project.colorGrade || DEFAULT_COLOR_GRADE;
    onUpdateProject({
      ...project,
      selectedModelId: osintScoutResult.recommendedModel || project.selectedModelId,
      colorGrade: {
        ...baseGrade,
        lutId: osintScoutResult.recommendedLutId || baseGrade.lutId,
      },
      scenes: project.scenes.map((s, idx) =>
        idx === 0
          ? {
              ...s,
              title: osintScoutResult.wiki?.title || s.title,
              visualPrompt: osintScoutResult.cinematicPrompt,
              lighting: osintScoutResult.lightingNotes,
              modelId: osintScoutResult.recommendedModel || s.modelId,
            }
          : s
      ),
      updatedAt: new Date().toISOString(),
    });
    setStatusMessage('OSINT visual intelligence & LUT preset applied to Scene 1 in AI Director.');
  };

  const tabs: Array<{ id: SuperpowerTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'vision', label: 'Vision Reverse-Prompt', icon: Eye },
    { id: 'dna', label: 'Style DNA & Optics', icon: Dna },
    { id: 'voice', label: 'AI Voiceover (TTS)', icon: Mic },
    { id: 'optimizer', label: 'Script Optimizer', icon: Sparkles },
    { id: 'osint', label: 'OSINT & Open Hub', icon: Globe },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-4xl max-h-[90vh] bg-[#111118] border border-[#262636] rounded-2xl shadow-2xl flex flex-col overflow-hidden"
      >
        {/* Top Modal Header */}
        <div className="px-6 py-4 border-b border-[#1f1f2d] bg-[#14141e] flex items-center justify-between gap-4 shrink-0">
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-bold text-white truncate">
              AI Superpowers &amp; Multimodal Modules
            </h2>
            <p className="text-xs text-[#9494a8] truncate">
              Vision prompt extraction, continuity Style DNA lock, Gemini TTS narration, and script optimization.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close AI Superpowers"
            className="p-2 rounded-lg bg-[#1b1b28] hover:bg-[#252538] text-[#9494a8] hover:text-white transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Segmented Navigation Bar */}
        <div className="px-6 py-3 border-b border-[#1f1f2d] bg-[#0e0e15] flex items-center gap-1.5 overflow-x-auto shrink-0">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setTabDirection(computeTabDirection(SUPERPOWER_TABS, activeTab, tab.id));
                  setActiveTab(tab.id);
                  setErrorMsg(null);
                  setStatusMessage(null);
                  if (tab.id === 'osint' && osintModels.length === 0) {
                    loadOsintModels();
                  }
                }}
                className={`relative px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isActive
                    ? 'text-white'
                    : 'text-[#9494a8] hover:text-white hover:bg-[#171724]'
                }`}
              >
                {isActive && (
                  <motion.span
                    layoutId="superpowersActiveTab"
                    transition={TAB_INDICATOR_SPRING}
                    className="absolute inset-0 rounded-lg bg-[#1f1f2f] border border-[#e23be2]/50"
                  />
                )}
                <Icon className={`relative z-10 w-3.5 h-3.5 ${isActive ? 'text-[#e23be2]' : ''}`} />
                <span className="relative z-10">{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto overflow-x-hidden p-6 space-y-5">
          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {statusMessage && (
            <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-300 flex items-center gap-2">
              <Check className="w-4 h-4 shrink-0" />
              <span>{statusMessage}</span>
            </div>
          )}

          <AnimatedTabPanel tabKey={activeTab} direction={tabDirection} distancePx={18}>
          {/* TAB 1: Vision Reverse-Prompt */}
          {activeTab === 'vision' && (
            <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
              <div className="md:col-span-5 space-y-3">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleImageUpload}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full h-48 rounded-xl border border-dashed border-[#34344c] hover:border-[#e23be2] bg-[#0b0b10] flex flex-col items-center justify-center p-4 text-center transition-colors cursor-pointer overflow-hidden relative"
                >
                  {uploadedPreviewUrl ? (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={uploadedPreviewUrl}
                      alt="Reference preview"
                      className="w-full h-full object-cover rounded-lg"
                    />
                  ) : (
                    <>
                      <Upload className="w-6 h-6 text-[#e23be2] mb-2" />
                      <span className="text-xs font-semibold text-white">
                        Upload Reference Image
                      </span>
                      <span className="text-[11px] text-[#9494a8] mt-1">
                        PNG, JPG, or WebP frame
                      </span>
                    </>
                  )}
                </button>

                <div>
                  <label className="block text-xs font-semibold text-[#c6c6d8] mb-1">
                    Optional Visual Notes
                  </label>
                  <textarea
                    rows={3}
                    value={visionReferenceText}
                    onChange={(e) => setVisionReferenceText(e.target.value)}
                    suppressHydrationWarning
                    placeholder="Or describe a frame/style to reverse-engineer (e.g. 'neon rain penthouse silhouette')…"
                    className="w-full p-2.5 rounded-xl bg-[#0b0b10] border border-[#232332] focus:border-[#e23be2] focus:outline-none text-xs text-white resize-none"
                  />
                </div>

                <button
                  type="button"
                  onClick={handleRunVisionAnalysis}
                  disabled={isAnalyzingVision || (!uploadedPreviewUrl && !visionReferenceText.trim())}
                  className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-[#e23be2] to-[#7b5cff] hover:brightness-110 text-xs font-bold text-white flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-45"
                >
                  {isAnalyzingVision ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Extracting Visual DNA…</span>
                    </>
                  ) : (
                    <>
                      <Eye className="w-4 h-4" />
                      <span>Extract Prompt &amp; Style DNA</span>
                    </>
                  )}
                </button>
              </div>

              <div className="md:col-span-7 rounded-xl bg-[#0e0e15] border border-[#1f1f2d] p-4 flex flex-col justify-between space-y-4">
                {visionResult ? (
                  <>
                    <div className="space-y-3">
                      <div className="flex items-center justify-between text-xs text-[#9494a8]">
                        <span>Extracted Specification</span>
                        <span className="font-mono text-[#c6c6d8]">{visionResult.provider}</span>
                      </div>

                      <div>
                        <div className="text-[11px] font-semibold text-[#9494a8] mb-1">
                          Prompt
                        </div>
                        <p className="p-3 rounded-lg bg-[#14141e] border border-[#232332] text-xs text-white leading-relaxed">
                          {visionResult.extractedPrompt}
                        </p>
                      </div>

                      <div>
                        <div className="text-[11px] font-semibold text-[#9494a8] mb-1">
                          Style DNA Lock
                        </div>
                        <p className="text-xs text-[#c6c6d8] leading-relaxed">
                          {visionResult.styleDna}
                        </p>
                      </div>

                      <div className="grid grid-cols-2 gap-3 text-xs pt-1">
                        <div>
                          <span className="text-[11px] text-[#9494a8] block">Optics &amp; Motion</span>
                          <span className="text-white font-medium">
                            {visionResult.cameraShot} · {visionResult.cameraMotion}
                          </span>
                        </div>
                        <div>
                          <span className="text-[11px] text-[#9494a8] block">Recommended LUT &amp; Model</span>
                          <span className="text-white font-medium font-mono">
                            {DIRECTOR_LUT_PRESETS.find((l) => l.id === visionResult.recommendedLutId)?.shortLabel || visionResult.recommendedLutId} · {visionResult.recommendedModel}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 pt-1">
                        <span className="text-[11px] text-[#9494a8]">Palette:</span>
                        {visionResult.colorPalette.map((hex, idx) => (
                          <span key={idx} className="inline-flex items-center gap-1 text-[11px] font-mono text-[#c6c6d8]">
                            <span
                              className="w-3.5 h-3.5 rounded-sm border border-white/20 inline-block"
                              style={{ backgroundColor: hex }}
                            />
                            {hex}
                          </span>
                        ))}
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2 pt-3 border-t border-[#1f1f2d]">
                      <button
                        type="button"
                        onClick={() => {
                          onSendToStudio({
                            prompt: visionResult.extractedPrompt,
                            negativePrompt: visionResult.negativePrompt,
                            lightingStyle: visionResult.lighting,
                            cameraShot: visionResult.cameraShot,
                            mode: 'image',
                          });
                          onClose();
                        }}
                        className="flex-1 py-2 px-3 rounded-lg bg-[#1a1a28] hover:bg-[#232336] border border-[#2e2e44] text-xs font-bold text-white flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <span>Send to Studio</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={handleApplyVisionToDirector}
                        className="flex-1 py-2 px-3 rounded-lg bg-gradient-to-r from-[#e23be2] to-[#7b5cff] hover:brightness-110 text-xs font-bold text-white flex items-center justify-center gap-1.5 transition-all cursor-pointer whitespace-nowrap"
                      >
                        <span>Sync to AI Director</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </>
                ) : (
                  <div className="h-full flex flex-col items-center justify-center text-center py-10 text-[#9494a8] space-y-2">
                    <Eye className="w-8 h-8 text-[#7b5cff]/70" />
                    <p className="text-xs font-semibold text-white">
                      Ready to inspect visual DNA
                    </p>
                    <p className="text-xs max-w-xs">
                      Upload any reference frame or type visual notes on the left to extract lighting, lens optics, color palette, and LUT presets.
                    </p>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 2: Style DNA & Shot Choreography */}
          {activeTab === 'dna' && (
            <div className="space-y-5">
              <div className="rounded-xl bg-[#0e0e15] border border-[#1f1f2d] p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-white">
                      Multi-Scene Style DNA Continuity Lock
                    </h3>
                    <p className="text-xs text-[#9494a8]">
                      Enforce consistent character look, lens stock, and lighting language across all {project.scenes.length} AI Director scenes.
                    </p>
                  </div>
                </div>

                <textarea
                  rows={2}
                  value={styleDnaInput}
                  onChange={(e) => setStyleDnaInput(e.target.value)}
                  suppressHydrationWarning
                  className="w-full p-3 rounded-xl bg-[#0b0b10] border border-[#232332] focus:border-[#e23be2] focus:outline-none text-xs text-white resize-none"
                />

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={handleLockStyleDnaAcrossScenes}
                    disabled={isApplyingDna || !styleDnaInput.trim()}
                    className="px-4 py-2 rounded-lg bg-gradient-to-r from-[#e23be2] to-[#7b5cff] hover:brightness-110 text-xs font-bold text-white flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-45"
                  >
                    {isApplyingDna ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Harmonizing Scenes…</span>
                      </>
                    ) : (
                      <>
                        <Dna className="w-3.5 h-3.5" />
                        <span>Lock Style DNA Across Director Scenes</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              <div className="rounded-xl bg-[#0e0e15] border border-[#1f1f2d] p-4 space-y-3">
                <div>
                  <h3 className="text-sm font-bold text-white">
                    Director of Photography — Shot Choreography
                  </h3>
                  <p className="text-xs text-[#9494a8]">
                    Design a 3-point lighting rig, camera trajectory, and tailored artifact-shield negative prompt for a single hero shot.
                  </p>
                </div>

                <textarea
                  rows={2}
                  value={choreographySeedPrompt}
                  onChange={(e) => setChoreographySeedPrompt(e.target.value)}
                  suppressHydrationWarning
                  placeholder="Describe the shot beat to choreograph…"
                  className="w-full p-3 rounded-xl bg-[#0b0b10] border border-[#232332] focus:border-[#7b5cff] focus:outline-none text-xs text-white resize-none"
                />

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={handleRunShotChoreography}
                    disabled={isChoreographing || !choreographySeedPrompt.trim()}
                    className="px-4 py-2 rounded-lg bg-[#1a1a28] hover:bg-[#242438] border border-[#7b5cff]/45 text-xs font-bold text-white flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-45"
                  >
                    {isChoreographing ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-[#e23be2]" />
                        <span>Choreographing Shot…</span>
                      </>
                    ) : (
                      <>
                        <Wand2 className="w-3.5 h-3.5 text-[#e23be2]" />
                        <span>Choreograph Lighting &amp; Optics</span>
                      </>
                    )}
                  </button>
                </div>

                {choreographyResult && (
                  <div className="pt-3 border-t border-[#1f1f2d] space-y-2.5">
                    <div className="text-xs text-white leading-relaxed bg-[#14141e] p-3 rounded-lg border border-[#232332]">
                      {choreographyResult.enhancedPrompt}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                      <div>
                        <span className="text-[11px] text-[#9494a8] block">Lighting Rig</span>
                        <span className="text-white">{choreographyResult.lightingRig}</span>
                      </div>
                      <div>
                        <span className="text-[11px] text-[#9494a8] block">Camera Trajectory</span>
                        <span className="text-white">{choreographyResult.cameraTrajectory}</span>
                      </div>
                      <div>
                        <span className="text-[11px] text-[#9494a8] block">Lens Spec</span>
                        <span className="text-white">{choreographyResult.lensSpec}</span>
                      </div>
                    </div>
                    <div className="flex justify-end pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          onSendToStudio({
                            prompt: choreographyResult.enhancedPrompt,
                            negativePrompt: choreographyResult.negativePrompt,
                            lightingStyle: choreographyResult.lightingRig,
                            cameraShot: choreographyResult.lensSpec,
                            mode: 'video',
                          });
                          onClose();
                        }}
                        className="px-3.5 py-2 rounded-lg bg-gradient-to-r from-[#e23be2] to-[#7b5cff] text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer"
                      >
                        <span>Send Choreographed Shot to Studio</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 3: AI Voiceover & Narration (TTS) */}
          {activeTab === 'voice' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#c6c6d8] mb-1">
                    Target Director Scene
                  </label>
                  <select
                    value={selectedSceneId}
                    onChange={(e) => handleSelectVoiceScene(e.target.value)}
                    suppressHydrationWarning
                    className="w-full px-3 py-2 rounded-lg bg-[#0b0b10] border border-[#232332] text-xs text-white focus:outline-none cursor-pointer"
                  >
                    {project.scenes.map((s) => (
                      <option key={s.id} value={s.id}>
                        Scene {s.sceneNumber}: {s.title}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#c6c6d8] mb-1">
                    AI Voice Persona
                  </label>
                  <select
                    value={voiceName}
                    onChange={(e) => setVoiceName(e.target.value)}
                    suppressHydrationWarning
                    className="w-full px-3 py-2 rounded-lg bg-[#0b0b10] border border-[#232332] text-xs text-white focus:outline-none cursor-pointer"
                  >
                    {VOICE_OPTIONS.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#c6c6d8] mb-1">
                  Delivery &amp; Vocal Direction
                </label>
                <input
                  type="text"
                  value={voiceStyle}
                  onChange={(e) => setVoiceStyle(e.target.value)}
                  suppressHydrationWarning
                  className="w-full px-3 py-2 rounded-lg bg-[#0b0b10] border border-[#232332] text-xs text-white focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#c6c6d8] mb-1">
                  Narration / Spoken Script
                </label>
                <textarea
                  rows={3}
                  value={narrationText}
                  onChange={(e) => setNarrationText(e.target.value)}
                  suppressHydrationWarning
                  placeholder="Enter scene voiceover narration or spoken dialogue…"
                  className="w-full p-3 rounded-xl bg-[#0b0b10] border border-[#232332] focus:border-[#e23be2] focus:outline-none text-xs text-white resize-none"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="text-xs text-[#9494a8]">
                  {voiceProvider ? `Last generated via ${voiceProvider}` : 'Generates 24kHz WAV narration and attaches to scene playback'}
                </span>
                <button
                  type="button"
                  onClick={handleGenerateVoiceover}
                  disabled={isSynthesizingVoice || !narrationText.trim()}
                  className="px-4 py-2 rounded-lg bg-gradient-to-r from-[#e23be2] to-[#7b5cff] hover:brightness-110 text-xs font-bold text-white flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-45"
                >
                  {isSynthesizingVoice ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Synthesizing Audio…</span>
                    </>
                  ) : (
                    <>
                      <Volume2 className="w-3.5 h-3.5" />
                      <span>Synthesize &amp; Attach Voiceover</span>
                    </>
                  )}
                </button>
              </div>

              {voiceOutputUrl && (
                <div className="rounded-xl bg-[#0e0e15] border border-[#232332] p-3.5 flex flex-wrap items-center justify-between gap-3">
                  <audio controls src={voiceOutputUrl} className="h-9 flex-1 min-w-[220px]" />
                  <a
                    href={voiceOutputUrl}
                    download={`scene-voiceover-${voiceName.toLowerCase()}.wav`}
                    className="px-3 py-2 rounded-lg bg-[#1a1a28] hover:bg-[#232336] border border-[#2e2e44] text-xs font-semibold text-white flex items-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download WAV</span>
                  </a>
                </div>
              )}
            </div>
          )}

          {/* TAB 4: Script & Pacing Optimizer */}
          {activeTab === 'optimizer' && (
            <div className="space-y-4">
              <div className="rounded-xl bg-[#0e0e15] border border-[#1f1f2d] p-4 space-y-3">
                <div>
                  <h3 className="text-sm font-bold text-white">
                    Showrunner AI Storyboard &amp; Pacing Optimizer
                  </h3>
                  <p className="text-xs text-[#9494a8]">
                    Audits all {project.scenes.length} scenes in &ldquo;{project.title}&rdquo;, routes each shot to the strongest model (Wan 2.2 / LTX-2.5 / MiniMax-H3), and tunes transitions + LUT grading.
                  </p>
                </div>

                <textarea
                  rows={2}
                  value={optimizationGoal}
                  onChange={(e) => setOptimizationGoal(e.target.value)}
                  suppressHydrationWarning
                  className="w-full p-3 rounded-xl bg-[#0b0b10] border border-[#232332] focus:border-[#e23be2] focus:outline-none text-xs text-white resize-none"
                />

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={handleRunStoryboardOptimizer}
                    disabled={isOptimizing || project.scenes.length === 0}
                    className="px-4 py-2 rounded-lg bg-gradient-to-r from-[#e23be2] to-[#7b5cff] hover:brightness-110 text-xs font-bold text-white flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-45"
                  >
                    {isOptimizing ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Auditing &amp; Optimizing…</span>
                      </>
                    ) : (
                      <>
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>Analyze &amp; Optimize Storyboard</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              {optimizationPreview && (
                <div className="rounded-xl bg-[#0e0e15] border border-[#232332] p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-white">Proposed Upgrade Plan</span>
                    <span className="text-[11px] font-mono text-[#9494a8]">
                      {optimizationPreview.provider} · LUT: {optimizationPreview.recommendedLutId} · Lead Model: {optimizationPreview.recommendedModel}
                    </span>
                  </div>
                  <p className="text-xs text-[#c6c6d8] leading-relaxed">
                    {optimizationPreview.summary}
                  </p>
                  <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                    {optimizationPreview.scenes.map((scene, idx) => (
                      <div
                        key={scene.id || idx}
                        className="p-2.5 rounded-lg bg-[#14141e] border border-[#232332] text-xs space-y-1"
                      >
                        <div className="flex items-center justify-between font-semibold text-white">
                          <span>
                            {idx + 1}. {scene.title}
                          </span>
                          <span className="font-mono text-[11px] text-[#9494a8]">
                            {scene.modelId} · {scene.transition} · {scene.durationSec}s
                          </span>
                        </div>
                        <p className="text-[#9494a8] line-clamp-2">{scene.visualPrompt}</p>
                      </div>
                    ))}
                  </div>
                  <div className="flex justify-end pt-2 border-t border-[#1f1f2d]">
                    <button
                      type="button"
                      onClick={handleApplyOptimization}
                      className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-bold text-white flex items-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Apply Upgrades to Director</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 5: OSINT & Open-Source Video Hub */}
          {activeTab === 'osint' && (
            <div className="space-y-5">
              {/* Public OSINT Location & Cinema Visual Reference Scout */}
              <div className="rounded-xl bg-[#0e0e15] border border-[#1f1f2d] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-white flex items-center gap-1.5">
                      <Globe className="w-4 h-4 text-[#e23be2]" />
                      <span>Open-Source Visual OSINT Scout (Wikipedia + Wikimedia Commons)</span>
                    </h3>
                    <p className="text-xs text-[#9494a8]">
                      Gather real-world architectural, cultural, and lighting references from public open archives to ground your free AI video prompts.
                    </p>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={osintQuery}
                    onChange={(e) => setOsintQuery(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleRunOsintScout();
                      }
                    }}
                    suppressHydrationWarning
                    placeholder="Search location, era, lighting, or architecture (e.g. 'Baroque Venice canal fog')…"
                    className="flex-1 px-3 py-2 rounded-lg bg-[#0b0b10] border border-[#232332] focus:border-[#e23be2] focus:outline-none text-xs text-white"
                  />
                  <button
                    type="button"
                    onClick={handleRunOsintScout}
                    disabled={isScoutingOsint || !osintQuery.trim()}
                    className="px-4 py-2 rounded-lg bg-gradient-to-r from-[#e23be2] to-[#7b5cff] hover:brightness-110 text-xs font-bold text-white flex items-center justify-center gap-1.5 transition-all cursor-pointer disabled:opacity-45 shrink-0"
                  >
                    {isScoutingOsint ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Scouting Intel…</span>
                      </>
                    ) : (
                      <>
                        <Search className="w-3.5 h-3.5" />
                        <span>Scout Public Reference</span>
                      </>
                    )}
                  </button>
                </div>

                {osintScoutResult && (
                  <div className="pt-3 border-t border-[#1f1f2d] space-y-3">
                    {osintScoutResult.wiki && (
                      <div className="p-3 rounded-lg bg-[#14141e] border border-[#232332] space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-white">
                            {osintScoutResult.wiki.title}
                          </span>
                          <a
                            href={osintScoutResult.wiki.pageUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-[11px] text-[#7b5cff] hover:text-white inline-flex items-center gap-1"
                          >
                            <span>Wikipedia</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        </div>
                        <p className="text-xs text-[#c6c6d8] line-clamp-3 leading-relaxed">
                          {osintScoutResult.wiki.extract}
                        </p>
                      </div>
                    )}

                    {osintScoutResult.visuals.length > 0 && (
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                        {osintScoutResult.visuals.map((vis, idx) => (
                          <a
                            key={idx}
                            href={vis.sourceUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="group rounded-lg bg-[#14141e] border border-[#232332] hover:border-[#e23be2]/60 overflow-hidden transition-colors"
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={vis.thumbUrl}
                              alt={vis.title}
                              referrerPolicy="no-referrer"
                              onError={(e) => {
                                e.currentTarget.style.display = 'none';
                              }}
                              className="w-full h-24 object-cover bg-[#0b0b10]"
                            />
                            <div className="px-2 py-1.5 text-[10px] text-[#c6c6d8] truncate">
                              {vis.title}
                            </div>
                          </a>
                        ))}
                      </div>
                    )}

                    <div className="p-3 rounded-lg bg-[#14141e] border border-[#232332] space-y-2">
                      <div className="flex items-center justify-between text-[11px] text-[#9494a8]">
                        <span>Synthesized Open-Source Video Prompt</span>
                        <span className="font-mono">{osintScoutResult.provider}</span>
                      </div>
                      <p className="text-xs text-white leading-relaxed">
                        {osintScoutResult.cinematicPrompt}
                      </p>
                      <div className="text-[11px] text-[#9494a8]">
                        Lighting: {osintScoutResult.lightingNotes} · Camera: {osintScoutResult.cameraPlan}
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          onSendToStudio({
                            prompt: osintScoutResult.cinematicPrompt,
                            negativePrompt: osintScoutResult.negativePrompt,
                            lightingStyle: osintScoutResult.lightingNotes,
                            cameraShot: osintScoutResult.cameraPlan,
                            mode: 'video',
                          });
                          onClose();
                        }}
                        className="flex-1 py-2 px-3 rounded-lg bg-[#1a1a28] hover:bg-[#232336] border border-[#2e2e44] text-xs font-bold text-white flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <span>Send to Free Video Studio</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={handleApplyOsintScoutToDirector}
                        className="flex-1 py-2 px-3 rounded-lg bg-gradient-to-r from-[#e23be2] to-[#7b5cff] hover:brightness-110 text-xs font-bold text-white flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <span>Sync Intel to AI Director</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Live Hugging Face Open-Source Text-to-Video Model Hub */}
              <div className="rounded-xl bg-[#0e0e15] border border-[#1f1f2d] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-white flex items-center gap-1.5">
                      <Cpu className="w-4 h-4 text-[#7b5cff]" />
                      <span>Hugging Face Open-Source Video Hub</span>
                    </h3>
                    <p className="text-xs text-[#9494a8]">
                      Live public registry of top open-weights video models ({osintModelsSource || 'Connecting…'}). 100% free workflow routing.
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={loadOsintModels}
                    disabled={isLoadingOsintModels}
                    className="px-3 py-1.5 rounded-lg bg-[#171724] hover:bg-[#222234] border border-[#262636] text-xs font-semibold text-white flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isLoadingOsintModels ? 'animate-spin' : ''}`} />
                    <span>Refresh Live API</span>
                  </button>
                </div>

                {isLoadingOsintModels && osintModels.length === 0 ? (
                  <div className="py-6 flex items-center justify-center gap-2 text-xs text-[#9494a8]">
                    <Loader2 className="w-4 h-4 animate-spin text-[#e23be2]" />
                    <span>Querying Hugging Face text-to-video weights…</span>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {osintModels.map((model) => (
                      <div
                        key={model.id}
                        className="p-3 rounded-xl bg-[#14141e] border border-[#232332] flex flex-col justify-between gap-2.5"
                      >
                        <div>
                          <div className="flex items-start justify-between gap-2">
                            <span className="text-xs font-bold text-white truncate">{model.id}</span>
                            <a
                              href={model.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              aria-label={`Open ${model.id} on Hugging Face`}
                              className="text-[#9494a8] hover:text-white shrink-0"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                            </a>
                          </div>
                          <p className="text-[11px] text-[#9494a8] mt-1 line-clamp-2">
                            {model.specialty}
                          </p>
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#1f1f2d]">
                          <span className="text-[10px] font-mono tabular-nums text-[#c6c6d8]">
                            {model.downloads.toLocaleString()} dl · {model.likes.toLocaleString()} likes
                          </span>
                          {model.directorModelId && (
                            <button
                              type="button"
                              onClick={() =>
                                handleSelectOsintModelForDirector(
                                  model.directorModelId as DirectorVideoModelId,
                                  model.name
                                )
                              }
                              className="px-2.5 py-1 rounded-md bg-[#1f1f2f] hover:bg-[#e23be2]/25 border border-[#7b5cff]/40 text-[10px] font-bold text-white cursor-pointer transition-colors"
                            >
                              Use in Director
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
          </AnimatedTabPanel>
        </div>
      </div>
    </div>
  );
}
