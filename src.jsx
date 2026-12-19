import { ImageUpload } from "./ImageUpload";
import { Speaker, VoiceSettings } from "./Voice";
import { Visit } from "./Visit";
import { Portal, Invite, ask } from "./Portal";
import { Deck, useDeck } from "./Deck";
import { effect } from "./effects";
import { Start } from "./Direct";
import {
  ProfileEditor,
  initialDetails,
  detailsForSave,
  defaultAudience,
} from "./Profile";
import { messageTime } from "./message-time.mjs";
import { VoiceNote, Text } from "./Composer";
import { ResizePanel } from "./Navigation";
import { useHub, Sidebar, HubView, Attachment } from "./Hub";
import { startDesktopAudio } from "./Mixer";
import { Human, Wardrobe } from "./Human";
import { layout } from "./seats";
import React, { useEffect, useState, useRef } from "react";
import { createRoot } from "react-dom/client";
import {
  Orbit,
  Settings,
  Plus,
  Clapperboard,
  Gamepad2,
  Coffee,
  Users,
  MessageSquare,
  UserPlus,
  ChevronDown,
  Signal,
  Smile,
  Paperclip,
  SendHorizontal,
  X,
  Mic,
  MicOff,
  Video,
  VideoOff,
  MonitorUp,
  PhoneOff,
  Maximize,
  Minimize,
  Menu,
  Copy,
  AudioLines,
  Pencil,
  Headphones,
  VolumeX,
  DoorOpen,
} from "lucide-react";
import "@fontsource-variable/manrope";
import "./style.css";
import { draw } from "./art";
import { socket, relaying, reconcile, track, local, setTrack } from "./call";
import { desktop, phone, origin, constraints, nativeScreen } from "./clients";
import { selectQuality } from "./call";
import { Join, Quality, Rate, SharePicker } from "./ClientTools";
import { Lounge, World, Ink } from "./Lounge";
import { Devices, Player, Volumes, thumbnail } from "./Mixer";
import { PictureInPicture2, RefreshCw, Link2 } from "lucide-react";
import { YouTube } from "./youtube";
const params = new URLSearchParams(location.search);
const space =
  params.get("grupo")?.match(/^[-a-z0-9]{8,50}$/)?.[0] ||
  localStorage.group ||
  crypto.randomUUID();
if (!localStorage.profile) {
  const avatar = phone
    ? 1 + Math.floor(Math.random() * 5)
    : params.has("grupo")
      ? 1 + Math.floor(Math.random() * 5)
      : 0;
  localStorage.profile = JSON.stringify({
    name: ["Luna", "Sol", "Kiwi", "Mochi", "Sky", "Pipoca"][avatar],
    avatar,
  });
}
if (params.has("grupo")) localStorage.group = space;
const destination = JSON.parse(sessionStorage.destination || "null");
sessionStorage.removeItem("destination");
if (destination?.group === space && destination.room) {
  params.set("sala", destination.room);
  if (destination.ticket) params.set("convite", destination.ticket);
}
let wanted = params.get("sala") || null,
  active = null;
const colors = [
  "#bba0ff",
  "#ffad73",
  "#9ce192",
  "#ffa7c7",
  "#84dbff",
  "#ffe68a",
];
const icons = [Clapperboard, Coffee, Gamepad2],
  themes = ["Noite lilás", "Aurora", "Pôr do sol"];
