/**
 * A CARD GOES INTO ITS ARROW, the picture (R-FX-ARROW-DISSOLVE-01): "Smoke drawn in" from Mike's page "Spell into arrow", with the numbers he
 * locked on 2027-01-02 ("these are perfect"). The card burns from its outside edges in, and its smoke winds into the point the arrow starts from.
 *
 * All of it is a pure function of ms, so it plays the same at any frame rate and can run backwards. The burn on the card itself is a mask
 * (`burnSheets`) painted from the same noise and the same sum the light is drawn with (`burnAt`), so the lit edge lies on the edge.
 */
import { Buffer, BufferUsage, Geometry, Mesh, Shader, UniformGroup, type Renderer } from 'pixi.js';
import { noiseSource } from '../felFire/fireMesh';
import { linkShader } from '../fx/shaderPool';
import { RAYS } from './shapes';

/** His numbers: times in ms, everything else a share of the page's 100%. */
export const ARROW = {
  /** The card burns for. */ ms: 120,
  /** The arrow waits, then takes this long to reach the pointer. */ wait: 0, reach: 40,
  edge: 0.7, detail: 0.7, pull: 0.5, twist: 0.15, light: 0.5, glow: 1,
  smoke: 0.9, smokeReach: 0.5, curl: 1.2,
  core: 0.8, coreSize: 1, ripple: 0.2, rippleSize: 1.15, rippleSpeed: 1.55,
  motes: 1, moteSize: 1, moteReach: 1, moteMs: 750,
} as const;
/** How much faster it runs backwards, when the player takes the card back. */
export const BACK = 1.8;
const T = ARROW.ms, RIPPLE_MS = 430 / ARROW.rippleSpeed, MOTES = 18;
/** The card and its smoke are gone. */ export const CARD_MS = T * 1.55;
/** The last of it is gone. */ export const TAIL_MS = Math.max(CARD_MS, T * 1.75, T * 1.2 + ARROW.moteMs * 1.1, T * 1.08 + RIPPLE_MS);
/** What has come off the card by now is on its own, and plays to its end even when the card is taken back. */ export const LOOSE_MS = T * 0.7;

