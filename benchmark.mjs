import { chromium } from "playwright";
import { spawn, execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { once } from "node:events";
const cwd = path.resolve("test-output/baseline");
fs.mkdirSync(cwd, { recursive: true });
const names = execFileSync("git", ["ls-tree", "-r", "--name-only", "37845ea"], {
  encoding: "utf8",
})
  .trim()
  .split("\n");
for (const f of names.filter(
  (x) =>
    /^[^/]+\.(js|jsx|cjs|json|css|html)$/.test(x) ||
    x === "phone/assets/layout.json" ||
    x === "phone/assets/players.js" ||
    x.startsWith("public/"),
)) {
  const dest = path.join(cwd, f);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  if (f.startsWith("public/")) fs.copyFileSync(f, dest);
  else
    fs.writeFileSync(
      dest,
      execFileSync("git", ["show", "37845ea:" + f], { maxBuffer: 2000000 }),
    );
}
execFileSync(
  process.execPath,
  [path.resolve("node_modules/vite/bin/vite.js"), "build"],
  { cwd, stdio: "ignore" },
);
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM });
try {
  for (const [label, folder, port] of [
    ["3.2", cwd, 3207],
    ["4.0", process.cwd(), 3208],
  ]) {
    const s = spawn(process.execPath, ["server.cjs"], {
      cwd: folder,
      env: { ...process.env, PORT: String(port), ORBITA_STORE: "" },
      stdio: "inherit",
    });
    const url = "http://127.0.0.1:" + port;
    try {
      for (let n = 0; n < 40; n++) {
        try {
          await fetch(url);
          break;
        } catch {
          await new Promise((r) => setTimeout(r, 125));
        }
      }
      for (let i = 0; i < 3; i++) {
        const page = await browser.newPage({
          viewport: { width: 1366, height: 768 },
        });
        const session = await page.context().newCDPSession(page);
        await session.send("Performance.enable");
        await page.goto(url + "/?grupo=" + crypto.randomUUID());
        if (label === "4.0")
          await page.locator(".lobby").getByText("Cine Club").click();
        await page.waitForSelector(".me", { timeout: 15000 });
        await page.waitForTimeout(1500);
        const metrics = async () =>
          Object.fromEntries(
            (await session.send("Performance.getMetrics")).metrics.map((m) => [
              m.name,
              m.value,
            ]),
          );
        const before = await metrics();
        await page.waitForTimeout(4000);
        const after = await metrics();
        console.log(
          label,
          i,
          "heapMiB",
          +(after.JSHeapUsedSize / 1048576).toFixed(2),
          "taskMs",
          Math.round(1000 * (after.TaskDuration - before.TaskDuration)),
        );
        await page.close();
      }
    } finally {
      s.kill();
    }
  }
} finally {
  await browser.close();
}
