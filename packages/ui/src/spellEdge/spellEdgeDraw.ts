/**
 * EDGE FIRE, the picture (R-SPELL-EDGE-FIRE-01). Owner 2026-12-23, on round 3 of the Spell Power concept page: *"Edge fire is great.
 * This should be our generic spell buff for any spell buff minions and runes as well."*
 *
 * Two blades of blue fire run down both edges of whatever raised your spells and meet at the bottom. One comet drops from there to each
 * spell it improves, splits, runs round that spell's painting and meets on its gem.
 *
 * A pure function of time and of where the cards are this frame, so everything drawn goes with its card (R-FX-CARD-FOLLOW-01).
 * Units: the concept's own, a hand card 136 wide across its frame; the layer is scaled to the real size on screen.
 */
import { type FireBuf, type Fuel, K, R, type StripPoint } from '../felFire/fireMesh';

const TAU = Math.PI * 2;
export const clamp = (x: number): number => (x < 0 ? 0 : x > 1 ? 1 : x);
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const seg = (t: number, a: number, b: number): number => clamp((t - a) / (b - a));
export const sst = (a: number, b: number, x: number): number => { const u = clamp((x - a) / (b - a)); return u * u * (3 - 2 * u); };
export const eIn = (x: number): number => clamp(x) ** 3;
export const eOut = (x: number): number => 1 - (1 - clamp(x)) ** 3;
export const eIO = (x: number): number => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2);
export const back = (u: number, k = 1.9): number => { const c = clamp(u) - 1; return 1 + (k + 1) * c ** 3 + k * c * c; };
const bell = (t: number, a: number, b: number, c: number): number => (t < b ? sst(a, b, t) : 1 - sst(b, c, t));

/** Blue, and Quick Study's violet (`studyCast/`): one surface, so the two fires are one draw. */
export const SPELL_FIRE: Fuel = { ramp: ['#06103a', '#1746c8', '#2f95ff', '#a8e4ff', '#ffffff'], dark: 'vec3(.015, .02, .06)', ramps: [['#06103a', '#1746c8', '#2f95ff', '#a8e4ff', '#ffffff'], ['#14042b', '#5a17bd', '#9a45ff', '#cf9bff', '#f6ecff']] };

/** In ms at 1x. `meet`: the blades meet on the source. Spell j's fire starts at `first + j * gap` and hits its gem `run` later. A swing
 *  lands about 605 after it winds up, so `last` keeps the final spell clear of it however many are held. */
export const SPELL_EDGE = { meet: 200, first: 255, run: 165, gap: 62, last: 545, hold: 560, drop: 150, end: 1250 } as const;
/** A hand card's frame, and a minion's, in the picture's units. */
export const HAND_W = 136;
export const UNIT_W = 146;
/** On a hand card, from its middle: the painting's window (half sizes), the gem, where the number stands and where it is printed. */
export const SPELL_CARD = { w: 58.5, h: 62.5, gemX: 1, gemY: 65, numX: -2, numY: 34, textX: -14, textY: 119 } as const;

/** Where something is this frame, in the picture's units: its middle, its size (1 = its own) and its lean. */
export interface Pose { x: number; y: number; s: number; tilt: number }
/** What raised your spells: its rim's half sizes at size 1, or none (nothing on screen to run round). */
export interface Giver extends Pose { rx: number; ry: number }
export interface Spell extends Pose {
  /** How far right of its middle the next card starts to cover it (its own units; Infinity: it does not). */
  cover: number;
}

/** When spell `j` of `n` is reached, and when its gem is hit. */
export const gapFor = (n: number): number => (n > 1 ? Math.min(SPELL_EDGE.gap, (SPELL_EDGE.last - SPELL_EDGE.first - SPELL_EDGE.run) / (n - 1)) : 0);
export const reachAt = (j: number, n: number): number => SPELL_EDGE.first + j * gapFor(n);
export const hitAt = (j: number, n: number): number => reachAt(j, n) + SPELL_EDGE.run;

