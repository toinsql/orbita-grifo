// Render original Orbit reaction artwork. Run with node sky-reactions.mjs.
import { chromium } from "playwright";
import gifenc from "gifenc";
import { mkdirSync, writeFileSync } from "node:fs";
const browser = await chromium.launch({
  executablePath:
    process.env.CHROMIUM ||
    (process.platform === "win32"
      ? "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"
      : undefined),
});
mkdirSync("public/reactions", { recursive: true });
const page = await browser.newPage();
const styles = ["carinho", "festa", "sono", "surpresa", "risada", "choro"];
try {
  for (const mood of styles) {
    const encoder = gifenc.GIFEncoder();
    for (let i = 0; i < 18; i++) {
      const frame = await page.evaluate(
        ({ mood, i }) => {
          const canvas = document.createElement("canvas"),
            c = canvas.getContext("2d");
          canvas.width = canvas.height = 176;
          const tau = Math.PI * 2,
            t = (i / 18) * tau,
            s = Math.sin(t),
            p = Math.cos(t);
          const ink = "#092d4b",
            red = "#ef2547",
            pink = "#ff7791",
            gold = "#ffbe47";
          function oval(x, y, w, h, color, a = 0) {
            c.fillStyle = color;
            c.beginPath();
            c.ellipse(x, y, w, h, a, 0, tau);
            c.fill();
          }
          function path(d, col, line = 0) {
            c.lineCap = "round";
            c.lineJoin = "round";
            const shape = new Path2D(d);
            if (line) {
              c.strokeStyle = col;
              c.lineWidth = line;
              c.stroke(shape);
            } else {
              c.fillStyle = col;
              c.fill(shape);
            }
          }
          function heart(x, y, size) {
            c.save();
            c.translate(x, y);
            c.scale(size, size);
            path("M0 10 C-23 -3 -7 -15 0 -7 C7 -15 23 -3 0 10", red);
            oval(-6, -6, 2, 1, "#ffabbb", -0.5);
            c.restore();
          }
          const sleeping = mood === "sono",
            joy = ["festa", "risada"].includes(mood),
            cry = mood === "choro";
          const jump =
            mood === "festa" ? Math.abs(s) * 17 : joy ? Math.abs(s) * 6 : 0;
          c.translate(88, 105 + 4 * s - jump);
          c.rotate((sleeping ? 0.16 : 0) + 0.08 * p);
          c.scale(1 + 0.03 * p, 1 - 0.04 * p);
          for (const side of [-1, 1]) {
            c.save();
            c.scale(side, 1);
            oval(21, 45, 13, 7, gold, 0.15);
            c.restore();
          }
          path(
            "M-56 13 Q-62 -33 -22 -48 Q-37 -64 -21 -60 Q-14 -60 -5 -51 Q-8 -72 5 -64 Q10 -62 9 -50 Q52 -47 56 -5 Q63 47 9 48 Q-51 51 -56 13",
            "#79d4ff",
          );
          path(
            "M-42 11 Q-50 -42 0 -21 Q50 -42 42 11 Q39 44 0 41 Q-39 44 -42 11",
            "#fff3df",
          );
          for (const side of [-1, 1]) {
            c.save();
            c.scale(side, 1);
            oval(33, 10, 8, 5, "#ff98a0");
            if (joy) path("M11 -2 Q18 -15 25 -2", ink, 4);
            else if (sleeping || cry) path("M10 -3 Q18 5 26 -3", ink, 4);
            else if (mood === "carinho") heart(18, -4, 0.86);
            else {
              oval(18, -3, 7, 10, ink);
              oval(16, -7, 2, 3, "#fff");
            }
            if (cry) oval(22, 11 + 8 * s, 4, 9, "#53cfff", -0.3);
            c.translate(45, 18);
            c.rotate(joy ? -1.1 + 0.5 * s : cry ? -0.4 : -0.1 + 0.12 * p);
            oval(7, 2, 12, 26, "#208acd", 0.55);
            oval(6, -2, 11, 22, "#79d4ff", 0.55);
            c.restore();
          }
          if (joy || cry || mood === "surpresa") {
            oval(0, 14, 9, joy ? 9 + 3 * p : 8, ink);
            oval(0, 18, 6, 3, pink);
          }
          path("M-10 5 Q0 -5 10 5 L0 12 Z", gold);
          c.resetTransform();
          if (mood === "carinho") {
            heart(124, 23 - 7 * s, 1.6 + 0.23 * p);
            heart(45, 24 + 6 * s, 0.8);
          }
          if (mood === "festa" || mood === "risada")
            for (let j = 0; j < 10; j++) {
              const a = (j * tau) / 10 + t * 0.1,
                x = 88 + Math.sin(a) * 76,
                y = 70 + Math.cos(a) * 59;
              oval(x, y, 3, 6, [gold, "#60dfbc", pink][j % 3], a + t);
            }
          if (sleeping || mood === "surpresa") {
            c.font = "900 32px Arial";
            c.fillStyle = sleeping ? "#99bcff" : gold;
            c.fillText(sleeping ? "Z" : "?!", 115, 35 + s * 6);
          }
          return {
            rgba: btoa(
              Array.from({ length: 11 }, (_, k) =>
                String.fromCharCode(...c.getImageData(0, 16 * k, 176, 16).data),
              ).join(""),
            ),
            png: i === 3 ? canvas.toDataURL() : null,
          };
        },
        { mood, i },
      );
      if (frame.png)
        writeFileSync(
          "public/reactions/" + mood + ".png",
          Buffer.from(frame.png.split(",")[1], "base64"),
        );
      const pixels = new Uint8Array(Buffer.from(frame.rgba, "base64"));
      const palette = gifenc.quantize(pixels, 96, {
        format: "rgba4444",
        oneBitAlpha: true,
      });
      encoder.writeFrame(
        gifenc.applyPalette(pixels, palette, "rgba4444"),
        176,
        176,
        {
          palette,
          delay: 70,
          dispose: 2,
          transparent: true,
          transparentIndex: palette.findIndex((c) => !c[3]),
        },
      );
    }
    encoder.finish();
    writeFileSync("public/reactions/" + mood + ".gif", encoder.bytes());
  }
} finally {
  await browser.close();
}
