// Copies pdf.js's files the browser loads from our own site into public/:
//   - the background worker (public/pdf.worker.min.mjs)
//   - decoders for image formats common in scanned books (JPEG 2000, JBIG2: wasm/), color
//     profiles (iccs/), the 14 standard PDF fonts (standard_fonts/) and character maps for
//     Asian scripts (cmaps/) — all in public/pdfjs/. Without them some PDFs show blank pages.
// Runs after every install (npm "postinstall"), so they always match the installed pdf.js version.
import { copyFileSync, cpSync, mkdirSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const from = (p) => fileURLToPath(new URL(`../node_modules/pdfjs-dist/${p}`, import.meta.url));
const to = (p) => fileURLToPath(new URL(`../public/${p}`, import.meta.url));

mkdirSync(to(''), { recursive: true });
copyFileSync(from('build/pdf.worker.min.mjs'), to('pdf.worker.min.mjs'));
rmSync(to('pdfjs'), { recursive: true, force: true });
for (const dir of ['wasm', 'iccs', 'standard_fonts', 'cmaps']) cpSync(from(dir), to(`pdfjs/${dir}`), { recursive: true });
console.log('pdf.js worker and assets copied to public/');
