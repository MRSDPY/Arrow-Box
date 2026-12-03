// Platform adapter for web portals (Poki, CrazyGames, Playgama) and plain web / mobile builds.
//
// The game only talks to `Platform`; each portal's SDK is used if its script is on the page:
//   Poki        <script src="https://game-cdn.poki.com/scripts/v2/poki-sdk.js"></script>
//   CrazyGames  <script src="https://sdk.crazygames.com/crazygames-sdk-v3.js"></script>
//   Playgama    <script src="https://bridge.playgama.com/v1/stable/playgama-bridge.js"></script>
// Without any SDK every call is a harmless no-op (ads resolve immediately, rewarded = false).
// Check each portal's current docs before release; their APIs change from time to time.
(function (global) {
  'use strict';

  const listeners = { mute: [] };
  const emitMute = (m) => listeners.mute.forEach((fn) => { try { fn(m); } catch (_) {} });

  function detect() {
    if (global.PokiSDK) return 'poki';
    if (global.CrazyGames && global.CrazyGames.SDK) return 'crazygames';
    if (global.bridge && global.bridge.initialize) return 'playgama';
    return 'web';
  }

  const Platform = {
    name: 'web',
    ready: false,
    inGameplay: false,

    async init() {
      this.name = detect();
      try {
        if (this.name === 'poki') await global.PokiSDK.init();
        else if (this.name === 'crazygames') await global.CrazyGames.SDK.init();
        else if (this.name === 'playgama') await global.bridge.initialize();
      } catch (e) {
        console.warn('Platform init failed, continuing without SDK', e);
        this.name = 'web';
      }
      this.ready = true;
      return this.name;
    },

    // call once the first screen is interactive
    loadingFinished() {
      try {
        if (this.name === 'poki') global.PokiSDK.gameLoadingFinished();
        else if (this.name === 'crazygames') global.CrazyGames.SDK.game.loadingStop();
        else if (this.name === 'playgama') global.bridge.platform.sendMessage('game_ready');
      } catch (_) {}
    },

    gameplayStart() {
      if (this.inGameplay) return;
      this.inGameplay = true;
      try {
        if (this.name === 'poki') global.PokiSDK.gameplayStart();
        else if (this.name === 'crazygames') global.CrazyGames.SDK.game.gameplayStart();
        else if (this.name === 'playgama') global.bridge.platform.sendMessage('gameplay_started');
      } catch (_) {}
    },

    gameplayStop() {
      if (!this.inGameplay) return;
      this.inGameplay = false;
      try {
        if (this.name === 'poki') global.PokiSDK.gameplayStop();
        else if (this.name === 'crazygames') global.CrazyGames.SDK.game.gameplayStop();
        else if (this.name === 'playgama') global.bridge.platform.sendMessage('gameplay_stopped');
      } catch (_) {}
    },

    // celebratory moment (CrazyGames uses it for engagement tracking)
    happyTime() {
      try {
        if (this.name === 'crazygames') global.CrazyGames.SDK.game.happytime();
      } catch (_) {}
    },

    // Interstitial between levels. Resolves when the game may continue. Audio is muted meanwhile.
    commercialBreak() {
      return new Promise((resolve) => {
        const done = () => { emitMute(false); resolve(); };
        try {
          if (this.name === 'poki') {
            global.PokiSDK.commercialBreak(() => emitMute(true)).then(done, done);
          } else if (this.name === 'crazygames') {
            global.CrazyGames.SDK.ad.requestAd('midgame', { adStarted: () => emitMute(true), adFinished: done, adError: done });
          } else if (this.name === 'playgama' && global.bridge.advertisement) {
            const adv = global.bridge.advertisement;
            const ev = global.bridge.EVENT_NAME && global.bridge.EVENT_NAME.INTERSTITIAL_STATE_CHANGED;
            if (ev && adv.on) {
              const onState = (state) => {
                if (state === 'opened') emitMute(true);
                if (state === 'closed' || state === 'failed') { if (adv.off) adv.off(ev, onState); done(); }
              };
              adv.on(ev, onState);
              adv.showInterstitial();
            } else done();
          } else resolve();
        } catch (_) { done(); }
      });
    },

    // Rewarded ad. Resolves true if the player earned the reward.
    rewardedBreak() {
      return new Promise((resolve) => {
        const finish = (ok) => { emitMute(false); resolve(!!ok); };
        try {
          if (this.name === 'poki') {
            global.PokiSDK.rewardedBreak(() => emitMute(true)).then(finish, () => finish(false));
          } else if (this.name === 'crazygames') {
            global.CrazyGames.SDK.ad.requestAd('rewarded', { adStarted: () => emitMute(true), adFinished: () => finish(true), adError: () => finish(false) });
          } else if (this.name === 'playgama' && global.bridge.advertisement) {
            const adv = global.bridge.advertisement;
            const ev = global.bridge.EVENT_NAME && global.bridge.EVENT_NAME.REWARDED_STATE_CHANGED;
            let rewarded = false;
            if (ev && adv.on) {
              const onState = (state) => {
                if (state === 'opened') emitMute(true);
                if (state === 'rewarded') rewarded = true;
                if (state === 'closed' || state === 'failed') { if (adv.off) adv.off(ev, onState); finish(rewarded); }
              };
              adv.on(ev, onState);
              adv.showRewarded();
            } else finish(false);
          } else resolve(false);
        } catch (_) { finish(false); }
      });
    },

    hasRewarded() {
      return this.name !== 'web';
    },

    onMute(fn) { listeners.mute.push(fn); }
  };

  global.Platform = Platform;
})(window);
