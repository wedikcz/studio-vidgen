export type CloudAdapterMode = 'video_camera' | 'voice_audio' | 'lora_upscale';

export interface RenderRequestInput {
  mode?: CloudAdapterMode;
  shotId?: string;
  prompt?: string;
  cameraCurve?: string;
  lutId?: string;
  durationSec?: number;
  aspectRatio?: '16:9' | '9:16';
  voiceoverText?: string;
  voiceId?: string;
  loraId?: string;
  civitaiModelId?: string;
  civitaiVersionId?: string;
  loraTriggerWords?: string;
  keyframeDataUrl?: string;
  projectTitle?: string;
}

export interface SanitizedLoraRef {
  loraId: string;
  civitaiModelId: string;
  civitaiVersionId: string;
  triggerWords: string;
}

export interface PlannedShot {
  title: string;
  prompt: string;
  durationSec: number;
  cameraCurve: string;
  focalLengthMm: 24 | 35 | 50 | 85;
  lutId: string;
  voiceoverText: string;
  sfxPreset: string;
}

export interface PlannedStoryboard {
  title: string;
  aspectRatio: '16:9' | '9:16';
  shots: PlannedShot[];
}

export function getConfiguredCloudProviders() {
  return {
    gemini: Boolean(process.env.GEMINI_API_KEY?.trim()),
    seedance: Boolean(process.env.SEEDANCE_API_KEY?.trim()),
    fal: Boolean(process.env.FAL_API_KEY?.trim()),
    elevenlabs: Boolean(process.env.ELEVENLABS_API_KEY?.trim()),
    replicate: Boolean(process.env.REPLICATE_API_TOKEN?.trim()),
    comfyui: Boolean(process.env.COMFYUI_BASE_URL?.trim()),
  };
}

export function sanitizeLoraRef(body: RenderRequestInput): SanitizedLoraRef {
  const cleanId = (val: unknown, max: number) =>
    typeof val === 'string' ? val.trim().replace(/[^a-zA-Z0-9._:/-]/g, '').slice(0, max) : '';
  const cleanWords = (val: unknown, max: number) =>
    typeof val === 'string' ? val.trim().replace(/[\r\n<>]/g, ' ').slice(0, max) : '';

  return {
    loraId: cleanId(body.loraId, 128),
    civitaiModelId: cleanId(body.civitaiModelId, 64),
    civitaiVersionId: cleanId(body.civitaiVersionId, 64),
    triggerWords: cleanWords(body.loraTriggerWords, 200),
  };
}

export function buildLoraSummaryTag(ref: SanitizedLoraRef): string {
  const parts: string[] = [];
  if (ref.civitaiModelId) {
    parts.push(`civitai:${ref.civitaiModelId}${ref.civitaiVersionId ? `@${ref.civitaiVersionId}` : ''}`);
  } else if (ref.loraId) {
    parts.push(ref.loraId);
  }
  return parts.join(' ');
}

function pickMoodSettings(prompt: string): {
  lutId: string;
  sfxPreset: string;
  aspectRatio: '16:9' | '9:16';
} {
  const lower = prompt.toLowerCase();
  const aspectRatio: '16:9' | '9:16' =
    lower.includes('vertical') || lower.includes('9:16') || lower.includes('reel') || lower.includes('tiktok')
      ? '9:16'
      : '16:9';

  if (lower.includes('cyber') || lower.includes('neon') || lower.includes('sci-fi') || lower.includes('future')) {
    return { lutId: 'cyberpunk-neon', sfxPreset: 'sci-fi-hum', aspectRatio };
  }
  if (lower.includes('golden') || lower.includes('sunset') || lower.includes('desert') || lower.includes('luxury')) {
    return { lutId: 'kodak-2383', sfxPreset: 'wind', aspectRatio };
  }
  if (lower.includes('forest') || lower.includes('mountain') || lower.includes('nature') || lower.includes('alpine')) {
    return { lutId: 'arri-log-c', sfxPreset: 'wind', aspectRatio };
  }
  if (lower.includes('rain') || lower.includes('storm') || lower.includes('noir') || lower.includes('night')) {
    return { lutId: 'imax-teal-orange', sfxPreset: 'rain', aspectRatio };
  }
  return { lutId: 'imax-teal-orange', sfxPreset: 'cinematic-riser', aspectRatio };
}

