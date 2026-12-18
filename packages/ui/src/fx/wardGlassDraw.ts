/**
 * MIRROR SHEEN'S TENDRIL, as pure arithmetic (R-MIRROR-TENDRIL-FX-01; the idea is Mike's, owner 2026-12-17 on the look:
 * "m6 long is perfect"). The Ward breaks into its own glass, which floats in front of the minion. The Ward's energy
 * streams into the rune, the rune holds it for one breath, then a sparkling tendril bursts out, catches the glass and
 * carries it into the enemy.
 *
 * Everything is a pure function of the effect's own clock, so it slows, races and scrubs with combat speed and holds no
 * state. No Pixi and no DOM in this file, so it is unit-tested directly. Its timing is `wardClock.ts`.
 */
import { TENDRIL_CATCH_MS, TENDRIL_HIT_MS, wardEndMs, wardHitMs } from './wardClock';
import type { WardShot } from './wardShots';

/** The held breath before the burst: nothing arrives in it. */
const BREATH_MS = 40;

/** The card width the look was drawn at. Every size below is in that frame and scales to the real card. */
export const ART_CARD_W = 190;
/** The Ward shell's half sizes in that frame, and how far its centre sits under the card's. */
export const SHELL_W = 90;
export const SHELL_H = 118;
const SHELL_Y = 4;
const TAU = Math.PI * 2;

export const FLOATS_PER_VERTEX = 12;
export const MAX_QUADS = 1200;

const clamp = (x: number, a = 0, b = 1): number => (x < a ? a : x > b ? b : x);
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const seg = (t: number, a: number, b: number): number => clamp((t - a) / (b - a));
const easeIO = (x: number): number => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const smooth = (a: number, b: number, x: number): number => { const t = seg(x, a, b); return t * t * (3 - 2 * t); };
const easeOut = (x: number): number => 1 - Math.pow(1 - x, 3);
/** A fixed pseudo-random lookup (0..1): the same piece flies the same way every frame. */
function roll(a: number, b: number): number {
  let x = Math.imul((a * 7919 + b * 104729 + 17) ^ 0x9e3779b9, 0x85ebca6b);
  x ^= x >>> 13;
  x = Math.imul(x, 0xc2b2ae35);
  x ^= x >>> 16;
  return (x >>> 0) / 4294967296;
}

// ── the pieces ──────────────────────────────────────────────────────────────────────────────────────────────────────
type Pt = readonly [number, number];
export interface Piece {
  /** Outline, and centre, in the shell's own frame. */
  v: Pt[]; cx: number; cy: number;
  /** Distance from the centre to the nearest edge: what the shader fades the bright rim by. */
  edge: number;
  /** How far out the piece sat (0 centre, 1 rim) and in which direction. */
  out: number; angle: number;
  area: number;
  /** Size rank, smallest first. The three biggest are the ones that land the hit. */
  rank: number; firm: boolean;
}

/** Keep the part of polygon `P` on the near side of the line n·p = k. */
function clip(P: Pt[], nx: number, ny: number, k: number): Pt[] {
  const o: Pt[] = [];
  for (let i = 0; i < P.length; i++) {
    const a = P[i]!;
    const b = P[(i + 1) % P.length]!;
    const da = a[0] * nx + a[1] * ny - k;
    const db = b[0] * nx + b[1] * ny - k;
    if (da <= 0) o.push(a);
    if ((da < 0 && db > 0) || (da > 0 && db < 0)) { const t = da / (da - db); o.push([lerp(a[0], b[0], t), lerp(a[1], b[1], t)]); }
  }
  return o;
}

/** The shell, broken like struck glass: small pieces round the blow, long ones outside. */
function breakShell(): Piece[] {
  const hx = 10;
  const hy = -34;
  const seeds: Pt[] = [[hx, hy]];
  for (const [n, r, o] of [[5, 30, 0.3], [8, 74, 0.1], [9, 124, 0.5]] as const) {
    for (let i = 0; i < n; i++) {
      const a = ((i + o + 0.55 * (roll(i, 3 + r) - 0.5)) / n) * TAU;
      const q = r * (0.85 + 0.35 * roll(i, 4 + r));
      seeds.push([hx + Math.cos(a) * q, hy + Math.sin(a) * q * 1.15]);
    }
  }
  const oval: Pt[] = Array.from({ length: 36 }, (_, i) => [Math.cos((i / 36) * TAU) * SHELL_W, Math.sin((i / 36) * TAU) * SHELL_H]);
  const raw: Array<Omit<Piece, 'rank' | 'firm' | 'lands'>> = [];
  seeds.forEach((s, i) => {
    let P = oval;
    seeds.forEach((q, j) => {
      if (j !== i && P.length > 2) P = clip(P, q[0] - s[0], q[1] - s[1], (q[0] * q[0] + q[1] * q[1] - s[0] * s[0] - s[1] * s[1]) / 2);
    });
    if (P.length < 3) return;
    let A = 0;
    let x = 0;
    let y = 0;
    P.forEach((a, k) => { const b = P[(k + 1) % P.length]!; const c = a[0] * b[1] - b[0] * a[1]; A += c; x += (a[0] + b[0]) * c; y += (a[1] + b[1]) * c; });
    if (Math.abs(A) < 60) return;
    const cx = x / (3 * A);
    const cy = y / (3 * A);
    let edge = 99;
    P.forEach((a, k) => {
      const b = P[(k + 1) % P.length]!;
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (l >= 3) edge = Math.min(edge, Math.abs((b[0] - a[0]) * (a[1] - cy) - (a[0] - cx) * (b[1] - a[1])) / l);
    });
    raw.push({ v: P, cx, cy, edge, out: Math.hypot(cx / SHELL_W, cy / SHELL_H), angle: Math.atan2(cy, cx), area: Math.abs(A) / 2 });
  });
  raw.sort((a, b) => a.area - b.area);
  const small = raw.length - 3;
  return raw.map((p, rank) => ({ ...p, rank, firm: rank >= small }));
}
export const PIECES: readonly Piece[] = breakShell();

