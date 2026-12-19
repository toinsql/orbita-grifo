import React, { useState, useEffect, useLayoutEffect, useRef } from "react";
import { createPortal } from "react-dom";
import {
  BellOff,
  Bell,
  CheckCheck,
  ArrowLeft,
  ArrowRight,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  X,
  Users,
  Hash,
  MessageCircle,
  Headphones,
  Hotel,
  Settings,
  User,
  Server,
  AtSign,
} from "lucide-react";
import { socket } from "./call";
import { ask } from "./Portal";
import "./navigation.css";

export function useNavigation({ h, visit, visitRoom, rooms, P }) {
  const [search, find] = useState(false),
    [collapsed, setCollapsed] = useState(localStorage.orbitCompact === "true");
  const [position, setPosition] = useState({ at: 0, last: 0 });
  const session = useRef(null),
    path = useRef([]),
    index = useRef(0);
  const route = visit ? "hotel:" + visit : h.view;
  useLayoutEffect(() => {
    if (!session.current) {
      session.current = crypto.randomUUID();
      path.current = [route];
      history.replaceState(
        { ...history.state, orbit: session.current, at: 0 },
        "",
      );
    } else if (path.current[index.current] !== route) {
      const at = ++index.current;
      path.current.splice(at, Infinity, route);
      history.pushState({ orbit: session.current, at }, "");
      setPosition({ at, last: at });
    }
  }, [route]);
  function collapse() {
    localStorage.orbitCompact = String(!collapsed);
    setCollapsed(!collapsed);
  }
  const back = position.at > 0,
    forward = position.at < position.last;
  useEffect(() => {
    function restore({ state }) {
      if (
        state?.orbit !== session.current ||
        !Object.hasOwn(path.current, state.at)
      )
        return;
      index.current = state.at;
      let dest = path.current[state.at];
      const hotel = rooms.find(
        (r) => r.mode === "hotel" && !r.locked && "hotel:" + r.id === dest,
      );
      if (
        !hotel &&
        dest !== "friends" &&
        !h.data.threads.some((t) => t.id === dest)
      )
        dest = "";
      path.current[state.at] = dest;
      setPosition({ at: state.at, last: path.current.length - 1 });
      P("");
      find(false);
      h.go(hotel ? "" : dest);
      visitRoom(hotel?.id || null);
    }
    function shortcut(e) {
      if (
        e.defaultPrevented ||
        e.isComposing ||
        document.querySelector("dialog[open],.sky-mask,.overlay") ||
        h.pane
      )
        return;
      if (
        (e.ctrlKey || e.metaKey) &&
        !e.altKey &&
        e.key.toLowerCase() === "k"
      ) {
        e.preventDefault();
        find(true);
      } else if (e.altKey && !e.shiftKey && !e.ctrlKey && !e.metaKey) {
        if (e.key === "ArrowLeft" && back) {
          e.preventDefault();
          history.back();
        }
        if (e.key === "ArrowRight" && forward) {
          e.preventDefault();
          history.forward();
        }
      }
    }
    window.addEventListener("popstate", restore);
    window.addEventListener("keydown", shortcut);
    return () => {
      window.removeEventListener("popstate", restore);
      window.removeEventListener("keydown", shortcut);
    };
  });
  return { search, find, collapsed, collapse, back, forward };
}
export function NavigationBar({ navigation: n, compact }) {
  return (
    <div className={"orbit-tools" + (compact ? " compact-tools" : "")}>
      {!compact && (
        <>
          <button
            disabled={!n.back}
            title="Voltar (Alt + ←)"
            aria-label="Voltar no histórico"
            onClick={() => history.back()}
          >
            <ArrowLeft />
          </button>
          <button
            disabled={!n.forward}
            title="Avançar (Alt + →)"
            aria-label="Avançar no histórico"
            onClick={() => history.forward()}
          >
            <ArrowRight />
          </button>
        </>
      )}
      <button
        className="open-finder"
        title="Busca global (Ctrl + K)"
        aria-label="Busca global"
        onClick={() => n.find(true)}
      >
        <Search />
        {!compact && (
          <>
            <span>Buscar</span>
            <kbd>Ctrl K</kbd>
          </>
        )}
      </button>
      <button
        className="collapse-nav"
        title={compact ? "Mostrar canais" : "Recolher canais"}
        onClick={n.collapse}
      >
        {compact ? <PanelLeftOpen /> : <PanelLeftClose />}
      </button>
    </div>
  );
}
const fold = (text) =>
  text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
