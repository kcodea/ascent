/**
 * THE CORE'S OWN GIFTS (R-FX-CORE-GIFTS-01, owner 2026-12-28, the picks of "The Core at work", round 3). They ride the tribe buffs' engine, so
 * they play in the Shop, at End of Turn and in a fight, on both sides, once for the whole row, and each number waits for its own light.
 *  coreWave: its End of Turn, and whatever sets that off. Amber rolls out to the left (Attack), red to the right (Health).
 *  coreRally: blue energy to every ally, inside the pull back of the swing. coreEcho: one green light each, no fire.
 *  coreGlass: a Mirror Shard, to both neighbours. coreMirror: the Mirror Core copies a gain across. (The glass itself: `coreGlass.ts`.)
 *  coreGiant: Start of Combat, it hands its size to its neighbours.
 *  coreBorn: the Boundless Core's Echo and Rally on a minion that was summoned later. Nothing leaves the Core: the minion arrives in a crystal (`coreShell.ts`).
 * One light, one plain action; nothing shakes and nothing darkens. Pure: time in, pictures out.
 */
import { R } from '../../felFire/fireMesh';
import { SET, type TribeArt } from '../tribeArt';
import { clamp, type Curve, curve, eIO, farOf, glow, halo, lerp, type Node, perRow, PI, pulse, type Row, seg, sideOf, sst } from '../tribeKit';
import { type CardLight, K, type Pen } from '../tribeMesh';

/** One smooth rise and settle: no snap at either end. */
export const rise = (b: number, ms: number, top = 0.38): number => (b <= 0 || b >= ms ? 0 : b < ms * top ? eIO(b / (ms * top)) : 1 - eIO((b - ms * top) / (ms * (1 - top))));
/** A gain: a soft light on the card, never white. */
const lift = (l: CardLight, b: number, a = 0.42): void => { if (b < 0) return; l.flash = Math.max(l.flash, a * sst(0, 50, b) * Math.exp(-b * 0.0075)); l.tint = 3; };
const gain = (k: number): TribeArt['pose'] => ({ from: 0, to: 420, at: (b) => ({ s: 1 + k * rise(b, 420, 0.28), y: 0 }) });
/** The answer under an ally: a soft light and one quiet ring. */
function calm(e: Pen, b: number, c: Node, al: number, far: number): void {
  if (b < 0 || b > 760) return;
  halo(e, c, 1.6, 0.42, 0.62 * al * sst(0, 70, b) * (1 - eIO(seg(b, 120, 760))));
  pulse(e, b, c, far, 620, 0.8 * al, { w: 0.042, trail: 0.22, heat: 0.72 });
}
/** A low arc along the row on the side of the middle of the table, from the giver's rim to the ally's. */
function fan(A: Node, B: Node, ln: number, h: number): Curve {
  const D = Math.abs(B.x - A.x), s = Math.sign(B.x - A.x), n = clamp((D - 180) / 180), r = lerp(22, 150, n) * h + Math.max(0, D / 180 - 2) * 26;
  return curve([[A.x + s * lerp(56, 26, n), A.y + ln * lerp(14, 70, n)], [lerp(A.x, B.x, 0.34), A.y + ln * (20 + r * 0.78)], [lerp(A.x, B.x, 0.7), B.y + ln * (20 + r * 0.8)], [B.x - s * lerp(48, 34, n), B.y + ln * lerp(14, 62, n)]], 40);
}
/** A soft stream of energy: a band of light that swells out along `P`, touches the end at `h`, then its tail follows it in. */
function stream(e: Pen, t: number, P: Curve, a: number, h: number, w: number, al: number, hold: number, lite: boolean): void {
  if (t < a || t > h + hold + 200) return;
  const u = eIO(seg(t, a, h)), v = eIO(seg(t, a + hold, h + hold + 120)), k = al * sst(a, a + 110, t) * (1 - sst(h + hold - 60, h + hold + 200, t));
  if (u - v < 0.01 || k < 0.01) return;
  const L = P.len * (u - v), n = Math.max(4, Math.min(lite ? 14 : 26, Math.ceil(L / (w * 0.5)))), f = clamp(L / (n * w * 0.5));
  for (let i = 0; i < n; i++) {
    const q = (i + 0.5) / n, s = lerp(v, u, q), [x, y] = P.at(s), g = Math.sin(PI * q ** 1.35) * 0.75 + 0.25 * q, r = w * (0.75 + 0.75 * g) * (1 + 0.14 * Math.sin(s * 14 - t * 0.014)), z = P.ang(s);
    e.q(K.GLOW, x, y, r * 2.1, r * 1.5, z, 0.46, 0.34 * k * g * f, 0.6);
    e.q(K.GLOW, x, y, r * 1.05, r * 0.62, z, 0.86, 0.5 * k * g * f, 0.5);
  }
  if (lite) return;
  for (let i = 0; i < 7; i++) {
    const q = ((i + 0.5) / 7 + t * 0.0009) % 1, s = lerp(v, u, q), [x, y] = P.at(s), z = P.ang(s) + PI / 2, d = (R(i, 5) - 0.5) * w * 1.5;
    glow(e, x + Math.cos(z) * d, y + Math.sin(z) * d, 3 + 3 * R(i, 6), 0.95, 0.7 * k * Math.sin(PI * q), 0.5);
  }
}
/** A wide soft front of light that rolls along under the row, away from the Core. */
function rollWave(e: Pen, b: number, S: Node, s: number, v: number, to: number, al = 1): void {
  if (b <= 0 || b > to) return;
  const x = S.x + s * (50 + b * v), a = al * sst(0, 90, b) * (1 - sst(to - 200, to, b)), g = 0.45 + 0.55 * sst(0, 160, b), h = 150 * g;
  e.q(K.GLOW, x - s * 62, S.y, 120 * g, h * 1.05, 0, 0.42, 0.36 * a * sst(110, 240, b), 0.6);
  e.q(K.GLOW, x - s * 20, S.y, 64 * g, h * 1.1, 0, 0.68, 0.7 * a * sst(40, 170, b), 0.5);
  for (const [d, w, k] of [[0, 13, 1], [26, 8, 0.5]] as const) {
    e.start();
    for (let q = 0; q <= 18; q++) {
      const u = (q / 18 - 0.5) * 2, A = u * 1.15;
      e.pt(x - s * d + s * (Math.cos(A) - 1) * 95 * g, S.y + Math.sin(A) * h * 1.08, w * g * Math.cos(u * 1.5) ** 0.6, q / 18);
    }
    e.thread(0.95, a * k, 0.2 + d * 0.01);
  }
}
const fans = (h: number): ((X: Row) => Curve[]) => perRow((X) => X.T.map((c) => fan(X.S, c, X.ln, h)));

