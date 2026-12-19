const { randomUUID, createHash } = require("node:crypto");
const presence = require("./presence.cjs");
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
const policy = require("./permissions.cjs");
const reacts = ["❤️", "👍", "😂", "🎉", "🔥", "👀", "🥲"];
function connect(io, s, space, profile, identity, saved, persist, recheck, summary) {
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
      name: "Turma do Orbit",
      appearance: saved?.appearance || {},
      assets: saved?.assets||[],
      sounds:saved?.sounds||[],soundDelay:saved?.soundDelay??3,lastSound:new Map(),
      users: new Map(),
      connections: new Map(),
      threads: new Map(),
      audit: [],
      blocked: new Map(),
      friends: new Map(),
      bans: new Set(),
      wallets: new Map(saved?.wallets || []),
      sharedProfiles: new Set(saved?.sharedProfiles || []),
      tickets: new Map(),
      roles: [],
      roleSettings: saved?.roleSettings || [],
      voice:new Map(saved?.voice || []),
      welcome: saved?.welcome || "",
      reports: saved?.reports || [],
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
        users: new Map(saved.users.map(([id,p])=>[id,presence.stored(p)])),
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
  delete member.left;
  g.users.set(uid, member);
  g.connections.set(s.id, { s, uid, recheck });
  function refreshAccess(){
    for (const c of g.connections.values()) c.recheck?.();
    summary?.();
  }
  const muted = () => member.muted;
  const admin = () => policy.admin(g,uid);
  const visible = (t,id) => policy.rights(g,t,id).read;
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
          (m.online && m.status !== "Invisível" && !block(to,m.uid) && !block(m.uid,to)) ||
          m.uid === to || block(to,m.uid) ||
          g.friends.has([m.uid, to].sort().join(":")) ||
          [...g.threads.values()].some(
            (t) => t.members?.includes(to) && t.members.includes(m.uid),
          ),
      )
      .map((m) => ({
        ...presence.visibleProfile(m,to,g.friends.get([m.uid,to].sort().join(":")),block(to,m.uid)||block(m.uid,to)),
        color:policy.role(g,m.role)?.color,
        canModerate:policy.canModerate(g,to,m),
        friend: g.friends.get([m.uid, to].sort().join(":")) || null,
        blocked: !!block(to, m.uid),
      }));
    const threads = [...g.threads.values()]
      .filter((t) => visible(t, to))
      .map(t => ({
        id:t.id,name:t.name,category:t.category,members:t.members,seq:t.seq,
        announcement:t.announcement,private:t.private,until:t.until,
        restricted:!!policy.restricted(t),
        rules: policy.admin(g,to) ? t.rules : undefined,
        permissions:policy.rights(g,t,to),
      }));
    return {
      version: 4,
      me: to,
      welcome:g.welcome,
      roleSettings:g.roleSettings,
      settingsVersion:3,
      presenceVersion:1,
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
    member.photo = profile.photo;
    if (typeof p.bio === "string") member.bio = clean(p.bio, 120);
    if (p.status === "Ocupado") p.status = "Não perturbe";
    if (["Online", "Ausente", "Não perturbe", "Invisível"].includes(p.status))
      member.status = p.status;
    if (!member.status) member.status = "Online";
    if (typeof p.banner === "string" && /^#[a-f0-9]{6}$/i.test(p.banner))
      member.banner = p.banner;
    presence.sync(member,p,profile);
    if(!member.activity)g.activitySource?.delete(uid);
    if(p.note!==undefined||p.pronouns!==undefined)persist();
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
  s.on("profile:mutual",(target,ack)=>{
    if(typeof ack!=="function"||!permit())return;
    if(typeof target!=="string"||target===uid||!g.users.has(target)||block(uid,target)||block(target,uid))return ack([]);
    const friends=(a,b)=>g.friends.get([a,b].sort().join(":"))==="ok";
    const visiblePeer=roster(uid).members.some(m=>m.uid===target);
    if(!visiblePeer)return ack([]);
    ack([...g.users.keys()].filter(id=>friends(id,uid)&&friends(id,target)&&!g.bans.has(id)&&!g.users.get(id).left));
  });
  s.on("profile:music",(target,ack)=>{
    if(typeof ack!=="function")return;
    if(!permit()||typeof target!=="string")return ack(null);
    const peer=g.users.get(target),source=g.activitySource?.get(target);
    if(!peer||!source)return ack(null);
    const friend=g.friends.get([uid,target].sort().join(":"));
    const allowed=presence.visibleProfile(peer,uid,friend,block(uid,target)||block(target,uid));
    if(!allowed.activity)return ack(null);
    const room=space.find(r=>r.people[source]);
    if(!room||room.private||room.locked||!policy.rights(g,g.voice.get(room.id)||{},uid).read)return ack(null);
    const track=require("./deck.cjs").listening(room);
    if(!track||track.title.trim()!==allowed.activity)return ack(null);
    ack({...track,room:room.id,roomName:room.name});
  });
  s.on("activity", (song) => {
    if (song && !permit()) return;
    const title=member.status==="Invisível"||member.songAudience==="none"?"":clean(song,80);
    if(!title&&(!member.activity||g.activitySource?.get(uid)!==s.id))return;
    member.activity = title;
    g.activitySource??=new Map();
    if(title)g.activitySource.set(uid,s.id);
    else g.activitySource.delete(uid);
    broadcast();
  });
  const prices = [5, 12, 10, 18, 8];
  function wallet() {
    if (!g.wallets.has(uid))
      g.wallets.set(uid, {
        balance: 30,
        items: [1, 1, 1, 1, 1],
        day: -1,
        log: [],
      });
    return g.wallets.get(uid);
  }
  function balance() {
    const w = wallet();
    tell(uid, "wallet", {
      ...w,
      daily: w.day < Math.floor(Date.now() / 86400000),
      prices,
    });
  }
  function transact(label, delta) {
    const w = wallet();
    w.balance += delta;
    w.log.unshift({ label, delta, time: Date.now() });
    w.log = w.log.slice(0, 40);
    balance();
    persist();
  }
  s.on("wallet:get", () => {
    if (permit()) balance();
  });
  s.on("wallet:daily", () => {
    if (!permit(4)) return;
    const w = wallet(),
      day = Math.floor(Date.now() / 86400000);
    if (w.day >= day) return;
    w.day = day;
    transact("Recompensa diária", 20);
    s.emit("cue","achievement");
  });
  s.on("wallet:buy", (id) => {
    if (!permit(3) || !Number.isInteger(id) || id < 1 || id > 5) return;
    const w = wallet();
    if (w.balance < prices[id - 1]) return fail("Saldo insuficiente.");
    w.items[id - 1]++;
    s.emit("cue","purchase");
    transact(
      ["Planta", "Poltrona", "Mesa", "Som", "Luminária"][id - 1],
      -prices[id - 1],
    );
  });
  function expireChannels() {
    let changed=false;
    for(const user of g.users.values())if(presence.expire(user))changed=true;
    for(const [id,t] of g.threads) {
      if(!policy.inactive(t)) continue;
      for(const m of t.messages) {
        if(m.file?.key) require("./attachments.cjs").discard(m.file.key);
        g.storage-=m.file?.data?.length||0;
      }
      g.threads.delete(id);
      changed=true;
    }
    if(changed){broadcast();persist();}
  }
  // Keep a single timer per connected server. Expired channels are also
  // rejected at read and write time, independently of this cleanup.
  if(!g.expiryTimer) g.expiryTimer=setInterval(expireChannels,15000).unref();
  s.on("server:leave",(value,ack)=>{
    if(typeof ack!=="function")return;
    if(uid===g.owner)return ack({error:"Transfira a propriedade antes de sair."});
    if(value?.confirm!==g.name)return ack({error:"Confira o nome do servidor."});
    member.role="Membro";
    member.left=true;
    g.sharedProfiles.delete(uid);
    // Keep moderation denials, friendships and private history on re-entry.
    for(const target of [...g.threads.values(),...g.voice.values()]){
      if(!target.rules)continue;
      target.rules=target.rules.filter(rule=>{
        if(rule.uid!==uid)return true;
        for(const field of ["read","post","files"])if(rule[field]===true)delete rule[field];
        return Object.keys(rule).length>1;
      });
    }
    require("./links.cjs").revokeServer(s.data.group,uid);
    log("Saiu do servidor");
    ack({ok:true});
    for(const c of [...g.connections.values()])if(c.uid===uid){
      c.s.emit("server:removed","leave");
      c.s.disconnect();
    }
    persist();
    broadcast();
  });
  s.on("server:assets",ack=>{
    if(typeof ack==="function" && permit())ack(g.assets);
  });
  s.on("server:configure",async(v,ack)=>{
    if(typeof ack!=="function") return;
    if(!permit(2))return ack({error:"Aguarde um momento antes de salvar."});
    if(["addAsset","removeAsset"].includes(v?.op)){
      if(!admin())return ack({error:"Somente a moderação pode editar os pacotes."});
      const api=require("./expressions.cjs"), storage=require("./persistence.cjs");
      const result=api.manage(g,v);
      if(!result.ok)return ack(result);
      if(result.asset){
        try { await storage.storeAsset(result.asset); }
        catch {return ack({error:"Falha ao salvar a imagem. Tente novamente."});}
        const checked=api.manage(g,v);
        if(!s.connected || !admin() || !checked.ok){
          storage.save("asset-"+result.asset.id,()=>({deleted:true}));
          return ack(checked.error?checked:{error:"Permissão alterada."});
        }
        g.assets.push(result.asset);
        log("Adicionou "+result.asset.name+" ao pacote "+result.asset.pack);
      }else{
        const old=g.assets.find(a=>a.id===result.removed);
        g.assets=g.assets.filter(a=>a!==old);
        storage.save("asset-"+old.id,()=>({deleted:true}));
        log("Removeu "+old.name+" de "+old.pack);
      }
      for(const c of g.connections.values())c.s.emit("server:asset",result);
      persist();
      broadcast();
      return ack({ok:true});
    }
    const result=policy.configure(g,uid,v,log,space);
    if(result.ok){
      if(result.voice && policy.restricted(g.voice.get(result.voice))) require("./links.cjs").restrict(s.data.group,result.voice);
      if(result.voice || v.op==="transfer")refreshAccess();
      if(result.id && policy.restricted(g.threads.get(result.id))) require("./links.cjs").restrict(s.data.group,result.id);
      broadcast();persist();
    }
    ack(result);
  });
  s.emit("community:appearance", g.appearance);
  s.on("community:appearance", (v, ack) => {
    if (typeof ack !== "function") return;
    if (!admin() || !permit(4))
      return ack({ error: "Sem permissão ou muitas alterações seguidas." });
    const jpeg = (value, max) =>
      value === "" ||
      (typeof value === "string" &&
        value.length < max &&
        /^data:image\/jpeg;base64,\/9j\/[a-zA-Z0-9+/]+=*$/.test(value));
    if (!v || !jpeg(v.icon, 12000) || !jpeg(v.banner, 48000))
      return ack({ error: "Confira o formato e o tamanho das imagens." });
    g.appearance = {
      icon: v.icon,
      banner: v.banner,
      description: clean(v.description, 180),
    };
    log("Atualizou o ícone, o banner e a descrição do servidor");
    for (const c of g.connections.values())
      c.s.emit("community:appearance", g.appearance);
    broadcast();
    persist();
    ack({ ok: true });
  });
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
        if (!req) {g.friends.set(pair, uid);tell(v.to,"cue","friend");}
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
          ["Dono", "Membro", "Moderador", ...g.roles].some(r=>r.toLowerCase()===title.toLowerCase()) ||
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
          other.uid === uid || other.left ||
          !["Moderador", "Membro", ...g.roles].includes(title)
        )
          return;
        other.role = title;
        refreshAccess();
        log(other.name + " recebeu o cargo " + title);
        break;
      case "mute":
      case "kick":
      case "ban": {
        if (
          !policy.canModerate(g,uid,other)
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
  s.on("thread:search",(query,ack)=>{
    if(typeof ack!=="function")return;
    if(!permit(2))return ack({error:"Aguarde um instante e tente de novo."});
    if(typeof query!=="string"||query.length>80)return ack({items:[]});
    const normalize=value=>value.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"");
    const needle=normalize(query.trim());
    if(needle.length<3)return ack({items:[]});
    const results=[];
    for(const t of g.threads.values()){
      if(!visible(t,uid))continue;
      for(const m of t.messages){
        if(block(uid,m.uid)||block(m.uid,uid))continue;
        const at=normalize(m.body).indexOf(needle);
        if(at<0)continue;
        const start=Math.max(0,at-36);
        results.push({id:t.id,mid:m.mid,name:m.name,time:m.time,
          text:(start?"…":"")+m.body.slice(start,at+needle.length+52)+(m.body.length>at+needle.length+52?"…":"")});
      }
    }
    ack({items:results.sort((a,b)=>b.time-a.time).slice(0,30)});
  });
  s.on("thread:read", (id) => {
    if (!permit()) return;
    const t = g.threads.get(id);
    if (visible(t, uid)) s.emit("thread:history", id, t.messages, t.seq);
  });
  s.on("thread:typing", (id) => {
    const t = g.threads.get(id);
    if (policy.rights(g,t,uid).post && permit())
      emit(t, "thread:typing", id, uid);
  });
  const uploads = require("./attachments.cjs");
  s.on("file:start", (v, reply) => {
    if (typeof reply !== "function") return;
    const t = g.threads.get(v?.id);
    if (
      !policy.rights(g,t,uid).files ||
      !permit(4) ||
      (!t.members && muted()) ||
      t.members?.some((x) => block(x, uid) || block(uid, x))
    )
      return reply(null);
    reply(uploads.begin(s, t, v) || null);
  });
  s.on("thread:write", (v = {}) => {
    if(!v) return;
    const t = g.threads.get(v?.id);
    const access=policy.rights(g,t,uid);
    if (!access.read || !permit()) return;
    if (!access.post && ["send","edit"].includes(v.op)) return fail("Você não pode publicar neste canal.");
    if (v.file && !access.files) return fail("Anexos não permitidos neste canal.");
    if (t.members?.some((x) => block(x, uid) || block(uid, x)))
      return fail("Conversa indisponível.");
    if (!t.members && muted()) return fail("A moderação silenciou você.");
    const m = t.messages.find((m) => m.mid === v.mid),
      body = clean(v.text, 1600);
    const bindings=require("./expressions.cjs").bindings(g,body,access.files);
    if(!bindings)return fail("Figurinhas e GIFs exigem permissão para anexar arquivos.");
    if(v.giphy && (!access.files || typeof v.giphy!=="string" || !/^[a-zA-Z0-9]{4,80}$/.test(v.giphy)))return fail("GIF indisponível.");
    if (v.op === "send") {
      const file = v.file;
      let attachment;
      if (file?.key) {
        attachment = uploads.claim(s, t, file.key);
        if (!attachment) return fail("Envio expirado ou inválido.");
      } else if (file) {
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
        body,bindings,giphy:v.giphy||undefined,
        time: Date.now(),
        reactions: {},
        file: attachment,
        reply: quote && { uid: quote.uid, mid: quote.mid },
        poll: poll.length >= 2 ? { options: poll, votes: {} } : undefined,
      };
      t.messages.push(message);
      for(const c of g.connections.values()){
        if(c.uid===uid||!visible(t,c.uid)||block(c.uid,uid)||block(uid,c.uid))continue;
        const name=g.users.get(c.uid)?.name;
        const mentioned=quote?.uid===c.uid||(name&&body.toLowerCase().includes("@"+name.toLowerCase()));
        c.s.emit("cue",mentioned?"mention":"message",t.id);
      }
      while (
        t.messages.length > 100 ||
        t.messages.reduce((sum, x) => sum + (x.file?.data?.length || 0), 0) >
          650000
      ) {
        const old = t.messages.shift();
        if (old.file?.key) uploads.discard(old.file.key);
        g.storage -= old.file?.data?.length || 0;
      }
    } else if (!m) return;
    else if (v.op === "edit" && m.uid === uid && body) {
      m.body = body;
      m.bindings=bindings;
      m.edited = true;
    } else if (
      v.op === "delete" &&
      (m.uid === uid || (!t.members && (uid===g.owner || policy.canModerate(g,uid,g.users.get(m.uid)||{uid:m.uid,role:"Membro"}))))
    ) {
      t.messages.splice(t.messages.indexOf(m), 1);
      if (m.file?.key) uploads.discard(m.file.key);
      g.storage -= m.file?.data?.length || 0;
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
    if(g.activitySource?.get(uid)===s.id){
      g.activitySource.delete(uid);
      delete member.activity;
    }
    if (!g.connections.size) {
      clearInterval(g.expiryTimer);
      g.expiryTimer=null;
    }
    member.online = [...g.connections.values()].some((c) => c.uid === uid);
    broadcast();
  });
  function snapshot() {
    return {
      wallets: [...g.wallets],
      name: g.name,
      owner: g.owner,
      roles: g.roles,
      roleSettings: g.roleSettings,
      voice: [...g.voice].filter(([id])=>space.some(r=>r.id===id && !r.expires)),
      welcome:g.welcome,
      reports:g.reports,
      audit: g.audit,
      sharedProfiles: [...g.sharedProfiles],
      soundIds:g.sounds.map(a=>a.id),soundDelay:g.soundDelay,
      assetIds:g.assets.map(a=>a.id),
      appearance: g.appearance,
      users: [...g.users]
        .filter(
          ([id, p]) =>
            g.sharedProfiles.has(id) ||
            p.muted ||
            [...g.voice.values()].some(t=>t.rules?.some(r=>r.uid===id)) ||
            [...g.threads.values()].some(t=>t.rules?.some(r=>r.uid===id)) ||
            g.blocked.has(id) || [...g.blocked.values()].some(ids=>ids.has(id)) ||
            id === g.owner ||
            p.role !== "Membro" ||
            [...g.threads.values()].some((t) => t.members?.includes(id)) ||
            [...g.friends.keys()].some((k) => k.includes(id)),
        )
        .map(([id, p]) => [id, presence.stored(p)]),
      bans: [...g.bans],
      friends: [...g.friends],
      blocked: [...g.blocked].map(([k, v]) => [k, [...v]]),
      threads: [...g.threads].filter(([,t])=>!policy.inactive(t)).map(([k, t]) => [
        k,
        {
          ...t,
          messages: t.messages.slice(-35).map((m) => ({
            ...m,
            file: undefined,
            body: m.body || "Anexo expirado",
          })),
        },
      ]),
    };
  }
  return {
    tell,
    confirmDeletion(value){
      return uid===g.owner && value?.confirm===g.name && value?.group===s.data.group;
    },
    discardFiles(){
      for(const asset of [...g.assets,...g.sounds])require("./persistence.cjs").save("asset-"+asset.id,()=>({deleted:true}));
      for(const t of g.threads.values())for(const m of t.messages)
        if(m.file?.key)uploads.discard(m.file.key);
    },
    audience(v) {
      const ids = v?.thread ? g.threads.get(v.thread)?.members : [uid, v?.to];
      if (
        !ids ||
        !ids.includes(uid) ||
        new Set(ids).size < 2 ||
        ids.some((a) => !g.users.has(a) || ids.some((b) => block(a, b)))
      )
        return;
      if (
        !ids.some(
          (a) =>
            a !== uid &&
            g.users.get(a).online &&
            g.users.get(a).status !== "Invisível",
        )
      )
        return;
      return ids;
    },
    decorate(room, cell, item) {
      const w = wallet(),
        old = room.furniture[cell],
        owners = (room.placedBy ??= {});
      if (old && owners[cell] !== uid && !admin()) {
        fail("Somente o dono do móvel ou a moderação pode guardá-lo.");
        return false;
      }
      if (item && w.items[item - 1] <= 0) {
        fail("Compre este móvel na loja do Hotel.");
        return false;
      }
      if (old && owners[cell]) {
        const prev = g.wallets.get(owners[cell]);
        if (prev) prev.items[old - 1]++;
      }
      if (item) {
        w.items[item - 1]--;
        owners[cell] = uid;
      } else delete owners[cell];
      balance();
      return true;
    },
    voiceAccess(id) {
      return policy.rights(g,g.voice.get(id)||{},uid).read;
    },
    voiceRestricted(id){
      return policy.restricted(g.voice.get(id));
    },
    sendRooms(rows) {
      for(const c of g.connections.values()){
        const list=[];
        for(const room of rows){
          const rules=g.voice.get(room.id);
          if(rules && !policy.rights(g,rules,c.uid).read) continue;
          list.push({...room,restricted:!!policy.restricted(rules),
            access:policy.admin(g,c.uid)?rules:undefined});
        }
        c.s.emit("rooms",list);
      }
    },
    shareProfile() {
      g.sharedProfiles.add(uid);
    },
    threadFor(mid) {
      return [...g.threads.values()].find(
        (t) => policy.shareable(t) && t.messages.some((m) => m.mid === mid),
      )?.id;
    },
    destination(kind, id) {
      if (kind === "server") return g.name;
      if (kind === "user" && id === uid) return member.name;
      for (const t of g.threads.values())
        if (
          policy.shareable(t) &&
          ((kind === "channel" && t.id === id) ||
            (kind === "message" && t.messages.some((m) => m.mid === id)))
        )
          return "#" + t.name;
    },
    playSound:require("./board.cjs")({g,s,uid,admin,muted,block,permit,persist,log}),
    snapshot,
    sync,
    admin,
    muted,
    blocked: (other) => block(uid, other) || block(other, uid),
    log,
  };
}
// Lookup must also work before the first member has reconnected.
connect.inspect = (space, saved) => {
  const live = communities.get(space);
  if (live) return live;
  if (saved)
    return {
      name: saved.name,
      appearance: saved.appearance,
      voice:new Map(saved.voice||[]),
      threads: new Map(saved.threads),
      users: new Map(saved.users),
      bans: new Set(saved.bans),
    };
};
module.exports = connect;
