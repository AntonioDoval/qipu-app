// Qipu design tokens — single source of truth for all colors.
// Never hardcode colors in components: use Tailwind classes (bg-paper, text-ink, border-dust…),
// which are generated from these values, or import C for inline styles.

// The look chosen on 2026-12-28 (docs/ui-spec.md §10): a white page, neutral greys, near-black ink and
// an ultramarine accent. stone, the lightest grey for text, still reads on cream (≥ 4.5:1).
export const C = {
  paper:   '#ffffff',
  cream:   '#f6f6f5',
  sand:    '#ebebe9',
  dust:    '#d8d8d5',
  stone:   '#6f6f6c',
  sage:    '#545451',
  ink:     '#161616',
  accent:  '#2f37a8',
  accent2: '#6a70c8',
  soft:    '#e8e9f8',
  softer:  '#f4f4fc',
  surface: '#ffffff',
  danger:  '#b3203a',
  // the veil that dims the page behind a dialog (used see-through: bg-scrim/30)
  scrim:   '#161616',
  // one color per kind of item (decided 2026-12-16): lighter blue, leaf green, dark grape.
  // They differ in lightness as well as hue, so they stay apart with colour blindness
  // (red–green and blue–yellow). Each reads as an icon on paper, white and a selected row
  // (≥ 3:1); the green, also used for small text, reaches 4.5:1 on paper.
  kindBibliography: '#3d7fd6',
  kindSource:       '#467d26',
  kindNote:         '#682a7d',
  // search matches in the reader: all of them, and the current one
  searchHit:        '#b9d4f2',
  searchCurrent:    '#5b93d6',
  // "Check citations": ready (green), in doubt (yellow), not in the library (red), with their underline
  reviewReady:       '#e4f0dc',
  reviewReadyLine:   '#7fa866',
  reviewDoubt:       '#fbf0c4',
  reviewDoubtLine:   '#d3b443',
  reviewMissing:     '#f8e0da',
  reviewMissingLine: '#c9715c',
} as const;

export type ColorToken = keyof typeof C;

/**
 * Dark theme (switched on 2026-12-16: Settings → Theme, see src/lib/theme.ts): the same tokens with
 * dark values, written as CSS variables under :root[data-theme="dark"]. Inline styles that read C
 * directly do not follow the theme: use the Tailwind classes or the CSS variables. PDF pages and
 * pasted-text pages stay light in the dark theme (decided 2026-12-16): they keep the light values.
 */
export const C_DARK: Record<ColorToken, string> = {
  paper:   '#161616',
  cream:   '#1e1e1e',
  sand:    '#292929',
  dust:    '#3d3d3c',
  stone:   '#93938f',
  sage:    '#b5b5b1',
  ink:     '#f0f0ee',
  accent:  '#a5abf5',
  accent2: '#7f86d0',
  soft:    '#2d3057',
  softer:  '#22243a',
  surface: '#1f1f1f',
  danger:  '#f0788c',
  scrim:   '#000000',
  // same idea on dark: notes become the lightest (pale lilac) instead of the darkest
  kindBibliography: '#5a8be0',
  kindSource:       '#8abb55',
  kindNote:         '#e3cbf5',
  searchHit:        '#2d4a6b',
  searchCurrent:    '#4f86c6',
  reviewReady:       '#25331f',
  reviewReadyLine:   '#6f9a55',
  reviewDoubt:       '#3b3318',
  reviewDoubtLine:   '#b89a35',
  reviewMissing:     '#40241e',
  reviewMissingLine: '#c46a55',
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

/**
 * Google's "Sign in with Google" button, as Google's branding guidelines ask (the homepage).
 * Not Qipu's palette: Google's own colours, kept here so no file hardcodes them.
 * `logo` are the four colours of the G; `light` / `dark` the button for each theme.
 */
export const GOOGLE_BUTTON = {
  logo: { blue: '#4285F4', green: '#34A853', yellow: '#FBBC05', red: '#EA4335' },
  light: { fill: '#FFFFFF', stroke: '#747775', text: '#1F1F1F' },
  dark: { fill: '#131314', stroke: '#8E918F', text: '#E3E3E3' },
} as const;

/** The arrow on the browser extension's icon: the page has a PDF. The edge sets it apart from the icon. */
export const PDF_ARROW = { fill: '#1f9d4d', edge: '#ffffff' } as const;

/** The Argentine flag ("Hecho en Argentina", next to the name on the public pages). */
export const ARGENTINA_FLAG = { celeste: '#74ACDF', white: '#FFFFFF', sun: '#F6B40E', sunEdge: '#85340A' } as const;

/**
 * Card and arrow colors on a canvas (spec §7D): JSON Canvas's six presets, "1" red · "2" orange ·
 * "3" yellow · "4" green · "5" cyan · "6" purple, saved as their number so Obsidian shows its own
 * shade of the same color. Muted to sit with Qipu's paper; read on light and dark (cards tint
 * their background with it, lightly).
 */
export const CANVAS_COLORS = {
  '1': '#c8574d',
  '2': '#d08a3c',
  '3': '#c4a52a',
  '4': '#4f9a5a',
  '5': '#3f9aa3',
  '6': '#8a65c4',
} as const;

/** CSS variable name for a token: paper → --paper, kindNote → --kind-note. */
export const cssVar = (token: ColorToken) => `--${token.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase())}`;

/**
 * Exported documents (Word, Google Docs): plain black text, as academic writing expects, so the
 * person's own template or journal style takes over. Hex without "#", as Word wants it.
 */
export const DOCUMENT_COLORS = { text: '000000', link: '1F4E79', rule: '999999' } as const;
/** The paper an image is drawn on when it is shown as a PDF page (transparent parts show as paper). */
export const IMAGE_PAPER = '#ffffff';
