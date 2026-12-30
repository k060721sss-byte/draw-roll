// 그린 대로 굴러감: 화면 흐름 (처음 → 그리기 → 굴리기 → 결과), 저장, 도전장, 소리
(function () {
  const S = Sim, { C } = S, $ = (id) => document.getElementById(id), t = window.tr;
  const cv = $("c"), g = cv.getContext("2d");
  const f = (s, o) => t(s).replace(/\{(\w+)\}/g, (_, k) => o[k]);

  const ZONE = { alley: "동네 골목", bumps: "과속방지턱 단지", climb: "오르막", tunnel: "굴다리", stairs: "계단", ice: "빙판", walls: "상자 골목", pits: "구덩이", bridge: "흔들다리", mountain: "마지막 산",
    washboard: "빨래판 언덕", ledges: "축대", valley: "골짜기", logs: "통나무 숲", jumps: "점프대", dunes: "모래 언덕", seesaw: "시소 다리", balls: "공 웅덩이", crawl: "개구멍", steep: "깔딱고개", mud: "진흙탕" };
  const FAIL = {
    alley: "동네를 못 벗어났습니다.", bumps: "과속도 안 했는데 방지턱에 졌습니다.", climb: "오르막은 그림보다 가팔랐습니다.",
    tunnel: "높이 제한 표지판은 장식이 아니었습니다.", stairs: "계단은 원래 걸어가는 곳입니다.", ice: "움직이긴 했는데 앞으로는 아니었습니다.",
    walls: "택배 상자에 막혔습니다. 남의 것입니다.", pits: "구덩이가 마음에 드셨나 봅니다.", bridge: "다리는 멀쩡했습니다. 차가 문제였습니다.", mountain: "집이 보이는 곳에서 멈췄습니다.",
    washboard: "빨래는 안 했는데 탈탈 털렸습니다.", ledges: "내려가는 건 잘했습니다. 머리가 문제였습니다.", valley: "골짜기에 자리를 잡으셨습니다.", logs: "바퀴보다 통나무가 더 잘 굴러갔습니다.",
    jumps: "점프대는 있었는데 점프는 없었습니다.", dunes: "모래가 차를 마음에 들어 합니다.", seesaw: "시소는 원래 둘이 타는 겁니다.", balls: "공놀이가 길어졌습니다.",
    crawl: "개구멍에는 큰 바퀴가 안 들어갑니다.", steep: "큰 바퀴일수록 고개에서 숨이 찹니다.", mud: "진흙이 바퀴를 놓아주지 않습니다.",
  };
  const kind = (day) => (day < 2 ? "fixed" : day > C.RANDOM ? "random" : "daily");
  const ROAD = { daily: "오늘의 길", random: "랜덤 길" }; // 랜덤 길은 없앴다. 예전에 보낸 도전장만 열린다
  // 면허증: [이름, 조건, 판정(run, 정보)]
  const DEX = [
    ["출발 못 함", "3m도 못 가기", (r) => r.maxX < 3],
    ["썰매 면허", "바퀴 없이 10m", (r, i) => !i.wheels && r.maxX >= 10],
    ["외발 면허", "바퀴 하나로 100m", (r, i) => i.wheels === 1 && r.maxX >= 100],
    ["네모 면허", "각진 바퀴로만 150m", (r, i) => i.wheels && i.angular && r.maxX >= 150],
    ["지네 면허", "바퀴 다섯 개 이상으로 200m", (r, i) => i.wheels >= 5 && r.maxX >= 200],
    ["절약 면허", "잉크 절반도 안 쓰고 200m", (r, i) => i.ink < C.INK / 2 && r.maxX >= 200],
    ["중도 하차", "150m 넘게 가서 운전자 떨어뜨리기", (r) => !r.riderOn && r.maxX >= 150],
    ["뒤집힌 면허", "뒤집힌 채 10초 버티고 100m 넘기", (r) => r.flipN >= 600 && r.maxX >= 100],
    ["귀가 면허", "집에 도착", (r) => r.finished],
    ["발길질 면허", "발로 세 번 다 차고 집에 도착", (r) => r.finished && !r.kicksLeft],
    ["발 안 쓰는 면허", "발로 안 차고 집에 도착", (r) => r.finished && !r.kicks.length],
    ["칼퇴 면허", "60초 안에 집에 도착", (r) => r.finished && r.time < 60],
    ["오늘의 면허", "오늘의 길로 집에 도착", (r) => r.finished && kind(r.course.day) === "daily"],
    ["도장 깨기", "친구 도전장을 받고 이기기", null],
  ];

  // ── 저장 ──
  const KEY = "5bunman.drawroll";
  let store = { best: {}, dex: [], mute: false, car: null };
  try { const v = JSON.parse(localStorage.getItem(KEY)); if (v && typeof v === "object") store = Object.assign(store, v); } catch (e) {}
  if (store.v !== 3) { store.v = 3; store.best = {}; store.dex = store.dex.filter((n) => n !== 6 && n !== 9); } // 규칙이 바뀌기 전 기록은 비교가 안 돼서 지운다. 6·9번 면허는 조건이 새로 바뀌었다
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(store)); } catch (e) {} };
  const today = () => +new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10).replace(/-/g, "");
  const fixed = () => (today() < C.SEASON2 ? 0 : 1); // 지금 "집까지 500m"가 몇 번 길인가
  const better = (a, b) => !b || (a.time && b.time ? a.time < b.time : a.time ? true : b.time ? false : a.m > b.m);
  const mark = (r) => ({ m: r.maxX, time: r.finished ? r.time : 0 });
  const markText = (k) => (k.time ? f("집까지 {s}초", { s: k.time.toFixed(1) }) : Math.floor(k.m) + "m");

  // ── 상태 ──
  const blank = () => ({ rider: [125, 125], strokes: [] });
  let screen = "title", day = 0, course = S.makeCourse(0), car = blank(), skin = Art.skin(car), tool = "body";
  let run = null, ghost = null, gskin = null, friend = null, ending = 0, drop = 0, speed = 1, demoI = 0, slow = 0, last = null;
  let W = 0, H = 0, dpr = 1; const cam = { x: 0, y: 2, z: 40, w: 0, h: 0 };
  let live = null, dragRider = false, sparks = [], shake = 0;
  // 봇 막기: 선마다 손이 지나간 자리와 시간을 같이 둔다 (서버의 human.mjs가 본다). 이게 없던 때 그린 그림은 랭킹에 못 올린다
  let ink = [], pass = null, auto = !!navigator.webdriver;
  const byHand = () => ink.length === car.strokes.length && ink.every(Boolean), trust = (e) => { if (e && e.isTrusted === false) auto = true; };
  function load() { const c = store.car && S.decode(store.car); car = c ? c.car : blank(); ink = Array.isArray(store.ink) && store.ink.length === car.strokes.length ? store.ink.slice() : car.strokes.map(() => null); }
  load(); skin = Art.skin(car);

  // 처음 화면에서 굴러가는 차: 네모, 달걀, 다섯 바퀴, 큰 바퀴
  const DEMO = ["AQAAAAB9bAADAAUqMtAy0FgqWCoygAVcPio_KQ1cDFw-gAXRPp4_ng3QDNE-", "AQAAAAB9bAADAAUqMtAy0FgqWCoygBloKmcwYzddPFVATENDRDlDMEAoPCI3HjAdKh4jIh0oFzATORBDD0wQVRNdF2MdZyNoKoAZ3SrcMNg30jzKQMFDt0SuQ6VAnTyXN5MwkiqTI5cdnRelE64Qtw_BEMoT0hfYHdwj3So", "AQAAAAB9UwAGAAIqP9A_gBNBKj8yOzg1Pi5AJkAePhg4FDITKhQiGBseFiYTLhM1FjsbPyJBKoATaippMmU4Xz5XQE9ASD5COD4yPCo-IkIbSBZPE1cTXxZlG2kiaiqAE5QqkzKPOIg-gUB5QHI-azhnMmYqZyJrG3IWeROBE4gWjxuTIpQqgBO-KrwyuDiyPqtAo0CbPpU4kTKQKpEilRubFqMTqxOyFrgbvCK-KoAT5yrmMuI43D7UQMxAxT6_OLsyuSq7Ir8bxRbME9QT3BbiG-Yi5yo", "AQAAAAB9UwADAAIqP9A_gB1sNmtBZ0xhVVpdUGNFZzpoL2clYxtdE1UNTApBCDYKKw0gExcbDyUJLwU6BEUFUAlaD2EXZyBrK2w2gB3uNuxB6UzjVdtd0WPHZ7xosGemY5xdlFWOTItBijaLK44glBecD6YJsAW8BMcF0QnbD-MX6SDsK-42"];

  let bad = false; // 읽을 수 없는 도전장
  function readLink() {
    const m = /[#&]c=([\w-]+)/.exec(location.hash), d = m && S.decode(m[1]);
    bad = !!m && !d; if (!d) return;
    friend = d; day = d.day; course = S.makeCourse(day);
  }
  function setDay(d) { if (course.day !== d) course = S.makeCourse(d); day = d; }

  // ── 화면 전환 ──
  function show(s) {
    screen = s; document.body.dataset.screen = s;
    if (s !== "run") engine(0);
    music();
    if (s === "title") demo();
    if (s === "draw") { run = ghost = null; sparks = []; paintDraw(); }
  }
  function demo() { // 처음 화면 뒤에서 굴러가는 차 (도전장을 받았으면 친구 차)
    const d = friend || S.decode(DEMO[demoI++ % DEMO.length]);
    run = new S.Run(d.car, course, d.kicks); skin = Art.skin(d.car); ghost = null; ending = 0; drop = 0;
  }
  function paint() {
    document.querySelectorAll("[data-t]").forEach((e) => { e.dataset.ko = e.dataset.ko || e.textContent; e.textContent = t(e.dataset.ko); });
    document.title = t("그린 대로 굴러감") + " · " + t("5분만");
    $("langBtn").textContent = LANG === "ko" ? "EN" : "KR";
    $("copy").textContent = bad ? t("도전장이 구겨져서 못 읽었습니다.") : friend ? t("친구가 도전장을 보냈다.") : !store.best[0] ? t("바퀴는 네모여도 된다.") // 처음 온 사람에겐 게임 소개가 먼저다
      : fixed() ? t(today() < C.SEASON2 + 31 ? "집까지 500m, 길이 새로 났다." : "바퀴는 네모여도 된다.") : topTime ? f("올해 1위 {s}초. 깨 봐라.", { s: topTime.toFixed(1) }) : t("바퀴는 네모여도 된다.");
    $("start").textContent = t(friend ? "이기러 가기" : "그리기"); $("startDay").textContent = dayText(today());
    $("dexN").textContent = store.dex.length + "/" + DEX.length;
    document.querySelectorAll(".mute").forEach((b) => { b.textContent = store.mute ? "🔇" : "🔊"; });
    if (screen === "draw") paintDraw();
    if (screen === "result") result(true);
  }
  const dayText = (d) => f("오늘의 길 {d}", { d: `${Math.floor(d / 100) % 100}/${d % 100}` });
  const best = () => store.best[day];
  const rivalOn = () => (friend && friend.day === day ? friend : null);
  function paintDraw() {
    skin = Art.skin(car);
    const n = car.strokes.length, wh = car.strokes.filter((s) => s.w).length;
    $("courseName").textContent = kind(day) === "daily" ? dayText(day) : t(ROAD[kind(day)] || (day === fixed() ? "집까지 500m" : "집까지 500m (2026)"));
    $("toolBody").setAttribute("aria-pressed", tool === "body"); $("toolWheel").setAttribute("aria-pressed", tool === "wheel");
    $("guide").textContent = t(!n && tool === "body" ? "운전자를 태울 몸통을 그리세요" : !wh ? (tool === "body" ? "이제 바퀴를 누르고 바퀴를 그리세요" : "바퀴는 아무 모양이나 됩니다") : S.inkUsed(car) > C.INK - 0.3 ? "잉크를 다 썼습니다" : byHand() ? "다 그렸으면 굴리세요" : "예전 그림이라 랭킹에는 못 올립니다. 새로 그리면 올릴 수 있습니다");
    $("undo").disabled = $("clear").disabled = !n;
    $("inkBar").style.transform = `scaleX(${Math.max(0, 1 - S.inkUsed(car) / C.INK)})`;
    const rv = $("rival"); rv.textContent = "";
    if (rivalOn()) {
      rv.append(t("상대: 친구가 그린 것") + " "); const b = document.createElement("button"); b.type = "button"; b.textContent = t("빼기");
      b.onclick = () => { friend = null; history.replaceState(null, "", location.pathname); paint(); }; rv.append(b);
    } else if (best()) rv.textContent = f("상대: 내 최고 기록 ({m})", { m: markText(best()) });
  }

  // ── 그리기 ──
  function fit() {
    dpr = Math.min(devicePixelRatio || 1, 2); W = innerWidth; H = innerHeight; cam.w = W; cam.h = H;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
  }
  const low = () => H <= 520 && W > H;
  function padCam() { // 그리는 칸이 위아래 버튼 사이에 꽉 차게
    const top = low() ? 14 : 118, bot = low() ? 14 : 246, side = low() ? 250 : 12;
    const z = Math.min((W - side * (low() ? 2 : 1) - 12) / C.PAD_W, (H - top - bot) / (C.PAD_H + 0.35), 110);
    return { x: 0, y: (H / 2 - bot) / z, z };
  }
  const toPad = (e) => { const p = padCam(); return [(e.clientX - W / 2) / p.z + C.PAD_W / 2, (H / 2 - e.clientY) / p.z + p.y]; };
  const clampPad = ([x, y]) => [Math.max(0.1, Math.min(C.PAD_W - 0.1, x)), Math.max(0.1, Math.min(C.PAD_H - 0.1, y))].map((v) => Math.round(v * 1000) / 1000);

  cv.addEventListener("pointerdown", (e) => {
    if (screen !== "draw" || live || dragRider || e.button) return; trust(e);
    const p = toPad(e); if (p[0] < -0.3 || p[0] > C.PAD_W + 0.3 || p[1] < -0.3 || p[1] > C.PAD_H + 0.3) return;
    try { cv.setPointerCapture(e.pointerId); } catch (_) {}
    if (Math.hypot(p[0] - car.rider[0] * C.U, p[1] - car.rider[1] * C.U) < 0.4) { dragRider = e.pointerId + 1; return; }
    const wh = car.strokes.filter((s) => s.w).length;
    if (tool === "wheel" && wh >= C.MAX_WHEELS) return void ($("guide").textContent = t("바퀴는 여섯 개까지입니다"));
    if (C.INK - S.inkUsed(car) < 0.3 || car.strokes.length >= C.MAX_STROKES) return void ($("guide").textContent = t("잉크를 다 썼습니다"));
    live = { id: e.pointerId, w: tool === "wheel", pts: [clampPad(p)], at: [0], t0: e.timeStamp, len: 0, left: C.INK - S.inkUsed(car) };
  });
  cv.addEventListener("pointermove", (e) => {
    if (dragRider === e.pointerId + 1) {
      const p = toPad(e); car.rider = [Math.max(20, Math.min(230, Math.round(p[0] / C.U))), Math.max(20, Math.min(188, Math.round(p[1] / C.U)))]; skin = Art.skin(car); return;
    }
    if (!live || live.id !== e.pointerId) return; trust(e);
    for (const q of e.getCoalescedEvents && e.getCoalescedEvents().length ? e.getCoalescedEvents() : [e]) {
      const p = clampPad(toPad(q)), a = live.pts[live.pts.length - 1], d = Math.hypot(p[0] - a[0], p[1] - a[1]);
      if (d < 0.05 || live.len + d > live.left) continue;
      live.pts.push(p); live.len += d; live.at.push(Math.max(live.at[live.at.length - 1], Math.round(q.timeStamp - live.t0) || 0));
    }
    $("inkBar").style.transform = `scaleX(${Math.max(0, (live.left - live.len) / C.INK)})`;
  });
  function lift(e) {
    if (dragRider === e.pointerId + 1) { dragRider = false; keep(); return; }
    if (!live || live.id !== e.pointerId) return;
    const l = live; live = null;
    if (l.len > 0.25) { car.strokes.push(S.toStroke(l.pts, l.w)); ink.push(l.pts.flatMap((p, i) => [Math.round(p[0] * 1000), Math.round(p[1] * 1000), l.at[i]])); keep(); }
    paintDraw();
  }
  cv.addEventListener("pointerup", lift); cv.addEventListener("pointercancel", lift);
  const keep = () => { store.car = S.encode(car, 0, []); store.ink = ink; save(); };

  // ── 굴리기 ──
  function roll() {
    if (live) return;
    skin = Art.skin(car); run = new S.Run(car, course); sparks = []; ending = 0; drop = 1; last = null; slow = 0;
    const g0 = rivalOn() || (best() && S.decode(best().code)); ghost = null;
    if (g0) { ghost = new S.Run(g0.car, course, g0.kicks); gskin = Art.skin(g0.car); }
    $("roadGhost").hidden = !ghost; $("roadGhost").style.display = ghost ? "" : "none";
    depart(); show("run"); hud(); sound(); gtag("event", "roll_start", { course: kind(day) });
  }
  let zoneNow = "";
  function hud() {
    $("dist").textContent = Math.max(0, Math.floor(run.maxX));
    $("roadMe").style.left = Math.min(100, (Math.max(0, run.x) / C.GOAL) * 100) + "%";
    if (ghost) $("roadGhost").style.left = Math.min(100, (Math.max(0, ghost.x) / C.GOAL) * 100) + "%";
    $("kickN").textContent = "●".repeat(run.kicksLeft) + "○".repeat(C.KICKS - run.kicksLeft);
    $("kick").disabled = !run.kicksLeft || run.done;
    const k = course.order[Math.floor(Math.max(0, run.x) / C.ZONE)];
    if (k && k !== zoneNow) { zoneNow = k; toast(t(ZONE[k])); }
  }
  let toastT = 0;
  function toast(s) { const e = $("toast"); e.textContent = s; e.classList.add("on"); clearTimeout(toastT); toastT = setTimeout(() => e.classList.remove("on"), 1500); }
  function kick(e) { trust(e); if (screen === "run" && drop <= 0 && run.kick()) hud(); }

  function info(car) {
    const w = car.strokes.filter((s) => s.w), rd = w.map((s) => S.roundness(s.p));
    return { wheels: w.length, ink: S.inkUsed(car), angular: w.length > 0 && rd.every((r) => r < 0.8), round: rd };
  }
  function carName(car, i = info(car)) {
    if (!car.strokes.length) return "아무것도 안 그린 차";
    if (!i.wheels) return "바퀴 없는 차";
    if (i.wheels === 1) return i.angular ? "각진 외발차" : "외발차";
    if (i.wheels >= 5) return "지네차";
    if (i.angular) return "네모 바퀴차";
    if (i.round.some((r) => r < 0.8)) return "짝짝이 바퀴차";
    return i.wheels === 2 ? "의외로 멀쩡한 차" : "바퀴 욕심 많은 차";
  }
  function finish() {
    const i = info(car), k = mark(run), code = S.encode(car, day, run.kicks), prev = best();
    const got = DEX.map((d, n) => n).filter((n) => DEX[n][2] && !store.dex.includes(n) && DEX[n][2](run, i));
    const isBest = k.m >= 1 && better(k, prev);
    if (isBest) { store.best[day] = { ...k, code }; for (const d of Object.keys(store.best)) if (+d > 1 && +d !== day && +d !== today()) delete store.best[d]; }
    store.dex.push(...got); save();
    last = { i, k, code, got, isBest, prev, name: carName(car, i), lost: !run.riderOn, x: run.maxX, day, rival: rivalOn() ? ghost : null, vs: null, pass };
    gtag("event", "roll_end", { course: kind(day), meters: Math.floor(k.m), finished: run.finished ? 1 : 0 });
    show("result"); if (run.finished) { jingle(); music(0.9); } result(); chase();
  }
  // 친구 차가 아직 달리는 중이면 뒤에서 끝까지 돌려 승부를 낸다
  function chase() {
    const l = last, r = l && l.rival; if (!r) return;
    const t0 = performance.now(); while (!r.done && performance.now() - t0 < 10) r.step();
    if (!r.done) return void setTimeout(chase, 0);
    if (l !== last) return;
    l.vs = mark(r); const win = better(l.k, l.vs);
    if (win && l.k.m >= 1 && !store.dex.includes(13)) { store.dex.push(13); l.got.push(13); save(); }
    if (screen === "result") result(true);
  }
  function line() {
    const l = last;
    if (l.k.time) return t("진짜로 집에 왔습니다. 그 그림으로.");
    if (l.k.m < 3) return t("출발이라고 하기엔 애매합니다.");
    if (l.lost) return t("운전자가 먼저 내렸습니다.");
    return t(FAIL[course.order[Math.min(9, Math.floor(l.x / C.ZONE))]]);
  }
  function result() {
    const l = last; if (!l) return;
    $("rName").textContent = t(l.name) + (l.day > 1 ? " · " + t(ROAD[kind(l.day)]) : "");
    $("rDist").textContent = l.k.time ? f("{s}초", { s: l.k.time.toFixed(1) }) : Math.floor(l.k.m) + "m";
    $("rLine").textContent = line();
    $("rStat").textContent = l.isBest ? t("내 최고 기록") : l.prev ? f("내 최고 기록은 {m}", { m: markText(l.prev) }) : "";
    $("rVs").textContent = !l.rival ? "" : !l.vs ? t("친구 차가 아직 달리는 중…") : f(better(l.k, l.vs) ? "친구는 {m}. 이겼습니다." : "친구는 {m}. 졌습니다.", { m: markText(l.vs) });
    const box = $("rNew"); box.textContent = "";
    for (const n of l.got) { const p = document.createElement("p"); p.textContent = f("새 면허증: {n}", { n: t(DEX[n][0]) }); box.append(p); }
    paintRankUp();
    portrait($("rCar").getContext("2d"), 0, 0, 600, 330);
  }
  // 그림만 상자 안에 꽉 차게
  function portrait(q, x, y, w, h, who = car) {
    let a = who.rider[0] - 22, b = who.rider[0] + 22, c = who.rider[1] - 22, d = who.rider[1] + 22;
    for (const s of who.strokes) for (let i = 0; i < s.p.length; i += 2) { a = Math.min(a, s.p[i]); b = Math.max(b, s.p[i]); c = Math.min(c, s.p[i + 1]); d = Math.max(d, s.p[i + 1]); }
    const z = Math.min((w * 0.86) / ((b - a) * C.U), (h * 0.84) / ((d - c) * C.U), w / 4);
    if (x === 0 && y === 0) q.clearRect(0, 0, w, h);
    q.save(); q.translate(x + w / 2, y + h / 2); q.scale(z, -z); q.translate((-(a + b) / 2) * C.U, (-(c + d) / 2) * C.U); Art.drawStill(q, Art.skin(who)); q.restore();
  }

  // ── 나누기 ──
  const boast = () => f(last.k.time ? "내가 그린 {n}로 집까지 {s}초. 이겨 보세요." : "내가 그린 {n}로 {m}m 갔습니다. 이겨 보세요.", { n: t(last.name), s: last.k.time.toFixed(1), m: Math.floor(last.k.m) });
  const flash = (b, s) => { const o = b.dataset.ko; b.textContent = t(s); setTimeout(() => (b.textContent = t(o)), 1600); };
  async function share() {
    const url = location.origin + location.pathname + "#c=" + last.code; gtag("event", "roll_share");
    if (navigator.share && matchMedia("(pointer: coarse)").matches) { try { await navigator.share({ title: t("그린 대로 굴러감"), text: boast(), url }); return; } catch (e) { if (e.name === "AbortError") return; } }
    try { await navigator.clipboard.writeText(boast() + "\n" + url); flash($("share"), "주소 복사됨"); } catch (e) { prompt(t("이 주소를 복사하세요"), url); }
  }

  // ── 랭킹 (서버: supabase/functions/draw-roll-rank). 완주한 기록만, 한 사람당 길마다 가장 빠른 것 하나 ──
  const RANK_URL = "https://ggmfpxghefqoidxmfshr.supabase.co/functions/v1/draw-roll-rank";
  const RANK_ERR = { name: "그 이름은 쓸 수 없습니다. 다른 이름을 적어 주세요.", day: "날짜가 지난 길이라 올릴 수 없습니다.", fake: "서버에서 다시 굴려 보니 결과가 달랐습니다.", copy: "이미 올라와 있는 기록입니다.", many: "너무 자주 올렸습니다. 잠시 후 다시 해 주세요.",
    bot: "사람이 직접 그리고 굴린 기록만 올릴 수 있습니다.", ticket: "출발할 때 서버에 연결되지 않아 올릴 수 없습니다. 다시 굴려 주세요.", ink: "예전에 그린 그림이라 랭킹에 못 올립니다. 새로 그려서 굴려 주세요." };
  const paintRankUp = () => { const b = $("rankUp"); b.dataset.ko = canRank() ? "랭킹에 올리기" : "랭킹"; b.textContent = t(b.dataset.ko); }; // 결과창 버튼: 올릴 기록이 없으면 순위만 보여 준다
  let rankDay = 0, rankAsk = 0, rankSending = false, rankData = null, rankErr = "";
  const canRank = () => !!last && !!last.k.time && !last.sent && (last.day === fixed() || last.day === today());
  function pid() {
    if (!store.pid) { const b = crypto.getRandomValues(new Uint8Array(16)); b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128; const h = [...b].map((v) => v.toString(16).padStart(2, "0")).join(""); store.pid = [h.slice(0, 8), h.slice(8, 12), h.slice(12, 16), h.slice(16, 20), h.slice(20)].join("-"); save(); }
    return store.pid;
  }
  // 출발 확인증: 출발할 때 서버에서 받고, 기록을 올릴 때 같이 보낸다. 못 받아도 게임은 그대로 된다
  async function depart() {
    const p = (pass = { err: "ticket" }); if (day !== fixed() && day !== today()) return;
    if (auto) return void (p.err = "bot"); if (!byHand()) return void (p.err = "ink");
    try { p.ticket = (await rankCall({ start: 1, pid: pid(), code: S.encode(car, day, []), ink })).ticket; } catch (e) { if (RANK_ERR[e.message]) p.err = e.message; }
  }
  async function rankCall(body) { // 서버가 바쁘면 중간에 꺼질 때가 있다 (계산 한도). 이유를 말해 준 거절이 아니면 두 번 더 해 본다
    for (let n = 0; ; n++) {
      const stop = new AbortController(), T = setTimeout(() => stop.abort(), body.steps ? 45000 : 12000); let why = "";
      try {
        const res = await fetch(RANK_URL, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal: stop.signal }), out = await res.json();
        if (res.ok && (out.ticket || Array.isArray(out.top))) return out;
        if (res.status < 500) why = out.error || "bad";
      } catch (e) { if (e.name === "AbortError") why = "slow"; } finally { clearTimeout(T); }
      if (why || n === 2) throw new Error(why);
      await new Promise((r) => setTimeout(r, 700 * (n + 1)));
    }
  }
  function paintRank() {
    const ask = screen === "result" && canRank(), d = rankData, ol = $("rankList"); ol.textContent = "";
    $("rankForm").hidden = !ask; $("rankSend").disabled = rankSending;
    if (ask) $("rankMine").textContent = t(last.name) + " · " + f("{s}초", { s: last.k.time.toFixed(1) }) + (last.day > 1 ? " · " + t("오늘의 길") : "");
    $("rankName").placeholder = t("이름 (10자까지)");
    $("rankFixed").setAttribute("aria-pressed", rankDay < 2); $("rankDay").setAttribute("aria-pressed", rankDay > 1);
    $("rankNote").hidden = rankDay !== 0 || fixed() !== 0;
    $("rankMsg").textContent = rankErr ? t(rankErr) : !d ? t(rankSending ? "서버에서 다시 굴려 확인하는 중…" : "불러오는 중…") : !d.top.length ? t("아직 아무도 집에 못 갔습니다. 첫 번째가 되어 보세요.") : d.me ? f("내 순위 {r}위 / {n}명", { r: d.me.rank, n: d.total }) : f("{n}명이 집에 갔습니다", { n: d.total });
    if (d) d.top.forEach((r, n) => {
      const c = S.decode(r.car), li = document.createElement("li"), no = document.createElement("i"), k = document.createElement("canvas"), who = document.createElement("div"), b = document.createElement("b"), kind = document.createElement("span"), s = document.createElement("em");
      no.textContent = n + 1; k.width = 168; k.height = 112; if (c) portrait(k.getContext("2d"), 0, 0, 168, 112, c.car);
      b.textContent = r.name; kind.textContent = c ? t(carName(c.car)) : ""; who.append(b, kind); s.textContent = f("{s}초", { s: (r.steps * C.DT).toFixed(1) });
      li.className = r.me ? "me" : ""; li.append(no, k, who, s); ol.append(li);
    });
  }
  async function loadRank(day) {
    const n = ++rankAsk; rankDay = day; rankData = null; rankErr = ""; paintRank();
    try { const d = await rankCall({ day, pid: store.pid }); if (n === rankAsk) rankData = d; } catch (e) { if (n === rankAsk) rankErr = "랭킹을 불러오지 못했습니다."; }
    if (n === rankAsk) paintRank();
  }
  let topTime = 0; // 올해 1위 기록. 처음 화면 말풍선에 쓴다. 못 받아 오면 평소 문구 그대로
  if (store.best[0] && !fixed()) rankCall({ day: 0 }).then((d) => { if (d.top[0]) { topTime = d.top[0].steps * C.DT; if (screen === "title") paint(); } }).catch(() => {});
  function openRank(day) { $("rankName").value = store.name || ""; $("rank").showModal(); $("rank").scrollTop = 0; loadRank(day); gtag("event", "roll_rank_open"); }
  async function sendRank(e) {
    e.preventDefault(); const name = $("rankName").value.trim(), l = last; if (rankSending || !name || !canRank()) return;
    const n = ++rankAsk; rankSending = true; rankDay = l.day; rankData = null; rankErr = ""; paintRank();
    try {
      if (auto || !l.pass.ticket) throw new Error(auto ? "bot" : l.pass.err);
      const d = await rankCall({ pid: pid(), name, code: l.code, steps: Math.round(l.k.time / C.DT), ticket: l.pass.ticket });
      l.sent = true; store.name = name; save(); gtag("event", "roll_rank_send", { course: kind(l.day) }); if (n === rankAsk) rankData = d;
    } catch (e) { if (n === rankAsk) rankErr = RANK_ERR[e.message] || "올리지 못했습니다. 다시 눌러 주세요."; }
    rankSending = false; paintRank(); if (screen === "result") paintRankUp();
  }

  // ── 소리 (파일 없이 만든다) ──
  // 아이폰 무음 스위치를 켜도 소리 나게: 웹 소리는 기본이 '벨소리' 취급이라 무음 모드에 막힌다.
  // 요즘 iOS는 audioSession을 'playback'(음악·영상 취급)으로 두면 되고, 그게 없는 옛 iOS만 소리 없는 <audio>를 계속 튼다(잠금 화면 위젯이 떠서 꼭 필요할 때만).
  // 게임에서 소리를 끄면 'ambient'로 내려 다른 앱 음악을 끊지 않는다. 터치 안에서 불려야 해서 터치·소리 단추 때마다 맞춘다.
  const IOS_DEV = /iP(hone|ad|od)/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
  let iosHum = null;
  function iosMedia() {
    if (!IOS_DEV || document.hidden) return;
    const off = store.mute;
    if (navigator.audioSession) { try { navigator.audioSession.type = off ? 'ambient' : 'playback'; } catch (e) {} return; }
    if (off) { if (iosHum) iosHum.pause(); return; }
    if (!iosHum) {
      const n = 4000, b = new DataView(new ArrayBuffer(44 + n)), w = (o, t) => [...t].forEach((c, i) => b.setUint8(o + i, c.charCodeAt(0)));   // 0.5초 무음 WAV (8kHz·8bit)
      w(0, 'RIFF'); b.setUint32(4, 36 + n, true); w(8, 'WAVEfmt '); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true);
      b.setUint32(24, 8000, true); b.setUint32(28, 8000, true); b.setUint16(32, 1, true); b.setUint16(34, 8, true); w(36, 'data'); b.setUint32(40, n, true);
      for (let i = 0; i < n; i++) b.setUint8(44 + i, 128);
      iosHum = new Audio(URL.createObjectURL(new Blob([b], { type: 'audio/wav' })));
      iosHum.loop = true; iosHum.setAttribute('playsinline', ''); iosHum.setAttribute('x-webkit-airplay', 'deny');
    }
    if (iosHum.paused) iosHum.play().catch(() => {});
  }
  ['touchend', 'pointerdown', 'keydown'].forEach(t => addEventListener(t, iosMedia, { capture: true, passive: true }));
  document.addEventListener('visibilitychange', () => { if (document.hidden && iosHum) iosHum.pause(); });
  let ac = null, eng = null, noise = null;
  function sound() {
    if (store.mute) return;
    try {
      if (!ac) {
        ac = new (window.AudioContext || window.webkitAudioContext)();
        const o = ac.createBufferSource(), v = ac.createGain(); o.buffer = diesel(ac); o.loop = true; o.playbackRate.value = 0.5; v.gain.value = 0;
        o.connect(v).connect(ac.destination); o.start(); eng = { o, v };
        noise = ac.createBuffer(1, ac.sampleRate * 0.2, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 2;
      }
      ac.resume();
      if (!bgm) { bgm = ac.createGain(); bgm.gain.value = 0; bgm.connect(ac.destination); Bgm.make((a, R) => { const b = ac.createBuffer(1, a.length, R), o = ac.createBufferSource(); b.getChannelData(0).set(a); o.buffer = b; o.loop = true; o.connect(bgm); o.start(); music(); }); }
    } catch (e) { ac = null; }
  }
  // 배경 음악 크기: 달릴 때는 엔진 소리가 들리게 조금 작게. duck초 동안은 확 줄인다 (도착 소리가 들리게)
  let bgm = null;
  function music(duck) {
    if (!ac || !bgm) return; const v = store.mute ? 0 : screen === "run" ? 0.75 : 1, T = ac.currentTime; bgm.gain.cancelScheduledValues(T);
    if (duck && v) { bgm.gain.setTargetAtTime(v * 0.15, T, 0.05); bgm.gain.setTargetAtTime(v, T + duck, 0.4); } else bgm.gain.setTargetAtTime(v, T, store.mute ? 0.03 : 0.25);
  }
  // 낡은 디젤 트럭: 4기통이 초당 18번 터지는 소리 1.8초를 만들어 되풀이한다 (빨리 돌리면 = 속도가 나면 조금 높아진다)
  function diesel(ac) {
    const R = ac.sampleRate, one = Math.round(R / 18), N = one * 32, B = ac.createBuffer(1, N, R), d = B.getChannelData(0), T = Math.PI * 2;
    const CYL = [1, 0.5, 0.8, 0.35]; // 실린더마다 힘이 달라서 덜덜거린다
    for (let k = 0; k < 32; k++) {
      const a = CYL[k % 4] * (0.95 + Math.random() * 0.1), at = k * one + Math.floor((Math.random() - 0.5) * one * 0.05); let gas = 0;
      for (let i = 0; i < R * 0.12; i++) {
        const t = i / R, tone = (f, fade) => Math.sin(T * f * t) * Math.exp(-t * fade); gas += (Math.random() * 3.4 - 1.7 - gas) * 0.06;
        const boom = Math.sin(T * (68 * t + 0.7 * (1 - Math.exp(-t * 50)))) * Math.exp(-t * 24) + tone(143, 32) + tone(252, 42) * 1.1; // 쿵. 높은 두 음은 폰 스피커에서도 들리라고
        d[(at + i + N) % N] += a * (boom + tone(560, 85) * 0.35 + tone(890, 120) * 0.16 + gas * Math.exp(-t * 35) * 0.2) * Math.min(1, i / 50);
      }
    }
    for (let i = 0; i < N; i++) d[i] = Math.tanh(d[i] * 0.6) / 0.6;
    return B;
  }
  function engine(v) { // v = 0이면 푸드득 꺼진다
    if (!ac || !eng) return;
    eng.v.gain.setTargetAtTime(store.mute || !v ? 0 : 0.07 + Math.min(0.03, v * 0.003), ac.currentTime, v ? 0.08 : 0.16);
    eng.o.playbackRate.setTargetAtTime(v ? 0.85 + Math.min(0.5, v * 0.045) : 0.35, ac.currentTime, v ? 0.18 : 0.12);
  }
  function thud(v) { if (!ac || store.mute) return; const s = ac.createBufferSource(), l = ac.createBiquadFilter(), a = ac.createGain(); s.buffer = noise; l.type = "lowpass"; l.frequency.value = 300 + v * 25; a.gain.value = Math.min(0.5, v / 50); s.connect(l).connect(a).connect(ac.destination); s.start(); }
  function beep(f0, f1, d, at, vol) { if (!ac || store.mute) return; const T = ac.currentTime + (at || 0), o = ac.createOscillator(), a = ac.createGain(); o.type = "square"; o.frequency.setValueAtTime(f0, T); o.frequency.exponentialRampToValueAtTime(f1, T + d); a.gain.setValueAtTime(vol || 0.07, T); a.gain.exponentialRampToValueAtTime(0.001, T + d); o.connect(a).connect(ac.destination); o.start(T); o.stop(T + d); }
  const jingle = () => [523, 659, 784, 1047].forEach((n, i) => beep(n, n, 0.22, i * 0.11));

  // ── 매 프레임 ──
  function events() {
    for (const e of run.events) {
      if (screen !== "run") continue;
      if (e.t === "hit") { thud(e.v); if (e.v > 12) shake = Math.min(0.25, e.v / 120); for (let i = 0; i < 4; i++) puff(e.x, e.y); }
      if (e.t === "kick") { beep(300, 90, 0.18); shake = 0.2; for (let i = 0; i < 10; i++) puff(run.x - 1.5, run.body.getPosition().y - 0.6); }
      if (e.t === "snap") { toast(t("시소가 부러졌습니다")); thud(30); beep(700, 120, 0.25); shake = 0.2; for (let i = 0; i < 8; i++) puff(e.x + Math.random() * 4 - 2, e.y); }
      if (e.t === "lost") { toast(t("운전자가 떨어졌습니다")); beep(900, 200, 0.5); }
    }
    run.events.length = 0;
  }
  const puff = (x, y) => sparks.length < 80 && sparks.push({ x, y, vx: Math.random() * 3 - 2.5, vy: Math.random() * 2.5, a: 1, r: 0.1 + Math.random() * 0.16 });

  let prev = 0, acc = 0;
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - prev) / 1000 || 0); prev = now;
    if (run && (screen === "run" || screen === "title")) {
      if (drop > 0) drop -= dt / 0.35;
      else {
        acc += dt * (screen === "run" ? speed : 1); const t0 = performance.now(); let n = 0;
        while (acc >= C.DT && n < 6) {
          run.step(); if (ghost && !ghost.done && !ghost.hide) ghost.step(); acc -= C.DT; n++;
          if (run.done) ending += C.DT;
        }
        if (n === 6) acc = 0;
        // 느린 기기에서는 상대 차를 화면에서 빼서 내 차가 제 속도로 달리게 한다
        if (n && ghost && !ghost.hide) { slow = slow * 0.97 + ((performance.now() - t0) / n) * 0.03; if (slow > 7 / speed) { ghost.hide = true; $("roadGhost").style.display = "none"; } }
        events();
        if (screen === "run") {
          hud(); const v = run.body.getLinearVelocity().length(); engine(run.done ? 0 : 1 + v);
          if (run.n - run.touch < 3 && v > 3 && Math.random() < 0.3) puff(run.x - 1.2, run.body.getPosition().y - 0.9);
          if (run.stuck > 0.35 && run.kicksLeft && !run.done && !$("toast").classList.contains("on")) toast(t("안 가면 발로 차세요"));
          if (ending > (run.finished ? 1.3 : run.riderOn ? 0.5 : 0.9)) finish();
        } else if (run.done && ending > 2) demo();
      }
    }
    for (const p of sparks) { p.x += p.vx * dt; p.y += p.vy * dt; p.a -= dt * 2; } sparks = sparks.filter((p) => p.a > 0);

    // 카메라
    let tx, ty, tz;
    if (screen === "draw" || (screen === "run" && drop > 0.6)) { const p = padCam(); tx = 0; ty = p.y; tz = p.z; }
    else if (run) { const b = run.body.getPosition(); tz = W > H ? Math.min(W / 24, H / 11) : W / 13.5; tx = b.x + (W / tz) * 0.16; ty = b.y + (H / tz) * (low() ? -0.1 : screen === "title" ? 0.03 : W > H ? 0.08 : 0.02); }
    const k = screen === "draw" ? 1 : 1 - Math.pow(0.002, dt);
    if (tz) { const jump = Math.abs(tx - cam.x) > 40 || screen === "draw"; cam.x += (tx - cam.x) * (jump ? 1 : Math.min(1, k * 1.6)); cam.y += (ty - cam.y) * (jump ? 1 : k); cam.z += (tz - cam.z) * (jump && screen === "title" ? 1 : k); }
    shake *= 0.85; const sx = (Math.random() - 0.5) * shake;
    draw({ ...cam, x: cam.x + sx, y: cam.y + sx });
  }

  function draw(cm) {
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const bm = screen !== "title" && best();
    Art.scene(g, cm, course, run, {
      zoneName: (k) => t(ZONE[k]), best: bm && !bm.time ? bm.m : 0, bestText: t("최고"),
      world(q) {
        if (screen === "draw") {
          q.fillStyle = "rgba(255,255,255,.82)"; q.strokeStyle = Art.INK; q.lineWidth = 0.05; q.setLineDash([0.18, 0.14]); q.beginPath(); q.roundRect(-3, 0.02, 6, 5, 0.25); q.fill(); q.stroke(); q.setLineDash([]);
          q.save(); q.translate(-3, 0); Art.drawStill(q, skin);
          if (live) { q.strokeStyle = live.w ? "#3f7bff" : "#ff4d3d"; q.lineWidth = 0.2; q.lineJoin = q.lineCap = "round"; q.beginPath(); live.pts.forEach((p, i) => q[i ? "lineTo" : "moveTo"](p[0], p[1])); q.stroke(); }
          q.restore(); return;
        }
        if (!run) return;
        if (ghost && !ghost.hide && drop <= 0) { q.save(); q.globalAlpha = 0.38; Art.drawRun(q, ghost, gskin); q.restore(); }
        q.save(); if (drop > 0) q.translate(0, -run.oy * drop * drop); Art.drawRun(q, run, skin); q.restore();
        for (const p of sparks) { q.globalAlpha = p.a; Art.dot(q, p.x, p.y, p.r, "#fff"); } q.globalAlpha = 1;
      },
    });
  }

  // ── 버튼 ──
  const on = (id, fn) => $(id).addEventListener("click", fn);
  on("start", () => { setDay(friend ? friend.day : fixed()); enter(); });
  on("startDay", () => { setDay(today()); enter(); });
  function enter() { sound(); load(); tool = "body"; show("draw"); }
  on("drawBack", () => { show("title"); news(); });
  on("toolBody", () => { tool = "body"; paintDraw(); }); on("toolWheel", () => { tool = "wheel"; paintDraw(); });
  on("undo", () => { car.strokes.pop(); ink.pop(); keep(); paintDraw(); });
  on("clear", () => { car = blank(); ink = []; tool = "body"; keep(); paintDraw(); });
  on("roll", roll); on("kick", kick); on("again", () => show("draw")); on("share", share);
  on("fresh", () => { car = blank(); ink = []; tool = "body"; keep(); show("draw"); }); on("rHome", () => { show("title"); paint(); });
  on("quit", () => { if (drop <= 0 && run) { run.done = true; finish(); } });
  on("fast", () => { speed = speed === 1 ? 2 : 1; $("fast").setAttribute("aria-pressed", speed === 2); });
  document.querySelectorAll(".mute").forEach((b) => b.addEventListener("click", () => { store.mute = !store.mute; save(); iosMedia(); sound(); music(); paint(); }));
  on("langBtn", () => setLang(LANG === "ko" ? "en" : "ko"));
  on("dexBtn", () => {
    const ul = $("dexList"); ul.textContent = "";
    DEX.forEach((d, n) => { const li = document.createElement("li"), b = document.createElement("b"), got = store.dex.includes(n); b.textContent = t(d[0]); li.className = got ? "got" : ""; li.append(b, t(d[1])); ul.append(li); });
    $("dex").showModal();
  });
  on("dexClose", () => $("dex").close());
  $("dex").addEventListener("click", (e) => e.target === $("dex") && $("dex").close());
  on("rankBtn", () => openRank(fixed())); on("rankUp", () => openRank(last.day > 1 ? today() : last.day)); on("rankClose", () => $("rank").close());
  on("rankFixed", () => loadRank(fixed())); on("rankDay", () => loadRank(today())); $("rankForm").addEventListener("submit", sendRank);
  $("rank").addEventListener("click", (e) => e.target === $("rank") && $("rank").close());
  addEventListener("keydown", (e) => { if (e.code === "Space" && screen === "run" && !e.repeat) { e.preventDefault(); kick(e); } if ((e.ctrlKey || e.metaKey) && e.key === "z" && screen === "draw") $("undo").click(); });
  addEventListener("resize", fit); addEventListener("hashchange", () => { friend = null; readLink(); show("title"); paint(); });
  document.addEventListener("langchange", paint);
  // 5분만 계정에서 다른 기기 기록을 받아 왔을 때 (사이트 저장소의 account.js). 그리거나 달리는 중이면 그 차는 그대로 둔다
  document.addEventListener("acct:changed", (e) => {
    if (e.detail && !e.detail.includes("draw-roll")) return;
    let v = null; try { v = JSON.parse(localStorage.getItem(KEY)); } catch (_) {}
    const mine = { car: store.car, ink: store.ink }, busy = screen !== "title";
    store = Object.assign({ v: 3, best: {}, dex: [], mute: store.mute, car: null }, v);
    if (busy) Object.assign(store, mine); else load(); // 처음 화면에선 시범 차가 굴러가는 중이라 skin은 건드리지 않는다
    paint();
  });
  document.addEventListener("visibilitychange", () => { if (!ac) return; if (document.hidden) { engine(0); ac.suspend(); } else if (!store.mute) ac.resume(); }); // 다른 앱으로 가면 음악도 멈춘다

  if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) window.__game = { get run() { return run; }, get ghost() { return ghost; }, get screen() { return screen; }, padCam, get last() { return last; } }; // 확인용
  // 새해 공지: 2027년 1월 1~2일(한국)에만, 한 사람에게 한 번. 1월이 지나면 이 줄들과 index.html의 #news를 지워도 된다
  function news() { if (!store.ny27 && today() >= C.SEASON2 && today() <= C.SEASON2 + 1 && !$("news").open) $("news").showModal(); }
  $("news").addEventListener("close", () => { store.ny27 = 1; save(); }); on("newsClose", () => $("news").close());
  fit(); readLink(); show("title"); paint(); news(); requestAnimationFrame(frame);
})();
