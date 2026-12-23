import { callOpenWeightChat } from './openWeightServer';
import {
  FREE_HOSTING_GUIDE,
  type AdapterBackendId,
  type BiFrostEvent,
  type FreeHostingOption,
} from './hostingGuide';

export { FREE_HOSTING_GUIDE, type AdapterBackendId, type BiFrostEvent, type FreeHostingOption };

export interface ProviderAdapterConfig {
  priority: AdapterBackendId[];
  ollamaBaseUrl: string;
  comfyUiBaseUrl: string;
}

const globalForBiFrost = globalThis as unknown as {
  __bifrostEvents?: BiFrostEvent[];
  __bifrostConfig?: ProviderAdapterConfig;
};

const events = (globalForBiFrost.__bifrostEvents ??= [
  {
    id: 'bf-init',
    timestamp: new Date().toISOString(),
    backend: 'zero-key-cloud',
    provider: 'BiFrost Zero-Key Router',
    model: 'qwen-coder / flux-realism',
    latencyMs: 0,
    status: 'ok',
    detail: 'Initialized adapter chain: Zero-Key -> Self-Hosted -> Local Fallback',
  },
]);

const adapterConfig: ProviderAdapterConfig = (globalForBiFrost.__bifrostConfig ??= {
  priority: ['zero-key-cloud', 'self-hosted-ollama', 'local-fallback'],
  ollamaBaseUrl: process.env.OLLAMA_BASE_URL || '',
  comfyUiBaseUrl: process.env.COMFYUI_BASE_URL || '',
});

const streamListeners = new Set<(event: BiFrostEvent) => void>();

export function subscribeBiFrostEvents(listener: (event: BiFrostEvent) => void): () => void {
  streamListeners.add(listener);
  return () => streamListeners.delete(listener);
}

