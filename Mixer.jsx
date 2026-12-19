import React, { useEffect, useState, useRef } from "react";
import { socket, local } from "./call";
export function Devices({ change, toast }) {
  const [list, set] = useState([]);
  useEffect(() => {
    const load = () =>
      navigator.mediaDevices
        ?.enumerateDevices()
        .then(set)
        .catch(() => toast("Não foi possível listar os dispositivos."));
    load();
    navigator.mediaDevices?.addEventListener("devicechange", load);
    return () =>
      navigator.mediaDevices?.removeEventListener("devicechange", load);
  }, []);
  return (
    <div className="devices">
      {[
        ["audioinput", "Microfone", 0],
        ["audiooutput", "Saída", 2],
        ["videoinput", "Câmera", 1],
      ].map(([kind, label, index]) => (
        <label key={kind}>
          {label}
          <select
            disabled={index === 2 && !HTMLMediaElement.prototype.setSinkId}
            value={localStorage[kind] || ""}
            onChange={async (e) => {
              const old = localStorage[kind] || "",
                value = e.target.value;
              localStorage[kind] = value;
              try {
                if (index === 2)
                  await Promise.all(
                    [...document.querySelectorAll("audio")].map((a) =>
                      a.setSinkId(value),
                    ),
                  );
                else if (local[index]) await change(index);
              } catch {
                localStorage[kind] = old;
                toast("Dispositivo indisponível.");
              }
              set([...list]);
            }}
          >
            <option value="">Padrão do sistema</option>
            {list
              .filter((d) => d.kind === kind && d.deviceId)
              .map((d, i) => (
                <option key={d.deviceId} value={d.deviceId}>
                  {d.label || label + " " + (i + 1)}
                </option>
              ))}
          </select>
        </label>
      ))}
    </div>
  );
}
export function Volumes({ p, room }) {
  const [gain, set] = useState(() =>
    [0, 3].map((i) => Number(sessionStorage[p.id + i] ?? 100)),
  );
  const allowed = room.media?.artists?.includes(p.id);
  return (
    <div className="devices">
      {["Voz", "Tela"].map((v, i) => (
        <label key={i}>
          {v} · {gain[i]}%
          <input
            type="range"
            min={0}
            max={200}
            value={gain[i]}
            onChange={(e) => {
              const next = [...gain];
              next[i] = Number(e.target.value);
              set(next);
              sessionStorage[p.id + (i ? 3 : 0)] = next[i];
              window.dispatchEvent(new Event("levels"));
            }}
          />
        </label>
      ))}
      {room.media?.owner === socket.id && (
        <button
          type="button"
          className={allowed ? "selected" : ""}
          onClick={() => socket.emit("grantInk", p.id)}
        >
          {allowed ? "Revogar desenho" : "Permitir desenho no telão"}
        </button>
      )}
    </div>
  );
}
let mix;
export function Player({ t, muted, slot }) {
  const ref = useRef();
  useEffect(() => {
    if (!t) return;
    const el = ref.current,
      stream = new MediaStream([t]);
    // Chromium needs a media element consuming the incoming WebRTC track
    // to start decoding before the Web Audio mixer can read its samples.
    const input = new Audio();
    input.muted = true;
    input.srcObject = stream;
    let gain, src, dest;
    const sync = () => {
      const v = Number(sessionStorage[slot] ?? 100) / 100;
      if (gain) gain.gain.value = v;
      else el.volume = Math.min(1, v);
    };
    try {
      mix ??= new AudioContext({ sampleRate: 48000 });
      src = mix.createMediaStreamSource(stream);
      gain = mix.createGain();
      dest = mix.createMediaStreamDestination();
      src.connect(gain);
      gain.connect(dest);
      el.srcObject = dest.stream;
    } catch {
      el.srcObject = stream;
    }
    if (localStorage.audiooutput && el.setSinkId)
      el.setSinkId(localStorage.audiooutput).catch(() => {});
    const play = () => {
      input.play().catch(() => {});
      mix?.resume().catch(() => {});
      el.play().catch(() => {});
    };
    sync();
    play();
    window.addEventListener("levels", sync);
    window.addEventListener("click", play);
    return () => {
      window.removeEventListener("levels", sync);
      window.removeEventListener("click", play);
      input.srcObject = null;
      src?.disconnect();
      gain?.disconnect();
      dest?.stream.getTracks().forEach((t) => t.stop());
      el.srcObject = null;
    };
  }, [t, slot]);
  return <audio ref={ref} muted={muted} autoPlay />;
}
export async function thumbnail(file) {
  if (!file?.type.startsWith("image/") || file.size > 8e6) throw Error();
  const im = await createImageBitmap(file),
    c = document.createElement("canvas");
  c.width = c.height = 96;
  const size = Math.min(im.width, im.height);
  c.getContext("2d").drawImage(
    im,
    (im.width - size) / 2,
    (im.height - size) / 2,
    size,
    size,
    0,
    0,
    96,
    96,
  );
  im.close();
  return c.toDataURL("image/jpeg", 0.62);
}
export function startDesktopAudio(toast) {
  const bridge = window.orbitaDesktop;
  if (!bridge?.start) return;
  if (!window.orbitaIncluded) {
    bridge.start();
    return;
  }
  const c = new AudioContext({ sampleRate: 48000 }),
    dest = c.createMediaStreamDestination(),
    track = dest.stream.getAudioTracks()[0],
    times = new Map();
  c.resume();
  const remove = bridge.pcm(
    (id, bytes) => {
      const data = new Int16Array(new Uint8Array(bytes).buffer);
      const buf = c.createBuffer(1, data.length, 48000);
      buf.copyToChannel(
        Float32Array.from(data, (n) => n / 32768),
        0,
      );
      const s = c.createBufferSource();
      s.buffer = buf;
      s.connect(dest);
      let start = times.get(id) || 0;
      if (start < c.currentTime || start > c.currentTime + 0.3)
        start = c.currentTime + 0.075;
      s.start(start);
      times.set(id, start + buf.duration);
    },
    (name) => toast("Sem captura de áudio de " + name),
  );
  track.dispose = () => {
    remove();
    c.close();
  };
  bridge.start();
  return track;
}
