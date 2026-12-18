import { chromium } from "playwright";
import { readFileSync } from "node:fs";
import { spawn, execFileSync } from "node:child_process";
import { strict as assert } from "node:assert";
const data = execFileSync(
  "ffmpeg",
  [
    "-hide_banner",
    "-loglevel",
    "error",
    "-f",
    "lavfi",
    "-i",
    "color=c=indigo:size=3840x2160:rate=120,drawbox=x=100:y=100:w=1600:h=1000:color=yellow:t=12",
    "-frames:v",
    "240",
    "-vcodec",
    "libx264",
    "-threads",
    "2",
    "-level",
    "6.2",
    "-preset",
    "ultrafast",
    "-bf",
    "0",
    "-g",
    "30",
    "-bsf:v",
    "h264_metadata=aud=insert",
    "-f",
    "h264",
    "pipe:1",
  ],
  { maxBuffer: 10000000 },
);
const app = spawn(process.env.SKY_BINARY||"desktop/target/release/orbita", ["--test-server"]);
const url = await new Promise((resolve) =>
  app.stdout.once("data", (d) => resolve(d.toString().trim())),
);
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM||"/usr/bin/chromium",
  args: ["--no-sandbox"],
});
try {
  const page = await browser.newPage();
  page.on("pageerror", console.log);
  await page.route("**/clients.js", (r) =>
    r.fulfill({
      contentType: "text/javascript",
      body: readFileSync("clients.js", "utf8").replaceAll(
        "import.meta.env.VITE_CLIENT",
        "'desktop'",
      ),
    }),
  );
  await page.route("**/input.h264", (r) =>
    r.fulfill({ body: data, contentType: "application/octet-stream" }),
  );
  await page.goto(url);
  const metrics = await page.evaluate(async () => {
    const data = new Uint8Array(
      await (await fetch("/input.h264")).arrayBuffer(),
    );
    const lib = await import("/clients.js");
    const frames = [];
    const collect = lib.splitter((d) => frames.push(d));
    for (let i = 0; i < data.length; i += 8191)
      collect(data.subarray(i, i + 8191));
    collect(new Uint8Array([0, 0, 0, 1, 9, 240]));
    let index = 0,
      clock = 0;
    const prev = window.fetch;
    window.fetch = async (path, ...args) =>
      path !== "/capture"
        ? prev(path, ...args)
        : new Response(
            new ReadableStream({
              async pull(ctrl) {
                if (frames.length === 0) return await new Promise(() => {});
                if (!clock) clock = performance.now();
                await new Promise((r) =>
                  setTimeout(
                    r,
                    Math.max(
                      0,
                      clock + (index++ * 1000) / 120 - performance.now(),
                    ),
                  ),
                );
                ctrl.enqueue(frames.shift());
              },
            }),
          );
    const count = frames.length;
    const stream = await lib.nativeScreen();
    const track = stream.getVideoTracks()[0];
    const reader = new MediaStreamTrackProcessor({
      track,
    }).readable.getReader();
    let got = 0,
      width,
      height;
    const start = performance.now();
    await Promise.race([
      new Promise((resolve) => setTimeout(resolve, 3200)),
      (async () => {
        while (got < count - 2) {
          const { done, value } = await reader.read();
          if (done) return;
          got++;
          width = value.displayWidth;
          height = value.displayHeight;
          value.close();
        }
      })(),
    ]);
    track.stop();
    return { count, got, width, height, elapsed: performance.now() - start };
  });
  console.log(metrics);
  assert.equal(metrics.count, 240);
  assert.equal(metrics.width, 3840);
  assert.equal(metrics.height, 2160);
  assert(metrics.got > 200);
} finally {
  await browser.close();
  app.kill();
}
