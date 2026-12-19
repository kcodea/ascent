/**
 * GRIM'S BONE MASK, cut from his own painting (`mask.webp`), whole and in pieces, as ONE instanced draw: every instance is one
 * triangle of the picture. The soft shadow under the mask, the mask itself heating green as it cracks, and the shards.
 * What is true at one moment is decided in `skullDraw.ts`; this file only draws it.
 */
import { Buffer, BufferUsage, Geometry, ImageSource, Mesh, Shader, Texture, type Renderer, type TextureSource } from 'pixi.js';
import { linkShader } from '../fx/shaderPool';
import { glslColour, noiseSource, R } from '../felFire/fireMesh';
import { BEAST_GREEN } from './skullFuel';
import maskUrl from './mask.webp';

type P = readonly [number, number];
/** One piece of the broken mask: its outline in the picture (0..1 each way) and its middle. */
export interface Piece { v: readonly P[]; c: P }
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
/** Break a picture into `n` pieces: each seed point keeps what is nearest to it. */
export function cutPieces(n: number, sd: number): Piece[] {
  const x0 = 0.12, y0 = 0.1, x1 = 0.88, y1 = 0.9;
  const seeds = Array.from({ length: n }, (_, i): P => [mix(x0, x1, R(i, sd)), mix(y0, y1, R(i, sd + 1))]);
  return seeds.flatMap((p, i) => {
    let v: P[] = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
    seeds.forEach((q, j) => {
      if (i === j) return;
      const mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2, nx = q[0] - p[0], ny = q[1] - p[1];
      const side = (a: P): number => (a[0] - mx) * nx + (a[1] - my) * ny;
      const out: P[] = [];
      v.forEach((a, k) => {
        const b = v[(k + 1) % v.length]!, da = side(a), db = side(b);
        if (da <= 0) out.push(a);
        if (da * db < 0) { const f = da / (da - db); out.push([mix(a[0], b[0], f), mix(a[1], b[1], f)]); }
      });
      v = out;
    });
    if (v.length < 3) return [];
    return [{ v, c: [v.reduce((s, a) => s + a[0], 0) / v.length, v.reduce((s, a) => s + a[1], 0) / v.length] as const }];
  });
}
export const PIECES = cutPieces(22, 5);

const STRIDE = 20, MAX_TRIS = 420;
const VERT = /* glsl */ `#version 300 es
precision highp float;
in vec2 aPosition; in vec4 aA; in vec4 aB; in vec4 aC; in vec4 aD; in vec4 aE;
uniform mat3 uProjectionMatrix;
uniform mat3 uWorldTransformMatrix;
uniform mat3 uTransformMatrix;
out vec2 uv; out float rim; flat out vec4 d; flat out vec2 e;
void main() {
  vec3 w = vec3(1. - aPosition.x - aPosition.y, aPosition);
  vec2 q = aA.xy * w.x + aA.zw * w.y + aB.xy * w.z;
  uv = aB.zw * w.x + aC.xy * w.y + aC.zw * w.z; rim = w.x * 40.; d = aD; e = aE.xy;
  gl_Position = vec4((uProjectionMatrix * uWorldTransformMatrix * uTransformMatrix * vec3(q, 1.)).xy, 0., 1.);
}`;
const C = BEAST_GREEN.ramp.map(glslColour);
/** d = which picture (0 shadow, 1 the mask, 2 a shard), alpha, heat (or how lit a shard is), flash. e = the shadow's blur, or the
 *  colour it flashes in. */
