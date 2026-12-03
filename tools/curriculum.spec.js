/*
 * Curriculum specs for tools/levelSolver.js gen (see tools/newLevels.spec.js for the format).
 *   - lv_*      simple 2-rope intro levels, one new gadget each, for the early game
 *   - lv_mix_*  later remix levels combining gadgets
 *   - base: id  re-solves an existing level (moving gadgets slowed so timing is readable)
 * Generate:  node tools/levelSolver.js gen tools/curriculum.spec.js > out.jsonl
 */
function slow(ob) {
  if (ob.kind === "mover") return Object.assign({}, ob, { period: +(ob.period * 1.4).toFixed(2) });
  if (ob.kind === "spinner") return Object.assign({}, ob, { speed: +(ob.speed * 0.6).toFixed(2) });
  return ob;
}
var TWO = { rows: 3, par: 2, slack: 2, minTangles: 1 };
function intro(id, seed, ropes, baskets, extra) {
  return Object.assign({ levelId: id, seed: seed, ropes: ropes, baskets: baskets }, TWO, extra);
}

module.exports = [
  // ---------- Intro levels (early game) ----------
  intro("lv_bumper", 101, [{ color: "blue", object: "ball" }, { color: "yellow", object: "duck" }],
    [{ color: "yellow", lane: 2 }, { color: "blue", lane: 6 }], {
      requireObstacle: 1,
      variants: [
        [{ kind: "bumper", lane: 4, y: 930 }],
        [{ kind: "bumper", lane: 3.5, y: 950 }],
        [{ kind: "bumper", lane: 4.5, y: 900 }, { kind: "bumper", lane: 1, y: 900 }],
      ],
    }),
  intro("lv_ramp", 102, [{ color: "green", object: "apple" }, { color: "pink", object: "donut" }],
    [{ color: "pink", lane: 1 }, { color: "green", lane: 6 }], {
      requireObstacle: 1,
      variants: [
        [{ kind: "ramp", from: [2.6, 900], to: [4.8, 975] }],
        [{ kind: "ramp", from: [3, 920], to: [4.6, 985] }],
        [{ kind: "ramp", from: [7.4, 900], to: [5.2, 975] }],
      ],
    }),
  intro("lv_slider", 103, [{ color: "orange", object: "burger" }, { color: "blue", object: "kitty" }],
    [{ color: "orange", lane: 2 }, { color: "blue", lane: 6 }], {
      requireTiming: true,
      variants: [
        [{ kind: "mover", lane: 4, y: 950, length: 130, amp: 1.8, period: 3.2 }],
        [{ kind: "mover", lane: 4, y: 960, length: 120, amp: 2.2, period: 3.4 }],
        [{ kind: "mover", lane: 4, y: 940, length: 140, amp: 1.5, period: 3 }],
      ],
    }),
  intro("lv_door", 104, [{ color: "pink", object: "cake" }, { color: "green", object: "pizza" }],
    [{ color: "pink", lane: 2 }, { color: "green", lane: 6 }], {
      requireTiming: true,
      variants: [
        [{ kind: "door", lane: 5, y: 1000, length: 175, side: 1, period: 2.6 }],
        [{ kind: "door", lane: 7, y: 990, length: 175, side: -1, period: 2.6 }],
        [{ kind: "door", lane: 3, y: 1000, length: 175, side: -1, period: 2.8 }, { kind: "bumper", lane: 6, y: 900 }],
      ],
    }),
  intro("lv_spinner", 105, [{ color: "purple", object: "cookie" }, { color: "yellow", object: "teddy" }],
    [{ color: "purple", lane: 1 }, { color: "yellow", lane: 6 }], {
      requireTiming: true,
      variants: [
        [{ kind: "spinner", lane: 4, y: 950, length: 170, speed: 1.7 }],
        [{ kind: "spinner", lane: 3.5, y: 960, length: 160, speed: -1.6 }],
        [{ kind: "spinner", lane: 5, y: 950, length: 160, speed: 1.5 }],
      ],
    }),
  intro("lv_lift", 106, [{ color: "blue", object: "jelly" }, { color: "orange", object: "apple" }],
    [{ color: "orange", lane: 1 }, { color: "blue", lane: 6 }], {
      requireTiming: true,
      variants: [
        [{ kind: "lift", lane: 3.5, y: 950, length: 150, amp: 70, period: 2.4 }],
        [{ kind: "lift", lane: 4, y: 960, length: 170, amp: 60, period: 2.2 }, { kind: "ramp", from: [2.4, 880], to: [3.2, 910] }],
        [{ kind: "lift", lane: 6, y: 950, length: 120, amp: 60, period: 2.4 }],
      ],
    }),
  intro("lv_pendulum", 107, [{ color: "green", object: "gift" }, { color: "pink", object: "ball" }],
    [{ color: "green", lane: 1 }, { color: "pink", lane: 7 }], {
      requireTiming: true,
      variants: [
        [{ kind: "pendulum", lane: 4, y: 780, length: 200, amp: 50, period: 2.6 }],
        [{ kind: "pendulum", lane: 4, y: 800, length: 180, amp: 60, period: 2.8 }],
        [{ kind: "pendulum", lane: 3, y: 790, length: 190, amp: 45, period: 2.4 }],
      ],
    }),
  intro("lv_bubble", 108, [{ color: "yellow", object: "cupcake" }, { color: "blue", object: "donut" }],
    [{ color: "blue", lane: 1 }, { color: "yellow", lane: 7 }], {
      requireObstacle: 1,
      variants: [
        [{ kind: "bubble", lane: 4, y: 880, drift: 270, hold: 1.1 }],
        [{ kind: "bubble", lane: 3.5, y: 870, drift: 300, hold: 1.2 }],
        [{ kind: "bubble", lane: 4.5, y: 880, drift: -300, hold: 1.1 }],
      ],
    }),

  // ---------- Remix levels ----------
  {
    levelId: "lv_mix_01", rows: 4, par: 3, slack: 1, minTangles: 1, requireObstacle: 1, seed: 201,
    ropes: [{ color: "pink", object: "kitty" }, { color: "blue", object: "cookie" }, { color: "yellow", object: "burger" }],
    baskets: [{ color: "blue", lane: 1 }, { color: "yellow", lane: 4 }, { color: "pink", lane: 7 }],
    variants: [
      [{ kind: "lift", lane: 5.5, y: 940, length: 90, amp: 60, period: 2.4 }, { kind: "conveyor", lane: 2.4, y: 930, length: 120, speed: 220 }],
      [{ kind: "lift", lane: 2.5, y: 940, length: 90, amp: 60, period: 2.4 }, { kind: "conveyor", lane: 5.6, y: 930, length: 120, speed: -220 }],
    ],
  },
  {
    levelId: "lv_mix_02", rows: 4, par: 3, slack: 1, minTangles: 1, requireObstacle: 1, seed: 202,
    ropes: [{ color: "green", object: "duck" }, { color: "orange", object: "cake" }, { color: "purple", object: "apple" }],
    baskets: [{ color: "orange", lane: 1 }, { color: "purple", lane: 4 }, { color: "green", lane: 7 }],
    variants: [
      [{ kind: "door", lane: 5.5, y: 1000, length: 150, side: -1, period: 2.6 }, { kind: "spring", lane: 2, y: 1000, angle: 20, power: 900, width: 100 }],
      [{ kind: "door", lane: 3, y: 1000, length: 150, side: 1, period: 2.6 }, { kind: "spring", lane: 6, y: 1000, angle: -20, power: 900, width: 100 }],
    ],
  },
  {
    levelId: "lv_mix_03", rows: 4, par: 4, slack: 1, minTangles: 1, requireObstacle: 1, seed: 203,
    ropes: [{ color: "blue", object: "teddy" }, { color: "yellow", object: "jelly" }, { color: "pink", object: "pizza", type: "balloon" }, { color: "green", object: "donut" }],
    baskets: [{ color: "pink", lane: 1 }, { color: "green", lane: 3 }, { color: "yellow", lane: 5 }, { color: "blue", lane: 7 }],
    variants: [
      [{ kind: "pendulum", lane: 4, y: 780, length: 190, amp: 50, period: 2.6 }, { kind: "fan", lane: 2, y: 800, width: 220, height: 180, dir: -1 }],
      [{ kind: "pendulum", lane: 6, y: 790, length: 180, amp: 45, period: 2.6 }, { kind: "fan", lane: 3, y: 820, width: 240, height: 180, dir: -1 }],
    ],
  },
  {
    levelId: "lv_mix_04", rows: 4, par: 3, slack: 1, minTangles: 1, requireObstacle: 1, seed: 204,
    ropes: [{ color: "orange", object: "duck" }, { color: "purple", object: "gift" }, { color: "blue", object: "ball" }],
    baskets: [{ color: "purple", lane: 1 }, { color: "blue", lane: 4 }, { color: "orange", lane: 7 }],
    variants: [
      [{ kind: "bubble", lane: 3, y: 860, drift: 270, hold: 1.1 }, { kind: "door", lane: 6, y: 1000, length: 150, side: 1, period: 2.6 }],
      [{ kind: "bubble", lane: 5, y: 860, drift: -270, hold: 1.1 }, { kind: "door", lane: 2, y: 1000, length: 150, side: -1, period: 2.6 }],
    ],
  },
  {
    levelId: "lv_mix_05", rows: 4, par: 4, slack: 1, minTangles: 1, requireObstacle: 1, seed: 205,
    ropes: [{ color: "yellow", object: "watermelon" }, { color: "green", object: "kitty" }, { color: "pink", object: "cookie" }],
    baskets: [{ color: "green", lane: 1 }, { color: "pink", lane: 4 }, { color: "yellow", lane: 7 }],
    variants: [
      [{ kind: "lift", lane: 5.5, y: 940, length: 90, amp: 60, period: 2.4 }, { kind: "portal", lane: 2.5, y: 870, toLane: 7, toY: 870, r: 58 }],
      [{ kind: "lift", lane: 2.5, y: 940, length: 90, amp: 60, period: 2.4 }, { kind: "portal", lane: 5.5, y: 870, toLane: 1, toY: 870, r: 58 }],
    ],
  },
  {
    levelId: "lv_mix_06", rows: 4, par: 4, slack: 1, minTangles: 1, requireObstacle: 1, seed: 206,
    ropes: [{ color: "purple", object: "burger" }, { color: "blue", object: "apple" }, { color: "orange", object: "jelly" }, { color: "yellow", object: "cupcake" }],
    baskets: [{ color: "blue", lane: 1 }, { color: "orange", lane: 3 }, { color: "purple", lane: 5 }, { color: "yellow", lane: 7 }],
    variants: [
      [{ kind: "pendulum", lane: 4, y: 790, length: 190, amp: 50, period: 2.6 }, { kind: "bumper", lane: 1.5, y: 930 }, { kind: "bumper", lane: 6.5, y: 930 }],
      [{ kind: "pendulum", lane: 4, y: 800, length: 180, amp: 40, period: 2.4 }, { kind: "bumper", lane: 2, y: 900 }],
    ],
  },
  {
    levelId: "lv_mix_07", rows: 4, par: 4, slack: 1, minTangles: 1, requireObstacle: 1, seed: 207,
    ropes: [{ color: "green", object: "cake" }, { color: "pink", object: "duck" }, { color: "blue", object: "pizza" }],
    baskets: [{ color: "blue", lane: 1 }, { color: "pink", lane: 4 }, { color: "green", lane: 7 }],
    variants: [
      [{ kind: "door", lane: 2, y: 1000, length: 150, side: -1, period: 2.6, phase: 0.5 }, { kind: "gate", lane: 6, y: 860, color: "green", width: 150 }, { kind: "gem", lane: 4, y: 820 }],
      [{ kind: "door", lane: 6, y: 1000, length: 150, side: 1, period: 2.6 }, { kind: "gate", lane: 2, y: 860, color: "blue", width: 150 }, { kind: "gem", lane: 4, y: 820 }],
    ],
  },
  {
    levelId: "lv_mix_08", rows: 4, par: 5, slack: 1, minTangles: 1, requireObstacle: 1, seed: 208,
    ropes: [{ color: "yellow", object: "ball" }, { color: "orange", object: "teddy" }, { color: "purple", object: "kitty", type: "balloon" }, { color: "green", object: "apple" }],
    baskets: [{ color: "purple", lane: 1 }, { color: "green", lane: 3 }, { color: "orange", lane: 5 }, { color: "yellow", lane: 7 }],
    variants: [
      [{ kind: "door", lane: 6, y: 1000, length: 150, side: 1, period: 2.8 }, { kind: "pendulum", lane: 3, y: 780, length: 180, amp: 40, period: 2.6 }, { kind: "fan", lane: 2, y: 800, width: 200, height: 160, dir: -1 }],
      [{ kind: "lift", lane: 5, y: 950, length: 120, amp: 50, period: 2.4 }, { kind: "pendulum", lane: 3, y: 780, length: 180, amp: 40, period: 2.6 }, { kind: "fan", lane: 2, y: 800, width: 200, height: 160, dir: -1 }],
    ],
  },
].concat(["level_29", "level_30", "level_31", "level_32", "level_34", "level_35", "level_41", "level_43", "level_48", "level_49", "level_50"]
  .map(function (id, k) { return { base: id, seed: 300 + k, obstacleMap: slow }; }));
