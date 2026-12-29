'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Play,
  Pause,
  Zap,
  Cloud,
  Plug,
  Users,
  Mic,
  SlidersHorizontal,
  HardDrive,
  Plus,
  Copy,
  Trash2,
  ChevronLeft,
  ChevronRight,
  Download,
  Brush,
  Layers,
  SplitSquareHorizontal,
  Upload,
  RefreshCw,
  Link2,
  Film,
  Volume2,
  X,
  CheckCircle2,
  AlertCircle,
  Keyboard,
  Save,
  Share2,
  FileJson,
  Sparkles,
  Wrench,
  Activity,
} from 'lucide-react';
import { useVidGenStore, parseCivitaiRefInput, type StudioShot } from '@/lib/store';
import { useHardwareProbe, getTierLabel } from '@/hooks/useHardwareProbe';
import {
  VERIFIED_MODEL_REGISTRY,
  PROCEDURAL_FALLBACK_SPEC,
  LOCAL_VOICE_PROFILES,
  type VoiceProfileId,
} from '@/lib/models-registry';
import {
  getCacheStorageSummary,
  downloadModelToOpfs,
  deleteCachedModel,
  clearAllModelCache,
  formatBytes,
  type CacheStorageSummary,
  type ModelDownloadProgress,
} from '@/lib/model-cache';
import {
  ParallaxCinemaRenderer,
  CAMERA_TRAJECTORIES,
  CINEMA_LUTS,
  exportTimelineToMp4,
  type CameraTrajectoryId,
  type CinemaLutId,
  type ExportMp4Result,
} from '@/lib/webcodecs-engine';
import {
  SFX_PRESETS,
  encodePcmToWavBlob,
  synthesizeProceduralSfxPcm,
  mixPcmTracks,
  playAudioPreviewBlob,
  type SfxPresetId,
} from '@/lib/audio-engine';
import { persistGalleryItem } from '@/lib/galleryStorage';
import type { WorkerPipelineEvent, WorkerPipelineRequest } from '@/workers/webgpu.worker';
import type { AudioWorkerEvent, AudioWorkerRequest, VoiceEmotion } from '@/workers/audio.worker';
import { trpc } from '@/lib/trpc/client';
import { motion } from 'motion/react';
import {
  computeTabDirection,
  type SlideDirection,
  TAB_INDICATOR_SPRING,
} from '@/lib/tabMotion';
import AnimatedTabPanel from './AnimatedTabPanel';
import CanvasMaskEditor from './CanvasMaskEditor';
import OpenWebUiModal from './OpenWebUiModal';
import { PWAInstallButton } from './PWAInstallButton';
import { TURNKEY_PROJECT_TEMPLATES } from '@/lib/turnkeyProjects';

type LeftDockTab = 'cast' | 'audio' | 'optics' | 'cache';
const LEFT_DOCK_TABS: readonly LeftDockTab[] = ['cast', 'audio', 'optics', 'cache'];

interface VidGenStudioProps {
  onOpenLegacyView?: (view: 'director' | 'gallery' | 'image' | 'mcp') => void;
}

interface CloudBannerState {
  tone: 'info' | 'success' | 'error';
  title: string;
  message: string;
  requiredKeys?: string[];
}

