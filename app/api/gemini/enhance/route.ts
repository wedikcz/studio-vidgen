import { NextRequest, NextResponse } from 'next/server';
import { callOpenWeightJson } from '@/lib/openWeightServer';

interface EnhancePayload {
  enhancedPrompt: string;
  negativePrompt: string;
  suggestedTags: string[];
  lightingStyle: string;
  cameraShot: string;
}

const SYSTEM_INSTRUCTION = `You are an elite Cinematographer and Master Prompt Engineer for open-weight generative AI models (FLUX.1, SDXL, Wan 2.2, LTX-2.5, HunyuanVideo).
Transform short keywords into a vivid cinematic prompt (< 80 words) including subject detail, camera optics/angle, and lighting setup.
Return strictly valid JSON with keys: enhancedPrompt (string), negativePrompt (string), suggestedTags (string[]), lightingStyle (string), cameraShot (string).`;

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
    const mode = typeof body.mode === 'string' ? body.mode : 'image';
    const tags = Array.isArray(body.tags)
      ? body.tags.filter((t): t is string => typeof t === 'string')
      : [];
    const checkpoint = typeof body.checkpoint === 'string' ? body.checkpoint : '';
    const textModelId = typeof body.textModelId === 'string' ? body.textModelId : undefined;

    if (!prompt.trim()) {
      return NextResponse.json({ error: 'Prompt is required' }, { status: 400 });
    }

    let payload: EnhancePayload;
    let provider: string;

    try {
      const result = await callOpenWeightJson<Partial<EnhancePayload>>(
        SYSTEM_INSTRUCTION,
        `Mode: ${mode}\nModel: ${checkpoint || 'Open-Weight Studio'}\nKeywords: "${prompt.trim()}"\nTags: ${tags.join(', ')}`,
        { preferredModelId: textModelId, timeoutMs: 14000 }
      );
      if (!result.data.enhancedPrompt) {
        throw new Error('Missing enhancedPrompt');
      }
      payload = {
        enhancedPrompt: result.data.enhancedPrompt.trim(),
        negativePrompt:
          result.data.negativePrompt?.trim() ||
          'blurry, low quality, distorted anatomy, bad hands, watermark, artifacts',
        suggestedTags:
          Array.isArray(result.data.suggestedTags) && result.data.suggestedTags.length > 0
            ? result.data.suggestedTags.slice(0, 5)
            : ['cinematic', 'photoreal', '8k'],
        lightingStyle: result.data.lightingStyle?.trim() || 'Volumetric Rim Light',
        cameraShot: result.data.cameraShot?.trim() || '35mm Anamorphic',
      };
      provider = result.provider;
    } catch {
      payload = {
        enhancedPrompt: `${prompt.trim()}, crisp 35mm anamorphic prime optics, f/1.4 shallow depth of field, rich surface textures, dramatic volumetric rim lighting, atmospheric haze, 8k raw cinema frame`,
        negativePrompt: 'blurry, low quality, distorted anatomy, bad hands, watermark, artifacts',
        suggestedTags: tags.length > 0 ? tags.slice(0, 5) : ['cinematic', 'open-weight', '8k'],
        lightingStyle: 'Volumetric Rim Light',
        cameraShot: '35mm Anamorphic Medium Shot',
      };
      provider = 'Zero-Key Local Prompt Enhancer (Fallback)';
    }

    return NextResponse.json({
      ...payload,
      mode,
      provider,
      zeroKey: true,
      isAiGenerated: true,
    });
  } catch (error: unknown) {
    console.error('Enhance API error:', error);
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : 'Failed to enhance prompt',
      },
      { status: 500 }
    );
  }
}
