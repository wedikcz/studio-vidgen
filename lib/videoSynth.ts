/**
 * Client-side AI Keyframe-to-Video & Multi-Scene Master Timeline Synthesizer
 * Renders smooth 30fps HTML5 WebM videos from real open-source AI keyframes (or uploaded I2V frames)
 * with Ken Burns camera motion, LUT grading, scene transitions, and procedural fallback.
 */

export type VideoExportFormat = 'auto' | 'mp4' | 'webm-vp9' | 'webm-vp8';
export type InterpolationMode = 'smooth-morph' | 'directional-blend' | 'ken-burns';

export interface VideoGradeOptions {
  cssFilter?: string;
  overlayBackground?: string;
  overlayOpacity?: number;
  vignetteOpacity?: number;
  engineLabel?: string;
  exportFormat?: VideoExportFormat;
  interpolationMode?: InterpolationMode;
  includeAudio?: boolean;
  audioMood?: 'ambient' | 'warm' | 'pulse';
  motionIntensity?: number; // 0.2 - 1.5
  speedMultiplier?: number; // 0.5 - 1.75
  captionText?: string;
  fpsOverride?: number; // 18 - 30
  videoBitsPerSecond?: number;
}

export interface VideoSynthesisResult {
  url: string;
  blob: Blob;
  mimeType: string;
  extension: 'mp4' | 'webm';
  hasAudio: boolean;
  bytes: number;
}

export interface SupportedVideoFormatInfo {
  id: VideoExportFormat;
  label: string;
  mimeType: string;
  extension: 'mp4' | 'webm';
  supported: boolean;
}

export function detectSupportedVideoFormats(): SupportedVideoFormatInfo[] {
  if (typeof window === 'undefined' || typeof MediaRecorder === 'undefined') {
    return [
      { id: 'auto', label: 'Auto (MP4 / WebM)', mimeType: 'video/webm', extension: 'webm', supported: true },
    ];
  }
  const hasMp4Avc = MediaRecorder.isTypeSupported('video/mp4;codecs=avc1.42E01E,mp4a.40.2') ||
    MediaRecorder.isTypeSupported('video/mp4;codecs=avc1') ||
    MediaRecorder.isTypeSupported('video/mp4');
  const hasVp9 = MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus') ||
    MediaRecorder.isTypeSupported('video/webm;codecs=vp9');
  const hasVp8 = MediaRecorder.isTypeSupported('video/webm;codecs=vp8,opus') ||
    MediaRecorder.isTypeSupported('video/webm;codecs=vp8');

  return [
    {
      id: 'auto',
      label: hasMp4Avc ? 'Auto (MP4 native)' : 'Auto (WebM VP9/VP8)',
      mimeType: hasMp4Avc ? 'video/mp4' : hasVp9 ? 'video/webm;codecs=vp9' : 'video/webm',
      extension: hasMp4Avc ? 'mp4' : 'webm',
      supported: true,
    },
    {
      id: 'mp4',
      label: hasMp4Avc ? 'MP4 (H.264 native)' : 'MP4 (browser fallback WebM)',
      mimeType: hasMp4Avc ? 'video/mp4' : 'video/webm',
      extension: hasMp4Avc ? 'mp4' : 'webm',
      supported: hasMp4Avc,
    },
    {
      id: 'webm-vp9',
      label: 'WebM (VP9 high quality)',
      mimeType: hasVp9 ? 'video/webm;codecs=vp9' : 'video/webm',
      extension: 'webm',
      supported: hasVp9,
    },
    {
      id: 'webm-vp8',
      label: 'WebM (VP8 wide compat)',
      mimeType: hasVp8 ? 'video/webm;codecs=vp8' : 'video/webm',
      extension: 'webm',
      supported: hasVp8,
    },
  ];
}

export interface MasterTimelineSceneInput {
  title: string;
  visualPrompt: string;
  cameraMotion: string;
  durationSec: number;
  modelId: string;
  transition: 'Cut' | 'Cross Dissolve' | 'Whip Pan' | 'Match Cut';
  hue: number;
  keyframes?: string[];
  caption?: string;
}

const COLOR_THEMES = [
  { c1: '#1b0a2a', c2: '#681862', c3: '#e23be2', accent: '#ff4b8b' },
  { c1: '#0d1322', c2: '#1c274c', c3: '#7b5cff', accent: '#00c9ff' },
  { c1: '#200926', c2: '#4a154b', c3: '#e23be2', accent: '#a855f7' },
  { c1: '#091726', c2: '#184868', c3: '#00c9ff', accent: '#2ecc71' },
  { c1: '#1f0d22', c2: '#571638', c3: '#ea580c', accent: '#fbbf24' },
  { c1: '#120926', c2: '#49187a', c3: '#a855f7', accent: '#ec4899' },
];

