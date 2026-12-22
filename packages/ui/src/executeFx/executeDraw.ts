/**
 * EXECUTE, the picture (R-FX-EXECUTE-THROUGH-01, owner 2026-12-22: "use mike's idea for execute - build it"; the kill is concept D,
 * "Straight Through"). Pure functions of time in CONCEPT PIXELS (a minion frame is `CARD_W` wide), ms at 1x.
 *
 *   GAIN   a white light leaves the giver, hits the frame at 300 and splits round both sides; the halves meet on the far side at 490
 *   KILL   on the hit one bolt goes straight through the enemy and out of its back, and takes the pieces and the blood with it
 *
 * NOTHING DARKENS THE TABLE at any point (owner: "the screen darkening has to go"). The red edge round the bolt is what makes it stand
 * out on the bright board. The look a minion stands in is `scripts/kwfx/executeLook.mjs`.
 */
import { type FireBuf, type Fuel, K, R, RAMP_STEP, type Ramp, THREAD_KIND } from '../felFire/fireMesh';
import { PIECES, type PiecePose, type Pt } from '../shardStream/shardDraw';

/** `aura` and `line`: the standing look's own two (kwfx.test.ts compares them). `hot`: the light. The blood is in `line`'s reds. */
export const EXECUTE_RAMPS: Readonly<Record<'aura' | 'line' | 'hot', Ramp>> = {
  aura: ['#260305', '#94070d', '#f01812', '#ff7256', '#fff1ea'],
  line: ['#0c0002', '#4a0106', '#b80b16', '#ff4a3a', '#fff4ec'],
  hot: ['#1c0004', '#8e0510', '#ff1a22', '#ff8f7a', '#fff6ef'],
};
/** Kind 11 of this fuel: blood hanging in the air, thinned out by `p0`. */
const HAZE = 11;
const HAZE_KIND = /* glsl */ `else if (k == ${HAZE}) { float n = N(uv * .15 + s + vec2(-p.z * .012, 0.)).r * .68 + N(uv * .36 + s * 1.7 + vec2(-p.z * .02, p.z * .006)).r * .32, v = (1. - d) * 1.1 + (n - .5) * 1.9 - p.x * 1.2; a = smoothstep(.02, .95, v) * smoothstep(1., .55, d); c = ramp(clamp(h * .5 + .34 * v + .5 * (n - .5), 0., 1.)); }`;
export const EXECUTE_FUEL: Fuel = { ramp: EXECUTE_RAMPS.hot, ramps: [EXECUTE_RAMPS.hot, EXECUTE_RAMPS.line], dark: 'vec3(.05, .01, .01)', own: `${THREAD_KIND} ${HAZE_KIND}` };
/** The card in pieces, lit white hot and cooling through the light's own red. */
export const EXECUTE_CARD: Fuel = { ramp: EXECUTE_RAMPS.hot, dark: 'vec3(.05, .01, .01)' };

/** Ms at 1x. GAIN from the light leaving, KILL from the hit. */
export const EXECUTE = {
  /** The light reaches the frame; it is round it; the look appears, over `fade`; all of it is over. */
  reach: 300, meet: 490, wear: 440, fade: 200, gainEnd: 1000,
  /** Before the hit: the two lights run together. After it: how long the card is one white shape, and until all of it is gone. */
  lead: 90, whole: 45, killEnd: 760, /** The wearer's look goes out. */ spent: 130,
} as const;

const TAU = Math.PI * 2;
const clamp = (x: number): number => (x < 0 ? 0 : x > 1 ? 1 : x);
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const sst = (a: number, b: number, x: number): number => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const eOut = (x: number): number => 1 - (1 - x) ** 3;
const eIO = (x: number): number => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2);

/** The oval the standing look runs on, `r` times its size. */
const rim = (c: Pt, a: number, r: number): Pt => ({ x: c.x + Math.cos(a) * 92 * r, y: c.y + 4 + Math.sin(a) * 112 * r });
/** Where on that oval a thing coming from `from` meets the card. */
export const sideOf = (c: Pt, from: Pt): number => Math.atan2((from.y - c.y) / 112, (from.x - c.x) / 92);

