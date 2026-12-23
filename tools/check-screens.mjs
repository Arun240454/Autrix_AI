// Visual + console check of built screens using Playwright (dev tool, not shipped).
// Usage: node tools/check-screens.mjs <outDir> <width> <route> [route...]
import { chromium } from '@playwright/test';
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join } from 'node:path';

const [outDir, width, ...routes] = process.argv.slice(2);
const root = join(process.cwd(), 'dist', 'autrix-marketing-demo', 'browser');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.woff': 'font/woff' };
const server = createServer(async (req, res) => {
  let p = join(root, decodeURIComponent(req.url.split('?')[0]));
  try { if (!(await stat(p)).isFile()) throw 0; } catch { p = join(root, 'index.html'); }
  res.writeHead(200, { 'content-type': types[extname(p)] ?? 'application/octet-stream' });
  res.end(await readFile(p));
}).listen(4300);

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: Number(width), height: 900 } });
const dark = process.env.DARK === '1';
await ctx.addInitScript((d) => {
  if (d) localStorage.setItem('autrix-demo-theme', 'dark');
  if (!localStorage.getItem('autrix-demo-session')) localStorage.setItem('autrix-demo-session', JSON.stringify({ loggedIn: true, role: 'founder' }));
}, dark);
const page = await ctx.newPage();
const problems = [];
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') problems.push(`[${m.type()}] ${m.text()}`); });
page.on('pageerror', (e) => problems.push(`[pageerror] ${e.message}`));
for (const r of routes) {
  const [route, role] = r.split('@');
  if (role) await page.evaluate((ro) => localStorage.setItem('autrix-demo-session', JSON.stringify({ loggedIn: true, role: ro })), role).catch(() => {});
  await page.goto(`http://localhost:4300${route}`);
  await page.waitForTimeout(1500);
  const name = route.replace(/[^a-z0-9]+/gi, '_').replace(/^_|_$/g, '') || 'root';
  await page.screenshot({ path: join(outDir, `${name}${role ? '_' + role : ''}${dark ? '_dark' : ''}_${width}.png`), fullPage: true });
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
  console.log(`${route} ${role ?? ''} -> ok${overflow ? ' (HORIZONTAL OVERFLOW)' : ''}`);
}
console.log(problems.length ? 'PROBLEMS:\n' + [...new Set(problems)].join('\n') : 'No console errors or warnings');
await browser.close();
server.close();
