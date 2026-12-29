import { OPEN_WEIGHT_MODELS, type OpenWeightCategory } from './openWeightCatalog';

export function parseJsonObject<T>(rawText: string): T {
  const trimmed = rawText.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  const first = candidate.indexOf('{');
  const last = candidate.lastIndexOf('}');
  const slice = first !== -1 && last > first ? candidate.slice(first, last + 1) : candidate;
  return JSON.parse(slice) as T;
}

export function resolveTextModelChain(preferredId?: string): string[] {
  const match = OPEN_WEIGHT_MODELS.find(
    (m) => m.category === 'text' && (m.id === preferredId || m.providerId === preferredId)
  );
  const ordered = [
    match?.providerId || 'qwen-coder',
    'openai',
    'mistral',
    'llama',
    'deepseek',
  ];
  return Array.from(new Set(ordered));
}

export async function callOpenWeightChat(options: {
  systemPrompt: string;
  userPrompt: string;
  preferredModelId?: string;
  jsonMode?: boolean;
  temperature?: number;
  timeoutMs?: number;
}): Promise<{ text: string; modelUsed: string; provider: string }> {
  const chain = resolveTextModelChain(options.preferredModelId);
  const timeoutMs = options.timeoutMs ?? 15000;
  let lastError = 'No zero-key open-weight LLM responded.';

  for (let i = 0; i < chain.length; i++) {
    const model = chain[i];
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), i === 0 ? timeoutMs : 10000);

    try {
      const bodyPayload: Record<string, unknown> = {
        model,
        messages: [
          { role: 'system', content: options.systemPrompt },
          { role: 'user', content: options.userPrompt },
        ],
        temperature: options.temperature ?? 0.65,
      };
      if (options.jsonMode) {
        bodyPayload.response_format = { type: 'json_object' };
      }

      const response = await fetch('https://text.pollinations.ai/openai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify(bodyPayload),
      });

      if (!response.ok) {
        lastError = `HTTP ${response.status} from ${model}`;
        continue;
      }

      const data = await response.json();
      const content: unknown = data?.choices?.[0]?.message?.content;
      if (typeof content === 'string' && content.trim()) {
        return {
          text: content.trim(),
          modelUsed: model,
          provider: `Zero-Key Open LLM (${model})`,
        };
      }
      lastError = `Empty response from ${model}`;
    } catch (err: unknown) {
      lastError = err instanceof Error ? err.message : `Timeout on ${model}`;
    } finally {
      clearTimeout(timer);
    }
  }

  throw new Error(lastError);
}

export async function callOpenWeightJson<T>(
  systemPrompt: string,
  userPrompt: string,
  options?: { preferredModelId?: string; timeoutMs?: number }
): Promise<{ data: T; provider: string; modelUsed: string }> {
  const result = await callOpenWeightChat({
    systemPrompt: `${systemPrompt}\nRespond with STRICT valid JSON only, no markdown fences.`,
    userPrompt,
    preferredModelId: options?.preferredModelId,
    jsonMode: true,
    timeoutMs: options?.timeoutMs ?? 15000,
  });

  const parsed = parseJsonObject<T>(result.text);
  return {
    data: parsed,
    provider: result.provider,
    modelUsed: result.modelUsed,
  };
}

export interface HfHubItem {
  id: string;
  title: string;
  kind: 'model' | 'space';
  category: OpenWeightCategory;
  likes: number;
  downloads?: number;
  sdk?: string;
  url: string;
  author: string;
  tags: string[];
  zeroKeyReady: boolean;
}

const CATEGORY_PIPELINE_MAP: Record<OpenWeightCategory, { pipeline: string; spaceQuery: string }> = {
  text: { pipeline: 'text-generation', spaceQuery: 'qwen OR deepseek OR llama' },
  image: { pipeline: 'text-to-image', spaceQuery: 'flux OR sdxl' },
  video: { pipeline: 'text-to-video', spaceQuery: 'wan OR ltx OR hunyuan OR cogvideo' },
  audio: { pipeline: 'text-to-speech', spaceQuery: 'kokoro OR f5-tts OR bark' },
};

