// Android back button + "Leave the game?" popup (Android app only; owner, 2026-12-17).
// Uses HSCore.Native.onBack (HSCore/js/native.js, Capacitor App plugin). Without it Back closed the app at once.
//
//   ad playing            ignored
//   HSCore popup open     HSCore's own handler (privacy cards) or ignored (test store card)
//   exit popup open       closes it (keep playing)
//   a game popup open     its close button, if it has one that can be tapped now (else ignored)
//   pause menu open       resume
//   level being played    pause menu
//   world map             home
//   home screen           exit popup -> "Exit" closes the app
// ExitPopup.open() shows the popup anywhere (dev builds: test it in the browser).
(function (global) {
  'use strict';

  const MARKUP = `
    <div id="modalExit" class="overlay">
      <div class="modal-card exit-card">
        <div class="ribbon blue shine">LEAVING?<i class="ribbon-sheen"></i></div>
        <div class="exit-art"><svg viewBox="0 0 120 110">
          <ellipse cx="60" cy="102" rx="40" ry="6" fill="rgba(0,0,0,0.15)"/>
          <rect x="30" y="86" width="60" height="12" rx="6" fill="#B8763A"/><rect x="30" y="82" width="60" height="10" rx="5" fill="#F6C987"/>
          <rect x="38" y="26" width="44" height="58" fill="#E7A85E"/>
          <rect x="34" y="34" width="52" height="44" rx="10" fill="#2ED8A3"/>
          <path d="M36 44h48M36 54h48M36 64h48" stroke="rgba(0,0,0,0.15)" stroke-width="3"/>
          <rect x="32" y="20" width="56" height="10" rx="5" fill="#B8763A"/><rect x="32" y="16" width="56" height="10" rx="5" fill="#F6C987"/>
          <circle cx="50" cy="50" r="3.5" fill="#1B3B6F"/><circle cx="70" cy="50" r="3.5" fill="#1B3B6F"/>
          <path d="M52 64q8-5 16 0" fill="none" stroke="#1B3B6F" stroke-width="3" stroke-linecap="round"/>
          <path d="M84 50c14-4 20 8 12 14" fill="none" stroke="#2ED8A3" stroke-width="5" stroke-linecap="round"/>
        </svg></div>
        <p id="exitText">Your progress is saved. Come back soon for more pictures!</p>
        <button id="btnExitStay" class="btn-primary">KEEP PLAYING</button>
        <button id="btnExitLeave" class="link-btn">Exit game</button>
      </div>
    </div>`;

  const ExitPopup = {
    game: null,

    init(game) {
      this.game = game;
      const shell = document.querySelector('.app-shell');
      const fxTop = document.getElementById('fxTop');
      const tmp = document.createElement('div');
      tmp.innerHTML = MARKUP;
      while (tmp.firstElementChild) shell.insertBefore(tmp.firstElementChild, fxTop);
      document.getElementById('btnExitStay').addEventListener('click', () => { this.sfx(); this.close('stay'); });
      document.getElementById('btnExitLeave').addEventListener('click', () => { this.sfx(); this.leave(); });

      const HS = global.HSCore;
      const app = HS && HS.Native && HS.Native.isApp && HS.Platform && HS.Platform.name === 'android';
      if (app && HS.Native.onBack) HS.Native.onBack(() => { this.onBack(); return true; });
    },

    sfx() { if (this.game) this.game.sound.play('button'); },
    isOpen() { return document.getElementById('modalExit').classList.contains('open'); },

    open() {
      const g = this.game;
      // a nudge to come back, when there is a daily gift to collect
      const daily = g && g.featureUnlocked && g.featureUnlocked('daily');
      document.getElementById('exitText').textContent = daily
        ? 'Your progress is saved. Come back tomorrow for your daily gift!'
        : 'Your progress is saved. Come back soon for more pictures!';
      document.getElementById('modalExit').classList.add('open');
      if (g) g.sound.play('popup');
      if (global.Platform) global.Platform.track('exit_prompt', { choice: 'shown', screen: g ? g.screen : '', level: g ? g.save.level : 0 });
    },

    close(choice) {
      document.getElementById('modalExit').classList.remove('open');
      if (choice && global.Platform) global.Platform.track('exit_prompt', { choice, level: this.game ? this.game.save.level : 0 });
    },

    leave() {
      this.close('exit');
      const HS = global.HSCore;
      const g = this.game;
      if (g && g.persistSave) g.persistSave();
      // let the analytics event go out, then close the app
      setTimeout(() => { if (HS && HS.Native) HS.Native.exitApp(); }, 250);
    },

    onBack() {
      const g = this.game;
      const HS = global.HSCore;
      if (!g) return;
      if (HS && HS.Ads && HS.Ads.busy && HS.Ads.busy()) return;          // ad on screen
      if (document.querySelector('.hs-pv')) return;                       // HSCore card (privacy, test store)
      if (g.transitioning) return;
      if (this.isOpen()) { this.close('stay'); return; }

      const open = Array.from(document.querySelectorAll('.overlay.open'));
      const top = open[open.length - 1];
      if (top) {
        if (top.id === 'modalSettings') {
          const resume = document.getElementById('btnResume');
          if (resume && resume.offsetParent) resume.click();
          else { const c = document.getElementById('btnCloseSettings'); if (c) c.click(); }
          return;
        }
        // its own close button, when it is visible and can be tapped (the offer popup's fades in late)
        const x = top.querySelector('.modal-close');
        if (x && x.offsetParent && getComputedStyle(x).pointerEvents !== 'none' && getComputedStyle(x).opacity !== '0') x.click();
        return; // win / fail screens and popups without a close button: Back does nothing
      }
      if (g.screen === 'game') {
        if (g.state && g.state.status === 'playing') document.getElementById('btnSettings').click();
        return;
      }
      if (g.screen === 'room') { document.getElementById('btnRoomBack').click(); return; }
      if (g.screen === 'map') { document.getElementById('btnMapBack').click(); return; }
      this.open();
    }
  };

  global.ExitPopup = ExitPopup;
})(window);
