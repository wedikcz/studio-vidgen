import { NextResponse } from 'next/server';
import { getConfiguredCloudProviders } from '@/lib/render-adapters';
import { getFullRegistrySummary } from '@/lib/videoPipelineRegistry';

export const dynamic = 'force-dynamic';

export async function GET() {
  return NextResponse.json({
    ok: true,
    status: 'healthy',
    service: 'studio-vidgen-pro',
    protocol: 'next-app-router+trpc-v11',
    zeroKeyReady: true,
    uptimeSec: Math.round(process.uptime()),
    configuredCloudProviders: getConfiguredCloudProviders(),
    registries: getFullRegistrySummary(),
    timestamp: new Date().toISOString(),
  });
}
