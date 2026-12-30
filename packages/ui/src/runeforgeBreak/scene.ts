import { K, MESH_MAX, STONE_RECT, depthFor, type BreakGL, type Light } from './gl';
import { L, R, TAU, bell, clamp, eIO, eIn, eOut, eS, seg, sst, type V3 } from './math';
import { CX, CY, GEMS, climb, crackT, crackY, cutTable, fall, mend, project, type Piece, type Pose } from './pieces';

/**
 * THE RUNEFORGE BREAKS THROUGH (concept round 11, settled by the owner 2026-12-28). Energy builds under the board, cracks it and
 * breaks through; the stone falls away and the runes rise white hot out of the light and cool. Take one: the press is the hit, the
 * card turns to light and is drawn in to a single mote, the mote is thrown into the rune slot, and the slam wakes the board's two
 * crystals, which float the pieces home. Peeking runs the same rebuild and break.
 *
 * Pure drawing: `draw(G, s)` paints one moment from the clocks in `s` (scene ms, timing.ts). Nothing here keeps time.
 */
export interface Face { key: string; art: string; rgb: V3; w: number; h: number; /** The middle of the round rune, down the card 0..1. */ rcy: number; mg: readonly [number, number];
  /** The price coin: its middle (0..1 across and down the card) and its radius as a share of the card's width. */ coin: V3; can: boolean }
export interface SceneState {
  epic: boolean;
  /** A clock that never stops (ms): smoke, bob. */
  T: number;
  /** Since it opened / since the last re-roll (1e9: none) / since the pick (-1: none). */
  o: number; r: number; p: number;
  /** Peek 0 (choosing) to 1 (looking at the board); `kb` on the way back; `ka` ms since it closed. */
  k: number; kb: boolean; ka: number;
  sel: number; h: number[]; m: [number, number];
  now: Face[]; old: Face[];
  /** Where the cards sit (their middles), and the slot the rune goes to. */
  px: number[]; py: number; slot: readonly [number, number]; slotR: number;
  /** This frame's camera, read back by the caller: x, y, zoom. */
  cam: [number, number, number];
}
const BRK = 690, THR = 1080, RT4 = 440, LAG = [0, 110, 150, 40] as const, SLAM = 690, RF0 = 760, RF1 = 1700, MN = [70, 340] as const, GLIDE = 320;
const up_ = (i: number): number => THR + LAG[i % 4]!;
const BLU: V3 = [0.10, 0.72, 1.75];
interface Look { h: V3; w: V3; l: V3; hot: V3 }
const BASIC: Look = { h: [2.2, 0.86, 0.18], w: [2.5, 1.7, 0.8], l: [1.45, 0.70, 0.26], hot: [2.1, 0.70, 0.13] };
const EPIC: Look = { h: [1.05, 0.68, 2.4], w: [1.9, 1.55, 2.7], l: [0.60, 0.42, 1.7], hot: [1.25, 0.85, 2.5] };
const GOLD: V3 = [1.9, 1.05, 0.25], VIO: V3 = [1.0, 0.42, 2.2], ZERO: V3 = [0, 0, 0];
const mul = (c: V3, k: number, a = 0): V3 => [c[0]! * k + a, c[1]! * k + a, c[2]! * k + a];
const BOARD_RECT = [0, 0, 1600, 900] as const;

/** Re-roll: card `i` is nearly edge on at this scene ms, and shows its new face just after. */
export const turnBy = (i: number): number => 55 * i + 205;
/** Minion rows: 0 on the board, 1 slid away under the rim. */
export function rowsAway(s: SceneState): number {
  if (s.p >= 0) return 1 - seg(s.p, RF1 + 20, RF1 + 470);
  if (s.k > 0) return 1 - seg(s.k, 0.76, 1);
  return seg(s.o, MN[0], MN[1]);
}
/** Is what lies round the board out of focus? From the first crack, until you look at the board or the stones start home. */
export const outOfFocus = (s: SceneState, leaving: boolean): boolean => (s.p >= 0 ? s.p < RF0 : s.o > MN[0] && !leaving && (s.k < 1 || s.kb));
/** How far a row has slid (0..1) for `rowsAway`. */
export const rowSlide = (u: number): number => eIn(u) * 0.55 + eIO(u) * 0.45;
/** The title and the pills: in at 1760, gone as you peek or pick. */
export const wordsAlpha = (s: SceneState): number => sst(1760, 2020, s.o) * (s.p < 0 ? 1 : 1 - sst(0, 160, s.p)) * (1 - seg(s.k, 0, 0.35));
/** Is anything of the scene on screen? (A settled peek is the plain board.) */
export const nothingToDraw = (s: SceneState): boolean => (s.p < 0 && s.k >= 1 && !s.kb && s.ka >= 800) || s.p >= RF1 + 780;

/** The slow float of a standing rune (scene px, and its lean in radians): it runs on into the pick and dies away, never stops dead. */
const bobOf = (T: number, i: number): number => 3.2 * Math.sin(T * 0.00145 + i * 1.5), leanOf = (T: number, i: number): number => 0.010 * Math.sin(T * 0.0011 + i * 2);
/** The rune you take, gliding from exactly where and how it stood under the pointer to the middle: no jump on the press. */
export function takenPose(s: SceneState): { x: number; y: number; k: number; hit: number; rx: number; ry: number; rz: number } {
  const p = s.p, i = s.sel, x0 = s.px[i] ?? CX, hv = s.h[i] ?? 0, g = sst(0, GLIDE, p), hit = Math.exp(-p * 0.013) * sst(0, 34, p), way = (805 - x0) / 500;
  return {
    x: L(x0, 805, g), y: L(s.py + bobOf(s.T, i) - 4 * hv, 392, g), k: L(1 + 0.058 * hv, 1.20, g) + 0.11 * hit, hit,
    ry: clamp((s.m[0] - x0) / 110, -1, 1) * hv * 0.11 - 0.16 * way * bell(g), rx: -clamp((s.m[1] - s.py) / 180, -1, 1) * hv * 0.08, rz: leanOf(s.T, i) * (1 - hv) * (1 - g) + 0.030 * way * bell(g),
  };
}

