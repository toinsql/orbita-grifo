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
    p.setDefaultTimeout(35000);
    p.on("pageerror", (e) => console.log(e.message));
    p.on("response", (r) => {
      if (r.url().includes("/api/song/"))
        console.log(width, r.status(), r.headers()["content-type"]);
    });
    await p.goto(url);
    await p.locator(".lobby").getByText("Call geral").click();
    await p.waitForSelector(".tiles");
  }
  const [a, b] = pages;
  await a.getByTitle("Bots de música e vídeo").click();
  await a.getByTitle("Bot de música").click();
  const box = a.locator("#music-links");
  for (const q of [
    "Big Buck Bunny Blender",
    "https://music.youtube.com/watch?v=aqz-KE-bpKQ",
  ]) {
    await box.fill(q);
    await a.getByText("Buscar músicas", { exact: true }).click();
    await a
      .locator(".deck-row button,.sky-deck [role=alert]")
      .first()
      .waitFor();
    console.log(
      q,
      await a
        .locator(".sky-deck")
        .innerText()
        .then((t) => t.slice(0, 225)),
    );
    assert.ok(await a.locator(".deck-row button").count());
    await a.waitForTimeout(950);
  }
  await a.locator(".deck-row button").first().click();
  for (const p of pages) {
    await p.waitForFunction(
      () => document.querySelector(".track-wave audio")?.currentTime > 0.5,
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
  await b.getByTitle("Pausar para todos").click();
  await a.getByTitle("Tocar para todos").click();
  await b.getByLabel("Posição da música").press("PageUp");
  await a.waitForFunction(
    () => document.querySelector(".track-wave audio")?.currentTime > 30,
  );
  await b.screenshot({ path: "test-output/music-public.png" });
  console.log("Shared audio only OK");
} finally {
  await browser.close();
}
