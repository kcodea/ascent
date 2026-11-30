/**
 * The summon-from-hand effect's textures, painted ONCE per session on 2D canvases and kept (the house method:
 * `heroBlastTextures`, the Arcana and Frost attacks). Every shape is white and soft, so sprites tint it and additive
 * copies bloom. Nothing here is drawn per play.
 *
 *   glow    soft radial light (the Blast's own, shared).
 *   card    a CARD-SHAPED light: a rounded plate, its face a soft glow, its edge a bright rim. What peels off the hand
 *           card and travels (round 4, critic 2026-11-30: "what travels must read as the card").
 *   oval    the same light in the TOKEN's oval: the travelling card morphs into it, and it is the impact bloom.
 *   rim     the card shape's rim only, hollow: the hand card's fire flash, round its edge, never over its art.
 *   comet   a teardrop along +X that thins to nothing: the tether from the hand card to the travelling card.
 *   spark   a small tapered streak (the landing's sparks).
 *   wave    the landing's ground ring: a ring broken by angular noise, soft on both edges. Drawn flattened.
 *   puff[3] dust: overlapping soft lobes, three shapes.
 */
import { CanvasSource, Texture } from 'pixi.js';
import { seededRng } from './heroAttack/easing';
import { heroBlastTextures } from './heroBlast/heroBlastTextures';

export interface HandSummonTextures { glow: Texture; card: Texture; oval: Texture; rim: Texture; comet: Texture; spark: Texture; wave: Texture; puff: Texture[] }

/** The comet canvas: its length, and where the head's centre sits along it (a sprite anchors there). */
export const COMET_L = 256, COMET_H = 64, COMET_HEAD = 0.86;
export const WAVE_D = 256, WAVE_R = 0.78;
/** The card and oval canvases, and the share of each canvas the shape itself fills (the rest is its glow). */
export const PLATE_W = 160, PLATE_H = 220, PLATE_FILL = 0.72;

function canvas(w: number, h: number): { c: HTMLCanvasElement; g: CanvasRenderingContext2D } | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  return g ? { c, g } : null;
}
const tex = (c: HTMLCanvasElement): Texture => new Texture({ source: new CanvasSource({ resource: c }) });

/** A plate in `shape`: a soft outer glow, a face that is brightest at the rim and soft in the middle, a crisp rim. */
function paintPlate(shape: 'card' | 'oval', face: boolean): HTMLCanvasElement | null {
  const k = canvas(PLATE_W, PLATE_H); if (!k) return null;
  const g = k.g, cx = PLATE_W / 2, cy = PLATE_H / 2, w = PLATE_W * PLATE_FILL, h = PLATE_H * PLATE_FILL;
  const path = (inset: number): void => {
    g.beginPath();
    if (shape === 'oval') g.ellipse(cx, cy, w / 2 - inset, h / 2 - inset, 0, 0, Math.PI * 2);
    else g.roundRect(cx - w / 2 + inset, cy - h / 2 + inset, w - inset * 2, h - inset * 2, w * 0.12);
  };
  // The outer glow: the rim stroked with a wide blur, twice.
  g.strokeStyle = 'rgba(255,255,255,0.9)'; g.lineWidth = 6;
  g.shadowColor = 'rgba(255,255,255,1)';
  for (const blur of [26, 12]) { g.shadowBlur = blur; path(0); g.stroke(); }
  g.shadowBlur = 0;
  if (face) {
    // The face: a radial fill, soft in the middle so a plate over a card never reads as a white block.
    const r = Math.max(w, h) / 2;
    const gr = g.createRadialGradient(cx, cy, 0, cx, cy, r);
    gr.addColorStop(0, 'rgba(255,255,255,0.28)'); gr.addColorStop(0.7, 'rgba(255,255,255,0.5)'); gr.addColorStop(1, 'rgba(255,255,255,0.85)');
    g.fillStyle = gr; path(2); g.fill();
  }
  // The crisp rim.
  g.strokeStyle = 'rgba(255,255,255,1)'; g.lineWidth = 3; path(1); g.stroke();
  return k.c;
}

