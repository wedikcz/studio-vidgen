import { NextRequest, NextResponse } from 'next/server';
import { verifyAuthRequest } from '@/lib/jwtAuthServer';

export async function GET(req: NextRequest) {
  const check = verifyAuthRequest(req);
  if (!check.ok) {
    return NextResponse.json({ authenticated: false, error: check.error }, { status: check.status });
  }
  return NextResponse.json({
    authenticated: true,
    session: check.auth,
  });
}
