import { io } from "socket.io-client";
import { once } from "node:events";
import assert from "node:assert/strict";
import server from "./server.cjs";
server.listen(0, "127.0.0.1");
await once(server, "listening");
const clients = [];
async function join(index) {
  const s = io("http://127.0.0.1:" + server.address().port, {
    path: "/api/room",
    addTrailingSlash: false,
    transports: ["websocket"],
    forceNew: true,
  });
  clients.push(s);
  await once(s, "connect");
  s.emit("init", "test-cinema", { name: "guest" + index, avatar: index % 6 });
  const result = once(s, index === 18 ? "errorMsg" : "state");
  s.emit("join", "cine");
  return (await result)[0];
}
try {
  let r;
  for (let i = 0; i < 18; i++) r = await join(i);
  assert.equal(new Set(Object.values(r.people).map((p) => p.seat)).size, 18);
  assert.match(await join(18), /cheia/);
  const [a, b, c] = clients;
  a.emit("seat", 1);
  a.emit("profile", { mic: true });
  assert.equal((await once(a, "state"))[0].people[a.id].seat, 0);
  a.emit("ambience", { scene: 3, mode: "scene" });
  assert.match((await once(a, "errorMsg"))[0], /8 lugares/);
  let leaked = false;
  c.on("whisper", () => (leaked = true));
  a.emit("whisper", b.id, "privado");
  assert.equal((await once(b, "whisper"))[0].text, "privado");
  a.emit("media", { type: "screen" });
  await once(a, "state");
  let marks = 0;
  a.on("ink", () => marks++);
  b.emit("ink", [0, 0, 1, 1, 0]);
  b.emit("message", "test");
  await once(a, "state");
  assert.equal(marks, 0);
  a.emit("grantInk", b.id);
  await once(b, "state");
  await new Promise((r) => setTimeout(r, 25));
  b.emit("ink", [0, 0, 1, 1, 0]);
  await once(a, "ink");
  assert.equal(marks, 1);
  const received = [0, 0, 0, 0];
  b.on("frame", (v) => received[v.i]++);
  for (let j = 0; j < 22; j++) {
    for (const i of [0, 3])
      a.emit("frame", { ids: [b.id], i, data: Buffer.alloc(4096, i + 1) });
    await new Promise((r) => setTimeout(r, 42));
  }
  await new Promise((r) => setTimeout(r, 100));
  assert.deepEqual(received, [22, 0, 0, 22]);
  assert(!leaked);
  console.log(
    "18 seats, capacity bounds, collision, DM isolation, ink consent, simultaneous audio tracks OK",
  );
} finally {
  for (const s of clients) s.disconnect();
  server.close();
}
