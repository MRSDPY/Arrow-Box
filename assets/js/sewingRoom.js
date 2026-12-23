// Sewing Room: rooms the player furnishes with coins (the long-term coin sink). Opens from the ROOM button
// on the home screen at Tuning unlocks.room. Artwork and prices: sewingRoomArt.js.
//
//   - tap a "+" in the room or a card below it: the item shows in place as a preview, pick a color, buy
//   - the first item is free; more colors of an item you own cost economy.roomColorPct % of its price
//   - all items of a room: reward (boosters) + the next room opens
//
//   save.room = { own: { itemId: [color indexes] }, use: { itemId: color index }, done: { roomKey: 1 } }
//
// Performance: the room is static SVG, built when the screen opens and removed when it closes. Nothing runs
// per frame: no canvas, no timers, no rAF. Animations are short transform / opacity ones (drop-in, preview
// pulse), and the WebGL sky is stopped and hidden while the room is on screen (arrowGame.js startSky).
(function (global) {
  'use strict';

  const T = (path, fb) => (global.Tuning ? global.Tuning.get(path) : fb);
  const $ = (id) => document.getElementById(id);
  const COIN = '<img src="assets/UI/Icon-Coin-Button.svg" alt="">';
  const round5 = (v) => Math.round(v / 5) * 5;

  const MARKUP = `
    <div id="modalRoomDone" class="overlay">
      <div class="modal-card">
        <div class="ribbon green shine">ROOM COMPLETE!<i class="ribbon-sheen"></i></div>
        <h3 id="roomDoneTitle" class="win-title"></h3>
        <div id="roomDoneGifts" class="room-gifts"></div>
        <p id="roomDoneText"></p>
        <button id="btnRoomDone" class="btn-primary shine">GREAT!</button>
      </div>
    </div>`;

  class SewingRoom {
    constructor(game) {
      this.game = game;
      this.rooms = global.RoomArt.ROOMS;
      this.page = 0;
      this.sel = null;
      this.btn = $('btnRoom');
      this.box = $('roomBox');
      this.panel = $('roomPanel');
      const tmp = document.createElement('div');
      tmp.innerHTML = MARKUP;
      const shell = document.querySelector('.app-shell');
      shell.insertBefore(tmp.firstElementChild, $('fxTop'));
      shell.insertAdjacentHTML('afterbegin', global.RoomArt.DEFS);

      this.btn.addEventListener('click', (e) => {
        game.sound.play('button');
        if (!this.unlocked()) { game.showLockTip(this.btn, 'Sewing Room', 'Use your coins to fill your own room.', this.level()); return; }
        game.sound.startMusic();
        game.transition(() => this.show(), e, 'SEWING ROOM');
      });
      $('btnRoomBack').addEventListener('click', (e) => {
        game.sound.play('button');
        game.transition(() => game.showScreen('home'), e);
      });
      $('btnRoomPrev').addEventListener('click', () => this.turn(-1));
      $('btnRoomNext').addEventListener('click', () => this.turn(1));
      this.box.addEventListener('click', (e) => {
        const el = e.target.closest('[data-item]');
        if (el) this.select(el.dataset.item); else if (this.sel) this.select(null);
      });
      this.panel.addEventListener('click', (e) => {
        const b = e.target.closest('button');
        if (!b) return;
        if (b.dataset.item) this.select(b.dataset.item);
        else if (b.dataset.color) this.pick(b.dataset.color | 0);
        else if (b.dataset.act === 'buy') this.buy(b);
        else if (b.dataset.act === 'back') this.select(null);
      });
      $('btnRoomDone').addEventListener('click', () => {
        game.sound.play('button');
        $('modalRoomDone').classList.remove('open');
        if (this.page < this.rooms.length - 1) this.turn(1);
      });
      if (global.ResizeObserver) new ResizeObserver(() => this.fit()).observe($('roomStage'));
      else window.addEventListener('resize', () => this.fit());
    }

    // ---------------------------------------------------------------- state
    get st() {
      const s = this.game.save;
      if (!s.room) s.room = { own: {}, use: {}, done: {} };
      return s.room;
    }
    level() { return T('unlocks.room', 9); }
    on() { return T('features.room', true) !== false; }
    unlocked() { return this.on() && this.game.featureUnlocked('room'); }
    get room() { return this.rooms[this.page]; }
    item(id) { return this.room.items.find((i) => i.id === id) || null; }
    owned(id) { return !!this.st.own[id]; }
    count(i) { return this.rooms[i].items.filter((it) => this.owned(it.id)).length; }
    full(i) { return this.count(i) === this.rooms[i].items.length; }
    open(i) { return i === 0 || this.full(i - 1); }
    price(it) { return it.price ? Math.max(5, round5(it.price * T('economy.roomPriceMult', 1))) : 0; }
    colorPrice(it) { return Math.max(20, round5(this.price(it) * T('economy.roomColorPct', 25) / 100)); }
    blocked(it) { return it.needs && !this.owned(it.needs) ? this.item(it.needs) : null; }
    current() { const i = this.rooms.findIndex((_, k) => !this.full(k)); return i < 0 ? this.rooms.length - 1 : i; }

    /** true when the player can buy a new item right now (home dot, win screen chip). */
    canBuy() {
      if (!this.unlocked()) return false;
      const coins = this.game.save.coins;
      return this.rooms[this.current()].items.some((it) => !this.owned(it.id) && !(it.needs && !this.owned(it.needs)) && this.price(it) <= coins);
    }

    // ---------------------------------------------------------------- screen
    onHome() {
      this.btn.style.display = this.on() ? '' : 'none';
      this.btn.dataset.lv = this.level();
      this.btn.classList.toggle('locked', !this.unlocked());
      this.btn.classList.toggle('ready', this.canBuy());
    }

    show() {
      this.page = this.current();
      this.sel = null;
      this.active = true;
      this.game.showScreen('room');
      this.render();
      if (this.game.platform) this.game.platform.track('room_opened', { room: this.room.key, items: this.count(this.page), coins: this.game.save.coins });
      // first visit: the hand shows the free item once the wipe is gone
      const coach = this.game.guide && this.game.guide.coach;
      if (coach && !Object.keys(this.st.own).length) {
        const t0 = performance.now();
        const wait = () => {
          if (!this.active || performance.now() - t0 > 6000) return;
          if (this.game.transitioning) { setTimeout(wait, 200); return; }
          const first = this.room.order[0];
          coach.show({ id: 'room-first', title: 'Your first item is free', text: 'Tap it to put it in your room', ttl: 10, side: 'above',
            at: () => { const el = this.panel.querySelector('[data-item="' + first + '"]'); if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; } });
        };
        setTimeout(wait, 200);
      }
    }

    // screen closed: drop the artwork, so nothing of it stays in memory on the game screen
    leave() {
      if (!this.active) return;
      this.active = false;
      this.sel = null;
      this.box.innerHTML = '';
      this.panel.innerHTML = '';
      this.cards = null;
    }

    turn(d) {
      const i = this.page + d;
      if (i < 0 || i >= this.rooms.length) return;
      this.game.sound.play('toggle');
      this.page = i;
      this.sel = null;
      this.render();
    }

    // largest 360:440 box that fits the stage
    fit() {
      if (!this.active) return;
      const st = $('roomStage');
      const pad = 22; // frame + its shadow
      const k = Math.min((st.clientWidth - pad) / global.RoomArt.W, (st.clientHeight - pad) / global.RoomArt.H);
      if (!(k > 0)) return;
      this.box.style.width = Math.floor(k * global.RoomArt.W) + 'px';
      this.box.style.height = Math.floor(k * global.RoomArt.H) + 'px';
    }

    // ---------------------------------------------------------------- drawing
    colorOf(it) { return this.sel === it.id ? this.selColor : this.st.use[it.id] | 0; }

    // each item is an <svg> of its own size (not the whole room), so moving it only costs a small layer
    svg(it) {
      const [x, y, w, h] = it.box;
      return '<svg class="rm-item" data-id="' + it.id + '" viewBox="' + it.box.join(' ') + '" aria-hidden="true" style="left:' + (x / 3.6).toFixed(3) + '%;top:' + (y / 4.4).toFixed(3) +
        '%;width:' + (w / 3.6).toFixed(3) + '%;height:' + (h / 4.4).toFixed(3) + '%"><g data-item="' + it.id + '">' +
        it.art(...it.colors[this.colorOf(it)]) + '</g></svg>';
    }

    render() {
      const r = this.room;
      const open = this.open(this.page);
      const n = r.items.length, have = this.count(this.page);
      $('roomName').textContent = r.name;
      $('roomCount').textContent = open ? have + ' / ' + n : 'Locked';
      $('btnRoomPrev').disabled = this.page === 0;
      $('btnRoomNext').disabled = this.page === this.rooms.length - 1;
      let html = '<svg class="rm-wall" viewBox="0 0 360 440" aria-hidden="true">' + r.wall() + '</svg>';
      if (open) {
        html += '<div class="rm-pluses"></div>';
      } else {
        html += '<div class="rm-locked"><svg class="ico"><use href="#i-lock"/></svg><b>Finish the ' + this.rooms[this.page - 1].name + ' first</b></div>';
      }
      this.box.innerHTML = html;
      if (open) this.sync();
      this.renderPanel();
      this.fit();
    }

    // Bring the room in line with the state by adding / removing only what changed: an item keeps its place in
    // the paint order, the previewed one is a "ghost". (Rebuilding the whole room on every tap cost 100+ ms
    // on a slow phone.)
    sync() {
      const plus = this.box.querySelector('.rm-pluses');
      if (!plus) return;
      let next = plus; // walk front to back, so `next` is always the element the item goes behind
      for (const it of this.room.items.slice().reverse()) {
        let el = this.box.querySelector('.rm-item[data-id="' + it.id + '"]');
        const own = this.owned(it.id);
        if (!own && this.sel !== it.id) { if (el) el.remove(); continue; }
        if (!el) {
          const tmp = document.createElement('div');
          tmp.innerHTML = this.svg(it);
          el = this.box.insertBefore(tmp.firstElementChild, next);
        }
        el.classList.toggle('ghost', !own);
        next = el;
      }
      plus.innerHTML = this.room.items.filter((it) => !this.owned(it.id) && this.sel !== it.id && !this.blocked(it)).map((it) =>
        '<button class="rm-plus" data-item="' + it.id + '" aria-label="' + it.name + '" style="left:' + ((it.box[0] + it.box[2] / 2) / 3.6).toFixed(1) +
        '%;top:' + ((it.box[1] + it.box[3] / 2) / 4.4).toFixed(1) + '%"><svg class="ico"><use href="#i-plus"/></svg></button>').join('');
    }

    // redraw one item in place (color change), without touching the rest of the room
    redrawItem(it) {
      const g = this.box.querySelector('.rm-item[data-id="' + it.id + '"] g');
      if (g) g.innerHTML = it.art(...it.colors[this.colorOf(it)]);
    }

    icon(it) { return '<svg class="rm-icon" viewBox="' + it.box.join(' ') + '" aria-hidden="true">' + it.art(...it.colors[this.colorOf(it)]) + '</svg>'; }

    // The 8 cards are built once per room and kept; the detail view only hides them. After a purchase just the
    // changed cards are redrawn (drawing all 8 icons again on every tap was the slow part on weak phones).
    renderPanel() {
      const open = this.open(this.page);
      if (!this.cards || this.cards.dataset.room !== this.room.key + open) {
        this.panel.innerHTML = '<div class="rm-cards"></div><div class="rm-slot"></div>';
        this.cards = this.panel.firstElementChild;
        this.cards.dataset.room = this.room.key + open;
        this.cards.innerHTML = this.room.order.map((id) => '<button class="rm-card press" data-item="' + id + '" aria-label="' + this.item(id).name + '"' + (open ? '' : ' disabled') + '></button>').join('');
      }
      const it = this.sel && this.item(this.sel);
      this.cards.style.display = it ? 'none' : '';
      const slot = this.panel.lastElementChild;
      slot.style.display = it ? '' : 'none';
      if (it) { slot.innerHTML = this.detail(it); return; }
      slot.innerHTML = '';
      for (const el of this.cards.children) {
        const i = this.item(el.dataset.item);
        const own = this.owned(i.id), p = this.price(i), off = !open || !!this.blocked(i);
        const mine = this.st.own[i.id] || [], use = this.colorOf(i);
        const key = [own, p, off, use, mine.slice().sort().join('+')].join();
        if (el.dataset.key === key) continue;
        el.dataset.key = key;
        el.className = 'rm-card press' + (own ? ' own' : '') + (off ? ' off' : '');
        el.setAttribute('aria-label', i.name + (own ? ', in your room' : ''));
        el.innerHTML = this.icon(i) + (own
          ? '<span class="rm-dots">' + i.colors.map((c, k) => '<i class="' + (mine.includes(k) ? 'has' : '') + (k === use ? ' use' : '') + '" style="--a:' + c[0] + '"></i>').join('') + '</span>'
          : '<span>' + (!p ? 'FREE' : COIN + p) + '</span>');
      }
    }

    detail(it) {
      const own = this.st.own[it.id];
      const need = this.blocked(it);
      const p = own ? this.colorPrice(it) : this.price(it);
      const has = own && own.includes(this.selColor);
      const act = need ? '<div class="rm-note">Buy the ' + need.name + ' first</div>'
        : has ? '<div class="rm-note"><span class="felt-tag big">IN YOUR ROOM</span></div>'
          : '<button class="btn-primary rm-buy" data-act="buy">' + (!p ? 'FREE' : (own ? 'NEW COLOR' : 'BUY') + '<span>' + COIN + p + '</span>') + '</button>';
      return '<div class="rm-detail"><button class="rm-back press" data-act="back" aria-label="Back to all items"><svg class="ico"><use href="#i-back"/></svg></button>' +
        this.icon(it) + '<div class="rm-info"><b>' + it.name + '</b><div class="rm-colors">' +
        it.colors.map((c, i) => '<button data-color="' + i + '" class="press' + (i === this.selColor ? ' on' : '') + (own && own.includes(i) ? ' own' : '') + '" aria-label="Color ' + (i + 1) + (own && own.includes(i) ? ', yours' : '') + '" style="--a:' + c[0] + ';--b:' + c[1] + '">' + (own && !own.includes(i) ? COIN : '') + '</button>').join('') +
        '</div>' + act + '</div></div>';
    }

    // ---------------------------------------------------------------- actions
    select(id) {
      if (!this.open(this.page)) return;
      const it = id && this.item(id);
      const before = this.sel && this.item(this.sel);
      this.sel = it ? it.id : null;
      this.selColor = it ? this.st.use[it.id] | 0 : 0;
      this.game.sound.play(it ? 'tick' : 'toggle', 0.6);
      if (before && this.owned(before.id)) this.redrawItem(before); // a color that was only tried goes back
      this.sync(); // preview in / out
      this.renderPanel();
      if (it && this.owned(it.id)) this.anim(it.id, 'hop');
    }

    pick(i) {
      const it = this.item(this.sel);
      if (!it || i === this.selColor) return;
      this.selColor = i;
      this.game.sound.play('toggle');
      const own = this.st.own[it.id];
      if (own && own.includes(i)) { this.st.use[it.id] = i; this.game.persistSave(); }
      this.redrawItem(it);
      this.renderPanel();
    }

    buy(btnEl) {
      const g = this.game;
      const it = this.item(this.sel);
      if (!it || !this.open(this.page) || this.blocked(it)) return;
      const st = this.st;
      const own = st.own[it.id];
      if (own && own.includes(this.selColor)) return;
      const p = own ? this.colorPrice(it) : this.price(it);
      if (g.save.coins < p) {
        g.trackShortCoins('room_' + it.id, p);
        g.sound.play('bonk');
        btnEl.classList.remove('shake'); void btnEl.offsetWidth; btnEl.classList.add('shake');
        // where coins can be earned or bought: open that popup
        if (g.adRewards && (g.adRewards.available() || (g.iap && g.iap.canOpenCoins()))) setTimeout(() => { if (this.active && !document.querySelector('.overlay.open')) g.adRewards.openCoins(); }, 450);
        return;
      }
      g.save.coins -= p;
      if (own) own.push(this.selColor); else st.own[it.id] = [this.selColor];
      st.use[it.id] = this.selColor;
      const finished = !own && this.full(this.page) && !st.done[this.room.key];
      if (finished) {
        st.done[this.room.key] = 1;
        for (const k of Object.keys(this.room.reward)) g.save.boosters[k] = (g.save.boosters[k] || 0) + this.room.reward[k];
      }
      g.persistSave();
      if (g.platform) {
        if (p) g.platform.spendCoins(p, 'room_' + it.id);
        g.platform.track('room_item_bought', { item: it.id, room: this.room.key, kind: own ? 'color' : 'new', price: p, items: this.count(this.page), level: g.save.level });
        if (finished) g.platform.track('room_completed', { room: this.room.key, level: g.save.level });
        g.platform.haptic('bump');
      }
      g.updateCoinsUI(true);
      g.updateBoosterUI();
      g.sound.play(own ? 'sparkle' : 'star3');
      this.sel = null;
      this.sync();
      this.renderPanel();
      $('roomCount').textContent = this.count(this.page) + ' / ' + this.room.items.length;
      this.anim(it.id, own ? 'hop' : 'drop');
      if (global.UiFx) {
        const r = this.box.getBoundingClientRect();
        const x = r.left + r.width * (it.box[0] + it.box[2] / 2) / 360, y = r.top + r.height * (it.box[1] + it.box[3] / 2) / 440;
        setTimeout(() => { global.UiFx.starBurst(x, y, own ? 0.6 : 1); global.UiFx.sparkles(x, y, { count: own ? 8 : 14, radius: 70, stagger: 0.4 }); }, own ? 0 : 260);
      }
      if (finished) this.celebrate();
    }

    // Web Animations: no class toggling, so no forced layout to restart them; transform + opacity only
    anim(id, kind) {
      const el = this.box.querySelector('.rm-item[data-id="' + id + '"]');
      if (!el || !el.animate) return;
      if (kind === 'drop') {
        el.animate([{ transform: 'translateY(-70px) scale(1.15)', opacity: 0 }, { opacity: 1, offset: 0.4 }, { transform: 'none', opacity: 1 }], { duration: 600, easing: 'cubic-bezier(0.3, 1.4, 0.5, 1)' });
      } else {
        el.animate([{ transform: 'none' }, { transform: 'scale(1.05, 0.95)', offset: 0.35 }, { transform: 'translateY(-5px) scale(0.98, 1.03)', offset: 0.7 }, { transform: 'none' }], { duration: 400, easing: 'ease-out' });
      }
    }

    celebrate() {
      const g = this.game, r = this.room;
      setTimeout(() => {
        if (!this.active) return;
        const last = this.page === this.rooms.length - 1;
        $('roomDoneTitle').textContent = 'Your ' + r.name + ' is ready!';
        $('roomDoneText').textContent = last ? 'You finished every room. More rooms are coming soon!' : 'The ' + this.rooms[this.page + 1].name + ' is open now.';
        $('btnRoomDone').textContent = last ? 'GREAT!' : 'NEXT ROOM';
        $('roomDoneGifts').innerHTML = Object.keys(r.reward).map((k) => {
          const src = document.querySelector('.booster-tray .booster[data-booster="' + k + '"] svg.main');
          return '<div class="booster" data-booster="' + k + '"><span class="b-ring">' + (src ? src.outerHTML : '') + '</span><b>+' + r.reward[k] + '</b></div>';
        }).join('');
        $('modalRoomDone').classList.add('open');
        g.sound.play('welldone', 0.7);
        if (global.UiFx) global.UiFx.confettiCannons();
      }, 1100);
    }
  }

  global.SewingRoom = SewingRoom;
})(window);
