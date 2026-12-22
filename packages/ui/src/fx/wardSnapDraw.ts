/**
 * WARD APPLIED AND WARD BROKEN, as pure arithmetic (R-FX-WARD-SNAP-01; the concept page the owner picked is the spec).
 *
 * GAIN: a bead of light drops into the chest, hexagon plates race from there to the rim and close into the shell, a ring
 * of light swells out, hangs, and slams back on with a flash and a ring of sparks. The flash eases away.
 * SHOTS: what carries a Ward one minion gives another. Two bright shots swing wide of each other and meet in the chest.
 * BREAK: the shell holds white for a blink where the blow landed, then its plates burst away from that point.
 *
 * Everything is a function of the effect's own clock and holds no state, so it slows, races and scrubs with combat speed.
 * No Pixi and no DOM here, so it is unit-tested directly. Timing is `wardSnapClock.ts`.
 */
import {
  WARD_BREAK_END_MS, WARD_BREAK_HOLD_MS, WARD_CLOSE_MS, WARD_GAIN_END_MS, WARD_GATHER_MS, WARD_GLARE_MS, WARD_HIT_MS, WARD_MEET_MS,
  WARD_RETURN_MS, WARD_SEAT_MS, WARD_SHOTS_END_MS, WARD_TRAVEL_MS, type WardSnapMode,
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
export const HEX = 3;
export const PICTURE = 4;
export const STRAND = 5;
export const PLATE = 6;

export const SNAP_FLOATS = 12;
export const SNAP_MAX_QUADS = 420;

const TAU = Math.PI * 2;
const clamp = (x: number, a = 0, b = 1): number => (x < a ? a : x > b ? b : x);
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const seg = (t: number, a: number, b: number): number => clamp((t - a) / (b - a));
const smooth = (a: number, b: number, x: number): number => { const t = seg(x, a, b); return t * t * (3 - 2 * t); };
const easeIn = (x: number): number => x * x * x;
const easeOut = (x: number): number => 1 - Math.pow(1 - x, 3);
const easeIO = (x: number): number => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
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

/** Where a plate is while the shell forms. Null before it has left the chest. It ends dead in its seat. */
export function platePoseIn(t: number, p: Plate): PlatePose | null {
  const at = WARD_HIT_MS + 232 * Math.pow(p.rr, 0.62);
  const u = clamp((t - at) / 112);
  if (u <= 0) return null;
  const w = 1 - easeIO(u);
  const l = t - at - 80;
  const past = 0.16 * Math.pow(p.rr, 3) * Math.sin(Math.PI * u);
  return {
    x: -Math.cos(p.an) * 34 * w + p.dx * past,
    y: -Math.sin(p.an) * 42 * w + p.dy * past,
    rot: 0,
    scale: (1 - 0.7 * w) * (1 + 0.16 * Math.sin(Math.PI * u)),
    alpha: Math.min(1, u * 3),
    light: l < 0 ? 0.6 : 0.6 * Math.exp(-l * 0.016),
  };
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

/** The ring's size against the shell's own edge, `l` ms after it leaves: out, a hang, then hard back on. */
export function ringSize(l: number): number {
  const out = easeOut(clamp(l / 150));
  const back = Math.pow(seg(l, WARD_RETURN_MS - WARD_CLOSE_MS, WARD_SEAT_MS - WARD_CLOSE_MS), 1.7);
  return lerp(lerp(0.98, 1.5, out) + 0.07 * smooth(120, WARD_RETURN_MS - WARD_CLOSE_MS, l), 0.97, back);
}

/** THE GLARE, `q` ms after the ring seats: full, then an eased fade that reaches nothing with no step in it. */
export const glare = (q: number): number => Math.pow(1 - smooth(0, WARD_GLARE_MS, q), 2);

/** How much the warded card swells while the shell grows, and gives as the ring lands. It never leaves its place. */
export function cardSwell(t: number): number {
  if (t < WARD_HIT_MS) return 1;
  const l = t - WARD_CLOSE_MS;
  const s = l < 0 ? 1 + 0.055 * Math.pow(smooth(WARD_HIT_MS, WARD_CLOSE_MS, t), 1.6) : 1 + 0.055 * Math.exp(-l * 0.013) * Math.cos(l * 0.026);
  const q = t - WARD_SEAT_MS;
  return q < 0 ? s : s * (1 - 0.115 * Math.exp(-q * 0.014) * Math.cos(q * 0.04));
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

  begin(x: number, y: number, k: number, resilient: boolean): void { this.quads = 0; this.ox = x; this.oy = y; this.k = k; this.pal = resilient ? 1 : 0; }

  /** Collapse whatever the previous frame drew past this one's end. Returns how many floats changed. */
  finish(): number {
    const end = this.quads * 4 * SNAP_FLOATS;
    const was = this.drawn * 4 * SNAP_FLOATS;
    if (was > end) this.data.fill(0, end, was);
    this.drawn = this.quads;
    return Math.max(end, was);
  }

  private vertex(i: number, x: number, y: number, u: number, v: number, kind: number, heat: number, alpha: number, add: number, a: number, b: number): void {
    const o = (this.quads * 4 + i) * SNAP_FLOATS;
    const D = this.data;
    D[o] = this.ox + x * this.k; D[o + 1] = this.oy + y * this.k; D[o + 2] = u; D[o + 3] = v;
    D[o + 4] = kind; D[o + 5] = heat; D[o + 6] = alpha; D[o + 7] = add;
    D[o + 8] = a; D[o + 9] = b; D[o + 10] = this.pal; D[o + 11] = 0;
  }

  /** A centred quad: half sizes w, h. Its uv runs -reach..reach. */
  shape(kind: number, x: number, y: number, w: number, h: number, rot: number, heat: number, alpha: number, add: number, a = 0, b = 0, reach = 1): void {
    if (alpha <= 0.003 || w <= 0 || h <= 0 || this.quads >= SNAP_MAX_QUADS) return;
    const c = Math.cos(rot);
    const s = Math.sin(rot);
    for (let i = 0; i < 4; i++) {
      const u = i & 1 ? 1 : -1;
      const v = i & 2 ? 1 : -1;
      this.vertex(i, x + u * w * c - v * h * s, y + u * w * s + v * h * c, u * reach, v * reach, kind, heat, alpha, add, a, b);
    }
    this.quads++;
  }

  glow(x: number, y: number, r: number, heat: number, alpha: number, add = 0.6): void { this.shape(GLOW, x, y, r, r, 0, heat, alpha, add); }

  /** Light under the card, `r` times its size. */
  halo(r: number, heat: number, alpha: number): void { this.shape(GLOW, 0, CARD_Y, 112.5 * r, 135 * r, 0, heat, alpha, 0.6); }

  /** A true oval at `r` times the shell's own edge, softer inside than out. */
  ring(r: number, alpha: number, inner: number, outer: number): void {
    this.shape(RING, 0, 0, (SNAP_SHELL_W / 2) * r * 1.2, (SNAP_SHELL_H / 2) * r * 1.2, 0, 0, clamp(alpha), 0, inner, outer, 1.2);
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

  /** A strand of light along `path` from `a` to `b` (0..1), `width` at its head and nothing at its tail. */
  strand(path: Arc, a: number, b: number, width: number, heat: number, alpha: number, seed: number): void {
    if (alpha <= 0.004) return;
    for (let i = 0; i < STRAND_QUADS && this.quads < SNAP_MAX_QUADS; i++) {
      for (let j = 0; j < 4; j++) {
        const f = (i + (j >> 1)) / STRAND_QUADS;
        const w = width * Math.pow(f, 0.9) * (j & 1 ? -1 : 1);
        pointOn(path, lerp(a, b, f), AT);
        this.vertex(j, AT.x + AT.nx * w, AT.y + AT.ny * w, f, j & 1 ? -1 : 1, STRAND, heat, alpha, 0.25, seed, 0);
      }
      this.quads++;
    }
  }
}

const STRAND_QUADS = 22;
/** A curve from (x0, y0) to the shell's centre, bent through (mx, my). */
interface Arc { x0: number; y0: number; mx: number; my: number }
const AT = { x: 0, y: 0, nx: 0, ny: 0 };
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
  const close = t - WARD_CLOSE_MS;
  const seat = t - WARD_SEAT_MS;
  // The close's flash hands over to the ring's: it is gone by the time the ring's has eased out.
  const early = 1 - smooth(WARD_CLOSE_MS + 160, WARD_CLOSE_MS + 500, t);
  if (half === 'under') {
    if (hit >= 0 && hit < 300) b.halo(1.6, 0.6, 0.64 * Math.exp(-hit * 0.013));
    if (close >= 0) b.halo(2, 0.6, 0.95 * early * Math.exp(-close * 0.0085));
    if (seat >= 0) { b.halo(2.35, 0.7, glare(seat)); b.halo(1.6, 0.8, glare(seat * 1.25)); }
    return;
  }
  const scale = cardSwell(t);
  const plates = 1 - smooth(475, 580, t);
  if (plates > 0) for (const p of PLATES) { const at = platePoseIn(t, p); if (at) b.plate(p, at, plates, scale); }
  if (!s.seated) b.shell(smooth(435, 550, t), 0, scale);
  // The bead of light that starts it.
  if (hit < 0) b.glow(0, 0, lerp(120, 46, easeIn(t / WARD_HIT_MS)) * 1.6, 0.85, smooth(0, WARD_HIT_MS / 2, t), 0.55);
  else {
    b.glow(0, 0, lerp(70, 130, easeOut(clamp(hit / 120))) * 1.6, 0.8, 0.85 * Math.exp(-hit * 0.022), 0.55);
    if (hit < 300) sparks(b, hit, 0, 0, 6, 33, 560, 240, 1.1);
    if (close < 0) { const g = seg(t, WARD_HIT_MS, WARD_CLOSE_MS); b.glow(0, 0, lerp(60, 120, g), 0.75, 0.5 * Math.pow(g, 1.5), 0.5); }
  }
  if (close < 0) return;
  b.shell(0.8 * early * Math.exp(-close * 0.009), 1, scale);
  if (seat < 0) {
    const back = seg(t, WARD_RETURN_MS, WARD_SEAT_MS);
    if (back > 0) for (let z = 7; z > 0; z--) b.ring(ringSize(close - z * 5), 0.55 * (1 - z / 8), 0.09, 0.04);
    b.ring(ringSize(close), smooth(0, 30, close), lerp(0.11, 0.08, back), lerp(0.03, 0.05, back));
    if (back > 0) b.ring(ringSize(close), back, 0.05, 0.03);
    return;
  }
  const g = glare(seat);
  b.shell(g, 1, scale);
  b.shell(g * 0.8, 1, scale);
  b.ring(0.98, g, 0.12, 0.05);
  b.ring(0.98, g, 0.05, 0.03);
  for (let z = 0; z < 26; z++) {
    const u = seat / (150 + 130 * roll(z, 5));
    if (u >= 1) continue;
    const d = ((z + roll(z, 1) * 0.8) / 26) * TAU;
    const r = (18 + 64 * roll(z, 2)) * easeOut(u);
    b.shape(SPARK, Math.cos(d) * (SNAP_SHELL_W * 0.5 + r), Math.sin(d) * (SNAP_SHELL_H * 0.5 + r),
      (30 * (1 - u) + 4) * (0.5 + roll(z, 3)), 2.4 + 2 * roll(z, 4), d, 0.95 - 0.3 * u, 1 - u * u, 0.5);
  }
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
  const T = WARD_TRAVEL_MS;
  const size = 0.52 + 0.3 * Math.pow(clamp(t / T), 1.4);
  const head = Math.pow(clamp(t / T), 2.15);
  const fade = 1 - smooth(T, T + 110, t);
  const tail = Math.max(0, head - 0.55 * (t < T ? 1 : 1 - smooth(T, T + 90, t)));
  const len = Math.hypot(s.sx, s.sy) || 1;
  for (const side of [-1, 1]) {
    const w = side * (46 + Math.abs(s.sx) * 0.2);
    ARC.x0 = s.sx;
    ARC.y0 = s.sy;
    ARC.mx = s.sx / 2 + (s.sy / len) * w;
    ARC.my = s.sy / 2 - (s.sx / len) * w;
    if (head - tail > 0.02) {
      for (let z = 0; z < 26; z++) {
        const v = (z + 1) / 26;
        pointOn(ARC, lerp(tail, head, v), AT);
        b.glow(AT.x, AT.y, (6 + 34 * Math.pow(v, 1.2)) * size, 0.45 + 0.2 * v, 0.5 * fade * v, 0.35);
      }
      b.strand(ARC, tail, head, 70 * size, 0.45, fade, side > 0 ? 3.3 : 0.3);
      b.strand(ARC, lerp(tail, head, 0.15), head, 34 * size, 0.98, fade, side > 0 ? 3.7 : 0.7);
    }
    if (t < T) {
      pointOn(ARC, head, AT);
      b.glow(AT.x, AT.y, 82 * size, 0.7, 0.9);
      b.glow(AT.x, AT.y, 36 * size, 1, 1, 0.4);
      b.shape(HEX, AT.x, AT.y, 25 * size, 25 * size, t * 0.03, 0.75, 1, 0);
    }
  }
  if (t > T - 110 && t < T) { const g = seg(t, T - 110, T); b.glow(0, 0, lerp(20, 64, g), 0.7, 0.55 * g, 0.5); }
}

/** Write one frame of `s` at `t` ms into `b`: the half drawn over the cards, or the light that lies under them. */
export function writeWardSnap(b: SnapBuffer, half: 'over' | 'under', t: number, s: WardSnapShot): void {
  b.begin(s.x, s.y, s.k, s.resilient);
  if (t < 0) return;
  if (s.mode === 'gain') { if (t < WARD_GAIN_END_MS) drawGain(b, half, t, s); }
  else if (s.mode === 'break') { if (t < WARD_BREAK_END_MS) drawBreak(b, half, t, s); }
  else if (t < WARD_SHOTS_END_MS) drawShots(b, half, t, s);
}
/** Kept beside the drawing for its tests: when the two shots are together in the chest. */
export const SHOTS_MEET_MS = WARD_MEET_MS;
