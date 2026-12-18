export function draw(canvas, theme = 0, sky = false) {
  const c = canvas.getContext("2d"),
    w = canvas.width,
    h = canvas.height;
  let seed = 722;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  function r(x, y, a, b, color) {
    c.fillStyle = color;
    c.fillRect(Math.floor(x), Math.floor(y), Math.ceil(a), Math.ceil(b));
  }
  function grad(y, b, ...colors) {
    let g = c.createLinearGradient(0, y, 0, y + b);
    colors.forEach((v, i) => g.addColorStop(i / (colors.length - 1), v));
    r(0, y, w, b, g);
  }
  function glow(x, y, size, col) {
    let g = c.createRadialGradient(x, y, 0, x, y, size);
    g.addColorStop(0, col);
    g.addColorStop(1, col.slice(0, 7) + "00");
    r(x - size, y - size, size * 2, size * 2, g);
  }
  function circle(x, y, size, col) {
    for (let i = -size; i <= size; i++) {
      let a = Math.round(Math.sqrt(size * size - i * i));
      r(x - a, y + i, 2 * a + 1, 1, col);
    }
  }
  function star(x, y, n, col) {
    r(x - n, y, 2 * n + 1, 1, col);
    r(x, y - n, 1, 2 * n + 1, col);
  }
  const dark = "#130e2b";
  if (sky) {
    grad(
      0,
      h,
      "#21184c",
      "#59309a",
      "#a454ca",
      "#ff839a",
      "#ffa782",
      "#593176",
      "#251647",
    );
    for (let i = 0; i < 180; i++)
      star(rand() * w, rand() * 88, i % 24 ? 0 : 1, "#fff4ffae");
    glow(146, 89, 73, "#ff998575");
    circle(146, 89, 24, "#ffdda2");
    for (let i = 0; i < 38; i++) {
      let x = rand() * w,
        y = 22 + rand() * 65;
      for (let j = 0; j < 5; j++)
        r(
          x + rand() * 23,
          y + rand() * 6,
          rand() * 22,
          1 + rand() * 2,
          "#fec0de36",
        );
    }
    for (let l = 0; l < 3; l++) {
      let noise = 0;
      for (let x = 0; x < w; x++) {
        noise = noise * 0.92 + (rand() - 0.5) * 4;
        let y =
          101 +
          l * 10 -
          Math.abs(x - 150) * (0.32 - l * 0.05) +
          Math.sin(x * 0.067 + l * 4) * 7 +
          noise;
        r(x, y, 1, 150, ["#80439e", "#50277b", "#321959"][l]);
      }
    }
    grad(111, 50, "#fc8fa5", "#9343a2", "#291951");
    for (let i = 0; i < 430; i++) {
      let x = rand() * w,
        y = rand() * 45;
      r(
        x,
        111 + y,
        rand() * 14,
        1,
        Math.abs(x - 141) < rand() * 40 ? "#ffd69eab" : "#5425866a",
      );
    }
    for (let x = 0; x < w; x++) {
      let y = 148 - Math.abs(x - 148) * 0.32 + Math.sin(x * 0.08) * 4;
      r(x, y, 1, 60, dark);
      if (rand() < 0.25) {
        let a = Math.floor(rand() * Math.max(0, Math.abs(x - 146) - 50) * 0.52);
        for (let j = 0; j < a; j++) {
          let b = Math.floor((j % 9) * 0.28 + j * 0.11);
          r(x - b, y - a + j, b * 2 + 1, 2, dark);
        }
      }
    }
    return;
  }
  grad(0, 245, "#211436", "#56316a", "#31204f", "#17102d");
  for (let x = 0; x < w; x += 12) {
    r(x, 0, 1, 234, "#150f2938");
    r(x + 1, 0, 1, 234, "#bd77de12");
  }
  r(0, 221, w, 14, dark);
  grad(235, 125, "#281738", "#54305c", "#281937");
  for (let i = 0; i < 9; i++) {
    r(0, 235 + i * 16, w, 2, "#160e2a");
    r(0, 237 + i * 16, w, 1, "#a459783d");
    for (let x = (i % 2) * 51; x < w; x += 102)
      r(x, 235 + i * 16, 2, 16, "#160e2a");
  }
  for (let i = 0; i < 400; i++)
    r(rand() * w, 235 + rand() * 125, rand() * 21, 1, "#100c202e");
  for (let i = 0; i < 5; i++)
    r(
      60 + i * 3,
      246 + i * 3,
      360 - i * 6,
      103 - i * 6,
      ["#170e26", "#7f416b", "#522952", "#8a416c", "#43204a"][i],
    );
  // Panoramic windows
  for (let x of [-10, 401]) {
    r(x - 5, 33, 99, 146, dark);
    c.save();
    c.beginPath();
    c.rect(x, 38, 89, 131);
    c.clip();
    grad(38, 129, "#271961", "#613db6", "#e668b6", "#ff9e88");
    for (let i = 0; i < 55; i++)
      star(x + rand() * 89, rand() * 73 + 38, i % 12 ? 0 : 1, "#ffe7fe");
    circle(x + 54, 68, 10, "#ffe3bb");
    circle(x + 58, 65, 9, "#5334a1");
    for (let l = 0; l < 3; l++)
      for (let j = x; j < x + 89;) {
        let a = 7 + rand() * 13,
          y = 89 + rand() * 36 + l * 17,
          col = ["#6c398c", "#392469", "#211743"][l];
        r(j, y, a, 90, col);
        r(j + 3, y - 4, a / 2, 5, col);
        r(j + 4, y - 13, 1, 10, col);
        r(j + 4, y - 13, 1, 1, "#ff759d");
        for (let k = j + 2; k < j + a - 2; k += 4)
          for (let t = y + 3; t < 169; t += 5)
            if (rand() > 0.5)
              r(k, t, 2, 2, rand() > 0.45 ? "#ffab9b" : "#9361e5");
        j += a;
      }
    for (let a = 0; a < 4; a++) r(x + a * 29, 37, 4, 140, dark);
    r(x, 88, 95, 4, dark);
    c.restore();
    r(x - 7, 171, 103, 7, "#160e25");
    r(x - 6, 171, 101, 2, "#b26499");
  }
  // shelf and books
  r(402, 181, 80, 54, dark);
  for (let i = 0; i < 2; i++) {
    r(404, 201 + 25 * i, 80, 4, "#774162");
    for (let x = 408; x < 478; x += 6) {
      let a = 7 + rand() * 12;
      r(
        x,
        201 + 25 * i - a,
        5,
        a,
        ["#573173", "#af587d", "#433568", "#c68684"][Math.floor(rand() * 4)],
      );
    }
  }
  function plant(x, y, s) {
    r(x - s, y, 2 * s, s * 1.6, dark);
    r(x - s + 2, y + 2, 2 * s - 4, s * 1.6 - 4, "#854266");
    r(x - s, y, 2 * s, 4, "#d07a88");
    for (let i = 0; i < 18; i++) {
      let a = (rand() - 0.5) * 2.7,
        b = s * (1 + rand() * 2.8),
        col = ["#322858", "#355072", "#377170", "#49927f"][i % 4];
      for (let j = 0; j < b; j++) {
        let t = j / b,
          q = Math.sin(t * 3.14) * s * 0.25;
        r(
          x + Math.sin(a) * j - q,
          y - j * Math.cos(a) + t * t * s * 0.55,
          q * 2 + 1,
          2,
          col,
        );
      }
    }
  }
  plant(30, 215, 15);
  plant(455, 257, 14);
  plant(414, 160, 6);
  for (let x of [81, 399]) {
    r(x - 2, 12, 4, 190, dark);
    r(x - 1, 38, 2, 127, "#ff92dc");
    glow(x, 104, 69, "#fa52ff55");
  }
  // string lights
  for (let x = 0; x < w; x++) {
    let y = 4 + 14 * Math.abs(Math.sin((x * Math.PI) / 160));
    r(x, y, 1, 2, dark);
    if (x % 18 === 5) {
      r(x - 1, y, 3, 5, dark);
      glow(x, y + 6, 16, "#ff934d99");
      circle(x, y + 6, 2, "#ffb26e");
      r(x - 1, y + 5, 3, 3, "#fff4ac");
    }
  }
  for (let x of [0, 67, 403, 472])
    for (let j = 0; j < 5; j++) {
      let len = 10 + rand() * 55;
      for (let y = 0; y < len; y += 4)
        r(
          x + j * 4 + rand() * 4,
          y,
          4,
          6,
          rand() > 0.52 ? "#214149" : "#326061",
        );
    }
  // floor lamps
  for (let x of [72, 408]) {
    r(x - 2, 193, 4, 55, dark);
    r(x - 10, 246, 20, 3, dark);
    glow(x, 210, 47, "#ff826989");
    for (let j = 0; j < 19; j++)
      r(
        x - 9 - j * 0.24,
        188 + j,
        18 + j * 0.48,
        1,
        j < 16 ? "#ffb276" : "#ff7386",
      );
    glow(x, 200, 23, "#ffed9388");
  }
}
