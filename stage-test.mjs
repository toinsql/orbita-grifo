import { chromium } from "playwright";
import { io } from "socket.io-client";
import assert from "node:assert/strict";
const url = process.env.URL || "http://localhost:3000";
const b = await chromium.launch({
  executablePath: process.env.CHROMIUM||"/usr/bin/chromium",
  args: ["--use-fake-ui-for-media-stream","--no-sandbox"],
});
const clients = [];
try {
  const page = await b.newPage({ viewport: { width: 1440, height: 920 } });
  await page.goto(url+"/?grupo="+crypto.randomUUID());await page.locator(".lobby").getByText("Cine Club").click();
  await page.waitForSelector(".me");
  const group = new URL(page.url()).searchParams.get("grupo");
  for (let i = 1; i < 18; i++) {
    const s = io(url, {
      path: "/api/room",
      addTrailingSlash: false,
      transports: ["websocket"],
    });
    clients.push(s);
    s.on("connect", () => {
      s.emit("init", group, {
        avatar: i % 6,
        hat: i % 4,
        shirt: i % 6,
        name: "Amigo " + i,
      });
      s.emit("join", "cine");
    });
  }
  await page.waitForFunction(
    () => document.querySelectorAll(".taken").length === 18,
    null,
    { timeout: 12000 },
  );
  await page.locator(".scene").screenshot({ path: "test-output/fullcinema.png" });
  clients.splice(7).forEach((s) => s.disconnect());
  await page.waitForFunction(
    () => document.querySelectorAll(".taken").length === 8,
  );
  for (let i = 0; i < 10; i++) {
    await page.waitForTimeout(400);
    await page.locator(".lounge select").selectOption(String(i));
    await page.waitForTimeout(120);
    assert.equal(await page.locator(".chair").count(), i === 1 ? 18 : 8);
    await page
      .locator(".scene")
      .screenshot({ path: "test-output/room-" + i + ".png" });
  }
  console.log("All 10 scenes and 18 seats rendered");
} finally {
  clients.forEach((s) => s.disconnect());
  await b.close();
}
