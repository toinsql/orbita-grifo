import { chromium } from "playwright";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import gifenc from "gifenc";
const root = process.env.URL + "/?grupo=" + randomUUID();
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM });
const errors = [];
async function open(name) {
  const p = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  p.setDefaultTimeout(14000);
  p.on("pageerror", (e) => errors.push(e.message));
  await p.addInitScript((name) => {
    localStorage.profile = JSON.stringify({ name, avatar: 2 });
  }, name);
  await p.goto(root);
  await p.locator(".channel").getByText("geral", { exact: true }).click();
  return p;
}
const btn = (p, name) => p.getByRole("button", { name, exact: true });
const gif = gifenc.GIFEncoder();
for (let i = 0; i < 3; i++)
  gif.writeFrame(new Uint8Array(32 * 32).fill(i), 32, 32, {
    palette: [
      [244, 80, 110],
      [34, 12, 10],
      [10, 230, 180],
    ],
    delay: 120,
  });
gif.finish();
const animation = {
  name: "cores.gif",
  mimeType: "image/gif",
  buffer: Buffer.from(gif.bytes()),
};
let a, b;
try {
  a = await open("Isa");
  b = await open("Cacá");
  await a.locator(".group-title").click();
  await btn(a, "Emojis e figurinhas").click();
  const panel = a.locator(".gov-panel");
  for (const [kind, name, src] of [
    ["emoji", "sol", "public/preview.png"],
    ["sticker", "festa", "public/preview.png"],
    ["gif", "cores", animation],
  ]) {
    await panel.getByRole("combobox", { name: "Tipo" }).selectOption(kind);
    assert(!(await panel.locator("input[type=file]").isVisible()));
    if (kind === "emoji") {
      await a.screenshot({ path: "test-output/upload-desktop.png" });
      await a.setViewportSize({ width: 375, height: 812 });
      await a.screenshot({ path: "test-output/upload-mobile.png" });
      await a.setViewportSize({ width: 1280, height: 800 });
      const opening = a.waitForEvent("filechooser");
      await panel.getByRole("button", { name: /Selecionar imagem/ }).click();
      await (await opening).setFiles(src);
      await panel.getByText("preview.png").waitFor();
    }
    await panel.getByLabel("Pacote", { exact: true }).fill("Turma");
    await panel.getByLabel("Nome curto").fill(name);
    if (kind === "sticker") {
      const payload = await a.evaluateHandle(async () => {
        const data = new DataTransfer();
        data.items.add(
          new File(
            [await (await fetch("/preview.png")).blob()],
            "arrastado.png",
            { type: "image/png" },
          ),
        );
        return data;
      });
      await panel
        .locator(".image-drop")
        .dispatchEvent("drop", { dataTransfer: payload });
      await panel.getByText("arrastado.png").waitFor();
    } else if (kind === "gif")
      await panel.locator("input[type=file]").setInputFiles(src);
    await panel.getByLabel("Zoom").fill("1.5");
    if (kind === "gif") await a.screenshot({ path: "test-output/packs.png" });
    await btn(panel, "Adicionar ao pacote").click();
    await btn(panel, "Remover " + name).waitFor();
  }
  await btn(panel, "Fechar").click();
  const field = b.getByPlaceholder("Mensagem em geral");
  const picker = b.locator(".media-picker");
  await field.fill("Olá :so");
  await b
    .locator(".media-suggest")
    .getByText("sol", { exact: true })
    .first()
    .waitFor();
  await field.press("Enter");
  assert.equal(await field.inputValue(), "Olá :sol: ");
  await field.press("Enter");
  await a.locator(".post img.inline-emoji").waitFor();
  await btn(b, "Emojis da conversa").click();
  await picker.getByLabel("Buscar mídia").fill("rosto risonho");
  await btn(picker, "rosto risonho").hover();
  await btn(picker, "Favoritar rosto risonho").click();
  await btn(picker, "Favoritos").click();
  await btn(picker, "rosto risonho").click();
  assert.equal(await field.inputValue(), "😀");
  await field.press("Enter");
  await a.locator(".post").getByText("😀", { exact: true }).waitFor();
  await b.setViewportSize({ width: 375, height: 810 });
  await btn(b, "Emojis da conversa").click();
  await btn(picker, "Figurinhas").click();
  await btn(picker, "festa").click();
  await field.press("Enter");
  await a.locator(".post img.inline-sticker").waitFor();
  await btn(b, "Emojis da conversa").click();
  await btn(picker, "GIFs").click();
  await b.screenshot({ path: "test-output/gifs-mobile.png" });
  await btn(picker, "cores").click();
  await field.press("Enter");
  await a.locator(".post img.inline-gif").waitFor();
  const url = await a.locator(".post img.inline-gif").getAttribute("src");
  assert(url.startsWith("data:image/gif;"));
  const bytes = Buffer.from(url.split(",")[1], "base64");
  assert.equal(bytes.readUInt16LE(6), 160);
  assert.equal(
    await a.evaluate(async (url) => {
      const d = new ImageDecoder({
        type: "image/gif",
        data: await (await fetch(url)).arrayBuffer(),
      });
      await d.tracks.ready;
      return d.tracks.selectedTrack.frameCount;
    }, url),
    3,
  );
  await btn(b, "Emojis da conversa").click();
  await btn(picker, "Recentes").click();
  assert.equal(await picker.locator(".media-grid button").count(), 4);
  await btn(picker, "Emojis").click();
  await btn(picker, "rosto risonho").waitFor();
  await b.screenshot({ path: "test-output/emojis-mobile.png" });
  assert(await picker.evaluate((el) => el.scrollWidth <= el.clientWidth + 1));
  await btn(picker, "GIFs").click();
  await btn(picker, "sky_carinho_gif").click();
  await field.press("Enter");
  await a.locator('.post img[src="/reactions/carinho.gif"]').waitFor();
  assert(
    await a
      .locator('.post img[src="/reactions/carinho.gif"]')
      .evaluate((img) => img.complete && img.naturalWidth === 176),
  );
  await a.locator(".composer input[type=file]").setInputFiles(animation);
  await a.locator(".composer").getByText("cores.gif").waitFor();
  await btn(a, "Enviar mensagem").click();
  await b.setViewportSize({ width: 1280, height: 800 });
  await btn(b, "Reutilizar GIF").click();
  await b.locator(".composer").getByText("cores.gif").waitFor();
  await btn(b, "Enviar mensagem").click();
  await a.getByText("Reutilizar GIF", { exact: true }).nth(1).waitFor();
  await a.locator(".group-title").click();
  await btn(a, "Emojis e figurinhas").click();
  await btn(panel, "Remover festa").click();
  await btn(panel, "Remover").click();
  await b.locator(".post img.inline-sticker").waitFor({ state: "detached" });
  assert.deepEqual(errors, []);
  console.log(
    "Media UI OK: crop, 3 GIF frames, search, favorites, recent, autocomplete, resize, server sync, GIF reuse and removal",
  );
} catch (e) {
  for (const [p, n] of [
    [a, "a"],
    [b, "b"],
  ])
    if (p)
      await p.screenshot({ path: "test-output/media-error-" + n + ".png" });
  console.error(errors);
  throw e;
} finally {
  await browser.close();
}
