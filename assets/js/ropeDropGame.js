/*
 * Rope Drop — gameplay controller.
 *
 * Phases per level:  intro -> puzzle (drag anchors) -> drop (physics) -> outro -> ended
 * index.html owns the template lifecycle; it calls:
 *   RopeDropGame.init(opts)            once
 *   RopeDropGame.startLevel(level)     from startGame()
 *   RopeDropGame.update(dt)            from updateGame(dt)        (visuals, input feel, juice)
 *   RopeDropGame.updatePhysics(dt)     from updatePhysics(dt)     (fixed-step drop simulation)
 *   RopeDropGame.halt()                from levelComplete/levelFailed/quit
 * and receives opts.onWin(info) / opts.onFail(info) when a drop resolves.
 */
(function (root) {
  "use strict";

  var LL = root.LevelLayout;
  var DS = root.DropSimulation;
  var RG = root.RopeGeometry;

  var INTRO_TIME = 0.55;
  var SNAP_TIME = 0.34;
  var WIN_OUTRO = 0.65;
  var FAIL_OUTRO = 0.8;
  // Aim preview uses the real drop's physics sub-step so it lands where the drop will.
  var PC = root.PHYSICS_CONFIG || {};
  var TRACE_DT = (PC.fixedDtMs || 1000 / 60) / Math.max(1, PC.substeps | 0 || 1);

  // Items that get an explanatory coach tip on the level that introduces them
  // (texts: tip_<kind> / tipBody_<kind> in translations.js).
  var TIP_KINDS = [
    "bumper", "ramp", "conveyor", "portal", "gem", "spring", "mover", "gate", "fan", "door", "spinner",
    "lift", "pendulum", "bubble", "bouncy", "heavy", "balloon", "sticky", "cutter",
    "egg", "kitty", "cookie", "cupcake", "gift", "jelly", "watermelon",
  ];
  var MOVING_KINDS = ["mover", "spinner", "lift", "pendulum", "door"];
  var TIMING_TIP_KEY = "ropeDrop_timingTipDone";
  function timingTipDone() {
    try { return root.localStorage.getItem(TIMING_TIP_KEY) === "1"; } catch (e) { return false; }
  }
  function markTimingTipDone() {
    try { root.localStorage.setItem(TIMING_TIP_KEY, "1"); } catch (e) { /* storage blocked */ }
  }

  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

  var G = {
    ready: false,
    phase: "none",
    time: 0,
    phaseTime: 0,
    layout: null,
    placement: null,
    movesLeft: 0,
    movesUsed: 0,
    analysis: null,
    crossings: [],
    coords: null,
    hangs: [],
    scene: null,
    sim: null,
    drag: { active: false, anchor: -1, pointerId: -1, offX: 0, offY: 0, tx: 0, ty: 0, originPeg: -1, magnetPeg: -1, targetPeg: -1, lastLen: 0, lastStretch: 0 },
    freePegs: null,
    idleTime: 0,
    interacted: false,
    readyState: false,
    correctLanded: 0,
    fellSound: false,
    extraBought: false,
    hintsExhausted: false,
    hintsLeft: 0,
    paidHint: null,
    needsResize: true,
    pendingLevel: 0,
    guideOut: { y: 0, hit: null },
  };

  var opts = null;
  var renderer = null;
  var fx = null;
  var hand = null;
  var board, phys, visuals;
  var tmpPt = { x: 0, y: 0 };
  var tmpPose = {};

  function sfx(name, o) { if (opts.sound) opts.sound(name, o); }
  function buzz(type) { if (opts.haptic) opts.haptic(type); }
  function tr(key) { return opts.t ? opts.t(key) : key; }

  function init(o) {
    opts = o;
    board = o.board; phys = o.phys; visuals = o.visuals;
    renderer = root.BoardRenderer.create(o.canvas, { board: board, visuals: visuals, phys: phys });
    fx = root.FxParticles.create(480, 16);
    hand = root.TutorialHand.create();

    var c = o.canvas;
    c.addEventListener("pointerdown", onPointerDown);
    c.addEventListener("pointermove", onPointerMove);
    c.addEventListener("pointerup", onPointerUp);
    c.addEventListener("pointercancel", onPointerUp);
    c.addEventListener("lostpointercapture", onPointerUp);
    o.dropBtn.addEventListener("click", function () { drop(); });
    if (o.restartBtn) o.restartBtn.addEventListener("click", function () {
      if (G.phase !== "puzzle" && G.phase !== "intro") return;
      if (o.onRestart) o.onRestart();
    });
    if (o.extraBtn) o.extraBtn.addEventListener("click", buyExtra);
    if (o.hintBtn) o.hintBtn.addEventListener("click", buyHint);
    if (o.extraPriceEl && o.economy) o.extraPriceEl.textContent = String(o.economy.extraMoveCost);
    if (o.hintPriceEl && o.economy) o.hintPriceEl.textContent = String(o.economy.hintCost);
    if (root.ResizeObserver) {
      new root.ResizeObserver(function () { G.needsResize = true; }).observe(c);
    }
    root.addEventListener("resize", function () { G.needsResize = true; });
    root.LevelLoader.load().catch(function (err) { console.error("[RopeDrop] level data failed to load", err); });
    G.ready = true;
  }

  // ---------- Level setup ----------

  function startLevel(levelNumber) {
    G.pendingLevel = levelNumber;
    G.phase = "loading";
    setDropState(false, false);
    root.LevelLoader.load().then(function () {
      if (G.pendingLevel !== levelNumber) return;
      var def = root.LevelLoader.getDef(levelNumber);
      if (!def) return;
      setupLevel(LL.build(def, levelNumber, board, phys, visuals));
    });
  }

  function setupLevel(layout) {
    G.layout = layout;
    if (opts.onLevelStart) opts.onLevelStart({ number: layout.number, par: layout.par, moves: layout.moves, theme: layout.theme, intro: layout.def.intro || null });
    G.placement = LL.placementFrom(layout, "start");
    G.movesLeft = layout.moves;
    G.movesUsed = 0;
    G.time = 0;
    G.phase = "intro";
    G.phaseTime = 0;
    G.sim = null;
    G.idleTime = 0;
    G.interacted = false;
    G.readyState = false;
    G.correctLanded = 0;
    G.fellSound = false;
    G.extraBought = false;
    G.hintsLeft = hintAllowance(layout.number);
    G.hintsExhausted = G.hintsLeft <= 0;
    G.paidHint = null;
    G.drag.active = false;
    G.coords = LL.placementCoords(layout, G.placement);
    G.analysis = LL.createAnalysis(layout, board);
    LL.analyze(layout, G.coords, board, phys, G.analysis);
    G.freePegs = new Uint8Array(layout.pegs.length);
    G.traces = [];
    // Obstacle clock: moving gadgets animate during the puzzle and the drop picks up from here.
    G.obsT = 0;
    G.timing = null;
    G.spot = null;
    G.spotShown = false;

    var n = layout.ropes.length;
    var anchors = [], ropes = [], objects = [], baskets = [], guides = [];
    G.hangs = [];
    for (var i = 0; i < n; i++) {
      var pl = G.placement[i];
      [pl.a, pl.b].forEach(function (pegId, end) {
        var peg = layout.pegs[pegId];
        anchors.push({ rope: i, end: end, x: peg.x, y: peg.y, scale: 0, scaleV: 0, lift: 0, locked: false, delay: 0.04 + (i * 2 + end) * 0.05 });
      });
      var r = phys.objects[layout.ropes[i].object].radius;
      var ox = G.analysis.objX[i], oy = G.analysis.objY[i];
      objects.push({
        x: ox, y: oy - 620 - i * 70, vx: 0, vy: 0, r: r, angle: 0,
        sx: 1, sy: 1, squash: 0, squashV: 0, speed: 0, expr: "idle", blink: 1.5 + Math.random() * 2, blinkT: 0,
        alpha: 1, visible: true, broken: false, hop: 0, hopV: 0, spin: 0, color: null,
      });
      ropes.push({ hx: ox, hy: oy - r - board.rope.hookLength, state: "attached", snapT: 0, splitX: 0, splitY: 0, dashOffset: 0 });
      G.hangs.push({ x: ox, y: oy - r - board.rope.hookLength });
      guides.push({ visible: false, x: 0, y0: 0, y1: 0, good: false, risky: false, segs: [], pts: null, color: null, warps: 0 });
    }
    layout.baskets.forEach(function (b, k) {
      baskets.push({ scale: 0, scaleV: 0, glow: 0, check: 0, shake: 0, squash: 0, squashV: 0, delay: 0.15 + k * 0.07 });
    });

    G.scene = {
      layout: layout, analysis: G.analysis, time: 0, phase: "intro",
      anchors: anchors, ropes: ropes, objects: objects, baskets: baskets, guides: guides,
      crossings: G.analysis.crossings, knots: [],
      obstacleFlash: new Float32Array(layout.obstacles.length), obstacleT: 0,
      drag: { active: false, free: G.freePegs, targetPeg: -1, color: "" },
      showGuides: true, fx: fx, hand: hand, newTag: null, gemTaken: {}, bubbleRide: {}, bubblePopped: {},
    };
    // New item on this level: a coach tip points at it and explains it (replaces the NEW! tag).
    var intro = layout.def.intro;
    G.tip = intro && TIP_KINDS.indexOf(intro) >= 0 ? { kind: intro, t: 0, done: false } : null;
    if (intro && !G.tip) G.scene.newTag = { text: tr("newTag"), x: 0, y: 0, alpha: 0, t: 0, kind: intro };
    // Timing-bar tips: on levels introducing a moving gadget, and on any timing level
    // until the player has won one.
    G.timingTips = LL.cyclePeriod(layout) > 0 && (MOVING_KINDS.indexOf(intro) >= 0 || !timingTipDone());
    G.scene.coach = layout.number <= 2 || G.tip || G.timingTips ? { title: "", body: "", x: 500, y: 400, alpha: 0, t: 0 } : null;

    renderer.setLayout(layout);
    fx.clear();
    hand.hide();
    updateMovesUi(false);
    setDropState(false, false);
    G.needsResize = true;
    resize();
  }

  function resize() {
    G.needsResize = false;
    var c = opts.canvas;
    var w = c.clientWidth, h = c.clientHeight;
    if (!w || !h) { G.needsResize = true; return; }
    var cr = c.getBoundingClientRect();
    var top = 0, bottom = 0;
    if (opts.topEl) {
      var tr_ = opts.topEl.getBoundingClientRect();
      top = Math.max(0, tr_.bottom - cr.top + 10);
    }
    if (opts.dropBtn) {
      var br = opts.dropBtn.getBoundingClientRect();
      bottom = Math.max(0, cr.bottom - br.top - 12);
    }
    var ratio = w / h;
    if (ratio <= 9 / 19 && ratio >= 9 / 21) top += Math.round(h * 0.035);
    renderer.resize(w, h, top, bottom);
    if (opts.onResize) opts.onResize({ floorY: renderer.oy + board.floorY * renderer.scale, height: h, width: w });
  }

  // ---------- UI helpers ----------

  function updateMovesUi(pop) {
    var el = opts.movesEl;
    opts.movesValueEl.textContent = String(G.movesLeft);
    el.classList.toggle("rd-moves-zero", G.movesLeft <= 0);
    el.classList.toggle("rd-moves-low", G.movesLeft === 1);
    if (pop) {
      el.classList.remove("rd-moves-pop");
      void el.offsetWidth;
      el.classList.add("rd-moves-pop");
    }
  }

  function shakeMovesUi() {
    var el = opts.movesEl;
    el.classList.remove("rd-moves-shake");
    void el.offsetWidth;
    el.classList.add("rd-moves-shake");
  }

  var dropUi = { enabled: null, ready: null };

  function setDropState(enabled, ready) {
    ready = !!ready && enabled;
    if (dropUi.enabled === enabled && dropUi.ready === ready) return;
    dropUi.enabled = enabled;
    dropUi.ready = ready;
    var b = opts.dropBtn;
    b.classList.toggle("is-disabled", !enabled);
    b.classList.toggle("is-ready", ready);
    b.disabled = !enabled;
  }

  // ---------- Input ----------

  function anchorPeg(k) {
    var pl = G.placement[k >> 1];
    return (k & 1) ? pl.b : pl.a;
  }

  function computeFreePegs(except) {
    G.freePegs.fill(1);
    for (var k = 0; k < G.scene.anchors.length; k++) {
      if (k === except) continue;
      G.freePegs[anchorPeg(k)] = 0;
    }
  }

  function nearestFreePeg(x, y, maxDist) {
    var best = -1, bestD = maxDist * maxDist;
    var pegs = G.layout.pegs;
    for (var i = 0; i < pegs.length; i++) {
      if (!G.freePegs[i]) continue;
      var dx = pegs[i].x - x, dy = pegs[i].y - y;
      var d = dx * dx + dy * dy;
      if (d < bestD) { bestD = d; best = i; }
    }
    return best;
  }

  function onPointerDown(e) {
    if (G.spot && G.spot.on) {
      // First tap just closes the timing spotlight.
      e.preventDefault();
      G.spot.on = false;
      G.interacted = true;
      return;
    }
    if (G.phase !== "puzzle" || G.drag.active) return;
    renderer.refreshRect();
    var w = renderer.clientToWorld(e.clientX, e.clientY, tmpPt);
    var anchors = G.scene.anchors;
    var best = -1, bestD = board.anchor.grabRadius * board.anchor.grabRadius;
    for (var k = anchors.length - 1; k >= 0; k--) {
      var dx = anchors[k].x - w.x, dy = anchors[k].y - w.y;
      var d = dx * dx + dy * dy;
      if (d < bestD) { bestD = d; best = k; }
    }
    if (best < 0) return;
    e.preventDefault();
    G.interacted = true;
    G.idleTime = 0;
    hand.hide();
    if (G.movesLeft <= 0) {
      shakeMovesUi();
      buzz("error");
      sfx("sfx_place", { rate: 0.6, volume: 0.6 });
      fx.text(tr("noMoves"), anchors[best].x, anchors[best].y - 80, "#FF4D6D", "#FFFFFF", 44, 0.9);
      return;
    }
    var a = anchors[best];
    var d_ = G.drag;
    d_.active = true;
    d_.anchor = best;
    d_.pointerId = e.pointerId;
    d_.offX = a.x - w.x;
    d_.offY = a.y - w.y - 36;
    d_.tx = a.x; d_.ty = a.y;
    d_.originPeg = anchorPeg(best);
    d_.magnetPeg = d_.originPeg;
    d_.targetPeg = d_.originPeg;
    d_.lastLen = ropeLength(a.rope);
    d_.lastStretch = 0;
    computeFreePegs(best);
    G.scene.drag.active = true;
    G.scene.drag.color = G.layout.ropes[a.rope].color;
    G.scene.drag.targetPeg = d_.targetPeg;
    a.scaleV += 4;
    try { opts.canvas.setPointerCapture(e.pointerId); } catch (err) { /* capture unsupported */ }
    sfx("sfx_grab", { rate: 0.95 + Math.random() * 0.1 });
    buzz("tap");
  }

  function ropeLength(rope) {
    var A = G.scene.anchors[rope * 2], B = G.scene.anchors[rope * 2 + 1];
    return Math.hypot(B.x - A.x, B.y - A.y);
  }

  function onPointerMove(e) {
    var d = G.drag;
    if (!d.active || e.pointerId !== d.pointerId) return;
    var w = renderer.clientToWorld(e.clientX, e.clientY, tmpPt);
    var fxw = clamp(w.x + d.offX, 30, board.world.width - 30);
    var fyw = clamp(w.y + d.offY, 40, board.floorY - 60);
    var m = nearestFreePeg(fxw, fyw, board.anchor.magnetRadius);
    if (m >= 0) {
      var peg = G.layout.pegs[m];
      d.tx = fxw + (peg.x - fxw) * board.anchor.magnetPull;
      d.ty = fyw + (peg.y - fyw) * board.anchor.magnetPull;
    } else {
      d.tx = fxw; d.ty = fyw;
    }
    if (m >= 0 && m !== d.magnetPeg) {
      sfx("sfx_tick", { rate: 0.9 + (G.layout.pegs[m].row * 0.08), volume: 0.7 });
    }
    d.magnetPeg = m;
    d.targetPeg = nearestFreePeg(d.tx, d.ty, board.anchor.snapRadius);
    G.scene.drag.targetPeg = d.targetPeg;
  }

  function onPointerUp(e) {
    var d = G.drag;
    if (!d.active || (e.pointerId !== undefined && e.pointerId !== d.pointerId)) return;
    d.active = false;
    G.scene.drag.active = false;
    try { opts.canvas.releasePointerCapture(d.pointerId); } catch (err) { /* already released */ }
    var k = d.anchor;
    var a = G.scene.anchors[k];
    var peg = nearestFreePeg(d.tx, d.ty, board.anchor.snapRadius);
    if (peg < 0) peg = d.originPeg;
    var pl = G.placement[k >> 1];
    if (k & 1) pl.b = peg; else pl.a = peg;
    a.scaleV -= 5;
    G.idleTime = 0;
    if (peg !== d.originPeg && G.phase === "puzzle") {
      G.movesLeft--;
      G.movesUsed++;
      updateMovesUi(true);
      sfx("sfx_place", { rate: 0.95 + Math.random() * 0.1 });
      buzz("tap");
      var solvedNow = !LL.cyclePeriod(G.layout) && checkSolvedAt();
      if (G.timing) G.timing.praised = false;
      if (solvedNow) {
        sfx("sfx_ready", { volume: 0.7 });
        praise();
      }
    } else {
      sfx("sfx_place", { rate: 0.8, volume: 0.6 });
    }
  }

  var PRAISE = ["praiseNice", "praiseGreat", "praiseSweet"];
  var praiseIdx = 0;
  /** Board just became solvable: praise text over the board + glints on every object. */
  function praise() {
    var p = G.layout.panel;
    var key = PRAISE[praiseIdx++ % PRAISE.length];
    fx.text(tr(key), p.x + p.w / 2, p.y + p.h + 70, "#FFD23F", "#2A1470", 74, 1.1);
    G.scene.objects.forEach(function (o) {
      fx.burst("glint", o.x, o.y, 5, 220, "#FFFFFF", 0.6, 16, 0, 80);
    });
    fx.burst("glint", p.x + p.w / 2, p.y + p.h + 70, 8, 380, "#FFFFFF", 0.7, 18, 0, 0);
    buzz("success");
  }

  /** Whether the pegged placement looks solved (straight-drop prediction). */
  function checkSolvedAt() {
    var coords = LL.placementCoords(G.layout, G.placement);
    var an = LL.analyze(G.layout, coords, board, phys);
    if (an.tangleCount > 0) return false;
    for (var i = 0; i < G.layout.ropes.length; i++) {
      if (!guideFor(i, an.objX[i], an.objY[i], an, null)) return false;
    }
    return true;
  }

  // ---------- Drop ----------

  function drop() {
    if (G.phase !== "puzzle") return;
    if (G.spot) G.spot.on = false;
    if (G.drag.active) onPointerUp({ pointerId: G.drag.pointerId });
    G.phase = "drop";
    G.phaseTime = 0;
    G.scene.phase = "drop";
    G.scene.showGuides = false;
    G.scene.crossings = [];
    G.scene.drag.active = false;
    for (var k = 0; k < G.scene.anchors.length; k++) {
      var peg = G.layout.pegs[anchorPeg(k)];
      G.scene.anchors[k].x = peg.x;
      G.scene.anchors[k].y = peg.y;
    }
    G.sim = DS.create(G.layout, LL.clonePlacement(G.placement), phys, board, G.obsT);
    G.scene.baskets.forEach(function (b) { b.check = 0; });
    hand.hide();
    if (G.scene.coach) {
      G.scene.coach.alpha = 0;
      G.scene.coach.title = "";
      G.scene.coach.body = "";
    }
    setDropState(false, false);
    opts.dropBtn.classList.remove("is-pressed");
    void opts.dropBtn.offsetWidth;
    opts.dropBtn.classList.add("is-pressed");
    sfx("sfx_drop");
    buzz("heavy");
  }

  function updatePhysics(dt) {
    if (G.phase === "drop" && G.sim && !G.sim.done) G.sim.step(dt);
  }

  // ---------- Per-frame ----------

  function update(dt) {
    if (!G.layout || !G.scene) return;
    if (G.needsResize) resize();
    var dts = Math.min(dt, 50) / 1000;
    G.time += dts;
    G.phaseTime += dts;
    var sc = G.scene;
    sc.time = G.time;

    if (G.phase === "intro" && G.phaseTime >= INTRO_TIME) {
      G.phase = "puzzle";
      G.phaseTime = 0;
      sc.phase = "puzzle";
    }

    updateAnchors(dts);
    if (G.phase === "intro" || G.phase === "puzzle") {
      G.obsT += dts;
      sc.obstacleT = G.obsT;
      for (var i = 0; i < sc.anchors.length; i++) {
        var a = sc.anchors[i];
        G.coords[a.rope * 4 + a.end * 2] = a.x;
        G.coords[a.rope * 4 + a.end * 2 + 1] = a.y;
      }
      // Crossings come from the resting rope, not the swaying object, so the
      // tangle marks stay put instead of flickering as the objects swing.
      LL.analyze(G.layout, G.coords, board, phys, G.analysis);
      RG.clusterCrossings(G.analysis.crossings, G.crossings);
      sc.crossings = G.crossings;
      updateObjectsPuzzle(dts);
      updateGuides();
      updateHint(dts);
      updateCoach(dts);
      updateSpotlight(dts);
    } else if (G.phase === "drop" || G.phase === "outro") {
      if (G.sim) {
        sc.obstacleT = G.sim.t0 + G.sim.time;
        G.sim.drainEvents(onSimEvent);
      }
      updateObjectsDrop(dts);
      if (G.phase === "drop" && G.sim && G.sim.done) beginOutro(G.sim.result);
      if (G.phase === "outro") updateOutro(dts);
    }
    updateRopes(dts);
    updateBaskets(dts);
    updateNewTag(dts);
    for (var f = 0; f < sc.obstacleFlash.length; f++) sc.obstacleFlash[f] = Math.max(0, sc.obstacleFlash[f] - dts * 4);
    fx.update(dt);
    hand.update(dt);
    refreshAids();
    renderer.render(sc, dt);
  }

  function updateAnchors(dts) {
    var sc = G.scene, d = G.drag;
    var follow = 1 - Math.exp(-board.anchor.followRate * dts);
    var settle = 1 - Math.exp(-24 * dts);
    for (var k = 0; k < sc.anchors.length; k++) {
      var a = sc.anchors[k];
      var dragging = d.active && d.anchor === k;
      if (dragging) {
        a.x += (d.tx - a.x) * follow;
        a.y += (d.ty - a.y) * follow;
      } else if (G.phase === "intro" || G.phase === "puzzle") {
        var peg = G.layout.pegs[anchorPeg(k)];
        a.x += (peg.x - a.x) * settle;
        a.y += (peg.y - a.y) * settle;
      }
      var visible = G.phase !== "intro" || G.phaseTime >= a.delay;
      var target = visible ? (dragging ? board.anchor.liftScale : 1) : 0;
      a.scaleV += ((target - a.scale) * 320 - a.scaleV * 17) * dts;
      a.scale = Math.max(0, a.scale + a.scaleV * dts);
      a.lift += ((dragging ? 1 : 0) - a.lift) * Math.min(1, dts * 12);
      a.locked = G.phase === "puzzle" && G.movesLeft <= 0;
    }
    if (d.active) {
      var rope = sc.anchors[d.anchor].rope;
      var len = ropeLength(rope);
      if (Math.abs(len - d.lastLen) > 70 && G.time - d.lastStretch > 0.12) {
        sfx("sfx_stretch", { rate: clamp(1.35 - len / 1400, 0.7, 1.35), volume: 0.45 });
        d.lastLen = len;
        d.lastStretch = G.time;
      }
      sc.ropes[rope].dashOffset += (len - d.lastLen) * 0.02;
    }
  }

  function springSquash(o, type, dts) {
    var k = visuals.squashStiffness, dmp = visuals.squashDamping;
    o.squashV += (-o.squash * k - o.squashV * dmp) * dts;
    o.squash += o.squashV * dts;
    o.squash = clamp(o.squash, -0.45, 0.45);
  }

  function updateObjectsPuzzle(dts) {
    var sc = G.scene, an = G.analysis, layout = G.layout;
    var K = visuals.swingStiffness, D = visuals.swingDamping;
    var dragRope = G.drag.active ? sc.anchors[G.drag.anchor].rope : -1;
    for (var i = 0; i < sc.objects.length; i++) {
      var o = sc.objects[i];
      var tx = an.objX[i] + Math.sin(G.time * visuals.swaySpeed + i * 1.7) * visuals.swayAmp;
      var ty = an.objY[i];
      o.vx += ((tx - o.x) * K - o.vx * D) * dts;
      o.vy += ((ty - o.y) * K - o.vy * D) * dts;
      o.x += o.vx * dts;
      o.y += o.vy * dts;
      o.angle = clamp(-o.vx * 0.0012, -0.45, 0.45);
      springSquash(o, layout.ropes[i].object, dts);
      var stretch = clamp(Math.abs(o.vy) * visuals.stretchPerSpeed, 0, visuals.stretchMax);
      o.sx = 1 + o.squash - stretch * 0.5;
      o.sy = 1 - o.squash + stretch;
      o.blink -= dts;
      if (o.blink <= 0) { o.blinkT = 0.13; o.blink = 2 + Math.random() * 2.5; }
      if (o.blinkT > 0) o.blinkT -= dts;
      var good = sc.guides[i].good;
      if (an.tangled[i] || i === dragRope) o.expr = "scared";
      else if (o.blinkT > 0) o.expr = "blink";
      else if (good) o.expr = "happy";
      else o.expr = "idle";
      G.hangs[i].x = o.x;
      G.hangs[i].y = o.y - o.r - board.rope.hookLength;
      var rv = sc.ropes[i];
      rv.hx = G.hangs[i].x;
      rv.hy = G.hangs[i].y;
    }
  }

  /** Cached solo physics trace of rope i's object dropped from (x, y) at clock t0 = 0. */
  function traceFor(i, x, y) {
    var c = G.traces[i] || (G.traces[i] = { x: NaN, y: NaN, res: {} });
    if (c.x !== x || c.y !== y) {
      c.x = x; c.y = y;
      DS.trace(G.layout, i, x, y, phys, board, TRACE_DT, c.res, phys.releaseDelay);
    }
    return c;
  }

  function traceGood(i, res, an) {
    var layout = G.layout;
    return !res.broken && res.basket >= 0 && layout.baskets[res.basket].color === res.color &&
      !an.tangled[i] && !!an.eggSafe[i];
  }

  // ---------- Timing (levels with moving gadgets) ----------
  //
  // For the pegged placement, every rope is test-dropped at TIMING_N moments across
  // one gadget cycle (a few per frame, so it never hitches). The result drives a
  // timing bar (green = dropping now wins) and a steady aim line drawn at each
  // rope's best moment, instead of a path that changes every frame.

  var TIMING_N = 36, TIMING_PER_FRAME = 6;

  function updateTiming() {
    var layout = G.layout, T = LL.cyclePeriod(layout);
    if (!T) { G.timing = null; return; }
    var key = G.placement.map(function (p) { return p.a + "," + p.b; }).join(";");
    var tm = G.timing;
    if (!tm || tm.key !== key) {
      var an = LL.analyze(layout, LL.placementCoords(layout, G.placement), board, phys);
      tm = G.timing = {
        key: key, T: T, N: TIMING_N, an: an, filled: 0, done: false, any: false, praised: tm ? tm.praised : true,
        all: new Uint8Array(TIMING_N),
        rope: layout.ropes.map(function () { return { mask: new Uint8Array(TIMING_N), fixed: null, has: false, res: null }; }),
      };
    }
    if (G.drag.active || tm.done) return;
    for (var n = 0; n < TIMING_PER_FRAME && tm.filled < tm.N; n++) {
      var k = tm.filled, t0 = (k / tm.N) * tm.T, ok = tm.an.tangleCount === 0;
      for (var i = 0; i < tm.rope.length; i++) {
        var R = tm.rope[i], good;
        if (R.fixed !== null) good = R.fixed;
        else {
          var res = DS.trace(layout, i, tm.an.objX[i], tm.an.objY[i], phys, board, TRACE_DT, {}, t0 + phys.releaseDelay);
          good = traceGood(i, res, tm.an);
          if (!res.dyn) R.fixed = good; // never meets a moving gadget: timing-proof
        }
        R.mask[k] = good ? 1 : 0;
        if (!good) ok = false;
      }
      tm.all[k] = ok ? 1 : 0;
      if (ok) tm.any = true;
      tm.filled++;
    }
    if (tm.filled < tm.N) return;
    tm.done = true;
    // Each timing-dependent rope is shown at the middle of its longest winning run.
    tm.rope.forEach(function (R, i) {
      if (R.fixed !== null) { R.has = R.fixed; return; }
      var best = bestRun(R.mask);
      R.has = best.len > 0;
      var kk = R.has ? best.mid : 0;
      R.res = DS.trace(layout, i, tm.an.objX[i], tm.an.objY[i], phys, board, TRACE_DT, {}, (kk / tm.N) * tm.T + phys.releaseDelay);
    });
    if (tm.any && !tm.praised) {
      tm.praised = true;
      sfx("sfx_ready", { volume: 0.7 });
      praise();
    }
  }

  /** Longest circular run of 1s in a mask: { len, mid }. */
  function bestRun(mask) {
    var N = mask.length, best = 0, bestEnd = -1, run = 0;
    for (var k = 0; k < N * 2; k++) {
      run = mask[k % N] ? run + 1 : 0;
      if (run > best && run <= N) { best = run; bestEnd = k; }
    }
    return { len: best, mid: best ? (((bestEnd - Math.floor((best - 1) / 2)) % N) + N) % N : 0 };
  }

  /** Index of the timing sample a DROP pressed right now would use. */
  function timingNow() {
    var tm = G.timing;
    return Math.floor(((G.obsT % tm.T) / tm.T) * tm.N) % tm.N;
  }

  function guideFor(i, x, y, an, g) {
    var layout = G.layout, rope = layout.ropes[i];
    var r = phys.objects[rope.object].radius;
    var res = traceFor(i, x, y).res, good, fadeAt = -1;
    var tm = G.timing, R = tm && tm.key && tm.rope[i];
    if (res.dyn && tm) {
      // Timing-dependent path: steady line at the rope's best moment once known;
      // until then only the part before the gadget.
      if (tm.done && R.res && !G.drag.active) { res = R.res; good = R.has && !an.tangled[i]; }
      else good = false;
      fadeAt = res.dynIdx >= 0 ? res.dynIdx : -1;
    } else {
      good = traceGood(i, res, an);
    }
    var cut = res.dyn && !(tm && tm.done && R.res && !G.drag.active);
    if (g) {
      g.visible = true;
      g.good = good;
      g.risky = false;
      g.timed = fadeAt >= 0 && !cut;
      g.color = res.color;
      g.segs.length = 0;
      // Polyline for the renderer: starts just under the object, ends at its feet.
      var src = res.pts, end = cut && fadeAt >= 0 ? fadeAt : src.length;
      var pts = g.pts || (g.pts = []);
      pts.length = 0;
      pts.push(x, y + r + 8);
      g.fadeFrom = -1;
      for (var p = 2; p < end; p += 2) {
        var px = src[p], py = src[p + 1];
        if (px === px && pts.length === 2 && Math.hypot(px - x, py - y) < r + 8) continue;
        if (g.fadeFrom < 0 && fadeAt >= 0 && p >= fadeAt && !cut) g.fadeFrom = pts.length;
        pts.push(px, py);
      }
      var lx = pts[pts.length - 2], ly = pts[pts.length - 1];
      g.open = cut; // path stops at the gadget: no landing ring
      if (!cut) pts.push(lx, ly + r);
      g.x = x; g.y0 = y + r + 8; g.y1 = ly + r;
    }
    return good;
  }

  function updateGuides() {
    var sc = G.scene, an = G.analysis;
    updateTiming();
    var allGood = an.tangleCount === 0;
    for (var i = 0; i < sc.guides.length; i++) {
      var good = guideFor(i, an.objX[i], an.objY[i], an, sc.guides[i]);
      if (!good) allGood = false;
    }
    var pegged = !G.drag.active;
    var tm = G.timing, inWindow = true;
    if (tm) {
      inWindow = tm.done && !!tm.all[timingNow()];
      sc.timing = { visible: true, done: tm.done, filled: tm.filled, N: tm.N, all: tm.all, any: tm.any,
        phase: (G.obsT % tm.T) / tm.T, now: inWindow && pegged && an.tangleCount === 0, dragging: G.drag.active };
    } else sc.timing = null;
    var ready = allGood && inWindow && pegged && G.phase === "puzzle";
    if (G.phase === "puzzle") setDropState(true, ready || G.movesLeft <= 0);
    G.readyState = ready;
  }

  function denyAid(btn) {
    buzz("error");
    sfx("sfx_bonk", { volume: 0.45, rate: 1.3 });
    if (!btn) return;
    btn.classList.remove("rd-aid-shake");
    void btn.offsetWidth;
    btn.classList.add("rd-aid-shake");
  }

  /** How many paid hints this level number allows. Level 1 is always zero. */
  function hintAllowance(levelNumber) {
    var bands = (opts.economy && opts.economy.hintBands) || [];
    for (var i = 0; i < bands.length; i++) {
      if (levelNumber <= bands[i].maxLevel) return bands[i].hints;
    }
    return bands.length ? bands[bands.length - 1].hints : 0;
  }

  function refreshAids() {
    var puzzle = G.phase === "puzzle";
    if (opts.extraBtn) opts.extraBtn.hidden = !(puzzle && G.movesLeft <= 0 && !G.extraBought);
    if (!opts.hintBtn) return;
    opts.hintBtn.hidden = !puzzle;
    if (!puzzle || G.drag.active) return;
    if (G.movesLeft <= 0 || G.hintsLeft <= 0) G.hintsExhausted = true;
    if (opts.hintLeftEl) opts.hintLeftEl.textContent = String(Math.max(0, G.hintsLeft));
    opts.hintBtn.disabled = G.hintsExhausted;
    opts.hintBtn.classList.toggle("is-disabled", G.hintsExhausted);
  }

  function buyExtra() {
    if (G.phase !== "puzzle" || G.extraBought || G.movesLeft > 0) return;
    var cost = opts.economy.extraMoveCost;
    if (!opts.spend || !opts.spend(cost)) { denyAid(opts.extraBtn); return; }
    G.extraBought = true;
    G.movesLeft += 1;
    updateMovesUi(true);
    refreshAids();
    buzz("tap");
    sfx("sfx_coin", { volume: 0.85 });
  }

  function buyHint() {
    if (G.phase !== "puzzle" || G.drag.active || G.movesLeft <= 0 || G.hintsExhausted) return;
    var mv = solutionMove();
    if (!mv) { denyAid(opts.hintBtn); return; }
    if (G.paidHint && G.paidHint.rope === mv.rope && G.paidHint.end === mv.end && G.paidHint.from === mv.from) {
      hand.showDrag(mv.x0, mv.y0, mv.x1, mv.y1);
      return;
    }
    var cost = opts.economy.hintCost;
    if (!opts.spend || !opts.spend(cost)) { denyAid(opts.hintBtn); return; }
    G.hintsLeft -= 1;
    if (G.hintsLeft <= 0) G.hintsExhausted = true;
    G.paidHint = mv;
    G.idleTime = 0;
    buzz("tap");
    sfx("sfx_coin", { volume: 0.85 });
    hand.showDrag(mv.x0, mv.y0, mv.x1, mv.y1);
  }

  /** Next anchor that still differs from the reference solution, or null. */
  function solutionMove() {
    var layout = G.layout;
    if (!layout) return null;
    computeFreePegs(-1);
    for (var i = 0; i < layout.ropes.length; i++) {
      var sol = layout.ropes[i].solution, cur = G.placement[i];
      var ends = [["a", cur.a, sol.a], ["b", cur.b, sol.b]];
      for (var e = 0; e < 2; e++) {
        var end = ends[e][0], from = ends[e][1], to = ends[e][2];
        if (from === to || !G.freePegs[to]) continue;
        var pf = layout.pegs[from], pt = layout.pegs[to];
        return { rope: i, end: end, from: from, to: to, x0: pf.x, y0: pf.y, x1: pt.x, y1: pt.y };
      }
    }
    return null;
  }

  function updateHint(dts) {
    var layout = G.layout;
    if (G.phase !== "puzzle" || G.drag.active) { hand.hide(); return; }
    if (G.paidHint && G.placement[G.paidHint.rope][G.paidHint.end] !== G.paidHint.from) G.paidHint = null;
    if (G.paidHint) {
      var pegs = layout.pegs;
      var from = pegs[G.paidHint.from], to = pegs[G.paidHint.to];
      hand.showDrag(from.x, from.y, to.x, to.y);
      return;
    }
    G.idleTime += dts;
    if (!layout.hint) {
      if (G.movesLeft <= 0 && G.idleTime > 1.2) showDropTap();
      else if (G.readyState && G.idleTime > 2.5) showDropTap();
      else hand.hide();
      return;
    }
    if (G.readyState) {
      if (G.idleTime > 0.35) showDropTap();
      return;
    }
    if (G.idleTime < (layout.hint ? 0.15 : 0.7)) { hand.hide(); return; }
    computeFreePegs(-1);
    for (var i = 0; i < layout.ropes.length; i++) {
      var sol = layout.ropes[i].solution, cur = G.placement[i];
      var ends = [[cur.a, sol.a, 0], [cur.b, sol.b, 1]];
      for (var e = 0; e < 2; e++) {
        var from = ends[e][0], to = ends[e][1];
        if (from === to || !G.freePegs[to]) continue;
        var pf = layout.pegs[from], pt = layout.pegs[to];
        hand.showDrag(pf.x, pf.y, pt.x, pt.y);
        return;
      }
    }
    if (G.movesLeft <= 0) showDropTap(); else hand.hide();
  }

  function dropCoachPoint() {
    var r = opts.dropBtn.getBoundingClientRect();
    renderer.refreshRect();
    var w = renderer.clientToWorld(r.left + r.width / 2, r.top, tmpPt);
    return { x: w.x, y: w.y - 90 };
  }

  function updateCoach(dts) {
    var coach = G.scene.coach;
    if (!coach) return;
    coach.t += dts;
    var layout = G.layout;
    var step = null;
    if ((G.phase === "puzzle" || G.phase === "intro") && !G.drag.active) {
      if (layout.number === 1) {
        if (G.analysis.tangleCount > 0 && G.scene.crossings.length) {
          var c = G.scene.crossings[0];
          step = { title: tr("ftueTangle"), body: tr("ftueUncross"), x: c.x, y: c.y - 86 };
        } else if (G.readyState) {
          var d = dropCoachPoint();
          step = { title: tr("ftueDrop"), body: tr("ftueDropBody"), x: d.x, y: d.y };
        }
      } else if (layout.number === 2) {
        if (!G.readyState) {
          var o = G.scene.objects[0];
          step = { title: tr("ftueMatch"), body: tr("ftueMatchBody"), x: o.x, y: o.y - o.r - 78 };
        } else {
          var d2 = dropCoachPoint();
          step = { title: tr("ftueDrop"), body: tr("ftueDropBody"), x: d2.x, y: d2.y };
        }
      } else {
        step = itemTipStep(dts) || timingTipStep();
      }
    }
    var target = step ? 1 : 0;
    coach.alpha += (target - coach.alpha) * Math.min(1, dts * 8);
    if (step) {
      coach.title = step.title;
      coach.body = step.body;
      coach.x += (Math.max(60, Math.min(940, step.x)) - coach.x) * Math.min(1, dts * 10);
      coach.y += (step.y - coach.y) * Math.min(1, dts * 10);
    }
  }

  /**
   * New item tip: appears once the level banner has cleared and stays until the
   * player starts moving ropes (shown at least ~3 s, at most 15 s).
   */
  function itemTipStep(dts) {
    var tip = G.tip;
    if (!tip || tip.done || G.phase !== "puzzle") return null;
    tip.t += dts;
    if (tip.t < 1.6) return null;
    if (tip.t > 16.6 || (G.interacted && tip.t > 4.6)) { tip.done = true; return null; }
    var p = introPoint(tip.kind);
    if (!p) return null;
    return { title: tr("tip_" + tip.kind), body: tr("tipBody_" + tip.kind), x: p.x, y: Math.max(130, p.y) };
  }

  /** Timing bar coaching: light it up, wait for green, then DROP. */
  function timingTipStep() {
    var tm = G.timing, sc = G.scene;
    if (!G.timingTips || !tm || G.phase !== "puzzle" || (G.tip && !G.tip.done) || G.spot || G.spotShown) return null;
    if (!tm.done || tm.any) return null;
    return { title: tr("tipTimingTitle"), body: tr("tipTimingBody"), x: 530, y: 1293 - 34 };
  }

  /**
   * Timing spotlight: the first time green shows up on a timing level, dim the
   * board except the timing bar and DROP, with one steady explanation card. The
   * gadgets keep moving underneath. Any tap closes it (DROP also drops).
   */
  function updateSpotlight(dts) {
    var tm = G.timing, sc = G.scene;
    if (!G.spot && !G.spotShown && G.timingTips && tm && tm.done && tm.any && G.phase === "puzzle" &&
        !G.drag.active && (!G.tip || G.tip.done)) {
      G.spot = { on: true, alpha: 0, t: 0 };
      G.spotShown = true;
      sfx("sfx_ready", { volume: 0.6 });
    }
    var sp = G.spot;
    if (!sp) { sc.spotlight = null; return; }
    sp.t += dts;
    sp.alpha += ((sp.on ? 1 : 0) - sp.alpha) * Math.min(1, dts * (sp.on ? 6 : 10));
    if (!sp.on && sp.alpha < 0.02) { G.spot = null; sc.spotlight = null; return; }
    var r = opts.dropBtn.getBoundingClientRect();
    renderer.refreshRect();
    var a = renderer.clientToWorld(r.left, r.top, {}), b = renderer.clientToWorld(r.right, r.bottom, {});
    sc.spotlight = {
      alpha: sp.alpha, t: sp.t,
      holes: [
        { x: 160, y: 1293 - 40, w: 700, h: 80, r: 40 },
        { x: a.x - 14, y: a.y - 14, w: b.x - a.x + 28, h: b.y - a.y + 28, r: 48 },
      ],
      title: tr("spotTimingTitle"),
      lines: [tr("spotTimingLine1"), tr("spotTimingLine2"), tr("spotTimingLine3")],
      footer: tr("spotTimingTap"),
      pointX: 530, pointY: 1293 - 46,
    };
  }

  function showDropTap() {
    var r = opts.dropBtn.getBoundingClientRect();
    renderer.refreshRect();
    var w = renderer.clientToWorld(r.left + r.width / 2, r.top + r.height / 2, tmpPt);
    hand.showTap(w.x, w.y);
  }

  /** Where an item of this kind sits on the board (point just above it), or null. */
  function introPoint(kind) {
    var layout = G.layout, x = 0, y = 0, found = false;
    if (phys.objects[kind]) {
      layout.ropes.forEach(function (rp, i) {
        if (!found && rp.object === kind) { x = G.scene.objects[i].x; y = G.scene.objects[i].y - 90; found = true; }
      });
    } else if (phys.ropes[kind]) {
      layout.ropes.forEach(function (rp, i) {
        if (!found && rp.type === kind) {
          root.RopeGeometry.pointOnShape(G.analysis.shapes[i], 0.25, tmpPt);
          x = tmpPt.x; y = tmpPt.y - 58; found = true;
        }
      });
    } else {
      layout.obstacles.forEach(function (ob) {
        if (found || ob.kind !== kind) return;
        var pose = LL.obstaclePose(ob, G.obsT || 0, tmpPose);
        if (ob.kind === "mover" || ob.kind === "lift") { x = pose.px; y = pose.py - 70; }
        else if (ob.kind === "ramp") { x = (ob.ax + ob.bx) / 2; y = Math.min(ob.ay, ob.by) - 70; }
        else if (ob.kind === "conveyor" || ob.kind === "spring") { x = ob.x; y = Math.min(ob.ay, ob.by) - 60; }
        else if (ob.kind === "fan" || ob.kind === "gate") { x = ob.x; y = ob.y - (ob.hh || 30) - 30; }
        else if (ob.kind === "portal" || ob.kind === "bubble" || ob.kind === "gem" || ob.kind === "bumper") { x = ob.x; y = ob.y - ob.r - 24; }
        else { x = ob.x; y = ob.y - 40; }
        found = true;
      });
    }
    return found ? { x: x, y: y } : null;
  }

  function updateNewTag(dts) {
    var tag = G.scene.newTag;
    if (!tag) return;
    tag.t += dts;
    var show = G.phase === "puzzle" || G.phase === "intro";
    var p = introPoint(tag.kind);
    if (p) { tag.x = p.x; tag.y = p.y; }
    var target = show && p && G.phaseTime < 6 && !(G.interacted && G.phaseTime > 3) ? 1 : 0;
    tag.alpha += (target - tag.alpha) * Math.min(1, dts * 8);
  }

  // ---------- Drop phase visuals ----------

  function updateObjectsDrop(dts) {
    var sc = G.scene, sim = G.sim;
    if (!sim) return;
    for (var i = 0; i < sim.bodies.length; i++) {
      var b = sim.bodies[i], o = sc.objects[i];
      var type = G.layout.ropes[i].object;
      o.color = b.color !== G.layout.ropes[i].color ? b.color : null;
      if (b.state === "held") {
        var jx = Math.sin(G.time * 95 + i) * 2.2, jy = Math.cos(G.time * 80 + i) * 1.5;
        var k = 1 - Math.exp(-26 * dts);
        o.x += (b.x + jx - o.x) * k;
        o.y += (b.y + jy - o.y) * k;
        o.expr = "scared";
      } else {
        o.x = b.x;
        o.y = b.y + o.hop;
        o.angle = b.angle + o.spin;
      }
      o.broken = b.state === "broken";
      springSquash(o, type, dts);
      var sp = Math.sqrt(b.vx * b.vx + b.vy * b.vy);
      o.speed = b.state === "free" && b.vy > 0 ? sp : 0;
      var stretch = b.state === "free" ? clamp(sp * visuals.stretchPerSpeed, 0, visuals.stretchMax) : 0;
      o.sx = 1 + o.squash - stretch * 0.5;
      o.sy = 1 - o.squash + stretch;
      if (G.phase === "drop") {
        if (b.state === "free" || b.state === "zip") o.expr = sp > 250 || b.state === "zip" ? "scared" : "idle";
        if (b.state === "asleep") o.expr = sim.basketOf(b) >= 0 && G.layout.baskets[sim.basketOf(b)].color === b.color ? "happy" : "idle";
      }
      if (b.state !== "held" && b.state !== "zip" && sc.ropes[i].state === "attached") startSnap(i);
    }
    sc.knots.forEach(function (kn) {
      var sx = 0, sy = 0, cnt = 0;
      sim.bodies.forEach(function (b) {
        if (b.group === kn.group) { sx += b.x; sy += b.y - b.r * 0.55; cnt++; }
      });
      if (cnt) { kn.x = sx / cnt; kn.y = sy / cnt; }
      kn.alpha = Math.min(1, kn.alpha + dts * 6);
    });
  }

  function startSnap(i, x, y) {
    var rv = G.scene.ropes[i];
    if (rv.state !== "attached") return;
    rv.state = "snapping";
    rv.snapT = 0;
    rv.splitX = x !== undefined ? x : rv.hx;
    rv.splitY = y !== undefined ? y : rv.hy;
    fx.burst("puff", rv.splitX, rv.splitY, 5, 160, "#FFFFFF", 0.35, 16, 0, 0);
    sfx("sfx_snap", { rate: 0.9 + i * 0.08 + Math.random() * 0.05, volume: 0.8 });
  }

  function updateRopes(dts) {
    var sc = G.scene;
    for (var i = 0; i < sc.ropes.length; i++) {
      var rv = sc.ropes[i];
      if (rv.state === "snapping") {
        rv.snapT += dts;
        if (rv.snapT >= SNAP_TIME) rv.state = "gone";
      } else if (rv.state === "attached" && (G.phase === "drop")) {
        var o = sc.objects[i];
        rv.hx = o.x;
        rv.hy = o.y - o.r - board.rope.hookLength;
      }
    }
  }

  function updateBaskets(dts) {
    var sc = G.scene, layout = G.layout;
    for (var k = 0; k < sc.baskets.length; k++) {
      var bv = sc.baskets[k], b = layout.baskets[k];
      var visible = G.phase !== "intro" || G.phaseTime >= bv.delay;
      var target = visible ? 1 : 0;
      var glowTarget = 0, checkTarget = 0;
      if (G.phase === "puzzle" && b.owner >= 0) {
        checkTarget = sc.guides[b.owner].good ? 1 : 0;
        glowTarget = checkTarget * 0.55;
      } else if (G.phase === "drop" && G.sim && b.owner >= 0) {
        var body = G.sim.bodies[b.owner];
        if (body.state !== "broken" && Math.abs(body.x - b.x) < 90 && body.y < b.rimY + 60 && b.rimY - body.y < visuals.approachDistance) {
          glowTarget = 1;
          target = 1.07;
        }
      }
      if (G.phase === "outro" && G.sim && G.sim.result && G.sim.result.success) glowTarget = 1;
      bv.glow = Math.max(bv.glow + (glowTarget - bv.glow) * Math.min(1, dts * 8), 0);
      bv.check += (checkTarget - bv.check) * Math.min(1, dts * 14);
      if (checkTarget === 0 && bv.check < 0.02) bv.check = 0;
      bv.scaleV += ((target - bv.scale) * 260 - bv.scaleV * 15) * dts;
      bv.scale = Math.max(0, bv.scale + bv.scaleV * dts);
      bv.squashV += (-bv.squash * 300 - bv.squashV * 14) * dts;
      bv.squash = clamp(bv.squash + bv.squashV * dts, -0.3, 0.3);
      bv.shake = Math.max(0, bv.shake - dts * 1.8);
    }
  }

  function onSimEvent(ev) {
    var sc = G.scene, layout = G.layout, pal = visuals.palette;
    switch (ev.type) {
      case "release":
        if (!ev.tangled) {
          startSnap(ev.rope);
          if (ev.pop) sfx("sfx_bounce", { rate: 1.3, volume: 0.8 });
        }
        if (!G.fellSound) { G.fellSound = true; sfx("sfx_fall", { volume: 0.55 }); }
        break;
      case "warp":
        fx.burst("ring", ev.x, ev.y, 1, 0, "#FFB300", 0.4, 60, 0, 0);
        fx.burst("glint", ev.x, ev.y, 8, 300, "#FFE680", 0.5, 16, 0, 0);
        fx.burst("ring", ev.tx, ev.ty, 1, 0, "#4FC3FF", 0.45, 70, 0, 0);
        fx.burst("glint", ev.tx, ev.ty, 10, 380, "#BFE8FF", 0.6, 18, 0, 0);
        sfx("sfx_stretch", { rate: 1.6, volume: 0.8 });
        renderer.shake(1.5);
        buzz("tap");
        break;
      case "paint":
        var pc = pal[ev.color] || pal.yellow;
        fx.burst("dot", ev.x, ev.y, 14, 420, [pc.main, pc.light, "#FFFFFF"], 0.55, 11, 900, 120);
        fx.burst("glint", ev.x, ev.y, 6, 260, "#FFFFFF", 0.5, 14, 0, 0);
        sfx("sfx_squeak", { rate: 1.4, volume: 0.6 });
        break;
      case "bubble":
        sc.bubbleRide[ev.obstacle] = ev.body;
        fx.burst("glint", ev.x, ev.y, 8, 260, "#FFFFFF", 0.5, 14, 0, 0);
        sfx("sfx_squeak", { rate: 1.8, volume: 0.6 });
        buzz("tap");
        break;
      case "pop":
        sc.bubblePopped[ev.obstacle] = true;
        fx.burst("ring", ev.x, ev.y, 1, 0, "#BFE8FF", 0.35, 90, 0, 0);
        fx.burst("dot", ev.x, ev.y, 14, 520, ["#FFFFFF", "#BFE8FF", "#FFC6E8"], 0.5, 9, 600, 0);
        sfx("sfx_snap", { rate: 1.9, volume: 0.7 });
        buzz("tap");
        break;
      case "wind":
        fx.burst("puff", ev.x, ev.y, 4, 220, "#FFFFFF", 0.35, 14, 0, 0);
        sfx("sfx_stretch", { rate: 0.7, volume: 0.45 });
        break;
      case "gem":
        G.scene.gemTaken[ev.obstacle] = true;
        fx.burst("star", ev.x, ev.y, 8, 420, ["#7FE3FF", "#FFFFFF", "#C9A2FF"], 0.6, 13, 300, 120);
        fx.burst("glint", ev.x, ev.y, 8, 300, "#FFFFFF", 0.6, 18, 0, 0);
        fx.text("+" + ((opts.economy && opts.economy.gemCoins) || 25), ev.x, ev.y - 60, "#7FE3FF", "#2A1470", 54, 0.9);
        sfx("sfx_coin", { rate: 1.25, volume: 0.9 });
        buzz("tap");
        break;
      case "cut":
        fx.burst("spark", ev.x, ev.y, 14, 700, ["#FFFFFF", "#FFE066", "#C8D2E6"], 0.35, 10, 900, 0);
        sfx("sfx_snap", { rate: 1.7, volume: 0.9 });
        startSnap(ev.rope, ev.x, ev.y);
        break;
      case "tangle":
        var g = G.sim.groups[ev.group];
        sc.knots.push({ group: ev.group, x: ev.x, y: ev.y, alpha: 0, colors: g.ropes.map(function (ri) { return layout.ropes[ri].color; }) });
        fx.text(tr("tangled"), ev.x, ev.y - 90, "#FF4D6D", "#FFFFFF", 64, 1.4);
        sfx("sfx_tangle");
        renderer.shake(5);
        buzz("heavy");
        break;
      case "knot":
        startSnap(ev.rope);
        break;
      case "impact":
        onImpact(ev);
        break;
      case "enterBasket":
        var bv = sc.baskets[ev.basket], bk = layout.baskets[ev.basket];
        if (ev.correct) {
          bv.glow = 1;
          bv.squashV += 3;
          G.correctLanded++;
          sfx("sfx_basket", { rate: 1 + (G.correctLanded - 1) * 0.12 });
          fx.burst("star", bk.x, bk.rimY + 20, 10, 520, [pal[bk.color].main, "#FFFFFF", "#FFE066"], 0.7, 14, 900, 380);
          fx.burst("coin", bk.x, bk.rimY, 3, 380, "#FFC21A", 0.8, 16, 1400, 520);
          fx.burst("glint", bk.x, bk.rimY - 10, 6, 260, "#FFFFFF", 0.6, 16, 0, 120);
          fx.burst("ring", bk.x, bk.rimY, 1, 0, "#FFFFFF", 0.4, 40, 0, 0);
          buzz("tap");
        } else {
          bv.shake = 0.5;
        }
        break;
      case "break":
        var o = sc.objects[ev.body];
        o.broken = true;
        fx.burst("shard", ev.x, ev.y, 10, 650, ["#FFF6E6", "#F3DDBE", pal[layout.ropes[ev.body].color].main], 0.9, 13, 1800, 400);
        fx.burst("dot", ev.x, ev.y + 20, 12, 420, ["#FFC21A", "#FFE066"], 0.6, 10, 1200, 200);
        fx.text(tr("splat"), ev.x, ev.y - 100, "#FF9A2E", "#FFFFFF", 60, 1.2);
        sfx("sfx_crack");
        renderer.shake(7);
        buzz("heavy");
        break;
      case "stick":
        fx.burst("dot", ev.x, ev.y, 8, 260, pal[layout.ropes[ev.body].color].light, 0.5, 9, 600, 0);
        sfx("sfx_grab", { rate: 0.6, volume: 0.8 });
        break;
      case "unstick":
        sfx("sfx_grab", { rate: 0.8, volume: 0.5 });
        break;
    }
  }

  function onImpact(ev) {
    var sc = G.scene, layout = G.layout;
    var o = sc.objects[ev.body];
    var type = layout.ropes[ev.body].object;
    var def = phys.objects[type];
    var sp = ev.speed;
    var vol = clamp(sp / 1800, 0.2, 1);
    o.squashV += clamp(sp * 0.0055 * (def.squash / 0.2), 0, 9);
    if (sp > 500) renderer.shake(sp * visuals.shakePerSpeed);
    if (ev.kind === "bumper" || ev.kind === "spring") {
      if (ev.obstacle >= 0) sc.obstacleFlash[ev.obstacle] = 1;
      fx.burst("star", ev.x, ev.y, 6, 360, ev.kind === "spring" ? ["#FFFFFF", "#FF9FC8"] : ["#FFFFFF", "#C9B8F2"], 0.45, 12, 0, 0);
      sfx(ev.kind === "spring" ? "sfx_bounce" : "sfx_bumper", { volume: Math.max(vol, 0.6), rate: ev.kind === "spring" ? 1.3 : 1 });
    } else if (def.squeaks && sp > 250) {
      sfx("sfx_squeak", { rate: 0.9 + Math.random() * 0.25, volume: vol });
    } else if (def.bounce > 0.6 && sp > 300) {
      sfx("sfx_bounce", { rate: 0.9 + Math.random() * 0.2, volume: vol });
    } else if (sp > 250) {
      sfx("sfx_land", { rate: 0.85 + Math.random() * 0.3, volume: vol });
    }
    if (sp > 900 && (ev.kind === "basket" || ev.kind === "floor")) {
      fx.burst("puff", ev.x, ev.y, 6, 260, "#FFFFFF", 0.4, 18, 0, 60);
    }
  }

  // ---------- Outro ----------

  function beginOutro(result) {
    G.phase = "outro";
    G.phaseTime = 0;
    G.scene.phase = "outro";
    var sc = G.scene, layout = G.layout, pal = visuals.palette;
    G.result = result;
    if (result.success) {
      if (G.timing) markTimingTipDone();
      sc.objects.forEach(function (o, i) { o.expr = "happy"; o.hopV = -520 - i * 40; });
      layout.baskets.forEach(function (b, k) {
        sc.baskets[k].squashV += 2.5;
        fx.burst("confetti", b.x, b.rimY - 10, 16, 900, ["#FF5FA2", "#FFD23F", "#4FC3FF", "#7CF05A", "#B07CFF", "#FFFFFF"], 1.2, 17, 1300, 700);
        fx.burst("glint", b.x, b.rimY - 40, 8, 420, "#FFFFFF", 0.8, 18, 200, 300);
      });
      var perfect = G.movesUsed <= layout.par;
      var coins = perfect ? opts.economy.coinsPerfect : opts.economy.coinsNormal;
      var cx = 0;
      layout.baskets.forEach(function (b) { cx += b.x / layout.baskets.length; });
      fx.text("+" + coins, cx, layout.baskets[0].rimY - 150, "#FFC21A", "#FFFFFF", 84, 1.2);
      sfx("sfx_perfect");
      renderer.shake(3);
    } else {
      result.perRope.forEach(function (pr, i) {
        var o = sc.objects[i];
        if (pr.status === "correct") { o.expr = "happy"; return; }
        if (pr.status === "broken") return;
        o.expr = "dizzy";
        o.hopV = -420;
        var label = pr.status === "wrong" ? tr("oops") : tr("missed");
        if (result.reason !== "tangle") fx.text(label, o.x, o.y - 110, "#FF4D6D", "#FFFFFF", 58, 1.3);
        fx.burst("star", o.x, o.y - o.r - 20, 5, 140, ["#FFE066", "#FFFFFF"], 0.8, 12, -60, 0);
        if (pr.basket >= 0) sc.baskets[pr.basket].shake = 1;
      });
      sfx("sfx_bonk");
      buzz("error");
    }
  }

  function updateOutro(dts) {
    var sc = G.scene, res = G.result;
    sc.objects.forEach(function (o) {
      o.hopV += 2600 * dts;
      o.hop += o.hopV * dts;
      if (o.hop > 0) {
        o.hop = 0;
        if (o.hopV > 200) { o.squashV += 3; o.hopV = -o.hopV * 0.35; } else o.hopV = 0;
      }
      if (o.expr === "dizzy") o.spin = Math.sin(G.time * 16) * 0.18;
    });
    var wait = res.success ? WIN_OUTRO : FAIL_OUTRO;
    if (G.phaseTime >= wait && G.phase === "outro") {
      G.phase = "ended";
      if (res.success) {
        var perfect = G.movesUsed <= G.layout.par;
        var coins = perfect ? opts.economy.coinsPerfect : opts.economy.coinsNormal;
        var pts = G.layout.baskets.map(function (b) { return renderer.worldToClient(b.x, (b.rimY + b.bottomY) / 2, {}); });
        opts.onWin({ perfect: perfect, coins: coins, movesUsed: G.movesUsed, par: G.layout.par, points: pts, levelId: G.layout.id,
          gems: res.gems || 0, gemTotal: res.gemTotal || 0 });
      } else {
        opts.onFail({ reason: res.reason || "miss", levelId: G.layout.id });
      }
    }
  }

  function halt() {
    if (G.phase === "loading") G.pendingLevel = -1;
    if (G.phase !== "none") G.phase = "ended";
    if (G.drag.active) {
      G.drag.active = false;
      if (G.scene) G.scene.drag.active = false;
    }
    hand.hide();
    setDropState(false, false);
  }

  root.RopeDropGame = {
    init: init,
    startLevel: startLevel,
    update: update,
    updatePhysics: updatePhysics,
    halt: halt,
    drop: drop,
    /** Exposed for debugging / tests. */
    state: G,
    worldToClient: function (x, y) { return renderer.worldToClient(x, y, {}); },
  };
})(typeof window !== "undefined" ? window : globalThis);
