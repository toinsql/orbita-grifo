import { AssetEditor } from "./AssetEditor";
import React, { useState, useRef, useEffect } from "react";
import {
  Settings,
  Users,
  Volume2,
  ScrollText,
  KeyRound,
  Smile,
  LogOut,
  ListTree,
  ArrowUp,
  ArrowDown,
  GripVertical,
  ChevronLeft,
  X,
  LockKeyhole,
  Megaphone,
  Clock3,
  Plus,
  ShieldCheck,
  Trash2,
  Hash,
  CircleCheck,
} from "lucide-react";
import { socket } from "./call";
import "./governance.css";

const privileges = [
  ["read", "Visualizar"],
  ["post", "Publicar"],
  ["files", "Anexar"],
];
const roleOrder = (h) => h.data.roles || [];
const channelList = (h) => h.data.threads.filter((t) => !t.members);
const categories = (list) => [...new Set(list.map((t) => t.category))];

function Toggle({ icon: Icon, label, note, value, change, disabled }) {
  return (
    <label className="gov-toggle">
      <Icon size={19} />
      <span>
        <strong>{label}</strong>
        <small>{note}</small>
      </span>
      <input
        type="checkbox"
        disabled={disabled}
        checked={value}
        onChange={(e) => change(e.target.checked)}
        aria-label={label}
      />
    </label>
  );
}
function Channel({ h, channel, save, busy, voice = false }) {
  const [limit, setLimit] = useState(channel?.limit || 18);
  const [name, setName] = useState(channel?.name || "");
  const [category, setCategory] = useState(
    channel?.category || h.pane.slice(5) || "Conversas",
  );
  const [announcement, announce] = useState(!!channel?.announcement);
  const [privateChannel, lock] = useState(!!channel?.private);
  const [minutes, duration] = useState(channel?.until ? "keep" : "0");
  const [rules, setRules] = useState(channel?.rules || []);
  const [subject, pick] = useState("");
  const general = channel?.id === "geral";
  const roles = ["Membro", ...roleOrder(h)];
  const available = h.data.members.filter(
    (p) => !["Dono", "Moderador"].includes(p.role),
  );
  const key = (r) => (r.uid ? "u" + r.uid : "r" + r.role);
  const selected = rules.map(key);
  const choice = (v, text) => (
    <option value={v} key={v} disabled={selected.includes(v)}>
      {text}
    </option>
  );
  const change = (i, k, val) =>
    setRules(
      rules.map((row, index) =>
        i === index ? { ...row, [k]: val === "" ? null : val === "yes" } : row,
      ),
    );
  async function submit(e) {
    e.preventDefault();
    if (voice) {
      if (
        await save({
          op: "voice",
          id: channel.id,
          limit: Number(limit),
          private: privateChannel,
          rules,
        })
      )
        h.P("voice");
      return;
    }
    const result = await save({
      op: "channel",
      id: channel?.id,
      name,
      category,
      private: privateChannel,
      announcement,
      minutes: minutes === "keep" ? null : Number(minutes),
      rules,
    });
    if (result) h.go(result.id);
  }
  return (
    <form onSubmit={submit}>
      {voice ? (
        <>
          <h3>{channel.name}</h3>
          <label>
            Limite de participantes
            <input
              type="number"
              min="1"
              max="18"
              value={limit}
              required
              onChange={(e) => setLimit(e.target.value)}
            />
            <small>
              O cinema comporta até 18 pessoas e os demais cenários, até oito. O
              limite menor prevalece.
            </small>
          </label>
        </>
      ) : (
        <>
          <div className="gov-columns">
            <label>
              Nome do canal
              <input
                required
                placeholder="Nome do canal"
                maxLength={32}
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </label>
            <label>
              Categoria
              <input
                list="sky-cats"
                maxLength={24}
                value={category}
                onChange={(e) => setCategory(e.target.value)}
              />
            </label>
            <datalist id="sky-cats">
              {categories(channelList(h)).map((x) => (
                <option key={x} value={x} />
              ))}
            </datalist>
          </div>
          <Toggle
            icon={Megaphone}
            label="Anúncios"
            note="Apenas a moderação e quem tiver permissão podem publicar."
            value={announcement}
            change={announce}
          />
        </>
      )}
      {!general && (
        <>
          <Toggle
            icon={LockKeyhole}
            label="Canal privado"
            note="Visível à moderação e a quem puder visualizar pelas regras abaixo."
            value={privateChannel}
            change={lock}
          />
          {!voice && (
            <label>
              <span>
                <Clock3 size={16} /> Duração
              </span>
              <select
                value={minutes}
                onChange={(e) => duration(e.target.value)}
              >
                {channel?.until && (
                  <option value="keep">
                    Até {new Date(channel.until).toLocaleString("pt-BR")}
                  </option>
                )}
                <option value="0">Permanente</option>
                <option value="15">15 minutos</option>
                <option value="60">1 hora</option>
                <option value="1440">1 dia</option>
                <option value="10080">7 dias</option>
              </select>
            </label>
          )}
        </>
      )}
      <h3>Permissões do canal</h3>
      <p>
        A regra individual tem prioridade sobre o cargo.{" "}
        {voice
          ? "Quem perder o acesso será desconectado da sala."
          : "Para anexar, é preciso poder publicar."}{" "}
        A moderação mantém acesso.
      </p>
      <div className="gov-add">
        <select
          aria-label="Cargo ou pessoa"
          value={subject}
          onChange={(e) => pick(e.target.value)}
        >
          <option value="">Escolher cargo ou pessoa</option>
          <optgroup label="Cargos">
            {roles.map((r) => choice("r" + r, r))}
          </optgroup>
          <optgroup label="Pessoas">
            {available.map((p) => choice("u" + p.uid, p.name))}
          </optgroup>
        </select>
        <button
          aria-label="Adicionar regra"
          type="button"
          disabled={!subject}
          onClick={() => {
            setRules([
              ...rules,
              { [subject[0] === "u" ? "uid" : "role"]: subject.slice(1) },
            ]);
            pick("");
          }}
        >
          <Plus />
        </button>
      </div>
      {rules.map((r, i) => (
        <section className="gov-rule" key={key(r)}>
          <div>
            <strong>
              {r.role ||
                h.who(r.uid)?.name ||
                "Membro offline · " + r.uid.slice(-6)}
            </strong>
            <button
              type="button"
              aria-label="Remover regra"
              onClick={() => setRules(rules.filter((x) => x !== r))}
            >
              <Trash2 size={16} />
            </button>
          </div>
          <div>
            {(voice ? [["read", "Entrar"]] : privileges).map(([k, label]) =>
              general && k === "read" ? null : (
                <label key={k}>
                  {label}
                  <select
                    value={r[k] == null ? "" : r[k] ? "yes" : "no"}
                    onChange={(e) => change(i, k, e.target.value)}
                  >
                    <option value="">Herdar</option>
                    <option value="yes">Permitir</option>
                    <option value="no">Negar</option>
                  </select>
                </label>
              ),
            )}
          </div>
        </section>
      ))}
      {(privateChannel || rules.some((r) => r.read === false)) && (
        <p>
          Restringir a leitura revoga os convites anteriores para este canal e
          suas mensagens.
        </p>
      )}
      {minutes !== "0" && (
        <p>Ao expirar, o canal e seu histórico serão removidos.</p>
      )}
      <footer>
        <button className="primary" disabled={busy || !name.trim()}>
          {voice ? "Salvar sala" : channel ? "Salvar canal" : "Criar canal"}
        </button>
      </footer>
    </form>
  );
}

