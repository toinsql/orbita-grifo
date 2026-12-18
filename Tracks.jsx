import React, { useRef, useState, useEffect } from "react";
import { origin } from "./clients";
import { socket } from "./call";
import { Search, Plus, FileAudio } from "lucide-react";
export const duration = (n) =>
  Math.floor(n / 60) + ":" + String(Math.floor(n % 60)).padStart(2, "0");
export function SearchMusic({ send, done }) {
  const [q, Q] = useState(""),
    [result, R] = useState(),
    [busy, B] = useState(false);
  const id = useRef(),
    pick = useRef(),
    timerStart = useRef();
  async function upload(file) {
    if (!file) return;
    B(true);
    R(null);
    try {
      if (file.size > 12 * 1024 * 1024)
        throw Error("Escolha um MP3 de até 12 MB.");
      const audio = new Audio(),
        url = URL.createObjectURL(file);
      let seconds;
      try {
        seconds = await new Promise((resolve, reject) => {
          audio.onloadedmetadata = () => resolve(audio.duration);
          audio.onerror = () =>
            reject(Error("Este arquivo não é um MP3 reproduzível."));
          audio.src = url;
        });
      } finally {
        URL.revokeObjectURL(url);
      }
      const ticket = await socket.timeout(5000).emitWithAck("audio:ticket");
      if (!ticket) throw Error("Aguarde e tente novamente.");
      const r = await fetch(origin + "/api/audio/" + ticket, {
        method: "PUT",
        body: file,
        signal: AbortSignal.timeout(60000),
      });
      if (!r.ok)
        throw Error(
          "O servidor não aceitou este MP3. Confira o limite de 12 MB.",
        );
      send("file", {
        id: (await r.json()).id,
        duration: seconds,
        title: file.name.replace(/\.mp3$/i, ""),
      });
      done();
    } catch (e) {
      R({ error: e.message });
    } finally {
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
      }, 19000);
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
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!q.trim()) return;
          B(true);
          R(null);
          id.current = crypto.randomUUID();
          timerStart.current();
          socket.emit("music:search", { id: id.current, query: q.trim() });
        }}
      >
        <input
          type="search"
          required
          maxLength={500}
          value={q}
          onChange={(e) => Q(e.target.value)}
          placeholder="Nome, artista ou link de música"
        />
        <button disabled={busy || !q.trim()} className="deck-add">
          <Search />
          {busy ? "Buscando…" : "Buscar versões"}
        </button>
      </form>
      <input
        hidden
        type="file"
        accept=".mp3,audio/mpeg"
        ref={pick}
        onChange={(e) => {
          upload(e.target.files[0]);
          e.target.value = "";
        }}
      />
      <button disabled={busy} onClick={() => pick.current.click()}>
        <FileAudio />
        Enviar MP3 · até 12 MB
      </button>
      {/^https:.*\.mp3([?#]|$)/i.test(q) && (
        <button onClick={direct} disabled={busy}>
          Importar MP3 do link
        </button>
      )}
      <small>Envie apenas áudio autorizado. O MP3 é temporário.</small>
      <p>
        Links do YouTube, SoundCloud e Spotify identificam a música. Escolha uma
        versão do Audius para ouvir na sala. Pode ser outro artista ou remix.
      </p>
      {result?.error && <p role="alert">{result.error}</p>}
      {result?.items && (
        <>
          <b>{result.title}</b>
          {!result.items.length && (
            <p>Sem versões disponíveis. Tente outro título.</p>
          )}
          {result.items.map((x) => (
            <div className="deck-row" key={x.source}>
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
                  {x.artist} · {duration(x.duration)} · Audius
                </small>
              </div>
              <button
                title={"Adicionar " + x.title}
                onClick={() => {
                  send("select", { source: x.source });
                  done();
                }}
              >
                <Plus />
                Adicionar
              </button>
            </div>
          ))}
        </>
      )}
    </>
  );
}
export function Track({ d, send, toast }) {
  const ref = useRef(),
    [blocked, B] = useState(false),
    [progress, P] = useState(0);
  const item = d.queue[0],
    src =
      item.provider === "MP3"
        ? origin + "/api/audio/" + item.source
        : "https://api.audius.co/v1/tracks/" +
          item.source +
          "/stream?app_name=ConcordSky";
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
        onError={() => toast("Esta faixa não carregou. Tente outra versão.")}
      />
      <div>
        <span>{item.artist}</span>
        <small>
          {duration(progress)} / {duration(item.duration)}
        </small>
      </div>
      <progress max={item.duration} value={progress} />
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
