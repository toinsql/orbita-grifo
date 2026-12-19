import React, { useState, useEffect } from "react";
import {
  ChevronDown,
  ChevronRight,
  Folder,
  FolderOpen,
  FolderPlus,
  Layers,
  X,
} from "lucide-react";

const storageKey = () => "skyFolders:" + (localStorage.skyOwner || "local");
function folders() {
  try {
    const value = JSON.parse(localStorage.getItem(storageKey()) || "{}");
    return Object.fromEntries(
      Object.entries(value).filter(
        ([id, name]) =>
          /^[-a-z0-9]{8,50}$/.test(id) &&
          typeof name === "string" &&
          name.trim(),
      ),
    );
  } catch {
    return {};
  }
}
function save(value) {
  localStorage.setItem(storageKey(), JSON.stringify(value));
  window.dispatchEvent(new Event("sky-folders"));
}
export function forgetServer(group, reason) {
  const saved = JSON.parse(localStorage.groups || "{}");
  const owner = localStorage.skyOwner;
  if (owner && Object.hasOwn(saved, group)) {
    const key = "removedServers:" + owner;
    const ids = new Set(JSON.parse(localStorage.getItem(key) || "[]"));
    ids.add(group);
    localStorage.setItem(key, JSON.stringify([...ids]));
  }
  delete saved[group];
  localStorage.groups = JSON.stringify(saved);
  const mapping = folders();
  delete mapping[group];
  save(mapping);
  if (localStorage.group === group) localStorage.removeItem("group");
  if (sessionStorage.newGroup === group) sessionStorage.removeItem("newGroup");
  localStorage.removeItem("alerts:" + group);
  sessionStorage.serverNotice =
    reason === "delete" ? "Servidor excluído." : "Você saiu do servidor.";
  location.replace("/");
}
function useFolders() {
  const [map, set] = useState(folders);
  useEffect(() => {
    const update = () => set(folders());
    window.addEventListener("storage", update);
    window.addEventListener("sky-folders", update);
    return () => {
      window.removeEventListener("storage", update);
      window.removeEventListener("sky-folders", update);
    };
  }, []);
  return map;
}
function grouped(list, map) {
  const batches = new Map();
  for (const entry of list) {
    const name = Object.hasOwn(map, entry[0]) ? map[entry[0]] : "";
    if (!batches.has(name)) batches.set(name, []);
    batches.get(name).push(entry);
  }
  return [...batches];
}
export function RailFolders({ list, group, render }) {
  const map = useFolders();
  const [expanded, set] = useState(() => new Set([map[group]]));
  return grouped(list, map).map(([name, items]) => {
    if (!name) return items.map(render);
    const open = expanded.has(name);
    return (
      <div className="rail-folder" key={name}>
        <button
          title={name}
          aria-label={"Pasta " + name}
          aria-expanded={open}
          onClick={() => {
            const next = new Set(expanded);
            if (open) next.delete(name);
            else next.add(name);
            set(next);
          }}
        >
          {open ? <FolderOpen /> : <Folder />}
        </button>
        {open && items.map(render)}
      </div>
    );
  });
}
export function ServerFolders({ list, go, manage }) {
  const map = useFolders();
  const [current, pick] = useState(""),
    [value, set] = useState("");
  const all = grouped(list, map);
  function change(id, name) {
    const updated = folders();
    if (name) updated[id] = name;
    else delete updated[id];
    save(updated);
    pick("");
    set("");
  }
  const row = ([id, name]) => (
    <React.Fragment key={id}>
      <div className="sky-folder-row">
        <button className="sky-row" onClick={() => go(id)}>
          <Layers />
          <b>{name}</b>
          <ChevronRight />
        </button>
        {manage && (
          <button
            aria-label={"Organizar " + name}
            title="Mover para pasta"
            aria-expanded={current === id}
            onClick={() => {
              pick(current === id ? "" : id);
              set("");
            }}
          >
            <FolderPlus />
          </button>
        )}
      </div>
      {manage && current === id && (
        <form
          className="sky-folder-edit"
          onSubmit={(e) => {
            e.preventDefault();
            if (value.trim()) change(id, value.trim());
          }}
        >
          <label>
            Pasta neste dispositivo
            <input
              autoFocus
              maxLength={32}
              value={value}
              onChange={(e) => set(e.target.value)}
              placeholder="Nome da nova pasta"
            />
          </label>
          <div>
            <button type="submit" disabled={!value.trim()}>
              Mover
            </button>
            <button
              type="button"
              aria-label="Cancelar"
              onClick={() => pick("")}
            >
              <X />
            </button>
          </div>
          {all.map(
            ([folder]) =>
              folder &&
              folder !== map[id] && (
                <button
                  type="button"
                  key={folder}
                  onClick={() => change(id, folder)}
                >
                  <Folder />
                  {folder}
                </button>
              ),
          )}
          {map[id] && (
            <button type="button" onClick={() => change(id, "")}>
              Remover da pasta
            </button>
          )}
        </form>
      )}
    </React.Fragment>
  );
  return all.map(([name, items]) =>
    name ? (
      <details className="sky-folder" open key={name}>
        <summary>
          <ChevronDown />
          <strong>{name}</strong>
          <span>{items.length}</span>
        </summary>
        {items.map(row)}
      </details>
    ) : (
      items.map(row)
    ),
  );
}
