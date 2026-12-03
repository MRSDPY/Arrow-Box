/*
 * Pooled particles and floating text, drawn in world space by the board
 * renderer and advanced from updateGame(dt). No allocation after creation.
 */
(function (root) {
  "use strict";

  var TWO_PI = Math.PI * 2;

  var coinImg = new Image();
  coinImg.src = "assets/UI/Icon-Coin-Button.svg";

  // Soft white glow sprite, tinted by drawing under the particle with "lighter".
  var glow = (function () {
    if (typeof document === "undefined") return null;
    var c = document.createElement("canvas");
    c.width = c.height = 64;
    var g = c.getContext("2d");
    var gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, "rgba(255,255,255,0.9)");
    gr.addColorStop(0.3, "rgba(255,255,255,0.35)");
    gr.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = gr;
    g.fillRect(0, 0, 64, 64);
    return c;
  })();

  function halo(ctx, r, a) {
    if (!glow) return;
    var prev = ctx.globalCompositeOperation;
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = a;
    ctx.drawImage(glow, -r, -r, r * 2, r * 2);
    ctx.globalCompositeOperation = prev;
  }

  function glint(ctx, r) {
    ctx.beginPath();
    ctx.moveTo(0, -r);
    ctx.quadraticCurveTo(r * 0.12, -r * 0.12, r, 0);
    ctx.quadraticCurveTo(r * 0.12, r * 0.12, 0, r);
    ctx.quadraticCurveTo(-r * 0.12, r * 0.12, -r, 0);
    ctx.quadraticCurveTo(-r * 0.12, -r * 0.12, 0, -r);
    ctx.closePath();
  }

  function darker(hex) {
    if (typeof hex !== "string" || hex.charAt(0) !== "#" || hex.length !== 7) return hex;
    var n = parseInt(hex.slice(1), 16);
    return "rgb(" + Math.round(((n >> 16) & 255) * 0.68) + "," + Math.round(((n >> 8) & 255) * 0.68) + "," + Math.round((n & 255) * 0.68) + ")";
  }

  function star(ctx, r) {
    ctx.beginPath();
    for (var i = 0; i < 10; i++) {
      var a = -Math.PI / 2 + (i * Math.PI) / 5;
      var rad = i % 2 ? r * 0.45 : r;
      if (i === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
      else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
    }
    ctx.closePath();
  }

  function FxParticles(capacity, textCapacity) {
    this.parts = [];
    this.texts = [];
    this.count = 0;
    this.textCount = 0;
    for (var i = 0; i < capacity; i++) {
      this.parts.push({ type: "", x: 0, y: 0, vx: 0, vy: 0, g: 0, drag: 0, life: 0, max: 1, size: 1, color: "#fff", rot: 0, vr: 0 });
    }
    for (var j = 0; j < textCapacity; j++) {
      this.texts.push({ text: "", x: 0, y: 0, vy: 0, life: 0, max: 1, color: "#fff", stroke: "#000", size: 40 });
    }
  }

  FxParticles.prototype.spawn = function (type, x, y, vx, vy, life, size, color, g, drag) {
    if (this.count >= this.parts.length) return null;
    var p = this.parts[this.count++];
    p.type = type; p.x = x; p.y = y; p.vx = vx; p.vy = vy;
    p.life = life; p.max = life; p.size = size; p.color = color;
    p.g = g || 0; p.drag = drag || 0;
    p.rot = Math.random() * TWO_PI; p.vr = (Math.random() - 0.5) * 12;
    return p;
  };

  /** Radial burst. colors may be a string or an array. */
  FxParticles.prototype.burst = function (type, x, y, count, speed, colors, life, size, g, upBias) {
    for (var i = 0; i < count; i++) {
      var a = Math.random() * TWO_PI;
      var s = speed * (0.45 + Math.random() * 0.75);
      var c = typeof colors === "string" ? colors : colors[i % colors.length];
      this.spawn(type, x, y, Math.cos(a) * s, Math.sin(a) * s - (upBias || 0), life * (0.7 + Math.random() * 0.6), size * (0.7 + Math.random() * 0.6), c, g, 1.5);
    }
  };

  FxParticles.prototype.text = function (str, x, y, color, stroke, size, life) {
    if (this.textCount >= this.texts.length) return;
    var t = this.texts[this.textCount++];
    t.text = str; t.x = x; t.y = y; t.vy = -90;
    t.color = color; t.stroke = stroke || "#FFFFFF"; t.size = size || 56;
    t.life = life || 1.1; t.max = t.life;
  };

  FxParticles.prototype.clear = function () {
    this.count = 0;
    this.textCount = 0;
  };

  FxParticles.prototype.update = function (dtMs) {
    var dt = dtMs / 1000;
    var i = 0;
    while (i < this.count) {
      var p = this.parts[i];
      p.life -= dt;
      if (p.life <= 0) {
        var last = this.parts[--this.count];
        this.parts[this.count] = p;
        this.parts[i] = last;
        continue;
      }
      p.vy += p.g * dt;
      if (p.drag) { var f = Math.max(0, 1 - p.drag * dt); p.vx *= f; p.vy *= f; }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.vr * dt;
      i++;
    }
    var k = 0;
    while (k < this.textCount) {
      var t = this.texts[k];
      t.life -= dt;
      if (t.life <= 0) {
        var lastT = this.texts[--this.textCount];
        this.texts[this.textCount] = t;
        this.texts[k] = lastT;
        continue;
      }
      t.y += t.vy * dt;
      t.vy *= Math.max(0, 1 - 2.5 * dt);
      k++;
    }
  };

  FxParticles.prototype.draw = function (ctx) {
    for (var i = 0; i < this.count; i++) {
      var p = this.parts[i];
      var k = p.life / p.max;
      ctx.save();
      ctx.translate(p.x, p.y);
      switch (p.type) {
        case "puff":
          ctx.globalAlpha = 0.55 * k;
          ctx.fillStyle = p.color;
          ctx.beginPath(); ctx.arc(0, 0, p.size * (1.6 - k * 0.6), 0, TWO_PI); ctx.fill();
          break;
        case "ring":
          ctx.globalAlpha = k;
          ctx.strokeStyle = p.color;
          ctx.lineWidth = 8 * k + 2;
          ctx.beginPath(); ctx.arc(0, 0, p.size * (1.8 - k), 0, TWO_PI); ctx.stroke();
          break;
        case "star":
          halo(ctx, p.size * 2.6, 0.55 * k);
          ctx.globalAlpha = Math.min(1, k * 2);
          ctx.rotate(p.rot);
          ctx.fillStyle = p.color;
          star(ctx, p.size * (0.5 + 0.5 * k));
          ctx.fill();
          ctx.lineWidth = p.size * 0.18;
          ctx.lineJoin = "round";
          ctx.strokeStyle = "rgba(255,255,255,0.85)";
          ctx.stroke();
          break;
        case "glint": {
          var tw = Math.sin((1 - k) * Math.PI);
          halo(ctx, p.size * 2.2, 0.7 * tw);
          ctx.globalAlpha = tw;
          ctx.rotate(p.rot * 0.1);
          ctx.fillStyle = p.color;
          glint(ctx, p.size * (0.4 + 0.8 * tw));
          ctx.fill();
          break;
        }
        case "coin":
          ctx.globalAlpha = Math.min(1, k * 3);
          ctx.scale(Math.abs(Math.cos(p.rot)) * 0.8 + 0.2, 1);
          if (coinImg.complete && coinImg.naturalWidth) {
            ctx.drawImage(coinImg, -p.size, -p.size, p.size * 2, p.size * 2);
          }
          break;
        case "confetti":
          ctx.globalAlpha = Math.min(1, k * 2);
          ctx.rotate(p.rot);
          var cf = Math.cos(p.rot * 1.7);
          ctx.scale(1, cf);
          ctx.fillStyle = cf > 0 ? p.color : darker(p.color);
          ctx.fillRect(-p.size, -p.size * 0.5, p.size * 2, p.size);
          break;
        case "shard":
          ctx.globalAlpha = Math.min(1, k * 2);
          ctx.rotate(p.rot);
          ctx.fillStyle = p.color;
          ctx.strokeStyle = "#D4B287"; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.moveTo(-p.size, p.size * 0.6); ctx.lineTo(0, -p.size); ctx.lineTo(p.size, p.size * 0.5); ctx.closePath();
          ctx.fill(); ctx.stroke();
          break;
        case "spark":
          halo(ctx, p.size * 1.6, 0.5 * k);
          ctx.globalAlpha = k;
          ctx.strokeStyle = p.color;
          ctx.lineWidth = p.size * 0.35;
          ctx.lineCap = "round";
          ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-p.vx * 0.035, -p.vy * 0.035); ctx.stroke();
          break;
        default:
          ctx.globalAlpha = Math.min(1, k * 2);
          ctx.fillStyle = p.color;
          ctx.beginPath(); ctx.arc(0, 0, p.size * (0.4 + 0.6 * k), 0, TWO_PI); ctx.fill();
      }
      ctx.restore();
    }
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (var j = 0; j < this.textCount; j++) {
      var t = this.texts[j];
      var age = t.max - t.life;
      var pop = age < 0.18 ? 0.4 + (age / 0.18) * 0.8 : age < 0.3 ? 1.2 - ((age - 0.18) / 0.12) * 0.2 : 1;
      ctx.save();
      ctx.globalAlpha = Math.min(1, t.life / 0.3);
      ctx.translate(t.x, t.y);
      ctx.scale(pop, pop);
      ctx.font = "700 " + t.size + "px Fredoka, 'Trebuchet MS', sans-serif";
      ctx.lineJoin = "round";
      ctx.lineWidth = t.size * 0.22;
      ctx.strokeStyle = t.stroke;
      ctx.strokeText(t.text, 0, 0);
      ctx.fillStyle = t.color;
      ctx.fillText(t.text, 0, 0);
      ctx.restore();
    }
  };

  root.FxParticles = {
    create: function (capacity, textCapacity) { return new FxParticles(capacity || 400, textCapacity || 16); },
    star: star,
  };
})(typeof window !== "undefined" ? window : globalThis);
