const audiences = new Set(["server", "friends", "none"]);
const week = 7 * 86400000;
const text = (value, max) => [...value.trim()].slice(0, max).join("");

function sync(member, input, avatar, now = Date.now()) {
  member.shirt = avatar.shirt;
  member.hat = avatar.hat;
  if (typeof input.pronouns === "string")
    member.pronouns = text(input.pronouns, 30);
  if (audiences.has(input.noteAudience))
    member.noteAudience = input.noteAudience;
  if (audiences.has(input.songAudience))
    member.songAudience = input.songAudience;
  if (typeof input.note === "string") {
    const until = input.noteUntil;
    member.note = text(input.note, 100);
    if (
      until !== 0 &&
      (!Number.isSafeInteger(until) ||
        until <= now ||
        until > now + week + 60000)
    )
      member.note = "";
    member.noteUntil = member.note ? until : 0;
  }
  if (member.status === "Invisível" || member.songAudience === "none")
    delete member.activity;
}
function expire(member, now = Date.now()) {
  if (!member.noteUntil || member.noteUntil > now) return false;
  member.note = "";
  member.noteUntil = 0;
  return true;
}

function visibleProfile(member, viewer, friend, blocked, now = Date.now()) {
  const { activity, note, noteUntil, noteAudience, songAudience, ...profile } =
    member;
  const self = member.uid === viewer;
  const online = !!member.online && member.status !== "Invisível" && !blocked;
  const allow = (scope) =>
    online &&
    (self || scope === "server" || (scope === "friends" && friend === "ok"));
  const showNote =
    allow(noteAudience ?? "server") && note && (!noteUntil || noteUntil > now);
  return {
    ...profile,
    online,
    status: online
      ? member.status
      : self && member.online
        ? "Invisível"
        : "Offline",
    activity: allow(songAudience ?? "server") ? activity || null : null,
    note: showNote ? note : "",
    noteUntil: showNote ? noteUntil : 0,
  };
}

function stored({ activity, ...profile }) {
  return { ...profile, online: false };
}
module.exports = { sync, expire, visibleProfile, stored };
