/**
 * THANE'S GREAT SWORD, cut from his own painting (`greatsword.webp`), as ONE instanced draw: its soft shadow on the table, the
 * light streaming off the blade, and the steel itself heating from the hilt to the point. Everything that is true of the
 * sword at one moment is in `SwordPose` (`clangDraw.ts`); this file only draws it.
 */
import { Buffer, BufferUsage, Geometry, ImageSource, Mesh, Shader, Texture, type Renderer, type TextureSource } from 'pixi.js';
import { linkShader } from '../fx/shaderPool';
import { glslColour, HOLY_GOLD, noiseSource } from '../felFire/fireMesh';
import type { SwordPose } from './clangDraw';
import swordUrl from './greatsword.webp';

/** The picture: 892 x 216, the pommel 54 px in, 788 px from pommel to point. He holds it a tenth of the way along. */
const IMG = { w: 892, h: 216, pommel: 54, length: 788, hold: 0.1 } as const;
/** Two swings can overlap (a Gilded Thane), three pictures each. */
const MAX_QUADS = 6, STRIDE = 12;

const VERT = /* glsl */ `#version 300 es
precision highp float;
in vec2 aPosition; in vec4 aA; in vec4 aB; in vec4 aC;
uniform mat3 uProjectionMatrix;
uniform mat3 uWorldTransformMatrix;
uniform mat3 uTransformMatrix;
out vec2 uv; flat out vec4 b; flat out vec4 c;
void main() {
  uv = aPosition * .5 + .5; b = aB; c = aC;
  vec2 z = aPosition * aA.zw; float s = sin(aB.x), k = cos(aB.x);
  gl_Position = vec4((uProjectionMatrix * uWorldTransformMatrix * uTransformMatrix * vec3(aA.xy + vec2(z.x * k - z.y * s, z.x * s + z.y * k), 1.)).xy, 0., 1.);
}`;
const C = HOLY_GOLD.ramp.map(glslColour);
/** b = turn, seed or flow, glint, heat. c = alpha, how white, the shadow's blur, and which picture: 0 shadow, 1 light, 2 steel. */
const FRAG = /* glsl */ `#version 300 es
precision highp float;
in vec2 uv; flat in vec4 b; flat in vec4 c;
uniform sampler2D uTex; uniform sampler2D uNz;
out vec4 finalColor;
vec3 ramp(float h) {
  h = clamp(h, 0., 1.) * 4.;
  vec3 r = mix(${C[0]}, ${C[1]}, smoothstep(0., 1., h));
  r = mix(r, ${C[2]}, smoothstep(1., 2., h)); r = mix(r, ${C[3]}, smoothstep(2., 3., h));
  return mix(r, ${C[4]}, smoothstep(3., 4., h));
}
void main() {
  float lit = b.w * 1.3 - .12;
  if (c.w < .5) { float a = textureLod(uTex, uv, c.z).a; finalColor = vec4(vec3(.045, .02, .015), 1.) * a * c.x; return; }
  if (c.w < 1.5) {
    vec2 q = (uv - .5) * vec2(1.22, 2.3) + .5; float fr = smoothstep(q.x - .10, q.x + .16, lit), n = texture(uNz, vec2(q.x * 1.5, q.y * .5 - b.z) + b.y).r;
    q.y += (n - .5) * .30;
    float a = textureLod(uTex, q, 4.2).a * .75 + textureLod(uTex, q, 5.3).a * .75;
    a *= smoothstep(.10, .75, a) * fr * (.45 + n) * c.x;
    vec2 e = smoothstep(vec2(0.), vec2(.06, .16), uv) * smoothstep(vec2(0.), vec2(.06, .16), 1. - uv);
    a = min(a * e.x * e.y * 1.35, 1.);
    finalColor = vec4(ramp(.36 + .48 * a) * a, a * .45); return;
  }
  vec4 t = texture(uTex, uv); vec3 u = t.rgb / max(t.a, .01); float l = dot(u, vec3(.35, .5, .15));
  if (b.w > 0.) {
    float n = texture(uNz, uv * vec2(1.6, .5) + vec2(-b.y, b.y * .3)).r, fr = smoothstep(uv.x - .10, uv.x + .16, lit + (n - .5) * .16);
    float gem = smoothstep(.12, .30, u.b - u.r), ed = smoothstep(.93, .45, t.a * textureLod(uTex, uv, 3.5).a);
    u = mix(u, ramp(.37 + .46 * l + .30 * (n - .40) + .60 * ed), fr * (1. - gem) * .96); u += gem * fr * vec3(.10, .30, .45);
    u += ramp(.85) * exp(-pow((uv.x - lit) / .05, 2.)) * .7 * step(b.w, .99);
  }
  u = mix(u, ramp(1.), c.y);
  float g = uv.x + (uv.y - .5) * .16 - b.z; u += ramp(.8) * (exp(-g * g * 900.) + .35 * exp(-pow(g + .07, 2.) * 2600.));
  finalColor = vec4(min(u, 1.), 1.) * t.a * c.x;
}`;

