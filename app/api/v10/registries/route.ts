import { NextRequest, NextResponse } from 'next/server';
import { verifyAuthRequest } from '@/lib/jwtAuthServer';
import { MCP_TOOLS } from '@/lib/mcpGatewayServer';
import { OPEN_WEIGHT_MODELS } from '@/lib/openWeightCatalog';
import { FREE_HOSTING_GUIDE } from '@/lib/hostingGuide';
import { getBiFrostSnapshot } from '@/lib/providerAdapter';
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
  const bifrost = getBiFrostSnapshot();
  return NextResponse.json({
    zeroKey: true,
    authenticated: auth.ok,
    summary: {
      ...getFullRegistrySummary(),
      mcpTools: MCP_TOOLS.length,
      bifrostEvents: bifrost.events.length,
    },
    tools: MCP_TOOLS,
    videoEngines: VIDEO_ENGINE_REGISTRY,
    models: OPEN_WEIGHT_MODELS,
    providers: PROVIDER_REGISTRY,
    workflows: VIDEO_WORKFLOW_REGISTRY,
    cameraPresets: CAMERA_MOTION_PRESETS,
    lutPresets: LUT_GRADE_PRESETS,
    hostingGuide: FREE_HOSTING_GUIDE,
    bifrost,
  });
}
