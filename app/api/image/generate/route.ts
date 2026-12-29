import { NextRequest, NextResponse } from 'next/server';
import {
  cleanDiffusionPrompt,
  fetchPollinationsImageWithFallback,
  selectModelFallbackChain,
} from '@/lib/pollinations';
import { generateImageViaComfyUi, getBiFrostSnapshot } from '@/lib/providerAdapter';

function getDimensionsForAspect(aspectRatio: string): { width: number; height: number } {
  switch (aspectRatio) {
    case '1:1':
      return { width: 1024, height: 1024 };
    case '16:9':
      return { width: 1280, height: 720 };
    case '9:16':
      return { width: 720, height: 1280 };
    case '4:3':
      return { width: 1024, height: 768 };
    case '21:9':
      return { width: 1344, height: 576 };
    case '3:4':
    default:
      return { width: 768, height: 1024 };
  }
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
    const prompt = typeof body.prompt === 'string' ? body.prompt : '';
    const negativePrompt = typeof body.negativePrompt === 'string' ? body.negativePrompt : '';
    const aspectRatio = typeof body.aspectRatio === 'string' ? body.aspectRatio : '3:4';
    const seed = typeof body.seed === 'number' && Number.isFinite(body.seed) ? body.seed : 48291042;
    const checkpoint = typeof body.checkpoint === 'string' ? body.checkpoint : 'SDXL Ultra Photoreal v3.2';
    const mode = typeof body.mode === 'string' ? body.mode : 'image';
    const modelId = typeof body.modelId === 'string' ? body.modelId : undefined;

    if (!prompt.trim()) {
      return NextResponse.json(
        { error: 'Prompt is required for image generation.' },
        { status: 400 }
      );
    }

    const { width, height } = getDimensionsForAspect(aspectRatio);
    const stylePrefix =
      mode === 'flick'
        ? 'stylized anime illustration, cel shaded glamour, vibrant studio rim lighting, sharp lineart'
        : `${checkpoint}, ultra detailed cinematic photography, natural skin texture, crisp depth of field, 8k raw`;

    const cleanedPrompt = cleanDiffusionPrompt(prompt, 320);
    const cleanedNegative = cleanDiffusionPrompt(negativePrompt, 140);
    const fullPrompt = cleanDiffusionPrompt(
      `${stylePrefix}, ${cleanedPrompt}${cleanedNegative ? `, negative: avoid ${cleanedNegative}` : ''}`,
      500
    );

    const defaultChain = selectModelFallbackChain({ mode, checkpoint, modelId });
    const preferredProvider =
      modelId === 'sdxl-turbo'
        ? 'turbo'
        : modelId === 'flux-anime'
        ? 'flux-anime'
        : modelId === 'flux-realism'
        ? 'flux-realism'
        : modelId === 'flux'
        ? 'flux'
        : null;
    const modelChain = preferredProvider
      ? Array.from(new Set([preferredProvider, ...defaultChain]))
      : defaultChain;
    const snap = getBiFrostSnapshot();
    if (snap.config.comfyUiBaseUrl) {
      const comfy = await generateImageViaComfyUi({
        prompt: fullPrompt,
        negativePrompt: cleanedNegative,
        width,
        height,
        seed: Math.abs(Number(seed) || 42),
      });
      if (comfy.ok) {
        return NextResponse.json({
          simulated: false,
          imageUrl: comfy.imageUrl,
          provider: comfy.provider,
          modelUsed: 'comfyui-workflow',
          attempts: 1,
          fallbackUsed: false,
          width,
          height,
        });
      }
    }

    const result = await fetchPollinationsImageWithFallback({
      prompt: fullPrompt,
      width,
      height,
      seed: Math.abs(Number(seed) || 42),
      models: modelChain,
      timeoutMs: 12000,
      enhance: true,
    });

    if (result.imageUrl) {
      return NextResponse.json({
        simulated: false,
        imageUrl: result.imageUrl,
        provider: result.provider,
        modelUsed: result.modelUsed,
        attempts: result.attempts,
        fallbackUsed: result.fallbackUsed,
        width,
        height,
      });
    }

    return NextResponse.json({
      simulated: true,
      provider: 'Client Canvas Synthesizer (Fallback)',
      attempts: result.attempts,
      fallbackUsed: true,
      warning: 'lastError' in result ? result.lastError : 'Upstream image generation failed.',
    });
  } catch (error: unknown) {
    return NextResponse.json({
      simulated: true,
      provider: 'Client Canvas Synthesizer (Fallback)',
      fallbackUsed: true,
      warning: error instanceof Error ? error.message : 'Image generation fallback triggered.',
    });
  }
}
