export const desktop = import.meta.env.VITE_CLIENT === "desktop";
export const phone = import.meta.env.VITE_CLIENT === "android";
export const musicLocal =
  (desktop && !!window.orbitaDesktop?.music) ||
  (location.host === "127.0.0.1:34781" &&
    !!document.querySelector('meta[name="orbit-local-music"]'));
export const origin =
  desktop || phone || musicLocal
    ? "https://orbita-grifo.onrender.com"
    : location.origin;
export const profiles = [
  [1280, 720, 30, 4],
  [1920, 1080, 30, 7],
  [1920, 1080, 60, 14],
  [2560, 1440, 60, 24],
  [3840, 2160, 60, 48],
  [3840, 2160, 120, 90],
  [854, 480, 15, 1],
];
export let accelerated = false;
if (desktop) {
  const ping = () =>
    fetch("/alive", { method: "POST" })
      .then((r) => r.json())
      .then((v) => (accelerated = v))
      .catch(() => {});
  ping();
  setInterval(ping, 12000);
}
export function constraints(index = 1) {
  const [width, height, frameRate] = profiles[index];
  const range = (n) => ({ ideal: n, max: n });
  return {
    video: {
      width: range(width),
      height: range(height),
      frameRate: range(frameRate),
    },
    selfBrowserSurface: "exclude",
    surfaceSwitching: "exclude",
    systemAudio: "exclude",
    audio: {
      restrictOwnAudio: true,
      echoCancellation: false,
      noiseSuppression: false,
      autoGainControl: false,
      channelCount: 2,
      sampleRate: 48000,
    },
  };
}
export function parseInvite(raw) {
  try {
    const text = raw.trim();
    if (/^[\w-]{16}$/.test(text)) return "/invite/" + text;
    if (
      /^(invite|call|hotel|message|server|channel|user)\/[\w-]{16}$/.test(text)
    )
      return "/" + text;
    const url = new URL(text);
    if (url.username || url.password || url.hash) return null;
    const path =
      url.protocol === "concordsky:" && !url.port
        ? "/" + url.hostname + url.pathname
        : url.origin === origin
          ? url.pathname
          : "";
    if (
      !url.search &&
      /^\/(invite|hotel|server|call|channel|message|user)\/[\w-]{16}$/.test(
        path,
      )
    )
      return path;
    if (url.pathname !== "/") return null;
    const id = url.searchParams.get("grupo"),
      room = url.searchParams.get("sala");
    if (
      url.origin !== origin ||
      !/^[-a-z0-9]{8,50}$/.test(id || "") ||
      !/^[-a-z0-9]{1,50}$/.test(room || "")
    )
      return null;
    return (
      "/?grupo=" +
      id +
      "&sala=" +
      room +
      (url.searchParams.has("convite")
        ? "&convite=" + encodeURIComponent(url.searchParams.get("convite"))
        : "")
    );
  } catch {
    return null;
  }
}
// Split Annex B access units at the delimiters inserted by FFmpeg.
export function splitter(accept) {
  let pending = new Uint8Array(0),
    pos = 0;
  return (chunk) => {
    const data = new Uint8Array(pending.length + chunk.length);
    data.set(pending);
    data.set(chunk, pending.length);
    if (data.length > 12e6) throw Error("Quadro inválido");
    let begin = 0;
    for (; pos + 4 < data.length; pos++) {
      if (
        data[pos] ||
        data[pos + 1] ||
        data[pos + 2] !== 1 ||
        (data[pos + 3] & 31) !== 9
      )
        continue;
      const offset = pos && data[pos - 1] === 0 ? pos - 1 : pos;
      if (offset > begin) accept(data.subarray(begin, offset));
      begin = offset;
    }
    pos -= begin;
    pending = data.slice(begin);
  };
}
export async function nativeScreen() {
  const abort = new AbortController();
  const response = await fetch("/capture", {
    method: "POST",
    signal: abort.signal,
  });
  if (!response.ok) throw Error("Captura cancelada");
  const reader = response.body.getReader();
  const t = new MediaStreamTrackGenerator({ kind: "video" }),
    writer = t.writable.getWriter();
  let running = true,
    ready = false,
    needsKey = true;
  const stop = () => {
    if (!running) return;
    running = false;
    abort.abort();
    reader.cancel().catch(() => {});
    if (decoder.state !== "closed") decoder.close();
    writer.close().catch(() => {});
  };
  const decoder = new VideoDecoder({
    output(frame) {
      if (frame.displayWidth > 3840 || frame.displayHeight > 2160) {
        frame.close();
        stop();
        return;
      }
      if (writer.desiredSize > 0) writer.write(frame).catch(stop);
      frame.close();
    },
    error: stop,
  });
  const split = splitter((data) => {
    let key = false;
    for (let i = 2; i < data.length - 4; i++) {
      if (data[i] !== 1 || data[i - 1] || data[i - 2]) continue;
      const type = data[i + 1] & 31;
      if (type === 7 && !ready) {
        const codec =
          "avc1." +
          Array.from(data.slice(i + 2, i + 5), (n) =>
            n.toString(16).padStart(2, "0"),
          ).join("");
        decoder.configure({ codec, optimizeForLatency: true });
        ready = true;
      }
      if (type === 5) key = true;
    }
    if (decoder.decodeQueueSize > 12) needsKey = true;
    if (!ready || (needsKey && !key)) return;
    needsKey = false;
    decoder.decode(
      new EncodedVideoChunk({
        type: key ? "key" : "delta",
        timestamp: Math.floor(performance.now() * 1000),
        data,
      }),
    );
  });
  const timer = setInterval(() => {
    if (!running || t.readyState === "ended") {
      clearInterval(timer);
      stop();
    }
  }, 200);
  (async () => {
    try {
      while (running) {
        // Slow pulls when decoding falls behind, preserving reference frames.
        if (decoder.decodeQueueSize > 6) {
          await new Promise((resolve) => {
            const resume = () => {
              if (running && decoder.decodeQueueSize > 3) return;
              decoder.removeEventListener("dequeue", resume);
              clearTimeout(timeout);
              resolve();
            };
            const timeout = setTimeout(() => {
              decoder.removeEventListener("dequeue", resume);
              resolve();
            }, 100);
            decoder.addEventListener("dequeue", resume);
          });
        }
        if (!running) break;
        const { done, value } = await reader.read();
        if (done) break;
        split(value);
      }
    } catch {
    } finally {
      stop();
      t.dispatchEvent(new Event("ended"));
    }
  })();
  return new MediaStream([t]);
}
