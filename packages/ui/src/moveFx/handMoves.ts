/**
 * The moves of the hand, rank and hero effects (R-FX-HAND-LOOKS-01). The ones marked `loops` are for effects that LAST: they repeat without
 * a seam every `ms`, for as long as the state they show holds (`Look.lasts`).
 */
import { R } from '../felFire/fireMesh';
import { eIn, eIO, eOut, lerp, sst, TAU } from '../tribeBuff/tribeKit';
import { K, type Pen } from '../tribeBuff/tribeMesh';
import { at, few, grown, type Move, RIB, ribbon, z } from './moveKit';
import { HEART, MIST, MIST_RING } from './moveMesh';

const PI = Math.PI;
/** Whether a card was moving when it let go of a heart: how far it had come in this many ms. */
const LAID = 60;
/** A heart in the look's colour with its gold outline, on its own soft glow. */
const heart = (e: Pen, x: number, y: number, s: number, turn: number, heat: number, al: number, seed: number): void => {
  e.q(K.GLOW, x, y, s * 2.3, s * 2.3, 0, 0.5, 0.55 * al, 0.8);
  e.q(HEART, x, y, s, s, turn, heat, al, 0, seed);
};
export const HAND_MOVES = {
  /** A band of light that crosses its face once. */
  glint: { kind: 'draw', over: true, ms: 420, d: { w: 26, heat: 0.95, tilt: 0.45, al: 1 }, f(e, b, c, p) {
    const v = b / p.ms!, u = lerp(-1.05, 1.05, eIO(v)), hh = Math.sqrt(Math.max(0, 1 - u * u)) * 0.95, rx = c.rx * c.k, ry = c.ry * c.k;
    if (hh < 0.08) return;
    e.start();
    for (let q = 0; q <= 8; q++) { const w = q / 8, y = lerp(-hh, hh, w); e.pt(c.x + u * rx - y * p.tilt! * rx * 0.3, c.y + y * ry, p.w! * z(c), w); }
    e.rib(K.HAZE, p.heat!, 0.7 * p.al! * Math.sin(PI * v), 0.7, 0.2, 2, 0, 1, 0.35);
  } },
  /** Glowing dust that is drawn into it. */
  gather: { kind: 'draw', ms: 380, d: { n: 22, far: 90, s: 1.35, al: 1 }, f(e, b, c, p, i, X) {
    for (let y = 0, n = few(p.n!, X); y < n; y++) {
      const sd = 80 + i * 5, u = (b - R(y, sd + 1) * p.ms! * 0.18) / (p.ms! * (0.5 + 0.32 * R(y, sd)));
      if (u <= 0 || u >= 1) continue;
      const a = R(y, sd + 2) * TAU, o = at(c, a, 0.97 + 0.08 * R(y, sd + 3)), d = p.far! * z(c) * (1 - eIn(u)) * (0.4 + 0.8 * R(y, sd + 4)), s = p.s! * z(c) * (2 + 2.4 * R(y, sd + 5)) * (1 - u * 0.5), f = p.al! * sst(0, 0.3, u), px = o[0] + Math.cos(a) * d, py = o[1] + Math.sin(a) * d;
      e.q(K.GLOW, px, py, s * 3.4, s * 3.4, 0, 0.55, 0.5 * f, 1);
      e.q(K.GLOW, px, py, s * 1.5, s * 1.5, 0, 0.95 - u * 0.3, f, 0.5);
    }
  } },
  // ── for effects that last ──
  /** Smoke lying over the art, rolling slowly. */
  veil: { kind: 'draw', over: true, loops: true, ms: 2600, d: { n: 11, s: 62, heat: 0.42, reach: 0.72, drift: 0.55, add: 0, cap: 0.97, open: 6, al: 1 }, f(e, b, c, p, i) {
    for (let k = 0; k < p.n!; k++) {
      const u = (b / p.ms! + k / p.n!) % 1, a = k * 2.399 + i, r0 = p.reach! * Math.sqrt((k + 0.5) / p.n!), o = at(c, a + p.drift! * (u - 0.5) * 2, Math.min(p.cap!, r0 + p.drift! * 0.45 * (u - 0.35)));
      const s = p.s! * z(c) * lerp(0.75, 1.3, u) * (0.8 + 0.4 * R(k, 3));
      e.q(MIST, o[0], o[1], s * 1.2, s, a, p.heat! + 0.12 * (R(k, 5) - 0.5), p.al! * Math.sin(PI * u) ** 1.2, p.add!, R(k, 4), 0, p.open!, u * 0.12 + k);
    }
  } },
  /** Rings of smoke that keep rolling off the rim. */
  mistloop: { kind: 'draw', over: true, loops: true, ms: 2600, d: { n: 3, heat: 0.42, far: 1.35, al: 1 }, f(e, b, c, p) {
    const big = p.far! + 0.45, [w, h] = grown(c, big);
    for (let k = 0; k < p.n!; k++) { const u = (b / p.ms! + k / p.n!) % 1; e.q(MIST_RING, c.x, c.y, w, h, 0, p.heat!, 0.9 * p.al! * Math.sin(PI * u), 0, 0.2 + k * 0.27, lerp(0.92, p.far!, u) / big, 0.13, 0.75 * u); }
  } },
  /** A band that keeps breathing round the rim. */
  hold: { kind: 'draw', loops: true, ms: 4200, d: { r: 1.06, w: 24, heat: 0.45, beats: 3, am: 0.02, kind: RIB.haze, al: 1 }, f(e, b, c, p) {
    const t = (b / p.ms!) * TAU, f = 0.62 + 0.38 * Math.sin(t * p.beats!);
    e.start();
    for (let q = 0; q <= 58; q++) { const a = (q / 52) * TAU + PI / 2, m = Math.min(1, q / 6, (58 - q) / 6), o = at(c, a, p.r! + 0.02 * f + p.am! * (Math.sin(3 * a + t * 2) + 0.6 * Math.sin(5 * a - t * 3))); e.pt(o[0], o[1], p.w! * z(c), q / 52, m, m); }
    ribbon(e, p.kind!, p.heat!, p.al! * f, 0.2, (b / p.ms!) * 3, 2);
  } },
  /** Hearts that keep circling the rim. */
  ringof: { kind: 'draw', loops: true, ms: 4200, d: { n: 8, r: 1.12, turns: 1, s: 1, heat: 0.62, al: 1 }, f(e, b, c, p) {
    for (let k = 0; k < p.n!; k++) {
      const t = (b / p.ms!) * TAU, a = (k / p.n!) * TAU + t * p.turns!, tw = (0.75 + 0.25 * Math.sin(t * 4 + k * 2.4)) * p.al!, o = at(c, a, p.r!), s = 10 * z(c) * p.s!;
      heart(e, o[0], o[1], s, 0.18 * Math.sin(t * 3 + k), p.heat!, tw, k);
    }
  } },
  /** Hearts that keep slipping off the rim. One that has left stays where it was left: the card, moving on, never takes it along. */
  drift: { kind: 'draw', loops: true, ms: 4200, d: { n: 14, far: 44, s: 1, life: 1400, heat: 0.62, al: 1 }, f(e, b, c, p, _i, X) {
    const rounds = Math.round(p.ms! / p.life!), L = p.ms! / rounds;
    for (let k = 0; k < p.n!; k++) {
      const w = b / L + R(k, 31), id = Math.floor(w) % rounds, u = w - Math.floor(w), sd = 32 + id, a = R(k, sd) * TAU, f = sst(0, 0.14, u) * (1 - sst(0.5, 1, u)) * p.al!;
      // Off a card at rest it floats outward; one laid down by a card on the move lies still.
      const before = X.was(u * L + LAID), bx = before?.x ?? c.x, by = before?.y ?? c.y, home = X.was(u * L);
      const h = home ? { ...c, x: home.x, y: home.y, k: home.k } : c, rest = 1 - sst(1, 10, Math.hypot(h.x - bx, h.y - by));
      const o = at(h, a, 0.98), d = p.far! * z(h) * eOut(u) * (0.4 + 0.8 * R(k, sd + 1)) * rest, s = 9.5 * p.s! * z(h) * (0.7 + 0.6 * R(k, sd + 2));
      heart(e, o[0] + Math.cos(a) * d, o[1] + Math.sin(a) * d, s, 0.45 * Math.sin(u * 5 * rest + k), p.heat!, f, k);
    }
  } },
} satisfies Record<string, Move>;
