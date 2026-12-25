# Firebase Analytics setup — Tug & Spool

Console steps for the events and user properties the game sends (written 2026-12-17). Firebase project:
`tug-and-spool---arrow`. Event names show up by themselves; **parameters and user properties only show in
reports after they are registered**, and only from that day on, so do step 1 before the release.

## 1. Custom definitions (Analytics > Admin > Custom definitions)

**User-scoped** (Create custom dimension > Scope: User):

| Dimension name | User property |
|---|---|
| Max level | `max_level` |
| Is payer | `is_payer` |
| Has No Ads | `has_no_ads` |
| Video watcher | `video_watcher` |
| Coin balance | `coin_balance` |

**Event-scoped** (Scope: Event), the parameters worth reporting on:

| Parameter | Sent with |
|---|---|
| `attempt` | level_start, level_end, level_N_completed / _failed, fail_choice |
| `first_try` | level_end, level_N_completed |
| `level_name` | level_start, level_end |
| `level` | fail_choice, insufficient_coins, app_leave, level_start, level_end, iap_* |
| `reason` | level_end (fail), level_N_failed, fail_choice |
| `choice` | fail_choice |
| `item` | insufficient_coins |
| `screen`, `status`, `popup`, `ad` | app_leave (from 1.0.5; **not registered yet**) |
| `install_id` | contact_support (optional; the same id is the user id, so Crashlytics and BigQuery find a player without it) |
| `product`, `offer`, `from` | iap_offer_shown, iap_offer_tapped, iap_purchase |
| `placement` | rewarded_ad, interstitial_ad |
| `stars` | level_end, level_N_completed |

Numbers you want to average (e.g. `seconds`, `moves`, `price`, `coins`) can be added as **custom metrics**
(same page, Custom metrics tab).

Limits: 25 user-scoped and 50 event-scoped dimensions per property.

## 2. Data retention (Analytics > Admin > Data collection and modification > Data retention)

Set **Event data retention to 14 months** (default is 2). Explorations and funnels only see data inside this window.

## 3. Link AdMob (ad revenue in Firebase)

AdMob > Apps > Tug & Spool > App settings > **Link to Firebase**. Then `ad_impression` carries revenue and Firebase
shows ad revenue per user (ARPU, lifetime value).

## 4. Link Google Play (purchase revenue)

Firebase > Project settings > Integrations > **Google Play** > Link. Play purchases then arrive as `in_app_purchase`
with revenue, next to the game's own `iap_purchase`.

## 5. Key events (Analytics > Admin > Events)

`level_5_completed` is marked (2026-12-24, imported into Google Ads as Secondary). Still to mark: `iap_purchase`, `level_10_completed` (an engaged player), optionally `level_30_completed`.
Google Ads campaigns can then optimize for players who reach them.

## 6. Reports to build (Analytics > Explore)

- **Level funnel**: Funnel exploration, steps `level_1_completed` > `level_5_completed` > `level_10_completed` > ...
  shows where players stop.
- **Hard levels**: Free form, rows = event name (filter `level_.*_failed`), values = event count; compare with the
  `_completed` count and `attempt` per level.
- **Fail screen**: `fail_choice` by `choice` and `level`.
- **Where players leave**: `app_leave` by `screen` / `popup` / `level` (leave out `ad` = yes). It was called
  `app_background` before 1.0.5, a name Firebase reserves, so there is no older data.
- **Shop timing**: `insufficient_coins` by `item`, then `iap_offer_shown` > `iap_offer_tapped` > `iap_purchase`.
- Any of these split by the user properties (payers vs free players, video watchers).

## 7. Audiences + A/B tests (optional, later)

Analytics > Admin > Audiences, e.g. "non-payers past level 20", "heavy video watchers". Use them in Remote Config
conditions or Firebase A/B Testing on `game.iap.*`, `game.ads.*`, `interstitial` values.

## 8. Check it works (DebugView)

With the phone on USB:
```
adb shell setprop debug.firebase.analytics.app com.hitsquare.tugspool
```
Open the app, then Firebase > Analytics > DebugView: events and user properties appear within seconds. Turn it off:
```
adb shell setprop debug.firebase.analytics.app .none.
```
