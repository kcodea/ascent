/**
 * THE CLEAN CUT's card pictures (R-BRAKKA-CUT-01): one real card's picture (`shardStream/cardCut.ts` paints it) drawn as its two
 * halves either side of the cut, or as fading copies made of its own light and dark in gold. One draw call per card.
 */
import { Buffer, BufferUsage, Geometry, Mesh, Shader, Texture, type Renderer } from 'pixi.js';
import { linkShader } from '../fx/shaderPool';
import { glslColour, noiseSource } from '../felFire/fireMesh';
import { PIC_X, PIC_Y } from '../shardStream/shardDraw';
import { CUT_GOLD, GHOSTS, type HalfPose, PIC_H, PIC_W, slant } from './cutDraw';

const VERT = /* glsl */ `#version 300 es
precision highp float;
in vec2 aPosition; in vec2 aUV; in vec4 aFx; in vec2 aCut;
uniform mat3 uProjectionMatrix;
uniform mat3 uWorldTransformMatrix;
uniform mat3 uTransformMatrix;
out vec2 uv; flat out vec4 fx; flat out vec2 cut;
void main() {
  uv = aUV; fx = aFx; cut = aCut;
  gl_Position = vec4((uProjectionMatrix * uWorldTransformMatrix * uTransformMatrix * vec3(aPosition, 1.)).xy, 0., 1.);
}`;
const C = CUT_GOLD.ramp.map(glslColour);
/** fx = alpha, how white hot, how lit along the cut (a copy: how far it has come apart), seed. cut = which way this half lies
 *  from the line, both 0 for a copy of the whole card. */
const FRAG = /* glsl */ `#version 300 es
precision highp float;
in vec2 uv; flat in vec4 fx; flat in vec2 cut;
uniform sampler2D uTex; uniform sampler2D uNz;
out vec4 finalColor;
vec3 ramp(float h) {
  h = clamp(h, 0., 1.) * 4.;
  vec3 c = mix(${C[0]}, ${C[1]}, smoothstep(0., 1., h));
  c = mix(c, ${C[2]}, smoothstep(1., 2., h)); c = mix(c, ${C[3]}, smoothstep(2., 3., h));
  return mix(c, ${C[4]}, smoothstep(3., 4., h));
}
void main() {
  if (cut == vec2(0.)) {
    vec2 n = vec2(texture(uNz, uv * .5 + vec2(fx.w, -fx.w)).r, texture(uNz, uv * .5 + vec2(-fx.w, fx.w + .4)).r) - .5, q = uv + n * fx.z;
    vec4 c = texture(uTex, q);
    float ring = 0.;
    for (int i = 0; i < 6; i++) { float a = float(i) * 1.0472; ring += texture(uTex, q + vec2(cos(a) * .055, sin(a) * .046)).a; }
    float l = dot(c.rgb, vec3(.35, .5, .15)) / max(c.a, .02), rim = c.a * (1. - smoothstep(.35, .98, ring / 6.));
    float v = smoothstep(.12, .85, l) * .72 + rim * .75 + (texture(uNz, uv * .6 + fx.w).r - .5) * .35, a = c.a * clamp(.2 + v * .95, 0., 1.) * fx.x;
    finalColor = vec4(ramp(.315 + v * .62) * a, a * .55);
    return;
  }
  vec4 c = texture(uTex, uv);
  float q = dot((uv - .5) * vec2(${(PIC_W / PIC_H).toFixed(4)}, 1.), cut), w = fwidth(q);
  c.rgb = mix(c.rgb, ${C[3]} * c.a, fx.y);
  c.rgb = mix(c.rgb, ${C[4]} * c.a, exp(-max(q, 0.) * 34.) * fx.z);
  finalColor = c * smoothstep(-w, w, q) * fx.x;
}`;

