const express = require("express"),
  app = express(),
  server = require("http").createServer(app),
  io = new (require("socket.io").Server)(server, {
    path: "/api/room",
    addTrailingSlash: false,
    transports: ["websocket"],
    maxHttpBufferSize: 210000,
  });
const deck = require("./deck.cjs");
const spaces = new Map(),
  roomInvites = new WeakMap();
const tickets = new Map(),
  casts = new WeakMap();
function stopCast(room) {
  const phone = casts.get(room);
  if (!phone) return;
  casts.delete(room);
  phone.emit("castStop");
  if (room.media?.type === "android") room.media = null;
}
const clean = (v, n) => (typeof v === "string" ? v.trim().slice(0, n) : "");
function room(id, name, theme, mode = "scene") {
  return {
    id,
    name,
    theme,
    capacity: 18,
    scene: 1,
    mode,
    furniture:
      mode === "hotel"
        ? { 10: 1, 20: 4, 3: 1, 24: 2, 25: 3, 26: 2 }
        : undefined,
    people: {},
    chat: [],
    media: null,
  };
}
const storage = require("./persistence.cjs"),
  retired = new Set(),
  closing = new Map(),
  loading = new Map(),
  saved = new WeakMap();
async function prepare(key) {
  if (retired.has(key)) return;
  const snapshot = await storage.load(key);
  if (snapshot?.deleted) {
    retired.add(key);
    return;
  }
  if (!snapshot) return;
  const rows = snapshot.rooms.map((v) => ({
    ...room(v.id, v.name, v.theme, v.mode),
    ...v,
  }));
  if (snapshot.hub?.soundIds?.length) {
    const audio = await storage.loadMany(
      snapshot.hub.soundIds.map((id) => "asset-" + id),
    );
    snapshot.hub.sounds = audio.filter(
      (a) => a?.pcm && snapshot.hub.soundIds.includes(a.id),
    );
  }
  if (snapshot.hub?.assetIds?.length) {
    const assets = await storage.loadMany(
      snapshot.hub.assetIds.map((id) => "asset-" + id),
    );
    snapshot.hub.assets = snapshot.hub.assetIds
      .map((id) => assets.find((a) => a.id === id))
      .filter(Boolean);
  }
  await require("./links.cjs").restore(key.slice(6), snapshot.linkCodes);
  spaces.set(key, rows);
  saved.set(rows, snapshot.hub);
}
async function resolveSpace(id) {
  const k = "space-" + id;
  if (!spaces.has(k)) {
    if (!loading.has(k))
      loading.set(
        k,
        prepare(k).finally(() => loading.delete(k)),
      );
    await loading.get(k);
  }
  if (closing.has(k) || retired.has(k)) return;
  const space = spaces.get(k);
  if (space)
    return {
      space,
      community: require("./community.cjs").inspect(space, saved.get(space)),
    };
}
const inviteMap = (room) => {
  if (!roomInvites.has(room)) roomInvites.set(room, new Map());
  const map = roomInvites.get(room);
  for (const [k, l] of map) if (!l.uses || l.until <= Date.now()) map.delete(k);
  return map;
};
require("./links.cjs").install(app, resolveSpace, (room) => {
  const map = inviteMap(room);
  if (map.size >= 80) return;
  const code = crypto.randomUUID();
  map.set(code, { uses: 1, until: Date.now() + 120000 });
  return code;
});
io.on("connection", (s) => {
  let pending;
  s.use(async ([event, id], next) => {
    if (
      event === "init" &&
      !pending &&
      typeof id === "string" &&
      /^[-a-z0-9]{8,50}$/.test(id)
    ) {
      const k = "space-" + id;
      if (!spaces.has(k)) {
        if (!loading.has(k))
          loading.set(
            k,
            prepare(k).finally(() => loading.delete(k)),
          );
        pending = loading.get(k);
      }
    }
    try {
      if (pending) await pending;
      const target =
        key ||
        (event === "init" && typeof id === "string" ? "space-" + id : null);
      if (closing.has(target)) await closing.get(target).catch(() => {});
      if (!s.connected) return;
      if (retired.has(target)) {
        s.emit("server:removed", "delete");
        s.disconnect();
        return;
      }
      next();
    } catch {
      s.emit("errorMsg", "Não foi possível carregar o grupo. Tente novamente.");
      s.disconnect();
    }
  });
  function persist() {
    if (!space || !hub || retired.has(key) || closing.has(key)) return;
    storage.save(key, () => ({
      rooms: space
        .filter((r) => !r.expires)
        .map(
          ({
            id,
            name,
            theme,
            mode,
            scene,
            capacity,
            limit,
            furniture,
            placedBy,
            locked,
            playlists,
          }) => ({
            id,
            name,
            theme,
            mode,
            scene,
            capacity,
            limit,
            furniture,
            placedBy,
            playlists,
            locked,
          }),
        ),
      linkCodes: require("./links.cjs").codes(s.data.group),
      hub: hub.snapshot(),
    }));
  }

  let space, current, user, key, hub;
  let ticket, casting;
  require("./room-extra.cjs")(io, s, () => ({
    room: current,
    hub,
    persist,
    user,
    update,
    channel,
  }));
  function photo(value) {
    return typeof value === "string" &&
      value.length < 10500 &&
      /^data:image\/jpeg;base64,\/9j\/[a-zA-Z0-9+/]+=*$/.test(value)
      ? value
      : "";
  }
  function revoke() {
    tickets.delete(ticket);
    ticket = null;
  }
  s.on("castTicket", () => {
    if (!current) return;
    revoke();
    const id = require("node:crypto").randomBytes(12).toString("hex");
    ticket = id;
    tickets.set(id, { room: current, channel: channel(), owner: s.id });
    setTimeout(() => tickets.delete(id), 120000).unref();
    s.emit("castCode", id);
  });
  s.on("castCancel", revoke);
  s.on("castJoin", (id) => {
    if (space || casting || !tickets.has(id)) return s.emit("castStop");
    casting = tickets.get(id);
    tickets.delete(id);
    const { room, channel, owner } = casting;
    stopCast(room);
    casts.set(room, s);
    room.media = { type: "android", owner };
    io.to(channel).emit("state", { ...room, playlists: undefined });
    s.emit("castReady");
    let last = 0;
    s.on("castFrame", (data) => {
      if (
        casts.get(room) !== s ||
        room.media?.type !== "android" ||
        typeof data !== "string" ||
        data.length > 200000 ||
        !data.startsWith("/9j/") ||
        Date.now() - last < 95
      )
        return;
      last = Date.now();
      for (const id of Object.keys(room.people)) {
        const dst = io.sockets.sockets.get(id);
        if (id !== owner && dst && !dst.data.noVideo)
          dst.volatile.emit("castImage", owner, data);
      }
    });
    s.on("disconnect", () => {
      if (casts.get(room) !== s) return;
      stopCast(room);
      io.to(channel).emit("state", { ...room, playlists: undefined });
    });
  });
  function summary() {
    hub?.sendRooms(
      space
        .filter((r) => !r.private)
        .map(
          ({
            id,
            name,
            theme,
            people,
            capacity,
            limit,
            mode,
            locked,
            expires,
          }) => ({
            capacity,
            limit,
            mode,
            locked,
            expires,
            id,
            name,
            theme,
            count: Object.keys(people).length,
          }),
        ),
    );
  }
  function update() {
    const { playlists, ...visible } = current;
    io.to(channel()).emit("state", visible);
  }
  deck.attach(io, s, () => ({ room: current, user, hub, channel, persist }));
  function channel() {
    return key + "/" + current.id;
  }
  function leave() {
    if (!current) return;
    revoke();
    if (current.media?.owner === s.id) stopCast(current);
    if (current.private) require("./private.cjs").leave(current, hub, s);
    s.leave(channel());
    delete current.people[s.id];
    if (!Object.keys(current.people).length) deck.empty(current);
    else deck.depart(io, channel(), current);
    if (current.media?.owner === s.id && current.media.type === "screen")
      current.media = null;
    update();
    summary();
    current = null;
  }
  s.on("init", (id, p) => {
    if (
      casting ||
      space ||
      typeof id !== "string" ||
      !/^[-a-z0-9]{8,50}$/.test(id)
    )
      return;
    if (retired.has("space-" + id) || closing.has("space-" + id)) {
      if (retired.has("space-" + id)) s.emit("server:removed", "delete");
      else s.emit("errorMsg", "Servidor em processo de exclusão.");
      s.disconnect();
      return;
    }
    key = "space-" + id;
    s.data.group = id;
    if (!spaces.has(key))
      spaces.set(key, [
        room("cine", "Cine Club", 0),
        room("chill", "Call geral", 1, "normal"),
        room("games", "Orbit Hotel", 2, "hotel"),
      ]);
    space = spaces.get(key);

    user = {
      id: s.id,
      name: clean(p?.name, 22) || "Visitante",
      photo: photo(p?.photo),
      shirt: [0, 1, 2, 3, 4, 5].includes(p?.shirt) ? p.shirt : 0,
      hat: [0, 1, 2, 3].includes(p?.hat) ? p.hat : 0,
      avatar: [0, 1, 2, 3, 4, 5].includes(p?.avatar) ? p.avatar : 0,
      mic: false,
      cam: false,
    };
    hub = require("./community.cjs")(
      io,
      s,
      space,
      user,
      typeof p?.identity === "string" ? p.identity : "",
      saved.get(space),
      persist,
      () => {
        if (!current || current.private) return;
        if (!hub.voiceAccess(current.id)) {
          user.mic = false;
          user.cam = false;
          leave();
          s.emit("voice:removed");
          s.emit("errorMsg", "Você não tem mais acesso a essa sala.");
        } else update();
      },
      summary,
    );
    if (!hub) {
      space = null;
      return;
    }
    s.on("server:delete", async (payload, ack) => {
      if (typeof ack !== "function") return;
      if (!hub.confirmDeletion(payload))
        return ack({
          error:
            "Somente o proprietário pode excluir. Confira o nome do servidor.",
        });
      if (closing.has(key) || retired.has(key))
        return ack({ error: "Exclusão já iniciada." });
      const task = storage.retire(key);
      closing.set(key, task);
      try {
        await task;
      } catch {
        closing.delete(key);
        persist();
        return ack({
          error: "Não foi possível excluir o servidor. Tente novamente.",
        });
      }
      retired.add(key);
      closing.delete(key);
      spaces.delete(key);
      saved.delete(space);
      require("./links.cjs").revokeServer(id);
      hub.discardFiles();
      ack({ ok: true });
      io.to(key).emit("server:removed", "delete");
      io.in(key).disconnectSockets(false);
    });
    s.join(key);
    summary();
    hub.sync(p || {});
    if (p?.identity) persist();
    s.emit(
      "ice",
      process.env.ICE_SERVERS
        ? JSON.parse(process.env.ICE_SERVERS)
        : [{ urls: "stun:stun.l.google.com:19302" }],
    );
  });
  require("./private.cjs").attach(s, () => ({ space, hub, user }), room);
  require("./links.cjs").attach(s, () => ({
    space,
    current,
    hub,
    user,
    persist,
  }));
  s.on("voice:invite", (v) => {
    if (!current || !hub?.admin() || hub.voiceRestricted(current.id)) return;
    const map = inviteMap(current);
    for (const [key, val] of map) if (val.until < Date.now()) map.delete(key);
    if (map.size >= 40) return;
    const code = crypto.randomUUID();
    map.set(code, {
      uses: [1, 5, 18].includes(v?.uses) ? v.uses : 1,
      until:
        Date.now() + ([15, 60, 1440].includes(v?.mins) ? v.mins : 60) * 60000,
    });
    s.emit("voice:invite", current.id, code);
  });
  s.on("voice:lock", () => {
    if (!current || !hub?.admin()) return;
    current.locked = !current.locked;
    persist();
    hub.log((current.locked ? "Trancou " : "Abriu ") + current.name);
    summary();
    update();
  });
  s.on("join", (id, code) => {
    const next = space?.find((r) => r.id === id);
    if (!hub || !next || next === current) return;
    if (!hub.voiceAccess(id)) return s.emit("errorMsg", "Sala indisponível.");
    if (
      next.private &&
      (!next.private.includes(user.uid) ||
        next.private.some((id) => hub.blocked(id)))
    )
      return s.emit("errorMsg", "Chamada privada indisponível.");
    const seat = Array.from({ length: next.capacity }, (_, i) => i).find(
      (i) => !Object.values(next.people).some((p) => p.seat === i),
    );
    if (seat === undefined)
      return s.emit("errorMsg", "Sala cheia. Escolha outra sala.");
    if (next.locked && !hub?.admin()) {
      const invite = inviteMap(next).get(code);
      if (!invite || invite.until < Date.now() || !invite.uses)
        return s.emit("errorMsg", "Sala trancada. Peça um convite válido.");
      invite.uses--;
    }
    leave();
    current = next;
    user.seat = seat;
    user.pos = null;
    for (let i = 0; i < 100; i++) {
      let cell = (52 + seat + i) % 100;
      if (
        !next.furniture?.[cell] &&
        !Object.values(next.people).some(
          (p) => p.pos?.x === cell % 10 && p.pos?.y === Math.floor(cell / 10),
        )
      ) {
        user.pos = { x: cell % 10, y: Math.floor(cell / 10) };
        break;
      }
    }
    current.people[s.id] = user;
    s.join(channel());
    update();
    deck.send(s, current);
    summary();
  });
  s.on("leave", leave);
  s.on("disconnect", () => {
    leave();
    if (space && !io.sockets.adapter.rooms.has(key)) {
      const old = space;
      setTimeout(() => {
        if (spaces.get(key) === old && !io.sockets.adapter.rooms.has(key))
          spaces.delete(key);
      }, 86400000).unref();
    }
  });
  s.on("custom", (p) => {
    if (!space || !clean(p?.name, 24) || ![0, 1, 2].includes(p.theme)) return;
    if (!hub?.admin())
      return s.emit("errorMsg", "Somente a moderação pode editar salas.");
    if (p.id && current?.id === p.id) {
      current.name = clean(p.name, 24);
      current.theme = p.theme;
      update();
    } else {
      if (space.length >= 20)
        return s.emit("errorMsg", "Limite de 20 salas atingido.");
      const r = room(
        crypto.randomUUID(),
        clean(p.name, 24),
        p.theme,
        ["hotel", "normal", "scene"].includes(p.mode) ? p.mode : "scene",
      );
      r.locked = p.locked === true;
      if (p.temporary === true) {
        r.expires = Date.now() + 3600000;
        const group = space;
        const timer = setInterval(() => {
          if (!Object.keys(r.people).length) {
            const i = group.indexOf(r);
            if (i >= 0) group.splice(i, 1);
            summary();
            clearInterval(timer);
          }
        }, 3600000);
        timer.unref();
      }
      space.push(r);
      s.emit("created", r.id);
    }
    persist();
    summary();
  });
  s.on("profile", (p) => {
    if (!user || !p) return;
    if ([0, 1, 2, 3, 4, 5].includes(p.shirt)) user.shirt = p.shirt;
    if ([0, 1, 2, 3].includes(p.hat)) user.hat = p.hat;
    if ("photo" in Object(p)) user.photo = photo(p.photo);
    if (clean(p.name, 22)) user.name = clean(p.name, 22);
    if (Number.isInteger(p.avatar) && p.avatar >= 0 && p.avatar < 6)
      user.avatar = p.avatar;
    for (const k of ["mic", "cam"])
      if (typeof p[k] === "boolean") user[k] = p[k];
    if (
      p.name ||
      p.status ||
      p.bio !== undefined ||
      p.note !== undefined ||
      p.pronouns !== undefined ||
      p.songAudience ||
      p.noteAudience
    )
      hub?.sync(p);
    if (current) update();
  });
  s.on("seat", (i) => {
    if (
      current &&
      Number.isInteger(i) &&
      i >= 0 &&
      i < current.capacity &&
      !Object.values(current.people).some((p) => p.seat === i)
    ) {
      user.seat = i;
      update();
    }
  });
  const attachments = require("./attachments.cjs");
  s.on("room:ticket", (v, ack) => {
    if (typeof ack !== "function") return;
    if (
      !current ||
      v?.room !== current.id ||
      hub?.muted() ||
      !/^(image\/(jpeg|png|webp|gif)|video\/(mp4|webm)|audio\/(webm|ogg|mpeg|mp4))$/.test(
        v.type,
      )
    )
      return ack(null);
    ack(attachments.begin(s, current, v) || null);
  });
  s.on("message", (m, ack) => {
    const reply = (ok) => {
      if (typeof ack === "function") ack(ok);
    };
    if (!current || hub?.muted()) return reply(false);
    const file = m?.key && attachments.claim(s, current, m.key);
    const text = clean(typeof m === "string" ? m : m?.text, 400);
    if (m?.key ? !file : !text) return reply(false);
    current.chat.push({
      ...(file ? { file } : {}),
      id: user.id,
      name: user.name,
      avatar: user.avatar,
      text,
      time: Date.now(),
    });
    if (current.chat.length > 80)
      attachments.discard(current.chat.shift().file?.key);
    reply(true);
    update();
  });
  s.on("receiveVideo", (v) => {
    s.data.noVideo = v === false;
  });
  s.on("frame", (v) => {
    if (
      !current ||
      !Array.isArray(v?.ids) ||
      !Buffer.isBuffer(v.data) ||
      v.data.length > 180000 ||
      ![0, 1, 2, 3].includes(v.i)
    )
      return;
    if (
      (v.i === 0 && !user.mic) ||
      (v.i === 1 && !user.cam) ||
      (v.i > 1 && current.media?.owner !== s.id)
    )
      return;
    for (const to of new Set(v.ids.slice(0, 18)))
      if (typeof to === "string" && Object.hasOwn(current.people, to)) {
        const dst = io.sockets.sockets.get(to);
        if (
          !dst ||
          (dst.data.noVideo && [1, 2].includes(v.i)) ||
          dst.conn.writeBuffer.length > 18
        )
          continue;
        (v.i === 0 || v.i === 3 ? dst : dst.volatile).emit("frame", {
          from: s.id,
          i: v.i,
          data: v.data,
        });
      }
  });
  s.on("signal", (d) => {
    if (
      typeof d?.to === "string" &&
      current &&
      Object.hasOwn(current.people, d.to)
    )
      io.to(d.to).emit("signal", { ...d, from: s.id });
  });
  s.on("media", (m) => {
    if (!current) return;
    if (!m && current.media?.owner && current.media.owner !== s.id) return;
    stopCast(current);
    if (!m) current.media = null;
    else if (m.type === "screen")
      current.media = { type: "screen", owner: s.id };
    else if (m.type === "youtube" && /^[\w-]{11}$/.test(m.video))
      current.media = {
        type: "youtube",
        video: m.video,
        playing: true,
        time: 0,
        stamp: Date.now(),
      };
    update();
  });
  s.on("sync", (m) => {
    const v = current?.media;
    if (
      v?.type === "youtube" &&
      m?.video === v.video &&
      Number.isFinite(m.time)
    ) {
      Object.assign(v, {
        time: m.time,
        playing: !!m.playing,
        stamp: Date.now(),
      });
      s.to(channel()).emit("sync", v);
    }
  });
});
require("./attachments.cjs").routes(app);
require("./files.cjs").routes(app);
require("./music.cjs").routes(app);
app.get("/downloads", (_, res) =>
  res.sendFile(require("node:path").resolve("dist/downloads.html")),
);
app.use(
  express.static("dist", {
    setHeaders(res, path) {
      if (path.endsWith(".html")) res.set("Cache-Control", "no-cache");
    },
  }),
);
module.exports = server;
if (require.main === module) server.listen(process.env.PORT || 3000, "0.0.0.0");
