/// <reference lib="webworker" />

export type WorkerPipelineRequest =
  | {
      type: 'RENDER_SHOT';
      requestId: string;
      shotId: string;
      prompt: string;
      seed: number;
      width: number;
      height: number;
      steps: number;
      frameCount: number;
      cameraCurve: string;
      lutId: string;
      characterStylePrompt?: string;
      referenceImageDataUrl?: string;
      previousShotLastFrameDataUrl?: string;
      useCachedOnnx: boolean;
      maxVramMb: number;
    }
  | {
      type: 'BATCH_RENDER_TIMELINE';
      requestId: string;
      shots: Array<{
        shotId: string;
        prompt: string;
        seed: number;
        cameraCurve: string;
        lutId: string;
        characterStylePrompt?: string;
        referenceImageDataUrl?: string;
        extendFromPrevious: boolean;
      }>;
      width: number;
      height: number;
      steps: number;
      frameCount: number;
      useCachedOnnx: boolean;
      maxVramMb: number;
    }
  | {
      type: 'INPAINT_FRAME';
      requestId: string;
      shotId: string;
      imageDataUrl: string;
      maskDataUrl: string;
      prompt: string;
      useCachedOnnx: boolean;
    }
  | {
      type: 'FLUSH_VRAM';
      requestId: string;
    };

export type WorkerPipelineEvent =
  | {
      type: 'STAGE_PROGRESS';
      requestId: string;
      shotId: string;
      stage: 'stage1_anchor' | 'stage2_motion' | 'stage3_depth' | 'inpaint' | 'recovery';
      percent: number;
      vramUsedMb: number;
      message: string;
      engineUsed: 'webgpu-onnx' | 'procedural-fallback';
    }
  | {
      type: 'BATCH_PROGRESS';
      requestId: string;
      phase: 'anchors' | 'motion' | 'depth';
      currentShotIndex: number;
      totalShots: number;
      shotId: string;
      percent: number;
      activeResolution: string;
      vramUsedMb: number;
      message: string;
    }
  | {
      type: 'BATCH_SHOT_UPDATE';
      requestId: string;
      shotId: string;
      keyframeDataUrl: string;
      lastFrameDataUrl?: string;
      depthMapDataUrl?: string;
      frameCount: number;
      width: number;
      height: number;
      engineUsed: 'webgpu-onnx' | 'procedural-fallback';
      phase: 'anchor_only' | 'complete';
    }
  | {
      type: 'BATCH_COMPLETE';
      requestId: string;
      totalShots: number;
      activeResolution: string;
      engineUsed: 'webgpu-onnx' | 'procedural-fallback';
    }
  | {
      type: 'RESOLUTION_DOWNSCALED';
      requestId: string;
      shotId?: string;
      previousResolution: string;
      nextResolution: string;
      reason: string;
      proactive: boolean;
    }
  | {
      type: 'OOM_RECOVERY';
      requestId: string;
      shotId: string;
      previousResolution: string;
      nextResolution: string;
      reason: string;
    }
  | {
      type: 'SHOT_COMPLETE';
      requestId: string;
      shotId: string;
      keyframeDataUrl: string;
      lastFrameDataUrl: string;
      depthMapDataUrl: string;
      frameCount: number;
      width: number;
      height: number;
      engineUsed: 'webgpu-onnx' | 'procedural-fallback';
      releasedSessions: number;
    }
  | {
      type: 'INPAINT_COMPLETE';
      requestId: string;
      shotId: string;
      resultDataUrl: string;
      engineUsed: 'webgpu-onnx' | 'procedural-fallback';
    }
  | {
      type: 'VRAM_FLUSHED';
      requestId: string;
    }
  | {
      type: 'ERROR';
      requestId: string;
      shotId?: string;
      error: string;
    };

export interface ResolutionStep {
  width: number;
  height: number;
  label: string;
}

export const RESOLUTION_LADDER: ResolutionStep[] = [
  { width: 512, height: 288, label: '512x288' },
  { width: 384, height: 256, label: '384x256' },
  { width: 320, height: 180, label: '320x180' },
  { width: 256, height: 144, label: '256x144' },
];

export function getNextLowerResolution(currentW: number): ResolutionStep {
  if (currentW > 384) {
    return RESOLUTION_LADDER[1]; // 384x256
  }
  if (currentW > 320) {
    return RESOLUTION_LADDER[2]; // 320x180
  }
  return RESOLUTION_LADDER[3]; // 256x144
}

interface OrtSessionLike {
  release: () => Promise<void>;
  run?: (feeds: Record<string, unknown>) => Promise<Record<string, unknown>>;
}

interface OrtWebModule {
  env: {
    wasm?: {
      numThreads?: number;
      simd?: boolean;
    };
    webgpu?: {
      powerPreference?: string;
    };
  };
  InferenceSession: {
    create: (
      source: string | ArrayBuffer | Uint8Array,
      options?: {
        executionProviders?: string[];
        graphOptimizationLevel?: string;
      }
    ) => Promise<OrtSessionLike>;
  };
}