const glow = (f: FireBuf, x: number, y: number, r: number, heat: number, a: number, add: number): void => f.q(K.GLOW, x, y, r, r, 0, heat, a, add);
const halo = (f: FireBuf, c: Pt, r: number, heat: number, a: number): void => f.q(K.GLOW, c.x, c.y, 112.5 * r, 135 * r, 0, heat, a, 0.6);
const spark = (f: FireBuf, p: Pt, s: number, a: number): void => { glow(f, p.x, p.y, 30 * s, 0.6, 0.75 * a, 0.8); glow(f, p.x, p.y, 12 * s, 1, a, 0.3); };
function sparks(f: FireBuf, b: number, at: Pt, n: number, seed: number, dir: number, cone: number, sp: number, life: number): void {
  if (b < 0) return;
  for (let k = 0; k < n; k++) {
    const p = b / (life * (0.4 + 0.75 * R(k, seed)));
    if (p >= 1) continue;
    const a = dir + (R(k, seed + 1) + R(k, seed + 6) - 1) * cone, s = sp * (0.25 + 0.95 * R(k, seed + 2)), slow = Math.exp(-b * 0.0065), d = (s * (1 - slow)) / 6.5;
    const z = (2 + 2.6 * R(k, seed + 3)) * (1 - p * 0.55);
    f.q(K.SPARK, at.x + Math.cos(a) * d, at.y + Math.sin(a) * d, z * 2 + s * slow * 0.034, z, a, 1 - p * 0.6, sst(1, 0.55, p), 0.3, k);
  }
}

const RING_N = 72, PTS = new Float32Array((RING_N + 1) * 4), WIDE = new Float32Array((RING_N + 1) * 4), FADE = new Float32Array((RING_N + 1) * 2);
const put = (to: Float32Array, i: number, x: number, y: number, w: number, u: number): void => { to[i * 4] = x; to[i * 4 + 1] = y; to[i * 4 + 2] = w; to[i * 4 + 3] = u; };

/** One smooth oval line in the card's own shape, opening out from under it. */
function ripple(f: FireBuf, b: number, c: Pt, far: number, ms: number, al: number, w: number): void {
  if (b < 0 || b > ms) return;
  const p = b / ms, r = lerp(0.95, far, eOut(p)), a = al * (1 - p) ** 1.4, half = w * (1 - 0.55 * p);
  if (a <= 0.01) return;
  for (let i = 0; i <= RING_N; i++) { const q = rim(c, (i / RING_N) * TAU, r); put(PTS, i, q.x, q.y, half, 0.5); put(WIDE, i, q.x, q.y, half * 3.2, 0.5); }
  f.ribbon(K.THREAD, WIDE, RING_N + 1, 0.4, 0.45 * a, 0.4, 0, 0.01, 0);
  f.ribbon(K.THREAD, PTS, RING_N + 1, 0.95, a, 0.25, 0, 0.01, 0);
}

// ───────────────────────────────────────────── getting it ─────────────────────────────────────────────
/** `c`: the card now. `from`: where the light left (null: nothing to come from, it catches on the frame by itself). `up`: which way the
 *  light bows, towards the middle of the board (-1 up the screen). */
