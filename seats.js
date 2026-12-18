import maps from "./phone/assets/layout.json";
export function layout(index) {
  const [col, row, [left, top, w, h], ...points] = maps[index];
  const movie = col === -1,
    W = movie ? 1536 : 512,
    H = movie ? 1024 : 1024 / 3;
  const x = (v) => (v / W) * 100 + "%",
    y = (v) => (v / H) * 100 + "%";
  const seats = points.slice(0, points.length / 2).flatMap((line, r) =>
    line.map((center) => ({
      left: x(center),
      top: y(points[points.length / 2 + r]),
      width: x(movie ? 104 + r * 14 : 60 + r * 5),
      height: y(movie ? 95 + r * 14 : 48 + r * 4),
    })),
  );
  return {
    seats,
    tv: { left: x(left), top: y(top), width: x(w), height: y(h) },
    art: movie
      ? { backgroundImage: "url('/cinema.png')", backgroundSize: "100% 100%" }
      : {
          backgroundPosition: col * 50 + "% " + row * 50 + "%",
          backgroundSize: "300% 300%",
          backgroundImage: "url('/rooms.png')",
        },
  };
}