function loadImageSafe(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    if (!src || typeof window === 'undefined') {
      resolve(null);
      return;
    }
    const img = new Image();
    if (!src.startsWith('data:') && !src.startsWith('blob:')) {
      img.crossOrigin = 'anonymous';
    }
    const timer = setTimeout(() => resolve(null), 4500);
    img.onload = () => {
      clearTimeout(timer);
      resolve(img.naturalWidth > 0 ? img : null);
    };
    img.onerror = () => {
      clearTimeout(timer);
      resolve(null);
    };
    img.src = src;
  });
}

function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  canvasW: number,
  canvasH: number
) {
  const imgRatio = img.naturalWidth / Math.max(1, img.naturalHeight);
  const canvasRatio = canvasW / Math.max(1, canvasH);

  let drawW = canvasW;
  let drawH = canvasH;
  let offsetX = 0;
  let offsetY = 0;

  if (imgRatio > canvasRatio) {
    drawH = canvasH;
    drawW = canvasH * imgRatio;
    offsetX = (canvasW - drawW) / 2;
  } else {
    drawW = canvasW;
    drawH = canvasW / Math.max(0.01, imgRatio);
    offsetY = (canvasH - drawH) / 2;
  }

  // Slight overscan (1.16x) so Ken Burns zoom/pan never exposes black edges
  const overscan = 1.16;
  const finalW = drawW * overscan;
  const finalH = drawH * overscan;
  const finalX = offsetX - (finalW - drawW) / 2;
  const finalY = offsetY - (finalH - drawH) / 2;

  ctx.drawImage(img, finalX, finalY, finalW, finalH);
}

function computeCameraTransform(
  cameraMotion: string,
  progress: number,
  t: number,
  motionIntensity: number = 1
) {
  const k = Math.max(0.15, Math.min(1.6, motionIntensity));
  let zoom = 1.0;
  let panX = 0;
  let panY = 0;

  if (cameraMotion.includes('Pull')) {
    zoom = 1.0 + (1 - progress) * 0.16 * k;
  } else if (cameraMotion.includes('Push') || cameraMotion.includes('Zoom')) {
    zoom = 1.0 + progress * 0.16 * k;
  } else if (cameraMotion.includes('Pan Right')) {
    zoom = 1.04;
    panX = (progress - 0.5) * 55 * k;
  } else if (cameraMotion.includes('Pan')) {
    zoom = 1.04;
    panX = (progress - 0.5) * -55 * k;
  } else if (cameraMotion.includes('Crane')) {
    zoom = 1.05;
    panY = (0.5 - progress) * 44 * k;
  } else if (cameraMotion.includes('Orbit')) {
    zoom = 1.06 + Math.sin(progress * Math.PI) * 0.06 * k;
    panX = Math.cos(progress * Math.PI * 2) * 26 * k;
    panY = Math.sin(progress * Math.PI * 2) * 16 * k;
  } else if (cameraMotion.includes('POV') || cameraMotion.includes('Drift')) {
    zoom = 1.04;
    panX = Math.sin(t * 2.8) * 10 * k;
    panY = Math.cos(t * 2.1) * 7 * k;
  } else if (cameraMotion.includes('Static')) {
    zoom = 1.0 + progress * 0.015 * k;
  } else {
    zoom = 1.0 + progress * 0.04 * k;
  }

  return { zoom, panX, panY };
}

