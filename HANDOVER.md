# Tug & Spool — Handover

Context for anyone (human or AI model) picking up this project. Read this first, then `README.txt` for the
player-facing rules. Last updated: 2026-12-23 (old ad-network and build history removed; it is in git before this date).

| Need | File |
|---|---|
| Rule for every new feature (performance) | `PERFORMANCE_PLAN.md`, RULE at the top |
| Planned UI work | `UI_PLAN.md` |
| Release build + Play Console | `store/play/PLAY_CONSOLE_SETUP.md` (§8 = every release) |
| Store texts, names, keywords | `ASO_RESEARCH.md` §14-16; Spanish / Portuguese drafts `store/play/listings/` |
| Marketing, ad copy, captions | `MARKETING_PLAN.md`, `GOOGLE_ADS_COPY.md`, `SOCIAL_CAPTIONS.md`, videos `promo/README.md` |
| Firebase Analytics console setup | `FIREBASE_ANALYTICS_SETUP.md` |
| In-app purchases | `IAP_PLAN.md` |
| Ads, privacy, billing, Meta, Remote Config code | `HSCore/docs/*.md` |

**Name:** the game is **Tug & Spool** (studio: Hit Square), store title "Tug & Spool: Rope Arrow Puzzle", app id
`com.hitsquare.tugspool` (final). It was called "Arrow Box Puzzle" before 2026-12-04; code names (`ArrowBoxGame`, `arrow*.js`,
save key `arrow_box_puzzle_save_v1`) keep the old name on purpose: renaming the save key would wipe players' progress.

---

## 0. Current status (2026-12-25) — read this first

**Release:** the game is public on Google Play. Newest build: **1.0.5, version code 21** (signed AAB + APK + debug symbols zip,
built 2026-12-25, e2e passes, **not tested on a phone, not uploaded yet**; content: "Contact us" and "Early drop-off" below; code 20 was the same without Contact us, use 21). 1.0.4 (code 19) is live. Plan: internal test on the phone, then production at
100% (too few players for a staged rollout to show anything). Code 18 (1.0.3, 2026-12-21) had the new holders / pins, guided
first tap and tick removal; code 17 the home guide, booster packs, Sewing Room and text size lock.

**When the owner asks for a version bump / release build, always make three files: AAB, APK and the native debug symbols zip**
(owner, 2026-12-23; steps in `store/play/PLAY_CONSOLE_SETUP.md` §8). A release build deletes the old zip.

**Signing:** upload key `S:\Play Store Realease\Tug & Spool Rope Arrow Puzzle\KeyStore\tugspool-upload.jks`, alias `upload`;
passwords only in the git-ignored `android/keystore.properties`. Firebase project `tug-and-spool---arrow`.

**Git:** `main`, remote `origin`. HSCore submodule is on its `develop` branch at `87db7b4`; move to `release` 1.1.0 once HSCore tags it.

