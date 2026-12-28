/** The moves only the Equipment items use (R-FX-GEAR-LOOKS-01), as Mike approved them on the effects page. */
import { clamp, eIO, eOut, sst, TAU } from '../tribeBuff/tribeKit';
import { at, inOut, RIB, ribbon, type Spot, z, type Move } from './moveKit';

const PI = Math.PI;
/** A point on the socket's own rim, which is a square with round corners, `r` of its size out. */
const edge = (c: Spot, a: number, r: number): [number, number] => at(c, a, r / (Math.abs(Math.cos(a)) ** 6 + Math.abs(Math.sin(a)) ** 6) ** (1 / 6));
export const GEAR_MOVES = {
  /** Several bands of light racing round the socket at once. */
  bands: { kind: 'draw', ms: 620, d: { n: 3, turns: 1.6, len: 1.4, w: 22, r: 1.05, heat: 0.6, al: 1 }, f(e, b, c, p) {
    const v = b / p.ms!, h = eIO(v) * p.turns! * TAU, l = p.len! * Math.sin(PI * clamp(v)) ** 0.6;
    if (l < 0.05) return;
    for (let k = 0; k < p.n!; k++) {
      e.start();
      for (let q = 0; q <= 24; q++) { const w = q / 24, o = edge(c, -PI / 2 + (k / p.n!) * TAU + h - l * (1 - w), p.r!); e.pt(o[0], o[1], p.w! * z(c) * (0.2 + 0.8 * w) * Math.sin(PI * (0.04 + 0.93 * w)) ** 0.5, w); }
      ribbon(e, RIB.thread, p.heat!, p.al! * inOut(v, 0.1, 0.7), 0.2 + k * 0.2, b * 0.001);
    }
  } },
  /** `outline` for the socket: its rim is drawn in light, held, then fades. */
  frame: { kind: 'draw', ms: 760, d: { r: 1.05, w: 22, heat: 0.6, n: 2, draw: 0.1, al: 1 }, f(e, b, c, p) {
    const v = b / p.ms!, g = eIO(clamp(v / p.draw!)), f = 1 - sst(0.55, 1, v);
    for (let k = 0; k < p.n!; k++) {
      e.start();
      for (let q = 0; q <= 40; q++) { const w = q / 40, o = edge(c, PI / 2 + (k / p.n!) * TAU + (w * TAU * g) / p.n!, p.r!); e.pt(o[0], o[1], p.w! * z(c), w); }
      ribbon(e, RIB.thread, p.heat!, p.al! * f, 0.3 + k * 0.2, b * 0.0015);
    }
  } },
  /** Rises toward you and settles back. */
  lift: { kind: 'pose', ms: 420, d: { amt: 0.18 }, f(P, b, p) { P.s *= 1 + p.amt! * Math.sin(PI * eIO(clamp(b / p.ms!))); } },
  /** Rocks there and back, like a crank. */
  crank: { kind: 'pose', ms: 700, d: { amt: 0.12, beats: 3 }, f(P, b, p) { const v = b / p.ms!; P.r += p.amt! * Math.sin(v * TAU * p.beats!) * Math.sin(PI * v); } },
  /** A hop with a tilt, and it lands. */
  hop: { kind: 'pose', ms: 460, d: { amt: 0.12, tilt: 0.05 }, f(P, b, p) { const v = b / p.ms!; P.s *= 1 + p.amt! * Math.sin(PI * eOut(v)) * (1 - v * 0.2); P.r += p.tilt! * Math.sin(TAU * v) * (1 - v); } },
} satisfies Record<string, Move>;
