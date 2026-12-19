import { readFileSync } from "node:fs";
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

  const edit = async (a) => {
    if (a === q) await a.getByTitle("Salas", { exact: true }).click();
    await a.locator(".space-nav .account button").first().click();
    await a.locator(".profile-editor").waitFor();
  };
  const save = async (a) =>
    a.getByRole("button", { name: "Salvar", exact: true }).click();
  await edit(q);
  const editor = q.locator(".profile-editor");
  await editor.getByLabel("Pronomes", { exact: false }).fill("ela/dela");
  await editor.getByLabel("Status personalizado").fill("No estúdio");
  await editor.getByTitle("Usar 🎧").click();
  await editor.getByLabel("Duração").selectOption("30");
  await editor.getByLabel("Quem vê o status").selectOption("friends");
  await editor.getByLabel("Quem vê o que ouço").selectOption("friends");
  assert.equal(await editor.locator(".orbit-note").count(), 0);
  await editor.getByRole("button", { name: "Amigo", exact: true }).click();
  await editor.getByText("🎧 No estúdio").waitFor();
  await editor.locator(".orbit-profile").scrollIntoViewIfNeeded();
  assert(
    await q
      .locator(".modal")
      .evaluate((el) => el.scrollWidth <= el.clientWidth),
  );
  await q.screenshot({ path: "test-output/profile390.png" });
  await save(q);
  const first = await q.evaluate(() => JSON.parse(localStorage.profile));
  assert(first.noteUntil > Date.now() + 1700000);
  await p.locator(".channel").getByText("geral", { exact: true }).click();
  await p.getByTitle("Desconectar voz").click();
  await p.locator(".voice-dock").waitFor({ state: "detached" });
  const other = p.locator(".member-list .directory-person").last();
  await other.click();
  const card = p.locator(".hub-modal .orbit-profile");
  await card.getByText(/ela\/dela/).waitFor();
  assert.equal(await card.locator(".orbit-note").count(), 0);
  if (await q.locator(".space-nav").isVisible())
    await q.locator(".shade").click({ position: { x: 370, y: 250 } });
  await edit(q);
  await editor.getByLabel("Quem vê o status").selectOption("server");
  await editor.getByLabel("Quem vê o que ouço").selectOption("server");
  await save(q);
  assert.equal(
    await q.evaluate(() => JSON.parse(localStorage.profile).noteUntil),
    first.noteUntil,
  );
  await card.getByText("🎧 No estúdio").waitFor();
  if (await q.locator(".space-nav").isVisible())
    await q.locator(".shade").click({ position: { x: 370, y: 250 } });
  await q.getByTitle("Bots de música e vídeo").click();
  await q.getByTitle("Bot de música").click();
  await q.locator(".sky-deck input[type=file]").setInputFiles({
    name: "arquivo-pessoal.mp3",
    mimeType: "audio/mpeg",
    buffer: Buffer.concat(
      Array(10).fill(readFileSync("public/sounds/sting.mp3")),
    ),
  });
  await card.getByText("Faixa local", { exact: true }).waitFor();
  await card.locator("progress").waitFor();
  assert(!(await card.textContent()).includes("arquivo-pessoal"));
  await p.screenshot({ path: "test-output/profile1366.png" });
  await card.getByText("Ouvir junto").click();
  await p.locator(".track-wave").waitFor();
  console.log(
    "Profile UI OK: mobile preview, visibility, expiry preserved and live profile",
  );
} finally {
  await b.close();
}
