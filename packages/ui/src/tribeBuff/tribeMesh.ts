/**
 * What the tribe buffs draw WITH (R-TRIBE-BUFF-01): one shader program for every look on the table (the fel fire surface with ten
 * colour sets and the sketch's soft shapes), a small one for the light that crosses OVER the cards, and one for the light on a card itself.
 */
import { Buffer, BufferUsage, Geometry, Mesh, Shader, Texture, type Renderer } from 'pixi.js';
import { linkShader } from '../fx/shaderPool';
import { type FireBuf, type Fuel, glslColour, K as F, noiseSource, type Ramp, RAMP_STEP } from '../felFire/fireMesh';
import { PIC_H, PIC_W, PIC_X, PIC_Y } from '../shardStream/shardDraw';
import type { Node, Row } from './tribeKit';
import { TRIBE_SETS } from './tribeTiming';

/** The approved colours, dark to white hot. */
const SETS: Readonly<Record<(typeof TRIBE_SETS)[number], Ramp>> = {
  gold: ['#5e2703', '#c4700a', '#f7ae24', '#ffe08a', '#fffdf0'],
  demon: ['#1c0533', '#6a1fb0', '#b15cf0', '#deb0ff', '#fbf3ff'],
  spirit: ['#3d1606', '#c4601f', '#ff9d5c', '#ffd3ab', '#fff8ee'],
  mech: ['#0b0638', '#3a26c8', '#6a5cff', '#b9b2ff', '#f6f4ff'],
  neutral: ['#4a3a26', '#a48d68', '#e6d3ad', '#fbf0d6', '#ffffff'],
  beast: ['#05240c', '#1d7a2a', '#4fd048', '#b9ff8a', '#fbffe8'],
  dragon: ['#8a6a35', '#e6cb92', '#fff3d6', '#ffffff', '#ffffff'],
  kobold: ['#3a0a06', '#b3301a', '#ff5f38', '#ffb38c', '#fff1e4'],
  undead: ['#03231f', '#0d7f71', '#22c8b4', '#a6fff0', '#ffffff'],
  celestial: ['#121a44', '#3a52c4', '#7f98ff', '#c9d6ff', '#ffffff'],
  crimson: ['#3d0610', '#b3142c', '#ff4a52', '#ffa79c', '#fff3f0'],
  sapphire: ['#04185c', '#0a52dc', '#2fb0ff', '#b8eeff', '#ffffff'],
  silver: ['#1c242b', '#66747f', '#b9c8d2', '#eef6fa', '#ffffff'],
  rose: ['#4a0528', '#c41672', '#ff5fa8', '#ffc4e0', '#fff8fc'], // the Boundless Shard's own pink
  blood: ['#270308', '#a10c1f', '#ff3344', '#ff9d88', '#fff1e8'], // Red Rake: damage to your own minions (R-FX-RED-RAKE-01)
};
const RAMPS: readonly Ramp[] = TRIBE_SETS.map((k) => SETS[k]);

/** The shapes. GLOW and SPARK are the fire surface's own; the rest are the sketch's: ribbons (SILK, HAZE, WISP, THREAD) and pictures. */
export const K = { GLOW: F.GLOW, SPARK: F.SPARK, WELL: 11, SILK: 12, HAZE: 13, WISP: 14, THREAD: 15, SHOCK: 16, AURA: 17, SWELL: 18, PEARL: 19, BREATH: 20, PEARL_RING: 21 } as const;

