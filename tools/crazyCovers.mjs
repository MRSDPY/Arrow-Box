#!/usr/bin/env node
// Renders the three CrazyGames covers from store/crazygames/cover-3d.html (own static server + headless Chrome / Edge).
//   node tools/crazyCovers.mjs [landscape | portrait | square]     (3D, drawn by the graphics card)
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'store', 'crazygames');
const COVERS = [['landscape', 1920, 1080], ['portrait', 800, 1200], ['square', 800, 800]];
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.ttf': 'font/ttf' };
const EXE = [process.env.CHROME, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find((p) => p && fs.existsSync(p));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const server = http.createServer((req, res) => {
  const p = path.join(ROOT, decodeURIComponent(req.url.split('?')[0]));
  if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(p)] || 'application/octet-stream' });
  fs.createReadStream(p).pipe(res);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'cg-covers-'));
const browser = spawn(EXE, ['--headless=new', '--remote-debugging-port=0', '--user-data-dir=' + profile, '--hide-scrollbars', '--no-first-run', 'about:blank'], { stdio: 'ignore' });
let port = null;
for (let i = 0; i < 80 && !port; i++) { await sleep(150); try { port = fs.readFileSync(path.join(profile, 'DevToolsActivePort'), 'utf8').split('\n')[0]; } catch (_) {} }
const tab = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === 'page');
const ws = new WebSocket(tab.webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let id = 0; const pending = {};
ws.onmessage = (e) => { const m = JSON.parse(e.data); if (pending[m.id]) pending[m.id](m.result); };
const send = (method, params = {}) => new Promise((r) => { pending[++id] = r; ws.send(JSON.stringify({ id, method, params })); });
for (const [f, w, h] of COVERS.filter((c) => !process.argv[2] || c[0] === process.argv[2])) {
  await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url: `http://127.0.0.1:${server.address().port}/store/crazygames/cover-3d.html?f=${f}` });
  // wait for the new page itself, then for its picture (coverReady gives 0 = no WebGL error)
  let ready = null;
  for (let i = 0; i < 100 && !ready; i++) { await sleep(100); ready = (await send('Runtime.evaluate', { expression: `location.search === '?f=${f}' && !!window.coverReady`, returnByValue: true })).result.value; }
  const done = await send('Runtime.evaluate', { expression: 'window.coverReady', awaitPromise: true, returnByValue: true });
  if (!ready || done.exceptionDetails || done.result.value !== 0) throw new Error('cover not drawn: ' + JSON.stringify(done).slice(0, 400));
  await sleep(300);
  const shot = await send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(path.join(OUT, `cover-${f}-${w}x${h}.png`), Buffer.from(shot.data, 'base64'));
  console.log(`cover-${f}-${w}x${h}.png`);
}
ws.close(); browser.kill(); server.close();
await sleep(500);
try { fs.rmSync(profile, { recursive: true, force: true }); } catch (_) {}
process.exit(0);