export async function fetchLiveHfHub(options: {
  category: OpenWeightCategory;
  query?: string;
  limit?: number;
}): Promise<{
  models: HfHubItem[];
  spaces: HfHubItem[];
  source: 'huggingface-live' | 'open-hub-fallback';
}> {
  const limit = Math.min(Math.max(options.limit ?? 6, 3), 12);
  const cfg = CATEGORY_PIPELINE_MAP[options.category];
  const search = options.query?.trim();

  const modelsParams = new URLSearchParams({
    pipeline_tag: cfg.pipeline,
    sort: 'downloads',
    direction: '-1',
    limit: String(limit),
  });
  if (search) modelsParams.set('search', search);

  const spacesParams = new URLSearchParams({
    sort: 'likes',
    direction: '-1',
    limit: String(limit),
    search: search || cfg.spaceQuery.split(' OR ')[0],
  });

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 7500);

  try {
    const [modelsRes, spacesRes] = await Promise.all([
      fetch(`https://huggingface.co/api/models?${modelsParams.toString()}`, {
        signal: controller.signal,
        headers: { Accept: 'application/json' },
        cache: 'no-store',
      }),
      fetch(`https://huggingface.co/api/spaces?${spacesParams.toString()}`, {
        signal: controller.signal,
        headers: { Accept: 'application/json' },
        cache: 'no-store',
      }),
    ]);

    const modelsJson = modelsRes.ok ? ((await modelsRes.json()) as Array<Record<string, unknown>>) : [];
    const spacesJson = spacesRes.ok ? ((await spacesRes.json()) as Array<Record<string, unknown>>) : [];

    const models: HfHubItem[] = modelsJson
      .filter((item) => typeof item.id === 'string')
      .map((item) => {
        const id = String(item.id);
        return {
          id,
          title: id.split('/').pop() || id,
          kind: 'model',
          category: options.category,
          likes: Number(item.likes) || 0,
          downloads: Number(item.downloads) || 0,
          url: `https://huggingface.co/${id}`,
          author: id.split('/')[0] || 'huggingface',
          tags: Array.isArray(item.tags) ? item.tags.slice(0, 4).map(String) : [],
          zeroKeyReady: true,
        };
      });

    const spaces: HfHubItem[] = spacesJson
      .filter((item) => typeof item.id === 'string')
      .map((item) => {
        const id = String(item.id);
        const sdk = typeof item.sdk === 'string' ? item.sdk : 'gradio';
        return {
          id,
          title: id.split('/').pop() || id,
          kind: 'space',
          category: options.category,
          likes: Number(item.likes) || 0,
          sdk,
          url: `https://huggingface.co/spaces/${id}`,
          author: id.split('/')[0] || 'huggingface',
          tags: Array.isArray(item.tags) ? item.tags.slice(0, 4).map(String) : [],
          zeroKeyReady: sdk === 'gradio',
        };
      });

    if (models.length > 0 || spaces.length > 0) {
      return { models, spaces, source: 'huggingface-live' };
    }
  } catch {
    // Fall back to curated catalog below
  } finally {
    clearTimeout(timer);
  }

  const fallbackModels = OPEN_WEIGHT_MODELS.filter((m) => m.category === options.category).map(
    (m): HfHubItem => ({
      id: m.hfRepo,
      title: m.name,
      kind: 'model',
      category: m.category,
      likes: 0,
      url: `https://huggingface.co/${m.hfRepo}`,
      author: m.hfRepo.split('/')[0] || m.family,
      tags: [m.license, m.badge],
      zeroKeyReady: true,
    })
  );

  const fallbackSpaces = OPEN_WEIGHT_MODELS.filter(
    (m) => m.category === options.category && Boolean(m.hfSpace)
  ).map(
    (m): HfHubItem => ({
      id: m.hfSpace as string,
      title: `${m.name} Space`,
      kind: 'space',
      category: m.category,
      likes: 0,
      sdk: 'gradio',
      url: `https://huggingface.co/spaces/${m.hfSpace}`,
      author: (m.hfSpace as string).split('/')[0] || m.family,
      tags: ['gradio', 'zero-key'],
      zeroKeyReady: true,
    })
  );

  return {
    models: fallbackModels,
    spaces: fallbackSpaces,
    source: 'open-hub-fallback',
  };
}

