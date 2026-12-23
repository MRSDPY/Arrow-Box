#!/usr/bin/env node
/*
 * Google Play store art for Tug & Spool, made from the real game in headless Edge/Chrome.
 *
 *   node tools/storeArt.mjs            everything
 *   node tools/storeArt.mjs --raw      only re-capture the raw gameplay shots
 *   node tools/storeArt.mjs --frames   only re-render captions/frames + feature graphic from existing raw shots
 *   node tools/storeArt.mjs --feature  only re-capture the feature boards and re-render the feature graphic
 *
 * Output (store/play/):
 *   raw/NN-name.png              1080x1920 captures of the game (no frame)
 *   screenshots/NN-name.png      1080x1920 phone screenshots with caption (upload these, in order)
 *   feature-graphic.png          1024x500 feature graphic
 *
 * Every shot is the real game: a seeded save, real levels, the solver playing real moves.
 * Captions live in SHOTS below; the frame design is store/play/frame.html, the feature graphic
 * store/play/feature.html. Needs Node 22+ (global WebSocket) and Edge or Chrome.
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'store', 'play');
const BROWSER = process.env.CHROME || [
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome', '/usr/bin/chromium'
].find((p) => fs.existsSync(p));
const ONLY_RAW = process.argv.includes('--raw');
const ONLY_FEATURE = process.argv.includes('--feature');
// --only 01,06 = just these screenshots (raw + framed), no feature graphic; parts can run side by side
const ONLY = process.argv.includes('--only') ? process.argv[process.argv.indexOf('--only') + 1].split(',') : null;
const ONLY_FRAMES = process.argv.includes('--frames') || ONLY_FEATURE;
const PORT = 8900 + Math.floor(Math.random() * 90);
const DBG = 9500 + Math.floor(Math.random() * 90);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// phone capture: 432x768 CSS px at 2.5x = 1080x1920 (9:16, Play's max is 2:1)
const PHONE = { width: 432, height: 768, deviceScaleFactor: 2.5, mobile: true };

/* ------------------------------------------------------------------ shots
 * setup: JS run in the game page (async; `g` = arrowBoxGame, helpers from PAGE_HELPERS).
 * title / sub: the caption on the framed screenshot. */
const SHOTS = [
  { id: '01-pull', title: 'PULL THE ROPES FREE', sub: 'A cozy arrow puzzle with real ropes!',
    setup: `await play(19, 0.25); await flyNext(0.22);` },
  { id: '02-wind', title: 'WIND EVERY ROPE', sub: 'Send each rope to a spool of its color',
    setup: `await play(39, 0.45); await closeHolder();` },
  { id: '03-reveal', title: 'REVEAL A PICTURE', sub: 'Every cleared board turns into art',
    setup: `await winLevel(8);` },
  { id: '04-levels', title: '100 HAND-MADE LEVELS', sub: 'Cozy worlds full of pictures to make',
    setup: `g.save.level = 23; await g.openMap(); await wait(900);` },
  { id: '05-hard', title: 'BRAIN-TWISTING FUN', sub: 'Tricky HARD and SUPER HARD levels',
    setup: `await play(20, 0, { banner: true });` },
  { id: '06-room', title: 'DECORATE YOUR ROOM', sub: 'Earn coins and fill your Sewing Room',
    setup: `g.save.coins = 1260; g.room.show(); await wait(700);` },
  { id: '07-album', title: 'COLLECT THEM ALL', sub: 'Fill your picture album, world by world',
    setup: `g.showScreen('home'); await wait(400); g.album.open(); g.album.page = 0; g.album.render(); await wait(900);` },
  { id: '08-rewards', title: 'DAILY GIFTS & SPINS', sub: 'Lucky spins, chests and daily rewards',
    setup: `document.body.classList.remove('no-rewarded'); g.showScreen('home'); await wait(400); g.adRewards.openSpin(); await wait(900);`, ads: true },
];

// boards cut out of the real game for the feature graphic (raw/feature-<id>.png)
const FEATURE_BOARDS = [
  { id: 'owl', level: 19 },
  { id: 'bear', level: 39 },
  { id: 'octopus', level: 49 },
  { id: 'cat', level: 8 },
  { id: 'ladybug', level: 74 },
  { id: 'butterfly', level: 17 },
  { id: 'holders', level: 39, frac: 0.5, fly: 0.5, part: 'boxes' },
];

