/**
 * LAND HO, as pure arithmetic (R-GANGPLANK-LANDHO-01, owner 2026-12-17: "lets do A in dwarf gold").
 *
 * Gangplank's buff. A wink of light on his spyglass, a pool of light that slides along the row to the Dwarf it picked,
 * a lens that closes on that card's rim, and the hit: the whole card goes white hot for a moment while two heavy rings,
 * a crown of shards and a few flecks push out across the table from under it.
 *
 * LOOK RULES this file keeps (`.claude/skills/ascent-fx-concepts`): cards lie flat and we look straight down, so
 * everything pushes OUT from the card in the table plane; nothing is drawn on the art (no sparks, no star: the card
 * itself burns white); rings, arcs and shards are drawn UNDER the cards so no stat badge is ever covered.
 *
 * Everything is a pure function of the effect's own clock, so it slows, races and scrubs with the game's speed and
 * holds no state. `writeLandHo` fills one half of the picture into a fixed-size quad buffer:
 *   - `under`: what lies on the table beneath the cards (the pool, the lens, the rings, the shards)
 *   - `over`: the light itself (the glint, the fan of light, the white-hot card)
 *
 * No Pixi and no DOM in this file, so it is unit-tested directly.
 */

/** When the lens snaps shut and the card goes white hot, ms from the start. The def's punch layer starts here, which is
 *  what combat holds the number for (`projectileImpactMs`); `landHo.test.ts` pins the two together. */
export const LAND_HO_HIT_MS = 400;
/** How long the rings and shards live after the hit. */
const LAND_MS = 620;
export const LAND_HO_END_MS = LAND_HO_HIT_MS + LAND_MS;

/** The card width the look was drawn at. Every size below is in that frame and scales to the real card. */
export const ART_CARD_W = 190;
/** The card rim's oval in that frame: the lens closes on it and everything on the hit leaves from it. */
const RX = 90;
const RY = 108;
/** The white-hot card's half size in that frame. */
const HOT_W = 95;
const HOT_H = 115;
/** The end of the spyglass in Gangplank's own painting, from the card's centre. */
const TIP_X = -39;
const TIP_Y = -64;

export const FLOATS_PER_VERTEX = 12;
export const MAX_QUADS = 256;
const MAX_ARC_POINTS = 24;

const TAU = Math.PI * 2;
const HALF_PI = Math.PI / 2;
const clamp = (x: number, a = 0, b = 1): number => (x < a ? a : x > b ? b : x);
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const smooth = (a: number, b: number, x: number): number => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const seg = (t: number, a: number, b: number): number => clamp((t - a) / (b - a));
const easeIn = (x: number): number => x * x * x;
const easeOut = (x: number): number => 1 - Math.pow(1 - x, 3);
const easeInOut = (x: number): number => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const spring = (t: number, f: number, d: number): number => (t < 0 ? 0 : Math.exp(-t * d) * Math.cos(t * f));
/** A fixed pseudo-random lookup (0..1): the same shard flies the same way every frame. */
function roll(a: number, b: number): number {
  let x = Math.imul((a * 7919 + b * 104729 + 17) ^ 0x9e3779b9, 0x85ebca6b);
  x ^= x >>> 13;
  x = Math.imul(x, 0xc2b2ae35);
  x ^= x >>> 16;
  return (x >>> 0) / 4294967296;
}

// The shader's shapes (`primitives/landHo.ts`).
export const GLOW = 0;
/** A brush stroke: long hairs along its path, hard painted bands, a ragged edge. */
export const PAINT = 1;
/** A painted shard: fat near its base, a needle tip, one bend. */
export const LEAF = 2;
/** A fan of light lying on the table. */
export const BEAM = 3;
/** The card itself, burning white. */
export const HOT = 4;

/** A fixed-capacity list of quads, rewritten from scratch each frame. Quads past the capacity are dropped. Positions
 *  are given in the frame the look was drawn in and written scaled to the real card (`k`). */
export class LandHoQuads {
  readonly data = new Float32Array(MAX_QUADS * 4 * FLOATS_PER_VERTEX);
  quads = 0;
  private drawn = 0;
  private k = 1;
  private palette = 0;
  private readonly px = new Float32Array(MAX_ARC_POINTS + 1);
  private readonly py = new Float32Array(MAX_ARC_POINTS + 1);
  private readonly pw = new Float32Array(MAX_ARC_POINTS + 1);

