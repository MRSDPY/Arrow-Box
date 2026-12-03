/*
 * Level loader — reads assets/Data/levels.json (definitions) and
 * assets/Data/levelOrder.json (play order + endless loop) and maps the
 * player's level number onto a level definition.
 */
(function (root) {
  "use strict";

  var byId = {};
  var order = [];
  var loopAfterX = 0;
  var promise = null;

  // The data files allow whole-line // comments (JSONC style header).
  function stripLineComments(text) {
    return text.split("\n").filter(function (line) { return !/^\s*\/\//.test(line); }).join("\n");
  }

  function ingest(levelsDoc, orderDoc) {
    byId = {};
    (levelsDoc.levels || []).forEach(function (lv) { byId[lv.levelId] = lv; });
    order = (orderDoc.order && orderDoc.order.length ? orderDoc.order : (levelsDoc.levels || []).map(function (lv) { return lv.levelId; }))
      .filter(function (id) { return !!byId[id]; });
    loopAfterX = Math.max(0, Math.min(Math.max(order.length - 1, 0), orderDoc.loopAfterX | 0));
  }

  function fetchJson(url) {
    return fetch(url).then(function (res) {
      if (!res.ok) throw new Error(url + " " + res.status);
      return res.text();
    }).then(function (text) { return JSON.parse(stripLineComments(text)); });
  }

  function load() {
    if (promise) return promise;
    // Packed by <script src="assets/js/levelData.js">. GameVault drops runtime
    // fetches, so the board never appears if we only load the JSON files.
    if (root.ROPE_LEVEL_DATA && root.ROPE_LEVEL_ORDER) {
      ingest(root.ROPE_LEVEL_DATA, root.ROPE_LEVEL_ORDER);
      promise = Promise.resolve(order.length);
      return promise;
    }
    promise = Promise.all([
      fetchJson("assets/Data/levels.json"),
      fetchJson("assets/Data/levelOrder.json"),
    ]).then(function (res) {
      ingest(res[0], res[1]);
      return order.length;
    });
    return promise;
  }

  /** Level definition for a 1-based level number; loops forever past the end of the order. */
  function getDef(levelNumber) {
    if (!order.length) return null;
    var idx = Math.max(0, (levelNumber | 0) - 1);
    if (idx >= order.length) {
      var span = order.length - loopAfterX;
      idx = loopAfterX + ((idx - order.length) % span);
    }
    return byId[order[idx]];
  }

  root.LevelLoader = {
    load: load,
    getDef: getDef,
    count: function () { return order.length; },
  };
})(typeof window !== "undefined" ? window : globalThis);
