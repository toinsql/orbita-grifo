const builtins = require("./sky-pack.json");
const { randomUUID } = require("node:crypto");
function validImage(data) {
  if (typeof data !== "string" || data.length > 180000) return false;
  const match = /^data:image\/(png|gif);base64,([a-zA-Z0-9+/]+={0,2})$/.exec(
    data,
  );
  if (!match) return false;
  const bytes = Buffer.from(match[2], "base64");
  if (bytes.length < 30) return false;
  const gif = match[1] === "gif";
  if (
    gif
      ? !/^GIF8[79]a$/.test(bytes.toString("ascii", 0, 6))
      : bytes.toString("hex", 0, 8) !== "89504e470d0a1a0a"
  )
    return false;
  const width = gif ? bytes.readUInt16LE(6) : bytes.readUInt32BE(16);
  const height = gif ? bytes.readUInt16LE(8) : bytes.readUInt32BE(20);
  return width > 0 && height > 0 && width <= 512 && height <= 512;
}
function manage(g, v) {
  const existing = g.assets.find((a) => a.id === v.id);
  if (v.op === "removeAsset") {
    if (!existing) return { error: "Este item não está mais disponível." };

    return { ok: true, removed: existing.id };
  }
  const { kind, data } = v;
  const name = typeof v.name === "string" ? v.name.trim().toLowerCase() : "";
  const pack = typeof v.pack === "string" ? v.pack.trim() : "";
  if (
    !/^[a-z0-9_]{2,28}$/.test(name) ||
    !pack ||
    pack.length > 32 ||
    !["emoji", "sticker", "gif"].includes(kind)
  )
    return {
      error:
        "Escolha o pacote e um nome com 2 a 28 letras sem acentos, números ou sublinhado.",
    };
  if ([...g.assets, ...builtins].some((a) => a.name === name))
    return { error: "Este nome já está em uso." };
  if (
    !validImage(data) ||
    (kind === "gif" && !data.startsWith("data:image/gif;"))
  )
    return { error: "Use PNG ou GIF de até 512 pixels e 131 KB." };
  if (
    g.assets.length >= 80 ||
    g.assets.reduce((n, a) => n + a.data.length, data.length) > 2500000
  )
    return {
      error:
        "Limite de mídia atingido. Remova itens antes de adicionar outros.",
    };
  const asset = { id: randomUUID(), name, kind, data, pack };

  return { ok: true, asset };
}
function bindings(g, body, allowFiles) {
  const names = new Set(
    [...body.matchAll(/:([a-z0-9_]{2,28}):/g)].map((m) => m[1]),
  );
  const matches = [...g.assets, ...builtins].filter((a) => names.has(a.name));
  if (!allowFiles && matches.some((a) => a.kind !== "emoji")) return null;
  return matches.map((a) => a.id);
}
module.exports = { manage, bindings };
