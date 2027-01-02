import type { LookSpec } from './looks';

/**
 * The geometry of the pointer, with no WebGL in it. World units are the 1080p board's pixels, measured from the middle of
 * the window: x right, y down, z up off the table toward the viewer. `geo.ts` turns it into triangles.
 */
export const TILT = 0.5;
export const TAU = Math.PI * 2;
export const clamp = (x: number, a = 0, b = 1): number => Math.min(b, Math.max(a, x));
export const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
export const smooth = (a: number, b: number, x: number): number => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
/** A steady pseudo-random number for a piece (looks only). */
export const rnd = (i: number, s = 0): number => { const x = Math.sin(i * 127.1 + s * 311.7 + 1.3) * 43758.5453; return x - Math.floor(x); };

export interface Pt { x: number; y: number }
/** Where a world point lands on the flat board (the vertex shader's `proj`). */
export function project(x: number, y: number, z: number, eye: number): Pt { const s = eye / (eye - z); return { x: x * s, y: (y - z * TILT) * s }; }

/** The height of the head over the table, and how far it must be set back so its drawn tip is exactly at the cursor. */
const TIP_Z = 16;
/** The world point that draws at `p` on screen once it is lifted to the head's height. */
export function seatTip(p: Pt, eye: number): Pt { const s = eye / (eye - TIP_Z); return { x: p.x / s, y: p.y / s }; }

/** Path frames, evenly spaced: position, direction, side, up (12 floats each). */
export const FRAMES = 200;
const F = 12;
export interface Path { f: Float32Array; len: number }
const RAW = 81;
const raw = new Float32Array(RAW * 3);
const cum = new Float32Array(RAW);

/** The curved line from `A` to `B`, one smooth arc that rises off the table. */
function arcAt(A: Pt, B: Pt, v: LookSpec, off: Pt, t: number, o: Float32Array, i: number): void {
  const dx = B.x - A.x, dy = B.y - A.y, len = Math.hypot(dx, dy) || 1, e = 4 * t * (1 - t);
  const bow = -Math.tanh(dx / 260) * len * v.bow * 0.5;
  const hz = Math.min(len * v.lift, 430) * (1 - 0.72 * Math.max(0, -dy / len)); // straight-up aims get a lower arc
  o[i] = A.x + dx * t + ((-dy / len) * bow + off.x) * e;
  o[i + 1] = A.y + dy * t + ((dx / len) * bow + off.y) * e;
  o[i + 2] = hz * Math.sin(Math.PI * Math.pow(t, 0.86));
}
/** Even out the `n` raw points into frames. */
function measure(n: number, out: Float32Array): number {
  cum[0] = 0;
  for (let i = 1; i < n; i++) cum[i] = cum[i - 1]! + Math.hypot(raw[i * 3]! - raw[i * 3 - 3]!, raw[i * 3 + 1]! - raw[i * 3 - 2]!, raw[i * 3 + 2]! - raw[i * 3 - 1]!);
  const L = cum[n - 1]! || 1;
  for (let k = 0, j = 0; k <= FRAMES; k++) {
    const s = (k / FRAMES) * L;
    while (j < n - 2 && cum[j + 1]! < s) j++;
    const f = (s - cum[j]!) / (cum[j + 1]! - cum[j]! || 1), o = k * F;
    for (let c = 0; c < 3; c++) out[o + c] = mix(raw[j * 3 + c]!, raw[j * 3 + 3 + c]!, f);
  }
  for (let k = 0; k <= FRAMES; k++) {
    const a = Math.max(0, k - 2) * F, b = Math.min(FRAMES, k + 2) * F, o = k * F;
    let x = out[b]! - out[a]!, y = out[b + 1]! - out[a + 1]!, z = out[b + 2]! - out[a + 2]!;
    const l = Math.hypot(x, y, z) || 1; x /= l; y /= l; z /= l;
    const m = Math.hypot(x, y) || 1, sx = y / m, sy = -x / m; // side = T x off-the-table
    out[o + 3] = x; out[o + 4] = y; out[o + 5] = z; out[o + 6] = sx; out[o + 7] = sy; out[o + 8] = 0;
    out[o + 9] = sy * z; out[o + 10] = -sx * z; out[o + 11] = sx * y - sy * x; // up = side x T
  }
  return L;
}
const arc: Path = { f: new Float32Array((FRAMES + 1) * F), len: 1 };
const head: Path = { f: new Float32Array((FRAMES + 1) * F), len: 1 };

/**
 * The arc, and the same arc with its last stretch laid flat toward the viewer so the head stays readable however steeply the
 * arc comes down. `dir` is the way the head points on screen. `reach` is how much of the end the head takes.
 */
