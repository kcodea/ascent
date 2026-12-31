/**
 * A CARD FORMING OR BURNING AWAY, the light (R-FX-COALESCE-01): the page Mike built the eight moments on, number for number. The card's own
 * picture is the real card, uncovered by `formMask.ts`; everything lit on and round it is drawn here.
 *
 * All of it is a pure function of time, so it looks the same at any frame rate, and it goes into ONE draw however many cards form at once.
 * Lengths are BOX WIDTHS (`shapes.ts`) or, where the page counted px, 1/190 of one.
 */
import { type FireBuf, type Fuel, type Ramp, RAMP_STEP } from '../felFire/fireMesh';
import { TRIBE_FUEL } from '../tribeBuff/tribeMesh';
import type { Build, Part } from './formConfig';
import { ASPECT, EDGE_POINTS, EDGES, RAYS, rayAt, type Shape, SHAPES } from './shapes';

/** Page ms: how long a card takes to form and to burn. Every start and end below is a share of it. */
export const IN_MS = 320, OUT_MS = 340;
const len = (dir: 1 | -1): number => (dir > 0 ? IN_MS : OUT_MS);

const TAU = Math.PI * 2;
const cl = (x: number): number => (x < 0 ? 0 : x > 1 ? 1 : x);
const sst = (a: number, b: number, t: number): number => { const x = cl((t - a) / (b - a)); return x * x * (3 - 2 * x); };
const eo = (x: number, p = 3): number => 1 - (1 - cl(x)) ** p;
const mix = (a: number, b: number, u: number): number => a + (b - a) * u;
const R = (i: number, s: number): number => { const x = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return x - Math.floor(x); };

// ── the clock of each part ──────────────────────────────────────────────────
type Name = 'light' | 'glow' | 'line' | 'pulse' | 'sparks' | 'dust' | 'motes' | 'smoke';
/** One part ready to play: its tuners filled in, and when it starts and ends (`a`, `n` as designed, `e` as tuned), in shares of the length. */
interface Clock { amt: number; spd: number; at: number; size: number; reach: number; s0: number; a: number; n: number; e: number; fade: number }
export interface Plan {
  dir: 1 | -1; b: Build; T: number; /** The picture starts to come or go, and is done. */ w0: number; w1: number;
  /** The middle of the card is there last (the edges come first, or the middle leaves first). */ rim: boolean;
  /** Where the smoke and the pulse start. */ st: number; windy: number;
  clocks: Partial<Record<Name, Clock>>; settle: Clock;
  /** Real ms: all of it, and until the picture is all there or all gone. */ ms: number; artMs: number;
}
const NONE: Part = {};
function clock(p: Part, T: number, s0: number, from: number, to: number): Clock {
  const spd = p.spd ?? 1, at = (p.at ?? 0) / T, a = from + at, n = a + (to - from) / spd, timed = p.end !== undefined || p.fade !== undefined;
  const e = p.end === undefined ? n : Math.max(0.02, p.end / T);
  return { amt: p.amt ?? 1, spd, at, size: p.size ?? 1, reach: p.reach ?? 1, s0, a, n, e, fade: timed ? Math.max(0.004, (p.fade ?? 150) / T) : 0 };
}
const plans = new WeakMap<Build, Partial<Record<1 | -1, Plan>>>();
export function planForm(b: Build, dir: 1 | -1): Plan {
  let kept = plans.get(b);
  if (!kept) { kept = {}; plans.set(b, kept); }
  return (kept[dir] ??= makePlan(b, dir));
}
function makePlan(b: Build, dir: 1 | -1): Plan {
  const T = len(dir), w0 = b.art / T, w1 = (b.art + b.artMs) / T, into = dir > 0, st = into ? Math.max(0.3, w1 - 0.22) : Math.max(0.2, w0 + 0.35 * (w1 - w0));
  // Where each part begins and ends, as designed.
  const spans: Record<Name, [number, number, number]> = {
    light: [0, 0, into ? w1 + 0.16 : w1], glow: [0, 0, into ? w1 + 0.3 : w1 + 0.1], line: [0, 0, into ? w1 + 0.28 : Math.max(0.85, w1)], pulse: [st, st, st + 1.05],
    sparks: [w0, w0, into ? w1 : w1 + 0.22], dust: [0, 0, into ? 0.75 : 1.55], motes: [into ? 0.35 : 0.15, 0.3, 2.6], smoke: [st, st, st + 1.5],
  };
  const clocks: Plan['clocks'] = {}, settle = clock(b.settle, T, 0, 0, 1.3);
  let end = Math.max(w1 + 0.25, settle.n);
  for (const k of Object.keys(spans) as Name[]) { const p = b[k]; if (!p) continue; const c = clock(p, T, ...spans[k]); clocks[k] = c; end = Math.max(end, c.e); }
  const s = b.smoke ?? NONE;
  // On a card that leaves, what goes first is what an arriving card shows first.
  return { dir, b, T, w0, w1, rim: into ? b.way === 'in' : b.way === 'out', st, windy: Math.min(1, ((s.wind ?? 0) + (s.swirl ?? 0) + (s.wild ?? 0)) / 0.3), clocks, settle, ms: (end * T) / b.speed, artMs: (w1 * T) / b.speed };
}
/** A part's own time: it starts late, runs at its own speed, and slows after its peak when it was asked to last longer. */
const local = (c: Clock, u: number): number => { const p = c.a + 0.35 * (c.n - c.a), v = c.e > c.n && u > p ? p + ((u - p) * (c.n - p)) / (c.e - p) : u; return c.s0 + (v - c.s0 - c.at) * c.spd; };
const env = (c: Clock, u: number): number => (c.fade > 0 ? 1 - sst(c.e - c.fade, c.e, u) : 1);

