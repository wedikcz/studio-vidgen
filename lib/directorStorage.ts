'use client';

import { useCallback, useEffect, useRef, useSyncExternalStore } from 'react';
import {
  DEFAULT_COLOR_GRADE,
  DirectorChatMessage,
  DirectorScriptProject,
  INITIAL_DIRECTOR_PROJECT,
} from './directorTypes';
import {
  buildSceneMediaKey,
  copyMediaByPrefix,
  deleteMediaByPrefix,
  loadMediaAsset,
  saveMediaBlobFromUrl,
  saveMediaDataUrl,
} from './mediaDb';

const LEGACY_PROJECT_STORAGE_KEY = 'pw_director_project_v1';
const LEGACY_CHAT_STORAGE_KEY = 'pw_director_chat_v1';

const LIBRARY_STORAGE_KEY = 'pw_director_library_v2';
const ACTIVE_PROJECT_ID_KEY = 'pw_director_active_id_v2';
const PROJECT_EVENT_KEY = 'pw-director-project-changed';

const CHAT_PREFIX = 'pw_director_chat_v2_';
const CHAT_EVENT_KEY = 'pw-director-chat-changed';

export const INITIAL_DIRECTOR_ASSISTANT_MESSAGE: DirectorChatMessage = {
  id: 'msg-welcome',
  role: 'assistant',
  content:
    'I am your Executive AI Director. Describe a video concept, mood, pacing, or scene revisions below—I will break down the script, assign camera motion and lighting, select the optimal model (Wan 2.2, LTX-2.5, or MiniMax-H3), and sync the storyboard to your live workspace.',
  timestamp: '2026-12-09T10:00:00.000Z',
  executionSteps: [
    { label: 'Initialized default 3-scene editorial cut', status: 'done' },
    { label: 'Synced script breakdown & timeline tracks', status: 'done' },
  ],
  providerUsed: 'Workspace Ready',
};

const INITIAL_CHAT_MESSAGES: DirectorChatMessage[] = [INITIAL_DIRECTOR_ASSISTANT_MESSAGE];

interface DirectorLibraryState {
  projects: DirectorScriptProject[];
  activeProjectId: string;
}

let cachedLibrary: DirectorLibraryState | null = null;
const cachedChats = new Map<string, DirectorChatMessage[]>();
// Track in-memory hydrated media so blob/data URLs stay responsive during the session
const hydratedMediaCache = new Map<string, {
  videoUrl?: string;
  keyframeUrl?: string;
  endKeyframeUrl?: string;
  audioUrl?: string;
}>();
const hydrationAttempted = new Set<string>();

function sanitizeProjectForLocalStorage(project: DirectorScriptProject): DirectorScriptProject {
  return {
    ...project,
    colorGrade: {
      ...DEFAULT_COLOR_GRADE,
      ...(project.colorGrade || {}),
    },
    scenes: project.scenes.map((scene) => ({
      ...scene,
      // Heavy binary/data URLs live in IndexedDB; keep localStorage fast and quota-safe
      videoUrl: scene.videoUrl?.startsWith('blob:') ? undefined : scene.videoUrl,
      keyframeUrl: scene.keyframeUrl?.startsWith('data:') ? undefined : scene.keyframeUrl,
      endKeyframeUrl: scene.endKeyframeUrl?.startsWith('data:') ? undefined : scene.endKeyframeUrl,
      audioUrl: scene.audioUrl?.startsWith('data:') ? undefined : scene.audioUrl,
      status: scene.status === 'rendering' ? 'draft' : scene.status,
    })),
  };
}

function mergeHydratedMedia(project: DirectorScriptProject): DirectorScriptProject {
  return {
    ...project,
    colorGrade: {
      ...DEFAULT_COLOR_GRADE,
      ...(project.colorGrade || {}),
    },
    scenes: project.scenes.map((scene) => {
      const mem = hydratedMediaCache.get(`${project.id}:${scene.id}`);
      if (!mem) return scene;
      return {
        ...scene,
        videoUrl: mem.videoUrl || scene.videoUrl,
        keyframeUrl: mem.keyframeUrl || scene.keyframeUrl,
        endKeyframeUrl: mem.endKeyframeUrl || scene.endKeyframeUrl,
        audioUrl: mem.audioUrl || scene.audioUrl,
        status: mem.videoUrl && scene.status === 'draft' ? 'ready' : scene.status,
      };
    }),
  };
}

