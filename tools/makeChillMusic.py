#!/usr/bin/env python3
"""
Arrow Box - "Thread & Tea": a calm, smooth lo-fi gameplay loop.

    python tools/makeChillMusic.py [out.wav]     (default: assets/Audio/AB/bgm_game.wav)

Pure numpy offline synth (no samples): stereo-tremolo electric piano, warm pad, round bass,
soft laid-back boom-bap drums, kalimba/bell melody, vinyl hiss + crackle, tape wow.
70 BPM, 32 bars = 109.714 s. Everything is rendered on a circular buffer (notes, reverb
convolution, EQ and wow all wrap), so the file loops with no seam.

Encode afterwards to AAC .m4a (see tools/encodeAac.ps1 on Windows, or afconvert on macOS)
and keep MUSIC.game.loop in assets/js/audioEngine.js = (32 * 4 * 60) / 70.
"""
import os
import sys
import wave

import numpy as np

SR = 44100
TAU = 2 * np.pi
BPM = 70
BEAT = 60.0 / BPM
BAR = BEAT * 4
BARS = 32
N = int(round(BARS * BAR * SR))  # 4838400 samples, exact
SWING = BEAT * 0.075             # off-beat 8ths land late -> lazy swing
rng = np.random.default_rng(1707)


def mtof(m):
    return 440.0 * 2 ** ((m - 69) / 12.0)


# --------------------------------------------------------------- buses (circular)
keys = np.zeros((2, N))   # e-piano + pad (gets gentle kick ducking)
main = np.zeros((2, N))   # everything else, dry
send = np.zeros((2, N))   # reverb send


def wrap_add(buf, s0, sig):
    """add a (2, L) signal into a circular (2, N) buffer starting at sample s0"""
    s0 %= N
    L = sig.shape[1]
    pos = 0
    while pos < L:
        take = min(L - pos, N - s0)
        buf[:, s0:s0 + take] += sig[:, pos:pos + take]
        pos += take
        s0 = 0


def place(sig, t0, vol, pan, bus, rev):
    """pan a mono signal, add to bus + reverb send; t0 in seconds"""
    a = (pan + 1) * np.pi / 4
    st = np.vstack([sig * np.cos(a) * vol, sig * np.sin(a) * vol])
    s0 = int(round(t0 * SR))
    wrap_add(bus, s0, st)
    if rev > 0:
        wrap_add(send, s0, st * rev)


def tarr(seconds):
    return np.arange(int(seconds * SR)) / SR


def rel_env(t, dur, rate):
    return np.where(t < dur, 1.0, np.exp(-(t - dur) * rate))


# --------------------------------------------------------------- voices (mono)
def epiano(f, dur, t0):
    """Rhodes-ish: soft FM tine over a warm body; stereo tremolo is applied by the caller"""
    t = tarr(dur + 0.9)
    att = np.minimum(1, t / 0.005)
    idx = 0.9 * np.exp(-t * 3.2) + 0.12
    body = np.sin(TAU * f * t + idx * np.sin(TAU * f * t))
    body += 0.35 * np.sin(TAU * f * 1.0025 * t)          # slight chorus warmth
    tine = 0.07 * np.sin(TAU * f * 7.0 * t) * np.exp(-t * 22)
    return att * (body + tine) * np.exp(-t * 0.75) * rel_env(t, dur, 5.0)


def pad(f, dur):
    t = tarr(dur + 2.2)
    att = np.minimum(1, t / 1.6)
    v = np.zeros_like(t)
    for d in (0.997, 1.0, 1.003):
        ff = f * d
        ph = rng.random() * TAU
        v += np.sin(TAU * ff * t + ph) + 0.28 * np.sin(TAU * 2 * ff * t + ph) + 0.08 * np.sin(TAU * 3 * ff * t)
    return v / 3 * att * rel_env(t, dur, 1.4)


