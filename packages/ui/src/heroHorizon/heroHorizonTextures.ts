/**
 * EVENT HORIZON's textures, painted ONCE per session on 2D canvases and kept (about 0.6 MB of its own on top of the
 * Blast and Arcana basics it shares: glow, spark, streak, ring, the ribbon strips, the star). Everything is white, so
 * every sprite tints it.
 *
 * - `hole`: the black disc (solid, a short feathered edge; tinted near-black on a NORMAL-blend layer).
 * - `einstein`: the Einstein ring, a crisp thin line of light with a soft bloom either side (thin on purpose).
 * - `photon`: the photon-sphere glow, a soft annulus that hugs the disc's edge and is empty in the middle.
 * - `arc`: one lensed star image, a soft lens shape along X (stretched along the ring into an arc of light).
 * - `discRing`: the Tier 3 disc of light seen face on: a thin bright band with uneven streaks round it, so it reads
 *   as SPINNING once it is flattened edge-on.
 * - `discFront`: the near half of that band only (it passes in FRONT of the hole; the far half goes behind).
 * - `halo`: the far side of the disc bent up over the hole (the lensed arc), brightest at the top.
 * - `shade`: a soft round shade (a disc that falls off smoothly) used, tinted black, to dim the board round the hole.
 */
import { CanvasSource, Texture } from 'pixi.js';
import { heroArcanaTextures } from '../heroArcana/heroArcanaTextures';
import type { HeroHorizonTextures } from './heroHorizonScene';

function canvas(w: number, h: number): { c: HTMLCanvasElement; g: CanvasRenderingContext2D } | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  return g ? { c, g } : null;
}

const tex = (c: HTMLCanvasElement): Texture => new Texture({ source: new CanvasSource({ resource: c }) });

/** The hole's circle radius as a fraction of its texture's box (the rest is the feather). */
export const HORIZON_HOLE_FILL = 0.46;
/** The Einstein ring's line radius as a fraction of its box. */
export const HORIZON_RING_FILL = 0.45;
/** The photon glow's brightest radius as a fraction of its box (it sits on the disc's edge). */
export const HORIZON_PHOTON_FILL = 0.2;
/** The disc band's radius as a fraction of its box. */
export const HORIZON_DISC_FILL = 0.42;

function paintHole(D: number): HTMLCanvasElement | null {
  const k = canvas(D, D); if (!k) return null;
  const c = D / 2, r = D * HORIZON_HOLE_FILL;
  const gr = k.g.createRadialGradient(c, c, 0, c, c, r);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.9, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  k.g.fillStyle = gr; k.g.fillRect(0, 0, D, D);
  return k.c;
}

function paintEinstein(D: number): HTMLCanvasElement | null {
  const k = canvas(D, D); if (!k) return null;
  const g = k.g, c = D / 2, r = D * HORIZON_RING_FILL;
  // The bloom: a soft band either side of the line.
  const bl = g.createRadialGradient(c, c, r - D * 0.05, c, c, r + D * 0.05);
  bl.addColorStop(0, 'rgba(255,255,255,0)'); bl.addColorStop(0.5, 'rgba(255,255,255,0.28)'); bl.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = bl; g.fillRect(0, 0, D, D);
  // The line: crisp and thin.
  g.strokeStyle = 'rgba(255,255,255,1)'; g.lineWidth = Math.max(1.5, D * 0.008);
  g.shadowColor = '#fff'; g.shadowBlur = D * 0.012;
  g.beginPath(); g.arc(c, c, r, 0, Math.PI * 2); g.stroke();
  return k.c;
}