// ── the card at one moment ──────────────────────────────────────────────────
export interface Pose { /** How far the burn has come: what is under it is not there. Below 0, all of it is; above 1.14, none. */ front: number; white: number; line: number; glow: number; pulse: number; pulseR: number; smoke: number; smokeT: number; /** The card's size. */ grow: number }
export const ALL = -0.2, NOTHING = 1.2;
export function poseAt(p: Plan, ms: number, o: Pose): Pose {
  const { dir, b, T, w0, w1, st, clocks: c } = p, t = ms * b.speed, u = t / T, W = w1 - w0;
  o.white = o.line = o.glow = o.pulse = o.pulseR = o.smoke = o.smokeT = 0; o.grow = 1;
  o.front = dir > 0 ? NOTHING : ALL;
  if (t < 0) return o;
  const m0 = local(p.settle, u), A = p.settle.amt;
  if (dir > 0) {
    o.front = u >= w1 + 0.04 ? ALL : 1.12 * (1 - sst(w0, w1, u)) - 0.02;
    const l = c.light!, m = cl(m0 / 0.85);
    o.white = Math.max(0.2 * (1 - sst(w0 + 0.4 * W, w1 + 0.08, u)), env(l, u) * Math.min(1.15, l.amt) * (1 - sst(w0 + 0.5 * W, w1 + 0.16, local(l, u))));
    if (c.line) { const e = local(c.line, u); o.line = e < 0 ? 0 : env(c.line, u) * c.line.amt * sst(0.12, 0.4, e) * (1 - sst(w1 - 0.1, w1 + 0.28, e)); }
    if (c.glow) { const g = local(c.glow, u); o.glow = env(c.glow, u) * c.glow.amt * 0.9 * sst(0, 0.22, g) * (1 - sst(w0 + 0.75 * W, w1 + 0.3, g)); }
    o.grow = 1 + A * (0.24 * (1 - m * m) - 0.035 * Math.sin(Math.PI * cl((m0 - 0.85) / 0.4)));
  } else {
    o.front = u <= w0 ? ALL : u >= w1 ? NOTHING : 1.14 * cl((u - w0) / W) ** 1.3;
    const l = c.light!, m = cl((m0 - Math.max(0, w0 - 0.1)) / Math.max(0.2, W + 0.1));
    o.white = env(l, u) * Math.min(1.15, l.amt) * sst(0, 0.4, local(l, u));
    if (c.line) { const e = local(c.line, u); o.line = e < 0 ? 0 : env(c.line, u) * c.line.amt * sst(0, 0.22, e) * (1 - sst(Math.max(0.4, w0 + 0.4 * W), Math.max(0.85, w1), e)); }
    if (c.glow) { const g = local(c.glow, u); o.glow = env(c.glow, u) * c.glow.amt * 0.9 * sst(0.05, 0.35, g) * (1 - sst(w0 + 0.4 * W, w1 + 0.1, g)); }
    o.grow = 1 + A * 0.2 * eo(m, 2);
  }
  if (c.smoke) { const v = local(c.smoke, u) - st; o.smoke = (1 - p.windy) * 0.8 * env(c.smoke, u) * c.smoke.amt * sst(0, 0.13, v) * (1 - sst(0.47, 1.5, v)); o.smokeT = cl(v / 1.45); }
  if (c.pulse) { const q = cl((local(c.pulse, u) - st) / 1.05); o.pulse = q > 0 && q < 1 ? 0.72 * env(c.pulse, u) * c.pulse.amt * (1 - q) ** 1.5 : 0; o.pulseR = Math.min(72, 58 * c.pulse.reach) * eo(q, 2.2); }
  return o;
}

