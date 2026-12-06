# Tug & Spool: Google App campaign copy

Google App campaigns (Android installs) build ads from the pieces you give them. Limits: **headline 30 characters, description 90 characters**,
up to 5 headlines and 5 descriptions. Every line below is within the limit (count in brackets).
Google mixes them in any order, so each headline and description must work alone, and none may depend on another.

## Headlines (pick 5, all 5 is best)

| # | Headline | Chars |
|---|---|---|
| 1 | Pull the Rope. Reveal the Art | 29 |
| 2 | The Most Satisfying Puzzle | 26 |
| 3 | Only 1 Rope Is Free. Find It! | 29 |
| 4 | Tug & Spool: Rope Puzzle | 24 |
| 5 | 100 Levels. Zero Stress. Free | 29 |

Spares to swap in and test:
- Can You Untangle It All? (23)
- Tap. Wind. Reveal. (18)
- Relaxing Arrow Puzzle Game (26)
- Brain Teaser You Can't Put Down (30)
- Every Arrow Is a Rope (21)

## Descriptions (pick 5)

| # | Description | Chars |
|---|---|---|
| 1 | Tap ropes, wind them onto spools and reveal a hand-stitched picture. Free to play! | 82 |
| 2 | Relaxing arrow puzzle with a twist: every arrow is a rope. Plan your moves! | 75 |
| 3 | 100 hand-made levels in 10 worlds. Easy to learn, hard to put down. | 67 |
| 4 | Satisfying sounds, cozy craft art and clever puzzles. Play offline anytime. | 74 |
| 5 | Think before you tug! One wrong tap can cost a heart. Install free today. | 72 |

Spares:
- Guess the picture before the last rope is wound. Free on Google Play. (68)
- A calm puzzle for busy days. Pull, wind, smile. (47)

(Check "Play offline" is true before using description 4. Rewarded ads work offline only if cached; the game itself plays offline.)

## Videos to upload (YouTube links, in `promo/out/`)

Google needs YouTube links, not files. Upload each as **unlisted** (not Shorts-only, so Google can use it) and paste the links.
Upload at least one vertical (9:16), one horizontal or square if you have it, and a few different hooks.
Strongest first:

1. `one-rope.mp4`: "Only 1 rope can move" hook, pure puzzle
2. `satisfying.mp4`: sound-on hook, wide appeal
3. `guess-picture.mp4`: curiosity hook, shows the reveal
4. `one-pin-left.mp4`: tension hook
5. `which-rope.mp4`: pause-and-pick hook
6. `level-1-vs-100.mp4`: shows depth
7. `fail-then-win.mp4`, `scissors-save.mp4`, `mystery-rope.mp4`: extra variety

Use the `ad-fail-then-win.mp4` and `before-after.mp4` as extra tests. Keep videos 15 to 30 seconds. The first 2 seconds must show the puzzle, with no logo intro.
If an upload has a Hit Square splash at the start, trim it off: those seconds are lost reach.

Tip: Google serves video assets best when there is **no end card with text that looks like a button**. Skip a fake "Install" button.

## Images (ready in `store/ads/`, made by `node tools/adArt.mjs`)

32 images: 8 designs x 4 sizes. In the Google Ads "Images" box, upload them by size.
Google needs: landscape 1.91:1 (1200x628), square 1:1 (1200x1200), portrait 4:5 (1200x1500), and vertical 9:16 (1080x1920 `-story`).
Upload at least 3 landscape, 3 square and 2 portrait; the more variety, the better Google can test.

| Design | Files | Hook | Priority |
|---|---|---|---|
| reveal | `reveal-landscape/square/portrait/story.png` | Pull the ropes, reveal the picture | 1 |
| spools | `spools-*.png` | So satisfying: wound spools | 1 |
| findit | `findit-*.png` | Which rope is free? Pause and pick | 1 |
| pictures | `pictures-*.png` | Collect 100 pictures | 2 |
| board | `board-*.png` | Tap. Wind. Reveal. | 2 |
| hard | `hard-*.png` | Think before you tug (Level 20 SUPER HARD) | 2 |
| spool | `spool-*.png` | Every arrow is a rope (the icon art) | 3 |
| levels | `levels-*.png` | 100 levels, 10 worlds (world map) | 3 |

Rules: images show the real game, with little text. Do not add fake buttons or prices. Check the pictures count claim (100) stays true after any update.
Re-render one design: `node tools/adArt.mjs reveal`. Edit headlines in `store/ads/ads.html` (the `TEXT` block).

## Final checks
- Store listing live and rated before spending (see HANDOVER open items).
- Campaign type: **App campaign, Installs**. Start with install optimisation, then switch to an in-app action (`tutorial_complete`, then `level_end`) once you have about 50 of them a week.
- Android only, 2 or 3 countries, daily budget around $10 to $20 for the first 1 to 2 weeks.
- Never claim "no ads", "offline rewards" or earnings: the game has ads.
