/**
 * CHRONOS, DRAWING IN TIME (R-CHRONOS-DRAW-01): the faint second selves. The minion whose End of Turn he repeats, drawn from its
 * own card as pale blue light (the light and dark of its painting, drifting), up to `MAX` copies in ONE draw call. They lie
 * under the cards, so only what shows between them is seen. `paintCard` takes the picture from the card on the board.
 */
import { Buffer, BufferUsage, CanvasSource, Geometry, Mesh, Shader, Texture, type Renderer } from 'pixi.js';
import { linkShader } from '../fx/shaderPool';
import { glslColour, noiseSource } from '../felFire/fireMesh';
import { PIC_H, PIC_W, PIC_X, PIC_Y } from '../shardStream/shardDraw';
import { TIME_GEM } from './timeFuel';
import type { Self } from './drawPaint';

/** Four on each side and two trailing each, at most. */
export const MAX_SELVES = 24;

const VERT = /* glsl */ `#version 300 es
precision highp float;
in vec2 aPosition; in vec2 aUV; in vec4 aFx;
uniform mat3 uProjectionMatrix;
uniform mat3 uWorldTransformMatrix;
uniform mat3 uTransformMatrix;
out vec2 uv; flat out vec4 fx;
void main() { uv = aUV; fx = aFx; gl_Position = vec4((uProjectionMatrix * uWorldTransformMatrix * uTransformMatrix * vec3(aPosition, 1.)).xy, 0., 1.); }`;
const C = TIME_GEM.ramp.map(glslColour);
/** fx = alpha, heat, how additive, drift. */
const FRAG = /* glsl */ `#version 300 es
precision highp float;
in vec2 uv; flat in vec4 fx;
uniform sampler2D uTex; uniform sampler2D uNz;
out vec4 finalColor;
vec3 ramp(float h) {
  h = clamp(h, 0., 1.) * 4.;
  vec3 r = mix(${C[0]}, ${C[1]}, smoothstep(0., 1., h));
  r = mix(r, ${C[2]}, smoothstep(1., 2., h)); r = mix(r, ${C[3]}, smoothstep(2., 3., h));
  return mix(r, ${C[4]}, smoothstep(3., 4., h));
}
void main() {
  vec2 q = uv + (vec2(texture(uNz, uv * .5 + vec2(fx.w, -fx.w * .7)).r, texture(uNz, uv * .5 + vec2(-fx.w * .7, fx.w + .4)).r) - .5) * .024;
  vec4 c = texture(uTex, q); float near = textureLod(uTex, q, 3.4).a, far = textureLod(uTex, q, 5.).a;
  float l = dot(c.rgb, vec3(.35, .5, .15)) / max(c.a, .02), rim = c.a * (1. - smoothstep(.35, .98, near)), fl = texture(uNz, vec2(uv.x * .6, uv.y * .6 + fx.w) + fx.w * .3).r;
  float v = smoothstep(.12, .85, l) * .72 + rim * .75 + (fl - .5) * .35, a = c.a * clamp(.20 + v * .95, 0., 1.) + .38 * far * (1. - c.a);
  vec2 e = smoothstep(vec2(0.), vec2(.06), uv) * smoothstep(vec2(0.), vec2(.06), 1. - uv);
  a = min(a, 1.) * fx.x * e.x * e.y;
  finalColor = vec4(ramp(fx.y * .47 + v * .62) * a, a * (1. - fx.z));
}`;

const F = 6; // floats a corner: x, y, alpha, heat, add, drift
export class SelfCards {
  readonly mesh: Mesh<Geometry, Shader>;
  private readonly data = new Float32Array(MAX_SELVES * 4 * F);
  private readonly buffer: Buffer;
  private readonly geometry: Geometry;
  private readonly shader: Shader;
  private tex: Texture | null = null;
  constructor() {
    const uvs = new Float32Array(MAX_SELVES * 8), idx = new Uint16Array(MAX_SELVES * 6);
    for (let i = 0; i < MAX_SELVES; i++) {
      uvs.set([0, 0, 1, 0, 0, 1, 1, 1], i * 8);
      idx.set([0, 1, 2, 1, 3, 2].map((v) => v + i * 4), i * 6);
    }
    this.buffer = new Buffer({ data: this.data, usage: BufferUsage.VERTEX | BufferUsage.COPY_DST, shrinkToFit: false });
    this.geometry = new Geometry({
      attributes: {
        aPosition: { buffer: this.buffer, format: 'float32x2', stride: F * 4, offset: 0 }, aFx: { buffer: this.buffer, format: 'float32x4', stride: F * 4, offset: 8 },
        aUV: { buffer: uvs, format: 'float32x2' },
      },
      indexBuffer: idx,
    });
    this.shader = Shader.from({ gl: { vertex: VERT, fragment: FRAG }, resources: { uTex: Texture.WHITE.source, uNz: noiseSource() } });
    this.mesh = new Mesh({ geometry: this.geometry, shader: this.shader });
    this.mesh.visible = false;
  }
  link(renderer: Renderer): void { linkShader(renderer, this.shader); }
  get ready(): boolean { return this.tex !== null; }
  /** Give it a card's picture (null: let go of the one it has) and send it to the GPU before the frame that first draws it. */
  setCard(picture: HTMLCanvasElement | null, renderer: Renderer | null): void {
    const old = this.tex;
    this.tex = picture ? new Texture({ source: new CanvasSource({ resource: picture, autoGenerateMipmaps: true, scaleMode: 'linear', mipmapFilter: 'linear' }) }) : null;
    this.shader.resources.uTex = (this.tex ?? Texture.WHITE).source;
    old?.destroy(true); // only once the shader has let go of it
    if (!this.tex) return;
    const system = (renderer as unknown as { texture?: { initSource?: (s: unknown) => void } } | null)?.texture;
    try { system?.initSource?.(this.tex.source); } catch { /* a lost context: the first draw uploads it */ }
  }
  /** Draw `selves` round a card whose centre is at (x, y), drawn `k` times its usual size, drifting with `t`. */
  draw(x: number, y: number, k: number, selves: readonly Self[], t: number): void {
    const n = Math.min(MAX_SELVES, selves.length);
    this.mesh.visible = this.tex !== null && n > 0;
    if (!this.mesh.visible) return;
    const d = this.data;
    d.fill(0);
    for (let i = 0; i < n; i++) {
      const sf = selves[i]!, w = (PIC_W / 2) * sf.s * k, h = (PIC_H / 2) * sf.s * k, cx = x + sf.dx * k + PIC_X * sf.s * k, cy = y + PIC_Y * sf.s * k;
      for (let c = 0; c < 4; c++) {
        const o = (i * 4 + c) * F;
        d[o] = cx + (c & 1 ? w : -w); d[o + 1] = cy + (c & 2 ? h : -h);
        d[o + 2] = sf.alpha; d[o + 3] = sf.heat; d[o + 4] = sf.add; d[o + 5] = t * 0.0008 + sf.seed;
      }
    }
    this.buffer.update();
  }
  hide(): void { this.mesh.visible = false; }
  clear(): void { this.mesh.visible = false; this.setCard(null, null); }
  /** Never frees the GL program (see `shaderPool.ts`). */
  destroy(): void { this.clear(); this.mesh.destroy(); this.geometry.destroy(true); this.shader.destroy(false); }
}
