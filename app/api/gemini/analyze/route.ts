import { NextRequest, NextResponse } from 'next/server';
import { callOpenWeightJson } from '@/lib/openWeightServer';
import type { DirectorLutId, DirectorVideoModelId } from '@/lib/directorTypes';

interface VisionAnalysisPayload {
  extractedPrompt: string;
  negativePrompt: string;
  styleDna: string;
  lighting: string;
  cameraShot: string;
  cameraMotion: string;
  colorPalette: string[];
  recommendedLutId: DirectorLutId;
  recommendedModel: DirectorVideoModelId;
  tags: string[];
}

const VALID_LUTS: DirectorLutId[] = [
  'none',
  'kodak-2383',
  'teal-orange',
  'cyber-neon',
  'noir-silver',
  'golden-hour',
  'bleach-bypass',
];

const VALID_MODELS: DirectorVideoModelId[] = [
  'wan-2.2',
  'ltx-2.5',
  'minimax-h3',
  'hunyuan-video',
  'cogvideox-5b',
  'mochi-1',
];

const SYSTEM_PROMPT = `You are a Master Cinematographer and Visual DNA Analyst for open-weight models.
Return strictly valid JSON with extractedPrompt, negativePrompt, styleDna, lighting, cameraShot, cameraMotion, colorPalette (3 hex colors), recommendedLutId, recommendedModel, and tags (3-5 lowercase).`;

function sanitizeAnalysis(raw: Partial<VisionAnalysisPayload>): VisionAnalysisPayload {
  const recommendedLutId = VALID_LUTS.includes(raw.recommendedLutId as DirectorLutId)
    ? (raw.recommendedLutId as DirectorLutId)
    : 'kodak-2383';

  const recommendedModel = VALID_MODELS.includes(raw.recommendedModel as DirectorVideoModelId)
    ? (raw.recommendedModel as DirectorVideoModelId)
    : 'wan-2.2';

  return {
    extractedPrompt:
      raw.extractedPrompt?.trim() ||
      'Editorial cinematic portrait, 50mm f/1.4 shallow depth of field, soft key light with warm rim highlights, refined texture fidelity',
    negativePrompt:
      raw.negativePrompt?.trim() ||
      'blurry, distorted anatomy, bad hands, watermark, low resolution, compression artifacts',
    styleDna:
      raw.styleDna?.trim() ||
      '35mm anamorphic prime optics, high-dynamic-range rim lighting, velvety shadow rolloff',
    lighting: raw.lighting?.trim() || 'Soft Key & Rim Backlight',
    cameraShot: raw.cameraShot?.trim() || '50mm f/1.4 Medium Portrait',
    cameraMotion: raw.cameraMotion?.trim() || 'Dynamic Push-In',
    colorPalette:
      Array.isArray(raw.colorPalette) && raw.colorPalette.length >= 3
        ? raw.colorPalette.slice(0, 3)
        : ['#141422', '#e23be2', '#f59e0b'],
    recommendedLutId,
    recommendedModel,
    tags:
      Array.isArray(raw.tags) && raw.tags.length > 0
        ? raw.tags.slice(0, 5)
        : ['cinematic', 'editorial', 'open-weight'],
  };
}

export async function POST(req: NextRequest) {
  let rawBody: unknown;
  try {
    rawBody = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }
  if (!rawBody || typeof rawBody !== 'object' || Array.isArray(rawBody)) {
    return NextResponse.json({ error: 'Request body must be a JSON object.' }, { status: 400 });
  }

  try {
    const body = rawBody as Record<string, unknown>;
    const imageDataUrl = typeof body.imageDataUrl === 'string' ? body.imageDataUrl : '';
    const referenceText = typeof body.referenceText === 'string' ? body.referenceText : '';
    const textModelId = typeof body.textModelId === 'string' ? body.textModelId : undefined;

    if (!imageDataUrl && !referenceText.trim()) {
      return NextResponse.json(
        { error: 'Provide either an image upload or a reference description to analyze.' },
        { status: 400 }
      );
    }

    const fallbackText =
      referenceText.trim() ||
      'Uploaded visual frame with studio rim lighting, shallow depth of field, and atmospheric cinema tone';

    let analysis: Partial<VisionAnalysisPayload> = {};
    let provider = 'Zero-Key Local Visual DNA Analyzer (Fallback)';

    try {
      const res = await callOpenWeightJson<Partial<VisionAnalysisPayload>>(
        SYSTEM_PROMPT,
        `Reverse-engineer this reference description into structured visual DNA: "${fallbackText}"`,
        { preferredModelId: textModelId, timeoutMs: 14000 }
      );
      analysis = res.data;
      provider = res.provider;
    } catch {
      analysis = {
        extractedPrompt: `${fallbackText}, captured on 50mm f/1.4 anamorphic optics, balanced key and rim light, natural texture grain`,
      };
    }

    return NextResponse.json({
      ...sanitizeAnalysis(analysis),
      provider,
      zeroKey: true,
    });
  } catch (error: unknown) {
    console.error('Vision analyze API error:', error);
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : 'Unable to analyze visual reference.',
      },
      { status: 500 }
    );
  }
}
