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
  const board = (a) => a.locator(".board");
  const click = (a, name) => board(a).getByText(name, { exact: true }).click();
  for (const a of [p, q]) {
    await a.getByTitle("Resenha", { exact: true }).first().click();
    await board(a).waitFor();
    await a.screenshot({
      path: "test-output/board" + a.viewportSize().width + ".png",
    });
    assert(await board(a).evaluate((el) => el.scrollWidth <= el.clientWidth));
  }
  const clips = JSON.parse(readFileSync("sounds.json", "utf8"));
  await p.evaluate(async (clips) => {
    const ctx = new AudioContext();
    for (const { id } of clips) {
      const response = await fetch("/sounds/" + id + ".mp3");
      const audio = await ctx.decodeAudioData(await response.arrayBuffer());
      if (
        audio.duration > 6 ||
        !audio.getChannelData(0).some((v) => Math.abs(v) > 0.01)
      )
        throw Error(id);
    }
    await ctx.close();
  }, clips);
  await board(p).getByLabel("Buscar som").fill("explosao");
  assert.equal(await board(p).locator(".boardRow").count(), 1);
  await board(p).getByLabel("Buscar som").fill("");
  await board(p).getByTitle("Ouvir prévia de Aplausos").click();
  await board(p).locator(".lucide-square").waitFor();
  await click(p, "Gerenciar");
  assert.equal(await board(q).getByText("Gerenciar").count(), 0);
  const file = board(p).locator('input[type="file"]');
  assert(!(await file.isVisible()));
  await board(p).screenshot({ path: "test-output/board-upload.png" });
  await file.setInputFiles("public/sounds/roll.mp3");
  await board(p).getByLabel("Nome do som").fill("Tambor");
  await click(p, "Adicionar");
  await board(q).getByTitle("Favoritar Tambor").click();
  await click(p, "Sons");
  const pause = (a) => board(a).locator(".lucide-square");
  await board(p).getByTitle("Ouvir prévia de Tambor").click();
  await pause(p).waitFor();
  await p.waitForTimeout(250);
  assert.equal(await pause(q).count(), 0);
  await board(p).getByTitle("Tocar na sala · Tambor").click();
  await pause(q).waitFor();
  await board(p).getByTitle("Tocar na sala · Aplausos").click();
  await board(p)
    .getByText(/Aguarde/)
    .waitFor();
  await click(q, "Preferências");
  await board(q).getByLabel("Silenciar sons de outras pessoas").check();
  await click(q, "Sons");
  await board(q).getByLabel("Categoria").selectOption("Favoritos");
  assert.equal(await board(q).locator(".boardRow").count(), 1);
  await board(p).getByLabel("Volume da Resenha").press("ArrowRight");
  assert.equal(await p.evaluate(() => localStorage.boardVolume), "46");
  await click(p, "Preferências");
  await board(p).getByLabel("Atalho de Tambor").selectOption("Digit3");
  await click(p, "Sons");
  await p.waitForTimeout(3200);
  await p.keyboard.press("Alt+Shift+Digit3");
  await pause(p).waitFor();
  await p.waitForTimeout(300);
  assert.equal(await pause(q).count(), 0);
  await click(p, "Gerenciar");
  await board(p).getByTitle("Remover Tambor").click();
  await board(q).getByTitle("Favoritar Tambor").waitFor({ state: "detached" });
  await p.keyboard.press("Escape");
  await board(p).waitFor({ state: "detached" });
  console.log("Resenha OK");
} finally {
  await b.close();
}
