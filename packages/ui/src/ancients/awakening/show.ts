import type { AncientId } from '@game/sim';
import type { Engine, Rgb } from './engine';
import type { NameWord } from './names';

/**
 * THE AWAKENING, AS A PURE FUNCTION OF TIME (R-ANCIENT-AWAKENING-01, owner's chosen mix 2026-12-29). Every beat is drawn
 * from `t` (ms since the start) alone, so a slow frame never drifts it and a stepped clock films it.
 *   CHARGE  three rune rings draw round the hero power, spin against each other and lock one by one; a held beat; shut.
 *   WIPE    the outer ring flies open over the Shop. Inside it is darkness and six backlit outlines; their eyes catch in
 *           pairs from the outside in, each name with them; then the light comes up from the middle.
 *   CHOICE  the offered three flare, the other three fall away, and each of the three takes a third of the screen.
 */
export interface SheetSet { back: WebGLTexture; figure: WebGLTexture; front: WebGLTexture }
export interface ShowInput {
  sheets: Readonly<Record<AncientId, SheetSet>>;
  names: Readonly<Record<AncientId, NameWord>>;
  /** Slots of the offered Ancients in `CAST` order, left to right. */
  offer: readonly number[];
  /** The hero power, in world units, and its size against the one this was tuned on. */
  x: number; y: number; k: number;
  /** The awakening's colours: main, light. */
  main: Rgb; light: Rgb;
}
/** The pick: which throne, and ms since the click. */
export interface ShowPick { slot: number; ms: number; fadeMs: number }

/** The owner's dials (2026-12-29). */
const LOOK = { shake: 0.6, punch: 0.25, glow: 0.35, drama: 0.7, sparks: 0.6, back: 0.6, hold: 250 };
const START = 350, CHARGE = 1700, WIPE_K = 0.8, STAND = 350, CHOICE = 1450;
/** When the light comes up, in the wipe's own time. */
const LIGHT = 1650 + LOOK.hold;
const WIPE = 2350 + LOOK.hold;
const BURST = START + CHARGE, STAND_AT = BURST + WIPE * WIPE_K, PICK_AT = STAND_AT + STAND;
/** Ms from the start: the ring bursts open, all six stand lit, three are chosen, the choice is open. */
export const AWAKEN_TIMES = { charge: START, burst: BURST, stand: STAND_AT, pick: PICK_AT, text: PICK_AT + 1060, done: PICK_AT + CHOICE } as const;
/** The three locks, ms from the start. */
export const LOCKS = [560, 880, 1200] as const;
/** The panels lean by this much each side of centre. */
const LEAN = 42;

interface Member { id: AncientId; rgb: Rgb; hot: Rgb; mx: number; eyes: readonly (readonly [number, number])[]; dim?: readonly [number, number]; front: number; uv?: readonly number[]; em: number }
const WHITE: Rgb = [1, 1, 1];
const clamp = (v: number, a = 0, b = 1): number => (v < a ? a : v > b ? b : v);
const lerp = (a: number, b: number, k: number): number => a + (b - a) * k;
const seg = (t: number, a: number, b: number): number => clamp((t - a) / (b - a));
const smooth = (k: number): number => k * k * (3 - 2 * k);
const in2 = (k: number): number => k * k, in3 = (k: number): number => k ** 3, in4 = (k: number): number => k ** 4;
const out2 = (k: number): number => 1 - (1 - k) ** 2, out3 = (k: number): number => 1 - (1 - k) ** 3;
const io = (k: number): number => (k < 0.5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2);
/** A fixed random number per (piece, use): the same burst every time, and nothing to store. */
const R = (i: number, s = 0): number => { const v = Math.sin(i * 127.1 + s * 311.7 + 7.3) * 43758.5453; return v - Math.floor(v); };
/** Up to 1 at `at`, then away. */
const pulse = (t: number, at: number, up: number, down: number): number => (t < at - up ? 0 : t < at ? smooth((t - at + up) / up) : Math.max(0, 1 - (t - at) / down) ** 2);
const mixc = (a: Rgb, b: Rgb, k: number): Rgb => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
const mul = (a: Rgb, k: number): Rgb => [a[0] * k, a[1] * k, a[2] * k];
export const rgbOf = (h: string): Rgb => { const n = parseInt(h.replace('#', ''), 16); return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; };

/** A hero theme's glow, richer: those are pastels made for a soft halo, and light added over the bright board washes out. */
export const vivid = (h: string): Rgb => { const c = rgbOf(h), lo = Math.min(...c) * 0.7, top = Math.max(...c) - lo; return [(c[0] - lo) / top, (c[1] - lo) / top, (c[2] - lo) / top]; };

