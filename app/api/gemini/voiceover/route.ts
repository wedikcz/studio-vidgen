import { NextRequest, NextResponse } from 'next/server';
import { callHfGradioZeroKey } from '@/lib/openWeightServer';
import { findOpenWeightModel } from '@/lib/openWeightModels';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      text = '',
      voiceName = 'af_heart',
      audioModelId = 'kokoro-tts',
      hfSpacesEnabled = true,
    } = body as {
      text?: string;
      voiceName?: string;
      audioModelId?: string;
      hfSpacesEnabled?: boolean;
    };

    const trimmed = text.trim();
    if (!trimmed) {
      return NextResponse.json(
        { error: 'Narration text or audio cue is required.' },
        { status: 400 }
      );
    }

    const modelSpec = findOpenWeightModel(audioModelId, 'audio');

    // Attempt free zero-key Hugging Face Space TTS (Kokoro-TTS) when enabled
    if (hfSpacesEnabled && modelSpec.id === 'kokoro-tts' && modelSpec.hfSpace) {
      const hfRes = await callHfGradioZeroKey({
        spaceId: modelSpec.hfSpace,
        endpoint: 'generate_first',
        data: [trimmed, voiceName === 'Kore' ? 'af_heart' : voiceName, 1.0],
        timeoutMs: 9000,
      });

      if (hfRes.ok && Array.isArray(hfRes.data) && hfRes.data[0]) {
        const audioMeta = hfRes.data[0] as { url?: string; path?: string };
        const audioUrl =
          typeof audioMeta === 'string'
            ? audioMeta
            : audioMeta.url ||
              (audioMeta.path ? `${hfRes.hostUrl}/gradio_api/file=${audioMeta.path}` : '');

        if (audioUrl) {
          return NextResponse.json({
            simulated: false,
            audioUrl,
            voiceName,
            modelId: modelSpec.id,
            provider: `HF Space · ${modelSpec.name} (Zero-Key)`,
            zeroKey: true,
          });
        }
      }
    }

    // Zero-latency browser Web Speech API fallback (no API key required)
    return NextResponse.json({
      simulated: true,
      scriptText: trimmed,
      voiceName,
      modelId: modelSpec.id,
      provider: `Zero-Key Browser Speech (${modelSpec.name} fallback)`,
      zeroKey: true,
    });
  } catch (error: unknown) {
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : 'Voiceover synthesis failed.',
      },
      { status: 500 }
    );
  }
}
