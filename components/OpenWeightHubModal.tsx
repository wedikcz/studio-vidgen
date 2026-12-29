'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  X,
  Cpu,
  Radio,
  ExternalLink,
  Check,
  Loader2,
  RefreshCw,
  Search,
  Activity,
  Film,
  Image as ImageIcon,
  MessageSquareText,
  Mic,
  ShieldCheck,
  KeyRound,
  Wrench,
  Server,
} from 'lucide-react';
import {
  OPEN_WEIGHT_MODELS,
  type OpenWeightCategory,
  useOpenWeightPreferences,
} from '@/lib/openWeightModels';
import type { HfHubItem } from '@/lib/openWeightServer';
import {
  JwtAuthPanel,
  McpBiFrostPanel,
  FreeHostingGuidePanel,
  BackendSettingsPanel,
} from '@/components/GatewayPanels';
import { useTranslations } from '@/lib/i18n';
import { motion } from 'motion/react';
import {
  computeTabDirection,
  type SlideDirection,
  TAB_INDICATOR_SPRING,
} from '@/lib/tabMotion';
import AnimatedTabPanel from './AnimatedTabPanel';

interface OpenWeightHubModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialSection?: HubSection;
  onOpenFullRegistry?: () => void;
}

export type HubSection = 'models' | 'jwt' | 'mcp' | 'backends' | 'hosting';
const HUB_SECTIONS: readonly HubSection[] = ['models', 'jwt', 'mcp', 'backends', 'hosting'];

const CATEGORIES: Array<{
  id: OpenWeightCategory;
  label: string;
  icon: typeof MessageSquareText;
}> = [
  { id: 'text', label: 'Text & Script', icon: MessageSquareText },
  { id: 'image', label: 'Image', icon: ImageIcon },
  { id: 'video', label: 'Video', icon: Film },
  { id: 'audio', label: 'Voice & Audio', icon: Mic },
];

