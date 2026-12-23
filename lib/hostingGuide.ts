export type AdapterBackendId = 'zero-key-cloud' | 'self-hosted-ollama' | 'local-fallback';

export interface BiFrostEvent {
  id: string;
  timestamp: string;
  backend: AdapterBackendId;
  provider: string;
  model: string;
  latencyMs: number;
  status: 'ok' | 'fallback' | 'error';
  detail: string;
}

export interface FreeHostingOption {
  id: string;
  name: string;
  category: 'Self-Hosted Local' | 'Free Cloud Tier' | 'Free GPU / Spaces';
  bestFor: string;
  limits: string;
  quickCommand: string;
  docsUrl: string;
}

export const FREE_HOSTING_GUIDE: FreeHostingOption[] = [
  {
    id: 'hf-spaces',
    name: 'Hugging Face Spaces (Free CPU / ZeroGPU)',
    category: 'Free GPU / Spaces',
    bestFor: 'FLUX, Wan 2.2, LTX-Video, Kokoro TTS Gradio API',
    limits: '2 vCPU / 16 GB RAM free forever; ZeroGPU burst quotas on verified accounts',
    quickCommand: 'git clone https://huggingface.co/spaces/<owner>/<space> && docker/gradio deploy',
    docsUrl: 'https://huggingface.co/docs/hub/spaces',
  },
  {
    id: 'ollama-local',
    name: 'Ollama / llama.cpp (100% Local)',
    category: 'Self-Hosted Local',
    bestFor: 'Qwen 2.5, DeepSeek R1, Llama 3.3, Mistral offline with zero API keys',
    limits: 'Unlimited requests; limited only by local RAM / GPU VRAM',
    quickCommand: 'ollama pull qwen2.5:7b && OLLAMA_ORIGINS="*" ollama serve',
    docsUrl: 'https://ollama.com/download',
  },
  {
    id: 'comfyui-local',
    name: 'ComfyUI / Automatic1111 (Local Diffusion)',
    category: 'Self-Hosted Local',
    bestFor: 'FLUX.1, SDXL Turbo, Wan 2.2, LTX-Video custom node graphs',
    limits: 'Unlimited local rendering; supports LoRA, ControlNet, and FP8 quantization',
    quickCommand: 'python main.py --listen 0.0.0.0 --port 8188 --enable-cors-header',
    docsUrl: 'https://github.com/comfyanonymous/ComfyUI',
  },
  {
    id: 'oracle-free',
    name: 'Oracle Cloud Always Free (ARM Ampere)',
    category: 'Free Cloud Tier',
    bestFor: '24/7 self-hosted FastAPI/Next.js + MCP Gateway + small quantized LLMs',
    limits: 'Up to 4 OCPUs + 24 GB RAM ARM64 free tier + 200 GB storage',
    quickCommand: 'docker run -d -p 11434:11434 -v ollama:/root/.ollama ollama/ollama',
    docsUrl: 'https://www.oracle.com/cloud/free/',
  },
  {
    id: 'cloudflare-pages',
    name: 'Cloudflare Workers / Pages Free',
    category: 'Free Cloud Tier',
    bestFor: 'Edge proxy, webhook verification, MCP gateway routing, Workers AI free quota',
    limits: '100,000 free req/day + free Workers AI neurons quota for open-weight models',
    quickCommand: 'npx wrangler deploy',
    docsUrl: 'https://developers.cloudflare.com/workers-ai/',
  },
  {
    id: 'render-fly',
    name: 'Render / Fly.io / Koyeb Free Tiers',
    category: 'Free Cloud Tier',
    bestFor: 'Zero-card web hosting for lightweight REST APIs & SSE event bridges',
    limits: 'Sleeps on idle (cold start ~15-30s); ideal for staging and personal MCP hubs',
    quickCommand: 'fly launch --no-deploy && fly deploy',
    docsUrl: 'https://fly.io/docs/',
  },
];
