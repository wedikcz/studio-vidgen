import type { Metadata, Viewport } from 'next';
import { Plus_Jakarta_Sans, JetBrains_Mono } from 'next/font/google';
import { TrpcProvider } from '@/lib/trpc/client';
import './globals.css';

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700', '800'],
  variable: '--font-sans',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-mono',
});

export const viewport: Viewport = {
  themeColor: '#0e0e16',
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
};

export const metadata: Metadata = {
  applicationName: 'Studio VidGen PRO',
  title: 'Studio VidGen PRO — Hybrid Local WebGPU & WebCodecs Video Studio',
  description:
    'Free local WebGPU AI Video Director, 2.5D depth parallax cinema camera rig, WebCodecs MP4/WebM export, Kokoro-82M voice synthesis, LaMa inpainting, and Open-WebUI integration.',
  keywords: [
    'WebGPU AI Video',
    'WebCodecs MP4 Export',
    'Kokoro TTS',
    'ONNX Browser Studio',
    'Open-WebUI',
    '2.5D Parallax Camera',
    'PWA Video Editor',
  ],
  manifest: '/manifest.webmanifest',
  icons: {
    icon: [
      { url: '/icon.svg', type: 'image/svg+xml' },
      { url: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' },
      { url: '/pwa-512x512.png', sizes: '512x512', type: 'image/png' },
    ],
    apple: [
      { url: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' },
    ],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'VidGen PRO',
  },
  robots: {
    index: true,
    follow: true,
  },
  openGraph: {
    title: 'Studio VidGen PRO — Hybrid Local WebGPU & WebCodecs Video Studio',
    description:
      'Local WebGPU ONNX video pipeline, WebCodecs MP4/WebM muxing, voice/SFX studio, and Open-WebUI integration.',
    type: 'website',
    siteName: 'Studio VidGen PRO',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Studio VidGen PRO — Hybrid Local WebGPU & WebCodecs Video Studio',
    description:
      'Local WebGPU ONNX video pipeline, WebCodecs MP4/WebM muxing, voice/SFX studio, and Open-WebUI integration.',
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${plusJakarta.variable} ${jetbrainsMono.variable}`} suppressHydrationWarning>
      <body className="font-sans antialiased" suppressHydrationWarning>
        <TrpcProvider>{children}</TrpcProvider>
        <script
          dangerouslySetInnerHTML={{
            __html: `
              if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
                window.addEventListener('load', function() {
                  navigator.serviceWorker.register('/sw.js').catch(function() {});
                });
              }
            `,
          }}
        />
      </body>
    </html>
  );
}
