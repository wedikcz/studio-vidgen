'use client';

import React, { useState, useRef, useEffect } from 'react';
import {
  FolderOpen,
  Plus,
  Copy,
  Trash2,
  Check,
  ChevronDown,
  Save,
} from 'lucide-react';
import type { DirectorScriptProject } from '@/lib/directorTypes';
import { useTranslations } from '@/lib/i18n';

interface DirectorProjectSwitcherProps {
  projects: DirectorScriptProject[];
  activeProjectId: string;
  onSwitchProject: (projectId: string) => void;
  onCreateProject: (title?: string) => void;
  onDuplicateProject: (projectId: string) => void;
  onDeleteProject: (projectId: string) => void;
  onSaveProject: () => void;
}

export default function DirectorProjectSwitcher({
  projects,
  activeProjectId,
  onSwitchProject,
  onCreateProject,
  onDuplicateProject,
  onDeleteProject,
  onSaveProject,
}: DirectorProjectSwitcherProps) {
  const t = useTranslations();
  const [isOpen, setIsOpen] = useState(false);
  const [savedFlash, setSavedFlash] = useState(false);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
        setPendingDeleteId(null);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const handleSaveClick = () => {
    onSaveProject();
    setSavedFlash(true);
    setTimeout(() => setSavedFlash(false), 1600);
  };

  return (
    <div className="relative flex items-center gap-1.5" ref={containerRef}>
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#0b0b10] border border-[#232332] hover:border-[#38384f] text-xs font-semibold text-[#e4e4ef] transition-colors cursor-pointer whitespace-nowrap"
        title={t.director.projects}
      >
        <FolderOpen className="w-3.5 h-3.5 text-[#7b5cff]" />
        <span className="hidden xl:inline">{t.director.projects}</span>
        <span className="px-1.5 py-0.5 rounded bg-[#1c1c28] text-[10px] font-mono text-white">
          {projects.length}
        </span>
        <ChevronDown className="w-3 h-3 text-[#9494a8]" />
      </button>

      <button
        type="button"
        onClick={handleSaveClick}
        className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#0b0b10] border border-[#232332] hover:border-emerald-500/40 text-xs font-semibold text-[#c6c6d8] hover:text-white transition-colors cursor-pointer whitespace-nowrap"
        title={t.director.save}
      >
        {savedFlash ? (
          <Check className="w-3.5 h-3.5 text-emerald-400" />
        ) : (
          <Save className="w-3.5 h-3.5 text-[#9494a8]" />
        )}
        <span className="hidden xl:inline">
          {savedFlash ? t.director.saved : t.director.save}
        </span>
      </button>

      {isOpen && (
        <div className="absolute left-0 top-full mt-2 w-80 max-w-[calc(100vw-2rem)] rounded-xl bg-[#13131c] border border-[#262636] shadow-2xl p-2 z-50">
          <div className="flex items-center justify-between px-2 py-1.5 border-b border-[#232332] mb-1.5">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#9494a8]">
              {t.director.projectLibrary} ({projects.length})
            </span>
            <button
              type="button"
              onClick={() => {
                onCreateProject();
                setIsOpen(false);
              }}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-gradient-to-r from-[#e23be2] to-[#7b5cff] text-white text-[11px] font-bold hover:brightness-110 transition-all cursor-pointer"
            >
              <Plus className="w-3 h-3" />
              <span>{t.director.newProject}</span>
            </button>
          </div>

          <div className="max-h-72 overflow-y-auto space-y-1">
            {projects.map((item) => {
              const isActive = item.id === activeProjectId;
              const isConfirmingDelete = pendingDeleteId === item.id;
              return (
                <div
                  key={item.id}
                  className={`group flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg border transition-colors ${
                    isActive
                      ? 'bg-[#1c1c28] border-[#e23be2]/40'
                      : 'bg-[#0e0e16] border-transparent hover:border-[#2a2a3e]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      onSwitchProject(item.id);
                      setIsOpen(false);
                    }}
                    className="min-w-0 flex-1 text-left cursor-pointer"
                  >
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`text-xs font-bold truncate ${
                          isActive ? 'text-white' : 'text-[#d5d5e6]'
                        }`}
                      >
                        {item.title || 'Untitled Director Cut'}
                      </span>
                      {isActive && <Check className="w-3 h-3 text-[#e23be2] shrink-0" />}
                    </div>
                    <div className="text-[10px] font-mono text-[#9494a8] mt-0.5 truncate">
                      {item.scenes.length} scenes · {item.aspectRatio} · {item.resolution}
                    </div>
                  </button>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDuplicateProject(item.id);
                        setIsOpen(false);
                      }}
                      className="p-1.5 rounded-md text-[#9494a8] hover:text-white hover:bg-[#262638] transition-colors cursor-pointer"
                      title={t.director.duplicate}
                      aria-label={t.director.duplicate}
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>

                    {projects.length > 1 && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          if (isConfirmingDelete) {
                            onDeleteProject(item.id);
                            setPendingDeleteId(null);
                          } else {
                            setPendingDeleteId(item.id);
                          }
                        }}
                        className={`px-1.5 py-1 rounded-md text-[10px] font-bold transition-colors cursor-pointer ${
                          isConfirmingDelete
                            ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                            : 'text-[#9494a8] hover:text-rose-400 hover:bg-rose-500/10'
                        }`}
                        title={t.director.delete}
                        aria-label={t.director.delete}
                      >
                        {isConfirmingDelete ? t.director.confirm : <Trash2 className="w-3.5 h-3.5" />}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
