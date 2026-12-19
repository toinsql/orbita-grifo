import assert from "node:assert/strict";
import { once } from "node:events";
import { io } from "socket.io-client";
import server from "./server.cjs";
import path from "./path.cjs";
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";
import { randomUUID } from "node:crypto";
const group = randomUUID();
server.listen(0, "127.0.0.1");
await once(server, "listening");
const root = "http://127.0.0.1:" + server.address().port;
const clients = [];
let browser;
async function connect(identity) {
  const c = io(root, {
    path: "/api/room",
    addTrailingSlash: false,
    transports: ["websocket"],
    forceNew: true,
  });
  clients.push(c);
  c.emit("init", group, { name: "Sky", identity });
  await once(c, "community");
  return c;
}
const wait = (c, event) =>
  once(c, event, { signal: AbortSignal.timeout(10000) }).then((a) => a[0]);
try {
  const mock = { people: { a: { pos: { x: 0, y: 0 } } }, furniture: { 1: 1 } };
  const steps = path(mock, "a", { x: 2, y: 0 });
  assert.equal(steps.length, 4);
  assert.deepEqual(path(mock, "a", { x: 1, y: 0 }), []);
  const identity = randomUUID(),
    a = await connect(identity),
    b = await connect(randomUUID());
  a.emit("join", "cine");
  await wait(a, "state");
  a.emit("voice:lock");
  await wait(a, "state");
  assert.ok(
    (await b.emitWithAck("links:create", { kind: "call", room: "cine" })).error,
  );
  const link = await a.emitWithAck("links:create", {
    kind: "call",
    room: "cine",
    uses: 1,
    mins: 15,
  });
  const key = await a.emitWithAck("file:start", {
    id: "geral",
    type: "text/plain",
    size: 1048581,
    name: "test.txt",
  });
  const attachment = root + "/api/attachment/" + key;
  assert.equal((await fetch(attachment)).status, 410);
  assert.equal(
    (
      await fetch(attachment + "/0", {
        method: "PUT",
        body: Buffer.alloc(1048576, 65),
      })
    ).status,
    204,
  );
  assert.equal(
    (await fetch(attachment + "/1048576", { method: "PUT", body: "hello" }))
      .status,
    204,
  );
  a.emit("thread:write", { op: "send", id: "geral", file: { key } });
  await wait(a, "thread:changed");
  assert.equal((await (await fetch(attachment)).text()).length, 1048581);
  const api = root + "/api/links" + link.path;
  assert.equal((await fetch(api)).status, 200);
  assert.equal((await fetch(api)).status, 200);
  const attempts = await Promise.all([
    fetch(api, { method: "POST" }),
    fetch(api, { method: "POST" }),
  ]);
  assert.deepEqual(attempts.map((v) => v.status).sort(), [200, 410]);
  const accepted = await attempts.find((v) => v.ok).json();
  b.emit("join", "cine", accepted.ticket);
  assert.equal((await wait(b, "state")).id, "cine");
  b.emit("join", "games");
  await wait(b, "state");
  b.emit("join", "cine", accepted.ticket);
  assert.match(await wait(b, "errorMsg"), /trancada/);
  const c = await connect(identity);
  a.emit("wallet:daily");
  await Promise.all([wait(a, "wallet"), wait(c, "wallet")]);
  c.emit("wallet:daily");
  c.emit("wallet:get");
  assert.equal((await wait(c, "wallet")).balance, 50);
  c.emit("wallet:buy", 1);
  assert.equal((await wait(c, "wallet")).items[0], 2);
  assert.equal(
    (await fetch(root + "/.well-known/assetlinks.json")).status,
    200,
  );
  const outsider = await connect(randomUUID());
  const rosters = new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      a.off("community", check);
      reject(Error("Updated roster missing"));
    }, 10000);
    function check(data) {
      const target = data.members.find((x) => x.name === "Sky B");
      if (!target) return;
      clearTimeout(timeout);
      a.off("community", check);
      resolve(target);
    }
    a.on("community", check);
  });
  b.emit("profile", { name: "Sky B" });
  const target = await rosters;
  a.emit("private:call", { to: target.uid });
  const [ring, roomId] = await Promise.all([
    wait(b, "private:ring"),
    wait(a, "private:start"),
  ]);
  assert.equal(ring.id, roomId);
  a.emit("join", roomId);
  await wait(a, "state");
  outsider.emit("join", roomId);
  assert.match(await wait(outsider, "errorMsg"), /privada/);
  b.emit("private:reply", roomId, true);
  assert.equal(await wait(b, "private:start"), roomId);
  b.emit("join", roomId);
  assert.equal(Object.keys((await wait(b, "state")).people).length, 2);
  console.log("API OK: path, locks, single redemption, daily and inventory");
  if (!process.env.API_ONLY) {
    browser = await chromium.launch({
      executablePath:
        process.env.CHROMIUM ||
        (process.platform === "win32"
          ? "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"
          : "/usr/bin/chromium"),
      args: [
        "--use-fake-device-for-media-stream",
        "--use-fake-ui-for-media-stream",
      ],
    });
    const page = await browser.newPage();
    page.setDefaultTimeout(45000);
    const errors = [];
    page.on("pageerror", (e) => {
      errors.push(e);
      console.error(e);
    });
    const folder = process.env.CAPTURES || "test-output";
    mkdirSync(folder, { recursive: true });
    await page.goto(root + "/downloads");
    await page.getByRole("heading", { name: "Escolha sua versão" }).waitFor();
    assert.equal(await page.locator("h1").innerText(), "Orbit");
    assert.equal(await page.locator("article a").count(), 3);
    assert.equal(await page.locator("article code").count(), 3);
    for (const width of [320, 1366]) {
      await page.setViewportSize({ width, height: 768 });
      assert(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
    }
    await page.screenshot({ path: folder + "/downloads.png", fullPage: true });
    await page.goto(root);
    await page.locator(".sky-brand").first().waitFor({ state: "attached" });
    assert.match(await page.title(), /^Orbit /);
    assert.equal(
      (await page.locator(".sky-brand").first().innerText()).trim(),
      "Orbit",
    );
    assert.equal(
      await page.evaluate(() =>
        getComputedStyle(document.documentElement)
          .getPropertyValue("--brand")
          .trim(),
      ),
      "#79d4ff",
    );
    const click = (name) =>
      page.getByRole("button", { name, exact: true }).first().click();
    for (const [width, height] of [
      [320, 568],
      [360, 800],
      [390, 844],
      [430, 932],
      [768, 1024],
      [1366, 768],
      [1920, 1080],
      [2560, 1440],
      [3840, 2160],
    ]) {
      await page.setViewportSize({ width, height });
      await page.waitForSelector(".sky-hero");
      assert.ok(
        await page.evaluate(
          () =>
            document.querySelector(".sky-scroll").scrollWidth <=
            document.querySelector(".sky-scroll").clientWidth,
        ),
      );
      await page.screenshot({ path: folder + "/home-" + width + ".png" });
    }
    await page.setViewportSize({ width: 1366, height: 768 });
    assert.equal(await page.evaluate(() => localStorage.groups), undefined);
    await click("Perfil");
    await click("WhatsApp Premium");
    await page
      .getByText("O login pelo WhatsApp ainda não foi implementado.")
      .waitFor();
    await click("Voltar às opções de login");
    await click("Início");
    await click("Criar servidor");
    await page.getByPlaceholder("Nome do servidor").fill("Amigos do céu");
    await click("Continuar");
    await page.waitForSelector(".lobby");
    assert.equal(await page.locator(".hang").count(), 0);
    await page.locator(".group-title").click();
    await page.getByText("Personalizar servidor").click();
    const editor = page.locator(".server-design");
    assert.equal(await editor.locator('input[type="file"]:visible').count(), 0);
    assert.equal(await editor.locator(".image-drop:visible").count(), 2);
    for (const field of ["Ícone", "Banner"]) {
      await editor
        .getByLabel(field, { exact: true })
        .setInputFiles("public/preview.png");
      await editor
        .getByRole("button", { name: "Remover " + field.toLowerCase() })
        .waitFor();
    }
    await editor.getByLabel("Descrição").fill("Sessão de cinema às sextas");
    await click("Salvar aparência");
    await editor.getByText("Aparência salva").waitFor();
    await page
      .locator(".hub-modal")
      .getByRole("button", { name: "Fechar" })
      .click();
    await page.getByTitle("Cine Club", { exact: true }).click();
    await page.waitForSelector(".hang");
    await page.screenshot({ path: folder + "/cine.png" });
    await click("Ligar microfone");
    await page.waitForSelector(".talking");
    await page.locator(".invite").click();
    await click("Gerar convite");
    const url = await page.locator(".sky-invite input").inputValue();
    assert.match(url, /invite/);
    const q = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await q.goto(url);
    await q.locator(".sky-destination").getByText("Amigos do céu").waitFor();
    await q.getByText("Sessão de cinema às sextas").waitFor();
    assert.match(
      await q.locator(".sky-destination img").getAttribute("src"),
      /^data:image\/jpeg/,
    );
    await q.screenshot({ path: folder + "/invite.png" });
    await q.getByText("Continuar pelo navegador").click();
    await q.waitForSelector(".hang");
    assert.equal(
      await q.evaluate(() => document.querySelectorAll("video").length),
      0,
    );
    await click("Fechar");
    const helper = io(root, {
      path: "/api/room",
      addTrailingSlash: false,
      transports: ["websocket"],
      forceNew: true,
    });
    clients.push(helper);
    helper.emit("init", new URL(page.url()).searchParams.get("grupo"), {
      name: "Anfitrião",
      identity: randomUUID(),
    });
    await wait(helper, "community");
    const channelLink = await helper.timeout(5000).emitWithAck("links:create", {
      kind: "channel",
      target: "geral",
      uses: 1,
    });
    assert(channelLink.path);
    const openedAt = await page.evaluate((path) => {
      window.dispatchEvent(new CustomEvent("preview-link", { detail: path }));
      return performance.timeOrigin;
    }, channelLink.path);
    await click("Ir para o destino");
    await page.locator(".return-call").click();
    assert.equal(await page.evaluate(() => performance.timeOrigin), openedAt);
    await page
      .getByTitle("Desligar microfone", { exact: true })
      .first()
      .waitFor({ state: "attached" });
    await page.getByTitle("Orbit Hotel", { exact: true }).click();
    await page.waitForSelector(".visit .walker");
    await page
      .getByTitle("Desligar microfone", { exact: true })
      .first()
      .waitFor({ state: "attached" });
    await page.screenshot({ path: folder + "/hotel.png" });
    await page.locator(".world button").nth(66).click({ force: true });
    await page.waitForTimeout(1000);
    await page.locator(".visit header button").last().click();
    await page.waitForSelector(".hang");
    await page.locator(".channel").getByText("geral", { exact: true }).click();
    await click("Enquete");
    await page.getByPlaceholder("Pergunta da enquete").fill("Quando?");
    await page.getByPlaceholder("Opção 1").fill("Hoje");
    await page.getByPlaceholder("Opção 2").fill("Amanhã");
    await click("Enviar mensagem");
    await page.locator(".post").first().waitFor();
    await page.screenshot({ path: folder + "/chat.png" });
    assert.deepEqual(errors, []);
    console.log("UI OK: 9 viewports, server, invitation, Hotel, call, poll");
  }
} finally {
  await browser?.close();
  for (const c of clients) c.disconnect();
  server.close();
}
