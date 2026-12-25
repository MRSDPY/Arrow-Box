/*
 * HSCore project config for Tug & Spool (see HSCore/README.md and HSCore/templates/hscore.config.js).
 *
 * Builds:
 *     S:\AndroidDev\node\node.exe HSCore\tools\build.js all      (or poki | crazygames | playgama | android)
 * HSCore runtime modules loaded by index.html: hscore, platform, privacy, analytics, crashlytics, remoteconfig, ads
 * (+ hscore.css). The game talks to them through assets/js/platform.js (window.Platform), which also
 * adds CrazyGames. Save, i18n, screens etc. stay the game's own.
 *
 * Builds go to dist/<platform>/ (+ zips). Each build gets window.HSCORE_BUILD = { platform, release },
 * the portal's SDK <script> first in <head>, and no debug menu.
 */
(function (root) {
  var HSCORE_CONFIG = {
    /** zip names (dist/tugspool-poki.zip ...). */
    id: "tugspool",
    name: "Tug & Spool",
    /** Android bundle id = iOS bundle id. FINAL (decided 2026-12-04 after ASO research): it can never
     *  change after the first Play Store upload. */
    appId: "com.hitsquare.tugspool",
    version: "1.0.5",
    versionCode: 21,
    /** Web builds: any (desktop portals use the landscape layout). The Android app is locked to portrait in
     *  android/app/src/main/AndroidManifest.xml (MainActivity android:screenOrientation="portrait"). */
    orientation: "any",
    corePath: "HSCore",

    /** The game loads assets/Data/levels.json itself (assets/js/arrowLevels.js): no packed level file. */
    levels: null,

    /**
     * Ads (HSCore/js/ads.js; the game calls it through assets/js/platform.js). Guide: HSCore/docs/ads.md
     * provider "admob" (2026-12-17; ironSource LevelPlay 2026-12-10, Yodo1 MAS 2026-12-08, AdMob before): Google
     * AdMob serves rewarded, interstitial and banner ads in the Android app (@capacitor-community/admob). The
     * AndroidManifest APPLICATION_ID is this account's app id: ca-app-pub-5105615199034003~8748050564.
     * Web portals keep their own ads (Poki / Playgama / CrazyGames); provider only applies to the app.
     * After changing provider: node HSCore/tools/setup.js, npm install, npx cap sync android.
     */
    ads: {
      provider: "admob",
      /** Banner (HSCore.Ads.showBanner, via assets/js/adBanner.js): home + map screens only, never in play.
       *  minLevel (read by the game, not HSCore): only once the player has finished this level, like interstitials.
       *  Remote Config game.ads.bannerMinLevel overrides it (assets/js/remoteTuning.js). */
      banner: { enabled: true, position: "bottom", minLevel: 6 },
      /** Google AdMob (2026-12-17, account ca-app-pub-5105615199034003, app id in the manifest). iOS ids are
       *  Google's test units (no iOS app yet). testing: true = Google's test ads (dev only); keep false for release. */
      admob: {
        testing: false,
        rewardedIdAndroid: "ca-app-pub-5105615199034003/6797416902",
        rewardedIdIos: "ca-app-pub-3940256099942544/1712485313",
        interstitialIdAndroid: "ca-app-pub-5105615199034003/9732545315",
        interstitialIdIos: "ca-app-pub-3940256099942544/4411468910",
        /** Banner (assets/js/adBanner.js, Android only): home + map screens, never during play. */
        bannerIdAndroid: "ca-app-pub-5105615199034003/7056684627",
        bannerIdIos: "ca-app-pub-3940256099942544/2934735716",
      },
      /** Unity LevelPlay / ironSource (2026-12-10 to 2026-12-17, unused now). */
      ironsource: {
        appKeyAndroid: "2a6c220fd",
        bannerIdAndroid: "aqu44hak7oh67s7r",
        interstitialIdAndroid: "mgsfiicmuzu06yrs",
        rewardedIdAndroid: "x5hsm8n95ol630w4",
        appKeyIos: "", rewardedIdIos: "", interstitialIdIos: "", bannerIdIos: "",
        testSuite: false,
      },
      /** Yodo1 MAS (2026-12-08 to 2026-12-10, unused now). */
      yodo1: {
        appKeyAndroid: "kQuu3Jfdbd",
        appKeyIos: "",
        rewardedPlacement: "", interstitialPlacement: "", bannerPlacement: "",
      },
      mockSeconds: 3,
      mockInterstitialSeconds: 2,
      loadTimeoutMs: 12000,
      interLoadTimeoutMs: 6000,
      adBreakMinMs: 900,
      /**
       * Between-level ads (Next Level, Map from the win screen, Retry): only after the player has finished
       * level 6 (owner, 2026-12-08). No other pacing (HSCore df8a7ef: each rule is opt-in), so from then on one
       * at every break. Poki / Playgama / CrazyGames pace their own; LevelPlay's dashboard can cap frequency too.
       * Older pacing, to bring back if needed: everyLevels: 2, minGapSec: 75, afterRewardedGapSec: 45.
       */
      interstitial: { enabled: true, minLevel: 6 },
      /** Rewarded ads per day per placement: none capped (owner, 2026-12-08; was coins 8, spin 6, multiplier 25,
       *  continue 12, booster 15, daily 1, startBoost 10, chest 3). The free Lucky Spin, the daily gift and the
       *  Video Chest stay once a day: those are game rewards, not ad caps. */
      dailyCaps: {},
    },

    /**
     * In-app purchases (HSCore/js/billing.js, guide HSCore/docs/billing.md; game side assets/js/iapStore.js,
     * plan IAP_PLAN.md phase 1, built 2026-12-17). Ids = Play Console > Monetize with Play > Products > In-app
     * products (create them with these exact ids and activate them). debugPrice is only for the browser's
     * simulated store; the app shows Play's localized price. Amounts given: remoteTuning.js iap.*.
     * Web portals: Billing is unavailable there, so every paid offer stays hidden.
     */
    billing: {
      enabled: true,
      products: {
        remove_ads: { type: "nonConsumable", removeAds: true, title: "Remove ads", debugPrice: "$2.99" },
        remove_ads_bundle: { type: "nonConsumable", removeAds: true, title: "No Ads + Starter Kit", debugPrice: "$3.99" }, // 20% under remove_ads + starter_pack: the popup shows "SAVE 20%"
        starter_pack: { type: "nonConsumable", title: "Starter Pack", debugPrice: "$1.99" },
        coins_300: { type: "consumable", title: "300 coins", debugPrice: "$0.99" },
        coins_1000: { type: "consumable", title: "1,000 coins", debugPrice: "$2.99" },
        coins_1800: { type: "consumable", title: "1,800 coins", debugPrice: "$4.99" },
        coins_4000: { type: "consumable", title: "4,000 coins", debugPrice: "$9.99" },
      },
    },

    /**
     * Meta App Events (HSCore/js/meta.js + plugins/meta, Android app only) for Meta install campaigns. Guide:
     * HSCore/docs/meta.md. The client token ships inside every app, it is not the App Secret (never put that here).
     * EEA / UK / CH players are measured only if Meta is an ad partner in the AdMob GDPR message and they accept.
     * level_5_completed is forwarded under its own name, so a campaign can optimize for players who stay.
     */
    meta: {
      appId: "1492518182212035",
      clientToken: "8e1d03ad9830b93f7b15f2cf310535fb",
      gdpr: "google",
      limitedDataUse: false,
      events: { level_5_completed: true },
    },

    /**
     * Compliance flow (HSCore/js/privacy.js): HSCore.Privacy.run() at startup (assets/js/arrowGame.js).
     * Guide: HSCore/docs/analytics-and-privacy.md. audience "general" = Play Console target age
     * 13-15, 16-17, 18+ (no children): no year-of-birth popup; Google Play Age Signals still applies
     * where a US state law makes Play share ages. Teens under 16 in the EEA get no analytics.
     * CrazyGames (decided 2026-12-12): privacy.js only skips Poki / Playgama itself, so `enabled` is
     * false in the crazygames build (CrazyGames handles consent; no Terms / GDPR popup there).
     * HSCORE_BUILD is set by build.js in <head> before this file loads.
     */
    privacy: {
      enabled: !(root.HSCORE_BUILD && root.HSCORE_BUILD.platform === "crazygames"),
      termsUrl: "https://hitsquare.studio/terms-of-use/",
      privacyUrl: "https://hitsquare.studio/privacy-policy/",
      /** Raise by 1 when the terms change: everyone is asked to accept again. */
      termsVersion: 1,
      audience: "general",
      childAge: 13,
      consentAge: 16,
      askAnalytics: true,
      /**
       * "hscore" (2026-12-17, was our own "custom" popup): Google's certified consent form (UMP) through the AdMob
       * plugin, from the GDPR message published in AdMob > Privacy & messaging. Settings > Privacy > "Privacy
       * settings" reopens Google's form in GDPR regions.
       */
      consentFlow: "hscore",
      /** Testing only (dev builds): debugGeography "EEA" / "NOT_EEA" forces the region. Keep empty for release. */
      ump: { debugGeography: "", testDeviceIds: [] },
    },

    /**
     * "Contact us" in Settings (HSCore/js/support.js): an email to this address with the player's install id, which
     * is also the user id in Firebase Analytics + Crashlytics. App and dev builds only. Guide: HSCore/docs/support.md
     */
    support: { email: "support@hitsquare.studio", userId: true },

    /** Firebase Analytics (HSCore/js/analytics.js; app only, needs android/app/google-services.json). */
    analytics: { enabled: true, autoScreens: true, adEvents: true, debug: false },

    /** Firebase Crashlytics (HSCore/js/crashlytics.js; app only): native crashes + JavaScript errors.
     *  consent "analytics" = same answer as analytics. */
    crashlytics: { enabled: true, consent: "analytics", jsErrors: true, breadcrumbs: true, maxReports: 20 },

    /**
     * Firebase Remote Config (HSCore/js/remoteconfig.js; app only). Guide: HSCore/docs/remote-config.md
     * ONE JSON parameter "hscore": banner / interstitial / dailyCaps (HSCore) + "game" (assets/js/remoteTuning.js:
     * unlock levels, booster prices, offline play, feature switches, economy, update prompt). The game's
     * defaults live in remoteTuning.js, so defaults here stay empty. Dev builds (dev server, *Debug APKs)
     * read the console's "Dev builds" value (custom signal hs_env = "dev").
     */
    remote: {
      enabled: true, param: "hscore", signal: "hs_env",
      timeoutMs: 2000,           // boot waits at most this long (fetch runs during the splash, cache applies at once)
      fetchIntervalSec: 0,       // fetch on every app launch, dev and prod (owner, 2026-12-09; Firebase advises 12 h)
      realtime: false,           // no live updates while the game runs: new values only at the next launch (owner, 2026-12-09)
      waitForPrivacy: false,
      defaults: { game: {} },
      debug: null,
    },

    /**
     * CrazyGames Basic Launch has no ads, and a video button without effect gets the game rejected
     * (docs.crazygames.com/requirements/ads). false = the crazygames build asks for no ads and hides every
     * "watch a video" offer (assets/js/platform.js). Set to true for the Full Launch build. Other builds ignore it.
     */
    crazygames: { ads: false },

    platforms: {
      poki: { sdk: "https://game-cdn.poki.com/scripts/v2/poki-sdk.js", zip: true },
      crazygames: { sdk: "https://sdk.crazygames.com/crazygames-sdk-v3.js", zip: true },
      playgama: { sdk: "https://bridge.playgama.com/v2/stable/playgama-bridge.js", zip: true },
      android: { sdk: "", zip: false },
    },

    build: {
      entry: "index.html",
      /** Exactly what the game loads at runtime (legacy files from the older project, backups and tools stay out). */
      copy: [
        "hscore.config.js",
        "HSCore/js/hscore.js",
        "HSCore/js/platform.js",
        "HSCore/js/native.js",
        "HSCore/js/privacy.js",
        "HSCore/js/analytics.js",
        "HSCore/js/crashlytics.js",
        "HSCore/js/remoteconfig.js",
        "HSCore/js/ads.js",
        "HSCore/js/billing.js",
        "HSCore/js/meta.js",
        "HSCore/js/support.js",
        "HSCore/css/hscore.css",
        "assets/Audio/AB",
        "assets/Data/levels.json",
        "assets/Data/levelOrder.json",
        "assets/Fonts",
        "assets/UI/Icon-Coin-Button.svg",
        "assets/UI/hitsquare-logo.png",
        "assets/js/audioEngine.js",
        "assets/js/viewport.js",
        "assets/js/deskBackdrop.js",
        "assets/js/quality.js",
        "assets/js/platform.js",
        "assets/js/adBanner.js",
        "assets/js/remoteTuning.js",
        "assets/js/adRewards.js",
        "assets/js/iapStore.js",
        "assets/js/exitPopup.js",
        "assets/js/coach.js",
        "assets/js/homeGuide.js",
        "assets/js/sewingRoomArt.js",
        "assets/js/sewingRoom.js",
        "assets/js/homeScene.js",
        "assets/js/uiFx.js",
        "assets/js/fxParticles.js",
        "assets/js/arrowColors.js",
        "assets/js/arrowLevels.js",
        "assets/js/arrowSolver.js",
        "assets/js/arrowRenderer.js",
        "assets/js/levelMap.js",
        "assets/js/mechanics.js",
        "assets/js/dailyReward.js",
        "assets/js/threadSkins.js",
        "assets/js/albumBook.js",
        "assets/js/arrowGame.js",
      ],
      skip: [],
      /** Dev-only: the DBG panel never ships (it shipped in internal-testing builds up to version code 5).
       *  adLog.js (ad network log, Settings title x5) is dev-only too: to debug ads on a phone again, remove it
       *  here, add it back to copy above, and set capacitor.config.json loggingBehavior "production". */
      dropScripts: ["assets/js/debugMenu.js", "assets/js/adLog.js"],
      /** SFX are 44.1 kHz mono WAVs; 22 kHz keeps them clean and halves their size. */
      shrinkWav: true,
      globalAliases: [],
      /** The game's portal adapter: drives HSCore.Platform / HSCore.Ads and adds CrazyGames. */
      requireScript: "assets/js/platform.js",
      distDir: "dist",
    },

    playgamaConfig: { advertisement: { minimumDelayBetweenInterstitial: 60 } },
  };

  if (typeof module !== "undefined" && module.exports) module.exports = HSCORE_CONFIG;
  else root.HSCORE_CONFIG = HSCORE_CONFIG;
})(typeof window !== "undefined" ? window : globalThis);
