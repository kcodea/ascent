/**
 * THE FEL SKEWER, as pure arithmetic (R-FEL-SKEWER-01, owner 2026-12-17: "i like skewer, branch off and build that
 * too"). One big fel crystal forms at the source, fires like a harpoon, goes clean THROUGH the minion (its tip comes
 * out the far side, behind the card), shudders, and shatters.
 *
 * Everything here is a pure function of the effect's own clock, so it slows, races and scrubs with combat speed and
 * holds no state. `writeSkewer` fills one half of the picture into a fixed-size quad buffer:
 *   - `over`: what is in front of the cards (the shaft's back half, the trail, the entry flash, the near shards)
 *   - `under`: what is behind them (the tip half, the spray out of the far side, the far shards)
 * The two halves are the same crystal, cut where it passes through the card, and draw the same silhouette because the
 * crystal's grain is seeded by where the shot is going, not by a fresh roll.
 *
 * No Pixi and no DOM in this file, so it is unit-tested directly.
 */

/** When the crystal connects, ms from launch. `fel-skewer.json`'s target `knock` layer starts here, which is what the
 *  beat clock holds the damage for (`projectileImpactMs`); `skewer.test.ts` pins the two together. */
export const SKEWER_IMPACT_MS = 230;
/** How long the crystal stays in the minion before it shatters. */
export const SKEWER_HOLD_MS = 170;
export const SKEWER_END_MS = 780;

/** The card width the look was drawn at. Every size below is in that frame and scales to the real card. */
export const ART_CARD_W = 190;
/** The card oval's half-width and half-height in that frame: where the tip leaves the far side. */
const RIM_X = 90;
const RIM_Y = 118;
const FORM_MS = 80;
const LAUNCH_MS = 85;

export const FLOATS_PER_VERTEX = 12;
export const MAX_QUADS = 80;

const clamp = (x: number, a = 0, b = 1): number => (x < a ? a : x > b ? b : x);
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const smooth = (a: number, b: number, x: number): number => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const easeOut = (x: number): number => 1 - Math.pow(1 - x, 3);
const spring = (t: number, f: number, d: number): number => (t < 0 ? 0 : Math.exp(-t * d) * Math.cos(t * f));
/** A fixed pseudo-random lookup (0..1): the same shard flies the same way every frame. */
function roll(a: number, b: number): number {
  let x = Math.imul((a * 7919 + b * 104729 + 17) ^ 0x9e3779b9, 0x85ebca6b);
  x ^= x >>> 13;
  x = Math.imul(x, 0xc2b2ae35);
  x ^= x >>> 16;
  return (x >>> 0) / 4294967296;
}

/** The struck card's shove `b` ms after impact, for a shot along the unit vector (dx, dy): driven along the shot, held
 *  there while it is pinned, then sprung back as the crystal breaks. Shared by the card's own motion (`knock`) and the
 *  crystal, which must stay in the card. Px at the card width the look was drawn at. */
export function knockAt(b: number, dx: number, dy: number): { x: number; y: number; deg: number } {
  if (b < 0) return { x: 0, y: 0, deg: 0 };
  const held = 1 - smooth(SKEWER_HOLD_MS, SKEWER_HOLD_MS + 20, b);
  const along = 26 * easeOut(clamp(b / 40)) * held + (held < 1 ? 18 * spring(b - SKEWER_HOLD_MS, 0.02, 0.01) : 0);
  const rattle = Math.sin(b * 0.11) * 5 * Math.exp(-b * 0.014);
  const turn = 0.1 * (dx < 0 ? -1 : 1) * Math.exp(-b * 0.006) * Math.cos(b * 0.03);
  return { x: dx * along - dy * rattle, y: dy * along, deg: (turn * 180) / Math.PI };
}

/** The thrower's kick, `t` ms after the crystal starts forming: a small wind-up away from the shot, then a punch after
 *  it. Px along the shot, at the card width the look was drawn at. */
export function recoilAt(t: number): number {
  const b = t - LAUNCH_MS;
  if (b < 0) return -12 * smooth(0, FORM_MS, t);
  return lerp(-12, 16, easeOut(clamp(b / 60))) * Math.exp(-Math.max(0, b - 60) * 0.01);
}

// The shader's shapes (`primitives/skewer.ts`).
const GLOW = 0;
const SPARK = 1;
const STRIP = 2;
const STAR = 3;
const DARK = 4;
export const CRYSTAL = 5;