// ───────────── End of Turn ─────────────
const WAVE = 150, SPEED = 1.35;
const sideSet = (d: number): number => (d < 0 ? SET.gold : SET.crimson);
export const coreWave: TribeArt = {
  set: SET.gold,
  side: sideSet,
  draw(e, t, X) {
    for (const d of [-1, 1]) {
      const L = sideOf(X, d);
      if (!L.length) continue;
      e.set = sideSet(d);
      e.on(X.S);
      halo(e, X.S, 1.75, 0.5, 0.7 * rise(t, 640, 0.35));
      e.along(X);
      rollWave(e, t - WAVE, X.S, d, SPEED, farOf(L) / SPEED + 210);
      for (const c of L) { e.on(c); calm(e, t - c.hit, c, 0.8, 1.36); }
    }
  },
  ally(l, b) { lift(l, b); },
  pose: gain(0.13),
  src: { to: 620, at: (t) => 1 + 0.1 * rise(t, 620) },
};

// ───────────── Rally ─────────────
const blue = fans(1);
export const coreRally: TribeArt = {
  set: SET.sapphire,
  draw(e, t, X) {
    const P = blue(X);
    e.on(X.S);
    halo(e, X.S, 1.95, 0.52, 0.95 * rise(t + 60, 600));
    X.T.forEach((c, i) => {
      e.between(X.S, c); stream(e, t, P[i]!, 0, c.hit, 25, 0.9, 110, X.lite);
      e.on(c); calm(e, t - c.hit, c, 0.85, 1.34);
    });
  },
  ally(l, b) { lift(l, b); },
  giver(l, t) { l.flash = 0.34 * rise(t + 40, 460); l.tint = 3; },
  pose: gain(0.13),
  src: { to: 0, at: () => 1 }, // the swing moves it
};

// ───────────── Echo ─────────────
const NEAR = 260, FAR_GO = 160, green = fans(0.9);
export const coreEcho: TribeArt = {
  set: SET.beast,
  draw(e, t, X) { for (const c of X.T) { e.on(c); calm(e, t - c.hit, c, 0.9, 1.34); } },
  over(e, t, X) {
    const { S } = X, P = green(X), k = sst(-60, 110, t) * (1 - sst(FAR_GO + 90, FAR_GO + 300, t));
    e.on(S);
    if (k > 0) { // the point its light hangs in
      const z = S.k * (1 + 0.4 * seg(t, FAR_GO, FAR_GO + 280));
      glow(e, S.x, S.y, 104 * z, 0.36, 0.34 * k, 0.7); glow(e, S.x, S.y, 60 * z, 0.62, 0.6 * k); glow(e, S.x, S.y, 26 * z, 1, 0.95 * k, 0.4);
    }
    X.T.forEach((c, i) => {
      const go = c.gap > 260 ? FAR_GO : NEAR, h = c.hit;
      e.between(S, c);
      stream(e, t, P[i]!, go, h, 27, 1, 100, X.lite);
      const a = sst(go + 70, go + 170, t) * (1 - sst(h - 60, h + 110, t));
      if (a > 0) { const [x, y] = P[i]!.at(eIO(seg(t, go, h))); glow(e, x, y, 46, 0.5, 0.55 * a, 0.65); glow(e, x, y, 20, 0.92, 0.8 * a, 0.5); }
    });
  },
  ally(l, b) { lift(l, b); },
  pose: gain(0.15),
  src: { to: 0, at: () => 1 },
};

