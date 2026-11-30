/**
 * The Quest effects' texture set, painted ONCE per session on 2D canvases and kept (the house method:
 * `heroArcanaTextures`). One small shared set for both effects: every light shape is white and soft, so sprites tint
 * it and additive copies bloom; nothing here is a hard-edged primitive.
 *
 *   emblem     the exclamation point. The "!" GLYPH of the card-name font (Fraunces 900), never a drawn shape, built
 *              up as one crafted gold emblem: a dark keyline, a bevel ring lit from the upper left and dark on the
 *              lower right, a faceted body (amber at the edges, pale yellow at the core, a light and a dark facet), a
 *              rim light and a specular. Stem and dot are the same glyph, so the same material.
 *   emblemWhite / sheen[6]   its silhouette (the impact flash, the glow copy) and a baked sheen sweep.
 *   shard[4]   small two-facet gold shards (what the emblem breaks into).
 *   shock[2]   a noise-broken shockwave ring, thick and thin (crossfaded as it grows: its stroke thins to nothing).
 *   smoke[3]   painted puffs (overlapping soft lobes), for dust.
 *   spark      a tapered streak, white-hot head to a soft tail.     flare   a soft six-point core flash.
 *   lens       a soft streak that tapers to nothing at both ends.   edge    a card's edge: a metal strip with a specular.
 *   glow / star / shade         soft radial light, a four-point glint, a soft dark disc.
 */
import { CanvasSource, Texture } from 'pixi.js';
import { seededRng } from '../heroAttack/easing';
import { heroBlastTextures } from '../heroBlast/heroBlastTextures';

export interface QuestFxTextures {
  glow: Texture; star: Texture; shade: Texture;
  emblem: Texture; emblemWhite: Texture; sheen: Texture[];
  shard: Texture[]; shock: Texture[]; smoke: Texture[];
  spark: Texture; flare: Texture; lens: Texture; edge: Texture;
  /** The emblem canvas, and how tall the glyph stands on it (px). */
  markW: number; markH: number; glyphH: number;
}

export const MARK_GLYPH = '!';
const MARK_W = 224, MARK_H = 400, FONT_PX = 330;
const FONT = `900 ${FONT_PX}px Fraunces, 'Outfit', Georgia, serif`;

function canvas(w: number, h: number): { c: HTMLCanvasElement; g: CanvasRenderingContext2D } | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  return g ? { c, g } : null;
}
const tex = (c: HTMLCanvasElement): Texture => new Texture({ source: new CanvasSource({ resource: c }) });

interface Glyph { x: number; y: number; top: number; h: number }
function glyph(g: CanvasRenderingContext2D): Glyph {
  g.font = FONT; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.lineJoin = 'round'; g.lineCap = 'round';
  const m = g.measureText(MARK_GLYPH);
  const asc = m.actualBoundingBoxAscent || FONT_PX * 0.72, desc = m.actualBoundingBoxDescent || 4;
  const y = MARK_H / 2 + (asc - desc) / 2;
  return { x: MARK_W / 2, y, top: y - asc, h: asc + desc };
}

