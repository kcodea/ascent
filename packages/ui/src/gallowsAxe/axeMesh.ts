/**
 * GALLOWS' OWN AXE, cut out of his painting (`axe.webp`), as one instanced draw: the axe, the ghosts behind it in flight, and the axe
 * standing in a card with its blade buried. Where it is at one moment is decided in `axeDraw.ts`; this file only draws it.
 */
import { Buffer, BufferUsage, Geometry, ImageSource, Mesh, Shader, Texture, type Renderer, type TextureSource } from 'pixi.js';
import { linkShader } from '../fx/shaderPool';
import axeUrl from './axe.webp';

const STRIDE = 8, MAX = 24;
const VERT = /* glsl */ `#version 300 es
precision highp float;
in vec2 aPosition; in vec4 aA; in vec4 aB;
uniform mat3 uProjectionMatrix;
uniform mat3 uWorldTransformMatrix;
uniform mat3 uTransformMatrix;
out vec2 uv; flat out vec4 d;
void main() {
  float c = cos(aA.w), s = sin(aA.w); vec2 z = aPosition * aA.z * .5;
  uv = aPosition * .5 + .5; d = aB;
  gl_Position = vec4((uProjectionMatrix * uWorldTransformMatrix * uTransformMatrix * vec3(aA.xy + vec2(z.x * c - z.y * s, z.x * s + z.y * c), 1.)).xy, 0., 1.);
}`;
/** d = alpha, how white, where the shine is, how much of the blade shows (2 = all of it). */
const FRAG = /* glsl */ `#version 300 es
precision highp float;
in vec2 uv; flat in vec4 d;
uniform sampler2D uTex;
out vec4 finalColor;
void main() {
  vec4 c = texture(uTex, uv);
  float bur = d.w - dot(uv - .5, vec2(.7071));
  c *= smoothstep(0., .006, bur); c.rgb *= mix(.25, 1., smoothstep(0., .075, bur));
  c.rgb = mix(c.rgb, vec3(c.a), d.y);
  float b = uv.x * .8 + uv.y * .62 - d.z;
  c.rgb += c.a * vec3(.80, .78, 1.) * (exp(-b * b * 70.) * .55 + exp(-(b + .17) * (b + .17) * 1500.) * .5);
  finalColor = vec4(min(c.rgb, vec3(c.a)), c.a) * d.x;
}`;

let source: TextureSource | null = null;
let loading: Promise<TextureSource | null> | null = null;
export function loadAxe(): Promise<TextureSource | null> {
  loading ??= (async () => {
    const img = new Image();
    img.decoding = 'async';
    img.src = axeUrl;
    try { await img.decode(); } catch { loading = null; return null; } // try again on the next throw
    source = new ImageSource({ resource: img, autoGenerateMipmaps: true, scaleMode: 'linear', mipmapFilter: 'linear', autoGarbageCollect: false });
    return source;
  })();
  return loading;
}
/** Send it to the GPU now, so the first throw does not pay for that. */
export function uploadAxe(renderer: Renderer): void {
  void loadAxe().then((s) => {
    if (!s) return;
    const system = (renderer as unknown as { texture?: { initSource?: (x: unknown) => void } }).texture;
    try { system?.initSource?.(s); } catch { /* a lost context: the first draw uploads it */ }
  });
}

/** No shine on it, and the whole axe showing. */
export const NO_SHINE = -9, WHOLE = 2;

export class AxeMesh {
  readonly mesh: Mesh<Geometry, Shader>;
  private readonly data = new Float32Array(MAX * STRIDE);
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
      attributes: { aPosition: { buffer: new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), format: 'float32x2' }, aA: at(0), aB: at(1) },
      indexBuffer: new Uint16Array([0, 1, 2, 1, 3, 2]), instanceCount: 0,
    });
    this.shader = Shader.from({ gl: { vertex: VERT, fragment: FRAG }, resources: { uTex: Texture.WHITE.source } });
    this.mesh = new Mesh({ geometry: this.geometry, shader: this.shader });
    this.mesh.visible = false;
  }
  link(renderer: Renderer): void { linkShader(renderer, this.shader); }
  reset(): void { this.n = 0; }
  /** One axe `size` across, turned by `rot`, with the point `px`, `py` of its picture (0..1) on x, y. */
  pin(x: number, y: number, size: number, px: number, py: number, rot: number, alpha: number, flash: number, shine = NO_SHINE, shows = WHOLE): void {
    if (alpha <= 0.004 || this.n >= MAX) return;
    const c = Math.cos(rot), s = Math.sin(rot), dx = (px - 0.5) * size, dy = (py - 0.5) * size;
    this.data.set([x - dx * c + dy * s, y - dx * s - dy * c, size, rot, alpha, flash, shine, shows], this.n * STRIDE);
    this.n += 1;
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
