/**
 * FEL FIRE, the drawing surface (R-FELFIRE-FX-01): the owner-picked hellfire look ("Burnthrough" and "Backdraft",
 * 2026-12-16) as ONE instanced draw per layer.
 *
 * Every picture in a play (a spark, a flame puff, a lick of fire, the hole burnt in a card, one length of a fire jet) is
 * one INSTANCE of the same quad: 20 floats in one buffer, shaped by one fragment shader. So a play is one draw call in
 * front of the minions and one behind them, however much fire is in it, and nothing is allocated while it runs. The
 * noise the fire is cut from is one 256 px texture, painted once at boot.
 *
 * Nothing here knows about time or the game: `felFireDraw.ts` fills a `FireBuf` from scratch every frame.
 */
import { Buffer, BufferImageSource, BufferUsage, Geometry, Mesh, Shader, UniformGroup, type Renderer } from 'pixi.js';
import { along, carry, type Home, moved } from '../cardCarry';
import { linkShader } from '../fx/shaderPool';

/** The shapes the one shader draws. */
export const K = { GLOW: 0, SPARK: 1, FLAME: 2, SMOKE: 3, RING: 4, HOLE: 5, STRIP: 6, TONGUE: 7, STAR: 8, DARK: 9, MIST: 10, AURA: 11, SILK: 12, WAVE: 13, WISP: 14, THREAD: 15, SHOCK: 16, PUFF: 17 } as const;

/** Floats per instance: a = centre + half size, b = kind / heat / alpha / add, c = seed + three shape dials, d = turn,
 *  e = strip only (along, along, heat, alpha at its far end). A strip length uses a = both centres, d = both half widths. */
const STRIDE = 20;
/** The most pictures one layer of one play may hold. Gasket's widest pass (13 struck) peaks near 700; past the cap a
 *  picture is simply not drawn. */
export const MAX_PICTURES = 1400;

/** Deterministic 0..1 noise, so a play looks the same at any frame rate (the picture is a pure function of time). */
function rnd(n: number): number {
  let x = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b);
  x ^= x >>> 13; x = Math.imul(x, 0xc2b2ae35); x ^= x >>> 16;
  return (x >>> 0) / 4294967296;
}
export const R = (a: number, b: number): number => rnd(a * 7919 + b * 104729 + 17);

/** One point of a fire strip: x, y, half width, heat, alpha, how eaten away it is, how far along (0..1). */
export type StripPoint = [number, number, number, number, number, number, number];

/** One layer's pictures for this frame. Written from empty every frame; the array is reused for ever. */
export class FireBuf {
  readonly v: Float32Array;
  n = 0;
  /** `max`: how many pictures it holds. One layer that carries a whole row of minions needs more than one minion's worth. */
  constructor(readonly max: number = MAX_PICTURES) { this.v = new Float32Array(STRIDE * max); }
  reset(): void { this.n = 0; this.free(); }
  /** Pictures of these kinds go to another buffer, which is drawn in its own way (moveFx/lookStage.ts). */
  aside: { takes(kind: number): boolean; to: FireBuf } | null = null;

  // ── with a card that has moved (cardCarry.ts, R-FX-CARD-FOLLOW-01) ──
  private card: Home | null = null;
  private row: readonly Home[] | null = null;
  /** What is drawn next is on or around this card, and goes with it. */
  on(c: Home): void { this.row = null; this.card = moved(c.off) ? c : null; }
  /** What is drawn next runs along the row past these cards (left to right), and stays attached to each. */
  along(row: readonly Home[]): void { this.card = null; this.row = row.some((c) => moved(c.off)) ? row : null; }
  /** What is drawn next lies on the board. */
  free(): void { this.card = null; this.row = null; }

  /** One picture: centre, half sizes, turn, then heat (0 dark .. 1 white hot), alpha, how additive, and shape dials. */
  q(kind: number, x: number, y: number, w: number, h: number, rot: number, heat: number, alpha: number, add: number, seed = 0, p0 = 0, p1 = 1, p2 = 0): void {
    if (alpha <= 0.003 || w <= 0 || h <= 0) return;
    if (this.card) { const { s, tilt } = this.card.off!, p = carry(this.card, x, y); x = p.x; y = p.y; w *= s; h *= s; rot += tilt; }
    else if (this.row) { const p = along(this.row, x, y); x = p.x; y = p.y; }
    const into = this.aside?.takes(kind) ? this.aside.to : this;
    if (into.n >= into.max) return;
    const v = into.v, o = into.n * STRIDE;
    into.n += 1;
    v[o] = x; v[o + 1] = y; v[o + 2] = w; v[o + 3] = h;
    v[o + 4] = kind; v[o + 5] = heat; v[o + 6] = alpha; v[o + 7] = add;
    v[o + 8] = seed; v[o + 9] = p0; v[o + 10] = p1; v[o + 11] = p2;
    v[o + 12] = rot;
  }

