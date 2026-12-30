/**
 * BANANA CANNON, "FULL AUTO, JAMMED IN" (2026-12-30): Oona's painted cannon swings out in front of the hero and fires a burst
 * into the enemy's face; the last, biggest banana sticks there; the hero charges in and hammers it deeper until it bursts. The
 * bigger the hit, the more shots and the more slams (one, two, three, four).
 *
 * Ported as it was from the concept the owner picked (concept E). Pure function of time: `draw(list, t)`.
 */
import type { PaintSound } from '../heroAttack/paint/paintedAttack';
import type { PaintTiming } from '../heroAttack/paint/paintConfig';
import { K, type PaintList, type Rgb } from '../heroAttack/paint/paintList';
import { R, TAU, back, bump, clamp, in2, io, lerp, mixP, out3, sst, type Vec } from '../heroAttack/paint/paintMath';
import { WARM, arc, cling, crown, facing, gather, hurt, onPicture, portrait, puff, ring, shadow, sparks, trail, type TierBase, type World } from '../heroAttack/paint/paintPieces';

const AMBER: Rgb = [1, 0.72, 0.2];

export interface BananaTier extends PaintTiming {
  /** When each ordinary shot leaves; when the big one does; when it sticks; when each slam lands (the last is the hit). */
  shots: readonly number[]; giant: number; stick: number; slams: readonly number[];
  /** The stuck banana's length, the burst's size, the cannon's width. */
  length: number; burst: number; cannon: number;
}
/** How long it runs on after the blow. */
export const BANANA_AFTER = 1220;
export const BANANA_TIERS: readonly [BananaTier, BananaTier, BananaTier, BananaTier] = [
  { shots: [], giant: 300, stick: 540, slams: [900], hit: 900, length: 200, burst: 200, cannon: 290 },
  { shots: [330, 450], giant: 620, stick: 870, slams: [1180, 1480], hit: 1480, length: 260, burst: 220, cannon: 340 },
  { shots: [420, 545, 660, 765, 860], giant: 1090, stick: 1350, slams: [1660, 1920, 2330], hit: 2330, length: 330, burst: 270, cannon: 390 },
  { shots: [460, 590, 710, 820, 920, 1010, 1092, 1166, 1234, 1296], giant: 1560, stick: 1830, slams: [2140, 2380, 2600, 3080], hit: 3080, length: 410, burst: 350, cannon: 430 },
];
/** How long an ordinary shot is in the air. */
const FLIGHT = 270;

export function bananaSounds(q: BananaTier & TierBase): PaintSound[] {
  const i = q.n - 1, last = q.slams.length - 1, many = last > 0;
  return [
    [0, 'fx/taunt-whoosh', 0.8],
    ...q.shots.map((t, j): PaintSound => [t, 'fx/oona-launch', 0.36, 1 + j * 0.035, 0.45]),
    ...q.shots.map((t, j): PaintSound => [t + FLIGHT, 'fx/oona-splat', 0.4, 1 + j * 0.03]),
    [q.giant - 250, 'fx/combo-charge', 0.35, 1.5, 0.3, 3],
    [q.giant, 'fx/oona-launch', 0.8, [1.05, 0.95, 0.82, 0.7][i]],
    [q.giant, 'fx/fireworks-thump', 0.7, 1, undefined, 3],
    [q.stick, 'smack2', 0.7, 0.8], [q.stick, 'fx/oona-splat', 0.55, 0.85],
    [q.slams[0]! - 300, 'fx/whoosh-03', 0.5, 1.2],
    ...q.slams.slice(0, last).flatMap((t, j): PaintSound[] => [
      [t, 'smack2', 0.75 + 0.12 * j, 1 - 0.06 * j], [t, 'fx/wrestle-thud', 0.8 + 0.1 * j, 1 - 0.05 * j],
      [t + 15, 'fx/ink-splat', 0.7, 0.8 - 0.06 * j], [t, 'fx/heavy-rock-impact', 0.22 + 0.06 * j, 1.25 - 0.06 * j, 0.5, 3],
    ]),
    [q.hit - 330, 'fx/combo-charge', 0.45, 1.15, 0.33, 3],
    [q.hit, 'smack2', 1, 0.75], [q.hit, 'fx/heavy-rock-impact', many ? 0.7 : 0.35, 1, 1.2],
    [q.hit, 'fx/oona-splat', 0.95, [1, 0.88, 0.75, 0.62][i]],
    [q.hit + 20, 'fx/oona-powerup', 1, 0.9, undefined, 4],
  ];
}