function persistSceneMediaToIndexedDb(project: DirectorScriptProject) {
  if (typeof window === 'undefined') return;
  for (const scene of project.scenes) {
    const cacheKey = `${project.id}:${scene.id}`;
    const prev = hydratedMediaCache.get(cacheKey) || {};
    const nextMem = { ...prev };

    if (scene.keyframeUrl && scene.keyframeUrl.startsWith('data:') && scene.keyframeUrl !== prev.keyframeUrl) {
      nextMem.keyframeUrl = scene.keyframeUrl;
      void saveMediaDataUrl(buildSceneMediaKey(project.id, scene.id, 'keyframe'), scene.keyframeUrl);
    }
    if (scene.endKeyframeUrl && scene.endKeyframeUrl.startsWith('data:') && scene.endKeyframeUrl !== prev.endKeyframeUrl) {
      nextMem.endKeyframeUrl = scene.endKeyframeUrl;
      void saveMediaDataUrl(buildSceneMediaKey(project.id, scene.id, 'endKeyframe'), scene.endKeyframeUrl);
    }
    if (scene.audioUrl && scene.audioUrl.startsWith('data:') && scene.audioUrl !== prev.audioUrl) {
      nextMem.audioUrl = scene.audioUrl;
      void saveMediaDataUrl(buildSceneMediaKey(project.id, scene.id, 'audio'), scene.audioUrl);
    }
    if (scene.videoUrl && scene.videoUrl.startsWith('blob:') && scene.videoUrl !== prev.videoUrl) {
      nextMem.videoUrl = scene.videoUrl;
      void saveMediaBlobFromUrl(buildSceneMediaKey(project.id, scene.id, 'video'), scene.videoUrl);
    }

    hydratedMediaCache.set(cacheKey, nextMem);
  }
}

function loadLibraryFromStorage(): DirectorLibraryState {
  if (typeof window === 'undefined') {
    return { projects: [INITIAL_DIRECTOR_PROJECT], activeProjectId: INITIAL_DIRECTOR_PROJECT.id };
  }

  try {
    const rawLib = localStorage.getItem(LIBRARY_STORAGE_KEY);
    const rawActive = localStorage.getItem(ACTIVE_PROJECT_ID_KEY);

    if (rawLib) {
      const parsed = JSON.parse(rawLib) as DirectorScriptProject[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        const safeProjects = parsed.filter((p) => p && p.id && Array.isArray(p.scenes));
        if (safeProjects.length > 0) {
          const activeId = safeProjects.some((p) => p.id === rawActive)
            ? (rawActive as string)
            : safeProjects[0].id;
          return {
            projects: safeProjects.map(mergeHydratedMedia),
            activeProjectId: activeId,
          };
        }
      }
    }

    // One-time migration from v1 single-project storage
    const legacyRaw = localStorage.getItem(LEGACY_PROJECT_STORAGE_KEY);
    if (legacyRaw) {
      const legacyParsed = JSON.parse(legacyRaw) as Partial<DirectorScriptProject>;
      if (legacyParsed && Array.isArray(legacyParsed.scenes) && legacyParsed.scenes.length > 0) {
        const migrated: DirectorScriptProject = {
          ...INITIAL_DIRECTOR_PROJECT,
          ...legacyParsed,
          id: legacyParsed.id || INITIAL_DIRECTOR_PROJECT.id,
          colorGrade: {
            ...DEFAULT_COLOR_GRADE,
            ...(legacyParsed.colorGrade || {}),
          },
          scenes: legacyParsed.scenes,
        };
        const cleanList = [sanitizeProjectForLocalStorage(migrated)];
        localStorage.setItem(LIBRARY_STORAGE_KEY, JSON.stringify(cleanList));
        localStorage.setItem(ACTIVE_PROJECT_ID_KEY, migrated.id);
        const legacyChat = localStorage.getItem(LEGACY_CHAT_STORAGE_KEY);
        if (legacyChat) {
          localStorage.setItem(`${CHAT_PREFIX}${migrated.id}`, legacyChat);
        }
        return { projects: [migrated], activeProjectId: migrated.id };
      }
    }
  } catch {
    // Fallback to initial project
  }

  return { projects: [INITIAL_DIRECTOR_PROJECT], activeProjectId: INITIAL_DIRECTOR_PROJECT.id };
}

function writeLibraryToStorage(state: DirectorLibraryState) {
  cachedLibrary = state;
  if (typeof window === 'undefined') return;
  try {
    const compact = state.projects.map(sanitizeProjectForLocalStorage);
    localStorage.setItem(LIBRARY_STORAGE_KEY, JSON.stringify(compact));
    localStorage.setItem(ACTIVE_PROJECT_ID_KEY, state.activeProjectId);
  } catch {
    // Preserve in-memory state if storage quota is reached
  }
  window.dispatchEvent(new Event(PROJECT_EVENT_KEY));
}

