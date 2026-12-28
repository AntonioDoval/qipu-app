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
        // The "Opening…" card: shows only after 0.3 s, so quick moves don't flicker.
        'wait-in': { from: { opacity: '0' }, to: { opacity: '1' } },
        // Qipu's name while it opens: a slow breath, so the page never looks frozen.
        breathe: { '0%, 100%': { opacity: '1' }, '50%': { opacity: '0.5' } },
        // A phone's sheet coming up. Ends with no transform, so dialogs opened from it still cover the screen.
        'sheet-in': { from: { transform: 'translateY(40px)', opacity: '0' }, to: { transform: 'none', opacity: '1' } },
      },
      animation: { 'toast-in': 'toast-in 180ms ease-out', 'wait-in': 'wait-in 150ms ease-out 300ms both', 'sheet-in': 'sheet-in 180ms ease-out', breathe: 'breathe 2.4s ease-in-out infinite' },
      fontFamily: {
        display: ['var(--font-display)', 'Georgia', 'serif'],
        // What each is for: src/app/Document.tsx.
        body: ['var(--font-body)', 'Arial Narrow', 'system-ui', 'sans-serif'],
        text: ['var(--font-text)', 'system-ui', 'sans-serif'],
        mono: ['var(--font-mono)', 'ui-monospace', 'Menlo', 'monospace'],
        ui: ['var(--font-ui)', 'ui-monospace', 'Menlo', 'monospace'],
      },
    },
  },
  plugins: [
    // touch:… for screens without a mouse, where nothing can wait for the pointer to pass over it.
    plugin(({ addVariant }) => addVariant('touch', '@media (hover: none)')),
    // opening:… while Qipu's name covers the front page (src/lib/opening.ts).
    plugin(({ addVariant }) => addVariant('opening', 'html[data-opening] &')),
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
