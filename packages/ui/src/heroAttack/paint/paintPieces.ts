/**
 * THE SHARED PIECES of the painted attacks (2026-12-30): the portraits, sparks, dust, rings, trails and liquid bursts, ported
 * as they were from the concept page the owner picked from. Each one is a pure function of `b`, the ms since it started.
 */
import { K, type PaintList, type PaletteId, type PictureId, type Rgb } from './paintList';
import { R, TAU, back, clamp, in2, lerp, out3, sst, type Vec } from './paintMath';

export const WARM: Rgb = [1, 0.99, 0.94];

/** The two seats and the line between them, from the striker (`A`) to the struck hero (`B`). */
export interface World {
  /** `r` is the radius of the portrait's ring; `art` of the picture inside it. */
  A: Vec & { r: number; art: number };
  B: Vec & { r: number; art: number };
  /** The direction of the blow, its angle and length. */
  x: number; y: number; a: number; L: number;
  /** The upward side of that line. */
  nx: number; ny: number;
  /** 1 = the blow travels right, -1 = left. */
  m: 1 | -1;
  /** The canvas in world units. */
  W: number; H: number;
}

export function worldOf(A: World['A'], B: World['B'], W: number, H: number): World {
  const dx = B.x - A.x, dy = B.y - A.y, L = Math.hypot(dx, dy) || 1, x = dx / L, y = dy / L;
  let nx = y, ny = -x;
  if (ny > 0) { nx = -nx; ny = -ny; }
  return { A, B, x, y, a: Math.atan2(y, x), L, nx, ny, m: x >= 0 ? 1 : -1, W, H };
}

/** What one damage tier shares with every attack: `n` 1 to 4, and its size `k`. */
export interface TierBase { n: 1 | 2 | 3 | 4; k: number }
export const TIER_K = [0.55, 0.72, 0.87, 1] as const;

/** Turn a painted picture that natively points at `nat` to point at `a`, without putting it upside down. */
export const facing = (a: number, nat: number): { rot: number; flip: boolean } => (Math.cos(a) >= 0 ? { rot: a - nat, flip: false } : { rot: a - (Math.PI - nat), flip: true });
/** A point on such a picture, as an offset from its centre (`px`, `py` are fractions of its width). */
export function onPicture(o: { rot: number; flip: boolean }, px: number, py: number, w: number): Vec {
  const X = (o.flip ? -px : px) * w, Y = py * w, c = Math.cos(o.rot), s = Math.sin(o.rot);
  return { x: X * c - Y * s, y: X * s + Y * c };
}

export function shadow(e: PaintList, id: PictureId, x: number, y: number, w: number, h: number, o: { al?: number; rot?: number; flip?: boolean; sq?: number; sa?: number } = {}): void {
  // A portrait's shadow is a soft disc of its own; a painted object's is its own picture, softened.
  if (id === 'disc') { e.im('shade', x + h * 0.3, y + h * 0.62, (w * (1 + h * 0.0006)) / 0.72, { sq: o.sq, sa: o.sa, mul: [0, 0, 0], al: ((o.al ?? 1) * 0.42) / (1 + h * 0.012) }); return; }
  e.im(id, x + h * 0.3, y + h * 0.62, w * (1 + h * 0.0006), { rot: o.rot, flip: o.flip, sq: o.sq, sa: o.sa, mul: [0, 0, 0], al: ((o.al ?? 1) * 0.42) / (1 + h * 0.012), blur: Math.min(4.6, 2.2 + h * 0.018) });
}

export interface PortraitDraw {
  /** Offset from `at`, size, height above the table, turn, squash. */
  x?: number; y?: number; s?: number; h?: number; rot?: number; sq?: number; sa?: number;
  /** Tint toward `tc`; darken by `dim`; recolour by `ramp` along the palette in use. */
  flash?: number; tc?: Rgb; dim?: number; ramp?: number;
}

