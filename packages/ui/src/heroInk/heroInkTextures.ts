/**
 * The Inkstroke's textures, painted ONCE per session on 2D canvases and kept (about 1.2 MB of GPU memory on top of the
 * shared Blast / Arcana set it reuses for glows, rings and stars). The ink is painted in its own colours (a near-black
 * with a faint violet sheen), so its sprites and meshes draw untinted on a NORMAL blend; the light textures are white
 * and tinted.
 *
 * The BRUSHSTROKE is the subject (owner bar: no clip art, real ink): U runs along the stroke (0 = where the brush
 * presses down, 1 = where it lifts off), V across it. It is built from ~70 BRISTLES, each a line of ink with its own
 * offset, load and the point where it runs dry, laid over a solid body: the head is a rounded press, the body solid
 * with faint bristle streaks and a wet violet sheen, and the tail breaks up into dry-brush hairs and gaps. A few specks
 * of spatter sit round it. The glow is the same profile blurred (a canvas shadow, which every browser supports).
 */
import { CanvasSource, Texture } from 'pixi.js';
import { seededRng } from '../heroAttack/easing';
import { heroArcanaTextures } from '../heroArcana/heroArcanaTextures';
import type { HeroInkTextures } from './heroInkScene';

/** The brush textures' size (px). The stroke's widest point spans `BRUSH_FILL` of the height. */
export const BRUSH_W = 512;
export const BRUSH_H = 128;
export const BRUSH_FILL = 0.6;
export const DROP_D = 64;
export const BLOOM_D = 192;
export const DISC_D = 256;
export const SMOKE_D = 128;
export const SLIVER_W = 64;
export const SLIVER_H = 128;

function canvas(w: number, h: number): { c: HTMLCanvasElement; g: CanvasRenderingContext2D } | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  return g ? { c, g } : null;
}

const tex = (c: HTMLCanvasElement): Texture => new Texture({ source: new CanvasSource({ resource: c }) });

/** The brush's half-width along U (0..1 of the max): a rounded press, full through the body, a long taper to the lift. */
export function brushProfile(u: number): number {
  if (u < 0) return 0;
  if (u < 0.09) return 0.62 + 0.38 * Math.sin((u / 0.09) * Math.PI / 2);
  if (u >= 1) return 0;
  return Math.pow(1 - (u - 0.09) / 0.91, 0.62);
}

interface BrushOpts { seed: number; ink: [number, number, number]; sheen: boolean; specks: boolean }