// ── the buffer ──────────────────────────────────────────────────────────────────────────────────────────────────────
// The shader's shapes (`primitives/wardGlass.ts`).
const GLOW = 0;
const SPARK = 1;
const RING = 2;
const STAR = 3;
export const GLASS = 4;
const TENDRIL = 5;

/** A fixed-capacity list of quads, rewritten from scratch each frame, placed in the world by `begin`. */
export class GlassBuffer {
  readonly data = new Float32Array(MAX_QUADS * 4 * FLOATS_PER_VERTEX);
  quads = 0;
  private drawn = 0;
  private ox = 0;
  private oy = 0;
  private k = 1;

  /** Start a frame. Everything drawn is in art px round (x, y), `scale` art px to the world. */
  begin(x: number, y: number, scale: number): void { this.quads = 0; this.ox = x; this.oy = y; this.k = scale; }

  /** Collapse whatever the previous frame drew past this one's end. Returns how many floats changed. */
  finish(): number {
    const end = this.quads * 4 * FLOATS_PER_VERTEX;
    const was = this.drawn * 4 * FLOATS_PER_VERTEX;
    if (was > end) this.data.fill(0, end, was);
    this.drawn = this.quads;
    return Math.max(end, was);
  }

  private vertex(i: number, x: number, y: number, u: number, v: number, kind: number, heat: number, alpha: number, add: number, a: number, b: number, c: number, d: number): void {
    const o = (this.quads * 4 + i) * FLOATS_PER_VERTEX;
    const D = this.data;
    D[o] = this.ox + x * this.k; D[o + 1] = this.oy + y * this.k; D[o + 2] = u; D[o + 3] = v;
    D[o + 4] = kind; D[o + 5] = heat; D[o + 6] = alpha; D[o + 7] = add;
    D[o + 8] = a; D[o + 9] = b; D[o + 10] = c; D[o + 11] = d;
  }

  /** A centred quad: half sizes w, h. */
  shape(kind: number, x: number, y: number, w: number, h: number, rot: number, heat: number, alpha: number, add: number, seed = 0): void {
    if (alpha <= 0.003 || w <= 0 || h <= 0 || this.quads >= MAX_QUADS) return;
    const c = Math.cos(rot);
    const s = Math.sin(rot);
    for (let i = 0; i < 4; i++) {
      const u = i & 1 ? 1 : -1;
      const v = i & 2 ? 1 : -1;
      this.vertex(i, x + u * w * c - v * h * s, y + u * w * s + v * h * c, u, v, kind, heat, alpha, add, seed, 0, 0, 0);
    }
    this.quads++;
  }

  /** A band through `n` points of `PATH` (x, y, normal x, normal y, half width, u): `flow` runs light along it. */
  ribbon(n: number, heat: number, alpha: number, add: number, seed: number, flow: number): void {
    if (alpha <= 0.003) return;
    for (let i = 0; i + 1 < n && this.quads < MAX_QUADS; i++) {
      for (let j = 0; j < 4; j++) {
        const o = (i + (j >> 1)) * 6;
        const v = j & 1 ? -1 : 1;
        const w = PATH[o + 4]! * v;
        this.vertex(j, PATH[o]! + PATH[o + 2]! * w, PATH[o + 1]! + PATH[o + 3]! * w, PATH[o + 5]!, v, TENDRIL, heat, alpha, add, seed, flow, 0, 0);
      }
      this.quads++;
    }
  }

  /** One piece of the shell, as a fan of quads round its centre. `back`: the darker copy that gives it thickness. */
  piece(p: Piece, x: number, y: number, rot: number, sx: number, sy: number, alpha: number, glint: number, light: number, back: boolean): void {
    if (alpha <= 0.004) return;
    const c = Math.cos(rot);
    const s = Math.sin(rot);
    const n = p.v.length;
    const rim = back ? 999 : 0;
    const mid = back ? 999 : p.edge / 0.75;
    for (let i = 0; i < n && this.quads < MAX_QUADS; i += 2) {
      // Corners 0, 1, 2, 3 = outline, centre, outline, outline: the index order draws two fan triangles from them. An
      // odd outline ends on a flat half.
      for (let j = 0; j < 4; j++) {
        const at = j === 1 ? null : p.v[(i + (j === 0 ? 0 : j === 2 ? 1 : i + 1 < n ? 2 : 1)) % n]!;
        const px = at ? at[0] : p.cx;
        const py = at ? at[1] : p.cy;
        const lx = (px - p.cx) * sx;
        const ly = (py - p.cy) * sy;
        this.vertex(j, x + lx * c - ly * s, y + lx * s + ly * c, back ? 0.5 : 0.5 + (px - 1) / 239, back ? 0.55 : 0.5 + (py - 3) / 285,
          GLASS, at ? rim : mid, alpha, back ? -9 : glint, light, back ? 0.62 : 0.36, px, py);
      }
      this.quads++;
    }
  }
}

