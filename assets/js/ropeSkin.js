/*
 * Rope colour skins. A skin recolours ropes, baskets, and the toys that
 * share those colours. Level layout, matching, and physics stay the same.
 */
(function (root) {
  "use strict";

  var visuals = null;
  var classic = null;
  var equipped = "classic";
  var owned = { classic: true };
  var equippedKey = "";
  var ownedKey = "";

  function persist() {
    root.localStorage.setItem(equippedKey, equipped);
    root.localStorage.setItem(ownedKey, JSON.stringify(owned));
  }

  function paletteOf(id) {
    if (!id || id === "classic") return classic;
    var list = (visuals && visuals.skins) || [];
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === id && list[i].palette) return list[i].palette;
    }
    return classic;
  }

  function apply() {
    if (visuals) visuals.palette = paletteOf(equipped);
    if (root.ObjectSprites && root.ObjectSprites.clear) root.ObjectSprites.clear();
  }

  function init(opts) {
    visuals = opts.visuals;
    classic = visuals.palette;
    visuals.classicPalette = classic;
    equippedKey = opts.equippedKey;
    ownedKey = opts.ownedKey;
    equipped = root.localStorage.getItem(equippedKey) || "classic";
    owned = { classic: true };
    try {
      var saved = JSON.parse(root.localStorage.getItem(ownedKey) || "{}");
      if (saved && typeof saved === "object") {
        for (var k in saved) if (saved[k]) owned[k] = true;
      }
    } catch (e) { /* keep classic */ }
    if (!paletteOf(equipped) || (equipped !== "classic" && !owned[equipped])) equipped = "classic";
    apply();
  }

  function equip(id) {
    if (!owned[id]) return false;
    equipped = id;
    persist();
    apply();
    return true;
  }

  root.RopeSkin = {
    init: init,
    equip: equip,
    apply: apply,
    id: function () { return equipped; },
    owned: function (id) { return !!owned[id]; },
    markOwned: function (id) { owned[id] = true; persist(); },
    list: function () { return (visuals && visuals.skins) || []; },
  };
})(typeof window !== "undefined" ? window : globalThis);