function drawProceduralFrame(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  t: number,
  theme: { c1: string; c2: string; c3: string; accent: string },
  particles: { x: number; y: number; r: number; speed: number; phase: number }[]
) {
  const grad = ctx.createRadialGradient(
    width * 0.5 + Math.sin(t * 1.2) * 90,
    height * 0.4 + Math.cos(t * 0.8) * 70,
    45,
    width * 0.5,
    height * 0.5,
    Math.max(width, height) * 0.8
  );
  grad.addColorStop(0, theme.c3);
  grad.addColorStop(0.4, theme.c2);
  grad.addColorStop(1, theme.c1);

  ctx.fillStyle = grad;
  ctx.fillRect(-100, -100, width + 200, height + 200);

  ctx.globalAlpha = 0.3;
  for (let i = 0; i < 4; i++) {
    const beamAngle = t * 0.4 + (i * Math.PI) / 2;
    const bx = width * 0.5 + Math.cos(beamAngle) * width * 0.6;
    const by = height * 0.5 + Math.sin(beamAngle) * height * 0.6;
    const beamGrad = ctx.createLinearGradient(width * 0.5, height * 0.5, bx, by);
    beamGrad.addColorStop(0, theme.accent);
    beamGrad.addColorStop(1, 'transparent');
    ctx.fillStyle = beamGrad;
    ctx.beginPath();
    ctx.arc(width * 0.5, height * 0.5, Math.max(width, height) * 0.6, beamAngle - 0.2, beamAngle + 0.2);
    ctx.lineTo(width * 0.5, height * 0.5);
    ctx.fill();
  }

  ctx.globalAlpha = 0.55;
  particles.forEach((p) => {
    const px = (p.x + Math.sin(t + p.phase) * 28 + width) % width;
    const py = (p.y - t * p.speed * 22 + height) % height;
    ctx.fillStyle = theme.accent;
    ctx.beginPath();
    ctx.arc(px, py, p.r * (1 + Math.sin(t * 3 + p.phase) * 0.25), 0, Math.PI * 2);
    ctx.fill();
  });
}

function drawSceneVisualLayer(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  images: HTMLImageElement[],
  cameraMotion: string,
  progress: number,
  t: number,
  theme: { c1: string; c2: string; c3: string; accent: string },
  particles: { x: number; y: number; r: number; speed: number; phase: number }[],
  cssFilter?: string,
  interpolationMode: InterpolationMode = 'smooth-morph',
  motionIntensity: number = 1
) {
  const { zoom, panX, panY } = computeCameraTransform(cameraMotion, progress, t, motionIntensity);

  ctx.save();
  if (cssFilter && cssFilter !== 'none') {
    ctx.filter = cssFilter;
  }
  ctx.translate(width / 2, height / 2);
  ctx.scale(zoom, zoom);
  ctx.translate(-width / 2 + panX, -height / 2 + panY);

  if (images.length >= 2) {
    if (interpolationMode === 'directional-blend') {
      drawCoverImage(ctx, images[0], width, height);
      const blend = Math.max(0, Math.min(1, (progress - 0.1) / 0.8));
      const eased = blend * blend * (3 - 2 * blend);
      const wipeX = Math.round(eased * width);
      if (wipeX > 2) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(width - wipeX, 0, wipeX, height);
        ctx.clip();
        ctx.globalAlpha = Math.min(1, 0.35 + eased * 0.75);
        drawCoverImage(ctx, images[1], width, height);
        ctx.restore();
      }
    } else if (interpolationMode === 'ken-burns') {
      const idx = progress < 0.5 ? 0 : 1;
      const localAlpha = progress >= 0.44 && progress <= 0.56 ? (progress - 0.44) / 0.12 : 1;
      drawCoverImage(ctx, images[0], width, height);
      if (idx === 1 || (progress >= 0.44 && progress <= 0.56)) {
        ctx.save();
        ctx.globalAlpha = idx === 1 && progress > 0.56 ? 1 : Math.max(0, Math.min(1, localAlpha));
        drawCoverImage(ctx, images[1], width, height);
        ctx.restore();
      }
    } else {
      // smooth-morph: dual-stage optical ease + subtle mid-frame micro-scale continuity
      drawCoverImage(ctx, images[0], width, height);
      const blend = Math.max(0, Math.min(1, (progress - 0.08) / 0.84));
      const smoother = blend * blend * blend * (blend * (blend * 6 - 15) + 10);
      if (smoother > 0.005) {
        ctx.save();
        ctx.globalAlpha = smoother;
        const morphScale = 1.03 - smoother * 0.03;
        ctx.translate(width / 2, height / 2);
        ctx.scale(morphScale, morphScale);
        ctx.translate(-width / 2, -height / 2);
        drawCoverImage(ctx, images[1], width, height);
        ctx.restore();
      }
    }

    // Subtle floating bokeh light leaks over real AI keyframes
    ctx.globalAlpha = 0.22;
    particles.slice(0, 14).forEach((p) => {
      const px = (p.x + Math.sin(t + p.phase) * 22 + width) % width;
      const py = (p.y - t * p.speed * 18 + height) % height;
      ctx.fillStyle = theme.accent;
      ctx.beginPath();
      ctx.arc(px, py, p.r * 1.4, 0, Math.PI * 2);
      ctx.fill();
    });
  } else if (images.length === 1) {
    drawCoverImage(ctx, images[0], width, height);
    ctx.globalAlpha = 0.22;
    particles.slice(0, 14).forEach((p) => {
      const px = (p.x + Math.sin(t + p.phase) * 22 + width) % width;
      const py = (p.y - t * p.speed * 18 + height) % height;
      ctx.fillStyle = theme.accent;
      ctx.beginPath();
      ctx.arc(px, py, p.r * 1.4, 0, Math.PI * 2);
      ctx.fill();
    });
  } else {
    drawProceduralFrame(ctx, width, height, t, theme, particles);
  }

  ctx.restore();
}

