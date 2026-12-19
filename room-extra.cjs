// Guest features are ephemeral and scoped to the current room.
const plays = new WeakMap();
module.exports = function extras(io, s, get) {
  const last = new Map();
  const limit = (key, ms) => {
    const now = Date.now();
    if (now - (last.get(key) || 0) < ms) return true;
    last.set(key, now);
    return false;
  };
  const index = (x, n) => Number.isInteger(x) && x >= 0 && x < n;
  const peers = (room, id) =>
    Object.hasOwn(room.people, id) && id !== s.id && typeof id === "string";
  s.on("ambience", (v) => {
    const { room, update } = get();
    if (
      !room ||
      limit("ambience", 350) ||
      !index(v?.scene, 10) ||
      v.mode !== "scene" ||
      room.mode !== "scene"
    )
      return;
    const cap = Math.min(room.limit||18,v.mode === "scene" && v.scene !== 1 ? 8 : 18);
    const people = Object.values(room.people);
    if (people.length > cap)
      return s.emit(
        "errorMsg",
        "Esse cenário tem 8 lugares. Escolha Cinema para até 18.",
      );
    for (const p of people)
      if (p.seat >= cap)
        p.seat = Array.from({ length: cap }, (_, i) => i).find(
          (i) => !people.some((q) => q.seat === i),
        );
    room.capacity = cap;
    room.mode = v.mode;
    room.scene = v.scene;
    get().persist();
    update();
  });
  let walking, goal;
  function stop() {
    clearTimeout(walking);
    walking = null;
    goal = null;
  }
  s.on("leave", stop);
  s.on("disconnect", stop);
  function advance() {
    const { room, user, channel } = get();
    if (!room || room !== goal?.room || !user.pos) return stop();
    const next = require("./path.cjs")(room, s.id, goal)[0];
    if (!next) return stop();
    const dx = next.x - user.pos.x,
      dy = next.y - user.pos.y;
    const dir =
      (Math.round((Math.atan2(dx - dy, -dx - dy) * 4) / Math.PI) + 8) % 8;
    const duration = Math.round(Math.hypot(dx, dy) * 185);
    user.pos = { ...next, dir, duration };
    io.to(channel()).emit("position", s.id, user.pos);
    walking = setTimeout(advance, duration);
  }
  s.on("step", (v) => {
    const { room } = get();
    if (
      !room ||
      room.mode === "normal" ||
      !index(v?.x, 10) ||
      !index(v?.y, 10) ||
      limit("step", 70)
    )
      return;
    goal = { room, x: v.x, y: v.y };
    if (!walking) advance();
  });
  s.on("decorate", (v) => {
    const { room, update } = get();
    if (
      !room ||
      room.mode !== "hotel" ||
      !index(v?.cell, 100) ||
      !index(v?.item, 6) ||
      limit("decor", 150)
    )
      return;
    if (
      Object.values(room.people).some(
        (p) => p.pos && p.pos.y * 10 + p.pos.x === v.cell,
      )
    )
      return;
    room.furniture ??= {};
    if (!get().hub?.decorate(room, v.cell, v.item)) return;
    if (v.item) room.furniture[v.cell] = v.item;
    else delete room.furniture[v.cell];
    get().persist();
    update();
  });
  s.on("board:play",(id,ack)=>{
    const {hub,room}=get();
    if(typeof ack==="function")ack(hub?.playSound(room,id)||{error:"Entre na sala."});
  });
  s.on("reaction", (v) => {
    if(Number.isInteger(v)&&v>=8&&v<12){
      const {hub,room}=get();
      hub?.playSound(room,["roll","cricket","oops","win"][v-8]);
      return;
    }
    const { room, channel } = get();
    if (!room || !index(v, 13) || limit("fun", 1200)) return;
    io.to(channel()).emit(
      "reaction",
      s.id,
      v,
      v === 12
        ? Object.values(room.people)[
            Math.floor(Math.random() * Object.keys(room.people).length)
          ].name
        : null,
    );
  });
  s.on("rps", (i) => {
    const { room, channel, user } = get();
    if (!room || !index(i, 3) || limit("rps", 800)) return;
    const first = plays.get(room);
    if (
      !first ||
      !room.people[first.id] ||
      Date.now() - first.time > 30000 ||
      first.id === s.id
    ) {
      plays.set(room, { id: s.id, move: i, time: Date.now() });
      io.to(channel()).emit(
        "match",
        user.name +
          " desafia a sala! Escolha pedra, papel ou tesoura em Resenha.",
      );
      return;
    }
    plays.delete(room);
    const one = room.people[first.id].name,
      two = user.name,
      hand = ["✊", "✋", "✌️"];
    const result =
      i === first.move
        ? "Empate"
        : ((i - first.move + 3) % 3 === 1 ? two : one) + " venceu!";
    io.to(channel()).emit(
      "match",
      one +
        " " +
        hand[first.move] +
        " × " +
        two +
        " " +
        hand[i] +
        " · " +
        result,
    );
  });
  s.on("whisper", (id, text) => {
    const { room, user } = get();
    if (
      !room ||
      !peers(room, id) ||
      get().hub?.blocked(room.people[id].uid) ||
      typeof text !== "string" ||
      !text.trim() ||
      limit("dm", 300)
    )
      return;
    const msg = {
      from: s.id,
      to: id,
      name: user.name,
      text: text.trim().slice(0, 800),
      time: Date.now(),
    };
    s.emit("whisper", msg);
    io.to(id).emit("whisper", msg);
  });
  s.on("grantInk", (id) => {
    const { room, update } = get();
    const m = room?.media;
    if (!m || m.owner !== s.id || !peers(room, id)) return;
    m.artists ??= [];
    m.artists = m.artists.includes(id)
      ? m.artists.filter((x) => x !== id)
      : [...m.artists, id];
    update();
  });
  s.on("ink", (v) => {
    const { room, channel } = get();
    const m = room?.media;
    if (
      !m ||
      !(m.owner === s.id || m.artists?.includes(s.id)) ||
      limit("ink", 12)
    )
      return;
    if (v === "clear" && m.owner === s.id)
      io.to(channel()).emit("ink", "clear");
    else if (
      Array.isArray(v) &&
      v.length === 5 &&
      index(v[4], 5) &&
      v.slice(0, 4).every((n) => Number.isFinite(n) && n >= 0 && n <= 1)
    )
      s.to(channel()).emit("ink", v);
  });
};
