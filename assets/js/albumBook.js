// Picture album: every finished level's picture, one page per world (World 2 meta reward).
//   - opens from the book button on the home screen (from level ALBUM_LEVEL)
//   - a world page with all 10 pictures done pays PAGE_REWARD coins once
//   - Golden Gallery bonus page (World 9 reward, from level GOLD_LEVEL): pictures finished with
//     3 stars get a gold frame; every GOLD_STEP golden pictures pays GOLD_REWARD coins once
//
//   save.album = { pages: { worldIndex: true }, gold: milestonesClaimed }
(function (global) {
  'use strict';

  // Unlock levels: Remote Config (assets/js/remoteTuning.js unlocks.album 11, unlocks.goldAlbum 81)
  const T = (path, fb) => (global.Tuning ? global.Tuning.get(path) : fb);
  const albumLevel = () => T('unlocks.album', 11);
  const goldLevel = () => T('unlocks.goldAlbum', 81);
  const PAGE_REWARD = 100;
  const GOLD_STEP = 10;
  const GOLD_REWARD = 60;

  class AlbumBook {
    constructor(game) {
      this.game = game;
      this.btn = document.getElementById('btnAlbum');
      this.modal = document.getElementById('modalAlbum');
      this.grid = document.getElementById('albumGrid');
      this.title = document.getElementById('albumTitle');
      this.sub = document.getElementById('albumSub');
      this.claimBtn = document.getElementById('btnAlbumClaim');
      this.page = 0;
      // shown from the start but locked until its level: a tap says what it is (curiosity)
      this.btn.dataset.lv = albumLevel();
      this.btn.addEventListener('click', () => {
        game.sound.play('button');
        if (!this.unlocked()) { game.showLockTip(this.btn, 'Picture Album', 'Keep every picture you make.', albumLevel()); return; }
        this.open();
      });
      document.getElementById('btnAlbumClose').addEventListener('click', () => { game.sound.play('button'); this.close(); });
      document.getElementById('btnAlbumPrev').addEventListener('click', () => this.turn(-1));
      document.getElementById('btnAlbumNext').addEventListener('click', () => this.turn(1));
      this.claimBtn.addEventListener('click', () => this.claim());
    }

    get state() {
      const s = this.game.save;
      if (!s.album) s.album = { pages: {}, gold: 0 };
      if (!s.album.pages) s.album.pages = {};
      return s.album;
    }

    worlds() { return (global.LevelMap && global.LevelMap.WORLDS) || []; }
    perWorld() { return (global.LevelMap && global.LevelMap.PER_WORLD) || 10; }
    unlocked() { return this.game.featureUnlocked ? this.game.featureUnlocked('album') : this.game.save.level >= albumLevel(); }
    goldUnlocked() { return this.game.featureUnlocked ? this.game.featureUnlocked('goldAlbum') : this.game.save.level >= goldLevel(); }
    done(n) { return this.game.save.level > n; }
    golden(n) { return this.done(n) && (this.game.save.stars[n] || 0) >= 3; }
    pageCount() { return this.worlds().length + (this.goldUnlocked() ? 1 : 0); }

    goldCount() {
      let g = 0;
      const total = this.worlds().length * this.perWorld();
      for (let n = 1; n <= total; n++) if (this.golden(n)) g++;
      return g;
    }

    // something to collect: a finished world page not yet claimed, or a gold milestone
    claimable() {
      const st = this.state;
      const per = this.perWorld();
      for (let w = 0; w < this.worlds().length; w++) {
        if (st.pages[w]) continue;
        let all = true;
        for (let k = 1; k <= per; k++) if (!this.done(w * per + k)) { all = false; break; }
        if (all) return true;
      }
      return this.goldUnlocked() && Math.floor(this.goldCount() / GOLD_STEP) > (st.gold | 0);
    }

    onHome() {
      this.btn.style.display = '';
      this.btn.dataset.lv = albumLevel();
      this.btn.classList.toggle('locked', !this.unlocked());
      this.btn.classList.toggle('ready', this.unlocked() && this.claimable());
    }

    open() {
      if (!this.unlocked()) return;
      if (global.Platform) global.Platform.track('album_opened', { level: this.game.save.level });
      // start on the current world's page
      this.page = Math.min(this.worlds().length - 1, Math.floor((this.game.save.level - 1) / this.perWorld()));
      this.render();
      this.modal.classList.add('open');
      this.game.sound.play('popup');
    }

    close() {
      this.modal.classList.remove('open');
      this.onHome();
    }

    turn(d) {
      const n = this.pageCount();
      this.page = (this.page + d + n) % n;
      this.game.sound.play('toggle');
      this.render();
    }

    render() {
      const per = this.perWorld();
      const W = this.worlds();
      const gold = this.page >= W.length;
      this.grid.innerHTML = '';
      const tile = (n, framed) => {
        const def = global.ArrowLevels.getLevel(n);
        const el = document.createElement('div');
        const has = gold ? this.golden(n) : this.done(n);
        el.className = 'album-tile' + (has ? '' : ' empty') + (framed && has ? ' gold' : '');
        const cv = document.createElement('canvas');
        cv.width = cv.height = 96;
        el.appendChild(cv);
        const cap = document.createElement('div');
        cap.className = 'album-cap';
        cap.textContent = has ? def.name || 'Level ' + n : n;
        el.appendChild(cap);
        if (has && !gold) {
          const st = this.game.save.stars[n] || 0;
          const stars = document.createElement('div');
          stars.className = 'album-stars';
          stars.innerHTML = [0, 1, 2].map((k) => '<i class="' + (k < st ? 'on' : '') + '">★</i>').join('');
          el.appendChild(stars);
        }
        this.grid.appendChild(el);
        if (def.mask) global.ArrowRenderer.drawPicture(cv, def.mask, has ? def.art : { '#': '#C9D6EA' });
      };
      if (!gold) {
        const w = W[this.page];
        this.title.textContent = 'World ' + (this.page + 1) + ' · ' + w.name;
        let n = 0;
        for (let k = 1; k <= per; k++) { tile(this.page * per + k, false); if (this.done(this.page * per + k)) n++; }
        const claimed = !!this.state.pages[this.page];
        this.grid.classList.toggle('complete', claimed);
        if (claimed) this.sub.innerHTML = '<span class="felt-tag big">PAGE COMPLETE</span>';
        else this.sub.textContent = n + ' / ' + per + ' pictures' + (n === per ? ' · page complete!' : ' · finish the page for +' + PAGE_REWARD);
        this.claimBtn.style.display = n === per && !claimed ? '' : 'none';
        this.claimBtn.textContent = 'COLLECT +' + PAGE_REWARD;
      } else {
        this.grid.classList.remove('complete');
        this.title.textContent = '✨ Golden Gallery';
        const total = W.length * per;
        const g = this.goldCount();
        // show the latest golden pictures (up to 10), padded with empty frames
        const latest = [];
        for (let n = total; n >= 1 && latest.length < 10; n--) if (this.golden(n)) latest.unshift(n);
        for (const n of latest) tile(n, true);
        for (let k = latest.length; k < 10; k++) {
          const el = document.createElement('div');
          el.className = 'album-tile empty gold-slot';
          el.innerHTML = '<div class="album-cap">★★★</div>';
          this.grid.appendChild(el);
        }
        const next = ((this.state.gold | 0) + 1) * GOLD_STEP;
        const due = Math.floor(g / GOLD_STEP) > (this.state.gold | 0);
        this.sub.textContent = g + ' golden pictures (3 stars)' + (due ? '' : ' · next reward at ' + next);
        this.claimBtn.style.display = due ? '' : 'none';
        this.claimBtn.textContent = 'COLLECT +' + GOLD_REWARD;
      }
      document.getElementById('albumPageNo').textContent = (this.page + 1) + ' / ' + this.pageCount();
    }

    claim() {
      const g = this.game;
      const st = this.state;
      const W = this.worlds();
      let reward = 0;
      if (this.page < W.length) {
        if (st.pages[this.page]) return;
        st.pages[this.page] = true;
        reward = PAGE_REWARD;
      } else {
        if (Math.floor(this.goldCount() / GOLD_STEP) <= (st.gold | 0)) return;
        st.gold = (st.gold | 0) + 1;
        reward = GOLD_REWARD;
      }
      g.save.coins += reward;
      g.persistSave();
      if (global.Platform) global.Platform.earnCoins(reward, this.page < W.length ? 'album_page' : 'album_gold');
      g.flyCoins(this.claimBtn, reward, 8);
      g.sound.play('star3');
      if (global.UiFx) {
        const p = global.UiFx.at(this.claimBtn);
        global.UiFx.starBurst(p.x, p.y, 0.9);
      }
      this.render();
    }
  }

  Object.defineProperty(AlbumBook, 'ALBUM_LEVEL', { get: albumLevel });
  Object.defineProperty(AlbumBook, 'GOLD_LEVEL', { get: goldLevel });
  global.AlbumBook = AlbumBook;
})(window);