function selectRecorderMimeAndExt(
  preferred: VideoExportFormat = 'auto',
  withAudio: boolean = false
): { mimeType: string; extension: 'mp4' | 'webm' } {
  const candidates: Array<{ mime: string; ext: 'mp4' | 'webm' }> =
    preferred === 'mp4' || preferred === 'auto'
      ? [
          ...(withAudio
            ? [{ mime: 'video/mp4;codecs=avc1.42E01E,mp4a.40.2', ext: 'mp4' as const }]
            : []),
          { mime: 'video/mp4;codecs=avc1', ext: 'mp4' },
          { mime: 'video/mp4', ext: 'mp4' },
          ...(withAudio
            ? [{ mime: 'video/webm;codecs=vp9,opus', ext: 'webm' as const }]
            : []),
          { mime: 'video/webm;codecs=vp9', ext: 'webm' },
          ...(withAudio
            ? [{ mime: 'video/webm;codecs=vp8,opus', ext: 'webm' as const }]
            : []),
          { mime: 'video/webm;codecs=vp8', ext: 'webm' },
        ]
      : preferred === 'webm-vp9'
      ? [
          ...(withAudio
            ? [{ mime: 'video/webm;codecs=vp9,opus', ext: 'webm' as const }]
            : []),
          { mime: 'video/webm;codecs=vp9', ext: 'webm' },
          { mime: 'video/webm;codecs=vp8', ext: 'webm' },
        ]
      : [
          ...(withAudio
            ? [{ mime: 'video/webm;codecs=vp8,opus', ext: 'webm' as const }]
            : []),
          { mime: 'video/webm;codecs=vp8', ext: 'webm' },
        ];

  for (const c of candidates) {
    if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(c.mime)) {
      return { mimeType: c.mime, extension: c.ext };
    }
  }
  return { mimeType: 'video/webm', extension: 'webm' };
}

function createAmbientAudioTrack(
  mood: 'ambient' | 'warm' | 'pulse' = 'ambient',
  durationSec: number = 5
): { track: MediaStreamTrack | null; cleanup: () => void } {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return { track: null, cleanup: () => {} };
    const ctx = new AudioCtx();
    const dest = ctx.createMediaStreamDestination();
    const master = ctx.createGain();
    master.gain.setValueAtTime(0.001, ctx.currentTime);
    master.gain.exponentialRampToValueAtTime(0.14, ctx.currentTime + 0.6);
    master.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + Math.max(1.5, durationSec));
    master.connect(dest);

    const freqs =
      mood === 'warm'
        ? [196, 246.94, 293.66]
        : mood === 'pulse'
        ? [110, 164.81, 220]
        : [130.81, 196, 261.63];

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(mood === 'pulse' ? 680 : 520, ctx.currentTime);
    filter.connect(master);

    const oscs = freqs.map((f, idx) => {
      const osc = ctx.createOscillator();
      osc.type = idx === 0 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(f, ctx.currentTime);
      osc.detune.setValueAtTime((idx - 1) * 5, ctx.currentTime);
      if (mood === 'pulse' && idx === 0) {
        const lfo = ctx.createOscillator();
        const lfoGain = ctx.createGain();
        lfo.frequency.setValueAtTime(1.6, ctx.currentTime);
        lfoGain.gain.setValueAtTime(220, ctx.currentTime);
        lfo.connect(lfoGain);
        lfoGain.connect(filter.frequency);
        lfo.start();
        lfo.stop(ctx.currentTime + durationSec + 0.5);
      }
      osc.connect(filter);
      osc.start();
      osc.stop(ctx.currentTime + durationSec + 0.5);
      return osc;
    });

    const track = dest.stream.getAudioTracks()[0] || null;
    const cleanup = () => {
      try {
        oscs.forEach((o) => {
          try {
            o.stop();
          } catch {
            // already stopped
          }
        });
        void ctx.close();
      } catch {
        // ignore close errors
      }
    };
    return { track, cleanup };
  } catch {
    return { track: null, cleanup: () => {} };
  }
}

