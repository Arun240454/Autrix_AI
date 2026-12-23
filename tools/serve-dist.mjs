// Serves the production build with SPA fallback (used by Playwright and `npm run serve:dist`).
// Usage: node tools/serve-dist.mjs [port]
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';

const port = Number(process.argv[2] ?? 4300);
const root = join(process.cwd(), 'dist', 'autrix-marketing-demo', 'browser');
// Send the same security headers (incl. CSP) as Azure Static Web Apps, so problems show up locally.
const swa = JSON.parse(await readFile(join(root, 'staticwebapp.config.json'), 'utf8').catch(() => '{}'));
const headers = swa.globalHeaders ?? {};
const types = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ico': 'image/x-icon', '.png': 'image/png',
};
createServer(async (req, res) => {
  const urlPath = normalize(decodeURIComponent((req.url ?? '/').split('?')[0])).replace(/^(\.\.[/\\])+/, '');
  let file = join(root, urlPath);
  try { if (!(await stat(file)).isFile()) throw new Error('dir'); } catch { file = join(root, 'index.html'); }
  res.writeHead(200, { ...headers, 'content-type': types[extname(file)] ?? 'application/octet-stream' });
  res.end(await readFile(file));
}).listen(port, () => console.log(`Serving ${root} on http://localhost:${port}`));
