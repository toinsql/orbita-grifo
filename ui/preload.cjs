const { contextBridge, ipcRenderer } = require("electron");
if (process.isMainFrame) {
  contextBridge.exposeInMainWorld("orbitaDesktop", {
    onSources(listener) {
      const show = (_, payload) => listener(payload);
      ipcRenderer.on("capture:list", show);
      return () => ipcRenderer.removeListener("capture:list", show);
    },
    select: (id, sound) => ipcRenderer.send("capture:select", id, sound),
  });
}
