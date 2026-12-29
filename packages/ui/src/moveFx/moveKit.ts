/** What every move is written with: the kinds of move, the shape of a spot, ribbons and paths. A new move's own file imports from here. */
import type { Off } from '../cardCarry';
import { sst, TAU } from '../tribeBuff/tribeKit';
import { K, type Pen } from '../tribeBuff/tribeMesh';

const PI = Math.PI;
/** Where a look plays: its middle, half its width and height, and how big it is drawn next to the sketch. */
export interface Spot { x: number; y: number; rx: number; ry: number; k: number; off?: Off; /** It is a card with Attack and Health on it. */ nums?: boolean }
/** A move's settings. Which ones it reads is in its defaults. */
export type Dials = Record<string, number>;
/** How the thing itself stands: size, shift (px), turn (radians), and how solid it is. */
export interface Pose { s: number; x: number; y: number; r: number; a: number }
/** The light on the thing itself: how strong, and how hot (1 = white). */
export interface Light { a: number; heat: number }
/** Bend what is behind: a clear ring (`dome` false) or a clear bubble, `w` px wide, by `h` px (a bubble: share of its size). */
export type Bend = (key: string, c: Spot, rx: number, ry: number, w: number, h: number, dome: boolean) => void;
export interface Place { x: number; y: number; k: number }
export interface Ctx {
  bend: Bend;
  /** Goes up with each play, so two in a row differ. */
  play: number;
  lite: boolean;
  /** Where the thing was `ms` ago (screen px) and how big it was drawn. Only an effect that lasts remembers it; else null. The same object each time. */
  was(ms: number): Place | null;
}

interface Base { ms: number; d: Dials; /** It keeps its last state after it ends. */ hold?: true; /** It stands in its first state until it begins (an arrival). */ early?: true; /** It starts again every `ms`, without a seam. */ loops?: true }
export interface DrawMove extends Base { kind: 'draw'; /** Drawn in front of the thing even when the rest is behind it. */ over?: true; f(e: Pen, b: number, c: Spot, p: Dials, i: number, X: Ctx): void }
export interface RunMove extends Base { kind: 'run'; f(e: Pen, b: number, S: Spot, T: Spot, p: Dials, i: number, X: Ctx): void }
export interface PoseMove extends Base { kind: 'pose'; f(P: Pose, b: number, p: Dials): void }
export interface LightMove extends Base { kind: 'light'; f(L: Light, b: number, p: Dials): void }
export type Move = DrawMove | RunMove | PoseMove | LightMove;

export const mean = (c: Spot): number => ((c.rx + c.ry) / 2) * c.k;
/** Half sizes at `r` of its own radii. Past its edge a shape grows evenly, so a wide one stays wide. */
export const grown = (c: Spot, r: number): [number, number] => [c.rx * c.k + (r - 1) * mean(c), c.ry * c.k + (r - 1) * mean(c)];
export const at = (c: Spot, a: number, r: number): [number, number] => {
  const g = (r - 1) * mean(c);
  return r >= 1 ? [c.x + Math.cos(a) * (c.rx * c.k + g), c.y + Math.sin(a) * (c.ry * c.k + g)] : [c.x + Math.cos(a) * c.rx * c.k * r, c.y + Math.sin(a) * c.ry * c.k * r];
};
/** Line widths follow the size of the thing. */
export const z = (c: Spot): number => mean(c) / 100;
export const inOut = (v: number, a: number, b: number): number => sst(0, a, v) * (1 - sst(b, 1, v));
export const few = (n: number, X: Ctx): number => (X.lite ? Math.ceil(n * 0.45) : n);
export const mote = (e: Pen, x: number, y: number, s: number, al: number, heat: number): void => { e.q(K.GLOW, x, y, s * 3.2, s * 3.2, 0, 0.55, 0.5 * al, 1); e.q(K.GLOW, x, y, s * 1.4, s * 1.4, 0, heat, al, 0.5); };
/** One closed shape at `r`, or a smaller copy of it below its own size. */
export const shape = (c: Spot, r: number): [number, number] => { const [w, h] = grown(c, Math.max(r, 1)), g = r < 1 ? r : 1; return [w * g, h * g]; };

/** What `fly` throws. */
export const FLY = { shard: 0, spark: 1, mote: 2 } as const;

/** What a ribbon is made of (`kind`), and the way a thing travels (`path`). */
export const RIB = { silk: 0, haze: 1, wisp: 2, thread: 3, pearl: 4 } as const;
export const PATH = { arc: 0, line: 1, snake: 2, low: 3 } as const;
export function ribbon(e: Pen, kind: number, heat: number, al: number, seed: number, drift: number, len = 1): void {
  if (kind === RIB.thread) e.rib(K.THREAD, heat, al, 0.25, seed, 0.35 * len, drift);
  else if (kind === RIB.pearl) e.rib(K.PEARL, 0.5 * Math.min(1, al * 1.4), al, 0, seed, 1, 0);
  else e.rib(kind === RIB.silk ? K.SILK : kind === RIB.wisp ? K.WISP : K.HAZE, heat, al, kind === RIB.silk ? 0.4 : 0.35, seed, (kind === RIB.wisp ? 4.5 : 5) * len, drift, 1, kind === RIB.haze ? 0.3 : kind === RIB.wisp ? 0.8 : 0);
}
/** The point `u` of the way (0 to 1) from one spot to another. */
export function along(S: Spot, T: Spot, way: number, i: number, bow: number): (u: number) => [number, number] {
  const dx = T.x - S.x, dy = T.y - S.y, l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l, sd = i & 1 ? -1 : 1, low = (S.ry * S.k + 18 + 8 * i) * sd;
  return (u) => {
    const h = way === PATH.line ? 0 : way === PATH.snake ? l * 0.12 * sd * Math.sin(u * TAU) : way === PATH.low ? low * Math.sin(PI * u) ** 0.5 : -l * bow * sd * 4 * u * (1 - u);
    return [S.x + dx * u + nx * h, S.y + dy * u + ny * h];
  };
}
