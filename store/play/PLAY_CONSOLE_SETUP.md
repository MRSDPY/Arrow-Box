# Google Play Console setup: Tug & Spool (checklist)

Everything Play Console asks for, in the order you meet it, with the answer for this game.
Written 2026-12-04. Google changes rules often: re-check anything marked (check).

---

## 0. Before you start

- [ ] **Developer account** ($25 one-time) in the name you want shown: developer name **Hit Square**.
  - Personal account: identity check (ID + address).
  - Organization account: needs a **D-U-N-S number** (free, can take up to ~30 days).
- [ ] **New personal accounts** (created after 13 Nov 2023) must run a **closed test with at least 12 testers,
  opted in for 14 days in a row**, before you can apply for production. Start this early (step 8).
  Organization accounts skip this.
- [ ] A **website** for Hit Square (even one simple page). You need it for the privacy policy and for
  `app-ads.txt` (AdMob, step 7).
- [ ] A **support email** that you check (shown on the store page).

---

## 1. Create the app

| Field | Answer |
|---|---|
| App name | `Tug & Spool: Rope Arrow Puzzle` (30/30 characters) |
| Default language | English (United States) (en-US) |
| App or game | **Game** |
| Free or paid | **Free** (you can never switch a free app to paid later) |
| Declarations | Accept Developer Program Policies, Play App Signing terms, US export laws |

---

## 2. Main store listing (Grow → Store presence → Main store listing)

| Field | Limit | Use |
|---|---|---|
| App name | 30 | `Tug & Spool: Rope Arrow Puzzle` |
| Short description | 80 | `Arrow puzzle with ropes: tap, untangle, wind every thread and reveal the art!` |
| Full description | 4,000 | the text in `ASO_RESEARCH.md` §15 (check the level count says 90) |
| App icon | 512×512 PNG | `store/icon/play-store-512.png` |
| Feature graphic | 1024×500 | `store/play/feature-graphic.png` |
| Phone screenshots | 2–8 | `store/play/screenshots/01…08-*.png`, in that order |
| Video (optional) | YouTube URL | none yet; a 15–30 s gameplay clip helps installs |
| 7" / 10" tablet screenshots (optional) | | not made yet; needed to show as "designed for tablets" |

---

## 3. Store settings (Grow → Store presence → Store settings)

