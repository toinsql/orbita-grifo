import icons from "./emoji-index.json";
import React, { useState, useEffect, useMemo, useRef } from "react";
import { Smile, Star, X, Search, Settings } from "lucide-react";
import "./expressions.css";
const tabs = [
  "Emojis",
  "GIFs",
  "Figurinhas",
  "Favoritos",
  "Recentes",
  "Servidor",
];
const normalize = (text) =>
  text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replaceAll("_", " ")
    .toLowerCase();
const key = import.meta.env.VITE_GIPHY_API_KEY;
const recent = () => JSON.parse(localStorage.recentEmoji || "[]");
const remember = (id) =>
  (localStorage.recentEmoji = JSON.stringify(
    [id, ...recent().filter((x) => x !== id)].slice(0, 48),
  ));
const byId = (list, ids) =>
  ids.map((id) => list.find((item) => item.id === id)).filter(Boolean);
const allowed = (a, locked) => !locked || !a.kind || a.kind === "emoji";
const gifURL = (id) => "https://media.giphy.com/media/" + id + "/giphy.gif";
export function RemoteGif({ id }) {
  const [failed, set] = useState(false);
  return (
    <a
      className="remote-gif"
      href={"https://giphy.com/gifs/" + id}
      target="_blank"
      rel="noopener noreferrer"
    >
      {!failed && (
        <img
          loading="lazy"
          src={gifURL(id)}
          alt="GIF"
          onError={() => set(true)}
        />
      )}
      <small>{failed ? "Abrir GIF no GIPHY" : "GIPHY"}</small>
    </a>
  );
}
function useLibrary(active, assets) {
  const [base, set] = useState([]),
    [failure, fail] = useState(false);
  useEffect(() => {
    if (!active || base.length) return;
    import("./emoji-pt.json")
      .then(({ default: rows }) =>
        set(
          rows.map(([id, name, pack, tags]) => ({
            id,
            name,
            pack,
            search: normalize(name + " " + tags),
          })),
        ),
      )
      .catch(() => fail(true));
  }, [active]);
  const custom = useMemo(
    () =>
      assets.map((a) => ({ ...a, search: normalize(a.name + " " + a.pack) })),
    [assets],
  );
  return { base, custom, failure };
}
export function Emoji({ value }) {
  const i = icons[value];
  if (typeof i !== "number") return value;
  return (
    <span
      className="sky-glyph"
      style={{
        backgroundPosition:
          ((i % 44) * 100) / 43 + "% " + (Math.floor(i / 44) * 100) / 43 + "%",
      }}
    >
      {value}
    </span>
  );
}
export function EmojiText({ text }) {
  if (
    !/\p{Extended_Pictographic}|\p{Regional_Indicator}/u.test(text) ||
    !Intl.Segmenter
  )
    return text;
  return Array.from(segmenter.segment(text), ({ segment, index }) =>
    icons[segment] === undefined ? (
      segment
    ) : (
      <Emoji key={index} value={segment} />
    ),
  );
}
const segmenter = Intl.Segmenter
  ? new Intl.Segmenter("pt", { granularity: "grapheme" })
  : null;
