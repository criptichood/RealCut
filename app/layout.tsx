import type { Metadata } from 'next';
import { DM_Sans, JetBrains_Mono, Plus_Jakarta_Sans } from 'next/font/google';
import './globals.css';

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['500', '600', '700'],
  variable: '--font-display',
});

const dmSans = DM_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-sans',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-mono',
});

export const metadata: Metadata = {
  title: 'CutReel | Precision Video Segmentation Studio',
  description:
    'Precision browser-based video cutter with visual timeline demarcation, scene-edge adjustment, and IndexedDB clip folders.',
  openGraph: {
    title: 'CutReel | Precision Video Segmentation Studio',
    description:
      'Precision browser-based video cutter with visual timeline demarcation, scene-edge adjustment, and IndexedDB clip folders.',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'CutReel | Precision Video Segmentation Studio',
    description:
      'Precision browser-based video cutter with visual timeline demarcation, scene-edge adjustment, and IndexedDB clip folders.',
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      className={`${plusJakartaSans.variable} ${dmSans.variable} ${jetbrainsMono.variable}`}
    >
      <body
        suppressHydrationWarning
        className="min-h-screen bg-[#0B0D11] text-[#F3F5F8] font-sans antialiased selection:bg-amber-500/30 selection:text-amber-100"
      >
        {children}
      </body>
    </html>
  );
}