export function buildPath(A: Pt, B: Pt, v: LookSpec, off: Pt, reach: number): { arc: Path; path: Path; dir: Pt } {
  for (let i = 0; i < RAW; i++) arcAt(A, B, v, off, i / (RAW - 1), raw, i * 3);
  arc.len = measure(RAW, arc.f);
  let k = FRAMES;
  const sx = (o: number): number => arc.f[o]! - B.x, sy = (o: number): number => arc.f[o + 1]! - arc.f[o + 2]! * TILT - B.y;
  while (k > FRAMES * 0.15 && Math.hypot(sx(k * F), sy(k * F)) < reach) k--;
  const o = k * F, ex = sx(o), ey = sy(o), el = Math.hypot(ex, ey) || 1, dx = -ex / el, dy = -ey / el;
  const P = [arc.f[o]!, arc.f[o + 1]!, arc.f[o + 2]!], T = [arc.f[o + 3]!, arc.f[o + 4]!, arc.f[o + 5]!], E = [B.x, B.y + TIP_Z * TILT, TIP_Z], D = [dx, dy, 0];
  const l = Math.hypot(E[0]! - P[0]!, E[1]! - P[1]!, E[2]! - P[2]!);
  for (let i = 0; i < 56; i++) { const q = Math.round((i / 56) * k) * F; raw[i * 3] = arc.f[q]!; raw[i * 3 + 1] = arc.f[q + 1]!; raw[i * 3 + 2] = arc.f[q + 2]!; }
  for (let i = 0; i <= 24; i++) {
    const t = i / 24, t2 = t * t, t3 = t2 * t, h0 = 2 * t3 - 3 * t2 + 1, h1 = t3 - 2 * t2 + t, h2 = 3 * t2 - 2 * t3, h3 = t3 - t2;
    for (let j = 0; j < 3; j++) raw[(56 + i) * 3 + j] = P[j]! * h0 + T[j]! * l * h1 * 0.8 + E[j]! * h2 + D[j]! * l * h3;
  }
  head.len = measure(RAW, head.f);
  return { arc, path: head, dir: { x: dx, y: dy } };
}

/** One cross-section of the sheet: distance along, half width, sweep-back, edge slope, bend radius. */
export interface Row { s: number; w: number; sw: number; g: number; bend: number }
const swell = (u: number, a: number, m: number, b: number): number => (u < 0.42 ? mix(a, m, smooth(0, 0.42, u)) : mix(m, b, smooth(0.42, 1, u)));
const width = (v: LookSpec, u: number): number => (v.body === 'spear' ? mix(3, 29, Math.pow(u, 1.25)) * (1 - 0.45 * smooth(0.86, 1, u)) : swell(u, 5, 33, 15)) * v.size;
/** The head's own measures: its length over the line, and its widest half. Fixed, whatever the distance (owner 2027-01-01). */
export const HEAD_LEN = { one: 104, point: 70 } as const;
const BODY_ROWS = 60, HEAD_ROWS = 60, STEPS = 44, POINT_ROWS = 5;
export const MAX_ROWS = BODY_ROWS + HEAD_ROWS + 1;

/** The whole outline, source to tip, as one unbroken sheet: no seam between the line and its head. */
export function outline(v: LookSpec, L: number, z: number, thin: number): Row[] {
  const rows: Row[] = [], bend = 58 * v.size, point = v.tip === 'point';
  const taper = (s: number): number => { if (!point) return 1; const u = clamp((s / L - 1 + v.ptlen) / v.ptlen); return Math.pow(1 - u, 0.8) * (1 - 0.25 * Math.sin(Math.PI * u)); };
  const neck = point ? L : Math.max(20, L - HEAD_LEN.one * z);
  for (let i = 0; i <= BODY_ROWS; i++) { const s = (i / BODY_ROWS) * neck; rows.push({ s, w: width(v, i / BODY_ROWS) * thin * taper(s), sw: 0, g: 1, bend }); }
  if (point) { for (let i = 1; i <= POINT_ROWS; i++) rows.push({ s: L + i * 3, w: -i * 3, sw: 0, g: 1, bend }); return rows; }
  const w0 = rows[BODY_ROWS]!.w, hw = 50 * z, at = 0.3, hl = L - neck, step = hl / STEPS;
  for (let i = 1; i <= HEAD_ROWS; i++) {
    const h = i / STEPS;
    const w = h > 1 ? (-(i - STEPS) * step * hw / hl) * 1.5 : h < at ? mix(w0, hw, Math.pow(h / at, 1.7)) : hw * (1 - Math.pow((h - at) / (1 - at), 1.05));
    rows.push({ s: neck + h * hl, w, sw: 0.62 * smooth(0, at * 1.15, h), g: 1, bend: mix(bend, 260 * z, smooth(0, 0.5, h)) });
  }
  for (let i = BODY_ROWS; i < rows.length; i++) {
    const p = rows[i - 1]!, q = rows[Math.min(rows.length - 1, i + 1)]!, r = rows[i]!, dw = clamp((q.w - p.w) / (q.s - p.s || 1), -3, 3);
    r.g = 1 / Math.hypot(1 - dw * r.sw, dw);
  }
  return rows;
}

/** What the pointer does between the click and the hit, `p` from 0 to 1. */
export function firing(v: LookSpec, p: number, len: number): { tail: number; shot: number; thin: number; head: number } {
  const e = Math.pow(clamp(p), v.fcurve);
  if (v.fire === 'pack') return { tail: smooth(0.6, 1, e), shot: -999, thin: mix(1, 0.12, smooth(0, 0.62, e)), head: 1 + 0.25 * smooth(0, 0.6, e) };
  return { tail: clamp(e * 1.3 - 0.3), shot: mix(-60, len * 1.25, e), thin: 1, head: 1 + 0.2 * smooth(0.75, 1, e) };
}
