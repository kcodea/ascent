/**
 * WARD APPLIED AND WARD BROKEN, as pure arithmetic (R-FX-WARD-SNAP-01; the concept page the owner picked is the spec).
 *
 * GAIN: the shell grows out of the chest with its ring already on the edge, too big, ripples of light running out through
 * it. It hangs for a blink, then snaps down into place with a flash and a ring of sparks. One soft wave rolls off it.
 * RIM: a Ward a minion gives itself. Two small lights run up its rim and meet at the top, the glass filling in behind them.
 * SHOTS: what carries a Ward one minion gives another. Two white hot motes swing wide of each other and meet in the chest,
 * shedding magic that is joined to nothing: it drifts, thins, tears into holes and dies where it was let go.
 * BREAK: the shell holds white for a blink where the blow landed, then its plates burst away from that point.
 *
 * Everything is a function of the effect's own clock and holds no state, so it slows, races and scrubs with combat speed.
 * No Pixi and no DOM here, so it is unit-tested directly. Timing is `wardSnapClock.ts`.
 */
import {
  WARD_AURA_MS, WARD_BREAK_END_MS, WARD_BREAK_HOLD_MS, WARD_DROP_MS, WARD_GAIN_END_MS, WARD_GATHER_MS, WARD_GLARE_MS, WARD_GROWN_MS,
  WARD_HIT_MS, WARD_RIM_END_MS, WARD_RIM_GLINT_MS, WARD_RIM_MEET_MS, WARD_RIM_SEAT_MS, WARD_SEAT_MS, WARD_SHOTS_END_MS, WARD_TRAVEL_MS, type WardSnapMode,
} from './wardSnapClock';

/** The shell in the frame the look was drawn in; everything scales by the real shell's width over this. */
export const SNAP_SHELL_W = 184;
export const SNAP_SHELL_H = 236;
/** The shell's picture has a little room round it for the glow. */
const PIC_W = SNAP_SHELL_W / 0.8917;
const PIC_H = SNAP_SHELL_H / 0.9105;
/** The light under the card sits on the card's centre, this far above the shell's. */
const CARD_Y = -6;

// The shader's shapes (`primitives/wardSnap.ts`).
export const GLOW = 0;
export const SPARK = 1;
export const RING = 2;
export const PICTURE = 4;
export const STRAND = 5;
export const PLATE = 6;
export const WISP = 7;

export const SNAP_FLOATS = 14;
/** Where the card's two stat badges sit (art px from the shell's centre, left and right alike): a forming Ward is drawn
 *  round them, so the numbers are never covered. */
export const BADGE_X = 61;
export const BADGE_Y = 71;
/** "Nowhere near a badge". */
const CLEAR = 9999;
export const SNAP_MAX_QUADS = 460;

const TAU = Math.PI * 2;
const clamp = (x: number, a = 0, b = 1): number => (x < a ? a : x > b ? b : x);
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const seg = (t: number, a: number, b: number): number => clamp((t - a) / (b - a));
const smooth = (a: number, b: number, x: number): number => { const t = seg(x, a, b); return t * t * (3 - 2 * t); };
const easeIn = (x: number): number => x * x * x;
const easeOut = (x: number): number => 1 - Math.pow(1 - x, 3);
const easeInOut = (x: number): number => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(2 - 2 * x, 3) / 2);
/** A fixed pseudo-random lookup (0..1): the same piece flies the same way every frame. */
function roll(a: number, b: number): number {
  let x = Math.imul((a * 7919 + b * 104729 + 17) ^ 0x9e3779b9, 0x85ebca6b);
  x ^= x >>> 13;
  x = Math.imul(x, 0xc2b2ae35);
  x ^= x >>> 16;
  return (x >>> 0) / 4294967296;
}

/** One hexagon plate. Corners and centre are in the shell picture's own 0..1 space. */
export interface Plate {
  v: ReadonlyArray<readonly [number, number]>;
  cx: number;
  cy: number;
  /** 0 in the middle, 1 at the rim; which way it lies; and how far from the middle in art px. */
  rr: number;
  an: number;
  dx: number;
  dy: number;
}

