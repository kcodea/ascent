/**
 * The Sound Barrier's textures, painted ONCE per session on 2D canvases and kept (four small strips, about 100 KB in all,
 * on top of the shared Blast / Arcana set it reuses for glows, rings, stars and streaks). Everything is white, so every
 * band tints it.
 *
 * Each strip is laid on an ARC BAND mesh (`heroSonicScene.ts`): `u` runs ALONG the arc (the strip tapers to nothing at
 * both ends, so a wavefront has no hard tips), `v` runs ACROSS it (0 = the inner edge, 1 = the outer, leading edge). A
 * full ring samples the middle column only, so it never tapers.
 *  - GLOW: a soft halo across the band (the blue light round a pressure ring).
 *  - CORE: a thin hot line across the middle (the ring's white edge).
 *  - SHADE: a wide, soft band (tinted near-black on a NORMAL layer: the darker, refracted air trailing each ring).
 *  - SHELL: the vapour cone's shock shell: a faint feather of vapour rising slowly from the inner edge to a bright,
 *    crisp leading edge, with fine radial striations (condensation, not puffy cloud).
 */
import { CanvasSource, Texture } from 'pixi.js';
import { heroArcanaTextures } from '../heroArcana/heroArcanaTextures';
import type { HeroSonicTextures } from './heroSonicScene';

const BW = 128;

function canvas(w: number, h: number): { c: HTMLCanvasElement; g: CanvasRenderingContext2D } | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  return g ? { c, g } : null;
}

const tex = (c: HTMLCanvasElement): Texture => new Texture({ source: new CanvasSource({ resource: c }) });

/** The taper along the arc: 0 at both tips, 1 through the middle. */
const taper = (u: number, k: number): number => Math.pow(Math.sin(Math.PI * Math.min(1, Math.max(0, u))), k);

/** Paint a strip pixel by pixel from `alpha(u, v)` (white, alpha-only). */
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

const gauss = (x: number, s: number): number => Math.exp(-(x * x) / (2 * s * s));

/** Deterministic fine noise along the arc (the shell's striations): a few summed sines, 0..1. */
function striation(u: number): number {
  const s = Math.sin(u * 97.3) * 0.5 + Math.sin(u * 211.7 + 1.3) * 0.3 + Math.sin(u * 53.1 + 2.1) * 0.2;
  return 0.5 + 0.5 * s;
}

let cached: HeroSonicTextures | null = null;

/** The session's textures, painted on first use. Null when no 2D canvas is available (the style then skips Pixi). */
export function heroSonicTextures(): HeroSonicTextures | null {
  if (cached) return cached;
  const base = heroArcanaTextures();
  const glow = strip(BW, 48, (u, v) => taper(u, 0.9) * (0.75 * gauss(v - 0.5, 0.15) + 0.25 * gauss(v - 0.5, 0.3)));
  const core = strip(BW, 16, (u, v) => taper(u, 0.7) * Math.pow(gauss(v - 0.5, 0.2), 1.5));
  const shade = strip(BW, 32, (u, v) => taper(u, 1.1) * gauss(v - 0.5, 0.26));
  const shell = strip(256, 64, (u, v) => {
    const feather = Math.pow(Math.min(1, v / 0.9), 2.4) * 0.42 * (0.7 + 0.3 * striation(u));
    const edge = v < 0.93 ? gauss(v - 0.93, 0.035) : gauss(v - 0.93, 0.02);
    return taper(u, 0.6) * Math.min(1, feather + edge);
  });
  if (!base || !glow || !core || !shade || !shell) return null;
  cached = { ...base, waveGlow: tex(glow), waveCore: tex(core), waveShade: tex(shade), shell: tex(shell) };
  return cached;
}
