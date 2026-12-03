#!/usr/bin/env node
/*
 * Arrow Box audio: renders all music and sound effects with a small offline synthesizer
 * (no samples, no dependencies), so everything is original and can be tweaked and re-rendered.
 *
 *   node tools/makeAudio.js [outDir]        (default: assets/Audio/AB)
 *
 * Writes:
 *   music  : bgm_menu.wav, bgm_game.wav (seamless loops), jingle_win.wav, jingle_fail.wav
 *   sfx    : sfx_*.wav (mono)
 * Then encode the long files to AAC (macOS):
 *   for f in bgm_menu bgm_game jingle_win jingle_fail; do
 *     afconvert -f m4af -d aac -b 128000 assets/Audio/AB/$f.wav assets/Audio/AB/$f.m4a; done
 *
 * Palette: warm electric piano, kalimba, soft bells, round bass, brushed lo-fi drums.
 * Loops are rendered twice through the reverb so the tail wraps onto the start (no seam).
 */
'use strict';
const fs = require('fs');
const path = require('path');

const SR = 44100;
const TAU = Math.PI * 2;

// ------------------------------------------------------------------ helpers
const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
function rng(seed) {
  let x = seed >>> 0 || 1;
  return () => {
    x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0;
    return x / 4294967296;
  };
}

class Bus {
  constructor(seconds, wrap) {
    this.n = Math.round(seconds * SR);
    this.L = new Float32Array(this.n);
    this.R = new Float32Array(this.n);
    this.sL = new Float32Array(this.n); // reverb send
    this.sR = new Float32Array(this.n);
    this.wrap = wrap;
  }
  idx(i) {
    if (this.wrap) return ((i % this.n) + this.n) % this.n;
    return i >= 0 && i < this.n ? i : -1;
  }
}

// play a voice into the bus
function play(bus, t0, dur, midi, vol, pan, voice, send) {
  const f = typeof midi === 'number' && midi < 200 ? mtof(midi) : midi.hz;
  const s0 = Math.round(t0 * SR);
  const len = Math.round((dur + voice.rel) * SR);
  const a = ((pan + 1) * Math.PI) / 4;
  const gl = Math.cos(a) * vol, gr = Math.sin(a) * vol;
  const sd = send == null ? 0.25 : send;
  const st = { seed: (s0 * 7 + midi * 131) | 0 };
  for (let k = 0; k < len; k++) {
    const i = bus.idx(s0 + k);
    if (i < 0) continue;
    const v = voice.fn(k / SR, f, dur, st);
    bus.L[i] += v * gl; bus.R[i] += v * gr;
    bus.sL[i] += v * gl * sd; bus.sR[i] += v * gr * sd;
  }
}

const relEnv = (t, dur, rate) => (t < dur ? 1 : Math.exp(-(t - dur) * rate));

