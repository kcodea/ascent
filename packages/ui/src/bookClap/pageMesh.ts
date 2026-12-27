/**
 * THE PAGES OF FRONT TO BACK'S BOOK (R-FX-FRONT-TO-BACK-01): every page in a play, bent or flying, in one instanced draw. The four painted
 * pages (written and plain, left and right) sit side by side in one picture.
 */
import { Buffer, BufferUsage, Geometry, ImageSource, Mesh, Shader, Texture, type Renderer, type TextureSource } from 'pixi.js';
import { linkShader } from '../fx/shaderPool';
import pagesUrl from './bookPages.webp';

export const PAGE = { writtenL: 0, writtenR: 1, plainL: 2, plainR: 3 } as const;
/** The picture: four pages of `PW` x `PH`, with an empty `GAP` round each. */
const PW = 300, PH = 372, GAP = 8, AW = 4 * (PW + GAP) + GAP, AH = PH + 2 * GAP;
const STRIDE = 16;
/** The great book mid run is near 300; three claps' loose pages on top of that still fit. */
export const PAGES_MAX = 700;

/** This frame's pieces of page. Written from empty every frame. */
export class PageBuf {
  readonly v = new Float32Array(STRIDE * PAGES_MAX);
  n = 0;
  reset(): void { this.n = 0; }
  /** One piece: its near edge (top, bottom), its far edge (top, bottom), which page, how far across it (0..1), how lit, and its alphas. */
  put(ax: number, ay: number, bx: number, by: number, cx: number, cy: number, dx: number, dy: number, page: number, u0: number, u1: number, light: number, a0: number, a1: number): void {
    if (this.n >= PAGES_MAX) return;
    const v = this.v, o = this.n++ * STRIDE, x = GAP + page * (PW + GAP);
    v[o] = ax; v[o + 1] = ay; v[o + 2] = bx; v[o + 3] = by; v[o + 4] = cx; v[o + 5] = cy; v[o + 6] = dx; v[o + 7] = dy;
    v[o + 8] = (x + u0 * PW) / AW; v[o + 9] = (x + u1 * PW) / AW; v[o + 10] = GAP / AH; v[o + 11] = (GAP + PH) / AH;
    v[o + 12] = light; v[o + 13] = a0; v[o + 14] = a1;
  }
}

const VERT = /* glsl */ `#version 300 es
precision highp float;
in vec2 aPosition; in vec4 aA; in vec4 aB; in vec4 aC; in vec4 aD;
uniform mat3 uProjectionMatrix;
uniform mat3 uWorldTransformMatrix;
uniform mat3 uTransformMatrix;
out vec2 uv; out vec2 k;
void main() {
  vec2 e = mix(aA.xy, aA.zw, aPosition.y), f = mix(aB.xy, aB.zw, aPosition.y);
  uv = vec2(mix(aC.x, aC.y, aPosition.x), mix(aC.z, aC.w, aPosition.y));
  k = vec2(aD.x, mix(aD.y, aD.z, aPosition.x));
  gl_Position = vec4((uProjectionMatrix * uWorldTransformMatrix * uTransformMatrix * vec3(mix(e, f, aPosition.x), 1.)).xy, 0., 1.);
}`;
const FRAG = /* glsl */ `#version 300 es
precision highp float;
in vec2 uv; in vec2 k;
uniform sampler2D uTex;
out vec4 finalColor;
void main() { vec4 c = texture(uTex, uv); finalColor = vec4(mix(c.rgb, vec3(c.a), k.x), c.a) * k.y; }`;

let source: TextureSource | null = null, loading: Promise<void> | null = null;
/** The painted pages, once. The next cast tries again if they did not come. */
export function loadPages(): Promise<void> {
  return (loading ??= (async () => {
    const img = new Image();
    img.decoding = 'async'; img.src = pagesUrl;
    try { await img.decode(); source = new ImageSource({ resource: img, autoGenerateMipmaps: true, scaleMode: 'linear', mipmapFilter: 'linear', autoGarbageCollect: false }); } catch { loading = null; }
  })());
}
export const pagesReady = (): boolean => source !== null;

export class PageMesh {
  readonly buf = new PageBuf();
  readonly mesh: Mesh<Geometry, Shader>;
  private readonly inst: Buffer;
  private readonly geometry: Geometry;
  private readonly shader: Shader;
  private bound: TextureSource | null = null;
  constructor() {
    this.inst = new Buffer({ data: this.buf.v, usage: BufferUsage.VERTEX | BufferUsage.COPY_DST, shrinkToFit: false });
    const at = (i: number): { buffer: Buffer; format: 'float32x4'; stride: number; offset: number; instance: true } => ({ buffer: this.inst, format: 'float32x4', stride: STRIDE * 4, offset: i * 16, instance: true });
    this.geometry = new Geometry({
      attributes: { aPosition: { buffer: new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), format: 'float32x2' }, aA: at(0), aB: at(1), aC: at(2), aD: at(3) },
      indexBuffer: new Uint16Array([0, 1, 2, 1, 3, 2]), instanceCount: 0,
    });
    this.shader = Shader.from({ gl: { vertex: VERT, fragment: FRAG }, resources: { uTex: Texture.WHITE.source } });
    this.mesh = new Mesh({ geometry: this.geometry, shader: this.shader });
    this.mesh.visible = false;
  }
  link(renderer: Renderer): void {
    linkShader(renderer, this.shader);
    void loadPages().then(() => { try { if (source) (renderer as unknown as { texture?: { initSource?: (x: unknown) => void } }).texture?.initSource?.(source); } catch { /* a lost context: the first draw uploads it */ } });
  }
  commit(): void {
    if (source && this.bound !== source) this.shader.resources.uTex = this.bound = source;
    const { n } = this.buf;
    this.mesh.visible = n > 0 && this.bound !== null;
    if (!this.mesh.visible) return;
    this.geometry.instanceCount = n;
    this.inst.update(n * STRIDE * 4);
  }
  clear(): void { this.buf.reset(); this.mesh.visible = false; }
  /** Never frees the GL program (see `shaderPool.ts`). */
  destroy(): void { this.mesh.destroy(); this.geometry.destroy(true); this.shader.destroy(false); }
}
