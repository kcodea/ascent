/**
 * The Prism's textures, painted ONCE per session on 2D canvases and kept. It shares the Blast and Arcana basics (glow,
 * spark, streak, ring, beam, the four-point star) and adds two of its own, both tiny. Everything is white, so every
 * sprite tints it.
 *
 * - LINE: a bar of light, a soft bell across it with a hot middle, and short feathered ends. Stretched along a beam it
 *   is the beam (a wide faint copy is its halo, a narrow bright copy its core); short and thin it is a crystal edge.
 * - FLARE: the same bell across, but tapering to nothing at both ends: the horizontal lens flare of a light source.
 */
import { CanvasSource, Texture } from 'pixi.js';
import { heroArcanaTextures } from '../heroArcana/heroArcanaTextures';
import type { HeroPrismTextures } from './heroPrismScene';

/** The line texture's box (px). Beams and edges scale it to their length and width. */
export const PRISM_LINE_W = 128;
export const PRISM_LINE_H = 16;

function canvas(w: number, h: number): { c: HTMLCanvasElement; g: CanvasRenderingContext2D } | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  return g ? { c, g } : null;
}

const tex = (c: HTMLCanvasElement): Texture => new Texture({ source: new CanvasSource({ resource: c }) });

/** A bar of light: the bell across (alpha), times an envelope along it (`ends` = the feather, as a fraction of the length). */
function paintLine(W: number, H: number, ends: number, taper: boolean): HTMLCanvasElement | null {
  const k = canvas(W, H); if (!k) return null;
  const g = k.g;
  const across = g.createLinearGradient(0, 0, 0, H);
  across.addColorStop(0, 'rgba(255,255,255,0)'); across.addColorStop(0.2, 'rgba(255,255,255,0.07)');
  across.addColorStop(0.36, 'rgba(255,255,255,0.42)'); across.addColorStop(0.5, 'rgba(255,255,255,1)');
  across.addColorStop(0.64, 'rgba(255,255,255,0.42)'); across.addColorStop(0.8, 'rgba(255,255,255,0.07)');
  across.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = across; g.fillRect(0, 0, W, H);
  // The envelope along it: multiply the alpha by a horizontal ramp (destination-in keeps the bell, scaled).
  g.globalCompositeOperation = 'destination-in';
  const along = g.createLinearGradient(0, 0, W, 0);
  if (taper) {
    along.addColorStop(0, 'rgba(255,255,255,0)'); along.addColorStop(0.5, 'rgba(255,255,255,1)'); along.addColorStop(1, 'rgba(255,255,255,0)');
  } else {
    along.addColorStop(0, 'rgba(255,255,255,0)'); along.addColorStop(ends, 'rgba(255,255,255,1)');
    along.addColorStop(1 - ends, 'rgba(255,255,255,1)'); along.addColorStop(1, 'rgba(255,255,255,0)');
  }
  g.fillStyle = along; g.fillRect(0, 0, W, H);
  g.globalCompositeOperation = 'source-over';
  return k.c;
}

let cached: HeroPrismTextures | null = null;

/** The session's textures, painted on first use. Null when no 2D canvas is available (the Prism then skips Pixi). */
export function heroPrismTextures(): HeroPrismTextures | null {
  if (cached) return cached;
  const base = heroArcanaTextures();
  const line = paintLine(PRISM_LINE_W, PRISM_LINE_H, 0.035, false), flare = paintLine(PRISM_LINE_W, PRISM_LINE_H, 0, true);
  if (!base || !line || !flare) return null;
  cached = { glow: base.glow, spark: base.spark, streak: base.streak, ring: base.ring, beam: base.beam, star: base.star, line: tex(line), flare: tex(flare) };
  return cached;
}