export function buildStoryboardPlan(userPrompt: string, shotCount: number = 3): PlannedStoryboard {
  const cleanPrompt = userPrompt.trim() || 'Midnight neon rain city editorial film';
  const { lutId, sfxPreset, aspectRatio } = pickMoodSettings(cleanPrompt);
  const shortTitle =
    cleanPrompt.length > 48 ? `${cleanPrompt.slice(0, 45).trim()}...` : cleanPrompt;

  const templates: PlannedShot[] = [
    {
      title: 'Establishing Atmosphere',
      prompt: `Wide establishing shot: ${cleanPrompt}. Atmospheric depth, rich volumetric lighting, 24mm anamorphic lens, subtle film grain.`,
      durationSec: 4,
      cameraCurve: 'dolly-in',
      focalLengthMm: 24,
      lutId,
      voiceoverText: `Setting the stage: ${shortTitle}.`,
      sfxPreset,
    },
    {
      title: 'Character & Subject Motion',
      prompt: `Intimate midground study extending previous frame: ${cleanPrompt}. Shallow depth of field, warm rim highlight, crisp cinema texture.`,
      durationSec: 4,
      cameraCurve: 'orbit-right',
      focalLengthMm: 85,
      lutId,
      voiceoverText: 'Every detail sharpens as the camera glides closer.',
      sfxPreset: sfxPreset === 'rain' ? 'rain' : 'sci-fi-hum',
    },
    {
      title: 'Climax Reveal',
      prompt: `Dynamic pull-back and rising reveal: ${cleanPrompt}. Dramatic horizon glow, layered foreground parallax, polished theatrical grade.`,
      durationSec: 4,
      cameraCurve: 'fpv-drone',
      focalLengthMm: 35,
      lutId,
      voiceoverText: 'One final sweep brings the entire world into view.',
      sfxPreset: 'cinematic-riser',
    },
    {
      title: 'Kinetic Whip Transition',
      prompt: `Fast dynamic lateral sweep through atmospheric foreground: ${cleanPrompt}. Subtle motion streaks, anamorphic flare, rich contrast.`,
      durationSec: 3,
      cameraCurve: 'whip-pan',
      focalLengthMm: 50,
      lutId,
      voiceoverText: 'Momentum builds toward the horizon.',
      sfxPreset: 'impact-hit',
    },
    {
      title: 'Elevated Crane Finale',
      prompt: `High crane ascent revealing full environment scale: ${cleanPrompt}. Layered mist, crisp backlit silhouettes, 35mm cinema finish.`,
      durationSec: 5,
      cameraCurve: 'crane-up',
      focalLengthMm: 35,
      lutId,
      voiceoverText: 'Quiet settles as the final frame holds.',
      sfxPreset,
    },
  ];

  const clamped = Math.max(1, Math.min(templates.length, shotCount));
  return {
    title: shortTitle,
    aspectRatio,
    shots: templates.slice(0, clamped),
  };
}