/** Scratch for `ribbon`: one band is built and drawn at a time. */
const PATH = new Float64Array(6 * 48);

// ── the parts ───────────────────────────────────────────────────────────────────────────────────────────────────────
interface Spray { dir: number; cone: number; speed: number; life: number; size: number; w: number; h: number }
const BREAK_DUST: Spray = { dir: 0, cone: Math.PI, speed: 420, life: 340, size: 1, w: 70, h: 90 };
const HIT_DUST: Spray = { dir: 0, cone: Math.PI, speed: 980, life: 365, size: 1.25, w: 26, h: 34 };
const KICK_DUST: Spray = { dir: 0, cone: Math.PI, speed: 520, life: 280, size: 1, w: 26, h: 26 };
const FALL = 500;
/** Fine glass dust: small bright chips that turn and catch the light. */
function dust(b: GlassBuffer, t: number, x: number, y: number, n: number, sd: number, o: Spray, dir = o.dir): void {
  if (t < 0) return;
  const slow = Math.exp(-t * 0.007);
  const f = (1 - slow) / 7;
  const q = t / 1000;
  for (let k = 0; k < n; k++) {
    const p = t / (o.life * (0.5 + 0.7 * roll(k, sd)));
    if (p >= 1) continue;
    const a = dir + (roll(k, sd + 1) * 2 - 1) * o.cone;
    const s = o.speed * (0.2 + roll(k, sd + 2));
    const vx = Math.cos(a) * s * slow;
    const vy = Math.sin(a) * s * slow + FALL * q;
    const tw = 0.35 + 0.65 * Math.abs(Math.sin(t * 0.018 + k * 1.7));
    const z = o.size * (1.6 + 2.6 * roll(k, sd + 3)) * (1 - p * 0.5);
    b.shape(SPARK, x + (roll(k, sd + 5) * 2 - 1) * o.w + Math.cos(a) * s * f, y + (roll(k, sd + 6) * 2 - 1) * o.h + Math.sin(a) * s * f + 0.5 * FALL * q * q,
      z * 2.6 + s * slow * 0.018, z, Math.atan2(vy, vx), 0.62 + 0.38 * tw, (1 - p) * tw, 0.7, k);
  }
}

/** A four-pointed sparkle. */
function glint(b: GlassBuffer, x: number, y: number, r: number, a: number, seed: number): void {
  if (a <= 0.01) return;
  b.shape(SPARK, x, y, r, r * 0.055, 0, 1, a, 0.8, seed);
  b.shape(SPARK, x, y, r, r * 0.055, Math.PI, 1, a, 0.8, seed);
  b.shape(SPARK, x, y, r * 0.7, r * 0.05, Math.PI / 2, 1, a, 0.8, seed);
  b.shape(SPARK, x, y, r * 0.7, r * 0.05, -Math.PI / 2, 1, a, 0.8, seed);
  b.shape(GLOW, x, y, r * 0.32, r * 0.32, 0, 0.9, a, 0.8);
}

/** The shell letting go: a flash the shape of the Ward, its rim thrown outward, and dust. */
export function shellBreak(b: GlassBuffer, t: number, x: number, y: number, seed: number): void {
  b.shape(GLOW, x, y + SHELL_Y, 135, 160, 0, 0.5, 0.55 * Math.exp(-t * 0.016), 0.9);
  const g = 50 * easeOut(clamp(t / 170));
  b.shape(RING, x, y + SHELL_Y, 104 + g, 134 + g, 0, 0.9, 0.65 * (1 - smooth(20, 110, t)), 0.5, 5);
  dust(b, t, x, y, 22, 20 + seed, BREAK_DUST);
}

/** One tumbling piece: the glass, over a darker copy of itself, so it is a slab of shell and not a flat decal. */
export function glassPiece(b: GlassBuffer, p: Piece, x: number, y: number, turn: number, rot: number, scale: number, alpha: number, light: number, power: number): void {
  const c = Math.cos(turn);
  const sx = (c < 0 ? -1 : 1) * (0.44 + 0.56 * Math.abs(c)) * scale;
  const z = (power > 1 ? 6.5 : 4) * (0.35 + 0.65 * Math.abs(Math.sin(turn)));
  b.piece(p, x + z * 0.7, y + z, rot, sx, scale, alpha * 0.85, -9, 0, true);
  b.piece(p, x, y, rot, sx, scale, alpha, 1.7 * Math.sin(turn * 1.6 + p.rank), light, false);
}

