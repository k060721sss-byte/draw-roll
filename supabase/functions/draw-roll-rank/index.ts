// 그린 대로 굴러감 랭킹 서버 — Supabase Edge Function (이름: "draw-roll-rank")
// 먼저 supabase/draw_roll_rank.sql 을 실행한다. 함수 설정에서 "Verify JWT"는 끈다. 따로 넣을 시크릿은 없다.
// 받는 것: { day }                          → 순위표
//          { day, pid }                     → 순위표 + 내 순위
//          { start, pid, code, ink }        → 출발 확인증 (사람이 그린 그림인지 보고, 출발한 시각을 도장 찍어 준다)
//          { pid, name, code, steps, ticket } → 기록 올리기 + 순위표
// 같은 폴더의 human.mjs(손으로 그렸나)도 같이, 그리고 draw-roll-check 함수(다시 굴려 보기)도 따로 배포한다
// 물리는 게임과 같은 파일을 커밋 번호로 고정해서 쓴다. sim.js·dmath.js·planck.min.js를 바꾸면 아래 번호를 새 커밋으로 고치고 다시 배포할 것
import "https://raw.githubusercontent.com/k060721sss-byte/draw-roll/a5c8c1eff43a715d7196fa374167e3ce74ff374d/dmath.js";
import "https://raw.githubusercontent.com/k060721sss-byte/draw-roll/a5c8c1eff43a715d7196fa374167e3ce74ff374d/planck.min.js";
import "https://raw.githubusercontent.com/k060721sss-byte/draw-roll/a5c8c1eff43a715d7196fa374167e3ce74ff374d/sim.js";
import { byHand } from "./human.mjs";

// deno-lint-ignore no-explicit-any
const S = (globalThis as any).Sim, V = 3; // V = 지금 규칙의 그림 코드 버전
const TOP = 20;
const NEED_TICKET = true;                  // 출발 확인증이 없으면 거절. 확인증을 받는 게임(game.js)이 먼저 올라가 있어야 한다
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

// 서버만 아는 열쇠로 찍는 도장
let key: Promise<CryptoKey> | null = null;
async function sign(text: string) {
  key ??= crypto.subtle.importKey("raw", new TextEncoder().encode("draw-roll " + Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return [...new Uint8Array(await crypto.subtle.sign("HMAC", await key, new TextEncoder().encode(text)))].map((v) => v.toString(16).padStart(2, "0")).join("");
}

// 다시 굴려서 말한 시간에 정말 도착하는지 끝까지 본다. 굴리는 일은 draw-roll-check가 한 토막씩 한다.
// 계산 한도는 실행 중인 서버 하나에 매겨져서, 여기서 같이 굴리면 기다리던 요청까지 꺼진다. 꺼진 토막은 다시 시키고, 끝까지 못 보면 받아 주지 않는다
async function check(code: string, steps: number): Promise<boolean> {
  const pass = await sign("chunk"); let saved = "", miss = 0;
  for (let n = 1; n <= 80; n++) {
    let good = false, out = "";
    try { // 저쪽이 꺼지면 답을 읽는 도중에 끊기기도 한다
      const res = await fetch(`${Deno.env.get("SUPABASE_URL")}/functions/v1/draw-roll-check`, { method: "POST", headers: { "x-chunk": pass }, body: `${steps} ${code}\n${saved}` });
      out = await res.text(); good = res.ok;
    } catch (e) { out = String(e); }
    if (!good) { if (++miss > 12) { console.log("chunk", out.slice(0, 200)); throw new Error("chunk"); } await new Promise((r) => setTimeout(r, 100 * miss)); continue; }
    if (out === "ok" || out === "fake") { console.log(out, steps, "chunks", n, "miss", miss); return out === "ok"; }
    saved = out;
  }
  throw new Error("too long");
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
    try { const s = await req.text(); if (s.length > 40000) return json(req, { error: "bad" }, 400); body = JSON.parse(s); } catch { body = null; }
    if (!body || typeof body !== "object") return json(req, { error: "bad" }, 400);
    const pid = isPid(body.pid) ? body.pid : null;

    if (body.code === undefined) {
      const day = Number(body.day ?? 0);
      return Number.isInteger(day) && day >= 0 && day < 1e8 ? json(req, await board(day, pid)) : json(req, { error: "bad" }, 400);
    }

    const d = S.decode(String(body.code)), steps = Number(body.steps), seal = (at: string) => sign(`${pid}|${at}|${S.encode(d.car, d.day, [])}`);
    if (body.start) {
      if (!pid || !d || S.encode(d.car, d.day, []) !== body.code) return json(req, { error: "bad" }, 400);
      if (!openDay(d.day)) return json(req, { error: "day" }, 400);
      if (!byHand(S, d.car, body.ink)) return json(req, { error: "bot" }, 400);
      const at = String(Date.now());
      return json(req, { ticket: `${at}.${await seal(at)}` });
    }
    if (!pid || !d || !Number.isInteger(steps) || steps < 600 || steps > S.C.MAX_STEPS) return json(req, { error: "bad" }, 400);
    if (!openDay(d.day)) return json(req, { error: "day" }, 400); // 자정을 넘겨 도착한 사람까지는 받는다
    const code = S.encode(d.car, d.day, d.kicks);
    if (code !== body.code) return json(req, { error: "bad" }, 400); // 예전 버전 코드도 여기서 걸린다
    if (NEED_TICKET || body.ticket) { // 그 사람이 그 그림으로 출발했고, 그만큼 시간이 정말 흘렀나 (x2로 봐도 절반은 걸린다)
      const [at, mark] = String(body.ticket ?? "").split("."), past = Date.now() - Number(at);
      if (!mark || mark !== await seal(at)) return json(req, { error: "ticket" }, 400);
      if (past < (steps / 120) * 1000 - 5000) return json(req, { error: "bot" }, 400);
      if (past > 6 * 3600e3) return json(req, { error: "ticket" }, 400);
    }
    const name = cleanName(body.name);
    if (!name) return json(req, { error: "name" }, 400);
    if (tooMany(req)) return json(req, { error: "many" }, 429);

    const at = `v=eq.${V}&day=eq.${d.day}&pid=eq.${pid}`;
    const old = (await (await db(`${at}&select=steps`)).json())[0];
    if (old && old.steps <= steps) {
      await db(at, { method: "PATCH", body: JSON.stringify({ name }) }); // 더 느린 기록이면 이름만 바꾼다
    } else {
      if (!await check(code, steps)) return json(req, { error: "fake" }, 400);
      const res = await db("on_conflict=v,day,pid", {
        method: "POST", headers: { Prefer: "resolution=merge-duplicates" },
        body: JSON.stringify({ v: V, day: d.day, pid, name, steps, code, checked: true, created_at: new Date().toISOString() }),
      });
      if (res.status === 409) return json(req, { error: "copy" }, 409);
    }
    return json(req, await board(d.day, pid));
  } catch (e) {
    console.error(e);
    return json(req, { error: "server" }, 500);
  }
});
