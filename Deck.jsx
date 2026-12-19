import { ask } from "./Portal";
import { SearchMusic, Track, duration } from "./Tracks";
import React, { useState, useEffect, useRef } from "react";
import {
  Music2,
  Clapperboard,
  Shuffle,
  SkipForward,
  Play,
  Pause,
  Repeat,
  Plus,
  Trash2,
  X,
  ChevronUp,
  ListStart,
  ArrowUp,
  ArrowDown,
  Save,
  RotateCcw,
  Minimize2,
  Maximize2,
  Headphones,
  VolumeX,
  ListMusic,
  Square,
} from "lucide-react";
import { socket } from "./call";
import { effect } from "./effects";
import script from "./phone/assets/players.js?raw";
import "./deck.css";

export function useDeck(room) {
  const [data, set] = useState(null),
    [open, show] = useState(false);
  const prev = useRef(null);
  useEffect(() => {
    const listen = (d, lists) => {
      if (d.token && d.token !== prev.current) effect("bot");
      prev.current = d.token;
      set({ ...d, lists });
    };
    socket.on("deck", listen);
    return () => socket.off("deck", listen);
  }, []);
  useEffect(() => {
    show(false);
    if (!room) set(null);
  }, [room?.id]);
  return { d: data?.room === room?.id ? data : null, open, show };
}
function Control({ label, children, ...rest }) {
  return (
    <button type="button" aria-label={label} title={label} {...rest}>
      {children}
    </button>
  );
}
function VideoControls({ d, send, me, toast }) {
  const current = d.queue[0],
    owner = me === current.owner,
    locked = current.exclusive && !owner;
  const [now, clock] = useState(Date.now()),
    [drag, seek] = useState(null);
  useEffect(() => {
    if (!d.playing || current.live) return;
    const timer = setInterval(() => clock(Date.now()), 500);
    return () => clearInterval(timer);
  }, [d.playing, current.live]);
  const pos =
    d.time + (d.playing ? (Math.max(0, now - d.stamp) * d.rate) / 1000 : 0);
  return (
    <div className="sky-video">
      {current.live ? (
        <b>● AO VIVO</b>
      ) : (
        <>
          {d.duration > 0 && (
            <div className="scrub">
              <small>{duration(drag ?? pos)}</small>
              <input
                type="range"
                aria-label="Posição do vídeo"
                min="0"
                max={d.duration}
                step="1"
                value={drag ?? Math.min(pos, d.duration)}
                disabled={locked}
                onChange={(e) => seek(Number(e.target.value))}
                onPointerUp={(e) => {
                  send("seek", { value: Number(e.target.value) });
                  seek(null);
                }}
                onPointerCancel={() => seek(null)}
                onKeyUp={(e) => {
                  send("seek", { value: Number(e.target.value) });
                  seek(null);
                }}
              />
              <small>{duration(d.duration)}</small>
            </div>
          )}
          <div className="deck-actions">
            <Control
              label="Voltar 10 segundos"
              disabled={locked}
              onClick={() => send("jump", { value: -10 })}
            >
              ↶ 10s
            </Control>
            <Control
              label="Avançar 10 segundos"
              disabled={locked}
              onClick={() => send("jump", { value: 10 })}
            >
              10s ↷
            </Control>
            {d.rates?.length > 1 && (
              <select
                aria-label="Velocidade"
                disabled={locked}
                value={d.rate}
                onChange={(e) =>
                  send("rate", { value: Number(e.target.value) })
                }
              >
                {d.rates.map((n) => (
                  <option key={n} value={n}>
                    {n}×
                  </option>
                ))}
              </select>
            )}
          </div>
        </>
      )}
      <div className="deck-actions">
        {owner ? (
          <select
            aria-label="Quem controla o vídeo"
            value={current.exclusive ? "me" : "all"}
            onChange={(e) =>
              send("access", { exclusive: e.target.value === "me" })
            }
          >
            <option value="all">Todos na sala</option>
            <option value="me">Só eu</option>
          </select>
        ) : (
          <small>
            {locked ? "Controle de " + current.by : "Todos podem controlar"}
          </small>
        )}
        <Control
          label="Como mudar a qualidade"
          onClick={() =>
            toast(
              "No vídeo, abra ⚙ e escolha Qualidade. A resolução é individual.",
            )
          }
        >
          ⚙ Qualidade
        </Control>
      </div>
    </div>
  );
}

