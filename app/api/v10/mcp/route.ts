import { NextRequest, NextResponse } from 'next/server';
import { verifyAuthRequest } from '@/lib/jwtAuthServer';
import {
  MCP_TOOLS,
  dispatchSignedWebhook,
  executeMcpTool,
} from '@/lib/mcpGatewayServer';
import { recordBiFrostEvent } from '@/lib/providerAdapter';
import { OPEN_WEIGHT_MODELS } from '@/lib/openWeightCatalog';
import {
  CAMERA_MOTION_PRESETS,
  LUT_GRADE_PRESETS,
  PROVIDER_REGISTRY,
  VIDEO_ENGINE_REGISTRY,
  VIDEO_WORKFLOW_REGISTRY,
  getFullRegistrySummary,
} from '@/lib/videoPipelineRegistry';

export async function GET(req: NextRequest) {
  const auth = verifyAuthRequest(req, 'mcp:read');
  // Public catalog metadata only; executing tools enforces scope checks on POST
  return NextResponse.json({
    protocol: 'mcp-jsonrpc-2.0',
    authenticated: auth.ok,
    zeroKey: true,
    requiresScopeForExecute: 'mcp:execute / osint:read / ai:generate',
    summary: {
      ...getFullRegistrySummary(),
      mcpTools: MCP_TOOLS.length,
    },
    tools: MCP_TOOLS,
    registries: {
      videoEngines: VIDEO_ENGINE_REGISTRY,
      models: OPEN_WEIGHT_MODELS,
      providers: PROVIDER_REGISTRY,
      workflows: VIDEO_WORKFLOW_REGISTRY,
      cameraPresets: CAMERA_MOTION_PRESETS,
      lutPresets: LUT_GRADE_PRESETS,
    },
  });
}

export async function POST(req: NextRequest) {
  let rawBody: unknown;
  try {
    rawBody = await req.json();
  } catch {
    return NextResponse.json(
      { jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } },
      { status: 400 }
    );
  }
  if (!rawBody || typeof rawBody !== 'object' || Array.isArray(rawBody)) {
    return NextResponse.json(
      { jsonrpc: '2.0', id: null, error: { code: -32600, message: 'Invalid Request' } },
      { status: 400 }
    );
  }

  const body = rawBody as {
    jsonrpc?: string;
    id?: string | number | null;
    method?: string;
    params?: Record<string, unknown>;
  };

  const id = body.id ?? null;
  const method = typeof body.method === 'string' ? body.method : '';

  if (method === 'initialize') {
    return NextResponse.json({
      jsonrpc: '2.0',
      id,
      result: {
        protocolVersion: '2025-03-26',
        serverInfo: { name: 'All-in-One MCP Agent Gateway v10', version: '10.0.0' },
        capabilities: { tools: {}, resources: {} },
      },
    });
  }

  if (method === 'ping') {
    return NextResponse.json({ jsonrpc: '2.0', id, result: { pong: true, ts: Date.now() } });
  }

  if (method === 'tools/list') {
    const auth = verifyAuthRequest(req, 'mcp:read');
    if (!auth.ok) {
      return NextResponse.json(
        { jsonrpc: '2.0', id, error: { code: -32001, message: auth.error } },
        { status: auth.status }
      );
    }
    return NextResponse.json({ jsonrpc: '2.0', id, result: { tools: MCP_TOOLS } });
  }

  if (method === 'registries/list') {
    return NextResponse.json({
      jsonrpc: '2.0',
      id,
      result: {
        summary: { ...getFullRegistrySummary(), mcpTools: MCP_TOOLS.length },
        videoEngines: VIDEO_ENGINE_REGISTRY,
        models: OPEN_WEIGHT_MODELS,
        providers: PROVIDER_REGISTRY,
        workflows: VIDEO_WORKFLOW_REGISTRY,
        cameraPresets: CAMERA_MOTION_PRESETS,
        lutPresets: LUT_GRADE_PRESETS,
      },
    });
  }

  if (method === 'tools/call') {
    const toolName = String(body.params?.name || '');
    const toolArgs = (body.params?.arguments || {}) as Record<string, unknown>;
    const spec = MCP_TOOLS.find((t) => t.name === toolName);
    if (!spec) {
      return NextResponse.json(
        { jsonrpc: '2.0', id, error: { code: -32601, message: `Unknown tool: ${toolName}` } },
        { status: 404 }
      );
    }

    const auth = verifyAuthRequest(req, spec.requiredScope);
    if (!auth.ok) {
      return NextResponse.json(
        { jsonrpc: '2.0', id, error: { code: -32001, message: auth.error } },
        { status: auth.status }
      );
    }

    const start = Date.now();
    const outcome = await executeMcpTool(toolName, toolArgs);
    const latencyMs = Date.now() - start;

    recordBiFrostEvent({
      backend: 'zero-key-cloud',
      provider: `MCP · ${toolName}`,
      model: spec.category,
      latencyMs,
      status: outcome.ok ? 'ok' : 'error',
      detail: outcome.ok
        ? `Executed by ${auth.auth.method} (${auth.auth.email})`
        : outcome.error,
    });

    if (outcome.ok) {
      // Fire signed webhooks asynchronously without blocking JSON-RPC reply
      void dispatchSignedWebhook(auth.auth.userId, 'mcp.tool.executed', {
        tool: toolName,
        latencyMs,
        actor: auth.auth.email,
      });
      return NextResponse.json({
        jsonrpc: '2.0',
        id,
        result: {
          content: [{ type: 'json', json: outcome.data }],
          latencyMs,
          zeroKey: true,
        },
      });
    }

    return NextResponse.json(
      { jsonrpc: '2.0', id, error: { code: -32000, message: outcome.error } },
      { status: 502 }
    );
  }

  return NextResponse.json(
    { jsonrpc: '2.0', id, error: { code: -32601, message: `Method not found: ${method}` } },
    { status: 404 }
  );
}
