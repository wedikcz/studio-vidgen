import { NextRequest, NextResponse } from 'next/server';
import { callPollinationsJson, getGeminiClient, parseJsonObject } from '@/lib/geminiServer';
import { DIRECTOR_VIDEO_MODELS, DirectorVideoModelId } from '@/lib/directorTypes';

export interface OsintHubModel {
  id: string;
  name: string;
  downloads: number;
  likes: number;
  tags: string[];
  url: string;
  directorModelId?: DirectorVideoModelId;
  specialty: string;
  license: string;
}

export interface OsintVisualReference {
  title: string;
  imageUrl: string;
  thumbUrl: string;
  sourceUrl: string;
}

const CURATED_OPEN_HUB_MODELS: OsintHubModel[] = [
  {
    id: 'Wan-AI/Wan2.2-T2V-A14B',
    name: 'Wan 2.2 14B MoE',
    downloads: 642000,
    likes: 4180,
    tags: ['text-to-video', 'image-to-video', 'apache-2.0'],
    url: 'https://huggingface.co/Wan-AI',
    directorModelId: 'wan-2.2',
    specialty: 'Fluid human motion & long-horizon temporal coherence',
    license: 'Apache 2.0',
  },
  {
    id: 'Lightricks/LTX-Video',
    name: 'LTX-2.5 / LTX-Video',
    downloads: 518000,
    likes: 3290,
    tags: ['text-to-video', 'real-time', 'open-weights'],
    url: 'https://huggingface.co/Lightricks/LTX-Video',
    directorModelId: 'ltx-2.5',
    specialty: 'Ultra-fast real-time keyframe & 60fps sequence synthesis',
    license: 'Open Source',
  },
  {
    id: 'tencent/HunyuanVideo',
    name: 'HunyuanVideo 13B',
    downloads: 489000,
    likes: 3740,
    tags: ['text-to-video', '13B', 'cinema-lighting'],
    url: 'https://huggingface.co/tencent/HunyuanVideo',
    directorModelId: 'hunyuan-video',
    specialty: 'High dynamic range cinema lighting & physics fidelity',
    license: 'Tencent Open',
  },
  {
    id: 'THUDM/CogVideoX-5b',
    name: 'CogVideoX-5B / I2V',
    downloads: 412000,
    likes: 2890,
    tags: ['text-to-video', 'image-to-video', '3d-vae'],
    url: 'https://huggingface.co/THUDM/CogVideoX-5b',
    directorModelId: 'cogvideox-5b',
    specialty: 'Long-context narrative shots & smooth camera trajectories',
    license: 'Apache 2.0',
  },
  {
    id: 'genmo/mochi-1-preview',
    name: 'Mochi 1 Preview',
    downloads: 356000,
    likes: 2610,
    tags: ['text-to-video', 'asymm-dit', 'apache-2.0'],
    url: 'https://huggingface.co/genmo/mochi-1-preview',
    directorModelId: 'mochi-1',
    specialty: 'Photoreal human motion fidelity & cloth dynamics',
    license: 'Apache 2.0',
  },
  {
    id: 'Skywork/SkyReels-V2',
    name: 'SkyReels-V2 Director',
    downloads: 274000,
    likes: 1920,
    tags: ['text-to-video', 'storyboard', 'diffusion-forcing'],
    url: 'https://huggingface.co/Skywork',
    directorModelId: 'skyreels-v2',
    specialty: 'Multi-shot storyboard continuity & auto transitions',
    license: 'MIT / Open',
  },
  {
    id: 'MiniMaxAI/MiniMax-Video-01',
    name: 'MiniMax-H3 / Video-01',
    downloads: 298000,
    likes: 2350,
    tags: ['text-to-video', 'anamorphic', 'cinematic'],
    url: 'https://huggingface.co/MiniMaxAI',
    directorModelId: 'minimax-h3',
    specialty: 'Anamorphic lens depth & rich specular skin highlights',
    license: 'Open Access',
  },
];

function matchDirectorModel(repoId: string): DirectorVideoModelId | undefined {
  const lower = repoId.toLowerCase();
  if (lower.includes('wan')) return 'wan-2.2';
  if (lower.includes('ltx')) return 'ltx-2.5';
  if (lower.includes('hunyuan')) return 'hunyuan-video';
  if (lower.includes('cogvideo')) return 'cogvideox-5b';
  if (lower.includes('mochi')) return 'mochi-1';
  if (lower.includes('skyreels')) return 'skyreels-v2';
  if (lower.includes('minimax') || lower.includes('hailuo')) return 'minimax-h3';
  return undefined;
}

