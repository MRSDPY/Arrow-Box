// HomeGuide: teaches the home screen one feature at a time (Lucky Spin, Daily Gift, Album, Shop, Holders).
//
//   1. A level was won and a feature is new: NEXT LEVEL first opens the "NEW!" popup (popup once per
//      feature, one per win, and not before a level that opens with a popup of its own). SHOW ME goes home,
//      LATER goes on to the next level.
//   2. On the home screen a hand points at the new button until it is tapped (at most MAX_HANDS visits).
//   3. The first tap in the Shop gives one thread skin for free (Tuning guide.freeSkin, '' = none).
//   4. Win screen: a small "Daily gift" / "Free spin" / "New item for your room" chip, at most once a session.
//
// Save flags (save.seen): hgp_<key> popup shown, hgn_<key> home visits with the hand, hgd_<key> done.
// Features a player already had under the old unlock levels count as done (migrate()).
// Levels: Tuning unlocks.* and guide.spinLevel; guide.enabled false switches all of it off.
(function (global) {
  'use strict';

  const T = (path, fb) => (global.Tuning ? global.Tuning.get(path) : fb);
  const MAX_HANDS = 3;
  // unlock levels before 2026-12-19: those players have seen the feature already
  const OLD_LEVELS = { spin: 10, daily: 31, album: 11, skins: 51, holders: 61 };

  const FEATURES = [
    { key: 'spin', btn: 'btnOfferSpin', ribbon: 'LUCKY SPIN!', color: 'purple', icon: '#i-gift', art: '.ob-art',
      text: 'Spin the wheel <b>free every day</b> to win coins and boosters.', title: 'Lucky Spin', tip: 'Tap for your free spin' },
    { key: 'daily', btn: 'btnDaily', ribbon: 'DAILY GIFT!', color: 'purple', icon: '#i-gift',
      text: 'Get a <b>free gift every day</b>. Your first one is ready!', title: 'Daily Gift', tip: 'Tap to open your first gift' },
    { key: 'room', btn: 'btnRoom', ribbon: 'SEWING ROOM!', color: 'green', icon: '#i-room',
      text: 'Use your coins to fill your own room. <b>The first item is free!</b>', title: 'Sewing Room', tip: 'Tap to visit your room' },
    { key: 'album', btn: 'btnAlbum', ribbon: 'PICTURE ALBUM!', color: 'green', icon: '#i-book',
      text: 'Every picture you make is kept here. Fill a page to get <b>100 coins</b>!', title: 'Picture Album', tip: 'Tap to see your pictures' },
    { key: 'skins', btn: 'btnSkins', ribbon: 'SHOP OPEN!', color: 'blue', icon: '#i-spool',
      text: 'New looks for your threads, and booster packs that cost less.', title: 'Shop', tip: 'Tap to see what is new' },
    { key: 'holders', btn: 'btnSkins', ribbon: 'NEW HOLDERS!', color: 'blue', icon: '#i-spool',
      text: 'Your holders can have a new look too. Find them in the Shop.', title: 'Holder Looks', tip: 'Tap to see the new holders' }
  ];

  const MARKUP = `
    <div id="modalFeature" class="overlay">
      <div class="modal-card feature-card">
        <div id="featureRibbon" class="ribbon purple shine"><span></span><i class="ribbon-sheen"></i></div>
        <div class="modal-art"><div class="sunburst small cool"></div><div id="featureIcon" class="feature-icon"></div></div>
        <p id="featureText"></p>
        <button id="btnFeatureShow" class="btn-primary shine">SHOW ME</button>
        <button id="btnFeatureLater" class="link-btn">Later</button>
      </div>
    </div>`;

  class HomeGuide {
    constructor(game) {
      this.game = game;
      const shell = document.querySelector('.app-shell');
      const tmp = document.createElement('div');
      tmp.innerHTML = MARKUP;
      shell.insertBefore(tmp.firstElementChild, document.getElementById('fxTop'));
      this.coach = global.GameCoach ? new global.GameCoach(shell) : null;
      this.migrate();

      const $ = (id) => document.getElementById(id);
      $('btnFeatureShow').addEventListener('click', (e) => {
        game.sound.play('button');
        this.track('show');
        $('modalFeature').classList.remove('open');
        game.transition(() => { game.closeWin(); game.showScreen('home'); }, e);
      });
      $('btnFeatureLater').addEventListener('click', () => {
        game.sound.play('button');
        this.track('later');
        $('modalFeature').classList.remove('open');
        if (this.resume) this.resume();
      });
      $('winRemind').addEventListener('click', (e) => {
        game.sound.play('button');
        const what = this.reminder;
        if (game.platform) game.platform.track('win_reminder', { feature: what, step: 'tap' });
        Promise.resolve(game.transition(() => { game.closeWin(); if (what === 'room') game.room.show(); else game.showScreen('home'); }, e)).then(() => {
          if (game.screen !== 'home' || document.querySelector('.overlay.open')) return;
          if (what === 'spin') game.adRewards.openSpin();
          else if (game.daily) game.daily.open();
        });
      });
      // capture: runs before the button opens its popup, so a free skin is already owned when the Shop draws
      ['btnOfferSpin', 'btnDaily', 'btnAlbum', 'btnSkins', 'btnRoom'].forEach((id) => {
        const b = $(id);
        if (b) b.addEventListener('click', () => this.onFeatureTap(id), true);
      });
      // any tap puts the hand away; it is back on the next home visit if the button was not tapped
      document.addEventListener('pointerdown', () => { if (this.coach && this.coach.current) this.coach.hide(); }, { capture: true, passive: true });
    }

    get seen() { return this.game.save.seen; }
    get on() { return T('guide.enabled', true); }

    migrate() {
      const s = this.game.save;
      if (s.seen.hg_v1) return;
      s.seen.hg_v1 = true;
      for (const k of Object.keys(OLD_LEVELS)) if (s.level >= OLD_LEVELS[k]) s.seen['hgd_' + k] = true;
      if (s.seen.skins) s.seen.hgd_skins = true;
      if (s.seen.holderSkins) s.seen.hgd_holders = true;
      if (s.daily && s.daily.last) s.seen.hgd_daily = true;
    }

    unlocked(key) {
      const g = this.game;
      if (key === 'spin') return g.save.level >= T('guide.spinLevel', 7) && T('features.luckySpin', true) && !!(g.adRewards && g.adRewards.available());
      if (key === 'room') return !!(g.room && g.room.unlocked());
      return g.featureUnlocked(key);
    }

    // first feature that is open but was never used; skip = also leave out those whose hand / popup is used up
    next(skip) {
      if (!this.on) return null;
      return FEATURES.find((f) => !this.seen['hgd_' + f.key] && this.unlocked(f.key) && !(skip && skip(f))) || null;
    }
    /** The feature the hand would point at on this home visit (other automatic home popups wait for it). */
    pending() { return this.next((f) => (this.seen['hgn_' + f.key] | 0) >= MAX_HANDS); }

    track(step) {
      if (this.game.platform && this.current) this.game.platform.track('home_guide', { feature: this.current, step, level: this.game.save.level });
    }

    /** NEXT LEVEL was tapped. true = the "NEW!" popup took over; resume() runs on LATER. */
    beforeNextLevel(resume) {
      // one popup between two levels: when the next level opens with its own (booster, new thread), this one waits
      const g = this.game;
      if (g.state && g.levelHasIntro(g.state.level + 1)) return false;
      const f = this.next((x) => this.seen['hgp_' + x.key]);
      if (!f) return false;
      this.current = f.key;
      this.resume = resume;
      this.seen['hgp_' + f.key] = true;
      this.game.persistSave();
      const $ = (id) => document.getElementById(id);
      $('featureRibbon').className = 'ribbon ' + f.color + ' shine';
      $('featureRibbon').querySelector('span').textContent = f.ribbon;
      const art = f.art && $(f.btn) && $(f.btn).querySelector(f.art);
      $('featureIcon').innerHTML = art ? art.innerHTML : '<span class="icon-btn"><svg class="ico"><use href="' + f.icon + '"/></svg></span>';
      const gift = f.key === 'skins' && this.freeSkin();
      $('featureText').innerHTML = f.text + (gift ? ' <b>' + gift.name + ' is free for you!</b>' : '');
      $('modalFeature').classList.add('open');
      this.game.sound.play('popup');
      this.track('popup');
      setTimeout(() => {
        if (!global.UiFx || !$('modalFeature').classList.contains('open')) return;
        const p = global.UiFx.at($('featureIcon'));
        global.UiFx.sparkles(p.x, p.y, { count: 14, radius: 70, stagger: 0.5 });
      }, 650);
      return true;
    }

    /** Home screen shown: wait until it is really visible (loading screen, wipe, popups gone), then point. */
    onHome() {
      this.leave();
      let empty = 0;
      const check = () => {
        const g = this.game;
        if (g.screen !== 'home') return this.leave();
        if (g.transitioning || document.getElementById('boot') || document.querySelector('.overlay.open, .hs-pv')) return;
        const f = this.pending();
        if (!f) { // the spin button can still appear (ads start late): keep looking, but rarely after 10 s
          if (++empty === 25) { clearInterval(this.timer); this.timer = setInterval(check, 3000); }
          return;
        }
        clearInterval(this.timer);
        this.timer = 0;
        const btn = document.getElementById(f.btn);
        if (!this.coach || !btn || !btn.offsetParent) return;
        this.current = f.key;
        this.coach.show({
          id: 'home-' + f.key, title: f.title, text: f.tip, ttl: 10,
          at: () => { const r = btn.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; }
        });
        if (!this.coach.current) return;
        this.seen['hgn_' + f.key] = (this.seen['hgn_' + f.key] | 0) + 1;
        g.persistSave();
        this.track('hand');
      };
      this.timer = setInterval(check, 400);
    }

    leave() {
      clearInterval(this.timer);
      this.timer = 0;
      if (this.coach && this.coach.current) this.coach.hide();
    }

    onFeatureTap(btnId) {
      let changed = false;
      for (const f of FEATURES) {
        if (f.btn !== btnId || this.seen['hgd_' + f.key] || !this.unlocked(f.key)) continue;
        if (f.key === 'skins') this.giveFreeSkin();
        this.seen['hgd_' + f.key] = true;
        this.current = f.key;
        this.track('tap');
        changed = true;
      }
      if (changed) this.game.persistSave();
    }

    freeSkin() {
      const key = T('guide.freeSkin', 'silk');
      const sk = key && global.ThreadSkins && global.ThreadSkins.SKINS.find((x) => x.key === key && !x.premium);
      const st = this.game.save.skins;
      return sk && !(st && st.owned && st.owned.includes(key)) ? sk : null;
    }

    giveFreeSkin() {
      const sk = this.freeSkin();
      if (!sk || !this.game.skins) return;
      this.game.skins.state.owned.push(sk.key);
      this.game.skins.gift = sk.key; // the Shop marks it FREE GIFT and scrolls to it, once
      if (this.game.platform) this.game.platform.track('skin_gift', { skin: sk.key });
    }

    /** Win popup opens: the reminder chip, once a session, never next to a "NEW!" popup. */
    onWin() {
      const el = document.getElementById('winRemind');
      const g = this.game;
      this.reminder = null;
      if (this.on && !this.reminded && !this.next((x) => this.seen['hgp_' + x.key])) {
        if (this.seen.hgd_daily && g.daily && g.daily.available()) this.reminder = 'daily';
        else if (this.seen.hgd_spin && this.unlocked('spin') && !g.adRewards.st.spin) this.reminder = 'spin';
        else if (this.seen.hgd_room && g.room && g.room.canBuy()) this.reminder = 'room';
      }
      el.style.display = this.reminder ? '' : 'none';
      if (!this.reminder) return;
      this.reminded = true;
      el.querySelector('use').setAttribute('href', { daily: '#i-gift', spin: '#i-star', room: '#i-room' }[this.reminder]);
      el.querySelector('span').textContent = { daily: 'Your daily gift is ready', spin: 'Your free spin is ready', room: 'Buy a new item for your room' }[this.reminder];
      if (g.platform) g.platform.track('win_reminder', { feature: this.reminder, step: 'shown' });
    }
  }

  HomeGuide.FEATURES = FEATURES;
  global.HomeGuide = HomeGuide;
})(window);
