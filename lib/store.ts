'use client';

import { create } from 'zustand';
import type { CameraTrajectoryId, CinemaLutId } from './webcodecs-engine';
import type { SfxPresetId } from './audio-engine';
import type { VoiceEmotion } from '@/workers/audio.worker';
import type { VoiceProfileId } from './models-registry';
import { TURNKEY_PROJECT_TEMPLATES } from './turnkeyProjects';

export interface CastCharacter {
  id: string;
  name: string;
  role: string;
  lockedSeed: number;
  stylePrompt: string;
  voiceProfileId: VoiceProfileId;
  cloudLoraId: string;
  civitaiModelId?: string;
  civitaiVersionId?: string;
  loraTriggerWords?: string;
  referenceImages: string[]; // data URLs
}

export function parseCivitaiRefInput(raw: string): { modelId: string; versionId: string } {
  const trimmed = raw.trim();
  if (!trimmed) return { modelId: '', versionId: '' };

  // Plain numeric or slug ID
  if (/^[a-zA-Z0-9._-]+$/.test(trimmed)) {
    return { modelId: trimmed.slice(0, 64), versionId: '' };
  }

  // Safely parse URL locally without fetching external resources
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return { modelId: '', versionId: '' };
    }
    const match = parsed.pathname.match(/\/models\/(\d+)/);
    const modelId = match ? match[1].slice(0, 32) : '';
    const rawVersion = parsed.searchParams.get('modelVersionId') || '';
    const versionId = /^\d+$/.test(rawVersion) ? rawVersion.slice(0, 32) : '';
    return { modelId, versionId };
  } catch {
    return { modelId: '', versionId: '' };
  }
}

export interface StudioShot {
  id: string;
  title: string;
  prompt: string;
  seed: number;
  durationSec: number;
  cameraCurve: CameraTrajectoryId;
  focalLengthMm: 24 | 35 | 50 | 85;
  lutId: CinemaLutId;
  extendFromPrevious: boolean;
  characterId?: string;
  voiceoverText: string;
  voiceProfileId: VoiceProfileId;
  voiceEmotion: VoiceEmotion;
  voiceSpeed: number;
  voicePitch: number;
  sfxPreset: SfxPresetId;
  motionTransferName?: string;
  motionTransferUrl?: string;
  keyframeDataUrl?: string;
  lastFrameDataUrl?: string;
  depthMapDataUrl?: string;
  audioWavDataUrl?: string;
  lipSyncEnvelope: number[];
  renderedFramesCount: number;
  engineUsed?: 'webgpu-onnx' | 'procedural-fallback' | 'cloud-master';
  cloudMasterUrl?: string;
  status: 'idle' | 'rendering' | 'ready' | 'error';
  errorMessage?: string;
}

export interface StudioProjectState {
  projectTitle: string;
  aspectRatio: '16:9' | '9:16';
  activeResolution: string;
  exportFormat: 'mp4' | 'webm';
  upscale1080p: boolean;
  filmGrain: number;
  autoDownloadModels: boolean;
  autoMemoryCleanup: boolean;
  activeShotId: string;
  shots: StudioShot[];
  characters: CastCharacter[];
  isRenderingLocal: boolean;
  isRenderingCloud: boolean;
  renderProgressPct: number;
  renderStatusText: string;
  vramUsedMb: number;
  oomNotice: string | null;
  compareMode: boolean;
  showDepthView: boolean;
  lastSavedAt: number | null;
  activeTemplateId?: string;
}

interface StudioActions {
  setProjectTitle: (title: string) => void;
  setAspectRatio: (ratio: '16:9' | '9:16') => void;
  setActiveResolution: (resolution: string) => void;
  setExportFormat: (fmt: 'mp4' | 'webm') => void;
  setUpscale1080p: (val: boolean) => void;
  setFilmGrain: (val: number) => void;
  setAutoDownloadModels: (val: boolean) => void;
  setAutoMemoryCleanup: (val: boolean) => void;
  setActiveShotId: (id: string) => void;
  setCompareMode: (val: boolean) => void;
  setShowDepthView: (val: boolean) => void;
  setTelemetry: (patch: Partial<Pick<StudioProjectState, 'isRenderingLocal' | 'isRenderingCloud' | 'renderProgressPct' | 'renderStatusText' | 'vramUsedMb' | 'oomNotice'>>) => void;