def bass(f, dur):
    t = tarr(dur + 0.25)
    att = np.minimum(1, t / 0.012)
    v = np.sin(TAU * f * t) + 0.22 * np.sin(TAU * 2 * f * t) * np.exp(-t * 5)
    return np.tanh(1.3 * v) * att * rel_env(t, dur, 18) * (0.75 + 0.25 * np.exp(-t * 3))


def kalimba(f, dur):
    t = tarr(dur + 1.8)
    att = np.minimum(1, t / 0.003)
    return att * (np.sin(TAU * f * t) * np.exp(-t * 2.6)
                  + 0.18 * np.sin(TAU * f * 5.4 * t) * np.exp(-t * 30)
                  + 0.08 * np.sin(TAU * f * 2 * t) * np.exp(-t * 6))


def bell(f, dur):
    t = tarr(dur + 2.5)
    att = np.minimum(1, t / 0.004)
    idx = 0.6 * np.exp(-t * 6)
    return att * np.sin(TAU * f * t + idx * np.sin(TAU * f * 2 * t)) * np.exp(-t * 1.8)


def band_noise(seconds, lo, hi, seed):
    """white noise band-limited in the frequency domain"""
    r = np.random.default_rng(seed)
    n = int(seconds * SR)
    X = np.fft.rfft(r.standard_normal(n))
    fr = np.fft.rfftfreq(n, 1 / SR)
    X *= 1 / np.sqrt(1 + (lo / np.maximum(fr, 1)) ** 4) / np.sqrt(1 + (fr / hi) ** 4)
    y = np.fft.irfft(X, n)
    return y / (np.abs(y).max() + 1e-9)


# drum one-shots (pre-rendered, a few variants for life)
def make_kick():
    t = tarr(0.45)
    f = 46 + 62 * np.exp(-t * 26)
    ph = TAU * np.cumsum(f) / SR
    return np.sin(ph) * np.exp(-t * 7.5) * np.minimum(1, t / 0.003)


def make_snare(seed):
    t = tarr(0.4)
    nz = band_noise(0.4, 900, 4500, seed)
    body = np.sin(TAU * 185 * t) * np.exp(-t * 28)
    return (0.75 * nz * np.exp(-t * 16) + 0.45 * body) * np.minimum(1, t / 0.002)


def make_hat(seed, decay):
    t = tarr(0.12)
    nz = band_noise(0.12, 6000, 11000, seed)
    return nz * np.exp(-t * decay) * np.minimum(1, t / 0.001)


KICK = make_kick()
SNARES = [make_snare(s) for s in (3, 4, 5)]
HATS = [make_hat(s, d) for s, d in ((11, 70), (12, 60), (13, 85))]


def hit(sample, t0, vol, pan, rev, bus=main):
    place(sample, t0, vol, pan, bus, rev)


# --------------------------------------------------------------- harmony (D major, IV-iii-ii-V)
# (start beat in bar, length in beats, voicing, bass root)
PROG = [
    [(0, 4, [59, 62, 66, 69], 43)],                              # Gmaj9
    [(0, 4, [57, 61, 64, 66], 42)],                              # F#m7(11)
    [(0, 4, [55, 59, 62, 66], 40)],                              # Em9
    [(0, 4, [55, 59, 61, 66], 45)],                              # A13
    [(0, 4, [59, 62, 66, 69], 43)],                              # Gmaj9
    [(0, 4, [57, 61, 62, 66], 47)],                              # Bm9
    [(0, 4, [55, 59, 62, 66], 40)],                              # Em9
    [(0, 2, [55, 57, 62, 64], 45), (2, 2, [55, 61, 64, 67], 45)]  # Asus -> A7
]


def swung(b):
    """beat position -> seconds offset in bar, swinging off-beat 8ths"""
    frac = b % 1
    return b * BEAT + (SWING if abs(frac - 0.5) < 1e-6 else 0)


def human():
    return (rng.random() - 0.5) * 0.014


# melody phrases: (midi, beat-in-phrase (0..32), beats)
def phrase(bars):
    out = []
    for bi, notes in enumerate(bars):
        for m, b, d in notes:
            out.append((m, bi * 4 + b, d))
    return out


