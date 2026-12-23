// Daily reward: a 7-day calendar of coins and boosters, claimable once per calendar day.
// Unlocks at level 6 (save.level >= UNLOCK_LEVEL). Missing a day never resets progress
// (calm game: no streak pressure); after day 7 the calendar starts again at day 1.
//
//   save.daily = { day: 0..6 (next tile to claim), last: 'YYYY-MM-DD' | null }
//
// Wiring: arrowGame creates `new DailyReward(game)` and calls daily.onHome() whenever the
// home screen is shown. The debug menu can make today's reward claimable again.
(function (global) {
  'use strict';

  // Unlock level and coin multiplier: Remote Config (assets/js/remoteTuning.js unlocks.daily 6, economy.dailyCoinsMult)
  const T = (path, fb) => (global.Tuning ? global.Tuning.get(path) : fb);
  const unlockLevel = () => T('unlocks.daily', 6);
  const coinsOf = (r) => Math.round((r.coins || 0) * T('economy.dailyCoinsMult', 1));
  const REWARDS = [
    { coins: 30 },
    { booster: 'hint', n: 1 },
    { coins: 50 },
    { booster: 'cut', n: 1 },
    { coins: 80 },
    { booster: 'spool', n: 1 },
    { coins: 120, booster: 'reveal', n: 1, big: true }
  ];
  const BOOSTER_ICON = { hint: '#i-bulb', cut: '#i-scissors', spool: '#i-spool', reveal: '#i-eye' };
  const BOOSTER_NAME = { hint: 'Hint', cut: 'Scissors', spool: '+1 Pin', reveal: 'Reveal' };

  // a day already collected: the gift box is open and empty
  const OPEN_BOX = '<svg class="dt-open" viewBox="0 -5 46 42" aria-hidden="true"><g stroke="#5E3410" stroke-width="2.2" stroke-linejoin="round">' +
    '<path d="M8 17h30l-2.5 18h-25z" fill="#FF8FAE"/><path d="M20 21h6l-.6 14h-4.8z" fill="#FFD23F" stroke="none"/><path d="M8 17l4-5h22l4 5z" fill="#A8385A"/>' +
    '<g transform="rotate(-16 13 9)"><rect x="4" y="3" width="30" height="6" rx="2" fill="#FF6B8A"/><rect x="16" y="3" width="6" height="6" fill="#FFD23F" stroke="none"/></g></g></svg>';

  function today() {
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  class DailyReward {
    constructor(game) {
      this.game = game;
      this.btn = document.getElementById('btnDaily');
      this.modal = document.getElementById('modalDaily');
      this.grid = document.getElementById('dailyGrid');
      this.claimBtn = document.getElementById('btnDailyClaim');
      this.shownThisSession = false;
      // shown from the start but locked until its level: a tap says what it is (curiosity)
      this.btn.dataset.lv = unlockLevel();
      this.btn.addEventListener('click', () => {
        game.sound.play('button');
        if (!this.unlocked()) { game.showLockTip(this.btn, 'Daily Gift', 'A free gift every day.', unlockLevel()); return; }
        this.open();
      });
      this.claimBtn.addEventListener('click', () => this.claim(1));
      // x2 for a rewarded video (assets/js/adRewards.js, placement "daily")
      this.doubleBtn = document.getElementById('btnDailyDouble');
      this.doubleBtn.addEventListener('click', () => {
        if (!this.available() || !game.adRewards) return;
        game.sound.play('button');
        game.adRewards.watch('daily').then((ok) => { if (ok) this.claim(2); });
      });
      document.getElementById('btnDailyClose').addEventListener('click', () => { game.sound.play('button'); this.close(); });
    }

    get state() {
      const s = this.game.save;
      if (!s.daily) s.daily = { day: 0, last: null };
      return s.daily;
    }

    unlocked() {
      return this.game.featureUnlocked ? this.game.featureUnlocked('daily') : this.game.save.level >= unlockLevel();
    }

    available() {
      return this.unlocked() && this.state.last !== today();
    }

    // home screen shown: update the gift button, auto-open once per session when claimable
    onHome() {
      this.btn.style.display = '';
      this.btn.dataset.lv = unlockLevel();
      this.btn.classList.toggle('locked', !this.unlocked());
      this.btn.classList.toggle('ready', this.available());
      // (not while the home guide points at a new button: homeGuide.js)
      if (this.available() && !this.shownThisSession && !(this.game.guide && this.game.guide.pending())) {
        this.shownThisSession = true;
        setTimeout(() => {
          if (document.getElementById('screenHome').classList.contains('active') && !document.querySelector('.overlay.open')) this.open();
        }, 700);
      }
    }

    render() {
      const st = this.state;
      const can = this.available();
      this.grid.innerHTML = '';
      REWARDS.forEach((r, i) => {
        const done = i < st.day;
        const cur = i === st.day && can;
        const tile = document.createElement('div');
        tile.className = 'daily-tile' + (r.big ? ' big' : '') + (done ? ' done' : '') + (cur ? ' current' : '') + (!can && i === st.day ? ' next' : '');
        let art = '';
        if (done) art = OPEN_BOX + '<span class="felt-tag">CLAIMED</span>';
        else if (r.coins) art += '<img src="assets/UI/Icon-Coin-Button.svg" alt=""><b>' + coinsOf(r) + '</b>';
        if (r.booster && !done) art += '<span class="dt-boost dt-' + r.booster + '"><svg class="ico"><use href="' + BOOSTER_ICON[r.booster] + '"/></svg></span><b>' + BOOSTER_NAME[r.booster] + '</b>';
        tile.innerHTML = '<div class="dt-day">DAY ' + (i + 1) + '</div><div class="dt-art">' + art + '</div>';
        this.grid.appendChild(tile);
      });
      this.claimBtn.disabled = !can;
      this.claimBtn.textContent = can ? 'CLAIM' : 'COME BACK TOMORROW';
      const ad = this.game.adRewards;
      const dbl = can && ad && ad.available() && ad.left('daily') > 0;
      this.doubleBtn.style.display = dbl ? '' : 'none';
      this.claimBtn.classList.toggle('btn-ghost', !!dbl);
    }

    open() {
      if (!this.unlocked()) return;
      this.render();
      this.modal.classList.add('open');
      this.game.sound.play('popup');
    }

    close() {
      this.modal.classList.remove('open');
      this.onHome();
    }

    claim(mult) {
      if (!this.available()) return;
      mult = mult || 1;
      const g = this.game;
      const st = this.state;
      const base = REWARDS[st.day];
      const r = Object.assign({}, base, { coins: coinsOf(base) * mult, n: (base.n || 0) * mult });
      const tile = this.grid.children[st.day];
      if (r.coins) g.save.coins += r.coins;
      if (r.booster) g.save.boosters[r.booster] = (g.save.boosters[r.booster] || 0) + r.n;
      if (global.Platform) {
        global.Platform.track('daily_reward_claimed', { day: st.day + 1, doubled: mult > 1, booster: r.booster || null, coins: r.coins || 0 });
        global.Platform.earnCoins(r.coins, 'daily_reward');
      }
      st.day = (st.day + 1) % REWARDS.length;
      st.last = today();
      g.persistSave();
      if (r.coins) g.flyCoins((tile && tile.querySelector('img')) || this.claimBtn, r.coins, r.big ? 10 : 7);
      else g.updateCoinsUI(true);
      g.updateBoosterUI();
      g.sound.play(r.big ? 'star3' : 'coin');
      if (tile && global.UiFx) {
        const p = global.UiFx.at(tile);
        global.UiFx.starBurst(p.x, p.y, r.big ? 1 : 0.7);
        global.UiFx.sparkles(p.x, p.y, { count: 12, radius: 60, stagger: 0.4 });
      }
      if (tile) tile.classList.add('claimed');
      this.claimBtn.disabled = true;
      this.doubleBtn.disabled = true;
      setTimeout(() => { this.doubleBtn.disabled = false; this.close(); }, 1500);
    }

    // debug: make today's reward claimable again
    debugReady() {
      this.state.last = null;
      this.game.persistSave();
      this.shownThisSession = false;
      this.onHome();
    }
  }

  Object.defineProperty(DailyReward, 'UNLOCK_LEVEL', { get: unlockLevel });
  DailyReward.REWARDS = REWARDS;
  global.DailyReward = DailyReward;
})(window);
