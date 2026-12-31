import { chromium } from "playwright";
import { createHash } from "node:crypto";

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM||"/usr/bin/chromium",
  args: ["--use-fake-ui-for-media-stream","--no-sandbox"],
});
const url = process.env.URL || "http://localhost:3098";
try {
  const phone = await browser.newPage({
    userAgent: "Android Chrome",
    viewport: { width: 390, height: 844 },
  });
  await phone.addInitScript(() =>
    Object.defineProperty(navigator.mediaDevices, "getDisplayMedia", {
      value: undefined,
    }),
  );
  await phone.goto(url+"/?grupo="+crypto.randomUUID());await phone.locator(".lobby").getByText("Cine Club").click();
  const viewer = await browser.newPage();
  await viewer.goto(phone.url());
  await viewer.locator(".lobby").getByText("Cine Club").click();
  await viewer.waitForSelector(".me");
  await phone.locator(".hero button").last().click();
  const apk = await phone.evaluate(async () =>
    Array.from(
      new Uint8Array(
        await crypto.subtle.digest(
          "SHA-256",
          await (await fetch("/orbita.apk")).arrayBuffer(),
        ),
      ),
    ),
  );
  assert.deepEqual(
    Buffer.from(apk),
    createHash("sha256").update(readFileSync("public/orbita.apk")).digest(),
  );
  await phone.getByText("2. Gerar código").click();
  await phone.waitForSelector(".modal input");
  const code = (await phone.locator(".modal input").inputValue()).split("/")[1];
  await phone.evaluate(async (code) => {
    function start(name) {
      return new Promise((resolve, reject) => {
        const ws = new WebSocket(
          location.origin.replace("http", "ws") +
            "/api/room?EIO=4&transport=websocket",
        );
        window[name] = ws;
        ws.onmessage = ({ data }) => {
          if (data.startsWith("0")) ws.send("40");
          else if (data.startsWith("40"))
            ws.send("42" + JSON.stringify(["castJoin", code]));
          else if (data === "2") ws.send("3");
          else if (data.startsWith('42["castReady"')) resolve("ready");
          else if (data.startsWith('42["castStop"')) {
            window[name + "Stopped"] = true;
            resolve("stop");
          }
        };
        setTimeout(() => reject(Error("WebSocket timeout")), 10000);
      });
    }
    if (
      (await start("first")) !== "ready" ||
      (await start("second")) !== "stop"
    )
      throw Error("pairing error");
    const frame = document
      .querySelector("canvas")
      .toDataURL("image/jpeg")
      .split(",")[1];
    window.first.send("42" + JSON.stringify(["castFrame", frame]));
  }, code);
  await phone.locator(".presenting").waitFor();
  assert.equal(await phone.locator(".phoneScreen").count(), 0);
  await viewer.waitForFunction(
    () => document.querySelector(".phoneScreen")?.naturalWidth > 0,
  );

  await phone.getByTitle("Encerrar transmissão").click();
  await phone.waitForFunction(() => window.firstStopped);
  await phone.waitForSelector(".hero");
  console.log("APK, pairing, reuse rejection, JPEG display and stop OK");
} finally {
  await browser.close();
}
