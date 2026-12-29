'use client';

import React, { useState, useEffect, useMemo, useRef, useSyncExternalStore } from 'react';
import {
  Search,
  Play,
  RefreshCw,
  Copy,
  Check,
  ExternalLink,
  ChevronDown,
  ChevronRight,
  Loader2,
  KeyRound,
  Film,
  Wrench,
  Server,
  Layers,
  Clapperboard,
  Download,
  Upload,
  Radio,
  Sparkles,
  Volume2,
  SlidersHorizontal,
  ImageDown,
} from 'lucide-react';
import {
  OPEN_WEIGHT_MODELS,
  type OpenWeightCategory,
  type OpenWeightModelSpec,
  useOpenWeightPreferences,
} from '@/lib/openWeightModels';
import {
  CAMERA_MOTION_PRESETS,
  LUT_GRADE_PRESETS,
  PROVIDER_REGISTRY,
  VIDEO_ENGINE_REGISTRY,
  VIDEO_WORKFLOW_REGISTRY,
  type VideoEngineSpec,
  type ProviderRegistryEntry,
  type VideoWorkflowTemplate,
} from '@/lib/videoPipelineRegistry';
import type { BiFrostEvent } from '@/lib/hostingGuide';
import {
  createSyntheticVideoResult,
  detectSupportedVideoFormats,
  type InterpolationMode,
  type SupportedVideoFormatInfo,
  type VideoExportFormat,
} from '@/lib/videoSynth';
import { useTranslations } from '@/lib/i18n';
import type { MediaItem } from '@/lib/types';

const subscribeNoop = () => () => {};
const getFormatsClientSnapshot = () => JSON.stringify(detectSupportedVideoFormats());
const getFormatsServerSnapshot = () =>
  JSON.stringify([
    {
      id: 'auto',
      label: 'Auto (MP4 / WebM)',
      mimeType: 'video/webm',
      extension: 'webm',
      supported: true,
    },
  ]);

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

interface McpToolItem {
  name: string;
  description: string;
  category: 'osint' | 'bifrost' | 'genai' | 'video' | 'registry';
  requiredScope: string;
  defaultArgs?: Record<string, unknown>;
  inputSchema: Record<string, unknown>;
}

interface ToolRunResult {
  loading: boolean;
  ok?: boolean;
  statusCode?: number;
  latencyMs?: number;
  output?: string;
  previewImage?: string;
  error?: string;
  ranAt?: string;
}

interface SpaceHealthState {
  loading?: boolean;
  stage?: string;
  reachable?: boolean;
  sdk?: string;
}

import { motion } from 'motion/react';
import {
  computeTabDirection,
  type SlideDirection,
  TAB_INDICATOR_SPRING,
} from '@/lib/tabMotion';
import AnimatedTabPanel from './AnimatedTabPanel';

type DashboardTab = 'tools' | 'video-engines' | 'models' | 'providers' | 'workflows' | 'video-lab';
const DASHBOARD_TABS: readonly DashboardTab[] = ['tools', 'video-engines', 'models', 'providers', 'workflows', 'video-lab'];

interface McpRegistryDashboardProps {
  onOpenJwtAuth?: () => void;
  onOpenBackends?: () => void;
  onPublishVideo?: (item: MediaItem) => void;
}

const TOOL_CATEGORIES = [
  { id: 'all', label: 'All Tools' },
  { id: 'osint', label: 'OSINT' },
  { id: 'video', label: 'AI Video' },
  { id: 'genai', label: 'GenAI' },
  { id: 'bifrost', label: 'BiFrost' },
  { id: 'registry', label: 'Registry' },
] as const;

const MODEL_CATEGORIES: Array<{ id: 'all' | OpenWeightCategory; label: string }> = [
  { id: 'all', label: 'All Models' },
  { id: 'video', label: 'Video' },
  { id: 'image', label: 'Image' },
  { id: 'text', label: 'Text' },
  { id: 'audio', label: 'Audio' },
];

