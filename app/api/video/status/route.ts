import { NextRequest, NextResponse } from 'next/server';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { operationName } = body as { operationName?: string };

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
  } catch (error: unknown) {
    return NextResponse.json(
      {
        error: 'Failed to check video generation status',
        details: error instanceof Error ? error.message : 'Unknown error',
      },
      { status: 500 }
    );
  }
}
