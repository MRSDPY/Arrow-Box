/*
 * Coin wallet — persistent coin balance, HUD counters and the coin burst that
 * flies from the baskets to the counter. The burst is pure CSS animation so it
 * keeps playing while the template's result overlay has the game loop stopped.
 */
(function (root) {
  "use strict";

  function CoinWallet(opts) {
    this.key = opts.storageKey;
    this.valueEls = opts.valueEls || [];
    this.targetEl = opts.targetEl;
    this.layer = opts.layer;
    this.onCoinArrive = opts.onCoinArrive || function () {};
    this.balance = parseInt(root.localStorage.getItem(this.key), 10) || 0;
    this.shown = this.balance;
    this.render();
  }

  CoinWallet.prototype.render = function () {
    var txt = String(this.shown);
    this.valueEls.forEach(function (el) { if (el) el.textContent = txt; });
  };

  CoinWallet.prototype.get = function () { return this.balance; };

  CoinWallet.prototype.add = function (amount) {
    this.balance += amount;
    root.localStorage.setItem(this.key, String(this.balance));
  };

  /** Subtract coins. Returns false and leaves the balance when it is too low. */
  CoinWallet.prototype.spend = function (amount) {
    if (amount <= 0 || this.balance < amount) return false;
    this.balance -= amount;
    this.shown = this.balance;
    root.localStorage.setItem(this.key, String(this.balance));
    this.render();
    return true;
  };

  CoinWallet.prototype.reset = function () {
    this.balance = 0;
    this.shown = 0;
    root.localStorage.removeItem(this.key);
    this.render();
  };

  /** Snap the counters to the stored balance (e.g. after a skipped animation). */
  CoinWallet.prototype.sync = function () {
    this.shown = this.balance;
    this.render();
  };

  /**
   * Fly `count` coins from client-space points to the counter; the counter ticks
   * up from its current value to the balance as they land.
   */
  CoinWallet.prototype.burst = function (points, count) {
    var layer = this.layer, target = this.targetEl;
    if (!layer || !target || !points.length) { this.sync(); return; }
    var lr = layer.getBoundingClientRect();
    var tr = target.getBoundingClientRect();
    var tx = tr.left + tr.width / 2 - lr.left, ty = tr.top + tr.height / 2 - lr.top;
    var start = this.shown, end = this.balance;
    var self = this;
    var landed = 0;
    for (var i = 0; i < count; i++) {
      var p = points[i % points.length];
      var x = p.x - lr.left, y = p.y - lr.top;
      var a = Math.random() * Math.PI * 2, d = 40 + Math.random() * 60;
      var el = document.createElement("div");
      el.className = "rd-fly-coin";
      el.style.left = x + "px";
      el.style.top = y + "px";
      el.style.setProperty("--bx", Math.cos(a) * d + "px");
      el.style.setProperty("--by", Math.sin(a) * d - 40 + "px");
      el.style.setProperty("--tx", tx - x + "px");
      el.style.setProperty("--ty", ty - y + "px");
      el.style.animationDelay = i * 45 + "ms";
      el.addEventListener("animationend", function (ev) {
        ev.target.remove();
        landed++;
        self.shown = Math.round(start + ((end - start) * landed) / count);
        self.render();
        target.classList.remove("rd-coin-pop");
        void target.offsetWidth;
        target.classList.add("rd-coin-pop");
        self.onCoinArrive(landed, count);
      });
      layer.appendChild(el);
    }
  };

  root.CoinWallet = {
    create: function (opts) { return new CoinWallet(opts); },
  };
})(typeof window !== "undefined" ? window : globalThis);