const member = (id: AncientId, c: string, mx: number, eyes: Member['eyes'], front: number, x: Partial<Member> = {}): Member => {
  const rgb = rgbOf(c);
  return { id, rgb, hot: mixc(rgb, WHITE, 0.55), mx, eyes, front, em: 0.75, ...x };
};
/** The six, left to right. `mx` = the mask's centre across its sheet; `eyes` in sheet pixels (1024 x 1536); `front` = the
 *  front sheet's height at 900 wide; `dim` = the eye that also lights in the dark (Fortune's coins hide Death's other). */
export const CAST: readonly Member[] = [
  member('death', '#1fd59a', 0.527, [[586, 383]], 671, { dim: [487, 385] }),
  member('fortune', '#ffbe3a', 0.54, [[510, 392], [603, 372]], 573, { uv: [0.1, 0.2, 0.8, 0.8], em: 0.35 }),
  member('war', '#ff4630', 0.51, [[564, 462]], 878),
  member('genesis', '#35e0b4', 0.52, [[474, 401], [554, 409]], 579),
  member('time', '#8f7bff', 0.52, [[479, 411], [589, 422]], 444),
  member('bonds', '#d65cff', 0.555, [[468, 422], [597, 435]], 966),
];
const rank = (i: number): number => Math.min(i, 5 - i);

interface Strip {
  xl: number; xr: number; cx: number; hB: number; L: number; F: number; rim: number; ld: [number, number]; emis: number; eye: number; fy: number;
  fh: number; ftop: number; fa: number; ba: number; fL: number; front: number; frontW: number; z: number; seam: number; bk: number; rays: number;
  no: number; nf: number; nx: number; na: number;
}
interface Realm { z: number; soft: number; mist: number; s: Strip[]; unit: number; x0: number }

function realmOf(e: Engine): Realm {
  const unit = e.hw / 3, x0 = 960 - e.hw;
  return { z: 1, soft: 0, mist: 1, unit, x0, s: CAST.map((_, i) => ({
    xl: x0 + i * unit - (i ? 0 : 500), xr: x0 + (i + 1) * unit + (i > 4 ? 500 : 0), cx: x0 + (i + 0.5) * unit, hB: 1190, L: 1, F: 0, rim: 0, ld: [-0.5, -0.8],
    emis: 1, eye: 0, fy: 0, fh: 1000, ftop: 166, fa: 1, ba: 1, fL: 1, front: 1, frontW: 590, z: rank(i), seam: 0, bk: 0, rays: 0, no: 0, nf: 0, nx: 0, na: 1,
  })) };
}

