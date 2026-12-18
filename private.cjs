const { randomUUID } = require("node:crypto");
const rings = new Map();
function attach(s, get, room) {
  let last = 0;
  s.on("private:call", (v) => {
    const { hub, space, user } = get();
    if (!hub || Date.now() - last < 8000) return;
    last = Date.now();
    const members = hub.audience(v);
    if (!members || space.length >= 50)
      return s.emit("errorMsg", "Chamada indisponível.");
    const r = room(
      randomUUID(),
      members.length > 2 ? "Conversa em grupo" : "Chamada privada",
      1,
      "normal",
    );
    r.private = members;
    r.expires = Date.now() + 45000;
    r.capacity = members.length;
    const ring = { r, from: s, answered: false };
    rings.set(r.id, ring);
    space.push(r);
    const end = () => {
      if (rings.has(r.id)) {
        rings.delete(r.id);
        for (const to of members) hub.tell(to, "private:end", r.id);
      }
      if (!Object.keys(r.people).length) {
        const i = space.indexOf(r);
        if (i >= 0) space.splice(i, 1);
      } else setTimeout(end, 15000).unref();
    };
    for (const to of members)
      if (to !== user.uid)
        hub.tell(to, "private:ring", {
          id: r.id,
          name: user.name,
          photo: user.photo,
        });
    s.emit("private:start", r.id);
    setTimeout(end, 45000).unref();
  });
  s.on("private:reply", (id, accepted) => {
    const { hub, user } = get(),
      ring = rings.get(id);
    if (!hub || !ring || !ring.r.private.includes(user.uid) || ring.from === s)
      return;
    hub.tell(user.uid, "private:end", id);
    if (!accepted) {
      ring.from.emit("errorMsg", user.name + " recusou a chamada.");
      return;
    }
    ring.answered = true;
    s.emit("private:start", id);
  });
}
function leave(r, hub, s) {
  const ring = rings.get(r.id);
  if (!ring || ring.from !== s) return;
  for (const to of r.private) hub.tell(to, "private:end", r.id);
  rings.delete(r.id);
}
module.exports = { attach, leave };