/** A landed piece, `t` ms on: it breaks once and the bits drop away. */
export function glassBits(b: GlassBuffer, p: Piece, t: number, x: number, y: number, at: { turn: number; rot: number; scale: number }, angle: number, power: number): void {
  const r = p.rank;
  const u = t / (p.firm ? 400 + 50 * roll(r, 101) : 230 + 60 * roll(r, 101));
  if (u >= 1) return;
  const s = t / 1000;
  const n = p.firm ? 4 : 2;
  for (let h = 0; h < n; h++) {
    const a = angle + Math.PI + (n > 2 ? (h / n) * TAU + roll(h, 102 + r) : (h ? 1 : -1) * (0.5 + 0.7 * roll(h, 103 + r)));
    const v = (p.firm ? 300 + 260 * roll(h, 104 + r) : 230 + 190 * roll(h, 105 + r)) * (power > 1 ? 1.15 : 1);
    const w = h % 2 ? 1 : -1;
    glassPiece(b, p, x + Math.cos(a) * v * s * 1.3, y + Math.sin(a) * v * s * 1.1 - 90 * s + 750 * s * s,
      at.turn + t * 0.016 * w + h, at.rot - t * 0.009 * w + h * 1.4, at.scale * (p.firm ? 0.52 : 0.5) * (1 - 0.35 * u),
      1 - smooth(0.45, 1, u), 0.28 * Math.exp(-t * 0.05), power);
  }
}

// ── one frame ───────────────────────────────────────────────────────────────────────────────────────────────────────
/** The shot in art px round the minion's slot, for one frame: built by `aimAt`. */
const aim = {
  /** The glass (C), the rune (Q) and the hit (E); the two curves' handles (A: rune to glass, B: glass to enemy). */
  cx: 0, cy: 0, qx: 0, qy: 0, ex: 0, ey: 0, ax: 0, ay: 0, bx: 0, by: 0,
  /** The minion's middle, the enemy's, and the angle between them. */
  sx: 0, sy: 0, tx: 0, ty: 0, angle: 0,
  burst: 0, catch: 0, hit: 0, power: 1, seed: 0,
};
function aimAt(s: WardShot, t: number, k: number): void {
  const a = aim;
  const back = 1 - easeIO(seg(t, 30, 330)); // a minion that attacked goes home with its glass still round it
  const slip = 1 - easeIO(seg(t, s.burst, s.burst + TENDRIL_CATCH_MS));
  a.sx = (s.offX * back + s.slipX * slip) / k;
  a.sy = (s.offY * back + s.slipY * slip) / k;
  a.tx = (s.tx - s.sx) / k;
  a.ty = (s.ty - s.sy) / k;
  a.qx = (s.qx - s.sx) / k;
  a.qy = (s.qy - s.sy) / k;
  const L = Math.hypot(a.tx, a.ty) || 1;
  const dx = a.tx / L;
  const dy = a.ty / L;
  const side = dx < 0 ? -1 : 1;
  a.angle = Math.atan2(dy, dx);
  a.cx = a.sx;
  a.cy = a.sy + SHELL_Y;
  a.ex = a.tx - dx * 14;
  a.ey = a.ty + SHELL_Y - dy * 18;
  a.ax = a.qx + (a.cx - a.qx) * 0.52;
  a.ay = Math.min(a.qy, a.cy) - 34 - s.seed * 26;
  a.bx = lerp(a.cx, a.ex, 0.42) + (a.cx - a.ax) * 0.3 - dy * 40 * side;
  a.by = lerp(a.cy, a.ey, 0.3) + (a.cy - a.ay) * 0.3 + dx * 40 * side;
  a.burst = s.burst;
  a.catch = s.burst + TENDRIL_CATCH_MS;
  a.hit = wardHitMs(s.burst);
  a.power = s.power;
  a.seed = s.seed;
}

const at2 = { x: 0, y: 0 };
/** A point on the tendril: u 0 the rune, 1 the glass, 2 the enemy. Reuses one object: read it before the next call. */
function along(u: number): { x: number; y: number } {
  const a = aim;
  if (u <= 1) {
    const p = Math.max(0, u);
    const v = 1 - p;
    at2.x = v * v * a.qx + 2 * p * v * a.ax + p * p * a.cx;
    at2.y = v * v * a.qy + 2 * p * v * a.ay + p * p * a.cy;
  } else {
    const p = Math.min(1, u - 1);
    const v = 1 - p;
    at2.x = v * v * a.cx + 2 * p * v * a.bx + p * p * a.ex;
    at2.y = v * v * a.cy + 2 * p * v * a.by + p * p * a.ey;
  }
  return at2;
}
const OUT = 1.25;
const IN = 1.55;
const headAt = (t: number): number => (t < aim.catch ? Math.pow(seg(t, aim.burst, aim.catch), OUT) : 1 + Math.pow(seg(t, aim.catch, aim.hit), IN));
const tailAt = (t: number): number => seg(t, aim.burst + 120, aim.burst + 222) + seg(t, aim.burst + 222, aim.burst + 325);
/** When the head passed `u`. */
const passed = (u: number): number => (u < 1 ? aim.burst + TENDRIL_CATCH_MS * Math.pow(u, 1 / OUT) : aim.catch + (TENDRIL_HIT_MS - TENDRIL_CATCH_MS) * Math.pow(u - 1, 1 / IN));

