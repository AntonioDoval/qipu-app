// The look of the + Qipu button and its card. Colours are Qipu's (look.ts). Each lives in a shadow
// root, so the site's own styles don't reach it, nor these the site.

export const BUTTON_CSS = `
:host { all: initial; display: block; margin: 6px 0 2px; }
button { display: inline-flex; align-items: stretch; height: 28px; padding: 0; overflow: hidden; font: 500 13px/26px 'IBM Plex Mono', ui-monospace, Menlo, monospace; color: var(--sage); background: var(--paper); border: 1px solid var(--dust); border-radius: 5px; cursor: pointer; }
button:hover { border-color: var(--accent); }
button:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.mark { width: 27px; font-size: 16px; text-align: center; background: var(--sand); }
.name { padding: 0 9px; }
.pdf { padding: 0 9px; color: var(--accent); border-left: 1px solid var(--dust); }
[data-mark=saved], [data-mark=nopdf], [data-mark=check] { color: var(--ink); }
[data-mark=saved] .mark, [data-mark=nopdf] .mark { color: var(--paper); background: var(--accent); }
[data-mark=check] .mark { color: var(--ink); background: var(--review-doubt); box-shadow: inset -1px 0 var(--review-doubt-line); }
[data-mark=check] { border-color: var(--review-doubt-line); }
[data-mark=trash] .mark, [data-mark=wait] .mark { color: var(--accent); background: var(--paper); border-right: 1px solid var(--dust); }
/* Its PDF is on its way. */
.pdf.coming { animation: fade 1.6s ease-in-out infinite; }
[data-mark=saving] { cursor: default; }
/* A drawn ring: a character is as big and as centred as each computer's font makes it. */
[data-mark=saving] .mark { display: grid; place-items: center; }
[data-mark=saving] .mark span { width: 14px; height: 14px; box-sizing: border-box; border: 2px solid var(--stone); border-color: color-mix(in srgb, var(--accent) 25%, transparent); border-top-color: var(--accent); border-radius: 50%; animation: turn 0.8s linear infinite; }
@keyframes turn { to { transform: rotate(1turn); } }
/* Without movement, it comes and goes. */
@media (prefers-reduced-motion: reduce) { [data-mark=saving] .mark span { animation: fade 1.6s ease-in-out infinite; } }
@keyframes fade { 50% { opacity: 0.35; } }
`;

export const CARD_CSS = `
:host { all: initial; }
* { box-sizing: border-box; min-width: 0; }
section { position: fixed; z-index: 2147483000; left: 14px; bottom: 14px; width: min(340px, calc(100vw - 28px)); max-height: calc(100vh - 28px); overflow: auto; padding: 14px 16px; font: 15px/1.4 'Asap Condensed', 'Arial Narrow', sans-serif; color: var(--ink); background: var(--surface); border: 1px solid var(--dust); border-radius: 10px; box-shadow: 0 14px 40px -12px #0007; }
section:empty { display: none; }
p { margin: 0 0 8px; }
h2 { margin: 0 0 8px; font: 500 19px/1.2 'EB Garamond', Georgia, serif; overflow-wrap: anywhere; }
.kind { font: 500 13px/1.4 'IBM Plex Mono', monospace; color: var(--accent); }
.quiet { color: var(--sage); font-size: 14px; }
.doubt, .quiet { margin: 0 0 8px; }
.doubt { padding: 9px 10px; background: var(--review-doubt); border-radius: 6px; box-shadow: inset 0 0 0 1px var(--review-doubt-line); }
.half { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
label { font: 12px/1.3 'IBM Plex Mono', monospace; color: var(--stone); }
input, select { display: block; width: 100%; margin-top: 3px; padding: 6px 8px; font: 15px/1.3 'Asap Condensed', 'Arial Narrow', sans-serif; color: var(--ink); background: var(--paper); border: 1px solid var(--dust); border-radius: 6px; }
::placeholder { color: var(--stone); }
:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }
.acts { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 12px; }
button { min-height: 34px; padding: 0 12px; font: 500 13px 'IBM Plex Mono', monospace; color: var(--ink); background: none; border: 1px solid var(--dust); border-radius: 6px; cursor: pointer; }
button:hover { background: var(--sand); }
button.go { color: var(--paper); background: var(--accent); border-color: var(--accent); }
`;

const FONTS: [family: string, weight: string, file: string][] = [
  ['EB Garamond', '400 800', 'eb-garamond'],
  ['IBM Plex Mono', '400', 'ibm-plex-mono-400'],
  ['IBM Plex Mono', '500', 'ibm-plex-mono-500'],
  ['Asap Condensed', '400', 'asap-condensed-latin-400-normal'],
];
/** Fonts belong to the whole page, even when only a shadow root uses them. Without them, the computer's own are used. */
export function addFonts(): void {
  for (const [family, weight, file] of FONTS) document.fonts.add(new FontFace(family, `url(${chrome.runtime.getURL(`fonts/${file}.woff2`)})`, { weight }));
}
