'use client';

import React, { useState, useEffect, useRef } from 'react';
import { Globe, Menu, X, ChevronDown, Check } from 'lucide-react';
import { LANGUAGES } from '@/lib/data';
import { Language, MediaType } from '@/lib/types';
import { useLanguage } from '@/lib/storageHooks';
import UserProfileMenu from './UserProfileMenu';

export type AppNavTab = 'director' | MediaType | 'gallery';

interface HeaderProps {
  activeTab: AppNavTab;
  onSelectTab: (tab: AppNavTab) => void;
  onOpenAuth: (tab: 'login' | 'signup') => void;
  onOpenModeration: () => void;
  onOpenSuperpowers?: () => void;
  onSelectMyCreations: (subTab?: 'creations' | 'history') => void;
  isMyCreationsActive: boolean;
  myCreationsTab?: 'creations' | 'history';
}

export default function Header({
  activeTab,
  onSelectTab,
  onOpenAuth,
  onOpenModeration,
  onOpenSuperpowers,
  onSelectMyCreations,
  isMyCreationsActive,
  myCreationsTab = 'creations',
}: HeaderProps) {
  const [selectedLang, setSelectedLang] = useLanguage();
  const [isLangOpen, setIsLangOpen] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const langDropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (langDropdownRef.current && !langDropdownRef.current.contains(e.target as Node)) {
        setIsLangOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleSelectLanguage = (lang: Language) => {
    setSelectedLang(lang);
    setIsLangOpen(false);
  };

  const navItems: { label: string; key: AppNavTab }[] = [
    { label: 'AI Director', key: 'director' },
    { label: 'Studio', key: 'image' },
    { label: 'Video', key: 'video' },
    { label: 'Gallery', key: 'gallery' },
  ];

  return (
    <header
      id="mainHeader"
      className="sticky top-0 z-40 w-full bg-[#0b0b10]/95 backdrop-blur-md border-b border-[#1f1f2d]"
    >
      <div className="w-full max-w-[1600px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Single-element Brand Wordmark */}
        <button
          type="button"
          onClick={() => onSelectTab('director')}
          className="text-lg font-extrabold tracking-tight text-white whitespace-nowrap shrink-0 cursor-pointer bg-transparent border-0 p-0"
        >
          PornWorks <span className="gradient-text font-extrabold">AI</span>
        </button>

        {/* Zone 2: Clean Desktop Navigation Links (5 concise items) */}
        <nav className="hidden md:flex items-center gap-6">
          {navItems.map((item) => {
            const isActive = activeTab === item.key && !isMyCreationsActive;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => onSelectTab(item.key)}
                className={`py-1.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b-2 ${
                  isActive
                    ? 'text-white border-[#e23be2]'
                    : 'text-[#9494a8] border-transparent hover:text-white'
                }`}
              >
                {item.label}
              </button>
            );
          })}
          {onOpenSuperpowers && (
            <button
              type="button"
              onClick={onOpenSuperpowers}
              className="py-1.5 text-sm font-medium text-[#e23be2] hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b-2 border-transparent"
            >
              AI Superpowers
            </button>
          )}
        </nav>

        {/* Zone 3: Account & Language Action */}
        <div className="flex items-center gap-3 shrink-0">
          <div className="relative" ref={langDropdownRef}>
            <button
              id="langBtn"
              type="button"
              onClick={() => setIsLangOpen(!isLangOpen)}
              className="hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#13131c] border border-[#232332] text-[#e4e4ef] hover:border-[#38384f] text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Globe className="w-3.5 h-3.5 text-[#7b5cff]" />
              <span>{selectedLang.code.toUpperCase()}</span>
              <ChevronDown className="w-3.5 h-3.5 text-[#9494a8]" />
            </button>

            {isLangOpen && (
              <div
                id="langMenu"
                className="absolute right-0 top-full mt-2 w-56 max-h-72 overflow-y-auto rounded-xl bg-[#13131c] border border-[#232332] shadow-2xl p-1.5 z-50"
              >
                <div className="px-3 py-1.5 text-[11px] font-semibold text-[#9494a8] border-b border-[#232332] mb-1">
                  Language ({LANGUAGES.length} supported)
                </div>
                {LANGUAGES.map((lang) => {
                  const isSelected = selectedLang.code === lang.code;
                  return (
                    <button
                      key={lang.code}
                      type="button"
                      onClick={() => handleSelectLanguage(lang)}
                      className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium text-left transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-[#1c1c28] text-[#e23be2]'
                          : 'text-[#9494a8] hover:text-white hover:bg-[#171724]'
                      }`}
                    >
                      <span className="flex items-center gap-2">
                        <span>{lang.flagEmoji}</span>
                        <span className="text-white">{lang.name}</span>
                      </span>
                      {isSelected && <Check className="w-3.5 h-3.5 text-[#e23be2]" />}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <UserProfileMenu
            onOpenAuth={onOpenAuth}
            onOpenModeration={onOpenModeration}
            onSelectMyCreations={onSelectMyCreations}
            isMyCreationsActive={isMyCreationsActive}
            myCreationsTab={myCreationsTab}
          />

          <button
            id="burger"
            type="button"
            onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
            className="md:hidden p-2 rounded-lg bg-[#13131c] border border-[#232332] text-white hover:text-[#e23be2] transition-colors cursor-pointer"
            aria-label="Toggle navigation menu"
          >
            {isMobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer Menu */}
      {isMobileMenuOpen && (
        <div
          id="mobileNav"
          className="md:hidden bg-[#111118] border-b border-[#232332] px-4 py-3 flex flex-col gap-1.5"
        >
          {navItems.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => {
                onSelectTab(item.key);
                setIsMobileMenuOpen(false);
              }}
              className={`flex items-center justify-between w-full px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                activeTab === item.key && !isMyCreationsActive
                  ? 'bg-[#1c1c28] text-white'
                  : 'text-[#9494a8] hover:text-white hover:bg-[#171724]'
              }`}
            >
              <span>{item.label}</span>
              <span className="text-xs text-[#7b5cff]">→</span>
            </button>
          ))}
          {onOpenSuperpowers && (
            <button
              type="button"
              onClick={() => {
                onOpenSuperpowers();
                setIsMobileMenuOpen(false);
              }}
              className="flex items-center justify-between w-full px-3.5 py-2.5 rounded-lg text-sm font-medium text-[#e23be2] hover:bg-[#171724] transition-colors cursor-pointer"
            >
              <span>AI Superpowers</span>
              <span className="text-xs text-[#e23be2]">→</span>
            </button>
          )}
        </div>
      )}
    </header>
  );
}