interface Ctx { P: Look; t: number; op: number; bst: number; set: number; rol: number; lava: number }

export class BreakScene {
  private readonly table: Piece[] = cutTable();
  private readonly poses: Pose[] = this.table.map((p) => ({ x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, b: 0, v: 0, since: 0, p }));
  private readonly list: Pose[] = [];
  private readonly D = new Float32Array(MESH_MAX * 12);
  private readonly X = new Float32Array(80);
  private readonly Y = new Float32Array(80);

  private ring(G: BreakGL, b: number, d: number, x: number, y: number, r0: number, r1: number, c: V3, al = 1, w = 0.05): void {
    if (b < 0 || b > d) return;
    const u = eOut(b / d), r = L(r0, r1, u);
    G.q(K.RING, x, y, r, r, 0, c, al * (1 - u) * (1 - u * 0.3), { p: w * (1 - 0.6 * u), q: b * 0.0002, sd: r1 * 0.01 });
  }
  private shadow(G: BreakGL, x: number, y: number, w: number, h: number, al: number, b: number): void {
    G.q(K.SHADOW, x, y, w / 2 + b, h / 2 + b, 0, ZERO, al, { add: 0, p: Math.min(b * 1.6, w / 2 + b) });
  }
  private corona(G: BreakGL, x: number, y: number, r: number, al: number, c: V3, T: number, dark: number): void {
    if (al > 0.002) G.q(K.CORONA, x, y, r * 3.4, r * 3.4, T * 0.00006, c, al, { p: 1 / 3.4, q: T * 0.00005, r: dark / al, sd: 3 });
  }
  private sparks(G: BreakGL, b: number, x: number, y: number, n: number, sd: number, c: V3, sp: number, life: number, g: number, up = 0, r0 = 0, sz = 1): void {
    if (b < 0 || b > life) return;
    for (let i = 0; i < n; i++) {
      const l = life * (0.45 + 0.55 * R(sd, i)), u = b / l;
      if (u >= 1) continue;
      const a = (R(sd, i + 99) - 0.5) * TAU, v = sp * (0.25 + 0.75 * R(sd, i + 199)), e = eOut(u) * 0.45, k = v * 0.055 * (1 - u) + 3;
      G.q(K.STREAK, x + Math.cos(a) * (r0 + v * e), y + Math.sin(a) * (r0 + v * e) - up * e + g * Math.pow(b / 1000, 2) * 0.5, k * sz, 2.4 * sz,
        Math.atan2(Math.sin(a) * v * (1 - u) + ((g * b) / 1000) * 0.4, Math.cos(a) * v * (1 - u)), c, 1 - u * u);
    }
  }
  private fly(s: SceneState, u: number, x0: number, y0: number, arc: number): [number, number] {
    const [x, y] = s.slot, mx = (x0 + x) / 2, my = Math.min(y0, y) - arc, v = 1 - u;
    return [v * v * x0 + 2 * v * u * mx + u * u * x, v * v * y0 + 2 * v * u * my + u * u * y];
  }

