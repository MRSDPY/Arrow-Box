# Tug & Spool: phone performance plan (heat, lag, sound)

Started 2026-12-05 after the first Play internal-testing build: the game felt laggy, the sound had small
glitches, and an S25 Ultra got warm after 3-4 minutes. Merges the owner's research (Claude chat
"JavaScript game engines", below) with Claude Code's own research and measurements.

## RULE: every new feature follows this plan (owner, 2026-12-21)

**Check this list while building a feature, before it is called done, so no separate performance pass is needed
later.** It applies to every new screen, popup, button, effect and animation. Write the result in the feature's
`HANDOVER.md` note ("Performance: checked", with anything left open).

1. **At rest = no work.** A screen nobody touches does not redraw or run timers. Best example: the Sewing Room
   (0 style updates, 0 animations at rest). A board animation is added to `boardAnimating()` and must end.
2. **Loops move only `transform` and `opacity`.** Never loop `box-shadow`, `filter`, `left/top`, `width`,
   `background-position` or `stroke-dashoffset`. For a glow, fade a second element that already has the shadow.
3. **No `filter` (drop-shadow, blur) on something that moves.** The wrapper moves, the inner element keeps the shadow.
4. **Endless animations need a reason, and stop when hidden.** Tie them to the class that shows the element
   (`.show`, `.open`). `opacity: 0` / `visibility: hidden` does NOT stop them.
5. **No new full-screen canvas or layer.** Draw in an existing one, or use still SVG that is removed on leaving.
6. **Frame loops:** 60 fps cap, pixel density cap, stopped when off-screen. No `getBoundingClientRect()` and no new
   gradients / arrays per frame; draw fixed art once and reuse it.
7. **Timers write only on a change** (`if (el.textContent !== t)`), and are cleared when the screen closes.
8. **Heavy extras check `Quality.low`** / `body.q-low`. Poki, Playgama and CrazyGames keep full quality (owner rule).
9. **Lists and maps:** pause or skip what is off-screen; no rebuild of the whole list for one changed card.
10. **Measure it.** Run alone, one at a time: `node tools/perfWin.mjs` (win screen), `node tools/perfRoom.mjs` (room);
    copy `perfRoom.mjs` for a new screen. Compare with the older code on the same PC on the same day: the numbers
    change from day to day. Big visual features also need a look on a real phone.

## The owner's research, mapped to this game

That chat assumed a Phaser game; this game has no engine, so each point is translated:

| Advice from the chat | In Tug & Spool |
|---|---|
| Optimize first, don't port; 2D in Capacitor can run smoothly | Agreed: same conclusion as our measurements. |
| **Cap FPS at 60** (120 Hz screen) | Board loop and sky: already 60 on phones. **Home glints layer has no cap** (up to 120 fps): Step 2.1. |
| **Don't render at full native resolution** (pixel ratio ~3) | Every canvas already caps pixel density at 2 (not 3). Decorative full-screen layers (home glints / spools) can go lower: Step 2.2. A fixed game size + scale-to-fit does not suit this layout (portrait + landscape, safe areas, HTML UI). |
| WebGL instead of Canvas; texture atlases; BitmapText | Phaser-specific. The board is procedural 2D canvas drawing; HUD text is HTML. See Step 4 (engine). |
| **Don't redraw Graphics every frame: draw once, keep as a texture** | Done for idle frames (version code 2); Step 3 caches the board's fixed parts as an image. |
| **Pool objects, no allocation in update()** (garbage collection stutter) | Particles are pooled. The renderer creates gradients and small arrays each frame: check in a trace (Step 1), fix the hot ones in Step 3. |
| Pause when the app goes to the background | Done: the game pauses + mutes on `visibilitychange`; rAF loops stop in the background. |
| Minified production bundle, release build | The AAB is a release build. JS is not minified: that only affects download/parse time, not frame rate. Optional later. |
| **Profile on the phone with `chrome://inspect`** | Needs a **debug APK** (Capacitor turns WebView debugging off in release builds): Step 1. |
| Port to Unity only for 3D / heavy physics / native ad mediation | Not needed for this game. |

## What the game is today

