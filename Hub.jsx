import { PeerProfile, StatusLine, WingNote } from "./Profile";
import { effect } from "./effects";
import {
  ChannelButton,
  useNavigation,
  NavigationBar,
  QuickFind,
  ResizePanel,
} from "./Navigation";
import builtins from "./sky-pack.json";
import { ImageUpload } from "./ImageUpload";
import { RemoteGif } from "./MediaPicker";
import { forgetServer, RailFolders } from "./ServerFolders";
import { Governance } from "./Governance";
import { Megaphone } from "lucide-react";
import {messageTime} from "./message-time.mjs";
import { Extras, Text } from "./Composer";
import { origin } from "./clients";
import { ask, Invite } from "./Portal";
import React, { useEffect, useRef, useState } from "react";
import {
  AtSign,
  Hash,
  Headphones,
  Users,
  UserPlus,
  Plus,
  MicOff,
  Mic,
  Volume2,
  Hotel,
  Clapperboard,
  Lock,
  Settings,
  ChevronDown,
  Search,
  Inbox,
  Pin,
  SendHorizontal,
  Paperclip,
  Smile,
  MoreHorizontal,
  PhoneOff,
  MessageCircle,
  Menu,
  X,
  Trash2,
  Reply,
  Pencil,
  BarChart3,
  ArrowLeft,
  StopCircle,
  BellOff,
  Check,
  Shield,
  Compass,
  Gamepad2,
  Link2,
} from "lucide-react";
import { socket, local } from "./call";
import { Groups } from "./Groups";
import "./hub.css";
export const action = (type, rest = {}) =>
  socket.emit("community:action", { type, ...rest });
