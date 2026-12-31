/**
 * THREE BECOME ONE, the picture (R-FX-TRIPLE-BRAID-01): Mike's build "Ribbon and vapor", locked 2026-12-30. Each copy turns pale and
 * shrinks into a light. The lights wrap round each other once on the way to the hand, a ribbon of light and a little of the Rise vapor
 * behind each, and the Gilded card lights up where they meet.
 *
 * Every number is his page's own (its `Copy my build`), in the page's ms, played at `braidPace()` (`braidConfig.ts`). The unit is a px of a 1920 x 1080
 * table. Nothing here knows about the game: the picture is a pure function of time, so it looks the same at any frame rate.
 */
import { type FireBuf, type Fuel, R } from '../felFire/fireMesh';
import { braidConfig } from './braidConfig';

/** Page ms per real ms. */
export const braidPace = (): number => braidConfig().speed / 100;
export const BRAID = {
  /** Page ms on the road, and how long a copy takes to turn. */
  road: 960, turn: 120,
  bow: -90, turns: 0.9 * 1.25, across: 64 * 2.05, along: 22 * 2.05, arc: 0.8,
  mote: 1.15 * 0.94 * 1.4, bright: 0.7,
  vapor: 0.2 * 0.85, ribbon: 1.1, long: 1.05, curl: 0.1,
  shed: 0.35, shedReach: 1.95, charge: 0.75, glow: 2,
  pulse: 0.55, pulseReach: 2.5, sparks: 34 * 2.7, sparkReach: 1.4,
} as const;

/** A copy (or the Gilded card): the middle of its shape, whether it is a hand card, its turn, and its size against the table's own. */
export interface Place { x: number; y: number; hand: boolean; tilt?: number; s?: number; /** Nobody saw this copy (an effect made it): it is a light from the start, never an empty outline. */ bare?: boolean }
export interface Plan { n: number; /** When each copy turns. */ a: number[]; gild: number; out: number; end: number }
/** Page ms. `n` copies. */
export function planBraid(n: number): Plan {
  const gap = braidConfig().gap * 0.8, a = Array.from({ length: n }, (_, i) => 40 + i * gap), gild = a[n - 1]! + 60 + BRAID.road;
  return { n, a, gild, out: gild + 260, end: gild + 880 };
}
/** Real ms at 1x: each copy leaving, all of them gone, the card turning gold, and the last of it. */
export function braidTimes(n: number): { leave: number[]; gone: number; gild: number; end: number } {
  const p = planBraid(n), k = braidPace();
  return { leave: p.a.map((a) => a / k), gone: (p.a[n - 1]! + BRAID.turn) / k, gild: p.gild / k, end: p.end / k };
}

const TAU = Math.PI * 2;
const cl = (x: number): number => (x < 0 ? 0 : x > 1 ? 1 : x);
const sst = (a: number, b: number, t: number): number => { const x = cl((t - a) / (b - a)); return x * x * (3 - 2 * x); };
const eo = (x: number, p: number): number => 1 - (1 - cl(x)) ** p;
const mix = (a: number, b: number, u: number): number => a + (b - a) * u;

/** How a copy looks at `t`: size, how solid, how pale, how much it glows. */
export function copyLook(p: Plan, i: number, t: number, o: { s: number; a: number; hot: number; glow: number }): typeof o {
  const at = p.a[i]!, u = cl((t - at) / BRAID.turn), near = sst(at - 160, at, t);
  o.s = u >= 1 ? 0 : (1 - 0.5 * u ** 2.2 + 0.03 * near) * (1 + (16 * near) / 900);
  o.a = 1 - sst(0.62, 1, u); o.hot = sst(0, 0.5, u);
  o.glow = t > at - 160 ? Math.min(1, BRAID.glow * Math.max(near * 0.8, 1 - u * 0.4)) : 0;
  return o;
}