MEL_A = phrase([
    [(78, 1.0, 1.0), (81, 2.0, 0.5), (83, 2.5, 1.5)],
    [(81, 0.5, 1.0), (78, 1.5, 0.5), (76, 2.0, 2.0)],
    [(74, 0.5, 0.5), (76, 1.0, 0.5), (78, 1.5, 1.5), (83, 3.0, 1.0)],
    [(81, 0.0, 3.5)],
    [(78, 1.0, 0.5), (81, 1.5, 0.5), (86, 2.0, 1.0), (83, 3.0, 1.0)],
    [(81, 0.0, 1.5), (78, 1.5, 0.5), (81, 2.0, 1.0), (78, 3.0, 1.0)],
    [(76, 0.5, 1.0), (78, 1.5, 0.5), (74, 2.0, 2.0)],
    [(73, 1.0, 1.0), (76, 2.0, 2.0)],
])
MEL_B = phrase([
    [(83, 0.5, 0.5), (81, 1.0, 0.5), (78, 1.5, 1.5), (81, 3.0, 0.5), (83, 3.5, 0.5)],
    [(86, 0.0, 1.5), (83, 1.5, 0.5), (81, 2.0, 2.0)],
    [(78, 1.0, 0.5), (76, 1.5, 0.5), (74, 2.0, 1.0), (76, 3.0, 1.0)],
    [(78, 0.0, 1.0), (76, 1.0, 0.5), (73, 1.5, 2.5)],
    [(74, 0.5, 0.5), (78, 1.0, 0.5), (81, 1.5, 1.0), (86, 2.5, 1.5)],
    [(85, 0.0, 1.0), (83, 1.0, 1.0), (81, 2.0, 2.0)],
    [(79, 0.5, 0.5), (78, 1.0, 1.0), (76, 2.0, 1.0), (74, 3.0, 1.0)],
    [(76, 0.0, 2.0), (73, 2.0, 1.0), (74, 3.0, 1.0)],
])


