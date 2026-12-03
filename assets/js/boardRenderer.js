/*
 * Board renderer — draws the whole Rope Drop board on one canvas.
 *
 * The world (boardConfig.world, 1000 x 1500 units) is scaled to fit between
 * the HUD and the DROP button. Background, pegboard and peg holes are cached
 * offscreen; everything that moves is drawn each frame from the scene object
 * the game controller maintains (see ropeDropGame.js).
 */
(function (root) {
  "use strict";

  var RG = root.RopeGeometry;
  var LL = root.LevelLayout;
  var OS = root.ObjectSprites;
  var TWO_PI = Math.PI * 2;

  var OBSTACLE_STYLE = {
    bumper: { fill: "#FFFFFF", ring: "#FFB300", dark: "#2A1470" },
    ramp: { fill: "#B9C8FF", dark: "#2A1470" },
    mover: { fill: "#7FE3F0", dark: "#1F5FAF" },
    spinner: { fill: "#CBC4F2", dark: "#4E3FA0" },
    conveyor: { fill: "#5A5F7A", dark: "#2A1470", tread: "#FFD23F" },
    spring: { fill: "#FF5FA2", dark: "#2A1470", coil: "#B9C8FF" },
    fan: { fill: "#E9F7FF", dark: "#2A1470", blade: "#4FC3FF" },
    lift: { fill: "#9BE8B0", dark: "#1F7A4A" },
    pendulum: { fill: "#FFB86B", dark: "#2A1470", bob: "#FF6A3D" },
    door: { fill: "#E8B27A", dark: "#5A3214", hinge: "#FFD23F" },
  };

  var INK = "#2A1470";

  // Deterministic 0..1 sequence so the cached sky looks the same every rebuild.
  function seeded(seed) {
    var x = seed || 1;
    return function () {
      x = (x * 16807) % 2147483647;
      return (x - 1) / 2147483646;
    };
  }

  function glintPath(ctx, x, y, r) {
    ctx.beginPath();
    ctx.moveTo(x, y - r);
    ctx.quadraticCurveTo(x + r * 0.15, y - r * 0.15, x + r, y);
    ctx.quadraticCurveTo(x + r * 0.15, y + r * 0.15, x, y + r);
    ctx.quadraticCurveTo(x - r * 0.15, y + r * 0.15, x - r, y);
    ctx.quadraticCurveTo(x - r * 0.15, y - r * 0.15, x, y - r);
    ctx.closePath();
  }

  function roundRectPath(ctx, x, y, w, h, r, keepPath) {
    r = Math.min(r, w / 2, h / 2);
    if (!keepPath) ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function BoardRenderer(canvas, cfg) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.board = cfg.board;
    this.visuals = cfg.visuals;
    this.phys = cfg.phys;
    this.cssW = 1; this.cssH = 1; this.dpr = 1;
    this.scale = 1; this.ox = 0; this.oy = 0;
    this.left = 0; this.top = 0;
    this.layout = null;
    this.theme = this.visuals.themes[0];
    this.cache = document.createElement("canvas");
    this.cacheDirty = true;
    this.shakeAmp = 0; this.shakeT = 0; this.shakeX = 0; this.shakeY = 0;
    this._shape = {};
    this._pose = {};
    this._pt = {};
  }

  BoardRenderer.prototype.resize = function (cssW, cssH, reserveTop, reserveBottom) {
    var dpr = Math.min(root.devicePixelRatio || 1, this.visuals.maxDevicePixelRatio || 2);
    this.cssW = Math.max(1, cssW);
    this.cssH = Math.max(1, cssH);
    this.dpr = dpr;
    this.canvas.width = Math.round(this.cssW * dpr);
    this.canvas.height = Math.round(this.cssH * dpr);
    var W = this.board.world.width, H = this.board.world.height;
    var availH = Math.max(1, this.cssH - reserveTop - reserveBottom);
    this.scale = Math.min(this.cssW / W, availH / H);
    this.ox = (this.cssW - W * this.scale) / 2;
    this.oy = reserveTop + Math.max(0, (availH - H * this.scale) / 2);
    var rect = this.canvas.getBoundingClientRect();
    this.left = rect.left; this.top = rect.top;
    this.cacheDirty = true;
  };

  BoardRenderer.prototype.refreshRect = function () {
    var rect = this.canvas.getBoundingClientRect();
    this.left = rect.left; this.top = rect.top;
  };

  BoardRenderer.prototype.setLayout = function (layout) {
    this.layout = layout;
    this.theme = this.visuals.themes[layout.theme] || this.visuals.themes[0];
    this.cacheDirty = true;
  };

  BoardRenderer.prototype.clientToWorld = function (cx, cy, out) {
    out = out || {};
    out.x = (cx - this.left - this.ox) / this.scale;
    out.y = (cy - this.top - this.oy) / this.scale;
    return out;
  };

  BoardRenderer.prototype.worldToClient = function (x, y, out) {
    out = out || {};
    out.x = this.left + this.ox + x * this.scale;
    out.y = this.top + this.oy + y * this.scale;
    return out;
  };

  BoardRenderer.prototype.shake = function (amount) {
    this.shakeAmp = Math.min(this.visuals.shakeMax, Math.max(this.shakeAmp, amount));
  };

  // ---------- Static cache ----------

  BoardRenderer.prototype._buildCache = function () {
    var c = this.cache;
    c.width = this.canvas.width;
    c.height = this.canvas.height;
    var ctx = c.getContext("2d");
    var th = this.theme, w = this.cssW, h = this.cssH, s = this.scale;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    // transparentSky: the page draws an animated sky + scenery behind the canvas.
    var paintSky = !this.visuals.transparentSky;
    if (paintSky) {
    var g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, th.top);
    g.addColorStop(1, th.bottom);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    // Sky glow + soft light rays from above the board (same language as the home screen).
    var R = Math.max(w, h) * 0.9;
    var gx = w / 2, gyy = h * 0.16;
    var glow = ctx.createRadialGradient(gx, gyy, 0, gx, gyy, R * 0.7);
    glow.addColorStop(0, "rgba(170, 210, 255, 0.55)");
    glow.addColorStop(1, "rgba(170, 210, 255, 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);
    var rays = ctx.createRadialGradient(gx, gyy, 0, gx, gyy, R * 0.75);
    rays.addColorStop(0, "rgba(255, 255, 255, 0.16)");
    rays.addColorStop(1, "rgba(255, 255, 255, 0)");
    ctx.fillStyle = rays;
    for (var k = 0; k < 18; k++) {
      var a0 = (k / 18) * TWO_PI, a1 = a0 + TWO_PI / 46;
      ctx.beginPath();
      ctx.moveTo(gx, gyy);
      ctx.arc(gx, gyy, R, a0, a1);
      ctx.closePath();
      ctx.fill();
    }

    var floorScreen = this.oy + this.board.floorY * s;
    // Clouds resting just above the floor.
    ctx.fillStyle = "rgba(255, 255, 255, 0.09)";
    [[0.08, 0.9, 0.2], [0.3, 1.0, 0.16], [0.55, 0.93, 0.22], [0.82, 0.98, 0.18], [1.0, 0.9, 0.2]].forEach(function (c) {
      ctx.beginPath();
      ctx.ellipse(c[0] * w, floorScreen - 6 - c[2] * w * 0.25 * (1 - c[1] + 0.6), c[2] * w, c[2] * w * 0.55, 0, 0, TWO_PI);
      ctx.fill();
    });

    // Twinkle stars.
    var rnd = seeded(7 + (this.layout ? this.layout.theme || 0 : 0) * 131);
    for (var st = 0; st < 26; st++) {
      var sx = rnd() * w, sy = rnd() * floorScreen * 0.95, sr = 1.6 + rnd() * 3.4;
      ctx.globalAlpha = 0.25 + rnd() * 0.45;
      ctx.fillStyle = "#FFFFFF";
      if (sr > 3.6) glintPath(ctx, sx, sy, sr * 1.6);
      else { ctx.beginPath(); ctx.arc(sx, sy, sr * 0.6, 0, TWO_PI); }
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    }

    ctx.translate(this.ox, this.oy);
    ctx.scale(s, s);
    var left = -this.ox / s - 20, right = (w - this.ox) / s + 20, bottom = (h - this.oy) / s + 20;
    var fy = this.board.floorY;

    // Floor: solid stage with a glossy lip.
    ctx.fillStyle = th.ground;
    ctx.fillRect(left, fy, right - left, bottom - fy);
    var lip = ctx.createLinearGradient(0, fy, 0, fy + 40);
    lip.addColorStop(0, "rgba(255, 255, 255, 0.16)");
    lip.addColorStop(1, "rgba(255, 255, 255, 0)");
    ctx.fillStyle = lip;
    ctx.fillRect(left, fy, right - left, 40);
    ctx.fillStyle = th.groundDark;
    ctx.fillRect(left, fy - 3, right - left, 6);

    if (!this.layout) return;
    var p = this.layout.panel;
    var base = th.panelBase || "#7C6CD0";
    var rim = OS.mix(base, "#1E0E5C", 0.55);
    var e = 10;
    // Soft shadow + solid 3D base + indigo rim + white face (matches the menu cards).
    ctx.save();
    ctx.shadowColor = "rgba(10, 0, 60, 0.4)";
    ctx.shadowBlur = 40 * s * this.dpr;
    ctx.shadowOffsetY = 20 * s * this.dpr;
    roundRectPath(ctx, p.x - e, p.y - e + 18, p.w + e * 2, p.h + e * 2, p.radius + e);
    ctx.fillStyle = OS.mix(base, "#1E0E5C", 0.3);
    ctx.fill();
    ctx.restore();
    roundRectPath(ctx, p.x - e, p.y - e, p.w + e * 2, p.h + e * 2, p.radius + e);
    ctx.fillStyle = rim;
    ctx.fill();
    roundRectPath(ctx, p.x, p.y, p.w, p.h, p.radius);
    var pf = ctx.createLinearGradient(0, p.y, 0, p.y + p.h);
    pf.addColorStop(0, "#FFFFFF");
    pf.addColorStop(1, "#ECE8FF");
    ctx.fillStyle = pf;
    ctx.fill();
    ctx.save();
    ctx.clip();
    ctx.fillStyle = "rgba(90, 70, 200, 0.07)";
    ctx.fillRect(p.x, p.y + p.h - 18, p.w, 18);
    ctx.restore();
    roundRectPath(ctx, p.x + 5, p.y + 5, p.w - 10, p.h - 10, p.radius - 5);
    ctx.lineWidth = 4;
    ctx.strokeStyle = "rgba(255, 255, 255, 0.9)";
    ctx.stroke();
    // Corner screws.
    var inset = Math.min(30, p.radius);
    [[p.x + inset, p.y + inset], [p.x + p.w - inset, p.y + inset], [p.x + inset, p.y + p.h - inset], [p.x + p.w - inset, p.y + p.h - inset]].forEach(function (c) {
      ctx.fillStyle = th.peg;
      ctx.beginPath(); ctx.arc(c[0], c[1], 8, 0, TWO_PI); ctx.fill();
      ctx.strokeStyle = "rgba(42, 20, 112, 0.35)";
      ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(c[0] - 4, c[1] - 4); ctx.lineTo(c[0] + 4, c[1] + 4); ctx.stroke();
    });

    var hr = this.board.pegs.holeRadius;
    var self = this;
    this.layout.pegs.forEach(function (peg) {
      self._drawHole(ctx, peg.x, peg.y, hr);
    });
  };

  BoardRenderer.prototype._drawHole = function (ctx, x, y, r) {
    var th = this.theme;
    // Bevel: light lip below, faint shade above, then a recessed socket.
    ctx.fillStyle = "#FFFFFF";
    ctx.beginPath(); ctx.arc(x, y + 3, r + 4, 0, TWO_PI); ctx.fill();
    ctx.fillStyle = "rgba(90, 70, 200, 0.12)";
    ctx.beginPath(); ctx.arc(x, y - 1.5, r + 3, 0, TWO_PI); ctx.fill();
    var g = ctx.createRadialGradient(x, y - r * 0.55, r * 0.15, x, y, r);
    g.addColorStop(0, OS.mix(th.peg, INK, 0.5));
    g.addColorStop(1, th.peg);
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, r, 0, TWO_PI); ctx.fill();
    ctx.strokeStyle = "rgba(42, 20, 112, 0.28)";
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(x, y, r - 1.5, Math.PI * 1.08, Math.PI * 1.92); ctx.stroke();
  };

  // ---------- Frame ----------

  BoardRenderer.prototype.render = function (scene, dtMs) {
    if (!this.layout) return;
    if (this.cacheDirty) { this._buildCache(); this.cacheDirty = false; }
    var dt = dtMs / 1000;
    this.shakeT += dt;
    this.shakeAmp *= Math.exp(-this.visuals.shakeDecay * dt);
    if (this.shakeAmp < 0.05) this.shakeAmp = 0;
    this.shakeX = Math.sin(this.shakeT * 71) * this.shakeAmp;
    this.shakeY = Math.cos(this.shakeT * 59) * this.shakeAmp;

    var ctx = this.ctx, s = this.scale, dpr = this.dpr;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (this.visuals.transparentSky) {
      ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    } else {
      ctx.fillStyle = this.theme.bottom;
      ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    }
    ctx.drawImage(this.cache, Math.round(this.shakeX * s * dpr), Math.round(this.shakeY * s * dpr));
    ctx.setTransform(dpr * s, 0, 0, dpr * s, dpr * (this.ox + this.shakeX * s), dpr * (this.oy + this.shakeY * s));

    this._drawObstacles(scene);
    this._drawBasketsBack(scene);
    if (scene.showGuides) {
      this._drawSafeLines(scene);
      this._drawGuides(scene);
    }
    this._drawPegHighlights(scene);
    this._drawRopes(scene);
    this._drawBalloons(scene);
    this._drawAnchors(scene);
    this._drawObjects(scene);
    this._drawBasketsFront(scene);
    if (scene.showGuides) this._drawTimingBar(scene);
    this._drawCrossings(scene);
    this._drawKnots(scene);
    if (scene.fx) scene.fx.draw(ctx);
    if (scene.spotlight) this._drawSpotlight(scene.spotlight);
    if (scene.newTag) this._drawNewTag(scene.newTag);
    if (scene.coach) this._drawCoach(scene.coach);
    if (scene.hand) scene.hand.draw(ctx);
  };

  // ---------- Obstacles ----------

  BoardRenderer.prototype._capsule = function (ax, ay, bx, by, r, fill, dark, stripes) {
    var ctx = this.ctx;
    ctx.lineCap = "round";
    ctx.strokeStyle = "rgba(70, 40, 100, 0.14)";
    ctx.lineWidth = r * 2 + 6;
    ctx.beginPath(); ctx.moveTo(ax + 4, ay + 9); ctx.lineTo(bx + 4, by + 9); ctx.stroke();
    ctx.strokeStyle = dark;
    ctx.lineWidth = r * 2 + 7;
    ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
    ctx.strokeStyle = fill;
    ctx.lineWidth = r * 2 - 1;
    ctx.stroke();
    if (stripes) {
      ctx.save();
      ctx.setLineDash([10, 12]);
      ctx.lineCap = "butt";
      ctx.strokeStyle = "rgba(255,255,255,0.55)";
      ctx.lineWidth = r * 2 - 6;
      ctx.stroke();
      ctx.restore();
    }
    ctx.strokeStyle = "rgba(255,255,255,0.6)";
    ctx.lineWidth = r * 0.5;
    var nx = 0, ny = -r * 0.45;
    ctx.beginPath(); ctx.moveTo(ax + nx, ay + ny); ctx.lineTo(bx + nx, by + ny); ctx.stroke();
  };

  BoardRenderer.prototype._drawObstacles = function (scene) {
    var layout = this.layout, ctx = this.ctx;
    var t = scene.obstacleT || 0;
    var flash = scene.obstacleFlash;
    for (var i = 0; i < layout.obstacles.length; i++) {
      var ob = layout.obstacles[i];
      var st = OBSTACLE_STYLE[ob.kind];
      var pose = LL.obstaclePose(ob, t, this._pose);
      var f = flash ? flash[i] : 0;
      if (ob.kind === "bumper") {
        var r = ob.r * (1 + f * 0.25);
        ctx.fillStyle = "rgba(70,40,100,0.14)";
        ctx.beginPath(); ctx.arc(ob.x + 4, ob.y + 9, r + 6, 0, TWO_PI); ctx.fill();
        ctx.fillStyle = st.dark;
        ctx.beginPath(); ctx.arc(ob.x, ob.y, r + 6, 0, TWO_PI); ctx.fill();
        ctx.fillStyle = f > 0.05 ? OS.mix(st.ring, "#FFFFFF", f) : st.ring;
        ctx.beginPath(); ctx.arc(ob.x, ob.y, r + 1, 0, TWO_PI); ctx.fill();
        ctx.fillStyle = st.fill;
        ctx.beginPath(); ctx.arc(ob.x, ob.y, r * 0.58, 0, TWO_PI); ctx.fill();
        ctx.save();
        ctx.translate(ob.x, ob.y);
        ctx.rotate(t * 2);
        ctx.fillStyle = st.ring;
        root.FxParticles.star(ctx, r * 0.4);
        ctx.fill();
        ctx.restore();
      } else if (ob.kind === "ramp") {
        this._capsule(ob.ax, ob.ay, ob.bx, ob.by, ob.r, st.fill, st.dark, true);
      } else if (ob.kind === "mover") {
        if (scene.showGuides) {
          ctx.save();
          ctx.globalAlpha = 0.45;
          ctx.strokeStyle = st.dark;
          ctx.lineWidth = 5;
          ctx.setLineDash([4, 14]);
          ctx.lineCap = "round";
          ctx.beginPath(); ctx.moveTo(ob.cx - ob.amp - ob.hl, ob.y); ctx.lineTo(ob.cx + ob.amp + ob.hl, ob.y); ctx.stroke();
          ctx.setLineDash([]);
          ctx.fillStyle = st.dark;
          this._arrow(ob.cx - ob.amp - ob.hl - 14, ob.y, -1);
          this._arrow(ob.cx + ob.amp + ob.hl + 14, ob.y, 1);
          ctx.restore();
        }
        this._capsule(pose.ax, pose.ay, pose.bx, pose.by, ob.r, st.fill, st.dark, true);
      } else if (ob.kind === "portal") {
        this._drawPortal(ob.x, ob.y, ob.r, scene.time, "#FFB300", "#FF6A1A", 1);
        this._drawPortal(ob.tx, ob.ty, ob.r * 0.92, scene.time, "#4FC3FF", "#1F5FAF", -1);
        if (scene.showGuides) {
          ctx.save();
          ctx.globalAlpha = 0.5;
          ctx.strokeStyle = "#FFFFFF";
          ctx.lineWidth = 4;
          ctx.setLineDash([2, 14]);
          ctx.lineCap = "round";
          ctx.lineDashOffset = -scene.time * 30;
          ctx.beginPath();
          ctx.moveTo(ob.x, ob.y);
          ctx.quadraticCurveTo((ob.x + ob.tx) / 2, Math.min(ob.y, ob.ty) - 90, ob.tx, ob.ty);
          ctx.stroke();
          ctx.restore();
        }
      } else if (ob.kind === "bubble") {
        if (!(scene.bubblePopped && scene.bubblePopped[i])) {
          var ride = scene.bubbleRide ? scene.bubbleRide[i] : undefined;
          var rider = ride !== undefined && scene.objects ? scene.objects[ride] : null;
          if (rider) this._drawBubble(rider.x, rider.y, rider.r + 16, scene.time, i);
          else this._drawBubble(ob.x, ob.y + Math.sin(scene.time * 2 + i) * 6, ob.r, scene.time, i);
        }
      } else if (ob.kind === "lift") {
        if (scene.showGuides) {
          ctx.save();
          ctx.globalAlpha = 0.45;
          ctx.strokeStyle = st.dark;
          ctx.lineWidth = 5;
          ctx.setLineDash([4, 14]);
          ctx.lineCap = "round";
          ctx.beginPath(); ctx.moveTo(ob.cx, ob.y - ob.amp - 18); ctx.lineTo(ob.cx, ob.y + ob.amp + 18); ctx.stroke();
          ctx.restore();
        }
        this._capsule(pose.ax, pose.ay, pose.bx, pose.by, ob.r, st.fill, st.dark, true);
        ctx.save();
        ctx.fillStyle = st.dark;
        ctx.translate(ob.cx, pose.ay);
        ctx.rotate(-Math.PI / 2); this._arrow(0, -ob.r - 16, 1);
        ctx.restore();
      } else if (ob.kind === "pendulum") {
        this._drawPendulum(ob, pose, st, scene);
      } else if (ob.kind === "door") {
        this._drawDoor(ob, pose, st);
      } else if (ob.kind === "conveyor") {
        this._drawConveyor(ob, st, scene.time);
      } else if (ob.kind === "spring") {
        this._drawSpring(ob, st, f);
      } else if (ob.kind === "fan") {
        this._drawFan(ob, st, scene.time);
      } else if (ob.kind === "gate") {
        this._drawGate(ob, scene.time);
      } else if (ob.kind === "gem") {
        if (!(scene.gemTaken && scene.gemTaken[i])) this._drawGem(ob.x, ob.y, ob.r, scene.time, i);
      } else if (ob.kind === "spinner") {
        if (scene.showGuides) {
          ctx.save();
          ctx.globalAlpha = 0.35;
          ctx.strokeStyle = st.dark;
          ctx.lineWidth = 4;
          ctx.setLineDash([3, 14]);
          ctx.lineCap = "round";
          ctx.beginPath(); ctx.arc(ob.x, ob.y, ob.hl + ob.r, 0, TWO_PI); ctx.stroke();
          ctx.restore();
        }
        this._capsule(pose.ax, pose.ay, pose.bx, pose.by, ob.r, st.fill, st.dark, true);
        ctx.fillStyle = st.dark;
        ctx.beginPath(); ctx.arc(ob.x, ob.y, 14, 0, TWO_PI); ctx.fill();
        ctx.fillStyle = "#FFFFFF";
        ctx.beginPath(); ctx.arc(ob.x, ob.y, 6, 0, TWO_PI); ctx.fill();
      }
    }
  };

  // Conveyor: dark belt with end rollers and yellow chevrons sliding in the belt direction.
  BoardRenderer.prototype._drawConveyor = function (ob, st, t) {
    var ctx = this.ctx, r = ob.r, x0 = ob.ax, x1 = ob.bx, y = ob.y;
    var dir = ob.speed >= 0 ? 1 : -1;
    this._capsule(x0, y, x1, y, r, st.fill, st.dark, false);
    ctx.save();
    ctx.beginPath();
    ctx.rect(x0, y - r, x1 - x0, r * 2);
    ctx.clip();
    ctx.strokeStyle = st.tread;
    ctx.lineWidth = 5;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    var gap = 34, off = ((t * Math.abs(ob.speed) * 0.25) % gap) * dir;
    for (var sx = x0 - gap * 2 + off; sx < x1 + gap * 2; sx += gap) {
      ctx.beginPath();
      ctx.moveTo(sx - dir * 6, y - r * 0.5);
      ctx.lineTo(sx + dir * 4, y);
      ctx.lineTo(sx - dir * 6, y + r * 0.5);
      ctx.stroke();
    }
    ctx.restore();
    [x0, x1].forEach(function (px) {
      ctx.fillStyle = "#FFFFFF";
      ctx.beginPath(); ctx.arc(px, y, r * 0.62, 0, TWO_PI); ctx.fill();
      ctx.lineWidth = 4; ctx.strokeStyle = st.dark; ctx.stroke();
      ctx.save();
      ctx.translate(px, y); ctx.rotate(t * dir * 6);
      ctx.beginPath(); ctx.moveTo(-r * 0.4, 0); ctx.lineTo(r * 0.4, 0); ctx.moveTo(0, -r * 0.4); ctx.lineTo(0, r * 0.4);
      ctx.stroke();
      ctx.restore();
    });
  };

  // Spring pad: pink pad on a zig-zag coil; f (0..1) = recent bounce flash.
  BoardRenderer.prototype._drawSpring = function (ob, st, f) {
    var ctx = this.ctx;
    // Drawn in the pad's local frame (x along the pad, y down from its face).
    ctx.save();
    ctx.translate(ob.x, ob.y);
    ctx.rotate(ob.angle || 0);
    ob = { x: 0, y: 0, hl: ob.hl, r: ob.r, ax: -ob.hl, bx: ob.hl };
    var x0 = ob.ax, x1 = ob.bx, y = 0;
    var lift = -f * 14, baseY = y + 46;
    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.fillStyle = "rgba(70,40,100,0.14)";
    ctx.beginPath(); ctx.ellipse(ob.x + 4, baseY + 10, ob.hl * 0.7, 9, 0, 0, TWO_PI); ctx.fill();
    // coils
    var coils = 4, cw = ob.hl * 0.55, top = y + lift + ob.r, h = baseY - top;
    ctx.strokeStyle = st.dark; ctx.lineWidth = 11;
    ctx.beginPath();
    for (var k = 0; k <= coils * 2; k++) {
      var px = ob.x + (k % 2 ? cw : -cw), py = top + (h * k) / (coils * 2);
      if (k === 0) ctx.moveTo(ob.x - cw, top); else ctx.lineTo(px, py);
    }
    ctx.stroke();
    ctx.strokeStyle = st.coil; ctx.lineWidth = 6; ctx.stroke();
    // base plate
    ctx.fillStyle = st.dark;
    roundRectPath(ctx, ob.x - ob.hl * 0.7, baseY - 6, ob.hl * 1.4, 14, 7);
    ctx.fill();
    ctx.restore();
    this._capsule(x0, y + lift, x1, y + lift, ob.r, f > 0.05 ? OS.mix(st.fill, "#FFFFFF", f) : st.fill, st.dark, false);
    ctx.save();
    ctx.globalAlpha = 0.9;
    ctx.beginPath();
    ctx.moveTo(ob.x, y + lift - ob.r - 34); ctx.lineTo(ob.x - 11, y + lift - ob.r - 20); ctx.lineTo(ob.x + 11, y + lift - ob.r - 20); ctx.closePath();
    ctx.fillStyle = st.fill; ctx.fill();
    ctx.lineWidth = 3; ctx.strokeStyle = st.dark; ctx.stroke();
    ctx.restore();
    ctx.restore();
  };

  // Soap bubble: translucent sphere with a rim and highlights.
  BoardRenderer.prototype._drawBubble = function (x, y, r, t, i) {
    var ctx = this.ctx;
    var wob = 1 + Math.sin(t * 5 + i) * 0.03;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(wob, 2 - wob);
    var g = ctx.createRadialGradient(-r * 0.3, -r * 0.3, r * 0.1, 0, 0, r);
    g.addColorStop(0, "rgba(255,255,255,0.10)");
    g.addColorStop(0.75, "rgba(190,230,255,0.22)");
    g.addColorStop(1, "rgba(255,190,240,0.55)");
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(0, 0, r, 0, TWO_PI); ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = "rgba(255,255,255,0.85)";
    ctx.stroke();
    ctx.lineCap = "round";
    ctx.lineWidth = 7;
    ctx.beginPath(); ctx.arc(0, 0, r * 0.72, Math.PI * 1.1, Math.PI * 1.45); ctx.stroke();
    ctx.fillStyle = "rgba(255,255,255,0.9)";
    ctx.beginPath(); ctx.arc(r * 0.45, -r * 0.5, 6, 0, TWO_PI); ctx.fill();
    ctx.restore();
  };

  // Pendulum: swing arc guide, rod, heavy bob, pivot bolt.
  BoardRenderer.prototype._drawPendulum = function (ob, pose, st, scene) {
    var ctx = this.ctx;
    if (scene.showGuides) {
      ctx.save();
      ctx.globalAlpha = 0.35;
      ctx.strokeStyle = st.dark;
      ctx.lineWidth = 4;
      ctx.setLineDash([3, 14]);
      ctx.lineCap = "round";
      ctx.beginPath(); ctx.arc(ob.x, ob.y, ob.len, Math.PI / 2 - ob.amp, Math.PI / 2 + ob.amp); ctx.stroke();
      ctx.restore();
    }
    this._capsule(pose.ax, pose.ay, pose.bx, pose.by, ob.r * 0.7, st.fill, st.dark, false);
    var br = ob.r + 8;
    ctx.save();
    ctx.fillStyle = "rgba(70,40,100,0.14)";
    ctx.beginPath(); ctx.arc(pose.bx + 4, pose.by + 9, br + 4, 0, TWO_PI); ctx.fill();
    ctx.fillStyle = st.dark;
    ctx.beginPath(); ctx.arc(pose.bx, pose.by, br + 4, 0, TWO_PI); ctx.fill();
    var g = ctx.createRadialGradient(pose.bx - br * 0.35, pose.by - br * 0.35, 2, pose.bx, pose.by, br);
    g.addColorStop(0, "#FFE1C2"); g.addColorStop(0.5, st.bob); g.addColorStop(1, "#C23A1A");
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(pose.bx, pose.by, br, 0, TWO_PI); ctx.fill();
    ctx.fillStyle = st.dark;
    ctx.beginPath(); ctx.arc(ob.x, ob.y, 13, 0, TWO_PI); ctx.fill();
    ctx.fillStyle = "#FFFFFF";
    ctx.beginPath(); ctx.arc(ob.x, ob.y, 5, 0, TWO_PI); ctx.fill();
    ctx.restore();
  };

  // Trapdoor: wooden plank on a hinge; a small lamp turns green while it is open.
  BoardRenderer.prototype._drawDoor = function (ob, pose, st) {
    var ctx = this.ctx;
    this._capsule(pose.ax, pose.ay, pose.bx, pose.by, ob.r, st.fill, st.dark, true);
    ctx.save();
    ctx.fillStyle = st.dark;
    ctx.beginPath(); ctx.arc(ob.x, ob.y, ob.r + 7, 0, TWO_PI); ctx.fill();
    ctx.fillStyle = st.hinge;
    ctx.beginPath(); ctx.arc(ob.x, ob.y, ob.r - 1, 0, TWO_PI); ctx.fill();
    var open = pose.openness || 0;
    var lx = ob.x - ob.side * 34, ly = ob.y - 4;
    ctx.fillStyle = st.dark;
    ctx.beginPath(); ctx.arc(lx, ly, 13, 0, TWO_PI); ctx.fill();
    ctx.fillStyle = open > 0.95 ? "#5BE37D" : open < 0.05 ? "#FF4D6D" : "#FFC21A";
    ctx.beginPath(); ctx.arc(lx, ly, 8, 0, TWO_PI); ctx.fill();
    ctx.restore();
  };

  // Fan: housing on the upwind side of the zone, spinning blades, drifting wind streaks.
  BoardRenderer.prototype._drawFan = function (ob, st, t) {
    var ctx = this.ctx, dir = ob.dir;
    var x0 = ob.x - ob.hw, x1 = ob.x + ob.hw, y0 = ob.y - ob.hh, y1 = ob.y + ob.hh;
    ctx.save();
    // zone tint
    ctx.globalAlpha = 0.16;
    ctx.fillStyle = st.blade;
    roundRectPath(ctx, x0, y0, x1 - x0, y1 - y0, 36);
    ctx.fill();
    // streaks
    ctx.globalAlpha = 0.7;
    ctx.strokeStyle = "#FFFFFF";
    ctx.lineCap = "round";
    ctx.lineWidth = 5;
    var span = x1 - x0;
    for (var k = 0; k < 6; k++) {
      var ph = (t * 0.9 + k * 0.37) % 1;
      var sy = y0 + ((k + 0.5) / 6) * (y1 - y0);
      var sx = dir > 0 ? x0 + ph * span : x1 - ph * span;
      ctx.globalAlpha = 0.75 * Math.sin(ph * Math.PI);
      ctx.beginPath(); ctx.moveTo(sx - dir * 36, sy); ctx.lineTo(sx, sy); ctx.stroke();
    }
    ctx.restore();
    // housing
    var hx = dir > 0 ? x0 - 14 : x1 + 14, hy = ob.y, R = Math.min(52, ob.hh * 0.6);
    ctx.save();
    ctx.fillStyle = "rgba(70,40,100,0.14)";
    ctx.beginPath(); ctx.arc(hx + 4, hy + 9, R + 8, 0, TWO_PI); ctx.fill();
    ctx.fillStyle = st.dark;
    ctx.beginPath(); ctx.arc(hx, hy, R + 8, 0, TWO_PI); ctx.fill();
    ctx.fillStyle = st.fill;
    ctx.beginPath(); ctx.arc(hx, hy, R, 0, TWO_PI); ctx.fill();
    ctx.translate(hx, hy);
    ctx.rotate(t * 14 * dir);
    ctx.fillStyle = st.blade;
    for (var b = 0; b < 3; b++) {
      ctx.rotate(TWO_PI / 3);
      ctx.beginPath(); ctx.ellipse(R * 0.45, 0, R * 0.48, R * 0.2, 0.35, 0, TWO_PI); ctx.fill();
    }
    ctx.fillStyle = st.dark;
    ctx.beginPath(); ctx.arc(0, 0, R * 0.2, 0, TWO_PI); ctx.fill();
    ctx.restore();
  };

  // Swirling ring: glow, rim, inner vortex arcs. dir = spin direction.
  BoardRenderer.prototype._drawPortal = function (x, y, r, t, main, dark, dir) {
    var ctx = this.ctx;
    ctx.save();
    var g = ctx.createRadialGradient(x, y, r * 0.2, x, y, r * 1.5);
    g.addColorStop(0, "rgba(255,255,255,0.0)");
    g.addColorStop(0.55, main);
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.globalAlpha = 0.35 + Math.sin(t * 4) * 0.08;
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, r * 1.5, 0, TWO_PI); ctx.fill();
    ctx.globalAlpha = 1;
    ctx.fillStyle = "#1E0E5C";
    ctx.beginPath(); ctx.arc(x, y, r, 0, TWO_PI); ctx.fill();
    var core = ctx.createRadialGradient(x, y, 0, x, y, r);
    core.addColorStop(0, "#FFFFFF");
    core.addColorStop(0.35, main);
    core.addColorStop(1, dark);
    ctx.fillStyle = core;
    ctx.beginPath(); ctx.arc(x, y, r - 7, 0, TWO_PI); ctx.fill();
    ctx.lineCap = "round";
    for (var k = 0; k < 3; k++) {
      var a0 = dir * t * 3 + k * (TWO_PI / 3);
      ctx.strokeStyle = "rgba(255,255,255," + (0.85 - k * 0.15) + ")";
      ctx.lineWidth = 6 - k;
      ctx.beginPath(); ctx.arc(x, y, r * (0.72 - k * 0.18), a0, a0 + 1.9); ctx.stroke();
    }
    ctx.strokeStyle = "#2A1470";
    ctx.lineWidth = 6;
    ctx.beginPath(); ctx.arc(x, y, r, 0, TWO_PI); ctx.stroke();
    ctx.strokeStyle = "rgba(255,255,255,0.7)";
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(x, y, r - 5, Math.PI * 1.1, Math.PI * 1.6); ctx.stroke();
    ctx.restore();
  };

  // Paint gate: shimmering colour band with posts at each end.
  BoardRenderer.prototype._drawGate = function (ob, t) {
    var ctx = this.ctx, p = this.visuals.palette[ob.color] || this.visuals.palette.yellow;
    var x0 = ob.x - ob.hw, x1 = ob.x + ob.hw, y = ob.y, h = 26;
    ctx.save();
    ctx.globalAlpha = 0.28 + Math.sin(t * 3) * 0.06;
    ctx.fillStyle = p.main;
    roundRectPath(ctx, x0, y - h * 1.6, x1 - x0, h * 3.2, h * 1.6);
    ctx.fill();
    ctx.globalAlpha = 0.85;
    var g = ctx.createLinearGradient(0, y - h / 2, 0, y + h / 2);
    g.addColorStop(0, p.light);
    g.addColorStop(0.5, p.main);
    g.addColorStop(1, p.dark);
    ctx.fillStyle = g;
    roundRectPath(ctx, x0, y - h / 2, x1 - x0, h, h / 2);
    ctx.fill();
    ctx.save();
    roundRectPath(ctx, x0, y - h / 2, x1 - x0, h, h / 2);
    ctx.clip();
    ctx.globalAlpha = 0.55;
    ctx.fillStyle = "#FFFFFF";
    var off = (t * 70) % 40;
    for (var sx = x0 - 40 + off; sx < x1 + 40; sx += 40) {
      ctx.beginPath(); ctx.moveTo(sx, y + h / 2); ctx.lineTo(sx + 14, y + h / 2); ctx.lineTo(sx + 30, y - h / 2); ctx.lineTo(sx + 16, y - h / 2); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
    ctx.globalAlpha = 1;
    ctx.lineWidth = 5;
    ctx.strokeStyle = "#2A1470";
    roundRectPath(ctx, x0, y - h / 2, x1 - x0, h, h / 2);
    ctx.stroke();
    [x0, x1].forEach(function (px) {
      ctx.fillStyle = "#FFFFFF";
      ctx.beginPath(); ctx.arc(px, y, 15, 0, TWO_PI); ctx.fill();
      ctx.lineWidth = 5; ctx.strokeStyle = "#2A1470"; ctx.stroke();
      ctx.fillStyle = p.main;
      ctx.beginPath(); ctx.arc(px, y, 7, 0, TWO_PI); ctx.fill();
    });
    // little paint drips under the band
    ctx.fillStyle = p.main;
    for (var d = 0; d < 3; d++) {
      var dx = x0 + (x1 - x0) * (0.25 + d * 0.25), ph = (t * 0.9 + d * 0.37) % 1;
      ctx.globalAlpha = 1 - ph;
      ctx.beginPath(); ctx.arc(dx, y + h / 2 + 6 + ph * 40, 5 - ph * 2, 0, TWO_PI); ctx.fill();
    }
    ctx.restore();
  };

  // Bonus gem: bobbing faceted crystal with a twinkle.
  BoardRenderer.prototype._drawGem = function (x, y, r, t, i) {
    var ctx = this.ctx;
    var by = y + Math.sin(t * 3 + i) * 6;
    ctx.save();
    var glow = ctx.createRadialGradient(x, by, 0, x, by, r * 2.2);
    glow.addColorStop(0, "rgba(160,230,255,0.55)");
    glow.addColorStop(1, "rgba(160,230,255,0)");
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(x, by, r * 2.2, 0, TWO_PI); ctx.fill();
    ctx.translate(x, by);
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(-r, -r * 0.3); ctx.lineTo(-r * 0.5, -r * 0.85); ctx.lineTo(r * 0.5, -r * 0.85); ctx.lineTo(r, -r * 0.3); ctx.lineTo(0, r);
    ctx.closePath();
    var g = ctx.createLinearGradient(0, -r, 0, r);
    g.addColorStop(0, "#C9F6FF");
    g.addColorStop(0.5, "#4FC3FF");
    g.addColorStop(1, "#7B45F0");
    ctx.fillStyle = g;
    ctx.fill();
    ctx.lineWidth = 5;
    ctx.strokeStyle = "#2A1470";
    ctx.stroke();
    ctx.strokeStyle = "rgba(255,255,255,0.75)";
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(-r * 0.5, -r * 0.3); ctx.lineTo(0, r * 0.75); ctx.lineTo(r * 0.5, -r * 0.3); ctx.moveTo(-r, -r * 0.3); ctx.lineTo(r, -r * 0.3); ctx.stroke();
    var tw = Math.max(0, Math.sin(t * 2.4 + i * 1.3));
    ctx.globalAlpha = tw;
    ctx.fillStyle = "#FFFFFF";
    ctx.beginPath();
    var sx = r * 0.45, sy = -r * 0.55, s = 9 * tw + 3;
    ctx.moveTo(sx, sy - s); ctx.lineTo(sx + 2, sy - 2); ctx.lineTo(sx + s, sy); ctx.lineTo(sx + 2, sy + 2); ctx.lineTo(sx, sy + s); ctx.lineTo(sx - 2, sy + 2); ctx.lineTo(sx - s, sy); ctx.lineTo(sx - 2, sy - 2);
    ctx.closePath(); ctx.fill();
    ctx.restore();
  };

  BoardRenderer.prototype._arrow = function (x, y, dir) {
    var ctx = this.ctx;
    ctx.beginPath();
    ctx.moveTo(x + dir * 12, y);
    ctx.lineTo(x - dir * 6, y - 12);
    ctx.lineTo(x - dir * 6, y + 12);
    ctx.closePath();
    ctx.fill();
  };

  // ---------- Baskets ----------

  BoardRenderer.prototype._basketTransform = function (b, vis) {
    var ctx = this.ctx;
    var sc = vis ? vis.scale : 1;
    var shake = vis && vis.shake > 0 ? Math.sin(vis.shake * 60) * 9 * vis.shake : 0;
    ctx.translate(b.x + shake, b.bottomY);
    ctx.scale(sc * (vis && vis.squash ? 1 + vis.squash : 1), sc * (vis && vis.squash ? 1 - vis.squash : 1));
    ctx.translate(-b.x, -b.bottomY);
  };

  BoardRenderer.prototype._drawBasketsBack = function (scene) {
    var ctx = this.ctx, pal = this.visuals.palette, wall = this.board.basket.wall;
    var layout = this.layout;
    for (var i = 0; i < layout.baskets.length; i++) {
      var b = layout.baskets[i];
      var vis = scene.baskets ? scene.baskets[i] : null;
      if (vis && vis.scale <= 0.01) continue;
      var p = pal[b.color];
      ctx.save();
      this._basketTransform(b, vis);
      if (vis && vis.glow > 0.02) {
        var gr = ctx.createRadialGradient(b.x, (b.rimY + b.bottomY) / 2, 20, b.x, (b.rimY + b.bottomY) / 2, 170);
        gr.addColorStop(0, "rgba(255,255,255," + (0.85 * vis.glow) + ")");
        gr.addColorStop(0.45, OS.mix(p.light, "#FFFFFF", 0.3));
        gr.addColorStop(1, "rgba(255,255,255,0)");
        ctx.globalAlpha = vis.glow;
        ctx.fillStyle = gr;
        ctx.beginPath(); ctx.arc(b.x, (b.rimY + b.bottomY) / 2, 170, 0, TWO_PI); ctx.fill();
        ctx.globalAlpha = 1;
      }
      var l = b.left + wall, r = b.right - wall, top = b.rimY, bot = b.bottomY;
      ctx.beginPath();
      ctx.moveTo(l - 4, top);
      ctx.lineTo(r + 4, top);
      ctx.lineTo(r, bot);
      ctx.quadraticCurveTo(r, bot + wall, r - wall, bot + wall);
      ctx.lineTo(l + wall, bot + wall);
      ctx.quadraticCurveTo(l, bot + wall, l, bot);
      ctx.closePath();
      ctx.fillStyle = OS.mix(p.light, "#FFFFFF", 0.35);
      ctx.fill();
      ctx.save();
      ctx.clip();
      ctx.strokeStyle = OS.mix(p.light, p.main, 0.35);
      ctx.lineWidth = 5;
      for (var yy = top + 22; yy < bot + wall; yy += 24) {
        ctx.beginPath(); ctx.moveTo(l - 10, yy); ctx.lineTo(r + 10, yy); ctx.stroke();
      }
      var g2 = ctx.createLinearGradient(0, top, 0, top + 50);
      g2.addColorStop(0, "rgba(60,30,80,0.18)");
      g2.addColorStop(1, "rgba(60,30,80,0)");
      ctx.fillStyle = g2;
      ctx.fillRect(l - 10, top, r - l + 20, 50);
      ctx.restore();
      ctx.restore();
    }
  };

  BoardRenderer.prototype._drawBasketsFront = function (scene) {
    var ctx = this.ctx, pal = this.visuals.palette, wall = this.board.basket.wall;
    var layout = this.layout;
    for (var i = 0; i < layout.baskets.length; i++) {
      var b = layout.baskets[i];
      var vis = scene.baskets ? scene.baskets[i] : null;
      if (vis && vis.scale <= 0.01) continue;
      var p = pal[b.color];
      ctx.save();
      this._basketTransform(b, vis);
      var l = b.left + wall, r = b.right - wall, top = b.rimY, bot = b.bottomY;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.beginPath();
      ctx.moveTo(l, top); ctx.lineTo(l, bot); ctx.lineTo(r, bot); ctx.lineTo(r, top);
      ctx.strokeStyle = p.dark;
      ctx.lineWidth = wall * 2 + 7;
      ctx.stroke();
      ctx.strokeStyle = p.main;
      ctx.lineWidth = wall * 2 - 1;
      ctx.stroke();
      ctx.strokeStyle = "rgba(255,255,255,0.55)";
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(l - 3, top + 4); ctx.lineTo(l - 3, bot - 6); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(r - 3, top + 4); ctx.lineTo(r - 3, bot - 6); ctx.stroke();
      ctx.fillStyle = p.light;
      ctx.beginPath(); ctx.arc(l, top, wall + 2, 0, TWO_PI); ctx.arc(r, top, wall + 2, 0, TWO_PI); ctx.fill();

      var ty = bot - 22;
      ctx.save();
      ctx.globalAlpha = 0.18;
      roundRectPath(ctx, b.x - 44, ty - 20, 88, 48, 24);
      ctx.fillStyle = "#3B2B45";
      ctx.fill();
      ctx.restore();
      roundRectPath(ctx, b.x - 44, ty - 26, 88, 48, 24);
      ctx.fillStyle = "#FFFFFF";
      ctx.fill();
      ctx.lineWidth = 5;
      ctx.strokeStyle = p.main;
      ctx.stroke();
      if (b.object) OS.draw(ctx, b.object, b.color, "idle", b.x, ty - 3, 21, 0, 1, 1);

      if (vis && vis.check > 0.01) {
        var cs = vis.check;
        var cy = top + 50;
        ctx.save();
        ctx.translate(b.x, cy);
        ctx.scale(cs, cs);
        ctx.fillStyle = "#FFFFFF";
        ctx.beginPath(); ctx.arc(0, 0, 30, 0, TWO_PI); ctx.fill();
        ctx.lineWidth = 5; ctx.strokeStyle = "#2FBF6A"; ctx.stroke();
        ctx.strokeStyle = "#2FBF6A";
        ctx.lineWidth = 8;
        ctx.beginPath(); ctx.moveTo(-13, 1); ctx.lineTo(-4, 11); ctx.lineTo(14, -10); ctx.stroke();
        ctx.restore();
      }
      ctx.restore();
    }
  };

  // ---------- Guides ----------

  BoardRenderer.prototype._drawSafeLines = function (scene) {
    var layout = this.layout, ctx = this.ctx, an = scene.analysis;
    if (!an) return;
    for (var i = 0; i < layout.ropes.length; i++) {
      var rope = layout.ropes[i];
      if (rope.safeY === null || !isFinite(rope.safeY)) continue;
      var r = this.phys.objects[rope.object].radius;
      var y = rope.safeY - r;
      var ok = an.eggSafe[i];
      ctx.save();
      ctx.strokeStyle = ok ? "#45C97A" : "#FF7A8A";
      ctx.globalAlpha = 0.85;
      ctx.lineWidth = 6;
      ctx.lineCap = "round";
      ctx.setLineDash([14, 14]);
      ctx.lineDashOffset = -scene.time * 30;
      ctx.beginPath(); ctx.moveTo(110, y); ctx.lineTo(950, y); ctx.stroke();
      ctx.restore();
      OS.draw(ctx, rope.object, rope.color, ok ? "happy" : "broken", 70, y - 2, 26, 0, 1, 1);
      break;
    }
  };

  BoardRenderer.prototype._drawGuides = function (scene) {
    var ctx = this.ctx, guides = scene.guides, pal = this.visuals.palette;
    if (!guides) return;
    ctx.save();
    ctx.lineCap = "round";
    for (var i = 0; i < guides.length; i++) {
      var g = guides[i];
      if (!g.visible) continue;
      var p = pal[g.color || this.layout.ropes[i].color] || pal[this.layout.ropes[i].color];
      ctx.globalAlpha = g.good ? 0.85 : 0.5;
      ctx.strokeStyle = g.good ? p.main : p.dark;
      ctx.lineWidth = 7;
      ctx.setLineDash([1, 17]);
      ctx.lineDashOffset = -scene.time * 40;
      var ex, ey, baseAlpha = ctx.globalAlpha;
      if (g.pts && g.pts.length >= 4) {
        // Physics preview polyline; a NaN pair marks a portal jump. Past fadeFrom the
        // path depends on a moving gadget (drawn at the best moment) and is softer.
        var pts = g.pts, pen = false, split = g.fadeFrom > 0 ? g.fadeFrom : pts.length;
        ctx.beginPath();
        for (var q = 0; q < pts.length; q += 2) {
          if (q === split) {
            ctx.stroke();
            ctx.globalAlpha = baseAlpha * 0.45;
            ctx.beginPath();
            ctx.moveTo(pts[q - 2], pts[q - 1]);
            pen = true;
          }
          if (pts[q] !== pts[q]) { pen = false; continue; }
          if (pen) ctx.lineTo(pts[q], pts[q + 1]); else ctx.moveTo(pts[q], pts[q + 1]);
          pen = true;
        }
        ctx.stroke();
        ctx.globalAlpha = baseAlpha;
        ex = pts[pts.length - 2]; ey = pts[pts.length - 1];
        if (g.fadeFrom > 0 || g.open) {
          var ci = g.open ? pts.length - 2 : g.fadeFrom;
          this._clockIcon(pts[ci], pts[ci + 1], p.dark);
        }
      } else {
        var segs = g.segs && g.segs.length ? g.segs : [{ x: g.x, y0: g.y0, y1: g.y1 }];
        ctx.beginPath();
        for (var s = 0; s < segs.length; s++) { ctx.moveTo(segs[s].x, segs[s].y0); ctx.lineTo(segs[s].x, segs[s].y1); }
        ctx.stroke();
        ex = segs[segs.length - 1].x; ey = segs[segs.length - 1].y1;
      }
      ctx.setLineDash([]);
      ctx.lineWidth = 5;
      if (!g.open) { ctx.beginPath(); ctx.ellipse(ex, ey, 22, 8, 0, 0, TWO_PI); ctx.stroke(); }
      if (g.risky) {
        // "?" where the path meets a moving obstacle: timing decides.
        ctx.fillStyle = p.dark;
        ctx.font = "900 34px sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("?", ex, ey - 26);
      }
    }
    ctx.restore();
  };

  /** Dim everything except the spotlight holes and show one steady explanation card. */
  BoardRenderer.prototype._drawSpotlight = function (sp) {
    if (sp.alpha <= 0.01) return;
    var ctx = this.ctx;
    ctx.save();
    ctx.globalAlpha = sp.alpha;
    // Overlay covering the whole canvas (world coords extend past the board).
    ctx.beginPath();
    ctx.rect(-2000, -2000, 5000, 6000);
    // Holes as extra sub-paths (keepPath) so even-odd leaves them clear.
    sp.holes.forEach(function (h) { roundRectPath(ctx, h.x, h.y, h.w, h.h, h.r, true); });
    ctx.fillStyle = "rgba(12, 6, 36, 0.78)";
    ctx.fill("evenodd");
    // Pulsing rings around the holes.
    var pulse = 0.5 + 0.5 * Math.sin(sp.t * 4);
    ctx.strokeStyle = "rgba(255, 230, 120," + (0.5 + pulse * 0.5) + ")";
    ctx.lineWidth = 5;
    ctx.setLineDash([12, 10]);
    ctx.lineDashOffset = -sp.t * 30;
    sp.holes.forEach(function (h) { roundRectPath(ctx, h.x - 4, h.y - 4, h.w + 8, h.h + 8, h.r + 4); ctx.stroke(); });
    ctx.setLineDash([]);
    // Card above the bar.
    var cw = 700, lh = 38, ch = 70 + sp.lines.length * lh + 52;
    var cx = 500 - cw / 2, cy = sp.pointY - 40 - ch;
    roundRectPath(ctx, cx - 5, cy - 5 + 8, cw + 10, ch + 10, 34);
    ctx.fillStyle = "#1E0E5C"; ctx.fill();
    roundRectPath(ctx, cx - 5, cy - 5, cw + 10, ch + 10, 34);
    ctx.fillStyle = INK; ctx.fill();
    roundRectPath(ctx, cx, cy, cw, ch, 30);
    var g = ctx.createLinearGradient(0, cy, 0, cy + ch);
    g.addColorStop(0, "#FFFFFF"); g.addColorStop(1, "#EEEBFF");
    ctx.fillStyle = g; ctx.fill();
    // Pointer down to the bar.
    ctx.beginPath();
    ctx.moveTo(sp.pointX - 20, cy + ch); ctx.lineTo(sp.pointX, cy + ch + 26); ctx.lineTo(sp.pointX + 20, cy + ch);
    ctx.closePath(); ctx.fillStyle = "#EEEBFF"; ctx.fill();
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillStyle = "#F0284F";
    ctx.font = "700 40px Fredoka, 'Trebuchet MS', sans-serif";
    ctx.fillText(sp.title, 500, cy + 42);
    ctx.font = "600 27px Fredoka, 'Trebuchet MS', sans-serif";
    for (var i = 0; i < sp.lines.length; i++) {
      var line = sp.lines[i], y = cy + 92 + i * lh;
      // Lines starting with "[g]" get a green swatch (matches the bar's green).
      if (line.indexOf("[g]") === 0) {
        line = line.slice(3).trim();
        var tw = ctx.measureText(line).width;
        ctx.fillStyle = "#5BE37D";
        roundRectPath(ctx, 500 - tw / 2 - 52, y - 12, 38, 24, 12); ctx.fill();
        ctx.fillStyle = "#3E2D85";
        ctx.fillText(line, 500 + 22, y);
      } else {
        ctx.fillStyle = "#3E2D85";
        ctx.fillText(line, 500, y);
      }
    }
    ctx.fillStyle = "#8C80BF";
    ctx.font = "600 22px Fredoka, 'Trebuchet MS', sans-serif";
    ctx.globalAlpha = sp.alpha * (0.6 + pulse * 0.4);
    ctx.fillText(sp.footer, 500, cy + ch - 26);
    ctx.restore();
  };

  // Little stopwatch marking where a path starts to depend on timing.
  BoardRenderer.prototype._clockIcon = function (x, y, col) {
    var ctx = this.ctx;
    ctx.save();
    ctx.globalAlpha = 0.9;
    ctx.setLineDash([]);
    ctx.fillStyle = "#FFFFFF";
    ctx.strokeStyle = col;
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(x, y, 15, 0, TWO_PI); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - 9); ctx.moveTo(x, y); ctx.lineTo(x + 7, y + 3); ctx.stroke();
    ctx.restore();
  };

  /**
   * Timing bar under the baskets for levels with moving gadgets: one gadget cycle,
   * green where a DROP wins, a marker sweeping along with the clock.
   */
  BoardRenderer.prototype._drawTimingBar = function (scene) {
    var tmg = scene.timing;
    if (!tmg || !tmg.visible || (scene.phase !== "puzzle" && scene.phase !== "intro")) return;
    var ctx = this.ctx;
    var x0 = 230, x1 = 830, y = 1293, h = 22, w = x1 - x0;
    ctx.save();
    // clock badge
    ctx.fillStyle = INK;
    ctx.beginPath(); ctx.arc(x0 - 34, y, 22, 0, TWO_PI); ctx.fill();
    ctx.fillStyle = "#FFFFFF";
    ctx.beginPath(); ctx.arc(x0 - 34, y, 15, 0, TWO_PI); ctx.fill();
    ctx.strokeStyle = INK; ctx.lineWidth = 4; ctx.lineCap = "round";
    var ang = tmg.phase * TWO_PI - Math.PI / 2;
    ctx.beginPath(); ctx.moveTo(x0 - 34, y); ctx.lineTo(x0 - 34 + Math.cos(ang) * 10, y + Math.sin(ang) * 10); ctx.stroke();
    // track
    ctx.fillStyle = INK;
    roundRectPath(ctx, x0 - 6, y - h / 2 - 6, w + 12, h + 12, (h + 12) / 2);
    ctx.fill();
    ctx.save();
    roundRectPath(ctx, x0, y - h / 2, w, h, h / 2);
    ctx.clip();
    ctx.fillStyle = "#4A3A8C";
    ctx.fillRect(x0, y - h / 2, w, h);
    var N = tmg.N, seg = w / N;
    if (tmg.dragging) {
      ctx.globalAlpha = 0.35;
    } else {
      for (var k = 0; k < Math.min(tmg.filled, N); k++) {
        if (!tmg.all[k]) continue;
        ctx.fillStyle = "#5BE37D";
        ctx.fillRect(x0 + k * seg - 0.5, y - h / 2, seg + 1, h);
      }
      if (!tmg.done) {
        // still measuring: shimmer over the unknown part
        ctx.fillStyle = "rgba(255,255,255,0.18)";
        ctx.fillRect(x0 + tmg.filled * seg, y - h / 2, w - tmg.filled * seg, h);
      }
    }
    ctx.fillStyle = "rgba(255,255,255,0.25)";
    ctx.fillRect(x0, y - h / 2, w, h * 0.35);
    ctx.restore();
    // marker
    var mx = x0 + tmg.phase * w;
    var on = tmg.now;
    ctx.fillStyle = on ? "#FFFFFF" : "#FFD23F";
    ctx.strokeStyle = INK; ctx.lineWidth = 4; ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(mx, y + h / 2 + 2); ctx.lineTo(mx - 12, y + h / 2 + 18); ctx.lineTo(mx + 12, y + h / 2 + 18); ctx.closePath();
    ctx.fill(); ctx.stroke();
    roundRectPath(ctx, mx - 5, y - h / 2 - 8, 10, h + 16, 5);
    ctx.fill(); ctx.stroke();
    if (on) {
      ctx.globalAlpha = 0.5;
      ctx.fillStyle = "#5BE37D";
      ctx.beginPath(); ctx.arc(mx, y, 22, 0, TWO_PI); ctx.fill();
    }
    ctx.restore();
  };

  BoardRenderer.prototype._drawPegHighlights = function (scene) {
    var drag = scene.drag;
    if (!drag || !drag.active) return;
    var ctx = this.ctx, layout = this.layout;
    var pulse = 0.5 + 0.5 * Math.sin(scene.time * 9);
    ctx.save();
    for (var i = 0; i < layout.pegs.length; i++) {
      if (!drag.free[i]) continue;
      var peg = layout.pegs[i];
      ctx.globalAlpha = 0.45 + pulse * 0.3;
      ctx.strokeStyle = "#7C6CD0";
      ctx.lineWidth = 5;
      ctx.setLineDash([9, 7]);
      ctx.lineDashOffset = -scene.time * 24;
      ctx.beginPath(); ctx.arc(peg.x, peg.y, 31 + pulse * 3, 0, TWO_PI); ctx.stroke();
      ctx.setLineDash([]);
    }
    if (drag.targetPeg >= 0) {
      var tp = layout.pegs[drag.targetPeg];
      var p = this.visuals.palette[drag.color];
      var col = p ? p.main : "#7C6CD0";
      ctx.globalAlpha = 0.22;
      ctx.fillStyle = col;
      ctx.beginPath(); ctx.arc(tp.x, tp.y, 52, 0, TWO_PI); ctx.fill();
      ctx.globalAlpha = 0.95;
      ctx.strokeStyle = col;
      ctx.lineWidth = 8;
      ctx.beginPath(); ctx.arc(tp.x, tp.y, 52, 0, TWO_PI); ctx.stroke();
    }
    ctx.restore();
  };

  // ---------- Ropes ----------

  BoardRenderer.prototype._ropePath = function (s) {
    var ctx = this.ctx;
    ctx.beginPath();
    ctx.moveTo(s.ax, s.ay);
    ctx.quadraticCurveTo(s.c1x, s.c1y, s.hx, s.hy);
    ctx.quadraticCurveTo(s.c2x, s.c2y, s.bx, s.by);
  };

  BoardRenderer.prototype._strokeRope = function (type, p, T, dashOffset) {
    var ctx = this.ctx;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    if (type === "heavy") T *= 1.3;
    if (type === "cutter") {
      ctx.save();
      ctx.setLineDash([8, 8]);
      ctx.lineDashOffset = dashOffset;
      ctx.lineCap = "butt";
      ctx.strokeStyle = "#6F7C96";
      ctx.lineWidth = T + 26;
      ctx.stroke();
      ctx.strokeStyle = "#DCE3EF";
      ctx.lineWidth = T + 20;
      ctx.stroke();
      ctx.restore();
    }
    ctx.strokeStyle = p.dark;
    ctx.lineWidth = T + 6;
    ctx.stroke();
    ctx.strokeStyle = p.main;
    ctx.lineWidth = T;
    ctx.stroke();
    ctx.save();
    ctx.lineDashOffset = dashOffset;
    if (type === "bouncy") {
      ctx.setLineDash([4, 12]);
      ctx.lineCap = "butt";
      ctx.strokeStyle = "rgba(255,255,255,0.9)";
      ctx.lineWidth = T - 2;
    } else if (type === "heavy") {
      ctx.setLineDash([T * 0.9, T * 0.4]);
      ctx.strokeStyle = OS.mix(p.dark, "#2B2438", 0.45);
      ctx.lineWidth = T * 0.62;
    } else if (type === "balloon") {
      ctx.setLineDash([1, 13]);
      ctx.strokeStyle = "rgba(255,255,255,0.95)";
      ctx.lineWidth = T * 0.45;
    } else {
      ctx.setLineDash([T * 0.5, T * 0.7]);
      ctx.strokeStyle = OS.mix(p.main, p.dark, 0.4);
      ctx.globalAlpha = 0.45;
      ctx.lineWidth = T * 0.5;
    }
    ctx.stroke();
    ctx.restore();
    ctx.save();
    ctx.translate(0, -T * 0.2);
    ctx.strokeStyle = p.light;
    ctx.globalAlpha = type === "sticky" ? 0.95 : 0.7;
    ctx.lineWidth = T * (type === "sticky" ? 0.36 : 0.24);
    ctx.stroke();
    ctx.restore();
  };

  BoardRenderer.prototype._drawRopes = function (scene) {
    var layout = this.layout, ctx = this.ctx, pal = this.visuals.palette;
    var T = this.board.rope.thickness;
    var shape = this._shape;
    for (var i = 0; i < layout.ropes.length; i++) {
      var rope = layout.ropes[i];
      var rv = scene.ropes[i];
      var A = scene.anchors[i * 2], B = scene.anchors[i * 2 + 1];
      var p = pal[rope.color];
      if (A.scale <= 0.01 && B.scale <= 0.01) continue;
      if (rv.state === "attached") {
        RG.ropeShape(this.board, A.x, A.y, rv.hx, rv.hy, B.x, B.y, shape);
        ctx.save();
        ctx.translate(5, 10);
        this._ropePath(shape);
        ctx.strokeStyle = "rgba(70,40,100,0.12)";
        ctx.lineCap = "round";
        ctx.lineWidth = T + 6;
        ctx.stroke();
        ctx.restore();
        this._ropePath(shape);
        this._strokeRope(rope.type, p, T, rv.dashOffset);
        if (rope.type === "sticky") this._drips(shape, p, scene.time + i);
        if (rope.type !== "normal") this._badge(shape, rope.type, p);
        ctx.strokeStyle = "#5B4A63";
        ctx.lineWidth = 5;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(rv.hx, rv.hy);
        ctx.lineTo(rv.hx, rv.hy + this.board.rope.hookLength + 4);
        ctx.stroke();
        ctx.fillStyle = p.dark;
        ctx.beginPath(); ctx.arc(rv.hx, rv.hy, 8, 0, TWO_PI); ctx.fill();
      } else if (rv.state === "snapping") {
        var k = Math.min(1, rv.snapT / 0.34);
        var e = 1 - Math.pow(1 - k, 3);
        this._strand(A.x, A.y, rv.splitX, rv.splitY, e, k, -1, rope.type, p, T, rv.dashOffset);
        this._strand(B.x, B.y, rv.splitX, rv.splitY, e, k, 1, rope.type, p, T, rv.dashOffset);
      }
    }
  };

  BoardRenderer.prototype._strand = function (ax, ay, sx, sy, e, k, side, type, p, T, dashOffset) {
    var ctx = this.ctx;
    var ex = sx + (ax - sx) * e, ey = sy + (ay - sy) * e;
    var mx = (ax + ex) / 2, my = (ay + ey) / 2;
    var dx = ex - ax, dy = ey - ay;
    var len = Math.sqrt(dx * dx + dy * dy) || 1;
    var wob = Math.sin(k * Math.PI * 2.5) * 30 * (1 - k) * side;
    var cx = mx + (-dy / len) * wob, cy = my + (dx / len) * wob + 16 * (1 - k);
    if (len < 4) return;
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.quadraticCurveTo(cx, cy, ex, ey);
    this._strokeRope(type, p, T * (1 - k * 0.3), dashOffset);
  };

  BoardRenderer.prototype._drips = function (s, p, t) {
    var ctx = this.ctx, pt = this._pt;
    ctx.save();
    ctx.fillStyle = p.light;
    ctx.strokeStyle = p.dark;
    ctx.lineWidth = 3;
    [0.18, 0.36, 0.64, 0.82].forEach(function (u, k) {
      RG.pointOnShape(s, u, pt);
      var len = 10 + 6 * Math.sin(t * 2 + k * 1.7);
      ctx.beginPath();
      ctx.moveTo(pt.x - 6, pt.y + 6);
      ctx.quadraticCurveTo(pt.x - 6, pt.y + len + 8, pt.x, pt.y + len + 10);
      ctx.quadraticCurveTo(pt.x + 6, pt.y + len + 8, pt.x + 6, pt.y + 6);
      ctx.closePath();
      ctx.fill(); ctx.stroke();
    });
    ctx.restore();
  };

  BoardRenderer.prototype._badge = function (s, type, p) {
    var ctx = this.ctx, pt = RG.pointOnShape(s, 0.25, this._pt);
    var x = pt.x, y = pt.y;
    ctx.save();
    ctx.fillStyle = "#FFFFFF";
    ctx.strokeStyle = p.dark;
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(x, y, 22, 0, TWO_PI); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = p.dark;
    ctx.fillStyle = p.dark;
    ctx.lineWidth = 4;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    if (type === "bouncy") {
      ctx.moveTo(x - 10, y + 9);
      for (var i = 0; i < 5; i++) ctx.lineTo(x + (i % 2 ? 9 : -9), y + 9 - (i + 1) * 4.5);
      ctx.stroke();
    } else if (type === "heavy") {
      ctx.arc(x, y - 7, 5, Math.PI, 0);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x - 9, y - 3); ctx.lineTo(x + 9, y - 3); ctx.lineTo(x + 12, y + 11); ctx.lineTo(x - 12, y + 11); ctx.closePath();
      ctx.fill();
    } else if (type === "balloon") {
      ctx.ellipse(x, y - 4, 8, 10, 0, 0, TWO_PI);
      ctx.fill();
      ctx.beginPath(); ctx.moveTo(x, y + 6); ctx.quadraticCurveTo(x + 4, y + 10, x, y + 14); ctx.stroke();
    } else if (type === "sticky") {
      ctx.moveTo(x, y - 12);
      ctx.quadraticCurveTo(x + 11, y + 2, x + 8, y + 7);
      ctx.arc(x, y + 5, 8, 0.2, Math.PI - 0.2);
      ctx.quadraticCurveTo(x - 11, y + 2, x, y - 12);
      ctx.fill();
    } else if (type === "cutter") {
      ctx.arc(x - 6, y + 7, 5, 0, TWO_PI);
      ctx.moveTo(x + 11, y + 7);
      ctx.arc(x + 6, y + 7, 5, 0, TWO_PI);
      ctx.moveTo(x - 3, y + 3); ctx.lineTo(x + 8, y - 12);
      ctx.moveTo(x + 3, y + 3); ctx.lineTo(x - 8, y - 12);
      ctx.stroke();
    }
    ctx.restore();
  };

  BoardRenderer.prototype._drawBalloons = function (scene) {
    var layout = this.layout, ctx = this.ctx, pal = this.visuals.palette;
    for (var i = 0; i < layout.ropes.length; i++) {
      if (layout.ropes[i].type !== "balloon") continue;
      var o = scene.objects[i];
      if (!o.visible || o.broken) continue;
      var p = pal[layout.ropes[i].color];
      var r = o.r;
      var bx = o.x + Math.sin(scene.time * 2.2 + i) * 10 + 34, by = o.y - r - 88 + Math.cos(scene.time * 1.7 + i) * 4;
      ctx.save();
      ctx.globalAlpha = o.alpha;
      ctx.strokeStyle = "#6B5A80";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(o.x + 10, o.y - r * 0.6);
      ctx.quadraticCurveTo(bx - 20, (o.y + by) / 2, bx, by + 44);
      ctx.stroke();
      var g = ctx.createRadialGradient(bx - 12, by - 14, 4, bx, by, 46);
      g.addColorStop(0, "#FFFFFF");
      g.addColorStop(0.3, p.light);
      g.addColorStop(1, p.main);
      ctx.fillStyle = g;
      ctx.strokeStyle = p.dark;
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.ellipse(bx, by, 34, 41, 0, 0, TWO_PI); ctx.fill(); ctx.stroke();
      ctx.fillStyle = p.dark;
      ctx.beginPath(); ctx.moveTo(bx, by + 40); ctx.lineTo(bx - 7, by + 49); ctx.lineTo(bx + 7, by + 49); ctx.closePath(); ctx.fill();
      ctx.restore();
    }
  };

  // ---------- Objects & anchors ----------

  BoardRenderer.prototype._drawObjects = function (scene) {
    var layout = this.layout, ctx = this.ctx;
    for (var i = 0; i < layout.ropes.length; i++) {
      var o = scene.objects[i];
      if (!o.visible || o.alpha <= 0.01) continue;
      var rope = layout.ropes[i];
      ctx.save();
      if (o.speed > 900 && !o.broken) {
        var k = Math.min(1, (o.speed - 900) / 1200);
        ctx.globalAlpha = 0.55 * k * o.alpha;
        ctx.strokeStyle = "#FFFFFF";
        ctx.lineCap = "round";
        ctx.lineWidth = 7;
        for (var s = -1; s <= 1; s++) {
          var lx = o.x + s * o.r * 0.55, top = o.y - o.r - 20 - Math.abs(s) * 10;
          ctx.beginPath(); ctx.moveTo(lx, top); ctx.lineTo(lx, top - 60 - 50 * k); ctx.stroke();
        }
      }
      ctx.globalAlpha = o.alpha * 0.14;
      ctx.fillStyle = "#3B2B45";
      ctx.beginPath(); ctx.ellipse(o.x + 9, o.y + 14, o.r * 0.9 * o.sx, o.r * 0.8 * o.sy, 0, 0, TWO_PI); ctx.fill();
      ctx.globalAlpha = o.alpha;
      OS.draw(ctx, rope.object, o.color || rope.color, o.broken ? "broken" : o.expr, o.x, o.y, o.r, o.broken ? 0 : o.angle, o.sx, o.sy);
      ctx.restore();
    }
  };

  BoardRenderer.prototype._drawAnchors = function (scene) {
    var layout = this.layout, ctx = this.ctx, pal = this.visuals.palette;
    var R = this.board.anchor.radius;
    for (var i = 0; i < scene.anchors.length; i++) {
      var a = scene.anchors[i];
      if (a.scale <= 0.01) continue;
      var p = pal[layout.ropes[a.rope].color];
      var r = R * a.scale;
      var lift = a.lift;
      ctx.save();
      ctx.globalAlpha = 0.16 + lift * 0.08;
      ctx.fillStyle = "#3B2B45";
      ctx.beginPath(); ctx.ellipse(a.x + 5 + lift * 8, a.y + 9 + lift * 16, r * (1 + lift * 0.1), r * 0.9, 0, 0, TWO_PI); ctx.fill();
      ctx.globalAlpha = 1;
      var g = ctx.createRadialGradient(a.x - r * 0.35, a.y - r * 0.4, r * 0.1, a.x, a.y, r);
      g.addColorStop(0, p.light);
      g.addColorStop(0.55, p.main);
      g.addColorStop(1, OS.mix(p.main, p.dark, 0.55));
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(a.x, a.y, r, 0, TWO_PI); ctx.fill();
      ctx.lineWidth = 5;
      ctx.strokeStyle = p.dark;
      ctx.stroke();
      ctx.lineWidth = 4;
      ctx.strokeStyle = "rgba(255,255,255,0.7)";
      ctx.beginPath(); ctx.arc(a.x, a.y, r * 0.62, 0, TWO_PI); ctx.stroke();
      ctx.fillStyle = OS.mix(p.dark, "#2B2438", 0.3);
      ctx.beginPath(); ctx.arc(a.x, a.y, r * 0.24, 0, TWO_PI); ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,0.75)";
      ctx.beginPath(); ctx.ellipse(a.x - r * 0.38, a.y - r * 0.42, r * 0.26, r * 0.15, -0.6, 0, TWO_PI); ctx.fill();
      if (a.locked) {
        ctx.globalAlpha = 0.35;
        ctx.fillStyle = "#FFFFFF";
        ctx.beginPath(); ctx.arc(a.x, a.y, r + 2, 0, TWO_PI); ctx.fill();
      }
      ctx.restore();
    }
  };

  // ---------- Tangles ----------

  BoardRenderer.prototype._drawCrossings = function (scene) {
    var crossings = scene.crossings;
    if (!crossings || !crossings.length) return;
    var ctx = this.ctx;
    var pulse = 1 + Math.sin(scene.time * 8) * 0.12;
    for (var i = 0; i < crossings.length; i++) {
      var c = crossings[i];
      ctx.save();
      ctx.translate(c.x, c.y);
      if (c.cut) {
        ctx.rotate(scene.time * 3);
        ctx.fillStyle = "#FFFFFF";
        root.FxParticles.star(ctx, 20);
        ctx.fill();
        ctx.strokeStyle = "#8A96AE";
        ctx.lineWidth = 3;
        ctx.stroke();
      } else {
        ctx.scale(pulse * 1.25, pulse * 1.25);
        ctx.fillStyle = "rgba(255,77,109,0.25)";
        ctx.beginPath(); ctx.arc(0, 0, 32, 0, TWO_PI); ctx.fill();
        ctx.fillStyle = INK;
        ctx.beginPath(); ctx.arc(0, 2.5, 25, 0, TWO_PI); ctx.fill();
        var tg = ctx.createLinearGradient(0, -21, 0, 21);
        tg.addColorStop(0, "#FF8AA0");
        tg.addColorStop(1, "#F0284F");
        ctx.fillStyle = tg;
        ctx.strokeStyle = "#FFFFFF";
        ctx.lineWidth = 4;
        ctx.beginPath(); ctx.arc(0, 0, 21, 0, TWO_PI); ctx.fill(); ctx.stroke();
        ctx.fillStyle = "#FFFFFF";
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(-3.5, -12, 7, 14, 3.5);
        else ctx.rect(-3.5, -12, 7, 14);
        ctx.fill();
        ctx.beginPath(); ctx.arc(0, 9, 3.8, 0, TWO_PI); ctx.fill();
      }
      ctx.restore();
    }
  };

  BoardRenderer.prototype._drawKnots = function (scene) {
    var knots = scene.knots;
    if (!knots || !knots.length) return;
    var ctx = this.ctx, pal = this.visuals.palette;
    for (var i = 0; i < knots.length; i++) {
      var k = knots[i];
      if (k.alpha <= 0.01) continue;
      ctx.save();
      ctx.globalAlpha = k.alpha;
      ctx.translate(k.x, k.y);
      ctx.rotate(Math.sin(scene.time * 6 + i) * 0.2);
      ctx.lineCap = "round";
      for (var j = 0; j < k.colors.length; j++) {
        var p = pal[k.colors[j]];
        ctx.strokeStyle = p.dark;
        ctx.lineWidth = 16;
        ctx.beginPath(); ctx.ellipse(0, 0, 30, 16, (j * Math.PI) / k.colors.length, 0, TWO_PI); ctx.stroke();
        ctx.strokeStyle = p.main;
        ctx.lineWidth = 10;
        ctx.stroke();
      }
      ctx.restore();
    }
  };

  BoardRenderer.prototype._drawCoach = function (coach) {
    if (coach.alpha <= 0.02 || !coach.title) return;
    var ctx = this.ctx;
    var bounce = 1 + Math.sin(coach.t * 5) * 0.03;
    ctx.save();
    ctx.globalAlpha = Math.min(1, coach.alpha);
    ctx.translate(coach.x, coach.y);
    ctx.scale(bounce, bounce);
    ctx.font = "700 32px Fredoka, 'Trebuchet MS', sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    var titleW = ctx.measureText(coach.title).width;
    ctx.font = "600 22px Fredoka, 'Trebuchet MS', sans-serif";
    var bodyW = coach.body ? ctx.measureText(coach.body).width : 0;
    var w = Math.max(titleW, bodyW) + 52;
    var h = coach.body ? 88 : 60;
    // Keep the card on screen; the pointer stays over the target.
    var W = this.board.world.width, bx = 0;
    if (coach.x - w / 2 < 16) bx = 16 - (coach.x - w / 2);
    else if (coach.x + w / 2 > W - 16) bx = W - 16 - (coach.x + w / 2);
    // 3D base, indigo rim, white face, pointer — matches the menu cards.
    roundRectPath(ctx, bx - w / 2 - 4, -h - 4 + 7, w + 8, h + 8, 26);
    ctx.fillStyle = "#1E0E5C";
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-16, 3); ctx.lineTo(0, 21); ctx.lineTo(16, 3);
    ctx.closePath();
    ctx.fill();
    roundRectPath(ctx, bx - w / 2 - 4, -h - 4, w + 8, h + 8, 26);
    ctx.fillStyle = INK;
    ctx.fill();
    roundRectPath(ctx, bx - w / 2, -h, w, h, 22);
    var cg = ctx.createLinearGradient(0, -h, 0, 0);
    cg.addColorStop(0, "#FFFFFF");
    cg.addColorStop(1, "#EEEBFF");
    ctx.fillStyle = cg;
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-11, -1); ctx.lineTo(0, 12); ctx.lineTo(11, -1);
    ctx.closePath();
    ctx.fillStyle = "#EEEBFF";
    ctx.fill();
    ctx.fillStyle = "#F0284F";
    ctx.font = "700 32px Fredoka, 'Trebuchet MS', sans-serif";
    ctx.fillText(coach.title, bx, coach.body ? -h + 30 : -h / 2);
    if (coach.body) {
      ctx.fillStyle = "#6B5BA8";
      ctx.font = "600 22px Fredoka, 'Trebuchet MS', sans-serif";
      ctx.fillText(coach.body, bx, -h + 60);
    }
    ctx.restore();
  };

  BoardRenderer.prototype._drawNewTag = function (tag) {
    if (tag.alpha <= 0.01) return;
    var ctx = this.ctx;
    var bounce = 1 + Math.sin(tag.t * 6) * 0.06;
    ctx.save();
    ctx.globalAlpha = tag.alpha;
    ctx.translate(tag.x, tag.y);
    ctx.scale(bounce, bounce);
    ctx.rotate(-0.12);
    ctx.font = "700 34px Fredoka, 'Trebuchet MS', sans-serif";
    var w = ctx.measureText(tag.text).width + 34;
    roundRectPath(ctx, -w / 2 - 4, -26, w + 8, 60, 30);
    ctx.fillStyle = "#1E0E5C";
    ctx.fill();
    roundRectPath(ctx, -w / 2, -26, w, 52, 26);
    var ng = ctx.createLinearGradient(0, -26, 0, 26);
    ng.addColorStop(0, "#FF86BE");
    ng.addColorStop(1, "#E8337F");
    ctx.fillStyle = ng;
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = "#FFFFFF";
    ctx.stroke();
    ctx.fillStyle = "#FFFFFF";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(tag.text, 0, 2);
    ctx.restore();
  };

  root.BoardRenderer = {
    create: function (canvas, cfg) { return new BoardRenderer(canvas, cfg); },
  };
})(typeof window !== "undefined" ? window : globalThis);