export function drawGain(over: FireBuf, under: FireBuf, t: number, c: Pt, from: Pt | null, up: number, lite: boolean): void {
  const b = t - EXECUTE.reach, a0 = from ? sideOf(c, from) : -Math.PI / 2, near = rim(c, a0, 0.98);
  if (from && b < 90) {
    const dx = near.x - from.x, dy = near.y - from.y, l = Math.hypot(dx, dy) || 1, off = Math.min(40, l * 0.4);
    const A = { x: from.x + (dx / l) * off, y: from.y + (dy / l) * off }, bow = Math.min(30, l * 0.15), side = dx * up < 0 ? -1 : 1;
    // through a point `bow` off the middle: a quadratic whose handle is twice as far out
    const H = { x: (A.x + near.x) / 2 - (dy / l) * bow * 2 * side, y: (A.y + near.y) / 2 + (dx / l) * bow * 2 * side };
    const head = clamp(t / EXECUTE.reach) ** 1.4, tail = Math.max(0, head - 0.8 * (1 - sst(0, 90, b))), al = 1 - sst(10, 90, b);
    if (head - tail > 0.004) {
      for (let i = 0; i <= 24; i++) {
        const v = i / 24, u = lerp(tail, head, v), m = 1 - u;
        put(PTS, i, m * m * A.x + 2 * m * u * H.x + u * u * near.x, m * m * A.y + 2 * m * u * H.y + u * u * near.y, 26 * (0.12 + 0.88 * v) * Math.sqrt(Math.max(0, 1 - v ** 14)), v);
      }
      over.ribbon(K.THREAD, PTS, 25, 0.95, al, 0.25, 0.2, 0.35, 0);
      if (b < 0) { const x = PTS[96]!, y = PTS[97]!; glow(over, x, y, 74, 0.6, 0.8 * al, 0.8); glow(over, x, y, 26, 1, al, 0.5); }
    }
  }
  if (b < 0) return;
  under.q(K.GLOW, c.x, c.y, 180, 216, 0, 0.45, 0.85 * Math.exp(-b * 0.007), 0.6);
  over.q(K.GLOW, c.x, c.y, 100, 120, 0, 0.92, 0.35 * Math.exp(-b * 0.012), 0.3); // the card takes the light for a moment
  if (b < 330) {
    const u = eOut(clamp(b / 200)), tail = 1.5 * Math.sin(Math.PI * clamp(b / 230)) + 0.15;
    for (const d of [-1, 1]) {
      const a = a0 + d * Math.PI * u;
      for (let i = 0; i <= 24; i++) { const v = i / 24, p = rim(c, a - d * tail * (1 - v), 0.985); put(PTS, i, p.x, p.y, 17 * v ** 0.8 + 0.3, v); }
      over.ribbon(K.THREAD, PTS, 25, 1, 1 - sst(210, 330, b), 0.25, 0, 0.05, 0);
    }
  }
  const N = rim(c, a0, 1), F = rim(c, a0 + Math.PI, 1), m = b - (EXECUTE.meet - EXECUTE.reach);
  spark(over, N, 2.2, Math.exp(-b * 0.014));
  sparks(over, b, N, lite ? 8 : 18, 3, Math.atan2(N.y - c.y, N.x - c.x), 1.1, 620, 260);
  if (m > 0) { spark(over, F, 1.8, Math.exp(-m * 0.016)); sparks(over, m, F, lite ? 6 : 12, 8, Math.atan2(F.y - c.y, F.x - c.x), 1.1, 460, 240); }
}

// ───────────────────────────────────────────── the kill ─────────────────────────────────────────────
/** The last `EXECUTE.lead` ms before the hit: the wearer's two lights run together on the side that strikes. `b` < 0. */
export function drawLead(over: FireBuf, b: number, wearer: Pt, dir: number): void {
  const u = eIO(clamp((b + EXECUTE.lead) / 80)), q = { x: wearer.x + Math.cos(dir) * 95, y: wearer.y + Math.sin(dir) * 112 };
  for (const s of [-1, 1]) { const o = rim(wearer, dir + (s * Math.PI) / 2, 0.985); spark(over, { x: lerp(o.x, q.x, u), y: lerp(o.y, q.y, u) }, 1.2 + 0.6 * u, 1); }
}