def render():
    kick_times = []
    for bar in range(BARS):
        t = bar * BAR
        chords = PROG[bar % 8]
        # ---- section intensity (smooth both ways so the loop wraps calmly)
        hats_on = bar >= 2 and bar < 30
        hat_vol = 0.5 if bar < 4 or bar >= 28 else 1.0
        kick_on = 4 <= bar < 30
        snare_on = 4 <= bar < 29
        bass_on = 4 <= bar < 31

        # ---- electric piano: rolled chord, lazy push on the "and" of 2 every other bar
        for (b0, bl, v, root) in chords:
            ct = t + b0 * BEAT + human()
            for k, m in enumerate(v):
                sig = epiano(mtof(m), bl * BEAT * 0.92, ct)
                place(sig, ct + k * 0.018, 0.085 * (0.9 + 0.2 * rng.random()), -0.35 + k * 0.23, keys, 0.45)
            if bl == 4 and bar % 2 == 1:
                pt = t + swung(2.5) + human()
                for k, m in enumerate(v[1:]):
                    place(epiano(mtof(m), BEAT * 1.1, pt), pt + k * 0.012, 0.042, -0.2 + k * 0.2, keys, 0.5)
            # warm pad bed, an octave up, very soft
            for k, m in enumerate(v[:3]):
                place(pad(mtof(m + 12), bl * BEAT), t + b0 * BEAT, 0.018, -0.6 + k * 0.6, keys, 0.7)

        # ---- bass
        if bass_on:
            for (b0, bl, v, root) in chords:
                nxt = PROG[(bar + 1) % 8][0][3]
                f = mtof(root)
                if bl == 4:
                    place(bass(f, BEAT * 1.5), t + human(), 0.2, 0, main, 0.04)
                    place(bass(f, BEAT * 0.35), t + swung(1.5), 0.11, 0, main, 0.04)
                    place(bass(mtof(root + 7), BEAT * 0.8), t + swung(2.5), 0.15, 0, main, 0.04)
                    appr = nxt + (2 if nxt < root else -2) if nxt != root else root + 12
                    place(bass(mtof(appr), BEAT * 0.4), t + swung(3.5), 0.11, 0, main, 0.04)
                else:
                    place(bass(f, bl * BEAT * 0.8), t + b0 * BEAT + human(), 0.18, 0, main, 0.04)

        # ---- drums (laid back: snare slightly late)
        if kick_on:
            pattern = [0, 1.5, 2.5] if bar % 2 == 0 else [0, 2.5, 2.75 + 0.0]
            for b in pattern:
                kt = t + swung(b) + human() * 0.5
                kick_times.append(kt)
                hit(KICK, kt, 0.36 if b == 0 else 0.26, 0, 0.02)
        if snare_on:
            for b in (1, 3):
                hit(SNARES[rng.integers(3)], t + b * BEAT + 0.018 + human() * 0.5, 0.15, 0.08, 0.22)
        if hats_on:
            for e in range(8):
                b = e * 0.5
                v = (0.05 if e % 2 == 0 else 0.032) * hat_vol * (0.85 + 0.3 * rng.random())
                hit(HATS[rng.integers(3)], t + swung(b) + human() * 0.5, v, 0.3, 0.08)
            if bar % 4 == 3 and kick_on:  # little ghost-note flick at the end of each phrase
                hit(HATS[1], t + 3.75 * BEAT + SWING * 0.5, 0.022 * hat_vol, 0.35, 0.08)

    # ---- melody: e-piano lead (bars 8-15), kalimba answer (bars 16-23)
    for (m, b, d) in MEL_A:
        tt = 8 * BAR + swung(b) + human()
        place(epiano(mtof(m), d * BEAT * 0.95, tt), tt, 0.075, 0.12, main, 0.55)
    for (m, b, d) in MEL_B:
        tt = 16 * BAR + swung(b) + human()
        place(kalimba(mtof(m), d * BEAT), tt, 0.08, (rng.random() - 0.5) * 0.5, main, 0.6)
        if rng.random() < 0.25:  # soft echo an octave up
            place(kalimba(mtof(m + 12), d * BEAT), tt + BEAT * 0.75, 0.022, 0.5, main, 0.8)
    # ---- sparse bell counter-line (bars 24-31) and a few sparkles in the intro
    for bar in range(24, 32, 2):
        top = PROG[bar % 8][0][2][-1]
        place(bell(mtof(top + 24), BEAT * 2), bar * BAR + BEAT * 1.5, 0.03, 0.5, main, 0.7)
        place(bell(mtof(top + 19), BEAT * 2), bar * BAR + BEAT * 5.5, 0.022, -0.5, main, 0.7)
    for bar in (1, 5):
        place(bell(mtof(86), BEAT * 2), bar * BAR + BEAT * 2.5, 0.02, -0.4, main, 0.8)

    # ---- stereo tremolo on the keys (Rhodes vibe), loop-synced rate
    tt = np.arange(N) / SR
    cycles = round(3.2 * BARS * BAR)  # ~3.2 Hz, whole number of cycles per loop
    lfo = np.sin(TAU * cycles * tt / (BARS * BAR))
    keys[0] *= 1 + 0.12 * lfo
    keys[1] *= 1 - 0.12 * lfo

    # ---- gentle sidechain-style breathing from the kick
    duck = np.ones(N)
    for kt in kick_times:
        s0 = int(round(kt * SR)) % N
        L = int(0.6 * SR)
        env = 1 - 0.16 * np.exp(-np.arange(L) / SR / 0.16)
        idx = (s0 + np.arange(L)) % N
        duck[idx] = np.minimum(duck[idx], env)
    keys[:] *= duck

    # ---- vinyl: soft hiss + sparse crackle (circular, so seamless)
    hiss = np.vstack([band_noise(BARS * BAR, 1500, 7000, 91), band_noise(BARS * BAR, 1500, 7000, 92)])[:, :N]
    main[:, :hiss.shape[1]] += hiss * 0.0045
    n_clicks = int(BARS * BAR * 5)
    for _ in range(n_clicks):
        s0 = rng.integers(N)
        L = 60
        c = rng.standard_normal(L) * np.exp(-np.arange(L) / 8.0)
        amp = 0.012 * rng.random() ** 3
        pan = rng.random() * 2 - 1
        place(c, s0 / SR, amp, pan, main, 0)

    return tt


