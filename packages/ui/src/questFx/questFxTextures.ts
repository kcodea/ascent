/**
 * The Quest effects' textures, painted ONCE per session on 2D canvases and kept (the house method: `heroArcanaTextures`).
 * Light shapes are white, so every sprite tints them. The exclamation point is the one coloured picture: it is the "!"
 * GLYPH of the game's card-name font (Fraunces 900), never a drawn shape, laid down in layers on a canvas so it reads
 * as a lit gold emblem and not flat text:
 *
 *   drop shadow | dark round outline | gold vertical gradient | top bevel highlight + bottom bevel shade (inside the
 *   glyph only) | a thin bright inner rim
 *
 * Alongside it: the glyph's white silhouette (the impact flash and the glow copy), six SHEEN frames (a soft diagonal
 * band clipped to the glyph, at six places across it: crossfading them is the sweep, with no mask and no filter), and
 * five SHARDS (the same picture cut along fixed lines, each a texture of its own, so the mark can break apart).
 */
import { CanvasSource, Texture } from 'pixi.js';
import { heroBlastTextures } from '../heroBlast/heroBlastTextures';

export interface QuestFxTextures {
  glow: Texture; spark: Texture; streak: Texture; ring: Texture; beam: Texture;
  /** A thick soft ring (a shockwave's first frames; it crossfades to the thin `ring` as it grows). */
  ringThick: Texture;
  /** A shockwave ring: a thin crisp leading edge with a soft glow trailing inside it. */
  wave: Texture;
  /** A soft wide band (the card's rim light). */
  rim: Texture;
  /** Soft light rays round a centre. */
  rays: Texture;
  /** A four-point glitter star. */
  star: Texture;
  /** A soft-edged puff (dust, the ground shadow). */
  puff: Texture;
  /** The exclamation point, fully lit. `markW` x `markH` px, anchored at its centre. */
  mark: Texture;
  markWhite: Texture;
  sheen: Texture[];
  /** The mark cut into shards: each texture is the whole canvas with one region kept, plus that region's centre (0..1). */
  shards: { tex: Texture; cx: number; cy: number }[];
  markW: number; markH: number;
}

export const MARK_GLYPH = '!';
const MARK_W = 160, MARK_H = 288;
const FONT = `900 250px Fraunces, 'Outfit', Georgia, serif`;

function canvas(w: number, h: number): { c: HTMLCanvasElement; g: CanvasRenderingContext2D } | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  return g ? { c, g } : null;
}
const tex = (c: HTMLCanvasElement): Texture => new Texture({ source: new CanvasSource({ resource: c }) });

function glyph(g: CanvasRenderingContext2D): { x: number; y: number } {
  g.font = FONT; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.lineJoin = 'round'; g.lineCap = 'round';
  const m = g.measureText(MARK_GLYPH);
  const asc = m.actualBoundingBoxAscent || 180, desc = m.actualBoundingBoxDescent || 4;
  return { x: MARK_W / 2, y: MARK_H / 2 + (asc - desc) / 2 };
}

function paintMark(): HTMLCanvasElement | null {
  const k = canvas(MARK_W, MARK_H); if (!k) return null;
  const g = k.g; const p = glyph(g);
  // Drop shadow + the dark outline in one pass (a stroked glyph with ROUND joins: no mitre spikes).
  g.save();
  g.shadowColor = 'rgba(20,8,0,0.7)'; g.shadowBlur = 10; g.shadowOffsetY = 7;
  g.strokeStyle = '#2f1500'; g.lineWidth = 20; g.strokeText(MARK_GLYPH, p.x, p.y);
  g.restore();
  g.strokeStyle = '#7a3c00'; g.lineWidth = 11; g.strokeText(MARK_GLYPH, p.x, p.y);
  // The gold body: a vertical ramp, pale at the top, deep amber at the foot.
  const body = g.createLinearGradient(0, p.y - 190, 0, p.y + 6);
  body.addColorStop(0, '#fff6c2'); body.addColorStop(0.28, '#ffd95a'); body.addColorStop(0.62, '#ffb81f'); body.addColorStop(1, '#e07c00');
  g.fillStyle = body; g.fillText(MARK_GLYPH, p.x, p.y);
  // Bevel, inside the glyph only: a light edge from the top left, a warm shade from the bottom right, a hot inner rim.
  g.globalCompositeOperation = 'source-atop';
  g.lineWidth = 9; g.strokeStyle = 'rgba(150,62,0,0.55)'; g.strokeText(MARK_GLYPH, p.x + 3, p.y + 4);
  g.lineWidth = 7; g.strokeStyle = 'rgba(255,253,232,0.85)'; g.strokeText(MARK_GLYPH, p.x - 3, p.y - 4);
  g.fillStyle = body; g.globalAlpha = 0.86; g.fillText(MARK_GLYPH, p.x, p.y); g.globalAlpha = 1;
  const gloss = g.createLinearGradient(0, p.y - 190, 0, p.y - 80);
  gloss.addColorStop(0, 'rgba(255,255,255,0.55)'); gloss.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gloss; g.fillRect(0, 0, MARK_W, MARK_H);
  g.globalCompositeOperation = 'source-over';
  return k.c;
}

