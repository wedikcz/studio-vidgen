import { NextResponse } from 'next/server';
import {
  executeCloudRender,
  getConfiguredCloudProviders,
  type RenderRequestInput,
} from '@/lib/render-adapters';

export const dynamic = 'force-dynamic';

export async function GET() {
  const configured = getConfiguredCloudProviders();
  return NextResponse.json({
    ok: true,
    configured,
    adapters: {
      video_camera: configured.fal || configured.seedance || configured.gemini || configured.comfyui,
      voice_audio: configured.elevenlabs,
      lora_upscale: configured.fal || configured.replicate || configured.comfyui,
    },
    localFallbackAvailable: true,
  });
}

export async function POST(req: Request) {
  let body: RenderRequestInput;
  try {
    body = (await req.json()) as RenderRequestInput;
  } catch {
    return NextResponse.json(
      { ok: false, status: 'invalid_request', message: 'Invalid JSON request body.' },
      { status: 400 }
    );
  }

  const result = await executeCloudRender(body);
  const { httpStatus, ...payload } = result;
  return NextResponse.json(payload, { status: httpStatus ?? 200 });
}
