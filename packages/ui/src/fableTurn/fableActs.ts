/**
 * WHAT THE LEGENDS DO, the picture (R-FX-FABLE-02, owner 2026-12-27: "i meant the like.. rally animation, or random animations from the
 * evolved minions"). One for each legend's rule. The thing made of golden light in his painting does the work, and it always reaches the
 * minions it helps, so you can see who did what to whom.
 *
 * A pure function of time, in table pixels (a card is 118 wide). THE TABLE RULE: everything lies flat. Cards only ever move by `pose`.
 */
import { K, R } from '../felFire/fireMesh';
import { back, clamp, eIO, eOut, lerp, seg, sst } from '../spellEdge/spellEdgeDraw';
import { OVAL } from './fableCut';
import { bell, type Legend, motes, onSheets, type Pose, q, ring, type Sheets, slash, spray, thread, use, WASH } from './fableDraw';

export interface Seat { x: number; y: number }
export type Seats = Readonly<Record<string, Seat>>;
export interface Act {
  /** 0 is the moment the rule fires. For a Rally or an attack that is the start of the pull back. */
  end: number;
  /** When each minion's numbers change. */
  hits: Readonly<Record<string, readonly number[]>>;
  draw: (t: number, s: Sheets, at: Seats) => void;
  pose: (t: number, who: string, p: Pose, at: Seats) => void;
}
let S: Sheets;
const TAU = Math.PI * 2;

// ───────────── the shared pieces ─────────────
/** His glowing hand, where every ability starts. */
function lit(m: Seat, t: number, len = 300): void {
  const a = bell(t, 0, 90, len);
  if (a <= 0) return;
  q(S.over, K.GLOW, m.x + 13, m.y + 40, 28 + 16 * a, 26 + 14 * a, 0, 0.72, 0.85 * a, 0.5);
  q(S.over, K.STAR, m.x + 13, m.y + 42, 24 + 28 * a, 24 + 28 * a, 0.3 + t * 0.001, 1, 0.9 * a, 0.35, 5);
}
/** A minion takes it: light behind the card, one wave out from its oval, sparks off its edge, and its numbers flash. */
function take(c: Seat, t: number, sd: number, z = 1): void {
  if (t < 0 || t > 760) return;
  const f = Math.exp(-t * 0.006) * sst(560, 320, t), w = t / 380;
  q(S.under, K.GLOW, c.x, c.y, 104 * z, 120 * z, 0, 0.55, f, 0.42);
  if (w < 1) q(S.under, K.SHOCK, c.x, c.y, 60 + 40 * z * eOut(w), 77 + 40 * z * eOut(w), 0, 0.75, 0.75 * (1 - w) ** 1.4, 0.4, sd, 0.04, 0.12, 0.2);
  spray(S.over, t, c.x, c.y, Math.round(15 * z), sd, 44 * z, 360, 0.95, 1);
  motes(S.over, t - 20, c.x, c.y, Math.round(9 * z), sd + 5, 38 * z, 620, 1);
  const g = bell(t, -1, 40, 260);
  for (const s of [-1, 1]) { q(S.over, K.GLOW, c.x + s * 44.3, c.y + 49.6, 25, 25, 0, 0.85, 0.75 * g, 0.5); q(S.top, K.STAR, c.x + s * 44.3, c.y + 49.6, 34 * g, 34 * g, 0.4, 1, 0.8 * g, 0.4, sd); }
}
/** The bounce of a card that took something at `h`. */
function bounce(p: Pose, t: number, h: number, z = 1): void { const b = t - h; if (b > 0 && b < 520) { p.s *= 1 + z * (0.085 * Math.sin(Math.PI * seg(b, 0, 170)) - 0.02 * ring(b - 170, 0.03, 0.012) * (b > 170 ? 1 : 0)); p.y -= z * 6 * Math.sin(Math.PI * seg(b, 0, 170)); } }
/** A comet of light from one place to another over [a, b], bowed to one side. Its tail follows it. */
function comet(t: number, a: number, b: number, from: Seat, to: Seat, bow: number, z: number, sd: number): void {
  const v = seg(t, a, b), off = sst(b + 170, b, t);
  if (t < a || off <= 0) return;
  const l = Math.hypot(to.x - from.x, to.y - from.y) || 1, nx = -(to.y - from.y) / l, ny = (to.x - from.x) / l;
  const at = (u: number): readonly [number, number] => { const c = Math.sin(u * Math.PI) * bow; return [lerp(from.x, to.x, u) + nx * c, lerp(from.y, to.y, u) + ny * c]; };
  const h = v * v * (3 - 2 * v), tail = Math.max(0, h - 0.5), tl = lerp(tail, 1, sst(b, b + 170, t));
  thread(S.over, 19, (u) => at(lerp(tl, h, u)), 16 * z, 0.8 * off, sd, t * 0.004, 0.62, 2);
  thread(S.over, 19, (u) => at(lerp(tl, h, u)), 7 * z, off, sd + 1, t * 0.005, 1, 2);
  if (v < 1) { const [x, y] = at(h); q(S.top, K.GLOW, x, y, 22 * z, 22 * z, 0, 0.92, 0.95, 0.45); q(S.top, K.STAR, x, y, 30 * z, 30 * z, t * 0.004, 1, 0.9, 0.35, sd); }
}
/** Pale table dust pushed out from under something heavy. */
function thump(c: Seat, t: number, rx = 48, ry = 62, n = 14): void {
  if (t < 0 || t > 500) return;
  use('dust');
  for (let k = 0; k < n; k++) { const p = t / (360 + 140 * R(k, 71)); if (p >= 1) continue; const a = (k / n) * TAU + R(k, 72), d = eOut(p); q(S.under, K.PUFF, c.x + Math.cos(a) * (rx + 36 * d), c.y + Math.sin(a) * (ry + 30 * d), 15 + 17 * d, 13 + 14 * d, a, 0.75, 0.5 * (1 - p), 0.05, k, 0.15 + 0.5 * p, 1, p * 0.2); }
  use('gold');
}
/** The rim of a golden double, so it reads as a card. */
function rim(x: number, y: number, z: number, al: number, sd: number, rot = 0): void { const c = Math.cos(rot), s = Math.sin(rot); thread(S.over, 33, (u) => { const a = u * TAU, X = Math.cos(a) * 55 * z, Y = Math.sin(a) * 72 * z; return [x + X * c - Y * s, y + X * s + Y * c]; }, 8, al, sd, 0, 0.8); }
/** The game's own attack: pull back, hold, strike, home. */
const RALLY = { back: 540, go: 980, hit: 1140, home: 1420 } as const;
function strike(p: Pose, t: number, from: Seat, to: Seat, w: { back: number; go: number; hit: number; home: number }, pull = 30): void {
  const dx = to.x - from.x, dy = to.y - from.y, l = Math.hypot(dx, dy), b = eIO(seg(t, w.back - 540, w.back)), g = seg(t, w.go, w.hit) ** 2, h = eIO(seg(t, w.hit + 50, w.home));
  const d = lerp(lerp(-pull * b, l - 92, g), 0, h);
  p.x += (dx / l) * d; p.y += (dy / l) * d; p.s *= 1 + 0.08 * b * (1 - g) - 0.06 * bell(t, w.hit - 10, w.hit + 30, w.hit + 160);
}
/** Someone struck from below, in the enemy row. */
const struck = (p: Pose, b: number): void => { if (b > 0 && b < 420) { p.y -= 13 * Math.exp(-b * 0.011) * Math.cos(b * 0.02); p.s *= 1 - 0.05 * Math.exp(-b * 0.014); } };
function clash(c: Seat, b: number, sd: number): void {
  if (b < 0) return;
  const g = Math.exp(-b * 0.012), y = c.y + 62;
  q(S.top, K.STAR, c.x, y, 90 * g, 70 * g, 0.3, 1, g, 0.35, sd); q(S.top, K.GLOW, c.x, y, 60, 44, 0, 0.8, 0.8 * g, 0.5);
  spray(S.top, b, c.x, y, 22, sd, 76, 340, 1.15);
}
const gone = (p: Pose, b: number): void => { const d = seg(b, 0, 230); p.a = 1 - d; p.s *= 1 - 0.22 * d; };

