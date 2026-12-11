// Ad log: what the ad network really does, on the phone, in release builds too.
//
// HSCore.Ads swallows ad errors in release builds (a failed start-up or load just means "no ad"), so
// this file records them without changing HSCore: it wraps the app's ad plugin (LevelPlay:
// Capacitor.Plugins.HSAdsIronSource) and logs every call with its result or error message, plus the
// consent state HSCore hands to the network and each rewarded request from the game.
//
// See it: Settings, tap the title ribbon (SETTINGS / PAUSED) 5 times -> "AD LOG" panel (Copy / Clear).
// Every line also goes to console.info with the tag [TugAds] (logcat: capacitor.config.json
// loggingBehavior "production" forwards the console in release builds; filter on "TugAds").
//
//   AdLog.add(text)   add a line      AdLog.lines()   all lines      AdLog.open()   show the panel
(function (global) {
  'use strict';

  const MAX = 300;
  const buf = [];
  const t0 = Date.now();
  const HS = global.HSCore || null;

  function stamp() {
    const s = (Date.now() - t0) / 1000;
    return '+' + s.toFixed(1) + 's';
  }
  function short(v) {
    if (v === undefined) return 'undefined';
    if (v instanceof Error) return 'Error: ' + v.message;
    if (v && typeof v === 'object' && v.message && !Array.isArray(v)) return 'Error: ' + v.message + (v.code ? ' (' + v.code + ')' : '');
    try {
      const j = JSON.stringify(v);
      return j && j.length > 400 ? j.slice(0, 400) + '…' : j;
    } catch (_) { return String(v); }
  }
  function add(text) {
    const line = stamp() + ' ' + text;
    buf.push(line);
    if (buf.length > MAX) buf.shift();
    try { console.info('[TugAds] ' + text); } catch (_) {}
    if (panel && panel.classList.contains('open')) render();
  }

  // ---- wrap the native ad plugin (all calls HSCore makes go through Capacitor.Plugins[name]) ----
  const PLUGIN = { yodo1: 'HSAdsYodo1', applovin: 'HSAdsAppLovin', ironsource: 'HSAdsIronSource' };
  const METHODS = ['initialize', 'load', 'show', 'showBanner', 'hideBanner', 'showPrivacyOptions', 'openDebugger'];

  function wrapPlugin() {
    const cap = global.Capacitor;
    const cfg = (HS && HS.config && HS.config.ads) || {};
    const provider = String(cfg.provider || 'admob').toLowerCase();
    const name = PLUGIN[provider];
    add('platform ' + (HS && HS.Platform ? HS.Platform.name : '?') + ', native ' + !!(cap && cap.isNativePlatform && cap.isNativePlatform()) +
      ', ads.provider ' + provider);
    if (!name) { add('no HSCore ad plugin for provider "' + provider + '" (nothing to wrap)'); return; }
    const plugins = cap && cap.Plugins;
    const orig = plugins && plugins[name];
    if (!orig) {
      const native = !!(cap && cap.isNativePlatform && cap.isNativePlatform());
      add(native ? 'plugin ' + name + ' NOT FOUND in Capacitor.Plugins (not installed / not synced?)'
        : 'browser: no native ad plugin (dev builds show simulated ads)');
      return;
    }
    const wrap = {};
    METHODS.forEach((m) => {
      if (typeof orig[m] !== 'function') return;
      wrap[m] = function (opts) {
        add(name + '.' + m + '(' + (opts === undefined ? '' : short(opts)) + ')');
        let p;
        try { p = orig[m].apply(orig, arguments); } catch (e) { add('  ' + m + ' threw: ' + short(e)); throw e; }
        return Promise.resolve(p).then(
          (r) => { add('  ' + m + ' -> ' + short(r)); return r; },
          (e) => { add('  ' + m + ' FAILED: ' + short(e)); throw e; }
        );
      };
    });
    // events pass straight through, with a log line each
    wrap.addListener = function (ev, fn) {
      add(name + '.addListener(' + ev + ')');
      return orig.addListener(ev, function (d) { add('event ' + ev + ': ' + short(d)); return fn(d); });
    };
    if (typeof orig.removeAllListeners === 'function') wrap.removeAllListeners = function () { return orig.removeAllListeners(); };
    try { plugins[name] = wrap; } catch (_) {}
    if (plugins[name] !== wrap) {
      try { Object.defineProperty(plugins, name, { value: wrap, configurable: true, writable: true }); } catch (_) {}
    }
    add(plugins[name] === wrap ? 'logging ' + name + ' calls' : 'could not wrap ' + name + ' (calls not logged)');
  }

  // ---- consent: when ads are allowed and with which flags ----
  function watchPrivacy() {
    const Pv = HS && HS.Privacy;
    if (!Pv || !Pv.whenAdsAllowed) { add('no HSCore.Privacy'); return; }
    add('waiting for privacy flow (terms / consent)…');
    Promise.resolve(Pv.whenAdsAllowed()).then((ok) => {
      add('privacy done: ads allowed = ' + ok + ', regulated (GDPR) = ' + (Pv.regulated ? Pv.regulated() : '?'));
      if (Pv.mediationOptions) add('flags for the network: ' + short(Pv.mediationOptions()));
      if (HS.Ads && HS.Ads.network) add('HSCore.Ads.network() = ' + HS.Ads.network());
    }, (e) => add('privacy flow FAILED: ' + short(e)));
  }

  // ---- the game's requests (assets/js/platform.js) ----
  function watchGame() {
    const P = global.Platform;
    if (!P) return;
    const rewarded = P.rewarded.bind(P);
    P.rewarded = function (placement) {
      add('game: rewarded "' + placement + '" (left today: ' + (P.rewardedLeft ? P.rewardedLeft(placement) : '?') + ', ad busy: ' + (P.adBusy ? P.adBusy() : '?') + ')');
      return rewarded(placement).then((ok) => { add('game: rewarded "' + placement + '" -> ' + (ok ? 'REWARD' : 'no reward')); return ok; });
    };
    const inter = P.commercialBreak.bind(P);
    P.commercialBreak = function (level) {
      add('game: interstitial check at level ' + level);
      return inter(level);
    };
    if (HS && HS.Ads && HS.Ads.onBanner) HS.Ads.onBanner((h, pos) => add('banner height ' + h + ' (' + pos + ')'));
  }

  // ---- panel ----
  let panel = null, pre = null;
  function render() { if (pre) { pre.textContent = buf.join('\n'); pre.scrollTop = pre.scrollHeight; } }
  function build() {
    panel = document.createElement('div');
    panel.id = 'adLogPanel';
    panel.innerHTML =
      '<div class="adlog-card"><div class="adlog-head"><b>AD LOG</b>' +
      '<button type="button" data-a="copy">Copy</button><button type="button" data-a="clear">Clear</button>' +
      '<button type="button" data-a="close">Close</button></div><pre class="scroll-y"></pre></div>';
    pre = panel.querySelector('pre');
    panel.addEventListener('click', (e) => {
      const a = e.target && e.target.dataset && e.target.dataset.a;
      if (a === 'close') panel.classList.remove('open');
      else if (a === 'clear') { buf.length = 0; render(); }
      else if (a === 'copy') {
        const text = buf.join('\n');
        const done = () => { e.target.textContent = 'Copied'; setTimeout(() => { e.target.textContent = 'Copy'; }, 1200); };
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, () => fallbackCopy(text, done));
        else fallbackCopy(text, done);
      }
    });
    document.body.appendChild(panel);
  }
  function fallbackCopy(text, done) {
    const ta = document.createElement('textarea');
    ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); done(); } catch (_) {}
    ta.remove();
  }
  function open() {
    if (!panel) build();
    panel.classList.add('open');
    render();
  }

  // 5 taps on the Settings title ribbon within 3 s
  function bindSecretTap() {
    const el = document.getElementById('settingsTitle');
    if (!el) return;
    let taps = [];
    el.addEventListener('click', () => {
      const now = Date.now();
      taps = taps.filter((t) => now - t < 3000);
      taps.push(now);
      if (taps.length >= 5) { taps = []; open(); }
    });
  }

  global.AdLog = { add, lines: () => buf.slice(), open };

  try { wrapPlugin(); } catch (e) { add('wrap failed: ' + short(e)); }
  try { watchPrivacy(); } catch (e) { add('privacy watch failed: ' + short(e)); }
  try { watchGame(); } catch (e) { add('game watch failed: ' + short(e)); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bindSecretTap);
  else bindSecretTap();
  global.addEventListener('error', (e) => add('JS error: ' + (e.message || e.error)));
  global.addEventListener('unhandledrejection', (e) => add('unhandled rejection: ' + short(e.reason)));
})(window);
