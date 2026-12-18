// Resolve titles only from the three official oEmbed endpoints. No HTML is returned to clients.
const cache = new Map();
function remember(key, value) {
  if (cache.size >= 180) cache.delete(cache.keys().next().value);
  cache.set(key, { at: Date.now(), value });
  return value;
}
async function json(url) {
  const r = await fetch(url, {
    signal: AbortSignal.timeout(8000),
    redirect: "follow",
  });
  if (!r.ok) throw Error("API " + r.status);
  return r.json();
}
async function search(query, parse) {
  const key = query,
    hit = cache.get(key);
  if (hit && Date.now() - hit.at < 180000) return hit.value;
  let title = query,
    original = null;
  if (/^https?:/i.test(query)) {
    original = parse(query);
    if (!original) throw Error("link");
    const base = {
      YouTube: "https://www.youtube.com/oembed",
      Spotify: "https://open.spotify.com/oembed",
      SoundCloud: "https://soundcloud.com/oembed",
    }[original.provider];
    const meta = await json(
      base +
        "?format=json&url=" +
        encodeURIComponent(
          original.provider === "YouTube"
            ? "https://www.youtube.com/watch?v=" + original.source
            : original.url,
        ),
    );
    if (!meta.title) throw Error("title");
    title = String(meta.title)
      .replace(
        /\s*[\[(](official|music video|lyrics|audio|visualizer|vídeo oficial).*$/i,
        "",
      )
      .trim()
      .slice(0, 110);
  }
  const results = async (text) => {
    const body = await json(
      "https://api.audius.co/v1/tracks/search?limit=12&app_name=ConcordSky&query=" +
        encodeURIComponent(text),
    );
    return (body.data || [])
      .filter(
        (x) =>
          x.is_streamable &&
          !x.is_stream_gated &&
          !x.stream_conditions &&
          /^[a-zA-Z0-9]{3,18}$/.test(x.id) &&
          x.duration > 0,
      )
      .slice(0, 8)
      .map((x) => ({
        provider: "Audius",
        kind: "music",
        source: x.id,
        title: String(x.title).slice(0, 90),
        artist: String(x.user?.name || "Audius").slice(0, 48),
        duration: x.duration,
        url: "https://audius.co" + x.permalink,
      }));
  };
  let items = await results(title);
  if (!items.length && / - | by /i.test(title))
    items = await results(
      title.split(/ - | by /i).sort((a, b) => b.length - a.length)[0],
    );
  return remember(key, { title, items, original: original?.provider });
}
module.exports = { search };
