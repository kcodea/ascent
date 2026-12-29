/** The card a Rebirth burns away and brings back (R-REBIRTH-FX-01): its whole picture, numbers and all, uncovered by a torn front of light.
 *  One draw call. Pooled: `set` gives it the next card's pictures. */
import { Geometry, Mesh, Shader, Texture, UniformGroup, type Renderer } from 'pixi.js';
import { noiseSource, type Fuel } from '../felFire/fireMesh';
import { linkShader } from '../fx/shaderPool';
import { PIC_H, PIC_W, PIC_X, PIC_Y } from '../shardStream/shardDraw';

/** `mode` 1: what is inside radius `r` shows, its torn edge lit; 2: only its heat, over the real card. */
export interface BodyPose { x: number; y: number; s: number; rot: number; white: number; mode: 1 | 2; r: number; edge: number }
const f1 = (n: number): string => n.toFixed(2), HALF = `vec2(${f1(PIC_W / 2)},${f1(PIC_H / 2)})`, MID = `vec2(${f1(PIC_X)},${f1(PIC_Y)})`;
const VERT = /* glsl */ `#version 300 es
precision highp float;
in vec2 aPosition;
uniform mat3 uProjectionMatrix; uniform mat3 uWorldTransformMatrix; uniform mat3 uTransformMatrix; uniform vec4 uBox;
out vec2 q;
void main() {
  q = aPosition * ${HALF} + ${MID};
  float s = sin(uBox.w), c = cos(uBox.w); vec2 z = q * uBox.z;
  gl_Position = vec4((uProjectionMatrix * uWorldTransformMatrix * uTransformMatrix * vec3(uBox.xy + vec2(z.x * c - z.y * s, z.x * s + z.y * c), 1.)).xy, 0., 1.);
}`;
const glsl = (c: string): string => `vec3(${[1, 3, 5].map((i) => (parseInt(c.slice(i, i + 2), 16) / 255).toFixed(4)).join(',')})`;
/** uM: mode, radius, seed. uF: white, edge. uP: the middles of the two numbers, which the heat goes round. */
const frag = ({ ramp: c }: Fuel): string => /* glsl */ `#version 300 es
precision highp float;
in vec2 q; uniform sampler2D uTex; uniform sampler2D uNz; uniform vec4 uM; uniform vec4 uF; uniform vec4 uP;
out vec4 finalColor;
vec3 ramp(float h) {
  h = clamp(h, 0., 1.) * 4.;
  vec3 r = mix(${glsl(c[0])}, ${glsl(c[1])}, smoothstep(0., 1., h)); r = mix(r, ${glsl(c[2])}, smoothstep(1., 2., h));
  r = mix(r, ${glsl(c[3])}, smoothstep(2., 3., h)); return mix(r, ${glsl(c[4])}, smoothstep(3., 4., h));
}
void main() {
  vec4 t = texture(uTex, (q - ${MID}) / ${HALF} * .5 + .5);
  float lum = dot(t.rgb, vec3(.3, .55, .15)), far = smoothstep(27., 40., min(length(q - uP.xy), length(q - uP.zw)));
  vec3 hot = ramp(.62 + .38 * lum) * t.a;
  if (uM.x > 1.5) { finalColor = vec4(hot, t.a) * uF.x * far; return; }
  float n = texture(uNz, q * .0026 + uM.z).r * .65 + texture(uNz, q * .0065 + uM.z * 1.7).g * .35;
  float v = uM.y - length(q / vec2(96., 116.)) - (n - .5) * .42, e = exp(-max(v, 0.) * 9.) * uF.y;
  vec3 k = mix(t.rgb, hot, uF.x * mix(.12, 1., far));
  k = mix(k, ramp(.70 + .30 * e) * t.a, clamp(e * 1.15, 0., 1.));
  finalColor = vec4(k, t.a) * smoothstep(0., .022, v);
}`;

const group = (): UniformGroup => { const v = (): { value: Float32Array; type: 'vec4<f32>' } => ({ value: new Float32Array(4), type: 'vec4<f32>' }); return new UniformGroup({ uBox: v(), uM: v(), uF: v(), uP: v() }); };
export class RebirthBody {
  readonly mesh: Mesh<Geometry, Shader>;
  private readonly geometry: Geometry;
  private readonly shader: Shader;
  private readonly u = group();
  /** The card as it fell, and as it comes back. */
  private readonly pictures: [Texture | null, Texture | null] = [null, null];
  constructor(fuel: Fuel) {
    this.geometry = new Geometry({ attributes: { aPosition: { buffer: new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), format: 'float32x2' } }, indexBuffer: new Uint16Array([0, 1, 2, 1, 3, 2]) });
    this.shader = Shader.from({ gl: { vertex: VERT, fragment: frag(fuel) }, resources: { uTex: Texture.WHITE.source, uNz: noiseSource(), u: this.u } });
    this.mesh = new Mesh({ geometry: this.geometry, shader: this.shader });
    this.mesh.visible = false;
  }
  link(renderer: Renderer): void { linkShader(renderer, this.shader); }
  /** Has it been given picture `i` (0: as it fell, 1: as it comes back)? */
  has(i: 0 | 1): boolean { return this.pictures[i] !== null; }
  give(i: 0 | 1, picture: HTMLCanvasElement, renderer: Renderer | null): void {
    this.pictures[i] = Texture.from(picture, true);
    const system = (renderer as unknown as { texture?: { initSource?: (s: unknown) => void } } | null)?.texture;
    try { system?.initSource?.(this.pictures[i]!.source); } catch { /* a lost context: the first draw uploads it */ }
  }
  /** `i`: which picture. `numbers`: x, y of its Attack and of its Health, from the card's middle. */
  draw(i: 0 | 1, p: BodyPose, seed: number, numbers: readonly number[]): void {
    const tex = this.pictures[i] ?? (i === 1 ? this.pictures[0] : null);
    this.mesh.visible = tex !== null && (p.mode === 2 ? p.white > 0.004 : p.r > -0.3);
    if (!this.mesh.visible) return;
    this.shader.resources.uTex = tex!.source;
    const u = this.u.uniforms as unknown as Record<'uBox' | 'uM' | 'uF' | 'uP', Float32Array>;
    u.uBox.set([p.x, p.y, p.s, p.rot]); u.uM.set([p.mode, p.r, seed * 0.173, 0]); u.uF.set([p.white, p.edge, 0, 0]); u.uP.set(numbers);
    this.u.update();
  }
  clear(): void {
    this.mesh.visible = false;
    this.shader.resources.uTex = Texture.WHITE.source; // let go of a picture before it is destroyed
    for (const i of [0, 1] as const) { this.pictures[i]?.destroy(true); this.pictures[i] = null; }
  }
  /** Never frees the GL program (see `shaderPool.ts`). */
  destroy(): void { this.clear(); this.mesh.destroy(); this.geometry.destroy(true); this.shader.destroy(false); }
}
