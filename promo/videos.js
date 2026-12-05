/*
 * The hook videos. Each entry: { title, run(D) }. run() sets the board up (not recorded), calls
 * D.startRecording(), plays the video, and ends with D.stopRecording().
 * Render with:  node tools/makePromo.mjs <id> [--fps 30] [--keep]
 * Text markup: *gold*  _red_  ~green~   (y = fraction of screen height)
 */
(function (global) {
  'use strict';
  const V = {};

  // shared ending: the picture reveal, a caption, then the end card
  async function reveal(D, caption, o) {
    o = o || {};
    await D.camReset(0.5);
    await D.wait(0.25);
    let t = null;
    if (caption) t = D.text(caption, { y: o.y || 0.13, size: o.size || 50, anim: 'slam' });
    await D.wait(o.hold || 1.9);
    if (t) t.out(0.2);
    await D.endCard({ sub: o.sub });
    await D.wait(o.endHold || 1.6);
    D.stopRecording();
  }

  // find a board (level + moves played) where exactly one rope can move and the level is still
  // solvable: random move orders on the solver model, keep the fullest such board
  async function oneFreeBoard(D, levels) {
    const S = global.ArrowSolver, G = D.game();
    let best = null;
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (const n of levels) {
      await D.level(n, { banner: false, reveal: true });
      const model = G.solverModel;
      const total = model.n;
      for (let roll = 0; roll < 250; roll++) {
        const st = S.initialState(model);
        const path = [];
        for (let guard = 0; guard < total; guard++) {
          const free = [];
          for (let i = 0; i < model.n; i++) if (!st.removed[i] && S.isFree(model, st, i)) free.push(i);
          if (free.length === 1 && st.left >= 6 && (!best || st.left / total > best.frac)) {
            const res = S.solve(model, S.cloneState(st), { budget: 30000 });
            if (res.solved) best = { level: n, path: path.slice(), frac: st.left / total, left: st.left };
          }
          if (!free.length) break;
          const pick = free[Math.floor(rnd() * free.length)];
          if (!S.applyMove(model, st, pick)) break;
          path.push(pick);
        }
      }
    }
    if (!best) return null;
    await D.level(best.level, { banner: false, reveal: true });
    D.fastForward(best.path.map((i) => G.solverModel.ids[i]));
    await D.settled();
    const free = D.freeRopes();
    return free.length === 1 ? { level: best.level, rope: free[0], left: best.left } : null;
  }

  // ---------------------------------------------------------------- H1
  V['one-rope'] = {
    title: 'Only 1 rope can move',
    async run(D) {
      const G = D.game();
      const found = await oneFreeBoard(D, [99, 100, 97, 90, 70, 95]);
      if (!found) throw new Error('no one-free board found');
      D.meta.level = found.level;
      const board = D.partLocal('board');
      await D.rec();
      D.camTo({ s: 1.0, dur: 0 });
      D.camTo({ s: 1.12, x: board.x, y: board.y - 20, dur: 3.2, ease: 'inOut' });
      D.text('Only *1 rope*\ncan move!', { y: 0.12, size: 50 });
      await D.wait(0.7);
      const pill = D.pill('Can you find it? 👀', { y: 0.245, sound: 'popup' });
      await D.wait(0.6);
      await D.countdown(3, { y: 0.36, size: 96, step: 0.75 });
      pill.out();
      const mk = D.mark(found.rope, 'good');
      D.showHand(true);
      D.handStart();
      await D.wait(0.5);
      await D.tap(found.rope, { move: 0.45, hold: 0.15 });
      mk.out(0.2);
      D.actors.forEach((a) => { if (a.node.classList.contains('pd-txt')) a.out(0.2); });
      await D.wait(0.25);
      const t2 = D.text('Did you get it? 🤯', { y: 0.13, size: 46 });
      await D.camReset(0.6);
      await D.playPlan(Infinity, { speed: 1.5, move: 0.2, maxTime: 3.2 });
      t2.out();
      await D.jumpCut(12);
      await D.finish({ speed: 1.6, move: 0.18 });
      D.showHand(false);
      await reveal(D, null, { hold: 2.2, sub: 'Can you solve all *100*?' });
    }
  };

  // ---------------------------------------------------------------- H2
  V['guess-picture'] = {
    title: 'Guess the picture',
    async run(D) {
      const G = D.game();
      const LV = 97; // Fox
      G.save.level = LV;
      delete G.save.stars[LV];
      await D.level(LV, { reveal: true });
      await D.rec();
      D.banner();
      const t = D.text('*Guess* the picture!', { y: 0.12, size: 50 });
      await D.wait(0.5);
      const p = D.pill('Answer at the end 🤔', { y: 0.235, sound: 'popup' });
      await D.wait(1.3);
      D.hideBanner();
      D.showHand(true);
      D.handStart();
      await D.playPlan(Infinity, { speed: 1.35, move: 0.22, maxTime: 3.0 });
      t.out(); p.out();
      await D.playPlan(Infinity, { speed: 1.5, move: 0.2, maxTime: 2.0 });
      const q = D.pill('Any guesses yet? 👇', { y: 0.13, sound: 'popup' });
      await D.playPlan(Infinity, { speed: 1.5, move: 0.2, maxTime: 2.0 });
      q.out();
      await D.jumpCut(10);
      await D.finish({ speed: 1.6, move: 0.18 });
      D.showHand(false);
      await reveal(D, "It's a *FOX!* 🦊", { y: 0.12, hold: 2.3, sub: 'A new picture in every level' });
    }
  };

  // ---------------------------------------------------------------- H3
  V['satisfying'] = {
    title: 'Satisfying / sound on',
    async run(D) {
      const LV = 100; // Peacock, 6 colours
      await D.level(LV, { banner: false, reveal: true });
      const board = D.partLocal('board');
      await D.rec();
      D.camTo({ s: 1.06, x: board.x, y: board.y - 40, dur: 0 });
      D.camTo({ s: 1.0, dur: 6, ease: 'inOut' });
      const t = D.text('Sound *ON* 🔊', { y: 0.12, size: 48 });
      await D.wait(0.3);
      const p = D.pill('The most satisfying puzzle 🧵', { y: 0.225, sound: 'popup' });
      await D.playPlan(Infinity, { speed: 1.25, hand: false, gap: 0.16, maxTime: 2.4 });
      t.out(); p.out();
      await D.playPlan(Infinity, { speed: 1.35, hand: false, gap: 0.12, maxTime: 6 });
      await D.jumpCut(14);
      await D.finish({ speed: 1.4, hand: false, gap: 0.1 });
      await reveal(D, 'So *satisfying* 😍', { hold: 2.2, sub: 'Pull. Wind. *Reveal.*' });
    }
  };

  // ---------------------------------------------------------------- H4
  // Build a board with the dock one pin from full, still solvable, then make the save
  V['one-pin-left'] = {
    title: 'One wrong tap = game over',
    async run(D) {
      const G = D.game(), S = global.ArrowSolver;
      let setup = null;
      for (const n of [39, 45, 49, 57, 59, 28, 35]) {
        await D.level(n, { banner: false, reveal: true });
        const cap = G.state.dock.length;
        for (let guard = 0; guard < 80; guard++) {
          await D.settled();
          const filled = G.state.dock.filter((c) => c).length;
          if (filled >= cap - 1) break;
          const snap = G.solverSnapshot();
          if (!snap) break;
          // a free rope that parks in the dock and keeps the level solvable
          let pick = null;
          for (const a of D.freeRopes()) {
            if (D.wouldGo(a) !== 'dock') continue;
            const i = snap.idx.get(a.id);
            const st = S.cloneState(snap.st);
            if (!S.applyMove(snap.model, st, i)) continue;
            const res = S.solve(snap.model, st, { budget: 60000 });
            if (res.solved) { pick = a; break; }
          }
          if (pick) D.fastForward([pick.id]);
          else { const plan = D.plan(); if (!plan || !plan.length) break; D.fastForward([plan[0]]); }
        }
        const filled = G.state.dock.filter((c) => c).length;
        const plan = D.plan();
        if (filled === cap - 1 && plan && plan.length > 6) {
          const good = D.rope(plan[0]);
          const bad = D.freeRopes().find((a) => a.id !== good.id && D.wouldGo(a) === 'dock');
          if (good && bad && D.wouldGo(good) === 'box') { setup = { n, good, bad }; break; }
        }
      }
      if (!setup) throw new Error('no near-full dock board found');
      D.meta.level = setup.n;
      const dock = D.partLocal('dock');
      await D.rec();
      D.camTo({ s: 1.45, x: dock.x, y: dock.y + 10, dur: 0 });
      const vig = D.vignette();
      const t1 = D.text('Only *1 pin* left...', { y: 0.12, size: 50 });
      for (let i = 0; i < 4; i++) setTimeout(() => D.sfx('tick', 0.5), i * 450);
      D.shake(3, 1.6);
      await D.wait(1.3);
      t1.out(0.15);
      const t2 = D.text('One wrong tap =\n_GAME OVER_ 💀', { y: 0.13, size: 46, anim: 'slam' });
      D.shake(7, 0.3);
      await D.camTo({ s: 1, dur: 0.7 });
      await D.wait(0.4);
      D.showHand(true);
      D.handStart();
      await D.handTo(D.ropeScreen(setup.bad), 0.5);
      const mb = D.mark(setup.bad, 'bad');
      await D.wait(0.9);
      await D.handTo(D.ropeScreen(setup.good), 0.5);
      const mg = D.mark(setup.good, 'good');
      await D.wait(0.6);
      await D.tap(setup.good, { move: 0.1 });
      mb.out(); mg.out(); vig.out(0.4); t2.out(0.2);
      await D.wait(0.9);
      D.text('~PHEW!~ 😮‍💨', { y: 0.13, size: 56, anim: 'pop' });
      await D.playPlan(Infinity, { speed: 1.5, move: 0.2, maxTime: 2.2 });
      D.actors.forEach((a) => { if (a.node.classList.contains('pd-txt')) a.out(0.2); });
      await D.jumpCut(8);
      await D.finish({ speed: 1.6, move: 0.18 });
      D.showHand(false);
      await reveal(D, 'Could *you* do it? 🧠', { hold: 2.0, sub: 'Plan every tug!' });
    }
  };

  // ---------------------------------------------------------------- H5
  V['level-1-vs-100'] = {
    title: 'Level 1 vs Level 100',
    async run(D) {
      const G = D.game();
      await D.level(1, { banner: false });
      await D.rec();
      const t = D.text('Level *1* 😊', { y: 0.12, size: 56 });
      D.showHand(true);
      D.handStart();
      await D.wait(0.3);
      await D.finish({ speed: 1.5, move: 0.2 });
      D.showHand(false);
      await D.wait(0.9);
      t.out(0.15);
      // hard cut to the boss
      D.flash('#fff', 0.35);
      D.sfx('bonk', 0.6);
      await D.level(100, { banner: false, reveal: true });
      const board = D.partLocal('board');
      D.camTo({ s: 1.25, x: board.x, y: board.y, dur: 0 });
      D.camTo({ s: 1, dur: 2.4, ease: 'inOut' });
      D.shake(9, 0.45);
      const t2 = D.text('Level *100* 😳', { y: 0.12, size: 60, anim: 'slam' });
      await D.wait(1.0);
      const colors = new Set(D.ropes().map((a) => a.color).filter((c) => c !== 'rainbow')).size;
      const p = D.pill(`${colors} colors. ${D.ropes().length} ropes. 🔥`, { y: 0.225, sound: 'popup' });
      D.showHand(true);
      await D.playPlan(Infinity, { speed: 1.6, move: 0.18, maxTime: 3.5 });
      t2.out(); p.out();
      await D.jumpCut(14);
      await D.finish({ speed: 1.7, move: 0.16 });
      D.showHand(false);
      await reveal(D, 'How far can *you* get?', { size: 44, hold: 2.0, sub: '100 levels. 10 worlds.' });
    }
  };

  // ---------------------------------------------------------------- H6
  V['which-rope'] = {
    title: 'Which rope is free?',
    async run(D) {
      const G = D.game();
      let setup = null;
      for (const n of [19, 22, 28, 25, 33, 38]) {
        await D.level(n, { banner: false, reveal: true });
        const plan = D.plan() || [];
        D.fastForward(plan.slice(0, 2));
        await D.settled();
        const free = D.freeRopes();
        const plan2 = D.plan() || [];
        const good = plan2.length ? D.rope(plan2[0]) : null;
        // a long rope blocked near its tip: looks free, isn't
        const blocked = D.ropes().filter((a) => !D.isFree(a) && a.cells.length >= 2).map((a) => ({ a, b: G.findBlocker(a) }))
          .filter((x) => x.b && x.b.arrow && x.b.steps >= 2).sort((x, y) => y.b.steps - x.b.steps)[0];
        if (good && blocked && free.length <= 4) { setup = { n, good, bad: blocked.a }; break; }
      }
      if (!setup) throw new Error('no board found');
      D.meta.level = setup.n;
      G.state.hearts = 3; G.updateHeartsUI && G.updateHeartsUI();
      await D.rec();
      const t = D.text('Which rope is *free*? 🤔', { y: 0.12, size: 46 });
      await D.wait(1.0);
      D.showHand(true);
      D.handStart();
      await D.tap(setup.bad, { move: 0.5, hold: 0.2 });
      await D.wait(0.25);
      D.shake(8, 0.35);
      t.out(0.15);
      const mb = D.mark(setup.bad, 'bad');
      const t2 = D.text('_NOPE!_ ❌', { y: 0.13, size: 60, anim: 'slam', sound: false });
      await D.wait(1.2);
      mb.out(); t2.out(0.15);
      const t3 = D.text('This one! ✅', { y: 0.13, size: 52 });
      const mg = D.mark(setup.good, 'good');
      await D.wait(0.5);
      await D.tap(setup.good, { move: 0.45, hold: 0.1 });
      mg.out();
      await D.wait(0.6);
      t3.out();
      const t4 = D.text('Look *before* you tug 🧠', { y: 0.13, size: 44 });
      await D.playPlan(Infinity, { speed: 1.5, move: 0.2, maxTime: 2.6 });
      t4.out();
      await D.jumpCut(9);
      await D.finish({ speed: 1.6, move: 0.18 });
      D.showHand(false);
      await reveal(D, null, { hold: 2.2, sub: 'Easy to learn. Hard to *master*.' });
    }
  };

  global.PromoVideos = V;
})(window);
