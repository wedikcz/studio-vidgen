import { NextRequest } from 'next/server';
import {
  callOpenWeightJson,
  parseJsonObject,
  resolveTextModelChain,
} from '@/lib/openWeightServer';
import type { DirectorScriptProject, DirectorVideoModelId } from '@/lib/directorTypes';

interface IncomingMessage {
  role: 'user' | 'assistant';
  content: string;
}

interface DirectorApiPayload {
  reply?: string;
  projectTitle?: string;
  logline?: string;
  visualStyle?: string;
  soundtrackMood?: string;
  recommendedModel?: DirectorVideoModelId;
  aspectRatio?: '16:9' | '9:16';
  scenes?: Array<{
    sceneNumber?: number;
    title?: string;
    visualPrompt?: string;
    cameraMotion?: string;
    lighting?: string;
    audioCue?: string;
    durationSec?: number;
    modelId?: DirectorVideoModelId;
    transition?: 'Cut' | 'Cross Dissolve' | 'Whip Pan' | 'Match Cut';
  }>;
}

const VALID_MODELS: DirectorVideoModelId[] = [
  'wan-2.2',
  'ltx-2.5',
  'minimax-h3',
  'hunyuan-video',
  'cogvideox-5b',
  'mochi-1',
  'skyreels-v2',
];
const VALID_TRANSITIONS = ['Cut', 'Cross Dissolve', 'Whip Pan', 'Match Cut'] as const;

const SYSTEM_PROMPT = `You are an elite Executive AI Video Director working with open-weight models (Wan 2.2, LTX-2.5, HunyuanVideo, CogVideoX-5B, Mochi-1).
Return STRICT JSON with NO markdown:
{
  "reply": "concise director summary in the user's language",
  "projectTitle": "short evocative title",
  "logline": "1 sentence concept",
  "visualStyle": "lens, film stock, color palette",
  "soundtrackMood": "audio direction",
  "recommendedModel": "wan-2.2",
  "aspectRatio": "16:9",
  "scenes": [
    {
      "sceneNumber": 1,
      "title": "short scene name",
      "visualPrompt": "vivid cinematic prompt",
      "cameraMotion": "Dynamic Push-In",
      "lighting": "lighting setup",
      "audioCue": "sound cue",
      "durationSec": 5,
      "modelId": "wan-2.2",
      "transition": "Cross Dissolve"
    }
  ]
}
Keep 2 to 5 strong scenes with distinct camera motions and transitions.`;

