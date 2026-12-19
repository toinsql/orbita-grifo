import { spawn } from "node:child_process";
import { once } from "node:events";
import { createHash, randomBytes } from "node:crypto";
import { _electron as electron } from "playwright";
import assert from "node:assert/strict";
import path from "node:path";
import { tmpdir } from "node:os";
import { readFileSync, mkdtempSync } from "node:fs";
const dir = process.env.SKY_PACKAGE;
const session = randomBytes(16).toString("hex");
const server = spawn(path.join(dir, "Orbita.exe"), ["--test-server"], {
  env: { ...process.env, SKY_TEST_SESSION: session },
  windowsHide: true,
});
let app, client, keepAlive, peerBrowser;
const live = process.argv.includes("--public");
const music = process.argv.includes("--music");
let group,
  uri = "concordsky://call/abcdefghijklmnop";

try {
  const url = new URL((await once(server.stdout, "data"))[0].toString().trim());
  // Slow CI hosts may need longer to launch Electron than the headless
  // test server's idle deadline. The real launcher tracks its UI process.
  keepAlive = setInterval(
    () =>
      fetch(new URL("/alive", url), {
        method: "POST",
        headers: { origin: url.origin, "x-orbita-session": session },
        signal: AbortSignal.timeout(4000),
      }).catch(() => {}),
    15000,
  );
  const env = {
    ...process.env,
    ORBITA_PORT: url.port,
    ORBITA_SESSION: session,
  };
  const executablePath = path.join(dir, "runtime", "OrbitaUI.exe");
  const args = [
    "--user-data-dir=" + mkdtempSync(path.join(tmpdir(), "sky-check-")),
    "--disable-gpu",
  ];
  app = await electron.launch({
    executablePath,
    env,
    args: [...args, "concordsky://invite/1234567890abcdef"],
    timeout: 210000,
  });
  app.on("console", (msg) => {
    if (msg.text().startsWith("Public music request failed"))
      console.log(msg.text());
  });
  const page = await app.firstWindow();
  await page.locator(".sky-mask").waitFor({ timeout: 45000 });
  await page.getByText("Cancelar", { exact: true }).click();
  await page.waitForSelector(".sky-hero");
  assert.equal(await app.evaluate(({ app }) => app.getName()), "Orbit");
  const sounds = JSON.parse(readFileSync("sounds.json", "utf8"));
  const pack = JSON.parse(readFileSync("sky-pack.json", "utf8"));
  const files = [
    "/sky-emoji.webp",
    "/emojibase-license.txt",
    "/twemoji-license.txt",
    "/gifenc-license.txt",
    "/sounds/credits.txt",
    ...sounds.map((s) => "/sounds/" + s.id + ".mp3"),
    ...pack.map((p) => p.data),
  ];
  const served = await page.evaluate(async (paths) => {
    const results = [];
    for (const file of paths) {
      const response = await fetch(file);
      if (!response.ok) throw Error(file + " " + response.status);
      const digest = await crypto.subtle.digest(
        "SHA-256",
        await response.arrayBuffer(),
      );
      results.push([
        file,
        response.headers.get("content-type"),
        Array.from(new Uint8Array(digest), (x) =>
          x.toString(16).padStart(2, "0"),
        ).join(""),
      ]);
    }
    return results;
  }, files);
  for (const [file, mime, hash] of served) {
    const type = {
      gif: "image/gif",
      png: "image/png",
      webp: "image/webp",
      mp3: "audio/mpeg",
      txt: "text/plain",
    }[file.split(".").at(-1)];
    assert.equal(mime.split(";")[0], type, file);
    assert.equal(
      hash,
      createHash("sha256")
        .update(readFileSync("public" + file))
        .digest("hex"),
      file,
    );
  }
  await page.evaluate(() => {
    const a = document.createElement("a");
    a.href = "/sounds/credits.txt";
    a.target = "_blank";
    document.body.append(a);
    a.click();
    a.remove();
  });
  const credits = page.getByRole("dialog", { name: "Créditos e licenças" });
  await credits.getByText(/Kenney/).waitFor({ timeout: 5000 });
  await credits.getByText("Fechar", { exact: true }).click();
  await credits.waitFor({ state: "detached" });
  console.log("Desktop assets verified", served.length);
  if (live) {
    const { io } = await import("socket.io-client");
    client = io("https://orbita-grifo.onrender.com", {
      path: "/api/room",
      addTrailingSlash: false,
      transports: ["websocket"],
    });
    group = crypto.randomUUID();
    client.emit("init", group, {
      name: "Verificação desktop",
      identity: crypto.randomUUID(),
    });
    await once(client, "community", { signal: AbortSignal.timeout(60000) });
    const link = await client.timeout(15000).emitWithAck("links:create", {
      kind: "call",
      room: music ? "chill" : "cine",
      uses: 1,
      mins: 15,
    });
    assert(link.path);
    uri = "concordsky:/" + link.path;
    await app.evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows()[0].minimize(),
    );
    // Background throttling is disabled for calls. Electron can report
    // document.visibilityState as visible even for a minimized window.
    assert(
      await app.evaluate(({ BrowserWindow }) =>
        BrowserWindow.getAllWindows()[0].isMinimized(),
      ),
    );
  }
  const second = spawn(executablePath, [...args, uri], {
    env,
    windowsHide: true,
  });
  assert.equal((await once(second, "exit"))[0], 0);
  await page.locator(".sky-mask").waitFor({ timeout: 10000 });
  assert.equal(app.windows().length, 1);
  if (live) {
    await page
      .getByRole("heading", { name: music ? "Call geral" : "Cine Club" })
      .waitFor({ timeout: 45000 });
    assert(
      await app.evaluate(({ BrowserWindow }) => {
        const w = BrowserWindow.getAllWindows()[0];
        return w.isVisible() && !w.isMinimized();
      }),
    );
    await page.getByRole("button", { name: "Aceitar convite" }).click();
    await page.waitForSelector(".hang", { timeout: 45000 });
    assert.equal(new URL(page.url()).searchParams.get("grupo"), group);
    for (const label of ["Ligar microfone", "Ligar câmera"])
      await page
        .getByTitle(label, { exact: true })
        .first()
        .waitFor({ state: "attached" });
    assert.equal(await page.locator("video").count(), 0);
    if (music) {
      page.setDefaultTimeout(80000);
      let listener;
      if (process.argv.includes("--peer")) {
        const { chromium } = await import("playwright");
        peerBrowser = await chromium.launch({
          executablePath: process.env.CHROMIUM,
        });
        listener = await peerBrowser.newPage({
          viewport: { width: 390, height: 844 },
        });
        await listener.goto(
          "https://orbita-grifo.onrender.com/?grupo=" + group,
        );
        await listener.locator(".lobby").getByText("Call geral").click();
        await listener.waitForSelector(".tiles");
        await listener.evaluate(() => {
          const ctx = new AudioContext();
          navigator.mediaDevices.getUserMedia = async () => {
            await ctx.resume();
            const signal = ctx.createOscillator(),
              dest = ctx.createMediaStreamDestination();
            const gain = ctx.createGain();
            gain.gain.value = 0.05;
            signal.connect(gain).connect(dest);
            signal.start();
            return dest.stream;
          };
        });
        await listener.getByTitle("Ligar microfone").click();
        await page.waitForFunction(() => {
          const input = [...document.querySelectorAll("audio")].find(
            (a) => a.srcObject && !a.paused && !a.muted,
          );
          if (!input) return false;
          if (!window.meter) {
            const ctx = new AudioContext();
            window.meter = ctx.createAnalyser();
            ctx.createMediaStreamSource(input.srcObject).connect(window.meter);
          }
          const bins = new Float32Array(window.meter.frequencyBinCount);
          window.meter.getFloatFrequencyData(bins);
          const peak = Math.max(...bins);
          return (
            peak > -55 &&
            Math.abs(
              (bins.indexOf(peak) * window.meter.context.sampleRate) /
                window.meter.fftSize -
                440,
            ) < 20
          );
        });
        console.log("Desktop received web microphone tone");
        await listener.getByTitle("Desligar microfone").click();
      }
      await page.getByTitle("Bots de música e vídeo").click();
      await page.getByTitle("Bot de música").click();
      await page.locator(".local-media-help").waitFor();
      const byName = process.argv.includes("--by-name");
      await page
        .locator("#music-links")
        .fill(
          byName
            ? "Carefree Kevin MacLeod"
            : "https://music.youtube.com/watch?v=sMcWOaJFuw0",
        );
      await page.getByText("Buscar músicas", { exact: true }).click();
      // Search results can include hour-long loops or covers of the same song.
      const song = byName
        ? page.locator(
            '.song-option:has(img[src*="/sMcWOaJFuw0/"]) button[title]',
          )
        : page.locator(".song-option button[title]");
      await page
        .locator(".song-option button[title],.sky-deck [role=alert]")
        .first()
        .waitFor();
      console.log((await page.locator(".sky-deck").innerText()).slice(0, 340));
      assert.equal(await song.count(), 1);
      assert.match(await song.getAttribute("title"), /Carefree/);
      await song.click();
      await page.waitForFunction(
        () =>
          document.querySelector(".track-wave audio")?.currentTime > 1 ||
          document.querySelector(".sky-deck [role=alert]"),
      );
      assert.equal(
        await page.locator(".sky-deck iframe,.sky-deck video").count(),
        0,
      );
      const track = page.locator(".track-wave audio");
      assert.ok(
        await track.count(),
        await page.locator(".sky-deck").innerText(),
      );
      assert.ok(await track.evaluate((a) => a.duration > 200 && !a.muted));
      if (listener) {
        await listener.waitForFunction(() =>
          [...document.querySelectorAll("audio")].some(
            (a) =>
              a.duration > 200 &&
              !a.muted &&
              !a.paused &&
              a.currentTime > 2 &&
              a.webkitAudioDecodedByteCount > 0,
          ),
        );
        assert.equal(await listener.locator("iframe,video").count(), 0);
        console.log(
          "Web guest decoded shared full-length audio without a video or iframe",
        );
      }
      console.log("Desktop: native music resolved and playing without video");
    }
    console.log(
      "Desktop: restored minimized window, redeemed public invite, mic and camera off",
    );
  }
  console.log("Desktop: cold launch, cancel, second instance and preview OK");
} finally {
  clearInterval(keepAlive);
  await peerBrowser?.close();
  client?.disconnect();
  await app?.close();
  server.kill();
}
