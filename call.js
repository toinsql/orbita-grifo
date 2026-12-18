import { io } from "socket.io-client";
export const socket = io({
  path: "/api/room",
  addTrailingSlash: false,
  transports: ["websocket"],
  autoConnect: false,
});
const peers = new Map(),
  kinds = ["audio", "video", "video", "audio"];
export const local = [null, null, null, null];
let iceServers = [],
  refresh = () => {};
socket.on("ice", (ice) => (iceServers = ice));
export function setTrack(i, t) {
  if (local[i] !== t) local[i]?.stop();
  local[i] = t;
  relay();
  for (const p of peers.values()) p.slots[i]?.sender.replaceTrack(t);
  refresh();
}
export function track(id, i) {
  return id === socket.id
    ? local[i]
    : peers.get(id)?.[peers.get(id)?.relay ? "alt" : "tracks"][i];
}
export function reconcile(ids, render) {
  refresh = render;
  for (const [id, p] of peers)
    if (!ids.includes(id)) {
      p.pc.close();
      p.alt.forEach((t) => t?.stop());
      peers.delete(id);
      relay();
    }
  for (const id of ids) {
    if (id === socket.id || peers.has(id)) continue;
    const pc = new RTCPeerConnection({ iceServers });
    const slots =
      socket.id < id
        ? kinds.map((kind) =>
            pc.addTransceiver(kind, { direction: "sendrecv" }),
          )
        : [];
    const p = {
      pc,
      slots,
      tracks: [],
      queue: [],
      alt: [],
      canvas: [],
      out: [],
      next: [],
    };
    peers.set(id, p);
    slots.forEach((s, i) => {
      if (local[i]) s.sender.replaceTrack(local[i]);
    });
    pc.onicecandidate = (e) => {
      if (e.candidate)
        socket.emit("signal", { to: id, candidate: e.candidate });
    };
    pc.ontrack = (e) => {
      p.tracks[pc.getTransceivers().indexOf(e.transceiver)] = e.track;
      render();
    };
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === "failed") fallback(id, p);
      if (pc.connectionState === "connected") {
        p.relay = false;
        relay();
        refresh();
      }
    };
    setTimeout(() => fallback(id, p), 4500);
    if (socket.id < id)
      pc.setLocalDescription().then(() =>
        socket.emit("signal", { to: id, description: pc.localDescription }),
      );
  }
}
socket.on(
  "signal",
  async ({ from, description, candidate, fallback: useRelay }) => {
    const p = peers.get(from);
    if (!p) return;
    if (useRelay) return fallback(from, p);
    const { pc } = p;
    if (description) {
      await pc.setRemoteDescription(description);
      if (description.type === "offer") {
        p.slots = pc.getTransceivers();
        await Promise.all(
          p.slots.map((slot, i) => {
            slot.direction = "sendrecv";
            return slot.sender.replaceTrack(local[i]);
          }),
        );
        await pc.setLocalDescription();
        socket.emit("signal", { to: from, description: pc.localDescription });
      }
      for (const v of p.queue) await pc.addIceCandidate(v);
      p.queue = [];
    } else if (pc.remoteDescription) await pc.addIceCandidate(candidate);
    else p.queue.push(candidate);
  },
);

// Relayed media is used only for peers without a direct connection.
const encoders = new Map();
let ctx;
function audio() {
  if (!ctx) ctx = new AudioContext({ sampleRate: 48000 });
  return ctx;
}
document.addEventListener("click", () => audio().resume());
function targets() {
  return [...peers].filter(([, p]) => p.relay).map(([id]) => id);
}
function encode(t, i) {
  function send(data) {
    if (socket.connected && data.byteLength <= 180000 && local[i] === t)
      socket.volatile.emit("frame", { ids: targets(), i, data });
  }
  const stream = new MediaStream([t]);
  if (t.kind === "audio") {
    const a = audio(),
      src = a.createMediaStreamSource(stream),
      processor = a.createScriptProcessor(2048, 1, 1);
    processor.onaudioprocess = (e) => {
      const samples = e.inputBuffer.getChannelData(0);
      send(
        Int16Array.from(samples, (s) => Math.max(-1, Math.min(1, s)) * 32767)
          .buffer,
      );
    };
    src.connect(processor);
    processor.connect(a.destination);
    return () => {
      src.disconnect();
      processor.disconnect();
      processor.onaudioprocess = null;
    };
  }
  const v = document.createElement("video"),
    canvas = document.createElement("canvas");
  v.muted = true;
  v.playsInline = true;
  v.srcObject = stream;
  v.play().catch(() => {});
  const timer = setInterval(
    () => {
      if (!v.videoWidth) return;
      canvas.width = Math.min(v.videoWidth, i === 1 ? 320 : 960);
      canvas.height = Math.round((canvas.width * v.videoHeight) / v.videoWidth);
      canvas.getContext("2d").drawImage(v, 0, 0, canvas.width, canvas.height);
      canvas.toBlob(
        async (b) => {
          if (b) send(await b.arrayBuffer());
        },
        "image/jpeg",
        0.62,
      );
    },
    i === 1 ? 100 : 140,
  );
  return () => {
    clearInterval(timer);
    v.pause();
    v.srcObject = null;
  };
}
function relay() {
  const needed = targets().length;
  local.forEach((t, i) => {
    const old = encoders.get(i);
    if (old && (!needed || old.t !== t)) {
      old.stop();
      encoders.delete(i);
    }
    if (needed && t && !encoders.has(i))
      encoders.set(i, { t, stop: encode(t, i) });
  });
}
function fallback(id, p) {
  if (peers.get(id) !== p || p.relay || p.pc.connectionState === "connected")
    return;
  p.relay = true;
  relay();
  socket.emit("signal", { to: id, fallback: true });
  refresh();
}
export function relaying() {
  return targets().length > 0;
}
socket.on("frame", async ({ from, i, data }) => {
  const p = peers.get(from);
  if (!p?.relay) return;
  if (i === 1 || i === 2) {
    if (!p.canvas[i]) {
      const canvas = document.createElement("canvas");
      p.canvas[i] = canvas;
      p.alt[i] = canvas.captureStream(15).getVideoTracks()[0];
      refresh();
    }
    const canvas = p.canvas[i];
    const image = await createImageBitmap(
      new Blob([data], { type: "image/jpeg" }),
    ).catch(() => null);
    if (!image) return;
    if (canvas.width !== image.width || canvas.height !== image.height) {
      canvas.width = image.width;
      canvas.height = image.height;
    }
    canvas.getContext("2d").drawImage(image, 0, 0);
    image.close();
  } else {
    if (data.byteLength !== 4096) return;
    const a = audio();
    if (!p.out[i]) {
      p.out[i] = a.createMediaStreamDestination();
      p.alt[i] = p.out[i].stream.getAudioTracks()[0];
      refresh();
    }
    const samples = new Int16Array(data),
      buf = a.createBuffer(1, samples.length, 48000);
    buf.copyToChannel(
      Float32Array.from(samples, (s) => s / 32768),
      0,
    );
    const node = a.createBufferSource();
    node.buffer = buf;
    node.connect(p.out[i]);
    let start = p.next[i] || 0;
    if (start < a.currentTime || start > a.currentTime + 0.35)
      start = a.currentTime + 0.08;
    node.start(start);
    p.next[i] = start + buf.duration;
  }
});