const PER_ROW = 7;
export const PLATES: readonly Plate[] = (() => {
  const r = 1 / (PER_ROW * Math.sqrt(3));
  const ry = (r * SNAP_SHELL_W) / SNAP_SHELL_H;
  const out: Plate[] = [];
  for (let j = -12; j <= 12; j++) {
    for (let i = -12; i <= 12; i++) {
      const cx = 0.5 + (i + (j & 1 ? 0.5 : 0)) * r * Math.sqrt(3);
      const cy = 0.5 + j * ry * 1.5;
      const rr = Math.hypot((cx - 0.5) / 0.4459, (cy - 0.5) / 0.4553);
      if (rr > 1 + (0.62 * r) / 0.4459) continue;
      const v: Array<[number, number]> = [];
      for (let k = 0; k < 6; k++) {
        const a = (k * Math.PI) / 3 + Math.PI / 6;
        v.push([cx + Math.cos(a) * r, cy + Math.sin(a) * ry]);
      }
      out.push({ v, cx, cy, rr: Math.min(1, rr), an: Math.atan2((cy - 0.5) * 1.28, cx - 0.5), dx: (cx - 0.5) * PIC_W, dy: (cy - 0.5) * PIC_H });
    }
  }
  return out;
})();

export interface PlatePose { x: number; y: number; rot: number; scale: number; alpha: number; light: number }

/** THE ONE MOVE: how big the shell and its ring are against the seated shell. Out fast, a hang, then hard down to 1. */
const TOO_BIG = 1.4;
export function shellSize(t: number): number {
  if (t < WARD_HIT_MS) return 0.2;
  if (t < WARD_GROWN_MS) return lerp(0.24, TOO_BIG, 1 - Math.pow(1 - seg(t, WARD_HIT_MS, WARD_GROWN_MS), 2.6));
  if (t < WARD_DROP_MS) return TOO_BIG + 0.035 * Math.sin(Math.PI * 0.5 * seg(t, WARD_GROWN_MS, WARD_DROP_MS));
  return lerp(TOO_BIG + 0.035, 1, Math.pow(seg(t, WARD_DROP_MS, WARD_SEAT_MS), 1.7));
}

/** Three ripples of light run out through the shell while it is up, and are gone as it drops. */
const RIPPLES = 3;
const rippleAt = (t: number, z: number): number => t - WARD_HIT_MS - 62 - z * 78;
const dropping = (t: number): number => 1 - smooth(WARD_DROP_MS, WARD_SEAT_MS, t);

/** Where a plate is while the shell forms, on a shell of size 1. Null before the shell has reached it. */
export function platePoseIn(t: number, p: Plate): PlatePose | null {
  const u = clamp((t - WARD_HIT_MS - 190 * Math.pow(p.rr, 0.8)) / 130);
  if (u <= 0) return null;
  const g = easeOut(u);
  let light = 0.62 * (1 - smooth(0.2, 1, u));
  for (let z = 0; z < RIPPLES; z++) light += 0.34 * Math.exp(-Math.pow((p.rr - rippleAt(t, z) / 210) / 0.13, 2)) * dropping(t);
  return { x: -Math.cos(p.an) * 14 * (1 - g), y: -Math.sin(p.an) * 18 * (1 - g), rot: 0, scale: lerp(0.5, 1, g), alpha: smooth(0, 0.5, u), light };
}

/** How far up the rim the two lights are (0 at the foot, 1 at the top): they leave and arrive softly. */
export const rimReach = (t: number): number => easeInOut(clamp(t / WARD_RIM_MEET_MS));
/** How far up the rim a plate is. */
const rimPlace = (p: Plate): number => 1 - Math.abs(Math.atan2(p.dx / 92, p.dy / 118)) / Math.PI;
/** A plate of a Ward a minion gives itself: it never moves, it lights up as the lights pass it. Null before that. */
export function platePoseRim(t: number, p: Plate): PlatePose | null {
  const l = rimReach(t) - (1 - rimPlace(p)) * 0.85;
  if (l <= 0) return null;
  return { x: 0, y: 0, rot: 0, scale: 1, alpha: smooth(0, 0.14, l), light: 0.45 * Math.exp(-l * 7) };
}

/** Where a plate is while the shell breaks from a blow on its `aim` side. Null once it has gone. */
export function platePoseOut(t: number, p: Plate, i: number, aim: number): PlatePose | null {
  const d = Math.hypot(p.dx - Math.cos(aim) * SNAP_SHELL_W * 0.42, p.dy - Math.sin(aim) * SNAP_SHELL_H * 0.42) / 215;
  const q = t - WARD_BREAK_HOLD_MS;
  if (q < 0) {
    const j = 1.6 * Math.sin(t * 0.9 + i);
    return { x: j, y: -j * 0.6, rot: 0, scale: 1, alpha: 1, light: 0.35 + 0.5 * Math.exp(-d * 2.2) };
  }
  const l = q - d * 46;
  if (l < 0) return { x: 0, y: 0, rot: 0, scale: 1, alpha: 1, light: 0.6 };
  const u = l / (310 + 130 * roll(i, 8));
  if (u >= 1) return null;
  const big = roll(i, 6) > 0.72;
  const v = easeOut(u);
  const n = Math.atan2(p.dy / 118 - Math.sin(aim) * 0.28, p.dx / 92 - Math.cos(aim) * 0.28);
  const r = (72 + 122 * roll(i, 4)) * v;
  return {
    x: Math.cos(n) * r,
    y: Math.sin(n) * r,
    rot: (roll(i, 2) - 0.5) * 3.6 * v,
    scale: (1 + (big ? 0.62 : 0.2) * Math.sin(Math.PI * Math.min(1, u * 1.15))) * (1 - 0.45 * u),
    alpha: 1 - smooth(0.5, 1, u),
    light: 0.75 * (1 - u),
  };
}

