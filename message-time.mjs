const days = new Intl.DateTimeFormat("pt-BR", {
  day: "numeric",
  month: "long",
  year: "numeric",
});
const hours = new Intl.DateTimeFormat("pt-BR", {
  hour: "2-digit",
  minute: "2-digit",
});
export function messageTime(message, previous, now = new Date()) {
  const date = new Date(message.time);
  const start =
    !previous || date.toDateString() !== new Date(previous.time).toDateString();
  const author = message.uid || message.id;
  const elapsed = message.time - previous?.time;
  const compact =
    !start &&
    !!author &&
    author === (previous.uid || previous.id) &&
    message.name === previous.name &&
    !message.pin &&
    !message.reply &&
    !message.poll &&
    !previous.poll &&
    !previous.pin &&
    !previous.reply &&
    elapsed >= 0 &&
    elapsed < 300000;
  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);
  const label = !start
    ? null
    : date.toDateString() === now.toDateString()
      ? "Hoje"
      : date.toDateString() === yesterday.toDateString()
        ? "Ontem"
        : days.format(date);
  return { label, compact, clock: hours.format(date), iso: date.toISOString() };
}
