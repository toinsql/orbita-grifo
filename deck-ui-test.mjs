import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM || "/usr/bin/chromium",
  args: ["--use-fake-ui-for-media-stream", "--no-sandbox"],
});
const url = process.env.URL || "http://localhost:3282";
try {
  const a = await browser.newPage({ viewport: { width: 1400, height: 860 } }),
    b = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const issues = [];
  for (const p of [a, b]) {
    p.setDefaultTimeout(9000);
    p.on("pageerror", (e) => issues.push(e.message));
    await p.route("https://www.youtube.com/iframe_api", (r) =>
      r.fulfill({
        contentType: "text/javascript",
        body: `window.YT={Player:class{constructor(id,opts){window.lastPlayer=this;this.id=opts.videoId;this.t=0;this.rate=1;setTimeout(()=>opts.events.onReady({target:this}),10)}getVideoData(){return {title:'Teste de vídeo'}}getDuration(){return 100}getAvailablePlaybackRates(){return [1,1.5,2]}getPlaybackRate(){return this.rate}setPlaybackRate(r){this.rate=r}playVideo(){}pauseVideo(){}seekTo(t){this.t=t}getCurrentTime(){return this.t}}};window.onYouTubeIframeAPIReady()`,
      }),
    );
    await p.goto(p === a ? url + "/?grupo=" + crypto.randomUUID() : a.url());
    await p.locator(".lobby").getByText("Call geral").click();
    await p.waitForSelector(".tiles");
  }
  await a.getByTitle("Bots de música e vídeo").click();
  await a.getByTitle("Bot de vídeo").click();
  await a.getByLabel("Controle inicial do vídeo").selectOption("me");
  await a
    .locator(".sky-deck textarea")
    .fill(
      "https://youtu.be/abcdefghijk\nhttps://youtube.com/live/fghijklmnop\nhttps://youtu.be/01234567890",
    );
  await a.getByText("Chamar bot de vídeo").click();
  await a.getByLabel("Velocidade").selectOption("1.5");
  await b.getByLabel("Velocidade").waitFor();
  assert(await b.getByTitle("Avançar 10 segundos").isDisabled());
  await a.getByLabel("Quem controla o vídeo").selectOption("all");
  await b.getByTitle("Avançar 10 segundos").click();
  await a.waitForFunction(
    () => document.querySelector(".scrub input").valueAsNumber >= 10,
  );
  const row = a.locator(".sky-deck .deck-row");
  await row.nth(2).waitFor();
  const third = await row.nth(2).locator("b").textContent();
  await a.getByTitle("Tocar a seguir").click();
  await row.nth(1).locator("b").filter({ hasText: third }).waitFor();
  await row.nth(1).dragTo(row.nth(2));
  await row.nth(2).locator("b").filter({ hasText: third }).waitFor();
  await row.nth(2).getByTitle("Remover da fila").click();
  await row.nth(2).waitFor({ state: "detached" });
  await a.screenshot({ path: "test-output/sky32web.png" });
  await b.screenshot({ path: "test-output/sky32mobile.png" });
  await b.getByTitle("Próxima", { exact: true }).click();
  await a.getByText("● AO VIVO").waitFor();
  await b.getByText("● AO VIVO").waitFor();
  assert.equal(await b.getByTitle("Avançar 10 segundos").count(), 0);
  await a.getByText("Adicionar", { exact: true }).click();
  await a.getByTitle("Bot de música").click();
  const box = a.locator("#music-links");
  await box.fill("https://open.spotify.com/track/1234567890123456789012");
  const add = a.getByRole("button", { name: "Buscar músicas", exact: true });
  await add.click();
  await a.getByRole("alert").filter({ hasText: "Spotify" }).waitFor();
  await a
    .locator(".sky-deck input[type=file]")
    .setInputFiles("public/sounds/sting.mp3");
  await box.waitFor({ state: "hidden" });
  await a.getByTitle("Próxima", { exact: true }).click();
  for (const p of [a, b]) {
    await p.locator(".bot-title").filter({ hasText: "Orbit Música" }).waitFor();
    await p.waitForFunction(
      () => document.querySelector(".track-wave audio")?.currentTime > 0,
    );
    assert.equal(
      await p.locator(".sky-deck iframe,.sky-deck video").count(),
      0,
    );
  }
  await b.getByTitle("Pausar para todos").click();
  await a.getByTitle("Tocar para todos").click();
  await b.getByTitle("Pausar para todos").waitFor();
  await b.screenshot({ path: "test-output/music32.png" });
  await a.getByTitle("Próxima", { exact: true }).click();
  await a.getByText("Adicionar", { exact: true }).click();
  await a.getByTitle("Bot de música").click();
  assert.deepEqual(issues, []);
  console.log("Video and synchronized MP3 playback without video UI OK");
} finally {
  await browser.close();
}