export default function McpRegistryDashboard({
  onOpenJwtAuth,
  onOpenBackends,
  onPublishVideo,
}: McpRegistryDashboardProps) {
  const t = useTranslations();
  const { prefs, updatePrefs } = useOpenWeightPreferences();
  const formatsRaw = useSyncExternalStore(
    subscribeNoop,
    getFormatsClientSnapshot,
    getFormatsServerSnapshot
  );
  const supportedFormats = useMemo<SupportedVideoFormatInfo[]>(() => {
    try {
      return JSON.parse(formatsRaw) as SupportedVideoFormatInfo[];
    } catch {
      return [];
    }
  }, [formatsRaw]);
  const [activeTab, setActiveTab] = useState<DashboardTab>('tools');
  const [tabDirection, setTabDirection] = useState<SlideDirection>(1);
  const selectDashboardTab = (next: DashboardTab) => {
    setActiveTab((prev) => {
      setTabDirection(computeTabDirection(DASHBOARD_TABS, prev, next));
      return next;
    });
  };

  // Hydration from /api/v10/mcp & /api/v10/bifrost
  const [tools, setTools] = useState<McpToolItem[]>([]);
  const [videoEngines, setVideoEngines] = useState<VideoEngineSpec[]>(VIDEO_ENGINE_REGISTRY);
  const [models, setModels] = useState<OpenWeightModelSpec[]>(OPEN_WEIGHT_MODELS);
  const [providers, setProviders] = useState<ProviderRegistryEntry[]>(PROVIDER_REGISTRY);
  const [workflows, setWorkflows] = useState<VideoWorkflowTemplate[]>(VIDEO_WORKFLOW_REGISTRY);
  const [bifrostEvents, setBifrostEvents] = useState<BiFrostEvent[]>([]);
  const [authenticated, setAuthenticated] = useState<boolean>(false);
  const [loadingRegistry, setLoadingRegistry] = useState<boolean>(true);
  const [registryError, setRegistryError] = useState<string | null>(null);

  // Tools tab state
  const [toolSearch, setToolSearch] = useState('');
  const [toolCategory, setToolCategory] = useState<string>('all');
  const [expandedTool, setExpandedTool] = useState<string | null>('osint_huggingface_search');
  const [toolArgsDraft, setToolArgsDraft] = useState<Record<string, string>>({});
  const [toolResults, setToolResults] = useState<Record<string, ToolRunResult>>({});
  const [batchRunning, setBatchRunning] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Video Engines tab state
  const [engineModeFilter, setEngineModeFilter] = useState<'all' | 'T2V' | 'I2V' | 'Extend'>('all');
  const [spaceHealth, setSpaceHealth] = useState<Record<string, SpaceHealthState>>({});

  // Models tab state
  const [modelCatFilter, setModelCatFilter] = useState<'all' | OpenWeightCategory>('all');

  // Providers / SSE state
  const [sseConnected, setSseConnected] = useState(false);
  const [sseNotice, setSseNotice] = useState<string | null>(null);
  const [probeBusy, setProbeBusy] = useState(false);
  const [probeOutput, setProbeOutput] = useState<string | null>(null);
  const sseRef = useRef<EventSource | null>(null);

  // Free Video Lab state
  const [labPrompt, setLabPrompt] = useState(
    'Rain-slicked architectural courtyard at dusk, warm glass reflections, lone figure walking past stone columns, 35mm cinema depth'
  );
  const [labNegative, setLabNegative] = useState(
    'blurry, flickering, watermark, deformed hands, jittery motion, low resolution'
  );
  const [labEngineId, setLabEngineId] = useState<string>(prefs.videoModelId || 'wan-2.2');
  const [labAspectRatio, setLabAspectRatio] = useState<'16:9' | '9:16'>('16:9');
  const [labCameraId, setLabCameraId] = useState<string>('dynamic-push');
  const [labLutId, setLabLutId] = useState<string>('kodak-2383');
  const [labDurationSec, setLabDurationSec] = useState<number>(5);
  const [labRefImage, setLabRefImage] = useState<string>('');
  const [tryHfGradio, setTryHfGradio] = useState<boolean>(true);
  const [interpolationMode, setInterpolationMode] = useState<InterpolationMode>('smooth-morph');
  const [includeAudio, setIncludeAudio] = useState<boolean>(true);
  const [audioMood, setAudioMood] = useState<'ambient' | 'warm' | 'pulse'>('ambient');
  const [exportFormat, setExportFormat] = useState<VideoExportFormat>('auto');
  const [labBusy, setLabBusy] = useState(false);
  const [labEnhancing, setLabEnhancing] = useState(false);
  const [labStage, setLabStage] = useState<string>('');
  const [labNotice, setLabNotice] = useState<string | null>(null);
  const [labError, setLabError] = useState<string | null>(null);
  const [labVideoUrl, setLabVideoUrl] = useState<string>('');
  const [labResultMeta, setLabResultMeta] = useState<{
    extension: 'mp4' | 'webm';
    mimeType: string;
    bytes: number;
    hasAudio: boolean;
    source: 'hf-gradio' | 'local-synth';
  } | null>(null);
  const [labKeyframes, setLabKeyframes] = useState<string[]>([]);
  const [labProviderInfo, setLabProviderInfo] = useState<string>('');
  const [labPublished, setLabPublished] = useState(false);

  const loadRegistries = async () => {
    setLoadingRegistry(true);
    setRegistryError(null);
    try {
      const [mcpRes, bfRes] = await Promise.all([
        fetch('/api/v10/mcp', { credentials: 'include', cache: 'no-store' }),
        fetch('/api/v10/bifrost', { credentials: 'include', cache: 'no-store' }),
      ]);
      if (!mcpRes.ok) throw new Error(`Registry endpoint returned HTTP ${mcpRes.status}`);
      const mcpData = await mcpRes.json();
      setAuthenticated(Boolean(mcpData.authenticated));
      const fetchedTools: McpToolItem[] = Array.isArray(mcpData.tools) ? mcpData.tools : [];
      setTools(fetchedTools);
      if (mcpData.registries) {
        if (Array.isArray(mcpData.registries.videoEngines)) {
          setVideoEngines(mcpData.registries.videoEngines);
        }
        if (Array.isArray(mcpData.registries.models)) {
          setModels(mcpData.registries.models);
        }
        if (Array.isArray(mcpData.registries.providers)) {
          setProviders(mcpData.registries.providers);
        }
        if (Array.isArray(mcpData.registries.workflows)) {
          setWorkflows(mcpData.registries.workflows);
        }
      }
      setToolArgsDraft((prev) => {
        const next = { ...prev };
        for (const t of fetchedTools) {
          if (next[t.name] === undefined) {
            next[t.name] = JSON.stringify(t.defaultArgs || {}, null, 2);
          }
        }
        return next;
      });
      if (bfRes.ok) {
        const bfData = await bfRes.json();
        if (Array.isArray(bfData.events)) {
          setBifrostEvents(bfData.events);
        }
      }
    } catch (err) {
      setRegistryError(err instanceof Error ? err.message : 'Unable to load MCP registries.');
    } finally {
      setLoadingRegistry(false);
    }
  };

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      fetch('/api/v10/mcp', { credentials: 'include', cache: 'no-store' }).then((r) =>
        r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))
      ),
      fetch('/api/v10/bifrost', { credentials: 'include', cache: 'no-store' }).then((r) =>
        r.ok ? r.json() : null
      ),
    ])
      .then(([mcpData, bfData]) => {
        if (cancelled) return;
        setAuthenticated(Boolean(mcpData.authenticated));
        const fetchedTools: McpToolItem[] = Array.isArray(mcpData.tools) ? mcpData.tools : [];
        setTools(fetchedTools);
        if (mcpData.registries) {
          if (Array.isArray(mcpData.registries.videoEngines)) {
            setVideoEngines(mcpData.registries.videoEngines);
          }
          if (Array.isArray(mcpData.registries.models)) {
            setModels(mcpData.registries.models);
          }
          if (Array.isArray(mcpData.registries.providers)) {
            setProviders(mcpData.registries.providers);
          }
          if (Array.isArray(mcpData.registries.workflows)) {
            setWorkflows(mcpData.registries.workflows);
          }
        }
        const initialDrafts: Record<string, string> = {};
        for (const t of fetchedTools) {
          initialDrafts[t.name] = JSON.stringify(t.defaultArgs || {}, null, 2);
        }
        setToolArgsDraft(initialDrafts);
        if (bfData && Array.isArray(bfData.events)) {
          setBifrostEvents(bfData.events);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setRegistryError(err instanceof Error ? err.message : 'Unable to reach /api/v10/mcp');
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingRegistry(false);
      });

    return () => {
      cancelled = true;
      sseRef.current?.close();
    };
  }, []);

  const filteredTools = useMemo(() => {
    const q = toolSearch.trim().toLowerCase();
    return tools.filter((t) => {
      if (toolCategory !== 'all' && t.category !== toolCategory) return false;
      if (!q) return true;
      return (
        t.name.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q) ||
        t.requiredScope.toLowerCase().includes(q)
      );
    });
  }, [tools, toolSearch, toolCategory]);

  const filteredEngines = useMemo(() => {
    if (engineModeFilter === 'all') return videoEngines;
    return videoEngines.filter((e) => e.modes.includes(engineModeFilter));
  }, [videoEngines, engineModeFilter]);

  const filteredModels = useMemo(() => {
    if (modelCatFilter === 'all') return models;
    return models.filter((m) => m.category === modelCatFilter);
  }, [models, modelCatFilter]);

  const copyText = (key: string, text: string) => {
    void navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1500);
  };

  const runMcpTool = async (tool: McpToolItem, overrideArgs?: Record<string, unknown>) => {
    let parsedArgs: Record<string, unknown> = overrideArgs || tool.defaultArgs || {};
    if (!overrideArgs) {
      const draft = toolArgsDraft[tool.name];
      if (draft && draft.trim()) {
        try {
          parsedArgs = JSON.parse(draft) as Record<string, unknown>;
        } catch {
          setToolResults((prev) => ({
            ...prev,
            [tool.name]: {
              loading: false,
              ok: false,
              error: 'Arguments must be valid JSON.',
              ranAt: new Date().toLocaleTimeString(),
            },
          }));
          setExpandedTool(tool.name);
          return;
        }
      }
    }

    setExpandedTool(tool.name);
    setToolResults((prev) => ({
      ...prev,
      [tool.name]: { loading: true },
    }));

    const start = performance.now();
    try {
      const res = await fetch('/api/v10/mcp', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: Date.now(),
          method: 'tools/call',
          params: {
            name: tool.name,
            arguments: parsedArgs,
          },
        }),
      });
      const elapsed = Math.round(performance.now() - start);
      const json = await res.json();
      const previewStart = json?.result?.content?.[0]?.json?.previewStart;

      if (res.status === 401 || res.status === 403) {
        setAuthenticated(false);
        setToolResults((prev) => ({
          ...prev,
          [tool.name]: {
            loading: false,
            ok: false,
            statusCode: res.status,
            latencyMs: elapsed,
            error: json?.error?.message || 'Sign in via JWT & Auth to execute tools.',
            output: JSON.stringify(json, null, 2),
            ranAt: new Date().toLocaleTimeString(),
          },
        }));
        return;
      }

      if (res.ok && !json.error) {
        setAuthenticated(true);
        const sanitizedJson = structuredClone(json);
        if (sanitizedJson?.result?.content?.[0]?.json?.previewStart) {
          sanitizedJson.result.content[0].json.previewStart = '[image preview rendered below]';
        }
        setToolResults((prev) => ({
          ...prev,
          [tool.name]: {
            loading: false,
            ok: true,
            statusCode: res.status,
            latencyMs: json?.result?.latencyMs ?? elapsed,
            output: JSON.stringify(sanitizedJson, null, 2),
            previewImage:
              typeof previewStart === 'string' && previewStart.startsWith('data:image/')
                ? previewStart
                : undefined,
            ranAt: new Date().toLocaleTimeString(),
          },
        }));
      } else {
        setToolResults((prev) => ({
          ...prev,
          [tool.name]: {
            loading: false,
            ok: false,
            statusCode: res.status,
            latencyMs: elapsed,
            error: json?.error?.message || `HTTP ${res.status}`,
            output: JSON.stringify(json, null, 2),
            ranAt: new Date().toLocaleTimeString(),
          },
        }));
      }
    } catch (err) {
      setToolResults((prev) => ({
        ...prev,
        [tool.name]: {
          loading: false,
          ok: false,
          error: err instanceof Error ? err.message : 'Network error calling /api/v10/mcp',
          ranAt: new Date().toLocaleTimeString(),
        },
      }));
    }
  };

  const runBatchSmokeTest = async () => {
    setBatchRunning(true);
    const smokeNames = ['bifrost_status', 'video_engine_registry', 'pipeline_registry_snapshot'];
    for (const name of smokeNames) {
      const spec = tools.find((t) => t.name === name);
      if (spec) {
        await runMcpTool(spec, spec.defaultArgs || {});
      }
    }
    setBatchRunning(false);
  };

  const checkSpaceHealth = async (spaceId: string) => {
    setSpaceHealth((prev) => ({ ...prev, [spaceId]: { loading: true } }));
    try {
      const res = await fetch('/api/hf/hub', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'ping', spaceId }),
      });
      const data = await res.json();
      setSpaceHealth((prev) => ({
        ...prev,
        [spaceId]: {
          loading: false,
          stage: data.stage || 'UNKNOWN',
          reachable: Boolean(data.reachable),
          sdk: data.sdk,
        },
      }));
    } catch {
      setSpaceHealth((prev) => ({
        ...prev,
        [spaceId]: { loading: false, stage: 'UNREACHABLE', reachable: false },
      }));
    }
  };

  const toggleSse = () => {
    if (sseConnected) {
      sseRef.current?.close();
      sseRef.current = null;
      setSseConnected(false);
      setSseNotice(null);
      return;
    }
    setSseNotice(null);
    const es = new EventSource('/api/v10/stream', { withCredentials: true });
    sseRef.current = es;
    es.addEventListener('connected', () => {
      setSseConnected(true);
      setAuthenticated(true);
      setSseNotice('Connected to live event stream.');
    });
    es.addEventListener('bifrost', (ev) => {
      try {
        const parsed = JSON.parse((ev as MessageEvent).data) as BiFrostEvent;
        setBifrostEvents((prev) => [parsed, ...prev].slice(0, 30));
      } catch {
        // ignore malformed event
      }
    });
    es.onerror = () => {
      es.close();
      sseRef.current = null;
      setSseConnected(false);
      setSseNotice('Sign in on JWT & Auth to attach the authenticated live event stream.');
    };
  };

  const runAdapterProbe = async () => {
    setProbeBusy(true);
    setProbeOutput(null);
    try {
      const res = await fetch('/api/v10/bifrost', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify({ prompt: 'Confirm active open-weight adapter route.' }),
      });
      const json = await res.json();
      setProbeOutput(JSON.stringify(json, null, 2));
      const snapRes = await fetch('/api/v10/bifrost', { credentials: 'include' });
      if (snapRes.ok) {
        const snap = await snapRes.json();
        if (Array.isArray(snap.events)) setBifrostEvents(snap.events);
      }
    } catch (err) {
      setProbeOutput(err instanceof Error ? err.message : 'Probe failed.');
    } finally {
      setProbeBusy(false);
    }
  };

  const handleSelectModel = (model: OpenWeightModelSpec) => {
    if (model.category === 'text') updatePrefs({ textModelId: model.id });
    else if (model.category === 'image') updatePrefs({ imageModelId: model.id });
    else if (model.category === 'video') {
      updatePrefs({ videoModelId: model.id });
      setLabEngineId(model.id);
    } else updatePrefs({ audioModelId: model.id });
  };

  const handleEnhanceLabPrompt = async () => {
    if (!labPrompt.trim()) return;
    setLabEnhancing(true);
    setLabError(null);
    try {
      const cam = CAMERA_MOTION_PRESETS.find((c) => c.id === labCameraId);
      const lut = LUT_GRADE_PRESETS.find((l) => l.id === labLutId);
      const res = await fetch('/api/gemini/enhance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: `${labPrompt.trim()}. Camera: ${cam?.promptCue || ''}. Color: ${lut?.promptCue || ''}`,
          mediaType: 'video',
          modelId: prefs.textModelId,
        }),
      });
      const data = await res.json();
      if (data.enhancedPrompt) {
        setLabPrompt(data.enhancedPrompt);
      }
    } catch {
      setLabError('Could not enhance prompt right now.');
    } finally {
      setLabEnhancing(false);
    }
  };

  const handleRefImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setLabError('Please choose an image file (PNG, JPG, or WebP).');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setLabRefImage(reader.result);
        setLabError(null);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleGenerateFreeVideo = async () => {
    if (!labPrompt.trim()) {
      setLabError('Enter a scene description to generate a free video.');
      return;
    }
    setLabBusy(true);
    setLabError(null);
    setLabNotice(null);
    setLabPublished(false);
    setLabResultMeta(null);
    if (labVideoUrl.startsWith('blob:')) {
      URL.revokeObjectURL(labVideoUrl);
    }
    setLabVideoUrl('');
    setLabKeyframes([]);

    try {
      const camera = CAMERA_MOTION_PRESETS.find((c) => c.id === labCameraId) || CAMERA_MOTION_PRESETS[0];
      const lut = LUT_GRADE_PRESETS.find((l) => l.id === labLutId) || LUT_GRADE_PRESETS[0];

      if (tryHfGradio && !labRefImage) {
        setLabStage('Calling free Hugging Face Gradio Space for real clip…');
        try {
          const hfRes = await fetch('/api/video/hf-clip', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              modelId: labEngineId,
              prompt: `${labPrompt.trim()}, ${lut.promptCue}`,
            }),
          });
          const hfData = (await hfRes.json()) as {
            ok?: boolean;
            videoUrl?: string;
            provider?: string;
            spaceId?: string;
            error?: string;
          };
          if (hfRes.ok && hfData.ok && typeof hfData.videoUrl === 'string' && hfData.videoUrl.startsWith('https://')) {
            const ext: 'mp4' | 'webm' = /\.webm(\?|$)/i.test(hfData.videoUrl) ? 'webm' : 'mp4';
            setLabVideoUrl(hfData.videoUrl);
            setLabProviderInfo(hfData.provider || hfData.spaceId || labEngineId);
            setLabResultMeta({
              extension: ext,
              mimeType: ext === 'mp4' ? 'video/mp4' : 'video/webm',
              bytes: 0,
              hasAudio: false,
              source: 'hf-gradio',
            });
            setLabStage(`Real ${ext.toUpperCase()} clip ready from Hugging Face Space.`);
            return;
          }
          if (hfData.error) {
            setLabNotice(hfData.error);
          }
        } catch {
          setLabNotice('HF Gradio Space unreachable right now. Falling back to dual-keyframe interpolation.');
        }
      }

      setLabStage('Generating zero-key opening and climax keyframes…');
      const genRes = await fetch('/api/video/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: `${labPrompt.trim()}, ${lut.promptCue}`,
          negativePrompt: labNegative,
          aspectRatio: labAspectRatio,
          duration: `${labDurationSec}s`,
          style: lut.label,
          cameraMotion: camera.label,
          lutPreset: lut.id,
          modelId: labEngineId,
          referenceImageUrl: labRefImage || undefined,
        }),
      });
      const genData = await genRes.json();
      if (!genRes.ok) {
        throw new Error(genData.error || 'Video keyframe request failed.');
      }

      const frames: string[] = Array.isArray(genData.keyframes) ? genData.keyframes : [];
      setLabKeyframes(frames);
      setLabProviderInfo(
        `${genData.provider || labEngineId}${genData.fallbackUsed ? ' (fallback active)' : ''}`
      );

      setLabStage('Encoding 30fps video with frame interpolation and audio…');
      const synthResult = await createSyntheticVideoResult(
        labPrompt.trim(),
        lut.label,
        camera.label,
        labDurationSec,
        labAspectRatio,
        Math.floor(Math.random() * 6),
        {
          cssFilter: lut.cssFilter,
          overlayOpacity: lut.overlayOpacity,
          vignetteOpacity: lut.vignetteOpacity,
          engineLabel: labEngineId,
          exportFormat,
          interpolationMode,
          includeAudio,
          audioMood,
        },
        frames
      );
      if (!synthResult || !synthResult.url) {
        throw new Error('Browser video encoder returned an empty clip.');
      }
      setLabVideoUrl(synthResult.url);
      setLabResultMeta({
        extension: synthResult.extension,
        mimeType: synthResult.mimeType,
        bytes: synthResult.bytes,
        hasAudio: synthResult.hasAudio,
        source: 'local-synth',
      });
      setLabStage(`Ready to play or download ${synthResult.extension.toUpperCase()}.`);
    } catch (err) {
      setLabError(err instanceof Error ? err.message : 'Free video synthesis failed.');
      setLabStage('');
    } finally {
      setLabBusy(false);
    }
  };

  const handlePublishLabVideo = () => {
    if (!labVideoUrl || !onPublishVideo) return;
    const camera = CAMERA_MOTION_PRESETS.find((c) => c.id === labCameraId) || CAMERA_MOTION_PRESETS[0];
    const lut = LUT_GRADE_PRESETS.find((l) => l.id === labLutId) || LUT_GRADE_PRESETS[0];
    const newItem: MediaItem = {
      id: Date.now(),
      prompt: labPrompt.trim(),
      negativePrompt: labNegative,
      tags: ['video', 'free-ai', labEngineId],
      likes: '1',
      numericLikes: 1,
      hue: Math.floor(Math.random() * 6),
      mediaType: 'video',
      checkpoint: labEngineId,
      aspectRatio: labAspectRatio,
      createdAt: 'Just now',
      resolution: labAspectRatio === '9:16' ? '540x960' : '960x540',
      duration: `${labDurationSec}s`,
      videoUrl: labVideoUrl,
      imageUrl: labKeyframes[0] || undefined,
      style: `${lut.label} / ${camera.label}`,
    };
    onPublishVideo(newItem);
    setLabPublished(true);
  };

  const loadWorkflowIntoLab = (wf: VideoWorkflowTemplate) => {
    setLabEngineId(wf.recommendedEngineId);
    setLabCameraId(wf.recommendedCameraId);
    setLabLutId(wf.recommendedLutId);
    setLabPrompt(wf.samplePrompt);
    updatePrefs({ videoModelId: wf.recommendedEngineId });
    setActiveTab('video-lab');
  };

  const isSelectedModel = (m: OpenWeightModelSpec) => {
    if (m.category === 'text') return prefs.textModelId === m.id;
    if (m.category === 'image') return prefs.imageModelId === m.id;
    if (m.category === 'video') return prefs.videoModelId === m.id;
    return prefs.audioModelId === m.id;
  };

  const buildCurl = (tool: McpToolItem) => {
    const rawArgs = (toolArgsDraft[tool.name] || JSON.stringify(tool.defaultArgs || {})).replace(
      /\s+/g,
      ' '
    );
    return `curl -X POST /api/v10/mcp -H "Content-Type: application/json" -H "Authorization: Bearer <TOKEN>" -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"${tool.name}","arguments":${rawArgs}}}'`;
  };

  const tabs: Array<{ id: DashboardTab; label: string; count?: number; icon: typeof Wrench }> = [
    { id: 'tools', label: t.registry.tabTools, count: tools.length, icon: Wrench },
    { id: 'video-engines', label: t.registry.tabVideoEngines, count: videoEngines.length, icon: Film },
    { id: 'models', label: t.registry.tabModels, count: models.length, icon: Layers },
    { id: 'providers', label: t.registry.tabProviders, count: providers.length, icon: Server },
    { id: 'workflows', label: t.registry.tabWorkflows, count: workflows.length, icon: Radio },
    { id: 'video-lab', label: t.registry.tabVideoLab, icon: Clapperboard },
  ];

  return (
    <div className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 py-8 space-y-6">
      {/* Top Header Strip */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-5 border-b border-[#1f1f2d]">
        <div className="space-y-1.5 max-w-2xl">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
            {t.registry.title}
          </h1>
          <p className="text-sm text-[#9494a8] leading-relaxed">
            {t.registry.subtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {!authenticated && onOpenJwtAuth && (
            <button
              type="button"
              onClick={onOpenJwtAuth}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#161622] border border-[#2a2a3f] text-xs font-semibold text-white hover:border-[#7b5cff] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <KeyRound className="w-3.5 h-3.5 text-[#e23be2]" />
              <span>{t.registry.signInLive}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => void loadRegistries()}
            disabled={loadingRegistry}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#161622] border border-[#2a2a3f] text-xs font-semibold text-[#e4e4ef] hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingRegistry ? 'animate-spin' : ''}`} />
            <span>{t.registry.refresh}</span>
          </button>
        </div>
      </div>

      {/* Summary Strip (clean unboxed typographic counters, tabular-nums) */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-x-6 gap-y-3 py-1 border-b border-[#1f1f2d] pb-5">
        <div>
          <div className="text-xs text-[#9494a8]">MCP tools</div>
          <div className="text-xl font-bold text-white tabular-nums mt-0.5">{tools.length}</div>
        </div>
        <div>
          <div className="text-xs text-[#9494a8]">Video engines</div>
          <div className="text-xl font-bold text-white tabular-nums mt-0.5">{videoEngines.length}</div>
        </div>
        <div>
          <div className="text-xs text-[#9494a8]">Open models</div>
          <div className="text-xl font-bold text-white tabular-nums mt-0.5">{models.length}</div>
        </div>
        <div>
          <div className="text-xs text-[#9494a8]">Adapters</div>
          <div className="text-xl font-bold text-white tabular-nums mt-0.5">{providers.length}</div>
        </div>
        <div>
          <div className="text-xs text-[#9494a8]">Session status</div>
          <div
            className={`text-sm font-semibold mt-1.5 ${
              authenticated ? 'text-emerald-400' : 'text-amber-300'
            }`}
          >
            {authenticated ? 'Verified JWT' : 'Read-only preview'}
          </div>
        </div>
        <div>
          <div className="text-xs text-[#9494a8]">Commercial API cost</div>
          <div className="text-xl font-bold text-emerald-400 tabular-nums mt-0.5">$0</div>
        </div>
      </div>

      {registryError && (
        <div className="px-4 py-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-xs text-rose-200 flex items-center justify-between gap-3">
          <span>{registryError}</span>
          <button
            type="button"
            onClick={() => void loadRegistries()}
            className="underline font-semibold whitespace-nowrap shrink-0 cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      {/* Primary Section Navigation */}
      <div className="flex items-center gap-1.5 overflow-x-auto border-b border-[#1f1f2d]">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => selectDashboardTab(tab.id)}
              className={`relative inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                active
                  ? 'text-white'
                  : 'text-[#9494a8] hover:text-white'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
              {typeof tab.count === 'number' && (
                <span className="text-[11px] font-mono tabular-nums text-[#7b7b94]">
                  {tab.count}
                </span>
              )}
              {active && (
                <motion.span
                  layoutId="mcpDashboardActiveTab"
                  transition={TAB_INDICATOR_SPRING}
                  className="absolute inset-x-0 bottom-0 h-0.5 bg-[#e23be2]"
                />
              )}
            </button>
          );
        })}
      </div>

      <AnimatedTabPanel tabKey={activeTab} direction={tabDirection} distancePx={20}>
      {/* TAB 1: MCP Tools Registry */}
      {activeTab === 'tools' && (
        <div className="space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[#111118] border border-[#1f1f2d]">
              {TOOL_CATEGORIES.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setToolCategory(cat.id)}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    toolCategory === cat.id
                      ? 'bg-[#202030] text-white'
                      : 'text-[#9494a8] hover:text-white'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 sm:flex-none sm:w-64">
                <Search className="w-3.5 h-3.5 text-[#9494a8] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={toolSearch}
                  onChange={(e) => setToolSearch(e.target.value)}
                  placeholder="Filter tools or scopes…"
                  className="w-full pl-9 pr-3 py-2 rounded-lg bg-[#111118] border border-[#232334] text-xs text-white placeholder-[#6d6d85] focus:outline-none focus:border-[#7b5cff]"
                />
              </div>
              <button
                type="button"
                onClick={() => void runBatchSmokeTest()}
                disabled={batchRunning || tools.length === 0}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#7b5cff] hover:bg-[#6a4bee] text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
              >
                {batchRunning ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Play className="w-3.5 h-3.5" />
                )}
                <span>{t.registry.runSmokeTest}</span>
              </button>
            </div>
          </div>

          {!authenticated && (
            <div className="px-4 py-2.5 rounded-lg bg-[#14141f] border border-[#262636] text-xs text-[#c6c6d8] flex flex-wrap items-center justify-between gap-2">
              <span>
                Tool definitions are publicly browsable. Executing live JSON-RPC calls requires a verified JWT cookie session or scoped Bearer token.
              </span>
              {onOpenJwtAuth && (
                <button
                  type="button"
                  onClick={onOpenJwtAuth}
                  className="text-[#e23be2] hover:text-white font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Open JWT &amp; Auth
                </button>
              )}
            </div>
          )}

          {loadingRegistry ? (
            <div className="divide-y divide-[#1f1f2d] border-y border-[#1f1f2d]">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="h-14 bg-[#111118]/60 animate-pulse" />
              ))}
            </div>
          ) : filteredTools.length === 0 ? (
            <div className="py-12 text-center border border-dashed border-[#262636] rounded-lg space-y-2">
              <p className="text-sm text-[#c6c6d8]">No registered tools match your current filter.</p>
              <button
                type="button"
                onClick={() => {
                  setToolSearch('');
                  setToolCategory('all');
                }}
                className="text-xs font-semibold text-[#e23be2] hover:text-white cursor-pointer"
              >
                Reset filters
              </button>
            </div>
          ) : (
            <div className="border-t border-[#1f1f2d] divide-y divide-[#1f1f2d]">
              {filteredTools.map((tool) => {
                const isExpanded = expandedTool === tool.name;
                const res = toolResults[tool.name];
                const curl = buildCurl(tool);
                return (
                  <div key={tool.name} className="bg-[#0d0d14] hover:bg-[#11111a] transition-colors">
                    <div className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => setExpandedTool(isExpanded ? null : tool.name)}
                        className="flex items-start gap-2.5 text-left min-w-0 flex-1 cursor-pointer"
                      >
                        {isExpanded ? (
                          <ChevronDown className="w-4 h-4 text-[#9494a8] mt-0.5 shrink-0" />
                        ) : (
                          <ChevronRight className="w-4 h-4 text-[#9494a8] mt-0.5 shrink-0" />
                        )}
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                            <span className="font-mono text-sm font-semibold text-white">
                              {tool.name}
                            </span>
                            <span className="text-xs text-[#7b7b94]">
                              {tool.category} · scope {tool.requiredScope}
                            </span>
                          </div>
                          <p className="text-xs text-[#9494a8] leading-relaxed">
                            {tool.description}
                          </p>
                        </div>
                      </button>

                      <div className="flex items-center gap-3 pl-6 sm:pl-0 shrink-0">
                        {res && !res.loading && (
                          <span
                            className={`text-xs font-mono tabular-nums whitespace-nowrap ${
                              res.ok ? 'text-emerald-400' : 'text-amber-300'
                            }`}
                          >
                            {res.ok ? 'OK' : `HTTP ${res.statusCode ?? 'ERR'}`}
                            {typeof res.latencyMs === 'number' ? ` · ${res.latencyMs}ms` : ''}
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => void runMcpTool(tool)}
                          disabled={res?.loading}
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#1a1a28] border border-[#2c2c44] hover:border-[#e23be2]/60 text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                        >
                          {res?.loading ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin text-[#e23be2]" />
                          ) : (
                            <Play className="w-3.5 h-3.5 text-[#e23be2]" />
                          )}
                          <span>{t.registry.runTest}</span>
                        </button>
                      </div>
                    </div>

                    {isExpanded && (
                      <div className="px-4 pb-4 pt-1 sm:pl-10 space-y-3 border-t border-[#181826]">
                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-2">
                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between text-xs text-[#9494a8]">
                              <label htmlFor={`args-${tool.name}`}>JSON arguments</label>
                              <button
                                type="button"
                                onClick={() => copyText(`curl-${tool.name}`, curl)}
                                className="inline-flex items-center gap-1 text-[#c6c6d8] hover:text-white cursor-pointer"
                              >
                                {copiedKey === `curl-${tool.name}` ? (
                                  <Check className="w-3 h-3 text-emerald-400" />
                                ) : (
                                  <Copy className="w-3 h-3" />
                                )}
                                <span>{copiedKey === `curl-${tool.name}` ? 'Copied cURL' : 'Copy cURL'}</span>
                              </button>
                            </div>
                            <textarea
                              id={`args-${tool.name}`}
                              value={toolArgsDraft[tool.name] ?? '{}'}
                              onChange={(e) =>
                                setToolArgsDraft((prev) => ({
                                  ...prev,
                                  [tool.name]: e.target.value,
                                }))
                              }
                              rows={5}
                              spellCheck={false}
                              className="w-full p-3 rounded-lg bg-[#08080c] border border-[#232334] font-mono text-xs text-[#e4e4ef] focus:outline-none focus:border-[#7b5cff]"
                            />
                          </div>

                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between text-xs text-[#9494a8]">
                              <span>Live execution response</span>
                              {res?.ranAt && (
                                <span className="font-mono tabular-nums">Last run {res.ranAt}</span>
                              )}
                            </div>
                            {res?.error && (
                              <div className="text-xs text-amber-300">{res.error}</div>
                            )}
                            <pre className="w-full p-3 rounded-lg bg-[#08080c] border border-[#232334] font-mono text-xs text-[#c6c6d8] h-[118px] overflow-auto whitespace-pre-wrap break-words">
                              {res?.loading
                                ? 'Calling POST /api/v10/mcp…'
                                : res?.output || 'Click Run Test to invoke this tool via JSON-RPC 2.0.'}
                            </pre>
                          </div>
                        </div>

                        {res?.previewImage && (
                          <div className="space-y-1.5">
                            <div className="text-xs text-[#9494a8]">Generated opening keyframe preview</div>
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={res.previewImage}
                              alt={`Keyframe generated by ${tool.name}`}
                              referrerPolicy="no-referrer"
                              className="w-full max-w-md rounded-lg border border-[#262636]"
                            />
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: Video Engines Registry */}
      {activeTab === 'video-engines' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1 p-1 rounded-lg bg-[#111118] border border-[#1f1f2d]">
              {(['all', 'T2V', 'I2V', 'Extend'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setEngineModeFilter(m)}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                    engineModeFilter === m
                      ? 'bg-[#202030] text-white'
                      : 'text-[#9494a8] hover:text-white'
                  }`}
                >
                  {m === 'all' ? 'All Modes' : m}
                </button>
              ))}
            </div>
            <span className="text-xs text-[#9494a8]">
              Active engine: <span className="text-white font-semibold">{prefs.videoModelId}</span>
            </span>
          </div>

          <div className="overflow-x-auto border-t border-[#1f1f2d]">
            <table className="w-full text-left border-collapse min-w-[760px]">
              <thead>
                <tr className="border-b border-[#1f1f2d] text-xs text-[#9494a8]">
                  <th className="py-3 pr-4 font-medium">Engine</th>
                  <th className="py-3 pr-4 font-medium">Modes</th>
                  <th className="py-3 pr-4 font-medium">Output / VRAM</th>
                  <th className="py-3 pr-4 font-medium">Zero-key path</th>
                  <th className="py-3 pr-4 font-medium">HF Space</th>
                  <th className="py-3 text-right font-medium">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1f1f2d] text-xs">
                {filteredEngines.map((eng) => {
                  const health = eng.hfSpace ? spaceHealth[eng.hfSpace] : undefined;
                  const isActive = prefs.videoModelId === eng.id;
                  return (
                    <tr key={eng.id} className="hover:bg-[#11111a] transition-colors">
                      <td className="py-3.5 pr-4 align-top">
                        <div className="font-semibold text-white">{eng.name}</div>
                        <div className="text-[#9494a8] mt-0.5">
                          {eng.family} · {eng.license}
                        </div>
                      </td>
                      <td className="py-3.5 pr-4 align-top text-[#c6c6d8] whitespace-nowrap">
                        {eng.modes.join(' / ')}
                      </td>
                      <td className="py-3.5 pr-4 align-top tabular-nums">
                        <div className="text-white">{eng.maxRes} · {eng.fps}</div>
                        <div className="text-[#9494a8] mt-0.5">{eng.minVramLocal}</div>
                      </td>
                      <td className="py-3.5 pr-4 align-top text-[#c6c6d8] max-w-xs">
                        {eng.zeroKeyPath}
                      </td>
                      <td className="py-3.5 pr-4 align-top">
                        {eng.hfSpace ? (
                          <div className="space-y-1">
                            <button
                              type="button"
                              onClick={() => void checkSpaceHealth(eng.hfSpace as string)}
                              disabled={health?.loading}
                              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#7b5cff] hover:text-white cursor-pointer whitespace-nowrap"
                            >
                              {health?.loading && <Loader2 className="w-3 h-3 animate-spin" />}
                              <span>{health?.stage || 'Check Space'}</span>
                            </button>
                            <a
                              href={`https://huggingface.co/${eng.hfRepo}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="flex items-center gap-1 text-[11px] text-[#9494a8] hover:text-white"
                            >
                              <span>hf.co</span>
                              <ExternalLink className="w-2.5 h-2.5" />
                            </a>
                          </div>
                        ) : (
                          <span className="text-[#9494a8]">Local only</span>
                        )}
                      </td>
                      <td className="py-3.5 text-right align-top whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              updatePrefs({ videoModelId: eng.id });
                              setLabEngineId(eng.id);
                              setActiveTab('video-lab');
                            }}
                            className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                              isActive
                                ? 'bg-[#e23be2] text-white'
                                : 'bg-[#1a1a28] border border-[#2c2c44] text-white hover:border-[#e23be2]'
                            }`}
                          >
                            {isActive ? 'Open in Lab' : 'Use Engine'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: Open-Weight Models Catalog */}
      {activeTab === 'models' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[#111118] border border-[#1f1f2d] w-fit">
            {MODEL_CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setModelCatFilter(cat.id)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                  modelCatFilter === cat.id
                    ? 'bg-[#202030] text-white'
                    : 'text-[#9494a8] hover:text-white'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-5 border-t border-[#1f1f2d] pt-5">
            {filteredModels.map((mod) => {
              const selected = isSelectedModel(mod);
              return (
                <div
                  key={mod.id}
                  className="pb-5 border-b border-[#1f1f2d] flex flex-col justify-between gap-3"
                >
                  <div className="space-y-1">
                    <div className="text-xs text-[#9494a8]">
                      {mod.category} · {mod.family} · {mod.license}
                    </div>
                    <h3 className="text-sm font-semibold text-white">{mod.name}</h3>
                    <p className="text-xs text-[#9494a8] leading-relaxed">{mod.description}</p>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <a
                      href={`https://huggingface.co/${mod.hfRepo}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-mono text-[11px] text-[#7b5cff] hover:text-white truncate max-w-[180px]"
                    >
                      <span className="truncate">{mod.hfRepo}</span>
                      <ExternalLink className="w-3 h-3 shrink-0" />
                    </a>
                    <button
                      type="button"
                      onClick={() => handleSelectModel(mod)}
                      className={`px-3 py-1.5 rounded-lg font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                        selected
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : 'bg-[#1a1a28] border border-[#2c2c44] text-white hover:border-[#7b5cff]'
                      }`}
                    >
                      {selected ? 'Active' : 'Select'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 4: Providers & BiFrost Events */}
      {activeTab === 'providers' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-[#9494a8]">
              Failover order: Zero-Key Cloud → Self-Hosted Ollama / ComfyUI → Browser Local Fallback.
            </p>
            <div className="flex flex-wrap items-center gap-2">
              {onOpenBackends && (
                <button
                  type="button"
                  onClick={onOpenBackends}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#161622] border border-[#2a2a3f] hover:border-[#7b5cff] text-xs font-semibold text-white cursor-pointer whitespace-nowrap"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5 text-[#7b5cff]" />
                  <span>{t.hub.tabBackends}</span>
                </button>
              )}
              <button
                type="button"
                onClick={toggleSse}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border text-xs font-semibold cursor-pointer whitespace-nowrap ${
                  sseConnected
                    ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                    : 'bg-[#161622] border-[#2a2a3f] text-white'
                }`}
              >
                <Radio className="w-3.5 h-3.5" />
                <span>{sseConnected ? 'Disconnect Stream' : 'Connect Live Stream'}</span>
              </button>
              <button
                type="button"
                onClick={() => void runAdapterProbe()}
                disabled={probeBusy}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#7b5cff] text-xs font-semibold text-white cursor-pointer whitespace-nowrap disabled:opacity-50"
              >
                {probeBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
                <span>Probe Adapter</span>
              </button>
            </div>
          </div>

          {sseNotice && <div className="text-xs text-amber-300">{sseNotice}</div>}
          {probeOutput && (
            <pre className="p-3 rounded-lg bg-[#08080c] border border-[#232334] font-mono text-xs text-[#c6c6d8] max-h-40 overflow-auto whitespace-pre-wrap">
              {probeOutput}
            </pre>
          )}

          <div className="overflow-x-auto border-t border-[#1f1f2d]">
            <table className="w-full text-left border-collapse min-w-[700px]">
              <thead>
                <tr className="border-b border-[#1f1f2d] text-xs text-[#9494a8]">
                  <th className="py-3 pr-4 font-medium">Priority</th>
                  <th className="py-3 pr-4 font-medium">Provider</th>
                  <th className="py-3 pr-4 font-medium">Tier</th>
                  <th className="py-3 pr-4 font-medium">Capabilities</th>
                  <th className="py-3 font-medium">Endpoint</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1f1f2d] text-xs">
                {providers.map((p) => (
                  <tr key={p.id} className="hover:bg-[#11111a]">
                    <td className="py-3 pr-4 font-mono tabular-nums text-white">{p.priorityOrder}</td>
                    <td className="py-3 pr-4">
                      <div className="font-semibold text-white">{p.name}</div>
                      <div className="text-[#9494a8] mt-0.5">{p.notes}</div>
                    </td>
                    <td className="py-3 pr-4 text-[#c6c6d8] whitespace-nowrap">{p.tier}</td>
                    <td className="py-3 pr-4 text-[#c6c6d8] whitespace-nowrap">
                      {p.capabilities.join(', ')}
                    </td>
                    <td className="py-3 font-mono text-[11px] text-[#9494a8]">{p.endpointHint}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="space-y-2">
            <h3 className="text-sm font-semibold text-white">Recent BiFrost routing events</h3>
            <div className="border-t border-[#1f1f2d] divide-y divide-[#1f1f2d]">
              {bifrostEvents.length === 0 ? (
                <div className="py-6 text-xs text-[#9494a8]">No routing events recorded yet.</div>
              ) : (
                bifrostEvents.slice(0, 15).map((ev) => (
                  <div
                    key={ev.id}
                    className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <span
                        className={`font-semibold mr-2 ${
                          ev.status === 'ok'
                            ? 'text-emerald-400'
                            : ev.status === 'fallback'
                            ? 'text-amber-300'
                            : 'text-rose-400'
                        }`}
                      >
                        {ev.status}
                      </span>
                      <span className="text-white font-medium">{ev.provider}</span>
                      <span className="text-[#9494a8] ml-2">{ev.detail}</span>
                    </div>
                    <span className="font-mono tabular-nums text-[#9494a8]">
                      {ev.latencyMs}ms
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: Workflows & Presets */}
      {activeTab === 'workflows' && (
        <div className="space-y-8">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 border-t border-[#1f1f2d] pt-5">
            {workflows.map((wf) => (
              <div
                key={wf.id}
                className="pb-6 border-b border-[#1f1f2d] flex flex-col justify-between gap-4"
              >
                <div className="space-y-2">
                  <div className="text-xs text-[#9494a8]">
                    {wf.cost} · Engine {wf.recommendedEngineId}
                  </div>
                  <h3 className="text-base font-semibold text-white">{wf.title}</h3>
                  <p className="text-xs text-[#9494a8] leading-relaxed">{wf.summary}</p>
                  <ol className="space-y-1 pt-1 text-xs text-[#c6c6d8] list-decimal list-inside">
                    {wf.steps.map((step, i) => (
                      <li key={i}>{step}</li>
                    ))}
                  </ol>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => loadWorkflowIntoLab(wf)}
                    className="px-3.5 py-2 rounded-lg bg-[#e23be2] hover:bg-[#cf2fcf] text-xs font-semibold text-white cursor-pointer whitespace-nowrap"
                  >
                    Open in Video Lab
                  </button>
                  <button
                    type="button"
                    onClick={() => copyText(`wf-${wf.id}`, wf.samplePrompt)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#161622] border border-[#2a2a3f] text-xs font-medium text-white cursor-pointer whitespace-nowrap"
                  >
                    {copiedKey === `wf-${wf.id}` ? (
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>{copiedKey === `wf-${wf.id}` ? 'Copied' : 'Copy Sample Prompt'}</span>
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            <div className="space-y-3">
              <h3 className="text-sm font-semibold text-white">Camera motion presets</h3>
              <div className="border-t border-[#1f1f2d] divide-y divide-[#1f1f2d] text-xs">
                {CAMERA_MOTION_PRESETS.map((c) => (
                  <div key={c.id} className="py-2.5 flex items-start justify-between gap-4">
                    <div>
                      <div className="font-medium text-white">{c.label}</div>
                      <div className="text-[#9494a8] mt-0.5">{c.promptCue}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setLabCameraId(c.id);
                        setActiveTab('video-lab');
                      }}
                      className="text-[#7b5cff] hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Apply
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-3">
              <h3 className="text-sm font-semibold text-white">Color grade / LUT presets</h3>
              <div className="border-t border-[#1f1f2d] divide-y divide-[#1f1f2d] text-xs">
                {LUT_GRADE_PRESETS.map((l) => (
                  <div key={l.id} className="py-2.5 flex items-start justify-between gap-4">
                    <div>
                      <div className="font-medium text-white">{l.label}</div>
                      <div className="text-[#9494a8] mt-0.5">{l.promptCue}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setLabLutId(l.id);
                        setActiveTab('video-lab');
                      }}
                      className="text-[#7b5cff] hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Apply
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 6: Free AI Video Lab */}
      {activeTab === 'video-lab' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 border-t border-[#1f1f2d] pt-6">
          <div className="lg:col-span-6 space-y-4">
            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <label htmlFor="labPrompt" className="text-xs font-semibold text-white">
                  Scene description
                </label>
                <button
                  type="button"
                  onClick={() => void handleEnhanceLabPrompt()}
                  disabled={labEnhancing}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#e23be2] hover:text-white cursor-pointer disabled:opacity-50"
                >
                  {labEnhancing ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : (
                    <Sparkles className="w-3 h-3" />
                  )}
                  <span>{t.registry.enhancePrompt}</span>
                </button>
              </div>
              <textarea
                id="labPrompt"
                value={labPrompt}
                onChange={(e) => setLabPrompt(e.target.value)}
                rows={4}
                className="w-full p-3 rounded-lg bg-[#111118] border border-[#262636] text-sm text-white placeholder-[#6d6d85] focus:outline-none focus:border-[#e23be2]"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="labNeg" className="text-xs font-medium text-[#c6c6d8]">
                Negative prompt
              </label>
              <input
                id="labNeg"
                type="text"
                value={labNegative}
                onChange={(e) => setLabNegative(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#111118] border border-[#262636] text-xs text-white focus:outline-none focus:border-[#7b5cff]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label htmlFor="labEngine" className="text-xs font-medium text-[#c6c6d8]">
                  Open-weight video engine
                </label>
                <select
                  id="labEngine"
                  value={labEngineId}
                  onChange={(e) => setLabEngineId(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-[#111118] border border-[#262636] text-xs text-white"
                >
                  {videoEngines.map((eng) => (
                    <option key={eng.id} value={eng.id}>
                      {eng.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label htmlFor="labCamera" className="text-xs font-medium text-[#c6c6d8]">
                  Camera movement
                </label>
                <select
                  id="labCamera"
                  value={labCameraId}
                  onChange={(e) => setLabCameraId(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-[#111118] border border-[#262636] text-xs text-white"
                >
                  {CAMERA_MOTION_PRESETS.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label htmlFor="labLut" className="text-xs font-medium text-[#c6c6d8]">
                  Color grade
                </label>
                <select
                  id="labLut"
                  value={labLutId}
                  onChange={(e) => setLabLutId(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-[#111118] border border-[#262636] text-xs text-white"
                >
                  {LUT_GRADE_PRESETS.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <span className="block text-xs font-medium text-[#c6c6d8]">Aspect ratio &amp; length</span>
                <div className="flex items-center gap-2">
                  {(['16:9', '9:16'] as const).map((ratio) => (
                    <button
                      key={ratio}
                      type="button"
                      onClick={() => setLabAspectRatio(ratio)}
                      className={`px-3 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
                        labAspectRatio === ratio
                          ? 'bg-[#202030] text-white border border-[#7b5cff]'
                          : 'bg-[#111118] text-[#9494a8] border border-[#262636]'
                      }`}
                    >
                      {ratio}
                    </button>
                  ))}
                  <select
                    value={labDurationSec}
                    onChange={(e) => setLabDurationSec(Number(e.target.value))}
                    aria-label="Duration in seconds"
                    className="flex-1 px-2 py-2 rounded-lg bg-[#111118] border border-[#262636] text-xs text-white tabular-nums"
                  >
                    <option value={3}>3s</option>
                    <option value={5}>5s</option>
                    <option value={7}>7s</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Interpolation, Audio, Export Container & HF Gradio controls */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 border-t border-[#1f1f2d]">
              <div className="space-y-1">
                <label htmlFor="labInterp" className="text-xs font-medium text-[#c6c6d8]">
                  Frame interpolation
                </label>
                <select
                  id="labInterp"
                  value={interpolationMode}
                  onChange={(e) => setInterpolationMode(e.target.value as InterpolationMode)}
                  className="w-full px-3 py-2 rounded-lg bg-[#111118] border border-[#262636] text-xs text-white"
                >
                  <option value="smooth-morph">Smooth morph (optical ease)</option>
                  <option value="directional-blend">Directional blend wipe</option>
                  <option value="ken-burns">Ken Burns cut + dissolve</option>
                </select>
              </div>

              <div className="space-y-1">
                <label htmlFor="labFormat" className="text-xs font-medium text-[#c6c6d8]">
                  Export format
                </label>
                <select
                  id="labFormat"
                  value={exportFormat}
                  onChange={(e) => setExportFormat(e.target.value as VideoExportFormat)}
                  className="w-full px-3 py-2 rounded-lg bg-[#111118] border border-[#262636] text-xs text-white"
                >
                  {supportedFormats.map((fmt) => (
                    <option key={fmt.id} value={fmt.id}>
                      {fmt.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-2.5 pt-1">
              <label className="flex items-center gap-2.5 text-xs text-[#e4e4ef] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={tryHfGradio}
                  onChange={(e) => setTryHfGradio(e.target.checked)}
                  className="rounded border-[#3a3a52] bg-[#111118] accent-[#e23be2]"
                />
                <span>{t.registry.tryHfSpace}</span>
              </label>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="flex items-center gap-2.5 text-xs text-[#e4e4ef] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={includeAudio}
                    onChange={(e) => setIncludeAudio(e.target.checked)}
                    className="rounded border-[#3a3a52] bg-[#111118] accent-[#7b5cff]"
                  />
                  <Volume2 className="w-3.5 h-3.5 text-[#7b5cff]" />
                  <span>{t.registry.includeAudio}</span>
                </label>

                {includeAudio && (
                  <select
                    value={audioMood}
                    onChange={(e) => setAudioMood(e.target.value as 'ambient' | 'warm' | 'pulse')}
                    aria-label="Audio mood"
                    className="px-2.5 py-1 rounded-lg bg-[#111118] border border-[#262636] text-xs text-white"
                  >
                    <option value="ambient">Ambient pad</option>
                    <option value="warm">Warm harmonic</option>
                    <option value="pulse">Cinema pulse</option>
                  </select>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <label className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-[#111118] border border-[#262636] text-xs text-[#c6c6d8] hover:text-white cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                <span>{labRefImage ? 'Reference frame loaded' : 'Optional I2V image'}</span>
                <input type="file" accept="image/*" onChange={handleRefImageUpload} className="hidden" />
              </label>
              {labRefImage && (
                <button
                  type="button"
                  onClick={() => setLabRefImage('')}
                  className="text-xs text-[#9494a8] hover:text-white cursor-pointer"
                >
                  Clear image
                </button>
              )}
            </div>

            {labNotice && (
              <div className="px-3.5 py-2.5 rounded-lg bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200">
                {labNotice}
              </div>
            )}

            {labError && (
              <div className="px-3.5 py-2.5 rounded-lg bg-rose-500/10 border border-rose-500/30 text-xs text-rose-200">
                {labError}
              </div>
            )}

            <button
              type="button"
              onClick={() => void handleGenerateFreeVideo()}
              disabled={labBusy}
              className="w-full py-3 rounded-lg bg-[#e23be2] hover:bg-[#cf2fcf] text-sm font-semibold text-white transition-colors cursor-pointer disabled:opacity-50 inline-flex items-center justify-center gap-2"
            >
              {labBusy ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>{labStage || 'Generating free video…'}</span>
                </>
              ) : (
                <>
                  <Clapperboard className="w-4 h-4" />
                  <span>{t.registry.generateVideo}</span>
                </>
              )}
            </button>
          </div>

          <div className="lg:col-span-6 space-y-4">
            <div className="aspect-video w-full rounded-xl bg-[#08080c] border border-[#1f1f2d] overflow-hidden flex items-center justify-center">
              {labVideoUrl ? (
                <video
                  src={labVideoUrl}
                  controls
                  autoPlay
                  loop
                  playsInline
                  className="w-full h-full object-contain bg-black"
                />
              ) : (
                <div className="text-center px-6 space-y-1.5">
                  <Film className="w-8 h-8 text-[#3f3f58] mx-auto" />
                  <p className="text-sm text-[#c6c6d8]">
                    {labBusy ? labStage : 'Your generated video preview appears here.'}
                  </p>
                  <p className="text-xs text-[#9494a8]">
                    HF Gradio real clips with automatic dual-keyframe interpolation, audio, and MP4/WebM export.
                  </p>
                </div>
              )}
            </div>

            {(labProviderInfo || labResultMeta) && (
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#9494a8]">
                {labProviderInfo && (
                  <span>
                    Source <span className="text-white">{labProviderInfo}</span>
                  </span>
                )}
                {labResultMeta && (
                  <span className="font-mono tabular-nums text-[#c6c6d8]">
                    · {labResultMeta.extension.toUpperCase()}
                    {labResultMeta.bytes > 0 ? ` · ${formatBytes(labResultMeta.bytes)}` : ''}
                    {labResultMeta.hasAudio ? ' · Audio' : ' · Silent'}
                  </span>
                )}
              </div>
            )}

            {labKeyframes.length > 0 && (
              <div className="grid grid-cols-2 gap-3">
                {labKeyframes.map((frame, i) => (
                  <div key={i} className="space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] text-[#9494a8]">
                      <span>{i === 0 ? 'Opening keyframe' : 'Climax keyframe'}</span>
                      <a
                        href={frame}
                        download={`frame-${i === 0 ? 'opening' : 'climax'}-${labEngineId}.png`}
                        className="inline-flex items-center gap-1 text-[#c6c6d8] hover:text-white"
                      >
                        <ImageDown className="w-3 h-3" />
                        <span>PNG</span>
                      </a>
                    </div>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={frame}
                      alt={i === 0 ? 'Opening keyframe' : 'Climax keyframe'}
                      referrerPolicy="no-referrer"
                      className="w-full rounded-lg border border-[#1f1f2d] aspect-video object-cover"
                    />
                  </div>
                ))}
              </div>
            )}

            {labVideoUrl && (
              <div className="flex flex-wrap items-center gap-2">
                <a
                  href={labVideoUrl}
                  download={`free-ai-video-${labEngineId}.${labResultMeta?.extension || 'webm'}`}
                  target={labResultMeta?.source === 'hf-gradio' ? '_blank' : undefined}
                  rel={labResultMeta?.source === 'hf-gradio' ? 'noopener noreferrer' : undefined}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#1a1a28] border border-[#2c2c44] hover:border-[#7b5cff] text-xs font-semibold text-white whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>
                    {t.registry.downloadVideo} ({(labResultMeta?.extension || 'webm').toUpperCase()})
                  </span>
                </a>
                {labKeyframes[0] && (
                  <a
                    href={labKeyframes[0]}
                    download={`frame-opening-${labEngineId}.png`}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#161622] border border-[#2a2a3f] hover:border-[#7b5cff] text-xs font-medium text-[#e4e4ef] whitespace-nowrap"
                  >
                    <ImageDown className="w-3.5 h-3.5" />
                    <span>Opening PNG</span>
                  </a>
                )}
                {labKeyframes[1] && (
                  <a
                    href={labKeyframes[1]}
                    download={`frame-climax-${labEngineId}.png`}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#161622] border border-[#2a2a3f] hover:border-[#7b5cff] text-xs font-medium text-[#e4e4ef] whitespace-nowrap"
                  >
                    <ImageDown className="w-3.5 h-3.5" />
                    <span>Climax PNG</span>
                  </a>
                )}
                {onPublishVideo && (
                  <button
                    type="button"
                    onClick={handlePublishLabVideo}
                    disabled={labPublished}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#7b5cff] text-xs font-semibold text-white cursor-pointer disabled:opacity-60 whitespace-nowrap"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>{labPublished ? 'Saved to Gallery' : t.registry.saveToGallery}</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}
      </AnimatedTabPanel>
    </div>
  );
}