  /** `palette` picks the colours from the shader's table (`primitives/landHo.ts`): 0 is Dwarf gold. */
  reset(k: number, palette = 0): void { this.quads = 0; this.k = k; this.palette = palette; }

  /** Collapse whatever the previous frame drew past this one's end. Returns how many floats changed. */
  finish(): number {
    const end = this.quads * 4 * FLOATS_PER_VERTEX;
    const was = this.drawn * 4 * FLOATS_PER_VERTEX;
    if (was > end) this.data.fill(0, end, was);
    this.drawn = this.quads;
    return Math.max(end, was);
  }

  private vertex(i: number, x: number, y: number, u: number, v: number, kind: number, heat: number, alpha: number, add: number, seed: number, a: number, b: number, c: number): void {
    const d = this.data;
    const o = (this.quads * 4 + i) * FLOATS_PER_VERTEX;
    d[o] = x * this.k; d[o + 1] = y * this.k; d[o + 2] = u; d[o + 3] = v;
    d[o + 4] = kind + this.palette * 8; d[o + 5] = heat; d[o + 6] = alpha; d[o + 7] = add;
    d[o + 8] = seed; d[o + 9] = a; d[o + 10] = b; d[o + 11] = c;
  }

  /** A centred quad: half sizes w, h. `a` is the shape's one extra number (a shard's bend). */
  shape(kind: number, x: number, y: number, w: number, h: number, rot: number, heat: number, alpha: number, add: number, seed = 0, a = 0): void {
    if (alpha <= 0.003 || w <= 0 || h <= 0 || this.quads >= MAX_QUADS) return;
    const c = Math.cos(rot);
    const s = Math.sin(rot);
    for (let i = 0; i < 4; i++) {
      const u = i & 1 ? 1 : -1;
      const v = i & 2 ? 1 : -1;
      this.vertex(i, x + u * w * c - v * h * s, y + u * w * s + v * h * c, u, v, kind, heat, alpha, add, seed, a, 0, 0);
    }
    this.quads++;
  }

  /** One length of a strip: from (x0, y0) to (x1, y1), each end with its own normal, half-width and place along it. */
  span(
    kind: number, x0: number, y0: number, nx0: number, ny0: number, w0: number, u0: number,
    x1: number, y1: number, nx1: number, ny1: number, w1: number, u1: number,
    heat: number, alpha: number, add: number, seed: number, a: number, b: number, c: number,
  ): void {
    if (this.quads >= MAX_QUADS) return;
    for (let i = 0; i < 4; i++) {
      const far = (i & 1) === 1;
      const v = i & 2 ? 1 : -1;
      const w = far ? w1 : w0;
      this.vertex(i, (far ? x1 : x0) + (far ? nx1 : nx0) * w * v, (far ? y1 : y0) + (far ? ny1 : ny0) * w * v, far ? u1 : u0, v, kind, heat, alpha, add, seed, a, b, c);
    }
    this.quads++;
  }

  /** A painted shard whose base sits at (x, y) and which points along `ang`. */
  leaf(x: number, y: number, ang: number, len: number, w: number, heat: number, alpha: number, bend: number, seed: number): void {
    this.shape(LEAF, x + (Math.cos(ang) * len) / 2, y + (Math.sin(ang) * len) / 2, len / 2, w, ang, heat, alpha, 0.05, seed, bend);
  }

