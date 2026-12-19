/**
 * SYLUS CALLS AN ECHO BACK (R-SYLUS-ECHO-AGAIN-01, owner 2026-12-19): "Echo Again". He breathes pale green smoke off his rim, a
 * thread of it curls along the table to the place of the minion whose Echo he repeats, that minion shows there again as a faint
 * green ghost, and a ring of smoke closes round it. As the ring closes, the Echo goes off again in its own colours.
 *
 * This file is the picture alone, as a pure function of `b` (ms at 1x since Sylus stirred): nothing here knows about the game, the
 * screen or the clock. Units: a card's frame is 190 wide. Everything lies on the table, under the cards.
 */
import { type FireBuf, K, R } from '../felFire/fireMesh';
import { ECHO_AGAIN } from './echoTiming';

/** A card's frame width in this file's units. */
export const ECHO_CARD_W = 190;
const RX = 90, RY = 108, PI = Math.PI, TAU = PI * 2, TELL = ECHO_AGAIN.payout;

const clamp = (x: number, a = 0, b = 1): number => (x < a ? a : x > b ? b : x);
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const seg = (t: number, a: number, b: number): number => clamp((t - a) / (b - a));
const sst = (a: number, b: number, x: number): number => { const u = seg(x, a, b); return u * u * (3 - 2 * u); };
const eOut = (x: number): number => 1 - (1 - x) ** 3;
const eIn = (x: number): number => x * x * x;
const eIO = (x: number): number => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2);
const bump = (t: number, a: number, b: number): number => Math.sin(PI * seg(t, a, b));

export interface Pt { x: number; y: number }

/** The way the smoke takes: out of Sylus, round toward the middle of the table, and into the other minion's place. */
export class SmokePath {
  private static readonly N = 48;
  private readonly p = new Float32Array((SmokePath.N + 1) * 2);
  private readonly l = new Float32Array(SmokePath.N + 1);
  len = 1;
  private key = '';
  /** `up`: which way the middle of the table lies from this row, -1 up the screen (the player's row) or 1 down it. */
  set(A: Pt, B: Pt, up: 1 | -1): void {
    const key = `${A.x.toFixed(1)},${A.y.toFixed(1)},${B.x.toFixed(1)},${B.y.toFixed(1)},${up}`;
    if (key === this.key) return;
    this.key = key;
    const n = SmokePath.N;
    for (let i = 0; i <= n; i++) {
      const v = i / n, far = v < 0.5 ? 2 * v * v * 0.9 + 0.1 * v : 1 - (2 * (1 - v) * (1 - v) * 0.9 + 0.1 * (1 - v));
      this.p[i * 2] = lerp(A.x, B.x, far);
      this.p[i * 2 + 1] = lerp(A.y, B.y, v) + up * 150 * Math.sin(PI * v) ** 0.85;
      this.l[i] = i === 0 ? 0 : this.l[i - 1]! + Math.hypot(this.p[i * 2]! - this.p[i * 2 - 2]!, this.p[i * 2 + 1]! - this.p[i * 2 - 1]!);
    }
    this.len = Math.max(1, this.l[n]!);
  }
  /** The point `u` (0..1) of the way along. */
  at(u: number, out: Pt): Pt {
    const want = clamp(u) * this.len;
    let i = 1;
    while (i < SmokePath.N && this.l[i]! < want) i++;
    const a = this.l[i - 1]!, f = clamp((want - a) / Math.max(1e-4, this.l[i]! - a)), o = i * 2;
    out.x = lerp(this.p[o - 2]!, this.p[o]!, f);
    out.y = lerp(this.p[o - 1]!, this.p[o + 1]!, f);
    return out;
  }
}

const pts = new Float32Array(4 * 40), fade = new Float32Array(2 * 40);
const put = (i: number, x: number, y: number, w: number, v: number, alpha = 1, heat = 1): void => {
  const o = i * 4;
  pts[o] = x; pts[o + 1] = y; pts[o + 2] = w; pts[o + 3] = v; fade[i * 2] = heat; fade[i * 2 + 1] = alpha;
};
const P1: Pt = { x: 0, y: 0 }, P2: Pt = { x: 0, y: 0 }, P3: Pt = { x: 0, y: 0 };

