'use client';

import { useSyncExternalStore } from 'react';

export interface UserAccount {
  id: string;
  email: string;
  name: string;
  role: 'user' | 'admin';
  createdAt: string;
  authMethod?: string;
}

const AUTH_PROFILE_CACHE_KEY = 'studio_session_profile_v2';
const RESET_CODES_STORAGE_KEY = 'pw_reset_codes_v1';

const subscribeAuth = (callback: () => void) => {
  if (typeof window === 'undefined') return () => {};
  window.addEventListener('storage', callback);
  window.addEventListener('pw-auth-changed', callback);
  return () => {
    window.removeEventListener('storage', callback);
    window.removeEventListener('pw-auth-changed', callback);
  };
};

function getCurrentUserSnapshot(): string {
  if (typeof window === 'undefined') return 'null';
  try {
    return localStorage.getItem(AUTH_PROFILE_CACHE_KEY) || 'null';
  } catch {
    return 'null';
  }
}

function getCurrentUserServerSnapshot(): string {
  return 'null';
}

function saveProfileCache(user: UserAccount | null) {
  if (typeof window === 'undefined') return;
  try {
    if (user) {
      localStorage.setItem(AUTH_PROFILE_CACHE_KEY, JSON.stringify(user));
    } else {
      localStorage.removeItem(AUTH_PROFILE_CACHE_KEY);
    }
    window.dispatchEvent(new Event('pw-auth-changed'));
  } catch {
    // ignore storage errors
  }
}

export async function syncSessionFromBackend(): Promise<UserAccount | null> {
  if (typeof window === 'undefined') return null;
  try {
    const res = await fetch('/api/v10/auth/session', {
      credentials: 'include',
      cache: 'no-store',
    });
    if (!res.ok) {
      saveProfileCache(null);
      return null;
    }
    const data = await res.json();
    const s = data?.session;
    if (!s?.userId) {
      saveProfileCache(null);
      return null;
    }
    const profile: UserAccount = {
      id: String(s.userId),
      email: String(s.email || ''),
      name: String(s.name || s.email || 'Member'),
      role: s.role === 'admin' ? 'admin' : 'user',
      createdAt: new Date().toISOString().split('T')[0],
      authMethod: String(s.method || 'cookie-jwt'),
    };
    saveProfileCache(profile);
    return profile;
  } catch {
    return null;
  }
}

export function useAuth(): {
  currentUser: UserAccount | null;
  login: (email: string, pass: string) => Promise<{ success: boolean; error?: string }>;
  signup: (
    name: string,
    email: string,
    pass: string
  ) => Promise<{ success: boolean; error?: string }>;
  logout: () => void;
  refreshSession: () => Promise<UserAccount | null>;
  requestPasswordReset: (
    email: string
  ) => Promise<{ success: boolean; message: string; verificationCode?: string }>;
  confirmPasswordReset: (
    email: string,
    code: string,
    newPassword: string
  ) => Promise<{ success: boolean; message: string }>;
} {
  const userJson = useSyncExternalStore(
    subscribeAuth,
    getCurrentUserSnapshot,
    getCurrentUserServerSnapshot
  );

  let currentUser: UserAccount | null = null;
  try {
    currentUser = userJson && userJson !== 'null' ? (JSON.parse(userJson) as UserAccount) : null;
  } catch {
    currentUser = null;
  }

  const login = async (email: string, pass: string) => {
    const cleanEmail = email.trim().toLowerCase();
    try {
      const res = await fetch('/api/v10/auth/login', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify({ email: cleanEmail, password: pass }),
      });
      const data = await res.json();
      if (!res.ok) {
        return {
          success: false,
          error: data.error || 'Invalid email or password. Register first if this is a new session.',
        };
      }
      const user: UserAccount = {
        id: String(data.user?.id || ''),
        email: String(data.user?.email || cleanEmail),
        name: String(data.user?.name || cleanEmail.split('@')[0]),
        role: data.user?.role === 'admin' ? 'admin' : 'user',
        createdAt: new Date().toISOString().split('T')[0],
        authMethod: 'cookie-jwt',
      };
      saveProfileCache(user);
      return { success: true };
    } catch (e: unknown) {
      return {
        success: false,
        error: e instanceof Error ? e.message : 'Unable to reach auth backend.',
      };
    }
  };

  const signup = async (name: string, email: string, pass: string) => {
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !pass || pass.length < 8) {
      return { success: false, error: 'Password must be at least 8 characters.' };
    }
    try {
      const res = await fetch('/api/v10/auth/register', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify({
          name: name.trim() || cleanEmail.split('@')[0],
          email: cleanEmail,
          password: pass,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        return { success: false, error: data.error || 'Registration failed.' };
      }
      const user: UserAccount = {
        id: String(data.user?.id || ''),
        email: String(data.user?.email || cleanEmail),
        name: String(data.user?.name || name || cleanEmail.split('@')[0]),
        role: data.user?.role === 'admin' ? 'admin' : 'user',
        createdAt: new Date().toISOString().split('T')[0],
        authMethod: 'cookie-jwt',
      };
      saveProfileCache(user);
      return { success: true };
    } catch (e: unknown) {
      return {
        success: false,
        error: e instanceof Error ? e.message : 'Unable to reach registration endpoint.',
      };
    }
  };

  const logout = () => {
    void fetch('/api/v10/auth/logout', {
      method: 'POST',
      credentials: 'include',
      headers: { 'X-Requested-With': 'XMLHttpRequest' },
    }).catch(() => {});
    saveProfileCache(null);
  };

  const requestPasswordReset = async (email: string) => {
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail.includes('@')) {
      return { success: false, message: 'Enter a valid email address.' };
    }
    try {
      const existingRaw = sessionStorage.getItem(RESET_CODES_STORAGE_KEY);
      const map = existingRaw ? (JSON.parse(existingRaw) as Record<string, string>) : {};
      delete map[cleanEmail];
      sessionStorage.setItem(RESET_CODES_STORAGE_KEY, JSON.stringify(map));
    } catch {
      // ignore
    }
    return {
      success: false,
      message:
        'Password recovery requires an email provider or restarting the server session. Create a new account on Sign Up to continue.',
    };
  };

  const confirmPasswordReset = async () => {
    return {
      success: false,
      message: 'Please register a fresh session account from the Sign Up tab.',
    };
  };

  return {
    currentUser,
    login,
    signup,
    logout,
    refreshSession: syncSessionFromBackend,
    requestPasswordReset,
    confirmPasswordReset,
  };
}