  /** Every piece, deepest first. `f` = ms since the break (falling), else `u` 0..1 (rebuilding). */
  private stones(G: BreakGL, o: { f?: number; u?: number; fin: number; ms: number; crack: number; heat: number; press: number; lit: number; heave: number; hot: V3; fog: V3; amb: number }): void {
    const L_ = this.list, falling = o.f !== undefined;
    L_.length = 0;
    for (let i = 0; i < this.table.length; i++) {
      const p = this.table[i]!, q = this.poses[i]!;
      if (p.crumb && !falling) continue;
      const moves = falling ? fall(p, o.f!, q) : mend(p, o.u!, q);
      if (q.z < -2700) continue;
      if (!moves) {
        const hv = o.heave * (1 - Math.min(1, p.r)) * sst(p.wc, p.wc + 0.5, o.crack) * Math.exp(-p.wc * 3.4);
        q.x = p.x; q.y = p.y; q.rz = 0; q.z = hv * (16 + 10 * R(p.i, 985)); q.rx = (R(p.i, 986) - 0.5) * 0.1 * hv; q.ry = (R(p.i, 987) - 0.5) * 0.1 * hv;
      }
      L_.push(q);
    }
    L_.sort((a, b) => a.z - b.z);
    const { D, X, Y } = this;
    let n = 0;
    const put = (x: number, y: number, u: number, v: number, d: number, l: number, k: number, h: number, b: number, f: number, c: number, w: number): void => {
      const i = n * 12; D[i] = x; D[i + 1] = y; D[i + 2] = u; D[i + 3] = v; D[i + 4] = d; D[i + 5] = l; D[i + 6] = k; D[i + 7] = h; D[i + 8] = b; D[i + 9] = f; D[i + 10] = c; D[i + 11] = w; n++;
    };
    for (const q of L_) {
      const p = q.p, N = p.n;
      if (n + N * 9 > MESH_MAX - 100) break;
      const cx = Math.cos(q.rx), sx = Math.sin(q.rx), cy = Math.cos(q.ry), sy = Math.sin(q.ry), cz = Math.cos(q.rz), sz = Math.sin(q.rz);
      const m0 = cz * cy - sz * sx * sy, m1 = -sz * cx, m2 = cz * sy + sz * sx * cy, m3 = sz * cy + cz * sx * sy, m4 = cz * cx, m5 = sz * sy - cz * sx * cy, m6 = -cx * sy, m7 = sx, m8 = cx * cy;
      const at = (x: number, y: number, z: number, j: number): void => {
        const k = project(q.z + m6 * x + m7 * y + m8 * z);
        X[j] = CX + (q.x + m0 * x + m1 * y + m2 * z - CX) * k; Y[j] = CY + (q.y + m3 * x + m4 * y + m5 * z - CY) * k;
      };
      const th = falling ? p.th : p.th * (1 - sst(0.80, 0.98, q.v)); // its side is down between its neighbours before it seats, never gone on one frame
      for (let k = 0; k < N; k++) { at(p.l[k * 2]!, p.l[k * 2 + 1]!, 0, k); at(p.l[k * 2]!, p.l[k * 2 + 1]!, -th, k + N); }
      at(0, 0, 0, 78); at(0, 0, -th, 79);
      const faceUp = m8 > 0, loose = falling && q.b > 0, moving = Math.abs(q.z) > 0.5 || loose || (!falling && q.v < 1);
      const fade = clamp(Math.exp(q.z / 1050) * (q.z < -1300 ? clamp((q.z + 2700) / 1400) : 1));
      const lit = clamp(0.58 + 0.42 * m8 - 0.30 * m5 + 0.20 * m2, 0.16, 1.18) * (moving ? L(0.55, 1, Math.exp(Math.min(0, q.z) / 420)) : 1);
      const blue = falling ? 0 : q.v < 1 ? sst(0, 0.25, q.v) * (0.75 + 0.25 * sst(0.6, 0.8, q.v)) : Math.exp(-q.since * o.ms * 0.0045) * o.fin;
      const heat = falling ? o.heat * (loose ? Math.exp(-q.b * 5) : 1) * Math.exp(-Math.max(0, o.f!) * 0.0045) : 0, un = moving ? o.lit : 0;
      const ck = falling ? (loose ? 1 : -1) : q.v < 1 ? 1 : clamp(1.25 * Math.exp(-q.since * o.ms * 0.005)) * o.fin;
      if (moving && !(falling && !loose && p.wc > 0.3)) {
        for (let k = 0; k < N; k++) {
          const j = (k + 1) % N, a = k, b = j, A = k + N, B = j + N;
          if ((X[b]! - X[a]!) * (Y[A]! - Y[a]!) - (Y[b]! - Y[a]!) * (X[A]! - X[a]!) > 0) continue; // faces away
          const u = p.x + p.l[k * 2]! * 0.96, v = p.y + p.l[k * 2 + 1]! * 0.96, u2 = p.x + p.l[j * 2]! * 0.96, v2 = p.y + p.l[j * 2 + 1]! * 0.96;
          const F = (i: number, uu: number, vv: number, t: number): void => put(X[i]!, Y[i]!, uu, vv, 9, lit, 1 + t, heat, blue, fade, 1, un);
          F(a, u, v, 0); F(b, u2, v2, 0); F(A, u, v, 1); F(b, u2, v2, 0); F(B, u2, v2, 1); F(A, u, v, 1);
        }
      }
      let aw = 0;
      for (let z = 0; z < N; z++) aw += p.cw[z]! / N;
      const off = faceUp ? 0 : N, mid = faceUp ? 78 : 79;
      const T = (i: number, uu: number, vv: number, d: number, w: number, cw: number): void => {
        const on = sst(w - 0.04, w + 0.10, o.crack), c = ck >= 0 ? ck : on * clamp(0.10 + cw * 0.3), wd = loose ? 2.4 : cw * clamp((o.crack - w) * 1.7) * (1 + 0.22 * o.press);
        put(X[i]!, Y[i]!, uu, vv, d, faceUp ? lit : lit * 0.7, faceUp ? 0 : 1.7, loose ? heat : heat * on, blue, fade, c, faceUp ? wd : un);
      };
      for (let k = 0; k < N; k++) {
        const j = (k + 1) % N;
        T(mid, p.x, p.y, p.hc, p.wc, aw * 0.7);
        T(k + off, p.x + p.l[k * 2]!, p.y + p.l[k * 2 + 1]!, 0, p.w[k]!, p.cw[k]!);
        T(j + off, p.x + p.l[j * 2]!, p.y + p.l[j * 2 + 1]!, 0, p.w[j]!, p.cw[j]!);
      }
    }
    G.mesh(D, n, { hot: o.hot, blu: BLU, fog: o.fog, amb: o.amb });
  }

