import { NextResponse } from 'next/server';
import {
  buildStoryboardPlan,
  encodeStoryboardBase64Url,
} from '@/lib/render-adapters';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
};

interface OpenAiMessage {
  role?: string;
  content?: string | Array<{ type?: string; text?: string }>;
}

interface ChatCompletionsBody {
  model?: string;
  messages?: OpenAiMessage[];
  stream?: boolean;
}

function extractLastUserText(messages: OpenAiMessage[] | undefined): string {
  if (!Array.isArray(messages)) return 'Midnight neon rain city editorial film';
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    const m = messages[i];
    if (m?.role !== 'user') continue;
    if (typeof m.content === 'string') return m.content.trim().slice(0, 1200);
    if (Array.isArray(m.content)) {
      const textParts = m.content
        .map((part) => (typeof part?.text === 'string' ? part.text : ''))
        .join(' ')
        .trim();
      if (textParts) return textParts.slice(0, 1200);
    }
  }
  return 'Atmospheric cinematic reel with slow dolly motion';
}

function resolveSafeOrigin(req: Request): string {
  try {
    const u = new URL(req.url);
    if (u.protocol === 'http:' || u.protocol === 'https:') {
      return u.origin;
    }
  } catch {
    // ignore
  }
  return 'http://localhost:3000';
}

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

export async function POST(req: Request) {
  let rawBody: unknown;
  try {
    rawBody = await req.json();
  } catch {
    return NextResponse.json(
      { error: { message: 'Invalid JSON body', type: 'invalid_request_error' } },
      { status: 400, headers: CORS_HEADERS }
    );
  }
  if (!rawBody || typeof rawBody !== 'object' || Array.isArray(rawBody)) {
    return NextResponse.json(
      { error: { message: 'Request body must be a JSON object', type: 'invalid_request_error' } },
      { status: 400, headers: CORS_HEADERS }
    );
  }
  const body = rawBody as ChatCompletionsBody;

  const modelId = typeof body.model === 'string' ? body.model : 'studio-vidgen-seedance-2.5-pro';
  const userPrompt = extractLastUserText(body.messages);
  const storyboard = buildStoryboardPlan(userPrompt, 3);
  const origin = resolveSafeOrigin(req);
  const encoded = encodeStoryboardBase64Url(storyboard);
  const deepLink = `${origin}/?storyboard=${encoded}`;

  const markdownCard = [
    `### Studio VidGen PRO — Multi-Shot Storyboard`,
    `**Project:** ${storyboard.title}  `,
    `**Aspect Ratio:** ${storyboard.aspectRatio} · **Shots:** ${storyboard.shots.length} · **Total Duration:** ${storyboard.shots.reduce((a, s) => a + s.durationSec, 0)}s  `,
    `**Engine:** \`${modelId}\` (100% Free Local WebGPU + WebCodecs MP4)`,
    ``,
    `| # | Shot Title | Camera Rig | Lens | Duration | SFX |`,
    `|---|---|---|---|---|---|`,
    ...storyboard.shots.map(
      (s, i) =>
        `| ${i + 1} | ${s.title} | ${s.cameraCurve} | ${s.focalLengthMm}mm | ${s.durationSec}s | ${s.sfxPreset} |`
    ),
    ``,
    `[Open & Render in Studio VidGen PRO](${deepLink})`,
    ``,
    `\`\`\`json`,
    JSON.stringify(storyboard, null, 2),
    `\`\`\``,
  ].join('\n');

  const completionId = `chatcmpl-vidgen-${Date.now()}`;
  const created = Math.floor(Date.now() / 1000);

  if (body.stream) {
    const encoder = new TextEncoder();
    const chunks = markdownCard.match(/[\s\S]{1,48}/g) || [markdownCard];

    const stream = new ReadableStream({
      async start(controller) {
        const firstPayload = {
          id: completionId,
          object: 'chat.completion.chunk',
          created,
          model: modelId,
          choices: [{ index: 0, delta: { role: 'assistant', content: '' }, finish_reason: null }],
        };
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(firstPayload)}\n\n`));

        for (const piece of chunks) {
          const payload = {
            id: completionId,
            object: 'chat.completion.chunk',
            created,
            model: modelId,
            choices: [{ index: 0, delta: { content: piece }, finish_reason: null }],
          };
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(payload)}\n\n`));
          await new Promise((r) => setTimeout(r, 8));
        }

        const endPayload = {
          id: completionId,
          object: 'chat.completion.chunk',
          created,
          model: modelId,
          choices: [{ index: 0, delta: {}, finish_reason: 'stop' }],
        };
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(endPayload)}\n\n`));
        controller.enqueue(encoder.encode('data: [DONE]\n\n'));
        controller.close();
      },
    });

    return new Response(stream, {
      status: 200,
      headers: {
        ...CORS_HEADERS,
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
      },
    });
  }

  return NextResponse.json(
    {
      id: completionId,
      object: 'chat.completion',
      created,
      model: modelId,
      choices: [
        {
          index: 0,
          message: {
            role: 'assistant',
            content: markdownCard,
          },
          finish_reason: 'stop',
        },
      ],
      usage: {
        prompt_tokens: Math.ceil(userPrompt.length / 4),
        completion_tokens: Math.ceil(markdownCard.length / 4),
        total_tokens: Math.ceil((userPrompt.length + markdownCard.length) / 4),
      },
      storyboard,
      deepLink,
    },
    { headers: CORS_HEADERS }
  );
}
