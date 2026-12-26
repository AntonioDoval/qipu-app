// The HTML around every page: fonts, colors, light or dark. Used by the two root layouts, (app) and
// (public): the app's screens are made in advance, in no language yet; the public pages are made
// for each visit, in the visitor's.

import type { Viewport } from 'next';
import { Fraunces, JetBrains_Mono, Lora } from 'next/font/google';
import { ThemeSync } from '@/components/theme/useTheme';
import type { Locale } from '@/i18n/locales';
import { THEME_SCRIPT } from '@/lib/theme';
import './globals.css';

// Fonts are downloaded at build time and served with the app (no request to Google per visit).
const display = Fraunces({ subsets: ['latin', 'latin-ext'], variable: '--font-display', display: 'swap' });
const body = Lora({ subsets: ['latin', 'latin-ext'], variable: '--font-body', display: 'swap', style: ['normal', 'italic'] });
const mono = JetBrains_Mono({ subsets: ['latin', 'latin-ext'], variable: '--font-mono', display: 'swap' });

// Phones: use the whole screen (the bars leave room for the notch), and make room for the keyboard.
export const VIEWPORT: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', interactiveWidget: 'resizes-content' };

export function Document({ lang, children }: { lang?: Locale; children: React.ReactNode }) {
  return (
    // suppressHydrationWarning: THEME_SCRIPT sets data-theme on <html> before React starts.
    <html lang={lang} className={`${display.variable} ${body.variable} ${mono.variable}`} suppressHydrationWarning>
      <head>
        {/* Light or dark before the first paint (see src/lib/theme.ts). */}
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body>
        <ThemeSync />
        {children}
      </body>
    </html>
  );
}
