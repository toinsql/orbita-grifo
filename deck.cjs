const { randomUUID, randomInt } = require("node:crypto");
const uploads = require("./files.cjs");
const decks = new WeakMap();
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
function state(room) {
  if (!decks.has(room))
    decks.set(room, {
      room: room.id,
      queue: [],
      playing: false,
      time: 0,
      stamp: 0,
      loop: false,
      token: null,
    });
  return decks.get(room);
}
function change(d) {
  d.token = d.queue.length ? randomUUID() : null;
  d.time = 0;
  d.rate = 1;
  d.duration = 0;
  d.rates = [];
  d.stamp = Date.now();
  d.playing = !!d.token;
  require("./music.cjs").register(d);
}
function attach(io, s, get) {
  uploads.attach(s, get);
  let choices = [],
    lastSearch = 0,
    serial = 0;
  s.on("music:search", async (v) => {
    const { room } = get(),
      id = typeof v?.id === "string" ? v.id.slice(0, 60) : "";
    if (
      !room ||
      typeof v?.query !== "string" ||
      !v.query.trim() ||
      v.query.length > 500
    )
      return;
    const report = (result) => s.emit("music:results", { ...result, id });
    if (/spotify\.com|spotify:|spotify\.link/i.test(v.query)) {
      ++serial;
      choices = [];
      return report({
        error:
          "O Spotify não está disponível. Busque pelo nome ou link do YouTube Music.",
      });
    }
    if (Date.now() - lastSearch < 800)
      return report({ error: "Aguarde um instante e tente novamente." });
    lastSearch = Date.now();
    const n = ++serial;
    try {
      const result = await require("./music.cjs").search(v.query.trim(), parse);
      if (n !== serial || get().room !== room) return;
      choices = result.items;
      report(result);
    } catch (e) {
      if (n === serial && get().room === room)
        report({
          error:
            e.message === "login"
              ? "O YouTube pediu verificação ao servidor. Use o Orbit Música local no PC ou envie um arquivo de áudio."
              : "O YouTube não disponibilizou esta busca ou faixa. Tente outro título ou envie um arquivo de áudio.",
        });
    }
  });
  let credits = 18,
    at = Date.now();
  s.on("deck", (v, ack) => {
    const { room, user, hub, channel, persist } = get();
    const respond = (result) => {
      if (typeof ack === "function") ack(result);
      else if (result.error && v?.op === "original")
        s.emit("errorMsg", result.error);
    };
    if (!room || !v || hub?.muted())
      return respond({
        error: "Entre na sala e confira a permissão para controlar a fila.",
      });
    const now = Date.now();
    credits = Math.min(18, credits + (now - at) / 250);
    at = now;
    if (credits < 1)
      return respond({ error: "Aguarde um instante e tente novamente." });
    credits--;
    const d = state(room),
      q = d.queue,
      fail = (msg) => s.emit("errorMsg", msg);
    const lists = (room.playlists ??= []);
    const list = lists.find((x) => x.id === v.id);
    const push = (items) => {
      if (q.length + items.length > 60) return false;
      q.push(
        ...items.map((x) => ({
          ...x,
          id: randomUUID(),
          owner: user.uid,
          exclusive: x.kind === "video" && v.exclusive === true,
          by: user.name,
        })),
      );
      if (!d.token) change(d);
      return true;
    };
    switch (v.op) {
      case "original":
        return respond({
          error:
            "Para compartilhar só áudio, use o Orbit Música na web. Para exibir o YouTube, use o bot de vídeo.",
        });
      case "file": {
        const audioFormat = q.length < 60 && uploads.accept(s, room, v.id);
        if (!audioFormat) return fail("Não foi possível anexar o MP3.");
        push([
          {
            provider: "MP3",
            audioFormat,
            kind: "music",
            source: v.id,
            duration: Math.max(1, Math.min(Number(v.duration) || 1, 86400)),
            title: String(v.title || "Faixa local").slice(0, 80),
            artist:
              typeof v.artist === "string" && v.artist.trim()
                ? v.artist.trim().slice(0, 60)
                : user.name,
          },
        ]);
        break;
      }
      case "select": {
        const chosen = choices.find((x) => x.source === v.source);
        if (!chosen)
          return fail("Busque a música novamente antes de confirmar.");
        if (!push([chosen])) return fail("A fila está cheia.");
        break;
      }
      case "add": {
        const urls = Array.isArray(v.urls) ? v.urls : [v.url];
        if (!urls.length || urls.length > 60)
          return fail("Escolha de 1 a 60 links.");
        const items = urls.map(parse);
        if (items.some((x) => !x))
          return fail("Use links públicos de vídeos do YouTube.");
        if (v.kind !== "video" || items.some((x) => x.provider !== "YouTube"))
          return fail("Para música, busque e confirme uma versão disponível.");
        for (const item of items) {
          if (v.live === true) item.live = true;
          item.kind =
            v.kind === "video" && item.provider === "YouTube"
              ? "video"
              : "music";
          item.title =
            items.length === 1 && typeof v.title === "string" && v.title.trim()
              ? v.title.trim().slice(0, 80)
              : item.provider === "SoundCloud"
                ? item.url.split("/").pop().replaceAll("-", " ")
                : item.provider +
                  " · " +
                  item.source.split(":").at(-1).slice(0, 12);
        }
        if (!push(items)) return fail("A fila comporta até 60 itens.");
        break;
      }
      case "save": {
        if (q.some((x) => x.provider === "MP3"))
          return fail("MP3s temporários não podem ser salvos em playlists.");
        const name = typeof v.name === "string" && v.name.trim().slice(0, 36);
        if (!q.length || !name || lists.length >= 12)
          return fail("Dê um nome à lista. Limite de 12 listas por sala.");
        lists.push({
          id: randomUUID(),
          name,
          owner: user.uid,
          items: q.map(({ id, by, owner, exclusive, ...item }) => item),
        });
        persist();
        break;
      }
      case "load":
        if (!list) return;
        if (
          !push(
            list.items.map((x) =>
              x.provider === "YouTube"
                ? { ...x, kind: "video", music: false }
                : x,
            ),
          )
        )
          return fail("Não há espaço na fila para a lista.");
        break;
      case "delete":
        if (!list || (list.owner !== user.uid && !hub?.admin())) return;
        lists.splice(lists.indexOf(list), 1);
        persist();
        break;
      case "move":
      case "remove": {
        const i = q.findIndex((x) => x.id === v.id);
        if (i < 1 || (q[i].exclusive && q[i].owner !== user.uid)) return;
        if (v.op === "move") {
          if (!Number.isInteger(v.to) || v.to < 1 || v.to >= q.length) return;
          q.splice(v.to, 0, q.splice(i, 1)[0]);
        } else q.splice(i, 1);
        break;
      }
      case "shuffle":
        for (let i = q.length - 1; i > 1; i--) {
          const k = randomInt(1, i + 1);
          [q[i], q[k]] = [q[k], q[i]];
        }
        break;
      default:
        if (!d.token || v.token !== d.token) return;
        const current = q[0],
          mine = current.owner === user.uid;
        if (current.exclusive && !mine && v.op !== "info")
          return v.op === "end"
            ? undefined
            : fail("Só quem adicionou o vídeo pode controlá-lo.");
        if (current.live && ["seek", "jump", "rate", "restart"].includes(v.op))
          return;
        switch (v.op) {
          case "access":
            if (!mine || current.kind !== "video") return;
            current.exclusive = v.exclusive === true;
            break;
          case "info": {
            if (
              current.kind !== "video" ||
              (!mine && roomHasOwner(room, current))
            )
              return;
            if (v.live === true) current.live = true;
            if (
              typeof v.title === "string" &&
              v.title.trim() &&
              (current.title.startsWith("YouTube ·") ||
                current.title.startsWith("YouTube Music ·"))
            )
              current.title = v.title.trim().slice(0, 80);
            if (
              current.music &&
              current.provider === "YouTube" &&
              typeof v.artist === "string"
            )
              current.artist = v.artist.trim().slice(0, 60);
            if (Number.isFinite(v.duration) && v.duration > 0)
              d.duration = Math.min(v.duration, 864000);
            if (Array.isArray(v.rates))
              d.rates = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2].filter((x) =>
                v.rates.includes(x),
              );
            if (current.live) d.rate = 1;
            break;
          }
          case "rate":
          case "jump":
          case "seek": {
            if (
              (current.provider !== "YouTube" &&
                !(current.kind === "music" && v.op === "seek")) ||
              !Number.isFinite(v.value)
            )
              return;
            let at =
              d.time + (d.playing ? ((now - d.stamp) * d.rate) / 1000 : 0);
            if (v.op === "rate") {
              if (!d.rates.includes(v.value)) return;
              d.rate = v.value;
            } else if (v.op === "seek") at = v.value;
            else if (Math.abs(v.value) === 10) at += v.value;
            else return;
            d.time = Math.max(
              0,
              Math.min(d.duration || current.duration || 86400, at),
            );
            d.stamp = now;
            break;
          }
          case "loop":
            d.loop = !d.loop;
            break;
          case "stop":
            q.length = 0;
            d.loop = false;
            change(d);
            break;
          case "end":
          case "skip": {
            if (v.op === "end" && !d.playing) return;
            const old = q.shift();
            if (d.loop) q.push(old);
            change(d);
            break;
          }
          case "play":
          case "pause":
          case "restart":
            d.time =
              v.op === "restart"
                ? 0
                : d.time + (d.playing ? ((now - d.stamp) * d.rate) / 1000 : 0);
            d.stamp = now;
            d.playing = v.op !== "pause";
            break;
          default:
            return;
        }
    }
    uploads.prune(room, q);
    io.to(channel()).emit(
      "deck",
      d,
      lists.map(({ items, ...x }) => ({ ...x, count: items.length })),
    );
  });
}
function send(s, room) {
  s.emit(
    "deck",
    state(room),
    (room.playlists || []).map(({ items, ...x }) => ({
      ...x,
      count: items.length,
    })),
  );
}
function roomHasOwner(room, item) {
  return Object.values(room.people).some((p) => p.uid === item.owner);
}
function depart(io, channel, room) {
  const d = decks.get(room);
  if (!d) return;
  let changed = false;
  for (const x of d.queue)
    if (x.exclusive && !roomHasOwner(room, x)) {
      x.exclusive = false;
      changed = true;
    }
  if (changed) send(io.to(channel), room);
}
function listening(room) {
  const d = decks.get(room),
    item = d?.queue[0];
  if (!d?.playing || !(item?.kind === "music" || item?.music)) return null;
  const duration = d.duration || item.duration || 0;
  const elapsed = Math.max(
    0,
    d.time + ((Date.now() - d.stamp) * (d.rate || 1)) / 1000,
  );
  const safeUrl =
    /^https:\/\/(?:music\.youtube\.com|audius\.co|youtu\.be|open\.spotify\.com|soundcloud\.com)\//;
  return {
    title: item.provider === "MP3" ? "Faixa local" : item.title.slice(0, 80),
    artist: item.provider === "MP3" ? "" : item.artist || "",
    provider: item.provider,
    duration,
    elapsed: duration ? Math.min(elapsed, duration) : elapsed,
    url: safeUrl.test(item.url) ? item.url : null,
    cover: /^https:\/\/[a-z0-9.-]+\.audius\.co\//i.test(item.cover)
      ? item.cover
      : null,
  };
}
module.exports = {
  listening,
  attach,
  send,
  depart,
  empty: (r) => {
    uploads.prune(r, []);
    decks.delete(r);
  },
  parse,
};
