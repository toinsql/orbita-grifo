import { socket } from "./call";
let ctx,
  last = 0;
export const cueNames = {
  ring: "Chamada recebida",
  enter: "Entrar na chamada",
  leave: "Sair da chamada",
  join: "Alguém entrou",
  part: "Alguém saiu",
  message: "Mensagem recebida",
  mention: "Menção",
  sent: "Mensagem enviada",
  mic: "Ativar microfone",
  mute: "Desativar microfone",
  share: "Início de compartilhamento",
  stopShare: "Fim de compartilhamento",
  friend: "Pedido de amizade",
  achievement: "Conquista",
  purchase: "Compra",
  notification: "Notificação",
  confirm: "Confirmação",
  bot: "Bot de música",
  queue: "Fila",
  error: "Erro",
  tap: "Clique",
};
export function quiet() {
  return (
    localStorage.silent === "true" ||
    ["Ocupado", "Não perturbe"].includes(
      JSON.parse(localStorage.profile || "{}").status,
    ) ||
    localStorage.fx === "off"
  );
}
export function audioContext() {
  ctx ??= new AudioContext();
  if (ctx.state === "suspended") ctx.resume().catch(() => {});
  return ctx;
}
const patterns = {
  join: [392, 494],
  part: [494, 392],
  mention: [659, 988, 1319],
  stopShare: [784, 659, 523],
  friend: [523, 784, 988],
  achievement: [440, 554, 659, 880],
  purchase: [740, 988],
  notification: [698, 880],
  confirm: [587, 880],
  ring: [523, 659, 784, 659, 523, 659, 784],
  enter: [440, 660, 880],
  leave: [660, 440],
  message: [880, 1175],
  sent: [622, 831],
  mic: [392, 523],
  mute: [523, 392],
  share: [523, 659, 784],
  bot: [494, 740, 988],
  queue: [698, 932],
  error: [233, 196],
  tap: [760],
};
if (typeof window !== "undefined") {
  const unlock = () => {
    if (!window.AudioContext || localStorage.fx === "off") return;
    ctx ??= new AudioContext();
    if (ctx.state === "suspended") ctx.resume().catch(() => {});
  };
  window.addEventListener("pointerdown", unlock, { passive: true });
  window.addEventListener("keydown", unlock);
  window.addEventListener("click", (e) => {
    if (e.target.closest?.("button") && !e.target.closest(".reactions,.board"))
      effect("tap");
  });
  socket.on("cue", (key,thread)=>{if(!thread)effect(key)});
  socket.on("errorMsg", () => effect("error"));
  socket.onAnyOutgoing((event, v) => {
    if (event === "profile" && typeof v?.mic === "boolean")
      effect(v.mic ? "mic" : "mute");
    if (event === "leave") effect("leave");
    if (event === "message" || (event === "thread:write" && v?.op === "send"))
      effect("sent");
    if (event === "deck" && v?.op === "add") effect("queue");
  });
}
export function effect(key) {
  if (
    quiet() ||
    localStorage["cue." + key] === "off" ||
    !ctx ||
    ctx.state !== "running" ||
    (key === "tap" && performance.now() - last < 120)
  )
    return;
  last = performance.now();
  const loudness = Number(localStorage.fxGain ?? 45) / 100;
  patterns[key]?.forEach((freq, i) => {
    const tone = ctx.createOscillator(),
      gain = ctx.createGain(),
      t = ctx.currentTime + 0.058 * i;
    tone.frequency.setValueAtTime(freq, t);
    tone.frequency.exponentialRampToValueAtTime(freq * 0.96, t + 0.08);
    const peak = (key === "tap" ? 0.018 : 0.092) * loudness;
    gain.gain.setValueAtTime(0.00001, t);
    gain.gain.linearRampToValueAtTime(peak, t + 0.009);
    gain.gain.exponentialRampToValueAtTime(
      0.00001,
      t + (key === "tap" ? 0.05 : 0.2),
    );
    tone.connect(gain);
    gain.connect(ctx.destination);
    tone.start(t);
    tone.stop(t + 0.21);
  });
}
