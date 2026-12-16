import type { Config } from 'tailwindcss';
import plugin from 'tailwindcss/plugin';
import { C, C_DARK, cssVar, type ColorToken } from './src/lib/tokens';

const tokens = Object.keys(C) as ColorToken[];

const config: Config = {
  content: ['./src/components/**/*.{ts,tsx}', './src/app/**/*.{ts,tsx}'],
  theme: {
    extend: {
      // bg-paper, text-ink, border-dust, text-kind-note…: all read the CSS variables below.
      // Written with color-mix so see-through classes work too (bg-scrim/30, text-ink/70).
      colors: Object.fromEntries(
        tokens.map((t) => [cssVar(t).slice(2), `color-mix(in srgb, var(${cssVar(t)}) calc(<alpha-value> * 100%), transparent)`]),
      ),
      keyframes: {
        'toast-in': {
          from: { opacity: '0', transform: 'translateY(8px)' },
          to: { opacity: '1', transform: 'translateY(0)' },
        },
      },
      animation: { 'toast-in': 'toast-in 180ms ease-out' },
      fontFamily: {
        display: ['var(--font-display)', 'Georgia', 'serif'],
        body: ['var(--font-body)', 'Georgia', 'serif'],
        mono: ['var(--font-mono)', 'ui-monospace', 'Menlo', 'monospace'],
      },
    },
  },
  plugins: [
    // Writes every token as a CSS variable on :root, so tokens.ts stays the only place with hex values.
    // Light: <html data-theme="light"> (or none). Dark: <html data-theme="dark"> (src/lib/theme.ts).
    // Inside the dark theme, anything marked data-theme="light" keeps the light colors: the pages of
    // pasted texts, and PDF pages (made by pdf.js, so picked by their class), which stay white.
    plugin(({ addBase }) => {
      addBase({ ':root, [data-theme="light"], .qipu-pdf .pdfViewer .page': Object.fromEntries(tokens.map((t) => [cssVar(t), C[t]])) });
      // Any element marked data-theme="dark" too (the small preview in Settings → Theme).
      addBase({ ':root[data-theme="dark"], [data-theme="dark"]': Object.fromEntries(tokens.map((t) => [cssVar(t), C_DARK[t]])) });
    }),
  ],
};

export default config;