// ── the burn's own shape, shared with `formMask.ts` ─────────────────────────
/** The kinds of burn the builds use: which way it runs and how big its teeth are. */
export interface Cut { rim: boolean; detail: number }
export const CUTS: readonly Cut[] = [{ rim: false, detail: 1.95 }, { rim: true, detail: 1.95 }];
/** Two patterns of each, so cards side by side do not burn alike. */
export const PATTERNS = 2;
export const cutOf = (p: Plan): number => Math.max(0, CUTS.findIndex((c) => c.rim === p.rim && c.detail === p.b.detail));
/** Its noise is read this many times across a box width, from this far into the picture. */
export const cutScale = (c: Cut): number => (248 * 0.04) / c.detail / 8;
export const cutFrom = (pattern: number): readonly [number, number] => [0.13 + pattern * 0.37, 0.29 + pattern * 0.61];
/** When the burn passes a place `r` box widths from the middle, with `n` the noise there (0..1): `front` is what has passed. */
export const cutAt = (rim: boolean, r: number, n: number): number => (rim ? 0.06 + r * 1.02 + (n - 0.5) * 0.225 : 1.02 - r * 1.05 + (n - 0.5) * 0.255);

// ── the shader ──────────────────────────────────────────────────────────────
const PAD = 0.42;
const f4 = (n: number): string => n.toFixed(4);
const g2 = (a: readonly number[]): string => `vec2(${a.map(f4).join(',')})`;
/** What a card's quad draws. */
const D = { LIT: 0, EDGE: 1, LINE: 2, GLOW: 3, PULSE: 4, SMOKE: 5 } as const;
const HEAD = /* glsl */ `
const vec4 RAY[${RAYS.length}] = vec4[](${RAYS.map((r) => `vec4(${r.map(f4).join(',')})`).join(',')});
float ray(int i, int s) { return RAY[(i + ${RAYS.length}) % ${RAYS.length}][s]; }
/** How far inside the card's edge, in 1/190ths of its box. */
float inside(vec2 q, int s) { float t = fract(atan(q.x, -q.y) / 6.28318 + 1.) * ${RAYS.length}., i = floor(t), u = t - i; int k = int(i); float a = ray(k, s), b = ray(k + 1, s), r = mix(a, b, u), m = (ray(k + 2, s) - ray(k - 1, s)) * ${f4(RAYS.length / (3 * TAU))} / r; return (r - length(q)) * 190. / sqrt(1. + m * m); }
float burn(vec2 q, int c, int v) { bool rim = c > 0; float sc = c == 0 ? ${f4(cutScale(CUTS[0]!))} : ${f4(cutScale(CUTS[1]!))}, n = texture(uNz, q * sc + (v == 0 ? ${g2(cutFrom(0))} : ${g2(cutFrom(1))})).r - .5, r = length(q);
  return rim ? .06 + r * 1.02 + n * .225 : 1.02 - r * 1.05 + n * .255; }
float soft8(vec2 g) { return .5 + (texture(uNz, g * .125).r - .5) * .8; }`;
/** kind 11: a card's light. p = the burn's front, what to draw and on what, and that thing's own dial; `heat` its second one.
 *  kind 18: a speck (p.x under .5) or a torn puff of smoke (p.y its turn of shape, p.z how far gone it is). */
