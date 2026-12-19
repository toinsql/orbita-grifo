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
let app;
try {
  const url = new URL((await once(server.stdout, "data"))[0].toString().trim());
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
    timeout: 120000,
  });
  const page = await app.firstWindow();
  await page.locator(".sky-mask").waitFor({ timeout: 45000 });
  await page.getByText("Cancelar", { exact: true }).click();
  await page.waitForSelector(".sky-hero");
  const second = spawn(
    executablePath,
    [...args, "concordsky://call/abcdefghijklmnop"],
    { env, windowsHide: true },
  );
  assert.equal((await once(second, "exit"))[0], 0);
  await page.locator(".sky-mask").waitFor({ timeout: 10000 });
  assert.equal(app.windows().length, 1);
  console.log("Desktop: cold launch, cancel, second instance and preview OK");
} finally {
  await app?.close();
  server.kill();
}
