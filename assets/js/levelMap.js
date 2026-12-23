// World map / level select: a vertical scroller (level 1 at the bottom) where levels sit on a
// stitched thread path, grouped into themed worlds of 10 levels.
//
//   const map = new LevelMap(game);  map.open({ celebrate: levelNum })  map.close()
//
// Own drag scroller (touch + mouse drag with momentum, mouse wheel), so it works inside
// portal iframes and with the game's global touch/scroll blocking.
(function (global) {
  'use strict';

  const PER_WORLD = 10;
  const WORLDS = [
    { name: 'Sewing Basket', color: '#FF6B8A', dark: '#C2253F', light: '#FFD3DC', icon: '🧺', props: ['p-yarn', 'p-cushion', 'p-thimble', 'p-button'] },
    { name: 'Button Box', color: '#FFB703', dark: '#C98600', light: '#FFEBB0', icon: '🎀', props: ['p-button', 'p-button', 'p-needle', 'p-scissors'] },
    { name: 'Quilt Meadow', color: '#2EC98F', dark: '#14805A', light: '#C6F5E3', icon: '🌼', props: ['p-flower', 'p-patch', 'p-flower', 'p-button'] },
    { name: 'Yarn Mountain', color: '#8B5CF6', dark: '#5B33B5', light: '#E2D6FF', icon: '🧶', props: ['p-yarn', 'p-yarn', 'p-needle', 'p-patch'] },
    { name: 'Lace Lagoon', color: '#2E9BFF', dark: '#1663C7', light: '#CFE7FF', icon: '🌊', props: ['p-button', 'p-patch', 'p-yarn', 'p-thimble'] },
    { name: 'Velvet Castle', color: '#FF8A3D', dark: '#C2550F', light: '#FFDCC4', icon: '🏰', props: ['p-patch', 'p-scissors', 'p-cushion', 'p-yarn'] },
    { name: 'Ribbon Railway', color: '#14B8A6', dark: '#0B7C72', light: '#C4F1EC', icon: '🚂', props: ['p-yarn', 'p-needle', 'p-button', 'p-patch'] },
    { name: 'Silk Garden', color: '#D96BE0', dark: '#9C2FA3', light: '#F6D5F8', icon: '🌸', props: ['p-flower', 'p-flower', 'p-thimble', 'p-yarn'] },
    { name: 'Tapestry Sky', color: '#5B7CFA', dark: '#3349B8', light: '#D9E1FF', icon: '🎈', props: ['p-patch', 'p-button', 'p-cushion', 'p-needle'] },
    { name: 'Golden Loom', color: '#E0A100', dark: '#9E7000', light: '#FFF0B8', icon: '🏆', props: ['p-scissors', 'p-yarn', 'p-thimble', 'p-button'] }
  ];
  // phase 1 = 10 worlds x 10 levels; the map always shows every world so players see what's ahead
  const PHASE_LEVELS = WORLDS.length * PER_WORLD;

  const PROP_TINTS = ['#FF6B8A', '#FFB703', '#2EC98F', '#8B5CF6', '#2E9BFF', '#FF8A3D'];

  // deterministic pseudo-random so the map looks the same every time it opens
  function seeded(n) {
    const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
    return x - Math.floor(x);
  }

  function el(tag, cls, html) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html != null) e.innerHTML = html;
    return e;
  }

  class LevelMap {
    constructor(game) {
      this.game = game;
      this.view = document.getElementById('mapView');
      this.content = document.getElementById('mapContent');
      this.y = 0;
      this.vy = 0;
      this.minY = 0;
      this.dragging = false;
      this.raf = 0;
      this.bindScroll();
      this.content.addEventListener('click', (e) => this.onClick(e));
    }

    worldOf(level) {
      return WORLDS[Math.floor((level - 1) / PER_WORLD) % WORLDS.length];
    }

    totalLevels() {
      const authored = (global.ArrowLevels && global.ArrowLevels.count()) || 30;
      return Math.max(PHASE_LEVELS, authored, this.game.save.level);
    }

    // ------------------------------------------------------------------ build
    async build() {
      const game = this.game;
      if (game.levelsReady) await game.levelsReady;
      const W = this.view.clientWidth;
      const ui = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--ui')) || 1;
      const n = this.totalLevels();
      const worlds = Math.ceil(n / PER_WORLD);
      const spacing = Math.round(134 * Math.min(1.25, Math.max(0.8, ui)));
      const headerGap = Math.round(150 * Math.min(1.2, Math.max(0.85, ui)));
      const bottomPad = 150, topPad = 190;
      const cx = W / 2;
      const amp = Math.min(W * 0.27, 170);
      const H = bottomPad + n * spacing + worlds * headerGap + topPad;
      this.contentH = H;
      this.nodeSize = Math.round(70 * Math.min(1.2, Math.max(0.85, ui)));

      const yOf = (i) => H - (bottomPad + i * spacing + Math.floor(i / PER_WORLD) * headerGap); // i = 0-based
      const xOf = (i) => cx + Math.sin(i * 0.95 + 0.5) * amp;
      this.pos = [];
      for (let i = 0; i < n; i++) this.pos.push({ x: xOf(i), y: yOf(i) });

      this.content.innerHTML = '';
      this.content.style.height = H + 'px';
      const save = game.save;
      const cur = save.level;

      // world bands + headers
      for (let w = 0; w < worlds; w++) {
        const th = WORLDS[w % WORLDS.length];
        const first = w * PER_WORLD, last = Math.min(n, first + PER_WORLD) - 1;
        const bandBottom = yOf(first) + spacing * 0.7 + (w === 0 ? bottomPad * 0.6 : 0);
        const bandTop = yOf(last) - spacing * 0.5 - headerGap * 0.55;
        const band = el('div', 'map-band');
        band.style.top = bandTop + 'px';
        band.style.height = bandBottom - bandTop + 'px';
        band.style.setProperty('--wc', th.color);
        band.style.setProperty('--wl', th.light);
        // two slow clouds per world
        for (let c = 0; c < 2; c++) {
          const cloud = el('div', 'map-cloud', '<svg><use href="#p-cloud"/></svg>');
          cloud.style.top = 14 + c * 48 + seeded(w * 7 + c) * 10 + '%';
          cloud.style.animationDuration = 38 + seeded(w * 3 + c) * 20 + 's';
          cloud.style.animationDelay = -seeded(w + c * 5) * 45 + 's';
          cloud.style.setProperty('--co', (0.3 + seeded(w * 11 + c) * 0.15).toFixed(2));
          cloud.style.setProperty('--cs', (0.65 + seeded(c + w) * 0.5).toFixed(2));
          band.appendChild(cloud);
        }
        this.content.appendChild(band);

        let stars = 0;
        for (let l = first + 1; l <= last + 1; l++) stars += save.stars[l] || 0;
        const unlocked = cur > first;
        const head = el('div', 'map-world' + (unlocked ? '' : ' locked'));
        head.style.top = yOf(last) - spacing * 0.5 - headerGap * 0.45 + 'px';
        head.style.setProperty('--wc', th.color);
        head.style.setProperty('--wd', th.dark);
        head.innerHTML =
          '<div class="mw-icon">' + (unlocked ? th.icon : '🔒') + '</div>' +
          '<div class="mw-text"><div class="mw-k">WORLD ' + (w + 1) + '</div><div class="mw-name">' + th.name + '</div></div>' +
          '<div class="mw-stars">★ ' + stars + '/' + (last - first + 1) * 3 + '</div>';
        this.content.appendChild(head);
      }

      // stitched thread path
      const svgNS = 'http://www.w3.org/2000/svg';
      const svg = document.createElementNS(svgNS, 'svg');
      svg.setAttribute('class', 'map-path');
      svg.setAttribute('width', W);
      svg.setAttribute('height', H);
      const pathD = (from, to) => {
        let d = '';
        for (let i = from; i <= to; i++) {
          const p = this.pos[i];
          if (i === from) { d += 'M' + p.x + ' ' + p.y; continue; }
          const q = this.pos[i - 1];
          const my = (p.y + q.y) / 2;
          d += ' C' + q.x + ' ' + my + ' ' + p.x + ' ' + my + ' ' + p.x + ' ' + p.y;
        }
        return d;
      };
      const mk = (d, cls) => {
        const p = document.createElementNS(svgNS, 'path');
        p.setAttribute('d', d);
        p.setAttribute('class', cls);
        svg.appendChild(p);
      };
      const doneTo = Math.min(n - 1, cur - 1);
      mk(pathD(0, n - 1), 'mp-base');
      if (doneTo > 0) {
        mk(pathD(0, doneTo), 'mp-done');
        mk(pathD(0, doneTo), 'mp-stitch');
      }
      mk(pathD(Math.max(0, doneTo), n - 1), 'mp-todo');
      this.content.appendChild(svg);

      // scenery props on the empty side of the path
      const nodeR = this.nodeSize / 2;
      let lastProp = '';
      for (let i = 0; i < n; i++) {
        if (seeded(i * 3.7) < 0.3) continue; // leave some rows empty so it never feels crowded
        if (i % PER_WORLD === PER_WORLD - 1) continue; // keep the area under world banners clear
        const th = WORLDS[Math.floor(i / PER_WORLD) % WORLDS.length];
        const p = this.pos[i];
        const side = p.x > cx ? -1 : 1;
        const size = Math.round((44 + seeded(i * 1.3) * 22) * Math.min(1.2, Math.max(0.85, ui)));
        let x = cx + side * (amp * 0.55 + nodeR + 18 + seeded(i * 2.1) * (W * 0.12));
        x = Math.max(size * 0.6 + W * 0.05, Math.min(W * 0.95 - size * 0.6, x));
        if (Math.abs(x - p.x) < nodeR + size * 0.6) continue;
        const y = p.y + (seeded(i * 5.3) - 0.5) * spacing * 0.5;
        let pi = Math.floor(seeded(i * 9.1) * th.props.length);
        for (let t = 0; t < th.props.length && th.props[pi] === lastProp; t++) pi = (pi + 1) % th.props.length; // no identical neighbours
        lastProp = th.props[pi];
        const prop = el('div', 'map-prop', '<svg><use href="#' + lastProp + '"/></svg>');
        prop.style.left = x + 'px';
        prop.style.top = y + 'px';
        prop.style.setProperty('--ps', size + 'px');
        prop.style.setProperty('--r', Math.round((seeded(i * 4.4) - 0.5) * 40) + 'deg');
        prop.style.color = seeded(i * 6.6) < 0.55 ? th.color : PROP_TINTS[Math.floor(seeded(i * 8.8) * PROP_TINTS.length)];
        prop.style.animationDelay = -seeded(i * 7.7) * 5 + 's';
        prop.style.opacity = (0.3 + seeded(i) * 0.1).toFixed(2); // background scenery: low opacity so it never competes with level buttons
        this.content.appendChild(prop);
      }

      // level nodes
      this.nodes = [];
      for (let i = 0; i < n; i++) {
        const lv = i + 1;
        const p = this.pos[i];
        const th = this.worldOf(lv);
        const state = lv < cur ? 'done' : lv === cur ? 'current' : 'locked';
        const node = el('button', 'lv-node ' + state);
        node.dataset.level = lv;
        node.style.left = p.x + 'px';
        node.style.top = p.y + 'px';
        node.style.setProperty('--wc', th.color);
        node.style.setProperty('--wd', th.dark);
        node.style.setProperty('--sz', this.nodeSize + 'px');
        const def = state !== 'locked' ? global.ArrowLevels.getLevel(lv) : null;
        let inner = '';
        if (state === 'locked') {
          inner = '<div class="ln-face"><svg class="ico"><use href="#i-lock"/></svg></div>';
        } else {
          inner = (state === 'current' ? '<div class="ln-halo"></div>' : '') + '<div class="ln-face"><canvas width="128" height="128"></canvas>' + (state === 'current' ? '<b>?</b>' : '') + '</div>';
        }
        inner += '<div class="ln-num">' + lv + '</div>';
        if (state === 'done') {
          const st = save.stars[lv] || 0;
          inner += '<div class="ln-stars">' + [0, 1, 2].map((k) => '<i class="' + (k < st ? 'on' : '') + '">★</i>').join('') + '</div>';
        }
        if (state === 'current') {
          inner += '<div class="ln-marker"><div class="lm-shade"><div class="lm-pin"><svg><use href="#i-spoolart"/></svg></div></div></div><div class="ln-play"><span>PLAY</span></div>';
        }
        node.innerHTML = inner;
        if (def && def.mask) {
          const cv = node.querySelector('canvas');
          global.ArrowRenderer.drawPicture(cv, def.mask, state === 'done' ? def.art : { '#': '#4A6FA8' });
        }
        if (state === 'done' && def && def.name) node.title = def.name;
        this.content.appendChild(node);
        this.nodes.push(node);
      }

      // "more soon" sign at the very top
      const soon = el('div', 'map-soon', '<span>✨</span> More pictures coming soon!');
      soon.style.top = '46px';
      this.content.appendChild(soon);

      this.viewH = this.view.clientHeight;
      this.minY = Math.min(0, this.viewH - H);
      this.pauseOffscreenDecor();
      // total stars in the top bar
      let totalStars = 0;
      for (let l = 1; l <= n; l++) totalStars += save.stars[l] || 0;
      document.getElementById('mapStars').textContent = totalStars + ' / ' + n * 3;
    }

    async open(opts) {
      opts = opts || {};
      await this.build();
      const focus = Math.min(this.totalLevels(), this.game.save.level) - 1;
      this.y = this.clampY(this.viewH * 0.55 - this.pos[focus].y);
      this.apply();
      if (opts.celebrate) {
        const node = this.nodes[opts.celebrate - 1];
        const next = this.nodes[opts.celebrate];
        if (node) node.classList.add('celebrate');
        if (next) setTimeout(() => next.classList.add('unlocking'), 500);
        setTimeout(() => {
          if (!global.UiFx || !node) return;
          const p = global.UiFx.at(node.querySelector('.ln-face'));
          global.UiFx.starBurst(p.x, p.y, 0.8);
          this.game.sound.play('star', 0.5);
        }, 700);
      }
    }

    // The map has ~70 swaying props and drifting clouds over 18 screens of height. Their endless CSS
    // animations made the GPU redraw for decorations nobody could see: only the ones near the view
    // animate (the stitch path and level markers are not touched).
    pauseOffscreenDecor() {
      if (this.decorIO) this.decorIO.disconnect();
      if (!global.IntersectionObserver) return;
      this.decorIO = new IntersectionObserver((entries) => {
        for (const e of entries) e.target.style.animationPlayState = e.isIntersecting ? '' : 'paused';
      }, { root: this.view, rootMargin: '120px 0px' });
      this.content.querySelectorAll('.map-prop, .map-cloud').forEach((d) => {
        d.style.animationPlayState = 'paused';
        this.decorIO.observe(d);
      });
    }

    // ------------------------------------------------------------------ scrolling
    clampY(y) {
      return Math.max(this.minY, Math.min(0, y));
    }

    apply() {
      this.content.style.transform = 'translate3d(0,' + Math.round(this.y) + 'px,0)';
    }

    animate() {
      if (this.raf) return;
      let last = performance.now();
      const step = (now) => {
        const dt = Math.min(0.05, (now - last) / 1000);
        last = now;
        if (!this.dragging) {
          this.y += this.vy * dt;
          this.vy *= Math.pow(0.04, dt); // friction
          // rubber band back inside the limits
          if (this.y > 0) { this.y += (0 - this.y) * Math.min(1, dt * 12); this.vy *= 0.5; }
          if (this.y < this.minY) { this.y += (this.minY - this.y) * Math.min(1, dt * 12); this.vy *= 0.5; }
        }
        this.apply();
        const settled = !this.dragging && Math.abs(this.vy) < 4 && this.y <= 0.5 && this.y >= this.minY - 0.5;
        if (settled) {
          this.y = this.clampY(this.y);
          this.apply();
          this.raf = 0;
          return;
        }
        this.raf = requestAnimationFrame(step);
      };
      this.raf = requestAnimationFrame(step);
    }

    bindScroll() {
      const v = this.view;
      let startY = 0, startScroll = 0, lastY = 0, lastT = 0, moved = 0;
      v.addEventListener('pointerdown', (e) => {
        this.dragging = true;
        moved = 0;
        startY = lastY = e.clientY;
        lastT = performance.now();
        startScroll = this.y;
        this.vy = 0;
        this.animate();
      });
      // move/up on window (not pointer capture) so taps still reach the level buttons
      window.addEventListener('pointermove', (e) => {
        if (!this.dragging) return;
        const now = performance.now();
        let ny = startScroll + (e.clientY - startY);
        // resistance past the ends
        if (ny > 0) ny = ny * 0.4;
        if (ny < this.minY) ny = this.minY + (ny - this.minY) * 0.4;
        this.y = ny;
        moved = Math.max(moved, Math.abs(e.clientY - startY));
        const dt = Math.max(1, now - lastT) / 1000;
        this.vy = this.vy * 0.6 + ((e.clientY - lastY) / dt) * 0.4;
        lastY = e.clientY;
        lastT = now;
      });
      const end = () => {
        if (!this.dragging) return;
        this.dragging = false;
        this.suppressClick = moved > 8;
        this.vy = Math.max(-4000, Math.min(4000, this.vy));
        this.animate();
      };
      window.addEventListener('pointerup', end);
      window.addEventListener('pointercancel', end);
      v.addEventListener('wheel', (e) => {
        this.vy = 0;
        this.y = this.clampY(this.y - e.deltaY);
        this.apply();
      }, { passive: true });
      window.addEventListener('gameviewport', () => {
        if (document.getElementById('screenMap').classList.contains('active')) this.open();
      });
    }

    onClick(e) {
      if (this.suppressClick) {
        this.suppressClick = false;
        return;
      }
      const node = e.target.closest('.lv-node');
      if (!node) return;
      const lv = parseInt(node.dataset.level, 10);
      if (lv > this.game.save.level) {
        node.classList.remove('shake');
        void node.offsetWidth;
        node.classList.add('shake');
        this.game.sound.play('bonk', 0.4);
        return;
      }
      if (!this.game.canStartLevel(lv, () => this.game.transition(() => this.game.startLevel(lv), null, 'LEVEL ' + lv))) return;
      this.game.sound.play('button');
      this.game.transition(() => this.game.startLevel(lv), e, 'LEVEL ' + lv);
    }
  }

  LevelMap.WORLDS = WORLDS;
  LevelMap.PER_WORLD = PER_WORLD;
  global.LevelMap = LevelMap;
})(window);
