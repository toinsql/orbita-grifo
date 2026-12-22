import assert from "node:assert/strict";
import { chromium } from "playwright";
import { readFileSync } from "node:fs";
const release = JSON.parse(readFileSync("release.json", "utf8"));
const web = "https://orbita-grifo.onrender.com";
const downloads = "https://orbita-downloads.onrender.com";
async function json(path) {
  const res = await fetch(web + path, { signal: AbortSignal.timeout(60000) });
  assert.equal(res.status, 200, path);
  return res.json();
}
assert.equal(
  (await json("/api/version")).version,
  JSON.parse(readFileSync("package.json", "utf8")).version,
);
const android = JSON.parse(readFileSync("phone/release.json", "utf8"));
const targets = await json("/.well-known/assetlinks.json");
const [{ target }] = targets;
assert.deepEqual(
  targets.find(
    (t) => t.target.package_name === "app.vercel.orbitagrifo.mobile.beta",
  )?.target.sha256_cert_fingerprints,
  [readFileSync("phone/beta-cert.sha256", "utf8").trim()],
);
assert.equal(target.package_name, "app.vercel.orbitagrifo.mobile");
assert.equal(
  target.sha256_cert_fingerprints[0],
  "D2:69:D1:F3:80:9F:1E:B8:A1:73:5C:0C:F8:53:6F:63:EB:0D:9E:07:09:4A:CE:90:44:60:7C:55:49:33:C4:99",
);
console.log("Version and App Links OK");
const browser = await chromium.launch({
  executablePath:
    process.env.CHROMIUM ||
    (process.platform === "win32"
      ? "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"
      : undefined),
});
try {
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(web);
  await page.waitForSelector(".sky-hero");
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).first().click();
  await click("Perfil");
  await click("WhatsApp Premium");
  await page
    .getByText("O login pelo WhatsApp ainda não foi implementado.")
    .waitFor();
  await click("Voltar às opções de login");
  console.log("Home and WhatsApp notice OK");
  const mobile = await browser.newPage({
    viewport: { width: 360, height: 800 },
    isMobile: true,
    userAgent:
      "Mozilla/5.0 (Linux; Android 15) Chrome/131.0.0.0 Mobile Safari/537.36",
  });
  for (const url of [web + "/downloads", downloads]) {
    await mobile.goto(url);
    const apk = android.assets.find((f) => f.name === "Orbit-Beta.apk");
    assert.equal(
      await mobile.locator("article.best#android a").getAttribute("href"),
      apk.browser_download_url,
    );
    assert.equal(
      await mobile.locator("#android code").textContent(),
      apk.digest.slice(7),
    );
    assert.ok(
      await mobile.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    console.log(url, "Android recommendation and hash OK");
    await page.goto(url);
    await page.getByText("Escolha sua versão").waitFor();
    for (const f of release.assets)
      assert.equal(
        await page.locator('a[href="' + f.browser_download_url + '"]').count(),
        1,
      );
    await page.evaluate(() =>
      Promise.all(
        [...document.images].map((i) => {
          i.loading = "eager";
          return i.decode();
        }),
      ),
    );
    console.log(url, "links and images OK");
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}

// Explicit opt-in creates one isolated room and a single-use invite.
if (process.argv.includes("--invite")) {
  const { io } = await import("socket.io-client");
  const { once } = await import("node:events");
  const group = crypto.randomUUID();
  const client = io(web, {
    path: "/api/room",
    addTrailingSlash: false,
    transports: ["websocket"],
  });
  try {
    client.emit("init", group, {
      name: "Verificação",
      identity: crypto.randomUUID(),
    });
    await once(client, "community", { signal: AbortSignal.timeout(30000) });
    const link = await client.timeout(15000).emitWithAck("links:create", {
      kind: "invite",
      room: "cine",
      uses: 1,
      mins: 15,
    });
    assert(link.path);
    const landing = await fetch(web + link.path);
    assert.equal(landing.status, 200);
    const markup = await landing.text();
    assert.match(markup, /property="og:title" content="Cine Club/);
    assert.match(
      markup,
      /property="og:image" content="https:\/\/orbita-grifo\.onrender\.com\/preview\.png"/,
    );
    const api = web + "/api/links" + link.path;
    const info = await (await fetch(api)).json();
    assert.equal(info.uses, 1);
    assert.equal(info.title, "Cine Club");
    assert.equal(info.kind, "invite");
    assert.equal(info.group, undefined);
    const listed = await client.timeout(10000).emitWithAck("links:list");
    assert(listed.some((entry) => entry.code === link.code));
    const accepted = await (await fetch(api, { method: "POST" })).json();
    assert.equal(accepted.group, group);
    assert.equal(accepted.room, "cine");
    assert.equal((await fetch(api, { method: "POST" })).status, 410);
    assert.equal((await fetch(web + link.path)).status, 410);
    console.log(
      "Public WebSocket, preview, destination and single redemption OK",
    );
  } finally {
    client.disconnect();
  }
}