/** Paint one brushstroke onto `g` (BRUSH_W x BRUSH_H). */
function paintBrush(g: CanvasRenderingContext2D, o: BrushOpts): void {
  const r = seededRng(o.seed);
  const W = BRUSH_W, H = BRUSH_H, cy = H / 2, hw = (H * BRUSH_FILL) / 2;
  const x0 = 10, x1 = W - 6, span = x1 - x0;
  const wob = (u: number): number => 1 + 0.05 * Math.sin(u * 13 + o.seed) + 0.03 * Math.sin(u * 31 + o.seed * 2);
  const half = (u: number): number => hw * brushProfile(u) * wob(u);
  const mid = (u: number): number => cy + H * 0.025 * Math.sin(u * 3.2 + o.seed);
  const col = (k: number, a: number): string => `rgba(${Math.round(o.ink[0] * k)},${Math.round(o.ink[1] * k)},${Math.round(o.ink[2] * k)},${a})`;

  // The solid body: the profile filled from the press to where the bristles start to part (a little ragged).
  g.fillStyle = col(1, 1);
  g.beginPath();
  const N = 80;
  const uBody = 0.52;
  for (let i = 0; i <= N; i++) { const u = (i / N) * uBody; g.lineTo(x0 + span * u, mid(u) - half(u) * (0.96 + 0.04 * r())); }
  for (let i = N; i >= 0; i--) { const u = (i / N) * uBody; g.lineTo(x0 + span * u, mid(u) + half(u) * (0.96 + 0.04 * r())); }
  g.closePath(); g.fill();
  // The rounded press at the head.
  g.beginPath(); g.ellipse(x0 + half(0.02) * 0.55, mid(0.02), half(0.02) * 0.7, half(0.02), 0, 0, Math.PI * 2); g.fill();

  // The bristles: each a line of ink across the stroke's length that runs dry at its own point; the outer ones run
  // out first, and toward its end a bristle skips (the dry-brush gaps).
  const B = 72;
  g.lineCap = 'round';
  for (let b = 0; b < B; b++) {
    const t = (b / (B - 1)) * 2 - 1; // -1..1 across the stroke
    const edge = Math.abs(t);
    const load = clamp01(0.95 - 0.55 * edge * edge + (r() - 0.5) * 0.35);
    const dryAt = 0.5 + 0.5 * load; // where this bristle lifts (u)
    const lw = ((2 * hw) / B) * (1.6 + r() * 1.4);
    const k = 0.7 + r() * 0.9; // tone variation (a lighter or darker hair)
    const jit = (r() - 0.5) * 0.06;
    let u = 0;
    let drawing = r() > 0.1;
    g.lineWidth = lw;
    while (u < dryAt) {
      const step = 0.006 + r() * 0.01;
      const dry = clamp01((u - (dryAt - 0.3)) / 0.3); // 0 wet, 1 dry
      if (drawing) {
        const a = (1 - 0.65 * dry) * (0.75 + 0.25 * r());
        const ua = u, ub = Math.min(dryAt, u + step);
        g.strokeStyle = col(k, a);
        g.beginPath();
        g.moveTo(x0 + span * ua, mid(ua) + (t + jit) * half(ua));
        g.lineTo(x0 + span * ub, mid(ub) + (t + jit) * half(ub));
        g.stroke();
      }
      // A dry bristle skips more and more often as it runs out.
      if (r() < 0.03 + dry * 0.45) drawing = !drawing || r() < 0.4;
      u += step;
    }
  }

  if (o.sheen) {
    // Faint bristle streaks inside the black and a wet violet sheen along its upper side (drawn only on the ink).
    g.save();
    g.globalCompositeOperation = 'source-atop';
    g.lineCap = 'round';
    for (let i = 0; i < 26; i++) {
      const t = (r() * 2 - 1) * 0.85;
      const ua = r() * 0.15, ub = 0.35 + r() * 0.45;
      g.strokeStyle = `rgba(${70 + Math.round(r() * 40)},${55 + Math.round(r() * 30)},${110 + Math.round(r() * 50)},${0.1 + r() * 0.14})`;
      g.lineWidth = 0.7 + r() * 1.1;
      g.beginPath();
      for (let j = 0; j <= 20; j++) { const u = ua + ((ub - ua) * j) / 20; g.lineTo(x0 + span * u, mid(u) + t * half(u)); }
      g.stroke();
    }
    const sh = g.createLinearGradient(x0, 0, x0 + span * 0.6, 0);
    sh.addColorStop(0, 'rgba(190,170,255,0)'); sh.addColorStop(0.15, 'rgba(190,170,255,0.32)'); sh.addColorStop(1, 'rgba(190,170,255,0)');
    g.strokeStyle = sh; g.lineWidth = 2.2;
    g.beginPath();
    for (let j = 0; j <= 40; j++) { const u = 0.03 + (0.55 * j) / 40; g.lineTo(x0 + span * u, mid(u) - half(u) * 0.5); }
    g.stroke();
    g.restore();
  }

  if (o.specks) {
    // Spatter: specks round the press and thrown off the tail.
    for (let i = 0; i < 26; i++) {
      const tail = i > 8;
      const u = tail ? 0.6 + r() * 0.4 : r() * 0.15;
      const off = (r() < 0.5 ? -1 : 1) * (half(u) + 3 + r() * (tail ? 16 : 9));
      const s = 0.6 + r() * (tail ? 1.8 : 2.4);
      g.fillStyle = col(1, 0.85);
      g.beginPath(); g.arc(x0 + span * u + (r() - 0.5) * 8, mid(u) + off, s, 0, Math.PI * 2); g.fill();
    }
  }
}

const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));

/** A brushstroke in ink (the two ink strokes use two seeds, so they are not copies). */
function brushInk(seed: number): HTMLCanvasElement | null {
  const k = canvas(BRUSH_W, BRUSH_H); if (!k) return null;
  paintBrush(k.g, { seed, ink: [8, 5, 13], sheen: true, specks: true });
  return k.c;
}

/** The white cut's brushstroke (white, so the light layer can tint it). */
function brushWhite(): HTMLCanvasElement | null {
  const k = canvas(BRUSH_W, BRUSH_H); if (!k) return null;
  paintBrush(k.g, { seed: 41, ink: [255, 255, 255], sheen: false, specks: true });
  return k.c;
}

