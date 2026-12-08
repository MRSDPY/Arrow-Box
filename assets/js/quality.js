// Quality tier: lighter effects on weak phones, in the store app only.
//
//   Quality.tier      'high' | 'low'
//   Quality.low       true on the low tier
//   Quality.app       true in the store app (Android / iOS build); portal and dev builds: false
//   Quality.sample(ms, busy)  the game loop reports frame times; a phone that stays slow drops to low
//   Quality.onChange(fn)      fn(tier) when the tier changes
//
// Owner rule (2026-12-08): web portal builds (Poki, Playgama, CrazyGames) and dev builds always keep
// full quality. Only the app picks a tier: low when the phone reports little memory or few CPU
// cores, or when it measures slow frames while ropes are moving (two slow sessions: kept for later
// launches in localStorage 'tugspool_quality'). Dev builds can test it with ?quality=low (or =high).
(function (global) {
  'use strict';

  const BUILD = global.HSCORE_BUILD || { platform: 'dev', release: false };
  const platform = BUILD.platform || 'dev';
  const KEY = 'tugspool_quality';
  const listeners = [];

  let forced = null;
  if (!BUILD.release) {
    try {
      const q = new URLSearchParams(global.location.search).get('quality');
      if (q === 'low' || q === 'high') forced = q;
    } catch (_) {}
  }
  // the app, or a dev page that asks to behave like it
  const app = platform === 'android' || platform === 'ios' || forced !== null;

  function detect() {
    if (forced) return forced;
    if (!app) return 'high';
    try {
      const kept = localStorage.getItem(KEY);
      if (kept === 'low') return kept;
    } catch (_) {}
    const mem = navigator.deviceMemory; // GB, rounded down to a power of two (Chrome / Android WebView)
    const cores = navigator.hardwareConcurrency;
    if ((mem && mem < 4) || (cores && cores <= 4)) return 'low';
    return 'high';
  }

  // Slow-phone check: only frames where something moves on the board count (idle frames are skipped
  // on purpose, see ArrowBoxGame.boardNeedsDraw). Long gaps (app in the background, an ad, a screen
  // change) are ignored. After 240 moving frames the median decides: slower than ~33 fps -> low.
  const SAMPLES = 240;
  const SLOW_MS = 30;
  let samples = [];
  let decided = false;

  const Quality = {
    tier: detect(),
    get low() { return this.tier === 'low'; },
    app,
    forced: !!forced,

    set(tier, keep) {
      if (tier !== 'low' && tier !== 'high') return;
      if (keep && app && !forced) { try { localStorage.setItem(KEY, tier); } catch (_) {} }
      if (tier === this.tier) return;
      this.tier = tier;
      apply();
      listeners.forEach((fn) => { try { fn(tier); } catch (_) {} });
    },

    onChange(fn) { listeners.push(fn); },

    sample(ms) {
      if (decided || !app || forced || this.tier === 'low') return;
      if (!(ms > 0) || ms > 120) return;
      samples.push(ms);
      if (samples.length < SAMPLES) return;
      decided = true;
      const sorted = samples.slice().sort((a, b) => a - b);
      const median = sorted[sorted.length >> 1];
      samples = [];
      this.median = median;
      // One slow session switches this session to low. It is kept for later launches only when a
      // second session is slow too, so one busy moment (an update installing in the background, a
      // hot phone) never leaves a fast phone on low for good. A smooth session clears the first mark.
      let kept = null;
      try { kept = localStorage.getItem(KEY); } catch (_) {}
      if (median > SLOW_MS) {
        try { localStorage.setItem(KEY, kept === 'slow1' ? 'low' : 'slow1'); } catch (_) {}
        this.set('low', false);
      } else if (kept === 'slow1') {
        try { localStorage.removeItem(KEY); } catch (_) {}
      }
    }
  };

  // body.q-low switches the CSS extras off (see "LOW QUALITY" in index.html)
  function apply() {
    const b = document.body;
    if (b) b.classList.toggle('q-low', Quality.tier === 'low');
  }
  if (document.body) apply();
  else document.addEventListener('DOMContentLoaded', apply);

  global.Quality = Quality;
})(window);