function paintEmblem(): { c: HTMLCanvasElement; glyphH: number } | null {
  const k = canvas(MARK_W, MARK_H); if (!k) return null;
  const g = k.g; const p = glyph(g);
  const T = (dx = 0, dy = 0): void => g.fillText(MARK_GLYPH, p.x + dx, p.y + dy);
  const S = (w: number, dx = 0, dy = 0): void => { g.lineWidth = w; g.strokeText(MARK_GLYPH, p.x + dx, p.y + dy); };
  // 1. A soft drop shadow and the DARK KEYLINE: it is what separates the gold from a tan board and from pale art.
  g.save(); g.shadowColor = 'rgba(12,4,20,0.75)'; g.shadowBlur = 14; g.shadowOffsetX = 5; g.shadowOffsetY = 9;
  g.strokeStyle = '#1b0d22'; S(34); g.restore();
  // 2. THE BEVEL RING: lit from the upper left, dark gold on the lower right.
  const bev = g.createLinearGradient(p.x - 70, p.top, p.x + 70, p.top + p.h);
  bev.addColorStop(0, '#fff3ae'); bev.addColorStop(0.3, '#ffcf45'); bev.addColorStop(0.62, '#c9760a'); bev.addColorStop(1, '#6e3204');
  g.strokeStyle = bev; S(21);
  g.strokeStyle = 'rgba(60,24,0,0.55)'; S(9); // a dark groove between the bevel and the body
  // 3. THE BODY: deep amber at the edges, a pale yellow core down its middle (never pure white).
  const body = g.createLinearGradient(0, p.top, 0, p.top + p.h);
  body.addColorStop(0, '#ffd75e'); body.addColorStop(0.35, '#ffb81c'); body.addColorStop(0.7, '#ee8a00'); body.addColorStop(0.76, '#ffd04a'); body.addColorStop(0.88, '#ffb21a'); body.addColorStop(1, '#e07c00'); // the stem and the dot each run the same pale-to-amber range
  g.fillStyle = body; T();
  g.globalCompositeOperation = 'source-atop';
  const core = g.createLinearGradient(p.x - 58, 0, p.x + 58, 0);
  core.addColorStop(0, 'rgba(170,70,0,0.55)'); core.addColorStop(0.3, 'rgba(255,214,90,0)'); core.addColorStop(0.46, 'rgba(255,240,170,0.5)');
  core.addColorStop(0.58, 'rgba(255,214,90,0)'); core.addColorStop(1, 'rgba(120,44,0,0.7)');
  g.fillStyle = core; g.fillRect(0, 0, MARK_W, MARK_H);
  // 4. FACETS: a lit plane on the left of the centre line, a shaded one on the right, cut on a slant like a gem.
  g.fillStyle = 'rgba(255,250,214,0.12)';
  g.beginPath(); g.moveTo(0, 0); g.lineTo(p.x - 6, 0); g.lineTo(p.x + 10, MARK_H); g.lineTo(0, MARK_H); g.closePath(); g.fill();
  g.fillStyle = 'rgba(96,36,0,0.24)';
  g.beginPath(); g.moveTo(p.x + 16, 0); g.lineTo(MARK_W, 0); g.lineTo(MARK_W, MARK_H); g.lineTo(p.x + 30, MARK_H); g.closePath(); g.fill();
  g.fillStyle = 'rgba(255,255,236,0.2)'; // the crown facet across the top of the stem
  g.beginPath(); g.moveTo(0, p.top); g.lineTo(MARK_W, p.top); g.lineTo(MARK_W, p.top + p.h * 0.1); g.lineTo(0, p.top + p.h * 0.2); g.closePath(); g.fill();
  // 5. The lower-right shade inside the body, and the dot's own lit crown, so stem and dot read as one cut of metal.
  const low = g.createLinearGradient(p.x - 50, p.top, p.x + 60, p.top + p.h);
  low.addColorStop(0, 'rgba(255,255,255,0)'); low.addColorStop(0.7, 'rgba(110,40,0,0)'); low.addColorStop(1, 'rgba(84,28,0,0.6)');
  g.fillStyle = low; g.fillRect(0, 0, MARK_W, MARK_H);
  const dot = g.createRadialGradient(p.x - 12, p.y - p.h * 0.115, 2, p.x - 4, p.y - p.h * 0.085, p.h * 0.1);
  dot.addColorStop(0, 'rgba(255,250,214,0.85)'); dot.addColorStop(0.5, 'rgba(255,220,110,0.3)'); dot.addColorStop(1, 'rgba(255,200,60,0)');
  g.fillStyle = dot; g.fillRect(0, p.y - p.h * 0.24, MARK_W, p.h * 0.3);
  // 6. RIM LIGHT on the upper left edge of the body, and a specular on the stem.
  g.strokeStyle = 'rgba(255,253,232,0.9)'; S(5, -3.5, -4.5);
  g.fillStyle = body; g.globalAlpha = 0.9; T(0.8, 1); g.globalAlpha = 1;
  g.fillStyle = core; g.globalAlpha = 0.6; g.fillRect(0, 0, MARK_W, MARK_H); g.globalAlpha = 1;
  g.fillStyle = 'rgba(255,255,244,0.85)';
  g.beginPath(); g.ellipse(p.x - 17, p.top + p.h * 0.2, 4.5, p.h * 0.13, 0.07, 0, Math.PI * 2); g.fill();
  g.globalCompositeOperation = 'source-over';
  return { c: k.c, glyphH: p.h };
}

function paintEmblemWhite(): HTMLCanvasElement | null {
  const k = canvas(MARK_W, MARK_H); if (!k) return null;
  const g = k.g; const p = glyph(g);
  g.strokeStyle = '#fff'; g.lineWidth = 20; g.strokeText(MARK_GLYPH, p.x, p.y);
  g.fillStyle = '#fff'; g.fillText(MARK_GLYPH, p.x, p.y);
  return k.c;
}

/** One sheen frame: a soft diagonal band at `at` (0..1 across the glyph), kept only inside it. */
function paintSheen(at: number): HTMLCanvasElement | null {
  const k = canvas(MARK_W, MARK_H); if (!k) return null;
  const g = k.g; const p = glyph(g);
  g.fillStyle = '#fff'; g.fillText(MARK_GLYPH, p.x, p.y);
  g.globalCompositeOperation = 'source-in';
  const x = -MARK_W * 0.4 + at * MARK_W * 1.8;
  const band = g.createLinearGradient(x - 56, 0, x + 56, 76);
  band.addColorStop(0, 'rgba(255,255,255,0)'); band.addColorStop(0.5, 'rgba(255,255,255,1)'); band.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = band; g.fillRect(0, 0, MARK_W, MARK_H);
  return k.c;
}