// ------------------------------------------------------------------ voices
const V = {
  // Rhodes-like electric piano: soft FM bell-tine over a warm body, gentle tremolo
  epiano: { rel: 0.6, fn(t, f, dur) {
    const att = Math.min(1, t / 0.006);
    const idx = 1.1 * Math.exp(-t * 3.5) + 0.12;
    const body = Math.sin(TAU * f * t + idx * Math.sin(TAU * f * t));
    const tine = 0.12 * Math.sin(TAU * f * 7.02 * t) * Math.exp(-t * 18);
    const trem = 1 - 0.08 * Math.sin(TAU * 4.6 * t);
    return att * (body + tine) * Math.exp(-t * 0.9) * relEnv(t, dur, 7) * trem;
  } },
  // kalimba: round sine with a quick metallic tine partial
  kalimba: { rel: 1.4, fn(t, f) {
    const att = Math.min(1, t / 0.0025);
    return att * (Math.sin(TAU * f * t) * Math.exp(-t * 3.2)
      + 0.28 * Math.sin(TAU * f * 5.4 * t) * Math.exp(-t * 26)
      + 0.1 * Math.sin(TAU * f * 2 * t) * Math.exp(-t * 6));
  } },
  // glassy FM bell for sparkles
  bell: { rel: 2.2, fn(t, f) {
    const att = Math.min(1, t / 0.003);
    const idx = 0.9 * Math.exp(-t * 7);
    return att * (Math.sin(TAU * f * t + idx * Math.sin(TAU * f * 2 * t)) + 0.15 * Math.sin(TAU * f * 3 * t) * Math.exp(-t * 9)) * Math.exp(-t * 2.4);
  } },
  // warm pad: detuned additive voices, slow swell
  pad: { rel: 2.0, fn(t, f, dur) {
    const att = Math.min(1, t / 1.1);
    let v = 0;
    for (const d of [0.9985, 1.0015]) {
      const ff = f * d;
      v += Math.sin(TAU * ff * t) + 0.35 * Math.sin(TAU * ff * 2 * t) + 0.12 * Math.sin(TAU * ff * 3 * t) + 0.05 * Math.sin(TAU * ff * 4 * t);
    }
    return 0.5 * att * v * relEnv(t, dur, 1.6) * (0.85 + 0.15 * Math.sin(TAU * 0.25 * t));
  } },
  // round bass with soft saturation
  bass: { rel: 0.12, fn(t, f, dur) {
    const att = Math.min(1, t / 0.008);
    const v = Math.sin(TAU * f * t) + 0.3 * Math.sin(TAU * f * 2 * t) * Math.exp(-t * 6);
    return Math.tanh(1.4 * v) * att * relEnv(t, dur, 30) * (0.8 + 0.2 * Math.exp(-t * 4));
  } },
  // soft wooden marimba
  marimba: { rel: 0.8, fn(t, f) {
    const att = Math.min(1, t / 0.002);
    return att * (Math.sin(TAU * f * t) * Math.exp(-t * 6) + 0.25 * Math.sin(TAU * f * 3.98 * t) * Math.exp(-t * 28));
  } }
};

// drums (frequency argument ignored)
const D = {
  kick: { rel: 0, fn(t) {
    if (t > 0.35) return 0;
    const f = 48 + 70 * Math.exp(-t * 28);
    return Math.sin(TAU * f * t * (1 + 0.0)) * Math.exp(-t * 9) * Math.min(1, t / 0.002);
  } },
  brush: { rel: 0, fn(t, f, dur, st) {
    if (t > 0.3) return 0;
    st.r = st.r || rng(st.seed + 99);
    st.lp = st.lp || 0;
    const n = st.r() * 2 - 1;
    st.lp += (n - st.lp) * 0.35;
    return (st.lp * 0.8 + 0.25 * Math.sin(TAU * 190 * t) * Math.exp(-t * 30)) * Math.exp(-t * 14);
  } },
  shaker: { rel: 0, fn(t, f, dur, st) {
    if (t > 0.09) return 0;
    st.r = st.r || rng(st.seed + 7);
    st.hp = st.hp || 0; st.prev = st.prev || 0;
    const n = st.r() * 2 - 1;
    const hp = n - st.prev + 0.6 * st.hp; // crude high-pass
    st.prev = n; st.hp = hp;
    return hp * Math.min(1, t / 0.006) * Math.exp(-t * 55);
  } }
};

// ------------------------------------------------------------------ effects
// Freeverb-style stereo reverb
function reverb(inL, inR, room, damp, passes) {
  const combs = [1116, 1188, 1277, 1356, 1422, 1491, 1557, 1617];
  const aps = [556, 441, 341, 225];
  const mk = (sp) => ({
    c: combs.map((d) => ({ b: new Float32Array(d + sp), i: 0, s: 0 })),
    a: aps.map((d) => ({ b: new Float32Array(d + sp), i: 0 }))
  });
  const chans = [mk(0), mk(23)];
  const n = inL.length;
  const outL = new Float32Array(n), outR = new Float32Array(n);
  for (let p = 0; p < passes; p++) {
    for (let i = 0; i < n; i++) {
      for (let ch = 0; ch < 2; ch++) {
        const x = (ch ? inR[i] : inL[i]) * 0.015;
        const C = chans[ch];
        let y = 0;
        for (const c of C.c) {
          const o = c.b[c.i];
          c.s = o * (1 - damp) + c.s * damp;
          c.b[c.i] = x + c.s * room;
          c.i = (c.i + 1) % c.b.length;
          y += o;
        }
        for (const a of C.a) {
          const o = a.b[a.i];
          a.b[a.i] = y + o * 0.5;
          a.i = (a.i + 1) % a.b.length;
          y = o - y;
        }
        if (p === passes - 1) (ch ? outR : outL)[i] = y;
      }
    }
  }
  return [outL, outR];
}

