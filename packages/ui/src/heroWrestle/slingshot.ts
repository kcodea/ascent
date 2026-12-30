/**
 * TOP ROPE, "SLINGSHOT" (2026-12-30): the hero whips the enemy across the table into a glowing rope; it bends, flings them back,
 * and a clothesline is waiting. The bigger the hit, the further they are thrown and the more ropes there are.
 *
 * Ported from the concept the owner picked (concept L). Its places were fixed points on the concept page; here they follow the two
 * seats, so it plays on any screen and mirrors exactly when the foe strikes. Pure function of time: `draw(list, t)`.
 */
import type { PaintTiming } from '../heroAttack/paint/paintConfig';
import type { PaintSound } from '../heroAttack/paint/paintedAttack';
import { K, type PaintList, type StripPoint } from '../heroAttack/paint/paintList';
import { TAU, bump, clamp, in3, io, lerp, mixP, out3, sst, type Vec } from '../heroAttack/paint/paintMath';
import { WARM, portrait, puff, ring, sparks, type TierBase, type World } from '../heroAttack/paint/paintPieces';

/** Grabbed, let go, into the rope, off the rope, the clothesline. */
const GRAB = 330, THROW = 620, ROPE = 1120, SPRING = 1480, HIT = 1860;

/** `far`: how much of the table they cross. `rope`: its length, `ropes` how many, `up` how high they fly off the clothesline. */
export interface SlingTier extends PaintTiming { far: number; rope: number; ropes: number; up: number }
/** How long it runs on after the blow. */
export const SLING_AFTER = 1540;
export const SLING_TIERS: readonly [SlingTier, SlingTier, SlingTier, SlingTier] = [
  { hit: HIT, ts: 0.54, far: 0.34, rope: 0.36, ropes: 1, up: 0.5 }, { hit: HIT, ts: 0.68, far: 0.55, rope: 0.55, ropes: 2, up: 0.8 },
  { hit: HIT, ts: 0.85, far: 0.8, rope: 0.8, ropes: 3, up: 1 }, { hit: HIT, ts: 1, far: 1, rope: 1, ropes: 3, up: 1.5 },
];

export const slingSounds = (): PaintSound[] => [
  [60, 'fx/whoosh-03', 0.7, 1.2], [GRAB, 'fx/wrestle-slap', 1], [600, 'fx/flurry-whoosh', 0.9, 1, undefined, 2], [1130, 'fx/wrestle-rope', 1.4, 0.7], [SPRING, 'fx/flurry-whoosh', 1, 1.15],
  [HIT, 'fx/wrestle-chop', 1], [HIT, 'fx/wrestle-bigslam', 1.1, 0.9, undefined, 3], [HIT, 'fx/combo-heavy', 0.8, 1, undefined, 2], [HIT + 90, 'fx/wrestle-cheer', 0.45, 1, undefined, 4], [2820, 'fx/duos-land', 1],
];

/** The places: where the rope catches them, where the clothesline meets them. `v` is 1 when the struck hero sits above. */
function places(d: World, q: SlingTier): { rope: Vec; meet: Vec; v: 1 | -1 } {
  const v = d.y <= 0 ? 1 : -1, far = { x: lerp(d.A.x, d.B.x, 0.16), y: lerp(d.A.y, d.B.y, 0.54) };
  const rope = { x: lerp(d.B.x, far.x, q.far), y: lerp(d.B.y + 66 * v, far.y, q.far) };
  return { rope, meet: { x: lerp(rope.x, d.B.x, 0.52), y: lerp(rope.y, d.B.y, 0.52) + 20 * v }, v };
}
export const slingBlow = (d: World, q: SlingTier & TierBase): Vec => places(d, q).meet;