/** `H`: how tall the clear shape stands here, `lit`: how much light is in it. Sets the pixel's colour and strength. */
const PEARL_LIGHT = /* glsl */ `vec2 slope(float H, vec2 at) { return vec2(dFdx(H), dFdy(H)) / max(length(dFdx(at)), 1e-4); }
vec4 pearl(float H, float lit, vec2 g, vec2 at) {
  float q = H * .80 + dot(g, vec2(6., -9.)) * .85 + at.x * .00094 + at.y * .00145, sn = 1. - exp(-length(g) * 30.), sp = pow(clamp(.5 + dot(g, vec2(-9., 13.)), 0., 1.), 3.);
  vec3 ir = .5 + .5 * cos(6.2832 * (q + vec3(0., .34, .67)));
  return vec4(min(mix(vec3(1.), vec3(.50) + .56 * ir, mix(.16, .92, sn * sn)), 1.), min(1. - exp(-lit * (.60 + .30 * sn + .50 * sp) * 1.35), .92));
}`;
const THREAD_KIND = /* glsl */ `else if (k == 15) { float y = abs(uv.y), run = .55 + .75 * smoothstep(.45, .75, N(vec2(uv.x * p.y - p.z, seed * .37)).r), core = exp(-y * y * 26.), halo = exp(-y * y * 4.5) * smoothstep(1., .6, y); a = min((core + halo * .42) * run, 1.); c = ramp(h * .55 + .45 * core * run); }`;
const WISP_KIND = /* glsl */ `else if (k == 14) { float x = uv.x * p.y, y = uv.y + (N(vec2(x * .05 - p.z * .5, s.x)).r - .5) * 1.25, n = N(vec2(x * .11 - p.z, y * .30 + s.y)).r * .6 + N(vec2(x * .21 - p.z * 1.5, y * .55 + s.x)).g * .4, f = smoothstep(.36 - .10 * p.x, .68 + .10 * p.x, n);
    float e = exp(-y * y * 3.6) * smoothstep(1., .62, abs(uv.y)), th = (exp(-pow((y - .22 * sin(x * .8 - p.z * 9.)) * mix(7., 4.6, p.x), 2.)) * .75 + exp(-pow((y + .26 * sin(x * .6 + 2. - p.z * 7.)) * mix(9., 5.2, p.x), 2.)) * .5) * mix(1., .66, p.x);
    a = clamp(e * (.18 + .95 * f) + th * e * .9, 0., 1.); c = ramp(h * (.28 + .75 * n) + th * .36 * h); }`;
const PEARL_KIND = /* glsl */ `else if (k == 19) { float b = max(0., 1. - uv.y * uv.y), H = b * b; vec4 l = pearl(H * h, H * alpha, slope(H * h, at), at); c = l.rgb; a = l.a / max(alpha, .001); }`;

/**
 * WELL: light lying open under a card, with slow rays (p = , ray strength, turn). SILK: a band with a slow shimmer (p = , length, drift).
 * HAZE: a soft band with no line in it (p = fade its two ends, length, drift). WISP: a curling ribbon of smoke (p = blurred, length,
 * drift). THREAD: a hot line with a soft halo. SHOCK: a bright ring with streaked light behind it (p = line, trail, turn).
 * AURA: a soft aura that has left the rim, no hard line anywhere; the quad is 1.7 cards wide (p = how far, thinning (+2: extra
 * blurred), drift). SWELL: a pale swell on the table; the quad is 2 cards wide (p = how far, width, drift).
 *
 * The Dragons' three are clear: white light with soft pink, green, blue and red only where the shape falls away. The sketch bent the
 * board behind them; the board here is the page's, which light can not bend, so only their light is drawn. Heat is how tall the shape
 * stands. PEARL: a long body (ribbon). BREATH: a rolling film (ribbon, p = , length, drift). PEARL_RING: a swell, the quad 2 cards wide
 * (p = how far, width, drift).
 */