// ───────────── 1. DRAGONSLAYER. Rally: the claw digs in, and the table burns ─────────────
const DIG = { up: 250, down: 430, spread: 300, first: 590, gap: 120 } as const;
const LANE = -96;
const dragonslayer: Act = {
  end: 1850, hits: { me: [DIG.first - 60], a1: [DIG.first + 60], a3: [DIG.first + 60], a0: [DIG.first + 60 + DIG.gap], a4: [DIG.first + 60 + DIG.gap] },
  draw(t, _s, at) {
    const m = at.me!, b = t - DIG.down, Y = m.y + LANE;
    use('ember'); lit(m, t, 420);
    // the cracks run along the lane both ways and turn down into every card
    const cool = 1 - sst(RALLY.go, RALLY.go + 420, t);
    if (b > 0 && cool > 0) for (const side of [-1, 1]) for (const lane of [0, 1]) {
      const far = 300 - lane * 90, v = eOut(seg(b, lane * 30, DIG.spread + lane * 30)), jag = (u: number, i: number): readonly [number, number] => [m.x + side * u * far * v, Y + (R(i, side * 7 + lane * 3 + 30) - 0.5) * (13 + 6 * lane) * (i ? 1 : 0) + lane * 8 * u];
      thread(S.under, 21, jag, 34 - 12 * lane, 0.75 * cool, lane + side + 4, t * 0.002, 0.5, 1); thread(S.under, 21, jag, 13 - 4 * lane, cool, lane + side + 8, t * 0.003, 1, 1);
    }
    for (const id of ['a0', 'a1', 'a3', 'a4', 'me']) {
      const c = at[id]!, h = dragonslayer.hits[id]![0]!, v = eOut(seg(t, h - 90, h + 10));
      if (v <= 0 || id === 'me') { if (id === 'me') take(m, t - h, 3, 1.1); continue; }
      const f = (u: number, i: number): readonly [number, number] => [c.x + (R(i, c.x) - 0.5) * 10, Y + u * v * 76];
      if (cool > 0) { thread(S.under, 9, f, 26, 0.8 * cool, 3, t * 0.003, 0.55); thread(S.under, 9, f, 10, cool, 5, t * 0.004); }
      take(c, t - h, Math.round(c.x));
      // it burns behind the card for a moment
      for (let k = 0; k < 7; k++) { const a = -Math.PI / 2 + (k - 3) * 0.42, g = bell(t - h, 0, 150 + 20 * k, 620); if (g > 0) q(S.under, K.FLAME, c.x + Math.cos(a) * 60, c.y + Math.sin(a) * 78, 17 + 5 * g, 30 * g, a + Math.PI / 2, 0.8, 0.9 * g, 0.3, k, t * 0.004, 1, 0); }
    }
    // the claw: out over the top of his card, up, and down into the table
    const up = back(seg(t, 60, DIG.up), 1.2), dn = seg(t, DIG.up + 60, DIG.down) ** 2.4, off = sst(RALLY.go - 140, RALLY.go, t), back_ = 26 * eIO(seg(t, 0, 540));
    if (up > 0 && off < 1) {
      const hop = b > 0 ? 1.4 * Math.sin(b * 0.09) * Math.exp(-b * 0.012) : 0;
      S.prop(2, 'claw', m.x + 6 + hop, m.y - 48 + back_ * 0.7 - 12 * dn + 18 * off, 104 * up * (1 + 0.24 * bell(t, DIG.up - 60, DIG.up + 60, DIG.down) - 0.04 * dn), { rot: Math.PI + 0.1 * (1 - dn), lift: 34 * up * (1 - dn), flash: 0.25 * bell(t, 60, 130, 260) + 0.45 * bell(b, -10, 25, 170) + 0.5 * off, alpha: sst(0, 0.4, up) * (1 - off) });
    }
    if (b > 0) {
      const g = Math.exp(-b * 0.007); q(S.under, K.GLOW, m.x, Y, 120, 54, 0, 0.7, g, 0.45); spray(S.top, b, m.x, Y + 6, 30, 12, 92, 420, 1.2, 0, -Math.PI / 2, 2.6); thump({ x: m.x, y: Y }, b, 40, 16, 12);
    }
    use('ember'); clash(at.e1!, t - RALLY.hit, 9);
  },
  pose(t, who, p, at) {
    const h = dragonslayer.hits[who]?.[0];
    if (who === 'me') strike(p, t, at.me!, at.e1!, RALLY);
    else if (h) bounce(p, t, h);
    if (who !== 'me') { const b = t - DIG.down; if (b > 0 && b < 260) p.y += 2.2 * Math.sin(b * 0.09) * Math.exp(-b * 0.012); }
    if (who === 'e1') struck(p, t - RALLY.hit);
  },
};

