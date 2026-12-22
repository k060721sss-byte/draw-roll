// 완주율 확인: node tools/crowd.js [길 날짜, 기본 0] [대수, 기본 24]
// 사람이 그릴 법한 차를 무작위로 만들어(항상 같은 차들) 막힐 때마다 발로 차며 굴리고, 어디서 멈추는지 센다. 코어 수만큼 나눠 돌린다
const { Worker, isMainThread, parentPort, workerData } = require("worker_threads"), S = require("../sim.js"), { C } = S;
function rnd(a) { return () => { a = (Math.imul(a, 1664525) + 1013904223) >>> 0; return a / 4294967296; }; }
const blob = (r, cx, cy, R, wob, n = 14) => { const p = []; for (let i = 0; i < n; i++) { const a = (i / n) * 6.283, q = R * (1 - wob * r()); p.push([cx + q * Math.cos(a), cy + q * Math.sin(a)]); } p.push(p[0].slice()); return p; };
const make = (body, wheels, rider) => ({ rider: rider.map((v) => Math.round(v / C.U)), strokes: [...body.map((b) => S.toStroke(b, false)), ...wheels.map((w) => S.toStroke(w, true))] });
function car(i) {
  const r = rnd(i * 7919 + 13); for (let k = 0; k < 5; k++) r();
  // 0~2번: 낮고 긴 몸통에 바퀴 셋 (실제로 쉽게 통과했던 모양)
  if (i < 3) return make([[[0.9, 1.0], [5.1, 1.0]], [[1.5, 1.0], [1.7, 1.6], [1.6, 2.2], [2.3, 2]], [[4.3, 1.0], [4.2, 1.6], [4.5, 2.1], [3.7, 1.9]]], [1.7, 3, 4.3].map((x) => blob(r, x, 0.75, 0.62, 0.18)), [3, 1.65]);
  const n = 2 + Math.floor(r() * 2.6), R = 0.4 + r() * (n > 2 ? 0.4 : 0.8), y = R + 0.2, x0 = 0.3 + R + r(), x1 = 5.7 - R - r(), up = y + r() * 0.6, h = 0.4 + r() * 1.2, wob = r() * 0.25;
  return make([[[x0 - 0.3, up], [x1 + 0.3, up], [x1, up + h], [x0, up + h], [x0 - 0.3, up]]], Array.from({ length: n }, (_, k) => blob(r, x0 + ((x1 - x0) * k) / (n - 1), y, R * (0.85 + r() * 0.3), wob)), [2.4 + r() * 1.2, Math.min(4.3, up + h + 0.45)]);
}
if (isMainThread) {
  const day = +process.argv[2] || 0, N = +process.argv[3] || 24, cores = Math.min(4, require("os").cpus().length), out = []; let left = cores;
  for (let w = 0; w < cores; w++) new Worker(__filename, { workerData: { day, N, w, cores } }).on("message", (m) => out.push(m)).on("exit", () => {
    if (--left) return;
    out.sort((a, b) => a.i - b.i); const o = S.makeCourse(day).order, m = out.map((x) => x.m).sort((a, b) => a - b), at = {};
    for (const x of out) { const k = x.fin ? "완주" : o[Math.floor(x.m / 50)]; at[k] = (at[k] || 0) + 1; }
    console.log("길", day, "완주", out.filter((x) => x.fin).length + "/" + N, "중간값", m[N >> 1] + "m", "| 낮고 긴 차:", out.slice(0, 3).map((x) => (x.fin ? "완주 " + x.t + "s" : x.m + "m")).join(", "), "|", [...o, "완주"].filter((k) => at[k]).map((k) => k + at[k]).join(" "));
  });
} else {
  const { day, N, w, cores } = workerData, course = S.makeCourse(day);
  for (let i = w; i < N; i += cores) { const r = new S.Run(car(i), course); while (!r.done) { if (r.stuck > 0.35) r.kick(); r.step(); } parentPort.postMessage({ i, m: Math.floor(r.maxX), fin: r.finished, t: r.time.toFixed(0) }); }
}
