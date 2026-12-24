// 사람이 손으로 그린 선인지 본다. 선마다 손이 지나간 자리와 시간 [x, y, t, x, y, t, ...] (0.001m, 0.001초)을 받는다.
// 멀쩡한 사람을 막지 않으려고 느슨하게 잡았다. 작정하고 사람 손을 흉내 내는 프로그램까지 막지는 못한다
export function byHand(S, car, ink) {
  if (!Array.isArray(ink) || ink.length !== car.strokes.length) return false;
  let len = 0, time = 0, dots = 0, pairs = 0, same = 0; const v = [];
  for (let i = 0; i < ink.length; i++) {
    const a = ink[i], pts = []; let ox = 0, oy = 0; if (!Array.isArray(a) || a.length < 6 || a.length % 3 || a.length > 3000 || !a.every((v) => Number.isInteger(v) && v >= 0)) return false;
    for (let k = 0; k < a.length; k += 3) {
      pts.push([a[k] / 1000, a[k + 1] / 1000]); if (k && a[k + 2] < a[k - 1]) return false; // 시간이 거꾸로 갔다
      if (!k) continue;
      const dx = a[k] - a[k - 3], dy = a[k + 1] - a[k - 2], d = Math.hypot(dx, dy) / 1000; len += d;
      if (k > 3 && d > 0.08) { pairs++; if (Math.abs(dx - ox) <= 2 && Math.abs(dy - oy) <= 2) same++; }
      ox = dx; oy = dy; if (a[k + 2] > a[k - 1]) v.push(d / (a[k + 2] - a[k - 1]));
    }
    dots += pts.length; time += a[a.length - 1] / 1000;
    const s = S.toStroke(pts, car.strokes[i].w), p = car.strokes[i].p;
    if (s.p.length !== p.length || s.p.some((q, j) => q !== p[j])) return false; // 이 손자국으로 그린 그림이 아니다
  }
  if (time < len / 40 || dots < len / 2) return false;  // 손보다 훨씬 빠르거나 뚝뚝 건너뛴다
  if (pairs >= 10 && same / pairs > 0.4) return false;    // 똑같은 걸음을 되풀이한다
  const m = v.reduce((s, x) => s + x, 0) / v.length;      // 손은 출발하고 꺾고 멈출 때마다 빠르기가 달라진다
  return !(v.length >= 20 && Math.sqrt(v.reduce((s, x) => s + (x - m) ** 2, 0) / v.length) < m * 0.12);
}
