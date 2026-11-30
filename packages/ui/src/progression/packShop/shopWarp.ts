/**
 * THE PULSE'S WARP AURA (owner 2026-11-29: "pulse with a warping aura that goes out (look at how we do the warp effect in the
 * enter match animation when selecting a hero)"; R-PROG-PACK-21). A filter over the whole shop stage that bends it with the
 * hero-select ripple's ring (`locationReveal/heroRipple.ts` `ring()`, ported as it is): a refracting front with a fine
 * trailing ripple, a lit crest in the pack's colour, a darker trough behind it, and a softer echo ring. Radii and the centre
 * come from `warpRingInto` (shopMotion.ts) and the scene.
 *
 * Cost: one full-stage pass, ONLY while the pulse plays (`enabled` false otherwise, which Pixi skips outright). The program
 * is built once with the scene and kept (never destroyed apart from the scene), so the pulse never pays a compile.
 */
import { Filter, GlProgram, UniformGroup } from 'pixi.js';

export const WARP_VERT = `in vec2 aPosition;
out vec2 vTextureCoord;
uniform highp vec4 uInputSize;
uniform highp vec4 uOutputFrame;
uniform highp vec4 uOutputTexture;
void main(void) {
  vec2 position = aPosition * uOutputFrame.zw + uOutputFrame.xy;
  position.x = position.x * (2.0 / uOutputTexture.x) - 1.0;
  position.y = position.y * (2.0 * uOutputTexture.z / uOutputTexture.y) - uOutputTexture.z;
  gl_Position = vec4(position, 0.0, 1.0);
  vTextureCoord = aPosition * (uOutputFrame.zw * uInputSize.zw);
}`;

// highp on the frame uniforms: they are shared with the vertex stage (highp), and a precision that differs between the
// two stages fails the LINK (the stage then draws nothing: the whole shop vanished at the pulse, owner 2026-11-29)
export const WARP_FRAG = `in vec2 vTextureCoord;
out vec4 finalColor;
uniform sampler2D uTexture;
uniform highp vec4 uInputSize;
uniform highp vec4 uOutputFrame;
uniform vec2 uCentre;   // stage px
uniform float uH;       // stage height px (the ring's unit)
uniform vec4 uRing;     // r, strength, echo r, echo strength (stage heights)
uniform vec3 uTint;
vec2 ring(vec2 p, float r, float R0, float S0, out float crest, out float trough) {
  float x = r - R0;
  float body = x > 0. ? exp(-pow(x * 11., 2.)) : exp(-pow(x * 6.2, 2.));
  float rip = x < 0. ? sin(x * 38.) * exp(x * 6.) * .13 : 0.;
  crest = exp(-pow(x * 24., 2.)) + .30 * exp(-pow(x * 8., 2.));
  trough = x < 0. ? exp(-pow((x + .13) * 10., 2.)) : 0.;
  return p / r * (body + rip) * S0;
}
// (as pixi-filters' shockwave maps it: stage px <-> the input texture, kept inside the frame's own part of the texture)
vec4 at(vec2 px) { return texture(uTexture, clamp((px - uOutputFrame.xy) * uInputSize.zw, vec2(0.), uOutputFrame.zw * uInputSize.zw)); }
void main(void) {
  vec2 px = vTextureCoord * uInputSize.xy + uOutputFrame.xy;
  vec2 p = (px - uCentre) / uH;
  float r = length(p) + 1e-4, c1 = 0., t1 = 0., c2 = 0., t2 = 0.;
  vec2 ds = vec2(0.);
  if (uRing.y > .0004) ds += ring(p, r, uRing.x, uRing.y, c1, t1);
  if (uRing.w > .0004) ds += ring(p, r, uRing.z, uRing.w, c2, t2);
  vec2 v = uCentre + (p - ds) * uH, ca = ds * .035 * uH;
  vec4 c = at(v);
  if (dot(ds, ds) > 1e-7) { c.r = at(v - ca).r; c.b = at(v + ca).b; }
  c.rgb += uTint * (c1 * uRing.y * 8.5 + c2 * uRing.w * 9.) * (.30 + .95 * c.rgb) * c.a;
  c.rgb *= 1. - clamp(t1 * uRing.y * 7. + t2 * uRing.w * 6., 0., .55);
  finalColor = c;
}`;

export interface ShopWarp {
  filter: Filter;
  /** Centre (stage px), the stage height (px), the rings from `warpRingInto` and the tint (0xRRGGBB). */
  set(cx: number, cy: number, h: number, r: number, s: number, r2: number, s2: number, tint: number): void;
}

export function createShopWarp(): ShopWarp {
  const uniforms = new UniformGroup({
    uCentre: { value: new Float32Array([0, 0]), type: 'vec2<f32>' },
    uH: { value: 1, type: 'f32' },
    uRing: { value: new Float32Array([-1, 0, -1, 0]), type: 'vec4<f32>' },
    uTint: { value: new Float32Array([1, 0.85, 0.5]), type: 'vec3<f32>' },
  });
  const filter = new Filter({ glProgram: GlProgram.from({ vertex: WARP_VERT, fragment: WARP_FRAG, name: 'shop-warp' }), resources: { warpUniforms: uniforms } });
  filter.enabled = false;
  const u = uniforms.uniforms as { uCentre: Float32Array; uH: number; uRing: Float32Array; uTint: Float32Array };
  return {
    filter,
    set(cx, cy, h, r, s, r2, s2, tint) {
      u.uCentre[0] = cx; u.uCentre[1] = cy;
      u.uH = Math.max(1, h);
      u.uRing[0] = r; u.uRing[1] = s; u.uRing[2] = r2; u.uRing[3] = s2;
      u.uTint[0] = ((tint >> 16) & 255) / 255; u.uTint[1] = ((tint >> 8) & 255) / 255; u.uTint[2] = (tint & 255) / 255;
      uniforms.update();
    },
  };
}