### Open items, in order
1. **With the 1.0.5 release:** register `screen`, `status`, `popup`, `ad` as event dimensions in Firebase before it, and set `guide.spinLevel` 7 in
   Remote Config when it is live. Still to check from 1.0.4: set `unlocks.hearts` 8, `boosters.cut.unlock` 6 and `boosters.spool.unlock` 4 in the Firebase
   Remote Config parameter `hscore` if one is published (a console value wins over the app's defaults; JSON in `store/firebase/`).
   In the English Play text change "from level 3 a wrong tap costs a heart" to level 8. Release note: `store/play/RELEASE_NOTES.md`.
   **For Contact us:** Play Data safety gets **User IDs** (and Email address if support emails are kept); the privacy policy must say that
   writing to support shares the install ID and that it links to statistics and crash reports.
2. **After it: measure before buying ads** (1.0.4: 26% on 24-25 Dec; next measure 1.0.5). Share of players who finish level 1 and also finish level 5: 21% for Google Ads
   players on 1.0.1-1.0.3, goal 50%. Watch **level 8**, the new first level with hearts (see "Early levels" below).
3. Ask the owner if these are done: Play **Data safety** (AdMob, Firebase Analytics + Crashlytics, Meta, purchase history) and the
   Advertising ID declaration, Meta named in the privacy policy, the GDPR message published in AdMob > Privacy & messaging with Meta
   as partner, the 7 billing products active in Play Console, one test purchase counted once in Meta Events Manager (twice =
   set `meta.purchases: false`). The AdMob line in https://hitsquare.studio/app-ads.txt is live.
4. **Localization** (agreed order, not started in the game): Play listing in es-419 + pt-BR (drafts written, owner is not publishing them
   for now), ads, then the game. All game text is hard-coded English in `index.html` and about a dozen JS files; HSCore has an i18n
   module (`HSCore/js/i18n.js`) the game does not load yet. Fredoka covers Spanish / Portuguese, not Hindi, Arabic or Cyrillic.
5. `UI_PLAN.md` steps 2 to 5. Nice to have: rating prompt (in-app review), cloud save, favicon, tablet screenshots, USPTO name check,
   `PERFORMANCE_PLAN.md` Step 4, new skins to buy; cap `levelReward` after level 100 once there is more to buy.

### Paid ads (state 2026-12-23)
- **Google Ads** (prepaid): one App campaign, installs only, whole world minus 6 countries. 619 installs at ₹2.78, half India, almost
  none in richer countries, 91% Display; 58% of these players uninstalled. No in-app action was set as goal. It stopped because the balance ran
  out. **2026-12-24: campaign paused**, locations now India + Philippines only, "Play offline anytime" description replaced. `level_5_completed` is
  a GA4 key event and a **Secondary** conversion in Google Ads (one per install; read it in the "All conv." column). The ₹1,000 test ran 24-25 Dec (result: "Early
  drop-off" below); balance is 0 and the campaign is still ON, so pause it before adding funds. Later: make `level_5_completed` Primary and the goal later.
- **Meta:** an unpublished draft in the Hit Square ad account (Android installs, Mexico + Brazil, ₹300 a day, 7 days, 4 videos from
  `promo/out/`, end date must be moved when publishing; account had no payment method). A ₹100 one-day India test runs 2026-12-24 in the
  owner's personal ad account.
- **Decision: no more ad money until open item 2 looks good.** Meta sees purchases but not ad revenue; Google can use both.
- The promo videos show the old holders and end on a drawn PLAY FREE button (a possible ad review problem).

### Recent features (newest first)

**Contact us + install ID, for 1.0.5 (2026-12-25, code 21, not tested on a phone).** HSCore develop `87db7b4` (`HSCore/js/support.js`, guide
`HSCore/docs/support.md`), config `support.email` = support@hitsquare.studio. Row "Contact us" in home Settings (app and dev builds, not in the
pause menu, not on portals) opens the mail app with address, subject, install ID, Firebase ID and game version; only when no mail app opens a card
shows them with Copy. The install ID is also the user id in Firebase Analytics + Crashlytics (not without analytics consent). So the statistics
question no longer says "anonymous" (`HS_TEXT` in `platform.js`, through `HSCore.t`). "Delete my data" removes the ID. Event `contact_support`
{install_id}. Performance: checked, no loop, timer or layer at rest. e2e section 6 covers it. `tools/e2e.mjs` can run as two halves at the same
time (`--part=levels`, `--part=rest`, about 1 minute); its server now sends `.css` with the right type (before, HSCore's popups had no style in the test).
It hung once at "home guide + coin offers" (cause not found, the next run passed): start it with a time limit (`timeout 150 node ...`).

**New app icon: later (owner, 2026-12-25).** Drafts only, the app is unchanged: `store/icon/icon.html?v=l|m|n|o`, sheets
`store/icon/concepts-2026-12.png` and `concepts-2026-12-ideas.png`. Change it only after the 1.0.5 ad test, so the two are not mixed up.

**Early drop-off, for 1.0.5 (2026-12-25, code 20, built, not released, not tested on a phone).** Google Ads test 24-25 Dec: 310
installs, Rs 893 + GST, Rs 2.88 each, 95% Display. Of 161 players who finished level 1, 42 finished level 5 (26%, was 21%); only 2-3 failed levels 3 / 4,
so they leave without failing, most likely between levels (184 players, about 73 level starts never finished). Changes:
- **Tracking:** `app_background` is a reserved Firebase name and was always dropped. Now **`app_leave`** {screen, level, status, seconds, popup, ad};
  ad `yes` = a video ad covers the game. `Platform.track` prefixes any reserved name (`RESERVED_EVENTS`). `level` is sent as text and is also on
  `level_start` / `level_end`: as a number the Level dimension showed "(not set)" (cause not proven; check it in Firebase after the release).
- **Win screen:** up to level `game.win.fastUntil` (10) NEXT LEVEL is there about 1.5 s after the last rope (was 5 s); the picture plays 1.5x.
  On every level a tap skips ahead (`skipWin`: board picture -> popup -> buttons).
- **Coin multiplier** (CLAIM x2 / x3 / x5) from level `game.ads.multiplierMinLevel` (5), was level 1.
- **Popups:** Lucky Spin intro at `guide.spinLevel` **7** (was 4). A home guide popup waits when the next level opens with its own popup
  (`levelHasIntro`), so never two in a row: Daily Gift now comes after level 7, the Album after level 13. +1 Pin has no popup: the 2 free charges are
  there from level 4 and a hand explains the button the first time only 1-2 pins are free (`coachLowPins`, `save.seen.spool_tip`).
- **Levels 2-4 are new boards** (same pictures): 9 / 12 / 15 ropes (were 12 / 15 / 18). `--check` prints `careless=`, the losses of a player who taps any
  free rope: levels 2-6 are 0 / 17 / 20 / 32 / 44% (were 0 / 3 / 38 / 29 / 45). `PLAN` options `careless`, `parks`, `ropes`. Level 4 has 6 pins (was 7).
- **A published Remote Config value wins:** set `guide.spinLevel` 7 there too (JSON in `store/firebase/`).

Performance: checked. No new loop, layer or canvas; shorter timers only. `perfWin.mjs`, two runs each, same PC: main thread 3.1-3.3 s (was 3.4-3.7), layouts 53 (was 74), worst frame 200-217 ms (was 333-350).
  e2e passes (new checks for all of this).

**CrazyGames desktop version (2026-12-24, web only, not submitted yet).** CrazyGames did not accept the 2026-12-12 build ("overall
quality ... does not yet meet the expectations of our platform", no details). Found in our own test at their frame sizes and fixed:
- **`body.desk`** (`viewport.js`) = landscape + mouse (`hover: hover` and `pointer: fine`) + not the app. **Everything below hangs on it, so
  phones, tablets (any direction) and the store app never change.** Keep it that way: no desktop rule without `body.desk`.
- Booster column ran off the bottom and covered the coin counter: smaller rings, fits from 800x450 up; small text at least 11 px.
- Win popup was cut off (title and buttons outside): now wide, picture left, stars / reward / buttons right. Shop list and room fit too.
- `--ui` up to 1.9 (was 1.4), board cells up to 84k (was 58k), holders up to 132k: the board fills a 1920x1080 screen. Coach hand + bubble scale.
- `deskBackdrop.js`: a still sewing room (one SVG) behind the home and play screens; the animated sky is stopped meanwhile (`syncDeskBackdrop`).
- **Home on desktop:** big logo over three big spools standing on the table (no floating there), the next picture as a large framed picture over
  PLAY. `sharpPicture` gives the home and win pictures more pixels on desktop only.
- **No ads in CrazyGames Basic Launch:** `crazygames.ads: false` in `hscore.config.js` hides every video offer and asks for no ads (only that
  build). **Set it to `true` for the Full Launch.**
- New covers: the game's own objects in 3D (`store/crazygames/cover-3d.html`, one WebGL shader, `tools/crazyCovers.mjs`). Preview videos
  (`crazyPreview` in `promo/videos.js`) start with ropes already flying and show a finished picture within a few seconds. Listing text:
  `store/crazygames/CRAZYGAMES_LISTING.md`.
- Sideways phones in a web browser still have the old column problem (left alone on purpose): choose portrait-only for mobile when submitting.

Performance: checked. Nothing new moves; no new canvas; the SVG exists only on desktop and shows on home + play only; the sky loop stops behind it,
so play costs less than before. Tests: layout of phones / tablets compared element by element with the version before (8 sizes in play,
13 screens and popups on 3 phone sizes): no change; e2e passes.

**Early levels eased + hands-on hearts lesson (2026-12-23, code 19).** Firebase, 17-22 Dec: of 70
fails on level 3, 68 were lost hearts; of 144 on level 4, 87 were full pins and 48 hearts; 21% of the Google Ads players who
finished level 1 finished level 5. Changes: **hearts from level 8** (was 3); level 4 has **7 pins**, level 5 has **6** (`dock` in `PLAN`, same boards);
**+1 Pin unlocks at level 4** (was 7), **Scissors at 6** (was 4). The hearts popup is gone. Instead, on the first level with hearts
(`arrowGame.js` `startHeartLesson`, coach tips, `s.tut` = `heart-try` / `heart-show` / `heart-free`): hand on a blocked thread -> it bumps
and a heart really breaks, explained at the hearts -> the heart comes back -> hand on a free thread. Costs nothing, repeats until
finished (`save.seen.heart_try`); players who only saw the old popup get it too. Event `heart_lesson` {step start | done | skipped}.
`arrowLevelGen.js --check` now also prints `beginner=` (a player who taps a blocked rope 16% of the time, `ArrowSolver.beginnerOutcome`;
keep its `HEARTS_FROM` equal to `unlocks.hearts`) and warns when levels 1-10 are under 30%: **levels 8-10 are (about 23%)**, so watch level 8
in Analytics. Performance: checked, only the existing coach
elements and short timers, no new loop or layer. e2e passes (new hearts lesson checks).

**New holders and pins (2026-12-21, owner's choice "A").** Holder = wooden sewing box, felt inside and a sewn
cloth front in its color; natural wood spools, the missing thread shown as a pale outline; a full holder closes (cloth up, lid
down, bow) instead of a tick; pins stand in a red pin cushion, their head takes the thread's color. Layout, slots and timing are
unchanged. The 5 shop looks change the frame (`FRAMES`) and cloth (`paintCloth`); the shop preview uses the same code. NEXT strip and
"NEW!" popups use `drawMiniHolder`. **Fixed art goes through `ArrowRenderer.sprite()`** (painted once, then copied): paint new
holder / pin art there. Performance: checked, a game frame takes about half the drawing time of before (same page, same PC).

**Level 1 first tap is guided (2026-12-21):** until the first rope is sent, only the thread with the hand reacts; another tap says
"Tap this one first" (`tutorialAllows`, real taps only). After that every thread is open.

**No more ticks + performance fixes (2026-12-21).** Every tick mark is now
game art: Daily Gift days = open box + "CLAIMED" felt label, room cards = the item's three colors as small buttons, room
colors = sewn button (yours) / coin (to buy), finished album page = gold sewn frame + "PAGE COMPLETE", Video Chest = open
chest + hours to the next one. Performance: checked (coach glow, shadows on moving parts, timers, home loops behind
popups; details in `PERFORMANCE_PLAN.md`, audit). e2e passes. Next UI steps: `UI_PLAN.md`.

**Home guide, earlier unlocks, coin sinks (2026-12-19).** Players missed the home features and had
little to buy. Defaults now: **Daily Gift 6** (was 31), **Shop 16** (was 51), **holder skins 25** (was 61); Album stays 11.
`assets/js/homeGuide.js` (`game.guide`): (1) after a win, NEXT LEVEL first opens a "NEW!" popup for a feature that just opened
(Lucky Spin from level 4, since 1.0.5 level 7, then the above; once each; SHOW ME = home, Later = next level); (2) on home a hand points at the
button until it is tapped (max 3 visits; other automatic home popups wait); (3) the first Shop visit gives **Silk Satin** for
free; (4) a "daily gift / free spin is ready" chip on the win screen, once a session. Features a player had under the old levels
count as known. Open home buttons show their name (Album / Gift / Shop). **Coin sinks:** Shop (was "Skin Shop") has BOOSTER
PACKS, 3 of one booster for 20% less; the hard-level start popup also sells +1 Pin (50) or +1 Pin & Hint (70), and shows without
a video too. Remote Config: `game.guide.*`, `economy.startPinPrice / startKitPrice / packSize / packOff`. **A published console
value wins over these defaults: update `game.unlocks` there too** (`store/firebase/remote-config-*.json`). Events: `home_guide`
{feature, step popup | show | later | hand | tap}, `win_reminder`, `skin_gift`, `booster_pack_bought`. Next ideas: board / pin /
background skins; cap `levelReward` after level 100 once there is more to buy.

**Sewing Room (2026-12-19).** The long-term coin sink: ROOM button on home (right of PLAY) from level
**9**. Three rooms (Sewing Nook 1,180, Yarn Studio 3,300, Button Boutique 7,720 coins; 12,200 in all), 8 items each in 3
colors. First item free; another color of an owned item costs 25% of its price. A finished room gives boosters and opens the next.
`assets/js/sewingRoom.js` (`game.room`, screen `#screenRoom`), artwork + prices `assets/js/sewingRoomArt.js` (SVG strings, 360 x 440
scene; **new room = one more entry in `ROOMS`**, nothing else to change). `save.room = {own, use, done}`. Home guide has its intro,
the win chip says "Buy a new item for your room", Back returns home, no banner there. Remote Config: `unlocks.room`,
`features.room`, `economy.roomPriceMult`, `economy.roomColorPct`. Events: `room_opened`, `room_item_bought`, `room_completed`;
coins as `room_<item>`. **Performance:** still SVG, removed on leaving; in the room the sky is stopped and hidden
(`startSky`) and the game loop parks itself (`loopParked`), so at rest it does no work at all. Keep it that way: no endless
animations in a room. Probe: `node tools/perfRoom.mjs [--low] [--cpu 6]` (run it alone). Test tools now start the browser muted
and with Windows' hidden-window throttling off (it made layout checks fail at random).

**Text size locked (2026-12-19).** A Redmi with a large system font size showed
NO ADS / timer text outside their buttons, booster names overlapping and album tiles off the card: Android's WebView
multiplies all CSS font sizes by the phone's Font size setting (x1.4 there). `MainActivity.lockTextSize()` sets the
WebView text zoom to 100; phones on the default font size already use 100, so they do not change.

**Meta App Events for Meta install ads (2026-12-19).** HSCore develop `a13d11a`
(`HSCore/js/meta.js` + plugin `@hscore/meta`, guide `HSCore/docs/meta.md`); config `hscore.config.js` `meta`, Meta app
"Tug & Spool: Rope Arrow Puzzle" `1492518182212035`. Sends installs / sessions, level achieved, tutorial done, coins
spent, purchases, and `level_5_completed` (`meta.events`), only after the privacy flow allows it. No ad revenue: AdMob
is not a source for `HSCore.Ads.onRevenue`. e2e passes.
To do: open item 3.

**Hint highlight (2026-12-19).** `ArrowRenderer.drawHint`: the board dims, the hinted rope (and
its stitched partner) gets a solid yellow + white pulsing outline, chevrons run along its way out (also round pulleys);
the Hint booster also shows the coach hand on it (`hint-use`). Was a yellow blur nobody could see on the cream board.

**In-game coach / tutorial tips (2026-12-19).** `assets/js/coach.js` (`GameCoach`: pointing hand + linen bubble +
glowing frame, `pointer-events: none` so it never blocks play; CSS `.coach*` in `index.html`). Driven from the
"coach" section of `arrowGame.js`: (1) **level 1 walk-through** for new players (`save.seen.tut1`): hand on a free
thread ("Tap a thread", re-points with "That thread is blocked!" on a wrong tap) -> frame on the holders -> frame on
the pins; the Hint unlock popup is held back until it ends. (2) **First thread ever on a pin** (`save.seen.tut_pin`):
frame on the pins, why it waits there. (3) **After every booster unlock popup**: hand on the new button + one line on
how to use it (`BOOSTERS[key].tip`), hidden when tapped. (4) **"Stuck? Try a Hint!"** nudge: no rope sent for
`coach.idleSec` (20 s) or `coach.badTaps` (3) blocked taps in a row; max `coach.maxNudges` (2) a level, from
`coach.minLevel` (2; 0 = off). Remote Config `game.coach.*`; event `hint_nudge` {level, reason idle | taps}.

**Analytics additions (2026-12-17).** `level_<n>_completed` / `level_<n>_failed` (levels 1-150 only, Firebase allows
500 event names; `platform.js` LEVEL_EVENTS_MAX) next to `level_end`. Level events carry `attempt` (+ `first_try` on
wins; `save.tries[level]`, every start / restart / retry counts). New events: `fail_choice` {choice coins | video |
paid_pack | retry}, `insufficient_coins` {item, price, coins}, `app_leave` (was `app_background`, dropped by Firebase) {screen, level, status, seconds, popup, ad}.
User properties (`arrowGame.syncUserProps`, sent by `Platform.setUserProps` only after analytics consent, only
changes): `max_level` (1-10, 11-20 ... 200+), `is_payer`, `has_no_ads`, `video_watcher` (none / some / regular / heavy,
`save.stats.videos`), `coin_balance` (low <100 / mid <500 / high). Firebase console setup: register them as custom
definitions, retention, AdMob + Play links: `FIREBASE_ANALYTICS_SETUP.md`.

**Android back button + exit popup (2026-12-17).** `assets/js/exitPopup.js` on `HSCore.Native.onBack` (now loads
`HSCore/js/native.js`): Back closes the open popup (offer popups only once their close button has faded in), resumes from
pause, pauses a level, map -> home, and on home opens "LEAVING?" (Keep playing / Exit game -> `exitApp`). Ignored while
an ad plays or an HSCore card is open. Android app only; `ExitPopup.open()` to see it in a browser. Event `exit_prompt`
{choice shown | stay | exit}.

**Chameleon dead-end fix (2026-12-17).** A parked chameleon in disguise only flips when a holder clears; if no open
holder could be finished any more without it (e.g. the last holder needs exactly that rope), the level used to sit
stuck with free pins and no fail screen. Now it settles on its true color and joins its holder (toast "The Chameleon
settles on ..."): `ArrowBoxGame.settleStuckChameleon` (from `checkWinOrLose`) and the same rule in
`ArrowSolver.settleStuck`. Also fixed: the solver lost the flip count when a stitched pair cleared a holder.
All 14 chameleon levels (71-100) still solve.

**In-app purchases, IAP_PLAN.md phase 1 (2026-12-17).** Through HSCore's `HSCore.Billing`
(`HSCore/js/billing.js` + plugin `@hscore/billing`, guide `HSCore/docs/billing.md`); game side
`assets/js/iapStore.js` (`game.iap`). Products in `hscore.config.js` `billing.products` (create them in Play Console
with the same ids): `remove_ads` $2.99 and `remove_ads_bundle` $4.99 (non-consumable, removeAds: no interstitials /
banner, rewarded stays, +500 coins + exclusive **Golden** thread; the bundle also has the Starter Kit),
`starter_pack` $1.99 (non-consumable: 1,000 coins, Hint 5, Scissors 3, +1 Pin 3, exclusive **Pearl** thread; offered
once on home after level 8 or the first fail, real 48 h timer, never again once bought / expired / the player paid),
`coins_300/1000/1800/4000` (consumable, $0.99-$9.99). Where: coin pill "+" = COIN SHOP (free video + chest on top,
packs below), home NO ADS button (from level 6) + Starter badge with timer, fail screen "300 + CONTINUE" (only when
short of coins; `coins_300`), home Settings: Remove Ads + Restore Purchases, the No Ads popup opens by itself after
the first interstitial a player sees (then at most once every `game.iap.noAdsPopupEvery` sessions, 3; pauses a level
behind it), premium cards in the Spool Shop. Amounts: Remote Config `game.iap.*`;
kill switch `game.features.iap`. Console JSON with every value: `store/firebase/remote-config-{dev,prod}.json`. Items are given only in `onPurchase`; `save.iap` is copied back in `loadSave`.
Web portals: Billing unavailable, so nothing shows. Analytics: `iap_offer_shown`, `iap_offer_tapped`, `iap_purchase`.
Tested in the browser with the simulated store (every product, banner off after No Ads, continue pack).
**Screen stays on** while the app is in front (`MainActivity` FLAG_KEEP_SCREEN_ON).

**Ads and consent (AdMob since 2026-12-17).** `hscore.config.js` `ads.provider: "admob"`, app id `ca-app-pub-5105615199034003~8748050564` (also the
manifest `APPLICATION_ID`), real units, `testing: false`; the owner's phone is an AdMob test device. GDPR = Google's form:
`privacy.consentFlow: "hscore"` (Terms popup + Google's form + "Help us improve"). Test the form with `privacy.ump.debugGeography: "EEA"` in a
dev build, empty for release. Before AdMob the game used Yodo1 MAS and Unity LevelPlay (their config blocks are kept, unused): Yodo1 never
filled because app-ads.txt lines were missing, so **a new network always needs its app-ads.txt lines + Data safety**. HSCore keeps one network
plugin at a time. `adLog.js` (dev only) can log a network's calls on a phone: take it out of `build.dropScripts`, add it to `build.copy`,
undo both after; it knows the Yodo1 / AppLovin / LevelPlay plugins, not AdMob.
**Ad rules (owner, 2026-12-08):** no daily caps on rewarded videos; interstitials and the banner start once level 6 is finished; from then one
interstitial at every Next Level / Map-from-win / Retry. Once a day (game rewards, not caps): free Lucky Spin, daily gift, Video Chest.

**First launch, boot, haptics, portrait-only app, 60 Hz mode:** §6, §7, §10. **CrazyGames** (Poki declined early access): build zip `dist/tugspool-crazygames.zip`,
privacy flow off there (`privacy.enabled`), CrazyGames handles consent.

### Owner preferences and dev tips
**Owner preferences:** wants polished, non-flat art that matches the craft theme
(wood frames, stitched linen, twisted rope); the icon must say "arrow puzzle" at a glance AND show the
spool; keep UI uncluttered on mobile portrait; plain simple English, no em dashes in game text; don't
rebuild the APK until asked; the owner often plays in the preview pane, so back up and restore their
`localStorage` save around any test that changes it.

**Dev tips:** the preview server is `python tools/devServer.py 8080` (`.claude/launch.json`, since 2026-12-08):
it sends every file with `Cache-Control: no-store`, so a plain reload runs the files on disk (the stock
`python -m http.server` let the browser keep old JS: the Skin Shop scroll fix did not reach the page).
**Scrolling lists:** `viewport.js` blocks touch drags and the wheel everywhere (no page bounce / zoom) except
inside `.scroll-y` (Skin Shop grid): give any new scrolling list that class (visible wooden scrollbar, edge fades).
Portable Node: `S:\AndroidDev\node\node.exe`. Store art: `node tools/storeArt.mjs`; icons:
`python tools/makeIcons.py`.

---

## 1. What the game is

A casual mobile/web puzzle: **arrow-escape** puzzle + **screw/holder sort**, with a sewing/craft theme.

- The board is an **object silhouette** (Heart, Cat, Rocket…) completely filled with **rope arrows**.
- Tap a rope: if nothing blocks its line of fire it **snakes off the board** and flies to a **holder**
  (colored box with 3 wooden spools) of the same color and **winds onto a spool**.
- Only **2–3 holders are visible** at a time but the board has up to 6 colors; ropes with no
  matching holder go to the **dock** (pin cushion, 5 pins; 7 on L4, 6 on L5, 4 in most of World 9-10). Dock full + no rope fits a holder = **fail**.
- Filling all 3 spools clears the holder; the next queued holder drops in and pulls matching
  ropes from the dock.
- Clearing the board **reveals the picture** (tiles pop in the object's colors, outline gets stitched).
- Meta: coins, 6 boosters, stars (1–3) per level, world map with 10 worlds × 10 levels, album, Sewing Room, skins.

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
- The **debug menu stays during development**; release builds drop it automatically.

---

## 2. How to run & test

```bash
cd "Arrow Puzzle"
python tools/devServer.py 8080      # no-store server (.claude/launch.json); file:// won't work
# open http://localhost:8080/index.html
```

| Command | What it does |
|---|---|
| `node tools/arrowLevelGen.js` | Regenerates `assets/Data/levels.json` + `levelOrder.json` and verifies them |
| `node tools/arrowLevelGen.js --check` | Verifies current levels: solvable, color counts, difficulty, `beginner=` win rate with wrong taps + hearts |
| `node tools/arrowLevelGen.js 12` | Dry-run generation of one level (no file write) |
| `node tools/makeAudio.js` | Re-renders all music/SFX WAVs to `assets/Audio/AB/` (then encode, see §9) |
| `node tools/e2e.mjs [--shots]` | Headless-Chrome regression test (see below) |

`tools/e2e.mjs` starts its own server and drives the real game in headless Chrome: page boots
without JS errors, audio decodes, all 100 levels are won by replaying solver solutions through
the real game logic in portrait (390×844) and landscape (800×450), fail popup + Continue work,
layouts fit at 6 screen sizes, the world map renders. `--shots` saves screenshots to
`tools/e2e-out/`. Needs Node 22+ and Google Chrome (`CHROME=/path` to override).
`e2e.mjs` finds Chrome or Edge automatically (Mac/Windows/Linux paths); it also checks the
new-mechanic intro popup, that the map shows 10 worlds / 100 nodes, and layouts for L8 and the
largest board (L29) with a ≥15px cell minimum. It also covers the hearts lesson, home guide,
Sewing Room, shop and offers. Last run 2026-12-23: all pass, about 1 minute. `makePromo.mjs` / `storeArt.mjs` set
`save.seen` themselves: add the key of any new one-time popup or lesson there.

**Windows dev box:** Node is not on PATH. Use the portable Node at `S:\AndroidDev\node`
(v26) by full path or prepend it in the shell — **don't change anything inside `S:\AndroidDev`
without asking the owner first**. Git Bash: `export PATH="/s/AndroidDev/node:$PATH"`.
No ffmpeg/afconvert: encode audio with `tools/encodeAac.ps1` (see §9).

Commit before big changes; commit or push only when the owner asks.

---

## 3. File map

Everything the game loads is listed in `index.html` (script order matters, all plain
`<script>` globals, no build step, no npm dependencies):

| File | Role |
|---|---|
| `index.html` | All markup, all CSS (incl. responsive rules), inline SVG icon/prop symbols, script tags |
| `assets/js/audioEngine.js` | `AudioEngine` — Web Audio: SFX, music crossfade, ducking, pause muffle, mute; `<audio>` fallback |
| `assets/js/quality.js` | `Quality` — quality tier (`high`/`low`, `body.q-low`) for weak phones, store app only; portals always high (§6) |
| `assets/js/viewport.js` | `GameViewport` — sets `body.landscape/portrait/short`, CSS var `--ui`, blocks scroll/zoom/long-press, fires `gameviewport` event |
| `hscore.config.js` + `HSCore/js/{hscore,platform,ads}.js` + `HSCore/css/hscore.css` | HSCore runtime: platform (Poki/Playgama/Android), ads (rewarded + interstitial), build config. Never edit `HSCore/` |
| `assets/js/platform.js` | `Platform` — the game's adapter on top of HSCore (adds CrazyGames); every ad goes through `HSCore.Ads` |
| `assets/js/remoteTuning.js` | `Tuning` — the game's Remote Config values (`game` section of HSCore.Remote) with built-in defaults (§10 Remote Config) |
| `assets/js/adBanner.js` | `AdBanner` — banner on home + map only, through `HSCore.Ads.showBanner` |
| `assets/js/homeGuide.js` | `HomeGuide` — "NEW!" popups, home pointing hand, win reminder chip, free first skin |
| `assets/js/sewingRoom.js` + `sewingRoomArt.js` | `SewingRoom` / `RoomArt` — rooms to furnish with coins, SVG art and prices |
| `assets/js/adRewards.js` | `AdRewards` — Free Coins, Video Chest, Lucky Spin, booster / hard-level video offers, `watch(placement)` |
| `assets/js/homeScene.js` | `SkyShader` (WebGL animated background on every screen) + `HomeProps` (drifting yarn/buttons/needle on home) |
| `assets/js/uiFx.js` | `UiFx` — screen-space particles: confetti, fireworks, star bursts, sparkles, ambient glints |
| `assets/js/fxParticles.js` | `FxParticles` — pooled in-game particles + floating text (drawn by the renderer) |
| `assets/js/arrowColors.js` | `ArrowColors` — the 6 colors: mint, pink, purple, orange, blue, yellow (fill/dark/light) |
| `assets/js/arrowLevels.js` | `ArrowLevels` — loads `levels.json`/`levelOrder.json`, `getLevel(n)` (loops after the end), procedural fallback generator |
| `assets/js/arrowSolver.js` | `ArrowSolver` — rules model + DFS solver + casual-player and beginner simulation (shared by game and Node tools) |
| `assets/js/arrowRenderer.js` | `ArrowRenderer` — canvas drawing: board, ropes, holders, dock, flights, picture reveal, layout (portrait/landscape) |
| `assets/js/levelMap.js` | `LevelMap` — world map / level select (own drag scroller); `LevelMap.WORLDS` (10 worlds) |
| `assets/js/mechanics.js` | `GameMechanics` — registry of level mechanics + content of the "NEW!" intro popup (see §5) |
| `assets/js/arrowGame.js` | `ArrowBoxGame` — main controller: state, input, rules, boosters, hearts, economy, popups, transitions, save |
| `assets/js/coach.js` | `GameCoach` — pointing hand, frame and bubble for every in-game tip and lesson |
| `assets/js/iapStore.js` / `exitPopup.js` | Paid offers + Coin Shop; Android back button + "LEAVING?" popup |
| `assets/js/dailyReward.js` / `albumBook.js` / `threadSkins.js` | Daily gift (with video ×2), picture album, skin shop |
| `assets/js/debugMenu.js` | Dev-only debug panel (DBG button). Release builds drop it (`build.dropScripts`) |
| `assets/Data/levels.json` | 100 levels (see §5) |
| `assets/Data/levelOrder.json` | Play order + `loopAfterX` (endless loop start index) |
| `assets/Audio/AB/` | All audio actually used (generated) |
| `assets/UI/Icon-Coin-Button.svg` | The game's coin (gold sewing button with pink thread) |
| `assets/Fonts/Fredoka-*.ttf` | UI font |
| `tools/arrowLevelGen.js` | Level generator + verifier |
| `tools/makeAudio.js` | Offline synth that renders all audio |
| `tools/e2e.mjs` | Headless regression test |
| `tools/perfWin.mjs`, `tools/perfRoom.mjs` | Performance probes for the win screen and Sewing Room (phone emulation, slowed CPU; `--app`, `--low`, `--cpu n`) |
| `tools/makePromo.mjs`, `promo/` | Hook / ad videos from the real game (`promo/README.md`), output `promo/out/` (git-ignored); never in builds |
| `tools/makeDebugSymbols.py` | Native debug symbols zip for Play, checked against the AAB; run after every release build |
| `tools/makeIcons.py` | Renders `store/icon/icon.html` into every Android mipmap + Play/App Store icons (headless Edge + Pillow) |
| `tools/storeArt.mjs` | Google Play screenshots + feature graphic from the real game (`store/play/`) |
| `store/icon/`, `store/play/` | Icon source + outputs; Play art, frame/feature HTML, `PLAY_CONSOLE_SETUP.md` |
| `ASO_RESEARCH.md` | Name research, keywords, store metadata, listing-art upload list |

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
- Each color's rope count = 3 × its holders in `boxQueue`, minus the rainbow ropes standing in for it.
- **Rainbow thread** (`color: "rainbow"`, wildcard): goes to the first open holder whose color is
  still short (`need = spools left − ropes of that color left`, `colorNeed()` in the game,
  `ArrowSolver.need()`), else to the dock; a new holder pulls its own color from the dock first,
  then rainbows. It can only land where a rope is missing, so it never strands a holder. It takes the
  holder's color when it winds on; on the dock its coil shows rainbow stripes.
- **Buttons** (`buttons: [[r,c],...]`, World 4+): sewing buttons on board cells (no rope there).
  They block rays like ropes; a button pops by itself (+1 coin) once no remaining rope touches it
  (4-neighbours). Solver: a button on a ray = all ropes touching it block that ray (folded into
  `blockers`, no state). A rope touching a button on its own ray could never leave → the generator
  rejects such boards. Game: `findBlocker()` returns `{button}`, `popFreeButtons()` after every launch.
- **Locked holders** (`boxLocks: [N per boxQueue entry]`, World 5+): a holder with N > 0 shows a
  padlock with N and takes no ropes. Every rope launched off the board (tap, Scissors, Magnet) ticks
  the locks of the holders showing at that moment (`tickLocks()`, after the rope's own target is
  chosen); at 0 it opens and pulls its color (then rainbows) from the dock. A locked holder arriving
  from the queue does not pull from the dock. Solver mirrors this in `applyMove` (`b.lk`, `pullDock`).
  **No soft-lock:** when the last rope leaves the board, every lock opens at once, and a locked
  holder that arrives after the board is empty opens on arrival (bug found by the owner on L50: all
  ropes parked on the dock, lock 1 left, nothing could count it down).
- **Stitched pairs** (`pairs: [[idA, idB], ...]`, World 6+): two touching ropes sewn together (thread +
  cross-stitch drawn between their nearest cells). Tapping either launches both (tapped one first).
  Both must be free — partners never block each other — and both need a spool (`placeTargets()`
  reserves spools to check, then releases); otherwise the blocked one bumps / "No room" toast.
  Scissors and Magnet take the partner along. Solver: `pair[]`, `isFree` requires the partner free,
  `applyMove` places A then B atomically; holder completions during the pair are deferred (`_defer`)
  because the game replaces holders only after an animation — keep this in sync if rules change.
- **Pulleys** (`pulleys: [[r, c, 'cw'|'ccw'], ...]`, World 7+): brass wheels on board cells (no rope).
  A line of fire reaching a pulley turns a quarter turn and carries on; pulleys never block.
  `ArrowSolver.trace(rows, cols, head, dir, pulleyMap)` is the ONE ray tracer used by the solver
  (blockers), the game (`findBlocker`), the renderer (`boardTrack`: ropes snake round pulleys when
  they leave) and the generator (`selfBlocked`). A ray that loops, or bends back through its own
  rope, can never leave (solver lists the rope as its own blocker). Pulleys spin when a rope passes.
- **Chameleon thread** (`arrow.cham = { alt, p }`, World 8+): a rope of true color `color` that shows
  `alt` instead on every other holder clear (true color when `(cleared + p)` is even). `alt` is a color
  no holder in the level uses, so while disguised nothing takes it and it parks on the dock as the
  entry `'true~alt~p'`. Holders pull plain ropes of their color, then chameleons currently showing it,
  then rainbows; after every clear (`replaceBox` → `state.cleared++`) open holders also pull parked
  chameleons that flipped to their color. Counts stay exact → never strands a holder. Board badge:
  two-tone dot (big = now, small = next). Game: `liveColor/entryTrue/entryShows/entryOf`; solver:
  `liveColor`, `pullInto`, `st.cl` (clear parity, part of the state key).
- **Holder sizes** (`boxCaps: [2|3|4 per boxQueue entry]`, World 9+, default 3): a holder completes
  when all its spools are wound; each color has (sum of its holders' spools) ropes. `box.cap` in the
  game, `b.cap` / `model.caps` in the solver. Layout keeps 2/3/4-spool positions per box slot
  (`rect.slotsBy`, `renderer.slotsFor(i, box)`); NEXT mini boxes are wider/narrower by size.
- **Smaller docks** (World 9): `plan.dock: 4` (intro popup `tightDock` on the first level with < 5 pins).
- **Shuffle booster** (unlock L71, 80 coins, 2 free): re-deals the colors of the plain ropes still on
  the board (same counts; not rainbow/chameleon), tries up to 40 deals and keeps the first the solver
  can win from the current position (`buildLiveModel()` replaces `solverModel`). Not charged if none.
- **Magnet booster** (unlock L41, 90 coins, 2 free): fills the first open holder that can be helped —
  its color from the dock first, then board ropes (free ones first, then blocked/mystery, launched
  like Scissors). Shows "Wait a moment…" while ropes are flying.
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
- PLAN options added 2026-12-03: `rainbow: n` (n rainbow ropes, taken from middle peel layers,
  never hidden) and `scale: f` (nearest-neighbour upscale of the shape + accents for bigger boards,
  capped at `MAX_BOARD = 12` cells per side so small phones keep ≥15px cells), `buttons: n`
  (n button cells, edge cells preferred), `locks: n` + `lockN: [lo, hi]` (+ optional `lockAt: [queue
indices]`; random queue entries except the first, intro L41 pins it to the 2nd visible holder),
`pairs: n` (n pairs of touching non-rainbow ropes), `pulleys: n` (n pulley cells, random turn; each
must turn the line of fire of at least 2 ropes; picked before buttons, never next to a button),
`cham: n` (n chameleons from the middle peel layers, never hidden or stitched; needs k <= 5),
`sizes: n` (n pairs of holders become one 2-spool + one 4-spool holder; rope total unchanged).
Thin shapes (2-cell-wide parts) often can't host pulleys/pairs plus a 4-pin dock — thicken them.
- **Existing levels are kept:** each level stores `gen` (hash of its PLAN entry). A normal run keeps
  any level whose plan is unchanged and only builds new/changed ones; `--regen` rebuilds everything.
  (Added after a solver rule change silently re-rolled six lock levels the owner had played.) A board is kept only if ≥1 button truly "matters" (removing
  it would free some rope earlier); more mattering buttons score higher. In practice most World 4
  levels have 1 mattering button (L40 has 2): inside the picture the ropes beside a button usually
  block the same line already, so extra buttons mostly act as obstacles that pay a coin.
- Generator (`tools/arrowLevelGen.js`): `SHAPES` (ASCII masks), `ACCENTS` (overlay rows that
  recolor cells), `ART` (picture colors), `PLAN` (per-level difficulty: colors `k`, visible
  holders `A`, rope length, target casual win-rate band, hidden share, dock size).
  Pipeline: partition mask into snake paths → orient + repair until fully peelable → color
  assignment biased by peel depth → keep candidates whose **casual-player win rate** is in band
  and that the solver proves solvable. Deterministic seeds: re-running gives identical levels.
- `levelOrder.json` loops from index 5 after level 100.
- `tag: "hard" | "super" | "none"` (optional, from `PLAN.tag`) sets the level-start banner; without
  it the game falls back to the casual-win-rate thresholds (`rateDifficulty()`).
- **Curve (retuned 2026-12-03)** — every world of 10 follows the same wave: 1 intro (easy, shows the
  world's new idea) · 2–4 ramp · 5 HARD · 6 breather · 7–9 ramp · 10 SUPER HARD boss; the baseline
  falls slowly across worlds (target for 100 levels: normal ~85% → ~50%, spikes ~60% → ~20%).
  Current 30: W1 100→52%, W2 94→47%, W3 91→40%. Mystery ropes start at L11 (3 ropes), Rainbow
  thread at L13 (then L15, 17, 19, 20×2, 24, 26, 28, 30), long bendy ropes (3–6 cells) on 1.4×
  bigger boards for all of World 3 (L21+). Dock is 5, except 7 on L4
  and 6 on L5 (2026-12-23) and the 4-pin docks from World 9.

### Mechanics + intro popups
`assets/js/mechanics.js`: each mechanic registers `{title, text, detect(def), demo(ctx,w,h,t)}`.
On `startLevel` the game queues one "NEW!" popup (`#modalMechanic`, animated canvas demo) for every
registered mechanic the level uses and the player hasn't seen (`save.seen['m_'+key]`), then the
booster unlocks, then the level banner. So the first level containing a feature is automatically its
tutorial level. `ArrowLevels.getLevel()` now deep-copies level defs, so new per-level fields pass
through without touching `arrowLevels.js`. Registered so far: `hidden` (Mystery Thread, L11),
`rainbow` (Rainbow Thread, L13), `long` (Long Threads, L21 — detected when ≥35% of ropes have ≥4 cells,
since short-rope boards occasionally contain one 4-cell rope), `buttons` (Stuck Buttons, L31),
`locks` (Locked Holders, L41), `pairs` (Stitched Pairs, L51), `pulleys` (Pulleys, L61),
`chameleon` (Chameleon Thread, L71), `caps` (Holder Sizes, L81), `tightDock` (Smaller Dock, L83).

### Picture album (`assets/js/albumBook.js`)
Book button in the home top bar from level 11 (dot when something can be collected) → `#modalAlbum`:
one page per world (10 pictures, silhouettes until finished, stars under each); a complete page pays
100 coins once. **Golden Gallery** bonus page from level 81: pictures finished with 3 stars in gold
frames, +60 coins per 10 golden pictures. `save.album = {pages:{world:true}, gold}`.
**Popup texts are single-quoted JS strings: use ’ (typographic apostrophe), never a plain ' —
one stray apostrophe broke the whole mechanics.js once (all intros vanished).**

### Skin shop (`assets/js/threadSkins.js`)
Unlocks at level 16 (holders 25): Shop button in the home top bar (dot until first opened / when holder skins
unlock); it also sells booster packs. Threads **Golden** and **Pearl** come only with paid offers → `#modalSkins` with two sections.
- THREADS: Classic (free), Silk 300, Candy 400, Wool 500, Glitter 800 — rope surface pattern in
  `drawRope` (`currentSkin`, `ArrowRenderer.setSkin/getSkin/drawRopeSample`).
- HOLDERS: Classic (free), Wood Crate 300, Velvet 450, Picnic Gingham 450, Gold Trim 900 — changes the
  box frame (`FRAMES`) and cloth (`paintCloth`) ( `ArrowRenderer.setHolderSkin/drawHolderSample`).
Never colors. `save.skins = {owned, equip, holderOwned, holder}`; card ids are `thread:key` / `holder:key`.

### Daily reward (`assets/js/dailyReward.js`)
Unlocks at level 6. Gift button (top bar, red dot when ready) + `#modalDaily` 7-tile calendar:
30 coins · Hint · 50 · Scissors · 80 · +1 Pin · 120 + Reveal. One claim per local calendar day;
missing days never resets progress (calm game); after day 7 it restarts. Auto-opens once per session
on the home screen when claimable. `save.daily = {day, last}`. Debug menu: "Daily ready".

### Phase-1 roadmap (100 levels, agreed with owner 2026-12-03)
| World | Levels | New mechanic | Meta unlock |
|---|---|---|---|
| 1 Sewing Basket | 1–10 | basics, 2→4 colors, 3rd holder; hearts from L8 | L1 walk-through, hearts lesson L8 |
| 2 Button Box | 11–20 | mystery ropes ✅ + Rainbow thread ✅ | picture album ✅ (built with World 9) |
| 3 Quilt Meadow | 21–30 | long bendy ropes + bigger boards ✅ | star chest every 30★ (NOT built yet) |
| 4 Yarn Mountain | 31–40 | Buttons ✅ (10 new pictures: Mitten…Yarn Ball) | daily reward ✅ |
| 5 Lace Lagoon | 41–50 | Locked holders ✅ (open after N ropes; 10 sea pictures Shell…Chest) | Magnet booster ✅ |
| 6 Velvet Castle | 51–60 | Stitched pairs ✅ (10 castle pictures Shield…Dragon) | thread skins ✅ |
| 7 Ribbon Railway | 61–70 | Pulleys ✅ (10 travel pictures Suitcase…Train) | holder skins ✅ |
| 8 Silk Garden | 71–80 | Chameleon thread ✅ (disguise color = unused color, so counts stay exact; 10 garden pictures Tulip…Rose) | Shuffle booster ✅ |
| 9 Tapestry Sky | 81–90 | holder sizes 2/4 ✅ + 4-pin docks ✅ (10 sky pictures Cloud…Planet) | Golden Gallery album page ✅ |
| 10 Golden Loom | 91–100 | remix ✅ (sewing kit + big animal pictures Spool…Peacock, up to 12×12) | phase-1 finale |
All 100 levels are built. Per mechanic: rule in `arrowSolver.js` (+ casual sim) → renderer → game logic → `GameMechanics.register`
→ generator option → 10 levels → owner playtest.
- The map shows all 100 nodes; all 100 are authored. Past level 100 play loops from `loopAfterX`
  (old boards replay) until phase 2 adds worlds.
- World 4 pictures are drawn at full size in `SHAPES` (no `scale`). Preview new shapes as finished
  pictures before generating (see how `tools/e2e-out/shapes.html` was built from `G.parseShape` +
  `ArrowRenderer.drawPicture`); white details need a tint (`#E4EEF9`) to show on the cream board.

---

## 6. Architecture of `arrowGame.js`

**Boot (2026-12-05):** `#boot` (first element of `<body>`, plain HTML) shows the **Hit Square** studio splash on black
(`assets/UI/hitsquare-logo.png`; Android app + dev builds only, web portals skip it) for 1.7 s, then a
loading screen whose bar follows `ArrowLevels` + `AudioEngine.loadDone / loadTotal`. Privacy popups appear
over the loader; the game is built under it and the loader fades out after loading (min 0.5 s, max 8 s).
**First launch** (level 1 never finished) opens level 1 directly instead of the home screen. Native Android
splash (`res/drawable*/splash.png`) is the same logo on black; the WebView background is black
(`capacitor.config.json`) so there is no colour flash between them.

**Idle frames (2026-12-05, phone heat / lag / audio crackle):** `loop()` redraws the board canvas only when
`boardNeedsDraw()` says so: `boardAnimating()` (anything time-based: flying ropes, fx, hint glow, cut mode,
dock danger pulse, glitter / rainbow, box and button anims...) or a change in `boardKey()` (a fingerprint
of what the board shows), plus a safety redraw every 500 ms. **A new board animation must be added to
`boardAnimating()`**, or it only updates twice a second. On phones the AudioContext uses
`latencyHint: 'balanced'` (with `'interactive'` the audio crackled whenever the phone was busy).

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
- `transition(fn, evt, label)` = circular wipe used for every screen change, drawn in **one canvas**
  (`#wipeCanvas`, since 2026-12-06): `wipeCover()` pre-renders the blue cover (gradient, dot grid, rays, glow)
  once per screen size, and each frame draws it clipped to a circle (grows from the tap point, closes into the
  centre). The spool + label (`.wipe-emblem`) fade in once the circle covers the middle. Don't go back to
  `clip-path` (repainted the whole screen every frame) nor to the old CSS inverse-scale trick (a full-screen
  layer shown at hundreds of times its size: phones left tiles of it undrawn = the old screen showed through,
  and the wipe ran at 30 fps). While covered, `wipeCovered` stops the sky shader and board drawing; `fn`
  runs, then a few frames render under the cover before the reveal.
- Android app: `android:appCategory="game"` + `MainActivity.preferSixtyHz()` run the display at 60 Hz
  (halves home / map GPU work on 120 Hz phones); the board's fixed art is cached (`drawBoardCached`).
  A CSS `filter` must never sit on an element that animates (wrap it: the wrapper moves, the inner
  element keeps the shadow), or it is repainted every frame. Details: `PERFORMANCE_PLAN.md`.
- GPU rules (2026-12-05/06, see `PERFORMANCE_PLAN.md`): a sleeping effect layer (`UiFx` `Layer`: `fxTop`,
  `fxBack`) is `visibility: hidden` so the compositor skips it; the home glints are drawn inside the home
  props canvas (`UiFx.ambientInto`, `#homeAmbient` is hidden); map props / clouds only animate near the view
  (`LevelMap.pauseOffscreenDecor`, IntersectionObserver; the stitch path always animates, owner's choice).
- Mobile perf rules: on touch devices (`pointer: coarse`) the board loop and the home sky/props layers
  are capped at 60 fps (90/120 Hz phones), the board is only drawn while `screen === 'game'`, overlays
  have no `backdrop-filter`, and map world bands use `content-visibility: auto`. Don't read
  `getBoundingClientRect()` inside rAF loops (use cached sizes / ResizeObserver).
- **Quality tier (2026-12-08, `assets/js/quality.js`)**: `Quality.tier` = `high` | `low`, `Quality.app` = store
  app build. **Owner rule: Poki, Playgama, CrazyGames and dev builds are always `high`** (nothing changes there).
  In the app: `low` when `navigator.deviceMemory < 4` or `hardwareConcurrency <= 4`, or when the median frame
  time over 240 frames with ropes flying is > 30 ms (`ArrowBoxGame.loop` → `Quality.sample`). One slow session
  = low for that session (`tugspool_quality = slow1`); a second slow session keeps it (`low`); a smooth session
  clears `slow1`. Low tier: UiFx confetti 70→40 per cannon, fireworks ~half the rockets and fewer embers, star
  bursts lighter, effect layers + home props at pixel density 1, board at 1.5, sky at 0.35 resolution and 30 fps
  on home/map, `body.q-low` stops the popup sunburst spin, glow breathe and shine sweeps. Every store-app tier:
  the sky stops 0.7 s after the win popup opens (`holdSkyForWin` / `releaseWinSky`). Dev test: `?quality=low`
  or `?quality=high` (acts as the app). New heavy effects should check `Quality.low`.
- Win multiplier needle: a Web Animation of `transform` (`this.multAnim`); the frame loop only reads its
  `currentTime` to pick ×2/×3/×5. Never move it with `left` again (it re-laid out the win card every frame).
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
`{ level, sfx, music, haptics, coins, boosters:{hint,cut,spool,reveal,magnet,shuffle}, seen:{booster:true, m_<mechanic>:true}, stars:{levelNum:1..3}, daily:{day,last}, skins:{owned,equip,holderOwned,holder}, album:{pages,gold}, ads:{day,watched,chest,spin} }`
- `level` = highest unlocked; replays never lower it.
- **Every field must also be copied back in `loadSave()`**, which rebuilds the save field by field: `ads`
  was missing there until 2026-12-05, so each restart gave a new free Lucky Spin and reset the Video Chest.
- HSCore keeps its own keys with the `tugspool_` prefix (`tugspool_privacy`, `tugspool_adCaps`).

**Haptics** (2026-12-05): `Platform.haptic(kind)` in `assets/js/platform.js` (Capacitor Haptics plugin in
the app, `navigator.vibrate` in phone browsers): `tap` rope sent, `bump` wrong tap + holder cleared,
`error` heart lost / out of pins, `success` level won. Settings **Vibration** switch = `save.haptics`
(`Platform.setHaptics`).

**Economy** (constants at the top of `arrowGame.js`): start 100 coins;
`levelReward(l) = 10 + floor(l/3)*2`; replays pay 1/3 (min 3); PERFECT +5 the first time a
level gets 3 stars; Continue = 60 coins (+30 each extra use in the same level), adds a dock pin.

**Stars**: 3 = no boosters, 2 = boosters used, 1 = used Continue. The first use of a booster in the level that unlocks it
costs no star (2026-12-21; `save.seen.new_<key>` = that level until it is won, `state.starBoosters`). Not said to players.

**Boosters** (`BOOSTERS`):
| key | name | unlock lvl | price | free on unlock | effect |
|---|---|---|---|---|---|
| hint | Hint | 1 | 25 | 3 | safe move, solver-chosen dock move, or "No way out" |
| cut | Scissors | 6 | 50 | 2 | `mode='cut'`, next tapped rope launches ignoring blockers |
| spool | +1 Pin | 4 | 70 | 2 | `addDockSpool()` (max base+3) |
| reveal | Reveal | 12 | 35 | 2 | un-hides all mystery ropes |
| magnet | Magnet | 41 | 90 | 2 | fills the first open holder from dock + board (`useMagnet()`) |
| shuffle | Shuffle | 71 | 80 | 2 | re-deals board rope colors into a solver-proven winnable layout (`useShuffle()`) |

Unlock popups are queued (`queueUnlocks` / `showNextUnlock`).

**World map** (`levelMap.js`): 10 worlds × 10 levels (Sewing Basket, Button Box, Quilt Meadow,
Yarn Mountain, Lace Lagoon, Velvet Castle, Ribbon Railway, Silk Garden, Tapestry Sky, Golden Loom),
always all shown (`PHASE_LEVELS`), bottom-to-top, stitched path, nodes done/current/
locked, low-opacity props + clouds (seeded placement), own momentum scroller.

---

## 8. Screens, UI, FX

- Screens: `#screenHome`, `#screenMap`, `#screenGame` (`showScreen(name)`); overlays:
  `#overlayWin`, `#overlayFail`, `#modalBooster`, `#modalMechanic`, `#modalSettings` (pause/settings), `#sceneWipe`.
- Home: shader sky, drifting props, letter-animated title, "Next picture" mystery card, MAP + PLAY.
- Game HUD: pause, level badge + holder progress bar, coin pill; booster tray (bottom in
  portrait, right column in landscape); level-start banner with HARD/SUPER HARD tag.
- Win popup sequence: rays, picture thumbnail, stars one by one, coin count-up, coins fly to the
  HUD pill, buttons. Fail: shake-in card, near-miss bar, a "Continue?" row with a 10 s draining ring
  (its own row above the continue buttons since 2026-12-05), Continue buttons.
- Home top bar: **Daily Gift (L6), Album (L11), Shop (L16)**, and the ROOM button (L9), are always shown; before their level they
  are greyed with a padlock + "Lv n" tag, and a tap shows a linen bubble (`showLockTip`: name, teaser,
  "Opens at level n"), so players see what is coming (owner request 2026-12-05).
- Level banner: "LEVEL n" + **"What will it be?"** on a level not finished yet (the picture stays a
  surprise until the win screen names it); replays show the picture name.
- In-game particles via `state.fx` (`FxParticles`); screen particles via `UiFx` (`#fxTop`, `#fxBack`).
- **Craft theme** (2026-12-04, block "CRAFT THEME" at the end of the `<style>` in `index.html`): popups
  are stitched linen in a wooden frame, headers are stitched fabric ribbons (no tail pieces: they drew over
  the ribbon corners), map world cards are stitched fabric patches (locked = slate fabric, no grey filter),
  buttons carry a sewn seam (dashed `outline` inset), small buttons are wooden blocks, close = red
  sewing button, coin pill = navy felt with a green "+", booster tray = wooden shelf. Rewarded buttons
  use `.btn-ad` (purple + video icon). The map's level nodes are deliberately unchanged (owner likes them).
- **Hearts** (2026-12-04, `arrowGame.js` MAX_HEARTS = 3, level from Tuning `unlocks.hearts` = 8): from level 8 every level starts
  with 3 hearts (HUD `#hudHearts`; level name, progress thread and hearts share one stitched linen card). Tapping a blocked rope costs one when it
  bumps (`bonk.costHeart` → `loseHeart()`); a stitched pair costs one. Last heart: warning toast + the Hint
  booster pulses. 0 hearts → `failReason = 'hearts'` → fail screen "OUT OF HEARTS!" with "+3 ❤" for a
  video (placement `continue`) or coins; `continueAfterFail` refills hearts instead of adding a pin.
  Taught once by the hands-on lesson (`startHeartLesson`, see §0). The solver ignores hearts, except
  `beginnerOutcome` (level check).
- Level-start banner = navy felt ribbon; canvas toasts (`drawToast`) are stitched pills: linen (`big`,
  level names), navy (info), red (`kind: 'warn'`, or text about hearts / not enough / max). The NEXT
  holder strip above the holders is a stitched linen tag with outlined mini holders.
- Home screen: the three spools above the logo use `#i-spool3d` (3/4-view wooden spool, thread in
  currentColor; `#i-spoolart` stays for the wipe emblem and map marker), the tagline sits on a stitched
  linen tag, and the Next Picture card is linen in a wooden frame.
- Gameplay sky (`homeScene.js` shader, `uCalm` = 1 in game): the polka dots stay as a faint, slow print
  with no pulsing so the board keeps the focus; home stays lively.
- Extra popups from `adRewards.js`: `#modalCoins` (free coins + Video Chest), `#modalSpin` (Lucky Spin),
  `#modalAdOffer` (generic "watch a video for X"); home side buttons `.home-offers` (SPIN, chest x/3).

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
- `platform.js` (window.Platform) drives **HSCore** (`HSCore/js/hscore.js` + `platform.js` + `ads.js`,
  loaded before it in `index.html`, configured in `hscore.config.js`): Poki, Playgama and Android/AdMob
  come from HSCore; CrazyGames (not in HSCore) is started here and plugged into `HSCore.AdBridge`, so
  every ad on every platform goes through `HSCore.Ads` (one set of caps and pacing). Game calls:
  loadingFinished, gameplayStart/Stop, levelStarted/Completed/Failed, happyTime, `commercialBreak(level)`
  (interstitial; HSCore decides), `rewarded(placement)`, `rewardedLeft`, `hasRewarded`. **Portal SDK
  calls are untested against the real SDKs — verify in each portal's QA tool.**
- Game pauses + mutes on `visibilitychange`; Esc toggles pause.

### Release builds (HSCore submodule, added 2026-12-03)
`HSCore/` is a git submodule (https://github.com/MRSDPY/HSCoreJS, now on `develop`): runtime (platform, ads, privacy, analytics, billing,
Meta, Remote Config) and build system, configured in `hscore.config.js`:
```powershell
S:\AndroidDev\node\node.exe HSCore\tools\build.js all
```
(or `poki` | `crazygames` | `playgama` | `android`). Output in `dist/` (git-ignored):
`dist/<platform>/` + `dist/tugspool-<platform>.zip` for the portals, `dist/android/` = Capacitor webDir.
Each build injects that portal's SDK `<script>` first in `<head>` plus
`window.HSCORE_BUILD = { platform, release: true }`, drops `assets/js/debugMenu.js`, shrinks WAVs to
22 kHz, and copies ONLY the files listed in `build.copy` (≈4 MB; legacy files, backups and tools stay
out). **Add any new runtime file to `build.copy`**, or the build will miss it.
- The HSCore runtime files the game loads are the `HSCore/` script tags in `index.html` + `HSCore/css/hscore.css` (classes `hs-`); they are
  in `build.copy`. Never edit files inside `HSCore/`.
- **Android app** (Capacitor 8, set up 2026-12-03 with `init.js --android`): `android/`,
  `capacitor.config.json` (webDir `dist/android`), `package.json` (Capacitor deps + `hs:*` scripts).
  `appId` = `com.hitsquare.tugspool` — **FINAL** (2026-12-04; also the iOS bundle id). It can never
  change after the first Play upload. Name/id live in `hscore.config.js`; `node HSCore/tools/setup.js`
  copies them into package.json, capacitor.config.json, build.gradle, strings.xml and MainActivity.
  Build (sets JAVA/Gradle/SDK paths for the run only):
  ```powershell
  HSCore\tools\android.cmd assembleDebug
  ```
  → `android/app/build/outputs/apk/debug/app-debug.apk` (`installDebug` = build + install on a phone,
  `bundleRelease assembleRelease` = signed Play .aab + .apk; always also the debug symbols zip, §0). First `npm install` after cloning, with
  `$env:npm_config_cache='S:\AndroidDev\npm-cache'` (owner OK: follow HSCore's own paths; never edit
  files inside `HSCore/`). HSCore's tools use `S:\AndroidDev\{node,Gradle,AndroidUser,npm-cache}`.
- **App icon** (2026-12-05, replaced the 2026-12-04 one): `store/icon/icon.html?v=k` (default): one wooden
  spool on a bright blue sunburst, one fat twisted pink rope wound round it, its top end coming off as the
  arrow. The owner chose this bright casual style from a reference board (one spool, one rope arrow);
  comparison: `store/icon/concepts-new.png`. Previous icon `?v=g`: the board drawn as a spool (wooden flanges top and bottom, the wound barrel is the puzzle
  board with twisted-rope arrows on it). Owner
  rules: the icon must say "arrow puzzle" at a glance AND show the spool clearly (as part of the same
  object, not hidden or tacked on); flat / busy art reads as cheap. Rejected concepts: `?v=a..f`.
  `python tools/makeIcons.py` renders it with headless Edge and writes every Android mipmap (adaptive
  foreground/background layers + legacy square and round) plus `store/icon/play-store-512.png` and
  `store/icon/app-store-1024.png`. Adaptive art stays inside the 66dp safe circle (scale 0.62; check
  with `icon.html?layer=full&scale=0.62&guide=1`).
  `store/icon/preview-masks.png` shows it under circle/squircle/teardrop masks.
- **Store art** (2026-12-04): `node tools/storeArt.mjs` (own static server + headless Edge over CDP)
  captures 8 real gameplay shots at 1080×1920 (`store/play/raw/`), frames them with captions
  (`store/play/frame.html` → `store/play/screenshots/`) and renders the 1024×500 feature graphic
  (`store/play/feature.html`, redone 2026-12-04 after the owner disliked the icon-art version: real Octopus board + holders cut from the game canvas (`raw/feature-*.png`, `FEATURE_BOARDS`) → rope arrow → the revealed picture card, plus a row of real finished pictures; `node tools/storeArt.mjs --feature` re-does only this). Upload list: ASO_RESEARCH §16; full Play Console checklist: `store/play/PLAY_CONSOLE_SETUP.md`.
  Headless captures can come out as repeated tiles: the script captures via an explicit clip and
  retries any image that looks tiled.
- **Ads**: AdMob in the app, state and rules in §0 "Ads and consent", guide `HSCore/docs/ads.md`. Switching network: change `ads.provider`,
  fill its block, `node HSCore/tools/setup.js`, `npm install`, `npx cap sync android`. The banner waits for the privacy flow
  (HSCore.Ads does that).
  - Interstitials: Next Level, Retry, Map-from-win, from level 6 (`minLevel: 6`), no other pacing since
    2026-12-08 (owner). Portals pace their own.
  - Banner (`assets/js/adBanner.js` → `HSCore.Ads.showBanner` / `hideBanner`, `ads.banner`): home + map
    screens, never in gameplay, once level 6 is finished (`ads.banner.minLevel`); home/map end at HSCore's
    `--hs-free-bottom` (banner + nav bar) and popups (`.overlay`) get that as bottom padding while
    `body.hs-banner-bottom` is set (HSCore develop `44f5cee`, banner-safe layout). Ad policy: nothing
    tappable under the banner. Portals: none (no bridge for it).
  - Rewarded placements (no daily caps since 2026-12-08, `ads.dailyCaps: {}`): `multiplier` (win: needle over ×2/×3/×5 →
    `claimMultiplier`), `continue` (fail: +1 pin free), `booster` (no charges + short of coins → 2 free),
    `coins` (coin-pill "+": 40+ coins), `spin` (Lucky Spin: 1 free a day, more for a video),
    `daily` (daily gift ×2), `startBoost` (HARD/SUPER HARD start with +1 pin). Every rewarded ad also
    counts toward the **Video Chest** (3 a day → 150 coins + Hint + Scissors). Code: `assets/js/adRewards.js`
    (`save.ads`), win/fail in `arrowGame.js`, daily in `dailyReward.js`.
  - With no ad provider (release web build without a portal SDK, Playgama site without rewarded)
    `body.no-rewarded` / `hs-no-rewarded` hides every ad button; dev builds show HSCore's simulated ad.
- Playgama now gets the v2 bridge URL (HSCore default); `platform.js` still uses the same
  `bridge.initialize()` / `bridge.platform.sendMessage()` calls — verify in Playgama's QA tool.
- After cloning: `git submodule update --init`. Update HSCore: `git submodule update --remote HSCore`.

### Privacy, analytics, crash reports (HSCore develop / 1.1, added 2026-12-04)
Guide: `HSCore/docs/analytics-and-privacy.md`. Config: `hscore.config.js` `privacy` (terms + privacy URLs on
hitsquare.studio, `audience: "general"` = Play target ages 13+, so no year-of-birth popup; Google Play Age Signals
still applies in US states with an age law), `analytics`, `crashlytics`.
- Boot (`arrowGame.js` end): `HSCore.Platform.whenReady` -> `HSCore.Privacy.run()` -> `new ArrowBoxGame()`.
  First launch shows Terms of Use; EEA/UK adds Google's consent form + "Help us improve" question. Ads
  (HSCore.Ads and `adBanner.js`) wait for run() and get the child / under-16 flags. Skipped on Poki/Playgama;
  CrazyGames: off through `privacy.enabled` in `hscore.config.js` (2026-12-12).
- Settings (home only, app + dev builds): "Privacy" row -> `#modalPrivacy` = `HSCore.Privacy.mountSettings`
  rows + the game's own **Delete my data** (`deleteMyData()`: HSCore only wipes `tugspool_*` keys, our save
  key is `arrow_box_puzzle_save_v1`).
- Events via `window.Platform` helpers (`track`, `levelStart/End`, `earnCoins/spendCoins`, `screen`,
  `reportError`): level_start/level_end (stars, moves, seconds, boosters_used, continues, reason...),
  earn/spend_virtual_currency (+source / item), tutorial_begin/complete (level 1), booster_used, level_quit,
  level_continue, shop_opened, skin_bought, album_opened, daily_reward_claimed, video_chest_opened,
  lucky_spin_prize, popup_opened, privacy_opened; rewarded_ad / interstitial_ad come from HSCore.
  **Never send age / birth year / `Privacy.state().store`** (Play policy).
- Crash reports: JS errors automatically; caught ones for save_load, save_write, levels_load, delete_data.
- Testing: DBG panel "Reset privacy" / "Privacy state" / "Crashlytics: test error"; in the config (dev builds
  only) `privacy.ump.debugGeography: "EEA"` or `privacy.storeAge: { debug: { status: "SHARED", ageLower: 13,
  ageUpper: 15 } }`; clear both before release. Events print to the console in dev builds.
- `tools/e2e.mjs` accepts the Terms popup on first launch. 

### Remote Config (HSCore develop `4ec6363`, added 2026-12-09)
Guide: `HSCore/docs/remote-config.md`. Plugin `@capacitor-firebase/remote-config` 8.4+, `hscore.config.js`
`remote` (timeoutMs 2000, fetch on every launch in dev and prod: fetchIntervalSec 0; realtime false, so a console change shows at the next launch, never mid-session). ONE Firebase Remote Config parameter **`hscore`** (JSON): HSCore reads `banner`,
`interstitial`, `dailyCaps` itself; the game reads `game` through **`assets/js/remoteTuning.js`**
(`Tuning.get(path)`, built-in defaults = the old constants, so no fetch / offline / web / typo = same game).
A remote value is used only if it has the default's type; numbers clamped (>= 0, levels >= 1, `*Mult` <= 10).
JSON to paste: `store/firebase/remote-config-prod.json` (= defaults; the parameter's default value) and
`remote-config-dev.json` (condition "Dev builds": custom signal `hs_env` = `dev`; dev server + *Debug APKs).
- `game.unlocks` hearts 8, album 11, goldAlbum 81, daily 6, skins 16, holders 25, room 9 (level REACHED, i.e.
  save.level). Album / gold album / daily / skins / holders are **sticky**: `save.seen.unl_<name>` once
  reached, and on the first launch with Remote Config (`seen.unl_v1`) everything a player had under the
  built-in levels is marked. So raising a level never takes a feature away from anyone.
- `game.boosters.<key>` unlock / price / free (`applyTuning()` writes them into BOOSTERS; a booster already
  received stays, `save.seen[key]`).
- `game.offline.maxLevel` **6** (was 20 until 1.0.4; same value in the console): Android app (+ dev builds) with no internet (`navigator.onLine`): a level
  above it does not start, popup `#modalOffline` (Try again; continues by itself on the `online` event).
  Negative = every level offline, 0 = none. Checked at every level start (Play, Next, Retry, Restart, map
  node, first launch), never during a level. First launch with no internet ever = built-in 6.
- `game.features` luckySpin / freeCoins (whole home features, body classes `rc-no-*`). A single rewarded
  placement off: HSCore `dailyCaps { "<placement>": 0 }` (coins, spin, booster, startBoost, multiplier,
  continue, daily): the game already hides an offer with 0 left.
- `game.economy` startCoins (new players), continuePrice + continueStep, levelRewardMult, videoCoinsMult,
  dailyCoinsMult, chestVideos, chestCoins. `game.ads.bannerMinLevel` 6 (overrides `ads.banner.minLevel`).
- `game.update` minVersionCode / force: builds below it get `#modalUpdate` (Play Store link; force hides
  "Later"); never over a level (shown on the next home / map).
- Analytics: **`offline_level_start`** {level, max_level} at every level started with no internet (Firebase
  queues it and sends it once online): compare its users with `level_start`'s before lowering
  offline.maxLevel. `offline_blocked` {level, max_level} when the popup stopped a level. `update_prompt`
  {action shown/update/later, force}. All need the analytics consent, like every event.
- Test in the browser: `HSCore.Remote.override({ game: { offline: { maxLevel: 5 } } })`, `Tuning.dump()`,
  dev panel "Remote values". Offline: DevTools Network "Offline".

### Release checklist
1. Build with `HSCore\tools\build.js` (drops the debug menu and adds the portal SDK automatically).
2. Test ads/mute flow in each portal's QA tool with the built zip.
3. Delete legacy files (§3) to shrink the build; keep `assets/Audio/AB/`.
4. Run `node tools/arrowLevelGen.js --check` and `node tools/e2e.mjs`.
5. Replace emoji world icons on the map if the portal requires consistent art.

---

## 11. Debug menu (`debugMenu.js`)
DBG button (top-left): level jump/restart, solver step, auto-solve, instant win, force lose,
show hidden colors, speed 0.25×–4×, +500 coins, +5 boosters, unlock all, **reset save**
(tap twice — `confirm()` is blocked in embedded previews), live level stats (casual win %,
min dock pins, solvable-from-here). Privacy / Firebase row: **Reset privacy** (first-launch popups again,
keeps the save), **Privacy state** (console), **Crashlytics: test error**.
Shipped in Play internal-testing builds version codes 2-5 (owner's request); dropped again from release
builds since version code 6 (`build.dropScripts`).

---

## 12. Known issues / ideas backlog
- Levels finished before star tracking existed show 0 stars on the map.
- Hint button does nothing while a hint is already highlighted.
- Emoji world icons render differently per OS.
- Flying ropes keep their old paths if the screen rotates mid-flight (cosmetic).
- One unexplained debug-panel exception was seen once in `refreshInfo()` and never reproduced.
- Ideas: more worlds after 100, star chest every 30★, rope gloss shader, board / pin / background skins.

---

## 13. Working conventions
- **Performance is part of every feature (owner, 2026-12-21):** go through the 10-point RULE at the top of
  `PERFORMANCE_PLAN.md` while building, and note the result here with the feature.
- **No tick marks (✓) and no emoji as UI (owner, 2026-12-21):** show the state in the art. See `UI_PLAN.md`.
- Plain ES2020 in IIFEs exporting to `window`; no bundler. Keep new modules self-contained and
  add the `<script>` tag in the right order.
- After gameplay/rule changes: update `arrowSolver.js` too, then run the generator `--check` and e2e.
- Verify visual changes with headless-Chrome screenshots (see `tools/e2e.mjs` for the CDP pattern).
- Keep UI uncluttered, decorations low-opacity, sounds subtle (owner feedback).