const OWN = /* glsl */ `
  else if (k == 11) { int code = int(p.y + .5), m = code & 7, sh = (code >> 3) & 3, cut = (code >> 5) & 3, v = (code >> 7) & 1; bool leaves = code > 255;
    vec2 q = uv * vec2(${f4(0.5 + PAD)}, (sh == 0 ? ${f4(ASPECT.plate / 2)} : sh == 1 ? ${f4(ASPECT.whisper / 2)} : sh == 2 ? ${f4(ASPECT.oval / 2)} : ${f4(ASPECT.taunt / 2)}) + ${PAD});
    float D = inside(q, sh), F = p.x, f = burn(q, cut, v), keep = smoothstep(F - .012, F + .012, f), solid = smoothstep(-.6, .6, D), far = smoothstep(1., .9, max(abs(uv.x), abs(uv.y)));
    float there = F <= 0. ? 1. : smoothstep(F - .02, F + .16, f);
    if (m == 0) { a = keep * solid; c = ramp(.86); }
    else if (m == 1) { float e = exp(-abs(f - F) * 26.) * step(F, f + .05) * step(.001, F) * step(F, 1.2); a = clamp(e * 1.25 * p.z, 0., 1.) * keep * solid; c = ramp(.55 + .45 * e); }
    else if (m == 2) { float l = h * exp(-pow((D - 1.) / 1.7, 2.)) + h * .55 * exp(-abs(D) / 6.); a = clamp(l, 0., 1.) * far; c = ramp(.45 + .5 * l); }
    else if (m == 3) { a = there * h * exp(-max(0., -D) / (15. * p.z)) * step(D, 3.) * .62 * far * (1. - keep * solid); c = ramp(.42); }
    else if (m == 4) { a = h * exp(-pow((-D - p.z) / ((2.4 + p.z * .09) * F), 2.)) * step(D, 2.) * far; c = ramp(.62); }
    else { float t = p.z, o = -D, w = soft8(q * 5.7 + vec2(seed * .31, -t * 1.1)), band = smoothstep(-6., 4., o) * (1. - smoothstep(4. + 20. * t * h, 14. + 46. * t * h, o + w * 26. - 8.));
      a = clamp((leaves ? 1. - there : there) * band * smoothstep(.25 + .4 * t, .75 + .2 * t, w) * 1.1, 0., 1.) * far; c = ramp(.725); } }
  else if (k == 18) {
    if (p.x < .5) { float g = exp(-d * d * 5.) * smoothstep(1., .7, d), z = exp(-d * d * 26.); a = clamp(g * .75 + z, 0., 1.); c = ramp(.5 + .5 * clamp(z * 1.3 + h * .3, 0., 1.)); }
    else { vec2 q = uv; q.y += .28 * sin(q.x * 2.6 + p.y * 9.) * p.z; q.y *= 1.5 + .8 * p.z; float r = length(q), w = soft8(vec2(q.x * 1.5, q.y * 2.2) + p.y * 31.); a = smoothstep(1., .12, r) * smoothstep(.22 + .34 * p.z, .95, w + .42 * (1. - r)); c = ramp(.675 + .2 * w); } }`;

/** Three colours of the page, dark, middle and light, as the shader's five. */
const three = (a: string, b: string, c: string): Ramp => { const h = (x: string, y: string): string => `#${[1, 3, 5].map((i) => Math.round((parseInt(x.slice(i, i + 2), 16) + parseInt(y.slice(i, i + 2), 16)) / 2).toString(16).padStart(2, '0')).join('')}`; return [a, h(a, b), b, h(b, c), c]; };
export const FORM_BLUE = 0, FORM_GOLD = 1, FORM_WHISPER = 2;
/** Added to a tribe's own set (`setOf`): a minion's light is its tribe's. */
export const FORM_TRIBE = 3;
export const FORM_FUEL: Fuel = {
  ramp: three('#1f7fd6', '#7fd0ff', '#eaf8ff'), dark: 'vec3(0.)', head: HEAD, own: OWN, holes: 6,
  ramps: [three('#1f7fd6', '#7fd0ff', '#eaf8ff'), three('#a9700f', '#f1cb5e', '#fff6d5'), three('#6a48f0', '#8fd0ff', '#efeaff'), ...TRIBE_FUEL.ramps!],
};
/** The most pictures all the cards together may hold: ten at once peak near 2,700. */
export const FORM_MAX = 3600;

