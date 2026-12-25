// Cutting the screen into pieces. A piece is a convex polygon: a list of [x, y]. Pure, so it can be tested.
export const area = (p) => Math.abs(p.reduce((sum, [x, y], i) => { const [u, v] = p[(i + 1) % p.length]; return sum + x * v - u * y; }, 0)) / 2;
export const centre = (p) => [0, 1].map((k) => p.reduce((sum, at) => sum + at[k], 0) / p.length);

/** Cuts along the line through (x, y) that points in direction (dx, dy). Gives one or two pieces. */
export function cut(p, x, y, dx, dy, smallest = 0.0015) {
  const side = p.map(([u, v]) => dx * (v - y) - dy * (u - x)), left = [], right = [];
  p.forEach((a, i) => {
    const b = p[(i + 1) % p.length], s = side[i], t = side[(i + 1) % p.length];
    if (s >= 0) left.push(a); if (s <= 0) right.push(a);
    if (s * t < 0) { const k = s / (s - t), at = [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]; left.push(at); right.push(at); }
  });
  const good = (q) => q.length > 2 && area(q) > smallest;
  return good(left) && good(right) ? [left, right] : [p];
}
/** Does the stroke from a to b touch this piece? */
export function touches(p, [ax, ay], [bx, by]) {
  for (let i = 0; i <= 40; i++) { const x = ax + (bx - ax) * i / 40, y = ay + (by - ay) * i / 40; if (inside(p, x, y)) return true; }
  return false;
}
export function inside(p, x, y) {
  let sign = 0;
  for (let i = 0; i < p.length; i++) { const [a, b] = p[i], [c, d] = p[(i + 1) % p.length], s = Math.sign((c - a) * (y - b) - (d - b) * (x - a)); if (s && sign && s !== sign) return false; sign ||= s; }
  return true;
}
/** The whole screen as columns x rows tiles. The screen is 2 high and 2 * aspect wide, with the middle at 0, 0. */
export function grid(columns, rows, aspect) {
  const w = 2 * aspect / columns, h = 2 / rows, all = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < columns; c++) { const x = -aspect + c * w, y = -1 + r * h; all.push([[x, y], [x + w, y], [x + w, y + h], [x, y + h]]); }
  return all;
}