/** THE GLARE, `q` ms after the ring seats: full, then an eased fade that reaches nothing with no step in it. */
export const glare = (q: number): number => Math.pow(1 - smooth(0, WARD_GLARE_MS, q), 2);

/** How much the warded card swells while the shell grows, and gives as it lands. It never leaves its place. */
export function cardSwell(t: number): number {
  if (t < WARD_HIT_MS) return 1;
  const q = t - WARD_SEAT_MS;
  if (q < 0) return 1 + 0.045 * (smooth(WARD_HIT_MS, WARD_DROP_MS, t) - smooth(WARD_DROP_MS, WARD_SEAT_MS, t));
  return 1 - 0.1 * Math.exp(-q * 0.014) * Math.cos(q * 0.04);
}

/** One effect in flight, in art px round the shell's centre. */
export interface WardSnapShot {
  mode: WardSnapMode;
  /** The shell's centre in the world, and art px to world px. */
  x: number;
  y: number;
  k: number;
  resilient: boolean;
  /** GAIN: the card's own Ward has taken over, so the drawn shell is gone. */
  seated: boolean;
  /** BREAK: which side of the shell the blow landed on (radians). */
  aim: number;
  /** SHOTS: where the giver is, and whether this play draws the light that gathers in it (one does, for all it gives). */
  sx: number;
  sy: number;
  lead: boolean;
}

/** The quads of one frame. Everything drawn is in art px; `begin` places it in the world. */
export class SnapBuffer {
  readonly data = new Float32Array(SNAP_MAX_QUADS * 4 * SNAP_FLOATS);
  quads = 0;
  private drawn = 0;
  private ox = 0;
  private oy = 0;
  private k = 1;
  private pal = 0;
  private badges = false;

  begin(x: number, y: number, k: number, resilient: boolean, badges = false): void { this.badges = badges; this.quads = 0; this.ox = x; this.oy = y; this.k = k; this.pal = resilient ? 1 : 0; }

  /** Collapse whatever the previous frame drew past this one's end. Returns how many floats changed. */
  finish(): number {
    const end = this.quads * 4 * SNAP_FLOATS;
    const was = this.drawn * 4 * SNAP_FLOATS;
    if (was > end) this.data.fill(0, end, was);
    this.drawn = this.quads;
    return Math.max(end, was);
  }

  private vertex(i: number, x: number, y: number, u: number, v: number, kind: number, heat: number, alpha: number, add: number, a: number, b: number, seed = 0): void {
    const o = (this.quads * 4 + i) * SNAP_FLOATS;
    const D = this.data;
    D[o] = this.ox + x * this.k; D[o + 1] = this.oy + y * this.k; D[o + 2] = u; D[o + 3] = v;
    D[o + 4] = kind; D[o + 5] = heat; D[o + 6] = alpha; D[o + 7] = add;
    D[o + 8] = a; D[o + 9] = b; D[o + 10] = this.pal; D[o + 11] = seed;
    D[o + 12] = this.badges ? x : CLEAR; D[o + 13] = this.badges ? y : CLEAR;
  }

  /** A centred quad: half sizes w, h. Its uv runs -reach..reach. */
  shape(kind: number, x: number, y: number, w: number, h: number, rot: number, heat: number, alpha: number, add: number, a = 0, b = 0, reach = 1, seed = 0): void {
    if (alpha <= 0.003 || w <= 0 || h <= 0 || this.quads >= SNAP_MAX_QUADS) return;
    const c = Math.cos(rot);
    const s = Math.sin(rot);
    for (let i = 0; i < 4; i++) {
      const u = i & 1 ? 1 : -1;
      const v = i & 2 ? 1 : -1;
      this.vertex(i, x + u * w * c - v * h * s, y + u * w * s + v * h * c, u * reach, v * reach, kind, heat, alpha, add, a, b, seed);
    }
    this.quads++;
  }

  glow(x: number, y: number, r: number, heat: number, alpha: number, add = 0.6): void { this.shape(GLOW, x, y, r, r, 0, heat, alpha, add); }