/** Smoke breathed off the whole rim of a card, curling as it goes. */
function breathe(e: FireBuf, b: number, T: Pt, n: number, sd: number, far: number, life: number, w: number, alpha: number): void {
  if (b < 0) return;
  for (let z = 0; z < n; z++) {
    const p = (b - 70 * R(z, sd + 1)) / (life * (0.75 + 0.4 * R(z, sd)));
    if (p <= 0 || p >= 1) continue;
    const a = ((z + 0.6 * R(z, sd + 2)) / n) * TAU, curl = (z & 1 ? -1 : 1) * (0.45 + 0.5 * R(z, sd + 3));
    const head = eOut(Math.min(1, p * 1.2)), tail = eIO(clamp((p - 0.18) / 0.82));
    if (head - tail < 0.03) continue;
    for (let q = 0; q <= 18; q++) {
      const v = q / 18, s = lerp(tail, head, v), r = 0.93 + far * (0.7 + 0.6 * R(z, sd + 4)) * s;
      const g = a + curl * s * s * 1.2 + 0.12 * Math.sin(s * 6 + z + b * 0.006);
      put(q, T.x + Math.cos(g) * RX * r, T.y + Math.sin(g) * RY * r, w * (0.35 + 0.8 * s) * Math.sin(PI * (0.04 + 0.92 * v)) ** 0.7, v, Math.sin(PI * (0.03 + 0.94 * v)), 1.1 - 0.5 * s);
    }
    e.ribbon(K.WISP, pts, 19, 0.6, alpha * sst(0, 0.12, p) * (1 - sst(0.5, 1, p)), 0.2, R(z, sd + 5), 7, b * 0.0011, fade);
  }
}

const SMOKE = [[0, 1.5, 0.42, 0.75], [1, 1, 0.62, 0.95], [2, 0.62, 0.85, 0.8]] as const;
/** Smoke and two fine threads twisting round each other from Sylus to the other minion's place. */
function tendril(e: FireBuf, t: number, P: SmokePath): void {
  const a = 10, b = 215, out = 330, sd = 2, w = 36, amp = 24;
  const head = eIO(seg(t, a, b)), tail = eIn(seg(t, a + 110, b + out)), f = sst(a, a + 50, t) * (1 - sst(b + out * 0.45, b + out, t));
  if (f <= 0.01 || head - tail < 0.01) return;
  const point = (q: number, v: number, k: number, m: number, width: number, alpha: number): void => {
    const u = lerp(tail, head, v), p = P.at(u, P1), c = P.at(u - 0.02, P2), d = P.at(u + 0.02, P3), n = Math.atan2(d.y - c.y, d.x - c.x) + PI / 2;
    const s = Math.sin(v * 5.5 + k * 2.1 - t * 0.011 + sd) * m * Math.sin(PI * clamp(v * 0.94 + 0.03)) + Math.sin(v * 2.7 + k + t * 0.005) * m * 0.5 * (1 - v);
    put(q, p.x + Math.cos(n) * s, p.y + Math.sin(n) * s, width, v, alpha);
  };
  const swell = (v: number): number => Math.sin(PI * clamp(v * 0.94 + 0.03)) ** 0.6;
  for (const [k, ww, heat, alpha] of SMOKE) {
    for (let q = 0; q <= 34; q++) { const v = q / 34, m = swell(v); point(q, v, k, amp * (0.5 + 0.4 * k), w * ww * (0.45 + 0.55 * m) * (1 + 0.35 * (1 - v)), m); }
    e.ribbon(K.WISP, pts, 35, heat, alpha * f, 0.18 + 0.12 * k, sd * 0.3 + k * 0.27, (P.len * (head - tail)) / 26 + 3, t * 0.0011, fade);
  }
  for (let k = 0; k < 2; k++) {
    for (let q = 0; q <= 30; q++) { const v = q / 30; point(q, v, k * 1.5, amp * 0.9, (k ? 5 : 9) * swell(v) + 0.4, 1); }
    e.ribbon(K.THREAD, pts, 31, 0.8, 0.7 * f, 0.4, sd * 0.3 + k * 0.21, 0.35, 0);
  }
  if (head < 0.999) { const p = P.at(head, P1); e.q(K.GLOW, p.x, p.y, 26, 26, 0, 0.7, 0.6 * f, 0.7); }
}