// one-pole low-pass for smoothing highs
function lowpass(buf, hz) {
  const a = Math.exp((-TAU * hz) / SR);
  let y = 0;
  for (let i = 0; i < buf.length; i++) { y = buf[i] * (1 - a) + y * a; buf[i] = y; }
  return buf;
}

function mixdown(bus, opts) {
  opts = opts || {};
  const passes = bus.wrap ? 2 : 1;
  const [rL, rR] = reverb(bus.sL, bus.sR, opts.room || 0.86, opts.damp || 0.35, passes);
  const L = new Float32Array(bus.n), R = new Float32Array(bus.n);
  const wet = opts.wet == null ? 1 : opts.wet;
  for (let i = 0; i < bus.n; i++) { L[i] = bus.L[i] + rL[i] * wet; R[i] = bus.R[i] + rR[i] * wet; }
  if (opts.lp) { lowpass(L, opts.lp); lowpass(R, opts.lp); }
  const out = normalize([L, R], opts.peak || 0.7);
  if (opts.rmsDb) {
    let sum = 0;
    for (let i = 0; i < bus.n; i++) sum += (out[0][i] ** 2 + out[1][i] ** 2) / 2;
    const rms = Math.sqrt(sum / bus.n);
    const g = Math.min(1, Math.pow(10, opts.rmsDb / 20) / rms);
    for (const c of out) for (let i = 0; i < c.length; i++) c[i] *= g;
  }
  return out;
}

function normalize(chs, peak) {
  let m = 0;
  for (const c of chs) for (let i = 0; i < c.length; i++) m = Math.max(m, Math.abs(c[i]));
  const g = m > 0 ? peak / m : 1;
  for (const c of chs) for (let i = 0; i < c.length; i++) c[i] = Math.tanh(c[i] * g * 1.05) / Math.tanh(1.05);
  return chs;
}

function writeWav(file, chs) {
  const n = chs[0].length, nc = chs.length;
  const buf = Buffer.alloc(44 + n * nc * 2);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + n * nc * 2, 4); buf.write('WAVE', 8);
  buf.write('fmt ', 12); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(nc, 22);
  buf.writeUInt32LE(SR, 24); buf.writeUInt32LE(SR * nc * 2, 28); buf.writeUInt16LE(nc * 2, 32); buf.writeUInt16LE(16, 34);
  buf.write('data', 36); buf.writeUInt32LE(n * nc * 2, 40);
  let o = 44;
  for (let i = 0; i < n; i++) for (let c = 0; c < nc; c++) {
    buf.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(chs[c][i] * 32767))), o); o += 2;
  }
  fs.writeFileSync(file, buf);
}

