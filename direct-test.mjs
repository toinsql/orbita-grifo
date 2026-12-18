import { _electron } from "playwright";
import assert from "node:assert/strict";
const b = await _electron.launch({
  executablePath: process.env.SKY_RUNTIME,
  args: [
    "tests/direct.cjs",
    "--no-sandbox",
    "--ozone-platform=headless",
    "--disable-gpu",
    "--use-fake-device-for-media-stream",
    "--use-fake-ui-for-media-stream",
  ],
});
try {
  await b.firstWindow();
  while (b.windows().length < 2) await b.waitForEvent("window");
  const [a, c] = b.windows(),
    connections = [];
  for (const p of [a, c]) {
    p.setDefaultTimeout(10000);
    await p.addInitScript(() => {
      window.RTCPeerConnection = class extends RTCPeerConnection {
        constructor(...args) {
          super(...args);
          window.testPC = this;
        }
      };
    });
    p.on("websocket", (s) => connections.push(s.url()));
    p.on("pageerror", (e) => console.log(e.message));
    await p.goto((process.env.URL || "http://localhost:3278") + "/?direta");
  }
  await a.getByText("Criar convite direto").evaluate((e) => e.click());
  await c
    .getByPlaceholder("Cole um convite direto")
    .fill(await a.locator("textarea[readonly]").inputValue());
  await c.getByText("Gerar resposta").evaluate((e) => e.click());
  await a
    .getByPlaceholder("Cole a resposta")
    .fill(await c.locator("textarea[readonly]").inputValue());
  await a.getByText("Conectar", { exact: true }).evaluate((e) => e.click());
  for (const page of [a, c])
    await page.waitForFunction(
      () =>
        testPC.connectionState === "connected" &&
        testPC.getTransceivers().length === 4 &&
        testPC
          .getTransceivers()
          .every((t) => t.currentDirection === "sendrecv"),
      null,
      { polling: 100 },
    );
  for (const page of [a, c])
    await page
      .getByText("Microfone", { exact: true })
      .evaluate((e) => e.click());
  await c.getByPlaceholder("Mensagem direta").fill("alo");
  await c.getByPlaceholder("Mensagem direta").press("Enter");
  await a.getByText("Amigo · alo").waitFor({ state: "attached" });
  for (const page of [a, c])
    await page.waitForFunction(
      () => document.querySelector("audio").currentTime > 0.4,
      null,
      { polling: 100 },
    );
  assert.deepEqual(connections, []);
  console.log("P2P audio and chat without signaling socket OK");
} finally {
  await b.close();
}
