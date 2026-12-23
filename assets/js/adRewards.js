// Rewarded-ad features: every "watch a video for something nice" in the game lives here, except the
// win-screen multiplier and the fail-screen free pin (arrowGame.js) and the daily-gift x2
// (dailyReward.js), which use watch() from this file too.
//
//   Free Coins   coin pills get a "+": watch a video for coins (daily cap "coins")
//   Video Chest  watch 3 videos in a day (any placement) and open a chest: coins + boosters
//   Lucky Spin   prize wheel: 1 free spin a day, more spins for a video (cap "spin")
//   Booster      out of a booster AND short of coins: watch a video for 2 free charges
//   Start boost  HARD / SUPER HARD levels: start with an extra pin for a video, or for coins (+ a Hint)
//
// Ads go through Platform.rewarded(placement) -> HSCore.Ads (caps in hscore.config.js).
// Nothing here shows when no rewarded ad is possible (Platform.hasRewarded()).
//
//   save.ads = { day: 'YYYY-MM-DD', watched: n, chest: bool (claimed today), spin: bool (free spin used today) }
(function (global) {
  'use strict';

  // Video Chest goal / coins and the Free Coins amount: Remote Config (assets/js/remoteTuning.js economy.*).
  // Lucky Spin / Free Coins as a whole: features.luckySpin / freeCoins (body classes rc-no-*, arrowGame applyTuning).
  const T = (path, fb) => (global.Tuning ? global.Tuning.get(path) : fb);
  const chestGoal = () => T('economy.chestVideos', 3);
  const CHEST_BOOSTERS = { hint: 1, cut: 1 };
  const chestCoins = () => T('economy.chestCoins', 150);
  const COINS_PER_AD = (level) => Math.round((40 + Math.min(60, Math.floor(level / 5) * 5)) * T('economy.videoCoinsMult', 1));
  const BOOSTER_AD_COUNT = 2;
  // wheel: clockwise from the top; weight = chance
  const WHEEL = [
    { coins: 25, w: 22, c: '#FF6B8A' },
    { booster: 'hint', n: 1, w: 14, c: '#FFC531' },
    { coins: 50, w: 18, c: '#2ED8A3' },
    { booster: 'cut', n: 1, w: 8, c: '#7EB6FF' },
    { coins: 100, w: 10, c: '#B58CFF' },
    { coins: 40, w: 16, c: '#FF9F43' },
    { booster: 'spool', n: 1, w: 8, c: '#4FD1E8' },
    { coins: 250, w: 4, c: '#FFD23F', jackpot: true }
  ];
  const ICON = { hint: '#i-bulb', cut: '#i-scissors', spool: '#i-spool', reveal: '#i-eye', magnet: '#i-magnet', shuffle: '#i-shuffle' };

  function today() {
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  // time until the next day (new Video Chest): "7h", in the last hour "25m"
  function untilTomorrow() {
    const d = new Date();
    const min = Math.max(1, Math.ceil((new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1) - d) / 60000));
    return min >= 60 ? Math.floor(min / 60) + 'h' : min + 'm';
  }
  const coinImg = '<img src="assets/UI/Icon-Coin-Button.svg" alt="" />';
  const adIco = '<svg class="ico ad-ico"><use href="#i-video"/></svg>';

  // the chest once today's reward is collected: lid up, empty (CSS class "opened" swaps the two)
  const CHEST_OPEN = '<g class="chest-open" stroke="#5E3410" stroke-width="3" stroke-linejoin="round"><path d="M11 13c0-7 8-11 21-11s21 4 21 11z" fill="#C98A48"/>' +
    '<path d="M6 31l6-18h40l6 18z" fill="#4A2810"/><path d="M6 31h52v19a4 4 0 0 1-4 4H10a4 4 0 0 1-4-4z" fill="#B8763A"/><path d="M27 31h10v7a3 3 0 0 1-3 3h-4a3 3 0 0 1-3-3z" fill="#FFD23F"/></g>';

  const MARKUP = `
    <div id="modalCoins" class="overlay">
      <div class="modal-card coins-card">
        <div class="ribbon gold shine">FREE COINS<i class="ribbon-sheen"></i></div>
        <button id="btnCoinsClose" class="modal-close press" aria-label="Close"><svg class="ico"><use href="#i-close"/></svg></button>
        <div class="coin-stack"><span>${coinImg}</span><span>${coinImg}</span><span>${coinImg}</span></div>
        <p class="daily-sub">Watch a short video and get <b id="coinsAdAmount">50</b> coins.</p>
        <button id="btnCoinsAd" class="btn-ad hs-btn-ad">${adIco}<span>GET <b id="coinsAdAmount2">50</b></span>${coinImg}</button>
        <div id="coinsAdLeft" class="ad-left">8 left today</div>
        <div class="chest-box">
          <div class="chest-art" id="chestArt"><svg viewBox="0 0 64 56"><g class="chest-shut"><path d="M6 24h52v26a4 4 0 0 1-4 4H10a4 4 0 0 1-4-4z" fill="#B8763A" stroke="#5E3410" stroke-width="3"/><path d="M6 24c0-12 10-20 26-20s26 8 26 20z" fill="#D99A55" stroke="#5E3410" stroke-width="3"/><rect x="27" y="20" width="10" height="14" rx="3" fill="#FFD23F" stroke="#5E3410" stroke-width="3"/><path d="M6 30h52M20 6v48M44 6v48" stroke="#5E3410" stroke-opacity="0.35" stroke-width="2.5"/></g>${CHEST_OPEN}</svg></div>
          <div class="chest-info">
            <div class="k">VIDEO CHEST</div>
            <div class="v" id="chestText">Watch 3 videos today</div>
            <div class="bar"><i id="chestBar"></i></div>
          </div>
          <button id="btnChestOpen" class="btn-primary btn-small" disabled>OPEN</button>
        </div>
      </div>
    </div>

    <div id="modalSpin" class="overlay">
      <div class="modal-card spin-card">
        <div class="ribbon purple shine">LUCKY SPIN<i class="ribbon-sheen"></i></div>
        <button id="btnSpinClose" class="modal-close press" aria-label="Close"><svg class="ico"><use href="#i-close"/></svg></button>
        <div class="wheel-wrap">
          <div class="wheel-pointer"></div>
          <div id="wheel" class="wheel"></div>
          <div class="wheel-hub"></div>
        </div>
        <button id="btnSpinFree" class="btn-primary">SPIN · FREE</button>
        <button id="btnSpinAd" class="btn-ad hs-btn-ad">${adIco}<span>SPIN AGAIN</span></button>
        <div id="spinLeft" class="ad-left"></div>
      </div>
    </div>

    <div id="modalAdOffer" class="overlay">
      <div class="modal-card offer-card">
        <div id="offerRibbon" class="ribbon blue shine">FREE BOOSTER<i class="ribbon-sheen"></i></div>
        <button id="btnOfferClose" class="modal-close press" aria-label="Close"><svg class="ico"><use href="#i-close"/></svg></button>
        <div class="modal-art"><div class="sunburst small cool"></div><div id="offerIcon" class="offer-icon"></div></div>
        <p id="offerText"></p>
        <button id="btnOfferAd" class="btn-ad hs-btn-ad">${adIco}<span id="offerBtnText">GET 2 FREE</span></button>
        <div id="offerCoins" class="offer-coins"></div>
        <button id="btnOfferNo" class="link-btn">No thanks</button>
      </div>
    </div>`;

  const SIDE = `
    <div class="home-offers">
      <button id="btnOfferSpin" class="offer-btn spin hs-btn-ad" aria-label="Lucky spin"><span class="ob-art"><svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="17" fill="#FFFFFF" stroke="#5E3410" stroke-width="3"/><path d="M20 20L20 3A17 17 0 0 1 34.7 11.5Z" fill="#FF6B8A"/><path d="M20 20L34.7 11.5A17 17 0 0 1 34.7 28.5Z" fill="#FFC531"/><path d="M20 20L34.7 28.5A17 17 0 0 1 20 37Z" fill="#2ED8A3"/><path d="M20 20L20 37A17 17 0 0 1 5.3 28.5Z" fill="#7EB6FF"/><path d="M20 20L5.3 28.5A17 17 0 0 1 5.3 11.5Z" fill="#B58CFF"/><path d="M20 20L5.3 11.5A17 17 0 0 1 20 3Z" fill="#FF9F43"/><circle cx="20" cy="20" r="5" fill="#FFD23F" stroke="#5E3410" stroke-width="2.5"/></svg></span><span class="ob-label">SPIN</span><i class="dot"></i></button>
      <button id="btnOfferChest" class="offer-btn chest hs-btn-ad" aria-label="Free coins and video chest"><span class="ob-art"><svg viewBox="0 0 64 56"><g class="chest-shut"><path d="M6 24h52v26a4 4 0 0 1-4 4H10a4 4 0 0 1-4-4z" fill="#B8763A" stroke="#5E3410" stroke-width="3"/><path d="M6 24c0-12 10-20 26-20s26 8 26 20z" fill="#D99A55" stroke="#5E3410" stroke-width="3"/><rect x="27" y="20" width="10" height="14" rx="3" fill="#FFD23F" stroke="#5E3410" stroke-width="3"/></g>${CHEST_OPEN}</svg></span><span class="ob-label" id="obChestLabel">0/3</span><i class="dot"></i></button>
    </div>`;

  class AdRewards {
    constructor(game) {
      this.game = game;
      const shell = document.querySelector('.app-shell');
      const fxTop = document.getElementById('fxTop');
      const tmp = document.createElement('div');
      tmp.innerHTML = MARKUP;
      while (tmp.firstElementChild) shell.insertBefore(tmp.firstElementChild, fxTop);
      const home = document.getElementById('screenHome');
      tmp.innerHTML = SIDE;
      home.insertBefore(tmp.firstElementChild, home.children[2] || null);

      // "+" on every coin pill: opens Free Coins
      document.querySelectorAll('.coin-pill').forEach((pill) => {
        if (pill.querySelector('.coin-plus')) return;
        const plus = document.createElement('button');
        plus.className = 'coin-plus'; // hidden by CSS when there is neither a rewarded ad nor a store (has-iap)
        plus.setAttribute('aria-label', 'Coin shop');
        plus.innerHTML = '<svg class="ico"><use href="#i-plus"/></svg>';
        plus.addEventListener('click', (e) => { e.stopPropagation(); this.sfx(); this.openCoins(); });
        pill.appendChild(plus);
      });

      this.buildWheel();
      const $ = (id) => document.getElementById(id);
      $('btnCoinsClose').addEventListener('click', () => { this.sfx(); this.close('modalCoins'); });
      $('btnCoinsAd').addEventListener('click', () => this.watchForCoins());
      $('btnChestOpen').addEventListener('click', () => this.openChest());
      $('btnSpinClose').addEventListener('click', () => { if (!this.spinning) { this.sfx(); this.close('modalSpin'); } });
      $('btnSpinFree').addEventListener('click', () => this.spin(false));
      $('btnSpinAd').addEventListener('click', () => this.spin(true));
      $('btnOfferClose').addEventListener('click', () => { this.sfx(); this.closeOffer(false); });
      $('btnOfferNo').addEventListener('click', () => { this.sfx(); this.closeOffer(false); });
      $('btnOfferAd').addEventListener('click', () => this.acceptOffer());
      $('btnOfferSpin').addEventListener('click', () => { this.sfx(); this.openSpin(); });
      $('btnOfferChest').addEventListener('click', () => { this.sfx(); this.openCoins(); });
      this.refresh();
    }

    sfx() { this.game.sound.play('button'); }
    available() { const p = this.game.platform; return !!(p && p.hasRewarded()); }
    left(placement) { const p = this.game.platform; return p ? p.rewardedLeft(placement) : 0; }

    get st() {
      const s = this.game.save;
      if (!s.ads || s.ads.day !== today()) s.ads = { day: today(), watched: 0, chest: false, spin: false };
      return s.ads;
    }

    // Show a rewarded ad. Resolves true when it paid out. Counts toward the Video Chest.
    watch(placement) {
      const g = this.game;
      if (!this.available()) return Promise.resolve(false);
      if (g.platform.adBusy()) return Promise.resolve(false);
      const wasPaused = g.paused;
      g.paused = true;
      return g.platform.rewarded(placement).then((ok) => {
        g.paused = wasPaused;
        g.lastTime = performance.now();
        if (ok) {
          this.st.watched++;
          // lifetime count for the video_watcher user property (arrowGame.syncUserProps)
          if (!g.save.stats) g.save.stats = { videos: 0 };
          g.save.stats.videos = (g.save.stats.videos | 0) + 1;
          if (g.syncUserProps) g.syncUserProps();
          g.persistSave();
          this.refresh();
          if (this.st.watched === chestGoal() && !this.st.chest) setTimeout(() => this.chestReadyHint(), 600);
        } else {
          this.toast(this.left(placement) <= 0 ? 'No more videos for this today' : 'No video available right now');
        }
        return ok;
      });
    }

    toast(text) {
      const g = this.game;
      if (g.state && document.getElementById('screenGame').classList.contains('active')) {
        g.state.toast = { text, t: 1.8 };
      } else if (global.HSCore && global.HSCore.Notice) {
        global.HSCore.Notice.show(text, { icon: 'info' });
      } else {
        const el = document.createElement('div');
        el.className = 'mini-toast';
        el.textContent = text;
        document.querySelector('.app-shell').appendChild(el);
        setTimeout(() => el.remove(), 2000);
      }
    }

    // home side buttons + coin "+" visibility + red dots
    refresh() {
      const on = this.available();
      document.body.classList.toggle('no-rewarded', !on);
      const st = this.st;
      const spinBtn = document.getElementById('btnOfferSpin');
      const chestBtn = document.getElementById('btnOfferChest');
      if (spinBtn) spinBtn.classList.toggle('ready', !st.spin);
      if (chestBtn) {
        chestBtn.classList.toggle('ready', st.watched >= chestGoal() && !st.chest);
        chestBtn.classList.toggle('opened', !!st.chest);
        document.getElementById('obChestLabel').textContent = st.chest ? untilTomorrow() : Math.min(st.watched, chestGoal()) + '/' + chestGoal();
      }
      if (document.getElementById('modalCoins').classList.contains('open')) this.renderCoins();
    }

    open(id) {
      const POPUP = { modalCoins: 'free_coins', modalSpin: 'lucky_spin' };
      if (POPUP[id] && global.Platform) global.Platform.track('popup_opened', { popup: POPUP[id], level: this.game.save.level });
      document.getElementById(id).classList.add('open');
      this.game.sound.play('popup');
      if (this.game.state && this.game.state.status === 'playing' && document.getElementById('screenGame').classList.contains('active')) {
        this.pausedByModal = !this.game.paused;
        this.game.paused = true;
      }
    }
    close(id) {
      document.getElementById(id).classList.remove('open');
      if (this.pausedByModal) {
        this.pausedByModal = false;
        this.game.paused = false;
        this.game.lastTime = performance.now();
      }
      this.refresh();
    }

    // ---------------------------------------------------------------- Free Coins + Video Chest
    coinsAmount() { return COINS_PER_AD(this.game.save.level); }

    renderCoins() {
      const $ = (id) => document.getElementById(id);
      const n = this.coinsAmount();
      $('coinsAdAmount').textContent = n;
      $('coinsAdAmount2').textContent = n;
      const left = this.left('coins');
      $('btnCoinsAd').disabled = left <= 0;
      $('coinsAdLeft').textContent = left === Infinity ? '' : left > 0 ? left + ' left today' : 'Come back tomorrow for more';
      const st = this.st;
      const k = Math.min(st.watched, chestGoal());
      $('chestBar').style.width = (k / chestGoal()) * 100 + '%';
      $('chestText').textContent = st.chest ? 'Opened! New chest tomorrow' : k >= chestGoal() ? 'Ready to open!' : 'Watch ' + chestGoal() + ' videos today · ' + k + '/' + chestGoal();
      $('btnChestOpen').disabled = !(k >= chestGoal() && !st.chest);
      $('chestArt').classList.toggle('ready', k >= chestGoal() && !st.chest);
      $('chestArt').classList.toggle('opened', !!st.chest);
    }

    openCoins() {
      const iap = this.game.iap;
      if (!this.available() && !(iap && iap.canOpenCoins())) return;
      if (iap) iap.refresh(); // paid packs + prices (iapStore.js)
      const sc = document.querySelector('#modalCoins .pop-scroll');
      if (sc) sc.scrollTop = 0;
      this.renderCoins();
      this.open('modalCoins');
    }

    watchForCoins() {
      this.sfx();
      const n = this.coinsAmount();
      this.watch('coins').then((ok) => {
        if (!ok) return;
        const g = this.game;
        g.save.coins += n;
        g.persistSave();
        if (global.Platform) global.Platform.earnCoins(n, 'ad_coins');
        g.flyCoins(document.getElementById('btnCoinsAd'), n, 8);
        g.sound.play('coin');
        this.renderCoins();
      });
    }

    chestReadyHint() {
      this.toast('🎁 Video Chest is ready to open!');
      this.refresh();
    }

    openChest() {
      const st = this.st;
      if (st.watched < chestGoal() || st.chest) return;
      const g = this.game;
      st.chest = true;
      g.save.coins += chestCoins();
      for (const [k, n] of Object.entries(CHEST_BOOSTERS)) g.save.boosters[k] = (g.save.boosters[k] || 0) + n;
      g.persistSave();
      if (global.Platform) {
        global.Platform.track('video_chest_opened', { level: g.save.level });
        global.Platform.earnCoins(chestCoins(), 'video_chest');
      }
      const art = document.getElementById('chestArt');
      art.classList.add('opening');
      setTimeout(() => art.classList.remove('opening'), 900);
      g.flyCoins(art, chestCoins(), 10);
      g.updateBoosterUI();
      g.sound.play('star3');
      if (global.UiFx) {
        const p = global.UiFx.at(art);
        global.UiFx.starBurst(p.x, p.y, 1.1);
        global.UiFx.sparkles(p.x, p.y, { count: 16, radius: 70, stagger: 0.4 });
      }
      this.toast('+' + chestCoins() + ' coins, +1 Hint, +1 Scissors!');
      this.renderCoins();
      this.refresh();
    }

    // ---------------------------------------------------------------- Lucky Spin
    buildWheel() {
      const wheel = document.getElementById('wheel');
      const seg = 360 / WHEEL.length;
      wheel.style.background = 'conic-gradient(' + WHEEL.map((p, i) => p.c + ' ' + (i * seg) + 'deg ' + ((i + 1) * seg) + 'deg').join(',') + ')';
      let html = '';
      WHEEL.forEach((p, i) => {
        const a = i * seg + seg / 2;
        const inner = p.coins ? coinImg + '<b>' + p.coins + '</b>' : '<svg class="ico"><use href="' + ICON[p.booster] + '"/></svg><b>×' + p.n + '</b>';
        html += '<div class="wheel-label' + (p.jackpot ? ' jackpot' : '') + '" style="transform: rotate(' + a + 'deg)"><span>' + inner + '</span></div>';
      });
      for (let i = 0; i < WHEEL.length; i++) html += '<i class="wheel-line" style="transform: rotate(' + i * seg + 'deg)"></i>';
      wheel.innerHTML = html;
      this.wheelAngle = 0;
    }

    renderSpin() {
      const st = this.st;
      const $ = (id) => document.getElementById(id);
      const free = !st.spin;
      $('btnSpinFree').style.display = free ? '' : 'none';
      const left = this.left('spin');
      $('btnSpinAd').style.display = free ? 'none' : '';
      $('btnSpinAd').disabled = left <= 0 || this.spinning;
      $('btnSpinFree').disabled = !!this.spinning;
      $('spinLeft').textContent = free ? 'One free spin every day' : left === Infinity ? '' : left > 0 ? left + ' video spins left today' : 'Come back tomorrow for a free spin';
    }

    openSpin() {
      this.renderSpin();
      this.open('modalSpin');
    }

    pickPrize() {
      const total = WHEEL.reduce((a, p) => a + p.w, 0);
      let r = Math.random() * total;
      for (let i = 0; i < WHEEL.length; i++) { r -= WHEEL[i].w; if (r <= 0) return i; }
      return 0;
    }

    async spin(viaAd) {
      if (this.spinning) return;
      this.sfx();
      if (viaAd) {
        const ok = await this.watch('spin');
        if (!ok) return;
      } else {
        if (this.st.spin) return;
        this.st.spin = true;
        this.game.persistSave();
      }
      this.spinning = true;
      this.renderSpin();
      const idx = this.pickPrize();
      const seg = 360 / WHEEL.length;
      // land the chosen segment under the top pointer, a little off-centre so it feels natural
      const jitter = (Math.random() - 0.5) * seg * 0.6;
      const target = 360 * 6 + (360 - (idx * seg + seg / 2)) + jitter;
      const from = this.wheelAngle % 360;
      const wheel = document.getElementById('wheel');
      const dur = 4200;
      const anim = wheel.animate([{ transform: 'rotate(' + from + 'deg)' }, { transform: 'rotate(' + (target) + 'deg)' }], { duration: dur, easing: 'cubic-bezier(0.12, 0.6, 0.15, 1)', fill: 'forwards' });
      // ticks that slow down with the wheel
      const t0 = performance.now();
      let lastSeg = -1;
      const tick = () => {
        if (!this.spinning) return;
        const k = Math.min(1, (performance.now() - t0) / dur);
        const cur = from + (target - from) * (1 - Math.pow(1 - k, 3.2));
        const s = Math.floor(cur / seg);
        if (s !== lastSeg) { lastSeg = s; this.game.sound.play('tick', 0.35); }
        if (k < 1) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
      await anim.finished;
      this.wheelAngle = target;
      wheel.style.transform = 'rotate(' + target + 'deg)';
      anim.cancel();
      this.spinning = false;
      this.grant(WHEEL[idx], wheel);
      this.renderSpin();
      this.refresh();
    }

    grant(p, fromEl) {
      const g = this.game;
      if (global.Platform) global.Platform.track('lucky_spin_prize', { coins: p.coins || 0, booster: p.booster || null, jackpot: !!p.jackpot });
      if (p.coins) {
        g.save.coins += p.coins;
        g.persistSave();
        if (global.Platform) global.Platform.earnCoins(p.coins, 'lucky_spin');
        g.flyCoins(fromEl, p.coins, p.jackpot ? 10 : 7);
      }
      if (p.booster) {
        g.save.boosters[p.booster] = (g.save.boosters[p.booster] || 0) + p.n;
        g.persistSave();
        g.updateBoosterUI();
      }
      g.sound.play(p.jackpot ? 'star3' : 'coin');
      if (global.UiFx) {
        const pt = global.UiFx.at(fromEl);
        global.UiFx.starBurst(pt.x, pt.y, p.jackpot ? 1.3 : 0.8);
      }
      const name = p.coins ? p.coins + ' coins' : (g.boosterInfo[p.booster] || {}).name || p.booster;
      this.toast((p.jackpot ? 'JACKPOT! ' : 'You won ') + (p.booster ? '+' + p.n + ' ' : '+') + name + '!');
    }

    // ---------------------------------------------------------------- one-off offers
    // generic "watch a video for X" popup; onYes runs after a successful ad.
    // opts.coins: [{ item, label, price, onBuy }] = the same or more for coins; only what the player can pay shows
    offer(opts) {
      const $ = (id) => document.getElementById(id);
      const video = this.available() && this.left(opts.placement) > 0;
      const coins = (opts.coins || []).filter((c) => this.game.save.coins >= c.price);
      if (!video && !coins.length) return false;
      $('btnOfferAd').style.display = video ? '' : 'none';
      const row = $('offerCoins');
      row.innerHTML = '';
      coins.forEach((c) => {
        const b = document.createElement('button');
        b.className = 'offer-coin press';
        b.dataset.item = c.item;
        b.innerHTML = '<b>' + c.label + '</b><span>' + coinImg + c.price + '</span>';
        b.addEventListener('click', () => this.payOffer(c));
        row.appendChild(b);
      });
      this.pending = opts;
      $('offerRibbon').firstChild.textContent = opts.title;
      $('offerRibbon').className = 'ribbon ' + (opts.color || 'blue') + ' shine';
      $('offerText').innerHTML = opts.text;
      $('offerBtnText').textContent = opts.button;
      $('offerIcon').innerHTML = opts.icon;
      this.open('modalAdOffer');
      return true;
    }

    acceptOffer() {
      const opts = this.pending;
      if (!opts) return;
      this.sfx();
      this.watch(opts.placement).then((ok) => {
        if (!ok) return;
        this.pending = null;
        this.close('modalAdOffer');
        opts.onYes();
      });
    }

    payOffer(c) {
      const g = this.game;
      if (!this.pending || g.save.coins < c.price) return;
      this.pending = null;
      g.save.coins -= c.price;
      if (global.Platform) global.Platform.spendCoins(c.price, c.item);
      g.updateCoinsUI(true);
      g.sound.play('coin');
      this.close('modalAdOffer');
      c.onBuy();
      g.persistSave();
    }

    closeOffer() {
      const opts = this.pending;
      this.pending = null;
      this.close('modalAdOffer');
      if (opts && opts.onNo) opts.onNo();
    }

    // out of a booster and short of coins
    offerBooster(key) {
      const g = this.game;
      const info = g.boosterInfo[key];
      return this.offer({
        placement: 'booster',
        title: 'FREE ' + info.name.toUpperCase(),
        color: 'purple',
        icon: '<span class="b-ring offer-ring"><svg class="ico main"><use href="' + ICON[key] + '"/></svg></span>',
        text: 'No ' + info.name + ' left! Watch a short video and get <b>' + BOOSTER_AD_COUNT + ' for free</b>.',
        button: 'GET ' + BOOSTER_AD_COUNT + ' FREE',
        onYes: () => {
          g.save.boosters[key] = (g.save.boosters[key] || 0) + BOOSTER_AD_COUNT;
          g.persistSave();
          g.updateBoosterUI();
          g.sound.play('sparkle');
          const btn = document.querySelector('.booster-tray .booster[data-booster="' + key + '"]');
          if (btn && global.UiFx) {
            const p = global.UiFx.at(btn.querySelector('.b-ring'));
            global.UiFx.pop(p.x, p.y, '#FFD23F');
            global.UiFx.sparkles(p.x, p.y, { count: 10, radius: 40 });
          }
        }
      });
    }

    // hard level just started: extra pin for a video or coins
    offerStartBoost() {
      const g = this.game;
      const s = g.state;
      if (!s || s.status !== 'playing' || s.startBoostOffered) return;
      s.startBoostOffered = true;
      const token = g.levelToken;
      const live = () => g.levelToken === token && g.state && g.state.status === 'playing';
      this.offer({
        coins: [
          { item: 'start_pin', label: '+1 PIN', price: T('economy.startPinPrice', 50), onBuy: () => {
            if (!live()) return;
            g.addDockSpool();
            g.state.toast = { text: '+1 Pin added!', t: 1.4 };
          } },
          { item: 'start_kit', label: '+1 PIN & HINT', price: T('economy.startKitPrice', 70), onBuy: () => {
            g.save.boosters.hint = (g.save.boosters.hint || 0) + 1;
            g.updateBoosterUI();
            if (!live()) return;
            g.addDockSpool();
            g.state.toast = { text: '+1 Pin and +1 Hint added!', t: 1.6 };
          } }
        ],
        placement: 'startBoost',
        title: (g.difficulty && g.difficulty.cls === 'super' ? 'SUPER HARD!' : 'HARD LEVEL!'),
        color: 'red',
        icon: '<span class="b-ring offer-ring"><svg class="ico main"><use href="#i-spool"/></svg></span>',
        text: 'Start with <b>one more pin</b> in the dock? It makes this level easier.',
        button: 'START WITH +1 PIN',
        onYes: () => {
          if (g.levelToken !== token || !g.state || g.state.status !== 'playing') return;
          g.addDockSpool();
          g.state.toast = { text: '+1 Pin added!', t: 1.4 };
        }
      });
    }
  }

  Object.defineProperty(AdRewards, 'CHEST_GOAL', { get: chestGoal });
  global.AdRewards = AdRewards;
})(window);