/** The two stat badges, from the minion's middle in art px. While the rune charges, the glass slides off them. */
export const BADGES: readonly Pt[] = [[-66, 82], [66, 82]];
const BADGE_CLEAR = 27;

interface Pose { x: number; y: number; go: number; turn: number; rot: number; scale: number; land: number }
const pose: Pose = { x: 0, y: 0, go: 0, turn: 0, rot: 0, scale: 1, land: 0 };
const landed: Pose = { ...pose };

/** Piece `p` at `t`: it bursts a little outward, floats in place in front of the minion, then the tendril sweeps it up. */
function float(o: Pose, p: Piece, t: number): Pose {
  const z = p.rank + aim.seed * 37;
  const q = aim.power > 1 ? 1.14 : 1;
  const ca = Math.cos(p.angle);
  const sa = Math.sin(p.angle);
  const out = easeOut(clamp(t / 90));
  const far = (14 + 24 * roll(z, 94)) * (0.75 + 0.5 * p.out) * out;
  const loose = out * (1 - 0.4 * seg(t, aim.catch, aim.hit));
  const drift = 14 * (1 - Math.exp(-t * 0.004));
  let x = aim.sx + p.cx + ca * far + loose * (5 * Math.sin(t * 0.009 + p.rank * 1.9) + drift * ca);
  let y = aim.sy + SHELL_Y + p.cy + sa * far * 0.8 + loose * (6 * Math.sin(t * 0.011 + p.rank * 2.7) + drift * sa - 5);
  const clear = easeIO(seg(t, 70, 210));
  if (clear > 0) {
    let X = x;
    let Y = y;
    const reach = BADGE_CLEAR + Math.sqrt(p.area / Math.PI) * q;
    for (let n = 0; n < 2; n++) for (const [bx, by] of BADGES) {
      const dx = X - aim.sx - bx;
      const dy = Y - aim.sy - by - 12;
      const l = Math.hypot(dx, dy) || 1;
      if (l < reach) { X = aim.sx + bx + (dx / l) * reach; Y = aim.sy + by + 12 + (dy / l) * reach; }
    }
    x = lerp(x, X, clear);
    y = lerp(y, Y, clear);
  }
  const lag = p.firm ? 0 : lerp(-20, 38, p.rank / (PIECES.length - 4));
  const go = Math.max(0, headAt(t - lag) - 1);
  if (go > 0) {
    const c = along(1 + Math.min(1, go + 0.03));
    let dx = c.x;
    let dy = c.y;
    const h = along(1 + go);
    dx -= h.x;
    dy -= h.y;
    const l = Math.hypot(dx, dy) || 1;
    const r = Math.sin(((p.rank * 7) % PIECES.length) / PIECES.length * TAU + go * 8) * (26 + 34 * roll(z, 99)) * q * (1 - 0.6 * go);
    const caught = smooth(0, 0.26, go);
    x = lerp(x, h.x - (dy / l) * r, caught);
    y = lerp(y, h.y + (dx / l) * r, caught);
  }
  const spin = (p.rank + aim.seed) % 2 ? 1 : -1;
  o.x = x;
  o.y = y;
  o.go = go;
  o.turn = spin * (t * (0.002 + 0.006 * roll(z, 97)) + (3 + 2 * roll(z, 93)) * go);
  o.rot = spin * (roll(z, 92) - 0.3) * (0.7 * out + 2.6 * go);
  o.scale = q * (1.04 - 0.12 * go);
  o.land = aim.hit + lag;
  return o;
}