// a believable mid-game save: world 5, stars on everything done, every booster unlocked
function seedSave() {
  const stars = {};
  for (let n = 1; n <= 40; n++) stars[n] = n % 7 === 0 ? 2 : 3;
  const seen = { hint: 1, cut: 1, spool: 1, reveal: 1, magnet: 1, shuffle: 1, hearts: true, heart_try: true, tut1: true, tut_pin: true, hg_v1: true, skins: true, holderSkins: true };
  for (const k of ['spin', 'daily', 'album', 'skins', 'holders', 'room']) seen['hgd_' + k] = seen['hgp_' + k] = true;
  // Sewing Room with everything but one item, in mixed colors
  const own = {}, use = {};
  ['rug', 'curtains', 'table', 'lamp', 'shelf', 'machine', 'cat'].forEach((id) => { own[id] = [0, 1]; use[id] = 0; }); // the chair is still to buy
  return {
    level: 41, sfx: false, music: false, coins: 1260,
    boosters: { hint: 5, cut: 3, spool: 2, reveal: 3, magnet: 2, shuffle: 1 },
    seen, stars,
    room: { own, use, done: {} },
    iap: { given: {}, paid: true, starterOff: true },
    daily: { day: 3, last: new Date().toISOString().slice(0, 10) },
    album: { pages: { 0: true, 1: true, 2: true }, gold: 1 },
    ads: { day: (() => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); })(), watched: 1, chest: false, spin: false }
  };
}

// splash, Terms popup (accepted), loading screen: wait until the game itself is on screen
const BOOT = `
  for (let i = 0; i < 200 && (typeof arrowBoxGame !== 'object' || document.getElementById('boot')); i++) {
    const terms = document.querySelector('.hs-pv.is-terms .hs-pv-btn');
    if (terms) terms.click();
    await new Promise((r) => setTimeout(r, 100));
  }
  await arrowBoxGame.levelsReady;
  // no ad strip and no reminder chip in store pictures
  if (window.AdBanner) { AdBanner.show = () => {}; AdBanner.hide(); }
  if (arrowBoxGame.guide) arrowBoxGame.guide.reminded = true;
  await new Promise((r) => setTimeout(r, 700));
`;

