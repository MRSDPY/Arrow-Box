/*
 * HSCore project config for Arrow Box Puzzle (see HSCore/README.md and HSCore/templates/hscore.config.js).
 *
 * This game uses HSCore's BUILD SYSTEM only:
 *     S:\AndroidDev\node\node.exe HSCore\tools\build.js all      (or poki | crazygames | playgama | android)
 * It keeps its own runtime (assets/js/platform.js talks to the portal SDKs), so the HSCore runtime
 * modules are not loaded by index.html — loading HSCore/js/platform.js too would start the SDKs twice.
 *
 * Builds go to dist/<platform>/ (+ zips). Each build gets window.HSCORE_BUILD = { platform, release },
 * the portal's SDK <script> first in <head>, and no debug menu.
 */
(function (root) {
  var HSCORE_CONFIG = {
    /** zip names (dist/arrowbox-poki.zip ...). */
    id: "arrowbox",
    name: "Arrow Box Puzzle",
    /** Android bundle id — TEMPORARY until the final name/ASO is decided (it can never change after the
     *  first Play Store upload, so set the final one before that). */
    appId: "com.arrowbox.puzzle",
    version: "1.0.0",
    versionCode: 1,
    orientation: "any",
    corePath: "HSCore",

    /** The game loads assets/Data/levels.json itself (assets/js/arrowLevels.js): no packed level file. */
    levels: null,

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
        "assets/Audio/AB",
        "assets/Data/levels.json",
        "assets/Data/levelOrder.json",
        "assets/Fonts",
        "assets/UI/Icon-Coin-Button.svg",
        "assets/js/audioEngine.js",
        "assets/js/viewport.js",
        "assets/js/platform.js",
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
      /** Dev-only: the DBG panel never ships. */
      dropScripts: ["assets/js/debugMenu.js"],
      /** SFX are 44.1 kHz mono WAVs; 22 kHz keeps them clean and halves their size. */
      shrinkWav: true,
      globalAliases: [],
      /** This game's own portal adapter (instead of HSCore/js/platform.js). */
      requireScript: "assets/js/platform.js",
      distDir: "dist",
    },

    playgamaConfig: { advertisement: { minimumDelayBetweenInterstitial: 60 } },
  };

  if (typeof module !== "undefined" && module.exports) module.exports = HSCORE_CONFIG;
  else root.HSCORE_CONFIG = HSCORE_CONFIG;
})(typeof window !== "undefined" ? window : globalThis);
