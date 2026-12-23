// Serves the speed test on this computer only. Start it with: npm run speed-test
// Then open the address it prints, in Chrome and in Safari. Stop it with Ctrl+C.
import { createServer } from 'node:http';
import { readdir, readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const sqlite = join(here, '../../node_modules/@sqlite.org/sqlite-wasm/dist');
const files = {
  '/': [join(here, 'index.html'), 'text/html; charset=utf-8'],
  '/worker.mjs': [join(here, 'worker.mjs'), 'text/javascript'],
};
for (const name of await readdir(sqlite).catch(() => [])) {
  if (/\.m?js$/.test(name)) files[`/sqlite/${name}`] = [join(sqlite, name), 'text/javascript'];
  if (name.endsWith('.wasm')) files[`/sqlite/${name}`] = [join(sqlite, name), 'application/wasm'];
}
const port = Number(process.env.PORT ?? 4777);

createServer(async (req, res) => {
  const file = files[new URL(req.url, 'http://localhost').pathname];
  if (!file) return res.writeHead(404).end();
  try {
    const body = await readFile(file[0]);
    res.writeHead(200, { 'content-type': file[1], 'cache-control': 'no-store' }).end(body);
  } catch {
    res.writeHead(500).end('Missing file. Run "npm install" first.');
  }
}).listen(port, '127.0.0.1', () => console.log(`Speed test: http://localhost:${port}  (Ctrl+C to stop)`));
