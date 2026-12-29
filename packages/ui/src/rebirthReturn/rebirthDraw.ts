/**
 * A REBIRTH'S DEATH AND RETURN, the picture (R-REBIRTH-FX-01, owner 2026-12-29: "do A, but add in the animation from C in white without the
 * numbers staying", then "looks good - build it"). The approved page's "Burns Back, white streams", in one colour on every minion.
 *
 *   BURN     the killing blow lights the card and it burns away, numbers and all, from its rim to one last ember
 *   REST     the ember waits there, breathing, for as long as the fight keeps it (an Echo may play in between)
 *   RETURN   the ember beats; white fire catches at both lower corners and runs up the two sides; the card grows back between them
 *   LAND     the streams meet at the top and it is whole, on the frame its beat starts: one strike of light from under the card
 *
 * Pure functions of time in CONCEPT PIXELS (a minion frame is `CARD_W` wide). `t` runs 0 to `hit`, stands at `rest` while the ember waits,
 * and goes on past `hit` once the body is back.
 */
import { K, R, type FireBuf, type Fuel, type StripPoint } from '../felFire/fireMesh';
import type { BodyPose } from './rebirthBody';

/** Rebirth's own colour, whoever wears it: white fire with a cold blue edge, clear of Rise's green and Ward's gold. */
export const REBIRTH_FUEL: Fuel = { ramp: ['#0d1433', '#3d55bd', '#9fb8ff', '#ecf2ff', '#ffffff'], dark: 'vec3(.02, .02, .05)', holy: true };
/** Ms at 1x. `rest`: where it stands while it waits; `gather`: how long the return takes from there; `glow`: the light it leaves. */
export const REBIRTH = { shut: 240, rest: 265, beat: 315, go: 345, meet: 590, hit: 605, gather: 340, glow: 760, /** The ember hangs this long at most when no return comes. */ hang: 6000, fade: 400, /** It cannot come back: the ember is out by then. */ leave: 640 } as const;

export interface Pt { x: number; y: number }
interface Fx { u: FireBuf; o: FireBuf }
const RX = 90, RY = 108, TAU = Math.PI * 2, G = REBIRTH;
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const seg = (t: number, a: number, b: number): number => { const x = (t - a) / (b - a); return x < 0 ? 0 : x > 1 ? 1 : x; };
const sst = (a: number, b: number, x: number): number => { const u = seg(x, a, b); return u * u * (3 - 2 * u); };
const eOut = (x: number): number => 1 - (1 - x) ** 3, eIn = (x: number): number => x * x * x, eIO = (x: number): number => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2);
const bump = (t: number, a: number, b: number): number => Math.sin(Math.PI * seg(t, a, b));
const glow = (e: FireBuf, x: number, y: number, w: number, h: number, heat: number, a: number, add: number): void => { if (a > 0.004) e.q(K.GLOW, x, y, w, h, 0, heat, a, add); };

