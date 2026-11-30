/**
 * The Quest effects' texture set, painted ONCE per session on 2D canvases and kept (the house method:
 * `heroArcanaTextures`). One small shared set for both effects: every light shape is white and soft, so sprites tint
 * it and additive copies bloom; nothing here is a hard-edged primitive.
 *
 *   emblem     the exclamation point, PAINTED (no exclamation art exists): a tapered stem, a clear gap and a round
 *              dot, each a piece of gold with three value bands, an inner bevel, a hard-edged highlight and
 *              warm bounce light on its underside, on a dark keyline.
 *              It has THICKNESS: a side face swept down and right of the front face, a keyline that thins where
 *              the light hits, and a warm rim light on its upper-left edge.
 *   emblemWhite / emblemGlow / sheen[6]   its silhouette (the impact flash), its blurred glow (drawn behind it)
 *              and a baked sheen sweep.
 *   glyphRing  the evolve's engraved ring of small stars and marks (the house motif).   ember   a hot dot.
 *   shard[4]   two-facet gold shards in four cuts: sliver, wedge, chunk, chip (what the emblem breaks into).
 *   shock[2]   an irregular noise-broken shockwave ring, a thick amber body and a thin white-hot inner edge.
 *   smoke[3]   painted puffs (overlapping soft lobes), for dust.
 *   spark      a tapered streak, white-hot head to a soft tail.     flare   a soft six-point core flash.
 *   lens       a soft streak that tapers to nothing at both ends.   edge    a card's edge: a metal strip with a specular.
 *   glow / star / shade / rim   soft radial light, a four-point glint, a soft dark disc, a hollow band for a card's rim.
 */
import { CanvasSource, Texture } from 'pixi.js';
import { seededRng } from '../heroAttack/easing';
import { heroBlastTextures } from '../heroBlast/heroBlastTextures';

export interface QuestFxTextures {
  glow: Texture; star: Texture; shade: Texture; rim: Texture;
  emblem: Texture; emblemWhite: Texture; emblemGlow: Texture; sheen: Texture[];
  glyphRing: Texture; ember: Texture; drop: Texture;
  shard: Texture[]; shock: Texture[]; smoke: Texture[];
  spark: Texture; flare: Texture; lens: Texture; edge: Texture;
  /** The emblem canvas, and how tall the mark stands on it (px). */
  markW: number; markH: number; glyphH: number;
}

function canvas(w: number, h: number): { c: HTMLCanvasElement; g: CanvasRenderingContext2D } | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  return g ? { c, g } : null;
}
const tex = (c: HTMLCanvasElement): Texture => new Texture({ source: new CanvasSource({ resource: c }) });

/**
 * THE MARK'S SHAPE on its canvas: a tapered stem (broad at the top), a clear GAP, and a round dot no wider than the
 * stem's top. Two separate shapes: the gap is what makes an exclamation point read at board size.
 */
const MARK_W = 224, MARK_H = 400;
const MK = { cx: 112, top: 34, h: 332, topW: 126, botW: 62, stem: 0.63, gap: 0.125 } as const;
const STEM_BOT = MK.top + MK.h * MK.stem;
const DOT_R = (MK.h * (1 - MK.stem - MK.gap)) / 2, DOT_CY = MK.top + MK.h - DOT_R;
/** The mark's gap (of its height) and its dot's width against the stem's top (tests). */
export const MARK_SHAPE = { gap: MK.gap, dotOverStemTop: (DOT_R * 2) / MK.topW } as const;