// ───────────── 2. KING. The first minion you play: his crown lifts a double out of it ─────────────
const COPY = { land: 170, on: 470, lift: 540, up: 800, go: 860, hand: 1190 } as const;
const king: Act = {
  end: 1700, hits: {},
  draw(t, _s, at) {
    const m = at.me!, c = at.new!, h = at.hand!, b = t - COPY.on;
    use('gold'); thump(c, t - COPY.land); lit(m, t - 90, 260);
    // the crown leaves his head and comes down on the new minion
    const v = eIO(seg(t, 200, COPY.on - 30)), up = eOut(seg(t, COPY.lift, COPY.up)), go = eIO(seg(t, COPY.go, COPY.hand)), X = lerp(c.x, h.x, go) , Y = lerp(c.y - 30 * up, h.y, go), z = lerp(1 + 0.12 * up, 0.92, go);
    const cx = b < 0 ? lerp(m.x - 4, c.x, v) : X, cy = b < 0 ? lerp(m.y - 58, c.y - 74, v) - 46 * Math.sin(v * Math.PI) + 0 : Y - 78 * z, off = sst(COPY.go - 20, COPY.go + 150, t);
    if (t > COPY.lift - 60 && t < COPY.hand + 60) {
      // the double: gold, then more and more itself on the way to your hand
      q(S.back, K.GLOW, X, Y, 92 * z, 108 * z, 0, 0.55, 0.85 * sst(COPY.lift - 60, COPY.lift + 60, t) * (1 - 0.6 * go), 0.42);
      for (let k = 1; k < 7; k++) { const g = eIO(seg(t - k * 14, COPY.go, COPY.hand)); if (go > 0.02) q(S.back, K.GLOW, lerp(c.x, h.x, g), lerp(c.y - 30, h.y, g), 74 - 8 * k, 88 - 9 * k, 0, 0.5, 0.3 * (1 - k / 7) * Math.sin(go * Math.PI), 0.4, k); }
      S.poly('old', OVAL, { x: X, y: Y, sx: z, sy: z, wash: WASH.gold, amount: 1 - 0.95 * sst(0.25, 0.9, go), flash: 0.3 * bell(t, COPY.lift - 40, COPY.lift + 30, COPY.lift + 200), alpha: sst(COPY.lift - 60, COPY.lift + 20, t) * (1 - sst(COPY.hand, COPY.hand + 60, t)) });
      rim(X, Y, z, sst(COPY.lift - 40, COPY.lift + 40, t) * (1 - sst(COPY.hand - 60, COPY.hand + 40, t)), 2);
    }
    if (t > 200 && off < 1) S.prop(2, 'crown', cx, cy, 66 * (0.75 + 0.25 * v), { alpha: sst(200, 260, t) * (1 - off), lift: b < 0 ? 26 * Math.sin(v * Math.PI) + 6 : 6 + 16 * up, flash: 0.75 * bell(b, -20, 20, 160) + 0.6 * off, rot: b < 0 ? -0.35 * Math.sin(v * Math.PI) : 0 });
    if (b > 0) { const g = bell(b, 0, 40, 190); q(S.top, K.STAR, c.x, c.y - 70, 66 * g, 66 * g, 0.4, 1, g, 0.35, 6); spray(S.top, b, c.x, c.y - 62, 16, 21, 56, 360, 1); q(S.under, K.SHOCK, c.x, c.y, 60 + 46 * eOut(b / 380), 77 + 46 * eOut(b / 380), 0, 0.75, 0.8 * (1 - clamp(b / 380)) ** 1.4, 0.4, 4, 0.04, 0.12, 0.2); }
    motes(S.top, t - COPY.go, c.x, c.y - 110, 14, 31, 40, 480);
    const e = t - COPY.hand; if (e > 0) { spray(S.over, e, h.x, h.y, 20, 51, 60, 420, 1, 1); q(S.back, K.GLOW, h.x, h.y, 120, 136, 0, 0.55, Math.exp(-e * 0.007), 0.4); }
  },
  pose(t, who, p) {
    if (who === 'new') { const l = seg(t, 0, COPY.land); p.a = sst(0, 0.25, l); p.y = -36 * (1 - l * l); p.s = 1 + 0.18 * (1 - l * l) - 0.05 * ring(t - COPY.land, 0.026, 0.012) * (l >= 1 ? 1 : 0) - 0.07 * bell(t, COPY.on - 10, COPY.on + 30, COPY.on + 160); }
    if (who === 'me') { const g = bell(t, 90, 220, 420); p.s = 1 + 0.06 * g; p.y = -5 * g; }
    if (who === 'hand') { const e = t - COPY.hand; p.a = sst(-20, 60, e); p.s = 1 + 0.06 * Math.exp(-Math.max(0, e) * 0.012); }
  },
};

// ───────────── 3. UNDYING. An Echo is over, and the hand shakes it out again ─────────────
const AGAIN = { one: 330, up: 470, held: 640, squeeze: 960, two: 1180, down: 1240 } as const;
const undying: Act = {
  end: 1850, hits: { a0: [AGAIN.one, AGAIN.two], a3: [AGAIN.one + 40, AGAIN.two + 40] },
  draw(t, _s, at) {
    const m = at.me!, c = at.a1!, b = t - AGAIN.squeeze;
    // the Echo, as it always is
    use('maw'); for (const [id, k] of [['a0', 0], ['a3', 1]] as const) { comet(t, 60, AGAIN.one + 40 * k, c, at[id]!, k ? -46 : 24, 0.8, 5 + k); take(at[id]!, t - AGAIN.one - 40 * k, 11 + k, 0.7); }
    motes(S.over, t - 20, c.x, c.y, 16, 4, 60, 520, 0.6, 24);
    // his light runs under the table to the empty place
    use('teal'); lit(m, t - 260, 360);
    const v = eIO(seg(t, 330, AGAIN.up)), dim = 1 - sst(AGAIN.up, AGAIN.up + 200, t);
    if (v > 0 && dim > 0) { const f = (u: number, i: number): readonly [number, number] => [lerp(m.x, c.x, u * v), m.y + 72 + (R(i, 5) - 0.5) * 10 * Math.sin(u * Math.PI)]; thread(S.under, 15, f, 30, 0.8 * dim, 3, t * 0.003, 0.55); thread(S.under, 15, f, 11, dim, 4, t * 0.004); }
    const open = back(seg(t, AGAIN.up - 60, AGAIN.held - 40), 0.8) * (1 - sst(AGAIN.down, AGAIN.down + 190, t));
    if (open > 0) { q(S.under, K.GLOW, c.x, c.y, 100 * open, 104 * open, 0, 0.5, 0.95 * open, 0.42); q(S.under, K.HOLE, c.x, c.y + 6, 62 * open, 70 * open, 0, 0.62, 1, 0, 9, 0.7, 1, t * 0.0008); }
    // up comes the hand with the ghost of the dead minion in its grip, and shakes it
    const u = back(seg(t, AGAIN.up, AGAIN.held), 1.2) * (1 - eIO(seg(t, AGAIN.down, AGAIN.down + 200))), sh = sst(AGAIN.held, AGAIN.held + 60, t) * (b < 0 ? 1 : 0), jx = 15 * sh * Math.sin((t - AGAIN.held) * 0.047), jr = 0.13 * sh * Math.sin((t - AGAIN.held) * 0.047 + 0.7), sq = bell(b, -50, 20, 210);
    if (u > 0.01) {
      const x = c.x + jx, y = c.y - 14 * u, ga = sst(AGAIN.up + 30, AGAIN.held - 20, t) * (1 - sst(20, 170, b));
      S.poly('old', OVAL, { x, y, rot: jr, sx: (0.62 + 0.36 * u) * (1 - 0.18 * sq), sy: (0.62 + 0.36 * u) * (1 + 0.06 * sq), wash: WASH.ash, amount: 0.55, dark: 0.1, alpha: 0.95 * ga, flash: 0.55 * sq });
      q(S.back, K.GLOW, x, y, 84 * u, 100 * u, 0, 0.55, 0.9 * u, 0.42);
      S.prop(2, 'hand', x + 2, y + 44 - 8 * sq, 104 * (0.6 + 0.4 * u) * (1 - 0.08 * sq), { rot: Math.PI + jr, lift: 22 * u, alpha: sst(0, 0.25, u), flash: 0.4 * bell(t, AGAIN.up, AGAIN.up + 60, AGAIN.held + 40) + 0.55 * sq });
      if (sh > 0) for (let k = 0; k < 3; k++) spray(S.top, t - AGAIN.held - 40 - k * 90, c.x, c.y - 20, 7, 60 + k * 9, 62, 300, 0.95);
    }
    // the same Echo again
    if (b > 0) { const g = Math.exp(-b * 0.009); q(S.top, K.STAR, c.x, c.y - 14, 130 * g, 130 * g, 0.3, 1, g, 0.35, 7); spray(S.top, b, c.x, c.y - 10, 24, 71, 90, 400, 1.1); }
    for (const [id, k] of [['a0', 0], ['a3', 1]] as const) { comet(t, AGAIN.squeeze + 10, AGAIN.two + 40 * k, { x: c.x, y: c.y - 10 }, at[id]!, k ? -46 : 24, 1.1, 15 + k); take(at[id]!, t - AGAIN.two - 40 * k, 24 + k, 1.05); }
  },
  pose(t, who, p) {
    if (who === 'a1') gone(p, t - 10);
    for (const h of undying.hits[who] ?? []) bounce(p, t, h);
    if (who === 'me') { const g = bell(t, 260, 420, 700); p.s = 1 + 0.06 * g; p.y = -5 * g; }
  },
};

