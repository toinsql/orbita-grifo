import React, { useEffect, useRef, useState } from "react";
import { Mic, Square } from "lucide-react";
import { MediaPicker, EmojiText } from "./MediaPicker";
export function Extras({ attach, ...media }) {
  const { locked } = media;
  const recording = useRef(),
    mounted = useRef(true),
    [active, A] = useState(false),
    [error, E] = useState("");
  useEffect(
    () => () => {
      mounted.current = false;
      recording.current?.stop();
      recording.current?.stream.getTracks().forEach((t) => t.stop());
    },
    [],
  );
  async function voice() {
    E("");
    if (recording.current) {
      recording.current.stop();
      return;
    }
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { deviceId: localStorage.audioinput || undefined },
      });
      if (!mounted.current || recording.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      const r = (recording.current = new MediaRecorder(stream)),
        parts = [];
      const timer = setTimeout(() => {
        if (r.state !== "inactive") r.stop();
      }, 120000);
      r.ondataavailable = (e) => parts.push(e.data);
      r.onstop = () => {
        clearTimeout(timer);
        stream.getTracks().forEach((t) => t.stop());
        recording.current = null;
        if (!mounted.current) return;
        A(false);
        const type = r.mimeType.split(";")[0];
        attach(
          new File(parts, "voz-" + Date.now() + "." + type.split("/")[1], {
            type,
          }),
        );
      };
      r.start();
      A(true);
    } catch {
      stream?.getTracks().forEach((t) => t.stop());
      recording.current = null;
      E("Microfone indisponível. Verifique a permissão.");
    }
  }
  return (
    <>
      <MediaPicker {...media} />
      {window.MediaRecorder && (
        <button
          type="button"
          disabled={locked}
          aria-label={active ? "Parar gravação" : "Gravar mensagem de voz"}
          onClick={voice}
        >
          {active ? <Square color="#ff708c" /> : <Mic />}
        </button>
      )}
      {(error || active) && (
        <button
          type="button"
          className="recording"
          onClick={active ? voice : () => E("")}
        >
          {error || "Gravando · Toque para parar"}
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
