/* Ad images for Google App campaigns.  node tools/adArt.mjs  ->  store/ads/<concept>-<size>.png
 * Template: store/ads/ads.html (uses the real game shots in store/play/raw). Needs Node 22+ and Edge or Chrome. */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'store', 'ads');
const BROWSER = process.env.CHROME || [
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  '/usr/bin/google-chrome', '/usr/bin/chromium'
].find((p) => fs.existsSync(p));
const PORT = 8900 + Math.floor(Math.random() * 90);
const DBG = 9500 + Math.floor(Math.random() * 90);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const CONCEPTS = ['board', 'spools', 'pictures', 'reveal', 'hard', 'levels', 'spool', 'findit'];
const SIZES = { landscape: [1200, 628], square: [1200, 1200], portrait: [1200, 1500], story: [1080, 1920] };

/* ------------------------------------------------------------------ static server */
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.wav': 'audio/wav', '.m4a': 'audio/mp4', '.ttf': 'font/ttf', '.css': 'text/css' };
const server = http.createServer((req, res) => {
  const p = path.join(ROOT, decodeURIComponent(req.url.split('?')[0]));
  if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
  fs.createReadStream(p).pipe(res);
}).listen(PORT);
const BASE = 'http://127.0.0.1:' + PORT;

/* ------------------------------------------------------------------ DevTools protocol */
let ws, msgId = 0;
const pending = {}, waiters = [];
function cdp(method, params) {
  return new Promise((resolve, reject) => {
    const id = ++msgId;
    pending[id] = { resolve, reject };
    ws.send(JSON.stringify({ id, method, params: params || {} }));
  });
}
function onEvent(name) { return new Promise((r) => waiters.push({ name, r })); }
async function evaluate(expr) {
  const r = await cdp('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception ? r.exceptionDetails.exception.description : r.exceptionDetails.text);
  return r.result.value;
}
async function navigate(url) {
  const loaded = onEvent('Page.loadEventFired');
  await cdp('Page.navigate', { url });
  await loaded;
}
// Headless captures now and then come out as the same strip repeated down the image. Capturing through
// the full-page path (explicit clip + captureBeyondViewport) avoids most; looksTiled() catches the rest.
let viewW = 0, viewH = 0;
async function grab() {
  const r = await cdp('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, fromSurface: true,
    clip: { x: 0, y: 0, width: viewW, height: viewH, scale: 1 } });
  return r.data;
}
async function looksTiled() {
  // a tiled capture repeats a horizontal strip: look for any period where the strip below matches
  // the one above almost exactly (real screens never do). Transparent images (icon art) are skipped.
  return evaluate(`(async () => {
    const img = new Image(); img.src = 'data:image/png;base64,' + window.__lastShot;
    await img.decode();
    const W = 48, H = 160;
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const x = c.getContext('2d'); x.drawImage(img, 0, 0, W, H);
    const d = x.getImageData(0, 0, W, H).data;
    let alpha = 0; for (let i = 3; i < d.length; i += 4) alpha += d[i];
    if (alpha / (W * H) < 128) return false;
    for (let p = 16; p <= 80; p++) {
      let diff = 0;
      for (let y = 0; y < p; y++) for (let i = 0; i < W * 4; i++) diff += Math.abs(d[y * W * 4 + i] - d[(y + p) * W * 4 + i]);
      if (diff / (p * W * 4) < 3) return true;
    }
    return false;
  })()`);
}
async function capture(file) {
  let data = null;
  for (let attempt = 0; attempt < 5; attempt++) {
    await cdp('Page.captureScreenshot', { format: 'png' }); // throwaway
    await sleep(250);
    data = await grab();
    await evaluate('window.__lastShot = ' + JSON.stringify(data) + '; true');
    if (!(await looksTiled())) break;
    console.log('    (tiled capture, retrying)');
    await sleep(600);
  }
  const r = { data };
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, Buffer.from(r.data, 'base64'));
  console.log('  ' + path.relative(ROOT, file));
}


async function main() {
  if (!BROWSER) throw new Error('No Edge/Chrome found (set CHROME=...)');
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'tugspool-ads-'));
  const browser = spawn(BROWSER, ['--headless=new', '--remote-debugging-port=' + DBG, '--user-data-dir=' + profile, '--hide-scrollbars', '--force-color-profile=srgb', '--disable-extensions', '--disable-gpu', '--no-first-run', 'about:blank'], { stdio: 'ignore' });
  try {
    let tabs = null;
    for (let i = 0; i < 60 && !tabs; i++) { await sleep(250); try { tabs = await (await fetch('http://127.0.0.1:' + DBG + '/json')).json(); } catch (_) {} }
    ws = new WebSocket(tabs.find((t) => t.type === 'page').webSocketDebuggerUrl);
    await new Promise((r) => (ws.onopen = r));
    ws.onmessage = (e) => {
      const m = JSON.parse(e.data);
      if (m.id && pending[m.id]) { (m.error ? pending[m.id].reject : pending[m.id].resolve)(m.error || m.result); delete pending[m.id]; }
      else if (m.method) for (let i = waiters.length - 1; i >= 0; i--) if (waiters[i].name === m.method) { waiters[i].r(m.params); waiters.splice(i, 1); }
    };
    await cdp('Page.enable'); await cdp('Runtime.enable');
    // final app icon art (store/icon/icon.html, default look) on transparent, for the 'spool' design
    await cdp('Emulation.setDeviceMetricsOverride', { width: 1024, height: 1024, deviceScaleFactor: 1, mobile: false }); viewW = 1024; viewH = 1024;
    await cdp('Emulation.setDefaultBackgroundColorOverride', { color: { r: 0, g: 0, b: 0, a: 0 } });
    await navigate(BASE + '/store/icon/icon.html?layer=fg&scale=0.95');
    await sleep(600);
    await capture(path.join(OUT, 'icon-fg.png'));
    await cdp('Emulation.setDefaultBackgroundColorOverride', {});
    const only = process.argv[2];
    for (const concept of CONCEPTS) {
      if (only && only !== concept) continue;
      for (const [size, [w, h]] of Object.entries(SIZES)) {
        await cdp('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false }); viewW = w; viewH = h;
        await navigate(BASE + '/store/ads/ads.html?concept=' + concept + '&size=' + size);
        await evaluate('window.adReady.then(() => document.fonts.ready).then(() => new Promise((r) => setTimeout(r, 500))).then(() => true)');
        await capture(path.join(OUT, concept + '-' + size + '.png'));
      }
    }
  } finally {
    try { ws && ws.close(); } catch (_) {}
    browser.kill(); server.close();
  }
}
main().then(() => process.exit(0), (e) => { console.error(e); process.exit(1); });
