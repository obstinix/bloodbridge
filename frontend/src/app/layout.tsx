import type { Metadata, Viewport } from 'next';
import localFont from 'next/font/local';
import './globals.css';
import ServiceWorkerRegistrar from '@/components/ServiceWorkerRegistrar';
import EmergencyBannerWrapper from '@/components/EmergencyBanner/EmergencyBannerWrapper';
import AppShell from '@/components/AppShell/AppShell';
import { FIRST } from '@/components/AppShell/rail';
import Glass from '@/components/Glass';
import Motion from '@/components/Motion/Motion';
import PageTransition from '@/components/PageTransition';
import Reveal from '@/components/Reveal/Reveal';
import Smooth from '@/components/Smooth';
import { Providers } from '@/lib/session';

// Served from this site. The stand-ins shown while they load have the same widths, so the page does not jump.
const instrumentSerif = localFont({ variable: '--face-serif', adjustFontFallback: 'Times New Roman', src: [
  { path: '../../node_modules/@fontsource/instrument-serif/files/instrument-serif-latin-400-normal.woff2', weight: '400', style: 'normal' },
  { path: '../../node_modules/@fontsource/instrument-serif/files/instrument-serif-latin-400-italic.woff2', weight: '400', style: 'italic' },
] });
const bricolage = localFont({ variable: '--face-sans', weight: '200 800', src: '../../node_modules/@fontsource-variable/bricolage-grotesque/files/bricolage-grotesque-latin-opsz-normal.woff2' });
const jetbrainsMono = localFont({ variable: '--face-mono', adjustFontFallback: false, fallback: ['Consolas', 'Menlo', 'monospace'], src: [
  { path: '../../node_modules/@fontsource/jetbrains-mono/files/jetbrains-mono-latin-400-normal.woff2', weight: '400' },
  { path: '../../node_modules/@fontsource/jetbrains-mono/files/jetbrains-mono-latin-600-normal.woff2', weight: '600' },
] });

const base = process.env.NEXT_PUBLIC_BASE_PATH ?? '';

export const metadata: Metadata = {
  title: { default: 'BloodBridge — Emergency Blood Response Network', template: '%s — BloodBridge' },
  description: 'Connects hospitals that need blood with a blood bank and with donors who can help. A demonstration with invented people.',
  manifest: `${base}/manifest.json`,
  appleWebApp: { capable: true, statusBarStyle: 'black-translucent', title: 'BloodBridge' },
};
export const viewport: Viewport = { themeColor: '#1C0405' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning className={`${instrumentSerif.variable} ${bricolage.variable} ${jetbrainsMono.variable}`}>
      <head><script dangerouslySetInnerHTML={{ __html: FIRST }} /></head>
      <body>
        <a className="skip" href="#main">Skip to content</a>
        <ServiceWorkerRegistrar />
        <Reveal />
        <Smooth />
        <Glass />
        <Providers>
          <Motion>
            <EmergencyBannerWrapper />
            <AppShell><PageTransition>{children}</PageTransition></AppShell>
          </Motion>
        </Providers>
      </body>
    </html>
  );
}
