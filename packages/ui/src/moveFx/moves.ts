/**
 * THE MOVES (R-FX-BOARD-LOOKS-01): the small pieces the board's own effects are put together from, as Mike approved them on the effects
 * page (2026-12-28). A look (`looks.ts`) is a list of moves with their start times. Every move is a pure function of the time since it
 * began, so a look is the same at any frame rate. Units: screen px; sizes follow the thing the look plays on.
 */
import { R } from '../felFire/fireMesh';
import { clamp, eIn, eIO, eOut, lerp, sst, TAU } from '../tribeBuff/tribeKit';
import { K } from '../tribeBuff/tribeMesh';
import { GEAR_MOVES } from './gearMoves';
import { DISCOVER_MOVES } from './discoverMoves';
import { COMBAT_MOVES } from './combatMoves';
import { along, at, few, FLY, grown, inOut, mote, PATH, RIB, ribbon, shape, z, type Move } from './moveKit';
import { HAND_MOVES } from './handMoves';
import { MIST, MIST_RING, SHARD } from './moveMesh';
import { RUNE_MOVES } from './runeMoves';
import { PILL_MOVES } from './pillMoves';
import { POWER_MOVES } from './powerMoves';
import { SPELL_MOVES } from './spellMoves';
export * from './moveKit';

