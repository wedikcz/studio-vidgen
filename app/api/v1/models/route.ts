import { NextResponse } from 'next/server';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
};

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

export async function GET() {
  const created = Math.floor(Date.now() / 1000);
  return NextResponse.json(
    {
      object: 'list',
      data: [
        {
          id: 'studio-vidgen-seedance-2.5-pro',
          object: 'model',
          created,
          owned_by: 'studio-vidgen-pro',
          permission: [],
          root: 'studio-vidgen-seedance-2.5-pro',
          parent: null,
          description:
            'Hybrid Local WebGPU + WebCodecs Multi-Shot AI Video Director & Storyboard Planner',
        },
        {
          id: 'studio-vidgen-kokoro-voice',
          object: 'model',
          created,
          owned_by: 'studio-vidgen-pro',
          permission: [],
          root: 'studio-vidgen-kokoro-voice',
          parent: null,
          description:
            'Local Kokoro-82M / SpeechT5 narration & lip-sync storyboard helper',
        },
      ],
    },
    { headers: CORS_HEADERS }
  );
}
