/** The two moves the runes and the Ancients add (R-FX-RUNE-LOOKS-01), as Mike approved them on the effects page (2026-12-28). */
import { R } from '../felFire/fireMesh';
import { clamp, eIO, eOut, lerp, sst, TAU } from '../tribeBuff/tribeKit';
import { K, type Pen } from '../tribeBuff/tribeMesh';
import { at, mote, RIB, ribbon, type Move, type Spot, z } from './moveKit';

const PI = Math.PI;

/** How each Ancient's tendril moves. `arc`: its bow. `waves`: how many, and how far. `n`: strands. `w`: width. */
interface Tendril { arc: number; waves: readonly [number, number]; n: number; w: number; /** The strands run side by side. */ near?: true; /** The second strand bows the other way. */ split?: true }
/** In the Ancients' own order. A tendril step names its row with `style`. */
export const TENDRIL = { death: 0, fortune: 1, war: 2, genesis: 3, time: 4, bonds: 5 } as const;
const TENDRILS: readonly Tendril[] = [
  { arc: -0.1, waves: [1.25, 0.15], n: 1, w: 30 },
  { arc: 0.17, waves: [0.6, 0.02], n: 1, w: 23 },
  { arc: -0.16, waves: [3.6, 0.034], n: 1, w: 21 },
  { arc: 0.1, waves: [1.35, 0.1], n: 1, w: 24 },
  { arc: 0.12, waves: [2.6, 0.016], n: 2, w: 12, near: true },
  { arc: 0.2, waves: [1.6, 0.035], n: 2, w: 16, split: true },
];
/** The path one strand takes at `b` ms: always the Ancient's own shape, with its bow and waves a little different for every seed. */
export function tendrilPath(S: Pick<Spot, 'x' | 'y'>, T: Pick<Spot, 'x' | 'y'>, st: Tendril, sd: number, k: number, b: number, wild: number): (u: number) => [number, number] {
  const dx = T.x - S.x, dy = T.y - S.y, l = Math.hypot(dx, dy) || 1, nx = dy / l, ny = -dx / l, r = (n: number): number => R(n, sd + k * 13) - 0.5;
  const side = st.split && k ? -0.62 : 1, arc = st.arc * side * (1 + 0.7 * r(1) * wild) + (st.near ? k * 0.05 : 0);
  const f1 = st.waves[0] * (1 + 0.35 * r(2) * wild), a1 = st.waves[1] * (1 + 0.8 * r(3) * wild), p1 = r(4) * 2.6 * wild + k * 1.3, f2 = f1 * 2.3 + r(5), a2 = a1 * 0.42 * wild, p2 = r(6) * TAU;
  return (u) => {
    const env = Math.sin(PI * clamp(u)) ** 0.6, h = l * (arc * 4 * u * (1 - u) + env * (a1 * Math.sin(TAU * f1 * u + p1 - b * 0.0052) + a2 * Math.sin(TAU * f2 * u + p2 + b * 0.007)));
    return [S.x + dx * u + nx * h, S.y + dy * u + ny * h];
  };
}
/** Where a card's two numbers lie on its edge, from the bottom of it, and half as wide as they are (radians). */
const NUMBER_AT = 0.84, NUMBER_WIDE = 0.24;
/** A tendril reaches its target this long after it leaves. */
const REACH = 200;

