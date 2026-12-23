import { NextRequest, NextResponse } from 'next/server';
import { verifyAuthRequest } from '@/lib/jwtAuthServer';
import {
  getBiFrostSnapshot,
  updateAdapterConfig,
  type AdapterBackendId,
} from '@/lib/providerAdapter';

export async function GET(req: NextRequest) {
  const auth = verifyAuthRequest(req, 'mcp:read');
  const snap = getBiFrostSnapshot();
  return NextResponse.json({
    authenticated: auth.ok,
    config: {
      priority: snap.config.priority,
      ollamaConfigured: Boolean(snap.config.ollamaBaseUrl),
      comfyUiConfigured: Boolean(snap.config.comfyUiBaseUrl),
      ollamaBaseUrl: auth.ok ? snap.config.ollamaBaseUrl : '',
      comfyUiBaseUrl: auth.ok ? snap.config.comfyUiBaseUrl : '',
    },
  });
}

export async function POST(req: NextRequest) {
  const auth = verifyAuthRequest(req, 'mcp:execute');
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  try {
    const body = (await req.json()) as {
      ollamaBaseUrl?: string;
      comfyUiBaseUrl?: string;
      priority?: AdapterBackendId[];
    };
    const result = updateAdapterConfig({
      ollamaBaseUrl: body.ollamaBaseUrl,
      comfyUiBaseUrl: body.comfyUiBaseUrl,
      priority: body.priority,
    });
    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: 400 });
    }
    return NextResponse.json({ ok: true, config: result.config });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Unable to save backend settings.' },
      { status: 400 }
    );
  }
}
