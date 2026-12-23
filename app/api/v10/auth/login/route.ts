import { NextRequest, NextResponse } from 'next/server';
import {
  authenticateV10Password,
  issueTokenPair,
  setAuthCookies,
} from '@/lib/jwtAuthServer';

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as { email?: string; password?: string };
    const user = authenticateV10Password(body.email || '', body.password || '');
    if (!user) {
      return NextResponse.json({ error: 'Invalid email or password.' }, { status: 401 });
    }

    const pair = issueTokenPair(user);
    const res = NextResponse.json({
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
      },
      scopes: pair.accessClaims.scopes,
      accessExpiresAt: pair.accessClaims.exp,
      refreshExpiresAt: pair.refreshClaims.exp,
    });
    setAuthCookies(res, pair.accessToken, pair.refreshToken);
    return res;
  } catch (error: unknown) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Login failed.' },
      { status: 400 }
    );
  }
}