// ───────────── 4. ARCHMAGE. The spell sinks in, rises as a moon, and comes down again ─────────────
const MOONS = { one: 230, up: 300, full: 560, fall: 700, two: 840 } as const;
const archmage: Act = {
  end: 1500, hits: { me: [MOONS.one, MOONS.two] },
  draw(t, _s, at) {
    const m = at.me!, h = at.hand!;
    use('star');
    const v = eIO(seg(t, 0, MOONS.one));
    if (v < 1) { comet(t, 0, MOONS.one, h, m, 30, 1.1, 3); S.prop(2, 'pic_spell', lerp(h.x, m.x, v) + 0, lerp(h.y, m.y, v), lerp(92, 64, v), { lift: 26 * (1 - v), alpha: sst(0, 60, t) }); }
    take(m, t - MOONS.one, 6);
    // the same spell comes back out of him, in the light of a moon. Higher off the table is bigger, with its shadow further away.
    const up = back(seg(t, MOONS.up, MOONS.full), 0.9), dn = seg(t, MOONS.fall, MOONS.two) ** 2.4, z = up * (1 - 0.42 * dn), a = sst(0, 0.2, up) * (t < MOONS.two ? 1 : 0);
    if (a > 0) {
      const y = m.y - 6 - 20 * up * (1 - dn) + 2 * Math.sin(t * 0.012);
      q(S.under, K.GLOW, m.x, y, 118 * z, 124 * z, 0, 0.55, 0.9 * a, 0.42);
      q(S.back, K.GLOW, m.x, y, 82 * z, 82 * z, 0, 0.62, 0.9 * a, 0.42);
      S.prop(1, 'moon', m.x, y, 112 * z, { lift: 44 * up * (1 - dn), alpha: a, rot: t * 0.0004, flash: 0.25 * bell(t, MOONS.full - 60, MOONS.full + 30, MOONS.fall) });
      S.prop(1, 'pic_spell', m.x, y, 68 * z, { alpha: a * sst(MOONS.up + 60, MOONS.full, t), flash: 0.4 * bell(t, MOONS.full - 40, MOONS.full + 50, MOONS.fall + 40) });
      for (let k = 0; k < 9; k++) { const g = 0.5 + 0.5 * Math.sin(t * 0.014 + k * 2.1), an = (k / 9) * TAU + 0.3, d = 64 + 12 * R(k, 3); q(S.over, K.STAR, m.x + Math.cos(an) * d * z, y + Math.sin(an) * d * z, 13 * g, 13 * g, k, 1, g * a * up, 0.4, k); }
      if (dn > 0) for (let k = 0; k < 5; k++) slash(S.over, m.x + (k - 2) * 26, m.y - 110 + 20 * Math.abs(k - 2), m.x + (k - 2) * 22, m.y - 40, 6, 0.9, 0.7 * Math.sin(dn * Math.PI), 0, k, 0);
    }
    const b = t - MOONS.two; take(m, b, 16, 1.3); thump(m, b, 50, 66); if (b > 0) spray(S.top, b, m.x, m.y, 22, 41, 90, 440, 1.15);
  },
  pose(t, who, p) { if (who === 'me') { bounce(p, t, MOONS.one, 0.8); const b = t - MOONS.two; p.s *= 1 - 0.03 * bell(t, MOONS.up, MOONS.full, MOONS.fall + 60) - (b > 0 ? 0.1 * ring(b, 0.024, 0.01) : 0); } },
};

// ───────────── 5. MERCHANT PRINCE. Start of Turn: one coin, three choices ─────────────
const DEAL = { top: 360, split: 520, turn: 700, gap: 80 } as const;
const merchantprince: Act = {
  end: 1500, hits: {},
  draw(t, _s, at) {
    const m = at.me!, mid = at.o1!;
    use('gold'); lit(m, t, 260);
    // tossed up out of his hand, it turns over as it comes
    const v = seg(t, 90, DEAL.split), sp = Math.cos(v * TAU * 3), x = lerp(m.x + 13, mid.x, eOut(v)), y = lerp(m.y + 40, mid.y, eOut(v)) - 30 * Math.sin(v * Math.PI), z = lerp(34, 104, eOut(v));
    if (v > 0 && v < 1) {
      S.prop(2, 'coin', x, y, Math.max(6, z * Math.abs(sp)), { h: z, lift: 50 * Math.sin(v * Math.PI) + 8, flash: 0.35 * (1 - Math.abs(sp)) });
      q(S.over, K.GLOW, x, y, z * 0.7, z * 0.7, 0, 0.55, 0.5, 0.45);
      if (Math.abs(sp) < 0.3) q(S.top, K.STAR, x, y - z * 0.4, 44, 44, 0.4, 1, 1 - Math.abs(sp) / 0.3, 0.35, 3);
      for (let k = 0; k < 10; k++) { const g = seg(t - 120 - k * 34, 0, 380); if (g > 0 && g < 1) q(S.over, K.STAR, lerp(m.x + 13, mid.x, k / 10) + (R(k, 1) - 0.5) * 30, lerp(m.y + 40, mid.y, k / 10) - 20 + 26 * g, 14 * (1 - g), 14 * (1 - g), k, 1, 1 - g, 0.4, k); }
    }
    const b = t - DEAL.split;
    if (b > 0) { const g = Math.exp(-b * 0.01); q(S.top, K.STAR, mid.x, mid.y, 150 * g, 150 * g, 0.3, 1, g, 0.35, 5); spray(S.top, b, mid.x, mid.y, 30, 14, 120, 460, 1.2); }
    // it splits, and each coin turns over into a card
    ['o0', 'o1', 'o2'].forEach((id, i) => {
      const c = at[id]!, s = back(seg(t, DEAL.split, DEAL.turn), 1), w = t - DEAL.turn - i * DEAL.gap, f = seg(w, 0, 200), X = lerp(mid.x, c.x, s);
      if (b >= 0 && f < 0.5) { const side = Math.cos(f * Math.PI); S.prop(2, 'coin', X, c.y, Math.max(5, 112 * side * (0.93 + 0.07 * Math.cos(t * 0.03 + i))), { h: 112 + 20 * f, lift: 16, flash: 0.3 * bell(b, -10, 20, 180) + 0.5 * f }); }
      const e = w - 100; if (e > 0) { const g = Math.exp(-e * 0.008); q(S.under, K.GLOW, c.x, c.y, 120, 138, 0, 0.55, g, 0.42); q(S.over, K.GLOW, c.x, c.y, 90 * (1 - f) + 30, 110, 0, 0.8, 0.8 * g * (1 - f), 0.5); spray(S.over, e, c.x, c.y, 18, 31 + i * 7, 60, 420, 1, 1.25); }
    });
  },
  pose(t, who, p) {
    if (who === 'me') { const g = bell(t, 0, 80, 260); p.s = 1 + 0.07 * g; p.y = -6 * g; }
    const i = ['o0', 'o1', 'o2'].indexOf(who);
    if (i >= 0) { const w = t - DEAL.turn - i * DEAL.gap; p.a = w > 100 ? 1 : 0; p.sx = Math.max(0.03, back(seg(w, 100, 260), 1.4)); p.s = 1 + 0.06 * bell(w, 100, 200, 380); }
  },
};

