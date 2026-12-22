import { readFileSync, writeFileSync, copyFileSync } from "node:fs";
if (process.env.VITE_CLIENT === "desktop") process.exit(0);
const { assets, tag_name } = JSON.parse(readFileSync("release.json", "utf8"));
const android = JSON.parse(readFileSync("phone/release.json", "utf8"));
const beta = JSON.parse(readFileSync("phone/beta.json", "utf8"));
if (android.tag_name !== "android-v" + beta.version) throw Error("Versão do APK");
const repo = "https://github.com/toinsql/orbita-grifo";
const legacy = "https://orbita-downloads.onrender.com";
const web = "https://orbita-grifo.onrender.com";
const platforms = [
  [
    "windows",
    "Windows",
    "Orbit-Setup.exe",
    "Windows 10 ou 11 · x64",
    "Inclui Orbit Música. Escolha uma faixa por nome ou link e compartilhe só o áudio com a chamada.",
  ],
  [
    "android",
    "Android Beta",
    "Orbit-Beta.apk",
    "Android 10 ou superior · " + beta.version,
    "Instale o Orbit Beta ao lado do app antigo. Abra um convite para entrar na chamada e enviar fotos.",
  ],
  [
    "lite",
    "Windows Lite",
    "Orbit-Lite-Setup.exe",
    "Windows x64 · Rust · 4.0.2",
    "Execute o instalador para usar voz, chat e tela via servidor, sem bots.",
  ],
  [
    "linux",
    "Linux",
    "Orbit-Linux.tar.gz",
    "Linux x64 · ambiente gráfico",
    "Extraia e execute ./Orbita. Para buscar música, use Python 3.10 ou superior. Para abrir links, execute ./protocol.sh install.",
  ],
];
const asset = (name) => {
  const mobile = name === "Orbit-Beta.apk";
  const file = (mobile ? android.assets : assets).find((f) => f.name === name);
  if (
    !file ||
    file.browser_download_url !==
      repo + "/releases/download/" + (mobile ? android.tag_name : tag_name) + "/" + name ||
    !/^sha256:[a-f0-9]{64}$/.test(file.digest)
  )
    throw Error(name);
  return file;
};
for (const name of ["home-1366", "hotel"])
  copyFileSync("docs/screens/" + name + ".png", "dist/" + name + ".png");
writeFileSync(
  "dist/downloads.html",
  `<!doctype html>
<html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Baixar Orbit 4.0</title>
<link rel="icon" href="/planet.svg">
<style>
*{box-sizing:border-box}body{margin:0;background:radial-gradient(ellipse at 80% 0,#193b54,transparent 55%),#101018;color:#faf8ff;font:16px/1.55 system-ui,sans-serif}main{max-width:1140px;padding:32px 5vw;margin:auto}
nav,header,.actions,section{display:flex;align-items:center;gap:18px;flex-wrap:wrap}nav img{width:40px}nav a{margin-left:auto}a{color:#a2e1ff;text-underline-offset:4px}header{margin:48px 0;gap:32px}header div,header>a{flex:1 1 300px;min-width:0}header img,section img{width:100%;border-radius:16px;border:1px solid #ffffff20;display:block}header img{box-shadow:0 22px 65px #05051080}
h1{font-size:clamp(36px,5vw,64px);line-height:1.08;letter-spacing:-.045em;margin:14px 0}p,small{color:#c2c1d3}small{font-size:14px}b{color:#c2ebff}section{align-items:stretch}article,section>a{flex:1 1 220px;min-width:0}article{display:flex;flex-direction:column;border:1px solid #38354b;background:#1c1c2a;padding:20px;border-radius:20px}article.best{order:-1;border-color:#76d3ff;background:#173349}h3{margin:0;font-size:22px}article p{flex:1}article a,.actions a:first-child{background:#79d4ff;color:#082537;padding:12px 15px;font-weight:650;text-decoration:none;border-radius:12px;text-align:center}article a:hover,.actions a:first-child:hover{background:#afe9ff}article details{margin-top:14px}summary{cursor:pointer;color:#c2ebff}code{overflow-wrap:anywhere}footer{margin:34px 0}h2{margin-top:36px}a:focus-visible,summary:focus-visible{outline:3px solid #aff} @media(max-width:540px){header{margin:26px 0}nav{gap:9px}.actions{gap:14px}}
</style>
<main><nav><img src="/planet.svg" alt=""><strong>Orbit</strong><a href="${repo}/releases/tag/${tag_name}">Novidades</a></nav>
<header><div><b>VERSÃO ${tag_name.slice(1).replace("-preview.", " · PRÉVIA ")}</b><h1>Orbit</h1><p>Convide por QR Code, converse por voz e visite o Hotel sem sair da chamada.</p>
<div class="actions"><a id="web" href="${web}/">Usar na web</a><a href="concordsky://open">Abrir aplicativo instalado</a></div></div>
<a href="/home-1366.png"><img alt="Início do Orbit" src="/home-1366.png"></a></header>
<h2>Escolha sua versão</h2>
<p>A edição completa permite iniciar músicas na chamada. Convidados podem ouvir pelo site. O áudio depende da disponibilidade da fonte e tem limite de 12 MB por faixa temporária.</p><section>${platforms
    .map(([id, name, file, req, how]) => {
      const f = asset(file);
      return `<article id="${id}"><h3>${name}</h3><small>${req}</small><p>${how}</p><a href="${f.browser_download_url}">Baixar${id === "android" ? " APK" : ""} · ${(f.size / 1048576).toFixed(1).replace(".", ",")} MiB</a><details><summary>SHA-256</summary><code>${f.digest.slice(7)}</code></details></article>`;
    })
    .join("")}</section>
<p>Os dados do Orbit Beta ficam separados dos dados do Android 3.2. <a href="${repo}/releases/tag/${android.tag_name}">Notas e SHA-256 do APK</a> · <a href="${legacy}/Concord-Sky.apk">Android 3.2</a></p>
<details><summary>Como verificar a integridade</summary><p>Compare o resultado de <code>Get-FileHash nome-do-arquivo</code> no PowerShell ou <code>sha256sum nome-do-arquivo</code> no Linux com a <a href="${asset("SHA256SUMS.txt").browser_download_url}">lista SHA-256 do desktop</a>. Os instaladores Windows não têm assinatura digital.</p></details>
<h2>Conheça os ambientes</h2><section><a href="/preview.png"><img loading="lazy" src="/preview.png" alt="Cinema"></a><a href="/hotel.png"><img loading="lazy" src="/hotel.png" alt="Hotel"></a></section>
<footer><a href="${legacy}/anterior.html">Versões anteriores</a> · <a href="${repo}">Código e documentação</a> · <a href="${repo}/blob/main/PROGRESS.md">Testes e limitações</a></footer></main>
<script>const ua=navigator.userAgent;const os=/Android/i.test(ua)?'android':/Windows/i.test(ua)?'windows':/Linux x86_64/i.test(ua)&&!/Android/i.test(ua)?'linux':'web';const el=document.getElementById(os);el.classList.add('best');const label=document.createElement('b');label.textContent='Recomendado';if(os==='web')el.textContent+=' · Recomendado';else el.prepend(label)</script></html>`,
);

// The static site already has a legacy Hotel.png with a different image.
if (process.argv.includes("--static")) {
  writeFileSync(
    "dist/downloads-static.html",
    readFileSync("dist/downloads.html","utf8").replaceAll('"/hotel.png"','"/sky-hotel.png"')
  );
}
