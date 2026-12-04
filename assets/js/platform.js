// Platform adapter: the one place the game talks to portals, stores and ads.
//
// Built on HSCore (HSCore/js/hscore.js + platform.js + ads.js, configured in hscore.config.js):
//   HSCore.Platform  Poki / Playgama / Android / dev: SDK init, loading + gameplay events
//   HSCore.Ads       rewarded + interstitial: Poki, Playgama, AdMob (Android), simulated ad in dev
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
          adError: () => { emitMute(false); finish(false); }
        });
      } catch (_) { finish(false); }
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

    // Is a rewarded ad possible here at all? (portal bridge, AdMob, or the dev simulation)
    hasRewarded() {
      if (!HS || !HS.Ads) return false;
      if (document.body.classList.contains('hs-no-rewarded')) return false;
      const admob = global.Capacitor && global.Capacitor.Plugins && global.Capacitor.Plugins.AdMob;
      return !!(HS.AdBridge || admob || !HS.Platform.release);
    },

    adBusy() { return !!(HS && HS.Ads && HS.Ads.busy()); },

    onMute(fn) { listeners.mute.push(fn); }
  };

  global.Platform = Platform;
})(window);
