import { NextRequest, NextResponse } from 'next/server';
import { GoogleGenAI } from '@google/genai';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { operationName } = body;

    if (!operationName) {
      return NextResponse.json(
        { error: 'Operation name is required for video download.' },
        { status: 400 }
      );
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey || operationName.includes('sim_')) {
      return NextResponse.json(
        {
          error: 'Simulated operation has no server video stream',
          simulated: true,
        },
        { status: 404 }
      );
    }

    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    const updated = await ai.operations.getVideosOperation({
      operation: { name: operationName } as any,
    });

    const downloadUri = updated.response?.generatedVideos?.[0]?.video?.uri;

    if (!downloadUri) {
      return NextResponse.json(
        { error: 'Video URI not available yet or generation failed.' },
        { status: 404 }
      );
    }

    // Fetch the MP4 video binary from Google servers using the API key
    const videoResponse = await fetch(downloadUri, {
      headers: {
        'x-goog-api-key': apiKey,
      },
    });

    if (!videoResponse.ok) {
      return NextResponse.json(
        {
          error: `Failed to retrieve video stream from provider (${videoResponse.status})`,
        },
        { status: 502 }
      );
    }

    const videoBuffer = await videoResponse.arrayBuffer();

    return new NextResponse(videoBuffer, {
      status: 200,
      headers: {
        'Content-Type': 'video/mp4',
        'Content-Length': videoBuffer.byteLength.toString(),
        'Content-Disposition': 'inline; filename="veo3-generated-video.mp4"',
        'Cache-Control': 'public, max-age=31536000, immutable',
      },
    });
  } catch (error: unknown) {
    console.error('Video download API error:', error);
    return NextResponse.json(
      {
        error: 'Failed to process video download',
        details: error instanceof Error ? error.message : 'Unknown error',
      },
      { status: 500 }
    );
  }
}