// ------------------------------------------------------------------ melody generator
function makeMelody(r, chords, bars, beat, scale, opts) {
  // returns [{t, dur, m, vol}] in 2-bar call/response phrases on an 8th-note grid
  const notes = [];
  let last = scale[Math.floor(scale.length / 2)];
  for (let b = 0; b < bars; b += 2) {
    if (opts.skip && opts.skip(b)) continue;
    const answer = (b / 2) % 2 === 1;
    const slots = [];
    for (let s = 0; s < 16; s++) if (r() < (s % 2 ? 0.22 : 0.42)) slots.push(s);
    if (slots.length < 3) slots.push(0, 6, 10);
    slots.sort((a, c) => a - c);
    const uniq = [...new Set(slots)].slice(0, opts.maxNotes || 6);
    uniq.forEach((s, k) => {
      const chord = chords[(b + (s >= 8 ? 1 : 0)) % chords.length];
      const tones = chord.tones;
      // step toward a nearby scale tone, favour chord tones
      let cands = scale.filter((m) => Math.abs(m - last) <= 5);
      if (!cands.length) cands = scale;
      cands.sort((a, c) => {
        const sa = (tones.includes(a % 12) ? -2 : 0) + Math.abs(a - last) * 0.5 + r() * 2;
        const sc = (tones.includes(c % 12) ? -2 : 0) + Math.abs(c - last) * 0.5 + r() * 2;
        return sa - sc;
      });
      let m = cands[0];
      if (k === uniq.length - 1 && answer) {
        // end the answer phrase on a chord tone
        const ct = scale.filter((x) => tones.includes(x % 12));
        ct.sort((a, c) => Math.abs(a - last) - Math.abs(c - last));
        m = ct[0] || m;
      }
      last = m;
      const t = (b * 4 + s * 0.5) * beat + (r() - 0.5) * 0.012;
      const nextS = uniq[k + 1] != null ? uniq[k + 1] : 16;
      notes.push({ t, dur: Math.max(0.5, (nextS - s) * 0.5) * beat, m, vol: 0.75 + r() * 0.25 });
    });
  }
  return notes;
}

// ------------------------------------------------------------------ music: gameplay loop
function bgmGame() {
  const bpm = 88, beat = 60 / bpm, bar = beat * 4, bars = 32;
  const bus = new Bus(bars * bar, true);
  const r = rng(2026);
  const A = [
    { v: [55, 59, 62, 66], root: 43, tones: [7, 11, 2, 6] }, // Gmaj7
    { v: [54, 57, 61, 64], root: 42, tones: [6, 9, 1, 4] }, // F#m7
    { v: [52, 55, 59, 62, 66], root: 40, tones: [4, 7, 11, 2] }, // Em9
    { v: [57, 61, 64, 67], root: 45, tones: [9, 1, 4, 7] } // A7
  ];
  const B = [
    { v: [59, 62, 66, 69], root: 47, tones: [11, 2, 6, 9] }, // Bm7
    { v: [55, 59, 62, 66], root: 43, tones: [7, 11, 2, 6] }, // Gmaj7
    { v: [52, 55, 59, 62], root: 40, tones: [4, 7, 11, 2] }, // Em7
    { v: [57, 61, 66, 67], root: 45, tones: [9, 1, 6, 7] } // A13
  ];
  const chordAt = (b) => (b >= 16 && b < 24 ? B : A)[b % 4];
  const scale = [69, 71, 74, 76, 78, 81, 83, 86]; // D major pentatonic

  for (let b = 0; b < bars; b++) {
    const t = b * bar;
    const ch = chordAt(b);
    const sec = b < 8 ? 0 : b < 16 ? 1 : b < 24 ? 2 : 3;
    // electric piano comp: long hit on 1, short push on the "and" of 2
    ch.v.forEach((m, k) => {
      play(bus, t + k * 0.012, beat * 1.8, m, 0.075, -0.25 + k * 0.15, V.epiano, 0.35);
      play(bus, t + beat * 2.5 + k * 0.01, beat * 0.9, m, 0.05, -0.2 + k * 0.12, V.epiano, 0.35);
    });
    // pad bed in intro and outro
    if (sec === 0 || sec === 3) ch.v.slice(0, 3).forEach((m, k) => play(bus, t, bar * 0.98, m + 12, 0.025, -0.4 + k * 0.4, V.pad, 0.6));
    // bass
    if (sec >= 1) {
      play(bus, t, beat * 1.4, ch.root, 0.22, 0, V.bass, 0.05);
      play(bus, t + beat * 2.5, beat * 0.4, ch.root, 0.16, 0, V.bass, 0.05);
      play(bus, t + beat * 3, beat * 0.9, ch.root + 7, 0.16, 0, V.bass, 0.05);
    }
    // drums
    const drums = sec === 1 || sec === 2 || (sec === 3 && b < 28);
    if (drums) {
      play(bus, t, 0.35, 36, 0.32, 0, D.kick, 0.02);
      play(bus, t + beat * 2.5, 0.35, 36, 0.22, 0, D.kick, 0.02);
      play(bus, t + beat, 0.3, 38, 0.1, 0.1, D.brush, 0.2);
      play(bus, t + beat * 3, 0.3, 38, 0.1, 0.1, D.brush, 0.2);
    }
    // swung shaker
    for (let e = 0; e < 8; e++) {
      const swing = e % 2 ? beat * 0.08 : 0;
      const vol = (e % 2 ? 0.028 : 0.04) * (sec === 0 ? 0.6 : 1);
      play(bus, t + e * beat * 0.5 + swing, 0.09, 80, vol, 0.35, D.shaker, 0.1);
    }
  }
  // kalimba melody in sections 1-3
  makeMelody(r, [...Array(bars)].map((_, b) => chordAt(b)), bars, beat, scale, {
    skip: (b) => b < 8 || (b >= 24 && b % 4 === 2),
    maxNotes: 6
  }).forEach((n) => play(bus, n.t, n.dur, n.m, 0.11 * n.vol, (r() - 0.5) * 0.5, V.kalimba, 0.4));
  // sparse bell counter-melody in the B section
  for (let b = 16; b < 24; b += 2) {
    const ch = chordAt(b);
    play(bus, b * bar + beat * 1.5, beat * 2, ch.v[ch.v.length - 1] + 24, 0.035, 0.5, V.bell, 0.6);
  }
  return mixdown(bus, { room: 0.84, damp: 0.4, wet: 0.9, lp: 9000, peak: 0.62, rmsDb: -19 });
}

