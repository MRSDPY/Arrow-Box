/*
 * Tutorial hand — a looping cartoon finger that demonstrates a drag (anchor to
 * peg) or a tap (the DROP button). Teaches the loop on the first levels with
 * no text. World-space; drawn by the board renderer.
 */
(function (root) {
  "use strict";

  var DRAG_LOOP = 2.5;
  var TAP_LOOP = 1.3;

  function easeInOut(t) { return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; }
  function clamp01(t) { return t < 0 ? 0 : t > 1 ? 1 : t; }

  function TutorialHand() {
    this.mode = "none";
    this.t = 0;
    this.fromX = 0; this.fromY = 0; this.toX = 0; this.toY = 0;
    this.x = 0; this.y = 0; this.alpha = 0; this.press = 0; this.trail = 0;
    this.ripple = -1;
  }

  TutorialHand.prototype.showDrag = function (fx, fy, tx, ty) {
    if (this.mode === "drag" && fx === this.fromX && fy === this.fromY && tx === this.toX && ty === this.toY) return;
    this.mode = "drag";
    this.t = 0;
    this.fromX = fx; this.fromY = fy; this.toX = tx; this.toY = ty;
  };

  TutorialHand.prototype.showTap = function (x, y) {
    if (this.mode === "tap" && x === this.toX && y === this.toY) return;
    this.mode = "tap";
    this.t = 0;
    this.toX = x; this.toY = y;
  };

  TutorialHand.prototype.hide = function () {
    this.mode = "none";
    this.alpha = 0;
  };

  TutorialHand.prototype.update = function (dtMs) {
    if (this.mode === "none") return;
    this.t += dtMs / 1000;
    var t;
    if (this.mode === "drag") {
      t = this.t % DRAG_LOOP;
      this.alpha = t < 0.25 ? t / 0.25 : t < 1.6 ? 1 : 1 - clamp01((t - 1.6) / 0.3);
      this.press = t < 0.25 ? 0 : t < 0.45 ? (t - 0.25) / 0.2 : t < 1.35 ? 1 : 1 - clamp01((t - 1.35) / 0.2);
      var m = easeInOut(clamp01((t - 0.45) / 0.9));
      this.x = this.fromX + (this.toX - this.fromX) * m;
      this.y = this.fromY + (this.toY - this.fromY) * m;
      this.trail = t >= 0.45 && t < 1.9 ? m : 0;
    } else {
      t = this.t % TAP_LOOP;
      this.alpha = t < 0.2 ? t / 0.2 : t < 1.0 ? 1 : 1 - clamp01((t - 1.0) / 0.25);
      this.press = t < 0.3 ? 0 : t < 0.42 ? (t - 0.3) / 0.12 : 1 - clamp01((t - 0.42) / 0.15);
      this.x = this.toX; this.y = this.toY;
      this.ripple = t >= 0.42 && t < 1.0 ? (t - 0.42) / 0.58 : -1;
    }
  };

  function drawGlove(ctx) {
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.fillStyle = "#FFFFFF";
    ctx.beginPath();
    ctx.moveTo(-11, 6);
    ctx.quadraticCurveTo(-11, -6, 0, -6);
    ctx.quadraticCurveTo(11, -6, 11, 6);
    ctx.lineTo(11, 48);
    ctx.quadraticCurveTo(26, 40, 34, 50);
    ctx.quadraticCurveTo(48, 46, 54, 58);
    ctx.quadraticCurveTo(68, 56, 70, 72);
    ctx.lineTo(70, 96);
    ctx.quadraticCurveTo(68, 126, 38, 128);
    ctx.lineTo(14, 128);
    ctx.quadraticCurveTo(-8, 126, -18, 104);
    ctx.lineTo(-34, 72);
    ctx.quadraticCurveTo(-40, 58, -28, 56);
    ctx.quadraticCurveTo(-18, 56, -11, 70);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "#FF7A9A";
    ctx.lineWidth = 8;
    ctx.stroke();
    ctx.strokeStyle = "#FFD0DE";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(34, 52); ctx.lineTo(34, 70);
    ctx.moveTo(54, 60); ctx.lineTo(54, 76);
    ctx.stroke();
    ctx.fillStyle = "#FFE4EC";
    ctx.beginPath();
    ctx.ellipse(28, 104, 22, 10, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  TutorialHand.prototype.draw = function (ctx) {
    if (this.mode === "none" || this.alpha <= 0.01) return;
    ctx.save();
    if (this.mode === "drag") {
      var pulse = 1 + Math.sin(this.t * 7) * 0.08;
      ctx.globalAlpha = 0.75 * this.alpha;
      ctx.strokeStyle = "#FFFFFF";
      ctx.lineWidth = 7;
      ctx.beginPath(); ctx.arc(this.toX, this.toY, 44 * pulse, 0, Math.PI * 2); ctx.stroke();
      if (this.trail > 0) {
        ctx.setLineDash([2, 16]);
        ctx.lineCap = "round";
        ctx.lineWidth = 8;
        ctx.beginPath();
        ctx.moveTo(this.fromX, this.fromY);
        ctx.lineTo(this.fromX + (this.toX - this.fromX) * this.trail, this.fromY + (this.toY - this.fromY) * this.trail);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    } else if (this.ripple >= 0) {
      ctx.globalAlpha = (1 - this.ripple) * 0.8 * this.alpha;
      ctx.strokeStyle = "#FFFFFF";
      ctx.lineWidth = 8;
      ctx.beginPath(); ctx.arc(this.toX, this.toY, 30 + this.ripple * 70, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.globalAlpha = this.alpha;
    ctx.translate(this.x + 4, this.y + 6);
    ctx.rotate(-0.35);
    var s = 0.62 * (1 - this.press * 0.12);
    ctx.scale(s, s);
    ctx.globalAlpha = this.alpha * 0.28;
    ctx.translate(6, 8);
    ctx.fillStyle = "#FF8AAB";
    ctx.beginPath(); ctx.ellipse(20, 90, 50, 40, 0, 0, Math.PI * 2); ctx.fill();
    ctx.translate(-8, -10);
    ctx.globalAlpha = this.alpha;
    drawGlove(ctx);
    ctx.restore();
  };

  root.TutorialHand = {
    create: function () { return new TutorialHand(); },
  };
})(typeof window !== "undefined" ? window : globalThis);
