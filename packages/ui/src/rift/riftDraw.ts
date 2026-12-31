import { RIFT_GEM as G, RIFT_LINE as LINE, RIFT_X0 as X0, RIFT_X1 as X1, MAX_RINGS, MAX_WOUNDS } from './riftShaders';
import type { Rgb, RiftEngine, Uniform } from './riftEngine';
import { clamp, cutAt, FIRST_X, jerk, lerp, LOOK, out3, popIn, pushAt, ringsAt, roll, seg, smooth, T_RIPS, T_SEALED, woundX, type Moment } from './riftTimeline';

/** What the rift looks like at one `Moment`. Nothing here keeps state: the same moment always draws the same picture. */
const hex = (n: number): Rgb => [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
const DEEP = hex(0x0f45e6), BLUE = hex(0x3da2ff), PALE = hex(0xe8fbff);
const PATH = new Float32Array(4 * 64);
const crackY = (x: number): number => LINE + (G.y - LINE) * smooth(clamp((((x - X0) / (G.x - X0)) * 127 - 104) / 13));
const wounds = new Float32Array(4 * MAX_WOUNDS);

/** The numbers the seam's formula runs on. The move into the fight can use the very same ones. */
export function seamUniforms(m: Moment): Record<string, Uniform> {
  const s = m.t + 1, p = m.push;
  wounds.fill(0);
  m.cut.wounds.slice(0, MAX_WOUNDS).forEach((w, i) => wounds.set(w, i * 4));
  const crack = 1500 * jerk((m.t + 1) / 0.26);
  return {
    uT: m.T, uS: s, uBeat: m.beat, uAct: m.act, uWid: Math.max(0, LOOK.pulseWidth / 2 - 5.2 * LOOK.thin) / 55, uThin: 5.2 * LOOK.thin, uBig: LOOK.finalWidth / 100,
    uBk: m.rush ? 1 : s < 1 ? popIn(s) : 1 - 0.72 * smooth(clamp(m.z / 0.28)), uHd: Math.max(0, m.z - 0.3), uIn: smooth(clamp(s * 30)), uStr: LOOK.strength,
    uWisp: LOOK.wisp, uSwl: LOOK.swirl, uRag: LOOK.torn, uDeep: LOOK.deep, uSta: LOOK.stars, uPkH: LOOK.peakH, uPkN: LOOK.peakN, uRpl: LOOK.sway, uFlo: LOOK.flow, uThR: LOOK.thinRipple, uRch: LOOK.rich, uEdg: LOOK.edge,
    uPn: p ? p.n : 0, uPf: p ? p.f : -1, uPN: 5, uPg: LOOK.tickPulse * (1 - m.hold), uWd: m.cut.wd, uPa0: p ? pushAt(p.n) : 0, uPa1: p ? pushAt(p.n + 1) : 1, uPx: woundX(p ? p.n : 0), uSl: m.cut.sealed,
    uWn: wounds, uCk: m.rush || m.t >= 0 ? [943, 5000] : [FIRST_X, crack], cA: DEEP, cB: BLUE, cC: PALE,
  };
}

/** A thread that curls as it runs, into PATH. Returns how many numbers it wrote. */
function curl(x: number, y: number, a: number, len: number, turn: number, k: number, w: number, T: number, sd: number, light: number): number {
  const n = 22, st = len / n; let c = 0;
  for (let i = 0; i <= n * k; i++) {
    const u = i / n, v = i / (n * k);
    PATH[c++] = x; PATH[c++] = y; PATH[c++] = w * (1 - v) ** 0.7 + 0.9; PATH[c++] = Math.min(1, (1 - v) * 6 + 0.25) * light;
    a += turn * (0.02 + 0.52 * u ** 2.2) + Math.sin(T * 0.9 + sd + u * 4) * 0.012; x += Math.cos(a) * st; y += Math.sin(a) * st;
  }
  return c;
}

/** Light motes that leave the seam and are drawn into the gem on a curl. */
function motes(e: RiftEngine, m: Moment): void {
  const n = Math.round(56 * LOOK.sparks);
  for (let i = 0; i < n; i++) {
    const tb = -0.2 + ((i + roll(i, 2)) / n) * 20.2, dur = lerp(2.6, 1, clamp(tb / 20)) * (0.7 + 0.6 * roll(i, 1)), k = ((m.rush ? m.now : Math.min(m.t, 20.4)) - tb) / dur;
    if ((m.rush && tb > m.rush.from) || k < 0 || k >= 1) continue;
    const D = cutAt(clamp(tb, 0, 20)), sx = (D.wd > 0.05 ? lerp(X0, X1 - 6, roll(i, 79)) : D.land) + (roll(i, 3) - 0.5) * 26, sy = LINE + (roll(i, 4) - 0.5) * 26, sg = roll(i, 5) > 0.5 ? 1 : -1;
    const at = (q: number): [number, number] => { const z = q * q * (0.35 + 0.65 * q), s = 1 - z, a = sg * 2.2 * Math.exp((-Math.abs(sx - G.x) * s) / 95), dx = (sx - G.x) * s, dy = (sy - G.y) * s + sg * Math.sin(q * 3.14) * (18 + 60 * roll(i, 6)) + Math.sin(q * 9 + i) * 5 * (1 - q); return [G.x + dx * Math.cos(a) - dy * Math.sin(a), G.y + dx * Math.sin(a) + dy * Math.cos(a)]; };
    const [x, y] = at(k), [x1, y1] = at(k - 0.02), al = (1 - m.hold) * Math.min(1, k * 8) * Math.min(1, (1 - k) * 10) * 0.75, v = Math.hypot(x - x1, y - y1), z = 1.4 + 2.2 * roll(i, 7);
    e.q(0, x, y, z * 3.4, z * 3.4, 0, BLUE, al * 0.8);
    e.q(1, x, y, z * 1.5 + Math.min(v * 0.7, 9), z * 1.15, Math.atan2(y - y1, x - x1), PALE, al);
  }
}

/** Where the beam meets the table, and what every rip throws out of the crack. */
function landing(e: RiftEngine, m: Moment): void {
  if (m.z > 0.1 && !m.rush) return;
  const x = m.cut.land, y = crackY(x), b = m.cut.on * (m.t > T_SEALED ? 1 - smooth(clamp((m.t - T_SEALED - 0.06) / 0.12)) : 1) * (1 - m.hold);
  if (b > 0.01) {
    e.q(0, x, y, 78, 62, 0, BLUE, b * (0.75 + 0.5 * m.beat)); e.q(0, x, y, 24, 20, 0, PALE, b * 1.2); e.q(2, x, y, 110, 34, 0, PALE, b * 0.55);
    for (let i = 0; i < 20 * LOOK.sparks; i++) { const l = 0.35 + 0.4 * roll(i, 61), c = m.t / l + roll(i, 62), q = ((c % 1) + 1) % 1, cy = Math.floor(c), an = roll(i + cy * 31, 63) * 6.283, d = 12 + (34 + 60 * roll(i + cy * 17, 64)) * out3(q); e.q(1, x + Math.cos(an) * d, y + Math.sin(an) * d * 0.8, 3 + 7 * (1 - q), 1.5, an, PALE, b * (1 - q) ** 1.4); }
  }
  if (!m.rush) {
    if (m.t < 0.4) tear(e, m, FIRST_X, m.t + 0.95, 1, 0);
    for (let s = Math.max(T_RIPS, Math.floor(m.t) - 1); s <= Math.min(19, Math.floor(m.t)); s++) tear(e, m, woundX(s - T_RIPS), m.t - s, 0.55 + (0.45 * (s - T_RIPS)) / 4, s + 1);
  } else tear(e, m, FIRST_X, m.rush.tau, 0.8, 0);
  // one long wisp a second leaves the beam's tip
  const wisp = LOOK.wisp * 0.6 * (1 - m.hold);
  for (let s = Math.max(1, Math.floor(m.now) - 2); wisp > 0.001 && s <= Math.min(m.rush ? m.rush.from - 0.001 : 19, Math.floor(m.now)); s++) {
    const a = m.now - s, k = a / 2.8, D = cutAt(s + 0.3);
    if (k >= 1 || a < 0 || D.on < 0.1) continue;
    const sg = s % 2 ? 1 : -1, r = roll(s, sg + 5), f = Math.sin(Math.min(1, k * 5) * 1.571) * (1 - k) ** 1.5 * wisp;
    const c = curl(D.land, crackY(D.land) + sg * (3 + 16 * k), 3.1416 + sg * (0.5 + 0.3 * r), 150 + 110 * r, sg * (0.9 + 0.5 * r) * (0.5 + 0.8 * k) * lerp(0.4, 1, LOOK.swirl), out3(clamp(a / 0.95)), 24, m.T, s * 1.7 + sg, f);
    if (c < 12) continue;
    for (let q = 0; q < c / 4; q++) PATH[q * 4 + 2]! *= Math.min(1, 0.15 + q * 0.14);
    e.strip(PATH, c, PALE, s, 0, 1, 0.12, 0.3, 0.5);
    for (let q = 0; q < c / 4; q++) PATH[q * 4 + 3]! *= Math.min(1, q * 0.2);
    e.strip(PATH, c, BLUE, s + sg, 34, 0.15, 0.9 + 1.3 * k, 1.5);
  }
}
/** One rip: a flash along the crack, sparks thrown out sideways, a few loose threads curling away. `sd` 0 = the first, big one. */
function tear(e: RiftEngine, m: Moment, x0: number, a: number, g: number, sd: number): void {
  if (a <= 0 || a > 1.3) return;
  const y0 = crackY(x0), h = Math.exp(-a * 9), big = sd ? 1 : 2.4, q1 = 1 - m.hold;
  e.q(0, x0, y0, 90 * big, 46, 0, BLUE, h * g * 1.1); e.q(2, x0, y0, 150 * big, 40, 0, PALE, h * g);
  for (let i = 0; i < (sd ? 26 : 64) * LOOK.sparks; i++) {
    const l = 0.28 + 0.45 * roll(i, sd + 61), q = (a - roll(i, sd + 60) * 0.07 * big) / l; if (q <= 0 || q >= 1) continue;
    const up = i % 2 ? 1 : -1, x = x0 + (roll(i, sd + 62) - 0.5) * (sd ? 210 : 1050), an = up * (1.571 + (roll(i, sd + 63) - 0.5) * 1.5), d = 8 + (30 + 85 * roll(i, sd + 64)) * g * out3(q);
    e.q(1, x + Math.cos(an) * d, crackY(x) + Math.sin(an) * d, 4 + 11 * (1 - q), 1.6, an, PALE, (1 - q) ** 1.3 * q1);
  }
  for (let i = 0; i < (sd ? 5 : 12); i++) {
    const k = (a - i * 0.012) / (0.8 + 0.6 * roll(i, sd)); if (k <= 0 || k >= 1) continue;
    const up = i % 2 ? 1 : -1, x = x0 + (roll(i, sd + 40) - 0.5) * (sd ? 190 : 1000), f = (1 - k) ** 1.5 * g * Math.min(1, k * 14) * q1;
    const c = curl(x, crackY(x) + up * 5, up * (0.9 + 0.9 * roll(i, sd + 3)), 60 + 80 * roll(i, sd + 9), up * (0.8 + 1.1 * roll(i, sd + 5)) * (0.6 + 0.6 * k), out3(clamp(k * 2.4)), 13, m.T, i + sd, f);
    if (c < 12) continue;
    e.strip(PATH, c, BLUE, i, 34, 0.15, 1, 0.8); e.strip(PATH, c, PALE, i, 0, 1, 0, 0.7, 1.4);
  }
}

/** Round the button's frame: its glow, and the burst and slow smoke of 0:00. */
function gemRing(e: RiftEngine, m: Moment): void {
  const s = LOOK.strength, a = m.t - 20.36;
  e.q(0, G.x, G.y, 150 + 70 * m.P, 150 + 70 * m.P, 0, BLUE, (0.1 + 0.34 * m.P * m.P + 0.28 * m.beat * (0.4 + m.P)) * s * smooth(clamp(m.t + 1)));
  if (a <= 0) return;
  const k = a / 1.1, al = Math.max(0, 1 - k) ** 1.6;
  e.q(0, G.x, G.y, 260, 260, 0, BLUE, Math.exp(-a * 6) * 0.9);
  if (k < 1) for (let i = 0; i < 2; i++) { const r = 60 + (400 - i * 120) * out3(k); e.q(5, G.x, G.y, r / 0.6, r / 0.6, a * (1.6 - i * 2.8), i ? [lerp(BLUE[0], PALE[0], 0.4), lerp(BLUE[1], PALE[1], 0.4), lerp(BLUE[2], PALE[2], 0.4)] : BLUE, al * 0.72, 0, 0, 3 + i * 4); }
  for (let i = 0; i < 42 * LOOK.sparks; i++) { const q = a / (0.45 + 0.7 * roll(i, 21)); if (q >= 1) continue; const an = roll(i, 22) * 6.283, v = (120 + 420 * roll(i, 23)) * out3(q); e.q(1, G.x + Math.cos(an) * v, G.y + Math.sin(an) * v, 3 + 16 * (1 - q), 1.8, an, PALE, (1 - q) ** 1.3); }
  const h = smooth(clamp((a - 0.35) / 0.9)), br = 0.85 + 0.15 * Math.sin(m.t * 2.4);
  e.q(5, G.x, G.y, 197, 197, m.t * 0.5, BLUE, h * 0.75 * br * s, 0, 0, 5); e.q(6, G.x, G.y, 180, 180, -m.t * 0.35, BLUE, h * 0.55 * br * s, 1, 0, 2);
  for (let i = 0; i < 14; i++) { const an = m.t * (0.5 + 0.3 * roll(i, 31)) + i * 2.4, r = 86 + 34 * roll(i, 32); e.q(0, G.x + Math.cos(an) * r, G.y + Math.sin(an) * r, 5, 5, 0, PALE, h * (0.3 + 0.7 * roll(i, 33))); }
}

const ringS = new Float32Array(4 * MAX_RINGS), ringW = new Float32Array(MAX_RINGS);
export function drawUnder(e: RiftEngine, m: Moment): void {
  e.T = m.T;
  e.begin();
  e.seam(seamUniforms(m));
  landing(e, m); motes(e, m); gemRing(e, m);
  ringS.fill(0); ringW.fill(1);
  ringsAt(m).forEach((r, i) => { ringS.set([r[0]!, r[1]!, r[2]!, r[3]!], i * 4); ringW[i] = r[4]!; });
  e.present({ uSk: ringS, uSw: ringW, uGl: 13 * LOOK.ripple, uRip: LOOK.ripple, uBloom: 0.6 * LOOK.strength, cC: BLUE });
}

/** Four beams run from the gem's corners into one bright point in front of it. That point throws the big beam. */
function focus(e: RiftEngine, m: Moment): void {
  const t = m.t, on = m.cut.on * (1 - m.hold), g = LOOK.corners, F = LOOK.strength, t9 = t < 0 ? Math.max(-1, -1 + (t + 0.55) / 0.55) : t;
  const idle = t > 20.05 ? 0 : m.rush ? 1 : 1 - smooth(clamp((t - T_RIPS + 0.75) / 0.5)), ch = smooth(clamp((t9 + 1) / 0.85));
  const pw = Math.max(t < 0 ? ch : idle, on) * (0.72 + 0.28 * clamp((t - T_RIPS) / 5) + 0.25 * m.beat) * (1 - 0.72 * m.hold), orb = (t < 0 ? smooth(clamp((t + 0.45) / 0.45)) : Math.max(on, idle * 0.55)) * (1 - 0.6 * m.hold), run = t < 0 ? out3(clamp((t9 + 1) / 0.6)) : 1, fx = G.x - LOOK.focus, fy = G.y;
  if (pw > 0.004) for (let i = 0; i < 4; i++) {
    const an = i * 1.5708, sx = G.x + Math.cos(an) * (G.w + 20), sy = G.y + Math.sin(an) * (G.h + 21); let c = 0;
    for (let q = 0; q <= 14; q++) { const u = q / 14; if (u > run) break; PATH[c++] = lerp(sx, fx, u); PATH[c++] = lerp(sy, fy, u); PATH[c++] = lerp(7, 21, u ** 1.4) * (0.8 + 0.2 * g); PATH[c++] = Math.min(1.5, pw * F * g * lerp(0.95, 1.5, u)); }
    e.strip(PATH, c, BLUE, i, 160, 0.5); e.strip(PATH, c, PALE, i, 0, 1, 0.3, 0.85);
    e.q(0, sx, sy, 21, 21, 0, BLUE, pw * F * g * 0.75); e.q(2, sx, sy, 30, 17, an, PALE, pw * F * g * 0.7);
    for (let k = 0; k < 2; k++) { const u = (m.T * 1.7 + k * 0.5 + i * 0.13) % 1; if (u < run) e.q(0, lerp(sx, fx, u), lerp(sy, fy, u), 7 + 5 * u, 7 + 5 * u, 0, PALE, pw * F * g * Math.sin(u * 3.14) * 0.9); }
  }
  if (orb > 0.01) { const r = 25 + 2.1 * Math.sin(m.T * 9) + 12 * on; e.q(0, fx, fy, r * 2.1, r * 2.1, 0, BLUE, orb * F * 0.8); e.q(0, fx, fy, r, r, 0, PALE, orb * F); e.q(2, fx, fy, 62 + 40 * on, 30, 0.785, PALE, orb * F * 0.55); }
  if (t < 0) { const k = clamp((t9 + 1) / 0.95), r = lerp(150, 26, smooth(k)); e.q(5, fx, fy, r / 0.6, r / 0.6, -t * 5, BLUE, Math.sin(k * 3.14) * F * 0.9, 0, 0, 9); }
}

/** The beam: perfectly straight, one end held at the gem, the other on the crack. */
function beam(e: RiftEngine, m: Moment): void {
  const on = m.cut.on * (1 - m.hold) * LOOK.strength * (1 + 0.25 * m.beat), grow = m.t < 0.02 ? smooth(clamp((m.t + 0.12) / 0.12)) : 1 - m.cut.rt;
  if (on <= 0.01 || grow < 0.01) return;
  const sx = G.x - LOOK.focus, sy = G.y, dx = m.cut.land - sx, dy = crackY(m.cut.land) - sy, n = 40; let c = 0;
  for (let q = 0; q <= n; q++) { const u = (q / n) * grow; PATH[c++] = sx + dx * u; PATH[c++] = sy + dy * u; PATH[c++] = lerp(15, 5.5, u ** 0.7) * (0.55 + 0.45 * LOOK.beam) * 1.9; PATH[c++] = on * 0.95 * (0.5 + LOOK.beam * 0.5); }
  e.strip(PATH, c, BLUE, 1, 320, 0.3); e.strip(PATH, c, PALE, 2, 0, 1, 0.36, 1.2);
  for (let i = 0; i < 6; i++) { const u = (m.T * 1.1 * clamp(700 / Math.abs(dx), 0.7, 2) + i / 6) % 1; if (u < grow) e.q(1, sx + dx * u, sy + dy * u, 26, 3.4, dx < 0 ? 3.1416 : 0, PALE, on * Math.sin(u * 3.14) * 0.8); }
}

/** Over the button: light on the gem itself (its own art, pressed or not, stays what the button draws), and the window in it. */
function gemLight(e: RiftEngine, m: Moment): void {
  const t = m.t, a = t - 20.36, hit = a > 0 ? Math.exp(-a * 5.5) : 0, draw = t > 19.6 ? smooth(seg(t, 19.6, 20.36)) * (a > 0 ? 0 : 1) : 0;
  const lit = (0.05 + 0.16 * m.P + 0.42 * m.beat * (0.35 + m.P) + 0.5 * draw + 0.62 * hit + (a > 0 ? 0.22 + 0.06 * Math.sin(t * 2.4) : 0)) * LOOK.strength * smooth(clamp((t + 1) * 2)) + (t < 0 && !m.rush ? 0.8 * Math.exp(-(((t + 0.5) / 0.14) ** 2)) : 0);
  const z = 1 + 0.045 * m.beat * m.P - 0.1 * draw + 0.16 * hit, w = clamp(lit), c: Rgb = [lerp(BLUE[0], PALE[0], w), lerp(BLUE[1], PALE[1], w), lerp(BLUE[2], PALE[2], w)];
  e.q(4, G.x, G.y, G.w * z, G.h * z, 0, c, lit * 0.8);
  e.q(0, G.x, G.y, 74, 78, 0, BLUE, 0.1 * m.P + 0.3 * m.beat * m.P + 0.5 * hit);
  const k = (a > 0 ? 1 : 0.55 * m.P ** 2) * smooth(clamp(t + 1)) * LOOK.strength;
  if (k > 0.01) e.gem([G.x - G.w * z, G.y - G.h * z, 2 * G.w * z, 2 * G.h * z], { uK: Math.min(k, 1), uSp: t * 0.8 + m.act * 5, cA: DEEP, cB: BLUE, cC: PALE });
  if (hit > 0.02) { e.q(2, G.x, G.y, 330 * hit + 60, 170, 0, PALE, hit); e.q(2, G.x, G.y, 210 * hit + 40, 120, 1.571, PALE, hit * 0.8); e.q(0, G.x, G.y, 120, 120, 0, PALE, hit * 0.8); }
}
export function drawOver(e: RiftEngine, m: Moment): void {
  e.T = m.T;
  e.begin();
  e.onRail(true); gemRing(e, m); e.onRail(false); // the light passes in front of the lobby rail: lit, never bent
  gemLight(e, m); beam(e, m); focus(e, m);
  e.flush();
}
