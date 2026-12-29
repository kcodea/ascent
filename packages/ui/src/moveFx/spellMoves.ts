/** THE SPELLS' AND RUBIES' OWN MOVES (R-FX-SPELL-LOOKS-01): the lasso and the ale's bubbles. Everything else they use is shared (`moves.ts`). */
import { R } from '../felFire/fireMesh';
import { clamp, eIO, eOut, lerp, sst, TAU } from '../tribeBuff/tribeKit';
import { K } from '../tribeBuff/tribeMesh';
import { at, few, inOut, mean, mote, type Move, RIB, ribbon, z } from './moveKit';

const PI = Math.PI;
/** The rope is this many pieces, drawn as strips of `STRIP`. */
const ROPE = 150, STRIP = 50;
export const SPELL_MOVES = {
  /** The card draws in to a share of its size and stays there. */
  tuck: { kind: 'pose', hold: true, ms: 200, d: { to: 0.5 }, f(P, b, p) { P.s *= lerp(1, p.to!, eIO(clamp(b / p.ms!))); } },
  /** A twisted rope thrown from the giver: it goes round the target `turns` times, snaps tight at `tight` and runs out from `let` on. */
  rope: { kind: 'run', ms: 1250, d: { w: 9, turns: 1.6, reach: 430, tight: 520, let: 800, wave: 26, heat: 0.62, al: 1, over: 1 }, f(e, b, S, T, p) {
    const dx = T.x - S.x, dy = T.y - S.y, l = Math.hypot(dx, dy) || 1, pull = eOut(clamp((b - p.tight!) / 130)), r = lerp(1.32, 1.03, pull);
    const slack = (1 - 0.94 * pull) * (0.45 + 0.55 * Math.sin(PI * clamp(b / p.tight!))), a0 = Math.atan2(-dy, -dx) + 0.55;
    const from = [S.x + (dx / l) * S.rx * S.k * 0.95, S.y + (dy / l) * S.rx * S.k * 0.95] as const, to = at(T, a0, r);
    const line = Math.hypot(to[0] - from[0], to[1] - from[1]), all = line + p.turns! * TAU * mean(T) * r, cut = line / all;
    const P = (u: number): [number, number] => {
      if (u < cut) {
        const w = u / cut, env = Math.sin(PI * w);
        return [lerp(from[0], to[0], w), lerp(from[1], to[1], w) - env * 0.2 * l * slack + env * env * p.wave! * T.k * slack * Math.sin(w * 9 - b * 0.017)];
      }
      const w = (u - cut) / (1 - cut);
      return at(T, a0 + w * p.turns! * TAU, r + (1 - pull) * 0.07 * Math.sin(w * 11 + b * 0.012) + 0.035 * w * (p.turns! - 1));
    };
    const h = eIO(clamp(b / p.reach!)), tl = eIO(clamp((b - p.let!) / (p.ms! - p.let!)));
    if (h - tl < 0.01) return;
    const W = p.w! * T.k, al = p.al! * (1 - sst(0.86, 1, b / p.ms!));
    const pts = Array.from({ length: ROPE + 1 }, (_, q) => { const u = lerp(tl, h, q / ROPE), o = P(u); return [o[0], o[1], u * all] as const; });
    const lay = (kind: number, wide: number, heat: number, a: number, side: number, add: number): void => {
      for (let s = 0; s < ROPE; s += STRIP) {
        e.start();
        for (let q = s; q <= s + STRIP; q++) {
          const o = pts[q]!, m = pts[Math.min(ROPE, q + 1)]!, g = pts[Math.max(0, q - 1)]!, d = Math.hypot(m[0] - g[0], m[1] - g[1]) || 1, y = side * W * 0.42 * Math.sin(o[2] * 0.2);
          e.pt(o[0] - ((m[1] - g[1]) / d) * y, o[1] + ((m[0] - g[0]) / d) * y, wide * W * Math.min(1, (q + 1) / 4, (ROPE - q + 1) / 4), o[2] / 90, 1, 1);
        }
        e.rib(kind, heat, a * al, add, 0.3 + side * 0.1, 0.35, 0);
      }
    };
    lay(K.HAZE, 2, 0.42, 0.4, 0, 0.6);
    lay(K.THREAD, 1.25, p.heat! * 0.6, 0.95, 0, 0);
    lay(K.THREAD, 0.62, 0.74, 1, -1, 0);
    lay(K.THREAD, 0.62, 0.95, 1, 1, 0);
    if (h < 0.995) { const o = P(h); mote(e, o[0], o[1], 7 * T.k, p.al!, 0.95); }
  } },
  /** A warm silk band that runs round the rim (the shared `rim` draws a fine thread). */
  band: { kind: 'draw', ms: 520, d: { turns: 1, len: 1.7, w: 17, r: 1.09, heat: 0.6, al: 1 }, f(e, b, c, p) {
    const v = b / p.ms!, h = eIO(v) * p.turns! * TAU, l = p.len! * Math.sin(PI * clamp(v)) ** 0.6;
    if (l < 0.05) return;
    e.start();
    for (let q = 0; q <= 24; q++) { const w = q / 24, o = at(c, -PI / 2 + h - l * (1 - w), p.r!); e.pt(o[0], o[1], p.w! * z(c) * (0.2 + 0.8 * w) * Math.sin(PI * (0.04 + 0.93 * w)) ** 0.5, w); }
    ribbon(e, RIB.silk, p.heat!, p.al! * inOut(v, 0.1, 0.7), 0.2, b * 0.001);
  } },
  /** Bubbles of every size that float up over it, sway, and pop into droplets. */
  rise: { kind: 'draw', over: true, ms: 1500, d: { n: 17, s: 1, up: 165, spread: 0.95, wait: 520, al: 1 }, f(e, b, c, p, i, X) {
    const sd = 60 + i + X.play * 2;
    for (let k = 0, n = few(p.n!, X); k < n; k++) {
      const u = (b - p.wait! * R(k, sd)) / ((p.ms! - p.wait!) * (0.6 + 0.4 * R(k, sd + 1)));
      if (u <= 0 || u >= 1) continue;
      const big = R(k, sd + 3) ** 1.6, f = sst(0, 0.1, u) * p.al!, pop = clamp((u - 0.84) / 0.16);
      const s = z(c) * p.s! * (5 + 11 * big) * lerp(0.35, 1, eOut(clamp(u * 3.2))) * (1 + 0.04 * Math.sin(u * 22 + k));
      const x = c.x + c.rx * c.k * p.spread! * (R(k, sd + 2) * 2 - 1) + 9 * z(c) * Math.sin(u * (5 + 4 * R(k, sd + 5)) + k) * (0.4 + u);
      const y = c.y + c.ry * c.k * (0.75 - 0.95 * R(k, sd + 4)) - p.up! * z(c) * (0.65 + 0.5 * big) * (0.25 * u + 0.75 * u ** 1.35);
      if (!pop) {
        e.q(K.SHOCK, x, y, s * 1.11, s * 1.11, 0, 0.78, 0.85 * f, 0.35, k, 0.085, 0.02, 0);
        e.q(K.GLOW, x, y, s, s, 0, 0.55, 0.3 * f, 0.6);
        e.q(K.GLOW, x - s * 0.36, y - s * 0.38, s * 0.3, s * 0.24, -0.6, 1, 0.9 * f, 0.4);
        continue;
      }
      e.q(K.SHOCK, x, y, s * (1.1 + 0.55 * pop), s * (1.1 + 0.55 * pop), 0, 0.85, 0.7 * (1 - pop) * f, 0.4, k, 0.05, 0.02, 0);
      for (let q = 0; q < 5; q++) { const a = q * 1.257 + k, d = s * (1 + 0.9 * pop); mote(e, x + Math.cos(a) * d, y + Math.sin(a) * d, s * 0.1, (1 - pop) * f, 0.95); }
    }
  } },
} satisfies Record<string, Move>;
