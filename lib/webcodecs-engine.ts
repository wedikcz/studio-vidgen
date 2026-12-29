'use client';

import { ArrayBufferTarget, Muxer } from 'mp4-muxer';

export type CameraTrajectoryId =
  | 'static'
  | 'dolly-in'
  | 'dolly-out'
  | 'orbit-left'
  | 'orbit-right'
  | 'fpv-drone'
  | 'crane-up'
  | 'handheld'
  | 'whip-pan';

export type CinemaLutId =
  | 'natural'
  | 'imax-teal-orange'
  | 'arri-log-c'
  | 'kodak-2383'
  | 'cyberpunk-neon';

export interface CameraTrajectorySpec {
  id: CameraTrajectoryId;
  label: string;
  shortLabel: string;
}

export interface CinemaLutSpec {
  id: CinemaLutId;
  label: string;
  code: number;
  swatch: [string, string, string];
}

export const CAMERA_TRAJECTORIES: CameraTrajectorySpec[] = [
  { id: 'static', label: 'Static Tripod', shortLabel: 'Static' },
  { id: 'dolly-in', label: 'Dolly In (Push)', shortLabel: 'Dolly In' },
  { id: 'dolly-out', label: 'Dolly Out (Pull)', shortLabel: 'Dolly Out' },
  { id: 'orbit-left', label: '3D Orbit Left', shortLabel: 'Orbit L' },
  { id: 'orbit-right', label: '3D Orbit Right', shortLabel: 'Orbit R' },
  { id: 'fpv-drone', label: 'FPV Drone Dive', shortLabel: 'FPV Dive' },
  { id: 'crane-up', label: 'Crane Up Reveal', shortLabel: 'Crane Up' },
  { id: 'handheld', label: 'Handheld Shake', shortLabel: 'Handheld' },
  { id: 'whip-pan', label: 'Whip Pan', shortLabel: 'Whip Pan' },
];

export const CINEMA_LUTS: CinemaLutSpec[] = [
  { id: 'natural', label: 'Rec.709 Natural', code: 0, swatch: ['#1e2230', '#6d738a', '#e6e8f0'] },
  { id: 'imax-teal-orange', label: 'IMAX Teal & Orange', code: 1, swatch: ['#093645', '#1d8a99', '#f28b46'] },
  { id: 'arri-log-c', label: 'ARRI Log-C Soft', code: 2, swatch: ['#1c2426', '#60706c', '#dfd5c3'] },
  { id: 'kodak-2383', label: 'Kodak 2383 Print', code: 3, swatch: ['#103042', '#8f5f47', '#eba85c'] },
  { id: 'cyberpunk-neon', label: 'Cyberpunk Neon', code: 4, swatch: ['#1e0c36', '#7b5cff', '#e23be2'] },
];

export interface CinemaRenderParams {
  progress: number; // 0..1
  cameraCurve: CameraTrajectoryId;
  focalLengthMm: 24 | 35 | 50 | 85;
  filmGrain: number; // 0..1
  lutId: CinemaLutId;
  upscaleSharpen: boolean;
  showDepthOnly?: boolean;
  lipSyncAmount?: number; // 0..1
  pointerOffset?: { x: number; y: number };
}

