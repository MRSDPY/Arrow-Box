#!/usr/bin/env node
/*
 * Level solver / generator — uses the real game physics (assets/js/*) in Node.
 *
 *   node tools/levelSolver.js solve level_26        list solutions + true minimum moves from start
 *   node tools/levelSolver.js gen tools/newLevels.spec.js   generate verified levels from a spec file
 *
 * How it works: a rope's landing only depends on where its own two anchors
 * are, so every anchor pair is traced once (same aim preview as the game).
 * Pairs that land in the rope's basket are combined into full placements,
 * which must be tangle-free and win the full multi-object drop simulation.
 */
"use strict";
var fs = require("fs"), path = require("path"), vm = require("vm");
var ROOT = path.join(__dirname, "..");
var ctx = { console: console, Math: Math, Float64Array: Float64Array, Uint8Array: Uint8Array, Int16Array: Int16Array };
ctx.window = ctx; ctx.globalThis = ctx;
vm.createContext(ctx);
["assets/js/configs/boardConfig.js", "assets/js/configs/dropPhysicsConfig.js", "assets/js/ropeGeometry.js",
 "assets/js/levelLayout.js", "assets/js/dropSimulation.js"].forEach(function (f) {
  vm.runInContext(fs.readFileSync(path.join(ROOT, f), "utf8"), ctx, { filename: f });
});
var board = ctx.BOARD_CONFIG, phys = ctx.DROP_PHYSICS_CONFIG, LL = ctx.LevelLayout, DS = ctx.DropSimulation;
var DT = 1000 / 60 / 4;