/** The bleed: the stroke's profile, solid and blurred into a soft halo (white; tinted violet). */
function brushGlow(): HTMLCanvasElement | null {
  const k = canvas(BRUSH_W, BRUSH_H); if (!k) return null;
  const g = k.g;
  const W = BRUSH_W, H = BRUSH_H, cy = H / 2, hw = (H * BRUSH_FILL) / 2;
  const x0 = 10, span = W - 16;
  // Drawn far off the canvas with its shadow thrown back on: a blur every browser can paint.
  const OFF = 4000;
  g.shadowColor = 'rgba(255,255,255,1)';
  g.shadowBlur = 16;
  g.shadowOffsetX = OFF;
  g.fillStyle = '#fff';
  for (let pass = 0; pass < 2; pass++) {
    g.beginPath();
    const N = 80;
    for (let i = 0; i <= N; i++) { const u = i / N; g.lineTo(x0 + span * u - OFF, cy - hw * brushProfile(u) * 0.95); }
    for (let i = N; i >= 0; i--) { const u = i / N; g.lineTo(x0 + span * u - OFF, cy + hw * brushProfile(u) * 0.95); }
    g.closePath(); g.fill();
  }
  return k.c;
}

/** An ink droplet: a dark bead, a pin of white light top left and a faint violet rim bottom right. */
function paintDrop(): HTMLCanvasElement | null {
  const k = canvas(DROP_D, DROP_D); if (!k) return null;
  const g = k.g;
  const c = DROP_D / 2, R = DROP_D / 2 - 3;
  const body = g.createRadialGradient(c - R * 0.2, c - R * 0.25, R * 0.1, c, c, R);
  body.addColorStop(0, 'rgb(28,20,44)'); body.addColorStop(0.55, 'rgb(9,6,15)'); body.addColorStop(1, 'rgb(5,3,9)');
  g.fillStyle = body; g.beginPath(); g.arc(c, c, R, 0, Math.PI * 2); g.fill();
  g.strokeStyle = 'rgba(160,130,255,0.45)'; g.lineWidth = 2;
  g.beginPath(); g.arc(c, c, R - 2, 0.15 * Math.PI, 0.75 * Math.PI); g.stroke();
  const hi = g.createRadialGradient(c - R * 0.35, c - R * 0.38, 0, c - R * 0.35, c - R * 0.38, R * 0.3);
  hi.addColorStop(0, 'rgba(255,255,255,0.9)'); hi.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = hi; g.beginPath(); g.arc(c - R * 0.35, c - R * 0.38, R * 0.3, 0, Math.PI * 2); g.fill();
  return k.c;
}

/**
 * An ink BLOOM (ink dropped in water): a soft lobed blot built from overlapping soft discs, feathered at its edge, with
 * fine tendrils reaching out and a faint sheen inside. Never a hard disc.
 */