  /** A brush stroke that follows the card's own oval (or the `rx` by `ry` one given), centred on (cx, cy), `r` rims out,
   *  from angle a0 to a1. */
  arc(cx: number, cy: number, r: number, a0: number, a1: number, w: number, heat: number, alpha: number, erode: number, seed: number, flow: number, rx = RX, ry = RY): void {
    if (alpha <= 0.003 || w <= 0.05) return;
    const sweep = Math.abs(a1 - a0);
    const n = Math.max(6, Math.min(MAX_ARC_POINTS, Math.ceil(sweep * 5)));
    const { px, py, pw } = this;
    for (let i = 0; i <= n; i++) {
      const u = i / n;
      const a = lerp(a0, a1, u);
      px[i] = cx + Math.cos(a) * rx * r;
      py[i] = cy + Math.sin(a) * ry * r;
      pw[i] = w * Math.pow(Math.sin(Math.PI * Math.min(0.985, 0.02 + u * 0.96)), 0.7) + 0.6;
    }
    let lnx = 0;
    let lny = 0;
    for (let i = 0; i <= n; i++) {
      const i0 = Math.max(0, i - 1);
      const i1 = Math.min(n, i + 1);
      let dx = px[i1]! - px[i0]!;
      let dy = py[i1]! - py[i0]!;
      const l = Math.hypot(dx, dy) || 1;
      dx /= l; dy /= l;
      if (i > 0) {
        this.span(PAINT, px[i - 1]!, py[i - 1]!, lnx, lny, pw[i - 1]!, (i - 1) / n, px[i]!, py[i]!, -dy, dx, pw[i]!, i / n, heat, alpha, 0.08, seed, erode, 1.1 * sweep, flow);
      }
      lnx = -dy; lny = dx;
    }
  }
}

export interface LandHoShot {
  sx: number; sy: number; tx: number; ty: number;
  /** The card's width on the 1080p stage. */
  card: number;
  /** How far the effect reaches past the card, 1 = as drawn. The white-hot card and the lens's closed size stay
   *  fitted to the card; everything that pushes out from it (rings, shards, flecks, glows, the fan of light) scales. */
  reach?: number;
}

/** How closed the lens is at `t`: 0 while the light hunts, 1 as it snaps shut on the hit. */
export function lensClose(t: number): number {
  return easeIn(seg(t, LAND_HO_HIT_MS - 110, LAND_HO_HIT_MS));
}

/** How much of the light is showing at `t`: it comes up as the spyglass winks and is gone just after the hit. */
export function lightOn(t: number): number {
  return smooth(15, 80, t) * (1 - smooth(LAND_HO_HIT_MS - 5, LAND_HO_HIT_MS + 60, t));
}

/** The white-hot card `b` ms after the hit: how white it is (0..1) and how big. White, then it cools through the
 *  effect's own gold, never grey. */
export function hotAt(b: number, reach = 1): { flash: number; scale: number } {
  if (b < 0) return { flash: 0, scale: 1 };
  return { flash: b < 55 ? 0.97 : 0.97 * Math.exp(-(b - 55) * 0.03), scale: 1 + 0.2 * reach * spring(b, 0.021, 0.0085) };
}

/** Where the pool of light is at `t`, in the drawn frame: it starts beside Gangplank, a little toward the middle of
 *  the board, slides to the target, runs a touch past it and settles back. */
function spotAt(t: number, sx: number, sy: number, tx: number, ty: number, midY: number, out: { x: number; y: number }): void {
  const u = easeInOut(seg(t, 20, 270));
  const dx = tx - sx;
  const dy = ty - sy;
  const l = Math.hypot(dx, dy) || 1;
  const past = 34 * Math.sin(Math.PI * seg(t, 215, 330));
  const lift = Math.sign(midY - sy) * 70 * (1 - smooth(40, 190, t));
  out.x = sx + dx * u + (dx / l) * past;
  out.y = sy + dy * u + (dy / l) * past + lift;
}

const SPOT = { x: 0, y: 0 };