function subscribeProject(callback: () => void) {
  if (typeof window === 'undefined') return () => {};
  const handleStorage = (e: StorageEvent) => {
    if (
      e.key === LIBRARY_STORAGE_KEY ||
      e.key === ACTIVE_PROJECT_ID_KEY ||
      e.key === null
    ) {
      cachedLibrary = null;
      callback();
    }
  };
  window.addEventListener('storage', handleStorage);
  window.addEventListener(PROJECT_EVENT_KEY, callback);
  return () => {
    window.removeEventListener('storage', handleStorage);
    window.removeEventListener(PROJECT_EVENT_KEY, callback);
  };
}

const SERVER_LIBRARY_SNAPSHOT: DirectorLibraryState = {
  projects: [INITIAL_DIRECTOR_PROJECT],
  activeProjectId: INITIAL_DIRECTOR_PROJECT.id,
};

function getLibrarySnapshot(): DirectorLibraryState {
  if (typeof window === 'undefined') return SERVER_LIBRARY_SNAPSHOT;
  if (cachedLibrary !== null) return cachedLibrary;
  cachedLibrary = loadLibraryFromStorage();
  return cachedLibrary;
}

function getLibraryServerSnapshot(): DirectorLibraryState {
  return SERVER_LIBRARY_SNAPSHOT;
}

