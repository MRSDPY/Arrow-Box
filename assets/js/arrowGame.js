// Core Game Controller for Arrow Box Puzzle (Arrow Puzzle + Screw Box Twist)
(function (global) {
  'use strict';

  const STORAGE_KEY = 'arrow_box_puzzle_save_v1';
  const RAINBOW = 'rainbow'; // wildcard rope color (see colorNeed / ArrowSolver)

  // Boosters unlock as the player progresses; each unlock comes with free charges.
  // With no charges left a booster can be bought with coins.
  const BOOSTERS = {
    hint: { unlock: 1, price: 25, free: 3, icon: '💡', name: 'Hint', text: 'Shows a rope you can pull now.', tip: 'Stuck? Tap it to see a thread you can pull' },
    cut: { unlock: 6, price: 50, free: 2, icon: '✂️', name: 'Scissors', text: 'Cuts any rope free, even a blocked one.', tip: 'Tap it, then tap any blocked thread' },
    spool: { unlock: 4, price: 70, free: 2, icon: '🧵', name: '+1 Pin', text: 'Adds one more pin to the dock, so one more rope can wait there.', tip: 'Pins almost full? Tap it for one more pin' },
    reveal: { unlock: 12, price: 35, free: 2, icon: '👁️', name: 'Reveal', text: 'Shows the color of every "?" rope.', tip: 'Tap it to see the color of every "?" thread' },
    magnet: { unlock: 41, price: 90, free: 2, icon: '🧲', name: 'Magnet', text: 'Fills the first holder with ropes of its color. It can take blocked ropes too.', tip: 'Tap it to fill a holder in one go' },
    shuffle: { unlock: 71, price: 80, free: 2, icon: '🔀', name: 'Shuffle', text: 'Mixes up the colors of the ropes on the board. You can always still win after it.', tip: 'Tap it to mix up the thread colors' }
  };
  // Booster unlock / price / free charges, the hearts level, start coins, continue price and the level
  // reward can come from Remote Config (assets/js/remoteTuning.js, defaults there = the values above);
  // applyTuning() writes them into BOOSTERS.
  // Hearts: from the hearts level (Tuning unlocks.hearts, 8) on, tapping a blocked rope costs a heart.
  const MAX_HEARTS = 3;
  const MAX_EXTRA_SPOOLS = 3;
  const T = (path, fb) => (global.Tuning ? global.Tuning.get(path) : fb);
  const heartLevel = () => T('unlocks.hearts', 8);
  const startCoins = () => T('economy.startCoins', 100);
  const continuePrice = (n) => T('economy.continuePrice', 60) + n * T('economy.continueStep', 30);
  function levelReward(level) {
    return Math.round((10 + Math.floor(level / 3) * 2) * T('economy.levelRewardMult', 1));
  }
  // Album / daily gift / skin shop / holder skins: once a player reached a feature it stays open, even if
  // Remote Config raises its level later (save.seen['unl_' + name]).
  const STICKY = ['album', 'goldAlbum', 'daily', 'skins', 'holders', 'room'];

  class ArrowBoxGame {
    constructor() {
      this.canvas = document.getElementById('gameCanvas');
      this.renderer = new global.ArrowRenderer(this.canvas);
      this.sound = new global.AudioEngine();

      this.save = this.loadSave();
      this.migrateUnlocks();
      this.applyTuning();
      this.sound.sfxEnabled = this.save.sfx;
      this.sound.musicEnabled = this.save.music;

      this.state = null;
      this.lastTime = performance.now();
      this.running = false;

      this.fx = global.FxParticles ? global.FxParticles.create(700, 24) : null;
      if (global.UiFx) {
        global.UiFx.init(document.getElementById('fxTop'), document.getElementById('fxBack'));
        // glints are drawn inside the home props canvas (one full-screen layer less); own canvas only
        // when the props scene is missing
        this.homeAmbient = global.HomeProps && global.UiFx.ambientInto
          ? global.UiFx.ambientInto()
          : global.UiFx.ambient(document.getElementById('homeAmbient'));
      }
      this.sky = global.SkyShader ? global.SkyShader.create(document.getElementById('skyBg')) : null;
      if (this.sky) this.sky.start();
      const glints = this.homeAmbient && this.homeAmbient.draw ? this.homeAmbient : null;
      this.homeProps = global.HomeProps ? global.HomeProps.create(document.getElementById('homeProps'), glints ? (ctx, dt, w, h) => glints.draw(ctx, dt, w, h) : null) : null;
      if (glints) document.getElementById('homeAmbient').style.display = 'none';
      this.levelMap = global.LevelMap ? new global.LevelMap(this) : null;
      this.splitTitle();
      this.boosterInfo = BOOSTERS;
      // in-game tips: level 1 walk-through, first rope on a pin, new boosters, "Stuck? Try a Hint" (coach.js)
      this.coach = global.GameCoach ? new global.GameCoach(document.getElementById('screenGame')) : null;
      this.boosterTips = [];
      this.platform = global.Platform || null;
      // Optional adapter calls (haptics, analytics, crash reports) must never break gameplay: if a
      // platform.js without them is loaded (an old cached copy in a dev browser), they become no-ops.
      // Without this, a tap marked the rope as removed and then threw before its flight started.
      if (this.platform) {
        ['haptic', 'setHaptics', 'track', 'levelStart', 'levelEnd', 'earnCoins', 'spendCoins', 'screen',
          'tutorialBegin', 'tutorialComplete', 'reportError'].forEach((k) => {
          if (typeof this.platform[k] !== 'function') this.platform[k] = () => {};
        });
        this.platform.setHaptics(this.save.haptics !== false);
      }
      this.adRewards = global.AdRewards ? new global.AdRewards(this) : null;
      // in-app purchases (assets/js/iapStore.js, HSCore.Billing): hidden where there is no store
      this.iap = global.IapStore ? new global.IapStore(this) : null;
      // "NEW!" popups + pointing hand for home features, win-screen reminder (homeGuide.js)
      this.guide = global.HomeGuide ? new global.HomeGuide(this) : null;
      // Sewing Room screen: furniture for coins (sewingRoom.js, art in sewingRoomArt.js)
      this.room = global.SewingRoom && global.RoomArt ? new global.SewingRoom(this) : null;
      // Android back button: closes popups / pauses / goes home, and on the home screen asks "Leave the game?"
      if (global.ExitPopup) global.ExitPopup.init(this);
      this.bindUI();
      this.bindRemoteUI();
      this.bindInput();
      this.bindButtonFx();
      this.watchPopups();
      this.updateSettingsUI();
      this.showScreen('home');

      // Preload levels.json & levelOrder.json; the home card's mystery picture needs them, and the
      // first refreshHomeCard() above ran before this promise existed (blank picture on launch)
      this.levelsReady = global.ArrowLevels.load();
      this.levelsReady.then(() => {
        if (document.getElementById('screenHome').classList.contains('active')) this.refreshHomeCard();
      });

      // Re-layout on any size / orientation change (window resize, rotation, portal iframe resize)
      const relayout = () => {
        if (this.state) this.renderer.resize();
      };
      window.addEventListener('gameviewport', relayout);
      window.addEventListener('gameviewport', () => this.syncDeskBackdrop());
      window.addEventListener('resize', relayout);
      if (global.ResizeObserver) new ResizeObserver(relayout).observe(document.querySelector('.canvas-wrap'));

      // Pause + mute while the tab/app is hidden (required by portals, saves battery on mobile)
      document.addEventListener('visibilitychange', () => {
        this.hidden = document.hidden;
        if (this.hidden) this.trackBackground();
        this.sound.setMuted(this.hidden || this.adMuted);
        if (!this.hidden) this.lastTime = performance.now();
      });

      // Portal / store SDKs and ads (HSCore via assets/js/platform.js)
      if (this.platform) {
        this.platform.onMute((m) => {
          this.adMuted = m;
          this.sound.setMuted(m || this.hidden);
          this.setBackdropsRunning(!m);
        });
        this.platform.init()
          .then(() => {
            if (this.adRewards) this.adRewards.refresh();
            this.updateBoosterUI();
            this.syncBanner();
          })
          .then(() => this.levelsReady)
          .then(() => this.platform.loadingFinished());
      }

      window.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && this.state && document.getElementById('screenGame').classList.contains('active')) {
          const modal = document.getElementById('modalSettings');
          if (modal.classList.contains('open')) document.getElementById('btnResume').click();
          else if (this.state.status === 'playing') document.getElementById('btnSettings').click();
        }
      });

      this.fpsCap = !!(global.matchMedia && global.matchMedia('(pointer: coarse)').matches);
      if (global.Quality) global.Quality.onChange(() => { if (this.state) this.renderer.resize(); });
      this.loop = this.loop.bind(this);
      requestAnimationFrame(this.loop);
    }

    // ---------------------------------------------------------------- Remote Config (remoteTuning.js)
    // Players who already had a feature under the built-in levels keep it, whatever the remote levels
    // say later (once, on the first launch of a version with Remote Config).
    migrateUnlocks() {
      const seen = this.save.seen;
      if (seen.unl_v1) return;
      const D = global.Tuning ? global.Tuning.DEFAULTS.unlocks : null;
      if (D) STICKY.forEach((n) => { if (this.save.level >= D[n]) seen['unl_' + n] = true; });
      seen.unl_v1 = true;
    }

    // Album / daily gift / skin shop / holder skins / gold album: open from Tuning unlocks.<name>, and open
    // for good once reached (a raised remote level never takes a feature away).
    featureUnlocked(name) {
      const key = 'unl_' + name;
      if (this.save.seen[key]) return true;
      if (this.save.level >= T('unlocks.' + name, 1)) { this.save.seen[key] = true; return true; }
      return false;
    }

    // Booster unlock / price / free charges into BOOSTERS, and whole features on / off.
    applyTuning() {
      Object.keys(BOOSTERS).forEach((k) => {
        ['unlock', 'price', 'free'].forEach((f) => { BOOSTERS[k][f] = T('boosters.' + k + '.' + f, BOOSTERS[k][f]); });
      });
      ['luckySpin', 'freeCoins'].forEach((f) => document.body.classList.toggle('rc-no-' + f, T('features.' + f, true) === false));
    }

    bindRemoteUI() {
      const $ = (id) => document.getElementById(id);
      $('btnOfflineRetry').addEventListener('click', () => { this.sound.play('button'); this.retryOffline(); });
      $('btnOfflineClose').addEventListener('click', () => { this.sound.play('button'); this.closeOffline(); });
      // back online while the popup is up: carry on by itself
      global.addEventListener('online', () => { if ($('modalOffline').classList.contains('open')) this.retryOffline(); });
      $('btnUpdateNow').addEventListener('click', () => {
        this.sound.play('button');
        const url = 'https://play.google.com/store/apps/details?id=' + encodeURIComponent((global.HSCore && global.HSCore.config.appId) || 'com.hitsquare.tugspool');
        if (this.platform) this.platform.track('update_prompt', { action: 'update', force: !!this.updateForce });
        const P = global.HSCore && global.HSCore.Privacy;
        if (P && P.openUrl) P.openUrl(url); else global.open(url, '_blank');
        if (!this.updateForce) $('modalUpdate').classList.remove('open');
      });
      $('btnUpdateLater').addEventListener('click', () => {
        this.sound.play('button');
        if (this.platform) this.platform.track('update_prompt', { action: 'later', force: false });
        $('modalUpdate').classList.remove('open');
      });
      if (global.Tuning) global.Tuning.onChange(() => this.onTuningChanged());
    }

    // New remote values while the game runs (fetch finished after boot, or a live update in dev builds).
    onTuningChanged() {
      this.applyTuning();
      this.updateBoosterUI();
      this.syncBanner();
      if (this.screen === 'home') {
        if (this.daily) this.daily.onHome();
        if (this.skins) this.skins.onHome();
        if (this.album) this.album.onHome();
        if (this.adRewards) this.adRewards.refresh();
        if (this.room) this.room.onHome();
      }
      this.checkUpdate();
    }

    // Offline play (Tuning offline.maxLevel: negative = every level, 0 = none): Android app, and dev
    // builds to test it. Web portals need the internet to load anyway.
    offlineGateOn() {
      const P = global.HSCore && global.HSCore.Platform;
      return !!P && (P.name === 'android' || !P.release);
    }
    isOffline() { return typeof navigator !== 'undefined' && navigator.onLine === false; }

    // true = the level may start now. Otherwise the "No internet" popup opens; retry() runs once online.
    canStartLevel(level, retry) {
      if (!this.offlineGateOn() || !this.isOffline()) return true;
      const max = T('offline.maxLevel', -1);
      if (max < 0 || level <= max) return true;
      this.offlineRetry = retry || null;
      const t = document.getElementById('offlineText');
      t.textContent = max > 0
        ? 'Levels 1 to ' + max + ' work offline. Connect to the internet to play level ' + level + '.'
        : 'Connect to the internet to play.';
      document.getElementById('modalOffline').classList.add('open');
      this.sound.play('popup');
      if (this.platform) this.platform.track('offline_blocked', { level, max_level: max });
      return false;
    }

    retryOffline() {
      if (this.isOffline()) {
        const card = document.querySelector('#modalOffline .modal-card');
        card.classList.remove('shake'); void card.offsetWidth; card.classList.add('shake');
        return;
      }
      const fn = this.offlineRetry;
      this.closeOffline();
      if (fn) fn();
    }

    closeOffline() {
      this.offlineRetry = null;
      document.getElementById('modalOffline').classList.remove('open');
    }

    // Update prompt (Tuning update.minVersionCode / force): Android app (and dev builds), never over a level.
    checkUpdate() {
      const HS = global.HSCore;
      if (!HS || !HS.Platform || !(HS.Platform.name === 'android' || !HS.Platform.release)) return;
      const cur = HS.config.versionCode | 0;
      const min = T('update.minVersionCode', 0);
      if (!(cur > 0 && min > cur)) return;
      if (this.screen === 'game') { this.updatePending = true; return; }
      this.updatePending = false;
      this.updateForce = T('update.force', false);
      const m = document.getElementById('modalUpdate');
      document.getElementById('btnUpdateLater').style.display = this.updateForce ? 'none' : '';
      if (m.classList.contains('open') || (this.updateShown && !this.updateForce)) return;
      this.updateShown = true;
      m.classList.add('open');
      this.sound.play('popup');
      if (this.platform) this.platform.track('update_prompt', { action: 'shown', force: this.updateForce, min_version: min });
    }

    loadSave() {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          return {
            level: Math.max(1, parsed.level | 0),
            sfx: parsed.sfx !== false,
            music: parsed.music !== false,
            haptics: parsed.haptics !== false,
            coins: typeof parsed.coins === 'number' ? parsed.coins : startCoins(),
            boosters: Object.assign({ hint: 0, cut: 0, spool: 0, reveal: 0, magnet: 0, shuffle: 0 }, parsed.boosters || {}),
            seen: Object.assign({}, parsed.seen || {}),
            stars: Object.assign({}, parsed.stars || {}),
            album: parsed.album && typeof parsed.album === 'object' ? { pages: Object.assign({}, parsed.album.pages || {}), gold: parsed.album.gold | 0 } : null,
            daily: parsed.daily && typeof parsed.daily === 'object' ? { day: (parsed.daily.day | 0) % 7, last: parsed.daily.last || null } : null,
            // today's free Lucky Spin + Video Chest progress (adRewards.js); without this a restart gave a new free spin
            ads: parsed.ads && typeof parsed.ads === 'object' && typeof parsed.ads.day === 'string'
              ? { day: parsed.ads.day, watched: parsed.ads.watched | 0, chest: !!parsed.ads.chest, spin: !!parsed.ads.spin } : null,
            skins: parsed.skins && Array.isArray(parsed.skins.owned)
              ? {
                owned: Array.from(new Set(['classic'].concat(parsed.skins.owned))), equip: parsed.skins.equip || 'classic',
                holderOwned: Array.from(new Set(['classic'].concat(parsed.skins.holderOwned || []))), holder: parsed.skins.holder || 'classic'
              } : null,
            // Sewing Room (sewingRoom.js): items owned (with their colors), color in use, finished rooms
            room: parsed.room && typeof parsed.room === 'object'
              ? { own: Object.assign({}, parsed.room.own), use: Object.assign({}, parsed.room.use), done: Object.assign({}, parsed.room.done) } : null,
            // in-app purchases (iapStore.js normalizes it): items given, Starter Pack timer, offer pacing
            iap: parsed.iap && typeof parsed.iap === 'object' ? parsed.iap : null,
            // analytics: attempts per level ({ "12": 3 }) and lifetime rewarded videos (user property video_watcher)
            tries: parsed.tries && typeof parsed.tries === 'object' ? Object.assign({}, parsed.tries) : {},
            stats: { videos: (parsed.stats && parsed.stats.videos) | 0 }
          };
        }
      } catch (e) {
        // unreadable save (storage blocked / corrupt JSON): the game starts fresh, so report it
        if (global.Platform && typeof global.Platform.reportError === 'function') global.Platform.reportError(e, 'save_load');
      }
      return { level: 1, sfx: true, music: true, haptics: true, coins: startCoins(), boosters: { hint: 0, cut: 0, spool: 0, reveal: 0, magnet: 0, shuffle: 0 }, seen: {}, stars: {} };
    }

    persistSave() {
      if (this.erasing) return; // "Delete my data" is wiping the device: never write the save back
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(this.save));
      } catch (e) {
        // storage full / blocked: progress is not saved
        if (this.platform) this.platform.reportError(e, 'save_write');
      }
    }

    bindUI() {
      const $ = (id) => document.getElementById(id);

      const play = (e) => {
        if (!this.canStartLevel(this.save.level, () => play())) return;
        this.sound.play('button');
        this.sound.startMusic();
        this.transition(() => this.startLevel(this.save.level), e, 'LEVEL ' + this.save.level);
      };
      $('btnPlay').addEventListener('click', play);
      $('btnMap').addEventListener('click', (e) => {
        this.sound.play('button');
        this.sound.startMusic();
        this.transition(() => this.openMap(), e, 'WORLD MAP');
      });
      $('btnMapBack').addEventListener('click', (e) => {
        this.sound.play('button');
        this.transition(() => this.showScreen('home'), e);
      });
      $('nextCard').addEventListener('click', play);

      $('btnHome').addEventListener('click', (e) => {
        this.sound.play('button');
        this.trackQuit('home');
        $('modalSettings').classList.remove('open');
        this.paused = false;
        this.transition(() => this.showScreen('home'), e);
      });

      $('btnRestart').addEventListener('click', (e) => {
        if (this.state && !this.canStartLevel(this.state.level, () => $('btnRestart').click())) return;
        this.sound.play('button');
        this.trackQuit('restart');
        $('modalSettings').classList.remove('open');
        this.paused = false;
        this.transition(() => this.startLevel(this.state.level), e, 'LEVEL ' + this.state.level);
      });

      document.querySelectorAll('.booster-tray .booster').forEach((el) => {
        el.addEventListener('click', () => this.onBoosterButton(el.dataset.booster));
      });

      $('btnBoosterOk').addEventListener('click', () => {
        this.sound.play('button');
        $('modalBooster').classList.remove('open');
        const btn = this.lastUnlockBtn;
        if (btn && global.UiFx) {
          const p = global.UiFx.at(btn.querySelector('.b-ring'));
          setTimeout(() => {
            global.UiFx.pop(p.x, p.y, '#FFD23F');
            this.sound.play('sparkle');
          }, 120);
        }
        if (this.unlockQueue && this.unlockQueue.length) this.showNextUnlock();
        else {
          const bannerNow = this.state && !this.state.bannerShown;
          this.showLevelBanner();
          this.showBoosterTip(bannerNow ? (this.transitioning ? 2900 : 2200) : 350);
        }
      });

      $('btnMechanicOk').addEventListener('click', () => {
        this.sound.play('button');
        this.closeMechanicIntro();
        if (this.unlockQueue && this.unlockQueue.length) this.showNextUnlock();
        else this.showLevelBanner();
      });

      $('btnContinue').addEventListener('click', () => this.continueAfterFail(false));
      $('btnContinueAd').addEventListener('click', () => {
        const s = this.state;
        if (!s || s.status !== 'lost' || !this.adRewards) return;
        this.sound.play('button');
        this.stopCountdown();
        this.adRewards.watch('continue').then((ok) => {
          if (ok) this.continueAfterFail(true);
          else if (s.status === 'lost') document.getElementById('continueWrap').classList.add('expired');
        });
      });
      $('btnWinMult').addEventListener('click', () => this.claimMultiplier());

      $('btnSettings').addEventListener('click', () => {
        this.sound.play('button');
        this.openSettings(true);
      });

      $('btnSettingsHome').addEventListener('click', () => {
        this.sound.play('button');
        this.openSettings(false);
      });

      const closeSettings = () => {
        this.sound.play('button');
        $('modalSettings').classList.remove('open');
        this.sound.setMuffled(false);
        this.paused = false;
        if (this.platform && this.state && this.state.status === 'playing' && $('screenGame').classList.contains('active')) {
          this.platform.gameplayStart();
        }
      };
      $('btnCloseSettings').addEventListener('click', closeSettings);
      $('btnResume').addEventListener('click', closeSettings);

      $('btnPrivacy').addEventListener('click', () => {
        this.sound.play('button');
        this.openPrivacy();
      });
      // Email to support with the install id (HSCore/js/support.js); without an email app HSCore shows a card
      $('btnContact').addEventListener('click', () => {
        this.sound.play('button');
        global.HSCore.Support.open();
      });
      $('btnClosePrivacy').addEventListener('click', () => {
        this.sound.play('button');
        $('modalPrivacy').classList.remove('open');
        $('modalSettings').classList.add('open'); // back to Settings
      });

      $('toggleSfx').addEventListener('change', (e) => {
        this.save.sfx = e.target.checked;
        this.sound.sfxEnabled = this.save.sfx;
        this.persistSave();
      });

      $('toggleMusic').addEventListener('change', (e) => {
        this.save.music = e.target.checked;
        this.sound.setMusicEnabled(this.save.music);
        this.persistSave();
      });

      $('toggleHaptics').addEventListener('change', (e) => {
        this.save.haptics = e.target.checked;
        if (this.platform) {
          this.platform.setHaptics(this.save.haptics);
          this.platform.haptic('bump'); // feel it right away when switched on
        }
        this.persistSave();
      });

      $('btnNextLevel').addEventListener('click', (e) => {
        this.sound.play('button');
        const next = this.state ? this.state.level + 1 : this.save.level;
        if (this.guide && this.guide.beforeNextLevel(() => $('btnNextLevel').click())) return;
        if (!this.canStartLevel(next, () => $('btnNextLevel').click())) return;
        this.transition(async () => {
          this.closeWin();
          if (this.platform) await this.platform.commercialBreak(next - 1);
          return this.startLevel(next);
        }, e, 'LEVEL ' + next);
      });

      $('btnWinHome').addEventListener('click', (e) => {
        this.sound.play('button');
        const done = this.state ? this.state.level : null;
        this.transition(async () => {
          this.closeWin();
          if (this.platform && done) await this.platform.commercialBreak(done);
          return this.openMap({ celebrate: done });
        }, e, 'WORLD MAP');
      });

      ['toggleSfx', 'toggleMusic', 'toggleHaptics'].forEach((id) => $(id).addEventListener('change', () => this.sound.play('toggle')));

      $('btnRetry').addEventListener('click', (e) => {
        if (this.state && !this.canStartLevel(this.state.level, () => $('btnRetry').click())) return;
        this.sound.play('button');
        this.stopCountdown();
        if (this.state && this.state.status === 'lost') this.trackFailChoice('retry');
        this.transition(async () => {
          $('overlayFail').classList.remove('open');
          if (this.platform) await this.platform.commercialBreak(this.state.level);
          return this.startLevel(this.state.level);
        }, e, 'LEVEL ' + this.state.level);
      });
    }

    // Circular wipe: a circle of the blue cover grows from the tap point, `fn` runs (may be async) while the
    // screen is covered, then the circle closes into the centre. Drawn in one canvas: the cover picture is
    // pre-rendered once per screen size (wipeCover) and each frame draws it clipped to a circle, a single
    // textured draw for the GPU. (The old CSS version inverse-scaled a full-screen layer inside a scaled
    // round window; at small radii phones could not raster that layer in time and showed missing tiles.)
    async transition(fn, evt, label, sub) {
      if (this.transitioning) return;
      this.transitioning = true;
      const el = document.getElementById('sceneWipe');
      const cv = document.getElementById('wipeCanvas');
      const emb = el.querySelector('.wipe-emblem');
      const shell = document.querySelector('.app-shell').getBoundingClientRect();
      const w = shell.width, h = shell.height;
      const cx = evt && evt.clientX != null ? evt.clientX - shell.left : w / 2;
      const cy = evt && evt.clientY != null ? evt.clientY - shell.top : h / 2;
      // radius that reaches the farthest corner (+ a little, for rounding and safe-area offsets)
      const R = Math.hypot(Math.max(cx, w - cx), Math.max(cy, h - cy)) + 6;
      const R2 = Math.hypot(w / 2, h / 2) + 6;
      const dpr = Math.min(2, global.devicePixelRatio || 1);
      const W = Math.round(w * dpr), H = Math.round(h * dpr);
      if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
      const ctx = cv.getContext('2d');
      const cover = this.wipeCover(w, h, dpr);
      const bez = (p1x, p1y, p2x, p2y) => (x) => {
        // cubic-bezier easing (same curve as before)
        let t = x;
        for (let i = 0; i < 8; i++) {
          const cxv = 3 * p1x * t * (1 - t) * (1 - t) + 3 * p2x * t * t * (1 - t) + t * t * t - x;
          const d = 3 * p1x * (1 - t) * (1 - 3 * t) + 3 * p2x * t * (2 - 3 * t) + 3 * t * t;
          if (Math.abs(d) < 1e-6) break;
          t = Math.min(1, Math.max(0, t - cxv / d));
        }
        return 3 * p1y * t * (1 - t) * (1 - t) + 3 * p2y * t * t * (1 - t) + t * t * t;
      };
      const ease = bez(0.65, 0, 0.35, 1);
      const draw = (x, y, r) => {
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, W, H);
        if (r < 0.5) return;
        ctx.save();
        ctx.beginPath();
        ctx.arc(x * dpr, y * dpr, r * dpr, 0, Math.PI * 2);
        ctx.clip();
        ctx.drawImage(cover, 0, 0);
        ctx.restore();
      };
      // the spool + label in the middle show once the circle covers the centre of the screen
      const EMB = 150;
      const play = (x, y, r0, r1, duration) => new Promise((resolve) => {
        const t0 = performance.now();
        const reach = Math.hypot(x - w / 2, y - h / 2) + EMB;
        const step = (now) => {
          const k = Math.min(1, (now - t0) / duration);
          const r = r0 + (r1 - r0) * ease(k);
          draw(x, y, r);
          emb.classList.toggle('show', r >= reach);
          if (k < 1) requestAnimationFrame(step); else resolve();
        };
        draw(x, y, r0);
        requestAnimationFrame(step);
      });
      const frames = (n) => new Promise((r) => { const f = () => (--n <= 0 ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); });
      try {
        document.getElementById('wipeLabel').textContent = label || '';
        document.getElementById('wipeSub').textContent = sub || '';
        emb.classList.remove('show');
        el.classList.add('on');
        this.sound.play('whoosh', 0.45);
        await play(cx, cy, 0, R, 460);
        emb.classList.add('show');
        this.wipeCovered = true;
        if (this.sky) this.sky.stop(); // hidden under the cover: free the GPU for the new screen
        await fn();
        // let the new screen lay out, paint and render its first frames under the cover
        this.startSky();
        this.wipeCovered = false;
        await frames(2);
        await new Promise((r) => setTimeout(r, 160));
        await frames(1);
        await play(w / 2, h / 2, R2, 0, 520);
      } finally {
        el.classList.remove('on');
        emb.classList.remove('show');
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, W, H);
        if (this.wipeCovered) this.startSky();
        this.wipeCovered = false;
        this.transitioning = false;
      }
    }

    // The wipe's blue cover, drawn once per screen size: radial blue gradient, a soft dot grid, faint light
    // rays fading out from the centre and a warm glow (the same picture the CSS version used).
    wipeCover(w, h, dpr) {
      const key = w + 'x' + h + '@' + dpr;
      if (this._wipeCover && this._wipeCover.key === key) return this._wipeCover.canvas;
      const c = document.createElement('canvas');
      c.width = Math.round(w * dpr);
      c.height = Math.round(h * dpr);
      const g = c.getContext('2d');
      g.scale(dpr, dpr);
      const ox = w * 0.5, oy = h * 0.45;
      const far = Math.hypot(Math.max(ox, w - ox), Math.max(oy, h - oy));
      // base: radial-gradient(circle at 50% 45%, #3F8CF0, #1B3B6F 75%)
      let gr = g.createRadialGradient(ox, oy, 0, ox, oy, far);
      gr.addColorStop(0, '#3F8CF0');
      gr.addColorStop(0.75, '#1B3B6F');
      gr.addColorStop(1, '#1B3B6F');
      g.fillStyle = gr;
      g.fillRect(0, 0, w, h);
      // dot grid: 30 px tiles, a soft white dot at 30% / 30%
      g.fillStyle = 'rgba(255,255,255,0.10)';
      for (let y = 0; y < h + 30; y += 30) {
        for (let x = 0; x < w + 30; x += 30) {
          g.beginPath();
          g.arc(x + 9, y + 9, 3.5, 0, Math.PI * 2);
          g.fill();
        }
      }
      // light rays: 20 wedges of 9 degrees, fading out with distance from the centre
      const vmax = Math.max(w, h);
      const rr = 0.99 * vmax;
      const rays = document.createElement('canvas');
      rays.width = c.width;
      rays.height = c.height;
      const rg = rays.getContext('2d');
      rg.scale(dpr, dpr);
      rg.fillStyle = 'rgba(255,255,255,0.07)';
      for (let i = 0; i < 20; i++) {
        const a0 = -Math.PI / 2 + (i * 18) * Math.PI / 180, a1 = a0 + 9 * Math.PI / 180;
        rg.beginPath();
        rg.moveTo(ox, oy);
        rg.arc(ox, oy, rr, a0, a1);
        rg.closePath();
        rg.fill();
      }
      rg.globalCompositeOperation = 'destination-in';
      const mg = rg.createRadialGradient(ox, oy, 0, ox, oy, rr);
      mg.addColorStop(0, 'rgba(0,0,0,1)');
      mg.addColorStop(0.33, 'rgba(0,0,0,1)');
      mg.addColorStop(0.75, 'rgba(0,0,0,0.35)');
      mg.addColorStop(1, 'rgba(0,0,0,0)');
      rg.fillStyle = mg;
      rg.fillRect(0, 0, w, h);
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.drawImage(rays, 0, 0);
      g.scale(dpr, dpr);
      // warm glow: radial-gradient(circle at 50% 45%, rgba(255, 240, 190, 0.28), transparent 45%)
      gr = g.createRadialGradient(ox, oy, 0, ox, oy, far * 0.45);
      gr.addColorStop(0, 'rgba(255,240,190,0.28)');
      gr.addColorStop(1, 'rgba(255,240,190,0)');
      g.fillStyle = gr;
      g.fillRect(0, 0, w, h);
      this._wipeCover = { key, canvas: c };
      return c;
    }

    // The desktop layout shows these pictures bigger, so they get more pixels there; `px` = the size everywhere else
    sharpPicture(cv, px) {
      const want = document.body.classList.contains('desk') ? 520 : px;
      if (cv.width !== want) cv.width = cv.height = want;
    }

    // Home "next picture" card: mystery silhouette of the next level + collection progress
    async refreshHomeCard() {
      if (this.levelsReady) await this.levelsReady;
      const lv = this.save.level;
      const def = global.ArrowLevels.getLevel(lv);
      const total = global.ArrowLevels.count() || 30;
      const collected = Math.min(total, lv - 1);
      const cv = document.getElementById('nextPicture');
      this.sharpPicture(cv, 140);
      if (def.mask) global.ArrowRenderer.drawPicture(cv, def.mask, { '#': '#4A6FA8' });
      else cv.getContext('2d').clearRect(0, 0, cv.width, cv.height);
      document.getElementById('nextName').textContent = 'Level ' + lv + ' · ???';
      document.getElementById('collectBar').style.width = Math.round((collected / total) * 100) + '%';
      document.getElementById('collectText').textContent = collected + ' / ' + total + ' pictures collected';
    }

    updateSettingsUI() {
      document.getElementById('toggleSfx').checked = this.save.sfx;
      document.getElementById('toggleMusic').checked = this.save.music;
      document.getElementById('toggleHaptics').checked = this.save.haptics !== false;
      document.getElementById('homeLevelBadge').textContent = 'Level ' + this.save.level;
      this.updateCoinsUI();
      if (document.getElementById('screenHome').classList.contains('active')) this.refreshHomeCard();
    }

    // ------------------------------------------------------------ privacy (HSCore.Privacy)
    // Shown where HSCore's privacy flow runs: the Android app, and dev builds for testing.
    // Portals (Poki, CrazyGames, Playgama) handle consent themselves.
    privacyAvailable() {
      const HS = global.HSCore;
      if (!HS || !HS.Privacy || !HS.Platform) return false;
      return HS.Platform.name === 'android' || !HS.Platform.release;
    }

    openPrivacy() {
      const HS = global.HSCore;
      const box = document.getElementById('privacyRows');
      if (!this.privacyMounted && HS && HS.Privacy) {
        this.privacyMounted = true;
        // HSCore's rows (they refresh themselves when consent changes), but our own "Delete my
        // data": HSCore only wipes keys that start with savePrefix, and this game's save key
        // (arrow_box_puzzle_save_v1) is older than that and must keep its name.
        HS.Privacy.mountSettings(box, { deleteData: false, contact: false }); // Contact us has its own row in Settings
        const del = document.createElement('button');
        del.type = 'button';
        del.className = 'hs-pv-row is-danger';
        del.textContent = 'Delete my data';
        del.addEventListener('click', () => { this.sound.play('button'); this.deleteMyData(); });
        (box.querySelector('.hs-pv-settings') || box).appendChild(del);
      }
      document.getElementById('modalSettings').classList.remove('open'); // one popup at a time
      document.getElementById('modalPrivacy').classList.add('open');
      this.sound.play('popup');
      if (this.platform) this.platform.track('privacy_opened', {});
    }

    deleteMyData() {
      const HS = global.HSCore;
      if (!HS || !HS.Privacy) return;
      HS.Privacy.dialog({
        title: 'Delete your data?',
        text: 'This deletes your progress, coins, settings and privacy choices on this device and resets its analytics ID. You cannot undo this.',
        buttons: [{ label: 'Cancel', kind: 'secondary', value: false }, { label: 'Delete', kind: 'danger', value: true }]
      }).then((yes) => {
        if (!yes) return;
        this.erasing = true;
        try { localStorage.removeItem(STORAGE_KEY); } catch (e) { if (this.platform) this.platform.reportError(e, 'delete_data'); }
        // HSCore: its own keys (privacy answers, ad caps), Google consent, analytics id,
        // unsent crash reports; then reload = a fresh first launch (age gate, terms...)
        return HS.Privacy.deleteData({ confirm: false, reload: true });
      });
    }

    hideLockTip() {
      clearTimeout(this.lockTipTimer);
      const tip = document.getElementById('lockTip');
      if (tip) tip.classList.remove('show');
    }

    // Small linen speech bubble under a locked home button: what it is + when it opens
    showLockTip(btn, title, text, level) {
      const shell = document.querySelector('.app-shell');
      if (!shell || !btn) return;
      let tip = document.getElementById('lockTip');
      if (!tip) {
        tip = document.createElement('div');
        tip.id = 'lockTip';
        tip.className = 'lock-tip';
        shell.appendChild(tip);
        // any other tap closes it (the tap on a locked button re-opens it right after)
        document.addEventListener('pointerdown', () => this.hideLockTip(), { capture: true, passive: true });
      }
      tip.innerHTML = '';
      const b = document.createElement('b'); b.textContent = title;
      const p = document.createElement('span'); p.textContent = text;
      const u = document.createElement('em'); u.textContent = 'Opens at level ' + level;
      tip.append(b, p, u);
      const r = btn.getBoundingClientRect(), sr = shell.getBoundingClientRect();
      const w = Math.min(230, sr.width - 24);
      tip.style.width = w + 'px';
      const left = Math.max(12, Math.min(sr.width - w - 12, r.left - sr.left + r.width / 2 - w / 2));
      tip.style.left = left + 'px';
      // buttons in the bottom half (ROOM): the tip goes above
      const above = r.top - sr.top > sr.height * 0.6;
      tip.classList.toggle('above', above);
      tip.style.top = (above ? r.top - sr.top - tip.offsetHeight - 12 : r.bottom - sr.top + 12) + 'px';
      tip.style.setProperty('--arrow-x', (r.left - sr.left + r.width / 2 - left) + 'px');
      tip.classList.remove('show'); void tip.offsetWidth; tip.classList.add('show');
      clearTimeout(this.lockTipTimer);
      this.lockTipTimer = setTimeout(() => tip.classList.remove('show'), 2600);
      if (this.platform) this.platform.track('locked_feature_tapped', { feature: title.toLowerCase().replace(/\s+/g, '_'), level: this.save.level });
    }

    // Analytics: the player left a level from the pause menu (Home / Restart) before it ended
    trackQuit(action) {
      const s = this.state;
      if (!this.platform || !s || s.status !== 'playing') return;
      this.platform.track('level_quit', { level: s.level, action, moves: s.moves, seconds: Math.round(s.time) });
    }

    openSettings(inGame) {
      const $ = (id) => document.getElementById(id);
      $('settingsTitle').textContent = inGame ? 'PAUSED' : 'SETTINGS';
      $('pauseActions').style.display = inGame ? 'flex' : 'none';
      // Privacy (consent, terms, delete my data): home Settings only, in the app and dev builds
      $('btnPrivacy').style.display = !inGame && this.privacyAvailable() ? '' : 'none';
      const support = global.HSCore && global.HSCore.Support;
      $('btnContact').style.display = !inGame && support && support.available() && this.privacyAvailable() ? '' : 'none';
      if (this.iap) this.iap.syncSettings(inGame); // Remove Ads / Restore Purchases rows: home Settings only
      $('btnResume').style.display = inGame ? 'block' : 'none';
      $('modalSettings').classList.add('open');
      this.sound.setMuffled(true);
      if (inGame) {
        this.paused = true;
        if (this.platform) this.platform.gameplayStop();
      }
    }

    updateHud() {
      const s = this.state;
      if (!s) return;
      const done = s.queueTotal - s.boxQueue.length - s.activeBoxes.filter((b) => b && !b.leaving).length;
      const pct = s.status === 'won' ? 100 : Math.round((Math.max(0, done) / Math.max(1, s.queueTotal)) * 100);
      if (pct !== this._hudPct) {
        this._hudPct = pct;
        document.getElementById('hudProgress').style.width = pct + '%';
      }
    }

    updateCoinsUI(bump) {
      const shown = this.displayCoins == null ? this.save.coins : this.displayCoins;
      document.querySelectorAll('.coinCount').forEach((el) => (el.textContent = shown));
      if (bump) {
        for (const pill of document.querySelectorAll('.coin-pill')) {
          pill.classList.remove('bump');
          void pill.offsetWidth;
          pill.classList.add('bump');
        }
      }
    }

    // ---------------------------------------------------------------- boosters
    isUnlocked(key) {
      const lv = this.state ? this.state.level : this.save.level;
      return lv >= BOOSTERS[key].unlock || !!this.save.seen[key];
    }

    updateBoosterUI() {
      const s = this.state;
      document.querySelectorAll('.booster-tray .booster').forEach((el) => {
        const key = el.dataset.booster;
        const cfg = BOOSTERS[key];
        const badge = el.querySelector('.b-badge');
        const unlocked = this.isUnlocked(key);
        el.classList.toggle('locked', !unlocked);
        el.classList.toggle('active', !!(s && key === 'cut' && s.mode === 'cut'));
        if (!unlocked) {
          badge.className = 'b-badge';
          badge.textContent = 'Lv' + cfg.unlock;
          return;
        }
        const n = this.save.boosters[key] || 0;
        const adFree = n <= 0 && this.save.coins < cfg.price && this.adRewards && this.adRewards.available() && this.adRewards.left('booster') > 0;
        if (n > 0) {
          badge.className = 'b-badge';
          badge.textContent = n;
        } else if (adFree) {
          badge.className = 'b-badge ad';
          badge.innerHTML = '<svg class="ico"><use href="#i-video"/></svg>FREE';
        } else {
          badge.className = 'b-badge price';
          badge.innerHTML = '<img src="assets/UI/Icon-Coin-Button.svg" alt="" />' + cfg.price;
        }
      });
    }

    // Spend a charge, or coins when out of charges. Returns true if paid.
    payBooster(key) {
      const cfg = BOOSTERS[key];
      let paid = 'charge';
      if ((this.save.boosters[key] || 0) > 0) {
        this.save.boosters[key]--;
      } else if (this.save.coins >= cfg.price) {
        this.save.coins -= cfg.price;
        paid = 'coins';
        this.updateCoinsUI(true);
        if (this.platform) this.platform.spendCoins(cfg.price, 'booster_' + key);
      } else {
        this.state.toast = { text: 'Not enough coins', t: 1.4 };
        return false;
      }
      this.state.boostersUsed++;
      // the first use of a booster in the level that unlocks it (we told the player to try it) costs no star
      if (this.save.seen['new_' + key] === this.state.level && !this.state.freeTry[key]) this.state.freeTry[key] = true;
      else this.state.starBoosters++;
      this.persistSave();
      if (this.platform) this.platform.track('booster_used', { type: key, level: this.state.level, paid });
      this.updateBoosterUI();
      return true;
    }

    canAfford(key) {
      return (this.save.boosters[key] || 0) > 0 || this.save.coins >= BOOSTERS[key].price;
    }

    onBoosterButton(key) {
      // level 1 walk-through: no boosters yet (Hint would cost coins, and free ones come right after it)
      if (this.tutorialActive()) { if (this.state.tut === 'tap') this.coachTapStep(false, true); return; }
      if (this.heartLessonOn()) { this.heartLessonPoint(true); return; } // the hearts lesson runs first (a few seconds)
      const s = this.state;
      if (!s || s.status !== 'playing') return;
      this.sound.play('button');
      if (this.coach && (this.coach.current === 'booster-' + key || (key === 'hint' && this.coach.current === 'nudge'))) this.coach.hide();
      if (!this.isUnlocked(key)) {
        s.toast = { text: BOOSTERS[key].name + ' unlocks at level ' + BOOSTERS[key].unlock, t: 1.6 };
        return;
      }
      if (!this.canAfford(key)) {
        this.trackShortCoins('booster_' + key, BOOSTERS[key].price);
        if (!(this.adRewards && this.adRewards.offerBooster(key))) s.toast = { text: 'Not enough coins', t: 1.4 };
        return;
      }
      if (key === 'hint') {
        if (s.hintArrowId) return;
        if (this.triggerHint()) {
          this.payBooster('hint');
          // a hand on the hinted rope (not over a walk-through tip: that one must run to its end)
          if (this.coach && !s.tut) this.coach.show({ id: 'hint-use', at: this.coachArrowAt(s.hintArrowId) });
        }
      } else if (key === 'cut') {
        s.mode = s.mode === 'cut' ? null : 'cut';
        s.toast = s.mode === 'cut' ? { text: '✂️ Tap any rope to cut it free', t: 999 } : null;
        this.updateBoosterUI();
      } else if (key === 'spool') {
        if (s.dock.length >= s.baseDock + MAX_EXTRA_SPOOLS) {
          s.toast = { text: 'The dock is full size already', t: 1.4 };
          return;
        }
        if (this.payBooster('spool')) this.addDockSpool();
      } else if (key === 'magnet') {
        this.useMagnet();
      } else if (key === 'shuffle') {
        this.useShuffle();
      } else if (key === 'reveal') {
        const hidden = s.arrows.filter((a) => a.hidden && !a.removing);
        if (hidden.length === 0) {
          s.toast = { text: 'There are no "?" ropes here', t: 1.4 };
          return;
        }
        if (this.payBooster('reveal')) {
          for (const a of hidden) {
            a.hidden = false;
            a.revealAnim = 1;
          }
          this.sound.play('boxClear');
        }
      }
    }

    // Magnet: fill the first open holder that can be helped, taking its color from the dock
    // first, then from the board (free ropes first, then blocked or mystery ones).
    useMagnet() {
      const s = this.state;
      if (s.flyingRopes.length || s.activeBoxes.some((b) => b && (b.completeTimer >= 0 || b.leaving))) {
        s.toast = { text: 'Wait a moment…', t: 1 };
        return;
      }
      for (let bi = 0; bi < s.activeBoxes.length; bi++) {
        const box = s.activeBoxes[bi];
        if (!box || box.leaving || box.lock > 0) continue;
        let room = box.cap - box.filled - box.pending;
        if (room <= 0) continue;
        const dockIdx = [];
        s.dock.forEach((c, i) => { if (c && this.entryTrue(c) === box.color && this.entryShows(c) === box.color && !s.dockOutgoing[i]) dockIdx.push(i); });
        const board = s.arrows.filter((a) => !a.removing && !a.bonk && this.liveColor(a) === box.color)
          .sort((a, b) => (this.findBlocker(a) ? 1 : 0) - (this.findBlocker(b) ? 1 : 0));
        if (!dockIdx.length && !board.length) continue;
        if (!this.payBooster('magnet')) return;
        this.sound.play('sparkle');
        const rect = this.renderer.layout.boxRects[bi];
        if (rect && this.fx) this.fx.text('Magnet!', rect.x + rect.w / 2, rect.y - 6, '#FFFFFF', '#C2253F', 26, 1);
        for (const i of dockIdx) {
          if (room <= 0) break;
          this.transferDockToBox(i, bi);
          room--;
        }
        for (const a of board) {
          if (room <= 0) break;
          if (a.removing) continue;
          const mate = this.partnerOf(a);
          if (mate && !this.placeTargets([a, mate])) continue;
          a.hidden = false;
          if (this.fx) {
            const bt = this.renderer.boardTrack(a, s);
            const mid = global.ArrowRenderer.pointAt(bt.path, bt.ropeLen * 0.5);
            this.fx.burst('glint', mid.x, mid.y, 4, 70, '#FFFFFF', 0.5, 9, 0, 0);
          }
          this.launchArrow(a);
          room--;
          if (mate) {
            mate.hidden = false;
            this.launchArrow(mate);
            if (mate.color === box.color) room--;
          }
        }
        this.revealFreeRopes();
        return;
      }
      s.toast = { text: 'No ropes to pull right now', t: 1.4 };
    }

    // Shuffle: re-deal the colors of the plain ropes still on the board (same color counts), and keep
    // the first deal the solver can still win from the current position. Not charged if none works.
    useShuffle() {
      const s = this.state;
      const S = global.ArrowSolver;
      if (s.flyingRopes.length || s.activeBoxes.some((b) => b && (b.completeTimer >= 0 || b.leaving))) {
        s.toast = { text: 'Wait a moment…', t: 1 };
        return;
      }
      const pool = s.arrows.filter((a) => !a.removing && !a.cham && a.color !== RAINBOW);
      const colors = pool.map((a) => a.color);
      if (new Set(colors).size < 2) {
        s.toast = { text: 'Nothing to shuffle', t: 1.4 };
        return;
      }
      const before = colors.slice();
      for (let attempt = 0; attempt < 40; attempt++) {
        const deal = colors.slice();
        for (let i = deal.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [deal[i], deal[j]] = [deal[j], deal[i]]; }
        if (deal.filter((c, i) => c !== before[i]).length < Math.min(3, deal.length)) continue;
        pool.forEach((a, i) => { a.color = deal[i]; });
        const model = this.buildLiveModel();
        const snap = this.solverSnapshot(model);
        const res = snap && S.solve(model, snap.st, { budget: 30000 });
        if (res && res.solved) {
          if (!this.payBooster('shuffle')) { pool.forEach((a, i) => { a.color = before[i]; }); return; }
          this.solverModel = model;
          this.sound.play('sparkle');
          for (const a of pool) {
            a.revealAnim = 1;
            if (this.fx) {
              const p = this.renderer.arrowMid(a, s);
              this.fx.burst('glint', p.x, p.y, 3, 60, '#FFFFFF', 0.5, 8, 0, 0);
            }
          }
          return;
        }
        pool.forEach((a, i) => { a.color = before[i]; });
      }
      s.toast = { text: 'Shuffle cannot help here', t: 1.6 };
    }

    // solver model from the live board (after a shuffle the level file's colors are stale)
    buildLiveModel() {
      const def = Object.assign({}, this.levelDef, {
        arrows: this.state.arrows.map((a) => ({ id: a.id, color: a.color, dir: a.dir, cells: a.cells, cham: a.cham || undefined }))
      });
      return global.ArrowSolver.buildModel(def);
    }

    addDockSpool() {
      const s = this.state;
      s.dock.push(null);
      s.dockLen.push(0);
      s.dockWind.push(0);
      s.dockIncoming.push(null);
      s.dockOutgoing.push(null);
      s.dockPop.push(1);
      if (this.solverModel) this.solverModel.dockSize = s.dock.length;
      this.renderer.computeLayout(s);
      this.sound.play('dock');
    }

    continueAfterFail(free) {
      const s = this.state;
      if (!s || s.status !== 'lost') return;
      const price = free ? 0 : continuePrice(s.continues);
      if (this.save.coins < price) return;
      if (!free) this.sound.play('button');
      this.stopCountdown();
      this.save.coins -= price;
      s.continues++;
      this.persistSave();
      if (this.platform) {
        this.platform.spendCoins(price, 'continue');
        this.platform.track('level_continue', { level: s.level, reason: s.failReason || 'pins', paid: free ? 'ad' : 'coins', count: s.continues });
      }
      this.updateCoinsUI(true);
      this.trackFailChoice(free ? 'video' : this.failChoiceIap ? 'paid_pack' : 'coins');
      this.failChoiceIap = false;
      document.getElementById('overlayFail').classList.remove('open');
      s.status = 'playing';
      if (this.platform) this.platform.gameplayStart();
      if (s.failReason === 'hearts') {
        s.hearts = MAX_HEARTS;
        this.updateHeartsUI();
        this.sound.play('sparkle');
        s.toast = { text: '❤ Hearts refilled!', t: 1.4 };
      } else {
        this.addDockSpool();
      }
      s.failReason = null;
    }

    // Queue intro popups shown before play: new level mechanics first, then new boosters
    queueUnlocks(level) {
      const mech = global.GameMechanics ? global.GameMechanics.newIn(this.levelDef, this.save.seen) : [];
      // level 1 first time: the walk-through comes first, the Hint unlock pops up when it ends
      const walk = this.tutorialActive();
      // +1 Pin has no popup: its free charges are simply there, and a hand explains it when the pins run low
      if (!walk && level >= BOOSTERS.spool.unlock && !this.save.seen.spool) {
        this.save.seen.spool = this.save.seen.spool_tip = true;
        this.save.boosters.spool = (this.save.boosters.spool || 0) + BOOSTERS.spool.free;
        this.persistSave();
        this.updateBoosterUI();
      }
      this.unlockQueue = mech.map((k) => ({ mech: k })).concat(
        Object.keys(BOOSTERS).filter((k) => !walk && level >= BOOSTERS[k].unlock && !this.save.seen[k]).map((k) => ({ booster: k })));
      this.showNextUnlock();
    }

    // Will this level open with a popup (new booster or new kind of thread)? HomeGuide keeps its own popup back then.
    levelHasIntro(level) {
      if (Object.keys(BOOSTERS).some((k) => k !== 'spool' && level >= BOOSTERS[k].unlock && !this.save.seen[k])) return true;
      const def = global.GameMechanics ? global.ArrowLevels.getLevel(level) : null;
      return !!def && global.GameMechanics.newIn(def, this.save.seen).length > 0;
    }

    // true while any pre-play intro popup is open
    introOpen() {
      return document.getElementById('modalBooster').classList.contains('open') ||
        document.getElementById('modalMechanic').classList.contains('open');
    }

    showMechanicIntro(key) {
      const m = global.GameMechanics.get(key);
      if (!m) return this.showNextUnlock();
      this.save.seen['m_' + key] = true;
      this.persistSave();
      document.getElementById('mechTitle').textContent = m.title;
      document.getElementById('mechText').innerHTML = m.text;
      document.getElementById('modalMechanic').classList.add('open');
      this.sound.play('popup');
      const cv = document.getElementById('mechDemo');
      const dpr = Math.min(2, global.devicePixelRatio || 1);
      cv.width = 280 * dpr; cv.height = 110 * dpr;
      const ctx = cv.getContext('2d');
      const t0 = performance.now();
      cancelAnimationFrame(this.mechRaf);
      const frame = (now) => {
        if (!document.getElementById('modalMechanic').classList.contains('open')) return;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, 280, 110);
        if (m.demo) m.demo(ctx, 280, 110, (now - t0) / 1000);
        this.mechRaf = requestAnimationFrame(frame);
      };
      this.mechRaf = requestAnimationFrame(frame);
    }

    closeMechanicIntro() {
      document.getElementById('modalMechanic').classList.remove('open');
      cancelAnimationFrame(this.mechRaf);
    }

    showNextUnlock() {
      if (!this.unlockQueue || this.unlockQueue.length === 0) return;
      const item = this.unlockQueue.shift();
      if (item.mech) return this.showMechanicIntro(item.mech);
      const key = item.booster;
      const cfg = BOOSTERS[key];
      this.save.seen[key] = true;
      if (this.state) this.save.seen['new_' + key] = this.state.level;
      this.save.boosters[key] = (this.save.boosters[key] || 0) + cfg.free;
      this.boosterTips.push(key);
      this.persistSave();
      this.updateBoosterUI();
      const src = document.querySelector('.booster-tray .booster[data-booster="' + key + '"] .b-ring');
      document.getElementById('boosterIcon').innerHTML =
        '<div class="booster" data-booster="' + key + '" style="pointer-events:none;width:auto">' + (src ? src.outerHTML : cfg.icon) + '</div>';
      document.getElementById('boosterText').innerHTML = '<b>' + cfg.name + ':</b> ' + cfg.text;
      document.getElementById('btnBoosterOk').textContent = 'GOT IT · +' + cfg.free + ' FREE';
      document.getElementById('modalBooster').classList.add('open');
      this.sound.play('popup');
      setTimeout(() => {
        const ic = document.querySelector('#boosterIcon .b-ring');
        if (ic && global.UiFx) {
          const p = global.UiFx.at(ic);
          global.UiFx.sparkles(p.x, p.y, { count: 14, radius: 70, stagger: 0.5 });
        }
      }, 650);
      const btn = document.querySelector('.booster-tray .booster[data-booster="' + key + '"]');
      this.lastUnlockBtn = btn;
      if (btn) {
        btn.classList.add('pulse');
        setTimeout(() => btn.classList.remove('pulse'), 4500);
      }
    }

    async openMap(opts) {
      this.showScreen('map');
      if (this.levelMap) await this.levelMap.open(opts);
    }

    showScreen(name) {
      if (name !== this.screen && this.platform) this.platform.screen(name);
      this.hideLockTip();
      if (name !== 'game' && this.coach) this.coach.hide();
      if (this.guide) this.guide.leave();
      this.screen = name;
      if (this.updatePending && name !== 'game') setTimeout(() => this.checkUpdate(), 400);
      document.getElementById('screenHome').classList.toggle('active', name === 'home');
      document.getElementById('screenGame').classList.toggle('active', name === 'game');
      document.getElementById('screenMap').classList.toggle('active', name === 'map');
      document.getElementById('screenRoom').classList.toggle('active', name === 'room');
      this.syncDeskBackdrop();
      // Sewing Room: a still picture. The animated sky is stopped and hidden behind it (a plain gradient shows).
      const wasRoom = document.body.classList.contains('in-room');
      document.body.classList.toggle('in-room', name === 'room');
      if (name !== 'room' && this.loopParked) {
        this.loopParked = false;
        this.lastTime = performance.now();
        requestAnimationFrame(this.loop);
      }
      if (name === 'room') { if (this.sky) this.sky.stop(); }
      else if (wasRoom) { if (this.room) this.room.leave(); if (!this.wipeCovered && !this.adMuted) this.startSky(); }
      document.getElementById('overlayWin').classList.remove('open');
      document.getElementById('overlayFail').classList.remove('open');
      this.releaseWinSky();
      this.updateSettingsUI();
      if (this.homeAmbient) {
        if (name === 'home') this.homeAmbient.start();
        else this.homeAmbient.stop();
      }
      if (this.homeProps) {
        if (name === 'home') this.homeProps.start();
        else this.homeProps.stop();
      }
      if (this.sky) this.sky.setCalm(name === 'home' ? 0 : name === 'map' ? 0.3 : 1);
      this.sound.setTrack(name === 'game' ? 'game' : 'menu');
      if (name === 'home') {
        if (!this.daily && global.DailyReward) this.daily = new global.DailyReward(this);
        if (this.daily) this.daily.onHome();
        if (!this.skins && global.ThreadSkins) this.skins = new global.ThreadSkins(this);
        if (this.skins) this.skins.onHome();
        if (!this.album && global.AlbumBook) this.album = new global.AlbumBook(this);
        if (this.album) this.album.onHome();
      }
      this.sound.setMuffled(false);
      if (name !== 'game' && this.platform) this.platform.gameplayStop();
      this.syncBanner();
      if (name === 'home' && this.adRewards) this.adRewards.refresh();
      if (name === 'home' && this.iap) this.iap.onHome();
      if (name === 'home' && this.room) this.room.onHome();
      if (name === 'home' && this.guide) this.guide.onHome();
      this.syncUserProps();
      if (name === 'game') {
        this.renderer.resize();
      }
    }

    // Banner: home + map screens only, never while playing, and only once the player has finished
    // Tuning ads.bannerMinLevel (6, the same point where interstitials start). save.level = highest level unlocked.
    syncBanner() {
      if (!global.AdBanner) return;
      const B = (global.HSCore && global.HSCore.config && global.HSCore.config.ads && global.HSCore.config.ads.banner) || {};
      const finished = (this.save.level || 1) - 1;
      const reached = finished >= T('ads.bannerMinLevel', Number(B.minLevel) || 0);
      if (reached && (this.screen === 'home' || this.screen === 'map')) global.AdBanner.show();
      else global.AdBanner.hide();
    }

    // lock = ropes that must leave the board before this holder opens (0 = open)
    newBox(color, lock, cap) {
      cap = cap || 3;
      return {
        color,
        cap,
        lock: lock | 0,
        lockPop: 0,
        filled: 0,
        pending: 0,
        wind: new Array(cap).fill(0),
        slotPop: new Array(cap).fill(0),
        popAnim: 0,
        enterAnim: 1,
        completeTimer: -1,
        leaveAnim: 0,
        leaving: false
      };
    }

    async startLevel(levelNum) {
      if (this.levelsReady) await this.levelsReady;
      const def = global.ArrowLevels.getLevel(levelNum);
      this.levelDef = def;
      const queue = def.boxQueue.slice();
      const locks = def.boxQueue.map((_, q) => (def.boxLocks && def.boxLocks[q]) | 0);
      const caps = def.boxQueue.map((_, q) => (def.boxCaps && def.boxCaps[q]) || 3);
      const activeBoxes = [];
      for (let i = 0; i < def.activeBoxCount && queue.length > 0; i++) {
        activeBoxes.push(this.newBox(queue.shift(), locks.shift(), caps.shift()));
      }
      const n = def.dockSize;
      // analytics: this is attempt N at this level (restart / retry count too), kept in the save
      if (!this.save.tries || typeof this.save.tries !== 'object') this.save.tries = {};
      const attempt = (this.save.tries[def.level] | 0) + 1;
      this.save.tries[def.level] = attempt;
      this.persistSave();

      this.state = {
        level: def.level,
        attempt,
        rows: def.rows,
        cols: def.cols,
        arrows: def.arrows.map((a) => ({
          id: a.id,
          color: a.color,
          dir: a.dir,
          cells: a.cells,
          hidden: !!a.hidden,
          cham: a.cham ? { alt: a.cham.alt, p: a.cham.p | 0 } : null,
          partner: null,
          revealAnim: 0,
          removing: false,
          bonk: null
        })),
        name: def.name || '',
        art: def.art || null,
        mask: def.mask || null,
        buttons: (def.buttons || []).map(([r, c]) => ({ r, c, popped: false, pop: 0, shake: 0 })),
        pulleys: (def.pulleys || []).map(([r, c, t]) => ({ r, c, turn: t === 'ccw' ? 'ccw' : 'cw', spin: 0 })),
        pulleyMap: global.ArrowSolver ? global.ArrowSolver.pulleyMap(def.pulleys) : new Map(),
        baseDock: def.dockSize,
        continues: 0,
        heartsOn: def.level >= heartLevel(),
        hearts: MAX_HEARTS,
        failReason: null,
        mode: null,
        reveal: null,
        queueTotal: def.boxQueue.length,
        toast: null,
        activeBoxes,
        boxQueue: queue,
        boxLocks: locks, // parallel to boxQueue
        boxCaps: caps, // parallel to boxQueue: spools per holder (2/3/4)
        cleared: 0, // holders cleared so far (chameleon thread flips on each)
        dock: new Array(n).fill(null), // color of a rope fully stored on the dock spool
        dockLen: new Array(n).fill(0),
        dockWind: new Array(n).fill(0),
        dockIncoming: new Array(n).fill(null),
        dockOutgoing: new Array(n).fill(null),
        dockPop: new Array(n).fill(0),
        flyingRopes: [],
        particles: [],
        hintArrowId: null,
        blockerArrowId: null,
        blockerFlash: 0,
        moves: 0, // ropes the player sent off the board (not blocked taps)
        status: 'playing' // 'playing' | 'won' | 'lost'
      };

      for (const [pa, pb] of def.pairs || []) {
        const A = this.state.arrows.find((a) => a.id === pa), B = this.state.arrows.find((a) => a.id === pb);
        if (A && B) { A.partner = pb; B.partner = pa; }
      }
      this.solverModel = global.ArrowSolver ? global.ArrowSolver.buildModel(def) : null;
      this.levelToken = (this.levelToken || 0) + 1;
      if (this.fx) this.fx.clear();
      this.state.fx = this.fx;
      this.state.time = 0;
      this.state.combo = 0;
      this.state.lastClear = -99;
      this.state.boostersUsed = 0;
      this.state.starBoosters = 0; // the ones that cost a star
      this.state.freeTry = {};
      this.state.warnedLastPin = false;
      this.stopCountdown();
      if (global.UiFx) global.UiFx.clear();
      document.getElementById('overlayWin').classList.remove('open');
      document.getElementById('overlayFail').classList.remove('open');
      this.releaseWinSky();
      document.getElementById('hudCoinPill').classList.remove('raised');
      this.difficulty = this.rateDifficulty();

      document.getElementById('hudLevel').textContent = 'Level ' + def.level;
      document.getElementById('modalBooster').classList.remove('open');
      this.closeMechanicIntro();
      this.showScreen('game');
      this.renderer.resize();
      this.renderer.layout = null;
      this.renderer.computeLayout(this.state);
      this._hudPct = -1;
      this.paused = false;
      if (this.platform) {
        this.platform.gameplayStart();
        this.platform.levelStarted(def.level);
        this.platform.levelStart(def.level, { difficulty: this.difficulty ? this.difficulty.cls : 'normal', replay: def.level < this.save.level, attempt: this.state.attempt });
        // level 1 teaches the game (there is no separate tutorial)
        if (def.level === 1 && this.save.level === 1) this.platform.tutorialBegin();
        // How many players play with no internet (Firebase keeps the event and sends it once online):
        // compare its users with level_start's in Analytics before lowering offline.maxLevel.
        if (this.offlineGateOn() && this.isOffline()) this.platform.track('offline_level_start', { level: def.level, max_level: T('offline.maxLevel', -1) });
      }
      this.updateHeartsUI();
      this.updateBoosterUI();
      if (this.coach) this.coach.hide();
      this.boosterTips = [];
      this.queueUnlocks(def.level);
      if (!this.introOpen()) this.showLevelBanner();
      if (this.tutorialActive()) {
        const token = this.levelToken;
        setTimeout(() => { if (this.levelToken === token) this.startTutorial(); }, this.transitioning ? 2300 : 1600);
      } else if (this.heartLessonDue()) {
        const token = this.levelToken;
        setTimeout(() => { if (this.levelToken === token) this.startHeartLesson(); }, this.transitioning ? 2300 : 1600);
      }
    }

    bindInput() {
      const handleTap = (clientX, clientY) => {
        if (this.state && this.state.status === 'won') return this.skipWin();
        if (!this.state || this.state.status !== 'playing') return;
        const rect = this.canvas.getBoundingClientRect();
        const x = clientX - rect.left - (this.renderer.ox || 0); // canvas extends into the side margins
        const y = clientY - rect.top;
        const arrow = this.renderer.hitTestArrow(x, y, this.state);
        if (arrow) {
          if (this.state.mode === 'cut') this.cutArrow(arrow);
          else if (this.tutorialAllows(arrow)) this.onArrowTap(arrow);
        }
      };

      this.canvas.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        this.sound.startMusic();
        handleTap(e.clientX, e.clientY);
      });
      document.getElementById('overlayWin').addEventListener('pointerdown', () => this.skipWin());
    }

    // Returns { arrow, steps } for the first rope in this arrow's line of fire
    findBlocker(arrow) {
      const s = this.state;
      const cellToArrow = new Map();
      for (const other of s.arrows) {
        if (other.id === arrow.id || other.removing || other.id === arrow.partner) continue; // stitched partner leaves too
        for (const [r, c] of other.cells) {
          cellToArrow.set(r + ',' + c, other);
        }
      }
      const btnAt = new Map();
      for (const b of s.buttons || []) if (!b.popped) btnAt.set(b.r + ',' + b.c, b);
      // line of fire, turning at pulleys (shared tracer with the solver)
      const ray = global.ArrowSolver.trace(s.rows, s.cols, arrow.cells[arrow.cells.length - 1], arrow.dir, s.pulleyMap);
      const own = new Set(arrow.cells.map(([r, c]) => r + ',' + c));
      for (let k = 0; k < ray.cells.length; k++) {
        const key = ray.cells[k][0] + ',' + ray.cells[k][1];
        const steps = k + 1;
        const hit = cellToArrow.get(key);
        if (hit) return { arrow: hit, steps };
        const btn = btnAt.get(key);
        if (btn) return { arrow: null, button: btn, steps };
        if (own.has(key)) return { arrow: arrow, steps }; // bent back into itself
      }
      if (ray.loop) return { arrow: null, steps: ray.cells.length };
      return null;
    }

    startBonk(arrow, dist, blocker) {
      const cell = this.renderer.layout.grid.cellSize;
      arrow.bonk = {
        t: 0,
        offset: 0,
        dist,
        tOut: Math.max(0.07, dist / (cell * 13)),
        tHold: 0.05,
        tBack: 0.26,
        hit: false,
        blocker
      };
    }

    onArrowTap(arrow) {
      const s = this.state;
      if (arrow.bonk) return;
      const cell = this.renderer.layout.grid.cellSize;
      const mate = this.partnerOf(arrow);
      if (mate && mate.bonk) return;
      // a stitched pair goes together: the first blocked rope of the two bumps
      for (const a of mate ? [arrow, mate] : [arrow]) {
        const blocked = this.findBlocker(a);
        if (!blocked) continue;
        // Slide forward until the tip touches the blocking rope, then spring back
        this.startBonk(a, Math.max(cell * 0.15, (blocked.steps - 0.52) * cell), blocked.arrow);
        a.bonk.button = blocked.button || null;
        a.bonk.costHeart = !!s.heartsOn && !this.heartLessonOn();
        a.bonk.lesson = s.tut === 'heart-try';
        if (a !== arrow) { this.startBonk(arrow, cell * 0.12, null); this.stitchTug(arrow); }
        s.badTaps = (s.badTaps | 0) + 1;
        if (s.tut === 'tap') this.coachTapStep(true);
        else if (s.tut === 'heart-try') this.coach.hide('heart-try');
        else if (s.tut === 'heart-free') this.heartLessonPoint(true);
        return;
      }
      s.moves++;
      if (mate) return this.launchPair(arrow, mate);
      this.launchArrow(arrow);
    }

    partnerOf(arrow) {
      if (arrow.partner == null) return null;
      const m = this.state.arrows.find((a) => a.id === arrow.partner);
      return m && !m.removing ? m : null;
    }

    // Where would these ropes go if launched now, in order? ['box'|'dock', ...] or null if one has
    // nowhere to go. Spools are reserved on the fly and released again (nothing changes).
    placeTargets(arrows) {
      const s = this.state;
      const undo = [];
      const out = [];
      for (const a of arrows) {
        const bi = this.findOpenBoxIndex(this.liveColor(a));
        if (bi !== -1) { s.activeBoxes[bi].pending++; undo.push(() => s.activeBoxes[bi].pending--); out.push('box'); continue; }
        const di = this.findOpenDockIndex();
        if (di !== -1) { s.dockIncoming[di] = '?'; undo.push(() => { s.dockIncoming[di] = null; }); out.push('dock'); continue; }
        out.length = 0;
        break;
      }
      while (undo.length) undo.pop()();
      return out.length === arrows.length ? out : null;
    }

    // both stitched ropes leave in one go (tapped one first, like the solver)
    launchPair(a, b) {
      const s = this.state;
      if (!this.placeTargets([a, b])) {
        this.startBonk(a, this.renderer.layout.grid.cellSize * 0.22, null);
        s.toast = { text: 'No room for both sewn ropes', t: 1.4 };
        this.checkLoseCondition();
        return;
      }
      this.stitchSnip(a, b);
      this.launchArrow(a);
      this.launchArrow(b);
    }

    stitchTug(a) { a.tug = 1; const m = this.partnerOf(a); if (m) m.tug = 1; }

    stitchSnip(a, b) {
      if (!this.fx) return;
      const pa = this.renderer.arrowMid(a, this.state), pb = this.renderer.arrowMid(b, this.state);
      const mx = (pa.x + pb.x) / 2, my = (pa.y + pb.y) / 2;
      this.fx.burst('glint', mx, my, 4, 70, '#FFFFFF', 0.5, 9, 0, 0);
      this.fx.burst('default', mx, my, 8, 200, ['#FFE58A', '#FFFFFF', '#FF8FA3'], 0.4, 3, 300, 40);
    }

    // Scissors booster: free a rope regardless of what blocks it
    cutArrow(arrow) {
      const s = this.state;
      if (arrow.bonk || arrow.removing) return;
      const mate = this.partnerOf(arrow);
      if (!this.placeTargets(mate ? [arrow, mate] : [arrow])) {
        s.toast = { text: mate ? 'No room for both sewn ropes' : 'No free spool for this rope', t: 1.4 };
        return;
      }
      if (!this.payBooster('cut')) return;
      s.mode = null;
      s.toast = null;
      arrow.hidden = false;
      this.updateBoosterUI();
      const bt = this.renderer.boardTrack(arrow, s);
      const mid = global.ArrowRenderer.pointAt(bt.path, bt.ropeLen * 0.5);
      if (this.fx) {
        this.fx.burst('spark', mid.x, mid.y, 14, 420, ['#FFFFFF', '#FFE58A'], 0.4, 6, 0, 0);
        this.fx.burst('glint', mid.x, mid.y, 5, 90, '#FFFFFF', 0.6, 9, 0, 0);
        this.fx.spawn('ring', mid.x, mid.y, 0, 0, 0.4, 26, '#FFFFFF', 0, 0);
        this.fx.text('Snip!', mid.x, mid.y - 24, '#FFFFFF', '#C2253F', 30, 0.9);
      }
      this.sound.play('snip');
      this.launchArrow(arrow);
      if (mate) { mate.hidden = false; this.launchArrow(mate); }
    }

    // Send a free rope to a matching holder, or to the dock
    launchArrow(arrow) {
      const s = this.state;
      const cell = this.renderer.layout.grid.cellSize;
      s.hintArrowId = null;
      s.idleT = 0;
      s.badTaps = 0;
      if (this.coach && (this.coach.current === 'nudge' || this.coach.current === 'hint-use')) this.coach.hide();
      if (s.tut === 'tap') this.tutorialHolders();
      else if (s.tut === 'heart-free') this.finishHeartLesson();

      const layout = this.renderer.layout;
      const live = this.liveColor(arrow);
      const targetBoxIdx = this.findOpenBoxIndex(live);
      let targetDockIdx = -1;
      if (targetBoxIdx === -1) {
        targetDockIdx = this.findOpenDockIndex();
        if (targetDockIdx === -1) {
          this.startBonk(arrow, cell * 0.22, null);
          this.checkLoseCondition();
          return;
        }
      }

      arrow.removing = true;
      this.sound.play('tap');
      if (this.platform) this.platform.haptic('tap');
      // spin the pulleys this rope runs through
      if (s.pulleys && s.pulleys.length) {
        const ray = global.ArrowSolver.trace(s.rows, s.cols, arrow.cells[arrow.cells.length - 1], arrow.dir, s.pulleyMap);
        const on = new Set(ray.cells.map(([r, c]) => r + ',' + c));
        for (const p of s.pulleys) if (on.has(p.r + ',' + p.c)) p.spin = 1;
      }
      this.popFreeButtons();
      this.revealFreeRopes();

      let spool, onWind, onArrive;
      if (targetBoxIdx !== -1) {
        const box = s.activeBoxes[targetBoxIdx];
        const slotIdx = Math.min(box.cap - 1, box.filled + box.pending);
        box.pending++;
        spool = this.renderer.slotsFor(targetBoxIdx, box)[slotIdx];
        onWind = (f) => { box.wind[slotIdx] = f; };
        onArrive = () => this.onRopeArriveBox(box, targetBoxIdx, slotIdx);
      } else {
        const di = targetDockIdx;
        s.dockIncoming[di] = this.entryOf(arrow);
        spool = layout.dockSlots[di];
        onWind = (f) => { s.dockWind[di] = f; };
      }

      const entry = global.ArrowRenderer.spoolEntry(spool, 0);
      const ft = this.renderer.flightTrack(arrow, s, entry);
      const turnH = (spool.coilBottom - spool.coilTop) / global.ArrowRenderer.COIL_TURNS;
      const rope = {
        kind: 'launch',
        color: live,
        path: ft.path,
        ropeLen: ft.ropeLen,
        boardLen: ft.boardLen,
        h: ft.ropeLen,
        v: cell * 9,
        endWidth: Math.max(3, turnH * 1.15),
        onWind
      };
      if (targetDockIdx !== -1) {
        const di = targetDockIdx;
        const entry = this.entryOf(arrow);
        onArrive = () => this.onRopeArriveDock(di, entry, rope.ropeLen);
      }
      rope.onArrive = onArrive;
      s.flyingRopes.push(rope);
      this.tickLocks();
    }

    // every rope leaving the board counts down the padlocks on the holders showing right now
    tickLocks() {
      const s = this.state;
      // once the last rope has left the board nothing could count a lock down: open them all
      const boardEmpty = !s.arrows.some((a) => !a.removing);
      for (let i = 0; i < s.activeBoxes.length; i++) {
        const b = s.activeBoxes[i];
        if (!b || !(b.lock > 0)) continue;
        b.lock = boardEmpty ? 0 : b.lock - 1;
        b.lockPop = 1;
        if (b.lock > 0) continue;
        this.sound.play('toggle');
        const rect = this.renderer.layout && this.renderer.layout.boxRects[i];
        if (rect && this.fx) {
          const cx = rect.x + rect.w / 2, cy = rect.y + rect.h / 2;
          this.fx.burst('glint', cx, cy, 6, 90, '#FFFFFF', 0.6, 12, 0, 0);
          this.fx.burst('default', cx, cy, 12, 260, ['#FFE58A', '#FFFFFF', '#C9D3E0'], 0.5, 4, 400, 50);
          this.fx.text('Unlocked!', cx, rect.y - 8, '#FFFFFF', '#1663C7', 22, 1);
        }
        this.pullMatchingFromDock(i);
      }
    }

    // Buttons pop off once no rope touches them any more (+1 coin each)
    popFreeButtons() {
      const s = this.state;
      if (!s.buttons || !s.buttons.length) return;
      const taken = new Set();
      for (const a of s.arrows) if (!a.removing) for (const [r, c] of a.cells) taken.add(r + ',' + c);
      let popped = 0;
      for (const b of s.buttons) {
        if (b.popped) continue;
        const touched = [[-1, 0], [1, 0], [0, -1], [0, 1]].some(([dr, dc]) => taken.has(b.r + dr + ',' + (b.c + dc)));
        if (touched) continue;
        b.popped = true;
        b.pop = 1;
        popped++;
        if (!this.renderer.layout) continue;
        const pt = this.renderer.cellCenter(b.r, b.c);
        if (this.fx) {
          this.fx.burst('glint', pt.x, pt.y, 5, 80, '#FFFFFF', 0.6, 10, 0, 0);
          this.fx.burst('default', pt.x, pt.y, 10, 260, ['#FFF3DC', '#F2C98A', '#FF8FA3'], 0.5, 4, 500, 60);
          this.fx.spawn('ring', pt.x, pt.y, 0, 0, 0.35, this.renderer.layout.grid.cellSize * 0.5, '#FFFFFF', 0, 0);
          if (s.status === 'playing') this.fx.text('+1', pt.x, pt.y - 14, '#FFE58A', '#7A3D00', 22, 0.9);
        }
      }
      if (popped && s.status === 'playing' && s.time > 0.05) {
        this.save.coins += popped;
        this.persistSave();
        if (this.platform) this.platform.earnCoins(popped, 'button');
        // a coin flies from each popped button to the HUD wallet
        const cr = this.canvas.getBoundingClientRect();
        for (const b of s.buttons) {
          if (!b.popped || b.coinFlown) continue;
          b.coinFlown = true;
          const pt = this.renderer.cellCenter(b.r, b.c);
          this.flyCoins({ x: cr.left + (this.renderer.ox || 0) + pt.x, y: cr.top + pt.y }, 1, 1);
        }
      }
    }

    // ---- chameleon thread: shows its true color on even clears (+ its phase), else `alt`
    liveColor(a) {
      if (!a.cham) return a.color;
      return ((this.state.cleared | 0) + a.cham.p) % 2 === 0 ? a.color : a.cham.alt;
    }
    // dock entries: color id, 'rainbow' or a parked chameleon 'true~alt~p'
    entryTrue(d) {
      const k = d.indexOf('~');
      return k < 0 ? d : d.slice(0, k);
    }
    entryShows(d) {
      if (d.indexOf('~') < 0) return d;
      const [t, alt, p] = d.split('~');
      return ((this.state.cleared | 0) + (p | 0)) % 2 === 0 ? t : alt;
    }
    entryOf(a) {
      return a.cham ? a.color + '~' + a.cham.alt + '~' + a.cham.p : this.liveColor(a);
    }

    // free to go: not blocked, and a stitched partner isn't blocked either
    canLaunch(a) {
      if (a.removing || this.findBlocker(a)) return false;
      const m = this.partnerOf(a);
      return !m || !this.findBlocker(m);
    }

    // would this rope (and its stitched partner) wind straight onto holder spools?
    allToBoxes(a) {
      const m = this.partnerOf(a);
      const t = this.placeTargets(m ? [a, m] : [a]);
      return !!t && t.every((x) => x === 'box');
    }

    // Mystery ropes show their color once nothing blocks them
    revealFreeRopes() {
      for (const a of this.state.arrows) {
        if (a.hidden && !a.removing && !this.findBlocker(a)) {
          a.hidden = false;
          a.revealAnim = 1;
          const bt = this.renderer.boardTrack(a, this.state);
          const mid = global.ArrowRenderer.pointAt(bt.path, bt.ropeLen * 0.5);
          if (this.fx) {
            const c = global.ArrowColors.get(this.liveColor(a));
            this.fx.burst('glint', mid.x, mid.y, 4, 60, '#FFFFFF', 0.6, 10, 0, 0);
            this.fx.burst('puff', mid.x, mid.y, 5, 50, c.light, 0.5, 8, 0, 0);
          }
        }
      }
    }

    // Rainbow thread goes to the first open holder still short of ropes of its own color
    findOpenBoxIndex(colorId) {
      const boxes = this.state.activeBoxes;
      const wild = colorId === RAINBOW;
      for (let i = 0; i < boxes.length; i++) {
        const b = boxes[i];
        if (!b || b.leaving || b.lock > 0 || b.filled + b.pending >= b.cap) continue;
        if (wild ? this.colorNeed(b.color) > 0 : b.color === colorId) return i;
      }
      return -1;
    }

    // spools of `color` still to fill minus ropes of that color still to come
    // (> 0 means a rainbow rope is standing in for one of them)
    colorNeed(color) {
      const s = this.state;
      let spools = 0;
      for (const b of s.activeBoxes) if (b && b.color === color) spools += Math.max(0, b.cap - b.filled - b.pending);
      s.boxQueue.forEach((q, i) => { if (q === color) spools += s.boxCaps[i] || 3; });
      let ropes = 0;
      for (const a of s.arrows) if (!a.removing && a.color === color) ropes++;
      for (let i = 0; i < s.dock.length; i++) {
        if (s.dock[i] && this.entryTrue(s.dock[i]) === color) ropes++;
        if (s.dockIncoming[i] && this.entryTrue(s.dockIncoming[i]) === color) ropes++;
      }
      return spools - ropes;
    }

    findOpenDockIndex() {
      const s = this.state;
      for (let i = 0; i < s.dock.length; i++) {
        if (s.dock[i] === null && !s.dockIncoming[i] && !s.dockOutgoing[i]) return i;
      }
      return -1;
    }

    onRopeArriveBox(box, boxIdx, slotIdx) {
      const s = this.state;
      if (s.activeBoxes[boxIdx] !== box) return;
      box.pending = Math.max(0, box.pending - 1);
      box.filled++;
      box.wind[slotIdx] = 1;
      box.slotPop[slotIdx] = 1;
      if (box.filled < box.cap) this.sound.play('place' + Math.min(3, box.filled));

      const spool = this.renderer.slotsFor(boxIdx, box)[slotIdx];
      this.fxWind(spool.x, spool.yBase - spool.sh * 0.5, box.color);
      if (box.filled >= box.cap) {
        box.popAnim = 1;
        box.completeTimer = 0.32;
        this.sound.play('boxClear');
        if (this.platform) this.platform.haptic('bump');
        const rect = this.renderer.layout.boxRects[boxIdx];
        this.fxHolderClear(rect, box.color);
      } else {
        this.checkWinOrLose();
      }
    }

    replaceBox(boxIdx) {
      const s = this.state;
      s.cleared = (s.cleared | 0) + 1; // chameleon thread flips
      if (s.arrows.some((a) => a.cham && !a.removing) || s.dock.some((d) => d && d.indexOf('~') > 0)) s.chamFlip = 1;
      if (s.boxQueue.length > 0) {
        const lock = s.boxLocks.shift();
        // a locked holder arriving after the board is empty opens straight away (no soft-lock)
        const cap = s.boxCaps.shift();
        s.activeBoxes[boxIdx] = this.newBox(s.boxQueue.shift(), s.arrows.some((a) => !a.removing) ? lock : 0, cap);
        if (!s.activeBoxes[boxIdx].lock) this.pullMatchingFromDock(boxIdx);
      } else {
        s.activeBoxes[boxIdx] = null;
      }
      // other open holders take parked chameleons that just flipped to their color
      for (let i = 0; i < s.activeBoxes.length; i++) if (i !== boxIdx) this.pullChameleons(i);
      this.checkWinOrLose();
    }

    onRopeArriveDock(dockIdx, colorId, ropeLen) {
      const s = this.state;
      s.dockIncoming[dockIdx] = null;
      s.dock[dockIdx] = colorId;
      s.dockLen[dockIdx] = ropeLen;
      s.dockWind[dockIdx] = 1;
      s.dockPop[dockIdx] = 1;
      this.sound.play('dock');
      this.coachFirstPin();
      const pin = this.renderer.layout.dockSlots[dockIdx];
      if (this.fx) {
        const c = global.ArrowColors.get(this.entryShows(colorId));
        this.fx.burst('default', pin.x, pin.yBase - pin.sh * 0.5, 6, 120, [c.fill, c.light], 0.45, 3, 300, 40);
      }
      const free = s.dock.filter((d, i) => d === null && !s.dockIncoming[i]).length;
      this.coachLowPins(free);
      if (free === 1 && !s.warnedLastPin && this.fx) {
        s.warnedLastPin = true;
        this.fx.text('Last pin!', pin.x < this.renderer.width / 2 ? this.renderer.width * 0.5 : this.renderer.width * 0.5, pin.yBase + pin.sw * 0.2, '#FFB703', '#7A3D00', 26, 1.2);
      }

      // a parked chameleon only goes while it shows its true color (its disguise has no holder)
      const shows = this.entryShows(colorId);
      const boxIdx = shows === this.entryTrue(colorId) ? this.findOpenBoxIndex(shows) : -1;
      if (boxIdx !== -1) {
        this.transferDockToBox(dockIdx, boxIdx);
      } else {
        this.checkWinOrLose();
      }
    }

    pullMatchingFromDock(boxIdx) {
      const s = this.state;
      const box = s.activeBoxes[boxIdx];
      if (!box) return;
      for (let i = 0; i < s.dock.length; i++) {
        if (box.filled + box.pending >= box.cap) break;
        if (s.dock[i] === box.color) {
          this.transferDockToBox(i, boxIdx);
        }
      }
      this.pullChameleons(boxIdx);
      // then rainbow thread parked on the dock, if this color is short
      for (let i = 0; i < s.dock.length; i++) {
        if (box.filled + box.pending >= box.cap) break;
        if (s.dock[i] === RAINBOW && this.colorNeed(box.color) > 0) {
          this.transferDockToBox(i, boxIdx);
        }
      }
    }

    // parked chameleons currently showing this holder's (true) color
    pullChameleons(boxIdx) {
      const s = this.state;
      const box = s.activeBoxes[boxIdx];
      if (!box || box.lock > 0 || box.leaving) return;
      for (let i = 0; i < s.dock.length; i++) {
        if (box.filled + box.pending >= box.cap) break;
        const d = s.dock[i];
        if (d && d.indexOf('~') > 0 && this.entryTrue(d) === box.color && this.entryShows(d) === box.color) this.transferDockToBox(i, boxIdx);
      }
    }

    // Unwind a rope from a dock spool and wind it onto a box spool
    transferDockToBox(dockIdx, boxIdx) {
      const s = this.state;
      const box = s.activeBoxes[boxIdx];
      const colorId = s.dock[dockIdx];
      if (!box || !colorId) return;

      s.dock[dockIdx] = null;
      s.dockOutgoing[dockIdx] = colorId;
      const slotIdx = Math.min(box.cap - 1, box.filled + box.pending);
      box.pending++;

      const layout = this.renderer.layout;
      const from = layout.dockSlots[dockIdx];
      const to = this.renderer.slotsFor(boxIdx, box)[slotIdx];
      const path = this.renderer.transferTrack(
        global.ArrowRenderer.spoolEntry(from, 0.5),
        global.ArrowRenderer.spoolEntry(to, 0)
      );
      const turnH = (to.coilBottom - to.coilTop) / global.ArrowRenderer.COIL_TURNS;
      s.flyingRopes.push({
        kind: 'transfer',
        color: this.entryShows(colorId),
        path,
        ropeLen: s.dockLen[dockIdx] || layout.grid.cellSize * 2,
        boardLen: 0,
        h: 0,
        v: 200,
        endWidth: Math.max(3, turnH * 1.15),
        onUnwind: (f) => { s.dockWind[dockIdx] = f; },
        onWind: (f) => { box.wind[slotIdx] = f; },
        onArrive: () => {
          s.dockOutgoing[dockIdx] = null;
          s.dockWind[dockIdx] = 0;
          this.onRopeArriveBox(box, boxIdx, slotIdx);
        }
      });
    }

    // ------------------------------------------------------------ analytics helpers (Firebase through platform.js)
    // Fail screen: what the player did (coins / video / paid_pack / retry). Closing the app there shows up as
    // app_leave { popup: 'overlayFail' }.
    trackFailChoice(choice) {
      const s = this.state;
      if (!this.platform || !s) return;
      this.platform.track('fail_choice', { choice, level: s.level, attempt: s.attempt, reason: s.failReason || 'pins', continues: s.continues });
    }

    // The player wanted something they could not pay for with coins: the moment the coin shop sells best.
    trackShortCoins(item, price) {
      if (!this.platform) return;
      this.platform.track('insufficient_coins', { item, price, coins: this.save.coins, level: this.state ? this.state.level : this.save.level });
    }

    // App sent to the background (closed, switched away, phone locked): where players leave.
    trackBackground() {
      if (!this.platform) return;
      const s = this.state;
      const inLevel = this.screen === 'game' && s;
      const popup = document.querySelector('.overlay.open');
      // not "app_background": Firebase reserves that name and drops the event
      this.platform.track('app_leave', {
        screen: this.screen || 'boot', level: inLevel ? s.level : this.save.level,
        status: inLevel ? s.status : 'none', seconds: inLevel ? Math.round(s.time) : 0,
        popup: popup ? popup.id : 'none', ad: this.adMuted ? 'yes' : 'no' // yes = a video ad covers the game, not a real exit
      });
    }

    // Firebase user properties (labels on the player, every report can be split by them).
    // Register each one in Firebase > Custom definitions (user scope). platform.js only sends changes, and only
    // once the player allowed analytics.
    syncUserProps() {
      if (!this.platform || !this.platform.setUserProps) return;
      const sv = this.save;
      const lv = sv.level || 1;
      const lo = Math.floor((lv - 1) / 10) * 10 + 1;
      const iap = sv.iap || {};
      const paid = !!iap.paid || Object.keys(iap.given || {}).length > 0;
      const HS = global.HSCore;
      const v = (sv.stats && sv.stats.videos) | 0;
      this.platform.setUserProps({
        max_level: lv > 200 ? '200+' : lo + '-' + (lo + 9),
        is_payer: paid ? 'yes' : 'no',
        has_no_ads: HS && HS.Ads && HS.Ads.noAds && HS.Ads.noAds() ? 'yes' : 'no',
        video_watcher: v === 0 ? 'none' : v < 10 ? 'some' : v < 50 ? 'regular' : 'heavy',
        coin_balance: sv.coins < 100 ? 'low' : sv.coins < 500 ? 'mid' : 'high'
      });
    }

    checkWinOrLose() {
      const s = this.state;
      if (s.status !== 'playing') return;

      // Win: all arrows removed, all boxes cleared, no tokens flying
      const anyArrowsLeft = s.arrows.some((a) => !a.removing);
      const anyBoxesLeft = s.activeBoxes.some((b) => b !== null) || s.boxQueue.length > 0;
      if (!anyArrowsLeft && !anyBoxesLeft && s.flyingRopes.length === 0) {
        s.status = 'won';
        s.mode = null;
        if (this.platform) { this.platform.gameplayStop(); this.platform.levelCompleted(s.level); }
        const stars = s.continues > 0 ? 1 : s.starBoosters > 0 ? 2 : 3;
        for (const k of Object.keys(BOOSTERS)) if (this.save.seen['new_' + k] === s.level) delete this.save.seen['new_' + k];
        const firstClear = s.level >= this.save.level;
        const reward = firstClear ? levelReward(s.level) : Math.max(3, Math.ceil(levelReward(s.level) / 3));
        const bonus = stars === 3 && (this.save.stars[s.level] || 0) < 3 ? 5 : 0;
        this.save.stars[s.level] = Math.max(this.save.stars[s.level] || 0, stars);
        if (stars === 3 && this.platform) this.platform.happyTime();
        this.displayCoins = this.save.coins;
        this.save.level = Math.max(this.save.level, s.level + 1);
        this.save.coins += reward + bonus;
        this.persistSave();
        if (this.platform) {
          this.platform.levelEnd(s.level, true, {
            stars, moves: s.moves, seconds: Math.round(s.time), boosters_used: s.boostersUsed,
            continues: s.continues, hearts_left: s.heartsOn ? s.hearts : null, first_clear: firstClear,
            attempt: s.attempt, first_try: s.attempt === 1
          });
          this.platform.earnCoins(reward + bonus, 'level_win');
          this.syncUserProps();
          if (s.level === 1 && firstClear) this.platform.tutorialComplete();
        }
        this.sound.play('win');
        if (this.platform) this.platform.haptic('success');
        // Picture reveal: the cleared silhouette lights up as the object it depicts
        s.reveal = { t: 0, speed: s.level <= T('win.fastUntil', 10) ? 1.5 : 1 };
        s.toast = s.name ? { text: s.name + '!', t: 2.4, big: true } : null;
        const token = this.levelToken;
        const fast = s.level <= T('win.fastUntil', 10);
        s.wonAt = performance.now();
        const b = this.renderer.layout.board;
        for (let i = 0; i < (fast ? 2 : 6); i++) {
          setTimeout(() => {
            if (this.levelToken !== token || !this.fx) return;
            const x = b.x + b.w * (0.2 + Math.random() * 0.6), y = b.y + b.h * (0.2 + Math.random() * 0.6);
            this.fx.burst('glint', x, y, 4, 60, '#FFFFFF', 0.8, 12, 0, 0);
            this.fx.burst('star', x, y, 5, 260, ['#FFD23F', '#FFF2A8'], 0.7, 7, 500, 80);
          }, (fast ? 350 : 650) + i * 230);
        }
        setTimeout(() => {
          if (this.levelToken !== token) return;
          this.sound.play('welldone', 0.7);
        }, fast ? 450 : 900);
        s.openWin = () => {
          if (this.levelToken !== token || !s.openWin) return;
          s.openWin = null;
          clearTimeout(s.winTimer);
          this.showWin(stars, reward, bonus, fast);
        };
        s.winTimer = setTimeout(s.openWin, fast ? 1000 : 2600);
        return;
      }

      if (this.settleStuckChameleon()) return;
      this.checkLoseCondition();
    }

    // Chameleon dead end: a parked chameleon only flips when a holder clears, and its disguise color has no
    // holder. If no open holder can be finished any more without it (e.g. the last holder needs exactly this
    // rope), nothing could ever clear, so it settles on its true color and goes to its holder.
    // ArrowSolver applies the same rule (settleStuck), so hints and level checks agree.
    // Returns true when it moved a rope (that move calls checkWinOrLose again when it lands).
    settleStuckChameleon() {
      const s = this.state;
      if (!s || s.status !== 'playing') return false;
      const parked = [];
      for (let i = 0; i < s.dock.length; i++) {
        const d = s.dock[i];
        if (d && d.indexOf('~') > 0 && !s.dockOutgoing[i] && this.entryShows(d) !== this.entryTrue(d)) parked.push(i);
      }
      if (!parked.length) return false;
      // wait until everything has landed: ropes flying, holders filling or clearing, pins busy
      const busy = s.flyingRopes.length > 0 || s.dockIncoming.some((x) => x) || s.dockOutgoing.some((x) => x) ||
        s.activeBoxes.some((b) => b && (b.pending > 0 || b.completeTimer >= 0 || b.leaving));
      if (busy) {
        clearTimeout(this.chamSettleTimer);
        const token = this.levelToken;
        this.chamSettleTimer = setTimeout(() => { if (this.levelToken === token) this.checkWinOrLose(); }, 250);
        return false;
      }
      const board = s.arrows.filter((a) => !a.removing);
      const open = s.activeBoxes.filter((b) => b && !(b.lock > 0));
      // a locked holder still opens while ropes leave the board: not a dead end yet
      if (board.length && s.activeBoxes.some((b) => b && b.lock > 0)) return false;
      const finishable = (b) => {
        let have = 0;
        for (const a of board) if (a.color === b.color || a.color === RAINBOW) have++;
        for (const d of s.dock) if (d && (d === b.color || d === RAINBOW || (d.indexOf('~') > 0 && this.entryShows(d) === b.color))) have++;
        return have >= b.cap - b.filled;
      };
      if (!open.length || open.some(finishable)) return false;
      for (const i of parked) {
        const color = this.entryTrue(s.dock[i]);
        const boxIdx = this.findOpenBoxIndex(color);
        if (boxIdx === -1) continue;
        s.dock[i] = color; // settled: a plain rope of its true color from now on
        this.transferDockToBox(i, boxIdx);
        const name = (global.ArrowColors.get(color) || {}).name || color;
        s.toast = { text: 'The Chameleon settles on ' + String(name).toLowerCase() + '!', t: 1.8 };
        this.sound.play('sparkle');
        const pin = this.renderer.layout && this.renderer.layout.dockSlots[i];
        if (pin && this.fx) {
          const c = global.ArrowColors.get(color);
          this.fx.burst('star', pin.x, pin.yBase - pin.sh * 0.5, 8, 200, [c.fill, c.light, '#FFFFFF'], 0.6, 6, 300, 60);
        }
        return true;
      }
      return false;
    }

    checkLoseCondition() {
      const s = this.state;
      if (s.status !== 'playing' || s.flyingRopes.length > 0) return;
      if (s.activeBoxes.some((b) => b && (b.completeTimer >= 0 || b.leaving))) return;

      const dockFull = s.dock.every((slot) => slot !== null);
      if (!dockFull) return;

      // Dock is full: check if ANY unblocked arrow on the board can go directly into an active box
      const activeArrows = s.arrows.filter((a) => !a.removing);
      for (const a of activeArrows) {
        if (this.canLaunch(a) && this.allToBoxes(a)) {
          return; // Still has a valid move!
        }
      }

      this.triggerLose();
    }

    // Store app: body.home-covered while a popup is open, so the home screen's endless CSS animations wait
    // behind it (index.html). Portal and dev builds keep moving, like the sky behind the win popup.
    watchPopups() {
      if (!global.MutationObserver || !(global.Quality && global.Quality.app)) return;
      const mo = new MutationObserver(() => document.body.classList.toggle('home-covered', !!document.querySelector('.overlay.open')));
      document.querySelectorAll('.overlay').forEach((o) => mo.observe(o, { attributes: true, attributeFilter: ['class'] }));
    }

    // ------------------------------------------------------------ hearts
    updateHeartsUI(brokeIdx) {
      const s = this.state;
      const row = document.getElementById('hudHearts');
      if (!row) return;
      const on = !!(s && s.heartsOn);
      row.classList.toggle('on', on);
      if (!on) return;
      row.querySelectorAll('svg').forEach((el, i) => {
        el.classList.toggle('lost', i >= s.hearts);
        // the wrapper beats, the svg keeps its shadow (no filter on a moving element)
        el.parentNode.classList.toggle('beat', s.hearts === 1 && i === 0);
        if (i === brokeIdx) { el.classList.remove('break'); void el.getBoundingClientRect(); el.classList.add('break'); }
      });
    }

    // make a booster button pulse for ms (one timer per button, so overlapping calls don't cut it short)
    pulseBooster(key, ms) {
      const btn = document.querySelector('.booster-tray .booster[data-booster="' + key + '"]');
      if (!btn) return;
      this.pulseTimers = this.pulseTimers || {};
      clearTimeout(this.pulseTimers[key]);
      btn.classList.add('pulse');
      this.pulseTimers[key] = setTimeout(() => btn.classList.remove('pulse'), ms);
    }

    loseHeart() {
      const s = this.state;
      if (!s || !s.heartsOn || s.status !== 'playing' || s.hearts <= 0) return;
      s.hearts--;
      this.updateHeartsUI(s.hearts);
      this.sound.play('fail', 0.35);
      if (this.platform) this.platform.haptic('error');
      if (s.hearts === 0) {
        s.failReason = 'hearts';
        const token = this.levelToken;
        setTimeout(() => { if (this.levelToken === token && s.status === 'playing') this.triggerLose(); }, 380);
        return;
      }
      if (s.hearts === 1) {
        s.toast = { text: 'Last heart! Not sure? Use a 💡 Hint', t: 2.4, kind: 'warn' };
        this.pulseBooster('hint', 4500);
      } else {
        s.toast = { text: 'That rope is blocked! You lost a heart', t: 1.6, kind: 'warn' };
      }
    }

    triggerLose() {
      const s = this.state;
      s.status = 'lost';
      s.mode = null;
      if (this.platform) {
        this.platform.gameplayStop();
        this.platform.levelFailed(s.level);
        const left = s.boxQueue.length + s.activeBoxes.filter((b) => b && !b.leaving).length;
        this.platform.levelEnd(s.level, false, {
          reason: s.failReason || 'pins', moves: s.moves, seconds: Math.round(s.time), boosters_used: s.boostersUsed,
          continues: s.continues, holders_done: Math.max(0, s.queueTotal - left), holders_total: s.queueTotal,
          attempt: s.attempt
        });
      }
      this.sound.play('fail');
      // out of hearts already buzzed in loseHeart(); out of pins buzzes here
      if (this.platform && s.failReason !== 'hearts') this.platform.haptic('error');
      const token = this.levelToken;
      setTimeout(() => {
        if (this.levelToken !== token) return;
        this.showFail();
      }, 450);
    }

    // ------------------------------------------------------------ popups
    // fast (first levels, Tuning win.fastUntil): NEXT LEVEL comes in while the stars still land. A tap on the
    // popup shows the buttons at once on every level (skipWin).
    showWin(stars, reward, bonus, fast) {
      const s = this.state;
      const $ = (id) => document.getElementById(id);
      const token = this.levelToken;
      const later = (ms, fn) => setTimeout(() => { if (this.levelToken === token) fn(); }, ms);
      this.sharpPicture($('winPicture'), 252);
      global.ArrowRenderer.drawPicture($('winPicture'), s.mask, s.art);
      const article = s.name && /^[aeiou]/i.test(s.name) ? 'an ' : 'a ';
      $('winTitle').textContent = s.name ? 'You made ' + article + s.name + '!' : 'Level complete!';
      $('winSubtitle').textContent = 'Level ' + s.level + (stars === 3 && !s.boostersUsed ? ' · no boosters used' : '');
      $('winCoins').textContent = '0';
      $('winBonusVal').textContent = bonus;
      $('winBonus').classList.remove('show');
      // PERFECT +5 only the first time a level gets 3 stars; without it the coin line stays centred
      $('winBonus').style.display = bonus ? '' : 'none';
      $('winButtons').classList.remove('show');
      this.stopMultiplier();
      $('winMult').classList.remove('show', 'claimed');
      this.winBase = reward;
      const starEls = $('winStars').querySelectorAll('svg');
      starEls.forEach((el) => el.classList.remove('on'));
      if (this.guide) this.guide.onWin();
      $('overlayWin').classList.add('open');
      $('hudCoinPill').classList.add('raised');
      this.sound.play('popup');
      // Store app: the sky barely shows through the win popup's dark backdrop, so it stops once the
      // popup is in (frees the GPU for the confetti and fireworks). Portals keep it moving.
      if (global.Quality && global.Quality.app) later(700, () => this.holdSkyForWin());
      if (global.UiFx) {
        global.UiFx.confettiCannons();
        later(300, () => global.UiFx.fireworks(2200));
      }
      // stars one by one
      const star0 = fast ? 200 : 350, starGap = fast ? 150 : 260;
      for (let i = 0; i < 3; i++) {
        later(star0 + i * starGap, () => {
          if (i >= stars) return;
          starEls[i].classList.add('on');
          this.sound.play('star' + (i + 1));
          if (global.UiFx) {
            const p = global.UiFx.at(starEls[i]);
            global.UiFx.starBurst(p.x, p.y, i === 1 ? 1.2 : 0.9);
          }
        });
      }
      // coin count-up, then coins fly into the wallet
      const t0 = star0 + 3 * starGap + (fast ? 0 : 80);
      const total = reward + bonus;
      later(t0, () => {
        const start = performance.now();
        const dur = 650;
        const step = (now) => {
          if (this.levelToken !== token) return;
          const k = Math.min(1, (now - start) / dur);
          $('winCoins').textContent = Math.round(reward * (1 - Math.pow(1 - k, 3)));
          if (k < 1) requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
        for (let i = 0; i < 6; i++) later(i * 100, () => this.sound.play('tick', 0.35));
      });
      if (bonus) later(t0 + 750, () => {
        $('winBonus').classList.add('show');
        this.sound.play('combo', 0.6);
        if (global.UiFx) {
          const p = global.UiFx.at($('winBonus'));
          global.UiFx.sparkles(p.x, p.y, { count: 10, radius: 40 });
        }
      });
      later(t0 + (bonus ? 950 : 700), () => this.flyCoins($('winReward').querySelector('img'), total, 8));
      s.winButtons = () => {
        if (this.levelToken !== token || !s.winButtons) return;
        s.winButtons = null;
        $('winButtons').classList.add('show');
        this.startMultiplier();
      };
      s.winShownAt = performance.now();
      later(fast ? 500 : t0 + (bonus ? 1150 : 850), () => s.winButtons && s.winButtons());
    }

    // A tap during the win show goes on at once: picture on the board -> popup, popup -> its buttons.
    // The short waits keep the last rope tap (or a double tap) from skipping something not seen yet.
    skipWin() {
      const s = this.state;
      if (!s || s.status !== 'won') return;
      const now = performance.now();
      if (s.openWin) { if (now - s.wonAt > 350) s.openWin(); }
      else if (s.winButtons && now - s.winShownAt > 250) s.winButtons();
    }

    // ------------------------------------------------------------ win: lucky multiplier (rewarded)
    // A needle sweeps over x2 x3 x5 x3 x2; "CLAIM xN" watches a video and multiplies the level coins.
    startMultiplier() {
      const panel = document.getElementById('winMult');
      const ok = this.adRewards && this.adRewards.available() && this.adRewards.left('multiplier') > 0 && this.winBase > 0 &&
        this.state && this.state.level >= T('ads.multiplierMinLevel', 5); // first levels: just stars, coins, NEXT LEVEL
      panel.classList.toggle('show', !!ok);
      if (!ok) return;
      const MULTS = [2, 3, 5, 3, 2];
      const needle = document.getElementById('multNeedle');
      // The needle is a Web Animation of transform, so the compositor moves it. Moving it with `left`
      // made the browser lay out and repaint the win card on every frame (and setting a transform from
      // JS still re-ran style every frame). The frame loop only reads the animation's time to know which
      // multiplier is under the needle, so the claimed value always matches what the player sees.
      // The bar's width is read here and after a resize, never inside the frame loop.
      const bar = needle.parentElement;
      const SWEEP = 1500; // ms per side
      const animate = (from) => {
        if (this.multAnim) this.multAnim.cancel();
        this.multAnim = null;
        if (!needle.animate) return;
        this.multAnim = needle.animate(
          [{ transform: 'translateX(0px)' }, { transform: 'translateX(' + bar.clientWidth + 'px)' }],
          { duration: SWEEP, iterations: Infinity, direction: 'alternate', easing: 'linear' }
        );
        if (from) this.multAnim.currentTime = from;
      };
      animate(0);
      this.multResize = () => animate(this.multAnim ? this.multAnim.currentTime : 0);
      window.addEventListener('resize', this.multResize);
      const t0 = performance.now();
      const step = (now) => {
        const ms = this.multAnim ? Number(this.multAnim.currentTime) || 0 : now - t0;
        const ph = (ms / SWEEP) % 2;
        const x = ph < 1 ? ph : 2 - ph; // 0..1..0
        if (!this.multAnim) needle.style.transform = 'translateX(' + (x * bar.clientWidth).toFixed(1) + 'px)'; // no Web Animations
        const m = MULTS[Math.min(MULTS.length - 1, Math.floor(x * MULTS.length))];
        if (m !== this.multNow) {
          this.multNow = m;
          document.getElementById('multVal').textContent = m;
          document.getElementById('multCoins').textContent = this.winBase * m;
          panel.querySelectorAll('.mult-bar span').forEach((el, i) => el.classList.toggle('on', MULTS[i] === m && Math.floor(x * MULTS.length) === i));
        }
        this.multRaf = requestAnimationFrame(step);
      };
      this.multNow = 0;
      this.multRaf = requestAnimationFrame(step);
    }

    stopMultiplier() {
      if (this.multRaf) cancelAnimationFrame(this.multRaf);
      this.multRaf = 0;
      if (this.multAnim) this.multAnim.pause(); // the needle stays where it stopped
      if (this.multResize) window.removeEventListener('resize', this.multResize);
      this.multResize = null;
    }

    claimMultiplier() {
      if (!this.multRaf || !this.adRewards) return;
      this.sound.play('button');
      this.stopMultiplier();
      const m = this.multNow || 2;
      const token = this.levelToken;
      this.adRewards.watch('multiplier').then((ok) => {
        if (this.levelToken !== token || !document.getElementById('overlayWin').classList.contains('open')) return;
        if (!ok) { this.startMultiplier(); return; }
        const extra = this.winBase * (m - 1);
        this.save.coins += extra;
        this.persistSave();
        if (this.platform) this.platform.earnCoins(extra, 'win_multiplier');
        const panel = document.getElementById('winMult');
        panel.classList.add('claimed');
        document.getElementById('multDone').textContent = '×' + m + '!  +' + extra;
        document.getElementById('winCoins').textContent = this.winBase * m;
        this.flyCoins(document.getElementById('btnWinMult'), extra, 10);
        this.sound.play('star3');
        if (global.UiFx) {
          const p = global.UiFx.at(panel);
          global.UiFx.starBurst(p.x, p.y, 1.1);
        }
      });
    }

    holdSkyForWin() {
      if (!this.sky || !document.getElementById('overlayWin').classList.contains('open')) return;
      this.skyHeldByWin = true;
      this.sky.stop();
    }

    // the win popup is gone (closed, new level, screen change): the sky runs again
    releaseWinSky() {
      if (!this.skyHeldByWin) return;
      this.skyHeldByWin = false;
      if (!this.wipeCovered && !this.adMuted) this.startSky();
    }

    closeWin() {
      this.releaseWinSky();
      this.stopMultiplier();
      document.getElementById('overlayWin').classList.remove('open');
      document.getElementById('hudCoinPill').classList.remove('raised');
      if (global.UiFx) global.UiFx.clear();
      this.displayCoins = null;
      this.updateCoinsUI();
    }

    // Coins fly from an element into the HUD wallet, which counts up as they land
    // the coin pill on the screen that is showing (game HUD, or the home top bar)
    activeCoinPill() {
      if (document.getElementById('screenGame').classList.contains('active')) return document.getElementById('hudCoinPill');
      if (this.screen === 'room') return document.querySelector('#screenRoom .coin-pill');
      return document.querySelector('#screenHome .coin-pill') || document.getElementById('hudCoinPill');
    }

    // Coins fly from `from` (an element, or a {x, y} point in page coordinates) into the visible coin
    // pill, which counts up as they land. Call it AFTER adding `amount` to save.coins. Used by the
    // win screen, daily gift, album rewards and popped buttons.
    flyCoins(from, amount, count) {
      count = Math.max(1, Math.min(count || 6, 10));
      const shell = document.querySelector('.app-shell');
      const pill = this.activeCoinPill();
      const target = pill.querySelector('img');
      const sr = shell.getBoundingClientRect();
      const a = from && from.getBoundingClientRect ? from.getBoundingClientRect() : { left: from.x, top: from.y, width: 0, height: 0 };
      const b = target.getBoundingClientRect();
      const start = this.displayCoins == null ? this.save.coins - amount : this.displayCoins;
      this.displayCoins = start;
      this.updateCoinsUI();
      // lift the pill above any open popup while the coins land (home top bar / game HUD)
      const lift = pill.closest('.home-top') || pill;
      lift.classList.add('raised');
      this.coinFlights = (this.coinFlights || 0) + 1;
      const spread = count > 1 ? 1 : 0.3;
      let landed = 0;
      for (let i = 0; i < count; i++) {
        const img = document.createElement('img');
        img.src = 'assets/UI/Icon-Coin-Button.svg';
        img.className = 'fly-coin';
        const x0 = a.left - sr.left + a.width / 2 - 15 + (Math.random() - 0.5) * 30 * spread;
        const y0 = a.top - sr.top + a.height / 2 - 15 + (Math.random() - 0.5) * 20 * spread;
        const x1 = b.left - sr.left + b.width / 2 - 15;
        const y1 = b.top - sr.top + b.height / 2 - 15;
        const mx = (x0 + x1) / 2 + (Math.random() - 0.5) * 160 * spread;
        const my = Math.min(y0, y1) - 60 - Math.random() * 60 * spread;
        img.style.left = '0px';
        img.style.top = '0px';
        shell.appendChild(img);
        const anim = img.animate(
          [
            { transform: 'translate(' + x0 + 'px,' + y0 + 'px) scale(0.4)', opacity: 0 },
            { transform: 'translate(' + x0 + 'px,' + (y0 - 20) + 'px) scale(1.2)', opacity: 1, offset: 0.15 },
            { transform: 'translate(' + mx + 'px,' + my + 'px) scale(1)', opacity: 1, offset: 0.55 },
            { transform: 'translate(' + x1 + 'px,' + y1 + 'px) scale(0.8)', opacity: 1 }
          ],
          { duration: 750 + i * 70, delay: i * 55, easing: 'cubic-bezier(0.45, 0, 0.55, 1)', fill: 'forwards' }
        );
        anim.onfinish = () => {
          img.remove();
          landed++;
          this.displayCoins = Math.min(this.save.coins, Math.round(start + (amount * landed) / count));
          this.updateCoinsUI(true);
          this.sound.play('coin', 0.4);
          if (landed < count) return;
          if (global.UiFx) {
            const p = global.UiFx.at(target);
            global.UiFx.sparkles(p.x, p.y, { count: 8, radius: 26 });
          }
          // last flight done: show the real total again and drop the lifted pill
          if (--this.coinFlights <= 0) {
            this.coinFlights = 0;
            if (!document.getElementById('overlayWin').classList.contains('open')) {
              this.displayCoins = null;
              lift.classList.remove('raised');
            } else {
              this.displayCoins = this.save.coins;
            }
            this.updateCoinsUI();
          }
        };
      }
    }

    showFail() {
      const s = this.state;
      const $ = (id) => document.getElementById(id);
      const done = Math.max(0, s.queueTotal - s.boxQueue.length - s.activeBoxes.filter((b) => b && !b.leaving).length);
      $('failProgressText').textContent = done + ' / ' + s.queueTotal + ' holders';
      const ratio = done / Math.max(1, s.queueTotal);
      $('failProgressLabel').textContent = ratio >= 0.6 ? 'So close!' : ratio >= 0.3 ? 'Halfway there!' : 'Keep trying!';
      $('failProgress').style.width = '0%';
      const hearts = s.failReason === 'hearts';
      $('failRibbon').textContent = hearts ? 'OUT OF HEARTS!' : 'OUT OF PINS!';
      $('continueAdText').textContent = hearts ? '+3 ❤ FREE' : '+1 PIN FREE';
      $('continueText').textContent = hearts ? '+3 ❤' : '+1 PIN';
      const price = continuePrice(s.continues);
      const room = hearts || s.dock.length < s.baseDock + MAX_EXTRA_SPOOLS;
      const coinOk = this.save.coins >= price && room;
      const adOk = room && !!(this.adRewards && this.adRewards.available() && this.adRewards.left('continue') > 0);
      // short of coins: "300 coins + continue" for real money (iapStore.js), only where Play Billing exists
      const iapOk = this.iap ? this.iap.syncFail(this.save.coins < price, room, hearts) : false;
      if (room && this.save.coins < price) this.trackShortCoins('continue', price);
      if (this.iap) this.iap.onFail();
      const canContinue = coinOk || adOk || iapOk;
      $('continuePrice').textContent = price;
      $('btnContinue').disabled = !coinOk;
      $('btnContinueAd').style.display = adOk ? '' : 'none';
      $('btnContinueAd').classList.toggle('pulse', adOk);
      const wrap = $('continueWrap');
      wrap.classList.remove('expired');
      $('btnContinue').classList.toggle('pulse', coinOk && !adOk);
      $('overlayFail').classList.add('open');
      this.sound.play('popup');
      requestAnimationFrame(() => ($('failProgress').style.width = Math.round((done / Math.max(1, s.queueTotal)) * 100) + '%'));
      this.stopCountdown();
      const cd = $('countdown');
      cd.classList.remove('run');
      void cd.offsetWidth;
      // the timer has its own row above the buttons: remove it entirely when there is nothing to continue
      if (!canContinue) {
        cd.style.display = 'none';
        return;
      }
      cd.style.display = '';
      cd.classList.add('run');
      let n = 10;
      $('countdownNum').textContent = n;
      this.countdownTimer = setInterval(() => {
        n--;
        $('countdownNum').textContent = Math.max(0, n);
        if (n > 0) this.sound.play('tick', 0.3);
        if (n <= 0) {
          this.stopCountdown();
          wrap.classList.add('expired');
        }
      }, 1000);
    }

    // enough coins for the next continue (iapStore.js continues at once after a coin purchase)
    canAffordContinue() {
      const s = this.state;
      return !!s && this.save.coins >= continuePrice(s.continues);
    }

    stopCountdown() {
      clearInterval(this.countdownTimer);
      this.countdownTimer = null;
    }

    // Seeded casual-player win rate -> difficulty tag for the level banner
    rateDifficulty() {
      // authored tag from the level file wins (every world: L5 HARD, L10 SUPER HARD)
      const tag = this.levelDef && this.levelDef.tag;
      if (tag === 'super') return { cls: 'super', text: 'SUPER HARD' };
      if (tag === 'hard') return { cls: 'hard', text: 'HARD' };
      if (tag === 'none') return null;
      if (!this.solverModel) return null;
      let seed = 12345;
      const rng = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
      const rate = global.ArrowSolver.casualSuccessRate(this.solverModel, 150, rng);
      if (rate < 0.3) return { cls: 'super', text: 'SUPER HARD' };
      if (rate < 0.5) return { cls: 'hard', text: 'HARD' };
      return null;
    }

    showLevelBanner() {
      const s = this.state;
      if (!s || s.bannerShown) return;
      s.bannerShown = true;
      const el = document.getElementById('levelBanner');
      document.getElementById('lbLevel').textContent = 'LEVEL ' + s.level;
      // keep the picture a surprise until it is finished (win screen: "You made a ..."); a replay may show it
      const solved = (this.save.stars[s.level] || 0) > 0 || s.level < this.save.level;
      document.getElementById('lbName').textContent = !s.name ? '' : solved ? s.name : 'What will it be?';
      const tag = document.getElementById('lbTag');
      tag.className = 'lb-tag' + (this.difficulty ? ' ' + this.difficulty.cls : '');
      tag.textContent = this.difficulty ? '🔥 ' + this.difficulty.text : '';
      const go = () => {
        el.classList.remove('show');
        void el.offsetWidth;
        el.classList.add('show');
        this.sound.play('popup', 0.35);
      };
      if (this.transitioning) setTimeout(go, 700);
      else go();
      if (this.difficulty && this.adRewards) {
        const token = this.levelToken;
        setTimeout(() => {
          if (this.levelToken !== token || document.querySelector('.overlay.open')) return;
          this.adRewards.offerStartBoost();
        }, this.transitioning ? 2300 : 1600);
      }
    }

    // ------------------------------------------------------------ coach (assets/js/coach.js)
    // canvas layout point -> viewport point (the canvas reaches into the side margins by renderer.ox)
    viewPt(x, y) {
      const r = this.canvas.getBoundingClientRect();
      return { x: r.left + (this.renderer.ox || 0) + x, y: r.top + y };
    }

    coachArrowAt(id) {
      return () => {
        const s = this.state, L = this.renderer.layout;
        const a = s && L && s.arrows.find((q) => q.id === id && !q.removing);
        if (!a) return null;
        const [r, c] = a.cells[0]; // the tail: the hand must not cover the arrow head and its way out
        const p = this.renderer.cellCenter(r, c);
        return this.viewPt(p.x, p.y);
      };
    }

    coachHoldersAt() {
      return () => {
        const s = this.state, L = this.renderer.layout;
        if (!s || !L) return null;
        const rs = L.boxRects.filter((_, i) => s.activeBoxes[i]);
        if (!rs.length) return null;
        const x0 = Math.min(...rs.map((r) => r.x)), x1 = Math.max(...rs.map((r) => r.x + r.w));
        const y0 = Math.min(...rs.map((r) => r.y)), y1 = Math.max(...rs.map((r) => r.y + r.h));
        const p = this.viewPt(x0, y0);
        return { x: p.x, y: p.y, w: x1 - x0, h: y1 - y0 };
      };
    }

    coachDockAt() {
      return () => {
        const L = this.renderer.layout;
        if (!L || !L.dockSlots.length) return null;
        const top = Math.min(...L.dockSlots.map((d) => d.yBase - d.sh));
        const sh = L.shelf;
        const p = this.viewPt(sh.x, top);
        return { x: p.x, y: p.y, w: sh.w, h: sh.y + sh.h - top };
      };
    }

    coachBoosterAt(key) {
      return () => {
        const el = document.querySelector('.booster-tray .booster[data-booster="' + key + '"] .b-ring');
        if (!el || !el.offsetParent) return null;
        const r = el.getBoundingClientRect();
        return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      };
    }

    // Level 1, first time: tap a thread -> what holders do -> what the pins are for -> Hint unlock.
    // New players never saw a rule before (owner, 2026-12-19: they did not get holders and pins).
    tutorialActive() {
      return !!(this.coach && this.state && this.state.level === 1 && this.save.level <= 1 && !this.save.seen.tut1);
    }

    startTutorial() {
      const s = this.state;
      if (!this.tutorialActive() || s.status !== 'playing' || s.tut) return;
      if (this.introOpen()) { setTimeout(() => this.startTutorial(), 500); return; }
      s.tut = 'tap';
      this.coachTapStep(false);
    }

    // Level 1, first tap: only the thread with the hand can be sent; a tap on another one points at it again.
    // Everything is open after that. Checked for real taps only (bindInput).
    tutorialAllows(arrow) {
      const s = this.state;
      if (this.tutorialActive() && !s.tut) this.startTutorial(); // tapped before the hand was there: show it now
      if (this.tutorialActive() && !s.tut) return false;         // (a popup is still open)
      if (this.heartLessonDue() && !s.tut) { this.startHeartLesson(); return !this.heartLessonDue(); }
      if (s.tut === 'heart-show') return false;                  // the heart is breaking: look, don't tap
      if (s.tut === 'heart-try') {
        if (arrow.id === s.lessonId) return true;
        this.heartLessonPoint(true);
        this.sound.play('toggle', 0.6);
        return false;
      }
      if (s.tut !== 'tap' || s.hintArrowId == null || arrow.id === s.hintArrowId) return true;
      const a = s.arrows.find((q) => q.id === s.hintArrowId && !q.removing);
      if (!a) return true;
      this.coachTapStep(false, true);
      if (this.fx) { const p = this.renderer.arrowMid(a, s); this.fx.burst('glint', p.x, p.y, 6, 90, '#FFFFFF', 0.5, 10, 0, 0); }
      this.sound.play('toggle', 0.6);
      return false;
    }

    coachTapStep(blocked, other) {
      const s = this.state;
      const live = s.arrows.filter((q) => !q.removing && !q.bonk);
      const a = live.find((q) => this.canLaunch(q) && this.allToBoxes(q)) || live.find((q) => !this.findBlocker(q));
      if (!a) return;
      s.hintArrowId = a.id;
      this.coach.show({
        id: 'tut-tap', at: this.coachArrowAt(a.id), side: 'above',
        bubbleBottom: () => { const L = this.renderer.layout; return L ? this.viewPt(0, L.board.y + 4).y : 0; },
        title: blocked ? 'That thread is blocked!' : other ? 'Tap this one first' : 'Tap a thread',
        text: blocked ? 'Tap one with a clear path to the edge, like this one' : 'It slides out if nothing is in front of its arrow'
      });
    }

    tutorialHolders() {
      const s = this.state, token = this.levelToken;
      s.tut = 'holder';
      this.coach.hide('tut-tap');
      setTimeout(() => {
        if (this.levelToken !== token || s.status !== 'playing') return this.finishTutorial();
        this.coach.show({
          id: 'tut-holder', at: this.coachHoldersAt(), hand: false, frame: true, side: 'below', ttl: 4,
          title: 'Same color, same holder', text: 'Each thread winds onto its color. Fill all 3 spools to clear it!',
          onHide: () => this.tutorialPins(token)
        });
      }, 500);
    }

    tutorialPins(token) {
      const s = this.state;
      if (this.levelToken !== token || !s || s.status !== 'playing') return this.finishTutorial();
      s.tut = 'pins';
      this.coach.show({
        id: 'tut-pins', at: this.coachDockAt(), hand: false, frame: true, side: 'below', ttl: 4.5,
        title: 'These are spare pins', text: 'A thread with no holder of its color waits here. Don’t fill every pin!',
        onHide: () => this.finishTutorial()
      });
    }

    finishTutorial() {
      if (this.save.seen.tut1) return;
      this.save.seen.tut1 = true;
      this.persistSave();
      const s = this.state;
      if (!s || s.level !== 1) return;
      s.tut = null;
      // the Hint booster unlock was held back for the walk-through
      if (s.status === 'playing' && !this.save.seen.hint && !this.introOpen()) {
        this.unlockQueue = [{ booster: 'hint' }];
        this.showNextUnlock();
      }
    }

    // First level with hearts: learn them by doing, not from a popup nobody reads (owner, 2026-12-23: 68 of 70
    // fails on the old hearts level were lost hearts). Hand on a blocked thread -> it bumps and a heart really
    // breaks -> the heart comes back (practice) -> hand on a free thread. Costs nothing; repeats until finished.
    // Players who only ever saw the old popup get it too, unless they are already past this level.
    heartLessonDue() {
      const s = this.state;
      return !!(this.coach && s && s.heartsOn && !this.save.seen.heart_try &&
        (!this.save.seen.hearts || this.save.level <= heartLevel()));
    }

    heartLessonOn() {
      const t = this.state && this.state.tut;
      return t === 'heart-try' || t === 'heart-show' || t === 'heart-free';
    }

    startHeartLesson() {
      const s = this.state;
      if (!this.heartLessonDue() || s.status !== 'playing' || s.tut) return;
      if (document.querySelector('.overlay.open')) {
        const token = this.levelToken;
        clearTimeout(this.heartLessonTimer);
        this.heartLessonTimer = setTimeout(() => { if (this.levelToken === token) this.startHeartLesson(); }, 500);
        return;
      }
      // the clearest example: a rope (not a pair) with another rope right in front of it, and room for the
      // hand (it hangs below the tail, so no other rope should lie there)
      const taken = new Set();
      for (const a of s.arrows) if (!a.removing) for (const [r, c] of a.cells) taken.add(r + ',' + c);
      let best = null, bestScore = Infinity;
      for (const a of s.arrows) {
        if (a.removing || a.bonk || a.hidden || a.partner != null) continue;
        const b = this.findBlocker(a);
        if (!b || !b.arrow || b.arrow === a) continue;
        const [r, c] = a.cells[0];
        const under = (taken.has((r + 1) + ',' + c) ? 1 : 0) + (taken.has((r + 1) + ',' + (c + 1)) ? 1 : 0);
        const score = b.steps * 2 + under * 3;
        if (score < bestScore) { best = a; bestScore = score; }
      }
      if (!best || !s.arrows.some((a) => this.canLaunch(a))) return this.finishHeartLesson(true);
      this.coach.hide();
      s.lessonId = best.id;
      s.hintArrowId = null;
      s.tut = 'heart-try';
      this.heartLessonPoint(false);
      if (this.platform) this.platform.track('heart_lesson', { step: 'start', level: s.level });
    }

    // the hand of the current step; again = the player tapped something else
    heartLessonPoint(again) {
      const s = this.state;
      const bubbleBottom = () => { const L = this.renderer.layout; return L ? this.viewPt(0, L.board.y + 4).y : 0; };
      if (s.tut === 'heart-try') {
        this.coach.show({
          id: 'heart-try', at: this.coachArrowAt(s.lessonId), side: 'above', bubbleBottom,
          title: again ? 'Tap this one first' : 'This thread is blocked', text: 'Another one is in its way. Tap it to see what happens'
        });
      } else if (s.tut === 'heart-free') {
        const live = s.arrows.filter((q) => !q.removing && !q.bonk);
        const a = live.find((q) => this.canLaunch(q) && this.allToBoxes(q)) || live.find((q) => this.canLaunch(q));
        if (!a) return;
        s.hintArrowId = a.id;
        this.coach.show({
          id: 'heart-free', at: this.coachArrowAt(a.id), side: 'above', bubbleBottom,
          title: again ? 'That one is blocked too' : 'Now tap a free one', text: 'Nothing is in front of its arrow, so your hearts are safe'
        });
      }
    }

    coachHeartsAt() {
      return () => {
        const el = document.getElementById('hudHearts');
        if (!el || !el.offsetParent) return null;
        const r = el.getBoundingClientRect();
        return { x: r.left, y: r.top, w: r.width, h: r.height };
      };
    }

    // the practice tap hit its blocker: break a heart for show, explain it right there, then give it back
    heartLessonHit() {
      const s = this.state, token = this.levelToken;
      s.tut = 'heart-show';
      s.hearts = MAX_HEARTS - 1;
      this.updateHeartsUI(s.hearts);
      this.sound.play('fail', 0.35);
      if (this.platform) this.platform.haptic('error');
      this.coach.show({
        id: 'heart-show', at: this.coachHeartsAt(), hand: false, frame: true, side: 'below', ttl: 3.6,
        title: 'A blocked tap breaks a heart', text: 'Lose all 3 and the level ends. That was practice, so you get it back!',
        onHide: () => {
          if (this.levelToken !== token || s.tut !== 'heart-show') return;
          s.hearts = MAX_HEARTS;
          this.updateHeartsUI();
          s.tut = 'heart-free';
          if (this.screen !== 'game' || s.status !== 'playing') return;
          this.sound.play('boxClear', 0.6);
          const r = this.coachHeartsAt()();
          if (r && global.UiFx) { const p = global.UiFx.at(document.getElementById('hudHearts')); global.UiFx.sparkles(p.x, p.y, { count: 8, radius: 34, size: 12 }); }
          setTimeout(() => { if (this.levelToken === token && s.tut === 'heart-free') this.heartLessonPoint(false); }, 350);
        }
      });
    }

    finishHeartLesson(skipped) {
      const s = this.state;
      s.tut = null;
      s.badTaps = 0;
      this.save.seen.heart_try = true;
      this.save.seen.hearts = true;
      this.persistSave();
      this.coach.hide('heart-free');
      if (this.platform) this.platform.track('heart_lesson', { step: skipped ? 'skipped' : 'done', level: s.level });
    }

    // The first time a rope ever parks on a pin, say why (and that it moves on later)
    coachFirstPin() {
      const s = this.state;
      if (!this.coach || this.save.seen.tut_pin || s.tut || (this.coach.current && this.coach.current !== 'nudge')) return;
      this.save.seen.tut_pin = true;
      this.persistSave();
      this.coach.show({
        id: 'pin', at: this.coachDockAt(), hand: false, frame: true, side: 'below', ttl: 4.5,
        title: 'Waiting on a pin', text: 'No holder for this color yet. It jumps over when its holder comes. Don’t fill every pin!'
      });
    }

    // First time the pins run low after +1 Pin opened: the hand shows the button (first use costs no star)
    coachLowPins(free) {
      const s = this.state;
      if (free < 1 || free > 2 || !this.save.seen.spool_tip || !this.coach || s.tut || s.status !== 'playing') return;
      if (this.coach.current && this.coach.current !== 'nudge') return;
      const n = this.save.boosters.spool | 0;
      this.save.seen.spool_tip = false;
      if (n > 0 && s.dock.length === s.baseDock) {
        this.save.seen.new_spool = s.level;
        this.pulseBooster('spool', 6000);
        this.coach.show({
          id: 'booster-spool', at: this.coachBoosterAt('spool'), ttl: 6,
          title: 'Pins almost full!', text: 'Tap +1 Pin for one more. You have ' + n + ' free.'
        });
      }
      this.persistSave();
    }

    // After a booster unlock popup: point at the new button with one line on how to use it
    showBoosterTip(delay) {
      if (!this.coach || !this.boosterTips.length) return;
      const token = this.levelToken;
      setTimeout(() => {
        const s = this.state;
        if (this.levelToken !== token || !s || s.status !== 'playing') return;
        if (this.introOpen() || document.querySelector('.overlay.open') || s.tut) { this.showBoosterTip(600); return; }
        const key = this.boosterTips.shift();
        if (!key) return;
        const cfg = BOOSTERS[key];
        this.pulseBooster(key, 5500);
        this.coach.show({
          id: 'booster-' + key, at: this.coachBoosterAt(key), ttl: 5.5,
          title: 'New: ' + cfg.name, text: cfg.tip || cfg.text,
          onHide: () => { if (this.boosterTips.length) this.showBoosterTip(400); }
        });
      }, delay || 0);
    }

    // "Stuck? Try a Hint": no rope sent for coach.idleSec, or coach.badTaps blocked taps in a row
    updateNudge(dt) {
      const s = this.state;
      const minLevel = T('coach.minLevel', 2), idleSec = T('coach.idleSec', 20);
      if (s.tut || minLevel <= 0 || s.level < minLevel) return;
      s.idleT = (s.idleT || 0) + dt;
      if ((s.nudges | 0) >= T('coach.maxNudges', 2)) return;
      const idle = idleSec > 0 && s.idleT >= idleSec;
      const bad = (s.badTaps | 0) >= Math.max(1, T('coach.badTaps', 3));
      if (!idle && !bad) return;
      if (document.querySelector('.overlay.open')) { s.idleT = 0; return; }
      if (s.flyingRopes.length || s.hintArrowId != null || this.coach.current || s.mode === 'cut' || !this.isUnlocked('hint')) return;
      s.nudges = (s.nudges | 0) + 1;
      s.idleT = 0;
      s.badTaps = 0;
      const n = this.save.boosters.hint || 0;
      this.pulseBooster('hint', 6000);
      this.coach.show({
        id: 'nudge', at: this.coachBoosterAt('hint'), ttl: 6,
        title: 'Stuck? Try a Hint!', text: n > 0 ? 'It shows a thread you can pull. You have ' + n + '.' : 'It shows a thread you can pull.'
      });
      if (this.platform) this.platform.track('hint_nudge', { level: s.level, reason: bad ? 'taps' : 'idle' });
    }

    // ------------------------------------------------------------ juice helpers
    splitTitle() {
      const t = document.querySelector('.game-title');
      if (!t || t.dataset.split) return;
      t.dataset.split = '1';
      const first = t.firstChild;
      if (!first || first.nodeType !== 3) return;
      const frag = document.createDocumentFragment();
      Array.from(first.textContent).forEach((ch, i) => {
        const sp = document.createElement('span');
        sp.className = 'ch';
        sp.style.setProperty('--i', i);
        sp.textContent = ch === ' ' ? '\u00A0' : ch;
        frag.appendChild(sp);
      });
      t.replaceChild(frag, first);
    }

    bindButtonFx() {
      document.addEventListener('pointerdown', (e) => {
        if (!global.UiFx) return;
        const b = e.target.closest('.btn-primary, .booster, .round-icon');
        if (!b || b.disabled) return;
        const p = global.UiFx.at(b.querySelector('.b-ring') || b);
        if (b.classList.contains('booster')) global.UiFx.sparkles(p.x, p.y, { count: 6, radius: 26, size: 12 });
        else global.UiFx.sparkles(e.clientX - document.querySelector('.app-shell').getBoundingClientRect().left, e.clientY, { count: 7, radius: 22, size: 12 });
      });
    }

    praise() {
      const words = ['Nice!', 'Great!', 'Sweet!', 'Awesome!', 'Super!'];
      return words[Math.floor(Math.random() * words.length)];
    }

    fxWind(x, y, colorId) {
      if (!this.fx) return;
      const c = global.ArrowColors.get(colorId);
      this.fx.burst('glint', x, y, 3, 70, '#FFFFFF', 0.55, 8, 0, 20);
      this.fx.burst('default', x, y, 7, 150, [c.fill, c.light], 0.5, 3, 420, 60);
    }

    fxHolderClear(rect, colorId) {
      const s = this.state;
      if (!this.fx) return;
      const c = global.ArrowColors.get(colorId);
      const x = rect.x + rect.w / 2, y = rect.y + rect.h * 0.55;
      this.fx.spawn('ring', x, y, 0, 0, 0.45, rect.w * 0.45, '#FFFFFF', 0, 0);
      this.fx.spawn('ring', x, y, 0, 0, 0.6, rect.w * 0.3, c.light, 0, 0);
      this.fx.burst('star', x, y, 10, 320, ['#FFD23F', '#FFF2A8', c.light], 0.75, 7, 650, 120);
      this.fx.burst('confetti', x, y, 14, 300, [c.fill, c.light, '#FFFFFF', '#FFD23F'], 1.1, 5, 520, 140);
      this.fx.burst('glint', x, y, 6, 110, '#FFFFFF', 0.7, 12, 0, 30);
      // combo: holders cleared in quick succession
      s.combo = s.time - s.lastClear < 4 ? s.combo + 1 : 1;
      s.lastClear = s.time;
      if (s.combo >= 2) {
        this.fx.text('Combo x' + s.combo + '!', x, y - rect.h * 0.55, '#FFE066', '#B5520A', 22 + Math.min(10, s.combo * 2), 1.2);
        this.sound.play('combo', 0.45);
      } else {
        this.fx.text(this.praise(), x, y - rect.h * 0.55, '#FFFFFF', c.dark, 22, 1.0);
      }
    }

    // Build a solver snapshot of the current board, or null while animations are pending
    solverSnapshot(modelIn) {
      const s = this.state;
      const S = global.ArrowSolver;
      const model = modelIn || this.solverModel;
      if (!S || !model) return null;
      if (s.flyingRopes.length > 0) return null;
      if (s.activeBoxes.some((b) => b && (b.completeTimer >= 0 || b.leaving))) return null;
      const st = S.initialState(model);
      const idx = new Map(model.ids.map((id, i) => [id, i]));
      st.left = model.n;
      for (const a of s.arrows) {
        if (a.removing) {
          st.removed[idx.get(a.id)] = 1;
          st.left--;
        }
      }
      st.boxes = s.activeBoxes.map((b) => (b ? { c: b.color, f: b.filled, lk: b.lock | 0, cap: b.cap } : null));
      st.qi = model.queue.length - s.boxQueue.length;
      st.dock = s.dock.filter((c) => c);
      st.cl = (s.cleared | 0) % 2;
      return { model, st, idx };
    }

    triggerHint() {
      const s = this.state;
      if (!s || s.status !== 'playing') return false;
      const activeArrows = s.arrows.filter((a) => !a.removing);

      // 1. A free rope that goes straight into a holder is always a good move
      for (const a of activeArrows) {
        if (this.canLaunch(a) && this.allToBoxes(a)) {
          s.hintArrowId = a.id;
          return true;
        }
      }
      // 2. Otherwise ask the solver which rope is safe to park in the dock
      const snap = this.solverSnapshot();
      if (snap) {
        const res = global.ArrowSolver.solve(snap.model, snap.st, { budget: 40000 });
        if (res.solved && res.path.length > 0) {
          s.hintArrowId = snap.model.ids[res.path[0]];
          return true;
        }
        if (!res.exhausted) {
          s.toast = { text: 'No moves left. Use a booster or restart.', t: 2.2 };
          return false;
        }
      } else {
        s.toast = { text: 'Wait a moment…', t: 1 };
        return false;
      }
      // 3. Fallback: any free rope
      for (const a of activeArrows) {
        if (!this.findBlocker(a)) {
          s.hintArrowId = a.id;
          return true;
        }
      }
      return false;
    }

    spawnBurst(x, y, colorId, count, power) {
      if (!this.fx) return;
      const c = global.ArrowColors.get(colorId);
      const k = power || 1;
      this.fx.burst('default', x, y, count, 260 * k, [c.fill, c.light, '#FFFFFF'], 0.6, 3.5 * Math.min(1.3, k), 500, 60);
      this.fx.burst('glint', x, y, Math.ceil(count / 4), 90 * k, '#FFFFFF', 0.6, 9, 0, 0);
    }

    updateBonk(arrow, dt) {
      const s = this.state;
      const bk = arrow.bonk;
      bk.t += dt;
      if (bk.t < bk.tOut) {
        const u = bk.t / bk.tOut;
        bk.offset = bk.dist * u * u;
      } else if (bk.t < bk.tOut + bk.tHold) {
        bk.offset = bk.dist;
      } else {
        const u = Math.min(1, (bk.t - bk.tOut - bk.tHold) / bk.tBack);
        const e = 1 - Math.pow(1 - u, 3);
        // tiny overshoot past home for a springy settle
        bk.offset = bk.dist * (1 - e) - Math.sin(u * Math.PI) * bk.dist * 0.06;
        if (u >= 1) {
          arrow.bonk = null;
          return;
        }
      }
      if (!bk.hit && bk.t >= bk.tOut) {
        bk.hit = true;
        this.sound.play('bonk');
        if (bk.lesson) this.heartLessonHit();
        else if (bk.costHeart) this.loseHeart();
        if (bk.blocker) {
          s.blockerArrowId = bk.blocker.id;
          s.blockerFlash = 1;
        }
        if (bk.button) bk.button.shake = 1;
        const bt = this.renderer.boardTrack(arrow, s);
        const tip = global.ArrowRenderer.pointAt(bt.path, bt.ropeLen + bk.dist);
        const w = this.renderer.layout.ropeWidth;
        const hx = tip.x + tip.tx * w * 1.2, hy = tip.y + tip.ty * w * 1.2;
        if (this.fx) {
          this.fx.burst('spark', hx, hy, 9, 300, ['#FFFFFF', '#FFE58A', '#FF8FA3'], 0.3, 5, 0, 0);
          this.fx.spawn('ring', hx, hy, 0, 0, 0.3, w * 1.1, '#FFFFFF', 0, 0);
        }
        if (this.platform) this.platform.haptic('bump');
      }
    }

    updateRope(fr, dt) {
      const len = fr.path.len;
      const L = fr.ropeLen;
      fr.v = Math.min(2600, fr.v + 5200 * dt);
      let cap = Infinity;
      if (fr.kind === 'transfer' && fr.h < L) cap = Math.max(160, L / 0.22);
      if (fr.h < len) cap = Math.min(cap, 420 + (len - fr.h) * 6);
      else cap = Math.min(cap, Math.max(220, L / 0.3));
      fr.v = Math.min(fr.v, cap);
      fr.h += fr.v * dt;
      if (fr.onUnwind) fr.onUnwind(1 - Math.min(1, fr.h / L));
      const wind = Math.max(0, Math.min(1, (fr.h - len) / L));
      if (fr.onWind) fr.onWind(wind);
      return fr.h - L >= len;
    }

    update(dt) {
      const s = this.state;
      if (!s) return;

      for (const a of s.arrows) {
        if (a.bonk) this.updateBonk(a, dt);
        if (a.tug > 0) a.tug = Math.max(0, a.tug - dt * 3);
        if (a.revealAnim > 0) a.revealAnim = Math.max(0, a.revealAnim - dt * 2.5);
      }
      if (s.chamFlip > 0) s.chamFlip = Math.max(0, s.chamFlip - dt * 2.5);
      if (s.reveal) s.reveal.t += dt * (s.reveal.speed || 1);
      if (this.coach) {
        if (s.status === 'playing') this.updateNudge(dt);
        else if (this.coach.current) this.coach.hide();
      }
      s.time = (s.time || 0) + dt;
      if (this.fx) this.fx.update(dt * 1000);
      if (s.toast) {
        s.toast.t -= dt;
        if (s.toast.t <= 0) s.toast = null;
      }
      if (s.blockerFlash > 0) s.blockerFlash = Math.max(0, s.blockerFlash - dt * 2.4);
      for (const p of s.pulleys || []) {
        if (p.spin > 0) { p.spinAngle = (p.spinAngle || 0) + dt * 14 * p.spin; p.spin = Math.max(0, p.spin - dt * 1.2); }
      }
      for (const b of s.buttons || []) {
        if (b.pop > 0) b.pop = Math.max(0, b.pop - dt * 2.6);
        if (b.shake > 0) b.shake = Math.max(0, b.shake - dt * 2.8);
      }

      for (let i = 0; i < s.activeBoxes.length; i++) {
        const b = s.activeBoxes[i];
        if (!b) continue;
        if (b.popAnim > 0) b.popAnim = Math.max(0, b.popAnim - dt * 3.5);
        if (b.lockPop > 0) b.lockPop = Math.max(0, b.lockPop - dt * 3);
        if (b.enterAnim > 0) b.enterAnim = Math.max(0, b.enterAnim - dt * 4);
        for (let k = 0; k < b.cap; k++) {
          if (b.slotPop[k] > 0) b.slotPop[k] = Math.max(0, b.slotPop[k] - dt * 5);
        }
        if (b.completeTimer >= 0) {
          b.completeTimer -= dt;
          if (b.completeTimer < 0) {
            b.completeTimer = -1;
            b.leaving = true;
          }
        }
        if (b.leaving) {
          b.leaveAnim += dt * 3.2;
          if (b.leaveAnim >= 1) this.replaceBox(i);
        }
      }
      for (let i = 0; i < s.dockPop.length; i++) {
        if (s.dockPop[i] > 0) s.dockPop[i] = Math.max(0, s.dockPop[i] - dt * 5);
      }

      for (let i = s.flyingRopes.length - 1; i >= 0; i--) {
        const fr = s.flyingRopes[i];
        if (this.updateRope(fr, dt)) {
          s.flyingRopes.splice(i, 1);
          if (fr.onArrive) fr.onArrive();
        }
      }

      for (let i = s.particles.length - 1; i >= 0; i--) {
        const p = s.particles[i];
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += 260 * dt;
        p.life -= dt * 1.9;
        if (p.life <= 0) s.particles.splice(i, 1);
      }
    }

    loop(now) {
      // Sewing Room: a still picture, so no frames at all (showScreen starts the loop again)
      if (this.screen === 'room') { this.loopParked = true; return; }
      requestAnimationFrame(this.loop);
      // 90/120 Hz phones call rAF up to 120x a second; the board is a full-screen 2D canvas, so
      // on touch devices draw at most 60 fps (a frame budget, so 90 Hz still gets 60, not 45).
      if (this.fpsCap) {
        const el = now - (this.lastVsync || now);
        this.lastVsync = now;
        this.frameBudget = Math.min(40, (this.frameBudget || 1000) + el);
        if (this.frameBudget < 1000 / 60 - 2) return;
        this.frameBudget = Math.max(0, this.frameBudget - 1000 / 60);
      }
      const dt = Math.min(0.05, (now - this.lastTime) / 1000);
      this.lastTime = now;

      if (this.state) {
        if (!this.paused && !this.hidden) this.update(dt * (this.timeScale || 1));
        // nothing to draw while the board is not on screen (home / map) or hidden by the wipe
        if (this.screen !== 'game' || this.wipeCovered) return;
        this.updateHud();
        if (this.adMuted) return; // an ad covers the game: nothing to draw
        if (!this.boardNeedsDraw(this.state, now)) return;
        // store app: frame times while ropes fly tell a slow phone apart (quality.js picks the tier)
        if (this.state.flyingRopes.length && global.Quality) {
          if (this.lastFlyDraw) global.Quality.sample(now - this.lastFlyDraw);
          this.lastFlyDraw = now;
        } else this.lastFlyDraw = 0;
        this.renderer.render(this.state, now);
      }
    }

    // the sky runs on every screen but the Sewing Room, and not behind the desktop sewing room
    startSky() { if (this.sky && this.screen !== 'room' && !this.deskCovered) this.sky.start(); }

    // Computer browsers (body.desk): a still sewing room behind the home and play screens instead of the empty sky
    syncDeskBackdrop() {
      const on = !!global.DeskBackdrop && global.DeskBackdrop.show(this.screen === 'game' || this.screen === 'home' ? this.screen : false);
      if (on === !!this.deskCovered) return;
      this.deskCovered = on;
      if (on) { if (this.sky) this.sky.stop(); }
      else if (!this.wipeCovered && !this.adMuted && !this.skyHeldByWin) this.startSky();
    }

    // Animated backgrounds (sky shader, home glints and props) pause while an ad covers the screen
    setBackdropsRunning(on) {
      if (!on) {
        if (this.sky) this.sky.stop();
        if (this.homeAmbient) this.homeAmbient.stop();
        if (this.homeProps) this.homeProps.stop();
        return;
      }
      if (!this.wipeCovered && !this.skyHeldByWin) this.startSky();
      if (this.screen === 'home') {
        if (this.homeAmbient) this.homeAmbient.start();
        if (this.homeProps) this.homeProps.start();
      }
    }

    // ------------------------------------------------------------ idle frames
    // The board is a full-screen canvas; repainting it 60x a second while the player is only
    // thinking kept the phone's GPU busy (heat, lag, audio glitches). Draw only when something on
    // it moves or changed, plus a safety redraw twice a second.
    boardNeedsDraw(s, now) {
      const r = this.renderer;
      const key = this.boardKey(s);
      const live = !r.layout || this.boardAnimating(s);
      if (!live && key === this.lastBoardKey && now - (this.lastBoardDraw || 0) < 500) return false;
      this.lastBoardKey = key;
      this.lastBoardDraw = now;
      return true;
    }

    // true while anything on the board animates by itself (time-based effects)
    boardAnimating(s) {
      if (s.flyingRopes.length || s.particles.length || (this.fx && (this.fx.count > 0 || this.fx.textCount > 0))) return true;
      // picture reveal animates for ~2.5 s after the win, then stays still behind the win popup
      if ((s.reveal && s.reveal.t < 3) || s.hintArrowId != null || s.mode === 'cut' || s.blockerFlash > 0 || s.chamFlip > 0) return true;
      // dock danger glow pulses while one pin or none is free
      if (s.status === 'playing') {
        let free = 0;
        for (let i = 0; i < s.dock.length; i++) if (s.dock[i] === null && !s.dockIncoming[i]) free++;
        if (free <= 1) return true;
      }
      // glitter thread twinkles; rainbow ropes glow
      if (this.save.skins && this.save.skins.equip === 'glitter') return true;
      for (const a of s.arrows) if (!a.removing && (a.bonk || a.tug > 0 || a.revealAnim > 0 || a.color === RAINBOW)) return true;
      for (const b of s.activeBoxes) {
        if (!b) continue;
        if (b.leaving || b.completeTimer >= 0 || b.popAnim > 0 || b.lockPop > 0 || b.enterAnim > 0) return true;
        for (let k = 0; k < b.slotPop.length; k++) if (b.slotPop[k] > 0) return true;
      }
      for (let i = 0; i < s.dockPop.length; i++) if (s.dockPop[i] > 0) return true;
      for (const b of s.buttons) if (b.pop > 0 || b.shake > 0) return true;
      for (const p of s.pulleys) if (p.spin > 0) return true;
      return false;
    }

    // cheap fingerprint of everything the board shows, so a change (a tap, a booster, a holder
    // swap, a screen resize) always gets drawn even when no animation runs
    boardKey(s) {
      let h = this.levelToken | 0;
      const n = (v) => { h = (Math.imul(h, 31) + (typeof v === 'number' ? Math.round(v * 1000) : v ? 1 : 0)) | 0; };
      const str = (v) => { if (v == null) { n(0); return; } v = String(v); for (let i = 0; i < v.length; i++) n(v.charCodeAt(i)); };
      str(s.status); str(s.mode); n(s.hearts); n(s.cleared); n(s.boxQueue.length); n(s.dock.length);
      n(this.renderer.width); n(this.renderer.height); n(this.renderer.dpr);
      if (s.toast) { str(s.toast.text); n(Math.min(1, s.toast.t * 3)); } else n(-1);
      for (const a of s.arrows) { n(a.removing); n(a.hidden); str(a.color); }
      for (let i = 0; i < s.dock.length; i++) { str(s.dock[i]); n(s.dockLen[i]); n(s.dockWind[i]); n(!!s.dockIncoming[i]); n(!!s.dockOutgoing[i]); }
      for (const b of s.activeBoxes) {
        if (!b) { n(-2); continue; }
        str(b.color); n(b.filled); n(b.pending); n(b.lock); n(b.cap);
        for (let k = 0; k < b.wind.length; k++) n(b.wind[k]);
      }
      for (const b of s.buttons) n(b.popped);
      for (const p of s.pulleys) n(p.spinAngle || 0);
      return h;
    }
  }

  // Boot, in order:
  //   1. Hit Square studio splash (#boot, plain HTML so it is on screen at once): Android app and dev
  //      builds only (web portals do not allow studio intros), at least SPLASH_MS.
  //   2. Loading screen with a real progress bar (levels + sounds).
  //   3. HSCore.Privacy.run(): Terms of Use / Google consent popups (only when needed) over the loader.
  //      Ads and analytics wait for it.
  //   4. The game is built under the loader; when levels and sounds are in (or LOAD_MAX_MS passed) the
  //      loader fades out: home screen, or level 1 straight away on the very first launch.
  const SPLASH_MS = 2200;    // thread stitches the logo square (~1.1 s), then the logo holds
  const LOAD_MIN_MS = 500;   // no loader flash when everything is cached
  const LOAD_MAX_MS = 8000;  // never wait longer than this for slow sounds
  window.addEventListener('DOMContentLoaded', () => {
    const HS = global.HSCore;
    const boot = document.getElementById('boot');
    const bar = document.getElementById('bootBar');
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const ready = new Promise((r) => (HS && HS.Platform ? HS.Platform.whenReady(r) : r()));
    const splash = !!(boot && HS && HS.Platform && (HS.Platform.name === 'android' || !HS.Platform.release));
    if (boot && !splash) boot.classList.add('is-load');

    const privacy = () => (HS && HS.Privacy ? HS.Privacy.run().catch((e) => {
      if (HS.Crashlytics) HS.Crashlytics.recordError(e, { where: 'privacy_run' });
    }) : Promise.resolve());

    // loading progress: levels file + every sound file
    const progress = (g) => {
      const snd = g.sound;
      const total = 1 + (snd.loadTotal || 0);
      const done = (g.levelsLoaded ? 1 : 0) + Math.min(snd.loadDone || 0, snd.loadTotal || 0);
      return done / total;
    };
    const loaded = (g) => new Promise((resolve) => {
      const t0 = performance.now();
      if (g.levelsReady) g.levelsReady.then(() => { g.levelsLoaded = true; });
      const tick = () => {
        const p = progress(g);
        if (bar) bar.style.width = Math.max(4, Math.round(p * 100)) + '%';
        const elapsed = performance.now() - t0;
        if ((p >= 1 && elapsed >= LOAD_MIN_MS) || elapsed >= LOAD_MAX_MS) resolve();
        else setTimeout(tick, 100);
      };
      tick();
    });

    (async () => {
      if (splash) {
        await Promise.all([ready, wait(SPLASH_MS)]);
        boot.classList.add('is-load');
        await wait(350); // splash fades into the loader
      } else {
        await ready;
      }
      await privacy();
      // Remote Config (unlock levels, offline play, prices...): started at page load, so this rarely waits;
      // at most remote.timeoutMs. Later values still arrive through Tuning.onChange.
      if (HS && HS.Remote) await HS.Remote.ready();
      if (global.Tuning) global.Tuning.freeze(); // this session's values; a later fetch counts from the next launch
      const g = new ArrowBoxGame();
      global.arrowBoxGame = g;
      await loaded(g);
      // sound and music start with the game (if on in Settings), not on the first tap: the Android app
      // allows audio without a gesture; browsers/portals keep the first-tap rule
      if (HS && HS.Platform && (HS.Platform.name === 'android' || !HS.Platform.release) && g.sound.autoStart) g.sound.autoStart();
      // very first launch: straight into level 1 (it teaches the game), not the home screen
      if (g.save.level === 1 && !(g.save.stars[1] > 0) && g.canStartLevel(1, () => g.startLevel(1))) {
        try {
          await g.startLevel(1);
          g.sound.startMusic(); // plays from the first tap (browsers need a touch before audio)
        } catch (e) {
          if (g.platform) g.platform.reportError(e, 'first_level');
          g.showScreen('home');
        }
      }
      setTimeout(() => g.checkUpdate(), 900); // after the loader faded
      if (boot) {
        if (bar) bar.style.width = '100%';
        boot.classList.add('gone');
        setTimeout(() => boot.remove(), 600);
      }
    })().catch((e) => {
      // never leave the player on the loader
      if (HS && HS.Crashlytics) HS.Crashlytics.recordError(e, { where: 'boot' });
      if (!global.arrowBoxGame) global.arrowBoxGame = new ArrowBoxGame();
      if (boot) boot.remove();
    });
  });
})(window);
