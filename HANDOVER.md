# Arrow Box Puzzle — Handover

Context for anyone (human or AI model) picking up this project. Read this first, then
`README.txt` for the player-facing rules. Last updated: 2026-12-03.

---

## 1. What the game is

A casual mobile/web puzzle: **arrow-escape** puzzle + **screw/holder sort**, with a sewing/craft theme.

- The board is an **object silhouette** (Heart, Cat, Rocket…) completely filled with **rope arrows**.
- Tap a rope: if nothing blocks its line of fire it **snakes off the board** and flies to a **holder**
  (colored box with 3 wooden spools) of the same color and **winds onto a spool**.
- Only **2–3 holders are visible** at a time but the board has up to 6 colors; ropes with no
  matching holder go to the **dock** (5 brass pins). Dock full + no rope fits a holder = **fail**.
- Filling all 3 spools clears the holder; the next queued holder drops in and pulls matching
  ropes from the dock.
- Clearing the board **reveals the picture** (tiles pop in the object's colors, outline gets stitched).
- Meta: coins, 4 boosters, stars (1–3) per level, world map with 6 worlds × 10 levels.

Target platforms: **web portals** (Poki, CrazyGames, Playgama) and **mobile** (portrait + landscape).

### Design decisions agreed with the owner (keep these)
- Ropes look like **twisted thread**, holders are **spool boxes**, the dock is **pins** — rope
  must visibly **wrap onto** the spool/pin.
- Blocked tap: rope slides forward until its tip touches the blocker, springs back; blocker
  flashes red and shakes (like the original arrow puzzle games).
- **Never show all holder colors at once** — the restriction/planning is the core hook.
- Levels are **object shapes**; the cleared shape is **revealed as a picture**.
- UI must feel premium (particles, transitions, juicy popups) but **not crowded**; background
  decorations stay **low opacity** so they are never mistaken for interactive elements.
- Sound must be **subtle and smooth** (soft kalimba/bells/e-piano palette), music calm.
- The **debug menu stays during development**; remove it only for release builds.

---

## 2. How to run & test

```bash
cd "Arrow Puzzle"
python3 -m http.server 8080        # any static server; files are fetched, file:// won't work
# open http://localhost:8080/index.html
```

| Command | What it does |
|---|---|
| `node tools/arrowLevelGen.js` | Regenerates `assets/Data/levels.json` + `levelOrder.json` and verifies them |
| `node tools/arrowLevelGen.js --check` | Verifies current levels: solvable, color counts, difficulty stats |
| `node tools/arrowLevelGen.js 12` | Dry-run generation of one level (no file write) |
| `node tools/makeAudio.js` | Re-renders all music/SFX WAVs to `assets/Audio/AB/` (then encode, see §9) |
| `node tools/e2e.mjs [--shots]` | Headless-Chrome regression test (see below) |

`tools/e2e.mjs` starts its own server and drives the real game in headless Chrome: page boots
without JS errors, audio decodes, all 30 levels are won by replaying solver solutions through
the real game logic in portrait (390×844) and landscape (800×450), fail popup + Continue work,
layouts fit at 6 screen sizes, the world map renders. `--shots` saves screenshots to
`tools/e2e-out/`. Needs Node 22+ and Google Chrome (`CHROME=/path` to override).
**Note:** `e2e.mjs` was written at the end of the last session and has **not been run yet** —
run it once and fix anything that fails before relying on it. During development the same checks
were run with ad-hoc scripts and all passed.

There is **no git repository**. Initialise one before making big changes:
`git init && git add -A && git commit -m "baseline"`.

---

## 3. File map

Everything the game loads is listed in `index.html` (script order matters, all plain
`<script>` globals, no build step, no npm dependencies):

| File | Role |
|---|---|
| `index.html` | All markup, all CSS (incl. responsive rules), inline SVG icon/prop symbols, script tags |
| `assets/js/audioEngine.js` | `AudioEngine` — Web Audio: SFX, music crossfade, ducking, pause muffle, mute; `<audio>` fallback |
| `assets/js/viewport.js` | `GameViewport` — sets `body.landscape/portrait/short`, CSS var `--ui`, blocks scroll/zoom/long-press, fires `gameviewport` event |
| `assets/js/platform.js` | `Platform` — Poki / CrazyGames / Playgama SDK adapter (no-op without an SDK) |
| `assets/js/homeScene.js` | `SkyShader` (WebGL animated background on every screen) + `HomeProps` (drifting yarn/buttons/needle on home) |
| `assets/js/uiFx.js` | `UiFx` — screen-space particles: confetti, fireworks, star bursts, sparkles, ambient glints |
| `assets/js/fxParticles.js` | `FxParticles` — pooled in-game particles + floating text (drawn by the renderer) |
| `assets/js/arrowColors.js` | `ArrowColors` — the 6 colors: mint, pink, purple, orange, blue, yellow (fill/dark/light) |
| `assets/js/arrowLevels.js` | `ArrowLevels` — loads `levels.json`/`levelOrder.json`, `getLevel(n)` (loops after the end), procedural fallback generator |
| `assets/js/arrowSolver.js` | `ArrowSolver` — rules model + DFS solver + casual-player simulation (shared by game and Node tools) |
| `assets/js/arrowRenderer.js` | `ArrowRenderer` — canvas drawing: board, ropes, holders, dock, flights, picture reveal, layout (portrait/landscape) |
| `assets/js/levelMap.js` | `LevelMap` — world map / level select (own drag scroller) |
| `assets/js/arrowGame.js` | `ArrowBoxGame` — main controller: state, input, rules, boosters, economy, popups, transitions, save |
| `assets/js/debugMenu.js` | Dev-only debug panel (DBG button). Delete its `<script>` tag for release |
| `assets/Data/levels.json` | 30 generated levels (see §5) |
| `assets/Data/levelOrder.json` | Play order + `loopAfterX` (endless loop start index) |
| `assets/Audio/AB/` | All audio actually used (generated) |
| `assets/UI/Icon-Coin-Button.svg` | The game's coin (gold sewing button with pink thread) |
| `assets/Fonts/Fredoka-*.ttf` | UI font |
| `tools/arrowLevelGen.js` | Level generator + verifier |
| `tools/makeAudio.js` | Offline synth that renders all audio |
| `tools/e2e.mjs` | Headless regression test |

### Legacy files — NOT used by this game (left from another project, "Rope Drop / Drop Ball")
Safe to ignore; delete when convenient (confirm with the owner first):
- `assets/js/`: `ropeDropGame.js`, `boardRenderer.js`, `dropSimulation.js`, `levelLayout.js`,
  `levelData.js`, `levelLoader.js`, `ropeGeometry.js`, `ropeSkin.js`, `objectSprites.js`,
  `translations.js`, `coinWallet.js`, `tutorialHand.js`, `viewportLock.js`, `configs/*`
- `tools/`: `verifyLevels.js`, `levelSolver.js`, `buildCurriculum.js`, `syncLevelData.js`,
  `curriculum.spec.js`, `newLevels.spec.js`, `makeMusic.js`
- `assets/Audio/*.wav|*.m4a` outside `AB/` (old RD/KPF sounds), `assets/KPF/` (3D preset kit),
  `assets/preset-choice.js`, `assets/Models/`, `assets/UI/Icon-Coin.svg`, `Logo-Rope-Drop.png`,
  `Graphic-GameLogo-PLACEHOLDER.png`, `Icon-Home/Settings/Close/Lock.png`
- `.claude/settings.local.json` contains permissions referring to the Drop Ball project.

`uiFx.js` and `fxParticles.js` came from that project but **are used** (adapted to the new coin).

---

## 4. Game rules (exact — the solver mirrors these)

- An arrow = ordered cells tail→head + `dir` (U/D/L/R; equals the last segment's direction).
- **Free** = no other remaining arrow occupies any cell on the ray from the head to the grid edge
  (the ray crosses empty/mask-outside cells too). Removing arrows never blocks others (monotone).
- Launch: goes to the **first active holder** of its color with a free spool (`filled+pending<3`),
  else to a **free dock pin**; if neither → bonk, then lose check.
- Holder reaches 3 → `completeTimer` (0.32 s) → `leaving` animation → `replaceBox()` takes the
  next `boxQueue` color and **pulls matching ropes from the dock** (cascade allowed).
- **Lose**: dock full and no free rope matches an open holder (checked only when nothing is
  flying/leaving). **Win**: no arrows, no holders, empty queue, nothing flying.
- Each color's rope count = 3 × its holders in `boxQueue`.
- "Safe move" fact used by the solver/hint: sending a free rope into a matching open holder
  never hurts, so the solver applies those greedily and only branches on which rope to dock.

---

## 5. Levels

`levels.json` entry:
```jsonc
{ "levelId": "level_08", "name": "Cat", "art": {"#":"#F4A259","a":"#FF8FA3"},
  "mask": ["#.......#", "..."],          // any non-'.' = cell; '#'=main color, letters=accent (art.a/art.b)
  "rows": 8, "cols": 9, "activeBoxCount": 2, "dockSize": 5,
  "boxQueue": ["pink","orange", "..."],   // one entry per holder (3 ropes each)
  "arrows": [{ "id":1, "color":"pink", "dir":"L", "cells":[[2,3],[2,2]], "hidden":true }] }
```
- `hidden: true` = mystery "?" rope; reveals when it becomes free (`revealFreeRopes()`).
- Generator (`tools/arrowLevelGen.js`): `SHAPES` (ASCII masks), `ACCENTS` (overlay rows that
  recolor cells), `ART` (picture colors), `PLAN` (per-level difficulty: colors `k`, visible
  holders `A`, rope length, target casual win-rate band, hidden share, dock size).
  Pipeline: partition mask into snake paths → orient + repair until fully peelable → color
  assignment biased by peel depth → keep candidates whose **casual-player win rate** is in band
  and that the solver proves solvable. Deterministic seeds: re-running gives identical levels.
- Difficulty curve: L1–2 ~100%, mid levels 40–80%, spikes L10/L20/L30 (~20–40%), breathers
  L11/16/21/26. `levelOrder.json` loops from index 5 after level 30.
- Ideas not done yet: bigger boards for late levels, more shapes, levels > 30.

---

## 6. Architecture of `arrowGame.js`

Key members of `ArrowBoxGame`:
- `state` (per level): `arrows[]` (`removing`, `bonk`, `hidden`, `revealAnim`), `activeBoxes[]`
  (`color, filled, pending, wind[3], slotPop[3], completeTimer, leaving`), `boxQueue`,
  `dock[]/dockLen/dockWind/dockIncoming/dockOutgoing/dockPop`, `flyingRopes[]`, `status`
  (`playing|won|lost`), `mode` (`'cut'` for scissors), `reveal`, `toast`, `combo`, `continues`,
  `boostersUsed`, `mask`, `art`, `name`, `queueTotal`, `fx`.
- Flow: `startLevel(n)` → `onArrowTap` (bonk or `launchArrow`) → `updateRope` (track follows the
  path, winds via `onWind`) → `onRopeArriveBox` / `onRopeArriveDock` → `replaceBox` →
  `checkWinOrLose` → win: picture reveal → `showWin()`; lose: `triggerLose()` → `showFail()`.
- `update(dt)` advances all animation; `loop()` skips updates while `paused` or `hidden`;
  `timeScale` (debug) scales dt.
- `transition(fn, evt, label)` = circular wipe used for every screen change.
- `solverSnapshot()` converts live state → solver state (only when nothing is animating).
- `levelToken` increments per level start; delayed callbacks check it so stale timers die.

Renderer (`arrowRenderer.js`): `computeLayout(state)` (cached by size/counts) → `boxRects`,
`dockSlots`, `board`, `grid`, `ropeWidth`, `landscape`, `scale`. Ropes slide along dense
polylines (`buildPath`, `pointAt`, `traceSub`); `boardTrack()` = arrow cells + ray off-board,
`flightTrack()` = that + bezier to a spool. Static helpers: `ArrowRenderer.drawPicture`,
`spoolEntry`, `pointAt`.

---

## 7. Meta systems

**Save** (`localStorage['arrow_box_puzzle_save_v1']`):
`{ level, sfx, music, coins, boosters:{hint,cut,spool,reveal}, seen:{booster:true}, stars:{levelNum:1..3} }`
- `level` = highest unlocked; replays never lower it.

**Economy** (constants at the top of `arrowGame.js`): start 100 coins;
`levelReward(l) = 10 + floor(l/3)*2`; replays pay 1/3 (min 3); PERFECT +5 the first time a
level gets 3 stars; Continue = 60 coins (+30 each extra use in the same level), adds a dock pin.

**Stars**: 3 = no boosters, 2 = boosters used, 1 = used Continue.

**Boosters** (`BOOSTERS`):
| key | name | unlock lvl | price | free on unlock | effect |
|---|---|---|---|---|---|
| hint | Hint | 1 | 25 | 3 | safe move, solver-chosen dock move, or "No way out" |
| cut | Scissors | 4 | 50 | 2 | `mode='cut'`, next tapped rope launches ignoring blockers |
| spool | +1 Pin | 7 | 70 | 2 | `addDockSpool()` (max base+3) |
| reveal | Reveal | 12 | 35 | 2 | un-hides all mystery ropes |

Unlock popups are queued (`queueUnlocks` / `showNextUnlock`).

**World map** (`levelMap.js`): 6 worlds × 10 levels (Sewing Basket, Button Box, Quilt Meadow,
Yarn Mountain, Lace Lagoon, Velvet Castle), bottom-to-top, stitched path, nodes done/current/
locked, low-opacity props + clouds (seeded placement), own momentum scroller.

---

## 8. Screens, UI, FX

- Screens: `#screenHome`, `#screenMap`, `#screenGame` (`showScreen(name)`); overlays:
  `#overlayWin`, `#overlayFail`, `#modalBooster`, `#modalSettings` (pause/settings), `#sceneWipe`.
- Home: shader sky, drifting props, letter-animated title, "Next picture" mystery card, MAP + PLAY.
- Game HUD: pause, level badge + holder progress bar, coin pill; booster tray (bottom in
  portrait, right column in landscape); level-start banner with HARD/SUPER HARD tag.
- Win popup sequence: rays, picture thumbnail, stars one by one, coin count-up, coins fly to the
  HUD pill, buttons. Fail: shake-in card, near-miss bar, Continue with 10 s countdown.
- In-game particles via `state.fx` (`FxParticles`); screen particles via `UiFx` (`#fxTop`, `#fxBack`).

---

## 9. Audio

- Generated by `tools/makeAudio.js` (pure JS synth: e-piano, kalimba, bell, pad, bass, brushed
  drums, Freeverb reverb). Music: `bgm_menu` 72 BPM / 80 s, `bgm_game` 88 BPM / 87.27 s
  (seamless loops), jingles, ~19 SFX. After rendering, encode:
  ```bash
  cd assets/Audio/AB
  for f in bgm_menu bgm_game; do afconvert -f m4af -d aac -b 128000 $f.wav $f.m4a; done
  for f in jingle_win jingle_fail; do afconvert -f m4af -d aac -b 160000 $f.wav $f.m4a; done
  rm bgm_*.wav jingle_*.wav
  ```
- **Alternative gameplay track (not used)**: "Thread & Tea", a calm lo-fi loop (70 BPM, 32 bars =
  109.71 s), source `python tools/makeChillMusic.py [out.wav]`, encoded copy at
  `assets/Audio/backup/bgm_game_chill_70bpm.m4a`. The owner tried it and switched back to the
  original 88 BPM track. To use it: copy it over `AB/bgm_game.m4a` and set `MUSIC.game.loop` to
  `(32*4*60)/70`. Encode on Windows without ffmpeg:
  `powershell -ExecutionPolicy Bypass -File tools/encodeAac.ps1 in.wav out.m4a 128`.
- `audioEngine.js`: names → files/gains/pitch-variance in `SFX`; aliases `place`→`place1`,
  `star`→`star2`, `welldone`→`sparkle`. Music loop lengths are hard-coded in `MUSIC` (keep them in
  sync with the tool's bars/BPM). Track: `'menu'` on home/map, `'game'` in game.
- Holder spools play `place1/2/3` as they fill; completion plays `boxClear`; dock = `dock`.

---

## 10. Platforms & screens

- `viewport.js` → layouts: portrait (stacked) and landscape (left column holders+dock, board
  right, boosters vertical). Tested 280×653 … 1920×1080. Safe areas via `env(safe-area-inset-*)`.
- `platform.js`: add the portal SDK `<script>` in `index.html` (URLs in the file header).
  Hooks wired: loadingFinished, gameplayStart/Stop, happyTime (3 stars), commercialBreak before
  Next Level / Retry. `rewardedBreak()` exists but no UI uses it yet. **The SDK calls were
  written from API knowledge and are untested against real SDKs — verify with each portal's docs.**
- Game pauses + mutes on `visibilitychange`; Esc toggles pause.

### Release checklist
1. Remove `<script src="assets/js/debugMenu.js">` from `index.html`.
2. Add the target portal's SDK script tag; test ads/mute flow in their QA tool.
3. Delete legacy files (§3) to shrink the build; keep `assets/Audio/AB/`.
4. Run `node tools/arrowLevelGen.js --check` and `node tools/e2e.mjs`.
5. Replace emoji world icons on the map if the portal requires consistent art.

---

## 11. Debug menu (`debugMenu.js`)
DBG button (top-left): level jump/restart, solver step, auto-solve, instant win, force lose,
show hidden colors, speed 0.25×–4×, +500 coins, +5 boosters, unlock all, **reset save**
(tap twice — `confirm()` is blocked in embedded previews), live level stats (casual win %,
min dock pins, solvable-from-here).

---

## 12. Known issues / ideas backlog
- Levels finished before star tracking existed show 0 stars on the map.
- Hint button does nothing while a hint is already highlighted.
- Emoji world icons render differently per OS.
- Flying ropes keep their old paths if the screen rotates mid-flight (cosmetic).
- One unexplained debug-panel exception was seen once in `refreshInfo()` and never reproduced.
- Ideas: rewarded-ad option on the fail screen, daily reward, more worlds/levels, rope gloss
  shader, collection gallery of finished pictures, tutorial hand on level 1.

---

## 13. Working conventions
- Plain ES2020 in IIFEs exporting to `window`; no bundler. Keep new modules self-contained and
  add the `<script>` tag in the right order.
- After gameplay/rule changes: update `arrowSolver.js` too, then run the generator `--check` and e2e.
- Verify visual changes with headless-Chrome screenshots (see `tools/e2e.mjs` for the CDP pattern).
- Keep UI uncluttered, decorations low-opacity, sounds subtle (owner feedback).
