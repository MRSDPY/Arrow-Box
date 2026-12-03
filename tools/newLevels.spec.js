/*
 * Level specs for tools/levelSolver.js gen. Each spec fixes ropes (colour, object, type),
 * baskets and obstacles; the solver finds placements that win with the real physics,
 * then scrambles `par` anchors into a start position (true minimum = par).
 *   requireObstacle  N objects in the reference solution must use an obstacle
 *   minTangles       crossings the start must have (gives the untangle step)
 *   slack            extra moves above par (default 1)
 */
module.exports = [
  // Level 22 (redesign): one long ramp that rolls objects right into the yellow basket.
  {
    levelId: "level_22", rows: 4, par: 4, slack: 1, intro: "ramp", requireObstacle: 1, minTangles: 1, seed: 22,
    ropes: [
      { color: "green", object: "apple" },
      { color: "pink", object: "ball" },
      { color: "yellow", object: "duck" },
    ],
    baskets: [{ color: "green", lane: 1 }, { color: "yellow", lane: 5 }, { color: "pink", lane: 7 }],
    obstacles: [{ kind: "ramp", from: [2.3, 905], to: [4.4, 985] }],
  },

  // ---- Chapter 7: Gadget Garden ----
  {
    levelId: "level_61", rows: 3, par: 2, slack: 2, intro: "conveyor", requireObstacle: 1, minTangles: 1, seed: 61,
    ropes: [{ color: "blue", object: "ball" }, { color: "orange", object: "cookie" }],
    baskets: [{ color: "orange", lane: 1 }, { color: "blue", lane: 7 }],
    obstacles: [{ kind: "conveyor", lane: 4, y: 960, length: 260, speed: 220 }],
  },
  {
    levelId: "level_62", rows: 3, par: 3, slack: 1, requireObstacle: 1, minTangles: 1, seed: 62,
    ropes: [{ color: "pink", object: "donut" }, { color: "green", object: "kitty" }, { color: "yellow", object: "burger" }],
    baskets: [{ color: "green", lane: 1 }, { color: "yellow", lane: 4 }, { color: "pink", lane: 7 }],
    obstacles: [{ kind: "conveyor", lane: 2.4, y: 930, length: 120, speed: 220 }],
  },
  {
    levelId: "level_63", rows: 4, par: 4, slack: 1, requireObstacle: 2, minTangles: 1, seed: 63,
    ropes: [{ color: "purple", object: "car" }, { color: "blue", object: "teddy" }, { color: "orange", object: "apple" }, { color: "yellow", object: "duck" }],
    baskets: [{ color: "orange", lane: 1 }, { color: "yellow", lane: 3 }, { color: "blue", lane: 5 }, { color: "purple", lane: 7 }],
    obstacles: [
      { kind: "conveyor", lane: 5.6, y: 930, length: 120, speed: -220 },
      { kind: "conveyor", lane: 2.4, y: 930, length: 120, speed: 220 },
    ],
  },
  {
    levelId: "level_64", rows: 3, par: 2, slack: 2, intro: "spring", requireObstacle: 1, minTangles: 1, seed: 64,
    ropes: [{ color: "pink", object: "jelly" }, { color: "green", object: "pizza" }],
    baskets: [{ color: "green", lane: 1 }, { color: "pink", lane: 7 }],
    obstacles: [{ kind: "spring", lane: 3.5, y: 1000, angle: 20, power: 900 }],
  },
  {
    levelId: "level_65", rows: 4, par: 3, slack: 1, requireObstacle: 1, minTangles: 1, seed: 65,
    ropes: [{ color: "orange", object: "cupcake" }, { color: "blue", object: "ball" }, { color: "yellow", object: "gift" }],
    baskets: [{ color: "blue", lane: 1 }, { color: "yellow", lane: 4 }, { color: "orange", lane: 7 }],
    obstacles: [
      { kind: "spring", lane: 5.5, y: 1000, angle: -20, power: 900 },
      { kind: "bumper", lane: 2.5, y: 930 },
    ],
  },
  {
    levelId: "level_66", rows: 4, par: 4, slack: 1, requireObstacle: 2, minTangles: 1, seed: 66,
    ropes: [{ color: "green", object: "watermelon" }, { color: "pink", object: "cookie" }, { color: "yellow", object: "kitty" }, { color: "blue", object: "cake" }],
    baskets: [{ color: "pink", lane: 1 }, { color: "blue", lane: 3 }, { color: "yellow", lane: 5 }, { color: "green", lane: 7 }],
    obstacles: [
      { kind: "conveyor", lane: 2.4, y: 950, length: 120, speed: 220 },
      { kind: "fan", lane: 4, y: 800, width: 240, height: 180, dir: -1 },
    ],
  },
  {
    levelId: "level_67", rows: 3, par: 2, slack: 2, intro: "fan", requireObstacle: 1, minTangles: 1, seed: 67,
    ropes: [{ color: "yellow", object: "duck" }, { color: "blue", object: "cake" }],
    baskets: [{ color: "blue", lane: 2 }, { color: "yellow", lane: 6 }],
    obstacles: [{ kind: "fan", lane: 4, y: 880, width: 300, height: 240, dir: 1 }],
  },
  {
    levelId: "level_68", rows: 4, par: 3, slack: 1, requireObstacle: 1, minTangles: 1, seed: 68,
    ropes: [{ color: "pink", object: "kitty", type: "balloon" }, { color: "orange", object: "burger" }, { color: "green", object: "apple" }],
    baskets: [{ color: "pink", lane: 1 }, { color: "green", lane: 4 }, { color: "orange", lane: 7 }],
    obstacles: [{ kind: "fan", lane: 4.5, y: 860, width: 340, height: 260, dir: -1 }],
  },
  {
    levelId: "level_69", rows: 4, par: 4, slack: 1, requireObstacle: 2, minTangles: 1, seed: 69,
    ropes: [{ color: "blue", object: "gift", type: "heavy" }, { color: "yellow", object: "jelly" }, { color: "purple", object: "donut" }, { color: "orange", object: "teddy" }],
    baskets: [{ color: "orange", lane: 1 }, { color: "blue", lane: 3 }, { color: "purple", lane: 5 }, { color: "yellow", lane: 7 }],
    obstacles: [
      { kind: "fan", lane: 3, y: 870, width: 280, height: 220, dir: 1 },
      { kind: "ramp", from: [7.6, 900], to: [6.4, 975] },
    ],
  },
  {
    levelId: "level_70", rows: 4, par: 5, slack: 1, requireObstacle: 2, minTangles: 1, seed: 70,
    ropes: [{ color: "green", object: "duck" }, { color: "pink", object: "cookie" }, { color: "yellow", object: "cupcake" }, { color: "blue", object: "ball", type: "balloon" }],
    baskets: [{ color: "pink", lane: 1 }, { color: "blue", lane: 3 }, { color: "yellow", lane: 5 }, { color: "green", lane: 7 }],
    obstacles: [
      { kind: "spring", lane: 3, y: 1000, angle: 20, power: 900, width: 110 },
      { kind: "fan", lane: 5, y: 820, width: 240, height: 180, dir: -1 },
    ],
  },

  // ---- Chapter 8 opener: gadgets meet portals and paint ----
  {
    levelId: "level_71", rows: 4, par: 4, slack: 1, requireObstacle: 2, minTangles: 1, seed: 71,
    ropes: [{ color: "purple", object: "apple" }, { color: "orange", object: "pizza" }, { color: "blue", object: "kitty" }],
    baskets: [{ color: "blue", lane: 1 }, { color: "purple", lane: 4 }, { color: "orange", lane: 7 }],
    obstacles: [
      { kind: "conveyor", lane: 5.6, y: 950, length: 120, speed: -220 },
      { kind: "portal", lane: 2.5, y: 880, toLane: 7, toY: 900, r: 58 },
    ],
  },
  {
    levelId: "level_72", rows: 4, par: 4, slack: 1, requireObstacle: 2, minTangles: 1, seed: 72,
    ropes: [{ color: "yellow", object: "burger" }, { color: "green", object: "ball" }, { color: "pink", object: "gift" }, { color: "purple", object: "duck" }],
    baskets: [{ color: "green", lane: 1 }, { color: "yellow", lane: 3 }, { color: "purple", lane: 5 }, { color: "pink", lane: 7 }],
    obstacles: [
      { kind: "gate", lane: 2, y: 850, color: "purple", width: 150 },
      { kind: "fan", lane: 4, y: 800, width: 240, height: 180, dir: 1 },
      { kind: "gem", lane: 7, y: 820 },
    ],
  },
];
