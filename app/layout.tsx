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
  title: 'PornWorks AI — AI Video Director & Media Studio',
  description:
    'Split-screen AI Video Director workspace with conversational storyboard scripting, Wan 2.2 / LTX-2.5 / MiniMax-H3 scene synthesis, and multi-track timeline playback.',
  openGraph: {
    title: 'PornWorks AI — AI Video Director & Media Studio',
    description:
      'Conversational AI Video Director with script breakdown, storyboard scenes, and timeline player.',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'PornWorks AI — AI Video Director & Media Studio',
    description:
      'Conversational AI Video Director with script breakdown, storyboard scenes, and timeline player.',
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