function paintMarkWhite(): HTMLCanvasElement | null {
  const k = canvas(MARK_W, MARK_H); if (!k) return null;
  const g = k.g; const p = glyph(g);
  g.strokeStyle = '#fff'; g.lineWidth = 16; g.strokeText(MARK_GLYPH, p.x, p.y);
  g.fillStyle = '#fff'; g.fillText(MARK_GLYPH, p.x, p.y);
  return k.c;
}

/** One sheen frame: a soft diagonal white band at `at` (0..1 across the glyph, left to right), kept only inside it. */
function paintSheen(at: number): HTMLCanvasElement | null {
  const k = canvas(MARK_W, MARK_H); if (!k) return null;
  const g = k.g; const p = glyph(g);
  g.fillStyle = '#fff'; g.fillText(MARK_GLYPH, p.x, p.y);
  g.globalCompositeOperation = 'source-in';
  const x = -MARK_W * 0.4 + at * MARK_W * 1.8;
  const band = g.createLinearGradient(x - 46, 0, x + 46, 60);
  band.addColorStop(0, 'rgba(255,255,255,0)'); band.addColorStop(0.5, 'rgba(255,255,255,1)'); band.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = band; g.fillRect(0, 0, MARK_W, MARK_H);
  return k.c;
}

/** Where the mark breaks: five regions (fractions of the canvas) that tile it. Fixed, so a replay breaks the same way. */
const SHARD_CUTS: readonly (readonly [number, number])[][] = [
  [[0, 0], [1, 0], [1, 0.24], [0.52, 0.31], [0, 0.2]],
  [[0, 0.2], [0.52, 0.31], [0.44, 0.58], [0, 0.52]],
  [[1, 0.24], [1, 0.6], [0.44, 0.58], [0.52, 0.31]],
  [[0, 0.52], [0.44, 0.58], [1, 0.6], [1, 0.76], [0, 0.74]],
  [[0, 0.74], [1, 0.76], [1, 1], [0, 1]],
];

function paintShard(mark: HTMLCanvasElement, cut: readonly (readonly [number, number])[]): { c: HTMLCanvasElement; cx: number; cy: number } | null {
  const k = canvas(MARK_W, MARK_H); if (!k) return null;
  const g = k.g;
  g.beginPath();
  cut.forEach(([x, y], i) => (i === 0 ? g.moveTo(x * MARK_W, y * MARK_H) : g.lineTo(x * MARK_W, y * MARK_H)));
  g.closePath(); g.clip();
  g.drawImage(mark, 0, 0);
  const cx = cut.reduce((s, q) => s + q[0], 0) / cut.length, cy = cut.reduce((s, q) => s + q[1], 0) / cut.length;
  return { c: k.c, cx, cy };
}

/** Soft rays: sixteen wedges of uneven width and brightness, falling off to nothing at the rim. White. */
function paintRays(D: number): HTMLCanvasElement | null {
  const k = canvas(D, D); if (!k) return null;
  const g = k.g; const c = D / 2;
  const widths = [0.16, 0.07, 0.12, 0.05, 0.18, 0.08, 0.1, 0.06, 0.15, 0.07, 0.13, 0.05, 0.17, 0.09, 0.11, 0.06];
  const bright = [1, 0.5, 0.8, 0.4, 0.95, 0.55, 0.7, 0.45, 0.9, 0.5, 0.75, 0.4, 1, 0.6, 0.7, 0.45];
  g.filter = 'blur(2px)';
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2, w = widths[i]!;
    const gr = g.createRadialGradient(c, c, 0, c, c, c * 0.98);
    gr.addColorStop(0, `rgba(255,255,255,${bright[i]})`); gr.addColorStop(0.35, `rgba(255,255,255,${bright[i]! * 0.5})`); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr;
    g.beginPath(); g.moveTo(c, c); g.arc(c, c, c * 0.98, a - w / 2, a + w / 2); g.closePath(); g.fill();
  }
  return k.c;
}

function paintRingThick(D: number): HTMLCanvasElement | null {
  const k = canvas(D, D); if (!k) return null;
  k.g.shadowColor = '#fff'; k.g.shadowBlur = D * 0.07;
  k.g.strokeStyle = '#fff'; k.g.lineWidth = D * 0.17;
  k.g.beginPath(); k.g.arc(D / 2, D / 2, D * 0.33, 0, Math.PI * 2); k.g.stroke();
  return k.c;
}

/** The shockwave: transparent inside, a soft glow building to a thin crisp edge at the rim, nothing beyond it. */
function paintWave(D: number): HTMLCanvasElement | null {
  const k = canvas(D, D); if (!k) return null;
  const r = D / 2;
  const gr = k.g.createRadialGradient(r, r, 0, r, r, r);
  gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.6, 'rgba(255,255,255,0)'); gr.addColorStop(0.8, 'rgba(255,255,255,0.1)');
  gr.addColorStop(0.9, 'rgba(255,255,255,0.32)'); gr.addColorStop(0.945, 'rgba(255,255,255,0.75)'); gr.addColorStop(0.962, 'rgba(255,255,255,1)');
  gr.addColorStop(0.978, 'rgba(255,255,255,1)'); gr.addColorStop(0.992, 'rgba(255,255,255,0.25)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  k.g.fillStyle = gr; k.g.fillRect(0, 0, D, D);
  return k.c;
}

