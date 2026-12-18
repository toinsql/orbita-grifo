import React, { useEffect, useState } from "react";
import { MonitorUp, Link2 } from "lucide-react";
import { parseInvite, accelerated, profiles } from "./clients";
import { shareInfo } from "./call";
export function Join({ toast }) {
  const [value, V] = useState("");
  function go() {
    const path = parseInvite(value);
    if (!path) return toast("Cole o convite completo do Concord Sky no Render.");
    window.dispatchEvent(new CustomEvent("preview-link",{detail:path}));
  }
  return (
    <>
      <p>
        Entre com o link que seu amigo copiou em Convidar. Você sairá da sala
        atual.
      </p>
      <input
        autoFocus
        placeholder="Cole o link da sala"
        value={value}
        onChange={(e) => V(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            go();
          }
        }}
      />
      <button type="button" className="primary" onClick={go}>
        <Link2 />
        Entrar na sala
      </button>
    </>
  );
}
export function Quality({ start }) {
  const [q, Q] = useState(
    profiles[localStorage.quality] ? Number(localStorage.quality) : 2,
  );
  const [native, N] = useState(false);
  const supports =
    accelerated && window.VideoDecoder && window.MediaStreamTrackGenerator;
  return (
    <>
      <p>
        Escolha o limite de captura. O envio se ajusta à tela, à placa de vídeo
        e à conexão de cada participante.
      </p>
      <div className="quality">
        {profiles.map(([w, h, f], i) => (
          <button
            key={i}
            type="button"
            className={q === i ? "active" : ""}
            onClick={() => {
              Q(i);
              N(false);
            }}
          >
            <strong>{h === 2160 ? "4K" : h + "p"}</strong>
            <small>{f} fps</small>
          </button>
        ))}
      </div>
      {q === 5 &&
        (supports ? (
          <label className="native">
            <input
              type="checkbox"
              checked={native}
              onChange={(e) => N(e.target.checked)}
            />
            Captura NVIDIA experimental · monitor 1 inteiro, sem áudio interno
          </label>
        ) : (
          <p>
            O seletor do sistema pode limitar os fps. Para usar NVENC, instale o
            FFmpeg em C:\Program Files\FFmpeg\bin e reinicie o app.
          </p>
        ))}
      <p>Com transmissão via servidor, a imagem fica em qualidade reduzida.</p>
      <button
        type="button"
        className="primary"
        onClick={() => {
          localStorage.quality = q;
          start(q, native);
        }}
      >
        <MonitorUp />
        {native ? "Confirmar monitor" : "Escolher tela ou janela"}
      </button>
    </>
  );
}
export function Rate() {
  const [info, I] = useState("");
  useEffect(() => {
    const tick = setInterval(() => shareInfo().then(I), 1250);
    return () => clearInterval(tick);
  }, []);
  return <span className="rate">Envio · {info || "Calculando…"}</span>;
}

export function SharePicker() {
  const [options, setOptions] = useState(null);
  const [source, select] = useState(null);
  const [include, choose] = useState([]);
  const [audio, sound] = useState(false);
  function finish(id) {
    if (id) window.orbitaIncluded = include.length > 0 && !audio;
    window.orbitaDesktop.select(
      id,
      audio && id?.startsWith("screen:") ? true : { include },
    );
    setOptions(null);
  }
  useEffect(
    () =>
      window.orbitaDesktop?.onSources((data) => {
        setOptions(data);
        select(null);
        sound(false);
        choose([]);
      }),
    [],
  );
  useEffect(() => {
    if (!options) return;
    const esc = (e) => {
      if (e.key === "Escape") finish(null);
    };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [options]);
  if (!options) return null;
  return (
    <div className="overlay sources">
      <section
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-label="Escolher o que compartilhar"
      >
        <h2>O que você quer compartilhar?</h2>
        <p>
          Escolha uma janela ou tela. A transmissão só começa após a
          confirmação.
        </p>
        <div className="previews">
          {options.previews.map((item) => (
            <button
              key={item.id}
              title={item.name}
              aria-pressed={item.id === source}
              onClick={() => {
                select(item.id);
                sound(false);
              }}
            >
              {item.thumbnail ? (
                <img src={item.thumbnail} alt="" />
              ) : (
                <MonitorUp />
              )}
              <b>{item.name}</b>
            </button>
          ))}
        </div>
        {options.canAudio && source?.startsWith("screen:") && (
          <label className="native">
            <input
              type="checkbox"
              checked={audio}
              onChange={(e) => {
                sound(e.target.checked);
                choose([]);
              }}
            />
            Incluir áudio do computador, inclusive outras chamadas
          </label>
        )}
        {!audio && options.apps?.length > 0 && (
          <details>
            <summary>
              Áudio por aplicativo · {include.length} selecionados
            </summary>
            <p>
              Somente os processos marcados e seus subprocessos serão ouvidos.
              Até 8 apps. Todas as abas do mesmo processo podem entrar.
            </p>
            {options.apps.map((a) => (
              <label className="native" key={a.key}>
                <input
                  type="checkbox"
                  disabled={!include.includes(a.key) && include.length >= 8}
                  checked={include.includes(a.key)}
                  onChange={(e) =>
                    choose(
                      e.target.checked
                        ? [...include, a.key]
                        : include.filter((k) => k !== a.key),
                    )
                  }
                />
                {a.name}
              </label>
            ))}
          </details>
        )}
        <div className="actions">
          <button onClick={() => finish(null)}>Cancelar</button>
          <button
            className="primary"
            disabled={!source}
            onClick={() => finish(source)}
          >
            <MonitorUp />
            Compartilhar
          </button>
        </div>
      </section>
    </div>
  );
}