export interface Pos { x: number; y: number; s: number }
/** The road the lights take together: from between the copies to the card. */
interface Road { sx: number; sy: number; nx: number; ny: number }
function roadOf(P: readonly Place[], Z: Place, o: Road): Road {
  let x = 0, y = 0;
  for (const p of P) { x += p.x / P.length; y += p.y / P.length; }
  o.sx = mix(x, Z.x, 0.15); o.sy = mix(y, Z.y, 0.1);
  const l = Math.hypot(Z.x - o.sx, Z.y - o.sy) || 1;
  o.nx = -(Z.y - o.sy) / l; o.ny = (Z.x - o.sx) / l;
  return o;
}
/** Where light `i` is at `t`. False when it is not there. */
function posAt(pl: Plan, P: readonly Place[], Z: Place, r: Road, i: number, t: number, o: Pos): boolean {
  const at = pl.a[i]!;
  if (t < at + 50 || t > pl.out) return false;
  const v = cl((t - 80) / (pl.gild - 80)), w = v * v * (3 - 2 * v), close = 1 - sst(0.7, 1, v), y = Math.sin(Math.PI * w) * BRAID.bow;
  const fi = 0.6 + (i * TAU) / pl.n + TAU * BRAID.turns * v, A = BRAID.across * close * Math.sin(fi), B = BRAID.along * close * Math.cos(fi);
  const qx = mix(r.sx, Z.x, w) + r.nx * (y + A) + r.ny * B, qy = mix(r.sy, Z.y, w) + r.ny * (y + A) - r.nx * B;
  // Off its card and onto the road, on a path that bows toward the top of the table.
  const p = P[i]!, u = sst(at + 40, at + 40 + 384, t), k = 1 - u;
  const mx = (p.x + qx) / 2, my = (p.y + qy) / 2 - Math.max(46, Math.hypot(qx - p.x, qy - p.y) * 0.34) * BRAID.arc * 0.22 * 2;
  o.x = k * k * p.x + 2 * k * u * mx + u * u * qx; o.y = k * k * p.y + 2 * k * u * my + u * u * qy;
  o.s = mix(1, 1 + 0.2 * Math.cos(fi), u);
  return true;
}
/** For the tests and the tools: where light `i` of `P` is on its way to `Z`. */
export function lightAt(P: readonly Place[], Z: Place, i: number, t: number): Pos | null {
  const o = { x: 0, y: 0, s: 1 };
  return posAt(planBraid(P.length), P, Z, roadOf(P, Z, { sx: 0, sy: 0, nx: 0, ny: 0 }), i, t, o) ? o : null;
}

const PIC = 11, RIB = 19;
/** What the one picture kind draws. */
const S = { SPOT: 0, CORE: 1, STREAK: 2, PUFF: 3, SHAPE: 4, HALO: 5 } as const;
/** Half the picture a card's shape is drawn in: room for its glow. The shapes themselves are in `SHAPE_GLSL`. */
export const OVAL_BOX = [160, 180] as const, PLATE_BOX = [196, 256] as const;
/** Half a card's shape: what the sparks leave from. */
const HALF = { oval: [86, 107], plate: [110, 170] } as const;