const halo = (e: FireBuf, T: Pt, r: number, heat: number, alpha: number): void => e.q(K.GLOW, T.x, T.y, RX * r * 1.25, RY * r * 1.25, 0, heat, alpha, 0.6);

/** The ring that closes round the place: two turning bands of smoke and one fine bright line. */
function close(e: FireBuf, b: number, C: Pt): void {
  const z = b - TELL;
  if (z > -145 && z < 430) {
    const g = seg(b, TELL - 145, TELL), r = lerp(1.55, 1.03, eIO(g)), alpha = sst(TELL - 145, TELL - 80, b) * (1 - sst(90, 430, z));
    for (let k = 0; k < 2; k++) {
      for (let q = 0; q <= 34; q++) {
        const v = q / 34, a = k * PI + b * 0.0042 + v * PI * 1.18, o = r + 0.05 * Math.sin(v * 7 + b * 0.008 + k);
        put(q, C.x + Math.cos(a) * RX * o, C.y + Math.sin(a) * RY * o, 26 * (1 - 0.35 * g) * Math.sin(PI * (0.03 + 0.94 * v)) ** 0.5, v);
      }
      e.ribbon(K.WISP, pts, 35, 0.68, 0.95 * alpha, 0.25, 0.3 + k * 0.4, 11, b * 0.0012);
    }
    const k = lerp(1.3, 1.04, g) * 1.11;
    e.q(K.SHOCK, C.x, C.y, RX * k, RY * k, 0, 0.62, 0.85 * alpha * g, 0.4, 0.3, 0.04, 0.12, b * 0.0004);
    halo(e, C, 1.5, 0.35, 0.5 * alpha);
  }
  if (z > 0) breathe(e, z, C, 6, 71, 0.35, 380, 22, 0.7);
}

/** Sylus's own card: a small swell as he breathes out. */
export const sylusPose = (b: number): { s: number; flash: number } => ({ s: 1 + 0.07 * bump(b, 0, SWELL_MS), flash: 0.12 * bump(b, 0, 420) });
export const SWELL_MS = 480;

/** The dead minion, barely there for as long as it takes to go off again. Null when it is not showing. */
export function ghostPose(b: number): { s: number; alpha: number; warp: number; flow: number } | null {
  const g = sst(150, 330, b) * (1 - sst(TELL + 10, TELL + 190, b));
  if (g <= 0.01) return null;
  const z = Math.max(0, b - TELL) / 190;
  return { s: lerp(0.9, 1.03, eOut(seg(b, 150, TELL))) + 0.22 * eOut(Math.min(1, z)), alpha: 0.62 * g, warp: 0.03 + 0.1 * z, flow: b * 0.0016 };
}

/** One repeat, `b` ms (1x) after Sylus stirred: from his card `S` to the place `C` of the minion whose Echo goes off again. */
export function drawEchoAgain(e: FireBuf, b: number, S: Pt, C: Pt, path: SmokePath): void {
  if (b < 0 || b >= ECHO_AGAIN.end) return;
  const al = bump(b, 0, 640);
  e.q(K.DARK, S.x, S.y, 160, 185, 0, 0, 0.5 * al, 0);
  halo(e, S, 1.5, 0.35, 0.55 * al);
  breathe(e, b, S, 11, 19, 0.62, 640, 34, 1);
  tendril(e, b, path);
  e.q(K.DARK, C.x, C.y, 130, 150, 0, 0, 0.5 * sst(120, 260, b) * (1 - sst(TELL + 60, TELL + 420, b)), 0);
  close(e, b, C);
}