// ───────────── 6. BARD. Start of Combat: one string along the whole row ─────────────
const SONG = { on: 60, pluck: 380, one: 560, two: 860 } as const;
const bard: Act = {
  end: 1800, hits: { a0: [SONG.one + 130], a3: [SONG.one + 160, SONG.two + 160], me: [SONG.two + 130], a4: [SONG.two + 190] },
  draw(t, _s, at) {
    const m = at.me!, Y = m.y - 95, L = at.a0!.x - 74, W = at.a4!.x + 74, off = 1 - sst(1240, 1560, t);
    use('gold'); lit(m, t, 300);
    // the strings are drawn out of him both ways, then he plucks, and the note runs along the row
    const on = eOut(seg(t, SONG.on, SONG.on + 240)), k = t - SONG.pluck, note = lerp(m.x, L, seg(t, SONG.pluck, SONG.one - 40)), run = t < SONG.one - 40 ? note : lerp(L, W, seg(t, SONG.one - 40, SONG.two + 200));
    if (on > 0 && off > 0) for (let i = 0; i < 3; i++) {
      const f = (u: number): readonly [number, number] => { const x = lerp(lerp(m.x, L, on), lerp(m.x, W, on), u), d = (x - run) / 74, near = k > 0 ? Math.exp(-d * d) : 0, hum = k > 0 ? 2.6 * Math.sin(k * 0.06 + i) * Math.exp(-k * 0.0015) * Math.sin(u * TAU * 4) : 0; return [x, Y + (i - 1) * 9 - near * 24 * Math.sin(k * 0.05 + i * 0.7) * (1 - sst(SONG.two + 100, SONG.two + 260, t)) + hum]; };
      thread(S.over, 33, f, 15, 0.7 * off, i * 3 + 1, t * 0.003, 0.62, 1); thread(S.over, 33, f, 6, off, i * 3, t * 0.004, 1, 1);
    }
    if (k > 0 && t < SONG.two + 200) { q(S.over, K.GLOW, run, Y, 60, 38, 0, 0.75, 0.85, 0.45); q(S.top, K.STAR, run, Y, 44, 44, k * 0.004, 1, 0.9, 0.35, 5); }
    spray(S.top, k, m.x, Y, 18, 9, 66, 340, 1);
    // each Shout: the card calls out, and its own effect goes where it goes
    for (const [id, h] of [['a0', SONG.one], ['a1', SONG.two - 120]] as const) {
      const c = at[id]!, b = t - h;
      if (b < 0 || b > 700) continue;
      for (let i = 0; i < 2; i++) { const p = seg(b, i * 80, 330 + i * 80); if (p > 0 && p < 1) q(S.under, K.SHOCK, c.x, c.y, 60 + 48 * eOut(p), 77 + 46 * eOut(p), 0, 0.8, (0.95 - 0.3 * i) * (1 - p) ** 1.3, 0.4, i + 3, 0.05, 0.1, 0.1); }
      const g = Math.exp(-b * 0.007); q(S.under, K.GLOW, c.x, c.y, 112, 128, 0, 0.6, g, 0.42);
      for (let i = 0; i < 5; i++) { const an = -Math.PI / 2 + (i - 2) * 0.4, p = eOut(seg(b, 0, 260)), d = 78 + 34 * p; slash(S.over, c.x + Math.cos(an) * (d - 16), c.y + Math.sin(an) * (d - 6), c.x + Math.cos(an) * (d + 12), c.y + Math.sin(an) * (d + 14), 7, 1, 0.9 * (1 - seg(b, 90, 300)), 0, i, 0); }
    }
    use('teal'); comet(t, SONG.one + 20, SONG.one + 160, at.a0!, at.a3!, -118, 0.7, 3); take(at.a0!, t - SONG.one - 130, 4, 0.7); take(at.a3!, t - SONG.one - 160, 5, 0.7);
    use('gold'); for (const [id, d] of [['me', 130], ['a3', 160], ['a4', 190]] as const) { comet(t, SONG.two - 100, SONG.two + d, at.a1!, at[id]!, -40 - d * 0.35, 0.8, d % 50); take(at[id]!, t - SONG.two - d, 40 + d, 0.9); }
  },
  pose(t, who, p) {
    for (const h of bard.hits[who] ?? []) bounce(p, t, h, 0.8);
    if (who === 'a0') bounce(p, t, SONG.one - 20, 1.9); if (who === 'a1') bounce(p, t, SONG.two - 140, 1.9);
    if (who === 'me') { const b = t - SONG.pluck; p.rot = b > 0 ? 0.07 * Math.sin(b * 0.03) * Math.exp(-b * 0.006) : -0.05 * sst(200, SONG.pluck, t); bounce(p, t, SONG.pluck, 0.8); }
  },
};

// ───────────── 7. AVENGER. Avenge (4): the wing opens, and your best minion is back on its feet ─────────────
const RISE = { over: 480, open: 640, go: 1010, hit: 1130, home: 1400 } as const;
const avenger: Act = {
  end: 1850, hits: { back: [RISE.hit], e1: [RISE.hit] },
  draw(t, _s, at) {
    const m = at.me!, c = at.back!, b = t - RISE.open;
    use('gold'); motes(S.over, t - 30, c.x, c.y, 14, 4, 56, 420, 0.7, 24); lit(m, t - 80, 300);
    // his own wing folds out over the empty place next to him, holds, and is thrown open
    const f = eIO(seg(t, 170, RISE.over)), o = back(seg(t, RISE.open, RISE.open + 210), 0.6), off = sst(RISE.open + 170, RISE.open + 360, t);
    if (t > 170 && off < 1) {
      const z = lerp(130, 214, f) * (1 + 0.1 * o);
      S.prop(2, 'wing', c.x - 44, c.y - 84, z, { h: z * 0.84, rot: lerp(-1.5, 0.84, f) - 1.75 * o, ax: 0.1, ay: 0.14, lift: 20 + 20 * (1 - f) + 26 * o, alpha: sst(170, 260, t) * (1 - off), flash: 0.3 * bell(t, RISE.over - 60, RISE.over + 20, RISE.open) + 0.5 * bell(b, -50, 30, 200) + 0.3 * off });
    }
    q(S.under, K.GLOW, c.x, c.y, 112, 130, 0, 0.58, 0.95 * bell(t, RISE.over - 120, RISE.open, RISE.open + 420), 0.42);
    if (b > -60) S.poly('old', OVAL, { x: c.x, y: c.y, wash: WASH.gold, amount: 1, flash: 0.3 * bell(b, -60, 0, 160), alpha: sst(-60, -20, b) * (1 - sst(60, 280, b)) });
    if (b > 0) {
      take(c, b, 9, 1.2);
      for (let k = 0; k < 7; k++) { const p = seg(b, 20 + k * 22, 760 + k * 45); if (p <= 0 || p >= 1) continue; const a = -2.5 + k * 0.62, d = 48 + 66 * eOut(p) * (0.6 + 0.6 * R(k, 5)), sw = Math.sin(p * 9 + k * 2); S.prop(2, 'feather', c.x + Math.cos(a) * d + sw * 9, c.y + Math.sin(a) * d * 0.9 + 50 * p * p, 26 + 9 * R(k, 6), { rot: k * 1.3 + sw * 0.5 + p * 1.2, alpha: sst(0, 0.12, p) * sst(1, 0.6, p), lift: 16 * (1 - p), flash: 0.25 }); }
    }
    clash(at.e1!, t - RISE.hit, 19);
  },
  pose(t, who, p, at) {
    if (who === 'dead') gone(p, t - 10);
    if (who === 'back') { const b = t - RISE.open; p.a = b > -30 ? 1 : 0; p.s = 1 + (b > 0 ? 0.13 * Math.sin(Math.PI * seg(b, 0, 220)) : 0); strike(p, t, at.back!, at.e1!, { back: RISE.go, go: RISE.go, hit: RISE.hit, home: RISE.home }, t > RISE.open + 180 ? 24 * sst(RISE.open + 180, RISE.go - 20, t) : 0); }
    if (who === 'me') { const g = bell(t, 80, 260, 560); p.s = 1 + 0.05 * g; p.rot = 0.05 * g; }
    if (who === 'e1') struck(p, t - RISE.hit);
  },
};