const HEAD = /* glsl */ `
vec3 G3(vec3 a, vec3 b, float t) { return mix(a, b, clamp(t, 0., 1.)); }
float oval(vec2 q, vec2 r) { float k = length(q / r); return k < .001 ? -r.x : (k - 1.) * k * 1. / length(q / (r * r)) ; }
float card(vec2 q, float hand) {
  if (hand < .5) return min(oval(q, vec2(74., 93.)), length(vec2(abs(q.x) - 58., q.y - 66.)) - 22.);
  vec2 b = abs(q - vec2(0., 14.)) - vec2(101., 147.);
  return min(length(max(b, 0.)) + min(max(b.x, b.y), 0.) - 9., oval(q - vec2(0., -66.), vec2(78., 106.)));
}`;
/** The page's own soft lights, colour for colour. `p.x` picks the picture; a card's shape has `p.y`: a hand card or an oval. */
const OWN = /* glsl */ `
  else if (k == 11) { int m = int(p.x + .5);
    if (m == 0) { a = d < .28 ? mix(1., .95, d / .28) : d < .6 ? mix(.95, .42, (d - .28) / .32) : mix(.42, 0., min((d - .6) / .4, 1.));
      c = d < .28 ? G3(vec3(1., .98, .894), vec3(1., .867, .51), d / .28) : d < .6 ? G3(vec3(1., .867, .51), vec3(.941, .667, .157), (d - .28) / .32) : G3(vec3(.941, .667, .157), vec3(.784, .47, .04), (d - .6) / .4); }
    else if (m == 1) { a = d < .35 ? 1. : d < .7 ? mix(1., .55, (d - .35) / .35) : mix(.55, 0., min((d - .7) / .3, 1.));
      c = d < .35 ? G3(vec3(1.), vec3(1., .988, .933), d / .35) : d < .7 ? G3(vec3(1., .988, .933), vec3(1., .91, .627), (d - .35) / .35) : G3(vec3(1., .91, .627), vec3(1., .804, .353), (d - .7) / .3); }
    else if (m == 2) { a = smoothstep(1., .55, abs(uv.y)) * smoothstep(1., .8, abs(uv.x)); c = vec3(1., .941, .741); }
    else if (m == 3) { float n = N(uv * .17 + s).r * .62 + N(uv * .40 + s * 1.7).g * .38, z = (1. - d) * 1.1 + (n - .5) * 1.9 - p.y * .9; a = smoothstep(.02, .95, z) * smoothstep(1., .55, d); c = mix(vec3(1., .816, .463), vec3(1., .98, .886), clamp(.35 + .5 * z, 0., 1.)); }
    else { float e = card(uv * (p.y > .5 ? vec2(${PLATE_BOX.map((v) => `${v}.`).join(',')}) : vec2(${OVAL_BOX.map((v) => `${v}.`).join(',')})), p.y);
      if (m == 4) { a = smoothstep(1.5, -1.5, e); c = vec3(1., .965, .835); }
      else { vec3 o = 1. / (1. + exp(max(e, 0.) * vec3(.074, .155, .425))); a = (1. - (1. - o.x) * (1. - o.y) * (1. - o.z)) * smoothstep(-4., 1.5, e) * smoothstep(1., .9, max(abs(uv.x), abs(uv.y))); c = vec3(1., .773, .239); } }
    c = mix(c, vec3(1., .965, .855), .0425); }
  else if (k == 19) { float y = abs(uv.y), w = max(fwidth(uv.y), .02); vec4 q = p.y < .5 ? vec4(1., .6667, .3704, .0963) : vec4(1., .5, 0., 0.), al = (p.y < .5 ? vec4(.15, .22, .3, .8) : vec4(.16, .2, 0., 0.)) * ${BRAID.ribbon.toFixed(2)}, on = smoothstep(q + w, q - w, vec4(y)) * al; on.x *= smoothstep(1., .82, y);
    vec3 z = p.y < .5 ? vec3(1., .776, .302) : vec3(1., .875, .596), o = z * on.x; a = on.x;
    z = p.y < .5 ? vec3(1., .859, .549) : vec3(1., .933, .749); o = mix(o, z, on.y); a = a + (1. - a) * on.y;
    o = mix(o, vec3(1., .929, .745), on.z); a = a + (1. - a) * on.z; o = mix(o, vec3(1., .984, .933), on.w); a = a + (1. - a) * on.w;
    c = o / max(a, .001); }`;
export const BRAID_FUEL: Fuel = { ramp: ['#5e2703', '#c4700a', '#f1aa28', '#ffdd82', '#fffae4'], dark: 'vec3(.05, .025, .03)', head: HEAD, own: OWN };
/** The most one triple may hold (it peaks near 700). */
export const BRAID_MAX = 1000;

const A: Pos = { x: 0, y: 0, s: 1 }, B: Pos = { x: 0, y: 0, s: 1 }, ROAD: Road = { sx: 0, sy: 0, nx: 0, ny: 0 };
const LOOK = { s: 1, a: 1, hot: 0, glow: 0 };
const POINTS = 34, SPINE = new Float32Array(POINTS * 2), STRIP = new Float32Array(POINTS * 4);

const pic = (f: FireBuf, m: number, x: number, y: number, w: number, h: number, rot: number, a: number, seed = 0, y1 = 0): void => { f.q(PIC, x, y, w, h, rot, 0, Math.min(1, a), 0, seed, m, y1); };
function shape(f: FireBuf, m: number, p: Place, s: number, a: number): void {
  const b = p.hand ? PLATE_BOX : OVAL_BOX, k = s * (p.s ?? 1);
  pic(f, m, p.x, p.y, b[0] * k, b[1] * k, p.tilt ?? 0, a, 0, p.hand ? 1 : 0);
}

