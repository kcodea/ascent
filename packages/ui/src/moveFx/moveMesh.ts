/** What the board's own effects are drawn with (R-FX-BOARD-LOOKS-01): the tribe buffs' surface, two more shapes, and these colours. */
import { type Fuel, glslColour, type Ramp } from '../felFire/fireMesh';
import { TRIBE_FUEL } from '../tribeBuff/tribeMesh';

/** The approved colours, dark to white hot. `refresh` is taken from the Refresh button's own art. */
export const COLOURS = {
  gold: ['#5e2703', '#c4700a', '#f7ae24', '#ffe08a', '#fffdf0'],
  refresh: ['#17133a', '#3f3a8c', '#6c62cf', '#b0a6f2', '#f0edff'],
  pearl: ['#8a6a35', '#e6cb92', '#fff3d6', '#ffffff', '#ffffff'],
  ice: ['#0a3358', '#2389cc', '#74d2ff', '#cff2ff', '#ffffff'],
  blue: ['#08154f', '#1f58da', '#4aa3ff', '#bfe3ff', '#ffffff'],
  fire: ['#3a0c02', '#c43a06', '#ff8a2a', '#ffd48a', '#fffbe8'],
  sand: ['#4a3a26', '#a48d68', '#e6d3ad', '#fbf0d6', '#ffffff'],
  // The next six are also what the pointer's swap flash picks from, for the new tribe's colour.
  purple: ['#1c0533', '#6a1fb0', '#b15cf0', '#deb0ff', '#fbf3ff'],
  orange: ['#3d1606', '#c4601f', '#ff9d5c', '#ffd3ab', '#fff8ee'],
  indigo: ['#0b0638', '#3a26c8', '#6a5cff', '#b9b2ff', '#f6f4ff'],
  green: ['#05240c', '#1d7a2a', '#4fd048', '#b9ff8a', '#fbffe8'],
  red: ['#3a0a06', '#b3301a', '#ff5f38', '#ffb38c', '#fff1e4'],
  teal: ['#03231f', '#0d7f71', '#22c8b4', '#a6fff0', '#ffffff'],
  // For the later batches of approved effects.
  white: ['#76808e', '#cfd6e0', '#f6f8fb', '#ffffff', '#ffffff'],
  star: ['#121a44', '#3a52c4', '#7f98ff', '#c9d6ff', '#ffffff'],
  blood: ['#270308', '#8c0716', '#e8132a', '#ff5a50', '#ffe9e0'],
  ruby: ['#2a0416', '#a80d3e', '#ff3a6c', '#ffaec4', '#fff4f7'],
  fel: ['#03190b', '#0f7a20', '#3edb2b', '#ccff4d', '#f9ffe2'],
  bronze: ['#331304', '#93431a', '#e0894a', '#ffd2a6', '#fff6ea'],
  smoke: ['#17121e', '#3b3246', '#6d6079', '#aa9db6', '#e9e1ef'],
  soul: ['#0b1a1c', '#1f4a4c', '#4b8d88', '#a5dcd2', '#effffb'],
  silver: ['#2c3440', '#7f8da0', '#c3d0de', '#eef4fa', '#ffffff'],
  pink: ['#3a0530', '#c41a93', '#ff5cd0', '#ffc0ee', '#fff5fc'],
} as const satisfies Record<string, Ramp>;
export type Colour = keyof typeof COLOURS;
const NAMES = Object.keys(COLOURS) as Colour[];
export const colourAt = (c: Colour): number => NAMES.indexOf(c);

