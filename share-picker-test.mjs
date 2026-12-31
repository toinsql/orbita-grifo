import { createServer } from "vite";
import { chromium } from "playwright";
import assert from "node:assert/strict";
const vite = await createServer({ server: { host: "127.0.0.1", port: 5111 } });
await vite.listen();
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM || "/usr/bin/chromium",
});
try {
  const page = await browser.newPage();
  page.on("pageerror", console.log);
  page.setDefaultTimeout(35000);
  await page.goto(vite.resolvedUrls.local[0]);
  await page.evaluate(async () => {
    const { SharePicker } = await import("/ClientTools.jsx");
    const { default: React } =
      await import("/node_modules/.vite/deps/react.js");
    const { default: client } =
      await import("/node_modules/.vite/deps/react-dom_client.js");
    window.orbitaDesktop = {
      onSources(cb) {
        window.pick = cb;
      },
      select(id, opts) {
        window.selection = opts.include;
      },
    };
    client
      .createRoot(document.body.appendChild(document.createElement("div")))
      .render(React.createElement(SharePicker));
  });
  await page.waitForFunction(() => window.pick !== undefined);
  const pick = async (n) => {
    await page.evaluate(
      (n) =>
        window.pick({
          apps: Array.from({ length: n }, (_, key) => ({
            name: "App " + key,
            key: String(key),
          })),
          previews: [{ id: "screen:1", name: "Monitor" }],
        }),
      n,
    );
    await page.getByTitle("Monitor", { exact: true }).click();
    await page.locator(".sources summary").click();
  };
  const send = page.locator(".sources .primary");
  await pick(9);
  await page.getByLabel("Marcar apps para excluir").check();
  assert(await send.isDisabled());
  await page.getByLabel("App 0", { exact: true }).check();
  await send.click();
  assert.deepEqual(await page.evaluate(() => window.selection), [
    "1",
    "2",
    "3",
    "4",
    "5",
    "6",
    "7",
    "8",
  ]);
  await pick(2);
  await send.click();
  assert.deepEqual(await page.evaluate(() => window.selection), []);
  console.log("App exclusions, limit and reset OK");
} finally {
  await browser.close();
  await vite.close();
}
