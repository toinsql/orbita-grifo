import { spawn } from "node:child_process";
import { once } from "node:events";
import { randomBytes, randomUUID } from "node:crypto";
import { _electron as electron } from "playwright";
import assert from "node:assert/strict";
import path from "node:path";
import { tmpdir } from "node:os";
import { mkdtempSync, readFileSync } from "node:fs";

const [previous, current] = process.argv.slice(2);
assert(
  previous && current,
  "Indique as pastas extraídas da versão anterior e da versão atual.",
);
const userData = mkdtempSync(path.join(tmpdir(), "orbit-upgrade-"));
const sample = {
  concordIdentity: randomUUID(),
  groups: JSON.stringify({ [randomUUID()]: "Grupo de teste" }),
  profile: JSON.stringify({ name: "Lia", avatar: 3, status: "Ausente" }),
  fxGain: "37",
};
async function run(dir, write) {
  const token = randomBytes(16).toString("hex");
  console.log("Opening", dir);
  const server = spawn(path.join(dir, "Orbita.exe"), ["--test-server"], {
    env: { ...process.env, SKY_TEST_SESSION: token },
    windowsHide: true,
  });
  let app, heartbeat;
  try {
    const url = new URL(
      (
        await once(server.stdout, "data", {
          signal: AbortSignal.timeout(30000),
        })
      )[0]
        .toString()
        .trim(),
    );
    assert.equal(
      url.port,
      "43767",
      "A porta do perfil de teste precisa permanecer livre.",
    );
    const pkg = JSON.parse(
      readFileSync(
        path.join(dir, "runtime/resources/app/package.json"),
        "utf8",
      ),
    );
    assert.equal(pkg.version, write ? process.argv[4] || "4.0.2" : "4.0.2");
    const alive = () =>
      fetch(new URL("/alive", url), {
        method: "POST",
        headers: { origin: url.origin, "x-orbita-session": token },
        signal: AbortSignal.timeout(5000),
      });
    assert((await alive()).ok);
    heartbeat = setInterval(() => alive().catch(() => {}), 15000);
    app = await electron.launch({
      executablePath: path.join(dir, "runtime", "OrbitaUI.exe"),
      env: { ...process.env, ORBITA_PORT: url.port, ORBITA_SESSION: token },
      args: ["--user-data-dir=" + userData, "--disable-gpu"],
      timeout: 210000,
    });
    const page = await app.firstWindow();
    page.on("requestfailed", (r) =>
      console.log(
        "Upgrade resource",
        new URL(r.url()).pathname,
        r.failure().errorText,
      ),
    );
    page.on("pageerror", (e) => console.log("Upgrade UI", e.message));
    console.log("Upgrade origin", new URL(page.url()).origin);
    await page.waitForSelector(".sky-hero", { timeout: 60000 });
    assert.equal(new URL(page.url()).origin, url.origin);
    assert.equal(
      await page.evaluate(() => typeof window.orbitaDesktop?.music),
      write && !process.argv.includes("--previous-music") ? "undefined" : "function",
    );
    assert.equal(
      path.resolve(await app.evaluate(({ app }) => app.getPath("userData"))),
      path.resolve(userData),
    );
    if (write) {
      await page.evaluate((values) => {
        for (const [key, value] of Object.entries(values))
          localStorage.setItem(key, value);
      }, sample);
      await app.evaluate(({ session }) =>
        session.defaultSession.flushStorageData(),
      );
    } else {
      await page
        .getByText("Grupo de teste", { exact: true })
        .first()
        .waitFor({ timeout: 8000 });
    }
    const values = await page.evaluate(
      (keys) =>
        Object.fromEntries(keys.map((key) => [key, localStorage.getItem(key)])),
      Object.keys(sample),
    );
    assert.deepEqual(values, sample);
    console.log(
      pkg.productName,
      pkg.version,
      "verified local identity, group, profile and volume",
    );
  } finally {
    clearInterval(heartbeat);
    try {
      await app?.close();
    } finally {
      if (server.exitCode === null && server.signalCode === null) {
        const ended = once(server, "exit");
        server.kill();
        await ended;
      }
    }
  }
}
await run(previous, true);
await run(current, false);