// ───────────── 8. INVENTOR. Start of Turn: three blows, three things made ─────────────
const MAKE = [320, 500, 700] as const, FLY = 330;
const inventor: Act = {
  end: 1600, hits: {},
  draw(t, _s, at) {
    const m = at.me!;
    use('gold'); lit(m, t, 280);
    let kick = 0; for (const h of MAKE) kick += bell(t, h - 10, h + 14, h + 110);
    const inn = back(seg(t, 90, 230), 1.5), out = seg(t, 860, 990) ** 2;
    // a golden arm, a big hammer, three blows on the table in front of him
    if (inn > 0 && out < 1) { let w = 0; MAKE.forEach((h, i) => { w = Math.max(w, sst(i ? MAKE[i - 1]! + 50 : 150, h - 70, t) * (1 - seg(t, h - 70, h) ** 2) * (t < h ? 1 : 0)); }); S.prop(2, 'armhammer', m.x + 96 + 40 * out, m.y + 30, 124 * inn, { ax: 0.86, ay: 0.8, rot: lerp(-0.42, 0.42, w), lift: 8 + 30 * w, alpha: Math.min(1, inn * 2) * (1 - out), flash: 0.3 * kick }); }
    MAKE.forEach((h, i) => {
      const b = t - h, from = { x: m.x, y: m.y - 30 }, c = at['o' + i]!;
      if (b < 0) return;
      const g = Math.exp(-b * 0.012); q(S.top, K.STAR, from.x, from.y, (90 + 20 * i) * g, (90 + 20 * i) * g, i, 1, g, 0.35, i); spray(S.top, b, from.x, from.y, 18 + 5 * i, 5 + i * 9, 88, 380, 1.15); q(S.over, K.GLOW, from.x, from.y, 60, 50, 0, 0.8, g, 0.5);
      // what he made flies out of the sparks to its place
      const v = eOut(seg(b, 0, FLY)); if (v < 1) for (let k = 1; k < 8; k++) { const u = eOut(seg(b - k * 13, 0, FLY)); q(S.under, K.GLOW, lerp(from.x, c.x, u), lerp(from.y, c.y, u), 46 - 4 * k, 46 - 4 * k, 0, 0.6, 0.45 * (1 - k / 8), 0.42, k); }
      const e = b - FLY + 40; if (e > 0) { const G = Math.exp(-e * 0.008); q(S.under, K.GLOW, c.x, c.y, 130, 140, 0, 0.55, G, 0.42); spray(S.over, e, c.x, c.y, 18, 41 + i * 7, 64, 420, 1, 1.35); }
    });
  },
  pose(t, who, p, at) {
    if (who === 'me') { let k = 0; for (const h of MAKE) k += bell(t, h - 4, h + 20, h + 130); p.s = 1 - 0.07 * k; p.y = 5 * k; p.x = 2 * k; }
    const i = ['o0', 'o1', 'o2'].indexOf(who);
    if (i >= 0) { const b = t - MAKE[i]!, v = eOut(seg(b, 0, FLY)), c = at[who]!, m = at.me!; p.a = sst(0, 50, b); p.x = (m.x - c.x) * (1 - v); p.y = (m.y - 30 - c.y) * (1 - v) - 26 * Math.sin(v * Math.PI); p.s = 0.22 + 0.78 * v + 0.09 * bell(b, FLY - 60, FLY + 30, FLY + 190); p.rot = (1 - v) * (i - 1 || 0.5) * 2.2; }
  },
};

// ───────────── 9. WARLORD. You summon a minion in combat: one of his wolves joins it ─────────────
const RUN = { off: 230, in: 690 } as const;
const warlord: Act = {
  end: 1450, hits: { sum: [RUN.in] },
  draw(t, _s, at) {
    const m = at.me!, c = at.sum!, b = t - RUN.in;
    use('gold'); lit(m, t - 60, 320); thump(c, t - 120);
    // out of his card, along the lane above the row, and into the new one
    const v = seg(t, RUN.off, RUN.in), u = v * v * (3 - 2 * v) * 0.4 + v * 0.6, X = lerp(m.x - 20, c.x + 8, u), Y = m.y - 20 - 82 * Math.sin(Math.min(1, u * 1.02) * Math.PI) ** 0.62, side = c.x < m.x;
    if (v > 0 && v < 1) {
      const step = Math.sin(t * 0.034), fr = step > 0 ? 'wolf1' : 'wolf2', a = sst(0, 0.14, v) * (1 - 0.5 * sst(0.9, 1, v)), dive = sst(0.72, 1, u);
      for (let k = 1; k < 9; k++) { const s = seg(t - k * 14, RUN.off, RUN.in), w = s * s * (3 - 2 * s) * 0.4 + s * 0.6; if (s > 0) q(S.over, K.GLOW, lerp(m.x - 20, c.x + 8, w), m.y - 20 - 82 * Math.sin(Math.min(1, w * 1.02) * Math.PI) ** 0.62, 40 - 3.6 * k, 28 - 2.6 * k, 0, 0.6, 0.45 * (1 - k / 9), 0.42, k); }
      S.prop(2, fr, X, Y + 5 * Math.abs(step), 178 * (0.55 + 0.45 * sst(0, 0.25, v)) * (1 - 0.42 * dive), { flip: side, rot: (side ? -1 : 1) * (0.55 * dive - 0.35 * sst(0.2, 0, u)), lift: 16 + 8 * Math.abs(step), alpha: a, flash: 0.15 + 0.6 * dive });
      spray(S.under, (t - RUN.off) % 120, X + (side ? 40 : -40), Y + 22, 5, 9 + Math.floor((t - RUN.off) / 120) * 5, 26, 200, 0.8, 0, side ? 0 : Math.PI, 1.2, 8);
    }
    if (b > 0) {
      take(c, b, 7, 1.35);
      S.poly('new', OVAL, { x: c.x, y: c.y, sx: 1 + 0.2 * eOut(b / 300), sy: 1 + 0.2 * eOut(b / 300), wash: WASH.gold, amount: 1, alpha: 0.75 * (1 - sst(20, 330, b)) });
      // it howls: three short calls off the top of the card
      for (let i = 0; i < 3; i++) { const p = seg(b, 90 + i * 90, 480 + i * 90); if (p > 0 && p < 1) q(S.under, K.SHOCK, c.x, c.y, 60 + 60 * eOut(p), 77 + 58 * eOut(p), 0, 0.75, (0.85 - 0.2 * i) * (1 - p) ** 1.3, 0.4, i + 3, 0.04, 0.1, 0.1); }
    }
  },
  pose(t, who, p) {
    if (who === 'sum') { const l = seg(t, 0, 130), b = t - RUN.in; p.a = sst(0, 0.4, l); p.s = (0.7 + 0.3 * back(l, 1.6)) * (b > 0 ? 1 + 0.2 * Math.sin(Math.PI * seg(b, 0, 260)) - 0.05 * ring(b - 260, 0.024, 0.011) * (b > 260 ? 1 : 0) : 1); p.y = b > 0 ? -9 * Math.sin(Math.PI * seg(b, 0, 260)) : 0; p.x = b > 0 ? -7 * Math.exp(-b * 0.02) : 0; }
    if (who === 'me') { const g = bell(t, 90, RUN.off, 420); p.s = 1 + 0.07 * g; p.rot = -0.05 * g; }
  },
};

