/**
 * THE CRYSTAL SIGNS (R-FX-GOLDEN-ALE-01): the symbol on an Ale's mug as magic that has gone hard. Owner 2026-12-27: *"almost like magic
 * that took a crystaline hardness from being absorbed into runes to harness it. i want it to still feel like magic, not like a solid
 * object though."* So a sign is a see-through body with bright edges and facets, a gleam that crosses it, and light of its own shape
 * always drifting off it. One instanced draw, however many are flying.
 *
 * Reusable: any effect may fill a `SignBuf` with `sign(...)`. The pictures are baked by `scripts/bake-ale-signs.mjs`; a new one is a new
 * cell there and a new name in `SIGNS`. An effect with a picture of its own passes a `signSheet` (`../aleFist/fistFx.ts`).
 */
import { Buffer, BufferUsage, Geometry, ImageSource, Mesh, Shader, Texture, type Renderer, type TextureSource } from 'pixi.js';
import { noiseSource, glslColour, type Ramp } from '../felFire/fireMesh';
import { linkShader } from '../fx/shaderPool';
import signsUrl from './signs.webp';

/** The signs in the picture, left to right. */
export const SIGNS = ['mine', 'health'] as const;
export type Sign = (typeof SIGNS)[number];

const STRIDE = 16;
export const SIGNS_MAX = 160;
const PI = Math.PI;

/** How a sign is worn at one moment. `sx`: its width, -1..1, as a coin turns. `mist` 0..1: it lets go of its shape and is light again. */
export interface SignPose { alpha: number; sx: number; flash?: number; mist?: number; rot?: number; /** How strong the light always drifting off it is. */ drift?: number }

/** This frame's signs. Written from empty every frame. */
export class SignBuf {
  constructor(private readonly names: readonly string[] = SIGNS) {}
  readonly v = new Float32Array(STRIDE * SIGNS_MAX);
  n = 0;
  reset(): void { this.n = 0; }
  private put(cell: number, light: boolean, x: number, y: number, w: number, h: number, rot: number, alpha: number, flash: number, glint: number, seed: number, flow: number, warp: number, erode: number, heat: number, add: number): void {
    if (alpha <= 0.003 || this.n >= SIGNS_MAX) return;
    const v = this.v, o = this.n++ * STRIDE;
    v[o] = x; v[o + 1] = y; v[o + 2] = w; v[o + 3] = h;
    v[o + 4] = rot; v[o + 5] = alpha; v[o + 6] = light ? 1 : 0; v[o + 7] = cell;
    v[o + 8] = flash; v[o + 9] = glint; v[o + 10] = seed; v[o + 11] = flow;
    v[o + 12] = warp; v[o + 13] = erode; v[o + 14] = heat; v[o + 15] = add;
  }
  /** One sign, `size` high, centred on x, y. `now`: the play's clock (its gleam and its drift). */
  sign(name: string, x: number, y: number, size: number, now: number, p: SignPose): void {
    const { alpha, sx, flash = 0, mist = 0, rot = 0, drift = 0.34 } = p;
    if (alpha <= 0.01 || size < 2) return;
    const cell = Math.max(0, this.names.indexOf(name)), z = size * 1.18, w = Math.max(0.06, Math.abs(sx));
    // the magic itself, always drifting off the hard edges
    this.put(cell, true, x, y, z * 1.1 * w, z * 1.1, rot, drift * alpha * (1 - mist), 0, 0, size * 0.01, now * 0.0011, 0.07, 0, 0.5, 0.45);
    if (mist < 1) this.put(cell, false, x, y, z * w, z, rot, alpha * (1 - mist) * (0.9 + 0.1 * Math.sin(now * 0.021)), flash, ((now * 0.0021) % 1.9) - 0.45, 0, 0, 0, 0, 0, 0);
    if (mist > 0) { const g = 1 + 0.16 * mist; this.put(cell, true, x, y, z * g * w, z * g, rot, alpha * Math.sin(PI * Math.min(1, 0.5 + mist * 0.5)) * 1.1, 0, 0, 0, now * 0.0006, 0.02 + 0.16 * mist, mist * 0.9, 0.55, 0.3); }
  }
}