function cubicBezierEase(t: number): number {
  const x = Math.max(0, Math.min(1, t));
  return x < 0.5
    ? 4 * x * x * x
    : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

export function computeCameraState(
  curve: CameraTrajectoryId,
  rawProgress: number,
  pointerOffset?: { x: number; y: number }
): { shiftX: number; shiftY: number; zoom: number; tilt: number } {
  const t = cubicBezierEase(rawProgress);
  const px = (pointerOffset?.x ?? 0) * 0.03;
  const py = (pointerOffset?.y ?? 0) * 0.025;

  switch (curve) {
    case 'dolly-in':
      return { shiftX: px, shiftY: py, zoom: 1.02 + t * 0.16, tilt: 0 };
    case 'dolly-out':
      return { shiftX: px, shiftY: py, zoom: 1.18 - t * 0.16, tilt: 0 };
    case 'orbit-left':
      return { shiftX: (t - 0.5) * -0.075 + px, shiftY: Math.sin(t * Math.PI) * 0.01 + py, zoom: 1.08, tilt: -0.018 * (t - 0.5) };
    case 'orbit-right':
      return { shiftX: (t - 0.5) * 0.075 + px, shiftY: Math.sin(t * Math.PI) * 0.01 + py, zoom: 1.08, tilt: 0.018 * (t - 0.5) };
    case 'fpv-drone':
      return {
        shiftX: Math.sin(t * Math.PI * 1.4) * 0.045 + px,
        shiftY: (0.5 - t) * 0.055 + py,
        zoom: 1.03 + t * 0.24,
        tilt: Math.sin(t * Math.PI * 2) * 0.038,
      };
    case 'crane-up':
      return { shiftX: px, shiftY: (t - 0.5) * -0.07 + py, zoom: 1.07 + t * 0.04, tilt: 0 };
    case 'handheld':
      return {
        shiftX: Math.sin(rawProgress * 22.0) * 0.014 + Math.cos(rawProgress * 9.5) * 0.008 + px,
        shiftY: Math.cos(rawProgress * 17.5) * 0.012 + Math.sin(rawProgress * 7.2) * 0.006 + py,
        zoom: 1.06,
        tilt: Math.sin(rawProgress * 13.0) * 0.01,
      };
    case 'whip-pan': {
      const whip = Math.pow(t, 2.2);
      return { shiftX: (whip - 0.5) * 0.14 + px, shiftY: py, zoom: 1.12, tilt: Math.sin(t * Math.PI) * 0.025 };
    }
    case 'static':
    default:
      return { shiftX: px, shiftY: py, zoom: 1.01, tilt: 0 };
  }
}

const VERT_SRC = `#version 300 es
in vec2 aPos;
out vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  vUv.y = 1.0 - vUv.y;
  gl_Position = vec4(aPos, 0.0, 1.0);
}`;

const FRAG_SRC = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uImage;
uniform sampler2D uDepth;
uniform vec2 uShift;
uniform float uZoom;
uniform float uTilt;
uniform float uFocalBokeh;
uniform float uGrain;
uniform float uTime;
uniform int uLutCode;
uniform int uUpscaleSharpen;
uniform int uShowDepth;
uniform float uLipSync;
uniform vec2 uTexelSize;
out vec4 fragColor;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
}

vec3 applyLut(vec3 c, int code) {
  if (code == 1) {
    // IMAX Teal & Orange
    float l = dot(c, vec3(0.299, 0.587, 0.114));
    vec3 shadow = vec3(c.r * 0.84, c.g * 1.04, c.b * 1.14);
    vec3 high = vec3(c.r * 1.18, c.g * 1.02, c.b * 0.82);
    vec3 graded = mix(shadow, high, smoothstep(0.18, 0.78, l));
    return clamp((graded - 0.5) * 1.16 + 0.5, 0.0, 1.0);
  }
  if (code == 2) {
    // ARRI Log-C cinematic soft contrast
    vec3 lifted = c * 0.88 + 0.06;
    float l = dot(lifted, vec3(0.299, 0.587, 0.114));
    return clamp(mix(vec3(l), lifted, 0.86), 0.0, 1.0);
  }
  if (code == 3) {
    // Kodak 2383 Print
    vec3 warm = vec3(c.r * 1.08, c.g * 1.01, c.b * 0.92);
    return clamp(pow(max(warm, 0.0001), vec3(0.95)) * 1.04 - 0.03, 0.0, 1.0);
  }
  if (code == 4) {
    // Cyberpunk Neon
    vec3 cyber = vec3(c.r * 1.12 + c.b * 0.10, c.g * 0.90, c.b * 1.24 + c.r * 0.06);
    return clamp((cyber - 0.5) * 1.2 + 0.5, 0.0, 1.0);
  }
  return c;
}

