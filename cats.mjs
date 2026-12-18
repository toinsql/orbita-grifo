import { createServer } from "vite";
import { chromium } from "playwright";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
const vite = await createServer({
  server: { middlewareMode: true },
  appType: "custom",
});
const { Cat } = await vite.ssrLoadModule("/Cat.jsx");
let html =
  "<style>body{margin:0;display:grid;grid-template-columns:repeat(48,32px)}svg{width:32px;height:42px}</style>";
for (let hat = 0; hat < 4; hat++)
  for (let shirt = 0; shirt < 6; shirt++)
    for (let avatar = 0; avatar < 6; avatar++)
      for (let dir = 0; dir < 8; dir++)
        html += renderToStaticMarkup(
          React.createElement(Cat, { p: { hat, shirt, avatar }, dir }),
        );
const b = await chromium.launch({
  executablePath: "/usr/bin/chromium",
  args: ["--no-sandbox"],
});
const p = await b.newPage({ viewport: { width: 1536, height: 1008 } });
await p.setContent(html);
await p.screenshot({ path: "phone/assets/cats.png", omitBackground: true });
await b.close();
await vite.close();
