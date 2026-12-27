import type { Metadata } from 'next';
import { Splash } from '@/components/shell/Splash';
import { defaultLocale } from '@/i18n/locales';
import { openingScript, sessionCookie } from '@/lib/opening';
import { SAMPLE_MODE } from '@/lib/sampleMode';
import es from '@/messages/es.json';
import { Document, VIEWPORT } from '../Document';

// The front page, made once, when Qipu is published, so Qipu opens at once at its plain address:
// nothing here may read the visitor's cookies or address (scripts/check-ready-made.mjs watches it).
// It is written in Spanish; the browser puts it in the visitor's language (FrontPage), or goes on to
// the library when someone is signed in (lib/opening.ts).
export const viewport = VIEWPORT;
export const metadata: Metadata = { title: 'Qipu', description: es.app.description };

export default function HomeLayout({ children }: { children: React.ReactNode }) {
  // Local sample mode has no accounts: it always shows the front page.
  const cookie = SAMPLE_MODE ? null : sessionCookie(process.env.NEXT_PUBLIC_SUPABASE_URL!);
  return (
    <Document lang={defaultLocale} head={<script dangerouslySetInnerHTML={{ __html: openingScript(cookie) }} />}>
      <Splash className="hidden opening:flex" />
      {children}
    </Document>
  );
}