Plain JavaScript, no engine: the board, ropes, holders and effects are drawn with the 2D canvas
(`arrowRenderer.js`, `fxParticles.js`, `uiFx.js`); the sky is one small WebGL shader (`homeScene.js`);
menus are HTML/CSS. It runs inside Android's WebView (Capacitor). three.js is only in the unused
`assets/KPF` kit.

## Measured (headless Edge, phone-sized screen; draws per second)

| Screen | Before 2026-12-05 | Now (version code 2) |
|---|---|---|
| Game, player thinking | board ~60 + sky 30 | **board 2** + sky ~24-30 |
| Game, ropes moving | board 60 + sky 30 | board 60 + sky 30 (smooth, as wanted) |
| Home | glints ~70 (uncapped: **up to 120 on a 120 Hz phone**) + spools 60 + sky 60, three full-screen layers | unchanged |
| Map | sky 60 + CSS animations | unchanged |

One board frame costs only about 4 ms of script on a PC. The cost on a phone is the GPU repainting
full-screen layers (the board canvas is about 824×1376 px) every frame, which is what heats the phone and
makes it slow down (thermal throttling), and a busy, hot phone then glitches audio.

## Already done (version code 2, not tested on a phone yet)

1. **Board idle frames** (`arrowGame.js` `boardNeedsDraw`): the board is only redrawn when something on it
   moves or changes, plus a safety redraw twice a second.
2. **Audio buffer** (`audioEngine.js`): phones create the AudioContext with `latencyHint: 'balanced'`
   instead of `'interactive'` (smallest buffer = crackles when the phone is busy).

## Plan

### Step 1: measure on the phone (before changing more)
- Install version code 2 from internal testing, play 5 minutes: warm or not, sound clean or not.
- Add a **DBG "Perf" readout**: real frames per second, draws per second per layer, and the audio
  context's `baseLatency` / `outputLatency` (and `playbackStats` underruns where Chrome has it). This
  tells us whether audio glitches are underruns (buffer too small) or something else.
