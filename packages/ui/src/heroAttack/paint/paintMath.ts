/**
 * THE PAINTED ATTACKS' MATHS (2026-12-30): small easing helpers and the seeded scatter the approved concept page used, kept
 * exactly, so the game draws the same picture the owner picked. Everything a painted attack draws is a PURE FUNCTION OF TIME
 * built from these; nothing here keeps state.
 */
export const TAU = Math.PI * 2;
export const clamp = (x: number, a = 0, b = 1): number => (x < a ? a : x > b ? b : x);
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
/** Smoothstep of `x` across `[a, b]`. */
export const sst = (a: number, b: number, x: number): number => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const out3 = (x: number): number => 1 - Math.pow(1 - clamp(x), 3);
export const in3 = (x: number): number => Math.pow(clamp(x), 3);
export const in2 = (x: number): number => clamp(x) ** 2;
/** Overshoots, then settles. */
export const back = (x: number, k = 1.7): number => { const t = clamp(x) - 1; return 1 + (k + 1) * t ** 3 + k * t ** 2; };
export const io = (x: number): number => { const t = clamp(x); return t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2; };
/** Up across `[a, b]`, down across `[c, d]`. */
export const bump = (t: number, a: number, b: number, c: number, d: number): number => sst(a, b, t) * (1 - sst(c, d, t));
export const wob = (b: number, f = 0.03, d = 0.007): number => (b < 0 ? 0 : Math.exp(-b * d) * Math.sin(b * f));

function hash(n: number): number {
  let x = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b);
  x ^= x >>> 13; x = Math.imul(x, 0xc2b2ae35); x ^= x >>> 16;
  return (x >>> 0) / 4294967296;
}
/** Seeded scatter: the same pair always gives the same 0..1 number. */
export const R = (a: number, b: number): number => hash(a * 7919 + b * 104729 + 17);

export interface Vec { x: number; y: number }
export const mixP = (p: Vec, q: Vec, u: number): Vec => ({ x: lerp(p.x, q.x, u), y: lerp(p.y, q.y, u) });