function Frame({ d, send, toast, notice }) {
  const ref = useRef(),
    current = useRef(d);
  current.current = d;
  const sync = () => {
    const { stamp, playing, time, rate, queue } = current.current;
    ref.current?.contentWindow?.postMessage(
      { stamp, playing, time, rate, live: queue[0].live },
      "*",
    );
  };
  const [html] = useState(() => {
    const { provider, source, url, live } = d.queue[0];
    const json = JSON.stringify({ provider, source, url, live }).replaceAll(
      "<",
      "\\u003c",
    );
    return (
      '<!doctype html><meta name="referrer" content="strict-origin-when-cross-origin"><style>body,html,#provider,iframe{border:0;margin:0;width:100%;height:100%;overflow:hidden;background:#121219}</style><div id="provider"></div><script>' +
      script +
      ";const apply=createDeckPlayer(" +
      json +
      "," +
      JSON.stringify(location.origin) +
      ',event=>parent.postMessage({skyEvent:event},"*"));window.addEventListener("message",e=>{if(e.source===parent)apply(e.data)});parent.postMessage({skyEvent:"ready"},"*")<\/script>'
    );
  });
  useEffect(() => {
    const handle = (e) => {
      if (e.source !== ref.current?.contentWindow) return;
      const info = e.data?.skyEvent;
      if (info && typeof info === "object") {
        send("info", {
          title: info.title,
          artist: info.artist,
          live: info.live,
          duration: info.duration,
          rates: info.rates,
        });
        return;
      }
      switch (info) {
        case "ready":
          sync();
          break;
        case "end":
          send("end");
          break;
        case "playing":
          notice("");
          break;
        case "restricted":
          notice(
            "O canal não permite assistir aqui. Abra no YouTube ou pule para o próximo.",
          );
          break;
        case "error":
          notice("O YouTube não carregou este vídeo.");
          break;
        case "slow":
        case "blocked":
          notice("Toque no player para liberar a reprodução.");
          break;
      }
    };
    window.addEventListener("message", handle);
    return () => window.removeEventListener("message", handle);
  }, []);
  useEffect(sync, [d.stamp, d.queue[0].live]);
  return (
    <iframe
      title="Player da sala"
      ref={ref}
      allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
      allowFullScreen
      sandbox="allow-scripts allow-same-origin allow-presentation"
      srcDoc={html}
      onLoad={sync}
    />
  );
}
export function Deck({ deck, toast, me, admin }) {
  const { d, open, show } = deck;
  const [exclusive, A] = useState(false),
    [live, setLive] = useState(false);
  const [kind, K] = useState("music"),
    [url, U] = useState(""),
    [title, T] = useState(""),
    [tab, B] = useState("queue"),
    [name, N] = useState(""),
    [listen, L] = useState(true),
    [big, G] = useState(false),
    [notice, warn] = useState(""),
    [attempt, retry] = useState(0),
    [hide, H] = useState(false);
  const q = d?.queue || [],
    song = q[0],
    video = song?.kind === "video",
    youtube = song?.provider === "YouTube";
  const locked = song?.exclusive && song.owner !== me;
  const send = (op, opts = {}) =>
    socket.emit("deck", { op, token: d?.token, ...opts });
  useEffect(() => {
    G(false);
    H(false);
    warn("");
  }, [d?.token]);
  useEffect(() => {
    const key = (e) => {
      if (e.key === "Escape") {
        if (big) G(false);
        else show(false);
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [big]);
  if (!d || (!open && !song)) return null;
  const bot = video ? "Orbit Vídeo" : "Orbit Música";
  return (
    <>
      {open && (
        <div
          className="deck-back"
          onClick={() => {
            show(false);
            G(false);
          }}
        />
      )}
      <section
        className={
          "sky-deck " +
          (open ? "expanded" : "compact") +
          (big ? " theater" : "") +
          (hide && video && !open ? " hide-player" : "")
        }
        aria-label="Central de mídia"
      >
        <div className="deck-top">
          <button
            className="bot-title"
            onClick={() => {
              show(!open);
              G(false);
            }}
          >
            {video ? <Clapperboard /> : <Music2 />}
            <b>{song ? bot : "Bots da sala"}</b>
            {song && <em>BOT</em>}
          </button>
          {song && (
            <>
              <Control
                disabled={locked}
                label={d.playing ? "Pausar para todos" : "Tocar para todos"}
                onClick={() => send(d.playing ? "pause" : "play")}
              >
                {d.playing ? <Pause /> : <Play />}
              </Control>
              <Control
                disabled={locked}
                label="Próxima"
                onClick={() => send("skip")}
              >
                <SkipForward />
              </Control>
            </>
          )}
          <Control
            label={open ? "Recolher fila" : "Ver fila"}
            onClick={() => {
              show(!open);
              G(false);
            }}
          >
            {open ? <X /> : <ListMusic />}
          </Control>
        </div>
        {song && (
          <>
            <div className="deck-now">
              <b>{song.title}</b>
              <small>
                {song.audioFormat || song.provider} · {song.by}
              </small>
            </div>
            {listen && !video && !youtube && (
              <Track key={d.token} {...{ d, send, toast }} />
            )}
            {listen && video && youtube && (
              <div className="deck-frame">
                <Frame
                  key={d.token + attempt}
                  notice={warn}
                  {...{ d, send, toast }}
                />
              </div>
            )}
            {listen && video && youtube && (
              <div className="provider-status">
                {notice && <span role="status">{notice}</span>}
                {(notice || open) && (
                  <div>
                    <a href={song.url} target="_blank" rel="noreferrer">
                      Abrir no {song.provider}
                    </a>
                    {notice && (
                      <button
                        onClick={() => {
                          warn("");
                          retry((v) => v + 1);
                        }}
                      >
                        Tentar de novo
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}
            {youtube && <VideoControls {...{ d, send, me, toast }} />}
            <div className="deck-actions">
              <Control
                label={
                  listen ? "Parar de ouvir neste aparelho" : "Ouvir nesta tela"
                }
                onClick={() => {
                  L(!listen);
                  G(false);
                }}
              >
                {listen ? <VolumeX /> : <Headphones />}
              </Control>
              {!song.live && (
                <Control
                  disabled={locked}
                  label="Recomeçar"
                  onClick={() => send("restart")}
                >
                  <RotateCcw />
                </Control>
              )}
              <Control
                label="Embaralhar fila"
                disabled={q.length < 3}
                onClick={() => send("shuffle")}
              >
                <Shuffle />
              </Control>
              <Control
                disabled={locked}
                label="Repetir fila"
                aria-pressed={d.loop}
                onClick={() => send("loop")}
              >
                <Repeat />
              </Control>
              {listen && video && youtube && (
                <Control
                  label={big ? "Reduzir player" : "Ampliar player"}
                  onClick={() => {
                    H(false);
                    G(!big);
                  }}
                >
                  {big ? <Minimize2 /> : <Maximize2 />}
                </Control>
              )}
              {!open && !big && video && (
                <Control label="Alternar miniatura" onClick={() => H(!hide)}>
                  <ChevronUp />
                </Control>
              )}
              {open && !locked && (
                <Control
                  label="Remover bot e esvaziar fila"
                  onClick={async () =>
                    (await ask(
                      "Encerrar a reprodução e limpar a fila da sala?",
                    )) && send("stop")
                  }
                >
                  <Square />
                </Control>
              )}
            </div>
          </>
        )}
        {open && !big && (
          <div className="deck-details">
            <div className="deck-tabs">
              {[
                ["queue", "Fila · " + q.length],
                ["add", "Adicionar"],
                ["lists", "Playlists"],
              ].map(([id, label]) => (
                <button
                  key={id}
                  aria-pressed={tab === id}
                  onClick={() => B(id)}
                >
                  {label}
                </button>
              ))}
            </div>
            {(tab === "add" || (!song && tab === "queue")) && (
              <>
                <div className="deck-tabs">
                  <Control
                    aria-pressed={kind === "music"}
                    label="Bot de música"
                    onClick={() => K("music")}
                  >
                    <Music2 />
                    Música
                  </Control>
                  <Control
                    aria-pressed={kind === "video"}
                    label="Bot de vídeo"
                    onClick={() => K("video")}
                  >
                    <Clapperboard />
                    Vídeo
                  </Control>
                </div>
                {kind === "music" ? (
                  <SearchMusic me={me} send={send} done={() => B("queue")} />
                ) : (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const urls = url.trim().split(/\s+/);
                      if (
                        kind === "video" &&
                        urls.some(
                          (x) =>
                            !/^https:\/\/(?:(?:www|m|music)\.)?(?:youtube\.com|youtu\.be)\//i.test(
                              x,
                            ),
                        )
                      )
                        return toast(
                          "Use vídeos do YouTube ou escolha Música.",
                        );
                      send("add", { kind, urls, title, exclusive, live });
                      U("");
                      T("");
                      B("queue");
                    }}
                  >
                    <select
                      aria-label="Controle inicial do vídeo"
                      value={exclusive ? "me" : "all"}
                      onChange={(e) => A(e.target.value === "me")}
                    >
                      <option value="all">Todos na sala podem controlar</option>
                      <option value="me">Só eu posso controlar</option>
                    </select>
                    <label className="sky-live">
                      <input
                        type="checkbox"
                        checked={live}
                        onChange={(e) => setLive(e.target.checked)}
                      />
                      É uma transmissão ao vivo
                    </label>
                    <textarea
                      required
                      maxLength={9000}
                      placeholder="Links de vídeo do YouTube, um por linha"
                      value={url}
                      onChange={(e) => U(e.target.value)}
                    />
                    <input
                      placeholder="Título opcional para um link"
                      maxLength={80}
                      value={title}
                      onChange={(e) => T(e.target.value)}
                    />
                    <button className="deck-add" disabled={!url.trim()}>
                      <Plus />
                      {song ? "Adicionar à fila" : "Chamar bot de vídeo"}
                    </button>
                  </form>
                )}
              </>
            )}
            {tab === "queue" && song && (
              <>
                <p>
                  Use os controles do bot para todos. O volume é individual.
                </p>
                {q.map((x, i) => (
                  <div
                    key={x.id}
                    className="deck-row"
                    draggable={i > 0 && (!x.exclusive || x.owner === me)}
                    onDragStart={(e) =>
                      e.dataTransfer.setData("application/x-orbit-track", x.id)
                    }
                    onDragOver={(e) => {
                      if (i > 0) e.preventDefault();
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      const id = e.dataTransfer.getData(
                        "application/x-orbit-track",
                      );
                      if (
                        i > 0 &&
                        q.some((row, n) => n > 0 && row.id === id && n !== i)
                      )
                        send("move", { id, to: i });
                    }}
                  >
                    <span>{i || "▶"}</span>
                    <div>
                      <b>{x.title}</b>
                      <small>
                        {x.audioFormat || x.provider} · {x.by}
                      </small>
                    </div>
                    {!!i && (
                      <>
                        {i > 1 && (
                          <Control
                            label="Tocar a seguir"
                            onClick={() => send("move", { id: x.id, to: 1 })}
                          >
                            <ListStart />
                          </Control>
                        )}
                        <Control
                          label="Subir"
                          disabled={i === 1}
                          onClick={() => send("move", { id: x.id, to: i - 1 })}
                        >
                          <ArrowUp />
                        </Control>
                        <Control
                          label="Descer"
                          disabled={i === q.length - 1}
                          onClick={() => send("move", { id: x.id, to: i + 1 })}
                        >
                          <ArrowDown />
                        </Control>
                        <Control
                          label="Remover da fila"
                          onClick={() => send("remove", { id: x.id })}
                        >
                          <X />
                        </Control>
                      </>
                    )}
                  </div>
                ))}
              </>
            )}
            {tab === "lists" && (
              <>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    send("save", { name });
                    N("");
                  }}
                >
                  <input
                    placeholder="Nome da playlist"
                    maxLength={36}
                    value={name}
                    onChange={(e) => N(e.target.value)}
                  />
                  <button className="deck-add" disabled={!song || !name.trim()}>
                    <Save />
                    Salvar fila da sala
                  </button>
                </form>
                {!d.lists.length && (
                  <p>
                    As playlists salvas ficam disponíveis para a turma nesta
                    sala.
                  </p>
                )}
                {d.lists.map((x) => (
                  <div className="deck-row" key={x.id}>
                    <div>
                      <b>{x.name}</b>
                      <small>{x.count} itens</small>
                    </div>
                    <Control
                      label="Adicionar playlist"
                      onClick={() => {
                        send("load", { id: x.id });
                        B("queue");
                      }}
                    >
                      <Plus />
                    </Control>
                    {(admin || me === x.owner) && (
                      <Control
                        label="Excluir playlist"
                        onClick={async () =>
                          (await ask("Excluir esta playlist?")) &&
                          send("delete", { id: x.id })
                        }
                      >
                        <Trash2 />
                      </Control>
                    )}
                  </div>
                ))}
              </>
            )}
          </div>
        )}
      </section>
    </>
  );
}
