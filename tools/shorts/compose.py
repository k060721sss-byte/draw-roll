# 사용: OUT=<shoot.js와 같은 폴더> python3 tools/shorts/compose.py 결과.mp4  (효과음·배경음은 전부 여기서 합성)
import json, os, subprocess, sys, glob
import numpy as np
O = os.environ["OUT"]; SR = 48000; rng = np.random.default_rng(3); here = os.path.dirname(os.path.abspath(__file__))
edl = json.loads(subprocess.check_output(["node", "-e", "global.window={};require(process.argv[1]);console.log(JSON.stringify(window.EDL))", here + "/edl1.js"]))
metas = [json.load(open(f"{O}/{i:02d}.json")) for i in range(len(edl))]; starts = np.cumsum([0] + [len(m) / 60 for m in metas]); T = starts[-1]
N = int(T * SR); sfx = np.zeros(N + SR * 2); bgm = np.zeros(N + SR * 2)
def add(b, t, x, v=1.0):
    i = int(t * SR); x = x[: max(0, len(b) - i)]; b[i:i + len(x)] += x * v
tt = lambda d: np.arange(int(d * SR)) / SR
def band(d, lo, hi):
    x = rng.standard_normal(int(d * SR)); F = np.fft.rfft(x); f = np.fft.rfftfreq(len(x), 1 / SR); F *= 1 / (1 + (f / hi) ** 4) * (1 - 1 / (1 + (f / max(lo, 1)) ** 4)); x = np.fft.irfft(F, len(x)); return x / np.abs(x).max()
def sweep(a, b, d, k=4): t = tt(d); f = a * (b / a) ** (t / d); return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-k * t / d) * np.minimum(1, t / 0.004)
def note(m, d, kind):
    t = tt(d); f = 440 * 2 ** ((m - 69) / 12); a = np.minimum(1, t / 0.004)
    if kind == "bass": return (np.sin(2 * np.pi * f * t) + 0.35 * np.sin(4 * np.pi * f * t)) * np.exp(-5 * t) * a
    return (np.sin(2 * np.pi * f * t) + 0.25 * np.sin(2 * np.pi * f * 4 * t) * np.exp(-25 * t)) * np.exp(-8 * t) * a
def thud(): return sweep(120, 48, 0.18) * 0.9 + band(0.18, 60, 700) * np.exp(-28 * tt(0.18)) * 0.6
THUD = [thud() for _ in range(4)]; KICK = sweep(260, 70, 0.28) + band(0.28, 100, 1200) * np.exp(-18 * tt(0.28)) * 0.7
POP = sweep(320, 520, 0.07, 3); LOST = sweep(520, 130, 0.65, 2)
chord = lambda ms, gap: sum((np.pad(note(m, 1.2, "mar"), (i * int(gap * SR), (len(ms) - i) * int(gap * SR))) for i, m in enumerate(ms)))
hum = np.zeros(N + SR * 2); mute = []; kick3 = arrive = None
for i, (e, m) in enumerate(zip(edl, metas)):
    s = starts[i]; last = -1
    for k, fr in enumerate(m):
        t = s + k / 60
        for ev in fr["ev"]:
            if ev[0] == "hit" and t - last > 0.09 and ev[1] > 5: add(sfx, t, THUD[k % 4], min(0.6, ev[1] / 28)); last = t
            if ev[0] == "kick": add(sfx, t, KICK, 0.8)
            if ev[0] == "lost": add(sfx, t, LOST, 0.45); add(sfx, t, THUD[0], 0.9)
    if e["t"] == "ride":
        v = np.interp(np.arange(int(len(m) / 60 * SR)) / SR * 60, np.arange(len(m)), [min(12, f["v"]) for f in m]); x = np.sin(2 * np.pi * np.cumsum(46 + v * 6) / SR); w = np.minimum(1, np.minimum(np.arange(len(v)), np.arange(len(v))[::-1]) / 800)
        add(hum, s, (x + 0.5 * np.sign(x) * np.abs(x) ** 0.5) * w * (0.4 + v / 14), 0.05)
    if e["t"] == "draw":
        t = 0.02
        while t < e["dur"] - 0.5: d = 0.13; add(sfx, s + t, band(d, 700, 2600) * np.sin(np.pi * tt(d) / d), 0.16 + 0.05 * rng.random()); t += 0.15
    for c in e["caps"]: add(sfx, s + c[0], POP, 0.16)
    if "mute" in e: mute.append((s + e["mute"], starts[i + 1]))
    if e.get("home"): arrive = s + next(k for k, f in enumerate(m) if f["m"] >= 500) / 60; kick3 = s + next(k for k, f in enumerate(m) if any(v[0] == "kick" for v in f["ev"])) / 60; mute.append((s, kick3))
    if e["t"] == "card": add(sfx, s, chord([60, 64, 67], 0.05), 0.2)
add(sfx, arrive, chord([60, 64, 67, 72, 76], 0.09), 0.38)
# 배경음: 뒤뚱거리는 쿵짝 (C-Am-F-G), 한 박 = 0.5초
beat = 0.5; prog = [(36, [60, 64, 67]), (33, [57, 60, 64]), (41, [60, 65, 69]), (43, [59, 62, 67])]; mel = [72, None, 76, 74, 72, None, 67, None, 69, None, 72, 71, 69, None, 64, None, 69, None, 72, 74, 77, None, 76, 74, 71, None, 74, 72, 71, 67, 69, 71]
k = 0
while k * beat < T:
    r, ch = prog[(k // 4) % 4]; t = k * beat
    if k % 2 == 0: add(bgm, t, note(r + (7 if k % 4 == 2 else 0), 0.45, "bass"), 0.42); add(bgm, t, sweep(110, 45, 0.14), 0.4)
    else:
        for c in ch: add(bgm, t, note(c, 0.2, "mar"), 0.11)
        add(bgm, t, band(0.07, 900, 4000) * np.exp(-50 * tt(0.07)), 0.12)
    for h in (0, 1):
        n = mel[(k * 2 + h) % 32]
        if n: add(bgm, t + h * beat / 2, note(n, 0.4, "mar"), 0.17)
    k += 1
g = np.ones(len(bgm)); ti = np.arange(len(bgm)) / SR
for a, b in mute: g[(ti >= a) & (ti < b)] = 0
r = int(0.02 * SR); g = np.convolve(g, np.ones(r) / r, "same")
x = (sfx + hum + bgm * g * 0.62)[:N]; x = np.tanh(x * 1.1); fade = int(0.03 * SR); x[-fade:] *= np.linspace(1, 0, fade)
open(f"{O}/a.f32", "wb").write(x.astype(np.float32).tobytes()); open(f"{O}/list.txt", "w").write("".join(f"file '{i:02d}.mp4'\n" for i in range(len(edl))))
subprocess.check_call(["ffmpeg", "-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", f"{O}/list.txt", "-f", "f32le", "-ar", str(SR), "-ac", "1", "-i", f"{O}/a.f32", "-af", "loudnorm=I=-14:TP=-1.5:LRA=11", "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-ac", "2", "-movflags", "+faststart", sys.argv[1]])
print("길이", round(T, 2), "도착", round(arrive, 2), "컷", [round(float(s), 1) for s in starts])