function sanitizeProject(
  raw: DirectorApiPayload,
  currentProject?: DirectorScriptProject
): { reply: string; project: DirectorScriptProject } {
  const recommendedModel: DirectorVideoModelId = VALID_MODELS.includes(
    raw.recommendedModel as DirectorVideoModelId
  )
    ? (raw.recommendedModel as DirectorVideoModelId)
    : currentProject?.selectedModelId || 'wan-2.2';

  const aspectRatio: '16:9' | '9:16' =
    raw.aspectRatio === '9:16' ? '9:16' : currentProject?.aspectRatio || '16:9';

  const rawScenes = Array.isArray(raw.scenes) && raw.scenes.length > 0 ? raw.scenes : [];
  const baseStamp = Date.now();
  const scenes = rawScenes.slice(0, 6).map((scene, idx) => {
    const modelId: DirectorVideoModelId = VALID_MODELS.includes(
      scene.modelId as DirectorVideoModelId
    )
      ? (scene.modelId as DirectorVideoModelId)
      : recommendedModel;
    const transition = VALID_TRANSITIONS.includes(
      scene.transition as (typeof VALID_TRANSITIONS)[number]
    )
      ? (scene.transition as (typeof VALID_TRANSITIONS)[number])
      : idx === 0
      ? 'Cross Dissolve'
      : 'Cut';
    const durationSec =
      typeof scene.durationSec === 'number' && scene.durationSec >= 3 && scene.durationSec <= 12
        ? Math.round(scene.durationSec)
        : 5;
    return {
      id: `scene-${baseStamp}-${idx + 1}`,
      sceneNumber: idx + 1,
      title: (scene.title || `Scene ${idx + 1}`).trim(),
      visualPrompt: (scene.visualPrompt || 'Cinematic scene with volumetric rim lighting').trim(),
      cameraMotion: (scene.cameraMotion || 'Smooth Cinematic Pan').trim(),
      lighting: (scene.lighting || 'Volumetric Studio Rim Light').trim(),
      audioCue: (scene.audioCue || 'Ambient atmospheric synth').trim(),
      durationSec,
      modelId,
      transition,
      status: 'draft' as const,
      hue: idx % 6,
    };
  });

  const project: DirectorScriptProject = {
    id: currentProject?.id || `proj-${baseStamp}`,
    title: (raw.projectTitle || currentProject?.title || 'Untitled Director Cut').trim(),
    logline: (raw.logline || currentProject?.logline || 'Open-weight directed multi-scene cut.').trim(),
    visualStyle: (raw.visualStyle || currentProject?.visualStyle || '35mm Anamorphic Cinema').trim(),
    soundtrackMood: (
      raw.soundtrackMood ||
      currentProject?.soundtrackMood ||
      'Atmospheric Electronic Score'
    ).trim(),
    aspectRatio,
    resolution: currentProject?.resolution || '1080p',
    selectedModelId: recommendedModel,
    colorGrade: currentProject?.colorGrade,
    scenes: scenes.length > 0 ? scenes : currentProject?.scenes || [],
    updatedAt: new Date().toISOString(),
  };

  return {
    reply:
      (raw.reply || '').trim() ||
      `Structured ${project.scenes.length} scenes for "${project.title}" and synced live.`,
    project,
  };
}

function buildDeterministicFallback(
  userText: string,
  preferredVideoModel: DirectorVideoModelId,
  currentProject?: DirectorScriptProject
): DirectorApiPayload {
  const short = userText.trim().slice(0, 90);
  const title = short.length > 42 ? `${short.slice(0, 42).trim()}…` : short || 'Director Cut';
  return {
    reply: `Prepared a 3-scene storyboard using zero-key local planning for "${title}". You can refine any scene or re-run with another open-weight model anytime.`,
    projectTitle: title,
    logline: short || currentProject?.logline || 'Multi-scene cinematic sequence.',
    visualStyle: '35mm Anamorphic Cinema, soft contrast, atmospheric rim lighting',
    soundtrackMood: 'Deep ambient electronic pulse with subtle swells',
    recommendedModel: preferredVideoModel,
    aspectRatio: currentProject?.aspectRatio || '16:9',
    scenes: [
      {
        sceneNumber: 1,
        title: 'Establishing Frame',
        visualPrompt: `${short}, wide establishing shot, 24mm anamorphic lens, volumetric haze, dramatic rim lighting`,
        cameraMotion: 'Smooth Cinematic Pan',
        lighting: 'Volumetric Rim Backlight',
        audioCue: 'Rising ambient synth pad',
        durationSec: 5,
        modelId: preferredVideoModel,
        transition: 'Cross Dissolve',
      },
      {
        sceneNumber: 2,
        title: 'Hero Motion Beat',
        visualPrompt: `${short}, medium close-up, 50mm f/1.4 shallow depth of field, rich surface textures, kinetic camera energy`,
        cameraMotion: 'Dynamic Push-In',
        lighting: 'Soft Key & Neon Separation',
        audioCue: 'Rhythmic sub-bass pulse',
        durationSec: 6,
        modelId: preferredVideoModel,
        transition: 'Whip Pan',
      },
      {
        sceneNumber: 3,
        title: 'Closing Resolve',
        visualPrompt: `${short}, poetic final tableau, slow drift back, golden specular highlights, crisp 8k film grain`,
        cameraMotion: 'Orbit 360 Rotation',
        lighting: 'Warm Golden Hour Rim',
        audioCue: 'Reverb tail decay',
        durationSec: 5,
        modelId: preferredVideoModel,
        transition: 'Match Cut',
      },
    ],
  };
}

