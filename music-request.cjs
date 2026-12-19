const music = require("./music.cjs");
module.exports = async function musicRequest(request) {
  const { query, id } = request;
  if (typeof query === "string" && query.trim() && query.length <= 500)
    return {
      result: await music.search(query.trim(), require("./music-source.cjs")),
    };
  if (typeof id !== "string" || !/^[a-zA-Z0-9_-]{11}$/.test(id))
    return { status: 400 };
  const song = await music.audio(id);
  if (song.ext !== "m4a") return { status: 415 };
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
    return { status: size > 12582912 ? 413 : 502 };
  }
  const data = await upstream.arrayBuffer();
  if (data.byteLength !== size) return { status: 502 };
  return { data };
};