/** THE HIT, all of it on the table under the card. */
function land(q: LandHoQuads, b: number, tx: number, ty: number, reach: number): void {
  if (b < 0 || b > LAND_MS) return;
  const far = 1.25 * reach;
  const sd = 2;
  q.shape(GLOW, tx, ty, 330 * far, 350 * far, 0, 0.7, 0.8 * Math.exp(-b * 0.013), 0.75);
  q.shape(GLOW, tx, ty, 200 * far, 225 * far, 0, 0.95, 0.9 * Math.exp(-b * 0.02), 0.6);
  // Two shock rings: thick, in the card's own shape, pushed out across the table.
  for (let r = 0; r < 2; r++) {
    const u = clamp((b - r * 70) / (340 + 70 * r));
    if (b < r * 70 || u >= 1) continue;
    const rim = 1.02 + (0.95 - 0.25 * r) * far * easeOut(u);
    for (let k = 0; k < 3; k++) {
      const a0 = (k * TAU) / 3 + r * 1.1 + sd;
      q.arc(tx, ty, rim, a0, a0 + TAU / 3 + 0.5, (32 - 9 * r) * reach * Math.pow(1 - u, 0.8), 0.7 - 0.1 * u, 1 - smooth(0.3, 0.68, u), 0.02 + 0.5 * u, 0.21 + k * 0.17 + r * 0.3, b * 0.001);
    }
  }
  // Three loose swooshes.
  for (let s = 0; s < 3; s++) {
    const u = clamp((b - s * 25) / (320 + 60 * s));
    if (b < s * 25 || u >= 1) continue;
    const turn = s % 2 ? -1 : 1;
    const a = roll(s, 76 + sd) * TAU + s * 2.2 + easeOut(u) * (1.5 + 0.5 * s) * turn;
    q.arc(tx, ty, 1.15 + (0.3 + 0.2 * s) * far * easeOut(u), a, a + (1.7 - 0.25 * s) * (1 - 0.35 * u) * turn, (15 - 3 * s) * reach * (1 - u * 0.8), 0.8, 1 - smooth(0.65, 1, u), 0.04 + 0.45 * u, 0.61 + s * 0.17, b * 0.0014);
  }
  // A crown of uneven shards leaving the whole rim.
  const n = 30;
  for (let z = 0; z < n; z++) {
    const u = clamp(b / (220 + 280 * roll(z, 74 + sd)));
    if (u >= 1) continue;
    const a = ((z + (roll(z, 70 + sd) - 0.5) * 1.5) / n) * TAU;
    const out = Math.atan2(Math.sin(a) * RY, Math.cos(a) * RX);
    const big = Math.pow(roll(z, 71 + sd), 2);
    const o = easeOut(u);
    const r = 0.84 + (0.14 + 0.5 * roll(z, 72 + sd)) * o * far;
    q.leaf(tx + Math.cos(a) * RX * r, ty + Math.sin(a) * RY * r, out + (roll(z, 75 + sd) - 0.5) * 0.3,
      (48 + 165 * big) * far * Math.sin(Math.PI * (0.3 + 0.7 * o)), (7 + 11 * big) * far * (1 - 0.75 * u * u), 0.62 + 0.14 * (1 - u), 1 - smooth(0.7, 1, u), (roll(z, 73 + sd) - 0.5) * 1.5, z);
  }
  // Flecks thrown off in the table plane; they slow down and never fall.
  for (let k = 0; k < 28; k++) {
    const p = b / (520 * (0.5 + 0.6 * roll(k, 60 + sd)));
    if (p >= 1) continue;
    const a = (roll(k, 61 + sd) * 2 - 1) * Math.PI;
    const r = 100 + 150 * far * (0.35 + 0.8 * roll(k, 62 + sd)) * easeOut(p);
    const size = 1.2 * reach * (7 + 11 * roll(k, 63 + sd)) * (1 - p * 0.7);
    q.leaf(tx + Math.cos(a) * r, ty + Math.sin(a) * r * 1.12, a + (roll(k, 64 + sd) - 0.5) * 0.8, size * 2, size * 0.36, 0.66, 1 - smooth(0.6, 1, p), roll(k, 65 + sd) * 2 - 1, k);
  }
}

/**
 * Write one half of Land Ho at `t` ms. `midY` is the screen's middle on the stage: the pool of light starts a little
 * toward it, so the effect is the same picture, turned over, on the other side of the board.
 */
