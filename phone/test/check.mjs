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
      document.querySelector("audio")?.currentTime > 0,
  );
  console.log("PC received Android audio and camera");
  await page.locator(".hero button").last().click();
  assert.equal((await finished)[0], 0);
} finally {
  peer?.kill();
  await b.close();
}
