// Exercise the real Electron IPC handlers with deterministic windows and sound sources.
const { EventEmitter } = require("node:events");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const vm = require("node:vm");
const ipcMain = new EventEmitter();
const win = new EventEmitter();
const senderFrame = { url: "http://127.0.0.1/" };
win.webContents = { mainFrame: senderFrame };
win.isDestroyed = () => false;
let protectedWindow = false;
win.setContentProtection = (on) => {
  protectedWindow = on;
};
const sources = [
  { id: 1, pid: 10, name: "Orbit" },
  { id: 2, pid: 20, name: "Game" },
  { id: 3, pid: 20, name: "Game settings" },
  { id: 4, pid: 30, name: "Private" },
];
const started = new Set();
const child = {
  execFileSync: () => JSON.stringify(sources),
  spawn: (_, [id]) => {
    started.add(id);
    return Object.assign(new EventEmitter(), {
      stdout: new EventEmitter(),
      kill: () => started.delete(id),
    });
  },
};
const share = {};
vm.runInNewContext(readFileSync(require.resolve("./ui/share.cjs"), "utf8"), {
  process: { platform: "win32", pid: 10, execPath: process.execPath },
  exports: share,
  require(id) {
    if (id === "electron") return { ipcMain };
    if (id === "node:child_process") return child;
    return require(id);
  },
});
share.setup(win, () => true);
const apps = share.apps();
assert.deepEqual(
  Array.from(apps, (a) => a.name),
  ["Game", "Private"],
);
share.prepare(win, {}, apps, { include: ["1:10", "2:20", "bogus"] });
assert(protectedWindow);
ipcMain.emit("share:start", { senderFrame: {} });
assert.equal(started.size, 0);
ipcMain.emit("share:start", { senderFrame });
assert.deepEqual([...started], ["2:20"]);
share.nativeStart(win, 100);
ipcMain.emit("share:end", { senderFrame });
assert.equal(started.size, 0);
assert(protectedWindow);
share.nativeEnd(win, 100);
assert(!protectedWindow);
share.prepare(win, {}, apps, { include: ["2:20"] });
share.reset(win);
ipcMain.emit("share:start", { senderFrame });
assert.equal(started.size, 0);
assert(!protectedWindow);
console.log("Window protection, process selection and capture cleanup OK");
