import { io } from "socket.io-client";
import { once } from "node:events";
import assert from "node:assert/strict";
import server from "./server.cjs";
import music from "./music.cjs";
const remote = process.env.REMOTE;
if (!remote) {
  music.search = async (query, parse) => ({
    items: [
      {
        provider: "Audius",
        kind: "music",
        source: "YZv07",
        title: parse(query).provider,
        artist: "Test",
        duration: 45,
      },
    ],
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
}
const url = remote || "http://127.0.0.1:" + server.address().port,
  group = crypto.randomUUID(),
  all = [];
const wait = (s, event = "deck") =>
  Promise.race([
    once(s, event),
    new Promise((_, fail) =>
      setTimeout(() => fail(Error(event)), remote ? 35000 : 8000).unref(),
    ),
  ]);
async function join(room) {
  const s = io(url, {
    path: "/api/room",
    addTrailingSlash: false,
    transports: ["websocket"],
    forceNew: true,
    ...globalThis.skyOptions,
  });
  all.push(s);
  await wait(s, "connect");
  s.emit("init", group, { name: "Teste", identity: crypto.randomUUID() });
  s.emit("join", room);
  const [d] = await wait(s);
  return [s, d];
}
try {
  const [a] = await join("chill"),
    [b] = await join("chill"),
    [other] = await join("games");
  let leaked = false;
  other.on("deck", () => (leaked = true));
  const both = async () => (await Promise.all([wait(a), wait(b)]))[0];
  const yt = "https://www.youtube.com/watch?v=abcdefghijk",
    sc = "https://soundcloud.com/user/track",
    sp = "https://open.spotify.com/intl-pt/track/1234567890123456789012";
  a.emit("deck", { op: "add", url: yt, kind: "video", exclusive: true });
  const [first] = await both();
  assert.equal(first.queue[0].kind, "video");
  const token = first.token;
  for (const op of [
    "pause",
    "jump",
    "seek",
    "rate",
    "skip",
    "stop",
    "access",
  ]) {
    b.emit("deck", { op, token, value: 10 });
    assert.match((await wait(b, "errorMsg"))[0], /adicionou/);
  }
  a.emit("deck", { op: "info", token, duration: 120, rates: [1, 1.5, 2] });
  await both();
  a.emit("deck", { op: "jump", token, value: 10 });
  assert.ok((await both())[0].time >= 10);
  a.emit("deck", { op: "access", token, exclusive: false });
  await both();
  b.emit("deck", { op: "seek", value: 40, token });
  assert.equal((await both())[0].time, 40);
  b.emit("deck", { op: "rate", value: 1.5, token });
  assert.equal((await both())[0].rate, 1.5);
  b.emit("music:search", { query: sp, id: sp });
  assert.match((await wait(b, "music:results"))[0].error, /YouTube Music/);
  for (const query of remote
    ? ["lofi", "jazz", "ambient"]
    : [sc, sc + "2", yt]) {
    b.emit("music:search", { query, id: query });
    const [r] = await wait(b, "music:results");
    assert.ok(r.items?.length, JSON.stringify(r));
    b.emit("deck", { op: "select", source: r.items[0].source });
    if (query === (remote ? "ambient" : yt)) break;
    await both();
    await new Promise((r) => setTimeout(r, 900));
  }
  const [more] = await both();
  assert.deepEqual(
    more.queue.map((x) => x.provider),
    ["YouTube", ...Array(3).fill(remote ? "YouTube Music" : "Audius")],
  );
  a.emit("deck", { op: "shuffle" });
  const [shuffled] = await both();
  assert.equal(shuffled.token, first.token);
  b.emit("deck", { op: "save", name: "Teste" });
  const [, lists] = await both();
  assert.equal(lists[0].count, 4);
  const [late, d] = await join("chill");
  assert.equal(d.token, first.token);
  a.emit("deck", { op: "pause", token: d.token });
  assert.equal((await both())[0].playing, false);
  b.emit("deck", { op: "play", token: d.token });
  await both();
  a.emit("deck", { op: "end", token: d.token });
  b.emit("deck", { op: "end", token: d.token });
  const [[next]] = await Promise.all([both(), wait(late)]);
  assert.equal(next.queue.length, 3);
  if (!remote) {
    const who = next.queue[0].owner;
    const info = () => other.timeout(3000).emitWithAck("profile:music", who);
    const updated = wait(other, "community");
    b.emit("activity", next.queue[0].title);
    await updated;
    const playing = await info();
    assert.equal(playing.provider, "Audius");
    assert.equal(playing.artist, "Test");
    assert.equal(playing.duration, 45);
    assert.equal(playing.room, "chill");
    assert(!playing.source);
    const hidden = wait(other, "community");
    b.emit("profile", { songAudience: "friends" });
    await hidden;
    assert.equal(await info(), null);
  }
  a.emit("deck", { op: "stop", token: next.token });
  assert.equal((await both())[0].queue.length, 0);
  b.emit("deck", { op: "load", id: lists[0].id });
  assert.equal((await both())[0].queue.length, 4);
  a.emit("deck", { op: "add", url: "https://youtube.com.invalid/abc" });
  await wait(a, "errorMsg");
  assert.equal(leaked, false);
  const [host] = await join("cine"),
    [guest] = await join("cine");
  host.emit("deck", {
    op: "add",
    url: "https://youtube.com/live/abcdefghijk",
    kind: "video",
    exclusive: true,
  });
  const [live] = await wait(guest);
  assert.ok(live.queue[0].live);
  host.emit("deck", { op: "seek", token: live.token, value: 80 });
  host.emit("deck", { op: "loop", token: live.token });
  assert.equal((await wait(guest))[0].time, 0);
  const original = (urls) =>
    guest.timeout(4000).emitWithAck("deck", { op: "original", urls });
  const song = "https://music.youtube.com/watch?v=aqz-KE-bpKQ";
  assert.ok(
    (
      await original([
        song,
        "https://open.spotify.com/track/1234567890123456789012",
      ])
    ).error,
  );
  assert.ok((await original([song])).error);
  const [listener, snapshot] = await join("cine");
  assert.equal(snapshot.queue.length, 1);
  listener.close();
  host.close();
  assert.equal((await wait(guest))[0].queue[0].exclusive, false);
  console.log(
    "Deck OK • 4 clients, 3 providers, video, late join, shuffle, pause, concurrent finish, playlists, isolation",
  );
} finally {
  all.forEach((s) => s.disconnect());
  server.close();
}
