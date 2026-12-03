/*
 * Drop simulation — the physics that plays out after DROP.
 *
 * Deterministic by construction: no randomness, no wall-clock time. It is only
 * ever advanced with the template's fixed physics step (updatePhysics(dt)), and
 * tools/levelLab.html runs the very same code to verify that every level's
 * solution succeeds. Objects are circles; everything they hit is a circle or a
 * capsule. Physics prioritises fun: soft baskets, springy bumpers, cartoon
 * self-righting, and a hard time cap so a drop never drags on.
 *
 * Consumers read sim.bodies for drawing and drain sim.events for juice.
 */
(function (root) {
  "use strict";

  var RG = root.RopeGeometry;
  var LL = root.LevelLayout;

  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

  function easeInOut(t) { return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; }

  /** Physics body for rope k's object, hanging at (x, y). */
  function makeBody(k, rope, x, y, phys) {
    var obj = phys.objects[rope.object];
    var rt = phys.ropes[rope.type] || {};
    var mass = obj.mass * (rt.massScale || 1);
    return {
      index: k, color: rope.color, object: rope.object, type: rope.type,
      x: x, y: y, vx: 0, vy: 0, angle: 0, av: 0,
      r: obj.radius, mass: mass, invMass: 1 / mass,
      bounce: clamp((obj.bounce + (rt.bounceBonus || 0)) * (rt.bounceScale || 1), 0, 0.97),
      friction: obj.friction, rolls: !!obj.rolls,
      gravityScale: rt.gravityScale || 1, drag: rt.drag || 0, popSpeed: rt.popSpeed || 0,
      breakSpeed: obj.fragile ? (obj.breakSpeed || phys.defaultBreakSpeed) : 0,
      sticky: !!rt.stickTime, stickTime: rt.stickTime || 0, ghostTime: rt.ghostTime || 0,
      state: "held", releaseAt: phys.releaseDelay, group: -1,
      startX: x, startY: y, zipX: 0, zipY: 0,
      restTimer: 0, contact: false,
      stuckTo: -1, stuckTimer: 0, stuckOffX: 0, stuckOffY: 0, stuckAngle: 0, stuckUsed: {},
      ghost: -1, ghostTimer: 0, warpCd: 0, py: y, bubble: -1, bubbleT: 0,
      basketEntered: -1, lastImpact: 0,
    };
  }

  /**
   * t0: obstacle clock at the moment DROP was pressed (moving obstacles keep
   * animating during the puzzle; the drop continues from where they are).
   */
  function DropSimulation(layout, placement, phys, board, t0) {
    this.t0 = t0 || 0;
    this.layout = layout;
    this.phys = phys;
    this.board = board;
    this.time = 0;
    this.done = false;
    this.result = null;
    this.events = [];
    this.bodies = [];
    this.links = [];
    this.groups = [];
    this.cuts = [];
    var t0_ = this.t0;
    this.poses = layout.obstacles.map(function (ob) { return LL.obstaclePose(ob, t0_); });
    this.lastRelease = phys.releaseDelay;
    this._cutEmitted = false;
    this.gems = {};
    this.bubbles = {};
    this.gemCount = 0;
    this.gemTotal = (layout.triggers || []).filter(function (i) { return layout.obstacles[i].kind === "gem"; }).length;
    this._tangleEmitted = false;
    this._init(placement);
  }

  DropSimulation.prototype._init = function (placement) {
    var layout = this.layout, phys = this.phys, board = this.board;
    var n = layout.ropes.length;
    var coords = LL.placementCoords(layout, placement);
    var analysis = LL.analyze(layout, coords, board, phys);
    this.analysis = analysis;

    var parent = [];
    for (var i = 0; i < n; i++) parent.push(i);
    function find(x) { while (parent[x] !== x) { parent[x] = parent[parent[x]]; x = parent[x]; } return x; }

    var self = this;
    analysis.crossings.forEach(function (cr) {
      if (cr.cut) {
        var cutterIsI = layout.ropes[cr.i].type === "cutter";
        var cutterIsJ = layout.ropes[cr.j].type === "cutter";
        if (cutterIsI) self.cuts.push({ cutter: cr.i, rope: cr.j, x: cr.x, y: cr.y });
        if (cutterIsJ) self.cuts.push({ cutter: cr.j, rope: cr.i, x: cr.x, y: cr.y });
      } else {
        var ri = find(cr.i), rj = find(cr.j);
        if (ri !== rj) parent[ri] = rj;
      }
    });

    for (var k = 0; k < n; k++) {
      this.bodies.push(makeBody(k, layout.ropes[k], analysis.objX[k], analysis.objY[k], phys));
    }

    // Tangle groups: every rope in a crossing cluster gets yanked into one knot.
    var members = {};
    for (var m = 0; m < n; m++) {
      var root_ = find(m);
      (members[root_] = members[root_] || []).push(m);
    }
    Object.keys(members).forEach(function (key) {
      var ids = members[key];
      if (ids.length < 2) return;
      var sx = 0, sy = 0, cnt = 0;
      analysis.crossings.forEach(function (cr) {
        if (!cr.cut && ids.indexOf(cr.i) >= 0) { sx += cr.x; sy += cr.y; cnt++; }
      });
      var gx = sx / cnt, gy = sy / cnt;
      var bodies = ids.map(function (id) { return self.bodies[id]; });
      bodies.sort(function (a, b) { return a.startX - b.startX || a.index - b.index; });
      var width = 0;
      bodies.forEach(function (b) { width += b.r * 2; });
      var x = gx - width / 2;
      var g = self.groups.length;
      bodies.forEach(function (b, idx) {
        b.group = g;
        b.zipX = x + b.r;
        b.zipY = gy + board.rope.hookLength + b.r;
        x += b.r * 2;
        b.releaseAt = phys.releaseDelay + phys.tangleZip;
        if (idx > 0) {
          var prev = bodies[idx - 1];
          self.links.push({ a: prev, b: b, len: prev.r + b.r });
        }
      });
      self.groups.push({ ropes: ids.slice(), x: gx, y: gy });
      self.lastRelease = Math.max(self.lastRelease, phys.releaseDelay + phys.tangleZip);
    });
  };

  DropSimulation.prototype.emit = function (ev) {
    this.events.push(ev);
  };

  /** Hands queued events to fn(ev) and clears the queue. */
  DropSimulation.prototype.drainEvents = function (fn) {
    var evs = this.events;
    if (!evs.length) return;
    this.events = [];
    for (var i = 0; i < evs.length; i++) fn(evs[i]);
  };

  DropSimulation.prototype.step = function (dtMs) {
    if (this.done) return;
    var phys = this.phys;
    var dt = dtMs / 1000;
    this.time += dt;
    var t = this.time;
    var layout = this.layout;
    var i, b;

    for (i = 0; i < this.poses.length; i++) LL.obstaclePose(layout.obstacles[i], this.t0 + t, this.poses[i]);

    if (!this._cutEmitted && t >= phys.releaseDelay - 0.06) {
      this._cutEmitted = true;
      for (i = 0; i < this.cuts.length; i++) this.emit({ type: "cut", cutter: this.cuts[i].cutter, rope: this.cuts[i].rope, x: this.cuts[i].x, y: this.cuts[i].y });
    }
    if (!this._tangleEmitted && t >= phys.releaseDelay) {
      this._tangleEmitted = true;
      for (i = 0; i < this.groups.length; i++) this.emit({ type: "tangle", group: i, x: this.groups[i].x, y: this.groups[i].y });
    }

    for (i = 0; i < this.bodies.length; i++) {
      b = this.bodies[i];
      if (b.state === "held") {
        if (b.group >= 0) {
          if (t >= phys.releaseDelay) {
            b.state = "zip";
            this.emit({ type: "release", rope: b.index, tangled: true });
          }
        } else if (t >= b.releaseAt) {
          b.state = "free";
          if (b.popSpeed) b.vy = -b.popSpeed;
          this.emit({ type: "release", rope: b.index, tangled: false, pop: !!b.popSpeed });
        }
      }
      if (b.state === "zip") {
        var k = clamp((t - phys.releaseDelay) / phys.tangleZip, 0, 1);
        var e = easeInOut(k);
        b.x = b.startX + (b.zipX - b.startX) * e;
        b.y = b.startY + (b.zipY - b.startY) * e;
        b.angle = Math.sin(k * Math.PI * 3) * 0.4 * (1 - k);
        if (k >= 1) {
          b.state = "free"; b.vx = 0; b.vy = 0;
          this.emit({ type: "knot", rope: b.index, group: b.group, x: b.x, y: b.y });
        }
      } else if (b.state === "free") {
        this._integrate(b, dt);
      }
    }

    for (i = 0; i < this.bodies.length; i++) {
      b = this.bodies[i];
      b.contact = false;
      if (b.state === "free") this._collideWorld(b, dt);
    }
    if (layout.triggers && layout.triggers.length) {
      for (i = 0; i < this.bodies.length; i++) {
        b = this.bodies[i];
        if (b.state === "free" && b.stuckTo < 0) this._triggers(b, dt);
        b.py = b.y;
      }
    }
    this._collideBodies(dt);
    for (var it = 0; it < 2; it++) this._solveLinks();
    this._settle(dt);
    this._checkBaskets();
    this._checkDone();
  };

  /** Pass-through elements: paint gates recolour, portals warp (velocity kept), gems collect. */
  DropSimulation.prototype._triggers = function (b, dt) {
    var layout = this.layout, obs = layout.obstacles, trig = layout.triggers;
    if (b.warpCd > 0) b.warpCd -= dt;
    for (var t = 0; t < trig.length; t++) {
      var oi = trig[t], ob = obs[oi];
      var dx = b.x - ob.x, dy = b.y - ob.y;
      if (ob.kind === "gate") {
        if (b.color !== ob.color && Math.abs(dx) <= ob.hw &&
            ((b.py < ob.y && b.y >= ob.y) || (b.py > ob.y && b.y <= ob.y))) {
          b.color = ob.color;
          this.emit({ type: "paint", body: b.index, color: ob.color, x: b.x, y: ob.y, obstacle: oi });
        }
      } else if (ob.kind === "portal") {
        var R = ob.r * LL.PORTAL_CATCH;
        if (b.warpCd <= 0 && dx * dx + dy * dy < R * R) {
          b.x = ob.tx + dx;
          b.y = ob.ty + dy;
          b.py = b.y;
          b.warpCd = 0.3;
          this.emit({ type: "warp", body: b.index, x: ob.x, y: ob.y, tx: ob.tx, ty: ob.ty, obstacle: oi });
        }
      } else if (ob.kind === "fan") {
        // Wind zone: steady sideways push; light objects (balloons) fly, heavy ones barely drift.
        if (Math.abs(dx) <= ob.hw + b.r * 0.5 && Math.abs(dy) <= ob.hh + b.r * 0.5) {
          b.vx += ob.dir * ob.force * dt / b.mass;
          if (!b.inWind) { b.inWind = true; this.emit({ type: "wind", body: b.index, obstacle: oi, x: b.x, y: b.y }); }
        }
      } else if (ob.kind === "bubble") {
        // One ride per bubble: catches the first object that floats into it.
        var cr = ob.r * 0.8;
        if (!this.bubbles[oi] && b.bubble < 0 && dx * dx + dy * dy < cr * cr) {
          this.bubbles[oi] = true;
          b.bubble = oi; b.bubbleT = ob.hold;
          b.vx = 0; b.vy = 0;
          this.emit({ type: "bubble", body: b.index, obstacle: oi, x: ob.x, y: ob.y });
        }
      } else if (ob.kind === "gem") {
        var reach = b.r + ob.r;
        if (!this.gems[oi] && dx * dx + dy * dy < reach * reach) {
          this.gems[oi] = true;
          this.gemCount++;
          this.emit({ type: "gem", body: b.index, x: ob.x, y: ob.y, obstacle: oi });
        }
      }
    }
  };

  DropSimulation.prototype._integrate = function (b, dt) {
    var phys = this.phys;
    if (b.bubble >= 0) {
      // Riding a bubble: drift to its centre line and float up until it pops.
      var bo = this.layout.obstacles[b.bubble];
      var tx = bo.x + bo.drift * (bo.hold - b.bubbleT);
      b.x += (tx - b.x) * Math.min(1, dt * 5);
      b.vx = 0; b.vy = -bo.rise;
      b.y += b.vy * dt;
      b.angle *= 1 - Math.min(1, dt * 4);
      b.bubbleT -= dt;
      if (b.bubbleT <= 0) {
        this.emit({ type: "pop", body: b.index, obstacle: b.bubble, x: b.x, y: b.y });
        b.bubble = -1;
        b.vy = -bo.rise * 0.4;
      }
      return;
    }
    if (b.stuckTo >= 0) {
      var pose = this.poses[b.stuckTo];
      var ob = this.layout.obstacles[b.stuckTo];
      if (LL.isRotating(ob)) {
        var da = pose.angle - b.stuckAngle;
        var c = Math.cos(da), s = Math.sin(da);
        b.x = pose.px + b.stuckOffX * c - b.stuckOffY * s;
        b.y = pose.py + b.stuckOffX * s + b.stuckOffY * c;
      } else if (ob.kind === "mover" || ob.kind === "lift") {
        b.x = pose.px + b.stuckOffX;
        b.y = pose.py + b.stuckOffY;
      }
      b.stuckTimer -= dt;
      if (b.stuckTimer <= 0) {
        var sv = this._surfaceVelocity(ob, pose, b.x, b.y);
        b.vx = sv.x; b.vy = sv.y;
        b.ghost = b.stuckTo; b.ghostTimer = b.ghostTime;
        this.emit({ type: "unstick", body: b.index, obstacle: b.stuckTo });
        b.stuckTo = -1;
      }
      return;
    }
    b.vy += phys.gravity * b.gravityScale * dt;
    if (b.drag) {
      var f = 1 - b.drag * dt;
      b.vx *= f; b.vy *= f;
    }
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    if (!b.rolls) {
      b.av += -b.angle * phys.uprightSpring * dt;
      b.av *= 1 - phys.angularDamping * dt;
    } else {
      b.av *= 1 - 0.3 * dt;
    }
    b.angle += b.av * dt;
    if (b.ghostTimer > 0) {
      b.ghostTimer -= dt;
      if (b.ghostTimer <= 0) b.ghost = -1;
    }
  };

  var _sv = { x: 0, y: 0 };
  DropSimulation.prototype._surfaceVelocity = function (ob, pose, qx, qy) {
    _sv.x = pose.vx; _sv.y = pose.vy;
    if (pose.omega) {
      _sv.x = -pose.omega * (qy - pose.py);
      _sv.y = pose.omega * (qx - pose.px);
    }
    return _sv;
  };

  DropSimulation.prototype._collideWorld = function (b, dt) {
    if (b.stuckTo >= 0) return;
    var statics = this.layout.statics;
    for (var i = 0; i < statics.length; i++) {
      var s = statics[i];
      if (b.x + b.r < s.minX || b.x - b.r > s.maxX || b.y + b.r < s.minY || b.y - b.r > s.maxY) continue;
      if (s.obstacle >= 0 && s.obstacle === b.ghost) continue;
      this._collideCapsule(b, s.ax, s.ay, s.bx, s.by, s.r, s.svx || 0, s.svy || 0, s.kind, s.obstacle, null, null, dt, s.power || 0);
      if (b.state !== "free" || b.stuckTo >= 0) return;
    }
    var dyn = this.layout.dynamics;
    for (var d = 0; d < dyn.length; d++) {
      var oi = dyn[d];
      if (oi === b.ghost) continue;
      var ob = this.layout.obstacles[oi];
      var p = this.poses[oi];
      this._collideCapsule(b, p.ax, p.ay, p.bx, p.by, ob.r, 0, 0, ob.kind, oi, ob, p, dt);
      if (b.state !== "free" || b.stuckTo >= 0) return;
    }
  };

  DropSimulation.prototype._collideCapsule = function (b, ax, ay, bx, by, cr, svx, svy, kind, oi, ob, pose, dt, power) {
    var phys = this.phys;
    var ex = bx - ax, ey = by - ay;
    var l2 = ex * ex + ey * ey;
    var t = l2 > 0 ? ((b.x - ax) * ex + (b.y - ay) * ey) / l2 : 0;
    t = clamp(t, 0, 1);
    var qx = ax + t * ex, qy = ay + t * ey;
    var dx = b.x - qx, dy = b.y - qy;
    var minD = b.r + cr;
    var d2 = dx * dx + dy * dy;
    if (d2 >= minD * minD) return;
    var d = Math.sqrt(d2);
    var nx, ny;
    if (d < 1e-6) { nx = 0; ny = -1; d = 0; } else { nx = dx / d; ny = dy / d; }
    var pen = minD - d;
    b.x += nx * pen;
    b.y += ny * pen;
    if (ob) {
      var sv = this._surfaceVelocity(ob, pose, qx, qy);
      svx = sv.x; svy = sv.y;
    }
    if (ny < -0.2) b.contact = true;
    var rvx = b.vx - svx, rvy = b.vy - svy;
    var vn = rvx * nx + rvy * ny;
    if (vn >= 0) return;
    var impact = -vn;
    var mul = phys.surfaces[kind] || 1;
    var e;
    if (kind === "bumper") e = clamp(b.bounce * mul, phys.bumperMinBounce, phys.bumperMaxBounce);
    else e = Math.min(0.97, b.bounce * mul);
    if (impact < phys.restingSpeed) e = 0;
    var jn = -(1 + e) * vn;
    rvx += jn * nx; rvy += jn * ny;
    var tx = -ny, ty = nx;
    var vt = rvx * tx + rvy * ty;
    if (b.rolls) {
      var vt2 = vt * (1 - phys.rollingResistance * dt);
      rvx += (vt2 - vt) * tx; rvy += (vt2 - vt) * ty;
      b.av = vt2 / b.r;
    } else {
      var maxF = b.friction * jn;
      var dvt = clamp(-vt, -maxF, maxF);
      rvx += dvt * tx; rvy += dvt * ty;
      if (impact > 200) b.av += vt * 0.004;
    }
    // Spring pad: anything landing on top is fired off its face at exactly `power`,
    // keeping a little of its slide, so every launch from a pad is consistent.
    if (power && ny < -0.5) {
      var slide = (rvx * tx + rvy * ty) * 0.25;
      rvx = nx * power + tx * slide;
      rvy = ny * power + ty * slide;
      b.contact = false;
    }
    b.vx = rvx + svx; b.vy = rvy + svy;
    this._onImpact(b, impact, kind, oi, qx, qy, nx, ny);
    if (b.sticky && oi >= 0 && b.state === "free" && !b.stuckUsed[oi] && b.ghost !== oi) {
      b.stuckUsed[oi] = true;
      b.stuckTo = oi;
      b.stuckTimer = b.stickTime;
      b.vx = svx; b.vy = svy;
      if (pose) {
        b.stuckOffX = b.x - pose.px; b.stuckOffY = b.y - pose.py;
        b.stuckAngle = pose.angle || 0;
      }
      this.emit({ type: "stick", body: b.index, obstacle: oi, x: b.x, y: b.y });
    }
  };

  DropSimulation.prototype._onImpact = function (b, impact, kind, oi, x, y, nx, ny) {
    if (b.breakSpeed && impact > b.breakSpeed) {
      b.state = "broken";
      b.vx = 0; b.vy = 0; b.av = 0;
      this.emit({ type: "break", body: b.index, x: b.x, y: b.y, speed: impact });
      return;
    }
    if (impact > 120 && this.time - b.lastImpact > 0.05) {
      b.lastImpact = this.time;
      this.emit({ type: "impact", body: b.index, speed: impact, kind: kind, obstacle: oi, x: x, y: y, nx: nx, ny: ny });
    }
  };

  DropSimulation.prototype._isLinked = function (a, b) {
    for (var i = 0; i < this.links.length; i++) {
      var l = this.links[i];
      if ((l.a === a && l.b === b) || (l.a === b && l.b === a)) return true;
    }
    return false;
  };

  function active(b) { return b.state === "free" || b.state === "asleep"; }

  DropSimulation.prototype._collideBodies = function () {
    var phys = this.phys;
    var bodies = this.bodies;
    for (var i = 0; i < bodies.length; i++) {
      var A = bodies[i];
      if (!active(A)) continue;
      for (var j = i + 1; j < bodies.length; j++) {
        var B = bodies[j];
        if (!active(B)) continue;
        if (A.state === "asleep" && B.state === "asleep") continue;
        if (A.group >= 0 && A.group === B.group && this._isLinked(A, B)) continue;
        var dx = B.x - A.x, dy = B.y - A.y;
        var minD = A.r + B.r;
        var d2 = dx * dx + dy * dy;
        if (d2 >= minD * minD) continue;
        var wA = A.stuckTo >= 0 ? 0 : A.invMass;
        var wB = B.stuckTo >= 0 ? 0 : B.invMass;
        var w = wA + wB;
        if (w === 0) continue;
        var d = Math.sqrt(d2);
        var nx, ny;
        if (d < 1e-6) { nx = A.index < B.index ? 1 : -1; ny = 0; d = 0; } else { nx = dx / d; ny = dy / d; }
        var pen = minD - d;
        A.x -= nx * pen * (wA / w); A.y -= ny * pen * (wA / w);
        B.x += nx * pen * (wB / w); B.y += ny * pen * (wB / w);
        if (ny > 0.2) A.contact = true;
        if (ny < -0.2) B.contact = true;
        var vn = (B.vx - A.vx) * nx + (B.vy - A.vy) * ny;
        if (vn >= 0) continue;
        var impact = -vn;
        var e = (A.bounce + B.bounce) * 0.4;
        if (impact < phys.restingSpeed) e = 0;
        var jj = -(1 + e) * vn / w;
        A.vx -= jj * wA * nx; A.vy -= jj * wA * ny;
        B.vx += jj * wB * nx; B.vy += jj * wB * ny;
        this._wake(A); this._wake(B);
        this._onImpact(A, impact, "object", -1, A.x + nx * A.r, A.y + ny * A.r, -nx, -ny);
        this._onImpact(B, impact, "object", -1, A.x + nx * A.r, A.y + ny * A.r, nx, ny);
      }
    }
  };

  DropSimulation.prototype._wake = function (b) {
    if (b.state !== "asleep") return;
    var sp = this.phys.settleSpeed;
    if (b.vx * b.vx + b.vy * b.vy > sp * sp) {
      b.state = "free";
      b.restTimer = 0;
    } else {
      b.vx = 0; b.vy = 0;
    }
  };

  DropSimulation.prototype._solveLinks = function () {
    for (var i = 0; i < this.links.length; i++) {
      var l = this.links[i], A = l.a, B = l.b;
      if (!active(A) || !active(B)) continue;
      var dx = B.x - A.x, dy = B.y - A.y;
      var d = Math.sqrt(dx * dx + dy * dy) || 1e-6;
      var nx = dx / d, ny = dy / d;
      var wA = A.state === "asleep" ? 0 : A.invMass;
      var wB = B.state === "asleep" ? 0 : B.invMass;
      var w = wA + wB;
      if (w === 0) continue;
      var diff = d - l.len;
      A.x += nx * diff * (wA / w); A.y += ny * diff * (wA / w);
      B.x -= nx * diff * (wB / w); B.y -= ny * diff * (wB / w);
      var vn = (B.vx - A.vx) * nx + (B.vy - A.vy) * ny;
      var jj = -vn / w;
      A.vx -= jj * wA * nx; A.vy -= jj * wA * ny;
      B.vx += jj * wB * nx; B.vy += jj * wB * ny;
    }
  };

  DropSimulation.prototype._settle = function (dt) {
    var phys = this.phys;
    var sp2 = phys.settleSpeed * phys.settleSpeed;
    var bodies = this.bodies;
    var i, b;
    for (i = 0; i < bodies.length; i++) {
      b = bodies[i];
      if (b.state !== "free" || b.stuckTo >= 0) continue;
      if (b.contact && b.vx * b.vx + b.vy * b.vy < sp2) b.restTimer += dt;
      else b.restTimer = 0;
    }
    for (i = 0; i < bodies.length; i++) {
      b = bodies[i];
      if (b.state !== "free" || b.restTimer < phys.settleTime) continue;
      var ready = true;
      if (b.group >= 0) {
        for (var j = 0; j < bodies.length; j++) {
          var o = bodies[j];
          if (o.group === b.group && o.state === "free" && o.restTimer < phys.settleTime) { ready = false; break; }
        }
      }
      if (ready) {
        b.state = "asleep";
        b.vx = 0; b.vy = 0; b.av = 0;
        this.emit({ type: "rest", body: b.index, x: b.x, y: b.y });
      }
    }
  };

  DropSimulation.prototype._checkBaskets = function () {
    var baskets = this.layout.baskets;
    for (var i = 0; i < this.bodies.length; i++) {
      var b = this.bodies[i];
      if (b.state !== "free" || b.basketEntered >= 0 || b.vy <= 0) continue;
      for (var k = 0; k < baskets.length; k++) {
        var bk = baskets[k];
        if (b.y > bk.rimY && b.y < bk.bottomY && b.x > bk.innerLeft && b.x < bk.innerRight) {
          b.basketEntered = k;
          this.emit({ type: "enterBasket", body: b.index, basket: k, correct: bk.color === b.color });
          break;
        }
      }
    }
  };

  DropSimulation.prototype.basketOf = function (b) {
    var baskets = this.layout.baskets;
    for (var k = 0; k < baskets.length; k++) {
      var bk = baskets[k];
      if (b.x > bk.innerLeft && b.x < bk.innerRight && b.y > bk.rimY && b.y < bk.bottomY + 5) return k;
    }
    return -1;
  };

  DropSimulation.prototype._checkDone = function () {
    var allRest = true;
    for (var i = 0; i < this.bodies.length; i++) {
      var s = this.bodies[i].state;
      if (s !== "asleep" && s !== "broken") { allRest = false; break; }
    }
    if ((allRest && this.time > this.lastRelease + 0.25) || this.time >= this.phys.maxTime) this._finish();
  };

  DropSimulation.prototype._finish = function () {
    var layout = this.layout;
    var perRope = [];
    var success = true, anyBroken = false, anyWrong = false, anyMiss = false;
    for (var i = 0; i < this.bodies.length; i++) {
      var b = this.bodies[i];
      var status, basket = -1;
      if (b.state === "broken") { status = "broken"; anyBroken = true; }
      else {
        basket = this.basketOf(b);
        if (basket < 0) { status = "miss"; anyMiss = true; }
        else if (layout.baskets[basket].color === b.color) status = "correct";
        else { status = "wrong"; anyWrong = true; }
      }
      if (status !== "correct") success = false;
      perRope.push({ status: status, basket: basket });
    }
    var reason = null;
    if (!success) {
      if (this.groups.length) reason = "tangle";
      else if (anyBroken) reason = "broken";
      else if (anyWrong) reason = "wrong";
      else if (anyMiss) reason = "miss";
    }
    this.done = true;
    this.result = { success: success, perRope: perRope, reason: reason, time: this.time, gems: this.gemCount, gemTotal: this.gemTotal };
    this.emit({ type: "done", result: this.result });
  };

  /** Runs a whole drop headlessly and returns the result (used by the level lab). */
  function runToEnd(layout, placement, phys, board, dtMs, t0) {
    var sim = new DropSimulation(layout, placement, phys, board, t0);
    var guard = 0;
    while (!sim.done && guard++ < 100000) {
      sim.step(dtMs);
      sim.events.length = 0;
    }
    return sim.result;
  }

  /**
   * Aim preview: drops rope k's object alone from (x, y) through the world
   * (static and moving obstacles, portals, gates, fans) with the exact same
   * physics as the real drop. t0 = obstacle clock when the object lets go.
   * Only the other objects are left out.
   * Returns { pts: [x0, y0, x1, y1, ...] (NaN pair = warp jump), basket,
   * color, broken, x, y, used (bitmask of obstacles it hit / passed),
   * dyn (path came within reach of a moving obstacle: depends on timing),
   * dynIdx (index into pts where that first happened, -1 if never) }.
   */
  var TRACE_MAX_PTS = 400;
  function trace(layout, k, x, y, phys, board, dtMs, out, t0) {
    t0 = t0 || 0;
    out = out || {};
    var pts = out.pts || (out.pts = []);
    pts.length = 0;
    var sim = Object.create(DropSimulation.prototype);
    sim.layout = {
      statics: layout.statics, dynamics: layout.dynamics, triggers: layout.triggers,
      obstacles: layout.obstacles, baskets: layout.baskets,
    };
    sim.phys = phys; sim.board = board; sim.time = 0; sim.done = false;
    sim.events = []; sim.links = []; sim.groups = []; sim.cuts = [];
    sim.poses = layout.obstacles.map(function (ob) { return LL.obstaclePose(ob, t0); });
    sim.gems = {}; sim.gemCount = 0; sim.gemTotal = 0; sim.bubbles = {};
    var b = makeBody(k, layout.ropes[k], x, y, phys);
    b.state = "free";
    if (b.popSpeed) b.vy = -b.popSpeed;
    sim.bodies = [b];
    var dt = dtMs / 1000;
    var hasTrig = layout.triggers && layout.triggers.length;
    var steps = Math.ceil(phys.maxTime / dt);
    pts.push(x, y);
    out.used = 0;
    out.dyn = false;
    out.dynIdx = -1;
    var dyn = layout.dynamics, reach = LL.dynamicReach(layout), br = b.r;
    for (var s = 0; s < steps; s++) {
      sim.time += dt;
      for (var di = 0; di < dyn.length; di++) {
        var oi = dyn[di], rb = reach[di];
        LL.obstaclePose(layout.obstacles[oi], t0 + sim.time, sim.poses[oi]);
        if (!out.dyn && b.x + br > rb.minX && b.x - br < rb.maxX && b.y + br > rb.minY && b.y - br < rb.maxY) {
          out.dyn = true;
          out.dynIdx = pts.length;
        }
      }
      sim._integrate(b, dt);
      b.contact = false;
      if (b.state === "free") sim._collideWorld(b, dt);
      if (hasTrig && b.state === "free" && b.stuckTo < 0) sim._triggers(b, dt);
      b.py = b.y;
      for (var e = 0; e < sim.events.length; e++) {
        var et = sim.events[e].type;
        if (sim.events[e].obstacle >= 0 && et !== "gem") out.used |= 1 << Math.min(30, sim.events[e].obstacle);
        if (et === "warp" && pts.length < TRACE_MAX_PTS * 2) {
          var ev = sim.events[e];
          pts.push(ev.x + (b.x - ev.tx), ev.y + (b.y - ev.ty), NaN, NaN);
        }
      }
      sim.events.length = 0;
      sim._settle(dt);
      if (b.state !== "free") break;
      if (s % 3 === 2 && pts.length < TRACE_MAX_PTS * 2) pts.push(b.x, b.y);
    }
    if (b.state !== "broken") pts.push(b.x, b.y);
    out.broken = b.state === "broken";
    out.basket = out.broken ? -1 : sim.basketOf(b);
    out.color = b.color;
    out.x = b.x; out.y = b.y;
    return out;
  }

  root.DropSimulation = {
    create: function (layout, placement, phys, board, t0) { return new DropSimulation(layout, placement, phys, board, t0); },
    runToEnd: runToEnd,
    trace: trace,
  };
})(typeof window !== "undefined" ? window : globalThis);
