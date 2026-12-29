import crypto from 'crypto';
import {
  generateTextViaAdapter,
  getBiFrostSnapshot,
  recordBiFrostEvent,
  validatePublicOrConfiguredHttpUrl,
} from './providerAdapter';
import { fetchLiveHfHub, pingHfSpace } from './openWeightServer';
import { OPEN_WEIGHT_MODELS, type OpenWeightCategory } from './openWeightCatalog';
import {
  cleanDiffusionPrompt,
  fetchPollinationsImageWithFallback,
  selectModelFallbackChain,
} from './pollinations';
import {
  CAMERA_MOTION_PRESETS,
  LUT_GRADE_PRESETS,
  PROVIDER_REGISTRY,
  VIDEO_ENGINE_REGISTRY,
  VIDEO_WORKFLOW_REGISTRY,
  getFullRegistrySummary,
} from './videoPipelineRegistry';

export interface McpToolSpec {
  name: string;
  description: string;
  category: 'osint' | 'bifrost' | 'genai' | 'video' | 'registry';
  requiredScope: 'mcp:read' | 'mcp:execute' | 'osint:read' | 'ai:generate';
  defaultArgs?: Record<string, unknown>;
  inputSchema: Record<string, unknown>;
}

export const MCP_TOOLS: McpToolSpec[] = [
  {
    name: 'osint_huggingface_search',
    description: 'Search live public Hugging Face open-weight models and free Gradio Spaces.',
    category: 'osint',
    requiredScope: 'osint:read',
    inputSchema: {
      type: 'object',
      properties: {
        category: { type: 'string', enum: ['text', 'image', 'video', 'audio'] },
        query: { type: 'string' },
      },
    },
  },
  {
    name: 'osint_wikimedia_summary',
    description: 'Fetch grounded factual summary from public Wikipedia/Wikimedia API.',
    category: 'osint',
    requiredScope: 'osint:read',
    inputSchema: {
      type: 'object',
      required: ['query'],
      properties: { query: { type: 'string' } },
    },
  },
  {
    name: 'osint_github_search',
    description: 'Discover open-source AI repositories and weights metadata via public GitHub API.',
    category: 'osint',
    requiredScope: 'osint:read',
    inputSchema: {
      type: 'object',
      required: ['query'],
      properties: { query: { type: 'string' } },
    },
  },
  {
    name: 'osint_arxiv_search',
    description: 'Search recent open research papers on arXiv (no API key required).',
    category: 'osint',
    requiredScope: 'osint:read',
    inputSchema: {
      type: 'object',
      required: ['query'],
      properties: { query: { type: 'string' } },
    },
  },
  {
    name: 'osint_url_metadata',
    description: 'Extract title, description, and headers from a public HTTP(S) URL safely.',
    category: 'osint',
    requiredScope: 'osint:read',
    inputSchema: {
      type: 'object',
      required: ['url'],
      properties: { url: { type: 'string' } },
    },
  },
  {
    name: 'bifrost_status',
    description: 'Inspect BiFrost multi-provider adapter priority, latency log, and active streams.',
    category: 'bifrost',
    requiredScope: 'mcp:read',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'ai_generate_prompt',
    description: 'Run prompt expansion through the Zero-Key -> Self-Hosted -> Local Provider Adapter.',
    category: 'genai',
    requiredScope: 'ai:generate',
    defaultArgs: { prompt: 'Rainy street tram at blue hour, wet cobblestone reflections' },
    inputSchema: {
      type: 'object',
      required: ['prompt'],
      properties: {
        prompt: { type: 'string' },
        modelId: { type: 'string' },
      },
    },
  },
  {
    name: 'osint_hn_search',
    description: 'Search Hacker News public Algolia API for open-weight AI and video releases.',
    category: 'osint',
    requiredScope: 'osint:read',
    defaultArgs: { query: 'Wan 2.2 OR LTX-Video' },
    inputSchema: {
      type: 'object',
      required: ['query'],
      properties: { query: { type: 'string' } },
    },
  },
  {
    name: 'osint_reddit_public',
    description: 'Fetch top public Reddit posts (e.g. LocalLLaMA, StableDiffusion) without API keys.',
    category: 'osint',
    requiredScope: 'osint:read',
    defaultArgs: { query: 'open source video model', subreddit: 'StableDiffusion' },
    inputSchema: {
      type: 'object',
      required: ['query'],
      properties: {
        query: { type: 'string' },
        subreddit: { type: 'string' },
      },
    },
  },
  {
    name: 'video_engine_registry',
    description: 'List all free open-weight AI video engines, HF Spaces, VRAM targets, and licenses.',
    category: 'video',
    requiredScope: 'mcp:read',
    defaultArgs: { mode: 'T2V' },
    inputSchema: {
      type: 'object',
      properties: {
        mode: { type: 'string', enum: ['T2V', 'I2V', 'Extend', 'Keyframe'] },
      },
    },
  },
  {
    name: 'video_hf_space_health',
    description: 'Probe live runtime status of a free Hugging Face Gradio Space (e.g. Wan-AI/Wan2.1).',
    category: 'video',
    requiredScope: 'osint:read',
    defaultArgs: { spaceId: 'Wan-AI/Wan2.1' },
    inputSchema: {
      type: 'object',
      required: ['spaceId'],
      properties: { spaceId: { type: 'string' } },
    },
  },
  {
    name: 'video_prompt_director',
    description: 'Build a cinema-grade video prompt with lens, lighting, motion, and negative prompt.',
    category: 'video',
    requiredScope: 'ai:generate',
    defaultArgs: {
      concept: 'Solar sailboat gliding across calm twilight ocean',
      engineId: 'wan-2.2',
      cameraId: 'dynamic-push',
      lutId: 'kodak-2383',
    },
    inputSchema: {
      type: 'object',
      required: ['concept'],
      properties: {
        concept: { type: 'string' },
        engineId: { type: 'string' },
        cameraId: { type: 'string' },
        lutId: { type: 'string' },
      },
    },
  },
  {
    name: 'video_storyboard_planner',
    description: 'Break any idea into a 3-scene free AI video shotlist with transitions and timing.',
    category: 'video',
    requiredScope: 'ai:generate',
    defaultArgs: {
      topic: 'Short documentary teaser about deep-sea bioluminescence',
      scenesCount: 3,
    },
    inputSchema: {
      type: 'object',
      required: ['topic'],
      properties: {
        topic: { type: 'string' },
        scenesCount: { type: 'number' },
      },
    },
  },
  {
    name: 'video_generate_keyframes',
    description: 'Generate real zero-key AI video opening & climax keyframes via open diffusion fallback.',
    category: 'video',
    requiredScope: 'ai:generate',
    defaultArgs: {
      prompt: 'Nordic lighthouse in storm fog, sweeping beam over dark waves, 35mm cinema',
      modelId: 'wan-2.2',
      aspectRatio: '16:9',
    },
    inputSchema: {
      type: 'object',
      required: ['prompt'],
      properties: {
        prompt: { type: 'string' },
        modelId: { type: 'string' },
        aspectRatio: { type: 'string', enum: ['16:9', '9:16'] },
      },
    },
  },
  {
    name: 'pipeline_registry_snapshot',
    description: 'Return counts and catalogs across tools, video engines, models, providers, and workflows.',
    category: 'registry',
    requiredScope: 'mcp:read',
    defaultArgs: {},
    inputSchema: { type: 'object', properties: {} },
  },
];

