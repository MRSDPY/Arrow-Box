#!/usr/bin/env node
/*
 * Hook / ad videos for Tug & Spool, recorded from the real game in headless Edge/Chrome.
 *
 *   node tools/makePromo.mjs                 list the videos
 *   node tools/makePromo.mjs one-rope        render one video   -> promo/out/one-rope.mp4
 *   node tools/makePromo.mjs all             render every video
 *   options: --fps 30|60 (default 60)  --keep (keep the JPEG frames)  --draft (30 fps, lower quality)
 *
 * How it works: promo/vclock.js freezes time in the page; for every video frame this script
 * advances the clock by exactly 1/fps and screenshots the page (1080x1920). Every sound the game
 * plays is logged with its time. promo/encoder.html then mixes the game's own sound files into a
 * soundtrack and encodes H.264 + AAC with WebCodecs into an MP4 (no ffmpeg).
 * Video scripts: promo/videos.js. Captions, hand, camera, end card: promo/director.js.
 * Needs Node 22+ and Edge or Chrome.
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'promo', 'out');
const BROWSER = process.env.CHROME || [
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome', '/usr/bin/chromium'
].find((p) => fs.existsSync(p));
const args = process.argv.slice(2);
const flag = (f) => args.includes(f);
const opt = (f, d) => { const i = args.indexOf(f); return i >= 0 ? args[i + 1] : d; };
const DRAFT = flag('--draft');
const FPS = +(opt('--fps', DRAFT ? 30 : 60));
const QUALITY = DRAFT ? 82 : 93;
const KEEP = flag('--keep');
const PROBE = opt('--probe', null);
let lastProbe = null;
const ids = args.filter((a, i) => !a.startsWith('--') && !(i > 0 && ['--fps', '--probe'].includes(args[i - 1])));
const PORT = 8800 + Math.floor(Math.random() * 90);
const DBG = 9400 + Math.floor(Math.random() * 90);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const LANDSCAPE = flag('--landscape');
// 1080 x 1920 portrait, or 1920 x 1080 for videos with `landscape: true` (Google Ads) or with
// --landscape (any video on the 16:9 stage, saved as <id>-16x9.mp4)
const PORTRAIT_VIEW = { width: 432, height: 768, deviceScaleFactor: 2.5, mobile: true };
const LANDSCAPE_VIEW = { width: 768, height: 432, deviceScaleFactor: 2.5, mobile: false };
let VIEW = PORTRAIT_VIEW;

// a believable save: everything seen (no tutorial popups), boosters stocked, worlds 1-10 open
function seedSave() {
  const stars = {};
  for (let n = 1; n <= 100; n++) stars[n] = 3;
  const seen = { hint: 1, cut: 1, spool: 1, reveal: 1, magnet: 1, shuffle: 1, hearts: true, heart_try: true, tut1: true, tut_pin: true, hg_v1: true, skins: true, holderSkins: true };
  for (const k of ['spin', 'daily', 'album', 'skins', 'holders', 'room']) seen['hgd_' + k] = seen['hgp_' + k] = true; // no tips on camera
  for (const m of ['hidden', 'rainbow', 'long', 'buttons', 'locks', 'pairs', 'pulleys', 'chameleon', 'caps', 'tightDock']) seen['m_' + m] = 1;
  const d = new Date(), day = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  return {
    level: 101, sfx: true, music: true, haptics: false, coins: 1260,
    boosters: { hint: 5, cut: 3, spool: 2, reveal: 3, magnet: 2, shuffle: 1 }, seen, stars,
    daily: { day: 3, last: d.toISOString().slice(0, 10) },
    album: { pages: { 0: true, 1: true, 2: true }, gold: 1 },
    ads: { day, watched: 1, chest: true, spin: true }, terms: true
  };
}

// Detect a "tiled" capture: the top-left block repeated down the image. Rows y and y + p match for
// some period p (real frames never do over a whole tile height). Runs in the page, off the clock.
const TILE_CHECK = `window.__tiled = async (b64, fx0, fx1) => {
  const bin = atob(b64), u = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
  const bmp = await createImageBitmap(new Blob([u], { type: 'image/jpeg' }));
  const W = bmp.width, H = bmp.height;
  const c = new OffscreenCanvas(W, H), x = c.getContext('2d', { willReadFrequently: true });
  x.drawImage(bmp, 0, 0); bmp.close();
  const d = x.getImageData(0, 0, W, H).data;
  // 16:9 stage: only look at the game column (the side background is a repeating dot pattern)
  const x0 = Math.floor(W * (fx0 || 0)), x1 = Math.floor(W * (fx1 || 1));
  const cols = []; for (let cx = x0 + 3; cx < x1; cx += 9) cols.push(cx);
  const row = (y) => cols.map((cx) => { const i = (y * W + cx) * 4; return d[i] + d[i + 1] + d[i + 2]; });
  const rows = []; for (let y = 0; y < H; y++) rows.push(row(y));
  const diff = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += Math.abs(a[i] - b[i]); return s / a.length; };
  // skip near-flat frames (flashes): every row looks alike there
  if (diff(rows[0], rows[Math.floor(H / 2)]) < 6 && diff(rows[Math.floor(H / 3)], rows[H - 1]) < 6) return false;
  for (let p = 160; p <= H - 160; p++) {
    if (diff(rows[5], rows[5 + p]) > 12) continue;
    let s = 0, n = 0;
    for (let y = 0; y + p < H && y < p; y += 6) { s += diff(rows[y], rows[y + p]); n++; }
    if (n > 20 && s / n < 9) return true;
  }
  return false;
}; true`;

/* ------------------------------------------------------------------ static server (+ POST /__save) */
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.wav': 'audio/wav', '.m4a': 'audio/mp4', '.ttf': 'font/ttf', '.css': 'text/css' };
const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  if (req.method === 'POST' && url.pathname === '/__save') {
    const file = path.resolve(ROOT, url.searchParams.get('file') || '');
    if (!file.startsWith(OUT)) { res.writeHead(403); return res.end(); }
    const parts = [];
    req.on('data', (c) => parts.push(c));
    req.on('end', () => { fs.writeFileSync(file, Buffer.concat(parts)); res.writeHead(200); res.end('ok'); });
    return;
  }
  const p = path.join(ROOT, decodeURIComponent(url.pathname));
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
// maxMs: give up when the page does not answer (a video script caught in an endless loop would hang here forever)
async function evaluate(expr, maxMs) {
  let timer;
  const call = cdp('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
  const r = await (maxMs ? Promise.race([call, new Promise((_, no) => { timer = setTimeout(() => no(new Error('page did not answer for ' + maxMs / 1000 + ' s, the video script is probably in an endless loop')), maxMs); })]) : call);
  clearTimeout(timer);
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception ? r.exceptionDetails.exception.description : r.exceptionDetails.text);
  return r.result.value;
}
async function navigate(url) {
  const loaded = onEvent('Page.loadEventFired');
  await cdp('Page.navigate', { url });
  await loaded;
}

