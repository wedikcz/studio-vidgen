/**
 * Client-side synthetic high-resolution PNG image renderer
 * Renders a downloadable PNG Blob or Data URL using HTML5 Canvas
 * for generated images and community creations.
 */

import { MediaItem } from './types';

const COLOR_THEMES = [
  { c1: '#1b0a2a', c2: '#4a154b', c3: '#e23be2', accent: '#ff4b8b' },
  { c1: '#0d1322', c2: '#1c274c', c3: '#7b5cff', accent: '#00c9ff' },
  { c1: '#200926', c2: '#681862', c3: '#e23be2', accent: '#a855f7' },
  { c1: '#091726', c2: '#184868', c3: '#00c9ff', accent: '#2ecc71' },
  { c1: '#1f0d22', c2: '#571638', c3: '#ea580c', accent: '#fbbf24' },
  { c1: '#120926', c2: '#49187a', c3: '#a855f7', accent: '#ec4899' },
];

function getDimensionsForAspectRatio(aspectRatio: string): { width: number; height: number } {
  switch (aspectRatio) {
    case '1:1':
      return { width: 1080, height: 1080 };
    case '16:9':
      return { width: 1440, height: 810 };
    case '9:16':
      return { width: 810, height: 1440 };
    case '4:3':
      return { width: 1200, height: 900 };
    case '21:9':
      return { width: 1680, height: 720 };
    case '3:4':
    default:
      return { width: 1080, height: 1440 };
  }
}

function drawArtworkToCanvas(item: Pick<MediaItem, 'id' | 'prompt' | 'checkpoint' | 'aspectRatio' | 'resolution' | 'seed' | 'hue' | 'mediaType'>): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;

  const { width, height } = getDimensionsForAspectRatio(item.aspectRatio);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const theme = COLOR_THEMES[(item.hue ?? 0) % COLOR_THEMES.length];

  // Background gradient
  const grad = ctx.createLinearGradient(0, 0, width, height);
  grad.addColorStop(0, theme.c1);
  grad.addColorStop(0.5, theme.c2);
  grad.addColorStop(1, theme.c3);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Glowing radial highlights
  const radial = ctx.createRadialGradient(
    width * 0.5,
    height * 0.38,
    40,
    width * 0.5,
    height * 0.45,
    Math.max(width, height) * 0.65
  );
  radial.addColorStop(0, `${theme.accent}66`);
  radial.addColorStop(0.5, `${theme.c3}33`);
  radial.addColorStop(1, 'transparent');
  ctx.fillStyle = radial;
  ctx.fillRect(0, 0, width, height);

  // Subtle decorative circles
  ctx.save();
  ctx.globalAlpha = 0.16;
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2;
  for (let r = 1; r <= 3; r++) {
    ctx.beginPath();
    ctx.arc(width * 0.5, height * 0.44, r * Math.min(width, height) * 0.12, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();

  // Dark vignette overlay
  const vignette = ctx.createRadialGradient(
    width / 2,
    height / 2,
    Math.min(width, height) * 0.28,
    width / 2,
    height / 2,
    Math.max(width, height) * 0.78
  );
  vignette.addColorStop(0, 'transparent');
  vignette.addColorStop(1, 'rgba(0,0,0,0.65)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, width, height);

  // Top badge
  ctx.fillStyle = 'rgba(11, 11, 16, 0.72)';
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(44, 44, 280, 46, 23);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 18px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`AI ${item.mediaType.toUpperCase()} #${item.id}`, 184, 73);

  // Prompt card in center/bottom
  const cardW = width - 96;
  const cardX = 48;
  const cardY = height - 230;
  ctx.fillStyle = 'rgba(11, 11, 16, 0.78)';
  ctx.strokeStyle = 'rgba(226, 59, 226, 0.45)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(cardX, cardY, cardW, 180, 20);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#f2f2f7';
  ctx.font = 'bold 22px sans-serif';
  ctx.textAlign = 'left';
  const line1 = item.prompt.length > 56 ? item.prompt.slice(0, 56) : item.prompt;
  const line2 = item.prompt.length > 56 ? `${item.prompt.slice(56, 112)}${item.prompt.length > 112 ? '...' : ''}` : '';
  ctx.fillText(`"${line1}${line2 ? '' : '"'}`.replace(/^"/, '“').replace(/"$/, '”'), cardX + 28, cardY + 58);
  if (line2) {
    ctx.fillText(`${line2}”`, cardX + 28, cardY + 92);
  }

  ctx.fillStyle = '#9a9ab0';
  ctx.font = '18px monospace';
  ctx.fillText(
    `${item.checkpoint}  •  ${item.resolution || '4K'} (${item.aspectRatio})  •  Seed: ${item.seed ?? 'N/A'}`,
    cardX + 28,
    cardY + 144
  );

  return canvas;
}

export async function createSyntheticImageBlob(item: MediaItem): Promise<Blob | null> {
  const canvas = drawArtworkToCanvas(item);
  if (!canvas) return null;

  return new Promise<Blob | null>((resolve) => {
    canvas.toBlob((blob) => resolve(blob), 'image/png', 0.95);
  });
}

export function createSyntheticImageDataUrl(item: Pick<MediaItem, 'id' | 'prompt' | 'checkpoint' | 'aspectRatio' | 'resolution' | 'seed' | 'hue' | 'mediaType'>): string {
  const canvas = drawArtworkToCanvas(item);
  if (!canvas) return '';
  try {
    return canvas.toDataURL('image/png', 0.9);
  } catch {
    return '';
  }
}
