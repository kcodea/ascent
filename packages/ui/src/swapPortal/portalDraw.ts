/**
 * A SWAP, the picture (R-FX-SWAP-PORTAL-01, "Through the Portal"). A portal opens under each of the two cards and pulls it in, twisting;
 * two streaks of light cross; and each card comes out of the other's portal and lands.
 *
 * A pure function of time and place, in the concept page's units (a minion is `UNIT` wide). Its clock runs `RATE` times as fast as the
 * real one: that is the owner's quicker cut (2026-12-24). The portals lie flat on the table, under every card.
 */
import { type FireBuf, type Fuel, K, R, type Ramp, RAMP_STEP, type StripPoint } from '../felFire/fireMesh';
import { burst, type Pt } from '../lanternCast/lanternDraw';
import { back, eIn, eIO, eOut, lerp, seg, sst } from '../spellEdge/spellEdgeDraw';

const VIOLET: Ramp = ['#12032b', '#5a12c4', '#a23cff', '#dda6ff', '#ffffff'], GOLD: Ramp = ['#2a0e00', '#a85404', '#f39a18', '#ffd98a', '#ffffff'];
/** Displacement is violet; Darah's own Swap is white and gold. */
export const PORTAL_FUEL: Fuel = { ramp: VIOLET, dark: 'vec3(.035, .02, .05)', ramps: [VIOLET, GOLD] };
export type PortalLook = 'rift' | 'holy';
export const seedOf = (look: PortalLook): number => (look === 'holy' ? RAMP_STEP : 0);
export const flashOf = (look: PortalLook): { in: string; out: string } => (look === 'holy' ? { in: GOLD[2], out: GOLD[3] } : { in: VIOLET[2], out: VIOLET[3] });

const RATE = 1.8;
/** In real ms: the old cards are gone, the new ones start out, they have landed, the last light is gone. */
export const PORTAL = { gone: 222, out: 262, land: 400, end: 700 } as const;
export const UNIT = 134;
const TAU = Math.PI * 2, LAND = 720;
const bell = (t: number, a: number, b: number, c: number): number => (t < b ? sst(a, b, t) : 1 - sst(b, c, t));

/** A card on its way: size, turn, how far its picture is wound up and pinched toward its middle, how lit, how solid. Null = not there. */
export interface CardPose { s: number; rot: number; twist: number; pinch: number; flash: number; al: number }
export function oldPose(ms: number): CardPose | null {
  const t = ms * RATE, inn = eIn(seg(t, 110, 400));
  return inn >= 1 ? null : { s: (1 - 0.96 * inn) * (1 + 0.05 * bell(t, 0, 80, 160)), rot: inn * 1.3, twist: 3.4 * inn, pinch: -0.4 * inn, flash: 0.4 * inn, al: 1 };
}
export function newPose(ms: number): CardPose | null {
  const t = ms * RATE, out = seg(t, 470, LAND);
  if (out <= 0) return null;
  const k = 1 - eOut(out);
  return { s: Math.max(0.03, back(out, 1.1)), rot: -1.3 * k, twist: -3.4 * k, pinch: -0.35 * k, flash: 0.6 * k * k, al: sst(0, 0.1, out) };
}
/** How big the real card is, `b` real ms after it landed. */
export const landScale = (b: number): number => 1 - 0.04 * Math.exp(-b * RATE * 0.008) * Math.cos(b * RATE * 0.022);
/** The portal: how open it is and how far round it has turned. */
export const portalAt = (ms: number, i: number): { a: number; rot: number } => {
  const t = ms * RATE;
  return { a: 0.9 * back(seg(t, 0, 170), 1.1) * (1 - eIn(seg(t, 690, 860))), rot: (t + i * 300) * 0.009 };
};

const pts: StripPoint[] = Array.from({ length: 28 }, () => [0, 0, 0, 0, 0, 0, 0]);
const core: StripPoint[] = Array.from({ length: 28 }, () => [0, 0, 0, 0, 0, 0, 0]);