/** Built from soft discs laid along the axis, each a little smaller and fainter than the one ahead of it. */
function paintComet(): HTMLCanvasElement | null {
  const k = canvas(COMET_L, COMET_H); if (!k) return null;
  const g = k.g, cy = COMET_H / 2, head = COMET_L * COMET_HEAD;
  const N = 46;
  for (let i = 0; i < N; i++) {
    const u = i / (N - 1); // 0 = the tail's end, 1 = the head
    const x = 8 + (head - 8) * u;
    const r = 2 + (COMET_H * 0.42 - 2) * Math.pow(u, 1.2);
    const a = 0.06 + 0.4 * Math.pow(u, 1.6);
    const gr = g.createRadialGradient(x, cy, 0, x, cy, r);
    gr.addColorStop(0, `rgba(255,255,255,${a})`); gr.addColorStop(0.5, `rgba(255,255,255,${a * 0.5})`); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(x - r, cy - r, r * 2, r * 2);
  }
  return k.c;
}

function paintSpark(): HTMLCanvasElement | null {
  const L = 64, H = 12; const k = canvas(L, H); if (!k) return null;
  const g = k.g;
  const gr = g.createLinearGradient(0, 0, L, 0);
  gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.55, 'rgba(255,255,255,0.4)'); gr.addColorStop(0.9, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0.9)');
  g.fillStyle = gr; g.filter = 'blur(1px)';
  g.beginPath(); g.moveTo(2, H / 2); g.quadraticCurveTo(L * 0.6, H * 0.18, L - 4, H * 0.3); g.quadraticCurveTo(L - 1, H / 2, L - 4, H * 0.7); g.quadraticCurveTo(L * 0.6, H * 0.82, 2, H / 2); g.fill();
  return k.c;
}

/** A ring of soft wedges whose brightness and reach follow two octaves of angular noise: never a clean hoop. */
function paintWave(seed: number): HTMLCanvasElement | null {
  const D = WAVE_D; const k = canvas(D, D); if (!k) return null;
  const g = k.g; const c = D / 2, R = c * WAVE_R, rnd = seededRng(seed);
  const N = 200;
  for (let i = 0; i < N; i++) {
    const a0 = (i / N) * Math.PI * 2, a1 = ((i + 1.25) / N) * Math.PI * 2;
    const n = 0.62 + 0.24 * Math.sin(a0 * 4 + seed) + 0.16 * Math.sin(a0 * 11 + seed * 1.7) + 0.16 * (rnd() - 0.5);
    const v = Math.max(0.2, Math.min(1, n));
    const inner = R - c * 0.08 * (0.4 + v), outer = R + c * 0.12 * (0.4 + 0.8 * v);
    const gr = g.createRadialGradient(c, c, inner, c, c, outer);
    gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.42, `rgba(255,255,255,${v})`); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr;
    g.beginPath(); g.moveTo(c, c); g.arc(c, c, c, a0, a1); g.closePath(); g.fill();
  }
  return k.c;
}

function paintPuff(seed: number): HTMLCanvasElement | null {
  const D = 128; const k = canvas(D, D); if (!k) return null;
  const g = k.g; const rnd = seededRng(seed);
  for (let i = 0; i < 9; i++) {
    const a = rnd() * Math.PI * 2, d = rnd() * D * 0.2, r = D * (0.16 + rnd() * 0.16);
    const x = D / 2 + Math.cos(a) * d, y = D / 2 + Math.sin(a) * d * 0.8;
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, 'rgba(255,255,255,0.6)'); gr.addColorStop(0.55, 'rgba(255,255,255,0.28)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, D, D);
  }
  return k.c;
}

let cached: HandSummonTextures | null = null;

/** The session's textures, painted on first use. Null when no 2D canvas is available (the effect then skips Pixi). */
export function handSummonTextures(): HandSummonTextures | null {
  if (cached) return cached;
  const base = heroBlastTextures();
  const card = paintPlate('card', true), oval = paintPlate('oval', true), rim = paintPlate('card', false);
  const comet = paintComet(), spark = paintSpark(), wave = paintWave(5);
  const puff = [paintPuff(13), paintPuff(29), paintPuff(41)];
  if (!base || !card || !oval || !rim || !comet || !spark || !wave || puff.some((p) => !p)) return null;
  cached = { glow: base.glow, card: tex(card), oval: tex(oval), rim: tex(rim), comet: tex(comet), spark: tex(spark), wave: tex(wave), puff: puff.map((p) => tex(p!)) };
  return cached;
}

/** Every texture of the set (the boot warm-up uploads each one). */
export function handSummonTextureList(t: HandSummonTextures): Texture[] {
  return [t.glow, t.card, t.oval, t.rim, t.comet, t.spark, t.wave, ...t.puff];
}
