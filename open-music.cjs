const { spawn } = require("node:child_process");
const { setTimeout: delay } = require("node:timers/promises");
const address = "http://127.0.0.1:34781";
async function ready() {
  try {
    const r = await fetch(address + "/orbit-health", {
      signal: AbortSignal.timeout(1000),
      redirect: "error",
    });
    return r.ok && (await r.text()) === "Orbit Música";
  } catch {
    return false;
  }
}
(async () => {
  if (!(await ready())) {
    const p = spawn(process.execPath, ["music-local.cjs"], {
      cwd: __dirname,
      windowsHide: true,
      detached: true,
      stdio: "ignore",
    });
    p.unref();
    for (let n = 0; n < 30 && !(await ready()); n++) await delay(200);
  }
  if (!(await ready()))
    throw Error("Não foi possível iniciar o Orbit Música na porta 34781.");
  if (process.argv.includes("--check")) return;
  spawn("explorer.exe", [address], {
    windowsHide: true,
    stdio: "ignore",
  }).unref();
})().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
