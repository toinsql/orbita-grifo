import React, { useRef, useState, useEffect } from "react";
import { origin, musicLocal } from "./clients";
import { socket } from "./call";
import { Search, Plus, FileAudio, Heart, History } from "lucide-react";
export const duration = (n) =>
  Math.floor(n / 60) + ":" + String(Math.floor(n % 60)).padStart(2, "0");
function stored(key) {
  try {
    const rows = JSON.parse(localStorage.getItem(key));
    return Array.isArray(rows)
      ? rows
          .filter(
            (x) =>
              x &&
              typeof x.title === "string" &&
              typeof x.artist === "string" &&
              /^[a-zA-Z0-9_-]{11}$/.test(x.source),
          )
          .slice(0, 50)
      : [];
  } catch {
    return [];
  }
}
function saveSong(key, x, remove = false) {
  const next = stored(key).filter((row) => row.source !== x.source);
  if (!remove)
    next.unshift({ title: x.title, artist: x.artist, source: x.source });
  try {
    localStorage.setItem(key, JSON.stringify(next.slice(0, 50)));
  } catch {}
  return next.slice(0, 50);
}
export function SearchMusic({ send, done, me }) {
  const savedKey = "orbit:songs:" + me,
    recentKey = "orbit:history:" + me;
  const [saved, save] = useState(() => stored(savedKey)),
    [recent, setRecent] = useState(() => stored(recentKey));
  const [library, setLibrary] = useState("");
  const form = useRef();
  function favorite(x) {
    return saved.some((row) => row.source === x.source);
  }
  function toggleFavorite(x) {
    save(saveSong(savedKey, x, favorite(x)));
  }
  function reopen(x) {
    setLibrary("");
    Q("https://music.youtube.com/watch?v=" + x.source);
    requestAnimationFrame(() => form.current?.requestSubmit());
  }
  const [q, Q] = useState(""),
    [result, R] = useState(),
    [busy, B] = useState(false),
    [stage, setStage] = useState("");
  const id = useRef(),
    pick = useRef(),
    timerStart = useRef();
  function audioError(status) {
    const message =
      status === 413
        ? "A faixa ultrapassa o limite de 12 MB."
        : status === 415
          ? "Esta versão não tem áudio M4A disponível. Escolha outra versão."
          : "Não foi possível abrir o áudio. Tente novamente ou escolha outra versão.";
    return Object.assign(Error(message), { status });
  }
  async function localRequest(request) {
    if (window.orbitaDesktop?.music) {
      const { status, data, result } =
        await window.orbitaDesktop.music(request);
      if (status) throw audioError(status);
      return result
        ? Response.json(result)
        : new Response(data, { headers: { "Content-Type": "audio/mp4" } });
    }
    const response = await fetch("/local/music", {
      method: "POST",
      body: JSON.stringify(request),
      headers: { "Content-Type": "application/json" },
      signal: AbortSignal.timeout(65000),
    });
    if (!response.ok) throw audioError(response.status);
    return response;
  }
  async function choose(x) {
    if (!musicLocal) {
      send("select", { source: x.source });
      saveSong(recentKey, x);
      done();
      return;
    }
    const roomSocket = socket.id;
    R((previous) => ({ ...previous, error: null }));
    setStage("Preparando áudio…");
    B(true);
    try {
      const response = await localRequest({ id: x.source }).catch(
        async (error) => {
          if (![502, 503, 504].includes(error.status)) throw error;
          setStage("Tentando novamente…");
          await new Promise((resolve) => setTimeout(resolve, 1200));
          if (roomSocket !== socket.id || !pick.current || !socket.connected)
            throw Error("A chamada mudou. Escolha a faixa de novo.");
          return localRequest({ id: x.source });
        },
      );
      const blob = await response.blob();
      if (roomSocket !== socket.id || !pick.current || !socket.connected)
        throw Error("A chamada mudou. Escolha a faixa de novo.");
      await upload(
        new File([blob], x.title + ".m4a", { type: "audio/mp4" }),
        x.artist,
        x,
      );
    } catch (e) {
      R((previous) => ({ ...previous, error: e.message }));
    } finally {
      B(false);
      setStage("");
    }
  }
  async function upload(file, artist, entry) {
    if (!file) return;
    const sender = socket.id;
    setStage("Enviando áudio…");
    B(true);
    if (!entry) R(null);
    try {
      if (file.size > 12 * 1024 * 1024)
        throw Error("Escolha um MP3 ou M4A de até 12 MB.");
      const audio = new Audio(),
        url = URL.createObjectURL(file);
      let seconds;
      try {
        seconds = await new Promise((resolve, reject) => {
          audio.onloadedmetadata = () => resolve(audio.duration);
          audio.onerror = () =>
            reject(Error("Não foi possível reproduzir o áudio."));
          audio.src = url;
        });
      } finally {
        URL.revokeObjectURL(url);
      }
      if (!pick.current || !socket.connected || sender !== socket.id)
        throw Error("Chamada encerrada.");
      const ticket = await socket.timeout(5000).emitWithAck("audio:ticket");
      if (!ticket) throw Error("Aguarde e tente novamente.");
      const r = await fetch(origin + "/api/audio/" + ticket, {
        method: "PUT",
        body: file,
        signal: AbortSignal.timeout(60000),
      });
      if (!r.ok)
        throw Error(
          "O servidor não aceitou este áudio. Confira o limite de 12 MB.",
        );
      if (!pick.current || !socket.connected || sender !== socket.id)
        throw Error("Chamada encerrada.");
      send("file", {
        id: (await r.json()).id,
        duration: seconds,
        artist,
        title: file.name.replace(/\.(mp3|m4a)$/i, ""),
      });
      if (entry) saveSong(recentKey, entry);
      done();
    } catch (e) {
      R((previous) => ({ ...previous, error: e.message }));
    } finally {
      setStage("");
      B(false);
    }
  }
  async function direct() {
    try {
      const url = new URL(q);
      if (url.protocol !== "https:") throw Error();
      B(true);
      const response = await fetch(url, {
        credentials: "omit",
        referrerPolicy: "no-referrer",
        signal: AbortSignal.timeout(25000),
      });
      if (!response.ok) throw Error();
      const reader = response.body.getReader(),
        parts = [];
      let total = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        total += value.length;
        if (total > 12 * 1024 * 1024) {
          reader.cancel();
          throw Error();
        }
        parts.push(value);
      }
      await upload(
        new File(parts, [url.pathname.split("/").pop()], {
          type: "audio/mpeg",
        }),
      );
    } catch {
      R({
        error:
          "Este link não permite importação. Escolha um MP3 local de até 12 MB.",
      });
    } finally {
      B(false);
    }
  }
  useEffect(() => {
    let timer;
    const receive = (r) => {
      if (r.id === id.current) {
        clearTimeout(timer);
        R(r);
        B(false);
      }
    };
    const start = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        B(false);
        R({ error: "Busca demorou demais. Tente pelo nome." });
      }, 31000);
    };
    socket.on("music:results", receive);
    timerStart.current = start;
    return () => {
      clearTimeout(timer);
      socket.off("music:results", receive);
    };
  }, []);
  return (
    <>
      {musicLocal && (
        <small className="local-media-help">
          Áudio local · Ao adicionar, você envia a faixa temporariamente para a
          sala. Use apenas áudio autorizado de até 12 MB.
        </small>
      )}
      {(saved.length > 0 || recent.length > 0) && (
        <div className="song-library">
          <div className="deck-tabs">
            <button
              disabled={busy}
              aria-pressed={library === "saved"}
              onClick={() => setLibrary(library === "saved" ? "" : "saved")}
            >
              <Heart />
              Favoritas
            </button>
            <button
              disabled={busy}
              aria-pressed={library === "recent"}
              onClick={() => setLibrary(library === "recent" ? "" : "recent")}
            >
              <History />
              Recentes
            </button>
          </div>
          {library && (
            <div className="song-saved">
              {(library === "saved" ? saved : recent).map((x) => (
                <div key={x.source}>
                  <button disabled={busy} onClick={() => reopen(x)}>
                    <b>{x.title}</b>
                    <small>{x.artist}</small>
                  </button>
                  <button
                    aria-label={
                      favorite(x) ? "Remover dos favoritos" : "Favoritar música"
                    }
                    aria-pressed={favorite(x)}
                    onClick={() => toggleFavorite(x)}
                  >
                    <Heart />
                  </button>
                </div>
              ))}
              {library === "recent" && (
                <button
                  onClick={() => {
                    localStorage.removeItem(recentKey);
                    setRecent([]);
                    setLibrary("");
                  }}
                >
                  Limpar histórico
                </button>
              )}
              {library === "saved" && !saved.length && (
                <small>Use o coração para guardar uma faixa.</small>
              )}
            </div>
          )}
        </div>
      )}
      <form
        ref={form}
        onSubmit={(e) => {
          e.preventDefault();
          if (!q.trim() || busy) return;
          if (/^https:\/\/[^\s]+\.mp3(?:[?#].*)?$/i.test(q.trim())) {
            direct();
            return;
          }
          if (/spotify\.com|spotify:|spotify\.link/i.test(q)) {
            R({
              error:
                "O Spotify não está disponível. Pesquise pelo título ou link do YouTube Music.",
            });
            return;
          }
          B(true);
          R(null);
          id.current = crypto.randomUUID();
          if (musicLocal) {
            const key = id.current;
            localRequest({ query: q.trim() })
              .then((r) => r.json())
              .then((r) => {
                if (id.current === key) R(r);
              })
              .catch((e) => {
                if (id.current === key) R({ error: e.message });
              })
              .finally(() => {
                if (id.current === key) B(false);
              });
            return;
          }
          timerStart.current();
          socket.emit("music:search", { id: id.current, query: q.trim() });
        }}
      >
        <input
          id="music-links"
          aria-label="Buscar música"
          disabled={busy}
          type="search"
          required
          maxLength={500}
          value={q}
          onChange={(e) => {
            Q(e.target.value);
            R(null);
            id.current = null;
            B(false);
          }}
          placeholder="Música, artista ou link do YouTube Music"
        />
        <button disabled={busy || !q.trim()} className="deck-add">
          <Search />
          {busy
            ? stage || "Buscando…"
            : /\.mp3(?:[?#]|$)/i.test(q.trim())
              ? "Adicionar MP3"
              : "Buscar músicas"}
        </button>
      </form>
      {result?.error && <p role="alert">{result.error}</p>}
      {!result?.items && (
        <p>
          Busque por música ou artista. Cole o link de uma faixa ou playlist do
          YouTube Music ou YouTube.
        </p>
      )}
      {result?.items && (
        <>
          <b>{result.title}</b>
          {!result.items.length && (
            <p>Sem versões disponíveis. Tente outro título.</p>
          )}
          {result.items.map((x) => (
            <div className="deck-row song-option" key={x.source}>
              {x.cover && (
                <img
                  alt=""
                  width="42"
                  height="42"
                  loading="lazy"
                  referrerPolicy="no-referrer"
                  src={x.cover}
                />
              )}
              <div>
                <b title={x.title}>{x.title}</b>
                <small>
                  {x.artist} · {duration(x.duration)}
                </small>
                <small>
                  {x.provider}
                  {x.version ? " · " + x.version : ""}
                </small>
              </div>
              <button
                aria-pressed={favorite(x)}
                aria-label={
                  favorite(x) ? "Remover dos favoritos" : "Favoritar música"
                }
                onClick={() => toggleFavorite(x)}
              >
                <Heart />
              </button>
              <button
                aria-label={"Adicionar " + x.title}
                title={"Adicionar " + x.title}
                disabled={busy}
                onClick={() => choose(x)}
              >
                <Plus />
                <span>Adicionar</span>
              </button>
            </div>
          ))}
        </>
      )}
      <input
        hidden
        type="file"
        accept=".mp3,.m4a,audio/mpeg,audio/mp4"
        ref={pick}
        onChange={(e) => {
          upload(e.target.files[0]);
          e.target.value = "";
        }}
      />
      <button disabled={busy} onClick={() => pick.current.click()}>
        <FileAudio />
        Enviar MP3 ou M4A · até 12 MB
      </button>
      <small>Envie apenas áudio autorizado. O arquivo é temporário.</small>
    </>
  );
}
export function Track({ d, send, toast }) {
  const ref = useRef(),
    [blocked, B] = useState(false),
    [progress, P] = useState(0),
    [drag, seek] = useState(null),
    [error, fail] = useState(false);
  const item = d.queue[0],
    src =
      item.provider === "YouTube Music"
        ? origin + "/api/song/" + d.token
        : item.provider === "MP3"
          ? origin + "/api/audio/" + item.source
          : "https://api.audius.co/v1/tracks/" +
            item.source +
            "/stream?app_name=Orbit";
  function align() {
    const el = ref.current;
    if (!el) return;
    el.volume = Number(localStorage.skyVolume || 65) / 100;
    const position =
      d.time + (d.playing ? Math.max(0, Date.now() - d.stamp) / 1000 : 0);
    if (el.readyState && Math.abs(position - el.currentTime) > 1.2)
      el.currentTime = Math.min(position, el.duration || position);
    if (d.playing)
      el.play()
        .then(() => B(false))
        .catch((e) => {
          if (e.name === "NotAllowedError") B(true);
        });
    else el.pause();
  }
  useEffect(() => {
    align();
  }, [d.stamp]);
  return (
    <div className="track-wave">
      <audio
        ref={ref}
        src={src}
        onLoadedMetadata={align}
        onTimeUpdate={(e) => P(e.target.currentTime)}
        onEnded={() => send("end")}
        onError={() => fail(true)}
        onPlaying={() => fail(false)}
      />
      <div>
        <span>{item.artist}</span>
        <small>
          {duration(progress)} / {duration(item.duration)}
        </small>
      </div>
      <input
        aria-label="Posição da música"
        type="range"
        step="1"
        min="0"
        max={item.duration}
        value={drag ?? progress}
        onChange={(e) => seek(e.target.valueAsNumber)}
        onPointerUp={(e) => {
          send("seek", { value: e.currentTarget.valueAsNumber });
          seek(null);
        }}
        onKeyUp={(e) => {
          send("seek", { value: e.currentTarget.valueAsNumber });
          seek(null);
        }}
        onPointerCancel={() => seek(null)}
      />
      {error && (
        <div role="alert">
          Faixa indisponível.
          <button
            onClick={() => {
              ref.current.load();
              align();
            }}
          >
            Tentar novamente
          </button>
        </div>
      )}
      {blocked && (
        <button className="deck-add" onClick={align}>
          Ativar áudio neste aparelho
        </button>
      )}
      <label>
        Volume local
        <input
          aria-label="Volume da música"
          type="range"
          min="0"
          max="100"
          defaultValue={localStorage.skyVolume || 65}
          onChange={(e) => {
            localStorage.skyVolume = e.target.value;
            ref.current.volume = e.target.value / 100;
          }}
        />
      </label>
    </div>
  );
}
