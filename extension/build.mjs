// Builds the browser extension into extension/dist: the folder that Chrome loads.
//   npm run extension            works with staging (develop--qipu-app.netlify.app)
//   npm run extension -- --local works with Qipu running on this computer (http://localhost:3000)

import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.dirname(here);
const out = path.join(here, 'dist');

// Production (https://qipu.com.ar) once `main` has components/extension/ExtensionBridge.tsx.
const site = process.argv.includes('--local') ? 'http://localhost:3000' : 'https://develop--qipu-app.netlify.app';
const VERSION = '0.6.0';

// Google Scholar has an address per country, and Chrome takes no "scholar.google.*". One left out only
// misses the buttons.
const SCHOLAR = [
  ...'com com.ar com.bo com.br com.co com.cu com.do com.ec com.gt com.mx com.ni com.pa com.pe com.pr com.py com.sv com.uy cl co.cr co.ve es hn pt'.split(' '),
  ...'at be ca ch co.uk com.au cz de dk fi fr gr hu ie it nl no pl ro ru se'.split(' '),
  ...'co.id co.il co.in co.jp co.kr co.nz co.th co.za com.eg com.hk com.my com.ph com.pk com.sg com.tr com.tw com.ua com.vn'.split(' '),
].map((end) => `https://scholar.google.${end}/scholar*`);

// The other sites whose lists get their buttons by themselves.
const LISTS = Object.values(JSON.parse(await readFile(path.join(here, 'src/sites/known.json'), 'utf8')))
  .flat()
  .map((host) => `*://${host}/*`);

await rm(out, { recursive: true, force: true });
await mkdir(path.join(out, 'fonts'), { recursive: true });

const common = {
  absWorkingDir: root,
  outdir: out,
  bundle: true,
  minify: true,
  target: 'chrome122',
  jsx: 'automatic',
  alias: { '@': path.join(root, 'src') },
  define: { __QIPU_SITE__: JSON.stringify(site), 'process.env.NODE_ENV': '"production"' },
  legalComments: 'none',
  metafile: true,
};
const scripts = await build({
  ...common,
  entryPoints: { background: 'extension/src/background.ts', bridge: 'extension/src/bridge.ts', list: 'extension/src/list.ts', allow: 'extension/src/allow.ts', offscreen: 'extension/src/offscreen.ts' },
  format: 'iife',
});
// The window, in pieces: what reads PDFs is large, and only loaded for a PDF.
const popup = await build({ ...common, entryPoints: { popup: 'extension/src/popup.tsx' }, format: 'esm', splitting: true, chunkNames: 'chunks/[hash]' });

const icons = Object.fromEntries([16, 32, 48, 128].map((n) => [n, `icons/${n}.png`]));
await writeFile(
  path.join(out, 'manifest.json'),
  JSON.stringify(
    {
      manifest_version: 3,
      name: site.startsWith('http:') ? 'Qipu (local)' : 'Qipu',
      description: '__MSG_about__',
      default_locale: 'es',
      version: VERSION,
      minimum_chrome_version: '122',
      icons,
      action: { default_popup: 'popup.html', default_icon: icons, default_title: '__MSG_button__' },
      background: { service_worker: 'background.js' },
      // activeTab: only the page where the person presses the button, and only then.
      // declarativeContent: the browser compares pages with the signs in arrow.ts; the extension reads nothing.
      permissions: ['activeTab', 'declarativeContent', 'offscreen', 'scripting', 'storage'],
      host_permissions: [`${site}/*`],
      // To fetch PDFs from the journals' sites. Asked for the first time one is needed (allow.html).
      optional_host_permissions: ['https://*/*', 'http://*/*'],
      content_scripts: [
        { matches: [`${site}/*`], js: ['bridge.js'], run_at: 'document_start' },
        { matches: [...SCHOLAR, ...LISTS], js: ['list.js'], run_at: 'document_end' },
      ],
      // Only the fonts, for the buttons on any list. Their address changes each time, so no site can use it to
      // find out who has the extension.
      web_accessible_resources: [{ resources: ['fonts/*.woff2'], matches: ['https://*/*', 'http://*/*'], use_dynamic_url: true }],
    },
    null,
    2,
  ),
);

// Chrome's own names for the languages: Brazilian Portuguese is pt_BR.
for (const [locale, folder] of [['es', 'es'], ['en', 'en'], ['pt', 'pt_BR']]) {
  const { extension } = JSON.parse(await readFile(path.join(root, 'src/messages', `${locale}.json`), 'utf8'));
  await mkdir(path.join(out, '_locales', folder), { recursive: true });
  await writeFile(path.join(out, '_locales', folder, 'messages.json'), JSON.stringify({ about: { message: extension.about }, button: { message: extension.button } }));
}

for (const f of ['popup.html', 'popup.css', 'allow.html', 'offscreen.html', 'icons']) await cp(path.join(here, f), path.join(out, f), { recursive: true });
await cp(path.join(here, 'fonts'), path.join(out, 'fonts'), { recursive: true });
for (const f of ['eb-garamond.woff2', 'eb-garamond-OFL.txt', 'ibm-plex-mono-400.woff2', 'ibm-plex-mono-500.woff2', 'ibm-plex-mono-OFL.txt']) await cp(path.join(root, 'src/app/fonts', f), path.join(out, 'fonts', f));

// What reads a PDF's text (src/lib/pdf/assets.ts says where it is looked for).
await cp(path.join(root, 'node_modules/pdfjs-dist/build/pdf.worker.min.mjs'), path.join(out, 'pdf.worker.min.mjs'));
await cp(path.join(root, 'node_modules/pdfjs-dist/cmaps'), path.join(out, 'pdfjs/cmaps'), { recursive: true });

for (const [file, { bytes }] of Object.entries({ ...scripts.metafile.outputs, ...popup.metafile.outputs })) console.log(`${path.basename(file)}  ${Math.round(bytes / 1024)} KB`);
console.log(`Qipu's extension ${VERSION}, for ${site}: extension/dist`);