const PAGE_HELPERS = `
  const g = arrowBoxGame, S = ArrowSolver;
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const closeAll = () => { document.querySelectorAll('.overlay.open').forEach((o) => o.classList.remove('open')); g.unlockQueue = []; };
  const busy = () => { const s = g.state; return s.flyingRopes.length || s.activeBoxes.some((b) => b && (b.completeTimer >= 0 || b.leaving)) || s.arrows.some((a) => a.bonk); };
  const settle = () => { let k = 0; while (busy() && k++ < 400) g.update(0.05); };
  // store look: every rope shows its colour (as after the Reveal booster), full hearts, no combo text
  const tidy = () => {
    const s = g.state;
    s.arrows.forEach((a) => { a.hidden = false; a.revealAnim = 0; });
    s.hearts = 3; g.updateHeartsUI();
    s.toast = null; s.hintArrowId = null; s.blockerArrowId = null; s.blockerFlash = 0;
    if (g.fx && g.fx.clear) g.fx.clear();
    if (window.UiFx && UiFx.clear) UiFx.clear();
    document.querySelectorAll('.fly-coin').forEach((e) => e.remove());
    document.querySelectorAll('.raised').forEach((e) => e.classList.remove('raised'));
    g.coinFlights = 0; g.displayCoins = null; g.updateCoinsUI();
  };
  let solution = null, step = 0;
  // start level n and play a fraction (frac) of the solver solution, instantly
  async function play(n, frac, opts) {
    opts = opts || {};
    await g.startLevel(n);
    closeAll();
    const s = g.state;
    s.startBoostOffered = true;
    const sol = S.solve(g.solverModel, null, { budget: 200000 });
    solution = sol.path; step = 0;
    const k = Math.floor(solution.length * frac);
    for (; step < k; step++) {
      const a = s.arrows.find((x) => x.id === g.solverModel.ids[solution[step]]);
      g.onArrowTap(a); settle();
    }
    tidy();
    const banner = document.getElementById('levelBanner');
    if (!opts.banner) banner.classList.remove('show');
    else {
      s.bannerShown = false;
      g.showLevelBanner();
      await wait(100);
      banner.getAnimations().forEach((x) => { x.pause(); x.currentTime = 900; });
    }
    g.renderer.render(s, performance.now());
    await wait(250);
  }
  // tap the next solver move and freeze the game mid-flight after t seconds
  async function flyNext(t) {
    const s = g.state;
    // the next solution move that is free right now
    let a = null;
    for (let i = step; i < solution.length && !a; i++) {
      const c = s.arrows.find((x) => x.id === g.solverModel.ids[solution[i]]);
      if (c && !c.removing && !g.findBlocker(c)) { a = c; step = i + 1; }
    }
    g.paused = false;
    g.onArrowTap(a);
    for (let i = 0; i < Math.round(t / 0.016); i++) g.update(0.016);
    g.paused = true;
    if (g.fx && g.fx.clear) g.fx.clear();
    if (window.UiFx && UiFx.clear) UiFx.clear();
    document.querySelectorAll('.fly-coin').forEach((e) => e.remove());
    s.toast = null;
    g.renderer.render(s, performance.now());
    await wait(200);
  }
  // play solver moves until a holder is full, and freeze it tied up with its bow, sparks around it
  async function closeHolder() {
    const s = g.state;
    g.paused = true;
    for (; step < solution.length; step++) {
      const a = s.arrows.find((x) => x.id === g.solverModel.ids[solution[step]]);
      if (!a || a.removing || g.findBlocker(a)) continue;
      g.onArrowTap(a);
      let k = 0;
      while (k++ < 400) {
        g.update(0.016);
        const b = s.activeBoxes.find((q) => q && q.completeTimer >= 0);
        if (b && s.dock.filter(Boolean).length >= 2) { while (b.popAnim > 0.06) g.update(0.008); s.toast = null; g.fx.clear(); g.renderer.render(s, performance.now()); step++; await wait(200); return; }
        if (!busy()) break;
      }
    }
    throw new Error('no holder closed');
  }
  // solve a level for real and wait for the win popup to finish its animation
  async function winLevel(n) {
    await play(n, 1);
    await wait(2700 + 4600);
    if (g.stopMultiplier) g.stopMultiplier();
    if (global_clear()) {}
  }
  function global_clear() {
    if (window.UiFx && UiFx.clear) UiFx.clear();
    if (g.fx && g.fx.clear) g.fx.clear();
    return true;
  }
`;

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
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'tugspool-store-'));
  const browser = spawn(BROWSER, ['--headless=new', '--remote-debugging-port=' + DBG, '--user-data-dir=' + profile, '--hide-scrollbars', '--force-color-profile=srgb', '--disable-extensions', '--disable-component-extensions-with-background-pages', '--disable-gpu', '--no-first-run', 'about:blank'], { stdio: 'ignore' });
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

    if (!ONLY_FRAMES) {
      console.log('raw gameplay shots');
      await cdp('Emulation.setDeviceMetricsOverride', PHONE); viewW = PHONE.width; viewH = PHONE.height;
      await cdp('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
      // warm-up: the first capture after start-up can come out as garbage tiles
      await navigate(BASE + '/index.html');
      await sleep(1500);
      await cdp('Page.captureScreenshot', { format: 'png' });
      for (const shot of SHOTS.filter((q) => !ONLY || ONLY.some((o) => q.id.startsWith(o)))) {
        await navigate(BASE + '/index.html');
        await evaluate(`localStorage.clear(); localStorage.setItem('arrow_box_puzzle_save_v1', ${JSON.stringify(JSON.stringify(seedSave()))}); true`);
        await navigate(BASE + '/index.html');
        await evaluate(`(async () => {
          const st = document.createElement('style');
          st.textContent = '#dbgBtn, #dbgPanel, .dbg-btn { display: none !important; } .coin-plus { display: none !important; }';
          document.head.appendChild(st);
          await document.fonts.ready;
          ${BOOT}
          ${shot.ads ? '' : "document.body.classList.add('no-rewarded');"}
          ${PAGE_HELPERS}
          ${shot.setup}
          // coins already in flight land late and spark: let them finish, then clear the effect layers
          await wait(1400);
          if (window.UiFx && UiFx.clear) UiFx.clear();
          document.querySelectorAll('.fly-coin').forEach((e) => e.remove());
          if (g.fx && g.fx.clear) g.fx.clear();
          g.displayCoins = null; g.updateCoinsUI();
          return true;
        })()`);
        await sleep(400);
        await capture(path.join(OUT, 'raw', shot.id + '.png'));
      }
      if (!ONLY) {
      // icon art on transparent for the feature graphic
      await cdp('Emulation.setDeviceMetricsOverride', { width: 1024, height: 1024, deviceScaleFactor: 1, mobile: false }); viewW = 1024; viewH = 1024;
      await cdp('Emulation.setDefaultBackgroundColorOverride', { color: { r: 0, g: 0, b: 0, a: 0 } });
      await navigate(BASE + '/store/icon/icon.html?v=g&layer=fg&scale=0.92');
      await sleep(600);
      await capture(path.join(OUT, 'raw', 'icon-art.png'));
      await cdp('Emulation.setDefaultBackgroundColorOverride', {});
      }
    }
    if ((!ONLY_FRAMES || ONLY_FEATURE) && !ONLY) {
      // real boards cut out of the game canvas (transparent, no sky) for the feature graphic
      console.log('feature boards');
      await cdp('Emulation.setDeviceMetricsOverride', { ...PHONE, deviceScaleFactor: 3 }); viewW = PHONE.width; viewH = PHONE.height;
      for (const fb of FEATURE_BOARDS) {
        await navigate(BASE + '/index.html');
        await evaluate(`localStorage.clear(); localStorage.setItem('arrow_box_puzzle_save_v1', ${JSON.stringify(JSON.stringify(seedSave()))}); true`);
        await navigate(BASE + '/index.html');
        const url = await evaluate(`(async () => {
          await document.fonts.ready;
          ${BOOT}
          ${PAGE_HELPERS}
          await play(${fb.level}, ${fb.frac || 0});
          ${fb.fly ? `await flyNext(${fb.fly});` : ''}
          g.renderer.render(g.state, performance.now());
          const r = g.renderer, L = r.layout, dpr = r.dpr, ox = r.ox || 0;
          let x, y, w, h;
          if (${JSON.stringify(fb.part || 'board')} === 'boxes') {
            const rs = L.boxRects; x = Math.min(...rs.map((b) => b.x)) - 8; y = Math.min(...rs.map((b) => b.y)) - 4;
            w = Math.max(...rs.map((b) => b.x + b.w)) + 8 - x; h = Math.max(...rs.map((b) => b.y + b.h)) + 10 - y;
          } else { const b = L.board; x = b.x - 4; y = b.y - 4; w = b.w + 8; h = b.h + 16; }
          const c = document.createElement('canvas'); c.width = Math.round(w * dpr); c.height = Math.round(h * dpr);
          c.getContext('2d').drawImage(r.canvas, (x + ox) * dpr, y * dpr, w * dpr, h * dpr, 0, 0, c.width, c.height);
          return c.toDataURL('image/png');
        })()`);
        const file = path.join(OUT, 'raw', 'feature-' + fb.id + '.png');
        fs.writeFileSync(file, Buffer.from(url.split(',')[1], 'base64'));
        console.log('  ' + path.relative(ROOT, file));
      }
    }
    if (ONLY_RAW) return;

    if (!ONLY_FEATURE) console.log('framed screenshots');
    await cdp('Emulation.setDeviceMetricsOverride', { width: 1080, height: 1920, deviceScaleFactor: 1, mobile: false }); viewW = 1080; viewH = 1920;
    for (const shot of ONLY_FEATURE ? [] : SHOTS.filter((q) => !ONLY || ONLY.some((o) => q.id.startsWith(o)))) {
      const q = new URLSearchParams({ shot: shot.id, title: shot.title, sub: shot.sub });
      await navigate(BASE + '/store/play/frame.html?' + q);
      await evaluate('document.fonts.ready.then(() => new Promise((r) => setTimeout(r, 500))).then(() => true)');
      await capture(path.join(OUT, 'screenshots', shot.id + '.png'));
    }
    if (ONLY) return;
    console.log('feature graphic');
    await cdp('Emulation.setDeviceMetricsOverride', { width: 1024, height: 500, deviceScaleFactor: 1, mobile: false }); viewW = 1024; viewH = 500;
    await navigate(BASE + '/store/play/feature.html');
    await evaluate('window.featureReady.then(() => document.fonts.ready).then(() => new Promise((r) => setTimeout(r, 500))).then(() => true)');
    await capture(path.join(OUT, 'feature-graphic.png'));
  } finally {
    try { ws && ws.close(); } catch (_) {}
    browser.kill();
    server.close();
  }
}

main().then(() => process.exit(0), (e) => { console.error(e); process.exit(1); });
