import React, { useState, useEffect, useRef } from "react";
import { tuneScreen } from "./call";
import { desktop, constraints, profiles } from "./clients";
import { SharePicker } from "./ClientTools";
import { startDesktopAudio } from "./Mixer";
import { Headphones, PhoneOff, Monitor, Video, Mic } from "lucide-react";
const kinds = ["audio", "video", "video", "audio"];
async function pack(sdp) {
  const buf = await new Response(
    new Blob([sdp]).stream().pipeThrough(new CompressionStream("gzip")),
  ).arrayBuffer();
  return "SKY1-" + btoa(String.fromCharCode(...new Uint8Array(buf)));
}
async function unpack(code) {
  if (!code.startsWith("SKY1-") || code.length > 32000) throw Error();
  const stream = new Blob([
    Uint8Array.from(atob(code.slice(5)), (x) => x.charCodeAt(0)),
  ])
    .stream()
    .pipeThrough(new DecompressionStream("gzip"));
  const reader = stream.getReader(),
    decoder = new TextDecoder();
  let str = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    str += decoder.decode(value, { stream: true });
    if (str.length > 100000) {
      reader.cancel();
      throw Error();
    }
  }
  if (!str.startsWith("v=0") || str.split(/^m=/m).length !== 6) throw Error();
  return str;
}
export function Start({ children }) {
  const params = new URLSearchParams(location.search);
  const [page, P] = useState(
    params.has("direta")
      ? "direct"
      : desktop && !params.has("grupo")
        ? "home"
        : "app",
  );
  if (page === "app") return children;
  return (
    <div className="direct">
      <section>
        <img src="/planet.svg" width="55" alt="" />
        <h1>Orbit</h1>
        {page === "home" ? (
          <>
            <button className="primary" onClick={() => P("app")}>
              Abrir meus grupos
            </button>
            <button onClick={() => P("direct")}>
              <Headphones />
              Chamada direta entre dois PCs
            </button>
          </>
        ) : (
          <Direct
            back={() => {
              location.assign("/");
            }}
          />
        )}
      </section>
    </div>
  );
}
function Direct({ back }) {
  const [step, S] = useState("start"),
    [net, N] = useState(false),
    [input, I] = useState(""),
    [output, O] = useState(""),
    [msg, M] = useState(""),
    [busy, B] = useState(false),
    [on, A] = useState([]),
    [quality, Q] = useState(2),
    [log, L] = useState([]),
    [text, T] = useState("");
  const peer = useRef(),
    channel = useRef(),
    refs = useRef([]),
    tracks = useRef([]);
  const append = (t) => L((old) => [...old.slice(-39), t]);
  function cleanup() {
    if (tracks.current[2]) window.orbitaDesktop?.end?.();
    peer.current?.close();
    peer.current = null;
    for (const t of tracks.current) {
      t?.dispose?.();
      t?.stop();
    }
    tracks.current = [];
  }
  useEffect(() => () => cleanup(), []);
  function setup(offer) {
    const pc = (peer.current = new RTCPeerConnection({
      iceServers: net ? [{ urls: "stun:stun.l.google.com:19302" }] : [],
    }));
    if (offer)
      kinds.forEach((k, i) => pc.addTransceiver(k, { direction: "sendrecv" }));
    pc.ontrack = (e) => {
      const idx = pc.getTransceivers().indexOf(e.transceiver),
        el = refs.current[idx];
      if (!el) return;
      el.srcObject = new MediaStream([e.track]);
      el.play().catch(() => M("Toque em reproduzir para ouvir."));
    };
    const ch = (channel.current = pc.createDataChannel("chat", {
      negotiated: true,
      id: 0,
    }));
    ch.onmessage = (e) => {
      if (typeof e.data === "string") append("Amigo · " + e.data.slice(0, 800));
    };
    ch.onopen = () => {
      S("call");
      I("");
      O("");
      M("");
    };
    pc.onconnectionstatechange = () => {
      if (["disconnected", "failed"].includes(pc.connectionState))
        M(
          "Conexão interrompida. Redes com NAT restrito podem bloquear a chamada.",
        );
    };
    return pc;
  }
  async function signal(action) {
    B(true);
    M("");
    try {
      if (action === "confirm") {
        await peer.current.setRemoteDescription({
          type: "answer",
          sdp: await unpack(input.trim()),
        });
        I("");
        M(channel.current?.readyState === "open" ? "" : "Conectando…");
        return;
      }
      cleanup();
      const pc = setup(action === "offer");
      if (action === "answer") {
        await pc.setRemoteDescription({
          type: "offer",
          sdp: await unpack(input.trim()),
        });
        pc.getTransceivers().forEach((t, i) => {
          if (t.receiver.track.kind !== kinds[i]) throw Error();
          t.direction = "sendrecv";
        });
      }
      await pc.setLocalDescription(
        action === "offer" ? await pc.createOffer() : await pc.createAnswer(),
      );
      if (pc.iceGatheringState !== "complete")
        await new Promise((resolve) => {
          const t = setTimeout(resolve, 8000);
          pc.onicegatheringstatechange = () => {
            if (pc.iceGatheringState === "complete") {
              clearTimeout(t);
              resolve();
            }
          };
        });
      if (!pc.localDescription.sdp.includes("a=candidate:")) {
        cleanup();
        M(
          "Nenhuma rota disponível. Confira as permissões de rede ou tente com STUN.",
        );
        return;
      }
      const code = await pack(pc.localDescription.sdp);
      if (channel.current.readyState !== "open") {
        O(code);
        S(action);
        I("");
      }
    } catch {
      M("Confira se recebeu o código inteiro e tente de novo.");
    } finally {
      B(false);
    }
  }
  async function replace(i, t) {
    const prev = tracks.current[i];
    const sender = peer.current.getTransceivers()[i].sender;
    await sender.replaceTrack(t);
    if (i === 2 && t) {
      t.contentHint = "motion";
      await tuneScreen(sender, quality);
    }
    prev?.dispose?.();
    prev?.stop();
    tracks.current[i] = t;
    A(tracks.current.map(Boolean));
    if (t)
      t.onended = () => {
        if (tracks.current[i] === t) toggle(i);
      };
  }
  async function toggle(i, swap = false) {
    try {
      if (tracks.current[i] && !swap) {
        await replace(i, null);
        if (i === 2) {
          window.orbitaDesktop?.end?.();
          await replace(3, null);
        }
        return;
      }
      const stream =
        i === 2
          ? await navigator.mediaDevices.getDisplayMedia(constraints(quality))
          : await navigator.mediaDevices.getUserMedia(
              i
                ? { video: { deviceId: localStorage.videoinput || undefined } }
                : {
                    audio: {
                      deviceId: localStorage.audioinput || undefined,
                      noiseSuppression: true,
                      echoCancellation: true,
                    },
                  },
            );
      try {
        await replace(
          i,
          stream.getTracks().find((t) => t.kind === kinds[i]),
        );
        if (i === 2)
          await replace(
            3,
            (desktop && startDesktopAudio(M)) ||
              stream.getAudioTracks()[0] ||
              null,
          );
      } finally {
        stream
          .getTracks()
          .filter((t) => !tracks.current.includes(t))
          .forEach((t) => t.stop());
      }
    } catch {
      M("Não foi possível abrir a captura. Confira as permissões.");
    }
  }
  return (
    <>
      {desktop && <SharePicker />}
      <h2>Chamada direta · P2P</h2>
      <div hidden={step !== "call"}>
        {kinds.map((k, i) =>
          React.createElement(k, {
            key: i,
            autoPlay: true,
            playsInline: true,
            controls: true,
            ref: (x) => (refs.current[i] = x),
          }),
        )}
      </div>
      {step === "call" ? (
        <>
          <div className="flags">
            {[Mic, Video, Monitor].map((Icon, i) => (
              <button
                key={i}
                className={on[i] ? "selected" : ""}
                onClick={() => toggle(i)}
              >
                <Icon />
                {["Microfone", "Câmera", "Tela"][i]}
              </button>
            ))}
          </div>
          <select value={quality} onChange={(e) => Q(+e.target.value)}>
            {profiles.map(([w, h, f], i) => (
              <option key={i} value={i}>
                {h}p · {f} fps · {profiles[i][3]} Mbps
              </option>
            ))}
          </select>
          {on[2] && (
            <button onClick={() => toggle(2, true)}>Trocar tela</button>
          )}
          {log.map((v, i) => (
            <p key={i}>{v}</p>
          ))}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (text.trim() && channel.current.readyState === "open") {
                channel.current.send(text);
                append("Você · " + text);
                T("");
              }
            }}
          >
            <input
              placeholder="Mensagem direta"
              value={text}
              onChange={(e) => T(e.target.value)}
              maxLength={800}
            />
          </form>
        </>
      ) : (
        <>
          {step === "start" && (
            <>
              <p>
                Sem Render. Troquem os códigos em particular. Eles podem revelar
                endereços IP. Câmera e microfone começam desligados.
              </p>
              <label>
                <input
                  type="checkbox"
                  checked={net}
                  onChange={(e) => N(e.target.checked)}
                />{" "}
                Usar STUN do Google para tentar pela internet
              </label>
              <button
                className="primary"
                disabled={busy}
                onClick={() => signal("offer")}
              >
                Criar convite direto
              </button>
            </>
          )}
          {output && (
            <>
              <p>
                {step === "offer"
                  ? "Envie o convite e cole a resposta abaixo."
                  : "Devolva a resposta a quem convidou e aguarde."}
              </p>
              <textarea
                readOnly
                value={output}
                onFocus={(e) => e.target.select()}
              />
              <button
                onClick={() =>
                  navigator.clipboard
                    .writeText(output)
                    .then(() => M("Copiado!"))
                    .catch(() => M("Selecione e copie o código."))
                }
              >
                Copiar código
              </button>
            </>
          )}
          {step !== "answer" && (
            <>
              <textarea
                maxLength={32000}
                placeholder={
                  step === "offer"
                    ? "Cole a resposta"
                    : "Cole um convite direto"
                }
                value={input}
                onChange={(e) => I(e.target.value)}
              />
              <button
                disabled={busy || !input}
                onClick={() => signal(step === "offer" ? "confirm" : "answer")}
              >
                {step === "offer" ? "Conectar" : "Gerar resposta"}
              </button>
            </>
          )}
        </>
      )}
      <p>{busy ? "Preparando conexão…" : msg}</p>
      <button
        onClick={() => {
          cleanup();
          back();
        }}
      >
        <PhoneOff />
        Encerrar e voltar
      </button>
    </>
  );
}
