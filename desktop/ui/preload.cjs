const { contextBridge, ipcRenderer } = require("electron");
if (process.isMainFrame) {
  // The desktop shell blocks new windows. Keep bundled notices inside the app.
  const notices = new Set([
    "/sounds/credits.txt",
    "/twemoji-license.txt",
    "/emojibase-license.txt",
    "/gifenc-license.txt",
  ]);
  window.addEventListener("click", async (event) => {
    const link = event.target.closest?.("a[href]");
    if (!link || link.origin !== location.origin || !notices.has(link.pathname))
      return;
    event.preventDefault();
    const modal = document.createElement("dialog"),
      body = document.createElement("pre"),
      close = document.createElement("button");
    modal.setAttribute("aria-label", "Créditos e licenças");
    modal.style.cssText =
      "width:min(680px,94vw);background:#191b25;color:#edf4ff;border:1px solid #434c61;border-radius:12px;padding:16px";
    body.style.cssText =
      "max-height:65dvh;overflow:auto;white-space:pre-wrap;overflow-wrap:anywhere;font:14px/1.55 system-ui";
    close.textContent = "Fechar";
    close.style.cssText = "background:#79d4ff;color:#082537;margin-left:auto";
    close.onclick = () => modal.close();
    modal.onclose = () => modal.remove();
    modal.onkeydown = (e) => e.stopPropagation();
    body.textContent = "Carregando…";
    modal.append(body, close);
    document.body.append(modal);
    modal.showModal();
    try {
      const response = await fetch(link.pathname);
      if (!response.ok) throw Error();
      body.textContent = await response.text();
    } catch {
      body.textContent = "Não foi possível carregar os créditos.";
    }
  });
  contextBridge.exposeInMainWorld("orbitaDesktop", {
    music: (request) => ipcRenderer.invoke("orbit:music", request),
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
