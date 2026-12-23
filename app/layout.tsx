import type { Metadata } from 'next';
import { Plus_Jakarta_Sans, JetBrains_Mono } from 'next/font/google';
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

export const metadata: Metadata = {
  title: 'AetherCut Studio — AI Video Director & Open-Weight Media Studio',
  description:
    'Zero-API-key AI Video Director & Media Studio with open-weight models, Hugging Face Spaces, ComfyUI/Ollama integration, MCP Registry, and MP4/WebM export.',
  openGraph: {
    title: 'AetherCut Studio — AI Video Director & Open-Weight Media Studio',
    description:
      'Conversational AI Video Director, Free Video Lab, MCP Tool Registry, and self-hosted Ollama/ComfyUI support.',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'AetherCut Studio — AI Video Director & Open-Weight Media Studio',
    description:
      'Conversational AI Video Director, Free Video Lab, MCP Tool Registry, and self-hosted Ollama/ComfyUI support.',
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${plusJakarta.variable} ${jetbrainsMono.variable}`} suppressHydrationWarning>
      <body className="font-sans antialiased" suppressHydrationWarning>
        {children}
      </body>
    </html>
  );
}
