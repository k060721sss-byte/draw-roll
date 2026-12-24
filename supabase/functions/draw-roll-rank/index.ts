// 그린 대로 굴러감 랭킹 서버 — Supabase Edge Function (이름: "draw-roll-rank")
// 먼저 supabase/draw_roll_rank.sql 을 실행한다. 함수 설정에서 "Verify JWT"는 끈다. 따로 넣을 시크릿은 없다.
// 받는 것: { day }                          → 순위표
//          { day, pid }                     → 순위표 + 내 순위
//          { pid, name, code, steps }       → 기록 올리기 + 순위표
// 물리는 게임과 같은 파일을 커밋 번호로 고정해서 쓴다. sim.js·dmath.js·planck.min.js를 바꾸면 아래 번호를 새 커밋으로 고치고 다시 배포할 것
import "https://raw.githubusercontent.com/k060721sss-byte/draw-roll/a5c8c1eff43a715d7196fa374167e3ce74ff374d/dmath.js";
import "https://raw.githubusercontent.com/k060721sss-byte/draw-roll/a5c8c1eff43a715d7196fa374167e3ce74ff374d/planck.min.js";
import "https://raw.githubusercontent.com/k060721sss-byte/draw-roll/a5c8c1eff43a715d7196fa374167e3ce74ff374d/sim.js";

// deno-lint-ignore no-explicit-any
const S = (globalThis as any).Sim, V = 3; // V = 지금 규칙의 그림 코드 버전
const TOP = 20, BUDGET = 1000;             // 다시 굴려 보는 시간 한도(ms). Supabase는 요청 하나에 계산 2초까지만 준다
const ORIGINS = ["https://5bunman.kr", "https://www.5bunman.kr", "https://k060721sss-byte.github.io", "http://localhost:5500", "http://127.0.0.1:5500"];

function json(req: Request, body: unknown, status = 200) {
  const o = req.headers.get("origin") ?? "";
  return new Response(body === null ? null : JSON.stringify(body), {
    status,
    headers: {
      "Access-Control-Allow-Origin": ORIGINS.includes(o) ? o : ORIGINS[0], "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "content-type", "Vary": "Origin", "Content-Type": "application/json", "Cache-Control": "no-store",
    },
  });
}

async function db(query: string, init: RequestInit = {}) {
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  const res = await fetch(`${Deno.env.get("SUPABASE_URL")}/rest/v1/draw_roll_rank?${query}`, {
    ...init, headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json", ...(init.headers ?? {}) },
  });
  if (!res.ok && res.status !== 409) throw new Error(`db ${res.status} ${await res.text()}`);
  return res;
}
async function count(query: string) {
  const res = await db(query + "&select=steps&limit=1", { headers: { Prefer: "count=exact" } });
  await res.body?.cancel();
  return Number((res.headers.get("content-range") ?? "/0").split("/")[1]) || 0;
}

const kst = (ago = 0) => +new Date(Date.now() + 9 * 3600e3 - ago * 86400e3).toISOString().slice(0, 10).replace(/-/g, "");
// 정해진 길: 2027년 1월 1일 0시(한국)에 0번에서 1번 길로 바뀐다. 0시 전에 출발한 사람까지는 한 시간 동안 받고, 폰 시계가 조금 빠른 것도 봐준다
const SEASON2 = Date.parse("2027-01-01T00:00:00+09:00");
const openDay = (d: number) => d === 0 ? Date.now() < SEASON2 + 3600e3 : d === 1 ? Date.now() > SEASON2 - 300e3 : d === kst() || d === kst(1);
const isPid = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(v);
const BAD = /시발|씨발|씨빨|ㅅㅂ|병신|ㅂㅅ|개새|새끼|지랄|좆|보지|자지|섹스|느금|니애미|fuck|shit|bitch|nigg|cunt/i;
function cleanName(v: unknown) {
  const s = [...String(v ?? "").normalize("NFC").replace(/[\p{C}\p{Z}]+/gu, " ").trim()].slice(0, 10).join("").trim();
  return BAD.test(s.replace(/[\s._\-]/g, "")) ? "" : s;
}