function Ordered({ render, items, reorder, label, disabled }) {
  const [over, mark] = useState(-1);
  const drag = useRef(null);
  const list = useRef();
  useEffect(() => () => clearTimeout(drag.current?.timer), []);
  const move = (from, to) => {
    if (disabled || from === to || to < 0 || to >= items.length) return;
    const next = items.slice();
    next.splice(to, 0, ...next.splice(from, 1));
    reorder(next);
  };
  function start(e, index) {
    if (disabled || e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const state = (drag.current = {
      index,
      to: index,
      ready: e.pointerType !== "touch",
      pointer: e.pointerId,
    });
    state.timer = setTimeout(() => {
      state.ready = true;
      mark(index);
    }, 250);
  }
  function slide(e) {
    const d = drag.current;
    if (!d?.ready || d.pointer !== e.pointerId) return;
    const rows = Array.from(list.current.children);
    const i = rows.findIndex(
      (x) => e.clientY < x.getBoundingClientRect().bottom,
    );
    d.to = i < 0 ? rows.length - 1 : i;
    mark(d.to);
    const modal = list.current.closest(".gov-panel");
    const rect = modal.getBoundingClientRect();
    if (e.clientY > rect.bottom - 42) modal.scrollBy(0, 16);
    if (e.clientY < rect.top + 42) modal.scrollBy(0, -16);
  }
  function end(e) {
    const d = drag.current;
    if (!d || d.pointer !== e.pointerId) return;
    clearTimeout(d.timer);
    drag.current = null;
    mark(-1);
    if (e.type === "pointerup" && d.ready) move(d.index, d.to);
  }
  return (
    <div className="gov-order" ref={list}>
      {items.map((x, i) => (
        <div key={x} className={over === i ? "gov-over" : ""}>
          <button
            type="button"
            aria-label={"Arrastar " + label(x)}
            className="gov-handle"
            onPointerDown={(e) => start(e, i)}
            onPointerMove={slide}
            onPointerUp={end}
            onPointerCancel={end}
            onLostPointerCapture={end}
          >
            <GripVertical />
          </button>
          <b>{render ? render(x) : label(x)}</b>
          <button
            type="button"
            aria-label={"Subir " + label(x)}
            disabled={disabled || i === 0}
            onClick={() => move(i, i - 1)}
          >
            <ArrowUp />
          </button>
          <button
            type="button"
            aria-label={"Descer " + label(x)}
            disabled={disabled || i === items.length - 1}
            onClick={() => move(i, i + 1)}
          >
            <ArrowDown />
          </button>
        </div>
      ))}
    </div>
  );
}
function Arrange({ h, save, busy }) {
  const list = channelList(h);
  const cats = categories(list);
  const ids = (cat) => list.filter((x) => x.category === cat).map((x) => x.id);
  const submit = (order) => save({ op: "order", order });
  return (
    <>
      <p>
        Arraste pela alça ou use as setas. No celular, mantenha a alça
        pressionada antes de arrastar. Para mudar a categoria, edite o canal.
      </p>
      <h3>Categorias</h3>
      <Ordered
        disabled={busy}
        items={cats}
        label={(x) => x}
        reorder={(order) => submit(order.flatMap(ids))}
      />
      {cats.map((cat) => (
        <React.Fragment key={cat}>
          <h3>{cat}</h3>
          <Ordered
            disabled={busy}
            items={ids(cat)}
            label={(id) => "#" + list.find((t) => t.id === id).name}
            reorder={(order) =>
              submit(cats.flatMap((x) => (x === cat ? order : ids(x))))
            }
          />
        </React.Fragment>
      ))}
    </>
  );
}
function RoleForm({ h, save, busy, current, select, ok }) {
  const item = h.data.roleSettings?.find((r) => r.name === current);
  const [name, N] = useState(current),
    [color, C] = useState(item?.color || "#79d4ff");
  const [moderate, M] = useState(!!item?.moderate),
    [post, P] = useState(item?.post !== false),
    [files, F] = useState(item?.files !== false);
  const [tab, show] = useState("Exibição");
  const dirty =
    color !== (item?.color || "#79d4ff") ||
    moderate !== !!item?.moderate ||
    post !== (item?.post !== false) ||
    files !== (item?.files !== false) ||
    name !== current;
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        if (await save({ op: "role", name, color, moderate, post, files }))
          select(name.trim());
      }}
    >
      <div className="gov-tabs">
        {["Exibição", "Permissões"].map((t) => (
          <button
            key={t}
            type="button"
            aria-pressed={t === tab}
            onClick={() => show(t)}
          >
            {t}
          </button>
        ))}
      </div>
      <div hidden={tab !== "Exibição"}>
        <div className="gov-role">
          <label>
            Cor
            <input
              type="color"
              value={color}
              onChange={(e) => C(e.target.value)}
            />
          </label>
          <label>
            Nome do cargo
            <input
              maxLength={32}
              disabled={!!current}
              value={name}
              onChange={(e) => N(e.target.value)}
            />
          </label>
        </div>
        <div className="gov-palette">
          {[
            "#79d4ff",
            "#ff6074",
            "#70dcbd",
            "#7fbaff",
            "#b199ff",
            "#ff99bc",
            "#ffab79",
            "#f4dc7b",
          ].map((hex) => (
            <button
              type="button"
              key={hex}
              style={{ background: hex }}
              aria-pressed={color === hex}
              aria-label={"Usar cor " + hex}
              onClick={() => C(hex)}
            >
              {color === hex && <CircleCheck />}
            </button>
          ))}
        </div>
        <div className="gov-preview">
          <img alt="" src={h.appearance.icon || "/planet.svg"} />
          <div>
            <small>Prévia no chat</small>
            <strong style={{ color }}>{h.me.name}</strong> ·{" "}
            {name || "Novo cargo"}
          </div>
        </div>
      </div>
      <div hidden={tab !== "Permissões"}>
        <Toggle
          icon={Hash}
          label="Publicar mensagens"
          note="Padrão para canais de texto comuns."
          value={post}
          change={P}
        />
        <Toggle
          icon={Plus}
          label="Enviar anexos"
          note="Inclui arquivos e mensagens de voz."
          value={files}
          change={F}
        />
        <Toggle
          icon={ShieldCheck}
          label="Moderar membros"
          note="Permite silenciar, expulsar, banir e excluir mensagens de cargos inferiores."
          value={moderate}
          change={M}
        />
      </div>
      <footer className="gov-save">
        {ok && !dirty && (
          <div role="status">
            <CircleCheck />
            Alterações salvas
          </div>
        )}
        {dirty && <span>Alterações não salvas</span>}
        <button className="primary" disabled={!name.trim() || busy || !dirty}>
          {current ? "Salvar cargo" : "Criar cargo"}
        </button>
      </footer>
    </form>
  );
}
function Roles({ h, save, busy, ok }) {
  const [current, select] = useState("");
  return (
    <>
      <label>
        Editar cargo
        <select value={current} onChange={(e) => select(e.target.value)}>
          <option value="">Novo cargo</option>
          {roleOrder(h).map((r) => (
            <option key={r}>{r}</option>
          ))}
        </select>
      </label>
      <RoleForm key={current} {...{ h, save, busy, current, select, ok }} />
      <h3>Hierarquia</h3>
      <p>
        Cargos superiores podem moderar os inferiores se tiverem permissão.{" "}
        {roleOrder(h).length > 1 && "Arraste pela alça para mudar a ordem."}
      </p>
      <div className="gov-fixed">
        <LockKeyhole size={16} />
        Dono
      </div>
      <div className="gov-fixed">
        <LockKeyhole size={16} />
        Moderador
      </div>
      <Ordered
        disabled={busy}
        render={(r) => (
          <button
            className="gov-role-link"
            aria-pressed={r === current}
            onClick={() => select(r)}
          >
            <i
              style={{
                background: h.data.roleSettings?.find((x) => x.name === r)
                  ?.color,
              }}
            />
            {r}
            <span>
              {h.data.members.filter((m) => m.role === r).length} <Users />
            </span>
          </button>
        )}
        items={roleOrder(h)}
        label={(r) => r}
        reorder={(order) => save({ op: "roleOrder", order })}
      />
      <div className="gov-fixed">
        <LockKeyhole size={16} />
        Membro
      </div>
    </>
  );
}
function ExitServer({ h }) {
  const deleting = h.pane === "delete";
  const [confirm, type] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function submit(e) {
    e.preventDefault();
    if (busy || confirm !== h.data.name) return;
    setBusy(true);
    setError("");
    try {
      const result = await socket
        .timeout(25000)
        .emitWithAck(deleting ? "server:delete" : "server:leave", {
          confirm,
          group: h.group,
        });
      if (result.error) setError(result.error);
    } catch {
      setError("Sem resposta. Verifique a conexão antes de tentar novamente.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <form onSubmit={submit}>
      <p>
        {deleting
          ? "Todos perderão acesso ao servidor. Canais, conversas e configurações serão excluídos e os convites deixarão de funcionar. Essa ação não pode ser desfeita."
          : "Você sairá em todos os dispositivos conectados com esta identidade. Seus cargos e acessos individuais serão removidos e seus convites deixarão de funcionar. As mensagens anteriores ficarão no servidor."}
      </p>
      <label>
        Digite o nome do servidor para confirmar<strong>{h.data.name}</strong>
        <input
          disabled={busy}
          autoComplete="off"
          value={confirm}
          onChange={(e) => type(e.target.value)}
        />
      </label>
      {error && <div role="alert">{error}</div>}
      <div className="gov-actions">
        <button type="button" disabled={busy} onClick={() => h.P("manage")}>
          Cancelar
        </button>
        <button
          type="submit"
          className="gov-danger"
          disabled={busy || confirm !== h.data.name}
        >
          {busy
            ? "Aguarde…"
            : deleting
              ? "Excluir definitivamente"
              : "Confirmar saída"}
        </button>
      </div>
    </form>
  );
}
function Transfer({ h, save, busy }) {
  const [uid, pick] = useState(""),
    [confirm, type] = useState("");
  return (
    <>
      <p>
        Você se tornará membro e perderá os poderes de proprietário. Só a nova
        pessoa poderá devolver a propriedade.
      </p>
      <label>
        Novo proprietário
        <select value={uid} onChange={(e) => pick(e.target.value)}>
          <option value="">Escolher membro online</option>
          {h.data.members
            .filter((p) => p.online && p.uid !== h.data.me)
            .map((p) => (
              <option key={p.uid} value={p.uid}>
                {p.name}
              </option>
            ))}
        </select>
      </label>
      <label>
        Digite o nome do servidor para confirmar<strong>{h.data.name}</strong>
        <input
          autoComplete="off"
          value={confirm}
          onChange={(e) => type(e.target.value)}
        />
      </label>
      <button
        className="gov-danger"
        disabled={busy || !uid || confirm !== h.data.name}
        onClick={async () => {
          if (await save({ op: "transfer", uid, confirm })) h.P("");
        }}
      >
        Transferir propriedade
      </button>
    </>
  );
}
function Welcome({ h, save, busy }) {
  const [value, set] = useState(h.data.welcome || "");
  return (
    <>
      <p>
        Novos visitantes verão esta mensagem ao entrar. Deixe em branco para
        desativar.
      </p>
      <label>
        Boas-vindas
        <textarea
          rows={5}
          maxLength={220}
          value={value}
          onChange={(e) => set(e.target.value)}
        />
      </label>
      <button
        className="primary"
        disabled={busy}
        onClick={() => save({ op: "welcome", text: value })}
      >
        Salvar mensagem
      </button>
    </>
  );
}
function Voice({ rooms, h, save, busy }) {
  const id = h.pane.slice(6);
  if (!id)
    return (
      <>
        <p>
          Configure o limite de pessoas e o acesso às salas de voz, cinema e
          Hotel.
        </p>
        {rooms.map((r) => (
          <button
            className="gov-room"
            key={r.id}
            onClick={() => h.P("voice:" + r.id)}
          >
            {r.restricted && <LockKeyhole />}
            {r.name}
            <span>
              {r.count} / {r.capacity}
            </span>
          </button>
        ))}
      </>
    );
  const room = rooms.find((r) => r.id === id);
  if (!room) return <p>Sala indisponível.</p>;
  return (
    <Channel
      h={h}
      channel={{ ...room, ...room.access }}
      save={save}
      busy={busy}
      voice
    />
  );
}
function Members({ h, renderPerson }) {
  const [query, set] = useState("");
  const list = h.data.members.filter((m) =>
    [m.name, m.role].some((v) =>
      v.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()),
    ),
  );
  return (
    <>
      <label>
        Buscar por nome ou cargo
        <input
          type="search"
          value={query}
          onChange={(e) => set(e.target.value)}
        />
      </label>
      {list.length === 0 && <p>Nenhum membro encontrado.</p>}
      {list.map((p) => (
        <div className="gov-member" key={p.uid}>
          {renderPerson(p)}
          <span style={{ borderColor: p.color }}>{p.role}</span>
        </div>
      ))}
    </>
  );
}
function Audit({ h }) {
  const list = [...h.data.reports, ...h.data.audit];
  return list.length ? (
    list.map((v, i) => (
      <p className="gov-event" key={i}>
        <strong>{v.name}</strong> · {v.action}
      </p>
    ))
  ) : (
    <p>Ainda não há registros de moderação.</p>
  );
}
export function Governance({ h, rooms, overview, renderPerson }) {
  const dialog = useRef(null);
  useEffect(() => {
    const el = dialog.current;
    el.showModal();
    el.querySelector("h2").focus();
    return () => el.close();
  }, []);
  const owner = h.me?.role === "Dono";
  const groups = [
    [
      "Servidor",
      [
        ["manage", "Visão geral", Settings],
        ["members", "Membros", Users],
        h.admin &&
          h.data.settingsVersion >= 3 && [
            "assets",
            "Emojis e figurinhas",
            Smile,
          ],
        owner && ["roles", "Cargos e hierarquia", ShieldCheck],
        h.admin && ["welcome", "Mensagem de boas-vindas", Megaphone],
      ],
    ],
    [
      "Canais",
      h.admin && [
        ["arrange", "Organizar canais e categorias", ListTree],
        ["voice", "Configurar salas", Volume2],
        ["text:Conversas", "Criar canal de texto", Plus],
      ],
    ],
    [
      "Moderação",
      h.admin && [
        ["audit", "Registro da moderação", ScrollText],
        owner && ["transfer", "Transferir propriedade", KeyRound],
      ],
    ],
    [
      "Acesso",
      h.data.settingsVersion >= 2 && [
        owner
          ? ["delete", "Excluir servidor", Trash2]
          : ["leave", "Sair do servidor", LogOut],
      ],
    ],
  ];
  const [busy, B] = useState(false),
    [error, E] = useState(""),
    [ok, O] = useState(false);
  const panel = h.pane.split(":")[0];
  const Component = {
    assets: AssetEditor,
    delete: ExitServer,
    leave: ExitServer,
    members: Members,
    audit: Audit,
    voice: Voice,
    text: Channel,
    edit: Channel,
    arrange: Arrange,
    roles: Roles,
    transfer: Transfer,
    welcome: Welcome,
  }[panel];
  const channel =
    panel === "edit"
      ? channelList(h).find((t) => t.id === h.pane.slice(5))
      : null;
  const title = {
    assets: "Emojis e figurinhas",
    delete: "Excluir servidor",
    leave: "Sair do servidor",
    manage: "Visão geral",
    members: "Membros",
    audit: "Registro da moderação",
    voice: "Configurar salas",
    text: "Criar canal",
    edit: "Editar canal",
    arrange: "Organizar canais",
    roles: "Cargos e hierarquia",
    transfer: "Transferir propriedade",
    welcome: "Boas-vindas",
  }[panel];
  async function save(payload) {
    B(true);
    E("");
    O(false);
    try {
      const response = await socket
        .timeout(8000)
        .emitWithAck("server:configure", payload);
      if (response.error) E(response.error);
      else {
        O(true);
        return response;
      }
    } catch {
      E("Sem resposta do servidor. Confira a conexão e tente novamente.");
    } finally {
      B(false);
    }
  }
  const allowed =
    panel === "members" ||
    (panel === "leave" && !owner) ||
    (h.admin &&
      (panel !== "edit" || channel) &&
      (!["roles", "transfer", "delete", "leave"].includes(panel) || owner));
  return (
    <dialog
      className={"hub-modal gov-shell gov-" + panel + "-page"}
      aria-label={"Configurações de " + h.data.name}
      ref={dialog}
      onCancel={(e) => {
        e.preventDefault();
        h.P("");
      }}
    >
      <nav aria-label="Configurações do servidor">
        <div className="gov-server">
          <img src={h.appearance.icon || "/planet.svg"} alt="" />
          <strong>{h.data.name}</strong>
        </div>
        {groups.map(
          ([name, links]) =>
            links && (
              <div key={name}>
                <h3>{name}</h3>
                {links.map((link) => {
                  if (!link) return null;
                  const [id, text, Icon] = link;
                  return (
                    <button
                      key={id}
                      className={
                        ["transfer", "delete", "leave"].includes(id)
                          ? "danger-link"
                          : ""
                      }
                      aria-current={
                        panel === id.split(":")[0] ? "page" : undefined
                      }
                      onClick={() => h.P(id)}
                    >
                      <Icon />
                      {text}
                    </button>
                  );
                })}
              </div>
            ),
        )}
      </nav>
      <section aria-label={title} className="gov-panel">
        <header>
          {panel !== "manage" && (
            <button
              className="gov-back"
              aria-label="Voltar"
              onClick={() =>
                h.P(h.pane.startsWith("voice:") ? "voice" : "manage")
              }
            >
              <ChevronLeft />
            </button>
          )}
          <h2 tabIndex={-1}>
            <span className="gov-context">
              <img alt="" src={h.appearance.icon || "/planet.svg"} />
              {h.data.name}
            </span>
            {title}
          </h2>
          <button
            className="gov-close"
            aria-label="Fechar"
            onClick={() => h.P("")}
          >
            <X />
          </button>
        </header>
        <div className="gov-body" onChange={() => O(false)}>
          {panel === "manage" ? (
            overview
          ) : allowed && Component ? (
            <Component
              {...{ h, channel, busy, save, rooms, renderPerson, ok }}
            />
          ) : (
            <p>Esta configuração não está mais disponível.</p>
          )}
          {error && <div role="alert">{error}</div>}
          {ok && panel !== "roles" && (
            <div role="status">
              <CircleCheck size={17} /> Alterações salvas
            </div>
          )}
        </div>
      </section>
    </dialog>
  );
}