export const cl = (x: number, a = 0, b = 1): number => (x < a ? a : x > b ? b : x);
export const sst = (a: number, b: number, x: number): number => { const t = cl((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const R = (i: number, s: number): number => { const x = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return x - Math.floor(x); };

// ── the burn, in box widths from the place it closes on ─────────────────────
/** Half of the card that burns, wide and high. */
export const HALF_W = 0.46, HALF_H = 0.74;
const NOISE = (260 * 0.02) / ARROW.detail / 8, NOISE_X = 0.21, NOISE_Y = 0.63, ROUGH = 0.42;
/** What is further out than this is gone, `u` (0 to 1) through the burn. */
export const frontAt = (u: number): number => 1.2 - 1.36 * cl(u) ** 1.05;
/** When the burn passes a place: 1 at the card's edge whichever way you look, 0 at the point. `noise` reads the shared noise (0 to 1). */
export function burnAt(x: number, y: number, front: number, noise: (x: number, y: number) => number): number {
  const g = Math.max(Math.abs(x) / HALF_W, Math.abs(y) / HALF_H);
  return g + (noise(x * NOISE + NOISE_X, y * NOISE + NOISE_Y) - 0.5) * ROUGH * (1 - sst(0.55, 1.3, front)) * sst(0, 0.25, g);
}
/** How much of the card is still there. */
export const keepAt = (f: number, front: number): number => 1 - sst(front - 0.03, front + 0.03, f);

/** Where a card is and how it is being drawn into the point, `u` through. Screen px. */
export interface Draw {
  /** The point. */ ox: number; oy: number;
  /** The card's middle, its box's width, its lean. */ x: number; y: number; w: number; tilt: number;
  /** Where the burn closes on, from the card's middle, in box widths on the level card. */ px: number; py: number;
}
/** The card's own size and turn about the point. */
export const pullAt = (u: number): number => 1 - ARROW.pull * cl(u) ** 2;
export const turnAt = (u: number): number => ARROW.twist * 1.9 * cl(u) ** 1.6;
/** The burn starts round the card's middle, so every edge goes at once, and ends at the point. */
export function aimBurn(d: Draw, u: number): void {
  const c = Math.cos(d.tilt), s = Math.sin(d.tilt), dx = (d.ox - d.x) / d.w, dy = (d.oy - d.y) / d.w, k = sst(0, 0.7, u);
  d.px = cl(dx * c + dy * s, -HALF_W * 0.86, HALF_W * 0.86) * k;
  d.py = cl(dy * c - dx * s, -HALF_H * 0.86, HALF_H * 0.86) * k;
}

// ── the shader ──────────────────────────────────────────────────────────────
const PAD = 0.75, f4 = (n: number): string => n.toFixed(4), N = RAYS.length;
const VERT = /* glsl */ `#version 300 es
precision highp float;
in vec2 aPosition; in vec2 aUv; in vec4 aData;
uniform mat3 uProjectionMatrix; uniform mat3 uWorldTransformMatrix; uniform mat3 uTransformMatrix;
out vec2 w; out vec2 uv; out vec4 k;
void main() { w = aPosition; uv = aUv; k = aData; gl_Position = vec4((uProjectionMatrix * uWorldTransformMatrix * uTransformMatrix * vec3(aPosition, 1.)).xy, 0., 1.); }`;
const FRAG = /* glsl */ `#version 300 es
precision highp float;
in vec2 w; in vec2 uv; in vec4 k; out vec4 o;
uniform sampler2D uNz;
uniform vec4 uO; // the point, the card's middle
uniform vec4 uC; // box width, lean, the burn's middle
uniform vec4 uS; // front, size, turn, fade
uniform vec4 uT; // u, ms, light, shape
uniform vec3 uRamp[3];
const vec2 RAY[${N}] = vec2[](${RAYS.map((r) => `vec2(${f4(r[0])},${f4(r[1])})`).join(',')});
float ray(int i, int s) { return RAY[(i + ${N}) % ${N}][s]; }
/** How far inside the card's edge, in box widths. */
float inside(vec2 q, int s) { float t = fract(atan(q.x, -q.y) / 6.28318 + 1.) * ${N}., i = floor(t); int j = int(i); return mix(ray(j, s), ray(j + 1, s), t - i) - length(q); }
vec3 ramp(float x) { x = clamp(x, 0., 1.); return x < .5 ? mix(uRamp[0], uRamp[1], x * 2.) : mix(uRamp[1], uRamp[2], x * 2. - 1.); }
float nz(vec2 p) { return texture(uNz, p * .125).r; }
vec2 rot(vec2 v, float a) { float c = cos(a), s = sin(a); return vec2(c * v.x - s * v.y, s * v.x + c * v.y); }
vec4 card() {
  float W = uC.x, front = uS.x, u = uT.x, t = uT.y;
  vec2 v = w - uO.xy; float sc = W / 260., r = length(v) / sc;
  vec2 q = rot(uO.xy + rot(v, uS.z) / uS.y - uO.zw, -uC.y) / W, b = q - uC.zw;
  float g = max(abs(b.x) / ${f4(HALF_W)}, abs(b.y) / ${f4(HALF_H)});
  float f = g + (texture(uNz, b * ${f4(NOISE)} + vec2(${NOISE_X}, ${NOISE_Y})).r - .5) * ${ROUGH} * smoothstep(1.3, .55, front) * smoothstep(0., .25, g);
  float D = inside(q, int(uT.w + .5)), S = smoothstep(-.13, .11, D), keep = smoothstep(front + .03, front - .03, f), burn = step(front, 1.18);
  // on the card that is left: it turns to light near the edge, and as a whole
  float in_ = max(0., front - f), near = exp(-in_ * 7.) * burn, hot = exp(-in_ * 20.) * burn;
  float k1 = clamp(uT.z * (.25 + .75 * u) + near * ${f4(0.42 * ARROW.edge)}, 0., .94), k2 = clamp(hot * ${f4(0.95 * ARROW.edge)}, 0., .95), A = smoothstep(-.004, .008, D) * keep;
  vec4 z = vec4(ramp(.62 + .3 * uT.z) * k1 * (1. - k2) + ramp(.5 + .34 * hot) * k2, 1. - (1. - k1) * (1. - k2)) * A;
  // light just outside the edge that is left
  float out_ = max(0., f - front), H = clamp(${f4(ARROW.glow * 1.15)} * (exp(-out_ * 6.) * .5 + exp(-out_ * 16.) * .3) * (1. - keep) * burn * S * uS.w, 0., 1.);
  z = z * (1. - H * .85) + vec4(ramp(.42 + .25 * exp(-out_ * 16.)) * H, H * .85);
  // smoke: long strands that wind into the point
  float lr = log(max(r, 3.) / 60.); vec2 an = rot(normalize(v + .0001), ${f4(ARROW.curl)} * (lr * 1.5) - t * ${f4(0.0011 * ARROW.curl)});
  vec2 np = an * (2.1 + .5 * lr) + vec2(lr * 1.15 + t * .0052, -lr * .5 + 3.);
  float n = nz(np * 1.6), str = smoothstep(.3, 1., 1. - abs(2. * nz(np * 2.3 + n * 1.5) - 1.)) * (.35 + .9 * smoothstep(.3, .7, nz(np * .8 + 20.)));
  float reg = smoothstep(-.1, .14, f - front) * exp(-out_ * ${f4(2.5 / ARROW.smokeReach)}) * smoothstep(1.55, .75, g) * S * 1.25;
  float V = clamp(${f4(ARROW.smoke * 1.15)} * (str * .6 + n * n * .8) * reg * burn * uS.w * smoothstep(0., .14, u), 0., 1.);
  return z * (1. - V * .72) + vec4(ramp(.34 + .34 * str + .3 * exp(-r / 50.)) * V, V * .72);
}
void main() {
  if (k.z > 3.5) { o = card(); return; }
  float a = k.x, r = length(uv), x, b;
  if (k.z < 1.5) { float c = exp(-r * r * 16.); a *= (exp(-r * r * 4.5) * .6 + c) * smoothstep(1., .65, r); x = .5 + .5 * c; b = .55; }
  else if (k.z < 2.5) { float c = exp(-r * r * 18.); a *= (exp(-r * r * 4.) * .55 + c * .8) * smoothstep(1., .55, r); x = .5 + .5 * c; b = .5; }
  else { a *= exp(-pow((r - .72) * (9. + k.w), 2.)) * smoothstep(1., .86, r); x = .72; b = .6; }
  a = clamp(a, 0., 1.); o = vec4(ramp(x) * a, a * b);
}`;

const FLOATS = 8, QUADS = 1 + 2 + 2 + MOTES;
const rgb = (h: string): number[] => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
/** The arrow's own colours: blue, and red for a Ruby. */
const RAMPS = [['#0f63d8', '#5fc0ff', '#eefaff'], ['#b00028', '#ff4d6a', '#ffeef0']].map((r) => new Float32Array(r.flatMap(rgb)));

/** One card's light: the card, the light at the point, the ripple and the motes, in one draw. Pooled. */
export class ArrowLayer {
  readonly mesh: Mesh<Geometry, Shader>;
  private readonly v = new Float32Array(QUADS * 4 * FLOATS);
  private readonly verts = new Buffer({ data: this.v, usage: BufferUsage.VERTEX | BufferUsage.COPY_DST, shrinkToFit: false });
  private readonly uO = new Float32Array(4); private readonly uC = new Float32Array(4); private readonly uS = new Float32Array(4); private readonly uT = new Float32Array(4); private readonly uRamp = new Float32Array(9);
  private readonly dials = new UniformGroup({ uO: { value: this.uO, type: 'vec4<f32>' }, uC: { value: this.uC, type: 'vec4<f32>' }, uS: { value: this.uS, type: 'vec4<f32>' }, uT: { value: this.uT, type: 'vec4<f32>' }, uRamp: { value: this.uRamp, type: 'vec3<f32>', size: 3 } });
  private readonly geometry: Geometry; private readonly shader: Shader;
  private n = 0;
  constructor() {
    const idx = new Uint16Array(QUADS * 6), at = (offset: number, format: 'float32x2' | 'float32x4') => ({ buffer: this.verts, format, stride: FLOATS * 4, offset });
    for (let i = 0; i < QUADS; i++) idx.set([0, 1, 2, 1, 3, 2].map((k) => i * 4 + k), i * 6);
    this.geometry = new Geometry({ attributes: { aPosition: at(0, 'float32x2'), aUv: at(8, 'float32x2'), aData: at(16, 'float32x4') }, indexBuffer: idx });
    this.shader = Shader.from({ gl: { vertex: VERT, fragment: FRAG }, resources: { uNz: noiseSource(), dials: this.dials } });
    this.mesh = new Mesh({ geometry: this.geometry, shader: this.shader });
    this.mesh.visible = false;
  }
  link(renderer: Renderer): void { linkShader(renderer, this.shader); }
  private quad(x: number, y: number, rx: number, ry: number, al: number, kind: number, id = 0): void {
    if (al < 0.01 || rx < 0.2) return;
    let o = this.n++ * 4 * FLOATS;
    for (const [a, b] of CORNERS) { const v = this.v; v[o] = x + a * rx; v[o + 1] = y + b * ry; v[o + 2] = a; v[o + 3] = b; v[o + 4] = al; v[o + 5] = 0; v[o + 6] = kind; v[o + 7] = id; o += FLOATS; }
  }
  /**
   * One frame. `card`: ms into the burn, or below 0 for no card and no light at the point. `loose`: ms for what flies on by itself, or below 0.
   * `much`: a share of the motes.
   */
  draw(d: Draw, card: number, loose: number, ruby: boolean, shape: number, much = 1): void {
    const u = card / T, sc = d.w / 260;
    this.n = 0;
    if (card >= 0 && card < CARD_MS) {
      const size = pullAt(u), reach = d.w * (Math.hypot(0.5, 0.762) + PAD * 0.5) * size, dx = d.x - d.ox, dy = d.y - d.oy, a = -turnAt(u), c = Math.cos(a) * size, s = Math.sin(a) * size;
      this.quad(d.ox + dx * c - dy * s, d.oy + dx * s + dy * c, reach, reach, 1, 4); // all its smoke can reach, and no more: every px costs
      this.uO.set([d.ox, d.oy, d.x, d.y]); this.uC.set([d.w, d.tilt, d.px, d.py]);
      this.uS.set([u <= 0 ? 9 : frontAt(u), size, turnAt(u), 1 - sst(0.9, 1.5, u)]); this.uT.set([cl(u), card, ARROW.light * sst(0, 0.55, u), shape]);
    }
    if (card >= 0) {
      const k = ARROW.core * sst(0.12, 0.95, u) * (1 - sst(1, 1.75, u)), big = (46 + 44 * cl(u)) * sc * ARROW.coreSize, small = 20 * sc * ARROW.coreSize;
      this.quad(d.ox, d.oy, big, big, 0.95 * k, 2); this.quad(d.ox, d.oy, small, small, 0.8 * k, 2);
    }
    if (loose >= 0) {
      for (let j = 0; j < 2; j++) { const q = (loose - T * (0.88 + 0.2 * j)) / RIPPLE_MS, r = (20 + 120 * ARROW.rippleSize * (1 - (1 - cl(q)) ** 2.4)) * sc; if (q > 0 && q < 1) this.quad(d.ox, d.oy, r, r, 0.75 * ARROW.ripple * (1 - q) ** 1.6 * (j ? 0.55 : 1), 3, 3 * (1 - q)); }
      for (let i = 0; i < Math.round(MOTES * ARROW.motes * much); i++) {
        const r1 = R(i, 21), r2 = R(i, 22), q = (loose - T * (0.7 + 0.5 * r1)) / (ARROW.moteMs * (0.6 + 0.5 * r2));
        if (q <= 0 || q >= 1) continue;
        const an = R(i, 23) * 6.2832 + q * (r1 - 0.5) * 2.4, far = (14 + 78 * ARROW.moteReach * (0.3 + 0.7 * r2)) * (1 - (1 - q) ** 2) * sc, r = (4 + 5 * R(i, 24)) * ARROW.moteSize * sc;
        this.quad(d.ox + Math.cos(an) * far * 1.1, d.oy + Math.sin(an) * far - 14 * q * sc, r, r, 0.9 * sst(0, 0.2, q) * (1 - sst(0.5, 1, q)) * (0.75 + 0.25 * Math.sin(q * 22 + r1 * 9)), 1);
      }
    }
    this.mesh.visible = this.n > 0;
    if (!this.n) return;
    this.uRamp.set(RAMPS[ruby ? 1 : 0]!);
    this.dials.update();
    this.v.fill(0, this.n * 4 * FLOATS); // what is not used is a quad of no size
    this.verts.update();
  }
  clear(): void { this.mesh.visible = false; }
}
const CORNERS = [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const;
