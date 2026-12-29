/** THE REFRESH BUTTON'S OWN MOVES (R-FX-BOARD-LOOKS-01): light that follows a button with round ends, wherever its sides are straight. */
import { R } from '../felFire/fireMesh';
import { clamp, eIO, eOut, lerp } from '../tribeBuff/tribeKit';
import { K } from '../tribeBuff/tribeMesh';
import { few, inOut, mote, type Move, RIB, ribbon, type Spot } from './moveKit';

const PI = Math.PI;
/** A point on the rim, `u` (0 to 1) of the way round from the middle of the top, `r` px outside it. */
export function pill(c: Spot, u: number, r: number): [number, number] {
  const h = c.ry * c.k + r, s = c.rx * c.k + r - h, arc = PI * h, all = 4 * s + 2 * arc;
  let d = (((u % 1) + 1) % 1) * all;
  if (d < s) return [c.x + d, c.y - h];
  d -= s;
  if (d < arc) { const a = -PI / 2 + d / h; return [c.x + s + Math.cos(a) * h, c.y + Math.sin(a) * h]; }
  d -= arc;
  if (d < 2 * s) return [c.x + s - d, c.y + h];
  d -= 2 * s;
  if (d < arc) { const a = PI / 2 + d / h; return [c.x - s + Math.cos(a) * h, c.y + Math.sin(a) * h]; }
  return [c.x - s + d - arc, c.y - h];
}

export const PILL_MOVES = {
  /** One soft bar of light that crosses the button's face, cut to its shape. */
  pillwash: { kind: 'draw', ms: 380, d: { w: 44, heat: 0.72, tilt: 0.35, al: 0.62 }, f(e, b, c, p) {
    const v = b / p.ms!, u = lerp(-1, 1, eIO(v)), h = c.ry * c.k, W = c.rx * c.k, x = u * W, over = Math.abs(x) - (W - h);
    const hh = (over > 0 ? Math.sqrt(Math.max(0, h * h - over * over)) : h) * 0.98;
    if (hh < 3) return;
    e.start();
    for (let q = 0; q <= 8; q++) { const w = q / 8, y = lerp(-hh, hh, w); e.pt(clamp(c.x + x - y * p.tilt!, c.x - W + 4, c.x + W - 4), c.y + y, p.w! * c.k * Math.min(1, (W - Math.abs(x)) / 30 + 0.2), w); }
    e.rib(K.HAZE, p.heat!, 0.9 * p.al! * Math.sin(PI * v) ** 0.6, 0.6, 0.2, 2, 0, 1, 0.12);
  } },
  /** The rim itself glows softly, lifts a little off the button and thins out. */
  pillglow: { kind: 'draw', ms: 520, d: { from: 2, far: 16, w: 13, heat: 0.5, al: 1 }, f(e, b, c, p) {
    const v = b / p.ms!, r = lerp(p.from!, p.far!, eOut(v));
    e.start();
    for (let q = 0; q <= 90; q++) { const m = Math.min(1, q / 6, (90 - q) / 6), o = pill(c, q / 84, r); e.pt(o[0], o[1], p.w! * c.k * lerp(0.8, 1.5, v), q / 84, m, m); }
    ribbon(e, RIB.haze, p.heat!, 0.8 * p.al! * inOut(v, 0.12, 0.3), 0.2, b * 0.002, 3);
  } },
  /** Glowing dust straight off the rim: all round, or (`side`) off its right end alone, twice as far. */
  pilldust: { kind: 'draw', ms: 620, d: { n: 26, far: 34, s: 1, al: 1, side: 0 }, f(e, b, c, p, _i, X) {
    for (let k = 0, n = few(p.n!, X); k < n; k++) {
      const u = (b - 60 * R(k, 5)) / (p.ms! * (0.5 + 0.45 * R(k, 6)));
      if (u <= 0 || u >= 1) continue;
      const g = p.side ? 0.25 + (R(k, 7) - 0.5) * 0.2 : (k + R(k, 7)) / n, o = pill(c, g, 0), q = pill(c, g, 10), l = Math.hypot(q[0] - o[0], q[1] - o[1]) || 1, d = p.far! * c.k * eOut(u) * (0.4 + 0.9 * R(k, 8)) * (p.side ? 2 : 1);
      mote(e, o[0] + ((q[0] - o[0]) / l) * d, o[1] + ((q[1] - o[1]) / l) * d, (1.5 + 1.6 * R(k, 9)) * p.s! * c.k * (1 - 0.5 * u), p.al! * (1 - u), 0.9);
    }
  } },
} satisfies Record<string, Move>;
