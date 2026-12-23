import { NextRequest, NextResponse } from 'next/server';
import {
  issueTokenPair,
  registerV10User,
  setAuthCookies,
} from '@/lib/jwtAuthServer';

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      email?: string;
      password?: string;
      name?: string;
    };

    const result = registerV10User({
      email: body.email || '',
      password: body.password || '',
      name: body.name,
    });

    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: 400 });
    }

    const pair = issueTokenPair(result.user);
    const res = NextResponse.json(
      {
        user: {
          id: result.user.id,
          email: result.user.email,
          name: result.user.name,
          role: result.user.role,
        },
        scopes: pair.accessClaims.scopes,
        accessExpiresAt: pair.accessClaims.exp,
        refreshExpiresAt: pair.refreshClaims.exp,
      },
      { status: 201 }
    );
    setAuthCookies(res, pair.accessToken, pair.refreshToken);
    return res;
  } catch (error: unknown) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Registration failed.' },
      { status: 400 }
    );
  }
}
