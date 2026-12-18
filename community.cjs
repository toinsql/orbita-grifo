const { randomUUID, createHash } = require("node:crypto");
const communities = new WeakMap();
const clean = (s, len = 64) =>
  typeof s === "string" ? s.trim().slice(0, len) : "";
const channel = (id, name, category = "Conversas", members = null) => ({
  id,
  name,
  category,
  members,
  messages: [],
  seq: 0,
});
const visible = (ch, uid) => ch && (!ch.members || ch.members.includes(uid));
const reacts = ["❤️", "👍", "😂", "🎉", "🔥", "👀", "🥲"];
function connect(io, s, space, profile, identity, saved, persist) {
  let g = communities.get(space);
  const uid = createHash("sha256")
    .update(
      s.data.group +
        "|" +
        (/^[a-f0-9-]{36,80}$/.test(identity) ? identity : randomUUID()),
    )
    .digest("hex")
    .slice(0, 32);
  if (!g) {
    g = {
      owner: uid,
      name: "Turma do Sky",
      users: new Map(),
      connections: new Map(),
      threads: new Map(),
      audit: [],
      blocked: new Map(),
      friends: new Map(),
      bans: new Set(),
      tickets: new Map(),
      roles: [],
      reports: [],
      storage: 0,
    };
    for (const [id, label, cat] of [
      ["geral", "geral", "Conversas"],
      ["memes", "memes", "Conversas"],
      ["eventos", "eventos", "Comunidade"],
    ])
      g.threads.set(id, channel(id, label, cat));
    if (saved) {
      Object.assign(g, {
        name: saved.name,
        owner: saved.owner,
        roles: saved.roles,
        audit: saved.audit,
        users: new Map(saved.users),
        bans: new Set(saved.bans),
        friends: new Map(saved.friends),
        blocked: new Map(saved.blocked.map(([k, l]) => [k, new Set(l)])),
        threads: new Map(saved.threads),
      });
    }
    communities.set(space, g);
  }
  if (g.bans.has(uid)) {
    s.emit("errorMsg", "Acesso suspenso neste grupo.");
    s.disconnect();
    return;
  }
  const member = g.users.get(uid) || {
    uid,
    role: g.owner === uid ? "Dono" : "Membro",
  };
  g.users.set(uid, member);
  g.connections.set(s.id, { s, uid });
  const muted = () => member.muted;
  const admin = () => uid === g.owner || member.role === "Moderador";
  const block = (a, b) => g.blocked.get(a)?.has(b);
  const tell = (to, ...args) => {
    for (const c of g.connections.values()) if (c.uid === to) c.s.emit(...args);
  };
  const emit = (ch, ...args) => {
    for (const c of g.connections.values())
      if (visible(ch, c.uid)) c.s.emit(...args);
  };
  function roster(to) {
    const u = g.users.get(to);
    const members = Array.from(g.users.values())
      .filter(
        (m) =>
          m.online ||
          m.uid === to ||
          g.friends.has([m.uid, to].sort().join(":")) ||
          [...g.threads.values()].some(
            (t) => t.members?.includes(to) && t.members.includes(m.uid),
          ),
      )
      .map((m) => ({
        ...m,
        online: m.online && m.status !== "Invisível",
        friend: g.friends.get([m.uid, to].sort().join(":")) || null,
        blocked: !!block(to, m.uid),
      }));
    const threads = [...g.threads.values()]
      .filter((t) => visible(t, to))
      .map(({ id, name, category, members, seq }) => ({
        id,
        name,
        category,
        members,
        seq,
      }));
    return {
      me: to,
      name: g.name,
      members,
      threads,
      roles: g.roles,
      audit: ["Dono", "Moderador"].includes(u.role) ? g.audit : [],
      reports: ["Dono", "Moderador"].includes(u.role) ? g.reports : [],
    };
  }
  function broadcast() {
    for (const c of g.connections.values())
      c.s.emit("community", roster(c.uid));
  }
  function log(action) {
    g.audit.unshift({ name: member.name, action, time: Date.now() });
    g.audit.length = Math.min(g.audit.length, 45);
  }
  function sync(p = {}) {
    Object.assign(member, {
      name: profile.name,
      avatar: profile.avatar,
      online: true,
    });
    if (typeof p.bio === "string") member.bio = clean(p.bio, 120);
    if (["Online", "Ausente", "Ocupado", "Invisível"].includes(p.status))
      member.status = p.status;
    if (!member.status) member.status = "Online";
    if (typeof p.banner === "string" && /^#[a-f0-9]{6}$/i.test(p.banner))
      member.banner = p.banner;
    broadcast();
  }
  profile.uid = uid;
  const fail = (msg) => s.emit("errorMsg", msg);
  let stamp = 0,
    credits = 30;
  function permit(cost = 1) {
    const now = Date.now();
    credits = Math.min(30, credits + (now - stamp) / 200);
    stamp = now;
    if (credits < cost) return false;
    credits -= cost;
    return true;
  }
  s.on("community:action", (v = {}) => {
    if (!v || !permit(2)) return;
    const other = g.users.get(v.to),
      title = clean(v.name, 32),
      pair = [uid, v.to]
        .filter((t) => typeof t === "string")
        .sort()
        .join(":");
    switch (v.type) {
      case "rename":
        if (!admin() || !title) return;
        g.name = title;
        log("Renomeou o grupo para " + title);
        break;
      case "text": {
        if (!title || !admin() || g.threads.size >= 90)
          return fail("Somente a moderação pode criar canais disponíveis.");
        const t = channel(
          randomUUID(),
          title,
          clean(v.category, 24) || "Conversas",
        );
        g.threads.set(t.id, t);
        log("Criou #" + title);
        s.emit("opened", t.id);
        break;
      }
      case "dm": {
        if (!Array.isArray(v.ids)) return;
        const ids = [...new Set([uid, ...v.ids])].sort();
        if (
          ids.length < 2 ||
          ids.length > 10 ||
          ids.some((x) => !g.users.has(x) || ids.some((y) => block(x, y)))
        )
          return fail("Conversa indisponível.");
        const old = [...g.threads.values()].find(
          (t) => t.members?.join() === ids.join(),
        );
        if (!old && g.threads.size >= 140)
          return fail("Limite de conversas atingido");
        const t =
          old ||
          channel(
            randomUUID(),
            ids.length > 2 ? title || "Grupo privado" : "",
            "Privado",
            ids,
          );
        g.threads.set(t.id, t);
        s.emit("opened", t.id);
        break;
      }
      case "friend": {
        if (!other || uid === v.to || block(uid, v.to) || block(v.to, uid))
          return;
        const req = g.friends.get(pair);
        if (!req) g.friends.set(pair, uid);
        else if (req === v.to) g.friends.set(pair, "ok");
        else g.friends.delete(pair);
        break;
      }
      case "block": {
        if (!other || uid === v.to) return;
        const list = g.blocked.get(uid) || new Set();
        if (list.has(v.to)) list.delete(v.to);
        else list.add(v.to);
        g.blocked.set(uid, list);
        g.friends.delete(pair);
        break;
      }
      case "report":
        if (!other || other.uid === uid || !title) return;
        g.reports.unshift({
          name: other.name,
          action: title,
          time: Date.now(),
        });
        g.reports = g.reports.slice(0, 30);
        break;
      case "role":
        if (
          uid !== g.owner ||
          !title ||
          ["Dono", "Membro", "Moderador"].includes(title) ||
          g.roles.length >= 16
        )
          return;
        g.roles = [...new Set([...g.roles, title])];
        log("Criou o cargo " + title);
        break;
      case "assign":
        if (
          uid !== g.owner ||
          !other ||
          other.uid === uid ||
          !["Moderador", "Membro", ...g.roles].includes(title)
        )
          return;
        other.role = title;
        log(other.name + " recebeu o cargo " + title);
        break;
      case "mute":
      case "kick":
      case "ban": {
        if (
          !admin() ||
          !other ||
          other.uid === uid ||
          other.uid === g.owner ||
          (other.role === "Moderador" && uid !== g.owner)
        )
          return;
        if (v.type === "mute") other.muted = !other.muted;
        else {
          if (v.type === "ban") g.bans.add(v.to);
          for (const c of [...g.connections.values()])
            if (c.uid === v.to) {
              c.s.emit("errorMsg", "Removido pela moderação");
              c.s.disconnect();
            }
        }
        log(
          (v.type === "mute"
            ? other.muted
              ? "Silenciou "
              : "Reativou "
            : v.type === "ban"
              ? "Suspendeu "
              : "Removeu ") + other.name,
        );
        break;
      }
      default:
        return;
    }
    broadcast();
    persist();
  });
  s.on("thread:read", (id) => {
    if (!permit()) return;
    const t = g.threads.get(id);
    if (visible(t, uid)) s.emit("thread:history", id, t.messages, t.seq);
  });
  s.on("thread:typing", (id) => {
    const t = g.threads.get(id);
    if (visible(t, uid) && !muted() && permit())
      emit(t, "thread:typing", id, uid);
  });
  s.on("thread:write", (v = {}) => {
    const t = g.threads.get(v?.id);
    if (!visible(t, uid) || !permit()) return;
    if (t.members?.some((x) => block(x, uid) || block(uid, x)))
      return fail("Conversa indisponível.");
    if (!t.members && muted()) return fail("A moderação silenciou você.");
    const m = t.messages.find((m) => m.mid === v.mid),
      body = clean(v.text, 1600);
    if (v.op === "send") {
      const file = v.file;
      let attachment;
      if (file) {
        if (
          !permit(4) ||
          typeof file.data !== "string" ||
          file.data.length > 154000 ||
          !/^data:(image\/(jpeg|gif|png|webp)|audio\/(webm|ogg)|application\/(pdf|octet-stream)|text\/plain);base64,[A-Za-z0-9+/]+=*$/.test(
            file.data,
          )
        )
          return fail("Arquivo inválido ou maior que 110 KB.");
        if (g.storage + file.data.length > 8e6)
          return fail("Espaço temporário do grupo cheio.");
        attachment = { name: clean(file.name) || "arquivo", data: file.data };
        g.storage += file.data.length;
      }
      if (!body && !attachment) return;
      const quote = t.messages.find((a) => a.mid === v.reply);
      const poll = Array.isArray(v.options)
        ? v.options
            .slice(0, 6)
            .map((o) => clean(o, 45))
            .filter(Boolean)
        : [];
      const message = {
        mid: randomUUID(),
        uid,
        name: member.name,
        avatar: member.avatar,
        body,
        time: Date.now(),
        reactions: {},
        file: attachment,
        reply: quote && { uid: quote.uid, mid: quote.mid },
        poll: poll.length >= 2 ? { options: poll, votes: {} } : undefined,
      };
      t.messages.push(message);
      while (
        t.messages.length > 100 ||
        t.messages.reduce((sum, x) => sum + (x.file?.data.length || 0), 0) >
          650000
      ) {
        const old = t.messages.shift();
        g.storage -= old.file?.data.length || 0;
      }
    } else if (!m) return;
    else if (v.op === "edit" && m.uid === uid && body) {
      m.body = body;
      m.edited = true;
    } else if (
      v.op === "delete" &&
      (m.uid === uid || (!t.members && admin()))
    ) {
      t.messages.splice(t.messages.indexOf(m), 1);
      g.storage -= m.file?.data.length || 0;
    } else if (v.op === "pin" && (t.members || admin())) m.pin = !m.pin;
    else if (v.op === "react" && reacts.includes(v.emoji)) {
      const users = m.reactions[v.emoji] || [];
      m.reactions[v.emoji] = users.includes(uid)
        ? users.filter((x) => x !== uid)
        : [...users, uid];
    } else if (
      v.op === "vote" &&
      m.poll &&
      Number.isInteger(v.index) &&
      m.poll.options[v.index]
    )
      m.poll.votes[uid] = v.index;
    else return;
    persist();
    emit(t, "thread:changed", t.id, ++t.seq, uid);
  });
  s.on("disconnect", () => {
    g.connections.delete(s.id);
    member.online = [...g.connections.values()].some((c) => c.uid === uid);
    broadcast();
  });
  function snapshot() {
    return {
      name: g.name,
      owner: g.owner,
      roles: g.roles,
      audit: g.audit,
      users: [...g.users]
        .filter(
          ([id, p]) =>
            id === g.owner ||
            p.role !== "Membro" ||
            [...g.threads.values()].some((t) => t.members?.includes(id)) ||
            [...g.friends.keys()].some((k) => k.includes(id)),
        )
        .map(([id, p]) => [id, { ...p, online: false }]),
      bans: [...g.bans],
      friends: [...g.friends],
      blocked: [...g.blocked].map(([k, v]) => [k, [...v]]),
      threads: [...g.threads].map(([k, t]) => [
        k,
        {
          ...t,
          messages: t.messages
            .slice(-35)
            .map((m) => ({
              ...m,
              file: undefined,
              body: m.body || "Anexo expirado",
            })),
        },
      ]),
    };
  }
  return {
    snapshot,
    sync,
    admin,
    muted,
    blocked: (other) => block(uid, other) || block(other, uid),
    log,
  };
}
module.exports = connect;