  /** Light under the card, `r` times its size. */
  halo(r: number, heat: number, alpha: number, add = 0.6): void { this.shape(GLOW, 0, CARD_Y, 112.5 * r, 135 * r, 0, heat, alpha, add); }

  /** A true oval at `r` times the shell's own edge, softer inside than out. */
  ring(r: number, alpha: number, inner: number, outer: number): void {
    const reach = Math.min(1.5, 1 + outer * 2.6); // as far as its light goes
    this.shape(RING, 0, 0, (SNAP_SHELL_W / 2) * r * reach, (SNAP_SHELL_H / 2) * r * reach, 0, 0, clamp(alpha), 0, inner, outer, reach);
  }

  /** The whole shell's picture. `white`: how white hot it is. */
  shell(alpha: number, white: number, scale = 1): void {
    if (alpha <= 0.003 || this.quads >= SNAP_MAX_QUADS) return;
    for (let i = 0; i < 4; i++) {
      const u = i & 1;
      const v = i >> 1;
      this.vertex(i, (u - 0.5) * PIC_W * scale, (v - 0.5) * PIC_H * scale, u, v, PICTURE, white, alpha, 0, 0, 0);
    }
    this.quads++;
  }

  plate(p: Plate, at: PlatePose, alpha: number, scale = 1): void {
    const al = at.alpha * alpha;
    if (al <= 0.004) return;
    const c = Math.cos(at.rot) * at.scale * scale;
    const s = Math.sin(at.rot) * at.scale * scale;
    const x = p.dx * scale + at.x;
    const y = p.dy * scale + at.y;
    // Corners 0, 1, 2, 3 = rim, centre, rim, rim: the index order draws two of the hexagon's six triangles from them.
    for (let i = 0; i < 6 && this.quads < SNAP_MAX_QUADS; i += 2) {
      for (let j = 0; j < 4; j++) {
        const q = j === 1 ? null : p.v[(i + (j === 0 ? 0 : j - 1)) % 6]!;
        const u = q ? q[0] : p.cx;
        const v = q ? q[1] : p.cy;
        const lx = (u - p.cx) * PIC_W;
        const ly = (v - p.cy) * PIC_H;
        this.vertex(j, x + lx * c - ly * s, y + lx * s + ly * c, u, v, PLATE, at.light, al, 0, q ? 0 : 40, 0);
      }
      this.quads++;
    }
  }

  /** One stretch of a hair of light between two points of it, each with its own width, heat and strength. */
  hair(a: Hair, b: Hair, alpha: number, seed: number): void {
    if (this.quads >= SNAP_MAX_QUADS) return;
    for (let j = 0; j < 4; j++) {
      const p = j < 2 ? a : b;
      const side = j & 1 ? -1 : 1;
      this.vertex(j, p.x + p.nx * p.w * side, p.y + p.ny * p.w * side, p.v, side, STRAND, p.heat, p.alpha * alpha, 0.45, seed, 0);
    }
    this.quads++;
  }
}
interface Hair { x: number; y: number; nx: number; ny: number; w: number; v: number; heat: number; alpha: number }

/** A curve from (x0, y0) to the shell's centre, bent through (mx, my). */
interface Arc { x0: number; y0: number; mx: number; my: number }
const AT = { x: 0, y: 0, nx: 0, ny: 0, an: 0 };
const ARC: Arc = { x0: 0, y0: 0, mx: 0, my: 0 };

function pointOn(p: Arc, t: number, out: typeof AT): void {
  const u = 1 - t;
  // A quadratic that passes through (mx, my) half way.
  const cx = 2 * p.mx - p.x0 / 2;
  const cy = 2 * p.my - p.y0 / 2;
  out.x = u * u * p.x0 + 2 * u * t * cx;
  out.y = u * u * p.y0 + 2 * u * t * cy;
  const dx = 2 * u * (cx - p.x0) - 2 * t * cx;
  const dy = 2 * u * (cy - p.y0) - 2 * t * cy;
  const l = Math.hypot(dx, dy) || 1;
  out.nx = -dy / l;
  out.ny = dx / l;
  out.an = Math.atan2(dy, dx);
}

/** Sparks from a point: fast, then dragging to a stop. */
function sparks(b: SnapBuffer, l: number, x: number, y: number, n: number, seed: number, speed: number, life: number, size: number): void {
  if (l < 0) return;
  for (let k = 0; k < n; k++) {
    const p = l / (life * (0.4 + 0.75 * roll(k, seed)));
    if (p >= 1) continue;
    const a = (roll(k, seed + 1) + roll(k, seed + 6) - 1) * Math.PI;
    const s = speed * (0.25 + 0.95 * roll(k, seed + 2));
    const f = (1 - Math.exp(-l * 0.0065)) / 6.5;
    const z = size * (2 + 2.6 * roll(k, seed + 3)) * (1 - p * 0.55);
    b.shape(SPARK, x + Math.cos(a) * s * f, y + Math.sin(a) * s * f, z * 2 + s * Math.exp(-l * 0.0065) * 0.034, z, a, 1 - p * 0.6, 1 - smooth(0.55, 1, p), 0.3);
  }
}

