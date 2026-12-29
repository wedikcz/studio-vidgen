import { NextRequest, NextResponse } from 'next/server';

export async function POST(req: NextRequest) {
  let rawBody: unknown;
  try {
    rawBody = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }
  if (!rawBody || typeof rawBody !== 'object' || Array.isArray(rawBody)) {
    return NextResponse.json({ error: 'Request body must be a JSON object.' }, { status: 400 });
  }

  const body = rawBody as { operationName?: unknown };
  const operationName = typeof body.operationName === 'string' ? body.operationName.trim() : '';

  if (!operationName) {
    return NextResponse.json(
      { error: 'Operation name is required for status check.' },
      { status: 400 }
    );
  }

  return NextResponse.json({
    done: true,
    zeroKey: true,
    simulated: operationName.includes('sim_'),
    engine: 'open-weight-zero-key',
  });
}
