// Platform adapter: the one place the game talks to portals, stores and ads.
//
// Built on HSCore (HSCore/js/hscore.js + platform.js + ads.js, configured in hscore.config.js):
//   HSCore.Platform  Poki / Playgama / Android / dev: SDK init, loading + gameplay events
//   HSCore.Ads       rewarded + interstitial + banner: Poki, Playgama, Unity LevelPlay (Android app), simulated ad in dev
// HSCore has no CrazyGames support, so this file starts the CrazyGames SDK itself and plugs it
// into HSCore.AdBridge: every ad, on every platform, still goes through HSCore.Ads (one set of
// daily caps, pacing and busy checks).
//
// Game-facing API (window.Platform):
//   init(), loadingFinished(), gameplayStart(), gameplayStop(), happyTime(),
//   levelStarted/Completed/Failed(n),
//   commercialBreak(level) -> Promise           interstitial when HSCore's pacing allows it
//   rewarded(placement)   -> Promise<boolean>   true = the player earned the reward
//   rewardedLeft(placement), hasRewarded(), onMute(fn)
//   haptic(kind), setHaptics(on)                    vibration (tap | bump | heavy | success | warning | error)
//   track(name, params), levelStart/levelEnd, earnCoins/spendCoins, screen(name),
//   tutorialBegin/Complete, reportError(err, where)   analytics + crash reports (HSCore)
(function (global) {
  'use strict';

  const HS = global.HSCore || null;
  const listeners = { mute: [] };
  const emitMute = (m) => listeners.mute.forEach((fn) => { try { fn(m); } catch (_) {} });

  // Text for HSCore's ad cover ("Loading ad…", "Ad break") and the simulated dev ad.
  const TEXT = {
    adTag: 'AD',
    adLoading: 'Loading ad…',
    adBreakTitle: 'Ad break',
    adBreak: 'Your game continues right after this short ad.',
    adPlaying: 'Your reward is on its way…'
  };

  function cg() { return global.CrazyGames && global.CrazyGames.SDK ? global.CrazyGames.SDK : null; }
  function pgBridge() { return global.bridge && global.bridge.platform ? global.bridge : null; }

  // CrazyGames -> HSCore.AdBridge (HSCore.Ads uses an AdBridge before AdMob or the mock ad)
  function crazyGamesBridge(sdk) {
    const request = (type) => new Promise((resolve) => {
      let done = false;
      const finish = (v) => { if (!done) { done = true; resolve(v); } };
      try {
        sdk.ad.requestAd(type, {
          adStarted: () => emitMute(true),
          adFinished: () => { emitMute(false); finish(true); },
          // e.g. { code: 'adCooldown' | 'adblock' | 'unfilled' | 'other' }: logged so the CrazyGames preview shows why
          adError: (err) => { console.warn('[CrazyGames ad] ' + type + ' error', err); emitMute(false); finish(false); }
        });
      } catch (e) { console.warn('[CrazyGames ad] ' + type + ' request failed', e); finish(false); }
    });
    return {
      showRewarded: () => request('rewarded'),
      showInterstitial: () => request('midgame').then(() => undefined)
    };
  }

  const Platform = {
    name: 'web',
    ready: false,
    inGameplay: false,

    async init() {
      if (!HS || !HS.Platform) { this.ready = true; return this.name; }
      this.name = HS.Platform.name; // dev | poki | playgama | crazygames | android
      if (this.name === 'crazygames' && cg()) {
        try {
          await cg().init();
          HS.AdBridge = crazyGamesBridge(cg());
        } catch (e) {
          console.warn('CrazyGames SDK init failed, continuing without it', e);
        }
      }
      await new Promise((resolve) => HS.Platform.whenReady(resolve));
      if (HS.Ads) {
        HS.Ads.setHooks({
          onStart: () => emitMute(true),
          onEnd: () => emitMute(false),
          t: (k) => TEXT[k] || k
        });
      }
      // portal mute button / audio focus (Playgama, Poki ad audio)
      HS.Platform.onAudio((on) => emitMute(!on));
      this.ready = true;
      return this.name;
    },

    // first playable screen is up
    loadingFinished() {
      if (HS && HS.Platform) HS.Platform.loadingFinished();
      try { if (this.name === 'crazygames' && cg()) cg().game.loadingStop(); } catch (_) {}
    },

    gameplayStart() {
      if (this.inGameplay) return;
      this.inGameplay = true;
      if (HS && HS.Platform) HS.Platform.gameplayStart();
      try {
        if (this.name === 'crazygames' && cg()) cg().game.gameplayStart();
        if (this.name === 'playgama' && pgBridge()) pgBridge().platform.sendMessage('gameplay_started');
      } catch (_) {}
    },

    gameplayStop() {
      if (!this.inGameplay) return;
      this.inGameplay = false;
      if (HS && HS.Platform) HS.Platform.gameplayStop();
      try {
        if (this.name === 'crazygames' && cg()) cg().game.gameplayStop();
        if (this.name === 'playgama' && pgBridge()) pgBridge().platform.sendMessage('gameplay_stopped');
      } catch (_) {}
    },

    // celebratory moment (CrazyGames engagement tracking)
    happyTime() {
      try { if (this.name === 'crazygames' && cg()) cg().game.happytime(); } catch (_) {}
    },

    levelStarted(n) { if (HS && HS.Platform) HS.Platform.levelStarted(n); },
    levelCompleted(n) { if (HS && HS.Platform) HS.Platform.levelCompleted(n); },
    levelFailed(n) { if (HS && HS.Platform) HS.Platform.levelFailed(n); },

    // Interstitial between levels (Next Level, Retry). HSCore decides whether one is due
    // (hscore.config.js ads.interstitial); always resolves so the game just continues.
    commercialBreak(level) {
      if (!HS || !HS.Ads) return Promise.resolve();
      return HS.Ads.maybeInterstitial(level || 0).catch(() => {});
    },

    // Rewarded ad. Resolves true when the player earned the reward. Never rejects.
    rewarded(placement) {
      if (!HS || !HS.Ads) return Promise.resolve(false);
      return HS.Ads.showRewarded(placement || 'reward');
    },

    // Rewarded ads left today for a placement (daily caps in hscore.config.js).
    rewardedLeft(placement) {
      return HS && HS.Ads ? HS.Ads.left(placement) : 0;
    },

    // Is a rewarded ad possible here at all? (portal bridge, the app's ad network, or the dev simulation)
    hasRewarded() {
      if (!HS || !HS.Ads) return false;
      if (document.body.classList.contains('hs-no-rewarded')) return false;
      const network = HS.Ads.network ? HS.Ads.network() : null; // "ironsource" in the app, null in a browser
      return !!(HS.AdBridge || network || !HS.Platform.release);
    },

    adBusy() { return !!(HS && HS.Ads && HS.Ads.busy()); },

    onMute(fn) { listeners.mute.push(fn); },

    // ---- Haptics: Capacitor Haptics plugin in the app, navigator.vibrate in phone browsers ----
    //   tap (light) | bump (medium) | heavy | success | warning | error. Off with setHaptics(false).
    hapticsOn: true,
    setHaptics(on) { this.hapticsOn = !!on; },
    haptic(kind) {
      if (!this.hapticsOn) return;
      try {
        const cap = global.Capacitor;
        const H = cap && cap.isNativePlatform && cap.isNativePlatform() && cap.Plugins ? cap.Plugins.Haptics : null;
        if (H) {
          const IMPACT = { tap: 'LIGHT', bump: 'MEDIUM', heavy: 'HEAVY' };
          const NOTE = { success: 'SUCCESS', warning: 'WARNING', error: 'ERROR' };
          const p = NOTE[kind] ? H.notification({ type: NOTE[kind] }) : H.impact({ style: IMPACT[kind] || 'LIGHT' });
          Promise.resolve(p).catch(() => {});
          return;
        }
        const PATTERN = { tap: 8, bump: 25, heavy: 40, success: [30, 50, 60], warning: [40, 60, 40], error: [30, 40, 30] };
        if (navigator.vibrate) navigator.vibrate(PATTERN[kind] || 10);
      } catch (_) {}
    },

    // ---- Analytics + crash reports (HSCore.Analytics / HSCore.Crashlytics) ----
    // Firebase in the Android app only, after HSCore.Privacy.run() allowed it; no-ops on the web,
    // printed to the console in dev builds. snake_case names, game data only: never personal data,
    // and never the player's age or birth year (Google Play policy).
    track(name, params) {
      try { if (HS && HS.Analytics) HS.Analytics.log(name, params); } catch (_) {}
    },
    levelStart(level, extra) {
      try { if (HS && HS.Analytics) HS.Analytics.levelStart(level, extra); } catch (_) {}
    },
    levelEnd(level, success, extra) {
      try { if (HS && HS.Analytics) HS.Analytics.levelEnd(level, success, extra); } catch (_) {}
    },
    // Coins in / out: Firebase's recommended events (earn_virtual_currency / spend_virtual_currency),
    // plus where the coins came from.
    earnCoins(value, source) {
      if (!(value > 0)) return;
      this.track('earn_virtual_currency', { virtual_currency_name: 'coins', value, source });
    },
    spendCoins(value, item) {
      if (!(value > 0)) return;
      try { if (HS && HS.Analytics) HS.Analytics.spendCurrency('coins', value, item); } catch (_) {}
    },
    // Screen change (home / map / game): screen_view + the Crashlytics "screen" key.
    screen(name) {
      try {
        if (HS && HS.Analytics) HS.Analytics.screen(name);
        if (HS && HS.Crashlytics) HS.Crashlytics.setKey('screen', name);
      } catch (_) {}
    },
    tutorialBegin() { try { if (HS && HS.Analytics) HS.Analytics.tutorialBegin(); } catch (_) {} },
    tutorialComplete() { try { if (HS && HS.Analytics) HS.Analytics.tutorialComplete(); } catch (_) {} },
    // An error the game caught and recovered from: a non-fatal Crashlytics report.
    reportError(err, where) {
      try { if (HS && HS.Crashlytics) HS.Crashlytics.recordError(err, { where }); } catch (_) {}
    }
  };

  global.Platform = Platform;

  // Ad texts + hooks right away: the first home screen asks for the banner before init() runs, and
  // the dev test strip showed the raw key "adTag". init() sets the same hooks again.
  if (HS && HS.Ads) HS.Ads.setHooks({ onStart: () => emitMute(true), onEnd: () => emitMute(false), t: (k) => TEXT[k] || k });
})(window);