const rgb = (hex: string): [number, number, number] => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];
const HUES: readonly Colour[] = ['gold', 'refresh', 'ice', 'blue', 'fire', 'purple', 'orange', 'indigo', 'green', 'red', 'teal'];
/** The set nearest to a colour by HUE, for a play asked for in a colour of its own. */
export function nearestColour(n: number): Colour {
  const unit = (c: readonly number[]): number[] => { const lo = Math.min(...c), hi = Math.max(...c) - lo || 1; return c.map((v) => (v - lo) / hi); };
  const want = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  if (Math.max(...want) - Math.min(...want) < 24) return 'pearl'; // a grey has no hue
  const u = unit(want);
  let best: Colour = 'gold', far = Infinity;
  for (const c of HUES) {
    const v = unit(rgb(COLOURS[c][2])), d = v.reduce((s, x, i) => s + (x - u[i]!) ** 2, 0);
    if (d < far) { far = d; best = c; }
  }
  return best;
}
/** A set's colour at a heat (0 dark .. 1 white hot), as CSS. */
export function cssAt(c: Colour, heat: number): string {
  const x = Math.max(0, Math.min(1, heat)) * 4, i = Math.min(3, x | 0), a = rgb(COLOURS[c][i]!), b = rgb(COLOURS[c][i + 1]!);
  return `rgb(${a.map((v, j) => Math.round(v + (b[j]! - v) * (x - i))).join(',')})`;
}

/** The same as a number, for a tint. */
export const cssNumber = (c: Colour, heat: number): number => cssAt(c, heat).slice(4, -1).split(',').reduce((n, v) => n * 256 + Number(v), 0);

/** Rolling mist (the fire surface's own), a ring of uneven smoke (p = how far, thickness, thinning), a flat shard, and a heart with a gold outline whatever
 *  its own colour is. */
export const MIST = 10, MIST_RING = 22, SHARD = 24, HEART = 26;
const MIST_RING_KIND = /* glsl */ `else if (k == 22) { vec2 bend = vec2(N(uv * .16 + s + p.x * .10).r, N(uv * .16 + s.yx + .37 - p.x * .08).g) - .5, e = uv + bend * (.05 + .17 * p.x) + (vec2(N(uv * .42 + s.yx + .11).g, N(uv * .42 + s + .63).r) - .5) * .10 * p.x;
    float r = length(e); vec2 way = e / max(r, .001); float n = N(way * .13 + vec2(r * .20 - p.x * .30) + s).r * .45 + N(uv * .34 + s - way * p.x * .16).g * .35 + N(uv * .8 + s.yx - way * p.x * .3).r * .2, q = (r - p.x) / p.y;
    float body = exp(-q * q * (q > 0. ? 2.2 : .55)), wisp = smoothstep(.30 + .22 * p.z, .62 + .22 * p.z, n); a = body * mix(.30, 1., wisp) * (1. - p.z * (1. - wisp)) * smoothstep(1., .84, d); c = ramp(h * (.52 + .75 * n * body + .18 * wisp)); }`;
const SHAPES = /* glsl */ `
  ${MIST_RING_KIND}
  else if (k == 24) { float v2 = 1. - abs(uv.x) - abs(uv.y); a = smoothstep(0., .14, v2); c = ramp(h * (uv.y > 0. ? .74 : 1.) + .15 * v2); }
  else if (k == 26) { vec2 q = vec2(abs(uv.x), .62 - uv.y) / 1.24, g = q - vec2(0., 1.); float m = .5 * max(q.x + q.y, 0.); vec2 w = q - vec2(m); float f = q.y + q.x > 1. ? length(q - vec2(.25, .75)) - .3536 : sqrt(min(dot(g, g), dot(w, w))) * sign(q.x - q.y);
    float body = smoothstep(.03, -.03, f), rim = smoothstep(-.17, -.11, f); vec3 gold = mix(${glslColour(COLOURS.gold[3])}, ${glslColour(COLOURS.gold[2])}, smoothstep(-.5, .5, uv.y));
    c = mix(ramp(h), mix(ramp(h * (.84 + .3 * smoothstep(.1, -.7, uv.y))), gold, rim), body); a = max(body, .45 * exp(-max(f, 0.) * 6.) * smoothstep(1., .8, d)); }`;
export const MOVE_FUEL: Fuel = { ...TRIBE_FUEL, ramp: COLOURS.gold, ramps: NAMES.map((n) => COLOURS[n]), own: TRIBE_FUEL.own + SHAPES };
/** The mist's own program: its two shapes, none of the other looks' (lookStage.ts). */
export const MIST_FUEL: Fuel = { ramp: COLOURS.gold, dark: TRIBE_FUEL.dark, ramps: NAMES.map((n) => COLOURS[n]), own: MIST_RING_KIND };
export const isMist = (kind: number): boolean => kind === MIST || kind === MIST_RING;