const SHAPES = /* glsl */ `
  else if (k == 11) { float an = atan(uv.y, uv.x) / 6.2832, ra = N(vec2(an * 2. + p.z * .004, .31 + seed)).r, rb = N(vec2(an * 5. - p.z * .003, .67 + seed)).r, ray = smoothstep(.42, .80, ra * .55 + rb * .5);
    float I = exp(-d * d * 3.4) * .50 + ray * exp(-d * d * 2.) * smoothstep(.10, .42, d) * p.y * .62; a = clamp(I, 0., 1.) * smoothstep(1., .72, d); c = ramp(.26 + .28 * h + .46 * I); }
  else if (k == 12) { float x = uv.x, y = uv.y, n = Nb(vec2(x * p.y * .16 - p.z * .06, y * .11 + s.x), .012), n2 = Nb(vec2(x * p.y * .25 - p.z * .09, y * .17 + s.y), .012), ca = pow(clamp(1. - abs(n + n2 - 1.) * 1.3, 0., 1.), 2.6);
    float I = exp(-y * y * 3.2) * smoothstep(1., .55, abs(y)) * (.46 + .50 * ca); a = clamp(I * 1.15, 0., 1.) * smoothstep(0., .40, x) * smoothstep(1., .90, x); c = ramp(.30 + .25 * h + .50 * I); }
  else if (k == 13) { float x = uv.x * p.y, y = uv.y, n = N(vec2(x * .045 - p.z, .3 + s.y + y * .05)).r * .6 + N(vec2(x * .10 + p.z * 1.4, .7 + s.x - y * .07)).g * .4, q = y + (n - .5) * .35, e = exp(-q * q * 4.2) * smoothstep(1., .55, abs(y));
    float en = p.x > 0. ? smoothstep(0., p.x, uv.x) * smoothstep(1., 1. - p.x, uv.x) : 1.; a = e * en * (.55 + .75 * smoothstep(.3, .7, n)); c = ramp(h * (.80 + .35 * e)); }
  ${WISP_KIND}
  ${THREAD_KIND}
  ${PEARL_KIND}
  else if (k == 20) { float x = uv.x * p.y, y = uv.y; vec2 w = vec2(N(vec2(x * .10 - p.z, y * .14 + s.y)).r, N(vec2(x * .10 + .4, y * .14 - p.z * .6 + s.x)).r) - .5; float n = N(vec2(x * .11 - p.z * 1.3, y * .17) + w * .22 + s).r, H = exp(-y * y * 2.6) * smoothstep(1., .6, abs(y)) * smoothstep(.16, .84, n + w.y * .3);
    vec4 l = pearl(H * h, H * alpha, slope(H * h, at), at); c = l.rgb; a = l.a / max(alpha, .001); }
  else if (k == 21) { float an = atan(uv.y, uv.x), w = .6 * sin(an * 3. + seed * 40. + p.z) + .4 * sin(an * 5. - seed * 70. - p.z * 1.4), q = (d * 2. - p.x - w * .03) / p.y, H = exp(-q * q) * smoothstep(1., .82, d);
    vec4 l = pearl(H * h, H * alpha, slope(H * h, at), at); c = l.rgb; a = l.a / max(alpha, .001); }
  else if (k == 16) { float an = atan(uv.y, uv.x) / 6.2832, st = N(vec2(an * 2. + s.x, d * .22 - p.z + s.y)).r * .6 + N(vec2(an * 5. + s.y, d * .16 - p.z * 2.)).r * .4, q = d + (Nb(vec2(an * 2. + s.x, .3 + p.z), .010) - .5) * .06;
    float l = exp(-pow((q - .9) / p.x, 2.)) * (.62 + .5 * st), l2 = exp(-pow((q - .9) / (p.x * 3.6), 2.)), tr = pow(clamp((q - (.9 - p.y * 1.5)) / (p.y * 1.5), 0., 1.), 1.6) * smoothstep(.94, .88, q) * (.12 + 1.05 * smoothstep(.34, .70, st));
    a = clamp(l * .85 + l2 * .30 + tr * .78, 0., 1.) * smoothstep(1., .96, d); c = ramp(h * .60 + .40 * l - .16 * (1. - tr) * (1. - l)); }
  else if (k == 17) { float an = atan(uv.y, uv.x), r = d * 1.7 - 1., z = seed * 40., bl = step(1.5, p.y), th = p.y - 2. * bl, w = .5 * sin(an * 3. + z + p.z) + .32 * sin(an * 5. - z * 1.7 - p.z * 1.6) + .18 * sin(an * 9. + z * 2.3 + p.z * 2.2);
    float st = .5 + .5 * sin(an * 4. - z * 1.3 + w * 1.6 - r * 5. + p.z * 2.), q = r - p.x - w * mix(.035, .02, bl), b = q > 0. ? exp(-pow(q / mix(.115, .19, bl), 2.)) : exp(-pow(q / (mix(.09, .20, bl) + p.x * .7), 2.));
    a = b * mix(mix(.55, .78, bl), 1., st) * (1. - th * (1. - st)) * smoothstep(1., .80, d); c = ramp(h * (.70 + .30 * b) + .10 * st * b); }
  else if (k == 18) { float an = atan(uv.y, uv.x), w = .6 * sin(an * 3. + seed * 40. + p.z) + .4 * sin(an * 5. - seed * 70. - p.z * 1.4), q = (d * 2. - p.x - w * .03) / p.y; a = exp(-q * q) * smoothstep(1., .82, d); c = ramp(h); }`;

