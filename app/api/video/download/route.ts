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
      { error: 'Operation name is required for video download.' },
      { status: 400 }
    );
  }

  return NextResponse.json(
    {
      error: 'Zero-key clips are rendered and stored directly in browser IndexedDB.',
      zeroKey: true,
      simulated: true,
    },
    { status: 404 }
  );
}
