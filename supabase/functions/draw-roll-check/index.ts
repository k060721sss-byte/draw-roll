// 그린 대로 굴러감 기록 확인 — Supabase Edge Function (이름: "draw-roll-check"). draw-roll-rank만 부른다. "Verify JWT"는 끄고 resume.mjs도 같이 배포한다
// 같은 그림 + 같은 길 + 같은 발차기 = 같은 결과. 한 토막 굴리고, 덜 끝났으면 굴리던 상태를 돌려준다. 받는 것 = "스텝 코드\n굴리던 상태"
// 커밋 번호는 draw-roll-rank와 늘 같게 고친다
import "https://raw.githubusercontent.com/k060721sss-byte/draw-roll/a5c8c1eff43a715d7196fa374167e3ce74ff374d/dmath.js";
import "https://raw.githubusercontent.com/k060721sss-byte/draw-roll/a5c8c1eff43a715d7196fa374167e3ce74ff374d/planck.min.js";
import "https://raw.githubusercontent.com/k060721sss-byte/draw-roll/a5c8c1eff43a715d7196fa374167e3ce74ff374d/sim.js";
import { freeze, start, thaw } from "./resume.mjs";

// deno-lint-ignore no-explicit-any
const S = (globalThis as any).Sim, pl = (globalThis as any).planck;
const BUDGET = 500; // 한 번에 굴리는 시간(ms). Supabase는 계산을 2초까지만 준다

function chunk(body: string) {
  const t0 = performance.now(), nl = body.indexOf("\n"), [n, code] = body.slice(0, nl).split(" "), steps = +n, d = S.decode(code), saved = body.slice(nl + 1);
  const live = saved ? thaw(pl, S, d, saved) : start(S, d), run = live.run;
  while (!run.done) {
    run.step();
    if (run.n >= steps && !run.done) return "fake"; // 말한 시간이 됐는데 아직 못 갔다
    if (run.n % 30 === 0 && !run.done && performance.now() - t0 > BUDGET) return freeze(pl, live);
  }
  return run.finished && run.n === steps ? "ok" : "fake";
}
// draw-roll-rank의 sign("chunk")과 같은 값
const pass = (async () => {
  const enc = new TextEncoder(), key = await crypto.subtle.importKey("raw", enc.encode("draw-roll " + Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return [...new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode("chunk")))].map((v) => v.toString(16).padStart(2, "0")).join("");
})();

Deno.serve(async (req) => req.method === "POST" && req.headers.get("x-chunk") === await pass ? new Response(chunk(await req.text())) : new Response("no", { status: 403 }));
