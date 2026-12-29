'use client';

import { useSyncExternalStore } from 'react';
import {
  OPEN_WEIGHT_MODELS,
  getModelsByCategory,
  findOpenWeightModel,
  type OpenWeightCategory,
  type OpenWeightModelSpec,
} from './openWeightCatalog';

export {
  OPEN_WEIGHT_MODELS,
  getModelsByCategory,
  findOpenWeightModel,
  type OpenWeightCategory,
  type OpenWeightModelSpec,
};

export interface OpenWeightPreferences {
  textModelId: string;
  imageModelId: string;
  videoModelId: string;
  audioModelId: string;
  fullDuplexSse: boolean;
  hfSpacesEnabled: boolean;
}

export const DEFAULT_OPEN_WEIGHT_PREFS: OpenWeightPreferences = {
  textModelId: 'qwen-2.5',
  imageModelId: 'flux-realism',
  videoModelId: 'wan-2.2',
  audioModelId: 'kokoro-tts',
  fullDuplexSse: true,
  hfSpacesEnabled: true,
};

const STORAGE_KEY = 'ow_model_prefs_v1';
const EVENT_KEY = 'ow-model-prefs-changed';
const DEFAULT_JSON = JSON.stringify(DEFAULT_OPEN_WEIGHT_PREFS);

function subscribePrefs(callback: () => void) {
  if (typeof window === 'undefined') return () => {};
  window.addEventListener('storage', callback);
  window.addEventListener(EVENT_KEY, callback);
  return () => {
    window.removeEventListener('storage', callback);
    window.removeEventListener(EVENT_KEY, callback);
  };
}

function getPrefsSnapshot(): string {
  if (typeof window === 'undefined') return DEFAULT_JSON;
  try {
    return localStorage.getItem(STORAGE_KEY) || DEFAULT_JSON;
  } catch {
    return DEFAULT_JSON;
  }
}

export function useOpenWeightPreferences(): {
  prefs: OpenWeightPreferences;
  updatePrefs: (patch: Partial<OpenWeightPreferences>) => void;
} {
  const json = useSyncExternalStore(subscribePrefs, getPrefsSnapshot, () => DEFAULT_JSON);
  let prefs = DEFAULT_OPEN_WEIGHT_PREFS;
  try {
    prefs = { ...DEFAULT_OPEN_WEIGHT_PREFS, ...(JSON.parse(json) as Partial<OpenWeightPreferences>) };
  } catch {
    prefs = DEFAULT_OPEN_WEIGHT_PREFS;
  }

  const updatePrefs = (patch: Partial<OpenWeightPreferences>) => {
    const next: OpenWeightPreferences = { ...prefs, ...patch };
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      window.dispatchEvent(new Event(EVENT_KEY));
    } catch {
      // ignore storage errors
    }
  };

  return { prefs, updatePrefs };
}
