TUG & SPOOL — Rope Arrow Puzzle
===============================

A cozy sewing-themed puzzle: pull rope arrows free, wind them onto matching spool holders,
and reveal the picture hidden in every level.

Developers / new AI sessions: read HANDOVER.md first — it has the full architecture,
file map, rules, data formats, tools, known issues and release checklist.


Run it
------
- Serve this folder over HTTP (level data and audio are fetched; file:// will not work):
      python3 -m http.server 8080
  then open http://localhost:8080/index.html
- Works in portrait and landscape on phones, tablets and desktop browsers.


How to play
-----------
- Every level is an object silhouette (Heart, Cat, Rocket, Castle…) filled with rope arrows.
- Tap a rope to launch it in the direction its arrowhead points:
    * Blocked: it slides forward, bumps the rope in its way and springs back.
    * Free: it snakes off the board and winds onto a spool.
- Holders (top): colored boxes with 3 spools. A rope goes to a holder of its color.
  Only 2–3 holders are visible at once, but the board has more colors — plan ahead.
  The NEXT row shows upcoming holders. Filling 3 spools clears a holder.
- Dock (wooden tray with 5 pins): ropes with no matching holder wait here and jump to their
  holder when it appears. Dock full and no rope fits a holder = level failed.
- Grey "?" ropes are mystery ropes; they show their color once nothing blocks them.
- Clear every rope and holder to win and reveal the picture.
- Stars: 3 = no boosters, 2 = used a booster, 1 = used Continue.


Boosters & coins
----------------
- Coins: start with 100, earn coins for each level (replays pay less).
- Hint (unlocks at level 1): shows a rope that is safe to pull.
- Scissors (level 4): cut any rope free, even when blocked.
- +1 Pin (level 7): one more dock pin for this level.
- Reveal (level 12): shows the colors of all mystery ropes.
- Each booster comes with free uses when it unlocks; afterwards it costs coins.
- Failed? "+1 PIN" continues the level for coins.


Screens
-------
- Home: animated background, next mystery picture, MAP and PLAY.
- World Map: 6 worlds × 10 levels on a stitched path; replay any finished level.
- Pause (top-left in game): sound, music, home, restart, resume. Esc also pauses on desktop.


Project layout (short)
----------------------
  index.html              markup, CSS, SVG icons, script tags
  assets/js/              game code (see HANDOVER.md §3; some files there are legacy/unused)
  assets/Data/            levels.json, levelOrder.json (generated)
  assets/Audio/AB/        all music and sound effects (generated)
  assets/UI/              coin icon and UI images
  tools/arrowLevelGen.js  generate + verify levels      node tools/arrowLevelGen.js [--check]
  tools/makeAudio.js      render music + sound effects  node tools/makeAudio.js
  tools/e2e.mjs           headless Chrome regression    node tools/e2e.mjs [--shots]
  HANDOVER.md             full developer handover


Before release
--------------
- Remove the debug menu: delete  <script src="assets/js/debugMenu.js"></script>  in index.html.
- Add the portal SDK script (Poki / CrazyGames / Playgama) — see assets/js/platform.js.
- Full checklist: HANDOVER.md §10.