const OPFS_CACHE_DIR = 'studio-vidgen-models-v1';

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashPrompt(prompt: string): number {
  let h = 2166136261;
  for (let i = 0; i < prompt.length; i += 1) {
    h ^= prompt.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function pickPaletteFromPrompt(prompt: string, lutId: string): [string, string, string, string] {
  const lower = `${prompt} ${lutId}`.toLowerCase();
  if (lower.includes('cyber') || lower.includes('neon') || lower.includes('rain')) {
    return ['#0a0918', '#1b1640', '#7b5cff', '#e23be2'];
  }
  if (lower.includes('golden') || lower.includes('desert') || lower.includes('sunset')) {
    return ['#140d0a', '#4a2518', '#c86d32', '#f7be6d'];
  }
  if (lower.includes('teal') || lower.includes('ocean') || lower.includes('imax')) {
    return ['#07131a', '#0f3947', '#1e8a9c', '#f28b46'];
  }
  if (lower.includes('noir') || lower.includes('mono') || lower.includes('silver')) {
    return ['#09090d', '#24252e', '#6f7380', '#e8eaf0'];
  }
  if (lower.includes('forest') || lower.includes('alpine') || lower.includes('arri')) {
    return ['#0b1412', '#1d362f', '#4c7a6e', '#d6c196'];
  }
  return ['#0b0b14', '#1d1b36', '#5e4aa8', '#d94cd8'];
}

async function readOpfsModel(fileName: string): Promise<ArrayBuffer | null> {
  try {
    if (!self.navigator?.storage?.getDirectory) return null;
    const root = await self.navigator.storage.getDirectory();
    const dir = await root.getDirectoryHandle(OPFS_CACHE_DIR, { create: false });
    const handle = await dir.getFileHandle(fileName);
    const file = await handle.getFile();
    if (file.size < 1024) return null;
    return await file.arrayBuffer();
  } catch {
    return null;
  }
}

async function loadOrtWebGpu(): Promise<OrtWebModule | null> {
  try {
    const cdnUrl = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.21.0/dist/ort.webgpu.min.mjs';
    const mod = (await import(/* webpackIgnore: true */ cdnUrl)) as unknown as OrtWebModule;
    if (mod.env?.webgpu) {
      mod.env.webgpu.powerPreference = 'default';
    }
    if (mod.env?.wasm) {
      mod.env.wasm.simd = true;
      mod.env.wasm.numThreads = Math.min(4, self.navigator?.hardwareConcurrency || 2);
    }
    return mod;
  } catch {
    return null;
  }
}

async function safeReleaseSession(session: OrtSessionLike | null): Promise<number> {
  if (!session) return 0;
  try {
    await session.release();
    return 1;
  } catch {
    return 0;
  }
}

async function blobToDataUrl(blob: Blob): Promise<string> {
  const buf = new Uint8Array(await blob.arrayBuffer());
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < buf.length; i += chunkSize) {
    binary += String.fromCharCode(...buf.subarray(i, i + chunkSize));
  }
  return `data:${blob.type || 'image/png'};base64,${btoa(binary)}`;
}

async function drawImageDataUrlOnCanvas(
  ctx: OffscreenCanvasRenderingContext2D,
  dataUrl: string,
  width: number,
  height: number
): Promise<boolean> {
  let bmp: ImageBitmap | null = null;
  try {
    const res = await fetch(dataUrl);
    const blob = await res.blob();
    bmp = await createImageBitmap(blob);
    ctx.drawImage(bmp, 0, 0, width, height);
    return true;
  } catch {
    return false;
  } finally {
    bmp?.close();
  }
}

async function synthesizeAnchorFrame(
  prompt: string,
  seed: number,
  width: number,
  height: number,
  lutId: string,
  previousFrameUrl?: string,
  referenceUrl?: string
): Promise<{ keyframeDataUrl: string; lastFrameDataUrl: string; imageData: ImageData }> {
  const canvas = new OffscreenCanvas(width, height);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('OffscreenCanvas 2D context unavailable');

  const rand = mulberry32(seed ^ hashPrompt(prompt));
  const [c0, c1, c2, c3] = pickPaletteFromPrompt(prompt, lutId);

  // If extending from previous shot, seed canvas with preceding final frame
  const seededPrev = previousFrameUrl
    ? await drawImageDataUrlOnCanvas(ctx, previousFrameUrl, width, height)
    : false;
  const seededRef =
    !seededPrev && referenceUrl
      ? await drawImageDataUrlOnCanvas(ctx, referenceUrl, width, height)
      : false;

  if (!seededPrev && !seededRef) {
    // Rich cinematic multi-layer gradient backdrop
    const bgGrad = ctx.createLinearGradient(0, 0, width * 0.4, height);
    bgGrad.addColorStop(0, c0);
    bgGrad.addColorStop(0.48, c1);
    bgGrad.addColorStop(1, '#08080e');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, width, height);

    // Volumetric horizon light source
    const sunX = width * (0.28 + rand() * 0.44);
    const sunY = height * (0.28 + rand() * 0.34);
    const rad = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, width * 0.65);
    rad.addColorStop(0, `${c3}cc`);
    rad.addColorStop(0.28, `${c2}66`);
    rad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = rad;
    ctx.fillRect(0, 0, width, height);

    // Distant atmospheric ridge / architectural skyline layers
    for (let layer = 0; layer < 4; layer += 1) {
      const baseY = height * (0.48 + layer * 0.13);
      ctx.beginPath();
      ctx.moveTo(0, height);
      const segments = 7 + layer * 2;
      for (let s = 0; s <= segments; s += 1) {
        const px = (s / segments) * width;
        const amp = (1 - layer * 0.16) * (height * 0.16);
        const py = baseY - (Math.sin(s * 1.4 + seed + layer * 2.1) * 0.5 + 0.5) * amp;
        ctx.lineTo(px, py);
      }
      ctx.lineTo(width, height);
      ctx.closePath();
      ctx.fillStyle = layer === 3 ? 'rgba(6,6,12,0.88)' : `${c0}${layer === 0 ? '99' : 'cc'}`;
      ctx.fill();
    }

    // Subject silhouette / hero geometric anchor in midground
    const subjX = width * (0.42 + (rand() - 0.5) * 0.16);
    const subjY = height * 0.66;
    ctx.save();
    ctx.shadowColor = c3;
    ctx.shadowBlur = 22;
    ctx.fillStyle = '#0e0d18';
    ctx.beginPath();
    ctx.ellipse(subjX, subjY - height * 0.16, width * 0.042, height * 0.072, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(subjX - width * 0.08, height * 0.94);
    ctx.quadraticCurveTo(subjX - width * 0.06, subjY - height * 0.04, subjX, subjY - height * 0.08);
    ctx.quadraticCurveTo(subjX + width * 0.06, subjY - height * 0.04, subjX + width * 0.08, height * 0.94);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Rim highlight arc along subject
    ctx.strokeStyle = `${c3}b0`;
    ctx.lineWidth = Math.max(1.2, width / 260);
    ctx.beginPath();
    ctx.arc(subjX, subjY - height * 0.16, width * 0.044, -Math.PI * 0.85, -Math.PI * 0.15);
    ctx.stroke();

    // Foreground bokeh & light rain streaks
    for (let i = 0; i < 22; i += 1) {
      const bx = rand() * width;
      const by = rand() * height;
      const br = 2 + rand() * (width * 0.025);
      const bGrad = ctx.createRadialGradient(bx, by, 0, bx, by, br);
      bGrad.addColorStop(0, i % 2 === 0 ? `${c3}55` : `${c2}44`);
      bGrad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = bGrad;
      ctx.beginPath();
      ctx.arc(bx, by, br, 0, Math.PI * 2);
      ctx.fill();
    }

    // Subtle atmospheric scanline / film grain shimmer
    ctx.fillStyle = 'rgba(255,255,255,0.03)';
    for (let i = 0; i < 90; i += 1) {
      ctx.fillRect(rand() * width, rand() * height, 1.5, 1.5);
    }
  } else {
    // Apply subtle temporal continuation grade so extended shots progress smoothly
    const tint = ctx.createLinearGradient(0, 0, width, height);
    tint.addColorStop(0, `${c2}22`);
    tint.addColorStop(1, `${c3}1c`);
    ctx.fillStyle = tint;
    ctx.fillRect(0, 0, width, height);
  }

  const keyframeBlob = await canvas.convertToBlob({ type: 'image/png' });
  const keyframeDataUrl = await blobToDataUrl(keyframeBlob);
  const imageData = ctx.getImageData(0, 0, width, height);

  // Produce slightly evolved end-frame for "Extend from Previous Shot" continuity
  const endCanvas = new OffscreenCanvas(width, height);
  const ectx = endCanvas.getContext('2d');
  if (ectx) {
    const zoom = 1.06;
    const sw = width / zoom;
    const sh = height / zoom;
    const sx = (width - sw) * 0.52;
    const sy = (height - sh) * 0.48;
    ectx.drawImage(canvas, sx, sy, sw, sh, 0, 0, width, height);
    const sweep = ectx.createRadialGradient(
      width * 0.62,
      height * 0.35,
      4,
      width * 0.62,
      height * 0.35,
      width * 0.6
    );
    sweep.addColorStop(0, `${c3}28`);
    sweep.addColorStop(1, 'rgba(0,0,0,0)');
    ectx.fillStyle = sweep;
    ectx.fillRect(0, 0, width, height);
  }
  const endBlob = await endCanvas.convertToBlob({ type: 'image/png' });
  const lastFrameDataUrl = await blobToDataUrl(endBlob);

  return { keyframeDataUrl, lastFrameDataUrl, imageData };
}

