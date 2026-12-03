// Thread skins: cosmetic rope surfaces bought with coins (World 6 meta reward).
// Skins only change the rope's texture, never its color (color is gameplay).
// Unlocks at level UNLOCK_LEVEL; the shop opens from the spool button on the home screen.
//
//   save.skins = { owned: ['classic', ...], equip: 'classic' }
//
// Rendering: ArrowRenderer.setSkin(key) / drawRopeSample(canvas, key, colorId).
(function (global) {
  'use strict';

  const UNLOCK_LEVEL = 51;
  const SKINS = [
    { key: 'classic', name: 'Classic Twist', price: 0, color: 'pink' },
    { key: 'silk', name: 'Silk Satin', price: 300, color: 'purple' },
    { key: 'candy', name: 'Candy Cane', price: 400, color: 'orange' },
    { key: 'wool', name: 'Chunky Wool', price: 500, color: 'mint' },
    { key: 'glitter', name: 'Glitter Thread', price: 800, color: 'blue' }
  ];

  class ThreadSkins {
    constructor(game) {
      this.game = game;
      this.btn = document.getElementById('btnSkins');
      this.modal = document.getElementById('modalSkins');
      this.grid = document.getElementById('skinsGrid');
      this.btn.addEventListener('click', () => { game.sound.play('button'); this.open(); });
      document.getElementById('btnSkinsClose').addEventListener('click', () => { game.sound.play('button'); this.close(); });
      this.grid.addEventListener('click', (e) => {
        const b = e.target.closest('button[data-skin]');
        if (b) this.choose(b.dataset.skin, b);
      });
      this.apply();
    }

    get state() {
      const s = this.game.save;
      if (!s.skins) s.skins = { owned: ['classic'], equip: 'classic' };
      return s.skins;
    }

    unlocked() {
      return this.game.save.level >= UNLOCK_LEVEL;
    }

    apply() {
      if (global.ArrowRenderer) global.ArrowRenderer.setSkin(this.state.equip);
    }

    onHome() {
      this.btn.style.display = this.unlocked() ? '' : 'none';
      // first time the shop unlocks: little "new" dot until opened
      this.btn.classList.toggle('ready', this.unlocked() && !this.game.save.seen.skins);
      this.apply();
    }

    render() {
      const st = this.state;
      this.grid.innerHTML = '';
      for (const sk of SKINS) {
        const owned = st.owned.includes(sk.key);
        const on = st.equip === sk.key;
        const card = document.createElement('div');
        card.className = 'skin-card' + (on ? ' on' : '');
        const cv = document.createElement('canvas');
        cv.width = 180; cv.height = 70;
        card.appendChild(cv);
        const label = document.createElement('div');
        label.className = 'skin-name';
        label.textContent = sk.name;
        card.appendChild(label);
        const btn = document.createElement('button');
        btn.className = 'skin-btn press' + (on ? ' on' : owned ? '' : ' buy');
        btn.dataset.skin = sk.key;
        btn.innerHTML = on ? 'EQUIPPED' : owned ? 'USE' : '<img src="assets/UI/Icon-Coin-Button.svg" alt="">' + sk.price;
        card.appendChild(btn);
        this.grid.appendChild(card);
        global.ArrowRenderer.drawRopeSample(cv, sk.key, sk.color);
      }
    }

    open() {
      if (!this.unlocked()) return;
      this.game.save.seen.skins = true;
      this.game.persistSave();
      this.render();
      this.modal.classList.add('open');
      this.game.sound.play('popup');
      // glitter twinkles: redraw previews while open
      const tick = () => {
        if (!this.modal.classList.contains('open')) return;
        const cvs = this.grid.querySelectorAll('canvas');
        SKINS.forEach((sk, i) => { if (sk.key === 'glitter' && cvs[i]) global.ArrowRenderer.drawRopeSample(cvs[i], sk.key, sk.color); });
        this.raf = requestAnimationFrame(tick);
      };
      cancelAnimationFrame(this.raf);
      this.raf = requestAnimationFrame(tick);
    }

    close() {
      this.modal.classList.remove('open');
      cancelAnimationFrame(this.raf);
      this.onHome();
    }

    choose(key, btnEl) {
      const g = this.game;
      const st = this.state;
      const sk = SKINS.find((x) => x.key === key);
      if (!sk || st.equip === key) return;
      if (!st.owned.includes(key)) {
        if (g.save.coins < sk.price) {
          g.sound.play('bonk');
          btnEl.classList.remove('shake'); void btnEl.offsetWidth; btnEl.classList.add('shake');
          return;
        }
        g.save.coins -= sk.price;
        st.owned.push(key);
        g.updateCoinsUI(true);
        g.sound.play('star3');
        if (global.UiFx) {
          const p = global.UiFx.at(btnEl);
          global.UiFx.starBurst(p.x, p.y, 0.7);
        }
      } else {
        g.sound.play('toggle');
      }
      st.equip = key;
      g.persistSave();
      this.apply();
      this.render();
    }
  }

  ThreadSkins.UNLOCK_LEVEL = UNLOCK_LEVEL;
  ThreadSkins.SKINS = SKINS;
  global.ThreadSkins = ThreadSkins;
})(window);