const FRAG = /* glsl */ `#version 300 es
precision highp float;
in vec2 uv; in float rim; flat in vec4 d; flat in vec2 e;
uniform sampler2D uTex; uniform sampler2D uNz;
out vec4 finalColor;
vec3 ramp(float h) {
  h = clamp(h, 0., 1.) * 4.;
  vec3 r = mix(${C[0]}, ${C[1]}, smoothstep(0., 1., h));
  r = mix(r, ${C[2]}, smoothstep(1., 2., h)); r = mix(r, ${C[3]}, smoothstep(2., 3., h));
  return mix(r, ${C[4]}, smoothstep(3., 4., h));
}
void main() {
  if (d.x < .5) { float a = textureLod(uTex, uv, e.x).a; finalColor = vec4(vec3(.04, .02, .02), 1.) * a * d.y; return; }
  vec4 t = texture(uTex, uv);
  if (d.x > 1.5) {
    vec3 k = mix(t.rgb, ramp(.97) * t.a, clamp(d.z, 0., 1.));
    finalColor = vec4(mix(k, ramp(.62) * t.a, 1. - smoothstep(0., 2.6, rim)), t.a) * d.y; return;
  }
  vec3 v = t.rgb / max(t.a, .01); float l = dot(v, vec3(.35, .5, .15));
  float n = texture(uNz, uv * .55).r * .65 + texture(uNz, uv * 1.7).g * .35, ed = smoothstep(.95, .45, textureLod(uTex, uv, 3.5).a);
  v = mix(v, ramp(.22 + .62 * l + .5 * ed + .25 * (n - .4)), d.z);
  v = mix(v, ramp(e.y), d.w);
  finalColor = vec4(min(v, 1.), 1.) * t.a * d.y;
}`;

// The picture: loaded once, with mipmaps (its shadow is a blurred copy of it, read off the smaller ones).
let source: TextureSource | null = null;
let loading: Promise<TextureSource | null> | null = null;
export function loadMask(): Promise<TextureSource | null> {
  loading ??= (async () => {
    const img = new Image();
    img.decoding = 'async';
    img.src = maskUrl;
    try { await img.decode(); } catch { loading = null; return null; } // try again on the next play
    source = new ImageSource({ resource: img, autoGenerateMipmaps: true, scaleMode: 'linear', mipmapFilter: 'linear', autoGarbageCollect: false });
    return source;
  })();
  return loading;
}
/** Send it to the GPU now, so the first Echo does not pay for that. */
export function uploadMask(renderer: Renderer): void {
  void loadMask().then((s) => {
    if (!s) return;
    const system = (renderer as unknown as { texture?: { initSource?: (x: unknown) => void } }).texture;
    try { system?.initSource?.(s); } catch { /* a lost context: the first draw uploads it */ }
  });
}

/** Where one piece has flown to: an offset from its own place in the mask, its turn, size, alpha and how lit it is. */
export interface PiecePose { x: number; y: number; rot: number; s: number; al: number; li: number }

