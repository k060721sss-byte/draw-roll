// 그린 대로 굴러감: 그림. 전부 캔버스로 그리고 이미지 파일은 쓰지 않는다. (m 단위, y는 위가 +)
window.Art = (function () {
  const { C } = Sim, INK = "#1d1b22", TAU = Math.PI * 2;
  // 구간마다 하늘·땅 색, 표지판 이름, 거기서 멈췄을 때 한마디
  const LOOK = {
    start: ["#8fd6ff", "#74cc78"], home: ["#ffb48a", "#74cc78"],
    alley: ["#8fd6ff", "#74cc78"], bumps: ["#a5defa", "#8d8a99"], climb: ["#86d3f2", "#5dbb72"],
    tunnel: ["#ffe2a6", "#c9a36b"], stairs: ["#cfd4ff", "#a7a3bd"], ice: ["#dcf4ff", "#a9e4f7"],
    walls: ["#ffd3a8", "#e58f4e"], pits: ["#ffc9b8", "#a86b4c"], bridge: ["#a8ead0", "#4fa57a"], mountain: ["#c3b3ff", "#7a68c4"],
    washboard: ["#f6d9a0", "#b98a5e"], ledges: ["#bfe3ef", "#8b93a7"], valley: ["#ffd0dc", "#5f9e6e"], logs: ["#c9ecc0", "#6f8f4e"],
    jumps: ["#ffe48a", "#e0705a"], dunes: ["#ffdf9e", "#ecc068"], seesaw: ["#b9f0e0", "#63c08a"], balls: ["#ffc6ea", "#b58ad6"],
    crawl: ["#d7e8b0", "#94a05a"], steep: ["#ffcfa1", "#c4704f"], mud: ["#d9e6ea", "#9c8a5e"],
  };
  const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const mix = (a, b, t) => { const p = rgb(a), q = rgb(b); return `rgb(${p.map((v, i) => Math.round(v + (q[i] - v) * t))})`; };

  function pathOf(p, cx, cy) {
    const P = new Path2D();
    for (let i = 0; i < p.length; i += 2) P[i ? "lineTo" : "moveTo"](p[i] * C.U - cx, p[i + 1] * C.U - cy);
    if (Sim.closed(p)) P.closePath();
    return P;
  }
  // 그림 하나를 그릴 준비 (바퀴는 축이 (0,0), 몸통은 운전자가 (0,0))
  function skin(car) {
    const rx = car.rider[0] * C.U, ry = car.rider[1] * C.U;
    return {
      body: car.strokes.filter((s) => !s.w).map((s) => ({ path: pathOf(s.p, rx, ry), fill: Sim.closed(s.p) })),
      wheels: car.strokes.filter((s) => s.w).map((s) => {
        const [cx, cy] = Sim.center(s.p); let far = 0, ang = 0;
        for (let i = 0; i < s.p.length; i += 2) { const x = s.p[i] * C.U - cx, y = s.p[i + 1] * C.U - cy, d = Math.hypot(x, y); if (d > far) { far = d; ang = Math.atan2(y, x); } }
        return { path: pathOf(s.p, cx, cy), fill: Sim.closed(s.p), cx, cy, far, ang };
      }),
      rx, ry,
    };
  }
  function pen(g, path, color, fill) {
    g.lineJoin = g.lineCap = "round";
    if (fill) { g.fillStyle = fill; g.fill(path); }
    g.strokeStyle = INK; g.lineWidth = C.PEN * 2 + 0.1; g.stroke(path);
    g.strokeStyle = color; g.lineWidth = C.PEN * 2 - 0.04; g.stroke(path);
  }
  const at = (g, x, y, a, f) => { g.save(); g.translate(x, y); g.rotate(a); f(); g.restore(); };
  function dot(g, x, y, r, c, w) { g.beginPath(); g.arc(x, y, r, 0, TAU); if (c) { g.fillStyle = c; g.fill(); } if (w) { g.strokeStyle = INK; g.lineWidth = w; g.stroke(); } }

  const drawBody = (g, sk) => sk.body.forEach((b) => pen(g, b.path, "#ff4d3d", b.fill && "rgba(255,255,255,.35)"));
  function drawWheel(g, w) {
    pen(g, w.path, "#3f7bff", w.fill && "#ffe066");
    g.strokeStyle = INK; g.lineWidth = 0.07; g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(w.ang) * w.far, Math.sin(w.ang) * w.far); g.stroke();
    dot(g, 0, 0, 0.11, "#fff", 0.06);
  }
  // 운전자: 하얀 덩어리 + 노란 헬멧. mood: calm | scared | lost
  function drawRider(g, mood) {
    g.lineJoin = "round"; g.strokeStyle = INK; g.lineWidth = 0.07;
    g.beginPath(); g.ellipse(0, -0.1, 0.32, 0.36, 0, 0, TAU); g.fillStyle = "#fff"; g.fill(); g.stroke();
    g.beginPath(); g.arc(0, 0.12, 0.34, -0.12, Math.PI + 0.12); g.closePath(); g.fillStyle = "#ffcf33"; g.fill(); g.stroke();
    g.beginPath(); g.moveTo(0.1, 0.09); g.lineTo(0.46, 0.06); g.stroke();
    if (mood === "lost") {
      g.lineWidth = 0.05; for (const x of [0.02, 0.2]) { g.beginPath(); g.moveTo(x - 0.05, -0.02); g.lineTo(x + 0.05, -0.12); g.moveTo(x + 0.05, -0.02); g.lineTo(x - 0.05, -0.12); g.stroke(); }
    } else for (const x of [0.03, 0.2]) dot(g, x, -0.06, mood === "scared" ? 0.06 : 0.042, INK);
    if (mood === "calm") { g.lineWidth = 0.045; g.beginPath(); g.moveTo(0.06, -0.22); g.lineTo(0.18, -0.22); g.stroke(); }
    else dot(g, 0.12, -0.25, 0.065, INK);
  }
  // 아직 안 굴린 그림 (그리는 칸 왼쪽 아래가 원점)
  function drawStill(g, sk) {
    at(g, sk.rx, sk.ry, 0, () => drawBody(g, sk));
    sk.wheels.forEach((w) => at(g, w.cx, w.cy, 0, () => drawWheel(g, w)));
    at(g, sk.rx, sk.ry, 0, () => drawRider(g, "calm"));
  }
  function drawRun(g, run, sk) {
    const b = run.body.getPosition(), r = run.rider.getPosition();
    at(g, b.x, b.y, run.body.getAngle(), () => drawBody(g, sk));
    run.wheels.forEach((w, i) => { const p = w.b.getPosition(); at(g, p.x, p.y, w.b.getAngle(), () => drawWheel(g, sk.wheels[i])); });
    at(g, r.x, r.y, run.rider.getAngle(), () => drawRider(g, run.riderOn ? (run.n - run.touch > 14 || run.flipN && run.body.getWorldVector(new planck.Vec2(0, 1)).y < 0 ? "scared" : "calm") : "lost"));
  }

  // y가 뒤집힌 화면에 글자를 똑바로
  function text(g, s, x, y, size, color, align) {
    g.save(); g.translate(x, y); g.scale(size / 40, -size / 40); g.font = '40px "Jua", sans-serif'; g.textAlign = align || "center"; g.textBaseline = "middle"; g.fillStyle = color; g.fillText(s, 0, 0); g.restore();
  }
  function sign(g, x, y, s) {
    g.font = '40px "Jua", sans-serif'; const w = (g.measureText(s).width / 40) * 0.62 + 0.6;
    g.fillStyle = INK; g.fillRect(x - 0.08, y - 0.2, 0.16, 2.3);
    g.fillStyle = "#fff"; g.strokeStyle = INK; g.lineWidth = 0.12; g.beginPath(); g.roundRect(x - w / 2, y + 1.9, w, 1.05, 0.2); g.fill(); g.stroke();
    text(g, s, x, y + 2.42, 0.62, INK);
  }
  function flag(g, x, y, s) {
    g.strokeStyle = INK; g.lineWidth = 0.1; g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 3.4); g.stroke();
    g.fillStyle = "#ff4d3d"; g.beginPath(); g.moveTo(x, y + 3.4); g.lineTo(x + 2.6, y + 2.9); g.lineTo(x, y + 2.4); g.closePath(); g.fill(); g.stroke();
    text(g, s, x + 0.15, y + 2.9, 0.42, "#fff", "left");
  }
  function house(g, x, y) {
    g.strokeStyle = INK; g.lineWidth = 0.16; g.lineJoin = "round";
    g.fillStyle = "#fff"; g.beginPath(); g.rect(x, y, 6, 3.8); g.fill(); g.stroke();
    g.fillStyle = "#ff4d3d"; g.beginPath(); g.moveTo(x - 0.8, y + 3.8); g.lineTo(x + 3, y + 6.8); g.lineTo(x + 6.8, y + 3.8); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = "#3f7bff"; g.beginPath(); g.rect(x + 0.8, y, 1.5, 2.5); g.fill(); g.stroke();
    g.fillStyle = "#ffe066"; g.beginPath(); g.rect(x + 3.4, y + 1.2, 1.7, 1.4); g.fill(); g.stroke();
  }
  function tree(g, x, y, k) {
    g.fillStyle = INK; g.fillRect(x - 0.1, y - 0.2, 0.2, 1.4 * k);
    dot(g, x, y + 2 * k, 0.95 * k, "#3fa566", 0.1);
  }

  // 풍경 전체. cam = {x, y, z(px/m), w, h}
  function scene(g, cam, course, run, opt) {
    const { w, h, z } = cam, L = cam.x - w / 2 / z - 1, R = cam.x + w / 2 / z + 1, B = cam.y - h / 2 / z - 1;
    const zs = course.zones; let i = 0; while (i < zs.length - 1 && zs[i + 1].x <= cam.x) i++;
    const next = zs[i + 1], near = next ? Math.max(0, 1 - (next.x - cam.x) / 8) : 0;
    g.fillStyle = mix(LOOK[zs[i].key][0], LOOK[next ? next.key : "home"][0], near); g.fillRect(0, 0, w, h);
    // 해, 구름, 먼 산 (천천히 움직인다)
    dot(g, w * 0.82, h * 0.2, Math.min(w, h) * 0.075, "#fff6c9");
    g.fillStyle = "rgba(255,255,255,.75)";
    for (let k = 0; k < 4; k++) { const s = Math.min(w, h) * 0.05, x = ((((k * 0.37 * (w + 300) - cam.x * 6) % (w + 300)) + w + 300) % (w + 300)) - 150, y = h * (0.13 + 0.09 * ((k * 2) % 3)); g.beginPath(); g.ellipse(x, y, s * 2, s * 0.62, 0, 0, TAU); g.ellipse(x + s * 0.4, y - s * 0.5, s, s * 0.7, 0, 0, TAU); g.fill(); }
    for (const [par, amp, base, a] of [[0.12, 0.09, 0.5, 0.35], [0.25, 0.06, 0.6, 0.55]]) {
      g.fillStyle = `rgba(255,255,255,${a})`; g.beginPath(); g.moveTo(0, h);
      for (let x = 0; x <= w + 12; x += 12) { const u = (x + cam.x * z * par) / 170; g.lineTo(x, h * (base + amp * (Math.sin(u) * 0.6 + Math.sin(u * 2.3 + 1) * 0.4))); }
      g.lineTo(w, h); g.fill();
    }
    g.save(); g.translate(w / 2, h / 2); g.scale(z, -z); g.translate(-cam.x, -cam.y);
    for (let x = Math.ceil(L / 9) * 9; x < R + 2; x += 9) { if (x > -9 && x < 9) continue; // 그리는 칸 자리는 비운다
      const k = Math.floor((x + 40) / 50), key = x < 0 ? "start" : (course.order[Math.floor(x / 50)] || "home"); if (k >= 0 && !["stairs", "bridge", "pits", "ice", "bumps", "walls", "tunnel", "washboard", "ledges", "logs", "jumps", "dunes", "seesaw", "balls", "crawl", "steep", "mud"].includes(key) && (x * 7) % 4 < 3) tree(g, x + ((x * 13) % 5), Sim.heightAt(course, x + ((x * 13) % 5)), 0.8 + ((x * 11) % 7) / 10); }
    zs.forEach((q) => { const x = q.x + (q.x ? 3 : 9); if (q.key !== "start" && q.key !== "home" && x > L - 3 && x < R + 3) sign(g, x, Sim.heightAt(course, x), opt.zoneName(q.key)); });
    if (C.GOAL + 14 > L && C.GOAL < R) house(g, C.GOAL + 6, course.homeY);
    if (opt.best && opt.best < C.GOAL && opt.best > L - 4 && opt.best < R) flag(g, opt.best, Sim.heightAt(course, opt.best), opt.bestText);
    const things = (roof) => { if (run) for (const t of run.things) {
      if ((t.t === "roof" || t.t === "seesaw") !== roof) continue; // 천장·시소는 땅 뒤에 그린다
      const p = t.half ? { x: t.x, y: t.y } : t.b.getPosition(); if (p.x < L - t.s || p.x > R + t.s) continue;
      if (t.t === "seesaw") { g.fillStyle = "#3f7bff"; g.strokeStyle = INK; g.lineWidth = 0.1; g.beginPath(); g.moveTo(t.x, t.y); g.lineTo(t.x + 0.6, t.y - t.h); g.lineTo(t.x - 0.6, t.y - t.h); g.closePath(); g.fill(); g.stroke(); }
      if (t.half) { for (const h of t.half) at(g, h.getPosition().x, h.getPosition().y, h.getAngle(), () => { g.fillStyle = "#ff8f6b"; g.lineWidth = 0.09; g.beginPath(); g.rect(-t.s / 2, -0.09, t.s, 0.18); g.fill(); g.stroke(); }); continue; }
      at(g, p.x, p.y, t.b.getAngle(), () => {
        g.strokeStyle = INK; g.lineWidth = 0.09; g.beginPath();
        if (t.t === "roof") { // 천장: 기둥은 뒤에, 아랫면엔 경고 줄무늬
          g.fillStyle = "#a9845a"; for (const x of [-t.s + 0.5, t.s - 0.5]) { g.beginPath(); g.rect(x - 0.25, -5, 0.5, 5); g.fill(); g.stroke(); }
          g.fillStyle = "#c9a36b"; g.beginPath(); g.rect(-t.s, -0.6, t.s * 2, 1.2); g.fill(); g.stroke();
          for (let x = -t.s, i = 0; x < t.s - 0.01; x += 0.5, i++) { g.fillStyle = i % 2 ? INK : "#ffe066"; g.fillRect(x, -0.6, Math.min(0.5, t.s - x), 0.28); }
          g.beginPath(); g.rect(-t.s, -0.6, t.s * 2, 1.2); g.stroke();
        } else if (t.t === "box") { g.fillStyle = "#e8b06a"; g.rect(-t.s + 0.04, -t.s + 0.04, t.s * 2 - 0.08, t.s * 2 - 0.08); g.fill(); g.stroke(); g.fillStyle = "#fff1c9"; g.fillRect(-0.1, -t.s + 0.08, 0.2, t.s * 2 - 0.16); }
        else if (t.t === "log") { dot(g, 0, 0, t.s - 0.04, "#d9a566", 0.12); g.lineWidth = 0.05; for (const k of [0.62, 0.3]) { g.beginPath(); g.arc(0, 0, t.s * k, 0.3, TAU - 0.3); g.stroke(); } }
        else if (t.t === "ball") { dot(g, 0, 0, t.s - 0.04, ["#ff4d3d", "#ffe066", "#3f7bff", "#fff"][Math.round(t.s * 1000) % 4], 0.08); g.strokeStyle = "rgba(255,255,255,.8)"; g.lineWidth = 0.07; g.beginPath(); g.arc(0, 0, t.s * 0.58, 1.9, 2.8); g.stroke(); }
        else { g.fillStyle = t.t === "seesaw" ? "#ff8f6b" : "#c98d4f"; g.rect(-t.s, -0.09, t.s * 2, 0.18); g.fill(); g.stroke(); }
      });
    } };
    things(true);
    // 땅
    zs.forEach((q, k) => {
      const e = zs[k + 1] ? zs[k + 1].x : 1e4; if (e < L || q.x > R) return;
      g.fillStyle = LOOK[q.key][1]; g.beginPath(); g.moveTo(q.pts[0][0], B); q.pts.forEach((p) => g.lineTo(p[0], p[1])); g.lineTo(q.pts[q.pts.length - 1][0] + 0.03, B); g.fill();
    });
    for (const m of course.things) if (m.t === "mud" && m.x < R && m.x + m.w > L) { // 진흙: 얕은 웅덩이를 채우고 거품을 찍는다
      g.fillStyle = "#6b4a2f"; g.beginPath(); g.moveTo(m.x + 0.27, m.y); g.lineTo(m.x + m.w - 0.27, m.y); g.lineTo(m.x + m.w - 1.5, m.y - 0.4); g.lineTo(m.x + 1.5, m.y - 0.4); g.fill();
      for (let k = 1; k < m.w - 1; k += 1.7) dot(g, m.x + k + 0.4, m.y - 0.02, 0.1 + ((k * 10) % 3) * 0.04, "#8a6443", 0.05);
    }
    const pts = course.pts; g.beginPath(); let on = false;
    for (let k = 0; k < pts.length; k++) { if ((pts[k + 1] || pts[k])[0] < L || (pts[k - 1] || pts[k])[0] > R) continue; g[on ? "lineTo" : "moveTo"](pts[k][0], pts[k][1]); on = true; }
    g.lineJoin = g.lineCap = "round"; g.strokeStyle = INK; g.lineWidth = 0.16; g.stroke();
    things(false);
    if (opt.world) opt.world(g);
    g.restore();
  }
  return { INK, LOOK, skin, scene, drawStill, drawRun, at, dot };
})();