export function QuickFind({ h, room, rooms, join, open, P, visitRoom, close }) {
  const [raw, type] = useState(""),
    [result, setResult] = useState({}),
    [index, focus] = useState(0);
  const ref = useRef(),
    field = useRef(),
    query = raw.trim(),
    key = fold(query);
  useLayoutEffect(() => {
    ref.current.showModal();
    field.current.focus();
  }, []);
  useEffect(() => {
    if (key.length < 3) return;
    let active = true;
    const timer = setTimeout(() => {
      if (!socket.connected)
        return setResult({ key, error: "Sem conexão com o servidor." });
      socket.timeout(5000).emit("thread:search", query, (err, r) => {
        if (active)
          setResult({
            key,
            ...(err
              ? { error: "A busca demorou demais. Tente novamente." }
              : r),
          });
      });
    }, 280);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [query, key]);
  const choices = [];
  function add(icon, label, detail, run, match = label) {
    if (!key || fold(match).includes(key))
      choices.push({ icon, label, detail, run });
  }
  function go(id) {
    visitRoom(null);
    h.go(id);
  }
  add(Users, "Amigos", "Mensagens diretas", () => go("friends"));
  add(User, "Meu perfil", "Conta", () => open("Meu perfil"));
  add(Settings, "Configurações", "Aplicativo", () => open("Configurações"));
  add(Settings, "Configurações do servidor", h.data.name, () => h.P("manage"));
  if (room) add(Headphones, "Voltar à chamada", room.name, () => go(""));
  for (const t of h.data.threads) {
    const title = h.title(t);
    add(
      t.members ? AtSign : Hash,
      title,
      t.members ? "Conversa" : t.category,
      () => go(t.id),
      [title, t.category].join(" "),
    );
  }
  for (const r of rooms) {
    add(
      r.mode === "hotel" ? Hotel : Headphones,
      r.name,
      r.mode === "hotel" ? "Visitar hotel" : "Entrar na sala",
      async () => {
        if (
          room &&
          room.id !== r.id &&
          r.mode !== "hotel" &&
          !(await ask("Trocar a chamada atual por " + r.name + "?"))
        )
          return;
        h.go("");
        join(r.id);
      },
    );
  }
  for (const [id, name] of Object.entries(
    JSON.parse(localStorage.groups || "{}"),
  )) {
    if (
      id !== h.group &&
      /^[-a-z0-9]{8,50}$/.test(id) &&
      typeof name === "string"
    )
      add(Server, name, "Servidor salvo", async () => {
        if (!room || (await ask("Trocar de servidor e sair da chamada?")))
          location.assign("/?grupo=" + id);
      });
  }
  for (const p of h.data.members)
    if (!p.blocked) add(User, p.name, "Perfil", () => h.person(p));
  const matches = key.length >= 3 && result.key === key ? result : null;
  for (const m of matches?.items || []) {
    const t = h.data.threads.find((t) => t.id === m.id);
    if (!t) continue;
    choices.push({
      icon: MessageCircle,
      label: m.text,
      detail: m.name + " · " + h.title(t),
      run: () => {
        sessionStorage.focusMessage = m.mid;
        go(m.id);
        if (h.view === m.id) socket.emit("thread:read", m.id);
      },
    });
  }
  const selected = Math.min(index, choices.length - 1);
  function choose(item) {
    if (!item) return;
    close();
    P("");
    item.run();
  }
  useEffect(() => {
    ref.current
      .querySelector('[aria-selected="true"]')
      ?.scrollIntoView({ block: "nearest" });
  }, [selected, key]);
  return createPortal(
    <dialog
      className="orbit-find"
      aria-label="Busca global"
      ref={ref}
      onCancel={close}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === "Escape") {
          e.preventDefault();
          close();
        }
        if (e.key === "ArrowDown" || e.key === "ArrowUp") {
          e.preventDefault();
          if (choices.length)
            focus(
              (selected + (e.key === "ArrowDown" ? 1 : -1) + choices.length) %
                choices.length,
            );
        }
        if (e.key === "Enter" && e.target === field.current) {
          e.preventDefault();
          choose(choices[selected]);
        }
      }}
    >
      <div className="find-field">
        <Search />
        <input
          ref={field}
          value={raw}
          role="combobox"
          aria-controls="orbit-results"
          aria-expanded="true"
          aria-activedescendant={
            selected >= 0 ? "orbit-hit-" + selected : undefined
          }
          aria-label="Buscar no Orbit"
          placeholder="Buscar no Orbit"
          maxLength={80}
          onChange={(e) => {
            type(e.target.value);
            focus(0);
          }}
        />
        <button aria-label="Fechar busca" onClick={close}>
          <X />
        </button>
      </div>
      <p role="status">
        {key.length < 3
          ? "Digite 3 letras para incluir mensagens deste servidor."
          : !matches
            ? "Buscando mensagens…"
            : matches.error ||
              (!choices.length
                ? "Nenhum resultado. Tente outro termo."
                : choices.length +
                  " resultado" +
                  (choices.length !== 1 ? "s" : ""))}
      </p>
      <div id="orbit-results" role="listbox" aria-label="Resultados">
        {choices.map(({ icon: Icon, label, detail }, i) => (
          <button
            key={i}
            role="option"
            id={"orbit-hit-" + i}
            aria-selected={selected === i}
            tabIndex={-1}
            onClick={() => choose(choices[i])}
          >
            <Icon />
            <span>{label}</span>
            <small>{detail}</small>
          </button>
        ))}
      </div>
    </dialog>,
    document.body,
  );
}

