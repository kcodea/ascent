import { L, R, TAU, clamp, eBack, sst } from './math';
import { CD } from './shaders';

/** THE TABLE, CUT INTO PIECES once, the same way every time: how they fall when it breaks and how they float home. */
export const CX = 806;
export const CY = 391;
/** The two blue crystals painted on the board's rim. */
export const GEMS = [[812, 147], [1337, 383]] as const;
const HX = [270, 1342] as const, HY = [152, 634] as const;
type P2 = [number, number];
/** The one big crack: where it runs, when it reaches a point, how much light gets through there, how wide it is. */
export const crackY = (x: number): number => CY + 2 + 26 * Math.sin((x - CX) * 0.0105 + 0.6) + 15 * Math.sin((x - CX) * 0.027 + 2);
export const crackT = (x: number, y: number): number => { const d = Math.abs(y - crackY(x)); return (0.52 * Math.abs(x - CX)) / 520 + 0.95 * Math.pow(Math.min(1, d / 225), 0.8); };
const crackWd = (x: number, y: number): number => {
  const ax = Math.abs(x - CX) / 545, d = Math.abs(y - crackY(x)), a = Math.max(0, 1 - ax);
  return Math.max(15 * Math.pow(a, 1.25) * Math.exp((-d * d) / 900), 6 * Math.pow(a, 0.7) * Math.pow(Math.max(0, 1 - d / 185), 1.6) * (0.55 + 0.45 * Math.sin(x * 0.023 + 1) * Math.sin(y * 0.031 + x * 0.006)));
};
export interface Piece {
  i: number; x: number; y: number; l: Float32Array; n: number; r: number; g: number; crumb: boolean; th: number;
  w: Float32Array; cw: Float32Array; hc: number; wc: number; o: number;
}
export interface Pose { x: number; y: number; z: number; rx: number; ry: number; rz: number; b: number; v: number; since: number; p: Piece }