const PI = Math.PI;
export const MOVES = {
  /** Clear rings that bend what is behind them: the Dragon buff's ripples. */
  ripple: { kind: 'draw', ms: 420, d: { from: 0.08, far: 1.62, amt: 1, n: 3, al: 1 }, f(e, b, c, p, i, X) {
    for (let k = 0; k < p.n!; k++) {
      const v = (b - (k * 62 * p.ms!) / 420) / (p.ms! * (0.79 + 0.1 * k));
      if (v <= 0 || v >= 1) continue;
      const r = lerp(p.from!, p.far!, eOut(v) * 0.55 + v * 0.45), f = sst(0, 0.08, v) * (1 - sst(0.5, 1, v)) * [1, 0.66, 0.42][k % 3]! * p.amt!, [w, h] = shape(c, r);
      e.q(K.PEARL_RING, c.x, c.y, w * 2, h * 2, 0, 1.2 * f, 0.62 * f * p.al!, 0, 0.13 + i * 0.21, 1, 0.15 / Math.max(0.5, r), b * 0.003);
      X.bend(`r${i}:${k}`, c, w, h, 15 * z(c) * (1 + k * 0.2), 15 * f, false);
    }
  } },
  /** A clear bubble that swells out of the middle, holds the light for a moment and lets go. */
  bubble: { kind: 'draw', ms: 620, d: { far: 1.25, amt: 1, pop: 0.66, al: 1 }, f(e, b, c, p, i, X) {
    const v = b / p.ms!, r = lerp(0.1, p.far!, eOut(clamp(v / 0.62)) * (1 + 0.05 * Math.sin(v * 17) * (1 - v))) + (v > p.pop! ? (v - p.pop!) * 0.7 : 0), f = sst(0, 0.1, v) * (1 - sst(p.pop!, 1, v)), [w, h] = shape(c, r);
    X.bend(`d${i}`, c, w, h, 0, 0.3 * f * p.amt!, true);
    X.bend(`b${i}`, c, w, h, 12 * z(c), 13 * f * p.amt!, false);
    e.q(K.PEARL_RING, c.x, c.y, w * 2, h * 2, 0, 0.95 * f, 0.85 * f * p.al!, 0, 0.3 + i * 0.2, 1, 0.1, b * 0.004);
    e.q(K.GLOW, c.x - w * 0.42, c.y - h * 0.46, w * 0.26, h * 0.15, -0.7, 0.95, 0.75 * f * p.al!, 0.5);
    e.q(K.GLOW, c.x + w * 0.46, c.y + h * 0.5, w * 0.16, h * 0.08, -0.7, 0.9, 0.4 * f * p.al!, 0.6);
  } },
  /** A soft shock in the thing's own shape. */
  ring: { kind: 'draw', ms: 460, d: { from: 0.9, far: 1.6, w: 0.05, trail: 0.3, heat: 0.42, al: 1 }, f(e, b, c, p, i) {
    const v = b / p.ms!, [w, h] = shape(c, lerp(p.from!, p.far!, eOut(v))), line = Math.hypot(lerp(p.w! * 1.5, p.w! * 0.6, v), p.w! < 0.02 ? 0.006 : 0.03);
    e.q(K.SHOCK, c.x, c.y, w * 1.11, h * 1.11, 0, p.heat!, 0.85 * p.al! * (1 - sst(0.35, 1, v)), 0.4, 0.1 + i * 0.17, line, p.trail!, b * 0.0002);
  } },
  /** A ring that closes in on it. */
  close: { kind: 'draw', ms: 380, d: { far: 2, w: 0.05, heat: 0.4, to: 0.95, al: 1 }, f(e, b, c, p, i) {
    const v = b / p.ms!, [w, h] = shape(c, lerp(p.far!, p.to!, eIn(v) * 0.6 + v * 0.4));
    e.q(K.SHOCK, c.x, c.y, w * 1.11, h * 1.11, 0, p.heat!, 0.8 * p.al! * sst(0, 0.45, v) * (1 - sst(0.9, 1, v)), 0.45, 0.2 + i * 0.13, lerp(p.w! * 0.7, p.w! * 1.5, v), 0.05, -b * 0.0003);
  } },
  /** A soft aura that leaves the rim and thins out. No line anywhere. */
  aura: { kind: 'draw', ms: 640, d: { far: 0.5, heat: 0.4, al: 1 }, f(e, b, c, p, i) {
    const v = b / p.ms!, [w, h] = grown(c, 1 + p.far! * eOut(v));
    e.q(K.AURA, c.x, c.y, w * 1.7, h * 1.7, 0, p.heat!, 0.75 * p.al! * inOut(v, 0.14, 0.32), 0.45, 0.13 + i * 0.21, 0, 0.6 * sst(0.3, 1, v) + 2, b * 0.004);
  } },
  /** Glowing dust that drifts off the rim. */
  motes: { kind: 'draw', ms: 700, d: { n: 18, far: 70, s: 1.35, al: 1 }, f(e, b, c, p, i, X) {
    for (let y = 0, n = few(p.n!, X); y < n; y++) {
      const sd = 80 + i * 5, u = (b - R(y, sd + 1) * p.ms! * 0.18) / (p.ms! * (0.5 + 0.32 * R(y, sd)));
      if (u <= 0 || u >= 1) continue;
      const a = R(y, sd + 2) * TAU, o = at(c, a, 0.97 + 0.08 * R(y, sd + 3)), d = p.far! * z(c) * eOut(u) * (0.4 + 0.8 * R(y, sd + 4)), s = p.s! * z(c) * (2 + 2.4 * R(y, sd + 5)) * (1 - u * 0.5), px = o[0] + Math.cos(a) * d, py = o[1] + Math.sin(a) * d;
      e.q(K.GLOW, px, py, s * 3.4, s * 3.4, 0, 0.55, 0.5 * p.al! * (1 - u), 1);
      e.q(K.GLOW, px, py, s * 1.5, s * 1.5, 0, 0.95 - u * 0.3, p.al! * (1 - u), 0.5);
    }
  } },
  /** Fine streaks off the rim. */
  streaks: { kind: 'draw', ms: 420, d: { n: 20, far: 0.7, s: 1, heat: 0.85, from: 1, al: 1 }, f(e, b, c, p, i) {
    for (let y = 0; y < p.n!; y++) {
      const sd = 11 + i * 3, u = b / (p.ms! * (0.5 + 0.5 * R(y, sd + 1)));
      if (u >= 1) continue;
      const a = ((y + R(y, sd) * 1.6) / p.n!) * TAU - PI, g = 0.35 + 0.9 * R(y, sd + 2), o = at(c, a, p.from! + p.far! * eOut(u) * g);
      e.q(K.SPARK, o[0], o[1], (48 * g * (1 - u) + 5) * z(c) * p.s!, (1.6 + 2.2 * R(y, sd + 5)) * z(c) * p.s! * (1 - u * 0.5), Math.atan2(o[1] - c.y, o[0] - c.x), p.heat! * (1 - u * 0.45), p.al! * sst(1, 0.5, u) * sst(0, 0.12, u), 0.25, y);
    }
  } },
  /** A line of light that runs round the rim. */
  rim: { kind: 'draw', ms: 520, d: { turns: 1, len: 1.7, w: 17, r: 1.09, heat: 0.6, al: 1 }, f(e, b, c, p) {
    const v = b / p.ms!, h = eIO(v) * p.turns! * TAU, l = p.len! * Math.sin(PI * clamp(v)) ** 0.6;
    if (l < 0.05) return;
    e.start();
    for (let q = 0; q <= 24; q++) { const w = q / 24, o = at(c, -PI / 2 + h - l * (1 - w), p.r!); e.pt(o[0], o[1], p.w! * z(c) * (0.2 + 0.8 * w) * Math.sin(PI * (0.04 + 0.93 * w)) ** 0.5, w); }
    e.rib(K.THREAD, p.heat!, p.al! * inOut(v, 0.1, 0.7), 0.25, 0.2, 0.35, b * 0.001);
  } },
  /** Soft bands that wind out round it. */
  coil: { kind: 'draw', ms: 560, d: { n: 3, turn: 1.9, w: 24, heat: 0.5, from: 1.08, far: 1.3, al: 1 }, f(e, b, c, p) {
    const v = b / p.ms!, gg = eOut(v), f = inOut(v, 0.15, 0.4), ln = lerp(0.7, 2.2, eOut(clamp(v * 1.8)));
    for (let k = 0; k < p.n!; k++) {
      const a0 = (k / p.n!) * TAU + gg * p.turn!;
      e.start();
      for (let m = 0; m <= 20; m++) { const w = m / 20, o = at(c, a0 - ln * (1 - w), lerp(p.from!, lerp(p.from!, p.far!, gg), w)), s = Math.sin(PI * w) ** 0.7; e.pt(o[0], o[1], p.w! * z(c) * lerp(0.6, 1, w) * (0.3 + 0.7 * s), w, s, s); }
      e.rib(K.HAZE, p.heat!, p.al! * f, 0.35, k * 0.17, 5, b * 0.003, 1, 0.3);
    }
  } },
  /** A soft light round it, gone fast. */
  halo: { kind: 'draw', ms: 520, d: { far: 1.6, heat: 0.42, al: 1 }, f(e, b, c, p) {
    const [w, h] = grown(c, p.far!), v = b / p.ms!;
    e.q(K.GLOW, c.x, c.y, w * 1.2, h * 1.2, 0, p.heat!, p.al! * sst(0, 0.08, v) * (1 - v) ** 1.3, 0.35);
  } },
  /** Soft rolling mist, pale and thin. */
  mist: { kind: 'draw', ms: 900, d: { n: 10, far: 0.75, s: 46, heat: 0.55, add: 0.1, al: 1 }, f(e, b, c, p, i) {
    for (let y = 0; y < p.n!; y++) {
      const sd = 60 + i * 9, v = b / (p.ms! * (0.7 + 0.3 * R(y, sd)));
      if (v >= 1) continue;
      const a = ((y + 0.6 * R(y, sd + 1)) / p.n!) * TAU, o = at(c, a + v * 0.25 * (y & 1 ? 1 : -1), 0.9 + p.far! * eOut(v) * (0.6 + 0.6 * R(y, sd + 2))), s = p.s! * z(c) * lerp(0.6, 1.5, eOut(v));
      e.q(MIST, o[0], o[1], s * 1.25, s, a, p.heat!, 0.8 * p.al! * inOut(v, 0.12, 0.25), p.add!, R(y, sd + 3), 0, 5, b * 0.0002);
    }
  } },
  /** Small discs of gold light that turn as they fly out and are gone. */
  discs: { kind: 'draw', ms: 700, d: { n: 7, far: 0.8, s: 1, al: 1 }, f(e, b, c, p) {
    for (let k = 0; k < p.n!; k++) {
      const v = b / (p.ms! * (0.65 + 0.35 * R(k, 23)));
      if (v >= 1) continue;
      const a = ((k + 0.6 * R(k, 24)) / p.n!) * TAU, o = at(c, a, 0.9 + p.far! * eOut(v) * (0.6 + 0.6 * R(k, 25))), s = 13 * z(c) * p.s!, w = s * Math.max(0.2, Math.abs(Math.cos(v * 7 + k))), f = (1 - sst(0.6, 1, v)) * p.al!;
      e.q(K.SHOCK, o[0], o[1], w * 1.1, s * 1.1, a, 0.8, f, 0.2, k, 0.16, 0.05, 0);
      e.q(K.GLOW, o[0], o[1], w * 1.3, s * 1.3, a, 0.7, 0.85 * f, 0.35);
      e.q(K.GLOW, o[0], o[1], s * 2.6, s * 2.6, 0, 0.5, 0.35 * f, 0.9);
    }
  } },
  /** Pieces thrown out hard that slow down in the air. */
  fly: { kind: 'draw', ms: 760, d: { n: 26, far: 150, s: 1, shape: FLY.shard, from: 0.9, swirl: 0, heat: 0.92, al: 1 }, f(e, b, c, p, i, X) {
    const sd = 200 + i * 11 + X.play * 3, zz = z(c), n = few(p.n!, X);
    for (let y = 0; y < n; y++) {
      const u = (b - 40 * R(y, sd + 9)) / (p.ms! * (0.5 + 0.38 * R(y, sd + 1)));
      if (u <= 0 || u >= 1) continue;
      const a0 = ((y + R(y, sd) * 1.4) / n) * TAU, go = (1 - Math.exp(-4.2 * u)) / 0.985, a = a0 + p.swirl! * go * (0.6 + 0.6 * R(y, sd + 4));
      const o = at(c, a, p.from!), d = p.far! * zz * go * (0.3 + 0.9 * R(y, sd + 2)), x = o[0] + Math.cos(a) * d, w = o[1] + Math.sin(a) * d, f = sst(0, 0.05, u) * (1 - sst(0.5, 1, u)) * p.al!, s = p.s! * zz * (0.6 + 0.8 * R(y, sd + 3)), h = p.heat! * (1 - 0.35 * u);
      if (p.shape === FLY.mote) mote(e, x, w, 2.8 * s * (1 - 0.4 * u), f, h);
      else if (p.shape === FLY.spark) e.q(K.SPARK, x, w, (30 * (1 - u) + 6) * s, 2.8 * s, a + p.swirl! * 0.8, h, f, 0.3, y);
      else { e.q(SHARD, x, w, 9.5 * s, 4.4 * s, a + p.swirl! * 0.8 + (R(y, sd + 5) - 0.5) * 1.1 + u * 2 * (R(y, sd + 6) - 0.5), h, f, 0.3, y); e.q(K.GLOW, x, w, 13 * s, 13 * s, 0, 0.55, 0.28 * f, 1); }
    }
  } },
  /** The summon effect's ring of misty smoke: uneven, rolling out and thinning. */
  mistring: { kind: 'draw', ms: 620, d: { far: 1.55, from: 0.85, thick: 0.17, heat: 0.6, al: 1 }, f(e, b, c, p, i, X) {
    const v = b / p.ms!, big = p.far! + 0.45, [w, h] = grown(c, big), f = lerp(p.from!, p.far!, eOut(v)) / big, al = p.al! * sst(0, 0.07, v) * (1 - sst(0.28, 1, v)), sd = 0.21 + ((i * 3 + X.play) % 7) * 0.13;
    e.q(MIST_RING, c.x, c.y, w, h, 0, p.heat! - 0.1 * v, al, 0.25, sd, f, lerp(p.thick! * 0.6, p.thick!, v), 0.85 * sst(0.1, 1, v));
    e.q(MIST_RING, c.x, c.y, w, h, 0, p.heat! * 0.85, al * 0.5, 0.12, sd + 0.4, f * 0.88, lerp(p.thick! * 0.7, p.thick! * 1.2, v), 0.3 + 0.7 * v);
  } },
  /** Cold mist thrown out across the whole board, rolling and thinning as it goes. */
  fog: { kind: 'draw', ms: 1500, d: { n: 46, far: 1250, from: 60, s: 170, heat: 0.55, fast: 2.6, al: 1 }, f(e, b, c, p, _i, X) {
    for (let k = 0, n = few(p.n!, X); k < n; k++) {
      const sd = 90 + X.play, u = clamp((b - 90 * R(k, sd + 3)) / (p.ms! - 90)), a = k * 2.399 + 0.5 * R(k, sd), go = (1 - Math.exp(-p.fast! * u)) / (1 - Math.exp(-p.fast!));
      const d = c.k * lerp(p.from!, p.far! * (0.25 + 0.9 * Math.sqrt((k + 0.5) / n)), go), s = c.k * p.s! * lerp(0.45, 1.7, go) * (0.75 + 0.5 * R(k, sd + 1)), f = sst(0, 0.08, u) * (1 - sst(0.35, 1, u));
      e.q(MIST, c.x + Math.cos(a) * d, c.y + Math.sin(a) * d, s * 1.35, s, a, p.heat! + 0.15 * (R(k, sd + 2) - 0.5), p.al! * f, 0.25, R(k, sd + 4), 0.25 * u, 6, u * 0.5 + k);
    }
  } },
  /** Light opening in the middle of its face. */
  core: { kind: 'draw', over: true, ms: 420, d: { s: 1, heat: 0.9, al: 1 }, f(e, b, c, p) {
    const v = b / p.ms!, s = 62 * z(c) * p.s! * lerp(0.4, 1.1, eOut(v)), f = sst(0, 0.1, v) * (1 - v) ** 1.5 * p.al!;
    e.q(K.GLOW, c.x, c.y, s * 1.7, s * 1.7, 0, p.heat! * 0.7, 0.7 * f, 0.7);
    e.q(K.GLOW, c.x, c.y, s * 0.8, s * 0.8, 0, 1, f, 0.3);
  } },
  /** A light that builds up inside something until it is let go. */
  build: { kind: 'draw', over: true, ms: 600, d: { s: 1, heat: 0.75, al: 1 }, f(e, b, c, p) {
    const v = b / p.ms!, w = (0.25 + 0.75 * eIn(v)) * p.al!, s = 46 * c.k * p.s! * lerp(0.7, 1.25, v);
    e.q(K.GLOW, c.x, c.y, s * 1.5, s * 2, 0, p.heat! * 0.7, 0.75 * w, 0.8);
    e.q(K.GLOW, c.x, c.y, s * 0.55, s, 0, 0.95, 0.5 * w, 0.6);
  } },
  /** Ribbons that leave the giver and run into the target. `head`: a bead of light at the tip. */
  run: { kind: 'run', ms: 340, d: { kind: RIB.haze, w: 20, path: PATH.arc, n: 1, len: 0.6, heat: 0.5, head: 1, bow: 0.22, al: 1 }, f(e, b, S, T, p, i) {
    const v = b / p.ms!;
    for (let k = 0; k < p.n!; k++) {
      const P = along(S, T, p.path!, i + k, p.bow! * (1 + (k >> 1) * 0.6));
      const h = eIO(clamp(v / 0.86)), tl = eIO(clamp((v - (1 - p.len!) * 0.5) / (1 - (1 - p.len!) * 0.5))) * h;
      if (h - tl < 0.015) continue;
      e.start();
      for (let q = 0; q <= 34; q++) { const w = q / 34, o = P(lerp(tl, h, w)); e.pt(o[0], o[1], p.w! * T.k * Math.sin(PI * (0.04 + 0.9 * w)) ** 0.8, w, sst(0, 0.3, w), 1); }
      ribbon(e, p.kind!, p.heat!, p.al!, k * 0.21 + i * 0.13, b * 0.002, 1.6);
      if (p.kind !== RIB.thread && p.kind !== RIB.wisp) { e.even(); e.rib(K.THREAD, 0.7, 0.75 * p.al!, 0.25, 0.2 + k * 0.1, 0.35, 0, 0.5); }
      if (p.head) { const o = P(h), s = 11 * T.k * p.head * (1 - sst(0.9, 1, v)); e.q(K.GLOW, o[0], o[1], s * 2.8, s * 2.8, 0, 0.55, 0.75 * p.al!, 0.7); e.q(K.GLOW, o[0], o[1], s, s, 0, 0.96, p.al!, 0.35); }
    }
  } },
  /** A bead of light with a tail that flies from the giver into the target. */
  orb: { kind: 'run', ms: 360, d: { s: 1, path: PATH.arc, bow: 0.3, al: 1 }, f(e, b, S, T, p, i) {
    const v = b / p.ms!, P = along(S, T, p.path!, i, p.bow!);
    for (let k = 5; k >= 0; k--) {
      const o = P(eIO(clamp(v - k * 0.045))), s = 15 * T.k * p.s! * (1 - k * 0.13) * (1 + 0.5 * Math.sin(PI * v));
      e.q(K.GLOW, o[0], o[1], s * 2, s * 2, 0, 0.5, (k ? 0.22 : 0.75) * p.al!, 0.7);
      if (!k) e.q(K.GLOW, o[0], o[1], s * 0.8, s * 0.8, 0, 0.98, p.al!, 0.3);
    }
  } },
  /** An uneven ring of soft light that wavers as it leaves the rim. */
  sway: { kind: 'draw', ms: 640, d: { from: 1.02, far: 1.45, w: 30, kind: RIB.haze, heat: 0.46, am: 0.035, al: 1 }, f(e, b, c, p, i) {
    const v = b / p.ms!, g = lerp(p.from!, p.far!, eOut(v)), am = p.am! * sst(0, 0.3, v);
    e.start();
    for (let q = 0; q <= 58; q++) { const a = (q / 52) * TAU + PI / 2, m = Math.min(1, q / 6, (58 - q) / 6), o = at(c, a, g * (1 + am * (Math.sin(3 * a + b * 0.011 + i * 1.7) + 0.65 * Math.sin(5 * a - b * 0.015 + i)))); e.pt(o[0], o[1], p.w! * z(c) * lerp(0.7, 1.25, v), q / 52, m, m); }
    ribbon(e, p.kind!, p.heat!, 0.8 * p.al! * inOut(v, 0.2, 0.3), 0.2 + i * 0.1, b * 0.002, 2);
  } },
  /** Its rim is drawn in light, then fades. */
  outline: { kind: 'draw', ms: 700, d: { r: 1.09, w: 15, heat: 0.6, kind: RIB.thread, n: 2, draw: 0.35, al: 1 }, f(e, b, c, p) {
    const v = b / p.ms!, g = eIO(clamp(v / p.draw!)), f = 1 - sst(0.55, 1, v);
    for (let k = 0; k < p.n!; k++) {
      e.start();
      for (let q = 0; q <= 30; q++) { const w = q / 30, o = at(c, PI / 2 + (k / p.n!) * TAU + (w * TAU * g) / p.n!, p.r!); e.pt(o[0], o[1], p.w! * z(c), w); }
      ribbon(e, p.kind!, p.heat!, p.al! * f, 0.3 + k * 0.2, b * 0.0015);
    }
  } },
  /** A wide, soft well of light with slow rays. */
  well: { kind: 'draw', ms: 900, d: { far: 2, rays: 1, heat: 0.3, al: 1 }, f(e, b, c, p, i) {
    const v = b / p.ms!, [w, h] = grown(c, lerp(1.1, p.far!, eOut(clamp(v * 1.6))));
    e.q(K.WELL, c.x, c.y, w, h, 0, p.heat!, p.al! * inOut(v, 0.18, 0.45), 0.3, 0.2 + i * 0.13, 0, p.rays!, b * 0.02);
  } },
  /** Curling wisps that leave the rim, or (`inn: 1`) are drawn into it. */
  wisps: { kind: 'draw', ms: 620, d: { n: 9, far: 0.7, w: 15, kind: RIB.thread, heat: 0.6, inn: 0, curl: 0.5, al: 1 }, f(e, b, c, p, i) {
    const sd = 40 + i * 7 + p.n!;
    for (let y = 0; y < p.n!; y++) {
      const u = b / (p.ms! * (0.65 + 0.35 * R(y, sd)));
      if (u >= 1) continue;
      const a = ((y + 0.5 + (R(y, sd + 1) - 0.5) * 0.8) / p.n!) * TAU - PI, cu = (y & 1 ? -1 : 1) * p.curl! * (0.6 + 0.9 * R(y, sd + 3)), rc = p.far! * (0.65 + 0.7 * R(y, sd + 4)), h = eOut(Math.min(1, u * 1.15)), tl = h * eIO(clamp((u - 0.1) / 0.9));
      if (h - tl < 0.03) continue;
      e.start();
      for (let q = 0; q <= 12; q++) { const w = q / 12, s0 = lerp(tl, h, w), s = p.inn ? 1 - s0 : s0, o = at(c, a + cu * s * s, 0.93 + rc * s); e.pt(o[0], o[1], p.w! * z(c) * (1 - u * 0.4) * Math.sin(PI * (0.02 + 0.96 * w)) ** 0.8, w); }
      ribbon(e, p.kind!, p.heat! * (1.05 - 0.4 * u), 0.9 * p.al! * (1 - sst(0.55, 1, u)), R(y, sd + 5), b * 0.001, 0.7);
    }
  } },
  // ── how the thing itself moves ──
  lean: { kind: 'pose', ms: 420, d: { amt: 0.07 }, f(P, b, p) { const v = b / p.ms!; P.r += p.amt! * Math.sin(v * 9) * (1 - v); } },
  /** Pushed away from the giver (a negative `amt`: pulled toward it). The player fills in the way, `ux` and `uy`; to the right without a giver. */
  knock: { kind: 'pose', ms: 420, d: { amt: 20, ux: 1, uy: 0 }, f(P, b, p) { const o = p.amt! * Math.sin(PI * eOut(b / p.ms!)); P.x += o * p.ux!; P.y += o * p.uy!; } },
  /** It arrives: hidden until then, and it settles to its own size. */
  come: { kind: 'pose', hold: true, early: true, ms: 420, d: { from: 1.25 }, f(P, b, p) { const v = clamp(b / p.ms!); P.a *= sst(0, 0.5, v); P.s *= lerp(p.from!, 1, eOut(v)); } },
  punch: { kind: 'pose', ms: 420, d: { amt: 0.12 }, f(P, b, p) { const v = b / p.ms!; P.s *= 1 + p.amt! * Math.exp(-v * 5) * Math.cos(v * 13) * sst(0, 0.04, v); } },
  squash: { kind: 'pose', ms: 420, d: { amt: 0.14 }, f(P, b, p) { const v = b / p.ms!; P.s *= 1 - p.amt! * Math.exp(-v * 4.5) * Math.cos(v * 12); } },
  dip: { kind: 'pose', ms: 300, d: { amt: 0.08 }, f(P, b, p) { P.s *= 1 - p.amt! * Math.sin(PI * (b / p.ms!)); } },
  shiver: { kind: 'pose', ms: 360, d: { amt: 5 }, f(P, b, p) { P.x += p.amt! * Math.sin(b * 0.09) * (1 - b / p.ms!); } },
  leave: { kind: 'pose', hold: true, ms: 500, d: { to: 0.8 }, f(P, b, p) { const v = clamp(b / p.ms!); P.a *= 1 - eIO(v); P.s *= lerp(1, p.to!, v); } },
  /** Grows steadily, then springs back when it is let go. */
  grow: { kind: 'pose', ms: 760, d: { amt: 0.4, at: 600 }, f(P, b, p) { const o = clamp((b - p.at!) / (p.ms! - p.at!)); P.s *= 1 + p.amt! * (b < p.at! ? eIO(clamp(b / p.at!)) : 1 - eOut(o) - 0.16 * Math.sin(PI * o)); } },
  // ── the light on the thing itself ──
  /** It goes white hot, then cools through the colour. */
  hot: { kind: 'light', ms: 420, d: { amt: 0.8, al: 1 }, f(L, b, p) { const v = b / p.ms!, a = p.amt! * p.al! * sst(0, 0.06, v) * (1 - v) ** 1.7; if (a > L.a) { L.a = a; L.heat = 1 - 0.55 * sst(0, 0.7, v); } } },
  /** It heats up and stays hot until it is let go. */
  warm: { kind: 'light', ms: 600, d: { amt: 0.7, out: 160, al: 1 }, f(L, b, p) { const v = clamp(b / (p.ms! - p.out!)), a = p.amt! * p.al! * (0.15 + 0.85 * v * v) * (1 - clamp((b - p.ms! + p.out!) / p.out!)); if (a > L.a) { L.a = a; L.heat = 0.62 + 0.38 * v; } } },
  ...RUNE_MOVES,
  ...POWER_MOVES,
  ...PILL_MOVES,
  ...SPELL_MOVES,
  ...GEAR_MOVES,
  ...HAND_MOVES,
  ...COMBAT_MOVES,
  ...DISCOVER_MOVES,
} satisfies Record<string, Move>;
export type MoveName = keyof typeof MOVES;
