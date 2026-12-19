import { chromium } from "playwright";
import assert from "node:assert/strict";
let b = await chromium.launch({
  executablePath: process.env.CHROMIUM || "/usr/bin/chromium",
  args: [
    "--no-sandbox",
    "--use-fake-device-for-media-stream",
    "--use-fake-ui-for-media-stream",
  ],
});
try {
  let p = await b.newPage({ viewport: { width: 1366, height: 850 } }),
    q = await b.newPage({
      hasTouch: true,
      viewport: { width: 390, height: 840 },
    });
  for (let a of [p, q]) {
    a.setDefaultTimeout(6000);
    a.on("pageerror", (e) => console.log("ERROR", e));
    await a.goto(
      a === p
        ? (process.env.URL || "http://localhost:3201") +
            "/?grupo=" +
            crypto.randomUUID()
        : p.url(),
    );
    await a.locator(".lobby").getByText("Cine Club").click();
    await a.waitForSelector(".me");
  }
  const channel = (name) =>
    p.locator(".channel").getByText(name, { exact: true }).click();
  const expectChannel = (name) =>
    p.getByPlaceholder("Mensagem em " + name).waitFor();
  const shortcut = () => p.keyboard.press("Control+k");
  const input = p.getByLabel("Buscar no Orbit");
  const goBack = () => p.getByLabel("Voltar no histórico").click();
  const goForward = () => p.getByLabel("Avançar no histórico").click();
  const general = p.locator(".channel").filter({ hasText: "geral" }).first();
  await general.click({ button: "right" });
  const menu = p.getByRole("menu");
  await menu.getByText("Silenciar notificações").click();
  await general.getByLabel("Silenciado").waitFor();
  await general.click({ button: "right" });
  await menu.getByText("Ativar notificações").click();
  await channel("geral");
  const field = p.getByPlaceholder("Mensagem em geral");
  await field.fill("Café especial do sábado");
  await field.press("Enter");
  await p.locator(".post").waitFor();
  await channel("memes");
  await expectChannel("memes");
  await goBack();
  await expectChannel("geral");
  await goForward();
  await expectChannel("memes");
  await shortcut();
  await input.fill("cafe especial");
  await p.getByRole("option", { name: /Café especial/ }).waitFor();
  await p.screenshot({ path: "test-output/find-orbit.png" });
  await input.press("Enter");
  await expectChannel("geral");
  await p.waitForFunction(() => !sessionStorage.focusMessage);
  await p.keyboard.press("Alt+ArrowLeft");
  await expectChannel("memes");
  await p.keyboard.press("Alt+ArrowRight");
  await expectChannel("geral");
  await p.getByTitle("Recolher canais").click();
  assert(!(await p.locator(".space-nav").isVisible()));
  await p.getByTitle("Mostrar canais").click();
  const divider = p.getByRole("separator", { name: "Largura dos canais" });
  const bar = p.locator(".space-nav");
  const size = async (el) => (await el.boundingBox()).width;
  const before = await size(bar);
  await divider.press("ArrowRight");
  assert.equal(await size(bar), before + 10);
  const bounds = await divider.boundingBox();
  await p.mouse.move(bounds.x + 4, 200);
  await p.mouse.down();
  await p.mouse.move(bounds.x + 44, 200, { steps: 5 });
  await p.mouse.up();
  assert.equal(await size(bar), before + 50);
  const members = p.locator(".member-list");
  const initial = await size(members);
  await p
    .getByRole("separator", { name: "Largura dos participantes" })
    .press("ArrowLeft");
  assert.equal(await size(members), initial + 10);
  await p.screenshot({ path: "test-output/orbit-nav.png" });
  await p.getByTitle("Orbit Hotel").click();
  await p.waitForSelector(".iso .walker");
  await goBack();
  await expectChannel("geral");
  assert(await p.locator(".voice-dock").isVisible());
  await goForward();
  await p.waitForSelector(".iso .walker");
  await p.goBack();
  await expectChannel("geral");
  await channel("eventos");
  assert(await p.getByLabel("Avançar no histórico").isDisabled());
  await q.getByTitle("Salas", { exact: true }).click();
  const target = q.locator(".channel").getByText("geral", { exact: true });
  await target.scrollIntoViewIfNeeded();
  const pos = await target.boundingBox();
  const dev = await q.context().newCDPSession(q);
  await dev.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [{ x: pos.x + 3, y: pos.y + 3 }],
  });
  await q.getByRole("menu").waitFor();
  await dev.send("Input.dispatchTouchEvent", {
    type: "touchEnd",
    touchPoints: [],
  });
  await q.screenshot({ path: "test-output/context-orbit.png" });
  await q.getByText("Marcar como lido").click();
  await q.getByLabel("Busca global", { exact: true }).click();
  await q.getByLabel("Buscar no Orbit").fill("cafe especial");
  await q.getByRole("option", { name: /Café especial/ }).click();
  await q.locator(".post").waitFor();
  await q.goBack();
  await q.locator(".me").waitFor();
  console.log(
    "Navigation OK: private search UI, shortcuts, history, resize, mobile and hotel in call",
  );
} finally {
  await b.close();
}
