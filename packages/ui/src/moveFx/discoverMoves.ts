/** The moves only the Discover's lights use (`discoverLook.ts`). */
import { clamp, lerp, sst } from '../tribeBuff/tribeKit';
import { K } from '../tribeBuff/tribeMesh';
import { type Move, type Spot, shape } from './moveKit';

/** A light's whole way, and when its option starts to open: just before it has quite landed. */
export const LIGHT_MS = 390, LIGHT_LANDS = 365;
/** Gentle out, gentle in, and quickest in the middle. */
const ease = (x: number): number => { const v = clamp(x); return v * (1 - v) * (1 - v) + v * v * (2 - v); };
/** Up and over: how high it goes above the higher of its two ends. From above the options (the title) it only bends. */
export function arc(S: Spot, T: Spot, i: number, rise: number): (u: number) => [number, number] {
  const high = (rise + i * 22) * T.k * sst(-260, 60, (S.y - T.y) / T.k), cx = lerp(S.x, T.x, 0.45), cy = Math.min(S.y, T.y) - high;
  return (u) => [(1 - u) ** 2 * S.x + 2 * u * (1 - u) * cx + u * u * T.x, (1 - u) ** 2 * S.y + 2 * u * (1 - u) * cy + u * u * T.y];
}
export const DISCOVER_MOVES = {
  /** A light that flies from its giver to its place with a long soft tail, which comes in after it. */
  comet: { kind: 'run', ms: LIGHT_MS * 1.45, d: { rise: 190, w: 36, al: 1 }, f(e, b, S, T, p, i) {
    const v = b / LIGHT_MS, P = arc(S, T, i, p.rise!), h = ease(v), tl = ease(v - 0.42);
    if (h - tl > 0.01) {
      for (const [w0, kind, heat, al] of [[1, K.HAZE, 0.5, 0.75], [0.42, K.THREAD, 0.8, 0.85]] as const) {
        e.start();
        for (let q = 0; q <= 34; q++) { const w = q / 34, o = P(lerp(tl, h, w)); e.pt(o[0], o[1], p.w! * w0 * T.k * (0.12 + 0.88 * w ** 1.3), w, sst(0, 0.5, w), 1); }
        e.rib(kind, heat, al * p.al!, 0.5, 0.2 + i * 0.17, kind === K.HAZE ? 2 : 0.35, b * 0.001);
      }
      for (let j = 1; j < 9; j++) { const o = P(lerp(h, tl, j / 9)), s = lerp(26, 6, j / 9) * T.k; e.q(K.GLOW, o[0], o[1], s, s, 0, 0.55, 0.3 * p.al! * (1 - j / 9), 0.9); }
    }
    if (v >= 1) return;
    const o = P(h), on = sst(0, 0.12, v) * p.al!;
    e.q(K.GLOW, o[0], o[1], 58 * T.k, 58 * T.k, 0, 0.5, 0.6 * on, 0.85);
    e.q(K.GLOW, o[0], o[1], 17 * T.k, 17 * T.k, 0, 1, on, 0.45);
  } },
  /** The bright edge of something that opens from its middle. */
  opening: { kind: 'draw', over: true, ms: 300, d: { al: 1 }, f(e, b, c, p, i) {
    const v = b / p.ms!, r = lerp(0.04, 1.65, sst(-0.1, 1, v)), [w, h] = shape(c, Math.min(r, 1.04)); // keeps pace with `openKeyframes`
    e.q(K.SHOCK, c.x, c.y, w * 1.11, h * 1.11, 0, 0.75, 0.9 * p.al! * sst(0, 0.1, v) * (1 - sst(0.85, 1.35, r)), 0.5, 0.1 + i * 0.3, lerp(0.13, 0.05, clamp(r)), 0.08, 0);
  } },
} satisfies Record<string, Move>;