/** The Ward's energy streaming into the rune: wisps with a bright head, each one faster as it arrives. */
function wisps(b: GlassBuffer, t: number, big: number): void {
  const full = aim.burst - BREATH_MS;
  const span = full - 245;
  if (span <= 0 || t >= full + 30) return; // a hot rune takes no charge
  const n = Math.max(4, Math.round(span / 24) + 1);
  for (let j = 0; j < n; j++) {
    const h = t - 40 - (span * j) / (n - 1);
    if (h <= 0 || h >= 205) continue;
    const a = roll(j, 170 + aim.seed) * TAU;
    const x0 = aim.sx + Math.cos(a) * 62;
    const y0 = aim.sy + SHELL_Y + Math.sin(a) * 74;
    const x1 = lerp(x0, aim.qx, 0.35);
    const y1 = lerp(y0, aim.qy, 0.35) + (j % 2 ? 1 : -1) * (40 + 60 * roll(j, 171 + aim.seed));
    const X = (u: number): number => (1 - u) * (1 - u) * x0 + 2 * u * (1 - u) * x1 + u * u * aim.qx;
    const Y = (u: number): number => (1 - u) * (1 - u) * y0 + 2 * u * (1 - u) * y1 + u * u * aim.qy;
    const head = Math.pow(clamp(h / 155), 1.7);
    const tail = Math.pow(clamp((h - 50) / 155), 1.7);
    const alpha = smooth(0, 25, h);
    const wide = (15 + 9 * roll(j, 172)) * big;
    for (let i = 0; i <= 14; i++) {
      const u = lerp(tail, head, i / 14);
      const dx = X(u + 0.01) - X(u);
      const dy = Y(u + 0.01) - Y(u);
      const l = Math.hypot(dx, dy) || 1;
      const o = i * 6;
      PATH[o] = X(u); PATH[o + 1] = Y(u); PATH[o + 2] = -dy / l; PATH[o + 3] = dx / l; PATH[o + 4] = wide * Math.pow(i / 14, 0.6); PATH[o + 5] = u;
    }
    b.ribbon(15, 0.62, alpha, 0.5, j * 1.3 + aim.seed, t * 0.0034);
    if (head >= 1) continue;
    b.shape(GLOW, X(head), Y(head), 20 * big, 20 * big, 0, 0.7, 0.8 * alpha, 0.85);
    glint(b, X(head), Y(head), (26 + 14 * roll(j, 173)) * big, alpha, j);
    for (let m = 0; m < 3; m++) {
      const u = head * (0.35 + 0.2 * m + 0.1 * roll(j * 3 + m, 174));
      const r = 14 * Math.sin(h * 0.03 + m * 2 + j);
      b.shape(GLOW, X(u) + r * 0.4, Y(u) + r, 6, 6, 0, 0.85, alpha * (0.5 + 0.5 * Math.sin(h * 0.06 + m)), 0.8);
    }
  }
}

/** How full the rune is (0..1), and its kick as the tendril leaves: the badge itself swells by the same numbers. */
export function runePose(t: number, burst: number): { scale: number; light: number; x: number } {
  if (t < burst) {
    const full = burst - BREATH_MS;
    const f = full > 160 ? Math.pow(seg(t, 80, full), 1.4) : smooth(0, full, t); // a hot rune is nearly full already
    const held = smooth(full, burst - 6, t);
    return { scale: 1 + 0.15 * f - 0.07 * held, light: 0.42 * f + 0.16 * held, x: 0 };
  }
  const k = t - burst;
  return { scale: 1 + 0.26 * Math.exp(-k * 0.013) * Math.cos(k * 0.024), light: 0.62 * Math.exp(-k * 0.011), x: -9 * Math.exp(-k * 0.014) * Math.cos(k * 0.02) };
}

/** The rune itself: it fills, holds one breath while a thin ring closes on it, and kicks. `r` sizes it to the badge. */
function rune(b: GlassBuffer, t: number, r: number, big: number): void {
  const full = aim.burst - BREATH_MS;
  const { qx, qy } = aim;
  const f = full > 160 ? Math.pow(seg(t, 80, full), 1.3) : smooth(0, full, t);
  const off = 1 - smooth(aim.burst + 20, aim.burst + 150, t);
  b.shape(GLOW, qx, qy, (84 + 30 * f) * r, (84 + 30 * f) * r, 0, 0.5, 0.62 * f * off, 0.9);
  b.shape(GLOW, qx, qy, 78 * r, 78 * r, 0, 0.95, 1.1 * runePose(t, aim.burst).light, 0.7);
  const n = full > 260 ? Math.round((full - 40) / 6.5) : 0;
  for (let k = 0; k < n; k++) { // glints out of the air round it, spiralling in faster and faster
    const life = 160 + 70 * roll(k, 180);
    const p = (t - 30 - (full - 30 - life) * (k / (n - 1))) / life;
    if (p <= 0 || p >= 1) continue;
    const v = Math.pow(p, 2.1);
    const a = roll(k, 181) * TAU + 1.5 * v;
    const d = lerp(86 + 84 * roll(k, 182), 16, v) * Math.max(0.8, r);
    const alpha = smooth(0, 0.3, p);
    if (k % 4 === 0) glint(b, qx + Math.cos(a) * d, qy + Math.sin(a) * d, 24, alpha, k);
    else b.shape(SPARK, qx + Math.cos(a) * d, qy + Math.sin(a) * d, 11 + 30 * v, 4.2 + 2.4 * roll(k, 183), a + Math.PI - 0.35, 0.8, alpha, 0.6, k);
  }
  const c = seg(t, full - 25, aim.burst - 4);
  if (c > 0 && c < 1) { const g = lerp(112, 62, easeIO(c)) * r; b.shape(RING, qx, qy, g, g, 0, 0.95, 0.75 * Math.sin(Math.PI * c), 0.6, 3); }
  const k = t - aim.burst;
  if (k < 0) return;
  b.shape(STAR, qx, qy, 128 * big * r, 128 * big * r, 1.1, 0.85, 0.85 * (1 - smooth(0, 95, k)), 0.6, 7);
  if (k < 150) { const g = (60 + 85 * easeOut(k / 150)) * r; b.shape(RING, qx, qy, g, g, 0, 0.95, 0.8 * (1 - smooth(15, 150, k)), 0.6, 5); }
  dust(b, k, qx, qy, 20, 140, KICK_DUST);
}

