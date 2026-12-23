/**
 * The part of Drakko's aura that shows ON TOP of his own art (R-DRAKKO-BEAT-01, owner 2026-12-19: "on top of his unit art and not
 * below it"). It is drawn only where his card is, and never where his Attack and Health are: the card's own outline, with the two
 * badges cut out of it, is the mask. The same rings carry on past his edge on the table (`beatDraw.ts`), so the two read as one.
 */
import { Buffer, BufferUsage, Geometry, Mesh, Shader, Texture, type Renderer } from 'pixi.js';
import { linkShader } from '../fx/shaderPool';
import { DRUM_ROSE, glslColour, noiseSource } from '../felFire/fireMesh';
import { PIC_H, PIC_W, PIC_X, PIC_Y } from '../shardStream/shardDraw';
import type { Aura } from './beatDraw';

const VERT = /* glsl */ `#version 300 es
precision highp float;
in vec2 aPosition; in vec2 aUV; in vec4 aA; in vec4 aB; in vec4 aC;
uniform mat3 uProjectionMatrix;
uniform mat3 uWorldTransformMatrix;
uniform mat3 uTransformMatrix;
out vec2 at; out vec2 uv; flat out vec4 fa; flat out vec4 fb; flat out vec4 fc;
void main() {
  at = aPosition / vec2(90., 108.); uv = aUV; fa = aA; fb = aB; fc = aC;
  gl_Position = vec4((uProjectionMatrix * uWorldTransformMatrix * uTransformMatrix * vec3(aPosition, 1.)).xy, 0., 1.);
}`;
const C = DRUM_ROSE.ramp.map(glslColour);
/** One ring = radius, line, trail, alpha. fc = glow, flush, and how far each ring's streaks have turned. The ring is the fire
 *  shader's SHOCK and the glow its GLOW (`fireMesh.ts`), with the same seed, so they meet the ones on the table. */
const FRAG = /* glsl */ `#version 300 es
precision highp float;
in vec2 at; in vec2 uv; flat in vec4 fa; flat in vec4 fb; flat in vec4 fc;
uniform sampler2D uTex; uniform sampler2D uNz;
out vec4 finalColor;
vec3 ramp(float h) {
  h = clamp(h, 0., 1.) * 4.;
  vec3 c = mix(${C[0]}, ${C[1]}, smoothstep(0., 1., h));
  c = mix(c, ${C[2]}, smoothstep(1., 2., h)); c = mix(c, ${C[3]}, smoothstep(2., 3., h));
  return mix(c, ${C[4]}, smoothstep(3., 4., h));
}
vec4 N(vec2 q) { return texture(uNz, q); }
vec4 lay(vec4 o, vec3 c, float a, float add) { return vec4(c * a, a * (1. - add)) + o * (1. - a * (1. - add)); }
vec4 ring(vec4 o, vec4 p, float flow) {
  if (p.w <= .004) return o;
  vec2 w = at / (p.x * 1.11), s = vec2(.713, .371);
  float d = length(w), an = atan(w.y, w.x) / 6.2832, st = N(vec2(an * 2. + s.x, d * .22 - flow + s.y)).r * .6 + N(vec2(an * 5. + s.y, d * .16 - flow * 2.)).r * .4, q = d + (N(vec2(an * 2. + s.x, .3 + flow)).r - .5) * .05;
  float l = exp(-pow((q - .9) / p.y, 2.)) * (.62 + .5 * st), l2 = exp(-pow((q - .9) / (p.y * 3.6), 2.)), tr = pow(clamp((q - (.9 - p.z * 1.5)) / (p.z * 1.5), 0., 1.), 1.6) * smoothstep(.94, .88, q) * (.12 + 1.05 * smoothstep(.34, .70, st));
  float a = clamp(l * .85 + l2 * .30 + tr * .78, 0., 1.) * smoothstep(1., .96, d);
  return lay(o, ramp(.7 * .60 + .40 * l - .16 * (1. - tr) * (1. - l)), a * p.w, .4);
}
void main() {
  float g = length(at / 1.8125);
  vec4 o = vec4(ramp(.6) * fc.y, fc.y);
  o = lay(o, ramp(.35), exp(-g * g * 4.2) * smoothstep(1., .7, g) * fc.x, .6);
  finalColor = ring(ring(o, fa, fc.z), fb, fc.w) * texture(uTex, uv).a;
}`;

