/**
 * MINE LIGHT (R-JENSEN-GIFT-01): the fire surface in Dwarf gold, with four shapes of its own. SHOCK: a fine ring with streaked light
 * behind it (p = line width, trail, turn). FIRE: a ball of it, eaten away (p = how far, which palette, drift). EMBER: a soft glow in
 * the fire's own red. DUST: a pale puff (p = how thin, , drift): pale, so nothing here ever darkens the board (R-FX-NO-DARKEN-01).
 */
import { glslColour, HOLY_GOLD, K, type Fuel } from '../felFire/fireMesh';

export const SHOCK = K.AURA, FIRE = 18, EMBER = 19, DUST = 20;
const F = ['#8c1606', '#d8340c', '#ff6a12', '#ffc232', '#fff6d6'].map(glslColour);
const KINDS = /* glsl */ `
#define EMBERS(q) mix(mix(mix(mix(${F[0]}, ${F[1]}, smoothstep(0., 1., q)), ${F[2]}, smoothstep(1., 2., q)), ${F[3]}, smoothstep(2., 3., q)), ${F[4]}, smoothstep(3., 4., q))
  else if (k == ${SHOCK}) { float an = atan(uv.y, uv.x) / 6.2832, st = N(vec2(an * 2. + s.x, d * .22 - p.z + s.y)).r * .6 + N(vec2(an * 5. + s.y, d * .16 - p.z * 2.)).r * .4, q = d + (N(vec2(an * 2. + s.x, .3 + p.z)).r - .5) * .05;
    float l = exp(-pow((q - .9) / p.x, 2.)) * (.62 + .5 * st), l2 = exp(-pow((q - .9) / (p.x * 3.6), 2.)), tr = pow(clamp((q - (.9 - p.y * 1.5)) / (p.y * 1.5), 0., 1.), 1.6) * smoothstep(.94, .88, q) * (.12 + 1.05 * smoothstep(.34, .70, st));
    a = clamp(l * .85 + l2 * .30 + tr * .78, 0., 1.) * smoothstep(1., .96, d); c = ramp(h * .60 + .40 * l - .16 * (1. - tr) * (1. - l)); }
  else if (k == ${FIRE}) { float n = N(uv * .20 + s + vec2(0., p.z)).r * .65 + N(uv * .46 + s * 1.7 - vec2(p.z * .7, 0.)).g * .35, v = (1. - d) * 1.15 + (n - .5) * 1.25 - p.x, hh = h * (.28 + clamp(v * 1.15, 0., 1.)), q = clamp(hh, 0., 1.) * 4.;
    a = smoothstep(0., .22, v) * smoothstep(1., .86, d); c = p.y > .5 ? EMBERS(q) : ramp(hh); }
  else if (k == ${EMBER}) { float q = clamp(h, 0., 1.) * 4.; a = exp(-d * d * 4.2) * smoothstep(1., .7, d); c = EMBERS(q); }
  else if (k == ${DUST}) { float n = N(uv * .22 + s + vec2(0., p.z)).r, v = (1. - d) + (n - .5) * 1.1 - p.x; a = smoothstep(0., .55, v) * smoothstep(1., .75, d); c = mix(vec3(.80, .70, .56), vec3(1., .97, .90), clamp(h + .9 * (n - .5) - .16 * (uv.x + uv.y), 0., 1.)); }`;
export const MINE_LIGHT: Fuel = { ramp: HOLY_GOLD.ramp, dark: HOLY_GOLD.dark, own: KINDS };
