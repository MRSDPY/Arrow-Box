// Level definitions & deterministic solvable puzzle generator for Arrow Box Puzzle
(function (global) {
  'use strict';

  const DIRS = {
    U: { dr: -1, dc: 0 },
    D: { dr: 1, dc: 0 },
    L: { dr: 0, dc: -1 },
    R: { dr: 0, dc: 1 }
  };
  const DIR_KEYS = ['U', 'D', 'L', 'R'];

  // Deterministic PRNG (Mulberry32)
  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function shuffle(arr, rng) {
    const out = arr.slice();
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const tmp = out[i];
      out[i] = out[j];
      out[j] = tmp;
    }
    return out;
  }

  function inferDir(cells) {
    if (cells.length < 2) return 'R';
    const head = cells[cells.length - 1];
    const prev = cells[cells.length - 2];
    const dr = head[0] - prev[0];
    const dc = head[1] - prev[1];
    if (dr === -1 && dc === 0) return 'U';
    if (dr === 1 && dc === 0) return 'D';
    if (dr === 0 && dc === -1) return 'L';
    return 'R';
  }

  // Check if an arrow's ray from its head to the board edge is clear of OTHER arrows
  function isArrowClear(arrow, arrows, rows, cols) {
    const occupied = new Set();
    for (const other of arrows) {
      if (other.id === arrow.id) continue;
      for (const [r, c] of other.cells) {
        occupied.add(r + ',' + c);
      }
    }
    const head = arrow.cells[arrow.cells.length - 1];
    const d = DIRS[arrow.dir];
    let r = head[0] + d.dr;
    let c = head[1] + d.dc;
    while (r >= 0 && r < rows && c >= 0 && c < cols) {
      if (occupied.has(r + ',' + c)) return false;
      r += d.dr;
      c += d.dc;
    }
    return true;
  }

  // Check if an arrow's own body blocks its head ray (invalid self-blocking shape)
  function isSelfBlocked(cells, dir, rows, cols) {
    const own = new Set();
    for (let i = 0; i < cells.length - 1; i++) {
      own.add(cells[i][0] + ',' + cells[i][1]);
    }
    const head = cells[cells.length - 1];
    const d = DIRS[dir];
    let r = head[0] + d.dr;
    let c = head[1] + d.dc;
    while (r >= 0 && r < rows && c >= 0 && c < cols) {
      if (own.has(r + ',' + c)) return true;
      r += d.dr;
      c += d.dc;
    }
    return false;
  }

  // Find a full peel order (proves no geometric deadlocks)
  function findPeelOrder(arrows, rows, cols, rng) {
    const remaining = arrows.slice();
    const order = [];
    while (remaining.length > 0) {
      const clear = [];
      for (const a of remaining) {
        if (isArrowClear(a, remaining, rows, cols)) {
          clear.push(a);
        }
      }
      if (clear.length === 0) return null;
      const pick = clear[Math.floor(rng() * clear.length)];
      order.push(pick);
      const idx = remaining.indexOf(pick);
      remaining.splice(idx, 1);
    }
    return order;
  }

  // Build a box queue (each entry is a colorId for a 3-slot box) guaranteed solvable with the peel order
  function buildBoxQueueFromPeel(peelOrder, activeBoxCount) {
    // Count how many times each color appears (must be multiple of 3)
    const colorCounts = {};
    for (const a of peelOrder) {
      colorCounts[a.color] = (colorCounts[a.color] || 0) + 1;
    }

    // Track when each group of 3 of a color first becomes needed in the peel order
    const seen = {};
    const boxes = [];
    for (const a of peelOrder) {
      seen[a.color] = (seen[a.color] || 0) + 1;
      // Add a box on the 1st arrow of each group of 3 so the player can clear it as they go
      if (seen[a.color] % 3 === 1) {
        boxes.push(a.color);
      }
    }

    // Ensure every color's total boxes = count / 3
    return {
      boxes,
      activeBoxCount: Math.min(activeBoxCount, boxes.length)
    };
  }

  // Generate a random valid arrow path (straight or bent snake) on empty cells
  function tryGenerateArrow(occupied, rows, cols, minLen, maxLen, allowBend, rng) {
    const empty = [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (!occupied.has(r + ',' + c)) empty.push([r, c]);
      }
    }
    if (empty.length < minLen) return null;

    const targetLen = minLen + Math.floor(rng() * (maxLen - minLen + 1));
    const start = empty[Math.floor(rng() * empty.length)];
    const cells = [start];
    const used = new Set([start[0] + ',' + start[1]]);
    let prevDir = null;

    for (let step = 1; step < targetLen; step++) {
      const cur = cells[cells.length - 1];
      let candidates = [];
      for (const dk of DIR_KEYS) {
        const nr = cur[0] + DIRS[dk].dr;
        const nc = cur[1] + DIRS[dk].dc;
        const key = nr + ',' + nc;
        if (nr >= 0 && nr < rows && nc >= 0 && nc < cols && !occupied.has(key) && !used.has(key)) {
          candidates.push({ r: nr, c: nc, dir: dk });
        }
      }
      if (candidates.length === 0) break;

      if (!allowBend && prevDir) {
        const straight = candidates.filter((x) => x.dir === prevDir);
        if (straight.length === 0) break;
        candidates = straight;
      } else if (allowBend && prevDir && rng() < 0.45) {
        // Prefer continuing straight sometimes for cleaner shapes
        const straight = candidates.filter((x) => x.dir === prevDir);
        if (straight.length > 0) candidates = straight;
      }

      const pick = candidates[Math.floor(rng() * candidates.length)];
      cells.push([pick.r, pick.c]);
      used.add(pick.r + ',' + pick.c);
      prevDir = pick.dir;
    }

    if (cells.length < minLen) return null;
    const dir = inferDir(cells);
    if (isSelfBlocked(cells, dir, rows, cols)) return null;
    return { cells, dir };
  }

  // Generate a guaranteed-solvable level from a config
  function generateLevel(levelNum) {
    const rng = mulberry32(levelNum * 9973 + 1337);

    // Difficulty curve
    let rows, cols, colorCount, boxesPerColor, activeBoxes, minLen, maxLen, allowBend;
    if (levelNum === 1) {
      rows = 5; cols = 5; colorCount = 2; boxesPerColor = 1; activeBoxes = 2; minLen = 2; maxLen = 2; allowBend = false;
    } else if (levelNum === 2) {
      rows = 6; cols = 6; colorCount = 3; boxesPerColor = 1; activeBoxes = 3; minLen = 2; maxLen = 3; allowBend = true;
    } else if (levelNum === 3) {
      rows = 6; cols = 6; colorCount = 4; boxesPerColor = 1; activeBoxes = 3; minLen = 2; maxLen = 3; allowBend = true;
    } else if (levelNum <= 6) {
      rows = 7; cols = 6; colorCount = 4; boxesPerColor = 1; activeBoxes = 4; minLen = 2; maxLen = 4; allowBend = true;
    } else if (levelNum <= 10) {
      rows = 7; cols = 7; colorCount = 5; boxesPerColor = 1; activeBoxes = 4; minLen = 2; maxLen = 4; allowBend = true;
    } else if (levelNum <= 16) {
      rows = 8; cols = 7; colorCount = 4; boxesPerColor = 2; activeBoxes = 4; minLen = 2; maxLen = 4; allowBend = true;
    } else {
      rows = 8; cols = 8; colorCount = Math.min(6, 4 + (levelNum % 3)); boxesPerColor = 2; activeBoxes = 4; minLen = 2; maxLen = 5; allowBend = true;
    }

    const totalArrows = colorCount * boxesPerColor * 3;
    const palette = global.ArrowColors.LIST.slice(0, colorCount).map((c) => c.id);

    // Try up to 40 attempts to pack & verify a deadlock-free board
    for (let attempt = 0; attempt < 40; attempt++) {
      const occupied = new Set();
      const arrows = [];

      for (let i = 0; i < totalArrows; i++) {
        let placed = null;
        for (let tries = 0; tries < 60; tries++) {
          const cand = tryGenerateArrow(occupied, rows, cols, minLen, maxLen, allowBend, rng);
          if (!cand) continue;
          // Temporarily add and ensure we haven't created a deadlock
          const testArrow = { id: i + 1, cells: cand.cells, dir: cand.dir, color: 'mint' };
          const testList = arrows.concat(testArrow);
          if (findPeelOrder(testList, rows, cols, rng)) {
            placed = testArrow;
            break;
          }
        }
        if (!placed) break;
        for (const [r, c] of placed.cells) occupied.add(r + ',' + c);
        arrows.push(placed);
      }

      if (arrows.length === totalArrows) {
        const peelOrder = findPeelOrder(arrows, rows, cols, rng);
        if (!peelOrder) continue;

        // Assign colors in multiples of 3, shuffled across the board
        const colorPool = [];
        for (const cid of palette) {
          for (let k = 0; k < boxesPerColor * 3; k++) {
            colorPool.push(cid);
          }
        }
        const shuffledColors = shuffle(colorPool, rng);
        for (let i = 0; i < arrows.length; i++) {
          arrows[i].color = shuffledColors[i];
        }

        const queueInfo = buildBoxQueueFromPeel(peelOrder, activeBoxes);

        return {
          level: levelNum,
          rows,
          cols,
          activeBoxCount: queueInfo.activeBoxCount,
          dockSize: 5,
          boxQueue: queueInfo.boxes,
          arrows: arrows.map((a) => ({
            id: a.id,
            color: a.color,
            dir: a.dir,
            cells: a.cells.map((pt) => [pt[0], pt[1]])
          }))
        };
      }
    }

    // Fallback simple guaranteed-solvable level if packing ever ran tight
    return buildFallbackLevel(levelNum);
  }

  function buildFallbackLevel(levelNum) {
    const colors = ['mint', 'pink', 'purple'];
    const arrows = [
      { id: 1, color: 'mint', dir: 'R', cells: [[0, 0], [0, 1]] },
      { id: 2, color: 'mint', dir: 'R', cells: [[0, 2], [0, 3]] },
      { id: 3, color: 'mint', dir: 'U', cells: [[1, 4], [0, 4]] },
      { id: 4, color: 'pink', dir: 'L', cells: [[2, 2], [2, 1]] },
      { id: 5, color: 'pink', dir: 'D', cells: [[2, 3], [3, 3]] },
      { id: 6, color: 'pink', dir: 'R', cells: [[3, 4], [3, 5]] },
      { id: 7, color: 'purple', dir: 'L', cells: [[4, 2], [4, 1]] },
      { id: 8, color: 'purple', dir: 'D', cells: [[4, 3], [5, 3]] },
      { id: 9, color: 'purple', dir: 'R', cells: [[5, 4], [5, 5]] }
    ];
    return {
      level: levelNum,
      rows: 6,
      cols: 6,
      activeBoxCount: 3,
      dockSize: 5,
      boxQueue: colors.slice(),
      arrows
    };
  }

  let loadedLevelsById = null;
  let loadedOrder = null;
  let loadedLoopAfterX = 0;
  let loadPromise = null;

  function stripLineComments(text) {
    return text.replace(/^\s*\/\/.*$/gm, '');
  }

  async function load() {
    if (loadPromise) return loadPromise;
    loadPromise = (async () => {
      try {
        const [orderRes, levelsRes] = await Promise.all([
          fetch('assets/Data/levelOrder.json'),
          fetch('assets/Data/levels.json')
        ]);
        if (!orderRes.ok || !levelsRes.ok) {
          if (global.Platform) global.Platform.reportError(new Error('levels fetch HTTP ' + orderRes.status + '/' + levelsRes.status), 'levels_load');
          return false;
        }
        const orderData = JSON.parse(stripLineComments(await orderRes.text()));
        const levelsData = JSON.parse(stripLineComments(await levelsRes.text()));

        const map = {};
        const list = Array.isArray(levelsData.levels) ? levelsData.levels : [];
        for (const lv of list) {
          if (lv && lv.levelId) map[lv.levelId] = lv;
        }
        if (Array.isArray(orderData.order) && orderData.order.length > 0 && Object.keys(map).length > 0) {
          loadedLevelsById = map;
          loadedOrder = orderData.order;
          loadedLoopAfterX = Math.max(0, Math.min(orderData.order.length - 1, orderData.loopAfterX | 0));
          return true;
        }
      } catch (e) {
        // Fallback to procedural generator when running without HTTP server
        if (global.Platform) global.Platform.reportError(e, 'levels_load');
      }
      return false;
    })();
    return loadPromise;
  }

  // deep copy of the stored level; unknown keys (future mechanics: buttons, locks, pairs...)
  // pass through untouched so new level features don't need changes here
  function cloneLevelDef(def, displayLevelNum) {
    const out = JSON.parse(JSON.stringify(def));
    out.level = displayLevelNum;
    out.dockSize = def.dockSize || 5;
    out.name = def.name || '';
    out.art = def.art || null;
    out.mask = Array.isArray(def.mask) ? out.mask : null;
    out.arrows.forEach((a) => { a.hidden = !!a.hidden; });
    return out;
  }

  function resolveLevelId(levelNum) {
    if (!loadedOrder || loadedOrder.length === 0) return null;
    const idx0 = Math.max(0, (levelNum | 0) - 1);
    if (idx0 < loadedOrder.length) return loadedOrder[idx0];
    const loopLen = loadedOrder.length - loadedLoopAfterX;
    if (loopLen <= 0) return loadedOrder[loadedOrder.length - 1];
    return loadedOrder[loadedLoopAfterX + ((idx0 - loadedLoopAfterX) % loopLen)];
  }

  global.ArrowLevels = {
    DIRS,
    isArrowClear,
    load,
    generateLevel,
    // number of authored levels (0 until load() succeeded)
    count() {
      return loadedOrder ? loadedOrder.length : 0;
    },
    getLevel(levelNum) {
      const n = Math.max(1, levelNum | 0);
      const id = resolveLevelId(n);
      if (id && loadedLevelsById && loadedLevelsById[id]) {
        return cloneLevelDef(loadedLevelsById[id], n);
      }
      return generateLevel(n);
    }
  };
})(window);