function createBlankProject(title?: string): DirectorScriptProject {
  const now = new Date().toISOString();
  const id = `proj-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  return {
    id,
    title: title?.trim() || 'Untitled Director Cut',
    logline: 'Describe your concept in the Director chat or customize each storyboard scene.',
    visualStyle: '35mm Anamorphic Cinema',
    soundtrackMood: 'Atmospheric Electronic Score',
    aspectRatio: '16:9',
    resolution: '1080p',
    selectedModelId: 'wan-2.2',
    colorGrade: { ...DEFAULT_COLOR_GRADE },
    scenes: [
      {
        id: `scene-${Date.now()}-1`,
        sceneNumber: 1,
        title: 'Opening Shot',
        visualPrompt:
          'Atmospheric establishing shot with dramatic volumetric rim lighting and shallow 35mm depth of field',
        cameraMotion: 'Dynamic Push-In',
        lighting: 'Volumetric Studio Rim Light',
        audioCue: 'Subtle ambient synth swell',
        durationSec: 5,
        modelId: 'wan-2.2',
        transition: 'Cross Dissolve',
        status: 'draft',
        hue: 0,
      },
    ],
    updatedAt: now,
  };
}

export function useDirectorProjectStorage() {
  const library = useSyncExternalStore(
    subscribeProject,
    getLibrarySnapshot,
    getLibraryServerSnapshot
  );

  const project =
    library.projects.find((p) => p.id === library.activeProjectId) ||
    library.projects[0] ||
    INITIAL_DIRECTOR_PROJECT;

  const lastHydratedIdRef = useRef<string | null>(null);

  // Hydrate heavy keyframes, audio, and video blobs from IndexedDB for the active project
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (hydrationAttempted.has(project.id) && lastHydratedIdRef.current === project.id) return;
    hydrationAttempted.add(project.id);
    lastHydratedIdRef.current = project.id;

    let cancelled = false;
    (async () => {
      let changed = false;
      const updatedScenes = await Promise.all(
        project.scenes.map(async (scene) => {
          const cacheKey = `${project.id}:${scene.id}`;
          const mem = hydratedMediaCache.get(cacheKey) || {};
          const [keyframe, endKeyframe, audio, video] = await Promise.all([
            !scene.keyframeUrl && !mem.keyframeUrl
              ? loadMediaAsset(buildSceneMediaKey(project.id, scene.id, 'keyframe'))
              : Promise.resolve(null),
            !scene.endKeyframeUrl && !mem.endKeyframeUrl
              ? loadMediaAsset(buildSceneMediaKey(project.id, scene.id, 'endKeyframe'))
              : Promise.resolve(null),
            !scene.audioUrl && !mem.audioUrl
              ? loadMediaAsset(buildSceneMediaKey(project.id, scene.id, 'audio'))
              : Promise.resolve(null),
            !scene.videoUrl && !mem.videoUrl
              ? loadMediaAsset(buildSceneMediaKey(project.id, scene.id, 'video'))
              : Promise.resolve(null),
          ]);

          if (keyframe || endKeyframe || audio || video) {
            changed = true;
            const nextMem = {
              videoUrl: video || mem.videoUrl || scene.videoUrl,
              keyframeUrl: keyframe || mem.keyframeUrl || scene.keyframeUrl,
              endKeyframeUrl: endKeyframe || mem.endKeyframeUrl || scene.endKeyframeUrl,
              audioUrl: audio || mem.audioUrl || scene.audioUrl,
            };
            hydratedMediaCache.set(cacheKey, nextMem);
            return {
              ...scene,
              ...nextMem,
              status: nextMem.videoUrl ? ('ready' as const) : scene.status,
            };
          }
          return scene;
        })
      );

      if (!cancelled && changed) {
        const current = getLibrarySnapshot();
        const nextProjects = current.projects.map((p) =>
          p.id === project.id ? { ...p, scenes: updatedScenes } : p
        );
        cachedLibrary = { ...current, projects: nextProjects };
        window.dispatchEvent(new Event(PROJECT_EVENT_KEY));
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [project.id, project.scenes]);

  const saveProject = useCallback((next: DirectorScriptProject) => {
    persistSceneMediaToIndexedDb(next);
    const current = getLibrarySnapshot();
    const targetId = next.id || current.activeProjectId;
    const updatedProject: DirectorScriptProject = {
      ...next,
      id: targetId,
      colorGrade: {
        ...DEFAULT_COLOR_GRADE,
        ...(next.colorGrade || {}),
      },
      updatedAt: new Date().toISOString(),
    };

    const exists = current.projects.some((p) => p.id === targetId);
    const nextProjects = exists
      ? current.projects.map((p) => (p.id === targetId ? updatedProject : p))
      : [updatedProject, ...current.projects];

    writeLibraryToStorage({
      projects: nextProjects,
      activeProjectId: targetId,
    });
  }, []);

  const createProject = useCallback((title?: string) => {
    const fresh = createBlankProject(title);
    const current = getLibrarySnapshot();
    writeLibraryToStorage({
      projects: [fresh, ...current.projects],
      activeProjectId: fresh.id,
    });
    return fresh;
  }, []);

  const switchProject = useCallback((projectId: string) => {
    const current = getLibrarySnapshot();
    if (!current.projects.some((p) => p.id === projectId)) return;
    writeLibraryToStorage({
      ...current,
      activeProjectId: projectId,
    });
    window.dispatchEvent(new Event(CHAT_EVENT_KEY));
  }, []);

  const duplicateProject = useCallback((projectId: string) => {
    const current = getLibrarySnapshot();
    const source = current.projects.find((p) => p.id === projectId);
    if (!source) return null;

    const newId = `proj-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const copy: DirectorScriptProject = {
      ...source,
      id: newId,
      title: `${source.title} (Copy)`,
      updatedAt: new Date().toISOString(),
      scenes: source.scenes.map((s) => ({ ...s })),
      colorGrade: {
        ...DEFAULT_COLOR_GRADE,
        ...(source.colorGrade || {}),
      },
    };

    void copyMediaByPrefix(`director:${source.id}:`, `director:${newId}:`);

    // Duplicate per-project chat history if present
    if (typeof window !== 'undefined') {
      try {
        const srcChat = localStorage.getItem(`${CHAT_PREFIX}${source.id}`);
        if (srcChat) {
          localStorage.setItem(`${CHAT_PREFIX}${newId}`, srcChat);
        }
      } catch {
        // ignore storage quota errors
      }
    }

    writeLibraryToStorage({
      projects: [copy, ...current.projects],
      activeProjectId: newId,
    });
    window.dispatchEvent(new Event(CHAT_EVENT_KEY));
    return copy;
  }, []);

  const deleteProject = useCallback((projectId: string) => {
    const current = getLibrarySnapshot();
    const remaining = current.projects.filter((p) => p.id !== projectId);
    void deleteMediaByPrefix(`director:${projectId}:`);

    if (typeof window !== 'undefined') {
      try {
        localStorage.removeItem(`${CHAT_PREFIX}${projectId}`);
      } catch {
        // ignore
      }
    }
    cachedChats.delete(projectId);

    if (remaining.length === 0) {
      const replacement = createBlankProject('Untitled Director Cut');
      writeLibraryToStorage({
        projects: [replacement],
        activeProjectId: replacement.id,
      });
      window.dispatchEvent(new Event(CHAT_EVENT_KEY));
      return;
    }

    const nextActiveId =
      current.activeProjectId === projectId ? remaining[0].id : current.activeProjectId;

    writeLibraryToStorage({
      projects: remaining,
      activeProjectId: nextActiveId,
    });
    window.dispatchEvent(new Event(CHAT_EVENT_KEY));
  }, []);

  const resetProject = useCallback(() => {
    const current = getLibrarySnapshot();
    const activeId = current.activeProjectId;
    void deleteMediaByPrefix(`director:${activeId}:`);
    const fresh: DirectorScriptProject = {
      ...INITIAL_DIRECTOR_PROJECT,
      id: activeId,
      updatedAt: new Date().toISOString(),
    };
    const nextProjects = current.projects.map((p) => (p.id === activeId ? fresh : p));
    writeLibraryToStorage({
      projects: nextProjects,
      activeProjectId: activeId,
    });
  }, []);

  return {
    project,
    projects: library.projects,
    activeProjectId: library.activeProjectId,
    saveProject,
    createProject,
    switchProject,
    duplicateProject,
    deleteProject,
    resetProject,
  };
}

