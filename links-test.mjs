import { createRequire } from "node:module";
import { randomBytes, randomUUID } from "node:crypto";
import { once } from "node:events";
import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";
import { io } from "socket.io-client";

// Keep only the encrypted storage rows between fresh server instances.
// No connection to a deployed project is made by this test.
const require = createRequire(import.meta.url);
process.env.ORBITA_STORE = randomBytes(32).toString("hex");
let rejectNext = false;
const rows = new Map(),
  network = globalThis.fetch;
globalThis.fetch = async (raw, options) => {
  const url = new URL(raw);
  if (url.hostname === "127.0.0.1") return network(raw, options);
  assert.equal(url.pathname, "/rest/v1/orbita_spaces");
  if (options.method === "POST") {
    const row = JSON.parse(options.body);
    if (rejectNext) {
      rejectNext = false;
      return new Response(null, { status: 503 });
    }
    rows.set(row.id, row);
    return new Response(null, { status: 201 });
  }
  const id = url.searchParams.get("id");
  const ids = id.startsWith("eq.") ? [id.slice(3)] : id.slice(4, -1).split(",");
  return Response.json(ids.map((k) => rows.get(k)).filter(Boolean));
};
const group = randomUUID(),
  owner = randomUUID();
let server,
  root,
  sockets = [];
const wait = (s, name) => once(s, name, { signal: AbortSignal.timeout(6000) });
async function stop() {
  for (const s of sockets) s.disconnect();
  sockets = [];
  if (server) {
    server.closeAllConnections();
    await new Promise((done) => server.close(done));
  }
}
async function boot() {
  await stop();
  for (const file of ["server", "links", "community", "persistence", "board"])
    delete require.cache[require.resolve("./" + file + ".cjs")];
  server = require("./server.cjs");
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  root = "http://127.0.0.1:" + server.address().port;
}
async function connect(identity = owner) {
  const s = io(root, {
    path: "/api/room",
    addTrailingSlash: false,
    transports: ["websocket"],
    forceNew: true,
  });
  sockets.push(s);
  s.emit("init", group, { name: "Clara", identity });
  const [community] = await wait(s, "community");
  s.me = community.me;
  return s;
}
const create = (s, params) =>
  s.timeout(3000).emitWithAck("links:create", params);
const api = (link, method = "GET") =>
  fetch(root + "/api/links" + link.path, { method });