export const RUNE_MOVES = {
  /** A drawn circle with marks round it, turning slowly: a seal. */
  seal: { kind: 'draw', ms: 900, d: { n: 12, r: 1.3, w: 11, heat: 0.6, turn: 0.5, tick: 0.12, al: 1 }, f(e, b, c, p) {
    const v = b / p.ms!, g = eIO(clamp(v / 0.35)), f = 1 - sst(0.55, 1, v), t0 = p.turn! * eOut(v), w = p.w! * z(c);
    for (let j = 0; j < 2; j++) {
      const r = p.r! + j * p.tick! * 1.9, dir = j ? -1 : 1;
      e.start();
      for (let q = 0; q <= 48; q++) { const o = at(c, -PI / 2 + dir * (q / 48) * TAU * g, r); e.pt(o[0], o[1], w, q / 48); }
      ribbon(e, RIB.thread, p.heat!, 0.85 * p.al! * f, 0.2, b * 0.001);
    }
    for (let k = 0; k < p.n! && k / p.n! <= g; k++) {
      const a = -PI / 2 + (k / p.n!) * TAU + t0, A = at(c, a, p.r! + p.tick! * 0.45), B = at(c, a, p.r! + p.tick! * 1.45);
      e.start();
      e.pt(A[0], A[1], w * 0.9, 0); e.pt((A[0] + B[0]) / 2, (A[1] + B[1]) / 2, w * 0.9, 0.5); e.pt(B[0], B[1], w * 0.9, 1);
      ribbon(e, RIB.thread, p.heat!, p.al! * f, 0.4, 0);
    }
  } },
  /** A card's edge drawn in light from the bottom, both ways at once, for a layer over the cards: it leaves its Attack and Health clear. */
  edge: { kind: 'draw', ms: 760, d: { r: 1.09, w: 15, heat: 0.6, draw: 0.3, al: 1 }, f(e, b, c, p) {
    const v = b / p.ms!, g = eIO(clamp(v / p.draw!)), f = 1 - sst(0.55, 1, v);
    for (let k = 0; k < 2; k++) {
      e.start();
      for (let q = 0; q <= 60; q++) {
        const w = q / 60, a = PI / 2 + (k ? 1 : -1) * w * PI * g, o = at(c, a, p.r!), clear = c.nums ? sst(NUMBER_WIDE, NUMBER_WIDE + 0.1, Math.abs(Math.abs(a - PI / 2) - NUMBER_AT)) : 1;
        e.pt(o[0], o[1], p.w! * z(c) * clear, w, clear, clear);
      }
      ribbon(e, RIB.thread, p.heat!, p.al! * f, 0.3 + k * 0.2, b * 0.0015);
    }
  } },
  /** An Ancient's own tendril, in smoke with a bright thread down its middle. `edge`: how far out from the giver's middle it starts. */
  tendril: { kind: 'run', ms: 860, d: { style: TENDRIL.war, wild: 1, reach: REACH, let: 470, edge: 0, al: 1 }, f(e, b, S0, T, p, i, X) {
    const st = TENDRILS[p.style!] ?? TENDRILS[TENDRIL.war]!, far = Math.hypot(T.x - S0.x, T.y - S0.y) || 1, off = (S0.rx * S0.k * p.edge!) / far;
    const S = { x: S0.x + (T.x - S0.x) * off, y: S0.y + (T.y - S0.y) * off }, sd = 300 + X.play * 7 + i * 5;
    const h = eOut(clamp(b / p.reach!)), tl = eIO(clamp((b - p.let!) / (p.ms! - p.let!))) * 0.96, fade = 1 - sst(p.ms! - 190, p.ms!, b);
    if (h - tl < 0.02) return;
    for (let k = 0; k < st.n; k++) {
      const P = tendrilPath(S, T, st, sd, k, b, p.wild!), W = st.w * (st.split && k ? 1.3 : 1) * T.k;
      layer(e, P, tl, h, W * 2.1, RIB.wisp, 0.6, 0.8 * p.al! * fade, sd, b, 0.43 + k * 0.23);
      layer(e, P, tl, h, W * 1.25, RIB.haze, 0.5, 0.85 * p.al! * fade, sd, b, 0.13 + k * 0.23);
      layer(e, P, tl, h, W * 0.7, RIB.thread, 0.85, 0.9 * p.al! * fade, sd, b, 0.13 + k * 0.23);
      if (h < 0.99) { const o = P(h); mote(e, o[0], o[1], 9 * T.k, p.al!, 0.95); }
    }
  } },
} satisfies Record<string, Move>;

function layer(e: Pen, P: (u: number) => [number, number], tl: number, h: number, w: number, kind: number, heat: number, al: number, sd: number, b: number, seed: number): void {
  e.start();
  for (let q = 0; q <= 56; q++) {
    const v = q / 56, u = lerp(tl, h, v), o = P(u);
    e.pt(o[0], o[1], w * (0.72 + 0.28 * Math.sin(u * 13 + sd + b * 0.01)) * Math.sin(PI * (0.05 + 0.9 * v)) ** 0.4, u, sst(0, 0.08, v), 1);
  }
  ribbon(e, kind, heat, al, seed, b * 0.002, 1.6);
}