export function encodeStoryboardBase64Url(storyboard: PlannedStoryboard): string {
  return Buffer.from(JSON.stringify(storyboard), 'utf8')
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

async function runFalVideoAdapter(body: RenderRequestInput, apiKey: string) {
  const prompt = `${body.prompt || 'Cinematic scene'}. Camera motion: ${body.cameraCurve || 'dolly-in'}. Grade: ${body.lutId || 'imax-teal-orange'}.`;
  const res = await fetch('https://queue.fal.run/fal-ai/kling-video/v1.6/standard/text-to-video', {
    method: 'POST',
    headers: {
      Authorization: `Key ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      prompt: prompt.slice(0, 1000),
      duration: String(Math.min(10, Math.max(5, Number(body.durationSec) || 5))),
      aspect_ratio: body.aspectRatio === '9:16' ? '9:16' : '16:9',
    }),
    signal: AbortSignal.timeout(12000),
  });
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) throw new Error(`Fal.ai returned HTTP ${res.status}`);
  return {
    provider: 'fal-kling-3d',
    jobId: String(data.request_id || data.id || ''),
    status: 'queued',
    statusUrl: typeof data.status_url === 'string' ? data.status_url : undefined,
    message: 'Cloud Master video job submitted to Fal.ai queue.',
  };
}

async function runSeedanceAdapter(body: RenderRequestInput, apiKey: string) {
  const res = await fetch('https://ark.cn-beijing.volces.com/api/v3/contents/generations/tasks', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: 'doubao-seedance-1-0-pro',
      content: [
        {
          type: 'text',
          text: `${body.prompt || 'Cinematic video shot'} --ratio ${body.aspectRatio || '16:9'} --dur ${Math.min(10, Math.max(4, Number(body.durationSec) || 5))}`,
        },
      ],
    }),
    signal: AbortSignal.timeout(12000),
  });
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) throw new Error(`Seedance API returned HTTP ${res.status}`);
  return {
    provider: 'bytedance-seedance',
    jobId: String(data.id || ''),
    status: 'queued',
    message: 'Seedance Pro cloud video task submitted.',
  };
}

async function runGeminiVeoAdapter(body: RenderRequestInput, apiKey: string) {
  const prompt = `${body.prompt || 'Cinematic shot'}. Camera: ${body.cameraCurve || 'dolly-in'}.`;
  const res = await fetch(
    'https://generativelanguage.googleapis.com/v1beta/models/veo-2.0-generate-001:predictLongRunning',
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      body: JSON.stringify({
        instances: [{ prompt: prompt.slice(0, 1000) }],
        parameters: {
          aspectRatio: body.aspectRatio === '9:16' ? '9:16' : '16:9',
          durationSeconds: Math.min(8, Math.max(5, Number(body.durationSec) || 5)),
        },
      }),
      signal: AbortSignal.timeout(12000),
    }
  );
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) throw new Error(`Gemini Veo endpoint returned HTTP ${res.status}`);
  return {
    provider: 'google-veo',
    jobId: String(data.name || ''),
    status: 'queued',
    message: 'Cloud Master video generation submitted to Google Veo.',
  };
}

async function runElevenLabsAdapter(body: RenderRequestInput, apiKey: string) {
  const text = (body.voiceoverText || body.prompt || '').trim().slice(0, 1200);
  if (!text) {
    throw new Error('Provide voiceoverText before requesting ElevenLabs synthesis.');
  }
  const safeVoiceId = (body.voiceId || '21m00Tcm4TlvDq8ikWAM').replace(/[^a-zA-Z0-9_-]/g, '');
  const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${safeVoiceId}`, {
    method: 'POST',
    headers: {
      'xi-api-key': apiKey,
      'Content-Type': 'application/json',
      Accept: 'audio/mpeg',
    },
    body: JSON.stringify({
      text,
      model_id: 'eleven_multilingual_v2',
      voice_settings: { stability: 0.5, similarity_boost: 0.78 },
    }),
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) throw new Error(`ElevenLabs returned HTTP ${res.status}`);
  const audioBuf = await res.arrayBuffer();
  const base64Audio = Buffer.from(audioBuf).toString('base64');
  return {
    provider: 'elevenlabs-multilingual-v2',
    status: 'completed',
    audioDataUrl: `data:audio/mpeg;base64,${base64Audio}`,
    message: 'Studio voiceover generated via ElevenLabs.',
  };
}

async function runReplicateUpscaleAdapter(body: RenderRequestInput, token: string) {
  const loraRef = sanitizeLoraRef(body);
  const inputPayload: Record<string, unknown> = {
    image: body.keyframeDataUrl || undefined,
    scale: 4,
    face_enhance: true,
  };
  if (loraRef.triggerWords) inputPayload.prompt_hint = loraRef.triggerWords;
  const loraTag = buildLoraSummaryTag(loraRef);
  if (loraTag) inputPayload.lora_ref = loraTag;

  const res = await fetch('https://api.replicate.com/v1/predictions', {
    method: 'POST',
    headers: {
      Authorization: `Token ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ model: 'nightmareai/real-esrgan', input: inputPayload }),
    signal: AbortSignal.timeout(12000),
  });
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) throw new Error(`Replicate returned HTTP ${res.status}`);
  return {
    provider: 'replicate-upscale-4k',
    jobId: String(data.id || ''),
    status: String(data.status || 'queued'),
    loraRef: loraTag || undefined,
    message: '4K Upscale job submitted to Replicate.',
  };
}

async function runFalUpscaleAdapter(body: RenderRequestInput, apiKey: string) {
  const loraRef = sanitizeLoraRef(body);
  const loraTag = buildLoraSummaryTag(loraRef);
  const payload: Record<string, unknown> = {
    image_url: body.keyframeDataUrl,
    upscaling_factor: 4,
  };
  if (loraTag) payload.lora_ref = loraTag;
  if (loraRef.triggerWords) payload.trigger_words = loraRef.triggerWords;

  const res = await fetch('https://queue.fal.run/fal-ai/aura-sr', {
    method: 'POST',
    headers: {
      Authorization: `Key ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(12000),
  });
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) throw new Error(`Fal AuraSR returned HTTP ${res.status}`);
  return {
    provider: 'fal-aurasr-4k',
    jobId: String(data.request_id || ''),
    status: 'queued',
    loraRef: loraTag || undefined,
    message: 'Generative 4K upscale submitted to Fal AuraSR.',
  };
}

async function runComfyUiLoraAdapter(body: RenderRequestInput, baseUrl: string) {
  const parsed = new URL(baseUrl);
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('COMFYUI_BASE_URL must use http:// or https://');
  }
  const loraRef = sanitizeLoraRef(body);
  const endpoint = `${parsed.origin}/prompt`;
  const promptText = loraRef.triggerWords
    ? `${loraRef.triggerWords}, ${body.prompt || 'Cinematic scene'}`
    : body.prompt || 'Cinematic scene';

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      prompt: {
        metadata: {
          source: 'studio-vidgen-pro',
          shotId: body.shotId || '',
          promptText: promptText.slice(0, 1000),
          loraId: loraRef.loraId || undefined,
          civitaiModelId: loraRef.civitaiModelId || undefined,
          civitaiVersionId: loraRef.civitaiVersionId || undefined,
          triggerWords: loraRef.triggerWords || undefined,
        },
      },
    }),
    signal: AbortSignal.timeout(10000),
  });
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) throw new Error(`ComfyUI returned HTTP ${res.status}`);
  return {
    provider: 'comfyui-self-hosted',
    jobId: String(data.prompt_id || ''),
    status: 'queued',
    loraRef: buildLoraSummaryTag(loraRef) || undefined,
    message: 'Custom LoRA metadata forwarded to self-hosted ComfyUI.',
  };
}

