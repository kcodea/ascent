/** BEAST GREEN (R-GRIM-SKULL-01): the fire surface in the Beast buff's green, with two shapes of light of its own. */
import { K, type Fuel } from '../felFire/fireMesh';

/** The two kinds this fuel's shader draws in place of the holy fuel's: a fine ring with streaked light behind it (p = line width,
 *  trail, turn), and a thin bright strand with light running along it (a ribbon; p1 = length, p2 = flow). */
export const SHOCK = K.AURA, THREAD = K.SILK;
const KINDS = /* glsl */ `
  else if (k == ${SHOCK}) { float an = atan(uv.y, uv.x) / 6.2832, st = N(vec2(an * 2. + s.x, d * .22 - p.z + s.y)).r * .6 + N(vec2(an * 5. + s.y, d * .16 - p.z * 2.)).r * .4, q = d + (N(vec2(an * 2. + s.x, .3 + p.z)).r - .5) * .05;
    float l = exp(-pow((q - .9) / p.x, 2.)) * (.62 + .5 * st), l2 = exp(-pow((q - .9) / (p.x * 3.6), 2.)), tr = pow(clamp((q - (.9 - p.y * 1.5)) / (p.y * 1.5), 0., 1.), 1.6) * smoothstep(.94, .88, q) * (.12 + 1.05 * smoothstep(.34, .70, st));
    a = clamp(l * .85 + l2 * .30 + tr * .78, 0., 1.) * smoothstep(1., .96, d); c = ramp(h * .60 + .40 * l - .16 * (1. - tr) * (1. - l)); }
  else if (k == ${THREAD}) { float y = abs(uv.y), run = .55 + .75 * smoothstep(.45, .75, N(vec2(uv.x * p.y - p.z, seed * .37)).r), core = exp(-y * y * 26.), halo = exp(-y * y * 4.5) * smoothstep(1., .6, y); a = min((core + halo * .42) * run, 1.); c = ramp(h * .55 + .45 * core * run); }`;
export const BEAST_GREEN: Fuel = { ramp: ['#05240c', '#16792b', '#3fd046', '#b4ff7c', '#fbffe8'], dark: 'vec3(.02, .035, .02)', kinds: KINDS };