function loadLevels() {
  var t = fs.readFileSync(path.join(ROOT, "assets/Data/levels.json"), "utf8");
  return JSON.parse(t.split("\n").filter(function (l) { return !/^\s*\/\//.test(l); }).join("\n")).levels;
}

/** Deterministic PRNG so generation is reproducible. */
function rng(seed) {
  var x = seed >>> 0 || 1;
  return function () { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; return x / 4294967296; };
}

var N_PHASE = 24;         // drop moments sampled per gadget cycle
var MIN_WINDOW = 0.25;    // seconds the winning window must stay open (moving levels)

function popRun(mask, n) {
  // Longest circular run of set bits in an n-bit mask.
  if (n === 1) return mask & 1;
  var best = 0, run = 0;
  for (var k = 0; k < n * 2; k++) {
    run = (mask >>> (k % n)) & 1 ? run + 1 : 0;
    if (run > best) best = run;
  }
  return Math.min(best, n);
}

/**
 * Per rope: anchor pairs whose solo drop lands in the rope's own basket, with a
 * bitmask of the timing samples (drop moments) at which it does.
 */
function goodPairs(layout, opts) {
  opts = opts || {};
  var P = layout.pegs.length, n = layout.ropes.length;
  var ts = phaseSamples(layout, N_PHASE);
  var coords = new Float64Array(n * 4);
  var res = [];
  for (var i = 0; i < n; i++) {
    var list = [];
    for (var a = 0; a < P; a++) for (var b = a + 1; b < P; b++) {
      var placement = layout.ropes.map(function () { return { a: a, b: b }; });
      var an = LL.analyze(layout, LL.placementCoords(layout, placement, coords), board, phys);
      if (!an.eggSafe[i]) continue;
      var mask = 0;
      for (var k = 0; k < ts.length; k++) {
        var tr = DS.trace(layout, i, an.objX[i], an.objY[i], phys, board, DT, {}, ts[k] + phys.releaseDelay);
        if (!tr.broken && tr.basket >= 0 && layout.baskets[tr.basket].color === tr.color) mask |= 1 << k;
        if (!tr.dyn && ts.length > 1) { mask = mask & 1 ? (1 << ts.length) - 1 : 0; break; }
      }
      if (mask) list.push({ a: a, b: b, mask: mask, x: an.objX[i] });
    }
    res.push(list);
  }
  return res;
}

/**
 * All tangle-free placements built from good pairs that win the full drop.
 * Moving levels: the guides-green-and-wins window must last MIN_WINDOW seconds.
 */
function solutions(layout, opts) {
  opts = opts || {};
  var pairs = goodPairs(layout, opts);
  var ts = phaseSamples(layout, N_PHASE), N = ts.length, T = LL.cyclePeriod(layout);
  var minRun = N === 1 ? 1 : Math.max(1, Math.ceil((MIN_WINDOW / T) * N));
  var n = layout.ropes.length, out = [], cur = [], used = {};
  var limit = opts.limit || 60000, tried = 0;
  function rec(i, mask) {
    if (out.length >= limit || tried > (opts.maxTries || 400000)) return;
    if (popRun(mask, N) < minRun) return;
    if (i === n) {
      tried++;
      var placement = cur.map(function (c) { return { a: c.a, b: c.b }; });
      var an = LL.analyze(layout, LL.placementCoords(layout, placement), board, phys);
      if (an.tangleCount) return;
      var win = 0;
      for (var k = 0; k < N; k++) {
        if (!((mask >>> k) & 1)) continue;
        if (DS.runToEnd(layout, placement, phys, board, DT, ts[k]).success) win |= 1 << k;
      }
      var run = popRun(win, N);
      if (run >= minRun) out.push({ placement: placement, window: N === 1 ? Infinity : (run / N) * T });
      return;
    }
    for (var k2 = 0; k2 < pairs[i].length; k2++) {
      var c = pairs[i][k2];
      if (used[c.a] || used[c.b]) continue;
      used[c.a] = used[c.b] = true;
      cur[i] = c;
      rec(i + 1, mask & c.mask);
      used[c.a] = used[c.b] = false;
    }
  }
  rec(0, N >= 31 ? -1 : (1 << N) - 1);
  return out;
}

/**
 * Drop-timing samples for a placement: t0 values (obstacle clock at DROP) over one
 * full gadget cycle. Static levels have one sample.
 */
function phaseSamples(layout, n) {
  var T = LL.cyclePeriod(layout);
  if (!T) return [0];
  n = n || 32;
  var out = [];
  for (var k = 0; k < n; k++) out.push((k / n) * T);
  return out;
}

/** Is rope i's aim guide green for a drop pressed at clock t0? (mirrors guideFor) */
function guideGreen(layout, an, i, t0) {
  var tr = DS.trace(layout, i, an.objX[i], an.objY[i], phys, board, DT, {}, t0 + phys.releaseDelay);
  return !tr.broken && tr.basket >= 0 && layout.baskets[tr.basket].color === tr.color && !an.tangled[i] && !!an.eggSafe[i];
}

/**
 * Plays a placement at every timing sample.
 * Returns { samples, wins, ready, readyWins, window } where window = longest run (s)
 * of samples in which the guides are all green AND the real drop wins.
 */
function timing(layout, placement, n) {
  var ts = phaseSamples(layout, n), T = LL.cyclePeriod(layout);
  var an = LL.analyze(layout, LL.placementCoords(layout, placement), board, phys);
  var wins = 0, ready = 0, readyWins = 0, good = [];
  ts.forEach(function (t0) {
    var ok = DS.runToEnd(layout, placement, phys, board, DT, t0).success;
    var rd = an.tangleCount === 0 && layout.ropes.every(function (_, i) { return guideGreen(layout, an, i, t0); });
    if (ok) wins++;
    if (rd) ready++;
    if (ok && rd) readyWins++;
    good.push(ok && rd);
  });
  var best = 0, run = 0;
  for (var k = 0; k < good.length * 2; k++) {
    run = good[k % good.length] ? run + 1 : 0;
    best = Math.max(best, Math.min(run, good.length));
  }
  return { samples: ts.length, wins: wins, ready: ready, readyWins: readyWins, window: T ? (best / ts.length) * T : (best ? Infinity : 0) };
}

/** Anchor moves from placement s to t (each rope's two anchors may swap ends). */
function moveDist(s, t) {
  var d = 0;
  for (var i = 0; i < s.length; i++) {
    var keep = (s[i].a === t[i].a) + (s[i].b === t[i].b);
    var swap = (s[i].a === t[i].b) + (s[i].b === t[i].a);
    d += 2 - Math.max(keep, swap);
  }
  return d;
}

function minMoves(start, sols) {
  var best = Infinity, arg = null;
  sols.forEach(function (s) { var d = moveDist(start, s.placement); if (d < best) { best = d; arg = s; } });
  return { moves: best, sol: arg };
}

function pegToCR(layout, id) { return [layout.pegs[id].col, layout.pegs[id].row]; }

function placementToDef(layout, p) {
  return p.map(function (e) { return pegToCR(layout, e.a).concat(pegToCR(layout, e.b)); });
}

/** Builds a level def from spec + start/solution placements. */
function emit(spec, layout, start, sol, par) {
  var S = placementToDef(layout, start), T = placementToDef(layout, sol);
  var def = {
    levelId: spec.levelId, rows: spec.rows, moves: par + (spec.slack == null ? 1 : spec.slack), par: par, hint: false,
  };
  if (spec.intro) def.intro = spec.intro;
  def.ropes = spec.ropes.map(function (r, i) {
    return { color: r.color, object: r.object, type: r.type || "normal", start: S[i], solution: T[i] };
  });
  def.baskets = spec.baskets;
  def.obstacles = spec.obstacles;
  if (spec.theme != null) def.theme = spec.theme;
  return def;
}

/**
 * Generates a level from a spec: { levelId, rows, ropes, baskets, obstacles, par, minTangles, seed }.
 * The start is the chosen solution with `par` anchors relocated, accepted only when
 * the true minimum move count equals par and the start has at least minTangles crossings.
 */
function generate(spec) {
  if (spec.base) {
    // Re-solve an existing level: keep its board, ropes and gadgets, new start/solution.
    var bd = loadLevels().find(function (l) { return l.levelId === spec.base; });
    spec = Object.assign({
      levelId: bd.levelId, rows: bd.rows, par: bd.par, slack: bd.moves - bd.par, theme: bd.theme,
      ropes: bd.ropes.map(function (r) { return { color: r.color, object: r.object, type: r.type }; }),
      baskets: bd.baskets, obstacles: bd.obstacles, minTangles: 1, seed: 7,
    }, spec);
    if (spec.obstacleMap) spec.obstacles = spec.obstacles.map(spec.obstacleMap);
  }
  var layout = LL.build(Object.assign({ moves: 9, par: 1 }, spec, {
    ropes: spec.ropes.map(function (r) { return { color: r.color, object: r.object, type: r.type || "normal", start: [0, 0, 1, 0] }; }),
  }), 1, board, phys, null);
  var sols = solutions(layout);
  if (!sols.length) return { error: "no solutions" };
  var allSols = sols;
  if (spec.requireObstacle) {
    // Pick solutions where at least `requireObstacle` objects use an obstacle on the way.
    sols = sols.filter(function (s) { return obstacleUse(layout, s.placement) >= spec.requireObstacle; });
    if (!sols.length) return { error: "no solutions use the obstacles" };
  }
  if (spec.requireTiming) {
    // The gadget must matter: the drop has to be timed (window shorter than a full cycle).
    var Tc = LL.cyclePeriod(layout);
    sols = sols.filter(function (s) { return s.window < Tc * 0.8; });
    if (!sols.length) return { error: "no solutions need timing" };
  }
  if (LL.cyclePeriod(layout)) {
    // Timing levels: reference solutions come from the widest drop windows.
    var wmax = Math.max.apply(null, sols.map(function (s) { return s.window; }));
    sols = sols.filter(function (s) { return s.window >= wmax * 0.6; });
  }
  var R = rng(spec.seed || 1);
  var P = layout.pegs.length, n = layout.ropes.length;
  for (var attempt = 0; attempt < 4000; attempt++) {
    var sol = sols[Math.floor(R() * sols.length)].placement;
    var start = sol.map(function (e) { return { a: e.a, b: e.b }; });
    var anchors = [];
    for (var i = 0; i < n * 2; i++) anchors.push(i);
    for (var s = anchors.length - 1; s > 0; s--) { var j = Math.floor(R() * (s + 1)); var tmp = anchors[s]; anchors[s] = anchors[j]; anchors[j] = tmp; }
    var ok = true;
    for (var m = 0; m < spec.par && ok; m++) {
      var k = anchors[m], occupied = {};
      start.forEach(function (e) { occupied[e.a] = occupied[e.b] = true; });
      var free = [];
      for (var q = 0; q < P; q++) if (!occupied[q]) free.push(q);
      if (!free.length) { ok = false; break; }
      var peg = free[Math.floor(R() * free.length)];
      if (k & 1) start[k >> 1].b = peg; else start[k >> 1].a = peg;
    }
    if (!ok) continue;
    var an = LL.analyze(layout, LL.placementCoords(layout, start), board, phys);
    if (an.tangleCount < (spec.minTangles || 0)) continue;
    // True par is measured against every solution; the reference one must use the obstacles.
    if (minMoves(start, allSols).moves !== spec.par) continue;
    var mm = minMoves(start, sols);
    if (mm.moves !== spec.par) continue;
    return { def: emit(spec, layout, start, mm.sol.placement, spec.par), solutions: allSols.length, using: sols.length,
      window: mm.sol.window };
  }
  return { error: "could not build a start with par " + spec.par };
}

/** How many objects hit an obstacle (or pass a trigger) in their solo trace. */
function obstacleUse(layout, placement) {
  var an = LL.analyze(layout, LL.placementCoords(layout, placement), board, phys);
  var count = 0;
  for (var i = 0; i < layout.ropes.length; i++) {
    var tr = DS.trace(layout, i, an.objX[i], an.objY[i], phys, board, DT, {});
    if (tr.used) count++;
  }
  return count;
}

module.exports = { timing: timing, phaseSamples: phaseSamples, guideGreen: guideGreen, goodPairs: goodPairs, solutions: solutions, minMoves: minMoves, moveDist: moveDist, generate: generate, loadLevels: loadLevels,
  placementToDef: placementToDef, LL: LL, DS: DS, board: board, phys: phys, DT: DT };

if (require.main === module) {
  var cmd = process.argv[2];
  if (cmd === "solve") {
    var levels = loadLevels();
    var idx = levels.findIndex(function (l) { return l.levelId === process.argv[3]; });
    var def = levels[idx];
    var layout = LL.build(def, idx + 1, board, phys, null);
    var sols = solutions(layout);
    var start = LL.placementFrom(layout, "start");
    var mm = minMoves(start, sols);
    console.log(def.levelId + ": " + sols.length + " solutions, min moves from start = " + mm.moves + " (par " + def.par + ", budget " + def.moves + ")");
    sols.map(function (s) { return { d: moveDist(start, s.placement), s: s }; })
      .sort(function (a, b) { return a.d - b.d; }).slice(0, 8).forEach(function (o) {
        console.log("  " + o.d + " moves: " + JSON.stringify(placementToDef(layout, o.s.placement)) + (isFinite(o.s.window) ? "  window " + o.s.window.toFixed(2) + "s" : ""));
      });
  } else if (cmd === "gen") {
    var specs = require(path.resolve(process.argv[3]));
    var only = process.argv.slice(4);
    specs.forEach(function (spec) {
      var id = spec.levelId || spec.base;
      if (only.length && only.indexOf(id) < 0) return;
      var t0 = Date.now();
      // A spec may list alternative obstacle layouts; the first that solves wins.
      var r, vs = spec.variants || [null];
      for (var v = 0; v < vs.length; v++) {
        var sp = vs[v] ? Object.assign({}, spec, { obstacles: vs[v] }) : spec;
        r = generate(sp);
        if (!r.error) { if (spec.variants) console.error(id + ": variant " + v); break; }
        if (spec.variants) console.error(id + ": variant " + v + " " + r.error);
      }
      spec = { levelId: id };
      if (r.error) console.error(spec.levelId + ": " + r.error);
      else {
        console.error(spec.levelId + ": ok (" + r.solutions + " solutions, " + r.using + " picked" +
          (isFinite(r.window) ? ", window " + r.window.toFixed(2) + "s" : "") + ", " + (Date.now() - t0) + " ms)");
        console.log(JSON.stringify(r.def));
      }
    });
  } else {
    console.log("usage: node tools/levelSolver.js solve <levelId> | gen <spec.js>");
  }
}