async function listVideos() {
  await navigate(BASE + '/promo/encoder.html');
  await evaluate(fs.readFileSync(path.join(ROOT, 'promo', 'videos.js'), 'utf8'));
  // [id, title, landscape (false | true = 16:9 ad stage | 'native' = the game's own landscape layout), options]
  return evaluate('Object.entries(PromoVideos).map(([k, v]) => [k, v.title, v.landscape || false, { silent: !!v.silent, bitrate: v.bitrate || null, group: v.group || null, view: v.view || null }])');
}

async function render(id, landscape, vo) {
  vo = vo || {};
  // 'native': 1920x1080 of the game itself in its landscape layout (CrazyGames previews), no ad stage
  const native = landscape === 'native';
  const land = !native && (LANDSCAPE || landscape);
  VIEW = land || native ? LANDSCAPE_VIEW : PORTRAIT_VIEW;
  // a video's own CSS size (x 2.5 = output pixels), e.g. view: [432, 648] = 1080x1620 (2:3, CrazyGames portrait)
  if (vo.view) VIEW = { ...VIEW, width: vo.view[0], height: vo.view[1] };
  await cdp('Emulation.setDeviceMetricsOverride', VIEW);
  // the game's own 16:9 layout is the computer version (body.desk, viewport.js): it needs a mouse, not touch
  await cdp('Emulation.setTouchEmulationEnabled', native ? { enabled: false } : { enabled: true, maxTouchPoints: 5 });
  // CrazyGames has no video offers (hscore.config.js crazygames.ads), so its videos show none either
  if (vo.group === 'crazygames') await cdp('Page.addScriptToEvaluateOnNewDocument', { source: "document.addEventListener('DOMContentLoaded', () => document.body && document.body.classList.add('hs-no-rewarded'))" });
  console.log(`\n▶ ${id} (${FPS} fps${DRAFT ? ', draft' : ''}${land ? ', 16:9' : native ? ', 16:9 game' : ''}${vo.silent ? ', silent' : ''})`);
  const name = id + (LANDSCAPE && !landscape ? '-16x9' : '');
  const dir = path.join(OUT, name + '-frames');
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  await navigate(BASE + '/index.html?seed=1');
  await evaluate(`localStorage.clear(); localStorage.setItem('arrow_box_puzzle_save_v1', ${JSON.stringify(JSON.stringify(seedSave()))}); true`);
  // portrait: the game page itself; 16:9: promo/stage.html with the game in an iframe (scripts go
  // into the game frame, the stage page shares its clock and shows the captions / end card)
  await navigate(BASE + (land ? '/promo/stage.html' : '/index.html') + '?promo=' + encodeURIComponent(id));
  const inGame = (src) => land ? `document.getElementById('game').contentWindow.eval(${JSON.stringify(src)}); true` : src;
  await evaluate(inGame(fs.readFileSync(path.join(ROOT, 'promo', 'director.js'), 'utf8')));
  await evaluate(inGame(fs.readFileSync(path.join(ROOT, 'promo', 'videos.js'), 'utf8')));
  // no Terms / consent popups in videos (time is frozen, so the boot has not asked yet)
  await evaluate(inGame(`if (window.HSCore && HSCore.Privacy) HSCore.Privacy.run = () => Promise.resolve({ done: true }); true`));
  if (land) await evaluate(`{ const F = document.getElementById('game').contentWindow; window.PromoDirector = F.PromoDirector; window.PromoVideos = F.PromoVideos; } true`);
  const tileArgs = land ? `, ${(VIEW.width / 2 - 121.5) / VIEW.width}, ${(VIEW.width / 2 + 121.5) / VIEW.width}` : '';
  await evaluate(`window.__done = false; window.__err = null;
    (async () => { await PromoDirector.ready(); await PromoVideos[${JSON.stringify(id)}].run(PromoDirector); })()
      .then(() => { window.__done = true; }, (e) => { window.__err = String((e && e.stack) || e); }); true`);
  const frameMs = 1000 / FPS;
  let frames = 0, firstAt = null, t0 = null, lastLog = Date.now(), retakes = 0;
  await evaluate(TILE_CHECK);
  const started = Date.now();
  for (let guard = 0; ; guard++) {
    const st = await evaluate(`(async () => {
      const rec = !!(window.PromoDirector && PromoDirector.recording);
      await __vclock.step(rec ? ${frameMs} : 50);
      return { rec: !!(window.PromoDirector && PromoDirector.recording), done: window.__done, err: window.__err, now: __vclock.now, t0: window.PromoDirector ? PromoDirector.t0 : 0 };
    })()`, 240000);
    if (st.err) throw new Error('video script failed: ' + st.err);
    if (st.rec) {
      if (firstAt == null) { firstAt = st.now / 1000; t0 = st.t0; }
      // headless now and then returns a frame made of one tile repeated: time is frozen, so just shoot again
      let shot = null;
      for (let attempt = 0; attempt < 4; attempt++) {
        if (attempt) await sleep(40 * attempt);
        shot = await cdp('Page.captureScreenshot', { format: 'jpeg', quality: QUALITY, fromSurface: true, clip: { x: 0, y: 0, width: VIEW.width, height: VIEW.height, scale: 1 } });
        if (!(await evaluate(`__tiled(${JSON.stringify(shot.data)}${tileArgs})`))) break;
        retakes++;
      }
      fs.writeFileSync(path.join(dir, String(frames).padStart(5, '0') + '.jpg'), Buffer.from(shot.data, 'base64'));
      frames++;
      if (PROBE) { const v = JSON.stringify(await evaluate(PROBE)); if (v !== lastProbe) { console.log(`  [${(frames / FPS).toFixed(2)}s] ${v}`); lastProbe = v; } }
      if (Date.now() - lastLog > 5000) { lastLog = Date.now(); console.log(`  ${frames} frames (${(frames / FPS).toFixed(1)}s of video)`); }
    }
    if (st.done) break;
    if (!st.rec && frames === 0 && st.now > 180000) {
      const diag = await evaluate(`({ game: !!window.arrowBoxGame, levels: window.arrowBoxGame && arrowBoxGame.levelsLoaded, boot: !!document.getElementById('boot'), dir: !!window.PromoDirector, layer: !!document.getElementById('pdLayer'), state: !!(window.arrowBoxGame && arrowBoxGame.state) })`);
      throw new Error('setup took over 180 s of game time ' + JSON.stringify(diag));
    }
    if (frames > FPS * 90) throw new Error('video over 90 s, stopping');
  }
  const info = await evaluate(`({ audio: PromoDirector.audio, music: PromoDirector.music, meta: PromoDirector.meta })`);
  const shift = firstAt - t0; // first frame came this late after D.startRecording()
  const duration = frames / FPS;
  if (retakes) console.log(`  re-shot ${retakes} glitched frame(s)`);
  console.log(`  captured ${frames} frames = ${duration.toFixed(2)}s in ${Math.round((Date.now() - started) / 1000)}s` + (info.meta.level ? ` (level ${info.meta.level})` : ''));
  fs.writeFileSync(path.join(OUT, name + '.json'), JSON.stringify({ id, fps: FPS, frames, duration, shift, ...info }, null, 1));

  // encode
  await navigate(BASE + '/promo/encoder.html');
  const cfg = {
    frames, fps: FPS, width: VIEW.width * VIEW.deviceScaleFactor, height: VIEW.height * VIEW.deviceScaleFactor, duration,
    frameUrl: '/promo/out/' + name + '-frames/',
    audio: info.audio.map((e) => ({ ...e, t: e.t - shift })),
    music: info.music.map((m) => ({ ...m, t: Math.max(0, m.t - shift) })),
    out: 'promo/out/' + name + '.mp4', bitrate: DRAFT ? 8e6 : vo.bitrate, silent: !!vo.silent
  };
  const log = await evaluate(`encodePromo(${JSON.stringify(cfg)})`);
  log.forEach((l) => console.log('  ' + l));
  const check = await evaluate(`verifyPromo('/promo/out/${name}.mp4')`);
  console.log('  playback check: ' + JSON.stringify(check));
  if (!KEEP) fs.rmSync(dir, { recursive: true, force: true });
  console.log('  ✔ promo/out/' + name + '.mp4');
}