  /** A strip of fire through `pts` (the first `count`), one picture per length. */
  strip(pts: readonly StripPoint[], count: number, seed: number, freq: number, phase: number, add = 0): void {
    if (count < 2) return;
    const v = this.v;
    let nx0 = 0, ny0 = 0;
    for (let i = 0; i < count; i++) {
      const p = pts[i]!, a = pts[i > 0 ? i - 1 : 0]!, c = pts[i < count - 1 ? i + 1 : i]!;
      let dx = c[0] - a[0], dy = c[1] - a[1];
      const l = Math.hypot(dx, dy) || 1;
      dx /= l; dy /= l;
      const nx = -dy * p[2], ny = dx * p[2];
      if (i > 0 && this.n < this.max) {
        const o = this.n * STRIDE;
        this.n += 1;
        v[o] = a[0]; v[o + 1] = a[1]; v[o + 2] = p[0]; v[o + 3] = p[1];
        v[o + 4] = K.STRIP + Math.min(0.49, add * 0.5); v[o + 5] = a[3]; v[o + 6] = a[4]; v[o + 7] = p[5];
        v[o + 8] = seed; v[o + 9] = a[5]; v[o + 10] = freq; v[o + 11] = phase;
        v[o + 12] = nx0; v[o + 13] = ny0; v[o + 14] = nx; v[o + 15] = ny;
        v[o + 16] = a[6]; v[o + 17] = p[6]; v[o + 18] = p[3]; v[o + 19] = p[4];
      }
      nx0 = nx; ny0 = ny;
    }
  }

  /** A flat ribbon (`K.SILK`, `K.WAVE`, `K.WISP` or `K.THREAD`) through the first `count` points of `pts`, four numbers each:
   *  x, y, half width, how far along (0..1). One heat and alpha for all of it, times its own at each point when `fade` gives
   *  them (two numbers a point: heat, alpha). `p1` and `p2` are its two shape dials. */
  ribbon(kind: number, pts: Float32Array, count: number, heat: number, alpha: number, add: number, seed: number, p1: number, p2: number, fade: Float32Array | null = null): void {
    if (count < 2 || alpha <= 0.004) return;
    if (this.card || this.row) pts = this.carried(pts, count);
    const v = this.v, tag = kind + Math.min(0.49, add * 0.5);
    let nx0 = 0, ny0 = 0;
    for (let i = 0; i < count; i++) {
      const p = i * 4, a = (i > 0 ? i - 1 : 0) * 4, c = (i < count - 1 ? i + 1 : i) * 4;
      let dx = pts[c]! - pts[a]!, dy = pts[c + 1]! - pts[a + 1]!;
      const l = Math.hypot(dx, dy) || 1;
      dx /= l; dy /= l;
      const nx = -dy * pts[p + 2]!, ny = dx * pts[p + 2]!;
      if (i > 0 && this.n < this.max) {
        const o = this.n * STRIDE;
        this.n += 1;
        v[o] = pts[a]!; v[o + 1] = pts[a + 1]!; v[o + 2] = pts[p]!; v[o + 3] = pts[p + 1]!;
        v[o + 4] = tag; v[o + 5] = heat * (fade ? fade[i * 2 - 2]! : 1); v[o + 6] = alpha * (fade ? fade[i * 2 - 1]! : 1); v[o + 7] = 0;
        v[o + 8] = seed; v[o + 9] = 0; v[o + 10] = p1; v[o + 11] = p2;
        v[o + 12] = nx0; v[o + 13] = ny0; v[o + 14] = nx; v[o + 15] = ny;
        v[o + 16] = pts[a + 3]!; v[o + 17] = pts[p + 3]!; v[o + 18] = heat * (fade ? fade[i * 2]! : 1); v[o + 19] = alpha * (fade ? fade[i * 2 + 1]! : 1);
      }
      nx0 = nx; ny0 = ny;
    }
  }
  private carried(pts: Float32Array, count: number): Float32Array {
    if (CARRIED.length < count * 4) CARRIED = new Float32Array(count * 4);
    const wide = this.card ? this.card.off!.s : 1;
    for (let i = 0; i < count; i++) {
      const o = i * 4, p = this.card ? carry(this.card, pts[o]!, pts[o + 1]!) : along(this.row!, pts[o]!, pts[o + 1]!);
      CARRIED[o] = p.x; CARRIED[o + 1] = p.y; CARRIED[o + 2] = pts[o + 2]! * wide; CARRIED[o + 3] = pts[o + 3]!;
    }
    return CARRIED;
  }
}
let CARRIED = new Float32Array(4 * 128);

