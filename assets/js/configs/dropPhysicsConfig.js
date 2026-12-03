/*
 * ============================================================
 *  Drop Physics Config — Rope Drop
 * ============================================================
 *  Tuning for the DROP phase simulation (assets/js/dropSimulation.js).
 *  Units: world units (see boardConfig.js) and SECONDS.
 *  The simulation is stepped only from updatePhysics(dt) on the
 *  template's fixed timestep (assets/js/configs/physicsConfig.js),
 *  so identical boards always play out identically.
 *
 *  Changing values here can change which placements succeed —
 *  re-run tools/levelLab.html afterwards to re-verify every level.
 * ============================================================
 */

window.DROP_PHYSICS_CONFIG = {
  gravity: 3000,

  /** Ropes tighten for this long after DROP before letting go. */
  releaseDelay: 0.2,
  /** Tangled objects are yanked into a knot over this long. */
  tangleZip: 0.28,

  /** A body resting slower than settleSpeed for settleTime falls asleep. */
  settleSpeed: 45,
  settleTime: 0.22,
  /** Hard stop for the drop phase. */
  maxTime: 4.5,
  /** Impacts slower than this never bounce (kills jitter). */
  restingSpeed: 70,

  /** Surface bounce multipliers (object bounce x surface). */
  surfaces: {
    basket: 0.45,
    floor: 0.45,
    wall: 0.8,
    ramp: 0.9,
    mover: 1.0,
    spinner: 1.0,
    bumper: 1.3,
    conveyor: 0.4,
    spring: 0.5,
  },
  bumperMinBounce: 0.6,
  bumperMaxBounce: 0.95,

  /** Rolling objects lose tangential speed at this rate (1/s) while in contact. */
  rollingResistance: 2.2,
  /** Non-rolling objects right themselves (cartoon wobble). */
  uprightSpring: 14,
  angularDamping: 4,

  /** Egg-style objects break above this impact speed. */
  defaultBreakSpeed: 2050,

  objects: {
    burger: { radius: 56, bounce: 0.35, friction: 0.5,  rolls: false, mass: 1.0, squash: 0.22 },
    pizza:  { radius: 54, bounce: 0.22, friction: 0.6,  rolls: false, mass: 0.9, squash: 0.14 },
    donut:  { radius: 54, bounce: 0.45, friction: 0.3,  rolls: true,  mass: 0.8, squash: 0.18 },
    duck:   { radius: 56, bounce: 0.8,  friction: 0.3,  rolls: false, mass: 0.7, squash: 0.38, squeaks: true },
    ball:   { radius: 54, bounce: 0.82, friction: 0.2,  rolls: true,  mass: 0.8, squash: 0.3 },
    teddy:  { radius: 57, bounce: 0.14, friction: 0.8,  rolls: false, mass: 1.0, squash: 0.24 },
    egg:    { radius: 52, bounce: 0.25, friction: 0.4,  rolls: true,  mass: 0.8, squash: 0.08, fragile: true },
    cake:   { radius: 57, bounce: 0.16, friction: 0.7,  rolls: false, mass: 1.2, squash: 0.32, wobbles: true },
    apple:  { radius: 54, bounce: 0.38, friction: 0.35, rolls: true,  mass: 0.9, squash: 0.12 },
    car:    { radius: 56, bounce: 0.3,  friction: 0.15, rolls: false, mass: 1.1, squash: 0.12, wheels: true },
    /** Springy, lands upright. */
    kitty:  { radius: 56, bounce: 0.55, friction: 0.55, rolls: false, mass: 0.8, squash: 0.3 },
    /** Rolls fast and far. */
    cookie: { radius: 54, bounce: 0.28, friction: 0.12, rolls: true,  mass: 0.7, squash: 0.08 },
    /** Soft and squishy; barely bounces. */
    cupcake:{ radius: 55, bounce: 0.15, friction: 0.7,  rolls: false, mass: 0.9, squash: 0.34 },
    /** Heavy thud; stays where it lands. */
    gift:   { radius: 56, bounce: 0.1,  friction: 0.9,  rolls: false, mass: 1.2, squash: 0.1 },
    /** Super bouncy and wobbly. */
    jelly:  { radius: 55, bounce: 0.92, friction: 0.4,  rolls: false, mass: 0.75, squash: 0.48 },
    /** Heaviest; rolls slowly. */
    watermelon: { radius: 57, bounce: 0.18, friction: 0.5, rolls: true, mass: 1.4, squash: 0.12 },
  },

  ropes: {
    normal:  {},
    /** Launches its object upward on release and adds bounce. */
    bouncy:  { popSpeed: 1150, bounceBonus: 0.15 },
    /** Pulls its object down faster; heavier in collisions, thuds instead of bouncing. */
    heavy:   { gravityScale: 1.8, massScale: 3, bounceScale: 0.5 },
    /** A balloon slows the fall (net upward force against gravity). */
    balloon: { gravityScale: 0.32, drag: 1.0, massScale: 0.45 },
    /** Its object sticks to the first obstacles it touches for a moment. */
    sticky:  { stickTime: 0.6, ghostTime: 0.3 },
    /** May cross other ropes: it cuts them instead of tangling. */
    cutter:  { cuts: true },
  },
};
