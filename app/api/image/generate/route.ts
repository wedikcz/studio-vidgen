import { NextRequest, NextResponse } from 'next/server';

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
  try {
    const body = await req.json();
    const {
      prompt = '',
      negativePrompt = '',
      aspectRatio = '3:4',
      seed = 48291042,
      checkpoint = 'SDXL Ultra Photoreal v3.2',
      mode = 'image',
    } = body as {
      prompt?: string;
      negativePrompt?: string;
      aspectRatio?: string;
      seed?: number;
      checkpoint?: string;
      mode?: string;
    };

    if (!prompt.trim()) {
      return NextResponse.json({ error: 'Prompt is required for image generation.' }, { status: 400 });
    }

    const { width, height } = getDimensionsForAspect(aspectRatio);
    const stylePrefix =
      mode === 'flick'
        ? 'stylized anime illustration, cel shaded glamour, vibrant studio rim lighting'
        : `${checkpoint}, ultra detailed cinematic photography, 8k raw`;

    const fullPrompt = `${stylePrefix}, ${prompt.trim()}${
      negativePrompt.trim() ? `, avoid: ${negativePrompt.trim()}` : ''
    }`;

    const model = mode === 'flick' ? 'flux-anime' : 'flux';
    const url = `https://image.pollinations.ai/prompt/${encodeURIComponent(fullPrompt)}?width=${width}&height=${height}&seed=${Math.abs(
      Number(seed) || 42
    )}&nologo=true&model=${encodeURIComponent(model)}`;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 16000);

    try {
      const imgRes = await fetch(url, {
        method: 'GET',
        signal: controller.signal,
        headers: {
          Accept: 'image/*',
        },
      });

      if (!imgRes.ok) {
        return NextResponse.json({
          simulated: true,
          provider: 'Client Canvas Synthesizer (Fallback)',
          warning: `Upstream diffusion returned HTTP ${imgRes.status}`,
        });
      }

      const contentType = imgRes.headers.get('content-type') || 'image/jpeg';
      if (!contentType.startsWith('image/')) {
        return NextResponse.json({
          simulated: true,
          provider: 'Client Canvas Synthesizer (Fallback)',
          warning: 'Upstream response was not an image stream.',
        });
      }

      const buffer = Buffer.from(await imgRes.arrayBuffer());
      if (buffer.byteLength < 1024) {
        return NextResponse.json({
          simulated: true,
          provider: 'Client Canvas Synthesizer (Fallback)',
          warning: 'Upstream image payload was empty.',
        });
      }

      const dataUrl = `data:${contentType};base64,${buffer.toString('base64')}`;

      return NextResponse.json({
        simulated: false,
        imageUrl: dataUrl,
        provider: `Pollinations ${model.toUpperCase()} Diffusion`,
        width,
        height,
      });
    } finally {
      clearTimeout(timer);
    }
  } catch (error: unknown) {
    return NextResponse.json({
      simulated: true,
      provider: 'Client Canvas Synthesizer (Fallback)',
      warning: error instanceof Error ? error.message : 'Image generation fallback triggered.',
    });
  }
}
