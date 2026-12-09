import { NextRequest, NextResponse } from 'next/server';
import { Type } from '@google/genai';
import { callPollinationsJson, getGeminiClient, parseJsonObject } from '@/lib/geminiServer';
import type { DirectorLutId, DirectorVideoModelId } from '@/lib/directorTypes';

interface VisionAnalysisPayload {
  extractedPrompt: string;
  negativePrompt: string;
  styleDna: string;
  lighting: string;
  cameraShot: string;
  cameraMotion: string;
  colorPalette: string[];
  recommendedLutId: DirectorLutId;
  recommendedModel: DirectorVideoModelId;
  tags: string[];
}

const VALID_LUTS: DirectorLutId[] = [
  'none',
  'kodak-2383',
  'teal-orange',
  'cyber-neon',
  'noir-silver',
  'golden-hour',
  'bleach-bypass',
];

const VALID_MODELS: DirectorVideoModelId[] = ['wan-2.2', 'ltx-2.5', 'minimax-h3'];

const SYSTEM_PROMPT = `You are a Master Cinematographer and AI Vision Prompt Analyst.
Given an uploaded image and/or reference prompt description, reverse-engineer the visual DNA into a production-ready generative AI specification.
Return strictly valid JSON with:
- extractedPrompt: vivid, cohesive prompt (< 75 words) capturing subject, wardrobe/textures, framing, lens, and lighting.
- negativePrompt: crisp artifact shield negative prompt.
- styleDna: reusable 1-sentence visual DNA lock (color palette, lens stock, lighting ratio, texture) that can unify multiple shots.
- lighting: concise lighting setup label.
- cameraShot: concise framing & lens label.
- cameraMotion: one of "Dynamic Push-In", "Smooth Cinematic Pan", "Orbit 360 Rotation", "Static Locked Tripod", "Handheld POV".
- colorPalette: array of 3 hex color codes (e.g. ["#101828", "#e23be2", "#fbbf24"]).
- recommendedLutId: one of "none", "kodak-2383", "teal-orange", "cyber-neon", "noir-silver", "golden-hour", "bleach-bypass".
- recommendedModel: one of "wan-2.2", "ltx-2.5", "minimax-h3".
- tags: 3 to 5 lowercase tags.`;

function sanitizeAnalysis(raw: Partial<VisionAnalysisPayload>): VisionAnalysisPayload {
  const recommendedLutId = VALID_LUTS.includes(raw.recommendedLutId as DirectorLutId)
    ? (raw.recommendedLutId as DirectorLutId)
    : 'kodak-2383';

  const recommendedModel = VALID_MODELS.includes(raw.recommendedModel as DirectorVideoModelId)
    ? (raw.recommendedModel as DirectorVideoModelId)
    : 'minimax-h3';

  return {
    extractedPrompt:
      raw.extractedPrompt?.trim() ||
      'Editorial cinematic portrait, 50mm f/1.4 shallow depth of field, soft key light with warm rim highlights, refined texture fidelity',
    negativePrompt:
      raw.negativePrompt?.trim() ||
      'blurry, distorted anatomy, bad hands, watermark, low resolution, compression artifacts',
    styleDna:
      raw.styleDna?.trim() ||
      '35mm anamorphic prime optics, high-dynamic-range rim lighting, velvety shadow rolloff',
    lighting: raw.lighting?.trim() || 'Soft Key & Rim Backlight',
    cameraShot: raw.cameraShot?.trim() || '50mm f/1.4 Medium Portrait',
    cameraMotion: raw.cameraMotion?.trim() || 'Dynamic Push-In',
    colorPalette:
      Array.isArray(raw.colorPalette) && raw.colorPalette.length >= 3
        ? raw.colorPalette.slice(0, 3)
        : ['#141422', '#e23be2', '#f59e0b'],
    recommendedLutId,
    recommendedModel,
    tags:
      Array.isArray(raw.tags) && raw.tags.length > 0
        ? raw.tags.slice(0, 5)
        : ['cinematic', 'editorial', 'photoreal'],
  };
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { imageDataUrl = '', referenceText = '' } = body as {
      imageDataUrl?: string;
      referenceText?: string;
    };

    if (!imageDataUrl && !referenceText.trim()) {
      return NextResponse.json(
        { error: 'Provide either an image upload or a reference description to analyze.' },
        { status: 400 }
      );
    }

    const apiKey = process.env.GEMINI_API_KEY;
    let analysis: Partial<VisionAnalysisPayload>;
    let provider: string;

    if (apiKey) {
      const ai = getGeminiClient();
      const parts: Array<
        | { text: string }
        | { inlineData: { mimeType: string; data: string } }
      > = [];

      const dataUrlMatch = imageDataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
      if (dataUrlMatch) {
        parts.push({
          inlineData: {
            mimeType: dataUrlMatch[1],
            data: dataUrlMatch[2],
          },
        });
      }

      parts.push({
        text: referenceText.trim()
          ? `Analyze this visual reference and context: "${referenceText.trim()}"`
          : 'Analyze this image thoroughly and reverse-engineer its lighting, lens, color grade, and prompt DNA.',
      });

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: { parts },
        config: {
          systemInstruction: SYSTEM_PROMPT,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              extractedPrompt: { type: Type.STRING },
              negativePrompt: { type: Type.STRING },
              styleDna: { type: Type.STRING },
              lighting: { type: Type.STRING },
              cameraShot: { type: Type.STRING },
              cameraMotion: { type: Type.STRING },
              colorPalette: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              recommendedLutId: { type: Type.STRING },
              recommendedModel: { type: Type.STRING },
              tags: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
            },
            required: [
              'extractedPrompt',
              'negativePrompt',
              'styleDna',
              'lighting',
              'cameraShot',
              'cameraMotion',
              'colorPalette',
              'recommendedLutId',
              'recommendedModel',
              'tags',
            ],
          },
        },
      });

      const text = response.text;
      if (!text) {
        throw new Error('Gemini Vision returned an empty analysis.');
      }
      analysis = parseJsonObject<Partial<VisionAnalysisPayload>>(text);
      provider = 'Gemini 4 Hydrogen Vision';
    } else {
      const fallbackText =
        referenceText.trim() ||
        'Uploaded visual frame with studio rim lighting, shallow depth of field, and atmospheric cinema tone';
      analysis = await callPollinationsJson<Partial<VisionAnalysisPayload>>(
        SYSTEM_PROMPT,
        `Reverse-engineer this reference description into structured visual DNA: "${fallbackText}"`
      );
      provider = 'Pollinations Open-Source Analyzer';
    }

    return NextResponse.json({
      ...sanitizeAnalysis(analysis),
      provider,
    });
  } catch (error: unknown) {
    console.error('Vision analyze API error:', error);
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : 'Unable to analyze visual reference.',
      },
      { status: 502 }
    );
  }
}