const STRIDE = 16;
export class AuraMesh {
  readonly mesh: Mesh<Geometry, Shader>;
  private readonly data = new Float32Array(STRIDE * 4);
  private readonly buffer: Buffer;
  private readonly geometry: Geometry;
  private readonly shader: Shader;
  private tex: Texture | null = null;
  constructor() {
    for (let i = 0; i < 4; i++) {
      const u = i & 1, v = i >> 1;
      this.data.set([PIC_X + (u - 0.5) * PIC_W, PIC_Y + (v - 0.5) * PIC_H, u, v], i * STRIDE);
    }
    this.buffer = new Buffer({ data: this.data, usage: BufferUsage.VERTEX | BufferUsage.COPY_DST, shrinkToFit: false });
    const at = (offset: number, format: 'float32x2' | 'float32x4'): { buffer: Buffer; format: typeof format; stride: number; offset: number } => ({ buffer: this.buffer, format, stride: STRIDE * 4, offset: offset * 4 });
    this.geometry = new Geometry({
      attributes: { aPosition: at(0, 'float32x2'), aUV: at(2, 'float32x2'), aA: at(4, 'float32x4'), aB: at(8, 'float32x4'), aC: at(12, 'float32x4') },
      indexBuffer: new Uint16Array([0, 1, 2, 1, 3, 2]),
    });
    this.shader = Shader.from({ gl: { vertex: VERT, fragment: FRAG }, resources: { uTex: Texture.WHITE.source, uNz: noiseSource() } });
    this.mesh = new Mesh({ geometry: this.geometry, shader: this.shader });
    this.mesh.visible = false;
  }
  link(renderer: Renderer): void { linkShader(renderer, this.shader); }
  /** Give it the outline of his card (`paintCard(card, true)`), sent to the GPU now so the frame that first draws it does not pay. */
  setCard(outline: HTMLCanvasElement | null, renderer: Renderer | null): void {
    const old = this.tex;
    this.tex = outline ? Texture.from(outline, true) : null;
    this.shader.resources.uTex = (this.tex ?? Texture.WHITE).source;
    old?.destroy(true); // only once the shader has let go of it: a source destroyed while bound kills the shader's bindings
    if (!this.tex) return;
    const system = (renderer as unknown as { texture?: { initSource?: (s: unknown) => void } } | null)?.texture;
    try { system?.initSource?.(this.tex.source); } catch { /* a lost context: the first draw uploads it */ }
  }
  draw(x: number, y: number, s: number, aura: Aura): void {
    this.mesh.visible = this.tex !== null && (aura.glow > 0.004 || aura.flush > 0.004 || aura.a.alpha > 0.004 || aura.b.alpha > 0.004);
    if (!this.mesh.visible) return;
    this.mesh.position.set(x, y);
    this.mesh.scale.set(s);
    const { a, b } = aura;
    for (let i = 0; i < 4; i++) this.data.set([a.r, a.line, a.trail, a.alpha, b.r, b.line, b.trail, b.alpha, aura.glow, aura.flush, a.flow, b.flow], i * STRIDE + 4);
    this.buffer.update();
  }
  clear(): void { this.mesh.visible = false; this.setCard(null, null); }
  /** Never frees the GL program (see `shaderPool.ts`). */
  destroy(): void { this.clear(); this.mesh.destroy(); this.geometry.destroy(true); this.shader.destroy(false); }
}
