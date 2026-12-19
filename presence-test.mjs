import { once } from "node:events";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import { io } from "socket.io-client";
import { setTimeout as delay } from "node:timers/promises";
import server from "./server.cjs";
import presence from "./presence.cjs";
const sockets = [],
  group = randomUUID();
const until = (s, key, match = () => true) =>
  new Promise((done, reject) => {
    const timer = setTimeout(() => {
      s.off(key, read);
      reject(Error("Timeout " + key));
    }, 5000);
    function read(...args) {
      if (match(...args)) {
        clearTimeout(timer);
        s.off(key, read);
        done(args[0]);
      }
    }
    s.on(key, read);
  });
server.listen(0, "127.0.0.1");
await once(server, "listening");
const root = "http://127.0.0.1:" + server.address().port;
async function join(name) {
  const s = io(root, {
    path: "/api/room",
    addTrailingSlash: false,
    transports: ["websocket"],
    forceNew: true,
  });
  sockets.push(s);
  s.on("community", (data) => (s.data = data));
  s.emit("init", group, { identity: randomUUID(), name });
  await until(s, "community");
  return s;
}

const member = (s, id) => s.data.members.find((m) => m.uid === id);
async function update(s, watcher, event, ...args) {
  const changed = Promise.all(
    sockets
      .filter((client) => client.connected)
      .map((client) => until(client, "community")),
  );
  s.emit(event, ...args);
  await changed;
}
async function friends(a, b) {
  await update(a, b, "community:action", { type: "friend", to: b.data.me });
  await update(b, a, "community:action", { type: "friend", to: a.data.me });
}
try {
  const a = await join("Lua"),
    b = await join("Sol"),
    c = await join("Mar"),
    d = await join("Terra");
  const uid = a.data.me;
  await Promise.all(
    sockets
      .filter((client) => client.data.members.length !== 4)
      .map((client) =>
        until(client, "community", (data) => data.members.length === 4),
      ),
  );
  await update(a, b, "profile", {
    note: "🎧 gravação",
    noteUntil: 0,
    pronouns: "ela/dela",
    noteAudience: "friends",
    songAudience: "friends",
    hat: 2,
    shirt: 3,
  });
  await update(a, b, "activity", "Canção noturna");
  assert.equal(member(b, uid).note, "");
  assert.equal(member(b, uid).activity, null);
  assert.equal(member(b, uid).pronouns, "ela/dela");
  assert.equal(member(b, uid).hat, 2);
  assert(!("noteAudience" in member(b, uid)));
  await friends(a, b);
  assert.equal(member(b, uid).note, "🎧 gravação");
  assert.equal(member(b, uid).activity, "Canção noturna");
  await friends(a, c);
  await friends(b, c);
  assert.deepEqual(await b.timeout(2000).emitWithAck("profile:mutual", uid), [
    c.data.me,
  ]);
  assert.equal(member(d, uid).activity, null);
  await update(a, d, "profile", {
    noteAudience: "server",
    songAudience: "friends",
  });
  assert.equal(member(d, uid).note, "🎧 gravação");
  assert.equal(member(d, uid).activity, null);
  await update(a, b, "profile", { status: "Invisível" });
  assert.equal(member(b, uid).online, false);
  assert.equal(member(b, uid).status, "Offline");
  assert.equal(member(b, uid).activity, null);
  assert.equal(member(b, uid).note, "");
  assert(!member(d, uid));
  await update(a, b, "profile", {
    status: "Online",
    note: "expira",
    noteUntil: Date.now() + 180,
  });
  assert.equal(member(b, uid).note, "expira");
  assert.equal(member(b, uid).activity, null);
  await delay(220);
  await update(a, b, "activity", "Outra faixa");
  assert.equal(member(b, uid).note, "");
  await update(b, b, "community:action", { type: "block", to: uid });
  assert(member(b, uid).blocked);
  assert.equal(member(b, uid).activity, null);
  assert(!member(b, uid).online);
  assert.deepEqual(
    await b.timeout(2000).emitWithAck("profile:mutual", uid),
    [],
  );
  const gone = until(c, "community", (v) =>
    v.members.some((m) => m.uid === uid && !m.online),
  );
  a.disconnect();
  await gone;
  assert.equal(member(c, uid).activity, null);
  assert.equal(member(c, uid).status, "Offline");
  assert(
    !("activity" in presence.stored({ activity: "Canção", online: true })),
  );
  const p = {};
  presence.sync(p, { note: "inválido", noteUntil: -1 }, {});
  assert.equal(p.note, "");
  console.log(
    "Presence OK: expiry, friends, privacy, mutual friends, invisibility, blocking and disconnect",
  );
} finally {
  sockets.forEach((s) => s.disconnect());
  server.close();
}