/** The Rise vapor, in gold: puffs left behind where the light was, that spread, thin and are gone. */
function vapor(f: FireBuf, pl: Plan, P: readonly Place[], Z: Place, i: number, t: number, step: number): void {
  const dt = 11 * step, life = 900 * BRAID.long, w = BRAID.mote;
  for (let id = Math.ceil(Math.max(0, t - life * 1.3) / dt); id * dt <= t; id++) {
    const T = id * dt, p = (t - T) / (life * (0.55 + 0.75 * R(id, i + 51)));
    if (p >= 1 || !posAt(pl, P, Z, ROAD, i, T, A) || !posAt(pl, P, Z, ROAD, i, T - 8, B)) continue;
    const dx = A.x - B.x, dy = A.y - B.y, an = Math.atan2(dy, dx);
    const al = BRAID.vapor * 0.8 * step * mix(0.25, 1, cl(Math.hypot(dx, dy) / 2.5)) * (0.2 + 0.6 * R(id, i + 54) * (0.35 + 1.1 * R(id >> 3, i + 55))) * sst(0, 0.06, p + 0.02) * (1 - p) ** 1.3;
    if (al < 0.012) continue;
    const sp = eo(p, 3), o = (R(id, i + 52) - 0.5) * 2 * (6 + 13 * sp * BRAID.curl), z = 11 * w * (1.1 + R(id, i + 53)) * (0.75 + sp);
    pic(f, S.PUFF, A.x - Math.sin(an) * o + Math.sin(p * 4 + id * 0.3) * 5 * BRAID.curl * p, A.y + Math.cos(an) * o - 16 * p, z * (2.3 - 0.4 * p), z * (0.78 + 0.5 * p), an + (R(id, i + 56) - 0.5) * (0.5 + 1.2 * p), al, R(id, i + 57), p);
  }
}
/** The ribbon of light: a soft body with a bright thread in it, and a thin strand on either side. */
function ribbon(f: FireBuf, pl: Plan, P: readonly Place[], Z: Place, i: number, t: number): void {
  const st = 13 * BRAID.long * 0.9, w = BRAID.mote, c = BRAID.curl;
  let n = 0;
  while (n < POINTS && posAt(pl, P, Z, ROAD, i, t - n * st, A)) { SPINE[n * 2] = A.x; SPINE[n * 2 + 1] = A.y; n++; }
  if (n < 4) return;
  for (let q = 0; q < 3; q++) {
    const side = q === 0 ? 0 : (q === 1 ? -9 : 9) * c, W = q ? 14 : 27;
    for (let j = 0; j < n; j++) {
      const a = Math.max(0, j - 1) * 2, b = Math.min(n - 1, j + 1) * 2, dx = SPINE[a]! - SPINE[b]!, dy = SPINE[a + 1]! - SPINE[b + 1]!, l = Math.hypot(dx, dy) || 1, k = j / (n - 1);
      const o = side * Math.sin(Math.PI * k) + 6 * c * Math.sin(k * 7 + t * 0.006 + q * 2 + i) * k;
      STRIP[j * 4] = SPINE[j * 2]! - (dy / l) * o; STRIP[j * 4 + 1] = SPINE[j * 2 + 1]! + (dx / l) * o - 10 * k * k;
      STRIP[j * 4 + 2] = W * w * Math.min(1, (j + 1) / 4) * (1 - k) ** 0.8; STRIP[j * 4 + 3] = k;
    }
    f.ribbon(RIB, STRIP, n, 0, 1, 0, 0, q ? 1 : 0, 0);
  }
}
/** The whole of it at `t` (page ms), back to front. `seen`: less than 1 while it is called off. `lite`: half the vapor (a phone). */
export function drawBraid(f: FireBuf, pl: Plan, P: readonly Place[], Z: Place, t: number, seen = 1, lite = false): void {
  roadOf(P, Z, ROAD);
  const n = pl.n, fr = BRAID.mote, half = Z.hand ? HALF.plate : HALF.oval, zs = Z.s ?? 1, hw = half[0] * zs, hh = half[1] * zs;
  // The copies light up, turn pale and shrink.
  for (let i = 0; i < n; i++) {
    copyLook(pl, i, t, LOOK);
    if (LOOK.s <= 0 || P[i]!.bare) continue;
    shape(f, S.HALO, P[i]!, LOOK.s, LOOK.glow * LOOK.a * seen); shape(f, S.SHAPE, P[i]!, LOOK.s, LOOK.hot * LOOK.a * seen);
  }
  // Streaks pulled into the empty place just before it lights.
  const m = Math.round(20 * BRAID.charge);
  for (let i = 0; i < m; i++) {
    const u = (t - pl.gild + 250 - 90 * R(i, 41)) / 170;
    if (u <= 0 || u >= 1) continue;
    const an = ((i + R(i, 42)) / m) * TAU, far = (1 - u ** 1.6) * (60 + 70 * R(i, 43)), len = 14 + 26 * u, cx = Math.cos(an), cy = Math.sin(an);
    pic(f, S.STREAK, Z.x + cx * (hw * 0.84 + far + len / 2), Z.y + cy * (hh * 0.84 + far + len / 2), len / 2 + 1, 1.7, an, 0.9 * sst(0, 0.3, u) * (1 - sst(0.8, 1, u)) * seen);
  }
  pic(f, S.SPOT, Z.x, Z.y, hw * 1.5, hw * 1.5, 0, 0.55 * BRAID.charge * sst(pl.gild - 230, pl.gild, t) * (1 - sst(pl.gild, pl.gild + 90, t)) * seen);
  for (let i = 0; i < n; i++) vapor(f, pl, P, Z, i, t, lite ? 2 : 1);
  if (seen >= 1) for (let i = 0; i < n; i++) ribbon(f, pl, P, Z, i, t);
  // Specks thrown off each light, each from where it was.
  const every = 11 / BRAID.shed;
  for (let i = 0; i < n; i++) for (let b = Math.floor(t / every), e = b - Math.ceil(420 / every); b > e; b--) {
    const q = (t - b * every) / (240 + 180 * R(b, i + 31));
    if (q >= 1 || !posAt(pl, P, Z, ROAD, i, b * every, A)) continue;
    const an = R(b, i + 32) * TAU, far = (14 + 46 * R(b, i + 33)) * BRAID.shedReach * eo(q, 2), r = (3 + 4.5 * R(b, i + 34)) * (1 - 0.6 * q);
    pic(f, S.SPOT, A.x + Math.cos(an) * far, A.y + Math.sin(an) * far - 12 * q, r, r, 0, (1 - q * q) * seen);
  }
  const gone = (1 - sst(pl.out - 220, pl.out, t)) * seen;
  for (let i = 0; i < n; i++) {
    if (!posAt(pl, P, Z, ROAD, i, t, A)) continue;
    const w = fr * A.s * sst(pl.a[i]! + 40, pl.a[i]! + 130, t), beat = 1 + 0.05 * Math.sin(t * 0.012 + i * 2);
    pic(f, S.SPOT, A.x, A.y, 58 * w * beat, 58 * w * beat, 0, 0.5 * BRAID.bright * gone);
    pic(f, S.SPOT, A.x, A.y, 29 * w, 29 * w, 0, BRAID.bright * gone);
    pic(f, S.CORE, A.x, A.y, 15 * w * beat, 15 * w * beat, 0, gone);
  }
  const b = t - pl.gild;
  if (b < 0) return;
  const s = goldScale(b), in_ = sst(0, 0.22, b / 300);
  shape(f, S.HALO, Z, s, Math.min(1, BRAID.glow * (1 - sst(160, 620, b))) * in_ * seen);
  shape(f, S.SHAPE, Z, s, 0.66 * (1 - sst(50, 380, b)) * in_ * seen);
  const u = b / 380;
  if (u > 0 && u < 1) shape(f, S.HALO, Z, 1 + 0.112 * BRAID.pulseReach * eo(u, 2.4), 1.6 * BRAID.pulse * (1 - u) ** 1.6 * seen);
  const c = Math.round(BRAID.sparks * 0.7), reach = 63 * BRAID.sparkReach;
  for (let i = 0; i < c; i++) {
    const q = b / (260 + 420 * R(i, 3));
    if (q >= 1) continue;
    const an = ((i + R(i, 4)) / c) * TAU, far = reach * (0.25 + 0.75 * R(i, 5)) * eo(q, 2.6), r = (2.5 + 5.5 * R(i, 6) ** 2) * (1 - 0.5 * q);
    pic(f, S.SPOT, Z.x + Math.cos(an) * (hw + far), Z.y + Math.sin(an) * (hh + far), r, r, 0, sst(0, 0.1, q) * (1 - sst(0.4, 1, q)) * seen);
  }
}
/** The Gilded card's size, `b` page ms after it turned gold. */
export const goldScale = (b: number): number => mix(0.94, 1, eo(b / 300, 2.4)) + 0.015 * Math.sin(Math.PI * cl((b - 60) / 200));