/**
 * A portrait. The portrait itself is the real one on the page, moved by the runner to the pose noted here; what is drawn is its
 * shadow once it is out of its seat, the hole in the light it is seen through, and any tint over its picture.
 */
export function portrait(e: PaintList, d: World, who: 'me' | 'foe', at: Vec, o: PortraitDraw = {}): Vec {
  const seat = who === 'me' ? d.A : d.B, s = o.s ?? 1, h = o.h ?? 0, x = at.x + (o.x ?? 0), y = at.y + (o.y ?? 0), rot = o.rot ?? 0, sq = o.sq ?? 0, sa = o.sa ?? 0;
  const out = sst(4, 60, Math.max(h, Math.hypot(x - seat.x, y - seat.y)));
  if (out > 0) shadow(e, 'disc', x, y, seat.r * 2 * s, 8 + h, { al: out, sq, sa });
  e.im('disc', x, y, seat.r * 2 * s, { cut: true, sq, sa });
  const art = seat.art * 2 * s, turn = { rot, sq, sa, clip: 0.98 };
  if (o.ramp) e.im(who, x, y, art, { ...turn, ramp: 1, lift: 0.06, al: Math.min(1, o.ramp) });
  if (o.dim) e.im('disc', x, y, art, { ...turn, mul: [0.02, 0.09, 0.1], al: o.dim });
  if (o.flash) e.im('disc', x, y, art, { ...turn, mul: o.tc ?? WARM, al: Math.min(0.85, o.flash) });
  e.poses[who] = { x, y, s, rot, sq, sa };
  return { x, y };
}

export interface Hurt { x: number; y: number; sq: number; sa: number; flash: number; tc: Rgb; s?: number }
/** The struck hero: ticks nudge it, the big hit dents it along the blow and it springs back. */
export function hurt(d: World, t: number, hits: readonly number[], big: number, k = 1): Hurt {
  let x = 0, y = 0, sq = 0, fl = 0;
  for (const h of hits) {
    const b = t - h;
    if (b < 0 || b > 500) continue;
    const v = Math.exp(-b * 0.011) * Math.cos(b * 0.03);
    x += d.x * 13 * v; y += d.y * 13 * v; sq += 0.05 * v; fl = Math.max(fl, 0.35 * Math.exp(-b * 0.02));
  }
  const b = t - big;
  if (b >= 0 && b < 1600) {
    const v = Math.exp(-b * 0.0058) * Math.cos(b * 0.0165);
    x += d.x * 46 * k * v; y += d.y * 46 * k * v; sq += 0.17 * k * Math.exp(-b * 0.007) * Math.cos(b * 0.02); fl = Math.max(fl, 0.8 * Math.exp(-b * 0.014));
  }
  return { x, y, sq, sa: d.a, flash: fl, tc: WARM };
}

export function sparks(e: PaintList, b: number, x: number, y: number, n: number, o: { sp?: number; dir?: number; spread?: number; sd?: number; size?: number; life?: number; heat?: number } = {}): void {
  const { sp = 1.1, dir = 0, spread = TAU, sd = 1, size = 1, life = 600, heat = 0.8 } = o, drag = 0.006;
  if (b < 0 || b > life * 1.5) return;
  for (let i = 0; i < n; i++) {
    const l = life * (0.55 + 0.9 * R(i, sd));
    if (b > l) continue;
    const a = dir + (R(i, sd + 1) - 0.5) * spread, v = sp * (0.35 + 1.2 * R(i, sd + 2)), D = ((1 - Math.exp(-b * drag)) / drag) * v, V = v * Math.exp(-b * drag), u = b / l;
    e.q(K.SPARK, x + Math.cos(a) * D, y + Math.sin(a) * D, (10 + V * 46) * size * (1 - u * 0.6), (2.2 + 3.4 * R(i, sd + 3)) * size * (1 - u), a, heat * (1 - u * 0.35), sst(1, 0.7, u), 1, i);
  }
}

