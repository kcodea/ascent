/**
 * RED RAKE, the picture alone (R-FX-RED-RAKE-01): ported line for line from Mike's pick on the concept page ("Red Rake: Savage",
 * 2026-12-22), with the tribe buffs' pen. A pure function of `t` (ms at 1x from the cast) and the plan. Units: a card's frame is 190 wide.
 *
 * `under` lies on the table beneath the cards: the source's flare, each struck card's red rim and its two faint rings. `over` crosses
 * the cards: the streaks, the blade, the burst, the sparks and the motes; the surface it is drawn on leaves out every Attack and
 * Health. Nothing darkens the board. Both sides look the same.
 */
import { R } from '../felFire/fireMesh';
import { bump, clamp, eOut, glow, halo, lerp, type Node, PI, pulse, RX, sst, TAU } from '../tribeBuff/tribeKit';
import { K, type Pen } from '../tribeBuff/tribeMesh';
import { RAKE, type RakeCut } from './rakeTiming';

/** The approved dials ("D"). */
const LOOK = { w: 32, streak: 20, tail: 200, soft: 1.6, motes: 10, rim: 0.55, hit: 0.6, len: 340, bow: 0.1, sparks: 24, drift: 6 } as const;
/** The blade is drawn from this long before its hit (a little before it starts across, so it does not pop on). */
const CUT_FROM = 130;

/** One struck minion: where it stands (and where it has moved to), and its cut. */
export interface Struck { node: Node; cut: RakeCut }
/** The source: a minion (`node`), or a point on the board. `lite`: the loose sparks and motes are left out (a phone, many at once). */
export interface RakeScene { from: Node; point: boolean; badge: boolean; struck: readonly Struck[]; lite: boolean }

/** The soft red afterglow of a ribbon: the same points, wider and out of focus. Drawn on the table, under the cards. */
const soft = (e: Pen, wide: number, heat: number, al: number, sd: number, t: number): void => e.rib(K.WISP, heat, al, 0.18, sd, 2.2, t * 0.0014, wide, 1);

/** A slash in flight: a short straight red streak from the source to the card, landing at `cut.land`. */
function streak(e: Pen, t: number, S: Node, { node: c, cut }: Struck, glowOnly: boolean): void {
  const A = cut.from, t0 = cut.t0, t1 = cut.land;
  if (!A || t <= t0 || t > t1 + 90 || t1 <= t0) return;
  const u = clamp((t - t0) / (t1 - t0)), f = 1 - sst(t1, t1 + 90, t), L = Math.hypot(c.x - A[0], c.y - A[1]), a = Math.atan2(c.y - A[1], c.x - A[0]);
  const ca = Math.cos(a), sa = Math.sin(a), T = Math.min(L * u, LOOK.tail), hx = A[0] + ca * L * u, hy = A[1] + sa * L * u, sd = cut.order * 0.37;
  if (T < 8) return;
  e.between(S, c);
  e.start();
  for (let j = 0; j <= 10; j++) { const v = j / 10, q = T * (1 - v); e.pt(hx - ca * q, hy - sa * q, LOOK.streak * v ** 1.4 * (1 - 0.5 * v ** 6) + 0.3, v); }
  if (glowOnly) { soft(e, 2.4, 0.5, 0.45 * f, sd, t); return; }
  e.thread(0.75, 0.9 * f, sd);
  e.thread(1, f, sd + 0.2, 0.4);
  if (u < 1) glow(e, hx, hy, 16, 0.8, 0.6, 0.8);
}

