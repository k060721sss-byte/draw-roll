// 사용: FONTS=<Jua.ttf, BagelFatOne.ttf 폴더> OUT=<폴더> [STILL=1] [SEG=0,3] [VLANG=en] node tools/shorts/shoot.js
const http = require("http"), fs = require("fs"), path = require("path"), { spawn } = require("child_process"), { chromium } = require("playwright");
const ROOT = path.resolve(__dirname, "../.."), OUT = process.env.OUT, FONTS = process.env.FONTS, STILL = !!process.env.STILL; fs.mkdirSync(OUT, { recursive: true });
const srv = http.createServer((q, r) => { const u = q.url.split("?")[0], p = u.startsWith("/font/") ? path.join(FONTS, path.basename(u)) : path.join(ROOT, path.normalize(u)); fs.readFile(p, (e, d) => { r.writeHead(e ? 404 : 200, { "content-type": { ".html": "text/html", ".js": "text/javascript" }[path.extname(p)] || "application/octet-stream" }); r.end(e ? "" : d); }); });
srv.listen(0, async () => {
  const b = await chromium.launch(), url = `http://localhost:${srv.address().port}/tools/shorts/render.html?lang=${process.env.VLANG || "ko"}`;
  const first = await b.newPage(); await first.goto(url); const n = await first.evaluate(() => EDL.length); await first.close();
  const todo = process.env.SEG ? process.env.SEG.split(",").map(Number) : [...Array(n).keys()];
  await Promise.all([0, 1, 2, 3].map(async () => {
    const p = await b.newPage(); p.on("pageerror", (e) => { console.error(e); process.exit(1); }); await p.goto(url);
    while (todo.length) {
      const i = todo.shift(), total = await p.evaluate((i) => seg(i), i), meta = [], id = String(i).padStart(2, "0");
      const ff = STILL ? null : spawn("ffmpeg", ["-y", "-loglevel", "error", "-f", "image2pipe", "-c:v", "mjpeg", "-framerate", "60", "-i", "-", "-c:v", "libx264", "-preset", "veryfast", "-crf", "15", "-pix_fmt", "yuv420p", "-color_range", "tv", "-vf", "scale=in_range=pc:out_range=tv", `${OUT}/${id}.mp4`], { stdio: ["pipe", "inherit", "inherit"] });
      const fin = ff && new Promise((r) => ff.on("close", r));
      for (let k = 0; k < total; k++) {
        const w = !STILL || k % 40 === 20 || k === total - 1, o = await p.evaluate((w) => next(w), w), im = o.img && Buffer.from(o.img, "base64"); delete o.img; meta.push(o);
        if (STILL) { if (im) fs.writeFileSync(`${OUT}/${id}_${String(k).padStart(4, "0")}.jpg`, im); } else if (!ff.stdin.write(im)) await new Promise((r) => ff.stdin.once("drain", r));
      }
      if (ff) { ff.stdin.end(); await fin; } fs.writeFileSync(`${OUT}/${id}.json`, JSON.stringify(meta)); console.log("seg", i, (total / 60).toFixed(2) + "s", "m", meta[total - 1].m.toFixed(1), "rider", meta[total - 1].on);
    }
  }));
  await b.close(); srv.close();
});