/** The painting's window: an arch, from its top (u 0) down one side to the gem (u 1). */
const ARCH = (() => {
  const q: [number, number][] = [];
  for (let i = 0; i <= 20; i++) { const a = -Math.PI / 2 + ((i / 20) * Math.PI) / 2; q.push([Math.cos(a), -0.42 + Math.sin(a) * 0.58]); }
  for (let i = 1; i <= 14; i++) q.push([1, lerp(-0.42, 0.98, i / 14)]);
  for (let i = 1; i <= 10; i++) q.push([lerp(1, 0.06, i / 10), 1]);
  const l = [0];
  for (let i = 1; i < q.length; i++) l.push(l[i - 1]! + Math.hypot(q[i]![0] - q[i - 1]![0], (q[i]![1] - q[i - 1]![1]) * 1.05));
  return { q, l };
})();
const P = { x: 0, y: 0, a: 1 };
function arch(u: number): void {
  const { q, l } = ARCH, d = clamp(u) * l[l.length - 1]!;
  let i = 1;
  while (i < l.length - 1 && l[i]! < d) i++;
  const v = (d - l[i - 1]!) / (l[i]! - l[i - 1]!);
  P.x = lerp(q[i - 1]![0], q[i]![0], v); P.y = lerp(q[i - 1]![1], q[i]![1], v);
}
/** A point on a card, about its middle, to where it is now. */
function put(c: Pose, x: number, y: number): void { const C = c.s * Math.cos(c.tilt), S = c.s * Math.sin(c.tilt); P.x = c.x + C * x - S * y; P.y = c.y + S * x + C * y; }

const SEGS = 26;
const wide: StripPoint[] = Array.from({ length: SEGS + 1 }, () => [0, 0, 0, 0, 0, 0, 0]);
const core: StripPoint[] = Array.from({ length: SEGS + 1 }, () => [0, 0, 0, 0, 0, 0, 0]);
/** A burning ribbon along `path` (which leaves its answer in `P`), from `tail` to `head`. */
function comet(o: FireBuf, path: (u: number) => void, head: number, tail: number, w: number, al: number, seed: number, t: number, n: number): void {
  if (head - tail < 0.015 || al <= 0.01) return;
  for (let i = 0; i <= n; i++) {
    const v = i / n, a = wide[i]!, b = core[i]!;
    P.a = 1; path(lerp(tail, head, v));
    a[0] = b[0] = P.x; a[1] = b[1] = P.y;
    a[2] = w * (0.12 + 0.88 * v ** 1.3) * (1 - 0.35 * sst(0.9, 1, v)); b[2] = a[2] * 0.36;
    a[3] = lerp(0.45, 1, v); b[3] = 1;
    a[4] = b[4] = al * sst(0, 0.18, v) * P.a;
    a[5] = lerp(0.5, 0.02, v); b[5] = a[5] * 0.6;
    a[6] = b[6] = v;
  }
  o.strip(wide, n + 1, seed, 1.6, t * 0.004, 0.12);
  o.strip(core, n + 1, seed + 3, 2.2, t * 0.006, 0.1);
  if (head >= 1) return;
  P.a = 1; path(head);
  o.q(K.GLOW, P.x, P.y, w * 1.5, w * 1.5, 0, 0.7, 0.55 * al * P.a, 0.5);
  o.q(K.GLOW, P.x, P.y, w * 0.7, w * 0.7, 0, 1, al * P.a, 0.2);
}
/** The hit: one sharp four-point glint, a hot core, sparks and dust. `b` = ms since it. */
function strike(o: FireBuf, b: number, x: number, y: number, seed: number, z: number, sparks: number): void {
  if (b < 0 || b > 640) return;
  if (b <= 460) {
    const f = Math.exp(-b * 0.013), u = eOut(b / 260);
    o.q(K.GLOW, x, y, 95 * z, 95 * z, 0, 0.42, 0.8 * f, 0.35);
    o.q(K.STAR, x, y, (74 + 46 * u) * z, (74 + 46 * u) * z, 0.3, 1, 1.1 * f, 0.25, seed);
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2, w = (i % 2 ? 62 : 92) * z * (0.45 + 0.55 * u);
      o.q(K.SPARK, x + Math.cos(a) * w * 0.8, y + Math.sin(a) * w * 0.8, w, 6.5 * z * (1 - b / 460), a + Math.PI, 1, sst(260, 40, b), 0.3);
    }
    for (let k = 0; k < sparks; k++) {
      const sd = seed * 7 + 3, p = b / (340 * (0.45 + 0.75 * R(k, sd)));
      if (p >= 1) continue;
      const a = (R(k, sd + 1) * 2 - 1) * Math.PI, s = 620 * z * (0.25 + 0.95 * R(k, sd + 2)), q = Math.exp(-b * 0.0075), f2 = (1 - q) / 7.5, sz = (2 + 3 * R(k, sd + 3)) * (1 - p * 0.6);
      o.q(K.SPARK, x + Math.cos(a) * s * f2, y + Math.sin(a) * s * f2, sz * 1.6 + s * q * 0.026, sz, a, 1 - p * 0.5, sst(1, 0.6, p), 0.35, k);
    }
  }
  const d = b - 20;
  for (let k = 0; d >= 0 && k < 14; k++) {
    const sd = seed * 5 + 1, p = d / (620 * (0.5 + 0.5 * R(k, sd)));
    if (p >= 1) continue;
    const a = R(k, sd + 2) * TAU, r = 86 * z * eOut(p) * (0.25 + 0.9 * R(k, sd + 4)), sz = (1.6 + 2.4 * R(k, sd + 5)) * (1 - p * 0.5), X = x + Math.cos(a) * r, Y = y + Math.sin(a) * r;
    o.q(K.GLOW, X, Y, sz * 3.2, sz * 3.2, 0, 0.5, 0.5 * (1 - p), 0.5, k);
    o.q(K.GLOW, X, Y, sz * 1.4, sz * 1.4, 0, 1, sst(1, 0.5, p), 0.3, k);
  }
}