// ── small pieces ──
/** A carved ring: two lines with `n` runes between them, drawn as far round as `prog`. */
function runeRing(e: Engine, x: number, y: number, r: number, n: number, turn: number, prog: number, c: Rgb, a: number, o: { band?: number; hot?: number; th?: number; seed?: number; glow?: number; sweep?: number } = {}): void {
  if (a <= 0.003 || r < 4) return;
  const band = o.band ?? Math.max(18, r * 0.2), th = o.th ?? 0.014, col = mul(c, o.hot ?? 1), sweep = o.sweep ?? -1;
  const ring = (rr: number, w: number, cc: Rgb, al: number, add: number, sw: number): void => e.q(2, x, y, rr / 0.7, rr / 0.7, 0, cc, al, add, w, prog, sw);
  ring(r + 2, th * 2.6, [0.06, 0.03, 0.02], a * 0.55, 0, -1);
  ring(r + band + 2, th * 2, [0.06, 0.03, 0.02], a * 0.5, 0, -1);
  ring(r + band / 2, band * 0.62 / r, [0.05, 0.025, 0.02], a * 0.42, 0, -1);
  ring(r, th, col, a, 1, sweep);
  ring(r + band, th * 0.7, col, a, 1, sweep);
  const m = r + band / 2, gs = band * 0.6;
  for (let i = 0; i < n; i++) {
    const k = i / n, ap = clamp((prog - k) * 6);
    if (!ap) continue;
    const an = turn + k * Math.PI * 2 - Math.PI / 2;
    e.q(3, x + Math.cos(an) * m, y + Math.sin(an) * m, gs * (2 - ap), gs * (2 - ap), an + Math.PI / 2, col, a * ap, 1, (i * 5 + (o.seed ?? 0)) % 16, o.glow ?? 1);
  }
}
/** THE RINGS' LOOK (owner 2026-12-29: "whispy and aura esque" instead of hard, runic lines; the spin and the timing stay. He picked silk). */
export type RingStyle = 'smoke' | 'silk' | 'tendrils' | 'aura' | 'runes';
const RING_KIND: Record<RingStyle, number> = { smoke: 16, silk: 17, tendrils: 18, aura: 19, runes: 0 };
export const RING_STYLE = 'silk' as RingStyle;
const WISPY = RING_KIND[RING_STYLE];
/** A ring of smoke and light. `tight`: 0 loose, 1 locked. `lean`: one layer less, for a passing puff. */
function wispRing(e: Engine, x: number, y: number, r: number, turn: number, prog: number, c: Rgb, a: number, o: { hot?: number; seed?: number; tight?: number; lean?: boolean } = {}): void {
  if (a <= 0.003 || r < 4) return;
  const s = r * 1.1 / 0.6, hot = mul(c, o.hot ?? 1), sd = o.seed ?? 0, tight = o.tight ?? 0;
  e.q(WISPY, x, y, s, s, turn, mul(c, 0.42), a * 0.55, 0, tight, prog, sd);
  e.q(WISPY, x, y, s, s, turn, hot, a * 0.85, 1, tight, prog, sd);
  if (!o.lean) e.q(WISPY, x, y, s * 1.05, s * 1.05, turn * 0.62 + 2.1, hot, a * 0.4, 1, tight * 0.5, prog, sd + 3.4);
}
/** Soft motes thrown out of a lock, curling as they go. */
function puffs(e: Engine, x: number, y: number, t: number, n: number, seed: number, c: Rgb, v: number): void {
  for (let i = 0; i < n; i++) {
    const k = t / (420 + 460 * R(i, seed));
    if (k < 0 || k >= 1) continue;
    const an = R(i, seed + 1) * 6.283 + out2(k) * 0.7, d = v * (0.35 + 0.65 * R(i, seed + 2)) * out3(k) * 0.42, s = 5 + 9 * R(i, seed + 3);
    e.q(0, x + Math.cos(an) * d, y + Math.sin(an) * d, s, s, 0, c, (1 - k) * 0.8);
  }
}
/** Light drawn in from the table as soft curling wisps. */
function inWisps(e: Engine, x: number, y: number, c: number, A: Rgb): void {
  if (c > 1450) return;
  for (let i = 0; i < 26 * LOOK.sparks; i++) {
    const l = 520 + 420 * R(i, 11), u = (c - 200 - R(i, 12) * (1250 - l * 0.8)) / l;
    if (u < 0 || u > 1) continue;
    const a0 = R(i, 13) * 6.283, r0 = 220 + 460 * R(i, 14), al = Math.sin(u * 3.14);
    for (let j = 0; j < 18; j++) {
      const v = Math.max(0, u - j * 0.011), r = r0 * (1 - in2(v)) + 40, an = a0 + in2(v) * 2.2 + Math.sin(v * 7 + i) * 0.1, s = (21 - j * 0.7) * (1 - 0.4 * v);
      e.q(0, x + Math.cos(an) * r, y + Math.sin(an) * r, s, s, 0, mixc(A, WHITE, 0.35 - j * 0.015), al * (0.2 - j * 0.0105));
    }
  }
}
function burstSparks(e: Engine, x: number, y: number, t: number, n: number, seed: number, c: Rgb, o: { v: number; life: number; g?: number; s: number }): void {
  if (t < 0 || t > o.life * 1.4) return;
  for (let i = 0; i < n; i++) {
    const l = o.life * (0.5 + 0.9 * R(i, seed)), k = t / l;
    if (k >= 1) continue;
    const a = (R(i, seed + 1) - 0.5) * 6.283, v = o.v * (0.25 + R(i, seed + 2)), vv = Math.exp(-3.2 * k), d = v * (1 - vv) / 3.2 * (l / 700), gy = (o.g ?? 260) * k * k * (l / 900), s = o.s * (0.6 + R(i, seed + 3));
    e.q(1, x + Math.cos(a) * d, y + Math.sin(a) * d + gy, (6 + 46 * vv) * s, 2.3 * s, Math.atan2(Math.sin(a) * vv * 3 + gy / 400, Math.cos(a) * vv * 3), mul(mixc(c, WHITE, R(i, seed + 4) * 0.5), 1.7), (1 - k) ** 1.2);
  }
}
function flare(e: Engine, x: number, y: number, s: number, c: Rgb, a: number): void {
  e.q(4, x, y, s, s * 0.34, 0, c, a, 1, 22);
  e.q(0, x, y, s * 0.22, s * 0.22, 0, c, a * 0.7);
}
const beams = (e: Engine, x: number, y: number, r: number, c: Rgb, a: number, seed: number, t: number): void => e.q(6, x, y, r, r, seed, c, a, 1, seed * 3.7, t * 0.001);

