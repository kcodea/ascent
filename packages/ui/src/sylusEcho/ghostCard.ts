/**
 * SYLUS'S ECHO AGAIN, the ghost: the minion whose Echo goes off again, drawn from its own card as pale green mist (the light and
 * dark of its painting, drifting). One picture, one draw call. `paintCard` takes the picture from the card on the board.
 */
import { Buffer, BufferUsage, CanvasSource, Geometry, Mesh, Shader, Texture, type Renderer } from 'pixi.js';
import { linkShader } from '../fx/shaderPool';
import { glslColour, GRAVE_SMOKE, noiseSource } from '../felFire/fireMesh';
import { PIC_H, PIC_W, PIC_X, PIC_Y } from '../shardStream/shardDraw';

const VERT = /* glsl */ `#version 300 es
precision highp float;
in vec2 aPosition; in vec2 aUV; in vec4 aFx;
uniform mat3 uProjectionMatrix;
uniform mat3 uWorldTransformMatrix;
uniform mat3 uTransformMatrix;
out vec2 uv; flat out vec4 fx;
void main() { uv = aUV; fx = aFx; gl_Position = vec4((uProjectionMatrix * uWorldTransformMatrix * uTransformMatrix * vec3(aPosition, 1.)).xy, 0., 1.); }`;
const C = GRAVE_SMOKE.ramp.map(glslColour);
/** fx = alpha, how far the mist pulls it about, its drift, seed. */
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
  vec2 q = uv + (vec2(texture(uNz, uv * .5 + vec2(fx.w, -fx.z)).r, texture(uNz, uv * .5 + vec2(-fx.z, fx.w + .4)).r) - .5) * fx.y;
  vec4 c = texture(uTex, q); float near = textureLod(uTex, q, 3.4).a, far = textureLod(uTex, q, 5.).a;
  float l = dot(c.rgb, vec3(.35, .5, .15)) / max(c.a, .02), rim = c.a * (1. - smoothstep(.35, .98, near)), fl = texture(uNz, vec2(uv.x * .6, uv.y * .6 + fx.z) + fx.w).r;
  float v = smoothstep(.12, .85, l) * .72 + rim * .75 + (fl - .5) * .35, a = c.a * clamp(.20 + v * .95, 0., 1.) + .38 * far * (1. - c.a);
  vec2 e = smoothstep(vec2(0.), vec2(.06), uv) * smoothstep(vec2(0.), vec2(.06), 1. - uv);
  a = min(a, 1.) * fx.x * e.x * e.y;
  finalColor = vec4(ramp(.26 + v * .62) * a, a * .65);
}`;

export class GhostCard {
  readonly mesh: Mesh<Geometry, Shader>;
  private readonly data = new Float32Array(4 * 6);
  private readonly buffer: Buffer;
  private readonly geometry: Geometry;
  private readonly shader: Shader;
  private tex: Texture | null = null;
  constructor() {
    this.buffer = new Buffer({ data: this.data, usage: BufferUsage.VERTEX | BufferUsage.COPY_DST, shrinkToFit: false });
    this.geometry = new Geometry({
      attributes: {
        aPosition: { buffer: this.buffer, format: 'float32x2', stride: 24, offset: 0 }, aFx: { buffer: this.buffer, format: 'float32x4', stride: 24, offset: 8 },
        aUV: { buffer: new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), format: 'float32x2' },
      },
      indexBuffer: new Uint16Array([0, 1, 2, 1, 3, 2]),
    });
    this.shader = Shader.from({ gl: { vertex: VERT, fragment: FRAG }, resources: { uTex: Texture.WHITE.source, uNz: noiseSource() } });
    this.mesh = new Mesh({ geometry: this.geometry, shader: this.shader });
    this.mesh.visible = false;
  }
  link(renderer: Renderer): void { linkShader(renderer, this.shader); }
  /** Give it a card's picture (null: let go of the one it has) and send it to the GPU before the frame that first draws it. */
  setCard(picture: HTMLCanvasElement | null, renderer: Renderer | null): void {
    const old = this.tex;
    this.tex = picture ? new Texture({ source: new CanvasSource({ resource: picture, autoGenerateMipmaps: true, scaleMode: 'linear', mipmapFilter: 'linear' }) }) : null;
    this.shader.resources.uTex = (this.tex ?? Texture.WHITE).source;
    old?.destroy(true); // only once the shader has let go of it: a source destroyed while bound kills the shader's bindings
    if (!this.tex) return;
    const system = (renderer as unknown as { texture?: { initSource?: (s: unknown) => void } } | null)?.texture;
    try { system?.initSource?.(this.tex.source); } catch { /* a lost context: the first draw uploads it */ }
  }
  /** Draw it with its card's centre at (x, y). */
  draw(x: number, y: number, p: { s: number; alpha: number; warp: number; flow: number } | null): void {
    this.mesh.visible = this.tex !== null && p !== null;
    if (!this.mesh.visible || !p) return;
    const d = this.data, w = (PIC_W / 2) * p.s, h = (PIC_H / 2) * p.s, cx = x + PIC_X * p.s, cy = y + PIC_Y * p.s;
    for (let i = 0; i < 4; i++) {
      const o = i * 6;
      d[o] = cx + (i & 1 ? w : -w); d[o + 1] = cy + (i & 2 ? h : -h);
      d[o + 2] = p.alpha; d[o + 3] = p.warp; d[o + 4] = p.flow; d[o + 5] = 0.2;
    }
    this.buffer.update();
  }
  clear(): void { this.mesh.visible = false; this.setCard(null, null); }
  /** Never frees the GL program (see `shaderPool.ts`). */
  destroy(): void { this.clear(); this.mesh.destroy(); this.geometry.destroy(true); this.shader.destroy(false); }
}
