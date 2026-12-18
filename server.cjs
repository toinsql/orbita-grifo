const express = require("express"),
  app = express(),
  server = require("http").createServer(app),
  io = new (require("socket.io").Server)(server, {
    path: "/api/room",
    addTrailingSlash: false,
    transports: ["websocket"],
    maxHttpBufferSize: 210000,
  });
const spaces = new Map();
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
function room(id, name, theme) {
  return {
    id,
    name,
    theme,
    capacity: 18,
    scene: 1,
    mode: "scene",
    people: {},
    chat: [],
    media: null,
  };
}
io.on("connection", (s) => {
  let space, current, user, key;
  let ticket, casting;
  require("./room-extra.cjs")(io, s, () => ({
    room: current,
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
    io.to(channel).emit("state", room);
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
      io.to(channel).volatile.emit("castImage", owner, data);
    });
    s.on("disconnect", () => {
      if (casts.get(room) !== s) return;
      stopCast(room);
      io.to(channel).emit("state", room);
    });
  });
  function summary() {
    io.to(key).emit(
      "rooms",
      space.map(({ id, name, theme, people }) => ({
        id,
        name,
        theme,
        count: Object.keys(people).length,
      })),
    );
  }
  function update() {
    io.to(channel()).emit("state", current);
  }
  function channel() {
    return key + "/" + current.id;
  }
  function leave() {
    if (!current) return;
    revoke();
    if (current.media?.owner === s.id) stopCast(current);
    s.leave(channel());
    delete current.people[s.id];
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
    key = "space-" + id;
    if (!spaces.has(key))
      spaces.set(key, [
        room("cine", "Cine Club", 0),
        room("chill", "Chill Zone", 1),
        room("games", "Game Night", 2),
      ]);
    space = spaces.get(key);
    s.join(key);
    summary();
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
    s.emit(
      "ice",
      process.env.ICE_SERVERS
        ? JSON.parse(process.env.ICE_SERVERS)
        : [{ urls: "stun:stun.l.google.com:19302" }],
    );
  });
  s.on("join", (id) => {
    const next = space?.find((r) => r.id === id);
    if (!next || next === current) return;
    const seat = Array.from({ length: next.capacity }, (_, i) => i).find(
      (i) => !Object.values(next.people).some((p) => p.seat === i),
    );
    if (seat === undefined)
      return s.emit("errorMsg", "Sala cheia. Escolha outra sala.");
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
    if (p.id && current?.id === p.id) {
      current.name = clean(p.name, 24);
      current.theme = p.theme;
      update();
    } else {
      if (space.length >= 20)
        return s.emit("errorMsg", "Limite de 20 salas atingido.");
      const r = room(crypto.randomUUID(), clean(p.name, 24), p.theme);
      space.push(r);
      s.emit("created", r.id);
    }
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
  s.on("message", (m) => {
    if (!current || !clean(m, 400)) return;
    current.chat.push({
      id: user.id,
      name: user.name,
      avatar: user.avatar,
      text: clean(m, 400),
      time: Date.now(),
    });
    current.chat = current.chat.slice(-80);
    update();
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
        if (!dst || dst.conn.writeBuffer.length > 18) continue;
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
app.use(express.static("dist"));
module.exports = server;
if (require.main === module) server.listen(process.env.PORT || 3000, "0.0.0.0");
