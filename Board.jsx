import React, { useState, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import {
  X,
  Star,
  Headphones,
  Volume2,
  Upload,
  Trash2,
  Search,
  Square,
} from "lucide-react";
import sounds from "./sounds.json";
import { audioContext, quiet, effect, cueNames } from "./effects";
import "./board.css";

async function encode(file) {
  if (file.size > 4 * 1024 * 1024) throw Error();
  const input = await audioContext().decodeAudioData(await file.arrayBuffer());
  if (input.duration < 0.05 || input.duration > 4.05) throw Error();
  const offline = new OfflineAudioContext(
    1,
    Math.min(64000, Math.ceil(input.duration * 16000)),
    16000,
  );
  const source = offline.createBufferSource();
  source.buffer = input;
  source.connect(offline.destination);
  source.start();
  const data = (await offline.startRendering()).getChannelData(0);
  let raw = "";
  for (const n of data) {
    const v = Math.round(Math.min(1, Math.max(-1, n)) * 24000);
    raw += String.fromCharCode(v & 255, (v >> 8) & 255);
  }
  return btoa(raw);
}
function decode(ctx, pcm) {
  const bytes = Uint8Array.from(atob(pcm), (c) => c.charCodeAt(0)),
    view = new DataView(bytes.buffer);
  const buffer = ctx.createBuffer(1, bytes.length / 2, 16000),
    data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++)
    data[i] = view.getInt16(i * 2, true) / 32768;
  return buffer;
}
function useSetting(key, initial) {
  const [value, set] = useState(
    () => JSON.parse(localStorage.getItem(key) ?? "null") ?? initial,
  );
  return [
    value,
    (next) => {
      localStorage.setItem(key, JSON.stringify(next));
      set(next);
    },
  ];
}
export function Board({ socket, open, close, roomId, children }) {
  const [list, setList] = useState({ items: [], delay: 3 }),
    [tab, select] = useState("Sons"),
    [query, search] = useState(""),
    [filter, choose] = useState("Todos"),
    [notice, say] = useState(""),
    [draft, setDraft] = useState(null),
    [busy, setBusy] = useState(false);
  const [stars, favorite] = useSetting("boardStars", []),
    [mute, silence] = useSetting("boardMute", false),
    [volume, level] = useSetting("boardVolume", 45),
    [shortcuts, bind] = useSetting("boardKeys", {});
  const [enabled, enable] = useState(localStorage.fx !== "off"),
    [gain, setGain] = useState(localStorage.fxGain ?? 45);
  const modal = useRef(),
    input = useRef(),
    player = useRef(),
    generation = useRef(0),
    [playing, setPlaying] = useState("");
  const items = [...list.items, ...sounds];
  const request = (...args) => socket.timeout(6000).emitWithAck(...args);
  function stop() {
    generation.current++;
    player.current?.source?.stop();
    player.current = null;
    setPlaying("");
  }
  async function play(id, pcm, preview = false) {
    if (!preview && quiet()) return;
    stop();
    const serial = generation.current;
    player.current = { preview };
    try {
      const ctx = audioContext(),
        source = ctx.createBufferSource(),
        gain = ctx.createGain();
      if (sounds.some((a) => a.id === id)) {
        const res = await fetch("/sounds/" + id + ".mp3");
        if (!res.ok) throw Error();
        source.buffer = await ctx.decodeAudioData(await res.arrayBuffer());
      } else {
        const data = pcm || (await request("board:sample", id));
        if (!data) throw Error();
        source.buffer = decode(ctx, data);
      }
      if (serial !== generation.current) return;
      gain.gain.value = volume / 100;
      source.connect(gain);
      gain.connect(ctx.destination);
      source.onended = () => {
        if (generation.current === serial) {
          player.current = null;
          setPlaying("");
        }
      };
      player.current = { source, gain, preview };
      source.start();
      setPlaying(id);
    } catch {
      if (serial === generation.current)
        say("Não foi possível ouvir este som.");
    }
  }
  async function send(id) {
    stop();
    try {
      const r = await request("board:play", id);
      say(r.error || "Som enviado à sala.");
    } catch {
      say("Sem resposta da sala. Confira a conexão.");
    }
  }
  async function edit(v) {
    setBusy(true);
    try {
      const result = await request("board:edit", v);
      if (result.error) return say(result.error);
      if (v.op === "add") setDraft(null);
      effect("confirm");
      say("Alterações salvas.");
    } catch {
      say("Confira a conexão e tente de novo.");
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    let active = true;
    const refresh = () =>
      request("board:list")
        .then((r) => {
          if (active) setList(r);
        })
        .catch(() => {
          if (active) say("Não foi possível carregar os sons do servidor.");
        });
    refresh();
    socket.on("board:changed", refresh);
    socket.on("connect", refresh);
    return () => {
      active = false;
      socket.off("board:changed", refresh);
      socket.off("connect", refresh);
    };
  }, [socket, roomId, open]);
  useEffect(() => () => stop(), [socket, roomId]);
  useEffect(() => {
    if (!open && player.current?.preview) stop();
  }, [open]);
  useEffect(() => {
    function receive(id, sender) {
      if (sender === socket.id || !mute) play(id);
    }
    function key(e) {
      if (!open && document.querySelector("dialog[open],.visit")) return;
      if (e.defaultPrevented) return;
      if (
        e.repeat ||
        !e.altKey ||
        !e.shiftKey ||
        e.target.closest?.("input,textarea,select,[contenteditable=true]")
      )
        return;
      const item = items.find((a) => shortcuts[a.id] === e.code);
      if (item) {
        e.preventDefault();
        send(item.id);
      }
    }
    socket.on("board:played", receive);
    window.addEventListener("keydown", key);
    return () => {
      socket.off("board:played", receive);
      window.removeEventListener("keydown", key);
    };
  });
  useEffect(() => {
    if (open) {
      modal.current.showModal();
      say("");
    }
  }, [open]);
  if (!open) return null;
  const normalize = (s) =>
    s
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "");
  const shown = items.filter(
    (a) =>
      (filter === "Todos" ||
        (filter === "Favoritos"
          ? stars.includes(a.id)
          : a.category === filter)) &&
      normalize(a.name + " " + a.category).includes(normalize(query)),
  );
  const preview = (a) => (
    <button
      title={"Ouvir prévia de " + a.name}
      onClick={() => (playing === a.id ? stop() : play(a.id, a.pcm, true))}
    >
      {playing === a.id ? <Square /> : <Headphones />}
    </button>
  );
  return createPortal(
    <dialog
      className="board"
      aria-label="Resenha"
      ref={modal}
      onCancel={close}
      onKeyDown={(e) => {
        if (!e.altKey || !e.shiftKey) e.stopPropagation();
      }}
    >
      <header>
        <h2>Resenha</h2>
        <button aria-label="Fechar Resenha" onClick={close}>
          <X />
        </button>
      </header>
      <nav>
        {[
          "Sons",
          "Brincadeiras",
          "Preferências",
          ...(list.admin ? ["Gerenciar"] : []),
        ].map((name) => (
          <button
            key={name}
            aria-pressed={tab === name}
            onClick={() => {
              select(name);
              say("");
              stop();
            }}
          >
            {name}
          </button>
        ))}
      </nav>
      <section>
        {tab === "Sons" && (
          <>
            <div className="boardSearch">
              <Search />
              <input
                type="search"
                placeholder="Buscar som"
                aria-label="Buscar som"
                value={query}
                onChange={(e) => search(e.target.value)}
              />
              <select
                aria-label="Categoria"
                value={filter}
                onChange={(e) => choose(e.target.value)}
              >
                {[
                  ...new Set([
                    "Todos",
                    "Favoritos",
                    "Servidor",
                    ...items.map((a) => a.category),
                  ]),
                ].map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </div>
            <p>
              Use os fones para ouvir sozinho. Toque no nome para enviar à sala.
            </p>
            {shown.map((a) => (
              <div key={a.id} className="boardRow">
                <button
                  className="sendSound"
                  title={"Tocar na sala · " + a.name}
                  onClick={() => send(a.id)}
                >
                  <Volume2 />
                  <span>
                    {a.name}
                    <small>
                      {a.category}
                      {shortcuts[a.id] &&
                        " · Alt + Shift + " + shortcuts[a.id].slice(-1)}
                    </small>
                  </span>
                </button>
                {preview(a)}
                <button
                  aria-pressed={stars.includes(a.id)}
                  title={"Favoritar " + a.name}
                  onClick={() =>
                    favorite(
                      stars.includes(a.id)
                        ? stars.filter((id) => id !== a.id)
                        : [...stars, a.id],
                    )
                  }
                >
                  <Star fill={stars.includes(a.id) ? "currentColor" : "none"} />
                </button>
              </div>
            ))}
            {!shown.length && (
              <p>
                {filter === "Favoritos" && !stars.length
                  ? "Marque a estrela de um som para encontrá-lo aqui."
                  : "Nenhum som encontrado."}
              </p>
            )}
            <a href="/sounds/credits.txt" target="_blank" rel="noreferrer">
              Créditos das gravações
            </a>
          </>
        )}
        {tab === "Brincadeiras" && children}
        {tab === "Preferências" && (
          <>
            <label>
              Silenciar sons de outras pessoas
              <input
                type="checkbox"
                checked={mute}
                onChange={() => {
                  stop();
                  silence(!mute);
                }}
              />
            </label>
            <h3>Atalhos da Resenha</h3>
            <p>
              Use Alt + Shift e o número escolhido enquanto estiver na sala.
            </p>
            {items.map((a) => (
              <label key={a.id}>
                {a.name}
                <select
                  aria-label={"Atalho de " + a.name}
                  value={shortcuts[a.id] || ""}
                  onChange={(e) => {
                    const key = e.target.value;
                    bind({
                      ...Object.fromEntries(
                        Object.entries(shortcuts).filter(([, v]) => v !== key),
                      ),
                      [a.id]: key,
                    });
                  }}
                >
                  <option value="">Nenhum</option>
                  {Array.from({ length: 10 }, (_, i) => (
                    <option key={i} value={"Digit" + i}>
                      {i}
                    </option>
                  ))}
                </select>
              </label>
            ))}
            <h3>Áudio do aplicativo</h3>
            <label>
              Efeitos e avisos
              <input
                type="checkbox"
                checked={enabled}
                onChange={() => {
                  stop();
                  localStorage.fx = enabled ? "off" : "on";
                  enable(!enabled);
                }}
              />
            </label>
            <label>
              Volume dos avisos
              <input
                type="range"
                value={gain}
                onChange={(e) => {
                  localStorage.fxGain = e.target.value;
                  setGain(e.target.value);
                }}
              />
            </label>
            {Object.entries(cueNames).map(([key, label]) => (
              <label key={key}>
                {label}
                <input
                  type="checkbox"
                  disabled={!enabled}
                  defaultChecked={localStorage["cue." + key] !== "off"}
                  onChange={(e) => {
                    localStorage["cue." + key] = e.target.checked
                      ? "on"
                      : "off";
                    effect(key);
                  }}
                />
              </label>
            ))}
          </>
        )}
        {tab === "Gerenciar" && list.admin && (
          <>
            <form
              key={list.delay}
              onSubmit={(e) => {
                e.preventDefault();
                edit({
                  op: "delay",
                  delay: Number(e.target.elements.delay.value),
                });
              }}
            >
              <label>
                Intervalo por pessoa (s)
                <input
                  name="delay"
                  type="number"
                  min="1"
                  max="60"
                  required
                  defaultValue={list.delay}
                />
              </label>
              <button disabled={busy}>Salvar</button>
            </form>
            <h3>Sons deste servidor · {list.items.length}/20</h3>
            <p>
              Escolha um áudio de até 4 segundos e 4 MB que você tenha permissão
              para usar.
            </p>
            <input
              type="file"
              hidden
              ref={input}
              accept="audio/*"
              aria-label="Arquivo de áudio"
              onChange={async (e) => {
                const file = e.target.files[0];
                e.target.value = "";
                if (!file) return;
                setBusy(true);
                setDraft(null);
                say("Preparando áudio…");
                try {
                  const pcm = await encode(file);
                  setDraft({
                    name: file.name.replace(/\.[^.]+$/, "").slice(0, 32),
                    pcm,
                    id: "draft",
                  });
                  say("");
                } catch {
                  say("Confira o formato, a duração e o tamanho do áudio.");
                } finally {
                  setBusy(false);
                }
              }}
            />
            <button
              className="uploadSound"
              disabled={busy || list.items.length >= 20}
              onClick={() => input.current.click()}
            >
              <Upload />
              {draft ? "Trocar áudio" : "Escolher áudio"}
            </button>
            {draft && (
              <div className="boardRow">
                <input
                  maxLength={32}
                  aria-label="Nome do som"
                  value={draft.name}
                  onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                />
                {preview(draft)}
                <button
                  disabled={busy || !draft.name.trim()}
                  onClick={() => edit({ op: "add", ...draft })}
                >
                  Adicionar
                </button>
              </div>
            )}
            {list.items.map((a) => (
              <div key={a.id} className="boardRow">
                <span>{a.name}</span>
                {preview(a)}
                <button
                  title={"Remover " + a.name}
                  disabled={busy}
                  onClick={() => edit({ op: "remove", id: a.id })}
                >
                  <Trash2 />
                </button>
              </div>
            ))}
          </>
        )}
      </section>
      <footer>
        <div role="status">
          {notice || "Intervalo de " + list.delay + " s por pessoa"}
        </div>
        <label>
          <Volume2 /> Resenha
          <input
            aria-label="Volume da Resenha"
            type="range"
            value={volume}
            onChange={(e) => {
              level(+e.target.value);
              if (player.current?.gain)
                player.current.gain.gain.value = e.target.value / 100;
            }}
          />
          {volume}%
        </label>
      </footer>
    </dialog>,
    document.body,
  );
}
