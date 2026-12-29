import crypto from 'crypto';
import { z } from 'zod';
import { createTRPCRouter, baseProcedure } from '../init';
import {
  buildStoryboardPlan,
  encodeStoryboardBase64Url,
  executeCloudRender,
  getConfiguredCloudProviders,
} from '@/lib/render-adapters';
import { VERIFIED_MODEL_REGISTRY } from '@/lib/models-registry';
import { STUDIO_PROMPT_TEMPLATES, AGENT_WORKFLOW_BLUEPRINTS } from '@/lib/studioTemplates';
import { OPEN_WEIGHT_MODELS } from '@/lib/openWeightCatalog';
import {
  CAMERA_MOTION_PRESETS,
  LUT_GRADE_PRESETS,
  PROVIDER_REGISTRY,
  VIDEO_ENGINE_REGISTRY,
  VIDEO_WORKFLOW_REGISTRY,
  getFullRegistrySummary,
} from '@/lib/videoPipelineRegistry';
import { MCP_TOOLS, executeMcpTool } from '@/lib/mcpGatewayServer';
import { generateTextViaAdapter, getBiFrostSnapshot, recordBiFrostEvent } from '@/lib/providerAdapter';

interface StoredSnapshot {
  id: string;
  projectTitle: string;
  aspectRatio: '16:9' | '9:16';
  payloadJson: string;
  createdAt: string;
  shotCount: number;
}

const globalForSnapshots = globalThis as unknown as {
  __vidgenProjectSnapshots?: Map<string, StoredSnapshot>;
};
const projectSnapshots = (globalForSnapshots.__vidgenProjectSnapshots ??= new Map<string, StoredSnapshot>());