function banana(e: PaintList, x: number, y: number, w: number, rot: number, h: number, al = 1): void {
  if (h > 0) shadow(e, 'banana', x, y, w, h, { rot });
  e.im('banana', x, y, w, { rot, al });
}

/** The painted cannon points up and to the right by this much. */
const CANNON_ANGLE = -0.342;
/** Draws the cannon; gives back where its mouth is. `full`: a banana still shows in it. */
function cannon(e: PaintList, x: number, y: number, w: number, a: number, o: { sq: number; flash: number; full: number; al: number }): Vec {
  const f = facing(a, CANNON_ANGLE), q = { ...f, sq: o.sq, sa: a, flash: o.flash, tc: AMBER, al: o.al };
  shadow(e, 'cannon', x, y, w, 26, f);
  if (o.full < 1) e.im('cannonFired', x, y, w, q);
  if (o.full > 0) e.im('cannon', x, y, w, { ...q, al: o.full * o.al });
  const m = onPicture(f, 125 / 570, -9 / 570, w);
  return { x: x + m.x, y: y + m.y };
}

function muzzle(e: PaintList, b: number, at: Vec, a: number, k: number, sd: number): void {
  if (b < 0 || b > 420) return;
  e.use('juice');
  const u = b / 150, cx = Math.cos(a), cy = Math.sin(a), size = 120 * k * (0.6 + 0.6 * u);
  if (u < 1) {
    e.q(K.STAR, at.x + cx * 30 * k, at.y + cy * 30 * k, size, size, sd, 1, (1 - u) * 0.95, 1, sd);
    e.q(K.GLOW, at.x + cx * 70 * k, at.y + cy * 70 * k, 150 * k, 60 * k, a, 0.95, (1 - u) * 0.8, 1, sd);
  }
  sparks(e, b, at.x, at.y, Math.round(9 * k), { dir: a, spread: 0.9, sp: 1.5 * k, sd: sd + 20, life: 300, size: 0.9 });
  puff(e, b, at.x, at.y, Math.round(3 * k) + 1, { dir: a, spread: 1.1, sp: 0.55 * k, size: 26 * k, life: 420, al: 0.5, sd: sd + 3, pal: 'white', heat: 0.8 });
}

/** The banana coming apart in painted chunks. */
function chunks(e: PaintList, b: number, p: Vec, w: number, rot: number, n: number, k: number, sd: number): void {
  if (b < 0 || b > 820) return;
  const u = b / 820;
  for (let i = 0; i < n; i++) {
    const c = (i + 0.5) / n - 0.5, a = rot + (c < 0 ? Math.PI : 0) + (R(i, sd) - 0.5) * 1.3, D = (1 - Math.exp(-b * 0.0042)) * (170 + 150 * R(i, sd + 1)) * k;
    const up = Math.sin(Math.PI * Math.min(1, u * 1.1)) * (90 + 90 * R(i, sd + 2)), turn = rot + (R(i, sd + 3) - 0.5) * 0.018 * b;
    const x = p.x + c * w * (Math.cos(rot) - Math.cos(turn)) + Math.cos(a) * D, y = p.y + c * w * (Math.sin(rot) - Math.sin(turn)) + Math.sin(a) * D;
    e.im('banana', x, y, w * (1 + up / 330), { x0: Math.max(0.07, i / n), x1: Math.min(0.93, (i + 1) / n), rot: turn, al: 1 - sst(0.72, 1, u) });
  }
}

