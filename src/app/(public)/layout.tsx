import type { Metadata } from 'next';
import { getLocale, getTranslations } from 'next-intl/server';
import { LocaleProvider } from '@/components/i18n/LocaleProvider';
import { ToastProvider } from '@/components/ui/Toaster';
import type { Locale } from '@/i18n/locales';
import { Document, VIEWPORT } from '../Document';

// The pages anyone can read (and /admin): made by the server for each visit, in the visitor's
// language (src/i18n/request.ts).

export const viewport = VIEWPORT;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('app');
  return { title: 'Qipu', description: t('description') };
}

export default async function PublicLayout({ children }: { children: React.ReactNode }) {
  const locale = (await getLocale()) as Locale;
  return (
    <Document lang={locale}>
      <LocaleProvider initialLocale={locale}>
        <ToastProvider>{children}</ToastProvider>
      </LocaleProvider>
    </Document>
  );
}
