# Tug & Spool — In-App Purchase Plan (future update)

Status: **phase 1 built 2026-12-17** (`assets/js/iapStore.js`, see HANDOVER.md); Hard Level Kit (D) and phases 2-3 not built. Written 2026-12-11. This is the agreed
direction for a later update; read `HANDOVER.md` first for the game's systems (coins, boosters, hearts,
skins, ads, Remote Config).

---

## 1. Products

### A. Remove Ads (non-consumable, ~$2.99 to $3.99) — the top seller
Interstitials run at every Next Level / Retry / Map-from-win from level 6, plus a banner on home + map,
so this is the offer players will want most.
- Removes **interstitials + banner**. **Rewarded videos stay** as optional bonuses (say so on the offer:
  "Bonus videos stay, so you still get free coins"). Buyers keep watching them = ad money continues.
- Sweetener: No Ads + 500 coins + an exclusive "Golden Thread" skin.
- Also sell a bundle **"No Ads + Starter Kit" (~$4.99)** next to plain No Ads; many buyers pick the bigger one.
- Restorable through Play (non-consumable).

### B. Starter Pack (one per player, ~$0.99 to $1.99) — first purchase
- 1,000 coins, Hint ×5, Scissors ×3, +1 Pin ×3, plus a skin sold only here.
- Shown after level 8 to 10, or after the first fail. Real 48-hour timer, "5× value" label.
- Once bought or expired it never comes back (honest scarcity).

### C. Coin Shop (consumables)
The coin pill "+" (free coins popup today) becomes the shop: free options (video, Video Chest) on top,
paid packs below.

| Price | Coins | Bonus | Label |
|---|---|---|---|
| $0.99 | 300 | | |
| $2.99 | 1,000 | +10% | |
| $4.99 | 1,800 | +20% | |
| $9.99 | 4,000 | +33% | **Most popular** |
| $19.99 | 9,000 | +50% | (phase 2) |
| $49.99 | 25,000 | +65% | **Best value** (phase 2) |

Based on current prices: boosters 25 to 90 coins, Continue 60, a level pays ~10 to 40. So $0.99 ≈ 4 to 5 boosters.

**Coin sink problem:** coins only buy boosters, Continue and 10 skins (~3,500 coins total). Launch with packs
up to $9.99; add the big packs only after more things to buy exist (see F).

### D. Fail-screen Continue pack (strongest moment)
- Enough coins: Continue as today.
- Short of coins: extra button "300 coins + continue now, $0.99" (one tap pays and continues).
- Stress the near miss: "Only 4 ropes left!".
- HARD / SUPER HARD level start: paid "Hard Level Kit" (Magnet + Scissors + Pin, $0.99) beside the video offer.

### E. Button Jar (piggy bank, ~$2.99) — phase 2
- A glass jar of sewing buttons. Each win drops coins in (e.g. 2× the level reward), animated on the win screen.
- Locked until bought. When full it stops filling ("Jar is full! Open it to keep saving").

### F. Premium skins + more coin sinks — phase 2
- Real-money-only skins (Gold Silk, Rainbow Yarn, Velvet Night) with a "Premium" tag in the Spool Shop.
- More coin skins at 1,500 to 3,000 coins: the sink that the big coin packs need.

### G. Later, once daily players are high enough — phase 3
- **Golden Needle Pass** (monthly, ~$4.99): free + paid reward tracks for earning stars. Needs monthly
  events or new worlds.
- **VIP subscription** (weekly/monthly): No Ads + daily coins + a daily free booster. Play's subscription
  rules are strict; only after the one-time products are proven.

---

## 2. Purchase triggers

| Trigger | In Tug & Spool |
|---|---|
| Visible value | Crossed-out "Value: $12" beside "$1.99", "+33% BONUS" tags |
| Scarcity | 48 h Starter Pack timer, Jar that fills and stops |
| Annoyance, then relief | After an interstitial closes: toast "Tired of ads? Remove them forever" (max once every few sessions) |
| Near miss | Fail screen "So close! 4 ropes left." |
| Exclusives | Premium-tagged skins in the shop |
| Watching earnings grow | Jar fills after every win |
| Teasing | Locked "Premium" row in the Spool Shop (like the locked home buttons) |
| Price anchoring | Cheap option always next to a big "Most popular" one |

**Fair-play rules:** no paid popup during gameplay; max one paid offer popup per session (shop not counted);
payers see fewer offers and never the Starter Pack again; honest prices and real timers (Play policy);
if the Lucky Spin ever costs money, show the odds.

---

## 3. Where offers appear

| Place | Offer |
|---|---|
| Home | "No Ads" button (from level 6), Starter Pack badge + timer, Jar icon |
| Coin pill "+" | Full shop |
| After an interstitial | No Ads toast |
| Fail screen | Continue pack (only when short of coins) |
| HARD / SUPER HARD start | Hard Level Kit |
| Win screen | Jar fill animation |
| Spool Shop | Premium skins |
| Settings | Remove Ads + **Restore Purchases** (required by Play) |

---

## 4. Decide / prepare before building
- **Android app only.** Portals (Poki, CrazyGames, Playgama) mostly forbid IAP: hide the shop there, like
  `no-rewarded` hides ad buttons.
- **Cloud save becomes urgent:** No Ads restores through Play, bought coins do not.
- **Every price and amount in Remote Config** (`game` section, `remoteTuning.js`) for price tests without a build.
- **Interstitial pacing:** none today (helps No Ads sales, may hurt retention). A/B test e.g. every 2nd level.
- **Analytics:** offer_shown / offer_tapped / purchase per offer, to see which trigger sells.
- **Store setup:** Play merchant account, products in Play Console, Data safety update.
- Billing library: a Capacitor plugin (e.g. RevenueCat or cordova-plugin-purchase), ideally as an HSCore
  plugin like the ad networks (never edit `HSCore/` from this repo).

---

## 5. Rollout
1. **Phase 1:** Remove Ads (+ bundle), Starter Pack, Coin Shop up to $9.99, fail-screen Continue pack,
   Restore Purchases.
2. **Phase 2:** Button Jar, premium skins + more coin skins, then the $19.99 / $49.99 packs.
3. **Phase 3:** Pass and subscription, once events / new worlds come regularly.

Phase 1 alone should bring most of the IAP revenue for a game this size.
