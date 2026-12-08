#!/usr/bin/env node
/*
 * Win-screen performance probe (real game in headless Chrome, phone emulation, slowed CPU).
 *
 *   node tools/perfWin.mjs                     current build as a portal / dev page
 *   node tools/perfWin.mjs --low               as the store app on a weak phone (?quality=low)
 *   node tools/perfWin.mjs --app               as the store app on a good phone (?quality=high)
 *   node tools/perfWin.mjs --cpu 6             CPU slowdown factor (default 4 = a cheap phone)
 *   node tools/perfWin.mjs --shots             screenshot of the win screen to tools/e2e-out/
 *
 * Wins level 1 through the real game logic, then measures the first 6 s of the win screen:
 * frames, long frames, layouts / style recalcs and main-thread time (CDP Performance metrics).
 * Numbers are for comparing before / after on the same PC, not absolute phone numbers.
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import os from 'node:os';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CHROME = process.env.CHROME || [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  path.join(process.env.LOCALAPPDATA || '', 'Google/Chrome/Application/chrome.exe'),
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome', '/usr/bin/chromium'
].find((p) => fs.existsSync(p));
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const LOW = process.argv.includes('--low');
const APP = process.argv.includes('--app');
const QS = LOW ? '?quality=low' : APP ? '?quality=high' : '';
const MODE = LOW ? 'low' : APP ? 'app' : 'normal';
const CPU = Number(arg('--cpu', 4));
const SHOTS = process.argv.includes('--shots');
const PORT = 8700 + Math.floor(Math.random() * 100);
const DBG = 9300 + Math.floor(Math.random() * 100);
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.wav': 'audio/wav', '.m4a': 'audio/mp4', '.ttf': 'font/ttf' };

const server = http.createServer((req, res) => {
  const p = path.join(ROOT, decodeURIComponent(req.url.split('?')[0]));
  if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(p)] || 'application/octet-stream' });
  fs.createReadStream(p).pipe(res);
}).listen(PORT);

const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'tug-perf-'));
const chrome = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${DBG}`, `--user-data-dir=${profile}`, '--hide-scrollbars', '--autoplay-policy=no-user-gesture-required', 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const T0 = Date.now();
let lastStep = 'start';
const step = (msg) => { lastStep = msg; if (process.env.PERF_VERBOSE) console.log(`  [${((Date.now() - T0) / 1000).toFixed(1)}s] ${msg}`); };
// never hang: give up after 90 s
// on a time-out, say whether the page still answers (frames stalled) or is frozen (main thread stuck)
let probe = null;
setTimeout(async () => {
  let alive = 'no answer in 3 s (page frozen?)';
  if (probe) alive = await Promise.race([probe().then((v) => 'page answers, ' + v), new Promise((r) => setTimeout(() => r(alive), 3000))]);
  console.error('perfWin: timed out after: ' + lastStep + ' | ' + alive);
  try { chrome.kill(); } catch (_) {} process.exit(2);
}, 90000).unref();

async function main() {
  let tabs = null;
  for (let i = 0; i < 40 && !tabs; i++) { await sleep(250); try { tabs = await (await fetch(`http://127.0.0.1:${DBG}/json`)).json(); } catch (_) {} }
  const ws = new WebSocket(tabs.find((t) => t.type === 'page').webSocketDebuggerUrl);
  await new Promise((r) => (ws.onopen = r));
  let id = 0; const pend = {}; const errors = [];
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.id && pend[m.id]) { pend[m.id](m); delete pend[m.id]; }
    else if (m.method === 'Page.javascriptDialogOpening') { step('dialog: ' + m.params.message); send('Page.handleJavaScriptDialog', { accept: true }); }
    else if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
  };
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; pend[i] = r; ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async (expr) => (await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true })).result.result?.value;

  probe = () => ev('"visibility " + document.visibilityState + ", game status " + (window.arrowBoxGame && arrowBoxGame.state && arrowBoxGame.state.status)');
  await send('Runtime.enable');
  await send('Page.enable');
  await send('Performance.enable');
  // headless tabs on Windows sometimes turn "hidden" (no frames at all): keep this one focused, in front
  await send('Emulation.setFocusEmulationEnabled', { enabled: true });
  await send('Page.bringToFront');
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 3, mobile: true });
  await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 }); // (pointer: coarse)
  await send('Page.navigate', { url: `http://127.0.0.1:${PORT}/index.html${QS}` });
  step('navigated');
  await sleep(2500);
  for (let i = 0; i < 60 && !(await ev('!!document.querySelector(".hs-pv.is-terms") || typeof arrowBoxGame === "object"')); i++) await sleep(100);
  if (await ev('!!document.querySelector(".hs-pv.is-terms")')) {
    await ev('document.querySelector(".hs-pv.is-terms .hs-pv-btn").click(), 1');
    await sleep(1500);
  }
  for (let i = 0; i < 100 && (await ev('!!document.getElementById("boot")')); i++) await sleep(100);
  step('booted');
  await sleep(1000);
  const tier = await ev('window.Quality ? Quality.tier : "(no Quality module)"');

  // win level 1 by replaying the solver's solution through the real game, then let the reveal run
  const status = await ev(`(async()=>{const g=arrowBoxGame,S=ArrowSolver;g.save.seen=Object.assign(g.save.seen||{},{hint:1,cut:1,spool:1,reveal:1,magnet:1,shuffle:1,hearts:1});
    await g.startLevel(1);document.querySelectorAll('.overlay').forEach(o=>o.classList.remove('open'));
    const s=g.state;const sol=S.solve(g.solverModel,null,{budget:200000});
    const busy=()=>s.flyingRopes.length||s.activeBoxes.some(b=>b&&(b.completeTimer>=0||b.leaving))||s.arrows.some(a=>a.bonk);
    for(const i of sol.path){const a=s.arrows.find(x=>x.id===g.solverModel.ids[i]);g.onArrowTap(a);let k=0;while(busy()&&k++<400)g.update(0.05);}
    return s.status;})()`);
  step('level replayed: ' + status);
  for (let i = 0; i < 100 && !(await ev('document.getElementById("overlayWin").classList.contains("open")')); i++) await sleep(100);
  const opened = await ev('document.getElementById("overlayWin").classList.contains("open")');
  if (!opened) throw new Error('win screen did not open');

  step('win screen open');
  await send('Page.bringToFront');
  // PERF_EXPERIMENT: JS run on the page before measuring (to switch parts off and compare)
  if (process.env.PERF_EXPERIMENT) step('experiment: ' + (await ev(process.env.PERF_EXPERIMENT)));
  await send('Emulation.setCPUThrottlingRate', { rate: CPU });
  const metric = async () => Object.fromEntries((await send('Performance.getMetrics')).result.metrics.map((m) => [m.name, m.value]));
  const m0 = await metric();
  const frames = await ev(`new Promise((res)=>{const t=[];const t0=performance.now();
    const f=(now)=>{t.push(now);if(now-t0<6000)requestAnimationFrame(f);else res(t);};requestAnimationFrame(f);})`);
  step('measured');
  const m1 = await metric();
  await send('Emulation.setCPUThrottlingRate', { rate: 1 });
  if (SHOTS) {
    fs.mkdirSync(path.join(ROOT, 'tools', 'e2e-out'), { recursive: true });
    const r = await send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(ROOT, 'tools', 'e2e-out', `perf-win-${MODE}.png`), Buffer.from(r.result.data, 'base64'));
  }

  const gaps = frames.slice(1).map((t, i) => t - frames[i]).sort((a, b) => a - b);
  const d = (k) => m1[k] - m0[k];
  const p = (q) => gaps[Math.min(gaps.length - 1, Math.floor(gaps.length * q))].toFixed(1);
  console.log(`win screen, 6 s, CPU x${CPU}, quality: ${tier}${MODE === 'normal' ? ' (portal / dev)' : ' (store app)'}`);
  console.log(`  frames ${frames.length} (${(frames.length / 6).toFixed(1)} fps)  median ${p(0.5)} ms  p95 ${p(0.95)} ms  worst ${gaps[gaps.length - 1].toFixed(1)} ms  >33 ms: ${gaps.filter((g) => g > 33.4).length}`);
  console.log(`  layouts ${d('LayoutCount')}  style recalcs ${d('RecalcStyleCount')}  layout ${(d('LayoutDuration') * 1000).toFixed(0)} ms  style ${(d('RecalcStyleDuration') * 1000).toFixed(0)} ms  script ${(d('ScriptDuration') * 1000).toFixed(0)} ms  main-thread tasks ${(d('TaskDuration') * 1000).toFixed(0)} ms`);
  console.log(`  JS errors: ${errors.length ? errors.join(' | ') : 'none'}`);
}

main().catch((e) => { console.error(e); process.exitCode = 1; }).finally(() => { try { chrome.kill(); } catch (_) {} server.closeAllConnections?.(); server.close(); setTimeout(() => process.exit(process.exitCode || 0), 500).unref(); });
