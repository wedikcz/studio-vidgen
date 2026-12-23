'use client';

import React, { useMemo, useState, useSyncExternalStore } from 'react';
import {
  Activity,
  Cpu,
  Sparkles,
  Wrench,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  ArrowRight,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { useLanguage } from '@/lib/storageHooks';
import {
  detectSupportedVideoFormats,
  type VideoExportFormat,
} from '@/lib/videoSynth';
import type { DirectorVideoModelId } from '@/lib/directorTypes';

export type AdaptiveProfileId = 'eco' | 'balanced' | 'ultra';

export interface AdaptiveProfileSpec {
  id: AdaptiveProfileId;
  labelCs: string;
  labelEn: string;
  fps: number;
  bitrate: number;
  exportFormat: VideoExportFormat;
  noteCs: string;
  noteEn: string;
}

export const ADAPTIVE_PROFILES: Record<AdaptiveProfileId, AdaptiveProfileSpec> = {
  eco: {
    id: 'eco',
    labelCs: 'Eco / Mobil',
    labelEn: 'Eco / Mobile',
    fps: 18,
    bitrate: 2000000,
    exportFormat: 'webm-vp8',
    noteCs: 'Nižší zátěž CPU, rychlý export na mobilech a slabších noteboocích.',
    noteEn: 'Lower CPU load and faster export on mobile or older laptops.',
  },
  balanced: {
    id: 'balanced',
    labelCs: 'Vyvážený',
    labelEn: 'Balanced',
    fps: 24,
    bitrate: 3600000,
    exportFormat: 'auto',
    noteCs: 'Optimální plynulost, velikost souboru a kompatibilita kodeků.',
    noteEn: 'Optimal smoothness, file size, and browser codec compatibility.',
  },
  ultra: {
    id: 'ultra',
    labelCs: 'Studio Ultra',
    labelEn: 'Studio Ultra',
    fps: 30,
    bitrate: 5200000,
    exportFormat: 'mp4',
    noteCs: 'Maximální kvalita obrazu a plynulost pro finální publikaci.',
    noteEn: 'Maximum visual quality and frame smoothness for final publishing.',
  },
};

interface DeviceProbeSnapshot {
  cores: number;
  memoryGb: number | null;
  hasMp4: boolean;
  hasVp9: boolean;
  recommendedProfile: AdaptiveProfileId;
}

interface BiFrostHealth {
  ok: boolean;
  zeroKey: boolean;
  ollamaConfigured: boolean;
  comfyConfigured: boolean;
  eventCount: number;
  lastFallback: string | null;
  lastLatencyMs: number | null;
  error?: string;
}

const subscribeNoop = () => () => {};

function readDeviceProbeJson(): string {
  if (typeof window === 'undefined') {
    return JSON.stringify({
      cores: 4,
      memoryGb: null,
      hasMp4: false,
      hasVp9: true,
      recommendedProfile: 'balanced',
    } satisfies DeviceProbeSnapshot);
  }
  const nav = navigator as Navigator & { deviceMemory?: number };
  const cores = typeof nav.hardwareConcurrency === 'number' ? nav.hardwareConcurrency : 4;
  const memoryGb = typeof nav.deviceMemory === 'number' ? nav.deviceMemory : null;
  const formats = detectSupportedVideoFormats();
  const hasMp4 = Boolean(formats.find((f) => f.id === 'mp4')?.supported);
  const hasVp9 = Boolean(formats.find((f) => f.id === 'webm-vp9')?.supported);

  let recommendedProfile: AdaptiveProfileId = 'balanced';
  if (cores <= 2 || (memoryGb !== null && memoryGb <= 3)) {
    recommendedProfile = 'eco';
  } else if (cores >= 8 && (memoryGb === null || memoryGb >= 8) && (hasMp4 || hasVp9)) {
    recommendedProfile = 'ultra';
  }

  return JSON.stringify({
    cores,
    memoryGb,
    hasMp4,
    hasVp9,
    recommendedProfile,
  } satisfies DeviceProbeSnapshot);
}

const getServerProbeJson = () =>
  JSON.stringify({
    cores: 4,
    memoryGb: null,
    hasMp4: false,
    hasVp9: true,
    recommendedProfile: 'balanced',
  } satisfies DeviceProbeSnapshot);

function recommendModelForPrompt(prompt: string, isCs: boolean): {
  modelId: DirectorVideoModelId;
  name: string;
  reason: string;
} {
  const lower = prompt.toLowerCase();
  if (/anime|manga|illustrat|cartoon|kresl|styliz/.test(lower)) {
    return {
      modelId: 'cogvideox-5b',
      name: 'CogVideoX 5B',
      reason: isCs
        ? 'Stylizované a anime záběry drží tvar a barvy nejlépe v CogVideoX.'
        : 'Stylized and anime prompts hold silhouette and palette best in CogVideoX.',
    };
  }
  if (/fast|action|sport|chase|rychl|akc|explos|dance|tanec/.test(lower)) {
    return {
      modelId: 'ltx-2.5',
      name: 'LTX-2.5',
      reason: isCs
        ? 'Rychlý pohyb a dynamické scény profitují z nižší latence modelu LTX-2.5.'
        : 'Fast motion and dynamic action clips benefit from LTX-2.5 temporal speed.',
    };
  }
  if (/nature|landscape|ocean|city|krajin|prirod|mesto|drone|dron/.test(lower)) {
    return {
      modelId: 'hunyuan-video',
      name: 'HunyuanVideo',
      reason: isCs
        ? 'Široké filmové krajiny a městské záběry mají v HunyuanVideo hlubokou perspektivu.'
        : 'Wide cinematic landscapes and urban shots shine with HunyuanVideo depth.',
    };
  }
  if (/portrait|face|dialogue|talk|portret|oblicej|rozhovor|hlas/.test(lower)) {
    return {
      modelId: 'skyreels-v2',
      name: 'SkyReels V2',
      reason: isCs
        ? 'Portréty, lidské výrazy a dialogové záběry jsou doménou SkyReels V2.'
        : 'Portraits, human expressions, and dialogue scenes suit SkyReels V2 best.',
    };
  }
  return {
    modelId: 'wan-2.2',
    name: 'Wan 2.2',
    reason: isCs
      ? 'Nejvyváženější volný open-weight model pro filmové záběry a I2V interpolaci.'
      : 'Best balanced free open-weight model for cinematic clips and I2V motion.',
  };
}

interface AdaptiveSupportPanelProps {
  prompt: string;
  activeProfile: AdaptiveProfileId;
  onApplyProfile: (profile: AdaptiveProfileSpec) => void;
  onApplyModel: (modelId: DirectorVideoModelId) => void;
  defaultOpen?: boolean;
  compact?: boolean;
}

export default function AdaptiveSupportPanel({
  prompt,
  activeProfile,
  onApplyProfile,
  onApplyModel,
  defaultOpen = false,
  compact = false,
}: AdaptiveSupportPanelProps) {
  const [selectedLang] = useLanguage();
  const isCs = selectedLang.code === 'cs';
  const [isOpen, setIsOpen] = useState(defaultOpen);
  const [checking, setChecking] = useState(false);
  const [health, setHealth] = useState<BiFrostHealth | null>(null);

  const probeJson = useSyncExternalStore(
    subscribeNoop,
    readDeviceProbeJson,
    getServerProbeJson
  );

  const probe = useMemo<DeviceProbeSnapshot>(() => {
    try {
      return JSON.parse(probeJson) as DeviceProbeSnapshot;
    } catch {
      return {
        cores: 4,
        memoryGb: null,
        hasMp4: false,
        hasVp9: true,
        recommendedProfile: 'balanced',
      };
    }
  }, [probeJson]);

  const recommendation = useMemo(
    () => recommendModelForPrompt(prompt, isCs),
    [prompt, isCs]
  );

  const runDiagnostics = async () => {
    setChecking(true);
    try {
      const res = await fetch('/api/v10/bifrost');
      const data = (await res.json()) as {
        config?: { ollamaBaseUrl?: string; comfyUiBaseUrl?: string };
        events?: Array<{ status?: string; detail?: string; latencyMs?: number }>;
        zeroKey?: boolean;
      };
      const events = Array.isArray(data.events) ? data.events : [];
      const lastFallbackEv = events.find((e) => e.status === 'fallback');
      const latestEv = events[0];
      setHealth({
        ok: res.ok,
        zeroKey: Boolean(data.zeroKey ?? true),
        ollamaConfigured: Boolean(data.config?.ollamaBaseUrl),
        comfyConfigured: Boolean(data.config?.comfyUiBaseUrl),
        eventCount: events.length,
        lastFallback: lastFallbackEv?.detail || null,
        lastLatencyMs: typeof latestEv?.latencyMs === 'number' ? latestEv.latencyMs : null,
      });
    } catch (err: unknown) {
      setHealth({
        ok: false,
        zeroKey: true,
        ollamaConfigured: false,
        comfyConfigured: false,
        eventCount: 0,
        lastFallback: null,
        lastLatencyMs: null,
        error: err instanceof Error ? err.message : 'Network error',
      });
    } finally {
      setChecking(false);
    }
  };

  const recommendedSpec = ADAPTIVE_PROFILES[probe.recommendedProfile];

  return (
    <div className="rounded-xl bg-[#101018] border border-[#262636] overflow-hidden">
      <button
        type="button"
        onClick={() => {
          const next = !isOpen;
          setIsOpen(next);
          if (next && !health) {
            void runDiagnostics();
          }
        }}
        className="w-full px-3.5 py-2.5 flex items-center justify-between gap-3 hover:bg-[#171724] transition-colors cursor-pointer"
      >
        <div className="flex items-center gap-2 min-w-0">
          <Activity className="w-4 h-4 text-[#2ecc71] shrink-0" />
          <span className="text-xs font-bold text-white whitespace-nowrap">
            {isCs ? 'Adaptivní podpora & Diagnostika' : 'Adaptive Support & Diagnostics'}
          </span>
          <span className="text-[11px] font-mono tabular-nums text-[#9494a8] truncate hidden sm:inline">
            {probe.cores}T · {probe.hasMp4 ? 'MP4' : 'WebM'} ·{' '}
            {ADAPTIVE_PROFILES[activeProfile][isCs ? 'labelCs' : 'labelEn']}
          </span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span className="text-[11px] text-[#e23be2] font-semibold hidden md:inline whitespace-nowrap">
            {recommendation.name}
          </span>
          {isOpen ? (
            <ChevronUp className="w-4 h-4 text-[#9494a8]" />
          ) : (
            <ChevronDown className="w-4 h-4 text-[#9494a8]" />
          )}
        </div>
      </button>

      {isOpen && (
        <div
          className={`border-t border-[#262636] p-3.5 grid gap-3 ${
            compact ? 'grid-cols-1' : 'grid-cols-1 lg:grid-cols-3'
          }`}
        >
          {/* 1. Device & Codec Auto-Tuning */}
          <div className="rounded-lg bg-[#171724] border border-[#262636] p-3 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-white">
                <Cpu className="w-3.5 h-3.5 text-[#7b5cff]" />
                <span>{isCs ? 'Výkon & kodeky zařízení' : 'Device & Codec Tuning'}</span>
              </div>
              <span className="text-[11px] font-mono tabular-nums text-[#9494a8]">
                {probe.cores} {isCs ? 'vláken' : 'threads'}
                {probe.memoryGb ? ` · ${probe.memoryGb}GB` : ''}
              </span>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {(Object.values(ADAPTIVE_PROFILES) as AdaptiveProfileSpec[]).map((prof) => {
                const active = activeProfile === prof.id;
                return (
                  <button
                    key={prof.id}
                    type="button"
                    onClick={() => onApplyProfile(prof)}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-bold border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-[#7b5cff]/20 border-[#7b5cff] text-white'
                        : 'bg-[#101018] border-[#262636] text-[#9494a8] hover:text-white'
                    }`}
                  >
                    {isCs ? prof.labelCs : prof.labelEn} · {prof.fps}fps
                  </button>
                );
              })}
            </div>

            <p className="text-[11px] text-[#9494a8] leading-relaxed">
              {isCs ? recommendedSpec.noteCs : recommendedSpec.noteEn}{' '}
              <span className="text-white/80">
                {probe.hasMp4
                  ? isCs
                    ? 'Nativní MP4 podporováno.'
                    : 'Native MP4 supported.'
                  : isCs
                  ? 'MP4 kodek chybí → použije se WebM.'
                  : 'MP4 unavailable → WebM fallback active.'}
              </span>
            </p>
          </div>

          {/* 2. Smart Model Recommender */}
          <div className="rounded-lg bg-[#171724] border border-[#262636] p-3 space-y-2.5 flex flex-col justify-between">
            <div className="space-y-1.5">
              <div className="flex items-center gap-1.5 text-xs font-bold text-white">
                <Sparkles className="w-3.5 h-3.5 text-[#e23be2]" />
                <span>{isCs ? 'Doporučení volného modelu' : 'Smart Model Match'}</span>
              </div>
              <div className="text-xs font-semibold text-[#e23be2]">{recommendation.name}</div>
              <p className="text-[11px] text-[#9494a8] leading-relaxed">{recommendation.reason}</p>
            </div>
            <button
              type="button"
              onClick={() => onApplyModel(recommendation.modelId)}
              className="w-full py-1.5 px-2.5 rounded-lg bg-[#e23be2]/15 hover:bg-[#e23be2]/25 border border-[#e23be2]/40 text-[11px] font-bold text-white flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            >
              <span>{isCs ? 'Použít doporučený model' : 'Apply Recommended Model'}</span>
              <ArrowRight className="w-3 h-3" />
            </button>
          </div>

          {/* 3. Live Diagnostics & Troubleshooting */}
          <div className="rounded-lg bg-[#171724] border border-[#262636] p-3 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-white">
                <Wrench className="w-3.5 h-3.5 text-[#2ecc71]" />
                <span>{isCs ? 'Diagnostika & nápověda' : 'Diagnostics & Fixes'}</span>
              </div>
              <button
                type="button"
                onClick={runDiagnostics}
                disabled={checking}
                className="text-[11px] font-semibold text-[#c6c6d8] hover:text-white flex items-center gap-1 cursor-pointer disabled:opacity-50 whitespace-nowrap"
              >
                <RefreshCw className={`w-3 h-3 ${checking ? 'animate-spin' : ''}`} />
                <span>{isCs ? 'Ověřit' : 'Check'}</span>
              </button>
            </div>

            {health ? (
              <div className="space-y-1 text-[11px]">
                <div className="flex items-center justify-between text-[#c6c6d8]">
                  <span className="flex items-center gap-1">
                    {health.ok ? (
                      <CheckCircle2 className="w-3 h-3 text-[#2ecc71]" />
                    ) : (
                      <AlertTriangle className="w-3 h-3 text-amber-400" />
                    )}
                    {isCs ? 'Zero-Key Cloud' : 'Zero-Key Cloud'}
                  </span>
                  <span className="font-mono tabular-nums text-white">
                    {health.lastLatencyMs !== null ? `${health.lastLatencyMs} ms` : 'OK'}
                  </span>
                </div>
                <div className="flex items-center justify-between text-[#9494a8]">
                  <span>Ollama / ComfyUI</span>
                  <span className="font-mono text-white/80">
                    {health.ollamaConfigured ? 'Ollama ✓' : 'Ollama —'} ·{' '}
                    {health.comfyConfigured ? 'ComfyUI ✓' : 'ComfyUI —'}
                  </span>
                </div>
                {health.lastFallback && (
                  <p className="text-[11px] text-amber-300/90 pt-1">
                    {isCs ? 'Poslední fallback: ' : 'Latest fallback: '}
                    {health.lastFallback.slice(0, 72)}
                  </p>
                )}
                {health.error && (
                  <p className="text-[11px] text-rose-300 pt-1">{health.error}</p>
                )}
              </div>
            ) : (
              <p className="text-[11px] text-[#9494a8]">
                {isCs
                  ? 'Klikněte na Ověřit pro kontrolu backendů a latence.'
                  : 'Click Check to verify active backends and latency.'}
              </p>
            )}

            <ul className="text-[10px] text-[#9494a8] space-y-1 pt-1 border-t border-[#262636]">
              <li>
                {isCs
                  ? '• Pomalý render → přepněte profil na Eco (18fps).'
                  : '• Slow render → switch profile to Eco (18fps).'}
              </li>
              <li>
                {isCs
                  ? '• Bez MP4 kodeku → výstup se uloží jako WebM.'
                  : '• No MP4 codec → export falls back cleanly to WebM.'}
              </li>
              <li>
                {isCs
                  ? '• Vlastní Ollama/ComfyUI nastavíte v Open-Weight Hubu.'
                  : '• Configure custom Ollama/ComfyUI in Open-Weight Hub.'}
              </li>
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}
