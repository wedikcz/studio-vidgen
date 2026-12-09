'use client';

import { useCallback, useSyncExternalStore } from 'react';
import {
  DEFAULT_COLOR_GRADE,
  DirectorChatMessage,
  DirectorScriptProject,
  INITIAL_DIRECTOR_PROJECT,
} from './directorTypes';

const PROJECT_STORAGE_KEY = 'pw_director_project_v1';
const PROJECT_EVENT_KEY = 'pw-director-project-changed';

const CHAT_STORAGE_KEY = 'pw_director_chat_v1';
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

let cachedProject: DirectorScriptProject | null = null;
let cachedMessages: DirectorChatMessage[] | null = null;

function sanitizeProjectForStorage(
  project: DirectorScriptProject,
  stripHeavyDataUrls: boolean = false
): DirectorScriptProject {
  return {
    ...project,
    colorGrade: {
      ...DEFAULT_COLOR_GRADE,
      ...(project.colorGrade || {}),
    },
    scenes: project.scenes.map((scene) => {
      const hasEphemeralBlob = scene.videoUrl?.startsWith('blob:');
      return {
        ...scene,
        videoUrl: hasEphemeralBlob ? undefined : scene.videoUrl,
        keyframeUrl: stripHeavyDataUrls ? undefined : scene.keyframeUrl,
        endKeyframeUrl: stripHeavyDataUrls ? undefined : scene.endKeyframeUrl,
        audioUrl:
          stripHeavyDataUrls && scene.audioUrl?.startsWith('data:')
            ? undefined
            : scene.audioUrl,
        status:
          scene.status === 'rendering' || (hasEphemeralBlob && scene.status === 'ready')
            ? 'draft'
            : scene.status,
      };
    }),
  };
}

function hydrateProjectFromJson(raw: string | null): DirectorScriptProject {
  if (!raw) return INITIAL_DIRECTOR_PROJECT;
  try {
    const parsed = JSON.parse(raw) as Partial<DirectorScriptProject>;
    if (!parsed || !Array.isArray(parsed.scenes) || parsed.scenes.length === 0) {
      return INITIAL_DIRECTOR_PROJECT;
    }
    return sanitizeProjectForStorage({
      ...INITIAL_DIRECTOR_PROJECT,
      ...parsed,
      colorGrade: {
        ...DEFAULT_COLOR_GRADE,
        ...(parsed.colorGrade || {}),
      },
      scenes: parsed.scenes,
    });
  } catch {
    return INITIAL_DIRECTOR_PROJECT;
  }
}

function hydrateMessagesFromJson(raw: string | null): DirectorChatMessage[] {
  if (!raw) return INITIAL_CHAT_MESSAGES;
  try {
    const parsed = JSON.parse(raw) as DirectorChatMessage[];
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return INITIAL_CHAT_MESSAGES;
    }
    return parsed.map((msg) => ({
      ...msg,
      projectSnapshot: msg.projectSnapshot
        ? sanitizeProjectForStorage(msg.projectSnapshot, true)
        : undefined,
    }));
  } catch {
    return INITIAL_CHAT_MESSAGES;
  }
}

