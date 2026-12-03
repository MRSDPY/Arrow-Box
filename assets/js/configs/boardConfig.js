/*
 * ============================================================
 *  Board Layout Config — Rope Drop
 * ============================================================
 *  All board geometry lives in fixed WORLD UNITS (1000 wide x
 *  1320 tall, y grows downward). The renderer scales the world
 *  to fit the screen, so nothing here is in CSS pixels.
 *
 *  Lane rule: a rope's object hangs at the horizontal midpoint
 *  of its two anchors, so with pegs on columns cA and cB the
 *  object sits in lane (cA + cB), at x = lanes.x0 + lane * lanes.dx.
 *  Keep lanes.dx = pegs.dx / 2 and lanes.x0 = pegs.x0 so that rule holds.
 *
 *  Geometry changes alter drop outcomes — regenerate/verify the
 *  levels in tools/levelLab.html afterwards.
 * ============================================================
 */

window.BOARD_CONFIG = {
  world: { width: 1000, height: 1320 },

  /** Peg sockets anchors can sit in. Levels choose how many rows are open. */
  pegs: { cols: 5, rows: 4, x0: 140, dx: 180, y0: 175, dy: 145, holeRadius: 26 },

  lanes: { count: 9, x0: 140, dx: 90 },

  anchor: {
    radius: 44,
    /** Touch radius for grabbing (world units — generous for thumbs). */
    grabRadius: 110,
    /** On release, snap to the nearest free peg within this distance. */
    snapRadius: 135,
    /** While dragging, pegs within this distance pull the anchor toward them. */
    magnetRadius: 80,
    magnetPull: 0.42,
    /** Exponential follow rate toward the finger (per second). */
    followRate: 34,
    liftScale: 1.22,
  },

  rope: {
    thickness: 22,
    /** Main sag (object drop below the anchors' midpoint). */
    sagBase: 22,
    sagPerDx: 0.11,
    sagPerDy: 0.04,
    /** Extra droop of each half of the rope between an anchor and the object. */
    segmentSag: 0.08,
    hookLength: 16,
    samplesPerSegment: 12,
  },

  /** Rounded pegboard panel drawn behind the pegs. */
  panel: { x: 38, y: 88, w: 924, h: 650, radius: 58 },

  basket: { width: 176, height: 145, rimY: 1110, wall: 8 },

  floorY: 1270,

  /** Invisible side walls keep objects on screen. */
  sideWallTop: -600,
};
