#!/usr/bin/env node
/*
 * Applies the level progression:
 *   node tools/buildCurriculum.js generated.jsonl [more.jsonl ...]
 * - merges generated level defs (one JSON per line, from levelSolver gen) into levels.json
 * - writes the play order below to levelOrder.json (loopAfterX = LOOP_AFTER)
 * - drops levels that are no longer in the order
 * - sets each level's "intro" badge on the first level that features a mechanic
 * Then run: node tools/syncLevelData.js && node tools/verifyLevels.js
 */
"use strict";
var fs = require("fs"), path = require("path");
var ROOT = path.join(__dirname, "..");

// A new mechanic every level or two early on; plain levels only as breathers.
var ORDER = [
  // Chapter 1 — Sunny Start
  "level_01", "level_02", "level_03", "lv_bumper", "level_04", "lv_ramp", "level_06", "level_61", "level_51", "level_53",
  // Chapter 2 — Tick-Tock Town
  "level_64", "lv_slider", "level_09", "level_54", "level_67", "lv_door", "level_55", "level_26", "lv_spinner", "level_62",
  // Chapter 3 — Gadget Garden
  "lv_lift", "level_22", "level_36", "lv_pendulum", "level_17", "level_38", "lv_bubble", "level_40", "level_65", "level_43",
  // Chapter 4 — Rope Peaks
  "level_68", "level_46", "level_24", "level_63", "level_28", "level_56", "lv_mix_01", "level_20", "level_29", "level_52",
  // Chapter 5 — Bumper Bay
  "lv_mix_02", "level_37", "level_32", "level_66", "level_10", "lv_mix_03", "level_21", "level_30", "level_57", "level_39",
  // Chapter 6 — Spin City
  "lv_mix_04", "level_34", "level_69", "level_23", "level_42", "lv_mix_05", "level_31", "level_58", "level_44", "level_16",
  // Chapter 7 — Portal Park
  "lv_mix_06", "level_71", "level_25", "level_45", "lv_mix_07", "level_41", "level_72", "level_33", "level_47",
  // Chapter 8 — Windy Works
  "level_59", "level_48", "level_70", "level_19", "lv_mix_08", "level_49", "level_60", "level_50",
];
var LOOP_AFTER = 36; // replay loop restarts after the intro chapters

var NEW_ITEMS = ["kitty", "cookie", "cupcake", "gift", "jelly", "watermelon", "egg"];

function loadJsonc(f) {
  var t = fs.readFileSync(path.join(ROOT, f), "utf8");
  return { text: t, doc: JSON.parse(t.split("\n").filter(function (l) { return !/^\s*\/\//.test(l); }).join("\n")) };
}

function mechanics(def) {
  var m = [];
  (def.obstacles || []).forEach(function (o) { if (m.indexOf(o.kind) < 0) m.push(o.kind); });
  def.ropes.forEach(function (r) { if (r.type && r.type !== "normal" && m.indexOf(r.type) < 0) m.push(r.type); });
  def.ropes.forEach(function (r) { if (NEW_ITEMS.indexOf(r.object) >= 0 && m.indexOf(r.object) < 0) m.push(r.object); });
  return m; // priority: gadgets, then rope types, then new objects
}

var src = loadJsonc("assets/Data/levels.json");
var byId = {};
src.doc.levels.forEach(function (l) { byId[l.levelId] = l; });
process.argv.slice(2).forEach(function (f) {
  fs.readFileSync(f, "utf8").split("\n").filter(Boolean).forEach(function (line) {
    var d = JSON.parse(line);
    var old = byId[d.levelId];
    if (old && old.theme != null && d.theme == null) d.theme = old.theme;
    byId[d.levelId] = d;
  });
});

var missing = ORDER.filter(function (id) { return !byId[id]; });
if (missing.length) { console.error("missing levels: " + missing.join(", ")); process.exit(1); }

var seen = {};
var levels = ORDER.map(function (id, i) {
  var d = JSON.parse(JSON.stringify(byId[id]));
  delete d.intro;
  var fresh = mechanics(d).filter(function (k) { return !seen[k]; });
  fresh.forEach(function (k) { seen[k] = true; });
  if (fresh.length) d.intro = fresh[0];
  if (fresh.length > 1) console.error("note: level " + (i + 1) + " (" + id + ") also first shows " + fresh.slice(1).join(", ") + " (unbadged)");
  d.hint = i < 2;
  // Key order: keep the file readable.
  var o = { levelId: d.levelId, rows: d.rows, moves: d.moves, par: d.par, hint: d.hint };
  if (d.intro) o.intro = d.intro;
  if (d.theme != null) o.theme = d.theme;
  o.ropes = d.ropes; o.baskets = d.baskets; o.obstacles = d.obstacles || [];
  return o;
});

// levels.json: keep the header comment, rewrite the body.
var header = src.text.split("\n").filter(function (l) { return /^\s*\/\//.test(l); }).join("\n");
fs.writeFileSync(path.join(ROOT, "assets/Data/levels.json"), header + "\n{\n  \"levels\": [\n" +
  levels.map(function (l) { return "    " + JSON.stringify(l); }).join(",\n") + "\n  ]\n}\n");

var ord = loadJsonc("assets/Data/levelOrder.json");
var oheader = ord.text.split("\n").filter(function (l) { return /^\s*\/\//.test(l); }).join("\n")
  .replace(/10 skips the teaching levels\n\/\/\s*\(1–10\) on replay\./, LOOP_AFTER + " skips the intro chapters\n//                (1–" + LOOP_AFTER + ") on replay.");
var rows = [];
for (var i = 0; i < ORDER.length; i += 5) rows.push("    " + ORDER.slice(i, i + 5).map(function (id) { return JSON.stringify(id); }).join(", "));
fs.writeFileSync(path.join(ROOT, "assets/Data/levelOrder.json"), oheader + "\n\n{\n  \"order\": [\n" + rows.join(",\n") +
  "\n  ],\n  \"loopAfterX\": " + LOOP_AFTER + "\n}\n");

console.log(levels.length + " levels in order; intros: " + levels.map(function (l, i) { return l.intro ? (i + 1) + ":" + l.intro : null; }).filter(Boolean).join(" "));
