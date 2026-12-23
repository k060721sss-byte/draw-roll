// 사용: FONTS=<폰트 폴더> OUT=<폴더> [STEPS=170,185] node tools/shorts/cover.js   → 표지 PNG 4장 (숏츠·릴스 × 한·영)
const http = require("http"), fs = require("fs"), path = require("path"), { chromium } = require("playwright");
const ROOT = path.resolve(__dirname, "../.."), { FONTS, OUT, STEPS } = process.env; fs.mkdirSync(OUT, { recursive: true });
const srv = http.createServer((q, r) => { const u = q.url.split("?")[0], p = u.startsWith("/font/") ? path.join(FONTS, path.basename(u)) : path.join(ROOT, path.normalize(u)); fs.readFile(p, (e, d) => { r.writeHead(e ? 404 : 200, { "content-type": { ".html": "text/html", ".js": "text/javascript" }[path.extname(p)] || "application/octet-stream" }); r.end(e ? "" : d); }); });
srv.listen(0, async () => {
  const b = await chromium.launch(), p = await b.newPage(); p.on("pageerror", (e) => console.error(e)); await p.goto(`http://localhost:${srv.address().port}/tools/shorts/cover.html`);
  for (const s of (STEPS || "152").split(",")) for (const k of ["shorts", "reels"]) for (const l of STEPS ? ["ko"] : ["ko", "en"]) fs.writeFileSync(`${OUT}/cover-${k}-${l}${STEPS ? "-" + s : ""}.png`, Buffer.from(await p.evaluate(([k, l, s]) => cover(k, l, s), [k, l, +s]), "base64"));
  await b.close(); srv.close();
});