/** Everything round one portal but its own picture. Lies under the cards. `c`: which colours. */
export function drawGate(o: FireBuf, ms: number, i: number, p: Pt, c: number): void {
  const { a } = portalAt(ms, i), t = ms * RATE + i * 300;
  if (a <= 0.01) return;
  o.q(K.DARK, p.x, p.y, 100 * a, 112 * a, 0, 0, 0.9 * a, 0, c);
  o.q(K.GLOW, p.x, p.y, 118 * a, 128 * a, 0, 0.42, 0.85 * a, 0.35, c);
  const r = 98 * a * (1 + 0.03 * Math.sin(t * 0.03));
  for (let arm = 0; arm < 4; arm++) {
    for (let k = 0; k <= 24; k++) {
      const v = k / 24, g = t * 0.013 + (arm * TAU) / 4 + v * 3.6, d = r * v ** 0.8, q = pts[k]!;
      q[0] = p.x + Math.cos(g) * d; q[1] = p.y + Math.sin(g) * d; q[2] = r * 0.1 * (0.35 + Math.sin(v * Math.PI));
      q[3] = lerp(1, 0.6, v); q[4] = a * sst(0, 0.1, v) * sst(1, 0.75, v); q[5] = 0.1; q[6] = v;
    }
    o.strip(pts, 25, c + arm * 3 + 5, 1.4, t * 0.002, 0.2);
  }
}
/** The burning edge of one portal, over its picture. */
export function drawRim(o: FireBuf, ms: number, i: number, p: Pt, c: number): void {
  const { a } = portalAt(ms, i), t = ms * RATE + i * 300, sd = c + i * 7 + 3;
  if (a <= 0.01) return;
  for (let k = 0; k <= 27; k++) {
    const v = k / 27, g = t * 0.006 + v * TAU, q = pts[k]!, w = core[k]!;
    q[0] = w[0] = p.x + Math.cos(g) * 74 * a; q[1] = w[1] = p.y + Math.sin(g) * 86 * a;
    q[2] = 19 * a; w[2] = q[2] * 0.38; q[3] = 0.85; w[3] = 1; q[4] = w[4] = a; q[5] = 0.12; w[5] = 0.1; q[6] = w[6] = v;
  }
  o.strip(pts, 28, sd, 1.6, t * 0.0025, 0.25);
  o.strip(core, 28, sd + 2, 2, t * 0.004, 0.15);
}

/** In front of the cards: the pull, the landing and the two streaks that cross. */
export function drawCrossing(o: FireBuf, ms: number, places: readonly [Pt, Pt], c: number): void {
  const t = ms * RATE;
  places.forEach((p, i) => {
    burst(o, t - 400, p.x, p.y, 6, c + i * 9 + 3, 0.42);
    const b = t - 690;
    if (b < 0) return;
    const f = Math.exp(-b * 0.0085), r = (150 + 75 * eOut(b / 260)) * 0.78;
    for (let k = 0; k < 10; k++) {
      const q = b / (430 * (0.6 + 0.6 * R(k, i * 9 + 5)));
      if (q >= 1) continue;
      const g = ((k + R(k, i * 9 + 6) * 0.8) / 10) * TAU, d = eOut(q) * (60 + 95 * R(k, i * 9 + 7)) * 0.78, z = (3 + 3 * R(k, i * 9 + 8)) * (1 - 0.6 * q);
      o.q(K.SPARK, p.x + Math.cos(g) * (56 + d), p.y + Math.sin(g) * (66 + d), z * 3.2, z, g, 1 - q * 0.4, sst(1, 0.6, q), 0.35, c + k);
    }
    if (f > 0.02) o.q(K.STAR, p.x, p.y, r, r, 0.4, 0.95, 0.35 * f, 0.4, c + i);
  });
  const h = eIO(seg(t, 340, 540)), l = eIO(seg(t, 400, 620));
  if (h - l < 0.01) return;
  for (const [i, sg] of [[0, 1], [1, -1]] as const) {
    const A = places[i]!, B = places[1 - i]!;
    const way = (v: number): Pt => {
      const m = 1 - v, a = m * m * m, b = 3 * m * m * v, d = 3 * m * v * v, e = v * v * v;
      return { x: a * A.x + b * (lerp(A.x, B.x, 0.3) - sg * 95) + d * (lerp(A.x, B.x, 0.7) - sg * 95) + e * B.x, y: a * A.y + b * lerp(A.y, B.y, 0.3) + d * lerp(A.y, B.y, 0.7) + e * B.y };
    };
    for (let k = 0; k <= 26; k++) {
      const v = k / 26, p = way(lerp(l, h, v)), q = pts[k]!, w = core[k]!;
      q[0] = w[0] = p.x; q[1] = w[1] = p.y; q[2] = 24 * (0.12 + 0.88 * v ** 1.3) * (1 - 0.35 * sst(0.9, 1, v)); w[2] = q[2] * 0.36;
      q[3] = lerp(0.45, 1, v); w[3] = 1; q[4] = w[4] = 0.9 * sst(0, 0.18, v); q[5] = lerp(0.5, 0.02, v); w[5] = q[5] * 0.6; q[6] = w[6] = v;
    }
    o.strip(pts, 27, c + i * 7 + 3, 1.6, t * 0.004, 0.12);
    o.strip(core, 27, c + i * 7 + 6, 2.2, t * 0.006, 0.1);
    if (h < 1) { const p = way(h); o.q(K.GLOW, p.x, p.y, 36, 36, 0, 0.7, 0.5, 0.5, c); o.q(K.GLOW, p.x, p.y, 17, 17, 0, 1, 0.9, 0.2, c); }
  }
}
