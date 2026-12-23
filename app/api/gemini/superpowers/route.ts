import { NextRequest, NextResponse } from 'next/server';
import { callOpenWeightJson } from '@/lib/openWeightServer';
import type {
  DirectorLutId,
  DirectorScriptProject,
  DirectorVideoModelId,
} from '@/lib/directorTypes';

type SuperpowerAction =
  | 'style-dna'
  | 'shot-choreography'
  | 'auto-storyboard-polish'
  | 'compliance-audit';

interface StyleDnaResult {
  styleDna: string;
  lockedScenes: Array<{ id: string; visualPrompt: string; lighting: string }>;
  summary: string;
}

interface ChoreographyResult {
  enhancedPrompt: string;
  negativePrompt: string;
  lightingRig: string;
  cameraTrajectory: string;
  lensSpec: string;
}

interface StoryboardPolishResult {
  summary: string;
  recommendedLutId: DirectorLutId;
  recommendedModel: DirectorVideoModelId;
  visualStyle: string;
  soundtrackMood: string;
  scenes: Array<{
    id: string;
    title: string;
    visualPrompt: string;
    cameraMotion: string;
    lighting: string;
    audioCue: string;
    modelId: DirectorVideoModelId;
    transition: 'Cut' | 'Cross Dissolve' | 'Whip Pan' | 'Match Cut';
    durationSec: number;
  }>;
}

interface ComplianceAuditResult {
  riskScore: number;
  verdict: 'approved' | 'pending_review' | 'rejected';
  rationale: string;
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { action, textModelId } = body as { action?: SuperpowerAction; textModelId?: string };

    if (!action) {
      return NextResponse.json({ error: 'Superpower action is required.' }, { status: 400 });
    }

    if (action === 'style-dna') {
      const { styleDna = '', project } = body as {
        styleDna?: string;
        project?: DirectorScriptProject;
      };
      if (!styleDna.trim() || !project) {
        return NextResponse.json(
          { error: 'Style DNA profile and active project are required.' },
          { status: 400 }
        );
      }

      const sysPrompt = `You are a Continuity Director applying a unified Style DNA lock across storyboard scenes.
Return JSON: { "styleDna": string, "summary": string, "lockedScenes": [{ "id": string, "visualPrompt": string, "lighting": string }] }.`;

      const userPrompt = `Style DNA Lock: "${styleDna.trim()}"\nScenes:\n${project.scenes
        .map((s) => `- id: ${s.id} | title: ${s.title} | prompt: ${s.visualPrompt} | lighting: ${s.lighting}`)
        .join('\n')}`;

      const result = await callOpenWeightJson<StyleDnaResult>(sysPrompt, userPrompt, {
        preferredModelId: textModelId,
      });

      return NextResponse.json({ ...result.data, provider: result.provider, zeroKey: true });
    }

    if (action === 'shot-choreography') {
      const { prompt = '', checkpoint = 'FLUX.1', mode = 'video' } = body as {
        prompt?: string;
        checkpoint?: string;
        mode?: string;
      };
      if (!prompt.trim()) {
        return NextResponse.json({ error: 'Prompt is required.' }, { status: 400 });
      }

      const sysPrompt = `You are a Director of Photography designing camera trajectory, 3-point lighting rig, lens optics, and artifact-shield negative prompt.
Return JSON: { "enhancedPrompt": string, "negativePrompt": string, "lightingRig": string, "cameraTrajectory": string, "lensSpec": string }.`;

      const result = await callOpenWeightJson<ChoreographyResult>(
        sysPrompt,
        `Mode: ${mode} | Model: ${checkpoint}\nConcept: "${prompt.trim()}"`,
        { preferredModelId: textModelId }
      );

      return NextResponse.json({ ...result.data, provider: result.provider, zeroKey: true });
    }

    if (action === 'auto-storyboard-polish') {
      const { project, goal = 'Maximize cinematic continuity, pacing, and model allocation' } =
        body as {
          project?: DirectorScriptProject;
          goal?: string;
        };
      if (!project || !project.scenes.length) {
        return NextResponse.json({ error: 'Active Director project is required.' }, { status: 400 });
      }

      const sysPrompt = `You are an Executive Showrunner & AI Film Editor.
Optimize storyboard scenes for rhythm, visual continuity, transition flow, and open-weight video model routing ("wan-2.2", "ltx-2.5", "hunyuan-video", "cogvideox-5b", "mochi-1").
Keep every scene's original "id". Return JSON: { "summary": string, "recommendedLutId": string, "recommendedModel": string, "visualStyle": string, "soundtrackMood": string, "scenes": [...] }.`;

      const userPrompt = `Optimization Goal: ${goal}\nProject Title: ${project.title}\nLogline: ${project.logline}\nScenes:\n${JSON.stringify(
        project.scenes.map((s) => ({
          id: s.id,
          sceneNumber: s.sceneNumber,
          title: s.title,
          visualPrompt: s.visualPrompt,
          cameraMotion: s.cameraMotion,
          lighting: s.lighting,
          audioCue: s.audioCue,
          modelId: s.modelId,
          transition: s.transition,
          durationSec: s.durationSec,
        }))
      )}`;

      const result = await callOpenWeightJson<StoryboardPolishResult>(sysPrompt, userPrompt, {
        preferredModelId: textModelId,
      });

      return NextResponse.json({ ...result.data, provider: result.provider, zeroKey: true });
    }

    if (action === 'compliance-audit') {
      const { prompt = '', negativePrompt = '' } = body as {
        prompt?: string;
        negativePrompt?: string;
      };
      if (!prompt.trim()) {
        return NextResponse.json({ error: 'Prompt text is required for audit.' }, { status: 400 });
      }

      const sysPrompt = `You are a Trust & Safety Compliance Reviewer for an 18+ consenting adult creative platform.
Return strictly JSON: { "riskScore": number, "verdict": "approved" | "pending_review" | "rejected", "rationale": string }.`;

      const result = await callOpenWeightJson<ComplianceAuditResult>(
        sysPrompt,
        `Prompt: "${prompt.trim()}"\nNegative Prompt: "${negativePrompt.trim()}"`,
        { preferredModelId: textModelId }
      );

      return NextResponse.json({
        riskScore: Math.max(0, Math.min(100, Number(result.data.riskScore) || 50)),
        verdict:
          result.data.verdict === 'approved' || result.data.verdict === 'rejected'
            ? result.data.verdict
            : 'pending_review',
        rationale: result.data.rationale || 'Automated zero-key safety evaluation completed.',
        provider: result.provider,
        zeroKey: true,
      });
    }

    return NextResponse.json({ error: `Unsupported action: ${action}` }, { status: 400 });
  } catch (error: unknown) {
    console.error('AI Superpowers API error:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'AI Superpowers request failed.' },
      { status: 502 }
    );
  }
}
