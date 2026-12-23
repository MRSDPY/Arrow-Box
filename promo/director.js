/*
 * Promo "director": the layer that turns the real game into ad / Shorts videos.
 * Loaded by tools/makePromo.mjs into index.html?promo=<video> (never part of the game build).
 *
 * Everything runs on the virtual clock (promo/vclock.js), so tweens here are pure functions of
 * time and every frame is exact. The overlay lives on <html>, outside <body>, so the "camera"
 * (a transform on <body>) moves the game but never the captions, hand or end card.
 *
 *   const D = PromoDirector;  await D.ready();
 *   await D.level(70);  D.text('Only *1 rope* can move', { y: 0.16 });  await D.tap(rope);
 */
(function (global) {
  'use strict';

  const INK = '#1B3B6F';
  const GOLD = '#FFD23F';
  const W = () => window.innerWidth;
  const H = () => window.innerHeight;
  // 16:9 ads: the game runs in an iframe on promo/stage.html; captions, brand and end card go there
  const STAGE = (() => { try { return window.parent !== window && window.parent.document.getElementById('pdStage') ? window.parent : null; } catch (_) { return null; } })();
  const SW = () => STAGE.innerWidth, SH = () => STAGE.innerHeight;
  const GAME_W = 243; // width of the game column on the stage (CSS px)
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const ease = {
    linear: (t) => t,
    inOut: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
    out: (t) => 1 - Math.pow(1 - t, 3),
    in: (t) => t * t * t,
    back: (t) => { const c1 = 1.9, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); },
    elastic: (t) => (t === 0 || t === 1 ? t : Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * ((2 * Math.PI) / 3)) + 1)
  };
  const now = () => performance.now() / 1000; // virtual seconds
  const wait = (sec) => new Promise((r) => setTimeout(r, sec * 1000));

  // ------------------------------------------------------------------ styles
  const CSS = `
  #pdLayer { position: fixed; inset: 0; z-index: 2147483000; pointer-events: none; overflow: hidden;
    font-family: 'Fredoka', sans-serif; font-weight: 700; contain: strict; }
  #pdLayer * { box-sizing: border-box; }
  .pd-actor { position: absolute; left: 0; top: 0; will-change: transform, opacity; }
  .pd-txt { display: grid; text-align: center; justify-items: center; line-height: 1.02; letter-spacing: 0.3px; }
  .pd-txt > span { grid-area: 1 / 1; white-space: pre-line; }
  .pd-txt .b { color: ${INK}; -webkit-text-stroke: var(--sw, 11px) ${INK}; text-shadow: 0 var(--sd, 6px) 0 rgba(8, 22, 56, 0.55), 0 10px 24px rgba(8, 22, 56, 0.35); }
  .pd-txt .f { color: #fff; }
  .pd-txt .f em, .pd-txt .b em { font-style: normal; }
  .pd-txt .f em { color: ${GOLD}; }
  .pd-txt .f em.r { color: #FF5C7A; }
  .pd-txt .f em.g { color: #5BF0B5; }
  .pd-pill { padding: 9px 18px 10px; border-radius: 999px; background: #fff; color: ${INK}; font-size: 21px;
    box-shadow: 0 5px 0 rgba(15, 40, 90, 0.35), 0 12px 26px rgba(10, 30, 70, 0.3); white-space: nowrap;
    border: 3px solid ${INK}; }
  .pd-pill em { font-style: normal; color: #E8436A; }
  .pd-hand { width: 66px; height: 80px; filter: drop-shadow(0 8px 6px rgba(10, 25, 60, 0.35)); }
  .pd-ring { border-radius: 50%; border: 5px solid #fff; box-shadow: 0 0 0 2px rgba(27, 59, 111, 0.25), 0 0 18px rgba(255, 255, 255, 0.7); }
  .pd-mark { border-radius: 50%; border: 5px dashed #fff; }
  .pd-mark.bad { border-color: #FF4D6D; border-style: solid; box-shadow: 0 0 22px rgba(255, 77, 109, 0.8), inset 0 0 14px rgba(255, 77, 109, 0.5); }
  .pd-mark.good { border-color: #2ED8A3; border-style: solid; box-shadow: 0 0 22px rgba(46, 216, 163, 0.9), inset 0 0 14px rgba(46, 216, 163, 0.5); }
  .pd-mark.ask { border-color: #FFD23F; border-style: solid; box-shadow: 0 0 22px rgba(255, 210, 63, 0.9), inset 0 0 14px rgba(255, 210, 63, 0.5); }
  .pd-badge { width: 46px; height: 46px; border-radius: 50%; display: grid; place-items: center; font-size: 28px; color: #fff;
    border: 4px solid #fff; box-shadow: 0 5px 12px rgba(0, 0, 0, 0.3); }
  .pd-badge.bad { background: #FF4D6D; } .pd-badge.good { background: #22C08D; } .pd-badge.ask { background: #F5A623; }
  .pd-flash { inset: 0; position: absolute; }
  .pd-vignette { position: absolute; inset: 0; background: radial-gradient(ellipse at 50% 55%, rgba(0,0,0,0) 45%, rgba(120, 0, 20, 0.55) 100%); }
  .pd-scrim { position: absolute; left: 0; top: 0; width: 100%; height: 34%;
    background: linear-gradient(rgba(9, 26, 70, 0.62), rgba(9, 26, 70, 0.38) 55%, rgba(9, 26, 70, 0)); }
  .pd-dim { position: absolute; inset: 0; background: rgba(8, 20, 48, 0.55); }
  .pd-timer { padding: 6px 16px 7px; border-radius: 16px; background: rgba(12, 28, 66, 0.82); color: #fff; font-size: 34px;
    font-variant-numeric: tabular-nums; border: 3px solid rgba(255,255,255,0.85); box-shadow: 0 8px 20px rgba(0,0,0,0.3); }
  .pd-tag { padding: 7px 16px 8px; border-radius: 12px; background: ${GOLD}; color: ${INK}; font-size: 26px;
    border: 3px solid ${INK}; box-shadow: 0 5px 0 ${INK}; transform-origin: 50% 50%; }
  .pd-end { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center;
    background: radial-gradient(ellipse at 50% 38%, rgba(70, 150, 245, 0.92), rgba(26, 72, 160, 0.95) 60%, rgba(14, 38, 98, 0.98));
    backdrop-filter: blur(6px); }
  .pd-end .inner { display: flex; flex-direction: column; align-items: center; }
  @media (min-aspect-ratio: 1/1) { .pd-end .inner { zoom: 0.72; } .pd-end .rays { top: 50%; } }
  .pd-end .rays { position: absolute; left: 50%; top: 36%; width: 900px; height: 900px; margin: -450px 0 0 -450px;
    background: repeating-conic-gradient(from 0deg, rgba(255,255,255,0.10) 0deg 9deg, rgba(255,255,255,0) 9deg 22.5deg);
    -webkit-mask: radial-gradient(circle, #000 0%, rgba(0,0,0,0.7) 30%, transparent 62%); mask: radial-gradient(circle, #000 0%, rgba(0,0,0,0.7) 30%, transparent 62%); }
  .pd-end .icon { width: 150px; height: 150px; border-radius: 34px; box-shadow: 0 16px 34px rgba(5, 15, 45, 0.5), 0 0 0 5px rgba(255,255,255,0.9); }
  .pd-end .logo { width: 330px; margin-top: 14px; }
  .pd-end .logo .logo-svg { animation: none; }
  .pd-end .sub { margin-top: 10px; color: #fff; font-size: 23px; text-shadow: 0 3px 0 rgba(10, 30, 80, 0.5); }
  .pd-end .cta { margin-top: 26px; padding: 15px 34px 17px; border-radius: 22px; font-size: 32px; color: #fff; letter-spacing: 0.5px;
    background: linear-gradient(#5BE584, #20B455); border: 4px solid #fff; box-shadow: 0 7px 0 #137A3A, 0 16px 30px rgba(5, 25, 30, 0.45);
    text-shadow: 0 3px 0 rgba(10, 90, 40, 0.6); }
  /* store line: the official Google Play badge (promo/assets/google-play-badge.png, unmodified, on a solid
     panel with 1/4-height clear space) when that file exists, otherwise plain "Search Tug & Spool" text */
  .pd-end .store { margin-top: 18px; display: flex; flex-direction: column; align-items: center; gap: 10px; }
  .pd-end .store .badge-panel { padding: 13px; } /* transparent clear space only: the badge is shown exactly as Google ships it */
  .pd-end .store .badge-panel img { display: block; height: 52px; width: auto; }
  .pd-end .store .search { padding: 9px 18px 10px; border-radius: 14px; background: rgba(5, 15, 40, 0.88); color: #fff;
    font-size: 18px; border: 2px solid rgba(255,255,255,0.45); }
  .pd-end .spools { display: flex; gap: 4px; margin-bottom: -10px; }
  .pd-end .spools svg { width: 54px; height: 70px; filter: drop-shadow(0 8px 6px rgba(5, 15, 45, 0.35)); }
  `;
  // 16:9 stage only (added to promo/stage.html)
  const STAGE_CSS = `
  #pdStage * { box-sizing: border-box; }
  #pdStage .pd-hand { width: 40px; height: 48px; }
  .pd-brand { display: flex; flex-direction: column; align-items: center; width: 230px; }
  .pd-brand .icon { width: 64px; height: 64px; border-radius: 15px; box-shadow: 0 8px 18px rgba(5, 15, 45, 0.45), 0 0 0 3px rgba(255,255,255,0.9); }
  .pd-brand .logo { width: 214px; margin-top: 8px; }
  .pd-brand .logo .logo-svg { display: block; width: 100%; height: auto; overflow: visible; filter: drop-shadow(0 6px 8px rgba(10, 30, 70, 0.35)); }
  .pd-brand .line { margin-top: 14px; height: 40px; display: grid; place-items: center; }
  .pd-brand .line .pd-pill { font-size: 17px; padding: 7px 15px 8px; }
  .pd-end .inner.land { flex-direction: row; align-items: center; gap: 90px; }
  .pd-end .land .colA, .pd-end .land .colB { display: flex; flex-direction: column; align-items: center; }
  .pd-end .land .cta { margin-top: 0; font-size: 40px; padding: 18px 44px 20px; }
  .pd-end .land .store { margin-top: 26px; }
  `;

  // white cartoon pointing hand: index finger up on the left, the other three folded into knuckles,
  // thumb on the side. Fingertip at (31, 3) of the 100 x 120 box.
  const HAND_SHAPES = `
    <rect x="20" y="2" width="22" height="64" rx="11"/>
    <rect x="16" y="50" width="72" height="52" rx="22"/>
    <rect x="39" y="42" width="21" height="26" rx="10.5"/>
    <rect x="56" y="46" width="19" height="24" rx="9.5"/>
    <rect x="71" y="52" width="17" height="22" rx="8.5"/>
    <rect x="3" y="58" width="19" height="34" rx="9.5" transform="rotate(-24 12 75)"/>`;
  const HAND_SVG = `<svg viewBox="0 0 100 120" class="pd-hand-svg" width="100%" height="100%">
    <g fill="${INK}" stroke="${INK}" stroke-width="9" stroke-linejoin="round">${HAND_SHAPES}</g>
    <g fill="#FFFFFF">${HAND_SHAPES}</g>
    <path d="M44 66 Q49 70 56 67 M60 69 Q65 72 71 70 M74 74 Q79 76 85 74" stroke="#C9D8EE" stroke-width="3.2" fill="none" stroke-linecap="round"/>
    <path d="M27 12 C 27 8, 31 6, 34 8" stroke="#D9E6F7" stroke-width="4" fill="none" stroke-linecap="round"/>
    <rect x="22" y="98" width="62" height="20" rx="7" fill="#FF6B8B" stroke="${INK}" stroke-width="5"/>
  </svg>`;
  const BADGE = { src: '/promo/assets/google-play-badge.png', ok: false };
  const HAND_TIP = { x: 0.31, y: 0.03 };

  // ------------------------------------------------------------------ core
  const D = {
    ease, wait, now,
    audio: [],          // [{ t, name, vol, rate }] sounds, seconds since rec start
    music: [],          // [{ t, track }] background music changes (null = off)
    actors: new Set(),
    t0: 0,              // recording start (virtual seconds)
    cam: { s: 1, x: 0, y: 0, rot: 0, shakeAmp: 0, shakeUntil: 0, anim: null },
    meta: {}
  };

  function el(tag, cls, html) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html != null) e.innerHTML = html;
    return e;
  }

  // An actor: an element whose style is a pure function of its age (see tick())
  function actor(node, update, opts) {
    opts = opts || {};
    node.classList.add('pd-actor');
    (opts.parent || D.layer).appendChild(node);
    const a = { node, born: now(), update, dead: false, outAt: Infinity, outDur: 0.25, data: opts.data || {} };
    a.kill = () => { a.dead = true; node.remove(); D.actors.delete(a); };
    a.out = (dur) => { if (a.outAt === Infinity) { a.outDur = dur == null ? 0.25 : dur; a.outAt = now(); } return wait(a.outDur); };
    D.actors.add(a);
    update(a, 0, 1);
    return a;
  }

  let scrim = null, scrimV = 0;
  function tick() {
    requestAnimationFrame(tick);
    const t = now();
    // soft dark band behind captions near the top, so they read over the busy HUD
    const want = Array.from(D.actors).some((a) => a.data.top && a.outAt === Infinity) ? 1 : 0;
    scrimV += (want - scrimV) * 0.18;
    if (!scrim) { scrim = el('div', 'pd-scrim'); D.layer.insertBefore(scrim, D.layer.firstChild); }
    scrim.style.opacity = scrimV < 0.01 ? 0 : scrimV;
    for (const a of Array.from(D.actors)) {
      const age = t - a.born;
      let vis = 1;
      if (a.outAt !== Infinity) {
        vis = 1 - clamp((t - a.outAt) / a.outDur, 0, 1);
        if (vis <= 0) { a.kill(); continue; }
      }
      a.update(a, age, vis);
    }
    applyCamera(t);
  }

  // ------------------------------------------------------------------ sound log
  D.sfx = (name, vol, rate) => { D.audio.push({ t: now() - D.t0, name, vol: vol == null ? null : vol, rate: rate || 1 }); };
  D.setMusic = (track) => { D.music.push({ t: Math.max(0, now() - D.t0), track }); };

  // ------------------------------------------------------------------ camera
  // The camera puts local point (x, y) at the screen centre with zoom s. x / y default to the centre.
  function camTransform(c) {
    const cx = W() / 2, cy = H() / 2;
    let tx = cx - c.x * c.s, ty = cy - c.y * c.s;
    // zoomed in: never pan past the page edge (no empty strip at the sides)
    if (c.s >= 1) { tx = clamp(tx, W() - W() * c.s, 0); ty = clamp(ty, H() - H() * c.s, 0); }
    return { s: c.s, tx, ty, rot: c.rot };
  }
  function applyCamera(t) {
    const c = D.cam;
    if (c.anim) {
      const k = clamp((t - c.anim.t0) / c.anim.dur, 0, 1), e = c.anim.ease(k);
      c.s = lerp(c.anim.from.s, c.anim.to.s, e);
      c.x = lerp(c.anim.from.x, c.anim.to.x, e);
      c.y = lerp(c.anim.from.y, c.anim.to.y, e);
      c.rot = lerp(c.anim.from.rot, c.anim.to.rot, e);
      if (k >= 1) c.anim = null;
    }
    const m = camTransform(c);
    let sx = 0, sy = 0;
    if (t < c.shakeUntil) {
      const left = (c.shakeUntil - t) / c.shakeDur;
      sx = Math.sin(t * 71) * c.shakeAmp * left;
      sy = Math.cos(t * 53) * c.shakeAmp * 0.6 * left;
    }
    const b = document.body;
    const ident = Math.abs(m.s - 1) < 1e-4 && Math.abs(m.tx) < 0.01 && Math.abs(m.ty) < 0.01 && !sx && !sy && !m.rot;
    b.style.transformOrigin = '0 0';
    b.style.transform = ident ? '' : `translate(${m.tx + sx}px, ${m.ty + sy}px) scale(${m.s}) rotate(${m.rot}deg)`;
  }
  D.camTo = (o) => {
    const c = D.cam;
    const to = { s: o.s == null ? c.s : o.s, x: o.x == null ? W() / 2 : o.x, y: o.y == null ? H() / 2 : o.y, rot: o.rot || 0 };
    const dur = o.dur == null ? 0.6 : o.dur;
    if (dur <= 0) { Object.assign(c, to); c.anim = null; applyCamera(now()); return Promise.resolve(); }
    c.anim = { t0: now(), dur, ease: ease[o.ease || 'inOut'], from: { s: c.s, x: c.x, y: c.y, rot: c.rot }, to };
    return wait(dur);
  };
  D.camReset = (dur) => D.camTo({ s: 1, dur: dur == null ? 0.5 : dur });
  D.shake = (amp, dur) => { const c = D.cam; c.shakeAmp = amp || 8; c.shakeDur = dur || 0.35; c.shakeUntil = now() + c.shakeDur; };
  // local (untransformed page) point -> screen point under the current camera
  D.toScreen = (p) => {
    const m = camTransform(D.cam);
    return { x: p.x * m.s + m.tx, y: p.y * m.s + m.ty };
  };

  // ------------------------------------------------------------------ text
  // markup: *word* = gold, _word_ = red, ~word~ = green
  function markup(s) {
    const esc = String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
    return esc.replace(/\*([^*]+)\*/g, '<em>$1</em>').replace(/_([^_]+)_/g, '<em class="r">$1</em>').replace(/~([^~]+)~/g, '<em class="g">$1</em>');
  }
  /*
   * D.text(str, { y: 0.15 (fraction of height, centre of the text), size: 46, anim: 'pop'|'slam'|'drop'|'type',
   *   rot: -2, width: 0.9, wobble: true, sound: 'whoosh' })
   */
  D.text = (str, o) => {
    o = o || {};
    if (STAGE && o.side !== false && (o.y == null || o.y < 0.3)) return sideText(str, o);
    const size = Math.round((o.size || 46) * (W() > H() ? 0.8 : 1)); // landscape: a bit smaller
    const node = el('div', 'pd-txt');
    node.style.fontSize = size + 'px';
    node.style.setProperty('--sw', Math.round(size * 0.24) + 'px');
    node.style.setProperty('--sd', Math.round(size * 0.13) + 'px');
    node.style.width = Math.round(Math.min(W() * (o.width || 0.92), 420 * (o.width || 0.92) / 0.92 * 1.6)) + 'px';
    const html = markup(str);
    node.innerHTML = `<span class="b">${html}</span><span class="f">${html}</span>`;
    const anim = o.anim || 'pop';
    const rot0 = o.rot == null ? -2 : o.rot;
    if (o.sound !== false) D.sfx(o.sound || (anim === 'slam' ? 'bonk' : 'whoosh'), o.sound ? null : 0.4);
    let bh = 0;
    return actor(node, (a, age, vis) => {
      a.data.top = (o.y == null ? 0.16 : o.y) < 0.3 && o.scrim !== false;
      if (!bh) bh = node.offsetHeight || size;
      const x = W() * (o.x == null ? 0.5 : o.x) - node.offsetWidth / 2;
      const y = H() * (o.y == null ? 0.16 : o.y) - bh / 2;
      let s = 1, op = 1, dy = 0, r = rot0;
      const k = clamp(age / 0.42, 0, 1);
      if (anim === 'pop') { s = lerp(0.2, 1, ease.back(k)); op = clamp(age / 0.12, 0, 1); }
      else if (anim === 'slam') { const k2 = clamp(age / 0.22, 0, 1); s = lerp(2.6, 1, ease.out(k2)); op = clamp(age / 0.08, 0, 1); }
      else if (anim === 'drop') { dy = lerp(-H() * 0.25, 0, ease.back(k)); op = clamp(age / 0.15, 0, 1); }
      if (o.wobble !== false) { r += Math.sin(age * 2.6) * 1.2; s *= 1 + Math.sin(age * 3.4) * 0.012; }
      if (vis < 1) { s *= lerp(0.7, 1, vis); op *= vis; }
      node.style.opacity = op;
      node.style.transform = `translate(${x}px, ${y + dy}px) rotate(${r}deg) scale(${s})`;
    });
  };
  // 16:9: top captions become big captions in the left panel of the stage
  function sideText(str, o) {
    const size = Math.round((o.size || 46) * 0.7);
    const panel = (SW() - GAME_W) / 2;
    const node = el('div', 'pd-txt');
    node.style.fontSize = size + 'px';
    node.style.setProperty('--sw', Math.round(size * 0.24) + 'px');
    node.style.setProperty('--sd', Math.round(size * 0.13) + 'px');
    node.style.width = Math.round(panel - 22) + 'px';
    const html = markup(str);
    node.innerHTML = `<span class="b">${html}</span><span class="f">${html}</span>`;
    const anim = o.anim || 'pop';
    const rot0 = o.rot == null ? -2 : o.rot;
    if (o.sound !== false) D.sfx(o.sound || (anim === 'slam' ? 'bonk' : 'whoosh'), o.sound ? null : 0.4);
    let bh = 0;
    return actor(node, (a, age, vis) => {
      if (!bh) bh = node.offsetHeight || size;
      const x = panel / 2 - node.offsetWidth / 2;
      const y = SH() * (o.sideY || 0.44) - bh / 2;
      let s = 1, op = 1, dy = 0, r = rot0;
      const k = clamp(age / 0.42, 0, 1);
      if (anim === 'pop') { s = lerp(0.2, 1, ease.back(k)); op = clamp(age / 0.12, 0, 1); }
      else if (anim === 'slam') { const k2 = clamp(age / 0.22, 0, 1); s = lerp(2.6, 1, ease.out(k2)); op = clamp(age / 0.08, 0, 1); }
      else if (anim === 'drop') { dy = lerp(-SH() * 0.25, 0, ease.back(k)); op = clamp(age / 0.15, 0, 1); }
      if (o.wobble !== false) { r += Math.sin(age * 2.6) * 1.2; s *= 1 + Math.sin(age * 3.4) * 0.012; }
      if (vis < 1) { s *= lerp(0.7, 1, vis); op *= vis; }
      node.style.opacity = op;
      node.style.transform = `translate(${x}px, ${y + dy}px) rotate(${r}deg) scale(${s})`;
    }, { parent: D.stageLayer });
  }
  // 16:9: brand panel on the right of the stage (icon, logo, a feature line that changes), on screen
  // from the first frame (ads must show the brand inside the first 5 seconds)
  function brandPanel() {
    const node = el('div', 'pd-brand');
    node.innerHTML = `<img class="icon" src="/store/icon/play-store-512.png" alt=""><div class="logo">${cloneLogo('_pb')}</div><div class="line"></div>`;
    const line = node.querySelector('.line');
    let shown = -1, lineT = 0;
    return actor(node, (a, age, vis) => {
      const lines = D.brandLines || [];
      const every = 2.6;
      const i = lines.length ? Math.floor(age / every) % lines.length : -1;
      if (i !== shown) { shown = i; lineT = age; line.innerHTML = i < 0 ? '' : `<div class="pd-pill">${markup(lines[i])}</div>`; }
      const pill = line.firstChild;
      if (pill) {
        const k = clamp((age - lineT) / 0.35, 0, 1);
        const outK = clamp((age - lineT - (every - 0.2)) / 0.2, 0, 1);
        pill.style.transform = `scale(${lerp(0.4, 1, ease.back(k)) * lerp(1, 0.6, outK)}) rotate(-2deg)`;
        pill.style.opacity = clamp(k * 3, 0, 1) * (1 - outK);
      }
      const panel = (SW() - GAME_W) / 2;
      node.style.opacity = vis;
      node.style.transform = `translate(${SW() - panel / 2 - node.offsetWidth / 2}px, ${SH() * 0.47 - node.offsetHeight / 2 + Math.sin(age * 1.6) * 3}px)`;
    }, { parent: D.stageLayer });
  }
  // small white caption pill
  D.pill = (str, o) => {
    o = o || {};
    const node = el('div', 'pd-pill', markup(str));
    if (o.size) node.style.fontSize = o.size + 'px';
    if (o.sound) D.sfx(o.sound);
    return actor(node, (a, age, vis) => {
      const x = W() * (o.x == null ? 0.5 : o.x) - node.offsetWidth / 2;
      const y = H() * (o.y == null ? 0.27 : o.y) - node.offsetHeight / 2;
      const k = clamp(age / 0.35, 0, 1);
      const s = lerp(0.4, 1, ease.back(k)) * lerp(0.8, 1, vis);
      node.style.opacity = clamp(age / 0.1, 0, 1) * vis;
      node.style.transform = `translate(${x}px, ${y}px) rotate(${o.rot || 0}deg) scale(${s})`;
    });
  };
  // yellow tag, e.g. "LEVEL 100"
  D.tag = (str, o) => {
    o = o || {};
    const node = el('div', 'pd-tag', markup(str));
    if (o.size) node.style.fontSize = o.size + 'px';
    D.sfx(o.sound || 'popup', 0.5);
    return actor(node, (a, age, vis) => {
      const x = W() * (o.x == null ? 0.5 : o.x) - node.offsetWidth / 2;
      const y = H() * (o.y == null ? 0.3 : o.y) - node.offsetHeight / 2;
      const s = lerp(0, 1, ease.back(clamp(age / 0.4, 0, 1))) * lerp(0.6, 1, vis);
      node.style.opacity = vis;
      node.style.transform = `translate(${x}px, ${y}px) rotate(${(o.rot == null ? 3 : o.rot) + Math.sin(age * 3) * 1.5}deg) scale(${s})`;
    });
  };

  // big counter with a bar ("ROPES LEFT 44"), like a boss health bar. o: { label, get: () => value, max, y }
  D.meter = (o) => {
    const node = el('div');
    node.style.cssText = 'position:absolute;left:0;top:0;width:300px;text-align:center;font-family:Fredoka,sans-serif;font-weight:700';
    node.innerHTML = '<div class="n" style="font-size:58px;line-height:58px;color:#fff;-webkit-text-stroke:12px #1B2B52;paint-order:stroke fill;text-shadow:0 5px 0 #1B2B52"></div>' +
      '<div style="position:relative;height:30px;margin-top:-2px;border:4px solid #1B2B52;border-radius:17px;background:#40527F;overflow:hidden"><i style="position:absolute;left:0;top:0;bottom:0;background:linear-gradient(180deg,#FF8A9B,#F0304F)"></i>' +
      '<b style="position:relative;font-size:16px;line-height:22px;letter-spacing:1px;color:#fff;-webkit-text-stroke:4px #1B2B52;paint-order:stroke fill"></b></div>';
    const n = node.querySelector('.n'), bar = node.querySelector('i');
    node.querySelector('b').textContent = o.label;
    let last = null, bump = -9, w = 1;
    return actor(node, (a, age, vis) => {
      const v = o.get();
      if (v !== last) { last = v; bump = age; n.textContent = v; n.style.color = v <= 6 ? '#FFD23F' : '#fff'; }
      w += (v / o.max - w) * 0.25;
      bar.style.width = (w * 100).toFixed(1) + '%';
      n.style.transform = 'scale(' + (1 + 0.28 * Math.max(0, 1 - (age - bump) / 0.18)) + ')';
      node.style.opacity = clamp(age / 0.12, 0, 1) * vis;
      node.style.transform = `translate(${W() / 2 - 150}px, ${H() * (o.y || 0.02)}px) scale(${lerp(0.6, 1, ease.back(clamp(age / 0.35, 0, 1)))})`;
    });
  };
  // number sign on a rope ("+4"), follows it. kind: 'good' | 'bad'
  D.sign = (rope, str, kind) => {
    const node = el('div', null, str);
    node.style.cssText = 'position:absolute;left:0;top:0;padding:3px 13px 5px;border-radius:13px;font:700 32px Fredoka,sans-serif;color:#fff;-webkit-text-stroke:6px ' + (kind === 'good' ? '#8A4B00' : '#1D3E78') + ';paint-order:stroke fill;border:4px solid ' + (kind === 'good' ? '#8A4B00' : '#1D3E78') + ';background:' + (kind === 'good' ? 'linear-gradient(180deg,#FFE066,#FFA800)' : 'linear-gradient(180deg,#8CC4FF,#3D86E8)');
    D.sfx('popup', 0.5);
    let p = D.ropeScreen(rope);
    return actor(node, (a, age, vis) => {
      if (!rope.removing) p = D.ropeScreen(rope);
      node.style.opacity = vis;
      node.style.transform = `translate(${p.x - node.offsetWidth / 2}px, ${p.y - node.offsetHeight / 2}px) scale(${lerp(0, 1, ease.back(clamp(age / 0.4, 0, 1))) * (1 + Math.sin(age * 5) * 0.05) * lerp(0.5, 1, vis)})`;
    });
  };

  // ------------------------------------------------------------------ effects
  D.flash = (color, dur) => {
    const node = el('div', 'pd-flash');
    node.style.background = color || '#fff';
    dur = dur || 0.3;
    const a = actor(node, (a, age) => {
      node.style.opacity = 0.85 * (1 - clamp(age / dur, 0, 1));
      if (age > dur) a.kill();
    });
    node.style.inset = '0';
    return a;
  };
  D.vignette = () => actor(el('div', 'pd-vignette'), (a, age, vis) => {
    a.node.style.opacity = (0.75 + Math.sin(age * 9) * 0.25) * clamp(age / 0.3, 0, 1) * vis;
    a.node.style.transform = 'none';
  });
  D.dim = (amount) => actor(el('div', 'pd-dim'), (a, age, vis) => {
    a.node.style.opacity = clamp(age / 0.3, 0, 1) * vis * (amount == null ? 1 : amount);
    a.node.style.transform = 'none';
  });
  D.ripple = (p, color, o) => {
    o = o || {};
    const node = el('div', 'pd-ring');
    if (color) node.style.borderColor = color;
    const sc = o.scale || 1;
    return actor(node, (a, age) => {
      const k = clamp(age / 0.5, 0, 1);
      const r = lerp(10, 46, ease.out(k)) * sc;
      node.style.width = node.style.height = r * 2 + 'px';
      node.style.opacity = 1 - k;
      node.style.transform = `translate(${p.x - r}px, ${p.y - r}px)`;
      if (k >= 1) a.kill();
    }, { parent: o.parent });
  };
  // ring + badge around a rope ('ask' | 'good' | 'bad'); follows the camera
  D.mark = (rope, kind, o) => {
    o = o || {};
    const node = el('div', 'pd-mark ' + (kind || 'ask'));
    const badge = el('div', 'pd-badge ' + (kind || 'ask'), kind === 'bad' ? '✕' : kind === 'good' ? '✓' : '?');
    node.appendChild(badge);
    badge.style.position = 'absolute';
    D.sfx(kind === 'bad' ? 'bonk' : kind === 'good' ? 'sparkle' : 'tick', 0.45);
    return actor(node, (a, age, vis) => {
      const box = ropeBox(rope);
      const p = D.toScreen({ x: box.x, y: box.y });
      const r = Math.max(30, box.r * D.cam.s + 14) * (o.scale || 1);
      const s = lerp(0.3, 1, ease.back(clamp(age / 0.35, 0, 1))) * (1 + Math.sin(age * 7) * 0.04) * lerp(0.6, 1, vis);
      node.style.width = node.style.height = r * 2 + 'px';
      node.style.opacity = vis;
      node.style.transform = `translate(${p.x - r}px, ${p.y - r}px) scale(${s})`;
      badge.style.left = r * 2 - 30 + 'px';
      badge.style.top = -16 + 'px';
    });
  };
  D.countdown = async (n, o) => {
    o = o || {};
    for (let i = n; i >= 1; i--) {
      const t = D.text(String(i), { y: o.y || 0.5, size: o.size || 130, anim: 'pop', sound: 'tick', wobble: false, rot: 0 });
      await wait(o.step || 0.7);
      t.out(0.15);
    }
  };
  // stopwatch pill (seconds, 2 decimals); call .stop() to freeze it
  D.timer = (o) => {
    o = o || {};
    const node = el('div', 'pd-timer', '0.00');
    const t0 = now();
    let stopped = null;
    const a = actor(node, (a, age, vis) => {
      const v = (stopped == null ? now() : stopped) - t0;
      node.textContent = '⏱ ' + v.toFixed(2) + 's';
      const x = W() * (o.x == null ? 0.5 : o.x) - node.offsetWidth / 2;
      const y = H() * (o.y == null ? 0.25 : o.y) - node.offsetHeight / 2;
      const pulse = stopped != null ? 1 + Math.max(0, 0.25 - (now() - stopped)) * 0.8 : 1;
      node.style.opacity = vis;
      node.style.transform = `translate(${x}px, ${y}px) scale(${lerp(0.5, 1, ease.back(clamp(age / 0.3, 0, 1))) * pulse})`;
    });
    a.stop = () => { stopped = now(); node.style.background = 'rgba(20, 150, 90, 0.92)'; };
    return a;
  };

  // ------------------------------------------------------------------ hand
  D.hand = null;
  function makeHand() {
    const node = el('div', 'pd-hand', HAND_SVG);
    const st = { x: W() * 0.75, y: H() * 1.1, from: null, to: null, t0: 0, dur: 0, press: -1, show: 0, showTo: 1, showT0: 0 };
    const a = actor(node, (a, age) => {
      const t = now();
      if (st.to) {
        const k = clamp((t - st.t0) / st.dur, 0, 1), e = ease.inOut(k);
        // slight arc so moves look like a real hand
        const arc = Math.sin(k * Math.PI) * Math.min(40, Math.hypot(st.to.x - st.from.x, st.to.y - st.from.y) * 0.18);
        st.x = lerp(st.from.x, st.to.x, e);
        st.y = lerp(st.from.y, st.to.y, e) - arc;
        if (k >= 1) st.to = null;
      }
      const vk = clamp((t - st.showT0) / 0.25, 0, 1);
      const vis = lerp(st.show, st.showTo, vk);
      let sc = 1, dy = 0;
      if (st.press >= 0) {
        const pk = (t - st.press) / 0.22;
        if (pk < 1) { const d = Math.sin(pk * Math.PI); sc = 1 - 0.14 * d; dy = 6 * d; }
      }
      const w = node.offsetWidth || 66, h = node.offsetHeight || 80;
      node.style.opacity = vis;
      node.style.transform = `translate(${st.x - w * HAND_TIP.x}px, ${st.y - h * HAND_TIP.y + dy}px) rotate(-14deg) scale(${sc})`;
      node.style.transformOrigin = `${HAND_TIP.x * 100}% ${HAND_TIP.y * 100}%`;
    });
    a.st = st;
    return a;
  }
  D.showHand = (on) => {
    if (!D.hand) D.hand = makeHand();
    const st = D.hand.st;
    const cur = lerp(st.show, st.showTo, clamp((now() - st.showT0) / 0.25, 0, 1));
    st.show = cur; st.showTo = on === false ? 0 : 1; st.showT0 = now();
  };
  // hand enters from the lower right corner
  D.handStart = () => { D.showHand(true); D.hand.st.x = W() * 0.8; D.hand.st.y = H() * 1.05; D.hand.st.to = null; };
  // move the fingertip to screen point p over dur seconds
  D.handTo = (p, dur) => {
    if (!D.hand) D.showHand(true);
    const st = D.hand.st;
    if (st.showTo === 0) D.showHand(true);
    st.from = { x: st.x, y: st.y }; st.to = { x: p.x, y: p.y }; st.t0 = now(); st.dur = dur == null ? 0.35 : dur;
    if (st.dur <= 0) { st.x = p.x; st.y = p.y; st.to = null; return Promise.resolve(); }
    return wait(st.dur);
  };
  D.handPress = (p) => {
    const st = D.hand.st;
    st.press = now();
    const onStage = STAGE && D.hand.node.parentNode === D.stageLayer;
    D.ripple(p || { x: st.x, y: st.y }, null, onStage ? { parent: D.stageLayer, scale: 0.6 } : null);
  };

  // ------------------------------------------------------------------ game helpers
  let G = null, S = null;
  D.game = () => G;

  // rope position in local page coordinates: {x, y} of its middle, r = rough radius
  function ropeLocal(rope) {
    const r = G.renderer, s = G.state;
    const rect = G.canvas.getBoundingClientRect(); // transformed by the camera: undo it
    const m = camTransform(D.cam);
    const left = (rect.left - m.tx) / m.s, top = (rect.top - m.ty) / m.s;
    const mid = r.arrowMid(rope, s);
    return { x: left + (r.ox || 0) + mid.x, y: top + mid.y };
  }
  function ropeBox(rope) {
    const r = G.renderer;
    const cs = r.layout.grid.cellSize;
    const p = ropeLocal(rope);
    const n = rope.cells.length;
    const rs = rope.cells.map(([rr, cc]) => r.cellCenter(rr, cc));
    let rad = cs * 0.6;
    const mid = G.renderer.arrowMid(rope, G.state);
    for (const q of rs) rad = Math.max(rad, Math.hypot(q.x - mid.x, q.y - mid.y) + cs * 0.55);
    return { x: p.x, y: p.y, r: n > 1 ? rad : cs * 0.7 };
  }
  D.ropeLocal = ropeLocal;
  D.ropeScreen = (rope) => D.toScreen(ropeLocal(rope));
  // local point of a holder / dock / board part
  D.partLocal = (part) => {
    const L = G.renderer.layout;
    const rect = G.canvas.getBoundingClientRect();
    const m = camTransform(D.cam);
    const left = (rect.left - m.tx) / m.s + (G.renderer.ox || 0), top = (rect.top - m.ty) / m.s;
    let b;
    if (part === 'board') b = L.board;
    else if (part === 'dock') {
      b = L.shelf && L.shelf.w ? L.shelf : null;
      if (!b) { const d = L.dockSlots || []; const xs = d.map((q) => q.x), ys = d.map((q) => q.y); b = { x: Math.min(...xs) - 20, y: Math.min(...ys) - 30, w: Math.max(...xs) - Math.min(...xs) + 40, h: 60 }; }
    }
    else if (part === 'boxes') { const rs = L.boxRects; b = { x: Math.min(...rs.map((q) => q.x)), y: Math.min(...rs.map((q) => q.y)), w: 0, h: 0 }; b.w = Math.max(...rs.map((q) => q.x + q.w)) - b.x; b.h = Math.max(...rs.map((q) => q.y + q.h)) - b.y; }
    if (!b) b = L.board;
    return { x: left + b.x + b.w / 2, y: top + b.y + b.h / 2, w: b.w, h: b.h };
  };

  D.busy = () => {
    const s = G.state;
    return s.flyingRopes.length > 0 || s.activeBoxes.some((b) => b && (b.completeTimer >= 0 || b.leaving)) || s.arrows.some((a) => a.bonk);
  };
  D.settled = async (max) => {
    const t0 = now();
    while (D.busy() && now() - t0 < (max || 6)) await wait(1 / 60);
  };
  D.isFree = (a) => !a.removing && !G.findBlocker(a) && !(G.partnerOf(a) && G.findBlocker(G.partnerOf(a)));
  D.ropes = () => G.state.arrows.filter((a) => !a.removing);
  D.freeRopes = () => D.ropes().filter(D.isFree);
  D.rope = (id) => G.state.arrows.find((a) => a.id === id);
  D.wouldGo = (a) => (G.findOpenBoxIndex(G.liveColor(a)) !== -1 ? 'box' : 'dock');

  // solver plan from the current (settled) board: array of rope ids
  D.plan = () => {
    const snap = G.solverSnapshot();
    if (!snap) return null;
    const res = S.solve(snap.model, snap.st, { budget: 400000 });
    if (!res.solved) return null;
    return res.path.map((i) => snap.model.ids[i]);
  };

  // instantly play moves (no animation, no sound): used to set up a mid-game board
  D.fastForward = (ids) => {
    const mute = D.muteLog; D.muteLog = true;
    for (const id of ids) {
      const a = D.rope(id);
      if (!a || a.removing) continue;
      G.onArrowTap(a);
      let k = 0;
      while (D.busy() && k++ < 600) G.update(0.05);
    }
    D.muteLog = mute;
    G.state.toast = null;
    if (G.fx && G.fx.clear) G.fx.clear();
    if (global.UiFx && global.UiFx.clear) global.UiFx.clear();
    document.querySelectorAll('.fly-coin').forEach((e) => e.remove());
    G.renderer.render(G.state, performance.now());
  };

  /*
   * Tap a rope with the hand: move there, press, the game takes the tap.
   * o: { move: seconds of hand travel, hold: pause before press }
   */
  D.tap = async (rope, o) => {
    o = o || {};
    const target = () => D.ropeScreen(rope);
    await D.handTo(target(), o.move == null ? 0.32 : o.move);
    if (o.hold) await wait(o.hold);
    const p = target();
    D.hand.st.x = p.x; D.hand.st.y = p.y;
    D.handPress(p);
    await wait(0.06);
    if (o.cut) G.cutArrow(rope); else G.onArrowTap(rope);
    await wait(o.after == null ? 0.05 : o.after);
  };

  /*
   * Play the solver's plan from here: n moves (Infinity = to the end).
   * o: { gap: seconds between taps, move: hand travel, hand: false to tap without the hand,
   *      speed: game time scale while playing, onMove(i, rope) }
   */
  D.playPlan = async (n, o) => {
    o = o || {};
    await D.settled();
    let plan = D.plan() || [];
    let done = 0;
    const tStart = now();
    if (o.speed) G.timeScale = o.speed;
    while (done < (n == null ? Infinity : n) && G.state.status === 'playing') {
      if (o.maxTime && now() - tStart > o.maxTime) break;
      if (o.leave != null && D.ropes().length <= o.leave) break;
      if (!plan.length) { await D.settled(); plan = D.plan() || []; if (!plan.length) break; }
      const id = plan[0];
      const a = D.rope(id);
      if (!a || a.removing) { plan.shift(); continue; }
      // never let the real game disagree with the solver: wait until the rope is free and would go
      // where the plan expects (a holder that is still filling / leaving can change that)
      const t0 = now();
      while ((D.busy() && (D.wouldGo(a) !== 'box' || !D.isFree(a) || G.state.activeBoxes.some((b) => b && (b.completeTimer >= 0 || b.leaving)))) && now() - t0 < 4) await wait(1 / 60);
      if (!D.isFree(a)) { await D.settled(); plan = D.plan() || []; continue; }
      plan.shift();
      if (o.onMove) await o.onMove(done, a);
      if (o.hand === false) { G.onArrowTap(a); D.ripple(D.ropeScreen(a), 'rgba(255,255,255,0.8)'); }
      else await D.tap(a, { move: o.move, after: 0 });
      done++;
      if (o.gap) await wait(o.gap);
    }
    if (o.speed) G.timeScale = 1;
    return done;
  };

  // tap a page element (a button) with the hand, then click it for real
  D.tapEl = async (target, o) => {
    o = o || {};
    const node = typeof target === 'string' ? document.querySelector(target) : target;
    const r = node.getBoundingClientRect(); // already on-screen coordinates (camera included)
    const p = { x: r.left + r.width * (o.fx == null ? 0.55 : o.fx), y: r.top + r.height * (o.fy == null ? 0.6 : o.fy) };
    await D.handTo(p, o.move == null ? 0.4 : o.move);
    if (o.hold) await wait(o.hold);
    D.handPress(p);
    await wait(0.06);
    node.click();
    await wait(o.after == null ? 0.1 : o.after);
  };
  D.booster = (key) => '.booster-tray .booster[data-booster="' + key + '"]';
  // ropes that look free but are blocked, the most convincing first (long run before the blocker)
  D.blockedRopes = () => D.ropes().filter((a) => !D.isFree(a))
    .map((a) => ({ a, b: G.findBlocker(a) })).filter((x) => x.b && x.b.arrow && x.b.arrow !== x.a)
    .sort((x, y) => y.b.steps - x.b.steps).map((x) => x.a);
  D.colorName = (c) => ({ mint: 'GREEN', pink: 'PINK', purple: 'PURPLE', orange: 'ORANGE', blue: 'BLUE', yellow: 'YELLOW' }[c] || String(c).toUpperCase());

  // start a level the way a player sees it (banner and all), without the transition wipe
  D.level = async (n, o) => {
    o = o || {};
    D.muteLog = true;
    await G.startLevel(n);
    document.querySelectorAll('.overlay.open').forEach((x) => x.classList.remove('open'));
    G.unlockQueue = [];
    const s = G.state;
    s.startBoostOffered = true;
    if (o.reveal) s.arrows.forEach((a) => { a.hidden = false; a.revealAnim = 0; });
    if (o.banner === false) document.getElementById('levelBanner').classList.remove('show');
    G.renderer.render(s, performance.now());
    D.muteLog = false;
    if (o.banner !== false) D.sfx('popup', 0.35);
    return s;
  };
  D.hideBanner = () => document.getElementById('levelBanner').classList.remove('show');

  // ------------------------------------------------------------------ end card
  function cloneLogo(suffix) {
    suffix = suffix || '_pd';
    const src = document.querySelector('.logo-wrap .logo-svg');
    if (!src) return '';
    let html = src.outerHTML;
    const ids = Array.from(src.querySelectorAll('[id]')).map((e) => e.id);
    for (const id of ids) {
      const re = new RegExp('(id="|url\\(#|href="#)' + id.replace(/[-]/g, '\\-') + '(?=["\\)])', 'g');
      html = html.replace(re, '$1' + id + suffix);
    }
    return html;
  }
  D.endCard = async (o) => {
    o = o || {};
    D.showHand(false);
    const node = el('div', 'pd-end');
    const spools = `<div class="spools">
        <svg viewBox="0 0 80 104" style="color:#FF4D6D"><use href="#i-spool3d"/></svg>
        <svg viewBox="0 0 80 104" style="color:#2ED8A3"><use href="#i-spool3d"/></svg>
        <svg viewBox="0 0 80 104" style="color:#FFC531"><use href="#i-spool3d"/></svg>
      </div>`;
    const store = `<div class="store">${BADGE.ok ? '<div class="badge-panel"><img src="' + BADGE.src + '" alt="Get it on Google Play"></div>' : ''}<div class="search">Search &ldquo;Tug &amp; Spool&rdquo;</div></div>`;
    // 16:9: icon + logo on the left, button + store line on the right
    if (STAGE) node.innerHTML = `
      <div class="rays"></div>
      <div class="inner land">
        <div class="colA">${spools}<img class="icon" src="/store/icon/play-store-512.png" alt=""><div class="logo">${cloneLogo('_pe')}</div>
          <div class="sub">${markup(o.sub || 'Pull the rope. Reveal the picture.')}</div></div>
        <div class="colB"><div class="cta">${o.cta || 'PLAY FREE'}</div>${store}</div>
      </div>`;
    else node.innerHTML = `
      <div class="rays"></div>
      <div class="inner">
      <div class="spools">
        <svg viewBox="0 0 80 104" style="color:#FF4D6D"><use href="#i-spool3d"/></svg>
        <svg viewBox="0 0 80 104" style="color:#2ED8A3"><use href="#i-spool3d"/></svg>
        <svg viewBox="0 0 80 104" style="color:#FFC531"><use href="#i-spool3d"/></svg>
      </div>
      <img class="icon" src="/store/icon/play-store-512.png" alt="">
      <div class="logo">${cloneLogo()}</div>
      <div class="sub">${markup(o.sub || 'Pull the rope. Reveal the picture.')}</div>
      <div class="cta">${o.cta || 'PLAY FREE'}</div>
      <div class="store">${BADGE.ok ? '<div class="badge-panel"><img src="' + BADGE.src + '" alt="Get it on Google Play"></div>' : ''}<div class="search">Search &ldquo;Tug &amp; Spool&rdquo;</div></div>
      </div>`;
    node.style.inset = '0';
    if (STAGE) node.style.width = SW() + 'px', node.style.height = SH() + 'px';
    const parts = ['.spools', '.icon', '.logo', '.sub', '.cta', '.store'].map((q) => node.querySelector(q));
    const rays = node.querySelector('.rays');
    D.sfx('popup', 0.6);
    const card = actor(node, (a, age, vis) => {
      node.style.transform = 'none';
      node.style.opacity = clamp(age / 0.3, 0, 1) * vis;
      rays.style.transform = `rotate(${age * 14}deg)`;
      parts.forEach((p, i) => {
        const k = clamp((age - 0.12 - i * 0.12) / 0.45, 0, 1);
        let s = lerp(0.2, 1, ease.back(k));
        if (i === 4 && age > 1.3) s *= 1 + Math.sin((age - 1.3) * 6.5) * 0.045;
        if (i === 1) s *= 1 + Math.sin(age * 2.2) * 0.015;
        p.style.opacity = clamp(k * 2, 0, 1);
        // the store badge may not be altered: it only fades in
        p.style.transform = i === 5 ? 'none' : `translateY(${(1 - ease.out(k)) * 30}px) scale(${s})`;
      });
    }, { parent: STAGE ? D.stageLayer : null });
    setTimeout(() => D.sfx('sparkle', 0.5), 700);
    if (global.UiFx && global.UiFx.confettiCannons && o.confetti !== false) setTimeout(() => {}, 0);
    if (o.tapCta !== false) {
      await wait(1.5);
      const r = parts[4].getBoundingClientRect();
      const p = { x: r.left + r.width * 0.9, y: r.top + r.height * 0.3 };
      D.showHand(true);
      // the hand comes in from the side at button height and leaves again: it must never cover the
      // Google Play badge below the button (badge rules: nothing may obscure it)
      const AW = STAGE ? SW() : W();
      D.hand.st.x = AW * 1.15; D.hand.st.y = p.y - 10;
      (STAGE ? D.stageLayer : D.layer).appendChild(D.hand.node); // above the card
      await D.handTo(p, 0.45);
      D.handPress(p);
      D.sfx('button', 0.6);
      await wait(0.35);
      await D.handTo({ x: AW * 1.2, y: p.y - 30 }, 0.4);
    }
    return card;
  };

  // ------------------------------------------------------------------ boot
  D.ready = async () => {
    for (let i = 0; i < 4000 && !(global.arrowBoxGame && global.arrowBoxGame.levelsLoaded !== undefined); i++) await wait(0.05);
    G = global.arrowBoxGame;
    S = global.ArrowSolver;
    await G.levelsReady;
    await document.fonts.ready;
    for (let i = 0; i < 400 && document.getElementById('boot'); i++) await wait(0.05);
    // the end card replaces the win popup (the picture reveal on the board still plays)
    G.showWin = function () {};
    // crisper board: the game caps the canvas at 2x; videos zoom in, so render at 3x
    const R = G.renderer, orig = R.resize.bind(R);
    R.resize = function () {
      const tr = document.body.style.transform;
      document.body.style.transform = '';
      orig();
      document.body.style.transform = tr;
      const dpr = 3;
      this.dpr = dpr;
      this.canvas.width = Math.floor(this.fullWidth * dpr);
      this.canvas.height = Math.floor(this.height * dpr);
    };
    // every sound the game plays goes into the log (the video's audio is mixed from it)
    const snd = G.sound;
    snd.play = function (name, volume) { if (!D.muteLog && snd.sfxEnabled) D.sfx(name, volume); };
    snd.setMuted(true);
    D.cam.x = W() / 2; D.cam.y = H() / 2;
    // official badge, if the owner added it (Google's artwork only, never redrawn)
    await new Promise((ok) => {
      const img = new Image();
      img.onload = () => { BADGE.ok = true; ok(); };
      img.onerror = () => ok();
      img.src = BADGE.src;
    });
    D.layer = el('div');
    D.layer.id = 'pdLayer';
    const st = el('style', null, CSS + '#dbgBtn, #dbgPanel, .dbg-btn { display: none !important; } html { background: #0E2B66; }');
    document.head.appendChild(st);
    document.documentElement.appendChild(D.layer);
    document.body.classList.add('no-rewarded');
    if (STAGE) {
      const sd = STAGE.document;
      sd.head.appendChild(el('style', null, CSS + STAGE_CSS));
      D.stageLayer = sd.getElementById('pdStage');
      // the game's SVG symbols (spools in the end card use <use href="#i-spool3d">)
      const sprites = sd.getElementById('sprites');
      document.querySelectorAll('svg').forEach((svg) => { if (svg.querySelector('symbol')) sprites.insertAdjacentHTML('beforeend', svg.outerHTML); });
      await sd.fonts.load('700 30px Fredoka');
      if (!D.brandLines) D.brandLines = ['*100* hand-made levels', 'A picture in *every* level', '*Free* to play'];
      D.brand = brandPanel();
    }
    requestAnimationFrame(tick);
    return G;
  };
  D.recording = false;
  D.startRecording = (track) => {
    D.t0 = now(); D.audio.length = 0; D.music.length = 0; D.recording = true;
    if (D.brand) D.brand.born = now(); // feature lines start from the first frame
    D.setMusic(track === undefined ? 'game' : track);
  };
  // let the set-up board settle (screen fade-in, banner) before the first recorded frame
  D.rec = async (track) => { D.hideBanner(); await wait(0.8); D.startRecording(track); };
  // replay the level banner ("LEVEL n / What will it be?") on camera
  D.banner = () => { G.state.bannerShown = false; G.showLevelBanner(); };
  D.stopRecording = () => { D.recording = false; D.duration = now() - D.t0; };

  // ------------------------------------------------------------------ montage helpers
  // white flash + whoosh, then skip ahead (instantly) until only `left` ropes remain
  D.jumpCut = async (left, o) => {
    o = o || {};
    await D.settled();
    D.flash('#fff', 0.28);
    D.sfx('whoosh', 0.5);
    let plan = D.plan() || [];
    const skip = [];
    let remaining = D.ropes().length;
    for (const id of plan) { if (remaining <= left) break; skip.push(id); remaining--; }
    D.fastForward(skip);
    if (o.label) { const p = D.pill(o.label, { y: o.y || 0.27 }); setTimeout(() => p.out(), 900); }
    await wait(0.05);
  };
  // play to the win (with optional jump cut when the board is big) and wait for the picture reveal
  D.finish = async (o) => {
    o = o || {};
    await D.playPlan(Infinity, o);
    for (let i = 0; i < 400 && G.state.status === 'playing'; i++) await wait(0.02);
    return G.state.status === 'won';
  };

  D.stage = !!STAGE;
  global.PromoDirector = D;
})(window);
