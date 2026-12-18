import { createPortal } from "react-dom";
import React, { useState } from "react";
import { desktop } from "./clients";
import { Folders, X } from "lucide-react";
const enabled = true;
const Social = React.lazy(() => import("./Social"));
export function Groups({ group, rail }) {
  const [open, set] = useState(false),
    [groups, G] = useState(() => JSON.parse(localStorage.groups || "{}")),
    [name, N] = useState("");
  const save = (id, n) => {
    if (!/^[-a-z0-9]{8,50}$/.test(id)) return;
    const g = {
      ...JSON.parse(localStorage.groups || "{}"),
      [id]: n.trim().slice(0, 32) || "Meu grupo",
    };
    localStorage.groups = JSON.stringify(g);
    G(g);
  };
  const go = (id) => location.assign("/?grupo=" + id + "&sala=cine");
  return (
    <>
      <button
        title="Meus grupos e conta"
        className={rail ? "" : "joinLink"}
        onClick={() => {
          set(true);
          N(groups[group] || "");
        }}
      >
        <Folders />
        {!rail && "Meus grupos"}
      </button>
      {open &&
        createPortal(
          <div
            className="overlay"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) set(false);
            }}
          >
            <div className="modal">
              <h2>
                Meus grupos
                <button onClick={() => set(false)}>
                  <X />
                </button>
              </h2>
              <div className="devices">
                <p>
                  Atalhos deste dispositivo. Trocar de grupo encerra a chamada
                  atual.
                </p>
                <input
                  placeholder="Nome do grupo"
                  value={name}
                  maxLength={32}
                  onChange={(e) => N(e.target.value)}
                />
                <button onClick={() => save(group, name)}>
                  Salvar grupo atual
                </button>
                <button
                  onClick={() => {
                    const id = crypto.randomUUID();
                    sessionStorage.newGroup = id;
                    save(id, name);
                    go(id);
                  }}
                >
                  Criar novo grupo
                </button>
                {Object.entries(groups).map(([id, n]) => (
                  <button
                    key={id}
                    disabled={id === group}
                    onClick={() => go(id)}
                  >
                    {n} {id === group ? "• atual" : "↗"}
                  </button>
                ))}
              </div>
              {enabled && (
                <React.Suspense fallback="Carregando…">
                  <Social {...{ group, save, go }} />
                </React.Suspense>
              )}
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
