import { ServerFolders } from "./ServerFolders";
import React, { useState, useEffect } from "react";
import {
  House,
  MessagesSquare,
  Layers,
  Hotel,
  UserRound,
  Link2,
  Plus,
  Headphones,
  ArrowUpRight,
  X,
  Settings,
  Download,
  Users,
  Radio,
  Copy,
  Share2,
  Check,
} from "lucide-react";
import { version } from "./package.json";
import { QRCodeSVG } from "qrcode.react";
import { origin, desktop, parseInvite } from "./clients";
import { socket } from "./call";
import "./sky.css";
const Social = React.lazy(() => import("./Social"));
const groups = () => JSON.parse(localStorage.groups || "{}");
const logo = (
  <div className="sky-brand">
    <img width="34" src="/planet.svg" alt="" />
    Concord Sky
  </div>
);
export function ask(text) {
  return new Promise((resolve) => {
    const el = document.createElement("dialog");
    el.className = "sky-dialog";
    const p = document.createElement("p");
    p.textContent = text;
    el.append(p);
    for (const [label, value] of [
      ["Cancelar", ""],
      ["Confirmar", "ok"],
    ]) {
      const button = document.createElement("button");
      button.textContent = label;
      button.onclick = () => el.close(value);
      el.append(button);
    }
    el.onclose = () => {
      resolve(el.returnValue === "ok");
      el.remove();
    };
    document.body.append(el);
    el.showModal();
  });
}
export function Invite({ room, toast, kind = "invite", target }) {
  const old = socket.skyVersion === 3;
  const [links, setLinks] = useState([]);
  const [mins, M] = useState(60),
    [uses, U] = useState(5),
    [link, L] = useState(""),
    [busy, B] = useState(false);
  useEffect(() => {
    if (!old)
      socket.timeout(5000).emit("links:list", (err, rows) => {
        if (!err) setLinks(rows);
      });
    const done = (code) => {
      setLinks((rows) => rows.filter((x) => x.code !== code));
      if (link.endsWith("/" + code)) {
        L("");
        toast("Convite revogado");
      }
    };
    socket.on("links:revoked", done);
    return () => socket.off("links:revoked", done);
  }, [link]);
  const generate = () => {
    B(true);
    socket
      .timeout(8000)
      .emit(
        "links:create",
        { room: room?.id, kind, target, mins, uses },
        (err, r) => {
          B(false);
          if (err || r?.error)
            return toast(r?.error || "Não foi possível criar o convite.");
          L(origin + r.path);
        },
      );
  };
  return (
    <div className="sky-invite">
      <p>O convite também dá acesso aos canais públicos do servidor.</p>
      {old && !link ? (
        <>
          <p>
            O serviço ainda usa a versão anterior. Links clássicos dão acesso
            permanente ao grupo e não têm limite de usos.
          </p>
          {room && !room.locked && (
            <button
              type="button"
              onClick={() =>
                L(
                  origin +
                    "/?grupo=" +
                    new URLSearchParams(location.search).get("grupo") +
                    "&sala=" +
                    room.id,
                )
              }
            >
              Gerar link clássico
            </button>
          )}
        </>
      ) : !link ? (
        <>
          <label>
            Expira em
            <select value={mins} onChange={(e) => M(+e.target.value)}>
              {["15 minutos", "1 hora", "1 dia", "7 dias", "Nunca"].map(
                (x, i) => (
                  <option key={i} value={[15, 60, 1440, 10080, 0][i]}>
                    {x}
                  </option>
                ),
              )}
            </select>
          </label>
          <label>
            Usos
            <select value={uses} onChange={(e) => U(+e.target.value)}>
              {[1, 5, 18, 100, 0].map((x) => (
                <option key={x} value={x}>
                  {x || "Sem limite"}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            className="primary"
            disabled={busy}
            onClick={generate}
          >
            {busy ? "Gerando…" : "Gerar convite"}
          </button>
          {links.length > 0 && (
            <details>
              <summary>Convites ativos ({links.length})</summary>
              {links.map((v) => (
                <button
                  key={v.code}
                  type="button"
                  onClick={() => L(origin + "/" + v.kind + "/" + v.code)}
                >
                  {v.title} · {v.code.slice(-5)} ·{" "}
                  {v.uses < 0 ? "Sem limite" : v.uses + " usos"}
                </button>
              ))}
            </details>
          )}
        </>
      ) : (
        <>
          <QRCodeSVG value={link} size={144} marginSize={3} />
          <input readOnly value={link} onFocus={(e) => e.target.select()} />
          <button
            type="button"
            className="primary"
            onClick={() =>
              navigator.clipboard
                .writeText(link)
                .then(() => toast("Link copiado"))
                .catch(() => toast("Selecione o endereço para copiar."))
            }
          >
            <Copy />
            Copiar link
          </button>
          {navigator.share && (
            <button
              type="button"
              onClick={() => navigator.share({ url: link }).catch(() => {})}
            >
              <Share2 />
              Compartilhar
            </button>
          )}
          {!old && (
            <button
              type="button"
              onClick={() => socket.emit("links:revoke", link.split("/").pop())}
            >
              Revogar convite
            </button>
          )}
        </>
      )}
    </div>
  );
}
function Preview({ path, close, inside }) {
  const [info, I] = useState(),
    [error, E] = useState(""),
    [busy, B] = useState(false);
  const legacy = path.startsWith("/?");
  const api = origin + "/api/links" + path;
  useEffect(() => {
    if (legacy) {
      I({ title: "Convite de sala", by: "Link de versão anterior" });
      return;
    }
    const controller = new AbortController();
    if (parseInvite(origin + path) !== path) {
      E("Endereço de convite inválido. Confira o código com quem enviou.");
      return;
    }
    fetch(api, { signal: controller.signal })
      .then(async (r) => {
        if (r.status === 410)
          return E("Este convite expirou, foi revogado ou perdeu o destino.");
        if (!r.ok) throw Error();
        const data = await r.json();
        if (inside && socket.connected) {
          const context = await socket
            .timeout(2500)
            .emitWithAck("links:context", path.split("/").pop())
            .catch(() => null);
          data.keep = !!context?.keep;
          data.member = !!context;
        }
        if (!controller.signal.aborted) I(data);
      })
      .catch(() => {
        if (!controller.signal.aborted)
          E(
            "Falha ao consultar o convite. Verifique sua conexão e tente novamente.",
          );
      });
    return () => controller.abort();
  }, [path]);
  async function enter() {
    if (busy) return;
    B(true);
    try {
      const context = {};
      window.dispatchEvent(
        new CustomEvent("sky-current-call", { detail: context }),
      );
      if (
        inside &&
        !info.keep &&
        (context.active || location.search.includes("direta")) &&
        !(await ask("Encerrar a chamada atual e abrir este destino?"))
      ) {
        B(false);
        return;
      }
      if (legacy) {
        sessionStorage.accept = path;
        location.assign(path);
        return;
      }
      const r = await fetch(api, { method: "POST" });
      if (!r.ok) throw Error();
      const data = await r.json();
      if (
        info.keep &&
        !window.dispatchEvent(
          new CustomEvent("sky-destination", {
            detail: data,
            cancelable: true,
          }),
        )
      ) {
        close();
        return;
      }
      sessionStorage.destination = JSON.stringify(data);
      location.assign("/?grupo=" + data.group);
    } catch {
      E(
        "Não foi possível entrar. Verifique sua conexão e a validade do convite.",
      );
      B(false);
    }
  }
  return (
    <div className="sky-mask">
      <section
        className="sky-card"
        role="dialog"
        aria-label="Prévia do convite"
      >
        {logo}
        {info?.server && (
          <div
            className="sky-destination"
            style={{
              backgroundColor: info.banner || "#872836",
              ...(info.cover && {
                backgroundImage:
                  "linear-gradient(90deg,#111123b8,#14132799),url(" +
                  info.cover +
                  ")",
                backgroundSize: "cover",
                backgroundPosition: "center",
              }),
            }}
          >
            <img
              alt=""
              src={
                info.image ||
                (info.mode === "hotel"
                  ? "/sky-hotel-preview.png"
                  : info.mode === "scene"
                    ? "/preview.png"
                    : "/planet.svg")
              }
            />
            <div>
              <small>
                {
                  {
                    call: "Chamada",
                    invite: "Sala",
                    hotel: "Hotel",
                    user: "Perfil",
                    channel: "Canal",
                    message: "Mensagem",
                    server: "Servidor",
                  }[info.kind]
                }
              </small>
              <strong>{info.server}</strong>
            </div>
          </div>
        )}
        <h2>
          {info?.title || (error ? "Convite indisponível" : "Abrindo convite…")}
        </h2>
        {info && (
          <p>
            {legacy ? info.by : "Convite de " + info.by}
            {info.count != null ? " · " + info.count + " na sala" : ""}
            {info.until
              ? " · Até " + new Date(info.until).toLocaleString("pt-BR")
              : ""}
          </p>
        )}
        {info?.description && <p>{info.description}</p>}
        {info?.member && (
          <p>
            {info.keep
              ? "Você já está neste servidor. Sua conexão será mantida."
              : "Você já está neste servidor."}
          </p>
        )}
        {info?.uses > 0 && (
          <p>
            {info.uses === 1
              ? "Último uso disponível"
              : info.uses + " usos disponíveis"}
          </p>
        )}
        {error && <p role="alert">{error}</p>}
        {info && (
          <>
            {!desktop && !legacy && (
              <a className="sky-cta" href={"concordsky:/" + path}>
                Abrir no Concord Sky
              </a>
            )}
            <button disabled={busy} onClick={enter}>
              {busy
                ? "Abrindo…"
                : info.member
                  ? "Ir para o destino"
                  : desktop
                    ? "Aceitar convite"
                    : "Continuar pelo navegador"}
            </button>
            {!legacy && (
              <button
                onClick={(e) => {
                  const b = e.currentTarget;
                  navigator.clipboard
                    .writeText(path.slice(1))
                    .then(() => (b.textContent = "Código copiado"))
                    .catch(() => E(path.split("/").pop()));
                }}
              >
                Copiar código
              </button>
            )}
          </>
        )}
        {!desktop && (
          <a
            href={origin + "/downloads"}
            target="_blank"
            rel="noopener noreferrer"
          >
            Baixar aplicativo
          </a>
        )}
        <button disabled={busy} onClick={close}>
          Cancelar
        </button>
      </section>
    </div>
  );
}
export function Portal({ children }) {
  const query = new URLSearchParams(location.search);
  const legacy =
    query.has("grupo") &&
    query.has("sala") &&
    (parseInvite(origin + location.search) || "/invalid");
  const [path, P] = useState(() =>
    location.pathname !== "/" && location.pathname !== "/downloads"
      ? parseInvite(
          origin + location.pathname + location.search + location.hash,
        ) || "/invalid"
      : legacy && sessionStorage.accept !== legacy
        ? legacy
        : "",
  );
  useEffect(() => {
    const handle = (e) => P(e.detail);
    window.addEventListener("preview-link", handle);
    return () => window.removeEventListener("preview-link", handle);
  }, []);
  useEffect(() => {
    sessionStorage.removeItem("accept");
    return window.orbitaDesktop?.onLink((raw) => {
      const p = parseInvite(raw);
      if (p) P(p);
    });
  }, []);
  const close = () => {
    P("");
    if (
      location.pathname !== "/" ||
      (legacy && location.search.includes("sala="))
    )
      location.assign("/");
  };
  return (
    <>
      {location.pathname === "/" &&
      ((query.has("grupo") && (!legacy || !path)) || query.has("direta")) ? (
        children
      ) : (
        <Home preview={P} />
      )}
      {path && (
        <Preview
          inside={query.has("grupo") || query.has("direta")}
          key={path}
          path={path}
          close={close}
        />
      )}
    </>
  );
}
function Home({ preview }) {
  const [update, updateAvailable] = useState("");
  useEffect(() => {
    const check = () => {
      if (!document.hidden)
        fetch(origin + "/api/version", { cache: "no-store" })
          .then((r) => r.json())
          .then((v) => {
            if (
              v.version.localeCompare(version, undefined, { numeric: true }) > 0
            )
              updateAvailable(v.version);
          })
          .catch(() => {});
    };
    check();
    const timer = setInterval(check, 1800000);
    return () => clearInterval(timer);
  }, []);
  const [tab, T] = useState(location.search.includes("code=") ? 4 : 0),
    [panel, S] = useState(""),
    [error, E] = useState(""),
    [profile, A] = useState(JSON.parse(localStorage.profile)),
    [value, V] = useState("");
  const [notice, showNotice] = useState(() => sessionStorage.serverNotice);
  useEffect(() => {
    sessionStorage.removeItem("serverNotice");
    const owner = localStorage.skyOwner;
    if (owner && localStorage.getItem("removedServers:" + owner)) {
      import("./Social")
        .then((m) => m.syncRemovedServers(owner))
        .catch(() => {
          /* Retry when the profile opens. */
        });
    }
  }, []);
  const list = Object.entries(groups()).filter(([id]) =>
    /^[-a-z0-9]{8,50}$/.test(id),
  );
  const open = (p) => {
    S(p);
    E("");
    V("");
  };
  function go(id, page = tab) {
    location.assign(
      "/?grupo=" +
        id +
        (page === 1 ? "&view=friends" : page === 3 ? "&view=hotel" : ""),
    );
  }
  function save(id, name) {
    localStorage.groups = JSON.stringify({ ...groups(), [id]: name });
  }
  function submit(e) {
    e.preventDefault();
    if (panel === "Entrar por convite") {
      const p = parseInvite(value);
      if (!p) return E("Cole o link completo ou o código do convite.");
      open("");
      preview(p);
    } else {
      const id = crypto.randomUUID();
      sessionStorage.newGroup = id;
      save(id, value.trim());
      go(id, tab === 3 ? 3 : 0);
    }
  }
  const tabs = ["Início", "Mensagens", "Servidores", "Hotel", "Perfil"];
  return (
    <div className="sky-home">
      <div className="sky-side">
        {logo}
        <nav>
          {[House, MessagesSquare, Layers, Hotel, UserRound].map((Icon, i) => (
            <button
              key={i}
              aria-current={i === tab ? "page" : undefined}
              onClick={() => T(i)}
            >
              <Icon />
              {tabs[i]}
            </button>
          ))}
        </nav>
        <button className="sky-self" onClick={() => T(4)}>
          {profile.photo ? (
            <img src={profile.photo} alt="" width="34" />
          ) : (
            <UserRound />
          )}
          <b>{profile.name}</b>
          <Settings />
        </button>
      </div>
      <div className="sky-scroll">
        <div className="sky-width">
          <div className="sky-top">
            {logo}
            <b>{tabs[tab]}</b>
            {desktop ? (
              <button onClick={() => window.orbitaDesktop.openDownloads()}>
                <Download />
                Downloads
              </button>
            ) : (
              <a href={origin + "/downloads"}>
                <Download />
                Downloads
              </a>
            )}
          </div>
          {notice && (
            <div className="sky-notice" role="status">
              {notice}
              <button
                aria-label="Dispensar aviso"
                onClick={() => showNotice("")}
              >
                <X />
              </button>
            </div>
          )}
          {update && (
            <section className="sky-card">
              <strong>Versão {update} disponível</strong>
              <button
                onClick={() =>
                  desktop
                    ? window.orbitaDesktop.openDownloads()
                    : location.reload()
                }
              >
                {desktop ? "Ver downloads" : "Atualizar página"}
              </button>
              <button onClick={() => updateAvailable("")}>Mais tarde</button>
            </section>
          )}
          {tab === 0 && (
            <>
              <section className="sky-hero">
                <div>
                  <small>CONCORD SKY &nbsp; / &nbsp; 4.0</small>
                  <h1>Olá, {profile.name}!</h1>
                  <p>
                    Reúna sua turma para conversar, ouvir música ou ver um
                    filme.
                  </p>
                  <button
                    className="sky-cta"
                    onClick={() => open("Criar servidor")}
                  >
                    <Plus />
                    Criar servidor
                  </button>
                  <button onClick={() => open("Entrar por convite")}>
                    <Link2 />
                    Entrar por convite
                  </button>
                </div>
                <svg aria-hidden="true" viewBox="0 0 330 245">
                  <defs>
                    <linearGradient id="orb" x2=".65" y2="1">
                      <stop stopColor="#ffd9cd" />
                      <stop offset=".44" stopColor="#f4354c" />
                      <stop offset="1" stopColor="#821828" />
                    </linearGradient>
                  </defs>
                  <g transform="rotate(-24 165 120)">
                    <ellipse
                      cx="165"
                      cy="124"
                      rx="159"
                      ry="44"
                      stroke="#ff9fa4"
                      strokeWidth="3"
                      fill="none"
                    />
                    <circle cx="165" cy="124" r="84" fill="url(#orb)" />
                    <path
                      d="M6 124a159 44 0 0 0 318 0"
                      fill="none"
                      stroke="#cfdeff"
                      strokeWidth="7"
                    />
                    <circle cx="50" cy="151" r="12" fill="#fcbea4" />
                  </g>
                  {[
                    [45, 63],
                    [253, 190],
                    [278, 44],
                    [83, 214],
                    [224, 14],
                  ].map(([x, y]) => (
                    <path
                      key={x}
                      transform={"translate(" + x + " " + y + ")"}
                      fill="#eeeaff"
                      d="M0 -10 Q1 0 9 0 Q0 1 0 10 Q-1 0 -9 0 Q0 -1 0 -10"
                    />
                  ))}
                </svg>
              </section>
              <div className="sky-short">
                {[
                  [
                    Headphones,
                    "Chamada P2P",
                    "Conexão direta",
                    () => location.assign("/?direta"),
                  ],
                  [Users, "Amigos", "Conversas e pedidos", () => T(1)],
                  [Hotel, "Sky Hotel", "Visitar quartos", () => T(3)],
                ].map(([Icon, name, sub, action]) => (
                  <button key={name} onClick={action}>
                    <Icon />
                    <span>
                      {name}
                      <small>{sub}</small>
                    </span>
                    <ArrowUpRight />
                  </button>
                ))}
              </div>
            </>
          )}
          {tab === 1 && (
            <>
              <h2>Chamadas perdidas</h2>
              {JSON.parse(localStorage.missedCalls || "[]").map((v, i) => (
                <p key={i}>
                  {v.name} · {new Date(v.time).toLocaleString("pt-BR")}
                </p>
              ))}
              {!localStorage.missedCalls && <p>Nenhuma chamada perdida.</p>}
            </>
          )}
          {tab !== 4 ? (
            <>
              <h2>
                {
                  [
                    "Seus servidores",
                    "Amigos e mensagens",
                    "Servidores",
                    "Sky Hotel",
                  ][tab]
                }
              </h2>
              {tab === 3 && <p>Escolha um servidor para visitar o Hotel.</p>}
              <ServerFolders list={list} go={go} manage={tab === 2} />
              {!list.length && (
                <div className="sky-empty">
                  <Radio />
                  <div>
                    <strong>
                      {tab === 1
                        ? "Nenhuma conversa ainda"
                        : "Você ainda não participa de um servidor"}
                    </strong>
                    <p>
                      Crie um espaço para seus amigos ou entre com um convite.
                    </p>
                  </div>
                </div>
              )}
              {tab !== 0 && (
                <div className="sky-actions">
                  <button onClick={() => open("Criar servidor")}>
                    <Plus />
                    Criar servidor
                  </button>
                  <button onClick={() => open("Entrar por convite")}>
                    <Link2 />
                    Entrar por convite
                  </button>
                </div>
              )}
              {tab === 0 && (
                <>
                  <h2>Novidades</h2>
                  <p>
                    Agora você pode conferir o destino de um convite antes de
                    entrar e compartilhar o acesso por QR Code.
                  </p>
                </>
              )}
            </>
          ) : (
            <>
              <h2>Seu perfil neste aparelho</h2>
              <div className="sky-card">
                <label>
                  Nome de exibição
                  <input
                    maxLength={22}
                    value={profile.name}
                    onChange={(e) => A({ ...profile, name: e.target.value })}
                  />
                </label>
                <button
                  disabled={!profile.name.trim()}
                  onClick={() => {
                    localStorage.profile = JSON.stringify(profile);
                    T(0);
                  }}
                >
                  <Check />
                  Salvar nome
                </button>
                <p>
                  O perfil de convidado fica neste aparelho. Desinstalar ou
                  apagar os dados pode fazer você perder o acesso ao histórico,
                  aos grupos e às permissões locais.
                </p>
                {window.Notification &&
                  Notification.permission === "default" && (
                    <button
                      onClick={() =>
                        Notification.requestPermission().then(() => T(0))
                      }
                    >
                      Permitir notificações de chamadas
                    </button>
                  )}
                <React.Suspense fallback="Carregando conta…">
                  <Social group={localStorage.group} save={save} go={go} />
                </React.Suspense>
              </div>
            </>
          )}
        </div>
      </div>
      {panel && (
        <div className="sky-mask">
          <form className="sky-card" onSubmit={submit}>
            <h2>{panel}</h2>
            <input
              autoFocus
              required
              aria-label={
                panel.startsWith("Criar")
                  ? "Nome do servidor"
                  : "Link ou código do convite"
              }
              maxLength={panel.startsWith("Criar") ? 32 : 500}
              placeholder={
                panel.startsWith("Criar")
                  ? "Nome do servidor"
                  : "Link ou código do convite"
              }
              value={value}
              onChange={(e) => V(e.target.value)}
            />
            {error && <p role="alert">{error}</p>}
            <button className="sky-cta" disabled={!value.trim()}>
              Continuar
            </button>
            <button type="button" onClick={() => open("")}>
              Cancelar
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
