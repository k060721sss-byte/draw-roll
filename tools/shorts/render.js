// 장면표를 게임 물리·그림 그대로 한 프레임씩 그린다. window.seg(i)로 준비하고 window.next()가 프레임(jpeg)과 소리 이벤트를 돌려준다
(function () {
  const S = Sim, { C } = S, W = 1080, H = 1920, FPS = 60, INK = Art.INK, cv = document.getElementById("c"), g = cv.getContext("2d");
  const course = S.makeCourse(0), COL = { y: "#ffe14a", r: "#ff6a55" };
  const ZONE = { alley: "동네 골목", bumps: "과속방지턱 단지", climb: "오르막", tunnel: "굴다리", stairs: "계단", ice: "빙판", walls: "상자 골목", pits: "구덩이", bridge: "흔들다리", mountain: "마지막 산" };
  // ?lang=en 이면 EDL_EN(자막)과 게임 영어 사전(표지판)으로 바꿔 그린다
  const en = new URLSearchParams(location.search).get("lang") === "en", tr = (s) => { if (!en) return s; const v = EDL_EN[s] || EN[s]; if (!v) throw Error("번역 없음: " + s); return v; };
  let rs = 7; const rnd = () => ((rs = (rs * 16807) % 2147483647) / 2147483647);
  let e, f, total, plan, run, car, skin, cam, sparks, shake, ev, kicked;

  function out(s, x, y, size, color, font, o) {
    o = o || {}; g.save(); g.translate(x, y); if (o.scale) g.scale(o.scale, o.scale);
    g.font = `${size}px "${font || "Jua"}"`; g.textAlign = o.align || "center"; g.textBaseline = "middle"; g.lineJoin = "round";
    g.strokeStyle = INK; g.lineWidth = o.lw || size * 0.13; g.strokeText(s, 0, 0); g.fillStyle = color; g.fillText(s, 0, 0); g.restore();
  }
  const target = () => { const b = run.body.getPosition(), z = W / 13; return { x: b.x + 1.6, y: b.y + 0.3, z }; };
  function step() {
    run.step();
    const p = target(); cam.x += (p.x - cam.x) * 0.14; cam.y += (p.y - cam.y) * 0.1; shake *= 0.86;
    for (const s of sparks) { s.x += s.vx / 60; s.y += s.vy / 60; s.a -= 1 / 30; } sparks = sparks.filter((s) => s.a > 0);
    for (const k of run.events) {
      const y = run.body.getPosition().y;
      if (k.t === "hit") { ev.push(["hit", k.v]); if (k.v > 9) shake = Math.min(0.22, k.v / 110); for (let i = 0; i < 3; i++) puff(k.x, k.y); }
      if (k.t === "kick") { ev.push(["kick"]); kicked = 34; shake = 0.2; for (let i = 0; i < 12; i++) puff(run.x - 1.5, y - 0.6); }
      if (k.t === "lost") { ev.push(["lost"]); shake = 0.3; }
    }
    run.events.length = 0; if (kicked) kicked--;
  }
  const puff = (x, y) => sparks.length < 80 && sparks.push({ x, y, vx: rnd() * 3 - 2.5, vy: rnd() * 2.5, a: 1, r: 0.1 + rnd() * 0.16 });

  window.seg = async (i) => {
    await Promise.all([document.fonts.load('40px "Jua"', "가"), document.fonts.load('40px "Bagel Fat One"', "가")]);
    e = EDL[i]; f = 0; rs = 7 + i; ev = []; sparks = []; shake = 0; kicked = 0; const d = S.decode(e.code); car = d.car; skin = Art.skin(car); run = null;
    if (e.t === "ride") {
      run = new S.Run(car, course, d.kicks); const from = e.parts[0][0]; plan = [];
      while (run.n < from - 90) { run.step(); run.events.length = 0; }
      cam = { ...target(), w: W, h: H }; ev = [];
      // 끝난 뒤에는 run.step()이 n만 올리며 물리는 계속 돈다
      for (let k = 0; k < 90; k++) step(); ev = []; sparks = []; kicked = 0; shake = 0;
      for (const [a, b, sp] of e.parts) { const nf = Math.round((b - a) / sp); for (let k = 0; k < nf; k++) plan.push([a + ((b - a) * (k + 1)) / nf, sp]); }
      total = plan.length;
    } else { total = Math.round(e.dur * FPS); cam = { x: 0, y: 2.5, z: 122, w: W, h: H }; }
    return total;
  };
  const len = (p) => { let s = 0; for (let i = 2; i < p.length; i += 2) s += Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]); return s; };
  function drawPad(q, u) { // 게임의 그리기 칸. u = 0~1 만큼 그려진 상태
    q.fillStyle = "rgba(255,255,255,.88)"; q.strokeStyle = INK; q.lineWidth = 0.05; q.setLineDash([0.18, 0.14]); q.beginPath(); q.roundRect(-3, 0.02, 6, 5, 0.25); q.fill(); q.stroke(); q.setLineDash([]);
    q.save(); q.translate(-3, 0);
    const all = car.strokes, tot = all.reduce((s, k) => s + len(k.p), 0); let left = u * tot, done = [], cur = null;
    for (const s of all) { const l = len(s.p); if (left >= l - 1e-6) { done.push(s); left -= l; } else { cur = s; break; } }
    Art.drawStill(q, Art.skin({ rider: car.rider, strokes: done }));
    if (cur) {
      const p = cur.p; let x = p[0], y = p[1]; q.strokeStyle = cur.w ? "#3f7bff" : "#ff4d3d"; q.lineWidth = 0.2; q.lineJoin = q.lineCap = "round"; q.beginPath(); q.moveTo(x * C.U, y * C.U);
      for (let i = 2; i < p.length && left > 0; i += 2) { const l = Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]), k = Math.min(1, left / l); x = p[i - 2] + (p[i] - p[i - 2]) * k; y = p[i - 1] + (p[i + 1] - p[i - 1]) * k; q.lineTo(x * C.U, y * C.U); left -= l; }
      q.stroke(); q.save(); q.translate(x * C.U, y * C.U); q.rotate(-0.7); // 연필
      q.lineWidth = 0.06; q.strokeStyle = INK; q.fillStyle = "#fff1c9"; q.beginPath(); q.moveTo(0, 0); q.lineTo(-0.16, 0.4); q.lineTo(0.16, 0.4); q.closePath(); q.fill(); q.stroke();
      q.fillStyle = "#ffcf33"; q.beginPath(); q.rect(-0.16, 0.4, 0.32, 1.3); q.fill(); q.stroke(); q.restore();
    }
    q.restore();
  }
  function hud(sec) {
    // 제목 (처음부터 끝까지 고정)
    g.font = '122px "Bagel Fat One"'; const a = tr("네모 바퀴"), b = en ? "" : "로", wa = g.measureText(a).width, wb = g.measureText(b).width, x0 = W / 2 - (wa + wb) / 2;
    out(a, x0, 235, 122, COL.y, "Bagel Fat One", { align: "left", lw: 15 }); out(b, x0 + wa, 235, 122, "#fff", "Bagel Fat One", { align: "left", lw: 15 });
    out(tr("집까지 500m"), W / 2, 367, 122, "#fff", "Bagel Fat One", { lw: 15 });
    // 진행 막대 + 거리
    const m = run ? Math.max(0, Math.min(500, run.maxX)) : e.t === "card" ? 500 : 0, L = 130, R = 950, y = 482;
    g.lineWidth = 7; g.strokeStyle = INK; g.fillStyle = "#fff"; g.beginPath(); g.roundRect(L, y - 14, R - L, 28, 14); g.fill(); g.stroke();
    if (m > 8) { g.fillStyle = "#ff4d3d"; g.beginPath(); g.roundRect(L + 4, y - 10, (R - L - 8) * m / 500, 20, 10); g.fill(); }
    g.lineWidth = 6; g.fillStyle = "#fff"; g.beginPath(); g.rect(R - 6, y - 26, 48, 42); g.fill(); g.stroke(); g.fillStyle = "#ff4d3d"; g.beginPath(); g.moveTo(R - 18, y - 24); g.lineTo(R + 18, y - 58); g.lineTo(R + 54, y - 24); g.closePath(); g.fill(); g.stroke();
    if (e.t !== "card") {
      g.font = '46px "Jua"'; g.fillStyle = INK; g.beginPath(); g.roundRect(L - 6, 530, 190, 70, 35); g.fill(); g.fillStyle = "#fff"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(en ? "Car " + e.no : e.no + "번째 차", L + 89, 567);
    }
    if (run) {
      out(Math.floor(m) + "m", W / 2, 592, 118, "#fff", "Bagel Fat One", { lw: 14 });
      const sp = plan[Math.min(f, total - 1)][1]; if (sp > 1.3) { g.font = '40px "Jua"'; g.fillStyle = "rgba(29,27,34,.75)"; g.textAlign = "right"; g.fillText("x" + sp, R + 40, 567); }
      if (e.circle && sec > e.circle) { const k = Math.min(1, (sec - e.circle) / 0.25); g.strokeStyle = "#f0321e"; g.lineWidth = 12; g.lineCap = "round"; g.beginPath(); g.ellipse(W / 2, 592, 190, 86, -0.05, -2, -2 + Math.PI * 2.08 * k); g.stroke(); }
    }
    for (const [s, t, str, c] of e.caps) if (sec >= s && sec < t) {
      const k = Math.min(1, (sec - s) / 0.13), sc = 0.8 + 0.2 * k + Math.sin(k * Math.PI) * 0.08;
      tr(str).split("\n").forEach((l, i) => { g.font = '104px "Jua"'; const fit = Math.min(1, 960 / g.measureText(l).width); out(l, W / 2, 1345 + i * 122, 104 * fit, COL[c] || "#fff", "Jua", { scale: sc, lw: 13 }); });
    }
    if (kicked && run) out(tr("뻥!"), 250, 850, 130, COL.y, "Bagel Fat One", { scale: 0.8 + (34 - kicked) / 100 });
  }
  window.next = (want) => {
    const sec = f / FPS;
    if (run) while (window.__n(run) < Math.round(plan[f][0])) step();
    if (want !== false) {
      g.setTransform(1, 0, 0, 1, 0, 0); const j = (rnd() - 0.5) * shake;
      Art.scene(g, { ...cam, x: cam.x + j, y: cam.y + j }, course, run, { zoneName: (k) => tr(ZONE[k]), best: 0, world(q) {
        if (run) { Art.drawRun(q, run, skin); for (const p of sparks) { q.globalAlpha = p.a; Art.dot(q, p.x, p.y, p.r, "#fff"); } q.globalAlpha = 1; }
        else if (e.t === "draw") drawPad(q, Math.min(1, sec / (e.dur - 0.45)));
      } });
      if (e.t === "card") {
        g.fillStyle = "#fff"; g.strokeStyle = INK; g.lineWidth = 10; g.beginPath(); g.roundRect(110, 570, 860, 640, 48); g.fill(); g.stroke();
        g.save(); g.translate(W / 2, 1000); g.scale(135, -135); g.translate(-3, -1.55); Art.drawStill(g, skin); g.restore();
        out(tr(e.big), W / 2, 668, 128, COL.y, "Bagel Fat One", { lw: 15 });
        g.font = '44px "Jua"'; g.fillStyle = INK; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(tr("네모 바퀴로 집까지 걸린 시간"), W / 2, 1168);
      }
      hud(sec);
    }
    const o = { ev: ev.slice(), v: run ? run.body.getLinearVelocity().length() : -1, m: run ? run.maxX : 0, on: run ? run.riderOn : null }; ev.length = 0; f++;
    o.img = want === false ? "" : cv.toDataURL("image/jpeg", 0.94).slice(23); return o;
  };
  window.__n = (r) => r.n;
})();