const VERT = /* glsl */ `#version 300 es
precision highp float;
in vec2 aPosition;
in vec4 aA; in vec4 aB; in vec4 aC; in vec4 aD; in vec4 aE;
uniform mat3 uProjectionMatrix;
uniform mat3 uWorldTransformMatrix;
uniform mat3 uTransformMatrix;
out vec2 uv; out float heat; out float alpha; out vec3 p;
flat out float kind; flat out float add; flat out float seed; out vec2 at;
void main() {
  vec2 q; seed = aC.x; float strip = floor(aB.x + .001);
  if (strip == 6. || (strip > 11.5 && strip < 15.5) || (strip > 18.5 && strip < 20.5)) {
    float s = aPosition.x * .5 + .5;
    q = mix(aA.xy, aA.zw, s) + mix(aD.xy, aD.zw, s) * aPosition.y;
    uv = vec2(mix(aE.x, aE.y, s), aPosition.y);
    heat = mix(aB.y, aE.z, s); alpha = mix(aB.z, aE.w, s);
    p = vec3(mix(aC.y, aB.w, s), aC.z, aC.w);
    kind = strip; add = (aB.x - strip) * 2.;
  } else {
    float c = cos(aD.x), s = sin(aD.x); vec2 z = aPosition * aA.zw;
    q = aA.xy + vec2(z.x * c - z.y * s, z.x * s + z.y * c);
    uv = aPosition; heat = aB.y; alpha = aB.z; p = aC.yzw; kind = aB.x; add = aB.w;
  }
  at = q;
  gl_Position = vec4((uProjectionMatrix * uWorldTransformMatrix * uTransformMatrix * vec3(q, 1.)).xy, 0., 1.);
}`;

/** What burns: five colours, dark to white hot, and the colour of its shadow. Baked into the shader. A `holy` fuel's shader
 *  can also draw AURA, SILK, WAVE, THREAD and SHOCK (light on the table), a `smoky` one WISP, THREAD, PUFF and SHOCK (smoke curling over
 *  it); no other fuel's program carries them. `own` is the same for one effect: its own shapes for kind 11 (a picture) and 12 and
 *  13 (ribbons), compiled only into its program; beside a `smoky` one, 18 (a picture). `ramps`: many colour sets in ONE program (the tribe buffs), so a play can mix them
 *  in one draw: a picture picks its set by adding `RAMP_STEP` times the set's index to its seed (seeds stay under `RAMP_STEP`).
 *  `own` may also use ribbons 19 and 20, and `at`, where on the board a pixel is. `holes`: how many round places (`FireLayer.holes`) this
 *  layer is never drawn on: it lies over the minions, and their Attack and Health must stay readable. */
