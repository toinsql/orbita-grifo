const share = require("./share.cjs");
const {
  app,
  BrowserWindow,
  Menu,
  session,
  desktopCapturer,
  dialog,
  ipcMain,
  nativeTheme,
} = require("electron");
const path = require("node:path");
const port = process.env.ORBITA_PORT;
const token = process.env.ORBITA_SESSION;
delete process.env.ORBITA_SESSION;
if (!/^\d{1,5}$/.test(port) || !/^[0-9a-f]{32}$/.test(token)) {
  dialog.showErrorBox("Orbit", "Abra o aplicativo Orbit na pasta principal.");
  app.exit();
}
const origin = "http://127.0.0.1:" + port;
const local = (url) => {
  try {
    return new URL(url).origin === origin;
  } catch {
    return false;
  }
};
const icon = path.join(__dirname, "icon.png");
// Preserve the existing profile, cookies and saved device choices across the rename.
const profile = path.join(app.getPath("appData"), "Concord Sky");
if (
  !app.commandLine.hasSwitch("user-data-dir") &&
  require("node:fs").existsSync(profile)
) {
  app.setPath("userData", profile);
  app.setPath("sessionData", profile);
}
app.setName("Orbit");
app.setAppUserModelId("com.orbita.desktop");
let win, pending;
const raw = process.argv.find((v) =>
  /^concordsky:\/\/(invite|hotel|server|call|channel|message|user)\/[\w-]{16}$/.test(
    v,
  ),
);
let queued = raw,
  rendererReady = false;
