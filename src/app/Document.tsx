// The HTML around every page: fonts, colors, light or dark. Used by the three root layouts: (app)
// and (home), made in advance (the app's screens in no language yet, the front page in Spanish), and
// (public), made for each visit, in the visitor's language.

import type { Viewport } from 'next';
import { Asap, Asap_Condensed } from 'next/font/google';
import localFont from 'next/font/local';
import { ThemeSync } from '@/components/theme/useTheme';
import type { Locale } from '@/i18n/locales';
import { THEME_SCRIPT } from '@/lib/theme';
import './globals.css';

// Four fonts, each with its job (decided 2026-12-28, docs/ui-spec.md §10):
//   font-display  EB Garamond      titles, and the titles and authors of the library's items
//   font-ui       IBM Plex Mono    menus and buttons (every <button> starts with it: globals.css)
//   font-mono     IBM Plex Mono    small labels: column names, types, counts, dates
//   font-body     Asap Condensed   everything else: tags, projects, cards, search, comments
//   font-text     Asap             long reading and writing: notes, pasted texts, the guide
// All are served with the app (no request to Google per visit). Garamond draws its letters small and
// the typewriter font wide, so their files say how to even them out (size-adjust): a title of 17px is
// as big as the text of 17px beside it.
const display = localFont({
  src: './fonts/eb-garamond.woff2',
  weight: '400 600',
  variable: '--font-display',
  display: 'swap',
  adjustFontFallback: false,
  declarations: [
    { prop: 'size-adjust', value: '118%' },
    // The file asks for much room above its letters, which cut the tails of g and p in one-line titles.
    { prop: 'ascent-override', value: '92%' },
    { prop: 'descent-override', value: '32%' },
    { prop: 'line-gap-override', value: '0%' },
  ],
});
const mono = localFont({
  src: [
    { path: './fonts/ibm-plex-mono-400.woff2', weight: '400' },
    { path: './fonts/ibm-plex-mono-500.woff2', weight: '500' },
    { path: './fonts/ibm-plex-mono-600.woff2', weight: '600' },
  ],
  variable: '--font-mono',
  display: 'swap',
  adjustFontFallback: false,
});
const ui = localFont({
  src: [
    { path: './fonts/ibm-plex-mono-400.woff2', weight: '400' },
    { path: './fonts/ibm-plex-mono-500.woff2', weight: '500' },
    { path: './fonts/ibm-plex-mono-600.woff2', weight: '600' },
  ],
  variable: '--font-ui',
  display: 'swap',
  adjustFontFallback: false,
  declarations: [{ prop: 'size-adjust', value: '93%' }],
});
// Only what the first screen needs is fetched in advance: the basic Latin letters (accents included).
// The rest (other alphabets' letters, Asap) comes when a text uses it.
const body = Asap_Condensed({ subsets: ['latin'], weight: ['400', '500', '600'], style: ['normal', 'italic'], variable: '--font-body', display: 'swap' });
const text = Asap({ subsets: ['latin'], style: ['normal', 'italic'], variable: '--font-text', display: 'swap', preload: false });

// Phones: use the whole screen (the bars leave room for the notch), and make room for the keyboard.
export const VIEWPORT: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', interactiveWidget: 'resizes-content' };

export function Document({ lang, head, children }: { lang?: Locale; head?: React.ReactNode; children: React.ReactNode }) {
  return (
    // suppressHydrationWarning: THEME_SCRIPT sets data-theme on <html> before React starts.
    <html lang={lang} className={`${display.variable} ${body.variable} ${text.variable} ${mono.variable} ${ui.variable}`} suppressHydrationWarning>
      <head>
        {/* Light or dark before the first paint (see src/lib/theme.ts). */}
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
        {head}
      </head>
      <body>
        <ThemeSync />
        {children}
      </body>
    </html>
  );
}