- **Performance trace on the phone** (from the owner's research): build a debug APK
  (`HSCore\tools\android.cmd assembleDebug`; uninstall the Play version first, the signing key differs),
  connect the phone by USB, open `chrome://inspect` in Chrome on the PC, record a Performance trace while
  playing. It shows whether time goes to scripts, garbage collection or the GPU.
- Optional: `adb shell dumpsys gfxinfo com.hitsquare.tugspool` for GPU frame times.

### Step 2: quick wins (small, low risk). **Done 2026-12-05, touch screens only (desktop unchanged)**
Done: home glints (`uiFx.js` ambient) and home spools (`homeScene.js` HomeProps) at 30 fps and
pixel density 1.5; gameplay sky at 15 fps; ribbon shine moves with `transform`; sky + home layers + board
pause while an ad covers the game (`setBackdropsRunning`). **Owner decision: the map's moving stitches
stay exactly as they are** (item 5 below is not done for the map). Measured with phone emulation: home
layers ~25/s each (was ~70 + 41), gameplay sky ~13/s (was ~24-30), nothing draws during an ad.

1. **Home glints layer**: cap it at 30 fps on phones (it has no cap now; 120 fps on a 120 Hz phone).
2. **Home spools layer**: 30 fps on phones; the drift is slow, 30 fps looks the same. Both home layers
   are soft decoration: draw them at pixel density 1.5 instead of 2 on phones (about 44% fewer pixels).
3. **Sky shader**: during gameplay draw at ~15 fps (it is "calm" there and barely moves), or stop it
   and keep the last frame; on home / map 30 fps on phones.
4. **Pause everything when not visible**: home/map loops already stop by screen; check every loop also
   stops while an ad plays or the app is in the background (`visibilitychange`).
5. **CSS animations that repaint**: `.ribbon-sheen` animates `left` and the map path's `stitchRun`
   animates `stroke-dashoffset`; both repaint every frame. Switch the sheen to `transform`, run the map
   stitch only for the current path segment, or slower.
6. **Audio**: if Step 1 shows underruns, try `latencyHint: 'playback'` or a number such as `0.06`
   (Chrome treats the hint as a request; `baseLatency` shows what it really used).

**Win screen jitter (2026-12-05, touch screens only):** the confetti layer (`fxBack`) and fireworks /
star layer (`fxTop`) had no frame cap (up to 120 fps each on a 120 Hz phone, full screen, additive
blending). Now at most 60 fps and pixel density 1.5. The board behind the win popup stops redrawing
once the picture reveal is done (~2.5 s). Particle counts and the look are unchanged.

**GPU compositing (2026-12-05):** every full-screen canvas is blended on each screen update even when
empty, and endless CSS animations force updates at the display rate (120 Hz phones). Measured with the
layer inspector: home 8.6x screen area of layers -> 5.6x, game 6.8x -> 4.9x, map 76 endless animations -> 9.
Changes: sleeping effect layers (`fxTop`, `fxBack`) are `visibility: hidden` (uiFx `Layer`); the home glints
are drawn inside the home props canvas (`UiFx.ambientInto`, no own canvas); map props / clouds animate only
near the view (`LevelMap.pauseOffscreenDecor`, IntersectionObserver). The map stitches still animate.
Still open: home keeps 11 small CSS animations (logo, spools, Play pulse, dots) at the display rate.

## Final fix plan (2026-12-06), after the owner's on-phone recording + research

**What the phone showed** (S25 Ultra, Samsung FPS / CPU / GPU overlay, `Bug Refference/APK/Performance issue
(botleneck)`): game while thinking 12-17 fps / GPU 6-22%; ropes flying 55-119 fps / GPU 30-70%; win screen
~59 / ~67%; map 99-120 / 45-86%; **home 114-120 fps / GPU 72-100%** = the bottleneck.

**Why (measured in headless Chrome traces):** on home, pausing the CSS animations cut GPU-thread work by
~80%; the bobbing spools and the floating logo had a CSS `drop-shadow` filter on the moving element, so they
were repainted and re-blurred every frame (16-24 ms/s of paint each). Every looping CSS animation also makes
the browser composite the whole layer stack at the display rate (120 Hz).

**How engines do it, and the JS equivalent:** engines batch sprites into few draw calls (texture atlases;
Unity / Godot / Cocos / PixiJS) and cache groups that do not change as one texture (PixiJS v8
`cacheAsTexture`). Draw calls are not this game's problem (the board is one canvas = one batch); the cost
is (1) how many separate layers the browser blends, (2) blending them 120x a second, (3) redrawing static
board art every frame. A WebGL engine (PixiJS / Phaser) would not fix (1) or (2) while the menus stay HTML.
JS equivalents used here: fewer layers, pre-render static art to an offscreen canvas (MDN / web.dev
"pre-render"), and one steady frame rate (Android's own default for games since Android 15).

**Done in this pass:**
1. Spools / logo: the wrapper moves, the inner svg keeps the shadow (repaint 16-24 -> ~0-1.6 ms/s each);
   red dots / gift icon `will-change: transform`.
2. Board's fixed art (shadow, wood, linen, silhouette, outline, pin holes) cached in an offscreen canvas
   and copied at exact device pixels (`ArrowRenderer.drawBoardCached`); identical pixels (0 differences).
3. Android: `android:appCategory="game"` (manifest) + `MainActivity.preferSixtyHz()` (display's own 60 Hz
   mode, re-applied on resume; 60 Hz phones unchanged). Halves home / map frames; no visible change.
4. Earlier: sleeping effect layers hidden, glints merged into the home props canvas, off-screen map decor
   paused, board drawn only when it changes, effect layers capped.

5. **Scene wipe redrawn in one canvas** (version code 10): the owner's recording showed wipes at 23-36
   distinct frames/s with 100-424 ms gaps and a screenshot with a rectangle of the old screen showing
   through the cover. Cause: the CSS wipe inverse-scaled a full-screen layer inside a scaled round window, so
   at small radii it was rastered at hundreds of times its size and phones dropped tiles. Now the cover is
   pre-rendered once and drawn clipped to a circle each frame (`transition` / `wipeCover`); the wipe and
   loader spools no longer repaint their shadow every frame; the rays no longer rotate. Owner confirmed on
   the phone: all good.

**Not chosen:** capping CSS animations with `steps()` (on a 120 Hz screen the animations land on different
refreshes, so frames would stay near 120); moving to PixiJS / Phaser (large rewrite, does not address the
measured costs).

**Sources:** Unity sprite atlas https://docs.unity3d.com/Manual/sprite-atlas.html ; Godot batching
https://docs.godotengine.org/en/3.5/tutorials/performance/batching.html ; PixiJS cacheAsTexture
https://pixijs.com/8.x/guides/components/scene-objects/container/cache-as-texture and render groups
https://pixijs.com/8.x/guides/advanced/render-groups ; web.dev compositor-only properties + layer count
https://web.dev/articles/stick-to-compositor-only-properties-and-manage-layer-count ; Chromium GPU compositing
https://www.chromium.org/developers/design-documents/gpu-accelerated-compositing-in-chrome/ ; MDN Optimizing
canvas https://developer.mozilla.org/en-US/docs/Web/API/Canvas_API/Tutorial/Optimizing_canvas ; web.dev canvas
performance https://web.dev/articles/canvas-performance ; Android refresh rates for games (Android 15 60 Hz
default) https://developer.android.com/games/optimize/display-refresh-rate-change ; Android Game Mode /
appCategory https://developer.android.com/games/optimize/adpf/gamemode/gamemode-api

### Step 3: board drawing (medium)
- Draw the **static part of the board once** (wood frame, linen, silhouette, pin holes, outline) into
  an offscreen canvas per level and copy it each frame; only ropes, holders and dock are drawn live.
  Cuts the cost of every moving frame (taps, flying ropes).
- Draw idle ropes to a cached layer too, and only redraw ropes that move (bonk, flying, hint).
- Lower the board canvas resolution while ropes fly (dpr 2 → 1.5) if Step 1 shows the GPU is still busy.

### Step 4: only if Steps 1-3 are not enough
- **Adaptive quality**: watch the real frame time; if the phone struggles for a few seconds, drop to
  30 fps / lower dpr / static sky automatically.
- **Engine (PixiJS / Phaser)**: a WebGL renderer batches many sprites into few draw calls and wins with
  thousands of sprites. This game draws a few dozen procedural rope paths, which PixiJS would have to
  turn into triangles again whenever they change, so it would be a large rewrite (renderer, effects,
  map, skins) with uncertain gain. Not recommended unless measurements after Step 3 still show the
  canvas itself is the bottleneck.

## Sources
- Capacitor game guide: https://www.capacitorjs.com/docs/guides/games
- Capacitor animation performance (continuous animations drain battery; WebView varies by device):
  https://capgo.app/blog/ultimate-guide-to-animation-performance-in-capacitor-apps/
- Android power / thermal (hot device lowers CPU/GPU clocks): https://developer.android.com/games/optimize/power?hl=en
- Canvas 2D vs WebGL survey (canvas 2D cost grows with drawing complexity):
  https://courses.isds.tugraz.at/iaweb/surveys/ws2025/iaweb-ws2025-g4-survey-fast-web-graphics.pdf
- PixiJS performance tips: https://pixijs.com/8.x/guides/concepts/performance-tips
- Chrome Web Audio latency and `playbackStats` (underrun counts):
  https://groups.google.com/a/chromium.org/g/blink-dev/c/p-IHBp8Nw2Q ,
  https://www.construct.net/en/forum/construct-3/general-discussion-7/big-sound-lag-android-148079/page-4

## Win screen + low-end tier (2026-12-08)

Owner report: the level-complete screen sometimes lags on the S25 Ultra, and performance is still weak on
low-end phones. Owner asked about PixiJS first; not chosen: the menus and popups are HTML, and the win-screen
cost was in the page (layout, style, large blended layers), which a WebGL board renderer would not touch.
Owner rule for this work: **no lower quality on the Poki, Playgama and CrazyGames builds.**

**Measured** with `tools/perfWin.mjs` (headless Chrome, 390x844 at pixel ratio 3, touch, CPU slowed 4x, the
first 6 s of the win screen; headless frame pacing is noisy, so per-frame numbers over 3 runs):
| | layouts / frame | main-thread ms / frame |
|---|---|---|
| before | 0.51 - 0.71 | 8.5 - 10.9 |
| after, portal / dev (looks identical) | 0.17 - 0.22 | 6.2 - 8.2 |
| after, store app low tier | ~0.15 | ~6.0 |
Pausing every CSS animation on the win screen roughly halved style time, which is why the low tier stops the
sunburst spin, glow breathe and shine sweeps. The GPU side (the real phone bottleneck) can't be measured
headless: check with the Samsung FPS / GPU overlay on the phone.

**Done:**
1. All builds, same pixels: the ×2/×3/×5 needle moved with `style.left` on every frame for as long as the
   win popup was open (layout + repaint of the card each frame). Now a Web Animation of `transform`; the
   multiplier is read from the animation's time, so the claim always matches the needle (checked: needle
   covers 0..1 of the bar, 0/70 samples off).