const STRAND_HEAT = [0.62, 0.45, 0.4, 0.26];
const STRAND_ALPHA = [1, 0.9, 0.8, 0.62];
const STRAND_WIDTH = [9.5, 7.5, 6, 30];
/** The tendril: three braided strands in a soft wide one, a bright head, and the sparkles it leaves behind. */
function tendril(b: GlassBuffer, t: number, big: number): void {
  if (t < aim.burst) return;
  const head = headAt(t);
  const tail = tailAt(t);
  if (head > tail) {
    const N = 46;
    const step = (head - tail) / N;
    for (let s = 0; s < 4; s++) {
      const wide = s === 3;
      for (let i = 0; i <= N; i++) {
        const f = i / N;
        const u = lerp(tail, head, f);
        let p = along(Math.min(head, u + step));
        let dx = p.x;
        let dy = p.y;
        p = along(Math.max(tail, u - step));
        dx -= p.x;
        dy -= p.y;
        const l = Math.hypot(dx, dy) || 1;
        p = along(u);
        const env = Math.sin(Math.PI * (f * 0.5 + 0.5)) * smooth(0, 0.12, f) * (u < 1 ? smooth(0, 0.25, u) : 1);
        const amp = wide ? 0 : (11 + 4 * s) * big * Math.min(1, env + 0.05) * Math.sin(u * (7.5 + 1.7 * s) + s * 2.1 - t * 0.021);
        const o = i * 6;
        PATH[o] = p.x - (dy / l) * amp;
        PATH[o + 1] = p.y + (dx / l) * amp;
        PATH[o + 2] = -dy / l;
        PATH[o + 3] = dx / l;
        PATH[o + 4] = STRAND_WIDTH[s]! * big * Math.pow(smooth(0, 0.22, f), 0.8) * (wide ? 1 : 1 - 0.35 * smooth(0.9, 1, f));
        PATH[o + 5] = u;
      }
      b.ribbon(N + 1, STRAND_HEAT[s]!, STRAND_ALPHA[s]! * (1 - smooth(aim.hit + 40, aim.hit + 100, t)), wide ? 0.45 : 0.5, s * 1.7 + aim.seed, t * 0.0034);
    }
    if (t < aim.hit) {
      const p = along(head);
      b.shape(GLOW, p.x, p.y, 46 * big, 46 * big, 0, 0.75, 0.85, 0.9);
      glint(b, p.x, p.y, 44 * big, 0.95, 4);
    }
  }
  for (let k = 0; k < 64; k++) { // they twinkle, drift out and sink
    const u = (2 * (k + 0.5 * roll(k, 150 + aim.seed))) / 64;
    const age = t - passed(u);
    const p = age / (230 + 260 * roll(k, 151 + aim.seed));
    if (age < 0 || p >= 1) continue;
    const c = along(u);
    const a = roll(k, 152 + aim.seed) * TAU;
    const r = 6 + (16 + 34 * roll(k, 153 + aim.seed)) * easeOut(p);
    const x = c.x + Math.cos(a) * r;
    const y = c.y + Math.sin(a) * r + 34 * p * p;
    const tw = Math.pow(Math.abs(Math.sin(age * 0.017 + k * 2.3)), 1.6) * (1 - p);
    if (k % 4 === 0) glint(b, x, y, (13 + 12 * roll(k, 154)) * big * (0.4 + 0.6 * tw), tw, k);
    else { const z = (2.2 + 2.6 * roll(k, 155)) * big * 2.6; b.shape(GLOW, x, y, z, z, 0, 0.8, tw, 0.8); }
  }
}

/** The hit on the struck card, `m` ms on: a white star, a flash over the card, glass dust and a few sparkles. */
function hit(b: GlassBuffer, m: number, shared: boolean): void {
  if (m < 0) return;
  const q = aim.power;
  const { ex, ey, tx, ty } = aim;
  b.shape(GLOW, tx, ty, 118, 138, 0, 1, (shared ? 0.25 : 0.42) * Math.exp(-m * 0.03), 0.35);
  b.shape(STAR, ex, ey, 150 * q, 150 * q, 0.4, 0.8, (shared ? 0.5 : 0.72) * (1 - smooth(0, 62, m)), 0.55, 4);
  b.shape(GLOW, tx, ty, 120 * q, 135 * q, 0, 0.4, (shared ? 0.2 : 0.34) * Math.exp(-m * 0.03), 0.9);
  dust(b, m, ex, ey, Math.round(44 * q), 90 + aim.seed, HIT_DUST);
  for (let k = 0; k < 9; k++) {
    const p = m / (220 + 180 * roll(k, 161 + aim.seed));
    if (p >= 1) continue;
    const a = roll(k, 160 + aim.seed) * TAU;
    const r = (40 + 60 * roll(k, 162 + aim.seed)) * q * easeOut(p) + 14;
    glint(b, ex + Math.cos(a) * r, ey + Math.sin(a) * r + 30 * p * p, (18 + 14 * roll(k, 163)) * q, Math.sin(Math.PI * Math.min(1, p * 1.6 + 0.25)) * (1 - p), k);
  }
}

/** The badge size the rune's light was drawn round, in art px. */
const ART_RUNE_W = 112;

