/*
 * Object sprites — procedural cartoon art for every droppable object, with
 * expressive faces. Each (type, colour, expression) is drawn once into an
 * offscreen canvas and reused, so per-frame cost is a single drawImage.
 *
 * Sprite space: 200 x 200 canvas, object centred, nominal radius R = 64
 * (the collision circle). ObjectSprites.draw scales that to a world radius.
 */
(function (root) {
  "use strict";

  var SIZE = 200, HALF = 100, R = 64;
  var INK = "#3B2B45";
  var cache = {};
  var palette = null;

  function pal(color) {
    if (!palette) palette = (root.ROPE_VISUALS_CONFIG && root.ROPE_VISUALS_CONFIG.palette) || {};
    return palette[color] || { main: "#FFC83D", dark: "#D98F00", light: "#FFE9A3" };
  }

  function hexToRgb(h) {
    h = h.replace("#", "");
    return [parseInt(h.substr(0, 2), 16), parseInt(h.substr(2, 2), 16), parseInt(h.substr(4, 2), 16)];
  }

  function mix(a, b, t) {
    var x = hexToRgb(a), y = hexToRgb(b);
    var r = Math.round(x[0] + (y[0] - x[0]) * t), g = Math.round(x[1] + (y[1] - x[1]) * t), bl = Math.round(x[2] + (y[2] - x[2]) * t);
    return "#" + ((1 << 24) | (r << 16) | (g << 8) | bl).toString(16).slice(1);
  }

  function vgrad(ctx, y0, y1, c0, c1) {
    var g = ctx.createLinearGradient(0, y0, 0, y1);
    g.addColorStop(0, c0);
    g.addColorStop(1, c1);
    return g;
  }

  function rr(ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function fillStroke(ctx, fill, stroke, lw) {
    ctx.fillStyle = fill;
    ctx.fill();
    if (stroke) {
      ctx.lineWidth = lw || 4;
      ctx.strokeStyle = stroke;
      ctx.stroke();
    }
  }

  function shine(ctx, x, y, rx, ry, rot, alpha) {
    ctx.save();
    ctx.globalAlpha = alpha === undefined ? 0.45 : alpha;
    ctx.fillStyle = "#FFFFFF";
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, rot || 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function eyes(ctx, expr, ex) {
    ctx.fillStyle = INK;
    ctx.strokeStyle = INK;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    var i, x;
    for (i = -1; i <= 1; i += 2) {
      x = i * ex;
      if (expr === "blink") {
        ctx.lineWidth = 3.4;
        ctx.beginPath(); ctx.moveTo(x - 6, -3); ctx.quadraticCurveTo(x, 2, x + 6, -3); ctx.stroke();
      } else if (expr === "happy") {
        ctx.lineWidth = 3.8;
        ctx.beginPath(); ctx.moveTo(x - 6, -1); ctx.quadraticCurveTo(x, -10, x + 6, -1); ctx.stroke();
      } else if (expr === "scared") {
        ctx.fillStyle = "#FFFFFF";
        ctx.beginPath(); ctx.arc(x, -4, 7.5, 0, Math.PI * 2); ctx.fill();
        ctx.lineWidth = 2.2; ctx.stroke();
        ctx.fillStyle = INK;
        ctx.beginPath(); ctx.arc(x, -3, 3.4, 0, Math.PI * 2); ctx.fill();
      } else if (expr === "dizzy") {
        ctx.lineWidth = 3.4;
        ctx.beginPath();
        ctx.moveTo(x - 5, -9); ctx.lineTo(x + 5, 1);
        ctx.moveTo(x + 5, -9); ctx.lineTo(x - 5, 1);
        ctx.stroke();
      } else {
        ctx.beginPath(); ctx.ellipse(x, -4, 5, 7, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#FFFFFF";
        ctx.beginPath(); ctx.arc(x - 1.6, -6.6, 1.9, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = INK;
      }
    }
  }

  function mouth(ctx, expr) {
    ctx.strokeStyle = INK;
    ctx.fillStyle = INK;
    ctx.lineCap = "round";
    ctx.lineWidth = 3.4;
    if (expr === "happy") {
      ctx.beginPath(); ctx.moveTo(-9, 5); ctx.quadraticCurveTo(0, 21, 9, 5); ctx.closePath(); ctx.fill();
      ctx.fillStyle = "#FF7F9C";
      ctx.beginPath(); ctx.ellipse(0, 11.5, 4.5, 2.6, 0, 0, Math.PI * 2); ctx.fill();
    } else if (expr === "scared") {
      ctx.beginPath(); ctx.ellipse(0, 10, 4.2, 5.4, 0, 0, Math.PI * 2); ctx.fill();
    } else if (expr === "dizzy") {
      ctx.beginPath(); ctx.moveTo(-9, 9); ctx.quadraticCurveTo(-4.5, 4, 0, 9); ctx.quadraticCurveTo(4.5, 14, 9, 9); ctx.stroke();
    } else {
      ctx.beginPath(); ctx.moveTo(-7, 6); ctx.quadraticCurveTo(0, 13, 7, 6); ctx.stroke();
    }
  }

  function cheeks(ctx, expr, ex) {
    if (expr === "dizzy" || expr === "scared") return;
    ctx.save();
    ctx.globalAlpha = 0.5;
    ctx.fillStyle = "#FF7FA8";
    ctx.beginPath(); ctx.ellipse(-ex - 8, 6, 6, 4, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(ex + 8, 6, 6, 4, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  function face(ctx, expr, x, y, s, opts) {
    opts = opts || {};
    var ex = opts.eyeSpacing || 14;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s, s);
    if (!opts.noCheeks) cheeks(ctx, expr, ex);
    if (!opts.noEyes) eyes(ctx, expr, ex);
    if (!opts.noMouth) {
      ctx.translate(opts.mouthDx || 0, opts.mouthDy || 0);
      mouth(ctx, expr);
    }
    ctx.restore();
  }

  function flag(ctx, p, x, y0, y1) {
    ctx.lineCap = "round";
    ctx.strokeStyle = "#C9A36B";
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(x, y0); ctx.lineTo(x, y1); ctx.stroke();
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(x, y1); ctx.lineTo(x + 32, y1 + 9); ctx.lineTo(x, y1 + 19); ctx.closePath();
    fillStroke(ctx, p.main, p.dark, 3);
  }

  var DRAW = {};

  DRAW.burger = function (ctx, p, expr) {
    flag(ctx, p, 10, -46, -88);
    rr(ctx, -52, 24, 104, 28, 14);
    fillStroke(ctx, vgrad(ctx, 24, 52, "#F7AE55", "#D9822E"), "#B8651E", 4);
    rr(ctx, -57, 8, 114, 22, 11);
    fillStroke(ctx, "#8A4A26", "#5E2F16", 4);
    ctx.beginPath();
    ctx.moveTo(-55, 0); ctx.lineTo(55, 0); ctx.lineTo(55, 8); ctx.lineTo(30, 8);
    ctx.lineTo(22, 20); ctx.lineTo(14, 8); ctx.lineTo(-18, 8); ctx.lineTo(-26, 19); ctx.lineTo(-34, 8); ctx.lineTo(-55, 8);
    ctx.closePath();
    ctx.lineJoin = "round";
    fillStroke(ctx, "#FFD447", "#E0A800", 3);
    ctx.beginPath();
    ctx.moveTo(-60, -2);
    for (var i = 0; i <= 12; i++) {
      var x = -60 + i * 10;
      ctx.quadraticCurveTo(x - 5, i % 2 ? 8 : -8, x, -2);
    }
    ctx.lineTo(60, 4); ctx.lineTo(-60, 4); ctx.closePath();
    fillStroke(ctx, "#62D152", "#2F9B2A", 3);
    ctx.beginPath();
    ctx.moveTo(-57, -2);
    ctx.bezierCurveTo(-58, -70, 58, -70, 57, -2);
    ctx.closePath();
    fillStroke(ctx, vgrad(ctx, -56, -2, "#FFC06B", "#E88B2F"), "#B8651E", 4);
    ctx.fillStyle = "#FFF3D6";
    [[-30, -30, 0.5], [-8, -44, -0.2], [18, -38, 0.3], [34, -22, -0.5], [-40, -14, 0.2]].forEach(function (s) {
      ctx.beginPath(); ctx.ellipse(s[0], s[1], 4.5, 2.6, s[2], 0, Math.PI * 2); ctx.fill();
    });
    shine(ctx, -24, -40, 13, 6, -0.45, 0.35);
    face(ctx, expr, 0, -18, 0.9);
  };

  DRAW.pizza = function (ctx, p, expr) {
    flag(ctx, p, 24, -56, -94);
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(-50, -42); ctx.lineTo(50, -42); ctx.lineTo(4, 60); ctx.quadraticCurveTo(0, 66, -4, 60); ctx.closePath();
    fillStroke(ctx, vgrad(ctx, -42, 62, "#FFE07A", "#FFBF34"), "#E0A21F", 4);
    ctx.beginPath(); ctx.ellipse(38, -20, 7, 11, 0.3, 0, Math.PI * 2);
    fillStroke(ctx, "#FFD65A", "#E0A21F", 3);
    [[-26, -26, 8], [26, -28, 7.5], [2, 30, 7]].forEach(function (c) {
      ctx.beginPath(); ctx.arc(c[0], c[1], c[2], 0, Math.PI * 2);
      fillStroke(ctx, "#E8504A", "#B83530", 2.5);
    });
    rr(ctx, -60, -62, 120, 28, 14);
    fillStroke(ctx, vgrad(ctx, -62, -34, "#F4B465", "#D98A3A"), "#B0682A", 4);
    shine(ctx, -30, -54, 14, 4, 0, 0.35);
    face(ctx, expr, 0, -6, 0.78);
  };

  DRAW.donut = function (ctx, p, expr) {
    ctx.beginPath();
    ctx.arc(0, 0, 60, 0, Math.PI * 2);
    ctx.moveTo(19, 0); ctx.arc(0, 0, 19, 0, Math.PI * 2, true);
    fillStroke(ctx, vgrad(ctx, -60, 60, "#F2C68C", "#D99A55"), "#B8834A", 4);
    ctx.beginPath();
    for (var i = 0; i <= 48; i++) {
      var a = (i / 48) * Math.PI * 2;
      var rad = 51 + 3.5 * Math.sin(a * 7) + (Math.sin(a) > 0.55 ? 5 * Math.sin(a * 11) : 0);
      var x = Math.cos(a) * rad, y = Math.sin(a) * rad;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.moveTo(25, 0); ctx.arc(0, 0, 25, 0, Math.PI * 2, true);
    fillStroke(ctx, vgrad(ctx, -52, 52, p.light, p.main), p.dark, 3.5);
    var sprinkles = ["#FFFFFF", "#FFE066", "#7FD8FF", "#FF8FB8", "#9BF2A5"];
    var spots = [[-36, -22, 0.6], [-14, -42, -0.4], [16, -40, 0.9], [38, -18, -0.2], [42, 14, 0.5], [-42, 12, -0.8], [-26, 32, 0.3], [30, 34, -0.6]];
    spots.forEach(function (s, k) {
      ctx.save();
      ctx.translate(s[0], s[1]); ctx.rotate(s[2]);
      rr(ctx, -5, -2, 10, 4, 2);
      ctx.fillStyle = sprinkles[k % sprinkles.length];
      ctx.fill();
      ctx.restore();
    });
    shine(ctx, -30, -32, 12, 6, -0.7, 0.4);
    face(ctx, expr, 0, 38, 0.72);
  };

  DRAW.duck = function (ctx, p, expr) {
    var body = function () {
      ctx.beginPath();
      ctx.moveTo(-62, -14);
      ctx.quadraticCurveTo(-52, 6, -40, 4);
      ctx.bezierCurveTo(-30, -6, 0, -4, 8, 4);
      ctx.bezierCurveTo(40, 2, 60, 18, 54, 38);
      ctx.bezierCurveTo(48, 60, -40, 62, -54, 38);
      ctx.bezierCurveTo(-62, 24, -66, 4, -62, -14);
      ctx.closePath();
    };
    var head = function () {
      ctx.beginPath(); ctx.arc(18, -24, 32, 0, Math.PI * 2);
    };
    ctx.lineJoin = "round";
    ctx.strokeStyle = p.dark; ctx.lineWidth = 8;
    body(); ctx.stroke(); head(); ctx.stroke();
    var g = vgrad(ctx, -56, 60, p.light, p.main);
    ctx.fillStyle = g; body(); ctx.fill(); head(); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-34, 18); ctx.bezierCurveTo(-18, 6, 8, 12, 12, 26); ctx.bezierCurveTo(0, 42, -30, 40, -34, 18); ctx.closePath();
    fillStroke(ctx, mix(p.main, p.dark, 0.25), p.dark, 3);
    var open = expr === "happy" || expr === "scared";
    ctx.beginPath();
    ctx.moveTo(44, -24); ctx.quadraticCurveTo(64, -30, 72, -18); ctx.quadraticCurveTo(62, -12, 46, -14); ctx.closePath();
    fillStroke(ctx, "#FF9A2E", "#D96412", 3);
    ctx.beginPath();
    ctx.moveTo(45, -13); ctx.quadraticCurveTo(62, open ? 0 : -8, 68, -14); ctx.quadraticCurveTo(58, open ? 6 : -4, 45, open ? -4 : -9); ctx.closePath();
    fillStroke(ctx, "#F2801C", "#D96412", 3);
    ctx.save();
    ctx.translate(14, -32);
    eyesSingle(ctx, expr);
    ctx.restore();
    ctx.save(); ctx.globalAlpha = 0.45; ctx.fillStyle = "#FF7FA8";
    ctx.beginPath(); ctx.ellipse(30, -12, 6, 4, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore();
    shine(ctx, 6, -42, 10, 6, -0.6, 0.5);
    shine(ctx, -30, 24, 12, 5, -0.3, 0.25);
  };

  function eyesSingle(ctx, expr) {
    ctx.save();
    ctx.translate(14, 4);
    ctx.scale(1.1, 1.1);
    ctx.fillStyle = INK; ctx.strokeStyle = INK; ctx.lineCap = "round";
    if (expr === "blink") {
      ctx.lineWidth = 3.4; ctx.beginPath(); ctx.moveTo(-6, -3); ctx.quadraticCurveTo(0, 2, 6, -3); ctx.stroke();
    } else if (expr === "happy") {
      ctx.lineWidth = 3.8; ctx.beginPath(); ctx.moveTo(-6, -1); ctx.quadraticCurveTo(0, -10, 6, -1); ctx.stroke();
    } else if (expr === "scared") {
      ctx.fillStyle = "#FFFFFF"; ctx.beginPath(); ctx.arc(0, -4, 8, 0, Math.PI * 2); ctx.fill();
      ctx.lineWidth = 2.2; ctx.stroke();
      ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(1, -3, 3.4, 0, Math.PI * 2); ctx.fill();
    } else if (expr === "dizzy") {
      ctx.lineWidth = 3.4; ctx.beginPath(); ctx.moveTo(-5, -9); ctx.lineTo(5, 1); ctx.moveTo(5, -9); ctx.lineTo(-5, 1); ctx.stroke();
    } else {
      ctx.beginPath(); ctx.ellipse(0, -4, 5, 7, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#FFFFFF"; ctx.beginPath(); ctx.arc(-1.6, -6.6, 1.9, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  DRAW.ball = function (ctx, p, expr) {
    ctx.beginPath(); ctx.arc(0, 0, 62, 0, Math.PI * 2);
    var g = ctx.createRadialGradient(-22, -24, 8, 0, 0, 66);
    g.addColorStop(0, p.light); g.addColorStop(0.55, p.main); g.addColorStop(1, mix(p.main, p.dark, 0.4));
    fillStroke(ctx, g, p.dark, 5);
    ctx.save();
    ctx.beginPath(); ctx.arc(0, 0, 60, 0, Math.PI * 2); ctx.clip();
    ctx.strokeStyle = "rgba(255,255,255,0.92)";
    ctx.lineWidth = 15;
    ctx.beginPath(); ctx.ellipse(0, 22, 76, 20, -0.18, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
    shine(ctx, -26, -30, 14, 8, -0.7, 0.55);
    face(ctx, expr, 0, -12, 0.95);
  };

  DRAW.teddy = function (ctx, p, expr) {
    var fur = mix(p.main, "#FFFFFF", 0.1);
    [[-40, -42], [40, -42]].forEach(function (e) {
      ctx.beginPath(); ctx.arc(e[0], e[1], 20, 0, Math.PI * 2);
      fillStroke(ctx, fur, p.dark, 4);
      ctx.beginPath(); ctx.arc(e[0], e[1], 10, 0, Math.PI * 2);
      ctx.fillStyle = p.light; ctx.fill();
    });
    ctx.beginPath(); ctx.arc(0, 0, 56, 0, Math.PI * 2);
    fillStroke(ctx, vgrad(ctx, -56, 56, mix(fur, "#FFFFFF", 0.25), fur), p.dark, 4);
    ctx.beginPath(); ctx.ellipse(0, 20, 26, 19, 0, 0, Math.PI * 2);
    fillStroke(ctx, mix(p.light, "#FFF6EA", 0.5), p.dark, 3);
    ctx.fillStyle = INK;
    ctx.beginPath(); ctx.ellipse(0, 11, 8, 6, 0, 0, Math.PI * 2); ctx.fill();
    shine(ctx, -2, 9, 3, 1.6, 0, 0.7);
    face(ctx, expr, 0, -12, 0.95, { mouthDy: 12 });
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(0, 56); ctx.lineTo(-18, 46); ctx.lineTo(-18, 66); ctx.closePath();
    ctx.moveTo(0, 56); ctx.lineTo(18, 46); ctx.lineTo(18, 66); ctx.closePath();
    fillStroke(ctx, p.dark, mix(p.dark, INK, 0.4), 2.5);
    shine(ctx, -24, -30, 12, 7, -0.6, 0.35);
  };

  function eggPath(ctx) {
    ctx.beginPath();
    ctx.moveTo(0, -62);
    ctx.bezierCurveTo(34, -62, 52, -8, 50, 20);
    ctx.bezierCurveTo(48, 52, 26, 64, 0, 64);
    ctx.bezierCurveTo(-26, 64, -48, 52, -50, 20);
    ctx.bezierCurveTo(-52, -8, -34, -62, 0, -62);
    ctx.closePath();
  }

  DRAW.egg = function (ctx, p, expr) {
    eggPath(ctx);
    fillStroke(ctx, vgrad(ctx, -62, 64, "#FFFBF2", "#F3DDBE"), "#D4B287", 4);
    ctx.save();
    eggPath(ctx); ctx.clip();
    ctx.beginPath();
    ctx.moveTo(-60, -22);
    for (var i = 0; i <= 10; i++) ctx.lineTo(-60 + i * 12, i % 2 ? -30 : -18);
    ctx.lineTo(60, -6);
    for (var j = 10; j >= 0; j--) ctx.lineTo(-60 + j * 12, j % 2 ? -14 : -2);
    ctx.closePath();
    ctx.fillStyle = p.main; ctx.fill();
    ctx.lineWidth = 2.5; ctx.strokeStyle = p.dark; ctx.stroke();
    ctx.fillStyle = p.light;
    [[-22, -44], [0, -50], [22, -44]].forEach(function (d) { ctx.beginPath(); ctx.arc(d[0], d[1], 4.5, 0, Math.PI * 2); ctx.fill(); });
    ctx.fillStyle = p.main;
    [[-30, 46], [-10, 54], [12, 54], [32, 44]].forEach(function (d) { ctx.beginPath(); ctx.arc(d[0], d[1], 3.5, 0, Math.PI * 2); ctx.fill(); });
    ctx.restore();
    shine(ctx, -20, -38, 8, 14, 0.4, 0.55);
    face(ctx, expr, 0, 22, 0.85);
  };

  DRAW.cake = function (ctx, p, expr) {
    ctx.beginPath(); ctx.ellipse(0, 56, 62, 10, 0, 0, Math.PI * 2);
    fillStroke(ctx, "#FFFFFF", "#CFC4D8", 3);
    rr(ctx, -54, -18, 108, 72, 16);
    fillStroke(ctx, vgrad(ctx, -18, 54, "#FFF3E0", "#F3D2A9"), "#D6A878", 4);
    rr(ctx, -52, 36, 104, 8, 4);
    ctx.fillStyle = p.light; ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-56, -22);
    ctx.quadraticCurveTo(-56, -40, -40, -40);
    ctx.lineTo(40, -40);
    ctx.quadraticCurveTo(56, -40, 56, -22);
    ctx.lineTo(56, -12);
    var drips = [[46, -2], [30, -10], [14, 4], [-4, -8], [-22, 2], [-40, -8], [-52, -4]];
    var lastX = 56;
    drips.forEach(function (d) {
      ctx.quadraticCurveTo((lastX + d[0]) / 2 + 4, d[1] + 14, d[0], -12);
      lastX = d[0];
    });
    ctx.lineTo(-56, -12);
    ctx.closePath();
    ctx.lineJoin = "round";
    fillStroke(ctx, vgrad(ctx, -40, 0, p.light, p.main), p.dark, 3.5);
    ctx.strokeStyle = "#5E8E3E"; ctx.lineWidth = 3; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(0, -50); ctx.quadraticCurveTo(4, -62, 12, -66); ctx.stroke();
    ctx.beginPath(); ctx.arc(0, -48, 11, 0, Math.PI * 2);
    fillStroke(ctx, "#FF4B5C", "#C52A3A", 3);
    shine(ctx, -4, -52, 3.5, 2.5, 0, 0.8);
    shine(ctx, -34, -30, 12, 4, -0.1, 0.4);
    face(ctx, expr, 0, 16, 0.85);
  };

  DRAW.apple = function (ctx, p, expr) {
    ctx.strokeStyle = "#7A4B2A"; ctx.lineWidth = 6; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(0, -38); ctx.quadraticCurveTo(2, -54, 8, -64); ctx.stroke();
    ctx.save();
    ctx.translate(24, -56); ctx.rotate(-0.5);
    ctx.beginPath(); ctx.ellipse(0, 0, 17, 8, 0, 0, Math.PI * 2);
    var leaf = p.main === "#45D07E" ? "#2E9B45" : "#4CC261";
    fillStroke(ctx, leaf, "#23803A", 3);
    ctx.restore();
    ctx.beginPath();
    ctx.moveTo(0, -38);
    ctx.bezierCurveTo(-30, -62, -66, -40, -60, 4);
    ctx.bezierCurveTo(-56, 48, -24, 66, 0, 56);
    ctx.bezierCurveTo(24, 66, 56, 48, 60, 4);
    ctx.bezierCurveTo(66, -40, 30, -62, 0, -38);
    ctx.closePath();
    var g = ctx.createRadialGradient(-20, -18, 6, 0, 4, 70);
    g.addColorStop(0, p.light); g.addColorStop(0.5, p.main); g.addColorStop(1, mix(p.main, p.dark, 0.45));
    fillStroke(ctx, g, p.dark, 5);
    shine(ctx, -32, -16, 9, 18, 0.35, 0.5);
    face(ctx, expr, 2, 8, 0.95);
  };

  DRAW.car = function (ctx, p, expr) {
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(-40, 0); ctx.lineTo(-26, -40); ctx.quadraticCurveTo(-24, -44, -18, -44);
    ctx.lineTo(18, -44); ctx.quadraticCurveTo(24, -44, 28, -38); ctx.lineTo(46, 0); ctx.closePath();
    fillStroke(ctx, vgrad(ctx, -44, 0, p.light, p.main), p.dark, 4);
    ctx.beginPath(); ctx.moveTo(4, -4); ctx.lineTo(4, -38); ctx.lineTo(18, -38); ctx.quadraticCurveTo(22, -38, 24, -34); ctx.lineTo(38, -4); ctx.closePath();
    fillStroke(ctx, "#D9F0FF", "#8FB9D9", 3);
    ctx.beginPath(); ctx.moveTo(-32, -4); ctx.lineTo(-22, -38); ctx.lineTo(-4, -38); ctx.lineTo(-4, -4); ctx.closePath();
    fillStroke(ctx, "#D9F0FF", "#8FB9D9", 3);
    rr(ctx, -64, -6, 128, 42, 18);
    fillStroke(ctx, vgrad(ctx, -6, 36, p.main, mix(p.main, p.dark, 0.35)), p.dark, 4);
    ctx.fillStyle = "#FFE680";
    ctx.beginPath(); ctx.ellipse(58, 8, 5, 7, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#FF6B6B";
    ctx.beginPath(); ctx.ellipse(-59, 6, 4, 6, 0, 0, Math.PI * 2); ctx.fill();
    [-34, 36].forEach(function (x) {
      ctx.beginPath(); ctx.arc(x, 38, 18, 0, Math.PI * 2);
      fillStroke(ctx, "#3B3450", "#231E33", 3);
      ctx.beginPath(); ctx.arc(x, 38, 7.5, 0, Math.PI * 2);
      ctx.fillStyle = "#DCD7EA"; ctx.fill();
    });
    shine(ctx, -30, 2, 16, 4, 0, 0.35);
    face(ctx, expr, 21, -20, 0.62, { noMouth: true, noCheeks: true, eyeSpacing: 10 });
    face(ctx, expr, 38, 16, 0.75, { noEyes: true, noCheeks: true });
  };

  DRAW.kitty = function (ctx, p, expr) {
    var fur = mix(p.main, "#FFFFFF", 0.12);
    ctx.lineJoin = "round";
    [-1, 1].forEach(function (s) {
      ctx.beginPath(); ctx.moveTo(s * 18, -44); ctx.lineTo(s * 50, -72); ctx.lineTo(s * 56, -24); ctx.closePath();
      fillStroke(ctx, fur, p.dark, 4);
      ctx.beginPath(); ctx.moveTo(s * 26, -42); ctx.lineTo(s * 46, -60); ctx.lineTo(s * 49, -34); ctx.closePath();
      ctx.fillStyle = "#FFB3C8"; ctx.fill();
    });
    ctx.beginPath(); ctx.ellipse(0, 4, 60, 54, 0, 0, Math.PI * 2);
    fillStroke(ctx, vgrad(ctx, -50, 58, mix(fur, "#FFFFFF", 0.28), fur), p.dark, 4);
    ctx.strokeStyle = p.dark; ctx.lineWidth = 4.5; ctx.lineCap = "round";
    [[-12, -47, -9, -35], [0, -50, 0, -36], [12, -47, 9, -35]].forEach(function (l) {
      ctx.beginPath(); ctx.moveTo(l[0], l[1]); ctx.lineTo(l[2], l[3]); ctx.stroke();
    });
    ctx.beginPath(); ctx.ellipse(0, 20, 25, 17, 0, 0, Math.PI * 2);
    fillStroke(ctx, "#FFF7F0", mix(p.dark, "#FFFFFF", 0.3), 2.5);
    ctx.fillStyle = "#FF7FA8";
    ctx.beginPath(); ctx.moveTo(-6, 9); ctx.lineTo(6, 9); ctx.lineTo(0, 16); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = INK; ctx.lineWidth = 2.2;
    [-1, 1].forEach(function (s) {
      [[-2, 2], [4, 6]].forEach(function (w) {
        ctx.beginPath(); ctx.moveTo(s * 24, 16 + w[0]); ctx.lineTo(s * 52, 12 + w[1] * 1.6); ctx.stroke();
      });
    });
    shine(ctx, -28, -24, 12, 7, -0.6, 0.4);
    face(ctx, expr, 0, -8, 0.95, { mouthDy: 16, noCheeks: false });
  };

  DRAW.cookie = function (ctx, p, expr) {
    ctx.beginPath();
    for (var i = 0; i <= 40; i++) {
      var a = (i / 40) * Math.PI * 2, rad = 59 + 2.6 * Math.sin(a * 9) + 1.8 * Math.cos(a * 5);
      var x = Math.cos(a) * rad, y = Math.sin(a) * rad;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath();
    fillStroke(ctx, vgrad(ctx, -60, 60, "#F2C27E", "#CF904B"), "#9A6430", 4);
    ctx.fillStyle = "#6B3B1F";
    [[-34, -26, 7], [24, -34, 6], [38, 4, 7], [-40, 14, 6], [10, 40, 6], [-14, 30, 5], [30, 32, 5]].forEach(function (c) {
      ctx.beginPath(); ctx.ellipse(c[0], c[1], c[2], c[2] * 0.8, 0.4, 0, Math.PI * 2); ctx.fill();
    });
    // Coloured icing cap with drips: carries the rope colour clearly.
    ctx.beginPath();
    for (var j = 0; j <= 36; j++) {
      var t = (j / 36) * Math.PI * 2, rr2 = 42 + (Math.sin(t) > 0.2 ? 6 * Math.max(0, Math.sin(t * 6)) : 2 * Math.sin(t * 8));
      var ix = Math.cos(t) * rr2, iy = Math.sin(t) * rr2 - 4;
      if (j === 0) ctx.moveTo(ix, iy); else ctx.lineTo(ix, iy);
    }
    ctx.closePath();
    ctx.lineJoin = "round";
    fillStroke(ctx, vgrad(ctx, -46, 44, p.light, p.main), p.dark, 3.5);
    var spr = ["#FFFFFF", "#FFE066", "#7FD8FF", "#FF8FB8"];
    [[-24, -26, 0.5], [18, -30, -0.6], [28, -6, 0.3], [-30, 0, -0.3]].forEach(function (s2, k) {
      ctx.save(); ctx.translate(s2[0], s2[1]); ctx.rotate(s2[2]);
      rr(ctx, -4.5, -2, 9, 4, 2); ctx.fillStyle = spr[k]; ctx.fill();
      ctx.restore();
    });
    shine(ctx, -22, -32, 11, 5, -0.5, 0.45);
    face(ctx, expr, 0, 4, 0.88);
  };

  DRAW.cupcake = function (ctx, p, expr) {
    ctx.lineJoin = "round";
    ctx.beginPath(); ctx.moveTo(-50, 4); ctx.lineTo(50, 4); ctx.lineTo(38, 62); ctx.lineTo(-38, 62); ctx.closePath();
    fillStroke(ctx, vgrad(ctx, 4, 62, p.light, p.main), p.dark, 4);
    ctx.save();
    ctx.beginPath(); ctx.moveTo(-50, 4); ctx.lineTo(50, 4); ctx.lineTo(38, 62); ctx.lineTo(-38, 62); ctx.closePath(); ctx.clip();
    ctx.strokeStyle = mix(p.main, p.dark, 0.45); ctx.lineWidth = 3;
    for (var x = -44; x <= 44; x += 14) { ctx.beginPath(); ctx.moveTo(x, 4); ctx.lineTo(x * 0.78, 62); ctx.stroke(); }
    ctx.restore();
    ctx.beginPath();
    ctx.moveTo(-56, 8);
    ctx.bezierCurveTo(-70, -10, -50, -28, -34, -24);
    ctx.bezierCurveTo(-36, -48, -6, -54, 0, -40);
    ctx.bezierCurveTo(8, -56, 38, -48, 34, -24);
    ctx.bezierCurveTo(52, -28, 70, -10, 56, 8);
    ctx.closePath();
    fillStroke(ctx, vgrad(ctx, -54, 8, "#FFFFFF", "#FFE3EE"), "#E7B9CF", 4);
    ctx.strokeStyle = "rgba(231,185,207,0.9)"; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(-40, -4); ctx.quadraticCurveTo(0, -16, 40, -4); ctx.stroke();
    var spr = ["#FF6B8A", "#4FC3FF", "#FFD23F", "#7CF05A", "#B07CFF"];
    [[-30, -14, 0.5], [-8, -30, -0.4], [16, -22, 0.9], [34, -8, -0.3], [-16, -6, 0.2], [4, -40, 0.6]].forEach(function (s, k) {
      ctx.save(); ctx.translate(s[0], s[1]); ctx.rotate(s[2]);
      rr(ctx, -5, -2, 10, 4, 2); ctx.fillStyle = spr[k % spr.length]; ctx.fill();
      ctx.restore();
    });
    ctx.beginPath(); ctx.arc(0, -52, 11, 0, Math.PI * 2);
    fillStroke(ctx, "#FF4B5C", "#C52A3A", 3);
    shine(ctx, -4, -56, 3.5, 2.5, 0, 0.8);
    shine(ctx, -36, -6, 10, 5, -0.4, 0.5);
    face(ctx, expr, 0, 30, 0.78);
  };

  DRAW.gift = function (ctx, p, expr) {
    ctx.lineJoin = "round";
    rr(ctx, -54, -26, 108, 86, 12);
    fillStroke(ctx, vgrad(ctx, -26, 60, p.light, p.main), p.dark, 4);
    ctx.fillStyle = "#FFE14A";
    ctx.fillRect(22, -26, 18, 86);
    ctx.strokeStyle = "#E0A800"; ctx.lineWidth = 3;
    ctx.strokeRect(22, -26, 18, 86);
    rr(ctx, -60, -42, 120, 22, 10);
    fillStroke(ctx, vgrad(ctx, -42, -20, mix(p.light, "#FFFFFF", 0.3), p.light), p.dark, 4);
    ctx.fillStyle = "#FFE14A";
    ctx.fillRect(22, -42, 18, 22);
    ctx.strokeRect(22, -42, 18, 22);
    [[-1, 0.5], [1, -0.5]].forEach(function (b) {
      ctx.save(); ctx.translate(31 + b[0] * 14, -52); ctx.rotate(b[1]);
      ctx.beginPath(); ctx.ellipse(0, 0, 15, 9, 0, 0, Math.PI * 2);
      fillStroke(ctx, "#FFE14A", "#E0A800", 3);
      ctx.restore();
    });
    ctx.beginPath(); ctx.arc(31, -48, 7, 0, Math.PI * 2);
    fillStroke(ctx, "#FFC61A", "#E0A800", 3);
    ctx.fillStyle = "rgba(255,255,255,0.35)";
    [[-38, 6], [-12, 38], [-40, 44]].forEach(function (d) { ctx.beginPath(); ctx.arc(d[0], d[1], 4, 0, Math.PI * 2); ctx.fill(); });
    shine(ctx, -34, -34, 12, 4, 0, 0.45);
    face(ctx, expr, -10, 14, 0.85);
  };

  DRAW.jelly = function (ctx, p, expr) {
    ctx.lineJoin = "round";
    ctx.beginPath(); ctx.ellipse(0, 54, 64, 10, 0, 0, Math.PI * 2);
    fillStroke(ctx, "#FFFFFF", "#CFC4D8", 3);
    ctx.beginPath();
    ctx.moveTo(-56, 50);
    ctx.bezierCurveTo(-62, 10, -60, -40, -30, -48);
    ctx.quadraticCurveTo(0, -56, 30, -48);
    ctx.bezierCurveTo(60, -40, 62, 10, 56, 50);
    ctx.closePath();
    var g = ctx.createLinearGradient(0, -52, 0, 52);
    g.addColorStop(0, mix(p.light, "#FFFFFF", 0.35)); g.addColorStop(0.45, p.main); g.addColorStop(1, mix(p.main, p.dark, 0.4));
    fillStroke(ctx, g, p.dark, 4);
    ctx.save();
    ctx.globalAlpha = 0.35;
    ctx.fillStyle = "#FFFFFF";
    ctx.beginPath(); ctx.moveTo(-44, -30); ctx.quadraticCurveTo(0, -46, 44, -30); ctx.quadraticCurveTo(0, -20, -44, -30); ctx.fill();
    ctx.globalAlpha = 0.5;
    [[-30, 18, 5], [34, 26, 4], [24, -6, 3.5], [-20, 38, 3]].forEach(function (b) { ctx.beginPath(); ctx.arc(b[0], b[1], b[2], 0, Math.PI * 2); ctx.fill(); });
    ctx.restore();
    shine(ctx, -34, -22, 8, 16, 0.25, 0.55);
    face(ctx, expr, 0, 6, 0.95);
  };

  DRAW.watermelon = function (ctx, p, expr) {
    ctx.strokeStyle = "#7A4B2A"; ctx.lineWidth = 5; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(0, -52); ctx.quadraticCurveTo(-4, -64, 6, -68); ctx.quadraticCurveTo(14, -70, 12, -62); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(0, 2, 62, 56, 0, 0, Math.PI * 2);
    var g = ctx.createRadialGradient(-22, -20, 8, 0, 0, 70);
    g.addColorStop(0, p.light); g.addColorStop(0.55, p.main); g.addColorStop(1, mix(p.main, p.dark, 0.45));
    fillStroke(ctx, g, p.dark, 5);
    ctx.save();
    ctx.beginPath(); ctx.ellipse(0, 2, 60, 54, 0, 0, Math.PI * 2); ctx.clip();
    ctx.strokeStyle = mix(p.dark, "#000000", 0.08); ctx.lineWidth = 6; ctx.lineJoin = "round";
    [-40, -14, 14, 40].forEach(function (sx) {
      ctx.beginPath(); ctx.moveTo(sx, -60);
      for (var k = 1; k <= 8; k++) ctx.lineTo(sx + (k % 2 ? 6 : -6) * (1 - Math.abs(sx) / 90), -60 + k * 15);
      ctx.stroke();
    });
    ctx.restore();
    shine(ctx, -28, -26, 13, 8, -0.6, 0.5);
    face(ctx, expr, 0, 6, 0.95);
  };

  function drawBroken(ctx, p) {
    ctx.save();
    ctx.translate(0, 40);
    ctx.beginPath();
    for (var i = 0; i <= 24; i++) {
      var a = (i / 24) * Math.PI * 2;
      var rad = 58 + 8 * Math.sin(a * 5) + 5 * Math.cos(a * 3);
      var x = Math.cos(a) * rad, y = Math.sin(a) * rad * 0.34;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath();
    fillStroke(ctx, "#FFFDF6", "#E7DCC6", 3);
    ctx.beginPath(); ctx.ellipse(4, -2, 22, 12, 0, 0, Math.PI * 2);
    fillStroke(ctx, vgrad(ctx, -14, 10, "#FFD24D", "#FFAA1D"), "#E08E00", 3);
    shine(ctx, -2, -6, 7, 3, 0, 0.7);
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(-58, -2); ctx.lineTo(-50, -30); ctx.lineTo(-42, -18); ctx.lineTo(-34, -34); ctx.lineTo(-28, -4); ctx.closePath();
    fillStroke(ctx, "#FFF7EA", "#D4B287", 3);
    ctx.fillStyle = p.main;
    ctx.fillRect(-52, -22, 18, 5);
    ctx.beginPath();
    ctx.moveTo(30, -2); ctx.lineTo(36, -26); ctx.lineTo(44, -14); ctx.lineTo(52, -30); ctx.lineTo(60, -4); ctx.closePath();
    fillStroke(ctx, "#FFF7EA", "#D4B287", 3);
    ctx.fillStyle = p.main;
    ctx.fillRect(38, -18, 16, 5);
    face(ctx, "dizzy", -2, -24, 0.7, { noCheeks: true });
    ctx.restore();
  }

  function makeCanvas() {
    var c = document.createElement("canvas");
    c.width = SIZE; c.height = SIZE;
    return c;
  }

  function get(type, color, expr) {
    var key = type + "|" + color + "|" + expr;
    var c = cache[key];
    if (c) return c;
    c = makeCanvas();
    var ctx = c.getContext("2d");
    ctx.translate(HALF, HALF);
    var p = pal(color);
    if (expr === "broken") drawBroken(ctx, p);
    else (DRAW[type] || DRAW.ball)(ctx, p, expr || "idle");
    cache[key] = c;
    return c;
  }

  /**
   * Draws an object centred at (x, y) with world radius r. sx/sy squash about
   * the object's bottom so impacts look planted.
   */
  function draw(ctx, type, color, expr, x, y, r, angle, sx, sy) {
    var img = get(type, color, expr);
    var k = r / R;
    ctx.save();
    ctx.translate(x, y + r);
    ctx.scale(sx || 1, sy || 1);
    ctx.translate(0, -r);
    if (angle) ctx.rotate(angle);
    ctx.drawImage(img, -HALF * k, -HALF * k, SIZE * k, SIZE * k);
    ctx.restore();
  }

  function clear() {
    cache = {};
    palette = null;
  }

  root.ObjectSprites = {
    get: get,
    draw: draw,
    clear: clear,
    mix: mix,
    NOMINAL_RADIUS: R,
  };
})(typeof window !== "undefined" ? window : globalThis);
