const fs = require("node:fs"),
  os = require("node:os"),
  path = require("node:path");
const { randomBytes } = require("node:crypto");
const { pipeline } = require("node:stream/promises");
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sky-chat-"));
const files = new Map(),
  MB = 1048576;
let reserved = 0;
const limit = Number(process.env.SKY_UPLOAD_MB || 400) * MB;
const token = () => randomBytes(24).toString("base64url");
function discard(id) {
  const f = files.get(id);
  if (!f) return;
  files.delete(id);
  reserved -= f.size;
  fs.unlink(path.join(dir, id), () => {});
}
setInterval(() => {
  for (const [id, f] of files)
    if (f.expires < Date.now() && !f.busy) discard(id);
}, 60000).unref();
function begin(s, t, v) {
  const { size, type, name } = v;
  if (
    typeof type !== "string" ||
    typeof name !== "string" ||
    !Number.isSafeInteger(size) ||
    size <= 0
  )
    return;
  const max = type.startsWith("image/")
    ? 25
    : type.startsWith("video/")
      ? 100
      : 50;
  if (
    size > max * MB ||
    reserved + size > limit ||
    [...files.values()].filter((f) => f.writer === s.id).length >= 3
  )
    return;
  const id = token();
  files.set(id, {
    writer: s.id,
    thread: t,
    size,
    type: type.slice(0, 80),
    name: name.slice(0, 100),
    offset: 0,
    expires: Date.now() + 900000,
  });
  reserved += size;
  return id;
}
function claim(s, t, id) {
  const f = files.get(id);
  if (
    !f ||
    f.writer !== s.id ||
    f.thread !== t ||
    f.busy ||
    f.offset !== f.size
  )
    return;
  delete f.thread;
  delete f.writer;
  f.expires = Date.now() + 86400000;
  return { name: f.name, type: f.type, size: f.size, key: id };
}
function routes(app) {
  app.use("/api/attachment", (req, res, next) => {
    res.set({
      "Cache-Control": "private, no-store",
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, PUT, DELETE, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
      "Referrer-Policy": "no-referrer",
    });
    if (req.method === "OPTIONS") return res.sendStatus(204);
    next();
  });
  app.put("/api/attachment/:id/:offset", async (req, res) => {
    const { id, offset } = req.params,
      f = files.get(id),
      length = Number(req.headers["content-length"]);
    if (
      !f?.writer ||
      f.busy ||
      f.offset !== Number(offset) ||
      !Number.isSafeInteger(length) ||
      length <= 0 ||
      length > MB ||
      f.offset + length > f.size
    )
      return res.sendStatus(409);
    f.busy = true;
    try {
      await pipeline(
        req,
        fs.createWriteStream(path.join(dir, id), {
          flags: f.offset ? "a" : "wx",
        }),
      );
      f.offset += length;
      res.sendStatus(204);
    } catch {
      discard(id);
      if (!res.headersSent) res.sendStatus(400);
    } finally {
      f.busy = false;
    }
  });
  app.delete("/api/attachment/:id", (req, res) => {
    const f = files.get(req.params.id);
    if (f?.writer && !f.busy) discard(req.params.id);
    res.sendStatus(204);
  });
  app.get("/api/attachment/:id", (req, res) => {
    const { id } = req.params,
      f = files.get(id);
    if (!f || f.writer || f.expires < Date.now()) return res.sendStatus(410);
    const media =
      /^(image\/(png|jpeg|gif|webp)|audio\/(webm|mpeg|ogg|mp4)|video\/(mp4|webm))$/.test(
        f.type,
      );
    if (media && req.query.download === undefined) res.type(f.type);
    else
      res
        .attachment(f.name.replace(/[\x00-\x1f\x7f]/g, "_"))
        .type("application/octet-stream");
    res.sendFile(path.join(dir, id));
  });
}
module.exports = { routes, begin, claim, discard };
