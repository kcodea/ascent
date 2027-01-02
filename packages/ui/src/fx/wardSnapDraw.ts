/**
 * WARD APPLIED AND WARD BROKEN, as pure arithmetic (R-FX-WARD-SNAP-01; the concept page the owner picked is the spec).
 *
 * GAIN: streams of light spiral in from all around while two lights climb the rim, and clear glass lights up behind them tile by tile.
 * It grows a little too big, hangs for a blink and snaps down into place. Mist and motes stay where they were let go and play to their end;
 * the glass, its lights and the streams go wherever the card goes, also into the player's hand.
 * MELT: the minion was sold. The glass is eaten away into light; a Ward still forming lets its streams open out again and fade.
 * SHOTS: what carries a Ward one minion gives another. Two white hot motes swing wide of each other and meet in the chest,
 * shedding magic that is joined to nothing: it drifts, thins, tears into holes and dies where it was let go.
 * BREAK: the glass swells white hot round the blow, then melts away while its light is blown off the far side as mist and motes. The glass goes
 * with its card; what it lets go of stays where it came off.
 *
 * Everything is a function of the effect's own clock and holds no state, so it slows, races and scrubs with combat speed.
 * No Pixi and no DOM here, so it is unit-tested directly. Timing is `wardSnapClock.ts`.
 */