// ───────────── Mirror: the Shard, and the awakened copy ─────────────
/** Both sides move as one picture and its reflection. */
const twin: TribeArt['pose'] = { from: -60, to: 460, at: (b) => ({ s: 1 + 0.12 * rise(b, 420, 0.28), y: 0, lean: 0.05 * rise(b + 60, 520, 0.3) }) };
/** The glass is over the Core's face from `on` to `off` (ms), and `off` + 220 it is gone. */
export const GLASS = { shard: { on: 20, off: 760 }, copy: { on: 60, off: 640 } } as const;
export const coreGlass: TribeArt = {
  set: SET.silver,
  draw(e, t, X) {
    e.on(X.S);
    halo(e, X.S, 1.7, 0.6, 0.75 * rise(t - 130, 700));
    e.along(X);
    for (const d of [-1, 1]) if (sideOf(X, d).length) rollWave(e, t - 320, X.S, d, 0.95, 440);
    for (const c of X.T) { e.on(c); calm(e, t - c.hit, c, 0.95, 1.5); }
  },
  ally(l, b) { lift(l, b); l.glint = b > -100 && b < 320 ? lerp(-0.3, 1.4, seg(b, -100, 320)) : -9; },
  glass: 'shard',
  pose: twin,
  src: { to: 1000, at: (t) => 1 + 0.1 * rise(t, 1000, 0.3) },
};
/** Where the gain came from: the minion on the other side, as far from the Core as this one. */
const across = perRow((X) => X.T.map((c) => fan({ ...c, x: 2 * X.S.x - c.x }, X.S, X.ln, 0.35)));
export const coreMirror: TribeArt = {
  set: SET.silver,
  draw(e, t, X) {
    const P = across(X);
    e.along(X);
    X.T.forEach((c, i) => { stream(e, t, P[i]!, 0, 220, 22, 0.95, 90, X.lite); rollWave(e, t - 350, X.S, c.d, 0.95, 440); });
    e.on(X.S);
    halo(e, X.S, 1.7, 0.55, 0.7 * rise(t - 60, 640));
    for (const c of X.T) { e.on(c); calm(e, t - c.hit, c, 0.95, 1.5); }
  },
  ally(l, b) { lift(l, b); },
  glass: 'copy',
  pose: twin,
  src: { to: 860, at: (t) => 1 + 0.09 * rise(t, 860, 0.3) },
};

// ───────────── Giant, at the Start of Combat ─────────────
const near = fans(0.8), POUR = 150;
export const coreGiant: TribeArt = {
  set: SET.beast,
  draw(e, t, X) {
    e.on(X.S);
    halo(e, X.S, 1.75, 0.46, 0.9 * sst(0, 140, t) * (1 - sst(300, 600, t)));
    for (const c of X.T) {
      e.on(c);
      halo(e, c, 1.7, 0.46, 0.9 * sst(230, 400, t) * (1 - sst(630, 980, t)));
      pulse(e, t - c.hit, c, 1.42, 640, 0.7, { w: 0.05, trail: 0.34 });
    }
  },
  over(e, t, X) { const P = near(X); X.T.forEach((c, i) => { e.between(X.S, c); stream(e, t, P[i]!, POUR, c.hit, 40, 1, 130, X.lite); }); },
  ally(l, b) { l.flash = 0.32 * rise(b + 240, 720); l.tint = 3; },
  giver(l, t) { l.flash = 0.32 * rise(t, 440); l.tint = 3; },
  pose: { from: -230, to: 640, at: (b) => ({ s: 1 + 0.32 * rise(b + 230, 870, 0.36), y: 0 }) },
  src: { to: 520, at: (t) => 1 + 0.34 * rise(t, 520, 0.36) },
};

// ───────────── Boundless: a minion summoned after the Echo or Rally ─────────────
/** One ring in the Rally's blue and one in the Echo's green, as the crystal opens. */
export const coreBorn: TribeArt = {
  set: SET.sapphire,
  draw(e, t, X) {
    for (const c of X.T) {
      e.on(c);
      e.set = SET.sapphire; calm(e, t - c.hit, c, 0.9, 1.42);
      e.set = SET.beast; calm(e, t - c.hit - 60, c, 0.8, 1.28);
    }
  },
  ally(l, b) { lift(l, b); },
  shell: true,
  pose: gain(0.13),
  src: { to: 0, at: () => 1 },
};
