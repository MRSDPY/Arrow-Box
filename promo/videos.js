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

  // ---------------------------------------------------------------- H7  fail -> retry -> win
  // Tapping without looking costs hearts; the real OUT OF HEARTS popup, TRY AGAIN, then a clean solve.
  V['fail-then-win'] = {
    title: 'I kept losing... then the trick',
    async run(D) {
      const G = D.game();
      const LV = 28;
      await D.level(LV, { banner: false, reveal: true });
      await D.rec();
      const t = D.text('Me tapping\nwithout looking 😅', { y: 0.12, size: 44 });
      D.handStart();
      for (let i = 0; i < 3 && G.state.status === 'playing'; i++) {
        const bad = D.blockedRopes()[i] || D.blockedRopes()[0];
        if (!bad) break;
        await D.tap(bad, { move: i ? 0.3 : 0.45 });
        await D.wait(0.25);
        D.shake(6, 0.3);
        await D.wait(0.35);
      }
      for (let i = 0; i < 60 && G.state.status === 'playing'; i++) await D.wait(0.05);
      t.out(0.15);
      await D.wait(0.7);
      const t2 = D.text('_GAME OVER_ 💔', { y: 0.12, size: 54, anim: 'slam', sound: false });
      await D.wait(1.4);
      t2.out(0.15);
      const t3 = D.text('Try again...\nbut *THINK* first 🧠', { y: 0.12, size: 44 });
      await D.tapEl('#btnRetry', { move: 0.45, hold: 0.15 });
      for (let i = 0; i < 80 && !(G.state && G.state.status === 'playing' && !G.transitioning); i++) await D.wait(0.05);
      await D.wait(0.9);
      D.hideBanner();
      await D.playPlan(Infinity, { speed: 1.4, move: 0.22, maxTime: 2.6 });
      t3.out();
      const t4 = D.text('~Look where it points~ 👀', { y: 0.12, size: 42 });
      await D.playPlan(Infinity, { speed: 1.5, move: 0.2, maxTime: 2.0 });
      t4.out();
      await D.jumpCut(8);
      await D.finish({ speed: 1.6, move: 0.18 });
      D.showHand(false);
      await reveal(D, 'Easy when you *see* it 😎', { size: 44, hold: 2.0, sub: 'Look before you *tug*.' });
    }
  };

  // ================================================================ 16:9 Google Ads (promo/stage.html)
  // The game runs in the middle at full height; top captions go to the left panel, the logo and a
  // feature line sit on the right from the first frame (brand inside the 5 s skip window).

  // ---------------------------------------------------------------- L2  fail, then win (20 s)
  V['ad-fail-then-win'] = {
    title: 'Fail then win (16:9 ad)',
    landscape: true,
    async run(D) {
      const G = D.game();
      D.brandLines = ['*100* hand-made levels', 'A picture in *every* level', '*Free* to play'];
      await D.level(28, { banner: false, reveal: true });
      D.meta.level = 28;
      await D.rec();
      // 0-3 s: three careless taps, every one blocked
      const t = D.text('Me tapping\nwithout\nlooking 🙈', { size: 50 });
      D.handStart();
      for (let i = 0; i < 3 && G.state.status === 'playing'; i++) {
        const bad = D.blockedRopes()[i] || D.blockedRopes()[0];
        if (!bad) break;
        await D.tap(bad, { move: i ? 0.28 : 0.4 });
        await D.wait(0.22);
        D.shake(6, 0.3);
        await D.wait(0.3);
      }
      // 3-6 s: the real OUT OF HEARTS popup
      for (let i = 0; i < 60 && G.state.status === 'playing'; i++) await D.wait(0.05);
      t.out(0.15);
      await D.wait(0.5);
      const t2 = D.text('_GAME OVER_\n💔', { size: 62, anim: 'slam', sound: false });
      await D.wait(1.3);
      t2.out(0.15);
      const t3 = D.text('Okay...\nlet me *actually*\nthink 🧠', { size: 44 });
      await D.tapEl('#btnRetry', { move: 0.45, hold: 0.15 });
      for (let i = 0; i < 80 && !(G.state && G.state.status === 'playing' && !G.transitioning); i++) await D.wait(0.05);
      await D.wait(0.8);
      D.hideBanner();
      // 6-15 s: a clean solve
      await D.playPlan(Infinity, { speed: 1.4, move: 0.22, maxTime: 2.4 });
      t3.out();
      const t4 = D.text('~Look~ before\nyou *pull* 👀', { size: 50 });
      await D.playPlan(Infinity, { speed: 1.5, move: 0.2, maxTime: 2.2 });
      t4.out();
      await D.jumpCut(8);
      const t5 = D.text('Every rope\n*free* ✨', { size: 50 });
      await D.finish({ speed: 1.6, move: 0.18 });
      t5.out(0.15);
      D.showHand(false);
      // 15-20 s: picture reveal, end card
      await reveal(D, 'Easy when\nyou *see* it 😎', { size: 52, hold: 2.0, sub: 'Look before you *tug*.' });
    }
  };

  // ---------------------------------------------------------------- H8  scissors rescue
  V['scissors-save'] = {
    title: 'Stuck rope? Cut it',
    async run(D) {
      const G = D.game();
      let setup = null;
      for (const n of [33, 38, 44, 27, 24]) {
        await D.level(n, { banner: false, reveal: true });
        D.fastForward((D.plan() || []).slice(0, 3));
        await D.settled();
        const stuck = D.blockedRopes().find((a) => D.wouldGo(a) === 'box' && a.cells.length >= 2);
        if (stuck) { setup = { n, stuck }; break; }
      }
      if (!setup) throw new Error('no stuck rope found');
      D.meta.level = setup.n;
      G.state.hearts = 3; G.updateHeartsUI && G.updateHeartsUI();
      await D.rec();
      const t = D.text('This rope is\n*STUCK* 😤', { y: 0.12, size: 48 });
      D.handStart();
      await D.tap(setup.stuck, { move: 0.45 });
      await D.wait(0.6);
      D.shake(5, 0.25);
      t.out(0.15);
      const t2 = D.text('Just *CUT IT* ✂️', { y: 0.12, size: 54, anim: 'slam', sound: false });
      D.sfx('snip', 0.5);
      await D.wait(0.4);
      await D.tapEl(D.booster('cut'), { move: 0.45 });
      await D.wait(0.5);
      await D.tap(setup.stuck, { move: 0.45, cut: true });
      await D.wait(0.8);
      t2.out(0.15);
      const t3 = D.text('Problem solved 😎', { y: 0.12, size: 46 });
      await D.playPlan(Infinity, { speed: 1.5, move: 0.2, maxTime: 2.4 });
      t3.out();
      const p = D.pill('6 boosters to help you out 💡', { y: 0.13, sound: 'popup' });
      await D.playPlan(Infinity, { speed: 1.5, move: 0.2, maxTime: 1.8 });
      p.out();
      await D.jumpCut(8);
      await D.finish({ speed: 1.6, move: 0.18 });
      D.showHand(false);
      await reveal(D, null, { hold: 2.1, sub: 'Stuck? There is always a way.' });
    }
  };

  // ---------------------------------------------------------------- H9  speedrun
  V['speedrun'] = {
    title: 'Beat my time',
    async run(D) {
      const G = D.game();
      const LV = 8; // Cat
      await D.level(LV, { banner: false, reveal: true });
      await D.rec();
      const t = D.text('Can you beat *my time*? ⏱', { y: 0.11, size: 44 });
      const tm = D.timer({ y: 0.215 });
      D.handStart();
      await D.wait(0.3);
      await D.finish({ speed: 1.5, move: 0.17 });
      tm.stop();
      D.sfx('star3', 0.6);
      D.showHand(false);
      t.out(0.15);
      await D.wait(0.25);
      const t2 = D.text('Your turn! 👇', { y: 0.11, size: 50, anim: 'slam', sound: false });
      await D.wait(1.6);
      t2.out(0.15);
      await D.wait(0.3);
      const t3 = D.text('Comment your *time*', { y: 0.11, size: 44 });
      await D.wait(1.2);
      t3.out(0.15); tm.out(0.2);
      await D.endCard({ sub: 'How fast can *you* go?' });
      await D.wait(1.6);
      D.stopRecording();
    }
  };

  // ---------------------------------------------------------------- H10  before / after
  V['before-after'] = {
    title: 'This mess becomes this',
    async run(D) {
      const G = D.game();
      const LV = 98; // Penguin
      await D.level(LV, { banner: false, reveal: true });
      const board = D.partLocal('board');
      await D.rec();
      D.camTo({ s: 1.12, x: board.x, y: board.y, dur: 0 });
      D.camTo({ s: 1.2, x: board.x, y: board.y, dur: 1.6, ease: 'linear' });
      const t = D.text('This mess... 🧶', { y: 0.12, size: 52 });
      await D.wait(1.5);
      t.out(0.1);
      D.flash('#fff', 0.35);
      D.sfx('whoosh', 0.6);
      D.fastForward(D.plan() || []);
      D.muteLog = true;
      for (let i = 0; i < 100 && G.state.status === 'playing'; i++) await D.wait(0.02);
      D.muteLog = false;
      D.sfx('win', 0.75);
      D.camTo({ s: 1.05, x: board.x, y: board.y, dur: 0.8 });
      const t2 = D.text('...becomes *THIS* 😍', { y: 0.12, size: 52, anim: 'slam', sound: false });
      await D.wait(2.4);
      t2.out(0.15);
      const t3 = D.text('Watch how 👇', { y: 0.12, size: 50 });
      D.flash('#fff', 0.3);
      await D.level(LV, { banner: false, reveal: true });
      await D.camReset(0.5);
      D.handStart();
      await D.playPlan(Infinity, { speed: 1.5, move: 0.2, maxTime: 2.5 });
      t3.out();
      await D.playPlan(Infinity, { speed: 1.6, move: 0.18, maxTime: 2.5 });
      await D.jumpCut(8);
      await D.finish({ speed: 1.7, move: 0.16 });
      D.showHand(false);
      await reveal(D, null, { hold: 2.0, sub: 'Every level hides a *picture*' });
    }
  };

  // ---------------------------------------------------------------- H11  mystery rope
  V['mystery-rope'] = {
    title: 'What color is the ? rope',
    async run(D) {
      const G = D.game();
      let setup = null;
      for (const n of [18, 15, 17, 19, 14, 12, 16]) {
        await D.level(n, { banner: false });
        const plan = D.plan() || [];
        // a hidden rope that shows its colour within the next few solver moves
        const hidden = D.ropes().filter((a) => a.hidden && !D.isFree(a));
        for (const h of hidden) {
          // simulate: how many plan moves until it is free?
          let k = -1;
          const S = global.ArrowSolver, snap = G.solverSnapshot();
          const st = S.cloneState(snap.st), hi = snap.idx.get(h.id);
          for (let i = 0; i < Math.min(5, plan.length); i++) {
            S.applyMove(snap.model, st, snap.idx.get(plan[i]));
            if (!st.removed[hi] && S.isFree(snap.model, st, hi)) { k = i + 1; break; }
          }
          if (k >= 2) { setup = { n, h, k }; break; }
        }
        if (setup) break;
      }
      if (!setup) throw new Error('no mystery rope board found');
      D.meta.level = setup.n;
      await D.rec();
      const board = D.partLocal('board');
      D.camTo({ s: 1.15, x: board.x, y: board.y, dur: 1.2 });
      const t = D.text('What color is\nthe *?* rope 🤔', { y: 0.12, size: 46 });
      const mk = D.mark(setup.h, 'ask');
      await D.wait(1.0);
      const p = D.pill('Guess before it shows! 👇', { y: 0.245, sound: 'popup' });
      await D.countdown(3, { y: 0.36, size: 92, step: 0.7 });
      p.out();
      D.handStart();
      // play until it reveals
      await D.playPlan(setup.k + 2, { speed: 1.1, move: 0.3, gap: 0.1, onMove: async () => {} });
      for (let i = 0; i < 40 && setup.h.hidden; i++) await D.wait(0.05);
      mk.out(0.15); t.out(0.15);
      await D.wait(0.2);
      const name = D.colorName(setup.h.color);
      const mg = D.mark(setup.h, 'good');
      const t2 = D.text('It was *' + name + '*! 😲', { y: 0.12, size: 50, anim: 'slam', sound: false });
      D.sfx('sparkle', 0.6);
      await D.wait(1.5);
      mg.out(); t2.out(0.15);
      await D.camReset(0.5);
      const t3 = D.text('Did you guess right? 👇', { y: 0.12, size: 42 });
      await D.playPlan(Infinity, { speed: 1.5, move: 0.2, maxTime: 2.2 });
      t3.out();
      await D.jumpCut(8);
      await D.finish({ speed: 1.6, move: 0.18 });
      D.showHand(false);
      await reveal(D, null, { hold: 2.0, sub: 'Mystery ropes, rainbow ropes and more' });
    }
  };

  // ---------------------------------------------------------------- H12  POV meme
  V['one-more-level'] = {
    title: 'POV: just one more level',
    async run(D) {
      const G = D.game();
      await D.level(45, { banner: false, reveal: true });
      await D.rec('game');
      const t = D.text('POV: it\'s *2 AM*\nand you said "just\none more level" 😴', { y: 0.14, size: 38 });
      D.handStart();
      await D.playPlan(Infinity, { speed: 1.6, move: 0.18, maxTime: 3.0 });
      await D.jumpCut(0);
      for (let i = 0; i < 100 && G.state.status === 'playing'; i++) await D.wait(0.02);
      await D.wait(1.0);
      t.out(0.15);
      // level 2 of the night
      const lv2 = [46, 47, 48];
      const caps = ['One more... 😅', 'OK this is the *last one* 🙈', '...'];
      for (let k = 0; k < lv2.length; k++) {
        D.flash('#fff', 0.25);
        D.sfx('whoosh', 0.5);
        await D.level(lv2[k], { banner: false, reveal: true });
        const c = D.text(caps[k], { y: 0.12, size: 46 });
        await D.playPlan(Infinity, { speed: 1.8, move: 0.16, maxTime: k === 2 ? 1.6 : 1.8 });
        await D.jumpCut(0);
        for (let i = 0; i < 100 && G.state.status === 'playing'; i++) await D.wait(0.02);
        await D.wait(0.8);
        c.out(0.15);
      }
      D.showHand(false);
      const z = D.text('*5 AM* 🌅', { y: 0.12, size: 64, anim: 'slam', sound: false });
      D.shake(6, 0.3);
      await D.wait(1.4);
      z.out(0.15);
      await D.endCard({ sub: 'You have been *warned* 😴' });
      await D.wait(1.6);
      D.stopRecording();
    }
  };

  // ================================================================ 2026-12-21: new look, 4 new concepts
  // ---------------------------------------------------------------- N1
  // Ropes as a boss with a health bar. A real loss a few ropes before the end (comment bait: "I can do better").
  V['so-close'] = {
    title: 'Ropes left counter, loses at the very end',
    async run(D) {
      const G = D.game(), S = global.ArrowSolver;
      // the REAL game: played well first (solver), then carelessly until it is really lost; keep the closest near-miss
      let best = null, seed = 11; const stuck = [], seen = [];
      const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
      for (const n of [49, 59, 65, 79, 45, 57, 39, 35, 69, 55]) {
        await D.level(n, { banner: false, reveal: true });
        const plan = D.plan();
        if (!plan) continue;
        for (let roll = 0; roll < 16 && !(best && best.left <= 3); roll++) {
          await D.level(n, { banner: false, reveal: true });
          const total = D.ropes().length, ids = [];
          for (const id of plan.slice(0, Math.max(0, plan.length - 9 - (roll % 8)))) { const a = D.rope(id); if (a && !a.removing) { ids.push(id); D.fastForward([id]); } }
          while (G.state.status === 'playing') {
            const free = D.freeRopes().filter((a) => !G.partnerOf(a));
            const box = free.filter((a) => D.wouldGo(a) === 'box'), dock = free.filter((a) => D.wouldGo(a) === 'dock');
            const pinFree = G.state.dock.some((d, i) => !d && !G.state.dockIncoming[i]);
            const set = box.length && (rnd() < 0.25 || !dock.length || !pinFree) ? box : dock;
            // pins full and only a stitched pair can still go: not lost, but nothing left for this careless player
            if (!set.length || (set === dock && !pinFree)) { if (set.length) stuck.push({ n, pair: D.freeRopes().some((q) => G.partnerOf(q)) }); break; }
            const a = set[Math.floor(rnd() * set.length)];
            ids.push(a.id);
            D.fastForward([a.id]);
            const still = D.rope(a.id);
            if (still && !still.removing) throw new Error('so-close: rope ' + a.id + ' did not leave on level ' + n);
          }
          const left = D.ropes().length;
          seen.push(n + ':' + G.state.status[0] + left);
          if (G.state.status === 'lost' && G.state.failReason !== 'hearts' && left >= 2 && left <= 6 && ids.length >= 14 && (!best || left < best.left)) best = { n, left, ids, total };
        }
        if (best) break;
      }
      if (!best) throw new Error('no near-miss game found: ' + seen.join(' ') + ' stuck ' + JSON.stringify(stuck.slice(0, 5)));
      await D.level(best.n, { banner: false, reveal: true });
      await D.wait(1.5); // late fail popups of the search are gone
      document.querySelectorAll('.overlay.open').forEach((x) => x.classList.remove('open'));
      D.meta.level = best.n; D.meta.left = best.left; D.meta.stuck = stuck;
      const total = D.ropes().length, ids = best.ids;
      const pins = () => G.state.dock.filter((d, i) => !d && !G.state.dockIncoming[i]).length;
      const log = [];
      const go = async (list, o) => {
        for (const id of list) {
          await D.settled(); // same order and same state as the game that was found
          { const a = D.rope(id); log.push(id + (!a ? '?' : a.removing ? 'r' : !D.isFree(a) ? 'BLOCKED' : D.wouldGo(a)[0]) + pins()); }
          await D.tap(D.rope(id), { move: o.move, after: 0 });
        }
      };
      await D.rec();
      D.meter({ label: 'ROPES LEFT', get: () => D.ropes().length, max: total, y: 0.012 });
      const t = D.text(`*${total} ropes.* ${G.state.dock.length} pins. 😰`, { y: 0.152, size: 34 });
      D.showHand(true); D.handStart();
      G.timeScale = 3;
      const keep = 9, head = Math.min(9, ids.length - keep); // the three parts never overlap
      await go(ids.slice(0, head), { move: 0.12 });
      t.out(0.15);
      await D.settled(); D.flash('#fff', 0.25); D.sfx('whoosh', 0.5);
      D.fastForward(ids.slice(head, ids.length - keep));
      const t2 = D.text('Almost there... 👀', { y: 0.152, size: 34 });
      G.timeScale = 2.4;
      await go(ids.slice(ids.length - keep, ids.length - 3), { move: 0.2 });
      t2.out(0.15);
      const vig = D.vignette();
      await D.settled();
      const t3 = D.text(`_${pins()} pin${pins() === 1 ? '' : 's'} left!_`, { y: 0.152, size: 38, anim: 'slam' });
      G.timeScale = 1;
      const dock = D.partLocal('dock');
      D.camTo({ s: 1.16, x: dock.x, y: dock.y + 130, dur: 1.4 });
      await go(ids.slice(ids.length - 3), { move: 0.34, calm: true });
      await D.settled();
      if (G.state.status !== 'lost') throw new Error('so-close: the game was not lost, nothing to show ' + JSON.stringify({ level: best.n, want: best.left, left: D.ropes().length, status: G.state.status, pinsFree: pins(), taps: log.join(' ') }));
      D.showHand(false); t3.out(0.1);
      D.shake(10, 0.5); D.flash('#FF3050', 0.3);
      await D.camReset(0.35);
      D.text(`NOOO! *${D.ropes().length}* left 😭`, { y: 0.152, size: 42, anim: 'slam' });
      await D.wait(1.7);
      vig.out(0.2);
      await D.endCard({ sub: 'Can *you* clear it?' });
      await D.wait(1.6);
      D.stopRecording();
    }
  };

  // ---------------------------------------------------------------- N2
  // Two free ropes with number signs: one frees nothing, one frees many. The numbers are counted on the real board.
  V['plus-one-or-more'] = {
    title: 'Which rope? +0 or +4',
    async run(D) {
      const G = D.game();
      const frees = (a) => { const b = D.ropes().filter((q) => q !== a && !D.isFree(q)); a.removing = true; const r = b.filter((q) => !G.findBlocker(q)); a.removing = false; return r; };
      let best = null;
      for (const n of [99, 100, 90, 95, 89, 79, 85, 75, 69, 59, 57, 49, 45, 39, 35, 29, 27, 25]) {
        await D.level(n, { banner: false, reveal: true });
        const plan = D.plan() || [];
        for (let k = 0; k < Math.min(plan.length - 10, 30); k++) {
          const good = D.rope(plan[k]);
          if (D.isFree(good) && !G.partnerOf(good) && D.wouldGo(good) === 'box') {
            const g = frees(good).length;
            const bad = D.freeRopes().find((q) => q !== good && !G.partnerOf(q) && frees(q).length === 0 && Math.hypot(D.ropeLocal(q).x - D.ropeLocal(good).x, D.ropeLocal(q).y - D.ropeLocal(good).y) > 110);
            if (bad && g >= 2 && (!best || g > best.g)) best = { n, k, g };
          }
          D.fastForward([plan[k]]);
        }
        if (best && best.g >= 5) break;
      }
      if (!best || best.g < 3) throw new Error('no strong choice board found: ' + JSON.stringify(best));
      await D.level(best.n, { banner: false, reveal: true });
      const plan = D.plan();
      D.fastForward(plan.slice(0, best.k));
      const good = D.rope(plan[best.k]);
      const bad = D.freeRopes().find((q) => q !== good && !G.partnerOf(q) && frees(q).length === 0 && Math.hypot(D.ropeLocal(q).x - D.ropeLocal(good).x, D.ropeLocal(q).y - D.ropeLocal(good).y) > 110);
      D.meta.level = best.n; D.meta.frees = best.g;
      await D.rec();
      const board = D.partLocal('board');
      D.camTo({ s: 1.1, x: board.x, y: board.y - 30, dur: 2.6 });
      const t = D.text('Which one\nfrees *more* ropes?', { y: 0.125, size: 44 });
      await D.wait(0.35);
      const s1 = D.sign(bad, '+?', 'bad'); await D.wait(0.25); const s2 = D.sign(good, '+?', 'good');
      D.showHand(true); D.handStart();
      await D.handTo(D.ropeScreen(bad), 0.45); await D.wait(0.25);
      await D.handTo(D.ropeScreen(good), 0.35); await D.wait(0.2);
      await D.handTo(D.ropeScreen(bad), 0.35);
      await D.countdown(3, { y: 0.34, size: 90, step: 0.6 });
      s1.out(0.1); s2.out(0.1);
      const e1 = D.sign(bad, '+0', 'bad'); const e2 = D.sign(good, '+' + best.g, 'good');
      D.sfx('sparkle', 0.6);
      await D.wait(0.75);
      const next = frees(good);
      e1.out(0.15);
      await D.tap(good, { move: 0.3 });
      e2.out(0.2); t.out(0.15);
      const marks = next.map((q) => D.mark(q, 'good'));
      const t2 = D.text(`BOOM! *+${best.g}* 💥`, { y: 0.125, size: 54, anim: 'slam' });
      await D.wait(0.8);
      marks.forEach((m) => m.out(0.15));
      await D.camReset(0.4);
      await D.playPlan(Infinity, { speed: 1.6, move: 0.16, maxTime: 4 });
      t2.out(0.1);
      await D.jumpCut(9);
      await D.finish({ speed: 1.7, move: 0.15 });
      D.showHand(false);
      await reveal(D, 'Did you *pick right?* 👇', { hold: 1.9, sub: 'Think. Pull. *Reveal.*' });
    }
  };

  // ---------------------------------------------------------------- N3
  V['room-makeover'] = {
    title: 'Empty room makeover (Sewing Room)',
    async run(D) {
      const G = D.game();
      await D.level(39, { banner: false, reveal: true });
      G.save.room = { own: {}, use: {}, done: {} };
      G.save.coins = 1200; G.displayCoins = null; G.updateCoinsUI();
      G.room.show(); G.room.celebrate = () => {};
      if (G.guide && G.guide.coach) { G.guide.coach.hide(); G.guide.coach.show = () => {}; } // the video has its own hand
      await D.wait(0.6);
      await D.rec('menu');
      const t = D.text('This room is\n_so empty_ 😢', { y: 0.3, size: 46 });
      await D.wait(1.25);
      t.out(0.15);
      const t2 = D.text('*1,200* coins. Go!', { y: 0.3, size: 46, anim: 'slam' });
      D.showHand(true); D.handStart();
      const color = { curtains: 1, table: 0, machine: 0, chair: 0, lamp: 0, shelf: 0, cat: 0, rug: 0 };
      let i = 0;
      for (const id of ['rug', 'curtains', 'table', 'machine', 'lamp', 'shelf', 'chair', 'cat']) {
        await D.tapEl('#roomPanel .rm-card[data-item="' + id + '"]', { move: 0.22, after: 0.12 });
        if (i++ === 0) t2.out(0.15);
        if (color[id]) await D.tapEl('#roomPanel [data-color="' + color[id] + '"]', { move: 0.14, after: 0.08 });
        await D.tapEl('#roomPanel .rm-buy', { move: 0.17, after: 0.42 });
        const back = document.querySelector('#roomPanel .rm-back');
        if (back && back.offsetParent) await D.tapEl(back, { move: 0.12, after: 0.04 });
      }
      D.showHand(false);
      D.sfx('welldone', 0.7);
      if (global.UiFx) global.UiFx.confettiCannons();
      const box = document.getElementById('roomBox').getBoundingClientRect();
      D.camTo({ s: 1.1, x: box.left + box.width / 2, y: box.top + box.height / 2, dur: 1.6 });
      const t3 = D.text('*So cozy!* 😍', { y: 0.1, size: 54, anim: 'slam' });
      await D.wait(2.1);
      t3.out(0.15);
      await D.camReset(0.3);
      await D.endCard({ sub: 'Solve puzzles. *Fill your room.*' });
      await D.wait(1.6);
      D.stopRecording();
    }
  };

  // ---------------------------------------------------------------- N4
  // Close-up on the holders: thread winds on, the box closes, the bow ties. Few words, sound on.
  V['wait-for-the-bow'] = {
    title: 'Satisfying close-up: wait for the bow',
    async run(D) {
      await D.level(49, { banner: false, reveal: true });
      const plan = D.plan();
      D.fastForward(plan.slice(0, 1));
      const boxes = D.partLocal('boxes');
      // the closing holder is the star: no sparks over it, and it closes in slow motion
      const G = D.game();
      G.fx.burst = () => {}; if (G.fx.ring) G.fx.ring = () => {};
      let on = true;
      (async () => { while (on) { const slow = G.state.activeBoxes.some((b) => b && b.completeTimer >= 0); G.timeScale = slow ? 0.36 : 1.25; await D.wait(1 / 60); } })();
      await D.rec();
      D.camTo({ s: 1.42, x: boxes.x, y: boxes.y + 60, dur: 0 });
      const t = D.text('Wait for the *bow* 🎀', { y: 0.76, size: 46 });
      await D.playPlan(Infinity, { hand: false, gap: 0.2, maxTime: 6.5 });
      t.out(0.2);
      const p = D.pill('Sound ON 🔊', { y: 0.8 });
      await D.playPlan(Infinity, { hand: false, gap: 0.1, maxTime: 4 });
      p.out(0.2);
      on = false; await D.wait(0.05); G.timeScale = 1;
      await D.jumpCut(12);
      await D.camReset(0.8);
      await D.finish({ speed: 1.3, hand: false, gap: 0.08 });
      await reveal(D, 'So *satisfying* 😍', { hold: 2, sub: 'Pull. Wind. *Reveal.*' });
    }
  };

  // ---------------------------------------------------------------- CrazyGames preview videos
  // CrazyGames rules (docs.crazygames.com/requirements/game-covers): 15-20 s (cut at 20), max 50 MB,
  // NO sound, no "Play now" / promo text, no logo intro or black screen, no black bars, no mouse cursor,
  // landscape AND portrait 1080p, the opening frame should look like the cover. So: pure gameplay from
  // the first frame, no captions and no end card; the same level as the covers (Octopus) so the video
  // opens like the cover and ends on the picture. Render: node tools/makePromo.mjs crazygames
  // Plays when someone points at the cover (244 px wide). CrazyGames' tips (docs: requirements/game-covers): the cover is the
  // opening frame, no fast-forwarding (they speed it up a little themselves), no sound, 15-20 s. So: cover -> zoom into a board
  // that is already being played -> its picture within a few seconds -> a big colourful board, one cut, its picture as the ending.
  async function crazyPreview(D) {
    const MIN = 15.6, MAX = 19.6;
    const play = { move: 0.18, gap: 0.03 };
    const cover = document.createElement('img');
    cover.src = 'store/crazygames/cover-' + (window.innerWidth > window.innerHeight ? 'landscape-1920x1080' : 'portrait-800x1200') + '.png';
    cover.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;object-fit:cover;z-index:50';
    await D.level(49, { banner: false, reveal: true }); // Octopus
    D.meta.level = 49;
    await cover.decode();
    D.layer.appendChild(cover);
    await D.wait(0.5); // the board needs one drawn frame before ropes can be skipped
    const plan = D.plan() || [];
    D.fastForward(plan.slice(0, Math.max(0, D.ropes().length - 6)));
    await D.settled();
    await D.rec(null);
    const t0 = performance.now() / 1000;
    const elapsed = () => performance.now() / 1000 - t0;
    D.showHand(true);
    D.handStart();
    const first = D.finish(play); // the first ropes already fly while the cover opens
    await D.wait(0.4);
    for (let k = 0; k < 1; k += 1 / 14) {
      cover.style.transform = 'scale(' + (1 + 0.45 * k * k) + ')';
      cover.style.opacity = String(1 - k * k);
      await D.wait(1 / 30);
    }
    cover.remove();
    await first;
    D.showHand(false);
    await D.wait(1.7); // the picture appears (the game's own win animation)
    D.flash('#fff', 0.28);
    await D.level(100, { banner: false, reveal: true }); // Peacock, 6 colours
    D.showHand(true);
    await D.playPlan(Infinity, Object.assign({ maxTime: 4.7 }, play));
    if (D.game().state.status === 'playing' && D.ropes().length > 6) await D.jumpCut(6);
    await D.finish(play);
    D.showHand(false);
    const end = Math.min(MAX, Math.max(MIN, elapsed() + 2));
    while (elapsed() < end) await D.wait(1 / 30);
    D.stopRecording();
  }
  V['cg-landscape'] = { title: 'CrazyGames preview 16:9 (silent, gameplay only)', group: 'crazygames',
    landscape: 'native', silent: true, bitrate: 12e6, run: crazyPreview };
  // CrazyGames wants portrait as 2:3 (1080x1620), not 9:16: the game lays itself out for that screen
  V['cg-portrait'] = { title: 'CrazyGames preview 2:3 (silent, gameplay only)', group: 'crazygames',
    view: [432, 648], silent: true, bitrate: 12e6, run: crazyPreview };

  global.PromoVideos = V;
})(window);
