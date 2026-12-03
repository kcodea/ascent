import type { RawImage } from './lib.mjs';

export interface Stone { mask: Uint8Array; top: number; height: number }
export function stoneMask(greenGem: RawImage): Stone;
export function gemStack(upper: RawImage, lower: RawImage, stone: Stone): RawImage;