/** The rim light: a soft band, brightest in its middle, at 0.8 of the radius. */
function paintRim(D: number): HTMLCanvasElement | null {
  const k = canvas(D, D); if (!k) return null;
  const r = D / 2;
  const gr = k.g.createRadialGradient(r, r, 0, r, r, r);
  gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.62, 'rgba(255,255,255,0)'); gr.addColorStop(0.78, 'rgba(255,255,255,0.55)');
  gr.addColorStop(0.83, 'rgba(255,255,255,0.9)'); gr.addColorStop(0.9, 'rgba(255,255,255,0.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  k.g.fillStyle = gr; k.g.fillRect(0, 0, D, D);
  return k.c;
}

/** A puff: a soft disc with a flatter top than a glow, so a tinted, low-alpha one reads as dust and not as light. */
function paintPuff(D: number): HTMLCanvasElement | null {
  const k = canvas(D, D); if (!k) return null;
  const r = D / 2;
  const gr = k.g.createRadialGradient(r, r, 0, r, r, r);
  gr.addColorStop(0, 'rgba(255,255,255,0.95)'); gr.addColorStop(0.45, 'rgba(255,255,255,0.75)'); gr.addColorStop(0.8, 'rgba(255,255,255,0.22)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  k.g.fillStyle = gr; k.g.fillRect(0, 0, D, D);
  return k.c;
}

function paintStar(D: number): HTMLCanvasElement | null {
  const k = canvas(D, D); if (!k) return null;
  const g = k.g; const c = D / 2;
  const gl = g.createRadialGradient(c, c, 0, c, c, c * 0.5);
  gl.addColorStop(0, 'rgba(255,255,255,0.9)'); gl.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gl; g.fillRect(0, 0, D, D);
  g.fillStyle = '#fff';
  const diamond = (rx: number, ry: number): void => { g.beginPath(); g.moveTo(c, c - ry); g.lineTo(c + rx, c); g.lineTo(c, c + ry); g.lineTo(c - rx, c); g.closePath(); g.fill(); };
  diamond(D * 0.07, D * 0.48); diamond(D * 0.48, D * 0.07);
  return k.c;
}

let cached: QuestFxTextures | null = null;
let fontReady = false;

/** Has the mark's font loaded? Until it has, the textures are not painted (a fallback face would be baked in). */
export function questFontReady(): boolean {
  if (fontReady || typeof document === 'undefined') return fontReady;
  try { fontReady = document.fonts.check(`900 64px Fraunces`); } catch { fontReady = true; }
  return fontReady;
}

/** Ask for the font now (boot). Resolves when it is usable, or after `capMs` either way. */
export function loadQuestFont(capMs = 4000): Promise<void> {
  if (typeof document === 'undefined' || !document.fonts?.load) { fontReady = true; return Promise.resolve(); }
  const cap = new Promise<void>((r) => { setTimeout(r, capMs); });
  return Promise.race([document.fonts.load(`900 64px Fraunces`, MARK_GLYPH).then(() => undefined, () => undefined), cap]).then(() => { fontReady = true; });
}

/** The session's textures, painted on first use. Null when no 2D canvas is available (the effects then skip Pixi). */
export function questFxTextures(): QuestFxTextures | null {
  if (cached) return cached;
  const base = heroBlastTextures();
  const mark = paintMark(), white = paintMarkWhite(), rays = paintRays(256), thick = paintRingThick(160), puff = paintPuff(96), star = paintStar(48), wave = paintWave(256), rim = paintRim(192);
  if (!base || !mark || !white || !rays || !thick || !puff || !star || !wave || !rim) return null;
  const sheen: Texture[] = [];
  for (let i = 0; i < 6; i++) { const s = paintSheen(i / 5); if (!s) return null; sheen.push(tex(s)); }
  const shards: QuestFxTextures['shards'] = [];
  for (const cut of SHARD_CUTS) { const s = paintShard(mark, cut); if (!s) return null; shards.push({ tex: tex(s.c), cx: s.cx, cy: s.cy }); }
  cached = { ...base, ringThick: tex(thick), wave: tex(wave), rim: tex(rim), rays: tex(rays), star: tex(star), puff: tex(puff), mark: tex(mark), markWhite: tex(white), sheen, shards, markW: MARK_W, markH: MARK_H };
  return cached;
}

/** Every texture, for the boot warm-up (uploading them before the first play). */
export function questFxTextureList(t: QuestFxTextures): Texture[] {
  return [t.glow, t.spark, t.streak, t.ring, t.beam, t.ringThick, t.wave, t.rim, t.rays, t.star, t.puff, t.mark, t.markWhite, ...t.sheen, ...t.shards.map((s) => s.tex)];
}