function drawGain(b: SnapBuffer, half: 'over' | 'under', t: number, s: WardSnapShot): void {
  const hit = t - WARD_HIT_MS;
  const seat = t - WARD_SEAT_MS;
  if (hit < 0) return;
  const size = shellSize(t);
  if (half === 'under') {
    b.halo(1.2 + 0.9 * size, 0.5, 0.55 * smooth(0, 120, hit) * dropping(t));
    if (seat < 0) return;
    b.halo(2.1, 0.62, 0.8 * glare(seat));
    // One soft breath of light, wide and with no hard edge.
    const u = clamp(seat / WARD_AURA_MS);
    const o = 1 - Math.pow(1 - u, 2.4);
    const f = smooth(0, 0.06, u) * Math.pow(1 - u, 1.6);
    for (let z = -2; z <= 2; z++) b.ring(lerp(1, 1.42, o) * (1 + z * 0.085 * (0.5 + o)), 0.38 * f * (1 - Math.abs(z) * 0.22), 0.34, 0.22);
    b.halo(lerp(1.4, 2.7, o), 0.4, 0.36 * f, 0.45);
    return;
  }
  const plates = 1 - smooth(WARD_SEAT_MS, WARD_SEAT_MS + 10, t);
  if (plates > 0 && !s.seated) for (const p of PLATES) { const at = platePoseIn(t, p); if (at) b.plate(p, at, plates, size); }
  if (!s.seated) b.shell(0.55 * smooth(WARD_GROWN_MS - 150, WARD_DROP_MS, t) + 0.45 * smooth(WARD_DROP_MS, WARD_SEAT_MS, t), 0, size);
  b.glow(0, 0, lerp(60, 150, easeOut(clamp(hit / 170))), 0.95, 0.9 * Math.exp(-hit * 0.014), 0.5);
  if (seat < 0) {
    for (let z = 0; z < RIPPLES; z++) {
      const u = rippleAt(t, z) / 215;
      if (u > 0 && u < 1) b.ring(size * lerp(0.18, 0.97, Math.pow(u, 0.85)), 0.5 * Math.sin(Math.PI * Math.pow(u, 0.7)) * dropping(t), 0.13, 0.09);
    }
    const down = seg(t, WARD_DROP_MS, WARD_SEAT_MS);
    if (down > 0) for (let z = 6; z > 0; z--) b.ring(shellSize(t - z * 5), 0.42 * (1 - z / 7), 0.08, 0.04);
    b.ring(size, smooth(0, 70, hit), 0.085, 0.04);
    b.ring(size, (0.35 + 0.65 * down) * smooth(40, 150, hit), 0.035, 0.022);
    if (down > 0) b.shell(0.8 * down * down, 1, size);
    return;
  }
  // The flash sits on the card's own Ward, which gives with the card as it lands.
  const g = glare(seat);
  const give = cardSwell(t);
  b.shell(g, 1, give);
  b.shell(g * 0.7, 1, give);
  b.ring(0.98 * give, g, 0.09, 0.045);
  for (let z = 0; z < 24; z++) {
    const u = seat / (150 + 120 * roll(z, 5));
    if (u >= 1) continue;
    const d = ((z + roll(z, 1) * 0.8) / 24) * TAU;
    const r = (14 + 58 * roll(z, 2)) * easeOut(u);
    b.shape(SPARK, Math.cos(d) * (SNAP_SHELL_W * 0.5 + r), Math.sin(d) * (SNAP_SHELL_H * 0.5 + r),
      (28 * (1 - u) + 4) * (0.5 + roll(z, 3)), 2.3 + 2 * roll(z, 4), d, 0.95 - 0.3 * u, 1 - u * u, 0.5);
  }
}

