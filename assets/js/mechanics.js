// Level mechanics registry + "NEW!" intro popup content.
//
// Every special level feature (mystery ropes now; buttons, locked holders, stitched pairs,
// pulleys... later) registers here once:
//
//   GameMechanics.register('key', {
//     title: 'Mystery Thread',               // popup headline
//     text:  'One-line rule explanation.',    // popup body (HTML allowed)
//     detect(def) { return bool },           // does this level use the mechanic?
//     demo(ctx, w, h, t) { ... }             // optional looping illustration (t = seconds)
//   });
//
// The game calls GameMechanics.newIn(def, save.seen) when a level starts and shows one popup
// per mechanic the player has not seen yet (seen key = 'm_' + key). Nothing else needs wiring:
// the first level that contains the feature becomes its tutorial level automatically.
(function (global) {
  'use strict';

  const list = [];
  const byKey = {};

  function register(key, cfg) {
    cfg.key = key;
    if (!byKey[key]) list.push(cfg);
    byKey[key] = cfg;
  }

  // mechanics in this level the player has not been introduced to (registration order)
  function newIn(def, seen) {
    if (!def) return [];
    return list.filter((m) => !seen['m_' + m.key] && safeDetect(m, def)).map((m) => m.key);
  }

  function safeDetect(m, def) {
    try { return !!m.detect(def); } catch (_) { return false; }
  }

  // ------------------------------------------------------------ demo drawing helpers
  const C = (id) => (global.ArrowColors && global.ArrowColors.get(id)) || { fill: '#2E9BFF', dark: '#1663C7', light: '#8CC8FF' };
  const ease = (x) => (x < 0 ? 0 : x > 1 ? 1 : x * x * (3 - 2 * x));

  // a short straight twisted rope with an arrow head, centred at (x, y), pointing right
  function rope(ctx, x, y, len, w, col, alpha) {
    ctx.save();
    ctx.globalAlpha = alpha == null ? 1 : alpha;
    ctx.lineCap = 'round';
    ctx.strokeStyle = col.dark;
    ctx.lineWidth = w + 4;
    ctx.beginPath(); ctx.moveTo(x - len / 2, y + 2); ctx.lineTo(x + len / 2, y + 2); ctx.stroke();
    ctx.strokeStyle = col.fill;
    ctx.lineWidth = w;
    if (col.rainbow) {
      const band = len / 6;
      ctx.lineCap = 'butt';
      for (let k = 0; k < 6; k++) {
        ctx.strokeStyle = col.stripes[k];
        ctx.beginPath(); ctx.moveTo(x - len / 2 + k * band, y); ctx.lineTo(x - len / 2 + (k + 1) * band + 0.5, y); ctx.stroke();
      }
      ctx.lineCap = 'round';
    } else {
      ctx.beginPath(); ctx.moveTo(x - len / 2, y); ctx.lineTo(x + len / 2, y); ctx.stroke();
    }
    // twist stripes
    ctx.strokeStyle = col.light;
    ctx.globalAlpha *= 0.55;
    ctx.lineWidth = 3;
    for (let sx = x - len / 2 + 4; sx < x + len / 2 - 4; sx += 9) {
      ctx.beginPath(); ctx.moveTo(sx, y - w * 0.32); ctx.lineTo(sx + 5, y + w * 0.32); ctx.stroke();
    }
    ctx.globalAlpha = alpha == null ? 1 : alpha;
    // head
    const hx = x + len / 2 + 2;
    ctx.fillStyle = col.dark;
    ctx.beginPath(); ctx.moveTo(hx + w * 0.9, y + 2); ctx.lineTo(hx - 2, y - w * 0.8 + 2); ctx.lineTo(hx - 2, y + w * 0.8 + 2); ctx.closePath(); ctx.fill();
    ctx.fillStyle = col.fill;
    ctx.beginPath(); ctx.moveTo(hx + w * 0.9, y); ctx.lineTo(hx - 2, y - w * 0.8); ctx.lineTo(hx - 2, y + w * 0.8); ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  function label(ctx, x, y, txt, size, color) {
    ctx.save();
    ctx.font = '700 ' + size + 'px Fredoka, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = color || '#FFFFFF';
    ctx.fillText(txt, x, y);
    ctx.restore();
  }

  // ------------------------------------------------------------ built-in mechanics
  register('hidden', {
    title: 'Mystery Thread',
    text: 'Ropes marked <b>?</b> hide their color. It shows the moment nothing blocks them — plan around the surprise!',
    detect: (def) => def.arrows.some((a) => a.hidden),
    demo(ctx, w, h, t) {
      // loop (4 s): blocker leaves -> "?" rope reveals pink -> slides off -> reset
      const p = t % 4;
      const y = h / 2;
      const gray = { fill: '#9AA6B8', dark: '#66738A', light: '#C9D1DD' };
      const pink = C('pink');
      const blue = C('blue');
      // blocker (blue) in front, flies away first
      const bx = w * 0.72 + ease((p - 0.4) / 0.6) * w * 0.6;
      if (p < 1.2) rope(ctx, bx, y, w * 0.2, 17, blue);
      // mystery rope
      const rev = ease((p - 1.1) / 0.35);
      const go = ease((p - 2.0) / 0.8);
      const rx = w * 0.36 + go * w * 0.9;
      const fade = p > 3.4 ? 1 - ease((p - 3.4) / 0.4) : 1;
      if (rev < 1) rope(ctx, rx, y, w * 0.3, 17, gray, (1 - rev) * fade);
      if (rev > 0) rope(ctx, rx, y, w * 0.3, 17, pink, rev * fade);
      if (rev < 1) label(ctx, rx, y + 1, '?', 20, 'rgba(255,255,255,' + (1 - rev) + ')');
      if (p > 3.6) rope(ctx, w * 0.36, y, w * 0.3, 17, gray, ease((p - 3.6) / 0.4));
    }
  });

  // mini holder for demos: colored box with 3 spools, `filled` of them wound
  function holder(ctx, x, y, col, filled, pop) {
    const w = 66, h = 40;
    ctx.save();
    ctx.translate(x, y);
    const sc = 1 + 0.12 * Math.sin(Math.PI * Math.min(1, pop || 0));
    ctx.scale(sc, sc);
    ctx.fillStyle = col.dark;
    roundRect(ctx, -w / 2, -h / 2 + 4, w, h, 9); ctx.fill();
    ctx.fillStyle = col.fill;
    roundRect(ctx, -w / 2, -h / 2, w, h, 9); ctx.fill();
    for (let k = 0; k < 3; k++) {
      const sx = -w / 2 + 13 + k * 20;
      ctx.fillStyle = '#E9C99A';
      roundRect(ctx, sx - 6, -12, 12, 24, 3); ctx.fill();
      if (k < filled) {
        ctx.fillStyle = col.light;
        roundRect(ctx, sx - 7, -8, 14, 16, 5); ctx.fill();
        ctx.fillStyle = col.dark; ctx.globalAlpha = 0.35;
        for (let j = -6; j < 8; j += 4) ctx.fillRect(sx - 7, j, 14, 1.4);
        ctx.globalAlpha = 1;
      }
    }
    ctx.restore();
  }
  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }

  register('rainbow', {
    title: 'Rainbow Thread',
    text: 'A <b>rainbow</b> rope fits any holder that is still missing a rope, and takes on its color. A little gift — use it wisely!',
    detect: (def) => def.arrows.some((a) => a.color === 'rainbow'),
    demo(ctx, w, h, t) {
      // loop (3.6 s): rainbow rope flies into the pink holder (2/3 full) -> pink completes
      const p = t % 3.6;
      const pink = C('pink');
      const rb = C('rainbow');
      const go = ease((p - 0.5) / 0.9);
      const hx = w * 0.74, hy = h * 0.5;
      const filled = p > 1.4 ? 3 : 2;
      holder(ctx, hx, hy, pink, filled, p > 1.4 ? (p - 1.4) / 0.35 : 0);
      if (p < 1.45) {
        const x = w * 0.22 + go * (hx - 30 - w * 0.22);
        const len = w * 0.26 * (1 - go * 0.7);
        rope(ctx, x, hy, len, 15 - go * 6, rb, 1 - ease((p - 1.3) / 0.15));
      }
      if (p > 1.4 && p < 2.4) {
        const k = (p - 1.4) / 1.0;
        ctx.save();
        ctx.globalAlpha = 1 - k;
        for (let i = 0; i < 6; i++) {
          const a = i * Math.PI / 3 + k;
          ctx.fillStyle = rb.stripes[i];
          ctx.beginPath(); ctx.arc(hx + Math.cos(a) * (20 + k * 30), hy + Math.sin(a) * (14 + k * 22), 3.5, 0, Math.PI * 2); ctx.fill();
        }
        ctx.restore();
      }
    }
  });

  register('long', {
    title: 'Long Threads',
    text: 'Bigger pictures, longer ropes! Threads now bend around corners — follow each one to its <b>arrow head</b> to see where it will fly.',
    detect: (def) => def.arrows.filter((a) => a.cells.length >= 4).length >= def.arrows.length * 0.35,
    demo(ctx, w, h, t) {
      // loop (3.4 s): an L-shaped long rope slides along its own path and off to the right
      const p = t % 3.4;
      const col = C('purple');
      const go = ease((p - 0.6) / 1.6) * 260;
      const pts = [[40, 26], [40, 84], [150, 84]];
      const seg = [];
      let acc = 0;
      for (let i = 1; i < pts.length; i++) { const L = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); seg.push(L); acc += L; }
      const at = (d) => {
        if (d > acc) return [pts[2][0] + (d - acc), pts[2][1]];
        let k = 0; while (k < seg.length - 1 && d > seg[k]) { d -= seg[k]; k++; }
        const a = pts[k], b = pts[k + 1], f = d / seg[k];
        return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
      };
      const draw = (wid, color, dy) => {
        ctx.beginPath();
        for (let d = go; d <= go + acc; d += 3) { const q = at(d); d === go ? ctx.moveTo(q[0], q[1] + dy) : ctx.lineTo(q[0], q[1] + dy); }
        ctx.strokeStyle = color; ctx.lineWidth = wid; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.stroke();
      };
      const fade = p > 3.0 ? 1 - ease((p - 3.0) / 0.4) : 1;
      ctx.save();
      ctx.globalAlpha = p < 0.25 ? ease(p / 0.25) : fade;
      draw(20, col.dark, 2);
      draw(16, col.fill, 0);
      const hd = at(go + acc);
      ctx.fillStyle = col.fill;
      ctx.beginPath(); ctx.moveTo(hd[0] + 16, hd[1]); ctx.lineTo(hd[0] - 2, hd[1] - 14); ctx.lineTo(hd[0] - 2, hd[1] + 14); ctx.closePath(); ctx.fill();
      ctx.restore();
    }
  });

  function button(ctx, x, y, R, alpha) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.beginPath(); ctx.arc(x, y + 2, R, 0, Math.PI * 2); ctx.fillStyle = 'rgba(25,45,80,0.2)'; ctx.fill();
    ctx.beginPath(); ctx.arc(x, y, R, 0, Math.PI * 2); ctx.fillStyle = '#F2D7AE'; ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = '#B9875A'; ctx.stroke();
    const h = R * 0.28;
    ctx.strokeStyle = '#E8607E'; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x - h, y - h); ctx.lineTo(x + h, y + h); ctx.moveTo(x + h, y - h); ctx.lineTo(x - h, y + h); ctx.stroke();
    ctx.fillStyle = '#8A5A33';
    for (const [dx, dy] of [[-h, -h], [h, -h], [-h, h], [h, h]]) { ctx.beginPath(); ctx.arc(x + dx, y + dy, 2.2, 0, Math.PI * 2); ctx.fill(); }
    ctx.restore();
  }

  register('buttons', {
    title: 'Stuck Buttons',
    text: 'Buttons block ropes too! Clear <b>every rope touching a button</b> and it pops off — opening the way (and dropping a coin).',
    detect: (def) => !!(def.buttons && def.buttons.length),
    demo(ctx, w, h, t) {
      // loop (4 s): rope beside the button leaves -> button pops -> rope behind slides out
      const p = t % 4;
      const y = h / 2;
      const bx = w * 0.62;
      const mint = C('mint'), orange = C('orange');
      // rope touching the button (above it) flies up
      const up = ease((p - 0.5) / 0.6);
      if (p < 1.2) rope(ctx, bx, y - 34 - up * 90, 40, 13, mint);
      // button pops
      const pop = ease((p - 1.15) / 0.45);
      if (p < 1.6) button(ctx, bx, y - pop * 12, 15 * (1 + pop * 0.5), 1 - pop);
      if (p >= 3.6) button(ctx, bx, y, 15, ease((p - 3.6) / 0.4));
      // rope behind it slides off to the right once the way is clear
      const go = ease((p - 1.8) / 0.8);
      const fade = p > 3.2 ? 1 - ease((p - 3.2) / 0.3) : 1;
      rope(ctx, w * 0.26 + go * w * 0.9, y, w * 0.24, 15, orange, p < 3.6 ? fade : ease((p - 3.6) / 0.4));
      if (p >= 3.6) rope(ctx, bx, y - 34, 40, 13, mint, ease((p - 3.6) / 0.4));
    }
  });

  register('locks', {
    title: 'Locked Holders',
    text: 'A padlocked holder opens after the number of ropes shown on its lock have left the board — every tap counts it down. Park its ropes on the dock until then!',
    detect: (def) => !!(def.boxLocks && def.boxLocks.some((n) => n > 0)),
    demo(ctx, w, h, t) {
      // loop (4.4 s): three ropes leave one by one, lock counts 3 -> 0 and the holder opens
      const p = t % 4.4;
      const col = C('blue');
      const n = Math.max(0, 3 - Math.floor(Math.max(0, p - 0.4) / 0.8));
      const hx = w * 0.72, hy = h * 0.5;
      holder(ctx, hx, hy, col, 0, 0);
      if (n > 0) {
        ctx.save();
        ctx.fillStyle = 'rgba(40,60,95,0.55)';
        roundRect(ctx, hx - 33, hy - 20, 66, 44, 9); ctx.fill();
        ctx.strokeStyle = '#C9D3E0'; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.arc(hx, hy - 6, 6.5, Math.PI, 0); ctx.stroke();
        ctx.fillStyle = '#F7C531'; roundRect(ctx, hx - 11, hy - 6, 22, 18, 4); ctx.fill();
        ctx.fillStyle = '#7A4E00'; ctx.font = '700 13px Fredoka, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(String(n), hx, hy + 3.5);
        ctx.restore();
      } else if (p < 3.4) {
        label(ctx, hx, hy - 30, 'Open!', 14, '#1663C7');
      }
      // ropes flying away up-left (each tap counts the lock down)
      const cols = [C('pink'), C('mint'), C('orange')];
      for (let k = 0; k < 3; k++) {
        const t0 = 0.4 + k * 0.8;
        const go = ease((p - t0) / 0.55);
        if (p > t0 + 0.6) continue;
        rope(ctx, w * 0.2 + k * 6, h * 0.28 + k * 26 - go * 90, 36, 11, cols[k], 1 - go);
      }
    }
  });

  register('pairs', {
    title: 'Stitched Pairs',
    text: 'Two ropes sewn together leave <b>together</b>! Both must be free (they never block each other) and both need a spool.',
    detect: (def) => !!(def.pairs && def.pairs.length),
    demo(ctx, w, h, t) {
      // loop (3.6 s): pink + blue ropes joined by a stitch slide off together
      const p = t % 3.6;
      const go = ease((p - 0.8) / 0.9) * w * 0.9;
      const fade = p > 2.9 ? 1 - ease((p - 2.9) / 0.3) : 1;
      const back = p > 3.2 ? ease((p - 3.2) / 0.4) : 0;
      const al = p > 3.2 ? back : fade;
      const x0 = p > 3.2 ? 0 : go;
      const y1 = h * 0.36, y2 = h * 0.66, cx = w * 0.42 + x0;
      rope(ctx, cx, y1, w * 0.34, 14, C('pink'), al);
      rope(ctx, cx, y2, w * 0.34, 14, C('blue'), al);
      ctx.save();
      ctx.globalAlpha = al;
      ctx.strokeStyle = '#FFE3EC'; ctx.lineWidth = 3; ctx.setLineDash([5, 3]);
      ctx.beginPath(); ctx.moveTo(cx, y1 + 7); ctx.lineTo(cx, y2 - 7); ctx.stroke();
      ctx.setLineDash([]);
      ctx.strokeStyle = '#E8607E'; ctx.lineWidth = 2.6;
      const my = (y1 + y2) / 2;
      ctx.beginPath(); ctx.moveTo(cx - 5, my - 5); ctx.lineTo(cx + 5, my + 5); ctx.moveTo(cx + 5, my - 5); ctx.lineTo(cx - 5, my + 5); ctx.stroke();
      ctx.restore();
      if (p < 0.8) label(ctx, w * 0.42, h * 0.12, 'tap one…', 13, '#5B7190');
    }
  });

  register('pulleys', {
    title: 'Pulleys',
    text: 'A pulley turns a rope’s path a <b>quarter turn</b> — its arrow shows which way. Follow the bend to see what blocks it!',
    detect: (def) => !!(def.pulleys && def.pulleys.length),
    demo(ctx, w, h, t) {
      // loop (3.6 s): rope slides right, wraps round the pulley and leaves upwards
      const p = t % 3.6;
      const col = C('orange');
      const px = w * 0.66, py = h * 0.66;
      // pulley
      const spin = ease((p - 0.6) / 1.6) * 6;
      ctx.save();
      ctx.translate(px, py);
      ctx.beginPath(); ctx.arc(0, 0, 17, 0, Math.PI * 2); ctx.fillStyle = '#E0A93A'; ctx.fill();
      ctx.lineWidth = 2; ctx.strokeStyle = '#7A4E12'; ctx.stroke();
      ctx.rotate(-spin);
      ctx.strokeStyle = 'rgba(122,78,18,0.7)'; ctx.lineWidth = 2;
      for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2; ctx.beginPath(); ctx.moveTo(Math.cos(a) * 4, Math.sin(a) * 4); ctx.lineTo(Math.cos(a) * 11, Math.sin(a) * 11); ctx.stroke(); }
      ctx.restore();
      label(ctx, px, py, '↺', 18, '#FFFFFF');
      // rope as a polyline: start left, run to the pulley, turn up
      const len = 90;
      const total = (px - w * 0.12) + py + 30;
      const go = ease((p - 0.5) / 1.8) * total;
      const at = (d) => (d <= px - w * 0.12 ? [w * 0.12 + d, py] : [px, py - (d - (px - w * 0.12))]);
      const fade = p > 3.1 ? 1 - ease((p - 3.1) / 0.3) : 1;
      ctx.save();
      ctx.globalAlpha = p > 3.4 ? ease((p - 3.4) / 0.2) : fade;
      const d0 = p > 3.4 ? 0 : go;
      for (const [cc, wd] of [[col.dark, 17], [col.fill, 13]]) {
        ctx.beginPath();
        for (let d = d0; d <= d0 + len; d += 3) { const q = at(d); d === d0 ? ctx.moveTo(q[0], q[1]) : ctx.lineTo(q[0], q[1]); }
        ctx.strokeStyle = cc; ctx.lineWidth = wd; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.stroke();
      }
      ctx.restore();
    }
  });

  register('chameleon', {
    title: 'Chameleon Thread',
    text: 'Its color flips every time a holder is cleared — the badge shows what comes next. Send it while it <b>matches a holder</b>; in disguise it just waits on the dock.',
    detect: (def) => def.arrows.some((a) => !!a.cham),
    demo(ctx, w, h, t) {
      // loop (4 s): holder clears -> rope flips mint -> pink -> it flies into the pink holder
      const p = t % 4;
      const pink = C('pink'), mint = C('mint');
      const flipped = p > 1.2;
      const cur = flipped ? pink : mint, nxt = flipped ? mint : pink;
      holder(ctx, w * 0.76, h * 0.5, pink, p > 3.1 ? 1 : 0, p > 3.1 ? (p - 3.1) / 0.35 : 0);
      const go = ease((p - 2.0) / 1.0);
      const x = w * 0.26 + go * (w * 0.76 - 30 - w * 0.26);
      if (p < 3.1) {
        rope(ctx, x, h * 0.5, w * 0.26 * (1 - go * 0.6), 14 - go * 5, cur, 1);
        const R = 9 * (1 + 0.4 * Math.sin(Math.max(0, Math.min(1, (p - 1.2) / 0.3)) * Math.PI));
        ctx.save();
        ctx.beginPath(); ctx.arc(x, h * 0.5, R + 2, 0, Math.PI * 2); ctx.fillStyle = '#FFFFFF'; ctx.fill();
        ctx.beginPath(); ctx.moveTo(x, h * 0.5); ctx.arc(x, h * 0.5, R, -Math.PI * 0.5, Math.PI * 0.9); ctx.closePath(); ctx.fillStyle = cur.fill; ctx.fill();
        ctx.beginPath(); ctx.moveTo(x, h * 0.5); ctx.arc(x, h * 0.5, R, Math.PI * 0.9, Math.PI * 1.5); ctx.closePath(); ctx.fillStyle = nxt.fill; ctx.fill();
        ctx.restore();
      }
      if (p > 0.9 && p < 1.5) label(ctx, w * 0.26, h * 0.18, 'holder cleared!', 12, '#5B7190');
    }
  });

  // mini holder with n spools (2 / 3 / 4) for demos
  function holderN(ctx, x, y, col, n, filled) {
    const w = 70, h = 40;
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = col.dark; roundRect(ctx, -w / 2, -h / 2 + 4, w, h, 9); ctx.fill();
    ctx.fillStyle = col.fill; roundRect(ctx, -w / 2, -h / 2, w, h, 9); ctx.fill();
    const step = w / (n + 1), sw = n === 4 ? 10 : 12;
    for (let k = 0; k < n; k++) {
      const sx = -w / 2 + step * (k + 1);
      ctx.fillStyle = '#E9C99A'; roundRect(ctx, sx - sw / 2, -12, sw, 24, 3); ctx.fill();
      if (k < filled) { ctx.fillStyle = col.light; roundRect(ctx, sx - sw / 2 - 1, -8, sw + 2, 16, 5); ctx.fill(); }
    }
    ctx.restore();
  }

  register('caps', {
    title: 'Holder Sizes',
    text: 'Not every holder has 3 spools any more — some take <b>2</b>, some take <b>4</b>. Count the spools before you park ropes on the dock!',
    detect: (def) => !!(def.boxCaps && def.boxCaps.some((c) => c && c !== 3)),
    demo(ctx, w, h, t) {
      const p = t % 3;
      const k = Math.floor(p / 0.6) % 5;
      holderN(ctx, w * 0.26, h * 0.5, C('mint'), 2, Math.min(2, k));
      holderN(ctx, w * 0.74, h * 0.5, C('purple'), 4, Math.min(4, k));
      label(ctx, w * 0.26, h * 0.15, '2 spools', 12, '#5B7190');
      label(ctx, w * 0.74, h * 0.15, '4 spools', 12, '#5B7190');
    }
  });

  register('tightDock', {
    title: 'Smaller Dock',
    text: 'The sky is crowded — the dock has <b>fewer pins</b> here. Every rope you park counts double, so plan ahead (the +1 Pin booster still helps)!',
    detect: (def) => (def.dockSize || 5) < 5,
    demo(ctx, w, h, t) {
      const p = t % 2.4;
      const n = p < 1.2 ? 5 : 4;
      const x0 = w / 2 - (n - 1) * 22;
      ctx.save();
      ctx.fillStyle = '#2E4A7A'; roundRect(ctx, x0 - 26, h * 0.3, (n - 1) * 44 + 52, h * 0.44, 12); ctx.fill();
      for (let k = 0; k < n; k++) {
        const x = x0 + k * 44;
        ctx.fillStyle = '#E8B84A'; roundRect(ctx, x - 3, h * 0.36, 6, h * 0.3, 3); ctx.fill();
        ctx.beginPath(); ctx.arc(x, h * 0.36, 6, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
      label(ctx, w / 2, h * 0.88, n + ' pins', 13, '#5B7190');
    }
  });

  global.GameMechanics = { register, newIn, get: (k) => byKey[k], list: () => list.slice(), rope, label, ease, color: C };
})(window);
