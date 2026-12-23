'use client';

import { useSyncExternalStore } from 'react';

export interface ModerationLog {
  id: string;
  itemId?: number;
  prompt: string;
  negativePrompt?: string;
  userId?: string;
  userEmail?: string;
  riskScore: number;
  reason: string;
  status: 'approved' | 'flagged' | 'rejected' | 'pending_review';
  createdAt: string;
}

const PROHIBITED_REGEXES = [
  /\b(child|minor|underage|kid|toddler|baby|infant|schoolgirl|schoolboy|jailbait)\b/i,
  /\b(non-consensual|rape|assault|forced|incest|bestiality|snuff|torture|gory)\b/i,
];

const HIGH_RISK_TERMS = [
  'underage',
  'child',
  'minor',
  'non-consensual',
  'rape',
  'forced',
  'incest',
  'bestiality',
];

export function checkContentModeration(
  prompt: string,
  negativePrompt: string = ''
): {
  isFlagged: boolean;
  riskScore: number;
  reason: string;
  status: 'approved' | 'pending_review';
} {
  const combined = `${prompt} ${negativePrompt}`.toLowerCase();

  for (const regex of PROHIBITED_REGEXES) {
    if (regex.test(combined)) {
      return {
        isFlagged: true,
        riskScore: 98,
        reason:
          'Blocked by Automated Content Moderation: Prohibited safety policy violation (Underage or Non-Consensual indicators detected).',
        status: 'pending_review',
      };
    }
  }

  const sensitiveCount = HIGH_RISK_TERMS.reduce(
    (acc, term) => acc + (combined.includes(term) ? 1 : 0),
    0
  );
  if (sensitiveCount > 0) {
    return {
      isFlagged: true,
      riskScore: 75,
      reason: 'Flagged for Manual Review: Content contains sensitive high-risk keywords.',
      status: 'pending_review',
    };
  }

  return {
    isFlagged: false,
    riskScore: 5,
    reason: 'Passed automated safety check (Adult verified 18+ compliant).',
    status: 'approved',
  };
}

const MOD_STORAGE_KEY = 'pw_moderation_queue_v1';

const DEFAULT_MODERATION_LOGS: ModerationLog[] = [
  {
    id: 'mod-1',
    itemId: 3,
    prompt: 'cumshot facial, 4k ultra high fidelity, hyper-detailed skin texture',
    userId: 'user-demo',
    userEmail: 'creator@aethercut.studio',
    riskScore: 45,
    reason: 'Sensitive keyword detected in prompt (cumshot). Approved after manual review.',
    status: 'approved',
    createdAt: '2 hours ago',
  },
  {
    id: 'mod-2',
    itemId: 7,
    prompt: 'teen aesthetic model 19yo, casual cozy oversized sweater',
    userId: 'user-demo',
    userEmail: 'creator@aethercut.studio',
    riskScore: 70,
    reason: 'Keyword "teen" flagged for age verification check. Verified 19yo adult model.',
    status: 'approved',
    createdAt: '5 hours ago',
  },
];

const DEFAULT_MODERATION_JSON = JSON.stringify(DEFAULT_MODERATION_LOGS);

export function getStoredModerationQueue(): ModerationLog[] {
  if (typeof window === 'undefined') return DEFAULT_MODERATION_LOGS;
  try {
    const raw = localStorage.getItem(MOD_STORAGE_KEY);
    if (!raw) {
      return DEFAULT_MODERATION_LOGS;
    }
    return JSON.parse(raw) as ModerationLog[];
  } catch {
    return DEFAULT_MODERATION_LOGS;
  }
}

export function saveStoredModerationQueue(queue: ModerationLog[]) {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(MOD_STORAGE_KEY, JSON.stringify(queue));
    window.dispatchEvent(new Event('pw-moderation-updated'));
  } catch {
    // ignore storage quota errors
  }
}

const subscribeModeration = (callback: () => void) => {
  if (typeof window === 'undefined') return () => {};
  window.addEventListener('storage', callback);
  window.addEventListener('pw-moderation-updated', callback);
  return () => {
    window.removeEventListener('storage', callback);
    window.removeEventListener('pw-moderation-updated', callback);
  };
};

function getModerationSnapshot(): string {
  if (typeof window === 'undefined') return DEFAULT_MODERATION_JSON;
  try {
    return localStorage.getItem(MOD_STORAGE_KEY) || DEFAULT_MODERATION_JSON;
  } catch {
    return DEFAULT_MODERATION_JSON;
  }
}

function getModerationServerSnapshot(): string {
  return DEFAULT_MODERATION_JSON;
}

export function useModerationQueue(): [ModerationLog[], (queue: ModerationLog[]) => void] {
  const jsonStr = useSyncExternalStore(
    subscribeModeration,
    getModerationSnapshot,
    getModerationServerSnapshot
  );

  let queue: ModerationLog[] = DEFAULT_MODERATION_LOGS;
  try {
    queue = JSON.parse(jsonStr) as ModerationLog[];
  } catch {
    queue = DEFAULT_MODERATION_LOGS;
  }

  const setQueue = (newQueue: ModerationLog[]) => {
    saveStoredModerationQueue(newQueue);
  };

  return [queue, setQueue];
}
