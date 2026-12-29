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
    const body = rawBody as { prompt?: unknown; modelId?: unknown };
    const prompt = typeof body.prompt === 'string' ? body.prompt.trim() : '';
    const modelId = typeof body.modelId === 'string' ? body.modelId : undefined;
    const result = await generateTextViaAdapter({
      systemPrompt: 'Respond concisely in 1-2 sentences to verify the BiFrost provider adapter chain.',
      userPrompt: prompt || 'Ping BiFrost zero-key adapter route.',
      preferredModelId: modelId,
    });
    return NextResponse.json({ ok: true, ...result });
  } catch (error: unknown) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'BiFrost probe failed.' },
      { status: 502 }
    );
  }
}