export const TRIBE_FUEL: Fuel = { ramp: SETS.gold, dark: 'vec3(0.)', ramps: RAMPS, own: SHAPES, head: PEARL_LIGHT };
/** What crosses OVER the cards: threads, clear bodies, glows and sparks, never on an Attack or Health number. */
export const MOST_NUMBERS = 32;
export const OVER_FUEL: Fuel = { ramp: SETS.gold, dark: 'vec3(0.)', ramps: RAMPS, own: `
  ${THREAD_KIND}
  ${PEARL_KIND}`, head: PEARL_LIGHT, holes: MOST_NUMBERS };

/** Points of the ribbon being drawn: x, y, half width, how far along; and its own heat and alpha at each. Shared scratch. */
const PTS = 128;
/** Writes a play's pictures into a layer, in the colour set it holds. */
export class Pen {
  buf!: FireBuf;
  /** The colour set (`setOf`). */
  set = 0;
  /** One colour set for everything drawn, whatever `set` a look asks for; null: the look's own. */
  tint: number | null = null;
  readonly pts = new Float32Array(PTS * 4);
  private readonly fade = new Float32Array(PTS * 2);
  private n = 0;
  private faded = false;
  /** What is drawn next is on or around this card, and goes with it (R-FX-CARD-FOLLOW-01). */
  on(c: Node): void { this.buf.on(c); }
  /** What is drawn next flies from one card straight to another, and stays attached to both. */
  between(a: Node, b: Node): void { this.buf.along(a.x <= b.x ? [a, b] : [b, a]); }
  /** What is drawn next runs between the cards of the row, and stays attached to each. */
  along(X: Row): void { this.buf.along([X.S, ...X.T].sort((a, b) => a.x - b.x)); }
  q(kind: number, x: number, y: number, w: number, h: number, rot: number, heat: number, alpha: number, add: number, seed = 0, p0 = 0, p1 = 1, p2 = 0): void {
    this.buf.q(kind, x, y, w, h, rot, heat, alpha, add, (seed % RAMP_STEP) + (this.tint ?? this.set) * RAMP_STEP, p0, p1, p2);
  }
  /** Start a ribbon, then `pt` its points, then `rib` or `thread` draws it (as often as wanted: `wide` scales its width). */
  start(): void { this.n = 0; this.faded = false; }
  pt(x: number, y: number, w: number, u: number, alpha = 1, heat = 1): void {
    if (this.n >= PTS) return;
    const o = this.n * 4;
    this.pts[o] = x; this.pts[o + 1] = y; this.pts[o + 2] = w; this.pts[o + 3] = u;
    this.fade[this.n * 2] = heat; this.fade[this.n * 2 + 1] = alpha;
    if (alpha !== 1 || heat !== 1) this.faded = true;
    this.n += 1;
  }
  /** From here on the ribbon being drawn is as strong all along: its points' own heat and alpha are let go. */
  even(): void { this.faded = false; }
  rib(kind: number, heat: number, alpha: number, add: number, seed: number, p1: number, p2: number, wide = 1, p0 = 0): void {
    if (this.n < 2 || alpha <= 0.004) return;
    if (wide !== 1) for (let i = 0; i < this.n; i++) this.pts[i * 4 + 2]! *= wide;
    const from = this.buf.n;
    this.buf.ribbon(kind, this.pts, this.n, heat, alpha, add, (seed % RAMP_STEP) + (this.tint ?? this.set) * RAMP_STEP, p1, p2, this.faded ? this.fade : null);
    if (p0 !== 0) for (let i = from; i < this.buf.n; i++) { this.buf.v[i * 20 + 7] = p0; this.buf.v[i * 20 + 9] = p0; }
    if (wide !== 1) for (let i = 0; i < this.n; i++) this.pts[i * 4 + 2]! /= wide;
  }
  thread(heat: number, alpha: number, seed: number, wide = 1): void { this.rib(K.THREAD, heat, alpha, 0.25, seed, 0.35, 0, wide); }
}