export function ring(e: PaintList, b: number, x: number, y: number, r1: number, dur: number, o: { r0?: number; heat?: number; al?: number; w?: number } = {}): void {
  if (b < 0 || b > dur) return;
  const u = b / dur, r0 = o.r0 ?? 30, r = r0 + (r1 - r0) * out3(u);
  e.q(K.RING, x, y, r, r, 0, o.heat ?? 0.75, (o.al ?? 0.9) * (1 - u) ** 1.3, 1, 3, (o.w ?? 0.16) * (1 - u * 0.5), 0.1, b * 0.0004);
}

/** Dust or cloud thrown out along the table. */
export function puff(e: PaintList, b: number, x: number, y: number, n: number, o: { sp?: number; sd?: number; size?: number; life?: number; al?: number; dir?: number; spread?: number; heat?: number; pal?: PaletteId } = {}): void {
  const { sp = 0.35, sd = 9, size = 46, life = 900, al = 0.55, dir = 0, spread = TAU, heat = 0.72 } = o, drag = 0.004;
  if (b < 0 || b > life * 1.4) return;
  const was = e.palette;
  e.use(o.pal ?? 'dust');
  for (let i = 0; i < n; i++) {
    const l = life * (0.6 + 0.7 * R(i, sd));
    if (b > l) continue;
    const u = b / l, a = dir + (R(i, sd + 1) - 0.5) * spread, D = ((1 - Math.exp(-b * drag)) / drag) * sp * (0.4 + R(i, sd + 2)), s = size * (0.6 + 0.8 * R(i, sd + 3)) * (0.45 + out3(u) * 0.9);
    e.q(K.FLAME, x + Math.cos(a) * D, y + Math.sin(a) * D, s, s, 0, heat, al * (1 - u) * sst(0, 0.12, u), 0, i + sd, 0.12 + u * 0.55, 1, b * 0.0002);
  }
  e.use(was);
}

/** A ribbon of light behind something moving along `at(0..1)`. */
export function trail(e: PaintList, at: (u: number) => Vec, n: number, w: number, heat: number, al: number, sd: number, pal: PaletteId = 'juice'): void {
  e.use(pal);
  const pts: [number, number, number, number, number, number][] = [];
  for (let i = 0; i <= n; i++) {
    const p = at(i / n);
    pts.push([p.x, p.y, w * (0.08 + 0.92 * (i / n) ** 1.2), heat * (0.4 + (0.6 * i) / n), al * (i / n) ** 1.3, 0.25 * (1 - i / n)]);
  }
  e.strip(pts, sd, 1.6, 0, 1);
}

/** A lobbed path from `p` to `q`, `h` high. */
export const arc = (d: World, p: Vec, q: Vec, u: number, h: number): Vec => { const s = Math.sin(Math.PI * u); return { x: lerp(p.x, q.x, u) + d.nx * h * s, y: lerp(p.y, q.y, u) + d.ny * h * s }; };