// The painting: loaded once, with mipmaps (its shadow and its light are blurred copies of it, read off the smaller ones).
let source: TextureSource | null = null;
let loading: Promise<TextureSource | null> | null = null;
export function loadSword(): Promise<TextureSource | null> {
  loading ??= (async () => {
    const img = new Image();
    img.decoding = 'async';
    img.src = swordUrl;
    try { await img.decode(); } catch { loading = null; return null; } // try again on the next play
    source = new ImageSource({ resource: img, autoGenerateMipmaps: true, scaleMode: 'linear', mipmapFilter: 'linear', autoGarbageCollect: false });
    return source;
  })();
  return loading;
}
/** Send it to the GPU now, so the first swing does not pay for that. */
export function uploadSword(renderer: Renderer): void {
  void loadSword().then((s) => {
    if (!s) return;
    const system = (renderer as unknown as { texture?: { initSource?: (x: unknown) => void } }).texture;
    try { system?.initSource?.(s); } catch { /* a lost context: the first draw uploads it */ }
  });
}

export class SwordMesh {
  readonly mesh: Mesh<Geometry, Shader>;
  private readonly data = new Float32Array(MAX_QUADS * STRIDE);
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
      attributes: { aPosition: { buffer: new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), format: 'float32x2' }, aA: at(0), aB: at(1), aC: at(2) },
      indexBuffer: new Uint16Array([0, 1, 2, 1, 3, 2]), instanceCount: 0,
    });
    this.shader = Shader.from({ gl: { vertex: VERT, fragment: FRAG }, resources: { uTex: Texture.WHITE.source, uNz: noiseSource() } });
    this.mesh = new Mesh({ geometry: this.geometry, shader: this.shader });
    this.mesh.visible = false;
  }
  link(renderer: Renderer): void { linkShader(renderer, this.shader); }
  private quad(x: number, y: number, w: number, h: number, rot: number, seed: number, glint: number, heat: number, alpha: number, white: number, blur: number, kind: number): void {
    if (alpha <= 0.004 || this.n >= MAX_QUADS) return;
    this.data.set([x, y, w, h, rot, seed, glint, heat, alpha, white, blur, kind], this.n * STRIDE);
    this.n += 1;
  }
  /** Draw these swords. All shadows first, so one sword never darkens another. A blade white from the blow throws none. */
  draw(swords: readonly SwordPose[]): void {
    if (source && this.bound !== source) { this.bound = source; this.shader.resources.uTex = source; }
    this.n = 0;
    const at = (s: SwordPose): { x: number; y: number; w: number; h: number } => {
      const k = s.len / IMG.length, d = (IMG.w / 2 - (IMG.pommel + IMG.length * IMG.hold) + 2) * k;
      return { x: s.x + Math.cos(s.rot) * d, y: s.y + Math.sin(s.rot) * d, w: (IMG.w / 2) * k, h: (IMG.h / 2) * k };
    };
    for (const s of swords) {
      const q = at(s);
      this.quad(q.x + 4 + 46 * s.lift, q.y + 6 + 66 * s.lift, q.w, q.h, s.rot, 0, 0, 0, s.alpha * (0.55 - 0.2 * s.lift) * Math.max(0, 1 - 1.5 * s.hot), 0, 1.5 + 2.6 * Math.min(1, s.lift), 0);
    }
    for (const s of swords) {
      const q = at(s);
      if (s.aura > 0.01) this.quad(q.x, q.y, q.w * 1.22, q.h * 2.3, s.rot, 0.2, s.flow, s.heat, s.alpha * s.aura, 0, 0, 1);
      this.quad(q.x, q.y, q.w, q.h, s.rot, 0.2, s.glint, s.heat, s.alpha, s.hot, 0, 2);
    }
    this.mesh.visible = this.n > 0 && this.bound !== null;
    if (!this.mesh.visible) return;
    this.geometry.instanceCount = this.n;
    this.buffer.update(this.n * STRIDE * 4);
  }
  clear(): void { this.n = 0; this.mesh.visible = false; }
  /** Never frees the GL program (see `shaderPool.ts`). */
  destroy(): void { this.mesh.destroy(); this.geometry.destroy(true); this.shader.destroy(false); }
}