const FLOATS = 10, QUADS = GHOSTS;
/** One card's picture, drawn up to `GHOSTS` times. Pooled: `setCard` gives it the next card. */
export class CardPicture {
  readonly mesh: Mesh<Geometry, Shader>;
  private readonly data = new Float32Array(QUADS * 4 * FLOATS);
  private readonly buffer: Buffer;
  private readonly geometry: Geometry;
  private readonly shader: Shader;
  private tex: Texture | null = null;
  private n = 0;
  constructor() {
    this.buffer = new Buffer({ data: this.data, usage: BufferUsage.VERTEX | BufferUsage.COPY_DST, shrinkToFit: false });
    const at = (format: 'float32x2' | 'float32x4', offset: number): { buffer: Buffer; format: 'float32x2' | 'float32x4'; stride: number; offset: number } =>
      ({ buffer: this.buffer, format, stride: FLOATS * 4, offset: offset * 4 });
    this.geometry = new Geometry({
      attributes: { aPosition: at('float32x2', 0), aUV: at('float32x2', 2), aFx: at('float32x4', 4), aCut: at('float32x2', 8) },
      indexBuffer: Uint16Array.from({ length: QUADS * 6 }, (_, i) => ((i / 6) | 0) * 4 + [0, 1, 2, 1, 3, 2][i % 6]!),
    });
    this.shader = Shader.from({ gl: { vertex: VERT, fragment: FRAG }, resources: { uTex: Texture.WHITE.source, uNz: noiseSource() } });
    this.mesh = new Mesh({ geometry: this.geometry, shader: this.shader });
    this.mesh.visible = false;
  }
  link(renderer: Renderer): void { linkShader(renderer, this.shader); }
  get ready(): boolean { return this.tex !== null; }
  /** Give it a card's picture and send it to the GPU now, so the frame that first draws it does not pay for that. */
  setCard(picture: HTMLCanvasElement | null, renderer: Renderer | null): void {
    const old = this.tex;
    this.tex = picture ? Texture.from(picture, true) : null;
    this.shader.resources.uTex = (this.tex ?? Texture.WHITE).source;
    old?.destroy(true); // only once the shader has let go of it
    if (!this.tex) return;
    const system = (renderer as unknown as { texture?: { initSource?: (s: unknown) => void } } | null)?.texture;
    try { system?.initSource?.(this.tex.source); } catch { /* a lost context: the first draw uploads it */ }
  }
  begin(): void { this.n = 0; }
  /** Draw it once: centred on (x, y) plus the pose, `k` times its concept size. `side` 0 is the whole card as light. */
  add(x: number, y: number, k: number, p: HalfPose, side: 1 | -1 | 0, u: number, seed = 0): void {
    if (this.n >= QUADS || p.alpha <= 0.004) return;
    const s = k * p.s, co = Math.cos(p.rot) * s, si = Math.sin(p.rot) * s, a = slant(u), d = this.data;
    for (let i = 0; i < 4; i++) {
      const U = i & 1, V = i >> 1, px = (U - 0.5) * PIC_W + PIC_X, py = (V - 0.5) * PIC_H + PIC_Y, o = (this.n * 4 + i) * FLOATS;
      d[o] = x + p.x * k + px * co - py * si; d[o + 1] = y + p.y * k + px * si + py * co;
      d[o + 2] = U; d[o + 3] = V;
      d[o + 4] = p.alpha; d[o + 5] = p.flash; d[o + 6] = p.edge; d[o + 7] = seed;
      d[o + 8] = -Math.sin(a) * side; d[o + 9] = Math.cos(a) * side;
    }
    this.n += 1;
  }
  commit(): void {
    this.mesh.visible = this.ready && this.n > 0;
    if (!this.mesh.visible) return;
    this.data.fill(0, this.n * 4 * FLOATS); // a quad not drawn this frame has no size
    this.buffer.update();
  }
  clear(): void { this.n = 0; this.mesh.visible = false; this.setCard(null, null); }
  /** Never frees the GL program (see `shaderPool.ts`). */
  destroy(): void { this.clear(); this.mesh.destroy(); this.geometry.destroy(true); this.shader.destroy(false); }
}
