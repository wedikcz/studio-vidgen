'use client';

import React, { useState, useRef, useEffect } from 'react';
import { LogOut, ShieldAlert, ChevronDown, Check, FolderHeart, History } from 'lucide-react';
import { useAuth } from '@/lib/auth';
import { useGenerationHistory } from '@/lib/history';
import { useTranslations } from '@/lib/i18n';

interface UserProfileMenuProps {
  onOpenAuth: (tab: 'login' | 'signup') => void;
  onOpenModeration: () => void;
  onSelectMyCreations: (subTab?: 'creations' | 'history') => void;
  isMyCreationsActive: boolean;
  myCreationsTab?: 'creations' | 'history';
}

export default function UserProfileMenu({
  onOpenAuth,
  onOpenModeration,
  onSelectMyCreations,
  isMyCreationsActive,
  myCreationsTab = 'creations',
}: UserProfileMenuProps) {
  const { currentUser, logout } = useAuth();
  const { history } = useGenerationHistory(currentUser?.id);
  const t = useTranslations();
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  if (!currentUser) {
    return (
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => onOpenAuth('login')}
          className="px-3.5 py-2 rounded-xl text-xs font-bold text-[#f2f2f7] bg-[#171724] border border-[#262636] hover:border-[#e23be2]/50 transition-all cursor-pointer"
        >
          {t.auth.signIn}
        </button>
        <button
          type="button"
          onClick={() => onOpenAuth('signup')}
          className="px-3.5 py-2 rounded-xl text-xs font-bold text-white bg-gradient-to-r from-[#e23be2] to-[#7b5cff] hover:brightness-110 transition-all cursor-pointer shadow-[0_0_15px_rgba(226,59,226,0.2)]"
        >
          {t.auth.signUp}
        </button>
      </div>
    );
  }

  return (
    <div className="relative" ref={dropdownRef}>
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="flex items-center gap-2.5 px-3 py-1.5 rounded-xl bg-[#171724] border border-[#262636] hover:border-[#e23be2]/50 text-white transition-all cursor-pointer"
      >
        <span className="w-6 h-6 rounded-lg bg-gradient-to-br from-[#e23be2] to-[#7b5cff] flex items-center justify-center text-white text-[11px] font-black">
          {currentUser.name.charAt(0).toUpperCase()}
        </span>
        <span className="hidden sm:flex flex-col text-left">
          <span className="text-xs font-bold leading-tight text-white truncate max-w-[100px]">
            {currentUser.name}
          </span>
          <span className="text-[10px] text-[#9a9ab0] uppercase tracking-wider font-semibold">
            {currentUser.role}
          </span>
        </span>
        <ChevronDown className="w-3.5 h-3.5 text-[#9a9ab0]" />
      </button>

      {isOpen && (
        <div className="absolute right-0 top-full mt-2 w-64 bg-[#13131c] border border-[#262636] rounded-2xl shadow-2xl p-1.5 z-50 animate-in fade-in slide-in-from-top-2 duration-150">
          <div className="px-3 py-2.5 border-b border-[#262636] mb-1">
            <div className="text-xs font-bold text-white">{currentUser.name}</div>
            <div className="text-[11px] text-[#9a9ab0] truncate">{currentUser.email}</div>
          </div>

          <button
            type="button"
            onClick={() => {
              onSelectMyCreations('creations');
              setIsOpen(false);
            }}
            className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
              isMyCreationsActive && myCreationsTab === 'creations'
                ? 'bg-[#171724] text-[#e23be2]'
                : 'text-[#9a9ab0] hover:text-white hover:bg-[#171724]'
            }`}
          >
            <span className="flex items-center gap-2">
              <FolderHeart className="w-4 h-4 text-[#e23be2]" />
              <span>{t.auth.myCreations}</span>
            </span>
            {isMyCreationsActive && myCreationsTab === 'creations' && (
              <Check className="w-3.5 h-3.5 text-[#e23be2]" />
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              onSelectMyCreations('history');
              setIsOpen(false);
            }}
            className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
              isMyCreationsActive && myCreationsTab === 'history'
                ? 'bg-[#171724] text-[#7b5cff]'
                : 'text-[#9a9ab0] hover:text-white hover:bg-[#171724]'
            }`}
          >
            <span className="flex items-center gap-2">
              <History className="w-4 h-4 text-[#7b5cff]" />
              <span>{t.auth.history}</span>
            </span>
            <span className="px-1.5 py-0.5 rounded-md bg-[#202030] text-[10px] font-mono text-white">
              {history.length}
            </span>
          </button>

          {currentUser.role === 'admin' && (
            <button
              type="button"
              onClick={() => {
                onOpenModeration();
                setIsOpen(false);
              }}
              className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold text-amber-400 hover:bg-[#171724] transition-colors cursor-pointer"
            >
              <ShieldAlert className="w-4 h-4 text-amber-400" />
              <span>{t.auth.moderation}</span>
            </button>
          )}

          <div className="my-1 border-t border-[#262636]" />

          <button
            type="button"
            onClick={() => {
              logout();
              setIsOpen(false);
            }}
            className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>{t.auth.signOut}</span>
          </button>
        </div>
      )}
    </div>
  );
}