function Avatar({ n = 0, photo }) {
  if (photo) return <img alt="" className="avatar" src={photo} />;
  return (
    <div className="avatar" style={{ background: colors[n] }}>
      <Human head p={{ avatar: n }} />
    </div>
  );
}
function Btn({ label, children, ...p }) {
  return (
    <button title={label} aria-label={label} {...p}>
      {children}
    </button>
  );
}
function Art({ sky = false }) {
  return (
    <canvas
      width={sky ? 292 : 480}
      height={sky ? 160 : 360}
      ref={React.useCallback(
        (el) => {
          if (el) draw(el, 0, sky);
        },
        [sky],
      )}
    />
  );
}
function PhoneScreen({ owner }) {
  const ref = useRef();
  useEffect(() => {
    const show = (id, base64) => {
      if (ref.current && id === owner)
        ref.current.src = "data:image/jpeg;base64," + base64;
    };
    socket.on("castImage", show);
    return () => socket.off("castImage", show);
  }, [owner]);
  return (
    <img
      className="phoneScreen"
      ref={ref}
      alt="Aguardando imagem do celular…"
    />
  );
}
function PhoneHelp({ toast, close }) {
  const [code, setCode] = useState("");
  const android = /android/i.test(navigator.userAgent);
  useEffect(() => {
    function receive(id) {
      setCode(location.hostname + "/" + id);
    }
    function enter(r) {
      if (r.media?.type === "android" && r.media.owner === socket.id) close();
    }
    socket.on("castCode", receive);
    socket.on("state", enter);
    return () => {
      socket.off("castCode", receive);
      socket.off("state", enter);
      socket.emit("castCancel");
    };
  }, []);
  if (!android)
    return (
      <p>
        Este navegador não permite capturar a tela. No iPhone ou iPad, tente
        abrir a sala no Safari 27 ou mais recente. Você ainda pode assistir ao
        telão.
      </p>
    );
  return (
    <>
      <p>
        O navegador não captura a tela neste Android. Use o Orbit Tela para
        enviar a imagem pelo servidor, sem áudio interno. Todos na sala poderão
        ver a transmissão.
      </p>
      <a className="download" download href="/orbita.apk">
        1. Baixar Orbit Tela · Android 10+
      </a>
      <p>
        Instale o APK e volte aqui. Gere um código válido por 2 minutos. Não
        compartilhe o código.
      </p>
      <button
        type="button"
        className="primary"
        onClick={() => socket.emit("castTicket")}
      >
        {code ? "Gerar novo código" : "2. Gerar código"}
      </button>
      {code && (
        <>
          <input readOnly value={code} onFocus={(e) => e.target.select()} />
          <button
            type="button"
            className="primary"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(code);
                toast("Código copiado!");
              } catch {
                toast("Selecione o código para copiar.");
              }
            }}
          >
            Copiar código
          </button>
          <p>
            3. Cole no Orbit Tela e confirme a captura. Para encerrar, toque em
            Parar na notificação ou no app.
          </p>
        </>
      )}
    </>
  );
}
function Stream({ t, audio = false, muted = false }) {
  const ref = useRef();
  useEffect(() => {
    const el = ref.current;
    if (!t) return;
    el.srcObject = new MediaStream([t]);
    const play = () => el.play().catch(() => {});
    play();
    document.addEventListener("click", play);
    return () => {
      document.removeEventListener("click", play);
      el.srcObject = null;
    };
  }, [t]);
  return audio ? (
    <audio ref={ref} muted={muted} autoPlay />
  ) : (
    <video ref={ref} muted playsInline autoPlay />
  );
}
function Chair({ spot, i, p, msg, click }) {
  const me = p?.id === socket.id;
  return (
    <button
      className={"chair " + (p ? "taken" : "")}
      style={spot}
      onClick={click}
      title={p ? p.name : "Sentar no lugar " + (i + 1)}
    >
      {p ? (
        <>
          <Speaker p={p} />
          {p.cam ? (
            <div className="face">
              <Stream t={track(p.id, 1)} />
            </div>
          ) : p.photo ? (
            <img className="avatar" src={p.photo} />
          ) : (
            <Human p={p} dir={0} head />
          )}
          <span className={me ? "tag me" : "tag"}>
            {p.mic ? <Mic /> : <MicOff />}
            <b>{me ? "Você" : p.name}</b>
          </span>
          {msg && <span className="bubble">{msg.text}</span>}
        </>
      ) : (
        <Plus className="sit" />
      )}
    </button>
  );
}
const emojis = Array.from("😂😍🥹😎🤩😅😭😮😴🥳😺👻💜🔥👏👍🎉🍿🎮✨");
function App() {
  const [visit, visitRoom] = useState(null),
    [ring, incoming] = useState(null);
  const h = useHub(space),
    [creating, setCreating] = useState("scene");
  const [walking, walk] = useState(false),
    [item, place] = useState(-1);

  const [room, R] = useState(null),
    [rooms, list] = useState([]),
    [panel, P] = useState(""),
    [chat, C] = useState(innerWidth > 1050),
    [dialog, D] = useState(""),
    [note, N] = useState(""),
    [profile, B] = useState(
      JSON.parse(localStorage.profile || "null") || { name: "Luna", avatar: 0 },
    ),
    [noise, F] = useState(localStorage.noise !== "false"),
    [quiet, Q] = useState(false),
    [draft, T] = useState(""),
    fileInput = useRef(),
    transfer = useRef(),
    [clip, setClip] = useState(null),
    [progress, setProgress] = useState(null),
    [picker, E] = useState(false),
    [full, G] = useState(false),
    [now, A] = useState(Date.now()),
    [, redraw] = useState(0),
    [online, O] = useState(false),
    [unread, U] = useState(false);
  const deck = useDeck(room);
  const song =
    deck.d?.playing &&
    (deck.d.queue[0]?.kind === "music" || deck.d.queue[0]?.music) &&
    !room?.private &&
    !room?.locked &&
    !rooms.find((r) => r.id === room?.id)?.restricted
      ? deck.d.queue[0].provider === "MP3"
        ? "Faixa local"
        : deck.d.queue[0].title
      : "";
  useEffect(() => {
    const scope = profile.songAudience ?? defaultAudience();
    const allowed =
      scope === "server" || (scope === "friends" && h.data.presenceVersion);
    if (socket.connected && online && h.data.me)
      socket.emit(
        "activity",
        allowed && profile.status !== "Invisível" ? song : "",
      );
  }, [
    song,
    online,
    profile.status,
    profile.songAudience,
    h.data.me,
    h.data.presenceVersion,
  ]);
  useEffect(() => {
    if (!online || (profile.status && profile.status !== "Online")) return;
    let last = Date.now(),
      away = false;
    const wake = () => {
      last = Date.now();
      if (away) {
        away = false;
        socket.emit("profile", { status: "Online" });
      }
    };
    const events = ["pointerdown", "keydown", "focus"];
    events.forEach((k) => window.addEventListener(k, wake));
    const timer = setInterval(() => {
      if (!away && Date.now() - last > 300000) {
        away = true;
        socket.emit("profile", { status: "Ausente" });
      }
    }, 15000);
    return () => {
      clearInterval(timer);
      events.forEach((k) => window.removeEventListener(k, wake));
    };
  }, [profile.status, online]);
  const soundState = useRef();
  useEffect(() => {
    const prev = soundState.current;
    soundState.current = room;
    if (!room) return;
    if (prev?.id !== room.id) effect("enter");
    else if (Object.keys(prev.people).length < people.length) effect("join");
    else if (Object.keys(prev.people).length > people.length) effect("part");
    else if (!room.media && prev.media) effect("stopShare");
    else if (room.media && !prev.media) effect("share");
    else if (
      room.chat.at(-1)?.time !== prev.chat.at(-1)?.time &&
      room.chat.at(-1)?.id !== socket.id
    )
      effect("message");
  }, [room]);
  const timer = useRef(),
    log = useRef(),
    showChat = useRef(chat),
    last = useRef(),
    busy = useRef({});
  const toast = (t) => {
    N(t);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => N(""), 3800);
  };
  useEffect(() => {
    if (h.view) visitRoom(null);
  }, [h.view]);
  useEffect(() => {
    if (!ring || ring.muted) return;
    effect("ring");
    const repeat = setInterval(() => effect("ring"), 2600);
    return () => clearInterval(repeat);
  }, [ring]);
  const media = room?.media,
    people = Object.values(room?.people || {}),
    id = socket.id,
    me = room?.people[id];
  const mode = room?.mode || "scene",
    scene = room?.scene ?? 1,
    geo = layout(scene);
  const reset = () => {
    for (let i = 0; i < 4; i++) setTrack(i, null);
    reconcile([], () => {});
    active = null;
    R(null);
    G(false);
  };
  const join = (v) => {
    const target = rooms.find((r) => r.id === v);
    P("");
    if (target?.mode === "hotel" && !target.locked && active !== v) {
      visitRoom(v);
      return;
    }
    visitRoom(null);
    if (v !== active)
      socket.emit(
        "join",
        v,
        v === params.get("sala") ? params.get("convite") : null,
      );
    P("");
  };
  function openDestination(dest, data) {
    if (dest.kind === "channel") h.go(dest.target);
    if (dest.kind === "message") {
      sessionStorage.focusMessage = dest.target;
      h.go(dest.thread);
      socket.emit("thread:read", dest.thread);
    }
    if (dest.kind === "server") h.go("geral");
    if (dest.kind === "user") {
      const peer = data.members.find((p) => p.uid === dest.target);
      h.go("friends");
      if (peer) h.person(peer);
      else if (dest.profile?.uid === dest.target)
        h.person({ ...dest.profile, shared: true });
      else toast("Perfil indisponível.");
    }
  }
  useEffect(() => {
    const current = (e) => {
      e.detail.active = !!active;
    };
    const route = (e) => {
      const d = e.detail;
      if (d.group !== space || !socket.connected) return;
      if (d.room && d.room !== active && (d.mode !== "hotel" || d.ticket))
        return;
      e.preventDefault();
      P("");
      D("");
      h.P("");
      if (d.room) {
        h.go("");
        visitRoom(d.room === active ? null : d.room);
      } else {
        visitRoom(null);
        openDestination(d, h.data);
      }
    };
    window.addEventListener("sky-current-call", current);
    window.addEventListener("sky-destination", route);
    return () => {
      window.removeEventListener("sky-current-call", current);
      window.removeEventListener("sky-destination", route);
    };
  }, [h.data]);
  useEffect(() => {
    const outgoing = async (e) => {
      if (socket.skyVersion === 3)
        return toast("Chamadas privadas aguardam a atualização do servidor.");
      if (!active || (await ask("Sair da chamada atual e ligar?")))
        socket.emit("private:call", e.detail);
    };
    window.addEventListener("sky-call", outgoing);
    socket.on("private:start", (id) => {
      incoming(null);
      h.go("");
      h.P("");
      visitRoom(null);
      reset();
      socket.emit("profile", { mic: false, cam: false });
      join(id);
    });
    socket.on("private:ring", (r) => {
      const muted =
        localStorage.silent === "true" ||
        ["Não perturbe", "Ocupado"].includes(
          JSON.parse(localStorage.profile).status,
        );
      incoming({ ...r, muted });
      if (
        !muted &&
        document.hidden &&
        window.Notification?.permission === "granted"
      )
        new Notification("Orbit", {
          body: r.name + " está ligando",
          icon: "/planet.svg",
          tag: r.id,
        });
    });
    socket.on("private:end", (id) =>
      incoming((r) => {
        if (r?.id !== id) return r;
        localStorage.missedCalls = JSON.stringify(
          [
            { name: r.name, time: Date.now() },
            ...JSON.parse(localStorage.missedCalls || "[]"),
          ].slice(0, 20),
        );
        return null;
      }),
    );
    const refresh = () => redraw((n) => n + 1);
    socket.on("connect", () => {
      O(true);
      socket.emit("init", space, {
        ...(JSON.parse(localStorage.profile || "null") || profile),
        identity: (localStorage.concordIdentity ||= crypto.randomUUID()),
      });
    });
    socket.on("rooms", (v) => {
      list(v);
      if (params.get("view") === "hotel" && !wanted) {
        params.delete("view");
        const hotel = v.find((r) => r.mode === "hotel" && !r.locked);
        if (hotel) visitRoom(hotel.id);
      }
      if (!active && wanted) {
        const next = v.some((r) => r.id === wanted) ? wanted : null;
        if (
          v.find((r) => r.id === next)?.mode === "hotel" &&
          !v.find((r) => r.id === next)?.locked
        ) {
          wanted = null;
          visitRoom(next);
          return;
        }
        wanted = null;
        if (next) join(next);
        else toast("Esta sala não existe mais.");
      }
    });
    socket.on("created", (id) => {
      visitRoom(null);
      h.go("");
      join(id);
    });
    socket.on("position", (id, pos) =>
      R((r) =>
        !r?.people[id]
          ? r
          : { ...r, people: { ...r.people, [id]: { ...r.people[id], pos } } },
      ),
    );
    socket.on("voice:removed", () => {
      wanted = null;
      reset();
      C(false);
    });
    socket.on("errorMsg", toast);
    socket.on("state", (v) => {
      if (active !== v.id) {
        G(false);
        T("");
        last.current = null;
      }
      active = v.id;
      if (location.search !== "?grupo=" + space)
        history.replaceState(history.state, "", "/?grupo=" + space);
      if (v.media?.owner !== socket.id) {
        setTrack(2, null);
        setTrack(3, null);
      }
      reconcile(Object.keys(v.people), refresh);
      const msg = v.chat.at(-1);
      if (
        msg &&
        msg.time !== last.current &&
        !showChat.current &&
        msg.id !== socket.id
      )
        U(true);
      last.current = msg?.time;
      R(v);
      A(Date.now());
    });
    socket.on("disconnect", () => {
      wanted = active || wanted;
      reset();
      O(false);
    });
    socket.once("community", (data) => {
      if (destination?.group === space) openDestination(destination, data);
      else if (params.get("view") === "friends") h.go("friends");
    });
    socket.connect();
    const tick = setInterval(() => {
      if (active && !document.hidden) A(Date.now());
    }, 700);
    window.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        visitRoom(null);
        D("");
        P("");
        E(false);
        G(false);
      }
    });
    return () => {
      clearInterval(tick);
      window.removeEventListener("sky-call", outgoing);
    };
  }, []);
  useEffect(() => {
    showChat.current = chat;
    if (chat) {
      U(false);
      if (log.current) log.current.scrollTop = log.current.scrollHeight;
    }
  }, [chat, room?.chat.at(-1)?.time]);
  function stopShare() {
    setTrack(2, null);
    setTrack(3, null);
    socket.emit("media", null);
  }
  async function toggle(i, quality, native = false, replace = false) {
    if (busy.current[i]) return;
    if (i === 2 && media?.type === "android" && media.owner === socket.id)
      return stopShare();
    const key = ["mic", "cam", "screen"][i];
    if (local[i] && !replace) {
      if (i === 2) return stopShare();
      setTrack(i, null);
      socket.emit("profile", { [key]: false });
      return;
    }
    if (i === 2 && desktop && quality === undefined)
      return open("Qualidade da transmissão");
    if (i === 2 && phone && window.orbitaProjection) {
      socket.off("castCode");
      socket.once("castCode", (code) => {
        window.orbitaProjection(code);
      });
      socket.emit("castTicket");
      return;
    }
    if (i === 2 && desktop) selectQuality(quality);
    const start = active;
    busy.current[i] = true;
    try {
      if (i === 2 && !native && !navigator.mediaDevices?.getDisplayMedia)
        return open("Compartilhar tela");
      const stream =
        i === 2
          ? native
            ? await nativeScreen()
            : await navigator.mediaDevices.getDisplayMedia(
                desktop
                  ? constraints(quality)
                  : {
                      video: {
                        width: { ideal: 1920 },
                        height: { ideal: 1080 },
                        frameRate: { ideal: 30 },
                      },
                      audio: {
                        echoCancellation: false,
                        noiseSuppression: false,
                        autoGainControl: false,
                        channelCount: 2,
                        sampleRate: 48000,
                      },
                    },
              )
          : await navigator.mediaDevices.getUserMedia(
              i
                ? {
                    video: {
                      deviceId: localStorage.videoinput || undefined,
                      width: 640,
                      height: 480,
                    },
                  }
                : {
                    audio: {
                      deviceId: localStorage.audioinput || undefined,
                      noiseSuppression: noise,
                      channelCount: 1,
                      sampleRate: 48000,
                      echoCancellation: localStorage.echo !== "false",
                      autoGainControl: localStorage.gain !== "false",
                    },
                  },
            );
      if (active !== start) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      const t = i ? stream.getVideoTracks()[0] : stream.getAudioTracks()[0];
      if (i === 2 && desktop) t.contentHint = "motion";
      setTrack(i, t);
      t.onended = () => {
        if (t === local[i]) {
          if (native)
            toast(
              "Captura encerrada. Confira o FFmpeg, a placa NVIDIA e o limite de 4K.",
            );
          toggle(i);
        }
      };
      if (i === 2) {
        const game = desktop && !native ? startDesktopAudio(toast) : null;
        setTrack(3, game || stream.getAudioTracks()[0] || null);
        socket.emit("media", { type: "screen" });
      } else socket.emit("profile", { [key]: true });
    } catch (error) {
      if (
        i === 2 &&
        (error.name === "NotSupportedError" ||
          /android/i.test(navigator.userAgent))
      )
        return open("Compartilhar tela");
      toast(
        [
          "Verifique a permissão do microfone.",
          "Verifique a permissão da câmera.",
          "Compartilhamento cancelado ou bloqueado.",
        ][i],
      );
    } finally {
      busy.current[i] = false;
    }
  }
  function filter() {
    const v = !noise;
    F(v);
    localStorage.noise = v;
    local[0]
      ?.applyConstraints({
        ...local[0].getConstraints(),
        noiseSuppression: v,
        echoCancellation: localStorage.echo !== "false",
        autoGainControl: localStorage.gain !== "false",
      })
      .catch(() => toast("Filtro indisponível neste dispositivo."));
  }
  function leave() {
    socket.emit("leave");
    socket.emit("profile", { cam: false, mic: false });
    reset();
    C(false);
    wanted = null;
  }
  const open = (d, mode) => {
    h.P("");
    if (d === "Criar sala") setCreating(mode || "scene");
    P("");
    D(d);
  };
  const RoomIcon = icons[room?.theme] || Clapperboard;
  useEffect(
    () => () => {
      transfer.current?.abort();
      setClip(null);
    },
    [room?.id],
  );
  useEffect(() => {
    if (clip) return () => URL.revokeObjectURL(clip.preview);
  }, [clip]);
  function chooseClip(f) {
    if (!f || transfer.current) return;
    if (
      !/^(image\/(jpeg|png|gif|webp)|video\/(webm|mp4)|audio\/(webm|ogg|mpeg|mp4))$/.test(
        f.type,
      ) ||
      !f.size ||
      f.size >
        (f.type.startsWith("image")
          ? 25
          : f.type.startsWith("audio")
            ? 50
            : 100) *
          1048576
    )
      return toast(
        "Imagens até 25 MB, áudio até 50 MB e vídeos MP4 ou WebM até 100 MB.",
      );
    setClip({ file: f, preview: URL.createObjectURL(f) });
  }
  const send = async (e) => {
    if (clip) {
      e.preventDefault();
      if (transfer.current) return;
      const controller = (transfer.current = new AbortController());
      const { signal } = controller,
        f = clip.file;
      let url;
      setProgress(0);
      try {
        const key = await socket.timeout(8000).emitWithAck("room:ticket", {
          room: room.id,
          name: f.name,
          type: f.type,
          size: f.size,
        });
        if (!key) throw Error();
        url = origin + "/api/attachment/" + key;
        for (let offset = 0; offset < f.size; offset += 1048576) {
          const body = f.slice(offset, offset + 1048576);
          const response = await fetch(url + "/" + offset, {
            method: "PUT",
            body,
            signal,
          });
          if (!response.ok) throw Error();
          setProgress(Math.round((100 * (offset + body.size)) / f.size));
        }
        if (
          signal.aborted ||
          !(await socket
            .timeout(8000)
            .emitWithAck("message", { key, text: draft }))
        )
          throw Error();
        if (!signal.aborted) {
          setClip(null);
          T("");
          E(false);
        }
      } catch {
        if (url) fetch(url, { method: "DELETE" }).catch(() => {});
        if (!signal.aborted)
          toast("Falha ao enviar. Confira a conexão e tente novamente.");
      } finally {
        transfer.current = null;
        setProgress(null);
      }
      return;
    }
    e.preventDefault();
    if (draft.trim()) {
      socket.emit("message", draft);
      T("");
      E(false);
    }
  };
  return (
    <div className="app">
      {ring && (
        <section className="ring-card sky-card" aria-live="assertive">
          <Avatar photo={ring.photo} />
          <strong>{ring.name} está ligando</strong>
          <button
            onClick={async () => {
              if (!room || (await ask("Desligar a chamada atual e atender?"))) {
                incoming(null);
                socket.emit("private:reply", ring.id, true);
              }
            }}
          >
            Aceitar
          </button>
          <button
            onClick={() => {
              incoming(null);
              socket.emit("private:reply", ring.id, false);
            }}
          >
            Recusar
          </button>
          {!ring.muted && (
            <button onClick={() => incoming({ ...ring, muted: true })}>
              Silenciar
            </button>
          )}
        </section>
      )}
      {desktop && <SharePicker />}
      {panel && <div className="shade" onClick={() => P("")} />}
      {room && (
        <Deck
          key={room.id}
          deck={deck}
          toast={toast}
          me={h.data.me}
          admin={h.admin}
        />
      )}
      <Sidebar
        visit={visit}
        visitRoom={visitRoom}
        deck={deck}
        {...{
          h,
          room,
          rooms,
          join,
          open,
          profile,
          people,
          Avatar,
          panel,
          P,
          toggle,
          leave,
          online,
        }}
      />
      {visit && (
        <Visit
          key={visit}
          id={visit}
          restricted={rooms.find((r) => r.id === visit)?.restricted}
          group={space}
          close={() => visitRoom(null)}
          call={room}
          toast={toast}
        />
      )}
      {!visit && h.view && <HubView {...{ h, P, room, open }} />}
      <main className={h.view || visit ? "voice-hidden" : ""}>
        <header>
          <Btn label="Salas" className="mobile" onClick={() => P("rooms")}>
            <Menu />
          </Btn>
          {(desktop || phone) && (
            <Btn
              className="joinTop"
              label="Entrar por convite"
              onClick={() => open("Entrar por convite")}
            >
              <Link2 />
            </Btn>
          )}
          {room && (
            <>
              <button
                className="title"
                disabled={!h.admin}
                onClick={() => open("Editar sala")}
              >
                <RoomIcon />
                <b>{room.name}</b>
                <ChevronDown />
              </button>
              <button className="count" onClick={() => open("Participantes")}>
                <Users />
                {people.length}/{room.capacity || 8}
              </button>
              {!room.private &&
                !rooms.find((r) => r.id === room.id)?.restricted && (
                  <button
                    className="invite"
                    onClick={() => open("Convidar amigos")}
                  >
                    <UserPlus />
                    <span>Convidar</span>
                  </button>
                )}
              <Btn
                label="Chat da sala"
                className={"chatbtn " + (chat ? "on" : "")}
                onClick={() => C(!chat)}
              >
                <MessageSquare />
                {unread && <i />}
              </Btn>
            </>
          )}
        </header>
        {room ? (
          <>
            <Lounge
              key={room.id}
              {...{ room, walking, walk, item, place, toast, deck }}
            />
            <div className="middle">
              <div
                className={
                  "scene theme" +
                  room.theme +
                  " " +
                  mode +
                  (mode === "scene" ? " painted" : "")
                }
              >
                {mode === "scene" && (
                  <div className="illustration" style={geo.art} />
                )}
                {mode === "normal" ? (
                  <div className="tiles">
                    {people.map((p) => (
                      <button
                        key={p.id}
                        onClick={() =>
                          open(p.id === id ? "Meu perfil" : "Participantes")
                        }
                      >
                        <Speaker p={p} />
                        {p.cam ? (
                          <Stream t={track(p.id, 1)} />
                        ) : (
                          <Avatar n={p.avatar} photo={p.photo} />
                        )}
                        <b>
                          {p.name} {p.mic ? "•" : " (mudo)"}
                        </b>
                      </button>
                    ))}
                  </div>
                ) : (
                  (walking || mode === "hotel") && (
                    <World
                      {...{ room, walking, item, now }}
                      avatar={(p) => <Avatar n={p.avatar} photo={p.photo} />}
                    />
                  )
                )}
                {(mode === "scene" || media) && (
                  <div
                    style={mode === "scene" && !full ? geo.tv : undefined}
                    className={"screen " + (full ? "full" : "")}
                  >
                    {!media ? (
                      <>
                        <div className="hero">
                          <h1>Assistir juntos</h1>
                          <div>
                            <button onClick={() => open("YouTube")}>
                              <svg viewBox="0 0 24 18">
                                <rect
                                  width="24"
                                  y="1"
                                  height="16"
                                  rx="5"
                                  fill="#f22"
                                />
                                <path fill="white" d="M10 5v8l7-4z" />
                              </svg>
                              YouTube
                            </button>
                            <button onClick={() => toggle(2)}>
                              <MonitorUp />
                              Compartilhar tela
                            </button>
                          </div>
                        </div>
                      </>
                    ) : media.type === "android" ? (
                      <PhoneScreen owner={media.owner} />
                    ) : media.type === "screen" ? (
                      <Stream t={track(media.owner, 2)} />
                    ) : (
                      <YouTube key={media.video} media={media} toast={toast} />
                    )}
                    {desktop && local[2] && <Rate />}
                    {["screen", "android"].includes(media?.type) && (
                      <Ink key={media.owner} media={media} />
                    )}
                    <div className="tools">
                      {local[2] && (
                        <Btn
                          label="Trocar tela"
                          onClick={() => toggle(2, undefined, false, true)}
                        >
                          <RefreshCw />
                        </Btn>
                      )}
                      {media?.type === "screen" &&
                        document.pictureInPictureEnabled && (
                          <Btn
                            label="Janela flutuante"
                            onClick={() =>
                              document
                                .querySelector(".screen video")
                                ?.requestPictureInPicture()
                                .catch(() => toast("Vídeo indisponível"))
                            }
                          >
                            <PictureInPicture2 />
                          </Btn>
                        )}
                      {media && (!media.owner || media.owner === id) && (
                        <Btn label="Encerrar transmissão" onClick={stopShare}>
                          <X />
                        </Btn>
                      )}
                      <Btn
                        label={full ? "Reduzir" : "Ampliar telão"}
                        onClick={() => G(!full)}
                      >
                        {full ? <Minimize /> : <Maximize />}
                      </Btn>
                    </div>
                  </div>
                )}
                {mode === "scene" &&
                  !walking &&
                  geo.seats.map((spot, i) => {
                    const p = people.find((x) => x.seat === i);
                    return (
                      <Chair
                        spot={spot}
                        key={i}
                        i={i}
                        p={p}
                        msg={
                          p &&
                          room.chat.findLast(
                            (m) => m.id === p.id && now - m.time < 6500,
                          )
                        }
                        click={() =>
                          p
                            ? open(p.id === id ? "Meu perfil" : "Participantes")
                            : socket.emit("seat", i)
                        }
                      />
                    );
                  })}
              </div>
            </div>
            <footer>
              <div className="connected">
                <Signal />
                {relaying() ? "Via servidor" : "Conectado"}
              </div>
              <div className="controls">
                <Btn
                  className={local[0] ? "active" : ""}
                  label={local[0] ? "Desligar microfone" : "Ligar microfone"}
                  onClick={() => toggle(0)}
                >
                  {local[0] ? <Mic /> : <MicOff />}
                </Btn>
                <Btn
                  className={local[1] ? "active" : ""}
                  label={local[1] ? "Desligar câmera" : "Ligar câmera"}
                  onClick={() => toggle(1)}
                >
                  {local[1] ? <Video /> : <VideoOff />}
                </Btn>
                <Btn
                  className={local[2] ? "active" : ""}
                  label={
                    local[2] ||
                    (media?.type === "android" && media.owner === socket.id)
                      ? "Parar transmissão"
                      : "Compartilhar tela"
                  }
                  onClick={() => toggle(2)}
                >
                  <MonitorUp />
                </Btn>
                <Btn
                  label={quiet ? "Ouvir sala" : "Silenciar sala"}
                  onClick={() => Q(!quiet)}
                >
                  {quiet ? <VolumeX /> : <Headphones />}
                </Btn>
                <Btn
                  label="Configurações de áudio"
                  className={noise ? "filtered" : ""}
                  onClick={() => open("Configurações")}
                >
                  <AudioLines />
                </Btn>
                <span />
                <Btn label="Sair da chamada" className="hang" onClick={leave}>
                  <PhoneOff />
                </Btn>
              </div>
              <Btn
                label="Editar sala"
                className="edit"
                onClick={() => open("Editar sala")}
              >
                <Pencil />
              </Btn>
            </footer>
            {people
              .filter((p) => p.id !== id)
              .map((p) => (
                <React.Fragment key={p.id}>
                  <Player
                    slot={p.id + 0}
                    t={track(p.id, 0)}
                    muted={quiet || !p.mic}
                  />
                  <Player
                    slot={p.id + 3}
                    t={track(p.id, 3)}
                    muted={quiet || media?.owner !== p.id}
                  />
                </React.Fragment>
              ))}
          </>
        ) : (
          <div className="lobby">
            <Orbit />
            <h2>{online ? "Escolha uma sala" : "Conectando…"}</h2>
            {online && (
              <button onClick={() => open("Convidar amigos")}>
                <UserPlus />
                Convidar para o servidor
              </button>
            )}
            {rooms.map((v) => (
              <button onClick={() => join(v.id)} key={v.id}>
                <DoorOpen />
                {v.name}
              </button>
            ))}
          </div>
        )}
      </main>
      {!visit && !h.view && chat && room && (
        <section
          className="chat"
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            chooseClip(e.dataTransfer.files[0]);
          }}
          onPaste={(e) => {
            if (e.clipboardData.files.length) {
              e.preventDefault();
              chooseClip(e.clipboardData.files[0]);
            }
          }}
        >
          <ResizePanel panel="chat" label="Largura do chat" />
          <header>
            <MessageSquare />
            Chat da sala
            <Btn label="Fechar chat" onClick={() => C(false)}>
              <X />
            </Btn>
          </header>
          <article ref={log}>
            {!room.chat.length ? (
              <div className="empty">
                <div className="planet">
                  <Orbit />
                  <span>✦</span>✦
                </div>
                <strong>O chat está quietinho</strong>
                <p>
                  Mande uma mensagem para
                  <br />
                  começar a conversa.
                </p>
              </div>
            ) : (
              room.chat.map((m, i) => {
                const { label, compact, clock, iso } = messageTime(
                  m,
                  room.chat[i - 1],
                );
                return (
                  <React.Fragment
                    key={m.id + "-" + m.time + "-" + (m.file?.key || i)}
                  >
                    {label && (
                      <div
                        className="day-line"
                        role="separator"
                        aria-label={label}
                      >
                        {label}
                      </div>
                    )}
                    <div className={compact ? "message follow-up" : "message"}>
                      {compact ? (
                        <time
                          className="inline-time"
                          dateTime={iso}
                          aria-label={m.name + " às " + clock}
                        >
                          {clock}
                        </time>
                      ) : (
                        <Avatar n={m.avatar} />
                      )}
                      <div>
                        {!compact && (
                          <>
                            <strong style={{ color: colors[m.avatar] }}>
                              {m.name}
                            </strong>
                            <time dateTime={iso}>{clock}</time>
                          </>
                        )}
                        {m.text && (
                          <div className="body-text">
                            <Text body={m.text} />
                          </div>
                        )}
                        {m.file && <Attachment file={m.file} />}
                      </div>
                    </div>
                  </React.Fragment>
                );
              })
            )}
          </article>
          {picker && (
            <div className="picker">
              {emojis.map((e) => (
                <button
                  key={e}
                  onClick={() => {
                    T((draft + e).slice(0, 400));
                    E(false);
                  }}
                >
                  {e}
                </button>
              ))}
            </div>
          )}
          <input
            hidden
            type="file"
            ref={fileInput}
            accept="image/png,image/jpeg,image/gif,image/webp,video/mp4,video/webm,audio/webm,audio/ogg,audio/mpeg,audio/mp4"
            onChange={(e) => {
              chooseClip(e.target.files[0]);
              e.target.value = "";
            }}
          />
          {clip && (
            <div className="call-clip">
              {clip.file.type.startsWith("audio") ? (
                <audio
                  aria-label="Prévia do áudio"
                  controls
                  src={clip.preview}
                />
              ) : clip.file.type.startsWith("video") ? (
                <video muted playsInline src={clip.preview} />
              ) : (
                <img alt="" src={clip.preview} />
              )}
              {progress !== null ? (
                <div className="call-progress" role="status">
                  <progress value={progress} max={100} />
                  {progress}%
                </div>
              ) : (
                !clip.file.type.startsWith("audio") && (
                  <span>{clip.file.name}</span>
                )
              )}
              <Btn
                label="Remover anexo"
                onClick={() => {
                  transfer.current?.abort();
                  setClip(null);
                }}
              >
                <X />
              </Btn>
            </div>
          )}
          <form className="compose" onSubmit={send}>
            <Btn
              type="button"
              label="Anexar imagem, áudio ou vídeo"
              onClick={() => fileInput.current.click()}
            >
              <Paperclip />
            </Btn>
            <input
              disabled={progress !== null}
              placeholder="Enviar mensagem..."
              maxLength={400}
              value={draft}
              onChange={(e) => T(e.target.value)}
            />
            {!clip && (
              <VoiceNote
                key={room.id}
                attach={chooseClip}
                locked={progress !== null}
              />
            )}
            <Btn type="button" label="Emojis" onClick={() => E(!picker)}>
              <Smile />
            </Btn>
            <Btn label="Enviar">
              <SendHorizontal />
            </Btn>
          </form>
        </section>
      )}
      {dialog && (
        <Modal
          change={(i) => toggle(i, undefined, false, true)}
          {...{
            dialog,
            profile,
            room,
            people,
            noise,
            filter,
            toast,
            creating,
            song,
            h,
          }}
          start={(index, native) => {
            D("");
            toggle(2, index, native, true);
          }}
          close={() => D("")}
          save={(p) => {
            B(p);
            localStorage.showSong = String(p.songAudience === "server");
            localStorage.profile = JSON.stringify(p);
            socket.emit("profile", p);
          }}
        />
      )}
      {note && (
        <div className="toast" role="status">
          {note}
        </div>
      )}
    </div>
  );
}
function Modal({
  creating,
  song,
  h,
  change,
  dialog: d,
  start,
  profile,
  room,
  people,
  noise,
  filter,
  toast,
  close,
  save,
}) {
  const [locked, L] = useState(false),
    [temporary, Y] = useState(false),
    [bio, J] = useState(profile.bio || ""),
    [status, Q] = useState(profile.status || "Online"),
    [details, setDetails] = useState(() => initialDetails(profile)),
    [banner, W] = useState(profile.banner || "#29749a");
  const [shirt, wear] = useState(profile.shirt || 0),
    [hat, accessory] = useState(profile.hat || 0);
  const [photo, setPhoto] = useState(profile.photo || "");
  const edit = d === "Editar sala",
    custom = edit || d === "Criar sala",
    yt = d === "YouTube",
    invite = d === "Convidar amigos",
    settings = d === "Configurações",
    personal = d === "Meu perfil" || settings;
  const [name, set] = useState(personal ? profile.name : edit ? room.name : ""),
    [choice, pick] = useState(
      personal ? profile.avatar : edit ? room.theme : 0,
    );
  function submit(e) {
    e.preventDefault();
    if (yt) {
      let video;
      try {
        const url = new URL(name.trim());
        const host = url.hostname.replace(/^(www\.|m\.|music\.)/, "");
        if (host === "youtu.be") video = url.pathname.slice(1);
        if (host === "youtube.com")
          video = url.searchParams.get("v") || url.pathname.split("/")[2];
      } catch {}
      if (!video?.match(/^[\w-]{11}$/))
        return toast("Cole um link válido do YouTube.");
      socket.emit("media", { type: "youtube", video });
    } else if (personal || custom) {
      if (!name.trim()) return toast("Preencha o nome.");
      if (custom)
        socket.emit("custom", {
          id: edit ? room.id : null,
          name,
          theme: choice,
          mode: creating,
          locked,
          temporary,
        });
      else
        save({
          ...detailsForSave(details, profile),
          name: name.trim(),
          avatar: choice,
          photo,
          shirt,
          hat,
          bio,
          status,
          banner,
        });
    }
    close();
  }
  return (
    <div
      className="overlay"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <form className="modal" onSubmit={submit}>
        <h2>
          {d}
          <Btn label="Fechar" type="button" onClick={close}>
            <X />
          </Btn>
        </h2>
        {d === "Entrar por convite" ? (
          <Join toast={toast} />
        ) : d === "Qualidade da transmissão" ? (
          <Quality start={start} />
        ) : d === "Compartilhar tela" ? (
          <PhoneHelp toast={toast} close={close} />
        ) : invite ? (
          <Invite
            room={room}
            kind={room?.mode === "hotel" ? "hotel" : room ? "invite" : "server"}
            toast={toast}
          />
        ) : d === "Participantes" ? (
          people.map((p) => (
            <div key={p.id}>
              <div className="row">
                <Avatar n={p.avatar} photo={p.photo} />
                {p.name}
                {p.mic ? <Mic /> : <MicOff />}
              </div>
              {p.id !== socket.id && <Volumes p={p} room={room} />}
            </div>
          ))
        ) : (
          <>
            <label>
              {yt ? "Link do vídeo" : custom ? "Nome da sala" : "Seu nome"}
              <input
                autoFocus
                placeholder={yt ? "https://youtu.be/..." : "Nome"}
                value={name}
                maxLength={yt ? 600 : custom ? 24 : 22}
                onChange={(e) => set(e.target.value)}
              />
            </label>
            {personal && (
              <>
                <Wardrobe
                  avatar={choice}
                  {...{ shirt, hat, wear, accessory }}
                />
                <ProfileEditor
                  value={details}
                  set={setDetails}
                  profile={{
                    ...profile,
                    name,
                    avatar: choice,
                    shirt,
                    hat,
                    photo,
                  }}
                  status={status}
                  changeStatus={Q}
                  banner={banner}
                  changeBanner={W}
                  bio={bio}
                  changeBio={J}
                  role={h.me?.role}
                  song={song}
                  version={h.data.presenceVersion}
                />
              </>
            )}
            {personal && (
              <div className="devices">
                <ImageUpload
                  label="Foto do personagem"
                  hint="Imagem de até 8 MB"
                  preview={photo}
                  accept="image/*"
                  choose={(file) =>
                    thumbnail(file)
                      .then(setPhoto)
                      .catch(() => toast("Escolha uma imagem de até 8 MB."))
                  }
                />
                {photo && (
                  <button type="button" onClick={() => setPhoto("")}>
                    <img width="40" src={photo} /> Remover foto
                  </button>
                )}
              </div>
            )}
            {personal && (
              <div className="choices">
                {colors.map((v, i) => (
                  <Btn
                    label={"Avatar " + (i + 1)}
                    className={choice === i ? "active" : ""}
                    type="button"
                    key={i}
                    onClick={() => pick(i)}
                  >
                    <Avatar n={i} />
                  </Btn>
                ))}
              </div>
            )}
            {settings && (
              <>
                <VoiceSettings toast={toast} />
                <Devices change={change} toast={toast} />
                <button type="button" className="row" onClick={filter}>
                  <AudioLines />
                  Supressão de ruído{" "}
                  <span className={noise ? "yes" : ""}>
                    {noise ? "Ligada" : "Desligada"}
                  </span>
                </button>
                <p>
                  Quando a conexão direta falha, o áudio e o vídeo passam pelo
                  servidor da sala com qualidade reduzida. Usa o filtro do
                  navegador, com cancelamento de eco e ajuste automático de
                  volume quando disponíveis.
                </p>
              </>
            )}
            {custom && (
              <>
                {!edit && (
                  <div className="flags">
                    <label>
                      <input
                        type="checkbox"
                        checked={locked}
                        onChange={(e) => L(e.target.checked)}
                      />
                      Trancar sala
                    </label>
                    <label>
                      <input
                        type="checkbox"
                        checked={temporary}
                        onChange={(e) => Y(e.target.checked)}
                      />
                      Temporária
                    </label>
                  </div>
                )}
                <div className="themes">
                  {themes.map((v, i) => (
                    <button
                      type="button"
                      key={i}
                      className={"theme" + i + (choice === i ? " active" : "")}
                      onClick={() => pick(i)}
                    >
                      <Art sky />
                      {v}
                    </button>
                  ))}
                </div>
              </>
            )}
            {yt && (
              <p>
                Use os controles do YouTube para reproduzir ou pausar para todos
                na sala.
              </p>
            )}
            <button className="primary">
              {yt
                ? "Assistir juntos"
                : custom && !edit
                  ? "Criar sala"
                  : "Salvar"}
            </button>
          </>
        )}
      </form>
    </div>
  );
}
createRoot(document.getElementById("root")).render(
  <Portal>
    <Start>
      <App />
    </Start>
  </Portal>,
);
