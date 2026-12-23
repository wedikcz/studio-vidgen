import { NextRequest, NextResponse } from 'next/server';
import { verifyAuthRequest } from '@/lib/jwtAuthServer';
import {
  FREE_HOSTING_GUIDE,
  generateTextViaAdapter,
  getBiFrostSnapshot,
} from '@/lib/providerAdapter';

export async function GET(req: NextRequest) {
  const auth = verifyAuthRequest(req, 'mcp:read');
  const snapshot = getBiFrostSnapshot();
  return NextResponse.json({
    authenticated: auth.ok,
    zeroKey: true,
    ...snapshot,
    hostingGuide: FREE_HOSTING_GUIDE,
  });
}

export async function POST(req: NextRequest) {
  const auth = verifyAuthRequest(req, 'ai:generate');
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  try {
    const body = (await req.json()) as { prompt?: string; modelId?: string };
    const result = await generateTextViaAdapter({
      systemPrompt: 'Respond concisely in 1-2 sentences to verify the BiFrost provider adapter chain.',
      userPrompt: body.prompt?.trim() || 'Ping BiFrost zero-key adapter route.',
      preferredModelId: body.modelId,
    });
    return NextResponse.json({ ok: true, ...result });
  } catch (error: unknown) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'BiFrost probe failed.' },
      { status: 500 }
    );
  }
}