// ───────────── 10. GEM BARON. You cast a spell: he knocks a Ruby loose ─────────────
const VEIN = { cast: 160, swing: 330, top: 500, set: 660 } as const;
const gembaron: Act = {
  end: 1250, hits: { a1: [VEIN.cast], me: [VEIN.set] },
  draw(t, _s, at) {
    const m = at.me!, c = at.a1!, h = at.hand!, b = t - VEIN.swing;
    use('star'); const s = eIO(seg(t, -60, VEIN.cast)); if (s < 1 && t > -60) { S.prop(2, 'pic_spell', lerp(h.x, c.x, s), lerp(h.y, c.y, s), lerp(88, 60, s), { lift: 24 * (1 - s), alpha: sst(-60, 0, t) }); comet(t, -60, VEIN.cast, h, c, 24, 0.9, 2); } take(c, t - VEIN.cast, 4, 0.75);
    // one swing of the pick at the rim of his own card
    use('gold'); lit(m, t - 90, 260);
    const inn = back(seg(t, 130, 230), 1.4), sw = seg(t, 250, VEIN.swing) ** 2.2, off = sst(VEIN.swing + 90, VEIN.swing + 230, t);
    if (inn > 0 && off < 1) S.prop(2, 'pick', m.x + 92, m.y + 26, 104 * inn, { ax: 0.9, ay: 0.9, rot: lerp(0.75, -0.18, sw) + 0.1 * bell(b, 0, 30, 150), lift: 8 + 26 * (1 - sw), alpha: Math.min(1, inn * 2) * (1 - off), flash: 0.45 * bell(b, -15, 15, 130) });
    use('ruby');
    if (b > 0) {
      const X = m.x + 12, Y = m.y - 44, g = Math.exp(-b * 0.013); q(S.top, K.STAR, X, Y, 84 * g, 84 * g, 0.3, 1, g, 0.35, 4); spray(S.top, b, X, Y, 18, 8, 72, 360, 1.1, 0, -Math.PI / 2, 2.6);
      // the Ruby jumps out, turns over once in the air, and drops into him
      const up = eOut(seg(t, VEIN.swing, VEIN.top)), dn = seg(t, VEIN.top, VEIN.set) ** 2, z = t < VEIN.top ? lerp(18, 58, up) : lerp(58, 34, dn), x = lerp(X, m.x, seg(t, VEIN.swing, VEIN.set)), y = t < VEIN.top ? lerp(Y, Y - 40, up) : lerp(Y - 40, m.y + 6, dn), tn = Math.cos(seg(t, VEIN.swing, VEIN.set) * TAU);
      if (t < VEIN.set) { q(S.over, K.GLOW, x, y, z * 1.05, z * 1.05, 0, 0.6, 0.85, 0.42); S.prop(2, 'ruby', x, y, z * (0.35 + 0.65 * Math.abs(tn)), { h: z, lift: 10 + 26 * up * (1 - dn), rot: 0.4 * tn, flash: 0.35 * (1 - Math.abs(tn)) }); }
    }
    take(m, t - VEIN.set, 14, 0.95);
  },
  pose(t, who, p) { if (who === 'a1') bounce(p, t, VEIN.cast, 0.8); if (who === 'me') { const b = t - VEIN.swing; p.s = 1 - 0.07 * bell(b, -6, 22, 150); p.x = -4 * bell(b, -6, 22, 150); p.rot = -0.04 * bell(b, -6, 22, 170); bounce(p, t, VEIN.set); } },
};

// ───────────── 11. INNKEEPER. Every 4 Gold: a round for everyone ─────────────
const ROUND = { up: 270, slam: 420, land: 700, gap: 45 } as const;
const innkeeper: Act = {
  end: 1500, hits: { me: [ROUND.slam + 60], a1: [ROUND.land], a3: [ROUND.land], a0: [ROUND.land + ROUND.gap], a4: [ROUND.land + ROUND.gap] },
  draw(t, _s, at) {
    const m = at.me!, b = t - ROUND.slam, coin = at.gold!;
    use('ale');
    // the Gold you spent goes to him
    const cv = eIO(seg(t, -40, 170)); if (cv > 0 && cv < 1) { S.prop(2, 'coin', lerp(coin.x, m.x + 10, cv), lerp(coin.y, m.y, cv) - 50 * Math.sin(cv * Math.PI), 34, { lift: 20 }); q(S.over, K.GLOW, lerp(coin.x, m.x + 10, cv), lerp(coin.y, m.y, cv) - 50 * Math.sin(cv * Math.PI), 26, 26, 0, 0.6, 0.6, 0.42); }
    lit(m, t - 120, 260);
    // up goes the mug, down it comes, and the ale goes to every one of your minions
    const up = back(seg(t, 120, ROUND.up), 1.3), dn = seg(t, ROUND.up + 50, ROUND.slam) ** 2.4, off = sst(760, 940, t), hop = b > 0 ? 7 * Math.abs(Math.sin(b * 0.02)) * Math.exp(-b * 0.012) : 0;
    if (up > 0 && off < 1) { const z = 92 * up * (1 + 0.24 * bell(t, ROUND.up - 60, ROUND.up + 60, ROUND.slam)) * (1 + 0.05 * bell(b, 0, 20, 120)); S.prop(2, 'mug', m.x + 8, m.y - 4 - 24 * up * (1 - dn) - hop, z, { h: z * 1.06 * (1 - 0.13 * bell(b, -4, 18, 120)), rot: -0.14 * up * (1 - dn) + 0.09 * Math.sin(b * 0.03) * (b > 0 ? Math.exp(-b * 0.012) : 0), lift: 38 * up * (1 - dn) + 5, alpha: Math.min(1, up * 2) * (1 - off), flash: 0.3 * bell(b, -10, 14, 120) + 0.4 * off }); }
    if (b > 0) {
      const g = Math.exp(-b * 0.009); q(S.top, K.GLOW, m.x + 4, m.y - 40, 70, 40, 0, 0.8, g, 0.45); spray(S.top, b, m.x + 4, m.y - 42, 30, 6, 86, 460, 1.3, 0, -Math.PI / 2, 2.8, 70); thump(m, b, 46, 60, 12);
      const w = clamp(b / 420); if (w < 1) q(S.under, K.SHOCK, m.x, m.y, 60 + 70 * eOut(w), 77 + 60 * eOut(w), 0, 0.75, 0.8 * (1 - w) ** 1.4, 0.4, 5, 0.05, 0.12, 0.2);
      for (const id of ['a0', 'a1', 'a3', 'a4']) {
        const c = at[id]!, h = innkeeper.hits[id]![0]!, a = ROUND.slam + 6, far = c.x - m.x, P = (u: number): readonly [number, number] => [m.x + 4 + (far - 4) * u, m.y - 44 + 44 * u - (36 + Math.abs(far) * 0.11) * Math.sin(u * Math.PI)];
        // a splash of ale: a thick bright arc, with foam at its head
        const v = seg(t, a, h), tail = Math.max(0, v - 0.45), dry = lerp(tail, 1, sst(h, h + 130, t)), al = sst(h + 140, h, t);
        if (al > 0) { thread(S.over, 17, (u) => P(lerp(dry, v, u)), 30, 0.95 * al, 3, t * 0.003, 0.36, 2); thread(S.over, 17, (u) => P(lerp(dry, v, u)), 13, 0.8 * al, 5, t * 0.004, 0.62, 2); }
        if (v < 1) for (let k = 0; k < 6; k++) { const [x, y] = P(Math.max(0, v - 0.035 * k)); q(S.top, K.PUFF, x + (R(k, 2) - 0.5) * 12, y + (R(k, 3) - 0.5) * 12, 19 - 1.6 * k, 18 - 1.6 * k, k, 0.98, 1 - 0.1 * k, 0.05, k, 0.08, 1, t * 0.001); }
        for (let k = 0; k < 7; k++) { const u = 0.12 + 0.8 * R(k, 61 + far), g = seg(t - lerp(a, h, u), 0, 300); if (g > 0 && g < 1) { const [x, y] = P(u); q(S.over, K.GLOW, x + (R(k, 4) - 0.5) * 46 * g, y + 8 + 50 * g * g, 6 - 3 * g, 7 - 3 * g, 0, 0.5, sst(1, 0.6, g), 0.1, k); } }
        const e = t - h; if (e > 0 && e < 520) for (let k = 0; k < 9; k++) { const p = seg(e, 0, 300 + 200 * R(k, 6)), an = Math.PI + (k / 8) * Math.PI; if (p < 1) q(S.over, K.PUFF, c.x + Math.cos(an) * (50 + 12 * p), c.y + Math.sin(an) * (64 + 12 * p) + 16 * p * p, 16 - 5 * p, 15 - 5 * p, k, 0.95, 0.9 * (1 - p), 0.12, k, 0.12 + 0.4 * p, 1, p * 0.2); }
        take(c, e, Math.round(c.x) % 50, 0.9);
      }
    }
    take(m, t - ROUND.slam - 60, 8);
  },
  pose(t, who, p) { const h = innkeeper.hits[who]?.[0]; if (h && who !== 'me') { bounce(p, t, h, 1.1); p.rot = t > h ? 0.045 * Math.sin((t - h) * 0.026) * Math.exp(-(t - h) * 0.008) : 0; } if (who === 'me') { const b = t - ROUND.slam; p.s = 1 - 0.1 * bell(b, -6, 24, 200); p.y = 5 * bell(b, -6, 24, 200); } },
};

