// Eight neighbours. A diagonal cannot cross the corner of a solid cell.
module.exports = function route(room, id, goal) {
  const start = room.people[id]?.pos;
  if (!start) return [];
  const index = (x, y) => x + 10 * y;
  const blocked = new Set(Object.keys(room.furniture || {}).map(Number));
  for (const p of Object.values(room.people))
    if (p.id !== id && p.pos) blocked.add(index(p.pos.x, p.pos.y));
  const free = (x, y) =>
    x >= 0 && x < 10 && y >= 0 && y < 10 && !blocked.has(index(x, y));
  if (!free(goal.x, goal.y)) return [];
  const cost = new Map([[index(start.x, start.y), 0]]);
  const open = [{ ...start, path: [], g: 0, f: 0 }];
  while (open.length) {
    open.sort((a, b) => b.f - a.f);
    const node = open.pop();
    if (node.x === goal.x && node.y === goal.y) return node.path;
    for (let dx = -1; dx <= 1; dx++)
      for (let dy = -1; dy <= 1; dy++) {
        const x = node.x + dx,
          y = node.y + dy;
        if (!free(x, y) || (dx && dy && (!free(node.x, y) || !free(x, node.y))))
          continue;
        const g = node.g + Math.hypot(dx, dy),
          key = index(x, y);
        if (g >= (cost.get(key) ?? Infinity)) continue;
        cost.set(key, g);
        open.push({
          x,
          y,
          g,
          f: g + Math.hypot(goal.x - x, goal.y - y),
          path: [...node.path, { x, y }],
        });
      }
  }
  return [];
};
