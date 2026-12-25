// Remote tuning: the game's own values from Firebase Remote Config (HSCore.Remote, the "game" section of
// the "hscore" JSON parameter; guide HSCore/docs/remote-config.md). Every value has a built-in default
// here, so with no internet, on web portals, before the first fetch or with a console typo, the game
// plays exactly as before. A remote value is used only when it has the same type as its default; numbers
// are clamped (no negative prices / levels) and rounded (except the *Mult multipliers).
//
//   Tuning.get('unlocks.album')        -> 11, or the remote value
//   Tuning.onChange(fn)                -> new values became active (fetch finished, live update in dev)
//   Tuning.DEFAULTS                    -> the built-in values (also the prod JSON to paste in the console)
//
// The JSON in the console (every key optional, see HANDOVER "Remote Config"):
//   { "game": { "unlocks": { "album": 11 }, "offline": { "maxLevel": 6 }, ... },
//     "banner": {...}, "interstitial": {...}, "dailyCaps": {...} }   <- HSCore reads these three itself
(function (global) {
  'use strict';

  const DEFAULTS = {
    // Level the player must have REACHED (save.level = highest level unlocked; album 11 = after finishing 10).
    // Album / daily gift / skin shop / holder skins stay unlocked once a player had them: raising a level
    // remotely only affects players who have not got there yet (arrowGame.js featureUnlocked).
    unlocks: { hearts: 8, album: 11, goldAlbum: 81, daily: 6, skins: 16, holders: 25, room: 9 },
    // unlock = level it opens at (a booster the player already got stays), price = coins, free = charges at unlock
    boosters: {
      hint: { unlock: 1, price: 25, free: 3 },
      cut: { unlock: 6, price: 50, free: 2 },
      spool: { unlock: 4, price: 70, free: 2 },
      reveal: { unlock: 12, price: 35, free: 2 },
      magnet: { unlock: 41, price: 90, free: 2 },
      shuffle: { unlock: 71, price: 80, free: 2 }
    },
    // Android app only: with no internet a level up to maxLevel can start; past it the player is asked to
    // go online. Negative = every level offline, 0 = none.
    offline: { maxLevel: 6 },
    // In-game coach (assets/js/coach.js): "Stuck? Try a Hint" after idleSec seconds with no rope sent, or after
    // badTaps blocked taps in a row; at most maxNudges a level, from minLevel (0 = nudge off).
    coach: { idleSec: 20, badTaps: 3, maxNudges: 2, minLevel: 2 },
    // Home screen guide (assets/js/homeGuide.js): "NEW!" popup after a win + a hand on the new button.
    // spinLevel = level reached for the Lucky Spin intro, freeSkin = thread given on the first Shop visit ('' = none).
    guide: { enabled: true, spinLevel: 7, freeSkin: 'silk' },
    // Win screen: up to this level NEXT LEVEL is there about 1.5 s after the last rope (0 = the long show everywhere).
    // A tap skips the show on every level.
    win: { fastUntil: 10 },
    // Whole features on the home screen. Single rewarded placements: HSCore dailyCaps { "<placement>": 0 }.
    // iap false = every paid offer hidden (iapStore.js); purchases already made keep working.
    features: { luckySpin: true, freeCoins: true, iap: true, room: true },
    economy: {
      startCoins: 100,        // new players only
      continuePrice: 60,      // fail screen "continue" in coins, +continueStep for each extra continue
      continueStep: 30,
      levelRewardMult: 1,     // x coins for finishing a level
      videoCoinsMult: 1,      // x coins of the Free Coins video
      dailyCoinsMult: 1,      // x coins of the daily gift tiles
      chestVideos: 3,         // videos a day to open the Video Chest
      chestCoins: 150,        // coins in the Video Chest
      startPinPrice: 50,      // hard-level start popup: begin with +1 Pin
      startKitPrice: 70,      // ... with +1 Pin and a Hint
      packSize: 3,            // Shop booster packs: how many
      packOff: 20,            // ... and how many percent cheaper than one by one
      roomPriceMult: 1,       // Sewing Room (sewingRoomArt.js prices): x for every item
      roomColorPct: 25        // another color of an owned item, percent of its price
    },
    // multiplierMinLevel: first level whose win screen offers the video coin multiplier (CLAIM x2 / x3 / x5)
    ads: { bannerMinLevel: 6, multiplierMinLevel: 5 },
    // In-app purchases (assets/js/iapStore.js). Prices are set in Play Console; these are the amounts given.
    iap: {
      noAdsLevel: 6,          // home "NO ADS" button once this level is finished (interstitials start there)
      starterLevel: 9,        // Starter Pack offered once the player reached this level (or after the first fail)
      starterHours: 48,       // its real timer; after it the pack never comes back
      starterCoins: 1000,
      starterBoosters: { hint: 5, cut: 3, spool: 3 },
      noAdsCoins: 500,        // sweetener in remove_ads / remove_ads_bundle
      coins: { coins_300: 300, coins_1000: 1000, coins_1800: 1800, coins_4000: 4000 },
      noAdsPopupEvery: 3      // No Ads popup after an interstitial: first one ever, then at most once every N sessions
    }, // banner only after finishing this level (HSCore's banner section has no level gate)
    // Update prompt: builds with versionCode < minVersionCode are asked to update (force = no "Later").
    update: { minVersionCode: 0, force: false }
  };

  // Paths whose value may be negative.
  const SIGNED = { 'offline.maxLevel': true };
  // Paths with a minimum above 0.
  const MIN = { 'economy.chestVideos': 1 };

  function at(obj, path) {
    let cur = obj;
    for (const k of path.split('.')) cur = cur && typeof cur === 'object' ? cur[k] : undefined;
    return cur;
  }
  function remote() { const HS = global.HSCore; return HS && HS.Remote ? HS.Remote : null; }

  // The values are locked in when the game starts (freeze(), arrowGame.js boot): a fetch that finishes later
  // in the session is saved by HSCore and used from the next launch, never mid-session (owner, 2026-12-09).
  // HSCore.Remote.override() in dev builds still applies at once, for testing.
  let frozen = null, started = null, overriding = false;
  function snapshot() { const R = remote(); try { return R ? R.get('game', {}) : {}; } catch (_) { return {}; } }

  function get(path) {
    const def = at(DEFAULTS, path);
    const R = remote();
    if (!R) return def;
    let v;
    if (frozen) v = at(frozen, path);
    else { try { v = R.game(path, undefined); } catch (_) { return def; } }
    if (v === undefined || v === null || typeof v !== typeof def) return def;
    if (typeof def !== 'number') return v;
    if (!isFinite(v)) return def;
    const isMult = /Mult$/.test(path);
    if (!isMult) v = Math.round(v);
    if (!SIGNED[path]) v = Math.max(MIN[path] || 0, v);
    if (isMult) v = Math.min(10, v);
    if (/^unlocks\.|\.unlock$/.test(path)) v = Math.max(1, v);
    return v;
  }

  const Tuning = {
    DEFAULTS,
    get,
    /** Locks the current values for this session (called once, right before the game is built). */
    freeze() { if (!frozen) frozen = started = snapshot() || {}; },
    /** fn() when the values the game uses changed: only dev overrides once frozen. */
    onChange(fn) {
      const R = remote();
      if (!R || !R.onChange) return;
      R.onChange((v, src) => {
        // once frozen: only a dev override, or clearing one (back to the values the session started with)
        if (frozen && src !== 'override' && !overriding) return;
        if (frozen) frozen = src === 'override' ? snapshot() || {} : started;
        overriding = src === 'override';
        try { fn(); } catch (e) { console.error(e); }
      });
    },
    /** Every value as the game uses it now (dev panel / console). */
    dump() {
      const out = {};
      (function walk(obj, pre) {
        Object.keys(obj).forEach((k) => {
          const p = pre ? pre + '.' + k : k;
          if (obj[k] && typeof obj[k] === 'object') walk(obj[k], p); else out[p] = get(p);
        });
      })(DEFAULTS, '');
      const R = remote();
      console.log('[Tuning] source ' + (R ? R.source() + ', env ' + R.env() : 'none (no HSCore.Remote)'), out);
      return out;
    }
  };

  global.Tuning = Tuning;
})(window);
