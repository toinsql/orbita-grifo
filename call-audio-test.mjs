import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM,
  args: [
    "--no-sandbox",
    "--use-fake-device-for-media-stream",
    "--use-fake-ui-for-media-stream",
  ],
});
try {
  const host = await browser.newPage({
    viewport: { width: 1366, height: 850 },
  });
  const guest = await browser.newPage({
    viewport: { width: 390, height: 844 },
  });
  const errors = [];
  const group = crypto.randomUUID();
  for (const page of [host, guest]) {
    page.setDefaultTimeout(30000);
    page.on("pageerror", (e) => errors.push(e.message));
    await page.addInitScript(() => {
      window.connections = [];
      const Peer = window.RTCPeerConnection;
      window.RTCPeerConnection = class extends Peer {
        constructor(...args) {
          super(...args);
          window.connections.push(this);
        }
      };
      const capture = navigator.mediaDevices.getUserMedia.bind(
        navigator.mediaDevices,
      );
      const context = (window.testContext = new AudioContext({
        sampleRate: 48000,
      }));
      async function tone(frequency) {
        await context.resume();
        const osc = context.createOscillator(),
          out = context.createMediaStreamDestination(),
          gain = context.createGain();
        osc.frequency.value = frequency;
        gain.gain.value = 0.12;
        osc.connect(gain).connect(out);
        osc.start();
        return out.stream;
      }
      navigator.mediaDevices.getUserMedia = async (options) =>
        options.audio && !options.video ? tone(440) : capture(options);
      navigator.mediaDevices.getDisplayMedia = async (options) => {
        window.shareOptions = options;
        const stream = await capture({ video: true });
        if (options.audio)
          stream.addTrack((await tone(880)).getAudioTracks()[0]);
        return stream;
      };
      document.addEventListener("click", () => context.resume());
      const analysers = new WeakMap();
      window.sounds = () =>
        [...document.querySelectorAll("audio")]
          .filter((a) => a.srcObject && !a.muted && !a.paused && a.volume > 0)
          .map((el) => {
            const stream = el.srcObject;
            if (!analysers.has(stream)) {
              const meter = context.createAnalyser(),
                source = context.createMediaStreamSource(stream);
              meter.fftSize = 4096;
              meter.smoothingTimeConstant = 0;
              source.connect(meter);
              analysers.set(stream, { meter, source });
            }
            const { meter } = analysers.get(stream);
            const bins = new Float32Array(meter.frequencyBinCount);
            meter.getFloatFrequencyData(bins);
            const peak = Math.max(...bins);
            return peak > -55
              ? Math.round(
                  (bins.indexOf(peak) * context.sampleRate) / meter.fftSize,
                )
              : 0;
          });
    });
    await page.goto(process.env.URL + "/?grupo=" + group);
    await page.locator(".lobby").getByText("Cine Club").click();
    await page.waitForSelector(".me");
  }
  await host.getByTitle("Ligar microfone").click();
  await guest.waitForFunction(() =>
    window.sounds().some((f) => Math.abs(440 - f) < 20),
  );
  await host.locator(".controls button").nth(2).click();
  await host.locator(".quality button").first().click();
  await host.getByText("Escolher tela ou janela").click();
  const options = await host.evaluate(() => window.shareOptions);
  assert.equal(options.selfBrowserSurface, "exclude");
  assert.equal(options.systemAudio, "exclude");
  assert.equal(options.audio.restrictOwnAudio, true);
  assert.equal(options.video.width.max, 1280);
  assert.equal(options.video.frameRate.max, 30);
  await guest.waitForFunction(() =>
    [440, 880].every((hz) =>
      window.sounds().some((f) => Math.abs(hz - f) < 20),
    ),
  );
  await host.waitForFunction(() =>
    window.connections.some((pc) => pc.getSenders().some((sender) =>
      sender.track?.kind === "video" &&
      sender.getParameters().encodings.some((encoding) =>
        encoding.maxBitrate === 4000000 && encoding.maxFramerate === 30),
    )),
  );
  const info = await guest.evaluate(async () => {
    const peer = window.connections.find(
      (p) => p.connectionState === "connected",
    );
    if (!peer) return [];
    const rows = await peer.getStats();
    return [...rows.values()]
      .filter(
        (s) =>
          s.type === "inbound-rtp" &&
          s.kind === "audio" &&
          s.totalSamplesReceived > 0,
      )
      .map((s) => [
        rows.get(s.codecId)?.mimeType,
        rows.get(s.codecId)?.clockRate,
        s.packetsReceived,
        s.packetsLost,
      ]);
  });
  console.log(
    "Received frequencies",
    await guest.evaluate(() => window.sounds()),
    "RTP",
    info,
  );
  assert.equal(info.length, 2);
  assert.ok(
    info.every(
      ([codec, rate, count]) =>
        codec.toLowerCase() === "audio/opus" && rate === 48000 && count > 0,
    ),
  );
  await host.getByTitle("Desligar microfone").click();
  await guest.waitForFunction(
    () =>
      window.sounds().length === 1 && Math.abs(window.sounds()[0] - 880) < 20,
  );
  await host.getByTitle("Ligar microfone").click();
  await guest.waitForFunction(() =>
    [440, 880].every((hz) =>
      window.sounds().some((f) => Math.abs(hz - f) < 20),
    ),
  );
  await host.locator(".controls button").nth(2).click();
  await guest.waitForFunction(
    () =>
      window.sounds().length === 1 && Math.abs(window.sounds()[0] - 440) < 20,
  );
  await host.getByTitle("Sair da chamada").click();
  await guest.waitForFunction(() => !window.sounds().length);
  assert.deepEqual(errors, []);
  console.log(
    "Mic, screen sound, independent mute, restart and disconnect verified",
  );
} finally {
  await browser.close();
}
