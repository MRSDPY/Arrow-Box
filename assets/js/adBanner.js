// Banner ad: at the bottom of the home and map screens, never during gameplay (no accidental taps
// next to the booster tray). Since 2026-12-08 the banner comes from HSCore.Ads (the app's ad network,
// Unity LevelPlay since 2026-12-10, Yodo1 MAS before; hscore.config.js ads.provider / ads.banner), which also waits for HSCore.Privacy.run().
//
// HSCore keeps --hs-free-bottom at banner height + nav bar (just the nav bar when no banner; HSCore
// 44f5cee). The home and map screens end there and popups centre above it (index.html), so the
// banner never covers a button (ad policy). Web portal builds get no banner (no portal bridge for it); dev builds show HSCore's grey
// test strip.
//
//   AdBanner.show()   home / map screen became visible
//   AdBanner.hide()   any other screen
(function (global) {
  'use strict';

  const HS = global.HSCore || null;
  let want = false, listening = false;

  function ads() { return HS && HS.Ads && HS.Ads.showBanner ? HS.Ads : null; }

  // the board and canvases measure their size: let them re-measure when the banner comes or goes
  function listen(A) {
    if (listening || !A.onBanner) return;
    listening = true;
    A.onBanner(() => global.dispatchEvent(new Event('resize')));
  }

  const AdBanner = {
    show() {
      const A = ads();
      if (!A || want) return;
      want = true;
      listen(A);
      A.showBanner({ position: 'bottom' });
    },
    hide() {
      const A = ads();
      if (!A || !want) return;
      want = false;
      A.hideBanner();
    }
  };

  global.AdBanner = AdBanner;
})(window);