// ── the charge ──
const shutAt = (c: number): number => in4(seg(c, 1420, 1700));
const drainAt = (c: number): number => 0.55 * seg(c, 200, 1300);
/** How far the hero power swells (1 = its own size) `ms` into the awakening. The gate plays it on the button itself. */
export function powerSwell(ms: number): number {
  const c = ms - START, pw = LOCKS.reduce<number>((s, l) => s + (c > l ? 1 : 0), 0) / 3;
  return 1 + pw * 0.1 + LOCKS.reduce<number>((s, l) => s + pulse(c, l, 40, 260) * 0.1, 0) - shutAt(c) * 0.25;
}
const RINGS = [[92, 8, 1, 2.6, 34], [146, 12, -1, 2.2, 44], [212, 16, 1, 1.9, 54]] as const;
function charge(e: Engine, st: ShowInput, c: number): void {
  const { x, y, k: z, main: A, light: Lt } = st, shut = shutAt(c), hush = seg(c, 1290, 1400) * (1 - shut), pw = LOCKS.reduce<number>((s, l) => s + (c > l ? 1 : 0), 0) / 3;
  e.q(14, x, y, 3200, 3200, 0, [0, 0, 0], drainAt(c), 0, 3200);
  e.q(0, x, y, 430 * z, 430 * z, 0, A, 0.1 * seg(c, 0, 900) + 0.2 * pw + shut * 0.4);
  beams(e, x, y, (430 + pw * 260) * z, A, 0.22 * pw + 0.5 * shut, 2, c * 1.4);
  RINGS.forEach(([r0, n, dir, spin, band], i) => {
    const r = r0 * z, t0 = i * 150, lock = LOCKS[i]!, w = seg(c, t0, lock), hit = pulse(c, lock, 30, 420), lit = c > lock ? 1 : 0.68;
    const turn = dir * spin * (1 - out3(w)) + (c > lock ? 0 : dir * 0.08 * Math.sin(w * 3.14));
    const rr = r * (1 + hit * 0.07 - shut * 0.86) * (1 + 0.5 * (1 - out3(seg(c, t0, t0 + 360))));
    if (WISPY) wispRing(e, x, y, rr * 1.12, turn * 1.25 + dir * c * 0.00042, out2(seg(c, t0, t0 + 420)) * 1.08, mixc(A, Lt, 0.25 + hit * 0.6), (0.8 * lit + hit * 0.8) * (1 - hush * 0.35),
      { hot: 0.9 + lit * 0.3 + hit * 0.9, seed: i * 5.3 + 1, tight: c > lock ? 1 - hit * 0.4 : 0 });
    else runeRing(e, x, y, rr, n, turn, out2(seg(c, t0, t0 + 420)) * 1.08, mixc(A, Lt, 0.35 + hit * 0.6), (0.95 * lit + hit) * (1 - hush * 0.35),
      { hot: 0.8 + lit * 0.35 + hit * 0.7, th: 3.2 / r, seed: i * 7, sweep: c > lock ? seg(c, lock, lock + 380) * 1.2 : -1, glow: 0.7 + hit, band: band * z * (1 - shut * 0.8) });
    if (c > lock && WISPY) {
      const u = seg(c, lock, lock + 620);
      puffs(e, x, y, c - lock, Math.round((14 + i * 8) * LOOK.sparks), 20 + i, Lt, 640 + i * 160);
      wispRing(e, x, y, r * (1 + 1.15 * out3(u)), turn + dir * u * 0.8, 1.1, A, (1 - u) ** 1.5 * 0.7, { seed: i * 2.7 + 9, lean: true });
    } else if (c > lock) {
      burstSparks(e, x, y, c - lock, Math.round((16 + i * 10) * LOOK.sparks), 20 + i, Lt, { v: 520 + i * 130, life: 460, g: 60, s: 0.8 });
      const u = seg(c, lock, lock + 420), ro = r * (1 + 1.5 * out3(u));
      e.q(8, x, y, ro, ro, 0, A, (1 - u) * 0.8, 1, 0.05, i * 9);
    }
  });
  // light streaming in from the table
  if (WISPY) inWisps(e, x, y, c, A);
  else for (let i = 0; i < 70 * LOOK.sparks; i++) {
    const l = 380 + 420 * R(i, 11), t0 = 200 + R(i, 12) * (1250 - l * 0.8), u = (c - t0) / l;
    if (u < 0 || u > 1 || c > 1450) continue;
    const an = R(i, 13) * 6.283 + in2(u) * 1.1, r = (200 + 620 * R(i, 14)) * (1 - in2(u)) + 40;
    e.q(1, x + Math.cos(an) * r, y + Math.sin(an) * r, 8 + 36 * u, 2.2, an + Math.PI - 0.35, mul(mixc(A, WHITE, 0.4), 1.5), Math.sin(u * 3.14) * 0.9);
  }
  flare(e, x, y, (300 * hush + 700 * shut) * z, Lt, hush * 0.5 + shut);
  // the hero power's own rim, catching the light
  const s = 66 * z * powerSwell(c + START), k = in2(clamp(c / CHARGE));
  e.q(2, x, y, s / 0.7, s / 0.7, 0, mul(mixc(A, WHITE, 0.5), 1.6), WISPY ? 0.15 + k * 0.35 : 0.3 + k * 0.7, 1, WISPY ? 0.1 : 0.05, 1.1, -1);
  e.q(0, x, y, s * 1.3, s * 1.3, 0, mixc(A, Lt, 0.5), k * 0.55);
}