export default function OpenWeightHubModal({
  isOpen,
  onClose,
  initialSection = 'models',
  onOpenFullRegistry,
}: OpenWeightHubModalProps) {
  const t = useTranslations();
  const { prefs, updatePrefs } = useOpenWeightPreferences();
  const [activeSection, setActiveSection] = useState<HubSection>(initialSection);
  const [sectionDirection, setSectionDirection] = useState<SlideDirection>(1);

  const SECTIONS: Array<{ id: HubSection; label: string; icon: typeof Cpu }> = [
    { id: 'models', label: t.hub.tabModels, icon: Cpu },
    { id: 'jwt', label: t.hub.tabJwt, icon: KeyRound },
    { id: 'mcp', label: t.hub.tabMcp, icon: Wrench },
    { id: 'backends', label: t.hub.tabBackends, icon: Radio },
    { id: 'hosting', label: t.hub.tabHosting, icon: Server },
  ];
  const [activeCategory, setActiveCategory] = useState<OpenWeightCategory>('video');
  const [searchQuery, setSearchQuery] = useState('');
  const [hubModels, setHubModels] = useState<HfHubItem[]>([]);
  const [hubSpaces, setHubSpaces] = useState<HfHubItem[]>([]);
  const [hubSource, setHubSource] = useState<string>('');
  const [isLoadingHub, setIsLoadingHub] = useState(false);
  const [pingStatus, setPingStatus] = useState<
    Record<string, { loading?: boolean; stage?: string; reachable?: boolean }>
  >({});

  const loadHfHub = useCallback(async (category: OpenWeightCategory, query: string) => {
    setIsLoadingHub(true);
    try {
      const params = new URLSearchParams({ category, limit: '6' });
      if (query.trim()) params.set('q', query.trim());
      const res = await fetch(`/api/hf/hub?${params.toString()}`);
      if (!res.ok) throw new Error('Failed to load HF Hub');
      const data = await res.json();
      setHubModels(Array.isArray(data.models) ? data.models : []);
      setHubSpaces(Array.isArray(data.spaces) ? data.spaces : []);
      setHubSource(data.source === 'huggingface-live' ? 'Live hf.co API' : 'Curated Open Catalog');
    } catch {
      setHubSource('Offline Fallback');
    } finally {
      setIsLoadingHub(false);
    }
  }, []);

  useEffect(() => {
    if (!isOpen || activeSection !== 'models') return;
    let cancelled = false;
    const params = new URLSearchParams({ category: activeCategory, limit: '6' });
    fetch(`/api/hf/hub?${params.toString()}`)
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error('Failed'))))
      .then((data) => {
        if (cancelled) return;
        setHubModels(Array.isArray(data.models) ? data.models : []);
        setHubSpaces(Array.isArray(data.spaces) ? data.spaces : []);
        setHubSource(data.source === 'huggingface-live' ? 'Live hf.co API' : 'Curated Open Catalog');
      })
      .catch(() => {
        if (!cancelled) setHubSource('Offline Fallback');
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen, activeCategory, activeSection]);

  if (!isOpen) return null;

  const selectedIdForCategory = (cat: OpenWeightCategory): string => {
    if (cat === 'text') return prefs.textModelId;
    if (cat === 'image') return prefs.imageModelId;
    if (cat === 'video') return prefs.videoModelId;
    return prefs.audioModelId;
  };

  const selectModel = (cat: OpenWeightCategory, id: string) => {
    if (cat === 'text') updatePrefs({ textModelId: id });
    else if (cat === 'image') updatePrefs({ imageModelId: id });
    else if (cat === 'video') updatePrefs({ videoModelId: id });
    else updatePrefs({ audioModelId: id });
  };

  const handlePingSpace = async (spaceId: string) => {
    setPingStatus((prev) => ({ ...prev, [spaceId]: { loading: true } }));
    try {
      const res = await fetch('/api/hf/hub', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'ping', spaceId }),
      });
      const data = await res.json();
      setPingStatus((prev) => ({
        ...prev,
        [spaceId]: { loading: false, stage: data.stage, reachable: Boolean(data.reachable) },
      }));
    } catch {
      setPingStatus((prev) => ({
        ...prev,
        [spaceId]: { loading: false, stage: 'ERROR', reachable: false },
      }));
    }
  };

  const categoryModels = OPEN_WEIGHT_MODELS.filter((m) => m.category === activeCategory);
  const activeModelId = selectedIdForCategory(activeCategory);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-4xl max-h-[88vh] flex flex-col rounded-2xl bg-[#111118] border border-[#262636] shadow-2xl overflow-hidden"
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#1f1f2d] flex items-center justify-between gap-4 bg-[#14141f]">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#e23be2] to-[#7b5cff] flex items-center justify-center shrink-0">
              <Cpu className="w-4.5 h-4.5 text-white" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="text-sm sm:text-base font-bold text-white truncate">
                  {t.hub.title}
                </h2>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-[10px] font-bold text-emerald-300 shrink-0">
                  <ShieldCheck className="w-3 h-3" />
                  {t.hub.zeroApiKeys}
                </span>
              </div>
              <p className="text-xs text-[#9494a8] truncate">
                {t.hub.subtitle}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg bg-[#1c1c28] text-[#9494a8] hover:text-white transition-colors cursor-pointer"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Top-Level Section Tabs */}
        <div className="px-5 pt-2.5 border-b border-[#1f1f2d] flex items-center gap-1.5 overflow-x-auto bg-[#0e0e16]">
          {SECTIONS.map((sec) => {
            const Icon = sec.icon;
            const active = activeSection === sec.id;
            return (
              <button
                key={sec.id}
                type="button"
                onClick={() => {
                  setSectionDirection(computeTabDirection(HUB_SECTIONS, activeSection, sec.id));
                  setActiveSection(sec.id);
                }}
                className={`relative flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'text-white bg-[#161624]/60 rounded-t-lg'
                    : 'text-[#9494a8] hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{sec.label}</span>
                {active && (
                  <motion.span
                    layoutId="hubModalActiveSection"
                    transition={TAB_INDICATOR_SPRING}
                    className="absolute inset-x-0 bottom-0 h-0.5 bg-[#7b5cff]"
                  />
                )}
              </button>
            );
          })}
        </div>

        <AnimatedTabPanel tabKey={activeSection} direction={sectionDirection} distancePx={18} className="flex-1 min-h-0 flex flex-col">
        {activeSection === 'models' ? (
          <>
        {/* Full-Duplex SSE + HF.co Control Bar */}
        <div className="px-5 py-3 border-b border-[#1f1f2d] bg-[#0e0e16] flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => updatePrefs({ fullDuplexSse: !prefs.fullDuplexSse })}
              className={`flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs font-bold transition-colors cursor-pointer ${
                prefs.fullDuplexSse
                  ? 'bg-[#e23be2]/15 border-[#e23be2]/50 text-white'
                  : 'bg-[#171724] border-[#262636] text-[#9494a8]'
              }`}
            >
              <Radio
                className={`w-3.5 h-3.5 ${
                  prefs.fullDuplexSse ? 'text-[#e23be2] animate-pulse' : 'text-[#6d6d85]'
                }`}
              />
              <span>Full-Duplex SSE: {prefs.fullDuplexSse ? 'ON' : 'OFF'}</span>
            </button>

            <button
              type="button"
              onClick={() => updatePrefs({ hfSpacesEnabled: !prefs.hfSpacesEnabled })}
              className={`flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs font-bold transition-colors cursor-pointer ${
                prefs.hfSpacesEnabled
                  ? 'bg-[#7b5cff]/15 border-[#7b5cff]/50 text-white'
                  : 'bg-[#171724] border-[#262636] text-[#9494a8]'
              }`}
            >
              <Activity
                className={`w-3.5 h-3.5 ${
                  prefs.hfSpacesEnabled ? 'text-[#7b5cff]' : 'text-[#6d6d85]'
                }`}
              />
              <span>HF.co Free Modules: {prefs.hfSpacesEnabled ? 'ON' : 'OFF'}</span>
            </button>
          </div>

          <span className="text-[11px] font-mono text-[#9494a8]">
            {hubSource || 'Connecting to hf.co…'}
          </span>
        </div>

        {/* Category Tabs */}
        <div className="px-5 pt-3 border-b border-[#1f1f2d] flex items-center gap-2 overflow-x-auto bg-[#111118]">
          {CATEGORIES.map((cat) => {
            const Icon = cat.icon;
            const active = activeCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setActiveCategory(cat.id)}
                className={`flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'text-white border-[#e23be2]'
                    : 'text-[#9494a8] border-transparent hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{cat.label}</span>
              </button>
            );
          })}
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-5 space-y-6">
          {/* Curated Best Open-Weight Models Selector */}
          <div>
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#9494a8]">
                Active Open-Weight Engine ({categoryModels.length} options)
              </h3>
              <span className="text-[11px] text-emerald-400 font-medium">
                Automatic fallback enabled
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {categoryModels.map((model) => {
                const isSelected = model.id === activeModelId;
                const ping = model.hfSpace ? pingStatus[model.hfSpace] : undefined;
                return (
                  <div
                    key={model.id}
                    className={`rounded-xl border p-3.5 transition-all flex flex-col justify-between gap-2.5 ${
                      isSelected
                        ? 'bg-[#1a182b] border-[#e23be2]/60 shadow-[0_0_18px_rgba(226,59,226,0.12)]'
                        : 'bg-[#151520] border-[#232334] hover:border-[#38384f]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => selectModel(activeCategory, model.id)}
                      className="text-left cursor-pointer"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="text-sm font-bold text-white truncate">{model.name}</span>
                          <span className="px-1.5 py-0.5 rounded bg-[#232338] text-[10px] font-semibold text-[#c6c6d8] shrink-0">
                            {model.badge}
                          </span>
                        </div>
                        {isSelected && (
                          <span className="w-5 h-5 rounded-full bg-[#e23be2] flex items-center justify-center shrink-0">
                            <Check className="w-3 h-3 text-white" />
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-[#9494a8] mt-1 leading-relaxed">
                        {model.description}
                      </p>
                    </button>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#232334] text-[10px]">
                      <span className="font-mono text-[#9494a8] truncate max-w-[160px]">
                        {model.hfRepo}
                      </span>
                      <div className="flex items-center gap-1.5">
                        {model.hfSpace && (
                          <button
                            type="button"
                            onClick={() => handlePingSpace(model.hfSpace as string)}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#0d0d14] border border-[#2a2a3f] text-[#c6c6d8] hover:text-white cursor-pointer"
                          >
                            {ping?.loading ? (
                              <Loader2 className="w-2.5 h-2.5 animate-spin" />
                            ) : (
                              <span
                                className={`w-1.5 h-1.5 rounded-full ${
                                  ping?.reachable
                                    ? 'bg-emerald-400'
                                    : ping?.stage
                                    ? 'bg-amber-400'
                                    : 'bg-[#6d6d85]'
                                }`}
                              />
                            )}
                            <span>{ping?.stage || 'Ping Space'}</span>
                          </button>
                        )}
                        <a
                          href={`https://huggingface.co/${model.hfRepo}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[#7b5cff] hover:text-[#e23be2]"
                        >
                          <span>hf.co</span>
                          <ExternalLink className="w-2.5 h-2.5" />
                        </a>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Live Hugging Face Hub Discovery */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#9494a8]">
                Live Hugging Face Spaces &amp; Models
              </h3>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void loadHfHub(activeCategory, searchQuery);
                }}
                className="flex items-center gap-1.5"
              >
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-[#9494a8] absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Filter hf.co…"
                    className="pl-8 pr-3 py-1.5 rounded-lg bg-[#0b0b10] border border-[#232332] text-xs text-white placeholder-[#6d6d85] focus:outline-none focus:border-[#7b5cff]"
                  />
                </div>
                <button
                  type="submit"
                  className="p-1.5 rounded-lg bg-[#171724] border border-[#262636] text-[#c6c6d8] hover:text-white cursor-pointer"
                  aria-label="Refresh hf.co"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isLoadingHub ? 'animate-spin' : ''}`} />
                </button>
              </form>
            </div>

            {isLoadingHub ? (
              <div className="flex items-center justify-center py-8 text-xs text-[#9494a8] gap-2">
                <Loader2 className="w-4 h-4 animate-spin text-[#e23be2]" />
                <span>Querying public hf.co endpoints (zero-key)…</span>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <div className="text-[11px] font-semibold text-[#c6c6d8]">
                    Free Gradio Spaces ({hubSpaces.length})
                  </div>
                  {hubSpaces.map((sp) => (
                    <a
                      key={sp.id}
                      href={sp.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#14141f] border border-[#222232] hover:border-[#7b5cff]/50 transition-colors"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-white truncate">{sp.id}</div>
                        <div className="text-[10px] text-[#9494a8]">
                          {sp.sdk || 'gradio'} · {sp.likes.toLocaleString()} likes
                        </div>
                      </div>
                      <ExternalLink className="w-3.5 h-3.5 text-[#7b5cff] shrink-0" />
                    </a>
                  ))}
                </div>

                <div className="space-y-2">
                  <div className="text-[11px] font-semibold text-[#c6c6d8]">
                    Top Open-Weight Repos ({hubModels.length})
                  </div>
                  {hubModels.map((mod) => (
                    <a
                      key={mod.id}
                      href={mod.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#14141f] border border-[#222232] hover:border-[#e23be2]/50 transition-colors"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-white truncate">{mod.id}</div>
                        <div className="text-[10px] text-[#9494a8]">
                          {mod.downloads ? `${mod.downloads.toLocaleString()} downloads` : mod.author} · {mod.likes.toLocaleString()} likes
                        </div>
                      </div>
                      <ExternalLink className="w-3.5 h-3.5 text-[#e23be2] shrink-0" />
                    </a>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
          </>
        ) : (
          <div className="flex-1 overflow-y-auto p-5 space-y-4">
            {activeSection === 'jwt' && <JwtAuthPanel />}
            {activeSection === 'mcp' && (
              <>
                {onOpenFullRegistry && (
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#1f1f2d]">
                    <span className="text-xs text-[#9494a8]">
                      Explore all 15 OSINT &amp; AI Video tools, engines, workflows, and the Free Video Lab in full screen.
                    </span>
                    <button
                      type="button"
                      onClick={onOpenFullRegistry}
                      className="px-3.5 py-1.5 rounded-lg bg-[#e23be2] hover:bg-[#cf2fcf] text-xs font-semibold text-white cursor-pointer whitespace-nowrap shrink-0"
                    >
                      {t.hub.openFullRegistry}
                    </button>
                  </div>
                )}
                <McpBiFrostPanel />
              </>
            )}
            {activeSection === 'backends' && <BackendSettingsPanel />}
            {activeSection === 'hosting' && <FreeHostingGuidePanel />}
          </div>
        )}
        </AnimatedTabPanel>
      </div>
    </div>
  );
}