  addShot: (partial?: Partial<StudioShot>) => void;
  updateShot: (id: string, patch: Partial<StudioShot>) => void;
  deleteShot: (id: string) => void;
  duplicateShot: (id: string) => void;
  moveShot: (id: string, direction: 'left' | 'right') => void;
  reorderShots: (fromIndex: number, toIndex: number) => void;

  addCharacter: (char: Omit<CastCharacter, 'id'>) => void;
  updateCharacter: (id: string, patch: Partial<CastCharacter>) => void;
  deleteCharacter: (id: string) => void;

  loadStoryboardFromBase64: (base64Payload: string) => boolean;
  exportProjectJson: () => string;
  importProjectJson: (rawJson: string) => { ok: true; shotsCount: number } | { ok: false; error: string };
  loadTurnkeyTemplate: (templateId: string) => boolean;
  hydrateFromIndexedDb: () => Promise<void>;
  persistToIndexedDb: () => Promise<void>;
}

const IDB_NAME = 'studio_vidgen_pro_db_v1';
const IDB_STORE = 'project_state';
const IDB_KEY = 'active_project';

function createInitialShots(): StudioShot[] {
  return [
    {
      id: 'shot-1',
      title: 'Establishing Rain Penthouse',
      prompt: 'Wide anamorphic shot of a midnight penthouse overlooking neon rain city skyline, silhouette near tall glass, golden rim light, 35mm cinema grain',
      seed: 42108,
      durationSec: 4,
      cameraCurve: 'dolly-in',
      focalLengthMm: 35,
      lutId: 'imax-teal-orange',
      extendFromPrevious: false,
      characterId: 'char-1',
      voiceoverText: 'Every city remembers the storm long after the lights dim.',
      voiceProfileId: 'af_heart',
      voiceEmotion: 'dramatic',
      voiceSpeed: 0.96,
      voicePitch: 1.0,
      sfxPreset: 'rain',
      lipSyncEnvelope: [],
      renderedFramesCount: 0,
      status: 'idle',
    },
    {
      id: 'shot-2',
      title: 'Character Close Motion',
      prompt: 'Intimate push-in portrait under warm amber backlight and cool slate haze, subtle breath vapor, shallow 85mm depth of field',
      seed: 42109,
      durationSec: 4,
      cameraCurve: 'orbit-right',
      focalLengthMm: 85,
      lutId: 'kodak-2383',
      extendFromPrevious: true,
      characterId: 'char-1',
      voiceoverText: 'Hold the frame. Listen to the quiet right before dawn.',
      voiceProfileId: 'af_heart',
      voiceEmotion: 'whisper',
      voiceSpeed: 0.94,
      voicePitch: 1.02,
      sfxPreset: 'sci-fi-hum',
      lipSyncEnvelope: [],
      renderedFramesCount: 0,
      status: 'idle',
    },
    {
      id: 'shot-3',
      title: 'Skyline Drone Reveal',
      prompt: 'Sweeping cyberpunk neon skyline reveal rising past wet rooftops and reflective glass towers, violet and amber fog layers',
      seed: 42110,
      durationSec: 4,
      cameraCurve: 'fpv-drone',
      focalLengthMm: 24,
      lutId: 'cyberpunk-neon',
      extendFromPrevious: true,
      voiceoverText: 'Tomorrow begins at first light.',
      voiceProfileId: 'am_adam',
      voiceEmotion: 'neutral',
      voiceSpeed: 1.0,
      voicePitch: 0.88,
      sfxPreset: 'cinematic-riser',
      lipSyncEnvelope: [],
      renderedFramesCount: 0,
      status: 'idle',
    },
  ];
}

function createInitialCharacters(): CastCharacter[] {
  return [
    {
      id: 'char-1',
      name: 'Elena Vance',
      role: 'Lead Protagonist',
      lockedSeed: 42108,
      stylePrompt: 'sharp editorial portrait, wool trench coat, soft golden rim light, natural skin texture, Leica 50mm',
      voiceProfileId: 'af_heart',
      cloudLoraId: '',
      civitaiModelId: '',
      civitaiVersionId: '',
      loraTriggerWords: '',
      referenceImages: [],
    },
    {
      id: 'char-2',
      name: 'Kael Mercer',
      role: 'Narrator / Architect',
      lockedSeed: 88321,
      stylePrompt: 'structured dark collar jacket, cool teal side lighting, subtle film grain, anamorphic depth',
      voiceProfileId: 'am_adam',
      cloudLoraId: '',
      civitaiModelId: '',
      civitaiVersionId: '',
      loraTriggerWords: '',
      referenceImages: [],
    },
  ];
}

