/**
 * The summon-from-hand effect's textures, painted ONCE per session on 2D canvases and kept (the house method:
 * `heroBlastTextures`, the Arcana and Frost attacks). Every shape is white, so sprites tint it and additive copies
 * bloom. Nothing here is drawn per play.
 *
 *   glow      soft radial light (the Blast's own, shared): the ribbon's beads, the twinkles.
 *   aura[2]   a SOFT GLOW HUGGING a card / the token oval, hollow inside: the travelling card's outer glow, the hand
 *             card's fire glow (round 5: "a glow that hugs the card's own shape", not a rectangle outline).
 *   fill[2]   the card / oval face: a vertical gradient, brightest at the TOP (the leading edge of a card thrown up).
 *   rim[2]    a crisp 3 px rim of the card / oval.
 *   flash     the impact: a FILLED oval, white-hot core to a soft edge.
 *   sheen     a soft diagonal band, faded at both ends: the sweep across the hand card's art as it charges.
 *   spark     a small tapered streak: the impact's rays and the sparks.
 *   wave      the ground ring: a ring broken by angular noise, soft on both edges. Drawn flattened.
 *   puff[3]   dust: overlapping soft lobes.
 */
import { CanvasSource, Texture } from 'pixi.js';
import { seededRng } from './heroAttack/easing';
import { heroBlastTextures } from './heroBlast/heroBlastTextures';

export interface HandSummonTextures {
  glow: Texture; aura: [Texture, Texture]; fill: [Texture, Texture]; rim: [Texture, Texture];
  flash: Texture; sheen: Texture; spark: Texture; wave: Texture; puff: Texture[];
}
/** Index into the paired textures. */
export const CARD = 0, OVAL = 1;

export const WAVE_D = 256, WAVE_R = 0.78;
/** The plate canvases, and the share of each the shape itself fills (the rest is its glow margin). */
export const PLATE_W = 160, PLATE_H = 220, PLATE_FILL = 0.72;
export const SHEEN_W = 48, SHEEN_H = 256;

function canvas(w: number, h: number): { c: HTMLCanvasElement; g: CanvasRenderingContext2D } | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  return g ? { c, g } : null;
}
const tex = (c: HTMLCanvasElement): Texture => new Texture({ source: new CanvasSource({ resource: c }) });

function shapePath(g: CanvasRenderingContext2D, shape: 'card' | 'oval', inset: number): void {
  const cx = PLATE_W / 2, cy = PLATE_H / 2, w = PLATE_W * PLATE_FILL, h = PLATE_H * PLATE_FILL;
  g.beginPath();
  if (shape === 'oval') g.ellipse(cx, cy, w / 2 - inset, h / 2 - inset, 0, 0, Math.PI * 2);
  else g.roundRect(cx - w / 2 + inset, cy - h / 2 + inset, w - inset * 2, h - inset * 2, w * 0.1);
}