const voiceTypes = [
  ["normal", "Calls", Volume2],
  ["scene", "Cenários", Clapperboard],
  ["hotel", "Hotel", Hotel],
];
const blank = { members: [], threads: [], roles: [], audit: [], reports: [] };
export function useHub(group) {
  const [assets, setAssets] = useState([]),
    [appearance, theme] = useState({}),
    [data, set] = useState(blank),
    [view, show] = useState(""),
    [unread, U] = useState({}),
    [silenced, silence] = useState(() =>
      JSON.parse(localStorage["mutedThreads:" + group] || "[]"),
    ),
    [pane, P] = useState(""),
    [focus, F] = useState(null),
    [notify, setNotify] = useState(
      localStorage.getItem("alerts:" + group) || "all",
    ),
    [welcome, setWelcome] = useState("");
  const currentData = useRef(data);
  currentData.current = data;
  const muted = useRef(silenced);
  muted.current = silenced;
  const alerts = useRef(notify);
  alerts.current = notify;
  const active = useRef(view);
  active.current = view;
  const go = (id) => {
    show(id);
    U((prev) => ({ ...prev, [id]: 0 }));
    P("");
    F(null);
  };
  useEffect(() => {
    function allowed(id) {
      const t = currentData.current.threads.find((t) => t.id === id);
      return (
        t &&
        !muted.current.includes(id) &&
        alerts.current !== "none" &&
        (alerts.current !== "dm" || t.members)
      );
    }
    const cue = (key, id) => {
      if (id && allowed(id)) effect(key);
    };
    socket.on("cue", cue);
    const changed = (id, seq, from) => {
      const d = currentData.current;
      if (from === d.me || !allowed(id)) return;
      if (id !== active.current)
        U((prev) => ({ ...prev, [id]: (prev[id] || 0) + 1 }));
    };
    let requested = false;
    const resetAssets = () => {
      requested = false;
      setAssets([]);
    };
    const changedAsset = ({ asset, removed }) =>
      setAssets((list) =>
        asset
          ? [...list.filter((a) => a.id !== asset.id), asset]
          : list.filter((a) => a.id !== removed),
      );
    socket.on("disconnect", resetAssets);
    socket.on("server:asset", changedAsset);
    const connected = (d) => {
      if (d.settingsVersion >= 3 && !requested) {
        requested = true;
        socket.timeout(12000).emit("server:assets", (err, items) => {
          if (err) requested = false;
          else setAssets(items);
        });
      }
      set(d);
      if (
        active.current &&
        active.current !== "friends" &&
        !d.threads.some((t) => t.id === active.current)
      ) {
        sessionStorage.removeItem("focusMessage");
        go("geral");
      }
      if (
        d.welcome &&
        localStorage.getItem("welcome:" + group + ":" + d.me) !== d.welcome
      )
        setWelcome(d.welcome);
      else setWelcome("");
      const saved = JSON.parse(localStorage.groups || "{}");
      if (sessionStorage.newGroup === group) {
        sessionStorage.removeItem("newGroup");
        if (saved[group]) {
          action("rename", { name: saved[group] });
          return;
        }
      }
      if (saved[group] !== d.name && !sessionStorage.newGroup)
        localStorage.groups = JSON.stringify({ ...saved, [group]: d.name });
    };
    const removed = (reason) => forgetServer(group, reason);
    socket.on("server:removed", removed);
    socket.on("community:appearance", theme);
    socket.on("community", connected);
    socket.on("opened", go);
    socket.on("thread:changed", changed);
    return () => {
      socket.off("cue", cue);
      socket.off("server:removed", removed);
      socket.off("disconnect", resetAssets);
      socket.off("server:asset", changedAsset);
      socket.off("community:appearance", theme);
      socket.off("community", connected);
      socket.off("opened", go);
      socket.off("thread:changed", changed);
    };
  }, []);
  const me = data.members.find((p) => p.uid === data.me),
    admin = ["Dono", "Moderador"].includes(me?.role);
  const who = (id) => data.members.find((v) => v.uid === id);
  const thread = data.threads.find((t) => t.id === view);
  const title = (t) =>
    t?.name ||
    t?.members
      ?.filter((x) => x !== data.me)
      .map((x) => who(x)?.name || "Visitante")
      .join(", ") ||
    "Mensagens";
  function dm(p) {
    action("dm", { ids: [p.uid] });
    P("");
  }
  const person = (p) => {
    F(p);
    P("person");
  };
  return {
    notify,
    silenced,
    markRead(id) {
      U((prev) => ({ ...prev, [id]: 0 }));
    },
    toggleMute(id) {
      const next = silenced.includes(id)
        ? silenced.filter((v) => v !== id)
        : [...silenced, id];
      silence(next);
      localStorage["mutedThreads:" + group] = JSON.stringify(next);
      U((prev) => ({ ...prev, [id]: 0 }));
    },
    changeAlerts(value) {
      setNotify(value);
      localStorage.setItem("alerts:" + group, value);
      if (value !== "all") U({});
    },
    welcome,
    dismissWelcome() {
      localStorage.setItem("welcome:" + group + ":" + data.me, welcome);
      setWelcome("");
    },
    assets,
    media: React.useMemo(
      () => (data.settingsVersion >= 3 ? [...assets, ...builtins] : assets),
      [assets, data.settingsVersion],
    ),
    appearance,
    data,
    me,
    admin,
    who,
    group,
    title,
    thread,
    view,
    go,
    pane,
    P,
    person,
    focus,
    dm,
    unread,
  };
}
const palette = [
  "#9977ec",
  "#dc8a57",
  "#3aac85",
  "#d06595",
  "#5783dc",
  "#c99a4d",
];
function Badge({ p }) {
  return (
    <span
      className="hub-avatar"
      style={{ background: palette[p?.avatar || 0] }}
    >
      {p?.photo ? (
        <img
          style={{ width: "100%", height: "100%", borderRadius: "50%" }}
          alt=""
          src={p.photo}
        />
      ) : (
        p?.name?.[0]?.toUpperCase() || "?"
      )}
      <i data-state={p?.online ? p.status : "Offline"} />
    </span>
  );
}
function IconButton({ label, children, ...props }) {
  return (
    <button type="button" title={label} aria-label={label} {...props}>
      {children}
    </button>
  );
}
function Person({ p, h }) {
  return (
    <button
      className="directory-person"
      onContextMenu={(e) => {
        e.preventDefault();
        h.person(p);
      }}
      onClick={() => h.person(p)}
    >
      <Badge p={p} />
      <b style={{ color: p.color }}>
        {p.name}
        <StatusLine p={p} />
        {p.activity && (
          <small className="roster-song">
            <WingNote /> {p.activity}
          </small>
        )}
      </b>
      {p.role === "Dono" && <Shield />}
    </button>
  );
}
export function Sidebar({
  visit,
  visitRoom,
  deck,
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
}) {
  const { data, view, go, title, me, admin, unread, group } = h;
  const navigation = useNavigation({ h, visit, visitRoom, rooms, P });
  const direct = view === "friends" || h.thread?.members;
  const saved = JSON.parse(localStorage.groups || "{}");
  const choose = (id) => {
    go(id);
    P("");
  };
  const nav = (id, label, icon) => (
    <ChannelButton
      h={h}
      id={id}
      label={label}
      dismiss={() => P("")}
      key={id}
      className={
        "channel" +
        (view === id ? " selected" : "") +
        (unread[id] ? " has-new" : "")
      }
      onClick={() => choose(id)}
    >
      {icon}
      <b>{label}</b>
      {!!unread[id] && <em>{unread[id]}</em>}
    </ChannelButton>
  );
  const thread = (t) =>
    nav(
      t.id,
      title(t),
      t.members ? (
        t.members.length > 2 ? (
          <Users />
        ) : (
          <Badge p={h.who(t.members.find((x) => x !== data.me))} />
        )
      ) : t.restricted ? (
        <Lock />
      ) : t.announcement ? (
        <Megaphone />
      ) : (
        <Hash />
      ),
    );
  return (
    <>
      {navigation.search && (
        <QuickFind
          {...{ h, room, rooms, join, open, P, visitRoom }}
          close={() => navigation.find(false)}
        />
      )}
      <div
        className={
          "hub-shell " +
          (panel === "rooms" ? "visible" : "") +
          (navigation.collapsed ? " compact-nav" : "")
        }
      >
        <div className="rail">
          {navigation.collapsed && (
            <NavigationBar navigation={navigation} compact />
          )}
          <IconButton
            label="Início"
            onClick={async () => {
              if (!room || (await ask("Sair da chamada e voltar ao início?")))
                location.assign("/");
            }}
          >
            <Compass />
          </IconButton>
          <IconButton
            label="Mensagens diretas"
            className={direct ? "current" : ""}
            onClick={() => {
              go("friends");
              P("rooms");
            }}
          >
            <img alt="" src="/planet.svg" />
            {data.threads.some((t) => t.members && unread[t.id]) && <i />}
          </IconButton>
          <hr />
          <RailFolders
            group={group}
            list={Object.entries({
              ...saved,
              [group]: data.name || "Orbit",
            })}
            render={([id, name], i) => (
              <IconButton
                key={id}
                label={name}
                className={id === group && !direct ? "current" : ""}
                style={{ "--tint": palette[i % 6] }}
                onClick={async () => {
                  if (id === group) {
                    go("geral");
                    P("rooms");
                  } else if (
                    !room ||
                    (await ask("Trocar de grupo e sair da chamada?"))
                  )
                    location.assign("/?grupo=" + id);
                }}
              >
                {id === group && h.appearance.icon ? (
                  <img
                    style={{ borderRadius: "inherit" }}
                    alt=""
                    src={h.appearance.icon}
                  />
                ) : (
                  name
                    .split(/\s+/)
                    .filter((x) => x.length > 2)
                    .slice(0, 2)
                    .map((x) => x[0])
                    .join("")
                    .toUpperCase() || name[0]
                )}
              </IconButton>
            )}
          />
          <Groups group={group} rail />
          <IconButton
            label="Chamada direta P2P"
            onClick={async () => {
              if (
                !room ||
                (await ask("Sair da sala e abrir a chamada direta?"))
              )
                location.assign("/?direta");
            }}
          >
            <Headphones />
          </IconButton>
          <IconButton
            label="Entrar por convite"
            onClick={() => open("Entrar por convite")}
          >
            <Link2 />
          </IconButton>
        </div>
        <aside className="space-nav">
          <button
            className="group-title"
            style={
              !direct && h.appearance.banner
                ? {
                    backgroundImage:
                      "linear-gradient(90deg,#111123ed,#14132780),url(" +
                      h.appearance.banner +
                      ")",
                    backgroundSize: "cover",
                    backgroundPosition: "center",
                    height: 92,
                    flexShrink: 0,
                  }
                : undefined
            }
            onClick={() => {
              P("");
              h.P(direct ? "newdm" : "manage");
            }}
          >
            <b>{direct ? "Mensagens diretas" : data.name || "Orbit"}</b>
            {direct ? <Plus /> : <ChevronDown />}
          </button>
          <NavigationBar navigation={navigation} />
          <nav>
            {!direct && h.welcome && (
              <div className="server-welcome">
                <IconButton
                  label="Dispensar boas-vindas"
                  onClick={h.dismissWelcome}
                >
                  <X />
                </IconButton>
                <strong>Boas-vindas</strong>
                {h.welcome}
              </div>
            )}
            {direct ? (
              <>
                {nav("friends", "Amigos", <Users />)}
                <div className="section">
                  Conversas
                  <IconButton
                    label="Nova mensagem"
                    onClick={() => h.P("newdm")}
                  >
                    <Plus />
                  </IconButton>
                </div>
                {data.threads.filter((t) => t.members).map(thread)}
                {!data.threads.some((t) => t.members) && (
                  <small className="hint">
                    Comece uma conversa com alguém do seu grupo.
                  </small>
                )}
                <button className="channel" onClick={() => choose("geral")}>
                  <ArrowLeft />
                  Voltar ao grupo
                </button>
              </>
            ) : (
              <>
                <button
                  className="channel shortcuts"
                  onClick={() => choose("friends")}
                >
                  <MessageCircle /> Mensagens diretas
                </button>
                {[
                  ...new Set(
                    data.threads
                      .filter((t) => !t.members)
                      .map((t) => t.category),
                  ),
                ].map((cat) => (
                  <React.Fragment key={cat}>
                    <div className="section">
                      <ChevronDown />
                      {cat}
                      {admin && (
                        <IconButton
                          label={"Criar canal em " + cat}
                          onClick={() => h.P("text:" + cat)}
                        >
                          <Plus />
                        </IconButton>
                      )}
                    </div>
                    {data.threads
                      .filter((t) => !t.members && t.category === cat)
                      .map(thread)}
                  </React.Fragment>
                ))}
                {voiceTypes.map(([mode, name, Icon]) => (
                  <React.Fragment key={mode}>
                    <div className="section">
                      <ChevronDown />
                      {name}
                      {admin && (
                        <IconButton
                          label={
                            mode === "scene" ? "Criar sala" : "Criar em " + name
                          }
                          onClick={() => open("Criar sala", mode)}
                        >
                          <Plus />
                        </IconButton>
                      )}
                    </div>
                    {rooms
                      .filter((v) => (v.mode || "scene") === mode)
                      .map((v) => (
                        <React.Fragment key={v.id}>
                          <button
                            className={
                              "channel " +
                              (room?.id === v.id && !view ? "selected" : "")
                            }
                            title={v.name}
                            onClick={() => {
                              go("");
                              join(v.id);
                            }}
                          >
                            <Icon />
                            <b>{v.name}</b>
                            {(v.locked || v.restricted) && <Lock />}
                            {!!v.count && (
                              <small>
                                {v.count}/{v.capacity}
                              </small>
                            )}
                          </button>
                          {room?.id === v.id && deck.d?.token && (
                            <button
                              className="person sky-person"
                              onClick={() => {
                                P("");
                                deck.show(true);
                              }}
                            >
                              <Headphones />
                              <b>
                                {deck.d.queue[0].kind === "video" && !deck.d.queue[0].music
                                  ? "Orbit Vídeo"
                                  : "Orbit Música"}
                              </b>
                              <em>BOT</em>
                            </button>
                          )}
                          {room?.id === v.id &&
                            people.map((p) => (
                              <button
                                className="person"
                                key={p.id}
                                onClick={() =>
                                  open(
                                    p.id === socket.id
                                      ? "Meu perfil"
                                      : "Participantes",
                                  )
                                }
                              >
                                <Avatar n={p.avatar} photo={p.photo} />
                                <b>{p.name}</b>
                                {p.mic ? <Mic /> : <MicOff />}
                              </button>
                            ))}
                        </React.Fragment>
                      ))}
                  </React.Fragment>
                ))}
              </>
            )}
          </nav>
          {room && (
            <div className="voice-dock">
              <button onClick={() => choose("")}>
                <Headphones />
                <b>
                  Voz conectada<small>{room.name}</small>
                </b>
              </button>
              <IconButton label="Desconectar voz" onClick={leave}>
                <PhoneOff />
              </IconButton>
            </div>
          )}
          <div className="account">
            <button onClick={() => open("Meu perfil")}>
              <Avatar n={profile.avatar} photo={profile.photo} />
              <b>
                {profile.name}
                <small>
                  {online ? me?.status || "Online" : "Reconectando"}
                </small>
                {me && <StatusLine p={me} />}
              </b>
            </button>
            {room && (
              <IconButton label="Alternar microfone" onClick={() => toggle(0)}>
                {local[0] ? <Mic /> : <MicOff />}
              </IconButton>
            )}
            <IconButton
              label="Preferências"
              onClick={() => open("Configurações")}
            >
              <Settings />
            </IconButton>
          </div>
        </aside>
        <ResizePanel panel="channels" label="Largura dos canais" />
      </div>
      <Manage {...{ h, room, rooms, open, join }} />
    </>
  );
}
function ServerAppearance({ h }) {
  const [draft, update] = useState({
    icon: "",
    banner: "",
    description: "",
    ...h.appearance,
  });
  const [busy, wait] = useState(false);
  const [message, show] = useState("");
  async function upload(key, file) {
    if (!file) return;
    wait(true);
    show("");
    let bitmap;
    try {
      if (file.size > 10000000 || !/^image\/(jpeg|png|webp)$/.test(file.type))
        throw Error("Escolha uma imagem JPG, PNG ou WebP de até 10 MB.");
      bitmap = await createImageBitmap(file);
      const canvas = document.createElement("canvas");
      const banner = key === "banner";
      const w = (canvas.width = banner ? 560 : 112);
      const h = (canvas.height = banner ? 200 : 112);
      const scale = Math.max(w / bitmap.width, h / bitmap.height);
      const width = bitmap.width * scale,
        height = bitmap.height * scale;
      canvas
        .getContext("2d")
        .drawImage(bitmap, (w - width) / 2, (h - height) / 2, width, height);
      for (const q of [0.86, 0.72, 0.55, 0.38, 0.22]) {
        const src = canvas.toDataURL("image/jpeg", q);
        if (src.length < (banner ? 48000 : 12000)) {
          update((d) => ({ ...d, [key]: src }));
          return;
        }
      }
      throw Error("Escolha uma imagem com menos detalhes.");
    } catch (e) {
      show(e.name === "Error" ? e.message : "Não foi possível abrir a imagem.");
    } finally {
      bitmap?.close();
      wait(false);
    }
  }
  async function save() {
    wait(true);
    try {
      const result = await socket
        .timeout(6000)
        .emitWithAck("community:appearance", draft);
      show(result.error || "Aparência salva");
    } catch {
      show("Falha ao salvar. Confira a conexão e tente novamente.");
    } finally {
      wait(false);
    }
  }
  return (
    <details className="server-design">
      <summary>Personalizar servidor</summary>
      <div
        className="server-sample"
        style={
          draft.banner
            ? {
                backgroundImage:
                  "linear-gradient(90deg,#111123c9,#14132770),url(" +
                  draft.banner +
                  ")",
              }
            : undefined
        }
      >
        <img src={draft.icon || "/planet.svg"} alt="" />
        <strong>{h.data.name}</strong>
      </div>
      <p>O ícone, o banner e a descrição ficam visíveis nos convites.</p>
      {["icon", "banner"].map((key) => (
        <div key={key}>
          <ImageUpload
            label={key === "icon" ? "Ícone" : "Banner"}
            hint="PNG, JPG ou WebP de até 10 MB"
            disabled={busy}
            preview={draft[key]}
            choose={(file) => upload(key, file)}
          />
          {draft[key] && (
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                update((d) => ({ ...d, [key]: "" }));
                show("");
              }}
            >
              Remover {key === "icon" ? "ícone" : "banner"}
            </button>
          )}
        </div>
      ))}
      <label>
        Descrição
        <textarea
          disabled={busy}
          rows={3}
          maxLength={180}
          value={draft.description}
          onChange={(e) => {
            update({ ...draft, description: e.target.value });
            show("");
          }}
        />
      </label>
      <button type="button" disabled={busy} onClick={save}>
        {busy ? "Aguarde…" : "Salvar aparência"}
      </button>
      <span role="status">{message}</span>
    </details>
  );
}
function Manage({ h, room, rooms, open, join }) {
  const { pane, P, me, admin, data, focus } = h;
  const peer = focus && (h.who(focus.uid) || (focus.shared && focus)),
    [name, N] = useState(""),
    [cat, K] = useState(""),
    [ids, I] = useState([]);
  useEffect(() => {
    N("");
    K(pane.split(":")[1] || "Conversas");
    I([]);
  }, [pane]);
  if (!pane) return null;
  const close = () => P(""),
    run = (type, opts) => {
      action(type, opts);
      close();
    };
  const members = data.members.filter((p) => p.uid !== data.me);
  if (data.settingsVersion && !["person", "newdm"].includes(pane))
    return (
      <Governance
        key={pane}
        h={h}
        rooms={rooms}
        renderPerson={(p) => <Person p={p} h={h} />}
        overview={
          <>
            {h.appearance.description && <p>{h.appearance.description}</p>}
            {admin && (
              <>
                <ServerAppearance h={h} />
                <label>
                  Nome do servidor
                  <input
                    maxLength={32}
                    placeholder={data.name}
                    value={name}
                    onChange={(e) => N(e.target.value)}
                  />
                </label>
                <button
                  disabled={!name.trim()}
                  onClick={() => run("rename", { name })}
                >
                  Renomear grupo
                </button>
              </>
            )}
            <h3>Notificações</h3>
            <label>
              Indicadores de mensagens neste dispositivo
              <select
                value={h.notify}
                onChange={(e) => h.changeAlerts(e.target.value)}
              >
                <option value="all">Todas as conversas</option>
                <option value="dm">Apenas mensagens diretas</option>
                <option value="none">Silenciar indicadores</option>
              </select>
            </label>
            <h3>Acesso ao servidor</h3>
            <p>
              O servidor pode armazenar mensagens recentes. Anexos são
              temporários. O link do grupo dá acesso aos canais públicos.
            </p>
            <div className="gov-actions">
              <button
                onClick={() => {
                  close();
                  open("Convidar amigos");
                }}
              >
                <UserPlus />
                Convidar amigos
              </button>
              <button onClick={() => P("newdm")}>Criar conversa privada</button>
              {admin && room && (
                <button
                  onClick={() => {
                    socket.emit("voice:lock");
                    close();
                  }}
                >
                  {room.locked ? "Destrancar" : "Trancar"} {room.name}
                </button>
              )}
            </div>
          </>
        }
      />
    );
  return (
    <div
      className="overlay hub-modal"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div className="modal">
        <h2>
          {pane === "person"
            ? "Perfil"
            : pane === "manage"
              ? "Configurar grupo"
              : pane === "newdm"
                ? "Nova conversa"
                : "Criar canal de texto"}
          <IconButton label="Fechar" onClick={close}>
            <X />
          </IconButton>
        </h2>
        <div className="devices">
          {pane.startsWith("text:") && (
            <>
              <label>
                Categoria
                <input
                  value={cat}
                  maxLength={24}
                  onChange={(e) => K(e.target.value)}
                />
              </label>
              <input
                aria-label="Nome do canal"
                placeholder="Nome do canal"
                value={name}
                maxLength={32}
                onChange={(e) => N(e.target.value)}
              />
              <button
                disabled={!name.trim()}
                onClick={() => run("text", { name, category: cat })}
              >
                Criar canal
              </button>
            </>
          )}
          {pane === "newdm" && (
            <>
              {members.length === 0 && (
                <p>
                  Ninguém mais está no grupo. Envie um convite para começar.
                </p>
              )}
              {members.map((p) => (
                <button
                  key={p.uid}
                  onClick={() =>
                    I(
                      ids.includes(p.uid)
                        ? ids.filter((x) => x !== p.uid)
                        : [...ids, p.uid],
                    )
                  }
                >
                  <Badge p={p} />
                  {p.name}
                  {ids.includes(p.uid) && <Check />}
                </button>
              ))}
              {ids.length > 1 && (
                <input
                  value={name}
                  aria-label="Nome do grupo privado"
                  placeholder="Nome do grupo privado"
                  onChange={(e) => N(e.target.value)}
                />
              )}
              <button
                disabled={!ids.length || ids.length > 9}
                onClick={() => run("dm", { name, ids })}
              >
                Criar conversa
              </button>
            </>
          )}
          {pane === "manage" && (
            <>
              {h.appearance.description && <p>{h.appearance.description}</p>}
              <label className="server-alert-choice">
                Indicadores de mensagens neste dispositivo
                <select
                  value={h.notify}
                  onChange={(e) => h.changeAlerts(e.target.value)}
                >
                  <option value="all">Todas as conversas</option>
                  <option value="dm">Apenas mensagens diretas</option>
                  <option value="none">Silenciar indicadores</option>
                </select>
              </label>
              {admin && <ServerAppearance h={h} />}
              <p>
                O servidor pode armazenar mensagens recentes. Anexos são
                temporários. O link do grupo dá acesso aos canais públicos.
              </p>
              <button onClick={() => open("Convidar amigos")}>
                <UserPlus />
                Convidar amigos
              </button>
              <button onClick={() => P("newdm")}>Criar conversa privada</button>
              {admin && (
                <>
                  <input
                    aria-label="Nome do grupo ou cargo"
                    placeholder="Nome do grupo ou cargo"
                    value={name}
                    onChange={(e) => N(e.target.value)}
                  />
                  <button
                    disabled={!name.trim()}
                    onClick={() => run("rename", { name })}
                  >
                    Renomear grupo
                  </button>
                  {me.role === "Dono" && !data.settingsVersion && (
                    <button
                      disabled={!name.trim()}
                      onClick={() => run("role", { name })}
                    >
                      Criar cargo
                    </button>
                  )}
                  <button onClick={() => P("text:Conversas")}>
                    Criar canal de texto
                  </button>
                  {room && (
                    <button
                      onClick={() => {
                        socket.emit("voice:lock");
                        close();
                      }}
                    >
                      {room.locked ? "Destrancar" : "Trancar"} {room.name}
                    </button>
                  )}

                  <strong>Registro da moderação</strong>
                  {[...data.reports, ...data.audit].map((v, i) => (
                    <p key={i}>
                      {v.name} · {v.action}
                    </p>
                  ))}
                </>
              )}
              <strong>Membros</strong>
              {members.map((p) => (
                <Person key={p.uid} p={p} h={h} />
              ))}
            </>
          )}
          {peer && pane === "person" && (
            <>
              <PeerProfile
                key={peer.uid}
                peer={peer}
                hub={h}
                room={room}
                join={join}
              />
              {peer.uid !== me?.uid && (
                <>
                  {!peer.blocked && (
                    <div className="peer-actions">
                      {peer.online && (
                        <button
                          onClick={() =>
                            window.dispatchEvent(
                              new CustomEvent("sky-call", {
                                detail: { to: peer.uid },
                              }),
                            )
                          }
                        >
                          <Headphones />
                          Ligar
                        </button>
                      )}
                      <button onClick={() => h.dm(peer)}>
                        <MessageCircle />
                        Mensagem direta
                      </button>
                      <button onClick={() => run("friend", { to: peer.uid })}>
                        {peer.friend === "ok"
                          ? "Desfazer amizade"
                          : peer.friend === me.uid
                            ? "Cancelar solicitação"
                            : peer.friend
                              ? "Aceitar amizade"
                              : "Adicionar amigo"}
                      </button>
                    </div>
                  )}
                  <details className="peer-extra" open={peer.blocked}>
                    <summary>Privacidade e denúncia</summary>
                    <button onClick={() => run("block", { to: peer.uid })}>
                      {peer.blocked ? "Desbloquear" : "Bloquear"}
                    </button>
                    <input
                      aria-label="Motivo da denúncia"
                      placeholder="Motivo da denúncia"
                      maxLength={32}
                      value={name}
                      onChange={(e) => N(e.target.value)}
                    />
                    <button
                      disabled={!name.trim()}
                      onClick={() => run("report", { to: peer.uid, name })}
                    >
                      Denunciar à moderação
                    </button>
                  </details>
                  {(me.role === "Dono" ||
                    peer.canModerate ||
                    (!data.settingsVersion && admin)) && (
                    <details className="peer-extra">
                      <summary>Cargo e moderação</summary>
                      {me.role === "Dono" && (
                        <select
                          aria-label="Cargo"
                          value={peer.role}
                          onChange={(e) =>
                            run("assign", {
                              to: peer.uid,
                              name: e.target.value,
                            })
                          }
                        >
                          {["Membro", "Moderador", ...data.roles].map((r) => (
                            <option key={r}>{r}</option>
                          ))}
                        </select>
                      )}
                      {(data.settingsVersion
                        ? peer.canModerate
                        : admin && peer.role !== "Dono") && (
                        <>
                          {["mute", "kick", "ban"].map((type, i) => (
                            <button
                              key={type}
                              onClick={async () => {
                                if (
                                  i === 0 ||
                                  (await ask("Remover " + peer.name + "?"))
                                )
                                  run(type, { to: peer.uid });
                              }}
                            >
                              {
                                [
                                  peer.muted
                                    ? "Reativar chat"
                                    : "Silenciar no chat",
                                  "Expulsar",
                                  "Suspender neste dispositivo",
                                ][i]
                              }
                            </button>
                          ))}
                        </>
                      )}
                    </details>
                  )}
                </>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
function Directory({ h }) {
  const [filter, set] = useState("Todos"),
    [search, Q] = useState("");
  const list = h.data.members.filter(
    (v) =>
      v.uid !== h.data.me &&
      v.name.toLowerCase().includes(search.toLowerCase()) &&
      (filter === "Todos" ||
        (filter === "Online" && v.online) ||
        (filter === "Amigos" && v.friend === "ok") ||
        (filter === "Recebidas" && v.friend === v.uid) ||
        (filter === "Enviadas" && v.friend === h.data.me) ||
        (filter === "Bloqueados" && v.blocked)),
  );
  return (
    <div className="directory">
      <div className="tabs">
        {[
          "Todos",
          "Online",
          "Amigos",
          "Recebidas",
          "Enviadas",
          "Bloqueados",
        ].map((v) => (
          <button
            key={v}
            className={v === filter ? "selected" : ""}
            onClick={() => set(v)}
          >
            {v}
          </button>
        ))}
      </div>
      <label className="find">
        <Search />
        <input
          placeholder="Buscar pessoas"
          value={search}
          onChange={(e) => Q(e.target.value)}
        />
      </label>
      <h3>
        {filter} · {list.length}
      </h3>
      {list.map((p) => (
        <div key={p.uid}>
          <Person p={p} h={h} />
          <span>{p.role}</span>
          <IconButton label={"Conversar com " + p.name} onClick={() => h.dm(p)}>
            <MessageCircle />
          </IconButton>
        </div>
      ))}
      {!list.length && (
        <div className="friend-empty">
          <Users />
          <h2>Sua turma aparece aqui</h2>
          <p>Convide alguém para o grupo ou escolha outro filtro.</p>
        </div>
      )}
    </div>
  );
}
export function HubView({ h, P, room, open }) {
  const [share, S] = useState(),
    [notice, N] = useState("");
  const { view, thread, title, go } = h,
    [members, M] = useState(innerWidth > 1100);
  const direct = thread?.members;
  return (
    <main className="hub-content">
      {share && (
        <div className="sky-mask">
          <div className="sky-card">
            <h2>Compartilhar</h2>
            <Invite key={share.kind} {...share} toast={N} />
            <p>{notice}</p>
            <button
              onClick={() => {
                S(null);
                N("");
              }}
            >
              Fechar
            </button>
          </div>
        </div>
      )}
      <header>
        <IconButton label="Menu de canais" onClick={() => P("rooms")}>
          <Menu />
        </IconButton>
        {view === "friends" ? <Users /> : direct ? <AtSign /> : <Hash />}
        <b>{view === "friends" ? "Amigos" : title(thread)}</b>
        {room && (
          <button className="return-call" onClick={() => go("")}>
            <Headphones />
            {room.name}
          </button>
        )}
        {direct && (
          <IconButton
            label="Ligar para a conversa"
            onClick={() =>
              window.dispatchEvent(
                new CustomEvent("sky-call", { detail: { thread: thread.id } }),
              )
            }
          >
            <Headphones />
          </IconButton>
        )}
        {thread && h.admin && h.data.settingsVersion && !direct && (
          <IconButton
            label="Editar canal"
            onClick={() => h.P("edit:" + thread.id)}
          >
            <Settings />
          </IconButton>
        )}
        {!direct && !thread?.restricted && (
          <IconButton
            label={thread ? "Compartilhar canal" : "Compartilhar meu perfil"}
            onClick={() =>
              S(
                thread
                  ? { kind: "channel", target: thread.id }
                  : { kind: "user", target: h.data.me },
              )
            }
          >
            <Link2 />
          </IconButton>
        )}
        <IconButton label="Nova conversa" onClick={() => h.P("newdm")}>
          <UserPlus />
        </IconButton>
        {thread && (
          <IconButton label="Membros do canal" onClick={() => M(!members)}>
            <Users />
          </IconButton>
        )}
      </header>
      <div className="hub-body">
        {view === "friends" ? (
          <Directory h={h} />
        ) : thread ? (
          <Thread
            key={
              thread.id +
              ":" +
              thread.permissions?.post +
              ":" +
              thread.permissions?.files
            }
            h={h}
            share={S}
          />
        ) : (
          <div className="friend-empty">Conectando ao canal…</div>
        )}
        {members && thread && (
          <>
            <ResizePanel panel="members" label="Largura dos participantes" />
            <div className="member-list">
              <h3>Participantes</h3>
              {h.data.members
                .filter((p) =>
                  direct
                    ? direct.includes(p.uid)
                    : p.online || p.uid === h.data.me,
                )
                .map((p) => (
                  <Person h={h} p={p} key={p.uid} />
                ))}
            </div>
          </>
        )}
      </div>
      {room && (
        <button className="mobile-dock" onClick={() => go("")}>
          <Headphones />
          Voltar para {room.name}
        </button>
      )}
    </main>
  );
}
function Thread({ h, share }) {
  const { thread: t, data, who } = h,
    id = t.id;
  const canWrite = t.permissions?.post !== false,
    canAttach = t.permissions?.files !== false;
  const [rows, R] = useState([]),
    [draft, D] = useState(""),
    [file, F] = useState(),
    [reply, J] = useState(),
    [edit, E] = useState(),
    [options, O] = useState(null),
    [query, Q] = useState(""),
    [pins, A] = useState(false),
    [typing, T] = useState(""),
    [gif, pickGif] = useState(null),
    [emoji, K] = useState();
  const end = useRef(),
    input = useRef(),
    upload = useRef(),
    last = useRef(0),
    stick = useRef(true);
  const write = (op, v) => socket.emit("thread:write", { op, id, ...v });
  useEffect(() => {
    let timer;
    const read = (k) => {
      if (k === id) socket.emit("thread:read", id);
    };
    const history = (k, items) => {
      if (k === id) {
        if (sessionStorage.focusMessage) {
          Q("");
          A(false);
        }
        R(items);
      }
    };
    const type = (k, uid) => {
      if (k !== id || uid === data.me) return;
      T(uid);
      clearTimeout(timer);
      timer = setTimeout(() => T(""), 2100);
    };
    socket.on("thread:history", history);
    socket.on("thread:changed", read);
    socket.on("thread:typing", type);
    socket.on("community", onConnect);
    function onConnect() {
      read(id);
    }
    read(id);
    return () => {
      clearTimeout(timer);
      socket.off("thread:history", history);
      socket.off("thread:changed", read);
      socket.off("thread:typing", type);
      socket.off("community", onConnect);
    };
  }, [id]);
  useEffect(() => {
    const target =
      sessionStorage.focusMessage &&
      document.getElementById(sessionStorage.focusMessage);
    if (target) {
      target.scrollIntoView({ block: "center" });
      target.animate(
        [{ backgroundColor: "#255376" }, { backgroundColor: "transparent" }],
        { duration: 2400 },
      );
      sessionStorage.removeItem("focusMessage");
    } else if (stick.current) end.current?.scrollIntoView();
  }, [rows]);
  const clear = () => {
    pickGif(null);
    E(null);
    J(null);
    F(null);
    O(null);
    D("");
    K(null);
  };
  const send = (e) => {
    e.preventDefault();
    if (progress !== null || !socket.connected || (!draft.trim() && !file))
      return;
    if (options && options.filter((x) => x.trim()).length < 2) return;
    write(edit ? "edit" : "send", {
      mid: edit?.mid,
      text: draft,
      giphy: gif || undefined,
      reply: reply?.mid,
      file,
      options,
    });
    stick.current = true;
    clear();
  };
  const swipe = useRef();
  const controller = useRef(),
    [progress, G] = useState(null),
    [failure, H] = useState(null);
  useEffect(() => () => controller.current?.abort(), []);
  async function attach(f) {
    if (!canAttach || !f || edit) return;
    controller.current?.abort();
    const abort = (controller.current = new AbortController());
    G(0);
    H(null);
    F(null);
    let url;
    try {
      const key = await socket.timeout(10000).emitWithAck("file:start", {
        id,
        name: f.name,
        type: f.type,
        size: f.size,
      });
      if (!key)
        throw Error(
          "Verifique o tamanho, as permissões e o espaço disponível.",
        );
      url = origin + "/api/attachment/" + key;
      for (let offset = 0; offset < f.size; offset += 1048576) {
        const chunk = f.slice(offset, offset + 1048576);
        const r = await fetch(url + "/" + offset, {
          method: "PUT",
          body: chunk,
          signal: abort.signal,
        });
        if (!r.ok) throw Error("Envio interrompido.");
        G(Math.round(((offset + chunk.size) * 100) / f.size));
      }
      F({ key, name: f.name });
    } catch (e) {
      if (url) fetch(url, { method: "DELETE" }).catch(() => {});
      if (!abort.signal.aborted) H({ file: f, message: e.message });
    } finally {
      if (controller.current === abort) G(null);
    }
  }
  return (
    <div
      className="thread"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        attach(e.dataTransfer.files[0]);
      }}
      onPaste={(e) => {
        if (e.clipboardData.files.length) {
          e.preventDefault();
          attach(e.clipboardData.files[0]);
        }
      }}
    >
      <div className="thread-tools">
        <IconButton
          label="Fixadas"
          className={pins ? "selected" : ""}
          onClick={() => A(!pins)}
        >
          <Pin />
        </IconButton>
        <label className="find">
          <Search />
          <input
            placeholder="Buscar mensagens"
            value={query}
            onChange={(e) => Q(e.target.value)}
          />
        </label>
      </div>
      <div
        className="scrollback"
        onScroll={(e) => {
          const a = e.currentTarget;
          stick.current = a.scrollTop + a.clientHeight >= a.scrollHeight - 60;
        }}
      >
        <div className="begin">
          {t.members ? <MessageCircle /> : <Hash />}
          <h2>{h.title(t)}</h2>
          {t.members
            ? "Somente os participantes têm acesso à conversa."
            : t.announcement
              ? "Canal de anúncios"
              : t.restricted
                ? "Canal de acesso restrito"
                : "Aqui começa a conversa do canal."}
          {t.until > 0 && (
            <p>Disponível até {new Date(t.until).toLocaleString("pt-BR")}</p>
          )}
        </div>
        {rows
          .filter(
            (m) =>
              (!pins || m.pin) &&
              (m.body + " " + m.name)
                .toLowerCase()
                .includes(query.toLowerCase()),
          )
          .map((m,index,visible) => {
            const {label,compact,clock,iso}=messageTime(m,visible[index-1]);
            const mine = m.uid === data.me,
              peer = who(m.uid),
              act = (op, v) => write(op, { mid: m.mid, ...v });
            return (
              <React.Fragment key={m.mid}>
                {label&&<div className="day-line" role="separator" aria-label={label}>{label}</div>}
              <div
                className={compact?"post follow-up":"post"}
                id={m.mid}
                onTouchStart={(e) => (swipe.current = e.touches[0])}
                onTouchEnd={(e) => {
                  const a = swipe.current,
                    b = e.changedTouches[0];
                  if (
                    canWrite &&
                    a &&
                    b.clientX - a.clientX > 70 &&
                    Math.abs(b.clientY - a.clientY) < 30
                  ) {
                    clear();
                    J(m);
                    input.current.focus();
                  }
                }}
              >
                {compact?<time className="inline-time" dateTime={iso} aria-label={m.name+" às "+clock}>{clock}</time>:<button onClick={() => peer && h.person(peer)}>
                  <Badge p={peer || m} />
                </button>}
                <div>
                  {!compact&&<><strong style={{ color: peer?.color || palette[m.avatar] }}>{m.name}</strong>
                  <time dateTime={iso} title={new Date(m.time).toLocaleString("pt-BR")}>{clock}</time></>}
                  {m.pin && " 📌"}
                  {m.reply && (
                    <button
                      className="quote"
                      onClick={() =>
                        document.getElementById(m.reply.mid)?.scrollIntoView({
                          block: "center",
                          behavior: "smooth",
                        })
                      }
                    >
                      ↳{" "}
                      {rows
                        .find((a) => a.mid === m.reply.mid)
                        ?.body?.slice(0, 80) || "Mensagem anterior"}
                    </button>
                  )}
                  <div className="body-text">
                    <Text
                      body={m.body}
                      assets={h.media}
                      bindings={m.bindings}
                    />
                    {m.giphy && <RemoteGif id={m.giphy} />}
                    {m.edited && " (editada)"}
                  </div>
                  {m.file?.key ? (
                    <Attachment
                      file={m.file}
                      reuse={canWrite && canAttach && !edit ? attach : null}
                    />
                  ) : (
                    m.file && (
                      <a href={m.file.data} download={m.file.name}>
                        {m.file.data.startsWith("data:image/") ? (
                          <img alt={m.file.name} src={m.file.data} />
                        ) : (
                          m.file.name
                        )}
                      </a>
                    )
                  )}
                  {m.poll?.options.map((v, index) => (
                    <button
                      key={index}
                      className={
                        "ballot " +
                        (m.poll.votes[data.me] === index ? "selected" : "")
                      }
                      onClick={() => act("vote", { index })}
                    >
                      {v} ·{" "}
                      {
                        Object.values(m.poll.votes).filter((x) => x === index)
                          .length
                      }
                    </button>
                  ))}
                  <div className="votes">
                    {Object.entries(m.reactions)
                      .filter(([, a]) => a.length)
                      .map(([emoji, ids]) => (
                        <button
                          key={emoji}
                          className={ids.includes(data.me) ? "selected" : ""}
                          onClick={() => act("react", { emoji })}
                        >
                          {emoji} {ids.length}
                        </button>
                      ))}
                  </div>
                  <div className="post-actions">
                    {!t.members && !t.restricted && (
                      <IconButton
                        label="Compartilhar mensagem"
                        onClick={() =>
                          share({ kind: "message", target: m.mid })
                        }
                      >
                        <Link2 />
                      </IconButton>
                    )}
                    <IconButton
                      label="Reagir"
                      onClick={() => K(emoji === m.mid ? null : m.mid)}
                    >
                      <Smile />
                    </IconButton>
                    <IconButton
                      disabled={!canWrite}
                      label="Responder"
                      onClick={() => {
                        clear();
                        J(m);
                        input.current.focus();
                      }}
                    >
                      <Reply />
                    </IconButton>
                    {(h.admin || t.members) && (
                      <IconButton label="Fixar" onClick={() => act("pin")}>
                        <Pin />
                      </IconButton>
                    )}
                    {mine && canWrite && (
                      <IconButton
                        label="Editar"
                        onClick={() => {
                          clear();
                          E(m);
                          D(m.body);
                          input.current.focus();
                        }}
                      >
                        <Pencil />
                      </IconButton>
                    )}
                    {(mine ||
                      (!t.members &&
                        (h.me.role === "Dono" ||
                          peer?.canModerate ||
                          (!peer && h.admin) ||
                          (!h.data.settingsVersion && h.admin)))) && (
                      <IconButton
                        label="Excluir"
                        onClick={async () =>
                          (await ask("Excluir mensagem?")) && act("delete")
                        }
                      >
                        <Trash2 />
                      </IconButton>
                    )}
                  </div>
                  {emoji === m.mid && (
                    <div className="votes">
                      {["❤️", "👍", "😂", "🎉", "🔥", "👀", "🥲"].map((e) => (
                        <button
                          key={e}
                          onClick={() => {
                            act("react", { emoji: e });
                            K(null);
                          }}
                        >
                          {e}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
              </React.Fragment>
            );
          })}
        <div ref={end} />
      </div>
      {!canWrite ? (
        <div className="channel-readonly">
          {h.me?.muted
            ? "A moderação silenciou seu chat."
            : "Você pode ler e reagir neste canal."}
        </div>
      ) : (
        <form className="composer" onSubmit={send}>
          {gif && (
            <div className="gif-draft">
              <RemoteGif id={gif} />
              <IconButton label="Remover GIF" onClick={() => pickGif(null)}>
                <X />
              </IconButton>
            </div>
          )}
          {progress !== null && (
            <div>
              <progress value={progress} max="100" />
              {progress}%
              <button type="button" onClick={() => controller.current.abort()}>
                Cancelar
              </button>
            </div>
          )}
          {failure && (
            <div role="alert">
              {failure.message}
              <button type="button" onClick={() => attach(failure.file)}>
                Reenviar
              </button>
            </div>
          )}
          {(edit || file || reply || options != null) && (
            <div>
              {edit
                ? "Editar mensagem"
                : reply
                  ? "Respondendo a " + reply.name
                  : file?.name}
              {options != null && (
                <div style={{ flex: 1, maxHeight: "32dvh", overflow: "auto" }}>
                  {options.map((v, i) => (
                    <div key={i} style={{ display: "flex" }}>
                      <input
                        autoFocus={i === 0}
                        required
                        maxLength={45}
                        aria-label={"Opção " + (i + 1)}
                        placeholder={"Opção " + (i + 1)}
                        value={v}
                        onChange={(e) =>
                          O(
                            options.map((x, j) =>
                              i === j ? e.target.value : x,
                            ),
                          )
                        }
                      />
                      {options.length > 2 && (
                        <IconButton
                          label="Remover opção"
                          onClick={() => O(options.filter((_, j) => i !== j))}
                        >
                          <X />
                        </IconButton>
                      )}
                    </div>
                  ))}
                  {options.length < 6 && (
                    <button type="button" onClick={() => O([...options, ""])}>
                      + Adicionar opção
                    </button>
                  )}
                </div>
              )}
              <IconButton label="Cancelar" onClick={clear}>
                <X />
              </IconButton>
            </div>
          )}
          <div>
            <input
              hidden
              type="file"

              ref={upload}
              onChange={(e) => {
                attach(e.target.files[0]);
                e.target.value = "";
              }}
            />
            {!edit && (
              <>
                {canAttach && (
                  <IconButton
                    label="Anexar"
                    onClick={() => upload.current.click()}
                  >
                    <Paperclip />
                  </IconButton>
                )}
                <Extras
                  attach={attach}
                  h={h}
                  input={input}
                  draft={draft}
                  remote={(id, title) => {
                    pickGif(id);
                    D((v) => v || "GIF · " + title.slice(0, 120));
                    input.current.focus();
                  }}
                  insert={(x, trim) => {
                    const el = input.current;
                    const from = trim ? draft.length - trim : el.selectionStart;
                    const to = trim ? draft.length : el.selectionEnd;
                    const next = draft.slice(0, from) + x + draft.slice(to);
                    if (next.length > 1600) return;
                    D(next);
                    requestAnimationFrame(() => {
                      el.focus();
                      el.setSelectionRange(from + x.length, from + x.length);
                    });
                  }}
                  locked={!canAttach || progress !== null}
                />
                <IconButton label="Enquete" onClick={() => O(["", ""])}>
                  <BarChart3 />
                </IconButton>
              </>
            )}
            <input
              ref={input}
              value={draft}
              aria-label={
                options ? "Pergunta da enquete" : "Mensagem em " + h.title(t)
              }
              maxLength={1600}
              placeholder={
                options ? "Pergunta da enquete" : "Mensagem em " + h.title(t)
              }
              onChange={(e) => {
                D(e.target.value);
                if (Date.now() - last.current > 1300) {
                  socket.emit("thread:typing", id);
                  last.current = Date.now();
                }
              }}
            />
            <button aria-label="Enviar mensagem">
              <SendHorizontal />
            </button>
          </div>
          <small>{typing && who(typing)?.name + " está digitando…"}</small>
        </form>
      )}
    </div>
  );
}

export function Attachment({ file, reuse }) {
  const [copying, setCopying] = useState(false),
    [err, fail] = useState("");
  const url = origin + "/api/attachment/" + file.key,
    dialog = useRef(),
    [zoom, Z] = useState(false);
  return (
    <div className="sky-file">
      {file.type.startsWith("image/") ? (
        <>
          <button onClick={() => dialog.current.showModal()}>
            <img loading="lazy" src={url} alt={file.name} />
          </button>
          {reuse && file.type === "image/gif" && (
            <button
              disabled={copying}
              onClick={async () => {
                setCopying(true);
                fail("");
                try {
                  const r = await fetch(url);
                  if (!r.ok) throw Error();
                  await reuse(
                    new File([await r.blob()], file.name, {
                      type: "image/gif",
                    }),
                  );
                } catch {
                  fail("Este GIF expirou ou está indisponível.");
                } finally {
                  setCopying(false);
                }
              }}
            >
              {copying ? "Preparando…" : "Reutilizar GIF"}
            </button>
          )}
          {err && <span role="alert">{err}</span>}
          <dialog ref={dialog}>
            <button onClick={() => dialog.current.close()}>Fechar</button>
            <button
              aria-label={zoom ? "Reduzir imagem" : "Ampliar imagem"}
              aria-pressed={zoom}
              onClick={() => Z(!zoom)}
            >
              <img
                style={{
                  maxWidth: zoom ? "none" : "85vw",
                  maxHeight: zoom ? "none" : "75dvh",
                  cursor: zoom ? "zoom-out" : "zoom-in",
                }}
                src={url}
                alt={file.name}
              />
            </button>
          </dialog>
        </>
      ) : file.type.startsWith("audio/") ? (
        <audio controls preload="none" src={url} />
      ) : file.type.startsWith("video/") ? (
        <video playsInline controls preload="metadata" src={url} />
      ) : null}
      <a href={url + "?download"} download={file.name}>
        {file.name} · {(file.size / 1048576).toFixed(2)} MB
      </a>
    </div>
  );
}