export type Ramp = readonly [string, string, string, string, string];
export interface Fuel { ramp: Ramp; dark: string; holy?: true; smoky?: true; own?: string; ramps?: readonly Ramp[]; holes?: number; /** Functions `own` calls. */ head?: string }
export const RAMP_STEP = 64;
/** Fel green: a Demon's attack. */
export const FEL: Fuel = { ramp: ['#03190b', '#0f7a20', '#3edb2b', '#ccff4d', '#f9ffe2'], dark: 'vec3(.02, .03, .025)' };
/** Rose red: Drakko's heartbeat (R-DRAKKO-BEAT-01). */
export const DRUM_ROSE: Fuel = { ramp: ['#2c0507', '#a8140f', '#f2392a', '#ffb56a', '#fff6e0'], dark: 'vec3(.05, .025, .03)', smoky: true };
/** Imp purple: an Imp buff (owner + Mike 2026-12-17: green reads as the Beast buff). */
export const IMP: Fuel = { ramp: ['#14042b', '#5a17bd', '#9a45ff', '#cf9bff', '#f6ecff'], dark: 'vec3(.028, .008, .06)' };
/** Starlight blue: the Starform eating a Shop minion (owner 2026-12-18). */
export const STARLIGHT: Fuel = { ramp: ['#060a24', '#2a2f9a', '#6a86ff', '#d2e2ff', '#ffffff'], dark: 'vec3(.015, .02, .06)' };
/** White gold: Dragonflame (owner 2026-12-17). */
export const WHITE_GOLD: Fuel = { ramp: ['#2a1505', '#a3601a', '#f0b04a', '#ffe7ae', '#ffffff'], dark: 'vec3(.05, .025, .03)' };
/** Leaf green: Growth's seeds (owner 2026-12-17). */
export const LEAF: Fuel = { ramp: ['#07210a', '#1f7a1c', '#5fd42a', '#c9f76a', '#fbffe6'], dark: 'vec3(.02, .035, .02)' };
/** Rift blue to gold: Waking Rift's stars (owner 2026-12-17). */
/** Soul light: the Undead Aura's blades (R-UNDEAD-SOUL-EDGE-01). Deep teal to white. */
export const SOUL: Fuel = { ramp: ['#021a1c', '#0a6b70', '#22c4b0', '#93f7e4', '#f4fffc'], dark: 'vec3(.01, .04, .045)' };
export const RIFT: Fuel = { ramp: ['#04103a', '#1b5cff', '#7fd0ff', '#ffd774', '#fffbe8'], dark: 'vec3(.015, .02, .06)' };
/** Dwarf gold: Lieutenant Thane's light (R-THANE-CLANG-01). */
export const HOLY_GOLD: Fuel = { ramp: ['#5e2703', '#c4700a', '#f7ae24', '#ffe08a', '#fffdf0'], dark: 'vec3(.05, .025, .03)', holy: true };
/** Pale grave green: Sylus's smoke (R-SYLUS-ECHO-AGAIN-01). */
export const GRAVE_SMOKE: Fuel = { ramp: ['#03271f', '#0d7d5f', '#36e2a4', '#aeffdc', '#ffffff'], dark: 'vec3(.05, .025, .03)', smoky: true };
/** THREAD: a thin hot line with a soft halo and light running along it (holy and smoky programs). */
export const THREAD_KIND = /* glsl */ `else if (k == 15) { float y = abs(uv.y), run = .55 + .75 * smoothstep(.45, .75, N(vec2(uv.x * p.y - p.z, seed * .37)).r), core = exp(-y * y * 26.), halo = exp(-y * y * 4.5) * smoothstep(1., .6, y); a = min((core + halo * .42) * run, 1.); c = ramp(h * .55 + .45 * core * run); }`;
/** AURA: a soft disc with slow rays (p = ring radius or 0, ray strength, turn). SILK: a band with a shimmer running along it.
 *  WAVE: one front, from far behind (-1 across) to its leading edge (1). THREAD: see above.
 *  SHOCK: a hard bright ring with streaked light behind it (p = line width, trail, turn). */
const HOLY_KINDS = /* glsl */ `
  else if (k == 11) { float an = atan(uv.y, uv.x) / 6.2832, ra = N(vec2(an * 2. + p.z * .004, .31 + seed)).r, rb = N(vec2(an * 5. - p.z * .003, .67 + seed)).r, ray = smoothstep(.42, .80, ra * .55 + rb * .5);
    float body = exp(-d * d * 3.4), rays = ray * exp(-d * d * 2.) * smoothstep(.10, .42, d) * p.y, ring = p.x > 0. ? .80 * exp(-pow((d - p.x) / .026, 2.)) + .50 * exp(-pow((d - p.x) / .12, 2.)) : 0.;
    float I = body * .50 + rays * .62 + ring * .78; a = clamp(I, 0., 1.) * smoothstep(1., .72, d); c = ramp(.26 + .28 * h + .46 * I); }
  else if (k == 12) { float x = uv.x, y = uv.y, n = N(vec2(x * p.y * .16 - p.z * .06, y * .11 + s.x)).r, n2 = N(vec2(x * p.y * .25 - p.z * .09, y * .17 + s.y)).r, ca = pow(clamp(1. - abs(n + n2 - 1.) * 1.3, 0., 1.), 2.6);
    float so = exp(-y * y * 3.2) * smoothstep(1., .55, abs(y)), I = so * (.46 + .50 * ca); a = clamp(I * 1.15, 0., 1.) * smoothstep(0., .40, x) * smoothstep(1., .90, x); c = ramp(.30 + .25 * h + .50 * I); }
  else if (k == 13) { float f = uv.y * .5 + .5, x = uv.x, st = N(vec2(x * p.y * .6, f * .10 - p.z * .04) + s).r * .6 + N(vec2(x * p.y * 1.5, f * .14 - p.z * .06) + s * 1.9).r * .4, str = smoothstep(.30, .72, st), wob = (N(vec2(x * .35, p.z * .02) + s).r - .5) * .07;
    float ed = exp(-pow((f - .86 - wob) / .048, 2.)) * .85 + .60 * exp(-pow((f - .81 - wob) / .13, 2.)), bo = pow(clamp(f / .86, 0., 1.), 1.7) * (.34 + .62 * str) * smoothstep(.93, .84, f - wob), si = pow(clamp(sin(3.1416 * x), 0., 1.), .75);
    float I = (ed * .80 + bo * .62) * si; a = clamp(I * 1.1, 0., 1.) * smoothstep(0., .25, f); c = ramp(.28 + .25 * h + .48 * I); }
  ${THREAD_KIND}
  else if (k == 16) { float an = atan(uv.y, uv.x) / 6.2832, st = N(vec2(an * 2. + s.x, d * .22 - p.z + s.y)).r * .6 + N(vec2(an * 5. + s.y, d * .16 - p.z * 2.)).r * .4;
    vec2 q = vec2(an * 2. + s.x, .3 + p.z), o = vec2(.06, 0.); float e = d + ((N(q - o).r + N(q).r + N(q + o).r) / 3. - .5) * .06, l = exp(-pow((e - .9) / p.x, 2.)) * (.62 + .5 * st), wide = exp(-pow((e - .9) / (p.x * 3.6), 2.));
    float tr = pow(clamp((e - (.9 - p.y * 1.5)) / (p.y * 1.5), 0., 1.), 1.6) * smoothstep(.94, .88, e) * (.12 + 1.05 * smoothstep(.34, .70, st)); a = clamp(l * .85 + wide * .30 + tr * .78, 0., 1.) * smoothstep(1., .96, d); c = ramp(clamp(h * .60 + .40 * l - .16 * (1. - tr) * (1. - l), 0., 1.)); }`;
