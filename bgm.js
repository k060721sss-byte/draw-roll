// 배경 음악 "우쿨렐레 산책": 녹음 파일 없이 여기서 만든다 (32.5초를 되풀이). 화면이 안 멈추게 조금씩 나눠 만든다
// Bgm.make(done): 다 되면 done(소리 배열, 1초당 개수). 빠르기와 음은 맨 위 숫자만 고치면 된다
(function (root) {
  const R = 22050, T = Math.PI * 2, BPM = 118, SWING = 0.24, LEVEL = 0.05;
  const CHORDS = "C Am F G C Am F C F G Em Am F G C G".split(" "); // 한 마디에 하나
  const MEL = [ // 휘파람. 음.길이(8분음표 몇 개), -는 쉼
    "e5.2 g5.1 a5.1 g5.2 e5.2", "c5.2 e5.1 g5.1 e5.4", "f5.2 a5.1 c6.1 a5.2 f5.2", "d5.2 g5.2 -.4",
    "e5.2 g5.1 a5.1 g5.2 c6.2", "b5.1 a5.1 g5.2 e5.4", "a5.2 f5.1 a5.1 g5.2 d5.2", "c5.4 -.4",
    "a5.3 c6.1 a5.2 f5.2", "g5.3 b5.1 g5.2 d5.2", "g5.1 e5.1 g5.1 b5.1 g5.4", "a5.2 e5.2 c5.4",
    "f5.2 g5.2 a5.2 c6.2", "b5.2 a5.1 g5.1 d5.4", "e5.1 g5.1 c6.2 g5.2 e5.2", "d5.2 -.6",
  ];
  const HANDS = { C: "c4 e4 g4 c5", Am: "c4 e4 a4 c5", F: "c4 f4 a4 c5", G: "d4 g4 b4 d5", Em: "b3 e4 g4 b4" }, BASS = { C: "c3", Am: "a2", F: "f2", G: "g2", Em: "e3" };
  const STEP = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };
  const hz = (n) => 440 * Math.pow(2, (12 * (+n[1] + 1) + STEP[n[0]] - 69) / 12);
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const fill = (sec, fn) => { const n = Math.floor(R * sec), a = new Float32Array(n), end = R * 0.04; for (let i = 0; i < n; i++) a[i] = fn(i / R, i) * Math.min(1, i / 40) * Math.min(1, (n - i) / end); return a; };
  const TOOL = {
    uke(f) { // 줄 하나 튕기기 (Karplus–Strong). 튕기는 순간을 여러 번 깎아서 카랑하지 않게
      const len = R / f - 0.5, p = Math.floor(len), fr = len - p, b = []; for (let i = 0; i <= p; i++) b.push(rnd() * 2 - 1);
      for (let k = 0; k < 5; k++) for (let i = 0; i <= p; i++) b[i] = (b[i] + b[(i + 1) % (p + 1)]) / 2;
      const m = b.reduce((s, v) => s + v, 0) / b.length, e = Math.sqrt(b.reduce((s, v) => s + (v - m) * (v - m), 0) / b.length); for (let i = 0; i <= p; i++) b[i] = (b[i] - m) / e;
      const n = p + 1, y = new Float32Array(Math.floor(R * 0.75)); let lp = 0;
      const at = (i) => (i < 0 ? 0 : y[i]);
      for (let i = 0; i < y.length; i++) { if (i < n) y[i] = b[i]; else { const u = at(i - p) * (1 - fr) + at(i - p - 1) * fr, w = at(i - p - 1) * (1 - fr) + at(i - p - 2) * fr; y[i] = (u + w) * 0.497; } }
      return fill(0.75, (t, i) => { lp += (y[i] - lp) * 0.3; return lp * Math.exp(-t * 3.2); });
    },
    whistle(f, d) { let ph = 0; return fill(d * 0.92 + 0.06, (t) => { ph += (T * f * (1 + 0.006 * Math.sin(T * 5.5 * t) * Math.min(1, t * 4) - 0.03 * Math.exp(-t * 45))) / R; return (Math.sin(ph) + 0.1 * Math.sin(2 * ph)) * Math.min(1, t / 0.035); }); },
    bass: (f, d) => fill(d * 0.85 + 0.04, (t) => (Math.sin(T * f * t) + 0.35 * Math.sin(2 * T * f * t) + 0.12 * Math.sin(3 * T * f * t)) * Math.exp(-t * 3)),
    shaker() { let l = 0; return fill(0.07, (t) => { const w = rnd() * 2 - 1; l += (w - l) * 0.5; return (w - l) * Math.exp(-t * 60); }); },
    wood: (f) => fill(0.1, (t) => Math.sin(T * f * t) * Math.exp(-t * 70)),
  };
  function make(done) {
    const e = 30 / BPM, L = Math.round(R * e * 8 * CHORDS.length), out = new Float32Array(L), notes = [], made = {};
    const put = (tool, n, x, d, g) => notes.push([tool, n, x, d, g]);
    CHORDS.forEach((c, k) => {
      const o = k * 8, h = HANDS[c].split(" ");
      [0, 2, 3, 5, 6, 7].forEach((x, j) => h.forEach((n, i) => put("uke", n, o + x + (j % 2 ? 3 - i : i) * 0.06, 0, j % 2 ? 0.075 : 0.11)));
      put("bass", BASS[c], o, 3, 0.24); put("bass", BASS[c], o + 4, 3, 0.18);
      for (let i = 0; i < 8; i++) put("shaker", "c4", o + i, 0, i % 2 ? 0.045 : 0.025);
      put("wood", "a5", o + 2, 0, 0.09); put("wood", "a5", o + 6, 0, 0.09);
      let x = o; for (const s of MEL[k].split(" ")) { const [n, d] = s.split("."); if (n !== "-") put("whistle", n, x, +d, 0.12); x += +d; }
    });
    let i = 0;
    (function work() {
      const t0 = Date.now();
      while (i < notes.length && Date.now() - t0 < 5) {
        const [tool, n, x, d, g] = notes[i++], key = tool + n + d, a = made[key] || (made[key] = TOOL[tool](hz(n), d * e));
        const at = Math.round(R * e * (x + (Math.floor(x) % 2 ? SWING : 0))); for (let j = 0; j < a.length; j++) out[(at + j) % L] += a[j] * g;
      }
      if (i < notes.length) return void setTimeout(work, 4);
      let s = 0; for (let j = 0; j < L; j++) s += out[j] * out[j]; const g = LEVEL / Math.sqrt(s / L);
      for (let j = 0; j < L; j++) out[j] = Math.tanh(out[j] * g * 3) / 3;
      done(out, R);
    })();
  }
  root.Bgm = { make };
  if (typeof module === "object") module.exports = root.Bgm;
})(typeof globalThis !== "undefined" ? globalThis : self);
