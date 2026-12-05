// Banner ad (Android app only): an adaptive AdMob banner at the bottom of the home and map
// screens, never during gameplay (no accidental taps next to the booster tray).
// HSCore.Ads has rewarded + interstitial only, so the banner talks to the Capacitor AdMob plugin
// (@capacitor-community/admob) directly, with ids from hscore.config.js ads.admob.banner*.
//
// While a banner shows, --ad-banner-h holds its height and the home/map screens move their
// bottom edge up by that much (index.html), so the banner never covers a button.
//
//   AdBanner.show()   home / map screen became visible
//   AdBanner.hide()   any other screen
(function (global) {
  'use strict';

  const HS = global.HSCore || null;
  let created = false, visible = false, want = false, height = 0, initP = null, listening = false;

  function plugin() {
    const cap = global.Capacitor;
    return cap && cap.Plugins && cap.Plugins.AdMob ? cap.Plugins.AdMob : null;
  }
  function cfg() { return (HS && HS.config && HS.config.ads && HS.config.ads.admob) || {}; }
  function enabled() {
    if (!plugin() || !HS || !HS.Platform) return false;
    if (HS.Ads && HS.Ads.noAds && HS.Ads.noAds()) return false;
    const id = global.Capacitor.getPlatform && global.Capacitor.getPlatform() === 'ios' ? cfg().bannerIdIos : cfg().bannerIdAndroid;
    return !!id;
  }
  function setPad(px) {
    document.documentElement.style.setProperty('--ad-banner-h', Math.max(0, Math.round(px)) + 'px');
    global.dispatchEvent(new Event('resize')); // board + canvases re-measure
  }
  // Same rules as HSCore.Ads: wait for HSCore.Privacy.run() (age gate + Google consent), show nothing
  // when consent does not allow ads, and initialize AdMob with this player's child / age-of-consent flags.
  function init(p) {
    if (!initP) {
      const Pv = HS && HS.Privacy;
      initP = Promise.resolve(Pv ? Pv.whenAdsAllowed() : true).then((allowed) => {
        if (!allowed) { initP = null; throw new Error('ads not allowed by consent'); }
        const opts = Object.assign({ initializeForTesting: !!cfg().testing }, Pv ? Pv.adOptions() : {});
        return Promise.resolve(p.initialize ? p.initialize(opts) : null).catch(() => {});
      });
      if (p.addListener && !listening) {
        listening = true;
        p.addListener('bannerAdSizeChanged', (info) => {
          height = (info && info.height) || 0;
          if (want) setPad(height);
        });
        p.addListener('bannerAdFailedToLoad', () => { height = 0; setPad(0); });
      }
    }
    return initP;
  }

  const AdBanner = {
    async show() {
      want = true;
      if (!enabled()) return;
      const p = plugin();
      try {
        await init(p);
        if (!want) return;
        if (!created) {
          const ios = global.Capacitor.getPlatform && global.Capacitor.getPlatform() === 'ios';
          await p.showBanner({
            adId: ios ? cfg().bannerIdIos : cfg().bannerIdAndroid,
            adSize: 'ADAPTIVE_BANNER',
            position: 'BOTTOM_CENTER',
            margin: 0,
            isTesting: !!cfg().testing
          });
          created = true;
        } else if (!visible) {
          await p.resumeBanner();
        }
        visible = true;
        if (height) setPad(height);
      } catch (e) {
        setPad(0);
      }
    },
    async hide() {
      want = false;
      setPad(0);
      if (!created || !visible) return;
      visible = false;
      try { await plugin().hideBanner(); } catch (_) {}
    }
  };

  global.AdBanner = AdBanner;
})(window);
