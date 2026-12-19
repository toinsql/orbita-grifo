const { randomUUID } = require("node:crypto");
const label = (s, n) => (typeof s === "string" ? s.trim().slice(0, n) : "");
const validColor = (s) => typeof s === "string" && /^#[0-9a-f]{6}$/i.test(s);
const base = ["Dono", "Moderador", "Membro"];
const admin = (g, id) =>
  id === g.owner || g.users.get(id)?.role === "Moderador";
const role = (g, name) => g.roleSettings?.find((r) => r.name === name);
const inactive = (t) => !!t?.until && t.until <= Date.now();
const restricted = (t) =>
  !!t && (t.private || t.rules?.some((r) => r.read === false));
const shareable = (t) => !!t && !t.members && !inactive(t) && !restricted(t);
function canModerate(g, id, other) {
  if (!other || other.uid === id || other.uid === g.owner) return false;
  if (id === g.owner) return true;
  const name = g.users.get(id)?.role;
  if (name === "Moderador") return other.role !== "Moderador";
  if (!role(g, name)?.moderate) return false;
  const order = ["Moderador", ...g.roles, "Membro"];
  return (
    order.indexOf(name) > 0 && order.indexOf(name) < order.indexOf(other.role)
  );
}
function rights(g, t, id) {
  const p = g.users.get(id);
  if (!p || !t || inactive(t) || g.bans.has(id)) return {};
  if (t.members)
    return t.members.includes(id)
      ? { read: true, post: true, files: true }
      : {};
  if (admin(g, id)) return { read: true, post: !p.muted, files: !p.muted };
  const r = t.rules?.find((x) => x.role === p.role),
    u = t.rules?.find((x) => x.uid === id);
  const grants = role(g, p.role);
  const read = u?.read ?? r?.read ?? !t.private;
  const post =
    read &&
    !p.muted &&
    (u?.post ?? r?.post ?? (!t.announcement && grants?.post !== false));
  const files = post && (u?.files ?? r?.files ?? grants?.files !== false);
  return { read, post, files };
}
function parseRules(g, rules) {
  if (!Array.isArray(rules) || rules.length > 128) return;
  const result = [];
  for (const row of rules) {
    if (!row || typeof row !== "object") return;
    const key = row.uid ? "uid" : "role";
    const id = row[key];
    if (key === "uid" ? !g.users.has(id) : !["Membro", ...g.roles].includes(id))
      return;
    if (result.some((r) => r[key] === id)) return;
    const rule = { [key]: id };
    for (const field of ["read", "post", "files"]) {
      if (row[field] == null) continue;
      if (typeof row[field] !== "boolean") return;
      rule[field] = row[field];
    }
    if (Object.keys(rule).length > 1) result.push(rule);
  }
  return result;
}
function configure(g, uid, v, log, space) {
  const owner = uid === g.owner;
  if (!v || !admin(g, uid))
    return { error: "Somente a moderação pode alterar as configurações." };
  const deny = { error: "Somente o proprietário pode fazer isso." };
  const bad = { error: "Confira os dados e tente novamente." };
  const name = label(v.name, 32);
  const target = g.users.get(v.uid);
  switch (v.op) {
    case "welcome":
      g.welcome = label(v.text, 220);
      log("Atualizou a mensagem de boas-vindas");
      break;
    case "transfer":
      if (!owner) return deny;
      if (
        !target ||
        !target.online ||
        target.uid === uid ||
        g.bans.has(target.uid) ||
        v.confirm !== g.name
      )
        return bad;
      g.users.get(uid).role = "Membro";
      g.owner = target.uid;
      target.role = "Dono";
      target.muted = false;
      log("Transferiu a propriedade para " + target.name);
      break;
    case "role": {
      if (!owner) return deny;
      if (
        !name ||
        !validColor(v.color) ||
        base.some((r) => r.toLowerCase() === name.toLowerCase())
      )
        return bad;
      if (!g.roles.includes(name)) {
        if (
          g.roles.length >= 16 ||
          g.roles.some((r) => r.toLowerCase() === name.toLowerCase())
        )
          return bad;
        g.roles.push(name);
      }
      g.roleSettings = g.roleSettings.filter((r) => r.name !== name);
      g.roleSettings.push({
        name,
        color: v.color,
        moderate: v.moderate === true,
        post: v.post !== false,
        files: v.files !== false,
      });
      log("Configurou o cargo " + name);
      break;
    }
    case "roleOrder":
      if (!owner) return deny;
      if (
        !Array.isArray(v.order) ||
        v.order.length !== g.roles.length ||
        new Set(v.order).size !== g.roles.length ||
        !g.roles.every((r) => v.order.includes(r))
      )
        return bad;
      g.roles = v.order.slice();
      log("Reorganizou a hierarquia de cargos");
      break;
    case "voice": {
      const room = space.find((r) => r.id === v.id && !r.private);
      if (!room || !Number.isInteger(v.limit) || v.limit < 1 || v.limit > 18)
        return bad;
      const rules = parseRules(g, v.rules);
      if (
        !rules ||
        rules.some((r) => r.post !== undefined || r.files !== undefined)
      )
        return bad;
      if (Object.keys(room.people).length > v.limit)
        return {
          error:
            "O limite não pode ser menor que o número de participantes atuais.",
        };
      const config = { rules, private: v.private === true };
      g.voice.set(room.id, config);
      room.limit = v.limit;
      const cap = room.mode === "scene" && room.scene !== 1 ? 8 : 18;
      room.capacity = Math.min(v.limit, cap);
      const people = Object.values(room.people);
      for (const person of people)
        if (person.seat >= room.capacity)
          person.seat = Array.from({ length: room.capacity }, (_, i) => i).find(
            (i) => !people.some((p) => p.seat === i),
          );
      log("Alterou acesso e limite de " + room.name);
      return { ok: true, voice: room.id };
    }
    case "channel": {
      if (v.id != null && typeof v.id !== "string") return bad;
      const prior = g.threads.get(v.id),
        rules = parseRules(g, v.rules);
      if (
        !name ||
        !rules ||
        (v.id != null && (!prior || prior.members || inactive(prior)))
      )
        return bad;
      if (!prior && g.threads.size >= 90)
        return { error: "Limite de canais atingido." };
      if (![0, 15, 60, 1440, 10080, null].includes(v.minutes)) return bad;
      if (
        v.id === "geral" &&
        (v.private || v.minutes || rules.some((r) => r.read === false))
      )
        return {
          error: "O canal geral precisa continuar disponível para todos.",
        };
      const t = prior || {
        id: randomUUID(),
        members: null,
        messages: [],
        seq: 0,
      };
      const until =
        v.minutes === null
          ? t.until || 0
          : v.minutes
            ? Date.now() + v.minutes * 60000
            : 0;
      Object.assign(t, {
        name,
        category: label(v.category, 24) || "Conversas",
        private: v.private === true,
        announcement: v.announcement === true,
        until,
        rules,
      });
      g.threads.set(t.id, t);
      log((prior ? "Alterou #" : "Criou #") + t.name);
      return { ok: true, id: t.id };
    }
    case "order": {
      const channels = [...g.threads.values()].filter(
        (t) => !t.members && !inactive(t),
      );
      if (
        !Array.isArray(v.order) ||
        v.order.length !== channels.length ||
        new Set(v.order).size !== channels.length ||
        !channels.every((t) => v.order.includes(t.id))
      )
        return { error: "A lista de canais mudou. Reabra o organizador." };
      if (v.move) {
        const t = channels.find((x) => x.id === v.move);
        const category = label(v.category, 24);
        if (!t || !category) return bad;
        t.category = category;
      }
      const next = new Map(v.order.map((id) => [id, g.threads.get(id)]));
      for (const [id, t] of g.threads) if (!next.has(id)) next.set(id, t);
      g.threads = next;
      log("Reorganizou os canais de texto");
      break;
    }
    default:
      return bad;
  }
  return { ok: true };
}
module.exports = {
  rights,
  admin,
  canModerate,
  role,
  shareable,
  restricted,
  configure,
  inactive,
};
