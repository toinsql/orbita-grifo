import { chromium } from "playwright";
import assert from "node:assert/strict";
let b = await chromium.launch({
  executablePath: "/usr/bin/chromium",
  args: [
    "--no-sandbox",
    "--use-fake-device-for-media-stream",
    "--use-fake-ui-for-media-stream",
  ],
});
try {
  let p = await b.newPage({ viewport: { width: 1366, height: 850 } }),
    q = await b.newPage({ viewport: { width: 390, height: 840 } });
  for (let a of [p, q]) {
    a.setDefaultTimeout(6000);
    a.on("pageerror", (e) => console.log("ERROR", e));
    await a.goto(
      a === p ? process.env.URL || "http://localhost:3201" : p.url(),
    );
    await a.waitForSelector(".me");
  }
  await p.waitForTimeout(600);
  await p.screenshot({ path: "/tmp/main.png" });
  await q.screenshot({ path: "/tmp/tiny.png" });
  await p.getByTitle("Hotel", { exact: true }).click();
  await q.waitForSelector(".iso");
  await p.keyboard.press("w");
  await p.waitForTimeout(200);
  await p.locator("select[aria-label=Decorar]").selectOption("1");
  await p.locator(".iso button").nth(3).click();
  await q.getByText("🪴").waitFor();
  await p.screenshot({ path: "/tmp/hotel.png" });
  await p.getByTitle("Mensagem privada").click();
  await p.getByPlaceholder("Mensagem particular").fill("pizza");
  await p.getByPlaceholder("Mensagem particular").press("Enter");
  await q.getByTitle("Mensagem privada").click();
  await q.locator(".dm-log").getByText("pizza").waitFor();
  await p.locator(".close-fly").click();
  await p.getByTitle("Call", { exact: true }).click();
  await q.waitForSelector(".tiles");
  assert.equal(await q.locator(".tiles button").count(), 2);
  await p.locator(".count").click();
  await p.locator("input[type=range]").first().fill("150");
  await p.getByText(/150%/).waitFor();
  console.log("hotel, DM, call, volume ok");
} finally {
  await b.close();
}