/** PURE: one frame of a shot. `over` is drawn over the cards; `under` is the light it throws on the board. */
export function writeWardTendril(b: GlassBuffer, half: 'over' | 'under', t: number, shot: WardShot): void {
  const k = shot.card / ART_CARD_W;
  b.begin(shot.sx, shot.sy, k);
  if (t < 0 || t >= wardEndMs(shot.burst)) return;
  aimAt(shot, t, k);
  const big = shot.power > 1 ? 1.25 : 1;
  const m = t - aim.hit;
  // A game badge is smaller than the sketch's rune: its light shrinks with it, but never so far that it stops reading.
  const r = clamp(shot.rune / k / ART_RUNE_W, 0.62, 1);
  const charge = smooth(aim.burst, aim.catch, t) * (1 - smooth(aim.catch + 10, aim.catch + 110, t));
  if (half === 'under') {
    const light = (x: number, y: number, size: number, alpha: number): void => b.shape(GLOW, x, y, size, size * 0.75, 0, 0.45, alpha, 0.85);
    if (shot.lead) light(aim.qx, aim.qy, 150 * r, 0.45 * Math.pow(seg(t, 80, aim.burst - BREATH_MS), 1.3) * (1 - smooth(aim.burst + 20, aim.burst + 150, t)));
    light(aim.cx, aim.cy, 150, 0.4 * charge);
    if (t >= aim.burst && m < 0) { const p = along(headAt(t)); light(p.x, p.y + 50, 130, 0.4); }
    if (t > aim.catch && m < 0) light(aim.tx, aim.ty, 190, 0.4 * seg(t, aim.catch, aim.hit));
    if (m >= 0) light(aim.tx, aim.ty, 310 * aim.power, 0.85 * Math.exp(-m * 0.008) * (1 - smooth(300, 450, m)));
    return;
  }
  const glass = shot.parts > 0;
  if (glass) {
    if (shot.part === 0) { shellBreak(b, t, aim.sx, aim.sy, aim.seed); wisps(b, t, big); }
    b.shape(GLOW, aim.cx, aim.cy, 120 * big, 140 * big, 0, 0.5, 0.28 * charge, 0.9);
  }
  if (shot.lead) rune(b, t, r, big);
  const c = t - aim.catch;
  if (c >= 0) b.shape(STAR, aim.cx, aim.cy, 70 * big, 70 * big, 0.7, 0.85, 0.6 * (1 - smooth(0, 85, c)), 0.6, 9);
  const near = smooth(aim.catch - 45, aim.catch, t) * (1 - smooth(aim.catch, aim.catch + 70, t));
  const shimmer = smooth(90, 200, t) * (1 - smooth(aim.catch, aim.catch + 60, t));
  if (glass) for (const p of PIECES) {
    if (p.rank % shot.parts !== shot.part) continue;
    const o = float(pose, p, t);
    const g = t - o.land;
    if (g < 0) {
      if (o.go > 0.03) b.shape(GLOW, o.x, o.y, 32, 32, 0, 0.45, 0.28, 0.9);
      const flash = Math.pow(Math.max(0, Math.cos(o.turn * 2 + p.rank)), 10);
      const wave = Math.pow(Math.max(0, Math.sin(t * 0.013 - (o.x - aim.sx) * 0.021 + (o.y - aim.sy) * 0.012)), 6);
      glassPiece(b, p, o.x, o.y, o.turn, o.rot, o.scale, 1, 0.65 * Math.exp(-t * 0.045) + 0.4 * flash + 0.4 * near + 0.34 * shimmer * wave, aim.power);
    } else {
      const a = roll(p.rank, 92 + aim.seed) * TAU;
      const d = p.firm ? 14 : 24 + 26 * roll(p.rank, 93 + aim.seed);
      const x = aim.ex + Math.cos(a) * d;
      const y = aim.ey + Math.sin(a) * d * 1.1;
      if (!p.firm && g < 60 && o.land < aim.hit) b.shape(STAR, x, y, 32, 32, p.rank, 0.8, 0.6 * (1 - smooth(0, 42, g)), 0.5, p.rank);
      glassBits(b, p, g, x, y, float(landed, p, o.land), aim.angle, aim.power);
    }
  }
  tendril(b, t, big);
  hit(b, m, shot.shared);
}

// ── the struck card ─────────────────────────────────────────────────────────────────────────────────────────────────
export const SHOVE_MS = 440;
/** The struck card's shove `b` ms after the hit, for a shot along (dx, dy): driven along the shot, then it springs home.
 *  Px at the card width the look was drawn at. */
export function shoveAt(b: number, dx: number, dy: number, power: number): { x: number; y: number; deg: number } {
  if (b < 0) return { x: 0, y: 0, deg: 0 };
  const k = 1.1 * power;
  const push = 24 * k * Math.exp(-b * 0.0095) * Math.cos(b * 0.021);
  const turn = 0.085 * k * (dx < 0 ? -1 : 1) * Math.exp(-b * 0.008) * Math.cos(b * 0.023);
  return { x: dx * push, y: dy * push, deg: (turn * 180) / Math.PI };
}
