# Tug & Spool: game UI plan

Planned 2026-12-21 from screenshots of the real game (390 x 844, level 34 save). **Step 1 and the holders / pins are built (2026-12-21); steps 2 to 5 are not.**

**Goal:** the UI tells its state through the craft world (thread, cloth, wood, buttons), like a game, not through form
symbols like a website. **Rule:** no tick marks and no emoji as UI. Every step also follows the RULE in
`PERFORMANCE_PLAN.md`.

## Step 1: replace the ticks (done 2026-12-21)

The label is `.felt-tag` (`.big` for the large one) in `index.html`: use it for every new "done / yours" state.

One shared piece: a small **green felt label** with a sewn edge (same family as the "Lv n" tags).

| Where | Now | New |
|---|---|---|
| Daily Gift, claimed days (`dailyReward.js`) | Faded tile, tick runs into "DAY 1" | Opened, empty gift box + felt label "CLAIMED"; day text stays readable |
| Sewing Room, item cards (`sewingRoom.js`) | Tick where the price was | **Three small color buttons**: owned colors filled, others empty, the one in use has a ring. Shows what is left to buy |
| Sewing Room, color choice | Tick inside the color | Owned = a sewn button with thread holes; not owned = plain cloth with a small coin; in use = raised wooden ring |
| Sewing Room, item detail | "In your room" + tick | Felt label "IN YOUR ROOM" where the buy button was |
| Album, finished page (`albumBook.js`) | "page complete" + tick | Gold sewn frame round the page + felt label "PAGE COMPLETE" |
| Video Chest on home (`adRewards.js`) | Tick under the chest | Open, empty chest + time to the next one ("7h") |

The shield icon in Settings > Privacy has a small tick inside: it is a normal privacy icon, so it stays.

## Step 2: make every popup look like the same game

- **Tiles:** Daily Gift, Shop and Album tiles are still pale blue app cards on a linen popup. Make them linen / felt
  patches with a wooden edge, like the Coin Shop rows and the room cards.
- **Shop:** the 4th booster pack sits alone on a second row: use 2 x 2, with room for Magnet and Shuffle later. Replace the
  "EQUIPPED" pill with a felt label "IN USE" and a wooden frame round the card.
- **Coin Shop:** every pack shows the same single coin. Draw growing piles (few, stack, jar, chest). Opened Video Chest:
  time left instead of a grey OPEN button.
- **Lucky Spin:** prize text is small, white, and hard to read on yellow. Bigger, with a dark edge; the flat red
  triangle becomes a wooden pointer.
- **Album:** "4 / 10" (page) next to "3 / 10 pictures" is confusing. Page number becomes a row of small buttons.

## Step 3: emoji and text symbols

- Emoji look different on every phone: 10 world icons + lock on the map, and toasts / texts (bulb, scissors, gift, fire,
  heart, sparkles, clock). Use the game's own SVG icons.
- Stars on the map and in the album are text characters. Use the win screen's star, as one shared image (the map has up to
  300 stars, so not one SVG each).

## Step 4: calmer home screen

- Up to 6 red dots show at once, so none stands out. Dot only when something is **free to take now**; a new item to buy
  gets no dot. At most 2 dots, most valuable first.
- Album / Gift / Shop icons are squeezed against the top edge by their name tags: a slightly taller button.
- Only PLAY and one other thing move at a time (also fixes the home item in the performance audit).

## Step 5: small moments that feel like a game

Short, one-time, `transform` / `opacity` only.
- Daily Gift: the lid pops and the reward flies to the coin counter or booster.
- Sewing Room: empty places show a faint outline of the item instead of only a "+".
- Album: a new picture is sewn into its frame on the first visit after a win.
- Buy / equip: the felt label is stitched on.

## Holders and pins: new look (built 2026-12-21, owner chose direction A: wooden box + red cushion)

**Now:** a holder is a smooth plastic box in one color, so spools, walls and lip melt together. Wound and empty spools look
alike from far away. The dots on the lip repeat what the spools show. The pin tray is a big, empty navy panel, and a full
holder still shows a **tick** (`arrowRenderer.js` `drawBoxes`; missed in step 1).

**A. Holder = wooden sewing box.** Wooden frame and side posts like the board; the inside is felt in the holder's color; the
front is a cloth band in that color with a sewn edge. Color stays the first thing you see (at least half of the box).
**B. Spools.** Natural wood ends instead of colored ones, so thread stands out. Empty: bare wood with one loose thread end in the
color. Full: thicker, shiny thread with a rope end tucked in. Remove the lip dots (the spools already show it).
**C. Full holder.** No tick: the lid closes, a cloth ribbon in its color ties round it, then it leaves (within the 0.32 s
`completeTimer` plus the leaving animation, so the speed of play does not change).
**D. Pins = pin cushion.** A soft stuffed cushion in a wooden tray instead of the navy panel; round-headed pins. Free pin: bright,
with a small ring at its foot. Used: thread wound round it. Last free pin: the cushion edge turns warm orange, full: red
(as today). "2 free" becomes a sewn cloth label.
**E. Next holders.** The NEXT strip gets the same small wooden boxes, so it is clear they are the same thing.

**Must stay the same:** sizes and positions (`computeLayout`, `slotsFor`), so taps, rope flights and the small-phone layout do not
change; 2 / 3 / 4 spool holders, locks, rainbow and chameleon threads; the bought holder looks (Wood Crate, Velvet, Gingham,
Gold Trim) must still look different from the new standard one: Wood Crate needs a new design.
**Performance:** draw the fixed parts (box back, front, tray, cushion, pin) once per color and size into an offscreen canvas and
copy them; only thread, glow and movement are drawn live. That should cost less per frame than today, because now every
box and pin builds its gradients again on each drawn frame. No shadow blur on moving parts.
**Order:** picture mock-up in the real game for the owner's OK first, then holders, pins, full-holder moment, NEXT strip, shop skins.

## Order and checks

The performance fixes and step 1 are done. Next: steps 2 to 5; each step can ship alone. After each:
screenshots at 360 x 640, 390 x 844 and landscape, `node tools/e2e.mjs`, the performance RULE, and a look on a phone.
