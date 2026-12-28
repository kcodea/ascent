/**
 * THE ECHO SKULL, the two pictures: the skull, and a dying card as it is drawn into it. One picture is one draw call, the same shader
 * for both, so linking it once at boot covers every Echo.
 */
import { Buffer, BufferUsage, CanvasSource, Geometry, Mesh, Shader, Texture, UniformGroup, type Renderer } from 'pixi.js';
import { linkShader } from '../fx/shaderPool';
import { glslColour, noiseSource } from '../felFire/fireMesh';
import { ECHO_PURPLE } from './echoFuel';

const VERT = /* glsl */ `#version 300 es
precision highp float;
in vec2 aPosition; in vec2 aUV; in vec4 aFx;
uniform mat3 uProjectionMatrix;
uniform mat3 uWorldTransformMatrix;
uniform mat3 uTransformMatrix;
out vec2 uv; out vec2 at; flat out vec4 fx;
void main() { uv = aUV; at = aPosition; fx = aFx; gl_Position = vec4((uProjectionMatrix * uWorldTransformMatrix * uTransformMatrix * vec3(aPosition, 1.)).xy, 0., 1.); }`;
const C = ECHO_PURPLE.ramp.map(glslColour);
/**
 * fx = alpha, flash, how eaten away it is, how far into the skull it has been drawn (0: this is the skull; a card at rest is .0001).
 *
 * Drawn in: each point looks for its colour further out than it is, more so the later it gets, so the picture runs toward the skull
 * and turns a little as it goes. It is read eight times along that way (the smear), and thins out from the rim inward in soft holes.
 * The holes it has already are looked up where its colour is, so they go in with it.
 */
const FRAG = /* glsl */ `#version 300 es
precision highp float;
in vec2 uv; in vec2 at; flat in vec4 fx;
uniform sampler2D uTex; uniform sampler2D uNz; uniform vec4 uHoles[2];
out vec4 finalColor;
vec3 ramp(float h) {
  h = clamp(h, 0., 1.) * 4.;
  vec3 r = mix(${C[0]}, ${C[1]}, smoothstep(0., 1., h));
  r = mix(r, ${C[2]}, smoothstep(1., 2., h)); r = mix(r, ${C[3]}, smoothstep(2., 3., h));
  return mix(r, ${C[4]}, smoothstep(3., 4., h));
}
const vec2 MID = vec2(.5, .455), OVAL = vec2(.83, 1.);
void main() {
  vec4 c; float g = fx.w; vec2 own = uv;
  if (g > .0002) {
    vec2 q = (uv - MID) * OVAL; float r = length(q); vec2 way = q / max(r, .0001);
    float slow = smoothstep(.35, .65, (texture(uNz, way * .16).r + texture(uNz, way * .16 + vec2(.05, .02)).r + texture(uNz, way * .16 - vec2(.02, .05)).r) / 3.);
    float from = r / max(.05, 1. - g * (.34 + .42 * slow) - .20 * g * g), turn = g * g * 1.3 * (1. - smoothstep(0., .5, r)), co = cos(turn), si = sin(turn);
    way = vec2(way.x * co - way.y * si, way.x * si + way.y * co); own = MID + way * from / OVAL;
    c = vec4(0.); float thin = g * 1.10 - .14;
    for (int i = 0; i < 8; i++) {
      float t = float(i) / 7., rr = from * (1. + t * g * .85); vec2 u = MID + way * rr / OVAL;
      if (u.x < 0. || u.x > 1. || u.y < 0. || u.y > 1.) continue;
      float n = texture(uNz, way * rr * .55).r * .65 + texture(uNz, way * rr * 1.3 + .4).g * .35, keep = smoothstep(.25, .75, n) * .62 + (1. - clamp(rr / .47, 0., 1.)) * .46;
      c += textureLod(uTex, u, g * 2.) * smoothstep(thin, thin + .22, keep) * (1. - t * .5);
    }
    c = min(c / 6. * (1. + g * .5), 1.);
    float l = dot(c.rgb, vec3(.35, .5, .15)) / max(c.a, .02);
    c.rgb = mix(c.rgb, ramp(.40 + .45 * l) * c.a, clamp(g * 1.5, 0., .88));
  } else c = texture(uTex, uv);
  c.rgb = mix(c.rgb, ramp(.75 + .25 * fx.y) * c.a, fx.y);
  if (fx.z > 0.) {
    float s = g > 0. ? .37 : 0., n = textureLod(uNz, own * .55 + s, 0.).r * .65 + textureLod(uNz, own * 1.7 + s, 0.).g * .35, e = fx.z * 1.25 - .12;
    c.rgb = mix(c.rgb, ramp(.78) * c.a, 1. - smoothstep(e + .02, e + .16, n)); c *= smoothstep(e, e + .05, n);
  }
  float a = fx.x;
  for (int i = 0; i < 2; i++) { vec4 o = uHoles[i]; if (o.z <= 0.) break; a *= max(o.w, smoothstep(o.z * .94, o.z * 1.08, distance(at, o.xy))); }
  finalColor = c * a;
}`;

