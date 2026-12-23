import { NextRequest, NextResponse } from 'next/server';
import {
  REFRESH_COOKIE_NAME,
  findV10UserById,
  isSameOriginSafe,
  issueTokenPair,
  revokeTokenJti,
  safeDecodeCookie,
  setAuthCookies,
  verifyJwt,
} from '@/lib/jwtAuthServer';

export async function POST(req: NextRequest) {
  if (!isSameOriginSafe(req)) {
    return NextResponse.json({ error: 'Cross-origin request blocked.' }, { status: 403 });
  }
  const rawCookie = req.cookies.get(REFRESH_COOKIE_NAME)?.value;
  if (!rawCookie) {
    return NextResponse.json({ error: 'Missing refresh token cookie.' }, { status: 401 });
  }

  const refreshClaims = verifyJwt(safeDecodeCookie(rawCookie), 'refresh');
  if (!refreshClaims) {
    return NextResponse.json({ error: 'Refresh token invalid, expired, or rotated.' }, { status: 401 });
  }

  const user = findV10UserById(refreshClaims.sub);
  if (!user) {
    return NextResponse.json({ error: 'User account no longer exists.' }, { status: 401 });
  }

  // Rotate refresh token: revoke old JTI immediately and issue a fresh pair
  revokeTokenJti(refreshClaims.jti);
  const pair = issueTokenPair(user);

  const res = NextResponse.json({
    rotated: true,
    user: { id: user.id, email: user.email, name: user.name, role: user.role },
    scopes: pair.accessClaims.scopes,
    accessExpiresAt: pair.accessClaims.exp,
    refreshExpiresAt: pair.refreshClaims.exp,
  });
  setAuthCookies(res, pair.accessToken, pair.refreshToken);
  return res;
}