function stemPath(g: CanvasRenderingContext2D, grow = 0): void {
  const x = MK.cx, t = MK.top - grow, b = STEM_BOT + grow, wt = MK.topW / 2 + grow, wb = MK.botW / 2 + grow, r = 34 + grow, rb = 20 + grow;
  g.beginPath();
  g.moveTo(x - wt + r, t); g.lineTo(x + wt - r, t); g.quadraticCurveTo(x + wt, t, x + wt - 2, t + r);
  g.lineTo(x + wb, b - rb); g.quadraticCurveTo(x + wb - 1, b, x + wb - rb, b);
  g.lineTo(x - wb + rb, b); g.quadraticCurveTo(x - wb + 1, b, x - wb, b - rb);
  g.lineTo(x - wt + 2, t + r); g.quadraticCurveTo(x - wt, t, x - wt + r, t);
  g.closePath();
}
function dotPath(g: CanvasRenderingContext2D, grow = 0): void {
  g.beginPath(); g.arc(MK.cx, DOT_CY, DOT_R + grow, 0, Math.PI * 2);
}

/**
 * One piece of the mark, painted as METAL: three value bands on a slant (pale upper left, mid gold, dark amber lower
 * right) with hard steps between them, an inner bevel, a hard-edged highlight shape, and warm light bounced up onto
 * its underside. `x0..y1` is the piece's box.
 */
function paintMetal(g: CanvasRenderingContext2D, path: () => void, x0: number, y0: number, x1: number, y1: number, highlight: () => void): void {
  g.save();
  path(); g.clip();
  const w = x1 - x0, h = y1 - y0, slant = Math.min(h, w * 1.1);
  const bands = g.createLinearGradient(x0, y0, x1, y0 + slant);
  bands.addColorStop(0, '#f4e0a0'); bands.addColorStop(0.2, '#eccb70'); bands.addColorStop(0.24, '#dba42c'); bands.addColorStop(0.6, '#cc9226');
  bands.addColorStop(0.64, '#a3611a'); bands.addColorStop(1, '#75400f');
  g.fillStyle = bands; g.fillRect(x0 - 20, y0 - 20, w + 40, h + 40);
  // The length of the piece: a little darker toward its foot, so a tall stem is not one flat stripe.
  const fall = g.createLinearGradient(0, y0, 0, y1);
  fall.addColorStop(0, 'rgba(255,240,190,0.16)'); fall.addColorStop(0.55, 'rgba(120,60,10,0)'); fall.addColorStop(1, 'rgba(96,44,8,0.3)');
  g.fillStyle = fall; g.fillRect(x0 - 20, y0 - 20, w + 40, h + 40);
  // WARM BOUNCE LIGHT on the underside.
  const bounce = g.createLinearGradient(0, y1, 0, y1 - Math.min(46, h * 0.5));
  bounce.addColorStop(0, 'rgba(255,146,58,0.75)'); bounce.addColorStop(1, 'rgba(255,146,58,0)');
  g.fillStyle = bounce; g.fillRect(x0 - 20, y1 - 60, w + 40, 80);
  // THE BEVEL: the front face's edge rolls away from the light. Dark only where it turns from the light (lower
  // right), nothing at the lit edge, so there is no even outline all round.
  g.lineJoin = 'round';
  const roll = g.createLinearGradient(x0, y0, x1, y0 + slant);
  roll.addColorStop(0, 'rgba(86,38,6,0)'); roll.addColorStop(0.45, 'rgba(86,38,6,0.18)'); roll.addColorStop(1, 'rgba(70,30,4,0.75)');
  path(); g.strokeStyle = roll; g.lineWidth = 12; g.stroke();
  // THE RIM LIGHT: a warm, hard line hugging the upper-left edge, fading out by the middle of the piece.
  const rim = g.createLinearGradient(x0, y0, x0 + w * 0.9, y0 + slant * 0.9);
  rim.addColorStop(0, 'rgba(255,250,222,1)'); rim.addColorStop(0.4, 'rgba(255,236,170,0.75)'); rim.addColorStop(0.75, 'rgba(255,220,140,0)');
  path(); g.strokeStyle = rim; g.lineWidth = 9; g.stroke();
  // THE HIGHLIGHT: a hard-edged shape, not a soft streak.
  g.fillStyle = 'rgba(255,250,226,0.94)'; highlight();
  g.restore();
}