import {
  WARD_BREAK_END_MS, WARD_BREAK_HOLD_MS, WARD_BURST_MS, WARD_DROP_MS, WARD_GAIN_END_MS, WARD_GATHER_MS, WARD_GROWN_MS,
  WARD_MELT_MS, WARD_MIST_MS, WARD_SCATTER_MS, WARD_SEAT_MS, WARD_SHOTS_END_MS, WARD_TRAVEL_MS, type WardSnapMode,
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
export const WISP = 7;
export const GLASS = 8;
export const MIST = 9;

export const SNAP_FLOATS = 14;
/** Where the card's two stat badges sit (art px from the shell's centre, left and right alike): a forming Ward is drawn
 *  round them, so the numbers are never covered. */
export const BADGE_X = 61;
export const BADGE_Y = 71;
/** "Nowhere near a badge". */
const CLEAR = 9999;
export const SNAP_MAX_QUADS = 780;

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

/** How big the forming glass is against the seated Ward: it grows out past its size, hangs, and drops to exactly 1 as it seats. */
const TOO_BIG = 1.204;
export function shellSize(t: number): number {
  if (t >= WARD_SEAT_MS) return 1;
  if (t < WARD_DROP_MS) return lerp(0.55, TOO_BIG, 1 - Math.pow(1 - seg(t, WARD_SEAT_MS * 0.15, WARD_GROWN_MS), 2.4));
  return lerp(TOO_BIG, 1, Math.pow(seg(t, WARD_DROP_MS, WARD_SEAT_MS), 1.8));
}
/** How far up the rim the two lights, and the glass behind them, are (0 at the foot, 1 at the top). The streams set out first. */
export const rimReach = (t: number): number => easeInOut(seg(t, WARD_SEAT_MS * 0.2, WARD_SEAT_MS * 0.8));

/** The flash as it lands, over the card's own Ward: `t` ms into the arrival. It eases out, with no step in it. */
export function landFlash(t: number): number {
  const q = t - WARD_SEAT_MS;
  const fade = (ms: number): number => Math.pow(1 - clamp(q / ms), 2);
  return 0.7125 * smooth(-30, 0, q) * fade(300) + 0.1 * smooth(-50, 0, q) * fade(240);
}

/** How much the warded card swells as the glass closes, and gives as it lands. It never leaves its place. */
export function cardSwell(t: number): number {
  const q = t - WARD_SEAT_MS;
  return 1 + 1.85 * (q < 0 ? 0.035 * smooth(0, WARD_SEAT_MS, t) : 0.035 * Math.exp(-q * 0.02) - 0.05 * Math.exp(-q * 0.012) * Math.sin(q * 0.03));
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
  /** How far the card leans (radians), GAIN: when it was sold (ms into the effect, -1 = it was not), and where the shell was `ms` in. */
  tilt: number;
  sold: number;
  trail: WardTrail | null;
}

/** Where a Ward has been, a sample a frame: what it lets go of stays there. */
export class WardTrail {
  private readonly data: number[] = [];
  readonly at = { x: 0, y: 0, k: 1 };
  add(t: number, x: number, y: number, k: number): void { this.data.push(t, x, y, k); }
  /** Into `at`, which is the same object every time. */
  find(t: number): WardTrail['at'] {
    const { data: d, at } = this;
    let lo = 0;
    let hi = d.length / 4 - 1;
    if (hi < 0) return at;
    while (lo < hi) { const m = (lo + hi + 1) >> 1; if (d[m * 4]! <= t) lo = m; else hi = m - 1; }
    const a = lo * 4;
    const b = Math.min(a + 4, d.length - 4);
    const u = b > a ? seg(t, d[a]!, d[b]!) : 0;
    at.x = lerp(d[a + 1]!, d[b + 1]!, u); at.y = lerp(d[a + 2]!, d[b + 2]!, u); at.k = lerp(d[a + 3]!, d[b + 3]!, u);
    return at;
  }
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
  private c = 1;
  private s = 0;
  private badges = false;
  private bx = 0;
  private by = 0;
  private bk = 1;
  private bc = 1;
  private bs = 0;

  /** `badges`: keep clear of the stat badges of the card that stands here. */
  begin(x: number, y: number, k: number, resilient: boolean, badges = false, tilt = 0): void {
    this.quads = 0;
    this.pal = resilient ? 1 : 0;
    this.badges = badges;
    this.onto(x, y, k, tilt);
    this.bx = x; this.by = y; this.bk = k || 1; this.bc = this.c; this.bs = this.s;
  }

  /** What is drawn from here on is in art px round this place (0, 0, 1 = already in the world's own px). */
  onto(x: number, y: number, k: number, tilt = 0): void { this.ox = x; this.oy = y; this.k = k; this.c = Math.cos(tilt); this.s = Math.sin(tilt); }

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
    const X = this.ox + (x * this.c - y * this.s) * this.k;
    const Y = this.oy + (x * this.s + y * this.c) * this.k;
    D[o] = X; D[o + 1] = Y; D[o + 2] = u; D[o + 3] = v;
    D[o + 4] = kind; D[o + 5] = heat; D[o + 6] = alpha; D[o + 7] = add;
    D[o + 8] = a; D[o + 9] = b; D[o + 10] = this.pal; D[o + 11] = seed;
    const dx = (X - this.bx) / this.bk;
    const dy = (Y - this.by) / this.bk;
    D[o + 12] = this.badges ? dx * this.bc + dy * this.bs : CLEAR; D[o + 13] = this.badges ? dy * this.bc - dx * this.bs : CLEAR;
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

  /** The forming glass. `front`: how far it has formed; `gone`: how much of it has melted away; `white`: how white hot it is. */
  glass(front: number, alpha: number, white: number, gone: number, scale = 1): void {
    if (alpha <= 0.003 || this.quads >= SNAP_MAX_QUADS) return;
    for (let i = 0; i < 4; i++) {
      const u = ((i & 1) - 0.5) * 1.12;
      const v = ((i >> 1) - 0.5) * 1.12;
      this.vertex(i, u * PIC_W * scale, v * PIC_H * scale, u + 0.5, v + 0.5, GLASS, front, alpha, white, gone, 0);
    }
    this.quads++;
  }

  /** The same glass breaking up into mist. `gone`: how far along it is, 0 to 1. */
  broken(gone: number, white: number, scale: number): void {
    if (this.quads >= SNAP_MAX_QUADS) return;
    for (let i = 0; i < 4; i++) {
      const u = ((i & 1) - 0.5) * 1.12;
      const v = ((i >> 1) - 0.5) * 1.12;
      this.vertex(i, u * PIC_W * scale, v * PIC_H * scale, u + 0.5, v + 0.5, GLASS, gone, 1, white, 0, 1);
    }
    this.quads++;
  }

  /** One stretch of a ribbon of mist. */
  mist(a: Puff, b: Puff, seed: number, wide = 1, alpha = 1, ageing = 1, older = 0, along = 1, shift = 0): void {
    if (this.quads >= SNAP_MAX_QUADS || (a.alpha <= 0.003 && b.alpha <= 0.003)) return;
    for (let j = 0; j < 4; j++) {
      const p = j < 2 ? a : b;
      const side = j & 1 ? 1 : -1;
      this.vertex(j, p.x + p.nx * p.w * wide * side, p.y + p.ny * p.w * wide * side, p.v * along + shift, side, MIST, 0, p.alpha * alpha, 0, p.age * ageing + older, 0, seed);
    }
    this.quads++;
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
/** A point of a ribbon of mist: which way is across it, half its width, how far along, how old (0 new, 1 gone). */
interface Puff { x: number; y: number; nx: number; ny: number; w: number; v: number; age: number; alpha: number }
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

const RIM_X = SNAP_SHELL_W * 0.485;
const RIM_Y = SNAP_SHELL_H * 0.485;
/** Streams of light, and how many pieces each is drawn in. */
const STREAMS = 9;
const STREAM_STEPS = 14;
const STREAM_TAIL = 0.51;
const MIST_STEPS = 27;
const MOTES = 48;
const TRAIL = 22;
const puffs = (n: number): Puff[] => Array.from({ length: n }, () => ({ x: 0, y: 0, nx: 0, ny: 0, w: 0, v: 0, age: 0, alpha: 0 }));
const STREAM = puffs(STREAM_STEPS + 1);
const RIBBON = puffs(MIST_STEPS + 1);
/** Each point's way across, from its neighbours. */
function square(p: Puff[], n: number): void {
  for (let i = 0; i < n; i++) {
    const a = p[Math.max(0, i - 1)]!;
    const b = p[Math.min(n - 1, i + 1)]!;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const l = Math.hypot(dx, dy) || 1;
    p[i]!.nx = -dy / l; p[i]!.ny = dx / l;
  }
}

/** The glass eaten away into light, `q` ms after the sale. `front`: how much of it there was. */
function drawMelt(b: SnapBuffer, q: number, front: number, scale: number): void {
  const e = q / WARD_MELT_MS;
  if (e >= 1) return;
  b.glass(front, 1 - smooth(0.6, 1, e), e < 0.71 ? 0.5 * Math.sin(Math.PI * e * 1.4) : 0, Math.max(e, 0.001), scale * (1 + 0.1 * easeOut(e)));
  for (let z = 0; z < 26; z++) {
    const a = roll(z, 40) * TAU;
    const far = 1 + 0.3 * easeOut(e) * roll(z, 41);
    const s = 3 + 5 * roll(z, 42);
    b.shape(GLOW, Math.cos(a) * RIM_X * far, Math.sin(a) * RIM_Y * far, s, s, 0, 0.9, 0.8 * front * Math.sin(Math.PI * e), 0.5);
  }
}

function drawGain(b: SnapBuffer, half: 'over' | 'under', t: number, s: WardSnapShot): void {
  const T = WARD_SEAT_MS;
  const q = s.sold < 0 ? -1 : t - s.sold;
  /** How much of a sold card is left. */
  const left = q < 0 ? 1 : 1 - clamp(q / 180);
  if (half === 'under') {
    const a = 0.32 * smooth(0, T * 0.7, t) * (1 - smooth(T, T + 260, t)) + 0.5 * smooth(T - 60, T, t) * (1 - smooth(T, T + 240, t));
    b.shape(GLOW, 0, 0, 157.5, 191, 0, 0.52, 2 * a * left, 0.7);
    return;
  }
  const reach = rimReach(t);
  const flash = landFlash(t);
  if (!s.seated) { if (q < 0) b.glass(reach, 1, flash, 0, shellSize(t)); else drawMelt(b, q, rimReach(s.sold), shellSize(s.sold)); }
  else if (left > 0) b.shell(flash * left, 1);
  // The two lights.
  const lit = smooth(0, 45, t) * (1 - smooth(T - 40, T + 90, t)) * left;
  if (lit > 0) for (const side of [-1, 1]) for (let z = 0; z < TRAIL; z++) {
    const w = reach - z * 0.023;
    if (w < 0) break;
    const a = Math.PI / 2 + side * w * Math.PI;
    const h = 1 - z / TRAIL;
    b.shape(GLOW, Math.cos(a) * RIM_X, Math.sin(a) * RIM_Y, (4 + 12 * h) * 1.35, (3 + 7 * h) * 1.35, a + Math.PI / 2, lerp(0.55, 0.95, h * h), 0.42 * lit * h * h, 0.35);
  }
  // From here on everything is placed in the world: some of it stays where it was let go.
  b.onto(0, 0, 1);
  drawStreams(b, t, s, q);
  drawMist(b, t, s);
  drawMotes(b, t, s);
}

/** Streams of light spiral in from all around and end in the glass. They go after the card when it is picked up. Sold: no new one sets
 *  out, and those in the air open out again and fade where they were. */
function drawStreams(b: SnapBuffer, t: number, s: WardSnapShot, sold: number): void {
  const T = WARD_SEAT_MS;
  const out = sold < 0 ? 0 : clamp(sold / WARD_SCATTER_MS);
  if (out >= 1) return;
  for (let z = 0; z < STREAMS; z++) {
    const born = Math.max(0, T * 0.3 * ((z * 0.618) % 1) - 40);
    const head = (t - T * 0.3 * ((z * 0.618) % 1) + 40) / (T * (0.58 + 0.12 * roll(z, 60)));
    if (head <= 0 || head - STREAM_TAIL >= 1 || (s.sold >= 0 && born > s.sold)) continue;
    const a0 = ((z + 0.6 * roll(z, 61)) / STREAMS) * TAU;
    const from = (0.85 + 0.75 * roll(z, 62)) * 0.6;
    const turn = (2.7 + 0.9 * roll(z, 63)) * 1.7;
    const al = 1.1 * smooth(0, 0.1, head) * (1 - out) * (1 - out);
    const o = s.trail?.find(born) ?? s;
    const { x: ox, y: oy, k: ok } = o;
    const place = (v: number, p: Puff): number => {
      const join = Math.pow(v, 1.5);
      const far = (1 + from * Math.pow(1 - v, 1.35) + 0.35 * easeOut(out) * (0.4 + v)) * (1 + 0.03 * Math.sin(v * 11 + z * 2));
      const a = a0 + turn * Math.pow(v, 1.25) + 0.5 * out;
      const k = lerp(ok, s.k, join);
      p.x = lerp(ox, s.x, join) + Math.cos(a) * RIM_X * far * k;
      p.y = lerp(oy, s.y, join) + Math.sin(a) * RIM_Y * far * k;
      return k;
    };
    const stop = Math.min(1, head);
    const start = Math.max(0, head - STREAM_TAIL);
    if (stop - start > 0.01 && al > 0.004) {
      for (let i = 0; i <= STREAM_STEPS; i++) {
        const f = i / STREAM_STEPS;
        const v = lerp(start, stop, f);
        const p = STREAM[i]!;
        p.w = (7 + 27 * Math.sin(Math.PI * Math.pow(f, 0.75)) * (1 - 0.5 * v)) * place(v, p);
        p.v = v * 1.1;
        p.age = lerp(0.42, 0.04, f) + 0.3 * out;
        p.alpha = al * smooth(0, 0.3, f) * (1 - smooth(0.9, 1, f)) * (1 - 0.5 * smooth(0.85, 1, v));
      }
      square(STREAM, STREAM_STEPS + 1);
      for (let i = 0; i < STREAM_STEPS; i++) b.mist(STREAM[i]!, STREAM[i + 1]!, z * 2.3 + 5, 2, 0.4, 1, 0.12, 0.6); // a faint, wide breath
      for (let i = 0; i < STREAM_STEPS; i++) b.mist(STREAM[i]!, STREAM[i + 1]!, z * 5.3 + 2);
      for (let i = 0; i < STREAM_STEPS; i++) b.mist(STREAM[i]!, STREAM[i + 1]!, z * 3.1 + 7, 0.3, 1, 0.5, 0, 1, 3); // its bright thread
    }
    if (head < 1) {
      const k = place(head, STREAM[0]!);
      const { x, y } = STREAM[0]!;
      const a = al * (1 - smooth(0.86, 1, head));
      b.shape(GLOW, x, y, 17 * k, 17 * k, 0, 0.58, 0.4 * a, 0.5);
      b.shape(GLOW, x, y, 6.5 * k, 6.5 * k, 0, 0.96, 0.85 * a, 0.4);
    }
  }
}

/** Curls of mist the two lights leave behind them. They stay where they were let go, and play to their end. */
function drawMist(b: SnapBuffer, t: number, s: WardSnapShot): void {
  const T = WARD_SEAT_MS;
  for (const side of [-1, 1]) for (let z = 0; z < 3; z++) {
    const life = 217 * (0.75 + 0.35 * roll(z, 3 + side));
    let n = 0;
    const flush = (): void => {
      if (n > 1) { square(RIBBON, n); for (let i = 0; i < n - 1; i++) b.mist(RIBBON[i]!, RIBBON[i + 1]!, z * 3.7 + side * 1.9 + 9); }
      n = 0;
    };
    for (let i = 0; i <= MIST_STEPS; i++) {
      const v = i / MIST_STEPS;
      const born = T * (v < 0.5 ? Math.cbrt(v / 4) : 1 - Math.cbrt((1 - v) / 4)) + z * 26;
      const age = (t - born) / life;
      if (age <= 0 || age >= 1 || (s.sold >= 0 && born > s.sold)) { flush(); continue; }
      const o = s.trail?.find(born) ?? s;
      const a = Math.PI / 2 + side * (v * Math.PI * 1.6 + 0.042 * age * (1 + 0.5 * z));
      const far = 1.02 + 0.04 * z + Math.sin(v * 7 + z * 2.1 + side + age * 2.4) * 0.015 * (0.35 + age) + age * (0.2 + 0.12 * z) * 0.575;
      const p = RIBBON[n++]!;
      p.x = o.x + Math.cos(a) * RIM_X * far * o.k;
      p.y = o.y + Math.sin(a) * RIM_Y * far * o.k - 22 * age * age;
      p.w = (9 + 26 * age + 5 * z) * 1.35 * o.k * (0.55 + 0.45 * Math.sin(Math.PI * clamp(v * 1.05)));
      p.v = v * 1.6;
      p.age = age;
      p.alpha = 1.17 * smooth(0, 0.06, v) * smooth(0, 0.05, 1 - v) * smooth(0, 0.06, age);
    }
    flush();
  }
}

/** Motes drift in from well outside the card. Sold: those in the air finish where they are. */
function drawMotes(b: SnapBuffer, t: number, s: WardSnapShot): void {
  const T = WARD_SEAT_MS;
  for (let z = 0; z < MOTES; z++) {
    const born = T * 0.62 * roll(z, 1) - 20;
    const w = (t - born) / (T * (0.42 + 0.3 * roll(z, 2)));
    if (w <= 0 || w >= 1 || (s.sold >= 0 && born > s.sold)) continue;
    const o = s.trail?.find(born) ?? s;
    const a = roll(z, 3) * TAU + (1 - w) * 0.9;
    const far = 1 + (0.25 + 0.5 * roll(z, 4)) * 2.2 * Math.pow(1 - w, 1.6);
    const join = w * w;
    const x = lerp(o.x, s.x, join) + Math.cos(a) * RIM_X * far * o.k;
    const y = lerp(o.y, s.y, join) + Math.sin(a) * RIM_Y * far * o.k;
    const r = (3 + 5.5 * roll(z, 5)) * 0.85 * o.k;
    const al = Math.sin(Math.PI * Math.pow(w, 0.8));
    b.shape(GLOW, x, y, r * 2.2, r * 2.2, 0, 0.6, 0.35 * al, 0.5);
    b.shape(GLOW, x, y, r, r, 0, 0.95, 0.9 * al, 0.4);
  }
}

/** How much bigger the glass is as it bursts. */
const BREAK_SWELL = 0.11;
/** How hard the blow carries what comes off the glass. */
const BREAK_PUSH = 1.7;
const BREAK_MOTES = 39;
const CURLS = 9;
const CURL_STEPS = 18;
const OFF = { x: 0, y: 0 };
/** A point `far` out from the rim on side `a`, after a blow on side `aim`: the far side is carried further, and leans the way the blow went. */
function blown(a: number, far: number, aim: number): void {
  const away = -Math.cos(a - aim);
  const r = 1 + far * Math.max(0.42, 1 + 0.6 * BREAK_PUSH * away);
  const lean = Math.min(far, 1) * 26 * BREAK_PUSH * (0.4 + 0.6 * Math.max(0, away));
  OFF.x = Math.cos(a) * RIM_X * r - Math.cos(aim) * lean;
  OFF.y = Math.sin(a) * RIM_Y * r - Math.sin(aim) * lean;
}

function drawBreak(b: SnapBuffer, half: 'over' | 'under', t: number, s: WardSnapShot): void {
  const H = WARD_BREAK_HOLD_MS;
  const L = WARD_BURST_MS;
  const q = t - H;
  if (half === 'under') {
    const glow = 1.3 * (q < 0 ? 0.45 * smooth(0, H, t) : 0.75 * Math.pow(1 - clamp(q / (L * 0.7)), 2));
    b.shape(GLOW, 0, 0, 173, 208, 0, 0.55, Math.min(1, glow), 0.7);
    // The faintest ripple on the table.
    const o = s.trail?.find(0) ?? s;
    b.onto(o.x, o.y, o.k);
    for (let z = 0; z < 2; z++) {
      const v = (q - z * L * 0.13) / (L * 0.75);
      if (v <= 0 || v >= 1) continue;
      const w = (1 + 0.5225 * easeOut(v)) * 1.5;
      b.shape(RING, 0, 0, (SNAP_SHELL_W / 2) * w, (SNAP_SHELL_H / 2) * w, 0, 0, (z ? 0.04 : 0.08) * smooth(0, 0.12, v) * Math.pow(1 - v, 1.5), 0.45, 0.25, 0.13, 1.5);
    }
    return;
  }
  const size = 1 + BREAK_SWELL * easeOut(clamp(t / H));
  const gone = clamp(q / WARD_MIST_MS);
  if (gone < 1) b.broken(gone, clamp(1.1625 * (q < 0 ? smooth(-50, 0, q) : Math.pow(1 - clamp(q / 200), 2))), size + 0.07 * easeOut(gone));
  if (q >= 0) { b.onto(0, 0, 1); drawCurls(b, q, s); drawBlownMotes(b, q, s); }
  // The light where the blow landed.
  const hot = 1.3 * (q < 0 ? smooth(-20, H * 0.7, t) : Math.exp(-q * 0.016));
  b.onto(s.x, s.y, s.k);
  const x = Math.cos(s.aim) * RIM_X * size * 0.97;
  const y = Math.sin(s.aim) * RIM_Y * size * 0.97;
  b.glow(x, y, 115, 0.72, Math.min(1, 0.6 * hot), 0.55);
  b.glow(x, y, 50, 0.98, Math.min(1, 0.85 * hot), 0.45);
}

/** Where the glass was as a piece came off it, `born` ms into the burst: the hit knocks the minion back, and the piece stays. */
const leftAt = (s: WardSnapShot, born: number): { x: number; y: number; k: number } => s.trail?.find(WARD_BREAK_HOLD_MS + born) ?? s;

/** Short wide curls of mist come off the rim and tear apart. */
function drawCurls(b: SnapBuffer, q: number, s: WardSnapShot): void {
  const { aim } = s;
  const L = WARD_BURST_MS;
  for (let z = 0; z < CURLS; z++) {
    const born = L * 0.18 * roll(z, 80);
    const age = (q - born) / (L * (0.6 + 0.25 * roll(z, 81)) * 0.3);
    if (age <= 0 || age >= 1) continue;
    const o = leftAt(s, born);
    const a0 = (z / CURLS) * TAU + 0.5 * roll(z, 82);
    const arc = (1 + 0.7 * roll(z, 83)) * (z & 1 ? 1 : -1);
    const e = easeOut(age);
    for (let i = 0; i <= CURL_STEPS; i++) {
      const f = i / CURL_STEPS;
      const p = RIBBON[i]!;
      blown(a0 + arc * f + arc * 0.5 * e, e * (0.04 + 0.115 * f) * (0.6 + 0.5 * roll(z, 84)) + 0.05 * Math.sin(f * 8 + z * 2 + age * 3) * (0.3 + age), aim);
      p.x = o.x + OFF.x * o.k;
      p.y = o.y + OFF.y * o.k;
      p.w = (11 + 27 * age) * 1.7 * o.k * (0.35 + 0.65 * Math.sin(Math.PI * f));
      p.v = f * 1.5;
      p.age = 0.1 + 0.8 * age;
      p.alpha = 0.95 * smooth(0, 0.22, f) * (1 - smooth(0.7, 1, f)) * smooth(0, 0.08, age);
    }
    square(RIBBON, CURL_STEPS + 1);
    for (let i = 0; i < CURL_STEPS; i++) b.mist(RIBBON[i]!, RIBBON[i + 1]!, z * 3.7 + 9);
    for (let i = 0; i < CURL_STEPS; i++) b.mist(RIBBON[i]!, RIBBON[i + 1]!, z * 2.9 + 4, 0.4, 0.7, 0.8, 0, 1, 2);
  }
}

/** Fine motes thrown well out from the glass, slowing as they go. */
function drawBlownMotes(b: SnapBuffer, q: number, s: WardSnapShot): void {
  const { aim } = s;
  for (let z = 0; z < BREAK_MOTES; z++) {
    const born = WARD_MIST_MS * 0.7 * roll(z, 1);
    const w = (q - born) / (WARD_BURST_MS * (0.45 + 0.5 * roll(z, 2)));
    if (w <= 0 || w >= 1) continue;
    const e = 1 - Math.pow(1 - w, 2.4);
    const o = leftAt(s, born);
    blown(roll(z, 3) * TAU + e * 0.7, (0.3 + 1.15 * roll(z, 4)) * 0.7 * e, aim);
    const r = (3 + 5.5 * roll(z, 5)) * 0.55 * (1 - 0.4 * w) * o.k;
    const al = smooth(0, 0.06, w) * Math.pow(1 - w, 0.9);
    const x = o.x + OFF.x * o.k;
    const y = o.y + OFF.y * o.k;
    b.shape(GLOW, x, y, r * 2.2, r * 2.2, 0, 0.6, 0.35 * al, 0.5);
    b.shape(GLOW, x, y, r, r, 0, 0.95, 0.9 * al, 0.4);
  }
}

/** How far the card that lost its Ward gives, away from the blow (art px). */
export const breakGive = (t: number): number => 18 * Math.sin(Math.min(Math.PI, t * 0.03)) * Math.exp(-t * 0.006);
/** Its give is over by here. */
export const BREAK_GIVE_MS = 105;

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

/** When an arrival is over. One whose minion is sold part way gives its light the time to go. */
export const wardGainEndMs = (sold: number): number => (sold < 0 ? WARD_GAIN_END_MS : Math.max(WARD_GAIN_END_MS, sold + WARD_SCATTER_MS));

/** Write one frame of `s` at `t` ms into `b`: the half drawn over the cards, or the light that lies under them. */
export function writeWardSnap(b: SnapBuffer, half: 'over' | 'under', t: number, s: WardSnapShot): void {
  b.begin(s.x, s.y, s.k, s.resilient, s.mode !== 'shots' && half === 'over', s.tilt);
  if (t < 0) return;
  if (s.mode === 'gain') { if (t < wardGainEndMs(s.sold)) drawGain(b, half, t, s); }
  else if (s.mode === 'melt') { if (half === 'over') drawMelt(b, t, 1, 1); }
  else if (s.mode === 'break') { if (t < WARD_BREAK_END_MS) drawBreak(b, half, t, s); }
  else if (t < WARD_SHOTS_END_MS) drawShots(b, half, t, s);
}
