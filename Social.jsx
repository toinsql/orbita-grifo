import React, { useState, useEffect } from "react";
import { createClient } from "@supabase/supabase-js";
import { ask } from "./Portal";
import cloud from "./cloud.json";
const db = createClient(cloud.url, cloud.publishableKey, {
  auth: { flowType: "pkce" },
});
export async function syncRemovedServers(user) {
  const key = "removedServers:" + user;
  const pending = () => JSON.parse(localStorage.getItem(key) || "[]");
  const ids = pending();
  if (!ids.length) return;
  const { data } = await db.auth.getSession();
  if (data.session?.user.id !== user) return;
  const saved = JSON.parse(localStorage.groups || "{}");
  const codes = ids.filter(
    (code) => !Object.hasOwn(saved, code) && /^[-a-z0-9]{8,50}$/.test(code),
  );
  if (codes.length) {
    const result = await db
      .from("bookmarks")
      .delete()
      .eq("owner", user)
      .in("code", codes);
    if (result.error) return;
  }
  const remaining = pending().filter((code) => !ids.includes(code));
  if (remaining.length) localStorage.setItem(key, JSON.stringify(remaining));
  else localStorage.removeItem(key);
}
export default function Social({ group, save, go }) {
  const [providers, Z] = useState({}),
    [whatsapp, showWhatsApp] = useState(false);
  useEffect(() => {
    fetch(cloud.url + "/auth/v1/settings", {
      headers: { apikey: cloud.publishableKey },
    })
      .then((r) => r.json())
      .then((v) => Z(v.external || {}))
      .catch(() => {});
  }, []);
  const [user, U] = useState(),
    [email, E] = useState(""),
    [pass, P] = useState(""),
    [notice, N] = useState(""),
    [me, M] = useState(),
    [handle, H] = useState(""),
    [list, L] = useState([]),
    [friend, A] = useState(),
    [chat, C] = useState([]),
    [body, B] = useState("");
  useEffect(() => {
    const { data } = db.auth.onAuthStateChange((_, s) => {
      U(s?.user?.id);
      P("");
      M(null);
      A(null);
      L([]);
      C([]);
    });
    return () => data.subscription.unsubscribe();
  }, []);
  async function complete(req, message = "") {
    const { data, error } = await req;
    N(error ? error.message : message);
    return error ? null : (data ?? true);
  }
  useEffect(() => {
    if (!user) return;
    let active = true;
    async function refresh() {
      const { data } = await db
        .from("handles")
        .select()
        .eq("id", user)
        .maybeSingle();
      if (!active) return;
      M(data);
      if (!data) return;
      const r = await db
        .from("contacts")
        .select(
          "*,a:handles!contacts_sender_fkey(handle),b:handles!contacts_recipient_fkey(handle)",
        );
      await syncRemovedServers(user);
      const g = await db.from("bookmarks").select();
      if (active) {
        L(r.data || []);
        const pending = new Set(
          JSON.parse(localStorage.getItem("removedServers:" + user) || "[]"),
        );
        for (const item of g.data || [])
          if (!pending.has(item.code)) save(item.code, item.name);
      }
    }
    refresh();
    const id = setInterval(refresh, 5000);
    return () => {
      active = false;
      clearInterval(id);
    };
  }, [user]);
  useEffect(() => {
    if (!friend) return;
    let active = true;
    async function refresh() {
      const r = await db
        .from("letters")
        .select()
        .or("sender.eq." + friend + ",recipient.eq." + friend)
        .order("id", { ascending: false })
        .limit(80);
      if (active) C(r.data || []);
    }
    refresh();
    const id = setInterval(refresh, 2000);
    return () => {
      active = false;
      clearInterval(id);
    };
  }, [friend]);
  async function associate() {
    const identity = (localStorage.concordIdentity ||= crypto.randomUUID());
    const profile = JSON.parse(localStorage.profile);
    const { data, error } = await db
      .from("sky_profiles")
      .select()
      .eq("owner", user)
      .maybeSingle();
    if (error)
      return N(
        "A sincronização de perfis ainda não está disponível no servidor.",
      );
    if (data && data.identity_key !== identity) {
      if (
        !(await ask(
          "Esta conta já tem um perfil. Abrir o perfil da conta e guardar o atual neste aparelho? Os saldos permanecem separados.",
        ))
      )
        return;
      localStorage.previousSky = JSON.stringify({
        identity,
        profile,
        groups: localStorage.groups,
      });
      localStorage.concordIdentity = data.identity_key;
      localStorage.profile = JSON.stringify(data.profile);
      localStorage.skyOwner = user;
      location.assign("/");
      return;
    }
    if (
      !data &&
      !(await ask(
        "Vincular o perfil deste aparelho e seus servidores à conta? A identidade e o saldo serão mantidos.",
      ))
    )
      return;
    const r = data
      ? await db
          .from("sky_profiles")
          .update({ profile, updated_at: new Date().toISOString() })
          .eq("owner", user)
      : await db
          .from("sky_profiles")
          .insert({ profile, identity_key: identity });
    if (r.error)
      return N(
        "Não foi possível vincular. Verifique se o perfil já pertence a outra conta.",
      );
    localStorage.skyOwner = user;
    const groups = Object.entries(JSON.parse(localStorage.groups || "{}")).map(
      ([code, name]) => ({ code, name }),
    );
    if (groups.length) {
      const saved = await db
        .from("bookmarks")
        .upsert(groups, { onConflict: "owner,code", ignoreDuplicates: true });
      if (saved.error)
        return N("Perfil vinculado. Não foi possível salvar os atalhos.");
    }
    N("Perfil e atalhos sincronizados.");
  }
  async function logout() {
    const r = await db.auth.signOut({ scope: "local" });
    if (r.error) return N(r.error.message);
    if (localStorage.skyOwner === user) {
      const old = JSON.parse(localStorage.previousSky || "null");
      for (const k of [
        "profile",
        "groups",
        "concordIdentity",
        "previousSky",
        "skyOwner",
        "group",
      ])
        localStorage.removeItem(k);
      if (old) {
        localStorage.concordIdentity = old.identity;
        localStorage.profile = JSON.stringify(old.profile);
        localStorage.groups = old.groups || "{}";
      }
      location.assign("/");
    }
  }
  async function exportData() {
    const out = {
      profile: JSON.parse(localStorage.profile),
      groups: JSON.parse(localStorage.groups || "{}"),
      handle: me,
    };
    for (const table of ["contacts", "letters", "bookmarks"]) {
      out[table] = [];
      for (let from = 0; ; from += 500) {
        const { data, error } = await db
          .from(table)
          .select()
          .order(
            table === "letters"
              ? "id"
              : table === "contacts"
                ? "sender"
                : "code",
          )
          .range(from, from + 499);
        if (error) return N(error.message);
        out[table].push(...data);
        if (data.length < 500) break;
      }
    }
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob([JSON.stringify(out, null, 2)], { type: "application/json" }),
    );
    a.download = "concord-sky.json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  }
  const home = location.origin + "/";
  if (whatsapp)
    return (
      <section className="devices" role="region" aria-label="WhatsApp Premium">
        <h2>WhatsApp Premium</h2>
        <p>O login pelo WhatsApp ainda não foi implementado.</p>
        <button type="button" autoFocus onClick={() => showWhatsApp(false)}>
          Voltar às opções de login
        </button>
      </section>
    );
  return (
    <div className="devices">
      <strong>Conta e amigos</strong>
      {!user ? (
        <>
          <input
            placeholder="E-mail"
            value={email}
            onChange={(e) => E(e.target.value)}
          />
          <input
            placeholder="Senha"
            type="password"
            value={pass}
            onChange={(e) => P(e.target.value)}
          />
          <button
            onClick={() =>
              complete(db.auth.signInWithPassword({ email, password: pass }))
            }
          >
            Entrar
          </button>
          <button
            onClick={() =>
              complete(
                db.auth.signUp({
                  email,
                  password: pass,
                  options: { emailRedirectTo: home },
                }),
                "Confira o e-mail de confirmação.",
              )
            }
          >
            Criar conta
          </button>
          <button
            onClick={() =>
              complete(
                db.auth.resetPasswordForEmail(email, { redirectTo: home }),
                "Confira seu e-mail para recuperar o acesso.",
              )
            }
          >
            Recuperar senha
          </button>
          {["google", "github"]
            .filter((v) => providers[v])
            .map((provider) => (
              <button
                key={provider}
                onClick={() =>
                  complete(
                    db.auth.signInWithOAuth({
                      provider,
                      options: { redirectTo: home },
                    }),
                  )
                }
              >
                Entrar com {provider === "google" ? "Google" : "GitHub"}
              </button>
            ))}
          <button type="button" onClick={() => showWhatsApp(true)}>
            WhatsApp Premium
          </button>
        </>
      ) : (
        <>
          <details>
            <summary>Segurança da conta</summary>
            <input
              type="password"
              placeholder="Nova senha"
              value={pass}
              onChange={(e) => P(e.target.value)}
            />
            <button
              disabled={pass.length < 8}
              onClick={() =>
                complete(
                  db.auth.updateUser({ password: pass }),
                  "Senha atualizada.",
                )
              }
            >
              Alterar senha
            </button>
            <input
              type="email"
              placeholder="Novo e-mail"
              value={email}
              onChange={(e) => E(e.target.value)}
            />
            <button
              onClick={() =>
                complete(
                  db.auth.updateUser({ email }),
                  "Confira seu e-mail para confirmar.",
                )
              }
            >
              Alterar e-mail
            </button>
            <button
              onClick={() =>
                complete(
                  db.auth.signOut({ scope: "others" }),
                  "Outras sessões encerradas.",
                )
              }
            >
              Encerrar outras sessões
            </button>
            {["github", "google"]
              .filter((p) => providers[p])
              .map((provider) => (
                <button
                  key={provider}
                  onClick={() =>
                    complete(
                      db.auth.linkIdentity({
                        provider,
                        options: { redirectTo: home },
                      }),
                    )
                  }
                >
                  Vincular {provider}
                </button>
              ))}
          </details>
          <button onClick={associate}>
            Vincular ou sincronizar perfil deste aparelho
          </button>
          <button onClick={exportData}>
            Exportar perfil, contatos, atalhos e mensagens da conta
          </button>
          <button
            onClick={async () => {
              if (
                !(await ask(
                  "Excluir definitivamente a conta, contatos e mensagens privadas da conta? As mensagens nos servidores e o perfil local serão mantidos.",
                ))
              )
                return;
              const { error } = await db.rpc("sky_delete_account");
              if (error) return N(error.message);
              localStorage.removeItem("skyOwner");
              await db.auth.signOut({ scope: "local" });
              location.assign("/");
            }}
          >
            Excluir conta
          </button>
          <button onClick={logout}>Sair da conta {me?.handle}</button>
          <input
            placeholder={
              me
                ? "Nome de usuário do amigo"
                : "Seu nome único, letras a-z, números ou _"
            }
            maxLength={24}
            value={handle}
            onChange={(e) => H(e.target.value.toLowerCase())}
          />
          {me ? (
            <>
              <button
                onClick={async () => {
                  const f = await complete(
                    db.from("handles").select().eq("handle", handle).single(),
                  );
                  if (f)
                    await complete(
                      db.from("contacts").insert({ recipient: f.id }),
                      "Pedido enviado",
                    );
                }}
              >
                Adicionar amigo
              </button>
              {group && (
                <button
                  onClick={() =>
                    complete(
                      db.from("bookmarks").insert({
                        name:
                          JSON.parse(localStorage.groups || "{}")[group] ||
                          "Meu grupo",
                        code: group,
                      }),
                      "Grupo salvo na conta",
                    )
                  }
                >
                  Salvar grupo na conta
                </button>
              )}
              {list.map((r) => {
                const incoming = r.recipient === user,
                  id = incoming ? r.sender : r.recipient;
                return (
                  <div key={id}>
                    <button
                      disabled={!incoming && !r.accepted}
                      onClick={() => {
                        if (r.accepted) {
                          C([]);
                          A(id);
                        } else
                          complete(
                            db
                              .from("contacts")
                              .update({ accepted: true })
                              .eq("sender", id)
                              .eq("recipient", user),
                            "Aceito",
                          );
                      }}
                    >
                      {r.accepted
                        ? "Mensagem"
                        : incoming
                          ? "Aceitar"
                          : "Pendente"}{" "}
                      · @{(incoming ? r.a : r.b)?.handle}
                    </button>
                  </div>
                );
              })}
              {friend && (
                <>
                  <div className="dm-log">
                    {chat.map((m) => (
                      <p key={m.id}>
                        {m.sender === user ? "Você" : "Amigo"} · {m.body}
                      </p>
                    ))}
                  </div>
                  <input
                    value={body}
                    onChange={(e) => B(e.target.value)}
                    placeholder="Mensagem privada"
                  />
                  <button
                    onClick={async () => {
                      if (
                        await complete(
                          db
                            .from("letters")
                            .insert({ recipient: friend, body }),
                        )
                      )
                        B("");
                    }}
                  >
                    Enviar mensagem
                  </button>
                </>
              )}
            </>
          ) : (
            <button
              onClick={async () => {
                const p = await complete(
                  db.from("handles").insert({ handle }).select().single(),
                );
                if (p) M(p);
              }}
            >
              Salvar nome
            </button>
          )}
        </>
      )}
      {notice && <p>{notice}</p>}
    </div>
  );
}