/** The trail behind each light, in steps along the rim. */
const RIM_TRAIL = 22;
function drawRim(b: SnapBuffer, half: 'over' | 'under', t: number, s: WardSnapShot): void {
  const q = t - WARD_RIM_MEET_MS;
  const glint = q < 0 ? 0 : 0.28 * Math.pow(1 - clamp(q / WARD_RIM_GLINT_MS), 2);
  if (half === 'under') { b.halo(1.55, 0.5, 0.8 * glint); return; }
  if (!s.seated) {
    const plates = 1 - smooth(WARD_RIM_MEET_MS, WARD_RIM_SEAT_MS, t);
    for (const p of PLATES) { const at = platePoseRim(t, p); if (at) b.plate(p, at, plates); }
    b.shell(smooth(WARD_RIM_MEET_MS - 60, WARD_RIM_SEAT_MS, t), 0);
  }
  const v = rimReach(t);
  const lit = smooth(0, 30, t) * (1 - smooth(WARD_RIM_MEET_MS - 50, WARD_RIM_MEET_MS + 60, t));
  for (const side of [-1, 1]) for (let z = 0; z < RIM_TRAIL; z++) {
    const w = v - z * 0.011;
    if (w < 0) break;
    const a = Math.PI / 2 + side * w * Math.PI;
    const h = 1 - z / RIM_TRAIL;
    b.shape(GLOW, Math.cos(a) * SNAP_SHELL_W * 0.485, Math.sin(a) * SNAP_SHELL_H * 0.485, 5 + 11 * h, 4 + 7 * h, a + Math.PI / 2, lerp(0.6, 1, h), 0.42 * lit * h * h, 0.3);
  }
  b.shell(glint, 1);
}

function drawBreak(b: SnapBuffer, half: 'over' | 'under', t: number, s: WardSnapShot): void {
  const q = t - WARD_BREAK_HOLD_MS;
  if (half === 'under') {
    if (q < 0) return;
    b.halo(2.15, 0.6, 0.95 * Math.exp(-q * 0.009));
    b.halo(1.65, 0.45, 0.7 * Math.exp(-q * 0.009));
    if (q < 380) b.ring(lerp(0.98, 1.72, easeOut(q / 380)), 0.95 * (1 - smooth(0.3, 1, q / 380)), 0.12, 0.03);
    return;
  }
  for (let i = 0; i < PLATES.length; i++) { const at = platePoseOut(t, PLATES[i]!, i, s.aim); if (at) b.plate(PLATES[i]!, at, 1); }
  const hx = Math.cos(s.aim) * SNAP_SHELL_W * 0.42;
  const hy = Math.sin(s.aim) * SNAP_SHELL_H * 0.42;
  if (q < 0) {
    const u = t / WARD_BREAK_HOLD_MS;
    b.glow(hx, hy, lerp(46, 92, u), 0.95, 0.95, 0.5);
    b.shell(1, 0.55 + 0.4 * u);
    return;
  }
  b.shell(Math.exp(-q * 0.022), 1);
  b.glow(hx, hy, 78, 0.8, 0.8 * Math.exp(-q * 0.015));
  for (let z = 0; z < 28; z++) {
    const u = q / ((260 + 300 * roll(z, 5)) * Math.sqrt(1.15));
    if (u >= 1) continue;
    const d = s.aim + Math.PI + (roll(z, 1) - 0.5) * 3.6;
    const r = (50 + 210 * roll(z, 2)) * 1.15 * easeOut(u);
    // Everything is gone by the effect's end, so the last sparks never blink off.
    const al = (1 - u * u) * (1 - smooth(WARD_BREAK_END_MS - 120, WARD_BREAK_END_MS, t));
    b.shape(SPARK, Math.cos(d) * (SNAP_SHELL_W * 0.34 + r), Math.sin(d) * (SNAP_SHELL_H * 0.34 + r),
      (24 * (1 - u) + 4) * (0.5 + roll(z, 3)), 2.2 + 2.2 * roll(z, 4), d, 0.95 - 0.4 * u, al, 0.5);
  }
}

function drawShots(b: SnapBuffer, half: 'over' | 'under', at: number, s: WardSnapShot): void {
  const t = at - WARD_GATHER_MS; // from the moment they leave
  if (half === 'under') {
    if (s.lead && t >= 0 && t < 300) b.shape(GLOW, s.sx, s.sy + CARD_Y, 112.5 * 1.5, 135 * 1.5, 0, 0.5, 0.8 * Math.exp(-t * 0.011), 0.6);
    return;
  }
  if (s.lead && t < 300) {
    if (t < 0) {
      for (let z = 0; z < 16; z++) {
        const from = roll(z, 9) * WARD_GATHER_MS * 0.45;
        const g = clamp((at - from) / (WARD_GATHER_MS * (0.45 + 0.1 * roll(z, 12))));
        if (g <= 0 || g >= 1) continue;
        const an = roll(z, 10) * TAU + 0.6 * g;
        const r = lerp(120 * (0.6 + 0.6 * roll(z, 11)), 10, easeIn(g));
        b.shape(SPARK, s.sx + Math.cos(an) * r, s.sy + Math.sin(an) * r, 8 + 30 * g, 3.2, an + Math.PI, 0.5 + 0.5 * g, smooth(0, 0.25, g), 0.4);
      }
      b.glow(s.sx, s.sy, lerp(20, 74, easeIn(clamp(at / WARD_GATHER_MS))), 0.85, smooth(0, WARD_GATHER_MS - 40, at), 0.5);
    } else {
      b.glow(s.sx, s.sy, 96, 0.85, Math.exp(-t * 0.014), 0.5);
      sparks(b, t, s.sx, s.sy, 12, 5, 460, 240, 1);
    }
  }
  if (t < 0) return;
  const len = Math.hypot(s.sx, s.sy) || 1;
  for (const side of [-1, 1]) {
    const w = side * (46 + Math.abs(s.sx) * 0.2);
    ARC.x0 = s.sx;
    ARC.y0 = s.sy;
    ARC.mx = s.sx / 2 + (s.sy / len) * w;
    ARC.my = s.sy / 2 - (s.sx / len) * w;
    drawMote(b, t, side > 0 ? 40 : 0, side > 0 ? 1.05 : 0.95);
  }
}

