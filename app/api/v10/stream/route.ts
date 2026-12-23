import { NextRequest } from 'next/server';
import { verifyAuthRequest } from '@/lib/jwtAuthServer';
import { getBiFrostSnapshot, subscribeBiFrostEvents } from '@/lib/providerAdapter';

export async function GET(req: NextRequest) {
  const auth = verifyAuthRequest(req, 'stream:read');
  if (!auth.ok) {
    return new Response(JSON.stringify({ error: auth.error }), {
      status: auth.status,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    start(controller) {
      const send = (event: string, data: unknown) => {
        if (req.signal.aborted) return;
        try {
          controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
        } catch {
          // disconnected
        }
      };

      send('connected', {
        channel: 'v10-sse-duplex',
        actor: auth.auth.email,
        method: auth.auth.method,
        scopes: auth.auth.scopes,
        snapshot: getBiFrostSnapshot(),
      });

      const unsubscribe = subscribeBiFrostEvents((ev) => {
        send('bifrost', ev);
      });

      const heartbeat = setInterval(() => {
        send('heartbeat', { ts: new Date().toISOString() });
      }, 15000);

      req.signal.addEventListener(
        'abort',
        () => {
          clearInterval(heartbeat);
          unsubscribe();
          try {
            controller.close();
          } catch {
            // already closed
          }
        },
        { once: true }
      );
    },
  });

  return new Response(stream, {
    status: 200,
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    },
  });
}