export interface Look { alpha: number; flash: number; er: number; in: number }
export class EchoPicture {
  readonly mesh: Mesh<Geometry, Shader>;
  private readonly data = new Float32Array(4 * 6);
  private readonly buffer: Buffer;
  private readonly geometry: Geometry;
  private readonly shader: Shader;
  private own: Texture | null = null;
  private ready = false;
  /** `holes`: the places it is never drawn on (`FireLayer.holes`, shared, so they are set once). */
  constructor(holes: Float32Array) {
    this.buffer = new Buffer({ data: this.data, usage: BufferUsage.VERTEX | BufferUsage.COPY_DST, shrinkToFit: false });
    this.geometry = new Geometry({
      attributes: {
        aPosition: { buffer: this.buffer, format: 'float32x2', stride: 24, offset: 0 }, aFx: { buffer: this.buffer, format: 'float32x4', stride: 24, offset: 8 },
        aUV: { buffer: new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), format: 'float32x2' },
      },
      indexBuffer: new Uint16Array([0, 1, 2, 1, 3, 2]),
    });
    this.shader = Shader.from({ gl: { vertex: VERT, fragment: FRAG }, resources: { uTex: Texture.WHITE.source, uNz: noiseSource(), holes: new UniformGroup({ uHoles: { value: holes, type: 'vec4<f32>', size: 2 } }) } });
    this.mesh = new Mesh({ geometry: this.geometry, shader: this.shader });
    this.mesh.visible = false;
  }
  link(renderer: Renderer): void { linkShader(renderer, this.shader); }
  /** Show a picture that is shared and never let go of (the skull). */
  share(source: CanvasSource): void { this.shader.resources.uTex = source; this.ready = true; }
  /** Give it a picture of its own (null: let go of it) and send it to the GPU before the frame that first draws it. */
  set(picture: HTMLCanvasElement | null, renderer: Renderer | null): void {
    const old = this.own;
    this.own = picture ? new Texture({ source: new CanvasSource({ resource: picture, autoGenerateMipmaps: true, scaleMode: 'linear', mipmapFilter: 'linear' }) }) : null;
    this.ready = this.own !== null;
    this.shader.resources.uTex = (this.own ?? Texture.WHITE).source;
    old?.destroy(true); // only once the shader has let go of it
    if (this.own) upload(renderer, this.own.source);
  }
  /** Draw it `w` by `h` (half sizes) round (x, y), turned `rot`. */
  draw(x: number, y: number, w: number, h: number, rot: number, p: Look | null): void {
    this.mesh.visible = this.ready && p !== null && p.alpha > 0.003;
    if (!this.mesh.visible || !p) return;
    const d = this.data, co = Math.cos(rot), si = Math.sin(rot);
    for (let i = 0; i < 4; i++) {
      const o = i * 6, dx = i & 1 ? w : -w, dy = i & 2 ? h : -h;
      d[o] = x + dx * co - dy * si; d[o + 1] = y + dx * si + dy * co;
      d[o + 2] = p.alpha; d[o + 3] = p.flash; d[o + 4] = p.er; d[o + 5] = p.in;
    }
    this.buffer.update();
  }
  clear(): void { this.mesh.visible = false; }
  /** Never frees the GL program (see `shaderPool.ts`). */
  destroy(): void { this.clear(); this.shader.resources.uTex = Texture.WHITE.source; this.own?.destroy(true); this.mesh.destroy(); this.geometry.destroy(true); this.shader.destroy(false); }
}

export function upload(renderer: Renderer | null, source: unknown): void {
  const system = (renderer as unknown as { texture?: { initSource?: (s: unknown) => void } } | null)?.texture;
  try { system?.initSource?.(source); } catch { /* a lost context: the first draw uploads it */ }
}