export interface WebhookSubscription {
  id: string;
  ownerId: string;
  targetUrl: string;
  secretPrefix: string;
  secret: string;
  events: string[];
  createdAt: string;
  lastStatus?: string;
}

const globalForWebhooks = globalThis as unknown as {
  __v10Webhooks?: Map<string, WebhookSubscription>;
};

const webhooks = (globalForWebhooks.__v10Webhooks ??= new Map<string, WebhookSubscription>());

export function registerWebhook(params: {
  ownerId: string;
  targetUrl: string;
  events?: string[];
}): { ok: true; webhook: Omit<WebhookSubscription, 'secret'>; signingSecret: string } | { ok: false; error: string } {
  const urlCheck = validatePublicOrConfiguredHttpUrl(params.targetUrl);
  if (!urlCheck.ok) return { ok: false, error: urlCheck.error };

  const signingSecret = `whsec_${crypto.randomBytes(20).toString('hex')}`;
  const sub: WebhookSubscription = {
    id: `wh_${crypto.randomBytes(6).toString('hex')}`,
    ownerId: params.ownerId,
    targetUrl: urlCheck.url.toString(),
    secretPrefix: `${signingSecret.slice(0, 12)}…`,
    secret: signingSecret,
    events: params.events?.length ? params.events : ['mcp.tool.executed', 'bifrost.event'],
    createdAt: new Date().toISOString(),
  };
  webhooks.set(sub.id, sub);
  const { secret: _omit, ...publicView } = sub;
  void _omit;
  return { ok: true, webhook: publicView, signingSecret };
}

