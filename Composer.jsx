import React, { useEffect, useRef, useState } from "react";
import { Mic, Square, Smile, Star, X } from "lucide-react";
const packs = {
  Rostos:
    "😀 😃 😄 😁 😆 😅 😂 🤣 😊 😇 🙂 🙃 😉 😌 😍 🥰 😘 😋 😜 🤪 🤩 😎 🥳 😢 😭 😡 😱 🥺 😴 🤔 🫠 🥹",
  Gestos: "👍 👎 👋 🙌 👏 🤝 ✌️ 🫶 🤞 👌 👉 🙏 💪 🤌 🫡",
  Corações: "❤️ 🧡 💛 💚 💙 💜 🖤 🤍 🩷 💔 💖 💕 💞 💘",
  Natureza: "🐶 🐱 🦊 🦁 🐼 🦋 🐥 🐙 🐳 🌱 🌷 🌻 🌸 🌙 🌎 🌈 ⭐ ☀️ 🔥 💧 ❄️",
  Atividades: "⚽ 🏀 🎮 🎲 🎧 🎤 🎸 🎬 🍿 🏆 🎉 ✨ 💡 🎯 🚀 🛸 🎁 🥇",
};
export function Extras({ attach, insert, locked }) {
  const recording = useRef(),
    mounted = useRef(true),
    [active, A] = useState(false),
    [open, O] = useState(false),
    [error, E] = useState(""),
    [category, C] = useState("Rostos"),
    [favorites, F] = useState(() =>
      JSON.parse(localStorage.favoriteEmoji || "[]"),
    );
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
  const items =
    category === "Favoritos"
      ? favorites
      : category === "Recentes"
        ? JSON.parse(localStorage.recentEmoji || "[]")
        : packs[category].split(" ");
  return (
    <>
      <button
        type="button"
        aria-label="Emojis da conversa"
        onClick={() => O(!open)}
      >
        <Smile />
      </button>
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
      {open && (
        <section className="emoji-panel">
          <button
            type="button"
            aria-label="Fechar emojis"
            onClick={() => O(false)}
          >
            <X />
          </button>
          <select value={category} onChange={(e) => C(e.target.value)}>
            {[...Object.keys(packs), "Favoritos", "Recentes"].map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
          {!items.length && <p>Nenhum emoji aqui ainda.</p>}
          <div>
            {items.map((x) => (
              <span key={x}>
                <button
                  type="button"
                  onClick={() => {
                    insert(x);
                    localStorage.recentEmoji = JSON.stringify(
                      [
                        x,
                        ...JSON.parse(localStorage.recentEmoji || "[]").filter(
                          (v) => v !== x,
                        ),
                      ].slice(0, 24),
                    );
                    O(false);
                  }}
                >
                  {x}
                </button>
                <button
                  type="button"
                  aria-label={"Favoritar " + x}
                  onClick={() => {
                    const next = favorites.includes(x)
                      ? favorites.filter((v) => v !== x)
                      : [x, ...favorites];
                    localStorage.favoriteEmoji = JSON.stringify(next);
                    F(next);
                  }}
                >
                  <Star fill={favorites.includes(x) ? "#ffc854" : "none"} />
                </button>
              </span>
            ))}
          </div>
        </section>
      )}
    </>
  );
}
export function Text({ body }) {
  return body
    .split(
      /(\x60{3}[\s\S]*?\x60{3}|\x60[^\x60]+\x60|\|\|.+?\|\||\*\*.+?\*\*|https?:\/\/[^\s<>]+|@[\p{L}0-9_]+)/gu,
    )
    .map((v, i) => {
      if (i % 2 === 0) return v;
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