// ------------------------------------------------------------------ music: home / map loop
function bgmMenu() {
  const bpm = 72, beat = 60 / bpm, bar = beat * 4, bars = 24;
  const bus = new Bus(bars * bar, true);
  const r = rng(707);
  const C = [
    { v: [53, 57, 60, 64, 67], root: 41, tones: [5, 9, 0, 4, 7] }, // Fmaj9
    { v: [57, 60, 64, 67], root: 45, tones: [9, 0, 4, 7] }, // Am7
    { v: [50, 53, 57, 60, 64], root: 38, tones: [2, 5, 9, 0, 4] }, // Dm9
    { v: [58, 62, 65, 69], root: 46, tones: [10, 2, 5, 9] }, // Bbmaj7
    { v: [55, 58, 62, 65, 69], root: 43, tones: [7, 10, 2, 5, 9] }, // Gm9
    { v: [60, 65, 67, 69], root: 48, tones: [0, 5, 7, 9] }, // C6sus
    { v: [53, 57, 60, 64, 67], root: 41, tones: [5, 9, 0, 4, 7] }, // Fmaj9
    { v: [58, 62, 65, 69], root: 46, tones: [10, 2, 5, 9] } // Bbmaj7
  ];
  const scale = [72, 74, 77, 79, 81, 84, 86]; // F major pentatonic (C D F G A)
  for (let b = 0; b < bars; b++) {
    const t = b * bar;
    const ch = C[b % 8];
    // pad
    ch.v.forEach((m, k) => play(bus, t, bar * 1.02, m, 0.028, -0.5 + k * 0.25, V.pad, 0.7));
    // electric piano broken-chord arpeggio
    const arp = ch.v.concat([ch.v[1] + 12, ch.v[2] + 12, ch.v[0] + 12]);
    for (let e = 0; e < 8; e++) {
      const m = arp[[0, 2, 1, 3, 4, 3, 2, 5][e] % arp.length];
      play(bus, t + e * beat * 0.5 + (e % 2 ? beat * 0.06 : 0), beat * 0.9, m, 0.05 * (e === 0 ? 1.2 : 0.85), -0.3 + (e % 4) * 0.2, V.epiano, 0.45);
    }
    // long soft bass
    play(bus, t, bar * 0.95, ch.root, 0.14, 0, V.bass, 0.08);
    // shaker in the middle section
    if (b >= 8 && b < 20) for (let e = 0; e < 8; e++) play(bus, t + e * beat * 0.5 + (e % 2 ? beat * 0.1 : 0), 0.09, 80, e % 2 ? 0.018 : 0.026, 0.4, D.shaker, 0.15);
    // occasional bell sparkle
    if (b % 4 === 3) play(bus, t + beat * 2, beat * 2, ch.v[ch.v.length - 1] + 24, 0.03, -0.5, V.bell, 0.7);
  }
  makeMelody(r, [...Array(bars)].map((_, b) => C[b % 8]), bars, beat, scale, {
    skip: (b) => b < 4 || b >= 22 || b % 8 === 6,
    maxNotes: 5
  }).forEach((n) => play(bus, n.t, n.dur, n.m, 0.1 * n.vol, (r() - 0.5) * 0.6, V.kalimba, 0.5));
  return mixdown(bus, { room: 0.88, damp: 0.35, wet: 1.0, lp: 8500, peak: 0.6, rmsDb: -19 });
}

