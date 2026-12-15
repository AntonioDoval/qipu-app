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
  // one color per kind of item: blue, green, violet (readable on paper and on white)
  kindBibliography: '#2f5fa8',
  kindSource:       '#2f7d4e',
  kindNote:         '#7444b8',
  // search matches in the reader: all of them, and the current one
  searchHit:        '#b9d4f2',
  searchCurrent:    '#5b93d6',
} as const;

export type ColorToken = keyof typeof C;

/**
 * Dark theme, prepared but not switched on yet: the same tokens with dark values. They are written
 * as CSS variables under :root[data-theme="dark"], so turning it on later only means setting that
 * attribute (and removing "color-scheme: only light" in globals.css). Inline styles that read C
 * directly do not follow the theme: prefer the Tailwind classes.
 */
export const C_DARK: Record<ColorToken, string> = {
  paper:   '#1d1c1a',
  cream:   '#262420',
  sand:    '#2e2b26',
  dust:    '#45403a',
  stone:   '#857b6c',
  sage:    '#a99f8e',
  ink:     '#ece7dd',
  accent:  '#8fa6cf',
  accent2: '#7d93b8',
  soft:    '#283244',
  softer:  '#232a36',
  surface: '#24221f',
  danger:  '#e07a5f',
  kindBibliography: '#7ea6e6',
  kindSource:       '#6cc08d',
  kindNote:         '#b48ae6',
  searchHit:        '#2d4a6b',
  searchCurrent:    '#4f86c6',
};

/** Default highlight colors (keys 1–5): yellow, red, blue, green, purple. Same as the database default (migration 009). */
export const HIGHLIGHT_DEFAULTS = ['#F0E442', '#E5484D', '#56B4E9', '#009E73', '#8E6BD8'] as const;

/**
 * Color families of highlights made in other apps, with a typical color of each (the swatch shown
 * when choosing which Qipu color they become). "other" is grey, brown, black, white…
 */
export const PDF_COLOR_FAMILIES = {
  yellow: '#FFE135',
  orange: '#FF9F1C',
  red: '#E5383B',
  pink: '#F06EAA',
  green: '#5BC85B',
  blue: '#3F9BF0',
  purple: '#9B5DE5',
  other: '#9A9A9A',
} as const;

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

/**
 * Exported documents (Word, Google Docs): plain black text, as academic writing expects, so the
 * person's own template or journal style takes over. Hex without "#", as Word wants it.
 */
export const DOCUMENT_COLORS = { text: '000000', link: '1F4E79', rule: '999999' } as const;
