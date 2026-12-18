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
  dialog.showErrorBox("Concord Sky", "Abra o aplicativo Concord Sky na pasta principal.");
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
app.setName("Concord Sky");
app.setAppUserModelId("com.orbita.desktop");
let win, pending;
if (!app.requestSingleInstanceLock()) {
  app.quit();
  return;
}
app.on("second-instance", () => {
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
  const { sources, cb, timer, canAudio, apps } = pending;
  clearTimeout(timer);
  pending = null;
  const video = sources.find((x) => x.id === id);
  if (!video) return cancel(cb);
  const settings = { video };
  if (video) share.prepare(video, apps, withAudio);
  if (video && withAudio === true && canAudio && id.startsWith("screen:"))
    settings.audio = "loopback";
  try {
    cb(settings);
  } catch (error) {
    console.error(error.message);
  }
}
function setup() {
  const ses = session.defaultSession;
  // Only the app window receives the per-launch credential for the Rust backend.
  ses.webRequest.onBeforeSendHeaders(
    { urls: ["http://127.0.0.1/*"] },
    (d, done) => {
      if (local(d.url) && d.webContentsId === win?.webContents.id)
        d.requestHeaders["X-Orbita-Session"] = token;
      done({ requestHeaders: d.requestHeaders });
    },
  );
  const trusted = (wc, url) => wc === win?.webContents && local(url);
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
    const approved = dialog.showMessageBoxSync(win, {
      title: "Concord Sky",
      message: "Permitir acesso a " + names.join(" e ") + "?",
      detail: "Você pode desligar o dispositivo nos controles da chamada.",
      buttons: ["Permitir", "Cancelar"],
      cancelId: 1,
      defaultId: 0,
      type: "question",
    });
    cb(approved === 0);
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
      const sources = await desktopCapturer.getSources({
        types: ["screen", "window"],
        thumbnailSize: { width: 320, height: 190 },
      });
      if (!sources.length || !win || pending) return cancel(cb);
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
    title: "Concord Sky",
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
  wc.setWindowOpenHandler(() => ({ action: "deny" }));
  for (const event of ["will-navigate", "will-redirect"])
    wc.on(event, (e, url) => {
      if (!local(url)) e.preventDefault();
    });
  wc.on("will-attach-webview", (e) => e.preventDefault());
  wc.on("did-start-navigation", (e, url, inPlace, main) => {
    if (main && !inPlace) finish();
  });
  win.once("ready-to-show", () => win.show());
  win.on("close", () => finish());
  win.on("closed", () => {
    win = null;
    app.quit();
  });
  win.loadURL(origin + "/").catch((e) => {
    dialog.showErrorBox(
      "Concord Sky",
      "Não foi possível abrir o aplicativo. " + e.message,
    );
    app.quit();
  });
}
app.whenReady().then(setup);