// ───────────────────────────────────────────── the light on a card ─────────────────────────────────────────────
/** What a card itself shows this frame: a flat light over it (`flash`, colour `tint` 1..4), a glint sweeping across it at `glint`, and
 *  a wave rolling out from its centre (`wave` = how far, in card radii, with its soft light `near` and `wide` at the middle). `ripple`:
 *  clear rings rolling out from its middle, and the card's own picture bending as they pass (when `CardLightMesh.setPicture` gave it). */
export interface Ripple { front: [number, number, number]; high: [number, number, number]; light: [number, number, number]; drift: number }
export const RIPPLE_WIDTH = [0.17, 0.13, 0.11] as const;
export interface CardLight { ripple: Ripple | null;  flash: number; tint: number; glint: number; wave: number; waveW: number; waveHeat: number; waveA: number; line: number; near: number; nearA: number; wide: number; wideA: number }
export const noLight = (): CardLight => ({ ripple: null, flash: 0, tint: 1.3, glint: -9, wave: 0, waveW: 1, waveHeat: 0, waveA: 0, line: 0, near: 1, nearA: 0, wide: 1, wideA: 0 });

const VERT = /* glsl */ `#version 300 es
precision highp float;
in vec2 aPosition; in vec2 aUV; in vec4 aA; in vec4 aB; in vec4 aC; in vec4 aD; in vec4 aE; in vec4 aF;
uniform mat3 uProjectionMatrix;
uniform mat3 uWorldTransformMatrix;
uniform mat3 uTransformMatrix;
out vec2 at; out vec2 uv; flat out vec4 fa; flat out vec4 fb; flat out vec4 fc; flat out vec4 fd; flat out vec4 fe; flat out vec4 ff;
void main() {
  at = aPosition; uv = aUV; fa = aA; fb = aB; fc = aC; fd = aD; fe = aE; ff = aF;
  gl_Position = vec4((uProjectionMatrix * uWorldTransformMatrix * uTransformMatrix * vec3(aPosition, 1.)).xy, 0., 1.);
}`;
/** Drawn only where the card is, and never where its Attack and Health are (the outline has the two badges cut out of it). */
const FRAG = /* glsl */ `#version 300 es
precision highp float;
in vec2 at; in vec2 uv; flat in vec4 fa; flat in vec4 fb; flat in vec4 fc; flat in vec4 fd; flat in vec4 fe; flat in vec4 ff;
uniform sampler2D uTex; uniform sampler2D uNz; uniform sampler2D uPic;
out vec4 finalColor;
const vec3 SETS[${RAMPS.length * 5}] = vec3[](${RAMPS.flat().map(glslColour).join(',')});
int setAt = 0;
vec3 ramp(float h) { h = clamp(h, 0., 1.) * 4.; int i = min(int(h), 3); return mix(SETS[setAt + i], SETS[setAt + i + 1], smoothstep(0., 1., h - float(i))); }
vec4 lay(vec4 o, vec3 c, float a, float add) { return vec4(c * a, a * (1. - add)) + o * (1. - a * (1. - add)); }
${PEARL_LIGHT}
float soft(float r) { float d = length(at) / r; return exp(-d * d * 4.2) * smoothstep(1., .7, d); }
void main() {
  float code = floor(fa.y / 8.); setAt = int(code + .5) * 5;
  vec4 o = vec4(0.), clear = vec4(0.);
  if (ff.x + ff.y + ff.z > .002) {
    vec2 e = at / vec2(90., 108.); float an = atan(e.y, e.x), w = (.6 * sin(an * 3. + fd.w) + .4 * sin(an * 5. - fd.w * 1.4)) * .03, H = 0., lit = 0.;
    vec3 wide = vec3(${RIPPLE_WIDTH.map((w) => w.toFixed(2)).join(', ')}), q = (vec3(length(e) / 1.1 - w) - fd.xyz) / wide, r = exp(-q * q);
    H = dot(r, fe.xyz); lit = dot(r, ff.xyz); vec2 g = dot(-2. * q * r / wide, fe.xyz) / 1.1 * e / max(length(e), .001) / vec2(90., 108.); clear = pearl(H * .5, lit, g * vec2(1., .4), at); clear.rgb = mix(clear.rgb, vec3(1.), .3); // soft: bands of colour here would read as a swirl
    if (fe.w > .5) { // the card's own picture, seen through the rings
      vec2 b = vec2(g.x, -g.y) * 95.; float m = length(b); b *= min(1., 10. / max(m, .001)) / vec2(${PIC_W.toFixed(1)}, ${PIC_H.toFixed(1)});
      vec4 see = texture(uPic, uv - b); o = vec4(texture(uPic, uv - b * .72).r, see.g, texture(uPic, uv - b * 1.32).b, see.a) * smoothstep(.5, 2.5, m);
    }
  }
  o = lay(o, ramp((fa.y - code * 8.) / 4.), fa.x, 0.);
  o = lay(o, clear.rgb, clear.a, 0.);
  float g = uv.x + (uv.y - .5) * .35 - fa.z;
  o.rgb += ramp(.72) * exp(-g * g * 62.) * .34;
  o = lay(o, ramp(.95), soft(fc.x) * fc.y, .5);
  o = lay(o, ramp(.60), soft(fc.z) * fc.w, .6);
  if (fb.z > .004) {
    float r = length(at / vec2(90., 108.)), y = (r - fa.w) * 99. / fb.x;
    float j = floor(fb.y / 2.), wh = fb.y - j * 2., n = texture(uNz, vec2(0., .3 + fract((.3 + j * .1) * 3.71) + y * .05)).r * .6 + texture(uNz, vec2(0., .7 + fract((.3 + j * .1) * 7.13) - y * .07)).g * .4, q = y + (n - .5) * .35, b = exp(-q * q * 4.2) * smoothstep(1., .55, abs(y));
    o = lay(o, ramp(wh * (.80 + .35 * b)), b * (.55 + .75 * smoothstep(.3, .7, n)) * fb.z, .45);
    float l = abs(r - fa.w) * 99. / fb.w, run = .55 + .75 * smoothstep(.45, .75, texture(uNz, vec2(fract(atan(at.y / 108., at.x / 90.) / 6.2832 + .75) * .35, .37 * (.1 + j * .13))).r), core = exp(-l * l * 26.);
    o = lay(o, ramp(.52 + .45 * core * run), min((core + .42 * exp(-l * l * 4.5) * smoothstep(1., .6, l)) * run, 1.) * fb.z * .75, .25);
  }
  finalColor = o * texture(uTex, uv).a;
}`;

