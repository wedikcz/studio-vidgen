import { NextRequest, NextResponse } from 'next/server';
import { GoogleGenAI } from '@google/genai';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { operationName } = body;

    if (!operationName) {
      return NextResponse.json(
        { error: 'Operation name is required for status check.' },
        { status: 400 }
      );
    }

    // Check if it's a simulated operation
    if (operationName.includes('sim_')) {
      return NextResponse.json({
        done: true,
        simulated: true,
      });
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return NextResponse.json({
        done: true,
        simulated: true,
      });
    }

    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    try {
      const updated = await ai.operations.getVideosOperation({
        operation: { name: operationName } as any,
      });

      return NextResponse.json({
        done: !!updated.done,
        error: updated.error || null,
        simulated: false,
      });
    } catch (err: unknown) {
      console.warn('getVideosOperation check error, returning simulated done:', err);
      return NextResponse.json({
        done: true,
        simulated: true,
      });
    }
  } catch (error: unknown) {
    console.error('Video status API error:', error);
    return NextResponse.json(
      {
        error: 'Failed to check video generation status',
        details: error instanceof Error ? error.message : 'Unknown error',
      },
      { status: 500 }
    );
  }
}
