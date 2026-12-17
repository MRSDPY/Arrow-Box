# Play Console in-app products — Tug & Spool

Monetize with Play > Products > **One-time products** > Create one-time product. One per row below.
Ids must match `hscore.config.js` `billing.products` exactly (and can never be changed or reused).
Icons: `store/play/iap/<id>.png` (512 x 512 PNG, no text; re-render with `render.ps1`).
What each item gives in the game: `assets/js/iapStore.js` + Remote Config `game.iap.*` (keep the
descriptions in step if those amounts change).

**Same for every product**
- Product tax category: **Digital app sales** (default)
- Age rating: the same as the app's own content rating (leave the default if it already shows it)
- Payment location restriction: **none**
- Availability and pricing (step 2): all countries / regions; set the price in USD, then let Play convert
  the other currencies (**Use template / Update exchange rates**). Then **Activate**.
- Consumable or not: Play does not ask; the game decides (coins are consumed, the other three are kept).

---

### 1. Remove Ads
| Field | Value |
|---|---|
| Product ID | `remove_ads` |
| Tags | `no-ads`, `remove-ads`, `premium` |
| Name | Remove Ads |
| Description | Removes the banner and the ads between levels for good. Bonus videos stay optional, so you can still get free coins. Includes 500 coins and the exclusive Golden thread. |
| Icon | `remove_ads.png` |
| Price | **US$2.99** |

### 2. No Ads + Starter Kit
| Field | Value |
|---|---|
| Product ID | `remove_ads_bundle` |
| Tags | `no-ads`, `bundle`, `best-deal` |
| Name | No Ads + Starter Kit |
| Description | Removes the banner and the ads between levels for good, plus 1,500 coins, 5 Hints, 3 Scissors, 3 Extra Pins and the exclusive Golden and Pearl threads. |
| Icon | `remove_ads_bundle.png` |
| Price | **US$3.99** (20% under No Ads + Starter Pack bought apart; the game then shows "SAVE 20%") |

### 3. Starter Pack
| Field | Value |
|---|---|
| Product ID | `starter_pack` |
| Tags | `starter`, `bundle`, `new-player` |
| Name | Starter Pack |
| Description | A one-time pack for new players: 1,000 coins, 5 Hints, 3 Scissors, 3 Extra Pins and the exclusive Pearl thread. It can only be bought once. |
| Icon | `starter_pack.png` |
| Price | **US$1.99** |

### 4. 300 Coins
| Field | Value |
|---|---|
| Product ID | `coins_300` |
| Tags | `coins`, `currency` |
| Name | 300 Coins |
| Description | A pouch of 300 coins to spend on boosters, continues and new thread and holder looks in Tug & Spool. |
| Icon | `coins_300.png` |
| Price | **US$0.99** |

### 5. 1,000 Coins
| Field | Value |
|---|---|
| Product ID | `coins_1000` |
| Tags | `coins`, `currency` |
| Name | 1,000 Coins |
| Description | A stack of 1,000 coins, 10% bonus included. Spend them on boosters, continues and new thread and holder looks in Tug & Spool. |
| Icon | `coins_1000.png` |
| Price | **US$2.99** |

### 6. 1,800 Coins
| Field | Value |
|---|---|
| Product ID | `coins_1800` |
| Tags | `coins`, `currency` |
| Name | 1,800 Coins |
| Description | A pile of 1,800 coins, 20% bonus included. Spend them on boosters, continues and new thread and holder looks in Tug & Spool. |
| Icon | `coins_1800.png` |
| Price | **US$4.99** |

### 7. 4,000 Coins
| Field | Value |
|---|---|
| Product ID | `coins_4000` |
| Tags | `coins`, `currency`, `most-popular` |
| Name | 4,000 Coins |
| Description | A chest of 4,000 coins, 33% bonus included: our most popular pack. Spend them on boosters, continues and new thread and holder looks in Tug & Spool. |
| Icon | `coins_4000.png` |
| Price | **US$9.99** |

---

Field limits seen in Play Console: Product ID 1-139 chars (lowercase letters, numbers, `_` and `.`, starts with a
letter or number); tags lowercase letters / numbers / hyphens, up to 20 characters; Name up to 55; Description
up to 200 (80+ recommended so it can be shown everywhere).