/** Cells that get bigger away from the middle, with rough edges both neighbours share, plus crumbs. */
export function cutTable(): Piece[] {
  const pts: P2[] = [[CX + 6, CY - 4]];
  ([[7, 62, 40], [11, 150, 88], [15, 275, 138], [17, 410, 190], [16, 520, 238]] as const).forEach(([n, rx, ry], k) => {
    for (let i = 0; i < n; i++) { const a = ((i + 0.5 * (k & 1) + 0.62 * (R(i, 900 + k) - 0.5)) / n) * TAU, q = 1 + 0.26 * (R(i, 910 + k) - 0.5); pts.push([CX + Math.cos(a) * rx * q, CY + Math.sin(a) * ry * q]); }
  });
  pts.push([300, 180], [1310, 190], [300, 605], [1310, 605]);
  for (let i = 0; i < 15; i++) { const x = 300 + i * 72 + 18 * (R(i, 941) - 0.5); for (const e of [-1, 1]) pts.push([x + e * 13, crackY(x + e * 13) + e * (21 + 13 * R(i, 942 + e))]); }
  const P = pts.filter((p, i) => i >= pts.length - 34 || Math.abs(p[1] - crackY(p[0])) > 52)
    .filter((p) => p[0] > HX[0] - 10 && p[0] < HX[1] + 10 && p[1] > HY[0] - 10 && p[1] < HY[1] + 10);
  const memo = new Map<string, P2[]>(), key = (p: P2): string => `${Math.round(p[0] * 4)},${Math.round(p[1] * 4)}`;
  const rough = (a: P2, b: P2): P2[] => {
    const ka = key(a), kb = key(b);
    if (ka === kb) return [];
    const f = ka < kb, k = f ? `${ka}|${kb}` : `${kb}|${ka}`;
    let o = memo.get(k);
    if (!o) {
      const [p, q] = f ? [a, b] : [b, a], dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy), n = Math.max(1, Math.min(6, Math.round(l / 17)));
      const edge = (Math.abs(dx) < 0.01 && (p[0] <= HX[0] + 0.1 || p[0] >= HX[1] - 0.1)) || (Math.abs(dy) < 0.01 && (p[1] <= HY[0] + 0.1 || p[1] >= HY[1] - 0.1));
      const sd = Math.round(p[0] * 7 + p[1] * 13 + q[0] * 3);
      o = [];
      for (let i = 1; i < n; i++) { const t = i / n + (0.2 * (R(sd, i) - 0.5)) / n, h = edge ? 0 : (R(sd, i + 40) - 0.5) * Math.min(17, l * 0.24); o.push([p[0] + dx * t - (dy / l) * h, p[1] + dy * t + (dx / l) * h]); }
      memo.set(k, o);
    }
    return f ? o : [...o].reverse();
  };
  const out: { v: P2[]; crumb: boolean }[] = [];
  P.forEach((c, i) => {
    let g: P2[] = [[HX[0], HY[0]], [HX[1], HY[0]], [HX[1], HY[1]], [HX[0], HY[1]]];
    P.forEach((q, j) => {
      if (i === j) return;
      const mx = (c[0] + q[0]) / 2, my = (c[1] + q[1]) / 2, nx = q[0] - c[0], ny = q[1] - c[1], sd = (p: P2): number => (p[0] - mx) * nx + (p[1] - my) * ny, o: P2[] = [];
      g.forEach((p, k) => {
        const r = g[(k + 1) % g.length]!, a = sd(p), b = sd(r);
        if (a <= 0) o.push(p);
        if ((a < 0 && b > 0) || (a > 0 && b < 0)) { const t = a / (a - b); o.push([p[0] + (r[0] - p[0]) * t, p[1] + (r[1] - p[1]) * t]); }
      });
      g = o;
    });
    const v: P2[] = [];
    g.forEach((p, k) => { const r = g[(k + 1) % g.length]!; if (key(p) !== key(r)) v.push(p, ...rough(p, r)); });
    if (v.length > 2) out.push({ v, crumb: false });
  });
  for (let i = 0; i < 64; i++) {
    const a = R(i, 921) * TAU, q = Math.pow(R(i, 922), 0.6), x = CX + Math.cos(a) * 470 * q, y = CY + Math.sin(a) * 200 * q, z = 5 + 11 * R(i, 923) * R(i, 924), n = 4 + (i & 1), v: P2[] = [];
    for (let j = 0; j < n; j++) { const b = (j / n) * TAU + R(i, 930 + j) * 0.7; v.push([x + Math.cos(b) * z * (0.7 + 0.6 * R(i, 940 + j)), y + Math.sin(b) * z * (0.7 + 0.6 * R(i, 950 + j))]); }
    out.push({ v, crumb: true });
  }
  const all = out.map(({ v, crumb }, i): Piece => {
    let x = 0, y = 0, A = 0;
    v.forEach((p, k) => { const r = v[(k + 1) % v.length]!, c = p[0] * r[1] - r[0] * p[1]; A += c; x += (p[0] + r[0]) * c; y += (p[1] + r[1]) * c; });
    x /= 3 * A; y /= 3 * A;
    const l = new Float32Array(v.length * 2);
    v.forEach((p, k) => { l[k * 2] = p[0] - x; l[k * 2 + 1] = p[1] - y; });
    return {
      i, x, y, l, n: v.length, crumb, o: 0, r: Math.min(1.2, Math.hypot((x - CX) / 520, (y - CY) / 225)), g: Math.min(...GEMS.map(([gx, gy]) => Math.hypot(x - gx, y - gy))),
      th: crumb ? 9 : 26 + 8 * R(i, 961), w: Float32Array.from(v, (p) => crackT(p[0], p[1])), cw: Float32Array.from(v, (p) => crackWd(p[0], p[1])),
      hc: crumb ? 6 : Math.max(9, Math.sqrt(Math.abs(A) / 2) * 0.8), wc: crackT(x, y),
    };
  });
  const big = all.filter((p) => !p.crumb).sort((a, b) => a.g - b.g);
  big.forEach((p, k) => { p.o = k / (big.length - 1); });
  return all;
}
const GONE = -9000;
/** Falling: `f` = ms since the break. Fills `q`. Returns false while the piece still holds. */
export function fall(p: Piece, f: number, q: Pose): boolean {
  const near = 1 - Math.min(1, p.r), d = p.crumb ? R(p.i, 971) * 90 + p.r * 110 : p.wc * 165 + 55 * R(p.i, 970) * (p.wc > 0.15 ? 1 : 0), b = (f - d) / 1000;
  q.b = b; q.v = 1; q.since = 0;
  if (b <= 0) { q.z = p.crumb ? GONE : 0; return false; }
  const v = p.crumb ? 1300 + 1700 * R(p.i, 972) : L(60, 1500, Math.exp(-p.wc * 3.2)) * (0.7 + 0.6 * R(p.i, 973)), sp = p.crumb ? 260 + 300 * R(p.i, 974) : L(30, 250, near);
  const a = Math.atan2((p.y - CY) * 2.2, p.x - CX), k = p.crumb ? 9 : L(2, 4.6, R(p.i, 975));
  q.x = p.x + Math.cos(a) * sp * b; q.y = p.y + Math.sin(a) * sp * b * 0.6; q.z = v * b - 12500 * b * b;
  q.rx = (R(p.i, 976) - 0.5) * k * 2 * b; q.ry = (R(p.i, 977) - 0.5) * k * 2 * b; q.rz = (R(p.i, 978) - 0.5) * k * b;
  return true;
}
const RSP = 0.55;
/** Coming home, u 0..1: it rises nearly level like a floating platform, hangs just above its place, then sinks in softly. */
export function mend(p: Piece, u: number, q: Pose): boolean {
  const v = (u - p.o * RSP) / (1 - RSP);
  q.b = 0; q.v = v; q.since = -1;
  if (v <= 0) { q.z = GONE; return true; }
  if (v >= 1) { q.x = p.x; q.y = p.y; q.z = q.rx = q.ry = q.rz = 0; q.since = u - (p.o * RSP + 1 - RSP); return true; }
  const w = Math.pow(1 - clamp(v / 0.74), 3), up = sst(0.3, 0.7, v) * (1 - sst(0.7, 1, v)), lv = 1 - sst(0.15, 0.92, v), sw = 0.05 * Math.sin(v * 5.2 + R(p.i, 985) * TAU) * up;
  q.x = L(p.x, CX + (p.x - CX) * 0.8, w); q.y = L(p.y, CY + (p.y - CY) * 0.8, w); q.z = -1500 * w + (44 + 16 * R(p.i, 986)) * up;
  q.rx = (R(p.i, 982) - 0.5) * 0.62 * lv + sw; q.ry = (R(p.i, 983) - 0.5) * 0.62 * lv - sw * 0.7; q.rz = (R(p.i, 981) - 0.5) * 0.34 * lv;
  return true;
}
export const project = (z: number): number => CD / (CD - z);
export const climb = (q: number): number => eBack(Math.pow(q, 1.6), 1.35);