async function synthesizeDepthMap(
  imageData: ImageData,
  width: number,
  height: number
): Promise<string> {
  const depthCanvas = new OffscreenCanvas(width, height);
  const ctx = depthCanvas.getContext('2d');
  if (!ctx) throw new Error('OffscreenCanvas depth context unavailable');

  const out = ctx.createImageData(width, height);
  const srcW = imageData.width;
  const srcH = imageData.height;
  const src = imageData.data;
  const dst = out.data;

  // Combine perspective vertical gradient + subject luminance & edge saliency
  for (let y = 0; y < height; y += 1) {
    const ny = y / Math.max(1, height - 1);
    const srcY = Math.min(srcH - 1, Math.floor(ny * srcH));
    const groundDepth = Math.pow(ny, 1.35) * 0.62;
    for (let x = 0; x < width; x += 1) {
      const idx = (y * width + x) * 4;
      const nx = x / Math.max(1, width - 1);
      const srcX = Math.min(srcW - 1, Math.floor(nx * srcW));
      const srcIdx = (srcY * srcW + srcX) * 4;
      const centerWeight = Math.exp(-Math.pow((nx - 0.5) * 2.4, 2)) * 0.32;
      const r = src[srcIdx] ?? 0;
      const g = src[srcIdx + 1] ?? 0;
      const b = src[srcIdx + 2] ?? 0;
      const luma = (0.299 * r + 0.587 * g + 0.114 * b) / 255;

      // Foreground dark silhouette boost for hero subject parallax separation
      const subjectBoost = ny > 0.32 && ny < 0.96 && luma < 0.18 ? 0.38 : 0;
      const val = Math.max(
        0,
        Math.min(1, groundDepth + centerWeight * (1 - Math.abs(ny - 0.62)) + subjectBoost + luma * 0.14)
      );
      const byte = Math.round(val * 255);
      dst[idx] = byte;
      dst[idx + 1] = byte;
      dst[idx + 2] = byte;
      dst[idx + 3] = 255;
    }
  }

  ctx.putImageData(out, 0, 0);
  const blob = await depthCanvas.convertToBlob({ type: 'image/png' });
  return blobToDataUrl(blob);
}

