/*
 * UI particle engine for menus and result screens (screen space, CSS pixels).
 *
 *   UiFx.init(canvas)                      full-screen overlay canvas (pointer-events: none)
 *   UiFx.confettiCannons()                 two cannons from the bottom corners
 *   UiFx.confettiRain(count)               flutter down from the top
 *   UiFx.sparkles(x, y, opts)              twinkling 4-point glints
 *   UiFx.starBurst(x, y)                   gold stars + glints + shock ring (star rating pop)
 *   UiFx.fireworks(durationMs)             rockets with trails and glittering bursts
 *   UiFx.at(el) -> {x, y}                  centre of an element, for aiming effects
 *   UiFx.clear()
 *   UiFx.ambient(canvas) -> {start, stop}  slow floating glints/bokeh behind a screen
 *
 * Pooled; no allocation per frame. The loop sleeps when nothing is alive.
 */
(function (root) {
  "use strict";

  var TWO_PI = Math.PI * 2;
  var CONFETTI = ["#FFD23F", "#FF5FA2", "#4FC3FF", "#7CF05A", "#B07CFF", "#FF8A3D", "#FFFFFF"];
  var GLINT = ["#FFFFFF", "#FFF4B8", "#FFE066", "#BFE8FF"];
  var FIRE = ["#FFD23F", "#FF5FA2", "#4FC3FF", "#7CF05A", "#B07CFF", "#FF8A3D"];

  var coinImg = new Image();
  coinImg.src = "assets/UI/Icon-Coin-Button.svg";

  function rand(a, b) { return a + Math.random() * (b - a); }
  // Low quality tier (weak phones in the store app only, see quality.js): fewer particles and
  // pixel density 1. Portal and dev builds are always on the high tier, so they look unchanged.
  function lowQ() { return !!(root.Quality && root.Quality.low); }
  function pick(arr) { return arr[(Math.random() * arr.length) | 0]; }

  function shade(hex, f) {
    var n = parseInt(hex.slice(1), 16);
    var r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    r = Math.round(r * f); g = Math.round(g * f); b = Math.round(b * f);
    return "rgb(" + r + "," + g + "," + b + ")";
  }

  function starPath(ctx, r, inner) {
    ctx.beginPath();
    for (var i = 0; i < 10; i++) {
      var a = -Math.PI / 2 + (i * Math.PI) / 5;
      var rad = i % 2 ? r * inner : r;
      if (i === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
      else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
    }
    ctx.closePath();
  }

  /* Pre-rendered sprites: drawing gradients per particle is the expensive part. */
  function makeSprite(size, draw) {
    var c = document.createElement("canvas");
    c.width = c.height = size;
    draw(c.getContext("2d"), size);
    return c;
  }

  var glowSprite = makeSprite(64, function (g, s) {
    var gr = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    gr.addColorStop(0, "rgba(255,255,255,1)");
    gr.addColorStop(0.25, "rgba(255,255,255,.55)");
    gr.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = gr;
    g.fillRect(0, 0, s, s);
  });

  var glintSprite = makeSprite(96, function (g, s) {
    var c = s / 2;
    var gr = g.createRadialGradient(c, c, 0, c, c, c * 0.5);
    gr.addColorStop(0, "rgba(255,255,255,.95)");
    gr.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = gr;
    g.fillRect(0, 0, s, s);
    g.fillStyle = "#FFFFFF";
    g.beginPath();
    g.moveTo(c, 0);
    g.quadraticCurveTo(c + s * 0.05, c - s * 0.05, s, c);
    g.quadraticCurveTo(c + s * 0.05, c + s * 0.05, c, s);
    g.quadraticCurveTo(c - s * 0.05, c + s * 0.05, 0, c);
    g.quadraticCurveTo(c - s * 0.05, c - s * 0.05, c, 0);
    g.fill();
  });

  /* ---------------- Particle system ---------------- */

  function System(capacity) {
    this.p = [];
    this.n = 0;
    for (var i = 0; i < capacity; i++) {
      this.p.push({ t: "", x: 0, y: 0, vx: 0, vy: 0, g: 0, drag: 0, life: 0, max: 1, size: 1, c: "#fff", c2: "#fff", rot: 0, vr: 0, flip: 0, vf: 0, sway: 0, trail: 0, px: 0, py: 0, delay: 0 });
    }
  }

  System.prototype.add = function (t, x, y, vx, vy, life, size, c, g, drag) {
    if (this.n >= this.p.length) return null;
    var q = this.p[this.n++];
    q.t = t; q.x = q.px = x; q.y = q.py = y; q.vx = vx; q.vy = vy;
    q.life = q.max = life; q.size = size; q.c = c; q.c2 = c;
    q.g = g || 0; q.drag = drag || 0;
    q.rot = Math.random() * TWO_PI; q.vr = rand(-6, 6);
    q.flip = Math.random() * TWO_PI; q.vf = rand(5, 11);
    q.sway = Math.random() * TWO_PI; q.trail = 0; q.delay = 0;
    return q;
  };

  System.prototype.update = function (dt) {
    var i = 0;
    while (i < this.n) {
      var q = this.p[i];
      if (q.delay > 0) { q.delay -= dt; i++; continue; }
      q.life -= dt;
      if (q.life <= 0) {
        var last = this.p[--this.n];
        this.p[this.n] = q;
        this.p[i] = last;
        continue;
      }
      q.px = q.x; q.py = q.y;
      q.vy += q.g * dt;
      if (q.drag) { var f = Math.max(0, 1 - q.drag * dt); q.vx *= f; q.vy *= f; }
      if (q.t === "confetti") {
        q.sway += dt * 3.2;
        q.x += Math.sin(q.sway) * 38 * dt;
      }
      q.x += q.vx * dt;
      q.y += q.vy * dt;
      q.rot += q.vr * dt;
      q.flip += q.vf * dt;
      if (q.t === "rocket" && (q.vy >= -60 || q.life < 0.05)) {
        explode(this, q.x, q.y, q.c);
        q.life = 0;
      }
      i++;
    }
  };

  System.prototype.draw = function (ctx) {
    for (var i = 0; i < this.n; i++) {
      var q = this.p[i];
      if (q.delay > 0) continue;
      var k = q.life / q.max;
      switch (q.t) {
        case "confetti": {
          var flip = Math.cos(q.flip);
          ctx.save();
          ctx.globalAlpha = Math.min(1, k * 3);
          ctx.translate(q.x, q.y);
          ctx.rotate(q.rot);
          ctx.scale(1, flip);
          // Back face is darker: reads as a real two-sided paper flake.
          ctx.fillStyle = flip > 0 ? q.c : q.c2;
          if (q.size > 7) {
            ctx.fillRect(-q.size * 0.5, -q.size * 0.9, q.size, q.size * 1.8);
          } else {
            ctx.beginPath(); ctx.arc(0, 0, q.size, 0, TWO_PI); ctx.fill();
          }
          ctx.restore();
          break;
        }
        case "glint": {
          var tw = Math.sin((1 - k) * Math.PI);
          var s = q.size * (0.35 + tw * 0.9);
          ctx.save();
          ctx.globalCompositeOperation = "lighter";
          ctx.globalAlpha = tw;
          ctx.translate(q.x, q.y);
          ctx.rotate(q.rot * 0.15);
          ctx.drawImage(glintSprite, -s, -s, s * 2, s * 2);
          ctx.restore();
          break;
        }
        case "glow": {
          var gs = q.size * (0.5 + k * 0.5);
          ctx.save();
          ctx.globalCompositeOperation = "lighter";
          ctx.globalAlpha = Math.min(1, k * 1.6);
          ctx.drawImage(glowSprite, q.x - gs, q.y - gs, gs * 2, gs * 2);
          ctx.restore();
          break;
        }
        case "ember": {
          // Firework spark: short streak + glow head.
          ctx.save();
          ctx.globalCompositeOperation = "lighter";
          ctx.globalAlpha = Math.min(1, k * 1.5);
          ctx.strokeStyle = q.c;
          ctx.lineWidth = q.size * 0.6;
          ctx.lineCap = "round";
          ctx.beginPath();
          ctx.moveTo(q.x, q.y);
          ctx.lineTo(q.x - q.vx * 0.05, q.y - q.vy * 0.05);
          ctx.stroke();
          var es = q.size * 2.2;
          ctx.drawImage(glowSprite, q.x - es, q.y - es, es * 2, es * 2);
          ctx.restore();
          break;
        }
        case "rocket": {
          ctx.save();
          ctx.globalCompositeOperation = "lighter";
          ctx.strokeStyle = q.c;
          ctx.lineWidth = 3;
          ctx.lineCap = "round";
          ctx.globalAlpha = 0.85;
          ctx.beginPath();
          ctx.moveTo(q.x, q.y);
          ctx.lineTo(q.x - q.vx * 0.06, q.y - q.vy * 0.06);
          ctx.stroke();
          ctx.drawImage(glowSprite, q.x - 10, q.y - 10, 20, 20);
          ctx.restore();
          break;
        }
        case "star": {
          var sp = k > 0.8 ? 1 + (k - 0.8) * 2 : 1;
          ctx.save();
          ctx.globalAlpha = Math.min(1, k * 2.5);
          ctx.translate(q.x, q.y);
          ctx.rotate(q.rot);
          ctx.scale(sp, sp);
          starPath(ctx, q.size, 0.5);
          ctx.fillStyle = q.c;
          ctx.fill();
          ctx.lineWidth = q.size * 0.22;
          ctx.lineJoin = "round";
          ctx.strokeStyle = "rgba(255,255,255,.9)";
          ctx.stroke();
          ctx.restore();
          break;
        }
        case "ring": {
          var e = 1 - k;
          ctx.save();
          ctx.globalCompositeOperation = "lighter";
          ctx.globalAlpha = k * 0.9;
          ctx.strokeStyle = q.c;
          ctx.lineWidth = 2 + 10 * k;
          ctx.beginPath();
          // k can step just past its range on a long frame: keep the radius >= 0 (arc throws otherwise)
          ctx.arc(q.x, q.y, Math.max(0, q.size * (0.2 + (1 - (1 - e) * (1 - e)) * 0.8)), 0, TWO_PI);
          ctx.stroke();
          ctx.restore();
          break;
        }
        case "coin": {
          ctx.save();
          ctx.globalAlpha = Math.min(1, k * 3);
          ctx.translate(q.x, q.y);
          ctx.scale(Math.abs(Math.cos(q.flip)) * 0.85 + 0.15, 1);
          if (coinImg.complete && coinImg.naturalWidth) ctx.drawImage(coinImg, -q.size, -q.size, q.size * 2, q.size * 2);
          ctx.restore();
          break;
        }
        case "bokeh": {
          var fade = Math.sin((1 - k) * Math.PI);
          ctx.save();
          ctx.globalCompositeOperation = "lighter";
          ctx.globalAlpha = fade * 0.35;
          ctx.drawImage(glowSprite, q.x - q.size, q.y - q.size, q.size * 2, q.size * 2);
          ctx.restore();
          break;
        }
      }
    }
  };

  function explode(sys, x, y, color) {
    var low = lowQ();
    var n = low ? 26 : 46;
    var alt = pick(FIRE);
    for (var i = 0; i < n; i++) {
      var a = (TWO_PI * i) / n + rand(-0.08, 0.08);
      var sp = rand(180, 360);
      var q = sys.add("ember", x, y, Math.cos(a) * sp, Math.sin(a) * sp, rand(0.9, 1.4), rand(2.2, 3.4), i % 4 === 0 ? alt : color, 260, 1.9);
      if (!q) break;
    }
    sys.add("glow", x, y, 0, 0, 0.35, 90, "#fff", 0, 0);
    sys.add("ring", x, y, 0, 0, 0.5, 90, color, 0, 0);
    // Glitter crackle that lingers after the burst.
    for (var j = 0; j < (low ? 6 : 14); j++) {
      var g = sys.add("glint", x + rand(-70, 70), y + rand(-70, 70), rand(-20, 20), rand(10, 50), rand(0.5, 0.9), rand(8, 14), "#fff", 60, 0);
      if (g) g.delay = rand(0.25, 0.7);
    }
  }

  /* ---------------- Runner ---------------- */

  function Layer(canvas, capacity) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.sys = new System(capacity);
    this.raf = 0;
    this.last = 0;
    this.w = 0; this.h = 0; this.dpr = 1;
    this.onIdle = null;
    this.keepAlive = null;
    this.maxDpr = 2;     // pixel density cap
    this.minFrameMs = 0; // > 0: frame cap (e.g. 1000 / 30)
    // A full-screen canvas costs GPU blending on every screen update even when it is empty, so a
    // sleeping layer is hidden (visibility keeps its size, which UiFx.at() and resize() read).
    canvas.style.visibility = "hidden";
    var self = this;
    this._frame = function (now) { self.frame(now); };
  }

  Layer.prototype.resize = function () {
    var r = this.canvas.getBoundingClientRect();
    var dpr = Math.min(lowQ() ? 1 : this.maxDpr, window.devicePixelRatio || 1);
    var w = Math.max(1, Math.round(r.width)), h = Math.max(1, Math.round(r.height));
    if (w !== this.w || h !== this.h || dpr !== this.dpr) {
      this.w = w; this.h = h; this.dpr = dpr;
      this.canvas.width = Math.round(w * dpr);
      this.canvas.height = Math.round(h * dpr);
    }
  };

  Layer.prototype.wake = function () {
    this.canvas.style.visibility = "";
    if (this.raf) return;
    this.resize();
    this.last = performance.now();
    this.raf = requestAnimationFrame(this._frame);
  };

  Layer.prototype.frame = function (now) {
    if (this.minFrameMs && now - this.last < this.minFrameMs - 2) {
      this.raf = requestAnimationFrame(this._frame);
      return;
    }
    var dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    if (this.keepAlive) this.keepAlive(dt);
    this.sys.update(dt);
    var ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.w, this.h);
    this.sys.draw(ctx);
    if (this.sys.n > 0 || this.keepAlive) {
      this.raf = requestAnimationFrame(this._frame);
    } else {
      this.raf = 0;
      ctx.clearRect(0, 0, this.w, this.h);
      this.canvas.style.visibility = "hidden";
    }
  };

  Layer.prototype.clear = function () {
    this.sys.n = 0;
    this.keepAlive = null;
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.ctx.setTransform(1, 0, 0, 1, 0, 0);
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    this.canvas.style.visibility = "hidden";
  };

  /* ---------------- Public API ---------------- */

  var main = null;
  var back = null; // confetti layer drawn behind cards (falls back to main)

  function confettiPiece(sys, x, y, vx, vy) {
    var c = pick(CONFETTI);
    var q = sys.add("confetti", x, y, vx, vy, rand(3.2, 4.6), Math.random() < 0.25 ? rand(3.5, 5) : rand(8, 12), c, 420, 1.6);
    if (q) {
      q.c2 = c === "#FFFFFF" ? "#D8DCF5" : shade(c, 0.68);
      q.vr = rand(-4, 4);
    }
    return q;
  }

  var UiFx = {
    init: function (canvas, backCanvas) {
      main = new Layer(canvas, 700);
      back = backCanvas ? new Layer(backCanvas, 500) : main;
      // Phones (often 120 Hz): confetti / fireworks / star bursts are full-screen layers; at most
      // 60 fps and pixel density 1.5 keeps the win screen smooth (fast particles look the same).
      if (root.matchMedia && root.matchMedia("(pointer: coarse)").matches) {
        main.maxDpr = back.maxDpr = 1.5;
        main.minFrameMs = back.minFrameMs = 1000 / 60;
      }
      window.addEventListener("resize", function () {
        if (main.raf) main.resize();
        if (back.raf) back.resize();
      });
    },

    at: function (el) {
      var r = el.getBoundingClientRect();
      var c = main ? main.canvas.getBoundingClientRect() : { left: 0, top: 0 };
      return { x: r.left - c.left + r.width / 2, y: r.top - c.top + r.height / 2 };
    },

    confettiCannons: function () {
      if (!back) return;
      back.resize();
      var W = back.w, H = back.h;
      var per = lowQ() ? 40 : 70;
      for (var side = 0; side < 2; side++) {
        var x = side ? W + 10 : -10;
        for (var i = 0; i < per; i++) {
          var ang = side ? rand(-2.05, -1.65) : rand(-1.5, -1.1);
          var sp = rand(H * 0.9, H * 1.55);
          var q = confettiPiece(back.sys, x, H * 0.82, Math.cos(ang) * sp, Math.sin(ang) * sp);
          if (q) q.delay = rand(0, 0.12);
        }
      }
      back.wake();
    },

    confettiRain: function (count) {
      if (!back) return;
      back.resize();
      for (var i = 0; i < (count || 60); i++) {
        var q = confettiPiece(back.sys, rand(0, back.w), rand(-back.h * 0.5, -20), rand(-30, 30), rand(60, 160));
        if (q) { q.g = 120; q.drag = 0.6; q.life = q.max = rand(4.5, 6.5); }
      }
      back.wake();
    },

    sparkles: function (x, y, opts) {
      if (!main) return;
      opts = opts || {};
      var n = opts.count || 10, r = opts.radius || 60;
      for (var i = 0; i < n; i++) {
        var a = Math.random() * TWO_PI, d = Math.sqrt(Math.random()) * r;
        var q = main.sys.add("glint", x + Math.cos(a) * d, y + Math.sin(a) * d, Math.cos(a) * 20, Math.sin(a) * 20 - 10, rand(0.45, 0.9), rand(8, opts.size || 16), "#fff", 0, 0);
        if (q && opts.stagger) q.delay = rand(0, opts.stagger);
      }
      main.wake();
    },

    starBurst: function (x, y, scale) {
      if (!main) return;
      var s = scale || 1;
      var low = lowQ(), ns = low ? 7 : 10;
      main.sys.add("glow", x, y, 0, 0, 0.3, 64 * s, "#fff", 0, 0);
      main.sys.add("ring", x, y, 0, 0, 0.45, 70 * s, "#FFD23F", 0, 0);
      for (var i = 0; i < ns; i++) {
        var a = (TWO_PI * i) / ns + rand(-0.2, 0.2), sp = rand(220, 420) * s;
        main.sys.add("star", x, y, Math.cos(a) * sp, Math.sin(a) * sp, rand(0.55, 0.85), rand(6, 10) * s, i % 3 ? "#FFD23F" : "#FFF2A8", 500, 2.6);
      }
      for (var j = 0; j < (low ? 4 : 8); j++) {
        var b = Math.random() * TWO_PI, v = rand(80, 200) * s;
        main.sys.add("glint", x, y, Math.cos(b) * v, Math.sin(b) * v, rand(0.45, 0.7), rand(7, 13) * s, "#fff", 0, 2.5);
      }
      main.wake();
    },

    /* Button press: shock ring + glow + upward glints. */
    pop: function (x, y, color) {
      if (!main) return;
      main.sys.add("glow", x, y, 0, 0, 0.28, 70, "#fff", 0, 0);
      main.sys.add("ring", x, y, 0, 0, 0.45, 90, color || "#FF8A8A", 0, 0);
      main.sys.add("ring", x, y, 0, 0, 0.6, 130, "#FFFFFF", 0, 0);
      for (var i = 0; i < 12; i++) {
        var a = rand(-Math.PI * 0.95, -Math.PI * 0.05), sp = rand(180, 360);
        main.sys.add("glint", x, y, Math.cos(a) * sp, Math.sin(a) * sp, rand(0.4, 0.7), rand(7, 12), "#fff", 300, 2.2);
      }
      main.wake();
    },

    coinBurst: function (x, y, count) {
      if (!main) return;
      for (var i = 0; i < (count || 8); i++) {
        var a = rand(-Math.PI * 0.9, -Math.PI * 0.1), sp = rand(200, 380);
        main.sys.add("coin", x, y, Math.cos(a) * sp, Math.sin(a) * sp, rand(0.7, 1), rand(10, 14), "#fff", 900, 1.2);
      }
      UiFx.sparkles(x, y, { count: 6, radius: 30 });
    },

    fireworks: function (durationMs) {
      if (!main) return;
      main.resize();
      var W = main.w, H = main.h;
      // low tier: about half the rockets over the same time
      var gap = lowQ() ? 0.55 : 0.3;
      var shots = Math.max(3, Math.round((durationMs || 2200) / (lowQ() ? 600 : 330)));
      for (var i = 0; i < shots; i++) {
        var tx = W * rand(0.15, 0.85), ty = H * rand(0.14, 0.42);
        var vy = -Math.sqrt(2 * 520 * (H + 10 - ty));
        var q = main.sys.add("rocket", tx + rand(-30, 30), H + 10, rand(-25, 25), vy, 3, 3, pick(FIRE), 520, 0);
        if (q) q.delay = i * gap + rand(0, 0.12);
      }
      main.wake();
    },

    clear: function () {
      if (main) main.clear();
      if (back && back !== main) back.clear();
    },

    /* Slow ambient glints + soft bokeh on its own canvas (sits behind UI). */
    /* Embedded ambient glints: no canvas of their own. The owner calls draw(ctx, dt, w, h) at the end of
       its own frame (home props canvas), which saves a whole full-screen layer on the home screen. */
    ambientInto: function () {
      var sys = new System(120), acc = 0, on = false;
      return {
        start: function () { on = true; },
        stop: function () { on = false; sys.n = 0; acc = 0; },
        draw: function (ctx, dt, w, h) {
          if (!on) return;
          if (!sys.n) for (var i = 0; i < 6; i++) sys.add("glint", rand(0, w), rand(0, h * 0.8), rand(-6, 6), rand(-14, -4), rand(1.2, 2.2), rand(6, 13), "#fff", 0, 0);
          acc += dt;
          while (acc > 0.16) {
            acc -= 0.16;
            if (Math.random() < 0.55) sys.add("glint", rand(0, w), rand(0, h * 0.8), rand(-6, 6), rand(-14, -4), rand(1.2, 2.2), rand(6, 13), "#fff", 0, 0);
            else sys.add("bokeh", rand(0, w), rand(h * 0.2, h), rand(-8, 8), rand(-26, -12), rand(4, 7), rand(14, 34), "#fff", 0, 0);
          }
          sys.update(dt);
          sys.draw(ctx);
        }
      };
    },

    ambient: function (canvas) {
      var layer = new Layer(canvas, 120);
      var acc = 0;
      // Phones (often 120 Hz): slow soft glints look the same at 30 fps and pixel density 1.5,
      // for a fraction of the GPU work (this layer runs the whole time the home screen is open).
      if (root.matchMedia && root.matchMedia("(pointer: coarse)").matches) {
        layer.maxDpr = 1.5;
        layer.minFrameMs = 1000 / 30;
      }
      return {
        start: function () {
          layer.resize();
          layer.keepAlive = function (dt) {
            if (!layer.w) layer.resize();
            acc += dt;
            while (acc > 0.16) {
              acc -= 0.16;
              if (Math.random() < 0.55) {
                layer.sys.add("glint", rand(0, layer.w), rand(0, layer.h * 0.8), rand(-6, 6), rand(-14, -4), rand(1.2, 2.2), rand(6, 13), "#fff", 0, 0);
              } else {
                layer.sys.add("bokeh", rand(0, layer.w), rand(layer.h * 0.2, layer.h), rand(-8, 8), rand(-26, -12), rand(4, 7), rand(14, 34), "#fff", 0, 0);
              }
            }
          };
          layer.wake();
        },
        stop: function () { layer.clear(); }
      };
    }
  };

  root.UiFx = UiFx;
})(typeof window !== "undefined" ? window : globalThis);
