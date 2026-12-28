export { clamp, eIn, eOut, lerp, seg, sst } from '../overflow/strokes';
/** Out past the end and back to it. */
export const eBack = (x: number): number => 1 + 2.7 * (x - 1) ** 3 + 1.7 * (x - 1) ** 2;
