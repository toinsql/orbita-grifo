// An upload requires a live room and a single-use ticket. Only a random
// playback capability is shared with the participants. No URL fetching here.
const fs = require("node:fs"),
  os = require("node:os"),
  path = require("node:path");
const { randomUUID } = require("node:crypto");
const { pipeline } = require("node:stream/promises");
const pending = new Map(),
  files = new Map();
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sky-audio-"));
const limit = 12 * 1024 * 1024;
let used = 0;
function discard(id) {
  const f = files.get(id);
  if (!f) return;
  files.delete(id);
  used -= f.size;
  fs.unlink(f.path, () => {});
}
function prune(room, queue) {
  for (const [id, file] of files)
    if (
      file.room === room &&
      !queue.some((x) => x.source === id) &&
      file.queued
    )
      discard(id);
}
function attach(s, get) {
  let previous = 0;
  s.on("audio:ticket", (reply) => {
    if (typeof reply !== "function") return;
    const { room, hub } = get();
    if (
      !room ||
      hub?.muted() ||
      Date.now() - previous < 1800 ||
      pending.size >= 100
    )
      return reply(null);
    previous = Date.now();
    const id = randomUUID();
    pending.set(id, { s, room, get });
    setTimeout(() => pending.delete(id), 30000).unref();
    reply(id);
  });
}
function routes(app) {
  app.use("/api/audio", (req, res, next) => {
    res.set({
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, PUT, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    });
    if (req.method === "OPTIONS") return res.sendStatus(204);
    next();
  });
  app.put("/api/audio/:ticket", async (req, res) => {
    const t = pending.get(req.params.ticket);
    if (!t || !t.s.connected || t.get().room !== t.room)
      return res.sendStatus(403);
    pending.delete(req.params.ticket);
    const size = Number(req.headers["content-length"]);
    if (
      !Number.isInteger(size) ||
      size < 128 ||
      size > limit ||
      used + size > 96 * 1024 * 1024 ||
      files.size >= 96
    )
      return res.sendStatus(413);
    const id = randomUUID(),
      location = path.join(dir, id + ".mp3");
    files.set(id, { room: t.room, owner: t.s.id, size, path: location });
    used += size;
    req.setTimeout(45000, () => req.destroy());
    try {
      await pipeline(req, fs.createWriteStream(location, { flags: "wx" }));
      const header = Buffer.alloc(12);
      const fd = await fs.promises.open(location, "r");
      try {
        await fd.read(header, 0, 12, 0);
      } finally {
        await fd.close();
      }
      if (
        header.toString("ascii", 4, 8) === "ftyp" &&
        ["M4A ", "isom", "mp42", "dash", "iso5"].includes(
          header.toString("ascii", 8, 12),
        )
      )
        files.get(id).type = "audio/mp4";
      else if (
        header.toString("ascii", 0, 3) !== "ID3" &&
        !(header[0] === 255 && (header[1] & 230) === 226)
      )
        throw Error();
      setTimeout(() => {
        if (!files.get(id)?.queued) discard(id);
      }, 60000).unref();
      res.json({ id });
    } catch {
      discard(id);
      if (!res.headersSent) res.sendStatus(415);
    }
  });
  app.get("/api/audio/:id", (req, res) => {
    const f = files.get(req.params.id);
    if (!f?.queued) return res.sendStatus(404);
    res.type(f.type || "audio/mpeg").sendFile(f.path);
  });
}
function accept(s, room, id) {
  const f = files.get(id);
  if (!f || f.queued || f.owner !== s.id || f.room !== room) return false;
  f.queued = true;
  return f.type === "audio/mp4" ? "M4A" : "MP3";
}
module.exports = { routes, attach, accept, prune };
