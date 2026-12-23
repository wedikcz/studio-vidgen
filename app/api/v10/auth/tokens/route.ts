import { NextRequest, NextResponse } from 'next/server';
import {
  createScopedToken,
  listScopedTokensForOwner,
  revokeScopedToken,
  type TokenScope,
  verifyAuthRequest,
} from '@/lib/jwtAuthServer';

export async function GET(req: NextRequest) {
  const check = verifyAuthRequest(req);
  if (!check.ok) {
    return NextResponse.json({ error: check.error }, { status: check.status });
  }
  const tokens = listScopedTokensForOwner(check.auth.userId).map(
    ({ tokenHash: _omit, ...pub }) => {
      void _omit;
      return pub;
    }
  );
  return NextResponse.json({ tokens });
}

export async function POST(req: NextRequest) {
  const check = verifyAuthRequest(req);
  if (!check.ok) {
    return NextResponse.json({ error: check.error }, { status: check.status });
  }
  if (check.auth.method === 'scoped-token' && !check.auth.scopes.includes('admin')) {
    return NextResponse.json(
      { error: 'Scoped tokens cannot mint new tokens. Sign in with a JWT session.' },
      { status: 403 }
    );
  }
  try {
    const body = (await req.json()) as {
      name?: string;
      scopes?: TokenScope[];
      ttlHours?: number;
    };
    const { rawToken, record } = createScopedToken({
      ownerId: check.auth.userId,
      name: body.name || 'Agent Scoped Token',
      scopes: Array.isArray(body.scopes) ? body.scopes : ['mcp:read', 'osint:read'],
      ttlHours: Number(body.ttlHours) || 24,
    });
    const { tokenHash: _omit, ...publicRecord } = record;
    void _omit;
    return NextResponse.json(
      {
        token: rawToken, // returned once upon creation
        record: publicRecord,
      },
      { status: 201 }
    );
  } catch (error: unknown) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Unable to create scoped token.' },
      { status: 400 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  const check = verifyAuthRequest(req);
  if (!check.ok) {
    return NextResponse.json({ error: check.error }, { status: check.status });
  }
  if (check.auth.method === 'scoped-token' && !check.auth.scopes.includes('admin')) {
    return NextResponse.json(
      { error: 'Scoped tokens cannot revoke other tokens. Sign in with a JWT session.' },
      { status: 403 }
    );
  }
  const { searchParams } = new URL(req.url);
  const id = searchParams.get('id') || '';
  if (!id) {
    return NextResponse.json({ error: 'Token id is required.' }, { status: 400 });
  }
  const revoked = revokeScopedToken(check.auth.userId, id);
  if (!revoked) {
    return NextResponse.json({ error: 'Token not found or not owned by user.' }, { status: 404 });
  }
  return NextResponse.json({ ok: true, revokedId: id });
}
