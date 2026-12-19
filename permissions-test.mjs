import { once } from "node:events";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import { io } from "socket.io-client";
import { setTimeout as delay } from "node:timers/promises";
import server from "./server.cjs";
import policy from "./permissions.cjs";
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
const configure = (s, v) => s.timeout(4000).emitWithAck("server:configure", v);
const find = (s, id) => s.data.threads.find((t) => t.id === id);
const channel = {
  op: "channel",
  name: "Clube",
  rules: [],
  category: "Noite",
  minutes: 0,
};
const send = (s, id, text) => s.emit("thread:write", { id, op: "send", text });
try {
  const a = await join("Proprietário"),
    b = await join("Equipe"),
    c = await join("Leitor"),
    d = await join("Outro");
  const idOf = (s) => s.data.me;
  const voice = {
    op: "voice",
    id: "cine",
    private: true,
    rules: [{ uid: b.data.me, read: true }],
    limit: 2,
  };
  const joinRoom = async (s, id) => {
    const event = until(s, "state", (v) => v.id === id);
    s.emit("join", id);
    return await event;
  };
  const deniedJoin = async (s, id, pattern) => {
    const error = until(s, "errorMsg");
    s.emit("join", id);
    assert.match(await error, pattern);
  };
  const original = await c
    .timeout(3000)
    .emitWithAck("links:create", { kind: "call", room: "cine" });
  assert(original.code);
  await joinRoom(b, "cine");
  await joinRoom(c, "cine");
  assert((await configure(b, voice)).error);
  assert((await configure(a, { ...voice, limit: 1 })).error);
  const kicked = until(c, "voice:removed");
  const hiddenRoom = until(d, "rooms", (r) => !r.some((x) => x.id === "cine"));
  assert((await configure(a, voice)).ok);
  await Promise.all([kicked, hiddenRoom]);
  assert.equal((await fetch(root + "/api/links" + original.path)).status, 410);
  await deniedJoin(c, "cine", /indisponível/);
  const privateCall = await a
    .timeout(3000)
    .emitWithAck("links:create", { kind: "invite", room: "cine" });
  assert(privateCall.error);
  const joined = await joinRoom(a, "cine");
  assert.equal(joined.capacity, 2);
  assert.equal(joined.access, undefined);
  const scene = until(a, "state", (v) => v.scene === 3);
  a.emit("ambience", { scene: 3, mode: "scene" });
  assert.equal((await scene).capacity, 2);
  assert((await configure(a, { ...voice, private: false })).ok);
  await deniedJoin(c, "cine", /cheia/);
  await delay(1600);
  const role = {
    op: "role",
    name: "Curadoria",
    color: "#b9aaff",
    moderate: true,
  };
  assert((await configure(b, role)).error);
  assert((await configure(a, role)).ok);
  assert((await configure(a, { ...role, name: "Apoio", moderate: false })).ok);
  assert(
    (await configure(a, { op: "roleOrder", order: ["Curadoria", "Curadoria"] }))
      .error,
  );
  const assigned = until(
    b,
    "community",
    (v) => v.members.find((p) => p.uid === v.me)?.role === "Curadoria",
  );
  a.emit("community:action", {
    type: "assign",
    to: idOf(b),
    name: "Curadoria",
  });
  await assigned;
  const { id } = await configure(a, channel);
  assert(id);
  const code = await b
    .timeout(4000)
    .emitWithAck("links:create", { kind: "channel", target: id });
  assert(code.path);
  const api = root + "/api/links" + code.path;
  assert.equal((await fetch(api)).status, 200);
  const restricted = {
    ...channel,
    id,
    announcement: true,
    private: true,
    rules: [
      { role: "Curadoria", read: true, post: true, files: false },
      { uid: idOf(c), read: true },
    ],
  };
  assert((await configure(b, restricted)).error);
  const hidden = until(
    d,
    "community",
    (v) => !v.threads.some((t) => t.id === id),
  );
  assert((await configure(a, restricted)).ok);
  await hidden;
  assert.equal((await fetch(api)).status, 410);
  assert(!find(d, id));
  assert(!find(c, id).permissions.post);
  assert(!find(b, id).permissions.files);
  assert(!find(b, id).rules);
  let leaks = 0;
  for (const event of ["thread:changed", "thread:history", "thread:typing"])
    d.on(event, (k) => {
      if (k === id) leaks++;
    });
  d.emit("thread:read", id);
  send(d, id, "indisponível");
  b.emit("thread:typing", id);
  send(b, id, "abertura");
  await until(c, "thread:changed", (k) => k === id);
  const denied = until(c, "errorMsg");
  send(c, id, "sem permissão");
  await denied;
  const file = { id, size: 4, name: "test", type: "text/plain" };
  for (const s of [d, c, b])
    assert.equal(await s.timeout(4000).emitWithAck("file:start", file), null);
  let history;
  c.on("thread:history", (key, msgs) => {
    if (key === id) history = msgs;
  });
  c.emit("thread:read", id);
  await until(c, "thread:history");
  assert.deepEqual(
    history.map((m) => m.body),
    ["abertura"],
  );
  assert.equal(leaks, 0);
  const search = async (s) =>
    (await s.timeout(4000).emitWithAck("thread:search", "ABERTURA")).items;
  assert.deepEqual(await search(d), []);
  const [hit] = await search(c);
  assert.equal(hit.id, id);
  assert.equal(hit.mid, history[0].mid);
  assert.equal(hit.text, "abertura");
  assert.equal(hit.file, undefined);
  assert(
    (
      await d.timeout(4000).emitWithAck("links:create", {
        kind: "message",
        target: history[0].mid,
      })
    ).error,
  );
  assert(
    (
      await configure(a, {
        ...restricted,
        rules: [...restricted.rules, { uid: idOf(b), post: false }],
      })
    ).ok,
  );
  await delay(100);
  assert.equal(find(b, id).permissions.post, false);
  assert((await configure(a, { ...channel, id, minutes: 15 })).ok);
  assert(find(a, id).until > Date.now());
  assert.equal((await fetch(api)).status, 410);
  const t = { until: Date.now() - 1 };
  assert(!policy.shareable(t));
  assert(!policy.rights({ users: new Map([["a", {}]]) }, t, "a").read);
  const ids = a.data.threads.map((t) => t.id).reverse();
  assert((await configure(a, { op: "order", order: ids })).ok);
  assert.equal(a.data.threads[0].id, id);
  const transfer = { op: "transfer", uid: idOf(c), confirm: a.data.name };
  assert((await configure(b, transfer)).error);
  assert((await configure(a, { ...transfer, confirm: "x" })).error);
  await delay(450);
  assert((await configure(a, transfer)).ok);
  assert((await configure(a, role)).error);
  assert(
    (await configure(c, { op: "roleOrder", order: ["Apoio", "Curadoria"] })).ok,
  );
  const newOwner = c.data.members.find((p) => p.uid === idOf(c));
  assert.equal(newOwner.role, "Dono");
  assert.equal(
    b.data.members.find((p) => p.uid === newOwner.uid).canModerate,
    false,
  );
  assert((await configure(c, { op: "welcome", text: "Boas-vindas" })).ok);
  assert.equal(c.data.welcome, "Boas-vindas");
  console.log(
    "Permissions OK: channel isolation, roles, hierarchy, overrides, invite invalidation, ordering, expiration and ownership",
  );
} finally {
  for (const s of sockets) s.disconnect();
  server.close();
}