// ── the wipe ──
const OPEN = 960;
const ringR = (st: ShowInput, e: Engine, w: number): number => 60 + Math.max(2250, Math.hypot(Math.abs(st.x - 960) + e.hw, Math.max(st.y, 1080 - st.y)) + 90) * in2(seg(w, 0, 900)) + 60 * seg(w, 0, 200);
function wipe(e: Engine, st: ShowInput, w: number, rl: Realm): void {
  const reach = ringR(st, e, 900) - 120;
  rl.soft = w < LIGHT + 560 ? 110 * (1 - smooth(seg(w, LIGHT, LIGHT + 560))) + 0.001 : 0;
  rl.z = 1.1 - 0.05 * seg(w, 0, LIGHT) - 0.05 * io(seg(w, LIGHT - 120, LIGHT + 650));
  rl.mist = seg(w, LIGHT, LIGHT + 500);
  rl.s.forEach((s, i) => {
    const pass = 900 * Math.sqrt(clamp((Math.hypot(s.cx - st.x, 520 - st.y) - 60) / reach)) + 60, eye = 1150 + rank(i) * 130 + (i > 2 ? 45 : 0), at = LIGHT + (2 - rank(i)) * 80;
    s.L = Math.max(out2(seg(w, at, at + 420)), 0.04);
    s.F = pulse(w, at, 40, 420) * 0.8;
    s.rim = 1.5 * (1 - s.L) + pulse(w, pass, 120, 620) * 1.6 + pulse(w, at, 100, 500) * 2;
    const k = smooth(seg(w, pass, pass + 700)), m = smooth(seg(w, at, at + 420));
    s.ld = [lerp(lerp((st.x - s.cx) / 900, (960 - s.cx) / 800, k), -0.5, m), lerp(lerp(0.35, -0.5, k), -0.8, m)];
    s.eye = Math.max(pulse(w, eye, 50, 900) * 1.9, w > eye ? 0.7 * (1 - s.L * 0.85) : 0);
    s.emis = 0.1 + 0.45 * seg(w, eye, eye + 260) + s.L * 0.45;
    s.front = seg(w, at, at + 400);
    s.bk = 0.75 * LOOK.back * (seg(w, pass, pass + 500) * 0.7 + 0.5 * seg(w, eye, eye + 300)) * (1 - s.L);
    s.no = out2(seg(w, eye - 40, eye + 420)) * 0.9;
    s.nf = seg(w, at - 40, at + 520);
    s.nx = pulse(w, at + 160, 120, 460) * 0.26;
    if (i === 0) s.eye *= 1 - seg(w, at, at + 420);
  });
}
/** The locked rings flying open, over the hole. */
function openRing(e: Engine, st: ShowInput, w: number, r: number): void {
  const { x, y, main: A, light: Lt } = st, f = 1 - seg(w, 720, OPEN);
  if (WISPY) {
    wispRing(e, x, y, r * 1.02, w * 0.0011, 1.1, mixc(A, Lt, 0.4), f * 0.85, { hot: 1.15, tight: 0.4, seed: 4 });
    [0.72, 0.48].forEach((k, j) => wispRing(e, x, y, r * k, -w * 0.0014 * (j ? -1 : 1), 1.1, A, f * (0.5 - j * 0.15), { seed: 8 + j * 3, lean: true }));
    puffs(e, x, y, w, Math.round(70 * LOOK.sparks), 100, Lt, 2600);
    return;
  }
  runeRing(e, x, y, r, 40, w * 0.0006, 1.1, mixc(A, Lt, 0.5), f, { band: 40 + r * 0.055, hot: 1.9, th: 0.0045 + 1.2 / r, glow: 1.3 });
  [0.8, 0.62, 0.45].forEach((k, j) => runeRing(e, x, y, r * k, 26 - j * 5, -w * 0.001 * (j % 2 ? 1 : -1), 1.1, A, f * (0.42 - j * 0.1), { band: 26 + r * 0.03, th: 0.004 + 1 / r }));
  burstSparks(e, x, y, w, Math.round(130 * LOOK.sparks), 100, Lt, { v: 2300, life: 900, s: 1.5 });
  e.q(8, x, y, r * 1.18, r * 1.18, 0, Lt, f * 0.7, 1, 0.02, 2);
}

