// Optional host UI. Only the person using this browser can choose audio to send.
process.env.ORBIT_LOCAL_AUDIO = "1";
const express = require("express"),
  app = express();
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
    const { data, result, status } = await require("./music-request.cjs")(
      req.body,
    );
    if (status) return res.sendStatus(status);
    if (result) return res.json(result);
    res.type("audio/mp4").send(Buffer.from(data));
  } catch {
    if (!res.headersSent) res.sendStatus(502);
    else res.destroy();
  }
});
app.use(express.static("dist", { index: false }));
app.listen(34781, "127.0.0.1", () =>
  console.log("Orbit Música em http://" + host),
);