/** Mix two #rrggbb colours (`u` = 0 is `a`), as a css colour. */
function mixHex(a: string, b: string, u: number): string {
  const p = (s: string, i: number): number => parseInt(s.slice(1 + i * 2, 3 + i * 2), 16);
  const c = [0, 1, 2].map((i) => Math.round(p(a, i) + (p(b, i) - p(a, i)) * u));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
}

/**
 * The mark's GLOW: its silhouette, grown and blurred, white. Drawn additive BEHIND the emblem (never over it), it is
 * what lifts the gold off a tan board; it also carries the impact flash, as light round the mark, not on it.
 */
function paintEmblemGlow(): HTMLCanvasElement | null {
  const k = canvas(MARK_W, MARK_H); if (!k) return null;
  const g = k.g;
  g.filter = 'blur(13px)'; g.fillStyle = '#fff';
  g.translate(DEPTH.n * DEPTH.dx * 0.5, DEPTH.n * DEPTH.dy * 0.5);
  stemPath(g, 14); g.fill(); dotPath(g, 14); g.fill();
  return k.c;
}

/** How far the mark's side face (its thickness) reaches down and right of its front face, in canvas px. */
const DEPTH = { n: 13, dx: 0.85, dy: 1.0 } as const;

function paintEmblem(): { c: HTMLCanvasElement; glyphH: number } | null {
  const k = canvas(MARK_W, MARK_H); if (!k) return null;
  const g = k.g, x = MK.cx;
  const both = (grow: number): void => { stemPath(g, grow); g.fill(); dotPath(g, grow); g.fill(); };
  // 1. A soft contact shadow, then the DARK KEYLINE. The keyline is swept along the depth, so it is a hair at the
  //    lit upper left and full weight at the lower right, where the side face turns away from the light.
  g.save(); g.shadowColor = 'rgba(12,4,20,0.55)'; g.shadowBlur = 14; g.shadowOffsetX = 6; g.shadowOffsetY = 10;
  g.fillStyle = '#24110a'; g.translate(DEPTH.n * DEPTH.dx, DEPTH.n * DEPTH.dy); both(6); g.restore();
  g.fillStyle = '#24110a';
  for (let i = 0; i <= DEPTH.n; i += 1) { g.save(); g.translate(i * DEPTH.dx, i * DEPTH.dy); both(i === 0 ? 3 : 6); g.restore(); }
  // 2. THE SIDE FACE: the gold's thickness, the silhouette swept down and right, darker the deeper it goes, with a
  //    warm lip where it meets the front face (the bevel catching bounce light).
  for (let i = DEPTH.n; i >= 1; i -= 1) {
    const u = i / DEPTH.n;
    g.save(); g.translate(i * DEPTH.dx, i * DEPTH.dy);
    g.fillStyle = mixHex('#c98a2e', '#5c2c0b', u); both(0);
    g.restore();
  }
  // 3. The stem and the dot, the same metal.
  paintMetal(g, () => stemPath(g), x - MK.topW / 2, MK.top, x + MK.topW / 2, STEM_BOT, () => {
    g.beginPath(); g.moveTo(x - 40, MK.top + 24); g.lineTo(x - 18, MK.top + 24); g.lineTo(x - 20, MK.top + 126); g.lineTo(x - 31, MK.top + 100); g.closePath(); g.fill();
    g.beginPath(); g.moveTo(x - 27, MK.top + 142); g.lineTo(x - 19, MK.top + 138); g.lineTo(x - 17, MK.top + 164); g.closePath(); g.fill();
  });
  paintMetal(g, () => dotPath(g), x - DOT_R, DOT_CY - DOT_R, x + DOT_R, DOT_CY + DOT_R, () => {
    g.beginPath(); g.moveTo(x - 25, DOT_CY - 8); g.quadraticCurveTo(x - 21, DOT_CY - 27, x - 3, DOT_CY - 27); g.quadraticCurveTo(x - 15, DOT_CY - 19, x - 17, DOT_CY - 5); g.closePath(); g.fill();
  });
  return { c: k.c, glyphH: MK.h };
}