/** The burst: chunks inside a crown of golden juice, and on the biggest hits it rains bananas afterwards. */
function burst(e: PaintList, b: number, p: Vec, d: World, q: BananaTier & TierBase): void {
  if (b < 0) return;
  const { x, y } = p, k = q.k * 1.06, T = q.n;
  e.use('gold');
  if (b < 220) {
    const s = (300 + 130 * T) * k * 0.8;
    e.q(K.STAR, x, y, s, s, 0.4 + b * 0.0012, 0.95, (1 - b / 220) * 0.75, 1, 7);
    e.q(K.GLOW, x, y, 300 * k, 300 * k, 0, 0.8, (1 - b / 220) * 0.7, 1);
  }
  ring(e, b, x, y, (330 + 60 * T) * k, 520, { w: 0.1, heat: 0.85, al: 0.85 });
  if (T > 2) ring(e, b - 90, x, y, (400 + 70 * T) * k, 560, { w: 0.06, heat: 0.6, al: 0.6 });
  chunks(e, b, p, q.burst * 0.95, d.a, T + 1, k, 61);
  crown(e, b, x, y, (150 + 48 * T) * k * 1.05, { sd: 3 + T, n: 9 + T * 3, dur: 560 + T * 90, dir: d.a });
  if (T > 3) crown(e, b - 110, x, y, 400 * k, { sd: 23, n: 16, dur: 640, open: true });
  cling(e, b, x, y, 118, { life: 360 + T * 50, n: 4 + T, k: 0.7 });
  e.pour('juice', 1, b);
  e.use('juice');
  sparks(e, b, x, y, 10 + T * 9, { sp: 1 + 0.2 * T, sd: 91, life: 420 + T * 50, size: 0.9 + 0.1 * T });
  const n = [0, 3, 7, 13][T - 1]!;
  for (let i = 0; i < n; i++) {
    const a = R(i, 81) * TAU, D = ((1 - Math.exp(-b * 0.0032)) / 0.0032) * (0.5 + R(i, 82) * 0.75) * k, l = 640 + R(i, 83) * 330;
    if (b >= l) continue;
    const u = b / l, h = (90 + 70 * R(i, 86)) * Math.sin(Math.PI * Math.min(1, u * 1.12));
    banana(e, x + Math.cos(a) * D, y + Math.sin(a) * D - h * 0.3, (70 + R(i, 84) * 34) * (1 + h / 150), R(i, 85) * 6 + b * 0.012 * (i % 2 ? 1 : -1), h, 1 - sst(0.84, 1, u));
  }
}

/** The banana standing out of the face, pointing at `a`: what is past the entry point (`depth` of its length) is not drawn. */
function stake(e: PaintList, p: Vec, a: number, L: number, depth: number, o: { fat?: number; flash?: number; sq?: number; h: number }): void {
  const c = L / 2 - depth * L, x = p.x - Math.cos(a) * c, y = p.y - Math.sin(a) * c, q = { rot: a, x1: 1 - depth, sy: (Math.cos(a) < 0 ? -1 : 1) * (o.fat ?? 1) };
  e.im('stake', x + o.h * 0.3, y + o.h * 0.62, L, { ...q, mul: [0, 0, 0], al: 0.34 / (1 + o.h * 0.012), blur: 2.6 });
  e.im('stake', x, y, L, { ...q, flash: o.flash ?? 0, tc: WARM, sq: o.sq, sa: a });
}