  /** The shaft under the board, and the raw light at the bottom of it. */
  private shaft(G: BreakGL, s: SceneState, S: Ctx): void {
    const { P, t, op, bst, set, rol } = S, z = L(1.10, 1, op) - 0.02 * bst, mx = ((s.m[0] - 800) / 800) * 7, my = ((s.m[1] - 450) / 450) * 5;
    const cx = CX - mx * 1.6, cy = CY - my * 1.6, E = op * (1 + 0.9 * bst + 0.45 * rol), low = 1 - 0.35 * set;
    G.lit(s.epic ? 'shaftE' : 'shaftB', [CX - (CX - 286) * z - mx, CY - (CY - 164) * z - my, 1040 * z, 453.4 * z], (1.5 + bst + 0.4 * rol) * (1 - 0.22 * set), P.l,
      [[420, 240, 260, 0.9], [1190, 240, 260, 0.9], [420, 560, 260, 0.9], [1190, 560, 260, 0.9], [CX, CY, 330, 0.8]]);
    G.q(K.GLOW, cx, cy, 330, 170, 0, P.h, 0.30 * E * low);
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * TAU + t * (0.22 + 0.10 * R(i, 1001)), r = 22 + 74 * R(i, 1002), q = 54 + 66 * R(i, 1003);
      G.q(K.SMOKE, cx + Math.cos(a) * r * 1.7, cy + Math.sin(a) * r * 0.62, q * 1.5, q, a + t * 0.3, i % 3 ? P.h : P.w, (i % 3 ? 0.42 : 0.20) * E * low, { sd: i, p: 0.42, q: t * 0.05 });
    }
    G.q(K.GLOW, cx, cy, 74, 44, 0, P.w, 0.62 * E);
    if (S.lava > 0) { // the pool turns white hot while it waits for the runes
      G.q(K.GLOW, cx, cy, 430, 150, 0, P.h, 0.95 * S.lava); G.q(K.GLOW, cx, cy, 330, 96, 0, P.w, 1.15 * S.lava); G.q(K.GLOW, cx, cy, 250, 60, 0, P.w, 0.9 * S.lava);
      for (let i = 0; i < 8; i++) G.q(K.SMOKE, cx + Math.cos(i * 0.785 + t * 0.5) * 205, cy + Math.sin(i * 0.785 + t * 0.5) * 44, 105, 52, i + t * 0.4, P.w, 0.42 * S.lava, { sd: i + 40, p: 0.36, q: t * 0.09 });
    }
    const wall: V3 = [0.30 + 0.10 * P.h[0]!, 0.17, 0.11 + 0.05 * P.h[2]!];
    for (let i = 0; i < 16; i++) {
      const l = 3600 + 2600 * R(i, 1011), u = ((s.T + R(i, 1012) * l) % l) / l, a = R(i, 1013) * TAU, r = L(0.24, 1.05, u);
      G.q(K.SMOKE, cx + Math.cos(a) * 500 * r, cy + Math.sin(a) * 205 * r - 16 * u, L(50, 170, u), L(36, 110, u), a + u, wall, 0.30 * op * Math.sin(Math.PI * u), { add: 0.35, sd: i + 20, p: 0.40 });
    }
    for (let i = 0; i < 34; i++) {
      const l = 2100 + 2300 * R(i, 1021), u = ((s.T + R(i, 1022) * l) % l) / l, a = R(i, 1023) * TAU + 0.5 * u, r = L(0.10, 1.1, u * u), q = L(1.2, 4.6, u);
      G.q(K.GLOW, cx + Math.cos(a) * 480 * r, cy + Math.sin(a) * 200 * r, q, q, 0, i % 3 ? P.h : P.w, op * Math.sin(Math.PI * u) * (0.6 + 0.4 * Math.sin(t * 5 + i)));
    }
  }

  /** The runes you did not take tip over and drop into the white-hot pool. */
  private plunge(G: BreakGL, s: SceneState, i: number, r: Face, P: Look): void {
    const t0 = 10 + 26 * Math.abs(i - s.sel), u = seg(s.p, t0, t0 + 500), b = s.p - t0 - 500, aw = Math.sign(i - s.sel), x0 = s.px[i]!, still = 1 - sst(0, 240, s.p), sd = x0 < CX ? -1 : 1, ex = CX + sd * (118 + 34 * (i % 2)), ey = CY + 4;
    if (b < 0) {
      const rise = bell(clamp(u / 0.36)) * (1 - sst(0.3, 0.5, u)), g = Math.pow(clamp((u - 0.10) / 0.90), 2.3), f = L(1 + 0.05 * rise, 0.115, g);
      const X = L(x0 + aw * 26 * bell(seg(s.p, t0, t0 + 260)), ex, Math.pow(g, 0.8)), Y = L(s.py - 12 * rise + bobOf(s.T, i) * still, ey, Math.pow(g, 0.9)), h = sst(0.45, 0.95, g);
      if (g < 0.25) this.shadow(G, X, Y + 13, r.w * f, r.h * f, 0.72 * (1 - g * 4), 34);
      if (h > 0) G.q(K.GLOW, X, Y, 170 * f + 20, 250 * f + 20, 0, P.w, 0.55 * h);
      this.plate(G, r, X, Y, f, { rz: sd * g + aw * 0.10 * bell(seg(s.p, t0, t0 + 300)) + leanOf(s.T, i) * still, rx: -0.95 * Math.sin(Math.PI * 0.62 * g), ry: sd * 0.45 * g, dim: (1 - 0.35 * sst(0.05, 0.3, g)) * (1 - 0.20 * Math.max(0, ...s.h)), rim: 0.9 * g, rimc: P.h, flash: 2.2 * h });
    } else if (b < 520) {
      const e = b / 520;
      G.q(K.GLOW, ex, ey, L(70, 150, eOut(e)), L(34, 66, eOut(e)), 0, P.w, Math.pow(1 - e, 2));
      G.q(K.GLOW, ex, ey - 46 * eOut(e), 24 + 18 * e, 90 * bell(Math.pow(e, 0.6)), 0, P.h, 0.75 * (1 - e));
      this.ring(G, b, 420, ex, ey, 20, 150, P.h, 0.45, 0.05);
      for (let j = 0; j < 4; j++) G.q(K.SMOKE, ex + (j - 1.5) * 26 * (1 + e), ey - 70 * eOut(e) * (0.6 + ((0.3 * j) % 1)), L(24, 70, e), L(22, 60, e), j + e, [0.40, 0.28, 0.20], 0.45 * (1 - e) * sst(0, 0.1, e), { add: 0.2, sd: i * 5 + j, p: 0.3 + 0.4 * e });
      this.sparks(G, b, ex, ey, 16, 1201 + i * 7, P.w, 620, 480, 900, 170, 8);
    }
  }
  /** A card whose middle is seen at (X, Y), `f` times its size, tilting about that point. */
  private plate(G: BreakGL, r: Face, X: number, Y: number, f: number, o: Parameters<BreakGL['card']>[5]): void {
    G.card(r.key, 800 + (X - 800) / f, 450 + (Y - 450) / f, r.w, r.h, { ...o, z: depthFor(f), mg: r.mg, rcy: r.rcy, coin: r.coin });
  }
  /** Its own colour goes off behind a rune as it lands. */
  private own(G: BreakGL, s: SceneState, i: number, r: Face, X: number, Y: number, t: number): void {
    const b = s.o - up_(i) - 520;
    if (b <= -60 || b >= 900) return;
    const al = bell(Math.pow((b + 60) / 900, 0.42)) * (1 - sst(0, 0.16, s.k)) * (s.p >= 0 ? 1 - sst(0, 220, s.p) : 1) * (s.r < 9e8 ? 1 - sst(0, 260, s.r) : 1);
    G.q(K.RAYS, X, Y, 210, 270, 0, r.rgb, 0.5 * al, { q: t * 0.02 + i * 0.3, clip: true }); G.q(K.GLOW, X, Y, 150, 225, 0, r.rgb, 0.40 * al, { clip: true });
  }
  private runes(G: BreakGL, s: SceneState, S: Ctx): void {
    const { P, t } = S, HV = Math.max(0, ...s.h);
    const order = s.now.map((_, i) => i).sort((a, b) => (s.h[a] ?? 0) - (s.h[b] ?? 0));
    for (const i of order) {
      if (s.p >= 0 && i === s.sel) continue;
      const x0 = s.px[i], lb = s.o - up_(i), q = seg(lb, 0, RT4), e0 = climb(q), e = e0 * (1 - eS(seg(s.k, 0.02 * i, 0.42 + 0.02 * i)));
      if (e <= 0.004 || x0 === undefined) continue;
      const rb = s.r < 9e8 ? s.r - 55 * i : -1, rq = seg(rb, 0, 440), hop = rb >= 0 ? bell(rq) : 0, fl = rb >= 0 && rq < 1 ? (rq < 0.5 ? (eIn(rq * 2) * Math.PI) / 2 : (-(1 - eOut(rq * 2 - 1)) * Math.PI) / 2) : 0;
      const r = (s.r < 9e8 && rq < 0.5 ? s.old[i] : undefined) ?? s.now[i]!;
      const hv = s.h[i] ?? 0, sd = x0 < CX ? 1 : -1, c01 = clamp(e), f = L(0.20, 1, e) * (1 + 0.058 * hv + 0.07 * hop), bob = bobOf(s.T, i) * sst(0.95, 1, q) * (1 - s.k);
      const X = L(CX + (x0 - CX) * 0.25, x0, e), Y = L(CY, s.py, c01) + bob - 4 * hv - 12 * hop, a = sst(0.01, 0.16, e), mx = clamp((s.m[0] - x0) / 110, -1, 1) * hv, my = clamp((s.m[1] - s.py) / 180, -1, 1) * hv;
      this.own(G, s, i, r, X, Y, t);
      if (s.p >= 0) { G.q(K.GLOW, X, Y, 165 * f, 240 * f, 0, r.rgb, 0.22 * hv * (1 - sst(0, 220, s.p))); this.plunge(G, s, i, r, P); continue; }
      const hw = s.k === 0 && s.r > 9e8 && lb > 0 ? 1 - sst(0.10, 0.48, e0) : 0, wob = lb > 0 ? Math.exp(-lb * 0.0052) * Math.sin(lb * 0.0155) : 0;
      const kc = s.k > 0 ? 1 - eS(seg(s.k, 0.02 * i, 0.24 + 0.02 * i)) : s.r < 9e8 ? 1 : 1 - Math.pow(1 - seg(lb, 330, 1010), 1.7), c = kc * 1.42 - 0.2;
      if (hw > 0) { G.q(K.GLOW, X, Y, 190 * f, 280 * f, 0, P.w, 0.55 * hw); G.q(K.GLOW, X, Y, 280 * f, 380 * f, 0, P.h, 0.30 * hw); }
      if (rb > 200 && rb < 550) G.q(K.GLOW, X, Y, 205, 290, 0, r.rgb, 0.42 * bell((rb - 200) / 350));
      if (e > 0.6) this.shadow(G, X, Y + 13 + 9 * hv + 14 * hop, r.w * f, r.h * f, 0.72 * sst(0.6, 1, e), 34);
      G.q(K.GLOW, X, Y, 165 * f, 240 * f, 0, P.h, 0.24 * a * (1 - sst(0.1, 1.2, c))); G.q(K.GLOW, X, Y, 165 * f, 240 * f, 0, r.rgb, 0.22 * hv);
      if (lb > 0 && lb < 330 && s.k === 0) {
        for (let j = 1; j < 9; j++) {
          const ee = climb(seg(lb - j * 13, 0, RT4));
          if (ee <= 0.01) break;
          const g = L(0.20, 1, ee);
          G.q(K.GLOW, L(CX + (x0 - CX) * 0.25, x0, ee), L(CY, s.py, clamp(ee)), 86 * g, 130 * g, 0, P.h, 0.24 * (1 - j / 9) * (1 - lb / 330));
        }
      }
      this.plate(G, r, X, Y, f, {
        // its words, at the screen's own pixels, once it has cooled and stands (`BreakGL.crisp`)
        crisp: kc >= 1 && hop === 0 && lb > 0 ? sst(1010, 1300, lb) * (s.r < 9e8 ? sst(440, 620, rb) : 1) : 0,
        alpha: a, dim: L(0.6, 1, c01) * (1 - 0.20 * (HV - hv)), ry: mx * 0.11 + fl + 0.5 * (1 - c01) * sd, rx: -my * 0.08 + 0.10 * wob, rz: 0.075 * wob * sd + leanOf(s.T, i) * (1 - hv),
        sheen: hv > 0.03 && hv < 0.97 ? -0.3 + 1.7 * hv : -9, rim: 0.5 * hv + 0.9 * hop, rimc: hop > 0 ? P.h : r.rgb, flash: 0.16 * hop + 2.1 * hw, ...(kc < 1 ? { frt: [kc, 1] as const } : {}), frc: P.hot,
      });
    }
  }
  /** Over the white-hot pool the mote brings its own dark with it (`dk`), or it would be lost. */
  private mote(G: BreakGL, x: number, y: number, k: number, c: V3, a: number, dk: number): void {
    if (dk > 0) { G.q(K.SHADOW, x, y, 96 * k, 96 * k, 0, mul(c, 0.05), 0.80 * a * dk, { add: 0, p: 70 }); G.q(K.GLOW, x, y, 150 * k, 150 * k, 0, mul(c, 0.8), 0.75 * a * dk, { add: 0.1 }); }
    G.q(K.GLOW, x, y, 190 * k, 190 * k, 0, c, 0.42 * a); G.q(K.GLOW, x, y, 92 * k, 92 * k, 0, mul(c, 1.35, 0.1), 0.95 * a); G.q(K.GLOW, x, y, 44 * k, 44 * k, 0, [1.9, 1.95, 1.9], 1.25 * a);
  }
  /** The rune you take: the press IS the hit, it glides to the middle as it turns to light from its edges in, until one mote is left, thrown at once. */
  private mine(G: BreakGL, s: SceneState, t: number): void {
    const p = s.p, r = s.now[s.sel];
    if (p < 0 || p >= SLAM || !r) return;
    const B0 = 95, B1 = 400, TH = 375, { x: cx, y: cy, k, hit, rx, ry, rz } = takenPose(s), x0 = s.px[s.sel] ?? CX, hv = s.h[s.sel] ?? 0, on = sst(0, 40, p);
    const e = eIO(seg(p, B0, B1)) * 0.35 + seg(p, B0, B1) * 0.65, sh = 1 - 0.62 * eIn(seg(p, 215, B1)), off = r.h * (0.5 - r.rcy);
    const u = Math.pow(seg(p, TH, SLAM), 1.75), wu = eIO(seg(p, 270, TH)), bx = cx + 16 * wu, by = cy - off * k - 26 * wu, mk = sst(0.50, 0.9, e) * L(1, 0.58, sst(0.86, 1, e)) * (p > B1 ? L(1, 1.06, sst(B1, B1 + 60, p)) : 1);
    this.own(G, s, s.sel, r, cx, s.py, t);
    if (p < 420) { this.ring(G, p, 380, x0, s.py, 95, 330, r.rgb, 1.15, 0.055); G.q(K.GLOW, x0, s.py, 210, 280, 0, r.rgb, 0.8 * Math.exp(-p * 0.016) * sst(0, 30, p)); }
    const near = sst(0.1, 0.9, e);
    G.q(K.GLOW, L(cx, bx, near), L(cy, by, near), L(180 + 150 * hit, 150, near), L(255 + 150 * hit, 150, near), 0, r.rgb, (0.95 * hit + 0.26 * sst(0, 150, p) + 0.42 * near) * (1 - u));
    if (e < 1) {
      const f = sst(0.55, 0, e);
      if (f > 0) this.shadow(G, cx, cy + L(13 + 9 * hv, 18, on), r.w * k, r.h * k, 0.72 * f, L(34, 46, on));
      // the plate shrinks about the middle of the rune, never about its own middle
      G.card(r.key, bx, by + off * k * sh, r.w * k * sh, r.h * k * sh, { alpha: sst(1, 0.86, e), rx, ry, rz, rim: L(0.5 * hv, 0.6 + 0.4 * hit, on) * sst(0.25, 0, e), rimc: r.rgb, flash: 0.24 * hit, frt: [e, 4], frc: mul(r.rgb, 1.25, 0.22), mg: r.mg, rcy: r.rcy, coin: r.coin });
    }
    if (mk > 0) {
      const [X, Y] = u > 0 ? this.fly(s, u, bx, by, 30) : [bx, by];
      if (u > 0.002) for (let i = 1; i < 34; i++) {
        const q = this.fly(s, Math.pow(seg(p - i * 3.4, TH, SLAM), 1.75), bx, by, 30), h = 48 * Math.pow(1 - i / 35, 0.8);
        G.q(K.GLOW, q[0], q[1], h, h, 0, mul(r.rgb, 1.15 - i / 60, 0.10 * (1 - i / 34)), 0.40 * Math.pow(1 - i / 34, 1.3) * sst(0, 0.05, u));
      }
      this.mote(G, X, Y, mk, r.rgb, sst(0, 0.4, mk), 1 - sst(0.12, 0.4, u));
    }
  }
  /** Driven into the slot, stamped flat and white hot, then it cools onto the real badge under it. */
  private seal(G: BreakGL, s: SceneState): void {
    const b = s.p - SLAM, r = s.now[s.sel];
    if (b < 0 || !r) return;
    const [x, y] = s.slot, z = s.slotR / 27, g = 54 + 105 * Math.exp(-b * 0.012);
    G.q(K.GLOW, x, y, g * z, g * z, 0, r.rgb, 0.9 * Math.exp(-b * 0.008));
    G.card(r.art, x, y, s.slotR * 2.04, s.slotR * 2.04, { mask: true, alpha: 1 - sst(260, 700, b), s: b < 34 ? L(1.42, 0.88, b / 34) : 1 - 0.12 * Math.exp(-(b - 34) * 0.016), flash: 1.7 * Math.exp(-b * 0.020) + 0.55 * Math.exp(-b * 0.0042) });
    this.corona(G, x, y, s.slotR, Math.exp(-b * 0.0020) * (1 - sst(1300, 1700, b)), r.rgb, s.T, 0);
    this.ring(G, b, 420, x, y, s.slotR, 190, r.rgb, 1.5, 0.07); this.ring(G, b - 45, 460, x, y, s.slotR, 105, [1.5, 1.35, 1.1], 0.7, 0.05);
    this.sparks(G, b, x, y, 46, 71, r.rgb, 820, 560, 420);
    // the slam runs along to the two crystals and wakes them
    if (b > 330) return;
    GEMS.forEach(([gx, gy], n) => {
      const end = 95 + n * 45;
      for (let i = 0; i < 64; i++) {
        const bb = b - i * 1.1, w = eIn((bb / end) * 0.999) * 0.55 + clamp(bb / end) * 0.45;
        if (w <= 0 || bb >= end) continue;
        const X = L(x, gx, w), Y = L(y, gy, w) - (n ? 84 : 40) * Math.sin(Math.PI * w), d = 30 * (1 - i / 72);
        G.q(K.GLOW, X, Y, d, d, 0, [L(r.rgb[0]!, BLU[0]!, w) * 1.2 + 0.12, L(r.rgb[1]!, BLU[1]!, w) * 1.2 + 0.12, L(r.rgb[2]!, BLU[2]!, w) * 1.2 + 0.12], 0.34 * Math.pow(1 - i / 64, 1.4));
        if (!i) G.q(K.GLOW, X, Y, 20, 20, 0, [1.6, 1.7, 1.8], 1);
      }
      if (b > end - 20) G.q(K.GLOW, gx, gy, 120, 120, 0, BLU, 1.1 * sst(end - 20, end + 22, b) * Math.exp(-Math.max(0, b - end) * 0.014) * (1 - sst(230, 330, b)));
    });
  }
  /** Three knocks from below, then the break; and a small push as you pick. */
  private camera(s: SceneState): void {
    const c = s.cam, o = s.o;
    c[0] = 0; c[1] = 0; c[2] = 1;
    const thump = (b: number, a: number): void => { if (b > 0 && b < 520) { const k = a * Math.exp(-b * 0.011); c[1] += Math.sin(b * 0.026) * k; c[2] -= 0.0009 * a * Math.sin(Math.min(Math.PI, b * 0.016)); } };
    const punch = (b: number, a: number): void => { if (b > 0 && b < 460) c[2] += a * Math.exp(-b * 0.0105) * Math.sin(Math.min(Math.PI * 0.98, 0.35 + b * 0.012)); };
    if (s.p < 0 && s.k === 0 && o < BRK + 560) {
      thump(o - 150, 3); thump(o - 330, 4.5); thump(o - 510, 6.5); thump(o - BRK, 13); punch(o - BRK, 0.034);
      c[2] += 0.022 * eIn(seg(o, 0, BRK)) * (1 - eOut(seg(o, BRK, BRK + 260)));
      if (o > BRK && o < BRK + 420) { const k = 7 * Math.exp(-(o - BRK) * 0.009); c[0] += k * Math.sin(o * 0.071); c[1] += k * Math.cos(o * 0.093); }
    }
    if (s.p >= 0) punch(s.p + 1, 0.016);
    // never show the end of the picture
    c[2] = Math.max(c[2], 1 + 2 * Math.max(Math.abs(c[0]) / 1600, Math.abs(c[1]) / 900));
  }

  draw(G: BreakGL, s: SceneState): void {
    const P = s.epic ? EPIC : BASIC, t = s.T * 0.001, up = s.p < 0 && s.k === 0, o = s.o, ms = s.p >= 0 ? RF1 - RF0 : s.k > 0 ? 600 : 900;
    const u = s.p >= 0 ? seg(s.p, RF0, RF1) : s.k > 0 ? seg(s.k, 0.20, 0.93) : -1, shut = s.p < 0 && s.k >= 1 && !s.kb, ka = shut ? s.ka : 0;
    const op = up ? sst(BRK - 20, BRK + 240, o) : 1 - sst(0.35, 1, u), bst = up ? sst(BRK - 20, BRK + 30, o) * Math.exp(-Math.max(0, o - BRK - 30) * 0.004) : 0, rol = s.r < 9e8 ? bell(seg(s.r, 0, 620)) : 0;
    const S: Ctx = { P, t, op, bst, rol, set: up ? sst(THR + 250, THR + 800, o) : s.p >= 0 ? 1 : 1 - sst(0, 0.25, s.k), lava: s.p >= 0 ? sst(0, 260, s.p) * (1 - sst(RF0 + 120, RF0 + 620, s.p)) : 0 };
    const A = up ? sst(40, BRK, o) : 1 - sst(0.55, 1, u), dim = 0.57 * A, amb = 1 - dim, open = up ? o >= BRK - 4 : u < 1;
    this.camera(s);
    G.begin();
    if (open) this.shaft(G, s, S); else G.lit('stone', STONE_RECT, amb, ZERO, []);
    if (open && op > 0) G.edge('shade', ZERO, 0.95 * clamp(op * 1.4));
    const pul = 0.72 + 0.28 * Math.exp(-((((o - 150) % 180) + 180) % 180) * 0.012), fog = mul(P.h, 0.045);
    if (up) {
      if (o < BRK + 1000) this.stones(G, { f: o - BRK, fin: 1, ms, crack: 1.62 * Math.pow(seg(o, 130, 660), 0.95), heat: sst(120, 560, o) * (0.45 + 0.75 * eIn(seg(o, 130, BRK))) * pul * 1.25, press: eIn(seg(o, 330, BRK)), lit: 0.8 + 0.9 * bst, heave: eIn(seg(o, 330, BRK)) + 0.25 * sst(130, 330, o), hot: P.hot, fog, amb });
    } else {
      this.stones(G, {
        u: s.p >= 0 ? (s.p - RF0) / ms : shut ? 1 + (ka + 80) / ms : s.k > 0.93 ? 1 + ((s.k - 0.93) * 80) / 0.07 / ms : u,
        fin: s.p >= 0 ? 1 - sst(RF1 + 260, RF1 + 690, s.p) : s.kb ? 1 - sst(0.80, 0.995, s.k) : 1 - sst(200, 780, ka), ms, crack: 2, heat: 0, press: 0, lit: 0.35, heave: 0, hot: P.hot, fog, amb,
      });
    }
    // the real board fades in and out under the scene, never swapped on one frame
    G.hole(up ? sst(0, 66, o) : s.p >= 0 ? 1 - sst(RF1 + 475, RF1 + 690, s.p) : shut ? 1 - sst(120, 700, ka) : s.kb ? 1 - sst(0.955, 1, s.k) : 1, dim);
    if (up && o < BRK + 640) this.cracks(G, o, P, pul);
    const gl = op * (0.07 + 0.30 * bst + 0.10 * rol), rims: Light[] = [[560, 178, 150, gl], [1050, 178, 150, gl], [560, 614, 150, gl], [1050, 614, 150, gl], [300, 392, 140, gl], [1312, 392, 140, gl]];
    if (gl > 0.002) G.lit('board', BOARD_RECT, 0, P.l, rims, true);
    const rg = up ? 0.20 * sst(300, BRK, o) + 0.75 * bst + 0.26 * op : 0.26 * op + 0.20 * (s.p >= 0 ? 1 - sst(0, 260, s.p) : 1 - sst(0, 0.25, s.k));
    const bl = u >= 0 ? clamp(u * 5) * 0.42 * (s.p >= 0 ? Math.exp(-Math.max(0, s.p - RF1) * 0.0062) * (1 - sst(RF1 + 480, RF1 + 700, s.p)) : s.kb ? 1 - sst(0.80, 1, s.k) : Math.exp(-ka * 0.0050) * (1 - sst(300, 790, ka))) : 0;
    const sl = s.p >= RF1 ? Math.exp(-(s.p - RF1) * 0.0052) * (1 - sst(RF1 + 480, RF1 + 700, s.p)) : 0;
    G.edge('light', mul(P.h, 0.9), rg * 0.9); G.edge('light', [0.12, 0.8, 1.7], clamp(bl + sl));
    if (u > 0 && u < 1.001) this.crystals(G, s.T, (s.p >= 0 ? 1 - sst(RF1, RF1 + 620, s.p) : 1) * sst(0, 0.14, u) * (s.k > 0 && s.p < 0 ? (s.kb ? 1 - sst(0.80, 1, s.k) : 1 - sst(60, 720, ka)) : 1));
    if (up) this.burst(G, o - BRK, P);
    this.corona(G, s.slot[0], s.slot[1], s.slotR, sst(60, 420, o) * (1 - sst(0.1, 0.8, s.k)) * (s.p < SLAM ? 1 : Math.exp(-(s.p - SLAM) * 0.007) * (1 - sst(SLAM + 500, SLAM + 800, s.p))), s.epic ? VIO : GOLD, s.T, 1);
    if (s.k < 1 && s.p < 1300 && (!up || o > THR)) this.runes(G, s, S);
    this.mine(G, s, t);
    this.seal(G, s);
  }
  private crystals(G: BreakGL, T: number, al: number): void {
    if (al <= 0) return;
    GEMS.forEach(([x, y], g) => { const k = 0.95 + 0.05 * Math.sin(T * 0.004 + g * 2); G.q(K.GLOW, x, y, 190 * k, 190 * k, 0, BLU, 0.30 * al); G.q(K.GLOW, x, y, 100 * k, 100 * k, 0, BLU, 0.70 * al); G.q(K.GLOW, x, y, 38, 38, 0, [0.6, 1.5, 2.3], 0.70 * al); });
  }
  /** Dust and light out of the cracks as they run. */
  private cracks(G: BreakGL, o: number, P: Look, pul: number): void {
    const aft = o < BRK ? 1 : Math.exp(-(o - BRK) * 0.016), cr = 1.62 * Math.pow(seg(o, 130, 660), 0.95);
    for (let i = 0; i < 26; i++) {
      const l = 360 + 260 * R(i, 1031), v = (o - 190 - 460 * R(i, 1032)) / l;
      if (v <= 0 || v >= 1) continue;
      const a = R(i, 1033) * TAU, r = R(i, 1034) * seg(o, 130, 640), x = CX + Math.cos(a) * 430 * r, y = CY + Math.sin(a) * 185 * r;
      G.q(K.SMOKE, x, y - 24 * v, L(12, 44, v), L(12, 40, v), a, [0.72, 0.60, 0.50], 0.34 * (1 - v) * sst(0, 0.15, v), { add: 0, sd: i, p: 0.32 + 0.3 * v });
      G.q(K.GLOW, x + 20 * Math.cos(a) * v, y - 60 * v, 3.4, 3.4, 0, P.w, 1.1 * (1 - v));
    }
    for (let i = 0; i < 31; i++) {
      const x = CX + (i - 15) * 34, y = crackY(x), a = Math.max(0, 1 - Math.abs(i - 15) / 15.5), on = sst(0, 0.45, cr - crackT(x, y));
      G.q(K.GLOW, x, y, 44, 12 + 46 * a, 0, P.h, 0.26 * on * (0.35 + 0.65 * a) * pul * aft);
      if (a > 0.3) G.q(K.GLOW, x, y, 36, 6 + 17 * a, 0, P.w, 0.22 * on * a * pul * aft);
    }
  }
  private burst(G: BreakGL, b: number, P: Look): void {
    if (b < 0 || b >= 1300) return;
    if (b < 900) { const on = sst(-12, 30, b); G.q(K.GLOW, CX, CY, 400, 130, 0, P.h, 0.55 * on * Math.exp(-b * 0.010)); G.q(K.GLOW, CX, CY, 170, 74, 0, P.w, 0.95 * on * Math.exp(-b * 0.014)); }
    for (let i = 0; i < 9; i++) { const x = CX + (i - 4) * 108, d = Math.abs(i - 4) * 16; if (b > d) G.q(K.GLOW, x, crackY(x) - (16 * (b - d)) / 300, 84, 58 + 40 * seg(b, d, d + 260), 0, i & 1 ? P.h : P.w, 0.50 * sst(0, 45, b - d) * Math.exp(-(b - d) * 0.011)); }
    for (let i = 0; i < 30; i++) {
      const l = 700 + 520 * R(i, 1041), v = b / l;
      if (v >= 1) continue;
      const a = R(i, 1042) * TAU, r = 70 + 430 * eOut(v) * (0.5 + 0.5 * R(i, 1043));
      G.q(K.SMOKE, CX + Math.cos(a) * r, CY + Math.sin(a) * r * 0.46 - 20 * v, L(50, 150, eOut(v)), L(40, 115, eOut(v)), a + v, [0.34, 0.27, 0.23], 0.62 * Math.pow(1 - v, 1.6) * sst(0, 0.08, v), { add: 0, sd: i + 60, p: 0.28 + 0.42 * v });
    }
    this.sparks(G, b, CX, CY, 64, 1051, P.w, 1500, 780, 900, 60, 40); this.sparks(G, b, CX, CY, 40, 1061, P.h, 900, 900, 700, 90, 80, 1.3);
  }
}
