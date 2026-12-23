import { NextRequest, NextResponse } from 'next/server';
import { verifyAuthRequest } from '@/lib/jwtAuthServer';
import {
  deleteWebhook,
  dispatchSignedWebhook,
  listWebhooksForOwner,
  registerWebhook,
} from '@/lib/mcpGatewayServer';

export async function GET(req: NextRequest) {
  const auth = verifyAuthRequest(req, 'webhook:write');
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  return NextResponse.json({ webhooks: listWebhooksForOwner(auth.auth.userId) });
}

export async function POST(req: NextRequest) {
  const auth = verifyAuthRequest(req, 'webhook:write');
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  try {
    const body = (await req.json()) as {
      action?: 'create' | 'test';
      targetUrl?: string;
      events?: string[];
    };

    if (body.action === 'test') {
      const deliveries = await dispatchSignedWebhook(auth.auth.userId, 'webhook.test', {
        actor: auth.auth.email,
        note: 'HMAC-SHA256 signed verification ping',
      });
      return NextResponse.json({ ok: true, deliveries });
    }

    const result = registerWebhook({
      ownerId: auth.auth.userId,
      targetUrl: body.targetUrl || '',
      events: body.events,
    });
    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: 400 });
    }
    return NextResponse.json(
      {
        webhook: result.webhook,
        signingSecret: result.signingSecret, // returned once
      },
      { status: 201 }
    );
  } catch (error: unknown) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Webhook request failed.' },
      { status: 400 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  const auth = verifyAuthRequest(req, 'webhook:write');
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  const { searchParams } = new URL(req.url);
  const id = searchParams.get('id') || '';
  if (!id) {
    return NextResponse.json({ error: 'Webhook id is required.' }, { status: 400 });
  }
  const removed = deleteWebhook(auth.auth.userId, id);
  if (!removed) {
    return NextResponse.json({ error: 'Webhook not found.' }, { status: 404 });
  }
  return NextResponse.json({ ok: true, deletedId: id });
}
