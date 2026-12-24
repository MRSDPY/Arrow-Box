// High-DPI Canvas Renderer for Arrow Box Puzzle — rope arrows + wooden spool holders
(function (global) {
  'use strict';

  const DIRS = {
    U: { dr: -1, dc: 0, angle: -Math.PI / 2 },
    D: { dr: 1, dc: 0, angle: Math.PI / 2 },
    L: { dr: 0, dc: -1, angle: Math.PI },
    R: { dr: 0, dc: 1, angle: 0 }
  };

  const WOOD = {
    light: '#F6C987',
    mid: '#E7A85E',
    dark: '#B8763A',
    deep: '#8A5326',
    hole: '#5E3517'
  };

  const BLOCKER_COLOR = { fill: '#FF5A6E', dark: '#B81E37', light: '#FFA3AF' };
  const HIDDEN_COLOR = { fill: '#AEB8C6', dark: '#6F7B8E', light: '#DCE2EA' };
  // chameleon thread: color it shows now / a parked dock entry 'true~alt~p'
  function chamLive(arrow, state) {
    if (!arrow.cham) return arrow.color;
    return ((state.cleared | 0) + arrow.cham.p) % 2 === 0 ? arrow.color : arrow.cham.alt;
  }
  function entryShows(d, state) {
    if (!d || d.indexOf('~') < 0) return d;
    const [t, alt, p] = d.split('~');
    return ((state.cleared | 0) + (p | 0)) % 2 === 0 ? t : alt;
  }

  // thread skin (cosmetic rope surface): classic | silk | candy | wool | glitter | golden (No Ads) | pearl (Starter Pack)
  let currentSkin = 'classic';
  // holder skin (cosmetic box finish): classic | wood | velvet | gingham | gold
  let currentHolderSkin = 'classic';

  // Holder = a wooden sewing box: frame, felt inside in its color, a sewn cloth front in its color. The skins
  // change the frame and the finish, never the color. All of this is fixed art: the game draws it once per
  // color into a sprite (ArrowRenderer.sprite), so it costs one image copy per frame.
  const EDGE = '#5E3410';
  const FRAMES = {
    classic: { top: '#F8CF93', mid: '#DE9C57', low: '#A5662F', edge: EDGE },
    wood: { top: '#A9713F', mid: '#7F4E27', low: '#573214', edge: '#331B09' },
    velvet: { top: '#FFE9A6', mid: '#EDB93C', low: '#A8761A', edge: '#6B450B' },
    gingham: { top: '#FFFFFF', mid: '#F4EBDD', low: '#D2BFA2', edge: '#8A6B46' },
    gold: { top: '#FFF3B8', mid: '#FFCB3A', low: '#C98A0C', edge: '#7A4E00' }
  };
  function vGrad(ctx, y0, y1, a, b, c) {
    const g = ctx.createLinearGradient(0, y0, 0, y1);
    g.addColorStop(0, a);
    if (c) { g.addColorStop(0.5, b); g.addColorStop(1, c); } else g.addColorStop(1, b);
    return g;
  }
  function holderGeom(x, y, w, h) {
    const f = w * 0.05;
    return { x, y, w, h, f, backY: y + h * 0.16, backH: h * 0.8, lipX: x - w * 0.02, lipW: w * 1.04, lipY: y + h * 0.77, lipH: h * 0.27, r: w * 0.11 };
  }

  // wooden frame + felt inside (behind the spools)
  function paintHolderBack(ctx, x, y, w, h, c, skin) {
    const G = holderGeom(x, y, w, h), F = FRAMES[skin] || FRAMES.classic, f = G.f;
    drawEllipse(ctx, x + w / 2, y + h + w * 0.05, w * 0.47, w * 0.05);
    ctx.fillStyle = 'rgba(20, 40, 80, 0.25)';
    ctx.fill();
    roundRectPath(ctx, x, G.backY, w, G.backH, G.r);
    ctx.fillStyle = vGrad(ctx, G.backY, G.backY + G.backH, F.top, F.mid, F.low);
    ctx.fill();
    ctx.lineWidth = Math.max(1.4, w * 0.018);
    ctx.strokeStyle = F.edge;
    ctx.stroke();
    roundRectPath(ctx, x + f, G.backY + f, w - f * 2, G.backH - f, G.r * 0.6);
    ctx.fillStyle = vGrad(ctx, G.backY, G.lipY, shade(c.dark, -0.3), shade(c.dark, 0.04));
    ctx.fill();
    if (skin === 'velvet') { // quilted felt
      ctx.save();
      ctx.clip();
      ctx.strokeStyle = 'rgba(255,255,255,0.2)';
      ctx.lineWidth = Math.max(1, w * 0.011);
      const st = w * 0.14, bh = G.backH;
      for (let k = -bh; k < w + bh; k += st) {
        ctx.beginPath(); ctx.moveTo(x + k, G.backY); ctx.lineTo(x + k + bh, G.backY + bh);
        ctx.moveTo(x + k + bh, G.backY); ctx.lineTo(x + k, G.backY + bh); ctx.stroke();
      }
      ctx.restore();
    }
    roundRectPath(ctx, x + f, G.backY + f, w - f * 2, G.backH - f, G.r * 0.6);
    ctx.lineWidth = Math.max(1, w * 0.012);
    ctx.strokeStyle = F.edge;
    ctx.globalAlpha = 0.6;
    ctx.stroke();
    ctx.globalAlpha = 1;
    // light on the top edge of the frame
    roundRectPath(ctx, x + w * 0.08, G.backY + f * 0.28, w * 0.84, f * 0.26, 2);
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.fill();
  }

  // cloth in the holder's color with a sewn edge; top..bottom lets the closing box use the same cloth
  function paintCloth(ctx, x, y, w, h, c, skin, r) {
    roundRectPath(ctx, x, y + h * 0.1, w, h, r);
    ctx.fillStyle = shade(c.dark, -0.3);
    ctx.fill();
    roundRectPath(ctx, x, y, w, h, r);
    ctx.fillStyle = vGrad(ctx, y, y + h, c.light, c.fill, shade(c.fill, -0.12));
    ctx.fill();
    ctx.save();
    ctx.clip();
    if (skin === 'gingham') {
      const sq = Math.max(3.5, w * 0.075);
      ctx.fillStyle = 'rgba(255,255,255,0.34)';
      for (let xx = x, i = 0; xx < x + w; xx += sq, i++) if (i % 2 === 0) ctx.fillRect(xx, y, sq, h);
      for (let yy = y, i = 0; yy < y + h; yy += sq, i++) if (i % 2 === 0) ctx.fillRect(x, yy, w, sq);
    } else if (skin === 'wood') { // painted planks instead of cloth
      ctx.strokeStyle = 'rgba(50,25,5,0.4)';
      ctx.lineWidth = Math.max(1, w * 0.014);
      const n = Math.max(2, Math.round(h / (w * 0.12)));
      for (let k = 1; k < n; k++) { ctx.beginPath(); ctx.moveTo(x, y + (h * k) / n); ctx.lineTo(x + w, y + (h * k) / n); ctx.stroke(); }
      ctx.lineWidth = Math.max(0.7, w * 0.007);
      for (let k = 0; k < n; k++) {
        const yy = y + (h * (k + 0.5)) / n;
        ctx.beginPath(); ctx.moveTo(x, yy);
        for (let xx = x; xx <= x + w; xx += 5) ctx.lineTo(xx, yy + Math.sin((xx - x) * 0.11 + k * 2) * h * 0.035);
        ctx.stroke();
      }
    }
    ctx.restore();
    roundRectPath(ctx, x, y, w, h, r);
    ctx.lineWidth = Math.max(1.4, w * 0.017);
    ctx.strokeStyle = shade(c.dark, -0.12);
    ctx.stroke();
    const p = w * 0.042;
    if (skin === 'velvet' || skin === 'gold') {
      roundRectPath(ctx, x + p, y + p, w - p * 2, h - p * 2, r * 0.6);
      ctx.lineWidth = Math.max(1.6, w * 0.02);
      ctx.strokeStyle = skin === 'gold' ? '#FFE27A' : '#F4C430';
      ctx.stroke();
    } else if (skin !== 'wood') {
      ctx.setLineDash([w * 0.042, w * 0.03]);
      roundRectPath(ctx, x + p, y + p, w - p * 2, h - p * 2, r * 0.6);
      ctx.lineWidth = Math.max(1.2, w * 0.014);
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.stroke();
      ctx.setLineDash([]);
    }
    if (skin === 'wood' || skin === 'gold') { // nails / studs
      ctx.fillStyle = skin === 'gold' ? '#FFF6CF' : 'rgba(40,20,5,0.6)';
      for (const fx of [0.075, 0.925]) { drawEllipse(ctx, x + w * fx, y + h * 0.5, w * 0.019, w * 0.019); ctx.fill(); }
    }
  }

  function paintHolderFront(ctx, x, y, w, h, c, skin) {
    const G = holderGeom(x, y, w, h);
    paintCloth(ctx, G.lipX, G.lipY, G.lipW, G.lipH, c, skin, w * 0.085);
  }

  // a full holder closes: cloth front up, wooden lid down, then a ribbon with a bow in its color. k = 0..1
  function paintClosedHolder(ctx, x, y, w, h, c, skin, k) {
    const G = holderGeom(x, y, w, h), F = FRAMES[skin] || FRAMES.classic;
    const up = clamp(k / 0.45, 0, 1), down = easeOutBack(clamp((k - 0.15) / 0.45, 0, 1)), tie = easeOutBack(clamp((k - 0.5) / 0.5, 0, 1));
    const top = G.lipY - (G.lipY - (G.backY + h * 0.12)) * up;
    paintCloth(ctx, G.lipX, top, G.lipW, G.lipY + G.lipH - top, c, skin, w * 0.085);
    const lh = h * 0.2, ly = G.backY - h * 0.03 - (1 - down) * h * 0.3;
    if (k > 0.15) {
      roundRectPath(ctx, x - w * 0.035, ly, w * 1.07, lh, w * 0.07);
      ctx.fillStyle = vGrad(ctx, ly, ly + lh, F.top, F.mid, F.low);
      ctx.fill();
      ctx.lineWidth = Math.max(1.4, w * 0.018);
      ctx.strokeStyle = F.edge;
      ctx.stroke();
    }
    if (tie <= 0) return;
    const cx = x + w / 2, by = ly + lh * 0.55, rb = w * 0.13, dk = shade(c.dark, -0.12);
    ctx.fillStyle = c.light;
    ctx.strokeStyle = dk;
    ctx.lineWidth = Math.max(1.3, w * 0.016);
    ctx.beginPath(); ctx.rect(cx - rb / 2, ly, rb, (G.lipY + G.lipH - ly) * clamp(tie, 0, 1)); ctx.fill(); ctx.stroke();
    ctx.save();
    ctx.translate(cx, by);
    ctx.scale(tie, tie);
    for (const d of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.bezierCurveTo(d * w * 0.09, -w * 0.19, d * w * 0.32, -w * 0.17, d * w * 0.27, 0);
      ctx.bezierCurveTo(d * w * 0.29, w * 0.13, d * w * 0.09, w * 0.1, 0, 0);
      ctx.fillStyle = c.light; ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(d * w * 0.05, -w * 0.01); ctx.quadraticCurveTo(d * w * 0.13, -w * 0.06, d * w * 0.19, -w * 0.05); ctx.stroke();
    }
    drawEllipse(ctx, 0, 0, w * 0.055, w * 0.06);
    ctx.fillStyle = c.fill; ctx.fill(); ctx.stroke();
    ctx.restore();
  }

  const COIL_TURNS = 5;

  function hexToRgb(hex) {
    const h = hex.replace('#', '');
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
  }
  // amt > 0 mixes toward white, amt < 0 toward black
  function shade(hex, amt) {
    const [r, g, b] = hexToRgb(hex);
    const t = amt < 0 ? 0 : 255;
    const k = Math.abs(amt);
    const f = (v) => Math.round(v + (t - v) * k);
    return 'rgb(' + f(r) + ',' + f(g) + ',' + f(b) + ')';
  }
  function easeOutBack(t) {
    const c1 = 1.70158, c3 = c1 + 1;
    return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
  }

  function clamp(v, a, b) {
    return v < a ? a : v > b ? b : v;
  }

  function roundRectPath(ctx, x, y, w, h, r) {
    const rad = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad);
    ctx.closePath();
  }

  // ---------------------------------------------------------------------------
  // Path helpers: a "path" is a dense polyline with cumulative arc length, so a
  // rope can slide along it (snake-style) by sampling any [s0, s1] window.
  // ---------------------------------------------------------------------------

  // Build a path from raw points; right-angle corners get rounded with radius r.
  function buildPath(raw, cornerR) {
    const pts = [];
    const push = (x, y) => {
      const last = pts[pts.length - 1];
      if (last && Math.abs(last.x - x) < 1e-6 && Math.abs(last.y - y) < 1e-6) return;
      pts.push({ x, y });
    };
    for (let i = 0; i < raw.length; i++) {
      const p = raw[i];
      if (i === 0 || i === raw.length - 1 || !cornerR) {
        push(p.x, p.y);
        continue;
      }
      const a = raw[i - 1];
      const b = raw[i + 1];
      let ix = p.x - a.x, iy = p.y - a.y;
      let ox = b.x - p.x, oy = b.y - p.y;
      const il = Math.hypot(ix, iy), ol = Math.hypot(ox, oy);
      if (il < 1e-6 || ol < 1e-6) { push(p.x, p.y); continue; }
      ix /= il; iy /= il; ox /= ol; oy /= ol;
      const cross = ix * oy - iy * ox;
      if (Math.abs(cross) < 1e-3) { push(p.x, p.y); continue; }
      const r = Math.min(cornerR, il * 0.5, ol * 0.5);
      const sx = p.x - ix * r, sy = p.y - iy * r;
      const ex = p.x + ox * r, ey = p.y + oy * r;
      const N = 8;
      for (let k = 0; k <= N; k++) {
        const t = k / N;
        const u = 1 - t;
        push(u * u * sx + 2 * u * t * p.x + t * t * ex, u * u * sy + 2 * u * t * p.y + t * t * ey);
      }
    }
    const cum = [0];
    for (let i = 1; i < pts.length; i++) {
      cum.push(cum[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
    }
    return { pts, cum, len: cum[cum.length - 1] || 0 };
  }

  function appendCubic(raw, p0, p1, p2, p3, n) {
    for (let k = 1; k <= n; k++) {
      const t = k / n;
      const u = 1 - t;
      raw.push({
        x: u * u * u * p0.x + 3 * u * u * t * p1.x + 3 * u * t * t * p2.x + t * t * t * p3.x,
        y: u * u * u * p0.y + 3 * u * u * t * p1.y + 3 * u * t * t * p2.y + t * t * t * p3.y
      });
    }
  }

  function segIndex(path, s) {
    const cum = path.cum;
    let lo = 0, hi = cum.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (cum[mid] <= s) lo = mid; else hi = mid;
    }
    return lo;
  }

  // Point + unit tangent at arc length s (extrapolates linearly past both ends)
  function pointAt(path, s) {
    const pts = path.pts;
    if (pts.length === 1) return { x: pts[0].x, y: pts[0].y, tx: 1, ty: 0 };
    const i = clamp(segIndex(path, s), 0, pts.length - 2);
    const a = pts[i], b = pts[i + 1];
    const segLen = path.cum[i + 1] - path.cum[i] || 1;
    const t = (s - path.cum[i]) / segLen;
    const tx = (b.x - a.x) / segLen, ty = (b.y - a.y) / segLen;
    return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, tx, ty };
  }

  function traceSub(ctx, path, s0, s1, ox, oy) {
    ox = ox || 0; oy = oy || 0;
    const p0 = pointAt(path, s0);
    ctx.beginPath();
    ctx.moveTo(p0.x + ox, p0.y + oy);
    const i0 = segIndex(path, s0) + 1;
    for (let i = i0; i < path.pts.length && path.cum[i] < s1; i++) {
      ctx.lineTo(path.pts[i].x + ox, path.pts[i].y + oy);
    }
    const p1 = pointAt(path, s1);
    ctx.lineTo(p1.x + ox, p1.y + oy);
  }

  // ---------------------------------------------------------------------------
  // Rope drawing
  // ---------------------------------------------------------------------------

  // Draws the rope occupying arc range [s0, s1] of path. `matStart` is the arc
  // length of the rope's tail in material space, so the twist stripes travel
  // with the rope instead of sliding along it.
  function drawRope(ctx, path, s0, s1, opts) {
    const c = opts.color;
    const w = opts.width;
    const hw = w / 2;
    if (s1 - s0 < 0.5) return;

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Soft drop shadow
    if (opts.shadow !== false) {
      traceSub(ctx, path, s0, s1, 0, w * 0.28);
      ctx.strokeStyle = 'rgba(25, 45, 80, 0.20)';
      ctx.lineWidth = w;
      ctx.stroke();
    }

    if (opts.glow) {
      ctx.shadowColor = opts.glow;
      ctx.shadowBlur = opts.glowBlur || 14;
    }

    // Outline
    traceSub(ctx, path, s0, s1);
    ctx.strokeStyle = c.dark;
    ctx.lineWidth = w;
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.shadowColor = 'transparent';

    // Body
    if (c.rainbow) {
      // rainbow thread: colored bands fixed in rope material space, so they travel with it
      const band = Math.max(4, w * 0.5);
      const m0 = opts.matStart || 0;
      ctx.lineWidth = w * 0.76;
      ctx.lineCap = 'butt';
      let k = Math.floor((s0 - m0) / band);
      for (let a = s0; a < s1; ) {
        const b = Math.min(s1, m0 + (k + 1) * band);
        traceSub(ctx, path, a, Math.min(s1, b + 0.6));
        ctx.strokeStyle = c.stripes[((k % 6) + 6) % 6];
        ctx.stroke();
        a = b;
        k++;
      }
      ctx.lineCap = 'round';
    } else {
      traceSub(ctx, path, s0, s1);
      ctx.strokeStyle = c.fill;
      ctx.lineWidth = w * 0.76;
      ctx.stroke();
    }

    // Surface pattern (thread skin), fixed in rope material space so it travels with the rope
    const mat = opts.matStart || 0;
    const skin = opts.skin || currentSkin;
    ctx.lineCap = 'round';
    const along = (spacing, offset, fn) => {
      let first = s0 + ((spacing - ((s0 - mat - (offset || 0)) % spacing)) % spacing);
      for (let s = first; s <= s1; s += spacing) {
        const p = pointAt(path, s);
        fn(p, -p.ty, p.tx, s);
      }
    };
    if (skin === 'silk') {
      // satin: smooth body with a long glossy highlight and a soft lower shade
      traceSub(ctx, path, s0, s1, -hw * 0.05, -hw * 0.28);
      ctx.strokeStyle = c.light; ctx.globalAlpha = 0.85; ctx.lineWidth = Math.max(1.4, w * 0.16); ctx.stroke();
      traceSub(ctx, path, s0, s1, 0, hw * 0.3);
      ctx.strokeStyle = c.dark; ctx.globalAlpha = 0.3; ctx.lineWidth = Math.max(1.2, w * 0.14); ctx.stroke();
      ctx.globalAlpha = 1;
    } else if (skin === 'golden') {
      // Golden Thread (No Ads purchase): gold wire wound round the rope + a warm gold sheen; rope color stays
      ctx.beginPath();
      along(Math.max(5, w * 0.7), 0, (p, nx, ny) => {
        const a = hw * 0.72, b = hw * 0.42;
        ctx.moveTo(p.x + nx * a - p.tx * b, p.y + ny * a - p.ty * b);
        ctx.lineTo(p.x - nx * a + p.tx * b, p.y - ny * a + p.ty * b);
      });
      ctx.strokeStyle = '#8A5A00'; ctx.globalAlpha = 0.55; ctx.lineWidth = Math.max(2, w * 0.2); ctx.stroke();
      ctx.strokeStyle = '#FFD54A'; ctx.globalAlpha = 1; ctx.lineWidth = Math.max(1.3, w * 0.12); ctx.stroke();
      traceSub(ctx, path, s0, s1, 0, -hw * 0.34);
      ctx.strokeStyle = '#FFF3B0'; ctx.globalAlpha = 0.55; ctx.lineWidth = Math.max(1, w * 0.09); ctx.stroke();
      ctx.globalAlpha = 1;
    } else if (skin === 'pearl') {
      // Pearl Thread (Starter Pack): a string of small pearls down the middle of the rope
      along(Math.max(6, w * 0.85), 0, (p) => {
        const r = Math.max(1.4, hw * 0.34);
        ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
        ctx.fillStyle = '#FFF8F0'; ctx.globalAlpha = 0.95; ctx.fill();
        ctx.lineWidth = Math.max(0.8, w * 0.05); ctx.strokeStyle = c.dark; ctx.globalAlpha = 0.45; ctx.stroke();
        ctx.beginPath(); ctx.arc(p.x - r * 0.35, p.y - r * 0.35, r * 0.35, 0, Math.PI * 2);
        ctx.fillStyle = '#FFFFFF'; ctx.globalAlpha = 1; ctx.fill();
      });
      ctx.globalAlpha = 1;
    } else if (skin === 'candy') {
      // candy cane: bold white diagonal bands
      ctx.beginPath();
      along(Math.max(6, w * 0.9), 0, (p, nx, ny) => {
        const a = hw * 0.62, b = hw * 0.5;
        ctx.moveTo(p.x + nx * a - p.tx * b, p.y + ny * a - p.ty * b);
        ctx.lineTo(p.x - nx * a + p.tx * b, p.y - ny * a + p.ty * b);
      });
      ctx.strokeStyle = '#FFFFFF'; ctx.globalAlpha = 0.85; ctx.lineWidth = Math.max(2, w * 0.24); ctx.stroke();
      ctx.globalAlpha = 1;
    } else if (skin === 'wool') {
      // chunky knit: little "v" stitches down the middle and fuzzy fibres on the edges
      ctx.beginPath();
      along(Math.max(5, w * 0.55), 0, (p, nx, ny) => {
        const a = hw * 0.42, b = hw * 0.28;
        ctx.moveTo(p.x + nx * a - p.tx * b, p.y + ny * a - p.ty * b);
        ctx.lineTo(p.x + p.tx * b * 0.4, p.y + p.ty * b * 0.4);
        ctx.lineTo(p.x - nx * a - p.tx * b, p.y - ny * a - p.ty * b);
      });
      ctx.strokeStyle = c.dark; ctx.globalAlpha = 0.45; ctx.lineWidth = Math.max(1.2, w * 0.12); ctx.stroke();
      ctx.beginPath();
      along(Math.max(3, w * 0.32), 0, (p, nx, ny, sv) => {
        const side = Math.floor(sv / Math.max(3, w * 0.32)) % 2 ? 1 : -1;
        const r = hw * 0.95;
        ctx.moveTo(p.x + nx * r * side, p.y + ny * r * side);
        ctx.lineTo(p.x + nx * (r + hw * 0.22) * side + p.tx * hw * 0.1, p.y + ny * (r + hw * 0.22) * side + p.ty * hw * 0.1);
      });
      ctx.strokeStyle = c.light; ctx.globalAlpha = 0.7; ctx.lineWidth = Math.max(1, w * 0.08); ctx.stroke();
      ctx.globalAlpha = 1;
    } else {
      // classic twisted strands: slanted grooves + highlights (glitter adds twinkling sparkles)
      const spacing = Math.max(4, w * 0.62);
      ctx.beginPath();
      along(spacing, 0, (p, nx, ny) => {
        const a = hw * 0.66, b = hw * 0.48;
        ctx.moveTo(p.x + nx * a - p.tx * b, p.y + ny * a - p.ty * b);
        ctx.lineTo(p.x - nx * a + p.tx * b, p.y - ny * a + p.ty * b);
      });
      ctx.strokeStyle = c.dark;
      ctx.globalAlpha = 0.5;
      ctx.lineWidth = Math.max(1.2, w * 0.13);
      ctx.stroke();
      ctx.beginPath();
      along(spacing, spacing * 0.5, (p, nx, ny) => {
        const a = hw * 0.45, b = hw * 0.3;
        ctx.moveTo(p.x + nx * a - p.tx * b, p.y + ny * a - p.ty * b);
        ctx.lineTo(p.x - nx * a * 0.2 + p.tx * b * 0.2, p.y - ny * a * 0.2 + p.ty * b * 0.2);
      });
      ctx.strokeStyle = c.light;
      ctx.globalAlpha = 0.75;
      ctx.lineWidth = Math.max(1, w * 0.12);
      ctx.stroke();
      ctx.globalAlpha = 1;
      if (skin === 'glitter') {
        const now = performance.now();
        along(Math.max(5, w * 0.7), w * 0.2, (p, nx, ny, sv) => {
          const ph = Math.sin(now * 0.006 + sv * 0.7);
          if (ph < 0.2) return;
          const off = Math.sin(sv * 1.7) * hw * 0.45;
          const x = p.x + nx * off, y = p.y + ny * off, r = hw * 0.28 * ph;
          ctx.fillStyle = '#FFFFFF';
          ctx.beginPath();
          ctx.moveTo(x, y - r); ctx.lineTo(x + r * 0.3, y - r * 0.3); ctx.lineTo(x + r, y); ctx.lineTo(x + r * 0.3, y + r * 0.3);
          ctx.lineTo(x, y + r); ctx.lineTo(x - r * 0.3, y + r * 0.3); ctx.lineTo(x - r, y); ctx.lineTo(x - r * 0.3, y - r * 0.3);
          ctx.closePath(); ctx.fill();
        });
      }
    }

    // Tail: little knotted rope end
    if (opts.tail) {
      const t = pointAt(path, s0);
      ctx.beginPath();
      ctx.arc(t.x, t.y, hw * 1.08, 0, Math.PI * 2);
      ctx.fillStyle = c.dark;
      ctx.fill();
      ctx.beginPath();
      ctx.arc(t.x, t.y, hw * 0.74, 0, Math.PI * 2);
      ctx.fillStyle = c.fill;
      ctx.fill();
      ctx.beginPath();
      ctx.arc(t.x - hw * 0.22, t.y - hw * 0.24, hw * 0.28, 0, Math.PI * 2);
      ctx.fillStyle = c.light;
      ctx.fill();
    }

    // Head: chunky rounded arrow tip
    if (opts.head) {
      const h = pointAt(path, s1);
      const ang = Math.atan2(h.ty, h.tx);
      const len = w * 1.25;
      const half = w * 0.98;
      ctx.save();
      ctx.translate(h.x, h.y);
      ctx.rotate(ang);
      const tip = () => {
        ctx.beginPath();
        ctx.moveTo(len, 0);
        ctx.lineTo(-w * 0.2, -half);
        ctx.quadraticCurveTo(-w * 0.42, 0, -w * 0.2, half);
        ctx.closePath();
      };
      ctx.lineJoin = 'round';
      tip();
      ctx.fillStyle = c.fill;
      ctx.fill();
      ctx.lineWidth = Math.max(2, w * 0.18);
      ctx.strokeStyle = c.dark;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(len * 0.55, -half * 0.12);
      ctx.lineTo(0, -half * 0.62);
      ctx.strokeStyle = c.light;
      ctx.globalAlpha = 0.8;
      ctx.lineWidth = Math.max(1.2, w * 0.14);
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore();
  }

  // ---------------------------------------------------------------------------
  // Spool (pin) drawing. (x, yBase) is the center of the bottom flange.
  // wind: 0..1 how much rope is coiled on it.
  // ---------------------------------------------------------------------------
  function spoolGeom(x, yBase, sw) {
    const sh = sw * 1.3;
    return {
      x,
      yBase,
      sw,
      sh,
      flangeRx: sw * 0.5,
      flangeRy: sw * 0.17,
      flangeT: sw * 0.1,
      coreW: sw * 0.62,
      topY: yBase - sh,
      coilBottom: yBase - sw * 0.1,
      coilTop: yBase - sh + sw * 0.1
    };
  }

  // Where an incoming rope meets the coil (front of the current coil layer)
  function spoolEntry(g, wind) {
    const turnH = (g.coilBottom - g.coilTop) / COIL_TURNS;
    const k = clamp(Math.floor(wind * COIL_TURNS), 0, COIL_TURNS - 1);
    return { x: g.x + g.coreW * 0.42, y: g.coilBottom - turnH * (k + 0.5) };
  }

  function drawEllipse(ctx, x, y, rx, ry) {
    ctx.beginPath();
    ctx.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), 0, 0, Math.PI * 2);
  }

  function drawFlange(ctx, x, y, rx, ry, t, pal) {
    pal = pal || WOOD;
    drawEllipse(ctx, x, y + t, rx, ry);
    ctx.fillStyle = pal.deep;
    ctx.fill();
    ctx.fillStyle = pal.dark;
    ctx.fillRect(x - rx, y, rx * 2, t);
    drawEllipse(ctx, x, y + t, rx, ry);
    ctx.fillStyle = pal.dark;
    ctx.fill();
    drawEllipse(ctx, x, y, rx, ry);
    const grad = ctx.createLinearGradient(x - rx, y, x + rx, y);
    grad.addColorStop(0, pal.mid);
    grad.addColorStop(0.45, pal.light);
    grad.addColorStop(1, pal.mid);
    ctx.fillStyle = grad;
    ctx.fill();
  }

  // Rope coil wound between coilBottom and coilTop, `coilW` wide
  function drawCoil(ctx, g, colorId, wind, spin, coilW) {
    const base = global.ArrowColors.get(colorId);
    let c = base;
    const x = g.x;
    const turns = wind * COIL_TURNS;
    const turnH = (g.coilBottom - g.coilTop) / COIL_TURNS;
    for (let k = 0; k < Math.ceil(turns); k++) {
      const part = clamp(turns - k, 0, 1);
      if (base.rainbow) {
        const sc = base.stripes[k % 6];
        c = { fill: sc, light: '#FFFFFF', dark: base.dark };
      }
      const cy = g.coilBottom - turnH * (k + 0.5);
      const wPart = coilW * part;
      const left = x - coilW / 2;
      roundRectPath(ctx, left, cy - turnH * 0.56, wPart, turnH * 1.12, turnH * 0.56);
      const bg = ctx.createLinearGradient(0, cy - turnH / 2, 0, cy + turnH / 2);
      bg.addColorStop(0, c.light);
      bg.addColorStop(0.45, c.fill);
      bg.addColorStop(1, c.dark);
      ctx.fillStyle = bg;
      ctx.fill();
      ctx.lineWidth = Math.max(0.8, turnH * 0.12);
      ctx.strokeStyle = c.dark;
      ctx.stroke();
      ctx.save();
      roundRectPath(ctx, left, cy - turnH * 0.56, wPart, turnH * 1.12, turnH * 0.56);
      ctx.clip();
      ctx.beginPath();
      const step = turnH * 0.95;
      const off = (((spin || 0) * 40 + k * step * 0.5) % step + step) % step;
      for (let sx = left - step + off; sx < left + wPart + step; sx += step) {
        ctx.moveTo(sx, cy + turnH * 0.6);
        ctx.lineTo(sx + turnH * 0.7, cy - turnH * 0.6);
      }
      ctx.strokeStyle = c.dark;
      ctx.globalAlpha = 0.45;
      ctx.lineWidth = Math.max(0.8, turnH * 0.16);
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.restore();
    }
  }

  // Empty holder spool: bare wood, with a pale outline of the missing thread in the holder's color
  function paintSpoolBase(ctx, g, c) {
    const x = g.x, cw = g.coreW * 0.6, bw = g.flangeRx * 1.62;
    drawFlange(ctx, x, g.yBase, g.flangeRx, g.flangeRy, g.flangeT, WOOD);
    const t = g.coilTop + g.sw * 0.04, bh = g.coilBottom - t;
    roundRectPath(ctx, x - bw / 2, t, bw, bh, g.sw * 0.16);
    ctx.fillStyle = c.light;
    ctx.globalAlpha = 0.34;
    ctx.fill();
    ctx.globalAlpha = 1;
    const cg = ctx.createLinearGradient(x - cw / 2, 0, x + cw / 2, 0);
    cg.addColorStop(0, WOOD.dark);
    cg.addColorStop(0.4, WOOD.light);
    cg.addColorStop(1, WOOD.dark);
    ctx.fillStyle = cg;
    ctx.fillRect(x - cw / 2, g.topY, cw, g.yBase - g.topY);
    roundRectPath(ctx, x - bw / 2, t, bw, bh, g.sw * 0.16);
    ctx.setLineDash([g.sw * 0.12, g.sw * 0.09]);
    ctx.lineWidth = Math.max(1.1, g.sw * 0.045);
    ctx.strokeStyle = c.light;
    ctx.stroke();
    ctx.setLineDash([]);
  }
  function paintSpoolTop(ctx, g) {
    const rx = g.flangeRx * 0.92, ry = g.flangeRy * 0.92;
    drawFlange(ctx, g.x, g.topY, rx, ry, g.flangeT * 0.9, WOOD);
    drawEllipse(ctx, g.x, g.topY, rx * 0.34, ry * 0.38);
    ctx.fillStyle = WOOD.hole;
    ctx.fill();
  }

  // Pin stuck in the cushion: steel needle, round head (cream = free, the thread's color = in use)
  function paintPinNeedle(ctx, g) {
    const x = g.x, pw = Math.max(2.6, g.sw * 0.11);
    drawEllipse(ctx, x, g.yBase + 1, g.flangeRx * 0.62, g.flangeRy * 0.62);
    ctx.fillStyle = 'rgba(70, 5, 15, 0.42)';
    ctx.fill();
    const pg = ctx.createLinearGradient(x - pw / 2, 0, x + pw / 2, 0);
    pg.addColorStop(0, '#76849A');
    pg.addColorStop(0.45, '#FFFFFF');
    pg.addColorStop(1, '#6A778C');
    ctx.fillStyle = pg;
    ctx.fillRect(x - pw / 2, g.topY, pw, g.yBase - g.topY);
  }
  function paintPinHead(ctx, g, c) {
    const x = g.x, r = g.sw * 0.215, y = g.topY + r * 0.45;
    const base = c && !c.rainbow ? c : null;
    drawEllipse(ctx, x, y, r, r);
    const kg = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.08, x, y, r);
    kg.addColorStop(0, '#FFFFFF');
    kg.addColorStop(0.4, base ? base.light : '#FFF0CF');
    kg.addColorStop(1, base ? base.fill : '#E8B45F');
    ctx.fillStyle = kg;
    ctx.fill();
    ctx.lineWidth = Math.max(1.1, g.sw * 0.04);
    ctx.strokeStyle = base ? shade(base.dark, -0.1) : '#9A5E28';
    ctx.stroke();
  }

  // small holder for the NEXT strip and the "NEW!" popups: wooden box, front in its color, n spools
  function drawMiniHolder(ctx, x, y, w, h, c, n, filled) {
    const lw = Math.max(1.2, h * 0.09);
    roundRectPath(ctx, x, y, w, h, h * 0.24);
    ctx.fillStyle = WOOD.light;
    ctx.fill();
    ctx.lineWidth = lw;
    ctx.strokeStyle = EDGE;
    ctx.stroke();
    const f = lw * 1.25;
    roundRectPath(ctx, x + f, y + f, w - f * 2, h - f * 2, h * 0.13);
    ctx.fillStyle = c.fill;
    ctx.fill();
    for (let k = 0; k < n; k++) {
      const sw = Math.min(h * 0.26, (w / n) * 0.52), sx = x + f + ((w - f * 2) / n) * (k + 0.5) - sw / 2;
      roundRectPath(ctx, sx, y + f + h * 0.12, sw, h * 0.5, sw * 0.3);
      ctx.fillStyle = filled == null ? 'rgba(255,255,255,0.72)' : k < filled ? c.dark : '#FBE3BC';
      ctx.fill();
    }
  }

  class ArrowRenderer {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.width = 390;
      this.height = 700;
      this.layout = null;
      this.pathCache = new Map();
      this.sprites = new Map();
    }

    // Fixed art as an image: painted once at exact device pixels for this place, then copied. (x, y, w, h) =
    // the area it needs. Under a pop / fade transform the same image is reused.
    sprite(ctx, key, x, y, w, h, paint) {
      const dpr = this.dpr, ox = this.ox || 0;
      const id = key + '|' + x.toFixed(2) + ',' + y.toFixed(2) + ',' + w.toFixed(2) + '|' + dpr + '|' + ox;
      let e = this.sprites.get(id);
      if (!e) {
        if (this.sprites.size > 220) this.sprites.clear();
        const px = Math.floor((x + ox) * dpr), py = Math.floor(y * dpr);
        const c = document.createElement('canvas');
        c.width = Math.ceil(w * dpr) + 2;
        c.height = Math.ceil(h * dpr) + 2;
        const g = c.getContext('2d');
        g.setTransform(dpr, 0, 0, dpr, ox * dpr - px, -py);
        paint(g);
        e = { c, x: px / dpr - ox, y: py / dpr, w: c.width / dpr, h: c.height / dpr };
        this.sprites.set(id, e);
      }
      ctx.drawImage(e.c, e.x, e.y, e.w, e.h);
    }

    // holder spool with `wind` (0..1) of thread on it
    spool(ctx, g, colorId, wind, scale) {
      const c = global.ArrowColors.get(colorId);
      const ax = g.x - g.sw * 0.6, ay = g.topY - g.sw * 0.3, aw = g.sw * 1.2, ah = g.sh + g.sw * 0.7;
      const coilW = g.flangeRx * 1.78;
      ctx.save();
      if (scale !== 1) { ctx.translate(g.x, g.yBase); ctx.scale(scale, scale); ctx.translate(-g.x, -g.yBase); }
      if (wind >= 1) {
        this.sprite(ctx, 'sf' + colorId, ax, ay, aw, ah, (q) => { paintSpoolBase(q, g, c); drawCoil(q, g, colorId, 1, 1, coilW); paintSpoolTop(q, g); });
      } else {
        this.sprite(ctx, 'sb' + colorId, ax, ay, aw, ah, (q) => paintSpoolBase(q, g, c));
        if (wind > 0.001) drawCoil(ctx, g, colorId, wind, wind, coilW);
        this.sprite(ctx, 'st', ax, ay, aw, ah, (q) => paintSpoolTop(q, g));
      }
      ctx.restore();
    }

    // cushion pin with `wind` (0..1) of thread on it
    pin(ctx, g, colorId, wind, scale) {
      const ax = g.x - g.sw * 0.6, ay = g.topY - g.sw * 0.3, aw = g.sw * 1.2, ah = g.sh + g.sw * 0.7;
      const coilW = g.flangeRx * 1.45, on = !!colorId && wind > 0.001;
      const c = on ? global.ArrowColors.get(colorId) : null;
      ctx.save();
      if (scale !== 1) { ctx.translate(g.x, g.yBase); ctx.scale(scale, scale); ctx.translate(-g.x, -g.yBase); }
      if (!on || wind >= 1) {
        this.sprite(ctx, on ? 'pf' + colorId : 'pe', ax, ay, aw, ah, (q) => { paintPinNeedle(q, g); if (on) drawCoil(q, g, colorId, 1, 1, coilW); paintPinHead(q, g, c); });
      } else {
        this.sprite(ctx, 'pn', ax, ay, aw, ah, (q) => paintPinNeedle(q, g));
        drawCoil(ctx, g, colorId, wind, wind, coilW);
        this.sprite(ctx, 'ph' + colorId, ax, ay, aw, ah, (q) => paintPinHead(q, g, c));
      }
      ctx.restore();
    }

    resize() {
      const wrap = this.canvas.parentElement;
      const rect = wrap.getBoundingClientRect();
      this.width = Math.max(200, Math.floor(rect.width));
      this.height = Math.max(200, Math.floor(rect.height));
      // The game lives in a centred column (max 640px). Let the canvas reach into the empty side
      // margins of the window so ropes flying off the board's left/right edge aren't clipped at
      // the column edge. Layout stays column-sized; drawing is shifted by `ox`.
      const screen = wrap.closest('.screen');
      const sr = screen ? screen.getBoundingClientRect() : rect;
      const vw = document.documentElement.clientWidth || window.innerWidth;
      const padL = Math.abs(rect.left - sr.left) < 2 ? Math.max(0, Math.floor(sr.left)) : 0;
      const padR = Math.abs(rect.right - sr.right) < 2 ? Math.max(0, Math.floor(vw - sr.right)) : 0;
      this.ox = padL;
      this.fullWidth = this.width + padL + padR;
      // keep the backing store under ~4.5 MP so big desktop screens stay fast
      const budget = Math.sqrt(4.5e6 / (this.fullWidth * this.height));
      // low quality tier (weak phones in the store app only, see quality.js): pixel density 1.5
      const cap = window.Quality && window.Quality.low ? 1.5 : 2;
      this.dpr = Math.max(1, Math.min(window.devicePixelRatio || 1, cap, budget));
      this.canvas.width = Math.floor(this.fullWidth * this.dpr);
      this.canvas.height = Math.floor(this.height * this.dpr);
      this.canvas.style.width = this.fullWidth + 'px';
      this.canvas.style.height = this.height + 'px';
      this.canvas.style.left = -padL + 'px';
      this.pathCache.clear();
      this.layout = null;
    }

    // Two layouts: portrait (holders, dock, board stacked) and landscape (holders + dock in a
    // left column, board on the right). Sizes scale up on large screens via `k`.
    computeLayout(state) {
      const W = this.width;
      const H = this.height;
      const key = W + 'x' + H + ':' + state.activeBoxes.length + ':' + state.dock.length + ':' + state.rows + 'x' + state.cols;
      if (this.layout && this.layoutKey === key) return this.layout;
      this.layoutKey = key;
      this.pathCache.clear();

      const landscape = W > H * 1.05;
      const desk = landscape && document.body.classList.contains('desk'); // computer browser (viewport.js)
      // portrait: phones ~1, tablets up to 1.7; landscape: portal iframes ~1, big desktops up to 1.7
      const k = landscape ? clamp(Math.min(W, H) / 560, 1, desk ? 2.2 : 1.7) : clamp(Math.min(W, H * 0.62) / 390, 1, 1.7);
      const side = landscape ? 1.3 : 1; // holders/dock get extra room in the side column
      const boxCount = state.activeBoxes.length || 3;
      const dockCount = state.dock.length || 5;
      const boardPad = Math.round(22 * Math.min(k, 1.3));

      const makeBoxes = (cx, y, areaW) => {
        const gap = Math.max(8, areaW * 0.025);
        const boxW = Math.min((desk ? 132 : 104) * k * side, (areaW - gap * (boxCount - 1)) / boxCount);
        const boxH = boxW * 0.86;
        const total = boxW * boxCount + gap * (boxCount - 1);
        const rects = [];
        for (let i = 0; i < boxCount; i++) {
          const bx = cx - total / 2 + i * (boxW + gap);
          const sw = boxW * 0.29;
          const slots = [0.2, 0.5, 0.8].map((f) => spoolGeom(bx + boxW * f, y + boxH * 0.8, sw));
          // holder sizes (World 9+): spool positions for 2 / 3 / 4 spools in the same box
          const slotsBy = {
            2: [0.3, 0.7].map((f) => spoolGeom(bx + boxW * f, y + boxH * 0.8, sw)),
            3: slots,
            4: [0.14, 0.38, 0.62, 0.86].map((f) => spoolGeom(bx + boxW * f, y + boxH * 0.8, sw * 0.8))
          };
          rects.push({ x: bx, y, w: boxW, h: boxH, slots, slotsBy });
        }
        return { rects, boxW, boxH };
      };
      const makeDock = (cx, top, areaW, boxW) => {
        const sw = Math.min(40 * k * side, boxW * 0.42, areaW / (dockCount * 1.75));
        const gap = sw * 0.62;
        const total = dockCount * sw + (dockCount - 1) * gap;
        const baseY = top + sw * 1.38 + 6;
        const slots = [];
        for (let i = 0; i < dockCount; i++) slots.push(spoolGeom(cx - total / 2 + sw / 2 + i * (sw + gap), baseY, sw));
        const shelf = { x: cx - total / 2 - sw * 0.45, y: baseY - sw * 0.12, w: total + sw * 0.9, h: sw * 0.34 };
        return { slots, shelf, bottom: baseY + sw * 0.42 + 10 };
      };
      const fitBoard = (availW, availH) => {
        const cellSize = Math.max(12, Math.floor(Math.min((availW - boardPad * 2) / state.cols, (availH - boardPad * 2) / state.rows, (desk ? 84 : 58) * k))); // desk: small boards fill the screen too
        return { cellSize, w: cellSize * state.cols + boardPad * 2, h: cellSize * state.rows + boardPad * 2 };
      };

      let boxes, dock, bx, by, fit;
      if (!landscape) {
        const padX = Math.max(12, W * 0.035);
        const areaW = Math.min(W - padX * 2, 440 * k);
        // room above the holders for the NEXT tag (centre 17k above them, 25k tall) + a clear gap below the HUD card
        const boxY = Math.max(44 * k, H * 0.04);
        boxes = makeBoxes(W / 2, boxY, areaW);
        dock = makeDock(W / 2, boxY + boxes.boxH + 16, W - padX * 2, boxes.boxW);
        const boardTop = dock.shelf.y + dock.shelf.h + 34;
        const availH = Math.max(120, H - 14 - boardTop);
        fit = fitBoard(Math.min(W - padX * 2, 460 * k), availH);
        bx = (W - fit.w) / 2;
        by = boardTop + (availH - fit.h) / 2;
      } else {
        const pad = Math.max(10, H * 0.03);
        const gap = Math.max(16, W * 0.03);
        const leftW = clamp(W * 0.38, 240, 520 * k);
        fit = fitBoard(W - pad * 2 - leftW - gap, H - pad * 2);
        const total = leftW + gap + fit.w;
        const ox = Math.max(pad, (W - total) / 2);
        // left column, vertically centered
        const probe = makeBoxes(0, 0, leftW);
        const dockProbe = makeDock(0, 0, leftW, probe.boxW);
        const colH = 22 + probe.boxH + 16 + dockProbe.bottom;
        const top = Math.max(pad + 20, (H - colH) / 2 + 22);
        boxes = makeBoxes(ox + leftW / 2, top, leftW);
        dock = makeDock(ox + leftW / 2, top + boxes.boxH + 16, leftW, boxes.boxW);
        bx = ox + leftW + gap;
        by = (H - fit.h) / 2;
      }

      this.layout = {
        landscape,
        scale: k,
        boxRects: boxes.rects,
        dockSlots: dock.slots,
        shelf: dock.shelf,
        board: { x: bx, y: by, w: fit.w, h: fit.h },
        grid: { x: bx + boardPad, y: by + boardPad, w: fit.cellSize * state.cols, h: fit.cellSize * state.rows, cellSize: fit.cellSize },
        ropeWidth: Math.max(6, fit.cellSize * 0.3)
      };
      return this.layout;
    }

    cellCenter(r, c) {
      const g = this.layout.grid;
      return { x: g.x + (c + 0.5) * g.cellSize, y: g.y + (r + 0.5) * g.cellSize };
    }

    // Path through the arrow's own cells, then straight out past the board edge.
    // Arc length `ropeLen` = position of the head cell on this path.
    boardTrack(arrow, state) {
      const cached = this.pathCache.get(arrow.id);
      if (cached) return cached;
      const g = this.layout.grid;
      const raw = arrow.cells.map(([r, c]) => this.cellCenter(r, c));
      const head = arrow.cells[arrow.cells.length - 1];
      // follow the line of fire through any pulleys; only the turning points matter for the path
      const ray = global.ArrowSolver.trace(state.rows, state.cols, head, arrow.dir, state.pulleyMap);
      const d = DIRS[ray.exitDir];
      for (const [pr, pc] of ray.cells) if (state.pulleyMap && state.pulleyMap.has(pr + ',' + pc)) raw.push(this.cellCenter(pr, pc));
      const last = ray.cells.length ? ray.cells[ray.cells.length - 1] : head;
      const edge = this.cellCenter(last[0], last[1]);
      const exit = { x: edge.x + d.dc * g.cellSize * 1.1, y: edge.y + d.dr * g.cellSize * 1.1 };
      raw.push(exit);
      const path = buildPath(raw, g.cellSize * 0.42);
      const headPt = raw[arrow.cells.length - 1];
      // find arc length of head cell
      let ropeLen = 0;
      for (let i = 0; i < path.pts.length; i++) {
        if (Math.abs(path.pts[i].x - headPt.x) < 0.01 && Math.abs(path.pts[i].y - headPt.y) < 0.01) {
          ropeLen = path.cum[i];
          break;
        }
      }
      const out = { path, ropeLen, raw, exit, dir: d };
      this.pathCache.set(arrow.id, out);
      return out;
    }

    // Full flight path: board cells -> out of the board -> arc up to a spool
    flightTrack(arrow, state, target) {
      const bt = this.boardTrack(arrow, state);
      const raw = bt.raw.slice();
      const d = bt.dir;
      const p0 = bt.exit;
      const reach = 70 + Math.abs(p0.y - target.y) * 0.18;
      const p1 = { x: p0.x + d.dc * reach, y: p0.y + d.dr * reach };
      const p2 = { x: target.x + 34, y: target.y - 70 };
      appendCubic(raw, p0, p1, p2, target, 28);
      const path = buildPath(raw, this.layout.grid.cellSize * 0.42);
      return { path, ropeLen: bt.ropeLen, boardLen: bt.path.len };
    }

    // Dock spool -> box spool arc
    transferTrack(from, to) {
      const raw = [from];
      const lift = Math.max(40, Math.abs(from.y - to.y) * 0.8);
      appendCubic(raw, from, { x: from.x + 20, y: from.y - lift }, { x: to.x + 30, y: to.y - lift }, to, 24);
      return buildPath(raw, 0);
    }

    hitTestArrow(px, py, state) {
      if (!this.layout) return null;
      const g = this.layout.grid;
      const c = Math.floor((px - g.x) / g.cellSize);
      const r = Math.floor((py - g.y) / g.cellSize);
      if (r < 0 || r >= state.rows || c < 0 || c >= state.cols) return null;
      for (const arrow of state.arrows) {
        if (arrow.removing) continue;
        for (const [ar, ac] of arrow.cells) {
          if (ar === r && ac === c) return arrow;
        }
      }
      return null;
    }

    render(state, now) {
      const ctx = this.ctx;
      this.computeLayout(state);

      ctx.save();
      ctx.scale(this.dpr, this.dpr);
      ctx.clearRect(0, 0, this.fullWidth || this.width, this.height);
      ctx.translate(this.ox || 0, 0);

      this.drawBoard(ctx, state, now);
      this.drawBoxes(ctx, state, now);
      this.drawDock(ctx, state, now);
      this.drawFlyingRopes(ctx, state);
      this.drawParticles(ctx, state);
      if (state.fx) state.fx.draw(ctx);
      this.drawToast(ctx, state);

      ctx.restore();
    }

    // Toast: a stitched fabric pill above the board. big = level name (linen), warn = hearts / errors
    // (red felt), default = info (navy felt).
    drawToast(ctx, state) {
      const t = state.toast;
      if (!t) return;
      const b = this.layout.board;
      const a = Math.min(1, t.t * 3);
      ctx.save();
      ctx.globalAlpha = a;
      const ks = this.layout.scale || 1;
      ctx.font = '700 ' + Math.round((t.big ? 24 : 16) * ks) + 'px Fredoka, sans-serif';
      const tw = ctx.measureText(t.text).width;
      const px = (t.big ? 24 : 18) * ks;
      const h = (t.big ? 46 : 36) * ks;
      const w = tw + px * 2;
      const x = this.width / 2 - w / 2;
      const y = b.y - h / 2 - 2;
      const warn = t.kind === 'warn' || (!t.big && /not enough|no |max|last heart|blocked|heart/i.test(t.text));
      const pal = t.big
        ? { edge: '#5E3410', body: '#FFF7E8', seam: '#D3A86C', ink: '#5E3410' }
        : warn
          ? { edge: '#7A0E26', body: '#EE3E5E', seam: 'rgba(255,255,255,0.7)', ink: '#FFFFFF' }
          : { edge: '#10284F', body: '#24508F', seam: 'rgba(255,255,255,0.55)', ink: '#FFFFFF' };
      roundRectPath(ctx, x, y + 4 * ks, w, h, h / 2);
      ctx.fillStyle = 'rgba(10, 20, 50, 0.25)';
      ctx.fill();
      roundRectPath(ctx, x, y + 3 * ks, w, h, h / 2);
      ctx.fillStyle = pal.edge;
      ctx.fill();
      roundRectPath(ctx, x, y, w, h, h / 2);
      ctx.fillStyle = pal.body;
      ctx.fill();
      ctx.lineWidth = 2.5 * ks;
      ctx.strokeStyle = pal.edge;
      ctx.stroke();
      roundRectPath(ctx, x + 4.5 * ks, y + 4.5 * ks, w - 9 * ks, h - 9 * ks, (h - 9 * ks) / 2);
      ctx.setLineDash([4 * ks, 3.5 * ks]);
      ctx.lineWidth = 1.5 * ks;
      ctx.strokeStyle = pal.seam;
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = pal.ink;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(t.text, this.width / 2, y + h / 2 + 1);
      ctx.restore();
    }

    // spool positions for the holder in box slot i (depends on its size)
    slotsFor(i, box) {
      const rect = this.layout.boxRects[i];
      return (rect.slotsBy && rect.slotsBy[(box && box.cap) || 3]) || rect.slots;
    }

    drawBoxes(ctx, state, now) {
      const rects = this.layout.boxRects;
      for (let i = 0; i < state.activeBoxes.length; i++) {
        const box = state.activeBoxes[i];
        const rect = rects[i];
        if (!rect) continue;
        if (!box) {
          this.drawEmptyBay(ctx, rect);
          continue;
        }
        const c = global.ArrowColors.get(box.color);
        const popScale = box.popAnim > 0 ? 1 + Math.sin(box.popAnim * Math.PI) * (box.filled >= (box.cap || 3) ? 0.04 : 0.12) : 1;
        const enter = box.enterAnim > 0 ? box.enterAnim : 0;
        const leave = box.leaveAnim || 0;
        const enterEase = enter * enter;
        const offY = -enterEase * 60 - leave * leave * 90;
        const alpha = clamp(1 - leave * 1.1, 0, 1) * clamp(1 - enterEase, 0, 1) ** 0.5;
        if (leave > 0 || enter > 0) this.drawEmptyBay(ctx, rect);
        if (alpha <= 0.01) continue;

        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.translate(rect.x + rect.w / 2, rect.y + rect.h / 2 + offY);
        ctx.scale(popScale, popScale);
        ctx.translate(-rect.x - rect.w / 2, -rect.y - rect.h / 2);

        const x = rect.x, y = rect.y, w = rect.w, h = rect.h;
        const done = box.filled >= (box.cap || 3);
        const bslots = this.slotsFor(i, box);
        const skin = currentHolderSkin, m = w * 0.1;
        // a full holder closes (cloth up, lid down, bow) while it pops, then leaves tied up
        const shut = done ? clamp((1 - box.popAnim) / 0.95, 0, 1) : 0;

        this.sprite(ctx, 'hb' + box.color + skin, x - m, y - m, w + m * 2, h + m * 2, (q) => paintHolderBack(q, x, y, w, h, c, skin));
        if (shut < 0.45) {
          for (let s = 0; s < bslots.length; s++) {
            const pop = box.slotPop ? box.slotPop[s] : 0;
            this.spool(ctx, bslots[s], box.color, box.wind[s], 1 + Math.sin(pop * Math.PI) * 0.16);
          }
        }
        if (!done) this.sprite(ctx, 'hf' + box.color + skin, x - m, y - m, w + m * 2, h + m * 2, (q) => paintHolderFront(q, x, y, w, h, c, skin));
        else if (shut >= 1) this.sprite(ctx, 'hc' + box.color + skin, x - m, y - m, w + m * 2, h + m * 2, (q) => paintClosedHolder(q, x, y, w, h, c, skin, 1));
        else paintClosedHolder(ctx, x, y, w, h, c, skin, shut);
        if (box.lock > 0) this.drawLock(ctx, rect, box);
        ctx.restore();
      }

      // Upcoming holders: a little queue of mini boxes
      if (state.boxQueue.length > 0 && rects.length) {
        // NEXT strip: a stitched linen tag with the upcoming holders as outlined mini boxes
        const right = rects[rects.length - 1].x + rects[rects.length - 1].w;
        const sc = this.layout.scale || 1;
        const y = rects[0].y - 17 * sc;
        const shown = state.boxQueue.slice(0, 6);
        const bw0 = 20 * sc, bh = 15 * sc, gap = 5 * sc, pad = 8 * sc, ph = 25 * sc;
        const widths = shown.map((_, i) => bw0 * (((state.boxCaps && state.boxCaps[i]) || 3) / 3));
        const more = state.boxQueue.length - shown.length;
        ctx.save();
        ctx.font = '700 ' + Math.round(12.5 * sc) + 'px Fredoka, sans-serif';
        const label = 'NEXT';
        const plus = more > 0 ? '+' + more : '';
        const lw = ctx.measureText(label).width;
        const mw = plus ? ctx.measureText(plus).width + gap : 0;
        const boxesW = widths.reduce((a, w) => a + w, 0) + gap * (widths.length - 1);
        const pw = pad + lw + gap * 1.6 + boxesW + mw + pad;
        const px = right - pw, py = y - ph / 2;
        // tag: wood edge, linen body, sewn seam
        roundRectPath(ctx, px, py + 2.5 * sc, pw, ph, ph / 2);
        ctx.fillStyle = '#5E3410';
        ctx.fill();
        roundRectPath(ctx, px, py, pw, ph, ph / 2);
        ctx.fillStyle = '#FFF7E8';
        ctx.fill();
        ctx.lineWidth = 2.2 * sc;
        ctx.strokeStyle = '#5E3410';
        ctx.stroke();
        roundRectPath(ctx, px + 3.5 * sc, py + 3.5 * sc, pw - 7 * sc, ph - 7 * sc, (ph - 7 * sc) / 2);
        ctx.setLineDash([3.5 * sc, 3 * sc]);
        ctx.lineWidth = 1.3 * sc;
        ctx.strokeStyle = '#D3A86C';
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = '#7A4A1C';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, px + pad, y + 1);
        let x = px + pad + lw + gap * 1.6;
        for (let i = 0; i < shown.length; i++) {
          const c = global.ArrowColors.get(shown[i]);
          const bw = widths[i];
          const by = y - bh / 2;
          drawMiniHolder(ctx, x, by, bw, bh, c, (state.boxCaps && state.boxCaps[i]) || 3);
          if (state.boxLocks && state.boxLocks[i] > 0) {
            const lx = x + bw / 2, ly = y + 1;
            ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = 1.4 * sc;
            ctx.beginPath(); ctx.arc(lx, ly - 2.2 * sc, 2.2 * sc, Math.PI, 0); ctx.stroke();
            roundRectPath(ctx, lx - 3.2 * sc, ly - 2 * sc, 6.4 * sc, 4.8 * sc, 1.2 * sc);
            ctx.fillStyle = '#FFFFFF'; ctx.fill();
          }
          x += bw + gap;
        }
        if (plus) {
          ctx.fillStyle = '#7A4A1C';
          ctx.fillText(plus, x, y + 1);
        }
        ctx.restore();
      }
    }

    // pin cushion in a wooden tray (fixed art, see sprite())
    paintCushion(ctx, tx, ty, tw, th, sw) {
      const wy = ty + th * 0.52, wh = th * 0.48, r = Math.min(18, wh * 0.4);
      roundRectPath(ctx, tx, wy + 6, tw, wh, r);
      ctx.fillStyle = 'rgba(20, 40, 80, 0.25)';
      ctx.fill();
      roundRectPath(ctx, tx, wy, tw, wh, r);
      ctx.fillStyle = vGrad(ctx, wy, wy + wh, WOOD.light, '#DA9650', '#A5662F');
      ctx.fill();
      ctx.lineWidth = Math.max(1.8, sw * 0.055);
      ctx.strokeStyle = EDGE;
      ctx.stroke();
      const i = sw * 0.2, l = tx + i, rt = tx + tw - i, t = ty + th * 0.3, b = ty + th * 0.8, cx = tx + tw / 2;
      const body = () => {
        ctx.beginPath();
        ctx.moveTo(l + sw * 0.1, b);
        ctx.bezierCurveTo(l - sw * 0.15, t + (b - t) * 0.45, l + sw * 0.15, t + sw * 0.06, l + sw * 0.75, t + sw * 0.05);
        ctx.quadraticCurveTo(cx, t - sw * 0.1, rt - sw * 0.75, t + sw * 0.05);
        ctx.bezierCurveTo(rt - sw * 0.15, t + sw * 0.06, rt + sw * 0.15, t + (b - t) * 0.45, rt - sw * 0.1, b);
        ctx.quadraticCurveTo(cx, b + sw * 0.17, l + sw * 0.1, b);
        ctx.closePath();
      };
      body();
      ctx.fillStyle = vGrad(ctx, t, b + sw * 0.1, '#FF9080', '#DE4B49', '#A82A37');
      ctx.fill();
      ctx.save();
      ctx.clip();
      // soft light along the top of the cushion
      drawEllipse(ctx, cx, t + sw * 0.02, tw * 0.42, sw * 0.16);
      ctx.fillStyle = 'rgba(255,255,255,0.2)';
      ctx.fill();
      ctx.restore();
      body();
      ctx.lineWidth = Math.max(1.6, sw * 0.05);
      ctx.strokeStyle = '#7C1B28';
      ctx.stroke();
      ctx.setLineDash([sw * 0.12, sw * 0.09]);
      ctx.lineWidth = Math.max(1.2, sw * 0.038);
      ctx.strokeStyle = 'rgba(255,255,255,0.7)';
      ctx.beginPath();
      ctx.moveTo(l + sw * 0.28, b - sw * 0.1);
      ctx.quadraticCurveTo(cx, b + sw * 0.06, rt - sw * 0.28, b - sw * 0.1);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Placeholder shown where a holder used to be
    drawEmptyBay(ctx, rect) {
      ctx.save();
      roundRectPath(ctx, rect.x + 4, rect.y + rect.h * 0.3, rect.w - 8, rect.h * 0.7, 14);
      ctx.fillStyle = 'rgba(16, 45, 95, 0.16)';
      ctx.fill();
      ctx.setLineDash([6, 5]);
      ctx.lineWidth = 2;
      ctx.strokeStyle = 'rgba(255,255,255,0.45)';
      ctx.stroke();
      ctx.restore();
    }

    drawDock(ctx, state, now) {
      const slots = this.layout.dockSlots;
      if (!slots.length) return;
      const sw = slots[0].sw;
      const tx = slots[0].x - sw * 0.85;
      const tw = slots[slots.length - 1].x - slots[0].x + sw * 1.7;
      const ty = slots[0].topY - sw * 0.28;
      const th = slots[0].yBase - ty + sw * 0.42;
      const used = state.dock.filter((d, i) => d !== null || state.dockIncoming[i]).length;
      const freeSlots = slots.length - used;

      // last pin / full: a pulsing glow behind the tray, so it never covers the pins
      if (state.status === 'playing' && freeSlots <= 1) {
        const pulse = 0.5 + 0.5 * Math.sin(now * (freeSlots === 0 ? 0.014 : 0.008));
        const a = 0.45 + pulse * 0.55, gy = ty + th * 0.3;
        ctx.lineJoin = 'round';
        roundRectPath(ctx, tx, gy, tw, ty + th - gy + 2, 20);
        ctx.strokeStyle = 'rgba(' + (freeSlots === 0 ? '255, 48, 76' : '255, 176, 32') + ',' + a * 0.45 + ')';
        ctx.lineWidth = 20;
        ctx.stroke();
        ctx.strokeStyle = 'rgba(' + (freeSlots === 0 ? '255, 48, 76' : '255, 206, 70') + ',' + a + ')';
        ctx.lineWidth = 11;
        ctx.stroke();
      }

      const m = sw * 0.3;
      this.sprite(ctx, 'tray' + slots.length, tx - m, ty - m, tw + m * 2, th + m * 2 + 4, (q) => this.paintCushion(q, tx, ty, tw, th, sw));

      for (let i = 0; i < slots.length; i++) {
        const colorId = entryShows(state.dock[i] || state.dockIncoming[i] || state.dockOutgoing[i], state);
        const pop = state.dockPop[i] || 0;
        this.pin(ctx, slots[i], colorId, state.dockWind[i], 1 + Math.sin(pop * Math.PI) * 0.18);
      }

      // free-pin tag on the frame
      ctx.save();
      const label = freeSlots === 0 ? 'FULL' : freeSlots + ' free';
      ctx.font = '700 ' + Math.round(11 * this.layout.scale) + 'px Fredoka, sans-serif';
      const ts = this.layout.scale || 1;
      const lw = ctx.measureText(label).width + 14 * ts;
      const lh = 17 * ts;
      const lx = tx + tw / 2 - lw / 2, ly = ty + th - lh / 2;
      roundRectPath(ctx, lx, ly, lw, lh, lh / 2);
      ctx.fillStyle = freeSlots === 0 ? '#FF465A' : freeSlots === 1 ? '#FF9F1C' : '#FFF6E4';
      ctx.fill();
      ctx.lineWidth = 1.6 * ts;
      ctx.strokeStyle = EDGE;
      ctx.stroke();
      ctx.fillStyle = freeSlots <= 1 ? '#FFFFFF' : EDGE;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, lx + lw / 2, ly + lh / 2 + 1);
      ctx.restore();
    }

    fabricPattern(ctx) {
      if (this._fabric) return this._fabric;
      const c = document.createElement('canvas');
      c.width = 10;
      c.height = 10;
      const x = c.getContext('2d');
      x.fillStyle = '#FCF6EA';
      x.fillRect(0, 0, 10, 10);
      x.fillStyle = 'rgba(160, 125, 70, 0.07)';
      x.fillRect(0, 0, 10, 1);
      x.fillRect(0, 5, 10, 1);
      x.fillRect(0, 0, 1, 10);
      x.fillRect(5, 0, 1, 10);
      this._fabric = ctx.createPattern(c, 'repeat');
      return this._fabric;
    }

    // Silhouette outline as unit-cell edge segments, ordered around the centroid
    shapeOutline(state) {
      const key = (state.mask || []).join('/') + state.rows + 'x' + state.cols;
      if (this._outline && this._outline.key === key) return this._outline;
      const inMask = (r, c) => r >= 0 && c >= 0 && r < state.rows && c < state.cols && (!state.mask || (state.mask[r][c] || '.') !== '.');
      const segs = [];
      let cx = 0, cy = 0, n = 0;
      for (let r = 0; r < state.rows; r++) {
        for (let c = 0; c < state.cols; c++) {
          if (!inMask(r, c)) continue;
          cx += c + 0.5; cy += r + 0.5; n++;
          if (!inMask(r - 1, c)) segs.push([c, r, c + 1, r]);
          if (!inMask(r + 1, c)) segs.push([c, r + 1, c + 1, r + 1]);
          if (!inMask(r, c - 1)) segs.push([c, r, c, r + 1]);
          if (!inMask(r, c + 1)) segs.push([c + 1, r, c + 1, r + 1]);
        }
      }
      cx /= n || 1; cy /= n || 1;
      segs.sort((a, b) => Math.atan2((a[1] + a[3]) / 2 - cy, (a[0] + a[2]) / 2 - cx) - Math.atan2((b[1] + b[3]) / 2 - cy, (b[0] + b[2]) / 2 - cx));
      this._outline = { key, segs, cx, cy, inMask };
      return this._outline;
    }

    strokeOutline(ctx, segs, upto) {
      const g = this.layout.grid, cs = g.cellSize;
      ctx.beginPath();
      const m = Math.floor(segs.length * upto);
      for (let i = 0; i < m; i++) {
        const sg = segs[i];
        ctx.moveTo(g.x + sg[0] * cs, g.y + sg[1] * cs);
        ctx.lineTo(g.x + sg[2] * cs, g.y + sg[3] * cs);
      }
      ctx.stroke();
    }

    // The board's fixed picture (shadow, wood frame, linen, silhouette, outline, pin holes) never changes
    // during a level, so it is drawn once into an offscreen canvas and copied each frame at exact device
    // pixels (the canvas version of an engine's "cache as texture"). Rebuilt when the level, the layout
    // or the pixel density changes.
    drawBoardStatic(ctx, state) {
      const b = this.layout.board;
      const g = this.layout.grid;
      const cs = g.cellSize;
      const ol = this.shapeOutline(state);

      ctx.save();
      // drop shadow
      roundRectPath(ctx, b.x, b.y + 9, b.w, b.h, 26);
      ctx.fillStyle = 'rgba(31, 64, 112, 0.22)';
      ctx.fill();
      // wooden frame
      roundRectPath(ctx, b.x, b.y, b.w, b.h, 26);
      const wg = ctx.createLinearGradient(b.x, b.y, b.x + b.w * 0.3, b.y + b.h);
      wg.addColorStop(0, WOOD.light);
      wg.addColorStop(0.5, WOOD.mid);
      wg.addColorStop(1, WOOD.dark);
      ctx.fillStyle = wg;
      ctx.fill();
      ctx.save();
      roundRectPath(ctx, b.x, b.y, b.w, b.h, 26);
      ctx.clip();
      ctx.strokeStyle = 'rgba(138, 83, 38, 0.16)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      for (let i = 0; i < 9; i++) {
        const gy = b.y + (b.h / 9) * (i + 0.5);
        ctx.moveTo(b.x, gy);
        ctx.bezierCurveTo(b.x + b.w * 0.33, gy - 4, b.x + b.w * 0.66, gy + 4, b.x + b.w, gy - 1);
      }
      ctx.stroke();
      ctx.restore();
      // linen
      const fi = 9;
      roundRectPath(ctx, b.x + fi, b.y + fi, b.w - fi * 2, b.h - fi * 2, 18);
      ctx.fillStyle = this.fabricPattern(ctx);
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = 'rgba(110, 66, 30, 0.35)';
      ctx.stroke();
      // stitched hem
      ctx.save();
      roundRectPath(ctx, b.x + fi + 5, b.y + fi + 5, b.w - fi * 2 - 10, b.h - fi * 2 - 10, 14);
      ctx.setLineDash([5, 4]);
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = 'rgba(190, 160, 115, 0.8)';
      ctx.stroke();
      ctx.restore();

      // object silhouette
      ctx.fillStyle = '#F0E2C6';
      for (let r = 0; r < state.rows; r++) {
        for (let c = 0; c < state.cols; c++) {
          if (!ol.inMask(r, c)) continue;
          ctx.fillRect(g.x + c * cs - 0.5, g.y + r * cs - 0.5, cs + 1, cs + 1);
        }
      }
      ctx.save();
      ctx.setLineDash([Math.max(3, cs * 0.12), Math.max(2.5, cs * 0.09)]);
      ctx.lineWidth = 1.6;
      ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(176, 140, 88, 0.9)';
      this.strokeOutline(ctx, ol.segs, 1);
      ctx.restore();

      // pin holes
      const dotR = Math.max(2, cs * 0.065);
      for (let r = 0; r < state.rows; r++) {
        for (let c = 0; c < state.cols; c++) {
          if (!ol.inMask(r, c)) continue;
          const pt = this.cellCenter(r, c);
          ctx.beginPath();
          ctx.arc(pt.x, pt.y + 0.8, dotR, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(255,255,255,0.8)';
          ctx.fill();
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, dotR, 0, Math.PI * 2);
          ctx.fillStyle = '#CDB78F';
          ctx.fill();
        }
      }
      ctx.restore();
    }

    drawBoardCached(ctx, state) {
      const b = this.layout.board;
      const g = this.layout.grid;
      const dpr = this.dpr, ox = this.ox || 0, pad = 14;
      const x0 = Math.floor((ox + b.x - pad) * dpr), y0 = Math.floor((b.y - pad) * dpr);
      const w = Math.ceil((b.w + pad * 2) * dpr) + 2, h = Math.ceil((b.h + pad * 2) * dpr) + 2;
      const key = this.shapeOutline(state).key + '|' + [x0, y0, w, h, g.x, g.y, g.cellSize, dpr, ox].join(',');
      let c = this._boardCache;
      if (!c || c.key !== key) {
        if (!c) c = this._boardCache = { canvas: document.createElement('canvas'), key: '' };
        c.canvas.width = w;
        c.canvas.height = h;
        const bctx = c.canvas.getContext('2d');
        // same mapping as the main canvas (scale by dpr, shift by ox), moved so (x0, y0) is the corner
        bctx.setTransform(dpr, 0, 0, dpr, -x0 + ox * dpr, -y0);
        this.drawBoardStatic(bctx, state);
        c.key = key;
      }
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(c.canvas, x0, y0);
      ctx.restore();
    }

    drawBoard(ctx, state, now) {
      const b = this.layout.board;
      const g = this.layout.grid;
      const cs = g.cellSize;
      const ol = this.shapeOutline(state);

      this.drawBoardCached(ctx, state);

      if (state.reveal) this.drawReveal(ctx, state, ol, now);

      // Scissors mode: dashed "cutting" border
      if (state.mode === 'cut') {
        ctx.save();
        roundRectPath(ctx, b.x + 3, b.y + 3, b.w - 6, b.h - 6, 24);
        ctx.setLineDash([10, 7]);
        ctx.lineDashOffset = -now * 0.04;
        ctx.lineWidth = 3.5;
        ctx.strokeStyle = '#FF5A6E';
        ctx.stroke();
        ctx.restore();
      }

      this.drawButtons(ctx, state, now);
      this.drawPulleys(ctx, state, now);

      // Hint: every other rope first, then a dark veil, then the hinted rope (and its stitched partner) on top
      const hinted = state.hintArrowId == null ? [] : state.arrows.filter((a) => !a.removing &&
        (a.id === state.hintArrowId || a.partner === state.hintArrowId));
      this.drawBoardRopes(ctx, state, now, hinted.length ? state.arrows.filter((a) => !hinted.includes(a)) : state.arrows);
      this.drawStitches(ctx, state, now);
      if (hinted.length) this.drawHint(ctx, state, now, hinted);
      else this._hintId = null;
    }

    // The hinted rope: the rest of the board dims, the rope gets a solid pulsing outline and chevrons run along
    // its way out. (It was a soft yellow blur, which could not be seen on the cream board: owner, 2026-12-19.)
    drawHint(ctx, state, now, hinted) {
      const b = this.layout.board, cs = this.layout.grid.cellSize, w = this.layout.ropeWidth;
      if (this._hintId !== state.hintArrowId) { this._hintId = state.hintArrowId; this._hintT0 = now; }
      const fade = clamp((now - this._hintT0) / 220, 0, 1);
      const pulse = 0.5 + 0.5 * Math.sin(now * 0.007);
      ctx.save();
      roundRectPath(ctx, b.x, b.y, b.w, b.h, 24);
      ctx.clip();
      ctx.fillStyle = 'rgba(16, 30, 62, ' + (0.56 * fade).toFixed(3) + ')';
      ctx.fillRect(b.x, b.y, b.w, b.h);
      ctx.globalAlpha = fade;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (const arrow of hinted) {
        const bt = this.boardTrack(arrow, state);
        const gap = cs * 0.5, k = cs * 0.17;
        for (let d = cs * 0.62 + ((now * 0.0016) % 1) * gap; d < cs * 40; d += gap) {
          if (bt.ropeLen + d > bt.path.len - 2) break;
          const p = pointAt(bt.path, bt.ropeLen + d), q = pointAt(bt.path, bt.ropeLen + d + 1);
          if (p.x < b.x || p.x > b.x + b.w || p.y < b.y || p.y > b.y + b.h) break;
          const a = Math.atan2(q.y - p.y, q.x - p.x);
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(a);
          ctx.beginPath(); ctx.moveTo(-k * 0.6, -k); ctx.lineTo(k * 0.6, 0); ctx.lineTo(-k * 0.6, k);
          ctx.lineWidth = Math.max(3, cs * 0.1);
          ctx.strokeStyle = '#FFE14A';
          ctx.stroke();
          ctx.restore();
        }
      }
      ctx.restore();
      ctx.save();
      ctx.globalAlpha = fade;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      const rings = [['rgba(255, 225, 74, 0.35)', w * (2.5 + 0.7 * pulse)], ['#FFD21F', w * 2], ['#FFFFFF', w * 1.5]];
      for (const [col, lw] of rings) {
        ctx.strokeStyle = ctx.fillStyle = col;
        ctx.lineWidth = lw;
        for (const arrow of hinted) {
          const bt = this.boardTrack(arrow, state), off = arrow.bonk ? arrow.bonk.offset : 0;
          traceSub(ctx, bt.path, off, bt.ropeLen + off);
          ctx.stroke();
          const h = pointAt(bt.path, bt.ropeLen + off);
          ctx.beginPath(); ctx.arc(h.x, h.y, w * 0.45 + lw * 0.5, 0, Math.PI * 2); ctx.fill();
        }
      }
      ctx.restore();
      this.drawBoardRopes(ctx, state, now, hinted);
      if (hinted.length > 1) this.drawStitches(ctx, state, now, state.hintArrowId);
    }

    drawBoardRopes(ctx, state, now, arrows) {
      const w = this.layout.ropeWidth;
      for (const arrow of arrows) {
        if (arrow.removing) continue;
        const bt = this.boardTrack(arrow, state);
        const off = arrow.bonk ? arrow.bonk.offset : 0;

        const isBlocker = state.blockerArrowId === arrow.id && state.blockerFlash > 0;
        let color = arrow.hidden ? HIDDEN_COLOR : global.ArrowColors.get(chamLive(arrow, state));
        let sx = 0, sy = 0;
        if (isBlocker) {
          color = BLOCKER_COLOR;
          const f = state.blockerFlash;
          sx = Math.sin(now * 0.075) * 3 * f;
          sy = Math.cos(now * 0.09) * 1.5 * f;
        }
        ctx.save();
        ctx.translate(sx, sy);
        drawRope(ctx, bt.path, off, bt.ropeLen + off, {
          color,
          width: w,
          head: true,
          tail: true,
          matStart: 0,
          glow: arrow.revealAnim > 0 ? '#FFFFFF' : color.rainbow ? '#FFF6C8' : null,
          glowBlur: arrow.revealAnim > 0 ? arrow.revealAnim * 22
            : color.rainbow ? 9 + 7 * (0.5 + 0.5 * Math.sin(now * 0.004 + arrow.id)) : 0
        });
        if (arrow.hidden) {
          const mid = pointAt(bt.path, bt.ropeLen * 0.5 + off);
          ctx.beginPath();
          ctx.arc(mid.x, mid.y, w * 0.78, 0, Math.PI * 2);
          ctx.fillStyle = '#FFFFFF';
          ctx.fill();
          ctx.lineWidth = 2;
          ctx.strokeStyle = HIDDEN_COLOR.dark;
          ctx.stroke();
          ctx.fillStyle = HIDDEN_COLOR.dark;
          ctx.font = '700 ' + Math.round(w * 1.05) + 'px Fredoka, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('?', mid.x, mid.y + 1);
        }
        if (arrow.cham && !arrow.hidden) {
          // two-tone badge: big half = color it shows now, small half = the one it flips to next
          const mid = pointAt(bt.path, bt.ropeLen * 0.5 + off);
          const now2 = chamLive(arrow, state);
          const next = now2 === arrow.color ? arrow.cham.alt : arrow.color;
          const R = w * 0.82 * (1 + 0.35 * Math.sin((state.chamFlip || 0) * Math.PI));
          ctx.beginPath(); ctx.arc(mid.x, mid.y, R + 2, 0, Math.PI * 2); ctx.fillStyle = '#FFFFFF'; ctx.fill();
          ctx.beginPath(); ctx.moveTo(mid.x, mid.y); ctx.arc(mid.x, mid.y, R, -Math.PI * 0.5, Math.PI * 0.9); ctx.closePath();
          ctx.fillStyle = global.ArrowColors.get(now2).fill; ctx.fill();
          ctx.beginPath(); ctx.moveTo(mid.x, mid.y); ctx.arc(mid.x, mid.y, R, Math.PI * 0.9, Math.PI * 1.5); ctx.closePath();
          ctx.fillStyle = global.ArrowColors.get(next).fill; ctx.fill();
          ctx.beginPath(); ctx.arc(mid.x, mid.y, R, 0, Math.PI * 2); ctx.lineWidth = 1.5; ctx.strokeStyle = 'rgba(40,40,70,0.35)'; ctx.stroke();
        }
        ctx.restore();
      }
    }

    // midpoint of a rope on the board (for effects)
    arrowMid(arrow, state) {
      const bt = this.boardTrack(arrow, state);
      return pointAt(bt.path, bt.ropeLen * 0.5);
    }

    // Stitched pairs: a short sewn thread with a cross-stitch joins the two ropes' nearest cells
    // (onlyId: just the pair this rope belongs to)
    drawStitches(ctx, state, now, onlyId) {
      const cs = this.layout.grid.cellSize;
      const byId = new Map(state.arrows.map((a) => [a.id, a]));
      for (const a of state.arrows) {
        if (a.partner == null || a.removing || a.id > a.partner) continue;
        if (onlyId != null && a.id !== onlyId && a.partner !== onlyId) continue;
        const b = byId.get(a.partner);
        if (!b || b.removing) continue;
        let best = null;
        for (const [r1, c1] of a.cells) for (const [r2, c2] of b.cells) {
          const d = Math.abs(r1 - r2) + Math.abs(c1 - c2);
          if (!best || d < best.d) best = { d, r1, c1, r2, c2 };
        }
        const p1 = this.cellCenter(best.r1, best.c1), p2 = this.cellCenter(best.r2, best.c2);
        const tug = Math.max(a.tug || 0, b.tug || 0);
        const wob = Math.sin(now * 0.05) * cs * 0.06 * tug;
        const mx = (p1.x + p2.x) / 2 + wob, my = (p1.y + p2.y) / 2 - wob;
        const len = Math.hypot(p2.x - p1.x, p2.y - p1.y) || 1;
        const nx = -(p2.y - p1.y) / len, ny = (p2.x - p1.x) / len;
        ctx.save();
        ctx.lineCap = 'round';
        // thread
        for (const [col, wd] of [['rgba(120,40,70,0.6)', Math.max(4, cs * 0.2)], ['#FFE3EC', Math.max(2.4, cs * 0.11)]]) {
          ctx.beginPath();
          ctx.moveTo(p1.x, p1.y);
          ctx.quadraticCurveTo(mx + nx * cs * 0.12, my + ny * cs * 0.12, p2.x, p2.y);
          ctx.strokeStyle = col; ctx.lineWidth = wd;
          ctx.setLineDash(col === '#FFE3EC' ? [cs * 0.12, cs * 0.08] : []);
          ctx.stroke();
        }
        ctx.setLineDash([]);
        // knot badge: white disc with a pink cross-stitch, readable at any board size
        const R = Math.max(6, cs * 0.24);
        ctx.beginPath(); ctx.arc(mx, my + R * 0.15, R, 0, Math.PI * 2); ctx.fillStyle = 'rgba(25,45,80,0.25)'; ctx.fill();
        ctx.beginPath(); ctx.arc(mx, my, R, 0, Math.PI * 2); ctx.fillStyle = '#FFFFFF'; ctx.fill();
        ctx.lineWidth = Math.max(1.5, R * 0.16); ctx.strokeStyle = '#E8607E'; ctx.stroke();
        const k = R * 0.45;
        ctx.lineWidth = Math.max(2, R * 0.26);
        ctx.beginPath(); ctx.moveTo(mx - k, my - k); ctx.lineTo(mx + k, my + k); ctx.moveTo(mx + k, my - k); ctx.lineTo(mx - k, my + k); ctx.stroke();
        ctx.restore();
      }
    }

    // Locked holder: frosted cover with a padlock and the number of ropes still to clear
    drawLock(ctx, rect, box) {
      const x = rect.x, y = rect.y, w = rect.w, h = rect.h;
      ctx.save();
      // shade only the inside: the cloth front stays clear, so the holder's color can still be read
      ctx.beginPath(); ctx.rect(x - 2, y, w + 4, h * 0.765); ctx.clip();
      roundRectPath(ctx, x, y + h * 0.16, w, h * 0.88, w * 0.11);
      ctx.fillStyle = 'rgba(40, 60, 95, 0.55)';
      ctx.fill();
      // diagonal chain stripes
      ctx.clip();
      ctx.strokeStyle = 'rgba(255,255,255,0.12)';
      ctx.lineWidth = 6;
      for (let k = -h; k < w + h; k += 16) {
        ctx.beginPath(); ctx.moveTo(x + k, y + h); ctx.lineTo(x + k + h, y); ctx.stroke();
      }
      ctx.restore();
      const cx = x + w / 2, cy = y + h * 0.56;
      const sc = Math.min(w, h) / 110;
      const pop = 1 + Math.sin((box.lockPop || 0) * Math.PI) * 0.22;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(sc * pop, sc * pop);
      // shackle
      ctx.lineWidth = 7; ctx.lineCap = 'round';
      ctx.strokeStyle = '#C9D3E0';
      ctx.beginPath(); ctx.moveTo(-13, -6); ctx.lineTo(-13, -18); ctx.arc(0, -18, 13, Math.PI, 0); ctx.lineTo(13, -6); ctx.stroke();
      // body
      roundRectPath(ctx, -22, -8, 44, 36, 9);
      ctx.fillStyle = '#B88A1E'; ctx.fill();
      roundRectPath(ctx, -22, -11, 44, 35, 9);
      const g = ctx.createLinearGradient(0, -11, 0, 24);
      g.addColorStop(0, '#FFE58A'); g.addColorStop(1, '#F2B705');
      ctx.fillStyle = g; ctx.fill();
      // number
      ctx.font = '700 24px Fredoka, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = '#7A4E00';
      ctx.fillText(String(box.lock), 0, 7);
      ctx.restore();
    }

    // Pulleys: brass wheels; the curved arrow shows which way they turn a rope's path
    drawPulleys(ctx, state, now) {
      if (!state.pulleys || !state.pulleys.length || state.reveal) return;
      const cs = this.layout.grid.cellSize;
      for (const p of state.pulleys) {
        const pt = this.cellCenter(p.r, p.c);
        const R = cs * 0.4;
        const sgn = p.turn === 'ccw' ? -1 : 1;
        const rot = (p.spinAngle || 0) * sgn;
        ctx.save();
        ctx.translate(pt.x, pt.y);
        // shadow + rim
        ctx.beginPath(); ctx.arc(0, R * 0.12, R, 0, Math.PI * 2); ctx.fillStyle = 'rgba(25,45,80,0.25)'; ctx.fill();
        const g = ctx.createRadialGradient(-R * 0.3, -R * 0.35, R * 0.1, 0, 0, R);
        g.addColorStop(0, '#FFE9A8'); g.addColorStop(0.65, '#E0A93A'); g.addColorStop(1, '#A8721C');
        ctx.beginPath(); ctx.arc(0, 0, R, 0, Math.PI * 2); ctx.fillStyle = g; ctx.fill();
        ctx.lineWidth = Math.max(1, R * 0.1); ctx.strokeStyle = '#7A4E12'; ctx.stroke();
        // groove
        ctx.beginPath(); ctx.arc(0, 0, R * 0.74, 0, Math.PI * 2);
        ctx.lineWidth = Math.max(1.5, R * 0.16); ctx.strokeStyle = 'rgba(122,78,18,0.55)'; ctx.stroke();
        // spokes (spin with ropes passing through)
        ctx.save();
        ctx.rotate(rot);
        ctx.strokeStyle = 'rgba(122,78,18,0.7)'; ctx.lineWidth = Math.max(1, R * 0.09);
        for (let k = 0; k < 4; k++) {
          const a = k * Math.PI / 2;
          ctx.beginPath(); ctx.moveTo(Math.cos(a) * R * 0.2, Math.sin(a) * R * 0.2); ctx.lineTo(Math.cos(a) * R * 0.6, Math.sin(a) * R * 0.6); ctx.stroke();
        }
        ctx.restore();
        // turning arrow (3/4 circle) in white
        const ar = R * 0.46;
        const a0 = -Math.PI * 0.75, a1 = a0 + sgn * Math.PI * 1.25;
        ctx.beginPath(); ctx.arc(0, 0, ar, a0, a1, sgn < 0);
        ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = Math.max(2, R * 0.17); ctx.lineCap = 'round'; ctx.stroke();
        const hx = Math.cos(a1) * ar, hy = Math.sin(a1) * ar;
        const tx = -Math.sin(a1) * sgn, ty = Math.cos(a1) * sgn; // tangent in travel direction
        const hs = R * 0.3;
        ctx.beginPath();
        ctx.moveTo(hx + tx * hs, hy + ty * hs);
        ctx.lineTo(hx - ty * hs * 0.8, hy + tx * hs * 0.8);
        ctx.lineTo(hx + ty * hs * 0.8, hy - tx * hs * 0.8);
        ctx.closePath(); ctx.fillStyle = '#FFFFFF'; ctx.fill();
        // hub
        ctx.beginPath(); ctx.arc(0, 0, R * 0.14, 0, Math.PI * 2); ctx.fillStyle = '#7A4E12'; ctx.fill();
        ctx.restore();
      }
    }

    // Buttons: cream sewing buttons stitched to the board; they block ropes and pop off when free
    drawButtons(ctx, state, now) {
      if (!state.buttons || !state.buttons.length || state.reveal) return;
      const cs = this.layout.grid.cellSize;
      for (const b of state.buttons) {
        if (b.popped && b.pop <= 0) continue;
        const pt = this.cellCenter(b.r, b.c);
        const k = b.popped ? 1 - b.pop : 0; // 0 -> 1 while popping
        const R = cs * 0.38 * (1 + k * 0.5);
        const shake = b.shake > 0 ? Math.sin(now * 0.08) * cs * 0.05 * b.shake : 0;
        ctx.save();
        ctx.globalAlpha = b.popped ? b.pop : 1;
        ctx.translate(pt.x + shake, pt.y - k * cs * 0.3);
        ctx.rotate(k * 1.4);
        // shadow
        ctx.beginPath(); ctx.arc(0, R * 0.12, R, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(25,45,80,0.22)'; ctx.fill();
        // body
        const grad = ctx.createRadialGradient(-R * 0.35, -R * 0.4, R * 0.1, 0, 0, R);
        grad.addColorStop(0, '#FFF8EA');
        grad.addColorStop(0.7, '#F2D7AE');
        grad.addColorStop(1, '#D9B07C');
        ctx.beginPath(); ctx.arc(0, 0, R, 0, Math.PI * 2);
        ctx.fillStyle = grad; ctx.fill();
        ctx.lineWidth = Math.max(1, R * 0.1); ctx.strokeStyle = b.shake > 0 ? '#E0526A' : '#B9875A'; ctx.stroke();
        // inner rim
        ctx.beginPath(); ctx.arc(0, 0, R * 0.7, 0, Math.PI * 2);
        ctx.lineWidth = Math.max(1, R * 0.07); ctx.strokeStyle = 'rgba(150,100,55,0.45)'; ctx.stroke();
        // four holes + pink cross-stitch
        const h = R * 0.27, hr = Math.max(1.2, R * 0.12);
        ctx.strokeStyle = '#E8607E'; ctx.lineWidth = Math.max(1.2, R * 0.12); ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(-h, -h); ctx.lineTo(h, h); ctx.moveTo(h, -h); ctx.lineTo(-h, h); ctx.stroke();
        ctx.fillStyle = '#8A5A33';
        for (const [x, y] of [[-h, -h], [h, -h], [-h, h], [h, h]]) { ctx.beginPath(); ctx.arc(x, y, hr, 0, Math.PI * 2); ctx.fill(); }
        // shine
        ctx.beginPath(); ctx.ellipse(-R * 0.38, -R * 0.45, R * 0.28, R * 0.13, -0.6, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.fill();
        ctx.restore();
      }
    }

    // Level-complete picture: tiles pop in from the center in the object's color, then a
    // thread stitches the outline and a shine sweeps across.
    drawReveal(ctx, state, ol, now) {
      const g = this.layout.grid, cs = g.cellSize;
      const t = state.reveal.t;
      const art = typeof state.art === 'string' ? { '#': state.art } : state.art || { '#': '#FF8A2B' };
      const main = art['#'] || '#FF8A2B';
      let maxD = 0;
      for (let r = 0; r < state.rows; r++)
        for (let c = 0; c < state.cols; c++)
          if (ol.inMask(r, c)) maxD = Math.max(maxD, Math.hypot(c + 0.5 - ol.cx, r + 0.5 - ol.cy));
      ctx.save();
      for (let r = 0; r < state.rows; r++) {
        for (let c = 0; c < state.cols; c++) {
          if (!ol.inMask(r, c)) continue;
          const d = Math.hypot(c + 0.5 - ol.cx, r + 0.5 - ol.cy) / (maxD || 1);
          const p = clamp((t - d * 0.7) / 0.3, 0, 1);
          if (p <= 0) continue;
          const k = easeOutBack(p);
          const x = g.x + (c + 0.5) * cs, y = g.y + (r + 0.5) * cs;
          const sz = cs * 0.96 * k;
          const tone = 0.28 - (r / state.rows) * 0.42 + ((r + c) % 2 ? 0.04 : -0.02);
          roundRectPath(ctx, x - sz / 2, y - sz / 2, sz, sz, sz * 0.24);
          const ch = state.mask ? state.mask[r][c] : '#';
          ctx.fillStyle = shade(art[ch] || main, tone);
          ctx.fill();
          roundRectPath(ctx, x - sz / 2 + sz * 0.12, y - sz / 2 + sz * 0.1, sz * 0.76, sz * 0.22, sz * 0.1);
          ctx.fillStyle = 'rgba(255,255,255,0.28)';
          ctx.fill();
        }
      }
      // stitched outline
      const op = clamp((t - 0.7) / 0.8, 0, 1);
      if (op > 0) {
        ctx.lineCap = 'round';
        ctx.lineWidth = Math.max(3, cs * 0.12);
        ctx.strokeStyle = shade(main, -0.5);
        this.strokeOutline(ctx, ol.segs, op);
        ctx.setLineDash([cs * 0.16, cs * 0.14]);
        ctx.lineWidth = Math.max(1.5, cs * 0.05);
        ctx.strokeStyle = 'rgba(255,255,255,0.85)';
        this.strokeOutline(ctx, ol.segs, op);
        ctx.setLineDash([]);
      }
      // shine sweep
      const sp = clamp((t - 1.4) / 0.6, 0, 1);
      if (sp > 0 && sp < 1) {
        ctx.beginPath();
        for (let r = 0; r < state.rows; r++)
          for (let c = 0; c < state.cols; c++)
            if (ol.inMask(r, c)) ctx.rect(g.x + c * cs, g.y + r * cs, cs, cs);
        ctx.clip();
        const sx = g.x - g.w * 0.5 + (g.w * 2) * sp;
        const grad = ctx.createLinearGradient(sx - cs * 2, g.y, sx + cs * 2, g.y + g.h * 0.4);
        grad.addColorStop(0, 'rgba(255,255,255,0)');
        grad.addColorStop(0.5, 'rgba(255,255,255,0.55)');
        grad.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = grad;
        ctx.fillRect(g.x, g.y, g.w, g.h);
      }
      ctx.restore();
    }

    drawFlyingRopes(ctx, state) {
      const boardW = this.layout.ropeWidth;
      for (const fr of state.flyingRopes) {
        const L = fr.ropeLen;
        const tail = fr.h - L;
        const s0 = Math.max(0, tail);
        const s1 = Math.min(fr.h, fr.path.len);
        if (s1 - s0 < 0.5) continue;
        // rope thins as it leaves the board and approaches the spool
        let width;
        if (fr.kind === 'transfer') {
          width = fr.endWidth;
        } else {
          const t = clamp((fr.h - fr.boardLen) / Math.max(1, fr.path.len - fr.boardLen), 0, 1);
          width = boardW + (fr.endWidth - boardW) * (t * t * (3 - 2 * t));
        }
        drawRope(ctx, fr.path, s0, s1, {
          color: global.ArrowColors.get(fr.color),
          width,
          head: fr.kind !== 'transfer' && fr.h < fr.path.len,
          tail: tail >= 0,
          matStart: tail,
          shadow: true
        });
      }
    }

    drawParticles(ctx, state) {
      for (const p of state.particles) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, p.life);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * p.life, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
  }

  // Draw a level's finished picture (mask + art colors) into a canvas, e.g. the win popup
  ArrowRenderer.drawPicture = function (canvas, mask, artIn) {
    const ctx = canvas.getContext('2d');
    const W = canvas.width, H = canvas.height;
    ctx.clearRect(0, 0, W, H);
    if (!mask || !mask.length) return;
    const art = typeof artIn === 'string' ? { '#': artIn } : artIn || { '#': '#FF8A2B' };
    const main = art['#'] || '#FF8A2B';
    const rows = mask.length, cols = mask[0].length;
    const cs = Math.floor(Math.min(W / cols, H / rows) * 0.92);
    const ox = (W - cs * cols) / 2, oy = (H - cs * rows) / 2;
    const inM = (r, c) => r >= 0 && c >= 0 && r < rows && c < cols && mask[r][c] !== '.';
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (!inM(r, c)) continue;
        const x = ox + c * cs, y = oy + r * cs;
        const tone = 0.28 - (r / rows) * 0.42 + ((r + c) % 2 ? 0.04 : -0.02);
        roundRectPath(ctx, x + cs * 0.04, y + cs * 0.04, cs * 0.92, cs * 0.92, cs * 0.22);
        ctx.fillStyle = shade(art[mask[r][c]] || main, tone);
        ctx.fill();
        roundRectPath(ctx, x + cs * 0.16, y + cs * 0.12, cs * 0.68, cs * 0.2, cs * 0.1);
        ctx.fillStyle = 'rgba(255,255,255,0.3)';
        ctx.fill();
      }
    }
    ctx.lineCap = 'round';
    ctx.lineWidth = Math.max(2, cs * 0.12);
    ctx.strokeStyle = shade(main, -0.5);
    ctx.beginPath();
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (!inM(r, c)) continue;
        const x = ox + c * cs, y = oy + r * cs;
        if (!inM(r - 1, c)) { ctx.moveTo(x, y); ctx.lineTo(x + cs, y); }
        if (!inM(r + 1, c)) { ctx.moveTo(x, y + cs); ctx.lineTo(x + cs, y + cs); }
        if (!inM(r, c - 1)) { ctx.moveTo(x, y); ctx.lineTo(x, y + cs); }
        if (!inM(r, c + 1)) { ctx.moveTo(x + cs, y); ctx.lineTo(x + cs, y + cs); }
      }
    }
    ctx.stroke();
  };

  ArrowRenderer.drawMiniHolder = drawMiniHolder;
  ArrowRenderer.spoolEntry = spoolEntry;
  ArrowRenderer.pointAt = pointAt;
  ArrowRenderer.setSkin = (k) => { currentSkin = k || 'classic'; };
  ArrowRenderer.setHolderSkin = (k) => { currentHolderSkin = k || 'classic'; };
  ArrowRenderer.getHolderSkin = () => currentHolderSkin;
  // preview: a small holder box in `colorId` with the given finish (skin shop cards)
  ArrowRenderer.drawHolderSample = function (canvas, skin, colorId) {
    const ctx = canvas.getContext('2d');
    const W = canvas.width, H = canvas.height;
    ctx.clearRect(0, 0, W, H);
    const c = global.ArrowColors.get(colorId || 'blue');
    const w = Math.min(W * 0.72, H * 1.12), h = w * 0.86, x = (W - w) / 2, y = H / 2 - h * 0.61;
    paintHolderBack(ctx, x, y, w, h, c, skin);
    [0.2, 0.5, 0.8].forEach((f, i) => {
      const g = spoolGeom(x + w * f, y + h * 0.8, w * 0.29);
      paintSpoolBase(ctx, g, c);
      if (i < 2) drawCoil(ctx, g, c.id, 1, 1, g.flangeRx * 1.78);
      paintSpoolTop(ctx, g);
    });
    paintHolderFront(ctx, x, y, w, h, c, skin);
  };
  ArrowRenderer.getSkin = () => currentSkin;
  // preview: a short S-curve rope in `colorId` drawn with `skin` (skin shop cards)
  ArrowRenderer.drawRopeSample = function (canvas, skin, colorId) {
    const ctx = canvas.getContext('2d');
    const W = canvas.width, H = canvas.height;
    ctx.clearRect(0, 0, W, H);
    const pts = [];
    for (let i = 0; i <= 40; i++) {
      const t = i / 40;
      pts.push({ x: W * 0.12 + t * W * 0.7, y: H * 0.5 + Math.sin(t * Math.PI * 1.6) * H * 0.2 });
    }
    const path = buildPath(pts, 0);
    drawRope(ctx, path, 0, path.len, { color: global.ArrowColors.get(colorId || 'pink'), width: H * 0.22, head: true, tail: true, matStart: 0, skin });
  };
  ArrowRenderer.COIL_TURNS = COIL_TURNS;
  global.ArrowRenderer = ArrowRenderer;
})(window);
