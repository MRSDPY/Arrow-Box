#!/usr/bin/env node
/*
 * Renders the game's music with a tiny offline synthesizer (no samples, no deps):
 *   node tools/makeMusic.js [outDir]
 * Writes 44.1 kHz stereo WAVs: bgm_game, bgm_menu (seamless loops), jingle_win, jingle_fail.
 * Then encode to AAC, e.g.:
 *   afconvert -f m4af -d aac -b 128000 out/bgm_game.wav "assets/Audio/RD BGM Game.m4a"
 *
 * Key of F major. Loops are rendered with their reverb/delay tail wrapped back
 * onto the start, so the end flows into the beginning without a seam.
 */
"use strict";
var fs = require("fs"), path = require("path");
var SR = 44100;

// ---------------------------------------------------------------- helpers
function mtof(m) { return 440 * Math.pow(2, (m - 69) / 12); }
function rnd(seed) { var x = seed >>> 0 || 1; return function () { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; return x / 4294967296 * 2 - 1; }; }

function Bus(n) { this.L = new Float32Array(n); this.R = new Float32Array(n); }
Bus.prototype.add = function (i, v, pan) {
  // pan -1..1, equal power
  if (i < 0 || i >= this.L.length) return;
  var a = (pan + 1) * Math.PI / 4;
  this.L[i] += v * Math.cos(a); this.R[i] += v * Math.sin(a);
};

/** Renders fn(t, f) for a note into bus. */
function note(bus, t0, dur, midi, vol, pan, voice) {
  var f = mtof(midi), start = Math.round(t0 * SR), len = Math.round((dur + voice.release) * SR);
  var ph = Math.random() * 0; // deterministic phase
  for (var k = 0; k < len; k++) {
    var t = k / SR;
    var v = voice.fn(t, f, dur);
    bus.add(start + k, v * vol, pan);
  }
}

// ---------------------------------------------------------------- voices
var V = {
  // Marimba: bright mallet attack, wooden 4x partial, quick decay.
  marimba: { release: 0.9, fn: function (t, f) {
    var a = Math.min(1, t / 0.002);
    return a * (Math.sin(2 * Math.PI * f * t) * Math.exp(-t * 5.5) +
      0.35 * Math.sin(2 * Math.PI * f * 3.99 * t) * Math.exp(-t * 22) +
      0.08 * Math.sin(2 * Math.PI * f * 9.9 * t) * Math.exp(-t * 45));
  } },
  // Glassy FM bell for sparkles and counter-melody.
  bell: { release: 1.4, fn: function (t, f) {
    var a = Math.min(1, t / 0.003), idx = 2.2 * Math.exp(-t * 6);
    return a * Math.sin(2 * Math.PI * f * t + idx * Math.sin(2 * Math.PI * f * 3.5 * t)) * Math.exp(-t * 3.2);
  } },
  // Round bass: sine + a little 2nd harmonic, short pluck envelope.
  bass: { release: 0.08, fn: function (t, f, dur) {
    var a = Math.min(1, t / 0.006), rel = t > dur ? Math.exp(-(t - dur) * 40) : 1;
    var body = Math.sin(2 * Math.PI * f * t) + 0.25 * Math.sin(4 * Math.PI * f * t) * Math.exp(-t * 8);
    return a * rel * body * (0.75 + 0.25 * Math.exp(-t * 6));
  } },
  // Ukulele-ish chord pluck (bright, very short).
  pluck: { release: 0.25, fn: function (t, f) {
    var a = Math.min(1, t / 0.002), s = 0;
    for (var h = 1; h <= 6; h++) s += Math.sin(2 * Math.PI * f * h * t) / h * Math.exp(-t * (9 + h * 5));
    return a * s * 0.7;
  } },
  // Warm pad: detuned additive saw, slow attack.
  pad: { release: 0.6, fn: function (t, f, dur) {
    var a = Math.min(1, t / 0.25), rel = t > dur ? Math.exp(-(t - dur) * 6) : 1, s = 0;
    for (var h = 1; h <= 5; h++) {
      s += (Math.sin(2 * Math.PI * f * 1.003 * h * t) + Math.sin(2 * Math.PI * f * 0.997 * h * t + 1.3)) / (h * h * 0.9 + 0.1);
    }
    return a * rel * s * 0.18;
  } },
  // Muted "wah" brass for the fail jingle (vibrato on long notes).
  wah: { release: 0.12, fn: function (t, f, dur) {
    var a = Math.min(1, t / 0.03), rel = t > dur ? Math.exp(-(t - dur) * 30) : 1;
    var vib = 1 + 0.012 * Math.sin(2 * Math.PI * 5.5 * t) * Math.min(1, t / 0.3);
    var open = 0.35 + 0.65 * Math.min(1, t / 0.12) * (0.6 + 0.4 * Math.sin(2 * Math.PI * 2.2 * t));
    var s = 0;
    for (var h = 1; h <= 8; h++) s += Math.sin(2 * Math.PI * f * vib * h * t) / h * Math.pow(open, h - 1);
    return a * rel * s * 0.55;
  } },
};