/** A gold shard: an irregular sliver with a lit facet, a shaded facet and a dark keyline. Four cuts. */
function paintShard(i: number): HTMLCanvasElement | null {
  const D = 48; const k = canvas(D, D); if (!k) return null;
  const g = k.g;
  const cuts: number[][][] = [
    [[24, 3], [40, 30], [22, 45], [9, 26]], [[20, 4], [43, 18], [30, 44], [6, 34]],
    [[26, 2], [36, 22], [28, 46], [12, 30]], [[10, 10], [38, 6], [42, 34], [18, 42]],
  ];
  const c = cuts[i % cuts.length]!;
  const path = (pts: number[][]): void => { g.beginPath(); pts.forEach(([x, y], j) => (j ? g.lineTo(x!, y!) : g.moveTo(x!, y!))); g.closePath(); };
  g.lineJoin = 'round';
  path(c); g.strokeStyle = '#2a1206'; g.lineWidth = 5; g.stroke();
  path(c); g.fillStyle = '#ffb81c'; g.fill();
  path([c[0]!, c[1]!, c[2]!]); g.fillStyle = '#c96a04'; g.fill(); // the shaded facet
  path([c[0]!, c[2]!, c[3]!]); g.fillStyle = '#ffe58a'; g.fill(); // the lit facet
  g.strokeStyle = 'rgba(255,253,230,0.9)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(c[0]![0]!, c[0]![1]!); g.lineTo(c[3]![0]!, c[3]![1]!); g.stroke();
  return k.c;
}

/** A shockwave ring: a crisp inner edge, a soft outer falloff, broken by noise so it is never a perfect circle. */
function paintShock(D: number, width: number, seed: number): HTMLCanvasElement | null {
  const k = canvas(D, D); if (!k) return null;
  const g = k.g; const c = D / 2, R = c * 0.84, rnd = seededRng(seed);
  const N = 220;
  for (let i = 0; i < N; i++) {
    const a0 = (i / N) * Math.PI * 2, a1 = ((i + 1.2) / N) * Math.PI * 2;
    // Two octaves of angular noise set this arc's brightness and how far it flares outward.
    const n = 0.55 + 0.3 * Math.sin(a0 * 5 + seed) + 0.22 * Math.sin(a0 * 13 + seed * 2.3) + 0.18 * (rnd() - 0.5);
    const v = Math.max(0.08, Math.min(1, n));
    const out = R + c * width * (0.5 + 0.9 * v);
    const gr = g.createRadialGradient(c, c, R - 1.5, c, c, out);
    gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.06, `rgba(255,255,255,${v})`);
    gr.addColorStop(0.35, `rgba(255,255,255,${v * 0.45})`); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr;
    g.beginPath(); g.moveTo(c, c); g.arc(c, c, c, a0, a1); g.closePath(); g.fill();
  }
  return k.c;
}

/** A dust puff: several overlapping soft lobes, lumpy at the edge, denser low and in the middle. Three shapes. */
function paintSmoke(seed: number): HTMLCanvasElement | null {
  const D = 128; const k = canvas(D, D); if (!k) return null;
  const g = k.g; const rnd = seededRng(seed);
  for (let i = 0; i < 9; i++) {
    const a = rnd() * Math.PI * 2, d = rnd() * D * 0.2, r = D * (0.16 + rnd() * 0.16);
    const x = D / 2 + Math.cos(a) * d, y = D / 2 + Math.sin(a) * d * 0.8;
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, 'rgba(255,255,255,0.5)'); gr.addColorStop(0.55, 'rgba(255,255,255,0.22)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, D, D);
  }
  return k.c;
}

/** A spark: a tapered streak along +X, a white-hot head on the right and a soft tail to nothing on the left. */
function paintSpark(): HTMLCanvasElement | null {
  const L = 96, H = 16; const k = canvas(L, H); if (!k) return null;
  const g = k.g;
  const gr = g.createLinearGradient(0, 0, L, 0);
  gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.55, 'rgba(255,255,255,0.4)'); gr.addColorStop(0.9, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0.9)');
  g.fillStyle = gr; g.filter = 'blur(1.2px)';
  g.beginPath(); g.moveTo(2, H / 2); g.quadraticCurveTo(L * 0.6, H * 0.18, L - 5, H * 0.3); g.quadraticCurveTo(L - 1, H / 2, L - 5, H * 0.7); g.quadraticCurveTo(L * 0.6, H * 0.82, 2, H / 2); g.fill();
  return k.c;
}

