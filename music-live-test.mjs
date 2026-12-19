import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM,
  args: ["--no-sandbox", "--autoplay-policy=no-user-gesture-required"],
});
try {
  const url = process.env.URL + "/?grupo=" + crypto.randomUUID();
  const pages = [];
  for (const width of [1366, 390]) {
    const p = await browser.newPage({ viewport: { width, height: 844 } });
    pages.push(p);
    p.setDefaultTimeout(80000);
    p.on("requestfailed", (r) =>
      console.log(
        new URL(r.url()).pathname.split("/").slice(0, 3).join("/"),
        r.failure().errorText,
      ),
    );
    p.on("pageerror", (e) => console.log(e.message));
    p.on("response", (r) => {
      if (/api\/(audio|song)\/|local\/music/.test(r.url()))
        console.log(width, r.status(), r.headers()["content-type"]);
    });
    await p.goto(
      width === 390 && process.env.PEER_URL
        ? url.replace(process.env.URL, process.env.PEER_URL)
        : url,
    );
    await p.locator(".lobby").getByText("Call geral").click();
    await p.waitForSelector(".tiles");
  }
  const [a, b] = pages;
  await a.getByTitle("Bots de música e vídeo").click();
  await a.getByTitle("Bot de música").click();
  const box = a.locator("#music-links");
  if (process.env.TEST_RETRY === "1") {
    const ids = [];
    await a.route("**/local/music", async (route) => {
      const { id } = route.request().postDataJSON();
      if (!id) return route.continue();
      ids.push(id);
      return route.fulfill({ status: ids.length === 3 ? 413 : 502 });
    });
    await box.fill("Carefree Kevin MacLeod");
    await a.getByText("Buscar músicas", { exact: true }).click();
    const choices = a.locator(".song-option button[title]");
    await choices.first().waitFor();
    const count = await choices.count();
    await choices.first().click();
    await a
      .locator(".sky-deck [role=alert]")
      .filter({ hasText: "Tente novamente" })
      .waitFor();
    assert.equal(ids.length, 2);
    assert.equal(ids[0], ids[1]);
    assert.equal(await choices.count(), count);
    await choices.first().click();
    await a
      .locator(".sky-deck [role=alert]")
      .filter({ hasText: "12 MB" })
      .waitFor();
    assert.equal(ids.length, 3);
    assert.equal(await choices.count(), count);
    await a.unroute("**/local/music");
    console.log(
      "Same ID retried once, no retry on size limit, results preserved",
    );
  }
  for (const q of [
    "Carefree Kevin MacLeod",
    "https://music.youtube.com/watch?v=sMcWOaJFuw0",
  ]) {
    await box.fill(q);
    await a.getByText("Buscar músicas", { exact: true }).click();
    await a
      .locator(".deck-row button[title],.sky-deck [role=alert]")
      .first()
      .waitFor();
    console.log(
      q,
      await a
        .locator(".sky-deck")
        .innerText()
        .then((t) => t.slice(0, 225)),
    );
    assert.ok(await a.locator(".deck-row button[title]").count());
    assert.match(await a.locator(".sky-deck").innerText(), /Carefree/i);
    if (q.startsWith("https:"))
      assert.equal(await a.locator(".deck-row").count(), 1);
    else
      await a
        .locator(".sky-deck")
        .screenshot({ path: "test-output/song-choices.png" });
    await a.waitForTimeout(950);
  }
  await a.getByLabel("Favoritar música", { exact: true }).first().click();
  await a.getByText("Favoritas", { exact: true }).click();
  await a
    .locator(".song-saved b")
    .filter({ hasText: /Carefree/i })
    .waitFor();
  await a.getByText("Favoritas", { exact: true }).click();
  await a.locator(".deck-row button[title]").first().click();
  for (const p of pages) {
    await p.waitForFunction(
      () => document.querySelector(".track-wave audio")?.currentTime > 0.5,
    );
    assert.ok(
      await p
        .locator(".track-wave audio")
        .evaluate((el) => el.duration > 200 && !el.muted),
    );
    assert.equal(
      await p.locator(".sky-deck iframe,.sky-deck video").count(),
      0,
    );
    console.log(
      await p
        .locator(".track-wave audio")
        .evaluate((el) => [el.currentTime, el.duration, el.muted]),
    );
  }
  await a.getByText("Adicionar", { exact: true }).click();
  await a.getByText("Recentes", { exact: true }).click();
  await a
    .locator(".song-saved b")
    .filter({ hasText: /Carefree/i })
    .waitFor();
  await a.getByTitle("Recolher fila").click();
  await b.getByTitle("Pausar para todos").click();
  await a.getByTitle("Tocar para todos").click();
  if (!process.env.FULL_TRACK) {
    await b.getByLabel("Posição da música").press("PageUp");
    await a.waitForFunction(
      () => document.querySelector(".track-wave audio")?.currentTime > 15,
    );
    await b.getByLabel("Posição da música").press("PageUp");
  }
  await a.waitForFunction(
    () => document.querySelector(".track-wave audio")?.currentTime > 30,
  );
  await b.screenshot({ path: "test-output/music-public.png" });
  if (process.env.FULL_TRACK) {
    for (const p of pages)
      await p.waitForFunction(
        () => document.querySelector(".track-wave audio")?.currentTime > 200,
        null,
        { timeout: 205000 },
      );
    console.log("Both passed 200s");
    for (const p of pages)
      await p
        .locator(".track-wave")
        .waitFor({ state: "detached", timeout: 20000 });
  }
  console.log("Shared audio only OK");
} finally {
  await browser.close();
}
