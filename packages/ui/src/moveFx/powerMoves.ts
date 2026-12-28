/** The two moves batch 2 needed (hero power and Equipment, R-FX-POWER-LOOKS-01). Both follow a square thing's own shape: the slot is one. */
import { clamp, eIO, eOut, lerp, sst, TAU } from '../tribeBuff/tribeKit';
import { K } from '../tribeBuff/tribeMesh';
import { at, inOut, type Move, RIB, ribbon, type Spot, z } from './moveKit';

const PI = Math.PI;
/** The rim at angle `a`: round on a round thing, a rounded square on one as wide as it is high. */
export function rimAt(c: Spot, a: number, r: number): [number, number] {
  if (Math.abs(c.rx - c.ry) > 1) return at(c, a, r);
  const s = (Math.abs(Math.cos(a)) ** 5 + Math.abs(Math.sin(a)) ** 5) ** -0.2, d = c.rx * c.k * r * s;
  return [c.x + Math.cos(a) * d, c.y + Math.sin(a) * d];
}

export const POWER_MOVES = {
  /** Lines of light, evenly set round the rim, that run until each reaches where the next one began. */
  meet: { kind: 'draw', ms: 320, d: { n: 2, turns: 0.5, len: 1.9, w: 24, r: 1.09, heat: 0.6, al: 1 }, f(e, b, c, p) {
    const v = b / p.ms!, h = eIO(v) * p.turns! * TAU, l = p.len! * Math.sin(PI * clamp(v)) ** 0.6;
    if (l < 0.05) return;
    for (let k = 0; k < p.n!; k++) {
      e.start();
      for (let q = 0; q <= 24; q++) { const w = q / 24, o = rimAt(c, -PI / 2 + (k / p.n!) * TAU + h - l * (1 - w), p.r!); e.pt(o[0], o[1], p.w! * z(c) * (0.2 + 0.8 * w) * Math.sin(PI * (0.04 + 0.93 * w)) ** 0.5, w); }
      e.rib(K.THREAD, p.heat!, p.al! * inOut(v, 0.1, 0.7), 0.25, 0.2 + k * 0.2, 0.35, b * 0.001);
    }
  } },
  /** The thing's own outline, in soft light, lifting off it. */
  lifted: { kind: 'draw', ms: 640, d: { from: 1.02, far: 1.35, w: 18, heat: 0.46, al: 1 }, f(e, b, c, p) {
    const v = b / p.ms!, g = lerp(p.from!, p.far!, eOut(v));
    e.start();
    for (let q = 0; q <= 58; q++) { const m = Math.min(1, q / 6, (58 - q) / 6), o = rimAt(c, (q / 52) * TAU + PI / 2, g); e.pt(o[0], o[1], p.w! * z(c) * lerp(0.7, 1.25, v), q / 52, m, m); }
    ribbon(e, RIB.haze, p.heat!, 0.8 * p.al! * sst(0, 0.2, v) * (1 - sst(0.3, 1, v)), 0.2, b * 0.002, 2);
  } },
} satisfies Record<string, Move>;
