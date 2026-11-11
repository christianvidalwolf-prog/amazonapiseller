"""Sintetiza la música del vídeo (libre de derechos: generada aquí con numpy). 100 bpm, 84 compases.
uso: python make_music.py musica.wav"""
import sys, wave
import numpy as np

SR = 44100; BPM = 100; BEAT = 60 / BPM; BAR = 4 * BEAT
SCENES = [0, 3, 9, 15, 23, 32, 39, 46, 53, 60, 67, 74, 81, 84]  # compás en que empieza cada escena
BARS = SCENES[-1]; N = int((BARS * BAR + 3.0) * SR)
rng = np.random.default_rng(7)
L = np.zeros(N); R = np.zeros(N); DL = np.zeros(N); DR = np.zeros(N)

def hz(m): return 440.0 * 2 ** ((m - 69) / 12)
def put(buf, at, x, g=1.0):
    i = int(at * SR)
    if i >= N: return
    x = x[: N - i]; buf[i:i + len(x)] += x * g
def t(dur): return np.arange(int(dur * SR)) / SR

# Do – Sol – La m – Fa
CHORDS = [(48, [60, 64, 67]), (43, [59, 62, 67]), (45, [60, 64, 69]), (41, [60, 65, 69])]

def saw(f, dur, harmonics=7, roll=1.25):
    x = t(dur); y = np.zeros_like(x)
    for n in range(1, harmonics + 1): y += np.sin(2 * np.pi * f * n * x) / n ** roll
    return y

def section(bar):
    if bar < 3: return "intro"
    if bar < 15: return "build"
    if 60 <= bar < 67: return "break"
    if bar >= 81: return "outro"
    return "full"

kick_env = np.zeros(N)
x = t(0.32); KICK = np.sin(2 * np.pi * (45 * x + (120 - 45) * 0.045 * (1 - np.exp(-x / 0.045)))) * np.exp(-x / 0.11)
x = t(0.06); HAT = np.diff(rng.standard_normal(len(x) + 1)) * np.exp(-x / 0.014) * 0.5
x = t(0.22); n = rng.standard_normal(len(x)); CLAP = (n - np.convolve(n, np.ones(24) / 24, "same")) * np.exp(-x / 0.06)
x = t(0.5); DUCK = np.exp(-x / 0.16)

for bar in range(BARS):
    sec = section(bar); t0 = bar * BAR
    root, notes = CHORDS[bar % 4]
    # Pad: tres voces desafinadas, entra y sale suave y se solapa con el compás siguiente.
    dur = BAR + 0.9; x = t(dur)
    env = np.minimum(1, x / 0.5) * np.minimum(1, (dur - x) / 0.9)
    for k, m in enumerate(notes):
        for det, pan in ((-0.06, 0.25), (0.07, 0.75)):
            y = saw(hz(m + det), dur, 6, 1.5) * env * 0.055
            put(L, t0, y, 1 - pan); put(R, t0, y, pan)
    if sec == "outro" and bar > 81: continue
    # Bajo
    if sec in ("full", "break", "build") and bar >= 9:
        steps = [0, 1.5, 2.5] if sec != "break" else [0]
        for b in steps:
            d = 0.42 if sec != "break" else BAR; x = t(d)
            y = (np.sin(2 * np.pi * hz(root - 12) * x) + 0.35 * np.sin(2 * np.pi * hz(root) * x)) * np.minimum(1, x / 0.01) * np.exp(-x / (d * 0.6)) * 0.34
            put(L, t0 + b * BEAT, y); put(R, t0 + b * BEAT, y)
    # Arpegio en corcheas con eco estéreo
    if sec != "outro":
        pat = [0, 1, 2, 1, 0, 2, 1, 2] if bar % 2 == 0 else [2, 1, 0, 1, 2, 0, 1, 2]
        vol = {"intro": 0.10, "build": 0.14, "break": 0.16, "full": 0.15}[sec]
        for i, p in enumerate(pat):
            m = notes[p] + (12 if i % 4 != 0 else 0) + (12 if sec == "full" and i in (3, 7) else 0)
            x = t(0.5); y = (np.sin(2 * np.pi * hz(m) * x) + 0.4 * np.sin(4 * np.pi * hz(m) * x) + 0.15 * np.sin(6 * np.pi * hz(m) * x)) * np.exp(-x / 0.13) * np.minimum(1, x / 0.004) * vol
            at = t0 + i * BEAT / 2; a, b2 = (L, R) if i % 2 == 0 else (R, L)
            put(a, at, y, 0.9); put(b2, at, y, 0.45)
            put(b2, at + 0.75 * BEAT, y, 0.32); put(a, at + 1.5 * BEAT, y, 0.16)
    # Batería
    if sec in ("build", "full"):
        for b in range(4):
            g = 0.55 if sec == "build" else 0.8
            put(DL, t0 + b * BEAT, KICK, g); put(DR, t0 + b * BEAT, KICK, g); put(kick_env, t0 + b * BEAT, DUCK)
        if bar >= 9:
            for b in range(8):
                g = (0.16 if b % 2 else 0.07) * (1.0 if sec == "full" else 0.7)
                put(DL, t0 + b * BEAT / 2, HAT, g * 0.8); put(DR, t0 + b * BEAT / 2, HAT, g)
        if sec == "full":
            for b in (1, 3): put(DL, t0 + b * BEAT, CLAP, 0.16); put(DR, t0 + b * BEAT, CLAP, 0.18)
            if (bar + 1) in SCENES:  # redoble corto antes de cada cambio de escena
                for b in (3.25, 3.5, 3.75): put(DL, t0 + b * BEAT, CLAP, 0.1); put(DR, t0 + b * BEAT, CLAP, 0.1)

# El pad y el bajo "respiran" con el bombo.
duck = 1 - 0.45 * np.clip(kick_env, 0, 1)
L = L * duck + DL; R = R * duck + DR

# Barrido + golpe grave en cada cambio de escena (coincide con la cortinilla del vídeo).
for sc in SCENES[1:-1]:
    at = sc * BAR
    d = 1.1; x = t(d); n = rng.standard_normal(len(x)); n = np.convolve(n, np.ones(40) / 40, "same")
    sw = n * (x / d) ** 3 * 0.9
    put(L, at - d, sw, 0.5); put(R, at - d, sw, 0.6)
    x = t(0.9); boom = np.sin(2 * np.pi * (38 * x + 30 * 0.08 * (1 - np.exp(-x / 0.08)))) * np.exp(-x / 0.28) * 0.5
    put(L, at, boom); put(R, at, boom)

# Acorde final y máster
x = t(3.0)
for m in (48, 60, 64, 67, 72):
    y = saw(hz(m), 3.0, 5, 1.6) * np.exp(-x / 1.1) * 0.05
    put(L, 83 * BAR, y); put(R, 83 * BAR, y)
mix = np.stack([L, R], 1)
mix = np.tanh(mix * 1.6)
mix /= np.max(np.abs(mix)) * 1.12
fade = np.ones(N); k = int(0.4 * SR); fade[:k] = np.linspace(0, 1, k); k = int(2.5 * SR); fade[-k:] = np.linspace(1, 0, k)
mix *= fade[:, None]
with wave.open(sys.argv[1], "wb") as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
    w.writeframes((mix * 32767).astype("<i2").tobytes())
print("ok", round(N / SR, 1), "s")
