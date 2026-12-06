/**
 * The Fold's textures, painted ONCE per session on 2D canvases and kept. No image files; nothing is repainted per blow.
 * Everything but the back face is white, so every sprite tints it.
 *
 *  - GLOW: a soft round light (the heads of the creases, the motes, the flashes).
 *  - LINE: a fine line of light along +x, tapered at both ends, a gaussian across it. One sprite is a crease's wide
 *    soft glow, a second (thin, white) its core. Pieces never chain, so the taper is part of the look.
 *  - TAPER: the same line, bright at its start and fading to nothing at its end (the starburst's creases).
 *  - PANE: a pane of light, mapped onto the folding mesh: u along the crease, v off it (v = 0 at the hinge). A faint
 *    luminous fill that thickens toward the rim, and a lit rim.
 *  - BACK: the same pane seen from behind, painted in colour (cyan at the hinge turning violet toward the free edge), so
 *    the back face reads as a different tone when the pane turns over.
 *  - VOID: a feathered dark square (the space a pane leaves; tinted near-black on a normal-blend layer).
 *  - FACET: a crumpled facet of light: a soft-cornered quad, brighter along one edge (the fold catching the light).
 *  - RING: a thin soft ring (the impact, the snap open's shock ring).
 *  - STAR: a four-point twinkle (the stars in the dark, the crossing flare).
 *  - WASH: a flat white square (the flash over the view, the dark bands of Tier 4).
 */
import { CanvasSource, Texture } from 'pixi.js';
import type { HeroFoldTextures } from './heroFoldScene';

export const GLOW_PX = 64;
export const LINE_W = 128;
export const LINE_H = 32;
export const PANE_PX = 128;
export const VOID_PX = 64;
export const FACET_PX = 48;
export const RING_PX = 128;
export const STAR_PX = 64;
export const WASH_PX = 8;

function canvas(w: number, h: number): { c: HTMLCanvasElement; g: CanvasRenderingContext2D } | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  return g ? { c, g } : null;
}

const sq = (x: number): number => x * x;
const tex = (c: HTMLCanvasElement): Texture => new Texture({ source: new CanvasSource({ resource: c }) });

function paintGlow(): HTMLCanvasElement | null {
  const k = canvas(GLOW_PX, GLOW_PX); if (!k) return null;
  const h = GLOW_PX / 2;
  const gr = k.g.createRadialGradient(h, h, 0, h, h, h);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.18, 'rgba(255,255,255,0.75)'); gr.addColorStop(0.45, 'rgba(255,255,255,0.22)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  k.g.fillStyle = gr; k.g.fillRect(0, 0, GLOW_PX, GLOW_PX);
  return k.c;
}

/** A line of light along x; `taper` 'both' fades both ends, 'tail' fades from bright at x = 0 to nothing at the end. */
function paintLine(taper: 'both' | 'tail'): HTMLCanvasElement | null {
  const k = canvas(LINE_W, LINE_H); if (!k) return null;
  const img = k.g.createImageData(LINE_W, LINE_H);
  for (let x = 0; x < LINE_W; x++) {
    const u = (x + 0.5) / LINE_W;
    const along = taper === 'both'
      ? Math.min(1, u / 0.18, (1 - u) / 0.18) ** 1.4
      : Math.min(1, u / 0.03) * Math.pow(1 - u, 1.6);
    for (let y = 0; y < LINE_H; y++) {
      const v = ((y + 0.5) / LINE_H - 0.5) * 2;
      const across = Math.exp(-v * v * 9) * 0.85 + Math.exp(-v * v * 60) * 0.15;
      const i = (y * LINE_W + x) * 4;
      img.data[i] = 255; img.data[i + 1] = 255; img.data[i + 2] = 255;
      img.data[i + 3] = Math.round(255 * Math.min(1, across * along));
    }
  }
  k.g.putImageData(img, 0, 0);
  return k.c;
}

/** The pane: a faint fill that thickens toward the rim, a lit rim, and a soft sheen band across it. */
function paintPane(back: boolean): HTMLCanvasElement | null {
  const P = PANE_PX;
  const k = canvas(P, P); if (!k) return null;
  const img = k.g.createImageData(P, P);
  // Back face: cyan at the hinge (v = 0) turning violet toward the free edge.
  const c0 = [138, 245, 255], c1 = [214, 140, 255];
  for (let y = 0; y < P; y++) {
    const v = (y + 0.5) / P;
    for (let x = 0; x < P; x++) {
      const u = (x + 0.5) / P;
      const e = Math.min(u, 1 - u, v, 1 - v); // distance to the nearest edge (0..0.5)
      const rim = Math.exp(-sq((e * P) / 1.6));
      const inner = Math.exp(-sq((e * P) / 12)) * 0.32;
      const sheen = Math.exp(-sq(((u + v) * 0.5 - 0.42) / 0.1)) * 0.22;
      const fill = 0.07 + 0.07 * (1 - v);
      const a = Math.min(1, fill + inner + sheen + rim * 0.85);
      const i = (y * P + x) * 4;
      if (back) {
        const m = Math.min(1, v * 1.1);
        img.data[i] = Math.round(c0[0]! + (c1[0]! - c0[0]!) * m);
        img.data[i + 1] = Math.round(c0[1]! + (c1[1]! - c0[1]!) * m);
        img.data[i + 2] = Math.round(c0[2]! + (c1[2]! - c0[2]!) * m);
      } else { img.data[i] = 255; img.data[i + 1] = 255; img.data[i + 2] = 255; }
      img.data[i + 3] = Math.round(255 * a);
    }
  }
  k.g.putImageData(img, 0, 0);
  return k.c;
}