export const studioRouter = createTRPCRouter({
  health: baseProcedure.query(() => ({
    ok: true,
    engine: 'studio-vidgen-pro',
    protocol: 'trpc-v11',
    timestamp: new Date(),
  })),

  systemDiagnostics: baseProcedure.query(() => {
    const configured = getConfiguredCloudProviders();
    const registrySummary = getFullRegistrySummary();
    const bifrost = getBiFrostSnapshot();
    const memMb = Math.round(process.memoryUsage().rss / (1024 * 1024));
    return {
      ok: true,
      uptimeSec: Math.round(process.uptime()),
      serverMemoryMb: memMb,
      zeroKeyReady: true,
      trpcProtocol: 'v11-superjson',
      configured,
      registrySummary,
      mcpToolsCount: MCP_TOOLS.length,
      snapshotsStored: projectSnapshots.size,
      bifrostEventsCount: bifrost.events.length,
    };
  }),

  getCapabilities: baseProcedure.query(() => {
    const configured = getConfiguredCloudProviders();
    return {
      configured,
      adapters: {
        video_camera: configured.fal || configured.seedance || configured.gemini || configured.comfyui,
        voice_audio: configured.elevenlabs,
        lora_upscale: configured.fal || configured.replicate || configured.comfyui,
      },
      localFallbackAvailable: true,
      verifiedModels: VERIFIED_MODEL_REGISTRY.map((m) => ({
        id: m.id,
        label: m.label,
        task: m.task,
        quantization: m.quantization,
        estimatedSizeMb: m.estimatedSizeMb,
        estimatedVramMb: m.estimatedVramMb,
      })),
    };
  }),

  getPresets: baseProcedure.query(() => ({
    promptTemplates: STUDIO_PROMPT_TEMPLATES,
    workflows: AGENT_WORKFLOW_BLUEPRINTS,
    videoEngines: VIDEO_ENGINE_REGISTRY,
    cameraPresets: CAMERA_MOTION_PRESETS,
    lutPresets: LUT_GRADE_PRESETS,
    openWeightModels: OPEN_WEIGHT_MODELS,
    providers: PROVIDER_REGISTRY,
    videoWorkflows: VIDEO_WORKFLOW_REGISTRY,
  })),

  planStoryboard: baseProcedure
    .input(
      z.object({
        prompt: z.string().trim().min(2).max(1200),
        shotCount: z.number().int().min(1).max(5).default(3),
      })
    )
    .mutation(({ input, ctx }) => {
      const storyboard = buildStoryboardPlan(input.prompt, input.shotCount);
      const base64Payload = encodeStoryboardBase64Url(storyboard);
      const deepLink = `${ctx.origin}/?storyboard=${base64Payload}`;
      return {
        storyboard,
        base64Payload,
        deepLink,
      };
    }),

  cloudRender: baseProcedure
    .input(
      z.object({
        mode: z.enum(['video_camera', 'voice_audio', 'lora_upscale']).default('video_camera'),
        shotId: z.string().max(128).optional(),
        prompt: z.string().max(2000).optional(),
        cameraCurve: z.string().max(64).optional(),
        lutId: z.string().max(64).optional(),
        durationSec: z.number().min(1).max(30).optional(),
        aspectRatio: z.enum(['16:9', '9:16']).optional(),
        voiceoverText: z.string().max(2000).optional(),
        voiceId: z.string().max(128).optional(),
        loraId: z.string().max(128).optional(),
        civitaiModelId: z.string().max(64).optional(),
        civitaiVersionId: z.string().max(64).optional(),
        loraTriggerWords: z.string().max(200).optional(),
        keyframeDataUrl: z.string().max(4_000_000).optional(),
        projectTitle: z.string().max(128).optional(),
      })
    )
    .mutation(async ({ input }) => {
      return executeCloudRender(input);
    }),

  saveProjectSnapshot: baseProcedure
    .input(
      z.object({
        projectTitle: z.string().trim().min(1).max(120),
        aspectRatio: z.enum(['16:9', '9:16']),
        shotCount: z.number().int().min(1).max(50),
        payloadJson: z.string().min(2).max(2_000_000),
      })
    )
    .mutation(({ input, ctx }) => {
      const id = `snap_${crypto.randomBytes(5).toString('hex')}`;
      const record: StoredSnapshot = {
        id,
        projectTitle: input.projectTitle,
        aspectRatio: input.aspectRatio,
        shotCount: input.shotCount,
        payloadJson: input.payloadJson,
        createdAt: new Date().toISOString(),
      };
      projectSnapshots.set(id, record);
      if (projectSnapshots.size > 100) {
        const oldestKey = projectSnapshots.keys().next().value;
        if (oldestKey) projectSnapshots.delete(oldestKey);
      }
      return {
        ok: true,
        snapshotId: id,
        createdAt: record.createdAt,
        shareUrl: `${ctx.origin}/?snapshot=${id}`,
      };
    }),

  loadProjectSnapshot: baseProcedure
    .input(z.object({ snapshotId: z.string().trim().min(4).max(64) }))
    .query(({ input }) => {
      const snap = projectSnapshots.get(input.snapshotId);
      if (!snap) {
        return { ok: false as const, error: 'Snapshot not found or expired on server.' };
      }
      return {
        ok: true as const,
        snapshot: snap,
      };
    }),

  openWebUiChat: baseProcedure
    .input(
      z.object({
        prompt: z.string().trim().min(2).max(2000),
        shotCount: z.number().int().min(1).max(5).default(3),
        preferredModelId: z.string().max(64).optional(),
      })
    )
    .mutation(async ({ input, ctx }) => {
      const storyboard = buildStoryboardPlan(input.prompt, input.shotCount);
      const base64Payload = encodeStoryboardBase64Url(storyboard);
      const deepLink = `${ctx.origin}/?storyboard=${base64Payload}`;
      const directorReply = await generateTextViaAdapter({
        systemPrompt:
          'You are the Studio VidGen PRO AI Director. Briefly summarize the cinematic pacing and camera plan in 2 crisp sentences.',
        userPrompt: input.prompt,
        preferredModelId: input.preferredModelId,
      });
      return {
        ok: true,
        reply: directorReply.text,
        backend: directorReply.backend,
        provider: directorReply.provider,
        latencyMs: directorReply.latencyMs,
        storyboard,
        deepLink,
      };
    }),

  listMcpTools: baseProcedure.query(() => {
    const bifrost = getBiFrostSnapshot();
    return {
      tools: MCP_TOOLS,
      bifrost,
    };
  }),

  executeMcpTool: baseProcedure
    .input(
      z.object({
        name: z.string().trim().min(1).max(80),
        args: z.record(z.string(), z.unknown()).default({}),
      })
    )
    .mutation(async ({ input }) => {
      const spec = MCP_TOOLS.find((t) => t.name === input.name);
      if (!spec) {
        return { ok: false as const, error: `Unknown MCP tool: ${input.name}` };
      }
      const start = Date.now();
      const outcome = await executeMcpTool(input.name, input.args);
      const latencyMs = Date.now() - start;
      recordBiFrostEvent({
        backend: 'zero-key-cloud',
        provider: `tRPC MCP · ${input.name}`,
        model: spec.category,
        latencyMs,
        status: outcome.ok ? 'ok' : 'error',
        detail: outcome.ok ? 'Executed via Studio tRPC router' : outcome.error,
      });
      if (!outcome.ok) {
        return { ok: false as const, error: outcome.error, latencyMs };
      }
      return {
        ok: true as const,
        tool: spec.name,
        category: spec.category,
        latencyMs,
        data: outcome.data,
      };
    }),
});