// ------------------------------------------------------------------ jingles
function jingleWin() {
  const bus = new Bus(3.4, false);
  const arp = [72, 76, 79, 84, 88];
  arp.forEach((m, k) => play(bus, 0.02 + k * 0.085, 0.6, m, 0.22 - k * 0.02, -0.4 + k * 0.2, V.kalimba, 0.45));
  [60, 64, 67, 71, 74].forEach((m, k) => play(bus, 0.42 + k * 0.015, 1.6, m, 0.09, -0.3 + k * 0.15, V.epiano, 0.5));
  [48, 55].forEach((m) => play(bus, 0.42, 1.6, m, 0.1, 0, V.bass, 0.1));
  [60, 64, 67].forEach((m, k) => play(bus, 0.3, 1.8, m + 12, 0.035, -0.5 + k * 0.5, V.pad, 0.7));
  play(bus, 0.62, 1.2, 91, 0.06, 0.5, V.bell, 0.8);
  play(bus, 0.78, 1.2, 96, 0.05, -0.5, V.bell, 0.8);
  for (let e = 0; e < 6; e++) play(bus, 0.42 + e * 0.07, 0.09, 80, 0.02, 0.3, D.shaker, 0.3);
  return mixdown(bus, { room: 0.86, damp: 0.3, wet: 1.0, lp: 10000, peak: 0.72 });
}

function jingleFail() {
  const bus = new Bus(2.6, false);
  [67, 64, 62, 60].forEach((m, k) => play(bus, 0.02 + k * 0.24, k === 3 ? 1.0 : 0.3, m, 0.11, -0.2 + k * 0.12, V.epiano, 0.45));
  [57, 60, 64, 67].forEach((m, k) => play(bus, 0.1, 1.9, m, 0.03, -0.4 + k * 0.25, V.pad, 0.7));
  play(bus, 0.75, 1.2, 45, 0.12, 0, V.bass, 0.1);
  play(bus, 0.76, 1.3, 81, 0.05, 0.4, V.kalimba, 0.5);
  return mixdown(bus, { room: 0.84, damp: 0.5, wet: 0.9, lp: 6000, peak: 0.6 });
}

// ------------------------------------------------------------------ sound effects (mono)
function sfx(seconds, peak, wet, render) {
  const bus = new Bus(seconds, false);
  render(bus);
  const [L, R] = mixdown(bus, { room: 0.7, damp: 0.5, wet: wet, peak, lp: 7000 });
  const m = new Float32Array(L.length);
  for (let i = 0; i < m.length; i++) m[i] = (L[i] + R[i]) * 0.5;
  // short fade-out so nothing clicks
  const fade = Math.min(m.length, Math.round(0.02 * SR));
  for (let i = 0; i < fade; i++) m[m.length - 1 - i] *= i / fade;
  return [m];
}

// raw sample voice from a function of time
const raw = (fn, rel) => ({ rel: rel || 0, fn });
function noiseVoice(seed, fn) {
  return raw((t, f, dur, st) => {
    st.r = st.r || rng(seed);
    return fn(t, st.r() * 2 - 1, st);
  });
}