def reverb_ir(seconds=3.4, rt_lo=3.0, rt_hi=1.2, seed=77):
    """stereo IR: decorrelated noise with frequency-dependent decay (bright tail dies sooner)"""
    n = int(seconds * SR)
    t = np.arange(n) / SR
    out = []
    for ch in range(2):
        lo = band_noise(seconds, 40, 1200, seed + ch * 10)[:n] * np.exp(-6.9 * t / rt_lo)
        hi = band_noise(seconds, 1200, 9000, seed + 5 + ch * 10)[:n] * np.exp(-6.9 * t / rt_hi)
        ir = lo + 0.6 * hi
        ir *= np.minimum(1, t / 0.03)          # soft onset
        pre = int(0.022 * SR)
        ir = np.concatenate([np.zeros(pre), ir])
        out.append(ir / np.sqrt(np.sum(ir ** 2)))
    return out


def circ_fft_filter(x, gain_fn):
    X = np.fft.rfft(x)
    fr = np.fft.rfftfreq(len(x), 1 / SR)
    return np.fft.irfft(X * gain_fn(fr), len(x))


def main_mix():
    tt = render()
    # ---- reverb: circular FFT convolution (the tail wraps onto the loop start)
    irs = reverb_ir()
    wet = np.zeros((2, N))
    for ch in range(2):
        H = np.fft.rfft(irs[ch], N)
        wet[ch] = np.fft.irfft(np.fft.rfft(send[ch]) * H, N)
    mix = keys + main + wet * 0.55

    # ---- tape wow: tiny loop-synced time wobble (a few cents of drift)
    T = BARS * BAR
    d = 0.0011 * np.sin(TAU * 38 * tt / T) + 0.0004 * np.sin(TAU * 211 * tt / T + 1.3)
    src = (tt + d) * SR
    xp = np.arange(N + 1)
    for ch in range(2):
        y = np.concatenate([mix[ch], mix[ch][:1]])
        mix[ch] = np.interp(src % N, xp, y)

    # ---- warm master EQ: roll off highs (lo-fi), trim sub rumble, tiny low-mid lift
    def eq(fr):
        lp = 1 / np.sqrt(1 + (fr / 6800.0) ** 4)
        hp = 1 / np.sqrt(1 + (32.0 / np.maximum(fr, 1)) ** 4)
        warm = 1 + 0.18 * np.exp(-((np.log2(np.maximum(fr, 1) / 220.0)) ** 2) / 0.8)
        return lp * hp * warm
    for ch in range(2):
        mix[ch] = circ_fft_filter(mix[ch], eq)

    # ---- level: target RMS like the other loops, soft-clip safety
    rms = np.sqrt(np.mean(mix ** 2))
    mix *= 10 ** (-19 / 20) / rms
    peak = np.abs(mix).max()
    if peak > 0.85:
        mix *= 0.85 / peak
    return mix, rms, peak


def write_wav(path, mix):
    pcm = np.clip(np.round(mix.T * 32767), -32767, 32767).astype('<i2')
    with wave.open(path, 'wb') as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(pcm.tobytes())


if __name__ == '__main__':
    here = os.path.dirname(os.path.abspath(__file__))
    out = sys.argv[1] if len(sys.argv) > 1 else os.path.join(here, '..', 'assets', 'Audio', 'AB', 'bgm_game.wav')
    mix, rms, peak = main_mix()
    write_wav(out, mix)
    print('wrote %s  %.3fs  pre-norm rms %.4f  peak(after norm) %.3f' % (out, N / SR, rms, np.abs(mix).max()))
