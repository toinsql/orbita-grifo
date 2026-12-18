import { Human } from "./Human";
import React, { useState, useEffect, useRef } from "react";
import { socket, local, track } from "./call";
import {
  Users,
  Armchair,
  Building2,
  Smile,
  Footprints,
  MessageCircle,
  Pen,
  Music2,
} from "lucide-react";
import "./lounge.css";
const defaultConnection = socket;
const places = [
  "Apartamento",
  "Cinema",
  "Cobertura",
  "Cabana",
  "Praia",
  "Estúdio",
  "Estação",
  "Cafeteria",
  "Quarto RGB",
  "Piscina",
];
const icons = [
  "😂",
  "❤️",
  "🔥",
  "🎉",
  "😭",
  "🕺",
  "👏",
  "💫",
  "🥁",
  "🦗",
  "❌",
  "🔔",
  "🎲",
];
let context;
function sound(i) {
  if (localStorage.fx === "off" || i < 8) return;
  const c = (context ??= new AudioContext());
  c.resume().catch(() => {});
  const melody = [
    [155, 104, 74, 320],
    [2350, 2640, 2350, 2640],
    [332, 244, 162],
    [523, 659, 784, 1046],
    [440, 587, 880],
  ][i - 8];
  melody.forEach((hz, j) => {
    const gain = c.createGain(),
      tone = c.createOscillator(),
      t = c.currentTime + j * 0.09;
    tone.type = i === 10 ? "triangle" : "sine";
    tone.frequency.value = hz;
    tone.connect(gain);
    gain.connect(c.destination);
    gain.gain.setValueAtTime(
      Math.max(0.0001, (0.12 * Number(localStorage.fxGain ?? 45)) / 100),
      t,
    );
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.24);
    tone.start(t);
    tone.stop(t + 0.25);
  });
}
export function Lounge({
  deck,
  room,
  walking,
  walk,
  item,
  place,
  toast,
  connection: socket = defaultConnection,
}) {
  const [popup, toggle] = useState(""),
    [fx, set] = useState(localStorage.fx !== "off"),
    [dms, messages] = useState([]),
    [to, select] = useState(""),
    [text, type] = useState(""),
    [unread, notify] = useState(false);
  const mode = room.mode || "scene",
    scene = room.scene ?? 1;
  const members = Object.values(room.people).filter((p) => p.id !== socket.id);
  const target = members.find((p) => p.id === to);
  useEffect(() => {
    if (!target && members.length) {
      type("");
      select(members[0].id);
    }
  }, [members[0]?.id, to, target]);
  const choose = (mode, scene) => socket.emit("ambience", { mode, scene });
  useEffect(() => {
    const receive = (m) => {
      messages((a) => [...a.slice(-79), m]);
      if (m.from !== socket.id) {
        notify(true);
        toast("Mensagem privada de " + m.name);
      }
    };
    const react = (id, i, name) => {
      sound(i);
      toast(
        icons[i] +
          " " +
          (name ? "A roleta escolheu " + name : room.people[id]?.name || ""),
      );
    };
    socket.on("match", toast);
    socket.on("whisper", receive);
    socket.on("reaction", react);
    return () => {
      socket.off("match", toast);
      socket.off("whisper", receive);
      socket.off("reaction", react);
    };
  }, [room.people]);
  const pop = (name) => toggle(popup === name ? "" : name);
  return (
    <div className="lounge">
      {mode === "scene" && (
        <>
          <select
            aria-label="Cenário"
            value={scene}
            onChange={(e) => choose(mode, +e.target.value)}
          >
            {places.map((v, i) => (
              <option key={i} value={i}>
                {v}
              </option>
            ))}
          </select>
          <button
            title="Andar com WASD ou toque"
            className={walking ? "chosen" : ""}
            onClick={() => walk(!walking)}
          >
            <Footprints />
          </button>
        </>
      )}
      {mode === "hotel" && (
        <select
          value={item}
          aria-label="Decorar"
          onChange={(e) => place(+e.target.value)}
        >
          {[
            "Andar",
            "Apagar",
            "Planta",
            "Poltrona",
            "Mesa",
            "Som",
            "Luminária",
          ].map((v, i) => (
            <option key={v} value={i - 1}>
              {v}
            </option>
          ))}
        </select>
      )}
      {deck && (
        <button
          className="add-bot"
          title="Bots de música e vídeo"
          onClick={() => deck.show(true)}
        >
          <Music2 />
          <span>
            {deck.d?.token ? "Fila · " + deck.d.queue.length : "Bots"}
          </span>
        </button>
      )}
      <button title="Resenha" onClick={() => pop("fun")}>
        <Smile />
      </button>
      <button
        title="Mensagem privada"
        onClick={() => {
          notify(false);
          pop("dm");
        }}
      >
        <MessageCircle />
        {unread && "•"}
      </button>
      {popup && (
        <div className="fly">
          <button className="close-fly" onClick={() => toggle("")}>
            ×
          </button>
          {popup === "fun" ? (
            <>
              <strong>Resenha</strong>
              <div className="reactions">
                {icons.map((v, i) => (
                  <button
                    key={v}
                    title={
                      [
                        "Rir",
                        "Amor",
                        "Fogo",
                        "Festa",
                        "Chorar",
                        "Dançar",
                        "Palmas",
                        "Estrela",
                        "Bateria",
                        "Grilo",
                        "Erro",
                        "Sino",
                        "Sortear alguém",
                      ][i]
                    }
                    onClick={() => {
                      context ??= new AudioContext();
                      context.resume();
                      socket.emit("reaction", i);
                    }}
                  >
                    {v}
                  </button>
                ))}
              </div>
              <strong>Pedra, papel ou tesoura</strong>
              <div className="reactions">
                {["✊", "✋", "✌️"].map((v, i) => (
                  <button key={v} onClick={() => socket.emit("rps", i)}>
                    {v}
                  </button>
                ))}
              </div>
              <button
                onClick={() => {
                  localStorage.fx = fx ? "off" : "on";
                  set(!fx);
                }}
              >
                <Music2 /> Efeitos {fx ? "ligados" : "desligados"}
              </button>
              <label>
                Volume dos efeitos{" "}
                <input
                  type="range"
                  min="0"
                  max="100"
                  defaultValue={localStorage.fxGain ?? 45}
                  onChange={(e) => (localStorage.fxGain = e.target.value)}
                />
              </label>
            </>
          ) : (
            <>
              <strong>Privado na sala</strong>
              <p>
                Conversa temporária via servidor. Identidades de convidados não
                verificadas.
              </p>
              {target ? (
                <>
                  <select
                    aria-label="Destinatário"
                    value={target.id}
                    onChange={(e) => {
                      select(e.target.value);
                      type("");
                    }}
                  >
                    {members.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} · {p.seat + 1}
                      </option>
                    ))}
                  </select>
                  <div className="dm-log">
                    {dms
                      .filter((m) => [m.from, m.to].includes(target.id))
                      .slice()
                      .reverse()
                      .map((m, i) => (
                        <p key={i}>
                          <strong>
                            {m.from === socket.id ? "Você" : m.name}
                          </strong>{" "}
                          {m.text}
                        </p>
                      ))}
                  </div>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (text.trim()) {
                        socket.emit("whisper", target.id, text);
                        type("");
                      }
                    }}
                  >
                    <input
                      required
                      placeholder="Mensagem particular"
                      maxLength={800}
                      value={text}
                      onChange={(e) => type(e.target.value)}
                    />
                    <button>Enviar</button>
                  </form>
                </>
              ) : (
                <p>Convide alguém para conversar.</p>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
export function World({
  room,
  walking,
  item,
  avatar,
  now,
  connection: socket = defaultConnection,
}) {
  const hotel = room.mode === "hotel",
    pos = room.people[socket.id]?.pos;
  const [dancing, dance] = useState({}),
    keys = useRef(new Set());
  useEffect(() => {
    const listener = (id, i) => {
      if (i === 5) dance((v) => ({ ...v, [id]: Date.now() + 5000 }));
    };
    socket.on("reaction", listener);
    return () => socket.off("reaction", listener);
  }, []);
  useEffect(() => {
    if (hotel || !walking) return;
    function move(e) {
      if (
        !pos ||
        /INPUT|SELECT|TEXTAREA/.test(e.target.tagName) ||
        e.ctrlKey ||
        e.metaKey ||
        document.querySelector(".overlay")
      )
        return;
      const key = e.key.toLowerCase();
      if (!"wasdqezc".includes(key)) return;
      keys.current.add(key);
      const dx = Number(keys.current.has("d")) - Number(keys.current.has("a")),
        dy = Number(keys.current.has("s")) - Number(keys.current.has("w"));
      const dir = { q: [-1, 0], e: [0, -1], z: [0, 1], c: [1, 0] }[key] || [
        Math.sign(dx + dy),
        Math.sign(dy - dx),
      ];
      if (dir) socket.emit("step", { x: pos.x + dir[0], y: pos.y + dir[1] });
    }
    const up = (e) => keys.current.delete(e.key.toLowerCase()),
      clear = () => keys.current.clear();
    window.addEventListener("keydown", move);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", clear);
    return () => {
      window.removeEventListener("keydown", move);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", clear);
    };
  }, [pos, hotel, walking]);
  const xy = (x, y) =>
    hotel
      ? { left: 50 + (x - y) * 4.45 + "%", top: 37.7 + (x + y) * 2.98 + "%" }
      : { left: 9 + x * 9 + "%", top: 57 + y * 4 + "%" };
  return (
    <div className={"world " + (hotel ? "iso" : "")}>
      {Array.from({ length: 100 }, (_, i) => {
        const x = i % 10,
          y = Math.floor(i / 10);
        return (
          <button
            key={i}
            style={xy(x, y)}
            title={hotel && item !== -1 ? "Decorar aqui" : "Andar até aqui"}
            onClick={() =>
              hotel && item !== -1
                ? socket.emit("decorate", { cell: i, item })
                : socket.emit("step", { x, y })
            }
          ></button>
        );
      })}
      {hotel &&
        Object.entries(room.furniture || {}).map(([cell, i]) => {
          const x = cell % 10,
            y = Math.floor(cell / 10);
          return (
            <img
              className="prop"
              key={cell}
              alt=""
              style={{ ...xy(x, y), zIndex: x + y + 1 }}
              src={"/prop" + i + ".png"}
            />
          );
        })}
      {Object.values(room.people).map((p) => {
        let { x, y } = p.pos || { x: p.seat, y: 6 },
          m = room.chat.findLast((m) => m.id === p.id && now - m.time < 5800);
        return (
          <div
            className="walker"
            key={p.id}
            style={{
              ...xy(x, y),
              zIndex: x + y + 1,
              transitionDuration: (p.pos?.duration || 185) + "ms",
              transitionTimingFunction: "linear",
            }}
          >
            <div
              key={x + "-" + y}
              className={dancing[p.id] > now ? "dance" : ""}
            >
              {hotel ? <Human p={p} walking={p.pos?.dir != null} /> : avatar(p)}
            </div>
            <b>{p.name}</b>
            {m && <span>{m.text}</span>}
          </div>
        );
      })}
    </div>
  );
}
const inks = ["#ffda4d", "#fb6688", "#75fbdd", "#b8abff", "#fff"];
export function Ink({ media }) {
  const ref = useRef(),
    last = useRef(),
    [pen, set] = useState(-1);
  const own = media.owner === socket.id,
    ok = own || media.artists?.includes(socket.id);
  function draw(a) {
    if (own) window.orbitaDesktop?.ink?.(a);
    const c = ref.current.getContext("2d");
    if (a === "clear") return c.clearRect(0, 0, 1200, 800);
    c.strokeStyle = inks[a[4]];
    c.lineWidth = 5;
    c.lineCap = "round";
    c.beginPath();
    c.moveTo(a[0] * 1200, a[1] * 800);
    c.lineTo(a[2] * 1200, a[3] * 800);
    c.stroke();
  }
  useEffect(() => {
    const el = ref.current,
      v = el.parentElement.querySelector("video,img");
    function fit() {
      if (!v) return;
      const ratio =
        (v.videoWidth || v.naturalWidth) / (v.videoHeight || v.naturalHeight);
      if (!ratio) return;
      el.style.width = Math.min(v.clientWidth, v.clientHeight * ratio) + "px";
      el.style.height = Math.min(v.clientHeight, v.clientWidth / ratio) + "px";
    }
    const observer = new ResizeObserver(fit);
    observer.observe(el.parentElement);
    v?.addEventListener("resize", fit);
    v?.addEventListener("load", fit);
    socket.on("ink", draw);
    return () => {
      socket.off("ink", draw);
      observer.disconnect();
      v?.removeEventListener("resize", fit);
      v?.removeEventListener("load", fit);
    };
  }, [media.owner]);
  const point = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height].map(
      (x) => Math.max(0, Math.min(1, x)),
    );
  };
  return (
    <>
      <canvas
        className="ink"
        ref={ref}
        width="1200"
        height="800"
        style={{ pointerEvents: ok && pen >= 0 ? "auto" : "none" }}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          last.current = point(e);
        }}
        onLostPointerCapture={() => (last.current = null)}
        onPointerMove={(e) => {
          if (!last.current || !ok || pen < 0) return;
          const p = point(e),
            a = [...last.current, ...p, pen];
          draw(a);
          socket.emit("ink", a);
          last.current = p;
        }}
      />
      {ok && (
        <div className="pens">
          <button title="Desenhar" onClick={() => set(pen === -1 ? 0 : -1)}>
            <Pen />
          </button>
          {pen >= 0 &&
            inks.map((v, i) => (
              <button
                title={"Cor " + i}
                key={v}
                style={{
                  background: v,
                  outline: i === pen ? "2px solid white" : "",
                }}
                onClick={() => set(i)}
              />
            ))}
          {own && pen >= 0 && (
            <button onClick={() => socket.emit("ink", "clear")}>Limpar</button>
          )}
        </div>
      )}
    </>
  );
}