// ── the choice ──
function choose(e: Engine, st: ShowInput, p: number, rl: Realm): void {
  const lit = pulse(p, 150, 150, 240) * 0.8 + pulse(p, 470, 140, 420), wide = io(seg(p, 520, 1080)), drop = seg(p, 430, 760), full = e.hw * 2 / Math.max(1, st.offer.length);
  let x = rl.x0;
  rl.s.forEach((s, i) => {
    const slot = st.offer.indexOf(i), on = slot >= 0, w = lerp(rl.unit, on ? full : 0, wide), a = x;
    x += w;
    s.xl = a - (a < rl.x0 + 0.5 ? 500 : 0);
    s.xr = a + w + (a + w > 960 + e.hw - 0.5 ? 500 : 0);
    s.cx = a + w / 2;
    if (w < 1) s.xl = s.xr = a;
    if (on) {
      s.seam = Math.max(lit, 0.25 * wide);
      s.rim = Math.max(s.rim, lit * 2.3);
      s.F += lit * 0.22 + pulse(p, 1080, 60, 420) * 0.5;
      s.eye = Math.max(lit * 0.9, pulse(p, 1080, 60, 700) * 1.6);
      s.z = 10 + slot; s.fh = lerp(1000, 1120, wide); s.ftop = lerp(s.ftop, 106, wide); s.frontW = lerp(590, 790, wide); s.hB = lerp(1190, 1240, wide);
      s.rays = Math.max(lit * 0.3, 0.22 * wide);
    } else {
      const k = seg(p, 60, 460);
      s.L *= 1 - 0.88 * out2(k); s.emis = 1 - k; s.fy += 1150 * in3(drop); s.front *= 1 - k; s.fa = drop < 1 ? 1 : 0; s.z = -1;
      if (wide >= 1) s.ba = 0;
    }
    s.na = 1 - seg(p, 380, 560);
  });
}

