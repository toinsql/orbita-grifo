const { randomBytes } = require("node:crypto");
const { readFileSync } = require("node:fs");
const storage = require("./persistence.cjs");
const betaTarget = {
  namespace: "android_app",
  package_name: require("./phone/beta.json").package,
  sha256_cert_fingerprints: [
    readFileSync(require.resolve("./phone/beta-cert.sha256"), "utf8").trim(),
  ],
};
const routes = "/:kind/:code";
const kinds = new Set([
  "invite",
  "call",
  "hotel",
  "server",
  "channel",
  "message",
  "user",
]);
const links = new Map(),
  reads = new Map();
const valid = ({ kind, code }) => kinds.has(kind) && /^[\w-]{16}$/.test(code);
const expired = (link) =>
  !link ||
  link.revoked ||
  link.uses === 0 ||
  (link.until && link.until <= Date.now());
const escape = (s) =>
  s
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
function save(link) {
  links.set(link.code, link);
  storage.save("link-" + link.code, () => link);
}
function codes(group) {
  const result = [];
  for (const l of links.values())
    if (l.group === group && !expired(l)) result.push(l.code);
  return result;
}
async function restore(group, index) {
  if (!Array.isArray(index)) return;
  const missing = index.filter(
    (code) => !links.has(code) && /^[\w-]{16}$/.test(code),
  );
  if (!missing.length) return;
  for (const link of await storage.loadMany(
    missing.map((code) => "link-" + code),
  ))
    if (
      !expired(link) &&
      link.group === group &&
      missing.includes(link.code) &&
      !links.has(link.code)
    )
      links.set(link.code, link);
}
function describe(l, space, g) {
  if (!space || !g || expired(l) || g.bans.has(l.creator)) return;
  const room = space.find((r) => r.id === l.room);
  let title = g.name,
    profile;
  if (l.room) {
    if (
      !room ||
      room.private ||
      require("./permissions.cjs").restricted(g.voice?.get(room.id)) ||
      (room.locked && !l.locked) ||
      (l.kind === "hotel" && room.mode !== "hotel")
    )
      return;
    title = room.name;
  } else if (l.kind === "channel" || l.kind === "message") {
    const t = g.threads.get(l.kind === "channel" ? l.target : l.thread);
    if (
      !require("./permissions.cjs").shareable(t) ||
      (l.kind === "message" && !t.messages.some((m) => m.mid === l.target))
    )
      return;
    title = "#" + t.name;
  } else if (l.kind === "user") {
    const p = g.users.get(l.target);
    if (!p || l.creator !== l.target) return;
    title = p.name;
    // A profile share exposes no live presence, friends or activity.
    profile = {
      uid: p.uid,
      name: p.name,
      avatar: p.avatar,
      role: p.role,
      bio: p.bio,
      photo: p.photo,
      banner: p.banner,
    };
  } else if (l.kind !== "server") return;
  return { l, room, profile, title, server: g.name, appearance: g.appearance };
}
let redeem;
function attach(s, get) {
  s.once("links:accept", async (kind, code) => {
    let dest;
    if (
      ["call", "invite", "hotel"].includes(kind) &&
      typeof code === "string"
    ) {
      try {
        dest = await redeem({ kind, code });
      } catch {}
    }
    if (!dest)
      return s.emit("errorMsg", "Convite inválido, revogado ou expirado.");
    s.emit("links:accepted", dest);
  });
  s.on("links:context", (code, ack) => {
    if (typeof ack !== "function") return;
    const { current, space, hub } = get();
    const l = links.get(code);
    if (!hub || expired(l) || l.group !== s.data.group) return ack(null);
    const room = space.find((r) => r.id === l.room);
    ack({
      keep:
        !l.room ||
        (room && current === room) ||
        (room?.mode === "hotel" && !room.locked),
    });
  });
  let last = 0;
  s.on("links:create", (v, ack) => {
    if (typeof ack !== "function") ack = (r) => s.emit("links:result", r);
    const { hub, user, current, space } = get();
    const fail = () => ack({ error: "Destino indisponível ou sem permissão." });
    if (
      !hub ||
      !kinds.has(v?.kind) ||
      (v.target != null && typeof v.target !== "string") ||
      Date.now() - last < 700
    )
      return fail();
    last = Date.now();
    const { kind } = v;
    const room = ["hotel", "call", "invite"].includes(kind)
      ? space.find((r) => r.id === v.room)
      : null;
    const target = hub.destination(kind, v.target);
    if (["invite", "call", "hotel"].includes(kind)) {
      if (
        !room ||
        room.private ||
        hub.voiceRestricted(room.id) ||
        (room.locked && !hub.admin()) ||
        (kind === "hotel" && room.mode !== "hotel")
      )
        return fail();
    } else if (!target) return fail();
    if (links.size > 10000) {
      for (const [id, l] of links) if (expired(l)) links.delete(id);
      if (links.size > 10000) return fail();
    }
    if (codes(s.data.group).length >= 80) {
      const g = require("./community.cjs").inspect(space);
      for (const code of codes(s.data.group)) {
        const l = links.get(code);
        if (
          !describe(l, space, g) &&
          !(l.room && space.some((r) => r.id === l.room))
        ) {
          l.revoked = true;
          save(l);
        }
      }
    }
    if (codes(s.data.group).length >= 80)
      return ack({
        error:
          "Limite de 80 convites ativos. Revogue um convite antes de criar outro.",
      });
    const code = randomBytes(12).toString("base64url");
    const link = {
      kind,
      code,
      group: s.data.group,
      room: room?.id,
      thread: hub.threadFor(v.target),
      target: v.target?.slice(0, 64),
      title: target || room.name,
      by: user.name,
      creator: user.uid,
      locked: !!room?.locked,
      until: [15, 60, 1440, 10080].includes(v.mins)
        ? Date.now() + v.mins * 60000
        : 0,
      uses: [1, 5, 18, 100].includes(v.uses) ? v.uses : -1,
    };
    save(link);
    if (kind === "user") hub.shareProfile();
    get().persist();
    ack({ path: "/" + kind + "/" + code, code });
  });
  let listed = 0;
  s.on("links:list", (ack) => {
    const { hub, user, space } = get();
    if (!hub || typeof ack !== "function" || Date.now() - listed < 250) return;
    listed = Date.now();
    const community = require("./community.cjs").inspect(space);
    ack(
      [...links.values()]
        .filter(
          (l) =>
            l.group === s.data.group &&
            !expired(l) &&
            (hub.admin() || l.creator === user.uid),
        )
        .map((l) => describe(l, space, community))
        .filter(Boolean)
        .slice(-80)
        .map(({ title, l: { kind, code, uses } }) => ({
          title,
          kind,
          code,
          uses,
        })),
    );
  });
  s.on("links:revoke", (code) => {
    const l = links.get(code),
      { hub, user } = get();
    if (
      !l ||
      !hub ||
      l.group !== s.data.group ||
      (!hub.admin() && l.creator !== user.uid)
    )
      return;
    l.revoked = true;
    save(l);
    get().persist();
    s.emit("links:revoked", code);
  });
}
function install(app, resolve, grant) {
  app.get("/.well-known/assetlinks.json", (_, res) =>
    res.json([
      {
        relation: ["delegate_permission/common.handle_all_urls"],
        target: {
          namespace: "android_app",
          package_name: "app.vercel.orbitagrifo.mobile",
          sha256_cert_fingerprints: [
            "D2:69:D1:F3:80:9F:1E:B8:A1:73:5C:0C:F8:53:6F:63:EB:0D:9E:07:09:4A:CE:90:44:60:7C:55:49:33:C4:99",
          ],
        },
      },
      {
        relation: ["delegate_permission/common.handle_all_urls"],
        target: betaTarget,
      },
    ]),
  );
  app.get("/api/version", (_, res) =>
    res
      .set({ "Cache-Control": "no-store", "Access-Control-Allow-Origin": "*" })
      .json({ version: require("./package.json").version }),
  );
  let count = 0,
    minute = 0;
  async function lookup({ kind, code }) {
    if (!valid({ kind, code })) return;
    if (minute !== Math.floor(Date.now() / 60000)) {
      minute = Math.floor(Date.now() / 60000);
      count = 0;
    }
    if (++count > 1500) return;
    if (!links.has(code)) {
      if (!reads.has(code))
        reads.set(
          code,
          storage.load("link-" + code).finally(() => reads.delete(code)),
        );
      const stored = await reads.get(code);
      if (stored && !links.has(code)) links.set(code, stored);
    }
    const l = links.get(code);
    if (expired(l) || l.kind !== kind) return;
    const { space, community: g } = (await resolve(l.group)) || {};
    return describe(l, space, g);
  }
  const headers = (req, res, next) => {
    res.set({
      "Cache-Control": "no-store",
      "Referrer-Policy": "no-referrer",
      "Access-Control-Allow-Origin": "*",
    });
    next();
  };
  app.get("/api/links" + routes, headers, async (req, res) => {
    const { l, room, title, server, profile, appearance } =
      (await lookup(req.params)) || {};
    if (!l) return res.sendStatus(410);
    res.json({
      title,
      server,
      kind: l.kind,
      mode: room?.mode,
      image: profile?.photo || appearance?.icon,
      banner: profile?.banner,
      cover: appearance?.banner,
      description: appearance?.description,
      by: l.by,
      until: l.until,
      uses: l.uses,
      count: room && Object.keys(room.people).length,
    });
  });
  redeem = async (params) => {
    const { l, room, profile } = (await lookup(params)) || {};
    if (expired(l)) return;
    const ticket = room?.locked ? grant(room) : null;
    if (room?.locked && !ticket) return;
    if (l.uses > 0) {
      l.uses--;
      save(l);
    }
    return {
      group: l.group,
      profile,
      mode: room?.mode,
      room: l.room,
      ticket,
      kind: l.kind,
      target: l.target,
      thread: l.thread,
    };
  };
  app.post("/api/links" + routes, headers, async (req, res) => {
    const dest = await redeem(req.params);
    if (!dest) return res.sendStatus(410);
    res.json(dest);
  });
  app.get(routes, headers, async (req, res, next) => {
    if (!kinds.has(req.params.kind)) return next();
    const send = (title, status = 200, image = "preview.png") =>
      res
        .status(status)
        .type("html")
        .send(
          readFileSync("dist/index.html", "utf8").replace(
            "</head>",
            '<meta property="og:title" content="' +
              escape(title) +
              ' · Orbit"><meta property="og:image" content="https://orbita-grifo.onrender.com/' +
              image +
              '"></head>',
          ),
        );
    if (!valid(req.params)) return send("Convite inválido", 404);
    const result = await lookup(req.params);
    if (!result) return send("Convite indisponível", 410);
    const { title, server, room } = result;
    send(
      title === server ? title : title + " · " + server,
      200,
      room?.mode === "hotel"
        ? "sky-hotel-preview.png"
        : room?.mode === "scene"
          ? "preview.png"
          : "home-1366.png",
    );
  });
}
function restrict(group,id) {
  for(const link of links.values()) {
    if(link.group===group && !expired(link) &&
      (link.room===id || (link.kind==="channel" && link.target===id) || (link.kind==="message" && link.thread===id))) {
      link.revoked=true;
      save(link);
    }
  }
}
function revokeServer(group,creator){
  for(const link of links.values()){
    if(link.group!==group || (creator && link.creator!==creator) || expired(link))continue;
    link.revoked=true;
    save(link);
  }
}
module.exports = { attach, install, codes, restore, restrict, revokeServer };