function openStudioDb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || typeof indexedDB === 'undefined') {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

let persistTimer: ReturnType<typeof setTimeout> | null = null;

function schedulePersist(get: () => StudioProjectState & StudioActions) {
  if (persistTimer) clearTimeout(persistTimer);
  persistTimer = setTimeout(() => {
    void get().persistToIndexedDb();
  }, 450);
}

const initialShots = createInitialShots();

export const useVidGenStore = create<StudioProjectState & StudioActions>((set, get) => ({
  projectTitle: 'Midnight Signal — Director Cut',
  aspectRatio: '16:9',
  activeResolution: '384x256',
  exportFormat: 'mp4',
  upscale1080p: true,
  filmGrain: 0.22,
  autoDownloadModels: false,
  autoMemoryCleanup: true,
  activeShotId: initialShots[0].id,
  shots: initialShots,
  characters: createInitialCharacters(),
  isRenderingLocal: false,
  isRenderingCloud: false,
  renderProgressPct: 0,
  renderStatusText: 'Ready · Procedural & WebGPU standby',
  vramUsedMb: 48,
  oomNotice: null,
  compareMode: false,
  showDepthView: false,
  lastSavedAt: null,
  activeTemplateId: 'midnight-signal',

  loadTurnkeyTemplate: (templateId: string) => {
    const tmpl = TURNKEY_PROJECT_TEMPLATES.find((t) => t.id === templateId);
    if (!tmpl) return false;
    set({
      projectTitle: tmpl.title,
      aspectRatio: tmpl.aspectRatio,
      filmGrain: tmpl.filmGrain,
      activeTemplateId: tmpl.id,
      shots: tmpl.shots.map((s) => ({ ...s })),
      activeShotId: tmpl.shots[0].id,
      characters: tmpl.characters.map((c) => ({ ...c })),
    });
    schedulePersist(get);
    return true;
  },

  setProjectTitle: (projectTitle) => {
    set({ projectTitle });
    schedulePersist(get);
  },
  setAspectRatio: (aspectRatio) => {
    set({ aspectRatio });
    schedulePersist(get);
  },
  setActiveResolution: (activeResolution) => set({ activeResolution }),
  setExportFormat: (exportFormat) => {
    set({ exportFormat });
    schedulePersist(get);
  },
  setUpscale1080p: (upscale1080p) => {
    set({ upscale1080p });
    schedulePersist(get);
  },
  setFilmGrain: (filmGrain) => {
    set({ filmGrain });
    schedulePersist(get);
  },
  setAutoDownloadModels: (autoDownloadModels) => {
    set({ autoDownloadModels });
    schedulePersist(get);
  },
  setAutoMemoryCleanup: (autoMemoryCleanup) => {
    set({ autoMemoryCleanup });
    schedulePersist(get);
  },
  setActiveShotId: (activeShotId) => set({ activeShotId }),
  setCompareMode: (compareMode) => set({ compareMode }),
  setShowDepthView: (showDepthView) => set({ showDepthView }),
  setTelemetry: (patch) => set(patch),

  addShot: (partial) => {
    const id = `shot-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    const nextNum = get().shots.length + 1;
    const newShot: StudioShot = {
      id,
      title: partial?.title || `Shot ${nextNum}`,
      prompt: partial?.prompt || 'Cinematic wide shot, golden rim light, slow atmospheric drift, 35mm film grain',
      seed: partial?.seed ?? Math.floor(10000 + Math.random() * 89999),
      durationSec: partial?.durationSec ?? 4,
      cameraCurve: partial?.cameraCurve ?? 'dolly-in',
      focalLengthMm: partial?.focalLengthMm ?? 35,
      lutId: partial?.lutId ?? 'imax-teal-orange',
      extendFromPrevious: partial?.extendFromPrevious ?? nextNum > 1,
      characterId: partial?.characterId,
      voiceoverText: partial?.voiceoverText ?? '',
      voiceProfileId: partial?.voiceProfileId ?? 'af_heart',
      voiceEmotion: partial?.voiceEmotion ?? 'neutral',
      voiceSpeed: partial?.voiceSpeed ?? 1.0,
      voicePitch: partial?.voicePitch ?? 1.0,
      sfxPreset: partial?.sfxPreset ?? 'none',
      lipSyncEnvelope: [],
      renderedFramesCount: 0,
      status: 'idle',
    };
    set((state) => ({
      shots: [...state.shots, newShot],
      activeShotId: id,
    }));
    schedulePersist(get);
  },

  updateShot: (id, patch) => {
    set((state) => ({
      shots: state.shots.map((s) => (s.id === id ? { ...s, ...patch } : s)),
    }));
    schedulePersist(get);
  },

  deleteShot: (id) => {
    set((state) => {
      if (state.shots.length <= 1) return state;
      const next = state.shots.filter((s) => s.id !== id);
      return {
        shots: next,
        activeShotId: state.activeShotId === id ? next[0].id : state.activeShotId,
      };
    });
    schedulePersist(get);
  },

  duplicateShot: (id) => {
    const src = get().shots.find((s) => s.id === id);
    if (!src) return;
    const dupId = `shot-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    const copy: StudioShot = {
      ...src,
      id: dupId,
      title: `${src.title} (Copy)`,
      seed: src.seed + 1,
    };
    set((state) => {
      const idx = state.shots.findIndex((s) => s.id === id);
      const next = [...state.shots];
      next.splice(idx + 1, 0, copy);
      return { shots: next, activeShotId: dupId };
    });
    schedulePersist(get);
  },

  moveShot: (id, direction) => {
    set((state) => {
      const idx = state.shots.findIndex((s) => s.id === id);
      if (idx === -1) return state;
      const target = direction === 'left' ? idx - 1 : idx + 1;
      if (target < 0 || target >= state.shots.length) return state;
      const next = [...state.shots];
      const [moved] = next.splice(idx, 1);
      next.splice(target, 0, moved);
      return { shots: next };
    });
    schedulePersist(get);
  },

  reorderShots: (fromIndex, toIndex) => {
    set((state) => {
      if (
        fromIndex === toIndex ||
        fromIndex < 0 ||
        toIndex < 0 ||
        fromIndex >= state.shots.length ||
        toIndex >= state.shots.length
      ) {
        return state;
      }
      const next = [...state.shots];
      const [moved] = next.splice(fromIndex, 1);
      next.splice(toIndex, 0, moved);
      return { shots: next };
    });
    schedulePersist(get);
  },

  addCharacter: (char) => {
    const id = `char-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    set((state) => ({
      characters: [...state.characters, { ...char, id }],
    }));
    schedulePersist(get);
  },

  updateCharacter: (id, patch) => {
    set((state) => ({
      characters: state.characters.map((c) => (c.id === id ? { ...c, ...patch } : c)),
    }));
    schedulePersist(get);
  },

  deleteCharacter: (id) => {
    set((state) => ({
      characters: state.characters.filter((c) => c.id !== id),
      shots: state.shots.map((s) => (s.characterId === id ? { ...s, characterId: undefined } : s)),
    }));
    schedulePersist(get);
  },

  loadStoryboardFromBase64: (base64Payload) => {
    try {
      const normalized = base64Payload.replace(/-/g, '+').replace(/_/g, '/');
      const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
      const jsonStr = decodeURIComponent(escape(atob(padded)));
      const parsed = JSON.parse(jsonStr) as {
        title?: string;
        aspectRatio?: '16:9' | '9:16';
        shots?: Array<{
          title?: string;
          prompt?: string;
          durationSec?: number;
          cameraCurve?: CameraTrajectoryId;
          focalLengthMm?: 24 | 35 | 50 | 85;
          lutId?: CinemaLutId;
          voiceoverText?: string;
          sfxPreset?: SfxPresetId;
        }>;
      };
      if (!parsed || !Array.isArray(parsed.shots) || parsed.shots.length === 0) {
        return false;
      }

      const validCurves = new Set<CameraTrajectoryId>([
        'static', 'dolly-in', 'dolly-out', 'orbit-left', 'orbit-right', 'fpv-drone', 'crane-up', 'handheld', 'whip-pan',
      ]);
      const validLuts = new Set<CinemaLutId>([
        'natural', 'imax-teal-orange', 'arri-log-c', 'kodak-2383', 'cyberpunk-neon',
      ]);
      const validSfx = new Set<SfxPresetId>([
        'none', 'rain', 'wind', 'sci-fi-hum', 'cinematic-riser', 'impact-hit',
      ]);

      const importedShots: StudioShot[] = parsed.shots.slice(0, 12).map((item, idx) => ({
        id: `shot-imp-${Date.now()}-${idx}`,
        title: typeof item.title === 'string' && item.title.trim() ? item.title.trim().slice(0, 64) : `Shot ${idx + 1}`,
        prompt: typeof item.prompt === 'string' ? item.prompt.slice(0, 600) : 'Cinematic scene',
        seed: 50000 + idx * 13,
        durationSec: Math.max(2, Math.min(10, Number(item.durationSec) || 4)),
        cameraCurve: item.cameraCurve && validCurves.has(item.cameraCurve) ? item.cameraCurve : 'dolly-in',
        focalLengthMm:
          item.focalLengthMm === 24 || item.focalLengthMm === 35 || item.focalLengthMm === 50 || item.focalLengthMm === 85
            ? item.focalLengthMm
            : 35,
        lutId: item.lutId && validLuts.has(item.lutId) ? item.lutId : 'imax-teal-orange',
        extendFromPrevious: idx > 0,
        voiceoverText: typeof item.voiceoverText === 'string' ? item.voiceoverText.slice(0, 320) : '',
        voiceProfileId: 'af_heart',
        voiceEmotion: 'neutral',
        voiceSpeed: 1.0,
        voicePitch: 1.0,
        sfxPreset: item.sfxPreset && validSfx.has(item.sfxPreset) ? item.sfxPreset : 'none',
        lipSyncEnvelope: [],
        renderedFramesCount: 0,
        status: 'idle',
      }));

      set({
        projectTitle: typeof parsed.title === 'string' && parsed.title.trim() ? parsed.title.trim().slice(0, 80) : 'Open-WebUI Storyboard',
        aspectRatio: parsed.aspectRatio === '9:16' ? '9:16' : '16:9',
        shots: importedShots,
        activeShotId: importedShots[0].id,
        renderStatusText: `Loaded ${importedShots.length} shots from storyboard link`,
      });
      schedulePersist(get);
      return true;
    } catch {
      return false;
    }
  },

  exportProjectJson: () => {
    const s = get();
    return JSON.stringify(
      {
        schema: 'studio-vidgen-pro/v1',
        exportedAt: new Date().toISOString(),
        projectTitle: s.projectTitle,
        aspectRatio: s.aspectRatio,
        exportFormat: s.exportFormat,
        upscale1080p: s.upscale1080p,
        filmGrain: s.filmGrain,
        activeShotId: s.activeShotId,
        shots: s.shots.map((shot) => ({
          ...shot,
          motionTransferUrl: undefined,
        })),
        characters: s.characters,
      },
      null,
      2
    );
  },

  importProjectJson: (rawJson) => {
    try {
      const parsed = JSON.parse(rawJson) as Partial<StudioProjectState> & { schema?: string };
      if (!parsed || !Array.isArray(parsed.shots) || parsed.shots.length === 0) {
        return { ok: false, error: 'Invalid project JSON: missing shots array.' };
      }
      const sanitizedShots: StudioShot[] = parsed.shots.slice(0, 40).map((item, idx) => ({
        id: typeof item.id === 'string' && item.id ? item.id : `shot-imp-${Date.now()}-${idx}`,
        title: typeof item.title === 'string' && item.title.trim() ? item.title.slice(0, 80) : `Shot ${idx + 1}`,
        prompt: typeof item.prompt === 'string' ? item.prompt.slice(0, 2000) : 'Cinematic scene',
        seed: typeof item.seed === 'number' ? Math.floor(item.seed) : 42100 + idx,
        durationSec: typeof item.durationSec === 'number' ? Math.min(12, Math.max(1, item.durationSec)) : 4,
        cameraCurve: item.cameraCurve || 'dolly-in',
        focalLengthMm:
          item.focalLengthMm === 24 || item.focalLengthMm === 35 || item.focalLengthMm === 50 || item.focalLengthMm === 85
            ? item.focalLengthMm
            : 35,
        lutId: item.lutId || 'imax-teal-orange',
        extendFromPrevious: Boolean(item.extendFromPrevious),
        characterId: typeof item.characterId === 'string' ? item.characterId : undefined,
        voiceoverText: typeof item.voiceoverText === 'string' ? item.voiceoverText.slice(0, 600) : '',
        voiceProfileId: item.voiceProfileId || 'af_heart',
        voiceEmotion: item.voiceEmotion || 'neutral',
        voiceSpeed: typeof item.voiceSpeed === 'number' ? item.voiceSpeed : 1.0,
        voicePitch: typeof item.voicePitch === 'number' ? item.voicePitch : 1.0,
        sfxPreset: item.sfxPreset || 'none',
        keyframeDataUrl: typeof item.keyframeDataUrl === 'string' ? item.keyframeDataUrl : undefined,
        lastFrameDataUrl: typeof item.lastFrameDataUrl === 'string' ? item.lastFrameDataUrl : undefined,
        depthMapDataUrl: typeof item.depthMapDataUrl === 'string' ? item.depthMapDataUrl : undefined,
        audioWavDataUrl: typeof item.audioWavDataUrl === 'string' ? item.audioWavDataUrl : undefined,
        lipSyncEnvelope: Array.isArray(item.lipSyncEnvelope) ? item.lipSyncEnvelope : [],
        renderedFramesCount: typeof item.renderedFramesCount === 'number' ? item.renderedFramesCount : 0,
        engineUsed: item.engineUsed,
        status: item.keyframeDataUrl ? 'ready' : 'idle',
      }));

      set((state) => ({
        projectTitle:
          typeof parsed.projectTitle === 'string' && parsed.projectTitle.trim()
            ? parsed.projectTitle.slice(0, 100)
            : state.projectTitle,
        aspectRatio: parsed.aspectRatio === '9:16' ? '9:16' : '16:9',
        exportFormat: parsed.exportFormat === 'webm' ? 'webm' : 'mp4',
        upscale1080p: typeof parsed.upscale1080p === 'boolean' ? parsed.upscale1080p : state.upscale1080p,
        filmGrain: typeof parsed.filmGrain === 'number' ? parsed.filmGrain : state.filmGrain,
        shots: sanitizedShots,
        activeShotId:
          typeof parsed.activeShotId === 'string' && sanitizedShots.some((s) => s.id === parsed.activeShotId)
            ? parsed.activeShotId
            : sanitizedShots[0].id,
        characters:
          Array.isArray(parsed.characters) && parsed.characters.length > 0
            ? parsed.characters
            : state.characters,
        renderStatusText: `Imported ${sanitizedShots.length} shots from JSON project`,
      }));
      schedulePersist(get);
      return { ok: true, shotsCount: sanitizedShots.length };
    } catch {
      return { ok: false, error: 'Malformed JSON file.' };
    }
  },

  hydrateFromIndexedDb: async () => {
    const db = await openStudioDb();
    if (!db) return;
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(IDB_STORE, 'readonly');
        const req = tx.objectStore(IDB_STORE).get(IDB_KEY);
        req.onsuccess = () => {
          const saved = req.result as Partial<StudioProjectState> | undefined;
          if (saved && Array.isArray(saved.shots) && saved.shots.length > 0) {
            set((state) => ({
              projectTitle: saved.projectTitle || state.projectTitle,
              aspectRatio: saved.aspectRatio === '9:16' ? '9:16' : '16:9',
              upscale1080p: saved.upscale1080p ?? state.upscale1080p,
              filmGrain: typeof saved.filmGrain === 'number' ? saved.filmGrain : state.filmGrain,
              autoDownloadModels: saved.autoDownloadModels ?? state.autoDownloadModels,
              autoMemoryCleanup: saved.autoMemoryCleanup ?? state.autoMemoryCleanup,
              shots: saved.shots || state.shots,
              activeShotId: saved.activeShotId || saved.shots?.[0]?.id || state.activeShotId,
              characters:
                Array.isArray(saved.characters) && saved.characters.length > 0
                  ? saved.characters
                  : state.characters,
              lastSavedAt: saved.lastSavedAt || Date.now(),
            }));
          }
          resolve();
        };
        req.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  },

  persistToIndexedDb: async () => {
    const db = await openStudioDb();
    if (!db) return;
    const s = get();
    const now = Date.now();
    const payload = {
      projectTitle: s.projectTitle,
      aspectRatio: s.aspectRatio,
      upscale1080p: s.upscale1080p,
      filmGrain: s.filmGrain,
      autoDownloadModels: s.autoDownloadModels,
      autoMemoryCleanup: s.autoMemoryCleanup,
      activeShotId: s.activeShotId,
      shots: s.shots.map((shot) => ({
        ...shot,
        // Never persist ephemeral object URLs
        motionTransferUrl: undefined,
      })),
      characters: s.characters,
      lastSavedAt: now,
    };
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(IDB_STORE, 'readwrite');
        tx.objectStore(IDB_STORE).put(payload, IDB_KEY);
        tx.oncomplete = () => {
          set({ lastSavedAt: now });
          resolve();
        };
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  },
}));