export default function VidGenStudio({ onOpenLegacyView }: VidGenStudioProps) {
  const { report: hw, reprobe } = useHardwareProbe();

  const {
    projectTitle,
    aspectRatio,
    activeResolution,
    exportFormat,
    upscale1080p,
    filmGrain,
    autoDownloadModels,
    autoMemoryCleanup,
    activeShotId,
    shots,
    characters,
    isRenderingLocal,
    isRenderingCloud,
    renderProgressPct,
    renderStatusText,
    vramUsedMb,
    oomNotice,
    compareMode,
    showDepthView,
    lastSavedAt,
    setProjectTitle,
    setAspectRatio,
    setActiveResolution,
    setExportFormat,
    setUpscale1080p,
    setFilmGrain,
    setAutoDownloadModels,
    setAutoMemoryCleanup,
    setActiveShotId,
    setCompareMode,
    setShowDepthView,
    setTelemetry,
    addShot,
    updateShot,
    deleteShot,
    duplicateShot,
    moveShot,
    reorderShots,
    addCharacter,
    updateCharacter,
    deleteCharacter,
    loadStoryboardFromBase64,
    exportProjectJson,
    importProjectJson,
    hydrateFromIndexedDb,
    persistToIndexedDb,
    activeTemplateId,
    loadTurnkeyTemplate,
  } = useVidGenStore();

  const [dockTab, setDockTab] = useState<LeftDockTab>('optics');
  const [dockDirection, setDockDirection] = useState<SlideDirection>(1);
  const handleSelectDockTab = useCallback((nextTab: LeftDockTab) => {
    setDockTab((prev) => {
      setDockDirection(computeTabDirection(LEFT_DOCK_TABS, prev, nextTab));
      return nextTab;
    });
  }, []);
  const [isMaskMode, setIsMaskMode] = useState(false);
  const [isInpainting, setIsInpainting] = useState(false);
  const [isOpenWebUiOpen, setIsOpenWebUiOpen] = useState(false);
  const [isShortcutsOpen, setIsShortcutsOpen] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playProgress, setPlayProgress] = useState(0.18);
  const [compareSplit, setCompareSplit] = useState(50);
  const [pointerOffset, setPointerOffset] = useState({ x: 0, y: 0 });
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);

  const [cacheSummary, setCacheSummary] = useState<CacheStorageSummary>({
    opfsSupported: false,
    totalUsedBytes: 0,
    quotaBytes: 0,
    cachedModels: [],
  });
  const [downloadProgress, setDownloadProgress] = useState<Record<string, ModelDownloadProgress>>({});

  const [isExporting, setIsExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState(0);
  const [exportMessage, setExportMessage] = useState('');
  const [lastExport, setLastExport] = useState<ExportMp4Result | null>(null);
  const [savedToGalleryId, setSavedToGalleryId] = useState<number | null>(null);

  const [cloudBanner, setCloudBanner] = useState<CloudBannerState | null>(null);
  const [isSynthVoice, setIsSynthVoice] = useState(false);
  const [storyboardIdea, setStoryboardIdea] = useState('');
  const [snapshotIdParam, setSnapshotIdParam] = useState<string | null>(null);
  const [mcpQueryText, setMcpQueryText] = useState('Wan2.2');
  const [mcpOutputText, setMcpOutputText] = useState<string>('');

  // tRPC typed queries & mutations
  const capabilitiesQuery = trpc.studio.getCapabilities.useQuery(undefined, {
    staleTime: 60_000,
  });
  const presetsQuery = trpc.studio.getPresets.useQuery(undefined, {
    staleTime: 120_000,
  });
  const diagnosticsQuery = trpc.studio.systemDiagnostics.useQuery(undefined, {
    staleTime: 30_000,
  });
  const mcpToolsQuery = trpc.studio.listMcpTools.useQuery(undefined, {
    staleTime: 60_000,
  });
  const snapshotQuery = trpc.studio.loadProjectSnapshot.useQuery(
    { snapshotId: snapshotIdParam || 'none' },
    { enabled: Boolean(snapshotIdParam) }
  );
  const cloudConfigured = useMemo(
    () => capabilitiesQuery.data?.configured ?? {},
    [capabilitiesQuery.data]
  );
  const cloudRenderMutation = trpc.studio.cloudRender.useMutation();
  const planStoryboardMutation = trpc.studio.planStoryboard.useMutation();
  const saveSnapshotMutation = trpc.studio.saveProjectSnapshot.useMutation();
  const executeMcpMutation = trpc.studio.executeMcpTool.useMutation();

  // Dynamic Resolution Downscaling Toast & Retry State
  const [resolutionToast, setResolutionToast] = useState<{
    id: string;
    shotId?: string;
    previousResolution: string;
    nextResolution: string;
    reason: string;
    proactive: boolean;
  } | null>(null);
  const [downscaleRetryInfo, setDownscaleRetryInfo] = useState<{
    shotId?: string;
    previousResolution: string;
    nextResolution: string;
    reason: string;
  } | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingStoryboardBatchRef = useRef(false);
  const [isHydrated, setIsHydrated] = useState(false);
  const [storyboardImportNonce, setStoryboardImportNonce] = useState(0);

  const showDownscaleToast = useCallback(
    (toast: {
      shotId?: string;
      previousResolution: string;
      nextResolution: string;
      reason: string;
      proactive: boolean;
    }) => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      setResolutionToast({ ...toast, id: String(Date.now()) });
      toastTimerRef.current = setTimeout(() => {
        setResolutionToast(null);
      }, 6500);
    },
    []
  );

  // Add Character / LoRA mini-form
  const [newCharName, setNewCharName] = useState('');
  const [newCharRole, setNewCharRole] = useState('');
  const [newCharStyle, setNewCharStyle] = useState('');
  const [newCharLora, setNewCharLora] = useState('');
  const [newCharCivitaiInput, setNewCharCivitaiInput] = useState('');
  const [newCharCivitaiVersion, setNewCharCivitaiVersion] = useState('');
  const [newCharTriggerWords, setNewCharTriggerWords] = useState('');

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rendererRef = useRef<ParallaxCinemaRenderer | null>(null);
  const webgpuWorkerRef = useRef<Worker | null>(null);
  const audioWorkerRef = useRef<Worker | null>(null);
  const rafRef = useRef<number | null>(null);
  const audioPcmMapRef = useRef<Map<string, { pcm: Float32Array; sampleRate: number }>>(new Map());
  const pendingRenderResolvers = useRef<
    Map<string, { resolve: (ev: WorkerPipelineEvent) => void }>
  >(new Map());
  const pendingAudioResolvers = useRef<
    Map<string, { resolve: (ev: AudioWorkerEvent) => void }>
  >(new Map());

  const activeShot = useMemo(
    () => shots.find((s) => s.id === activeShotId) || shots[0],
    [shots, activeShotId]
  );

  const totalDurationSec = useMemo(
    () => shots.reduce((acc, s) => acc + s.durationSec, 0),
    [shots]
  );

  const objectUrlsRef = useRef<Set<string>>(new Set());
  const pointerRafRef = useRef<number | null>(null);
  const pendingPointerRef = useRef<{ x: number; y: number } | null>(null);
  const lastPointerFrameTimeRef = useRef<number>(0);

  // Hydrate IndexedDB & deep-link ?storyboard=<base64> or ?snapshot=<id> on mount
  useEffect(() => {
    void (async () => {
      await hydrateFromIndexedDb();
      if (typeof window !== 'undefined') {
        const params = new URLSearchParams(window.location.search);
        const sb = params.get('storyboard');
        const snap = params.get('snapshot');
        if (sb) {
          const ok = loadStoryboardFromBase64(sb);
          if (ok) {
            pendingStoryboardBatchRef.current = true;
            setStoryboardImportNonce((n) => n + 1);
            setCloudBanner({
              tone: 'success',
              title: 'Open-WebUI Storyboard Loaded',
              message: 'Storyboard imported into timeline — auto-queuing batch WebGPU keyframe render...',
            });
            window.history.replaceState(null, '', window.location.pathname);
          }
        } else if (snap) {
          setSnapshotIdParam(snap);
          window.history.replaceState(null, '', window.location.pathname);
        }
      }
      setIsHydrated(true);
      const summary = await getCacheStorageSummary();
      setCacheSummary(summary);
    })();
  }, [hydrateFromIndexedDb, loadStoryboardFromBase64]);

  useEffect(() => {
    if (!snapshotIdParam || !snapshotQuery.data) return;
    if (snapshotQuery.data.ok) {
      const imported = importProjectJson(snapshotQuery.data.snapshot.payloadJson);
      if (imported.ok) {
        setCloudBanner({
          tone: 'success',
          title: 'tRPC Project Snapshot Loaded',
          message: `Restored "${snapshotQuery.data.snapshot.projectTitle}" (${imported.shotsCount} shots).`,
        });
      }
    }
    setSnapshotIdParam(null);
  }, [snapshotIdParam, snapshotQuery.data, importProjectJson]);

  // Spawn dedicated WebGPU and Audio workers
  useEffect(() => {
    if (typeof window === 'undefined' || typeof Worker === 'undefined') return;

    const gpuWorker = new Worker(new URL('../workers/webgpu.worker.ts', import.meta.url));
    gpuWorker.onmessage = (ev: MessageEvent<WorkerPipelineEvent>) => {
      const data = ev.data;
      if (!data) return;

      if (data.type === 'STAGE_PROGRESS') {
        setTelemetry({
          renderProgressPct: data.percent,
          renderStatusText: data.message,
          vramUsedMb: data.vramUsedMb,
        });
      } else if (data.type === 'BATCH_PROGRESS') {
        setActiveResolution(data.activeResolution);
        setTelemetry({
          renderProgressPct: data.percent,
          renderStatusText: data.message,
          vramUsedMb: data.vramUsedMb,
        });
      } else if (data.type === 'BATCH_SHOT_UPDATE') {
        updateShot(data.shotId, {
          keyframeDataUrl: data.keyframeDataUrl,
          lastFrameDataUrl: data.lastFrameDataUrl,
          depthMapDataUrl: data.depthMapDataUrl,
          renderedFramesCount: data.frameCount,
          engineUsed: data.engineUsed,
          status: data.phase === 'complete' ? 'ready' : 'rendering',
        });
      } else if (data.type === 'RESOLUTION_DOWNSCALED') {
        setActiveResolution(data.nextResolution);
        if (!data.proactive) {
          setDownscaleRetryInfo({
            shotId: data.shotId,
            previousResolution: data.previousResolution,
            nextResolution: data.nextResolution,
            reason: data.reason,
          });
        }
        showDownscaleToast({
          shotId: data.shotId,
          previousResolution: data.previousResolution,
          nextResolution: data.nextResolution,
          reason: data.reason,
          proactive: data.proactive,
        });
      } else if (data.type === 'OOM_RECOVERY') {
        setActiveResolution(data.nextResolution);
        setDownscaleRetryInfo({
          shotId: data.shotId,
          previousResolution: data.previousResolution,
          nextResolution: data.nextResolution,
          reason: data.reason,
        });
        setTelemetry({
          oomNotice: `Auto-recovered from VRAM pressure: ${data.previousResolution} → ${data.nextResolution}`,
        });
        showDownscaleToast({
          shotId: data.shotId,
          previousResolution: data.previousResolution,
          nextResolution: data.nextResolution,
          reason: data.reason || 'Allocation warning — stepped down resolution ladder',
          proactive: false,
        });
      } else if (
        data.type === 'SHOT_COMPLETE' ||
        data.type === 'BATCH_COMPLETE' ||
        data.type === 'INPAINT_COMPLETE' ||
        data.type === 'VRAM_FLUSHED' ||
        data.type === 'ERROR'
      ) {
        if (data.type === 'BATCH_COMPLETE') {
          setActiveResolution(data.activeResolution);
        }
        const resolver = pendingRenderResolvers.current.get(data.requestId);
        if (resolver) {
          pendingRenderResolvers.current.delete(data.requestId);
          resolver.resolve(data);
        }
      }
    };
    webgpuWorkerRef.current = gpuWorker;

    const audWorker = new Worker(new URL('../workers/audio.worker.ts', import.meta.url));
    audWorker.onmessage = (ev: MessageEvent<AudioWorkerEvent>) => {
      const data = ev.data;
      if (!data) return;
      if (data.type === 'VOICE_PROGRESS') {
        setTelemetry({ renderStatusText: data.message });
      } else if (data.type === 'VOICE_COMPLETE' || data.type === 'VOICE_ERROR') {
        const resolver = pendingAudioResolvers.current.get(data.requestId);
        if (resolver) {
          pendingAudioResolvers.current.delete(data.requestId);
          resolver.resolve(data);
        }
      }
    };
    audioWorkerRef.current = audWorker;

    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      if (pointerRafRef.current) cancelAnimationFrame(pointerRafRef.current);
      gpuWorker.terminate();
      audWorker.terminate();
      webgpuWorkerRef.current = null;
      audioWorkerRef.current = null;
    };
  }, [setActiveResolution, setTelemetry, showDownscaleToast, updateShot]);

  // Initialize WebGL2 Parallax Cinema Renderer & clean ObjectURLs on unmount when autoMemoryCleanup is active
  useEffect(() => {
    if (!canvasRef.current) return;
    const renderer = new ParallaxCinemaRenderer(canvasRef.current);
    rendererRef.current = renderer;
    const trackedUrls = objectUrlsRef.current;
    return () => {
      renderer.dispose();
      rendererRef.current = null;
      if (useVidGenStore.getState().autoMemoryCleanup) {
        trackedUrls.forEach((u) => URL.revokeObjectURL(u));
        trackedUrls.clear();
      }
    };
  }, []);

  const drawFrame = useCallback(
    async (progress: number, pointer: { x: number; y: number }) => {
      const renderer = rendererRef.current;
      if (!renderer || !activeShot) return;

      await renderer.setSources(activeShot.keyframeDataUrl, activeShot.depthMapDataUrl);
      const env = activeShot.lipSyncEnvelope;
      const lip =
        env && env.length > 0
          ? env[Math.min(env.length - 1, Math.floor(progress * env.length))]
          : 0;

      renderer.render({
        progress,
        cameraCurve: activeShot.cameraCurve,
        focalLengthMm: activeShot.focalLengthMm,
        filmGrain,
        lutId: activeShot.lutId,
        upscaleSharpen: upscale1080p,
        showDepthOnly: showDepthView,
        lipSyncAmount: lip,
        pointerOffset: pointer,
      });
    },
    [activeShot, filmGrain, upscale1080p, showDepthView]
  );

  useEffect(() => {
    void drawFrame(playProgress, pointerOffset);
  }, [drawFrame, playProgress, pointerOffset, activeShot?.keyframeDataUrl, activeShot?.depthMapDataUrl]);

  // Playback animation loop throttled cleanly to 60fps (~16.6ms) for shared-VRAM laptops
  useEffect(() => {
    if (!isPlaying || !activeShot) {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      return;
    }
    let last = performance.now();
    let lastCommit = last;
    let curr = playProgress;
    const durMs = Math.max(1500, activeShot.durationSec * 1000);

    const tick = (now: number) => {
      const dt = now - last;
      last = now;
      curr = (curr + dt / durMs) % 1;
      if (now - lastCommit >= 16.5) {
        lastCommit = now;
        setPlayProgress(curr);
      }
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPlaying, activeShot?.id, activeShot?.durationSec]);

  const sendWorkerRequest = (req: WorkerPipelineRequest): Promise<WorkerPipelineEvent> => {
    const worker = webgpuWorkerRef.current;
    if (!worker) {
      return Promise.resolve({
        type: 'ERROR',
        requestId: req.requestId,
        error: 'WebGPU worker not ready',
      });
    }
    return new Promise((resolve) => {
      pendingRenderResolvers.current.set(req.requestId, { resolve });
      worker.postMessage(req);
    });
  };

  const parseResolutionDims = (resStr: string): { width: number; height: number } => {
    const [wRaw, hRaw] = resStr.split('x').map((n) => Number(n));
    if (Number.isFinite(wRaw) && Number.isFinite(hRaw) && wRaw >= 128 && hRaw >= 128) {
      return { width: wRaw, height: hRaw };
    }
    return hw.recommendedResolution;
  };

  const renderSingleShot = async (
    shot: StudioShot,
    prevLastFrame?: string,
    useCachedOnnx: boolean = false,
    resolutionOverride?: { width: number; height: number }
  ): Promise<string | undefined> => {
    updateShot(shot.id, { status: 'rendering', errorMessage: undefined });
    const linkedChar = characters.find((c) => c.id === shot.characterId);
    const requestId = `req-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
    const targetRes = resolutionOverride ?? hw.recommendedResolution;

    const res = await sendWorkerRequest({
      type: 'RENDER_SHOT',
      requestId,
      shotId: shot.id,
      prompt: shot.prompt,
      seed: linkedChar ? linkedChar.lockedSeed : shot.seed,
      width: targetRes.width,
      height: targetRes.height,
      steps: 4,
      frameCount: hw.tier === 'TIER_1_DISCRETE_GPU' ? 16 : 8,
      cameraCurve: shot.cameraCurve,
      lutId: shot.lutId,
      characterStylePrompt: linkedChar?.stylePrompt,
      referenceImageDataUrl: linkedChar?.referenceImages[0],
      previousShotLastFrameDataUrl: shot.extendFromPrevious ? prevLastFrame : undefined,
      useCachedOnnx,
      maxVramMb: hw.estimatedVramBudgetMb,
    });

    if (res.type === 'SHOT_COMPLETE') {
      updateShot(shot.id, {
        status: 'ready',
        keyframeDataUrl: res.keyframeDataUrl,
        lastFrameDataUrl: res.lastFrameDataUrl,
        depthMapDataUrl: res.depthMapDataUrl,
        renderedFramesCount: res.frameCount,
        engineUsed: res.engineUsed,
      });
      return res.lastFrameDataUrl;
    }

    if (res.type === 'ERROR') {
      updateShot(shot.id, { status: 'error', errorMessage: res.error });
    }
    return prevLastFrame;
  };

  const handleRetryAfterDownscale = async () => {
    if (isRenderingLocal) return;
    const retryTargetRes = downscaleRetryInfo?.nextResolution || activeResolution;
    const dims = parseResolutionDims(retryTargetRes);
    const targetShot =
      (downscaleRetryInfo?.shotId && shots.find((s) => s.id === downscaleRetryInfo.shotId)) ||
      activeShot;

    if (!targetShot) return;

    setTelemetry({
      isRenderingLocal: true,
      renderProgressPct: 8,
      renderStatusText: `Flushing VRAM & retrying "${targetShot.title}" at ${retryTargetRes}...`,
      oomNotice: null,
    });
    setResolutionToast(null);
    setDownscaleRetryInfo(null);

    try {
      await sendWorkerRequest({
        type: 'FLUSH_VRAM',
        requestId: `flush-${Date.now()}`,
      });
      const prevIdx = shots.findIndex((s) => s.id === targetShot.id) - 1;
      const sourcePrevFrame = prevIdx >= 0 ? shots[prevIdx]?.lastFrameDataUrl : undefined;
      await renderSingleShot(
        targetShot,
        sourcePrevFrame,
        cacheSummary.cachedModels.length > 0 || autoDownloadModels,
        dims
      );
      setActiveResolution(retryTargetRes);
      setTelemetry({
        isRenderingLocal: false,
        renderProgressPct: 100,
        renderStatusText: `Retried "${targetShot.title}" cleanly at ${retryTargetRes} · VRAM released`,
        vramUsedMb: 48,
      });
    } catch (err) {
      setTelemetry({
        isRenderingLocal: false,
        renderStatusText: err instanceof Error ? err.message : 'Retry failed',
      });
    }
  };

  const handleLocalRenderAll = async (onlyActive: boolean = false) => {
    if (isRenderingLocal) return;
    setDownscaleRetryInfo(null);
    setTelemetry({
      isRenderingLocal: true,
      renderProgressPct: 4,
      renderStatusText: onlyActive
        ? 'Rendering active shot in WebGPU pipeline...'
        : 'Starting Multi-Shot Batch Queue (Phase 1: Anchors)...',
      oomNotice: null,
    });

    try {
      const hasAnyCached = cacheSummary.cachedModels.length > 0;
      if (autoDownloadModels && !hasAnyCached) {
        const lightModel = VERIFIED_MODEL_REGISTRY.find((m) => m.id === 'depth-anything-v2-small');
        if (lightModel) {
          setTelemetry({ renderStatusText: 'Auto-caching Depth Anything V2 Small in OPFS...' });
          try {
            await downloadModelToOpfs(lightModel, (p) => {
              setDownloadProgress((prev) => ({ ...prev, [lightModel.id]: p }));
            });
            setCacheSummary(await getCacheStorageSummary());
          } catch {
            // Continue cleanly with procedural fallback
          }
        }
      }

      if (onlyActive && activeShot) {
        const prevIdx = shots.findIndex((s) => s.id === activeShot.id) - 1;
        const sourcePrevFrame = prevIdx >= 0 ? shots[prevIdx]?.lastFrameDataUrl : undefined;
        await renderSingleShot(
          activeShot,
          sourcePrevFrame,
          cacheSummary.cachedModels.length > 0 || autoDownloadModels
        );
        setTelemetry({
          isRenderingLocal: false,
          renderProgressPct: 100,
          renderStatusText: 'Active shot ready · VRAM released',
          vramUsedMb: 48,
        });
      } else {
        // Multi-shot batch queue: process anchor keyframes together across all shots before motion & depth passes
        shots.forEach((s) => updateShot(s.id, { status: 'rendering', errorMessage: undefined }));

        const batchShots = shots.map((s) => {
          const linkedChar = characters.find((c) => c.id === s.characterId);
          return {
            shotId: s.id,
            prompt: s.prompt,
            seed: linkedChar ? linkedChar.lockedSeed : s.seed,
            cameraCurve: s.cameraCurve,
            lutId: s.lutId,
            characterStylePrompt: linkedChar?.stylePrompt,
            referenceImageDataUrl: linkedChar?.referenceImages[0],
            extendFromPrevious: s.extendFromPrevious,
          };
        });

        const batchReqId = `batch-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
        const res = await sendWorkerRequest({
          type: 'BATCH_RENDER_TIMELINE',
          requestId: batchReqId,
          shots: batchShots,
          width: hw.recommendedResolution.width,
          height: hw.recommendedResolution.height,
          steps: 4,
          frameCount: hw.tier === 'TIER_1_DISCRETE_GPU' ? 16 : 8,
          useCachedOnnx: cacheSummary.cachedModels.length > 0 || autoDownloadModels,
          maxVramMb: hw.estimatedVramBudgetMb,
        });

        if (res.type === 'BATCH_COMPLETE') {
          setActiveResolution(res.activeResolution);
          setTelemetry({
            isRenderingLocal: false,
            renderProgressPct: 100,
            renderStatusText: `Batch complete: ${res.totalShots} shots rendered (${res.activeResolution}) · VRAM released`,
            vramUsedMb: 48,
          });
        } else if (res.type === 'ERROR') {
          shots.forEach((s) => updateShot(s.id, { status: 'error', errorMessage: res.error }));
          setTelemetry({
            isRenderingLocal: false,
            renderStatusText: `Batch pipeline error: ${res.error}`,
          });
          setCloudBanner({
            tone: 'error',
            title: 'Batch Render Interrupted',
            message: res.error,
          });
        }
      }
    } catch (err) {
      setTelemetry({
        isRenderingLocal: false,
        renderStatusText: err instanceof Error ? err.message : 'Local render interrupted',
      });
    }
  };

  // Auto-render starter keyframes on first boot OR immediately upon Open-WebUI storyboard deep-link import
  const autoBootRenderedRef = useRef(false);
  useEffect(() => {
    if (!isHydrated || !hw.probed || !webgpuWorkerRef.current || isRenderingLocal) return;
    if (pendingStoryboardBatchRef.current) {
      pendingStoryboardBatchRef.current = false;
      autoBootRenderedRef.current = true;
      void handleLocalRenderAll(false);
      return;
    }
    if (!autoBootRenderedRef.current && shots.every((s) => !s.keyframeDataUrl)) {
      autoBootRenderedRef.current = true;
      void handleLocalRenderAll(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isHydrated, hw.probed, storyboardImportNonce, shots.length, isRenderingLocal]);

  const handleApplyInpaintMask = async (maskDataUrl: string) => {
    if (!activeShot?.keyframeDataUrl || isInpainting) return;
    setIsInpainting(true);
    const requestId = `inpaint-${Date.now()}`;
    const res = await sendWorkerRequest({
      type: 'INPAINT_FRAME',
      requestId,
      shotId: activeShot.id,
      imageDataUrl: activeShot.keyframeDataUrl,
      maskDataUrl,
      prompt: activeShot.prompt,
      useCachedOnnx: cacheSummary.cachedModels.some((m) => m.modelId === 'lama-inpaint-onnx'),
    });
    setIsInpainting(false);

    if (res.type === 'INPAINT_COMPLETE') {
      updateShot(activeShot.id, { keyframeDataUrl: res.resultDataUrl });
      setIsMaskMode(false);
      setTelemetry({
        renderStatusText: `Object removed via ${res.engineUsed === 'webgpu-onnx' ? 'LaMa-ONNX' : 'harmonic patch recovery'}`,
      });
    } else if (res.type === 'ERROR') {
      setCloudBanner({ tone: 'error', title: 'Inpaint Error', message: res.error });
    }
  };

  const handleSynthesizeVoiceover = async (shot: StudioShot, playAfter: boolean = true) => {
    if (!audioWorkerRef.current || isSynthVoice) return;
    setIsSynthVoice(true);
    const requestId = `voice-${Date.now()}`;
    const res = await new Promise<AudioWorkerEvent>((resolve) => {
      pendingAudioResolvers.current.set(requestId, { resolve });
      audioWorkerRef.current?.postMessage({
        type: 'SYNTH_VOICE',
        requestId,
        shotId: shot.id,
        text: shot.voiceoverText || shot.title,
        voiceProfileId: shot.voiceProfileId,
        speed: shot.voiceSpeed,
        pitch: shot.voicePitch,
        emotion: shot.voiceEmotion,
        useCachedOnnx: cacheSummary.cachedModels.some(
          (m) => m.modelId === 'kokoro-82m-tts' || m.modelId === 'speecht5-tts-fallback'
        ),
        targetFps: 24,
      } satisfies AudioWorkerRequest);
    });
    setIsSynthVoice(false);

    if (res.type === 'VOICE_COMPLETE') {
      const sfxPcm = synthesizeProceduralSfxPcm(shot.sfxPreset, res.durationSec, res.sampleRate);
      const mixedPcm = mixPcmTracks(res.pcm, sfxPcm, 0.95, shot.sfxPreset === 'none' ? 0 : 0.35);
      audioPcmMapRef.current.set(shot.id, { pcm: mixedPcm, sampleRate: res.sampleRate });

      const wavBlob = encodePcmToWavBlob(mixedPcm, res.sampleRate);
      const dataUrl = await new Promise<string>((resolve) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.readAsDataURL(wavBlob);
      });

      updateShot(shot.id, {
        audioWavDataUrl: dataUrl,
        lipSyncEnvelope: res.lipSyncEnvelope,
      });

      if (playAfter) {
        playAudioPreviewBlob(wavBlob);
      }
      setTelemetry({
        renderStatusText: `Voiceover ready (${res.engineUsed}) · ${res.durationSec}s lip-sync curve extracted`,
      });
    } else if (res.type === 'VOICE_ERROR') {
      setCloudBanner({ tone: 'error', title: 'Voice Synthesis Error', message: res.error });
    }
  };

  const handlePreviewSfx = (preset: SfxPresetId) => {
    if (preset === 'none') return;
    const pcm = synthesizeProceduralSfxPcm(preset, 3.0, 24000);
    const wav = encodePcmToWavBlob(pcm, 24000);
    playAudioPreviewBlob(wav);
  };

  const handleCloudRender = async (mode: 'video_camera' | 'voice_audio' | 'lora_upscale') => {
    if (!activeShot || isRenderingCloud) return;
    setTelemetry({ isRenderingCloud: true, renderStatusText: 'Calling tRPC Cloud Master Router...' });

    try {
      const linkedChar = characters.find((c) => c.id === activeShot.characterId);
      const data = await cloudRenderMutation.mutateAsync({
        mode,
        shotId: activeShot.id,
        projectTitle,
        prompt: activeShot.prompt,
        cameraCurve: activeShot.cameraCurve,
        lutId: activeShot.lutId,
        durationSec: activeShot.durationSec,
        aspectRatio,
        voiceoverText: activeShot.voiceoverText,
        loraId: linkedChar?.cloudLoraId,
        civitaiModelId: linkedChar?.civitaiModelId,
        civitaiVersionId: linkedChar?.civitaiVersionId,
        loraTriggerWords: linkedChar?.loraTriggerWords,
        keyframeDataUrl: activeShot.keyframeDataUrl,
      });

      if (data.ok) {
        if (data.audioDataUrl) {
          updateShot(activeShot.id, { audioWavDataUrl: data.audioDataUrl });
        }
        if (data.keyframeDataUrl || data.enhancedPrompt) {
          updateShot(activeShot.id, {
            ...(data.keyframeDataUrl ? { keyframeDataUrl: data.keyframeDataUrl, status: 'ready' as const, engineUsed: 'cloud-master' as const } : {}),
            ...(data.enhancedPrompt && data.status === 'fallback_open_weight' ? { prompt: data.enhancedPrompt } : {}),
          });
        }
        if (data.status === 'fallback_local_voice' && activeShot.voiceoverText?.trim()) {
          void handleSynthesizeVoiceover(activeShot, true);
        }
        setCloudBanner({
          tone: 'success',
          title:
            data.status === 'fallback_open_weight'
              ? `Zero-Key Super-Studio Active (${data.provider || 'Open-Weight'})`
              : data.status === 'fallback_local_voice'
                ? 'Local Kokoro-82M / SpeechT5 Voice Active'
                : `Cloud Master Active (${data.provider || mode})`,
          message: data.jobId ? `${data.message} Job ID: ${data.jobId}` : data.message,
        });
      } else {
        setCloudBanner({
          tone: 'info',
          title: data.status === 'needs_config' ? 'Cloud Key Not Configured — Free Local Ready' : 'Cloud Master Unavailable',
          message: data.message,
          requiredKeys: data.requiredKeys,
        });
      }
    } catch (err) {
      setCloudBanner({
        tone: 'error',
        title: 'Cloud Router Error',
        message: err instanceof Error ? err.message : 'Unable to reach tRPC cloudRender router.',
      });
    } finally {
      setTelemetry({ isRenderingCloud: false, renderStatusText: 'Ready' });
    }
  };

  const handlePlanStoryboardTrpc = async () => {
    const idea = storyboardIdea.trim();
    if (!idea || planStoryboardMutation.isPending) return;
    try {
      const res = await planStoryboardMutation.mutateAsync({
        prompt: idea,
        shotCount: 3,
      });
      const ok = loadStoryboardFromBase64(res.base64Payload);
      if (ok) {
        setStoryboardIdea('');
        pendingStoryboardBatchRef.current = true;
        setStoryboardImportNonce((n) => n + 1);
        setCloudBanner({
          tone: 'success',
          title: 'tRPC Storyboard Planned',
          message: `Generated ${res.storyboard.shots.length} shots for "${res.storyboard.title}" — batch WebGPU render queued.`,
        });
      }
    } catch (err) {
      setCloudBanner({
        tone: 'error',
        title: 'Storyboard Planner Error',
        message: err instanceof Error ? err.message : 'Unable to generate storyboard.',
      });
    }
  };

  const handleDownloadProjectJson = useCallback(() => {
    const json = exportProjectJson();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${projectTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'vidgen-project'}.vidgen.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setTelemetry({ renderStatusText: 'Exported .vidgen.json project bundle' });
  }, [exportProjectJson, projectTitle, setTelemetry]);

  const handleImportProjectFile = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const raw = String(reader.result || '');
      const res = importProjectJson(raw);
      if (res.ok) {
        setCloudBanner({
          tone: 'success',
          title: 'Project Imported',
          message: `Loaded ${res.shotsCount} shots from ${file.name}.`,
        });
      } else {
        setCloudBanner({
          tone: 'error',
          title: 'Import Failed',
          message: res.error,
        });
      }
    };
    reader.readAsText(file);
  };

  const handleShareTrpcSnapshot = async () => {
    if (saveSnapshotMutation.isPending) return;
    try {
      const payloadJson = exportProjectJson();
      const res = await saveSnapshotMutation.mutateAsync({
        projectTitle,
        aspectRatio,
        shotCount: shots.length,
        payloadJson,
      });
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(res.shareUrl).catch(() => undefined);
      }
      setCloudBanner({
        tone: 'success',
        title: 'tRPC Snapshot Saved',
        message: `Share link copied: ${res.shareUrl}`,
      });
    } catch (err) {
      setCloudBanner({
        tone: 'error',
        title: 'Snapshot Save Error',
        message: err instanceof Error ? err.message : 'Could not save snapshot.',
      });
    }
  };

  const handleRunMcpQuickSearch = async (toolName: string) => {
    if (executeMcpMutation.isPending) return;
    try {
      const args =
        toolName === 'osint_huggingface_search'
          ? { category: 'video', query: mcpQueryText || 'wan' }
          : toolName === 'osint_wikimedia_summary'
            ? { query: mcpQueryText || 'Cinematography' }
            : {};
      const res = await executeMcpMutation.mutateAsync({ name: toolName, args });
      if (res.ok) {
        setMcpOutputText(JSON.stringify(res.data, null, 2).slice(0, 600));
      } else {
        setMcpOutputText(res.error);
      }
    } catch (err) {
      setMcpOutputText(err instanceof Error ? err.message : 'MCP execution failed.');
    }
  };

  const handleFlushAllMemory = async () => {
    const freedTextures = rendererRef.current?.clearTextureCache() ?? 0;
    const freedAudio = audioPcmMapRef.current.size;
    audioPcmMapRef.current.clear();

    let freedUrls = 0;
    objectUrlsRef.current.forEach((url) => {
      URL.revokeObjectURL(url);
      freedUrls += 1;
    });
    objectUrlsRef.current.clear();

    if (lastExport?.url && !objectUrlsRef.current.has(lastExport.url)) {
      URL.revokeObjectURL(lastExport.url);
    }
    if (lastExport) {
      setLastExport(null);
    }

    await sendWorkerRequest({
      type: 'FLUSH_VRAM',
      requestId: `flush-manual-${Date.now()}`,
    });

    setTelemetry({
      vramUsedMb: 48,
      renderStatusText: `Flushed VRAM & memory (${freedTextures} GPU textures, ${freedAudio} PCM tracks, ${freedUrls} Blob URLs)`,
    });
  };

  const audioReadiness = useMemo(() => {
    let tracksWithAudio = 0;
    let peakAmplitude = 0;
    for (const s of shots) {
      const cached = audioPcmMapRef.current.get(s.id);
      if (cached && cached.pcm.length > 0) {
        tracksWithAudio += 1;
        for (let i = 0; i < cached.pcm.length; i += 64) {
          const abs = Math.abs(cached.pcm[i] || 0);
          if (abs > peakAmplitude) peakAmplitude = abs;
        }
      } else if (s.sfxPreset !== 'none') {
        tracksWithAudio += 1;
        if (0.42 > peakAmplitude) peakAmplitude = 0.42;
      }
    }
    const hasClipping = peakAmplitude > 0.99;
    const summary =
      tracksWithAudio === 0
        ? 'Silent video master (no VO/SFX synthesized yet)'
        : hasClipping
          ? `${tracksWithAudio}/${shots.length} audio tracks ready · normalized (peak ${(peakAmplitude * 100).toFixed(0)}%)`
          : `${tracksWithAudio}/${shots.length} audio tracks verified (peak ${(peakAmplitude * 100).toFixed(0)}%)`;
    return {
      tracksWithAudio,
      totalShots: shots.length,
      peakAmplitude,
      hasClipping,
      summary,
    };
  }, [shots]);

  // Global NLE Keyboard Shortcuts (ignoring editable fields)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || (e.target as HTMLElement | null)?.isContentEditable) {
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void persistToIndexedDb();
        handleDownloadProjectJson();
        return;
      }

      if (e.key === '?' || (e.shiftKey && e.key === '/')) {
        e.preventDefault();
        setIsShortcutsOpen((v) => !v);
        return;
      }

      if (e.key === ' ' || e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsPlaying((prev) => (e.key.toLowerCase() === 'k' ? false : !prev));
        return;
      }

      if (e.key === 'ArrowLeft' || e.key.toLowerCase() === 'j') {
        e.preventDefault();
        const idx = shots.findIndex((s) => s.id === activeShot?.id);
        if (idx > 0) setActiveShotId(shots[idx - 1].id);
        return;
      }

      if (e.key === 'ArrowRight' || e.key.toLowerCase() === 'l') {
        e.preventDefault();
        const idx = shots.findIndex((s) => s.id === activeShot?.id);
        if (idx >= 0 && idx < shots.length - 1) setActiveShotId(shots[idx + 1].id);
        return;
      }

      if (e.key.toLowerCase() === 'd') {
        setShowDepthView(!showDepthView);
        return;
      }

      if (e.key.toLowerCase() === 'c') {
        setCompareMode(!compareMode);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    shots,
    activeShot?.id,
    setActiveShotId,
    persistToIndexedDb,
    handleDownloadProjectJson,
    showDepthView,
    setShowDepthView,
    compareMode,
    setCompareMode,
  ]);

  const handleSaveExportToGallery = async (exportResult: ExportMp4Result | null) => {
    if (!exportResult) return;
    const readyShot = shots.find((s) => s.keyframeDataUrl) || activeShot;
    const itemId = Date.now();
    await persistGalleryItem({
      id: itemId,
      prompt: `${projectTitle} — ${readyShot?.prompt || 'Studio VidGen PRO Master'}`,
      negativePrompt: '',
      tags: ['vidgen-pro', exportResult.format, readyShot?.lutId || 'cinema'],
      likes: '1',
      numericLikes: 1,
      hue: itemId % 6,
      mediaType: 'video',
      checkpoint: exportResult.encoderUsed,
      aspectRatio,
      createdAt: 'Just now',
      resolution: `${exportResult.width}x${exportResult.height}`,
      duration: `${exportResult.durationSec}s`,
      seed: readyShot?.seed || 42108,
      imageUrl: readyShot?.keyframeDataUrl,
      videoUrl: exportResult.url,
    });
    setSavedToGalleryId(itemId);
    setCloudBanner({
      tone: 'success',
      title: 'Saved to Local Gallery',
      message: `${exportResult.format.toUpperCase()} (${exportResult.width}x${exportResult.height}) saved into IndexedDB Gallery.`,
    });
  };

  const handleExportMp4 = async () => {
    if (isExporting) return;
    const readyShots = shots.filter((s) => Boolean(s.keyframeDataUrl));
    if (readyShots.length === 0) {
      setCloudBanner({
        tone: 'info',
        title: 'Render Shots First',
        message: 'Click Local WebGPU Render to generate keyframes and depth maps before exporting.',
      });
      return;
    }

    setIsExporting(true);
    setExportProgress(2);
    setSavedToGalleryId(null);
    const isDownscaledInference = activeResolution === '320x180' || activeResolution === '256x144';
    const force1080p = upscale1080p || isDownscaledInference;
    setExportMessage(
      force1080p
        ? `Upscaling to 1080p via WebGL2 Lanczos sharpening & encoding ${exportFormat.toUpperCase()}...`
        : `Initializing ${exportFormat.toUpperCase()} cinema encoder...`
    );
    try {
      const targetW = aspectRatio === '16:9' ? (force1080p ? 1920 : 1280) : force1080p ? 1080 : 720;
      const targetH = aspectRatio === '16:9' ? (force1080p ? 1080 : 720) : force1080p ? 1920 : 1280;

      const result = await exportTimelineToMp4(
        readyShots.map((s) => {
          const cachedAudio = audioPcmMapRef.current.get(s.id);
          const sfxFallback =
            !cachedAudio && s.sfxPreset !== 'none'
              ? synthesizeProceduralSfxPcm(s.sfxPreset, s.durationSec, 24000)
              : undefined;
          return {
            keyframeDataUrl: s.keyframeDataUrl!,
            depthMapDataUrl: s.depthMapDataUrl,
            durationSec: s.durationSec,
            cameraCurve: s.cameraCurve,
            focalLengthMm: s.focalLengthMm,
            lutId: s.lutId,
            filmGrain,
            upscaleSharpen: force1080p,
            lipSyncEnvelope: s.lipSyncEnvelope,
            audioPcm: cachedAudio?.pcm ?? sfxFallback,
            audioSampleRate: cachedAudio?.sampleRate ?? 24000,
          };
        }),
        {
          width: targetW,
          height: targetH,
          fps: 24,
          preferredFormat: exportFormat,
          onProgress: (pct, msg) => {
            setExportProgress(pct);
            setExportMessage(msg);
          },
        }
      );

      if (autoMemoryCleanup && lastExport?.url) {
        URL.revokeObjectURL(lastExport.url);
        objectUrlsRef.current.delete(lastExport.url);
      }
      objectUrlsRef.current.add(result.url);
      setLastExport(result);
      // Trigger automatic browser download
      const a = document.createElement('a');
      a.href = result.url;
      a.download = `${projectTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.${result.format}`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    } catch (err) {
      setCloudBanner({
        tone: 'error',
        title: 'Export Failed',
        message: err instanceof Error ? err.message : 'Unable to encode timeline.',
      });
    } finally {
      setIsExporting(false);
    }
  };

  const handleDownloadModel = async (modelId: string) => {
    try {
      await downloadModelToOpfs(modelId, (p) => {
        setDownloadProgress((prev) => ({ ...prev, [modelId]: p }));
      });
      setCacheSummary(await getCacheStorageSummary());
    } catch (err) {
      setDownloadProgress((prev) => ({
        ...prev,
        [modelId]: {
          modelId,
          percent: 0,
          bytesLoaded: 0,
          bytesTotal: 0,
          speedMbps: 0,
          phase: 'error',
          message: err instanceof Error ? err.message : 'Download blocked — procedural fallback active',
        },
      }));
    }
  };

  const handleClearCache = async () => {
    await clearAllModelCache();
    setDownloadProgress({});
    setCacheSummary(await getCacheStorageSummary());
  };

  const handleAddCharacter = () => {
    if (!newCharName.trim()) return;
    const parsedRef = parseCivitaiRefInput(newCharCivitaiInput);
    const manualVersion = newCharCivitaiVersion.trim().replace(/[^a-zA-Z0-9._-]/g, '').slice(0, 32);
    addCharacter({
      name: newCharName.trim(),
      role: newCharRole.trim() || 'Supporting Cast',
      lockedSeed: Math.floor(10000 + Math.random() * 89999),
      stylePrompt:
        newCharStyle.trim() || 'natural cinematic portrait, balanced rim light, Leica 50mm',
      voiceProfileId: 'af_heart',
      cloudLoraId: newCharLora.trim(),
      civitaiModelId: parsedRef.modelId,
      civitaiVersionId: manualVersion || parsedRef.versionId,
      loraTriggerWords: newCharTriggerWords.trim().slice(0, 200),
      referenceImages: [],
    });
    setNewCharName('');
    setNewCharRole('');
    setNewCharStyle('');
    setNewCharLora('');
    setNewCharCivitaiInput('');
    setNewCharCivitaiVersion('');
    setNewCharTriggerWords('');
  };

  const handleUploadCharRef = (charId: string, file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const char = characters.find((c) => c.id === charId);
      if (!char || typeof reader.result !== 'string') return;
      updateCharacter(charId, {
        referenceImages: [...char.referenceImages.slice(-3), reader.result],
      });
    };
    reader.readAsDataURL(file);
  };

  const vramPct = Math.min(100, Math.round((vramUsedMb / Math.max(128, hw.estimatedVramBudgetMb)) * 100));
  const canvasDims = aspectRatio === '16:9' ? { w: 768, h: 432 } : { w: 432, h: 768 };

  return (
    <div className="min-h-screen lg:h-screen bg-[#0a0a0f] text-[#f2f2f7] flex flex-col overflow-x-hidden lg:overflow-hidden selection:bg-[#e23be2] selection:text-white">
      {/* Top Execution Bar */}
      <header className="h-14 shrink-0 px-2.5 sm:px-4 bg-[#0f0f17] border-b border-[#222232] flex items-center justify-between gap-2 sm:gap-4 min-w-0">
        <div className="flex items-center gap-3 sm:gap-5 min-w-0">
          <span className="text-sm sm:text-base font-extrabold tracking-tight text-white whitespace-nowrap shrink-0">
            Studio <span className="gradient-text">VidGen PRO</span>
          </span>
          {onOpenLegacyView && (
            <nav className="hidden md:flex items-center gap-4 text-xs font-medium text-[#9a9ab0]">
              <button
                type="button"
                onClick={() => onOpenLegacyView('director')}
                className="hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                AI Director
              </button>
              <button
                type="button"
                onClick={() => onOpenLegacyView('gallery')}
                className="hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Gallery
              </button>
              <button
                type="button"
                onClick={() => onOpenLegacyView('mcp')}
                className="hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                MCP Registry
              </button>
            </nav>
          )}
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
          {/* Live WebGPU VRAM Telemetry */}
          <div
            className="hidden xl:flex items-center gap-2.5 px-3 py-1.5 rounded-lg bg-[#151521] border border-[#262638] text-[11px] tabular-nums"
            title={`${hw.adapterName} · ${getTierLabel(hw.tier)}`}
          >
            <span className="text-[#9a9ab0] whitespace-nowrap">
              VRAM {vramUsedMb}/{hw.estimatedVramBudgetMb} MB
            </span>
            <div className="w-16 h-1.5 bg-[#232334] rounded-full overflow-hidden">
              <div
                className={`h-full transition-all duration-200 ${
                  vramPct > 80 ? 'bg-amber-400' : 'bg-[#7b5cff]'
                }`}
                style={{ width: `${vramPct}%` }}
              />
            </div>
            <span className="text-[#7b5cff] font-medium whitespace-nowrap">
              {hw.webgpuSupported ? 'WebGPU' : 'Safe Mode'}
            </span>
          </div>

          {/* Live Dynamic Resolution Badge */}
          <div
            className="hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#151521] border border-[#262638] text-[11px] font-mono text-[#a5a5c5]"
            title="Current WebGPU inference resolution (dynamically scaled under memory pressure)"
          >
            <span className="text-[#6d6d88] uppercase text-[10px] tracking-wide font-sans font-semibold">Res</span>
            <span className="text-[#f0f0ff] font-semibold">{activeResolution}</span>
          </div>

          <PWAInstallButton className="hidden sm:flex" />

          <button
            type="button"
            onClick={() => setIsShortcutsOpen(true)}
            className="hidden sm:flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#151521] hover:bg-[#1f1f30] border border-[#262638] text-[11px] font-medium text-[#b4b4c8] hover:text-white cursor-pointer transition-colors"
            title="Keyboard Shortcuts (?)"
          >
            <Keyboard className="w-3.5 h-3.5 text-[#7b5cff]" />
            <span className="hidden xl:inline">Shortcuts</span>
          </button>

          <button
            type="button"
            onClick={() => setIsOpenWebUiOpen(true)}
            className="flex items-center gap-1.5 px-2 sm:px-3 py-1.5 rounded-lg bg-[#171724] hover:bg-[#222236] border border-[#28283c] text-xs font-medium text-[#e4e4ef] whitespace-nowrap shrink-0 cursor-pointer transition-colors"
            aria-label="Connect Open-WebUI"
          >
            <Plug className="w-3.5 h-3.5 text-[#7b5cff]" />
            <span className="hidden sm:inline">Connect Open-WebUI</span>
          </button>

          <button
            type="button"
            disabled={isRenderingCloud}
            onClick={() => void handleCloudRender('video_camera')}
            className="flex items-center gap-1.5 px-2 sm:px-3 py-1.5 rounded-lg bg-[#1a1a2a] hover:bg-[#25253a] border border-[#303049] text-xs font-medium text-white whitespace-nowrap shrink-0 cursor-pointer transition-colors disabled:opacity-60"
            aria-label="Cloud Master Render"
          >
            <Cloud className="w-3.5 h-3.5 text-[#a855f7]" />
            <span className="hidden md:inline">Cloud Master Render</span>
          </button>

          <button
            type="button"
            disabled={isRenderingLocal}
            onClick={() => void handleLocalRenderAll(false)}
            className="flex items-center gap-1.5 px-2.5 sm:px-3.5 py-1.5 rounded-lg bg-[#e23be2] hover:bg-[#cf30cf] text-xs font-semibold text-white whitespace-nowrap shrink-0 cursor-pointer transition-colors disabled:opacity-60"
          >
            <Zap className="w-3.5 h-3.5" />
            <span className="sm:hidden">{isRenderingLocal ? `${renderProgressPct}%` : 'Render'}</span>
            <span className="hidden sm:inline">{isRenderingLocal ? `Rendering ${renderProgressPct}%` : 'Local WebGPU Render'}</span>
          </button>
        </div>
      </header>

      {/* Mobile Legacy Navigation Strip */}
      {onOpenLegacyView && (
        <nav className="md:hidden shrink-0 px-2.5 py-1.5 bg-[#0c0c14] border-b border-[#222232] flex items-center gap-2 overflow-x-auto text-[11px] font-medium text-[#9a9ab0]">
          <button
            type="button"
            onClick={() => onOpenLegacyView('director')}
            className="px-2.5 py-1 rounded bg-[#151521] hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
          >
            AI Director
          </button>
          <button
            type="button"
            onClick={() => onOpenLegacyView('gallery')}
            className="px-2.5 py-1 rounded bg-[#151521] hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
          >
            Gallery
          </button>
          <button
            type="button"
            onClick={() => onOpenLegacyView('mcp')}
            className="px-2.5 py-1 rounded bg-[#151521] hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
          >
            MCP Registry
          </button>
          <PWAInstallButton className="sm:hidden shrink-0" />
          <span className="ml-auto font-mono text-[10px] text-[#7c7c9a] whitespace-nowrap shrink-0">
            Res {activeResolution}
          </span>
        </nav>
      )}

      {/* Non-blocking Dynamic Downscale Notification Toast */}
      {resolutionToast && (
        <div
          role="alert"
          className="fixed top-16 right-4 z-50 max-w-sm rounded-lg bg-[#161626]/95 backdrop-blur-md border border-amber-500/40 shadow-2xl p-3.5 text-xs flex items-start gap-3 transition-all duration-300"
        >
          <div className="p-1 rounded bg-amber-500/20 text-amber-300 shrink-0 mt-0.5">
            <AlertCircle className="w-4 h-4" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <p className="font-semibold text-white tracking-tight">
                {resolutionToast.proactive ? 'Proactive VRAM Downscale' : 'Dynamic Resolution Step-Down'}
              </p>
              <button
                type="button"
                onClick={() => setResolutionToast(null)}
                className="text-[#8d8da6] hover:text-white p-0.5 rounded cursor-pointer transition-colors"
                aria-label="Dismiss alert"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <p className="text-[#c8c8de] mt-1 leading-relaxed">
              Resolution adjusted from{' '}
              <span className="font-mono text-amber-300 font-semibold">{resolutionToast.previousResolution}</span> to{' '}
              <span className="font-mono text-emerald-400 font-semibold">{resolutionToast.nextResolution}</span> to maintain smooth rendering.
            </p>
            <p className="text-[10px] text-[#85859e] mt-1 truncate">
              {resolutionToast.reason}
            </p>
            {!resolutionToast.proactive && (
              <div className="mt-2.5 flex items-center gap-2">
                <button
                  type="button"
                  disabled={isRenderingLocal}
                  onClick={() => void handleRetryAfterDownscale()}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 text-amber-200 font-medium text-[11px] cursor-pointer transition-colors disabled:opacity-50"
                >
                  <RefreshCw className="w-3 h-3" />
                  <span>Retry at {resolutionToast.nextResolution}</span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Optional Non-blocking Cloud / OOM / Deep-Link Banner */}
      {(cloudBanner || oomNotice) && (
        <div className="shrink-0 px-4 py-2 bg-[#141422] border-b border-[#252538] flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 min-w-0">
            {cloudBanner?.tone === 'error' ? (
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-[#e23be2] shrink-0" />
            )}
            <span className="font-semibold text-white whitespace-nowrap">
              {oomNotice ? 'VRAM Auto-Recovery' : cloudBanner?.title}:
            </span>
            <span className="text-[#b8b8cf] truncate">
              {oomNotice || cloudBanner?.message}
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {downscaleRetryInfo && (
              <button
                type="button"
                disabled={isRenderingLocal}
                onClick={() => void handleRetryAfterDownscale()}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#232338] hover:bg-[#2f2f4b] border border-amber-400/40 text-amber-200 font-medium text-[11px] cursor-pointer transition-colors disabled:opacity-50"
              >
                <RefreshCw className="w-3 h-3" />
                <span>Retry Shot at {downscaleRetryInfo.nextResolution}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setCloudBanner(null);
                if (oomNotice) setTelemetry({ oomNotice: null });
              }}
              className="p-1 rounded hover:bg-[#232336] text-[#9a9ab0] hover:text-white cursor-pointer"
              aria-label="Dismiss notice"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Middle Studio Grid: Left Dock + Center WebGL2 Viewport */}
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
        {/* Left Dock */}
        <aside className="w-full lg:w-[340px] shrink-0 bg-[#0e0e16] border-b lg:border-b-0 lg:border-r border-[#222232] flex flex-col min-h-0">
          {/* Dock Segmented Tabs */}
          <div className="grid grid-cols-4 border-b border-[#222232] bg-[#11111a] shrink-0">
            {(
              [
                { id: 'cast', label: 'Cast', icon: Users },
                { id: 'audio', label: 'Audio', icon: Mic },
                { id: 'optics', label: 'Optics', icon: SlidersHorizontal },
                { id: 'cache', label: 'Cache', icon: HardDrive },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const active = dockTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => handleSelectDockTab(tab.id)}
                  className={`relative flex items-center justify-center gap-1.5 py-2.5 text-xs font-medium transition-colors cursor-pointer ${
                    active
                      ? 'text-white bg-[#161624]'
                      : 'text-[#8d8da6] hover:text-white'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{tab.label}</span>
                  {active && (
                    <motion.span
                      layoutId="studioDockActiveTab"
                      transition={TAB_INDICATOR_SPRING}
                      className="absolute inset-x-0 bottom-0 h-0.5 bg-[#e23be2]"
                    />
                  )}
                </button>
              );
            })}
          </div>

          {/* Dock Scrollable Body */}
          <div className="flex-1 overflow-y-auto overflow-x-hidden p-4">
            <AnimatedTabPanel tabKey={dockTab} direction={dockDirection} distancePx={16} className="space-y-4">
            {/* CAST & CHARACTER LIBRARY */}
            {dockTab === 'cast' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold text-white">Cast & Character Lock</h3>
                  <span className="text-[11px] text-[#8d8da6] tabular-nums">{characters.length} saved</span>
                </div>

                <div className="space-y-2.5">
                  {characters.map((char) => {
                    const isAssigned = activeShot?.characterId === char.id;
                    return (
                      <div
                        key={char.id}
                        className={`p-3 rounded-lg bg-[#151521] border transition-colors space-y-2 ${
                          isAssigned ? 'border-[#e23be2]/60' : 'border-[#252536]'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-white truncate">{char.name}</div>
                            <div className="text-[11px] text-[#8d8da6] truncate">
                              {char.role} · Seed {char.lockedSeed}
                            </div>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() =>
                                activeShot &&
                                updateShot(activeShot.id, {
                                  characterId: isAssigned ? undefined : char.id,
                                  seed: isAssigned ? activeShot.seed : char.lockedSeed,
                                  voiceProfileId: char.voiceProfileId,
                                })
                              }
                              className={`px-2 py-1 rounded text-[11px] font-medium cursor-pointer ${
                                isAssigned
                                  ? 'bg-[#e23be2] text-white'
                                  : 'bg-[#222234] text-[#d0d0e4] hover:text-white'
                              }`}
                            >
                              {isAssigned ? 'Locked' : 'Use'}
                            </button>
                            <button
                              type="button"
                              onClick={() => deleteCharacter(char.id)}
                              className="p-1 rounded text-[#8d8da6] hover:text-rose-400 cursor-pointer"
                              aria-label="Delete character"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        <p className="text-[11px] text-[#a4a4bc] leading-snug">{char.stylePrompt}</p>

                        <div className="flex items-center justify-between gap-2 pt-1">
                          <label className="flex items-center gap-1 text-[11px] text-[#7b5cff] hover:text-white cursor-pointer">
                            <Upload className="w-3 h-3" />
                            <span>Ref image ({char.referenceImages.length})</span>
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={(e) => handleUploadCharRef(char.id, e.target.files?.[0])}
                            />
                          </label>
                          {char.cloudLoraId && (
                            <span className="text-[10px] font-mono text-[#9a9ab0] truncate max-w-[140px]">
                              LoRA: {char.cloudLoraId}
                            </span>
                          )}
                        </div>

                        {(char.civitaiModelId || char.loraTriggerWords) && (
                          <div className="pt-1 border-t border-[#222234] space-y-0.5 text-[10px] text-[#9a9ab0]">
                            {char.civitaiModelId && (
                              <div className="font-mono truncate">
                                CivitAI ID: {char.civitaiModelId}
                                {char.civitaiVersionId ? ` · v${char.civitaiVersionId}` : ''}
                              </div>
                            )}
                            {char.loraTriggerWords && (
                              <div className="truncate">
                                Triggers: {char.loraTriggerWords}
                              </div>
                            )}
                          </div>
                        )}

                        {char.referenceImages.length > 0 && (
                          <div className="flex items-center gap-1.5 pt-1">
                            {char.referenceImages.map((src, idx) => (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                key={idx}
                                src={src}
                                alt={`${char.name} ref ${idx + 1}`}
                                className="w-10 h-10 object-cover rounded border border-[#2d2d44]"
                              />
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                <div className="pt-3 border-t border-[#222232] space-y-2">
                  <div className="text-xs font-semibold text-white">Add Character</div>
                  <input
                    value={newCharName}
                    onChange={(e) => setNewCharName(e.target.value)}
                    placeholder="Character name"
                    className="w-full px-2.5 py-1.5 rounded-lg bg-[#151521] border border-[#262638] text-xs text-white placeholder-[#6f6f8a] focus:outline-none focus:border-[#e23be2]"
                  />
                  <input
                    value={newCharRole}
                    onChange={(e) => setNewCharRole(e.target.value)}
                    placeholder="Role (e.g. Detective, Host)"
                    className="w-full px-2.5 py-1.5 rounded-lg bg-[#151521] border border-[#262638] text-xs text-white placeholder-[#6f6f8a] focus:outline-none focus:border-[#e23be2]"
                  />
                  <textarea
                    rows={2}
                    value={newCharStyle}
                    onChange={(e) => setNewCharStyle(e.target.value)}
                    placeholder="Style prompt lock (wardrobe, lighting, lens)"
                    className="w-full px-2.5 py-1.5 rounded-lg bg-[#151521] border border-[#262638] text-xs text-white placeholder-[#6f6f8a] focus:outline-none focus:border-[#e23be2] resize-none"
                  />
                  <input
                    value={newCharLora}
                    onChange={(e) => setNewCharLora(e.target.value)}
                    placeholder="Optional Cloud LoRA ID"
                    className="w-full px-2.5 py-1.5 rounded-lg bg-[#151521] border border-[#262638] text-xs font-mono text-white placeholder-[#6f6f8a] focus:outline-none focus:border-[#7b5cff]"
                  />
                  <div className="grid grid-cols-3 gap-1.5">
                    <input
                      value={newCharCivitaiInput}
                      onChange={(e) => {
                        const val = e.target.value;
                        setNewCharCivitaiInput(val);
                        const parsed = parseCivitaiRefInput(val);
                        if (parsed.versionId && !newCharCivitaiVersion) {
                          setNewCharCivitaiVersion(parsed.versionId);
                        }
                      }}
                      placeholder="CivitAI ID or URL"
                      className="col-span-2 px-2.5 py-1.5 rounded-lg bg-[#151521] border border-[#262638] text-xs font-mono text-white placeholder-[#6f6f8a] focus:outline-none focus:border-[#7b5cff]"
                    />
                    <input
                      value={newCharCivitaiVersion}
                      onChange={(e) => setNewCharCivitaiVersion(e.target.value)}
                      placeholder="Version ID"
                      className="px-2 py-1.5 rounded-lg bg-[#151521] border border-[#262638] text-xs font-mono text-white placeholder-[#6f6f8a] focus:outline-none focus:border-[#7b5cff]"
                    />
                  </div>
                  <input
                    value={newCharTriggerWords}
                    onChange={(e) => setNewCharTriggerWords(e.target.value)}
                    placeholder="Trigger words (for ComfyUI / Fal / Replicate)"
                    className="w-full px-2.5 py-1.5 rounded-lg bg-[#151521] border border-[#262638] text-xs text-white placeholder-[#6f6f8a] focus:outline-none focus:border-[#7b5cff]"
                  />
                  <p className="text-[10px] text-[#7c7c96] leading-snug">
                    Saved locally in IndexedDB and forwarded only to optional ComfyUI, Fal, or Replicate adapters.
                  </p>
                  <button
                    type="button"
                    onClick={handleAddCharacter}
                    className="w-full flex items-center justify-center gap-1.5 py-2 rounded-lg bg-[#1f1f30] hover:bg-[#2a2a42] border border-[#2f2f48] text-xs font-semibold text-white cursor-pointer transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Save to Cast Library</span>
                  </button>
                </div>
              </div>
            )}

            {/* AUDIO, KOKORO TTS, SFX & LIP-SYNC */}
            {dockTab === 'audio' && activeShot && (
              <div className="space-y-4">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-semibold text-white">Voiceover Script</label>
                    <span className="text-[11px] text-[#8d8da6]">Kokoro-82M / SpeechT5</span>
                  </div>
                  <textarea
                    rows={3}
                    value={activeShot.voiceoverText}
                    onChange={(e) => updateShot(activeShot.id, { voiceoverText: e.target.value })}
                    placeholder="Enter narration or dialogue for lip-sync..."
                    className="w-full px-2.5 py-2 rounded-lg bg-[#151521] border border-[#262638] text-xs text-white placeholder-[#6f6f8a] focus:outline-none focus:border-[#e23be2] resize-none"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <label className="text-[11px] text-[#9a9ab0]">Voice Profile</label>
                    <select
                      value={activeShot.voiceProfileId}
                      onChange={(e) =>
                        updateShot(activeShot.id, {
                          voiceProfileId: e.target.value as VoiceProfileId,
                        })
                      }
                      className="w-full px-2 py-1.5 rounded-lg bg-[#151521] border border-[#262638] text-xs text-white focus:outline-none focus:border-[#e23be2]"
                    >
                      {LOCAL_VOICE_PROFILES.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label className="text-[11px] text-[#9a9ab0]">Emotion</label>
                    <select
                      value={activeShot.voiceEmotion}
                      onChange={(e) =>
                        updateShot(activeShot.id, {
                          voiceEmotion: e.target.value as VoiceEmotion,
                        })
                      }
                      className="w-full px-2 py-1.5 rounded-lg bg-[#151521] border border-[#262638] text-xs text-white focus:outline-none focus:border-[#e23be2]"
                    >
                      <option value="neutral">Neutral</option>
                      <option value="whisper">Whisper</option>
                      <option value="dramatic">Dramatic</option>
                      <option value="excited">Excited</option>
                    </select>
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="flex items-center justify-between text-[11px] text-[#9a9ab0] tabular-nums">
                    <span>Speed</span>
                    <span className="text-white">{activeShot.voiceSpeed.toFixed(2)}x</span>
                  </label>
                  <input
                    type="range"
                    min={0.65}
                    max={1.4}
                    step={0.05}
                    value={activeShot.voiceSpeed}
                    onChange={(e) => updateShot(activeShot.id, { voiceSpeed: Number(e.target.value) })}
                    className="w-full accent-[#e23be2]"
                  />

                  <label className="flex items-center justify-between text-[11px] text-[#9a9ab0] tabular-nums">
                    <span>Pitch</span>
                    <span className="text-white">{activeShot.voicePitch.toFixed(2)}</span>
                  </label>
                  <input
                    type="range"
                    min={0.75}
                    max={1.35}
                    step={0.05}
                    value={activeShot.voicePitch}
                    onChange={(e) => updateShot(activeShot.id, { voicePitch: Number(e.target.value) })}
                    className="w-full accent-[#7b5cff]"
                  />
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={isSynthVoice}
                    onClick={() => void handleSynthesizeVoiceover(activeShot, true)}
                    className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg bg-[#e23be2] hover:bg-[#cf30cf] text-xs font-semibold text-white cursor-pointer disabled:opacity-60 transition-colors"
                  >
                    <Mic className="w-3.5 h-3.5" />
                    <span>{isSynthVoice ? 'Synthesizing...' : 'Generate Local Voice'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCloudRender('voice_audio')}
                    className="px-2.5 py-2 rounded-lg bg-[#1a1a29] hover:bg-[#25253a] border border-[#2c2c42] text-xs text-white cursor-pointer"
                    title="ElevenLabs Cloud Voice Cloning"
                  >
                    <Cloud className="w-3.5 h-3.5 text-[#a855f7]" />
                  </button>
                </div>

                {/* Procedural SFX & Ambient */}
                <div className="pt-3 border-t border-[#222232] space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-white">Procedural SFX & Ambience</span>
                    <button
                      type="button"
                      onClick={() => handlePreviewSfx(activeShot.sfxPreset)}
                      disabled={activeShot.sfxPreset === 'none'}
                      className="flex items-center gap-1 text-[11px] text-[#7b5cff] hover:text-white disabled:opacity-40 cursor-pointer"
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                      <span>Preview</span>
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {SFX_PRESETS.map((sfx) => (
                      <button
                        key={sfx.id}
                        type="button"
                        onClick={() => updateShot(activeShot.id, { sfxPreset: sfx.id })}
                        className={`px-2 py-1.5 rounded-md text-left text-[11px] font-medium border cursor-pointer transition-colors ${
                          activeShot.sfxPreset === sfx.id
                            ? 'bg-[#201936] border-[#7b5cff] text-white'
                            : 'bg-[#151521] border-[#252536] text-[#9a9ab0] hover:text-white'
                        }`}
                      >
                        {sfx.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Lip-Sync Envelope Preview */}
                <div className="pt-3 border-t border-[#222232] space-y-1.5">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-semibold text-white">Lip-Sync Envelope</span>
                    <span className="text-[#8d8da6] tabular-nums">
                      {activeShot.lipSyncEnvelope.length} frames
                    </span>
                  </div>
                  <div className="h-12 px-2 flex items-end gap-[2px] rounded-lg bg-[#0b0b12] border border-[#222232] overflow-hidden">
                    {activeShot.lipSyncEnvelope.length === 0 ? (
                      <div className="w-full h-full flex items-center justify-center text-[11px] text-[#6d6d85]">
                        Generate voiceover to extract jaw curve
                      </div>
                    ) : (
                      activeShot.lipSyncEnvelope.slice(0, 60).map((amp, i) => (
                        <div
                          key={i}
                          className="flex-1 bg-[#e23be2]/80 rounded-t-[1px]"
                          style={{ height: `${Math.max(8, Math.round(amp * 100))}%` }}
                        />
                      ))
                    )}
                  </div>
                  {activeShot.audioWavDataUrl && (
                    <audio controls src={activeShot.audioWavDataUrl} className="w-full h-8 mt-1" />
                  )}
                </div>
              </div>
            )}

            {/* OPTICS, CAMERA, LUT & WEBCODECS EXPORT */}
            {dockTab === 'optics' && activeShot && (
              <div className="space-y-4">
                {/* Turnkey Demo Projects & Templates */}
                <div className="p-3 rounded-xl bg-[#141424] border border-[#26263c] space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-white flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-[#e23be2]" />
                      <span>Turnkey Projects & Presets</span>
                    </span>
                    <span className="text-[10px] font-mono text-[#7b5cff]">1-Click Load</span>
                  </div>
                  <div className="space-y-1.5">
                    {TURNKEY_PROJECT_TEMPLATES.map((tmpl) => {
                      const isCurrent = activeTemplateId === tmpl.id;
                      return (
                        <button
                          key={tmpl.id}
                          type="button"
                          onClick={() => loadTurnkeyTemplate(tmpl.id)}
                          className={`w-full text-left p-2 rounded-lg border transition-all cursor-pointer flex items-center justify-between gap-2 ${
                            isCurrent
                              ? 'bg-[#1e1730] border-[#e23be2] text-white shadow-sm'
                              : 'bg-[#10101a] border-[#222234] text-[#a5a5bf] hover:text-white hover:border-[#33334d]'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-medium truncate">{tmpl.title}</div>
                            <div className="text-[10px] text-[#7d7d96] truncate">
                              {tmpl.genre} · {tmpl.aspectRatio} · {tmpl.shots.length} shots
                            </div>
                          </div>
                          <span
                            className={`text-[10px] font-semibold px-2 py-0.5 rounded shrink-0 ${
                              isCurrent ? 'bg-[#e23be2] text-white' : 'bg-[#1b1b28] text-[#8a8aa2]'
                            }`}
                          >
                            {isCurrent ? 'Active' : 'Load'}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="p-2.5 rounded-lg bg-[#141422] border border-[#282840] space-y-2">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-semibold text-white">tRPC AI Storyboard Planner</span>
                    <span className="text-[10px] font-mono text-[#7b5cff]">Typed RPC</span>
                  </div>
                  <div className="flex gap-1.5">
                    <input
                      value={storyboardIdea}
                      onChange={(e) => setStoryboardIdea(e.target.value)}
                      placeholder="e.g. Neon Tokyo rain chase 9:16..."
                      className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg bg-[#10101a] border border-[#262638] text-xs text-white placeholder-[#6f6f8a] focus:outline-none focus:border-[#7b5cff]"
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') void handlePlanStoryboardTrpc();
                      }}
                    />
                    <button
                      type="button"
                      disabled={planStoryboardMutation.isPending || !storyboardIdea.trim()}
                      onClick={() => void handlePlanStoryboardTrpc()}
                      className="px-2.5 py-1.5 rounded-lg bg-[#7b5cff] hover:bg-[#6a4be6] text-[11px] font-semibold text-white shrink-0 cursor-pointer disabled:opacity-50"
                    >
                      {planStoryboardMutation.isPending ? 'Planning...' : 'Plan'}
                    </button>
                  </div>
                  {presetsQuery.data?.promptTemplates && presetsQuery.data.promptTemplates.length > 0 && (
                    <div className="pt-1 border-t border-[#222238]">
                      <div className="flex items-center gap-1 text-[10px] text-[#9a9ab0] mb-1">
                        <Sparkles className="w-3 h-3 text-[#e23be2]" />
                        <span>Quick Cinema Presets (tRPC)</span>
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {presetsQuery.data.promptTemplates.slice(0, 4).map((tpl) => (
                          <button
                            key={tpl.id}
                            type="button"
                            onClick={() => {
                              updateShot(activeShot.id, {
                                title: tpl.titleEn,
                                prompt: tpl.prompt,
                              });
                              if (tpl.aspectRatio === '9:16' || tpl.aspectRatio === '16:9') {
                                setAspectRatio(tpl.aspectRatio);
                              }
                            }}
                            className="px-2 py-0.5 rounded bg-[#1d1d30] hover:bg-[#2a2a44] border border-[#2d2d46] text-[10px] text-[#d6d6ec] cursor-pointer truncate max-w-[140px]"
                            title={tpl.prompt}
                          >
                            {tpl.titleEn}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-white">Project Title</label>
                  <input
                    value={projectTitle}
                    onChange={(e) => setProjectTitle(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-[#151521] border border-[#262638] text-xs text-white focus:outline-none focus:border-[#e23be2]"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <span className="text-[11px] text-[#9a9ab0]">Aspect Ratio</span>
                    <div className="grid grid-cols-2 gap-1 p-0.5 rounded-lg bg-[#151521] border border-[#262638]">
                      {(['16:9', '9:16'] as const).map((ratio) => (
                        <button
                          key={ratio}
                          type="button"
                          onClick={() => setAspectRatio(ratio)}
                          className={`py-1 rounded-md text-[11px] font-semibold cursor-pointer ${
                            aspectRatio === ratio ? 'bg-[#7b5cff] text-white' : 'text-[#9a9ab0] hover:text-white'
                          }`}
                        >
                          {ratio}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="space-y-1">
                    <span className="text-[11px] text-[#9a9ab0]">Focal Length</span>
                    <div className="grid grid-cols-4 gap-0.5 p-0.5 rounded-lg bg-[#151521] border border-[#262638]">
                      {([24, 35, 50, 85] as const).map((mm) => (
                        <button
                          key={mm}
                          type="button"
                          onClick={() => updateShot(activeShot.id, { focalLengthMm: mm })}
                          className={`py-1 rounded text-[11px] font-semibold tabular-nums cursor-pointer ${
                            activeShot.focalLengthMm === mm
                              ? 'bg-[#e23be2] text-white'
                              : 'text-[#9a9ab0] hover:text-white'
                          }`}
                        >
                          {mm}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-[11px] text-[#9a9ab0]">2.5D Parallax Camera Rig</label>
                  <select
                    value={activeShot.cameraCurve}
                    onChange={(e) =>
                      updateShot(activeShot.id, { cameraCurve: e.target.value as CameraTrajectoryId })
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg bg-[#151521] border border-[#262638] text-xs text-white focus:outline-none focus:border-[#e23be2]"
                  >
                    {CAMERA_TRAJECTORIES.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <span className="text-[11px] text-[#9a9ab0]">Cinema LUT Color Grade</span>
                  <div className="space-y-1.5">
                    {CINEMA_LUTS.map((lut) => {
                      const active = activeShot.lutId === lut.id;
                      return (
                        <button
                          key={lut.id}
                          type="button"
                          onClick={() => updateShot(activeShot.id, { lutId: lut.id as CinemaLutId })}
                          className={`w-full flex items-center justify-between px-2.5 py-2 rounded-lg border text-xs cursor-pointer transition-colors ${
                            active
                              ? 'bg-[#1c1a2e] border-[#e23be2] text-white font-semibold'
                              : 'bg-[#14141f] border-[#252536] text-[#a4a4bc] hover:text-white'
                          }`}
                        >
                          <span>{lut.label}</span>
                          <span className="flex items-center gap-0.5">
                            {lut.swatch.map((hex, i) => (
                              <span
                                key={i}
                                className="w-3 h-3 rounded-sm"
                                style={{ backgroundColor: hex }}
                              />
                            ))}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-2 pt-2 border-t border-[#222232]">
                  <label className="flex items-center justify-between text-[11px] text-[#9a9ab0] tabular-nums">
                    <span>35mm Film Grain</span>
                    <span className="text-white">{Math.round(filmGrain * 100)}%</span>
                  </label>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.02}
                    value={filmGrain}
                    onChange={(e) => setFilmGrain(Number(e.target.value))}
                    className="w-full accent-[#e23be2]"
                  />

                  <label className="flex items-center justify-between pt-1 cursor-pointer">
                    <span className="text-xs text-[#d0d0e4]">WebGL2 Lanczos 1080p Sharpen</span>
                    <input
                      type="checkbox"
                      checked={upscale1080p}
                      onChange={(e) => setUpscale1080p(e.target.checked)}
                      className="accent-[#e23be2] w-4 h-4"
                    />
                  </label>
                </div>

                <div className="pt-3 border-t border-[#222232] space-y-2">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-[#9a9ab0]">Export Container</span>
                    <div className="inline-flex rounded-md bg-[#151521] border border-[#262638] p-0.5">
                      {(['mp4', 'webm'] as const).map((fmt) => (
                        <button
                          key={fmt}
                          type="button"
                          onClick={() => setExportFormat(fmt)}
                          className={`px-2 py-0.5 rounded text-[10px] font-semibold uppercase cursor-pointer ${
                            exportFormat === fmt ? 'bg-[#7b5cff] text-white' : 'text-[#9a9ab0] hover:text-white'
                          }`}
                        >
                          {fmt}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="px-2.5 py-1.5 rounded-md bg-[#12121d] border border-[#232336] text-[10px] text-[#9eb2c7] flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1 truncate">
                      <Volume2 className="w-3 h-3 text-[#7b5cff] shrink-0" />
                      <span className="truncate">{audioReadiness.summary}</span>
                    </span>
                  </div>

                  <button
                    type="button"
                    disabled={isExporting}
                    onClick={() => void handleExportMp4()}
                    className="w-full flex items-center justify-center gap-2 py-2.5 rounded-lg bg-[#7b5cff] hover:bg-[#6a4be6] text-xs font-semibold text-white cursor-pointer disabled:opacity-60 transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>
                      {isExporting
                        ? `Exporting ${exportProgress}%`
                        : `Export ${exportFormat.toUpperCase()} (${upscale1080p ? '1080p' : '720p'})`}
                    </span>
                  </button>
                  {isExporting && (
                    <div className="space-y-1">
                      <div className="w-full h-1.5 bg-[#222234] rounded-full overflow-hidden">
                        <div
                          className="h-full bg-[#e23be2] transition-all duration-150"
                          style={{ width: `${exportProgress}%` }}
                        />
                      </div>
                      <div className="text-[10px] text-[#a4a4bc] text-center">{exportMessage}</div>
                    </div>
                  )}
                  {lastExport && !isExporting && (
                    <div className="p-2.5 rounded-lg bg-[#141422] border border-[#282840] text-[11px] space-y-1.5">
                      <div className="text-white font-semibold">
                        Master Ready · {lastExport.format.toUpperCase()} ({lastExport.width}x{lastExport.height})
                      </div>
                      <div className="text-[10px] text-[#8d8da6]">
                        {lastExport.encoderUsed} · {lastExport.audioMuxed ? 'Audio muxed' : 'Video track'}
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleSaveExportToGallery(lastExport)}
                        className="w-full flex items-center justify-center gap-1.5 py-1.5 rounded bg-[#222236] hover:bg-[#2d2d46] text-[11px] font-semibold text-white cursor-pointer"
                      >
                        <Save className="w-3 h-3 text-[#2ecc71]" />
                        <span>{savedToGalleryId ? 'Saved to Gallery' : 'Save Master to Gallery'}</span>
                      </button>
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => void handleCloudRender('lora_upscale')}
                    className="w-full flex items-center justify-center gap-1.5 py-2 rounded-lg bg-[#181826] hover:bg-[#232338] border border-[#2a2a42] text-xs text-[#d0d0e4] hover:text-white cursor-pointer"
                  >
                    <Cloud className="w-3.5 h-3.5 text-[#a855f7]" />
                    <span>Cloud 4K AuraSR / LoRA Upscale</span>
                  </button>
                </div>
              </div>
            )}

            {/* OPFS MODEL CACHE & HARDWARE PROBE */}
            {dockTab === 'cache' && (
              <div className="space-y-4">
                <div className="p-3 rounded-lg bg-[#141420] border border-[#252538] space-y-1.5 text-[11px]">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-white">Hardware Profile</span>
                    <button
                      type="button"
                      onClick={() => void reprobe()}
                      className="text-[#7b5cff] hover:text-white flex items-center gap-1 cursor-pointer"
                    >
                      <RefreshCw className="w-3 h-3" />
                      <span>Re-probe</span>
                    </button>
                  </div>
                  <div className="text-[#c0c0d8]">{getTierLabel(hw.tier)}</div>
                  <div className="text-[#8d8da6] truncate">{hw.adapterName}</div>
                  <div className="text-[#8d8da6] tabular-nums">
                    COOP/COEP: {hw.crossOriginIsolated ? 'Isolated (SAB ready)' : 'Standard'} ·
                    WebCodecs: {hw.videoEncoderSupported ? 'VideoEncoder OK' : 'WebM fallback'}
                  </div>
                </div>

                <label className="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-[#141420] border border-[#252538] cursor-pointer">
                  <span className="text-[11px] text-[#d0d0e4] leading-snug">
                    Auto-download lightweight ONNX model on first render click
                  </span>
                  <input
                    type="checkbox"
                    checked={autoDownloadModels}
                    onChange={(e) => setAutoDownloadModels(e.target.checked)}
                    className="accent-[#e23be2] w-4 h-4 shrink-0"
                  />
                </label>

                <div className="p-2.5 rounded-lg bg-[#141420] border border-[#252538] space-y-2">
                  <label className="flex items-center justify-between gap-2 cursor-pointer">
                    <span className="text-[11px] text-[#d0d0e4] leading-snug">
                      Auto-clean Blob URLs &amp; GPU caches (uncheck to preserve warm buffers)
                    </span>
                    <input
                      type="checkbox"
                      checked={autoMemoryCleanup}
                      onChange={(e) => setAutoMemoryCleanup(e.target.checked)}
                      className="accent-[#7b5cff] w-4 h-4 shrink-0"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => void handleFlushAllMemory()}
                    className="w-full py-1.5 rounded-md bg-[#1f1f34] hover:bg-[#2a2a46] border border-[#343454] text-[11px] font-semibold text-[#c7b8ff] hover:text-white cursor-pointer transition-colors"
                  >
                    Flush VRAM &amp; Memory Now
                  </button>
                </div>

                {/* Project JSON Import / Export + tRPC Snapshot Share */}
                <div className="p-2.5 rounded-lg bg-[#141420] border border-[#252538] space-y-2 text-[11px]">
                  <div className="flex items-center justify-between font-semibold text-white">
                    <span className="flex items-center gap-1.5">
                      <FileJson className="w-3.5 h-3.5 text-[#e23be2]" />
                      <span>Project Backup &amp; tRPC Share</span>
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    <button
                      type="button"
                      onClick={handleDownloadProjectJson}
                      className="py-1.5 px-2 rounded bg-[#1b1b2c] hover:bg-[#26263e] text-[10px] font-semibold text-white cursor-pointer"
                    >
                      Export JSON
                    </button>
                    <label className="py-1.5 px-2 rounded bg-[#1b1b2c] hover:bg-[#26263e] text-[10px] font-semibold text-white text-center cursor-pointer">
                      Import JSON
                      <input
                        type="file"
                        accept="application/json,.json"
                        className="hidden"
                        onChange={(e) => handleImportProjectFile(e.target.files?.[0])}
                      />
                    </label>
                    <button
                      type="button"
                      disabled={saveSnapshotMutation.isPending}
                      onClick={() => void handleShareTrpcSnapshot()}
                      className="flex items-center justify-center gap-1 py-1.5 px-2 rounded bg-[#7b5cff] hover:bg-[#6a4be6] text-[10px] font-semibold text-white cursor-pointer disabled:opacity-50"
                    >
                      <Share2 className="w-3 h-3" />
                      <span>Share</span>
                    </button>
                  </div>
                </div>

                {/* Live tRPC Diagnostics & Quick MCP Tools */}
                <div className="p-2.5 rounded-lg bg-[#141420] border border-[#252538] space-y-2 text-[11px]">
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-1.5 font-semibold text-white">
                      <Activity className="w-3.5 h-3.5 text-[#2ecc71]" />
                      <span>tRPC Diagnostics &amp; MCP</span>
                    </span>
                    <span className="text-[10px] font-mono text-[#8d8da6]">
                      {diagnosticsQuery.data ? `${diagnosticsQuery.data.mcpToolsCount} tools` : '...'}
                    </span>
                  </div>
                  <div className="flex gap-1">
                    <input
                      value={mcpQueryText}
                      onChange={(e) => setMcpQueryText(e.target.value)}
                      placeholder="OSINT / HF search..."
                      className="flex-1 min-w-0 px-2 py-1 rounded bg-[#0f0f18] border border-[#262638] text-[11px] text-white"
                    />
                    <button
                      type="button"
                      disabled={executeMcpMutation.isPending}
                      onClick={() => void handleRunMcpQuickSearch('osint_huggingface_search')}
                      className="px-2 py-1 rounded bg-[#222236] hover:bg-[#2f2f49] text-[10px] font-semibold text-white cursor-pointer flex items-center gap-1"
                    >
                      <Wrench className="w-3 h-3 text-[#7b5cff]" />
                      <span>HF</span>
                    </button>
                    <button
                      type="button"
                      disabled={executeMcpMutation.isPending}
                      onClick={() => void handleRunMcpQuickSearch('bifrost_status')}
                      className="px-2 py-1 rounded bg-[#222236] hover:bg-[#2f2f49] text-[10px] font-semibold text-white cursor-pointer"
                    >
                      BiFrost
                    </button>
                  </div>
                  {mcpToolsQuery.data && (
                    <div className="text-[10px] text-[#8d8da6]">
                      Active MCP Tools: {mcpToolsQuery.data.tools.length} · Zero-Key Ready
                    </div>
                  )}
                  {mcpOutputText && (
                    <pre className="p-2 rounded bg-[#0b0b12] border border-[#222234] text-[9px] font-mono text-[#a6f4c5] max-h-24 overflow-auto whitespace-pre-wrap break-all">
                      {mcpOutputText}
                    </pre>
                  )}
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] tabular-nums">
                    <span className="font-semibold text-white">OPFS Cache Usage</span>
                    <span className="text-[#9a9ab0]">
                      {formatBytes(cacheSummary.totalUsedBytes)}
                      {cacheSummary.quotaBytes > 0 ? ` / ${formatBytes(cacheSummary.quotaBytes)}` : ''}
                    </span>
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-[#222234] overflow-hidden">
                    <div
                      className="h-full bg-[#e23be2]"
                      style={{
                        width: `${Math.min(
                          100,
                          cacheSummary.quotaBytes > 0
                            ? Math.max(2, (cacheSummary.totalUsedBytes / cacheSummary.quotaBytes) * 100)
                            : 0
                        )}%`,
                      }}
                    />
                  </div>
                </div>

                {/* Procedural Fallback */}
                <div className="p-2.5 rounded-lg bg-[#13181e] border border-[#25323d] space-y-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-semibold text-white">{PROCEDURAL_FALLBACK_SPEC.label}</span>
                    <span className="text-[#2ecc71]">Built-in</span>
                  </div>
                  <p className="text-[10px] text-[#9aa8b8] leading-snug">
                    {PROCEDURAL_FALLBACK_SPEC.description}
                  </p>
                </div>

                {/* Verified Hugging Face Models */}
                <div className="space-y-2">
                  {VERIFIED_MODEL_REGISTRY.map((model) => {
                    const cached = cacheSummary.cachedModels.find((c) => c.modelId === model.id);
                    const prog = downloadProgress[model.id];
                    const isDownloading = prog?.phase === 'starting' || prog?.phase === 'downloading';

                    return (
                      <div
                        key={model.id}
                        className="p-2.5 rounded-lg bg-[#151521] border border-[#252536] space-y-1.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-white truncate">
                              {model.label}
                            </div>
                            <div className="text-[10px] font-mono text-[#8d8da6] truncate">
                              {model.repoId} · {model.quantization} · {model.estimatedSizeMb} MB
                            </div>
                          </div>
                          {cached ? (
                            <button
                              type="button"
                              onClick={async () => {
                                await deleteCachedModel(model.id);
                                setCacheSummary(await getCacheStorageSummary());
                              }}
                              className="p-1 text-[#8d8da6] hover:text-rose-400 cursor-pointer shrink-0"
                              title="Delete cached model"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={isDownloading}
                              onClick={() => void handleDownloadModel(model.id)}
                              className="px-2 py-1 rounded bg-[#232336] hover:bg-[#30304a] text-[11px] font-medium text-white shrink-0 cursor-pointer disabled:opacity-50"
                            >
                              {isDownloading ? `${prog.percent}%` : 'Download'}
                            </button>
                          )}
                        </div>
                        {isDownloading && (
                          <div className="space-y-1">
                            <div className="w-full h-1 bg-[#222234] rounded overflow-hidden">
                              <div
                                className="h-full bg-[#e23be2]"
                                style={{ width: `${prog.percent}%` }}
                              />
                            </div>
                            <div className="text-[10px] text-[#9a9ab0] tabular-nums">
                              {prog.percent}% · {prog.speedMbps} MB/s
                            </div>
                          </div>
                        )}
                        {prog?.phase === 'error' && (
                          <div className="text-[10px] text-amber-300 leading-snug">{prog.message}</div>
                        )}
                      </div>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={() => void handleClearCache()}
                  className="w-full py-2 rounded-lg bg-[#1d1520] hover:bg-[#2b1d2f] border border-[#422a40] text-xs font-medium text-rose-200 cursor-pointer"
                >
                  Clear Model Cache
                </button>
              </div>
            )}
            </AnimatedTabPanel>
          </div>
        </aside>

        {/* Center Viewport */}
        <section className="flex-1 min-w-0 min-h-0 flex flex-col bg-[#09090e]">
          {/* Viewport Toolbar */}
          <div className="shrink-0 px-4 py-2 bg-[#0e0e16] border-b border-[#222232] flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-xs font-semibold text-white truncate">
                {activeShot?.title || 'Viewport'}
              </span>
              <span className="text-[11px] text-[#8d8da6] tabular-nums whitespace-nowrap">
                {activeShot?.focalLengthMm}mm · {activeShot?.cameraCurve} ·{' '}
                {activeShot?.engineUsed === 'webgpu-onnx'
                  ? 'WebGPU ONNX'
                  : 'Procedural Fallback'}
              </span>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setShowDepthView(!showDepthView)}
                className={`flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer transition-colors ${
                  showDepthView
                    ? 'bg-[#7b5cff] text-white'
                    : 'bg-[#171724] text-[#b4b4c8] hover:text-white'
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                <span>Depth</span>
              </button>

              <button
                type="button"
                onClick={() => setCompareMode(!compareMode)}
                className={`flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer transition-colors ${
                  compareMode
                    ? 'bg-[#7b5cff] text-white'
                    : 'bg-[#171724] text-[#b4b4c8] hover:text-white'
                }`}
              >
                <SplitSquareHorizontal className="w-3.5 h-3.5" />
                <span>Compare</span>
              </button>

              <button
                type="button"
                disabled={!activeShot?.keyframeDataUrl}
                onClick={() => setIsMaskMode(!isMaskMode)}
                className={`flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer transition-colors disabled:opacity-40 ${
                  isMaskMode
                    ? 'bg-[#e23be2] text-white'
                    : 'bg-[#171724] text-[#b4b4c8] hover:text-white'
                }`}
              >
                <Brush className="w-3.5 h-3.5" />
                <span>Inpaint</span>
              </button>
            </div>
          </div>

          {/* Real-time WebGL2 Canvas Area */}
          <div className="flex-1 min-h-[280px] flex items-center justify-center p-4 overflow-hidden">
            {isMaskMode && activeShot?.keyframeDataUrl ? (
              <div className="w-full max-w-4xl h-full max-h-[500px]">
                <CanvasMaskEditor
                  imageDataUrl={activeShot.keyframeDataUrl}
                  isBusy={isInpainting}
                  onApplyMask={(mask) => void handleApplyInpaintMask(mask)}
                  onClose={() => setIsMaskMode(false)}
                />
              </div>
            ) : (
              <div
                className={`relative rounded-xl overflow-hidden border border-[#242436] bg-[#0b0b12] shadow-2xl ${
                  aspectRatio === '16:9' ? 'w-full max-w-4xl aspect-video' : 'h-full max-h-[480px] aspect-[9/16]'
                }`}
                onPointerMove={(e) => {
                  const rect = e.currentTarget.getBoundingClientRect();
                  const nx = ((e.clientX - rect.left) / Math.max(1, rect.width) - 0.5) * 2;
                  const ny = ((e.clientY - rect.top) / Math.max(1, rect.height) - 0.5) * 2;
                  pendingPointerRef.current = { x: nx, y: ny };
                  if (pointerRafRef.current !== null) return;
                  pointerRafRef.current = requestAnimationFrame((now) => {
                    pointerRafRef.current = null;
                    if (now - lastPointerFrameTimeRef.current < 16) return;
                    lastPointerFrameTimeRef.current = now;
                    if (pendingPointerRef.current) {
                      setPointerOffset(pendingPointerRef.current);
                    }
                  });
                }}
                onPointerLeave={() => {
                  pendingPointerRef.current = { x: 0, y: 0 };
                  setPointerOffset({ x: 0, y: 0 });
                }}
              >
                <canvas
                  ref={canvasRef}
                  width={canvasDims.w}
                  height={canvasDims.h}
                  className="w-full h-full object-cover block"
                />

                {/* Split-screen Draft vs Master comparison overlay */}
                {compareMode && activeShot?.keyframeDataUrl && (
                  <>
                    <div
                      className="absolute inset-0 overflow-hidden pointer-events-none"
                      style={{ clipPath: `inset(0 ${100 - compareSplit}% 0 0)` }}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={activeShot.keyframeDataUrl}
                        alt="Draft anchor frame"
                        className="w-full h-full object-cover grayscale-[25%] brightness-95"
                      />
                      <span className="absolute top-3 left-3 px-2 py-0.5 rounded bg-black/70 text-[10px] font-semibold text-white">
                        Raw Anchor Draft
                      </span>
                    </div>
                    <span className="absolute top-3 right-3 px-2 py-0.5 rounded bg-black/70 text-[10px] font-semibold text-[#e23be2] pointer-events-none">
                      Graded 2.5D Master
                    </span>
                    <div
                      className="absolute top-0 bottom-0 w-0.5 bg-white/90 pointer-events-none"
                      style={{ left: `${compareSplit}%` }}
                    />
                    <input
                      type="range"
                      min={5}
                      max={95}
                      value={compareSplit}
                      onChange={(e) => setCompareSplit(Number(e.target.value))}
                      aria-label="Draft versus Master split slider"
                      className="absolute inset-x-0 bottom-3 mx-auto w-48 accent-[#e23be2] cursor-ew-resize"
                    />
                  </>
                )}

                {activeShot?.status === 'rendering' && (
                  <div className="absolute inset-0 bg-black/55 backdrop-blur-[2px] flex flex-col items-center justify-center gap-2">
                    <div className="text-sm font-semibold text-white">{renderStatusText}</div>
                    <div className="w-56 h-1.5 bg-[#252538] rounded-full overflow-hidden">
                      <div
                        className="h-full bg-[#e23be2] transition-all duration-150"
                        style={{ width: `${renderProgressPct}%` }}
                      />
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Transport + Active Shot Prompt Strip */}
          {activeShot && (
            <div className="shrink-0 px-4 py-2.5 bg-[#0e0e16] border-t border-[#222232] space-y-2">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setIsPlaying(!isPlaying)}
                  className="w-8 h-8 rounded-lg bg-[#e23be2] hover:bg-[#cf30cf] text-white flex items-center justify-center shrink-0 cursor-pointer transition-colors"
                  aria-label={isPlaying ? 'Pause preview' : 'Play preview'}
                >
                  {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
                </button>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.005}
                  value={playProgress}
                  onChange={(e) => {
                    setIsPlaying(false);
                    setPlayProgress(Number(e.target.value));
                  }}
                  aria-label="Scrub shot camera trajectory"
                  className="flex-1 accent-[#e23be2] cursor-pointer"
                />
                <span className="text-xs font-mono text-[#c0c0d8] tabular-nums whitespace-nowrap">
                  {(playProgress * activeShot.durationSec).toFixed(2)}s /{' '}
                  {activeShot.durationSec.toFixed(2)}s
                </span>
                <span className="hidden sm:inline text-[11px] text-[#7f7f9a] whitespace-nowrap">
                  {lastSavedAt ? 'Saved' : 'Auto-save'}
                </span>
              </div>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                <input
                  value={activeShot.prompt}
                  onChange={(e) => updateShot(activeShot.id, { prompt: e.target.value })}
                  placeholder="Describe the shot, lighting, lens, and action..."
                  className="flex-1 px-3 py-1.5 rounded-lg bg-[#151521] border border-[#262638] text-xs text-white placeholder-[#6f6f8a] focus:outline-none focus:border-[#e23be2]"
                />
                <button
                  type="button"
                  disabled={isRenderingLocal}
                  onClick={() => void handleLocalRenderAll(true)}
                  className="px-3 py-1.5 rounded-lg bg-[#1e1e30] hover:bg-[#2a2a42] border border-[#32324c] text-xs font-semibold text-white whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
                >
                  Re-render Shot
                </button>
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Bottom Multi-Shot Timeline */}
      <footer className="shrink-0 bg-[#0d0d14] border-t border-[#222232] px-4 py-3 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3 text-xs">
            <span className="flex items-center gap-1.5 font-semibold text-white">
              <Film className="w-3.5 h-3.5 text-[#e23be2]" />
              <span>Multi-Shot Timeline</span>
            </span>
            <span className="text-[#8d8da6] tabular-nums">
              {shots.length} shots · {totalDurationSec}s total
            </span>
            <span className="hidden md:inline text-[11px] text-[#7f7f9a] truncate max-w-xs">
              {renderStatusText}
            </span>
          </div>

          <div className="flex items-center gap-2">
            {Object.values(cloudConfigured).some(Boolean) && (
              <span className="text-[11px] text-[#2ecc71]">Cloud keys detected</span>
            )}
            <button
              type="button"
              onClick={() => addShot()}
              className="flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#1a1a28] hover:bg-[#252538] border border-[#2c2c42] text-xs font-medium text-white cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Shot</span>
            </button>
          </div>
        </div>

        <div className="flex items-stretch gap-2.5 overflow-x-auto pb-1">
          <div className="w-10 shrink-0 flex flex-col justify-between py-2 text-[10px] font-mono text-[#7d7d99] select-none">
            <span className="px-1 py-0.5 rounded bg-[#161624] border border-[#252538] text-center text-[#e23be2] font-semibold">
              V1
            </span>
            <span className="px-1 py-0.5 rounded bg-[#161624] border border-[#252538] text-center text-[#7b5cff] font-semibold">
              A1
            </span>
          </div>
          {shots.map((shot, idx) => {
            const selected = shot.id === activeShot?.id;
            const isDropTarget = dragOverIndex === idx && dragIndex !== null && dragIndex !== idx;
            return (
              <div
                key={shot.id}
                draggable
                onDragStart={() => setDragIndex(idx)}
                onDragOver={(e) => {
                  e.preventDefault();
                  if (dragOverIndex !== idx) setDragOverIndex(idx);
                }}
                onDragLeave={() => {
                  if (dragOverIndex === idx) setDragOverIndex(null);
                }}
                onDrop={() => {
                  if (dragIndex !== null && dragIndex !== idx) {
                    reorderShots(dragIndex, idx);
                  }
                  setDragIndex(null);
                  setDragOverIndex(null);
                }}
                onDragEnd={() => {
                  setDragIndex(null);
                  setDragOverIndex(null);
                }}
                onClick={() => setActiveShotId(shot.id)}
                className={`w-60 shrink-0 rounded-lg border p-2 cursor-pointer transition-all space-y-1.5 ${
                  isDropTarget
                    ? 'bg-[#1f1833] border-emerald-400 scale-[1.01]'
                    : selected
                      ? 'bg-[#171628] border-[#e23be2]'
                      : 'bg-[#13131d] border-[#242436] hover:border-[#3a3a54]'
                }`}
              >
                <div className="flex items-center gap-2">
                  <div className="w-16 h-10 rounded overflow-hidden bg-[#0b0b12] border border-[#252538] shrink-0">
                    {shot.keyframeDataUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={shot.keyframeDataUrl}
                        alt={shot.title}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-[10px] text-[#6d6d85]">
                        #{idx + 1}
                      </div>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-semibold text-white truncate">
                      {idx + 1}. {shot.title}
                    </div>
                    <div className="text-[10px] text-[#8d8da6] tabular-nums truncate">
                      {shot.durationSec}s · {shot.cameraCurve} · {shot.sfxPreset}
                    </div>
                  </div>
                </div>

                {/* Audio/Lip-sync track bar (A1) */}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    if (shot.sfxPreset !== 'none') {
                      handlePreviewSfx(shot.sfxPreset);
                    } else {
                      void handleSynthesizeVoiceover(shot, true);
                    }
                  }}
                  title="Preview A1 Audio / SFX track"
                  className="w-full h-4 rounded bg-[#0b0b12] border border-[#202030] hover:border-[#7b5cff] px-1 flex items-center gap-[1px] overflow-hidden cursor-pointer"
                >
                  {shot.lipSyncEnvelope.length > 0 ? (
                    shot.lipSyncEnvelope.slice(0, 32).map((v, i) => (
                      <span
                        key={i}
                        className="flex-1 bg-[#7b5cff]/85 rounded-[1px]"
                        style={{ height: `${Math.max(18, Math.round(v * 100))}%` }}
                      />
                    ))
                  ) : (
                    <span className="text-[9px] text-[#7c7c9a] truncate flex items-center gap-1">
                      <Volume2 className="w-2.5 h-2.5 text-[#7b5cff] shrink-0" />
                      <span>
                        {shot.voiceoverText
                          ? 'A1: VO pending synth'
                          : shot.sfxPreset !== 'none'
                            ? `A1 SFX: ${shot.sfxPreset}`
                            : 'A1: Silent'}
                      </span>
                    </span>
                  )}
                </button>

                <div
                  className="flex items-center justify-between gap-1 pt-0.5"
                  onClick={(e) => e.stopPropagation()}
                >
                  <button
                    type="button"
                    onClick={() =>
                      updateShot(shot.id, { extendFromPrevious: !shot.extendFromPrevious })
                    }
                    className={`flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium cursor-pointer ${
                      shot.extendFromPrevious
                        ? 'bg-[#2a1d36] text-[#e23be2]'
                        : 'bg-[#1c1c2a] text-[#8d8da6] hover:text-white'
                    }`}
                    title="Extend from previous shot final frame"
                  >
                    <Link2 className="w-2.5 h-2.5" />
                    <span>{shot.extendFromPrevious ? 'Extend' : 'Fresh'}</span>
                  </button>

                  <label
                    className="flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-[#1c1c2a] text-[10px] text-[#9a9ab0] hover:text-white cursor-pointer"
                    title="Upload motion transfer reference video"
                  >
                    <Upload className="w-2.5 h-2.5" />
                    <span>{shot.motionTransferName ? 'Motion' : 'Ref'}</span>
                    <input
                      type="file"
                      accept="video/*"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        if (autoMemoryCleanup && shot.motionTransferUrl) {
                          URL.revokeObjectURL(shot.motionTransferUrl);
                          objectUrlsRef.current.delete(shot.motionTransferUrl);
                        }
                        const objUrl = URL.createObjectURL(file);
                        objectUrlsRef.current.add(objUrl);
                        updateShot(shot.id, {
                          motionTransferName: file.name,
                          motionTransferUrl: objUrl,
                        });
                      }}
                    />
                  </label>

                  <div className="flex items-center gap-0.5">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => moveShot(shot.id, 'left')}
                      className="p-0.5 text-[#8d8da6] hover:text-white disabled:opacity-30 cursor-pointer"
                      aria-label="Move shot left"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === shots.length - 1}
                      onClick={() => moveShot(shot.id, 'right')}
                      className="p-0.5 text-[#8d8da6] hover:text-white disabled:opacity-30 cursor-pointer"
                      aria-label="Move shot right"
                    >
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => duplicateShot(shot.id)}
                      className="p-0.5 text-[#8d8da6] hover:text-white cursor-pointer"
                      aria-label="Duplicate shot"
                    >
                      <Copy className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      disabled={shots.length <= 1}
                      onClick={() => deleteShot(shot.id)}
                      className="p-0.5 text-[#8d8da6] hover:text-rose-400 disabled:opacity-30 cursor-pointer"
                      aria-label="Delete shot"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </footer>

      {isShortcutsOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setIsShortcutsOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-[#11111b] border border-[#2a2a40] p-5 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-bold text-white">
                <Keyboard className="w-4 h-4 text-[#e23be2]" />
                <span>NLE Keyboard Shortcuts</span>
              </div>
              <button
                type="button"
                onClick={() => setIsShortcutsOpen(false)}
                className="p-1 rounded text-[#8d8da6] hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-2 text-xs">
              {[
                ['Space', 'Play / Pause 2.5D preview'],
                ['J / ←', 'Previous shot on timeline'],
                ['L / →', 'Next shot on timeline'],
                ['K', 'Stop / Pause transport'],
                ['D', 'Toggle Depth Map view'],
                ['C', 'Toggle Draft vs Master Compare'],
                ['Ctrl / Cmd + S', 'Save IndexedDB & download .vidgen.json'],
                ['?', 'Open / close shortcuts panel'],
              ].map(([keyLabel, desc]) => (
                <div
                  key={keyLabel}
                  className="flex items-center justify-between py-1.5 px-2.5 rounded-lg bg-[#161624] border border-[#232336]"
                >
                  <span className="text-[#c8c8de]">{desc}</span>
                  <kbd className="px-2 py-0.5 rounded bg-[#0c0c14] border border-[#2e2e46] font-mono text-[11px] text-[#e23be2]">
                    {keyLabel}
                  </kbd>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      <OpenWebUiModal isOpen={isOpenWebUiOpen} onClose={() => setIsOpenWebUiOpen(false)} />
    </div>
  );
}
