/**
 * A PORTRAIT IN PIECES (R-FX-FABLE-01): the outline of a minion's painting, cut into flat pieces that can be moved on their own. Pure
 * geometry, worked out once. Units: a card 118 wide, its centre at 0, 0 (`FACE` is the painting inside the frame).
 */
export type Poly = Float32Array;
/** Half the size of the painting's opening in the frame. */
export const FACE = { x: 53, y: 70 } as const;
const TAU = Math.PI * 2;

/** The whole painting. */
export const OVAL: Poly = Float32Array.from({ length: 80 }, (_, i) => { const a = (TAU * (i >> 1)) / 40; return i & 1 ? Math.sin(a) * FACE.y : Math.cos(a) * FACE.x; });

/** What is left of `p` on the side of a line where nx*x + ny*y <= d. */
export function cut(p: Poly, nx: number, ny: number, d: number): Poly {
  const out: number[] = [], n = p.length;
  for (let i = 0; i < n; i += 2) {
    const x = p[i]!, y = p[i + 1]!, X = p[(i + 2) % n]!, Y = p[(i + 3) % n]!, a = nx * x + ny * y - d, b = nx * X + ny * Y - d;
    if (a <= 0) out.push(x, y);
    if (a < 0 !== b < 0) { const v = a / (a - b); out.push(x + (X - x) * v, y + (Y - y) * v); }
  }
  return Float32Array.from(out);
}
export function middle(p: Poly): [number, number] {
  let x = 0, y = 0;
  for (let i = 0; i < p.length; i += 2) { x += p[i]!; y += p[i + 1]!; }
  return [(x * 2) / p.length, (y * 2) / p.length];
}
/** Strips between the lines nx*x + ny*y = d[0], d[1], ... */
export function strips(nx: number, ny: number, d: readonly number[]): Poly[] {
  return Array.from({ length: d.length + 1 }, (_, i) => {
    let p = OVAL;
    if (i > 0) p = cut(p, -nx, -ny, -d[i - 1]!);
    return i < d.length ? cut(p, nx, ny, d[i]!) : p;
  });
}
/** One piece round each seed point. */
export function shatter(seeds: readonly (readonly [number, number])[]): Poly[] {
  return seeds.map(([x, y], i) => seeds.reduce<Poly>((p, [X, Y], j) => (i === j ? p : cut(p, X - x, Y - y, (X * X + Y * Y - x * x - y * y) / 2)), OVAL));
}
