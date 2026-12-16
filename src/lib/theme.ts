// Light or dark theme (decided 2026-12-16): Light · Dark · System, remembered in this browser.
// "System" follows the computer's setting and changes live when the computer switches.
//
// The colors themselves are the tokens in tokens.ts, written as CSS variables for
// <html data-theme="light"> and <html data-theme="dark"> (tailwind.config.ts). This file only
// decides which of the two the page uses.

export const THEMES = ['light', 'dark', 'system'] as const;
export type ThemeChoice = (typeof THEMES)[number];
export type Theme = Exclude<ThemeChoice, 'system'>;

/** localStorage key (read by useStored, which stores JSON: "\"dark\""). */
export const THEME_KEY = 'qipu.theme';
export const DEFAULT_THEME: ThemeChoice = 'system';
export const DARK_QUERY = '(prefers-color-scheme: dark)';

export function resolveTheme(choice: ThemeChoice, systemDark: boolean): Theme {
  return choice === 'system' ? (systemDark ? 'dark' : 'light') : choice;
}

export function applyTheme(theme: Theme) {
  document.documentElement.dataset.theme = theme;
}

/**
 * Runs in <head> before the page is painted, so a dark page never flashes light (or the other way
 * round) while Qipu loads. Plain JavaScript, no imports: it is written into the HTML as it is.
 */
export const THEME_SCRIPT = `(function(){try{var c=null;try{c=JSON.parse(localStorage.getItem(${JSON.stringify(THEME_KEY)}))}catch(e){}if(c!=='light'&&c!=='dark')c=window.matchMedia(${JSON.stringify(DARK_QUERY)}).matches?'dark':'light';document.documentElement.dataset.theme=c}catch(e){}})();`;