export async function pingHfSpace(spaceId: string): Promise<{
  spaceId: string;
  reachable: boolean;
  stage: string;
  sdk: string;
  hostUrl: string;
}> {
  const cleanId = spaceId.trim().replace(/^https?:\/\/huggingface\.co\/spaces\//, '');
  const slug = cleanId.replace(/\//g, '-').replace(/_/g, '-').toLowerCase();
  const hostUrl = `https://${slug}.hf.space`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6000);
  try {
    const res = await fetch(`https://huggingface.co/api/spaces/${encodeURIComponent(cleanId).replace(/%2F/g, '/')}`, {
      signal: controller.signal,
      cache: 'no-store',
    });
    if (!res.ok) {
      return { spaceId: cleanId, reachable: false, stage: `HTTP_${res.status}`, sdk: 'unknown', hostUrl };
    }
    const json = (await res.json()) as {
      sdk?: string;
      runtime?: { stage?: string };
    };
    const stage = json.runtime?.stage || 'UNKNOWN';
    return {
      spaceId: cleanId,
      reachable: stage === 'RUNNING' || stage === 'RUNNING_BUILDING',
      stage,
      sdk: json.sdk || 'gradio',
      hostUrl,
    };
  } catch {
    return { spaceId: cleanId, reachable: false, stage: 'UNREACHABLE', sdk: 'unknown', hostUrl };
  } finally {
    clearTimeout(timer);
  }
}

export async function callHfGradioZeroKey(options: {
  spaceId: string;
  endpoint: string;
  data: unknown[];
  timeoutMs?: number;
}): Promise<{ ok: true; data: unknown; hostUrl: string } | { ok: false; error: string }> {
  const slug = options.spaceId.replace(/\//g, '-').replace(/_/g, '-').toLowerCase();
  const hostUrl = `https://${slug}.hf.space`;
  const timeoutMs = options.timeoutMs ?? 12000;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const cleanEndpoint = options.endpoint.replace(/^\/+/, '');
    const startRes = await fetch(`${hostUrl}/gradio_api/call/${cleanEndpoint}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({ data: options.data }),
    });

    if (!startRes.ok) {
      return { ok: false, error: `HF Space ${options.spaceId} returned HTTP ${startRes.status}` };
    }

    const startJson = (await startRes.json()) as { event_id?: string };
    if (!startJson.event_id) {
      return { ok: false, error: `HF Space ${options.spaceId} did not return event_id` };
    }

    const streamRes = await fetch(
      `${hostUrl}/gradio_api/call/${cleanEndpoint}/${startJson.event_id}`,
      {
        method: 'GET',
        signal: controller.signal,
        headers: { Accept: 'text/event-stream' },
      }
    );

    if (!streamRes.ok) {
      return { ok: false, error: `HF Space stream failed HTTP ${streamRes.status}` };
    }

    const rawSse = await streamRes.text();
    const lines = rawSse.split('\n');
    for (let i = 0; i < lines.length; i++) {
      if (lines[i].startsWith('event: complete')) {
        const dataLine = lines[i + 1];
        if (dataLine?.startsWith('data:')) {
          const parsed = JSON.parse(dataLine.slice(5).trim());
          return { ok: true, data: parsed, hostUrl };
        }
      }
      if (lines[i].startsWith('event: error')) {
        return { ok: false, error: `HF Space ${options.spaceId} reported queue/runtime error` };
      }
    }

    return { ok: false, error: `HF Space ${options.spaceId} stream ended without output` };
  } catch (err: unknown) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : `Failed to reach HF Space ${options.spaceId}`,
    };
  } finally {
    clearTimeout(timer);
  }
}
