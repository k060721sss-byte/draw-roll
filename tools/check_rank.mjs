// 랭킹 서버 확인: node tools/check_rank.mjs   (node 22 이상, 45초쯤)
// index.ts를 가짜 DB에 붙여 그대로 돌려 본다. 진짜 기록은 올라가고 가짜·봇은 막히는지, 나눠 굴린 결과가 한 번에 굴린 것과 똑같은지
// 뒤에 hand·send·split 중 하나를 붙이면 그 부분만 본다 (셋을 동시에 돌리면 빠르다)
// node tools/check_rank.mjs serve → 그 서버를 9000번 포트에 켜 둔다 (게임을 브라우저로 시험할 때)
import { createRequire } from "module"; import { readFileSync, writeFileSync, mkdtempSync, mkdirSync, copyFileSync } from "fs"; import { tmpdir } from "os"; import { join } from "path"; import { fileURLToPath, pathToFileURL } from "url";
const require = createRequire(import.meta.url), S = (globalThis.Sim = require("../sim.js")); globalThis.planck = require("../planck.min.js");
const { cars } = require("./tune.js"), dir = fileURLToPath(new URL("../supabase/functions/", import.meta.url)), tmp = mkdtempSync(join(tmpdir(), "rank-"));
// 토막을 작게 잘라서 여러 번 이어 굴리게 한다
const bring = (fn, ...more) => { mkdirSync(join(tmp, fn)); writeFileSync(join(tmp, fn, "index.ts"), readFileSync(dir + fn + "/index.ts", "utf8").replace(/^import "https:.*$/gm, "").replace("BUDGET = 500", "BUDGET = 150")); for (const f of more) copyFileSync(dir + fn + "/" + f, join(tmp, fn, f)); return pathToFileURL(join(tmp, fn, "index.ts")); };
const RANK = bring("draw-roll-rank", "human.mjs"), CHECK = bring("draw-roll-check", "resume.mjs");
let handler, checker, down = 0, rows = [], chunks = 0;
globalThis.Deno = { env: { get: (k) => (k === "SUPABASE_URL" ? "http://fake" : "secret") }, serve: (h) => (handler = h) };
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, init = {}) => {
  if (!String(url).startsWith("http://fake")) return realFetch(url, init);
  if (url.includes("/functions/")) { if (++chunks % 3 === 0) { if (++down % 2) throw new TypeError("off"); return new Response("off", { status: 546 }); } return checker(new Request(url, init)); } // 세 번에 한 번은 서버가 꺼진 척한다
  const q = new URL(url).searchParams, hit = (r) => ["v", "day", "pid"].every((k) => !q.has(k) || String(r[k]) === q.get(k).slice(3)) && (!(q.get("steps") || "").startsWith("lt.") || r.steps < +q.get("steps").slice(3));
  if (init.method === "PATCH") { rows.filter(hit).forEach((r) => Object.assign(r, JSON.parse(init.body))); return new Response("[]"); }
  if (init.method === "POST") {
    const n = JSON.parse(init.body); if (rows.some((r) => r.day === n.day && r.code === n.code && r.pid !== n.pid)) return new Response("{}", { status: 409 });
    rows = rows.filter((r) => !(r.day === n.day && r.pid === n.pid)); rows.push(n); return new Response("", { status: 201 });
  }
  const out = rows.filter(hit).sort((a, b) => a.steps - b.steps); return new Response(JSON.stringify(out), { headers: { "content-range": `0-0/${out.length}` } });
};
const log = console.log; console.log = () => {}; await import(CHECK); checker = handler; await import(RANK); console.log = log;

if (process.argv[2] === "serve") {
  const http = await import("http");
  http.createServer(async (q, a) => { let b = ""; for await (const c of q) b += c; const r = await handler(new Request("http://x/", { method: q.method, headers: { origin: q.headers.origin || "" }, body: q.method === "POST" ? b : undefined })); a.writeHead(r.status, Object.fromEntries(r.headers)); a.end(await r.text()); }).listen(9000, () => log("9000"));
} else {
  const only = process.argv[2], want = (k) => !only || only === k; let bad = 0; const ok = (name, got, exp) => { if (got !== exp) bad++; log(got === exp ? "  ok  " : " 틀림 ", name, got === exp ? "" : `→ ${got} (기대: ${exp})`); };
  const post = async (b, ip = Math.random()) => { console.log = () => {}; const r = await handler(new Request("http://x/", { method: "POST", headers: { "x-forwarded-for": String(ip) }, body: JSON.stringify(b) })); console.log = log; return r.json(); };
  const now = Date.now, after = (ms) => { Date.now = () => now() + ms; }, uuid = () => crypto.randomUUID();
  const rnd = ((a) => () => { a = (Math.imul(a, 1664525) + 1013904223) >>> 0; return a / 4294967296; })(7);
  // 손: 화면 칸(px)에 맞춰 찍히고, 빠르기가 들쭉날쭉하고, 조금씩 떨린다
  const hand = (pts, w, { hz = 60, speed = 8, px = 61 } = {}) => {
    const P = (v) => Math.round((Math.round(v * px) / px) * 1000) / 1000, L = [0]; for (let i = 1; i < pts.length; i++) L.push(L[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    const at = (s) => { let i = 1; while (i < L.length - 1 && L[i] < s) i++; const k = Math.min(1, (s - L[i - 1]) / (L[i] - L[i - 1] || 1)); return [0, 1].map((j) => pts[i - 1][j] + (pts[i][j] - pts[i - 1][j]) * k); };
    const raw = [], ink = [], end = L[L.length - 1]; let s = 0, t = 0, last = null;
    for (;;) {
      const p = at(Math.min(s, end)).map((v) => P(v + (rnd() - 0.5) * 0.03));
      if (!last || Math.hypot(p[0] - last[0], p[1] - last[1]) >= 0.05) { raw.push(p); ink.push(Math.round(p[0] * 1000), Math.round(p[1] * 1000), Math.round(t * 1000)); last = p; }
      if (s >= end) break; t += 1 / hz; s += (speed * (0.35 + Math.sin((Math.PI * Math.min(s, end)) / end) * 0.9 + rnd() * 0.25)) / hz;
    }
    return { stroke: S.toStroke(raw, w), ink };
  };
  // 프로그램: 똑같은 간격으로 찍는다
  const robot = (pts, w, gap = 0.12, ms = 8) => { const raw = [], ink = []; pts.forEach((p, i) => { const q = pts[i - 1] || p, n = Math.max(1, Math.round(Math.hypot(p[0] - q[0], p[1] - q[1]) / gap)); for (let k = i ? 1 : 0; k <= (i ? n : 0); k++) { const x = [0, 1].map((j) => Math.round((q[j] + ((p[j] - q[j]) * k) / n) * 1000)); raw.push(x.map((v) => v / 1000)); ink.push(...x, raw.length * ms); } }); return { stroke: S.toStroke(raw, w), ink }; };
  const shape = (c) => c.strokes.map((s) => [Array.from({ length: s.p.length / 2 }, (_, i) => [s.p[i * 2] * S.C.U, s.p[i * 2 + 1] * S.C.U]), s.w]);
  const draw = (c, how, o) => { const k = shape(c).map(([p, w]) => how(p, w, o)); return { car: { rider: c.rider, strokes: k.map((x) => x.stroke) }, ink: k.map((x) => x.ink) }; };
  const roll = (car, day) => { const r = new S.Run(car, S.makeCourse(day)); while (!r.done) { if (r.stuck > 0.4) r.kick(); r.step(); } return r; };

  const day = +new Date(now() + 9 * 3600e3).toISOString().slice(0, 10).replace(/-/g, ""), names = ["평범한 차", "큰 바퀴", "네모 바퀴", "세모 바퀴", "바퀴 다섯", "키 큰 차"]; let pass = 0, all = 0;
  const g = draw(cars["큰 바퀴"], hand), me = uuid(), code0 = S.encode(g.car, day, []);
  if (want("hand")) {
  log("손으로 그린 그림");
  for (const n of names) for (const hz of [30, 60, 120, 240]) for (const speed of [1.5, 6, 15, 25]) for (const px of [55, 61, 110]) { const g = draw(cars[n], hand, { hz, speed, px }); all++; if ((await post({ start: 1, pid: uuid(), code: S.encode(g.car, day, []), ink: g.ink })).ticket) pass++; }
  ok("느리고 빠른 손 " + all + "가지가 모두 통과", pass, all);
  for (const gap of [0.09, 0.12, 0.25]) { const b = draw(cars["큰 바퀴"], robot, gap); ok("프로그램이 그린 그림 간격 " + gap, (await post({ start: 1, pid: me, code: S.encode(b.car, day, []), ink: b.ink })).error, "bot"); }
  { const b = draw(cars["큰 바퀴"], robot, 0.12); b.ink.forEach((a) => { let t = 0; for (let k = 2; k < a.length; k += 3) a[k] = t += 5 + Math.floor(rnd() * 12); }); ok("프로그램이 시간만 들쭉날쭉하게", (await post({ start: 1, pid: me, code: S.encode(b.car, day, []), ink: b.ink })).error, "bot"); }
  ok("손자국 없음", (await post({ start: 1, pid: me, code: code0 })).error, "bot");
  ok("손자국과 다른 그림", (await post({ start: 1, pid: me, code: S.encode({ ...g.car, strokes: [...g.car.strokes].reverse() }, day, []), ink: g.ink })).error, "bot");
  ok("순식간에 그림", (await post({ start: 1, pid: me, code: code0, ink: g.ink.map((a) => a.map((v, i) => (i % 3 === 2 ? 0 : v))) })).error, "bot");

  }
  if (want("send")) {
  log("기록 올리기"); // 완주하는 차를 하나 찾는다
  let c, r; for (const n of names) for (const speed of [4, 8, 12]) if (!r || !r.finished) { c = draw(cars[n], hand, { speed }); r = roll(c.car, day); }
  if (!r.finished) throw new Error("완주하는 차가 없다"); // 길이 바뀌면 names에 다른 차를 넣는다
  const code = S.encode(c.car, day, r.kicks), send = { pid: me, name: "시험", code, steps: r.n }, need = (r.n / 60) * 1000;
  const { ticket } = await post({ start: 1, pid: me, code: S.encode(c.car, day, []), ink: c.ink });
  ok("확인증 없이", (await post(send)).error, "ticket");
  ok("가짜 확인증", (await post({ ...send, ticket: Date.now() - 1e6 + ".abc" })).error, "ticket");
  ok("출발하자마자 도착", (await post({ ...send, ticket })).error, "bot");
  after(need); ok("남의 확인증", (await post({ ...send, pid: uuid(), ticket })).error, "ticket");
  ok("다른 그림에 쓴 확인증", (await post({ ...send, code: S.encode(g.car, day, r.kicks), ticket })).error, "ticket");
  for (const k of [1, 30, 600, r.n - 700]) ok(k + "스텝 빠르다고 거짓말", (await post({ ...send, steps: r.n - k, ticket })).error, "fake");
  ok("더 느리다고 거짓말", (await post({ ...send, steps: r.n + 1, ticket })).error, "fake");
  ok("발차기를 바꿔치기", (await post({ ...send, code: S.encode(c.car, day, r.kicks.length ? r.kicks.map((v) => v + 7) : [100]), ticket })).error, "fake");
  ok("거짓말은 하나도 안 올라감", rows.length, 0);
  after(need / 2); chunks = 0; const good = await post({ ...send, ticket }); ok("진짜 기록 (x2로 달림)", good.me && good.me.rank, 1); ok("여러 토막으로, 중간에 꺼져도 확인했다", chunks > 3 && down > 0, true); log("       토막", chunks);
  after(7 * 3600e3); ok("너무 오래된 확인증", ["ticket", "day"].includes((await post({ ...send, ticket })).error), true); Date.now = now;
  ok("밖에서 토막 검사 부르기", (await checker(new Request("http://x/", { method: "POST", headers: { "x-chunk": "x" }, body: "" }))).status, 403);

  }
  if (want("split")) {
  log("나눠 굴리기"); const { start, freeze, thaw } = await import(pathToFileURL(dir + "draw-roll-check/resume.mjs"));
  const print = (r) => JSON.stringify([r.n, r.maxX, r.finished, r.x, r.body.getAngle(), r.body.getLinearVelocity(), r.flipN]);
  for (const d of [0, 1, 20261231]) for (const n of ["큰 바퀴", "바퀴 다섯", "네모 바퀴"]) {
    const a = roll(cars[n], d), x = S.decode(S.encode(cars[n], d, a.kicks)); let l = start(S, x);
    while (!l.run.done) { l.run.step(); if (l.run.n % 370 === 0 && !l.run.done) l = thaw(planck, S, x, freeze(planck, l)); }
    ok(`${d}번 길 ${n} ${Math.floor(a.maxX)}m`, print(l.run), print(a));
  }
  }
  log(bad ? `\n틀린 것 ${bad}개` : "\n모두 통과"); process.exit(bad ? 1 : 0);
}
