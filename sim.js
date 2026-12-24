// 그린 대로 굴러감: 물리. 화면과 상관없는 계산만 있다 (node에서도 돌아간다 → tools/tune.js).
// 같은 그림 + 같은 길 + 같은 발차기 시점 = 같은 결과. 그래서 기록은 "그림 코드"만 저장하면 다시 재생된다.
(function (root, factory) {
  if (typeof module === "object") { require("./dmath.js"); module.exports = factory(require("./planck.min.js")); }
  else root.Sim = factory(root.planck);
})(typeof self !== "undefined" ? self : this, function (pl) {
  const V = (x, y) => new pl.Vec2(x, y);

  // ── 난이도 숫자는 전부 여기 ──
  const C = {
    U: 0.024,            // 그림 좌표 1칸(1바이트) = 0.024m
    PAD_W: 6, PAD_H: 5,  // 그리는 칸 크기 (m)
    INK: 30,             // 선 길이 합계 (m)
    MAX_WHEELS: 6, MAX_STROKES: 40,
    PEN: 0.09,           // 선 두께 반 (m)
    DT: 1 / 60, GRAV: -11,
    SPEED: 8.5,          // 바퀴 회전 속도 (rad/s)
    TORQUE: 34,          // 엔진 힘 합계 (바퀴 수로 나눠 가진다)
    KICKS: 3,
    SEESAW_HOLD: 155,    // 이 힘을 넘으면 시소가 부러진다
    RIDER_HOLD: 300,     // 이 힘을 넘으면 운전자가 떨어지고 거기서 끝난다
    STUCK: 300,          // 이만큼(스텝) 앞으로 못 가면 끝
    MAX_STEPS: 60 * 240,
    ZONE: 50, GOAL: 500,
    NEW_ROAD: 20261226,  // 오늘의 길은 이 날부터 새 구간까지 섞는다 (그 전 날짜의 길은 예전 모양 그대로)
    SEASON2: 20270101,   // 이 날(한국 시간 0시)부터 "집까지 500m"가 새 길(1번)로 바뀐다. 0번 길과 그 랭킹·도전장은 그대로 남는다
    RANDOM: 20300000,    // 길 번호가 이보다 크면 날짜가 아니라 랜덤 길 (20991231까지). 지금은 없앤 모드고, 예전 도전장이 그대로 열리게만 남겨 둔다
    MUD: 3,              // 진흙이 바퀴를 붙잡는 힘. 바퀴 반지름의 제곱에 비례한다
  };
  const BIT = { land: 1, car: 2, rider: 4, thing: 8 };

  // ── 길 ──
  function rng(a) {
    return function () {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const sq = (t) => t * t;
  const smooth = (t) => t * t * (3 - 2 * t);
  // 구간 하나 = (r, add, thing, d). add(x, y)는 구간 안 좌표 (x 0~50), d는 험한 정도 (집에 가까울수록 0.25 → 1)
  // 구간마다 유리한 차가 다르다: 턱·계단·구덩이는 큰 바퀴, 굴다리는 낮은 차, 오르막은 가벼운 차, 개구멍·깔딱고개·진흙탕은 작은 바퀴
  const ZONES = {
    alley(r, add) { // 동네 골목: 살짝 내리막으로 시작
      for (let x = 1; x <= 50; x++) add(x, -x * 0.05 + (x > 6 ? DMath.sin(x * 0.55) * 0.14 : 0));
    },
    bumps(r, add, thing, d) { // 과속방지턱
      for (let x = 4; x < 47; ) {
        const h = 0.25 + r() * 0.25 + d * 0.4, w = 1.6 + r() * 0.8;
        for (let i = 0; i <= 6; i++) add(x + (w * i) / 6, h * DMath.sin((Math.PI * i) / 6));
        x += w + 2.2 + r() * 2.2;
      }
      add(50, 0);
    },
    climb(r, add, thing, d) { // 오르막
      const h = 10 + r() * 2 + d * 5;
      for (let x = 1; x <= 50; x++) add(x, h * smooth(x / 50) + DMath.sin(x * 1.1) * 0.08);
    },
    stairs(r, add, thing, d) { // 계단: 올라갔다 내려온다
      const n = 9, h = 0.3 + r() * 0.05 + d * 0.28; let x = 5, y = 0;
      add(x, 0);
      for (let i = 0; i < n; i++) { y += h; add(x, y); x += 1.7; add(x, y); }
      x += 3; add(x, y);
      for (let i = 0; i < n; i++) { y -= h; add(x, y); x += 1.3; add(x, y); }
      add(50, 0);
    },
    ice(r, add, thing, d) { // 빙판: 내려간 힘으로 올라와야 한다
      const h = 1.6 + d * 1.6;
      for (let x = 1; x <= 50; x++) add(x, -h * sq(DMath.sin((x / 50) * Math.PI)) - h * 0.35 * DMath.sin((x / 50) * Math.PI * 4) - x * 0.01);
    },
    tunnel(r, add, thing, d) { // 굴다리: 바닥은 자갈, 천장은 낮다
      let x = 1.5;
      while (x < 48) { add(x, r() * (0.3 + d * 0.25)); x += 0.6 + r() * 0.75; }
      add(50, 0);
      thing({ t: "roof", x: 12, y: 3.85 - d * 0.25, w: 12 }); thing({ t: "roof", x: 32, y: 3.7 - d * 0.25, w: 10 });
    },
    walls(r, add, thing, d) { // 누가 쌓아 둔 상자
      add(50, 0);
      [12, 25, 38].forEach((x, k) => {
        for (let i = 0; i < 3 + k; i++) thing({ t: "box", x: x + (r() - 0.5) * 0.15, y: 0.42 + i * 0.82, s: 0.4 });
      });
    },
    pits(r, add, thing, d) { // 구덩이: 바퀴가 작으면 빠지고, 차가 짧으면 통째로 들어간다
      let x = 6;
      while (x < 43) {
        const w = 2 + r() * 1.2 + d * 1, h = 0.48 + r() * 0.24 + d * 0.36;
        add(x, 0); add(x + w * 0.3, -h); add(x + w * 0.7, -h); add(x + w, 0);
        x += w + 3.6 + r() * 2.5;
      }
      add(50, 0);
    },
    bridge(r, add, thing) { // 흔들다리
      add(16, 0); add(16.2, -4.5); add(33.8, -4.5); add(34, 0); add(50, 0);
      thing({ t: "bridge", x: 16, y: 0, w: 18, n: 18 });
    },
    // ── 아래 8개는 오늘의 길(NEW_ROAD부터)과 예전 랜덤 길에만 나온다 ──
    washboard(r, add, thing, d) { // 빨래판 언덕: 물결이 속도를 다 잡아먹는 오르막. 키 큰 차는 뒤로 넘어간다
      const h = 0.18 + d * 0.12, w = 1.1 + r() * 0.1, up = 0.35; let x = 5;
      add(x, 0);
      for (; x < 43; x += w * 2) for (const [k, b] of [[0.7, h], [1.3, h], [2, 0]]) add(x + w * k, (x + w * k - 5) * up + b);
      add(50, (x - 5) * up);
    },
    ledges(r, add, thing, d) { // 축대: 뛰어내리면 바로 낮은 천장. 키 큰 차는 머리를 찧는다
      let x = 6, y = 0; add(x, 0);
      while (x < 40) {
        const w = 7.5 + r() * 1.5; y -= 1.1 + r() * 0.4 + d * 0.3; add(x + 0.05, y);
        thing({ t: "roof", x: x + 4, y: y + 3.4 - d * 0.35, w: w - 4.2 }); x += w; add(x, y);
      }
      add(50, y);
    },
    valley(r, add, thing, d) { // 골짜기: 내려간 힘으로 올라온다
      const h = 6 + r() * 2 + d * 4;
      for (let x = 5; x <= 48; x++) add(x, -h * sq(DMath.sin(((x - 5) / 43) * Math.PI)));
      add(50, 0);
    },
    logs(r, add, thing, d) { // 통나무: 밟으면 굴러간다
      let x = 8;
      add(5, 0);
      while (x < 44) {
        const s = 0.26 + r() * 0.1 + d * 0.16;
        add(x - s * 1.5, 0); add(x - s * 0.5, -0.12); add(x + s * 0.5, -0.12); add(x + s * 1.5, 0);
        thing({ t: "log", x, y: s - 0.11, s });
        x += 5 + r() * 2.5;
      }
      add(50, 0);
    },
    jumps(r, add, thing, d) { // 점프대: 빠르면 구덩이를 넘고, 느리면 빠진다
      let x = 6;
      while (x < 38) {
        const h = 0.6 + r() * 0.2 + d * 0.3, w = 4.5 + r(), gap = 2.2 + r() * 0.6 + d * 1, deep = 0.5 + r() * 0.15 + d * 0.2;
        for (let i = 0; i <= 6; i++) add(x + (w * i) / 6, h * sq(i / 6));
        add(x + w + 0.05, -deep); add(x + w + gap - 0.4, -deep); add(x + w + gap, 0); x += w + gap + 5 + r() * 2;
      }
      add(50, 0);
    },
    dunes(r, add, thing, d) { // 모래 언덕: 미끄러운 언덕이 이어진다
      const h = 1.1 + d * 0.9, a = 3 + Math.floor(r() * 2);
      for (let x = 1; x <= 50; x++) add(x, h * (1 - DMath.cos((x / 50) * Math.PI * 2 * a)) * (0.75 + 0.25 * DMath.sin(x * 0.7)));
    },
    seesaw(r, add, thing, d) { // 시소 다리: 가벼우면 건너가고, 무거우면 부러져서 구덩이에 빠진다
      for (const k of [13, 34]) {
        const x = k + r(), h = 0.6 + r() * 0.2 + d * 0.3, deep = 1.5 + d * 0.3;
        add(x - 4.6, 0); add(x - 4.4, -deep); add(x + 3.9, -deep); add(x + 4.6, 0);
        thing({ t: "seesaw", x, y: h, rise: h, h: h + deep, w: 10.8 });
      }
      add(50, 0);
    },
    balls(r, add, thing, d) { // 공 웅덩이: 공을 헤치고 나간다
      const h = 0.8 + d * 0.5;
      for (const x of [6, 28]) {
        add(x, 0); add(x + 2.5, -h); add(x + 13, -h); add(x + 16, 0);
        for (let i = 0; i < 14; i++) thing({ t: "ball", x: x + 3 + (i % 10) * 1.02 + (i > 9 ? 1.5 : 0), y: -h + 0.46 + (i > 9 ? 0.86 : 0), s: 0.36 + r() * 0.08 });
      }
      add(50, 0);
    },
    // ── 아래 3개는 큰 바퀴를 막는 구간(TRAPS). 오늘의 길(NEW_ROAD부터)마다 꼭 2개가 나온다 ──
    crawl(r, add, thing) { // 개구멍: 천장이 아주 낮다. 높이가 길마다 달라서 그날 들어갈 수 있는 바퀴 크기도 다르다
      const h = 2.35 + r() * 0.45;
      add(50, 0);
      thing({ t: "roof", x: 13, y: h, w: 8 }); thing({ t: "roof", x: 32, y: h, w: 9 });
    },
    steep(r, add, thing, d) { // 깔딱고개: 짧고 아주 가파르다. 힘이 약한 큰 바퀴는 중간에 선다
      const k = 0.8, lo = 3, hi = 8, h = 11 + r() + d * 3, mid = h / k - (lo + hi) / 2, end = lo + mid + hi; // 발치 lo m, 꼭대기 hi m는 둥글린다 (안 그러면 차 배가 걸린다)
      for (let x = 0; x < end; x += 0.5) add(6 + x, x < lo ? (k * x * x) / (lo * 2) : x < lo + mid ? k * (x - lo / 2) : h - (k * sq(end - x)) / (hi * 2));
      add(6 + end, h); add(50, h);
    },
    mud(r, add, thing) { // 진흙탕: 바퀴가 클수록 많이 달라붙어 느려진다
      for (const [x, w] of [[5, 19 + r() * 2], [29, 16 + r() * 2]]) {
        add(x, 0); add(x + 1.5, -0.45); add(x + w - 1.5, -0.45); add(x + w, 0);
        thing({ t: "mud", x, y: -0.08, w });
      }
      add(50, 0);
    },
    mountain(r, add, thing, d) { // 마지막 산
      for (let x = 1; x <= 36; x++) add(x, 18.5 * smooth(x / 36) + DMath.sin(x * 1.7) * 0.2);
      for (let x = 37; x <= 50; x++) add(x, 18.5 - 1.6 * smooth((x - 36) / 14));
    },
  };
  const FRICTION = { ice: 0.16, dunes: 0.5 };
  const ORDER = ["alley", "bumps", "climb", "tunnel", "stairs", "ice", "walls", "pits", "bridge", "mountain"];
  const MORE = ["washboard", "ledges", "valley", "logs", "jumps", "dunes", "seesaw", "balls"];
  const TRAPS = ["crawl", "steep", "mud"];
  const ORDER2 = ["alley", "bumps", "climb", "tunnel", "stairs", "mud", "pits", "steep", "bridge", "mountain"]; // 2027년 정해진 길

  // day = 0: 2026년 정해진 길 / 1: 2027년 정해진 길 / 20261222 같은 날짜: 오늘의 길 (구간 종류·순서·모양이 바뀐다) / C.RANDOM보다 크면: 없앤 랜덤 길 (예전 도전장)
  function makeCourse(day) {
    const r = rng(day > 1 ? day : 5);
    let order = (day === 1 ? ORDER2 : ORDER).slice();
    if (day > 1) {
      const mid = order.slice(1, -1); if (day >= C.NEW_ROAD) mid.push(...MORE);
      const mix = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
      let pick = mix(mid).slice(0, 8); // 새 길은 16종 중에서 뽑는다
      if (day >= C.NEW_ROAD && day < C.RANDOM) pick = mix([...pick.slice(0, 6), ...mix(TRAPS.slice()).slice(0, 2)]);
      order = ["alley", ...pick, "mountain"];
    }
    const q = (v) => Math.round(v * 1000) / 1000;
    const zones = [], things = [], pts = [[-30, 9], [-14, 5], [-9, 0.6], [-6, 0], [0, 0]];
    zones.push({ key: "start", x: -30, pts: pts.slice(), fr: 0.9 });
    let y0 = 0;
    order.forEach((key, k) => {
      const x0 = k * C.ZONE, list = [[x0, y0]];
      const add = (x, y) => {
        const p = [q(x0 + x), q(y0 + y)], l = list[list.length - 1];
        if (Math.abs(p[0] - l[0]) + Math.abs(p[1] - l[1]) > 0.02) list.push(p);
      };
      ZONES[key](r, add, (t) => things.push({ ...t, x: q(x0 + t.x), y: q(y0 + t.y) }), 0.25 + k / 12);
      zones.push({ key, x: x0, pts: list, fr: FRICTION[key] || 0.9 });
      y0 = list[list.length - 1][1];
      pts.push(...list.slice(1));
    });
    const end = [[C.GOAL + 30, y0], [C.GOAL + 34, y0 + 12]];
    zones.push({ key: "home", x: C.GOAL, pts: [[C.GOAL, y0], ...end], fr: 0.9 });
    pts.push(...end);
    return { day: day || 0, order, zones, things, pts, homeY: y0 };
  }
  function heightAt(course, x) {
    const p = course.pts; let a = 0, b = p.length - 1;
    while (b - a > 1) { const m = (a + b) >> 1; if (p[m][0] <= x) a = m; else b = m; }
    const d = p[b][0] - p[a][0];
    return d < 1e-6 ? p[b][1] : p[a][1] + ((p[b][1] - p[a][1]) * (x - p[a][0])) / d;
  }

  // ── 그림 ──
  // car = { rider: [bx, by], strokes: [{ w: 바퀴인가, p: [bx, by, bx, by, ...] }] }  좌표는 0~255 정수, y는 위쪽이 +
  const strokeLen = (p) => { let s = 0; for (let i = 2; i < p.length; i += 2) s += DMath.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]); return s * C.U; };
  const inkUsed = (car) => car.strokes.reduce((s, k) => s + strokeLen(k.p), 0);

  // 손으로 그린 점들을 적은 점으로 줄인다 (Ramer–Douglas–Peucker)
  function simplify(pts, eps) {
    if (pts.length < 3) return pts.slice();
    const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1;
    const st = [[0, pts.length - 1]];
    while (st.length) {
      const [a, b] = st.pop(), [ax, ay] = pts[a], dx = pts[b][0] - ax, dy = pts[b][1] - ay, L = dx * dx + dy * dy;
      let m = 0, mi = -1;
      for (let i = a + 1; i < b; i++) {
        const px = pts[i][0] - ax, py = pts[i][1] - ay;
        const t = L ? Math.max(0, Math.min(1, (px * dx + py * dy) / L)) : 0;
        const d = DMath.hypot(px - t * dx, py - t * dy);
        if (d > m) { m = d; mi = i; }
      }
      if (m > eps) { keep[mi] = 1; st.push([a, mi], [mi, b]); }
    }
    return pts.filter((_, i) => keep[i]);
  }
  // 화면에서 받은 선(m 단위 [x,y] 목록)을 저장용 정수 점으로. 바퀴는 끝이 가까우면 이어 붙인다
  function toStroke(raw, wheel) {
    let pts = simplify(raw, wheel ? 0.02 : 0.03);
    if (wheel && pts.length > 3) {
      const a = pts[0], b = pts[pts.length - 1];
      if (DMath.hypot(a[0] - b[0], a[1] - b[1]) < Math.max(0.5, strokeLenM(pts) * 0.22)) pts.push(a.slice());
    }
    const p = [];
    for (const [x, y] of pts) {
      const bx = Math.max(0, Math.min(250, Math.round(x / C.U))), by = Math.max(0, Math.min(208, Math.round(y / C.U)));
      const n = p.length;
      if (!n || p[n - 2] !== bx || p[n - 1] !== by) p.push(bx, by);
    }
    if (p.length === 2) p.push(p[0] + (p[0] < 250 ? 1 : -1), p[1]);
    return { w: !!wheel, p };
  }
  const strokeLenM = (pts) => pts.reduce((s, q, i) => (i ? s + DMath.hypot(q[0] - pts[i - 1][0], q[1] - pts[i - 1][1]) : 0), 0);

  // 바퀴 축 = 선 길이로 잰 무게중심
  function center(p) {
    let sx = 0, sy = 0, L = 0;
    for (let i = 2; i < p.length; i += 2) {
      const l = DMath.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]);
      sx += ((p[i] + p[i - 2]) / 2) * l; sy += ((p[i + 1] + p[i - 1]) / 2) * l; L += l;
    }
    return L ? [(sx / L) * C.U, (sy / L) * C.U] : [p[0] * C.U, p[1] * C.U];
  }
  // 1에 가까울수록 동그라미
  function roundness(p) {
    const [cx, cy] = center(p); let lo = 1e9, hi = 0;
    for (let i = 2; i < p.length; i += 2) for (let t = 0; t < 1; t += 0.25) {
      const x = (p[i - 2] + (p[i] - p[i - 2]) * t) * C.U - cx, y = (p[i - 1] + (p[i + 1] - p[i - 1]) * t) * C.U - cy, d = DMath.hypot(x, y);
      lo = Math.min(lo, d); hi = Math.max(hi, d);
    }
    return hi ? lo / hi : 1;
  }
  const closed = (p) => p.length > 6 && p[0] === p[p.length - 2] && p[1] === p[p.length - 1];

  // 둥근 마개가 필요한 점: 선의 끝, 또는 확 꺾인 곳 (완만한 곡선까지 다 달면 폰에서 느려진다)
  function corner(p, i) {
    const c = closed(p), n = p.length;
    if (c && i === n - 2) return false;
    if (!c && (i === 0 || i === n - 2)) return true;
    const a = i === 0 ? n - 4 : i - 2, ux = p[i] - p[a], uy = p[i + 1] - p[a + 1], vx = p[i + 2] - p[i], vy = p[i + 3] - p[i + 1];
    return ux * vx + uy * vy < 0.75 * DMath.hypot(ux, uy) * DMath.hypot(vx, vy);
  }

  // ── 저장 코드 (주소에 넣는 짧은 글자) ──
  function encode(car, day, kicks) {
    const b = [3, (day >>> 24) & 255, (day >>> 16) & 255, (day >>> 8) & 255, day & 255, car.rider[0], car.rider[1], (kicks || []).length];
    for (const k of kicks || []) b.push(k >> 8, k & 255);
    b.push(car.strokes.length);
    for (const s of car.strokes) { const n = s.p.length / 2; b.push((s.w ? 128 : 0) | (n >> 8), n & 255, ...s.p); }
    return btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }
  function decode(code) { // 잘못된 코드면 null
    try {
      if (!/^[\w-]{8,6000}$/.test(code)) return null;
      const b = [...atob(code.replace(/-/g, "+").replace(/_/g, "/"))].map((c) => c.charCodeAt(0));
      let i = 0; const u8 = () => { if (i >= b.length) throw 0; return b[i++]; };
      const ver = u8(); if (ver < 1 || ver > 3) return null; // 1·2 = 예전 규칙 때의 코드. 그림은 그대로 읽고 지금 규칙으로 굴린다
      const day = ((u8() << 24) | (u8() << 16) | (u8() << 8) | u8()) >>> 0;
      if (day > 1 && (day < 20200101 || day > 20991231)) return null;
      const car = { rider: [Math.min(250, u8()), Math.min(208, u8())], strokes: [] };
      const kn = u8(), kicks = []; if (kn > C.KICKS) return null;
      for (let k = 0; k < kn; k++) kicks.push((u8() << 8) | u8());
      const n = u8(); if (n > C.MAX_STROKES) return null;
      for (let k = 0; k < n; k++) {
        const h = u8(), len = ((h & 127) << 8) | u8(), p = []; if (len < 2) return null;
        for (let j = 0; j < len; j++) p.push(Math.min(250, u8()), Math.min(208, u8()));
        car.strokes.push({ w: h > 127, p });
      }
      if (car.strokes.filter((s) => s.w).length > C.MAX_WHEELS || inkUsed(car) > C.INK + 6) return null;
      return { car, day, kicks };
    } catch (e) { return null; }
  }

  // ── 달리기 ──
  class Run {
    constructor(car, course, script) {
      this.car = car; this.course = course; this.script = script || null;
      this.n = this.endN = 0; this.kicks = []; this.maxX = 0; this.mark = 0; this.markN = 0;
      this.done = false; this.finished = false; this.riderOn = true; this.riderX = null; this.flipN = 0; this.airN = 0;
      this.events = []; // 화면이 읽고 비운다: {t:"hit",v,x,y} {t:"lost"} {t:"kick"}
      const w = (this.world = new pl.World({ gravity: V(0, C.GRAV) }));
      const land = w.createBody();
      course.zones.forEach((z, i) => {
        const ch = new pl.Chain(z.pts.map((p) => V(p[0], p[1])));
        const a = course.zones[i - 1], b = course.zones[i + 1];
        if (a) { const p = a.pts[a.pts.length - 2]; ch.setPrevVertex(V(p[0], p[1])); }
        if (b) ch.setNextVertex(V(b.pts[1][0], b.pts[1][1]));
        land.createFixture(ch, { friction: z.fr, filterCategoryBits: BIT.land });
      });
      this.things = []; this.mud = [];
      for (const t of course.things) {
        if (t.t === "mud") { this.mud.push(t); continue; }
        if (t.t === "roof") {
          const b = w.createBody(V(t.x + t.w / 2, t.y + 0.6));
          b.createFixture(new pl.Box(t.w / 2, 0.6), { friction: 0.2, filterCategoryBits: BIT.land }); this.things.push({ b, t: "roof", s: t.w / 2 });
        } else if (t.t === "box") {
          const b = w.createDynamicBody(V(t.x, t.y));
          b.createFixture(new pl.Box(t.s, t.s), { density: 0.4, friction: 0.5, filterCategoryBits: BIT.thing });
          b.setAwake(false); this.things.push({ b, t: "box", s: t.s });
        } else if (t.t === "log" || t.t === "ball") {
          const b = w.createDynamicBody({ position: V(t.x, t.y), angularDamping: 0.8, linearDamping: 0.1 });
          b.createFixture(new pl.Circle(V(0, 0), t.s), t.t === "log" ? { density: 1.2, friction: 0.7, filterCategoryBits: BIT.thing } : { density: 0.12, friction: 0.3, restitution: 0.4, filterCategoryBits: BIT.thing });
          b.setAwake(false); this.things.push({ b, t: t.t, s: t.s });
        } else if (t.t === "seesaw") { // 왼쪽이 조금 무거워서 혼자 있으면 늘 왼쪽 끝이 바닥에 닿아 있다
          const a = DMath.atan2(t.rise, t.w / 2), b = w.createDynamicBody({ position: V(t.x, t.y), angle: a, angularDamping: 1.5 });
          b.createFixture(new pl.Box(t.w / 2, 0.08), { density: 1.5, friction: 0.9, filterCategoryBits: BIT.land, filterMaskBits: BIT.car | BIT.rider | BIT.thing });
          b.createFixture(new pl.Circle(V(-t.w / 2 + 0.3, 0), 0.08), { density: 12, friction: 0.9, filterCategoryBits: BIT.land, filterMaskBits: BIT.car | BIT.rider | BIT.thing });
          const pin = w.createJoint(new pl.RevoluteJoint({ enableLimit: true, lowerAngle: -a, upperAngle: a, referenceAngle: 0 }, land, b, V(t.x, t.y)));
          this.things.push({ b, t: "seesaw", s: t.w / 2, h: t.h, x: t.x, y: t.y, pin, load: 0 });
        } else {
          const pw = t.w / t.n; let prev = land;
          for (let i = 0; i <= t.n; i++) {
            const at = V(t.x + pw * i, t.y - 0.08);
            const cur = i === t.n ? land : w.createDynamicBody({ position: V(t.x + pw * (i + 0.5), t.y - 0.08), angularDamping: 1 });
            if (i < t.n) { cur.createFixture(new pl.Box(pw / 2 + 0.03, 0.08), { density: 5, friction: 0.9, filterCategoryBits: BIT.land, filterMaskBits: BIT.car | BIT.rider | BIT.thing }); this.things.push({ b: cur, t: "plank", s: pw / 2 }); }
            w.createJoint(new pl.RevoluteJoint({}, prev, cur, at)); prev = cur;
          }
        }
      }
      // 그림 → 몸. 가장 낮은 점이 땅 바로 위에 오게 놓는다
      let low = car.rider[1] * C.U - 0.45;
      for (const s of car.strokes) for (let i = 1; i < s.p.length; i += 2) low = Math.min(low, s.p[i] * C.U - C.PEN);
      const ox = (this.ox = -C.PAD_W / 2), oy = (this.oy = 0.12 - low);
      const rx = car.rider[0] * C.U, ry = car.rider[1] * C.U;
      const carFix = { friction: 0.45, restitution: 0.08, density: 1, filterCategoryBits: BIT.car, filterMaskBits: BIT.land | BIT.thing | BIT.rider };
      const whFix = { friction: 1.5, restitution: 0.1, density: 0.9, filterCategoryBits: BIT.car, filterMaskBits: BIT.land | BIT.thing };
      const line = (body, p, cx, cy, fix) => {
        for (let i = 0; i < p.length; i += 2) {
          const x = p[i] * C.U - cx, y = p[i + 1] * C.U - cy;
          if (corner(p, i)) body.createFixture(new pl.Circle(V(x, y), C.PEN), { ...fix, density: 0.001 });
          if (!i) continue;
          const x0 = p[i - 2] * C.U - cx, y0 = p[i - 1] * C.U - cy, l = DMath.hypot(x - x0, y - y0);
          body.createFixture(new pl.Box(l / 2, C.PEN, V((x + x0) / 2, (y + y0) / 2), DMath.atan2(y - y0, x - x0)), fix);
        }
      };
      const B = (this.body = w.createDynamicBody({ position: V(ox + rx, oy + ry), angularDamping: 0.6 }));
      B.createFixture(new pl.Circle(V(0, -0.38), 0.1), { ...carFix, density: 12 }); // 운전석. 몸통을 안 그려도 이건 있다
      this.wheels = [];
      const wh = car.strokes.filter((s) => s.w);
      for (const s of car.strokes) {
        if (!s.w) { line(B, s.p, rx, ry, carFix); continue; }
        const [cx, cy] = center(s.p), W = w.createDynamicBody({ position: V(ox + cx, oy + cy) });
        line(W, s.p, cx, cy, whFix);
        w.createJoint(new pl.RevoluteJoint({ enableMotor: true, motorSpeed: -C.SPEED, maxMotorTorque: C.TORQUE / wh.length }, B, W, W.getPosition()));
        let far = 0; for (let i = 0; i < s.p.length; i += 2) far = Math.max(far, DMath.hypot(s.p[i] * C.U - cx, s.p[i + 1] * C.U - cy));
        this.wheels.push({ b: W, cx, cy, s, far });
      }
      const R = (this.rider = w.createDynamicBody({ position: V(ox + rx, oy + ry), angularDamping: 1.2 }));
      R.createFixture(new pl.Circle(V(0, 0.1), 0.3), { density: 0.9, friction: 0.7, restitution: 0.35, filterCategoryBits: BIT.rider, filterMaskBits: BIT.land | BIT.thing | BIT.car });
      R.createFixture(new pl.Circle(V(0, -0.18), 0.24), { density: 0.9, friction: 0.7, restitution: 0.35, filterCategoryBits: BIT.rider, filterMaskBits: BIT.land | BIT.thing | BIT.car });
      this.seat = w.createJoint(new pl.WeldJoint({}, B, R, B.getPosition()));
      const mine = new Set([B, R, ...this.wheels.map((k) => k.b)]);
      this.touch = 0;
      w.on("post-solve", (c, imp) => {
        const a = c.getFixtureA().getBody(), b = c.getFixtureB().getBody();
        if (!mine.has(a) && !mine.has(b)) return;
        this.touch = this.n;
        const v = imp.normalImpulses[0];
        if (v > 5 && this.events.length < 8) { const p = (mine.has(a) ? a : b).getPosition(); this.events.push({ t: "hit", v, x: p.x, y: p.y - 0.5 }); }
      });
    }
    get x() { return this.body.getPosition().x; }
    get time() { return this.endN * C.DT; } // 끝난 뒤 화면이 잠깐 더 돌아가는 시간은 빼고
    get kicksLeft() { return C.KICKS - this.kicks.length; }
    kick() {
      if (this.done || !this.kicksLeft || (this.kicks.length && this.n - this.kicks[this.kicks.length - 1] < 45)) return false;
      this.kicks.push(this.n);
      const all = [this.body, ...this.wheels.map((k) => k.b)]; if (this.riderOn) all.push(this.rider);
      for (const b of all) { const v = b.getLinearVelocity(); b.setAwake(true); b.setLinearVelocity(V(Math.max(v.x, 0) + 4.5, Math.max(v.y, 0) + 5)); }
      let a = this.body.getAngle() % (Math.PI * 2); if (a > Math.PI) a -= Math.PI * 2; if (a < -Math.PI) a += Math.PI * 2;
      this.body.setAngularVelocity(Math.max(-5, Math.min(5, -a * 2.2)));
      this.seatFree = this.n + 6; this.markN = this.n; this.events.push({ t: "kick" });
      return true;
    }
    step() {
      if (this.script && this.script.includes(this.n)) this.kick();
      for (const m of this.mud) for (const w of this.wheels) {
        const p = w.b.getPosition(); if (p.x < m.x || p.x > m.x + m.w || p.y - w.far > m.y) continue;
        const v = w.b.getLinearVelocity(), k = -C.MUD * w.far * w.far; w.b.applyForceToCenter(V(v.x * k, v.y * k), true);
      }
      this.world.step(C.DT, 8, 4); this.n++; if (!this.done) this.endN = this.n;
      for (const t of this.things) if (t.pin) { // 한순간 튄 힘은 봐주고, 0.1초쯤 이어지면 부러진다
        t.load += (t.pin.getReactionForce(60).length() - t.load) * 0.2;
        if (t.load > C.SEESAW_HOLD) this.snap(t);
      }
      if (!this.done && this.riderOn && this.n > (this.seatFree || 20)) {
        if (this.seat.getReactionForce(60).length() > C.RIDER_HOLD) {
          this.world.destroyJoint(this.seat); this.riderOn = false; this.riderX = this.rider.getPosition().x;
          this.events.push({ t: "lost" });
          this.maxX = Math.max(this.maxX, this.x); this.done = true;
        }
      }
      if (this.done) return;
      const x = this.x; if (x > this.maxX) this.maxX = x;
      if (this.body.getWorldVector(V(0, 1)).y < -0.3) this.flipN++;
      if (this.maxX > this.mark + 0.4) { this.mark = this.maxX; this.markN = this.n; }
      if (x >= C.GOAL) { this.maxX = C.GOAL; this.finished = true; this.done = true; }
      else if (this.n - this.markN > C.STUCK || this.n > C.MAX_STEPS) this.done = true;
    }
    snap(t) { // 시소가 두 동강 난다. 조각은 아무것에도 안 닿고 떨어지는 장식
      const b = t.b, a = b.getAngle(), v = b.getLinearVelocity(); t.pin = null;
      t.half = [-1, 1].map((k) => {
        const p = b.getWorldPoint(V((k * t.s) / 2, 0)), h = this.world.createDynamicBody({ position: V(p.x, p.y), angle: a, linearVelocity: V(v.x, v.y), angularVelocity: k * 1.5 });
        h.createFixture(new pl.Box(t.s / 2, 0.08), { density: 1, filterCategoryBits: BIT.thing, filterMaskBits: 0 }); return h;
      });
      this.world.destroyBody(b); this.events.push({ t: "snap", x: t.x, y: t.y });
    }
    get stuck() { return this.done ? 1 : (this.n - this.markN) / C.STUCK; }
  }

  return { C, ORDER, MORE, TRAPS, makeCourse, heightAt, Run, encode, decode, simplify, toStroke, strokeLen, inkUsed, center, roundness, closed };
});