/** Everything at `t` ms, written over what the buffer held. `lite`: fewer lengths to a ribbon (phones).
 *  `lit`: something else brought the fire to the spells (Quick Study's burning card), so nothing leaves the source. */
export function drawSpellEdge(o: FireBuf, t: number, g: Giver, spells: readonly Spell[], lite = false, lit = false): void {
  if (t <= 0) return;
  const n = spells.length, M = SPELL_EDGE.meet, segs = lite || n > 5 ? 15 : SEGS, small = clamp(g.rx / 58), thick = 27 * (0.55 + 0.45 * small);
  if (g.rx > 0 && !lit) {
    if (t < M + 110) {
      for (const s of [-1, 1]) {
        comet(o, (u) => { const a = -Math.PI / 2 + s * u * Math.PI; put(g, Math.cos(a) * (g.rx + 3), Math.sin(a) * (g.ry + 3)); },
          clamp(t / M) ** 1.5, clamp((t - 95) / (M - 10)) ** 1.3, thick, 1 - seg(t, M + 40, M + 110), s + 3, t, segs);
      }
    }
    put(g, 0, g.ry + 2);
    strike(o, t - M, P.x, P.y, 8, 0.5 + 0.3 * small, 12);
  }
  put(g, 0, g.ry);
  const fx = P.x, fy = P.y;
  for (let j = 0; j < n; j++) {
    const c = spells[j]!, at = reachAt(j, n), q = t - M, F = at - M;
    if (!lit && q > 0 && q < F + 130) {
      put(c, 0, -SPELL_CARD.h - 2);
      const tx = P.x, ty = P.y;
      comet(o, (u) => {
        const v = 1 - u, a = v * v * v, b = 3 * v * v * u, d = 3 * v * u * u, e = u * u * u;
        P.x = a * fx + b * (fx + (tx - fx) * 0.12) + d * tx + e * tx; P.y = a * fy + b * (fy + 30) + d * (ty - 53) + e * ty;
      }, eIO(clamp(q / F)), eIO(clamp((q - 45) / (F + 40))), 20, 1 - seg(q, F + 30, F + 130), j + 6, t, segs);
    }
    const r = t - at;
    if (r > 0 && r < SPELL_EDGE.run + 150) {
      for (const s of [-1, 1]) {
        comet(o, (u) => {
          arch(u);
          const x = P.x * s * (SPELL_CARD.w + 1), y = P.y * (SPELL_CARD.h + 1);
          put(c, x, y);
          P.a = 1 - sst(c.cover - 7, c.cover + 3, x); // under the next card
        }, clamp(r / SPELL_EDGE.run) ** 1.35, clamp((r - 80) / (SPELL_EDGE.run + 20)) ** 1.25, 21, 1 - seg(r, SPELL_EDGE.run + 60, SPELL_EDGE.run + 150), j * 2 + s + 12, t, segs);
      }
    }
    put(c, SPELL_CARD.gemX, SPELL_CARD.gemY);
    strike(o, t - at - SPELL_EDGE.run, P.x, P.y, j + 2, 1.05, n > 5 ? 8 : 16);
  }
}