function pulse(e: FireBuf, b: number, c: Pt, far: number, al: number, w: number, sd: number, ms = 340): void {
  if (b < 0 || b > ms) return;
  const p = b / ms, u = eOut(p), r = lerp(0.95, far, u) * 1.22;
  e.q(K.RING, c.x, c.y, RX * r, RY * r, 0, 0.66, al * (1 - sst(0.35, 1, u * 0.6 + p * 0.4)), 0.12, sd, w, 0.3, b * 0.0005);
}
/** The hit: all of it leaves the rim, under the card. */
function strike(e: FireBuf, b: number, c: Pt, sd: number, z: number, lite: boolean): void {
  if (b < 0 || b > G.glow) return;
  glow(e, c.x, c.y, 205 * z, 230 * z, 0.42, 0.8 * Math.exp(-b * 0.009) * sst(G.glow, 420, b), 0.55);
  pulse(e, b, c, 1 + 0.9 * z, 1, 0.15 * z, sd); pulse(e, b - 80, c, 1 + 0.6 * z, 0.6, 0.09 * z, sd + 3);
  const p = b / 460;
  if (p < 1) { const r = (2 + 0.7 * eOut(p)) * z; e.q(K.AURA, c.x, c.y, RX * r, RY * r, 0, 0.7, 1 - sst(0.2, 1, p), 0.35, sd * 0.1, 0, 1, b * 0.03); }
  const step = lite ? 2 : 1;
  for (let k = 0; k < 31; k += step) {
    const l = 240 + 260 * R(k, sd), u = b / l;
    if (u >= 1) continue;
    const a = R(k, sd + 1) * TAU, v = (160 + 330 * R(k, sd + 2)) * z, d = v * (1 - Math.exp(-b * 0.0085)), s = v * Math.exp(-b * 0.0085), w = (3 + 3.4 * R(k, sd + 3)) * (1 - 0.5 * u);
    e.q(K.SPARK, c.x + Math.cos(a) * (RX + d), c.y + Math.sin(a) * (RY + d), w * 2 + s * 0.13, w, a, 1 - 0.55 * u, sst(1, 0.55, u), 0.3, k);
  }
  for (let k = 0; k < 16; k += step) {
    const u = b / (420 + 260 * R(k, sd + 5));
    if (u >= 1) continue;
    const a = R(k, sd + 6) * TAU, r = 1.02 + 0.55 * eOut(u) * (0.4 + R(k, sd + 7)), w = (5 + 6 * R(k, sd + 8)) * (1 - u * 0.5) * 2.2;
    glow(e, c.x + Math.cos(a) * RX * r, c.y + Math.sin(a) * RY * r, w, w, 0.75, sst(0, 0.15, u) * (1 - u), 0.45);
  }
}
/** What drifts off it after the hit. */
function motes(e: FireBuf, b: number, c: Pt, sd: number): void {
  if (b < 0 || b > 560) return;
  for (let k = 0; k < 14; k++) {
    const u = (b - 60 * R(k, sd + 9)) / (560 * (0.5 + 0.45 * R(k, sd)));
    if (u <= 0 || u >= 1) continue;
    const a = R(k, sd + 1) * TAU, r = lerp(1, 1.7, eOut(u) * (0.35 + 0.65 * R(k, sd + 2))), w = 5 * (0.6 + R(k, sd + 3)) * (1 - 0.5 * u) * 2.2;
    glow(e, c.x + Math.cos(a) * RX * r, c.y + Math.sin(a) * RY * r, w, w, 0.8, sst(0, 0.14, u) * (1 - u), 0.45);
  }
}
// ── the two white streams: Edge Fire's burning ribbon, run up the card's sides ──
const N = 30;
const strip = (): StripPoint[] => Array.from({ length: N + 1 }, () => [0, 0, 0, 0, 0, 0, 0]);
const wide = strip(), core = strip(), at: Pt = { x: 0, y: 0 };
/** Up one side of the card (`s` -1 or 1): `u` 0 at its lower corner, 1 at the top. */
function road(c: Pt, s: number, u: number): Pt {
  const a = lerp(0.92, -Math.PI / 2 - 0.05, u), q = 1.03 + 0.17 * Math.sin(Math.PI * u);
  at.x = c.x + s * Math.cos(a) * RX * q; at.y = c.y + Math.sin(a) * RY * q;
  return at;
}
function comet(o: FireBuf, c: Pt, s: number, head: number, tail: number, w: number, al: number, sd: number, t: number, n: number): void {
  if (head - tail < 0.015 || al <= 0.01) return;
  for (let i = 0; i <= n; i++) {
    const v = i / n, a = wide[i]!, b = core[i]!, p = road(c, s, lerp(tail, head, v));
    a[0] = b[0] = p.x; a[1] = b[1] = p.y; a[2] = w * (0.12 + 0.88 * v ** 1.3) * (1 - 0.35 * sst(0.9, 1, v)); b[2] = a[2] * 0.36;
    a[3] = lerp(0.45, 1, v); b[3] = 1; a[4] = b[4] = al * sst(0, 0.18, v); a[5] = lerp(0.5, 0.02, v); b[5] = a[5] * 0.6; a[6] = b[6] = v;
  }
  o.strip(wide, n + 1, sd, 1.6, t * 0.004, 0.12); o.strip(core, n + 1, sd + 3, 2.2, t * 0.006, 0.1);
  if (head < 1) { const p = road(c, s, head); glow(o, p.x, p.y, w * 1.5, w * 1.5, 0.7, 0.55 * al, 0.5); glow(o, p.x, p.y, w * 0.7, w * 0.7, 1, al, 0.2); }
}

/** Whole again: a squeeze that settles, `b` ms after the hit. The card itself wears it (`rebirthFx.ts`). */
export const settle = (b: number): number => (b < 0 ? 1 : 1 + 0.1 * Math.exp(-b * 0.011) * Math.cos(b * 0.019));
/** …and how white hot it still is. */
export const heat = (b: number): number => (b < 0 ? 0 : 0.5 * Math.exp(-Math.max(0, b - 20) * 0.015) * (1 - sst(260, 340, b)));

/**
 * One frame. `t`: the clock above; `b`: ms since the death, which its sparks run on; `up`: which way the blow knocks it (1 down the screen,
 * -1 up, 0 not at all); `seen`: 1, or less while an ember nothing will light again goes out. `body` is filled in with the card's pose.
 */
