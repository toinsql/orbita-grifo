import { messageTime } from "./message-time.mjs";
import assert from "node:assert/strict";
const now = new Date(2026, 0, 1, 0, 2);
const m = { name: "Rafa", uid: "a", time: +now };
const check = (prev = {}, diff = 60000, patch = {}) =>
  messageTime({ ...m, ...patch }, { ...m, time: m.time - diff, ...prev }, now);
assert.equal(messageTime(m, null, now).label, "Hoje");
assert.equal(check().compact, true);
assert.equal(check({ uid: "b" }).compact, false);
assert.equal(check({}, 60000, { reply: { mid: "1" } }).compact, false);
assert.equal(check({}, 60000, { pin: true }).compact, false);
assert.equal(check({}, 180000).compact, false);
assert.equal(check({}, 180000).label, "Hoje");
assert.equal(
  messageTime({ ...m, time: m.time - 180000 }, null, now).label,
  "Ontem",
);
assert.equal(
  messageTime({ ...m, time: m.time + 300000 }, m, now).compact,
  false,
);
assert.equal(
  messageTime({ ...m, time: m.time + 299999 }, m, now).compact,
  true,
);
console.log("Local dates, year boundary, author and grouping limits OK");
