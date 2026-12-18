const { app, BrowserWindow } = require("electron");
app.whenReady().then(() => {
  for (let i = 0; i < 2; i++) {
    let w = new BrowserWindow({
      show: false,
      webPreferences: { backgroundThrottling: false },
    });
    w.loadURL("about:blank");
  }
});
