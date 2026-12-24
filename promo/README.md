# Promo videos (hook videos / ads)

Vertical **1080x1920 MP4 (H.264 + AAC, 60 fps)** videos made from the **real game**: real levels, real
rope physics, the game's own sounds and music. Made for YouTube Shorts, Instagram Reels, TikTok,
Facebook Reels and Google / Meta app-install ads.

```powershell
S:\AndroidDev\node\node.exe tools\makePromo.mjs              # list the videos
S:\AndroidDev\node\node.exe tools\makePromo.mjs one-rope     # render one -> promo\out\one-rope.mp4
S:\AndroidDev\node\node.exe tools\makePromo.mjs all          # render every video
```

Options: `--draft` (30 fps, smaller, fast check), `--fps 30`, `--keep` (keep the JPEG frames in
`promo/out/<id>-frames/` to inspect), `--probe "<js>"` (print a page value whenever it changes, for debugging).
A 20 s video takes about 2 minutes at 30 fps and about 4 minutes at 60 fps. Output goes to `promo/out/` (git-ignored).

## The videos (`promo/videos.js`)

| id | Hook (first 2 s) | Best for |
|---|---|---|
| `one-rope` | "Only 1 rope can move!" + countdown, then the right rope | Shorts (comment bait), ads |
| `guess-picture` | "Guess the picture!" / "Answer at the end", reveal "It's a FOX!" | Daily Shorts series |
| `satisfying` | "Sound ON", fast rope winding, no hand | Shorts, Reels, cheap ad views |
| `one-pin-left` | "Only 1 pin left... One wrong tap = GAME OVER", then PHEW | **#1 paid ad hook** |
| `level-1-vs-100` | Level 1 (tiny) then a hard cut to Level 100 | Shorts, ads |
| `which-rope` | "Which rope is free?", wrong tap (NOPE, heart lost), right tap | Shorts, ads |
| `fail-then-win` | "Me tapping without looking", 3 wrong taps, real OUT OF HEARTS popup, TRY AGAIN, clean solve | **Fail-bait ad** (honest: it is the real game) |
| `scissors-save` | "This rope is STUCK", then the Scissors booster cuts it | Shorts, ads (shows boosters) |
| `speedrun` | "Can you beat my time?" with a stopwatch, then "Comment your time" | Shorts (comments) |
| `before-after` | "This mess..." then the finished picture "...becomes THIS", then "Watch how" | Shorts, Reels, Pinterest |
| `mystery-rope` | "What color is the ? rope?" + countdown, the rope reveals its color | Shorts (comments) |
| `one-more-level` | "POV: it's 2 AM and you said just one more level", ends "5 AM" | Shorts, Reels, TikTok (meme) |

### 16:9 Google Ads videos (1920x1080)

Videos with `landscape: true` render on `promo/stage.html`: the real game runs unchanged in a portrait
iframe in the middle at full height, top captions move to the left panel, and the app icon, logo and a
changing feature line (`D.brandLines`) stay on the right from the first frame (YouTube ads can be skipped
after 5 s, so the brand shows at once). The end card is full width: logo on the left, PLAY FREE and the
official badge on the right. `--landscape` puts any portrait video on the stage as `<id>-16x9.mp4`.

| id | Script | Length |
|---|---|---|
| `ad-fail-then-win` | L2: three careless taps, real OUT OF HEARTS, TRY AGAIN, clean solve, picture, end card | 22 s |

```powershell
S:\AndroidDev\node\node.exe tools\makePromo.mjs ad-fail-then-win   # one 16:9 ad
S:\AndroidDev\node\node.exe tools\makePromo.mjs all16x9            # every 16:9 ad
```

### CrazyGames preview videos (silent, gameplay only)

