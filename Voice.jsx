import React, { useEffect, useRef, useState } from "react";
import { track, local } from "./call";
let context,
  uses = 0;
function monitor(t, report) {
  const c = (context ??= new AudioContext());
  const node = c.createMediaStreamSource(new MediaStream([t])),
    meter = c.createAnalyser();
  meter.fftSize = 1024;
  node.connect(meter);
  uses++;
  const data = new Float32Array(meter.fftSize);
  let noise = 0.004,
    level = 0,
    until = 0;
  function unlock() {
    if (c.state === "suspended") c.resume().catch(() => {});
  }
  window.addEventListener("pointerdown", unlock);
  unlock();
  const timer = setInterval(() => {
    meter.getFloatTimeDomainData(data);
    let power = 0;
    for (const sample of data) power += sample * sample;
    const rms = Math.sqrt(power / data.length);
    level = 0.55 * level + 0.45 * rms;
    const threshold = Math.max(
      0.003,
      noise * 2.8,
      Number(localStorage.voiceGate || 12) / 1000,
    );
    if (level < threshold) noise = 0.97 * noise + 0.03 * Math.min(rms, 0.025);
    if (level > threshold) until = performance.now() + 260;
    report(performance.now() < until, level);
  }, 65);
  return () => {
    clearInterval(timer);
    window.removeEventListener("pointerdown", unlock);
    node.disconnect();
    meter.disconnect();
    if (!--uses) {
      c.close().catch(() => {});
      context = null;
    }
  };
}
export function Speaker({ p, children }) {
  const ref = useRef(),
    t = p?.mic && track(p.id, 0);
  useEffect(() => {
    const el = ref.current;
    if (!t || !window.AudioContext) return;
    const stop = monitor(t, (on) =>
      el.parentElement?.classList.toggle("talking", on),
    );
    const parent = el.parentElement;
    return () => {
      stop();
      parent?.classList.remove("talking");
    };
  }, [t]);
  return (
    <>
      <span ref={ref} hidden />
      {children}
    </>
  );
}
export function VoiceSettings({ toast }) {
  const [test, T] = useState(false),
    [level, L] = useState(0);
  useEffect(() => {
    if (!test) return;
    let closed = false,
      stop,
      stream;
    navigator.mediaDevices
      .getUserMedia({
        audio: { deviceId: localStorage.audioinput || undefined },
      })
      .then((s) => {
        if (closed) {
          s.getTracks().forEach((t) => t.stop());
          return;
        }
        stream = s;
        stop = monitor(s.getAudioTracks()[0], (_, v) => L(Math.min(1, v * 6)));
      })
      .catch(() => {
        if (!closed) {
          toast("Não foi possível testar o microfone.");
          T(false);
        }
      });
    return () => {
      closed = true;
      stop?.();
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [test]);
  return (
    <div className="devices">
      <label>
        Limiar do indicador de fala
        <input
          type="range"
          min="3"
          max="80"
          defaultValue={localStorage.voiceGate || 12}
          onChange={(e) => (localStorage.voiceGate = e.target.value)}
        />
      </label>
      <button type="button" onClick={() => T(!test)}>
        {test ? "Encerrar teste" : "Testar microfone"}
      </button>
      {test && <meter min="0" max="1" value={level} />}
      {[
        "Cancelamento de eco",
        "Ganho automático",
        "Silenciar notificações",
      ].map((name, i) => {
        const key = ["echo", "gain", "silent"][i];
        return (
          <label key={key}>
            <input
              type="checkbox"
              defaultChecked={
                (localStorage[key] ?? (i < 2 ? "true" : "false")) === "true"
              }
              onChange={(e) => {
                localStorage[key] = e.target.checked;
                const mic = local[0];
                if (i < 2 && mic)
                  mic
                    .applyConstraints({
                      ...mic.getConstraints(),
                      [i ? "autoGainControl" : "echoCancellation"]:
                        e.target.checked,
                    })
                    .catch(() =>
                      toast("Para aplicar o ajuste, religue o microfone."),
                    );
              }}
            />
            {name}
          </label>
        );
      })}
      {window.orbitaDesktop && (
        <button
          type="button"
          onClick={() => {
            window.orbitaDesktop.forgetMedia();
            toast("O acesso será solicitado no próximo uso.");
          }}
        >
          Esquecer permissões de mídia
        </button>
      )}
    </div>
  );
}
