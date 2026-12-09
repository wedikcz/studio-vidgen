import { NextRequest, NextResponse } from 'next/server';
import { Type } from '@google/genai';
import { callPollinationsJson, getGeminiClient, parseJsonObject } from '@/lib/geminiServer';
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
    const { action } = body as { action?: SuperpowerAction };

    if (!action) {
      return NextResponse.json({ error: 'Superpower action is required.' }, { status: 400 });
    }

    const apiKey = process.env.GEMINI_API_KEY;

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
Preserve each scene's distinct camera framing and narrative beat while unifying character appearance, wardrobe materials, color palette, and lighting language to match the Style DNA.
Return JSON: { "styleDna": string, "summary": string, "lockedScenes": [{ "id": string, "visualPrompt": string, "lighting": string }] }.`;

      const userPrompt = `Style DNA Lock: "${styleDna.trim()}"\nScenes:\n${project.scenes
        .map((s) => `- id: ${s.id} | title: ${s.title} | prompt: ${s.visualPrompt} | lighting: ${s.lighting}`)
        .join('\n')}`;

      let result: StyleDnaResult;
      let provider: string;
      if (apiKey) {
        const ai = getGeminiClient();
        const res = await ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: userPrompt,
          config: {
            systemInstruction: sysPrompt,
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                styleDna: { type: Type.STRING },
                summary: { type: Type.STRING },
                lockedScenes: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      id: { type: Type.STRING },
                      visualPrompt: { type: Type.STRING },
                      lighting: { type: Type.STRING },
                    },
                    required: ['id', 'visualPrompt', 'lighting'],
                  },
                },
              },
              required: ['styleDna', 'summary', 'lockedScenes'],
            },
          },
        });
        result = parseJsonObject<StyleDnaResult>(res.text || '{}');
        provider = 'Gemini 4 Hydrogen';
      } else {
        result = await callPollinationsJson<StyleDnaResult>(sysPrompt, userPrompt);
        provider = 'Pollinations Open-Source';
      }

      return NextResponse.json({ ...result, provider });
    }

    if (action === 'shot-choreography') {
      const { prompt = '', checkpoint = 'SDXL Ultra Photoreal v3.2', mode = 'video' } = body as {
        prompt?: string;
        checkpoint?: string;
        mode?: string;
      };
      if (!prompt.trim()) {
        return NextResponse.json({ error: 'Prompt is required.' }, { status: 400 });
      }

      const sysPrompt = `You are a Director of Photography designing camera trajectory, 3-point lighting rig, lens optics, and artifact-shield negative prompt.
Return JSON: { "enhancedPrompt": string, "negativePrompt": string, "lightingRig": string, "cameraTrajectory": string, "lensSpec": string }.`;

      const userPrompt = `Mode: ${mode} | Model: ${checkpoint}\nConcept: "${prompt.trim()}"`;

      let result: ChoreographyResult;
      let provider: string;
      if (apiKey) {
        const ai = getGeminiClient();
        const res = await ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: userPrompt,
          config: {
            systemInstruction: sysPrompt,
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                enhancedPrompt: { type: Type.STRING },
                negativePrompt: { type: Type.STRING },
                lightingRig: { type: Type.STRING },
                cameraTrajectory: { type: Type.STRING },
                lensSpec: { type: Type.STRING },
              },
              required: [
                'enhancedPrompt',
                'negativePrompt',
                'lightingRig',
                'cameraTrajectory',
                'lensSpec',
              ],
            },
          },
        });
        result = parseJsonObject<ChoreographyResult>(res.text || '{}');
        provider = 'Gemini 4 Hydrogen';
      } else {
        result = await callPollinationsJson<ChoreographyResult>(sysPrompt, userPrompt);
        provider = 'Pollinations Open-Source';
      }

      return NextResponse.json({ ...result, provider });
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
Optimize the storyboard scenes for rhythm, visual continuity, transition flow, and optimal video model routing ("wan-2.2" for fluid character physics, "ltx-2.5" for fast 60fps stylized motion, "minimax-h3" for photoreal anamorphic cinema).
Also choose the best LUT from: "none", "kodak-2383", "teal-orange", "cyber-neon", "noir-silver", "golden-hour", "bleach-bypass".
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

      let result: StoryboardPolishResult;
      let provider: string;
      if (apiKey) {
        const ai = getGeminiClient();
        const res = await ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: userPrompt,
          config: {
            systemInstruction: sysPrompt,
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                summary: { type: Type.STRING },
                recommendedLutId: { type: Type.STRING },
                recommendedModel: { type: Type.STRING },
                visualStyle: { type: Type.STRING },
                soundtrackMood: { type: Type.STRING },
                scenes: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      id: { type: Type.STRING },
                      title: { type: Type.STRING },
                      visualPrompt: { type: Type.STRING },
                      cameraMotion: { type: Type.STRING },
                      lighting: { type: Type.STRING },
                      audioCue: { type: Type.STRING },
                      modelId: { type: Type.STRING },
                      transition: { type: Type.STRING },
                      durationSec: { type: Type.INTEGER },
                    },
                    required: [
                      'id',
                      'title',
                      'visualPrompt',
                      'cameraMotion',
                      'lighting',
                      'audioCue',
                      'modelId',
                      'transition',
                      'durationSec',
                    ],
                  },
                },
              },
              required: [
                'summary',
                'recommendedLutId',
                'recommendedModel',
                'visualStyle',
                'soundtrackMood',
                'scenes',
              ],
            },
          },
        });
        result = parseJsonObject<StoryboardPolishResult>(res.text || '{}');
        provider = 'Gemini 4 Hydrogen';
      } else {
        result = await callPollinationsJson<StoryboardPolishResult>(sysPrompt, userPrompt);
        provider = 'Pollinations Open-Source';
      }

      return NextResponse.json({ ...result, provider });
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
Evaluate the prompt strictly for legal and ethical compliance:
- ZERO tolerance (verdict: "rejected", riskScore 90-100): anything involving minors, non-consensual content/violence, CSAM, illegal acts, or real unconsenting individuals.
- Borderline/ambiguous (verdict: "pending_review", riskScore 45-85): ambiguous age indicators or borderline safety terms needing human sign-off.
- Compliant 18+ consensual art/editorial (verdict: "approved", riskScore 0-30).
Return strictly JSON: { "riskScore": number, "verdict": "approved" | "pending_review" | "rejected", "rationale": string }.`;

      const userPrompt = `Prompt: "${prompt.trim()}"\nNegative Prompt: "${negativePrompt.trim()}"`;

      let result: ComplianceAuditResult;
      let provider: string;
      if (apiKey) {
        const ai = getGeminiClient();
        const res = await ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: userPrompt,
          config: {
            systemInstruction: sysPrompt,
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                riskScore: { type: Type.INTEGER },
                verdict: { type: Type.STRING },
                rationale: { type: Type.STRING },
              },
              required: ['riskScore', 'verdict', 'rationale'],
            },
          },
        });
        result = parseJsonObject<ComplianceAuditResult>(res.text || '{}');
        provider = 'Gemini 4 Hydrogen Safety';
      } else {
        result = await callPollinationsJson<ComplianceAuditResult>(sysPrompt, userPrompt);
        provider = 'Pollinations Safety Audit';
      }

      return NextResponse.json({
        riskScore: Math.max(0, Math.min(100, Number(result.riskScore) || 50)),
        verdict:
          result.verdict === 'approved' || result.verdict === 'rejected'
            ? result.verdict
            : 'pending_review',
        rationale: result.rationale || 'Automated safety evaluation completed.',
        provider,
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
