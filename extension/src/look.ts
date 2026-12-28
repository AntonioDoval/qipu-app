import { C, C_DARK, cssVar, type ColorToken } from '@/lib/tokens';

/** Qipu's colours, light or dark, on a page or a part of one. */
export function paint(el: HTMLElement, dark: boolean): void {
  const colors: Record<ColorToken, string> = dark ? C_DARK : C;
  for (const token of Object.keys(colors) as ColorToken[]) el.style.setProperty(cssVar(token), colors[token]);
  el.style.colorScheme = dark ? 'dark' : 'light';
}

/** Light or dark as the browser is, now and when it changes. */
export function paintAsBrowser(el: HTMLElement): void {
  const dark = matchMedia('(prefers-color-scheme: dark)');
  paint(el, dark.matches);
  dark.addEventListener('change', () => paint(el, dark.matches));
}
