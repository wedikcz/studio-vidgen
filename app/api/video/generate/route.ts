import { NextRequest, NextResponse } from 'next/server';
import {
  cleanDiffusionPrompt,
  fetchPollinationsImageWithFallback,
  selectModelFallbackChain,
} from '@/lib/pollinations';
import { findOpenWeightModel } from '@/lib/openWeightCatalog';
import { generateImageViaComfyUi, getBiFrostSnapshot, recordBiFrostEvent } from '@/lib/providerAdapter';

export async function POST(req: NextRequest) {
  const routeStart = Date.now();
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
    const {
      prompt = '',
      negativePrompt = '',
      aspectRatio = '16:9',
      duration = '5s',
      style = 'Cinematic Cinema',
      cameraMotion = 'Dynamic Push-In',
      lutPreset = 'clean-natural',
      resolution = '720p',
      modelId = 'wan-2.2',
      seed,
      referenceImageUrl = '',
      endReferenceImageUrl = '',
    } = body;

    if (!String(prompt).trim()) {
      return NextResponse.json(
        { error: 'Prompt description is required for video generation.' },
        { status: 400 }
      );
    }

    const validAspectRatio = aspectRatio === '9:16' ? '9:16' : '16:9';
    const validResolution = resolution === '1080p' ? '1080p' : '720p';
    const numericSeed =
      typeof seed === 'number' && Number.isFinite(seed) && seed > 0
        ? Math.floor(seed)
        : Math.floor(100000 + Math.random() * 899999);

    const modelSpec = findOpenWeightModel(String(modelId), 'video');
    const sanitizedPrompt = cleanDiffusionPrompt(String(prompt), 360);
    const negCue = negativePrompt ? `, avoid ${cleanDiffusionPrompt(String(negativePrompt), 100)}` : '';
    const combinedPrompt = `${sanitizedPrompt}, ${style} style, ${cameraMotion} camera movement, high visual fidelity, seamless temporal coherence${negCue}`;

    // Pure Zero-API-Key Open-Weight Keyframe-to-Video Pipeline
    const width = validAspectRatio === '9:16' ? 540 : 960;
    const height = validAspectRatio === '9:16' ? 960 : 540;
    const modelChain = selectModelFallbackChain({ modelId: modelSpec.id });

    const startPrompt = cleanDiffusionPrompt(
      `${sanitizedPrompt}, ${style}, opening cinema frame, crisp lighting, 35mm depth of field, ultra sharp, 8k`,
      460
    );
    const endPrompt = cleanDiffusionPrompt(
      `${sanitizedPrompt}, ${style}, ${cameraMotion} motion climax frame, dynamic angle progression, atmospheric rim light, 8k`,
      460
    );

    const hasUserI2vFrame =
      typeof referenceImageUrl === 'string' && referenceImageUrl.startsWith('data:image/');
    const hasUserEndI2vFrame =
      typeof endReferenceImageUrl === 'string' && endReferenceImageUrl.startsWith('data:image/');
    const comfyConfigured = Boolean(getBiFrostSnapshot().config.comfyUiBaseUrl);

    const resolveKeyframe = async (framePrompt: string, frameSeed: number) => {
      if (comfyConfigured) {
        const comfy = await generateImageViaComfyUi({
          prompt: framePrompt,
          negativePrompt: String(negativePrompt || ''),
          width,
          height,
          seed: frameSeed,
          timeoutMs: 11000,
        });
        if (comfy.ok) {
          return {
            imageUrl: comfy.imageUrl,
            modelUsed: 'comfyui-workflow',
            attempts: 1,
            fallbackUsed: false,
            provider: comfy.provider,
            byteLength: comfy.imageUrl.length,
          };
        }
      }
      return fetchPollinationsImageWithFallback({
        prompt: framePrompt,
        width,
        height,
        seed: frameSeed,
        models: modelChain,
        timeoutMs: 12000,
      });
    };

    const [startOutcome, endOutcome] = await Promise.all([
      hasUserI2vFrame
        ? Promise.resolve({
            imageUrl: referenceImageUrl as string,
            modelUsed: 'user-i2v',
            attempts: 1,
            fallbackUsed: false,
            provider: 'Reference Image (I2V)',
            byteLength: referenceImageUrl.length,
          })
        : resolveKeyframe(startPrompt, numericSeed),
      hasUserEndI2vFrame
        ? Promise.resolve({
            imageUrl: endReferenceImageUrl as string,
            modelUsed: 'user-i2v-end',
            attempts: 1,
            fallbackUsed: false,
            provider: 'End Frame Reference (I2V)',
            byteLength: endReferenceImageUrl.length,
          })
        : resolveKeyframe(endPrompt, numericSeed + 37),
    ]);

    const rawKeyframes: string[] = [];
    if (startOutcome.imageUrl) rawKeyframes.push(startOutcome.imageUrl);
    if (endOutcome.imageUrl) rawKeyframes.push(endOutcome.imageUrl);

    const partialFallback = rawKeyframes.length === 1;
    const keyframes = partialFallback ? [rawKeyframes[0], rawKeyframes[0]] : rawKeyframes;

    const warnings: string[] = [];
    if (!startOutcome.imageUrl && 'lastError' in startOutcome) {
      warnings.push(`Start frame: ${startOutcome.lastError}`);
    }
    if (!endOutcome.imageUrl && 'lastError' in endOutcome) {
      warnings.push(`End frame: ${endOutcome.lastError}`);
    }

    const totalAttempts = startOutcome.attempts + endOutcome.attempts;
    const fallbackUsed =
      partialFallback ||
      (startOutcome.imageUrl ? startOutcome.fallbackUsed : true) ||
      (endOutcome.imageUrl ? endOutcome.fallbackUsed : true);

    const providerLabel = startOutcome.imageUrl
      ? `${modelSpec.name} · ${startOutcome.provider}`
      : endOutcome.imageUrl
      ? `${modelSpec.name} · ${endOutcome.provider}`
      : `${modelSpec.name} · Local Motion Synthesizer (Fallback)`;

    const opId = `opensource/${modelSpec.id}/${Date.now()}_${numericSeed}`;
    recordBiFrostEvent({
      backend: rawKeyframes.length > 0 ? 'zero-key-cloud' : 'local-fallback',
      provider: providerLabel,
      model: modelSpec.id,
      latencyMs: Date.now() - routeStart,
      status: rawKeyframes.length === 2 ? 'ok' : 'fallback',
      detail: `Video keyframes: ${rawKeyframes.length}/2 (${validAspectRatio}, ${duration})`,
    });

    return NextResponse.json({
      operationName: opId,
      simulated: rawKeyframes.length === 0,
      zeroKey: true,
      engine: 'open-weight-zero-key',
      hfRepo: modelSpec.hfRepo,
      hfSpace: modelSpec.hfSpace,
      provider: providerLabel,
      modelId: modelSpec.id,
      keyframes,
      startKeyframeUrl: keyframes[0] || '',
      endKeyframeUrl: keyframes[1] || '',
      attempts: totalAttempts,
      fallbackUsed,
      warning: warnings.length > 0 ? warnings.join(' | ') : undefined,
      prompt: combinedPrompt,
      negativePrompt: String(negativePrompt || '').slice(0, 200),
      aspectRatio: validAspectRatio,
      duration,
      style,
      cameraMotion,
      lutPreset: String(lutPreset || 'clean-natural'),
      resolution: validResolution,
      message:
        rawKeyframes.length === 2
          ? `Synthesized 2 zero-key AI diffusion keyframes for ${modelSpec.name}.`
          : rawKeyframes.length === 1
          ? `Synthesized 1 AI keyframe for ${modelSpec.name} (applied motion continuation).`
          : 'Upstream keyframe providers timed out; using high-fps local motion synthesizer.',
    });
  } catch (error: unknown) {
    console.error('Video generation API error:', error);
    return NextResponse.json(
      {
        error: 'Failed to initiate video generation',
        details: error instanceof Error ? error.message : 'Unknown error',
      },
      { status: 500 }
    );
  }
}