// ── drawing one card ────────────────────────────────────────────────────────
/** Where a card is (its box's middle and width, in any px), its lean, and what it is. */
export interface Spot { x: number; y: number; w: number; tilt: number; shape: Shape; set: number; seed: number; pattern: number }
const P: Pose = { front: 0, white: 0, line: 0, glow: 0, pulse: 0, pulseR: 0, smoke: 0, smokeT: 0, grow: 1 };

/** Draw card `s` at `ms` real ms into its plan. `much`: a share of the specks and puffs, less than 1 on a phone or with many cards.
 *  `seen`: a share of the light that lies ON the card, which goes when the card does. What has come off it (smoke, sparks, dust, motes) stays. */
export function drawForm(f: FireBuf, p: Plan, s: Spot, ms: number, much = 1, seen = 1): void {
  if (ms < 0) return;
  const o = poseAt(p, ms, P), sh = SHAPES.indexOf(s.shape), u = (ms * p.b.speed) / p.T, seed = s.set * RAMP_STEP + s.seed * 60, code = (sh << 3) | (cutOf(p) << 5) | (s.pattern << 7) | (p.dir < 0 ? 256 : 0);
  // What lies on the card is the card's own size. What is round it and what comes off it can come off a smaller one (`Build.body`).
  const w = s.w * (p.b.body ?? 1), hx = (0.5 + PAD) * o.grow, hy = (ASPECT[s.shape] / 2 + PAD) * o.grow;
  const quad = (what: number, heat: number, a: number, add: number, dial = 0, front = o.front, wide = s.w, on = seen): void => { if (on > 0) f.q(11, s.x, s.y, hx * wide, hy * wide, s.tilt, heat, a * on, add, seed, front, code | what, dial); };
  if (o.glow > 0) quad(D.GLOW, o.glow, 1, 0.28, p.clocks.glow!.size, o.front, w);
  if (o.smoke > 0) quad(D.SMOKE, p.clocks.smoke!.reach, o.smoke, 0.2, o.smokeT, o.front, w, 1);
  puffs(f, p, s, w, u, seed, much);
  if (o.white > 0 && o.front < NOTHING) quad(D.LIT, 0, 0.86 * o.white, 0);
  if (o.front > 0 && o.front < NOTHING) quad(D.EDGE, 0, 1, 0, p.b.edge);
  if (o.line > 0) quad(D.LINE, o.line, 1, 0);
  if (o.pulse > 0) quad(D.PULSE, o.pulse, 1, 0.15, o.pulseR, p.clocks.pulse!.size, w);
  specks(f, p, s, w, u, sh, seed, much);
}

/**
 * What never changes while one card plays, worked out once and kept with its spot: the numbers its specks were dealt, and the way each knot of
 * its windy smoke goes. Doing it over on every frame was most of what a forming card cost.
 */
interface Kept { deals: Float64Array[]; ways: Ways | null }
const kept = new WeakMap<Spot, Kept>();
const keep = (s: Spot): Kept => { let k = kept.get(s); if (!k) { k = { deals: [], ways: null }; kept.set(s, k); } return k; };
/** `R(i, sd + of)` for the first `n`. */
function deal(k: Kept, sd: number, of: number, n: number): Float64Array {
  const had = k.deals[of];
  if (had && had.length >= n) return had;
  const out = new Float64Array(n);
  for (let i = 0; i < n; i++) out[i] = R(i, sd + of);
  return (k.deals[of] = out);
}