/** WISP: a curling ribbon of smoke (p = , length, drift). THREAD: a thin bright strand with light running along it. PUFF: a puff
 *  of coloured smoke (p = how thin, , roll). SHOCK: a hard fine line with streaked light behind it (p = line, trail, turn). */
const SMOKE_KINDS = /* glsl */ `
  else if (k == 14) { float x = uv.x * p.y, y = uv.y + (N(vec2(x * .05 - p.z * .5, s.x)).r - .5) * 1.15, n = N(vec2(x * .11 - p.z, y * .30 + s.y)).r * .6 + N(vec2(x * .21 - p.z * 1.5, y * .55 + s.x)).g * .4, f = smoothstep(.36, .68, n);
    float e = exp(-y * y * 3.6) * smoothstep(1., .62, abs(uv.y)), th = exp(-pow((y - .22 * sin(x * .8 - p.z * 9.)) * 7., 2.)) * .75 + exp(-pow((y + .26 * sin(x * .6 + 2. - p.z * 7.)) * 9., 2.)) * .5;
    a = clamp(e * (.18 + .95 * f) + th * e * .9, 0., 1.); c = ramp(h * (.28 + .75 * n) + th * .36 * h); }
  ${THREAD_KIND}
  else if (k == 17) { float n = N(uv * .20 + s + vec2(p.z, -p.z * .6)).r * .65 + N(uv * .43 + s * 1.9 - vec2(p.z * .8, 0.)).g * .35, v = (1. - d) * 1.05 + (n - .5) * 1.5 - p.x; a = smoothstep(0., .75, v) * smoothstep(1., .55, d); c = ramp(h * (.30 + 1.15 * n)); }
  else if (k == 16) { float an = atan(uv.y, uv.x) / 6.2832, st = N(vec2(an * 2. + s.x, d * .22 - p.z + s.y)).r * .6 + N(vec2(an * 5. + s.y, d * .16 - p.z * 2.)).r * .4, q = d + (N(vec2(an * 2. + s.x, .3 + p.z)).r - .5) * .05;
    float l = exp(-pow((q - .9) / p.x, 2.)) * (.62 + .5 * st), l2 = exp(-pow((q - .9) / (p.x * 3.6), 2.)), tr = pow(clamp((q - (.9 - p.y * 1.5)) / (p.y * 1.5), 0., 1.), 1.6) * smoothstep(.94, .88, q) * (.12 + 1.05 * smoothstep(.34, .70, st));
    a = clamp(l * .85 + l2 * .30 + tr * .78, 0., 1.) * smoothstep(1., .96, d); c = ramp(h * .60 + .40 * l - .16 * (1. - tr) * (1. - l)); }`;
export const glslColour = (c: string): string => `vec3(${[1, 3, 5].map((i) => (parseInt(c.slice(i, i + 2), 16) / 255).toFixed(4)).join(',')})`;

