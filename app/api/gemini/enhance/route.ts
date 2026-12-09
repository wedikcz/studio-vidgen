import { NextRequest, NextResponse } from 'next/server';
import { GoogleGenAI, Type } from '@google/genai';

interface EnhancePayload {
  enhancedPrompt: string;
  negativePrompt: string;
  suggestedTags: string[];
  lightingStyle: string;
  cameraShot: string;
}

const SYSTEM_INSTRUCTION = `You are an elite Cinematographer and Master Prompt Engineer for generative AI image and video models (SDXL, Illustrious, Wan 2.2, LTX-2.5, Veo 3).
Transform short user keywords or rough concepts into a vivid, detailed cinematic prompt.
Every enhanced prompt MUST explicitly include:
1. Subject detail, wardrobe/material textures, expression, and pose or motion beat.
2. Specific camera angle, framing, and lens optics (e.g., low-angle 35mm anamorphic, 85mm f/1.4 shallow depth of field, medium dolly push-in, dutch tilt).
3. Deliberate cinematic lighting setup and atmosphere (e.g., volumetric golden-hour rim light, moody chiaroscuro softbox, neon cyan/magenta rim bounce, atmospheric haze).
Keep enhancedPrompt cohesive, natural, and under 80 words.
Also return a crisp negativePrompt, 3-5 lowercase tags, a short lightingStyle label, and a short cameraShot label.`;

function extractJsonObject(raw: string): Partial<EnhancePayload> {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  const first = candidate.indexOf('{');
  const last = candidate.lastIndexOf('}');
  const slice = first !== -1 && last > first ? candidate.slice(first, last + 1) : candidate;
  return JSON.parse(slice) as Partial<EnhancePayload>;
}

async function enhanceWithGemini(
  apiKey: string,
  prompt: string,
  mode: string,
  checkpoint: string,
  tags: string[]
): Promise<EnhancePayload> {
  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  const userMessage = [
    `Generation Mode: ${mode}`,
    `Target Checkpoint / Model: ${checkpoint || 'Cinematic Studio'}`,
    `Short Keywords / Base Prompt: "${prompt.trim()}"`,
    tags.length > 0 ? `Existing Tags: ${tags.join(', ')}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: userMessage,
    config: {
      systemInstruction: SYSTEM_INSTRUCTION,
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          enhancedPrompt: { type: Type.STRING },
          negativePrompt: { type: Type.STRING },
          suggestedTags: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          lightingStyle: { type: Type.STRING },
          cameraShot: { type: Type.STRING },
        },
        required: [
          'enhancedPrompt',
          'negativePrompt',
          'suggestedTags',
          'lightingStyle',
          'cameraShot',
        ],
      },
    },
  });

  const rawText = response.text;
  if (!rawText) {
    throw new Error('Gemini returned an empty prompt enhancement response.');
  }

  const parsed = extractJsonObject(rawText);
  if (!parsed.enhancedPrompt) {
    throw new Error('Gemini enhancement response did not include an enhancedPrompt.');
  }

  return {
    enhancedPrompt: parsed.enhancedPrompt.trim(),
    negativePrompt:
      parsed.negativePrompt?.trim() ||
      'blurry, low quality, distorted anatomy, bad hands, watermark, artifacts',
    suggestedTags:
      Array.isArray(parsed.suggestedTags) && parsed.suggestedTags.length > 0
        ? parsed.suggestedTags.slice(0, 5)
        : ['cinematic', 'photoreal', '8k'],
    lightingStyle: parsed.lightingStyle?.trim() || 'Volumetric Rim Light',
    cameraShot: parsed.cameraShot?.trim() || '85mm f/1.4 Medium Close-Up',
  };
}

async function enhanceWithOpenSourcePollinations(
  prompt: string,
  mode: string,
  checkpoint: string,
  tags: string[]
): Promise<EnhancePayload> {
  const response = await fetch('https://text.pollinations.ai/openai', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: 'openai',
      response_format: { type: 'json_object' },
      messages: [
        {
          role: 'system',
          content: `${SYSTEM_INSTRUCTION}\nReturn strictly valid JSON with keys: enhancedPrompt (string), negativePrompt (string), suggestedTags (string[]), lightingStyle (string), cameraShot (string).`,
        },
        {
          role: 'user',
          content: `Mode: ${mode}\nModel: ${checkpoint || 'Cinematic Studio'}\nKeywords: "${prompt.trim()}"\nTags: ${tags.join(', ')}`,
        },
      ],
    }),
  });

  if (!response.ok) {
    throw new Error(`Open-source enhancer returned HTTP ${response.status}`);
  }

  const data = await response.json();
  const content: string | undefined = data?.choices?.[0]?.message?.content;
  if (!content) {
    throw new Error('Open-source enhancer returned an empty payload.');
  }

  const parsed = extractJsonObject(content);
  if (!parsed.enhancedPrompt) {
    throw new Error('Open-source enhancer response missed enhancedPrompt.');
  }

  return {
    enhancedPrompt: parsed.enhancedPrompt.trim(),
    negativePrompt:
      parsed.negativePrompt?.trim() ||
      'blurry, low quality, distorted anatomy, bad hands, watermark, artifacts',
    suggestedTags:
      Array.isArray(parsed.suggestedTags) && parsed.suggestedTags.length > 0
        ? parsed.suggestedTags.slice(0, 5)
        : ['cinematic', 'photoreal', '8k'],
    lightingStyle: parsed.lightingStyle?.trim() || 'Volumetric Rim Light',
    cameraShot: parsed.cameraShot?.trim() || '35mm Anamorphic',
  };
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { prompt = '', mode = 'image', tags = [], checkpoint = '' } = body as {
      prompt?: string;
      mode?: string;
      tags?: string[];
      checkpoint?: string;
    };

    if (!prompt.trim()) {
      return NextResponse.json({ error: 'Prompt is required' }, { status: 400 });
    }

    const apiKey = process.env.GEMINI_API_KEY;
    let payload: EnhancePayload;
    let provider: string;

    if (apiKey) {
      payload = await enhanceWithGemini(apiKey, prompt, mode, checkpoint, tags);
      provider = 'Gemini 4 Hydrogen';
    } else {
      payload = await enhanceWithOpenSourcePollinations(prompt, mode, checkpoint, tags);
      provider = 'Pollinations Open-Source';
    }

    return NextResponse.json({
      ...payload,
      mode,
      provider,
      isAiGenerated: true,
    });
  } catch (error: unknown) {
    console.error('Enhance API error:', error);
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : 'Failed to enhance prompt with AI',
      },
      { status: 502 }
    );
  }
}