void main() {
  vec2 centered = vUv - 0.5;
  float cs = cos(uTilt);
  float sn = sin(uTilt);
  vec2 rotated = vec2(centered.x * cs - centered.y * sn, centered.x * sn + centered.y * cs);
  vec2 baseUv = rotated / uZoom + 0.5;

  float depthSample = texture(uDepth, clamp(baseUv, 0.001, 0.999)).r;
  if (uShowDepth == 1) {
    vec3 turbo = mix(vec3(0.08, 0.04, 0.24), vec3(0.89, 0.23, 0.89), depthSample);
    turbo = mix(turbo, vec3(0.98, 0.95, 0.86), smoothstep(0.65, 1.0, depthSample));
    fragColor = vec4(turbo, 1.0);
    return;
  }

  // 2.5D depth parallax displacement
  float parallaxWeight = (depthSample - 0.45) * 1.15;
  vec2 uv = baseUv + uShift * parallaxWeight;

  // Subtle audio-driven lip-sync jaw displacement on midground character area
  if (uLipSync > 0.01) {
    float faceMask = exp(-dot((vUv - vec2(0.5, 0.58)) * vec2(5.2, 6.5), (vUv - vec2(0.5, 0.58)) * vec2(5.2, 6.5)));
    uv.y += faceMask * uLipSync * 0.012;
  }

  uv = clamp(uv, 0.002, 0.998);
  vec3 color = texture(uImage, uv).rgb;

  // 85mm vs 24mm depth-aware bokeh blur
  float coc = abs(depthSample - 0.62) * uFocalBokeh;
  if (coc > 0.001) {
    vec2 bOff = uTexelSize * (coc * 6.0);
    vec3 blur =
      texture(uImage, clamp(uv + vec2(bOff.x, 0.0), 0.001, 0.999)).rgb +
      texture(uImage, clamp(uv - vec2(bOff.x, 0.0), 0.001, 0.999)).rgb +
      texture(uImage, clamp(uv + vec2(0.0, bOff.y), 0.001, 0.999)).rgb +
      texture(uImage, clamp(uv - vec2(0.0, bOff.y), 0.001, 0.999)).rgb;
    color = mix(color, blur * 0.25, clamp(coc * 1.4, 0.0, 0.72));
  }

  // Unsharp / Lanczos-style sharpening for 1080p upscale pass
  if (uUpscaleSharpen == 1) {
    vec3 n = texture(uImage, clamp(uv + vec2(0.0, -uTexelSize.y), 0.001, 0.999)).rgb;
    vec3 s = texture(uImage, clamp(uv + vec2(0.0, uTexelSize.y), 0.001, 0.999)).rgb;
    vec3 e = texture(uImage, clamp(uv + vec2(uTexelSize.x, 0.0), 0.001, 0.999)).rgb;
    vec3 w = texture(uImage, clamp(uv + vec2(-uTexelSize.x, 0.0), 0.001, 0.999)).rgb;
    vec3 detail = color * 5.0 - (n + s + e + w);
    color = clamp(mix(color, detail, 0.28), 0.0, 1.0);
  }

  color = applyLut(color, uLutCode);

  // Film grain & gentle cinema vignette
  float g = (hash(vUv * 512.0 + uTime * 31.7) - 0.5) * uGrain * 0.14;
  color = clamp(color + g, 0.0, 1.0);
  float dist = length(centered * vec2(1.15, 1.0));
  float vig = smoothstep(0.95, 0.35, dist);
  color *= mix(0.68, 1.0, vig);

  fragColor = vec4(color, 1.0);
}`;

function compileShader(gl: WebGL2RenderingContext, type: number, src: string): WebGLShader {
  const sh = gl.createShader(type);
  if (!sh) throw new Error('Failed to create WebGL2 shader');
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    const info = gl.getShaderInfoLog(sh) || 'Shader compile error';
    gl.deleteShader(sh);
    throw new Error(info);
  }
  return sh;
}

export class ParallaxCinemaRenderer {
  private canvas: HTMLCanvasElement;
  private gl: WebGL2RenderingContext | null = null;
  private program: WebGLProgram | null = null;
  private vao: WebGLVertexArrayObject | null = null;
  private positionBuffer: WebGLBuffer | null = null;
  private defaultImageTex: WebGLTexture | null = null;
  private defaultDepthTex: WebGLTexture | null = null;
  private imageTex: WebGLTexture | null = null;
  private depthTex: WebGLTexture | null = null;
  private currentImageSrc = '';
  private currentDepthSrc = '';
  private fallbackImage: HTMLImageElement | null = null;
  private textureCache = new Map<string, { tex: WebGLTexture; img: HTMLImageElement }>();
  private readonly maxCacheEntries = 12;
  private uniforms: Record<string, WebGLUniformLocation | null> = {};

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.initWebGL2();
  }

  private initWebGL2() {
    try {
      const gl = this.canvas.getContext('webgl2', {
        preserveDrawingBuffer: true,
        antialias: true,
        powerPreference: 'default',
      });
      if (!gl) return;

      const vs = compileShader(gl, gl.VERTEX_SHADER, VERT_SRC);
      const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAG_SRC);
      const prog = gl.createProgram();
      if (!prog) return;
      gl.attachShader(prog, vs);
      gl.attachShader(prog, fs);
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
        return;
      }
      gl.deleteShader(vs);
      gl.deleteShader(fs);

      const vao = gl.createVertexArray();
      gl.bindVertexArray(vao);
      const buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(
        gl.ARRAY_BUFFER,
        new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]),
        gl.STATIC_DRAW
      );
      const aPos = gl.getAttribLocation(prog, 'aPos');
      gl.enableVertexAttribArray(aPos);
      gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

      this.gl = gl;
      this.program = prog;
      this.vao = vao;
      this.positionBuffer = buf;
      this.defaultImageTex = this.createTexture(gl);
      this.defaultDepthTex = this.createTexture(gl);
      this.imageTex = this.defaultImageTex;
      this.depthTex = this.defaultDepthTex;

      const names = [
        'uImage',
        'uDepth',
        'uShift',
        'uZoom',
        'uTilt',
        'uFocalBokeh',
        'uGrain',
        'uTime',
        'uLutCode',
        'uUpscaleSharpen',
        'uShowDepth',
        'uLipSync',
        'uTexelSize',
      ];
      for (const n of names) {
        this.uniforms[n] = gl.getUniformLocation(prog, n);
      }
    } catch {
      this.gl = null;
    }
  }

  private createTexture(gl: WebGL2RenderingContext): WebGLTexture {
    const tex = gl.createTexture();
    if (!tex) throw new Error('Texture creation failed');
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA,
      1,
      1,
      0,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      new Uint8Array([22, 22, 34, 255])
    );
    return tex;
  }

  private async loadImage(src: string): Promise<HTMLImageElement> {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('Image load failed'));
      img.src = src;
    });
  }

  private async getOrUploadTexture(src: string): Promise<{ tex: WebGLTexture | null; img: HTMLImageElement } | null> {
    const cached = this.textureCache.get(src);
    if (cached) {
      // Touch entry for LRU freshness
      this.textureCache.delete(src);
      this.textureCache.set(src, cached);
      return cached;
    }

    const img = await this.loadImage(src);
    if (!this.gl) {
      return { tex: null, img };
    }

    // Evict oldest entry when cache exceeds capacity
    if (this.textureCache.size >= this.maxCacheEntries) {
      const oldestKey = this.textureCache.keys().next().value;
      if (oldestKey) {
        const evicted = this.textureCache.get(oldestKey);
        if (evicted && evicted.tex !== this.imageTex && evicted.tex !== this.depthTex) {
          this.gl.deleteTexture(evicted.tex);
        }
        this.textureCache.delete(oldestKey);
      }
    }

    const tex = this.createTexture(this.gl);
    this.gl.bindTexture(this.gl.TEXTURE_2D, tex);
    this.gl.texImage2D(this.gl.TEXTURE_2D, 0, this.gl.RGBA, this.gl.RGBA, this.gl.UNSIGNED_BYTE, img);
    this.textureCache.set(src, { tex, img });
    return { tex, img };
  }

  async setSources(imageSrc?: string, depthSrc?: string): Promise<void> {
    if (imageSrc && imageSrc !== this.currentImageSrc) {
      this.currentImageSrc = imageSrc;
      try {
        const entry = await this.getOrUploadTexture(imageSrc);
        if (entry) {
          this.fallbackImage = entry.img;
          if (entry.tex) this.imageTex = entry.tex;
        }
      } catch {
        // Leave previous texture intact
      }
    }

    if (depthSrc && depthSrc !== this.currentDepthSrc) {
      this.currentDepthSrc = depthSrc;
      try {
        const entry = await this.getOrUploadTexture(depthSrc);
        if (entry?.tex) {
          this.depthTex = entry.tex;
        }
      } catch {
        // Keep neutral depth map
      }
    }
  }

  clearTextureCache(): number {
    let freed = 0;
    if (this.gl) {
      for (const entry of this.textureCache.values()) {
        this.gl.deleteTexture(entry.tex);
        freed += 1;
      }
    }
    this.textureCache.clear();
    this.imageTex = this.defaultImageTex;
    this.depthTex = this.defaultDepthTex;
    this.currentImageSrc = '';
    this.currentDepthSrc = '';
    return freed;
  }

  getTextureCacheCount(): number {
    return this.textureCache.size;
  }

  render(params: CinemaRenderParams): void {
    const { width, height } = this.canvas;
    const cam = computeCameraState(params.cameraCurve, params.progress, params.pointerOffset);

    if (this.gl && this.program && this.imageTex && this.depthTex) {
      const gl = this.gl;
      gl.viewport(0, 0, width, height);
      gl.useProgram(this.program);

      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.imageTex);
      gl.uniform1i(this.uniforms.uImage, 0);

      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, this.depthTex);
      gl.uniform1i(this.uniforms.uDepth, 1);

      const lutSpec = CINEMA_LUTS.find((l) => l.id === params.lutId) || CINEMA_LUTS[0];
      const bokehAmount =
        params.focalLengthMm === 85
          ? 0.9
          : params.focalLengthMm === 50
            ? 0.48
            : params.focalLengthMm === 35
              ? 0.22
              : 0.0;

      gl.uniform2f(this.uniforms.uShift, cam.shiftX, cam.shiftY);
      gl.uniform1f(this.uniforms.uZoom, cam.zoom);
      gl.uniform1f(this.uniforms.uTilt, cam.tilt);
      gl.uniform1f(this.uniforms.uFocalBokeh, bokehAmount);
      gl.uniform1f(this.uniforms.uGrain, params.filmGrain);
      gl.uniform1f(this.uniforms.uTime, params.progress * 10);
      gl.uniform1i(this.uniforms.uLutCode, lutSpec.code);
      gl.uniform1i(this.uniforms.uUpscaleSharpen, params.upscaleSharpen ? 1 : 0);
      gl.uniform1i(this.uniforms.uShowDepth, params.showDepthOnly ? 1 : 0);
      gl.uniform1f(this.uniforms.uLipSync, params.lipSyncAmount ?? 0);
      gl.uniform2f(this.uniforms.uTexelSize, 1 / Math.max(1, width), 1 / Math.max(1, height));

      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      return;
    }

    // 2D Canvas fallback if WebGL2 unavailable
    const ctx = this.canvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#0b0b10';
    ctx.fillRect(0, 0, width, height);
    if (this.fallbackImage) {
      ctx.save();
      ctx.translate(width / 2 + cam.shiftX * width, height / 2 + cam.shiftY * height);
      ctx.rotate(cam.tilt);
      ctx.scale(cam.zoom, cam.zoom);
      ctx.drawImage(this.fallbackImage, -width / 2, -height / 2, width, height);
      ctx.restore();
    }
  }

  dispose(): void {
    this.clearTextureCache();
    if (this.gl) {
      if (this.defaultImageTex) this.gl.deleteTexture(this.defaultImageTex);
      if (this.defaultDepthTex) this.gl.deleteTexture(this.defaultDepthTex);
      if (this.positionBuffer) this.gl.deleteBuffer(this.positionBuffer);
      if (this.vao) this.gl.deleteVertexArray(this.vao);
      if (this.program) this.gl.deleteProgram(this.program);
      this.gl = null;
    }
  }
}

export interface ExportShotInput {
  keyframeDataUrl: string;
  depthMapDataUrl?: string;
  durationSec: number;
  cameraCurve: CameraTrajectoryId;
  focalLengthMm: 24 | 35 | 50 | 85;
  lutId: CinemaLutId;
  filmGrain: number;
  upscaleSharpen: boolean;
  lipSyncEnvelope?: number[];
  audioPcm?: Float32Array;
  audioSampleRate?: number;
}

export interface ExportMp4Result {
  blob: Blob;
  url: string;
  format: 'mp4' | 'webm';
  encoderUsed: string;
  width: number;
  height: number;
  durationSec: number;
  audioMuxed: boolean;
  audioTracksCount: number;
  peakAmplitude: number;
}

export interface AudioReadinessReport {
  tracksWithAudio: number;
  totalShots: number;
  peakAmplitude: number;
  hasClipping: boolean;
  summary: string;
}

export function analyzeExportAudioReadiness(shots: ExportShotInput[]): AudioReadinessReport {
  let tracksWithAudio = 0;
  let peakAmplitude = 0;

  for (const shot of shots) {
    if (shot.audioPcm && shot.audioPcm.length > 0) {
      tracksWithAudio += 1;
      // Sample every 16th sample for fast O(N/16) peak check
      for (let i = 0; i < shot.audioPcm.length; i += 16) {
        const abs = Math.abs(shot.audioPcm[i] || 0);
        if (abs > peakAmplitude) peakAmplitude = abs;
      }
    }
  }

  const hasClipping = peakAmplitude > 0.99;
  const summary =
    tracksWithAudio === 0
      ? 'Silent video master (no VO/SFX synthesized yet)'
      : hasClipping
        ? `${tracksWithAudio}/${shots.length} audio tracks ready · normalized (peak ${(peakAmplitude * 100).toFixed(0)}%)`
        : `${tracksWithAudio}/${shots.length} audio tracks verified (peak ${(peakAmplitude * 100).toFixed(0)}%)`;

  return {
    tracksWithAudio,
    totalShots: shots.length,
    peakAmplitude,
    hasClipping,
    summary,
  };
}

export async function exportTimelineToMp4(
  shots: ExportShotInput[],
  options: {
    width: number;
    height: number;
    fps?: number;
    preferredFormat?: 'mp4' | 'webm';
    onProgress?: (percent: number, message: string) => void;
  }
): Promise<ExportMp4Result> {
  const fps = options.fps || 24;
  const width = Math.max(320, Math.floor(options.width / 2) * 2);
  const height = Math.max(180, Math.floor(options.height / 2) * 2);
  const totalDuration = Math.max(1, shots.reduce((s, x) => s + x.durationSec, 0));
  const audioReport = analyzeExportAudioReadiness(shots);
  const startTimeMs = performance.now();

  const renderCanvas = document.createElement('canvas');
  renderCanvas.width = width;
  renderCanvas.height = height;
  const renderer = new ParallaxCinemaRenderer(renderCanvas);

  // Check WebCodecs H.264 support (include Level 4.2 for 1920x1080 / 1080x1920)
  let canUseWebCodecs = false;
  let videoCodec = 'avc1.42001f';
  const targetBitrate = Math.max(width, height) >= 1920 ? 8_000_000 : width >= 1280 ? 5_500_000 : 2_200_000;
  if (
    options.preferredFormat !== 'webm' &&
    typeof window.VideoEncoder !== 'undefined' &&
    typeof window.VideoFrame !== 'undefined'
  ) {
    for (const candidate of ['avc1.64002a', 'avc1.640028', 'avc1.4d002a', 'avc1.42001f']) {
      try {
        const res = await window.VideoEncoder.isConfigSupported({
          codec: candidate,
          width,
          height,
          bitrate: targetBitrate,
          framerate: fps,
        });
        if (res.supported) {
          videoCodec = candidate;
          canUseWebCodecs = true;
          break;
        }
      } catch {
        // try next codec profile
      }
    }
  }

  let canUseAudioEncoder = false;
  if (canUseWebCodecs && typeof window.AudioEncoder !== 'undefined' && typeof window.AudioData !== 'undefined') {
    try {
      const ares = await window.AudioEncoder.isConfigSupported({
        codec: 'mp4a.40.2',
        numberOfChannels: 1,
        sampleRate: 48000,
        bitrate: 96000,
      });
      canUseAudioEncoder = Boolean(ares.supported);
    } catch {
      canUseAudioEncoder = false;
    }
  }

  if (canUseWebCodecs) {
    try {
      const target = new ArrayBufferTarget();
      const muxer = new Muxer({
        target,
        video: {
          codec: 'avc',
          width,
          height,
          frameRate: fps,
        },
        audio: canUseAudioEncoder
          ? {
              codec: 'aac',
              numberOfChannels: 1,
              sampleRate: 48000,
            }
          : undefined,
        fastStart: 'in-memory',
      });

      const videoEncoder = new VideoEncoder({
        output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
        error: () => undefined,
      });
      videoEncoder.configure({
        codec: videoCodec,
        width,
        height,
        bitrate: targetBitrate,
        framerate: fps,
      });

      let audioEncoder: AudioEncoder | null = null;
      if (canUseAudioEncoder) {
        audioEncoder = new AudioEncoder({
          output: (chunk, meta) => muxer.addAudioChunk(chunk, meta),
          error: () => undefined,
        });
        audioEncoder.configure({
          codec: 'mp4a.40.2',
          numberOfChannels: 1,
          sampleRate: 48000,
          bitrate: 96000,
        });
      }

      const totalFrames = Math.max(1, Math.round(totalDuration * fps));
      let globalFrame = 0;

      for (let sIdx = 0; sIdx < shots.length; sIdx += 1) {
        const shot = shots[sIdx];
        await renderer.setSources(shot.keyframeDataUrl, shot.depthMapDataUrl);
        const shotFrames = Math.max(1, Math.round(shot.durationSec * fps));

        for (let f = 0; f < shotFrames; f += 1) {
          const p = shotFrames <= 1 ? 0 : f / (shotFrames - 1);
          const env = shot.lipSyncEnvelope || [];
          const lip = env.length > 0 ? env[Math.min(env.length - 1, Math.floor(p * env.length))] : 0;

          renderer.render({
            progress: p,
            cameraCurve: shot.cameraCurve,
            focalLengthMm: shot.focalLengthMm,
            filmGrain: shot.filmGrain,
            lutId: shot.lutId,
            upscaleSharpen: shot.upscaleSharpen,
            lipSyncAmount: lip,
          });

          const tsMicros = Math.round((globalFrame / fps) * 1_000_000);
          const durMicros = Math.round(1_000_000 / fps);
          const frame = new VideoFrame(renderCanvas, {
            timestamp: tsMicros,
            duration: durMicros,
          });
          videoEncoder.encode(frame, { keyFrame: globalFrame % (fps * 2) === 0 });
          frame.close();

          globalFrame += 1;
          if (globalFrame % 6 === 0 || globalFrame === totalFrames) {
            const elapsedSec = Math.max(0.1, (performance.now() - startTimeMs) / 1000);
            const effFps = (globalFrame / elapsedSec).toFixed(1);
            options.onProgress?.(
              Math.min(95, Math.round((globalFrame / totalFrames) * 92)),
              `Encoding H.264 MP4 (${globalFrame}/${totalFrames} frames · ${effFps} fps · ${audioReport.tracksWithAudio} audio tracks)`
            );
            await new Promise((r) => setTimeout(r, 0));
          }
        }

        // Encode audio track chunk if supported and PCM exists (soft-limit peak <= 0.96 to prevent clipping)
        if (audioEncoder && shot.audioPcm && shot.audioPcm.length > 0) {
          const srcRate = shot.audioSampleRate || 24000;
          const outLen = Math.round(shot.durationSec * 48000);
          const resampled = new Float32Array(outLen);
          const normScale = audioReport.peakAmplitude > 0.96 ? 0.96 / audioReport.peakAmplitude : 1;
          for (let i = 0; i < outLen; i += 1) {
            const srcIdx = Math.min(
              shot.audioPcm.length - 1,
              Math.floor((i / 48000) * srcRate)
            );
            resampled[i] = (shot.audioPcm[srcIdx] || 0) * normScale;
          }
          const startUs = Math.round(
            shots.slice(0, sIdx).reduce((acc, x) => acc + x.durationSec, 0) * 1_000_000
          );
          const audioData = new AudioData({
            format: 'f32',
            sampleRate: 48000,
            numberOfFrames: resampled.length,
            numberOfChannels: 1,
            timestamp: startUs,
            data: resampled,
          });
          audioEncoder.encode(audioData);
          audioData.close();
        }
      }

      options.onProgress?.(96, 'Finalizing MP4 container...');
      await videoEncoder.flush();
      videoEncoder.close();
      if (audioEncoder) {
        await audioEncoder.flush();
        audioEncoder.close();
      }
      muxer.finalize();
      renderer.dispose();

      const blob = new Blob([target.buffer], { type: 'video/mp4' });
      options.onProgress?.(100, 'MP4 master ready');
      return {
        blob,
        url: URL.createObjectURL(blob),
        format: 'mp4',
        encoderUsed: canUseAudioEncoder ? `WebCodecs (${videoCodec} + AAC)` : `WebCodecs (${videoCodec})`,
        width,
        height,
        durationSec: totalDuration,
        audioMuxed: Boolean(audioEncoder && audioReport.tracksWithAudio > 0),
        audioTracksCount: audioReport.tracksWithAudio,
        peakAmplitude: audioReport.peakAmplitude,
      };
    } catch {
      // Fall through cleanly to MediaRecorder WebM fallback
    }
  }

  // Browser MediaRecorder WebM path (explicit WebM mode or browsers without avc1 WebCodecs encoder)
  options.onProgress?.(10, 'Encoding WebM master via MediaRecorder...');
  const stream = renderCanvas.captureStream(fps);
  const mime = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
    ? 'video/webm;codecs=vp9'
    : 'video/webm';
  const recorder = new MediaRecorder(stream, {
    mimeType: mime,
    videoBitsPerSecond: width >= 1280 ? 4_000_000 : 1_800_000,
  });
  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) chunks.push(e.data);
  };

  const donePromise = new Promise<Blob>((resolve) => {
    recorder.onstop = () => resolve(new Blob(chunks, { type: mime }));
  });

  recorder.start();
  let rendered = 0;
  const totalFrames = Math.max(1, Math.round(totalDuration * fps));
  for (const shot of shots) {
    await renderer.setSources(shot.keyframeDataUrl, shot.depthMapDataUrl);
    const shotFrames = Math.max(1, Math.round(shot.durationSec * fps));
    for (let f = 0; f < shotFrames; f += 1) {
      const p = shotFrames <= 1 ? 0 : f / (shotFrames - 1);
      renderer.render({
        progress: p,
        cameraCurve: shot.cameraCurve,
        focalLengthMm: shot.focalLengthMm,
        filmGrain: shot.filmGrain,
        lutId: shot.lutId,
        upscaleSharpen: shot.upscaleSharpen,
      });
      rendered += 1;
      if (rendered % 5 === 0 || rendered === totalFrames) {
        options.onProgress?.(
          Math.min(95, Math.round((rendered / totalFrames) * 95)),
          `Rendering WebM (${rendered}/${totalFrames} frames)`
        );
      }
      await new Promise((r) => setTimeout(r, Math.round(1000 / Math.min(30, fps))));
    }
  }
  recorder.stop();
  const blob = await donePromise;
  renderer.dispose();
  options.onProgress?.(100, 'WebM export ready');

  return {
    blob,
    url: URL.createObjectURL(blob),
    format: 'webm',
    encoderUsed: `MediaRecorder (${mime})`,
    width,
    height,
    durationSec: totalDuration,
    audioMuxed: false,
    audioTracksCount: audioReport.tracksWithAudio,
    peakAmplitude: audioReport.peakAmplitude,
  };
}
