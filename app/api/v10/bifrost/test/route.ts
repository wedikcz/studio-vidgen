import { NextRequest, NextResponse } from 'next/server';
import { verifyAuthRequest } from '@/lib/jwtAuthServer';
import { probeBackendConnection } from '@/lib/providerAdapter';

export async function POST(req: NextRequest) {
  const auth = verifyAuthRequest(req, 'mcp:execute');
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const body = (await req.json()) as { target?: string; url?: string };
    const target = body.target === 'comfyui' ? 'comfyui' : body.target === 'ollama' ? 'ollama' : null;
    if (!target) {
      return NextResponse.json({ error: 'Target must be "ollama" or "comfyui".' }, { status: 400 });
    }
    const result = await probeBackendConnection(target, typeof body.url === 'string' ? body.url : undefined);
    return NextResponse.json(result, { status: result.ok ? 200 : 502 });
  } catch (err: unknown) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : 'Backend probe failed.' },
      { status: 400 }
    );
  }
}
