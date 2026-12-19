import { chromium } from "playwright";
import { readFileSync, writeFileSync } from "node:fs";
const browser = await chromium.launch({
  executablePath:
    process.env.CHROMIUM ||
    (process.platform === "win32"
      ? "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"
      : undefined),
});
try {
  const page = await browser.newPage();
  const svg = readFileSync("public/planet.svg", "utf8");
  const sizes = [16, 24, 32, 48, 64, 128, 256, 512];
  const bitmaps = await page.evaluate(
    async ({ svg, sizes }) => {
      const img = new Image();
      img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
      await img.decode();
      return sizes.map((n) => {
        const c = document.createElement("canvas");
        c.width = c.height = n;
        c.getContext("2d").drawImage(img, 0, 0, n, n);
        return c.toDataURL().split(",")[1];
      });
    },
    { svg, sizes },
  );
  const images = bitmaps.map((b) => Buffer.from(b, "base64"));
  writeFileSync("desktop/icon.svg", svg);
  writeFileSync("desktop/ui/icon.png", images.pop());
  for (const path of ["native/planet.png", "phone/res/drawable/planet.png"])
    writeFileSync(path, images.at(-1));
  const header = Buffer.alloc(6 + 16 * images.length);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(images.length, 4);
  let offset = header.length;
  images.forEach((image, i) => {
    const p = 6 + i * 16;
    header[p] = header[p + 1] = sizes[i] % 256;
    header.writeUInt16LE(1, p + 4);
    header.writeUInt16LE(32, p + 6);
    header.writeUInt32LE(image.length, p + 8);
    header.writeUInt32LE(offset, p + 12);
    offset += image.length;
  });
  for (const path of ["native/icon.ico", "desktop/icon.ico"])
    writeFileSync(path, Buffer.concat([header, ...images]));
} finally {
  await browser.close();
}