// ---------------------------------------------------------------- drums
var noise = rnd(1234);
function kick(bus, t0, vol) {
  var s = Math.round(t0 * SR), n = Math.round(0.32 * SR), ph = 0;
  for (var k = 0; k < n; k++) {
    var t = k / SR, f = 48 + 90 * Math.exp(-t * 28);
    ph += 2 * Math.PI * f / SR;
    bus.add(s + k, Math.sin(ph) * Math.exp(-t * 9) * vol + (k < 60 ? noise() * 0.15 * vol : 0), 0);
  }
}
function clap(bus, t0, vol) {
  var s = Math.round(t0 * SR), n = Math.round(0.25 * SR), lp = 0, prev = 0;
  for (var k = 0; k < n; k++) {
    var t = k / SR, x = noise();
    var hp = x - prev; prev = x; lp += 0.35 * (hp - lp);
    // three quick claps then a tail
    var env = t < 0.03 ? (Math.exp(-((t % 0.01) * 300)) * 0.8) : Math.exp(-(t - 0.03) * 18);
    bus.add(s + k, (lp * 1.6 + 0.25 * Math.sin(2 * Math.PI * 190 * t) * Math.exp(-t * 30)) * env * vol, 0.1);
  }
}
function hat(bus, t0, vol, open, pan) {
  var s = Math.round(t0 * SR), n = Math.round((open ? 0.22 : 0.06) * SR), prev = 0, prev2 = 0;
  for (var k = 0; k < n; k++) {
    var t = k / SR, x = noise();
    var hp = x - 2 * prev + prev2; prev2 = prev; prev = x;
    bus.add(s + k, hp * Math.exp(-t * (open ? 16 : 70)) * vol * 0.35, pan);
  }
}
function shaker(bus, t0, vol) {
  var s = Math.round(t0 * SR), n = Math.round(0.09 * SR), prev = 0;
  for (var k = 0; k < n; k++) {
    var t = k / SR, x = noise(), hp = x - prev; prev = x;
    var env = Math.min(1, t / 0.02) * Math.exp(-t * 40);
    bus.add(s + k, hp * env * vol * 0.3, 0.35);
  }
}

// ---------------------------------------------------------------- effects
function pingPong(src, dst, delaySec, fb, mix) {
  var d = Math.round(delaySec * SR), n = src.L.length;
  var bl = new Float32Array(n), br = new Float32Array(n);
  for (var i = 0; i < n; i++) {
    var inp = (src.L[i] + src.R[i]) * 0.5;
    var l = i >= d ? br[i - d] * fb + inp : inp;
    var r = i >= d ? bl[i - d] : 0;
    bl[i] = l; br[i] = r;
    dst.L[i] += src.L[i] + (i >= d ? bl[i - d] : 0) * mix;
    dst.R[i] += src.R[i] + (i >= d ? br[i - d] : 0) * mix;
  }
}

function Comb(len, fb, damp) { this.b = new Float32Array(len); this.i = 0; this.fb = fb; this.d = damp; this.s = 0; }
Comb.prototype.tick = function (x) {
  var y = this.b[this.i];
  this.s = y * (1 - this.d) + this.s * this.d;
  this.b[this.i] = x + this.s * this.fb;
  if (++this.i >= this.b.length) this.i = 0;
  return y;
};
function Allp(len) { this.b = new Float32Array(len); this.i = 0; }
Allp.prototype.tick = function (x) {
  var y = this.b[this.i], out = -x + y;
  this.b[this.i] = x + y * 0.5;
  if (++this.i >= this.b.length) this.i = 0;
  return out;
};
/** Freeverb-style room on the whole mix (send amount `wet`). */
function reverb(bus, wet, size) {
  var lens = [1116, 1188, 1277, 1356, 1422, 1491], ap = [556, 441, 341];
  function chain(off) {
    return { c: lens.map(function (l) { return new Comb(l + off, size, 0.28); }), a: ap.map(function (l) { return new Allp(l + off); }) };
  }
  var L = chain(0), R = chain(23), n = bus.L.length;
  for (var i = 0; i < n; i++) {
    var x = (bus.L[i] + bus.R[i]) * 0.5 * 0.12, yl = 0, yr = 0, k;
    for (k = 0; k < L.c.length; k++) { yl += L.c[k].tick(x); yr += R.c[k].tick(x); }
    for (k = 0; k < L.a.length; k++) { yl = L.a[k].tick(yl); yr = R.a[k].tick(yr); }
    bus.L[i] += yl * wet; bus.R[i] += yr * wet;
  }
}

