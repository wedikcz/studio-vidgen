'use client';

import React, { useState } from 'react';
import {
  Rocket,
  Plus,
  Trash2,
  ArrowUp,
  ArrowDown,
  Link2,
  Play,
  Loader2,
  Download,
  Package,
  Music,
  Volume2,
  Mic,
  Square,
  Film,
  Image as ImageIcon,
  CheckCircle2,
  Sliders,
} from 'lucide-react';
import type { MediaItem } from '@/lib/types';
import {
  DIRECTOR_LUT_PRESETS,
  DIRECTOR_VIDEO_MODELS,
  type DirectorLutId,
  type DirectorVideoModelId,
} from '@/lib/directorTypes';
import {
  createMasterTimelineVideoResult,
  type InterpolationMode,
  type VideoExportFormat,
  type VideoSynthesisResult,
} from '@/lib/videoSynth';
import {
  createMusicTrackWavDataUrl,
  createSfxWavDataUrl,
  type MusicMoodId,
  type SfxPresetId,
} from '@/lib/audioSynth';
import {
  buildVttSubtitles,
  buildZipBlob,
  dataUrlToUint8Array,
  triggerBlobDownload,
} from '@/lib/shipPackage';
import { useLanguage } from '@/lib/storageHooks';
import AdaptiveSupportPanel, {
  ADAPTIVE_PROFILES,
  type AdaptiveProfileId,
  type AdaptiveProfileSpec,
} from './AdaptiveSupportPanel';

type TransitionType = 'Cut' | 'Cross Dissolve' | 'Whip Pan' | 'Match Cut';

interface ShipScene {
  id: string;
  title: string;
  visualPrompt: string;
  caption: string;
  cameraMotion: string;
  transition: TransitionType;
  durationSec: number;
  modelId: DirectorVideoModelId;
  startFrameUrl?: string;
  endFrameUrl?: string;
  hue: number;
}

const CAMERA_PATHS = [
  'Dynamic Push-In',
  'Smooth Pull-Back',
  'Slow Pan Left',
  'Slow Pan Right',
  '360 Orbit',
  'Crane Up Reveal',
  'Handheld Drift',
  'Static Tripod',
];

const TRANSITIONS: TransitionType[] = ['Cross Dissolve', 'Whip Pan', 'Match Cut', 'Cut'];

const MUSIC_MOODS: Array<{ id: MusicMoodId; labelCs: string; labelEn: string }> = [
  { id: 'cinema', labelCs: 'Filmový trailer', labelEn: 'Cinema Trailer' },
  { id: 'ambient', labelCs: 'Ambientní prostor', labelEn: 'Ambient Pad' },
  { id: 'cyber', labelCs: 'Cyber Synth', labelEn: 'Cyber Synth' },
  { id: 'warm', labelCs: 'Teplý analog', labelEn: 'Warm Analog' },
  { id: 'lofi', labelCs: 'Lo-Fi pohoda', labelEn: 'Lo-Fi Chill' },
];

const SFX_CUES: Array<{ id: SfxPresetId; labelCs: string; labelEn: string }> = [
  { id: 'whoosh', labelCs: 'Whoosh přechod', labelEn: 'Whoosh' },
  { id: 'riser', labelCs: 'Riser napětí', labelEn: 'Riser' },
  { id: 'impact', labelCs: 'Sub dopad', labelEn: 'Impact' },
  { id: 'shimmer', labelCs: 'Světelný třpyt', labelEn: 'Shimmer' },
  { id: 'rain', labelCs: 'Déšť atmosféra', labelEn: 'Rain' },
  { id: 'heartbeat', labelCs: 'Tep srdce', labelEn: 'Heartbeat' },
];

function buildLutCssFilter(lutId: DirectorLutId): string {
  const lut = DIRECTOR_LUT_PRESETS.find((l) => l.id === lutId);
  if (!lut || lut.id === 'none') return 'none';
  return `contrast(${lut.contrastMul}) saturate(${lut.saturateMul}) brightness(${lut.brightnessMul}) sepia(${lut.sepiaPct}%) hue-rotate(${lut.hueRotateDeg}deg)`;
}

function makeDefaultScenes(isCs: boolean, seedPrompt: string): ShipScene[] {
  const base = seedPrompt.trim() || (isCs ? 'noční neonové město v dešti, 35mm film' : 'rainy neon cyberpunk alley, 35mm cinema');
  return [
    {
      id: 'ship-1',
      title: isCs ? 'Úvodní záběr' : 'Opening Shot',
      visualPrompt: `${base}, establishing wide shot, atmospheric light`,
      caption: isCs ? 'Každý příběh začíná jediným obrazem.' : 'Every story starts with a single frame.',
      cameraMotion: 'Dynamic Push-In',
      transition: 'Cross Dissolve',
      durationSec: 4,
      modelId: 'wan-2.2',
      hue: 0,
    },
    {
      id: 'ship-2',
      title: isCs ? 'Pohybový vrchol' : 'Motion Climax',
      visualPrompt: `${base}, close-up dramatic rim light, dynamic movement`,
      caption: isCs ? 'Vše v jednom studiu — bez klíčů a zdarma.' : 'All in one studio — zero keys and free.',
      cameraMotion: '360 Orbit',
      transition: 'Whip Pan',
      durationSec: 4,
      modelId: 'ltx-2.5',
      hue: 2,
    },
  ];
}