function paintEmblemWhite(): HTMLCanvasElement | null {
  const k = canvas(MARK_W, MARK_H); if (!k) return null;
  const g = k.g;
  g.fillStyle = '#fff'; stemPath(g, 4); g.fill(); dotPath(g, 4); g.fill();
  return k.c;
}

/** One sheen frame: a soft diagonal band at `at` (0..1 across the mark), kept only inside it. */
function paintSheen(at: number): HTMLCanvasElement | null {
  const k = canvas(MARK_W, MARK_H); if (!k) return null;
  const g = k.g;
  g.fillStyle = '#fff'; stemPath(g); g.fill(); dotPath(g); g.fill();
  g.globalCompositeOperation = 'source-in';
  const x = -MARK_W * 0.4 + at * MARK_W * 1.8;
  const band = g.createLinearGradient(x - 56, 0, x + 56, 76);
  band.addColorStop(0, 'rgba(255,255,255,0)'); band.addColorStop(0.5, 'rgba(255,255,255,1)'); band.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = band; g.fillRect(0, 0, MARK_W, MARK_H);
  return k.c;
}

/**
 * A gold shard, in four different cuts: a long sliver, a wedge, a chunk and a chip. Each has a lit facet and a
 * shaded one and a THIN dark keyline, which disappears of its own accord when the shard is drawn small.
 */
function paintShard(i: number): HTMLCanvasElement | null {
  const D = 48; const k = canvas(D, D); if (!k) return null;
  const g = k.g;
  // [outline, lit facet]
  const cuts: number[][][][] = [
    [[[5, 42], [38, 4], [44, 9], [15, 44]], [[5, 42], [38, 4], [26, 26]]], // sliver
    [[[7, 40], [22, 5], [43, 34], [28, 44]], [[7, 40], [22, 5], [24, 30]]], // wedge
    [[[9, 14], [30, 5], [43, 22], [36, 42], [13, 40]], [[9, 14], [30, 5], [24, 24], [13, 40]]], // chunk
    [[[14, 16], [34, 12], [38, 32], [18, 36]], [[14, 16], [34, 12], [18, 36]]], // chip
  ];
  const [out, lit] = cuts[i % cuts.length]!;
  const path = (pts: number[][]): void => { g.beginPath(); pts.forEach(([x, y], j) => (j ? g.lineTo(x!, y!) : g.moveTo(x!, y!))); g.closePath(); };
  g.lineJoin = 'round';
  path(out!); g.strokeStyle = '#2a1206'; g.lineWidth = 2.5; g.stroke();
  path(out!); g.fillStyle = '#b8741c'; g.fill(); // the shaded facet
  path(lit!); g.fillStyle = '#f2d484'; g.fill(); // the lit facet
  g.strokeStyle = 'rgba(255,252,232,0.95)'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(out![0]![0]!, out![0]![1]!); g.lineTo(out![1]![0]!, out![1]![1]!); g.stroke();
  return k.c;
}

/**
 * A shockwave ring: a crisp inner edge and a soft outer falloff, BROKEN BY NOISE with no repeating pattern (smooth
 * random values round the ring at unrelated scales), so it is never a perfect circle and never a cog: its
 * brightness, its thickness and its radius all wander, and it has a few true gaps.
 */
