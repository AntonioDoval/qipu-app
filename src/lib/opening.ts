// Opening Qipu at its plain address. The front page is made in advance, in Spanish and the same for
// everybody, so it arrives at once; this decides in the browser, before anything is painted, what
// the server used to: someone with a session kept here goes on to their library, and meanwhile sees
// only Qipu's name. The library then checks that session (SignInGate).

import { defaultLocale, LOCALE_COOKIE, locales } from '@/i18n/locales';

/** On <html> while the front page is covered by Qipu's name (globals.css). */
export const OPENING = 'data-opening';
/** When this tab was last sent to the front page: it isn't sent back to the library right after. */
export const SENT_OUT_KEY = 'qipu.sentOut';
const NOT_BACK_FOR_MS = 10_000;
/**
 * It leaves for the library once Qipu's name is painted: a browser that is sent on before that paints
 * nothing, and the screen stays empty until the library arrives. Unseen tabs don't paint: hence a limit.
 */
const LEAVE_AT_MOST_MS = 1_000;
/** Without Qipu's code (it didn't download) the front page shows as it is, in Spanish. */
const COVER_AT_MOST_MS = 5_000;

/** The cookie where Supabase's library keeps the session (in parts, .0, .1…, when it is long). */
export const sessionCookie = (supabaseUrl: string) => `sb-${new URL(supabaseUrl).hostname.split('.')[0]}-auth-token`;

/** Runs in <head>, before the page is painted. Plain JavaScript, no imports: written into the HTML as it is. */
export function openingScript(cookie: string | null): string {
  return `(function(){try{var d=document,h=d.documentElement,c=d.cookie.split('; ').map(function(x){return x.split('=')});
var has=function(n){return c.some(function(x){return x[1]&&(x[0]===n||x[0].indexOf(n+'.')===0)})};
var cover=function(){h.setAttribute(${JSON.stringify(OPENING)},'')};
var out=0;try{out=+sessionStorage.getItem(${JSON.stringify(SENT_OUT_KEY)})||0}catch(e){}
var n=${JSON.stringify(cookie)};
if(n&&has(n)&&!(Math.abs(Date.now()-out)<${NOT_BACK_FOR_MS})){cover();var gone=false,go=function(){if(!gone){gone=true;location.replace('/library')}};
var painted=function(){requestAnimationFrame(d.querySelector('[data-splash]')?function(){setTimeout(go,0)}:painted)};painted();setTimeout(go,${LEAVE_AT_MOST_MS});return}
var all=${JSON.stringify(locales)},l=(c.filter(function(x){return x[0]===${JSON.stringify(LOCALE_COOKIE)}})[0]||[])[1];
if(all.indexOf(l)<0)l=(navigator.languages||[navigator.language]).map(function(x){return x.slice(0,2).toLowerCase()}).filter(function(x){return all.indexOf(x)>=0})[0]||${JSON.stringify(defaultLocale)};
if(l!==${JSON.stringify(defaultLocale)}){cover();setTimeout(function(){h.removeAttribute(${JSON.stringify(OPENING)})},${COVER_AT_MOST_MS})}
}catch(e){}})();`;
}
