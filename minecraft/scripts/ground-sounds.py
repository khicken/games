# Builds the gravel and sand clips in public/sounds/block from many short noise grains, over a quiet thud
# taken from the CC0 Kenney footsteps. The plain footsteps were mostly below 400 Hz and sounded solid.
# Needs numpy and ffmpeg: python3 scripts/ground-sounds.py <folder with the Kenney clips> <out folder>
import subprocess, sys
from pathlib import Path
import numpy as np

SR = 44100
SRC, OUT = Path(sys.argv[1]), Path(sys.argv[2])


def load(p):
    r = subprocess.run(["ffmpeg", "-v", "error", "-i", str(p), "-ac", "1", "-ar", str(SR), "-f", "f32le", "-"], capture_output=True, check=True)
    return np.frombuffer(r.stdout, np.float32).astype(float)


def shape(x, gain):
    f = np.fft.rfftfreq(len(x), 1 / SR)
    return np.fft.irfft(np.fft.rfft(x) * gain(f), len(x))


def a_weight(f):
    f2 = f * f
    return 1.2589 * 12194**2 * f2 * f2 / ((f2 + 20.6**2) * np.sqrt((f2 + 107.7**2) * (f2 + 737.9**2)) * (f2 + 12194**2) + 1e-9)


def loudness(x):  # A-weighted RMS of the loudest 100 ms, so bright and dull clips match by ear
    y = shape(x, a_weight) ** 2
    n = min(len(y), SR // 10)
    return np.sqrt(np.convolve(y, np.ones(n) / n, "valid").max())


def grains(rng, dur, bumps, count, lo, hi, ms):
    """count short ringing noise bursts. bumps: (time, spread, weight) of each foot or shovel contact."""
    out = np.zeros(int((dur + 0.05) * SR))
    w = np.array([b[2] for b in bumps])
    for b in rng.choice(len(bumps), count, p=w / w.sum()):
        at = bumps[b][0] + rng.gamma(1.6, bumps[b][1])
        if at > dur:
            continue
        tau = np.exp(rng.uniform(np.log(ms[0]), np.log(ms[1]))) / 1000
        n = int(tau * 6 * SR)
        t = np.arange(n) / SR
        f = np.exp(rng.uniform(np.log(lo), np.log(hi)))
        g = (0.55 * np.sin(2 * np.pi * f * t + rng.uniform(0, 6.28)) + 0.6 * rng.standard_normal(n)) * np.exp(-t / tau)
        g *= min(rng.pareto(2.2) + 0.15, 4) * np.exp(-at / dur * 1.2) * (lo / f) ** 0.35
        i = int(at * SR)
        n = min(n, len(out) - i)
        out[i : i + n] += g[:n]
    return out


KINDS = {
    # name: clips, seconds, contacts, grains, band Hz, grain ms, low cut, high cut, thud level
    "gravel_step": (5, 0.26, [(0.004, 0.018, 1), (0.085, 0.022, 0.8)], 170, (900, 5200), (0.6, 4.5), 450, 7500, 0.5),
    "gravel_break": (5, 0.34, [(0.003, 0.022, 1), (0.07, 0.035, 0.9), (0.16, 0.03, 0.5)], 260, (700, 4800), (0.8, 6), 350, 7000, 0.65),
    "sand_step": (5, 0.24, [(0.012, 0.03, 1), (0.09, 0.025, 0.6)], 900, (2200, 7500), (0.25, 1.1), 900, 9000, 0.18),
    "sand_break": (3, 0.32, [(0.01, 0.04, 1), (0.11, 0.04, 0.7)], 1300, (1800, 7000), (0.3, 1.4), 700, 8500, 0.25),
}
target = np.median([loudness(load(p)) for p in sorted(OUT.glob("stone_step_*.mp3"))])

for k, (name, (clips, dur, bumps, count, band, ms, lc, hc, thud)) in enumerate(KINDS.items()):
    for i in range(clips):
        rng = np.random.default_rng(1000 * k + i)
        jit = [(max(0.002, t * rng.uniform(0.8, 1.2)), s * rng.uniform(0.85, 1.2), w * rng.uniform(0.7, 1.2)) for t, s, w in bumps]
        x = grains(rng, dur, jit, count, *band, ms)
        x = shape(x, lambda f: (f / lc) ** 2 / (1 + (f / lc) ** 2) / (1 + (f / hc) ** 4))
        x /= np.sqrt((x**2).mean())
        low = shape(load(SRC / f"{name}_{i + 1}.mp3"), lambda f: 1 / (1 + (f / 500) ** 4))[: len(x)]
        x[: len(low)] += low / np.sqrt((low**2).mean()) * thud
        x *= np.minimum(1, np.minimum(np.arange(len(x)) / 40, (len(x) - np.arange(len(x))) / (0.04 * SR)))
        x *= target / loudness(x)
        x = 0.89 * np.tanh(x / 0.89)
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(SR), "-ac", "1", "-i", "-", "-b:a", "64k", "-map_metadata", "-1", str(OUT / f"{name}_{i + 1}.mp3")],
                       input=x.astype(np.float32).tobytes(), check=True)