/** A fixed-capacity list of quads, rewritten from scratch each frame. Quads past the capacity are dropped. */
export class QuadBuffer {
  readonly data = new Float32Array(MAX_QUADS * 4 * FLOATS_PER_VERTEX);
  quads = 0;
  private drawn = 0;

  reset(): void { this.quads = 0; }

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
    d[o] = x; d[o + 1] = y; d[o + 2] = u; d[o + 3] = v;
    d[o + 4] = kind; d[o + 5] = heat; d[o + 6] = alpha; d[o + 7] = add;
    d[o + 8] = seed; d[o + 9] = a; d[o + 10] = b; d[o + 11] = c;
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

  /** A crystal: base at (x, y), pointing along `ang`. `u0..u1` crops it along its length. */
  crystal(x: number, y: number, ang: number, len: number, w: number, heat: number, alpha: number, seed: number, u0 = 0, u1 = 1): void {
    if (alpha <= 0.003 || len <= 1 || u1 <= u0 || this.quads >= MAX_QUADS) return;
    const c = Math.cos(ang);
    const s = Math.sin(ang);
    const half = w * 1.3;
    for (let i = 0; i < 4; i++) {
      const u = i & 1 ? u1 : u0;
      const v = i & 2 ? 1 : -1;
      const px = (u - u0) * len;
      const py = v * half;
      this.vertex(i, x + px * c - py * s, y + px * s + py * c, u, v * 1.3, CRYSTAL, heat, alpha, 0, seed, 0, 0, 0);
    }
    this.quads++;
  }

  /** One straight length of the fire trail, from t0 to t1 along it, each end with its own half-width and alpha. */
  trail(x0: number, y0: number, x1: number, y1: number, nx: number, ny: number, t0: number, t1: number, w0: number, w1: number, a0: number, a1: number, seed: number, flow: number): void {
    if (this.quads >= MAX_QUADS) return;
    for (let i = 0; i < 4; i++) {
      const far = (i & 1) === 1;
      const v = i & 2 ? 1 : -1;
      const w = far ? w1 : w0;
      const t = far ? t1 : t0;
      this.vertex(i, (far ? x1 : x0) + nx * w * v, (far ? y1 : y0) + ny * w * v, t, v, STRIP, 0.35 + 0.5 * t, far ? a1 : a0, 0.4, seed, 0.25 * (1 - t), 1.2, flow);
    }
    this.quads++;
  }
}

export interface SkewerShot {
  sx: number; sy: number; tx: number; ty: number;
  /** The card's width on the 1080p stage. */
  card: number;
  /** The crystal's bulk: 1 for a lone shot, smaller when a volley throws many. */
  bulk: number;
}

function sparks(q: QuadBuffer, t: number, x: number, y: number, n: number, seed: number, dir: number, k: number): void {
  const slow = Math.exp(-t * 0.006);
  const f = (1 - slow) / 6;
  const s = t / 1000;
  for (let i = 0; i < n; i++) {
    const p = t / (380 * (0.45 + 0.75 * roll(i, seed)));
    if (p >= 1) continue;
    const a = dir + (roll(i, seed + 1) * 2 - 1) * 0.42;
    const speed = 900 * k * (0.25 + 0.95 * roll(i, seed + 2));
    const vx = Math.cos(a) * speed;
    const vy = Math.sin(a) * speed;
    const fx = vx * slow;
    const fy = vy * slow + 500 * k * s;
    const z = k * (2.2 + 3.2 * roll(i, seed + 3)) * (1 - p * 0.6);
    q.shape(SPARK, x + vx * f, y + vy * f + 250 * k * s * s, z * 1.6 + Math.hypot(fx, fy) * 0.022, z, Math.atan2(fy, fx), 1 - p * 0.55, 1 - smooth(0.6, 1, p), 0.75, i);
  }
}

function shards(q: QuadBuffer, t: number, x: number, y: number, n: number, seed: number, dir: number, cone: number, speed: number, life: number, len: number, k: number): void {
  const f = (1 - Math.exp(-t * 0.005)) / 5;
  const s = t / 1000;
  for (let i = 0; i < n; i++) {
    const p = t / (life * (0.55 + 0.6 * roll(i, seed)));
    if (p >= 1) continue;
    const a = dir + (roll(i, seed + 1) * 2 - 1) * cone;
    const v = speed * k * (0.3 + 0.9 * roll(i, seed + 2));
    const px = x + Math.cos(a) * v * f;
    const py = y + Math.sin(a) * v * f + k * (450 * s * s - 120 * s);
    const l = len * k * (0.5 + 0.9 * roll(i, seed + 3)) * (1 - 0.5 * p);
    const r = a + t * 0.012 * (roll(i, seed + 4) * 2 - 1);
    q.crystal(px - (Math.cos(r) * l) / 2, py - (Math.sin(r) * l) / 2, r, l, l * 0.22, 0.5 * (1 - p), 1 - smooth(0.65, 1, p), i * 0.37 + seed);
  }
}