function subscribeChat(callback: () => void) {
  if (typeof window === 'undefined') return () => {};
  const handleStorage = (e: StorageEvent) => {
    if (!e.key || e.key.startsWith(CHAT_PREFIX) || e.key === ACTIVE_PROJECT_ID_KEY) {
      cachedChats.clear();
      callback();
    }
  };
  window.addEventListener('storage', handleStorage);
  window.addEventListener(CHAT_EVENT_KEY, callback);
  return () => {
    window.removeEventListener('storage', handleStorage);
    window.removeEventListener(CHAT_EVENT_KEY, callback);
  };
}

function readChatForProject(projectId: string): DirectorChatMessage[] {
  if (typeof window === 'undefined') return INITIAL_CHAT_MESSAGES;
  const cached = cachedChats.get(projectId);
  if (cached) return cached;

  try {
    const raw =
      localStorage.getItem(`${CHAT_PREFIX}${projectId}`) ||
      (projectId === INITIAL_DIRECTOR_PROJECT.id ? localStorage.getItem(LEGACY_CHAT_STORAGE_KEY) : null);
    if (!raw) {
      cachedChats.set(projectId, INITIAL_CHAT_MESSAGES);
      return INITIAL_CHAT_MESSAGES;
    }
    const parsed = JSON.parse(raw) as DirectorChatMessage[];
    if (!Array.isArray(parsed) || parsed.length === 0) {
      cachedChats.set(projectId, INITIAL_CHAT_MESSAGES);
      return INITIAL_CHAT_MESSAGES;
    }
    const hydrated = parsed.map((msg) => ({
      ...msg,
      projectSnapshot: msg.projectSnapshot
        ? sanitizeProjectForLocalStorage(msg.projectSnapshot)
        : undefined,
    }));
    cachedChats.set(projectId, hydrated);
    return hydrated;
  } catch {
    return INITIAL_CHAT_MESSAGES;
  }
}

export function useDirectorChatStorage(explicitProjectId?: string) {
  const getKeyId = () => explicitProjectId || getLibrarySnapshot().activeProjectId;

  const messages = useSyncExternalStore(
    subscribeChat,
    () => readChatForProject(getKeyId()),
    () => INITIAL_CHAT_MESSAGES
  );

  const saveMessages = useCallback(
    (
      updater:
        | DirectorChatMessage[]
        | ((prev: DirectorChatMessage[]) => DirectorChatMessage[])
    ) => {
      const targetId = explicitProjectId || getLibrarySnapshot().activeProjectId;
      const current = readChatForProject(targetId);
      const next = typeof updater === 'function' ? updater(current) : updater;
      cachedChats.set(targetId, next);
      try {
        const storable = next.map((msg) => ({
          ...msg,
          projectSnapshot: msg.projectSnapshot
            ? sanitizeProjectForLocalStorage(msg.projectSnapshot)
            : undefined,
        }));
        localStorage.setItem(`${CHAT_PREFIX}${targetId}`, JSON.stringify(storable));
        window.dispatchEvent(new Event(CHAT_EVENT_KEY));
      } catch {
        window.dispatchEvent(new Event(CHAT_EVENT_KEY));
      }
    },
    [explicitProjectId]
  );

  const resetMessages = useCallback(() => {
    const targetId = explicitProjectId || getLibrarySnapshot().activeProjectId;
    cachedChats.set(targetId, INITIAL_CHAT_MESSAGES);
    try {
      localStorage.removeItem(`${CHAT_PREFIX}${targetId}`);
      window.dispatchEvent(new Event(CHAT_EVENT_KEY));
    } catch {
      window.dispatchEvent(new Event(CHAT_EVENT_KEY));
    }
  }, [explicitProjectId]);

  return { messages, saveMessages, resetMessages };
}
