function parse(raw) {
  if (typeof raw !== "string" || raw.length > 500) return;
  let u;
  try {
    u = new URL(raw.trim());
  } catch {
    return;
  }
  if (u.protocol !== "https:" || u.username || u.password || u.port) return;
  const host = u.hostname.replace(/^(www|m|music)\./, ""),
    parts = u.pathname.split("/").filter(Boolean);
  if (host === "youtube.com" || host === "youtu.be") {
    const id =
      host === "youtu.be"
        ? parts[0]
        : parts[0] === "watch"
          ? u.searchParams.get("v")
          : ["live", "embed", "shorts"].includes(parts[0])
            ? parts[1]
            : null;
    if (id && /^[\w-]{11}$/.test(id))
      return {
        provider: "YouTube",
        source: id,
        live: parts[0] === "live",
        url: "https://youtu.be/" + id,
      };
  } else if (host === "open.spotify.com") {
    if (/^intl-[a-z]{2}$/.test(parts[0])) parts.shift();
    const [kind, id] = parts;
    if (
      ["track", "episode", "album", "playlist"].includes(kind) &&
      id &&
      /^[a-zA-Z0-9]{22}$/.test(id)
    )
      return {
        provider: "Spotify",
        source: "spotify:" + kind + ":" + id,
        url: "https://open.spotify.com/" + kind + "/" + id,
      };
  } else if (
    host === "soundcloud.com" &&
    parts.length >= 2 &&
    parts.length <= 3 &&
    parts.every((x) => /^[\w-]+$/.test(x))
  ) {
    const url = "https://soundcloud.com/" + parts.join("/");
    return { provider: "SoundCloud", source: url, url };
  }
}
module.exports = parse;
