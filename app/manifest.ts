import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/',
    name: 'Studio VidGen PRO — AI Video & Audio NLE Studio',
    short_name: 'VidGen PRO',
    description:
      'Hybrid local WebGPU ONNX video & audio studio with 2.5D depth parallax cinema camera rig, WebCodecs MP4/WebM export, Kokoro-82M TTS, and Open-WebUI integration.',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    orientation: 'any',
    background_color: '#07070b',
    theme_color: '#0e0e16',
    categories: ['multimedia', 'video', 'productivity', 'developer'],
    icons: [
      {
        src: '/pwa-192x192.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/pwa-512x512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/pwa-maskable-512x512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
  };
}
