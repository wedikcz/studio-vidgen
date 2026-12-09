'use client';

import { useSyncExternalStore } from 'react';

export interface UserAccount {
  id: string;
  email: string;
  name: string;
  role: 'user' | 'admin';
  createdAt: string;
}

interface StoredUserRecord {
  user: UserAccount;
  passHash: string;
}

const AUTH_STORAGE_KEY = 'pw_current_user_v1';
const USERS_STORAGE_KEY = 'pw_users_db_v1';
const RESET_CODES_STORAGE_KEY = 'pw_reset_codes_v1';

const DEFAULT_ADMIN: UserAccount = {
  id: 'admin-1',
  email: 'admin@pornworks.ai',
  name: 'Platform Administrator',
  role: 'admin',
  createdAt: '2026-01-01',
};

const DEFAULT_USER: UserAccount = {
  id: 'user-demo',
  email: 'creator@pornworks.ai',
  name: 'Studio Creator',
  role: 'user',
  createdAt: '2026-06-01',
};

async function hashPassword(password: string): Promise<string> {
  if (typeof window !== 'undefined' && window.crypto?.subtle) {
    const encoded = new TextEncoder().encode(`pw_salt_v1:${password}`);
    const digest = await window.crypto.subtle.digest('SHA-256', encoded);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  let h = 2166136261;
  for (let i = 0; i < password.length; i++) {
    h ^= password.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `fnv_${(h >>> 0).toString(16)}`;
}

// Precomputed fallback hashes for seeded demo accounts ('admin123' & 'password123')
const SEED_USERS_RAW: Record<string, { user: UserAccount; plain: string }> = {
  'admin@pornworks.ai': { user: DEFAULT_ADMIN, plain: 'admin123' },
  'creator@pornworks.ai': { user: DEFAULT_USER, plain: 'password123' },
};

async function ensureStoredUsers(): Promise<Record<string, StoredUserRecord>> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(USERS_STORAGE_KEY);
    if (raw) {
      return JSON.parse(raw) as Record<string, StoredUserRecord>;
    }
    const seeded: Record<string, StoredUserRecord> = {};
    for (const [email, entry] of Object.entries(SEED_USERS_RAW)) {
      seeded[email] = {
        user: entry.user,
        passHash: await hashPassword(entry.plain),
      };
    }
    localStorage.setItem(USERS_STORAGE_KEY, JSON.stringify(seeded));
    return seeded;
  } catch {
    return {};
  }
}

function saveStoredUsers(users: Record<string, StoredUserRecord>) {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(USERS_STORAGE_KEY, JSON.stringify(users));
  } catch {
    // ignore storage quota errors
  }
}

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
    return localStorage.getItem(AUTH_STORAGE_KEY) || 'null';
  } catch {
    return 'null';
  }
}

function getCurrentUserServerSnapshot(): string {
  return 'null';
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
    const users = await ensureStoredUsers();
    const record = users[cleanEmail];
    if (!record) {
      return { success: false, error: 'Account not found with this email address.' };
    }

    const incomingHash = await hashPassword(pass);
    // Support migrating any legacy plaintext demo record cleanly
    const matches = record.passHash === incomingHash || record.passHash === pass;
    if (!matches) {
      return { success: false, error: 'Incorrect password. Please try again.' };
    }

    if (record.passHash !== incomingHash) {
      record.passHash = incomingHash;
      saveStoredUsers(users);
    }

    try {
      localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(record.user));
      window.dispatchEvent(new Event('pw-auth-changed'));
      return { success: true };
    } catch (e: unknown) {
      return {
        success: false,
        error: e instanceof Error ? e.message : 'Login failed.',
      };
    }
  };

  const signup = async (name: string, email: string, pass: string) => {
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !pass || pass.length < 6) {
      return { success: false, error: 'Password must be at least 6 characters.' };
    }

    const users = await ensureStoredUsers();
    if (users[cleanEmail]) {
      return { success: false, error: 'An account with this email already exists.' };
    }

    const newUser: UserAccount = {
      id: `user-${Date.now()}`,
      email: cleanEmail,
      name: name.trim() || 'Studio Member',
      role: cleanEmail.includes('admin') ? 'admin' : 'user',
      createdAt: new Date().toISOString().split('T')[0],
    };

    users[cleanEmail] = {
      user: newUser,
      passHash: await hashPassword(pass),
    };
    saveStoredUsers(users);

    try {
      localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(newUser));
      window.dispatchEvent(new Event('pw-auth-changed'));
      return { success: true };
    } catch (e: unknown) {
      return {
        success: false,
        error: e instanceof Error ? e.message : 'Signup failed.',
      };
    }
  };

  const logout = () => {
    try {
      localStorage.removeItem(AUTH_STORAGE_KEY);
      window.dispatchEvent(new Event('pw-auth-changed'));
    } catch {
      // ignore
    }
  };

  const requestPasswordReset = async (email: string) => {
    const cleanEmail = email.trim().toLowerCase();
    const users = await ensureStoredUsers();
    if (!users[cleanEmail]) {
      return { success: false, message: 'No account found with this email address.' };
    }

    const code = String(Math.floor(100000 + Math.random() * 900000));
    try {
      const existingRaw = sessionStorage.getItem(RESET_CODES_STORAGE_KEY);
      const map = existingRaw ? (JSON.parse(existingRaw) as Record<string, string>) : {};
      map[cleanEmail] = code;
      sessionStorage.setItem(RESET_CODES_STORAGE_KEY, JSON.stringify(map));
    } catch {
      // ignore sessionStorage fallback
    }

    return {
      success: true,
      verificationCode: code,
      message: `Recovery code generated for ${cleanEmail}. Enter the 6-digit code below to set a new password.`,
    };
  };

  const confirmPasswordReset = async (
    email: string,
    code: string,
    newPassword: string
  ) => {
    const cleanEmail = email.trim().toLowerCase();
    if (!newPassword || newPassword.length < 6) {
      return { success: false, message: 'New password must be at least 6 characters.' };
    }

    let expectedCode = '';
    try {
      const existingRaw = sessionStorage.getItem(RESET_CODES_STORAGE_KEY);
      const map = existingRaw ? (JSON.parse(existingRaw) as Record<string, string>) : {};
      expectedCode = map[cleanEmail] || '';
      if (expectedCode && expectedCode === code.trim()) {
        delete map[cleanEmail];
        sessionStorage.setItem(RESET_CODES_STORAGE_KEY, JSON.stringify(map));
      }
    } catch {
      expectedCode = '';
    }

    if (!expectedCode || expectedCode !== code.trim()) {
      return { success: false, message: 'Invalid or expired recovery code.' };
    }

    const users = await ensureStoredUsers();
    const record = users[cleanEmail];
    if (!record) {
      return { success: false, message: 'Account no longer exists.' };
    }

    record.passHash = await hashPassword(newPassword);
    saveStoredUsers(users);

    return {
      success: true,
      message: 'Password updated! You can now sign in with your new password.',
    };
  };

  return {
    currentUser,
    login,
    signup,
    logout,
    requestPasswordReset,
    confirmPasswordReset,
  };
}