function paintShock(D: number, width: number, seed: number): HTMLCanvasElement | null {
  const k = canvas(D, D); if (!k) return null;
  const g = k.g; const c = D / 2, R = c * 0.8, rnd = seededRng(seed);
  // Smooth looping noise: `n` random knots round the circle, cosine-blended.
  const noise = (n: number): ((a: number) => number) => {
    const knots = Array.from({ length: n }, () => rnd());
    return (a: number): number => { const f = (a / (Math.PI * 2)) * n, i = Math.floor(f), u = (1 - Math.cos((f - i) * Math.PI)) / 2; return knots[i % n]! * (1 - u) + knots[(i + 1) % n]! * u; };
  };
  const n1 = noise(7), n2 = noise(17), n3 = noise(41), n4 = noise(11);
  const N = 900, step = (Math.PI * 2) / N;
  for (let i = 0; i < N; i++) {
    const a = i * step;
    const bright = Math.max(0, Math.min(1, (0.55 * n1(a) + 0.3 * n2(a) + 0.3 * n3(a)) * 1.5 - 0.28)); // true gaps where it falls to 0
    if (bright <= 0.01) continue;
    const r = R * (1 + 0.035 * (n4(a) - 0.5)), out = r + c * width * (0.35 + 1.3 * n2(a) * n1(a) + 0.4 * n3(a));
    const gr = g.createRadialGradient(c, c, r - 1.5, c, c, Math.min(c, out));
    gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.08, `rgba(255,255,255,${bright})`);
    gr.addColorStop(0.4, `rgba(255,255,255,${bright * 0.4})`); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr;
    g.beginPath(); g.moveTo(c, c); g.arc(c, c, c, a - step * 0.1, a + step * 1.1); g.closePath(); g.fill();
  }
  return k.c;
}

/** A soft band for a card's rim: hollow in the middle (nothing of it lies over the art). */
function paintRim(D: number): HTMLCanvasElement | null {
  const k = canvas(D, D); if (!k) return null;
  const r = D / 2;
  const gr = k.g.createRadialGradient(r, r, 0, r, r, r);
  gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.72, 'rgba(255,255,255,0)'); gr.addColorStop(0.82, 'rgba(255,255,255,0.75)');
  gr.addColorStop(0.87, 'rgba(255,255,255,0.9)'); gr.addColorStop(0.93, 'rgba(255,255,255,0.3)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  k.g.fillStyle = gr; k.g.fillRect(0, 0, D, D);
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

/**
 * THE GLYPH RING (the evolve's house motif): a thin engraved double ring with a band of small marks between, a
 * four-point star at the quarters and the eighths, lozenges and paired ticks between them. White, so it is tinted;
 * hollow, so it lies round the card and never over it.
 */
function paintGlyphRing(D: number): HTMLCanvasElement | null {
  const k = canvas(D, D); if (!k) return null;
  const g = k.g, c = D / 2, r0 = c * 0.84, r1 = c * 0.94, rm = (r0 + r1) / 2;
  g.strokeStyle = '#fff'; g.fillStyle = '#fff';
  g.shadowColor = 'rgba(255,255,255,0.9)'; g.shadowBlur = 4;
  g.lineWidth = 2.2; g.beginPath(); g.arc(c, c, r0, 0, Math.PI * 2); g.stroke();
  g.lineWidth = 1.4; g.beginPath(); g.arc(c, c, r1, 0, Math.PI * 2); g.stroke();
  const at = (a: number, r: number): [number, number] => [c + Math.cos(a) * r, c + Math.sin(a) * r];
  const star = (a: number, s: number): void => {
    const [x, y] = at(a, rm);
    g.save(); g.translate(x, y); g.rotate(a);
    g.beginPath(); g.moveTo(0, -s); g.lineTo(s * 0.22, -s * 0.22); g.lineTo(s, 0); g.lineTo(s * 0.22, s * 0.22); g.lineTo(0, s); g.lineTo(-s * 0.22, s * 0.22); g.lineTo(-s, 0); g.lineTo(-s * 0.22, -s * 0.22); g.closePath(); g.fill();
    g.restore();
  };
  const N = 32;
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2;
    if (i % 8 === 0) star(a, (r1 - r0) * 0.95);
    else if (i % 4 === 0) star(a, (r1 - r0) * 0.6);
    else if (i % 2 === 0) { const [x, y] = at(a, rm); g.save(); g.translate(x, y); g.rotate(a); g.beginPath(); g.moveTo(-2.2, 0); g.lineTo(0, -3.2); g.lineTo(2.2, 0); g.lineTo(0, 3.2); g.closePath(); g.fill(); g.restore(); }
    else for (const d of [-0.035, 0.035]) { const [xa, ya] = at(a + d, r0 + 2.5), [xb, yb] = at(a + d, r1 - 2.5); g.lineWidth = 1.2; g.beginPath(); g.moveTo(xa, ya); g.lineTo(xb, yb); g.stroke(); }
  }
  return k.c;
}