// ── drawing the six places ──
const ORDER = [0, 5, 1, 4, 2, 3] as const;
function drawRealm(e: Engine, st: ShowInput, rl: Realm, t: number): void {
  const T = t * 0.001, cam = Math.sin(T * 0.55) * 9, zz = rl.z, zx = (x: number): number => 960 + (x - 960) * zz, zy = (y: number): number => 560 + (y - 560) * zz, D = LOOK.drama;
  for (const i of ORDER) {
    const s = rl.s[i]!, a = CAST[i]!;
    if (s.xr - s.xl < 1 || s.ba <= 0) continue;
    const h = s.hB * Math.max(1, zz) * (1 + 0.02 * Math.sin(T * 0.3 + i)), w = h * 2 / 3, over = (s.xr - s.xl + 90) * zz / w;
    e.art(st.sheets[a.id].back, { uMode: 1, uUV: a.uv ?? [0, 0, 1, 1], uRect: [zx(s.cx) + cam * 0.4, zy(540), w / 2 * Math.max(1, over), h / 2 * Math.max(1, over * (i % 5 ? 1 : 0.55))],
      uLit: s.L, uFlash: s.F * 0.8, uRim: a.rgb, uA: s.ba, uDrama: D, uClipOn: 1, uClip: [zx(s.xl), zx(s.xr), LEAN * zz, rl.soft] });
  }
  rl.s.forEach((s, i) => {
    const a = CAST[i]!;
    if (s.fa <= 0 || s.xr - s.xl < 40) return;
    const hy = zy(s.ftop + s.fh * 0.27 + s.fy), k = s.fa * LOOK.glow, halo = 330 * zz * s.fh / 1000;
    e.q(0, zx(s.cx), hy, halo, halo, 0, a.rgb, (0.1 + 0.13 * s.L + s.F * 0.35) * k);
    if (s.bk) { e.q(0, zx(s.cx), hy + 40, 400 * zz, 520 * zz, 0, a.rgb, s.bk * k); e.q(7, zx(s.cx), zy(760), 360, 420, 0, a.rgb, s.bk * 0.9 * s.fa, 0.5, i * 5.3, T, 1.8); }
    if (s.rays) beams(e, zx(s.cx), hy, 760 * zz, a.hot, s.rays * k, i + 1, t);
  });
  if (rl.mist > 0) rl.s.forEach((s, i) => { if (s.xr - s.xl > 60) e.q(7, zx(s.cx), zy(1010), 330, 190, 0, mixc(CAST[i]!.rgb, WHITE, 0.25), 0.22 * (0.3 + s.L) * s.ba * rl.mist, 0.55, i * 7.7, T, 2.2); });
  // the seams: a dark cut with a line of light in it, easing in as the places sharpen
  const cut = smooth(clamp(1 - rl.soft / 45));
  if (cut > 0.01) for (let i = 1; i < 6; i++) {
    const L = rl.s[i - 1]!, s = rl.s[i]!;
    if (s.ba <= 0 || L.ba <= 0) continue;
    const x = zx(s.xl), sk = LEAN * zz, lit = Math.max(L.seam, s.seam), c = CAST[L.seam > s.seam ? i - 1 : i]!;
    e.q(13, x, 540, 9, Math.hypot(1080, 2 * sk) / 2 + 12, Math.atan2(1080, -2 * sk) - Math.PI / 2, [0.01, 0.01, 0.02], 0.85 * cut, 0, 0.27);
    e.line(x + sk, 0, x - sk, 1080, 9, c.hot, (0.18 + lit * 0.9) * Math.min(L.L + L.F, 1) * cut, 7, 0.98);
    if (lit > 0.01) e.line(x + sk, 0, x - sk, 1080, 70, c.rgb, lit * 0.75, 4.5, 0.98);
  }
  const front = [0, 1, 2, 3, 4, 5].sort((a, b) => rl.s[a]!.z - rl.s[b]!.z || a - b);
  for (const i of front) {
    const s = rl.s[i]!, a = CAST[i]!;
    if (s.fa <= 0) continue;
    const h = s.fh * zz * (1 + Math.sin(T * 1.15 + i * 1.9) * 0.004), w = s.fh * zz * 2 / 3, x = zx(s.cx) + cam + Math.sin(T * 0.6 + i * 2.2) * 2.4;
    const top = Math.max(zy(s.ftop + s.fy) + Math.sin(T * 0.8 + i) * 2, 1100 - h); // never show where the painting ends
    if (top > 1100) continue;
    e.art(st.sheets[a.id].figure, { uMode: 2, uRect: [x - (a.mx - 0.5) * w, top + h / 2, w / 2, h / 2], uLit: s.L, uFlash: s.F, uRim: mixc(a.rgb, WHITE, 0.22), uRimI: s.rim + 0.55 * D * s.L, uLd: s.ld,
      uEmis: s.emis * a.em * (1.1 + 0.25 * Math.sin(T * 2.1 + i * 1.3)), uMagic: a.rgb, uFlow: 1, uDrama: D, uA: s.fa });
    if (s.eye > 0) for (const [ex, ey] of s.bk && a.dim ? [...a.eyes, a.dim] : a.eyes) {
      const px = x + (ex / 1024 - a.mx) * w, py = top + ey / 1536 * h;
      e.q(0, px, py, 34 * h / 1000, 34 * h / 1000, 0, a.rgb, s.eye * 0.8);
      flare(e, px, py, (70 + 190 * Math.max(0, s.eye - 1)) * h / 1000, a.hot, Math.min(1, s.eye) * 0.8);
    }
    if (s.front > 0) {
      const fw = s.frontW * zz, fh = fw * a.front / 900;
      e.art(st.sheets[a.id].front, { uMode: 3, uRect: [zx(s.cx) + cam * 1.9, zy(1092) + s.fy * 1.3 * zz - fh / 2, fw / 2, fh / 2], uLit: s.L, uFlash: s.F * 0.7, uFlow: 1, uA: s.front * s.fa });
    }
  }
  // the names: a thin outline as the eyes light, filled as the light comes up
  rl.s.forEach((s, i) => {
    const a = CAST[i]!, k = Math.min(1, rl.unit / 320);
    if (s.na <= 0 || (s.no <= 0 && s.nf <= 0)) return;
    const word = st.names[a.id], x = rl.x0 + (i + 0.5) * rl.unit + LEAN * (1 - 148 / 1080) - (i === 5 ? 34 : 0), y = 74 - 10 * (1 - out3(s.nf)) - 30 * (1 - s.na);
    e.art(word.t, { uMode: 4, uRect: [x, y, word.w * k, word.h * k], uLit: s.nf, uRimI: s.no, uFlash: s.nx, uRim: a.rgb, uMagic: a.hot, uLd: s.nf < 1 ? [0, 1] : [-0.5, -0.8], uDrama: 1, uEmis: 0.5 * LOOK.glow, uSat: 1.5, uA: s.na });
  });
}
/** Slow motes of each Ancient's colour, rising in front of everything. */
function motes(e: Engine, rl: Realm, t: number, a: number): void {
  if (a <= 0) return;
  for (let i = 0; i < 90 * LOOK.sparks; i++) {
    const k = i % 6, s = rl.s[k]!;
    if (s.L <= 0.05 || s.ba <= 0 || s.xr - s.xl < 40) continue;
    const l = 3200 + 3000 * R(i, 1), u = ((t + R(i, 2) * l) % l) / l, z = (2 + 5 * R(i, 5) ** 3) * 2.6;
    e.q(0, s.cx + (R(i, 3) - 0.5) * Math.min(660, s.xr - s.xl) + Math.sin(t * 0.001 + i) * 18, 1090 - u * 900 * (0.5 + R(i, 4)), z, z, 0, CAST[k]!.hot, a * s.L * Math.sin(u * 3.14) * 0.75);
  }
}

