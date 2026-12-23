'use client';

import React from 'react';
import { Search, SlidersHorizontal, Image as ImageIcon, Video, Film, X } from 'lucide-react';
import { MediaType, SortOption } from '@/lib/types';
import { TAG_OPTIONS } from '@/lib/data';
import { useTranslations } from '@/lib/i18n';

interface ToolbarAndChipsProps {
  activeMode: MediaType;
  onSelectMode: (mode: MediaType) => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  sortBy: SortOption;
  onSortChange: (sort: SortOption) => void;
  activeTag: string;
  onSelectTag: (tag: string) => void;
  totalResults: number;
}

export default function ToolbarAndChips({
  activeMode,
  onSelectMode,
  searchQuery,
  onSearchChange,
  sortBy,
  onSortChange,
  activeTag,
  onSelectTag,
  totalResults,
}: ToolbarAndChipsProps) {
  const t = useTranslations();
  const modes: { id: MediaType; label: string; icon: typeof ImageIcon }[] = [
    { id: 'image', label: t.toolbar.image, icon: ImageIcon },
    { id: 'video', label: t.toolbar.video, icon: Video },
    { id: 'flick', label: t.toolbar.flick, icon: Film },
  ];

  return (
    <div id="galleryToolbar" className="w-full space-y-4 pt-4 pb-2">
      {/* Top Toolbar row */}
      <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
        {/* Mode Tabs */}
        <div className="flex items-center p-1 rounded-xl bg-[#171724] border border-[#262636] shrink-0">
          {modes.map((m) => {
            const Icon = m.icon;
            const isActive = activeMode === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => onSelectMode(m.id)}
                className={`flex items-center gap-2 px-5 py-2 rounded-lg text-xs sm:text-sm font-bold transition-all cursor-pointer ${
                  isActive
                    ? 'bg-gradient-to-r from-[#e23be2] to-[#7b5cff] text-white shadow-[0_2px_12px_rgba(226,59,226,0.35)]'
                    : 'text-[#9a9ab0] hover:text-white hover:bg-[#1e1e2f]'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{m.label}</span>
              </button>
            );
          })}
        </div>

        {/* Search and Sort */}
        <div className="flex flex-1 items-center gap-2.5 max-w-2xl">
          {/* Search Box */}
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#9a9ab0] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              id="q"
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              autoComplete="off"
              autoCorrect="off"
              spellCheck="false"
              suppressHydrationWarning
              placeholder={t.toolbar.searchPlaceholder}
              className="w-full pl-9 pr-8 py-2.5 rounded-xl bg-[#171724] border border-[#262636] text-white text-sm placeholder-[#9a9ab0]/70 focus:outline-none focus:border-[#e23be2] transition-colors"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#9a9ab0] hover:text-white p-1 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Sort Dropdown */}
          <div className="relative shrink-0">
            <select
              id="orderBy"
              value={sortBy}
              onChange={(e) => onSortChange(e.target.value as SortOption)}
              autoComplete="off"
              suppressHydrationWarning
              className="appearance-none pl-3.5 pr-8 py-2.5 rounded-xl bg-[#171724] border border-[#262636] text-xs sm:text-sm font-semibold text-white focus:outline-none focus:border-[#e23be2] cursor-pointer"
            >
              <option value="likes">{t.toolbar.sortLikes}</option>
              <option value="recent">{t.toolbar.sortRecent}</option>
              <option value="popular">{t.toolbar.sortPopular}</option>
            </select>
            <SlidersHorizontal className="w-3.5 h-3.5 text-[#9a9ab0] absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          </div>
        </div>
      </div>

      {/* Tag Chips Row */}
      <div className="flex items-center justify-between gap-3 pt-1 overflow-x-auto pb-1 scrollbar-none">
        <div id="chips" className="flex items-center gap-2 flex-wrap">
          {TAG_OPTIONS.map((item) => {
            const isSelected = activeTag.toLowerCase() === item.tag.toLowerCase();
            return (
              <button
                key={item.id || 'all'}
                type="button"
                onClick={() => onSelectTag(item.tag)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer shrink-0 border ${
                  isSelected
                    ? 'bg-gradient-to-r from-[#e23be2] to-[#7b5cff] text-white border-transparent shadow-[0_2px_10px_rgba(226,59,226,0.3)]'
                    : 'bg-[#171724] text-[#9a9ab0] border-[#262636] hover:text-white hover:border-[#e23be2]/40'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        {/* Counter Info */}
        <div className="text-[11px] text-[#9a9ab0] shrink-0 hidden sm:block">
          {t.toolbar.showing} <span className="text-white font-bold">{totalResults}</span> {t.toolbar.creations}
        </div>
      </div>
    </div>
  );
}