/** DC block, gentle saturation, peak normalise. */
function master(bus, peak) {
  var n = bus.L.length, pl = 0, pr = 0, xl = 0, xr = 0, yl = 0, yr = 0, m = 0, i;
  for (i = 0; i < n; i++) {
    yl = bus.L[i] - xl + 0.995 * yl; xl = bus.L[i]; bus.L[i] = yl;
    yr = bus.R[i] - xr + 0.995 * yr; xr = bus.R[i]; bus.R[i] = yr;
    m = Math.max(m, Math.abs(yl), Math.abs(yr));
  }
  var drive = 1.6 / (m || 1);
  var norm = Math.tanh(1.6);
  for (i = 0; i < n; i++) { bus.L[i] = Math.tanh(bus.L[i] * drive) / norm * peak; bus.R[i] = Math.tanh(bus.R[i] * drive) / norm * peak; }
}

/** Folds everything past `loopLen` back onto the start (seamless loop). */
function wrapLoop(bus, loopLen) {
  var n = Math.round(loopLen * SR), out = new Bus(n);
  for (var i = 0; i < bus.L.length; i++) { out.L[i % n] += bus.L[i]; out.R[i % n] += bus.R[i]; }
  return out;
}

function writeWav(file, bus) {
  var n = bus.L.length, buf = Buffer.alloc(44 + n * 4);
  buf.write("RIFF", 0); buf.writeUInt32LE(36 + n * 4, 4); buf.write("WAVE", 8);
  buf.write("fmt ", 12); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(2, 22);
  buf.writeUInt32LE(SR, 24); buf.writeUInt32LE(SR * 4, 28); buf.writeUInt16LE(4, 32); buf.writeUInt16LE(16, 34);
  buf.write("data", 36); buf.writeUInt32LE(n * 4, 40);
  for (var i = 0; i < n; i++) {
    buf.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(bus.L[i] * 32767))), 44 + i * 4);
    buf.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(bus.R[i] * 32767))), 46 + i * 4);
  }
  fs.writeFileSync(file, buf);
  console.log(path.basename(file) + ": " + (n / SR).toFixed(3) + " s");
}

// ---------------------------------------------------------------- score (F major)
var F2 = 41, C3 = 48, D3 = 50, G2 = 43, Bb2 = 46, A2 = 45, E3 = 52;
// Chord per bar: [bass root, chord tones (midi)]
var CH = {
  F: [F2, [65, 69, 72]], C: [C3 - 12 + 12, [64, 67, 72]], Dm: [D3 - 12 + 12, [62, 65, 69]], Bb: [Bb2, [62, 65, 70]],
  Gm: [G2, [62, 67, 70]], Am: [A2, [64, 69, 72]],
};
CH.C[0] = 36 + 12; CH.Dm[0] = 38 + 12; // C3, D3

var PROG = ["F", "C", "Dm", "Bb", "F", "C", "Bb", "C",
            "F", "C", "Dm", "Bb", "F", "C", "Bb", "C",
            "Dm", "Bb", "F", "C", "Dm", "Bb", "Gm", "C"];

