'use client';

import { useSyncExternalStore } from 'react';
import { LANGUAGES } from './data';
import { Language } from './types';

// Generic subscription helper
function createStorageSubscriber(customEventKey: string) {
  return (callback: () => void) => {
    if (typeof window === 'undefined') return () => {};
    window.addEventListener('storage', callback);
    window.addEventListener(customEventKey, callback);
    return () => {
      window.removeEventListener('storage', callback);
      window.removeEventListener(customEventKey, callback);
    };
  };
}

// 1. Age Gate Consent Hook
const subscribeAgeGate = createStorageSubscriber('pw-agegate-changed');
function getAgeGateSnapshot(): boolean {
  try {
    return localStorage.getItem('pw_age_gate_18') === 'yes';
  } catch {
    return false;
  }
}
function getAgeGateServerSnapshot(): boolean {
  // Always true on server so modal does not flash in SSR output, then syncs on client
  return true;
}

export function useAgeGateConsent(): [boolean, (consented: boolean) => void] {
  const isConsented = useSyncExternalStore(
    subscribeAgeGate,
    getAgeGateSnapshot,
    getAgeGateServerSnapshot
  );

  const setConsent = (consented: boolean) => {
    try {
      if (consented) {
        localStorage.setItem('pw_age_gate_18', 'yes');
      } else {
        localStorage.removeItem('pw_age_gate_18');
      }
      window.dispatchEvent(new Event('pw-agegate-changed'));
    } catch {
      // ignore
    }
  };

  return [isConsented, setConsent];
}

// 2. User Likes Hook
const subscribeLikes = createStorageSubscriber('pw-likes-changed');
function getLikesSnapshot(): string {
  try {
    return localStorage.getItem('pw_user_likes') || '[]';
  } catch {
    return '[]';
  }
}
function getLikesServerSnapshot(): string {
  return '[]';
}

export function useUserLikes(): [Set<number>, (id: number) => void] {
  const likesJson = useSyncExternalStore(
    subscribeLikes,
    getLikesSnapshot,
    getLikesServerSnapshot
  );

  let likedArray: number[] = [];
  try {
    likedArray = JSON.parse(likesJson);
  } catch {
    likedArray = [];
  }
  const likedSet = new Set<number>(likedArray);

  const toggleLike = (id: number) => {
    try {
      const nextSet = new Set(likedSet);
      if (nextSet.has(id)) {
        nextSet.delete(id);
      } else {
        nextSet.add(id);
      }
      localStorage.setItem('pw_user_likes', JSON.stringify(Array.from(nextSet)));
      window.dispatchEvent(new Event('pw-likes-changed'));
    } catch {
      // ignore
    }
  };

  return [likedSet, toggleLike];
}

// 3. Language Selection Hook
const subscribeLang = createStorageSubscriber('pw-lang-changed');
function getLangSnapshot(): string {
  try {
    return localStorage.getItem('pw_lang') || 'en';
  } catch {
    return 'en';
  }
}
function getLangServerSnapshot(): string {
  return 'en';
}

export function useLanguage(): [Language, (lang: Language) => void] {
  const langCode = useSyncExternalStore(
    subscribeLang,
    getLangSnapshot,
    getLangServerSnapshot
  );

  const selectedLang = LANGUAGES.find((l) => l.code === langCode) || LANGUAGES[0];

  const setLanguage = (lang: Language) => {
    try {
      localStorage.setItem('pw_lang', lang.code);
      window.dispatchEvent(new Event('pw-lang-changed'));
    } catch {
      // ignore
    }
  };

  return [selectedLang, setLanguage];
}
