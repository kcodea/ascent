import type { RawImage } from './lib.mjs';

export interface ShadowCfg {
  strength: number; depth: number; blur: number; ringWidth: number;
  px: number[]; top: number[]; side: number[]; bottom: number[];
}
export function openingOf(img: RawImage): { open: Uint8Array; dist: Float32Array; x0: number; x1: number; y0: number; y1: number };
export function darknessAt(shadowCfg: ShadowCfg, zone: 'top' | 'side' | 'bottom', d: number): number;
export function tracedShadow(img: RawImage, shadowCfg: ShadowCfg): RawImage;
