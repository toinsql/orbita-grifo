const { url, publishableKey } = require("./cloud.json");
const {
  createHash,
  createCipheriv,
  createDecipheriv,
  randomBytes,
} = require("node:crypto");
const key = process.env.ORBITA_STORE;
const queues = new Map();
const hash = (x) => createHash("sha256").update(x).digest("hex");
const api = url + "/rest/v1/orbita_spaces";
const headers = {
  apikey: publishableKey,
  "x-orbita-store": key,
  "Content-Type": "application/json",
  Prefer: "resolution=merge-duplicates,return=minimal",
};
function seal(id, value) {
  const iv = randomBytes(12),
    c = createCipheriv("aes-256-gcm", Buffer.from(key, "hex"), iv);
  c.setAAD(Buffer.from(id));
  const data = Buffer.concat([c.update(JSON.stringify(value)), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), data]).toString("base64");
}
function open(id, payload) {
  const b = Buffer.from(payload, "base64"),
    d = createDecipheriv(
      "aes-256-gcm",
      Buffer.from(key, "hex"),
      b.subarray(0, 12),
    );
  d.setAAD(Buffer.from(id));
  d.setAuthTag(b.subarray(12, 28));
  return JSON.parse(Buffer.concat([d.update(b.subarray(28)), d.final()]));
}
async function load(group) {
  if (!key) return;
  const id = hash(group),
    res = await fetch(api + "?select=payload&id=eq." + id, {
      headers,
      signal: AbortSignal.timeout(7000),
    });
  if (!res.ok) throw Error("Falha na leitura " + res.status);
  const [row] = await res.json();
  if (row) return open(id, row.payload);
}
async function writeRow(id, value) {
  const res = await fetch(api, {
    method: "POST",
    headers,
    body: JSON.stringify({
      id,
      updated_at: new Date().toISOString(),
      payload: seal(id, value),
    }),
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) throw Error("Falha ao gravar " + res.status);
}
async function retire(group) {
  if (!key) return;
  const q = queues.get(group);
  if (q) {
    q.closing = true;
    clearTimeout(q.timer);
    if (q.active) await q.active.catch(() => {});
    queues.delete(group);
  }
  await writeRow(hash(group), { deleted: true });
}
function save(group, snapshot) {
  if (!key) return;
  if (!queues.has(group)) queues.set(group, {});
  const q = queues.get(group);
  q.snapshot = snapshot;
  async function write() {
    const id = hash(group),
      next = q.snapshot;
    q.snapshot = null;
    try {
      q.active = writeRow(id, next());
      await q.active;
      q.attempt = 0;
    } catch (e) {
      console.warn("Falha ao salvar grupo", e.name);
      if ((q.attempt = (q.attempt || 0) + 1) <= 3) q.snapshot ??= next;
    }
    q.active = null;
    if (q.closing) return;
    if (q.snapshot) q.timer = setTimeout(write, q.attempt ? 5000 : 1500);
    else queues.delete(group);
  }
  q.timer ??= setTimeout(write, 1200);
}
// Each code is only an index entry. The corresponding row owns its use count
// and revocation flag, including after a restart.
async function loadMany(names) {
  if (!key || !names.length) return [];
  const ids = [...new Set(names.map(hash))];
  const result = [];
  for (let i = 0; i < ids.length; i += 40) {
    const query = ids.slice(i, i + 40).join(",");
    const res = await fetch(api + "?select=id,payload&id=in.(" + query + ")", {
      headers,
      signal: AbortSignal.timeout(7000),
    });
    if (!res.ok) throw Error("Falha na leitura " + res.status);
    for (const row of await res.json()) result.push(open(row.id, row.payload));
  }
  return result;
}
async function storeAsset(asset){
  if(key)await writeRow(hash("asset-"+asset.id),asset);
}
module.exports = { load, loadMany, save, retire, storeAsset };
