import { NextRequest, NextResponse } from 'next/server';
import { callOpenWeightJson } from '@/lib/openWeightServer';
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

const DIRECTOR_SYSTEM_PROMPT = `You are an elite Executive AI Video Director working strictly with zero-key open-weight models (Wan 2.2, LTX-2.5, HunyuanVideo, CogVideoX-5B, Mochi-1).
Respond strictly with valid JSON containing reply, projectTitle, logline, visualStyle, soundtrackMood, recommendedModel, aspectRatio, and scenes (2-5 scenes with sceneNumber, title, visualPrompt, cameraMotion, lighting, audioCue, durationSec, modelId, transition).`;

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
    colorGrade: currentProject?.colorGrade,
    scenes: scenes.length > 0 ? scenes : currentProject?.scenes || [],
    updatedAt: new Date().toISOString(),
  };

  return {
    reply:
      (raw.reply || '').trim() ||
      `Structured a ${project.scenes.length}-scene storyboard for "${project.title}" and synced it to the workspace.`,
    project,
  };
}

export async function POST(req: NextRequest) {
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
    const rawMessages = Array.isArray(body.messages) ? body.messages : [];
    const messages: IncomingMessage[] = rawMessages
      .filter((m): m is Record<string, unknown> => Boolean(m && typeof m === 'object' && !Array.isArray(m)))
      .map((m) => ({
        role: m.role === 'assistant' ? ('assistant' as const) : ('user' as const),
        content: typeof m.content === 'string' ? m.content.trim() : '',
      }))
      .filter((m) => m.content.length > 0);

    const currentProject =
      body.currentProject && typeof body.currentProject === 'object' && !Array.isArray(body.currentProject)
        ? (body.currentProject as DirectorScriptProject)
        : undefined;
    const textModelId = typeof body.textModelId === 'string' ? body.textModelId : undefined;

    if (messages.length === 0) {
      return NextResponse.json(
        { error: 'At least one user message is required.' },
        { status: 400 }
      );
    }

    const safeScenes = Array.isArray(currentProject?.scenes) ? currentProject.scenes : [];
    const contextSummary = currentProject
      ? `Current Workspace Project:\nTitle: ${currentProject.title}\nModel: ${currentProject.selectedModelId}\nAspect: ${currentProject.aspectRatio}\nScenes: ${safeScenes
          .map((s) => `[#${s.sceneNumber} ${s.title} (${s.durationSec}s, ${s.modelId}): ${s.visualPrompt}]`)
          .join(' | ')}`
      : 'No active project yet.';

    const conversationTranscript = messages
      .slice(-8)
      .map((m) => `${m.role.toUpperCase()}: ${m.content}`)
      .join('\n');

    let rawPayload: Partial<DirectorApiResponsePayload>;
    let provider = 'Local Zero-Key Storyboard Engine (Fallback)';

    try {
      const res = await callOpenWeightJson<Partial<DirectorApiResponsePayload>>(
        DIRECTOR_SYSTEM_PROMPT,
        `${contextSummary}\n\nConversation:\n${conversationTranscript}`,
        { preferredModelId: textModelId, timeoutMs: 16000 }
      );
      rawPayload = res.data;
      provider = res.provider;
    } catch {
      const lastUser = [...messages].reverse().find((m) => m.role === 'user')?.content || 'Cinematic reel';
      const title = lastUser.slice(0, 46).trim() || 'Director Cut';
      const preferredModel: DirectorVideoModelId = VALID_MODELS.includes(
        currentProject?.selectedModelId as DirectorVideoModelId
      )
        ? (currentProject!.selectedModelId as DirectorVideoModelId)
        : 'wan-2.2';
      rawPayload = {
        reply: `Prepared a 3-scene storyboard using zero-key local planning for "${title}".`,
        projectTitle: title,
        logline: lastUser.slice(0, 120),
        visualStyle: '35mm Anamorphic Cinema, atmospheric rim lighting',
        soundtrackMood: 'Ambient electronic pulse',
        recommendedModel: preferredModel,
        aspectRatio: currentProject?.aspectRatio === '9:16' ? '9:16' : '16:9',
        scenes: [
          {
            sceneNumber: 1,
            title: 'Establishing Frame',
            visualPrompt: `${lastUser.slice(0, 90)}, wide establishing shot, 24mm anamorphic lens, volumetric haze`,
            cameraMotion: 'Smooth Cinematic Pan',
            lighting: 'Volumetric Rim Backlight',
            audioCue: 'Rising ambient synth pad',
            durationSec: 5,
            modelId: preferredModel,
            transition: 'Cross Dissolve',
          },
          {
            sceneNumber: 2,
            title: 'Hero Motion Beat',
            visualPrompt: `${lastUser.slice(0, 90)}, medium close-up, 50mm f/1.4 shallow depth of field`,
            cameraMotion: 'Dynamic Push-In',
            lighting: 'Soft Key & Rim Separation',
            audioCue: 'Rhythmic sub-bass pulse',
            durationSec: 6,
            modelId: preferredModel,
            transition: 'Whip Pan',
          },
          {
            sceneNumber: 3,
            title: 'Closing Resolve',
            visualPrompt: `${lastUser.slice(0, 90)}, poetic closing shot, slow drift back, golden specular rim`,
            cameraMotion: 'Orbit 360 Rotation',
            lighting: 'Warm Golden Hour Rim',
            audioCue: 'Reverb tail decay',
            durationSec: 5,
            modelId: preferredModel,
            transition: 'Match Cut',
          },
        ],
      };
    }

    const { reply, project } = sanitizeStoryboardPayload(rawPayload, currentProject);

    return NextResponse.json({
      reply,
      project,
      providerUsed: provider,
      zeroKey: true,
    });
  } catch (error: unknown) {
    console.error('Director chat API error:', error);
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : 'Unable to process AI Director request.',
      },
      { status: 400 }
    );
  }
}