/** How far along its path a mote is: it leaves slowly and arrives fast. */
const MOTE_EASE = 2.15;
/** When the mote let go of the magic at `v` along the path (ms). */
const born = (v: number): number => WARD_TRAVEL_MS * Math.pow(v, 1 / MOTE_EASE);
const wobble = (x: number, s: number): number => Math.sin(x * 2.1 + s) * 0.5 + Math.sin(x * 4.7 + s * 2.3) * 0.3 + Math.sin(x * 9.3 + s * 0.7) * 0.2;
/** It is shed in uneven clumps, never as an even band. */
const clump = (v: number, s: number): number => clamp(0.62 + 1.25 * (Math.sin(v * 23 + s * 1.7) * 0.5 + Math.sin(v * 41 + s * 3.1) * 0.35 + Math.sin(v * 11 + s) * 0.3), 0.06, 1.35);
/** Where magic let go at `v` has drifted to `q` ms later (into AT): it keeps a little of its speed, and wanders further with age. */
function drift(v: number, q: number, s: number, amp: number, fr = 7): void {
  pointOn(ARC, v, AT);
  const k = 1 - Math.exp(-q / 260);
  const n = wobble(v * fr + q * 0.0016, s) * amp * k;
  const f = (16 + 14 * wobble(v * 5, s + 4)) * k;
  AT.x += AT.nx * n + AT.ny * f;
  AT.y += AT.ny * n - AT.nx * f - 9 * k * k;
}
const HAIR_STEPS = 40;
const HAIRS: [Hair, Hair] = [{ x: 0, y: 0, nx: 0, ny: 0, w: 0, v: 0, heat: 0, alpha: 0 }, { x: 0, y: 0, nx: 0, ny: 0, w: 0, v: 0, heat: 0, alpha: 0 }];