async function fetchLiveHuggingFaceModels(): Promise<{
  models: OsintHubModel[];
  source: 'huggingface-live' | 'open-hub-cache';
}> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 6500);

  try {
    const res = await fetch(
      'https://huggingface.co/api/models?pipeline_tag=text-to-video&sort=downloads&direction=-1&limit=10',
      {
        signal: controller.signal,
        headers: {
          Accept: 'application/json',
          'User-Agent': 'PornWorks-OpenVideo-OSINT/1.0',
        },
      }
    );

    if (!res.ok) {
      return { models: CURATED_OPEN_HUB_MODELS, source: 'open-hub-cache' };
    }

    const raw = (await res.json()) as Array<{
      id?: string;
      downloads?: number;
      likes?: number;
      tags?: string[];
    }>;

    if (!Array.isArray(raw) || raw.length === 0) {
      return { models: CURATED_OPEN_HUB_MODELS, source: 'open-hub-cache' };
    }

    const mapped: OsintHubModel[] = raw
      .filter((item) => Boolean(item.id))
      .slice(0, 8)
      .map((item) => {
        const id = item.id || 'open-video-model';
        const dirId = matchDirectorModel(id);
        const dirSpec = dirId
          ? DIRECTOR_VIDEO_MODELS.find((d) => d.id === dirId)
          : undefined;
        const licenseTag = (item.tags || []).find((t) => t.startsWith('license:'));

        return {
          id,
          name: id.split('/').pop() || id,
          downloads: item.downloads || 0,
          likes: item.likes || 0,
          tags: (item.tags || []).slice(0, 4),
          url: `https://huggingface.co/${id}`,
          directorModelId: dirId || 'wan-2.2',
          specialty:
            dirSpec?.specialty || 'Open-weights Hugging Face text-to-video checkpoint',
          license: licenseTag ? licenseTag.replace('license:', '') : 'Open Weights',
        };
      });

    return { models: mapped, source: 'huggingface-live' };
  } catch {
    return { models: CURATED_OPEN_HUB_MODELS, source: 'open-hub-cache' };
  } finally {
    clearTimeout(timeout);
  }
}

