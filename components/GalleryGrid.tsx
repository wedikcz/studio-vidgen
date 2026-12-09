'use client';

import React from 'react';
import { Heart, Play, Film, Sparkles, Video as VideoIcon, ShieldAlert } from 'lucide-react';
import { MediaItem } from '@/lib/types';
import { GRADIENTS } from '@/lib/data';

interface GalleryGridProps {
  items: MediaItem[];
  onSelectItem: (item: MediaItem) => void;
  likedIds: Set<number>;
  onToggleLike: (id: number, e: React.MouseEvent) => void;
}

export default function GalleryGrid({
  items,
  onSelectItem,
  likedIds,
  onToggleLike,
}: GalleryGridProps) {
  if (items.length === 0) {
    return (
      <div className="py-20 text-center rounded-2xl bg-[#171724]/40 border border-[#262636] my-6">
        <Sparkles className="w-10 h-10 text-[#9a9ab0] mx-auto mb-3 opacity-40" />
        <h3 className="text-base font-bold text-white mb-1">No creations found</h3>
        <p className="text-xs text-[#9a9ab0] max-w-sm mx-auto">
          Try changing your search keywords, clearing tag filters, or generating your own custom video clip or image.
        </p>
      </div>
    );
  }

  return (
    <div id="grid" className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-5 py-6">
      {items.map((item) => {
        const isLiked = likedIds.has(item.id);
        const bgGrad = GRADIENTS[item.hue % GRADIENTS.length];
        const isVideo = item.mediaType === 'video' || item.mediaType === 'flick';

        return (
          <div
            key={item.id}
            onClick={() => onSelectItem(item)}
            className="group relative rounded-2xl bg-[#171724] border border-[#262636] hover:border-[#e23be2] overflow-hidden transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_12px_35px_rgba(226,59,226,0.18)] cursor-pointer flex flex-col justify-between"
          >
            {/* Top Media visual area */}
            <div
              className="relative w-full aspect-[3/4] overflow-hidden flex flex-col items-center justify-center p-4 text-center transition-transform group-hover:scale-[1.02] duration-300"
              style={{ background: bgGrad }}
            >
              {/* Render real generated video or image when available */}
              {isVideo && item.videoUrl ? (
                <video
                  src={item.videoUrl}
                  autoPlay
                  loop
                  muted
                  playsInline
                  className="absolute inset-0 w-full h-full object-cover"
                />
              ) : !isVideo && item.imageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={item.imageUrl}
                  alt={item.prompt}
                  className="absolute inset-0 w-full h-full object-cover"
                />
              ) : null}

              <div className="absolute inset-0 bg-black/25 group-hover:bg-black/15 transition-colors" />

              {/* Media type overlay badge */}
              <div className="absolute top-3 left-3 z-10 flex items-center gap-1 px-2.5 py-1 rounded-full bg-black/60 text-[10px] font-extrabold uppercase tracking-wider text-white backdrop-blur-sm border border-white/20">
                {item.mediaType === 'video' ? (
                  <>
                    <VideoIcon className="w-3 h-3 text-[#e23be2]" />
                    <span>Video Clip</span>
                  </>
                ) : item.mediaType === 'flick' ? (
                  <>
                    <Film className="w-3 h-3 text-[#7b5cff]" />
                    <span>Flick</span>
                  </>
                ) : (
                  <span>AI Image</span>
                )}
              </div>

              {/* Resolution / duration badge */}
              <div className="absolute top-3 right-3 z-10 px-2 py-0.5 rounded-full bg-black/60 text-[10px] font-bold text-white/95 backdrop-blur-sm border border-white/10">
                {item.duration || item.resolution || '4K'}
              </div>

              {/* Pending Moderation Notice */}
              {item.moderationStatus === 'pending_review' && (
                <div className="absolute bottom-3 right-3 z-10 px-2 py-0.5 rounded-md bg-amber-500/85 text-black text-[10px] font-bold flex items-center gap-1">
                  <ShieldAlert className="w-3 h-3" />
                  <span>Pending Review</span>
                </div>
              )}

              {/* Video play icon center when no live blob preview */}
              {isVideo && !item.videoUrl && (
                <div className="w-12 h-12 rounded-full bg-white/25 backdrop-blur-md border border-white/40 flex items-center justify-center text-white z-10 shadow-lg group-hover:scale-110 group-hover:bg-[#e23be2]/80 transition-all">
                  <Play className="w-5 h-5 fill-current translate-x-0.5" />
                </div>
              )}

              {/* Checkpoint Label (only shown when no rendered image/video covers the card) */}
              {!item.imageUrl && !item.videoUrl && (
                <div className="relative z-10 text-[11px] font-black uppercase tracking-widest text-white/80 drop-shadow-md">
                  {item.checkpoint.split(' ')[0]}
                </div>
              )}

              {/* Video style badge if available */}
              {item.style && (
                <div className="absolute bottom-3 left-3 z-10 px-2 py-0.5 rounded bg-black/60 text-[10px] text-white/90 backdrop-blur-sm">
                  {item.style.split(' ')[0]}
                </div>
              )}
            </div>

            {/* Content area */}
            <div className="p-3.5 space-y-2.5">
              {/* Tags row */}
              <div className="flex items-center gap-1.5 flex-wrap">
                {item.tags.slice(0, 3).map((tag, idx) => (
                  <span
                    key={idx}
                    className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[#13131c] text-[#9a9ab0] border border-[#262636]"
                  >
                    #{tag}
                  </span>
                ))}
                {item.tags.length > 3 && (
                  <span className="text-[10px] text-[#9a9ab0]">+{item.tags.length - 3}</span>
                )}
              </div>

              {/* Prompt snippet */}
              <p className="text-xs text-[#9a9ab0] group-hover:text-[#f2f2f7] line-clamp-2 leading-relaxed transition-colors">
                {item.prompt}
              </p>

              {/* Meta bar: ID, Model & Likes */}
              <div className="flex items-center justify-between pt-2 border-t border-[#262636]/60 text-xs">
                <span className="text-[#9a9ab0] font-mono tabular-nums text-[11px]">#{item.id}</span>

                <button
                  type="button"
                  onClick={(e) => onToggleLike(item.id, e)}
                  className={`flex items-center gap-1 px-2.5 py-1 rounded-lg transition-colors cursor-pointer ${
                    isLiked
                      ? 'text-[#e23be2] bg-[#e23be2]/10 font-bold'
                      : 'text-[#9a9ab0] hover:text-white hover:bg-[#13131c]'
                  }`}
                >
                  <Heart className={`w-3.5 h-3.5 ${isLiked ? 'fill-current text-[#e23be2]' : ''}`} />
                  <span className="text-xs font-semibold">{isLiked ? 'Liked' : item.likes}</span>
                </button>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
