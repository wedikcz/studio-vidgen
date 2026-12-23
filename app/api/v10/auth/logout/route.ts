import { NextRequest, NextResponse } from 'next/server';
import {
  ACCESS_COOKIE_NAME,
  REFRESH_COOKIE_NAME,
  clearAuthCookies,
  isSameOriginSafe,
  revokeTokenJti,
  safeDecodeCookie,
  verifyJwt,
} from '@/lib/jwtAuthServer';

export async function POST(req: NextRequest) {
  if (!isSameOriginSafe(req)) {
    return NextResponse.json({ error: 'Cross-origin request blocked.' }, { status: 403 });
  }
  const accessCookie = req.cookies.get(ACCESS_COOKIE_NAME)?.value;
  const refreshCookie = req.cookies.get(REFRESH_COOKIE_NAME)?.value;

  if (accessCookie) {
    const claims = verifyJwt(safeDecodeCookie(accessCookie));
    if (claims?.jti) revokeTokenJti(claims.jti);
  }
  if (refreshCookie) {
    const claims = verifyJwt(safeDecodeCookie(refreshCookie));
    if (claims?.jti) revokeTokenJti(claims.jti);
  }

  const res = NextResponse.json({ ok: true, revoked: true });
  clearAuthCookies(res);
  return res;
}