function getRecorderMimeType(): string {
  return selectRecorderMimeAndExt('auto', false).mimeType;
}

export async function createSyntheticVideoResult(
  prompt: string,
  style: string,
  cameraMotion: string,
  durationSec: number = 5,
  aspectRatio: '16:9' | '9:16' = '16:9',
  hue: number = 0,
  gradeOptions?: VideoGradeOptions,
  keyframes?: string[]
): Promise<VideoSynthesisResult | null> {
  if (typeof window === 'undefined') return null;

  const width = aspectRatio === '9:16' ? 540 : 960;
  const height = aspectRatio === '9:16' ? 960 : 540;

  const loadedImagesRaw = await Promise.all((keyframes || []).filter(Boolean).map(loadImageSafe));
  const loadedImages = loadedImagesRaw.filter((img): img is HTMLImageElement => img !== null);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const fps = Math.max(18, Math.min(30, Math.round(gradeOptions?.fpsOverride || 30)));
  const speed = Math.max(0.5, Math.min(1.75, gradeOptions?.speedMultiplier || 1));
  const clampedSec = Math.min(Math.max(durationSec / speed, 3), 10);
  const totalFrames = Math.round(clampedSec * fps);
  const motionIntensity = gradeOptions?.motionIntensity ?? 1;

  const stream = canvas.captureStream(fps);
  const audioSetup = gradeOptions?.includeAudio
    ? createAmbientAudioTrack(gradeOptions.audioMood || 'ambient', clampedSec)
    : { track: null, cleanup: () => {} };
  if (audioSetup.track) {
    stream.addTrack(audioSetup.track);
  }

  const chosen = selectRecorderMimeAndExt(
    gradeOptions?.exportFormat || 'auto',
    Boolean(audioSetup.track)
  );

  const recordedChunks: Blob[] = [];
  let recorder: MediaRecorder;
  let actualMime = chosen.mimeType;
  let actualExt = chosen.extension;
  try {
    recorder = new MediaRecorder(stream, {
      mimeType: chosen.mimeType,
      videoBitsPerSecond: gradeOptions?.videoBitsPerSecond || 3600000,
    });
  } catch {
    actualMime = 'video/webm';
    actualExt = 'webm';
    recorder = new MediaRecorder(stream);
  }

  recorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) {
      recordedChunks.push(e.data);
    }
  };

  let currentFrame = 0;

  const theme = COLOR_THEMES[Math.abs(hue) % COLOR_THEMES.length];

  const particles: { x: number; y: number; r: number; speed: number; phase: number }[] = [];
  for (let i = 0; i < 36; i++) {
    particles.push({
      x: Math.random() * width,
      y: Math.random() * height,
      r: Math.random() * 3.5 + 1.5,
      speed: Math.random() * 1.4 + 0.5,
      phase: Math.random() * Math.PI * 2,
    });
  }

  const engineLabel = (gradeOptions?.engineLabel || style.split('·')[0] || 'OPEN DIFFUSION')
    .trim()
    .slice(0, 22)
    .toUpperCase();

  return new Promise<VideoSynthesisResult>((resolve) => {
    recorder.onstop = () => {
      audioSetup.cleanup();
      const baseMime = actualMime.split(';')[0] || `video/${actualExt}`;
      const blob = new Blob(recordedChunks, { type: baseMime });
      const url = URL.createObjectURL(blob);
      resolve({
        url,
        blob,
        mimeType: actualMime,
        extension: actualExt,
        hasAudio: Boolean(audioSetup.track),
        bytes: blob.size,
      });
    };

    recorder.start(100);

    const interval = setInterval(() => {
      currentFrame++;
      const progress = Math.min(1, currentFrame / totalFrames);
      const t = currentFrame / fps;

      ctx.clearRect(0, 0, width, height);

      drawSceneVisualLayer(
        ctx,
        width,
        height,
        loadedImages,
        cameraMotion,
        progress,
        t,
        theme,
        particles,
        gradeOptions?.cssFilter,
        gradeOptions?.interpolationMode || 'smooth-morph',
        motionIntensity
      );

      // Optional baked LUT color tint overlay
      if (gradeOptions?.overlayOpacity && gradeOptions.overlayOpacity > 0) {
        ctx.save();
        ctx.globalAlpha = Math.min(gradeOptions.overlayOpacity, 0.45);
        const tintGrad = ctx.createLinearGradient(0, 0, width, height);
        tintGrad.addColorStop(0, theme.c3);
        tintGrad.addColorStop(1, theme.accent);
        ctx.fillStyle = tintGrad;
        ctx.fillRect(0, 0, width, height);
        ctx.restore();
      }

      // Vignette border
      ctx.globalAlpha = gradeOptions?.vignetteOpacity
        ? Math.min(0.4 + gradeOptions.vignetteOpacity * 0.45, 0.88)
        : 0.42;
      const vignette = ctx.createRadialGradient(
        width / 2,
        height / 2,
        Math.min(width, height) * 0.32,
        width / 2,
        height / 2,
        Math.max(width, height) * 0.72
      );
      vignette.addColorStop(0, 'transparent');
      vignette.addColorStop(1, '#000000');
      ctx.fillStyle = vignette;
      ctx.fillRect(0, 0, width, height);

      // Clean Cinema HUD Overlays
      ctx.globalAlpha = 1.0;

      ctx.fillStyle = 'rgba(0, 0, 0, 0.65)';
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)';
      ctx.lineWidth = 1;
      const badgeW = 216;
      const badgeH = 30;
      ctx.beginPath();
      ctx.roundRect(22, 22, badgeW, badgeH, 10);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#e23be2';
      ctx.beginPath();
      ctx.arc(38, 37, 4, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(
        `${engineLabel} · ${loadedImages.length > 0 ? 'AI KEYFRAMES' : 'SYNTH'}`,
        50,
        41
      );

      const currentTimeSec = Math.floor(progress * durationSec);
      const formattedSecs = String(currentTimeSec).padStart(2, '0');
      ctx.fillStyle = 'rgba(0, 0, 0, 0.65)';
      ctx.beginPath();
      ctx.roundRect(width - 134, 22, 112, 30, 10);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#2ecc71';
      ctx.font = 'bold 11px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(`00:${formattedSecs} / ${fps}FPS`, width - 78, 41);

      // Subtle bottom caption bar (custom subtitle if provided)
      const activeCaption = gradeOptions?.captionText?.trim();
      if (activeCaption) {
        ctx.save();
        ctx.fillStyle = 'rgba(0, 0, 0, 0.72)';
        ctx.beginPath();
        ctx.roundRect(Math.round(width * 0.08), height - 116, Math.round(width * 0.84), 38, 10);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 15px sans-serif';
        ctx.textAlign = 'center';
        const subLine = activeCaption.length > 56 ? `${activeCaption.slice(0, 53)}…` : activeCaption;
        ctx.fillText(subLine, width / 2, height - 92);
        ctx.restore();
      }

      ctx.fillStyle = 'rgba(0, 0, 0, 0.68)';
      ctx.beginPath();
      ctx.roundRect(22, height - 64, width - 44, 42, 10);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 12px sans-serif';
      ctx.textAlign = 'left';
      const promptSnippet = prompt.length > 62 ? `${prompt.slice(0, 59)}…` : prompt;
      ctx.fillText(promptSnippet, 36, height - 43);

      ctx.fillStyle = '#a0a0b8';
      ctx.font = '10px monospace';
      ctx.fillText(`${cameraMotion.toUpperCase()} · ${width}x${height} · ${speed.toFixed(2)}X`, 36, height - 28);

      if (currentFrame >= totalFrames) {
        clearInterval(interval);
        recorder.stop();
      }
    }, 1000 / fps);
  });
}

