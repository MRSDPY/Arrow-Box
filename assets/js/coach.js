// GameCoach: in-game tips. A pointing hand (taps on a target), an optional glowing frame around an area,
// and a stitched linen bubble with one short line. It never blocks taps (pointer-events: none), so the
// player can keep playing while it shows. One tip at a time; show() replaces the current one.
//
//   coach.show({ id, at: () => ({x, y}) | {x,y,w,h}, title, text, hand: true, frame: false, ttl: 4,
//                side: 'above'|'below', bubbleBottom: () => y, onHide })
//   coach.hide(id?)   -> hides the tip (only that id, if given)
//   coach.current     -> id of the tip on screen, or null
//
// Positions are viewport pixels (getBoundingClientRect space); `at` is a function so the tip follows a
// rotation / resize. Used by arrowGame.js: level 1 walk-through, first rope on a pin, new boosters, and
// the "Stuck? Try a Hint" nudge.
(function (global) {
  'use strict';

  const HAND_SVG =
    '<svg viewBox="0 0 64 64" aria-hidden="true">' +
    '<path d="M16 12A6 6 0 0 1 28 12L28 29Q28 26 31.5 26Q35 26 35 29.5L35 31Q35 28.5 38.5 28.5Q42 28.5 42 32L42 33.5' +
    'Q42 31 45.5 31Q49 31 49 34.5L49 46Q49 60 36 60L30 60Q22 60 17 52L9.5 41Q7.5 37.5 10.5 35.5Q13.5 33.5 16 36.5Z"' +
    ' fill="#FFFFFF" stroke="#5E3410" stroke-width="3" stroke-linejoin="round"/>' +
    '<path d="M28 29L28 36M35 31L35 37M42 33.5L42 38" stroke="#5E3410" stroke-width="2" stroke-linecap="round" fill="none"/>' +
    '</svg>';
  // fingertip inside the 64x64 box
  const TIP_X = 22 / 64, TIP_Y = 5 / 64;

  class GameCoach {
    constructor(host) {
      this.host = host || document.body;
      this.el = document.createElement('div');
      this.el.className = 'coach';
      this.el.innerHTML =
        '<div class="coach-frame"></div><div class="coach-ripple"></div>' +
        '<div class="coach-hand">' + HAND_SVG + '</div>' +
        '<div class="coach-bubble"><b></b><span></span></div>';
      this.host.appendChild(this.el);
      this.frame = this.el.querySelector('.coach-frame');
      this.ripple = this.el.querySelector('.coach-ripple');
      this.hand = this.el.querySelector('.coach-hand');
      this.bubble = this.el.querySelector('.coach-bubble');
      this.current = null;
      this.tip = null;
      const re = () => { if (this.tip) this.place(); };
      global.addEventListener('resize', re);
      global.addEventListener('gameviewport', re);
    }

    show(tip) {
      clearTimeout(this.timer);
      this.tip = tip;
      this.current = tip.id || 'tip';
      this.bubble.querySelector('b').textContent = tip.title || '';
      this.bubble.querySelector('b').style.display = tip.title ? '' : 'none';
      this.bubble.querySelector('span').textContent = tip.text || '';
      this.bubble.querySelector('span').style.display = tip.text ? '' : 'none';
      this.el.classList.toggle('no-hand', tip.hand === false);
      this.el.classList.toggle('no-bubble', !tip.title && !tip.text); // just the hand
      this.el.classList.toggle('with-frame', !!tip.frame);
      this.el.classList.remove('show');
      void this.el.offsetWidth; // restart the pop-in
      if (!this.place()) { this.hide(); return; }
      this.el.classList.add('show');
      if (tip.ttl) this.timer = setTimeout(() => this.hide(this.current), tip.ttl * 1000);
    }

    hide(id) {
      if (id && id !== this.current) return;
      clearTimeout(this.timer);
      const tip = this.tip;
      this.tip = null;
      this.current = null;
      this.el.classList.remove('show');
      if (tip && tip.onHide) tip.onHide();
    }

    // returns false when the target is gone (e.g. the rope already left)
    place() {
      const tip = this.tip;
      if (!tip) return false;
      const t = typeof tip.at === 'function' ? tip.at() : tip.at;
      if (!t) return false;
      const host = this.el.getBoundingClientRect();
      const W = host.width, H = host.height;
      const w = t.w || 0, h = t.h || 0;
      const x = (t.w ? t.x + w / 2 : t.x) - host.left;
      const y = (t.h ? t.y + h / 2 : t.y) - host.top;

      if (tip.frame && t.w) {
        const pad = 6;
        Object.assign(this.frame.style, {
          left: (t.x - host.left - pad) + 'px', top: (t.y - host.top - pad) + 'px',
          width: (w + pad * 2) + 'px', height: (h + pad * 2) + 'px'
        });
      }
      this.ripple.style.left = x + 'px';
      this.ripple.style.top = y + 'px';
      // big computer screens (body.desk): hand and bubble grow with the rest of the UI; 1 everywhere else
      const big = document.body.classList.contains('desk') ? Math.max(1, parseFloat(document.documentElement.style.getPropertyValue('--ui')) || 1) : 1;
      const hs = 58 * big;
      this.hand.style.width = this.hand.style.height = hs + 'px';
      this.hand.style.left = (x - hs * TIP_X) + 'px';
      this.hand.style.top = (y - hs * TIP_Y) + 'px';

      // bubble below the target in the top half of the screen, above it in the bottom half
      const below = tip.side ? tip.side === 'below' : y < H * 0.5;
      const bw = Math.min(300 * big, W - 24);
      this.bubble.style.maxWidth = bw + 'px';
      const br = this.bubble.getBoundingClientRect();
      const bwReal = br.width || bw;
      const bx = Math.max(12, Math.min(W - 12 - bwReal, x - bwReal / 2));
      const gapY = (t.h ? h / 2 : 0) + (tip.hand === false ? 16 : below ? 64 * big : 44);
      let by = below ? y + gapY : y - gapY - (br.height || 60);
      // bubbleBottom: keep the bubble off the board (its bottom edge at this viewport y)
      const bb = typeof tip.bubbleBottom === 'function' ? tip.bubbleBottom() : tip.bubbleBottom;
      if (!below && bb) by = Math.min(by, bb - host.top - (br.height || 60));
      by = Math.max(8, Math.min(H - (br.height || 60) - 8, by));
      this.bubble.style.left = bx + 'px';
      this.bubble.style.top = by + 'px';
      this.bubble.classList.toggle('above', !below);
      this.bubble.style.setProperty('--arrow-x', Math.max(18, Math.min(bwReal - 18, x - bx)) + 'px');
      return true;
    }
  }

  global.GameCoach = GameCoach;
})(window);
