// Runs after every build: the front page, the library and the items must be made in advance (docs/overview.md, Speed
// and hosting). If one of them starts reading the visitor's cookies or address on the server, Next.js
// goes back to making it for each visit without saying so; this stops the build instead.
import { readFileSync } from 'node:fs';

const READY_MADE = ['/', '/library', '/item'];

const { routes } = JSON.parse(readFileSync('.next/prerender-manifest.json', 'utf8'));
const missing = READY_MADE.filter((path) => routes[path]?.initialRevalidateSeconds !== false);
if (missing.length) {
  console.error(`\nThese screens are no longer made in advance: ${missing.join(', ')}.`);
  console.error('Something in src/app/(app) or src/app/(home) reads cookies, headers or the address on the server (cookies(), headers(), searchParams, getLocale()…). Read it in the browser instead.\n');
  process.exit(1);
}
console.log(`Made in advance: ${READY_MADE.join(', ')}`);