function paintBloom(seed: number): HTMLCanvasElement | null {
  const k = canvas(BLOOM_D, BLOOM_D); if (!k) return null;
  const g = k.g;
  const r = seededRng(seed);
  const c = BLOOM_D / 2;
  const blob = (x: number, y: number, rad: number, a: number): void => {
    const gr = g.createRadialGradient(x, y, 0, x, y, rad);
    gr.addColorStop(0, `rgba(6,4,10,${a})`); gr.addColorStop(0.55, `rgba(8,5,14,${a * 0.92})`); gr.addColorStop(0.82, `rgba(10,7,18,${a * 0.5})`); gr.addColorStop(1, 'rgba(10,7,18,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(x, y, rad, 0, Math.PI * 2); g.fill();
  };
  blob(c, c, c * 0.62, 1);
  for (let i = 0; i < 16; i++) {
    const a = r() * Math.PI * 2, d = c * (0.2 + r() * 0.38);
    blob(c + Math.cos(a) * d, c + Math.sin(a) * d, c * (0.16 + r() * 0.24), 0.75 + r() * 0.25);
  }
  // Tendrils: thin curling feelers of ink reaching out past the edge.
  g.lineCap = 'round';
  for (let i = 0; i < 11; i++) {
    let a = r() * Math.PI * 2;
    let x = c + Math.cos(a) * c * 0.5, y = c + Math.sin(a) * c * 0.5;
    let w = 2.6 + r() * 2.2;
    const steps = 9 + Math.floor(r() * 6);
    for (let s = 0; s < steps; s++) {
      a += (r() - 0.5) * 0.7;
      const nx = x + Math.cos(a) * 4.2, ny = y + Math.sin(a) * 4.2;
      if (Math.hypot(nx - c, ny - c) > c - 4) break;
      g.strokeStyle = `rgba(8,5,14,${0.75 * (1 - s / steps)})`; g.lineWidth = w;
      g.beginPath(); g.moveTo(x, y); g.lineTo(nx, ny); g.stroke();
      x = nx; y = ny; w *= 0.86;
    }
  }
  // A faint sheen swirl inside (only on the ink).
  g.save();
  g.globalCompositeOperation = 'source-atop';
  for (let i = 0; i < 5; i++) {
    g.strokeStyle = `rgba(120,95,190,${0.08 + r() * 0.08})`; g.lineWidth = 1 + r() * 2;
    const a0 = r() * Math.PI * 2;
    g.beginPath(); g.arc(c + (r() - 0.5) * 30, c + (r() - 0.5) * 30, c * (0.2 + r() * 0.3), a0, a0 + 1 + r() * 1.5); g.stroke();
  }
  g.restore();
  return k.c;
}

/**
 * The SOAK: the portrait fully drowned in ink. A disc with a living, mottled inside (darker pools and faint sheen
 * swirls, so its slow turn reads as wet ink moving) and violet light caught just inside its rim.
 */
function paintDisc(): HTMLCanvasElement | null {
  const k = canvas(DISC_D, DISC_D); if (!k) return null;
  const g = k.g;
  const r = seededRng(77);
  const c = DISC_D / 2, R = DISC_D / 2 - 2;
  const body = g.createRadialGradient(c, c, 0, c, c, R);
  body.addColorStop(0, 'rgb(7,5,11)'); body.addColorStop(0.8, 'rgb(9,6,15)'); body.addColorStop(0.97, 'rgba(12,8,20,1)'); body.addColorStop(1, 'rgba(12,8,20,0)');
  g.fillStyle = body; g.beginPath(); g.arc(c, c, R, 0, Math.PI * 2); g.fill();
  g.save();
  g.globalCompositeOperation = 'source-atop';
  for (let i = 0; i < 26; i++) {
    const a = r() * Math.PI * 2, d = R * Math.sqrt(r()) * 0.8, rad = R * (0.12 + r() * 0.22);
    const x = c + Math.cos(a) * d, y = c + Math.sin(a) * d;
    const gr = g.createRadialGradient(x, y, 0, x, y, rad);
    const lit = i % 3 === 0;
    gr.addColorStop(0, lit ? 'rgba(60,44,104,0.22)' : 'rgba(0,0,0,0.35)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(x, y, rad, 0, Math.PI * 2); g.fill();
  }
  for (let i = 0; i < 9; i++) {
    g.strokeStyle = `rgba(140,115,220,${0.06 + r() * 0.08})`; g.lineWidth = 1 + r() * 2.2;
    const a0 = r() * Math.PI * 2;
    g.beginPath(); g.arc(c + (r() - 0.5) * R * 0.5, c + (r() - 0.5) * R * 0.5, R * (0.25 + r() * 0.45), a0, a0 + 0.6 + r() * 1.4); g.stroke();
  }
  // Violet light caught just inside the rim.
  const rim = g.createRadialGradient(c, c, R * 0.8, c, c, R);
  rim.addColorStop(0, 'rgba(150,120,255,0)'); rim.addColorStop(0.75, 'rgba(150,120,255,0.18)'); rim.addColorStop(0.93, 'rgba(175,150,255,0.5)'); rim.addColorStop(1, 'rgba(175,150,255,0)');
  g.fillStyle = rim; g.fillRect(0, 0, DISC_D, DISC_D);
  g.restore();
  return k.c;
}

/** A puff of ink smoke: soft overlapping dark lobes, thin at the edge. */
function paintSmoke(): HTMLCanvasElement | null {
  const k = canvas(SMOKE_D, SMOKE_D); if (!k) return null;
  const g = k.g;
  const r = seededRng(19);
  const c = SMOKE_D / 2;
  for (let i = 0; i < 9; i++) {
    const a = r() * Math.PI * 2, d = c * 0.28 * r();
    const x = c + Math.cos(a) * d, y = c + Math.sin(a) * d, rad = c * (0.4 + r() * 0.3);
    const gr = g.createRadialGradient(x, y, 0, x, y, rad);
    gr.addColorStop(0, 'rgba(14,9,24,0.32)'); gr.addColorStop(0.6, 'rgba(16,11,28,0.16)'); gr.addColorStop(1, 'rgba(16,11,28,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(x, y, rad, 0, Math.PI * 2); g.fill();
  }
  return k.c;
}

/**
 * A SLIVER of the hardened ink skin: an irregular, jagged, glassy shard (never a wedge), dark with a lighter facet and
 * a pale violet highlight along one or two of its edges.
 */
function paintSliver(seed: number): HTMLCanvasElement | null {
  const k = canvas(SLIVER_W, SLIVER_H); if (!k) return null;
  const g = k.g;
  const r = seededRng(seed);
  const cx = SLIVER_W / 2, cy = SLIVER_H / 2;
  // An elongated jagged outline: 6 to 8 points round an ellipse, each pushed in or out.
  const n = 6 + Math.floor(r() * 3);
  const pts: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + (r() - 0.5) * 0.5;
    const rad = 0.55 + r() * 0.45;
    pts.push([cx + Math.cos(a) * (SLIVER_W / 2 - 4) * rad * (0.7 + 0.3 * Math.abs(Math.cos(a))), cy + Math.sin(a) * (SLIVER_H / 2 - 4) * rad]);
  }
  const path = (): void => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); };
  const body = g.createLinearGradient(0, 0, SLIVER_W, SLIVER_H);
  body.addColorStop(0, 'rgb(30,22,50)'); body.addColorStop(0.4, 'rgb(10,7,17)'); body.addColorStop(1, 'rgb(6,4,10)');
  path(); g.fillStyle = body; g.fill();
  // A lighter facet (a flat plane of the shard catching the light).
  g.save(); path(); g.clip();
  const fi = Math.floor(r() * n);
  const f = pts[fi]!, f2 = pts[(fi + 2 + Math.floor(r() * (n - 3))) % n]!;
  g.fillStyle = 'rgba(80,62,140,0.28)';
  g.beginPath(); g.moveTo(f[0], f[1]); g.lineTo(cx + (r() - 0.5) * 20, cy + (r() - 0.5) * 30); g.lineTo(f2[0], f2[1]); g.closePath(); g.fill();
  g.restore();
  // Edge highlights on two adjacent edges.
  const e = Math.floor(r() * n);
  g.strokeStyle = 'rgba(225,212,255,0.9)'; g.lineWidth = 1.4; g.lineJoin = 'round';
  g.beginPath(); g.moveTo(pts[e]![0], pts[e]![1]); g.lineTo(pts[(e + 1) % n]![0], pts[(e + 1) % n]![1]); g.lineTo(pts[(e + 2) % n]![0], pts[(e + 2) % n]![1]); g.stroke();
  g.strokeStyle = 'rgba(160,130,255,0.35)'; g.lineWidth = 1;
  path(); g.stroke();
  return k.c;
}