// Melody: per bar, [midi | 0 rest, length in 8ths], 8 eighths per bar.
var MEL = [
  [[72, 1], [69, 1], [72, 1], [77, 2], [76, 1], [74, 1], [72, 1]],
  [[76, 2], [67, 1], [72, 1], [76, 2], [74, 1], [72, 1]],
  [[74, 1], [77, 1], [81, 2], [79, 1], [77, 1], [76, 1], [74, 1]],
  [[77, 3], [74, 1], [70, 2], [0, 2]],
  [[72, 1], [69, 1], [72, 1], [77, 2], [79, 1], [81, 2]],
  [[79, 2], [76, 1], [72, 1], [79, 2], [77, 1], [76, 1]],
  [[74, 1], [77, 1], [74, 1], [70, 1], [72, 2], [74, 2]],
  [[76, 2], [79, 2], [72, 4]],
  // A'
  [[72, 1], [69, 1], [72, 1], [77, 2], [76, 1], [74, 1], [72, 1]],
  [[76, 2], [67, 1], [72, 1], [76, 2], [74, 1], [72, 1]],
  [[74, 1], [77, 1], [81, 2], [79, 1], [77, 1], [76, 1], [74, 1]],
  [[77, 3], [74, 1], [70, 2], [72, 1], [74, 1]],
  [[77, 1], [72, 1], [77, 1], [81, 2], [79, 1], [77, 2]],
  [[79, 2], [76, 1], [72, 1], [79, 2], [81, 1], [79, 1]],
  [[74, 1], [77, 1], [82, 2], [81, 1], [79, 1], [77, 1], [74, 1]],
  [[76, 2], [79, 1], [76, 1], [77, 4]],
  // B
  [[81, 2], [77, 1], [74, 1], [81, 2], [79, 1], [77, 1]],
  [[77, 2], [74, 1], [70, 1], [77, 2], [76, 1], [74, 1]],
  [[72, 1], [77, 1], [81, 1], [84, 2], [81, 1], [77, 2]],
  [[79, 3], [76, 1], [72, 2], [76, 1], [79, 1]],
  [[81, 1], [79, 1], [77, 1], [76, 1], [74, 2], [77, 2]],
  [[74, 2], [77, 1], [74, 1], [70, 2], [72, 1], [74, 1]],
  [[70, 1], [74, 1], [79, 2], [77, 1], [76, 1], [74, 1], [72, 1]],
  [[76, 2], [74, 1], [76, 1], [79, 2], [0, 2]],
];

function bassLine(bus, t0, e, root, next, vol) {
  // Bouncy: root . root fifth . root approach
  var five = root + 7, pat = [[0, root, 1.6], [3, root, 0.8], [4, five, 1.6], [6, root + 12, 0.8], [7, next - 1 + (next > root ? 0 : 0), 0.8]];
  pat.forEach(function (p, i) {
    var m = i === 4 ? (next === root ? root + 7 : next + (next > root ? -2 : 2)) : p[1];
    note(bus, t0 + p[0] * e, p[2] * e * 0.9, m, vol, -0.05, V.bass);
  });
}

// ---------------------------------------------------------------- tracks
function renderGame() {
  var bpm = 118, beat = 60 / bpm, e = beat / 2, bar = beat * 4, bars = PROG.length, len = bars * bar;
  var n = Math.round((len + 4) * SR);
  var lead = new Bus(n), mix = new Bus(n), drums = new Bus(n);
  for (var b = 0; b < bars; b++) {
    var t0 = b * bar, ch = CH[PROG[b]], next = CH[PROG[(b + 1) % bars]];
    var sec = b < 8 ? 0 : b < 16 ? 1 : 2;
    // chords: soft pad + offbeat ukulele plucks
    ch[1].forEach(function (m) { note(mix, t0, bar * 0.98, m - 12, 0.16, 0, V.pad); });
    for (var s = 1; s < 8; s += 2) ch[1].forEach(function (m, j) { note(mix, t0 + s * e + j * 0.008, e * 0.5, m, 0.07, 0.35, V.pluck); });
    bassLine(mix, t0, e, ch[0], next[0], 0.42);
    // melody
    var pos = 0;
    MEL[b].forEach(function (nn) {
      if (nn[0]) note(lead, t0 + pos * e, nn[1] * e, nn[0], 0.30, -0.2, V.marimba);
      pos += nn[1];
    });
    // counter bell: chord arpeggio in A' and B (up an octave, light)
    if (sec >= 1) for (var a = 0; a < 8; a += 2) note(mix, t0 + a * e + e * 0.5, e, ch[1][(a / 2 + b) % 3] + 12, 0.055, 0.45, V.bell);
    // drums: build in during the first 4 bars, full after
    for (var q = 0; q < 8; q++) {
      var tq = t0 + q * e + (q % 2 ? e * 0.06 : 0); // light swing
      if (q === 0 || q === 4 || (sec === 2 && q === 7 && b % 2)) kick(drums, tq, b < 2 ? 0.0 : 0.85);
      if ((q === 2 || q === 6) && b >= 2) clap(drums, tq, 0.42);
      hat(drums, tq, q % 2 ? 0.5 : 0.28, sec === 2 && q === 7, 0.25);
    }
    if (sec >= 1) for (var z = 0; z < 16; z++) shaker(drums, t0 + z * e / 2, z % 2 ? 0.4 : 0.22);
    // fill in the last bar of each section
    if (b === 7 || b === 15 || b === 23) for (var f = 8; f < 16; f++) clap(drums, t0 + f * e / 2, 0.12 + f * 0.02);
  }
  pingPong(lead, mix, beat * 0.75, 0.28, 0.22);
  for (var i = 0; i < n; i++) { mix.L[i] += drums.L[i] * 0.8; mix.R[i] += drums.R[i] * 0.8; }
  reverb(mix, 0.55, 0.8);
  var out = wrapLoop(mix, len);
  master(out, 0.86);
  return out;
}

