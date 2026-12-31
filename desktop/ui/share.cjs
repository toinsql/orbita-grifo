const { BrowserWindow, ipcMain, screen } = require("electron");
const { execFileSync, spawn } = require("node:child_process");
const helper = require("node:path").join(
  require("node:path").dirname(process.execPath),
  "loopback.exe",
);
let streams = [],
  overlay,
  selected;
exports.apps = () => {
  if (process.platform !== "win32") return [];
  try {
    const list = JSON.parse(
      execFileSync(helper, ["list"], {
        windowsHide: true,
        timeout: 1800,
        encoding: "utf8",
      }),
    );
    return list
      .filter(
        (a, i) =>
          a.pid !== process.pid && list.findIndex((b) => b.pid === a.pid) === i,
      )
      .map((a) => ({ key: a.id + ":" + a.pid, name: a.name, pid: a.pid }));
  } catch {
    return [];
  }
};
const nativeStreams = new Set();
let sharing = false;
function protect(win) {
  if (process.platform === "win32" && win && !win.isDestroyed())
    win.setContentProtection(sharing || nativeStreams.size > 0);
}
exports.nativeStart = (win, id) => {
  nativeStreams.add(id);
  protect(win);
};
exports.nativeEnd = (win, id) => {
  if (nativeStreams.delete(id)) protect(win);
};
exports.prepare = (win, source, apps, options) => {
  sharing = true;
  protect(win);
  selected = {
    display: source.display_id,
    apps: apps
      .filter(
        (a) =>
          Array.isArray(options?.include) && options.include.includes(a.key),
      )
      .slice(0, 8),
  };
};
function stop() {
  for (const p of streams) p.kill();
  streams = [];
  overlay?.destroy();
  overlay = null;
}
exports.reset = (win) => {
  selected = null;
  sharing = false;
  stop();
  protect(win);
};
exports.setup = (win, local) => {
  const valid = (e) =>
    !win.isDestroyed() &&
    e.senderFrame === win.webContents.mainFrame &&
    local(e.senderFrame.url);
  ipcMain.on("share:end", (e) => {
    if (valid(e)) {
      stop();
      // A replacement picker can already have granted the next stream.
      if (!selected) {
        sharing = false;
        protect(win);
      }
    }
  });
  ipcMain.on("share:start", (e) => {
    if (!valid(e) || !selected) return;
    stop();
    const { apps, display } = selected;
    selected = null;
    for (const a of apps) {
      const child = spawn(helper, [a.key], {
        windowsHide: true,
        stdio: ["pipe", "pipe", "ignore"],
      });
      streams.push(child);
      const fail = () => {
        if (streams.includes(child) && !win.isDestroyed())
          win.webContents.send("share:fault", a.name);
      };
      child.once("error", fail);
      child.once("exit", (code) => {
        if (code !== 0) fail();
      });
      child.stdout.on("data", (data) => {
        if (streams.includes(child) && !win.isDestroyed())
          win.webContents.send("share:pcm", a.key, data);
      });
    }
    if (display && process.platform === "win32") {
      const bounds = screen
        .getAllDisplays()
        .find((d) => String(d.id) === display)?.bounds;
      if (!bounds) return;
      overlay = new BrowserWindow({
        ...bounds,
        frame: false,
        transparent: true,
        show: false,
        skipTaskbar: true,
        focusable: false,
        resizable: false,
        webPreferences: {
          contextIsolation: true,
          nodeIntegration: false,
          sandbox: true,
          preload: require("node:path").join(__dirname, "ink.cjs"),
        },
      });
      overlay.setIgnoreMouseEvents(true);
      overlay.setContentProtection(true);
      overlay.setAlwaysOnTop(true, "screen-saver");
      overlay
        .loadFile(require("node:path").join(__dirname, "ink.html"))
        .catch(() => {});
    }
  });
  ipcMain.on("share:ink", (e, v) => {
    if (!valid(e) || !overlay || overlay.isDestroyed()) return;
    if (v === "clear") overlay.hide();
    else if (Array.isArray(v) && v.length === 5 && v.every(Number.isFinite)) {
      if (!overlay.isVisible()) overlay.showInactive();
    } else return;
    overlay.webContents.send("line", v);
  });
  win.on("close", stop);
};