/** The colour ramp: one set of five, or (`ramps`) the set each picture asked for. `Nb`: the noise, softened. */
const rampGlsl = (fuel: Fuel): string => {
  if (!fuel.ramps) return oneRamp(fuel.ramp.map(glslColour));
  return `const vec3 SETS[${fuel.ramps.length * 5}] = vec3[](${fuel.ramps.flat().map(glslColour).join(',')});
int setAt = 0; float sd = 0.;
vec3 ramp(float h) { h = clamp(h, 0., 1.) * 4.; int i = min(int(h), 3); return mix(SETS[setAt + i], SETS[setAt + i + 1], smoothstep(0., 1., h - float(i))); }
float Nb(vec2 q, float r) { return (texture(uNz, q + vec2(r, r)).r + texture(uNz, q + vec2(-r, r)).r + texture(uNz, q + vec2(r, -r)).r + texture(uNz, q - vec2(r, r)).r) * .25; }`;
};
const oneRamp = (C: readonly string[]): string => `vec3 ramp(float h) {
  h = clamp(h, 0., 1.) * 4.;
  vec3 c = mix(${C[0]}, ${C[1]}, smoothstep(0., 1., h));
  c = mix(c, ${C[2]}, smoothstep(1., 2., h)); c = mix(c, ${C[3]}, smoothstep(2., 3., h));
  return mix(c, ${C[4]}, smoothstep(3., 4., h));
}`;
const FRAGS = new WeakMap<Fuel, string>();
/** A fuel's shader text: put together once (about 14 KB for the board's looks), then the same string for every layer that burns it (R-PERF-FX-STAGE-REUSE-01). */
export const frag = (fuel: Fuel): string => {
  let text = FRAGS.get(fuel);
  if (text === undefined) FRAGS.set(fuel, text = fragOf(fuel));
  return text;
};
const fragOf = (fuel: Fuel): string => /* glsl */ `#version 300 es
precision highp float;
in vec2 uv; in float heat; in float alpha; in vec3 p; in vec2 at;
flat in float kind; flat in float add; flat in float seed;
uniform sampler2D uNz;${fuel.holes ? ` uniform vec4 uHoles[${fuel.holes}];` : ''}
out vec4 finalColor;
${rampGlsl(fuel)}
vec4 N(vec2 q) { return texture(uNz, q); }${fuel.head ? `
${fuel.head}` : ''}
void main() {${fuel.ramps ? `
  setAt = int(floor(seed / ${RAMP_STEP}.)); sd = seed - float(setAt) * ${RAMP_STEP}.; setAt *= 5;