2. Store app, every tier: the sky shader stops 0.7 s after the win popup opens (it barely shows through
   the dark backdrop) and starts again when the popup closes, a new level starts or the screen changes.
3. Store app, low tier (`assets/js/quality.js`, see HANDOVER §6): fewer confetti / firework / star-burst
   particles, effect layers and home props at pixel density 1, board at 1.5, sky at lower resolution and
   30 fps on home/map, popup sunburst / glow / shine sweeps still. Auto-detected (low memory / few cores /
   slow frames while ropes fly, two slow sessions to keep it).

**Next if still slow on a weak phone:** record the Samsung FPS overlay on that phone (home, gameplay with
ropes flying, win screen) and a `chrome://inspect` trace from a debug APK. If the board itself is the
bottleneck there, a PixiJS / WebGL board (ropes as `MeshRope`) becomes worth it; the HTML UI stays.

## Audit of the features added since 2026-12-09 (2026-12-21)

Read the code, counted endless animations on each screen, ran both probes. **All fixed the same day, see below the table.** PC numbers
only (headless Chrome); the new features were not measured on a phone.

| Feature | Result |
|---|---|
| Sewing Room | **OK.** All 6 probe checks pass on high and low quality; at rest 0 style updates, 0 animations |
| Win screen (reminder chip, "NEW!" popup) | **OK.** 10.2-10.9 ms / frame; the 2026-12-08 code gives 9.9-10.3 on the same PC, same day (the 6.2-8.2 above is from another day) |
| Hint highlight | **OK (code read).** Paths are cached, drawn only while a hint is lit; the board then runs at 60 fps until the tap |
| Exit popup, booster packs, start boost | **OK (code read).** Nothing runs while closed |
| **Coach tips** | **Breaks rules 2, 3, 4.** `coachGlow` loops `box-shadow`, and keeps running after the tip is hidden: 60 style updates / s in an idle level, 0 without it. The hand has a `drop-shadow` while it moves |
| **Coin Shop** | **Breaks rule 3.** Three bobbing coins with `drop-shadow` on the moving image |
| **Starter Pack timer** | **Breaks rule 7.** `iapStore.tickTimer` writes the label every second, also when the text is the same ("47h 59m") |
| **Home** | **Breaks rule 4 (partly).** 16 endless animations with every button open (the plan had 11), and they keep running behind popups |
| Home guide | Minor: checks every 0.4 s for as long as home is open when there is nothing to point at |

Older, found on the way: map current level (`nodePulse` loops `box-shadow`), map marker and 5 props (`drop-shadow` /
`saturate` while moving), heart popup and last-heart beat (`drop-shadow` while moving). The map stitch line stays
(owner's choice).

**Fixed 2026-12-21:** coach glow is a second layer that fades and stops with the tip; shadows sit on the inner element
(coach hand, Coin Shop coins, hearts, map marker, map props); the map ring is its own element (`.ln-halo`), scaled and
faded; the Starter Pack label is written only when it changes; the home guide checks every 3 s after 10 s without
anything to show. **Store app only:** the home screen's loops pause while a popup is open (`body.home-covered`,
`arrowGame.js` `watchPopups`); portals keep them. **A new endless animation on home must be added to that CSS rule.**
Checked on a PC, not on a phone yet.
