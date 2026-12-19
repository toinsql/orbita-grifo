import { chromium } from "playwright";
import assert from "node:assert/strict";
let b = await chromium.launch({
  executablePath: process.env.CHROMIUM || "/usr/bin/chromium",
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
      a === p
        ? (process.env.URL || "http://localhost:3201") +
            "/?grupo=" +
            crypto.randomUUID()
        : p.url(),
    );
    await a.locator(".lobby").getByText("Cine Club").click();
    await a.waitForSelector(".me");
  }
  await p.waitForTimeout(600);
  await p.screenshot({ path: "test-output/main.png" });
  await q.screenshot({ path: "test-output/tiny.png" });
  await p.getByTitle("Orbit Hotel").click();
  await p.waitForSelector(".iso .walker");
  assert.equal(await q.locator(".chair").count(), 18);
  await q.getByTitle("Salas", { exact: true }).click();
  await q.getByTitle("Orbit Hotel").click();
  await q.waitForSelector(".iso .walker");
  await q.locator(".visit .lounge > button[title=Resenha] svg").waitFor();
  await p.keyboard.press("w");
  await p.waitForTimeout(450);
  await p.screenshot({ path: "test-output/hotel.png" });
  await q.screenshot({ path: "test-output/hotelmobile.png" });
  await p.locator(".channel").getByText("geral", { exact: true }).click();
  await p.getByPlaceholder("Mensagem em geral").fill("Que tal um filme?");
  await p.getByPlaceholder("Mensagem em geral").press("Enter");
  await p.locator(".post").waitFor();
  await p.getByPlaceholder("Mensagem em geral").fill("Mais tarde?");
  await p.getByPlaceholder("Mensagem em geral").press("Enter");
  await p.locator(".post.follow-up").getByText("Mais tarde?").waitFor();
  assert.equal(await p.locator(".day-line:visible").count(), 1);
  await p.screenshot({ path: "test-output/hub.png" });
  await p.locator(".member-list button").last().click();
  await p.getByText("Mensagem direta", { exact: true }).click();
  await p.locator(".hub-content header .lucide-at-sign").waitFor();
  await p.locator(".composer input:not([hidden])").fill("pizza");
  await p.locator(".composer input:not([hidden])").press("Enter");
  await q.locator(".visit header button").last().click();
  await q.getByTitle("Salas", { exact: true }).click();
  await q.getByTitle("Mensagens diretas", { exact: true }).first().click();
  await q.locator(".channel .hub-avatar").first().click();
  await q.locator(".post").getByText("pizza").waitFor();
  await p.getByText("Voltar ao grupo").click();
  await p.getByTitle("Call geral").click();
  await p.waitForSelector(".tiles");
  assert.equal(await p.locator(".tiles button").count(), 1);
  console.log("separate hotel, channels, mobile DM, call ok");
} finally {
  await b.close();
}
