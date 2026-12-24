// 굴리던 차를 통째로 글자로 저장했다가 다른 요청에서 이어 굴린다. Supabase는 요청 하나에 계산 2초까지만 줘서 여러 번에 나눠 굴려야 한다.
// 이어 굴린 결과는 한 번에 굴린 것과 끝자리까지 같아야 한다. 물리 파일을 바꾸면 node tools/check_rank.mjs 로 확인할 것

// 차에서 닿는 모든 객체와 함수를 늘 같은 순서로 센다. 같은 차 + 같은 길이면 새로 만들 때마다 순서가 같다
function walk(root, ids = new Map(), list = []) {
  const add = (o) => { if (o && (typeof o === "object" || typeof o === "function") && !ids.has(o)) { ids.set(o, list.length); list.push(o); } };
  add(root);
  for (let i = 0; i < list.length; i++) { const o = list[i]; if (typeof o === "object") for (const k of Object.keys(o)) add(o[k]); }
  return { ids, list };
}

// 달리는 중에 새로 생기는 것(부딪힌 자리 등)의 종류. 모든 짝을 한 번씩 부딪혀 보고 모아 둔다
let kinds = null;
function getKinds(pl) {
  if (kinds) return kinds;
  const w = new pl.World({ gravity: new pl.Vec2(0, -10) }), V = (x, y) => new pl.Vec2(x, y);
  w.createBody().createFixture(new pl.Chain([V(-50, 0), V(0, 0), V(50, 0)]), { friction: 1 });
  const a = w.createDynamicBody(V(0, 0.4)), b = w.createDynamicBody(V(0.2, 0.4));
  for (const x of [a, b]) { x.createFixture(new pl.Box(0.5, 0.5), 1); x.createFixture(new pl.Circle(V(0, 0), 0.5), 1); }
  w.step(1 / 60, 8, 4);
  const protos = new Map(), fns = new Map();
  for (const o of walk(w).list) {
    if (typeof o === "function") { if (/Contact$/.test(o.name)) fns.set(o.name, o); continue; }
    const p = Object.getPrototypeOf(o); if (p && p !== Object.prototype && p !== Array.prototype) protos.set(p.constructor.name, p);
  }
  return (kinds = { protos, fns });
}

export function start(S, d) {
  const run = new S.Run(d.car, S.makeCourse(d.day), d.kicks);
  return { run, base: walk(run) };
}

export function freeze(pl, { run, base }) {
  run.world.m_broadPhase.m_callback = null; // 쓸 때마다 새로 만드는 함수라 저장하지 않는다
  const { protos, fns } = getKinds(pl), ids = new Map(base.ids), list = base.list.slice(), n0 = list.length;
  // 처음부터 있던 것은 번호가 같고, 새로 생긴 것은 뒤에 붙는다
  const id = (o) => { let i = ids.get(o); if (i === undefined) { i = list.length; ids.set(o, i); list.push(o); } return i; };
  const val = (v) => {
    if (typeof v === "number") return Number.isFinite(v) && !Object.is(v, -0) ? v : ["n", Object.is(v, -0) ? "-0" : String(v)];
    if (v === undefined) return ["u"];
    if (v === null || typeof v === "boolean" || typeof v === "string") return v;
    return [id(v)];
  };
  const out = [], shapes = [], shapeId = new Map();
  for (let i = 0; i < list.length; i++) {
    const o = list[i];
    if (typeof o === "function") { if (i >= n0) { if (fns.get(o.name) !== o) throw new Error("resume fn " + o.name); out.push(o.name); } else out.push(0); continue; }
    if (Array.isArray(o)) { out.push([-1, ...o.map(val)]); continue; }
    const p = Object.getPrototypeOf(o), name = p === Object.prototype ? "" : p.constructor.name;
    if (i >= n0 && name && protos.get(name) !== p) throw new Error("resume kind " + name);
    if (o instanceof Map || o instanceof Set) throw new Error("resume " + name);
    const keys = Object.keys(o), sk = name + "|" + keys.join();
    let s = shapeId.get(sk); if (s === undefined) { s = shapes.length; shapeId.set(sk, s); shapes.push([name, keys]); }
    out.push([s, ...keys.map((k) => val(o[k]))]);
  }
  return JSON.stringify({ n0, shapes, out });
}

export function thaw(pl, S, d, text) {
  const { protos, fns } = getKinds(pl), { n0, shapes, out } = JSON.parse(text), live = start(S, d), list = live.base.list.slice();
  if (list.length !== n0) throw new Error("resume base");
  for (let i = n0; i < out.length; i++) {
    const r = out[i];
    if (typeof r === "string") list.push(fns.get(r));
    else if (r[0] < 0) list.push([]);
    else { const name = shapes[r[0]][0]; if (name && !protos.has(name)) throw new Error("resume kind " + name); list.push(name ? Object.create(protos.get(name)) : {}); }
  }
  const val = (v) => !Array.isArray(v) ? v : v[0] === "n" ? Number(v[1]) : v[0] === "u" ? undefined : list[v[0]];
  for (let i = 0; i < out.length; i++) {
    const r = out[i], o = list[i]; if (!Array.isArray(r)) continue;
    if (r[0] < 0) { o.length = 0; for (let k = 1; k < r.length; k++) o.push(val(r[k])); continue; }
    const keys = shapes[r[0]][1];
    for (const k of Object.keys(o)) if (!keys.includes(k)) delete o[k];
    keys.forEach((k, j) => { o[k] = val(r[j + 1]); });
  }
  return live;
}