function Icon({ item }) {
  return item.data ? (
    <img loading="lazy" alt="" src={item.data} />
  ) : (
    <Emoji value={item.id} />
  );
}
function externalGif(g) {
  return {
    id: "giphy:" + g.id,
    name: g.title || "GIF",
    data: g.images.fixed_height.url,
    kind: "external",
    gif: g.id,
    author: g.username,
  };
}
function Giphy({ query, choose, preview }) {
  const [items, set] = useState([]),
    [status, S] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    S("Buscando no GIPHY…");
    set([]);
    const timer = setTimeout(async () => {
      try {
        const url = new URL(
          "https://api.giphy.com/v1/gifs/" + (query ? "search" : "trending"),
        );
        url.search = new URLSearchParams({
          api_key: key,
          rating: "g",
          lang: "pt",
          limit: "20",
          ...(query ? { q: query } : {}),
        });
        const response = await fetch(url, { signal: controller.signal });
        if (!response.ok) throw Error();
        const result = await response.json();
        if (!controller.signal.aborted) {
          set(result.data.map(externalGif));
          S(result.data.length ? "" : "Nenhum GIF encontrado.");
        }
      } catch {
        if (!controller.signal.aborted)
          S("Não foi possível consultar o GIPHY. Tente outra busca.");
      }
    }, 400);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query]);
  return (
    <>
      <a href="https://giphy.com/" target="_blank" rel="noopener noreferrer">
        Powered by GIPHY
      </a>
      {status && <p role="status">{status}</p>}
      <div className="media-grid wide">
        {items.map((a) => (
          <button
            type="button"
            key={a.id}
            aria-label={a.name}
            onMouseEnter={() => preview(a)}
            onFocus={() => preview(a)}
            onClick={() => choose(a)}
          >
            <Icon item={a} />
            {a.author && <small>@{a.author}</small>}
          </button>
        ))}
      </div>
    </>
  );
}
export function MediaPicker({ h, insert, locked, draft, input, remote }) {
  const [open, O] = useState(false),
    [tab, T] = useState(0),
    [query, Q] = useState(""),
    [pack, P] = useState(""),
    [focused, V] = useState(null),
    [favorites, F] = useState(() =>
      JSON.parse(localStorage.favoriteEmoji || "[]"),
    ),
    [skip, hide] = useState(""),
    [index, I] = useState(0),
    [limit, L] = useState(80);
  const token = draft.match(/(?:^|\s):([\p{L}0-9_]{1,28})$/u)?.[1];
  const suggest = token && !open && draft !== skip;
  const { base, custom, failure } = useLibrary(open || suggest, h.media);
  const all = useMemo(() => [...custom, ...base], [base, custom]);
  function choose(a) {
    if (!a || !allowed(a, locked)) return;
    if (a.gif) remote(a.gif, a.name);
    else {
      insert(
        a.data ? ":" + a.name + ": " : a.id,
        suggest ? token.length + 1 : 0,
      );
      remember(a.id);
    }
    O(false);
    Q("");
    V(null);
  }
  const matches = suggest
    ? all
        .filter(
          (a) => allowed(a, locked) && a.search.includes(normalize(token)),
        )
        .slice(0, 6)
    : [];
  useEffect(() => {
    I(0);
    if (!token) hide("");
  }, [token]);
  useEffect(() => {
    const el = input.current;
    if (!el || !matches.length) return;
    function handle(e) {
      if (
        !["ArrowUp", "ArrowDown", "Enter", "Tab", "Escape"].includes(e.key) ||
        e.isComposing
      )
        return;
      e.preventDefault();
      e.stopPropagation();
      if (e.key === "Escape") hide(draft);
      else if (e.key === "Enter" || e.key === "Tab")
        choose(matches[index] || matches[0]);
      else
        I(
          (index + (e.key === "ArrowDown" ? 1 : -1) + matches.length) %
            matches.length,
        );
    }
    el.addEventListener("keydown", handle);
    return () => el.removeEventListener("keydown", handle);
  });
  const hold = useRef(),
    long = useRef(false);
  useEffect(() => () => clearTimeout(hold.current), []);
  const panel = useRef();
  useEffect(() => {
    if (!open) return;
    const close = (e) => {
      if (
        !panel.current?.contains(e.target) &&
        !e.target.closest(".media-trigger")
      )
        O(false);
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [open]);
  const list = open
    ? [
        base,
        custom.filter((a) => a.kind === "gif"),
        custom.filter((a) => a.kind === "sticker"),
        byId(all, favorites),
        byId(all, recent()),
        custom.filter((a) => a.kind === "emoji"),
      ][tab]
    : [];
  const packs = [...new Set(list.map((a) => a.pack))];
  const results = list.filter(
    (a) =>
      (!pack || pack === a.pack) && a.search.includes(normalize(query.trim())),
  );
  const selected =
    (focused && results.includes(focused)) || focused?.gif
      ? focused
      : results[0];
  const reset = () => {
    V(null);
    L(80);
  };
  return (
    <>
      <button
        className="media-trigger"
        type="button"
        aria-label="Emojis da conversa"
        aria-expanded={open}
        onClick={() => {
          O(!open);
          reset();
        }}
      >
        <Smile />
      </button>
      {!!matches.length && (
        <section className="media-suggest" aria-label="Sugestões de emojis">
          {matches.map((a, i) => (
            <button
              type="button"
              key={a.id}
              aria-pressed={i === index}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => choose(a)}
            >
              <Icon item={a} />
              <span>{a.name}</span>
            </button>
          ))}
        </section>
      )}
      {open && (
        <section
          className="media-picker"
          ref={panel}
          aria-label="Mídia da conversa"
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              e.stopPropagation();
              O(false);
              input.current.focus();
            }
            if (e.key === "Enter" && e.target.tagName === "INPUT")
              e.preventDefault();
          }}
        >
          <div className="media-tabs">
            {tabs.map((text, i) => (
              <button
                key={text}
                type="button"
                aria-pressed={tab === i}
                onClick={() => {
                  T(i);
                  P("");
                  Q("");
                  reset();
                }}
              >
                {text}
              </button>
            ))}
          </div>
          <div className="media-search">
            <Search size={17} />
            <input
              type="search"
              aria-label="Buscar mídia"
              autoFocus
              value={query}
              placeholder={"Buscar em " + tabs[tab].toLowerCase()}
              onChange={(e) => {
                Q(e.target.value);
                reset();
              }}
            />
            <button
              type="button"
              aria-label="Fechar emojis"
              onClick={() => {
                O(false);
                input.current.focus();
              }}
            >
              <X />
            </button>
          </div>
          {packs.length > 0 && (
            <select
              aria-label="Categoria ou pacote"
              value={pack}
              onChange={(e) => {
                P(e.target.value);
                reset();
              }}
            >
              <option value="">Todas as categorias</option>
              {packs.map((p) => (
                <option key={p}>{p}</option>
              ))}
            </select>
          )}
          <div className="media-scroll" key={tab + pack + query}>
            {locked && [1, 2].includes(tab) && (
              <p>Envio de anexos indisponível.</p>
            )}
            {!results.length && (
              <p>
                {!base.length
                  ? failure
                    ? "Erro ao carregar emojis."
                    : "Carregando…"
                  : query
                    ? "Nenhum resultado."
                    : [
                        "Sem emojis.",
                        "Nenhum GIF neste servidor.",
                        "Nenhuma figurinha neste servidor.",
                        "Use a estrela na prévia para guardar seus favoritos.",
                        "Os itens usados aparecerão aqui.",
                        "Nenhum emoji personalizado.",
                      ][tab]}
              </p>
            )}
            <div
              className={"media-grid" + ([1, 2].includes(tab) ? " wide" : "")}
            >
              {results.slice(0, limit).map((a) => (
                <button
                  type="button"
                  key={a.id}
                  title={a.name}
                  aria-label={a.name}
                  disabled={!allowed(a, locked)}
                  onPointerDown={(e) => {
                    clearTimeout(hold.current);
                    long.current = false;
                    if (e.pointerType === "touch")
                      hold.current = setTimeout(() => {
                        long.current = true;
                        V(a);
                      }, 380);
                  }}
                  onPointerUp={() => clearTimeout(hold.current)}
                  onPointerCancel={() => clearTimeout(hold.current)}
                  onMouseEnter={() => V(a)}
                  onFocus={() => V(a)}
                  onClick={() => {
                    if (long.current) {
                      long.current = false;
                      return;
                    }
                    choose(a);
                  }}
                >
                  <Icon item={a} />
                </button>
              ))}
            </div>
            {results.length > limit && (
              <button type="button" onClick={() => L(limit + 80)}>
                Mostrar mais
              </button>
            )}
            {tab === 1 && key && !locked && (
              <>
                <div className="gif-categories">
                  {["Festa", "Amizade", "Risada", "Animais"].map((value) => (
                    <button
                      type="button"
                      key={value}
                      onClick={() => {
                        Q(value);
                        reset();
                      }}
                    >
                      {value}
                    </button>
                  ))}
                </div>
                <Giphy query={query.trim()} choose={choose} preview={V} />
              </>
            )}
            {tab === 0 && (
              <a href="/twemoji-license.txt" target="_blank" rel="noreferrer">
                Twemoji · CC BY 4.0
              </a>
            )}
            {tab === 0 && (
              <a href="/emojibase-license.txt" target="_blank" rel="noreferrer">
                Emojibase
              </a>
            )}
          </div>
          <div className="media-preview">
            {selected && (
              <>
                <Icon item={selected} />
                <b>{selected.name}</b>
                {!selected.gif && (
                  <button
                    type="button"
                    aria-label={"Favoritar " + selected.name}
                    aria-pressed={favorites.includes(selected.id)}
                    onClick={() => {
                      const next = favorites.includes(selected.id)
                        ? favorites.filter((id) => id !== selected.id)
                        : [selected.id, ...favorites];
                      localStorage.favoriteEmoji = JSON.stringify(next);
                      F(next);
                    }}
                  >
                    <Star
                      fill={
                        favorites.includes(selected.id) ? "#ffc854" : "none"
                      }
                    />
                  </button>
                )}
              </>
            )}
            {h.admin && h.data.settingsVersion >= 3 && (
              <button
                type="button"
                aria-label="Gerenciar pacotes"
                onClick={() => {
                  O(false);
                  h.P("assets");
                }}
              >
                <Settings />
              </button>
            )}
          </div>
        </section>
      )}
    </>
  );
}