export async function createSyntheticVideoBlob(
  prompt: string,
  style: string,
  cameraMotion: string,
  durationSec: number = 5,
  aspectRatio: '16:9' | '9:16' = '16:9',
  hue: number = 0,
  gradeOptions?: VideoGradeOptions,
  keyframes?: string[]
): Promise<string> {
  const result = await createSyntheticVideoResult(
    prompt,
    style,
    cameraMotion,
    durationSec,
    aspectRatio,
    hue,
    gradeOptions,
    keyframes
  );
  return result?.url || '';
}

export function detectVideoExtension(url: string, mimeHint?: string): 'mp4' | 'webm' {
  if (mimeHint && mimeHint.toLowerCase().includes('mp4')) return 'mp4';
  if (/\.mp4(\?|$|#)/i.test(url)) return 'mp4';
  return 'webm';
}

export async function createMasterTimelineVideoResult(
  scenes: MasterTimelineSceneInput[],
  aspectRatio: '16:9' | '9:16' = '16:9',
  gradeOptions?: VideoGradeOptions
): Promise<VideoSynthesisResult | null> {
  if (typeof window === 'undefined' || scenes.length === 0) return null;

  const width = aspectRatio === '9:16' ? 540 : 960;
  const height = aspectRatio === '9:16' ? 960 : 540;

  const sceneImages = await Promise.all(
    scenes.map(async (scene) => {
      const imgs = await Promise.all((scene.keyframes || []).filter(Boolean).map(loadImageSafe));
      return imgs.filter((img): img is HTMLImageElement => img !== null);
    })
  );

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const offscreen = document.createElement('canvas');
  offscreen.width = width;
  offscreen.height = height;
  const offCtx = offscreen.getContext('2d');

  const fps = Math.max(18, Math.min(30, Math.round(gradeOptions?.fpsOverride || 24)));
  const speed = Math.max(0.5, Math.min(1.75, gradeOptions?.speedMultiplier || 1));
  const motionIntensity = gradeOptions?.motionIntensity ?? 1;
  // Scale durations nicely if timeline is very long (keep total export <= 24s)
  const rawTotal = scenes.reduce((acc, s) => acc + Math.max(2, Math.min(s.durationSec / speed, 7)), 0);
  const scale = rawTotal > 24 ? 24 / rawTotal : 1;
  const segments = scenes.map((scene, idx) => {
    const dur = Math.max(1.8, Math.min(scene.durationSec / speed, 7) * scale);
    return {
      scene,
      images: sceneImages[idx],
      frames: Math.round(dur * fps),
      dur,
    };
  });

  const totalFrames = segments.reduce((sum, seg) => sum + seg.frames, 0);
  const totalSec = Math.max(2, totalFrames / fps);
  const stream = canvas.captureStream(fps);
  const audioSetup = gradeOptions?.includeAudio
    ? createAmbientAudioTrack(gradeOptions.audioMood || 'ambient', totalSec)
    : { track: null, cleanup: () => {} };
  if (audioSetup.track) {
    stream.addTrack(audioSetup.track);
  }

  const chosen = selectRecorderMimeAndExt(
    gradeOptions?.exportFormat || 'auto',
    Boolean(audioSetup.track)
  );

  const recordedChunks: Blob[] = [];
  let recorder: MediaRecorder;
  let actualMime = chosen.mimeType;
  let actualExt = chosen.extension;
  try {
    recorder = new MediaRecorder(stream, {
      mimeType: chosen.mimeType,
      videoBitsPerSecond: gradeOptions?.videoBitsPerSecond || 3600000,
    });
  } catch {
    actualMime = 'video/webm';
    actualExt = 'webm';
    recorder = new MediaRecorder(stream);
  }

  recorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) {
      recordedChunks.push(e.data);
    }
  };

  const particles: { x: number; y: number; r: number; speed: number; phase: number }[] = [];
  for (let i = 0; i < 28; i++) {
    particles.push({
      x: Math.random() * width,
      y: Math.random() * height,
      r: Math.random() * 3 + 1.5,
      speed: Math.random() * 1.2 + 0.5,
      phase: Math.random() * Math.PI * 2,
    });
  }

  let globalFrame = 0;
  let segIndex = 0;
  let segFrame = 0;
  const interpolationMode = gradeOptions?.interpolationMode || 'smooth-morph';

  return new Promise<VideoSynthesisResult>((resolve) => {
    recorder.onstop = () => {
      audioSetup.cleanup();
      const baseMime = actualMime.split(';')[0] || `video/${actualExt}`;
      const blob = new Blob(recordedChunks, { type: baseMime });
      const url = URL.createObjectURL(blob);
      resolve({
        url,
        blob,
        mimeType: actualMime,
        extension: actualExt,
        hasAudio: Boolean(audioSetup.track),
        bytes: blob.size,
      });
    };

    recorder.start(120);

    const interval = setInterval(() => {
      const seg = segments[segIndex];
      if (!seg || globalFrame >= totalFrames) {
        clearInterval(interval);
        recorder.stop();
        return;
      }

      const progress = Math.min(1, segFrame / Math.max(1, seg.frames));
      const t = globalFrame / fps;
      const theme = COLOR_THEMES[Math.abs(seg.scene.hue) % COLOR_THEMES.length];

      ctx.clearRect(0, 0, width, height);
      drawSceneVisualLayer(
        ctx,
        width,
        height,
        seg.images,
        seg.scene.cameraMotion,
        progress,
        t,
        theme,
        particles,
        gradeOptions?.cssFilter,
        interpolationMode,
        motionIntensity
      );

      // Apply scene-to-next transition near end of segment (last 12 frames)
      const transitionFrames = 12;
      const framesRemaining = seg.frames - segFrame;
      const nextSeg = segments[segIndex + 1];

      if (nextSeg && framesRemaining <= transitionFrames && offCtx && seg.scene.transition !== 'Cut') {
        const transProgress = 1 - framesRemaining / transitionFrames;
        const nextTheme = COLOR_THEMES[Math.abs(nextSeg.scene.hue) % COLOR_THEMES.length];
        offCtx.clearRect(0, 0, width, height);
        drawSceneVisualLayer(
          offCtx,
          width,
          height,
          nextSeg.images,
          nextSeg.scene.cameraMotion,
          0.02,
          t,
          nextTheme,
          particles,
          gradeOptions?.cssFilter,
          interpolationMode,
          motionIntensity
        );

        ctx.save();
        if (seg.scene.transition === 'Cross Dissolve') {
          ctx.globalAlpha = transProgress;
          ctx.drawImage(offscreen, 0, 0);
        } else if (seg.scene.transition === 'Whip Pan') {
          const shift = Math.floor(transProgress * width);
          ctx.drawImage(offscreen, width - shift, 0);
        } else if (seg.scene.transition === 'Match Cut') {
          const z = 0.85 + transProgress * 0.15;
          ctx.globalAlpha = transProgress;
          ctx.translate(width / 2, height / 2);
          ctx.scale(z, z);
          ctx.drawImage(offscreen, -width / 2, -height / 2);
        }
        ctx.restore();
      }

      // LUT Overlay & Vignette
      if (gradeOptions?.overlayOpacity && gradeOptions.overlayOpacity > 0) {
        ctx.save();
        ctx.globalAlpha = Math.min(gradeOptions.overlayOpacity, 0.42);
        const tintGrad = ctx.createLinearGradient(0, 0, width, height);
        tintGrad.addColorStop(0, theme.c3);
        tintGrad.addColorStop(1, theme.accent);
        ctx.fillStyle = tintGrad;
        ctx.fillRect(0, 0, width, height);
        ctx.restore();
      }

      ctx.globalAlpha = gradeOptions?.vignetteOpacity
        ? Math.min(0.4 + gradeOptions.vignetteOpacity * 0.45, 0.85)
        : 0.4;
      const vig = ctx.createRadialGradient(
        width / 2,
        height / 2,
        Math.min(width, height) * 0.34,
        width / 2,
        height / 2,
        Math.max(width, height) * 0.72
      );
      vig.addColorStop(0, 'transparent');
      vig.addColorStop(1, '#000000');
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, width, height);

      // Optional baked subtitle / lower-third caption
      const sceneCaption = (seg.scene.caption || gradeOptions?.captionText || '').trim();
      if (sceneCaption) {
        ctx.save();
        ctx.globalAlpha = 1.0;
        ctx.fillStyle = 'rgba(0,0,0,0.74)';
        ctx.beginPath();
        ctx.roundRect(Math.round(width * 0.08), height - 96, Math.round(width * 0.84), 36, 9);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 14px sans-serif';
        ctx.textAlign = 'center';
        const line = sceneCaption.length > 58 ? `${sceneCaption.slice(0, 55)}…` : sceneCaption;
        ctx.fillText(line, width / 2, height - 73);
        ctx.restore();
      }

      // Compact Master Film Slate
      ctx.globalAlpha = 1.0;
      ctx.fillStyle = 'rgba(0,0,0,0.68)';
      ctx.beginPath();
      ctx.roundRect(20, height - 48, 340, 28, 8);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 11px monospace';
      ctx.textAlign = 'left';
      ctx.fillText(
        `SCENE ${segIndex + 1}/${segments.length} · ${seg.scene.title.slice(0, 22)} · ${seg.scene.modelId.toUpperCase()}`,
        30,
        height - 30
      );

      globalFrame++;
      segFrame++;
      if (segFrame >= seg.frames) {
        segIndex++;
        segFrame = 0;
      }
    }, 1000 / fps);
  });
}

export async function createMasterTimelineVideoBlob(
  scenes: MasterTimelineSceneInput[],
  aspectRatio: '16:9' | '9:16' = '16:9',
  gradeOptions?: VideoGradeOptions
): Promise<string> {
  const result = await createMasterTimelineVideoResult(scenes, aspectRatio, gradeOptions);
  return result?.url || '';
}