/** The specks, page for page: sparks off the burning edge, dust off the whole of it, and slow motes that hang a while after. */
function specks(f: FireBuf, p: Plan, s: Spot, wide: number, u: number, sh: number, seed: number, much: number): void {
  const { dir, w0, w1, T, clocks: c } = p, k = s.w / 190, sd = s.seed * 7, K = keep(s), E = EDGES[sh]!, C = Math.cos(s.tilt), S = Math.sin(s.tilt), into = dir > 0;
  const size = (x: number, z: number): number => (1.3 + 3.1 * x * x) * z * 2.3 * k;
  const put = (x: number, y: number, r: number, a: number, heat: number): void => { if (a > 0.01) f.q(18, s.x + (x * C - y * S) * wide, s.y + (x * S + y * C) * wide, r, r, 0, heat, a, 0.45, seed, 0); };
  if (c.sparks && u < c.sparks.e + 0.1) {
    const z = c.sparks, ev = env(z, u), bu = (local({ ...z, spd: 1, at: 0 }, u) - w0 - z.at) / (w1 - w0), far = (28 / 190) * z.reach;
    const n = Math.round(88 * z.amt * much), d1 = deal(K, sd, 1, n), d2 = deal(K, sd, 2, n), d3 = deal(K, sd, 3, n), d4 = deal(K, sd, 4, n), dt = deal(K, sd, 15, n);
    for (let i = 0; i < n; i++) {
      const r1 = d1[i]!, r2 = d2[i]!, r3 = d3[i]!, turn = dt[i]!, out = rayAt(sh, turn) * 0.97 * Math.sqrt(r1), an = turn * TAU, x = Math.sin(an) * out, y = -Math.cos(an) * out;
      const first = p.rim ? cl(1 - out * 1.05) : cl(out * 1.05), w = into ? 0.72 * first : 0.8 * (1 - first), q = ((bu - w + (into ? 0.22 / z.spd : 0)) / (0.38 + 0.3 * r2)) * z.spd;
      if (q <= 0 || q >= 1) continue;
      const e = into ? 1 - eo(q, 2) : eo(q, 2), a = r3 * TAU;
      put(x + Math.cos(a) * far * e + (Math.sin(q * 5 + r1 * 9) * 4) / 190, y + Math.sin(a) * far * e, size(d4[i]!, z.size), sst(0, 0.2, q) * (1 - sst(0.45, 1, q)) * ev, r3);
    }
  }
  if (c.dust && u < c.dust.e + 0.6) {
    const z = c.dust, ev = env(z, u), v = local(z, u);
    const n = Math.round(110 * z.amt * much), d1 = deal(K, sd, 6, n), d2 = deal(K, sd, 7, n), d3 = deal(K, sd, 8, n), d4 = deal(K, sd, 5, n);
    for (let i = 0; i < n; i++) {
      const r1 = d1[i]!, r2 = d2[i]!, r3 = d3[i]!, r4 = d4[i]!, at = (Math.floor(((i + r1) / n) * EDGE_POINTS) % EDGE_POINTS) * 2, x = E[at]!, y = E[at + 1]!, m = Math.hypot(x, y) || 1;
      const far = (into ? 0.28 + 0.5 * r2 : 0.12 + 0.42 * r2) * z.reach, side = (r3 - 0.5) * 0.5 * z.reach;
      let e: number, w: number, a: number, r = size(r4, z.size);
      if (into) { const q = (v - r4 * 0.1) / 0.5; if (q <= 0 || q > 1.25) continue; const g = cl(q); e = Math.sqrt(1 - g); w = Math.sin(g * Math.PI) * side; a = q <= 1 ? sst(0, 0.45, q) : 1 - sst(1, 1.25, q); }
      else { const q = (v - 0.1 - r4 * 0.14) / (0.55 + 0.75 * r2); if (q <= 0 || q >= 1) continue; e = eo(q, 2.4); w = Math.sin(q * Math.PI) * side * 0.5; a = sst(0, 0.12, q) * (1 - sst(0.35, 1, q)); r *= 1 - 0.4 * q; }
      put(x + (x / m) * far * e - (y / m) * w, y + (y / m) * far * e + (x / m) * w, r, a * ev, r3);
    }
  }
  if (c.motes) {
    const z = c.motes, ev = env(z, u), v = local(z, u), s0 = z.s0;
    const n = Math.round(33 * z.amt * much), d1 = deal(K, sd, 11, n), d2 = deal(K, sd, 12, n), d3 = deal(K, sd, 13, n), d4 = deal(K, sd, 14, n);
    for (let i = 0; i < n; i++) {
      const r1 = d1[i]!, r2 = d2[i]!, r3 = d3[i]!, q = (v - s0 - 0.5 * r1) / (1 + 0.8 * r2);
      if (q <= 0 || q >= 1) continue;
      const at = (Math.floor(d4[i]! * EDGE_POINTS) % EDGE_POINTS) * 2, x = E[at]!, y = E[at + 1]!, m = Math.hypot(x, y) || 1, far = (0.04 + 0.2 * r3) * z.reach * (0.35 + 0.65 * q);
      put(x + (x / m) * far + (Math.sin(q * 4 + r1 * 6) * 9) / 190, y + (y / m) * far + (Math.cos(q * 3.4 + r2 * 6) * 9) / 190, size(0.35 + 0.4 * r2, z.size), 0.85 * sst(0, 0.25, q) * (1 - sst(0.55, 1, q)) * (0.75 + 0.25 * Math.sin(q * (T / 320) * 26 + r1 * 9)) * ev, r3);
    }
  }
}