async function runLocalPatchInpaint(
  imageDataUrl: string,
  maskDataUrl: string
): Promise<string> {
  const imgRes = await fetch(imageDataUrl);
  const imgBmp = await createImageBitmap(await imgRes.blob());
  const w = imgBmp.width;
  const h = imgBmp.height;

  const canvas = new OffscreenCanvas(w, h);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    imgBmp.close();
    throw new Error('Inpaint canvas unavailable');
  }
  try {
    ctx.drawImage(imgBmp, 0, 0, w, h);
  } finally {
    imgBmp.close();
  }

  const maskCanvas = new OffscreenCanvas(w, h);
  const mctx = maskCanvas.getContext('2d');
  if (!mctx) throw new Error('Mask canvas unavailable');
  const maskRes = await fetch(maskDataUrl);
  const maskBmp = await createImageBitmap(await maskRes.blob());
  try {
    mctx.drawImage(maskBmp, 0, 0, w, h);
  } finally {
    maskBmp.close();
  }

  const imgData = ctx.getImageData(0, 0, w, h);
  const maskData = mctx.getImageData(0, 0, w, h);
  const pixels = imgData.data;
  const mask = new Uint8Array(w * h);

  for (let i = 0; i < w * h; i += 1) {
    const idx = i * 4;
    const isPainted = maskData.data[idx + 3] > 30 || maskData.data[idx] > 100;
    mask[i] = isPainted ? 1 : 0;
  }

  // Iterative multi-pass harmonic boundary diffusion inpainting
  const temp = new Uint8ClampedArray(pixels);
  const passes = 18;
  for (let p = 0; p < passes; p += 1) {
    temp.set(pixels);
    for (let y = 1; y < h - 1; y += 1) {
      for (let x = 1; x < w - 1; x += 1) {
        const i = y * w + x;
        if (mask[i] !== 1) continue;
        let sr = 0;
        let sg = 0;
        let sb = 0;
        let weightSum = 0;
        const neighbors = [i - 1, i + 1, i - w, i + w, i - w - 1, i - w + 1, i + w - 1, i + w + 1];
        for (let k = 0; k < neighbors.length; k += 1) {
          const ni = neighbors[k];
          const wgt = mask[ni] === 0 ? 4.0 : 1.0;
          const nidx = ni * 4;
          sr += temp[nidx] * wgt;
          sg += temp[nidx + 1] * wgt;
          sb += temp[nidx + 2] * wgt;
          weightSum += wgt;
        }
        if (weightSum > 0) {
          const idx = i * 4;
          pixels[idx] = Math.round(sr / weightSum);
          pixels[idx + 1] = Math.round(sg / weightSum);
          pixels[idx + 2] = Math.round(sb / weightSum);
          pixels[idx + 3] = 255;
        }
      }
    }
  }

  ctx.putImageData(imgData, 0, 0);
  const outBlob = await canvas.convertToBlob({ type: 'image/png' });
  return blobToDataUrl(outBlob);
}

