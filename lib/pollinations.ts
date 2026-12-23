export interface PollinationsImageResult {
  imageUrl: string;
  modelUsed: string;
  attempts: number;
  fallbackUsed: boolean;
  provider: string;
  byteLength: number;
}

export interface PollinationsFailureResult {
  imageUrl: null;
  attempts: number;
  lastError: string;
}

export function cleanDiffusionPrompt(raw: string, maxLen: number = 420): string {
  const normalized = raw.replace(/[\r\n]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (normalized.length <= maxLen) return normalized;
  const sliced = normalized.slice(0, maxLen);
  const lastSpace = sliced.lastIndexOf(' ');
  return lastSpace > maxLen * 0.6 ? sliced.slice(0, lastSpace).trim() : sliced.trim();
}

export function selectModelFallbackChain(params: {
  mode?: string;
  checkpoint?: string;
  modelId?: string;
}): string[] {
  const mode = (params.mode || '').toLowerCase();
  const checkpoint = (params.checkpoint || '').toLowerCase();
  const modelId = (params.modelId || '').toLowerCase();

  if (mode === 'flick' || checkpoint.includes('anime') || checkpoint.includes('illustrious') || checkpoint.includes('pony')) {
    return ['flux-anime', 'flux', 'turbo'];
  }
  if (modelId === 'ltx-2.5' || modelId === 'mochi-1') {
    return ['turbo', 'flux'];
  }
  if (checkpoint.includes('photoreal') || checkpoint.includes('hyperreal') || modelId === 'minimax-h3' || modelId === 'wan-2.2') {
    return ['flux-realism', 'flux', 'turbo'];
  }
  return ['flux', 'turbo'];
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchSinglePollinationsAttempt(params: {
  prompt: string;
  width: number;
  height: number;
  seed: number;
  model: string;
  timeoutMs: number;
  safe?: boolean;
  enhance?: boolean;
}): Promise<{ ok: true; dataUrl: string; byteLength: number } | { ok: false; error: string; retryable: boolean }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), params.timeoutMs);

  try {
    const query = new URLSearchParams({
      width: String(params.width),
      height: String(params.height),
      seed: String(Math.abs(Math.floor(params.seed)) || 42),
      model: params.model,
      nologo: 'true',
      safe: params.safe ? 'true' : 'false',
    });
    if (params.enhance) {
      query.set('enhance', 'true');
    }

    const url = `https://image.pollinations.ai/prompt/${encodeURIComponent(params.prompt)}?${query.toString()}`;
    const res = await fetch(url, {
      method: 'GET',
      signal: controller.signal,
      headers: {
        Accept: 'image/webp,image/jpeg,image/png,image/*',
      },
      cache: 'no-store',
    });

    if (!res.ok) {
      const retryable = res.status === 429 || res.status >= 500 || res.status === 408;
      return { ok: false, error: `HTTP ${res.status} on ${params.model}`, retryable };
    }

    const contentType = (res.headers.get('content-type') || 'image/jpeg').split(';')[0].trim();
    if (!contentType.startsWith('image/')) {
      return { ok: false, error: `Unexpected content-type "${contentType}" from ${params.model}`, retryable: true };
    }

    const arrayBuffer = await res.arrayBuffer();
    if (arrayBuffer.byteLength < 1500) {
      return { ok: false, error: `Payload too small (${arrayBuffer.byteLength} bytes) from ${params.model}`, retryable: true };
    }

    // Reject accidental HTML/error bodies disguised with image headers
    const head = new Uint8Array(arrayBuffer.slice(0, 12));
    const headAscii = String.fromCharCode(...head).toLowerCase();
    if (headAscii.includes('<!doc') || headAscii.includes('<html') || headAscii.includes('{"err')) {
      return { ok: false, error: `Invalid image body returned by ${params.model}`, retryable: true };
    }

    const base64 = Buffer.from(arrayBuffer).toString('base64');
    return {
      ok: true,
      dataUrl: `data:${contentType};base64,${base64}`,
      byteLength: arrayBuffer.byteLength,
    };
  } catch (err: unknown) {
    const isAbort = err instanceof Error && err.name === 'AbortError';
    const message = isAbort
      ? `Timeout after ${Math.round(params.timeoutMs / 1000)}s on ${params.model}`
      : err instanceof Error
      ? err.message
      : `Network error on ${params.model}`;
    return { ok: false, error: message, retryable: true };
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchPollinationsImageWithFallback(options: {
  prompt: string;
  width: number;
  height: number;
  seed: number;
  models: string[];
  timeoutMs?: number;
  enhance?: boolean;
  safe?: boolean;
}): Promise<PollinationsImageResult | PollinationsFailureResult> {
  const models = options.models.length > 0 ? options.models : ['flux', 'turbo'];
  const baseTimeout = options.timeoutMs ?? 12000;
  let attempts = 0;
  let lastError = 'No diffusion models attempted.';

  for (let i = 0; i < models.length; i++) {
    const model = models[i];
    attempts += 1;

    // Slight seed offset on fallback models avoids hitting a stuck cached response
    const attemptSeed = i === 0 ? options.seed : options.seed + i * 17;
    // Slightly faster timeout on backup models so total request stays snappy
    const timeoutMs = i === 0 ? baseTimeout : Math.max(7000, baseTimeout - 2500);

    const outcome = await fetchSinglePollinationsAttempt({
      prompt: options.prompt,
      width: options.width,
      height: options.height,
      seed: attemptSeed,
      model,
      timeoutMs,
      enhance: options.enhance && i === 0,
      safe: options.safe,
    });

    if (outcome.ok) {
      return {
        imageUrl: outcome.dataUrl,
        modelUsed: model,
        attempts,
        fallbackUsed: i > 0,
        provider: `Pollinations ${model.toUpperCase()}${i > 0 ? ' (Fallback)' : ''}`,
        byteLength: outcome.byteLength,
      };
    }

    lastError = outcome.error;
    if (i < models.length - 1) {
      await sleep(250 + i * 250);
    }
  }

  return {
    imageUrl: null,
    attempts,
    lastError,
  };
}
