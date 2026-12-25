/**
 * THE PICTURES OF A SWAP: a card (or the painted portal), wound up round its middle as it is pulled in. One quad, one draw call each.
 */
import { Buffer, BufferUsage, Geometry, ImageSource, Mesh, Shader, Texture, type Renderer, type TextureSource } from 'pixi.js';
import { linkShader } from '../fx/shaderPool';
import type { CardPose } from './portalDraw';

const VERT = /* glsl */ `#version 300 es
precision highp float;
in vec2 aPosition; in vec4 aA; in vec4 aB; in vec4 aC;
uniform mat3 uProjectionMatrix;
uniform mat3 uWorldTransformMatrix;
uniform mat3 uTransformMatrix;
out vec2 uv; flat out vec4 b; flat out vec4 k;
void main() {
  uv = aPosition * .5 + .5; b = aB; k = aC;
  vec2 q = aPosition * aA.zw * .5; float c = cos(aB.x), s = sin(aB.x);
  gl_Position = vec4((uProjectionMatrix * uWorldTransformMatrix * uTransformMatrix * vec3(aA.xy + vec2(q.x * c - q.y * s, q.x * s + q.y * c), 1.)).xy, 0., 1.);
}`;
/** b = turn, twist, pinch, alpha. k = the light's colour and how much of it. */
const FRAG = /* glsl */ `#version 300 es
precision highp float;
in vec2 uv; flat in vec4 b; flat in vec4 k;
uniform sampler2D uTex;
out vec4 finalColor;
void main() {
  vec2 v = uv - vec2(.5, .48); float d = length(v) / .52;
  if (d < 1.) { float q = 1. - d * d; q *= q; v *= 1. - b.z * q; float a = b.y * q; v = mat2(cos(a), sin(a), -sin(a), cos(a)) * v; }
  vec4 c = texture(uTex, v + vec2(.5, .48));
  c.rgb = mix(c.rgb, k.rgb * c.a, k.a);
  finalColor = c * b.w;
}`;
const rgb = (c: string): [number, number, number] => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16) / 255) as [number, number, number];
const toGpu = (renderer: Renderer | null, s: unknown): void => {
  try { (renderer as unknown as { texture?: { initSource?: (x: unknown) => void } } | null)?.texture?.initSource?.(s); } catch { /* a lost context: the first draw uploads it */ }
};

export class PictureMesh {
  readonly mesh: Mesh<Geometry, Shader>;
  private readonly data = new Float32Array(12);
  private readonly buffer: Buffer;
  private readonly geometry: Geometry;
  private readonly shader: Shader;
  private own: Texture | null = null;
  private bound: TextureSource | null = null;
  constructor() {
    this.buffer = new Buffer({ data: this.data, usage: BufferUsage.VERTEX | BufferUsage.COPY_DST, shrinkToFit: false });
    const at = (i: number): { buffer: Buffer; format: 'float32x4'; stride: number; offset: number; instance: true } => ({ buffer: this.buffer, format: 'float32x4', stride: 48, offset: i * 16, instance: true });
    this.geometry = new Geometry({
      attributes: { aPosition: { buffer: new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), format: 'float32x2' }, aA: at(0), aB: at(1), aC: at(2) },
      indexBuffer: new Uint16Array([0, 1, 2, 1, 3, 2]), instanceCount: 1,
    });
    this.shader = Shader.from({ gl: { vertex: VERT, fragment: FRAG }, resources: { uTex: Texture.WHITE.source } });
    this.mesh = new Mesh({ geometry: this.geometry, shader: this.shader });
    this.mesh.visible = false;
  }
  link(renderer: Renderer): void { linkShader(renderer, this.shader); }
  /** This canvas is its own: let go of with the next one. */
  setCard(c: HTMLCanvasElement | null, renderer: Renderer | null): void {
    const old = this.own;
    this.own = c ? Texture.from(c, true) : null;
    this.shader.resources.uTex = this.bound = (this.own ?? Texture.WHITE).source;
    old?.destroy(true); // only once the shader has let go of it
    if (this.own) toGpu(renderer, this.own.source);
  }
  lend(s: TextureSource | null): void { if (s && this.bound !== s) this.shader.resources.uTex = this.bound = s; }
  put(x: number, y: number, w: number, h: number, p: CardPose | null, tint: string): void {
    this.mesh.visible = p !== null && p.al > 0.004 && this.bound !== null;
    if (!p || !this.mesh.visible) return;
    const [r, g, b] = rgb(tint);
    this.data.set([x, y, w * p.s, h * p.s, p.rot, p.twist, p.pinch, p.al, r, g, b, p.flash]);
    this.buffer.update();
  }
  hide(): void { this.mesh.visible = false; }
  /** Never frees the GL program (see `shaderPool.ts`). */
  destroy(): void { this.setCard(null, null); this.mesh.destroy(); this.geometry.destroy(true); this.shader.destroy(false); }
}

// ── the painted portals ──
const sources = new Map<string, TextureSource>();
export async function loadPortal(url: string, renderer: Renderer | null): Promise<void> {
  let s = sources.get(url);
  if (!s) {
    const img = new Image();
    img.decoding = 'async';
    img.src = url;
    try { await img.decode(); } catch { return; } // the next swap tries again
    s = sources.get(url) ?? new ImageSource({ resource: img, autoGenerateMipmaps: true, scaleMode: 'linear', mipmapFilter: 'linear', autoGarbageCollect: false });
    sources.set(url, s);
  }
  toGpu(renderer, s);
}
export const portalSource = (url: string): TextureSource | null => sources.get(url) ?? null;
