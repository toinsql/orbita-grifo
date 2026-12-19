import React, { useEffect, useState } from "react";
import { Invite } from "./Portal";
import { io } from "socket.io-client";
import { origin } from "./clients";
import { World, Lounge } from "./Lounge";
import { Headphones, X, SendHorizontal } from "lucide-react";
export function Visit({ group, id, close, call, toast, restricted }) {
  const [socket] = useState(() =>
    io(origin, {
      path: "/api/room",
      addTrailingSlash: false,
      transports: ["websocket"],
      autoConnect: false,
      forceNew: true,
    }),
  );
  const [invite, V] = useState(false),
    [room, R] = useState(),
    [item, I] = useState(-1),
    [text, T] = useState(""),
    [clock, C] = useState(Date.now()),
    [error, E] = useState(""),
    [wallet, W] = useState(),
    [shop, S] = useState(false);
  useEffect(() => {
    socket.on("connect", () => {
      E("");
      socket.emit("init", group, {
        ...JSON.parse(localStorage.profile),
        identity: localStorage.concordIdentity,
      });
      socket.emit("join", id);
      socket.emit("wallet:get");
    });
    socket.on("state", R);
    socket.on("voice:removed", ()=>{toast("Você não tem mais acesso ao Hotel.");close();});
    socket.on("wallet", W);
    socket.on("position", (key, pos) =>
      R((r) =>
        r?.people[key]
          ? { ...r, people: { ...r.people, [key]: { ...r.people[key], pos } } }
          : r,
      ),
    );
    socket.on("errorMsg", E);
    socket.on("disconnect", () => {
      E("Reconectando…");
      R(null);
    });
    socket.connect();
    const tick = setInterval(() => C(Date.now()), 1000);
    return () => {
      clearInterval(tick);
      socket.removeAllListeners();
      socket.disconnect();
    };
  }, []);
  return (
    <main className="visit">
      <header>
        <b>{room?.name || "Orbit Hotel"}</b>
        {room && !restricted && <button onClick={() => V(true)}>Convidar</button>}
        {wallet && (
          <button onClick={() => S(!shop)}>★ {wallet.balance} · Loja</button>
        )}
        <button onClick={close}>
          {call ? (
            <>
              <Headphones />
              {call.name}
            </>
          ) : (
            <X />
          )}
        </button>
      </header>
      {invite && room && (
        <div className="sky-mask">
          <div className="sky-card">
            <Invite kind="hotel" room={room} toast={toast} />
            <button onClick={() => V(false)}>Fechar</button>
          </div>
        </div>
      )}
      {error && <button onClick={() => E("")}>{error}</button>}
      {room ? (
        <>
          <div className="middle">
            <div className="scene hotel">
              <World connection={socket} room={room} item={item} now={clock} />
            </div>
          </div>
          {shop && wallet && (
            <section className="sky-card shop">
              <button onClick={() => S(false)}>Fechar loja</button>
              <p>Saldo deste servidor · {wallet.balance} estrelas</p>
              <button
                disabled={!wallet.daily}
                onClick={() => socket.emit("wallet:daily")}
              >
                {wallet.daily
                  ? "Resgatar 20 estrelas"
                  : "Recompensa de hoje recebida"}
              </button>
              {["Planta", "Poltrona", "Mesa", "Som", "Luminária"].map(
                (n, i) => (
                  <button
                    key={n}
                    disabled={wallet.balance < wallet.prices[i]}
                    onClick={() => socket.emit("wallet:buy", i + 1)}
                  >
                    <img width="28" src={"/prop" + (i + 1) + ".png"} />
                    {n} · {wallet.items[i]} guardados · ◈ {wallet.prices[i]}
                  </button>
                ),
              )}
              <h3>Movimentações</h3>
              {wallet.log.map((x, i) => (
                <p key={i}>
                  {new Date(x.time).toLocaleDateString()} · {x.label} ·{" "}
                  {x.delta}
                </p>
              ))}
            </section>
          )}
          <Lounge
            connection={socket}
            room={room}
            item={item}
            place={I}
            toast={toast}
          />
          <form
            className="hotel-chat"
            onSubmit={(e) => {
              e.preventDefault();
              if (text.trim()) socket.emit("message", text);
              T("");
            }}
          >
            <input
              maxLength="400"
              value={text}
              onChange={(e) => T(e.target.value)}
              placeholder="Conversar no Hotel"
            />
            <button aria-label="Enviar ao Hotel">
              <SendHorizontal />
            </button>
          </form>
        </>
      ) : (
        <p>{error || "Abrindo o quarto…"}</p>
      )}
    </main>
  );
}