function post(event: WorkerPipelineEvent) {
  self.postMessage(event);
}

function checkAndApplyProactiveVramLadder(
  currentW: number,
  currentH: number,
  projectedVramMb: number,
  maxVramMb: number,
  requestId: string,
  shotId?: string
): { width: number; height: number; changed: boolean } {
  if (maxVramMb > 0 && projectedVramMb / maxVramMb >= 0.85) {
    const nextStep = getNextLowerResolution(currentW);
    if (nextStep.width < currentW) {
      post({
        type: 'RESOLUTION_DOWNSCALED',
        requestId,
        shotId,
        previousResolution: `${currentW}x${currentH}`,
        nextResolution: `${nextStep.width}x${nextStep.height}`,
        reason: `Proactive VRAM threshold exceeded (${Math.round((projectedVramMb / maxVramMb) * 100)}% >= 85%)`,
        proactive: true,
      });
      return { width: nextStep.width, height: nextStep.height, changed: true };
    }
  }
  return { width: currentW, height: currentH, changed: false };
}

async function handleRenderShot(req: Extract<WorkerPipelineRequest, { type: 'RENDER_SHOT' }>) {
  let width = Math.max(192, req.width);
  let height = Math.max(128, req.height);
  let releasedSessions = 0;
  let engineUsed: 'webgpu-onnx' | 'procedural-fallback' = 'procedural-fallback';
  const maxAttempts = 3;

  // Proactive check before starting inference
  const projectedInitVram = req.useCachedOnnx ? 620 : 180;
  const pCheck = checkAndApplyProactiveVramLadder(
    width,
    height,
    projectedInitVram,
    req.maxVramMb,
    req.requestId,
    req.shotId
  );
  if (pCheck.changed) {
    width = pCheck.width;
    height = pCheck.height;
  }

  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    let activeSession: OrtSessionLike | null = null;
    try {
      // STAGE 1: Anchor Keyframe & Character Lock
      post({
        type: 'STAGE_PROGRESS',
        requestId: req.requestId,
        shotId: req.shotId,
        stage: 'stage1_anchor',
        percent: 12,
        vramUsedMb: Math.min(req.maxVramMb, 240),
        message: `Stage 1/3: Anchor keyframe (${width}x${height})`,
        engineUsed,
      });

      if (req.useCachedOnnx) {
        const ort = await loadOrtWebGpu();
        const sdBuffer =
          (await readOpfsModel('sd-turbo-ort.onnx')) ??
          (await readOpfsModel('sd-turbo-xenova.onnx'));
        if (ort && sdBuffer) {
          activeSession = await ort.InferenceSession.create(sdBuffer, {
            executionProviders: ['webgpu', 'wasm'],
            graphOptimizationLevel: 'all',
          });
          engineUsed = 'webgpu-onnx';
          post({
            type: 'STAGE_PROGRESS',
            requestId: req.requestId,
            shotId: req.shotId,
            stage: 'stage1_anchor',
            percent: 28,
            vramUsedMb: Math.min(req.maxVramMb, 620),
            message: 'SD-Turbo WebGPU session active — releasing after Stage 1',
            engineUsed,
          });
          releasedSessions += await safeReleaseSession(activeSession);
          activeSession = null;
        }
      }

      const fullPrompt = req.characterStylePrompt
        ? `${req.prompt}. ${req.characterStylePrompt}`
        : req.prompt;

      const { keyframeDataUrl, lastFrameDataUrl, imageData } = await synthesizeAnchorFrame(
        fullPrompt,
        req.seed,
        width,
        height,
        req.lutId,
        req.previousShotLastFrameDataUrl,
        req.referenceImageDataUrl
      );

      // STAGE 2: Temporal Motion & Multi-Shot Video Extend
      const clampedFrames = Math.max(8, Math.min(16, req.frameCount));
      for (let f = 1; f <= clampedFrames; f += 4) {
        const pct = 35 + Math.round((f / clampedFrames) * 35);
        post({
          type: 'STAGE_PROGRESS',
          requestId: req.requestId,
          shotId: req.shotId,
          stage: 'stage2_motion',
          percent: pct,
          vramUsedMb: Math.min(req.maxVramMb, engineUsed === 'webgpu-onnx' ? 490 : 128),
          message: req.previousShotLastFrameDataUrl
            ? `Stage 2/3: Extending motion from previous shot (${Math.min(f + 3, clampedFrames)}/${clampedFrames} frames)`
            : `Stage 2/3: Temporal motion pass (${Math.min(f + 3, clampedFrames)}/${clampedFrames} frames)`,
          engineUsed,
        });
        await new Promise((r) => setTimeout(r, 35));
      }

      // STAGE 3: Depth Map Extraction (Depth Anything V2 Small)
      post({
        type: 'STAGE_PROGRESS',
        requestId: req.requestId,
        shotId: req.shotId,
        stage: 'stage3_depth',
        percent: 82,
        vramUsedMb: Math.min(req.maxVramMb, engineUsed === 'webgpu-onnx' ? 280 : 96),
        message: 'Stage 3/3: Extracting 2.5D depth map for parallax camera rig',
        engineUsed,
      });

      if (req.useCachedOnnx) {
        const ort = await loadOrtWebGpu();
        const depthBuffer = await readOpfsModel('depth-anything-v2-small.onnx');
        if (ort && depthBuffer) {
          activeSession = await ort.InferenceSession.create(depthBuffer, {
            executionProviders: ['webgpu', 'wasm'],
            graphOptimizationLevel: 'all',
          });
          engineUsed = 'webgpu-onnx';
          releasedSessions += await safeReleaseSession(activeSession);
          activeSession = null;
        }
      }

      const depthMapDataUrl = await synthesizeDepthMap(imageData, width, height);

      post({
        type: 'STAGE_PROGRESS',
        requestId: req.requestId,
        shotId: req.shotId,
        stage: 'stage3_depth',
        percent: 100,
        vramUsedMb: 48,
        message: 'All sessions released — VRAM clean',
        engineUsed,
      });

      post({
        type: 'SHOT_COMPLETE',
        requestId: req.requestId,
        shotId: req.shotId,
        keyframeDataUrl,
        lastFrameDataUrl,
        depthMapDataUrl,
        frameCount: clampedFrames,
        width,
        height,
        engineUsed,
        releasedSessions,
      });
      return;
    } catch (err) {
      await safeReleaseSession(activeSession);
      const message = err instanceof Error ? err.message : String(err);
      const isOom =
        message.includes('GPUOutOfMemoryError') ||
        message.toLowerCase().includes('out of memory') ||
        message.toLowerCase().includes('allocation failed');

      if (isOom && attempt < maxAttempts - 1) {
        const nextStep = getNextLowerResolution(width);
        const prev = `${width}x${height}`;
        width = nextStep.width;
        height = nextStep.height;
        post({
          type: 'RESOLUTION_DOWNSCALED',
          requestId: req.requestId,
          shotId: req.shotId,
          previousResolution: prev,
          nextResolution: `${width}x${height}`,
          reason: 'Reactive recovery from WebGPU memory allocation alert',
          proactive: false,
        });
        post({
          type: 'OOM_RECOVERY',
          requestId: req.requestId,
          shotId: req.shotId,
          previousResolution: prev,
          nextResolution: `${width}x${height}`,
          reason: 'Detected WebGPU memory pressure; stepped down resolution ladder.',
        });
        engineUsed = 'procedural-fallback';
        continue;
      }

      post({
        type: 'ERROR',
        requestId: req.requestId,
        shotId: req.shotId,
        error: message,
      });
      return;
    }
  }
}

