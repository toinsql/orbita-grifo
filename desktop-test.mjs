import { spawn } from "node:child_process";
import { once } from "node:events";
import { randomBytes } from "node:crypto";
import { _electron as electron } from "playwright";
import assert from "node:assert/strict";
import path from "node:path";
import { tmpdir } from "node:os";
import { mkdtempSync } from "node:fs";
const dir = process.env.SKY_PACKAGE;
const session = randomBytes(16).toString("hex");
const server = spawn(path.join(dir, "Orbita.exe"), ["--test-server"], {
  env: { ...process.env, SKY_TEST_SESSION: session },
  windowsHide: true,
});
let app, client, keepAlive;
const live = process.argv.includes("--public");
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
  const page = await app.firstWindow();
  await page.locator(".sky-mask").waitFor({ timeout: 45000 });
  await page.getByText("Cancelar", { exact: true }).click();
  await page.waitForSelector(".sky-hero");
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
      room: "cine",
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
      .getByRole("heading", { name: "Cine Club" })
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
    console.log(
      "Desktop: restored minimized window, redeemed public invite, mic and camera off",
    );
  }
  console.log("Desktop: cold launch, cancel, second instance and preview OK");
} finally {
  clearInterval(keepAlive);
  client?.disconnect();
  await app?.close();
  server.kill();
}