// 같은 그림 + 같은 길 + 같은 발차기 = 같은 결과. 다시 굴려서 말한 시간에 정말 도착하는지 본다
// deno-lint-ignore no-explicit-any
function check(d: any, steps: number): "ok" | "fake" | "unknown" {
  const t0 = performance.now(), run = new S.Run(d.car, S.makeCourse(d.day), d.kicks);
  while (!run.done) {
    run.step();
    if (run.n >= steps && !run.done) return "fake"; // 말한 시간이 됐는데 아직 못 갔다. 터무니없이 빠른 거짓말은 여기서 바로 걸린다
    if (run.n % 60 === 0 && performance.now() - t0 > BUDGET) { console.log("unknown", run.n, "/", steps); return "unknown"; }
  }
  return run.finished && run.n === steps ? "ok" : "fake";
}

async function board(day: number, pid: string | null) {
  const at = `v=eq.${V}&day=eq.${day}`;
  const [rows, total, mine] = await Promise.all([
    db(`${at}&select=pid,name,steps,code&order=steps.asc,created_at.asc&limit=${TOP}`).then((r) => r.json()),
    count(at),
    pid ? db(`${at}&pid=eq.${pid}&select=steps`).then((r) => r.json()) : [],
  ]);
  const top = rows.map((r: { pid: string; name: string; steps: number; code: string }) => {
    const d = S.decode(r.code); // 발로 찬 시점은 빼고 그림만 내보낸다 (그대로 베껴 올리지 못하게)
    return { name: r.name, steps: r.steps, car: d ? S.encode(d.car, d.day, []) : "", me: r.pid === pid };
  });
  let me = null;
  if (mine[0]) {
    const i = top.findIndex((r: { me: boolean }) => r.me);
    me = { steps: mine[0].steps, rank: i >= 0 ? i + 1 : (await count(`${at}&steps=lt.${mine[0].steps}`)) + 1 };
  }
  return { day, top, total, me };
}

// 같은 IP에서 10분에 30번까지만 올린다 (인스턴스 메모리 기준)
const hits = new Map<string, { n: number; from: number }>();
function tooMany(req: Request) {
  const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "unknown", now = Date.now();
  if (hits.size > 5000) hits.clear();
  const h = hits.get(ip);
  if (!h || now - h.from > 600e3) { hits.set(ip, { n: 1, from: now }); return false; }
  return ++h.n > 30;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return json(req, null, 204);
  if (req.method !== "POST") return json(req, { error: "post" }, 405);
  const origin = req.headers.get("origin");
  if (origin && !ORIGINS.includes(origin)) return json(req, { error: "origin" }, 403);
  try {
    // deno-lint-ignore no-explicit-any
    let body: any;
    try { const s = await req.text(); if (s.length > 9000) return json(req, { error: "bad" }, 400); body = JSON.parse(s); } catch { body = null; }
    if (!body || typeof body !== "object") return json(req, { error: "bad" }, 400);
    const pid = isPid(body.pid) ? body.pid : null;

    if (body.code === undefined) {
      const day = Number(body.day ?? 0);
      return Number.isInteger(day) && day >= 0 && day < 1e8 ? json(req, await board(day, pid)) : json(req, { error: "bad" }, 400);
    }

    const d = S.decode(String(body.code)), steps = Number(body.steps);
    if (!pid || !d || !Number.isInteger(steps) || steps < 600 || steps > S.C.MAX_STEPS) return json(req, { error: "bad" }, 400);
    if (!openDay(d.day)) return json(req, { error: "day" }, 400); // 자정을 넘겨 도착한 사람까지는 받는다
    const code = S.encode(d.car, d.day, d.kicks);
    if (code !== body.code) return json(req, { error: "bad" }, 400); // 예전 버전 코드도 여기서 걸린다
    const name = cleanName(body.name);
    if (!name) return json(req, { error: "name" }, 400);
    if (tooMany(req)) return json(req, { error: "many" }, 429);

    const at = `v=eq.${V}&day=eq.${d.day}&pid=eq.${pid}`;
    const old = (await (await db(`${at}&select=steps`)).json())[0];
    if (old && old.steps <= steps) {
      await db(at, { method: "PATCH", body: JSON.stringify({ name }) }); // 더 느린 기록이면 이름만 바꾼다
    } else {
      const c = check(d, steps);
      if (c === "fake") return json(req, { error: "fake" }, 400);
      const res = await db("on_conflict=v,day,pid", {
        method: "POST", headers: { Prefer: "resolution=merge-duplicates" },
        body: JSON.stringify({ v: V, day: d.day, pid, name, steps, code, checked: c === "ok", created_at: new Date().toISOString() }),
      });
      if (res.status === 409) return json(req, { error: "copy" }, 409);
    }
    return json(req, await board(d.day, pid));
  } catch (e) {
    console.error(e);
    return json(req, { error: "server" }, 500);
  }
});
