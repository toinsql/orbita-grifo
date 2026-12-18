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
  const [data, set] = useState(blank),
    [view, show] = useState(""),
    [unread, U] = useState({}),
    [pane, P] = useState(""),
    [focus, F] = useState(null);
  const active = useRef(view);
  active.current = view;
  const go = (id) => {
    show(id);
    U((prev) => ({ ...prev, [id]: 0 }));
    P("");
    F(null);
  };
  useEffect(() => {
    const changed = (id, seq, from) => {
      if (id !== active.current)
        U((prev) => ({ ...prev, [id]: (prev[id] || 0) + 1 }));
    };
    const connected = (d) => {
      set(d);
      const saved = JSON.parse(localStorage.groups || "{}");
      if (sessionStorage.newGroup === group) {
        sessionStorage.removeItem("newGroup");
        if (saved[group]) action("rename", { name: saved[group] });
      }
      if (!saved[group])
        localStorage.groups = JSON.stringify({ ...saved, [group]: d.name });
    };
    socket.on("community", connected);
    socket.on("opened", go);
    socket.on("thread:changed", changed);
    return () => {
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
      {p?.name?.[0]?.toUpperCase() || "?"}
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
    <button className="directory-person" onClick={() => h.person(p)}>
      <Badge p={p} />
      <b>{p.name}</b>
      {p.role === "Dono" && <Shield />}
    </button>
  );
}
export function Sidebar({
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
  const direct = view === "friends" || h.thread?.members;
  const saved = JSON.parse(localStorage.groups || "{}");
  const choose = (id) => {
    go(id);
    P("");
  };
  const nav = (id, label, icon) => (
    <button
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
    </button>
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
      ) : (
        <Hash />
      ),
    );
  return (
    <>
      <div className={"hub-shell " + (panel === "rooms" ? "visible" : "")}>
        <div className="rail">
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
          {Object.entries({
            ...saved,
            [group]: data.name || "Concord Sky",
          }).map(([id, name], i) => (
            <IconButton
              key={id}
              label={name}
              className={id === group && !direct ? "current" : ""}
              style={{ "--tint": palette[i % 6] }}
              onClick={() => {
                if (id === group) {
                  go("geral");
                  P("rooms");
                } else if (
                  !room ||
                  confirm("Trocar de grupo e sair da chamada?")
                )
                  location.assign("/?grupo=" + id);
              }}
            >
              {name
                .split(/\s+/)
                .filter((x) => x.length > 2)
                .slice(0, 2)
                .map((x) => x[0])
                .join("")
                .toUpperCase() || name[0]}
            </IconButton>
          ))}
          <Groups group={group} rail />
          <IconButton
            label="Chamada direta P2P"
            onClick={() => {
              if (!room || confirm("Sair da sala e abrir a chamada direta?"))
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
            onClick={() => h.P(direct ? "newdm" : "manage")}
          >
            <b>{direct ? "Mensagens diretas" : data.name || "Concord Sky"}</b>
            {direct ? <Plus /> : <ChevronDown />}
          </button>
          <nav>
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
                            {v.locked && <Lock />}
                            {!!v.count && <small>{v.count}</small>}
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
                                {deck.d.queue[0].kind === "video"
                                  ? "Sky Vídeo"
                                  : "Sky Música"}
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
      </div>
      <Manage {...{ h, room, open, join }} />
    </>
  );
}
function Manage({ h, room, open, join }) {
  const { pane, P, me, admin, data, focus } = h;
  const peer = focus && h.who(focus.uid),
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
                  {me.role === "Dono" && (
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
              <div
                className="profile-card"
                style={{ background: peer.banner || "#6149a1" }}
              >
                <Badge p={peer} />
                <strong>{peer.name}</strong> · {peer.role}
              </div>
              <p>
                {peer.bio || "Sem biografia"} ·{" "}
                {peer.online ? peer.status : "Offline"}
              </p>
              {peer.uid !== me?.uid && (
                <>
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
                  <button onClick={() => run("block", { to: peer.uid })}>
                    {peer.blocked ? "Desbloquear" : "Bloquear"}
                  </button>
                  <input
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
                  {me.role === "Dono" && (
                    <select
                      aria-label="Cargo"
                      value={peer.role}
                      onChange={(e) =>
                        run("assign", { to: peer.uid, name: e.target.value })
                      }
                    >
                      {["Membro", "Moderador", ...data.roles].map((r) => (
                        <option key={r}>{r}</option>
                      ))}
                    </select>
                  )}
                  {admin && peer.role !== "Dono" && (
                    <>
                      {["mute", "kick", "ban"].map((type, i) => (
                        <button
                          key={type}
                          onClick={() => {
                            if (
                              i === 0 ||
                              confirm("Remover " + peer.name + "?")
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
        (filter === "Pendentes" && v.friend && v.friend !== "ok") ||
        (filter === "Bloqueados" && v.blocked)),
  );
  return (
    <div className="directory">
      <div className="tabs">
        {["Todos", "Online", "Amigos", "Pendentes", "Bloqueados"].map((v) => (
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
  const { view, thread, title, go } = h,
    [members, M] = useState(innerWidth > 1100);
  const direct = thread?.members;
  return (
    <main className="hub-content">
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
          <Thread key={thread.id} h={h} />
        ) : (
          <div className="friend-empty">Conectando ao canal…</div>
        )}
        {members && thread && (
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
function Thread({ h }) {
  const { thread: t, data, who } = h,
    id = t.id;
  const [rows, R] = useState([]),
    [draft, D] = useState(""),
    [file, F] = useState(),
    [reply, J] = useState(),
    [edit, E] = useState(),
    [options, O] = useState(null),
    [query, Q] = useState(""),
    [pins, A] = useState(false),
    [typing, T] = useState(""),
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
      if (k === id) R(items);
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
    if (stick.current) end.current?.scrollIntoView();
  }, [rows]);
  const clear = () => {
    E(null);
    J(null);
    F(null);
    O(null);
    D("");
    K(null);
  };
  const send = (e) => {
    e.preventDefault();
    if (!socket.connected || (!draft.trim() && !file)) return;
    write(edit ? "edit" : "send", {
      mid: edit?.mid,
      text: draft,
      reply: reply?.mid,
      file,
      options: options?.split("|"),
    });
    stick.current = true;
    clear();
  };
  function attach(f) {
    if (!f) return;
    if (f.size > 112640) return alert("Escolha um arquivo de até 110 KB.");
    const r = new FileReader();
    r.onload = () => F({ name: f.name, data: r.result });
    r.readAsDataURL(f);
  }
  return (
    <div className="thread">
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
            : "Aqui começa a conversa do canal."}
        </div>
        {rows
          .filter(
            (m) =>
              (!pins || m.pin) &&
              (m.body + " " + m.name)
                .toLowerCase()
                .includes(query.toLowerCase()),
          )
          .map((m) => {
            const mine = m.uid === data.me,
              peer = who(m.uid),
              act = (op, v) => write(op, { mid: m.mid, ...v });
            return (
              <div className="post" key={m.mid}>
                <button onClick={() => peer && h.person(peer)}>
                  <Badge p={peer || m} />
                </button>
                <div>
                  <strong style={{ color: palette[m.avatar] }}>{m.name}</strong>{" "}
                  <time>
                    {new Date(m.time).toLocaleString("pt-BR", {
                      dateStyle: "short",
                      timeStyle: "short",
                    })}
                  </time>
                  {m.pin && " 📌"}
                  {m.reply && (
                    <small>
                      ↳{" "}
                      {rows
                        .find((a) => a.mid === m.reply.mid)
                        ?.body?.slice(0, 80) || "Mensagem anterior"}
                    </small>
                  )}
                  <div className="body-text">
                    {m.body}
                    {m.edited && " (editada)"}
                  </div>
                  {m.file && (
                    <a href={m.file.data} download={m.file.name}>
                      {m.file.data.startsWith("data:image/") ? (
                        <img alt={m.file.name} src={m.file.data} />
                      ) : (
                        m.file.name
                      )}
                    </a>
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
                    <IconButton
                      label="Reagir"
                      onClick={() => K(emoji === m.mid ? null : m.mid)}
                    >
                      <Smile />
                    </IconButton>
                    <IconButton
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
                    {mine && (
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
                    {(mine || (h.admin && !t.members)) && (
                      <IconButton
                        label="Excluir"
                        onClick={() =>
                          confirm("Excluir mensagem?") && act("delete")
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
            );
          })}
        <div ref={end} />
      </div>
      <form className="composer" onSubmit={send}>
        {(edit || file || reply || options != null) && (
          <div>
            {edit
              ? "Editar mensagem"
              : reply
                ? "Respondendo a " + reply.name
                : file?.name}
            {options != null && (
              <input
                autoFocus
                value={options}
                onChange={(e) => O(e.target.value)}
                placeholder="Separe opções com |"
              />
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
            accept="image/jpeg,image/png,image/gif,image/webp,application/pdf,text/plain"
            ref={upload}
            onChange={(e) => {
              attach(e.target.files[0]);
              e.target.value = "";
            }}
          />
          {!edit && (
            <>
              <IconButton label="Anexar" onClick={() => upload.current.click()}>
                <Paperclip />
              </IconButton>
              <IconButton label="Enquete" onClick={() => O("")}>
                <BarChart3 />
              </IconButton>
            </>
          )}
          <input
            ref={input}
            value={draft}
            maxLength={1600}
            placeholder={"Mensagem em " + h.title(t)}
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
    </div>
  );
}