const SFX = {
  // rope starts sliding: soft "thup" with a little upward glide
  tap: () => sfx(0.25, 0.5, 0.15, (b) => {
    play(b, 0, 0.2, 1, 1, 0, raw((t) => {
      const f = 260 + 260 * (1 - Math.exp(-t * 40));
      return Math.sin(TAU * f * t) * Math.exp(-t * 28) * Math.min(1, t / 0.003);
    }), 0.1);
    play(b, 0, 0.15, 1, 0.25, 0, noiseVoice(11, (t, n, st) => {
      st.lp = (st.lp || 0) + (n - (st.lp || 0)) * 0.12;
      return st.lp * Math.exp(-t * 30);
    }), 0.05);
  }),
  // blocked: muffled wooden knock
  bonk: () => sfx(0.3, 0.55, 0.1, (b) => {
    play(b, 0, 0.25, 1, 1, 0, raw((t) => {
      const f = 170 * (1 - 0.15 * (1 - Math.exp(-t * 30)));
      return (Math.sin(TAU * f * t) + 0.35 * Math.sin(TAU * f * 2.7 * t) * Math.exp(-t * 40)) * Math.exp(-t * 22) * Math.min(1, t / 0.002);
    }), 0.05);
  }),
  // rope wound onto a holder spool: rising notes per slot (A, B, D in D major)
  place1: () => sfx(1.0, 0.45, 0.3, (b) => play(b, 0, 0.4, 81, 1, 0, V.kalimba, 0.35)),
  place2: () => sfx(1.0, 0.45, 0.3, (b) => play(b, 0, 0.4, 83, 1, 0, V.kalimba, 0.35)),
  place3: () => sfx(1.0, 0.45, 0.3, (b) => play(b, 0, 0.4, 86, 1, 0, V.kalimba, 0.35)),
  // parked on a dock pin: lower, woody
  dock: () => sfx(0.7, 0.4, 0.2, (b) => play(b, 0, 0.3, 69, 1, 0, V.marimba, 0.3)),
  // holder complete: sparkly arpeggio
  boxClear: () => sfx(1.6, 0.55, 0.45, (b) => {
    [86, 90, 93, 98].forEach((m, k) => play(b, k * 0.06, 0.4, m, 0.9 - k * 0.12, 0, V.kalimba, 0.4));
    play(b, 0.2, 0.8, 98, 0.22, 0, V.bell, 0.6);
  }),
  combo: () => sfx(1.8, 0.58, 0.5, (b) => {
    [86, 90, 93, 98, 102].forEach((m, k) => play(b, k * 0.05, 0.4, m, 0.9 - k * 0.1, 0, V.kalimba, 0.4));
    play(b, 0.25, 1.0, 101, 0.26, 0, V.bell, 0.6);
  }),
  // win screen stars: rising bell steps
  star1: () => sfx(1.4, 0.5, 0.5, (b) => { play(b, 0, 0.5, 88, 0.8, 0, V.bell, 0.5); play(b, 0, 0.5, 76, 0.4, 0, V.kalimba, 0.4); }),
  star2: () => sfx(1.4, 0.52, 0.5, (b) => { play(b, 0, 0.5, 91, 0.8, 0, V.bell, 0.5); play(b, 0, 0.5, 79, 0.4, 0, V.kalimba, 0.4); }),
  star3: () => sfx(1.6, 0.56, 0.55, (b) => { play(b, 0, 0.6, 96, 0.8, 0, V.bell, 0.5); play(b, 0, 0.6, 84, 0.45, 0, V.kalimba, 0.4); play(b, 0.08, 0.5, 96, 0.25, 0, V.bell, 0.6); }),
  // coin: tiny double ting
  coin: () => sfx(0.6, 0.32, 0.3, (b) => { play(b, 0, 0.15, 91, 0.7, 0, V.bell, 0.3); play(b, 0.06, 0.25, 96, 0.8, 0, V.bell, 0.3); }),
  // UI
  button: () => sfx(0.15, 0.32, 0.05, (b) => play(b, 0, 0.08, 1, 1, 0, raw((t) => {
    const f = 520 + 380 * Math.exp(-t * 60);
    return Math.sin(TAU * f * t) * Math.exp(-t * 55) * Math.min(1, t / 0.0015);
  }), 0.02)),
  toggle: () => sfx(0.25, 0.3, 0.1, (b) => { play(b, 0, 0.08, 84, 0.8, 0, V.marimba, 0.1); play(b, 0.05, 0.1, 91, 0.7, 0, V.marimba, 0.1); }),
  tick: () => sfx(0.08, 0.16, 0, (b) => play(b, 0, 0.03, 1, 1, 0, raw((t) => Math.sin(TAU * 1900 * t) * Math.exp(-t * 160)), 0)),
  // soft upward swoosh + chime for popups
  popup: () => sfx(0.9, 0.4, 0.4, (b) => {
    play(b, 0, 0.35, 1, 0.6, 0, noiseVoice(5, (t, n, st) => {
      const fc = 400 + 2400 * Math.min(1, t / 0.3);
      const a = Math.exp((-TAU * fc) / SR);
      st.y = (st.y || 0) * a + n * (1 - a);
      st.z = (st.z || 0) * 0.995 + st.y * 0.005;
      return (st.y - st.z) * Math.sin(Math.PI * Math.min(1, t / 0.32));
    }), 0.05);
    play(b, 0.22, 0.4, 93, 0.35, 0, V.bell, 0.5);
  }),
  // scene transition swoosh
  whoosh: () => sfx(0.8, 0.32, 0.25, (b) => play(b, 0, 0.6, 1, 1, 0, noiseVoice(21, (t, n, st) => {
    const k = Math.min(1, t / 0.6);
    const fc = 300 + 1800 * Math.sin(Math.PI * k);
    const a = Math.exp((-TAU * fc) / SR);
    st.y = (st.y || 0) * a + n * (1 - a);
    st.z = (st.z || 0) * 0.99 + st.y * 0.01;
    return (st.y - st.z) * Math.sin(Math.PI * k) * 1.4;
  }), 0.05)),
  // scissors booster
  snip: () => sfx(0.5, 0.45, 0.2, (b) => {
    for (const t0 of [0, 0.09]) play(b, t0, 0.05, 1, 0.8, 0, noiseVoice(31 + t0 * 100, (t, n, st) => {
      st.p = st.p || 0;
      const hp = n - st.p; st.p = n;
      return hp * Math.exp(-t * 90);
    }), 0.02);
    play(b, 0.1, 0.3, 98, 0.25, 0, V.bell, 0.4);
  }),
  // magical shimmer (mystery reveal, "well done")
  sparkle: () => sfx(1.4, 0.4, 0.6, (b) => {
    [81, 83, 86, 88, 90, 93, 95, 98].forEach((m, k) => play(b, k * 0.045, 0.3, m, 0.5 - k * 0.03, 0, V.bell, 0.6));
  })
};

// ------------------------------------------------------------------ main
const out = path.resolve(process.argv[2] || path.join(__dirname, '..', 'assets', 'Audio', 'AB'));
fs.mkdirSync(out, { recursive: true });
const t0 = Date.now();
const jobs = [
  ['bgm_game', bgmGame],
  ['bgm_menu', bgmMenu],
  ['jingle_win', jingleWin],
  ['jingle_fail', jingleFail],
  ...Object.entries(SFX).map(([k, fn]) => ['sfx_' + k, fn])
];
for (const [name, fn] of jobs) {
  const t = Date.now();
  const chs = fn();
  writeWav(path.join(out, name + '.wav'), chs);
  console.log(name.padEnd(14), (chs[0].length / SR).toFixed(2) + 's', chs.length === 2 ? 'stereo' : 'mono', (Date.now() - t) + 'ms');
}
console.log('done in', ((Date.now() - t0) / 1000).toFixed(1) + 's ->', out);
