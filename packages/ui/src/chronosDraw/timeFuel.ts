/**
 * CHRONOS, DRAWING IN TIME (R-CHRONOS-DRAW-01): the light it is drawn in. The concept's soft "gem" blue (pale, so it never reads
 * as Ward), and three shapes of its own, compiled only into this effect's program (`Fuel.own`):
 *   12 HAZE  a soft haze along a path with no line in it (a ribbon: p.y = length, p.z = drift);
 *   16 SHOCK a fine ring with streaked light behind it (p = line, trail, turn), the holy fire's ring;
 *   18 GOLD  a spark in gold, for the few that leave the rim as the last second self comes home.
 */
import { glslColour, HOLY_GOLD, type Fuel } from '../felFire/fireMesh';

const G = HOLY_GOLD.ramp.map(glslColour);

const OWN = /* glsl */ `
  else if (k == 12) { float x = uv.x * p.y, y = uv.y, n = N(vec2(x * .045 - p.z, .3 + s.y + y * .05)).r * .6 + N(vec2(x * .10 + p.z * 1.4, .7 + s.x - y * .07)).g * .4, q = y + (n - .5) * .35;
    float e = exp(-q * q * 4.2) * smoothstep(1., .55, abs(y)), en = smoothstep(0., .48, uv.x) * smoothstep(1., .52, uv.x); a = e * en * (.55 + .75 * smoothstep(.3, .7, n)); c = ramp(clamp(h * (.80 + .35 * e), 0., 1.)); }
  else if (k == 16) { float an = atan(uv.y, uv.x) / 6.2832, st = N(vec2(an * 2. + s.x, d * .22 - p.z + s.y)).r * .6 + N(vec2(an * 5. + s.y, d * .16 - p.z * 2.)).r * .4;
    vec2 q = vec2(an * 2. + s.x, .3 + p.z), o = vec2(.06, 0.); float e = d + ((N(q - o).r + N(q).r + N(q + o).r) / 3. - .5) * .06, l = exp(-pow((e - .9) / p.x, 2.)) * (.62 + .5 * st), wide = exp(-pow((e - .9) / (p.x * 3.6), 2.));
    float tr = pow(clamp((e - (.9 - p.y * 1.5)) / (p.y * 1.5), 0., 1.), 1.6) * smoothstep(.94, .88, e) * (.12 + 1.05 * smoothstep(.34, .70, st)); a = clamp(l * .85 + wide * .30 + tr * .78, 0., 1.) * smoothstep(1., .96, d); c = ramp(clamp(h * .60 + .40 * l - .16 * (1. - tr) * (1. - l), 0., 1.)); }
  else if (k == 18) { float t = uv.x * .5 + .5, w = mix(.12, 1., t * t), y = abs(uv.y) / w, g = clamp(h * mix(.45, 1., t) + .3 * smoothstep(.5, 0., y) * t, 0., 1.) * 4.;
    a = smoothstep(1., .25, y) * smoothstep(0., .35, t) * smoothstep(1., .86, t);
    c = mix(mix(mix(mix(${G[0]}, ${G[1]}, smoothstep(0., 1., g)), ${G[2]}, smoothstep(1., 2., g)), ${G[3]}, smoothstep(2., 3., g)), ${G[4]}, smoothstep(3., 4., g)); }`;

/** Dark to white hot: the concept's `gem` palette. */
export const TIME_GEM: Fuel = { ramp: ['#04185c', '#0a52dc', '#2fb0ff', '#b8eeff', '#ffffff'], dark: 'vec3(.015, .02, .06)', own: OWN };
