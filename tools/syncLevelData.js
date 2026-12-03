#!/usr/bin/env node
/*
 * Rebuilds assets/js/levelData.js (the copy the game actually loads) from the
 * source of truth: assets/Data/levels.json + assets/Data/levelOrder.json.
 *   node tools/syncLevelData.js
 */
"use strict";
var fs = require("fs"), path = require("path");
var ROOT = path.join(__dirname, "..");

function loadJsonc(f) {
  var t = fs.readFileSync(path.join(ROOT, f), "utf8");
  return JSON.parse(t.split("\n").filter(function (l) { return !/^\s*\/\//.test(l); }).join("\n"));
}

var levels = loadJsonc("assets/Data/levels.json");
var order = loadJsonc("assets/Data/levelOrder.json");
var ids = {};
levels.levels.forEach(function (l) { ids[l.levelId] = true; });
order.order.forEach(function (id) { if (!ids[id]) throw new Error("levelOrder.json references missing " + id); });

var rows = [];
for (var i = 0; i < order.order.length; i += 5) {
  rows.push("    " + order.order.slice(i, i + 5).map(function (id) { return JSON.stringify(id); }).join(", "));
}

var out = "/* Level data for Rope Drop.\n" +
  "   Assigned here so GameVault packs it with the page. The vault only bundles\n" +
  "   files referenced by a script/src or link/href; a runtime fetch of the JSON\n" +
  "   files is dropped, which leaves the play area blank.\n" +
  "   Source of truth remains assets/Data/levels.json and assets/Data/levelOrder.json.\n" +
  "   Regenerate this file with `node tools/syncLevelData.js` when those change. */\n" +
  "window.ROPE_LEVEL_DATA = {\n" +
  "  \"levels\": [\n" +
  levels.levels.map(function (l) { return "    " + JSON.stringify(l); }).join(",\n") + "\n" +
  "  ]\n" +
  "};\n" +
  "window.ROPE_LEVEL_ORDER = {\n" +
  "  \"order\": [\n" + rows.join(",\n") + "\n  ],\n" +
  "  \"loopAfterX\": " + (order.loopAfterX | 0) + "\n" +
  "};\n";

fs.writeFileSync(path.join(ROOT, "assets/js/levelData.js"), out);
console.log("levelData.js: " + levels.levels.length + " levels, order " + order.order.length);