/** A THIN ring of light (the shared ring is a thick shock ring): a fine line with a soft glow, for the soak's rim. */
export const THIN_RING_D = 256;
export const THIN_RING_R = 0.45;
function paintThinRing(): HTMLCanvasElement | null {
  const k = canvas(THIN_RING_D, THIN_RING_D); if (!k) return null;
  const g = k.g, c = THIN_RING_D / 2;
  g.shadowColor = '#fff'; g.shadowBlur = 10;
  g.strokeStyle = '#fff'; g.lineWidth = 3;
  for (let i = 0; i < 2; i++) { g.beginPath(); g.arc(c, c, THIN_RING_D * THIN_RING_R, 0, Math.PI * 2); g.stroke(); }
  return k.c;
}

let cached: HeroInkTextures | null = null;

/** The session's textures, painted on first use. Null when no 2D canvas is available (the style then skips Pixi). */
export function heroInkTextures(): HeroInkTextures | null {
  if (cached) return cached;
  const base = heroArcanaTextures();
  const parts = {
    brushInk: brushInk(7), brushInk2: brushInk(23), brushWhite: brushWhite(), brushGlow: brushGlow(), inkDrop: paintDrop(),
    inkBloom: paintBloom(5), inkBloom2: paintBloom(11), inkDisc: paintDisc(), inkSmoke: paintSmoke(),
    sliverA: paintSliver(3), sliverB: paintSliver(8), sliverC: paintSliver(13), sliverD: paintSliver(29), thinRing: paintThinRing(),
  };
  if (!base || Object.values(parts).some((p) => !p)) return null;
  const t = Object.fromEntries(Object.entries(parts).map(([k, c]) => [k, tex(c!)])) as Record<keyof typeof parts, Texture>;
  cached = { ...base, ...t };
  return cached;
}