/** A soft streak, bright in the middle and tapering to nothing at both ends (the flip's seam, the flare's arms). */
function paintLens(): HTMLCanvasElement | null {
  const L = 256, H = 32; const k = canvas(L, H); if (!k) return null;
  const g = k.g;
  g.translate(L / 2, H / 2); g.scale(L / H, 1);
  const gr = g.createRadialGradient(0, 0, 0, 0, 0, H / 2);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.18, 'rgba(255,255,255,0.7)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.18)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(-H / 2, -H / 2, H, H);
  return k.c;
}

/** A soft six-point flash: three lens streaks crossed over a hot centre. */
function paintFlare(lens: HTMLCanvasElement): HTMLCanvasElement | null {
  const D = 256; const k = canvas(D, D); if (!k) return null;
  const g = k.g; const c = D / 2;
  const gr = g.createRadialGradient(c, c, 0, c, c, c * 0.5);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.3, 'rgba(255,255,255,0.5)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, D, D);
  g.globalCompositeOperation = 'lighter';
  [0.2, 1.3, 2.25].forEach((a, i) => { g.save(); g.translate(c, c); g.rotate(a); g.scale(i === 0 ? 1 : 0.72, i === 0 ? 0.7 : 0.5); g.drawImage(lens, -128, -16); g.restore(); });
  return k.c;
}

/** A card's edge seen side-on: a vertical strip of frame metal, darker at its sides, a specular down it, soft ends. */
function paintEdge(): HTMLCanvasElement | null {
  const W = 24, H = 256; const k = canvas(W, H); if (!k) return null;
  const g = k.g;
  const m = g.createLinearGradient(0, 0, W, 0);
  m.addColorStop(0, 'rgba(60,54,48,0)'); m.addColorStop(0.2, '#5d554b'); m.addColorStop(0.42, '#f3efe6'); m.addColorStop(0.55, '#b9b1a3'); m.addColorStop(0.8, '#4b443c'); m.addColorStop(1, 'rgba(40,36,32,0)');
  g.fillStyle = m; g.beginPath(); g.roundRect(0, 6, W, H - 12, 10); g.fill();
  g.globalCompositeOperation = 'destination-in';
  const v = g.createLinearGradient(0, 0, 0, H);
  v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(0.07, 'rgba(0,0,0,1)'); v.addColorStop(0.93, 'rgba(0,0,0,1)'); v.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = v; g.fillRect(0, 0, W, H);
  return k.c;
}

function paintShade(D: number): HTMLCanvasElement | null {
  const k = canvas(D, D); if (!k) return null;
  const r = D / 2;
  const gr = k.g.createRadialGradient(r, r, 0, r, r, r);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.8)'); gr.addColorStop(0.82, 'rgba(255,255,255,0.25)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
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

/** Has the emblem's font loaded? Until it has, the textures are not painted (a fallback face would be baked in). */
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
  const emblem = paintEmblem(), white = paintEmblemWhite(), lens = paintLens(), spark = paintSpark(), edge = paintEdge();
  const shade = paintShade(96), star = paintStar(48);
  const flare = lens ? paintFlare(lens) : null;
  if (!base || !emblem || !white || !lens || !spark || !edge || !shade || !star || !flare) return null;
  const list = <T>(n: number, f: (i: number) => T | null): T[] | null => { const out: T[] = []; for (let i = 0; i < n; i++) { const v = f(i); if (!v) return null; out.push(v); } return out; };
  const sheen = list(6, (i) => paintSheen(i / 5)), shard = list(4, paintShard), smoke = list(3, (i) => paintSmoke(11 + i * 7));
  const shock = list(2, (i) => paintShock(256, i === 0 ? 0.2 : 0.07, 3 + i));
  if (!sheen || !shard || !smoke || !shock) return null;
  cached = {
    glow: base.glow, star: tex(star), shade: tex(shade), emblem: tex(emblem.c), emblemWhite: tex(white), sheen: sheen.map(tex),
    shard: shard.map(tex), shock: shock.map(tex), smoke: smoke.map(tex), spark: tex(spark), flare: tex(flare), lens: tex(lens), edge: tex(edge),
    markW: MARK_W, markH: MARK_H, glyphH: emblem.glyphH,
  };
  return cached;
}

/** Every texture, for the boot warm-up (uploading them before the first play). */
export function questFxTextureList(t: QuestFxTextures): Texture[] {
  return [t.glow, t.star, t.shade, t.emblem, t.emblemWhite, ...t.sheen, ...t.shard, ...t.shock, ...t.smoke, t.spark, t.flare, t.lens, t.edge];
}
