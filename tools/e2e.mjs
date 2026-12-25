#!/usr/bin/env node
/*
 * End-to-end regression test for Arrow Box Puzzle (real game code in headless Chrome).
 *
 *   node tools/e2e.mjs                 run all checks
 *   node tools/e2e.mjs --part=levels   only the replay of every level; --part=rest = everything else
 *                                      (start both at the same time: same checks, less waiting)
 *   node tools/e2e.mjs --shots         also save screenshots to tools/e2e-out/
 *   CHROME=/path/to/chrome node tools/e2e.mjs
 *
 * Starts its own static server, so nothing else needs to be running. Checks:
 *   1. page loads with no JS errors, audio files decode
 *   2. all levels are won by replaying solver solutions through the real game logic
 *      (portrait 390x844 and landscape 800x450 layouts)
 *   3. a forced loss shows the fail popup, and Continue resumes play
 *   4. no page overflow at several screen sizes
 * Exit code 0 = all good. Needs Node 22+ (global WebSocket) and Chrome or Edge.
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
const SHOTS = process.argv.includes('--shots');
const OUT = path.join(ROOT, 'tools', 'e2e-out');
const PORT = 8800 + Math.floor(Math.random() * 100);
const DBG = 9400 + Math.floor(Math.random() * 100);
const TYPES = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.wav': 'audio/wav', '.m4a': 'audio/mp4', '.ttf': 'font/ttf' };

const PART = (process.argv.find((a) => a.startsWith('--part=')) || '').slice(7); // '' = all

const server = http.createServer((req, res) => {
  const p = path.join(ROOT, decodeURIComponent(req.url.split('?')[0]));
  if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(p)] || 'application/octet-stream' });
  fs.createReadStream(p).pipe(res);
}).listen(PORT);

const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'abp-e2e-'));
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
  const size = (w, h, mobile) => send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: !!mobile });
  const shot = async (name) => {
    if (!SHOTS) return;
    fs.mkdirSync(OUT, { recursive: true });
    const r = await send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(OUT, name + '.png'), Buffer.from(r.result.data, 'base64'));
  };

  await send('Runtime.enable');
  // Windows may treat the test window as covered: the page turns "hidden", gets no frames and misses resizes
  await send('Emulation.setFocusEmulationEnabled', { enabled: true });
  await size(390, 844, true);
  await send('Page.navigate', { url: `http://127.0.0.1:${PORT}/index.html` });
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

  console.log('1. load');
  ok(await ev('typeof arrowBoxGame === "object"'), 'game boots');
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: 5, y: 400, button: 'left', clickCount: 1 });
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 5, y: 400, button: 'left', clickCount: 1 });
  await sleep(1500);
  const audio = JSON.parse(await ev('JSON.stringify({b:Object.keys(arrowBoxGame.sound.buffers||{}).length,ctx:arrowBoxGame.sound.ctx&&arrowBoxGame.sound.ctx.state})'));
  ok(audio.b >= 23, 'audio decoded (' + audio.b + ' buffers, context ' + audio.ctx + ')');
  await shot('01_home');

  // replays every level's solver solution through the real game; returns failures
  const replayAll = `(async()=>{const g=arrowBoxGame,S=ArrowSolver;g.save.seen={hint:1,cut:1,spool:1,reveal:1,magnet:1,shuffle:1};const bad=[];
    const N=ArrowLevels.count();for(let n=1;n<=N;n++){await g.startLevel(n);document.querySelectorAll('.overlay').forEach(o=>o.classList.remove('open'));
      const s=g.state;const sol=S.solve(g.solverModel,null,{budget:200000});if(!sol.solved){bad.push(n+':nosolution');continue;}
      const busy=()=>s.flyingRopes.length||s.activeBoxes.some(b=>b&&(b.completeTimer>=0||b.leaving))||s.arrows.some(a=>a.bonk);
      let err=null;for(const i of sol.path){const a=s.arrows.find(x=>x.id===g.solverModel.ids[i]);if(a.removing||g.findBlocker(a)){err='blocked';break;}
        g.onArrowTap(a);let k=0;while(busy()&&k++<400)g.update(0.05);}
      if(err||s.status!=='won')bad.push(n+':'+(err||s.status));}
    return JSON.stringify({bad,n:N});})()`;

  let bad, n;
  if (PART !== 'rest') {
  console.log('2. all levels winnable (portrait)');
  ({ bad, n } = JSON.parse(await ev(replayAll)));
  ok(bad.length === 0 && n >= 30, 'portrait replay ' + (bad.length ? 'failed: ' + bad.join(' ') : 'won ' + n + '/' + n));
  await size(800, 450);
  await sleep(500);
  console.log('   all levels winnable (landscape)');
  ({ bad, n } = JSON.parse(await ev(replayAll)));
  ok(bad.length === 0 && n >= 30, 'landscape replay ' + (bad.length ? 'failed: ' + bad.join(' ') : 'won ' + n + '/' + n));
  }
  if (PART === 'levels') { ok(errors.length === 0, 'no JS errors' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : '')); ws.close(); return; }
  // the replay opens every level once, so all intro popups are seen: same start for --part=rest, without solving
  if (PART === 'rest') await ev(`(async()=>{const g=arrowBoxGame;g.save.seen={hint:1,cut:1,spool:1,reveal:1,magnet:1,shuffle:1};
    for(let n=1;n<=ArrowLevels.count();n++){await g.startLevel(n);document.querySelectorAll('.overlay').forEach(o=>o.classList.remove('open'));}return 1})()`);
  await size(800, 450);
  await sleep(500);
  ok(await ev('arrowBoxGame.renderer.layout.landscape === true'), 'landscape layout active at 800x450');

  console.log('   new-mechanic intro');
  const intro = JSON.parse(await ev(`(async()=>{const g=arrowBoxGame;
    let first=0;for(let n=1;n<=ArrowLevels.count()&&!first;n++)if(ArrowLevels.getLevel(n).arrows.some(a=>a.hidden))first=n;
    delete g.save.seen.m_hidden;await g.startLevel(first);const open=document.getElementById('modalMechanic').classList.contains('open');
    document.getElementById('btnMechanicOk').click();const closed=!document.getElementById('modalMechanic').classList.contains('open');
    await g.startLevel(first);const again=document.getElementById('modalMechanic').classList.contains('open');
    return JSON.stringify({first,open,closed,again});})()`));
  ok(intro.open && intro.closed && !intro.again, 'mystery-rope intro shows once on level ' + intro.first + ' and closes');
  await size(390, 844, true);

  console.log('   buttons + daily gift');
  const btn = JSON.parse(await ev(`(async()=>{const g=arrowBoxGame;let first=0;
    for(let n=1;n<=ArrowLevels.count()&&!first;n++)if((ArrowLevels.getLevel(n).buttons||[]).length)first=n;
    delete g.save.seen.m_buttons;await g.startLevel(first);const intro=document.getElementById('mechTitle').textContent;
    document.querySelectorAll('.overlay').forEach(o=>o.classList.remove('open'));
    const lockedHome=(g.save.level=1,g.showScreen('home'),document.getElementById('btnDaily').classList.contains('locked')&&getComputedStyle(document.getElementById('btnDaily')).display!=='none');
    g.save.level=Math.max(31,first);g.save.daily={day:0,last:null};g.daily.shownThisSession=true;g.showScreen('home');
    const c0=g.save.coins;g.daily.open();g.daily.claim();
    return JSON.stringify({first,intro,lockedHome,gain:g.save.coins-c0,again:g.daily.available()});})()`));
  ok(btn.first === 31 && btn.intro === 'Stuck Buttons', 'buttons start on level ' + btn.first + ' with their intro');
  ok(btn.lockedHome === true && btn.gain === 30 && !btn.again, 'daily gift shown locked before its level, claims +30 once per day');
  await ev(`(document.querySelectorAll('.overlay').forEach(o=>o.classList.remove('open')),1)`);
  const mag = JSON.parse(await ev(`(async()=>{const g=arrowBoxGame;await g.startLevel(41);document.querySelectorAll('.overlay').forEach(o=>o.classList.remove('open'));
    const s=g.state;const lockedAtStart=s.activeBoxes.filter(b=>b&&b.lock>0).length;g.save.boosters.magnet=1;
    g.onBoosterButton('magnet');const pulled=s.flyingRopes.length;const box=s.activeBoxes.find(b=>b&&!b.lock);
    let k=0;while((s.flyingRopes.length||s.activeBoxes.some(b=>b&&(b.completeTimer>=0||b.leaving)))&&k++<400)g.update(0.05);
    return JSON.stringify({lockedAtStart,pulled,left:g.save.boosters.magnet,lockAfter:s.activeBoxes.map(b=>b&&b.lock)});})()`));
  ok(mag.lockedAtStart === 1 && mag.pulled === 3 && mag.left === 0, 'locked holder on L41; magnet pulls 3 ropes (locks now ' + JSON.stringify(mag.lockAfter) + ')');

  const pr = JSON.parse(await ev(`(async()=>{const g=arrowBoxGame;await g.startLevel(51);document.querySelectorAll('.overlay').forEach(o=>o.classList.remove('open'));
    const s=g.state;const S=ArrowSolver;const sol=S.solve(g.solverModel,null,{budget:200000});
    const busy=()=>s.flyingRopes.length||s.activeBoxes.some(b=>b&&(b.completeTimer>=0||b.leaving))||s.arrows.some(x=>x.bonk);
    let a=null,launched=0;for(const i of sol.path){const x=s.arrows.find(y=>y.id===g.solverModel.ids[i]);
      if(x.partner!=null){const before=s.arrows.filter(y=>y.removing).length;g.onArrowTap(x);launched=s.arrows.filter(y=>y.removing).length-before;a=x;break;}
      g.onArrowTap(x);let k=0;while(busy()&&k++<400)g.update(0.05);}
    g.save.level=Math.max(g.save.level,51);g.save.coins=1000;g.save.skins={owned:['classic'],equip:'classic'};g.showScreen('home');
    const shown=getComputedStyle(document.getElementById('btnSkins')).display!=='none';g.skins.open();
    g.skins.choose('thread:silk',document.querySelector('[data-skin="thread:silk"]'));const r={pair:!!a,launched,shown,coins:g.save.coins,skin:ArrowRenderer.getSkin()};
    g.skins.choose('thread:classic',document.querySelector('[data-skin="thread:classic"]'));g.skins.close();return JSON.stringify(r);})()`));
  ok(pr.pair && pr.launched === 2, 'stitched pair on L51 leaves together (' + pr.launched + ' ropes)');
  ok(pr.shown && pr.coins === 700 && pr.skin === 'silk', 'thread skin shop: buy Silk for 300 and equip');
  const sh = JSON.parse(await ev(`(async()=>{const g=arrowBoxGame;await g.startLevel(72);document.querySelectorAll('.overlay').forEach(o=>o.classList.remove('open'));
    const s=g.state;const before=s.arrows.map(a=>a.color).join();g.save.boosters.shuffle=1;g.onBoosterButton('shuffle');
    const after=s.arrows.map(a=>a.color).join();const snap=g.solverSnapshot();const res=ArrowSolver.solve(snap.model,snap.st,{budget:200000});
    const cham=s.arrows.filter(a=>a.cham).length;return JSON.stringify({changed:before!==after,left:g.save.boosters.shuffle,solvable:res.solved,cham});})()`));
  ok(sh.changed && sh.left === 0 && sh.solvable && sh.cham === 1, 'shuffle re-deals L72 into a winnable layout (chameleons: ' + sh.cham + ')');
  const al = JSON.parse(await ev(`(async()=>{const g=arrowBoxGame;await g.startLevel(81);document.querySelectorAll('.overlay').forEach(o=>o.classList.remove('open'));
    const caps=g.state.activeBoxes.map(b=>b&&b.cap).concat(g.state.boxCaps);
    g.save.level=21;g.save.album={pages:{},gold:0};g.showScreen('home');document.querySelectorAll('.overlay').forEach(o=>o.classList.remove('open'));
    const shown=getComputedStyle(document.getElementById('btnAlbum')).display!=='none';g.album.open();g.album.page=0;g.album.render();
    const c0=g.save.coins;g.album.claim();const gain=g.save.coins-c0;g.album.claim();const again=g.save.coins-c0;g.album.close();
    return JSON.stringify({sizes:[...new Set(caps)].sort().join(''),shown,gain,again});})()`));
  ok(al.sizes === '234', 'holder sizes 2/3/4 on L81 (' + al.sizes + ')');
  ok(al.shown && al.gain === 100 && al.again === 100, 'album: finished world page pays +100 once');

  console.log('   home guide + coin offers');
  const hg = JSON.parse(await ev(`(async()=>{const g=arrowBoxGame,G=g.guide,$=(i)=>document.getElementById(i),wait=(ms)=>new Promise(r=>setTimeout(r,ms));
    const keep=JSON.stringify(g.save);const r={};const closeAll=()=>document.querySelectorAll('.overlay').forEach(o=>o.classList.remove('open'));
    const T=Tuning.DEFAULTS.unlocks;r.levels=[T.daily,T.skins,T.holders].join();
    const fresh=(lv)=>{Object.keys(g.save.seen).filter(k=>/^(hg|unl_|skins|holderSkins)/.test(k)).forEach(k=>delete g.save.seen[k]);g.save.seen.hg_v1=g.save.seen.unl_v1=true;g.save.level=lv;g.save.ads=null;g.save.daily={day:0,last:null};g.save.skins=null;};
    const pops=[];for(const k of Object.keys(g.levelHasIntro?{hint:1,cut:1,spool:1,reveal:1,magnet:1,shuffle:1}:{}))g.save.seen[k]=1;for(const m of GameMechanics.list())g.save.seen['m_'+m.key]=1;
    for(const lv of [2,4,6,7,9,11,16,25]){fresh(lv);for(const f of HomeGuide.FEATURES)if(f.key!=={7:'spin',6:'daily',9:'room',11:'album',16:'skins',25:'holders'}[lv])g.save.seen['hgd_'+f.key]=true;
      let resumed=0;const took=G.beforeNextLevel(()=>resumed++);const text=$('featureRibbon').textContent.trim();if(took){$('btnFeatureLater').click();}
      pops.push(lv+':'+(took?text:'-')+(took&&resumed===1&&!G.beforeNextLevel(()=>{})?'':took?' BAD':''));}
    r.pops=pops.join('|');
    fresh(16);for(const k of ['spin','daily','room','album'])g.save.seen['hgd_'+k]=true;g.save.daily.last='2000-01-01';g.daily.shownThisSession=true;closeAll();g.showScreen('home');await wait(900);
    r.hand=G.coach.current;$('btnSkins').click();r.gift=g.save.skins.owned.includes('silk')&&!!document.querySelector('.skin-card.gift');r.done=!!g.save.seen.hgd_skins;
    g.save.coins=200;const h0=g.save.boosters.hint|0;document.querySelector('[data-skin="pack:hint"]').click();r.pack=[200-g.save.coins,(g.save.boosters.hint|0)-h0].join();
    g.save.coins=10;document.querySelector('[data-skin="pack:hint"]').click();r.poor=g.save.coins;closeAll();
    g.save.coins=60;await g.startLevel(5);closeAll();const d0=g.state.dock.length;g.state.startBoostOffered=false;g.adRewards.offerStartBoost();const bs=[...document.querySelectorAll('#offerCoins button')];
    r.offers=bs.map(b=>b.dataset.item).join();bs[0].click();r.pin=[60-g.save.coins,g.state.dock.length-d0,g.paused].join();
    g.save=Object.assign(g.save,JSON.parse(keep));g.showScreen('home');closeAll();G.leave();return JSON.stringify(r);})()`));
  console.log('   sewing room');
  const rm = JSON.parse(await ev(`(async()=>{const g=arrowBoxGame,R=g.room,q=(s)=>document.querySelector(s),r={};const keep=JSON.stringify(g.save);
    const tap=(id)=>q('#roomPanel [data-item="'+id+'"]').click(),buy=()=>q('.rm-buy').click();
    g.save.level=8;delete g.save.seen.unl_room;g.save.room=null;g.showScreen('home');r.locked=q('#btnRoom').classList.contains('locked');
    g.save.level=9;g.save.coins=100;g.showScreen('home');r.open=!q('#btnRoom').classList.contains('locked')&&q('#btnRoom').classList.contains('ready');
    R.show();for(let k=0;k<40&&!g.loopParked;k++)await new Promise(x=>setTimeout(x,50));r.parked=g.loopParked===true;tap('rug');r.ghost=!!q('.rm-item.ghost');buy();r.free=[g.save.coins,R.owned('rug')].join();
    tap('machine');r.needs=!q('.rm-buy')&&!R.owned('machine');q('.rm-back').click();
    tap('curtains');buy();r.paid=g.save.coins;tap('table');buy();r.poor=[g.save.coins,R.owned('table')].join();
    g.save.coins=100;R.select(null);tap('curtains');q('.rm-colors [data-color="1"]').click();buy();r.color=[g.save.coins,g.save.room.use.curtains].join();
    g.save.coins=20000;R.select(null);const h=g.save.boosters.hint;for(const k of ['table','lamp','chair','shelf','machine','cat']){tap(k);buy();}r.done=[g.save.boosters.hint-h,R.open(1)].join();
    r.order=[...document.querySelectorAll('.rm-item')].map(e=>e.dataset.id).join()===RoomArt.ROOMS[0].items.map(i=>i.id).join();
    g.persistSave();const back=g.loadSave();r.saved=Object.keys(back.room.own).length===8&&back.room.use.curtains===1;
    r.cost=RoomArt.ROOMS.map(x=>x.items.reduce((a,i)=>a+R.price(i),0)).join();
    g.showScreen('home');await new Promise(x=>setTimeout(x,100));r.left=q('#roomBox').childElementCount===0&&!g.loopParked;
    R.show();await new Promise(x=>setTimeout(x,200));const ov=[...document.querySelectorAll('.overlay.open')].map(o=>o.id).join();document.querySelectorAll('.overlay').forEach(o=>o.classList.remove('open'));ExitPopup.onBack();await new Promise(x=>setTimeout(x,2200));r.back=g.screen==='home'&&!g.loopParked&&!g.transitioning;
    g.save=Object.assign(g.save,{room:null},JSON.parse(keep));g.persistSave();await new Promise(x=>setTimeout(x,1200));document.querySelectorAll('.overlay').forEach(o=>o.classList.remove('open'));return JSON.stringify(r);})()`));
  ok(rm.locked && rm.open, 'sewing room opens at level 9');
  ok(rm.ghost && rm.free === '100,true' && rm.paid === 40, 'room: preview, free first item, curtains for 60');
  ok(rm.needs && rm.poor === '40,false', 'room: machine needs the table, nothing sold when short of coins');
  ok(rm.color === '80,1', 'room: a new color of an owned item costs 20');
  ok(rm.done === '3,true' && rm.order, 'room finished: reward given, next room open, paint order kept');
  ok(rm.saved && rm.parked && rm.left, 'room is saved; game loop rests in the room and runs again after it');
  ok(rm.back, 'Android Back goes from the room to home');
  console.log('      room prices: ' + rm.cost);
  ok(hg.levels === '6,16,25', 'daily / shop / holders open at levels ' + hg.levels);
  ok(hg.pops === '2:-|4:-|6:DAILY GIFT!|7:LUCKY SPIN!|9:SEWING ROOM!|11:PICTURE ALBUM!|16:SHOP OPEN!|25:NEW HOLDERS!', 'NEW! popups, once each: ' + hg.pops);
  ok(hg.hand === 'home-skins' && hg.gift && hg.done, 'hand points at the Shop, first visit gives Silk for free');
  ok(hg.pack === '60,3' && hg.poor === 10, 'booster pack: 3 hints for 60 coins, not sold when short of coins');
  ok(hg.offers === 'start_pin' && hg.pin === '50,1,false', 'start boost: only what the player can pay, +1 pin for 50 coins');

  console.log('   hearts lesson (first level with hearts) + early levels');
  await size(390, 844, true);
  const keepSave = await ev('JSON.stringify(arrowBoxGame.save)');
  const tapAt = async (p) => { for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x: p.x, y: p.y, button: 'left', clickCount: 1 }); };
  const early = JSON.parse(await ev(`(async()=>{const g=arrowBoxGame,r={};const closeAll=()=>document.querySelectorAll('.overlay').forEach(o=>o.classList.remove('open'));
    r.pins=[3,4,5,6].map(n=>ArrowLevels.getLevel(n).dockSize).join();
    g.save.level=4;g.save.seen={hint:1,tut1:true,tut_pin:true};g.save.boosters.spool=0;await g.startLevel(4);r.l4=!document.getElementById('modalBooster').classList.contains('open')&&g.save.boosters.spool===2&&g.unlockQueue.length===0;
    g.coach.hide();g.coachLowPins(3);const t3=g.coach.current;g.coachLowPins(2);r.low=[t3,g.coach.current].join();g.coach.hide();g.coachLowPins(1);r.lowOnce=!g.coach.current;closeAll();
    g.save.seen.cut=0;r.intro=[g.levelHasIntro(5),g.levelHasIntro(6)].join();g.save.seen.cut=1;
    const win=async(n)=>{await g.startLevel(n);closeAll();document.getElementById('winButtons').classList.remove('show');const s=g.state,t0=performance.now();s.arrows=[];s.activeBoxes=s.activeBoxes.map(()=>null);s.boxQueue=[];g.checkWinOrLose();return{s,t0};};
    const btn=document.getElementById('winButtons'),mult=document.getElementById('winMult'),nap=(ms)=>new Promise(x=>setTimeout(x,ms));
    const until=async(f,ms)=>{const t=performance.now();while(!f()&&performance.now()-t<ms)await nap(20);};
    g.save.level=4;let w=await win(4);await until(()=>btn.classList.contains('show'),6000);r.fast=Math.round(performance.now()-w.t0);await nap(100);r.mult4=mult.classList.contains('show');closeAll();
    g.save.level=5;w=await win(5);await until(()=>btn.classList.contains('show'),6000);await nap(100);r.mult5=mult.classList.contains('show')===g.adRewards.available();closeAll();
    g.save.level=12;w=await win(12);await nap(400);g.skipWin();const a=document.getElementById('overlayWin').classList.contains('open');await nap(300);g.skipWin();r.skip=[a,btn.classList.contains('show')].join();closeAll();
    const ev=[];HSCore.Analytics.addSink((n,p)=>ev.push([n,p]));g.trackBackground();g.platform.track('app_background',{level:3});r.leave=ev.map(e=>e[0]+':'+typeof e[1].level).join();
    g.save.level=7;g.save.seen={hint:1,cut:1,spool:1,tut1:true,tut_pin:true};await g.startLevel(7);r.l7=[g.state.heartsOn,g.heartLessonDue()].join();
    g.save.level=8;await g.startLevel(8);r.l8=[g.state.heartsOn,g.heartLessonDue()].join();return JSON.stringify(r);})()`));
  ok(early.pins === '5,6,6,5' && early.l4, 'levels 4 + 5 have 6 pins; level 4 gives +1 Pin without a popup');
  ok(early.low === ',booster-spool' && early.lowOnce, '+1 Pin is explained once, when the pins run low');
  ok(early.intro === 'false,true', 'home guide popup waits when the next level has its own popup');
  ok(early.fast < 1900, 'first levels: NEXT LEVEL after ' + early.fast + ' ms');
  ok(!early.mult4 && early.mult5, 'coin multiplier from level 5');
  ok(early.skip === 'true,true', 'a tap skips the win show on later levels');
  ok(early.leave === 'app_leave:string,game_app_background:string', 'leave event has a name Firebase accepts: ' + early.leave);
  ok(early.l7 === 'false,false' && early.l8 === 'true,true', 'hearts and their lesson start on level 8');
  const hs = async () => JSON.parse(await ev(`(()=>{const g=arrowBoxGame,s=g.state;return JSON.stringify({tut:s.tut||null,h:s.hearts,tip:g.coach.current,moves:s.moves,done:!!g.save.seen.heart_try,st:s.status});})()`));
  const at = async (which) => JSON.parse(await ev(`(()=>{const g=arrowBoxGame,s=g.state;const id=${which};return JSON.stringify(id==null?null:g.coachArrowAt(id)());})()`));
  const until = async (fn, ms) => { let v; for (let i = 0; i < ms / 100; i++) { v = await hs(); if (fn(v)) break; await sleep(100); } return v; };
  const blockedOther = "(s.arrows.find(a=>!a.removing&&a.id!==s.lessonId&&g.findBlocker(a))||{}).id";
  let h = await until((v) => v.tip === 'heart-try', 6000);
  ok(h.tut === 'heart-try' && h.h === 3, 'lesson: the hand points at a blocked thread');
  await sleep(500); await shot('06_hearts_1_try');
  await tapAt(await at(blockedOther)); await sleep(400);
  h = await hs(); ok(h.tut === 'heart-try' && h.h === 3 && h.moves === 0, 'lesson: another thread does nothing yet');
  await tapAt(await at('s.lessonId'));
  h = await until((v) => v.tut === 'heart-show', 2000);
  ok(h.h === 2 && h.tip === 'heart-show', 'lesson: the bump breaks one heart and explains it at the hearts');
  await sleep(700); await shot('06_hearts_2_show');
  h = await until((v) => v.tip === 'heart-free', 6000);
  ok(h.tut === 'heart-free' && h.h === 3, 'lesson: the heart comes back, the hand points at a free thread');
  await sleep(500); await shot('06_hearts_3_free');
  await tapAt(await at(blockedOther)); await sleep(700);
  h = await hs(); ok(h.h === 3 && h.tut === 'heart-free', 'lesson: a blocked tap still costs nothing');
  await tapAt(await at('s.hintArrowId')); await sleep(300);
  h = await hs(); ok(h.tut === null && h.done && h.moves === 1 && h.h === 3, 'lesson ends when a free thread is sent, with 3 hearts');
  await sleep(1500);
  await tapAt(await at(blockedOther)); h = await until((v) => v.h === 2, 2000);
  ok(h.h === 2 && h.tut === null, 'after the lesson a blocked tap costs a heart');
  const later = JSON.parse(await ev(`(async()=>{const g=arrowBoxGame,r={};await g.startLevel(8);r.again=g.heartLessonDue();
    g.save.seen.heart_try=false;g.save.seen.hearts=true;r.oldPopup=g.heartLessonDue();g.save.level=20;r.veteran=g.heartLessonDue();return JSON.stringify(r);})()`));
  ok(!later.again && later.oldPopup && !later.veteran, 'lesson shows once; old-popup players get it at this level, later players do not');
  await size(360, 640, true); await ev(`(async()=>{const g=arrowBoxGame;g.save.level=4;g.save.seen={hint:1,spool:1,cut:1,tut1:true,tut_pin:true};await g.startLevel(4);return 1})()`);
  await sleep(700); await shot('06_L4_6pins_360');
  await ev('(()=>{const g=arrowBoxGame;for(let i=0;i<3;i++)g.addDockSpool();return 1})()'); await sleep(500); await shot('06_L4_9pins_360');
  await ev(`(async()=>{const g=arrowBoxGame;g.save.level=8;await g.startLevel(8);return 1})()`); await until((v) => v.tip === 'heart-try', 6000); await sleep(500); await shot('06_hearts_360');
  await ev(`(()=>{const g=arrowBoxGame;g.save=Object.assign(g.save,JSON.parse(${JSON.stringify(keepSave)}));g.persistSave();document.querySelectorAll('.overlay').forEach(o=>o.classList.remove('open'));return 1})()`);
  await size(390, 844, true);

  console.log('3. fail + continue');
  await size(390, 844, true);
  await ev(`(async()=>{const g=arrowBoxGame;g.save.coins=500;await g.startLevel(6);g.triggerLose();return 1})()`);
  await sleep(1200);
  ok(await ev(`document.getElementById('overlayFail').classList.contains('open')`), 'fail popup opens');
  await shot('02_fail');
  await ev(`(document.getElementById('btnContinue').click(),1)`);
  await sleep(300);
  ok(await ev(`arrowBoxGame.state.status==='playing' && arrowBoxGame.state.dock.length===6`), 'continue resumes with an extra pin');

  console.log('4. layouts');
  // level 8 = typical board, 29 = largest board (long ropes, 13x14)
  for (const lvl of [8, 29]) for (const [w, h, m] of [[390, 844, 1], [360, 640, 1], [844, 390, 1], [800, 450, 0], [1920, 1080, 0], [820, 1180, 1]]) {
    await size(w, h, m);
    await ev(`(async()=>{document.querySelectorAll('.overlay').forEach(o=>o.classList.remove('open'));await arrowBoxGame.startLevel(${lvl});document.querySelectorAll('.overlay').forEach(o=>o.classList.remove('open'));return 1})()`);
    // the canvas follows the new size through a ResizeObserver: wait until its height has settled
    await sleep(500);
    for (let i = 0, prev = -1; i < 20; i++) {
      const hNow = await ev(`arrowBoxGame.renderer.height`);
      if (hNow === prev) break;
      prev = hNow; await sleep(250);
    }
    const r = JSON.parse(await ev(`JSON.stringify({over:document.documentElement.scrollHeight>innerHeight+1,boardBottom:arrowBoxGame.renderer.layout.board.y+arrowBoxGame.renderer.layout.board.h,canvasH:arrowBoxGame.renderer.height,cell:arrowBoxGame.renderer.layout.grid.cellSize})`));
    ok(!r.over && r.boardBottom <= r.canvasH + 1 && r.cell >= 15, `L${lvl} ${w}x${h}: fits (board bottom ${Math.round(r.boardBottom)} / canvas ${r.canvasH}, cell ${Math.round(r.cell)}px)`);
    await shot(`03_game_L${lvl}_${w}x${h}`);
  }
  await size(390, 844, true);
  await ev(`(async()=>{await arrowBoxGame.openMap();return 1})()`);
  await sleep(800);
  ok(await ev(`document.querySelectorAll('.lv-node').length >= 100 && document.querySelectorAll('.map-world').length === 10`), 'world map renders 10 worlds / 100 nodes');
  await shot('04_map');

  console.log('5. skin shop scrolls (touch drag + wheel)');
  // viewport.js blocks touch drags / wheel everywhere except .scroll-y lists: the shop list must scroll
  await size(360, 640, true);
  // touch input waits for a frame: headless tabs on Windows can turn "hidden" (no frames), keep it in front
  await send('Page.enable');
  await send('Emulation.setFocusEmulationEnabled', { enabled: true });
  await send('Page.bringToFront');
  await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  await sleep(400);
  const shop = JSON.parse(await ev(`(async()=>{const g=arrowBoxGame;g.save.level=Math.max(g.save.level,70);
    document.querySelectorAll('.overlay').forEach(o=>o.classList.remove('open'));g.showScreen('home');
    await new Promise(r=>setTimeout(r,300));g.skins.open();await new Promise(r=>setTimeout(r,600));
    const el=document.getElementById('skinsGrid'),r=el.getBoundingClientRect();
    return JSON.stringify({x:r.left+r.width/2,y:r.top+r.height*0.75,more:el.scrollHeight>el.clientHeight+20,below:el.classList.contains('more-below'),coins:g.save.coins});})()`));
  await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: shop.x, y: shop.y }] });
  for (let i = 1; i <= 12; i++) { await send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: shop.x, y: shop.y - 18 * i }] }); await sleep(16); }
  await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await sleep(700);
  const dragged = JSON.parse(await ev(`(()=>{const el=document.getElementById('skinsGrid');return JSON.stringify({top:el.scrollTop,above:el.classList.contains('more-above'),coins:arrowBoxGame.save.coins});})()`));
  await send('Emulation.setTouchEmulationEnabled', { enabled: false });
  await send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: shop.x, y: shop.y, deltaX: 0, deltaY: -2000 });
  await sleep(700);
  const wheeled = await ev(`document.getElementById('skinsGrid').scrollTop`);
  ok(shop.more && shop.below, 'shop list is taller than its box and shows the "more below" fade');
  ok(dragged.top > 40 && dragged.above && dragged.coins === shop.coins, 'touch drag scrolls the shop list (' + Math.round(dragged.top) + ' px), nothing bought');
  ok(wheeled === 0, 'mouse wheel scrolls it back to the top');
  await ev(`(document.querySelectorAll('.overlay').forEach(o=>o.classList.remove('open')),1)`);
  await shot('05_shop');

  console.log('6. contact us');
  const contact = JSON.parse(await ev(`(async()=>{const g=arrowBoxGame,S=HSCore.Support,$=(i)=>document.getElementById(i),vis=(i)=>$(i).style.display!=='none';
    g.goHome&&g.goHome();await new Promise(r=>setTimeout(r,900));
    g.openSettings(true);const inPause=vis('btnContact');$('modalSettings').classList.remove('open');g.paused=false;
    g.openSettings(false);const inHome=vis('btnContact');
    const r=$('modalSettings').querySelector('.modal-card').getBoundingClientRect(),fits=r.top>=0&&r.bottom<=innerHeight;
    let url='';const click=HTMLAnchorElement.prototype.click;HTMLAnchorElement.prototype.click=function(){url=this.href;};
    $('btnContact').click();await new Promise(r=>setTimeout(r,2600));HTMLAnchorElement.prototype.click=click;
    const info=document.querySelector('.hs-support-info'),at=document.elementFromPoint(innerWidth/2,innerHeight/2),seen=!!(at&&at.closest('.is-support'));const id=S.installId();
    return JSON.stringify({inPause,inHome,fits,url:decodeURIComponent(url),id,same:S.installId()===id,seen,card:!!info&&info.textContent,consent:HSCore.t('pvAnalyticsText')});})()`));
  await shot('06_contact_card');
  await ev(`(()=>{const b=document.querySelector('.hs-pv.is-support .is-secondary');b&&b.click();return 1})()`);
  ok(contact.inHome && !contact.inPause && contact.fits, 'Contact us is in home Settings (not in pause) and the popup fits');
  ok(contact.url.startsWith('mailto:support@hitsquare.studio?') && contact.url.includes('Install ID: ' + contact.id) && contact.same, 'email goes to support@hitsquare.studio with the install id');
  ok(contact.seen && contact.card && contact.card.includes('support@hitsquare.studio') && contact.card.includes(contact.id), 'no email app: a card shows the address and the install id');
  ok(!/anonymous/i.test(contact.consent), 'statistics question no longer says anonymous');
  await ev(`(document.querySelectorAll('.overlay').forEach(o=>o.classList.remove('open')),arrowBoxGame.openSettings(false),1)`);
  await sleep(500);
  await shot('06_settings');
  await size(360, 640, true); await sleep(400);
  const small = JSON.parse(await ev(`(()=>{const r=document.querySelector('#modalSettings .modal-card').getBoundingClientRect(),c=document.getElementById('btnContact').getBoundingClientRect();return JSON.stringify({top:Math.round(r.top),bottom:Math.round(r.bottom),c:Math.round(c.bottom),h:innerHeight});})()`));
  await shot('06_settings_small');
  ok(small.top >= 0 && small.c <= small.h, 'Settings fits a 360x640 phone ' + JSON.stringify(small));

  ok(errors.length === 0, 'no JS errors' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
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