export interface CloudRenderExecutionResult {
  ok: boolean;
  mode: CloudAdapterMode;
  status: 'queued' | 'completed' | 'fallback_open_weight' | 'fallback_local_voice' | 'needs_config' | 'upstream_error';
  configured: ReturnType<typeof getConfiguredCloudProviders>;
  provider?: string;
  jobId?: string;
  statusUrl?: string;
  audioDataUrl?: string;
  keyframeDataUrl?: string;
  enhancedPrompt?: string;
  upstreamNote?: string;
  loraRef?: string;
  requiredKeys?: string[];
  message: string;
  httpStatus?: number;
}

async function runZeroKeyVideoSuperStudioFallback(
  body: RenderRequestInput,
  mode: CloudAdapterMode,
  configured: ReturnType<typeof getConfiguredCloudProviders>,
  upstreamNote?: string
): Promise<CloudRenderExecutionResult> {
  const { generateTextViaAdapter, recordBiFrostEvent } = await import('./providerAdapter');
  const { cleanDiffusionPrompt, fetchPollinationsImageWithFallback } = await import('./pollinations');

  const rawPrompt = (body.prompt || 'Cinematic scene with atmospheric lighting').trim();
  const cameraCue = body.cameraCurve || 'dolly-in';
  const lutCue = body.lutId || 'imax-teal-orange';
  const loraRef = sanitizeLoraRef(body);
  const loraTag = buildLoraSummaryTag(loraRef);

  const started = Date.now();
  let enhancedPrompt = `${rawPrompt}. Camera motion: ${cameraCue}. Color grade: ${lutCue}.`;

  try {
    const promptDir = await generateTextViaAdapter({
      systemPrompt:
        'You are a cinema director of photography. Rewrite the shot prompt into one vivid visual sentence (<260 chars) specifying lens, lighting, texture, and motion.',
      userPrompt: `Shot: ${rawPrompt}. Camera: ${cameraCue}. LUT: ${lutCue}.${loraRef.triggerWords ? ` LoRA triggers: ${loraRef.triggerWords}` : ''}`,
    });
    if (promptDir.text?.trim()) {
      enhancedPrompt = cleanDiffusionPrompt(promptDir.text, 340);
    }
  } catch {
    // Keep concise enhancedPrompt fallback
  }

  const width = body.aspectRatio === '9:16' ? 576 : 768;
  const height = body.aspectRatio === '9:16' ? 1024 : 432;
  const imgResult = await fetchPollinationsImageWithFallback({
    prompt: cleanDiffusionPrompt(`${loraRef.triggerWords ? `${loraRef.triggerWords}, ` : ''}${enhancedPrompt}`, 380),
    width,
    height,
    seed: Math.floor(Math.random() * 90000) + 10000,
    models: ['flux-realism', 'turbo'],
    timeoutMs: 6500,
  });

  const latencyMs = Date.now() - started;
  recordBiFrostEvent({
    backend: 'zero-key-cloud',
    provider: imgResult.imageUrl ? imgResult.provider : 'Local Super-Studio Failover',
    model: imgResult.imageUrl ? imgResult.modelUsed : 'webgpu-procedural-ready',
    latencyMs,
    status: 'fallback',
    detail: upstreamNote || 'Smart zero-key Open-Weight failover completed',
  });

  return {
    ok: true,
    mode,
    status: 'fallback_open_weight',
    configured,
    provider: imgResult.imageUrl ? imgResult.provider : 'open-weight-super-studio',
    keyframeDataUrl: imgResult.imageUrl || undefined,
    enhancedPrompt,
    loraRef: loraTag || undefined,
    upstreamNote,
    httpStatus: 200,
    message: imgResult.imageUrl
      ? `Smart Zero-Key Open-Weight failover synthesized a fresh cinema anchor (${imgResult.provider}) and upgraded shot prompt.${upstreamNote ? ` (${upstreamNote})` : ''}`
      : `Smart failover upgraded the cinema prompt for Local WebGPU / WebGL2 rendering.${upstreamNote ? ` (${upstreamNote})` : ''}`,
  };
}