export function drawRebirth(f: Fx, t: number, b: number, c: Pt, sd: number, up: number, seen: number, lite: boolean, body: BodyPose): void {
  const hit = t - G.hit, cl = seg(t, 0, G.shut) ** 0.8, gu = seg(t, G.go + 45, G.hit);
  const r = t < G.go + 45 ? lerp(1.62, -0.02, eIO(cl) * 0.6 + cl * 0.4) : lerp(-0.02, 1.72, eIn(gu) * 0.35 + gu * 0.65);
  if (hit < 0) {
    // the ember: always one light, from the front closing to the front opening
    const breath = 0.07 * Math.sin((b - G.rest) * 0.009) * sst(G.rest, G.rest + 60, b) * (1 - sst(G.rest, G.beat, t));
    const e = sst(105, G.shut, t) * (1 - sst(G.go + 40, G.go + 170, t)) * seen, z = 1 + breath + 0.8 * bump(t, G.beat - 45, G.go + 40) - 0.18 * bump(t, G.shut - 20, G.beat - 20) * (1 - sst(G.rest, G.rest + 200, b) * (t <= G.rest ? 1 : 0));
    glow(f.o, c.x, c.y, 96 * z, 108 * z, 0.36, 0.8 * e, 0.12); glow(f.o, c.x, c.y, 40 * z, 45 * z, 0.72, 0.9 * e, 0.3); glow(f.o, c.x, c.y, 19 * z, 21 * z, 1, e, 0.25);
    pulse(f.u, t - G.beat, c, 1.25, 0.5, 0.07, sd + 4, 260);
    glow(f.u, c.x, c.y, 172, 198, 0.42, (0.55 * (1 - e) * sst(0, 60, b) + 0.35 * e) * seen, 0.55);
    // what the fire throws off as it closes
    for (let q = 0; q < 46; q += lite ? 2 : 1) {
      const u = (b - 220 * R(q, sd)) / (230 + 170 * R(q, sd + 1));
      if (u <= 0 || u >= 1) continue;
      const a = R(q, sd + 2) * TAU, d = Math.min(1.2, Math.max(0.2, 1.25 - R(q, sd) * 0.9)) + 0.55 * eOut(u) * R(q, sd + 3);
      f.o.q(K.SPARK, c.x + Math.cos(a) * RX * d, c.y + Math.sin(a) * RY * d, 5 + 14 * (1 - u), 2.7 * (1 - 0.4 * u), Math.atan2(Math.sin(a) * RY, Math.cos(a) * RX), 0.95 - 0.4 * u, sst(0, 0.1, u) * sst(1, 0.5, u) * 0.9, 0.3, q);
    }
  } else glow(f.u, c.x, c.y, 172, 198, 0.42, 0.55 * (1 - sst(0, 200, hit)), 0.55);
  // the beat reaches the foot of the card, both corners catch, and they run up the sides and meet at the top
  const al = sst(G.go, G.go + 30, t) * (1 - sst(G.hit + 5, G.hit + 95, t)), lit = bump(t, G.go - 30, G.go + 150);
  if (t > G.go - 30 && t < G.hit + 400) for (const s of [-1, 1]) {
    const hd = seg(t, G.go, G.meet) ** 1.3, tl = seg(t, G.go + 150, G.hit + 70) ** 1.25, k = sd + (s + 1) * 1.5, foot = road(c, s, 0);
    glow(f.o, foot.x, foot.y, 60 * lit, 60 * lit, 0.6, 0.6 * lit, 0.3); glow(f.o, foot.x, foot.y, 26 * lit, 26 * lit, 1, 0.8 * lit, 0.2);
    comet(f.o, c, s, hd, tl, 62, al, k, t, N); comet(f.o, c, s, hd * 0.98, tl + (hd - tl) * 0.25, 30, al, k + 7, t * 1.3, 24);
    if (al > 0) for (let q = 0; q < 18; q += lite ? 2 : 1) {
      const v = R(q, sd + 40 + s), u = (t - lerp(G.go, G.meet, v ** 0.69)) / (150 + 170 * R(q, sd + 42));
      if (u <= 0 || u >= 1) continue;
      const p = road(c, s, v), a = Math.atan2((p.y - c.y) / RY, (p.x - c.x) / RX) - s * 0.5, d = 60 * eOut(u) * (0.4 + R(q, sd + 43));
      f.o.q(K.SPARK, p.x + Math.cos(a) * d, p.y + Math.sin(a) * d, 5 + 15 * (1 - u), 2.8, a, 1 - 0.3 * u, sst(1, 0.4, u), 0.3, q);
    }
  }
  strike(f.u, hit, c, sd + 20, 0.9, lite); motes(f.u, hit, c, sd + 30);
  // the card: knocked back and lit by the blow, burning in, growing out; from the hit on it is the real one, and only its heat is drawn
  const early = t < G.shut;
  body.x = c.x; body.y = c.y + (early ? up * 13 * sst(-8, 34, t) * Math.exp(-Math.max(0, t) * 0.01) : 0);
  if (hit >= 0) { body.s = settle(hit); body.mode = 2; body.r = 9; body.edge = 0; body.white = heat(hit); return; }
  body.s = early ? 1 - 0.05 * bump(t, -10, 130) : 1; body.mode = 1; body.r = r; body.edge = 1;
  body.white = early ? 0.25 * sst(-6, 14, t) * Math.exp(-Math.max(0, t - 14) * 0.012) : 0;
}