export function writeLandHo(q: LandHoQuads, half: 'over' | 'under', t: number, shot: LandHoShot, midY: number): void {
  const k = shot.card / ART_CARD_W;
  q.reset(k);
  if (t < 0 || t >= LAND_HO_END_MS || !(k > 0)) return;
  const sx = shot.sx / k;
  const sy = shot.sy / k;
  const tx = shot.tx / k;
  const ty = shot.ty / k;
  const over = half === 'over';
  const reach = shot.reach !== undefined && shot.reach > 0 ? shot.reach : 1;
  /** A size given in rims (1 = on the card's rim): only the part past the rim scales with `reach`. */
  const past = (rims: number): number => 1 + (rims - 1) * reach;
  const tipX = sx + TIP_X;
  const tipY = sy + TIP_Y;

  // THE TELL: a wink of light on the spyglass.
  if (over && t < 190) {
    const u = smooth(0, 50, t) * (1 - smooth(60, 190, t));
    q.shape(GLOW, tipX, tipY, 46 * reach * u, 46 * reach * u, 0, 0.75, 0.7 * u, 0.8);
    const spin = 0.5 + t * 0.0016;
    for (let i = 0; i < 4; i++) q.leaf(tipX, tipY, spin + i * HALF_PI, (i % 2 ? 26 : 44) * reach * u, 5.5 * reach, 0.95, u, 0, i);
  }

  // THE HUNT: a pool of light from the spyglass slides along the row, and the lens closes on the Dwarf.
  const on = lightOn(t);
  if (on > 0) {
    const cl = lensClose(t);
    const r = lerp(1.22, 1, cl);
    spotAt(t, sx, sy, tx, ty, midY / k, SPOT);
    const qx = SPOT.x;
    const qy = SPOT.y;
    if (over) {
      const dx = qx - tipX;
      const dy = qy - tipY;
      const l = Math.hypot(dx, dy) || 1;
      const nx = -dy / l;
      const ny = dx / l;
      const w = lerp(100, 70, cl) * reach * Math.min(r, 1.3);
      const al = 0.21 * on * lerp(1 - 0.5 * cl, 1, cl) * smooth(60, 170, l);
      const fx = qx - (dx / l) * 20;
      const fy = qy - (dy / l) * 20;
      q.span(BEAM, tipX, tipY, nx, ny, 3, 0, fx, fy, nx, ny, w, 1, 0.6, al, 0.6, 0.3, 0, 1, t * 0.0002);
      q.span(BEAM, tipX, tipY, nx, ny, 3, 0, fx, fy, nx, ny, w * 0.42, 1, 0.8, al * 0.7, 0.6, 0.7, 0, 1, t * 0.0002);
      q.shape(GLOW, qx, qy, HOT_W * past(110 / HOT_W) * Math.min(r, 1.3), HOT_H * past(126 / HOT_H) * Math.min(r, 1.3), 0, 0.66, 0.13 * on, 0.8);
    } else {
      q.shape(GLOW, qx, qy, RX * past(170 / RX) * r, RY * past(190 / RY) * r, 0, 0.58, 0.8 * on, 0.5);
      for (let i = 0; i < 4; i++) {
        const a = i * HALF_PI + t * 0.0045 + cl * 1.2;
        q.arc(qx, qy, past(r * 1.13), a, a + 1.35, lerp(9, 15, cl) * reach, 0.62, on, 0.04, 0.2 + i * 0.21, t * 0.002);
      }
      for (let i = 0; i < 3; i++) {
        const a = (i * TAU) / 3 - t * 0.006 - cl * 2;
        q.arc(qx, qy, past(r * lerp(1.34, 1.2, cl)), a, a + 0.9, 5 * reach, 0.72, on * 0.9, 0, 0.5 + i * 0.1, t * 0.002);
      }
      // Small ticks converge on the rim as the lens closes.
      if (cl > 0) {
        const al = smooth(0, 0.3, cl) * on;
        for (let z = 0; z < 20; z++) {
          const a = (z / 20) * TAU;
          const rim = past(lerp(2.0, 1.1, easeIn(clamp(cl * 1.15 - roll(z, 9) * 0.15))));
          q.leaf(tx + Math.cos(a) * RX * rim, ty + Math.sin(a) * RY * rim, a, lerp(20, 52, cl) * reach, 5 * reach, 0.75, al, 0, z);
        }
      }
    }
  }

  const b = t - LAND_HO_HIT_MS;
  if (over) {
    // WHITE HOT: the whole card burns to white for a moment. A faint warmth builds as the lens closes.
    const { flash, scale } = hotAt(b, reach);
    if (b >= 0) q.shape(HOT, tx, ty, HOT_W * scale, HOT_H * scale, 0, 0.75 + 0.25 * smooth(0.7, 0.9, flash), flash, 0);
    else q.shape(HOT, tx, ty, HOT_W, HOT_H, 0, 0.75, 0.14 * smooth(260, LAND_HO_HIT_MS, t), 0);
  } else {
    land(q, b, tx, ty, reach);
  }
}
