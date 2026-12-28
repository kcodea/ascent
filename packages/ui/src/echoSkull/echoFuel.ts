/** ECHO PURPLE (R-FX-ECHO-SKULL-01): the fire surface in the skull's own purple, with three shapes of its own. */
import { K, type Fuel } from '../felFire/fireMesh';
import { smokeRingKind } from '../felFire/smokeRing';

/** A ring of smoke, uneven all the way round (a picture; p = where its front is, 0 the middle to 1 the edge; how thick; how worn).
 *  A thin bright strand (a ribbon; p1 length, p2 flow). A soft band of haze with no line in it (a ribbon; p1 length, p2 drift). */
export const RING = K.AURA, STRAND = K.SILK, HAZE = K.WAVE;
const KINDS = /* glsl */ `${smokeRingKind(RING)}
  else if (k == ${STRAND}) { float y = abs(uv.y), run = .55 + .75 * smoothstep(.45, .75, N(vec2(uv.x * p.y - p.z, seed * .37)).r), core = exp(-y * y * 26.), halo = exp(-y * y * 4.5) * smoothstep(1., .6, y); a = min((core + halo * .42) * run, 1.); c = ramp(h * .55 + .45 * core * run); }
  else if (k == ${HAZE}) { float x = uv.x * p.y, n = N(vec2(x * .045 - p.z, .3 + s.y + uv.y * .05)).r * .6 + N(vec2(x * .10 + p.z * 1.4, .7 + s.x - uv.y * .07)).g * .4, y = uv.y + (n - .5) * .35, e = exp(-y * y * 4.2) * smoothstep(1., .55, abs(uv.y));
    a = e * smoothstep(0., .35, uv.x) * smoothstep(1., .65, uv.x) * (.55 + .75 * smoothstep(.3, .7, n)); c = ramp(h * (.80 + .35 * e)); }`;
export const ECHO_PURPLE: Fuel = { ramp: ['#241040', '#6b45a6', '#b478f0', '#cfa9fe', '#f6eeff'], dark: 'vec3(.14, .06, .25)', own: KINDS, holes: 2 };
