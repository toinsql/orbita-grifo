import React, { useState, useEffect } from "react";
import { ShieldCheck, Crown, Users } from "lucide-react";
import { Human } from "./Human";
import { ask } from "./Portal";
import { socket } from "./call";
import "./profile.css";

export const defaultAudience = () =>
  localStorage.showSong === "true" ? "server" : "none";
const audiences = {
  none: "Só eu",
  friends: "Amigos",
  server: "Todo o servidor",
};
const durations = {
  0: "Sem prazo",
  30: "30 minutos",
  60: "1 hora",
  240: "4 horas",
  1440: "1 dia",
  10080: "7 dias",
};
export function initialDetails(p) {
  const active = p.note && (!p.noteUntil || p.noteUntil > Date.now());
  return {
    pronouns: p.pronouns || "",
    note: active ? p.note : "",
    duration: active ? "keep" : "60",
    noteAudience: p.noteAudience || "server",
    songAudience: p.songAudience || defaultAudience(),
  };
}
export function detailsForSave(d, p) {
  const { duration, ...rest } = d;
  const until =
    duration === "keep"
      ? p.noteUntil || 0
      : +duration
        ? Date.now() + Number(duration) * 60000
        : 0;
  return {
    ...rest,
    note: rest.note.trim(),
    noteUntil: rest.note.trim() ? until : 0,
  };
}
function audienceOptions(music = false) {
  return Object.entries(audiences).map(([key, name]) => (
    <option key={key} value={key}>
      {music && key === "none" ? "Ninguém" : name}
    </option>
  ));
}
export function StatusLine({ p }) {
  const [, refresh] = useState(0);
  useEffect(() => {
    const wait = p.noteUntil - Date.now();
    if (p.note && wait > 0) {
      const timer = setTimeout(() => refresh((v) => v + 1), wait + 10);
      return () => clearTimeout(timer);
    }
  }, [p.note, p.noteUntil]);
  const now = Date.now();
  return p.note && (!p.noteUntil || p.noteUntil > now) ? (
    <small className="orbit-note">{p.note}</small>
  ) : null;
}
export function ProfileCard({ p, children }) {
  const state = p.online ? p.status : "Offline";
  return (
    <section className="orbit-profile" aria-label="Perfil público">
      <div
        className="profile-cover"
        style={{ backgroundColor: p.banner || "#29749a" }}
      >
        <div className="profile-pixel">
          <Human p={p} />
        </div>
      </div>
      <div className="profile-avatar">
        {p.photo ? <img alt="" src={p.photo} /> : <Human head p={p} />}
        <i data-state={state} />
      </div>
      <div className="profile-info">
        <div className="profile-name">
          <strong>{p.name || "Visitante"}</strong>
          {p.role && (
            <span>
              {p.role === "Dono" ? (
                <Crown />
              ) : p.role === "Moderador" ? (
                <ShieldCheck />
              ) : null}
              {p.role}
            </span>
          )}
        </div>
        <small>{[p.pronouns, state].filter(Boolean).join(" · ")}</small>
        <StatusLine p={p} />
        {p.bio && <p>{p.bio}</p>}
        {p.activity &&
          (children || (
            <div className="profile-song">
              <WingNote /> {p.activity}
            </div>
          ))}
      </div>
    </section>
  );
}
export function PeerProfile({ peer: p, hub, room, join }) {
  const [mutual, set] = useState([]);
  useEffect(() => {
    let alive = true;
    if (
      hub.data.presenceVersion &&
      !p.blocked &&
      p.uid &&
      p.uid !== hub.data.me
    )
      socket.timeout(5000).emit("profile:mutual", p.uid, (err, ids) => {
        if (alive && !err && Array.isArray(ids)) set(ids);
      });
    return () => {
      alive = false;
    };
  }, [p.uid, p.blocked, hub.data.presenceVersion, hub.data.me]);
  const names = mutual
    .map((id) => hub.who(id))
    .filter((m) => m?.friend === "ok" && !m.blocked)
    .map((m) => m.name);
  return (
    <>
      <ProfileCard p={p}>
        {p.activity && (
          <Listening
            key={p.activity}
            peer={p}
            hub={hub}
            room={room}
            join={join}
          />
        )}
      </ProfileCard>
      {names.length > 0 && !p.blocked && (
        <p className="profile-common">
          <Users />
          Em comum · {names.join(", ")}
        </p>
      )}
    </>
  );
}
export function ProfileEditor({
  value: d,
  set,
  profile: p,
  status,
  changeStatus,
  banner,
  changeBanner,
  bio,
  changeBio,
  role,
  song,
  version,
}) {
  const [asFriend, preview] = useState(false);
  const update = (key, next) => set((old) => ({ ...old, [key]: next }));
  const visible = (scope) =>
    scope === "server" || (scope === "friends" && asFriend);
  const show = status !== "Invisível";
  const draft = {
    ...p,
    ...detailsForSave(d, p),
    status,
    bio,
    banner,
    role,
    online: show,
    activity: show && visible(d.songAudience) ? song : null,
  };
  if (!show || !visible(d.noteAudience)) draft.note = "";
  return (
    <div className="profile-editor">
      <label>
        Pronomes (opcional)
        <input
          placeholder="Ex. ela/dela"
          maxLength={30}
          value={d.pronouns}
          onChange={(e) => update("pronouns", e.target.value)}
        />
      </label>
      <label>
        Sobre mim
        <textarea
          placeholder="Sobre mim"
          maxLength={120}
          value={bio}
          onChange={(e) => changeBio(e.target.value)}
        />
      </label>
      <div className="profile-row">
        <label>
          Presença
          <select value={status} onChange={(e) => changeStatus(e.target.value)}>
            {["Online", "Ausente", "Não perturbe", "Invisível"].map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </label>
        <label>
          Cor do perfil
          <input
            aria-label="Cor do perfil"
            type="color"
            value={banner}
            onChange={(e) => changeBanner(e.target.value)}
          />
        </label>
      </div>
      <label>
        Status personalizado
        <input
          placeholder="O que está acontecendo?"
          maxLength={100}
          value={d.note}
          onChange={(e) => update("note", e.target.value)}
        />
      </label>
      <div className="profile-emoji">
        {["🎧", "🎮", "💤", "☕", "📚", "🌙"].map((v) => (
          <button
            type="button"
            key={v}
            title={"Usar " + v}
            onClick={() =>
              update(
                "note",
                v +
                  " " +
                  d.note.replace(/^(🎧|🎮|💤|☕|📚|🌙)\s*/u, "").slice(0, 96),
              )
            }
          >
            {v}
          </button>
        ))}
        <button type="button" onClick={() => update("note", "")}>
          Limpar
        </button>
      </div>
      <div className="profile-row">
        <label>
          Duração
          <select
            value={d.duration}
            onChange={(e) => update("duration", e.target.value)}
          >
            {d.duration === "keep" && (
              <option value="keep">
                {p.noteUntil
                  ? "Até " +
                    new Date(p.noteUntil).toLocaleString("pt-BR", {
                      dateStyle: "short",
                      timeStyle: "short",
                    })
                  : "Sem prazo"}
              </option>
            )}
            {Object.entries(durations).map(([v, name]) => (
              <option value={v} key={v}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Quem vê o status
          <select
            value={d.noteAudience}
            onChange={(e) => update("noteAudience", e.target.value)}
          >
            {audienceOptions()}
          </select>
        </label>
      </div>
      <label>
        Quem vê o que ouço no Orbit Música
        <select
          value={d.songAudience}
          onChange={(e) => update("songAudience", e.target.value)}
        >
          {audienceOptions(true)}
        </select>
      </label>
      {!version && (
        <p>
          Este servidor ainda não exibe pronomes, status personalizado ou música
          só para amigos.
        </p>
      )}
      {status === "Invisível" && (
        <p>
          Você aparece offline. Sua mensagem de status e sua música ficam
          ocultas. Participar de uma chamada ainda mostra você na sala.
        </p>
      )}
      <div className="profile-switch">
        <b>Prévia</b>
        <button
          type="button"
          aria-pressed={!asFriend}
          onClick={() => preview(false)}
        >
          Membro
        </button>
        <button
          type="button"
          aria-pressed={asFriend}
          onClick={() => preview(true)}
        >
          Amigo
        </button>
      </div>
      <ProfileCard p={draft} />
    </div>
  );
}

export function WingNote() {
  return (
    <svg
      aria-label="Orbit Música"
      role="img"
      viewBox="0 0 36 24"
      fill="currentColor"
    >
      <path d="M19 2v14a5 4.5 0 1 0 2.5 4V8l6-1V1zM2 5q3 9 13 8V9zM5 12q4 5 9 4l1-2zM35 7l-11 3v4q8 0 11-7m-3 7-8 2v2q5 0 8-4" />
    </svg>
  );
}
function clock(seconds) {
  const t = Math.max(0, Math.floor(seconds));
  return Math.floor(t / 60) + ":" + String(t % 60).padStart(2, "0");
}
function Listening({ peer, hub, room, join }) {
  const [track, setTrack] = useState(null),
    [now, tick] = useState(Date.now),
    [copied, copy] = useState("");
  useEffect(() => {
    if (!hub.data.presenceVersion) return;
    let active = true;
    const update = () =>
      socket.timeout(4000).emit("profile:music", peer.uid, (err, value) => {
        if (active)
          setTrack(!err && value ? { ...value, stamp: Date.now() } : null);
      });
    update();
    const timer = setInterval(update, 10000),
      progress = setInterval(() => tick(Date.now()), 1000);
    return () => {
      active = false;
      clearInterval(timer);
      clearInterval(progress);
    };
  }, [peer.uid, peer.activity, hub.data.presenceVersion]);
  const duration = track?.duration || 0;
  const elapsed = track
    ? Math.min(duration, track.elapsed + Math.max(0, now - track.stamp) / 1000)
    : 0;
  return (
    <div className="orbit-listening">
      <div className="profile-song">
        <WingNote />
        Orbit Música{track && " · " + track.provider}
      </div>
      <div className="profile-album">
        {track?.cover && (
          <img src={track.cover} referrerPolicy="no-referrer" alt="Capa" />
        )}
        <div>
          <b>{peer.activity}</b>
          {track?.artist && <small>{track.artist}</small>}
        </div>
      </div>
      {duration > 0 && (
        <>
          <progress
            aria-label="Progresso da música"
            value={elapsed}
            max={duration}
          />
          <div className="profile-times">
            <span>
              {clock(elapsed)} / {clock(duration)}
            </span>
            <span>−{clock(duration - elapsed)}</span>
          </div>
        </>
      )}
      {track && (
        <div className="profile-listen-actions">
          <button
            type="button"
            title={track.roomName}
            onClick={async () => {
              if (
                room &&
                room.id !== track.room &&
                !(await ask(
                  "Sair da chamada atual e ouvir em " + track.roomName + "?",
                ))
              )
                return;
              hub.go("");
              join(track.room);
            }}
          >
            {room?.id === track.room ? "Voltar à sala" : "Ouvir junto"}
          </button>
          {track.url && (
            <button
              type="button"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(track.url);
                  copy("Link copiado");
                } catch {
                  copy(track.url);
                }
              }}
            >
              Copiar link
            </button>
          )}
        </div>
      )}
      {copied && <small role="status">{copied}</small>}
    </div>
  );
}
