import { chromium } from "playwright";
import { spawn } from "node:child_process";
import { once } from "node:events";
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
const b = await chromium.launch({
  executablePath: process.env.CHROMIUM || "/usr/bin/chromium",
  args: [
    "--no-sandbox",
    "--use-fake-device-for-media-stream",
    "--use-fake-ui-for-media-stream",
    "--auto-select-desktop-capture-source=Entire screen",
  ],
});
let peer;
try {
  const page = await b.newPage({ viewport: { width: 1366, height: 860 } });
  page.on("pageerror", console.error);
  const origin = process.env.URL || "http://localhost:3195";
  const endpoint = new URL("/api/room?EIO=4&transport=websocket", origin);
  endpoint.protocol = endpoint.protocol === "https:" ? "wss:" : "ws:";
  await page.addInitScript(() => {
    const ctx = new AudioContext({ sampleRate: 48000 });
    const capture = navigator.mediaDevices.getUserMedia.bind(
      navigator.mediaDevices,
    );
    const signal = async (freq) => {
      await ctx.resume();
      const osc = ctx.createOscillator(),
        gain = ctx.createGain(),
        out = ctx.createMediaStreamDestination();
      osc.frequency.value = freq;
      gain.gain.value = 0.1;
      osc.connect(gain).connect(out);
      osc.start();
      return out.stream;
    };
    navigator.mediaDevices.getUserMedia = (options) =>
      options.audio ? signal(440) : capture(options);
    navigator.mediaDevices.getDisplayMedia = async () => {
      const stream = await capture({ video: true });
      stream.addTrack((await signal(880)).getAudioTracks()[0]);
      return stream;
    };
    window.checkAudio = () => {
      const el = [...document.querySelectorAll("audio")].find(
        (a) => a.srcObject && !a.paused && !a.muted,
      );
      if (!el) return false;
      if (!window.meter) {
        window.meter = ctx.createAnalyser();
        window.meter.fftSize = 4096;
        ctx.createMediaStreamSource(el.srcObject).connect(window.meter);
      }
      const bins = new Float32Array(window.meter.frequencyBinCount);
      window.meter.getFloatFrequencyData(bins);
      const peak = Math.max(...bins);
      return (
        peak > -55 &&
        Math.abs((bins.indexOf(peak) * ctx.sampleRate) / 4096 - 611) < 25
      );
    };
  });
  await page.goto(origin + "/?grupo=" + crypto.randomUUID());
  await page.locator(".lobby").getByText("Cine Club").click();
  await page.waitForSelector(".me");
  const group = new URL(page.url()).searchParams.get("grupo");
  const frame = await page.evaluate(
    () =>
      document.createElement("canvas").toDataURL("image/jpeg").split(",")[1],
  );
  writeFileSync("phone/out/check.jpg", Buffer.from(frame, "base64"));
  peer = spawn(
    "java",
    [
      "-cp",
      process.env.CP,
      "app.vercel.orbitagrifo.mobile.Peer",
      group,
      endpoint.href,
      "phone/out/check.jpg",
      origin + "/",
    ],
    { stdio: "inherit" },
  );
  const finished = once(peer, "exit");
  await page.waitForSelector(".bubble", { timeout: 12000 });
  await page.locator(".compose input").fill("Resposta do PC");
  await page.locator(".compose input").press("Enter");
  await page.getByTitle("Ligar microfone").click();
  await page.getByTitle("Ligar câmera").click();
  await page.waitForFunction(
    () =>
      document.querySelector(".chair:last-child video")?.videoWidth > 0 &&
      window.checkAudio() &&
      document.querySelector('.sky-file img[alt="foto.jpg"]')?.naturalWidth > 0,
  );
  console.log("PC received Android 611 Hz, camera and decoded chat photo");
  await page.locator(".hero button").last().click();
  await page.getByText("Escolher tela ou janela").click();
  assert.equal((await finished)[0], 0);
} finally {
  peer?.kill();
  await b.close();
}
