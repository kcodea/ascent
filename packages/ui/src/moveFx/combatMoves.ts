/** The moves the fight's and the minions' effects add (R-FX-COMBAT-LOOKS-01), as Mike approved them on the effects page (2026-12-28). */
import { R } from '../felFire/fireMesh';
import { clamp, eIn, eIO, eOut, lerp, sst, TAU } from '../tribeBuff/tribeKit';
import { K } from '../tribeBuff/tribeMesh';
import { at, few, inOut, mean, mote, type Move, RIB, ribbon, z } from './moveKit';
import { SHARD } from './moveMesh';

const PI = Math.PI;
/** A cut: a wide soft body, the blade itself, and its bright edge. [width, material, heat (null: the step's own), light] */
const CUT: readonly (readonly [number, number, number | null, number])[] = [[1.9, RIB.haze, 0.42, 0.6], [1, RIB.silk, null, 1], [0.4, RIB.thread, 0.92, 0.9]];

export const COMBAT_MOVES = {
  /** Beads of light with tails that circle in and join it. */
  orbit: { kind: 'draw', ms: 760, d: { n: 5, far: 1.5, to: 1, turn: 2.6, s: 1, tail: 0.7, al: 1 }, f(e, b, c, p, i) {
    const v = b / p.ms!, f = inOut(v, 0.15, 0.75) * p.al!, s = 7 * p.s! * z(c);
    const pos = (u: number, k: number): [number, number] => at(c, (k / p.n!) * TAU + p.turn! * eOut(u) + i, lerp(p.far!, p.to!, eIO(clamp(u * 1.1))));
    for (let k = 0; k < p.n!; k++) {
      e.start();
      for (let q = 0; q <= 12; q++) { const w = q / 12, o = pos(Math.max(0, v - 0.2 * p.tail! * (1 - w)), k); e.pt(o[0], o[1], s * w, w); }
      ribbon(e, RIB.thread, 0.7, 0.8 * f, k * 0.2, 0);
      const o = pos(v, k);
      e.q(K.GLOW, o[0], o[1], s * 2.6, s * 2.6, 0, 0.55, 0.7 * f, 0.7);
      e.q(K.GLOW, o[0], o[1], s, s, 0, 0.97, f, 0.4);
    }
  } },
  /** One cut of a blade across its face. `a`: its angle. */
  slash: { kind: 'draw', over: true, ms: 300, d: { a: -0.6, len: 1.35, w: 17, bow: 0.22, off: 0, heat: 0.7, al: 1 }, f(e, b, c, p) {
    const v = b / p.ms!, h = eOut(clamp(v * 1.9)), tl = eIO(clamp((v - 0.22) / 0.78)), L = mean(c) * p.len!, ca = Math.cos(p.a!), sa = Math.sin(p.a!);
    if (h - tl < 0.02) return;
    for (const [m, kind, heat, al] of CUT) {
      e.start();
      for (let q = 0; q <= 26; q++) {
        const w = q / 26, u = lerp(tl, h, w), x = (u - 0.5) * 2 * L, y = (1 - (u * 2 - 1) ** 2) * p.bow! * L + p.off! * L;
        e.pt(c.x + ca * x - sa * y, c.y + sa * x + ca * y, p.w! * z(c) * m * Math.sin(PI * (0.02 + 0.96 * w)) ** 1.1, w);
      }
      ribbon(e, kind, heat ?? p.heat!, al * p.al!, 0.3, 0);
    }
  } },
  /** A war horn's call: arcs of sound sent out one after the other. `dir`: which way. `open`: how wide. */
  call: { kind: 'draw', ms: 560, d: { dir: -0.35, open: 0.62, n: 3, far: 2.6, w: 26, heat: 0.6, al: 1 }, f(e, b, c, p) {
    for (let k = 0; k < p.n!; k++) {
      const v = (b - k * 85) / (p.ms! - (p.n! - 1) * 85);
      if (v <= 0 || v >= 1) continue;
      const r = lerp(0.9, p.far!, eOut(v));
      e.start();
      for (let q = 0; q <= 18; q++) { const w = q / 18, o = at(c, p.dir! + lerp(-1, 1, w) * p.open!, r); e.pt(o[0], o[1], p.w! * z(c) * Math.sin(PI * (0.05 + 0.9 * w)), w); }
      ribbon(e, RIB.haze, p.heat!, p.al! * inOut(v, 0.12, 0.35) * (1 - k * 0.18), k * 0.2, 0);
      e.even();
      e.rib(K.THREAD, 0.85, 0.7 * p.al! * inOut(v, 0.12, 0.3), 0.25, k * 0.2, 0.35, 0, 0.5);
    }
  } },
  /** `n` lines of light that run round the rim together. */
  rims: { kind: 'draw', ms: 520, d: { turns: 1, len: 1.7, w: 17, r: 1.09, n: 2, heat: 0.6, al: 1 }, f(e, b, c, p) {
    const v = b / p.ms!, h = eIO(v) * p.turns! * TAU, l = p.len! * Math.sin(PI * clamp(v)) ** 0.6;
    if (l < 0.05) return;
    for (let k = 0; k < p.n!; k++) {
      e.start();
      for (let q = 0; q <= 24; q++) { const w = q / 24, o = at(c, -PI / 2 + (k / p.n!) * TAU + h - l * (1 - w), p.r!); e.pt(o[0], o[1], p.w! * z(c) * (0.2 + 0.8 * w) * Math.sin(PI * (0.04 + 0.93 * w)) ** 0.5, w); }
      ribbon(e, RIB.thread, p.heat!, p.al! * inOut(v, 0.1, 0.7), 0.2 + k * 0.2, b * 0.001);
    }
  } },
  /** Glowing dust that is drawn in to the rim. */
  gatherin: { kind: 'draw', ms: 700, d: { n: 18, far: 70, s: 1.35, al: 1 }, f(e, b, c, p, i, X) {
    for (let y = 0, n = few(p.n!, X); y < n; y++) {
      const sd = 80 + i * 5, u = (b - R(y, sd + 1) * p.ms! * 0.18) / (p.ms! * (0.5 + 0.32 * R(y, sd)));
      if (u <= 0 || u >= 1) continue;
      const a = R(y, sd + 2) * TAU, o = at(c, a, 0.97 + 0.08 * R(y, sd + 3)), d = p.far! * z(c) * (1 - eIn(u)) * (0.4 + 0.8 * R(y, sd + 4)), s = p.s! * z(c) * (2 + 2.4 * R(y, sd + 5)) * (1 - u * 0.5), f = sst(0, 0.3, u) * p.al!;
      const x = o[0] + Math.cos(a) * d, w = o[1] + Math.sin(a) * d;
      e.q(K.GLOW, x, w, s * 3.4, s * 3.4, 0, 0.55, 0.5 * f, 1);
      e.q(K.GLOW, x, w, s * 1.5, s * 1.5, 0, 0.95 - u * 0.3, f, 0.5);
    }
  } },
  /** Motes of light blown one way out of it (`dir`, within `spread`). */
  blow: { kind: 'draw', ms: 760, d: { n: 14, far: 150, s: 1, from: 0.9, dir: 0, spread: 1, heat: 0.92, al: 1 }, f(e, b, c, p, i, X) {
    const sd = 200 + i * 11 + X.play * 3, zz = z(c);
    for (let y = 0, n = few(p.n!, X); y < n; y++) {
      const u = (b - 40 * R(y, sd + 9)) / (p.ms! * (0.5 + 0.38 * R(y, sd + 1)));
      if (u <= 0 || u >= 1) continue;
      const a = p.dir! + (R(y, sd) - 0.5) * p.spread! * 2, d = p.far! * zz * ((1 - Math.exp(-4.2 * u)) / 0.985) * (0.3 + 0.9 * R(y, sd + 2)), o = at(c, a, p.from!);
      const x = o[0] + Math.cos(a) * d, w = o[1] + Math.sin(a) * d, f = sst(0, 0.05, u) * (1 - sst(0.5, 1, u)) * p.al!, s = 2.8 * p.s! * zz * (0.6 + 0.8 * R(y, sd + 3)) * (1 - 0.4 * u);
      mote(e, x, w, s, f, p.heat! * (1 - 0.35 * u));
    }
  } },
  /** Shards that burst off it and are pulled back in. */
  recall: { kind: 'draw', ms: 760, d: { n: 26, far: 150, s: 1, from: 0.9, heat: 0.92, al: 1 }, f(e, b, c, p, i, X) {
    const sd = 200 + i * 11 + X.play * 3, zz = z(c), n = few(p.n!, X);
    for (let y = 0; y < n; y++) {
      const u = (b - 40 * R(y, sd + 9)) / (p.ms! * (0.5 + 0.38 * R(y, sd + 1)));
      if (u <= 0 || u >= 1) continue;
      const a = ((y + R(y, sd) * 1.4) / n) * TAU, d = p.far! * zz * Math.sin(PI * Math.min(1, u * 1.02)) ** 0.7 * (0.3 + 0.9 * R(y, sd + 2)), o = at(c, a, p.from!);
      const x = o[0] + Math.cos(a) * d, w = o[1] + Math.sin(a) * d, f = sst(0, 0.05, u) * (1 - sst(0.5, 1, u)) * p.al!, s = p.s! * zz * (0.6 + 0.8 * R(y, sd + 3));
      e.q(SHARD, x, w, 9.5 * s, 4.4 * s, a + (R(y, sd + 5) - 0.5) * 1.1 + u * 2 * (R(y, sd + 6) - 0.5), p.heat! * (1 - 0.35 * u), f, 0.3, y);
      e.q(K.GLOW, x, w, 13 * s, 13 * s, 0, 0.55, 0.28 * f, 1);
    }
  } },
} satisfies Record<string, Move>;
