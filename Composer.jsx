import React, { useEffect, useRef, useState } from "react";
import { Mic, Square, Trash2 } from "lucide-react";
import { MediaPicker, EmojiText } from "./MediaPicker";
export function Extras({ attach, ...media }) {
  return (
    <>
      <MediaPicker {...media} />
      <VoiceNote attach={attach} locked={media.locked} />
    </>
  );
}
export function VoiceNote({ attach, locked }) {
  const current = useRef(null),
    [state, change] = useState("idle"),
    [seconds, tick] = useState(0),
    [error, warn] = useState("");
  function dispose(job) {
    if (!job) return;
    clearInterval(job.timer);
    if (job.recorder && job.recorder.state !== "inactive") job.recorder.stop();
    job.stream?.getTracks().forEach((t) => t.stop());
  }
  function cancel() {
    const job = current.current;
    current.current = null;
    dispose(job);
    change("idle");
    warn("");
  }
  useEffect(
    () => () => {
      const job = current.current;
      current.current = null;
      dispose(job);
    },
    [],
  );
  async function start() {
    if (current.current || locked) return;
    const job = (current.current = {});
    change("waiting");
    warn("");
    tick(0);
    try {
      const stream = (job.stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          deviceId: localStorage.audioinput || undefined,
          channelCount: 1,
          sampleRate: 48000,
          echoCancellation: localStorage.echo !== "false",
          noiseSuppression: localStorage.noise !== "false",
          autoGainControl: localStorage.gain !== "false",
        },
      }));
      if (current.current !== job) {
        dispose(job);
        return;
      }
      const type = [
        "audio/webm;codecs=opus",
        "audio/mp4",
        "audio/ogg;codecs=opus",
      ].find((t) => MediaRecorder.isTypeSupported(t));
      if (!type) throw Error();
      const recorder = (job.recorder = new MediaRecorder(stream, {
        mimeType: type,
        audioBitsPerSecond: 96000,
      }));
      const parts = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size) parts.push(e.data);
      };
      recorder.onerror = () => {
        if (current.current === job) {
          cancel();
          warn("A gravação foi interrompida.");
        }
      };
      recorder.onstop = () => {
        dispose(job);
        if (current.current !== job) return;
        current.current = null;
        change("idle");
        if (!parts.length) {
          warn("Grave por mais tempo e tente de novo.");
          return;
        }
        const mime = type.split(";")[0];
        attach(
          new File(parts, "voz-" + Date.now() + "." + mime.split("/")[1], {
            type: mime,
          }),
        );
      };
      recorder.start();
      const at = Date.now();
      change("recording");
      job.timer = setInterval(() => {
        const elapsed = Math.floor((Date.now() - at) / 1000);
        tick(elapsed);
        if (elapsed >= 120 && recorder.state === "recording") recorder.stop();
      }, 250);
    } catch {
      dispose(job);
      if (current.current === job) {
        current.current = null;
        change("idle");
        warn(
          "Microfone indisponível. Confira a permissão e o aparelho selecionado.",
        );
      }
    }
  }
  if (!window.MediaRecorder) return null;
  const active = state === "recording";
  return (
    <>
      <button
        type="button"
        aria-label={active ? "Parar gravação" : "Gravar mensagem de voz"}
        title={active ? "Parar gravação" : "Gravar mensagem de voz"}
        disabled={state === "waiting" || (!active && locked)}
        onClick={() => {
          if (active) {
            const r = current.current?.recorder;
            if (r?.state === "recording") r.stop();
          } else start();
        }}
      >
        {active ? <Square color="#ff708c" /> : <Mic />}
      </button>
      {state !== "idle" && (
        <div className="recording voice-note">
          <span>
            {active
              ? "Gravando " +
                Math.floor(seconds / 60) +
                ":" +
                String(seconds % 60).padStart(2, "0")
              : "Aguardando microfone…"}
          </span>
          <button
            type="button"
            aria-label="Descartar gravação"
            title="Descartar gravação"
            onClick={cancel}
          >
            <Trash2 />
          </button>
        </div>
      )}
      {error && (
        <button
          className="recording"
          type="button"
          role="alert"
          onClick={() => warn("")}
        >
          {error}
        </button>
      )}
    </>
  );
}
export function Text({ body, assets = [], bindings = [] }) {
  return body
    .split(
      /(\x60{3}[\s\S]*?\x60{3}|\x60[^\x60]+\x60|\|\|.+?\|\||\*\*.+?\*\*|https?:\/\/[^\s<>]+|@[\p{L}0-9_]+)/gu,
    )
    .map((v, i) => {
      if (i % 2 === 0) {
        if (!bindings.length) return <EmojiText key={i} text={v} />;
        return v.split(/(:[a-z0-9_]{2,28}:)/g).map((piece, n) => {
          const asset =
            n % 2 === 1 &&
            assets.find(
              (a) => bindings.includes(a.id) && piece === ":" + a.name + ":",
            );
          return asset ? (
            <img
              className={"inline-" + asset.kind}
              key={i + "-" + n}
              src={asset.data}
              alt={piece}
              title={piece}
            />
          ) : (
            <EmojiText key={i + "-" + n} text={piece} />
          );
        });
      }
      if (v.startsWith("**")) return <strong key={i}>{v.slice(2, -2)}</strong>;
      if (v.startsWith("||"))
        return (
          <button
            type="button"
            className="spoiler"
            key={i}
            onClick={(e) => e.currentTarget.classList.toggle("revealed")}
          >
            {v.slice(2, -2)}
          </button>
        );
      if (v.startsWith("http"))
        return (
          <a key={i} href={v} target="_blank" rel="noopener noreferrer">
            {v}
          </a>
        );
      if (v.startsWith("@")) return <mark key={i}>{v}</mark>;
      if (v.startsWith("\x60\x60\x60"))
        return <pre key={i}>{v.slice(3, -3)}</pre>;
      return <code key={i}>{v.slice(1, -1)}</code>;
    });
}
