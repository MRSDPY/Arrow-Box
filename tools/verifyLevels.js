#!/usr/bin/env node
/*
 * Headless level verifier — runs the real game physics (assets/js/*) in Node.
 *   node tools/verifyLevels.js            verify every level's solution
 *   node tools/verifyLevels.js level_22   verbose check of one level
 * Per level: solution has no tangle, fits the move budget, and the start is not
 * already solved. Static levels: aim guides green and the drop wins. Levels with
 * moving gadgets: the drop moment is sampled over a full cycle and there must be
 * a window (>= MIN_WINDOW s) where the guides are green and the drop really wins.
 */
"use strict";
var S = require("./levelSolver.js");
var LL = S.LL, board = S.board, phys = S.phys;
var MIN_WINDOW = 0.15;

function movesNeeded(layout) {
  var n = 0;
  layout.ropes.forEach(function (rp) {
    var s = [rp.start.a, rp.start.b], t = [rp.solution.a, rp.solution.b];
    var keep = (s[0] === t[0]) + (s[1] === t[1]);
    var swap = (s[0] === t[1]) + (s[1] === t[0]);
    n += 2 - Math.max(keep, swap);
  });
  return n;
}

var levels = S.loadLevels();
var only = process.argv[2];
var bad = 0;
levels.forEach(function (def, idx) {
  if (only && def.levelId !== only) return;
  var layout = LL.build(def, idx + 1, board, phys, null);
  var problems = [];
  if (layout.ropes.some(function (r) { return r.solution.a < 0 || r.solution.b < 0 || r.start.a < 0 || r.start.b < 0; })) problems.push("peg outside grid");
  var sol = LL.placementFrom(layout, "solution"), st = LL.placementFrom(layout, "start");
  var an = LL.analyze(layout, LL.placementCoords(layout, sol), board, phys);
  if (an.tangleCount) problems.push("solution tangled");
  var tm = S.timing(layout, sol);
  var moving = layout.dynamics.length > 0;
  if (!tm.readyWins) problems.push("no drop moment where guides are green and the drop wins (wins " + tm.wins + "/" + tm.samples + ", green " + tm.ready + ")");
  else if (moving && tm.window < MIN_WINDOW) problems.push("timing window only " + tm.window.toFixed(2) + "s");
  var need = movesNeeded(layout);
  if (need > def.moves) problems.push("needs " + need + " moves > budget " + def.moves);
  if (need > def.par) problems.push("par " + def.par + " < needed " + need);
  var ts = S.timing(layout, st, 16);
  if (ts.readyWins) problems.push("start already solvable");
  if (problems.length) bad++;
  var info = "(moves " + need + "/" + def.moves + ", par " + def.par + (moving ? ", window " + tm.window.toFixed(2) + "s, wins " + tm.wins + "/" + tm.samples + ", green&win " + tm.readyWins : "") + ")";
  if (problems.length || only || moving) console.log(def.levelId + (problems.length ? "  ✗ " + problems.join("; ") : "  ✓") + "  " + info);
});
if (!only) console.log(bad ? bad + " level(s) with problems" : "All " + levels.length + " levels verified");
process.exitCode = bad ? 1 : 0;