/** The cut: a blade of red light that slices in across the card with a hot tip, the cut opening behind it, then the burst. */
function blade(e: Pen, t: number, { node: c, cut }: Struck, lite: boolean, glowOnly: boolean): void {
  const b = t - cut.hit, dur = CUT_FROM, { len, w, bow } = LOOK;
  if (b < -dur || b > 340) return;
  const p = clamp((b + dur) / dur), f = 1 - sst(110, 340, b), ang = cut.ang, ca = Math.cos(ang), sa = Math.sin(ang), sd = cut.order * 0.31, n = 14;
  if (p < 0.1) return;
  e.on(c);
  e.start();
  let tx = c.x, ty = c.y;
  for (let j = 0; j <= n; j++) {
    const v = j / n, vv = v * p, s = (vv - 0.5) * len, bw = bow * len * (1 - 4 * (vv - 0.5) * (vv - 0.5));
    // going in: thin at the leading tip, the cut opening behind it. Through: an even blade that swells once as it lands.
    const shape = p < 1 ? v ** 1.6 * (0.35 + 0.65 * v) : Math.sin(PI * (0.02 + 0.96 * v)) ** 0.8 * (1 + 0.35 * bump(b, 0, 110));
    tx = c.x + ca * s - sa * bw; ty = c.y + sa * s + ca * bw;
    e.pt(tx, ty, w * shape * (0.55 + 0.45 * f) + 0.4, v);
  }
  if (glowOnly) { soft(e, 2.6, 0.55, 0.8 * f * LOOK.soft, sd, t); return; }
  if (p < 1) { glow(e, tx, ty, w * 1.2, 0.85, 0.7, 0.8); glow(e, tx, ty, w * 0.45, 1, 0.9, 0.5); }
  e.thread(0.7, 0.95 * f, sd);
  e.thread(1, f, sd + 0.3, 0.36);
  if (b >= 0 && b < 260 && !lite) {
    const out = 1 - sst(220, 260, b);
    // thin red sparks thrown off, mostly along the cut and past the rim
    for (let z = 0; z < LOOK.sparks; z++) {
      const L = 240 + 220 * R(z, sd * 7 + 11), q = (b - 30 * R(z, sd * 7 + 12)) / L;
      if (q <= 0 || q >= 1) continue;
      const a = ang + (R(z, sd * 7 + 13) < 0.72 ? 0 : PI) + (R(z, sd * 7 + 14) - 0.5) * 1.1, r = 40 + 70 * R(z, sd * 7 + 15) + (150 + 190 * R(z, sd * 7 + 16)) * eOut(q);
      const sl = (30 + 36 * R(z, sd * 7 + 17)) * (1 - q * 0.7), ax = Math.cos(a), ay = Math.sin(a), x = c.x + ax * r, y = c.y + ay * r * 1.05 + q * q * 14;
      e.start();
      e.pt(x - ax * sl, y - ay * sl, 0.4, 0); e.pt(x - ax * sl * 0.4, y - ay * sl * 0.4, 4.6 * (1 - q) + 0.6, 0.5); e.pt(x, y, 0.5, 1);
      e.thread(0.9, (1 - q) * sst(0, 0.12, q) * out, z * 0.21);
    }
    // a few small motes that drift out and slow
    for (let z = 0; z < LOOK.drift; z++) {
      const L = 380 + 260 * R(z, sd * 5 + 21), q = (b - 50 * R(z, sd * 5 + 22)) / L;
      if (q <= 0 || q >= 1) continue;
      const a = R(z, sd * 5 + 23) * TAU, r = RX * 0.9 + (60 + 110 * R(z, sd * 5 + 24)) * eOut(q), s = (1.8 + 2 * R(z, sd * 5 + 25)) * (1 - q * 0.5);
      const x = c.x + Math.cos(a) * r, y = c.y + Math.sin(a) * r * 1.1 - q * 10;
      glow(e, x, y, s * 3.4, 0.55, 0.5 * (1 - q) * out, 1); glow(e, x, y, s * 1.3, 0.95, sst(1, 0.5, q) * out, 0.5);
    }
  }
  // the burst of soft red light as it lands
  if (b >= 0 && b < 200) glow(e, c.x, c.y, 90 * (1 + b / 160), 0.7, LOOK.hit * Math.exp(-b * 0.02), 0.8);
  // light riding the cut itself, let go as it fades
  if (lite) return;
  for (let z = 0; z < LOOK.motes; z++) {
    const g = 1 - b / (180 + 80 * R(z, sd * 9 + 3));
    if (g <= 0) continue;
    const s = (R(z, sd * 9 + 5) - 0.5) * len * 0.7, d = (R(z, sd * 9 + 7) - 0.5) * 2, x = c.x + ca * s - sa * d * b * 0.12, y = c.y + sa * s + ca * d * b * 0.12;
    glow(e, x, y, 7 * g, 0.6, 0.5 * g, 1); glow(e, x, y, 2.4 * g, 0.95, g, 0.5);
  }
}

/** What lies on the table at `t`: the source lighting up, and under each struck card a red rim and two faint, thin rings. */
export function drawUnder(e: Pen, t: number, X: RakeScene): void {
  const S = X.from, on = sst(0, RAKE.go - 20, t) * (1 - sst(RAKE.go + 60, RAKE.go + 320, t));
  if (on > 0.004) {
    if (X.point) { e.buf.free(); glow(e, S.x, S.y, X.badge ? 90 : 64, 0.6, (X.badge ? 0.55 : 0.5) * on, 0.8); }
    else { e.on(S); halo(e, S, 1.3, 0.5, 0.5 * on); }
  }
  for (const { node: c, cut } of X.struck) {
    const b = t - cut.hit;
    if (b < 0 || b >= 420) continue;
    e.on(c);
    halo(e, c, lerp(1.0, 1.14, eOut(clamp(b / 260))), 0.5, LOOK.rim * Math.exp(-b * 0.009));
    pulse(e, b, c, 1.32, 320, 0.24, { w: 0.022, heat: 0.55 });
    pulse(e, b - 70, c, 1.18, 280, 0.13, { w: 0.017, heat: 0.62 });
  }
  // the soft red glow of every streak and cut lies on the table, under the cards (the sketch's soft layer), so no art is washed pink
  for (const k of X.struck) { streak(e, t, S, k, true); blade(e, t, k, X.lite, true); }
}

/** What crosses the cards at `t`: every streak and every cut. */
export function drawOver(e: Pen, t: number, X: RakeScene): void {
  for (const s of X.struck) { streak(e, t, X.from, s, false); blade(e, t, s, X.lite, false); }
}
