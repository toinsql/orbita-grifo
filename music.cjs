const { execFile } = require("node:child_process");
const path = require("node:path");
const { promisify } = require("node:util");
const { pipeline } = require("node:stream/promises");
const { Readable } = require("node:stream");
const jobs = new Map(),
  cache = new Map(),
  active = new Map();
const idPattern = /^[a-zA-Z0-9_-]{11}$/;
async function resolve(key, args, ttl) {
  const entry = cache.get(key);
  if (entry?.until > Date.now()) return entry.data;
  if (jobs.has(key)) return jobs.get(key);
  if (jobs.size >= 3) throw Error("busy");
  const embedded = process.versions.electron;
  const work = promisify(execFile)(
    process.platform === "win32"
      ? embedded
        ? path.join(__dirname, "python", "python.exe")
        : "python"
      : embedded
        ? "/usr/bin/python3"
        : "python3",
    [
      "-X",
      "utf8",
      "-m",
      "yt_dlp",
      "--ignore-config",
      "--no-cache-dir",
      "--no-js-runtimes",
      "--no-remote-components",
      "--no-warnings",
      "--no-progress",
      "--no-playlist",
      "--socket-timeout",
      "7",
      "--retries",
      "0",
      "--extractor-retries",
      "0",
      "--simulate",
      "--print",
      "%(.{id,title,channel,uploader,duration,url,ext,live_status,acodec,vcodec})j",
      ...args,
    ],
    {
      windowsHide: true,
      timeout:
        embedded || process.env.ORBIT_LOCAL_AUDIO === "1" ? 50000 : 26000,
      maxBuffer: 300000,
      env: {
        PATH: process.env.PATH,
        SystemRoot: process.env.SystemRoot || "",
        PYTHONPATH: embedded
          ? path.join(__dirname, "yt-dlp.zip")
          : path.join(__dirname, ".music"),
        PYTHONUTF8: "1",
      },
    },
  )
    .then(({ stdout }) => {
      const data = stdout
        .trim()
        .split(/\r?\n/)
        .filter(Boolean)
        .map((line) => JSON.parse(line));
      if (cache.size >= 120) cache.delete(cache.keys().next().value);
      cache.set(key, { data, until: Date.now() + ttl });
      return data;
    })
    .catch((e) => {
      const reason = /sign in|not a bot/i.test(e.stderr)
        ? "login"
        : /unavailable/i.test(e.stderr)
          ? "unavailable"
          : e.killed
            ? "timeout"
            : String(e.code);
      const detail =
        /requested format|no formats|HTTP Error \d+|IP address|timeout|timed out|certificate|unable to download|not available|challenge|429|configuration|confirm your age|private video|no video formats|blocked|geo.restricted|not a bot/i.exec(
          e.stderr,
        )?.[0] || "unknown";
      console.warn("Public music request failed", reason, detail);
      throw Error(reason);
    })
    .finally(() => jobs.delete(key));
  jobs.set(key, work);
  return work;
}
async function audio(id) {
  if (!idPattern.test(id)) throw Error("id");
  const [data] = await resolve(
    "stream/" + id,
    [
      "-f",
      "bestaudio[protocol=https][ext=m4a]/bestaudio[protocol=https][ext=webm]",
      "--",
      "https://www.youtube.com/watch?v=" + id,
    ],
    900000,
  );
  if (
    !data ||
    data.id !== id ||
    data.vcodec !== "none" ||
    !/^https:\/\/[a-z0-9.-]+\.googlevideo\.com\//i.test(data.url)
  )
    throw Error("unavailable");
  return data;
}
async function search(query, parse) {
  const requested = /^https?:/i.test(query) ? new URL(query) : null;
  const list = requested?.searchParams.get("list");
  const playlist =
    requested &&
    /^https:\/\/(?:(?:www|music|m)\.)?youtube\.com\/playlist\?/i.test(query) &&
    /^[A-Za-z0-9_-]{10,96}$/.test(list || "");
  const link = requested && !playlist ? parse(query) : null;
  if (requested && !playlist && link?.provider !== "YouTube")
    throw Error("link");
  const rows = playlist
    ? await resolve(
        "list/" + list,
        [
          "--flat-playlist",
          "--yes-playlist",
          "--playlist-end",
          "40",
          "--",
          "https://www.youtube.com/playlist?list=" + list,
        ],
        180000,
      )
    : link
      ? [await audio(link.source)]
      : await resolve(
          "find/" + query,
          ["--flat-playlist", "--", "ytsearch10:" + query],
          180000,
        );
  const items = rows
    .filter(
      (x) =>
        idPattern.test(x.id) &&
        x.duration > 0 &&
        x.duration <= 86400 &&
        x.live_status !== "is_live",
    )
    .slice(0, playlist ? 40 : 8)
    .map((x) => ({
      source: x.id,
      cover: "https://i.ytimg.com/vi/" + x.id + "/default.jpg",
      version:
        /\b(remix|cover|live|ao vivo|sped up|slowed|karaoke|nightcore|instrumental|acoustic|acústico|extended)\b/i.exec(
          x.title,
        )?.[0] || "",
      kind: "music",
      provider: "YouTube Music",
      title: String(x.title).slice(0, 110),
      artist: String(x.channel || x.uploader || "YouTube").slice(0, 60),
      duration: Math.round(x.duration),
      url: "https://music.youtube.com/watch?v=" + x.id,
    }));
  return {
    items,
    title: playlist
      ? "Playlist · até 40 faixas"
      : link
        ? "Faixa do link"
        : "Resultados",
  };
}
function register(d) {
  if (d.queue[0]?.provider !== "YouTube Music") return;
  for (const [token, ref] of active)
    if (ref.deref()?.token !== token) active.delete(token);
  active.set(d.token, new WeakRef(d));
}
function routes(app) {
  app.get("/api/song/:token", async (req, res) => {
    const token = req.params.token,
      d = active.get(token)?.deref();
    if (!d || d.token !== token) return res.sendStatus(410);
    const id = d.queue[0].source;
    const range = req.headers.range || "bytes=0-";
    if (!/^bytes=\d{1,12}-\d{0,12}$/.test(range)) return res.sendStatus(416);
    const abort = new AbortController();
    res.on("close", () => abort.abort());
    try {
      const data = await audio(id);
      if (d.token !== token) return res.sendStatus(410);
      const upstream = await fetch(data.url, {
        headers: { Range: range },
        redirect: "error",
        signal: AbortSignal.any([abort.signal, AbortSignal.timeout(90000)]),
      });
      const mime = upstream.headers.get("content-type") || "";
      if (!upstream.ok || !/^audio\/(mp4|webm)/.test(mime)) {
        await upstream.body?.cancel();
        cache.delete("stream/" + id);
        throw Error("stream");
      }
      res.status(upstream.status).set({
        "Content-Type": mime,
        "Cache-Control": "private, no-store",
        "Accept-Ranges": "bytes",
        "Access-Control-Allow-Origin": "*",
        "X-Content-Type-Options": "nosniff",
      });
      for (const name of ["content-range", "content-length"])
        if (upstream.headers.has(name))
          res.set(name, upstream.headers.get(name));
      if (req.method === "HEAD") {
        await upstream.body.cancel();
        res.end();
        return;
      }
      await pipeline(Readable.fromWeb(upstream.body), res);
    } catch {
      if (!res.headersSent && !res.destroyed) res.sendStatus(502);
    }
  });
}
function invalidateAudio(id, song) {
  const key = "stream/" + id;
  if (cache.get(key)?.data?.[0] === song) cache.delete(key);
}
module.exports = { search, register, routes, audio, invalidateAudio };
