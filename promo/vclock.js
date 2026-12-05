/*
 * Virtual clock for frame-by-frame video capture (tools/makePromo.mjs injects this before any page
 * script runs, only on index.html?promo=...).
 *
 * Time stands still until the driver calls `__vclock.step(ms)`: that advances performance.now() /
 * Date.now(), fires due setTimeout / setInterval callbacks in order, runs requestAnimationFrame
 * callbacks once, and seeks every CSS / Web animation to the new time. So every captured frame is
 * exactly 1/fps apart no matter how slow the capture is: perfectly smooth video.
 */
(function () {
  'use strict';
  if (!/[?&]promo=/.test(location.search)) return;

  // the game inside the 16:9 stage (promo/stage.html): share the stage page's clock, so one step
  // moves both pages together
  let P = null;
  try { if (window.parent !== window && window.parent.__vclock) P = window.parent.__vclock; } catch (_) {}
  if (P) {
    window.setTimeout = function (fn, ms) { return P._add(fn, ms, Array.prototype.slice.call(arguments, 2), false); };
    window.setInterval = function (fn, ms) { return P._add(fn, ms, Array.prototype.slice.call(arguments, 2), true); };
    window.clearTimeout = window.clearInterval = (id) => P._clear(id);
    window.requestAnimationFrame = (fn) => P._raf(fn);
    window.cancelAnimationFrame = (id) => P._cancelRaf(id);
    performance.now = () => P.now;
    Date.now = () => P.dateBase + P.now;
    P._docs.push(document);
    window.__vclock = P;
    return;
  }

  const realSetTimeout = window.setTimeout.bind(window);
  const mc = new MessageChannel();
  const tickQ = [];
  mc.port1.onmessage = () => { const f = tickQ.shift(); if (f) f(); };
  // a real macrotask boundary: lets every pending promise continuation run
  const flush = () => new Promise((r) => { tickQ.push(r); mc.port2.postMessage(0); });

  const dateBase = Date.now();
  let now = 0;            // virtual ms since page start
  let seq = 0;
  const timers = new Map();
  let rafs = new Map();
  let rafSeq = 0;

  function addTimer(fn, ms, args, repeat) {
    const id = ++seq;
    if (repeat) { const every = Math.max(4, +ms || 0); timers.set(id, { at: now + every, fn, args, every, seq: id }); }
    else timers.set(id, { at: now + Math.max(0, +ms || 0), fn, args, seq: id });
    return id;
  }
  const addRaf = (fn) => { const id = ++rafSeq; rafs.set(id, fn); return id; };
  window.setTimeout = function (fn, ms) { return addTimer(fn, ms, Array.prototype.slice.call(arguments, 2), false); };
  window.setInterval = function (fn, ms) { return addTimer(fn, ms, Array.prototype.slice.call(arguments, 2), true); };
  window.clearTimeout = window.clearInterval = (id) => { timers.delete(id); };
  window.requestAnimationFrame = addRaf;
  window.cancelAnimationFrame = (id) => { rafs.delete(id); };
  performance.now = () => now;
  Date.now = () => dateBase + now;

  // ---- animations: CSS animations / transitions / element.animate() follow the virtual clock
  const starts = new WeakMap();
  const docs = [document]; // + the game frame's document on the 16:9 stage
  function allAnimations() {
    const out = [];
    for (let i = docs.length - 1; i >= 0; i--) {
      const d = docs[i];
      if (i && !d.defaultView) { docs.splice(i, 1); continue; } // that frame navigated away
      try { out.push(...d.getAnimations()); } catch (_) {}
    }
    return out;
  }
  function seekAnimations() {
    for (const a of allAnimations()) {
      let st = starts.get(a);
      if (st === undefined) {
        // first seen this frame: count it as started now (at most one frame early/late);
        // one the page paused itself stays as it is
        if (a.playState === 'paused') { starts.set(a, null); continue; }
        st = now;
        starts.set(a, st);
      }
      if (st === null || a.playState === 'finished') continue;
      const target = (now - st) * (a.playbackRate || 1);
      const tm = a.effect ? a.effect.getComputedTiming() : null;
      const end = tm ? tm.endTime : Infinity;
      if (isFinite(end) && target >= end) {
        try { a.finish(); } catch (_) { a.cancel(); }
      } else {
        a.pause();
        a.currentTime = target;
      }
    }
  }

  async function runTimersUntil(target) {
    for (let guard = 0; guard < 5000; guard++) {
      let next = null;
      for (const t of timers.values()) if (t.at <= target && (!next || t.at < next.at || (t.at === next.at && t.seq < next.seq))) next = t;
      if (!next) break;
      now = Math.max(now, next.at);
      if (next.every) next.at += next.every;
      else timers.delete(next.seq);
      try { typeof next.fn === 'function' && next.fn.apply(window, next.args); } catch (e) { console.error(e); }
      await flush();
    }
    now = target;
  }

  window.__vclock = {
    get now() { return now; },
    // advance by ms, firing timers, one animation frame, and seeking animations
    async step(ms) {
      await runTimersUntil(now + ms);
      const list = rafs;
      rafs = new Map();
      for (const fn of list.values()) { try { fn(now); } catch (e) { console.error(e); } }
      await flush();
      seekAnimations();
      return now;
    },
    // fast-forward without capturing (boot, setup); still one rAF per chunk
    async skip(ms, chunk) {
      chunk = chunk || 50;
      for (let t = 0; t < ms; t += chunk) await this.step(Math.min(chunk, ms - t));
      return now;
    },
    realSetTimeout,
    dateBase,
    // used by a child frame (vclock.js in the stage's game iframe)
    _add: addTimer,
    _clear: (id) => { timers.delete(id); },
    _raf: addRaf,
    _cancelRaf: (id) => { rafs.delete(id); },
    _docs: docs
  };
})();
