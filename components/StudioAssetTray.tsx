'use client';

import React from 'react';
import { FolderOpen, Film, Image as ImageIcon } from 'lucide-react';
import type { MediaItem } from '@/lib/types';
import { useLanguage } from '@/lib/storageHooks';

interface StudioAssetTrayProps {
  assets: MediaItem[];
  onPickStartFrame: (imageUrl: string) => void;
  onPickEndFrame: (imageUrl: string) => void;
  onLoadPrompt: (item: MediaItem) => void;
}

export default function StudioAssetTray({
  assets,
  onPickStartFrame,
  onPickEndFrame,
  onLoadPrompt,
}: StudioAssetTrayProps) {
  const [selectedLang] = useLanguage();
  const isCs = selectedLang.code === 'cs';
  const usableAssets = assets.filter((a) => Boolean(a.imageUrl)).slice(0, 12);

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-bold text-white">
          <FolderOpen className="w-4 h-4 text-[#e23be2]" />
          <span>{isCs ? 'Sdílená knihovna assetů' : 'Shared Asset Library'}</span>
        </div>
        <span className="text-xs font-mono tabular-nums text-[#9494a8]">
          {usableAssets.length} {isCs ? 'položek' : 'assets'}
        </span>
      </div>

      {usableAssets.length === 0 ? (
        <div className="py-10 text-center rounded-xl border border-dashed border-[#262636] text-xs text-[#9494a8]">
          {isCs
            ? 'Vygenerujte obrázek nebo video a vaše snímky se zde objeví pro rychlé použití jako Start / End frame.'
            : 'Generate an image or video to reuse its frames here as Start / End I2V references.'}
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
          {usableAssets.map((item) => (
            <div
              key={item.id}
              className="rounded-xl bg-[#171724] border border-[#262636] overflow-hidden flex flex-col"
            >
              <div className="aspect-video bg-black relative">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={item.imageUrl}
                  alt={item.prompt}
                  className="w-full h-full object-cover"
                />
                <span className="absolute top-1.5 right-1.5 p-1 rounded bg-black/70 text-white">
                  {item.mediaType === 'video' ? (
                    <Film className="w-3 h-3" />
                  ) : (
                    <ImageIcon className="w-3 h-3" />
                  )}
                </span>
              </div>
              <div className="p-2.5 space-y-2 flex-1 flex flex-col justify-between">
                <p className="text-[11px] text-[#c6c6d8] line-clamp-2">{item.prompt}</p>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => onPickStartFrame(item.imageUrl as string)}
                    className="px-2 py-1 rounded bg-[#202032] hover:bg-[#e23be2] text-[10px] font-semibold text-white cursor-pointer"
                  >
                    Start
                  </button>
                  <button
                    type="button"
                    onClick={() => onPickEndFrame(item.imageUrl as string)}
                    className="px-2 py-1 rounded bg-[#202032] hover:bg-[#7b5cff] text-[10px] font-semibold text-white cursor-pointer"
                  >
                    End
                  </button>
                  <button
                    type="button"
                    onClick={() => onLoadPrompt(item)}
                    className="px-2 py-1 rounded bg-[#111118] border border-[#2a2a3f] text-[10px] font-medium text-[#c6c6d8] hover:text-white cursor-pointer"
                  >
                    Prompt
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
