import { NextRequest, NextResponse } from 'next/server';
import { getGeminiTtsClient } from '@/lib/geminiServer';

const VALID_VOICES = ['Kore', 'Puck', 'Charon', 'Fenrir', 'Zephyr'] as const;
type PrebuiltVoice = (typeof VALID_VOICES)[number];

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      text = '',
      voiceName = 'Kore',
      style = 'Intimate, cinematic film narrator with warm measured pacing',
    } = body as {
      text?: string;
      voiceName?: string;
      style?: string;
    };

    const trimmed = text.trim();
    if (!trimmed) {
      return NextResponse.json(
        { error: 'Narration text or audio cue is required.' },
        { status: 400 }
      );
    }

    const selectedVoice: PrebuiltVoice = VALID_VOICES.includes(voiceName as PrebuiltVoice)
      ? (voiceName as PrebuiltVoice)
      : 'Kore';

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return NextResponse.json({
        simulated: true,
        scriptText: trimmed,
        voiceName: selectedVoice,
        provider: 'Browser Speech Synthesizer (No API Key)',
      });
    }

    try {
      const ttsAi = getGeminiTtsClient();
      const response = await ttsAi.models.generateContent({
        model: 'gemini-3.8-flash-lite-tts',
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: trimmed,
                speechMetadata: {
                  style: style.trim() || 'Clear cinematic voiceover narration',
                },
              } as { text: string; speechMetadata?: { style?: string } },
            ],
          },
        ],
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: selectedVoice },
            },
          },
        },
      });

      const base64Audio =
        response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;

      if (!base64Audio) {
        return NextResponse.json({
          simulated: true,
          scriptText: trimmed,
          voiceName: selectedVoice,
          provider: 'Browser Speech Synthesizer (Fallback)',
        });
      }

      return NextResponse.json({
        simulated: false,
        audioUrl: `data:audio/wav;base64,${base64Audio}`,
        voiceName: selectedVoice,
        provider: 'Gemini 3.8 Flash Lite TTS',
      });
    } catch (ttsErr: unknown) {
      console.warn('Gemini TTS fallback triggered:', ttsErr);
      return NextResponse.json({
        simulated: true,
        scriptText: trimmed,
        voiceName: selectedVoice,
        provider: 'Browser Speech Synthesizer (Fallback)',
        warning: ttsErr instanceof Error ? ttsErr.message : 'TTS fallback active',
      });
    }
  } catch (error: unknown) {
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : 'Voiceover synthesis failed.',
      },
      { status: 500 }
    );
  }
}
