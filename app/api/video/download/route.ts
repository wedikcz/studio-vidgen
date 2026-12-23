import { NextRequest, NextResponse } from 'next/server';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { operationName } = body as { operationName?: string };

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
  } catch (error: unknown) {
    return NextResponse.json(
      {
        error: 'Failed to process video download',
        details: error instanceof Error ? error.message : 'Unknown error',
      },
      { status: 500 }
    );
  }
}
