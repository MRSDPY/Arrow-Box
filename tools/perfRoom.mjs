#!/usr/bin/env node
/*
 * Sewing Room performance probe (real game in headless Chrome, phone emulation, slowed CPU, muted).
 *
 *   node tools/perfRoom.mjs            CPU x4 (a cheap phone)
 *   node tools/perfRoom.mjs --cpu 6    slower
 *   node tools/perfRoom.mjs --low      as the store app on the low quality tier
 *
 * Numbers are for comparing on the same PC, not absolute phone numbers.
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import os from 'node:os';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// any Chromium browser with DevTools protocol works (Chrome or Edge)
const CHROME = process.env.CHROME || [
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  path.join(process.env.LOCALAPPDATA || '', 'Google/Chrome/Application/chrome.exe'),
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/google-chrome', '/usr/bin/chromium'
].find((p) => fs.existsSync(p));
const CPU = Number(process.argv[process.argv.indexOf('--cpu') + 1]) || 4;
const LOW = process.argv.includes('--low');
const PORT = 8500 + Math.floor(Math.random() * 100);
const DBG = 9600 + Math.floor(Math.random() * 100);
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.wav': 'audio/wav', '.m4a': 'audio/mp4', '.ttf': 'font/ttf' };

const server = http.createServer((req, res) => {
  const p = path.join(ROOT, decodeURIComponent(req.url.split('?')[0]));
  if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(p)] || 'application/octet-stream' });
  fs.createReadStream(p).pipe(res);
}).listen(PORT);

const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'tug-room-'));
const chrome = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${DBG}`, `--user-data-dir=${profile}`, '--hide-scrollbars', '--mute-audio', '--disable-features=CalculateNativeWinOcclusion', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding', '--autoplay-policy=no-user-gesture-required', 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let failures = 0;
const ok = (cond, msg) => { console.log((cond ? '  PASS ' : '  FAIL ') + msg); if (!cond) failures++; };

async function main() {
  let tabs = null;
  for (let i = 0; i < 40 && !tabs; i++) { await sleep(250); try { tabs = await (await fetch(`http://127.0.0.1:${DBG}/json`)).json(); } catch (_) {} }
  const ws = new WebSocket(tabs.find((t) => t.type === 'page').webSocketDebuggerUrl);
  await new Promise((r) => (ws.onopen = r));
  let id = 0; const pend = {}; const errors = [];
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.id && pend[m.id]) { pend[m.id](m); delete pend[m.id]; }
    else if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
  };
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; pend[i] = r; ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async (expr) => (await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true })).result.result?.value;
  const size = (w, h, mobile) => send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 3, mobile: !!mobile });

  await send('Runtime.enable');
  await size(390, 844, true);
  await send('Page.navigate', { url: `http://127.0.0.1:${PORT}/index.html${LOW ? '?quality=low' : ''}` });
  await sleep(2500);
  // first launch: after the studio splash, HSCore.Privacy shows the Terms of Use popup and the game
  // starts after Accept (wait for either, the splash takes ~2.5 s)
  for (let i = 0; i < 60 && !(await ev('!!document.querySelector(".hs-pv.is-terms") || typeof arrowBoxGame === "object"')); i++) await sleep(100);
  if (await ev('!!document.querySelector(".hs-pv.is-terms")')) {
    await ev('document.querySelector(".hs-pv.is-terms .hs-pv-btn").click(), 1');
    await sleep(1500);
  }
  // the loading screen (#boot) is gone once levels + sounds are in; on a fresh save the game then
  // opens level 1 by itself, so wait for that before driving the game
  for (let i = 0; i < 100 && (await ev('!!document.getElementById("boot")')); i++) await sleep(100);

  await send('Performance.enable');
  await send('Emulation.setFocusEmulationEnabled', { enabled: true });
  await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  const metric = async () => Object.fromEntries((await send('Performance.getMetrics')).result.metrics.map((m) => [m.name, m.value]));
  // runs `action` on the page, then watches `ms` of frames
  const measure = async (name, ms, action) => {
    await send('Page.bringToFront'); // a headless tab that loses focus drops to 1 frame a second
    const m0 = await metric();
    const { t, hid } = await ev(`new Promise((res)=>{const t=[];let hid=document.hidden?1:0;document.addEventListener('visibilitychange',()=>{hid=1},{once:true});const t0=performance.now();${action || ''};const f=(n)=>{t.push(n);if(n-t0<${ms})requestAnimationFrame(f);else res({t,hid})};requestAnimationFrame(f)})`);
    const m1 = await metric();
    const d = (k) => m1[k] - m0[k];
    const gaps = t.slice(1).map((x, i) => x - t[i]).sort((a, b) => a - b);
    const r = { busy: d('TaskDuration') * 100000 / ms, layouts: d('LayoutCount'), styles: d('RecalcStyleCount'), script: d('ScriptDuration') * 1000, worst: gaps[gaps.length - 1], p95: gaps[Math.floor(gaps.length * 0.95)] };
    r.hidden = !!hid; // the browser hid the window: frames stop for a second, so the timing says nothing about the game
    console.log(`  ${name.padEnd(26)} main thread ${r.busy.toFixed(1).padStart(5)}%  layouts ${String(r.layouts).padStart(4)}  styles ${String(r.styles).padStart(4)}  p95 ${r.p95.toFixed(1)} ms  worst ${r.worst.toFixed(1)} ms${r.hidden ? '  (window was hidden, not valid)' : ''}`);
    return r;
  };
  const closeAll = "document.querySelectorAll('.overlay').forEach(o=>o.classList.remove('open'))";
  await ev(`(()=>{const g=arrowBoxGame;g.save.level=120;g.save.coins=99999;g.daily.shownThisSession=true;for(const f of HomeGuide.FEATURES)g.save.seen['hgd_'+f.key]=true;
    g.save.room={own:{},use:{},done:{}};for(const r of RoomArt.ROOMS)for(const i of r.items)g.save.room.own[i.id]=[0];delete g.save.room.own.dress;if(g.iap)g.iap.onHome=()=>{};${closeAll};g.showScreen('home');return 1})()`);
  await sleep(1500);
  console.log(`Sewing Room, 390x844 @3x, CPU x${CPU}, quality ${await ev('Quality.tier')}`);
  await send('Emulation.setCPUThrottlingRate', { rate: CPU });
  const home = await measure('home idle (compare)', 3000);
  const openMs = await ev(`new Promise(r=>{const t=performance.now();arrowBoxGame.room.show();document.getElementById('roomBox').getBoundingClientRect();r(performance.now()-t)})`);
  await sleep(1200);
  await ev(closeAll + ',1');
  const idle = await measure('room idle, 7 of 8 items', 3000);
  // the same without the probe's own requestAnimationFrame: what the phone really does while the player looks
  const q0 = await metric(); await sleep(2000); const q1 = await metric();
  const rest = { busy: (q1.TaskDuration - q0.TaskDuration) * 50, styles: q1.RecalcStyleCount - q0.RecalcStyleCount, layouts: q1.LayoutCount - q0.LayoutCount };
  console.log(`  room at rest               main thread ${rest.busy.toFixed(1).padStart(5)}%  layouts ${rest.layouts}  styles ${rest.styles}`);
  const anims = await ev(`document.getAnimations().filter(a=>a.playState==='running'&&a.effect.target&&a.effect.target.closest('#screenRoom')).length`);
  // buy five different items: the first one runs cold code, the rest show what buying normally feels like
  const ids = ['dress', 'pouf', 'mirror', 'threads', 'chandelier'];
  await ev(`(()=>{const o=arrowBoxGame.save.room;o.done.boutique=1;for(const k of ${JSON.stringify(ids)})delete o.own[k];arrowBoxGame.room.sync();arrowBoxGame.room.renderPanel();return 1})()`);
  const buys = [], previews = [];
  for (const k of ids) {
    await sleep(500);
    previews.push(await measure('preview ' + k, 900, `arrowBoxGame.room.select('${k}')`));
    buys.push(await measure('buy ' + k, 1500, "document.querySelector('.rm-buy').click()"));
  }
  const mid = (a, k) => a.filter((r) => !r.hidden).map((r) => r[k]).sort((x, y) => x - y)[Math.floor(a.filter((r) => !r.hidden).length / 2)];
  const first = buys[0].worst, worst = mid(buys.slice(1), 'worst'), p95 = mid(buys, 'p95');
  console.log(`  buying: first ${first.toFixed(0)} ms, then median worst frame ${worst.toFixed(0)} ms, median p95 ${p95.toFixed(0)} ms; previews median worst ${mid(previews, 'worst').toFixed(0)} ms`);
  await send('Emulation.setCPUThrottlingRate', { rate: 1 });
  // open / close many times: nothing may pile up
  const nodes = async () => { await send('HeapProfiler.collectGarbage'); await sleep(200); await send('HeapProfiler.collectGarbage'); const m = await metric(); return { nodes: m.Nodes, listeners: m.JSEventListeners, heap: m.JSHeapUsedSize / 1048576 }; };
  const cycle = (k) => ev(`(async()=>{for(let i=0;i<${k};i++){arrowBoxGame.room.show();arrowBoxGame.room.turn(-1);await new Promise(r=>setTimeout(r,30));arrowBoxGame.showScreen('home');await new Promise(r=>setTimeout(r,30));}${closeAll};return 1})()`);
  await cycle(5); await sleep(1500);
  const n0 = await nodes(); await cycle(25); await sleep(1500); const n1 = await nodes();
  console.log(`  opening builds the room in ${openMs.toFixed(0)} ms; 25 more visits: nodes ${n0.nodes} -> ${n1.nodes}, listeners ${n0.listeners} -> ${n1.listeners}, heap ${n0.heap.toFixed(1)} -> ${n1.heap.toFixed(1)} MB`);
  ok(rest.busy < 5 && rest.styles < 10 && anims === 0, 'room at rest does nothing: ' + rest.busy.toFixed(1) + '% main thread, ' + rest.styles + ' style updates, ' + anims + ' animations');
  ok(idle.busy <= home.busy + 1, 'idle room costs no more than the home screen');
  ok(openMs < 40 * CPU, 'room opens quickly, under the wipe');
  // the tap itself may take one long frame (before the drop-in starts); the animation has to run at full speed
  ok(worst < 30 * CPU && p95 < 34, 'buying stays smooth');
  ok(n1.nodes - n0.nodes < 150 && n1.listeners - n0.listeners < 20, 'nothing piles up over repeated visits');
  ok(errors.length === 0, 'no JS errors ' + errors.slice(0, 2).join(' | '));
  ws.close();
}

main()
  .catch((e) => { console.error(e); failures++; })
  .finally(() => {
    // Windows: killing the parent leaves Edge/Chrome child processes alive (and the game's music
    // playing in them), so take down the whole process tree
    // Windows: Edge's launcher hands off to new processes, so killing our child misses them (and
    // the game's music keeps playing in them). Kill every browser process using this run's profile.
    if (process.platform === 'win32') {
      const dir = path.basename(profile).replace(/'/g, '');
      spawnSync('powershell', ['-NoProfile', '-Command',
        `Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -like '*${dir}*' -and $_.ProcessId -ne $PID } | ForEach-Object { try { Stop-Process -Id $_.ProcessId -Force -ErrorAction Stop } catch {} }`],
      { stdio: 'ignore' });
    } else chrome.kill();
    server.close();
    try { fs.rmSync(profile, { recursive: true, force: true }); } catch (_) {}
    console.log(failures ? `\n${failures} check(s) FAILED` : '\nAll checks passed');
    process.exit(failures ? 1 : 0);
  });