/** The soft glow round the shape, its inside cut away (so it never washes what it hugs). */
function paintAura(shape: 'card' | 'oval'): HTMLCanvasElement | null {
  const k = canvas(PLATE_W, PLATE_H); if (!k) return null;
  const g = k.g;
  g.strokeStyle = 'rgba(255,255,255,1)'; g.shadowColor = 'rgba(255,255,255,1)';
  for (const [blur, lw] of [[22, 8], [12, 5], [5, 3]] as const) { g.shadowBlur = blur; g.lineWidth = lw; shapePath(g, shape, 0); g.stroke(); }
  g.shadowBlur = 0;
  g.globalCompositeOperation = 'destination-out';
  g.fillStyle = 'rgba(0,0,0,1)'; shapePath(g, shape, 2); g.fill();
  return k.c;
}
/** The face: brightest at the top edge, fading down the card. */
function paintFill(shape: 'card' | 'oval'): HTMLCanvasElement | null {
  const k = canvas(PLATE_W, PLATE_H); if (!k) return null;
  const g = k.g, h = PLATE_H * PLATE_FILL, top = (PLATE_H - h) / 2;
  const gr = g.createLinearGradient(0, top, 0, top + h);
  gr.addColorStop(0, 'rgba(255,255,255,0.95)'); gr.addColorStop(0.35, 'rgba(255,255,255,0.5)'); gr.addColorStop(1, 'rgba(255,255,255,0.16)');
  g.fillStyle = gr; shapePath(g, shape, 1); g.fill();
  return k.c;
}
function paintRim(shape: 'card' | 'oval'): HTMLCanvasElement | null {
  const k = canvas(PLATE_W, PLATE_H); if (!k) return null;
  const g = k.g;
  g.strokeStyle = 'rgba(255,255,255,1)'; g.lineWidth = 3; g.shadowColor = 'rgba(255,255,255,0.9)'; g.shadowBlur = 3;
  shapePath(g, shape, 1); g.stroke();
  return k.c;
}
function paintFlash(): HTMLCanvasElement | null {
  const k = canvas(PLATE_W, PLATE_H); if (!k) return null;
  const g = k.g, cx = PLATE_W / 2, cy = PLATE_H / 2, w = PLATE_W * PLATE_FILL, h = PLATE_H * PLATE_FILL;
  g.save(); g.translate(cx, cy); g.scale(1, h / w);
  const gr = g.createRadialGradient(0, 0, 0, 0, 0, w / 2);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.55, 'rgba(255,255,255,0.85)'); gr.addColorStop(0.85, 'rgba(255,255,255,0.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.beginPath(); g.arc(0, 0, w / 2, 0, Math.PI * 2); g.fill();
  g.restore();
  return k.c;
}
function paintSheen(): HTMLCanvasElement | null {
  const k = canvas(SHEEN_W, SHEEN_H); if (!k) return null;
  const g = k.g;
  const across = g.createLinearGradient(0, 0, SHEEN_W, 0);
  across.addColorStop(0, 'rgba(255,255,255,0)'); across.addColorStop(0.5, 'rgba(255,255,255,1)'); across.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = across; g.fillRect(0, 0, SHEEN_W, SHEEN_H);
  g.globalCompositeOperation = 'destination-in';
  const along = g.createLinearGradient(0, 0, 0, SHEEN_H);
  along.addColorStop(0, 'rgba(0,0,0,0)'); along.addColorStop(0.2, 'rgba(0,0,0,1)'); along.addColorStop(0.8, 'rgba(0,0,0,1)'); along.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = along; g.fillRect(0, 0, SHEEN_W, SHEEN_H);
  return k.c;
}
function paintSpark(): HTMLCanvasElement | null {
  const L = 64, H = 12; const k = canvas(L, H); if (!k) return null;
  const g = k.g;
  const gr = g.createLinearGradient(0, 0, L, 0);
  gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.55, 'rgba(255,255,255,0.45)'); gr.addColorStop(0.9, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0.95)');
  g.fillStyle = gr; g.filter = 'blur(0.8px)';
  g.beginPath(); g.moveTo(2, H / 2); g.quadraticCurveTo(L * 0.6, H * 0.2, L - 4, H * 0.28); g.quadraticCurveTo(L - 1, H / 2, L - 4, H * 0.72); g.quadraticCurveTo(L * 0.6, H * 0.8, 2, H / 2); g.fill();
  return k.c;
}
/** A ring of soft wedges whose brightness and reach follow two octaves of angular noise: never a clean hoop. */
function paintWave(seed: number): HTMLCanvasElement | null {
  const D = 256; const k = canvas(D, D); if (!k) return null;
  const g = k.g; const c = D / 2, R = c * WAVE_R, rnd = seededRng(seed);
  const N = 200;
  for (let i = 0; i < N; i++) {
    const a0 = (i / N) * Math.PI * 2, a1 = ((i + 1.25) / N) * Math.PI * 2;
    const n = 0.7 + 0.2 * Math.sin(a0 * 4 + seed) + 0.14 * Math.sin(a0 * 11 + seed * 1.7) + 0.12 * (rnd() - 0.5);
    const v = Math.max(0.3, Math.min(1, n));
    const inner = R - c * 0.1 * (0.5 + v), outer = R + c * 0.14 * (0.5 + 0.7 * v);
    const gr = g.createRadialGradient(c, c, inner, c, c, outer);
    gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.45, `rgba(255,255,255,${v})`); gr.addColorStop(1, 'rgba(255,255,255,0)');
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
  const c = {
    auraC: paintAura('card'), auraO: paintAura('oval'), fillC: paintFill('card'), fillO: paintFill('oval'),
    rimC: paintRim('card'), rimO: paintRim('oval'), flash: paintFlash(), sheen: paintSheen(), spark: paintSpark(), wave: paintWave(5),
  };
  const puff = [paintPuff(13), paintPuff(29), paintPuff(41)];
  if (!base || Object.values(c).some((x) => !x) || puff.some((p) => !p)) return null;
  cached = {
    glow: base.glow, aura: [tex(c.auraC!), tex(c.auraO!)], fill: [tex(c.fillC!), tex(c.fillO!)], rim: [tex(c.rimC!), tex(c.rimO!)],
    flash: tex(c.flash!), sheen: tex(c.sheen!), spark: tex(c.spark!), wave: tex(c.wave!), puff: puff.map((p) => tex(p!)),
  };
  return cached;
}

/** Every texture of the set (the boot warm-up uploads each one). */
export function handSummonTextureList(t: HandSummonTextures): Texture[] {
  return [t.glow, ...t.aura, ...t.fill, ...t.rim, t.flash, t.sheen, t.spark, t.wave, ...t.puff];
}
