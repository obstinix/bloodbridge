import type { Metadata, Viewport } from 'next';
import '@fontsource/instrument-serif/latin-400.css';
import '@fontsource/instrument-serif/latin-400-italic.css';
import '@fontsource-variable/bricolage-grotesque/opsz.css';
import '@fontsource/jetbrains-mono/latin-400.css';
import '@fontsource/jetbrains-mono/latin-600.css';
import './globals.css';
import ServiceWorkerRegistrar from '@/components/ServiceWorkerRegistrar';
import EmergencyBannerWrapper from '@/components/EmergencyBanner/EmergencyBannerWrapper';
import PageTransition from '@/components/PageTransition';
import Pending from '@/components/Pending';
import Reveal from '@/components/Reveal/Reveal';
import { Providers } from '@/lib/session';

const base = process.env.NEXT_PUBLIC_BASE_PATH ?? '';

export const metadata: Metadata = {
  title: { default: 'BloodBridge — Emergency Blood Response Network', template: '%s — BloodBridge' },
  description: 'Connects hospitals that need blood with a blood bank and with donors who can help. A demonstration with invented people.',
  manifest: `${base}/manifest.json`,
  appleWebApp: { capable: true, statusBarStyle: 'black-translucent', title: 'BloodBridge' },
};
export const viewport: Viewport = { themeColor: '#080808' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-scroll-behavior="smooth">
      <body>
        <a className="skip" href="#main">Skip to content</a>
        <ServiceWorkerRegistrar />
        <Reveal />
        <Providers>
          <EmergencyBannerWrapper />
          <PageTransition>{children}</PageTransition>
          <Pending />
        </Providers>
      </body>
    </html>
  );
}