export async function executeCloudRender(body: RenderRequestInput): Promise<CloudRenderExecutionResult> {
  const mode: CloudAdapterMode =
    body.mode === 'voice_audio' || body.mode === 'lora_upscale' ? body.mode : 'video_camera';
  const configured = getConfiguredCloudProviders();
  let upstreamNote: string | undefined;

  if (mode === 'video_camera') {
    if (process.env.FAL_API_KEY?.trim()) {
      try {
        const result = await runFalVideoAdapter(body, process.env.FAL_API_KEY.trim());
        return { ok: true, mode, configured, ...result, status: 'queued' };
      } catch (err) {
        upstreamNote = err instanceof Error ? err.message : 'Fal adapter unavailable';
      }
    }
    if (process.env.SEEDANCE_API_KEY?.trim()) {
      try {
        const result = await runSeedanceAdapter(body, process.env.SEEDANCE_API_KEY.trim());
        return { ok: true, mode, configured, ...result, status: 'queued' };
      } catch (err) {
        upstreamNote = err instanceof Error ? err.message : 'Seedance adapter unavailable';
      }
    }
    if (process.env.GEMINI_API_KEY?.trim()) {
      try {
        const result = await runGeminiVeoAdapter(body, process.env.GEMINI_API_KEY.trim());
        return { ok: true, mode, configured, ...result, status: 'queued' };
      } catch (err) {
        upstreamNote = err instanceof Error ? err.message : 'Gemini Veo endpoint unavailable on this key';
      }
    }

    return runZeroKeyVideoSuperStudioFallback(
      body,
      mode,
      configured,
      upstreamNote || 'Zero-Key Open-Weight Super-Studio mode active'
    );
  }

  if (mode === 'voice_audio') {
    if (process.env.ELEVENLABS_API_KEY?.trim()) {
      try {
        const result = await runElevenLabsAdapter(body, process.env.ELEVENLABS_API_KEY.trim());
        return { ok: true, mode, configured, ...result, status: 'completed' };
      } catch (err) {
        upstreamNote = err instanceof Error ? err.message : 'ElevenLabs adapter unavailable';
      }
    }

    // Smart zero-key audio failover (HF Kokoro Space -> Local Kokoro-82M / SpeechT5)
    const text = (body.voiceoverText || body.prompt || '').trim().slice(0, 600);
    if (text) {
      try {
        const { callHfGradioZeroKey } = await import('./openWeightServer');
        const hfAudio = await callHfGradioZeroKey({
          spaceId: 'hexgrad/Kokoro-TTS',
          endpoint: 'generate_first',
          data: [text, body.voiceId || 'af_heart', 1.0],
          timeoutMs: 7000,
        });
        if (hfAudio.ok) {
          return {
            ok: true,
            mode,
            status: 'fallback_local_voice',
            configured,
            provider: 'hf-kokoro-82m-zero-key',
            upstreamNote,
            httpStatus: 200,
            message: 'Smart Zero-Key Kokoro-82M voice pipeline ready — synthesizing local audio track.',
          };
        }
      } catch {
        // Fall cleanly to local browser Kokoro/SpeechT5 worker
      }
    }

    return {
      ok: true,
      mode,
      status: 'fallback_local_voice',
      configured,
      provider: 'local-kokoro-speecht5',
      upstreamNote,
      requiredKeys: ['ELEVENLABS_API_KEY'],
      httpStatus: 200,
      message: upstreamNote
        ? `ElevenLabs unavailable (${upstreamNote}); switched automatically to free local Kokoro-82M / SpeechT5 voice engine.`
        : 'Using 100% free local Kokoro-82M / SpeechT5 voice synthesis (no ElevenLabs key needed).',
    };
  }

  // mode === 'lora_upscale'
  if (process.env.COMFYUI_BASE_URL?.trim()) {
    try {
      const result = await runComfyUiLoraAdapter(body, process.env.COMFYUI_BASE_URL.trim());
      return { ok: true, mode, configured, ...result, status: 'queued' };
    } catch (err) {
      upstreamNote = err instanceof Error ? err.message : 'ComfyUI unavailable';
    }
  }
  if (process.env.FAL_API_KEY?.trim() && body.keyframeDataUrl) {
    try {
      const result = await runFalUpscaleAdapter(body, process.env.FAL_API_KEY.trim());
      return { ok: true, mode, configured, ...result, status: 'queued' };
    } catch (err) {
      upstreamNote = err instanceof Error ? err.message : 'Fal AuraSR unavailable';
    }
  }
  if (process.env.REPLICATE_API_TOKEN?.trim() && body.keyframeDataUrl) {
    try {
      const result = await runReplicateUpscaleAdapter(body, process.env.REPLICATE_API_TOKEN.trim());
      return { ok: true, mode, configured, ...result, status: 'queued' };
    } catch (err) {
      upstreamNote = err instanceof Error ? err.message : 'Replicate adapter unavailable';
    }
  }

  return runZeroKeyVideoSuperStudioFallback(
    body,
    mode,
    configured,
    upstreamNote || 'Local WebGL2 1080p Lanczos + Zero-Key Open-Weight fallback active'
  );
}
