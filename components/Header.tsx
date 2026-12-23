'use client';

import React, { useState, useEffect, useRef } from 'react';
import { Globe, Menu, X, ChevronDown, Check, Cpu } from 'lucide-react';
import { LANGUAGES } from '@/lib/data';
import { Language, MediaType } from '@/lib/types';
import { useLanguage } from '@/lib/storageHooks';
import { useTranslations } from '@/lib/i18n';
import { findOpenWeightModel, useOpenWeightPreferences } from '@/lib/openWeightModels';
import UserProfileMenu from './UserProfileMenu';
import OpenWeightHubModal, { type HubSection } from './OpenWeightHubModal';

export type AppNavTab = 'director' | MediaType | 'gallery' | 'mcp';

interface HeaderProps {
  activeTab: AppNavTab;
  onSelectTab: (tab: AppNavTab) => void;
  onOpenAuth: (tab: 'login' | 'signup') => void;
  onOpenModeration: () => void;
  onOpenSuperpowers?: () => void;
  onSelectMyCreations: (subTab?: 'creations' | 'history') => void;
  isMyCreationsActive: boolean;
  myCreationsTab?: 'creations' | 'history';
  onOpenHub?: (section: HubSection) => void;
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
  onOpenHub,
}: HeaderProps) {
  const [selectedLang, setSelectedLang] = useLanguage();
  const t = useTranslations();
  const { prefs } = useOpenWeightPreferences();
  const activeTextModel = findOpenWeightModel(prefs.textModelId, 'text');
  const [isLangOpen, setIsLangOpen] = useState(false);
  const [isHubOpen, setIsHubOpen] = useState(false);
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
    { label: t.nav.director, key: 'director' },
    { label: t.nav.studio, key: 'image' },
    { label: t.nav.video, key: 'video' },
    { label: t.nav.gallery, key: 'gallery' },
    { label: t.nav.registry, key: 'mcp' },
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
          AetherCut <span className="gradient-text font-extrabold">Studio</span>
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
              {t.nav.superpowers}
            </button>
          )}
        </nav>

        {/* Zone 3: Open-Weight Hub, Language & Account */}
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => (onOpenHub ? onOpenHub('models') : setIsHubOpen(true))}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#13131c] border border-[#2a2a3f] hover:border-[#e23be2]/60 text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            title="Open-Weight Models, Full-Duplex SSE & Hugging Face Hub (Zero API Keys)"
          >
            <Cpu className="w-3.5 h-3.5 text-[#e23be2]" />
            <span className="hidden lg:inline">{activeTextModel.name}</span>
            <span className="hidden sm:inline lg:hidden">Models</span>
          </button>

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
                  {t.nav.languageLabel} ({LANGUAGES.length})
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
              <span>{t.nav.superpowers}</span>
              <span className="text-xs text-[#e23be2]">→</span>
            </button>
          )}
        </div>
      )}
      {!onOpenHub && (
        <OpenWeightHubModal
          isOpen={isHubOpen}
          onClose={() => setIsHubOpen(false)}
          onOpenFullRegistry={() => {
            setIsHubOpen(false);
            onSelectTab('mcp');
          }}
        />
      )}
    </header>
  );
}