try {
  await boot();
  let a = await connect(),
    b = await connect(randomUUID());
  const c = await connect(randomUUID());
  const design = { icon: "", banner: "", description: "Sessão de cinema" };
  assert(
    (await b.timeout(3000).emitWithAck("community:appearance", design)).error,
  );
  assert(
    (
      await a.timeout(3000).emitWithAck("community:appearance", {
        ...design,
        banner: "https://example.com",
      })
    ).error,
  );
  assert(
    (await a.timeout(3000).emitWithAck("community:appearance", design)).ok,
  );
  const channel = await create(a, {
    kind: "channel",
    target: "geral",
    uses: 5,
  });
  const profile = await create(b, { kind: "user", target: b.me });
  const publicServer = await create(c, { kind: "server" });
  assert(profile.code && publicServer.code && channel.code);
  const other = await connect(randomUUID());
  other.emit("thread:write", { id: "geral", op: "send", text: "Compartilhar" });
  await wait(other, "thread:changed");
  other.emit("thread:read", "geral");
  const [, messages] = await wait(other, "thread:history");
  const target = messages[0].mid;
  const msg = await create(other, { kind: "message", target });
  assert.equal((await api(msg)).status, 200);
  other.emit("thread:write", { id: "geral", op: "delete", mid: target });
  await wait(other, "thread:changed");
  assert.equal((await api(msg, "POST")).status, 410);
  assert.equal((await fetch(root + msg.path)).status, 410);
  assert.equal((await api(channel, "POST")).status, 200);
  b.disconnect();
  await delay(1900);
  assert(rows.size >= 5);
  await boot();
  const preview = await (await api(profile)).json();
  assert.equal(preview.title, "Clara");
  assert.equal(preview.description, design.description);
  assert.equal(preview.group, undefined);
  assert.equal(preview.profile, undefined);
  const dest = await (await api(profile, "POST")).json();
  assert.equal(dest.profile.uid, b.me);
  assert.equal(dest.profile.online, undefined);
  a = await connect();
  const active = await a.timeout(3000).emitWithAck("links:list");
  assert.equal(active.find((l) => l.code === channel.code)?.uses, 4);
  assert(active.some((l) => l.code === publicServer.code));
  assert(!active.some((l) => l.code === msg.code));
  const stranger = await connect(randomUUID());
  assert.deepEqual(await stranger.timeout(3000).emitWithAck("links:list"), []);
  stranger.emit("links:revoke", channel.code);
  await stranger.timeout(3000).emitWithAck("links:context", channel.code);
  assert.equal((await api(channel)).status, 200);
  const store = (s, v) => s.timeout(3000).emitWithAck("server:configure", v);
  const image =
    "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=";
  const media = {
    op: "addAsset",
    name: "estrela",
    pack: "Cinema",
    kind: "sticker",
    data: image,
  };
  assert((await store(stranger, media)).error);
  assert(
    (await store(a, { ...media, data: "data:image/png;base64,SGVsbG8=" }))
      .error,
  );
  assert((await store(a, media)).ok);
  assert((await store(a, media)).error);
  const [sticker] = await stranger.timeout(3000).emitWithAck("server:assets");
  assert.equal(sticker.data, image);
  assert((await store(stranger, { op: "removeAsset", id: sticker.id })).error);
  const noFiles = await store(a, {
    op: "channel",
    name: "texto",
    category: "Conversas",
    minutes: 0,
    rules: [{ uid: stranger.me, files: false }],
  });
  assert(noFiles.id);
  stranger.emit("thread:write", {
    op: "send",
    id: noFiles.id,
    text: ":estrela:",
  });
  assert.match((await wait(stranger, "errorMsg"))[0], /permissão/);
  const incoming = wait(a, "cue");
  stranger.emit("thread:write", { op: "send", id: "geral", text: ":estrela:" });

  await wait(stranger, "thread:changed");
  assert.equal((await incoming)[0], "message");
  const board = (s, op, ...args) =>
    s.timeout(3000).emitWithAck("board:" + op, ...args);
  const clip = {
    op: "add",
    name: "Som",
    pcm: Buffer.alloc(128000).toString("base64"),
  };
  await delay(1200);
  assert((await board(stranger, "edit", clip)).error);
  assert((await board(a, "edit", { ...clip, pcm: "bad" })).error);
  assert((await board(a, "edit", clip)).ok);
  a.emit("links:revoke", channel.code);
  await wait(a, "links:revoked");
  await delay(1900);
  await boot();
  assert.equal((await api(channel)).status, 410);
  assert.equal((await api(publicServer)).status, 200);
  const host = await connect(),
    identity = randomUUID();
  const first = await connect(identity),
    second = await connect(identity);
  const assets = await first.timeout(3000).emitWithAck("server:assets");
  assert.deepEqual(assets, [sticker]);
  assert((await board(host, "edit", { op: "delay", delay: 0 })).error);
  assert((await board(host, "edit", { op: "delay", delay: 7 })).ok);
  assert.equal((await board(first, "list")).delay, 7);
  const [sample] = (await board(first, "list")).items;
  assert.equal(await board(first, "sample", sample.id), clip.pcm);
  for (const [s, id] of [
    [first, "cine"],
    [second, "cine"],
    [host, "chill"],
  ]) {
    s.emit("join", id);
    await wait(s, "state");
  }
  let leakedSound = false;
  host.on("board:played", () => (leakedSound = true));
  assert((await board(first, "play", "/bad")).error);
  assert((await board(first, "play", sample.id)).ok);
  assert.match((await board(second, "play", "roll")).error, /Aguarde [67] s/);
  await delay(150);
  assert(!leakedSound);
  for (const s of [first, second, host]) s.emit("leave");
  first.emit("thread:read", "geral");
  const [, history] = await wait(first, "thread:history");
  assert.deepEqual(history.at(-1).bindings, [sticker.id]);
  console.log("Packs OK: stored media, membership, permissions and restart");
  const confirm = { confirm: "Turma do Orbit", group };
  const send = (s, event, value = confirm) =>
    s.timeout(3500).emitWithAck("server:" + event, value);
  assert((await send(host, "leave")).error);
  assert((await send(first, "delete")).error);
  assert((await send(host, "delete", { ...confirm, confirm: "Outro" })).error);
  assert((await send(first, "leave", { confirm: "Errado" })).error);
  const secret = await send(host, "configure", {
    op: "channel",
    name: "Reservado",
    category: "Local",
    private: true,
    minutes: 0,
    rules: [{ uid: first.me, read: true }],
  });
  assert(secret.id);
  const leaving = [first, second].map((s) => wait(s, "server:removed"));
  assert((await send(first, "leave")).ok);
  for (const result of await Promise.all(leaving))
    assert.equal(result[0], "leave");
  const returning = await connect(identity);
  const roster = wait(returning, "community");
  await send(host, "configure", { op: "welcome", text: "Olá" });
  assert(!(await roster)[0].threads.some((t) => t.id === secret.id));
  rejectNext = true;
  assert((await send(host, "delete")).error);
  assert.equal((await api(publicServer)).status, 200);
  const removed = wait(returning, "server:removed");
  assert((await send(host, "delete")).ok);
  assert.equal((await removed)[0], "delete");
  assert.equal((await api(publicServer)).status, 410);
  await delay(2000);
  await boot();
  assert.equal((await api(publicServer)).status, 410);
  const stale = io(root, {
    path: "/api/room",
    addTrailingSlash: false,
    transports: ["websocket"],
    forceNew: true,
  });
  sockets.push(stale);
  stale.emit("init", group, { name: "Antigo", identity: owner });
  assert.equal((await wait(stale, "server:removed"))[0], "delete");
  console.log(
    "Leave, multi-session revocation, failed deletion and persistent deletion OK",
  );
  console.log(
    "Links OK: deleted message, offline profile, storage reload, uses, permissions and revocation",
  );
} finally {
  await stop();
}
