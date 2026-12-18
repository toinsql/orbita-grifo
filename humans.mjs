// Units are pixels in world space. Each opaque surface sample is projected
// orthographically with a 30 degree elevation, then quantized and depth-tested.
import { deflateSync, crc32 } from "node:zlib";
import { writeFileSync } from "node:fs";
const W = 48,
  H = 80,
  pi = Math.PI;
const skin = [0xffbd89, 0x98563d, 0xe9aa72, 0xffd2ae, 0xc37a51, 0x864934];
const hair = [0x41263c, 0x352033, 0xe37b40, 0xf4ce7f, 0x393451, 0x482446];
const shirts = [0x966ced, 0xe44e59, 0x30aa92, 0x4f86db, 0xffb444, 0x32344b];
const ink = 0x211831,
  white = 0xfff7e8;
const shade = (c, k) =>
  [16, 8, 0].reduce(
    (v, n) =>
      v * 256 + Math.max(0, Math.min(255, Math.round(((c >> n) & 255) * k))),
    0,
  );
function body(a, shirt, hat, stride) {
  const s = skin[a],
    h = hair[a],
    j = shirts[shirt],
    parts = [];
  const shape = (x, y, z, w, d, l, c, p = 2) =>
    parts.push([x, y, z, w / 2, d / 2, l / 2, c, p]);
  const box = (...args) => shape(...args, 5);
  // Jacket, hood, zipper and cuffs.
  box(0, 0, 25, 17, 12, 7, 0x29304e);
  box(0, 0, 36, 19, 14, 21, j);
  box(0, 0, 27, 20, 14, 3, shade(j, 0.67));
  box(0, -7.1, 37, 1.2, 0.9, 17, white);
  box(0, -7, 44, 8, 2, 6, white);
  box(-5, -7.3, 39, 4, 1, 4, white);
  box(-5, -8, 39, 2, 1, 2, j);
  shape(0, 4, 44, 23, 14, 12, shade(j, 0.8));
  for (const i of [-1, 1]) {
    const t = i * stride;
    box(i * 4.9, t * 2, 18, 8.7, 10, 12, 0x343650);
    box(i * 5.2, t * 5, 10 + Math.max(0, t * 2), 8, 9, 12, 0x39405c);
    box(i * 5.4, t * 5, 7 + Math.max(0, t * 2), 8.5, 9, 3, 0x525879);
    const shoe = (x, y, z, w, d, l, c) =>
      box(i * 5.5 + x, t * 6 + y, z + Math.max(0, t * 2), w, d, l, c);
    shoe(0, -2, 2, 9, 15, 3, ink);
    shoe(0, -2.4, 3.1, 9.4, 15, 2.5, white);
    shoe(0, -2.4, 5, 9, 14, 4.6, 0xebe0d4);
    shoe(i * 3.9, -2, 5, 1.7, 7, 2, j);
    shoe(0, -3, 7, 5, 2, 1, ink);
    const arm = (x, y, z, w, d, l, c) => box(x * i, y, z, w, d, l, c);
    arm(11, 0, 39, 7.5, 10, 13, j);
    arm(11.5, -t * 3, 33, 7, 9, 9, shirt % 2 ? white : j);
    arm(11.5, -t * 4, 29, 7, 9, 3, shade(j, 0.68));
    shape(i * 11.5, -t * 4 - 1, 26, 6, 7, 8, s);
    box(i * 4, -7.6, 40, 1, 1, 7, white);
  }
  box(0, 0, 49, 10, 8, 10, s);
  // Head and ears
  shape(0, 0, 59, 24, 21, 23, s, 3.1);
  shape(0, -2, 54, 20, 17, 13, s, 3);
  for (const i of [-1, 1]) {
    shape(12 * i, 0, 57, 4.8, 5, 6, s);
    shape(i * 12.4, -2, 57, 2.6, 2, 3, shade(s, 0.77));
    box(i * 5, -10.25, 58, 4.2, 2, 5.5, white);
    box(i * 4.7, -11.4, 58, 3, 1.6, 5, ink);
    box(i * 4.7 + 0.4, -12.2, 59, 1.3, 1, 1.5, white);
    box(i * 5, -10.5, 62, 5, 1.8, 1.8, h);
    box(i * 8, -9.5, 54.6, 3, 1.2, 1.6, shade(s, 0.86));
  }
  shape(0, -11, 55.5, 3, 3.5, 3, s);
  box(0, -10.9, 52.5, 4, 1.5, 1, 0x713c3b);
  shape(0, 1, 66, 27, 24, 16, h, 3);
  shape(0, 6, 60, 25, 14, 20, h, 3);
  for (const i of [-1, 1]) shape(11 * i, 1, 62, 5, 15, 15, h);
  if (a === 1 || a === 5) {
    for (let i = 0; i < 12; i++) {
      const u = (i * pi) / 6;
      shape(
        11 * Math.cos(u),
        10 * Math.sin(u),
        67 + Math.sin(u * 3),
        9,
        9,
        10,
        h,
      );
    }
    if (a === 5) for (let i of [-1, 1]) shape(i * 11, 6, 70, 13, 14, 13, h);
  } else {
    for (let i = 0; i < 6; i++) {
      const x = -10 + i * 4;
      shape(x, -8, 65 + (i % 3), 7, 8, 7 + (i % 2) * 3, h);
      shape(x + 1, -3, 71, 7, 13, 7 + (i % 2), shade(h, 1.07));
    }
    if (a === 2 || a === 3) {
      shape(0, 8, 52, 27, 11, 30, h, 3);
      for (const i of [-1, 1]) shape(12 * i, 1, 53, 6, 14, 26, h);
    }
    if (a === 4) shape(0, 8, 71, 15, 15, 13, h);
  }
  if (hat === 1) {
    shape(0, 1, 70, 32, 30, 16, j, 3);
    box(0, -12, 67, 29, 19, 2.6, shade(j, 0.8));
    box(0, -13, 72, 5, 3, 5, white);
  }
  if (hat === 2) {
    for (const i of [-1, 1]) {
      box(i * 14, 0, 65, 3, 4, 15, ink);
      shape(i * 14, 0, 58, 7, 12, 14, ink, 3);
      shape(i * 17, 0, 58, 3, 9, 10, j, 3);
      shape(i * 18.5, 0, 58, 1, 4, 4, white);
    }
    shape(0, 0, 73, 29, 6, 6, ink);
  }
  if (hat === 3) {
    for (let i of [-1, 1]) {
      box(i * 5, -11, 58, 9, 3.5, 6.5, 0x211a38);
      box(i * 5 - 1, -13, 59, 5, 1, 1, 0x9eabcc);
      box(i * 10, -5, 59, 2, 12, 2, ink);
    }
    box(0, -12, 59, 4, 1, 1, ink);
  }
  return parts;
}
function project(parts, dir) {
  const z = new Float32Array(W * H).fill(-Infinity),
    out = new Uint32Array(W * H);
  const u = ((dir - 4) * -pi) / 4,
    c = Math.cos(u),
    s = Math.sin(u),
    k = Math.sqrt(0.75);
  // nearest intersection of each camera ray with each convex solid
  for (const [x, y, h, a, b, d, col, p] of parts) {
    const cx = x * c - y * s,
      cy = x * s + y * c,
      px = W / 2 + cx,
      py = 73 - k * h - cy * 0.5;
    const width = Math.abs(c) * a + Math.abs(s) * b,
      height = k * d + 0.5 * (Math.abs(c) * b + Math.abs(s) * a);
    const power = (x) => (p === 2 ? x * x : Math.abs(x) ** p);
    for (
      let row = Math.max(0, Math.floor(py - height));
      row < Math.min(H, py + height);
      row++
    )
      for (
        let i = Math.max(0, Math.floor(px - width));
        i < Math.min(W, px + width);
        i++
      ) {
        const X = i + 0.5 - px,
          Y = py - row - 0.5,
          idx = row * W + i,
          base = h * 0.5 - cy * k;
        const ray = (t) => {
          const v = Y * 0.5 - t * k;
          return [
            (X * c + v * s) / a,
            (v * c - X * s) / b,
            (Y * k + t * 0.5) / d,
          ];
        };
        const test = (t) => {
          const [l, m, n] = ray(t);
          return power(l) + power(m) + power(n);
        };
        let lo = -Math.max(a, b, d) * 1.8,
          hi = -lo;
        if (base + hi < z[idx]) continue;
        for (let j = 0; j < 7; j++) {
          const l = lo + (hi - lo) / 3,
            r = hi - (hi - lo) / 3;
          if (test(l) < test(r)) hi = r;
          else lo = l;
        }
        let t = (lo + hi) / 2;
        if (test(t) > 1) continue;
        hi = Math.max(a, b, d) * 1.8;
        for (let j = 0; j < 7; j++) {
          const m = (t + hi) * 0.5;
          if (test(m) < 1) t = m;
          else hi = m;
        }
        if (base + t < z[idx]) continue;
        const [nx, ny, nz] = ray(t).map(
          (v, i) => (Math.sign(v) * Math.abs(v) ** (p - 1)) / [a, b, d][i],
        );
        const sun =
          (-(nx * c - ny * s) * 0.42 - (ny * c + nx * s) * 0.39 + nz * 0.77) /
          Math.hypot(nx, ny, nz);
        const light =
          sun > 0.71
            ? 1.17
            : sun > 0.3
              ? 1
              : sun > -0.05
                ? 0.86
                : sun > -0.55
                  ? 0.71
                  : 0.57;
        out[idx] = shade(col, light);
        z[idx] = base + t;
      }
  }
  const result = Buffer.alloc(W * H * 4);
  for (let idx = 0; idx < out.length; idx++) {
    const adj = [idx - W, idx + W, idx + 1, idx - 1];
    let col = out[idx];
    if (!col) {
      if (!adj.some((n) => out[n])) continue;
      col = ink;
    } else if (adj.some((n) => z[n] - z[idx] > 5)) col = shade(col, 0.55);
    result.writeUInt32BE((col * 256 + 255) >>> 0, idx * 4);
  }
  return result;
}
function chunk(type, b) {
  const t = Buffer.from(type),
    s = Buffer.alloc(4),
    crc = Buffer.alloc(4);
  s.writeUInt32BE(b.length);
  crc.writeUInt32BE(crc32(Buffer.concat([t, b])));
  return Buffer.concat([s, t, b, crc]);
}
function png(w, h, data) {
  const head = Buffer.alloc(13);
  head.writeUInt32BE(w);
  head.writeUInt32BE(h, 4);
  head[8] = 8;
  head[9] = 6;
  return Buffer.concat([
    Buffer.from("89504e470d0a1a0a", "hex"),
    chunk("IHDR", head),
    chunk("IDAT", deflateSync(data)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}
for (const stride of [0, 1, -1]) {
  const w = W * 48,
    h = H * 24,
    row = w * 4 + 1,
    pixels = Buffer.alloc(h * row);
  for (let avatar = 0; avatar < 6; avatar++)
    for (let shirt = 0; shirt < 6; shirt++)
      for (let hat = 0; hat < 4; hat++) {
        const parts = body(avatar, shirt, hat, stride);
        for (let dir = 0; dir < 8; dir++) {
          const buf = project(parts, dir);
          for (let y = 0; y < H; y++)
            buf.copy(
              pixels,
              ((hat * 6 + shirt) * H + y) * row +
                1 +
                (avatar * 8 + dir) * W * 4,
              y * W * 4,
              (y + 1) * W * 4,
            );
        }
      }
  const data = png(w, h, pixels);
  writeFileSync("public/people" + stride + ".png", data);
  if (!stride) writeFileSync("phone/assets/people.png", data);
}