function subscribeProject(callback: () => void) {
  if (typeof window === 'undefined') return () => {};
  const handleStorage = (e: StorageEvent) => {
    if (e.key === PROJECT_STORAGE_KEY || e.key === null) {
      cachedProject = null;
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

function getProjectSnapshot(): DirectorScriptProject {
  if (typeof window === 'undefined') return INITIAL_DIRECTOR_PROJECT;
  if (cachedProject !== null) return cachedProject;
  try {
    const raw = localStorage.getItem(PROJECT_STORAGE_KEY);
    cachedProject = hydrateProjectFromJson(raw);
    return cachedProject;
  } catch {
    cachedProject = INITIAL_DIRECTOR_PROJECT;
    return cachedProject;
  }
}

function getProjectServerSnapshot(): DirectorScriptProject {
  return INITIAL_DIRECTOR_PROJECT;
}

export function useDirectorProjectStorage() {
  const project = useSyncExternalStore(
    subscribeProject,
    getProjectSnapshot,
    getProjectServerSnapshot
  );

  const saveProject = useCallback((next: DirectorScriptProject) => {
    cachedProject = {
      ...next,
      colorGrade: {
        ...DEFAULT_COLOR_GRADE,
        ...(next.colorGrade || {}),
      },
    };
    try {
      const compact = sanitizeProjectForStorage(cachedProject, false);
      const serialized = JSON.stringify(compact);
      if (serialized.length > 1_800_000) {
        const lightweight = sanitizeProjectForStorage(cachedProject, true);
        localStorage.setItem(PROJECT_STORAGE_KEY, JSON.stringify(lightweight));
      } else {
        localStorage.setItem(PROJECT_STORAGE_KEY, serialized);
      }
      window.dispatchEvent(new Event(PROJECT_EVENT_KEY));
    } catch {
      try {
        const lightweight = sanitizeProjectForStorage(cachedProject, true);
        localStorage.setItem(PROJECT_STORAGE_KEY, JSON.stringify(lightweight));
      } catch {
        // Preserve in-memory state if localStorage is completely full or restricted
      }
      window.dispatchEvent(new Event(PROJECT_EVENT_KEY));
    }
  }, []);

  const resetProject = useCallback(() => {
    cachedProject = INITIAL_DIRECTOR_PROJECT;
    try {
      localStorage.removeItem(PROJECT_STORAGE_KEY);
      window.dispatchEvent(new Event(PROJECT_EVENT_KEY));
    } catch {
      window.dispatchEvent(new Event(PROJECT_EVENT_KEY));
    }
  }, []);

  return { project, saveProject, resetProject };
}

function subscribeChat(callback: () => void) {
  if (typeof window === 'undefined') return () => {};
  const handleStorage = (e: StorageEvent) => {
    if (e.key === CHAT_STORAGE_KEY || e.key === null) {
      cachedMessages = null;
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

function getChatSnapshot(): DirectorChatMessage[] {
  if (typeof window === 'undefined') return INITIAL_CHAT_MESSAGES;
  if (cachedMessages !== null) return cachedMessages;
  try {
    const raw = localStorage.getItem(CHAT_STORAGE_KEY);
    cachedMessages = hydrateMessagesFromJson(raw);
    return cachedMessages;
  } catch {
    cachedMessages = INITIAL_CHAT_MESSAGES;
    return cachedMessages;
  }
}

function getChatServerSnapshot(): DirectorChatMessage[] {
  return INITIAL_CHAT_MESSAGES;
}

export function useDirectorChatStorage() {
  const messages = useSyncExternalStore(
    subscribeChat,
    getChatSnapshot,
    getChatServerSnapshot
  );

  const saveMessages = useCallback(
    (
      updater:
        | DirectorChatMessage[]
        | ((prev: DirectorChatMessage[]) => DirectorChatMessage[])
    ) => {
      const current = getChatSnapshot();
      const next = typeof updater === 'function' ? updater(current) : updater;
      cachedMessages = next;
      try {
        const storable = next.map((msg) => ({
          ...msg,
          projectSnapshot: msg.projectSnapshot
            ? sanitizeProjectForStorage(msg.projectSnapshot, true)
            : undefined,
        }));
        localStorage.setItem(CHAT_STORAGE_KEY, JSON.stringify(storable));
        window.dispatchEvent(new Event(CHAT_EVENT_KEY));
      } catch {
        window.dispatchEvent(new Event(CHAT_EVENT_KEY));
      }
    },
    []
  );

  const resetMessages = useCallback(() => {
    cachedMessages = INITIAL_CHAT_MESSAGES;
    try {
      localStorage.removeItem(CHAT_STORAGE_KEY);
      window.dispatchEvent(new Event(CHAT_EVENT_KEY));
    } catch {
      window.dispatchEvent(new Event(CHAT_EVENT_KEY));
    }
  }, []);

  return { messages, saveMessages, resetMessages };
}