function paintPhoton(D: number): HTMLCanvasElement | null {
  const k = canvas(D, D); if (!k) return null;
  const c = D / 2;
  const gr = k.g.createRadialGradient(c, c, 0, c, c, c);
  const p = HORIZON_PHOTON_FILL * 2; // as a fraction of the gradient's radius (c = D / 2)
  gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(p * 0.8, 'rgba(255,255,255,0.35)');
  gr.addColorStop(p, 'rgba(255,255,255,1)'); gr.addColorStop(p + 0.12, 'rgba(255,255,255,0.4)');
  gr.addColorStop(p + 0.35, 'rgba(255,255,255,0.1)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  k.g.fillStyle = gr; k.g.fillRect(0, 0, D, D);
  return k.c;
}

/** A soft lens of light along X: bright middle, tapering to points at both ends, a feathered width. */
function paintArc(W: number, H: number): HTMLCanvasElement | null {
  const k = canvas(W, H); if (!k) return null;
  const g = k.g;
  g.save(); g.translate(W / 2, H / 2); g.scale(W / H, 1);
  const gr = g.createRadialGradient(0, 0, 0, 0, 0, H / 2);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,0.75)');
  gr.addColorStop(0.6, 'rgba(255,255,255,0.18)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.beginPath(); g.arc(0, 0, H / 2, 0, Math.PI * 2); g.fill();
  g.restore();
  return k.c;
}

/** Thin bright band (a ring) with uneven streaks, `half`: only the lower (near) half. */
function paintDisc(D: number, half: boolean): HTMLCanvasElement | null {
  const k = canvas(D, D); if (!k) return null;
  const g = k.g, c = D / 2, r = D * HORIZON_DISC_FILL;
  if (half) { g.beginPath(); g.rect(0, c, D, c); g.clip(); }
  // The soft body of the band.
  const body = g.createRadialGradient(c, c, r * 0.7, c, c, r * 1.12);
  body.addColorStop(0, 'rgba(255,255,255,0)'); body.addColorStop(0.45, 'rgba(255,255,255,0.45)');
  body.addColorStop(0.62, 'rgba(255,255,255,0.8)'); body.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = body; g.beginPath(); g.arc(c, c, r * 1.12, 0, Math.PI * 2); g.arc(c, c, r * 0.7, 0, Math.PI * 2, true); g.fill();
  // Streaks: arcs of different lengths, radii and brightness, so a spin reads once it is flattened.
  g.lineCap = 'round';
  g.shadowColor = '#fff'; g.shadowBlur = D * 0.01;
  let s = 7;
  const rnd = (): number => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  for (let i = 0; i < 26; i++) {
    const a0 = rnd() * Math.PI * 2, len = 0.25 + rnd() * 0.9;
    const rr = r * (0.8 + rnd() * 0.26);
    g.strokeStyle = `rgba(255,255,255,${(0.35 + rnd() * 0.65).toFixed(2)})`;
    g.lineWidth = D * (0.004 + rnd() * 0.01);
    g.beginPath(); g.arc(c, c, rr, a0, a0 + len); g.stroke();
  }
  // A crisp inner edge (the hot inner rim of the disc).
  g.strokeStyle = 'rgba(255,255,255,0.95)'; g.lineWidth = D * 0.008;
  g.beginPath(); g.arc(c, c, r * 0.84, 0, Math.PI * 2); g.stroke();
  return k.c;
}

/** The lensed far side of the disc: a thin ring, brightest across its top, fading to nothing at its bottom. */
function paintHalo(D: number): HTMLCanvasElement | null {
  const k = canvas(D, D); if (!k) return null;
  const g = k.g, c = D / 2, r = D * HORIZON_RING_FILL;
  g.lineCap = 'round';
  g.shadowColor = '#fff'; g.shadowBlur = D * 0.02;
  const N = 72;
  for (let i = 0; i < N; i++) {
    const a0 = (i / N) * Math.PI * 2, a1 = ((i + 1.05) / N) * Math.PI * 2;
    const top = 0.5 - 0.5 * Math.sin((a0 + a1) / 2); // 1 at the top (canvas y up = -sin)
    const a = Math.pow(top, 1.6);
    if (a < 0.02) continue;
    g.strokeStyle = `rgba(255,255,255,${a.toFixed(3)})`;
    g.lineWidth = D * (0.012 + 0.03 * a);
    g.beginPath(); g.arc(c, c, r, a0, a1); g.stroke();
  }
  return k.c;
}

function paintShade(D: number): HTMLCanvasElement | null {
  const k = canvas(D, D); if (!k) return null;
  const c = D / 2;
  const gr = k.g.createRadialGradient(c, c, 0, c, c, c);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,255,255,0.85)');
  gr.addColorStop(0.7, 'rgba(255,255,255,0.3)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  k.g.fillStyle = gr; k.g.fillRect(0, 0, D, D);
  return k.c;
}

let cached: HeroHorizonTextures | null = null;

/** The session's textures, painted on first use. Null when no 2D canvas is available (the Horizon then skips Pixi). */
export function heroHorizonTextures(): HeroHorizonTextures | null {
  if (cached) return cached;
  const base = heroArcanaTextures();
  const hole = paintHole(128), einstein = paintEinstein(320), photon = paintPhoton(256), arc = paintArc(64, 16);
  const discRing = paintDisc(320, false), discFront = paintDisc(320, true), halo = paintHalo(256), shade = paintShade(128);
  if (!base || !hole || !einstein || !photon || !arc || !discRing || !discFront || !halo || !shade) return null;
  cached = {
    ...base, hole: tex(hole), einstein: tex(einstein), photon: tex(photon), arc: tex(arc),
    discRing: tex(discRing), discFront: tex(discFront), halo: tex(halo), shade: tex(shade),
  };
  return cached;
}
