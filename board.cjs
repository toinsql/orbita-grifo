const { randomUUID } = require("node:crypto");
const catalog = require("./sounds.json");
const storage = require("./persistence.cjs");

module.exports = function board({
  g,
  s,
  uid,
  admin,
  muted,
  block,
  permit,
  persist,
  log,
}) {
  const list = () => ({
    items: g.sounds.map(({ pcm, ...meta }) => meta),
    delay: g.soundDelay,
    admin: admin(),
  });
  s.on("board:list", (ack) => {
    if (typeof ack === "function" && permit()) ack(list());
  });
  s.on("board:sample", (id, ack) => {
    if (typeof ack === "function" && permit())
      ack(g.sounds.find((a) => a.id === id)?.pcm || "");
  });
  s.on("board:edit", async (v, ack) => {
    if (typeof ack !== "function") return;
    const fail = (error) => ack({ error });
    if (!permit(3) || !admin())
      return fail(
        "Só a moderação pode editar. Confira seu acesso ou aguarde um instante.",
      );
    if (
      v?.op === "delay" &&
      Number.isInteger(v.delay) &&
      v.delay >= 1 &&
      v.delay <= 60
    ) {
      g.soundDelay = v.delay;
      log("Alterou o intervalo da Resenha para " + v.delay + " s");
    } else if (v?.op === "remove") {
      const old = g.sounds.find((a) => a.id === v.id);
      if (!old) return fail("Som indisponível.");
      g.sounds = g.sounds.filter((a) => a !== old);
      storage.save("asset-" + old.id, () => ({ deleted: true }));
      log("Removeu o som " + old.name);
    } else if (v?.op === "add") {
      const name = typeof v.name === "string" && v.name.trim();
      const pcm = v.pcm;
      if (
        !name ||
        name.length > 32 ||
        typeof pcm !== "string" ||
        pcm.length > 170668 ||
        pcm.length < 1000
      )
        return fail("Informe um nome e um trecho de até 4 segundos.");
      const bytes = Buffer.from(pcm, "base64");
      if (
        bytes.length % 2 ||
        bytes.length > 128000 ||
        bytes.toString("base64") !== pcm
      )
        return fail("Áudio inválido.");
      const available = () =>
        g.sounds.length < 20 &&
        !g.sounds.some((a) => a.name.toLowerCase() === name.toLowerCase());
      if (!available())
        return fail("Nome repetido ou limite de 20 sons atingido.");
      const item = { id: randomUUID(), name, category: "Servidor", pcm };
      try {
        await storage.storeAsset(item);
      } catch {
        return fail("Não foi possível salvar o som. Tente novamente.");
      }
      if (!s.connected || !admin() || !available()) {
        storage.save("asset-" + item.id, () => ({ deleted: true }));
        return fail("O acesso ou a lista mudou. Tente novamente.");
      }
      g.sounds.push(item);
      log("Adicionou o som " + name);
    } else return fail("Use um intervalo de 1 a 60 segundos.");
    persist();
    for (const c of g.connections.values()) c.s.emit("board:changed");
    ack({ ok: true });
  });
  return (room, id) => {
    if (!room?.people[s.id] || muted() || !permit())
      return { error: "Não foi possível tocar nesta sala." };
    if (!catalog.some((a) => a.id === id) && !g.sounds.some((a) => a.id === id))
      return { error: "Som indisponível." };
    const now = Date.now(),
      wait = (g.lastSound.get(uid) || 0) + g.soundDelay * 1000 - now;
    if (wait > 0)
      return {
        error: "Aguarde " + Math.ceil(wait / 1000) + " s para tocar de novo.",
      };
    g.lastSound.set(uid, now);
    for (const c of g.connections.values()) {
      if (room.people[c.s.id] && !block(uid, c.uid) && !block(c.uid, uid))
        c.s.emit("board:played", id, s.id);
    }
    return { ok: true };
  };
};