/** The air: slow eddies that only turn, so whatever rides them curls. */
const AIR = [[0.021, 0.013, 1.9, 1], [-0.014, 0.025, -2.6, 0.85], [0.041, -0.033, 3.7, 0.5], [0.03, 0.05, -4.6, 0.42]] as const;
const AIR_LEN = AIR.map(([x, y]) => Math.hypot(x, y));
const KNOTS = 11;
/** A knot's way is walked in this many steps from its birth to its end, each one as the smoke first gets there. */
const STEPS = 16;
interface Ways {
  threads: number;
  /** Five for each knot: when it is born, how long it lives, how strong it is, its lot, its turn of shape. */ of: Float32Array;
  /** Four for each step of each: where it is and how it is going, 1/190ths of a box. */ at: Float32Array;
  /** The last step walked. */ upto: Uint8Array;
}
/** Where every knot starts, and when. */
function setOut(p: Plan, s: Spot, threads: number): Ways {
  const { dir, w0, w1, st } = p, b = p.b.smoke!, into = dir > 0, sd = s.seed * 7, sh = SHAPES.indexOf(s.shape), E = EDGES[sh]!, N = threads * KNOTS;
  const blow = Math.min(1, (b.wind ?? 0) / 1.2), jit = mix(44, 14, blow), of = new Float32Array(N * 5), at = new Float32Array(N * (STEPS + 1) * 4);
  for (let i = 0; i < N; i++) {
    const g = i % threads, e0 = (i / threads) | 0, r1 = R(g, sd + 31), r2 = R(g, sd + 32), r3 = 0.65 * R(g, sd + 33) + 0.35 * R(i, sd + 36), r4 = R(i, sd + 34), rim = into || g % 5 < 3;
    let px: number, py: number;
    if (rim) { const n = (Math.floor(((g + r1) / threads) * EDGE_POINTS) % EDGE_POINTS) * 2; px = E[n]!; py = E[n + 1]!; }
    else { const an = r1 * TAU, r = rayAt(sh, r1) * Math.sqrt(r2); px = Math.sin(an) * r; py = -Math.cos(an) * r; }
    const out = Math.hypot(px, py), w = p.rim ? cl(1 - out * 1.05) : cl(out * 1.05), o = i * 5, a = i * (STEPS + 1) * 4;
    of[o] = e0 * 0.034 + (into ? st - 0.22 + 0.3 * w + 0.14 * r2 : w0 + (w1 - w0) * (1 - w) * 0.85 + 0.1 * r2);
    of[o + 1] = 0.62 + 0.5 * r3;
    of[o + 2] = (rim ? 0.8 : 0.55) * (1 - (0.45 * e0) / KNOTS) * mix(0.42, 1, blow);
    of[o + 3] = r4;
    of[o + 4] = r1 * 7 + r4 * 0.8;
    at[a] = px * 190 + (r4 - 0.5) * jit; at[a + 1] = py * 190 + (R(i, sd + 35) - 0.5) * jit;
  }
  return { threads, of, at, upto: new Uint8Array(N) };
}
/** Walk knot `i` on to step `to`. */
function walk(k: Ways, i: number, to: number, b: Part, sd: number, reach: number): void {
  const { of, at } = k, wind = b.wind ?? 0, sw = b.swirl ?? 0, wild = b.wild ?? 0, A = ((b.dir ?? 20) * Math.PI) / 180, wx = Math.cos(A), wy = -Math.sin(A);
  const lean = wild * 0.5 * (R(3, sd) - 0.5), gx = wx * Math.cos(lean) - wy * Math.sin(lean), gy = wx * Math.sin(lean) + wy * Math.cos(lean);
  const a = i * (STEPS + 1) * 4, born = of[i * 5]!, dt = of[i * 5 + 1]! / STEPS, push = 1 + wild * 1.1 * (R(i % k.threads, sd + 32) - 0.45), m = Math.hypot(at[a]!, at[a + 1]!) || 1, ox = at[a]! / m, oy = at[a + 1]! / m;
  for (let j = k.upto[i]!; j < to; j++) {
    const o = a + j * 4, x = at[o]!, y = at[o + 1]!, t = (j + 0.5) * dt, up = Math.min(1, 0.25 + t * 1.6), qx = x - gx * wind * 90 * t, qy = y - gy * wind * 90 * t, e = (sw * 62 + wild * 26) * up;
    let ex = 0, ey = 0;
    for (let l = 0; l < 4; l++) { const [kx, ky, kt, km] = AIR[l]!, c = (Math.cos(kx * qx + ky * qy + kt * (t + born * 0.4) + sd * (l + 1) * 1.7) * km) / AIR_LEN[l]!; ex += ky * c; ey -= kx * c; }
    const vx = gx * wind * 175 * push * up + ex * e + ox * 16 * reach, vy = gy * wind * 175 * push * up + ey * e + oy * 16 * reach - 14 * t;
    at[o + 4] = x + vx * dt; at[o + 5] = y + vy * dt; at[o + 6] = vx; at[o + 7] = vy;
    if (j === 0) { at[o + 2] = vx; at[o + 3] = vy; }
  }
  k.upto[i] = to;
}
/** The part of the smoke the wind has: threads of soft torn puffs that come off where the card burns and draw out into long curls. */
function puffs(f: FireBuf, p: Plan, s: Spot, across: number, u: number, seed: number, much: number): void {
  const z = p.clocks.smoke, b = p.b.smoke;
  if (!z || !b || p.windy <= 0) return;
  const v = local(z, u), full = p.windy * env(z, u) * z.amt;
  if (full <= 0.008) return;
  const mine = keep(s), threads = Math.max(4, Math.round(17 * much)), ways = mine.ways?.threads === threads ? mine.ways : (mine.ways = setOut(p, s, threads));
  const { of, at } = ways, sd = s.seed * 7, sc = across / 190, tc = Math.cos(s.tilt), ts = Math.sin(s.tilt), wide = (0.7 + 0.3 * z.reach) * sc;
  for (let i = 0, n = threads * KNOTS; i < n; i++) {
    const o = i * 5, q = (v - of[o]!) / of[o + 1]!;
    if (q <= 0 || q >= 1) continue;
    const a = full * of[o + 2]! * sst(0, 0.14, q) * (1 - q ** 1.7);
    if (a <= 0.008) continue;
    const far = q * STEPS, j = Math.floor(far), w = far - j, c = (i * (STEPS + 1) + j) * 4;
    if (ways.upto[i]! <= j) walk(ways, i, j + 1, b, sd, z.reach);
    const X = mix(at[c]!, at[c + 4]!, w) * sc, Y = mix(at[c + 1]!, at[c + 5]!, w) * sc, r4 = of[o + 3]!, r = (12 + 21 * eo(q, 1.6) + 10 * r4) * wide;
    f.q(18, s.x + X * tc - Y * ts, s.y + X * ts + Y * tc, r, r, s.tilt + Math.atan2(mix(at[c + 3]!, at[c + 7]!, w), mix(at[c + 2]!, at[c + 6]!, w)), 0, Math.min(1, a), 0.2, seed, 1, of[o + 4]!, 0.25 + 0.75 * q);
  }
}