interface VideoGenShipPanelProps {
  defaultPrompt: string;
  aspectRatio: string;
  galleryAssets: MediaItem[];
  onPublishMaster?: (item: MediaItem) => void;
}

export default function VideoGenShipPanel({
  defaultPrompt,
  aspectRatio,
  galleryAssets,
  onPublishMaster,
}: VideoGenShipPanelProps) {
  const [selectedLang] = useLanguage();
  const isCs = selectedLang.code === 'cs';

  const [projectTitle, setProjectTitle] = useState(
    isCs ? 'AetherCut Ship Projekt' : 'AetherCut Ship Project'
  );
  const [shipRatio, setShipRatio] = useState<'16:9' | '9:16'>(
    aspectRatio === '9:16' ? '9:16' : '16:9'
  );
  const [scenes, setScenes] = useState<ShipScene[]>(() =>
    makeDefaultScenes(isCs, defaultPrompt)
  );
  const [chainFrames, setChainFrames] = useState<boolean>(true);

  // Advanced shot controls
  const [speedMultiplier, setSpeedMultiplier] = useState<number>(1);
  const [motionIntensity, setMotionIntensity] = useState<number>(1);
  const [lutId, setLutId] = useState<DirectorLutId>('kodak-2383');
  const [interpolationMode, setInterpolationMode] = useState<InterpolationMode>('smooth-morph');
  const [exportFormat, setExportFormat] = useState<VideoExportFormat>('auto');
  const [adaptiveProfile, setAdaptiveProfile] = useState<AdaptiveProfileId>('balanced');

  // Synchronized Audio / SFX / Voiceover
  const [includeMusic, setIncludeMusic] = useState<boolean>(true);
  const [musicMood, setMusicMood] = useState<MusicMoodId>('cinema');
  const [includeSfx, setIncludeSfx] = useState<boolean>(true);
  const [sfxPreset, setSfxPreset] = useState<SfxPresetId>('whoosh');
  const [voiceText, setVoiceText] = useState<string>(
    isCs
      ? 'Vítejte ve VideoGen Ship. Více scén, hudba, titulky i kompletní balíček ke stažení.'
      : 'Welcome to VideoGen Ship. Multi-scene video, music, captions, and full package export.'
  );
  const [voiceSpeaking, setVoiceSpeaking] = useState(false);
  const [voiceWavUrl, setVoiceWavUrl] = useState<string>('');
  const [voiceBusy, setVoiceBusy] = useState(false);

  // Render & Ship outputs
  const [busy, setBusy] = useState(false);
  const [packing, setPacking] = useState(false);
  const [progress, setProgress] = useState(0);
  const [statusText, setStatusText] = useState('');
  const [masterVideo, setMasterVideo] = useState<VideoSynthesisResult | null>(null);
  const [musicWavUrl, setMusicWavUrl] = useState<string>('');
  const [sfxWavUrl, setSfxWavUrl] = useState<string>('');
  const [vttText, setVttText] = useState<string>('');
  const [manifestJson, setManifestJson] = useState<string>('');

  const usableGallery = galleryAssets.filter((a) => Boolean(a.imageUrl)).slice(0, 8);
  const totalDurationSec = scenes.reduce((acc, s) => acc + s.durationSec, 0);

  const handleApplyAdaptiveProfile = (spec: AdaptiveProfileSpec) => {
    setAdaptiveProfile(spec.id);
    setExportFormat(spec.exportFormat);
  };

  const handleAddScene = () => {
    if (scenes.length >= 6) return;
    const idx = scenes.length + 1;
    setScenes((prev) => [
      ...prev,
      {
        id: `ship-${Date.now()}-${idx}`,
        title: isCs ? `Scéna #${idx}` : `Scene #${idx}`,
        visualPrompt: defaultPrompt.trim() || 'cinematic continuation frame, soft rim light, 35mm',
        caption: '',
        cameraMotion: CAMERA_PATHS[idx % CAMERA_PATHS.length],
        transition: 'Cross Dissolve',
        durationSec: 4,
        modelId: 'wan-2.2',
        hue: idx % 6,
      },
    ]);
  };

  const handleRemoveScene = (id: string) => {
    if (scenes.length <= 1) return;
    setScenes((prev) => prev.filter((s) => s.id !== id));
  };

  const handleMoveScene = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= scenes.length) return;
    setScenes((prev) => {
      const next = [...prev];
      const temp = next[index];
      next[index] = next[target];
      next[target] = temp;
      return next;
    });
  };

  const updateScene = (id: string, patch: Partial<ShipScene>) => {
    setScenes((prev) => prev.map((s) => (s.id === id ? { ...s, ...patch } : s)));
  };

  const handleSceneFrameFile = (id: string, slot: 'startFrameUrl' | 'endFrameUrl', file?: File) => {
    if (!file || !file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        updateScene(id, { [slot]: reader.result });
      }
    };
    reader.readAsDataURL(file);
  };

  const handlePreviewVoice = () => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    if (voiceSpeaking) {
      window.speechSynthesis.cancel();
      setVoiceSpeaking(false);
      return;
    }
    if (!voiceText.trim()) return;
    const utter = new SpeechSynthesisUtterance(voiceText.trim());
    utter.lang = isCs ? 'cs-CZ' : 'en-US';
    utter.onend = () => setVoiceSpeaking(false);
    utter.onerror = () => setVoiceSpeaking(false);
    setVoiceSpeaking(true);
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(utter);
  };

  const handleRenderVoiceWav = async () => {
    if (!voiceText.trim() || voiceBusy) return;
    setVoiceBusy(true);
    try {
      const res = await fetch('/api/gemini/voiceover', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: voiceText.trim(), language: isCs ? 'cs' : 'en' }),
      });
      const data = (await res.json()) as { audioDataUrl?: string };
      if (res.ok && data.audioDataUrl && data.audioDataUrl.startsWith('data:audio/')) {
        setVoiceWavUrl(data.audioDataUrl);
      }
    } finally {
      setVoiceBusy(false);
    }
  };

  const handleBuildMasterShip = async () => {
    if (busy || scenes.length === 0) return;
    setBusy(true);
    setProgress(8);
    setStatusText(isCs ? 'Generuji klíčové snímky scén…' : 'Synthesizing scene keyframes…');

    try {
      const resolvedKeyframes: string[][] = [];
      let prevEndFrame = '';

      for (let i = 0; i < scenes.length; i++) {
        const sc = scenes[i];
        setProgress(Math.round(10 + (i / scenes.length) * 45));
        setStatusText(
          isCs
            ? `Scéna ${i + 1}/${scenes.length}: ${sc.title} (${sc.modelId})…`
            : `Scene ${i + 1}/${scenes.length}: ${sc.title} (${sc.modelId})…`
        );

        const startOverride = sc.startFrameUrl || (chainFrames && prevEndFrame ? prevEndFrame : '');
        let frames: string[] = [startOverride, sc.endFrameUrl || ''].filter(Boolean);

        if (!startOverride || !sc.endFrameUrl) {
          try {
            const res = await fetch('/api/video/generate', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                prompt: sc.visualPrompt,
                aspectRatio: shipRatio,
                duration: `${sc.durationSec}s`,
                cameraMotion: sc.cameraMotion,
                modelId: sc.modelId,
                lutPreset: lutId,
                referenceImageUrl: startOverride.startsWith('data:image/') ? startOverride : undefined,
                endReferenceImageUrl: sc.endFrameUrl?.startsWith('data:image/')
                  ? sc.endFrameUrl
                  : undefined,
              }),
            });
            const data = (await res.json()) as { keyframes?: string[] };
            if (Array.isArray(data.keyframes) && data.keyframes.length > 0) {
              const sFrame = startOverride || data.keyframes[0];
              const eFrame = sc.endFrameUrl || data.keyframes[1] || data.keyframes[0];
              frames = [sFrame, eFrame].filter(Boolean);
            }
          } catch {
            // graceful procedural fallback inside canvas synthesizer
          }
        }

        prevEndFrame = frames[frames.length - 1] || prevEndFrame;
        resolvedKeyframes.push(frames);
      }

      setProgress(64);
      setStatusText(
        isCs
          ? 'Skládám master video, přechody, titulky a audio…'
          : 'Encoding master video, transitions, captions, and audio…'
      );

      const profile = ADAPTIVE_PROFILES[adaptiveProfile];
      const lut = DIRECTOR_LUT_PRESETS.find((l) => l.id === lutId);
      const videoMood =
        musicMood === 'cyber' || musicMood === 'cinema'
          ? 'pulse'
          : musicMood === 'warm' || musicMood === 'lofi'
          ? 'warm'
          : 'ambient';

      const videoRes = await createMasterTimelineVideoResult(
        scenes.map((sc, idx) => ({
          title: sc.title,
          visualPrompt: sc.visualPrompt,
          cameraMotion: sc.cameraMotion,
          durationSec: sc.durationSec,
          modelId: sc.modelId,
          transition: sc.transition,
          hue: sc.hue,
          keyframes: resolvedKeyframes[idx],
          caption: sc.caption,
        })),
        shipRatio,
        {
          cssFilter: buildLutCssFilter(lutId),
          overlayOpacity: lut?.baseOverlayOpacity ? lut.baseOverlayOpacity * 0.45 : 0,
          interpolationMode,
          exportFormat,
          includeAudio: includeMusic,
          audioMood: videoMood,
          motionIntensity,
          speedMultiplier,
          fpsOverride: profile.fps,
          videoBitsPerSecond: profile.bitrate,
        }
      );

      // Generate companion WAV tracks + VTT subtitles + JSON manifest
      const renderedSec = Math.max(3, Math.min(24, Math.round(totalDurationSec / speedMultiplier)));
      const nextMusicUrl = includeMusic ? createMusicTrackWavDataUrl(musicMood, renderedSec) : '';
      const nextSfxUrl = includeSfx ? createSfxWavDataUrl(sfxPreset) : '';

      let cursor = 0;
      const vttCues = scenes.map((sc) => {
        const segDur = Math.max(1.5, sc.durationSec / speedMultiplier);
        const cue = {
          startSec: cursor,
          endSec: cursor + segDur,
          text: sc.caption.trim() || sc.title,
        };
        cursor += segDur;
        return cue;
      });
      const nextVtt = buildVttSubtitles(vttCues);

      const manifest = {
        app: 'AetherCut Studio — VideoGen All-in-One Ship',
        projectTitle,
        createdAt: new Date().toISOString(),
        aspectRatio: shipRatio,
        adaptiveProfile: profile.id,
        fps: profile.fps,
        videoBitsPerSecond: profile.bitrate,
        speedMultiplier,
        motionIntensity,
        lutPreset: lutId,
        interpolationMode,
        outputContainer: videoRes?.extension || 'webm',
        outputMimeType: videoRes?.mimeType || 'video/webm',
        outputBytes: videoRes?.bytes || 0,
        audio: {
          musicMood: includeMusic ? musicMood : null,
          sfxPreset: includeSfx ? sfxPreset : null,
          hasVoiceoverWav: Boolean(voiceWavUrl),
          voiceoverText: voiceText.trim() || null,
        },
        scenes: scenes.map((sc, idx) => ({
          index: idx + 1,
          title: sc.title,
          visualPrompt: sc.visualPrompt,
          caption: sc.caption,
          cameraMotion: sc.cameraMotion,
          transition: sc.transition,
          durationSec: sc.durationSec,
          modelId: sc.modelId,
          hadStartFrame: Boolean(sc.startFrameUrl || (chainFrames && idx > 0)),
          hadEndFrame: Boolean(sc.endFrameUrl),
        })),
      };

      setMasterVideo(videoRes);
      setMusicWavUrl(nextMusicUrl);
      setSfxWavUrl(nextSfxUrl);
      setVttText(nextVtt);
      setManifestJson(JSON.stringify(manifest, null, 2));
      setProgress(100);
      setStatusText(
        videoRes
          ? isCs
            ? `Hotovo! Balíček připraven (${videoRes.extension.toUpperCase()} · ${Math.round(videoRes.bytes / 1024)} KB).`
            : `Ready! Package built (${videoRes.extension.toUpperCase()} · ${Math.round(videoRes.bytes / 1024)} KB).`
          : isCs
          ? 'Export selhal — zkuste profil Eco (18fps).'
          : 'Export failed — try the Eco (18fps) profile.'
      );

      if (videoRes && onPublishMaster) {
        onPublishMaster({
          id: Date.now(),
          prompt: `${projectTitle} (${scenes.length} scenes)`,
          negativePrompt: '',
          tags: ['video', 'videogen-ship', `${scenes.length}-scenes`],
          likes: '1',
          numericLikes: 1,
          hue: scenes[0]?.hue || 0,
          mediaType: 'video',
          checkpoint: `VideoGen Ship · ${scenes[0]?.modelId || 'wan-2.2'}`,
          aspectRatio: shipRatio,
          createdAt: 'Just now',
          timestamp: new Date().toISOString(),
          featured: true,
          resolution: shipRatio === '9:16' ? '540x960' : '960x540',
          seed: Math.floor(100000 + Math.random() * 899999),
          duration: `${renderedSec}s`,
          style: lut?.name || 'Natural',
          cameraMotion: scenes[0]?.cameraMotion || 'Multi-Scene',
          videoUrl: videoRes.url,
          imageUrl: resolvedKeyframes[0]?.[0],
          fps: profile.fps,
        });
      }
    } finally {
      setBusy(false);
    }
  };

  const handleDownloadZipPackage = async () => {
    if (!masterVideo || packing) return;
    setPacking(true);
    try {
      const slug = projectTitle
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || 'aethercut-ship';

      const videoBytes = new Uint8Array(await masterVideo.blob.arrayBuffer());
      const entries: Array<{ name: string; data: Uint8Array | string }> = [
        { name: `${slug}-master.${masterVideo.extension}`, data: videoBytes },
        { name: `${slug}-subtitles.vtt`, data: vttText },
        { name: `${slug}-manifest.json`, data: manifestJson },
      ];

      if (musicWavUrl) {
        const musicBytes = await dataUrlToUint8Array(musicWavUrl);
        if (musicBytes) entries.push({ name: `${slug}-music-${musicMood}.wav`, data: musicBytes });
      }
      if (sfxWavUrl) {
        const sfxBytes = await dataUrlToUint8Array(sfxWavUrl);
        if (sfxBytes) entries.push({ name: `${slug}-sfx-${sfxPreset}.wav`, data: sfxBytes });
      }
      if (voiceWavUrl) {
        const voiceBytes = await dataUrlToUint8Array(voiceWavUrl);
        if (voiceBytes) entries.push({ name: `${slug}-voiceover.wav`, data: voiceBytes });
      }

      const zipBlob = buildZipBlob(entries);
      triggerBlobDownload(zipBlob, `${slug}-production-package.zip`);
    } finally {
      setPacking(false);
    }
  };

  const handleDownloadJsonOnly = () => {
    if (!manifestJson) return;
    triggerBlobDownload(
      new Blob([manifestJson], { type: 'application/json' }),
      'aethercut-ship-manifest.json'
    );
  };

  const handleDownloadVttOnly = () => {
    if (!vttText) return;
    triggerBlobDownload(new Blob([vttText], { type: 'text/vtt' }), 'aethercut-ship-subtitles.vtt');
  };

  return (
    <div className="space-y-5">
      {/* Top Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-3 border-b border-[#262636]">
        <div className="flex items-center gap-2.5 min-w-0">
          <Rocket className="w-5 h-5 text-[#e23be2] shrink-0" />
          <div className="min-w-0">
            <h3 className="text-sm sm:text-base font-bold text-white truncate">
              {isCs ? 'VideoGen All-in-One Ship' : 'VideoGen All-in-One Ship'}
            </h3>
            <p className="text-xs text-[#9494a8]">
              {isCs
                ? 'Multi-scene storyboard, řízení kamery, synchronizované audio/SFX/titulky a export celého ZIP balíčku.'
                : 'Multi-scene storyboard, camera controls, synced audio/SFX/captions, and full ZIP package export.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={projectTitle}
            onChange={(e) => setProjectTitle(e.target.value)}
            placeholder={isCs ? 'Název projektu' : 'Project title'}
            className="px-2.5 py-1.5 rounded-lg bg-[#171724] border border-[#262636] text-xs font-semibold text-white focus:outline-none focus:border-[#e23be2] w-48"
          />
          <div className="flex items-center p-0.5 rounded-lg bg-[#171724] border border-[#262636]">
            {(['16:9', '9:16'] as const).map((ratio) => (
              <button
                key={ratio}
                type="button"
                onClick={() => setShipRatio(ratio)}
                className={`px-2.5 py-1 rounded-md text-xs font-bold cursor-pointer whitespace-nowrap ${
                  shipRatio === ratio
                    ? 'bg-[#7b5cff] text-white'
                    : 'text-[#9494a8] hover:text-white'
                }`}
              >
                {ratio}
              </button>
            ))}
          </div>
          <span className="text-xs font-mono tabular-nums text-[#9494a8] px-2">
            {scenes.length} {isCs ? 'scén' : 'scenes'} · ~{Math.round(totalDurationSec / speedMultiplier)}s
          </span>
        </div>
      </div>

      {/* Embedded Adaptive Support Panel */}
      <AdaptiveSupportPanel
        prompt={scenes[0]?.visualPrompt || defaultPrompt}
        activeProfile={adaptiveProfile}
        onApplyProfile={handleApplyAdaptiveProfile}
        onApplyModel={(modelId) => {
          setScenes((prev) => prev.map((s) => ({ ...s, modelId })));
        }}
      />

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Left: Multi-Scene Storyboard (8 cols) */}
        <div className="xl:col-span-8 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold text-white">
              <Film className="w-4 h-4 text-[#7b5cff]" />
              <span>{isCs ? 'Storyboard scén' : 'Scene Storyboard'}</span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <label className="flex items-center gap-1.5 text-[11px] font-semibold text-[#c6c6d8] cursor-pointer whitespace-nowrap">
                <input
                  type="checkbox"
                  checked={chainFrames}
                  onChange={(e) => setChainFrames(e.target.checked)}
                  className="accent-[#e23be2]"
                />
                <Link2 className="w-3.5 h-3.5 text-[#e23be2]" />
                <span>{isCs ? 'Řetězit snímky (End → Start)' : 'Chain frames (End → Start)'}</span>
              </label>
              <button
                type="button"
                onClick={handleAddScene}
                disabled={scenes.length >= 6}
                className="px-2.5 py-1.5 rounded-lg bg-[#e23be2]/15 hover:bg-[#e23be2]/25 border border-[#e23be2]/40 text-xs font-bold text-white flex items-center gap-1 cursor-pointer disabled:opacity-40 whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{isCs ? 'Přidat scénu' : 'Add Scene'}</span>
              </button>
            </div>
          </div>

          <div className="space-y-3">
            {scenes.map((sc, idx) => (
              <div
                key={sc.id}
                className="rounded-xl bg-[#171724] border border-[#262636] p-3.5 space-y-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 flex-1 min-w-0">
                    <span className="text-xs font-mono tabular-nums font-bold text-[#e23be2] shrink-0">
                      #{idx + 1}
                    </span>
                    <input
                      type="text"
                      value={sc.title}
                      onChange={(e) => updateScene(sc.id, { title: e.target.value })}
                      className="bg-transparent text-xs font-bold text-white border-b border-transparent focus:border-[#e23be2] focus:outline-none min-w-0 flex-1"
                    />
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleMoveScene(idx, -1)}
                      disabled={idx === 0}
                      className="p-1 rounded hover:bg-[#262636] text-[#9494a8] hover:text-white disabled:opacity-30 cursor-pointer"
                      aria-label="Move scene up"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleMoveScene(idx, 1)}
                      disabled={idx === scenes.length - 1}
                      className="p-1 rounded hover:bg-[#262636] text-[#9494a8] hover:text-white disabled:opacity-30 cursor-pointer"
                      aria-label="Move scene down"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRemoveScene(sc.id)}
                      disabled={scenes.length <= 1}
                      className="p-1 rounded hover:bg-rose-500/15 text-[#9494a8] hover:text-rose-400 disabled:opacity-30 cursor-pointer"
                      aria-label="Remove scene"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <textarea
                  rows={2}
                  value={sc.visualPrompt}
                  onChange={(e) => updateScene(sc.id, { visualPrompt: e.target.value })}
                  placeholder={isCs ? 'Popis záběru scény…' : 'Scene visual prompt…'}
                  className="w-full px-2.5 py-2 rounded-lg bg-[#101018] border border-[#262636] text-xs text-white focus:outline-none focus:border-[#7b5cff] resize-none"
                />

                <input
                  type="text"
                  value={sc.caption}
                  onChange={(e) => updateScene(sc.id, { caption: e.target.value })}
                  placeholder={isCs ? 'Titulek / lower-third scény (i pro .VTT)…' : 'Scene caption / lower-third (also exported to .VTT)…'}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-[#101018] border border-[#262636] text-xs text-[#e2e2ee] placeholder-[#9494a8]/60 focus:outline-none focus:border-[#e23be2]"
                />

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <select
                    value={sc.modelId}
                    onChange={(e) =>
                      updateScene(sc.id, { modelId: e.target.value as DirectorVideoModelId })
                    }
                    className="px-2 py-1.5 rounded-lg bg-[#101018] border border-[#262636] text-[11px] font-semibold text-white"
                  >
                    {DIRECTOR_VIDEO_MODELS.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                  </select>

                  <select
                    value={sc.cameraMotion}
                    onChange={(e) => updateScene(sc.id, { cameraMotion: e.target.value })}
                    className="px-2 py-1.5 rounded-lg bg-[#101018] border border-[#262636] text-[11px] font-semibold text-white"
                  >
                    {CAMERA_PATHS.map((cp) => (
                      <option key={cp} value={cp}>
                        {cp}
                      </option>
                    ))}
                  </select>

                  <select
                    value={sc.transition}
                    onChange={(e) =>
                      updateScene(sc.id, { transition: e.target.value as TransitionType })
                    }
                    className="px-2 py-1.5 rounded-lg bg-[#101018] border border-[#262636] text-[11px] font-semibold text-white"
                  >
                    {TRANSITIONS.map((tr) => (
                      <option key={tr} value={tr}>
                        {tr}
                      </option>
                    ))}
                  </select>

                  <div className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg bg-[#101018] border border-[#262636]">
                    <span className="text-[11px] text-[#9494a8]">{isCs ? 'Délka' : 'Len'}</span>
                    <input
                      type="number"
                      min={2}
                      max={6}
                      value={sc.durationSec}
                      onChange={(e) =>
                        updateScene(sc.id, {
                          durationSec: Math.max(2, Math.min(6, Number(e.target.value) || 3)),
                        })
                      }
                      className="w-10 bg-transparent text-right text-[11px] font-mono tabular-nums font-bold text-white focus:outline-none"
                    />
                    <span className="text-[11px] text-[#9494a8]">s</span>
                  </div>
                </div>

                {/* Optional Start / End Frame pickers */}
                <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px]">
                  <label className="px-2 py-1 rounded-md bg-[#101018] hover:bg-[#1e1e2f] border border-[#262636] text-[#c6c6d8] flex items-center gap-1 cursor-pointer whitespace-nowrap">
                    <ImageIcon className="w-3 h-3 text-[#7b5cff]" />
                    <span>
                      {sc.startFrameUrl
                        ? isCs ? 'Start ✓' : 'Start ✓'
                        : isCs ? 'Start frame' : 'Start frame'}
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => handleSceneFrameFile(sc.id, 'startFrameUrl', e.target.files?.[0])}
                    />
                  </label>
                  <label className="px-2 py-1 rounded-md bg-[#101018] hover:bg-[#1e1e2f] border border-[#262636] text-[#c6c6d8] flex items-center gap-1 cursor-pointer whitespace-nowrap">
                    <ImageIcon className="w-3 h-3 text-[#e23be2]" />
                    <span>
                      {sc.endFrameUrl
                        ? isCs ? 'End ✓' : 'End ✓'
                        : isCs ? 'End frame' : 'End frame'}
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => handleSceneFrameFile(sc.id, 'endFrameUrl', e.target.files?.[0])}
                    />
                  </label>
                  {usableGallery.length > 0 && (
                    <select
                      defaultValue=""
                      onChange={(e) => {
                        const url = e.target.value;
                        if (url) updateScene(sc.id, { startFrameUrl: url });
                        e.target.value = '';
                      }}
                      className="px-2 py-1 rounded-md bg-[#101018] border border-[#262636] text-[#9494a8] text-[11px]"
                    >
                      <option value="">{isCs ? 'Z galerie…' : 'From gallery…'}</option>
                      {usableGallery.map((g, gi) => (
                        <option key={g.id} value={g.imageUrl || ''}>
                          #{gi + 1} {g.prompt.slice(0, 26)}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Right: Advanced Shot Controls, Synced Audio & Ship Export (4 cols) */}
        <div className="xl:col-span-4 space-y-4">
          {/* Advanced Shot Controls */}
          <div className="rounded-xl bg-[#171724] border border-[#262636] p-3.5 space-y-3">
            <div className="flex items-center gap-1.5 text-xs font-bold text-white">
              <Sliders className="w-3.5 h-3.5 text-[#e23be2]" />
              <span>{isCs ? 'Pokročilé řízení záběru' : 'Advanced Shot Controls'}</span>
            </div>

            <div className="space-y-1">
              <div className="flex justify-between text-[11px] text-[#9494a8]">
                <span>{isCs ? 'Rychlost' : 'Speed'}</span>
                <span className="font-mono tabular-nums text-white">{speedMultiplier.toFixed(2)}×</span>
              </div>
              <input
                type="range"
                min={0.5}
                max={1.75}
                step={0.05}
                value={speedMultiplier}
                onChange={(e) => setSpeedMultiplier(Number(e.target.value))}
                className="w-full accent-[#e23be2]"
              />
            </div>

            <div className="space-y-1">
              <div className="flex justify-between text-[11px] text-[#9494a8]">
                <span>{isCs ? 'Intenzita pohybu' : 'Motion Intensity'}</span>
                <span className="font-mono tabular-nums text-white">{Math.round(motionIntensity * 100)}%</span>
              </div>
              <input
                type="range"
                min={0.2}
                max={1.5}
                step={0.05}
                value={motionIntensity}
                onChange={(e) => setMotionIntensity(Number(e.target.value))}
                className="w-full accent-[#7b5cff]"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <select
                value={lutId}
                onChange={(e) => setLutId(e.target.value as DirectorLutId)}
                className="px-2 py-1.5 rounded-lg bg-[#101018] border border-[#262636] text-[11px] font-semibold text-white"
              >
                {DIRECTOR_LUT_PRESETS.map((lut) => (
                  <option key={lut.id} value={lut.id}>
                    {lut.shortLabel}
                  </option>
                ))}
              </select>

              <select
                value={interpolationMode}
                onChange={(e) => setInterpolationMode(e.target.value as InterpolationMode)}
                className="px-2 py-1.5 rounded-lg bg-[#101018] border border-[#262636] text-[11px] font-semibold text-white"
              >
                <option value="smooth-morph">Smooth Morph</option>
                <option value="directional-blend">Directional Blend</option>
                <option value="ken-burns">Ken Burns</option>
              </select>
            </div>

            <select
              value={exportFormat}
              onChange={(e) => setExportFormat(e.target.value as VideoExportFormat)}
              className="w-full px-2 py-1.5 rounded-lg bg-[#101018] border border-[#262636] text-[11px] font-semibold text-white"
            >
              <option value="auto">{isCs ? 'Auto (MP4 / WebM)' : 'Auto (MP4 / WebM)'}</option>
              <option value="mp4">MP4 (H.264)</option>
              <option value="webm-vp9">WebM (VP9)</option>
              <option value="webm-vp8">WebM (VP8)</option>
            </select>
          </div>

          {/* Synchronized Audio / SFX / Voiceover */}
          <div className="rounded-xl bg-[#171724] border border-[#262636] p-3.5 space-y-3">
            <div className="flex items-center gap-1.5 text-xs font-bold text-white">
              <Music className="w-3.5 h-3.5 text-[#7b5cff]" />
              <span>{isCs ? 'Audio, SFX & Hlas v balíčku' : 'Synced Audio, SFX & Voice'}</span>
            </div>

            <div className="space-y-2">
              <label className="flex items-center justify-between text-[11px] text-[#c6c6d8] cursor-pointer">
                <span className="flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={includeMusic}
                    onChange={(e) => setIncludeMusic(e.target.checked)}
                    className="accent-[#e23be2]"
                  />
                  {isCs ? 'Hudba (WAV + mux)' : 'Music (WAV + mux)'}
                </span>
              </label>
              {includeMusic && (
                <select
                  value={musicMood}
                  onChange={(e) => setMusicMood(e.target.value as MusicMoodId)}
                  className="w-full px-2 py-1.5 rounded-lg bg-[#101018] border border-[#262636] text-[11px] text-white"
                >
                  {MUSIC_MOODS.map((m) => (
                    <option key={m.id} value={m.id}>
                      {isCs ? m.labelCs : m.labelEn}
                    </option>
                  ))}
                </select>
              )}

              <label className="flex items-center justify-between text-[11px] text-[#c6c6d8] cursor-pointer pt-1">
                <span className="flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={includeSfx}
                    onChange={(e) => setIncludeSfx(e.target.checked)}
                    className="accent-[#7b5cff]"
                  />
                  <Volume2 className="w-3 h-3 text-[#7b5cff]" />
                  {isCs ? 'SFX přechodový efekt (WAV)' : 'Transition SFX (WAV)'}
                </span>
              </label>
              {includeSfx && (
                <select
                  value={sfxPreset}
                  onChange={(e) => setSfxPreset(e.target.value as SfxPresetId)}
                  className="w-full px-2 py-1.5 rounded-lg bg-[#101018] border border-[#262636] text-[11px] text-white"
                >
                  {SFX_CUES.map((s) => (
                    <option key={s.id} value={s.id}>
                      {isCs ? s.labelCs : s.labelEn}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div className="space-y-2 pt-2 border-t border-[#262636]">
              <textarea
                rows={2}
                value={voiceText}
                onChange={(e) => setVoiceText(e.target.value)}
                placeholder={isCs ? 'Text hlasového komentáře…' : 'Voiceover narration text…'}
                className="w-full px-2 py-1.5 rounded-lg bg-[#101018] border border-[#262636] text-[11px] text-white resize-none focus:outline-none focus:border-[#e23be2]"
              />
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handlePreviewVoice}
                  className="py-1.5 px-2 rounded-lg bg-[#101018] hover:bg-[#1e1e2f] border border-[#262636] text-[11px] font-bold text-white flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap"
                >
                  {voiceSpeaking ? <Square className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                  <span>{isCs ? 'Poslech' : 'Preview'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleRenderVoiceWav}
                  disabled={voiceBusy || !voiceText.trim()}
                  className="py-1.5 px-2 rounded-lg bg-[#7b5cff]/20 hover:bg-[#7b5cff]/30 border border-[#7b5cff]/45 text-[11px] font-bold text-white flex items-center justify-center gap-1 cursor-pointer disabled:opacity-45 whitespace-nowrap"
                >
                  {voiceBusy ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : (
                    <Mic className="w-3 h-3" />
                  )}
                  <span>{voiceWavUrl ? 'WAV ✓' : isCs ? 'Uložit WAV' : 'Render WAV'}</span>
                </button>
              </div>
            </div>
          </div>

          {/* Primary Build & Ship Action */}
          <button
            type="button"
            onClick={handleBuildMasterShip}
            disabled={busy}
            className="w-full py-3 rounded-xl bg-gradient-to-r from-[#e23be2] to-[#7b5cff] hover:opacity-95 text-white text-xs sm:text-sm font-black flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
          >
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Rocket className="w-4 h-4" />}
            <span>
              {busy
                ? `${progress}% · ${isCs ? 'Renderuji Ship…' : 'Rendering Ship…'}`
                : isCs
                ? 'Sestavit Master Video & Balíček'
                : 'Build Master Video & Package'}
            </span>
          </button>

          {statusText && (
            <div className="px-3 py-2 rounded-lg bg-[#101018] border border-[#262636] text-[11px] text-[#c6c6d8] flex items-center gap-2">
              {progress === 100 && masterVideo && (
                <CheckCircle2 className="w-3.5 h-3.5 text-[#2ecc71] shrink-0" />
              )}
              <span>{statusText}</span>
            </div>
          )}

          {/* Output Preview & Production Package Downloads */}
          {masterVideo && (
            <div className="rounded-xl bg-[#101018] border border-[#2ecc71]/40 p-3 space-y-3">
              <video
                src={masterVideo.url}
                controls
                playsInline
                className="w-full rounded-lg bg-black max-h-56"
              />

              <button
                type="button"
                onClick={handleDownloadZipPackage}
                disabled={packing}
                className="w-full py-2.5 rounded-lg bg-[#2ecc71] hover:bg-[#27b864] text-black text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {packing ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Package className="w-4 h-4" />
                )}
                <span>
                  {isCs
                    ? 'Stáhnout celý produkční balíček (.ZIP)'
                    : 'Download Full Production Package (.ZIP)'}
                </span>
              </button>

              <div className="grid grid-cols-2 gap-2 text-[11px]">
                <a
                  href={masterVideo.url}
                  download={`aethercut-ship-master.${masterVideo.extension}`}
                  className="py-1.5 px-2 rounded-lg bg-[#171724] hover:bg-[#222236] border border-[#262636] text-white font-semibold flex items-center justify-center gap-1 whitespace-nowrap"
                >
                  <Download className="w-3 h-3" />
                  <span>{masterVideo.extension.toUpperCase()}</span>
                </a>
                {musicWavUrl && (
                  <a
                    href={musicWavUrl}
                    download={`aethercut-ship-music-${musicMood}.wav`}
                    className="py-1.5 px-2 rounded-lg bg-[#171724] hover:bg-[#222236] border border-[#262636] text-white font-semibold flex items-center justify-center gap-1 whitespace-nowrap"
                  >
                    <Download className="w-3 h-3" />
                    <span>{isCs ? 'Hudba WAV' : 'Music WAV'}</span>
                  </a>
                )}
                <button
                  type="button"
                  onClick={handleDownloadVttOnly}
                  className="py-1.5 px-2 rounded-lg bg-[#171724] hover:bg-[#222236] border border-[#262636] text-white font-semibold flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap"
                >
                  <Download className="w-3 h-3" />
                  <span>{isCs ? 'Titulky VTT' : 'Subtitles VTT'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleDownloadJsonOnly}
                  className="py-1.5 px-2 rounded-lg bg-[#171724] hover:bg-[#222236] border border-[#262636] text-white font-semibold flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap"
                >
                  <Download className="w-3 h-3" />
                  <span>JSON Metadata</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