const NO_RIPPLE = new Array<number>(12).fill(0);
const STRIDE = 28;
/** One lit card. Pooled: `setCard` gives it the next card's outline. */
export class CardLightMesh {
  readonly mesh: Mesh<Geometry, Shader>;
  private readonly data = new Float32Array(STRIDE * 4);
  private readonly buffer: Buffer;
  private readonly geometry: Geometry;
  private readonly shader: Shader;
  private tex: Texture | null = null;
  private pic: Texture | null = null;
  private lent = false;
  constructor() {
    for (let i = 0; i < 4; i++) {
      const u = i & 1, v = i >> 1;
      this.data.set([PIC_X + (u - 0.5) * PIC_W, PIC_Y + (v - 0.5) * PIC_H, u, v], i * STRIDE);
    }
    this.buffer = new Buffer({ data: this.data, usage: BufferUsage.VERTEX | BufferUsage.COPY_DST, shrinkToFit: false });
    const at = (offset: number, format: 'float32x2' | 'float32x4'): { buffer: Buffer; format: typeof format; stride: number; offset: number } => ({ buffer: this.buffer, format, stride: STRIDE * 4, offset: offset * 4 });
    this.geometry = new Geometry({
      attributes: { aPosition: at(0, 'float32x2'), aUV: at(2, 'float32x2'), aA: at(4, 'float32x4'), aB: at(8, 'float32x4'), aC: at(12, 'float32x4'), aD: at(16, 'float32x4'), aE: at(20, 'float32x4'), aF: at(24, 'float32x4') },
      indexBuffer: new Uint16Array([0, 1, 2, 1, 3, 2]),
    });
    this.shader = Shader.from({ gl: { vertex: VERT, fragment: FRAG }, resources: { uTex: Texture.WHITE.source, uNz: noiseSource(), uPic: Texture.WHITE.source } });
    this.mesh = new Mesh({ geometry: this.geometry, shader: this.shader });
    this.mesh.visible = false;
  }
  link(renderer: Renderer): void { linkShader(renderer, this.shader); }
  /** Its corners sent to the GPU now (after `link`), so the frame that first draws it does not wait for them. */
  ready(renderer: Renderer): void {
    const system = (renderer as unknown as { geometry?: { bind?: (g: unknown, p: unknown) => void; unbind?: () => void } }).geometry;
    try { system?.bind?.(this.geometry, this.shader.glProgram); system?.unbind?.(); } catch { /* a lost context: the first draw sends them */ }
  }
  /** Its outline (`paintCard(card, true)`), sent to the GPU now so the frame that first draws it does not pay. */
  setCard(outline: HTMLCanvasElement | null, renderer: Renderer | null): void {
    const old = this.lent ? null : this.tex;
    this.lent = false;
    this.tex = outline ? Texture.from(outline, true) : null;
    this.shader.resources.uTex = (this.tex ?? Texture.WHITE).source;
    old?.destroy(true); // only once the shader has let go of it: a source destroyed while bound kills the shader's bindings
    if (!this.tex) return;
    const system = (renderer as unknown as { texture?: { initSource?: (s: unknown) => void } } | null)?.texture;
    try { system?.initSource?.(this.tex.source); } catch { /* a lost context: the first draw uploads it */ }
  }
  /** An outline that somebody else keeps, already on the GPU: never freed here. */
  lendCard(outline: Texture): void { this.setCard(null, null); this.tex = outline; this.lent = true; this.shader.resources.uTex = outline.source; }
  /** The card as it looks (`paintCard`), for a ripple to bend. */
  setPicture(picture: HTMLCanvasElement | null, renderer: Renderer | null): void {
    const old = this.pic;
    this.pic = picture ? Texture.from(picture, true) : null;
    this.shader.resources.uPic = (this.pic ?? Texture.WHITE).source;
    old?.destroy(true);
    if (!this.pic) return;
    const system = (renderer as unknown as { texture?: { initSource?: (s: unknown) => void } } | null)?.texture;
    try { system?.initSource?.(this.pic.source); } catch { /* as above */ }
  }
  /** `i`: which ally it is, so the wave matches the one the table shows past its edge. */
  draw(x: number, y: number, k: number, set: number, l: CardLight, i: number): void {
    this.mesh.visible = this.tex !== null && (l.flash > 0.004 || (l.glint > -0.6 && l.glint < 1.6) || l.waveA > 0.004 || l.nearA > 0.004 || l.wideA > 0.004 || l.ripple !== null);
    if (!this.mesh.visible) return;
    this.mesh.position.set(x, y);
    this.mesh.scale.set(k);
    const r = l.ripple, z = r ? [...r.front, r.drift + i * 5.2, ...r.high, this.pic ? 1 : 0, ...r.light, 0] : NO_RIPPLE;
    for (let j = 0; j < 4; j++) this.data.set([l.flash, l.tint + set * 8, l.glint, l.wave, l.waveW, l.waveHeat + i * 2, l.waveA, l.line, l.near, l.nearA, l.wide, l.wideA, ...z], j * STRIDE + 4);
    this.buffer.update();
  }
  clear(): void { this.mesh.visible = false; this.setCard(null, null); this.setPicture(null, null); }
  /** Never frees the GL program (see `shaderPool.ts`). */
  destroy(): void { this.clear(); this.mesh.destroy(); this.geometry.destroy(true); this.shader.destroy(false); }
}
