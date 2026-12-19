import { chromium } from "playwright";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdirSync } from "node:fs";
const browser = await chromium.launch({
  executablePath:
    process.env.CHROMIUM ||
    (process.platform === "win32"
      ? "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"
      : undefined),
});
const root = process.env.URL + "/?grupo=" + randomUUID();
const folder = process.env.CAPTURES || "test-output";
mkdirSync(folder, { recursive: true });
const errors = [];
async function open(name) {
  const page = await browser.newPage({
    viewport: { width: 1366, height: 820 },
    hasTouch: true,
  });
  page.setDefaultTimeout(20000);
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript((n) => {
    localStorage.profile = JSON.stringify({ name: n, avatar: 2 });
  }, name);
  await page.goto(root);
  await page.locator(".group-title").waitFor();
  await page.locator(".channel").getByText("geral", { exact: true }).click();
  return page;
}
const btn = (p, name) => p.getByRole("button", { name, exact: true });
let host;
try {
  host = await open("Céu");
  const guest = await open("Brisa");
  const manage = async (name) => {
    await host.locator(".group-title").click();
    await btn(host, name).click();
  };
  const gov = host.locator(".gov-panel");
  async function close() {
    await btn(gov, "Fechar").click();
  }
  await manage("Configurar salas");
  await gov.locator(".gov-room").filter({ hasText: "Cine Club" }).click();
  await gov.locator('input[type="number"]').fill("6");
  await gov.getByLabel("Canal privado", { exact: true }).check();
  await btn(gov, "Salvar sala").click();
  await gov
    .locator(".gov-room")
    .filter({ hasText: "Cine Club" })
    .getByText("0 / 6")
    .waitFor();
  await guest
    .getByTitle("Cine Club", { exact: true })
    .waitFor({ state: "detached" });
  await close();
  await manage("Cargos e hierarquia");
  await gov.getByLabel("Nome do cargo").fill("Editoria");
  await btn(gov, "Usar cor #70dcbd").click();
  await btn(gov, "Permissões").click();
  await gov.getByLabel("Enviar anexos", { exact: true }).uncheck();
  await btn(gov, "Criar cargo").click();
  await gov.getByText("Alterações salvas").waitFor();
  await btn(gov, "Permissões").click();
  assert(!(await gov.getByLabel("Enviar anexos", { exact: true }).isChecked()));
  for (const width of [320, 375, 768, 1280, 1920]) {
    await host.setViewportSize({ width, height: 820 });
    await host.emulateMedia({ colorScheme: width === 375 ? "light" : "dark" });
    assert(await gov.evaluate((el) => el.scrollWidth <= el.clientWidth + 1));
    await host.screenshot({ path: folder + "/roles-" + width + ".png" });
  }
  await host.setViewportSize({ width: 1366, height: 820 });
  await host.screenshot({ path: folder + "/roles.png" });
  await gov.getByLabel("Enviar anexos", { exact: true }).check();
  await btn(gov, "Salvar cargo").click();
  await gov.getByText("Alterações salvas").waitFor();
  await host.keyboard.press("Escape");
  await gov.waitFor({ state: "hidden" });
  await host.setViewportSize({ width: 375, height: 800 });
  await btn(host, "Menu de canais").click();
  await manage("Mensagem de boas-vindas");
  await btn(gov, "Voltar").click();
  await btn(host, "Registro da moderação").click();
  await close();
  await host.setViewportSize({ width: 1366, height: 820 });
  await manage("Mensagem de boas-vindas");
  await gov.locator("textarea").fill("Fique à vontade para participar.");
  await btn(gov, "Salvar mensagem").click();
  await guest.locator(".server-welcome").waitFor();
  await close();
  await btn(host, "Criar canal em Conversas").click();
  await gov.getByPlaceholder("Nome do canal").fill("boletim");
  await gov.getByLabel("Anúncios", { exact: true }).check();
  await gov.getByLabel("Canal privado", { exact: true }).check();
  await gov.getByLabel("Cargo ou pessoa").selectOption({ label: "Editoria" });
  await btn(gov, "Adicionar regra").click();
  await gov.getByLabel("Visualizar").selectOption("yes");
  await gov.getByLabel("Publicar").selectOption("yes");
  await gov.getByLabel("Anexar").selectOption("no");
  await host.screenshot({ path: folder + "/permissions.png" });
  for (const width of [320, 375, 390, 768, 1280, 1920]) {
    await host.setViewportSize({ width, height: 710 });
    await gov.locator(".gov-rule").scrollIntoViewIfNeeded();
    assert(await gov.evaluate((el) => el.scrollWidth <= el.clientWidth + 1));
    if (width === 390)
      await host.screenshot({ path: folder + "/permissions-mobile.png" });
  }
  await host.setViewportSize({ width: 1366, height: 820 });
  await btn(gov, "Criar canal").click();
  await host.getByPlaceholder("Mensagem em boletim").waitFor();
  assert.equal(await guest.locator(".channel").getByText("boletim").count(), 0);
  assert.equal(await btn(host, "Compartilhar canal").count(), 0);
  await host.locator(".group-title").click();
  await btn(host, "Membros").click();
  await gov.getByLabel("Buscar por nome ou cargo").fill("bris");
  await host
    .locator(".hub-modal .directory-person")
    .filter({ hasText: "Brisa" })
    .click();
  await host.getByText("Cargo e moderação",{exact:true}).click();
  await host.getByLabel("Cargo", { exact: true }).selectOption("Editoria");
  await guest.locator(".channel").getByText("boletim").click();
  const input = guest.getByPlaceholder("Mensagem em boletim");
  await input.fill("Primeiro anúncio");
  await input.press("Enter");
  await host.locator(".post").getByText("Primeiro anúncio").waitFor();
  assert.equal(await btn(guest, "Anexar").count(), 0);
  await btn(host, "Editar canal").click();
  await gov.getByLabel("Publicar").selectOption("no");
  await btn(gov, "Salvar canal").click();
  await guest.locator(".channel-readonly").waitFor();
  assert.equal(await input.count(), 0);
  await btn(host, "Editar canal").click();
  await gov.getByLabel("Visualizar").selectOption("no");
  await btn(gov, "Salvar canal").click();
  await guest.getByPlaceholder("Mensagem em geral").waitFor();
  assert.equal(await guest.getByText("Primeiro anúncio").count(), 0);
  await manage("Organizar canais e categorias");
  await btn(gov, "Subir Comunidade").click();
  await gov.getByText("Alterações salvas").waitFor();
  assert.equal(
    await gov.locator(".gov-order").first().locator("b").first().innerText(),
    "Comunidade",
  );
  const drag = async (touch) => {
    const rows = gov.locator(".gov-order").first().locator(".gov-handle");
    const first = await rows.nth(0).boundingBox(),
      second = await rows.nth(1).boundingBox();
    const x = first.x + first.width / 2,
      y = first.y + first.height / 2,
      end = second.y + second.height / 2;
    if (touch) {
      const session = await host.context().newCDPSession(host);
      const dispatch = (type, points) =>
        session.send("Input.dispatchTouchEvent", { type, touchPoints: points });
      await dispatch("touchStart", [{ x, y }]);
      await host.waitForTimeout(350);
      await dispatch("touchMove", [{ x, y: end }]);
      await dispatch("touchEnd", []);
      await session.detach();
    } else {
      await host.mouse.move(x, y);
      await host.mouse.down();
      await host.mouse.move(x, end, { steps: 6 });
      await host.mouse.up();
    }
  };
  await drag(false);
  const top = gov.locator(".gov-order").first().locator("b").first();
  await top.filter({ hasText: "Conversas" }).waitFor();
  await host.setViewportSize({ width: 375, height: 812 });
  await drag(true);
  await top.filter({ hasText: "Comunidade" }).waitFor();
  await host.setViewportSize({ width: 1366, height: 820 });
  await close();
  await manage("Transferir propriedade");
  await gov.getByLabel("Novo proprietário").selectOption({ label: "Brisa" });
  assert(await btn(gov, "Transferir propriedade").isDisabled());
  await gov.locator("input").fill("Turma do Orbit");
  await btn(gov, "Transferir propriedade").click();
  await gov.waitFor({ state: "hidden" });
  await guest.locator(".group-title").click();
  await btn(guest, "Cargos e hierarquia").waitFor();
  await btn(guest, "Fechar").click();
  await manage("Sair do servidor");
  await gov.locator("input").fill("Turma do Orbit");
  await btn(gov, "Confirmar saída").click();
  await host.getByText("Você saiu do servidor.", { exact: true }).waitFor();
  assert.equal(await host.evaluate(() => localStorage.group), undefined);
  await guest.locator(".group-title").click();
  await btn(guest, "Excluir servidor").click();
  const panel = guest.locator(".gov-panel");
  await panel.locator("input").fill("Outro");
  assert(await btn(panel, "Excluir definitivamente").isDisabled());
  await panel.locator("input").fill("Turma do Orbit");
  await btn(panel, "Excluir definitivamente").click();
  await guest.getByText("Servidor excluído.", { exact: true }).waitFor();
  await host.goto(root);
  await host.getByText("Servidor excluído.", { exact: true }).waitFor();
  await host.evaluate(
    () =>
      (localStorage.groups = JSON.stringify({
        servidor1: "Amigos",
        servidor2: "Equipe",
      })),
  );
  await host.reload();
  await btn(host, "Servidores").first().click();
  await btn(host, "Organizar Amigos").click();
  await host.getByLabel("Pasta neste dispositivo").fill("Turma");
  await btn(host, "Mover").click();
  await btn(host, "Organizar Equipe").click();
  await btn(host, "Turma").click();
  await host.reload();
  const folderList = host.locator(".sky-folder");
  await folderList.getByText("Equipe", { exact: true }).waitFor();
  assert.equal(await folderList.locator(".sky-row").count(), 2);
  await host.setViewportSize({ width: 375, height: 812 });
  await btn(host, "Servidores").first().click();
  await host.screenshot({ path: folder + "/folders-mobile.png" });
  await btn(host, "Organizar Equipe").click();
  await btn(host, "Remover da pasta").click();
  assert.equal(await folderList.locator(".sky-row").count(), 1);
  await host.setViewportSize({ width: 1280, height: 800 });
  await folderList.locator(".sky-row").click();
  const railFolder = btn(host, "Pasta Turma");
  await railFolder.waitFor();
  assert.equal(await railFolder.getAttribute("aria-expanded"), "true");
  await railFolder.click();
  assert.equal(await railFolder.getAttribute("aria-expanded"), "false");
  await railFolder.click();
  await host.locator(".rail-folder .current").waitFor();
  console.log("Governance UI OK: leave, delete, stale link, folders");
  assert.deepEqual(errors, []);
  console.log(
    "Governance UI OK: roles, welcome, channels, responsive permissions, live revocation, ordering and transfer",
  );
} catch (e) {
  if (host) await host.screenshot({ path: folder + "/governance-error.png" });
  console.error(errors);
  throw e;
} finally {
  await browser.close();
}
