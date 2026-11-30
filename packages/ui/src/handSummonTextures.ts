/**
 * The summon-from-hand effect's textures, painted ONCE per session on 2D canvases and kept (the house method:
 * `heroBlastTextures`, the Arcana and Frost attacks). Every shape is white and soft, so sprites tint it and additive
 * copies bloom. Nothing here is a hard-edged primitive, and nothing is drawn per play.
 *
 *   glow    soft radial light (the Blast's own, shared).
 *   comet   the travelling light: a teardrop along +X, a white-hot head on the right and a tail that thins to nothing.
 *   spark   a small tapered streak (the landing's few sparks).
 *   wave    the landing's ground wave: a ring broken by angular noise, soft on both edges. Drawn flattened, under the cards.
 *   puff[3] dust: overlapping soft lobes, three shapes.
 */
import { CanvasSource, Texture } from 'pixi.js';
import { seededRng } from './heroAttack/easing';
import { heroBlastTextures } from './heroBlast/heroBlastTextures';

export interface HandSummonTextures { glow: Texture; comet: Texture; spark: Texture; wave: Texture; puff: Texture[] }

/** The comet canvas: its length, and where the head's centre sits along it (a sprite anchors there). */
export const COMET_L = 256, COMET_H = 64, COMET_HEAD = 0.86;
export const WAVE_D = 256, WAVE_R = 0.78;

function canvas(w: number, h: number): { c: HTMLCanvasElement; g: CanvasRenderingContext2D } | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  return g ? { c, g } : null;
}
const tex = (c: HTMLCanvasElement): Texture => new Texture({ source: new CanvasSource({ resource: c }) });

/** Built from soft discs laid along the axis, each a little smaller and fainter than the one ahead of it. */
function paintComet(): HTMLCanvasElement | null {
  const k = canvas(COMET_L, COMET_H); if (!k) return null;
  const g = k.g, cy = COMET_H / 2, head = COMET_L * COMET_HEAD;
  const N = 46;
  for (let i = 0; i < N; i++) {
    const u = i / (N - 1); // 0 = the tail's end, 1 = the head
    const x = 8 + (head - 8) * u;
    const r = 2 + (COMET_H * 0.42 - 2) * Math.pow(u, 1.7);
    const a = 0.03 + 0.3 * Math.pow(u, 2.4);
    const gr = g.createRadialGradient(x, cy, 0, x, cy, r);
    gr.addColorStop(0, `rgba(255,255,255,${a})`); gr.addColorStop(0.5, `rgba(255,255,255,${a * 0.45})`); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(x - r, cy - r, r * 2, r * 2);
  }
  // The head: a hot core.
  const hr = COMET_H * 0.46;
  const gr = g.createRadialGradient(head, cy, 0, head, cy, hr);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,0.8)'); gr.addColorStop(0.6, 'rgba(255,255,255,0.2)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(head - hr, cy - hr, hr * 2, hr * 2);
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
    const n = 0.5 + 0.28 * Math.sin(a0 * 4 + seed) + 0.2 * Math.sin(a0 * 11 + seed * 1.7) + 0.2 * (rnd() - 0.5);
    const v = Math.max(0.06, Math.min(1, n));
    const inner = R - c * 0.1 * (0.4 + v), outer = R + c * 0.16 * (0.4 + 0.8 * v);
    const gr = g.createRadialGradient(c, c, inner, c, c, outer);
    gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.42, `rgba(255,255,255,${v * 0.8})`); gr.addColorStop(1, 'rgba(255,255,255,0)');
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
    gr.addColorStop(0, 'rgba(255,255,255,0.5)'); gr.addColorStop(0.55, 'rgba(255,255,255,0.2)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, D, D);
  }
  return k.c;
}

let cached: HandSummonTextures | null = null;

/** The session's textures, painted on first use. Null when no 2D canvas is available (the effect then skips Pixi). */
export function handSummonTextures(): HandSummonTextures | null {
  if (cached) return cached;
  const base = heroBlastTextures();
  const comet = paintComet(), spark = paintSpark(), wave = paintWave(5);
  const puff = [paintPuff(13), paintPuff(29), paintPuff(41)];
  if (!base || !comet || !spark || !wave || puff.some((p) => !p)) return null;
  cached = { glow: base.glow, comet: tex(comet), spark: tex(spark), wave: tex(wave), puff: puff.map((p) => tex(p!)) };
  return cached;
}

/** Every texture of the set (the boot warm-up uploads each one). */
export function handSummonTextureList(t: HandSummonTextures): Texture[] {
  return [t.glow, t.comet, t.spark, t.wave, ...t.puff];
}