/** One mote along ARC, `t` ms after it leaves, and what it has shed. `sd` picks its pieces, `g` is its size. */
function drawMote(b: SnapBuffer, t: number, sd: number, g: number): void {
  const T = WARD_TRAVEL_MS;
  // A soft breath of light, thin and uneven.
  for (let z = 0; z < 46; z++) {
    const v = ((z + roll(z, 1 + sd)) / 46) * 0.97;
    const q = t - born(v);
    const u = q / ((200 + 470 * Math.pow(roll(z, 2 + sd), 1.6)) * (v > 0.82 ? 0.5 : 1));
    if (u <= 0 || u >= 1) continue;
    drift(v, q, sd + (z % 4) * 1.7, 46 * g);
    const w = (13 + 19 * roll(z, 3 + sd)) * (0.6 + 0.5 * v) * g * (1 + 0.7 * u);
    b.shape(GLOW, AT.x, AT.y, w * 1.9, w * 0.85, AT.an + (roll(z, 4 + sd) - 0.5) * u, lerp(0.62, 0.36, u),
      (0.24 + 0.34 * roll(z, 5 + sd)) * clump(v, sd) * smooth(0, 0.08, u) * Math.pow(1 - u, 1.3), 0.35);
  }
  // A few torn wisps inside it.
  for (let z = 0; z < 20; z++) {
    const v = ((z + roll(z, 11 + sd)) / 20) * 0.93;
    const q = t - born(v);
    const u = q / ((300 + 380 * roll(z, 12 + sd)) * (v > 0.82 ? 0.5 : 1));
    if (u <= 0 || u >= 1) continue;
    drift(v, q, sd + (z % 3) * 2 + 1, 40 * g);
    const w = (15 + 13 * roll(z, 13 + sd)) * (0.6 + 0.5 * v) * g;
    b.shape(WISP, AT.x, AT.y, w * (1.7 - 0.3 * u), w * 0.7, AT.an + (roll(z, 14 + sd) - 0.5) * 1.5 * u, lerp(0.78, 0.5, Math.sqrt(u)),
      0.52 * clump(v + 0.03, sd) * Math.pow(1 - u, 1.5), 0.55, 0.1 + u * 0.5, 3 + 2 * roll(z, 16 + sd), 1, roll(z, 15 + sd) * 9);
  }
  // Hairs of light that wander apart and break.
  const far = Math.min(0.975, Math.pow(clamp(t / T), MOTE_EASE));
  for (let h = 0; h < 3; h++) {
    const s = sd + h * 1.9;
    let open = false;
    let from = HAIRS[0];
    let to = HAIRS[1];
    for (let i = 0; i <= HAIR_STEPS; i++) {
      const v = (far * i) / HAIR_STEPS;
      const q = t - born(v);
      const u = q / ((330 + 90 * h) * (1 + 0.35 * wobble(v * 6, s + 2)) * (v > 0.85 ? 0.6 : 1));
      const al = u >= 1 || u < 0 ? 0
        : Math.pow(1 - u, 1.2) * smooth(u * 0.95 - 0.12, u * 0.95 + 0.22, 0.5 + 0.5 * wobble(v * 6 + h, s + q * 0.0008)) * smooth(0, 0.05, v + 0.02);
      if (al < 0.02) { open = false; continue; }
      drift(v, q, s, (40 + 20 * h) * g, 2.6);
      to.x = AT.x; to.y = AT.y; to.nx = AT.nx; to.ny = AT.ny; to.v = v;
      to.w = (4.2 + 3.4 * (h & 1)) * g * (1 - 0.5 * u) * (0.5 + 0.6 * v);
      to.heat = lerp(0.98, 0.45, Math.pow(u, 0.6));
      to.alpha = open && (i < HAIR_STEPS || t < T) ? al : 0; // a loose end fades in, never starts square
      if (open) {
        // Square to the way the hair itself runs here.
        const dx = to.x - from.x;
        const dy = to.y - from.y;
        const l = Math.hypot(dx, dy) || 1;
        to.nx = -dy / l; to.ny = dx / l;
        if (from.alpha === 0) { from.nx = to.nx; from.ny = to.ny; }
        b.hair(from, to, 0.62, 0.2 * h + sd);
      }
      open = true;
      [from, to] = [to, from];
    }
  }
  for (let z = 0; z < 9; z++) {
    const v = 0.12 + (0.82 * (z + roll(z, 21 + sd))) / 9;
    const q = t - born(v);
    const u = q / (170 + 200 * roll(z, 22 + sd));
    if (u <= 0 || u >= 1) continue;
    drift(v, q, sd + z, 54 * g);
    b.shape(SPARK, AT.x, AT.y, (11 * (1 - u) + 4) * g, 1.8 * g, AT.an + (roll(z, 24 + sd) - 0.5), 0.95 - 0.4 * u, (1 - u) * 0.8, 0.5);
  }
  if (t >= T) return;
  // The mote: small, round, white hot.
  const u = Math.pow(t / T, MOTE_EASE);
  pointOn(ARC, u, AT);
  const flick = 0.93 + 0.07 * Math.sin(t * 0.21 + sd);
  const i = smooth(0, 40, t);
  b.glow(AT.x, AT.y, 50 * g * flick, 0.55, 0.75 * i, 0.35);
  b.glow(AT.x, AT.y, 25 * g * flick, 0.8, 0.9 * i, 0.4);
  b.shape(GLOW, AT.x - AT.ny * 7 * u, AT.y + AT.nx * 7 * u, (13 + 11 * u) * g, 11 * g, AT.an, 1, i, 0.2);
  b.glow(AT.x, AT.y, 9.5 * g, 1, i, 0);
  b.glow(AT.x, AT.y, 7 * g, 1, i, 0);
}

/** Write one frame of `s` at `t` ms into `b`: the half drawn over the cards, or the light that lies under them. */
export function writeWardSnap(b: SnapBuffer, half: 'over' | 'under', t: number, s: WardSnapShot): void {
  b.begin(s.x, s.y, s.k, s.resilient, (s.mode === 'gain' || s.mode === 'rim') && half === 'over');
  if (t < 0) return;
  if (s.mode === 'gain') { if (t < WARD_GAIN_END_MS) drawGain(b, half, t, s); }
  else if (s.mode === 'rim') { if (t < WARD_RIM_END_MS) drawRim(b, half, t, s); }
  else if (s.mode === 'break') { if (t < WARD_BREAK_END_MS) drawBreak(b, half, t, s); }
  else if (t < WARD_SHOTS_END_MS) drawShots(b, half, t, s);
}
