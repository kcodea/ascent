/**
 * The Lodestone's textures, painted ONCE per session on 2D canvases and kept (three small ones of its own, on top of the
 * shared Blast / Arcana set it reuses for glows, sparks, rings and the soft streak strips). Everything is white, so
 * every sprite and mesh tints it.
 *  - FILING: one fine steel filing, a thin hot line with a faint halo, tapered to nothing at both ends. Every filing on
 *    the board is this texture in ONE ParticleContainer (one draw for all two thousand).
 *  - NEEDLE: a steel needle that stands up off the struck portrait (its base at the left edge, a bright sharp tip).
 *  - POLE RING: a clean thin ring with a soft glow, the pole on each portrait (the shared ring is too heavy for it).
 */
import { CanvasSource, Texture } from 'pixi.js';
import { heroArcanaTextures } from '../heroArcana/heroArcanaTextures';
import type { HeroLodeTextures } from './heroLodeScene';

/** The filing texture's size, and the thickness of its hot line in texture px (the scene scales by these). */
export const FILING_W = 64;
export const FILING_H = 8;
export const FILING_CORE_PX = 2.4;
export const NEEDLE_W = 96;
/** The pole ring's texture size and the radius of its line, as a fraction of the size. */
export const RING_PX = 256;
export const RING_AT = 0.44;

function canvas(w: number, h: number): { c: HTMLCanvasElement; g: CanvasRenderingContext2D } | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  return g ? { c, g } : null;
}

const tex = (c: HTMLCanvasElement): Texture => new Texture({ source: new CanvasSource({ resource: c }) });
const gauss = (x: number, s: number): number => Math.exp(-(x * x) / (2 * s * s));

/** Paint a strip pixel by pixel from `alpha(u, v)` (white, alpha only). */
function strip(w: number, h: number, alpha: (u: number, v: number) => number): HTMLCanvasElement | null {
  const k = canvas(w, h); if (!k) return null;
  const img = k.g.createImageData(w, h);
  const d = img.data;
  for (let y = 0; y < h; y++) {
    const v = (y + 0.5) / h;
    for (let x = 0; x < w; x++) {
      const u = (x + 0.5) / w;
      const a = Math.max(0, Math.min(1, alpha(u, v)));
      const i = (y * w + x) * 4;
      d[i] = 255; d[i + 1] = 255; d[i + 2] = 255; d[i + 3] = Math.round(a * 255);
    }
  }
  k.g.putImageData(img, 0, 0);
  return k.c;
}

function paintRing(D: number): HTMLCanvasElement | null {
  const k = canvas(D, D); if (!k) return null;
  const g = k.g;
  g.shadowColor = '#fff'; g.shadowBlur = D * 0.03;
  g.strokeStyle = 'rgba(255,255,255,1)'; g.lineWidth = D * 0.012;
  g.beginPath(); g.arc(D / 2, D / 2, D * RING_AT, 0, Math.PI * 2); g.stroke();
  g.shadowBlur = 0;
  g.strokeStyle = 'rgba(255,255,255,0.18)'; g.lineWidth = D * 0.04;
  g.beginPath(); g.arc(D / 2, D / 2, D * RING_AT, 0, Math.PI * 2); g.stroke();
  return k.c;
}

let cached: HeroLodeTextures | null = null;

/** The session's textures, painted on first use. Null when no 2D canvas is available (the style then skips Pixi). */
export function heroLodeTextures(): HeroLodeTextures | null {
  if (cached) return cached;
  const base = heroArcanaTextures();
  const sigma = FILING_CORE_PX / 2.6 / FILING_H;
  const filing = strip(FILING_W, FILING_H, (u, v) => Math.pow(Math.sin(Math.PI * u), 0.55) * (gauss(v - 0.5, sigma) + 0.12 * gauss(v - 0.5, sigma * 3)));
  const needle = strip(NEEDLE_W, 8, (u, v) => {
    const w = 0.24 * (1 - u * 0.85);
    const body = gauss(v - 0.5, Math.max(0.03, w * 0.45));
    return Math.min(1, Math.pow(Math.min(1, u * 6), 0.7) * (0.55 + 0.45 * u) * body * (u > 0.97 ? (1 - u) / 0.03 : 1));
  });
  const ring = paintRing(RING_PX);
  if (!base || !filing || !needle || !ring) return null;
  cached = { ...base, filing: tex(filing), needle: tex(needle), poleRing: tex(ring) };
  return cached;
}