function deliver() {
  if (queued && win && rendererReady) {
    win.webContents.send("sky:link", queued);
    queued = null;
  }
}
ipcMain.on("sky:ready", (e) => {
  if (
    e.senderFrame === win?.webContents.mainFrame &&
    local(e.senderFrame.url)
  ) {
    rendererReady = true;
    deliver();
  }
});
if (!app.requestSingleInstanceLock({ raw })) {
  app.quit();
  return;
}
app.on("second-instance", (_, argv, cwd, data) => {
  if (data?.raw) queued = data.raw;
  deliver();
  if (!win) return;
  if (win.isMinimized()) win.restore();
  win.show();
  win.focus();
});
app.on("window-all-closed", () => app.quit());
function cancel(cb) {
  // Electron signals a declined selection to the renderer, then throws on an empty stream.
  try {
    cb({});
  } catch (error) {
    if (!String(error.message).includes("no video stream"))
      console.error(error.message);
  }
}
function finish(id, withAudio) {
  if (!pending) return;
  const { sources, cb, timer, apps } = pending;
  clearTimeout(timer);
  pending = null;
  const video = sources.find((x) => x.id === id);
  if (!video) return cancel(cb);
  const settings = { video };
  try {
    share.prepare(win, video, apps, withAudio);
    cb(settings);
  } catch (error) {
    console.error(error.message);
  }
}
function setup() {
  const ses = session.defaultSession;
  // NVENC streams bypass Electron's source picker. Protect before the first frame.
  const nativeFilter = { urls: ["http://127.0.0.1/*"] };
  ses.webRequest.onCompleted(nativeFilter, (d) => share.nativeEnd(win, d.id));
  ses.webRequest.onErrorOccurred(nativeFilter, (d) => share.nativeEnd(win, d.id));
  // Only the app window receives the per-launch credential for the Rust backend.
  ses.webRequest.onBeforeSendHeaders(
    { urls: ["http://127.0.0.1/*"] },
    (d, done) => {
      if (local(d.url) && d.webContentsId === win?.webContents.id) {
        if (d.url === origin + "/capture" && d.method === "POST")
          share.nativeStart(win, d.id);
        d.requestHeaders["X-Orbita-Session"] = token;
      }
      done({ requestHeaders: d.requestHeaders });
    },
  );
  const trusted = (wc, url) => wc === win?.webContents && local(url);
  const hasMusic = require("node:fs").existsSync(
    path.join(__dirname, "music-request.cjs"),
  );
  ipcMain.handle("orbit:music", async (e, request) => {
    if (
      !hasMusic ||
      e.senderFrame !== win?.webContents.mainFrame ||
      !trusted(e.sender, e.senderFrame.url)
    )
      return { status: 403 };
    try {
      return await require("./music-request.cjs")(request);
    } catch {
      return { status: 502 };
    }
  });
  ses.setPermissionCheckHandler(
    (wc, perm, url, details) =>
      trusted(wc, url) &&
      [
        "media",
        "display-capture",
        "clipboard-sanitized-write",
        "fullscreen",
        "speaker-selection",
      ].includes(perm),
  );
  ses.setPermissionRequestHandler((wc, perm, cb, details) => {
    if (
      !trusted(wc, details.requestingUrl || wc?.getURL()) ||
      details.isMainFrame === false
    )
      return cb(false);
    if (perm !== "media")
      return cb(
        [
          "display-capture",
          "clipboard-sanitized-write",
          "fullscreen",
          "speaker-selection",
        ].includes(perm),
      );
    const names = (details.mediaTypes || []).map((t) =>
      t === "audio" ? "microfone" : "câmera",
    );
    if (!names.length) return cb(false);
    const fs = require("node:fs");
    const file = path.join(app.getPath("userData"), "media.json");
    let grants = [];
    try {
      const values = JSON.parse(fs.readFileSync(file, "utf8"));
      if (Array.isArray(values)) grants = values;
    } catch {}
    if (names.every((n) => grants.includes(n))) return cb(true);
    const approved = dialog.showMessageBoxSync(win, {
      title: "Orbit",
      message: "Permitir acesso a " + names.join(" e ") + "?",
      detail: "Você pode desligar o dispositivo nos controles da chamada.",
      buttons: ["Permitir uma vez", "Cancelar", "Lembrar neste computador"],
      cancelId: 1,
      defaultId: 0,
      type: "question",
    });
    if (approved === 2)
      try {
        fs.writeFileSync(
          file,
          JSON.stringify([...new Set([...names, ...grants])]),
          { mode: 0o600 },
        );
      } catch {}
    cb(approved === 0 || approved === 2);
  });
  ipcMain.on("sky:downloads", (e) => {
    if (
      e.senderFrame === win?.webContents.mainFrame &&
      local(e.senderFrame.url)
    )
      require("electron").shell.openExternal(
        "https://orbita-grifo.onrender.com/downloads",
      );
  });
  ipcMain.on("sky:forget", (e) => {
    if (
      e.senderFrame === win?.webContents.mainFrame &&
      local(e.senderFrame.url)
    )
      require("node:fs").rmSync(
        path.join(app.getPath("userData"), "media.json"),
        { force: true },
      );
  });
  ses.setDisplayMediaRequestHandler(async (req, cb) => {
    if (
      !win ||
      pending ||
      !req.videoRequested ||
      !local(req.securityOrigin) ||
      req.frame !== win.webContents.mainFrame
    )
      return cancel(cb);
    try {
      const ownWindow = win.getMediaSourceId().split(":")[1];
      const sources = (await desktopCapturer.getSources({
        types: ["screen", "window"],
        thumbnailSize: { width: 320, height: 190 },
      })).filter((s) => !s.id.startsWith("window:" + ownWindow + ":"));
      if (!sources.length || !win || win.isDestroyed() || pending) return cancel(cb);
      const canAudio = process.platform === "win32" && req.audioRequested;
      const previews = sources.map((s) => ({
        id: s.id,
        name: s.id.startsWith("screen:")
          ? s.name === "Entire screen"
            ? "Tela inteira"
            : s.name.replace(/^Screen /, "Tela ")
          : s.name,
        thumbnail: s.thumbnail.isEmpty() ? null : s.thumbnail.toDataURL(),
      }));
      pending = {
        apps: canAudio ? share.apps() : [],
        sources,
        cb,
        canAudio,
        timer: setTimeout(() => {
          finish();
          win?.webContents.send("capture:list", null);
        }, 90000),
      };
      win.webContents.send("capture:list", {
        previews,
        canAudio,
        apps: pending.apps,
      });
    } catch (e) {
      console.error(e.message);
      if (pending?.cb === cb) finish();
      else cancel(cb);
    }
  });
  ipcMain.on("capture:select", (e, id, sound) => {
    if (
      e.senderFrame === win?.webContents.mainFrame &&
      local(e.senderFrame.url)
    )
      finish(id, sound);
  });
  Menu.setApplicationMenu(null);
  nativeTheme.themeSource = "dark";
  win = new BrowserWindow({
    title: "Orbit",
    width: 1360,
    height: 858,
    minWidth: 780,
    minHeight: 550,
    backgroundColor: "#101014",
    icon,
    show: false,
    autoHideMenuBar: true,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      backgroundThrottling: false,
      preload: path.join(__dirname, "preload.cjs"),
    },
  });
  share.setup(win, local);
  const wc = win.webContents;
  wc.on("did-finish-load", deliver);
  wc.on("render-process-gone", () => share.reset(win));
  wc.setWindowOpenHandler(() => ({ action: "deny" }));
  for (const event of ["will-navigate", "will-redirect"])
    wc.on(event, (e, url) => {
      if (!local(url)) e.preventDefault();
    });
  wc.on("will-attach-webview", (e) => e.preventDefault());
  wc.on("did-start-navigation", (e, url, inPlace, main) => {
    if (main && !inPlace) {
      rendererReady = false;
      finish();
      share.reset(win);
    }
  });
  win.once("ready-to-show", () => win.show());
  win.on("close", () => finish());
  win.on("closed", () => {
    win = null;
    app.quit();
  });
  const window = win;
  async function loadHome() {
    for (const delay of [0, 400, 1200]) {
      if (delay) await new Promise((resolve) => setTimeout(resolve, delay));
      if (window.isDestroyed()) return;
      try {
        await window.loadURL(origin + "/");
        return;
      } catch (e) {
        if (window.isDestroyed()) return;
        const transient =
          [-15, -100, -101, -102, -103, -118, -324].includes(e.errno) ||
          /^ERR_(SOCKET_NOT_CONNECTED|CONNECTION_(ABORTED|CLOSED|RESET|REFUSED|TIMED_OUT)|EMPTY_RESPONSE)$/.test(
            e.code,
          );
        if (delay !== 1200 && transient) continue;
        dialog.showErrorBox(
          "Orbit",
          "Não foi possível abrir o aplicativo. " + e.message,
        );
        app.quit();
        return;
      }
    }
  }
  loadHome();
}
app.whenReady().then(setup);