async function main() {
  if (!BROWSER) throw new Error('No Edge/Chrome found (set CHROME=...)');
  fs.mkdirSync(OUT, { recursive: true });
  // browser profile next to the output (not on the system drive), deleted at the end
  const profile = fs.mkdtempSync(path.join(OUT, '.profile-'));
  // the browser's own temp files go next to the output too (the system drive may be small)
  const tmpDir = path.join(OUT, 'tmp');
  fs.mkdirSync(tmpDir, { recursive: true });
  const browser = spawn(BROWSER, ['--headless=new', '--remote-debugging-port=' + DBG, '--user-data-dir=' + profile, '--hide-scrollbars',
    '--force-color-profile=srgb', '--disable-extensions', '--disable-gpu', '--no-first-run', '--mute-audio',
    '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows',
    '--disable-component-update', 'about:blank'], { stdio: 'ignore', env: { ...process.env, TEMP: tmpDir, TMP: tmpDir } });
  // stop the whole browser (all child processes), also on Ctrl+C
  const killBrowser = () => {
    try {
      browser.kill('SIGKILL');
      // Edge on Windows hands over to a new process: stop every process using this run's profile
      if (process.platform === 'win32') {
        const tag = path.basename(profile);
        spawnSync('powershell', ['-NoProfile', '-Command',
          `Get-CimInstance Win32_Process -Filter "Name='msedge.exe' OR Name='chrome.exe'" | Where-Object { $_.CommandLine -like '*${tag}*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }`],
        { stdio: 'ignore' });
      }
    } catch (_) {}
  };
  process.on('SIGINT', () => { killBrowser(); process.exit(130); });
  process.on('SIGTERM', () => { killBrowser(); process.exit(143); });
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
    await cdp('Page.enable');
    await cdp('Runtime.enable');
    await cdp('Page.addScriptToEvaluateOnNewDocument', { source: fs.readFileSync(path.join(ROOT, 'promo', 'vclock.js'), 'utf8') });
    await cdp('Emulation.setDeviceMetricsOverride', VIEW);
    await cdp('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });

    const all = await listVideos();
    if (!ids.length) {
      console.log('Videos:\n' + all.map(([k, t, l]) => `  ${k.padEnd(22)} ${l ? '[16:9] ' : ''}${t}`).join('\n') + '\n\nnode tools/makePromo.mjs <id>|all|all16x9|crazygames [--fps 30] [--draft] [--keep] [--landscape]');
      return;
    }
    const list = ids.includes('all') ? all.filter((v) => !v[2] && !v[3].group).map(([k]) => k)
      : ids.includes('all16x9') ? all.filter((v) => v[2] === true).map(([k]) => k)
      : ids.includes('crazygames') ? all.filter((v) => v[3].group === 'crazygames').map(([k]) => k) : ids;
    for (const id of list) {
      const v = all.find(([k]) => k === id);
      if (!v) throw new Error('unknown video ' + id);
      await render(id, v[2], v[3]);
    }
  } finally {
    try { ws && ws.close(); } catch (_) {}
    killBrowser();
    server.close();
    await sleep(1500);
    try { fs.rmSync(profile, { recursive: true, force: true }); } catch (_) {}
  }
}

main().then(() => process.exit(0), (e) => { console.error(e); process.exit(1); });