export function listWebhooksForOwner(ownerId: string): Array<Omit<WebhookSubscription, 'secret'>> {
  return Array.from(webhooks.values())
    .filter((w) => w.ownerId === ownerId)
    .map(({ secret: _omit, ...rest }) => {
      void _omit;
      return rest;
    });
}

export function deleteWebhook(ownerId: string, webhookId: string): boolean {
  const w = webhooks.get(webhookId);
  if (!w || w.ownerId !== ownerId) return false;
  webhooks.delete(webhookId);
  return true;
}

export async function dispatchSignedWebhook(
  ownerId: string,
  eventName: string,
  payload: Record<string, unknown>
): Promise<Array<{ id: string; status: string; signature: string }>> {
  const results: Array<{ id: string; status: string; signature: string }> = [];
  const targets = Array.from(webhooks.values()).filter((w) => w.ownerId === ownerId);

  for (const target of targets) {
    const bodyStr = JSON.stringify({
      event: eventName,
      timestamp: new Date().toISOString(),
      data: payload,
    });
    const signature = crypto
      .createHmac('sha256', target.secret)
      .update(bodyStr)
      .digest('hex');

    const check = validatePublicOrConfiguredHttpUrl(target.targetUrl);
    if (!check.ok) {
      target.lastStatus = 'blocked-url';
      results.push({ id: target.id, status: 'blocked-url', signature });
      continue;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      const res = await fetch(check.url.toString(), {
        method: 'POST',
        redirect: 'manual',
        headers: {
          'Content-Type': 'application/json',
          'X-Webhook-Signature-256': `sha256=${signature}`,
          'X-Webhook-Event': eventName,
        },
        signal: controller.signal,
        body: bodyStr,
      });
      target.lastStatus = `HTTP ${res.status}`;
      results.push({ id: target.id, status: target.lastStatus, signature });
    } catch {
      target.lastStatus = 'timeout/error';
      results.push({ id: target.id, status: 'timeout/error', signature });
    } finally {
      clearTimeout(timer);
    }
  }
  return results;
}