export function drawSlingshot(e: PaintList, t: number, d: World, q: SlingTier & TierBase): void {
  const b = t - HIT, { rope, meet, v: up } = places(d, q), m = d.m;

  // The striker: over to the enemy, a grab and a throw, then round to wait with an arm out.
  const grab = { x: d.B.x - d.x * 215, y: d.B.y - d.y * 215 }, thrown = { x: d.B.x - 60 * m, y: d.B.y + 220 * up }, post = { x: meet.x + m * 70, y: meet.y + 150 * up };
  let p: Vec, s = 1, h = 0, rot = 0, sq = 0;
  if (t < GRAB) { const u = io(t / GRAB), z = Math.sin(Math.PI * u); p = mixP(d.A, grab, u); s = 1 + 0.25 * z; h = 60 * z; }
  else if (t < THROW) { const u = io((t - GRAB) / (THROW - GRAB)); p = mixP(grab, thrown, u); rot = -1.1 * u * m; }
  else if (b < 0) {
    const u = io((t - THROW) / 560), w = bump(t, 1300, 1640, 1660, HIT), c = in3((t - 1660) / (HIT - 1660));
    p = mixP(thrown, post, u); p.x += m * (w * 90 - c * 40); p.y -= c * 110 * up;
    rot = (-1.1 + 1.1 * u) * m; s = 1 + 0.12 * (w + c); h = 20 * w;
  } else {
    const r = clamp((b - 260) / 640), z = Math.sin(Math.PI * r), v = io(r), kick = Math.exp(-b * 0.01) * 24;
    p = mixP({ x: post.x + m * (50 - kick * 3), y: post.y - 110 * up }, d.A, v);
    s = 1.12 - 0.12 * v + 0.4 * z; h = 120 * z; sq = 0.16 * Math.exp(-b * 0.012) * Math.cos(b * 0.03);
  }

  // The enemy: rocked, thrown spinning, caught by the rope, flung back, and knocked home.
  const out = (u: number): Vec => { const g = mixP(d.B, rope, u * 0.55 + u * u * 0.45); g.y -= 70 * Math.sin(Math.PI * u); return g; };
  const home = (u: number): Vec => mixP(rope, meet, u * 0.75 + u * u * 0.25);
  let f: Vec, fs = 1, fh = 0, fr = 0, fq = 0, flash = 0, bow = 0;
  if (t < GRAB) f = { x: d.B.x, y: d.B.y };
  else if (t < THROW) { const u = (t - GRAB) / (THROW - GRAB); f = { x: d.B.x + Math.sin(u * 9) * 7, y: d.B.y }; fr = io(u) * 0.5 * m; flash = 0.4 * Math.exp(-(t - GRAB) * 0.02); }
  else if (t < ROPE) { const u = (t - THROW) / (ROPE - THROW), z = Math.sin(Math.PI * u); f = out(u); fs = 1 + 0.35 * z; fh = 90 * z; fr = (0.5 - u * TAU) * m; }
  else if (t < SPRING) { bow = 150 * q.k * Math.sin((Math.PI * (t - ROPE)) / (SPRING - ROPE)); f = { x: rope.x - m * bow, y: rope.y }; fq = (bow / 150) * 0.22; fr = 0.5 * m; }
  else if (b < 0) { const u = (t - SPRING) / (HIT - SPRING); f = home(u); fr = (0.5 + u * 1.2) * m; fs = 1 + 0.1 * u; fh = 20 * u; }
  else {
    const r = clamp(b / 880), z = Math.sin(Math.PI * r) * q.up;
    f = mixP(meet, d.B, out3(r) * 0.3 + io(r) * 0.7); f.y -= 90 * z;
    fs = 1 + 0.1 * (1 - r) + 0.75 * z; fh = 190 * z; fr = (1.7 + (TAU * 2 - 1.7) * out3(r)) * m; fq = 0.2 * Math.exp(-b * 0.012) * Math.cos(b * 0.03); flash = 0.85 * Math.exp(-b * 0.014);
  }
  if (t >= SPRING) bow = -26 * q.k * Math.exp(-(t - SPRING) * 0.006) * Math.sin((t - SPRING) * 0.04);

  // The rope: light, tied off at two bright stars.
  const on = sst(520, 760, t) * (1 - sst(HIT + 100, HIT + 500, t));
  if (on > 0) {
    e.use('gold');
    const half = 330 * q.rope * on, N = 26;
    for (let k = 0; k < q.ropes; k++) {
      const x = rope.x - m * 62 + (k - (q.ropes - 1) / 2) * 17, pts: StripPoint[] = [];
      for (let i = 0; i <= N; i++) { const u = i / N, z = 1 - Math.abs(u * 2 - 1); pts.push([x - m * Math.max(-40, bow) * Math.pow(sst(0, 1, z), 0.9), rope.y + lerp(-half, half, u), 7, 0.75, on, 0]); }
      e.strip(pts.map((g) => [g[0], g[1], 20, 0.55, 0.35 * on, 0] as const), k, 1, 0, 1);
      e.strip(pts, k + 4, 0.3, 0, 0);
    }
    for (const y of [rope.y - half, rope.y + half]) e.q(K.STAR, rope.x - m * 62, y, 56, 56, 0, 0.95, on * 0.9, 1, 3);
  }

  // A soft streak behind them while they fly.
  const flying = t > THROW && t < ROPE ? THROW : t > SPRING && b < 0 ? SPRING : -1;
  if (flying > 0) {
    const pts: StripPoint[] = [];
    for (let i = 0; i <= 10; i++) { const tt = t - 150 + 15 * i; if (tt < flying) continue; const g = flying === THROW ? out((tt - THROW) / (ROPE - THROW)) : home((tt - SPRING) / (HIT - SPRING)); pts.push([g.x, g.y, 7 * i, 0.6, 0.035 * i, 0.2]); }
    e.use('white');
    if (pts.length > 2) e.strip(pts, 9, 1.4, 0, 1);
  }

  portrait(e, d, 'foe', f, { s: fs, h: fh, rot: fr, sq: fq, sa: 0, flash, tc: WARM });
  portrait(e, d, 'me', p, { s, h, rot, sq, sa: 0 });

  const g = t - GRAB;
  e.use('gold');
  if (g >= 0 && g < 120) e.q(K.STAR, d.B.x - d.x * 100, d.B.y - d.y * 100, 170, 170, 0.3, 1, (1 - g / 120) * 0.9, 1, 2);
  puff(e, t - ROPE, rope.x, rope.y, 8, { sp: 0.5, size: 44, life: 500, al: 0.4 });
  if (b < 0) return;
  if (b < 150) e.q(K.STAR, meet.x, meet.y, 360 * q.k, 360 * q.k, 0.4, 1, (1 - b / 150) * 0.62, 1, 5);
  ring(e, b, meet.x, meet.y, 440 * q.k, 520, { al: 0.8 });
  sparks(e, b, meet.x, meet.y, Math.round(36 * q.k), { sp: 1.8 * q.k, sd: 51, life: 520 });
  puff(e, b, meet.x, meet.y, Math.round(14 * q.k), { sp: 0.9 * q.k, size: 74 * q.k, life: 700, al: 0.5 });
  puff(e, b - 880, d.B.x, d.B.y, 10, { sp: 0.7, size: 50, life: 560, al: 0.55 });
}