CrazyGames needs a landscape AND a portrait preview: 1080p, 15-20 s, max 50 MB, **no sound**, no captions /
"Play now" / logo intro / end card / mouse cursor, opening like the cover. `cg-landscape` (1920x1080, the game's
own landscape layout, not the ad stage: `landscape: 'native'`) and `cg-portrait` (1080x1620, 2:3: CrazyGames refuses 9:16) start in the
middle of Octopus (level 49) with ropes already flying, show its picture within a few seconds, then play Peacock (level 100) with one cut
to its picture. The first frame is the cover itself and nothing is fast-forwarded (CrazyGames' own tips). They play when someone points at the cover, so the first seconds decide.
Options used: `silent: true` (no audio track in the MP4), `bitrate: 12e6` (about 28 MB), `group: 'crazygames'`.

```powershell
S:\AndroidDev\node\node.exe tools\makePromo.mjs crazygames   # -> promo\out\cg-landscape.mp4 + cg-portrait.mp4
```

Every video ends on the same end card: app icon, logo, a tagline, a pulsing **PLAY FREE** button that
the hand taps, and a store line under it.

### Google Play badge (brand rules)

Google only allows its **official** "Get it on Google Play" badge artwork, unmodified (no redrawing, no
color change, no stretching), at least 28 px tall, with clear space of 1/4 of its height, on a solid or
simple background. The standalone Play triangle icon may not be used in marketing.
The official file is behind a free Partner Marketing Hub account:
https://partnermarketinghub.withgoogle.com/brands/google-play/google-play/lockups-icons-badges/

- Download the English "Get it on Google Play" badge PNG there and save it as
  **`promo/assets/google-play-badge.png`**. The end card shows it exactly as Google ships it (only a fade in;
  never scaled, recolored, framed or given a background) with the required clear space around it.
- The **Search "Tug & Spool"** line is always shown (links in Shorts / Reels are not clickable); without
  the badge file it is shown alone.
- For a non-English video, use the badge in that language.

## How it works

- `tools/makePromo.mjs` opens the game in headless Edge/Chrome at 432x768 CSS px x 2.5 = 1080x1920.
- `promo/vclock.js` (injected before the game loads) freezes time. For each frame the tool advances
  the clock by exactly 1/fps (timers, `requestAnimationFrame`, CSS animations all follow), then takes a
  screenshot. However slow the capture, the video is perfectly smooth.
- `promo/director.js` is the "film crew": captions (`D.text`, `D.pill`, `D.tag`), the tapping hand
  (`D.tap`), markers around ropes (`D.mark`), camera zoom / shake (`D.camTo`, `D.shake`), countdown,
  timer, flash, jump cuts and the end card. It plays levels with the game's own solver, so every
  move is legal and every level is really solved.
- Every sound the game plays is logged with its time. `promo/encoder.html` mixes the game's sound
  files into a soundtrack (same gains, music ducking under the win jingle) and encodes H.264 + AAC
  with WebCodecs; a small built-in muxer writes the MP4. No ffmpeg needed.
- Headless capture sometimes returns a broken "tiled" frame; the tool detects it and shoots that
  frame again (time is frozen between frames, so the retake is identical).

## Making a new video

Add an entry to `promo/videos.js`:

```js
V['my-hook'] = {
  title: 'My hook',
  async run(D) {
    await D.level(42, { banner: false, reveal: true });   // set-up: not recorded
    await D.rec();                                         // recording starts here
    const t = D.text('Can you clear *THIS*?', { y: 0.12 }); // *gold* _red_ ~green~
    await D.playPlan(Infinity, { speed: 1.5, maxTime: 4 }); // solver plays with the hand
    t.out();
    await D.jumpCut(10);                                   // flash + skip to 10 ropes left
    await D.finish({ speed: 1.6 });                        // play to the win
    await D.camReset();
    await D.wait(2);                                       // picture reveal
    await D.endCard({ sub: 'Your tagline' });
    await D.wait(1.6);
    D.stopRecording();
  }
};
```

Keep captions in the top third (y 0.10 to 0.28): YouTube / TikTok cover the bottom and the right edge
with their own buttons. Keep the hook under 2 seconds and show the game moving from the first frame.