export async function executeMcpTool(
  name: string,
  args: Record<string, unknown>
): Promise<{ ok: true; data: unknown } | { ok: false; error: string }> {
  const start = Date.now();
  try {
    if (name === 'bifrost_status') {
      return { ok: true, data: getBiFrostSnapshot() };
    }

    if (name === 'osint_huggingface_search') {
      const cat = String(args.category || 'video') as OpenWeightCategory;
      const safeCat: OpenWeightCategory = ['text', 'image', 'video', 'audio'].includes(cat)
        ? cat
        : 'video';
      const data = await fetchLiveHfHub({
        category: safeCat,
        query: String(args.query || ''),
        limit: 5,
      });
      recordBiFrostEvent({
        backend: 'zero-key-cloud',
        provider: 'MCP · OSINT HF',
        model: safeCat,
        latencyMs: Date.now() - start,
        status: 'ok',
        detail: `Fetched ${data.models.length} models & ${data.spaces.length} Spaces`,
      });
      return { ok: true, data };
    }

    if (name === 'osint_wikimedia_summary') {
      const query = String(args.query || '').trim();
      if (!query) return { ok: false, error: 'query is required' };
      const res = await fetch(
        `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(query)}`,
        { headers: { Accept: 'application/json' }, cache: 'no-store' }
      );
      if (!res.ok) return { ok: false, error: `Wikipedia returned HTTP ${res.status}` };
      const json = (await res.json()) as {
        title?: string;
        extract?: string;
        content_urls?: { desktop?: { page?: string } };
      };
      return {
        ok: true,
        data: {
          title: json.title,
          summary: json.extract,
          url: json.content_urls?.desktop?.page,
        },
      };
    }

    if (name === 'osint_github_search') {
      const query = String(args.query || '').trim();
      if (!query) return { ok: false, error: 'query is required' };
      const res = await fetch(
        `https://api.github.com/search/repositories?q=${encodeURIComponent(query)}&per_page=5`,
        { headers: { Accept: 'application/vnd.github+json' }, cache: 'no-store' }
      );
      if (!res.ok) return { ok: false, error: `GitHub API returned HTTP ${res.status}` };
      const json = (await res.json()) as {
        items?: Array<{
          full_name: string;
          description?: string;
          stargazers_count?: number;
          html_url: string;
          language?: string;
        }>;
      };
      return {
        ok: true,
        data: (json.items || []).map((repo) => ({
          name: repo.full_name,
          description: repo.description,
          stars: repo.stargazers_count,
          language: repo.language,
          url: repo.html_url,
        })),
      };
    }

    if (name === 'osint_arxiv_search') {
      const query = String(args.query || '').trim();
      if (!query) return { ok: false, error: 'query is required' };
      const res = await fetch(
        `https://export.arxiv.org/api/query?search_query=all:${encodeURIComponent(query)}&start=0&max_results=5`,
        { cache: 'no-store' }
      );
      if (!res.ok) return { ok: false, error: `arXiv API returned HTTP ${res.status}` };
      const xml = await res.text();
      const entries = xml.match(/<entry>[\s\S]*?<\/entry>/g) || [];
      const papers = entries.map((entry) => {
        const title = entry.match(/<title>([\s\S]*?)<\/title>/)?.[1]?.replace(/\s+/g, ' ').trim();
        const id = entry.match(/<id>([\s\S]*?)<\/id>/)?.[1]?.trim();
        const summary = entry
          .match(/<summary>([\s\S]*?)<\/summary>/)?.[1]
          ?.replace(/\s+/g, ' ')
          .trim()
          .slice(0, 220);
        return { title, url: id, summary };
      });
      return { ok: true, data: papers };
    }

    if (name === 'osint_url_metadata') {
      const rawUrl = String(args.url || '').trim();
      const check = validatePublicOrConfiguredHttpUrl(rawUrl);
      if (!check.ok) return { ok: false, error: check.error };
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5000);
      try {
        const res = await fetch(check.url.toString(), {
          method: 'GET',
          signal: controller.signal,
          redirect: 'manual',
          headers: { Accept: 'text/html,application/json;q=0.9,*/*;q=0.5' },
        });
        const contentType = res.headers.get('content-type') || 'unknown';
        let title = '';
        let description = '';
        if (contentType.includes('text/html')) {
          const text = (await res.text()).slice(0, 25000);
          title = text.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]?.trim().slice(0, 160) || '';
          description =
            text
              .match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["']/i)?.[1]
              ?.trim()
              .slice(0, 260) || '';
        }
        return {
          ok: true,
          data: {
            url: check.url.toString(),
            status: res.status,
            contentType,
            title,
            description,
          },
        };
      } finally {
        clearTimeout(timer);
      }
    }

    if (name === 'ai_generate_prompt') {
      const prompt = String(args.prompt || '').trim();
      if (!prompt) return { ok: false, error: 'prompt is required' };
      const res = await generateTextViaAdapter({
        systemPrompt: 'Expand this brief into a vivid cinematic prompt under 75 words.',
        userPrompt: prompt,
        preferredModelId: args.modelId ? String(args.modelId) : undefined,
      });
      return { ok: true, data: res };
    }

    if (name === 'osint_hn_search') {
      const query = String(args.query || '').trim();
      if (!query) return { ok: false, error: 'query is required' };
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 6000);
      try {
        const res = await fetch(
          `https://hn.algolia.com/api/v1/search?query=${encodeURIComponent(query)}&hitsPerPage=6`,
          { signal: controller.signal, cache: 'no-store' }
        );
        if (!res.ok) return { ok: false, error: `Hacker News API returned HTTP ${res.status}` };
        const json = (await res.json()) as {
          hits?: Array<{
            title?: string;
            url?: string;
            objectID: string;
            points?: number;
            num_comments?: number;
            created_at?: string;
          }>;
        };
        return {
          ok: true,
          data: (json.hits || []).map((h) => ({
            title: h.title || 'Untitled discussion',
            url: h.url || `https://news.ycombinator.com/item?id=${h.objectID}`,
            points: h.points || 0,
            comments: h.num_comments || 0,
            createdAt: h.created_at,
          })),
        };
      } finally {
        clearTimeout(timer);
      }
    }

    if (name === 'osint_reddit_public') {
      const query = String(args.query || '').trim();
      if (!query) return { ok: false, error: 'query is required' };
      const rawSub = String(args.subreddit || 'StableDiffusion').replace(/[^a-zA-Z0-9_]/g, '').slice(0, 40) || 'StableDiffusion';
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 6000);
      try {
        const res = await fetch(
          `https://www.reddit.com/r/${encodeURIComponent(rawSub)}/search.json?q=${encodeURIComponent(query)}&restrict_sr=1&sort=top&limit=5`,
          {
            signal: controller.signal,
            headers: { Accept: 'application/json', 'User-Agent': 'OpenWeightStudioRegistry/1.0' },
            cache: 'no-store',
          }
        );
        if (!res.ok) return { ok: false, error: `Reddit public API returned HTTP ${res.status}` };
        const json = (await res.json()) as {
          data?: {
            children?: Array<{
              data: { title?: string; score?: number; num_comments?: number; permalink?: string };
            }>;
          };
        };
        return {
          ok: true,
          data: (json.data?.children || []).map((c) => ({
            title: c.data.title,
            score: c.data.score || 0,
            comments: c.data.num_comments || 0,
            url: c.data.permalink ? `https://www.reddit.com${c.data.permalink}` : undefined,
          })),
        };
      } finally {
        clearTimeout(timer);
      }
    }

    if (name === 'video_engine_registry') {
      const modeFilter = args.mode ? String(args.mode) : '';
      const engines = modeFilter
        ? VIDEO_ENGINE_REGISTRY.filter((e) => e.modes.includes(modeFilter as 'T2V' | 'I2V' | 'Extend' | 'Keyframe'))
        : VIDEO_ENGINE_REGISTRY;
      return { ok: true, data: { total: engines.length, engines } };
    }

    if (name === 'video_hf_space_health') {
      const spaceId = String(args.spaceId || '').trim();
      if (!spaceId) return { ok: false, error: 'spaceId is required' };
      const status = await pingHfSpace(spaceId);
      return { ok: true, data: status };
    }

    if (name === 'video_prompt_director') {
      const concept = String(args.concept || '').trim();
      if (!concept) return { ok: false, error: 'concept is required' };
      const engine = VIDEO_ENGINE_REGISTRY.find((e) => e.id === args.engineId) || VIDEO_ENGINE_REGISTRY[0];
      const camera = CAMERA_MOTION_PRESETS.find((c) => c.id === args.cameraId) || CAMERA_MOTION_PRESETS[0];
      const lut = LUT_GRADE_PRESETS.find((l) => l.id === args.lutId) || LUT_GRADE_PRESETS[0];
      const enhanced = await generateTextViaAdapter({
        systemPrompt:
          'You are a cinematography director. Write ONE vivid text-to-video prompt under 80 words incorporating camera movement, lens optics, and lighting. Plain text only.',
        userPrompt: `Concept: ${concept}\nEngine: ${engine.name}\nCamera: ${camera.promptCue}\nGrade: ${lut.promptCue}`,
      });
      return {
        ok: true,
        data: {
          engine: engine.id,
          camera: camera.label,
          lut: lut.label,
          prompt: enhanced.text,
          negativePrompt: 'blurry, flickering, watermark, deformed hands, jittery camera, low resolution, artifacts',
          backend: enhanced.backend,
          provider: enhanced.provider,
          latencyMs: enhanced.latencyMs,
        },
      };
    }

    if (name === 'video_storyboard_planner') {
      const topic = String(args.topic || '').trim();
      if (!topic) return { ok: false, error: 'topic is required' };
      const count = Math.min(Math.max(Number(args.scenesCount) || 3, 2), 5);
      const res = await generateTextViaAdapter({
        systemPrompt:
          `Plan exactly ${count} concise film scenes for the topic. Return plain text numbered lines: "1. Title | Camera move | 5s | Visual prompt".`,
        userPrompt: topic,
      });
      const fallbackScenes = Array.from({ length: count }, (_, idx) => ({
        index: idx + 1,
        title: `Beat ${idx + 1}: ${topic.slice(0, 28)}`,
        cameraMotion: CAMERA_MOTION_PRESETS[idx % CAMERA_MOTION_PRESETS.length].label,
        durationSec: 5,
        transition: idx === count - 1 ? 'Cut' : 'Cross Dissolve',
        visualPrompt: `${topic}, ${CAMERA_MOTION_PRESETS[idx % CAMERA_MOTION_PRESETS.length].promptCue}`,
      }));
      return {
        ok: true,
        data: {
          topic,
          scenesCount: count,
          planText: res.text,
          structuredScenes: fallbackScenes,
          provider: res.provider,
          latencyMs: res.latencyMs,
        },
      };
    }

    if (name === 'video_generate_keyframes') {
      const rawPrompt = String(args.prompt || '').trim();
      if (!rawPrompt) return { ok: false, error: 'prompt is required' };
      const ratio = args.aspectRatio === '9:16' ? '9:16' : '16:9';
      const w = ratio === '9:16' ? 540 : 960;
      const h = ratio === '9:16' ? 960 : 540;
      const modelId = String(args.modelId || 'wan-2.2');
      const chain = selectModelFallbackChain({ modelId });
      const baseSeed = Math.floor(100000 + Math.random() * 899999);
      const clean = cleanDiffusionPrompt(rawPrompt, 360);
      const [startOut, endOut] = await Promise.all([
        fetchPollinationsImageWithFallback({
          prompt: `${clean}, opening frame, crisp 35mm cinema lighting`,
          width: w,
          height: h,
          seed: baseSeed,
          models: chain,
          timeoutMs: 12000,
        }),
        fetchPollinationsImageWithFallback({
          prompt: `${clean}, climax frame, dynamic camera progression, atmospheric rim light`,
          width: w,
          height: h,
          seed: baseSeed + 41,
          models: chain,
          timeoutMs: 12000,
        }),
      ]);
      const keyframes = [startOut.imageUrl, endOut.imageUrl].filter(Boolean) as string[];
      return {
        ok: true,
        data: {
          modelId,
          aspectRatio: ratio,
          keyframeCount: keyframes.length,
          fallbackUsed:
            keyframes.length < 2 ||
            (startOut.imageUrl ? startOut.fallbackUsed : true) ||
            (endOut.imageUrl ? endOut.fallbackUsed : true),
          startUrl: startOut.imageUrl ? 'generated (data URL omitted from JSON log)' : '',
          endUrl: endOut.imageUrl ? 'generated (data URL omitted from JSON log)' : '',
          previewStart: startOut.imageUrl || '',
          provider: startOut.imageUrl ? startOut.provider : endOut.imageUrl ? endOut.provider : 'Local Motion Fallback',
        },
      };
    }

    if (name === 'pipeline_registry_snapshot') {
      return {
        ok: true,
        data: {
          summary: { ...getFullRegistrySummary(), mcpTools: MCP_TOOLS.length },
          tools: MCP_TOOLS.map((t) => ({ name: t.name, category: t.category, requiredScope: t.requiredScope })),
          videoEngines: VIDEO_ENGINE_REGISTRY.map((e) => ({ id: e.id, name: e.name, hfSpace: e.hfSpace, license: e.license })),
          providers: PROVIDER_REGISTRY.map((p) => ({ id: p.id, name: p.name, tier: p.tier })),
          workflows: VIDEO_WORKFLOW_REGISTRY.map((w) => ({ id: w.id, title: w.title, cost: w.cost })),
          modelCount: OPEN_WEIGHT_MODELS.length,
        },
      };
    }

    return { ok: false, error: `Unknown MCP tool: ${name}` };
  } catch (err: unknown) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'MCP tool execution failed.',
    };
  }
}
