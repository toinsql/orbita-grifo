const { contextBridge, ipcRenderer } = require("electron");
if (process.isMainFrame) {
  contextBridge.exposeInMainWorld("orbitaDesktop", {
    openDownloads: () => ipcRenderer.send("sky:downloads"),
    forgetMedia: () => ipcRenderer.send("sky:forget"),
    onLink(listener) {
      const handler = (_, link) => listener(link);
      ipcRenderer.on("sky:link", handler);
      ipcRenderer.send("sky:ready");
      return () => ipcRenderer.removeListener("sky:link", handler);
    },
    onSources(listener) {
      const show = (_, payload) => listener(payload);
      ipcRenderer.on("capture:list", show);
      return () => ipcRenderer.removeListener("capture:list", show);
    },
    start: () => ipcRenderer.send("share:start"),
    end: () => ipcRenderer.send("share:end"),
    ink: (v) => ipcRenderer.send("share:ink", v),
    pcm: (onData, onFault) => {
      const data = (_, id, d) => onData(id, d),
        fault = (_, name) => onFault(name);
      ipcRenderer.on("share:pcm", data);
      ipcRenderer.on("share:fault", fault);
      return () => {
        ipcRenderer.removeListener("share:pcm", data);
        ipcRenderer.removeListener("share:fault", fault);
      };
    },
    select: (id, sound) => ipcRenderer.send("capture:select", id, sound),
  });
}