export function recordBiFrostEvent(entry: Omit<BiFrostEvent, 'id' | 'timestamp'>): BiFrostEvent {
  const full: BiFrostEvent = {
    ...entry,
    id: `bf-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: new Date().toISOString(),
  };
  events.unshift(full);
  if (events.length > 60) events.length = 60;
  for (const listener of streamListeners) {
    try {
      listener(full);
    } catch {
      // ignore disconnected listener
    }
  }
  return full;
}

export function getBiFrostSnapshot() {
  return {
    config: adapterConfig,
    events: events.slice(0, 30),
    activeListeners: streamListeners.size,
  };
}

export function updateAdapterConfig(patch: {
  ollamaBaseUrl?: string;
  comfyUiBaseUrl?: string;
  priority?: AdapterBackendId[];
}): { ok: true; config: ProviderAdapterConfig } | { ok: false; error: string } {
  const allowedBackends: AdapterBackendId[] = [
    'zero-key-cloud',
    'self-hosted-ollama',
    'local-fallback',
  ];

  const sanitizeBackendUrl = (raw: string): { ok: true; value: string } | { ok: false; error: string } => {
    const trimmed = raw.trim();
    if (!trimmed) return { ok: true, value: '' };
    const check = validatePublicOrConfiguredHttpUrl(trimmed, { allowPrivateConfigured: false });
    if (!check.ok) {
      return {
        ok: false,
        error: `${check.error} For private LAN/localhost servers, expose a secure HTTPS tunnel (e.g. Cloudflare Tunnel) or keep remote testing browser-side.`,
      };
    }
    return { ok: true, value: check.url.origin };
  };

  if (patch.ollamaBaseUrl !== undefined) {
    const res = sanitizeBackendUrl(patch.ollamaBaseUrl);
    if (!res.ok) return res;
    adapterConfig.ollamaBaseUrl = res.value;
  }

  if (patch.comfyUiBaseUrl !== undefined) {
    const res = sanitizeBackendUrl(patch.comfyUiBaseUrl);
    if (!res.ok) return res;
    adapterConfig.comfyUiBaseUrl = res.value;
  }

  if (Array.isArray(patch.priority)) {
    const valid = patch.priority.filter((id) => allowedBackends.includes(id));
    if (valid.length > 0) {
      adapterConfig.priority = Array.from(new Set(valid));
    }
  }

  recordBiFrostEvent({
    backend: 'self-hosted-ollama',
    provider: 'BiFrost Config',
    model: 'adapter-chain',
    latencyMs: 0,
    status: 'ok',
    detail: `Updated priority: ${adapterConfig.priority.join(' -> ')}`,
  });

  return { ok: true, config: adapterConfig };
}

export function validatePublicOrConfiguredHttpUrl(
  rawUrl: string,
  options?: { allowPrivateConfigured?: boolean }
): { ok: true; url: URL } | { ok: false; error: string } {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return { ok: false, error: 'Only http:// and https:// URLs are allowed.' };
    }
    const host = parsed.hostname.toLowerCase();
    if (!options?.allowPrivateConfigured) {
      const cleanHost = host.replace(/^\[|\]$/g, '');
      if (
        cleanHost === 'localhost' ||
        cleanHost === '127.0.0.1' ||
        cleanHost === '0.0.0.0' ||
        cleanHost === '::1' ||
        cleanHost === '::' ||
        cleanHost.startsWith('169.254.') ||
        cleanHost.startsWith('10.') ||
        cleanHost.startsWith('192.168.') ||
        cleanHost.startsWith('fc') ||
        cleanHost.startsWith('fd') ||
        cleanHost.startsWith('fe80:') ||
        /^172\.(1[6-9]|2\d|3[0-1])\./.test(cleanHost) ||
        cleanHost.endsWith('.internal') ||
        cleanHost.endsWith('.local')
      ) {
        return { ok: false, error: 'Private, loopback, and metadata addresses are blocked.' };
      }
    }
    return { ok: true, url: parsed };
  } catch {
    return { ok: false, error: 'Malformed URL.' };
  }
}

export async function generateTextViaAdapter(options: {
  systemPrompt: string;
  userPrompt: string;
  preferredModelId?: string;
}): Promise<{ text: string; backend: AdapterBackendId; provider: string; latencyMs: number }> {
  const start = Date.now();

  for (const backend of adapterConfig.priority) {
    if (backend === 'zero-key-cloud') {
      try {
        const res = await callOpenWeightChat({
          systemPrompt: options.systemPrompt,
          userPrompt: options.userPrompt,
          preferredModelId: options.preferredModelId,
          timeoutMs: 12000,
        });
        const latencyMs = Date.now() - start;
        recordBiFrostEvent({
          backend,
          provider: res.provider,
          model: res.modelUsed,
          latencyMs,
          status: 'ok',
          detail: 'Text routed via Zero-Key Open-Weight endpoint',
        });
        return { text: res.text, backend, provider: res.provider, latencyMs };
      } catch (err) {
        recordBiFrostEvent({
          backend,
          provider: 'Zero-Key Cloud',
          model: options.preferredModelId || 'qwen-2.5',
          latencyMs: Date.now() - start,
          status: 'fallback',
          detail: err instanceof Error ? err.message : 'Failover triggered',
        });
      }
    }

    if (backend === 'self-hosted-ollama' && adapterConfig.ollamaBaseUrl) {
      const check = validatePublicOrConfiguredHttpUrl(adapterConfig.ollamaBaseUrl, {
        allowPrivateConfigured: false,
      });
      if (check.ok) {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 8000);
        try {
          const ollamaRes = await fetch(`${check.url.origin}/api/generate`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            signal: controller.signal,
            body: JSON.stringify({
              model: 'qwen2.5:7b',
              prompt: `${options.systemPrompt}\n\n${options.userPrompt}`,
              stream: false,
            }),
          });
          if (ollamaRes.ok) {
            const data = (await ollamaRes.json()) as { response?: string };
            if (data.response?.trim()) {
              const latencyMs = Date.now() - start;
              recordBiFrostEvent({
                backend,
                provider: 'Self-Hosted Ollama',
                model: 'qwen2.5:7b',
                latencyMs,
                status: 'ok',
                detail: 'Completed on self-hosted backend',
              });
              return {
                text: data.response.trim(),
                backend,
                provider: 'Self-Hosted Ollama',
                latencyMs,
              };
            }
          }
        } catch {
          // continue to next adapter backend
        } finally {
          clearTimeout(timer);
        }
      }
    }
  }

  const latencyMs = Date.now() - start;
  const fallbackText = `Structured creative brief for: ${options.userPrompt.slice(0, 140)} — 35mm anamorphic optics, volumetric rim lighting, atmospheric depth, smooth dolly push-in.`;
  recordBiFrostEvent({
    backend: 'local-fallback',
    provider: 'Local Deterministic Adapter',
    model: 'local-prompt-v1',
    latencyMs,
    status: 'fallback',
    detail: 'All remote/self-hosted adapters unavailable; served deterministic local output',
  });
  return {
    text: fallbackText,
    backend: 'local-fallback',
    provider: 'Local Deterministic Adapter',
    latencyMs,
  };
}

export async function probeBackendConnection(
  target: 'ollama' | 'comfyui',
  overrideUrl?: string
): Promise<{
  ok: boolean;
  target: 'ollama' | 'comfyui';
  latencyMs: number;
  detail: string;
  modelsCount?: number;
}> {
  const start = Date.now();
  const rawUrl = (
    overrideUrl !== undefined
      ? overrideUrl
      : target === 'ollama'
      ? adapterConfig.ollamaBaseUrl
      : adapterConfig.comfyUiBaseUrl
  ).trim();

  if (!rawUrl) {
    return {
      ok: false,
      target,
      latencyMs: 0,
      detail: `No ${target === 'ollama' ? 'Ollama' : 'ComfyUI'} URL configured.`,
    };
  }

  const check = validatePublicOrConfiguredHttpUrl(rawUrl, { allowPrivateConfigured: false });
  if (!check.ok) {
    return { ok: false, target, latencyMs: 0, detail: check.error };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6000);
  try {
    const endpoint = target === 'ollama' ? '/api/tags' : '/system_stats';
    const res = await fetch(`${check.url.origin}${endpoint}`, {
      method: 'GET',
      signal: controller.signal,
    });
    const latencyMs = Date.now() - start;
    if (!res.ok) {
      return {
        ok: false,
        target,
        latencyMs,
        detail: `${target === 'ollama' ? 'Ollama' : 'ComfyUI'} returned HTTP ${res.status}.`,
      };
    }
    const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    let modelsCount: number | undefined;
    if (target === 'ollama' && Array.isArray(json.models)) {
      modelsCount = json.models.length;
    }
    const detail =
      target === 'ollama'
        ? `Connected (${modelsCount ?? 0} models available)`
        : 'Connected to ComfyUI server';

    recordBiFrostEvent({
      backend: 'self-hosted-ollama',
      provider: target === 'ollama' ? 'Ollama Probe' : 'ComfyUI Probe',
      model: target,
      latencyMs,
      status: 'ok',
      detail,
    });

    return { ok: true, target, latencyMs, detail, modelsCount };
  } catch (err: unknown) {
    const latencyMs = Date.now() - start;
    const msg = err instanceof Error ? err.message : 'Connection failed.';
    recordBiFrostEvent({
      backend: 'self-hosted-ollama',
      provider: target === 'ollama' ? 'Ollama Probe' : 'ComfyUI Probe',
      model: target,
      latencyMs,
      status: 'fallback',
      detail: msg,
    });
    return { ok: false, target, latencyMs, detail: msg };
  } finally {
    clearTimeout(timer);
  }
}

export async function generateImageViaComfyUi(options: {
  prompt: string;
  negativePrompt?: string;
  width: number;
  height: number;
  seed: number;
  timeoutMs?: number;
}): Promise<{ ok: true; imageUrl: string; provider: string; latencyMs: number } | { ok: false; reason: string }> {
  const rawBase = adapterConfig.comfyUiBaseUrl.trim();
  if (!rawBase) return { ok: false, reason: 'ComfyUI not configured.' };

  const check = validatePublicOrConfiguredHttpUrl(rawBase, { allowPrivateConfigured: false });
  if (!check.ok) return { ok: false, reason: check.error };

  const origin = check.url.origin;
  const start = Date.now();
  const timeoutMs = Math.min(options.timeoutMs ?? 12000, 18000);
  const w = Math.max(256, Math.min(1280, Math.round(options.width / 8) * 8));
  const h = Math.max(256, Math.min(1280, Math.round(options.height / 8) * 8));

  // Minimal standard ComfyUI text-to-image graph (compatible with SDXL / Flux-derived checkpoints)
  const workflow = {
    '3': {
      class_type: 'KSampler',
      inputs: {
        seed: Math.abs(Math.floor(options.seed || 42)),
        steps: 18,
        cfg: 6.5,
        sampler_name: 'euler',
        scheduler: 'normal',
        denoise: 1,
        model: ['4', 0],
        positive: ['6', 0],
        negative: ['7', 0],
        latent_image: ['5', 0],
      },
    },
    '4': {
      class_type: 'CheckpointLoaderSimple',
      inputs: { ckpt_name: 'sd_xl_base_1.0.safetensors' },
    },
    '5': {
      class_type: 'EmptyLatentImage',
      inputs: { width: w, height: h, batch_size: 1 },
    },
    '6': {
      class_type: 'CLIPTextEncode',
      inputs: { text: options.prompt, clip: ['4', 1] },
    },
    '7': {
      class_type: 'CLIPTextEncode',
      inputs: { text: options.negativePrompt || 'blurry, low quality, watermark', clip: ['4', 1] },
    },
    '8': {
      class_type: 'VAEDecode',
      inputs: { samples: ['3', 0], vae: ['4', 2] },
    },
    '9': {
      class_type: 'SaveImage',
      inputs: { filename_prefix: 'aethercut', images: ['8', 0] },
    },
  };

  try {
    const queueRes = await fetch(`${origin}/prompt`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt: workflow }),
      signal: AbortSignal.timeout(5000),
    });
    if (!queueRes.ok) {
      return { ok: false, reason: `ComfyUI /prompt returned HTTP ${queueRes.status}` };
    }
    const queueJson = (await queueRes.json()) as { prompt_id?: string };
    const promptId = queueJson.prompt_id;
    if (!promptId || !/^[a-z0-9-]+$/i.test(promptId)) {
      return { ok: false, reason: 'ComfyUI returned invalid prompt_id.' };
    }

    const deadline = start + timeoutMs;
    while (Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, 1200));
      const histRes = await fetch(`${origin}/history/${encodeURIComponent(promptId)}`, {
        signal: AbortSignal.timeout(4000),
      });
      if (!histRes.ok) continue;
      const histJson = (await histRes.json()) as Record<
        string,
        { outputs?: Record<string, { images?: Array<{ filename: string; subfolder?: string; type?: string }> }> }
      >;
      const outputs = histJson[promptId]?.outputs;
      if (!outputs) continue;
      for (const out of Object.values(outputs)) {
        const img = out.images?.[0];
        if (!img?.filename) continue;
        const viewUrl = new URL(`${origin}/view`);
        viewUrl.searchParams.set('filename', img.filename);
        viewUrl.searchParams.set('subfolder', img.subfolder || '');
        viewUrl.searchParams.set('type', img.type || 'output');
        const imgRes = await fetch(viewUrl.toString(), { signal: AbortSignal.timeout(6000) });
        if (!imgRes.ok) continue;
        const contentType = imgRes.headers.get('content-type') || 'image/png';
        if (!contentType.startsWith('image/')) continue;
        const buf = Buffer.from(await imgRes.arrayBuffer());
        const latencyMs = Date.now() - start;
        recordBiFrostEvent({
          backend: 'self-hosted-ollama',
          provider: 'Self-Hosted ComfyUI',
          model: 'comfyui-workflow',
          latencyMs,
          status: 'ok',
          detail: 'Image generated via ComfyUI',
        });
        return {
          ok: true,
          imageUrl: `data:${contentType};base64,${buf.toString('base64')}`,
          provider: 'Self-Hosted ComfyUI',
          latencyMs,
        };
      }
    }
    return { ok: false, reason: 'ComfyUI generation timed out.' };
  } catch (err: unknown) {
    return { ok: false, reason: err instanceof Error ? err.message : 'ComfyUI request failed.' };
  }
}
