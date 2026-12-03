/*
 * Rope geometry — shared by the simulation, the renderer and the level lab.
 *
 * A rope runs anchor A -> hang point H -> anchor B as two quadratic curves.
 * H sits at the anchors' horizontal midpoint, dropped by the rope's sag, so the
 * hanging object always lines up with lane (colA + colB). Crossings are found on
 * exactly the curves that get drawn, so what the player sees is what tangles.
 */
(function (root) {
  "use strict";

  function sagFor(board, ax, ay, bx, by) {
    var r = board.rope;
    return r.sagBase + r.sagPerDx * Math.abs(bx - ax) + r.sagPerDy * Math.abs(by - ay);
  }

  function hangPoint(board, ax, ay, bx, by, out) {
    out = out || {};
    out.x = (ax + bx) * 0.5;
    out.y = (ay + by) * 0.5 + sagFor(board, ax, ay, bx, by);
    return out;
  }

  function objectRestPos(board, ax, ay, bx, by, radius, out) {
    out = hangPoint(board, ax, ay, bx, by, out);
    out.y += board.rope.hookLength + radius;
    return out;
  }

  /** Fills `out` with the control points of the A -> H -> B rope. */
  function ropeShape(board, ax, ay, hx, hy, bx, by, out) {
    var k = board.rope.segmentSag;
    out = out || {};
    out.ax = ax; out.ay = ay;
    out.hx = hx; out.hy = hy;
    out.bx = bx; out.by = by;
    out.c1x = (ax + hx) * 0.5;
    out.c1y = (ay + hy) * 0.5 + k * Math.hypot(hx - ax, hy - ay);
    out.c2x = (hx + bx) * 0.5;
    out.c2y = (hy + by) * 0.5 + k * Math.hypot(bx - hx, by - hy);
    return out;
  }

  /**
   * Samples a rope shape into pts ([x0, y0, x1, y1, ...]) with `n` segments per
   * half. Returns the number of points written (2n + 1).
   */
  function sampleShape(s, n, pts) {
    var i = 0, j, t, u;
    for (j = 0; j <= n; j++) {
      t = j / n; u = 1 - t;
      pts[i++] = u * u * s.ax + 2 * u * t * s.c1x + t * t * s.hx;
      pts[i++] = u * u * s.ay + 2 * u * t * s.c1y + t * t * s.hy;
    }
    for (j = 1; j <= n; j++) {
      t = j / n; u = 1 - t;
      pts[i++] = u * u * s.hx + 2 * u * t * s.c2x + t * t * s.bx;
      pts[i++] = u * u * s.hy + 2 * u * t * s.c2y + t * t * s.by;
    }
    return 2 * n + 1;
  }

  /** Point at parameter t (0..1) along the whole rope (A = 0, H = 0.5, B = 1). */
  function pointOnShape(s, t, out) {
    out = out || {};
    var x0, y0, cx, cy, x1, y1, k;
    if (t < 0.5) { x0 = s.ax; y0 = s.ay; cx = s.c1x; cy = s.c1y; x1 = s.hx; y1 = s.hy; k = t * 2; }
    else { x0 = s.hx; y0 = s.hy; cx = s.c2x; cy = s.c2y; x1 = s.bx; y1 = s.by; k = (t - 0.5) * 2; }
    var u = 1 - k;
    out.x = u * u * x0 + 2 * u * k * cx + k * k * x1;
    out.y = u * u * y0 + 2 * u * k * cy + k * k * y1;
    return out;
  }

  function polyBounds(pts, count, out) {
    var minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (var i = 0; i < count; i++) {
      var x = pts[i * 2], y = pts[i * 2 + 1];
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
    out[0] = minX; out[1] = minY; out[2] = maxX; out[3] = maxY;
    return out;
  }

  var _ba = [0, 0, 0, 0];
  var _bb = [0, 0, 0, 0];

  /**
   * Finds every crossing between two sampled ropes. Calls onHit(x, y) per
   * crossing and returns the count.
   */
  function crossPolylines(pa, na, pb, nb, onHit) {
    polyBounds(pa, na, _ba);
    polyBounds(pb, nb, _bb);
    if (_ba[2] < _bb[0] || _bb[2] < _ba[0] || _ba[3] < _bb[1] || _bb[3] < _ba[1]) return 0;
    var hits = 0;
    for (var i = 0; i < na - 1; i++) {
      var x1 = pa[i * 2], y1 = pa[i * 2 + 1], x2 = pa[i * 2 + 2], y2 = pa[i * 2 + 3];
      var sminX = x1 < x2 ? x1 : x2, smaxX = x1 < x2 ? x2 : x1;
      var sminY = y1 < y2 ? y1 : y2, smaxY = y1 < y2 ? y2 : y1;
      for (var j = 0; j < nb - 1; j++) {
        var x3 = pb[j * 2], y3 = pb[j * 2 + 1], x4 = pb[j * 2 + 2], y4 = pb[j * 2 + 3];
        if ((x3 < sminX && x4 < sminX) || (x3 > smaxX && x4 > smaxX)) continue;
        if ((y3 < sminY && y4 < sminY) || (y3 > smaxY && y4 > smaxY)) continue;
        var d = (x2 - x1) * (y4 - y3) - (y2 - y1) * (x4 - x3);
        if (d === 0) continue;
        var t = ((x3 - x1) * (y4 - y3) - (y3 - y1) * (x4 - x3)) / d;
        var u = ((x3 - x1) * (y2 - y1) - (y3 - y1) * (x2 - x1)) / d;
        // Half-open ranges so a hit on a shared sample point counts once.
        if (t >= 0 && t < 1 && u >= 0 && u < 1) {
          hits++;
          if (onHit) onHit(x1 + t * (x2 - x1), y1 + t * (y2 - y1));
        }
      }
    }
    return hits;
  }

  /**
   * ropes: array of { pts, count }. Pushes { i, j, x, y } into out for every
   * crossing between different ropes and returns out.
   */
  function findCrossings(ropes, out) {
    out = out || [];
    out.length = 0;
    for (var i = 0; i < ropes.length; i++) {
      for (var j = i + 1; j < ropes.length; j++) {
        crossPolylines(ropes[i].pts, ropes[i].count, ropes[j].pts, ropes[j].count, function (x, y) {
          out.push({ i: i, j: j, x: x, y: y });
        });
      }
    }
    return out;
  }

  /**
   * One alert per pair of ropes, at the middle of where they overlap.
   * A sampled curve can report several hits for one tangle (level 12's green
   * and orange ropes cross three times along the same overlap); showing each
   * hit stacks the "!" marks on top of each other.
   */
  function clusterCrossings(raw, out) {
    out = out || [];
    out.length = 0;
    for (var k = 0; k < raw.length; k++) {
      var c = raw[k];
      var hit = null;
      for (var n = 0; n < out.length; n++) {
        if (out[n].i === c.i && out[n].j === c.j) { hit = out[n]; break; }
      }
      if (!hit) {
        out.push({ i: c.i, j: c.j, x: c.x, y: c.y, cut: !!c.cut, n: 1 });
      } else {
        hit.x = (hit.x * hit.n + c.x) / (hit.n + 1);
        hit.y = (hit.y * hit.n + c.y) / (hit.n + 1);
        hit.n++;
        if (c.cut) hit.cut = true;
      }
    }
    return out;
  }

  /** Squared distance from point to segment. */
  function distToSegmentSq(px, py, ax, ay, bx, by) {
    var dx = bx - ax, dy = by - ay;
    var l2 = dx * dx + dy * dy;
    var t = l2 > 0 ? ((px - ax) * dx + (py - ay) * dy) / l2 : 0;
    if (t < 0) t = 0; else if (t > 1) t = 1;
    var qx = ax + t * dx - px, qy = ay + t * dy - py;
    return qx * qx + qy * qy;
  }

  /** True if a circle overlaps a sampled rope. */
  function circleTouchesPolyline(cx, cy, r, pts, count) {
    var r2 = r * r;
    for (var i = 0; i < count - 1; i++) {
      if (distToSegmentSq(cx, cy, pts[i * 2], pts[i * 2 + 1], pts[i * 2 + 2], pts[i * 2 + 3]) < r2) return true;
    }
    return false;
  }

  root.RopeGeometry = {
    sagFor: sagFor,
    hangPoint: hangPoint,
    objectRestPos: objectRestPos,
    ropeShape: ropeShape,
    sampleShape: sampleShape,
    pointOnShape: pointOnShape,
    crossPolylines: crossPolylines,
    findCrossings: findCrossings,
    clusterCrossings: clusterCrossings,
    distToSegmentSq: distToSegmentSq,
    circleTouchesPolyline: circleTouchesPolyline,
  };
})(typeof window !== "undefined" ? window : globalThis);
