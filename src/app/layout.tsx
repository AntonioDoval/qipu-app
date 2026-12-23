import type { Metadata, Viewport } from 'next';
import { Fraunces, JetBrains_Mono, Lora } from 'next/font/google';
import { getLocale, getTranslations } from 'next-intl/server';
import { LocaleProvider } from '@/components/i18n/LocaleProvider';
import { ToastProvider } from '@/components/ui/Toaster';
import { ThemeSync } from '@/components/theme/useTheme';
import { THEME_SCRIPT } from '@/lib/theme';
import type { Locale } from '@/i18n/locales';
import './globals.css';

// Fonts are downloaded at build time and served with the app (no request to Google per visit).
const display = Fraunces({ subsets: ['latin', 'latin-ext'], variable: '--font-display', display: 'swap' });
const body = Lora({ subsets: ['latin', 'latin-ext'], variable: '--font-body', display: 'swap', style: ['normal', 'italic'] });
const mono = JetBrains_Mono({ subsets: ['latin', 'latin-ext'], variable: '--font-mono', display: 'swap' });

// Phones: use the whole screen (the bars leave room for the notch), and make room for the keyboard.
export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', interactiveWidget: 'resizes-content' };

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('app');
  return { title: 'Qipu', description: t('description') };
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const locale = (await getLocale()) as Locale;

  return (
    // suppressHydrationWarning: THEME_SCRIPT sets data-theme on <html> before React starts.
    <html lang={locale} className={`${display.variable} ${body.variable} ${mono.variable}`} suppressHydrationWarning>
      <head>
        {/* Light or dark before the first paint (see src/lib/theme.ts). */}
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body>
        <ThemeSync />
        <LocaleProvider initialLocale={locale}>
          <ToastProvider>{children}</ToastProvider>
        </LocaleProvider>
      </body>
    </html>
  );
}