function paintVoid(): HTMLCanvasElement | null {
  const P = VOID_PX;
  const k = canvas(P, P); if (!k) return null;
  const img = k.g.createImageData(P, P);
  for (let y = 0; y < P; y++) for (let x = 0; x < P; x++) {
    const e = Math.min(x + 0.5, P - x - 0.5, y + 0.5, P - y - 0.5) / (P * 0.14);
    const i = (y * P + x) * 4;
    img.data[i] = 255; img.data[i + 1] = 255; img.data[i + 2] = 255; img.data[i + 3] = Math.round(255 * Math.min(1, e) ** 1.5);
  }
  k.g.putImageData(img, 0, 0);
  return k.c;
}

function paintFacet(): HTMLCanvasElement | null {
  const P = FACET_PX;
  const k = canvas(P, P); if (!k) return null;
  const img = k.g.createImageData(P, P);
  for (let y = 0; y < P; y++) for (let x = 0; x < P; x++) {
    const u = (x + 0.5) / P, v = (y + 0.5) / P;
    const e = Math.min(u, 1 - u, v, 1 - v);
    const body = Math.min(1, e / 0.02);
    // A lit fold along the top edge, the face falling off from it.
    const lit = Math.exp(-sq((v - 0.06) / 0.07)) * 0.8;
    const face = 0.06 + 0.12 * (1 - v);
    const rimE = Math.exp(-sq(e / 0.03)) * 0.55; // the facet's own lit outline
    const i = (y * P + x) * 4;
    img.data[i] = 255; img.data[i + 1] = 255; img.data[i + 2] = 255;
    img.data[i + 3] = Math.round(255 * Math.min(1, (face + lit + rimE) * body));
  }
  k.g.putImageData(img, 0, 0);
  return k.c;
}

function paintRing(): HTMLCanvasElement | null {
  const P = RING_PX;
  const k = canvas(P, P); if (!k) return null;
  const img = k.g.createImageData(P, P);
  const h = P / 2;
  for (let y = 0; y < P; y++) for (let x = 0; x < P; x++) {
    const r = Math.hypot(x + 0.5 - h, y + 0.5 - h) / h;
    const a = Math.exp(-(((r - 0.9) / 0.035) ** 2)) + Math.exp(-(((r - 0.88) / 0.12) ** 2)) * 0.25;
    const i = (y * P + x) * 4;
    img.data[i] = 255; img.data[i + 1] = 255; img.data[i + 2] = 255; img.data[i + 3] = Math.round(255 * Math.min(1, a) * (r < 1 ? 1 : 0));
  }
  k.g.putImageData(img, 0, 0);
  return k.c;
}

function paintStar(): HTMLCanvasElement | null {
  const P = STAR_PX;
  const k = canvas(P, P); if (!k) return null;
  const img = k.g.createImageData(P, P);
  const h = P / 2;
  for (let y = 0; y < P; y++) for (let x = 0; x < P; x++) {
    const dx = (x + 0.5 - h) / h, dy = (y + 0.5 - h) / h;
    const r = Math.hypot(dx, dy);
    const spikes = Math.exp(-Math.abs(dx) * 22) * Math.max(0, 1 - Math.abs(dy)) ** 2 + Math.exp(-Math.abs(dy) * 22) * Math.max(0, 1 - Math.abs(dx)) ** 2;
    const core = Math.exp(-sq(r / 0.12));
    const halo = Math.exp(-sq(r / 0.35)) * 0.25;
    const i = (y * P + x) * 4;
    img.data[i] = 255; img.data[i + 1] = 255; img.data[i + 2] = 255; img.data[i + 3] = Math.round(255 * Math.min(1, spikes + core + halo));
  }
  k.g.putImageData(img, 0, 0);
  return k.c;
}

function paintWash(): HTMLCanvasElement | null {
  const k = canvas(WASH_PX, WASH_PX); if (!k) return null;
  k.g.fillStyle = '#fff'; k.g.fillRect(0, 0, WASH_PX, WASH_PX);
  return k.c;
}

let cached: HeroFoldTextures | null = null;

/** The session's textures, painted on first use. Null when no 2D canvas is available (the Fold then skips Pixi). */
export function heroFoldTextures(): HeroFoldTextures | null {
  if (cached) return cached;
  const glow = paintGlow(), line = paintLine('both'), taper = paintLine('tail'), pane = paintPane(false), back = paintPane(true);
  const vd = paintVoid(), facet = paintFacet(), ring = paintRing(), star = paintStar(), wash = paintWash();
  if (!glow || !line || !taper || !pane || !back || !vd || !facet || !ring || !star || !wash) return null;
  cached = {
    glow: tex(glow), line: tex(line), taper: tex(taper), pane: tex(pane), back: tex(back), void: tex(vd), facet: tex(facet), ring: tex(ring), star: tex(star), wash: tex(wash),
  };
  return cached;
}
