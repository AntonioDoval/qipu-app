// Qipu design tokens — single source of truth for all colors.
// Never hardcode colors in components: use Tailwind classes (bg-paper, text-ink, border-dust…),
// which are generated from these values, or import C for inline styles.

export const C = {
  paper:   '#faf8f4',
  cream:   '#f0ebdd',
  sand:    '#e8e2d5',
  dust:    '#d8cfba',
  stone:   '#a89b85',
  sage:    '#7a7060',
  ink:     '#1a1a1a',
  accent:  '#4a5b78',
  accent2: '#6b7d99',
  soft:    '#e6ebf3',
  softer:  '#eef2f8',
  surface: '#ffffff',
  danger:  '#a4462f',
  // one color per kind of item
  kindBibliography: '#4a5b78',
  kindSource:       '#7a6a3e',
  kindNote:         '#8a5a7a',
  // search matches in the reader: all of them, and the current one
  searchHit:        '#b9d4f2',
  searchCurrent:    '#5b93d6',
} as const;

export type ColorToken = keyof typeof C;

/** Default highlight colors (keys 1–5): Okabe–Ito, told apart with common color blindness. Same as the database default. */
export const HIGHLIGHT_DEFAULTS = ['#F0E442', '#009E73', '#CC79A7', '#56B4E9', '#E69F00'] as const;

/** Colors offered for tags (badge backgrounds). Text on them is black or white, whichever reads better. */
export const TAG_COLORS = [
  { key: 'mustard', hex: '#d9b545' },
  { key: 'sand', hex: '#e3cfa4' },
  { key: 'terracotta', hex: '#b5523b' },
  { key: 'rose', hex: '#d68f97' },
  { key: 'plum', hex: '#8a5a7a' },
  { key: 'lavender', hex: '#a993c7' },
  { key: 'navy', hex: '#4a5b78' },
  { key: 'sky', hex: '#8fb6d6' },
  { key: 'teal', hex: '#2f7470' },
  { key: 'moss', hex: '#7f9a5a' },
  { key: 'mint', hex: '#a8d1b4' },
  { key: 'graphite', hex: '#55524c' },
] as const;

/** CSS variable name for a token: paper → --paper, kindNote → --kind-note. */
export const cssVar = (token: ColorToken) => `--${token.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase())}`;
