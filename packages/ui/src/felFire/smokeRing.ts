/**
 * THE RING OF SMOKE, one shape shared by every effect that rolls smoke out of a place (R-FX-SUMMON-DRAWN-01, the Echo skull). It is
 * uneven all the way round and thins into wisps as it goes. Pure: a line of shader text and two pictures a frame.
 */
import type { FireBuf } from './fireMesh';

/** The shape as kind `kind` of a fuel's `own` shader text (p = where its front is, 0 the middle to 1 the edge; how thick; how worn). */
export const smokeRingKind = (kind: number): string => /* glsl */ `
  else if (k == ${kind}) {
    vec2 bend = vec2(N(uv * .16 + s + p.x * .10).r, N(uv * .16 + s.yx + .37 - p.x * .08).g) - .5, e = uv + bend * (.05 + .34 * p.x);
    float r = length(e); vec2 way = e / max(r, .001);
    float n = N(way * .13 + vec2(r * .20 - p.x * .30) + s).r * .55 + N(uv * .34 + s - way * p.x * .16).g * .45, q = (r - p.x) / p.y;
    float body = exp(-q * q * (q > 0. ? 2.2 : .55)), wisp = smoothstep(.30 + .22 * p.z, .62 + .22 * p.z, n);
    a = body * mix(.30, 1., wisp) * (1. - p.z * (1. - wisp)) * smoothstep(1., .84, d); c = ramp(h * (.52 + .75 * n * body + .18 * wisp)); }`;

/** One sheet of the ring. `w`, `h`: half sizes of the picture; `f`: how far out its front is; `thick`; `worn`: 0 whole to 1 all holes. */
export function smokeSheet(e: FireBuf, kind: number, x: number, y: number, w: number, h: number, heat: number, alpha: number, add: number, seed: number, f: number, thick: number, worn: number): void {
  e.q(kind, x, y, w, h, 0, heat, alpha, add, seed, f, thick, worn);
}
