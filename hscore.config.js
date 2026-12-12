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
    version: "1.0.0",
    versionCode: 12,
    /** Web builds: any (desktop portals use the landscape layout). The Android app is locked to portrait in
     *  android/app/src/main/AndroidManifest.xml (MainActivity android:screenOrientation="portrait"). */
    orientation: "any",
    corePath: "HSCore",

    /** The game loads assets/Data/levels.json itself (assets/js/arrowLevels.js): no packed level file. */
    levels: null,

    /**
     * Ads (HSCore/js/ads.js; the game calls it through assets/js/platform.js). Guide: HSCore/docs/ads.md
     * provider "ironsource" (2026-12-10; Yodo1 MAS 2026-12-08, AdMob before): Unity LevelPlay serves rewarded,
     * interstitial and banner ads in the Android app. The AndroidManifest APPLICATION_ID is the owner's own
     * AdMob app id again (needed by the AdMob plugin for Google's consent form, and by LevelPlay's AdMob adapter).
     * Web portals keep their own ads (Poki / Playgama / CrazyGames); provider only applies to the app.
     * After changing provider: node HSCore/tools/setup.js, npm install, npx cap sync android.
     */
    ads: {
      provider: "ironsource",
      /** consentFlow "custom" needs it: no AdMob fallback for children (audience "general" has none anyway). */
      childProvider: "none",
      /** Banner (HSCore.Ads.showBanner, via assets/js/adBanner.js): home + map screens only, never in play.
       *  minLevel (read by the game, not HSCore): only once the player has finished this level, like interstitials.
       *  Remote Config game.ads.bannerMinLevel overrides it (assets/js/remoteTuning.js). */
      banner: { enabled: true, position: "bottom", minLevel: 6 },
      /** Unity LevelPlay / ironSource (HSCore/plugins/ads-ironsource): app key + ad unit ids from the LevelPlay dashboard. */
      ironsource: {
        appKeyAndroid: "2a6c220fd",
        bannerIdAndroid: "aqu44hak7oh67s7r",
        interstitialIdAndroid: "mgsfiicmuzu06yrs",
        rewardedIdAndroid: "x5hsm8n95ol630w4",
        appKeyIos: "", rewardedIdIos: "", interstitialIdIos: "", bannerIdIos: "",
        testSuite: false, // dev builds: HSCore.Ads.openDebugger() opens the LevelPlay Test Suite
      },
      /** Yodo1 MAS (2026-12-08 to 2026-12-10, unused now). Placements are optional MAS placement ids. */
      yodo1: {
        appKeyAndroid: "kQuu3Jfdbd",
        appKeyIos: "",
        rewardedPlacement: "", interstitialPlacement: "", bannerPlacement: "",
      },
      /**
       * Old AdMob units (until 2026-12-08). Not used: provider is "ironsource" and, since 2026-12-11,
       * privacy.consentFlow is "custom" (no Google ads at all), so setup.js removes the AdMob plugin.
       */
      admob: {
        testing: false,
        rewardedIdAndroid: "ca-app-pub-2355136911810440/7963913517",
        rewardedIdIos: "ca-app-pub-3940256099942544/1712485313",
        interstitialIdAndroid: "ca-app-pub-2355136911810440/9276995181",
        interstitialIdIos: "ca-app-pub-3940256099942544/4411468910",
        /** Banner (assets/js/adBanner.js, Android only): home + map screens, never during play. */
        bannerIdAndroid: "ca-app-pub-2355136911810440/5030628411",
        bannerIdIos: "ca-app-pub-3940256099942544/2934735716",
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
       * "custom" (2026-12-11): our own GDPR popup (assets/js/consentPopup.js, HSCore.Privacy.setConsentUI). Allowed
       * only because the game serves NO Google ads: LevelPlay with no AdMob / Google adapter in
       * android/app/build.gradle and AdMob / Google bidding OFF in the LevelPlay dashboard. Guide: HSCore/docs/ads.md
       * "Your own consent popup". Adding a mediated network: list it in custom.networks and raise custom.version.
       */
      consentFlow: "custom",
      custom: {
        regions: "auto",        // EEA / UK / CH by time zone + locale
        version: 1,             // raise by 1 to ask everyone again (new ad network...)
        renewDays: 365,
        declined: "contextual", // Reject = ads that are not personalized
        // ironSource is named by HSCore (ads.provider). Mediated networks turned on in the LevelPlay dashboard
        // (2026-12-11): listed so the popup names them. Adding one after release: list it AND raise version.
        networks: [
          { name: "Unity Ads", privacyUrl: "https://unity.com/legal/game-player-and-app-user-privacy-policy" },
          { name: "Meta Audience Network", privacyUrl: "https://www.facebook.com/privacy/policy/" },
        ],
        doNotSellSetting: true, // Settings > Privacy: "Do not sell or share my info" outside GDPR regions
      },
      /** Testing only (dev builds): debugGeography "EEA" / "NOT_EEA" forces the region. Keep empty for release. */
      ump: { debugGeography: "", testDeviceIds: [] },
    },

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
        "HSCore/js/privacy.js",
        "HSCore/js/analytics.js",
        "HSCore/js/crashlytics.js",
        "HSCore/js/remoteconfig.js",
        "HSCore/js/ads.js",
        "HSCore/css/hscore.css",
        "assets/Audio/AB",
        "assets/Data/levels.json",
        "assets/Data/levelOrder.json",
        "assets/Fonts",
        "assets/UI/Icon-Coin-Button.svg",
        "assets/UI/hitsquare-logo.png",
        "assets/js/audioEngine.js",
        "assets/js/viewport.js",
        "assets/js/quality.js",
        "assets/js/platform.js",
        "assets/js/adBanner.js",
        "assets/js/consentPopup.js",
        "assets/js/remoteTuning.js",
        "assets/js/adRewards.js",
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