| Field | Answer |
|---|---|
| App category | Game → **Puzzle** |
| Tags (up to 5) | pick from Google's list, e.g. Puzzle, Logic, Casual, Offline, Stylized (check what is offered) |
| Email | your support email (required) |
| Phone | optional (leave empty if you don't want it public) |
| Website | Hit Square website |
| External marketing | on (lets Google promote the app outside Play) |

---

## 4. App content (Policy → App content): all required before release

### 4.1 Privacy policy
- [ ] **Required** (the app shows ads and AdMob uses the advertising ID). Host it on your website, paste the URL.
- It must say: you show ads through **Google AdMob**; AdMob may collect the advertising ID, device and usage
  data and approximate location to show and measure ads (link to Google's policy); the game uses **Firebase
  Analytics** (anonymous gameplay events: levels, coins, boosters) and **Firebase Crashlytics** (crash
  reports), only after the player's consent where GDPR applies and never for players under 13 / unverified
  minors; the game saves progress **only on the device** (no account, no own server); how to change consent
  (Settings > Privacy: Privacy settings, Share usage data) and **delete data** (Settings > Privacy > Delete my
  data, plus a contact e-mail); data retention; how to contact you; children's section (see 4.5).
- The in-game Terms popup links to `https://hitsquare.studio/terms-of-use/` and
  `https://hitsquare.studio/privacy-policy/` (`hscore.config.js` `privacy`).

### 4.2 Ads
- [ ] **Yes, my app contains ads.** (Shows the "Contains ads" label.)

### 4.3 App access
- [ ] **All functionality is available without special access** (no login).

### 4.4 Content rating (IARC questionnaire)
- Category: **Game** (puzzle). Answer **No** to violence, fear, sexuality, language, drugs, gambling.
- Users interact / share content: **No**. Shares location: **No**. Digital purchases: **No** (no in-app purchases yet).
- The Lucky Spin pays only in-game coins and boosters with no real money, so it is not gambling.
- Expected result: **Everyone / PEGI 3** (or similar).

### 4.5 Target audience and content
- [ ] Choose the age groups the game is **made for**. Recommended: **13+ only** (13–15, 16–17, 18+).
- If you include **under 13**, the app falls under the **Families policy**: you must use Families-certified
  ad settings (AdMob child-directed / non-personalised ads), and the code has to set that. Today the AdMob
  setup does **not** do this, so only include under-13 after that change.
- "Could the app appeal to children?" Answer honestly. The art is cute and colourful, so Google may ask more
  questions or review it as appealing to kids.

### 4.6 Data safety form
Based on what this build does (2026-12-05): no account and no own server; the save is on the device. SDKs
that collect data: **Google AdMob**, **Firebase Analytics** and **Firebase Crashlytics**. Check Google's
current "AdMob data disclosure" and Firebase "Data disclosure" pages and copy what they list. Usually:

| Data type | Collected | Shared | Why |
|---|---|---|---|
| Device or other IDs (advertising ID) | Yes | Yes (Google AdMob) | Advertising, analytics, fraud prevention |
| User IDs (install ID, since 1.0.5 "Contact us"; also Email address if support emails are kept) | Yes | No | Analytics, app functionality |
| App activity: app interactions | Yes | Yes | Advertising, analytics |
| App info & performance: crash logs, diagnostics | Yes | Yes | Analytics, fraud prevention |
| Approximate location (from IP) | Yes | Yes | Advertising |

- Data encrypted in transit: **Yes** (AdMob and Firebase use HTTPS).
- Users can ask for data to be deleted: **Yes**: Settings > Privacy > **Delete my data** (erases the save,
  consent and the analytics ID on the device; data already sent is removed by Firebase's retention setting
  or on request).
- Is collecting data required or optional? Ads: required. Analytics + crash reports: **optional** (Settings >
  Privacy > Share usage data; asked first where GDPR applies).

### 4.7 Advertising ID
- [ ] **Yes**, the app uses the advertising ID, for **Advertising or marketing** (AdMob). The AdMob SDK adds
  the `AD_ID` permission to the build by itself.

### 4.8 Other declarations
- Government app: **No**. Financial features: **None**. Health: **No**. News app: **No**.
  Data deletion for accounts: **not applicable** (no accounts).

---

## 5. Pricing and distribution
- [ ] Price: **Free**. Countries: **all** (or pick). Devices: phones + tablets (Chromebook optional).
- Contains ads: already declared in 4.2.

---

## 6. Monetization
- No in-app products yet: nothing to set up under Monetize → Products.

---

## 7. AdMob (separate site: admob.google.com): do before the first real release
- [ ] Create the app in AdMob (Android, "not published yet"). Later, link it to the Play listing.
- [ ] Create **3 ad units**: Rewarded, Interstitial, Banner.
- [ ] Put the real IDs in `hscore.config.js` → `ads.admob` (`rewardedIdAndroid`, `interstitialIdAndroid`,
  `bannerIdAndroid`) and set **`testing: false`**.
- [ ] Replace the **test App ID** in `android/app/src/main/AndroidManifest.xml`
  (`com.google.android.gms.ads.APPLICATION_ID`) with your AdMob App ID.
- [ ] Put **`app-ads.txt`** at the root of your website (AdMob gives you the line), and put the website in
  Store settings (step 3).
- [ ] Add your own phone as a **test device** in AdMob, and never tap your own live ads.
- [ ] **Privacy & messaging**: create and **publish** the **European regulations** (GDPR) message for the
  app (privacy policy URL required), and the **US state regulations** message. Without a published message
  Google's consent form never shows. Test it with a VPN to an EU country after clearing the app's data.

Status 2026-12-05: app created, real App ID in the manifest, 3 real ad units, `testing: false`, owner's
phone added as a test device. Consent messages and `app-ads.txt`: still to do.

---

## 8. Release
**RULE (owner, 2026-12-23): when the owner asks for a version bump and release build, always make all three files: the AAB, the
APK and the native debug symbols zip (step 4).** The build deletes the old zip, so make it again after every build.

**Making a release build (what is done for every upload):**
1. Raise `versionCode` by 1 in `hscore.config.js` (Play refuses a version code it already has) and `version` for a release
   with new features or fixes (1.0.3 -> 1.0.4); the same `version` in `package.json` + `package-lock.json`.
2. `HSCore\tools\android.cmd bundleRelease assembleRelease` (setup + web build + `cap sync` + Gradle, about 1 minute; signs with the
   upload key through `android/keystore.properties`) ->
   `android/app/build/outputs/bundle/release/app-release.aab` (Play) and `android/app/build/outputs/apk/release/app-release.apk` (phone).
3. Check it: `"S:\Android Studio\jbr\bin\jarsigner.exe" -verify <aab>` says "jar verified", and
   `android/app/build.gradle` shows the new `versionCode`.
4. **Always:** the debug symbols zip (clears Play's "native code without debug symbols" warning). From the project folder:
   ```powershell
   python tools/makeDebugSymbols.py
   ```
   -> `android/app/build/outputs/native-debug-symbols/release/native-debug-symbols.zip` (`<abi>/<file>.so` for arm64-v8a, armeabi-v7a,
   x86, x86_64); it also checks that every library is the same as in the AAB. Upload it on the release (App bundle explorer > Downloads). They are Google's own stripped libraries, so it only removes
   the warning.
5. Upload to Internal testing, install from the testing link (not sideloaded: Play Age Signals and the
   consent form need a Play install).

- [x] **Signing key**: create an upload keystore once and back it up in two safe places. If you lose it, you
  cannot update the app without asking Google to reset it. Enrol in **Play App Signing** (default).
  Done 2026-12-05: `S:\Play Store Realease\Tug & Spool Rope Arrow Puzzle\KeyStore\tugspool-upload.jks`
  (alias `upload`). The build reads it through `android/keystore.properties` (git-ignored; holds the passwords).
- [x] **Before production**: take the DBG panel out of the build (done in version code 6) (`hscore.config.js`: put
  `assets/js/debugMenu.js` back in `build.dropScripts`, remove it from `build.copy`) and raise `versionCode`.
- [ ] Set `versionCode` / `version` in `hscore.config.js`, run `node HSCore/tools/setup.js`, build the web
  bundle, `npx cap sync android`, then `HSCore\tools\android.cmd bundleRelease` → upload the **.aab**.
- [ ] Target API: the project targets **API 36** (Android 16), which is what new apps need in 2026. (check)
- [ ] **Internal testing** first (you + friends, instant).
- [ ] **Closed testing** with **12+ testers for 14 days** (new personal accounts). Use a Google Group or an
  email list. Testers must opt in through the link and keep the app installed.
- [ ] Apply for **production access** (answers about your test), then **Production** release, ideally a
  staged rollout (for example 20% first).
- [ ] Read the **Pre-launch report** (crashes, screenshots on real devices) before each rollout.
- [ ] Release notes ("What's new"): short, with feature words, e.g. "New: Lucky Spin and Video Chest!"

---

## 9. After launch
- Run **Store listing experiments** (icon, first screenshots), check **Android vitals** (crashes, ANRs),
  reply to reviews, and add a rating prompt + analytics (see the organic-traffic notes in chat / ASO doc).
