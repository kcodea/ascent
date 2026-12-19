/** Types for glassPaint.js (plain JavaScript because the frame build in scripts/ runs it under Node too). */
export interface GlassBand { dir: [number, number]; alpha: number; at: number; thick: number; edge: number; taper?: boolean; from: number; full: number; dark?: boolean; tint?: [number, number, number] }
export interface GlassRecipe {
  ringWidth: number;
  light: [number, number];
  tint?: [number, number, number];
  contact: { alpha: number; to: number; falloff: number };
  vignette: { alpha: number; to: number; falloff: number; bias: number };
  bands?: GlassBand[];
  washes?: unknown[];
  lunes?: unknown[];
  spots?: unknown[];
}
export interface GlassOpening { open: Uint8Array; dist: Float32Array; x0: number; x1: number; y0: number; y1: number }
export interface GlassLook { angle: number; intensity: number; darkness: number; reach: number }
export function distOf(open: Uint8Array, w: number, h: number): Float32Array;
export function paintGlass(o: GlassOpening, w: number, h: number, k: number, cfg: GlassRecipe): { data: Uint8ClampedArray; w: number; h: number };
export function applyGlassLook(cfg: GlassRecipe, look: GlassLook): GlassRecipe;
