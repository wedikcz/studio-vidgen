import { NextRequest, NextResponse } from 'next/server';
import { fetchLiveHfHub, pingHfSpace } from '@/lib/openWeightServer';
import type { OpenWeightCategory } from '@/lib/openWeightModels';

const VALID_CATEGORIES: OpenWeightCategory[] = ['text', 'image', 'video', 'audio'];

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const rawCategory = searchParams.get('category') || 'video';
  const category: OpenWeightCategory = VALID_CATEGORIES.includes(rawCategory as OpenWeightCategory)
    ? (rawCategory as OpenWeightCategory)
    : 'video';
  const query = searchParams.get('q') || '';
  const limit = Number(searchParams.get('limit') || '6');

  const result = await fetchLiveHfHub({
    category,
    query,
    limit: Number.isFinite(limit) ? limit : 6,
  });

  return NextResponse.json({
    category,
    zeroKey: true,
    ...result,
  });
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as { action?: string; spaceId?: string };
    if (body.action === 'ping' && body.spaceId) {
      const status = await pingHfSpace(body.spaceId);
      return NextResponse.json(status);
    }

    return NextResponse.json(
      { error: 'Unsupported HF hub action. Use action="ping" with spaceId.' },
      { status: 400 }
    );
  } catch (error: unknown) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'HF hub request failed.' },
      { status: 500 }
    );
  }
}
