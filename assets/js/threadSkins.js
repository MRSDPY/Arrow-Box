// Skin shop: cosmetic rope surfaces (World 6 reward, from level 51) and holder box finishes
// (World 7 reward, from level 61), bought with coins. Skins never change colors (gameplay).
// The shop opens from the spool button on the home screen.
//
//   save.skins = { owned: ['classic', ...], equip: 'classic', holderOwned: [...], holder: 'classic' }
//
// Rendering: ArrowRenderer.setSkin(key) / drawRopeSample(canvas, key, colorId).
(function (global) {
  'use strict';

  // Unlock levels: Remote Config (assets/js/remoteTuning.js unlocks.skins 51, unlocks.holders 61)
  const T = (path, fb) => (global.Tuning ? global.Tuning.get(path) : fb);
  const unlockLevel = () => T('unlocks.skins', 16);
  const holderLevel = () => T('unlocks.holders', 25);
  const HOLDERS = [
    { key: 'classic', name: 'Classic Box', price: 0, color: 'blue' },
    { key: 'wood', name: 'Wood Crate', price: 300, color: 'orange' },
    { key: 'velvet', name: 'Velvet', price: 450, color: 'purple' },
    { key: 'gingham', name: 'Picnic Gingham', price: 450, color: 'pink' },
    { key: 'gold', name: 'Gold Trim', price: 900, color: 'mint' }
  ];
  const SKINS = [
    { key: 'classic', name: 'Classic Twist', price: 0, color: 'pink' },
    { key: 'silk', name: 'Silk Satin', price: 300, color: 'purple' },
    { key: 'candy', name: 'Candy Cane', price: 400, color: 'orange' },
    { key: 'wool', name: 'Chunky Wool', price: 500, color: 'mint' },
    { key: 'glitter', name: 'Glitter Thread', price: 800, color: 'blue' },
    // premium: only from in-app purchases (iapStore.js). Not owned: shown only where the store exists,
    // with a button that opens the offer that contains it.
    { key: 'golden', name: 'Golden Thread', premium: 'noads', color: 'pink' },
    { key: 'pearl', name: 'Pearl Thread', premium: 'starter', color: 'purple' }
  ];

  class ThreadSkins {
    constructor(game) {
      this.game = game;
      this.btn = document.getElementById('btnSkins');
      this.modal = document.getElementById('modalSkins');
      this.grid = document.getElementById('skinsGrid');
      // shown from the start but locked until its level: a tap says what it is (curiosity)
      this.btn.dataset.lv = unlockLevel();
      this.btn.addEventListener('click', () => {
        game.sound.play('button');
        if (!this.unlocked()) { game.showLockTip(this.btn, 'Shop', 'New looks and booster packs.', unlockLevel()); return; }
        this.open();
      });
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
      if (!s.skins.holderOwned) s.skins.holderOwned = ['classic'];
      if (!s.skins.holder) s.skins.holder = 'classic';
      return s.skins;
    }

    holdersUnlocked() {
      return this.game.featureUnlocked ? this.game.featureUnlocked('holders') : this.game.save.level >= holderLevel();
    }

    unlocked() {
      return this.game.featureUnlocked ? this.game.featureUnlocked('skins') : this.game.save.level >= unlockLevel();
    }

    apply() {
      if (!global.ArrowRenderer) return;
      global.ArrowRenderer.setSkin(this.state.equip);
      global.ArrowRenderer.setHolderSkin(this.state.holder);
    }

    onHome() {
      this.btn.style.display = '';
      this.btn.dataset.lv = unlockLevel();
      this.btn.classList.toggle('locked', !this.unlocked());
      // first time the shop unlocks: little "new" dot until opened
      this.btn.classList.toggle('ready', this.unlocked() && (!this.game.save.seen.skins || (this.holdersUnlocked() && !this.game.save.seen.holderSkins)));
      this.apply();
    }

    render() {
      const st = this.state;
      this.grid.innerHTML = '';
      const section = (title) => {
        const h = document.createElement('div');
        h.className = 'skin-section';
        h.textContent = title;
        this.grid.appendChild(h);
      };
      const card = (kind, sk, owned, on, locked) => {
        const el = document.createElement('div');
        el.className = 'skin-card' + (on ? ' on' : '') + (locked ? ' locked' : '') + (sk.premium ? ' premium' : '');
        const cv = document.createElement('canvas');
        cv.width = 180; cv.height = 70;
        el.appendChild(cv);
        const label = document.createElement('div');
        label.className = 'skin-name';
        label.textContent = sk.name;
        el.appendChild(label);
        const btn = document.createElement('button');
        btn.className = 'skin-btn press' + (on ? ' on' : owned ? '' : ' buy');
        btn.dataset.skin = kind + ':' + sk.key;
        btn.disabled = !!locked;
        if (kind === 'thread' && sk.key === this.gift) { el.classList.add('gift'); this.giftCard = el; }
        btn.innerHTML = locked ? 'Lv' + holderLevel() : on ? 'EQUIPPED' : owned ? 'USE' : sk.premium ? '★ PACK' : '<img src="assets/UI/Icon-Coin-Button.svg" alt="">' + sk.price;
        el.appendChild(btn);
        this.grid.appendChild(el);
        if (kind === 'thread') global.ArrowRenderer.drawRopeSample(cv, sk.key, sk.color);
        else global.ArrowRenderer.drawHolderSample(cv, sk.key, sk.color);
      };
      this.renderPacks(section);
      section('THREADS');
      const iap = this.game.iap;
      for (const sk of SKINS) {
        const owned = st.owned.includes(sk.key);
        if (sk.premium && !owned && !(iap && iap.available())) continue; // nowhere to buy it here
        card('thread', sk, owned, st.equip === sk.key, false);
      }
      section('HOLDERS');
      const lockedH = !this.holdersUnlocked();
      for (const sk of HOLDERS) card('holder', sk, st.holderOwned.includes(sk.key), st.holder === sk.key, lockedH && sk.key !== 'classic');
    }

    // Booster packs: packSize of one booster, packOff % cheaper than buying them one by one in a level
    packs() {
      const g = this.game;
      const size = Math.max(1, T('economy.packSize', 3)), off = Math.min(90, T('economy.packOff', 20));
      return Object.keys(g.boosterInfo).filter((k) => g.save.seen[k] || g.save.level >= g.boosterInfo[k].unlock).map((k) => {
        const full = g.boosterInfo[k].price * size;
        return { key: k, name: g.boosterInfo[k].name, size, full, price: Math.max(5, Math.round((full * (1 - off / 100)) / 5) * 5) };
      });
    }

    renderPacks(section) {
      const off = T('economy.packOff', 20);
      section('BOOSTER PACKS' + (off > 0 ? ' · ' + off + '% OFF' : ''));
      const row = document.createElement('div');
      row.className = 'pack-row';
      for (const p of this.packs()) {
        const src = document.querySelector('.booster-tray .booster[data-booster="' + p.key + '"] svg.main');
        const el = document.createElement('div');
        el.className = 'skin-card pack-card';
        el.innerHTML = '<div class="booster" data-booster="' + p.key + '"><span class="b-ring">' + (src ? src.outerHTML : '') + '</span><i>×' + p.size + '</i></div>' +
          '<div class="skin-name">' + p.name + '</div>' +
          '<button class="skin-btn press buy" data-skin="pack:' + p.key + '"><img src="assets/UI/Icon-Coin-Button.svg" alt="">' + p.price + '</button>';
        row.appendChild(el);
      }
      this.grid.appendChild(row);
    }

    buyPack(key, btnEl) {
      const g = this.game;
      const p = this.packs().find((x) => x.key === key);
      if (!p) return;
      if (g.save.coins < p.price) {
        if (g.trackShortCoins) g.trackShortCoins('pack_' + key, p.price);
        g.sound.play('bonk');
        btnEl.classList.remove('shake'); void btnEl.offsetWidth; btnEl.classList.add('shake');
        return;
      }
      g.save.coins -= p.price;
      g.save.boosters[key] = (g.save.boosters[key] || 0) + p.size;
      g.persistSave();
      if (global.Platform) {
        global.Platform.spendCoins(p.price, 'pack_' + key);
        global.Platform.track('booster_pack_bought', { type: key, count: p.size, price: p.price, level: g.save.level });
      }
      g.updateCoinsUI(true);
      g.updateBoosterUI();
      g.sound.play('star3');
      if (global.UiFx) { const at = global.UiFx.at(btnEl); global.UiFx.starBurst(at.x, at.y, 0.7); }
      if (g.adRewards) g.adRewards.toast('+' + p.size + ' ' + p.name + '! You have ' + g.save.boosters[key]);
    }

    open() {
      if (!this.unlocked()) return;
      if (global.Platform) global.Platform.track('shop_opened', { shop: 'skins', level: this.game.save.level });
      this.game.save.seen.skins = true;
      if (this.holdersUnlocked()) this.game.save.seen.holderSkins = true;
      this.game.persistSave();
      this.render();
      this.modal.classList.add('open');
      this.grid.scrollTop = 0;
      if (this.gift && this.giftCard) { // first visit: show the free thread
        this.giftCard.scrollIntoView({ block: 'center' });
        this.gift = this.giftCard = null;
      }
      this.game.sound.play('popup');
      // glitter twinkles: redraw previews while open
      const tick = () => {
        if (!this.modal.classList.contains('open')) return;
        const cv = this.grid.querySelector('[data-skin="thread:glitter"]');
        const canvas = cv && cv.parentElement.querySelector('canvas');
        if (canvas) global.ArrowRenderer.drawRopeSample(canvas, 'glitter', 'blue');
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

    choose(id, btnEl) {
      const g = this.game;
      const st = this.state;
      const [kind, key] = id.indexOf(':') > 0 ? id.split(':') : ['thread', id];
      if (kind === 'pack') { this.buyPack(key, btnEl); return; }
      const list = kind === 'holder' ? HOLDERS : SKINS;
      const owned = kind === 'holder' ? st.holderOwned : st.owned;
      const sk = list.find((x) => x.key === key);
      if (!sk) return;
      if ((kind === 'holder' ? st.holder : st.equip) === key) return;
      if (kind === 'holder' && !this.holdersUnlocked() && key !== 'classic') return;
      if (!owned.includes(key) && sk.premium) {
        // real-money skin: open the offer that contains it (iapStore.js)
        const iap = g.iap;
        if (!iap) return;
        g.sound.play('button');
        this.close();
        if (sk.premium === 'starter' && iap.starterLive()) iap.openStarter('skins');
        else iap.openNoAds('skins');
        return;
      }
      if (!owned.includes(key)) {
        if (g.save.coins < sk.price) {
          if (g.trackShortCoins) g.trackShortCoins(kind + '_' + key, sk.price);
          g.sound.play('bonk');
          btnEl.classList.remove('shake'); void btnEl.offsetWidth; btnEl.classList.add('shake');
          return;
        }
        g.save.coins -= sk.price;
        owned.push(key);
        if (global.Platform) {
          global.Platform.spendCoins(sk.price, kind + '_' + key);
          global.Platform.track('skin_bought', { kind, skin: key, price: sk.price });
        }
        g.updateCoinsUI(true);
        g.sound.play('star3');
        if (global.UiFx) {
          const p = global.UiFx.at(btnEl);
          global.UiFx.starBurst(p.x, p.y, 0.7);
        }
      } else {
        g.sound.play('toggle');
      }
      if (kind === 'holder') st.holder = key; else st.equip = key;
      g.persistSave();
      this.apply();
      this.render();
    }
  }

  Object.defineProperty(ThreadSkins, 'UNLOCK_LEVEL', { get: unlockLevel });
  ThreadSkins.SKINS = SKINS;
  ThreadSkins.HOLDERS = HOLDERS;
  Object.defineProperty(ThreadSkins, 'HOLDER_UNLOCK', { get: holderLevel });
  global.ThreadSkins = ThreadSkins;
})(window);
