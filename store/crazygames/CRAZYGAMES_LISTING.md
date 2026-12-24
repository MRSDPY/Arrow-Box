# CrazyGames listing — Tug & Spool: Rope Arrow Puzzle (2026-12-12)

Build: `HSCore\tools\build.js crazygames` -> `dist/crazygames/` (upload its contents) or `dist/tugspool-crazygames.zip`.
Covers: `cover-landscape-1920x1080.png`, `cover-portrait-800x1200.png`, `cover-square-800x800.png`
(re-render: `node tools/crazyCovers.mjs`; the top-left corner stays empty for CrazyGames' label). Source: `cover-3d.html`
(2026-12-24): the game's own objects, big and in 3D, no character because the game has none. Rule: judge a cover at 244x137 px, its
size on the site, next to other puzzle games: 2-5 giant shiny objects, one action, no small text. Not used: `cover-hero.html` (spool
character, `?c=pull` / `?c=tug`) and `cover.html` (flat board + holders).

**Status:** submitted 2026-12-12, not accepted ("overall quality ... does not yet meet the expectations"). Next try = a NEW
submission, from 2027-01-10 (closed over the holidays). 3 rejections in a row = 14 days wait. What changed since: `HANDOVER.md`,
"CrazyGames desktop version". Before submitting: upload the new zip as a draft and play it in their Preview tool.
**Mobile:** choose portrait only (the sideways phone layout is not made for this).

Form answers: engine HTML5 · desktop + mobile · progress save "LocalStorage (APS)" · tools: Claude ·
Google Play link + downloads · Marketing creatives URL: optional (Drive folder with `promo/out/*.mp4` + covers).

Preview videos (required): `promo/out/cg-landscape.mp4` (1920x1080) and `promo/out/cg-portrait.mp4` (1080x1620, 2:3),
silent, 15-20 s: opens on the cover, then real-speed gameplay (their tips: docs.crazygames.com/requirements/game-covers). Re-render: `S:\AndroidDev\node\node.exe tools\makePromo.mjs crazygames` (see `promo/README.md`).

## Description

Tug & Spool is a cozy arrow puzzle where every arrow is a rope!

Click a rope and, if nothing is in its way, it slides off the board and winds onto a spool of the same color. Only a few spools are open at a time, and ropes without a match wait on the pins. When the pins are full the level is lost, so think before you tug!

Clear the board and a stitched picture appears for your album.

**Features**
- 100 levels, from easy to brain-twisting
- Collect pictures in your album: hearts, cats, rockets and more
- New twists as you go: mystery ropes, locked holders and more
- Helpful boosters: Hint, Scissors, extra Pin, Reveal, Magnet and Shuffle
- Earn coins to decorate your own sewing room and unlock new thread skins
- Your progress is saved automatically

## Controls

- Left click (or tap on mobile) a rope to pull it in the direction its arrow points
- Blocked ropes bump and spring back. From level 8 a blocked rope costs one of your 3 hearts
- Click a booster button to use it