function encodeSseEvent(event: string, data: unknown): Uint8Array {
  return new TextEncoder().encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
}

export async function POST(req: NextRequest) {
  let rawBody: unknown;
  try {
    rawBody = await req.json();
  } catch {
    return new Response(JSON.stringify({ error: 'Invalid JSON request body.' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }
  if (!rawBody || typeof rawBody !== 'object' || Array.isArray(rawBody)) {
    return new Response(JSON.stringify({ error: 'Request body must be a JSON object.' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const body = rawBody as {
    messages?: unknown[];
    currentProject?: DirectorScriptProject;
    textModelId?: string;
    preferredVideoModelId?: DirectorVideoModelId;
  };

  const messages: IncomingMessage[] = (Array.isArray(body.messages) ? body.messages : [])
    .filter((m): m is Record<string, unknown> => Boolean(m && typeof m === 'object' && !Array.isArray(m)))
    .map((m) => ({
      role: m.role === 'assistant' ? ('assistant' as const) : ('user' as const),
      content: typeof m.content === 'string' ? m.content.trim() : '',
    }))
    .filter((m) => m.content.length > 0);

  if (messages.length === 0) {
    return new Response(JSON.stringify({ error: 'At least one message is required.' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const currentProject =
    body.currentProject && typeof body.currentProject === 'object' && !Array.isArray(body.currentProject)
      ? body.currentProject
      : undefined;
  const preferredVideoModel: DirectorVideoModelId = VALID_MODELS.includes(
    body.preferredVideoModelId as DirectorVideoModelId
  )
    ? (body.preferredVideoModelId as DirectorVideoModelId)
    : currentProject?.selectedModelId || 'wan-2.2';
  const modelChain = resolveTextModelChain(
    typeof body.textModelId === 'string' ? body.textModelId : undefined
  );
  const lastUserText =
    [...messages].reverse().find((m) => m.role === 'user')?.content || 'cinematic reel';

  const safeScenes = Array.isArray(currentProject?.scenes) ? currentProject.scenes : [];
  const contextSummary = currentProject
    ? `Current project: "${currentProject.title}" (${currentProject.aspectRatio}, ${currentProject.selectedModelId}). Scenes: ${safeScenes
        .map((s) => `#${s.sceneNumber} ${s.title}`)
        .join(', ')}`
    : 'New project';

  const transcript = messages
    .slice(-8)
    .map((m) => `${m.role.toUpperCase()}: ${m.content}`)
    .join('\n');

  const userPrompt = `${contextSummary}\n\nConversation:\n${transcript}`;

  const stream = new ReadableStream({
    async start(controller) {
      const send = (event: string, data: unknown) => {
        if (req.signal.aborted) return;
        try {
          controller.enqueue(encodeSseEvent(event, data));
        } catch {
          // client disconnected
        }
      };

      const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

      send('stage', { label: `Zero-key router connected (${modelChain[0]})`, status: 'active' });

      let rawPayload: DirectorApiPayload | null = null;
      let providerUsed = `Zero-Key Open LLM (${modelChain[0]})`;
      let streamedText = '';

      // Attempt true upstream SSE streaming from Pollinations OpenAI-compatible endpoint
      for (const model of modelChain.slice(0, 2)) {
        if (req.signal.aborted) break;
        const upstreamAbort = new AbortController();
        const abortListener = () => upstreamAbort.abort();
        req.signal.addEventListener('abort', abortListener, { once: true });
        const timeout = setTimeout(() => upstreamAbort.abort(), 16000);

        try {
          send('stage', { label: `Streaming live tokens from ${model}…`, status: 'active' });
          const upstreamRes = await fetch('https://text.pollinations.ai/openai', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream' },
            signal: upstreamAbort.signal,
            body: JSON.stringify({
              model,
              stream: true,
              temperature: 0.65,
              messages: [
                { role: 'system', content: SYSTEM_PROMPT },
                { role: 'user', content: userPrompt },
              ],
            }),
          });

          if (!upstreamRes.ok || !upstreamRes.body) {
            continue;
          }

          const reader = upstreamRes.body.getReader();
          const decoder = new TextDecoder();
          let buffer = '';

          while (true) {
            if (req.signal.aborted) {
              await reader.cancel();
              break;
            }
            const { value, done } = await reader.read();
            if (done) break;
            buffer += decoder.decode(value, { stream: true });
            const lines = buffer.split('\n');
            buffer = lines.pop() || '';

            for (const line of lines) {
              const trimmed = line.trim();
              if (!trimmed.startsWith('data:')) continue;
              const chunk = trimmed.slice(5).trim();
              if (!chunk || chunk === '[DONE]') continue;
              try {
                const json = JSON.parse(chunk) as {
                  choices?: Array<{ delta?: { content?: string }; message?: { content?: string } }>;
                };
                const delta =
                  json.choices?.[0]?.delta?.content || json.choices?.[0]?.message?.content || '';
                if (delta) {
                  streamedText += delta;
                  send('token', { delta, model });
                }
              } catch {
                // ignore partial SSE fragment
              }
            }
          }

          if (streamedText.trim()) {
            try {
              rawPayload = parseJsonObject<DirectorApiPayload>(streamedText);
              providerUsed = `Full-Duplex SSE · ${model} (Zero-Key)`;
              break;
            } catch {
              // Fall through to non-stream JSON call below
            }
          }
        } catch {
          // try next model in fallback chain
        } finally {
          clearTimeout(timeout);
          req.signal.removeEventListener('abort', abortListener);
        }
      }

      if (!rawPayload && !req.signal.aborted) {
        send('stage', { label: 'Retrying structured open-weight JSON fallback…', status: 'active' });
        try {
          const jsonAttempt = await callOpenWeightJson<DirectorApiPayload>(SYSTEM_PROMPT, userPrompt, {
            preferredModelId: body.textModelId,
            timeoutMs: 12000,
          });
          rawPayload = jsonAttempt.data;
          providerUsed = `${jsonAttempt.provider} (SSE Sync)`;
          if (rawPayload.reply) {
            send('token', { delta: rawPayload.reply, model: jsonAttempt.modelUsed });
          }
        } catch {
          rawPayload = buildDeterministicFallback(lastUserText, preferredVideoModel, currentProject);
          providerUsed = 'Local Zero-Key Storyboard Engine (Fallback)';
          send('token', { delta: rawPayload.reply || '', model: 'local-director' });
        }
      }

      if (req.signal.aborted) {
        try {
          controller.close();
        } catch {
          // ignore
        }
        return;
      }

      const { reply, project } = sanitizeProject(
        rawPayload || buildDeterministicFallback(lastUserText, preferredVideoModel, currentProject),
        currentProject
      );

      // Stream each scene incrementally so the workspace populates live
      send('stage', { label: `Streaming ${project.scenes.length} scenes to workspace…`, status: 'active' });
      for (let i = 0; i < project.scenes.length; i++) {
        if (req.signal.aborted) break;
        send('scene', {
          index: i,
          total: project.scenes.length,
          scene: project.scenes[i],
          projectMeta: {
            title: project.title,
            logline: project.logline,
            visualStyle: project.visualStyle,
            soundtrackMood: project.soundtrackMood,
            aspectRatio: project.aspectRatio,
            selectedModelId: project.selectedModelId,
          },
        });
        await sleep(80);
      }

      send('done', {
        reply,
        project,
        providerUsed,
        modelUsed: modelChain[0],
        zeroKey: true,
      });
      try {
        controller.close();
      } catch {
        // already closed
      }
    },
  });

  return new Response(stream, {
    status: 200,
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    },
  });
}
