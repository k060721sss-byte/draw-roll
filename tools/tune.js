// 난이도 확인: node tools/tune.js [길 날짜, 기본 0] [차 이름 일부]
// 여러 모양의 차를 자동으로 굴려 거리와 시간을 찍는다. 길이 여러 개면 따로따로 동시에 돌릴 것
const S = require("../sim.js"), { C } = S;
const poly = (cx, cy, r, n, a0 = 0, sq = 1) => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + (i / n) * Math.PI * 2; return [cx + r * Math.cos(a), cy + r * sq * Math.sin(a)]; });
const car = (body, wheels, rider = [3, 2.6]) => ({ rider: rider.map((v) => Math.round(v / C.U)), strokes: [...body.map((b) => S.toStroke(b, false)), ...wheels.map((w) => S.toStroke(w, true))] });
const box = [[1, 1.2], [5, 1.2], [5, 2.1], [1, 2.1], [1, 1.2]], bar = [[1, 1.5], [5, 1.5]];
const cars = {
  "평범한 차": car([box], [poly(1.6, 0.9, 0.7, 24), poly(4.4, 0.9, 0.7, 24)]),
  "큰 바퀴": car([bar], [poly(1.4, 1.3, 1.2, 28), poly(4.5, 1.3, 1.2, 28)], [3, 2]),
  "작은 바퀴": car([box], [poly(1.6, 0.9, 0.35, 16), poly(4.4, 0.9, 0.35, 16)]),
  "네모 바퀴": car([box], [poly(1.6, 0.9, 0.85, 4, 0.78), poly(4.4, 0.9, 0.85, 4, 0.78)]),
  "세모 바퀴": car([box], [poly(1.6, 0.9, 0.9, 3), poly(4.4, 0.9, 0.9, 3)]),
  "외발": car([[[3, 1.2], [3, 2.2]]], [poly(3, 1.2, 1.1, 24)]),
  "바퀴 다섯": car([bar], [1, 2, 3, 4, 5].map((x) => poly(x, 1, 0.55, 18)), [3, 2]),
  "바퀴 없음": car([box], []),
  "막대 바퀴": car([box], [[[0.9, 0.9], [2.3, 0.9]], [[3.7, 0.9], [5.1, 0.9]]]),
  "달걀 바퀴": car([box], [poly(1.6, 1, 0.9, 24, 0, 0.7), poly(4.4, 1, 0.9, 24, 0, 0.7)]),
  "키 큰 차": car([[[2, 1], [2, 4], [4, 4], [4, 1], [2, 1]]], [poly(2, 0.9, 0.6, 20), poly(4, 0.9, 0.6, 20)], [3, 4.4]),
  "아무것도": car([], []),
};
module.exports = { cars };
if (require.main === module) {
  const day = +process.argv[2] || 0, only = process.argv[3] || "";
  {
    const course = S.makeCourse(day); console.log("\n길", day, course.order.join(" "));
    for (const [name, c] of Object.entries(cars).filter((e) => e[0].includes(only))) for (const kicks of [false, true]) {
      const t0 = Date.now(), r = new S.Run(c, course); while (!r.done) { if (kicks && r.stuck > 0.4) r.kick(); r.step(); }
      const code = S.encode(c, day, r.kicks), g = S.decode(code), r2 = new S.Run(g.car, course, g.kicks); while (!r2.done) r2.step();
      console.log(name.padEnd(8), kicks ? "차기" : "    ", r.maxX.toFixed(1).padStart(6) + "m", r.time.toFixed(1).padStart(6) + "s", r.finished ? "완주" : course.order[Math.floor(r.maxX / 50)].padEnd(8),
        "운전자 " + (r.riderOn ? "탑승" : Math.round(r.riderX) + "m"), "뒤집힘" + (r.flipN / 60).toFixed(0) + "s", "잉크" + S.inkUsed(c).toFixed(0), (Date.now() - t0) + "ms", r2.maxX === r.maxX && r2.n === r.n ? "재생=" : "재생 다름!!", code.length + "자");
    }
  }
}
