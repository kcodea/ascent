/** Small curves and a seeded hash for the breaking Runeforge (scene.ts). Presentation only: nothing here touches the run. */
export type V3 = readonly number[];
export const TAU = Math.PI * 2;
export const clamp = (x: number, a = 0, b = 1): number => (x < a ? a : x > b ? b : x);
export const L = (a: number, b: number, t: number): number => a + (b - a) * t;
export const seg = (t: number, a: number, b: number): number => clamp((t - a) / (b - a));
/** Smoothstep from a to b. */
export const sst = (a: number, b: number, x: number): number => { const v = clamp((x - a) / (b - a)); return v * v * (3 - 2 * v); };
export const eIn = (x: number): number => Math.pow(clamp(x), 3);
export const eOut = (x: number): number => 1 - Math.pow(1 - clamp(x), 3);
export const eIO = (x: number): number => { const v = clamp(x); return v < 0.5 ? 4 * v * v * v : 1 - Math.pow(-2 * v + 2, 3) / 2; };
export const eBack = (x: number, s = 1.5): number => { const v = clamp(x) - 1; return 1 + (s + 1) * v * v * v + s * v * v; };
export const e4 = (x: number): number => 1 - Math.pow(1 - clamp(x), 4);
/** Smootherstep. */
export const eS = (x: number): number => { const v = clamp(x); return v * v * v * (v * (6 * v - 15) + 10); };
/** Up and back down over 0..1. */
export const bell = (u: number): number => Math.sin(Math.PI * clamp(u));
/** A fixed pseudo-random number 0..1 for (a, b): the same scene every time, and no Math.random. */
export const R = (a: number, b = 0): number => {
  let x = Math.imul((a * 7919 + b * 104729 + 17) ^ 0x9e3779b9, 0x85ebca6b);
  x ^= x >>> 13; x = Math.imul(x, 0xc2b2ae35); x ^= x >>> 16;
  return (x >>> 0) / 4294967296;
};