#define seed sd` : ''}
  int k = int(kind + .5); vec2 s = vec2(fract(seed * 7.13), fract(seed * 3.71));
  float d = length(uv), a = 0., h = heat; vec3 c;
  if (k == 0) { a = exp(-d * d * 4.2) * smoothstep(1., .7, d); c = ramp(h); }
  else if (k == 1) { float t = uv.x * .5 + .5, w = mix(.12, 1., t * t), y = abs(uv.y) / w; a = smoothstep(1., .25, y) * smoothstep(0., .35, t) * smoothstep(1., .86, t); c = ramp(h * mix(.45, 1., t) + .3 * smoothstep(.5, 0., y) * t); }
  else if (k == 2) { vec2 q = uv * p.y * .2 + s + vec2(0., p.z); float n = N(q + (N(q * 1.7 + .3).rg - .5) * .16).r, f = N(uv * p.y * .55 + s * 2. + vec2(0., p.z * 1.8)).g, v = (1. - d) * 1.2 + (n - .5) * 1.3 + (f - .5) * .16 - p.x * 1.45; v *= smoothstep(1., .75, d); a = smoothstep(.0, .3, v) * (1. - smoothstep(.42, .8, p.x)); c = ramp(clamp(v * .85, 0., .6) + h * .52 - .07); }
  else if (k == 3) { float n = N(uv * .24 + s + vec2(0., p.z)).r, v = (1. - d) + (n - .5) * 1.2 - p.x; a = smoothstep(0., .65, v) * smoothstep(1., .75, d); c = mix(vec3(.085, .06, .07), ramp(.34), h * smoothstep(.15, .8, uv.y * .5 + .5)); }
  else if (k == 4) { float an = atan(uv.y, uv.x) / 6.2832, n = N(vec2(an * 2. + s.x, d * .5 + p.z)).r, w = p.x * (.6 + n), e = abs(d - .82 + (n - .5) * .1); a = smoothstep(w, w * .15, e) * smoothstep(p.y - .15, p.y + .1, n + .25); c = ramp(h - .35 * e / w); }
  else if (k == 5) {
    float n = N(uv * .2 + s).r, f = N(uv * .55 + s).g, v = p.x * 1.62 - d * 1.02 + (n - .5) * .62 + (f - .5) * .13 - .10 * (1. - p.x), ov = smoothstep(1., .965, d);
    float depth = smoothstep(0., .34, v); vec2 q = uv * .42 * (1. - .25 * depth) + s + vec2(0., p.z); float fl = N(q + (N(q * 2.).rg - .5) * .2).r, up = smoothstep(-.8, .9, uv.y);
    vec3 fur = ramp(clamp((fl - .28) * 1.75 * (.5 + .65 * up) + .06, 0., .97)); fur *= mix(.12, 1., smoothstep(.02, .22, v + .10 * uv.y));
    float edge = smoothstep(-.045, .0, v) * smoothstep(.11, .03, v), ch = smoothstep(-.30, -.06, v), gl = smoothstep(-.15, -.03, v) * (1. - smoothstep(-.02, 0., v));
    vec3 rim = mix(vec3(.045, .025, .025), ramp(.46 + .2 * f), gl * .95); c = v > 0. ? fur : rim; c = mix(c, ramp(.92), edge); a = max(ch * .94, step(0., v)) * ov * step(.002, p.x);
  }
  else if (k == 6) { float t = uv.x, y = uv.y; vec2 q = vec2(t * p.y - p.z, y * .2) + s; float n = N(q + (N(q * 1.9).rg - .5) * .12).r, f = N(vec2(t * p.y * 2.3 - p.z * 1.7, y * .5) + s * 1.7).g, v = (1. - abs(y)) * 1.1 + (n - .5) * 1.3 * (.35 + abs(y)) + (f - .5) * .4 - p.x * 1.5; a = smoothstep(0., .16, v) * smoothstep(1., .86, abs(y)); c = ramp(clamp(v * .8, 0., .6) + h * .55 - .16); }
  else if (k == 7) { float t = .5 - uv.y * .5, n = N(vec2(uv.x * .18, t * .32 * p.y - p.z) + s).r, f = N(vec2(uv.x * .4, t * .8 - p.z * 1.9) + s * 1.3).g, x = uv.x + (n - .5) * 1.5 * t * t + (f - .5) * .5 * t, w = .62 * pow(max(0., 1. - t), .75) * sqrt(smoothstep(-.02, .2, t)) + .02, v = (1. - abs(x) / w) * (1. - t * .35) + (n - .5) * .6 - p.x * 1.4; a = smoothstep(0., .32, v) * (1. - smoothstep(.42, .78, p.x)) * smoothstep(1., .9, abs(uv.x)) * smoothstep(1., .93, t) * smoothstep(0., .2, t); c = ramp(clamp(v * .62, 0., .6) + h * .54 - .06 - .2 * t); }
  else if (k == 8) { float an = atan(uv.y, uv.x), n = N(vec2(an * .6366 + s.x, s.y)).g, r = pow(max(0., 1. - d / (.25 + n * .95)), 1.7); a = clamp(r * 1.5 + exp(-d * d * 22.), 0., 1.) * smoothstep(1., .8, d); c = ramp(h - .25 * d); }
  else if (k == 10) { vec2 q = uv * .11 * p.y + s + vec2(0., p.z); float n = N(q + (N(q * 1.6 + .3).rg - .5) * .10).r, w = smoothstep(.22, .78, n); a = exp(-d * d * 2.6) * smoothstep(1., .55, d) * mix(.12, 1., w); c = ramp(h + .22 * (w - .5)); }${fuel.holy ? HOLY_KINDS : (fuel.smoky ? SMOKE_KINDS : '') + (fuel.own ?? '')}
  else { a = exp(-d * d * 3.4) * smoothstep(1., .7, d); c = ${fuel.dark}; }
  a *= alpha;${fuel.holes ? `
  for (int i = 0; i < ${fuel.holes}; i++) { vec4 o = uHoles[i]; if (o.z <= 0.) break; a *= max(o.w, smoothstep(o.z * .94, o.z * 1.08, distance(at, o.xy))); }` : ''}
  finalColor = vec4(c * a, a * (1. - add));
}`;

/** The fire's noise: two channels of tiling value noise, 256 px. Painted once (about 20 ms), never in a play. */
export function paintNoise(n = 256): Uint8Array {
  const out = new Uint8Array(n * n * 4);
  for (let ch = 0; ch < 2; ch++) {
    const f = new Float32Array(n * n);
    let amp = 0.55, mn = 9, mx = -9;
    for (let k = 0; k < 4; k++) {
      const per = (ch ? 16 : 8) << k, g = new Float32Array(per * per);
      for (let i = 0; i < g.length; i++) g[i] = R(i, ch * 10 + k + 1);
      for (let y = 0; y < n; y++) {
        const gy = (y * per) / n, yi = gy | 0, fy = gy - yi, sy = fy * fy * (3 - 2 * fy), r0 = (yi % per) * per, r1 = ((yi + 1) % per) * per;
        for (let x = 0; x < n; x++) {
          const gx = (x * per) / n, xi = gx | 0, fx = gx - xi, sx = fx * fx * (3 - 2 * fx), x0 = xi % per, x1 = (xi + 1) % per;
          const top = g[r0 + x0]! + (g[r0 + x1]! - g[r0 + x0]!) * sx, bot = g[r1 + x0]! + (g[r1 + x1]! - g[r1 + x0]!) * sx;
          f[y * n + x]! += (top + (bot - top) * sy) * amp;
        }
      }
      amp *= 0.4;
    }
    for (const v of f) { if (v < mn) mn = v; if (v > mx) mx = v; }
    for (let i = 0; i < f.length; i++) out[i * 4 + ch] = Math.max(0, Math.min(255, 255 * (((f[i]! - mn) / (mx - mn)) * 1.12 - 0.06)));
  }
  for (let i = 0; i < n * n; i++) out[i * 4 + 3] = 255;
  return out;
}

let noise: BufferImageSource | null = null;
export function noiseSource(): BufferImageSource {
  noise ??= new BufferImageSource({ resource: paintNoise(), width: 256, height: 256, format: 'rgba8unorm', alphaMode: 'no-premultiply-alpha', scaleMode: 'linear', addressMode: 'repeat' });
  return noise;
}

/** One layer of a play: its pictures and the mesh that draws them all at once. Pooled, never rebuilt. */
export class FireLayer {
  readonly buf: FireBuf;
  /** Four numbers each: x, y, radius, how far it has closed (0: nothing shows in it, 1: as if it were not there). The first with no
   *  radius ends the list (`Fuel.holes`). */
  readonly holes: Float32Array | null;
  readonly mesh: Mesh<Geometry, Shader>;
  private readonly inst: Buffer;
  private readonly geometry: Geometry;
  private readonly shader: Shader;
  constructor(fuel: Fuel = FEL, max?: number) {
    this.buf = new FireBuf(max);
    this.holes = fuel.holes ? new Float32Array(fuel.holes * 4) : null;
    this.inst = new Buffer({ data: this.buf.v, usage: BufferUsage.VERTEX | BufferUsage.COPY_DST, shrinkToFit: false });
    const at = (i: number): { buffer: Buffer; format: 'float32x4'; stride: number; offset: number; instance: true } =>
      ({ buffer: this.inst, format: 'float32x4', stride: STRIDE * 4, offset: i * 16, instance: true });
    this.geometry = new Geometry({
      attributes: { aPosition: { buffer: new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), format: 'float32x2' }, aA: at(0), aB: at(1), aC: at(2), aD: at(3), aE: at(4) },
      indexBuffer: new Uint16Array([0, 1, 2, 1, 3, 2]), instanceCount: 0,
    });
    this.shader = Shader.from({ gl: { vertex: VERT, fragment: frag(fuel) }, resources: { uNz: noiseSource(), ...(fuel.holes ? { holes: new UniformGroup({ uHoles: { value: this.holes!, type: 'vec4<f32>', size: fuel.holes } }) } : {}) } });
    this.mesh = new Mesh({ geometry: this.geometry, shader: this.shader });
    this.mesh.visible = false;
  }
  /** Compile the shader on the canvas this layer draws on, off the play path. */
  link(renderer: Renderer): void { linkShader(renderer, this.shader); }
  /** Send this frame's pictures: only the part of the buffer in use is uploaded. */
  commit(): void {
    const n = this.buf.n;
    this.mesh.visible = n > 0;
    if (n === 0) return;
    this.geometry.instanceCount = n;
    this.inst.update(n * STRIDE * 4);
  }
  clear(): void { this.buf.reset(); this.mesh.visible = false; }
  /** Never frees the GL program (see `shaderPool.ts`). */
  destroy(): void { this.mesh.destroy(); this.geometry.destroy(true); this.shader.destroy(false); }
}
