'use client';

import React, { useState, useRef } from 'react';
import {
  X,
  Heart,
  Copy,
  Check,
  Sparkles,
  Download,
  Lock,
  Play,
  Pause,
  Volume2,
  VolumeX,
  RotateCcw,
  Video as VideoIcon,
  Eye,
  Loader2,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { MediaItem } from '@/lib/types';
import { GRADIENTS } from '@/lib/data';
import { useAuth } from '@/lib/auth';
import {
  createSyntheticVideoResult,
  detectVideoExtension,
} from '@/lib/videoSynth';
import { createSyntheticImageBlob } from '@/lib/imageSynth';

interface LightboxModalProps {
  item: MediaItem | null;
  onClose: () => void;
  onLikeToggle: (id: number) => void;
  isLiked: boolean;
  onRemix: (item: MediaItem) => void;
  onRequireAuth?: () => void;
}

export default function LightboxModal({
  item,
  onClose,
  onLikeToggle,
  isLiked,
  onRemix,
  onRequireAuth,
}: LightboxModalProps) {
  const [copied, setCopied] = useState(false);
  const [isPlaying, setIsPlaying] = useState(true);
  const [isMuted, setIsMuted] = useState(true);
  const [isDownloading, setIsDownloading] = useState(false);
  const [downloaded, setDownloaded] = useState(false);
  const [authNotice, setAuthNotice] = useState(false);
  const [isAnalyzingVision, setIsAnalyzingVision] = useState(false);
  const [visionError, setVisionError] = useState<string | null>(null);
  const [visionResult, setVisionResult] = useState<{
    extractedPrompt: string;
    negativePrompt: string;
    styleDna: string;
    lighting: string;
    cameraShot: string;
    recommendedLutId: string;
    provider: string;
  } | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const { currentUser } = useAuth();

  if (!item) return null;

  const isVideo = item.mediaType === 'video' || item.mediaType === 'flick';

  const handleCopyPrompt = () => {
    navigator.clipboard.writeText(item.prompt);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleAnalyzeWithVision = async () => {
    if (isAnalyzingVision) return;
    setIsAnalyzingVision(true);
    setVisionError(null);
    try {
      const res = await fetch('/api/gemini/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageDataUrl: !isVideo && item.imageUrl?.startsWith('data:') ? item.imageUrl : '',
          referenceText: `${item.prompt} (${item.checkpoint}, ${item.aspectRatio}${
            item.cameraMotion ? `, ${item.cameraMotion}` : ''
          })`,
        }),
      });
      const data = await res.json();
      if (!res.ok || data.error) {
        throw new Error(data.error || 'AI Vision analysis failed');
      }
      setVisionResult(data);
    } catch (err) {
      setVisionError(err instanceof Error ? err.message : 'Unable to run AI Vision inspection.');
    } finally {
      setIsAnalyzingVision(false);
    }
  };

  const togglePlay = () => {
    if (!videoRef.current) return;
    if (videoRef.current.paused) {
      videoRef.current.play();
      setIsPlaying(true);
    } else {
      videoRef.current.pause();
      setIsPlaying(false);
    }
  };

  const toggleMute = () => {
    if (!videoRef.current) return;
    videoRef.current.muted = !isMuted;
    setIsMuted(!isMuted);
  };

  const triggerFileSave = (href: string, filename: string, revokeAfter: boolean = false) => {
    const a = document.createElement('a');
    a.href = href;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    if (revokeAfter) {
      setTimeout(() => URL.revokeObjectURL(href), 1000);
    }
  };

  const handleDownload = async () => {
    if (!currentUser) {
      setAuthNotice(true);
      onRequireAuth?.();
      return;
    }

    if (isDownloading) return;
    setAuthNotice(false);
    setIsDownloading(true);

    try {
      if (isVideo) {
        if (item.videoUrl) {
          const ext = detectVideoExtension(item.videoUrl);
          if (item.videoUrl.startsWith('blob:') || item.videoUrl.startsWith('data:')) {
            triggerFileSave(item.videoUrl, `aethercut-${item.mediaType}-${item.id}.${ext}`);
          } else {
            const res = await fetch(item.videoUrl);
            const blob = await res.blob();
            const realExt = detectVideoExtension(item.videoUrl, blob.type);
            const objUrl = URL.createObjectURL(blob);
            triggerFileSave(objUrl, `aethercut-${item.mediaType}-${item.id}.${realExt}`, true);
          }
        } else {
          // Synthesize playable MP4/WebM video with ambient audio directly for download
          const durSec = parseInt((item.duration || '5').replace(/[^\d]/g, ''), 10) || 5;
          const ar = item.aspectRatio === '9:16' ? '9:16' : '16:9';
          const synth = await createSyntheticVideoResult(
            item.prompt,
            item.style || 'Cinematic Cinema',
            item.cameraMotion || 'Dynamic Push-In',
            Math.min(durSec, 5),
            ar,
            item.hue,
            {
              interpolationMode: 'smooth-morph',
              includeAudio: true,
              exportFormat: 'auto',
            }
          );
          if (synth?.url) {
            triggerFileSave(synth.url, `aethercut-${item.mediaType}-${item.id}.${synth.extension}`, true);
          }
        }
      } else {
        if (item.imageUrl) {
          if (item.imageUrl.startsWith('data:') || item.imageUrl.startsWith('blob:')) {
            triggerFileSave(item.imageUrl, `aethercut-image-${item.id}.png`);
          } else {
            const res = await fetch(item.imageUrl);
            const blob = await res.blob();
            const objUrl = URL.createObjectURL(blob);
            triggerFileSave(objUrl, `aethercut-image-${item.id}.png`, true);
          }
        } else {
          const pngBlob = await createSyntheticImageBlob(item);
          if (pngBlob) {
            const objUrl = URL.createObjectURL(pngBlob);
            triggerFileSave(objUrl, `aethercut-image-${item.id}.png`, true);
          }
        }
      }

      setDownloaded(true);
      setTimeout(() => setDownloaded(false), 2500);
    } catch (err) {
      console.error('Download failed:', err);
    } finally {
      setIsDownloading(false);
    }
  };

  return (
    <AnimatePresence>
      <div
        className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md"
        onClick={onClose}
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 15 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 15 }}
          transition={{ duration: 0.2 }}
          onClick={(e) => e.stopPropagation()}
          className="relative w-full max-w-4xl max-h-[90vh] overflow-y-auto rounded-2xl bg-[#13131c] border border-[#262636] shadow-2xl p-6 sm:p-8"
        >
          {/* Close button */}
          <button
            type="button"
            onClick={onClose}
            className="absolute top-4 right-4 p-2 rounded-full bg-[#171724] border border-[#262636] text-[#9a9ab0] hover:text-white hover:border-[#e23be2]/50 transition-colors cursor-pointer z-20"
          >
            <X className="w-5 h-5" />
          </button>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
            {/* Visual Preview Left (6 cols) */}
            <div className="md:col-span-6 flex flex-col items-center justify-center">
              {isVideo && item.videoUrl ? (
                <div className="w-full rounded-2xl overflow-hidden shadow-2xl relative bg-black border border-[#262636] group">
                  <video
                    ref={videoRef}
                    src={item.videoUrl}
                    autoPlay
                    loop
                    muted={isMuted}
                    playsInline
                    className="w-full aspect-[3/4] object-cover"
                  />

                  {/* Player Overlay Controls */}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col justify-between p-4">
                    <div className="flex items-center justify-between text-xs text-white">
                      <span className="px-2.5 py-1 rounded-full bg-black/60 backdrop-blur-sm border border-white/20 font-bold text-[10px] uppercase">
                        {item.checkpoint}
                      </span>
                      <span className="px-2.5 py-1 rounded-lg bg-black/60 backdrop-blur-sm text-[11px] font-mono">
                        {item.duration || '10s'}
                      </span>
                    </div>

                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={togglePlay}
                          className="p-2.5 rounded-full bg-white/25 hover:bg-white/40 text-white backdrop-blur-md transition-colors cursor-pointer"
                        >
                          {isPlaying ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5 fill-white" />}
                        </button>
                        <button
                          type="button"
                          onClick={toggleMute}
                          className="p-2.5 rounded-full bg-white/25 hover:bg-white/40 text-white backdrop-blur-md transition-colors cursor-pointer"
                        >
                          {isMuted ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
                        </button>
                      </div>

                      <div className="text-xs text-white/90 font-mono">
                        60 FPS • {item.resolution || '1080p'}
                      </div>
                    </div>
                  </div>
                </div>
              ) : !isVideo && item.imageUrl ? (
                <div className="w-full rounded-2xl overflow-hidden shadow-2xl relative bg-black border border-[#262636]">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={item.imageUrl}
                    alt={item.prompt}
                    className="w-full aspect-[3/4] object-cover"
                  />
                </div>
              ) : (
                <div
                  className="w-full aspect-[3/4] rounded-2xl overflow-hidden shadow-2xl relative flex flex-col items-center justify-center p-6 text-center"
                  style={{ background: GRADIENTS[item.hue % GRADIENTS.length] }}
                >
                  <div className="absolute inset-0 bg-black/25" />

                  {isVideo && (
                    <div className="w-16 h-16 rounded-full bg-white/20 backdrop-blur-md border border-white/40 flex items-center justify-center text-white mb-3 shadow-lg z-10">
                      <Play className="w-8 h-8 fill-current translate-x-0.5" />
                    </div>
                  )}

                  <div className="relative z-10">
                    <span className="text-xs font-black tracking-widest uppercase px-3 py-1 rounded-full bg-black/50 text-white backdrop-blur-sm border border-white/20 inline-block mb-3">
                      AI {item.mediaType.toUpperCase()} #{item.id}
                    </span>
                    <p className="text-sm font-medium text-white/90 line-clamp-4 leading-relaxed max-w-xs">
                      &ldquo;{item.prompt}&rdquo;
                    </p>
                  </div>

                  <div className="absolute bottom-4 left-4 right-4 flex items-center justify-between z-10 text-xs text-white/80">
                    <span className="px-2.5 py-1 rounded-lg bg-black/40 backdrop-blur-sm">
                      {item.duration || item.resolution || '4K'}
                    </span>
                    <span className="px-2.5 py-1 rounded-lg bg-black/40 backdrop-blur-sm">{item.aspectRatio}</span>
                  </div>
                </div>
              )}
            </div>

            {/* Metadata and Actions Right (6 cols) */}
            <div className="md:col-span-6 flex flex-col justify-between space-y-4">
              <div>
                <div className="flex items-center justify-between gap-3 mb-3">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold px-2.5 py-1 rounded-lg bg-[#171724] text-[#e23be2] border border-[#262636] flex items-center gap-1.5">
                      {isVideo ? <VideoIcon className="w-3.5 h-3.5" /> : null}
                      <span>{item.mediaType.toUpperCase()}</span>
                    </span>
                    <span className="text-xs text-[#9a9ab0]">{item.createdAt}</span>
                  </div>

                  {/* Like button */}
                  <button
                    type="button"
                    onClick={() => onLikeToggle(item.id)}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer border ${
                      isLiked
                        ? 'bg-[#e23be2]/20 border-[#e23be2] text-[#e23be2]'
                        : 'bg-[#171724] border-[#262636] text-[#9a9ab0] hover:text-white'
                    }`}
                  >
                    <Heart className={`w-3.5 h-3.5 ${isLiked ? 'fill-current' : ''}`} />
                    <span>{isLiked ? 'Liked' : item.likes}</span>
                  </button>
                </div>

                {/* Prompt Details */}
                <div className="space-y-3">
                  <div>
                    <div className="text-xs font-bold text-white mb-1">Prompt:</div>
                    <div className="p-3.5 rounded-xl bg-[#171724] border border-[#262636] text-xs text-[#f2f2f7] leading-relaxed select-all">
                      {item.prompt}
                    </div>
                  </div>

                  {item.negativePrompt && (
                    <div>
                      <div className="text-xs font-bold text-[#9a9ab0] mb-1">Negative Prompt:</div>
                      <div className="p-2.5 rounded-xl bg-[#171724]/60 border border-[#262636] text-[11px] text-[#9a9ab0] leading-relaxed">
                        {item.negativePrompt}
                      </div>
                    </div>
                  )}

                  {/* Tags */}
                  <div>
                    <div className="text-xs font-bold text-white mb-1.5">Tags:</div>
                    <div className="flex flex-wrap gap-1.5">
                      {item.tags.map((t, idx) => (
                        <span
                          key={idx}
                          className="px-2.5 py-1 rounded-lg bg-[#171724] border border-[#262636] text-xs text-[#9a9ab0]"
                        >
                          #{t}
                        </span>
                      ))}
                    </div>
                  </div>

                  {/* Model & Config Specifications */}
                  <div className="grid grid-cols-2 gap-2 pt-1 text-xs">
                    <div className="p-2.5 rounded-xl bg-[#171724] border border-[#262636]">
                      <span className="text-[#9a9ab0] block text-[10px]">Model Engine</span>
                      <span className="text-white font-semibold truncate block">{item.checkpoint}</span>
                    </div>
                    <div className="p-2.5 rounded-xl bg-[#171724] border border-[#262636]">
                      <span className="text-[#9a9ab0] block text-[10px]">Quality &amp; Aspect</span>
                      <span className="text-white font-semibold">
                        {item.resolution || '4K'} ({item.aspectRatio})
                      </span>
                    </div>

                    {item.style && (
                      <div className="p-2.5 rounded-xl bg-[#171724] border border-[#262636]">
                        <span className="text-[#9a9ab0] block text-[10px]">Video Style</span>
                        <span className="text-white font-semibold truncate block">{item.style}</span>
                      </div>
                    )}

                    {item.cameraMotion && (
                      <div className="p-2.5 rounded-xl bg-[#171724] border border-[#262636]">
                        <span className="text-[#9a9ab0] block text-[10px]">Camera Motion</span>
                        <span className="text-white font-semibold truncate block">{item.cameraMotion}</span>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="space-y-2 pt-3 border-t border-[#262636]">
                {authNotice && !currentUser && (
                  <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5">
                      <Lock className="w-3.5 h-3.5 shrink-0" />
                      <span>Sign in to save media directly to your device.</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => onRequireAuth?.()}
                      className="px-2.5 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 font-bold shrink-0 cursor-pointer"
                    >
                      Sign In
                    </button>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={handleCopyPrompt}
                    className="w-full py-2.5 px-4 rounded-xl text-xs font-bold text-white bg-[#171724] border border-[#262636] hover:bg-[#1e1e2f] hover:border-[#7b5cff]/40 flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    {copied ? <Check className="w-4 h-4 text-[#2ecc71]" /> : <Copy className="w-4 h-4" />}
                    <span>{copied ? 'Copied to clipboard' : 'Copy Prompt'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleDownload}
                    disabled={isDownloading}
                    className="w-full py-2.5 px-4 rounded-xl text-xs font-bold text-white bg-[#171724] border border-[#262636] hover:bg-[#1e1e2f] hover:border-[#e23be2]/50 flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60"
                  >
                    {!currentUser ? (
                      <>
                        <Lock className="w-3.5 h-3.5 text-amber-400" />
                        <span>Sign in to Save</span>
                      </>
                    ) : isDownloading ? (
                      <>
                        <RotateCcw className="w-4 h-4 animate-spin text-[#e23be2]" />
                        <span>Preparing File…</span>
                      </>
                    ) : downloaded ? (
                      <>
                        <Check className="w-4 h-4 text-[#2ecc71]" />
                        <span>Saved to Device</span>
                      </>
                    ) : (
                      <>
                        <Download className="w-4 h-4" />
                        <span>{isVideo ? 'Save Video (.webm)' : 'Save Image (.png)'}</span>
                      </>
                    )}
                  </button>
                </div>

                {visionError && (
                  <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300">
                    {visionError}
                  </div>
                )}

                {visionResult && (
                  <div className="p-3 rounded-xl bg-[#171724] border border-[#7b5cff]/40 space-y-2 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-white flex items-center gap-1.5">
                        <Eye className="w-3.5 h-3.5 text-[#e23be2]" />
                        <span>AI Vision Style DNA</span>
                      </span>
                      <span className="font-mono text-[10px] text-[#9a9ab0]">{visionResult.provider}</span>
                    </div>
                    <p className="text-[#c6c6d8] leading-relaxed">{visionResult.styleDna}</p>
                    <div className="text-[11px] font-mono text-[#9a9ab0]">
                      {visionResult.cameraShot} · {visionResult.lighting} · LUT: {visionResult.recommendedLutId}
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={handleAnalyzeWithVision}
                    disabled={isAnalyzingVision}
                    className="w-full py-2.5 px-4 rounded-xl text-xs font-bold text-white bg-[#171724] border border-[#7b5cff]/45 hover:bg-[#1e1e30] flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60"
                  >
                    {isAnalyzingVision ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin text-[#e23be2]" />
                        <span>Inspecting Vision DNA…</span>
                      </>
                    ) : (
                      <>
                        <Eye className="w-4 h-4 text-[#e23be2]" />
                        <span>Analyze with AI Vision</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      onRemix({
                        ...item,
                        prompt: visionResult?.extractedPrompt || item.prompt,
                        negativePrompt: visionResult?.negativePrompt || item.negativePrompt,
                      });
                      onClose();
                    }}
                    className="w-full py-2.5 px-4 rounded-xl text-xs font-bold text-white bg-gradient-to-r from-[#e23be2] to-[#7b5cff] hover:brightness-110 active:scale-95 transition-all shadow-[0_2px_15px_rgba(226,59,226,0.3)] flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Sparkles className="w-4 h-4" />
                    <span>{visionResult ? 'Remix Extracted DNA' : 'Remix in Studio'}</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