function puff(q: QuadBuffer, t: number, x: number, y: number, r: number, a: number): void {
  q.shape(STAR, x, y, r, r, 0.3, 1, a * (1 - smooth(0, 110, t)), 0.6, 7);
  q.shape(GLOW, x, y, r * 1.05, r * 1.05, 0, 0.5, 0.75 * a * Math.exp(-t * 0.011), 0.85);
}

/** The shot's direction and length. A shot with nowhere to come from (its source left the board) comes from the board's
 *  middle line (`midY`), so it still goes through the card, outward, the same way on both sides. */
export function shotLine(s: SkewerShot, midY: number): { dx: number; dy: number; len: number } {
  const dx = s.tx - s.sx;
  const dy = s.ty - s.sy;
  const len = Math.hypot(dx, dy);
  if (len > 1) return { dx: dx / len, dy: dy / len, len };
  return { dx: 0, dy: s.ty < midY ? -1 : 1, len: s.card * 1.7 };
}

/** Fill `q` with one half of the skewer at `t` ms after it starts forming. */
export function writeSkewer(q: QuadBuffer, half: 'over' | 'under', t: number, shot: SkewerShot, midY: number): void {
  q.reset();
  if (t < 0 || t >= SKEWER_END_MS) return;
  const { dx, dy, len } = shotLine(shot, midY);
  const unit = shot.card / ART_CARD_W;
  const k = unit * shot.bulk; // the crystal's own sizes
  const over = half === 'over';
  const { tx, ty } = shot;
  const sx = tx - dx * len;
  const sy = ty - dy * len;
  const ang = Math.atan2(dy, dx);
  const rim = Math.hypot(dx * RIM_X, dy * RIM_Y) * unit;
  const m = t - SKEWER_IMPACT_MS;
  const seed = Math.abs(tx * 0.0131 + ty * 0.0077) % 1;
  const grain = Math.floor(seed * 40);

  const grow = smooth(0, FORM_MS, t);
  const fly = t < LAUNCH_MS ? 0 : Math.pow(clamp((t - LAUNCH_MS) / (SKEWER_IMPACT_MS - LAUNCH_MS)), 1.35);
  const rest = 70 * unit;
  const formed = 46 * unit;
  const tip = t < LAUNCH_MS ? rest + formed * grow : lerp(rest + formed, len + rim + 80 * k, fly);

  if (over && t < 150) {
    q.shape(GLOW, sx + dx * 80 * unit, sy + dy * 80 * unit, 78 * unit, 78 * unit, 0, 0.5, 0.8 * grow * (1 - smooth(90, 150, t)), 0.8);
    if (t > FORM_MS) q.shape(STAR, sx + dx * 76 * unit, sy + dy * 76 * unit, 96 * k + 20 * unit, 96 * k + 20 * unit, ang, 1, 1 - smooth(80, 150, t), 0.6, 3);
  }
  if (!over && m >= 0) q.shape(GLOW, tx, ty, 260 * k, 208 * k, 0, 0.5, 0.6 * Math.exp(-m * 0.007), 0.8); // light on the board

  if (m < SKEWER_HOLD_MS) {
    const shove = knockAt(m, dx, dy);
    const cx = tx + shove.x * unit;
    const cy = ty + shove.y * unit;
    const a = m > 0 ? ang + Math.sin(m * 0.11) * 0.045 * Math.exp(-m * 0.012) : ang;
    const full = 360 * k;
    const length = full * (t < LAUNCH_MS ? 0.16 + 0.34 * grow : 0.5 + 0.5 * fly);
    const heat = m < 0 ? 0.5 : 0.75 * Math.exp(-m * 0.02) + 0.9 * smooth(110, SKEWER_HOLD_MS, m);
    if (over && t > LAUNCH_MS && m < 40) {
      const from = Math.max(rest, tip - full - 260 * unit * Math.min(1, fly * 2.2));
      const to = tip - full * 0.5;
      const fade = 0.85 * (1 - smooth(0, 40, m));
      const N = 14;
      for (let i = 0; i < N && to > from; i++) {
        const t0 = i / N;
        const t1 = (i + 1) / N;
        const v0 = lerp(from, to, t0);
        const v1 = lerp(from, to, t1);
        q.trail(sx + dx * v0, sy + dy * v0, sx + dx * v1, sy + dy * v1, -dy, dx, t0, t1, 3 * unit + 17 * k * t0, 3 * unit + 17 * k * t1, fade * t0, fade * t1, 0.2 + seed, t * 0.006);
      }
    }
    // Cut where the crystal passes the minion's middle: the back part is over the card, the tip part behind it.
    const back = tip - length;
    const cut = clamp((len - back) / length);
    const w = 27 * k;
    const bx = m > 0 ? cx + Math.cos(a) * (back - len) : sx + dx * back;
    const by = m > 0 ? cy + Math.sin(a) * (back - len) : sy + dy * back;
    if (over) q.crystal(bx, by, a, length, w, heat, 1, 0.31 + seed, 0, cut);
    if (cut < 1) {
      const px = bx + Math.cos(a) * length * cut;
      const py = by + Math.sin(a) * length * cut;
      if (!over) q.crystal(px, py, a, length, w, heat, 1, 0.31 + seed, cut, 1);
      else if (m > 0) {
        q.shape(DARK, px, py, 34 * k, 34 * k, 0, 0, 0.7, 0);
        q.shape(GLOW, px, py, 46 * k, 46 * k, 0, 0.7, 0.8 * Math.exp(-m * 0.01) + 0.25, 0.9);
      }
    }
  }
  if (m < 0) return;
  if (over) {
    q.shape(GLOW, tx, ty, 120 * unit, 150 * unit, 0, 0.8, 0.5 * Math.exp(-m * 0.02), 0.9); // the card flashes green
    puff(q, m, tx - dx * 20 * unit, ty - dy * 20 * unit, 150 * k + 20 * unit, 0.8);
    shards(q, m, tx - dx * 30 * unit, ty - dy * 30 * unit, Math.round(6 * shot.bulk), 44 + grain, ang + Math.PI, 1.1, 700, 420, 19, k);
  } else {
    sparks(q, m, tx + dx * rim, ty + dy * rim, Math.round(26 * shot.bulk), 40 + grain, ang, unit);
  }
  const c = m - SKEWER_HOLD_MS;
  if (c <= 0) return;
  if (over) puff(q, c, tx, ty, 120 * k + 10 * unit, 0.75);
  for (let j = -2; j <= 3; j++) {
    if (j > 0 === over) continue; // the shaft breaks in front of the card, the tip behind it
    const v = j * 42 * k;
    shards(q, c, tx + dx * v, ty + dy * v, Math.round(6 * shot.bulk + 1), 60 + grain * 7 + j, ang, 3.14, 430, 330, 40, k);
  }
}

