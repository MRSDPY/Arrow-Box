// DEBUG MENU — development only.
// Remove the <script src="assets/js/debugMenu.js"> tag in index.html for release builds;
// nothing else in the game depends on this file.
(function (global) {
  'use strict';

  const css = `
    #dbgBtn { position: absolute; left: 14px; top: 74px; z-index: 80; width: 38px; height: 38px; border-radius: 12px;
      border: 2px solid rgba(255,255,255,0.7); background: rgba(20, 20, 30, 0.55); color: #fff; font: 700 11px Fredoka, sans-serif;
      cursor: pointer; backdrop-filter: blur(3px); }
    #dbgPanel { position: absolute; inset: auto 8px 8px 8px; z-index: 90; max-height: 78%; overflow-y: auto; display: none;
      background: rgba(18, 22, 34, 0.95); color: #E8EEF8; border-radius: 18px; padding: 12px 12px 14px;
      font: 500 13px Fredoka, sans-serif; box-shadow: 0 10px 30px rgba(0,0,0,0.5); }
    #dbgPanel.open { display: block; animation: dbgIn 0.25s ease; }
    @keyframes dbgIn { from { transform: translateY(30px); opacity: 0; } }
    #dbgPanel h3 { margin: 0 0 8px; font-size: 15px; display: flex; justify-content: space-between; align-items: center; }
    #dbgPanel h4 { margin: 12px 0 6px; font-size: 11px; letter-spacing: 1px; color: #8FA3C0; text-transform: uppercase; }
    #dbgPanel .row { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
    #dbgPanel button { border: none; border-radius: 10px; padding: 7px 10px; background: #2E3B55; color: #fff;
      font: 600 12px Fredoka, sans-serif; cursor: pointer; }
    #dbgPanel button:active { transform: scale(0.95); }
    #dbgPanel button.on { background: #1DC07B; }
    #dbgPanel button.warn { background: #B83A4B; }
    #dbgPanel input { width: 56px; border: none; border-radius: 8px; padding: 7px; background: #0D111B; color: #fff;
      font: 600 13px Fredoka, sans-serif; text-align: center; }
    #dbgInfo { white-space: pre-wrap; font: 500 11.5px ui-monospace, Menlo, monospace; color: #B9C7DD;
      background: #0D111B; border-radius: 10px; padding: 8px; line-height: 1.45; }
  `;

  function el(tag, attrs, html) {
    const e = document.createElement(tag);
    Object.assign(e, attrs || {});
    if (html != null) e.innerHTML = html;
    return e;
  }

  function init() {
    const game = global.arrowBoxGame;
    if (!game) return setTimeout(init, 50);
    const shell = document.querySelector('.app-shell');
    document.head.appendChild(el('style', {}, css));

    const btn = el('button', { id: 'dbgBtn', title: 'Debug menu' }, 'DBG');
    const panel = el('div', { id: 'dbgPanel' });
    panel.innerHTML = `
      <h3>🛠 Debug <button data-a="close">✕</button></h3>
      <h4>Level</h4>
      <div class="row">
        <button data-a="prev">◀</button><input id="dbgLevel" type="number" min="1" value="1" />
        <button data-a="next">▶</button><button data-a="go">Go</button>
        <button data-a="restart">Restart</button>
      </div>
      <h4>Play</h4>
      <div class="row">
        <button data-a="step">Solver step</button><button data-a="auto" id="dbgAuto">Auto-solve</button>
        <button data-a="win">Instant win</button><button data-a="lose" class="warn">Force lose</button>
        <button data-a="reveal">Show colors</button>
      </div>
      <h4>Speed</h4>
      <div class="row" id="dbgSpeed">
        <button data-s="0.25">0.25×</button><button data-s="0.5">0.5×</button><button data-s="1" class="on">1×</button>
        <button data-s="2">2×</button><button data-s="4">4×</button>
      </div>
      <h4>Economy</h4>
      <div class="row">
        <button data-a="coins">+500 coins</button><button data-a="boosters">+5 boosters</button>
        <button data-a="unlock">Unlock all</button><button data-a="daily">Daily ready</button><button data-a="reset" class="warn">Reset save</button>
      </div>
      <h4>Privacy / Firebase (HSCore)</h4>
      <div class="row">
        <button data-a="pvreset" class="warn">Reset privacy</button><button data-a="pvstate">Privacy state</button><button data-a="remote">Remote values</button>
        <button data-a="crasherr">Crashlytics: test error</button>
      </div>
      <h4>Level info</h4>
      <div id="dbgInfo">–</div>`;
    shell.appendChild(btn);
    shell.appendChild(panel);

    const $lv = panel.querySelector('#dbgLevel');
    let autoTimer = null;

    const busy = () => {
      const s = game.state;
      return !s || s.flyingRopes.length > 0 || s.activeBoxes.some((b) => b && (b.completeTimer >= 0 || b.leaving)) || s.arrows.some((a) => a.bonk);
    };

    function solverStep() {
      const s = game.state;
      if (!s || s.status !== 'playing' || busy()) return false;
      const snap = game.solverSnapshot();
      if (!snap) return false;
      const res = global.ArrowSolver.solve(snap.model, snap.st, { budget: 60000 });
      if (!res.solved || !res.path.length) {
        s.toast = { text: 'Solver: no solution from here', t: 1.6 };
        return false;
      }
      const id = snap.model.ids[res.path[0]];
      const arrow = s.arrows.find((a) => a.id === id);
      game.onArrowTap(arrow);
      return true;
    }

    function stopAuto() {
      clearInterval(autoTimer);
      autoTimer = null;
      panel.querySelector('#dbgAuto').classList.remove('on');
    }

    function refreshInfo() {
      const s = game.state;
      const def = game.levelDef;
      if (!s || !def) {
        panel.querySelector('#dbgInfo').textContent = 'No level loaded';
        return;
      }
      $lv.value = s.level;
      const model = global.ArrowSolver.buildModel(def);
      let seed = 7;
      const rng = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
      const casual = global.ArrowSolver.casualSuccessRate(model, 200, rng);
      let minDock = '?';
      for (let d = 0; d <= model.dockSize; d++) {
        if (global.ArrowSolver.solve(model, null, { dockSize: d, budget: 40000 }).solved) { minDock = d; break; }
      }
      const colors = new Set(def.arrows.map((a) => a.color));
      const layers = global.ArrowSolver.peelLayers(model);
      const snap = game.solverSnapshot();
      let fromHere = 'busy';
      if (snap) {
        const r = global.ArrowSolver.solve(snap.model, snap.st, { budget: 60000 });
        fromHere = r.solved ? 'solvable (' + r.path.length + ' moves)' : r.exhausted ? 'unknown (budget)' : 'NOT solvable';
      }
      panel.querySelector('#dbgInfo').textContent =
        'id        ' + (def.levelId || 'generated') + '  "' + (def.name || '') + '"\n' +
        'grid      ' + def.rows + '×' + def.cols + '   ropes ' + def.arrows.length + '   hidden ' + def.arrows.filter((a) => a.hidden).length + '\n' +
        'colors    ' + colors.size + '   holders ' + def.activeBoxCount + ' visible / ' + def.boxQueue.length + ' total\n' +
        'dock      ' + s.dock.length + ' pins   min needed ' + minDock + '\n' +
        'depth     ' + (layers ? Math.max(...layers) + 1 : '?') + ' peel layers\n' +
        'casual    ' + Math.round(casual * 100) + '% win (random parking)\n' +
        'now       ' + fromHere + '\n' +
        'save      lv ' + game.save.level + '  coins ' + game.save.coins + '  ' + JSON.stringify(game.save.boosters);
    }

    // Wipe all saved data and return to a fresh start (level 1, starting coins, no boosters).
    // Done in place so it works even where location.reload() is blocked; then reloads anyway.
    function resetEverything() {
      try {
        for (let i = localStorage.length - 1; i >= 0; i--) {
          const k = localStorage.key(i);
          if (k && k.indexOf('arrow_box_puzzle') === 0) localStorage.removeItem(k);
        }
      } catch (_) {}
      game.levelToken = (game.levelToken || 0) + 1; // cancels pending win/lose popups
      game.stopCountdown();
      game.timeScale = 1;
      game.paused = false;
      game.displayCoins = null;
      game.unlockQueue = [];
      game.save = game.loadSave();
      game.persistSave();
      game.sound.sfxEnabled = game.save.sfx;
      game.sound.setMusicEnabled(game.save.music);
      game.state = null;
      if (global.UiFx) global.UiFx.clear();
      document.querySelectorAll('.overlay').forEach((o) => o.classList.remove('open'));
      document.getElementById('hudCoinPill').classList.remove('raised');
      panel.querySelectorAll('#dbgSpeed button').forEach((x) => x.classList.toggle('on', x.dataset.s === '1'));
      game.updateBoosterUI();
      game.showScreen('home');
      $lv.value = 1;
      setTimeout(() => {
        try { location.reload(); } catch (_) {}
      }, 250);
    }

    btn.addEventListener('click', () => {
      panel.classList.toggle('open');
      if (panel.classList.contains('open')) refreshInfo();
    });

    // Jump = make that level the player's current progress (map, home card, PLAY button all follow),
    // then start it. Levels below it count as unlocked; going back lowers progress on purpose.
    function jumpTo(n) {
      game.save.level = n;
      game.persistSave();
      game.updateSettingsUI();
      return game.startLevel(n).then(refreshInfo);
    }

    panel.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.s) {
        game.timeScale = parseFloat(b.dataset.s);
        panel.querySelectorAll('#dbgSpeed button').forEach((x) => x.classList.toggle('on', x === b));
        return;
      }
      const s = game.state;
      const lvl = Math.max(1, parseInt($lv.value, 10) || 1);
      document.querySelectorAll('.overlay').forEach((o) => o.classList.remove('open'));
      game.paused = false;
      switch (b.dataset.a) {
        case 'close': panel.classList.remove('open'); break;
        case 'prev': $lv.value = Math.max(1, lvl - 1); stopAuto(); jumpTo(lvl - 1 || 1); break;
        case 'next': $lv.value = lvl + 1; stopAuto(); jumpTo(lvl + 1); break;
        case 'go': stopAuto(); jumpTo(lvl); break;
        case 'restart': stopAuto(); if (s) game.startLevel(s.level).then(refreshInfo); break;
        case 'step': solverStep(); break;
        case 'auto':
          if (autoTimer) { stopAuto(); break; }
          b.classList.add('on');
          autoTimer = setInterval(() => {
            const st = game.state;
            if (!st || st.status !== 'playing') return stopAuto();
            if (!busy()) solverStep();
          }, 120);
          break;
        case 'win':
          if (!s || s.status !== 'playing') break;
          stopAuto();
          for (const a of s.arrows) a.removing = true;
          s.activeBoxes = s.activeBoxes.map(() => null);
          s.boxQueue.length = 0;
          s.dock = s.dock.map(() => null);
          s.dockWind = s.dockWind.map(() => 0);
          s.flyingRopes.length = 0;
          game.checkWinOrLose();
          break;
        case 'lose': if (s && s.status === 'playing') { stopAuto(); game.triggerLose(); } break;
        // forget the age / terms / consent answers (not the game save) and reload: first launch again
        case 'pvreset': if (global.HSCore && global.HSCore.Privacy) global.HSCore.Privacy.reset().then(() => location.reload()); break;
        case 'pvstate': if (global.HSCore && global.HSCore.Privacy) console.log('[privacy]', global.HSCore.Privacy.state()); break;
        case 'crasherr': if (global.HSCore && global.HSCore.Crashlytics) global.HSCore.Crashlytics.testError(); break;
        case 'reveal': if (s) for (const a of s.arrows) if (a.hidden) { a.hidden = false; a.revealAnim = 1; } break;
        case 'remote': if (global.Tuning) { const v = global.Tuning.dump(); const R = global.HSCore && global.HSCore.Remote; alert('Remote ' + (R ? R.source() + ' / ' + R.env() : 'off') + '\n' + Object.keys(v).map((k) => k + ' = ' + v[k]).join('\n')); } break;
        case 'coins': game.save.coins += 500; game.persistSave(); game.updateCoinsUI(true); refreshInfo(); break;
        case 'boosters':
          for (const k of Object.keys(game.save.boosters)) game.save.boosters[k] += 5;
          game.persistSave(); game.updateBoosterUI(); refreshInfo(); break;
        case 'daily':
          if (game.daily) { game.daily.debugReady(); game.daily.open(); }
          break;
        case 'unlock':
          game.save.seen = Object.assign(game.save.seen || {}, { hint: true, cut: true, spool: true, reveal: true, magnet: true, shuffle: true });
          game.persistSave(); game.updateBoosterUI(); refreshInfo(); break;
        case 'reset':
          // confirm() is blocked in many embedded previews, so confirm with a second tap instead
          if (!b.dataset.armed) {
            b.dataset.armed = '1';
            b.textContent = 'Tap again to reset!';
            clearTimeout(b._disarm);
            b._disarm = setTimeout(() => {
              delete b.dataset.armed;
              b.textContent = 'Reset save';
            }, 3000);
            break;
          }
          clearTimeout(b._disarm);
          delete b.dataset.armed;
          b.textContent = 'Reset save';
          stopAuto();
          resetEverything();
          panel.classList.remove('open');
          break;
      }
    });
  }

  if (document.readyState === 'loading') window.addEventListener('DOMContentLoaded', init);
  else init();
})(window);