const widths = {
  channels: [220, 370, 242],
  members: [185, 340, 205],
  chat: [265, 450, 310],
};
export function ResizePanel({ panel, label }) {
  const [min, max, initial] = widths[panel],
    key = "orbitWidth-" + panel;
  const clamp = (n) => Math.min(max, Math.max(min, n));
  const [width, set] = useState(() =>
      clamp(Number(localStorage[key]) || initial),
    ),
    drag = useRef();
  const direction = panel === "channels" ? 1 : -1;
  useLayoutEffect(() => {
    document.documentElement.style.setProperty(
      "--orbit-" + panel,
      width + "px",
    );
    localStorage[key] = String(width);
  }, [width, panel]);
  return (
    <div
      role="separator"
      aria-label={label}
      aria-orientation="vertical"
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={width}
      tabIndex={0}
      className={"orbit-resize resize-" + panel}
      onDoubleClick={() => set(initial)}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
        drag.current = { x: e.clientX, width };
      }}
      onPointerMove={(e) => {
        if (drag.current && e.currentTarget.hasPointerCapture(e.pointerId))
          set(
            clamp(
              drag.current.width + direction * (e.clientX - drag.current.x),
            ),
          );
      }}
      onLostPointerCapture={() => (drag.current = null)}
      onKeyDown={(e) => {
        if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) return;
        e.preventDefault();
        e.stopPropagation();
        set(
          e.key === "Home"
            ? min
            : e.key === "End"
              ? max
              : clamp(width + (e.key === "ArrowLeft" ? -10 : 10) * direction),
        );
      }}
    />
  );
}

export function ChannelButton({ id, label, h, onClick, dismiss, ...props }) {
  const [menu, show] = useState(null),
    dialog = useRef(),
    timer = useRef(),
    hold = useRef(null);
  const thread = h.data.threads.find((t) => t.id === id),
    muted = h.silenced.includes(id);
  const cancel = () => {
    clearTimeout(timer.current);
    hold.current = null;
  };
  useEffect(() => cancel, []);
  useLayoutEffect(() => {
    if (!menu) return;
    const el = dialog.current;
    el.showModal();
    if (matchMedia("(min-width:881px)").matches) {
      el.style.left =
        Math.max(6, Math.min(menu.x, innerWidth - el.offsetWidth - 8)) + "px";
      el.style.top =
        Math.max(6, Math.min(menu.y, innerHeight - el.offsetHeight - 8)) + "px";
    }
  }, [menu]);
  if (!thread) return <button {...props} onClick={onClick} />;
  const action = (icon, name, run) => (
    <button
      role="menuitem"
      onClick={() => {
        show(null);
        run();
      }}
    >
      {icon}
      {name}
    </button>
  );
  return (
    <>
      <button
        {...props}
        aria-haspopup="menu"
        aria-expanded={!!menu}
        onClick={(e) => {
          if (!menu) onClick(e);
        }}
        onContextMenu={(e) => {
          e.preventDefault();
          cancel();
          show({ x: e.clientX, y: e.clientY });
        }}
        onPointerDown={(e) => {
          if (e.pointerType !== "touch") return;
          cancel();
          const point = { x: e.clientX, y: e.clientY };
          hold.current = point;
          timer.current = setTimeout(() => show(point), 500);
        }}
        onPointerMove={(e) => {
          const p = hold.current;
          if (p && Math.hypot(p.x - e.clientX, p.y - e.clientY) > 10) cancel();
        }}
        onPointerUp={cancel}
        onPointerCancel={cancel}
      >
        {props.children}
        {muted && <BellOff aria-label="Silenciado" />}
      </button>
      {menu &&
        createPortal(
          <dialog
            ref={dialog}
            className="orbit-context"
            aria-label={label}
            onPointerDown={(e) => {
              if (e.target === dialog.current) show(null);
            }}
            onCancel={() => show(null)}
            onKeyDown={(e) => {
              e.stopPropagation();
              if (!["ArrowDown", "ArrowUp"].includes(e.key)) return;
              e.preventDefault();
              const buttons = [...dialog.current.querySelectorAll("button")];
              buttons[
                (buttons.indexOf(document.activeElement) +
                  (e.key === "ArrowUp" ? -1 : 1) +
                  buttons.length) %
                  buttons.length
              ].focus();
            }}
          >
            <div role="menu" aria-label={label}>
              <strong>{label}</strong>
              {action(
                thread.members ? <AtSign /> : <Hash />,
                thread.members ? "Abrir conversa" : "Abrir canal",
                onClick,
              )}
              {action(<CheckCheck />, "Marcar como lido", () => h.markRead(id))}
              {action(
                muted ? <Bell /> : <BellOff />,
                muted ? "Ativar notificações" : "Silenciar notificações",
                () => h.toggleMute(id),
              )}
              {thread.members &&
                action(<Headphones />, "Ligar para a conversa", () => {
                  dismiss();
                  window.dispatchEvent(
                    new CustomEvent("sky-call", { detail: { thread: id } }),
                  );
                })}
              {!thread.members &&
                h.admin &&
                h.data.settingsVersion &&
                action(<Settings />, "Editar canal", () => {
                  dismiss();
                  h.P("edit:" + id);
                })}
            </div>
          </dialog>,
          document.body,
        )}
    </>
  );
}