/** The 256 x 256 tiling noise the crystal's grain and the fire are cut from: two channels of layered value noise.
 *  Built once per session, behind the load (`prewarmSkewer`). */
export function skewerNoise(): Uint8Array {
  const n = 256;
  const out = new Uint8Array(n * n * 4).fill(255);
  for (let ch = 0; ch < 2; ch++) {
    const f = new Float32Array(n * n);
    let amp = 0.55;
    for (let o = 0; o < 4; o++) {
      const per = (ch ? 16 : 8) << o;
      const v = new Float32Array(per * per);
      for (let i = 0; i < v.length; i++) v[i] = roll(i, ch * 10 + o + 1);
      for (let y = 0; y < n; y++) {
        const gy = (y * per) / n;
        const y0 = gy | 0;
        const ty = smooth(0, 1, gy - y0);
        const r0 = y0 * per;
        const r1 = ((y0 + 1) % per) * per;
        for (let x = 0; x < n; x++) {
          const gx = (x * per) / n;
          const x0 = gx | 0;
          const tx = smooth(0, 1, gx - x0);
          const x1 = (x0 + 1) % per;
          f[y * n + x]! += amp * lerp(lerp(v[r0 + x0]!, v[r0 + x1]!, tx), lerp(v[r1 + x0]!, v[r1 + x1]!, tx), ty);
        }
      }
      amp *= 0.4;
    }
    let lo = Infinity;
    let hi = -Infinity;
    for (const x of f) { if (x < lo) lo = x; if (x > hi) hi = x; }
    for (let i = 0; i < f.length; i++) out[i * 4 + ch] = 255 * clamp(((f[i]! - lo) / (hi - lo)) * 1.12 - 0.06);
  }
  return out;
}
