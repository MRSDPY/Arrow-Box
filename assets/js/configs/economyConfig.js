/*
 * ============================================================
 *  Economy Config — Rope Drop
 * ============================================================
 *  Coin rewards. PERFECT = solved using no more moves than the
 *  level's par (its reference solution length).
 * ============================================================
 */

window.ECONOMY_CONFIG = {
  coinsPerfect: 100,
  coinsNormal: 50,
  /** One extra anchor move, offered once per attempt when moves hit zero. */
  extraMoveCost: 150,
  /** Shows the next anchor to drag. Each purchase uses one hint from the level budget. */
  hintCost: 50,
  /** Unlocks one rope-and-basket colour set. Does not change the puzzle. */
  skinCost: 300,
  /**
   * Paid hints allowed on a level. The first matching band wins.
   * Levels 1 and 2 have none. Later bands follow the curriculum: more ropes,
   * then obstacles, then special ropes.
   */
  hintBands: [
    { maxLevel: 2, hints: 0 },
    { maxLevel: 5, hints: 1 },
    { maxLevel: 15, hints: 2 },
    { maxLevel: 25, hints: 3 },
    { maxLevel: 35, hints: 3 },
    { maxLevel: 50, hints: 4 },
  ],
  /** Star chest on the home screen: opens every N stars earned (best per level). */
  starChestEvery: 15,
  starChestCoins: 150,
  /** Daily calendar rewards for days 1–7 (missing a day restarts at day 1). */
  dailyCoins: [50, 75, 100, 125, 150, 200, 400],
  /** Hard levels (toughest level of each chapter, picked from level data) pay this multiplier. */
  hardCoinMult: 2,
  /** Coins per bonus gem collected during a winning drop. */
  gemCoins: 25,
  /** Gift chest at the end of each chapter on the level map. */
  chapterGiftCoins: 200,
  /** Win-streak coin multiplier is in index.html (×1.2 at 2, ×1.5 at 3–4, ×2 at 5+). */
  /** How many coin sprites fly to the counter on a reward. */
  burstCoins: 12,
};
