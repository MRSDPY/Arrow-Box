// Logical model + solver for Arrow Box Puzzle (rope arrows, spool holders, holding dock).
// Shared by the game (hints) and tools/arrowLevelGen.js (level generation & verification).
//
// Rules mirrored from arrowGame.js:
//  - An arrow can leave when no other remaining arrow occupies a cell on the ray from
//    its head to the board edge.
//  - A leaving rope goes to the first active holder of its color with a free spool,
//    otherwise to a free dock spool. No holder and a full dock = illegal move.
//  - A holder with 3 spools wound completes; the next queued holder takes its place and
//    immediately pulls matching ropes from the dock.
//  - Rainbow thread (color 'rainbow') is a wildcard: it goes to the first open holder whose
//    color is still short of ropes (need = spools left for that color - ropes of it left),
//    else to the dock; a new holder pulls rainbows from the dock after its own color.
//    Each color has 3 x holders - (rainbows standing in for it) ropes, so a rainbow can only
//    ever land where a rope is missing and never strands a holder.
//  - Buttons (def.buttons = [[r,c],...]) sit on board cells and block rays like ropes. A button
//    pops by itself once no remaining rope occupies a cell next to it (4-neighbours). So a button
//    on an arrow's ray is equivalent to "all ropes touching that button" blocking it, and the
//    model folds that into `blockers` (no extra state). A rope touching a button on its own ray
//    lists itself as a blocker and can never leave: such boards are rejected by the generator.
//  - Locked holders (def.boxLocks[q] = N for queue entry q): the holder takes no ropes until N
//    more ropes have left the board after it appeared. Each launch ticks the locks of the holders
//    that were already showing (the rope's own target is chosen first); a holder that opens pulls
//    matching ropes (then rainbows) from the dock like a newly arrived holder. Once the board is
//    empty nothing can count a lock down, so every lock opens at once (no soft-lock), and a locked
//    holder arriving later opens on arrival.
//  - Pulleys (def.pulleys = [[r, c, 'cw'|'ccw'], ...]) sit on board cells. A line of fire that
//    reaches a pulley turns a quarter turn (clockwise / counter-clockwise) and carries on; the
//    pulley itself never blocks. trace() is the one ray tracer shared by solver, game, renderer and
//    generator. A ray that loops forever, or comes back through its own rope, can never leave.
//  - Stitched pairs (def.pairs = [[idA, idB], ...]): two ropes sewn together leave together.
//    The pair can move when both are free (each ignores its partner as a blocker) and both find
//    a spool (A is placed first, then B). It is one move: A then B, both tick the locks.
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.ArrowSolver = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const DIRS = { U: [-1, 0], D: [1, 0], L: [0, -1], R: [0, 1] };
  const TURN = { cw: { U: 'R', R: 'D', D: 'L', L: 'U' }, ccw: { U: 'L', L: 'D', D: 'R', R: 'U' } };

  // pulley lookup: 'r,c' -> 'cw' | 'ccw'
  function pulleyMap(list) {
    const m = new Map();
    for (const p of list || []) m.set(p[0] + ',' + p[1], p[2] === 'ccw' ? 'ccw' : 'cw');
    return m;
  }

  // Line of fire from `head` going `dir`, turning at pulleys.
  // Returns { cells: [[r,c], ...] (in order, head excluded), exitDir, loop }.
  function trace(rows, cols, head, dir, pulleys) {
    const cells = [];
    const seen = new Set();
    let [r, c] = head;
    let d = dir;
    for (;;) {
      const [dr, dc] = DIRS[d];
      r += dr;
      c += dc;
      if (r < 0 || r >= rows || c < 0 || c >= cols) return { cells, exitDir: d, loop: false };
      cells.push([r, c]);
      const turn = pulleys && pulleys.get(r + ',' + c);
      if (turn) {
        const key = r + ',' + c + d;
        if (seen.has(key)) return { cells, exitDir: d, loop: true };
        seen.add(key);
        d = TURN[turn][d];
      }
    }
  }
  const RAINBOW = 'rainbow';

  function buildModel(def) {
    const n = def.arrows.length;
    const owner = new Map();
    def.arrows.forEach((a, i) => {
      for (const [r, c] of a.cells) owner.set(r + ',' + c, i);
    });
    // ropes touching each button: the button pops once they are all gone
    const buttons = (def.buttons || []).map(([br, bc]) => {
      const t = new Set();
      for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
        const o = owner.get(br + dr + ',' + (bc + dc));
        if (o !== undefined) t.add(o);
      }
      return Array.from(t);
    });
    const buttonAt = new Map();
    (def.buttons || []).forEach(([br, bc], j) => buttonAt.set(br + ',' + bc, j));
    const pulleys = pulleyMap(def.pulleys);
    const blockers = def.arrows.map((a, i) => {
      const set = new Set();
      const ray = trace(def.rows, def.cols, a.cells[a.cells.length - 1], a.dir, pulleys);
      if (ray.loop) set.add(i); // circles forever between pulleys: can never leave
      for (const [r, c] of ray.cells) {
        const o = owner.get(r + ',' + c);
        if (o !== undefined) set.add(o); // o === i: the bent ray runs back through its own rope
        const bj = buttonAt.get(r + ',' + c);
        if (bj !== undefined) for (const t of buttons[bj]) set.add(t); // may include i itself = stuck
      }
      return Array.from(set);
    });
    // stitched pairs: partner index per arrow (-1 = single); partners never block each other
    const pair = new Array(n).fill(-1);
    const idx = new Map(def.arrows.map((a, i) => [a.id, i]));
    for (const [pa, pb] of def.pairs || []) {
      const i = idx.get(pa), j = idx.get(pb);
      if (i === undefined || j === undefined) continue;
      pair[i] = j;
      pair[j] = i;
    }
    for (let i = 0; i < n; i++) if (pair[i] >= 0) blockers[i] = blockers[i].filter((b) => b !== pair[i]);
    const cham = def.arrows.map((a) => (a.cham ? { alt: a.cham.alt, p: a.cham.p | 0 } : null));
    return {
      n,
      pair,
      cham,
      hasCham: cham.some(Boolean),
      locks: def.boxQueue.map((_, q) => (def.boxLocks && def.boxLocks[q]) | 0),
      // holder sizes (World 9+): spools per queue entry, default 3
      caps: def.boxQueue.map((_, q) => (def.boxCaps && def.boxCaps[q]) || 3),
      colors: def.arrows.map((a) => a.color),
      ids: def.arrows.map((a) => a.id),
      blockers,
      buttons,
      queue: def.boxQueue.slice(),
      activeCount: def.activeBoxCount,
      dockSize: def.dockSize || 5
    };
  }

  function initialState(model) {
    const boxes = [];
    let qi = 0;
    for (let i = 0; i < model.activeCount && qi < model.queue.length; i++) {
      boxes.push({ c: model.queue[qi], f: 0, lk: model.locks[qi], cap: model.caps[qi] });
      qi++;
    }
    return { removed: new Uint8Array(model.n), boxes, qi, dock: [], left: model.n, cl: 0 };
  }

  function cloneState(st) {
    return {
      removed: st.removed.slice(),
      boxes: st.boxes.map((b) => (b ? { c: b.c, f: b.f, lk: b.lk | 0, cap: b.cap } : null)),
      qi: st.qi,
      dock: st.dock.slice(),
      left: st.left,
      cl: st.cl | 0
    };
  }

  function ownFree(model, st, i) {
    if (st.removed[i]) return false;
    const bl = model.blockers[i];
    for (let k = 0; k < bl.length; k++) if (bl[k] === i || !st.removed[bl[k]]) return false;
    return true;
  }

  // a stitched rope can only go when its partner is free too
  function isFree(model, st, i) {
    if (!ownFree(model, st, i)) return false;
    const j = model.pair ? model.pair[i] : -1;
    return j < 0 || st.removed[j] ? true : ownFree(model, st, j);
  }

  // spools of `color` still to fill minus ropes of `color` still to come (board + dock)
  function need(model, st, color) {
    let spools = 0;
    for (const b of st.boxes) if (b && b.c === color) spools += b.cap - b.f;
    for (let q = st.qi; q < model.queue.length; q++) if (model.queue[q] === color) spools += model.caps[q];
    let ropes = 0;
    for (let i = 0; i < model.n; i++) if (!st.removed[i] && model.colors[i] === color) ropes++;
    for (const d of st.dock) if (trueColor(d) === color) ropes++;
    return spools - ropes;
  }

  // dock entries: a color id, 'rainbow', or a parked chameleon 'true~alt~p'
  function trueColor(d) {
    const k = d.indexOf('~');
    return k < 0 ? d : d.slice(0, k);
  }
  function chamShows(d, cl) {
    const [t, alt, p] = d.split('~');
    return (cl + (p | 0)) % 2 === 0 ? t : alt;
  }
  // the color a rope shows right now (chameleons flip on every holder clear)
  function liveColor(model, st, i) {
    const ch = model.cham && model.cham[i];
    if (!ch) return model.colors[i];
    return ((st.cl | 0) + ch.p) % 2 === 0 ? model.colors[i] : ch.alt;
  }
  // pull from the dock into holder `slot`: plain ropes of its color, then chameleons showing it,
  // then rainbows it is short of (same order as the game)
  function pullInto(model, st, slot) {
    const nb = st.boxes[slot];
    for (let k = st.dock.length - 1; k >= 0 && nb.f < nb.cap; k--) {
      if (st.dock[k] === nb.c) { st.dock.splice(k, 1); nb.f++; }
    }
    for (let k = st.dock.length - 1; k >= 0 && nb.f < nb.cap; k--) {
      const d = st.dock[k];
      if (d.indexOf('~') > 0 && trueColor(d) === nb.c && chamShows(d, st.cl | 0) === nb.c) { st.dock.splice(k, 1); nb.f++; }
    }
    for (let k = st.dock.length - 1; k >= 0 && nb.f < nb.cap; k--) {
      if (st.dock[k] === RAINBOW && need(model, st, nb.c) > 0) { st.dock.splice(k, 1); nb.f++; }
    }
  }

  function openBox(model, st, color) {
    for (let i = 0; i < st.boxes.length; i++) {
      const b = st.boxes[i];
      if (!b || b.f >= b.cap || b.lk > 0) continue;
      if (color === RAINBOW ? need(model, st, b.c) > 0 : b.c === color) return i;
    }
    return -1;
  }

  // a full holder is replaced by the next queued one; while a stitched pair is being placed the
  // replacement waits until both ropes have a spool (the game animates completion afterwards)
  function finish(model, st, slot) {
    if (st._defer) st._defer.push(slot);
    else completeSlot(model, st, slot);
  }

  // an open holder takes its own color from the dock (then chameleons, then rainbows)
  function pullDock(model, st, slot) {
    pullInto(model, st, slot);
    if (st.boxes[slot].f >= st.boxes[slot].cap) finish(model, st, slot);
  }

  function completeSlot(model, st, slot) {
    st.cl = (st.cl | 0) ^ 1; // a holder cleared: every chameleon flips
    if (st.qi < model.queue.length) {
      const lk = st.left === 0 ? 0 : model.locks[st.qi]; // board empty: nothing could open it
      const nb = { c: model.queue[st.qi], f: 0, lk, cap: model.caps[st.qi] };
      st.qi++;
      st.boxes[slot] = nb;
      if (!(lk > 0)) pullInto(model, st, slot); // locked: waits for ropes to leave the board
    } else {
      st.boxes[slot] = null;
    }
    // other open holders now take parked chameleons that flipped to their color
    if (model.hasCham) {
      for (let i = 0; i < st.boxes.length; i++) {
        const b = st.boxes[i];
        if (i === slot || !b || b.lk > 0 || b.f >= b.cap) continue;
        for (let k = st.dock.length - 1; k >= 0 && b.f < b.cap; k--) {
          const d = st.dock[k];
          if (d.indexOf('~') > 0 && trueColor(d) === b.c && chamShows(d, st.cl) === b.c) { st.dock.splice(k, 1); b.f++; }
        }
      }
    }
    for (let i = 0; i < st.boxes.length; i++) {
      const b = st.boxes[i];
      if (b && b.f >= b.cap && !(st._defer && st._defer.includes(i))) { finish(model, st, i); break; }
    }
  }

  // Mutates st. Returns 'box' | 'dock' | null (illegal). A stitched pair moves as one: A then B,
  // and only if both find a spool (otherwise st is untouched).
  // Chameleon dead end (same rule as ArrowBoxGame.settleStuckChameleon): when no open holder can be
  // finished any more, a parked chameleon in disguise settles on its true color and joins its holder.
  function settleStuck(model, st) {
    if (!model.hasCham) return;
    for (let guard = 0; guard < 8; guard++) {
      const cl = st.cl | 0;
      const k = st.dock.findIndex((d) => d.indexOf('~') > 0 && chamShows(d, cl) !== trueColor(d));
      if (k < 0) return;
      if (st.left > 0 && st.boxes.some((b) => b && b.lk > 0)) return;
      const open = st.boxes.filter((b) => b && !(b.lk > 0) && b.f < b.cap);
      if (!open.length) return;
      const finishable = (b) => {
        let have = 0;
        for (let i = 0; i < model.n; i++) if (!st.removed[i] && (model.colors[i] === b.c || model.colors[i] === RAINBOW)) have++;
        for (const d of st.dock) if (d === b.c || d === RAINBOW || (d.indexOf('~') > 0 && chamShows(d, cl) === b.c)) have++;
        return have >= b.cap - b.f;
      };
      if (open.some(finishable)) return;
      let moved = false;
      for (let q = 0; q < st.dock.length && !moved; q++) {
        const d = st.dock[q];
        if (d.indexOf('~') < 0 || chamShows(d, cl) === trueColor(d)) continue;
        const slot = st.boxes.findIndex((b) => b && !(b.lk > 0) && b.f < b.cap && b.c === trueColor(d));
        if (slot < 0) continue;
        st.dock.splice(q, 1);
        st.boxes[slot].f++;
        if (st.boxes[slot].f >= st.boxes[slot].cap) completeSlot(model, st, slot);
        moved = true;
      }
      if (!moved) return;
    }
  }

  function applyMove(model, st, i, dockSize) {
    const r = applyMoveRaw(model, st, i, dockSize);
    if (r) settleStuck(model, st);
    return r;
  }

  function applyMoveRaw(model, st, i, dockSize) {
    const j = model.pair ? model.pair[i] : -1;
    if (j < 0 || st.removed[j]) return applySingle(model, st, i, dockSize);
    const nx = cloneState(st);
    nx._defer = [];
    const r1 = applySingle(model, nx, i, dockSize);
    if (!r1) return null;
    const r2 = applySingle(model, nx, j, dockSize);
    if (!r2) return null;
    const done = nx._defer;
    delete nx._defer;
    for (const slot of done) if (nx.boxes[slot] && nx.boxes[slot].f >= nx.boxes[slot].cap) completeSlot(model, nx, slot);
    st.removed = nx.removed; st.boxes = nx.boxes; st.qi = nx.qi; st.dock = nx.dock; st.left = nx.left; st.cl = nx.cl;
    return r1 === 'box' && r2 === 'box' ? 'box' : 'dock';
  }

  function applySingle(model, st, i, dockSize) {
    const color = liveColor(model, st, i);
    const bi = openBox(model, st, color);
    const cap = dockSize == null ? model.dockSize : dockSize;
    if (bi === -1 && st.dock.length >= cap) return null;
    // holders locked right now tick down after this rope is placed (new arrivals don't)
    let locked = null;
    for (const b of st.boxes) if (b && b.lk > 0) (locked || (locked = [])).push(b);
    st.removed[i] = 1;
    st.left--;
    let res;
    if (bi !== -1) {
      const b = st.boxes[bi];
      b.f++;
      if (b.f >= b.cap) finish(model, st, bi);
      res = 'box';
    } else {
      const ch = model.cham && model.cham[i];
      st.dock.push(ch ? model.colors[i] + '~' + ch.alt + '~' + ch.p : color);
      res = 'dock';
    }
    if (locked) {
      for (const b of locked) {
        const slot = st.boxes.indexOf(b);
        if (slot === -1) continue;
        b.lk--;
        if (st.left === 0) b.lk = 0; // last rope left the board: every lock opens
        if (b.lk === 0) pullDock(model, st, slot);
      }
    }
    return res;
  }

  function isWon(model, st) {
    return st.left === 0 && st.dock.length === 0 && st.qi >= model.queue.length && st.boxes.every((b) => !b);
  }

  function stateKey(st) {
    let k = '';
    for (let i = 0; i < st.removed.length; i++) k += st.removed[i] ? '1' : '0';
    k += '|' + st.qi + '|';
    for (const b of st.boxes) k += b ? b.c + b.f + '/' + b.cap + (b.lk ? 'L' + b.lk : '') + ',' : '-,';
    k += '|' + st.dock.slice().sort().join(',') + '|' + (st.cl | 0);
    return k;
  }

  // Free arrows that go straight into a holder. Sending these is never harmful, so the
  // solver applies them greedily and only branches on which rope to park in the dock.
  function safeMoves(model, st) {
    const out = [];
    for (let i = 0; i < model.n; i++) {
      if (!isFree(model, st, i) || openBox(model, st, liveColor(model, st, i)) === -1) continue;
      const j = model.pair ? model.pair[i] : -1;
      if (j >= 0 && !st.removed[j]) {
        // a pair is only "safe" when both ropes land straight in holders
        if (j < i) continue;
        const nx = cloneState(st);
        if (applyMove(model, nx, i) !== 'box') continue;
      }
      out.push(i);
    }
    return out;
  }

  function closure(model, st, path, rng) {
    for (;;) {
      const m = safeMoves(model, st);
      if (m.length === 0) return;
      const pick = rng ? m[Math.floor(rng() * m.length)] : m[0];
      applyMove(model, st, pick);
      if (path) path.push(pick);
    }
  }

  // Depth-first search with failure memo. Returns { solved, path, nodes, exhausted }.
  function solve(model, startState, opts) {
    opts = opts || {};
    const dockSize = opts.dockSize == null ? model.dockSize : opts.dockSize;
    const budget = opts.budget || 200000;
    const failed = new Set();
    let nodes = 0;
    let exhausted = false;

    function dfs(st, path) {
      if (++nodes > budget) {
        exhausted = true;
        return false;
      }
      closure(model, st, path);
      if (isWon(model, st)) return true;
      const key = stateKey(st);
      if (failed.has(key)) return false;
      if (st.dock.length < dockSize) {
        // Try arrows that unblock the most first
        const cands = [];
        for (let i = 0; i < model.n; i++) if (isFree(model, st, i)) cands.push(i);
        cands.sort((a, b) => unblockScore(model, st, b) - unblockScore(model, st, a));
        for (const i of cands) {
          const nx = cloneState(st);
          if (!applyMove(model, nx, i, dockSize)) continue; // e.g. a pair that needs two dock pins
          const p2 = path.slice();
          p2.push(i);
          if (dfs(nx, p2)) {
            path.length = 0;
            for (const x of p2) path.push(x);
            return true;
          }
          if (exhausted) return false;
        }
      }
      failed.add(key);
      return false;
    }

    const st = cloneState(startState || initialState(model));
    const path = [];
    const solved = dfs(st, path);
    return { solved, path: solved ? path : null, nodes, exhausted };
  }

  function unblockScore(model, st, i) {
    // how many remaining arrows list i as a blocker
    let s = 0;
    for (let j = 0; j < model.n; j++) {
      if (st.removed[j] || j === i) continue;
      if (model.blockers[j].indexOf(i) !== -1) s++;
    }
    return s;
  }

  // A "casual player": always sends ropes into matching holders when possible, otherwise
  // parks a random free rope. Returns the success fraction over `trials` plays.
  function casualSuccessRate(model, trials, rng) {
    let wins = 0;
    for (let t = 0; t < trials; t++) {
      const st = initialState(model);
      for (;;) {
        closure(model, st, null, rng);
        if (isWon(model, st)) {
          wins++;
          break;
        }
        const free = [];
        for (let i = 0; i < model.n; i++) if (isFree(model, st, i)) free.push(i);
        if (free.length === 0 || st.dock.length >= model.dockSize) break;
        // a random legal parking move (a pair may not fit); none left = stuck
        let moved = false;
        while (free.length && !moved) {
          const k = Math.floor(rng() * free.length);
          moved = !!applyMove(model, st, free[k]);
          free.splice(k, 1);
        }
        if (!moved) break;
      }
    }
    return wins / trials;
  }

  // The casual player again, but one that also taps blocked ropes: every tap has a `miss` chance to hit one and
  // cost a heart. casualSuccessRate() cannot see that, and real players failed level 3 almost only on hearts
  // (2026-12-23). miss 0.16 matches the real level 3. hearts 0 = no hearts on this level.
  // Returns the share of plays that end in { win, hearts, pins }.
  function beginnerOutcome(model, trials, rng, opts) {
    const miss = opts && opts.miss != null ? opts.miss : 0.16;
    const maxHearts = opts && opts.hearts != null ? opts.hearts : 3;
    const out = { win: 0, hearts: 0, pins: 0 };
    for (let t = 0; t < trials; t++) {
      const st = initialState(model);
      let hearts = maxHearts;
      let end = null;
      while (!end) {
        if (isWon(model, st)) { end = 'win'; break; }
        const free = [];
        let blocked = 0;
        for (let i = 0; i < model.n; i++) {
          if (st.removed[i]) continue;
          if (isFree(model, st, i)) free.push(i); else blocked++;
        }
        if (maxHearts > 0 && blocked && rng() < miss) {
          if (--hearts <= 0) end = 'hearts';
          continue;
        }
        const safe = safeMoves(model, st);
        if (safe.length) { applyMove(model, st, safe[Math.floor(rng() * safe.length)]); continue; }
        if (!free.length || st.dock.length >= model.dockSize) { end = 'pins'; break; }
        let moved = false;
        while (free.length && !moved) {
          const k = Math.floor(rng() * free.length);
          moved = !!applyMove(model, st, free[k]);
          free.splice(k, 1);
        }
        if (!moved) end = 'pins';
      }
      out[end]++;
    }
    return { win: out.win / trials, hearts: out.hearts / trials, pins: out.pins / trials };
  }

  // Peel layers: layer 0 = free at start, layer k = free once layers < k are gone.
  function peelLayers(model) {
    const st = initialState(model);
    const layer = new Array(model.n).fill(-1);
    let k = 0;
    let remaining = model.n;
    while (remaining > 0) {
      const free = [];
      for (let i = 0; i < model.n; i++) if (isFree(model, st, i)) free.push(i);
      if (free.length === 0) return null;
      for (const i of free) {
        layer[i] = k;
        st.removed[i] = 1;
        remaining--;
      }
      k++;
    }
    return layer;
  }

  return {
    DIRS,
    TURN,
    pulleyMap,
    trace,
    RAINBOW,
    need,
    liveColor,
    trueColor,
    chamShows,
    buildModel,
    initialState,
    cloneState,
    isFree,
    openBox,
    applyMove,
    isWon,
    safeMoves,
    solve,
    casualSuccessRate,
    beginnerOutcome,
    peelLayers
  };
});
