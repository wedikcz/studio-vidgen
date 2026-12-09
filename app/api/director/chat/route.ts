import { NextRequest, NextResponse } from 'next/server';
import { GoogleGenAI, Type } from '@google/genai';
import type { DirectorScriptProject, DirectorVideoModelId } from '@/lib/directorTypes';

interface IncomingMessage {
  role: 'user' | 'assistant';
  content: string;
}

interface DirectorApiResponsePayload {
  reply: string;
  projectTitle: string;
  logline: string;
  visualStyle: string;
  soundtrackMood: string;
  recommendedModel: DirectorVideoModelId;
  aspectRatio: '16:9' | '9:16';
  scenes: Array<{
    sceneNumber: number;
    title: string;
    visualPrompt: string;
    cameraMotion: string;
    lighting: string;
    audioCue: string;
    durationSec: number;
    modelId: DirectorVideoModelId;
    transition: 'Cut' | 'Cross Dissolve' | 'Whip Pan' | 'Match Cut';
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

function sanitizeStoryboardPayload(
  raw: Partial<DirectorApiResponsePayload>,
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
      id: `scene-${Date.now()}-${idx + 1}`,
      sceneNumber: idx + 1,
      title: (scene.title || `Scene ${idx + 1}`).trim(),
      visualPrompt: (scene.visualPrompt || 'Cinematic scene with atmospheric lighting').trim(),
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
    id: currentProject?.id || `proj-${Date.now()}`,
    title: (raw.projectTitle || currentProject?.title || 'Untitled Director Cut').trim(),
    logline: (raw.logline || currentProject?.logline || 'AI-directed multi-scene sequence.').trim(),
    visualStyle: (
      raw.visualStyle ||
      currentProject?.visualStyle ||
      '35mm Anamorphic Cinema'
    ).trim(),
    soundtrackMood: (
      raw.soundtrackMood ||
      currentProject?.soundtrackMood ||
      'Atmospheric Electronic Score'
    ).trim(),
    aspectRatio,
    resolution: currentProject?.resolution || '1080p',
    selectedModelId: recommendedModel,
    scenes: scenes.length > 0 ? scenes : currentProject?.scenes || [],
    updatedAt: new Date().toISOString(),
  };

  return {
    reply:
      (raw.reply || '').trim() ||
      `I have structured a ${project.scenes.length}-scene storyboard for "${project.title}" and synced it to the workspace.`,
    project,
  };
}

function extractJsonFromText(text: string): Partial<DirectorApiResponsePayload> {
  const trimmed = text.trim();
  const fencedMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fencedMatch ? fencedMatch[1].trim() : trimmed;
  const firstBrace = candidate.indexOf('{');
  const lastBrace = candidate.lastIndexOf('}');
  const jsonSlice =
    firstBrace !== -1 && lastBrace !== -1 ? candidate.slice(firstBrace, lastBrace + 1) : candidate;
  return JSON.parse(jsonSlice);
}

const DIRECTOR_SYSTEM_PROMPT = `You are an executive AI Film & Video Director powering a Manus-style split-screen production workspace.
When the user describes a video concept, edits a scene, changes pacing, or asks for creative direction, respond conversationally as a sharp film director AND generate/update a complete structured multi-scene video storyboard script.

Available open-source video generation models you can assign per scene or globally:
- "wan-2.2": Best for fluid character motion, realistic physics, and smooth camera tracking.
- "ltx-2.5": Best for fast 60fps stylized cuts, dynamic neon lighting, and energetic pacing.
- "minimax-h3": Best for photorealistic cinema, anamorphic depth of field, and moody atmospheric shots.
- "hunyuan-video": Best for high-dynamic-range cinema lighting and complex atmospheric scenes.
- "cogvideox-5b": Best for long-context narrative continuity and structured camera trajectories.
- "mochi-1": Best for photoreal human motion fidelity and natural fabric movement.
- "skyreels-v2": Best for storyboard-native multi-shot composition and transition flow.

Rules:
1. Keep the storyboard concise and production-ready (3 to 5 scenes).
2. Each scene's visualPrompt should be a rich, concrete text-to-video prompt describing subject, setting, lighting, lens, and motion.
3. Ensure all content remains strictly compliant with adult-only (18+) consensual artistic and legal guidelines.
4. Always return valid JSON matching this exact structure:
{
  "reply": "Short conversational director summary explaining your creative choices and what changed in the storyboard.",
  "projectTitle": "Compelling project title",
  "logline": "One-sentence narrative logline",
  "visualStyle": "Visual & color palette direction",
  "soundtrackMood": "Audio & music direction",
  "recommendedModel": "wan-2.2" | "ltx-2.5" | "minimax-h3" | "hunyuan-video" | "cogvideox-5b" | "mochi-1" | "skyreels-v2",
  "aspectRatio": "16:9" | "9:16",
  "scenes": [
    {
      "sceneNumber": 1,
      "title": "Scene title",
      "visualPrompt": "Detailed video generation prompt",
      "cameraMotion": "Dynamic Push-In | Smooth Cinematic Pan | Orbit 360 Rotation | Static Locked Tripod | Handheld POV",
      "lighting": "Lighting description",
      "audioCue": "Sound design / music cue",
      "durationSec": 5,
      "modelId": "wan-2.2" | "ltx-2.5" | "minimax-h3" | "hunyuan-video" | "cogvideox-5b" | "mochi-1" | "skyreels-v2",
      "transition": "Cut" | "Cross Dissolve" | "Whip Pan" | "Match Cut"
    }
  ]
}`;

async function callOpenSourcePollinations(
  messages: IncomingMessage[],
  currentProject?: DirectorScriptProject
): Promise<Partial<DirectorApiResponsePayload>> {
  const contextSummary = currentProject
    ? `Current Workspace Project:\nTitle: ${currentProject.title}\nModel: ${currentProject.selectedModelId}\nAspect: ${currentProject.aspectRatio}\nScenes: ${currentProject.scenes
        .map((s) => `[#${s.sceneNumber} ${s.title} (${s.durationSec}s, ${s.modelId}): ${s.visualPrompt}]`)
        .join(' | ')}`
    : 'No active project yet.';

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 16000);

  try {
    const response = await fetch('https://text.pollinations.ai/openai', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        model: 'openai',
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: `${DIRECTOR_SYSTEM_PROMPT}\n\n${contextSummary}` },
          ...messages.slice(-8).map((m) => ({ role: m.role, content: m.content })),
        ],
      }),
    });

    if (!response.ok) {
      throw new Error(`Open-source API returned status ${response.status}`);
    }

    const data = await response.json();
    const content = data?.choices?.[0]?.message?.content;
    if (!content || typeof content !== 'string') {
      throw new Error('Empty response from open-source LLM endpoint.');
    }
    return extractJsonFromText(content);
  } finally {
    clearTimeout(timeout);
  }
}

async function callGeminiDirector(
  messages: IncomingMessage[],
  currentProject?: DirectorScriptProject
): Promise<Partial<DirectorApiResponsePayload>> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in environment.');
  }

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  const contextSummary = currentProject
    ? `Current Workspace Project:\nTitle: ${currentProject.title}\nModel: ${currentProject.selectedModelId}\nAspect: ${currentProject.aspectRatio}\nScenes: ${currentProject.scenes
        .map((s) => `[#${s.sceneNumber} ${s.title} (${s.durationSec}s, ${s.modelId}): ${s.visualPrompt}]`)
        .join(' | ')}`
    : 'No active project yet.';

  const conversationTranscript = messages
    .slice(-8)
    .map((m) => `${m.role.toUpperCase()}: ${m.content}`)
    .join('\n');

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: `${contextSummary}\n\nConversation:\n${conversationTranscript}`,
    config: {
      systemInstruction: DIRECTOR_SYSTEM_PROMPT,
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          reply: { type: Type.STRING },
          projectTitle: { type: Type.STRING },
          logline: { type: Type.STRING },
          visualStyle: { type: Type.STRING },
          soundtrackMood: { type: Type.STRING },
          recommendedModel: { type: Type.STRING },
          aspectRatio: { type: Type.STRING },
          scenes: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                sceneNumber: { type: Type.INTEGER },
                title: { type: Type.STRING },
                visualPrompt: { type: Type.STRING },
                cameraMotion: { type: Type.STRING },
                lighting: { type: Type.STRING },
                audioCue: { type: Type.STRING },
                durationSec: { type: Type.INTEGER },
                modelId: { type: Type.STRING },
                transition: { type: Type.STRING },
              },
              required: [
                'sceneNumber',
                'title',
                'visualPrompt',
                'cameraMotion',
                'lighting',
                'audioCue',
                'durationSec',
                'modelId',
                'transition',
              ],
            },
          },
        },
        required: [
          'reply',
          'projectTitle',
          'logline',
          'visualStyle',
          'soundtrackMood',
          'recommendedModel',
          'aspectRatio',
          'scenes',
        ],
      },
    },
  });

  const text = response.text;
  if (!text) {
    throw new Error('Empty response from Gemini model.');
  }

  return extractJsonFromText(text);
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const messages: IncomingMessage[] = Array.isArray(body.messages) ? body.messages : [];
    const currentProject: DirectorScriptProject | undefined = body.currentProject;
    const provider: 'opensource' | 'gemini' =
      body.provider === 'gemini' ? 'gemini' : 'opensource';

    if (messages.length === 0) {
      return NextResponse.json(
        { error: 'At least one user message is required.' },
        { status: 400 }
      );
    }

    let rawPayload: Partial<DirectorApiResponsePayload>;
    let providerUsed: string;

    if (provider === 'gemini') {
      rawPayload = await callGeminiDirector(messages, currentProject);
      providerUsed = 'Gemini 4 Hydrogen (Free)';
    } else {
      try {
        rawPayload = await callOpenSourcePollinations(messages, currentProject);
        providerUsed = 'Pollinations Open-Source (Free)';
      } catch (openSourceErr) {
        if (process.env.GEMINI_API_KEY) {
          rawPayload = await callGeminiDirector(messages, currentProject);
          providerUsed = 'Gemini 4 Hydrogen (Fallback)';
        } else {
          throw openSourceErr;
        }
      }
    }

    const { reply, project } = sanitizeStoryboardPayload(rawPayload, currentProject);

    return NextResponse.json({
      reply,
      project,
      providerUsed,
    });
  } catch (error: unknown) {
    console.error('Director chat API error:', error);
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : 'Unable to reach AI Director API. Please retry.',
      },
      { status: 502 }
    );
  }
}
