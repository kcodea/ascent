/**
 * TANKERCHIEF'S GOLD RUSH, the picture (R-TANKERCHIEF-GOLD-01): the picked concept's light, painted once into three small textures at boot
 * and laid down in three draws a frame: the streaks that race up inside the light, cut to the light's own shape, over the light.
 */
import { frontAt } from './goldTiming';

/** The canvas that lies over the art (stretched to the art's own box: the light is soft, so it does not need more). */
export const W = 192, H = 248;
/** One unit of `frontAt` in pixels: the frame's opening is a touch smaller than the art behind it. */
const K = H / 2 / 1.045;
/** How much of the light is painted, in units ahead of its front and behind it. */
const AHEAD = 0.32, BEHIND = 2.9;
/** The streaks repeat after this many units, and climb this many a ms: a little faster than the light. */
const TILE = 1 / 0.09, CLIMB = 0.0183, SQUEEZE = 4;

const PAL = ['#2e1402', '#a8560a', '#f7a51c', '#ffd95e', '#fff8dc'].map((h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)));
const clamp = (x: number): number => Math.min(1, Math.max(0, x));
const smooth = (a: number, b: number, x: number): number => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
function ramp(h: number, c: number): number { const x = clamp(h) * 4, i = Math.min(3, x | 0); return PAL[i]![c]! + (PAL[i + 1]![c]! - PAL[i]![c]!) * (x - i); }

/** Soft noise that repeats, 0 to 1. Its own fixed numbers: every rush is the same light. */
function noise(per: number, seed: number): (u: number, v: number) => number {
  const cell = (x: number, y: number, p: number, k: number): number => { let n = Math.imul(((x % p) + p) % p, 374761393) ^ Math.imul(((y % p) + p) % p, 668265263) ^ Math.imul(seed + k, 1274126177); n = Math.imul(n ^ (n >>> 13), 1103515245); return ((n ^ (n >>> 16)) >>> 0) / 2 ** 32; };
  return (u, v) => {
    let s = 0, a = 0.55, sum = 0;
    for (let k = 0, p = per; k < 3; k++, p *= 2, a *= 0.4) {
      const x = u * p, y = v * p, xi = Math.floor(x), yi = Math.floor(y), sx = smooth(0, 1, x - xi), sy = smooth(0, 1, y - yi);
      const top = cell(xi, yi, p, k) * (1 - sx) + cell(xi + 1, yi, p, k) * sx, low = cell(xi, yi + 1, p, k) * (1 - sx) + cell(xi + 1, yi + 1, p, k) * sx;
      s += (top * (1 - sy) + low * sy) * a; sum += a;
    }
    return clamp((s / sum - 0.5) * 1.5 + 0.5);
  };
}

type Paint = (x: number, y: number) => readonly [heat: number, alpha: number];
function bake(w: number, h: number, paint: Paint): HTMLCanvasElement | null {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  if (!g) return null;
  const img = g.createImageData(w, h);
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i += 4) {
    const [heat, a] = paint(x, y);
    for (let k = 0; k < 3; k++) img.data[i + k] = ramp(heat, k);
    img.data[i + 3] = 255 * clamp(a);
  }
  g.putImageData(img, 0, 0);
  return c;
}

interface Textures { light: HTMLCanvasElement; shape: HTMLCanvasElement; streaks: HTMLCanvasElement }
let textures: Textures | null | undefined;
/** Paint them (once). Null where there is no canvas to paint on. */
export function goldTextures(): Textures | null {
  if (textures !== undefined) return textures;
  const n = noise(8, 3), m = noise(16, 14), rows = Math.ceil((AHEAD + BEHIND) * K);
  /** How far behind the front a pixel is (0 or less: ahead of it, no light yet), with the front's own uneven edge. */
  const depth = (x: number, y: number): number => {
    const ux = ((x + 0.5) / W) * 2 - 1, s = (y + 0.5) / K - AHEAD;
    return s - 0.3 * ux * ux + (n(ux * 0.22 + 0.1, -s * 0.1) - 0.5) * 0.16 + (m(ux * 0.75 + 0.4, -s * 0.09) - 0.5) * 0.06;
  };
  const on = (d: number, y: number): number => smooth(0, 0.3, d) * (1 - smooth(rows * 0.8, rows, y));
  const light = bake(W, rows, (x, y) => { const d = depth(x, y), lead = Math.exp(-Math.max(d, 0) * 3.2), tail = Math.exp(-Math.max(d, 0) * 1.7); return [0.5 + lead * 0.4, on(d, y) * (lead * 1.05 + tail * 0.42)]; });
  const shape = bake(W, rows, (x, y) => { const d = depth(x, y); return [1, on(d, y) * Math.exp(-Math.max(d, 0) * 1.7)]; });
  const streaks = bake(W, Math.round((TILE * K) / SQUEEZE), (x, y) => { const ux = ((x + 0.5) / W) * 2 - 1, st = smooth(0.3, 0.75, m(ux * 0.75 + 0.4, (y * SQUEEZE) / (TILE * K))); return [0.72 + 0.12 * st, st * 0.6]; });
  return (textures = light && shape && streaks ? { light, shape, streaks } : null);
}

/** One frame: the light `u` ms after it left the bottom of his art. */
export function drawGold(g: CanvasRenderingContext2D, u: number): void {
  const t = goldTextures();
  g.globalCompositeOperation = 'source-over';
  g.clearRect(0, 0, W, H);
  if (!t || u <= 0) return;
  const y = H / 2 - (frontAt(u) + AHEAD) * K, tall = TILE * K, from = -((u * CLIMB * K) % tall);
  for (let at = from; at < H; at += tall) g.drawImage(t.streaks, 0, at, W, tall);
  g.globalCompositeOperation = 'destination-in';
  g.drawImage(t.shape, 0, y);
  g.globalCompositeOperation = 'destination-over';
  g.drawImage(t.light, 0, y);
}
