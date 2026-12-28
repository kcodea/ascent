/**
 * THE AVENGE MEDALLION ITSELF, drawn while it moves (R-FX-AVENGE-FIST-01): the game's own fist picture, silver as the card wears it or in
 * its own gold, with the small shadow the card gives it. One instanced draw for every fist on screen. The card's Attack and Health stay in
 * front of it: they are cut out of it (`keep`).
 */
import { Buffer, BufferUsage, Geometry, ImageSource, Mesh, Shader, Texture, type Renderer, type TextureSource } from 'pixi.js';
import { linkShader } from '../fx/shaderPool';

const STRIDE = 16, MAX = 16;
/** The quad is this much larger than the picture, for its shadow. */
const ROOM = 1.24;
const VERT = /* glsl */ `#version 300 es
precision highp float;
in vec2 aPosition; in vec4 aA; in vec4 aB; in vec4 aC; in vec4 aD;
uniform mat3 uProjectionMatrix;
uniform mat3 uWorldTransformMatrix;
uniform mat3 uTransformMatrix;
out vec2 uv; out vec2 at; flat out vec3 look; flat out vec3 ka; flat out vec3 kb;
void main() {
  float c = cos(aA.w), s = sin(aA.w); vec2 z = aPosition * aA.z * ${(ROOM / 2).toFixed(3)};
  uv = aPosition * ${(ROOM / 2).toFixed(3)} + .5; look = aB.xyz; ka = aC.xyz; kb = aD.xyz;
  at = aA.xy + vec2(z.x * c - z.y * s, z.x * s + z.y * c);
  gl_Position = vec4((uProjectionMatrix * uWorldTransformMatrix * uTransformMatrix * vec3(at, 1.)).xy, 0., 1.);
}`;
/** look = how gold, how white, alpha. */
const FRAG = /* glsl */ `#version 300 es
precision highp float;
in vec2 uv; in vec2 at; flat in vec3 look; flat in vec3 ka; flat in vec3 kb;
uniform sampler2D uTex;
out vec4 finalColor;
float room(vec2 p) { vec2 e = smoothstep(vec2(-.012), vec2(.012), p) * smoothstep(vec2(1.012), vec2(.988), p); return e.x * e.y; }
float off(vec3 k) { return k.z <= 0. ? 1. : smoothstep(.96, 1.03, length(at - k.xy) / k.z); }
void main() {
  vec4 c = texture(uTex, uv) * room(uv);
  c.rgb = mix(c.rgb, mix(c.rgb, vec3(dot(c.rgb, vec3(.2126, .7152, .0722))), .71), 1. - look.x);
  c.rgb = mix(c.rgb, vec3(1., .97, .87) * c.a, look.y);
  vec2 su = uv - vec2(0., .030);
  float sh = (textureLod(uTex, su, 2.5).a * .6 + textureLod(uTex, su, 3.5).a * .4) * room(su);
  finalColor = vec4(c.rgb, c.a + sh * (1. - c.a)) * look.z * off(ka) * off(kb);
}`;

let source: TextureSource | null = null;
let loading: Promise<TextureSource | null> | null = null;
/** The picture, decoded. The same file the card shows, so nothing new is downloaded. */
export function loadFist(): Promise<TextureSource | null> {
  loading ??= (async () => {
    const img = new Image();
    img.decoding = 'async';
    img.src = `${import.meta.env.BASE_URL}medallions/avenge.webp`;
    try { await img.decode(); } catch { loading = null; return null; } // try again on the next Avenge
    source = new ImageSource({ resource: img, autoGenerateMipmaps: true, scaleMode: 'linear', mipmapFilter: 'linear', autoGarbageCollect: false });
    return source;
  })();
  return loading;
}
/** Send it to the GPU now, so the first Avenge does not pay for that. */
export function uploadFist(renderer: Renderer): void {
  void loadFist().then((s) => {
    const system = (renderer as unknown as { texture?: { initSource?: (x: unknown) => void } }).texture;
    try { if (s) system?.initSource?.(s); } catch { /* a lost context: the first draw uploads it */ }
  });
}
export const fistReady = (): boolean => source !== null;

/** A number the fist stays behind: x, y, radius. */
export type Keep = readonly [number, number, number];
const NONE: Keep = [0, 0, 0];

export class FistMesh {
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
      attributes: { aPosition: { buffer: new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), format: 'float32x2' }, aA: at(0), aB: at(1), aC: at(2), aD: at(3) },
      indexBuffer: new Uint16Array([0, 1, 2, 1, 3, 2]), instanceCount: 0,
    });
    this.shader = Shader.from({ gl: { vertex: VERT, fragment: FRAG }, resources: { uTex: Texture.WHITE.source } });
    this.mesh = new Mesh({ geometry: this.geometry, shader: this.shader });
    this.mesh.visible = false;
  }
  link(renderer: Renderer): void { linkShader(renderer, this.shader); }
  reset(): void { this.n = 0; }
  /** One fist, its picture `size` across. */
  put(x: number, y: number, size: number, rot: number, gold: number, flash: number, alpha: number, a: Keep = NONE, b: Keep = NONE): void {
    if (alpha <= 0.004 || this.n >= MAX) return;
    this.data.set([x, y, size, rot, gold, flash, alpha, 0, a[0], a[1], a[2], 0, b[0], b[1], b[2], 0], this.n * STRIDE);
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