async function fetchWikipediaSummary(query: string): Promise<{
  title: string;
  extract: string;
  pageUrl: string;
} | null> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5500);

  try {
    const searchUrl = `https://en.wikipedia.org/w/api.php?action=opensearch&search=${encodeURIComponent(
      query
    )}&limit=1&format=json&origin=*`;
    const searchRes = await fetch(searchUrl, {
      signal: controller.signal,
      headers: { 'User-Agent': 'PornWorks-OpenVideo-OSINT/1.0' },
    });
    if (!searchRes.ok) return null;
    const searchJson = (await searchRes.json()) as [string, string[], string[], string[]];
    const topTitle = searchJson?.[1]?.[0];
    if (!topTitle) return null;

    const summaryRes = await fetch(
      `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(
        topTitle.replace(/ /g, '_')
      )}`,
      {
        signal: controller.signal,
        headers: { 'User-Agent': 'PornWorks-OpenVideo-OSINT/1.0' },
      }
    );
    if (!summaryRes.ok) return null;
    const summaryData = (await summaryRes.json()) as {
      title?: string;
      extract?: string;
      content_urls?: { desktop?: { page?: string } };
    };
    return {
      title: summaryData.title || topTitle,
      extract: summaryData.extract || '',
      pageUrl:
        summaryData.content_urls?.desktop?.page ||
        `https://en.wikipedia.org/wiki/${encodeURIComponent(topTitle.replace(/ /g, '_'))}`,
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

async function fetchWikimediaVisuals(query: string): Promise<OsintVisualReference[]> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5500);

  try {
    const url = `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(
      query
    )}&gsrnamespace=6&gsrlimit=6&prop=imageinfo&iiprop=url|mime&iiurlwidth=560&format=json&origin=*`;

    const res = await fetch(url, {
      signal: controller.signal,
      headers: { 'User-Agent': 'PornWorks-OpenVideo-OSINT/1.0' },
    });
    if (!res.ok) return [];

    const data = (await res.json()) as {
      query?: {
        pages?: Record<
          string,
          {
            title?: string;
            imageinfo?: Array<{
              url?: string;
              thumburl?: string;
              descriptionurl?: string;
              mime?: string;
            }>;
          }
        >;
      };
    };

    const pages = Object.values(data.query?.pages || {});
    const refs: OsintVisualReference[] = [];
    for (const p of pages) {
      const info = p.imageinfo?.[0];
      if (!info || !info.mime?.startsWith('image/') || info.mime.includes('svg')) continue;
      if (!info.thumburl && !info.url) continue;
      refs.push({
        title: (p.title || 'Wikimedia Reference').replace(/^File:/i, '').replace(/\.[^.]+$/, ''),
        imageUrl: info.url || info.thumburl || '',
        thumbUrl: info.thumburl || info.url || '',
        sourceUrl: info.descriptionurl || info.url || '',
      });
      if (refs.length >= 4) break;
    }
    return refs;
  } catch {
    return [];
  } finally {
    clearTimeout(timeout);
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { action = 'models', query = '', targetModel = 'wan-2.2' } = body;

    if (action === 'models') {
      const result = await fetchLiveHuggingFaceModels();
      return NextResponse.json(result);
    }

    if (action === 'scout') {
      const trimmed = String(query || '').trim();
      if (!trimmed) {
        return NextResponse.json(
          { error: 'Enter a location, era, aesthetic, or cinema subject to scout.' },
          { status: 400 }
        );
      }

      const [wiki, visuals] = await Promise.all([
        fetchWikipediaSummary(trimmed),
        fetchWikimediaVisuals(trimmed),
      ]);

      const contextSnippet = wiki?.extract
        ? `Wikipedia verified context (${wiki.title}): ${wiki.extract.slice(0, 500)}`
        : `Public visual topic: ${trimmed}`;

      const synthesisPrompt = `You are an OSINT Visual Scout & Cinematographer for free open-source AI video models (${targetModel}).
Topic: "${trimmed}"
${contextSnippet}
Wikimedia references found: ${visuals.map((v) => v.title).join(', ') || 'None'}

Return STRICT JSON with NO markdown:
{
  "cinematicPrompt": "detailed grounded prompt for Wan 2.2 / HunyuanVideo with real architectural/environmental details, lighting, and 35mm lens specs",
  "negativePrompt": "tailored artifact shield negative prompt",
  "lightingNotes": "concise lighting & atmospheric color note",
  "cameraPlan": "camera movement and framing plan",
  "recommendedModel": "wan-2.2",
  "recommendedLutId": "kodak-2383"
}`;

      let parsed: Record<string, string> = {};
      let providerUsed = 'Public OSINT + Deterministic Cinematographer';

      try {
        parsed = await callPollinationsJson<Record<string, string>>(
          'Output strict valid JSON only for open-source AI video cinematography.',
          synthesisPrompt,
          12000
        );
        providerUsed = 'Pollinations Free Open LLM + Public OSINT';
      } catch {
        if (process.env.GEMINI_API_KEY) {
          try {
            const ai = getGeminiClient();
            const res = await ai.models.generateContent({
              model: 'gemini-4-hydrogen',
              contents: synthesisPrompt,
              config: { temperature: 0.55 },
            });
            if (res.text) {
              parsed = parseJsonObject<Record<string, string>>(res.text);
              providerUsed = 'Gemini 4 Hydrogen + Public OSINT';
            }
          } catch {
            parsed = {};
          }
        }
      }

      const cinematicPrompt =
        parsed.cinematicPrompt ||
        `${trimmed}, grounded architectural realism, atmospheric depth, ${
          wiki?.title ? `inspired by ${wiki.title}, ` : ''
        }35mm anamorphic prime lens, soft directional rim lighting, volumetric mist, 60fps open-source video diffusion`;

      return NextResponse.json({
        query: trimmed,
        wiki,
        visuals,
        cinematicPrompt,
        negativePrompt:
          parsed.negativePrompt ||
          'blurry, low resolution, warped geometry, flicker, watermark, oversaturated, synthetic plastic look',
        lightingNotes:
          parsed.lightingNotes || 'Natural practical key light balanced with atmospheric rim separation',
        cameraPlan:
          parsed.cameraPlan || 'Smooth Cinematic Pan transitioning to Dynamic Push-In',
        recommendedModel: (parsed.recommendedModel as DirectorVideoModelId) || targetModel,
        recommendedLutId: parsed.recommendedLutId || 'kodak-2383',
        provider: providerUsed,
      });
    }

    return NextResponse.json({ error: 'Unknown OSINT action' }, { status: 400 });
  } catch (error) {
    console.error('OSINT research route error:', error);
    return NextResponse.json(
      { error: 'Failed to execute open-source OSINT query' },
      { status: 500 }
    );
  }
}