/** The camera's kick at `t` (world units): on each lock, the burst, the light coming up and the thrones settling. */
export function shakeAt(t: number): number {
  const c = t - START, w = (t - BURST) / WIPE_K, p = t - PICK_AT;
  const kick = (at: number, now: number, amp: number, dur: number): number => (now >= at && now < at + dur ? amp * (1 - (now - at) / dur) ** 2 : 0);
  return LOOK.shake * (LOCKS.reduce<number>((s, l, i) => s + kick(l, c, 3 + i * 2.5, 260), 0) + kick(0, w, 20, 620) + kick(LIGHT + 80, w, 9, 420) + kick(1080, p, 12, 420));
}
/** The shake's own wobble, -1..1. */
export const wobble = (t: number, k: number): number => Math.sin(t * 0.083 + k * 9) * 0.6 + Math.sin(t * 0.137 + k * 4) * 0.4;

/** ONE FRAME, `t` ms in. */
export function drawAwakening(e: Engine, st: ShowInput, t: number, pick: ShowPick | null = null): void {
  e.t = t * 0.001;
  const c = t - START, w = (t - BURST) / WIPE_K, p = t - PICK_AT;
  const shocks: number[][] = [], ring = (x: number, y: number, r: number, amp: number, wd: number): void => { shocks.push([x, y, r, amp * LOOK.punch, wd]); };
  let fade = 1;
  if (w < 0) {
    e.begin(false);
    if (c > 0) charge(e, st, c);
  } else {
    e.begin(true);
    const rl = realmOf(e);
    wipe(e, st, w, rl);
    if (p > 0) choose(e, st, p, rl);
    if (pick) {
      const k = clamp(pick.ms / Math.max(1, pick.fadeMs));
      rl.s.forEach((s, i) => { if (st.offer[pick.slot] === i) { s.F += out2(seg(pick.ms, 0, 160)) * 0.9; s.rim += 2; s.eye = 2; } else { s.L *= 1 - out2(k); s.emis *= 1 - k; } });
      fade = 1 - smooth(k);
    }
    drawRealm(e, st, rl, t);
    motes(e, rl, t, seg(w, WIPE * 0.6, WIPE));
    if (p > 900) e.q(15, 960, 843, e.hw, 257, 0, [0.012, 0.012, 0.02], 0.9 * seg(p, 900, 1350), 0);
    if (w < OPEN) {
      const r = ringR(st, e, w);
      e.hole(st.x, st.y, r, mixc(st.main, st.light, 0.5), 0.55 * (1 - seg(w, 700, OPEN) * 0.6));
      openRing(e, st, w, r);
    }
    if (w < 1100) ring(st.x, st.y, w * 2.5, 70 * (1 - w / 1100), 150);
    if (p >= 1080 && p < 1900) ring(960, 1000, (p - 1080) * 2.2, 26 * (1 - (p - 1080) / 820), 130);
  }
  const shake = shakeAt(t), bang = pulse(w, 0, 1, 330);
  e.present({
    cam: [wobble(t, 1) * shake, wobble(t, 2) * shake, w < 0 ? 1 : 1 + 0.012 * smooth(seg(w, 0, WIPE)) + shake * 0.0009, wobble(t, 3) * shake * 0.0006],
    shocks, flash: [...st.light, bang * 0.62], bloom: 0.17 * LOOK.glow, chroma: (bang * 1.1 + shake * 0.06) * LOOK.punch + (shocks.length ? 0.4 : 0), vig: w > 0 ? 0.28 : 0,
    rad: [st.x, st.y, w < 0 ? 0 : bang * 0.1 * LOOK.punch], fade,
  });
}
