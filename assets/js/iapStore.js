// In-app purchases (IAP_PLAN.md phase 1), through HSCore.Billing (HSCore/js/billing.js, guide
// HSCore/docs/billing.md): Google Play Billing in the Android app, HSCore's simulated store in browser dev
// builds, nothing on web portals (available() false: every button here stays hidden).
//
//   Coin Shop      the coin pill "+" popup (adRewards.js modalCoins) gets paid coin packs under the free offers
//   No Ads         home button (from Tuning iap.noAdsLevel), Settings row; plain or bundled with the Starter Kit.
//                  removeAds products: HSCore turns interstitials + banner off; rewarded videos stay.
//   Starter Pack   one per player: offered once on home after level iap.starterLevel - 1 or the first fail,
//                  real iap.starterHours timer (home badge), never again once bought, expired or the player paid
//   Continue pack  fail screen, only when short of coins: 300 coins + continue at once (product coins_300)
//   Restore        Settings row (Play restores by itself too)
//   No Ads popup  opens by itself after the first interstitial a player sees, then at most once every
//                  iap.noAdsPopupEvery sessions (pauses a level that started behind it)
//
// Items are given ONLY in onPurchase (HSCore calls it once per Play purchase per device, also for a pending
// payment that completes later or a purchase that was interrupted). Product ids = Play Console ids =
// hscore.config.js billing.products. Amounts come from Remote Config (remoteTuning.js iap.*).
//
//   save.iap = { given: { <nonConsumableId>: true }, paid: bool, starterAt: ms | 0, starterOff: bool,
//                failed: bool, sessions: n, toastSession: n }
(function (global) {
  'use strict';

  const T = (path, fb) => (global.Tuning ? global.Tuning.get(path) : fb);
  const HS = () => global.HSCore || null;
  const B = () => { const h = HS(); return h && h.Billing ? h.Billing : null; };

  const NO_ADS = 'remove_ads';
  const BUNDLE = 'remove_ads_bundle';
  const STARTER = 'starter_pack';
  // coin packs, cheapest first; amounts from Tuning iap.coins.<id>
  const PACKS = [
    { id: 'coins_300', bonus: '' },
    { id: 'coins_1000', bonus: '+10%' },
    { id: 'coins_1800', bonus: '+20%' },
    { id: 'coins_4000', bonus: '+33%', label: 'MOST POPULAR' }
  ];
  const CONTINUE_PACK = 'coins_300';
  // exclusive thread skins (threadSkins.js premium entries)
  const NO_ADS_SKIN = 'golden';
  const STARTER_SKIN = 'pearl';
  const BOOSTER_NAMES = { hint: 'Hint', cut: 'Scissors', spool: '+1 Pin' };
  const ICON = { hint: '#i-bulb', cut: '#i-scissors', spool: '#i-spool' };

  const coinImg = '<img src="assets/UI/Icon-Coin-Button.svg" alt="" />';
  const packCoins = (id) => T('iap.coins.' + id, 0);
  const starterBoosters = () => ({ hint: T('iap.starterBoosters.hint', 5), cut: T('iap.starterBoosters.cut', 3), spool: T('iap.starterBoosters.spool', 3) });

  const NO_ADS_ART = '<svg viewBox="0 0 48 48"><rect x="5" y="11" width="38" height="26" rx="7" fill="#FFFFFF" stroke="#5E3410" stroke-width="3"/><text x="24" y="30" text-anchor="middle" font-size="15" font-weight="700" fill="#5E3410" font-family="inherit">AD</text><path d="M9 41L39 7" stroke="#EE3E5E" stroke-width="5" stroke-linecap="round"/></svg>';
  const GIFT_ART = '<svg viewBox="0 0 48 48"><rect x="7" y="20" width="34" height="22" rx="4" fill="#FF6B8A" stroke="#5E3410" stroke-width="3"/><rect x="4" y="13" width="40" height="10" rx="4" fill="#FF8FA8" stroke="#5E3410" stroke-width="3"/><path d="M24 13v29" stroke="#FFD23F" stroke-width="6"/><path d="M24 13c-4-8-13-8-11-2 1 3 7 3 11 2zM24 13c4-8 13-8 11-2-1 3-7 3-11 2z" fill="#FFD23F" stroke="#5E3410" stroke-width="2.5"/></svg>';

  // Offer popup (No Ads / Starter Pack): hero art on light rays, what you get as picture tiles, an honest value line
  // (worth / save %, from the real Play prices: valueLine), a pulsing buy button; the close button fades in after
  // a moment so the offer is seen (it never blocks: CLOSE_DELAY_MS).
  const MARKUP = `
    <div id="modalIap" class="overlay">
      <div class="modal-card iap-card">
        <div id="iapRibbon" class="ribbon gold shine">NO ADS<i class="ribbon-sheen"></i></div>
        <button id="btnIapClose" class="modal-close press" aria-label="Close"><svg class="ico"><use href="#i-close"/></svg></button>
        <div class="pop-scroll scroll-y">
        <div class="iap-hero"><div class="sunburst small"></div><div id="iapArt" class="iap-art"></div><div id="iapHeroTag" class="iap-hero-tag"></div></div>
        <div id="iapTimer" class="iap-timer"></div>
        <div id="iapText" class="iap-headline"></div>
        <div id="iapBody"></div>
        <div id="iapValue" class="iap-value-line"></div>
        <button id="btnIapBuy" class="btn-primary btn-iap btn-iap-main shine"><span id="iapBuyLabel">BUY</span><span id="iapBuyPrice" class="iap-price"></span></button>
        <div id="iapAlt" class="iap-alt">
          <div id="iapAltTag" class="iap-tag">EVERYTHING</div>
          <div id="iapAltTitle" class="iap-alt-title"></div>
          <div id="iapAltBody"></div>
          <button id="btnIapAlt" class="btn-primary btn-orange btn-iap"><span id="iapAltLabel">BUY</span><span id="iapAltPrice" class="iap-price"></span></button>
        </div>
        </div>
      </div>
    </div>`;
  const CLOSE_DELAY_MS = 1500;
  const BOOSTER_COLOR = { hint: 'yellow', cut: 'pink', spool: 'blue' };

  class IapStore {
    constructor(game) {
      this.game = game;
      this.offerShownThisSession = false;
      this.toastShownThisSession = false;
      const st = this.st;
      st.sessions++;
      game.persistSave();

      const shell = document.querySelector('.app-shell');
      const fxTop = document.getElementById('fxTop');
      const tmp = document.createElement('div');
      tmp.innerHTML = MARKUP;
      while (tmp.firstElementChild) shell.insertBefore(tmp.firstElementChild, fxTop);
      this.buildCoinShop();
      this.buildHomeButtons();
      this.buildFailButton();
      this.buildSettingsRows();
      // both popups scroll on phones: viewport.js only lets touch drags through to .scroll-y elements; watchScroll
      // adds the fade at the edge that has more content
      document.querySelectorAll('#modalCoins .pop-scroll, #modalIap .pop-scroll').forEach((el) => {
        if (global.GameViewport && global.GameViewport.watchScroll) global.GameViewport.watchScroll(el);
      });

      const $ = (id) => document.getElementById(id);
      $('btnIapClose').addEventListener('click', () => { this.sfx(); this.closeOffer(); });
      $('btnIapBuy').addEventListener('click', () => { if (this.offer) this.buy(this.offer.buy, this.offer.name); });
      $('btnIapAlt').addEventListener('click', () => { if (this.offer && this.offer.alt) this.buy(this.offer.alt, this.offer.name + '_bundle'); });

      this.wrapCommercialBreak();

      const b = B();
      if (!b) { this.refresh(); return; }
      // register before anything can be bought: interrupted / pending purchases arrive here too
      b.onPurchase((p) => this.give(p));
      b.onChange(() => this.refresh());
      b.ready().then(() => this.refresh());
      this.timer = setInterval(() => this.tickTimer(), 1000);
    }

    get st() {
      const s = this.game.save;
      if (!s.iap || typeof s.iap !== 'object') s.iap = {};
      const i = s.iap;
      if (!i.given || typeof i.given !== 'object') i.given = {};
      i.paid = !!i.paid; i.starterAt = +i.starterAt || 0; i.starterOff = !!i.starterOff; i.failed = !!i.failed;
      i.sessions = i.sessions | 0; i.toastSession = i.toastSession | 0;
      return i;
    }

    sfx() { this.game.sound.play('button'); }
    track(name, params) { if (global.Platform) global.Platform.track(name, Object.assign({ level: this.game.save.level }, params || {})); }

    /** Purchases possible here (Play connected, or the simulated store in dev) and not switched off remotely. */
    available() {
      const b = B();
      return !!(b && b.available() && T('features.iap', true) !== false);
    }
    owns(id) { const b = B(); return !!(b && b.owns(id)); }
    noAdsOwned() { return this.owns(NO_ADS) || this.owns(BUNDLE); }
    price(id) { const b = B(); return (b && b.price(id)) || ''; }
    finished() { return (this.game.save.level || 1) - 1; }

    // ---------------------------------------------------------------- giving items (onPurchase only)
    give(p) {
      const g = this.game;
      const st = this.st;
      const coinsBefore = g.save.coins;
      const pack = PACKS.find((x) => x.id === p.id);
      if (pack) {
        g.save.coins += packCoins(p.id) * Math.max(1, p.quantity | 0);
      } else if (p.id === NO_ADS || p.id === BUNDLE || p.id === STARTER) {
        // non-consumables: the coins / boosters only once per save (a restore on a new install gives them
        // again, because that save starts empty); the skins always follow ownership (syncSkins)
        if (!st.given[p.id]) {
          st.given[p.id] = true;
          if (p.id !== STARTER) g.save.coins += T('iap.noAdsCoins', 500);
          if (p.id !== NO_ADS) this.giveStarterKit();
        }
        if (p.id !== NO_ADS) st.starterOff = true;
        this.syncSkins(!p.restored ? (p.id === NO_ADS ? NO_ADS_SKIN : p.id === STARTER ? STARTER_SKIN : NO_ADS_SKIN) : null);
      } else {
        return; // not ours
      }
      if (!p.restored) { st.paid = true; st.starterOff = true; }
      g.persistSave();
      const got = g.save.coins - coinsBefore;
      if (got > 0 && global.Platform) global.Platform.earnCoins(got, 'iap_' + p.id);
      this.track('iap_purchase', { product: p.id, restored: !!p.restored });
      if (g.syncUserProps) g.syncUserProps(); // is_payer / has_no_ads / coin_balance
      g.updateBoosterUI();
      if (!p.restored) {
        const from = document.querySelector('#modalIap.open .iap-art') || document.querySelector('#modalCoins.open .iap-packs') || document.querySelector('.coin-pill');
        if (got > 0 && from) g.flyCoins(from, got, 10); else g.updateCoinsUI(true);
        g.sound.play('star3');
        this.toast(p.id === NO_ADS || p.id === BUNDLE ? 'Ads removed. Thank you! ♥' : 'Thank you! Your items are here.');
      } else {
        g.updateCoinsUI();
      }
    }

    giveStarterKit() {
      const g = this.game;
      g.save.coins += T('iap.starterCoins', 1000);
      for (const [k, n] of Object.entries(starterBoosters())) {
        g.save.boosters[k] = (g.save.boosters[k] || 0) + n;
        g.save.seen[k] = true; // bought boosters are usable at once, even before their unlock level
      }
    }

    // exclusive skins follow what the player owns; equipKey = put that one on now (a fresh purchase)
    syncSkins(equipKey) {
      const s = this.game.save;
      if (!s.skins) s.skins = { owned: ['classic'], equip: 'classic', holderOwned: ['classic'], holder: 'classic' };
      const want = [];
      if (this.owns(NO_ADS) || this.owns(BUNDLE) || this.st.given[NO_ADS] || this.st.given[BUNDLE]) want.push(NO_ADS_SKIN);
      if (this.owns(STARTER) || this.owns(BUNDLE) || this.st.given[STARTER] || this.st.given[BUNDLE]) want.push(STARTER_SKIN);
      for (const k of want) if (!s.skins.owned.includes(k)) s.skins.owned.push(k);
      if (equipKey && s.skins.owned.includes(equipKey)) s.skins.equip = equipKey;
      if (global.ArrowRenderer) global.ArrowRenderer.setSkin(s.skins.equip);
    }

    // ---------------------------------------------------------------- buying
    buy(id, offerName) {
      const b = B();
      if (!b || this.busy) return;
      this.sfx();
      this.busy = true;
      this.track('iap_offer_tapped', { offer: offerName || id, product: id });
      return b.buy(id).then((r) => {
        this.busy = false;
        if (r.ok) {
          if (document.getElementById('modalIap').classList.contains('open') && (r.id === this.offer?.buy || r.id === this.offer?.alt)) this.closeOffer();
        } else if (r.pending) {
          this.toast('Payment pending: your items arrive when it is done.');
        } else if (!r.cancelled) {
          this.toast(r.code === 'NETWORK_ERROR' || r.code === 'SERVICE_UNAVAILABLE' ? 'No connection to Google Play. Try again.' : 'Purchase failed. Please try again.');
        }
        this.refresh();
        return r;
      });
    }

    restore() {
      const b = B();
      if (!b) return;
      this.sfx();
      b.restore().then((ids) => {
        this.syncSkins(null);
        this.game.persistSave();
        this.toast(ids && ids.length ? 'Purchases restored.' : 'No purchases to restore.');
        this.refresh();
      });
    }

    toast(text) {
      if (this.game.adRewards) this.game.adRewards.toast(text);
    }

    // ---------------------------------------------------------------- UI state
    refresh() {
      const on = this.available();
      document.body.classList.toggle('has-iap', on);
      if (on) this.syncSkins(null);
      const $ = (id) => document.getElementById(id);
      // coin shop packs
      const packs = $('iapPacks');
      if (packs) {
        packs.style.display = on ? '' : 'none';
        for (const p of PACKS) {
          const row = packs.querySelector('[data-pack="' + p.id + '"]');
          if (!row) continue;
          row.querySelector('.ip-coins').textContent = packCoins(p.id).toLocaleString('en-US');
          row.querySelector('.ip-price').textContent = this.price(p.id) || '…';
        }
        const na = $('iapShopNoAds');
        if (na) na.style.display = on && !this.noAdsOwned() ? '' : 'none';
      }
      this.syncCoinCard();
      // home buttons
      const noAdsBtn = $('btnOfferNoAds');
      if (noAdsBtn) noAdsBtn.style.display = on && !this.noAdsOwned() && this.finished() >= T('iap.noAdsLevel', 6) ? '' : 'none';
      const starterBtn = $('btnOfferStarter');
      if (starterBtn) starterBtn.style.display = on && this.starterLive() ? '' : 'none';
      this.tickTimer();
      // settings rows
      const rNoAds = $('btnSettingsNoAds');
      if (rNoAds) rNoAds.style.display = on && !this.inGameSettings && !this.noAdsOwned() ? '' : 'none';
      const rRestore = $('btnRestore');
      if (rRestore) rRestore.style.display = on && !this.inGameSettings ? '' : 'none';
    }

    // ---------------------------------------------------------------- coin shop (inside adRewards' Free Coins popup)
    buildCoinShop() {
      const card = document.querySelector('#modalCoins .coins-card');
      if (!card) return;
      // everything but the ribbon and the close button scrolls (index.html .pop-scroll)
      const scroll = document.createElement('div');
      scroll.className = 'pop-scroll scroll-y'; // scroll-y: viewport.js lets touch drags through (blocked elsewhere)
      [...card.children].forEach((el) => { if (!el.classList.contains('ribbon') && !el.classList.contains('modal-close')) scroll.appendChild(el); });
      card.appendChild(scroll);
      const box = document.createElement('div');
      box.id = 'iapPacks';
      box.className = 'iap-packs';
      let html = '<div class="iap-head">COIN PACKS</div>';
      for (const p of PACKS) {
        html += '<button class="iap-pack press" data-pack="' + p.id + '">' +
          (p.label ? '<span class="ip-label">' + p.label + '</span>' : '') +
          '<span class="ip-left">' + coinImg + '<b class="ip-coins"></b>' + (p.bonus ? '<i class="ip-bonus">' + p.bonus + '</i>' : '') + '</span>' +
          '<span class="ip-price"></span></button>';
      }
      html += '<button id="iapShopNoAds" class="iap-pack iap-pack-noads press"><span class="ip-left"><span class="ip-ico">' + NO_ADS_ART + '</span><b>No Ads</b></span><span class="ip-price ip-go">VIEW</span></button>';
      box.innerHTML = html;
      scroll.appendChild(box);
      box.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-pack]');
        if (btn) { this.buy(btn.dataset.pack, 'coin_shop'); return; }
        if (e.target.closest('#iapShopNoAds')) {
          this.sfx();
          if (this.game.adRewards) this.game.adRewards.close('modalCoins');
          this.openNoAds('coin_shop');
        }
      });
    }

    /** Free part of the popup (video + chest) only where rewarded ads exist; title follows what is inside. */
    syncCoinCard() {
      const card = document.querySelector('#modalCoins .coins-card');
      if (!card) return;
      const ar = this.game.adRewards;
      const free = !!(ar && ar.available()) && T('features.freeCoins', true) !== false;
      card.classList.toggle('no-free', !free);
      const rib = card.querySelector('.ribbon');
      if (rib && rib.firstChild) rib.firstChild.textContent = this.available() ? 'COIN SHOP' : 'FREE COINS';
    }

    /** adRewards.openCoins asks: may the popup open at all? */
    canOpenCoins() { return this.available(); }

    // ---------------------------------------------------------------- home buttons (left column, under spin / chest)
    buildHomeButtons() {
      // own column on the RIGHT (spin + chest stay on the left): three buttons in one column covered the logo
      const col = document.createElement('div');
      col.className = 'home-offers home-offers-right';
      const home = document.getElementById('screenHome');
      const left = home.querySelector('.home-offers');
      home.insertBefore(col, left ? left.nextSibling : null);
      const tmp = document.createElement('div');
      tmp.innerHTML =
        '<button id="btnOfferNoAds" class="offer-btn iap-btn" aria-label="Remove ads" style="display:none"><span class="ob-art">' + NO_ADS_ART + '</span><span class="ob-label">NO ADS</span></button>' +
        '<button id="btnOfferStarter" class="offer-btn iap-btn starter" aria-label="Starter pack" style="display:none"><span class="ob-art">' + GIFT_ART + '</span><span class="ob-label" id="obStarterTime">48:00</span><i class="dot"></i></button>';
      while (tmp.firstElementChild) col.appendChild(tmp.firstElementChild);
      document.getElementById('btnOfferNoAds').addEventListener('click', () => { this.sfx(); this.openNoAds('home'); });
      document.getElementById('btnOfferStarter').addEventListener('click', () => { this.sfx(); this.openStarter('home'); });
    }

    starterEnd() { return this.st.starterAt + T('iap.starterHours', 48) * 3600 * 1000; }
    starterLive() {
      const st = this.st;
      if (st.starterOff || !st.starterAt || this.owns(STARTER) || this.owns(BUNDLE)) return false;
      if (Date.now() >= this.starterEnd()) { st.starterOff = true; this.game.persistSave(); return false; }
      return true;
    }

    tickTimer() {
      const live = this.st.starterAt && !this.st.starterOff;
      if (!live) return;
      const left = Math.max(0, this.starterEnd() - Date.now());
      const h = Math.floor(left / 3600000), m = Math.floor((left % 3600000) / 60000), s = Math.floor((left % 60000) / 1000);
      const short = h > 0 ? h + 'h ' + String(m).padStart(2, '0') + 'm' : m + ':' + String(s).padStart(2, '0');
      const lbl = document.getElementById('obStarterTime');
      if (lbl && lbl.textContent !== short) lbl.textContent = short; // once a minute, not every second
      const t = document.getElementById('iapTimer');
      if (t && this.offer && this.offer.name === 'starter') t.textContent = '⏱ Ends in ' + (h > 0 ? h + 'h ' + m + 'm ' + s + 's' : m + 'm ' + s + 's');
      if (left <= 0) this.refresh();
    }

    /** Home screen shown (arrowGame showScreen): maybe start the Starter Pack, at most one paid popup a session. */
    onHome() {
      this.refresh();
      if (!this.available()) return;
      const st = this.st;
      if (st.starterAt || st.starterOff || st.paid) return;
      const due = this.finished() >= T('iap.starterLevel', 9) - 1 || st.failed;
      if (!due) return;
      if (this.game.guide && this.game.guide.pending()) return; // a new home button is being shown: next visit
      st.starterAt = Date.now();
      this.game.persistSave();
      this.refresh();
      if (!this.offerShownThisSession) setTimeout(() => {
        if (this.game.screen === 'home' && !document.querySelector('.overlay.open')) this.openStarter('auto');
      }, 700);
    }

    /** Fail screen opened (counts for the Starter Pack trigger). */
    onFail() {
      if (!this.st.failed) { this.st.failed = true; this.game.persistSave(); }
    }

    // ---------------------------------------------------------------- offer popup
    showOffer(o) {
      const $ = (id) => document.getElementById(id);
      this.offer = o;
      this.offerShownThisSession = true;
      $('iapRibbon').firstChild.textContent = o.title;
      $('iapRibbon').className = 'ribbon ' + o.color + ' shine';
      $('iapArt').innerHTML = o.art;
      $('iapHeroTag').textContent = o.heroTag || '';
      $('iapHeroTag').style.display = o.heroTag ? '' : 'none';
      $('iapText').innerHTML = o.text;
      $('iapBody').innerHTML = o.body;
      $('iapValue').innerHTML = o.value || '';
      $('iapValue').style.display = o.value ? '' : 'none';
      $('iapBuyLabel').textContent = o.label;
      $('iapBuyPrice').textContent = this.price(o.buy) || '…';
      const alt = $('iapAlt');
      alt.style.display = o.alt ? '' : 'none';
      if (o.alt) {
        $('iapAltTag').textContent = o.altTag;
        $('iapAltTitle').innerHTML = o.altTitle;
        $('iapAltBody').innerHTML = o.altBody;
        $('iapAltLabel').textContent = o.altLabel;
        $('iapAltPrice').textContent = this.price(o.alt) || '…';
      }
      $('iapTimer').style.display = o.name === 'starter' ? '' : 'none';
      const sc = document.querySelector('#modalIap .pop-scroll');
      if (sc) sc.scrollTop = 0;
      this.tickTimer();
      // the close button fades in after a moment, so the offer gets a look before it can be dismissed
      const card = document.querySelector('#modalIap .iap-card');
      card.classList.add('late-close');
      clearTimeout(this.closeTimer);
      this.closeTimer = setTimeout(() => card.classList.remove('late-close'), CLOSE_DELAY_MS);
      $('modalIap').classList.add('open');
      this.game.sound.play('popup');
      this.drawSkinPreviews();
      // a level running behind the popup waits (the after-ad No Ads popup can open as a level starts)
      const g = this.game;
      this.pausedByOffer = false;
      if (g.state && g.state.status === 'playing' && g.screen === 'game' && !g.paused) { g.paused = true; this.pausedByOffer = true; }
      this.track('iap_offer_shown', { offer: o.name, from: o.from });
    }

    closeOffer() {
      document.getElementById('modalIap').classList.remove('open');
      this.offer = null;
      if (this.pausedByOffer) {
        this.pausedByOffer = false;
        this.game.paused = false;
        this.game.lastTime = performance.now();
      }
      this.refresh();
    }

    // ---- what the player gets, as picture tiles ----
    tile(icon, amount, label, extra) {
      return '<div class="rw-tile' + (extra ? ' ' + extra : '') + '"><div class="rw-ico">' + icon + '</div><b class="rw-amt">' + amount + '</b><span class="rw-lbl">' + label + '</span></div>';
    }
    coinTile(n, extra) { return this.tile(coinImg, n.toLocaleString('en-US'), 'Coins', extra); }
    boosterTile(k, n) {
      return this.tile('<span class="rw-ball ' + BOOSTER_COLOR[k] + '"><svg class="ico"><use href="' + ICON[k] + '"/></svg></span>', '×' + n, BOOSTER_NAMES[k]);
    }
    skinTile(key, name) {
      return this.tile('<span class="iap-skin" data-skin-preview="' + key + '"></span>', name, 'Thread', 'rw-skin') .replace('<div class="rw-tile rw-skin">', '<div class="rw-tile rw-skin"><i class="rw-excl">ONLY HERE</i>');
    }
    starterTiles() {
      const k = starterBoosters();
      return '<div class="rw-grid">' + this.coinTile(T('iap.starterCoins', 1000), 'rw-wide') + this.skinTile(STARTER_SKIN, 'Pearl') +
        this.boosterTile('hint', k.hint) + this.boosterTile('cut', k.cut) + this.boosterTile('spool', k.spool) + '</div>';
    }

    // ---- honest value: what the same items would cost in the coin shop (best coin rate), from Play's prices ----
    amount(id) {
      const b = B();
      const p = b && b.product(id);
      if (!p) return 0;
      if (p.priceMicros > 0) return p.priceMicros / 1e6;
      const n = parseFloat(String(p.price || '').replace(/[^0-9.]/g, '')); // simulated store: "$2.99"
      return isFinite(n) ? n : 0;
    }
    money(v, id) {
      const b = B();
      const p = b && b.product(id);
      const cur = (p && p.currency) || 'USD';
      try { return new Intl.NumberFormat(undefined, { style: 'currency', currency: cur, maximumFractionDigits: v >= 100 ? 0 : 2 }).format(v); } catch (_) { return v.toFixed(2); }
    }
    coinRate() {
      let best = 0;
      for (const p of PACKS) {
        const a = this.amount(p.id), c = packCoins(p.id);
        if (a > 0 && c > 0 && (!best || a / c < best)) best = a / c;
      }
      return best; // money per coin at the cheapest pack (never overstates the value)
    }
    starterWorth() {
      const rate = this.coinRate();
      if (!rate) return 0;
      const info = this.game.boosterInfo || {};
      let coins = T('iap.starterCoins', 1000);
      for (const [k, n] of Object.entries(starterBoosters())) coins += n * ((info[k] && info[k].price) || 0);
      return coins * rate;
    }
    /** "Worth <s>$3.71</s> · SAVE 46%" when the pack really is cheaper than the coin shop by at least 10%. */
    valueLine(id, worth) {
      const price = this.amount(id);
      if (!price || !worth || price >= worth * 0.9) return '';
      const save = Math.round((1 - price / worth) * 100);
      return '<span>Worth <s>' + this.money(worth, id) + '</s></span><b class="iap-save">SAVE ' + save + '%</b>';
    }
    /** bundle vs buying No Ads + Starter Pack separately: "SAVE 20%" only when it is really cheaper. */
    bundleTag() {
      const a = this.amount(NO_ADS) + this.amount(STARTER), b = this.amount(BUNDLE);
      if (!a || !b || b >= a * 0.95) return 'EVERYTHING IN ONE';
      return 'SAVE ' + Math.round((1 - b / a) * 100) + '%';
    }

    openNoAds(from) {
      if (!this.available() || this.noAdsOwned()) return;
      const check = (t) => '<li><i class="ck"><svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></i>' + t + '</li>';
      const k = starterBoosters();
      this.showOffer({
        name: 'no_ads', from, title: 'NO ADS', color: 'gold', art: NO_ADS_ART, heroTag: 'FOREVER',
        text: '<b>Play without interruptions</b>',
        body: '<ul class="iap-checks">' + check('No banner at the bottom') + check('No ads between levels') + '</ul>' +
          '<div class="rw-grid rw-two">' + this.coinTile(T('iap.noAdsCoins', 500)) + this.skinTile(NO_ADS_SKIN, 'Golden') + '</div>' +
          '<div class="iap-note">Bonus videos stay optional, so free coins are still yours.</div>',
        buy: NO_ADS, label: 'REMOVE ADS',
        alt: BUNDLE, altLabel: 'GET BOTH', altTag: this.bundleTag(),
        altTitle: '<b>No Ads + Starter Kit</b>',
        altBody: '<div class="rw-mini">' +
          '<span>' + coinImg + '<b>' + (T('iap.noAdsCoins', 500) + T('iap.starterCoins', 1000)).toLocaleString('en-US') + '</b></span>' +
          ['hint', 'cut', 'spool'].map((b) => '<span><i class="rw-ball ' + BOOSTER_COLOR[b] + '"><svg class="ico"><use href="' + ICON[b] + '"/></svg></i><b>×' + k[b] + '</b></span>').join('') +
          '<span><i class="iap-skin" data-skin-preview="' + NO_ADS_SKIN + '"></i><i class="iap-skin" data-skin-preview="' + STARTER_SKIN + '"></i></span></div>'
      });
    }

    openStarter(from) {
      if (!this.available() || !this.starterLive()) return;
      this.showOffer({
        name: 'starter', from, title: 'STARTER PACK', color: 'purple', art: GIFT_ART, heroTag: 'ONE-TIME OFFER',
        text: '<b>A head start for new players</b>',
        body: this.starterTiles(),
        value: this.valueLine(STARTER, this.starterWorth()),
        buy: STARTER, label: 'GET IT'
      });
    }

    drawSkinPreviews() {
      if (!global.ArrowRenderer || !global.ArrowRenderer.drawRopeSample) return;
      document.querySelectorAll('#modalIap [data-skin-preview]').forEach((el) => {
        const cv = document.createElement('canvas');
        cv.width = 120; cv.height = 46;
        el.innerHTML = '';
        el.appendChild(cv);
        global.ArrowRenderer.drawRopeSample(cv, el.dataset.skinPreview, 'pink');
      });
    }

    // ---------------------------------------------------------------- fail screen: coins + continue in one tap
    buildFailButton() {
      const btns = document.querySelector('#overlayFail .continue-btns');
      if (!btns) return;
      const b = document.createElement('button');
      b.id = 'btnContinueIap';
      b.className = 'btn-primary btn-orange btn-continue btn-continue-iap';
      b.style.display = 'none';
      b.innerHTML = '<span class="cip-main">' + coinImg + '<b id="cipCoins">300</b> + <span id="cipWhat">+1 PIN</span></span><span id="cipPrice" class="iap-price"></span>';
      btns.appendChild(b);
      b.addEventListener('click', () => this.buyContinue());
    }

    /** arrowGame.showFail: true when the pack button is shown (so the countdown runs for it too). */
    syncFail(short, room, hearts) {
      const b = document.getElementById('btnContinueIap');
      if (!b) return false;
      const show = short && room && this.available();
      b.style.display = show ? '' : 'none';
      if (show) {
        document.getElementById('cipCoins').textContent = packCoins(CONTINUE_PACK);
        document.getElementById('cipWhat').textContent = hearts ? 'CONTINUE ❤' : 'CONTINUE';
        const price = this.price(CONTINUE_PACK) || '…';
        document.getElementById('cipPrice').textContent = price;
        b.classList.toggle('long', price.length + (hearts ? 2 : 0) > 9);
        this.track('iap_offer_shown', { offer: 'continue_pack', from: 'fail' });
      }
      return show;
    }

    buyContinue() {
      const g = this.game;
      g.stopCountdown();
      const p = this.buy(CONTINUE_PACK, 'continue_pack');
      if (!p) return;
      p.then((r) => {
        const s = g.state;
        if (!r || !r.ok || !s || s.status !== 'lost') return;
        // coins arrived through onPurchase: continue at once if they cover it, else let the player choose
        if (g.canAffordContinue()) { g.failChoiceIap = true; g.continueAfterFail(false); }
        else g.showFail();
      });
    }

    // ---------------------------------------------------------------- settings rows (home Settings only)
    buildSettingsRows() {
      const anchor = document.getElementById('btnPrivacy');
      if (!anchor) return;
      const tmp = document.createElement('div');
      tmp.innerHTML =
        '<button id="btnSettingsNoAds" class="setting-row setting-link press" type="button" style="display:none"><span class="lbl"><i class="orange iap-ico">' + NO_ADS_ART + '</i>Remove Ads</span><svg class="ico chev"><use href="#i-chev"/></svg></button>' +
        '<button id="btnRestore" class="setting-row setting-link press" type="button" style="display:none"><span class="lbl"><i class="blue"><svg class="ico"><use href="#i-restart"/></svg></i>Restore Purchases</span><svg class="ico chev"><use href="#i-chev"/></svg></button>';
      const parent = anchor.parentNode;
      while (tmp.firstElementChild) parent.insertBefore(tmp.firstElementChild, anchor);
      document.getElementById('btnSettingsNoAds').addEventListener('click', () => {
        this.sfx();
        document.getElementById('modalSettings').classList.remove('open');
        this.game.sound.setMuffled(false);
        this.openNoAds('settings');
      });
      document.getElementById('btnRestore').addEventListener('click', () => this.restore());
    }

    /** arrowGame.openSettings: no purchase rows in the pause menu (no paid offers during play). */
    syncSettings(inGame) {
      this.inGameSettings = !!inGame;
      this.refresh();
    }

    // ---------------------------------------------------------------- No Ads popup after an interstitial
    wrapCommercialBreak() {
      const P = global.Platform;
      if (!P || typeof P.commercialBreak !== 'function' || P._iapWrapped) return;
      const orig = P.commercialBreak.bind(P);
      P._iapWrapped = true;
      P.commercialBreak = (level) => orig(level).then((shown) => {
        if (shown === true) this.afterInterstitial();
        return shown;
      });
    }

    // An interstitial just closed: open the No Ads popup (owner, 2026-12-17; was a toast). The first interstitial a
    // player ever sees, then at most once every iap.noAdsPopupEvery sessions, never twice in a session, and not when
    // another paid popup (Starter Pack) already showed this session. save.iap.toastSession = session it last showed.
    afterInterstitial() {
      const st = this.st;
      if (!this.available() || this.noAdsOwned() || this.toastShownThisSession || this.offerShownThisSession) return;
      if (st.toastSession && st.sessions - st.toastSession < T('iap.noAdsPopupEvery', 3)) return;
      this.toastShownThisSession = true;
      st.toastSession = st.sessions;
      this.game.persistSave();
      // the game moves on after the ad (next level, retry, map): wait until its transition and any intro popup
      // (new mechanic, booster unlock) are done, then open; give up after ~10 s
      let tries = 0;
      const tryOpen = () => {
        if (this.noAdsOwned() || !this.available()) return;
        const busy = document.querySelector('.overlay.open, .hs-pv') || (this.game.platform && this.game.platform.adBusy()) || this.game.transitioning;
        if (busy) { if (++tries < 25) setTimeout(tryOpen, 400); return; }
        this.openNoAds('interstitial');
      };
      setTimeout(tryOpen, 900);
    }
  }

  IapStore.PRODUCTS = { NO_ADS, BUNDLE, STARTER, PACKS: PACKS.map((p) => p.id) };
  global.IapStore = IapStore;
})(window);
