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
  try {
    const body = await req.json();
    const messages: IncomingMessage[] = Array.isArray(body.messages) ? body.messages : [];
    const currentProject: DirectorScriptProject | undefined = body.currentProject;
    const textModelId: string | undefined = body.textModelId;

    if (messages.length === 0) {
      return NextResponse.json(
        { error: 'At least one user message is required.' },
        { status: 400 }
      );
    }

    const contextSummary = currentProject
      ? `Current Workspace Project:\nTitle: ${currentProject.title}\nModel: ${currentProject.selectedModelId}\nAspect: ${currentProject.aspectRatio}\nScenes: ${currentProject.scenes
          .map((s) => `[#${s.sceneNumber} ${s.title} (${s.durationSec}s, ${s.modelId}): ${s.visualPrompt}]`)
          .join(' | ')}`
      : 'No active project yet.';

    const conversationTranscript = messages
      .slice(-8)
      .map((m) => `${m.role.toUpperCase()}: ${m.content}`)
      .join('\n');

    const { data: rawPayload, provider } = await callOpenWeightJson<
      Partial<DirectorApiResponsePayload>
    >(DIRECTOR_SYSTEM_PROMPT, `${contextSummary}\n\nConversation:\n${conversationTranscript}`, {
      preferredModelId: textModelId,
      timeoutMs: 16000,
    });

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
            : 'Unable to reach zero-key open-weight AI Director endpoint.',
      },
      { status: 502 }
    );
  }
}
