// Run only against the isolated OrbitTest AVD and the public test group.
import { chromium } from "playwright";
import { io } from "socket.io-client";
import { execFileSync } from "node:child_process";
import { once } from "node:events";
import { writeFileSync, mkdirSync } from "node:fs";
import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";

const host = "https://orbita-grifo.onrender.com";
const group = crypto.randomUUID();
const adb = (...args) =>
  execFileSync(process.env.ADB || "adb", ["-s", "emulator-5580", ...args], {
    windowsHide: true,
    timeout: 30000,
    maxBuffer: 8 * 1024 * 1024,
  });
assert.match(adb("emu", "avd", "name").toString(), /^OrbitTest\b/);
mkdirSync("test-output", { recursive: true });
const shell = (...args) => adb("shell", ...args).toString();
function screenshot(name) {
  writeFileSync(
    "test-output/android-" + name + ".png",
    adb("exec-out", "screencap", "-p"),
  );
}
function nodes() {
  shell("uiautomator", "dump", "/data/local/tmp/orbit.xml");
  const xml = shell("cat", "/data/local/tmp/orbit.xml");
  assert.match(xml, /app\.vercel\.orbitagrifo\.mobile\.beta/);
  return xml
    .split("<node ")
    .slice(1)
    .map((n) => {
      const [, x, y, r, b] = n.match(/bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/);
      return {
        label:
          n.match(/text="([^"]*)"/)?.[1] ||
          n.match(/content-desc="([^"]*)"/)?.[1],
        x: (+x + +r) >> 1,
        y: (+y + +b) >> 1,
      };
    })
    .filter((n) => n.label);
}
async function tap(label) {
  let list;
  for (let i = 0; i < 5; i++) {
    list = nodes();
    const node = list.find(
      (n) => n.label.toLowerCase() === label.toLowerCase(),
    );
    if (node) {
      shell("input", "tap", String(node.x), String(node.y));
      await delay(450);
      return;
    }
    await delay(500);
  }
  throw Error(label + " missing in " + list.map((n) => n.label).join(", "));
}
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM,
  args: [
    "--use-fake-device-for-media-stream",
    "--use-fake-ui-for-media-stream",
    "--auto-select-desktop-capture-source=Entire screen",
  ],
});
const client = io(host, {
  path: "/api/room",
  addTrailingSlash: false,
  transports: ["websocket"],
});
try {
  client.emit("init", group, {
    name: "Orbit QA",
    identity: crypto.randomUUID(),
  });
  await once(client, "community", { signal: AbortSignal.timeout(30000) });
  const invite = await client.timeout(12000).emitWithAck("links:create", {
    kind: "call",
    room: "chill",
    uses: 1,
    mins: 15,
  });
  assert.match(invite.path, /^\/call\/[\w-]{16}$/);
  const pc = await browser.newPage({ viewport: { width: 1366, height: 850 } });
  await pc.addInitScript(() => {
    const capture = navigator.mediaDevices.getUserMedia.bind(
      navigator.mediaDevices,
    );
    navigator.mediaDevices.getUserMedia = async (options) => {
      if (!options.audio) return capture(options);
      const ctx = new AudioContext();
      await ctx.resume();
      const tone = ctx.createOscillator(),
        gain = ctx.createGain(),
        dest = ctx.createMediaStreamDestination();
      gain.gain.value = 0.09;
      tone.frequency.value = 440;
      tone.connect(gain).connect(dest);
      tone.start();
      return dest.stream;
    };
  });
  await pc.goto(host + "/?grupo=" + group);
  await pc.locator(".lobby").getByText("Call geral").click();
  await pc.waitForSelector(".tiles");
  if (!nodes().some((n) => n.label === "Cole o link da sala"))
    await tap("Entrar por convite");
  await tap("Cole o link da sala");
  shell("input", "text", invite.path.slice(1));
  await tap("Continuar");
  await tap("Abrir");
  await pc.waitForFunction(
    () => document.querySelectorAll(".tiles button").length === 2,
  );
  console.log("Android accepted the one-use call invite");
  await pc.getByTitle("Ligar microfone").click();
  await pc.getByTitle("Ligar câmera").click();
  await tap("Microfone");
  await tap("Câmera");
  await pc.waitForFunction(
    () =>
      [...document.querySelectorAll(".tiles video")].filter(
        (v) => v.videoWidth > 0,
      ).length === 2 &&
      [...document.querySelectorAll("audio")].some(
        (a) => a.srcObject && !a.muted && a.currentTime > 0.5,
      ),
  );
  await delay(1500);
  screenshot("call");
  console.log("Android camera frames and microphone stream reached the PC");
  await pc.locator(".compose input").fill("Mensagem do PC");
  await pc.locator(".compose input").press("Enter");
  await pc
    .locator(".chat input[type=file]")
    .setInputFiles("phone/assets/cinema.png");
  await pc.locator(".call-clip img").waitFor();
  await pc.locator(".compose input").press("Enter");
  await pc.waitForSelector(".chat .sky-file img");
  await tap("Chat");
  assert(nodes().some((n) => n.label === "Mensagem do PC"));
  screenshot("chat");
  const photo = nodes().find((n) => n.label.startsWith("Abrir foto"));
  assert(photo);
  await tap(photo.label);
  await tap("Fechar");
  console.log("Photo opened in the native viewer");
  await tap("Chat");
  await pc.getByTitle("Compartilhar tela").click();
  await pc.getByText("Escolher tela ou janela").click();
  await pc.waitForSelector(".screen video");
  await delay(4000);
  screenshot("screen");
  await pc.getByTitle("Parar transmissão").click();
  await tap("Microfone");
  await pc.waitForFunction(
    () =>
      ![...document.querySelectorAll("audio")].some(
        (a) => a.srcObject && !a.muted,
      ),
  );
  await tap("Câmera");
  await pc.waitForFunction(
    () => document.querySelectorAll(".tiles video").length === 1,
  );
  console.log(
    "PC chat received, screen shared, Android microphone and camera stopped",
  );
  await pc.getByTitle("Sair da chamada").click();
} finally {
  screenshot("end");
  client.disconnect();
  await browser.close();
}
