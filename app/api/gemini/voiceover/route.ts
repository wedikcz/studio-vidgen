import { NextRequest, NextResponse } from 'next/server';
import { callHfGradioZeroKey } from '@/lib/openWeightServer';
import { findOpenWeightModel } from '@/lib/openWeightCatalog';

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
    const text = typeof body.text === 'string' ? body.text : '';
    const voiceName = typeof body.voiceName === 'string' ? body.voiceName : 'af_heart';
    const audioModelId = typeof body.audioModelId === 'string' ? body.audioModelId : 'kokoro-tts';
    const hfSpacesEnabled = typeof body.hfSpacesEnabled === 'boolean' ? body.hfSpacesEnabled : true;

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