function renderMenu() {
  var bpm = 92, beat = 60 / bpm, e = beat / 2, bar = beat * 4, bars = 16, len = bars * bar;
  var n = Math.round((len + 5) * SR);
  var lead = new Bus(n), mix = new Bus(n);
  for (var b = 0; b < bars; b++) {
    var t0 = b * bar, ch = CH[PROG[b]];
    ch[1].forEach(function (m) { note(mix, t0, bar * 0.99, m - 12, 0.22, 0, V.pad); });
    note(mix, t0, bar * 0.45, ch[0], 0.32, 0, V.bass);
    note(mix, t0 + bar * 0.5, bar * 0.4, ch[0] + 7, 0.22, 0, V.bass);
    // gentle marimba arpeggio
    var arp = [ch[1][0], ch[1][1], ch[1][2], ch[1][1] + 12, ch[1][2], ch[1][1], ch[1][0] + 12, ch[1][2]];
    for (var a = 0; a < 8; a++) note(mix, t0 + a * e, e, arp[a], a % 2 ? 0.07 : 0.11, a % 2 ? 0.3 : -0.3, V.marimba);
    // the theme on bells in the second half
    if (b >= 8) {
      var pos = 0;
      MEL[b].forEach(function (nn) {
        if (nn[0]) note(lead, t0 + pos * e, nn[1] * e, nn[0], 0.16, -0.15, V.bell);
        pos += nn[1];
      });
    }
    for (var z = 0; z < 8; z++) shaker(mix, t0 + z * e, z % 2 ? 0.18 : 0.1);
  }
  pingPong(lead, mix, beat * 0.75, 0.35, 0.3);
  reverb(mix, 0.75, 0.84);
  var out = wrapLoop(mix, len);
  master(out, 0.8);
  return out;
}

function renderWin() {
  var n = Math.round(3.2 * SR), mix = new Bus(n), lead = new Bus(n);
  var arp = [65, 69, 72, 77, 81, 84];
  arp.forEach(function (m, i) { note(lead, i * 0.075, 0.2, m, 0.32, -0.4 + i * 0.16, V.marimba); note(mix, i * 0.075, 0.2, m + 12, 0.08, 0.3, V.bell); });
  var t = 0.5;
  [53, 65, 69, 72, 77].forEach(function (m) { note(mix, t, 1.4, m, 0.16, 0, V.pad); });
  [77, 81, 84, 89].forEach(function (m, i) { note(mix, t + i * 0.03, 1.2, m, 0.12, -0.3 + i * 0.2, V.bell); });
  note(mix, t, 1.0, 41, 0.45, 0, V.bass);
  kick(mix, t, 0.6); hat(mix, t, 0.5, true, 0.3);
  // sparkle tail
  for (var k = 0; k < 6; k++) note(mix, t + 0.25 + k * 0.11, 0.2, 89 + [0, 3, 7, 12, 7, 15][k], 0.04, (k % 2 ? 0.5 : -0.5), V.bell);
  pingPong(lead, mix, 0.12, 0.3, 0.25);
  reverb(mix, 0.6, 0.8);
  master(mix, 0.9);
  return mix;
}

function renderFail() {
  var n = Math.round(2.6 * SR), mix = new Bus(n);
  // Classic sad "wah wah wah waaah", chromatic down, last one long.
  [[67, 0.0, 0.32], [66, 0.36, 0.32], [65, 0.72, 0.32], [64, 1.08, 0.95]].forEach(function (p) {
    note(mix, p[1], p[2], p[0] - 12, 0.4, 0, V.wah);
  });
  note(mix, 1.08, 0.9, 40, 0.3, 0, V.bass);
  note(mix, 1.08, 0.9, 64 + 12, 0.05, 0.3, V.bell);
  reverb(mix, 0.4, 0.75);
  master(mix, 0.85);
  return mix;
}

var outDir = process.argv[2] || path.join(require("os").tmpdir(), "dropball-music");
fs.mkdirSync(outDir, { recursive: true });
writeWav(path.join(outDir, "bgm_game.wav"), renderGame());
writeWav(path.join(outDir, "bgm_menu.wav"), renderMenu());
writeWav(path.join(outDir, "jingle_win.wav"), renderWin());
writeWav(path.join(outDir, "jingle_fail.wav"), renderFail());
console.log("written to " + outDir);
