// Optional host UI. Only the person using this browser can choose audio to send.
process.env.ORBIT_LOCAL_AUDIO = "1";
const express = require("express"),
  app = express(),
  music = require("./music.cjs");
const host = "127.0.0.1:34781";
const html = () =>
  require("node:fs")
    .readFileSync("dist/index.html", "utf8")
    .replace("<head>", '<head><meta name="orbit-local-music" content="yes">');
app.use((req, res, next) => {
  if (req.headers.host !== host) return res.sendStatus(403);
  res.set({
    "X-Frame-Options": "DENY",
    "Cross-Origin-Resource-Policy": "same-origin",
    "Cache-Control": "no-store",
  });
  next();
});
app.get("/orbit-health", (_, res) => res.send("Orbit Música"));
app.get("/", (_, res) => res.send(html()));
app.post("/local/music", express.json({ limit: "3kb" }), async (req, res) => {
  if (req.headers.origin !== "http://" + host || !req.is("application/json"))
    return res.sendStatus(403);
  try {
    const { query, id } = req.body;
    if (typeof query === "string" && query.trim() && query.length <= 500)
      return res.json(
        await music.search(query.trim(), require("./deck.cjs").parse),
      );
    if (typeof id !== "string" || !/^[a-zA-Z0-9_-]{11}$/.test(id))
      return res.sendStatus(400);
    const song = await music.audio(id);
    if (song.ext !== "m4a") return res.sendStatus(415);
    const upstream = await fetch(song.url, {
      redirect: "error",
      headers: { Range: "bytes=0-" },
      signal: AbortSignal.timeout(60000),
    });
    const size = Number(upstream.headers.get("content-length"));
    if (
      !upstream.ok ||
      !size ||
      size > 12582912 ||
      !upstream.headers.get("content-type")?.startsWith("audio/mp4")
    ) {
      await upstream.body?.cancel();
      return res.sendStatus(size > 12582912 ? 413 : 502);
    }
    res.type("audio/mp4").set("Content-Length", String(size));
    await require("node:stream/promises").pipeline(
      require("node:stream").Readable.fromWeb(upstream.body),
      res,
    );
  } catch {
    if (!res.headersSent) res.sendStatus(502);
    else res.destroy();
  }
});
app.use(express.static("dist", { index: false }));
app.listen(34781, "127.0.0.1", () =>
  console.log("Orbit Música em http://" + host),
);
