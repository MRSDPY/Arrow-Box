/*
 * Level layout — turns a level definition from assets/Data/levels.json into
 * world-space pegs, ropes, baskets, obstacles and colliders, and analyses rope
 * placements (tangles, which basket each object lines up with, fragile safety).
 *
 * Shared by the game, the renderer, the drop simulation and tools/levelLab.html.
 */
(function (root) {
  "use strict";

  var RG = root.RopeGeometry;
  var TWO_PI = Math.PI * 2;

  function laneX(board, lane) {
    return board.lanes.x0 + lane * board.lanes.dx;
  }

  function capsule(ax, ay, bx, by, r, kind, extra) {
    var c = {
      shape: "capsule", ax: ax, ay: ay, bx: bx, by: by, r: r, kind: kind,
      obstacle: -1, basket: -1,
      minX: Math.min(ax, bx) - r, maxX: Math.max(ax, bx) + r,
      minY: Math.min(ay, by) - r, maxY: Math.max(ay, by) + r,
    };
    if (extra) for (var k in extra) c[k] = extra[k];
    return c;
  }

  function circle(x, y, r, kind, extra) {
    var c = {
      shape: "circle", ax: x, ay: y, bx: x, by: y, r: r, kind: kind,
      obstacle: -1, basket: -1,
      minX: x - r, maxX: x + r, minY: y - r, maxY: y + r,
    };
    if (extra) for (var k in extra) c[k] = extra[k];
    return c;
  }

  function buildObstacle(def, board) {
    var kind = def.kind;
    if (kind === "bumper") {
      return { kind: kind, x: laneX(board, def.lane), y: def.y, r: def.r || 30 };
    }
    if (kind === "ramp") {
      return {
        kind: kind,
        ax: laneX(board, def.from[0]), ay: def.from[1],
        bx: laneX(board, def.to[0]), by: def.to[1],
        r: def.r || 12,
      };
    }
    if (kind === "mover") {
      return {
        kind: kind, cx: laneX(board, def.lane), y: def.y,
        hl: (def.length || 160) / 2, r: def.r || 13,
        amp: (def.amp || 1.5) * board.lanes.dx, period: def.period || 1.6, phase: def.phase || 0,
      };
    }
    // Pass-through triggers (no collider): warp portal pair, paint gate, bonus gem.
    if (kind === "portal") {
      return {
        kind: kind, x: laneX(board, def.lane), y: def.y,
        tx: laneX(board, def.toLane), ty: def.toY, r: def.r || 62,
      };
    }
    if (kind === "gate") {
      return { kind: kind, x: laneX(board, def.lane), y: def.y, hw: (def.width || 170) / 2, color: def.color };
    }
    // Bubble: catches the first object, floats it up (rise px/s) and sideways (drift px/s,
    // + = right) for `hold` s, then pops.
    if (kind === "bubble") {
      return { kind: kind, x: laneX(board, def.lane), y: def.y, r: def.r || 70, rise: def.rise || 170, hold: def.hold || 1, drift: def.drift || 0 };
    }
    if (kind === "gem") {
      return { kind: kind, x: laneX(board, def.lane), y: def.y, r: def.r || 30 };
    }
    // Conveyor belt: flat bar whose surface carries objects sideways (speed > 0 = right).
    if (kind === "conveyor") {
      var chl = (def.length || 220) / 2, ccx = laneX(board, def.lane);
      return {
        kind: kind, x: ccx, y: def.y, hl: chl, r: def.r || 16, speed: def.speed || 420,
        ax: ccx - chl, ay: def.y, bx: ccx + chl, by: def.y,
      };
    }
    // Spring pad: launches anything landing on it off its face at `power` (world units / s).
    // angle (degrees, default 25): positive tilts the pad to fling objects right, negative left.
    if (kind === "spring") {
      var shl = (def.width || 130) / 2, scx = laneX(board, def.lane);
      var sa = ((def.angle == null ? 25 : def.angle) * Math.PI) / 180;
      var sc = Math.cos(sa) * shl, ss = Math.sin(sa) * shl;
      return {
        kind: kind, x: scx, y: def.y, hl: shl, r: def.r || 12, power: def.power || 1150, angle: sa,
        ax: scx - sc, ay: def.y - ss, bx: scx + sc, by: def.y + ss,
      };
    }
    // Fan: pass-through wind zone pushing objects sideways (dir 1 = right, -1 = left).
    if (kind === "fan") {
      return {
        kind: kind, x: laneX(board, def.lane), y: def.y,
        hw: (def.width || 260) / 2, hh: (def.height || 200) / 2,
        dir: def.dir === -1 ? -1 : 1, force: def.force || 2600,
      };
    }
    // Lift: platform bobbing up and down (amp in world units).
    if (kind === "lift") {
      return {
        kind: kind, cx: laneX(board, def.lane), x: laneX(board, def.lane), y: def.y,
        hl: (def.length || 150) / 2, r: def.r || 13,
        amp: def.amp || 80, period: def.period || 2, phase: def.phase || 0,
      };
    }
    // Pendulum: bar hanging from a pivot at (lane, y), swinging +-amp degrees.
    if (kind === "pendulum") {
      return {
        kind: kind, x: laneX(board, def.lane), y: def.y, len: def.length || 190, r: def.r || 14,
        bob: def.bob || 30, amp: ((def.amp || 55) * Math.PI) / 180, period: def.period || 2.2, phase: def.phase || 0,
      };
    }
    // Trapdoor: flap hinged at (lane, y) reaching `length` to one side (side 1 = right),
    // swinging down open (open degrees) and shut again every `period` seconds.
    if (kind === "door") {
      return {
        kind: kind, x: laneX(board, def.lane), y: def.y, len: def.length || 170, r: def.r || 12,
        side: def.side === -1 ? -1 : 1, open: ((def.open || 85) * Math.PI) / 180,
        period: def.period || 2.6, phase: def.phase || 0,
      };
    }
    if (kind === "spinner") {
      return {
        kind: kind, x: laneX(board, def.lane), y: def.y,
        hl: (def.length || 200) / 2, r: def.r || 13,
        speed: def.speed || 3, angle0: ((def.angle || 0) * Math.PI) / 180,
      };
    }
    return null;
  }

  /**
   * Pose of a (possibly moving) obstacle at simulation time t (seconds since
   * DROP). Moving obstacles sit at their t = 0 pose during the puzzle phase.
   */
  function obstaclePose(ob, t, out) {
    out = out || {};
    out.vx = 0; out.vy = 0; out.omega = 0; out.px = 0; out.py = 0;
    if (ob.kind === "bumper") {
      out.ax = out.bx = ob.x; out.ay = out.by = ob.y;
    } else if (ob.kind === "ramp" || ob.kind === "conveyor" || ob.kind === "spring") {
      out.ax = ob.ax; out.ay = ob.ay; out.bx = ob.bx; out.by = ob.by;
      if (ob.kind === "conveyor") out.vx = ob.speed;
    } else if (ob.kind === "portal" || ob.kind === "gate" || ob.kind === "gem" || ob.kind === "fan" || ob.kind === "bubble") {
      out.ax = out.bx = ob.x; out.ay = out.by = ob.y;
    } else if (ob.kind === "mover") {
      var w = TWO_PI / ob.period;
      var ph = w * t + ob.phase * TWO_PI;
      var cx = ob.cx + ob.amp * Math.sin(ph);
      out.ax = cx - ob.hl; out.bx = cx + ob.hl; out.ay = out.by = ob.y;
      out.vx = ob.amp * w * Math.cos(ph);
      out.px = cx; out.py = ob.y;
    } else if (ob.kind === "lift") {
      var lw = TWO_PI / ob.period;
      var lph = lw * t + ob.phase * TWO_PI;
      var ly = ob.y + ob.amp * Math.sin(lph);
      out.ax = ob.cx - ob.hl; out.bx = ob.cx + ob.hl; out.ay = out.by = ly;
      out.vy = ob.amp * lw * Math.cos(lph);
      out.px = ob.cx; out.py = ly;
    } else if (ob.kind === "pendulum") {
      var pw = TWO_PI / ob.period;
      var pph = pw * t + ob.phase * TWO_PI;
      var pa = ob.amp * Math.sin(pph);
      out.ax = ob.x; out.ay = ob.y;
      out.bx = ob.x + Math.sin(pa) * ob.len; out.by = ob.y + Math.cos(pa) * ob.len;
      // Bar direction (sin a, cos a) turns the other way to screen rotation.
      out.angle = -pa; out.omega = -ob.amp * pw * Math.cos(pph);
      out.px = ob.x; out.py = ob.y;
    } else if (ob.kind === "door") {
      var dw = TWO_PI / ob.period;
      var dph = dw * t + ob.phase * TWO_PI;
      var ds = Math.sin(dph) * 1.6;
      var f = ds > 1 ? 1 : ds < -1 ? -1 : ds;
      var th = ob.open * (f * 0.5 + 0.5);
      var dth = Math.abs(ds) < 1 ? ob.open * 0.8 * dw * Math.cos(dph) : 0;
      out.ax = ob.x; out.ay = ob.y;
      out.bx = ob.x + ob.side * Math.cos(th) * ob.len; out.by = ob.y + Math.sin(th) * ob.len;
      out.angle = ob.side * th; out.omega = ob.side * dth;
      out.px = ob.x; out.py = ob.y;
      out.openness = f * 0.5 + 0.5;
    } else if (ob.kind === "spinner") {
      var a = ob.angle0 + ob.speed * t;
      var c = Math.cos(a) * ob.hl, s = Math.sin(a) * ob.hl;
      out.ax = ob.x - c; out.ay = ob.y - s; out.bx = ob.x + c; out.by = ob.y + s;
      out.omega = ob.speed; out.px = ob.x; out.py = ob.y;
      out.angle = a;
    }
    return out;
  }

  function fragileSafeY(rope, board, phys, basket) {
    var obj = phys.objects[rope.object];
    if (!obj || !obj.fragile) return null;
    var rt = phys.ropes[rope.type] || {};
    if (rt.drag) return -Infinity;
    var g = phys.gravity * (rt.gravityScale || 1);
    var v = (obj.breakSpeed || phys.defaultBreakSpeed) * 0.97;
    var pop = rt.popSpeed || 0;
    var landingY = basket.bottomY - board.basket.wall - obj.radius;
    // Height reachable from rest (plus any upward pop) without exceeding v on landing.
    var drop = (v * v - pop * pop) / (2 * g);
    return landingY - drop;
  }

  /**
   * def: one entry of levels.json. number: 1-based level number shown to the player.
   */
  function build(def, number, board, phys, visuals) {
    var pegs = [];
    var pegMap = {};
    var cols = board.pegs.cols;
    var list = def.pegs;
    if (!list) {
      list = [];
      var rows = Math.max(1, Math.min(board.pegs.rows, def.rows || board.pegs.rows));
      for (var r = 0; r < rows; r++) for (var c = 0; c < cols; c++) list.push([c, r]);
    }
    var maxRow = 0;
    list.forEach(function (cr) {
      var id = pegs.length;
      pegs.push({
        id: id, col: cr[0], row: cr[1],
        x: board.pegs.x0 + cr[0] * board.pegs.dx,
        y: board.pegs.y0 + cr[1] * board.pegs.dy,
      });
      pegMap[cr[0] + "," + cr[1]] = id;
      if (cr[1] > maxRow) maxRow = cr[1];
    });

    function pegAt(col, row) {
      var id = pegMap[col + "," + row];
      return id === undefined ? -1 : id;
    }

    var ropes = def.ropes.map(function (rd, i) {
      var st = rd.start, so = rd.solution || rd.start;
      return {
        index: i, color: rd.color, object: rd.object, type: rd.type || "normal",
        start: { a: pegAt(st[0], st[1]), b: pegAt(st[2], st[3]) },
        solution: { a: pegAt(so[0], so[1]), b: pegAt(so[2], so[3]) },
        safeY: null,
      };
    });

    var bw = board.basket.width, bh = board.basket.height, wall = board.basket.wall;
    var rimY = board.basket.rimY, bottomY = rimY + bh;
    var baskets = def.baskets.map(function (bd, i) {
      var x = laneX(board, bd.lane);
      var owner = -1;
      ropes.forEach(function (rp) { if (rp.color === bd.color) owner = rp.index; });
      return {
        index: i, color: bd.color, lane: bd.lane, x: x,
        object: owner >= 0 ? ropes[owner].object : null, owner: owner,
        left: x - bw / 2, right: x + bw / 2,
        innerLeft: x - bw / 2 + wall * 2, innerRight: x + bw / 2 - wall * 2,
        rimY: rimY, bottomY: bottomY,
      };
    });

    ropes.forEach(function (rp) {
      var basket = null;
      baskets.forEach(function (b) { if (b.color === rp.color) basket = b; });
      rp.basket = basket ? basket.index : -1;
      if (basket) rp.safeY = fragileSafeY(rp, board, phys, basket);
    });

    var obstacles = (def.obstacles || []).map(function (od) { return buildObstacle(od, board); })
      .filter(function (o) { return !!o; });

    var W = board.world.width;
    var statics = [];
    statics.push(capsule(-10, board.sideWallTop, -10, board.floorY, 10, "wall"));
    statics.push(capsule(W + 10, board.sideWallTop, W + 10, board.floorY, 10, "wall"));
    statics.push(capsule(-200, board.floorY + 30, W + 200, board.floorY + 30, 30, "floor"));
    baskets.forEach(function (b) {
      var lx = b.left + wall, rx = b.right - wall;
      statics.push(capsule(lx, rimY, lx, bottomY, wall, "basket", { basket: b.index, part: "wall" }));
      statics.push(capsule(rx, rimY, rx, bottomY, wall, "basket", { basket: b.index, part: "wall" }));
      statics.push(capsule(lx, bottomY, rx, bottomY, wall, "basket", { basket: b.index, part: "floor" }));
    });
    var dynamics = [];
    var triggers = [];
    obstacles.forEach(function (ob, i) {
      if (ob.kind === "bumper") statics.push(circle(ob.x, ob.y, ob.r, "bumper", { obstacle: i }));
      else if (ob.kind === "ramp") statics.push(capsule(ob.ax, ob.ay, ob.bx, ob.by, ob.r, "ramp", { obstacle: i }));
      else if (ob.kind === "conveyor") statics.push(capsule(ob.ax, ob.ay, ob.bx, ob.by, ob.r, "conveyor", { obstacle: i, svx: ob.speed, svy: 0 }));
      else if (ob.kind === "spring") statics.push(capsule(ob.ax, ob.ay, ob.bx, ob.by, ob.r, "spring", { obstacle: i, power: ob.power }));
      else if (ob.kind === "portal" || ob.kind === "gate" || ob.kind === "gem" || ob.kind === "fan" || ob.kind === "bubble") triggers.push(i);
      else dynamics.push(i);
    });

    var themes = (visuals && visuals.themes) || [{}];
    var theme = typeof def.theme === "number" ? def.theme : Math.floor((number - 1) / 5);
    theme = ((theme % themes.length) + themes.length) % themes.length;

    var lastRowY = board.pegs.y0 + maxRow * board.pegs.dy;
    var panel = {
      x: board.panel.x, y: board.panel.y, w: board.panel.w,
      h: Math.min(board.panel.h, lastRowY + 78 - board.panel.y),
      radius: board.panel.radius,
    };

    return {
      def: def, id: def.levelId, number: number,
      moves: def.moves, par: def.par || 1, hint: !!def.hint, theme: theme,
      pegs: pegs, pegAt: pegAt, ropes: ropes, baskets: baskets,
      obstacles: obstacles, statics: statics, dynamics: dynamics, triggers: triggers, panel: panel,
    };
  }

  /** Portal entry radius as a fraction of its drawn radius (shared by sim + prediction). */
  var PORTAL_CATCH = 0.8;

  /**
   * Straight-drop prediction that follows paint gates and warp portals.
   * Returns { segs: [{x, y0, y1}], x, y, hit, color, warps } where y is the
   * object's centre at first solid contact and color is the colour it lands with.
   */
  function predictPath(layout, x, y, r, color, out) {
    out = out || {};
    out.segs = out.segs || [];
    out.segs.length = 0;
    out.warps = 0;
    var g = out._g || (out._g = {});
    var obs = layout.obstacles, trig = layout.triggers || [];
    for (var step = 0; step < 6; step++) {
      dropGuide(layout, x, y, r, g);
      var limit = isFinite(g.y) ? g.y : Infinity;
      var best = null, bestY = limit;
      for (var t = 0; t < trig.length; t++) {
        var ob = obs[trig[t]];
        if (ob.kind === "gate") {
          if (ob.color !== color && Math.abs(x - ob.x) <= ob.hw && ob.y > y && ob.y <= bestY) { best = ob; bestY = ob.y; }
        } else if (ob.kind === "portal") {
          var R = ob.r * PORTAL_CATCH, dx = x - ob.x;
          if (Math.abs(dx) >= R) continue;
          var ey = ob.y - Math.sqrt(R * R - dx * dx);
          if (ey > y && ey < bestY) { best = ob; bestY = ey; }
        }
      }
      if (best && best.kind === "gate") {
        color = best.color;
        continue;
      }
      if (best && best.kind === "portal") {
        out.segs.push({ x: x, y0: y, y1: bestY });
        var ddx = x - best.x, ddy = bestY - best.y;
        x = best.tx + ddx;
        y = best.ty + ddy;
        out.warps++;
        continue;
      }
      out.segs.push({ x: x, y0: y, y1: limit });
      break;
    }
    out.x = x;
    out.y = g.y;
    out.hit = g.hit;
    out.color = color;
    return out;
  }

  function placementFrom(layout, key) {
    return layout.ropes.map(function (rp) { return { a: rp[key].a, b: rp[key].b }; });
  }

  function clonePlacement(p) {
    return p.map(function (e) { return { a: e.a, b: e.b }; });
  }

  function placementCoords(layout, placement, out) {
    out = out || new Float64Array(layout.ropes.length * 4);
    for (var i = 0; i < placement.length; i++) {
      var pa = layout.pegs[placement[i].a], pb = layout.pegs[placement[i].b];
      out[i * 4] = pa.x; out[i * 4 + 1] = pa.y; out[i * 4 + 2] = pb.x; out[i * 4 + 3] = pb.y;
    }
    return out;
  }

  function basketIndexAtX(layout, x) {
    for (var i = 0; i < layout.baskets.length; i++) {
      var b = layout.baskets[i];
      if (x > b.innerLeft && x < b.innerRight) return i;
    }
    return -1;
  }

  function createAnalysis(layout, board) {
    var n = layout.ropes.length;
    var per = board.rope.samplesPerSegment;
    var a = {
      n: n, per: per,
      shapes: [], polys: [], hang: [], objX: new Float64Array(n), objY: new Float64Array(n),
      crossings: [], tangled: new Uint8Array(n), cut: new Uint8Array(n),
      aligned: new Uint8Array(n), eggSafe: new Uint8Array(n), target: new Int16Array(n),
      alignedCount: 0, tangleCount: 0, solved: false,
    };
    for (var i = 0; i < n; i++) {
      a.shapes.push({});
      a.polys.push({ pts: new Float64Array((per * 2 + 1) * 2), count: 0 });
      a.hang.push({ x: 0, y: 0 });
    }
    return a;
  }

  var _hp = { x: 0, y: 0 };
  var _pp = {};

  /**
   * coords: [ax, ay, bx, by] per rope. hangOverride (optional): array of {x, y}
   * hook points to shape the ropes through (the renderer passes swinging objects).
   */
  function analyze(layout, coords, board, phys, a, hangOverride) {
    a = a || createAnalysis(layout, board);
    var n = layout.ropes.length;
    for (var i = 0; i < n; i++) {
      var ax = coords[i * 4], ay = coords[i * 4 + 1], bx = coords[i * 4 + 2], by = coords[i * 4 + 3];
      RG.hangPoint(board, ax, ay, bx, by, _hp);
      a.hang[i].x = _hp.x; a.hang[i].y = _hp.y;
      var obj = phys.objects[layout.ropes[i].object];
      a.objX[i] = _hp.x;
      a.objY[i] = _hp.y + board.rope.hookLength + obj.radius;
      var h = hangOverride ? hangOverride[i] : _hp;
      RG.ropeShape(board, ax, ay, h.x, h.y, bx, by, a.shapes[i]);
      a.polys[i].count = RG.sampleShape(a.shapes[i], a.per, a.polys[i].pts);
    }
    RG.findCrossings(a.polys, a.crossings);
    a.tangled.fill(0); a.cut.fill(0);
    a.tangleCount = 0;
    for (var c = 0; c < a.crossings.length; c++) {
      var cr = a.crossings[c];
      var cutI = layout.ropes[cr.i].type === "cutter", cutJ = layout.ropes[cr.j].type === "cutter";
      cr.cut = cutI || cutJ;
      if (cr.cut) {
        if (cutI) a.cut[cr.j] = 1;
        if (cutJ) a.cut[cr.i] = 1;
      } else {
        a.tangled[cr.i] = 1; a.tangled[cr.j] = 1;
        a.tangleCount++;
      }
    }
    a.alignedCount = 0;
    var solved = a.tangleCount === 0;
    for (var k = 0; k < n; k++) {
      var rope = layout.ropes[k];
      var r = phys.objects[rope.object].radius;
      var fx = a.objX[k], fcol = rope.color;
      if (layout.triggers && layout.triggers.length) {
        predictPath(layout, a.objX[k], a.objY[k], r, rope.color, _pp);
        fx = _pp.x; fcol = _pp.color;
      }
      var bi = basketIndexAtX(layout, fx);
      a.target[k] = bi;
      var ok = false;
      if (bi >= 0 && layout.baskets[bi].color === fcol) {
        var b = layout.baskets[bi];
        ok = Math.abs(fx - b.x) <= (b.innerRight - b.innerLeft) / 2 - r + 2;
      }
      a.aligned[k] = ok ? 1 : 0;
      a.eggSafe[k] = rope.safeY === null || a.objY[k] >= rope.safeY ? 1 : 0;
      if (ok && !a.tangled[k]) a.alignedCount++;
      if (!ok || !a.eggSafe[k]) solved = false;
    }
    a.solved = solved;
    return a;
  }

  function consider(out, y, y0, s) {
    if (y > y0 && y < out.y) { out.y = y; out.hit = s; }
  }

  /**
   * Where a circle of radius r at (x, y0) first touches a static collider when
   * moved straight down. Moving obstacles are ignored (they have not moved yet).
   * out.y = centre y at contact; out.hit = the collider (or null).
   */
  function dropGuide(layout, x, y0, r, out) {
    out = out || {};
    out.y = Infinity; out.hit = null;
    var statics = layout.statics;
    for (var i = 0; i < statics.length; i++) {
      var s = statics[i];
      var R = r + s.r, dx;
      if (x < s.minX - r || x > s.maxX + r) continue;
      dx = x - s.ax;
      if (Math.abs(dx) < R) consider(out, s.ay - Math.sqrt(R * R - dx * dx), y0, s);
      if (s.shape === "circle") continue;
      dx = x - s.bx;
      if (Math.abs(dx) < R) consider(out, s.by - Math.sqrt(R * R - dx * dx), y0, s);
      var ex = s.bx - s.ax, ey = s.by - s.ay;
      if (Math.abs(ex) < 1e-6) continue;
      var len = Math.sqrt(ex * ex + ey * ey);
      var nx = ey / len, ny = -ex / len;
      if (ny > 0) { nx = -nx; ny = -ny; }
      var t = (x - s.ax - R * nx) / ex;
      if (t >= 0 && t <= 1) consider(out, s.ay + t * ey + R * ny, y0, s);
    }
    return out;
  }

  /** Obstacles whose riders turn with them (stuck objects, surface velocity from omega). */
  function isRotating(ob) {
    return ob.kind === "spinner" || ob.kind === "pendulum" || ob.kind === "door";
  }

  /** Repeat time (s) of a moving obstacle, 0 for static ones. */
  function obstaclePeriod(ob) {
    if (ob.kind === "spinner") return Math.abs(TWO_PI / ob.speed);
    return ob.period || 0;
  }

  /** Per dynamic obstacle: AABB of everywhere it can sweep (cached on the layout). */
  function dynamicReach(layout) {
    if (layout._reach) return layout._reach;
    layout._reach = layout.dynamics.map(function (oi) {
      var ob = layout.obstacles[oi], p = {};
      var box = { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity };
      var T = obstaclePeriod(ob) || 1;
      for (var k = 0; k < 48; k++) {
        obstaclePose(ob, (k / 48) * T, p);
        box.minX = Math.min(box.minX, p.ax, p.bx); box.maxX = Math.max(box.maxX, p.ax, p.bx);
        box.minY = Math.min(box.minY, p.ay, p.by); box.maxY = Math.max(box.maxY, p.ay, p.by);
      }
      var pad = ob.r + (ob.bob || 0) + 4;
      box.minX -= pad; box.maxX += pad; box.minY -= pad; box.maxY += pad;
      return box;
    });
    return layout._reach;
  }

  /** Clock span after which every moving obstacle repeats together (capped). */
  function cyclePeriod(layout) {
    var T = 0;
    layout.dynamics.forEach(function (oi) { T = Math.max(T, obstaclePeriod(layout.obstacles[oi])); });
    return T;
  }

  root.LevelLayout = {
    isRotating: isRotating,
    obstaclePeriod: obstaclePeriod,
    dynamicReach: dynamicReach,
    cyclePeriod: cyclePeriod,
    laneX: laneX,
    build: build,
    dropGuide: dropGuide,
    predictPath: predictPath,
    PORTAL_CATCH: PORTAL_CATCH,
    obstaclePose: obstaclePose,
    placementFrom: placementFrom,
    clonePlacement: clonePlacement,
    placementCoords: placementCoords,
    basketIndexAtX: basketIndexAtX,
    createAnalysis: createAnalysis,
    analyze: analyze,
  };
})(typeof window !== "undefined" ? window : globalThis);
