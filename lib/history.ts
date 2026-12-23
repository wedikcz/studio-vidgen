'use client';

import { useSyncExternalStore } from 'react';
import { MediaType } from './types';

export type GenerationAttemptStatus = 'completed' | 'flagged' | 'failed';

export interface GenerationHistoryEntry {
  id: string;
  userId: string;
  userEmail: string;
  itemId?: number;
  mediaType: MediaType;
  prompt: string;
  negativePrompt?: string;
  checkpoint: string;
  aspectRatio: string;
  resolution?: string;
  duration?: string;
  seed?: number;
  status: GenerationAttemptStatus;
  timestamp: string;
  outputUrl: string;
  errorMessage?: string;
}

const HISTORY_STORAGE_KEY = 'pw_generation_history_v1';
const HISTORY_EVENT = 'pw-history-updated';

const INITIAL_SEED_HISTORY: GenerationHistoryEntry[] = [
  {
    id: 'hist-seed-1',
    userId: 'user-demo',
    userEmail: 'creator@aethercut.studio',
    itemId: 13,
    mediaType: 'video',
    prompt:
      'sensual slow-motion video loop, camera panning over silky velvet sheets, dynamic soft focus, Veo 3 neural motion',
    negativePrompt: 'jitter, flicker, low frame rate, artifacts',
    checkpoint: 'Veo 3.1 Fast Preview',
    aspectRatio: '16:9',
    resolution: '1080p 60fps',
    duration: '10s',
    seed: 39102948,
    status: 'completed',
    timestamp: '2026-12-05T08:42:15.000Z',
    outputUrl: 'https://cdn.aethercut.studio/renders/user-demo/veo3-39102948.webm',
  },
  {
    id: 'hist-seed-2',
    userId: 'user-demo',
    userEmail: 'creator@aethercut.studio',
    itemId: 4,
    mediaType: 'image',
    prompt:
      'big tits, voluptuous curvy beauty, glamour warm backlighting, penthouse balcony at twilight',
    negativePrompt: 'mutated, oversaturated, sketch, bad anatomy',
    checkpoint: 'SDXL Ultra Photoreal v3.2',
    aspectRatio: '9:16',
    resolution: '4K',
    seed: 58291047,
    status: 'completed',
    timestamp: '2026-12-05T07:18:40.000Z',
    outputUrl: 'https://cdn.aethercut.studio/renders/user-demo/sdxl-58291047.png',
  },
  {
    id: 'hist-seed-3',
    userId: 'admin-1',
    userEmail: 'admin@aethercut.studio',
    itemId: 1,
    mediaType: 'image',
    prompt: 'cinematic portrait, milf, luxury silk lingerie, soft studio rim lighting, 8k raw photo',
    negativePrompt: 'blurry, low quality, distorted anatomy, watermark, text',
    checkpoint: 'SDXL Ultra Photoreal v3.2',
    aspectRatio: '3:4',
    resolution: '4K',
    seed: 84920412,
    status: 'completed',
    timestamp: '2026-12-05T06:55:10.000Z',
    outputUrl: 'https://cdn.aethercut.studio/renders/admin-1/sdxl-84920412.png',
  },
];

const INITIAL_HISTORY_JSON = JSON.stringify(INITIAL_SEED_HISTORY);

export function getStoredHistory(): GenerationHistoryEntry[] {
  if (typeof window === 'undefined') return INITIAL_SEED_HISTORY;
  try {
    const raw = localStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) {
      return INITIAL_SEED_HISTORY;
    }
    return JSON.parse(raw) as GenerationHistoryEntry[];
  } catch {
    return INITIAL_SEED_HISTORY;
  }
}

export function saveStoredHistory(entries: GenerationHistoryEntry[]) {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(entries));
    window.dispatchEvent(new Event(HISTORY_EVENT));
  } catch {
    // ignore storage quota errors
  }
}

export function addGenerationHistoryEntry(entry: GenerationHistoryEntry) {
  const current = getStoredHistory();
  saveStoredHistory([entry, ...current]);
}

export function deleteGenerationHistoryEntry(id: string) {
  const current = getStoredHistory();
  saveStoredHistory(current.filter((item) => item.id !== id));
}

export function clearUserGenerationHistory(userId: string) {
  const current = getStoredHistory();
  saveStoredHistory(current.filter((item) => item.userId !== userId));
}

const subscribeHistory = (callback: () => void) => {
  if (typeof window === 'undefined') return () => {};
  window.addEventListener('storage', callback);
  window.addEventListener(HISTORY_EVENT, callback);
  return () => {
    window.removeEventListener('storage', callback);
    window.removeEventListener(HISTORY_EVENT, callback);
  };
};

function getHistorySnapshot(): string {
  if (typeof window === 'undefined') return '[]';
  try {
    return localStorage.getItem(HISTORY_STORAGE_KEY) || INITIAL_HISTORY_JSON;
  } catch {
    return INITIAL_HISTORY_JSON;
  }
}

function getHistoryServerSnapshot(): string {
  return '[]';
}

export function useGenerationHistory(userId?: string | null): {
  history: GenerationHistoryEntry[];
  allHistory: GenerationHistoryEntry[];
  addEntry: (entry: GenerationHistoryEntry) => void;
  removeEntry: (id: string) => void;
  clearHistory: () => void;
} {
  const jsonStr = useSyncExternalStore(
    subscribeHistory,
    getHistorySnapshot,
    getHistoryServerSnapshot
  );

  let allHistory: GenerationHistoryEntry[] = [];
  try {
    allHistory = JSON.parse(jsonStr) as GenerationHistoryEntry[];
  } catch {
    allHistory = [];
  }

  const targetUserId = userId || 'guest-user';
  const history = allHistory.filter((entry) => entry.userId === targetUserId);

  return {
    history,
    allHistory,
    addEntry: addGenerationHistoryEntry,
    removeEntry: deleteGenerationHistoryEntry,
    clearHistory: () => clearUserGenerationHistory(targetUserId),
  };
}