/** `b` ms after the hit. `share`: how much of the flash is this one's, when several fall to one swing (side by side, their lights add up). `v`: where the victim was hit; `wearer`: where its killer is now, or null; `dir`: which way the blow went. */
export function drawKill(over: FireBuf, under: FireBuf, b: number, v: Pt, wearer: Pt | null, dir: number, lite: boolean, share = 1): void {
  if (b < 0) return;
  const ux = Math.cos(dir), uy = Math.sin(dir);
  // under the cards: its light, the blood it leaves behind, and one clean ring from each of the two
  halo(under, v, 2, 0.42, 0.9 * share * Math.exp(-b * 0.006));
  const hz = b - 20;
  if (hz >= 0) for (let k = 0; k < (lite ? 16 : 34); k++) {
    const p = hz / (620 * (0.55 + 0.6 * R(k, 5)));
    if (p >= 1) continue;
    const a = dir + (R(k, 6) * 2 - 1) * 0.6, d = 360 * (0.15 + 0.85 * R(k, 7)) * eOut(p), z = (34 + 40 * R(k, 8)) * (0.6 + 0.9 * eOut(p));
    under.q(HAZE, v.x + Math.cos(a) * d, v.y + Math.sin(a) * d * 1.1, z * 1.7, z, a, 0.34, 0.9 * (1 - p) ** 1.3, 0, RAMP_STEP + R(k, 9), 0.05 + 0.45 * p, 1, p * 4 + k);
  }
  ripple(under, b, v, 1.9, 340, 0.7, 9);
  if (wearer) ripple(under, b, wearer, 1.36, 320, 0.8, 6);
  // over them: the bolt
  const u = eOut(clamp(b / 50)), w = eIO(clamp((b - 50) / 190)), s1 = lerp(-120, 300, u), s0 = lerp(-120, 300, w * 0.97), at = (s: number): Pt => ({ x: v.x + ux * s, y: v.y + uy * s });
  if (w < 1) {
    for (let i = 0; i <= 20; i++) { const q = i / 20, p = at(lerp(s0, s1, q)); put(PTS, i, p.x, p.y, 72 * (1 - 0.6 * w) * Math.max(0, Math.sin(Math.PI * q)) ** 0.7, q); }
    over.ribbon(K.THREAD, PTS, 21, 0.3, 1 - 0.6 * w, 0, 0, 0.05, 0); // a solid blood-red edge
    const half = 26 * (1 - 0.7 * w), al = 1 - 0.4 * w;
    for (let i = 0; i <= 20; i++) {
      const q = i / 20, f = Math.sin(Math.PI * (0.03 + 0.94 * q)) ** 0.55, p = at(lerp(s0, s1, q));
      put(PTS, i, p.x, p.y, half * (0.3 + 0.7 * f), q); put(WIDE, i, p.x, p.y, half * 3.2 * f, q);
      FADE[i * 2] = 1; FADE[i * 2 + 1] = sst(0.2, 0.75, f);
    }
    over.ribbon(K.THREAD, WIDE, 21, 0.4, 0.55 * al, 0.4, 0, 0.05, 0);
    over.ribbon(K.THREAD, PTS, 21, 1, al, 0.25, 0, 0.05, 0, FADE);
    over.ribbon(K.THREAD, PTS, 21, 1, 0.8 * al, 0.25, 0, 0.05, 0, FADE);
  }
  if (b < 90) spark(over, at(s1), 2.6, 1 - sst(50, 90, b));
  glow(over, v.x, v.y, 230, 1, share * Math.exp(-b * 0.02), 0.5);
  sparks(over, b - 10, v, lite ? 16 : 38, 9, dir, 0.7, 1900, 400);
}

/** Piece `j` of the card, `b` ms after the hit, from the card's middle. `dir`: the blow, as the card itself lies. */
export function piecePose(j: number, b: number, dir: number, out: PiecePose): boolean {
  const q = b - EXECUTE.whole, w = eOut(clamp(q / 480)), c = PIECES[j]!.c, k = (0.6 + 0.8 * R(j, 11)) * w;
  const ux = Math.cos(dir), uy = Math.sin(dir), cx = c.x / 239, cy = c.y / 285, along = cx * ux + cy * uy, across = cy * ux - cx * uy;
  const push = (along * 170 + 70 + 190 * (1 - Math.min(1, Math.abs(across) * 2.6))) * k, spread = across * 300 * k;
  out.x = c.x + ux * push - uy * spread; out.y = c.y + uy * push + ux * spread;
  out.r = (R(j, 3) - 0.5) * 3.6 * w; out.s = 1 - 0.35 * sst(0.4, 1, w); out.er = 0;
  out.flash = 0.95 * (1 - sst(20, 240, q)); out.a = 1 - sst(230, 480, q);
  return out.a > 0.01;
}