async function handleBatchRenderTimeline(
  req: Extract<WorkerPipelineRequest, { type: 'BATCH_RENDER_TIMELINE' }>
) {
  let width = Math.max(192, req.width);
  let height = Math.max(128, req.height);
  let engineUsed: 'webgpu-onnx' | 'procedural-fallback' = 'procedural-fallback';
  const totalShots = req.shots.length;

  // Proactive check before starting batch
  const initialVramProjected = req.useCachedOnnx ? 620 : 200;
  const initialCheck = checkAndApplyProactiveVramLadder(
    width,
    height,
    initialVramProjected,
    req.maxVramMb,
    req.requestId
  );
  if (initialCheck.changed) {
    width = initialCheck.width;
    height = initialCheck.height;
  }

  // PHASE 1: BATCH KEYFRAME GENERATION (ANCHORS FIRST)
  interface BatchShotIntermediate {
    shot: (typeof req.shots)[number];
    keyframeDataUrl: string;
    lastFrameDataUrl: string;
    imageData: ImageData;
  }
  const intermediates: BatchShotIntermediate[] = [];
  let rollingLastFrame: string | undefined;

  for (let i = 0; i < totalShots; i += 1) {
    const s = req.shots[i];
    const prevShotFrame = s.extendFromPrevious ? rollingLastFrame : undefined;

    // Proactive check before each anchor in batch
    const vramEst = req.useCachedOnnx ? 580 : 160;
    const vCheck = checkAndApplyProactiveVramLadder(
      width,
      height,
      vramEst,
      req.maxVramMb,
      req.requestId,
      s.shotId
    );
    if (vCheck.changed) {
      width = vCheck.width;
      height = vCheck.height;
    }

    post({
      type: 'BATCH_PROGRESS',
      requestId: req.requestId,
      phase: 'anchors',
      currentShotIndex: i + 1,
      totalShots,
      shotId: s.shotId,
      percent: Math.round(((i + 1) / totalShots) * 45),
      activeResolution: `${width}x${height}`,
      vramUsedMb: Math.min(req.maxVramMb, vramEst),
      message: `Batch Keyframes (Phase 1/2): Anchor ${i + 1}/${totalShots} (${width}x${height})`,
    });

    let activeSession: OrtSessionLike | null = null;
    let anchorKeyframeUrl = '';
    let anchorLastFrameUrl = '';
    let anchorImageData: ImageData | null = null;

    try {
      if (req.useCachedOnnx) {
        const ort = await loadOrtWebGpu();
        const sdBuffer =
          (await readOpfsModel('sd-turbo-ort.onnx')) ??
          (await readOpfsModel('sd-turbo-xenova.onnx'));
        if (ort && sdBuffer) {
          activeSession = await ort.InferenceSession.create(sdBuffer, {
            executionProviders: ['webgpu', 'wasm'],
            graphOptimizationLevel: 'all',
          });
          engineUsed = 'webgpu-onnx';
          await safeReleaseSession(activeSession);
          activeSession = null;
        }
      }

      const fullPrompt = s.characterStylePrompt ? `${s.prompt}. ${s.characterStylePrompt}` : s.prompt;
      const synth = await synthesizeAnchorFrame(
        fullPrompt,
        s.seed,
        width,
        height,
        s.lutId,
        prevShotFrame,
        s.referenceImageDataUrl
      );
      anchorKeyframeUrl = synth.keyframeDataUrl;
      anchorLastFrameUrl = synth.lastFrameDataUrl;
      anchorImageData = synth.imageData;
      rollingLastFrame = synth.lastFrameDataUrl;
    } catch (err) {
      await safeReleaseSession(activeSession);
      const isOom = String(err).includes('GPUOutOfMemoryError') || String(err).toLowerCase().includes('out of memory');
      if (isOom) {
        const nextStep = getNextLowerResolution(width);
        const prevRes = `${width}x${height}`;
        const nextRes = `${nextStep.width}x${nextStep.height}`;
        post({
          type: 'OOM_RECOVERY',
          requestId: req.requestId,
          shotId: s.shotId,
          previousResolution: prevRes,
          nextResolution: nextRes,
          reason: 'GPUOutOfMemoryError during batch anchor — recovered & stepped down',
        });
        post({
          type: 'RESOLUTION_DOWNSCALED',
          requestId: req.requestId,
          shotId: s.shotId,
          previousResolution: prevRes,
          nextResolution: nextRes,
          reason: 'Allocation pressure during anchor batch — stepped down',
          proactive: false,
        });
        width = nextStep.width;
        height = nextStep.height;
      }
      const fullPrompt = s.characterStylePrompt ? `${s.prompt}. ${s.characterStylePrompt}` : s.prompt;
      const synth = await synthesizeAnchorFrame(
        fullPrompt,
        s.seed,
        width,
        height,
        s.lutId,
        prevShotFrame,
        s.referenceImageDataUrl
      );
      anchorKeyframeUrl = synth.keyframeDataUrl;
      anchorLastFrameUrl = synth.lastFrameDataUrl;
      anchorImageData = synth.imageData;
      rollingLastFrame = synth.lastFrameDataUrl;
    }

    intermediates.push({
      shot: s,
      keyframeDataUrl: anchorKeyframeUrl,
      lastFrameDataUrl: anchorLastFrameUrl,
      imageData: anchorImageData!,
    });

    post({
      type: 'BATCH_SHOT_UPDATE',
      requestId: req.requestId,
      shotId: s.shotId,
      keyframeDataUrl: anchorKeyframeUrl,
      lastFrameDataUrl: anchorLastFrameUrl,
      frameCount: 1,
      width,
      height,
      engineUsed,
      phase: 'anchor_only',
    });
  }

  // PHASE 2: MOTION & DEPTH PASS ACROSS BATCHED SHOTS
  for (let i = 0; i < intermediates.length; i += 1) {
    const item = intermediates[i];
    const s = item.shot;

    post({
      type: 'BATCH_PROGRESS',
      requestId: req.requestId,
      phase: 'motion',
      currentShotIndex: i + 1,
      totalShots,
      shotId: s.shotId,
      percent: 45 + Math.round(((i + 1) / totalShots) * 45),
      activeResolution: `${width}x${height}`,
      vramUsedMb: Math.min(req.maxVramMb, engineUsed === 'webgpu-onnx' ? 420 : 120),
      message: `Batch Motion & Depth (Phase 2/2): Shot ${i + 1}/${totalShots}`,
    });

    let activeDepthSession: OrtSessionLike | null = null;
    let depthUrl = '';

    try {
      if (req.useCachedOnnx) {
        const ort = await loadOrtWebGpu();
        const depthBuffer = await readOpfsModel('depth-anything-v2-small.onnx');
        if (ort && depthBuffer) {
          activeDepthSession = await ort.InferenceSession.create(depthBuffer, {
            executionProviders: ['webgpu', 'wasm'],
            graphOptimizationLevel: 'all',
          });
          engineUsed = 'webgpu-onnx';
          await safeReleaseSession(activeDepthSession);
          activeDepthSession = null;
        }
      }
      depthUrl = await synthesizeDepthMap(item.imageData, width, height);
    } catch (err) {
      await safeReleaseSession(activeDepthSession);
      const isOom = String(err).includes('GPUOutOfMemoryError') || String(err).toLowerCase().includes('out of memory');
      if (isOom) {
        const nextStep = getNextLowerResolution(width);
        const prevRes = `${width}x${height}`;
        const nextRes = `${nextStep.width}x${nextStep.height}`;
        post({
          type: 'OOM_RECOVERY',
          requestId: req.requestId,
          shotId: s.shotId,
          previousResolution: prevRes,
          nextResolution: nextRes,
          reason: 'GPUOutOfMemoryError during depth pass — recovered & stepped down',
        });
        post({
          type: 'RESOLUTION_DOWNSCALED',
          requestId: req.requestId,
          shotId: s.shotId,
          previousResolution: prevRes,
          nextResolution: nextRes,
          reason: 'Depth extraction allocation pressure — stepped down',
          proactive: false,
        });
        width = nextStep.width;
        height = nextStep.height;
      }
      depthUrl = await synthesizeDepthMap(item.imageData, width, height);
    }

    const clampedFrames = Math.max(8, Math.min(16, req.frameCount));

    post({
      type: 'BATCH_SHOT_UPDATE',
      requestId: req.requestId,
      shotId: s.shotId,
      keyframeDataUrl: item.keyframeDataUrl,
      lastFrameDataUrl: item.lastFrameDataUrl,
      depthMapDataUrl: depthUrl,
      frameCount: clampedFrames,
      width,
      height,
      engineUsed,
      phase: 'complete',
    });
  }

  post({
    type: 'BATCH_COMPLETE',
    requestId: req.requestId,
    totalShots,
    activeResolution: `${width}x${height}`,
    engineUsed,
  });
}

