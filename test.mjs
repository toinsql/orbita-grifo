import { chromium } from "playwright";
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM || "/usr/bin/chromium",
  args: [
    "--no-sandbox",
    "--use-fake-device-for-media-stream",
    "--use-fake-ui-for-media-stream",
    "--auto-select-desktop-capture-source=Entire screen",
  ],
});
try {
  const a = await browser.newPage({ viewport: { width: 1366, height: 850 } }),
    b = await browser.newPage({ viewport: { width: 390, height: 844 } });
  for (let p of [a, b]) {
    p.setDefaultTimeout(14000);
    await p.route("https://www.youtube.com/iframe_api", (route) =>
      route.fulfill({
        contentType: "application/javascript",
        body: `
    window.YT={Player:class {
    constructor(node,opts){window.testPlayer=this;this.state=2;this.pos=0;this.opts=opts;setTimeout(opts.events.onReady,5)}
    getVideoData(){return {}}
    getPlayerState(){return this.state}
    getCurrentTime(){return this.pos}
    playVideo(){this.state=1}
    pauseVideo(){this.state=2}
    seekTo(t){this.pos=t}
    destroy(){}
    }}
    window.onYouTubeIframeAPIReady()
    `,
      }),
    );
    p.on("pageerror", (e) => console.log("ERROR", e));
    p.on("console", (m) => {
      if (m.type() === "error") console.log(m.text());
    });
  }
  await a.goto(
    (process.env.URL || "http://localhost:3000") +
      "/?grupo=" +
      crypto.randomUUID(),
  );
  await a.locator(".lobby").getByText("Cine Club").click();
  await a.waitForSelector(".me");
  await a.waitForTimeout(400);
  await b.goto(a.url());
  await b.locator(".lobby").getByText("Cine Club").click();
  await b.waitForSelector(".me");
  await b.waitForTimeout(300);
  await b.locator(".chair").last().click();
  await a.locator(".compose input").fill("Oi gente!");
  await a.locator(".compose input").press("Enter");
  await b.waitForSelector(".bubble");
  await a.locator(".compose input").fill("**Encontro** ||surpresa||");
  await a.locator(".compose input").press("Enter");
  await a
    .locator(".chat .day-line")
    .filter({ hasText: "Hoje" })
    .first()
    .waitFor();
  await a.locator(".message.follow-up .body-text strong").waitFor();
  await a.locator(".message.follow-up .spoiler").click();
  await a.locator(".message.follow-up .spoiler.revealed").waitFor();
  await a.getByTitle("Ligar microfone").click();
  await a.getByTitle("Ligar câmera").click();
  await b.waitForFunction(
    () => document.querySelector("video")?.videoWidth > 0,
  );
  await b.waitForFunction(
    () => document.querySelector("audio")?.currentTime > 0,
  );
  console.log(
    "video ok",
    await b
      .locator("audio")
      .evaluateAll((els) =>
        els.map((el) => [el.currentTime, el.srcObject?.getTracks()[0].muted]),
      ),
  );
  await a.locator(".controls button").nth(2).click();
  await a.locator(".quality button").first().click();
  await a.getByText("Escolher tela ou janela").click();
  await b.waitForFunction(
    () => document.querySelector(".screen video")?.videoWidth > 0,
  );
  await a.locator(".presenting").waitFor();
  if (await a.locator(".screen video").count()) throw Error("Recursive preview");
  console.log("screen ok");
  await b.getByTitle("Chat da sala").click();
  const input = a.locator(".chat input[type=file]");
  await input.setInputFiles({
    name: "foto.png",
    mimeType: "image/png",
    buffer: await a.screenshot(),
  });
  await a.locator(".call-clip img").waitFor();
  await a.locator(".compose input").press("Enter");
  await b.waitForFunction(
    () => document.querySelector(".chat .sky-file img")?.naturalWidth > 0,
  );
  const clip = await a.evaluate(async () => {
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    const stream = canvas.captureStream(20),
      recorder = new MediaRecorder(stream, { mimeType: "video/webm" });
    const result = new Promise(
      (resolve) =>
        (recorder.ondataavailable = async (e) =>
          resolve(Array.from(new Uint8Array(await e.data.arrayBuffer())))),
    );
    recorder.start();
    for (let i = 0; i < 10; i++) {
      ctx.fillRect(i * 10, 0, 10, 50);
      await new Promise((r) => setTimeout(r, 60));
    }
    recorder.stop();
    return result;
  });
  await input.setInputFiles({
    name: "video.webm",
    mimeType: "video/webm",
    buffer: Buffer.from(clip),
  });
  await a.locator(".call-clip video").waitFor();
  await a.locator(".compose input").press("Enter");
  await b.locator(".chat .sky-file video").evaluate((el) => el.play());
  await b.waitForFunction(
    () => document.querySelector(".chat .sky-file video")?.currentTime > 0,
  );
  await b.getByTitle("Gravar mensagem de voz").click();
  await b.getByTitle("Descartar gravação").click();
  await b.locator(".voice-note").waitFor({ state: "detached" });
  if (await b.locator(".call-clip audio").count())
    throw Error("Discard left a voice note");
  await b.getByTitle("Gravar mensagem de voz").click();
  await b.getByTitle("Parar gravação").waitFor();
  await b.waitForTimeout(1400);
  await b.getByTitle("Parar gravação").click();
  await b.locator(".call-clip audio").evaluate((el) => el.play());
  if (await a.locator(".chat .sky-file audio").count())
    throw Error("Sent without confirmation");
  await b.locator(".compose input").fill("Mensagem de voz");
  await b.locator(".compose input").press("Enter");
  await a.locator(".chat .sky-file audio").evaluate((el) => el.play());
  await a.waitForFunction(
    () => document.querySelector(".chat .sky-file audio")?.currentTime > 0,
  );
  console.log("Voice note cancellation, preview and shared playback OK");
  await b.getByTitle("Fechar chat").click();
  console.log("call chat image and video ok");
  await a.getByTitle("Sair da chamada").click();
  await b.waitForSelector(".hero");
  console.log("leave ok");
  await a.getByText("Cine Club").last().click();
  await a.waitForSelector(".me");
  await a.getByText("YouTube").click();
  await a.locator(".modal input").fill("https://youtu.be/aqz-KE-bpKQ");
  await a.locator(".primary").click();
  await b.waitForFunction(
    () =>
      window.testPlayer?.opts.videoId === "aqz-KE-bpKQ" &&
      window.testPlayer.state === 1,
  );
  await a.waitForTimeout(1200);
  await a.evaluate(() => {
    window.testPlayer.pos = 32;
    window.testPlayer.opts.events.onStateChange({ data: 2 });
  });
  await b.waitForFunction(
    () => window.testPlayer.state === 2 && window.testPlayer.pos === 32,
  );
  console.log("mock player synchronization ok");
  await a.getByTitle("Criar sala").click();
  await a.locator(".modal input").first().fill("Amigos");
  await a.locator(".themes button").nth(1).click();
  await a.locator(".primary").click();
  await a.waitForSelector(".scene.theme1");
  console.log("create ok");
} finally {
  await browser.close();
}
