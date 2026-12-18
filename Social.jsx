import React, { useState, useEffect } from "react";
import { createClient } from "@supabase/supabase-js";
import cloud from "./cloud.json";
const db = createClient(cloud.url, cloud.publishableKey, {
  auth: { flowType: "pkce" },
});
export default function Social({ group, save, go }) {
  const [providers, Z] = useState({}),
    whatsapp = providers.phone && import.meta.env.VITE_WHATSAPP === "true";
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
    [phone, F] = useState(""),
    [otp, O] = useState(""),
    [sent, S] = useState(false),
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
      const g = await db.from("bookmarks").select();
      if (active) {
        L(r.data || []);
        for (const item of g.data || []) save(item.code, item.name);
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
  const home = location.origin + "/";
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
          {whatsapp && (
            <>
              <input
                placeholder="+55 DDD número"
                value={phone}
                onChange={(e) => F(e.target.value)}
              />
              <button
                onClick={async () => {
                  if (
                    await complete(
                      db.auth.signInWithOtp({
                        phone,
                        options: { channel: "whatsapp" },
                      }),
                    )
                  )
                    S(true);
                }}
              >
                WhatsApp Premium 😂 · receber código
              </button>
              {sent && (
                <>
                  <input
                    placeholder="Código"
                    value={otp}
                    onChange={(e) => O(e.target.value)}
                  />
                  <button
                    onClick={() =>
                      complete(
                        db.auth.verifyOtp({ phone, type: "sms", token: otp }),
                      )
                    }
                  >
                    Confirmar
                  </button>
                </>
              )}
            </>
          )}
        </>
      ) : (
        <>
          <button onClick={() => db.auth.signOut()}>
            Sair da conta {me?.handle}
          </button>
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
