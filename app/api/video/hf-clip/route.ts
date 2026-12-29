import { NextRequest, NextResponse } from 'next/server';
import { callHfGradioZeroKey, pingHfSpace } from '@/lib/openWeightServer';
import { recordBiFrostEvent } from '@/lib/providerAdapter';

// Allowlisted free open-weight Hugging Face video Spaces (prevents arbitrary SSRF)
const ALLOWED_VIDEO_SPACES: Record<
  string,
  { spaceId: string; endpoints: string[]; buildArgs: (prompt: string) => unknown[] }
> = {
  'ltx-2.5': {
    spaceId: 'Lightricks/ltx-video-distilled',
    endpoints: ['text_to_video', 'predict', 'generate'],
    buildArgs: (prompt) => [prompt, '', 768, 512, 49, 1],
  },
  'wan-2.2': {
    spaceId: 'Wan-AI/Wan2.1',
    endpoints: ['t2v_generation_async', 'predict', 'generate'],
    buildArgs: (prompt) => [prompt, '1280*720', 42],
  },
  'cogvideox-5b': {
    spaceId: 'zai-org/CogVideoX-5B-Space',
    endpoints: ['generate', 'predict'],
    buildArgs: (prompt) => [prompt, 42, 6, 50],
  },
  'hunyuan-video': {
    spaceId: 'tencent/HunyuanVideo',
    endpoints: ['predict', 'generate'],
    buildArgs: (prompt) => [prompt],
  },
  'mochi-1': {
    spaceId: 'genmo/mochi-1-preview',
    endpoints: ['generate_video', 'predict'],
    buildArgs: (prompt) => [prompt, 42],
  },
};

function extractSafeVideoUrl(payload: unknown): string | null {
  const seen = new Set<unknown>();
  const walk = (node: unknown): string | null => {
    if (!node || seen.has(node)) return null;
    if (typeof node === 'string') {
      if (/^https:\/\/[a-z0-9.-]+\.hf\.space\/.+\.(mp4|webm)(\?.*)?$/i.test(node)) {
        return node;
      }
      return null;
    }
    if (typeof node !== 'object') return null;
    seen.add(node);
    if (Array.isArray(node)) {
      for (const item of node) {
        const found = walk(item);
        if (found) return found;
      }
      return null;
    }
    const record = node as Record<string, unknown>;
    if (typeof record.url === 'string') {
      const direct = walk(record.url);
      if (direct) return direct;
    }
    if (record.video) {
      const nested = walk(record.video);
      if (nested) return nested;
    }
    for (const val of Object.values(record)) {
      const found = walk(val);
      if (found) return found;
    }
    return null;
  };
  return walk(payload);
}

export async function POST(req: NextRequest) {
  const start = Date.now();
  let rawBody: unknown;
  try {
    rawBody = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid JSON request body.' }, { status: 400 });
  }
  if (!rawBody || typeof rawBody !== 'object' || Array.isArray(rawBody)) {
    return NextResponse.json({ ok: false, error: 'Request body must be a JSON object.' }, { status: 400 });
  }

  try {
    const body = rawBody as { modelId?: unknown; prompt?: unknown };
    const prompt = typeof body.prompt === 'string' ? body.prompt.trim().slice(0, 420) : '';
    if (!prompt) {
      return NextResponse.json({ ok: false, error: 'Prompt is required.' }, { status: 400 });
    }

    const modelId = typeof body.modelId === 'string' ? body.modelId : 'ltx-2.5';
    const spec = ALLOWED_VIDEO_SPACES[modelId] || ALLOWED_VIDEO_SPACES['ltx-2.5'];

    const health = await pingHfSpace(spec.spaceId);
    if (!health.reachable) {
      recordBiFrostEvent({
        backend: 'zero-key-cloud',
        provider: `HF Space · ${spec.spaceId}`,
        model: modelId,
        latencyMs: Date.now() - start,
        status: 'fallback',
        detail: `Space stage ${health.stage}; switching to keyframe interpolation`,
      });
      return NextResponse.json({
        ok: false,
        spaceId: spec.spaceId,
        stage: health.stage,
        fallbackRecommended: true,
        error: `HF Space ${spec.spaceId} is currently ${health.stage}. Falling back to free local interpolation.`,
      });
    }

    let lastError = 'No Gradio video endpoint responded.';
    for (const ep of spec.endpoints) {
      const call = await callHfGradioZeroKey({
        spaceId: spec.spaceId,
        endpoint: ep,
        data: spec.buildArgs(prompt),
        timeoutMs: 16000,
      });
      if (call.ok) {
        const videoUrl = extractSafeVideoUrl(call.data);
        if (videoUrl) {
          recordBiFrostEvent({
            backend: 'zero-key-cloud',
            provider: `HF Gradio · ${spec.spaceId}`,
            model: modelId,
            latencyMs: Date.now() - start,
            status: 'ok',
            detail: `Returned real video clip from ${ep}`,
          });
          return NextResponse.json({
            ok: true,
            videoUrl,
            spaceId: spec.spaceId,
            endpoint: ep,
            stage: health.stage,
            provider: `Hugging Face Space (${spec.spaceId})`,
          });
        }
        lastError = `HF Space ${spec.spaceId} (${ep}) returned no direct video URL.`;
      } else {
        lastError = call.error;
      }
    }

    recordBiFrostEvent({
      backend: 'zero-key-cloud',
      provider: `HF Space · ${spec.spaceId}`,
      model: modelId,
      latencyMs: Date.now() - start,
      status: 'fallback',
      detail: lastError,
    });

    return NextResponse.json({
      ok: false,
      spaceId: spec.spaceId,
      stage: health.stage,
      fallbackRecommended: true,
      error: `${lastError} Falling back to dual-keyframe interpolation.`,
    });
  } catch (err: unknown) {
    return NextResponse.json(
      {
        ok: false,
        fallbackRecommended: true,
        error: err instanceof Error ? err.message : 'HF Gradio request failed.',
      },
      { status: 502 }
    );
  }
}