const VERT = /* glsl */ `#version 300 es
precision highp float;
in vec2 aPosition; in vec4 aA; in vec4 aB; in vec4 aC; in vec4 aD;
uniform mat3 uProjectionMatrix;
uniform mat3 uWorldTransformMatrix;
uniform mat3 uTransformMatrix;
out vec2 uv; flat out vec4 b; flat out vec4 c; flat out vec4 e;
void main() {
  float k = cos(aB.x), s = sin(aB.x); vec2 z = aPosition * aA.zw * .5;
  uv = aPosition * .5 + .5; b = aB; c = aC; e = aD;
  gl_Position = vec4((uProjectionMatrix * uWorldTransformMatrix * uTransformMatrix * vec3(aA.xy + vec2(z.x * k - z.y * s, z.x * s + z.y * k), 1.)).xy, 0., 1.);
}`;
/** b = turn, alpha, is it light (else the body), cell. c = flash, gleam, seed, flow. e = warp, erode, heat, how additive. */
const fragOf = (ramp: Ramp, cells: number): string => /* glsl */ `#version 300 es
precision highp float;
in vec2 uv; flat in vec4 b; flat in vec4 c; flat in vec4 e;
uniform sampler2D uTex; uniform sampler2D uNz;
out vec4 finalColor;
const float CELLS = ${cells}.;
vec3 ramp(float h) { h = clamp(h, 0., 1.) * 4.; vec3 q = mix(${glslColour(ramp[0])}, ${glslColour(ramp[1])}, smoothstep(0., 1., h)); q = mix(q, ${glslColour(ramp[2])}, smoothstep(1., 2., h)); q = mix(q, ${glslColour(ramp[3])}, smoothstep(2., 3., h)); return mix(q, ${glslColour(ramp[4])}, smoothstep(3., 4., h)); }
vec2 at(vec2 q) { return vec2((b.w + clamp(q.x, .002, .998)) / CELLS, q.y); }
void main() {
  if (b.z < .5) {
    vec4 t = texture(uTex, at(uv)); vec3 v = mix(t.rgb / max(t.a, .01), ramp(1.), c.x);
    float g = uv.x + (uv.y - .5) * .35 - c.y; v += ramp(.72) * exp(-g * g * 62.) * .34;
    finalColor = vec4(min(v, 1.), 1.) * t.a * b.y; return;
  }
  vec2 q = uv + (vec2(texture(uNz, uv * .5 + vec2(c.z, -c.w)).r, texture(uNz, uv * .5 + vec2(-c.w, c.z + .4)).r) - .5) * e.x;
  vec4 t = texture(uTex, at(q)); float ed = textureLod(uTex, at(q), 3.4).a, fa = textureLod(uTex, at(q), 5.).a;
  float l = dot(t.rgb, vec3(.35, .5, .15)) / max(t.a, .02), rim = t.a * (1. - smoothstep(.35, .98, ed)), fl = texture(uNz, vec2(uv.x * .6, uv.y * .6 + c.w) + c.z).r;
  float v = smoothstep(.12, .85, l) * .72 + rim * .75 + (fl - .5) * .35, a = t.a * clamp(.20 + v * .95, 0., 1.) + .38 * fa * (1. - t.a);
  float n = texture(uNz, uv * .55 + c.z).r * .65 + texture(uNz, uv * 1.7 + c.z).g * .35;
  if (e.y > 0.) a *= smoothstep(e.y * 1.25 - .22, e.y * 1.25, n);
  vec2 f = smoothstep(vec2(0.), vec2(.06), uv) * smoothstep(vec2(0.), vec2(.06), 1. - uv); a *= b.y * f.x * f.y;
  finalColor = vec4(ramp(clamp(e.z * .42 + v * .62, 0., 1.)) * a, a * (1. - e.w));
}`;

/** A picture of signs: their names, left to right, and the webp they are in. Fetched once; the next cast tries again if it did not come. */
export interface SignSheet { readonly names: readonly string[]; readonly source: TextureSource | null; load(): Promise<void> }
export function signSheet(url: string, names: readonly string[]): SignSheet {
  let source: TextureSource | null = null, loading: Promise<void> | null = null;
  return {
    names,
    get source() { return source; },
    load: () => (loading ??= (async () => {
      const img = new Image();
      img.decoding = 'async'; img.src = url;
      try { await img.decode(); source = new ImageSource({ resource: img, autoGenerateMipmaps: true, scaleMode: 'linear', mipmapFilter: 'linear', autoGarbageCollect: false }); } catch { loading = null; }
    })()),
  };
}
/** The picture the Ales share. */
const SHARED = signSheet(signsUrl, SIGNS);
export const loadSigns = (): Promise<void> => SHARED.load();
export const signsReady = (): boolean => SHARED.source !== null;

/** The mesh that draws them all at once, in one colour set (what the light drifting off them is made of). */
export class SignMesh {
  readonly buf: SignBuf;
  readonly mesh: Mesh<Geometry, Shader>;
  private readonly inst: Buffer;
  private readonly geometry: Geometry;
  private readonly shader: Shader;
  private bound: TextureSource | null = null;
  constructor(ramp: Ramp, private readonly sheet: SignSheet = SHARED) {
    this.buf = new SignBuf(sheet.names);
    this.inst = new Buffer({ data: this.buf.v, usage: BufferUsage.VERTEX | BufferUsage.COPY_DST, shrinkToFit: false });
    const at = (i: number): { buffer: Buffer; format: 'float32x4'; stride: number; offset: number; instance: true } => ({ buffer: this.inst, format: 'float32x4', stride: STRIDE * 4, offset: i * 16, instance: true });
    this.geometry = new Geometry({
      attributes: { aPosition: { buffer: new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), format: 'float32x2' }, aA: at(0), aB: at(1), aC: at(2), aD: at(3) },
      indexBuffer: new Uint16Array([0, 1, 2, 1, 3, 2]), instanceCount: 0,
    });
    this.shader = Shader.from({ gl: { vertex: VERT, fragment: fragOf(ramp, sheet.names.length) }, resources: { uTex: Texture.WHITE.source, uNz: noiseSource() } });
    this.mesh = new Mesh({ geometry: this.geometry, shader: this.shader });
    this.mesh.visible = false;
  }
  /** Compile the shader and send the picture to the GPU now, off the play path. */
  link(renderer: Renderer): void {
    linkShader(renderer, this.shader);
    void this.sheet.load().then(() => { const { source } = this.sheet; try { if (source) (renderer as unknown as { texture?: { initSource?: (x: unknown) => void } }).texture?.initSource?.(source); } catch { /* a lost context: the first draw uploads it */ } });
  }
  commit(): void {
    const { source } = this.sheet;
    if (source && this.bound !== source) this.shader.resources.uTex = this.bound = source;
    const { n } = this.buf;
    this.mesh.visible = n > 0 && this.bound !== null;
    if (!this.mesh.visible) return;
    this.geometry.instanceCount = n;
    this.inst.update(n * STRIDE * 4);
  }
  clear(): void { this.buf.reset(); this.mesh.visible = false; }
}