export class MaskMesh {
  readonly mesh: Mesh<Geometry, Shader>;
  private readonly data = new Float32Array(MAX_TRIS * STRIDE);
  private n = 0;
  private readonly buffer: Buffer;
  private readonly geometry: Geometry;
  private readonly shader: Shader;
  private bound: TextureSource | null = null;
  constructor() {
    this.buffer = new Buffer({ data: this.data, usage: BufferUsage.VERTEX | BufferUsage.COPY_DST, shrinkToFit: false });
    const at = (i: number): { buffer: Buffer; format: 'float32x4'; stride: number; offset: number; instance: true } =>
      ({ buffer: this.buffer, format: 'float32x4', stride: STRIDE * 4, offset: i * 16, instance: true });
    this.geometry = new Geometry({
      attributes: { aPosition: { buffer: new Float32Array([0, 0, 1, 0, 0, 1]), format: 'float32x2' }, aA: at(0), aB: at(1), aC: at(2), aD: at(3), aE: at(4) },
      indexBuffer: new Uint16Array([0, 1, 2]), instanceCount: 0,
    });
    this.shader = Shader.from({ gl: { vertex: VERT, fragment: FRAG }, resources: { uTex: Texture.WHITE.source, uNz: noiseSource() } });
    this.mesh = new Mesh({ geometry: this.geometry, shader: this.shader });
    this.mesh.visible = false;
  }
  link(renderer: Renderer): void { linkShader(renderer, this.shader); }
  reset(): void { this.n = 0; }
  private tri(ax: number, ay: number, bx: number, by: number, cx: number, cy: number, ua: P, ub: P, uc: P, kind: number, al: number, heat: number, flash: number, blur: number, tint: number): void {
    if (al <= 0.004 || this.n >= MAX_TRIS) return;
    const v = this.data, o = this.n * STRIDE;
    this.n += 1;
    v[o] = ax; v[o + 1] = ay; v[o + 2] = bx; v[o + 3] = by; v[o + 4] = cx; v[o + 5] = cy;
    v[o + 6] = ua[0]; v[o + 7] = ua[1]; v[o + 8] = ub[0]; v[o + 9] = ub[1]; v[o + 10] = uc[0]; v[o + 11] = uc[1];
    v[o + 12] = kind; v[o + 13] = al; v[o + 14] = heat; v[o + 15] = flash; v[o + 16] = blur; v[o + 17] = tint;
  }
  private quad(x: number, y: number, w: number, h: number, rot: number, kind: number, al: number, heat: number, flash: number, blur: number, tint: number): void {
    const C = Math.cos(rot) / 2, S = Math.sin(rot) / 2, X = (u: number, v: number): number => x + u * w * C - v * h * S, Y = (u: number, v: number): number => y + u * w * S + v * h * C;
    this.tri(X(-1, -1), Y(-1, -1), X(1, -1), Y(1, -1), X(-1, 1), Y(-1, 1), [0, 0], [1, 0], [0, 1], kind, al, heat, flash, blur, tint);
    this.tri(X(1, 1), Y(1, 1), X(-1, 1), Y(-1, 1), X(1, -1), Y(1, -1), [1, 1], [0, 1], [1, 0], kind, al, heat, flash, blur, tint);
  }
  /** The whole mask, held `lift` toward the camera: its soft shadow slides away under it. */
  whole(x: number, y: number, w: number, h: number, rot: number, lift: number, al: number, heat: number, flash: number): void {
    this.quad(x + 3 + 46 * lift, y + 5 + 62 * lift, w * (1 + 0.04 * lift), h * (1 + 0.04 * lift), rot, 0, al * (0.5 - 0.2 * lift), 0, 0, 1.5 + 2.8 * lift, 0);
    this.quad(x, y, w, h, rot, 1, al, heat, flash, 0, 0.875);
  }
  /** One piece of a mask `w` x `h` whose middle is at x, y. */
  piece(i: number, x: number, y: number, w: number, h: number, p: PiecePose): void {
    const pc = PIECES[i];
    if (!pc || p.al <= 0.004) return;
    const C = Math.cos(p.rot) * p.s, S = Math.sin(p.rot) * p.s, cx = x + (pc.c[0] - 0.5) * w + p.x, cy = y + (pc.c[1] - 0.5) * h + p.y;
    const X = (q: P): number => cx + (q[0] - pc.c[0]) * w * C - (q[1] - pc.c[1]) * h * S, Y = (q: P): number => cy + (q[0] - pc.c[0]) * w * S + (q[1] - pc.c[1]) * h * C;
    pc.v.forEach((a, j) => {
      const b = pc.v[(j + 1) % pc.v.length]!;
      this.tri(cx, cy, X(a), Y(a), X(b), Y(b), pc.c, a, b, 2, p.al, p.li, 0, 0, 0);
    });
  }
  commit(): void {
    if (source && this.bound !== source) { this.bound = source; this.shader.resources.uTex = source; }
    this.mesh.visible = this.n > 0 && this.bound !== null;
    if (!this.mesh.visible) return;
    this.geometry.instanceCount = this.n;
    this.buffer.update(this.n * STRIDE * 4);
  }
  clear(): void { this.n = 0; this.mesh.visible = false; }
  /** Never frees the GL program (see `shaderPool.ts`). */
  destroy(): void { this.mesh.destroy(); this.geometry.destroy(true); this.shader.destroy(false); }
}