/** An ember: a small hot core in a soft round glow. */
function paintEmber(D: number): HTMLCanvasElement | null {
  const k = canvas(D, D); if (!k) return null;
  const c = D / 2, gr = k.g.createRadialGradient(c, c, 0, c, c, c);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.18, 'rgba(255,255,255,0.95)'); gr.addColorStop(0.36, 'rgba(255,255,255,0.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  k.g.fillStyle = gr; k.g.fillRect(0, 0, D, D);
  return k.c;
}

/** A lifted card's drop shadow: a soft disc with a FULL body out to 60% of its radius, then a quick soft edge. */
function paintDrop(D: number): HTMLCanvasElement | null {
  const k = canvas(D, D); if (!k) return null;
  const r = D / 2, gr = k.g.createRadialGradient(r, r, 0, r, r, r);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.6, 'rgba(255,255,255,0.95)'); gr.addColorStop(0.8, 'rgba(255,255,255,0.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  k.g.fillStyle = gr; k.g.fillRect(0, 0, D, D);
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
let unavailable = false;

/** The session's textures, painted on first use. Null when no 2D canvas is available (the effects then skip Pixi). */
export function questFxTextures(): QuestFxTextures | null {
  if (cached || unavailable) return cached;
  unavailable = true; // set back below on success: a page with no 2D canvas is asked once, not on every play
  const base = heroBlastTextures();
  const emblem = paintEmblem(), white = paintEmblemWhite(), emblemGlow = paintEmblemGlow(), glyphRing = paintGlyphRing(256), ember = paintEmber(32), drop = paintDrop(96), lens = paintLens(), spark = paintSpark(), edge = paintEdge();
  const shade = paintShade(96), star = paintStar(48), rim = paintRim(192);
  const flare = lens ? paintFlare(lens) : null;
  if (!base || !emblem || !white || !emblemGlow || !glyphRing || !ember || !drop || !lens || !spark || !edge || !shade || !star || !rim || !flare) return null;
  const list = <T>(n: number, f: (i: number) => T | null): T[] | null => { const out: T[] = []; for (let i = 0; i < n; i++) { const v = f(i); if (!v) return null; out.push(v); } return out; };
  const sheen = list(6, (i) => paintSheen(i / 5)), shard = list(4, paintShard), smoke = list(3, (i) => paintSmoke(11 + i * 7));
  const shock = list(2, (i) => paintShock(256, i === 0 ? 0.2 : 0.06, 3 + i * 5));
  if (!sheen || !shard || !smoke || !shock) return null;
  unavailable = false;
  cached = {
    glow: base.glow, star: tex(star), shade: tex(shade), rim: tex(rim), emblem: tex(emblem.c), emblemWhite: tex(white), emblemGlow: tex(emblemGlow), glyphRing: tex(glyphRing), ember: tex(ember), drop: tex(drop), sheen: sheen.map(tex),
    shard: shard.map(tex), shock: shock.map(tex), smoke: smoke.map(tex), spark: tex(spark), flare: tex(flare), lens: tex(lens), edge: tex(edge),
    markW: MARK_W, markH: MARK_H, glyphH: emblem.glyphH,
  };
  return cached;
}

/** Every texture, for the boot warm-up (uploading them before the first play). */
export function questFxTextureList(t: QuestFxTextures): Texture[] {
  return [t.glow, t.star, t.shade, t.rim, t.emblem, t.emblemWhite, t.emblemGlow, t.glyphRing, t.ember, t.drop, ...t.sheen, ...t.shard, ...t.shock, ...t.smoke, t.spark, t.flare, t.lens, t.edge];
}