export function drawBanana(e: PaintList, t: number, d: World, q: BananaTier & TierBase): void {
  const { shots: T, giant: G, stick: KT, slams: Z, length: L } = q, N = Z.length, S = q.cannon / 430, b = t - q.hit;
  // The cannon: it swings up in front of the hero, kicks on every shot, and tucks away once the big one has left.
  const inn = back(t / (q.n < 3 ? 260 : 380), 1.5), gone = io((t - G - 190) / 300);
  let rec = 0;
  for (const z of T) if (t >= z) rec += Math.exp(-(t - z) * 0.02) * 20 * S;
  if (t >= G) rec += 70 * q.k * Math.exp(-(t - G) * 0.006) * Math.cos((t - G) * 0.012);
  const load = bump(t, G - 260, G - 30, G - 15, G + 5) * (q.n > 2 ? 1 : 0.4), pu = inn * (1 - gone), reach = 142 + 63 * S;
  const cx = d.A.x + d.x * (reach * pu - rec - load * 24), cy = d.A.y + d.y * (reach * pu - rec - load * 24), ca = d.a - (1 - inn) * 1.5 * d.m + gone * 1.2 * d.m;

  // How deep the banana is: a jump on every slam.
  const nx0 = Z.findIndex((z) => t < z), nx = nx0 < 0 ? N - 1 : nx0;
  const depthAt = (i: number): number => (i < 0 ? 0.14 : lerp(0.3, 0.78, N === 1 ? 1 : i / (N - 1)));
  let depth = depthAt(-1);
  Z.forEach((z, i) => { if (t >= z) depth = lerp(depth, depthAt(i), out3((t - z) / 70)); });

  // The enemy: a nudge per banana, a heavier shove per slam.
  const F = hurt(d, t, [...T.map((z) => z + FLIGHT), KT], q.hit, 1.35 * q.k);
  for (let i = 0; i < N - 1; i++) {
    const c = t - Z[i]!;
    if (c < 0) continue;
    const v = Math.exp(-c * 0.0085) * Math.cos(c * 0.022), m = (20 + 9 * i) * Math.sqrt(q.k);
    F.x += d.x * m * v; F.y += d.y * m * v; F.sq += (0.07 + 0.025 * i) * v; F.flash = Math.max(F.flash, 0.35 * Math.exp(-c * 0.02));
  }
  portrait(e, d, 'foe', d.B, F);
  const face = { x: d.B.x + F.x, y: d.B.y + F.y }, entry = { x: face.x - d.x * 26, y: face.y - d.y * 26 };

  // Ordinary shots, and the small splash each one makes.
  const spread = (i: number, at: Vec): Vec => ({ x: at.x + (R(i, 3) - 0.5) * 110, y: at.y + (R(i, 4) - 0.5) * 110 });
  T.forEach((z, i) => { const p = spread(i, face), c = t - z - FLIGHT; crown(e, c, p.x, p.y, 105, { sd: i * 3 + 5, n: 8, drops: 9, dur: 430 }); cling(e, c, p.x, p.y, 46, { life: 380, n: 4, sd: i + 40, k: 1.3 }); });
  e.pour('juice', 1, t);
  const mouth = { x: d.A.x + d.x * (reach + 145 * S), y: d.A.y + d.y * (reach + 145 * S) };
  T.forEach((z, i) => {
    const c = t - z, u = c / FLIGHT;
    if (u < 0 || u >= 1) return;
    const to = spread(i, d.B), h = (R(i, 9) - 0.35) * 170, at = (v: number): Vec => arc(d, mouth, to, v, h), p = at(u);
    trail(e, (v) => at(Math.max(0, u - 0.3 + 0.3 * v)), 12, 17, 0.8, 0.85, i);
    banana(e, p.x, p.y, 128 * (1 + 0.18 * Math.sin(Math.PI * u)), c * -0.028 * d.m + i, 26);
  });

  // The big one: it tumbles over and comes down point first.
  if (t >= G && t < KT) {
    const u = (t - G) / (KT - G), v = u * 0.65 + u * u * 0.35, cc = L * 0.36 + 26, to = { x: d.B.x - d.x * cc, y: d.B.y - d.y * cc }, at = (z: number): Vec => arc(d, mouth, to, z, 64 * q.k), p = at(v);
    const s = Math.sin(Math.PI * u), a = d.a - TAU * (q.n > 1 ? 1 : 0) * d.m * (1 - out3(u * 1.05)), l = L * lerp(0.62, 1, sst(0, 0.4, u)) * (1 + 0.22 * s), dq = 0.14 * sst(0.82, 1, u);
    trail(e, (z) => at(Math.max(0, v - 0.4 + 0.38 * z)), 16, q.burst * 0.19, 0.9, 1, 44);
    stake(e, { x: p.x + Math.cos(a) * l * (0.5 - dq), y: p.y + Math.sin(a) * l * (0.5 - dq) }, a, l, dq, { h: 70 * s + 16 });
  }

  // Stuck: it quivers, then sits flatter and shorter with every slam, juice squeezed out around it and running off the face.
  const landed = Z.filter((z) => z <= t).length, since = landed ? t - Z[landed - 1]! : 1e9;
  if (t >= KT && b < 0) {
    const c = t - KT, kick = landed ? 0.2 * Math.exp(-since * 0.016) * Math.cos(since * 0.03) : 0;
    const a = d.a + 0.16 * Math.exp(-c * 0.009) * Math.sin(c * 0.045) + (landed ? 0.05 * Math.exp(-since * 0.012) * Math.sin(since * 0.05) : 0);
    stake(e, entry, a, L, depth, { fat: 1 + 0.11 * landed + kick * 0.6, sq: kick, flash: landed ? 0.22 * Math.exp(-since * 0.03) : 0.2 * Math.exp(-c * 0.03), h: 12 });
    const g = back(c / 130, 1.6), wide = L * 0.17 * (1 + 0.13 * landed) * (depth < 0.25 ? 0.72 : 1);
    for (let i = 0; i < 13; i++) {
      const v = (i / 12 - 0.5) * 2, j = R(i, 71) - 0.5, f = 8 + j * 16 - v * v * 12;
      e.blob(entry.x - d.y * v * wide + d.x * f, entry.y + d.x * v * wide + d.y * f, (9 + 9 * R(i, 72) + 3.2 * landed) * g * (q.k * 0.5 + 0.5));
    }
    crown(e, c, entry.x, entry.y, (120 + 50 * q.n) * q.k, { sd: 7, n: 11 + q.n * 2, dur: 430, dir: d.a + Math.PI, open: true, th: 0.45 });
    for (let i = 0; i < N - 1; i++) {
      const s = t - Z[i]!;
      if (s < 0) continue;
      crown(e, s, entry.x, entry.y, (185 + 45 * i) * (q.k * 0.6 + 0.4), { sd: 31 + i * 4, n: 15 + 3 * i, dur: 460, open: true, th: 0, drops: 34 + 8 * i });
      for (let j = 0; j < 3; j++) {
        const an = d.a + (R(i * 5 + j, 73) - 0.5) * 3.6, D = (50 + 64 * R(i * 5 + j, 75)) * (1 - Math.exp(-s * 0.0035)), r = (8 + 6 * R(i * 5 + j, 74)) * sst(0, 90, s);
        for (let m = 0; m < 7; m++) {
          const v = 1 - m / 7, wave = Math.sin(v * 4 + j * 2 + i) * 9 * v;
          e.blob(entry.x + Math.cos(an) * D * v - Math.sin(an) * wave, entry.y + Math.sin(an) * D * v + Math.cos(an) * wave, r * (m ? 0.62 : 1.15));
        }
      }
    }
    e.pour('juice', 1, t);
  }

  // The hero: charge in, slam, spring back, slam again; the last one winds up from far off.
  const contact = (dd: number): Vec => { const c = 26 + (1 - dd) * L + d.A.r * 0.52; return { x: d.B.x - d.x * c, y: d.B.y - d.y * c }; };
  const go = Z[0]! - Math.min(330, Z[0]! - KT + 40);
  let P: Vec = { x: d.A.x, y: d.A.y }, s = 1, h = 0, sq = 0, rot = 0, sa = d.a;
  if (t < go) {
    P = { x: d.A.x - d.x * rec * 0.35, y: d.A.y - d.y * rec * 0.35 }; s = 1 + load * 0.03;
  } else if (b < 0) {
    const first = nx === 0, z0 = first ? go : Z[nx - 1]!, span = Z[nx]! - z0, u = (t - z0) / span, fin = nx === N - 1 && N > 1;
    const away = first ? 150 : fin ? [0, 150, 240, 330][q.n - 1]! : 120 + 22 * nx, to = contact(depthAt(nx - 1)), wound = { x: to.x - d.x * away, y: to.y - d.y * away };
    const turn = 1 - Math.min(0.42, 95 / span), lift = (fin ? 0.42 : 0.2) * (0.6 + 0.4 * q.k), lean = -0.16 * d.m * (fin ? 1.5 : 1);
    if (u < turn) {
      const hold = first ? 0 : 75 / span, v = clamp((u - hold) / (turn - hold)), from = first ? d.A : contact(lerp(depthAt(nx - 2), depthAt(nx - 1), out3((t - z0) / 70)));
      P = mixP(from, wound, first ? io(v) : out3(v * (fin ? 1.5 : 1.15)));
      s = 1 + lift * (first ? Math.sin(Math.PI * 0.5 * v) : sst(0, 0.75, v)); rot = lean * sst(0.2, 1, v);
      if (fin) { const tr = sst(0.55, 1, v) * 3; P.x += Math.sin(t * 0.13) * tr; P.y += Math.cos(t * 0.15) * tr; }
      if (!first) sq = 0.15 * Math.exp(-(t - z0) * 0.016) * Math.cos((t - z0) * 0.03);
    } else {
      const v = in2((u - turn) / (1 - turn)), from = { x: wound.x - d.x * 40, y: wound.y - d.y * 40 };
      P = mixP(wound, to, v); s = 1 + lift * (1 - v); rot = lean * (1 - v); sq = -0.05 * Math.sin(Math.PI * v);
      const tip = P;
      trail(e, (z) => mixP(from, tip, z), 12, 70 * (fin ? 1.3 : 0.9), 0.7, 0.55 * v, 51);
    }
    h = (150 * (s - 1)) / 0.42;
  } else {
    const u = clamp((b - 150) / 760), z = Math.sin(Math.PI * u), kick = Math.exp(-b * 0.012) * 30 * (1 - u), l = b - 910;
    P = mixP(contact(depthAt(N - 1)), d.A, io(u)); P.x += d.x * kick; P.y += d.y * kick - 80 * z;
    s = 1 + 0.45 * z; h = 150 * z; rot = -u * TAU * d.m;
    sq = b < 150 ? 0.2 * Math.exp(-b * 0.016) * Math.cos(b * 0.03) : l > 0 ? 0.09 * Math.exp(-l * 0.01) * Math.cos(l * 0.025) * (1 - sst(300, 460, l)) : 0;
    if (b >= 150) sa = Math.PI / 2;
    puff(e, l, d.A.x, d.A.y + 20, 8, { sp: 0.6, size: 44, life: 480, al: 0.5 });
  }

  let tip: Vec | null = null;
  portrait(e, d, 'me', P, { s, h, rot, sq, sa });
  // After the portrait, so the whole cannon stands in front of the hero (owner 2026-12-30).
  if (pu > 0.01) tip = cannon(e, cx, cy, q.cannon * lerp(0.25, 1, pu), ca, { sq: rec * 0.0022 - load * 0.1, flash: load * 0.1, full: t < G ? 1 : clamp(1 - (t - G) / 60), al: sst(0, 0.12, pu) });
  if (tip) {
    const at = tip;
    e.use('juice');
    if (load > 0.5) gather(e, at.x, at.y, 26, 150, 20, t * 0.0032, load);
    T.forEach((z, i) => muzzle(e, t - z, at, d.a, 0.62 * S, i));
    muzzle(e, t - G, at, d.a, [0.7, 0.8, 1.3, 1.9][q.n - 1]!, 31);
  }

  // Each blow: a hard spark burst where the hero meets the banana.
  for (let i = 0; i < N - 1; i++) {
    const c = t - Z[i]!;
    if (c < 0 || c > 600) continue;
    const back2 = (1 - depthAt(i)) * L, p = { x: entry.x - d.x * back2, y: entry.y - d.y * back2 }, size = (150 + 40 * i) * (0.7 + (0.5 * c) / 130);
    e.use('gold');
    if (c < 130) e.q(K.STAR, p.x, p.y, size, size, 0.5 + i, 0.95, (1 - c / 130) * 0.8, 1, 9 + i);
    ring(e, c, entry.x, entry.y, (210 + 50 * i) * (q.k * 0.5 + 0.5), 380, { al: 0.7, w: 0.09, r0: 60 });
    for (const g of [1.35, -1.35]) sparks(e, c, p.x, p.y, 8 + 3 * i, { dir: d.a + Math.PI + g, spread: 1, sp: 1.2 + 0.2 * i, sd: 60 + i * 7 + (g > 0 ? 3 : 0), life: 300 });
  }
  if (N > 1 && b < 0 && q.n > 2) {
    const g = bump(t, q.hit - 300, q.hit - 110, q.hit - 95, q.hit - 60);
    if (g > 0) { e.use('gold'); gather(e, P.x, P.y, 22, 210, 22, t * 0.003, g); }
  }
  burst(e, b, d.B, d, q);
}