export interface CrownOpts { sd?: number; n?: number; dur?: number; drops?: number; dir?: number; open?: boolean; th?: number }
/** A crown of liquid: a ring that opens so the face shows again at once, jets that stretch into threads, and drops that fly. */
export function crown(e: PaintList, b: number, x: number, y: number, R0: number, o: CrownOpts = {}): void {
  const dur = o.dur ?? 900;
  if (b < 0 || b > dur) return;
  const u = b / dur, sd = o.sd ?? 1, n = o.n ?? 19, ob = 1 - Math.exp(-b * 0.0115), fade = 1 - sst(0.45, 1, u);
  const rr = R0 * ((o.open ? 0.3 : 0.13) + (o.open ? 0.34 : 0.46) * ob), m = Math.round(20 + R0 * 0.05), th = R0 * 0.105 * (1 - ob * 0.45) * fade * (o.th ?? 1);
  for (let i = 0; i < m; i++) { const a = (i * TAU) / m, X = rr * (0.92 + 0.2 * R(i, sd + 6)); e.blob(x + Math.cos(a) * X, y + Math.sin(a) * X, th * (0.8 + 0.45 * R(i, sd + 5)), { hot: 0.5 * (1 - ob) }); }
  if (b < 85 && !o.open) e.blob(x, y, R0 * 0.34 * (1 - b / 85), { hot: 1 - b / 85 });
  for (let i = 0; i < n; i++) {
    const a = ((i + R(i, sd) * 0.75) * TAU) / n, f = (0.72 + 0.85 * R(i, sd + 1)) * (o.dir !== undefined ? 1 + 0.35 * Math.cos(a - o.dir) : 1), D = R0 * f * (1 - Math.exp(-b * (0.0052 + 0.002 * R(i, sd + 2))));
    const up = Math.sin(Math.PI * clamp(u * 1.35)) * R(i, sd + 3), hr = R0 * (0.036 + 0.05 * R(i, sd + 4)) * (1 + up * 0.7) * fade, N = 7, cx = Math.cos(a), cy = Math.sin(a);
    for (let k = 1; k <= N; k++) {
      const v = k / N, neck = k === N ? 1 : (0.3 + 0.55 * (1 - v)) * (1 - sst(0.1, 0.42, u - 0.1 * (1 - v))), dd = lerp(rr * 0.9, D, v);
      if (dd < rr * 0.8) continue;
      const w = Math.sin(v * 3 + i) * R0 * 0.018 * ob;
      e.blob(x + cx * dd - cy * w, y + cy * dd + cx * w, hr * neck, { a, st: k === N ? 1 + 0.5 * (1 - ob) : 1.8 });
    }
  }
  const dn = o.drops ?? Math.round(n * 2);
  for (let i = 0; i < dn; i++) {
    const v = u / (0.5 + 0.5 * R(i, sd + 11));
    if (v > 1) continue;
    const a = R(i, sd + 12) * TAU, D = R0 * (0.55 + 0.95 * R(i, sd + 13)) * (1 - Math.exp(-v * 2.6)), up = Math.sin(Math.PI * v) * (0.5 + R(i, sd + 14)), r = R0 * (0.014 + 0.034 * R(i, sd + 15)) * (1 + up * 1.5);
    e.blob(x + Math.cos(a) * D, y + Math.sin(a) * D - up * R0 * 0.12, r * (1 - sst(0.86, 1, v)), { hot: 0.15 });
  }
}

/** Liquid that clings to a round face and slides off its edge. */
export function cling(e: PaintList, b: number, x: number, y: number, r: number, o: { life?: number; sd?: number; k?: number; n?: number } = {}): void {
  const life = o.life ?? 700;
  if (b < 0 || b > life) return;
  const u = b / life, sd = o.sd ?? 31, k = o.k ?? 1, n = o.n ?? 9;
  for (let i = 0; i < n; i++) {
    const a = R(i, sd) * TAU, q = (0.35 + 0.6 * R(i, sd + 1)) * r + in2(u) * r * 0.55, s = r * (0.1 + 0.13 * R(i, sd + 2)) * k * back(b / 120, 1.4) * (1 - sst(0.35, 1, u)), X = x + Math.cos(a) * q, Y = y + Math.sin(a) * q;
    e.blob(X, Y, s); e.blob(X + Math.cos(a) * s * (1 + 2.2 * u), Y + Math.sin(a) * s * (1 + 2.2 * u), s * 0.55);
  }
}

/** Motes of light drawn into a point as something winds up. `phase` advances with time. */
export function gather(e: PaintList, x: number, y: number, n: number, r0: number, size: number, phase: number, al: number): void {
  for (let i = 0; i < n; i++) {
    const u = (i / n + phase) % 1, an = i * 2.4, r = r0 * (1 - u);
    e.q(K.SPARK, x + Math.cos(an) * r, y + Math.sin(an) * r, size * (1 - u) + 6, 3.5, an + Math.PI, 0.9, al * Math.sin(Math.PI * u), 1, i);
  }
}