// ───────────────────────────────────────────── how the cards take it ─────────────
/** How far open the hand is (0 to 1), so every number has room. */
export const openAt = (t: number, from = 0): number => (t < 225 ? from : lerp(from, 1, back((t - 225) / 230, 1.2)) * (1 - eIO(seg(t, 1010, 1230))));
/** A spell's size and lift (picture units), `b` ms after its hit. */
export const spellScale = (b: number): number => 1 + 0.02 * bell(b + SPELL_EDGE.run, 0, 90, 150) + (b < -30 ? 0 : b < 20 ? -0.09 * sst(-30, 20, b) : -0.09 * Math.exp(-(b - 20) * 0.011) * Math.cos((b - 20) * 0.021));
export const spellLift = (b: number): number => -9 * bell(b, 20, 130, 520);
/** The source's size (Shop only: a swing has a size of its own). */
export const giverScale = (t: number): number => 1 + 0.03 * bell(t, 0, 150, 220) - 0.06 * bell(t, 170, 205, 240) + 0.06 * bell(t, 220, 270, 440);

// ───────────────────────────────────────────── the numbers ──────────────────────
/** A number this frame: about its card's middle (picture units), its size, how stretched, how solid, and how white hot. */
export interface NumberPose { x: number; y: number; s: number; sy: number; al: number; hot: number }
/** The number on a spell, `b` ms after its hit: it bursts out of the gem, stands, then drops into its printed place. Null = not on screen. */
export function spellNumber(b: number): NumberPose | null {
  const { hold, drop } = SPELL_EDGE, C = SPELL_CARD;
  if (b < 0 || b > hold + 170) return null;
  const dr = clamp((b - hold) / drop), d = eIn(dr);
  return {
    x: lerp(C.numX, C.textX, d), y: lerp(lerp(C.gemY, C.numY, eOut(b / 150)), C.textY, d),
    s: lerp(lerp(0.25, 1, back(b / 170, 2.6)), 0.3, d), sy: 1 + 0.22 * Math.exp(-b * 0.02), al: sst(0, 14, b) * (1 - sst(0.72, 1, dr)), hot: Math.max(0, 1 - b / 150),
  };
}
/** The gain over its source. In a fight it goes up at once and is gone before the swing. */
export function gainNumber(t: number, fight: boolean): NumberPose | null {
  const b = t - (fight ? 90 : SPELL_EDGE.meet - 10), hold = fight ? 310 : 700, fade = fight ? 110 : 260;
  if (b < 0 || b > hold + fade) return null;
  return { x: 0, y: lerp(77, 0, eOut(b / 220)) - 10 * seg(b, hold, hold + fade), s: lerp(0.2, 1, back(b / 200, 2.3)), sy: 1 + 0.25 * Math.exp(-b * 0.02), al: sst(0, 14, b) * (1 - sst(hold, hold + fade - 10, b)), hot: Math.max(0, 1 - b / 150) };
}