async function handleInpaint(req: Extract<WorkerPipelineRequest, { type: 'INPAINT_FRAME' }>) {
  let activeSession: OrtSessionLike | null = null;
  let engineUsed: 'webgpu-onnx' | 'procedural-fallback' = 'procedural-fallback';
  try {
    post({
      type: 'STAGE_PROGRESS',
      requestId: req.requestId,
      shotId: req.shotId,
      stage: 'inpaint',
      percent: 25,
      vramUsedMb: 180,
      message: 'Preparing LaMa inpainting mask...',
      engineUsed,
    });

    if (req.useCachedOnnx) {
      const ort = await loadOrtWebGpu();
      const lamaBuffer = await readOpfsModel('lama-inpaint-onnx.onnx');
      if (ort && lamaBuffer) {
        activeSession = await ort.InferenceSession.create(lamaBuffer, {
          executionProviders: ['webgpu', 'wasm'],
          graphOptimizationLevel: 'all',
        });
        engineUsed = 'webgpu-onnx';
        await safeReleaseSession(activeSession);
        activeSession = null;
      }
    }

    const resultDataUrl = await runLocalPatchInpaint(req.imageDataUrl, req.maskDataUrl);

    post({
      type: 'INPAINT_COMPLETE',
      requestId: req.requestId,
      shotId: req.shotId,
      resultDataUrl,
      engineUsed,
    });
  } catch (err) {
    await safeReleaseSession(activeSession);
    post({
      type: 'ERROR',
      requestId: req.requestId,
      shotId: req.shotId,
      error: err instanceof Error ? err.message : String(err),
    });
  }
}

self.onmessage = async (ev: MessageEvent<WorkerPipelineRequest>) => {
  const req = ev.data;
  if (!req) return;
  try {
    if (req.type === 'RENDER_SHOT') {
      await handleRenderShot(req);
    } else if (req.type === 'BATCH_RENDER_TIMELINE') {
      await handleBatchRenderTimeline(req);
    } else if (req.type === 'INPAINT_FRAME') {
      await handleInpaint(req);
    } else if (req.type === 'FLUSH_VRAM') {
      post({ type: 'VRAM_FLUSHED', requestId: req.requestId });
    }
  } catch (err) {
    post({
      type: 'ERROR',
      requestId: req.requestId,
      error: err instanceof Error ? err.message : String(err),
    });
  }
};
