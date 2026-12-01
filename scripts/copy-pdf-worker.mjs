// Copies pdf.js's background worker into public/, so the browser can load it from our own site.
// Runs after every install (npm "postinstall"), so it always matches the installed pdf.js version.
import { copyFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const from = fileURLToPath(new URL('../node_modules/pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url));
const to = fileURLToPath(new URL('../public/pdf.worker.min.mjs', import.meta.url));
mkdirSync(fileURLToPath(new URL('../public/', import.meta.url)), { recursive: true });
copyFileSync(from, to);
console.log('pdf.js worker copied to public/pdf.worker.min.mjs');