// ───────────── 12. WORLD EATER. Another minion Consumes one: he bites off the same again ─────────────
const EAT = { grab: 60, in: 420, peel: 150, bite: 640 } as const;
const worldeater: Act = {
  end: 1450, hits: { a0: [EAT.in], me: [EAT.bite + 40] },
  draw(t, _s, at) {
    const m = at.me!, f = at.food!, e = at.a0!, b = t - EAT.bite;
    use('maw');
    comet(t, EAT.grab, EAT.in, f, e, 20, 1, 2); take(e, t - EAT.in, 6, 0.9);
    // a golden share of the meal tears off and goes to him instead
    use('gold'); const v = seg(t, EAT.peel, EAT.bite), u = v * v * (3 - 2 * v), x = lerp(f.x, m.x, u), y = lerp(f.y, m.y, u) - 26 * Math.sin(u * Math.PI), z = 0.92 - 0.42 * sst(0.45, 1, u);
    if (v > 0 && v < 1) { comet(t, EAT.peel, EAT.bite, f, m, -10, 1.1, 8); q(S.back, K.GLOW, x, y, 78 * z, 92 * z, 0, 0.55, 0.85, 0.42); S.poly('old', OVAL, { x, y, sx: z, sy: z, rot: 0.5 * u, wash: WASH.gold, amount: 1, alpha: sst(0, 0.15, v), flash: 0.25 * bell(v, 0, 0.1, 0.35) }); rim(x, y, z, sst(0, 0.15, v), 3, 0.5 * u); }
    // the mouth in his belly opens, and shuts
    const op = back(seg(t, 260, 480), 1.1) * (1 - seg(t, EAT.bite - 70, EAT.bite) ** 2), al = sst(260, 340, t) * (1 - sst(EAT.bite + 330, EAT.bite + 480, t)), ch = b > 90 ? Math.abs(Math.sin((b - 90) * 0.021)) * (1 - sst(300, 380, b)) : 0, gap = 13 + 34 * op + 7 * ch;
    if (al > 0) {
      q(S.over, K.HOLE, m.x, m.y + 2, 46, 16 + gap * 0.75, 0, 0.55, 0.95 * al, 0, 9, 0.6 * op + 0.2 * ch, 1, t * 0.001);
      S.prop(2, 'jawbottom', m.x, m.y + gap, 104, { alpha: al, lift: 14, rot: 0.04 * ch, flash: 0.35 * bell(b, -8, 12, 120) }); S.prop(2, 'jawtop', m.x, m.y - gap - 4, 110, { alpha: al, lift: 16, rot: -0.04 * ch, flash: 0.35 * bell(b, -8, 12, 120) });
      q(S.under, K.GLOW, m.x, m.y, 108, 122, 0, 0.55, 0.8 * al, 0.42);
    }
    if (b > 0) { const g = Math.exp(-b * 0.011); q(S.top, K.STAR, m.x, m.y, 104 * g, 60 * g, 0, 1, g, 0.35, 3); spray(S.top, b, m.x, m.y, 24, 17, 82, 400, 1.15); }
    take(m, b - 40, 23, 1.1);
  },
  pose(t, who, p, at) {
    if (who === 'food') { const v = eIO(seg(t, EAT.grab, EAT.in)), f = at.food!, e = at.a0!; p.x = (e.x - f.x) * v; p.y = (e.y - f.y) * v; p.s = 1 - 0.75 * sst(0.3, 1, v); p.rot = -0.5 * v; p.a = 1 - sst(0.85, 1, v); }
    if (who === 'a0') bounce(p, t, EAT.in);
    if (who === 'me') { const b = t - EAT.bite; p.s = 1 + 0.06 * bell(t, 260, 480, EAT.bite) - 0.09 * bell(b, -10, 24, 140); if (b > 90) { p.s += 0.025 * Math.sin((b - 90) * 0.042) * (1 - sst(300, 380, b)); } if (b > 380) p.s += 0.08 * Math.sin(Math.PI * seg(b, 380, 600)); }
  },
};

export const ACTS: Readonly<Record<Legend, Act>> = { dragonslayer, king, undying, archmage, merchantprince, bard, avenger, inventor, warlord, gembaron, innkeeper, worldeater };
export function drawAct(id: Legend, t: number, s: Sheets, at: Seats): void { S = s; onSheets(s); if (t <= ACTS[id].end) ACTS[id].draw(t, s, at); }
/** Where a card is this frame, from its own seat (`x`, `y` are how far from it). */
export function actPose(id: Legend, t: number, who: string, at: Seats, p: Pose): Pose { p.x = p.y = p.rot = 0; p.s = p.sx = p.a = 1; ACTS[id].pose(t, who, p, at); return p; }
