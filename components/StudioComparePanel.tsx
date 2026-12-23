'use client';

import React, { useState } from 'react';
import { GitCompare, Play, Loader2, ArrowRight, Check } from 'lucide-react';
import { useLanguage } from '@/lib/storageHooks';
import { createSyntheticImageDataUrl } from '@/lib/imageSynth';

interface CompareSlotState {
  modelId: string;
  loading: boolean;
  imageUrl?: string;
  provider?: string;
  latencyMs?: number;
  error?: string;
}

const COMPARE_MODELS = [
  { id: 'flux-realism', label: 'FLUX Realism' },
  { id: 'flux', label: 'FLUX.1 Schnell' },
  { id: 'flux-anime', label: 'FLUX Anime' },
  { id: 'sdxl-turbo', label: 'SDXL Turbo' },
];

interface StudioComparePanelProps {
  defaultPrompt: string;
  aspectRatio: string;
  onUseWinnerAsStartFrame: (imageUrl: string, prompt: string) => void;
}

export default function StudioComparePanel({
  defaultPrompt,
  aspectRatio,
  onUseWinnerAsStartFrame,
}: StudioComparePanelProps) {
  const [selectedLang] = useLanguage();
  const isCs = selectedLang.code === 'cs';
  const [prompt, setPrompt] = useState(defaultPrompt);
  const [modelA, setModelA] = useState('flux-realism');
  const [modelB, setModelB] = useState('flux-anime');
  const [busy, setBusy] = useState(false);
  const [picked, setPicked] = useState<'A' | 'B' | null>(null);
  const [slotA, setSlotA] = useState<CompareSlotState>({ modelId: 'flux-realism', loading: false });
  const [slotB, setSlotB] = useState<CompareSlotState>({ modelId: 'flux-anime', loading: false });

  const runOne = async (
    modelId: string,
    seed: number,
    setter: React.Dispatch<React.SetStateAction<CompareSlotState>>
  ) => {
    const start = performance.now();
    setter({ modelId, loading: true });
    try {
      const res = await fetch('/api/image/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: prompt.trim(),
          aspectRatio: aspectRatio || '16:9',
          seed,
          modelId,
          checkpoint: modelId,
          mode: modelId === 'flux-anime' ? 'flick' : 'image',
        }),
      });
      const data = await res.json();
      const elapsed = Math.round(performance.now() - start);
      const imageUrl =
        data.imageUrl ||
        createSyntheticImageDataUrl({
          id: seed,
          prompt: prompt.trim(),
          checkpoint: modelId,
          aspectRatio: aspectRatio || '16:9',
          resolution: '1K',
          seed,
          hue: seed % 6,
          mediaType: 'image',
        });
      setter({
        modelId,
        loading: false,
        imageUrl,
        provider: data.provider || modelId,
        latencyMs: elapsed,
      });
    } catch (err) {
      setter({
        modelId,
        loading: false,
        error: err instanceof Error ? err.message : 'Generation failed.',
      });
    }
  };

  const handleRunCompare = async () => {
    if (!prompt.trim() || busy) return;
    setBusy(true);
    setPicked(null);
    const seed = Math.floor(100000 + Math.random() * 899999);
    await Promise.all([runOne(modelA, seed, setSlotA), runOne(modelB, seed, setSlotB)]);
    setBusy(false);
  };

  return (
    <div className="space-y-4">
      <div className="p-4 rounded-xl bg-[#171724] border border-[#262636] space-y-3">
        <div className="flex items-center gap-2 text-sm font-bold text-white">
          <GitCompare className="w-4 h-4 text-[#e23be2]" />
          <span>{isCs ? 'Arena: Porovnání 2 modelů vedle sebe' : 'Arena: Side-by-Side 2-Model Compare'}</span>
        </div>

        <textarea
          rows={2}
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder={isCs ? 'Zadejte společný prompt pro oba modely…' : 'Enter a prompt to test across two models…'}
          className="w-full p-2.5 rounded-lg bg-[#0e0e16] border border-[#262636] text-xs text-white focus:outline-none focus:border-[#e23be2]"
        />

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={modelA}
            onChange={(e) => setModelA(e.target.value)}
            className="px-3 py-2 rounded-lg bg-[#0e0e16] border border-[#262636] text-xs text-white"
          >
            {COMPARE_MODELS.map((m) => (
              <option key={m.id} value={m.id}>
                A: {m.label}
              </option>
            ))}
          </select>
          <span className="text-xs text-[#9494a8]">vs.</span>
          <select
            value={modelB}
            onChange={(e) => setModelB(e.target.value)}
            className="px-3 py-2 rounded-lg bg-[#0e0e16] border border-[#262636] text-xs text-white"
          >
            {COMPARE_MODELS.map((m) => (
              <option key={m.id} value={m.id}>
                B: {m.label}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => void handleRunCompare()}
            disabled={busy || !prompt.trim()}
            className="ml-auto inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-gradient-to-r from-[#e23be2] to-[#7b5cff] text-xs font-bold text-white cursor-pointer disabled:opacity-50"
          >
            {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
            <span>{isCs ? 'Porovnat oba modely' : 'Compare Both Models'}</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {(
          [
            { key: 'A', state: slotA },
            { key: 'B', state: slotB },
          ] as const
        ).map(({ key, state }) => (
          <div
            key={key}
            className={`p-3 rounded-xl bg-[#171724] border space-y-2.5 ${
              picked === key ? 'border-emerald-400/70' : 'border-[#262636]'
            }`}
          >
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-white">
                {key}: {state.modelId}
              </span>
              {typeof state.latencyMs === 'number' && (
                <span className="font-mono tabular-nums text-[#9494a8]">{state.latencyMs}ms</span>
              )}
            </div>

            <div className="aspect-video w-full rounded-lg bg-[#0b0b10] border border-[#232332] overflow-hidden flex items-center justify-center">
              {state.loading ? (
                <Loader2 className="w-6 h-6 text-[#e23be2] animate-spin" />
              ) : state.imageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={state.imageUrl}
                  alt={`Compare output ${key}`}
                  className="w-full h-full object-contain"
                />
              ) : state.error ? (
                <span className="text-xs text-rose-300 px-4 text-center">{state.error}</span>
              ) : (
                <span className="text-xs text-[#6d6d85]">
                  {isCs ? 'Čeká na spuštění' : 'Waiting to run'}
                </span>
              )}
            </div>

            {state.imageUrl && (
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="text-[#9494a8] truncate">{state.provider}</span>
                <button
                  type="button"
                  onClick={() => {
                    setPicked(key);
                    onUseWinnerAsStartFrame(state.imageUrl as string, prompt.trim());
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#202032] hover:bg-[#7b5cff] text-white font-semibold cursor-pointer whitespace-nowrap shrink-0"
                >
                  {picked === key ? <Check className="w-3 h-3" /> : <ArrowRight className="w-3 h-3" />}
                  <span>{isCs ? 'Použít pro Video I2V' : 'Send to Video I2V'}</span>
                </button>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
