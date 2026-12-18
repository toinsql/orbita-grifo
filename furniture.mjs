// Pixel furniture with 2:1 floor diamonds. The origin is the centre of the tile.
import { writeFileSync } from "node:fs";
import { deflateSync, crc32 } from "node:zlib";
const w = 64,
  h = 80,
  row = 4 * w + 1;
let pixels;
function dot(x, y, c) {
  if (x >= 0 && x < w && y >= 0 && y < h)
    pixels.writeUInt32BE(c * 256 + 255, y * row + 1 + x * 4);
}
function panel(a, b, c, d, z, color) {
  const pt = (x, y, k) => [32 + x - y, 63 + (x + y) / 2 - k];
  const [top, left, right, edge] = color;
  const tile = (v, col) => {
    for (let i = 0; i < v.length; i++) {
      const [x, y] = v[i],
        [x1, y1] = v[(i + 1) % v.length],
        n = Math.max(Math.abs(x1 - x), Math.abs(y1 - y));
      for (let t = 0; t <= n; t++)
        dot(
          Math.round(x + ((x1 - x) * t) / n),
          Math.round(y + ((y1 - y) * t) / n),
          edge || 0x3f2540,
        );
    }
    for (
      let y = Math.floor(Math.min(...v.map((p) => p[1]))) + 1;
      y < Math.max(...v.map((p) => p[1]));
      y++
    ) {
      let xs = [];
      v.forEach(([x0, y0], i) => {
        let [x1, y1] = v[(i + 1) % v.length];
        if (y0 <= y != y1 <= y)
          xs.push(x0 + ((y - y0) * (x1 - x0)) / (y1 - y0));
      });
      for (let x = Math.floor(Math.min(...xs)) + 1; x < Math.max(...xs); x++)
        dot(x, y, col);
    }
  };
  const [lo, hi] = z,
    A = pt(a, b, hi),
    B = pt(c, b, hi),
    C = pt(c, d, hi),
    D = pt(a, d, hi),
    F = pt(c, d, lo);
  tile([D, C, F, pt(a, d, lo)], left);
  tile([C, B, pt(c, b, lo), F], right);
  tile([A, B, C, D], top);
}
const wood = [0xffcf88, 0xbf6e50, 0x904054],
  dark = [0x614058, 0x432f48, 0x32253c],
  blue = [0x83cbd1, 0x4796a4, 0x345d7d],
  cream = [0xffefd2, 0xefad86, 0xc27b70],
  gold = [0xffef73, 0xffae38, 0xd76a40],
  leaf = [0x91d975, 0x4ba66d, 0x277264, 0x244044];
function piece(i) {
  pixels = Buffer.alloc(h * row);
  const box = panel;
  if (i === 1) {
    box(-7, -7, 7, 7, [0, 15], cream);
    box(-9, -9, 9, 9, [13, 18], wood);
    box(-7, -7, 7, 7, [18, 19], dark);
    for (let k = 0; k < 5; k++) {
      let x = [0, -9, 8, -2, 4][k],
        y = [-6, 2, -2, 8, 4][k],
        z = [51, 39, 43, 36, 30][k];
      box(x / 2 - 1, y / 2 - 1, x / 2 + 1, y / 2 + 1, [18, z], leaf);
      box(x - 5, y - 4, x + 5, y + 4, [z - 9, z], leaf);
      box(x - 3, y - 3, x + 3, y + 3, [z, z + 3], leaf);
    }
  }
  if (i === 2) {
    box(-13, -12, 13, 12, [0, 5], dark);
    box(-14, -13, 14, 13, [4, 13], blue);
    box(-14, -14, 14, -8, [10, 31], blue);
    box(-14, -9, -9, 13, [10, 21], blue);
    box(-9, -7, 9, 13, [11, 16], cream);
    box(-7, -7, 4, -2, [16, 26], gold);
    box(9, -9, 14, 13, [10, 21], blue);
  }
  if (i === 3) {
    for (let x of [-10, 8])
      for (let y of [-9, 7]) box(x, y, x + 3, y + 3, [0, 13], dark);
    box(-14, -13, 14, 13, [12, 16], wood);
    box(-9, -5, 0, 5, [16, 18], blue);
    box(-9, -3, 0, 7, [18, 20], cream);
    box(4, -6, 9, -1, [16, 23], gold);
  }
  if (i === 4) {
    box(-12, -8, 12, 8, [0, 29], dark);
    box(-12, -8, 12, 8, [29, 32], wood);
    for (let x of [-10, 2]) {
      box(x, 8, x + 8, 9, [5, 15], blue);
      box(x + 2, 9, x + 6, 10, [8, 12], dark);
      box(x + 2, 8, x + 6, 9, [19, 23], cream);
    }
    box(-8, -5, 4, 5, [32, 34], dark);
    box(-4, -1, 0, 2, [34, 35], gold);
  }
  if (i === 5) {
    box(-9, -8, 9, 8, [0, 4], wood);
    box(-2, -2, 2, 2, [4, 32], gold);
    box(-10, -10, 10, 10, [28, 37], gold);
    box(-8, -8, 8, 8, [37, 44], cream);
  }
  const head = Buffer.alloc(13);
  head.writeUInt32BE(w);
  head.writeUInt32BE(h, 4);
  head[8] = 8;
  head[9] = 6;
  function chunk(type, b) {
    const t = Buffer.from(type),
      s = Buffer.alloc(4),
      crc = Buffer.alloc(4);
    s.writeUInt32BE(b.length);
    crc.writeUInt32BE(crc32(Buffer.concat([t, b])));
    return Buffer.concat([s, t, b, crc]);
  }
  const data = Buffer.concat([
    Buffer.from("89504e470d0a1a0a", "hex"),
    chunk("IHDR", head),
    chunk("IDAT", deflateSync(pixels)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
  for (const root of ["public", "phone/assets"])
    writeFileSync(root + "/prop" + i + ".png", data);
}
for (let i = 1; i <= 5; i++) piece(i);
