/**
 * MULTICAST DROP IN, the picture (R-FX-MULTICAST-DROP-01, owner 2026-12-18: *"lock this in and build it"*, the
 * "Drop in, light" concept at "Mostly solid" with the Reveal sound, Mirror blue).
 *
 * When a spell is cast again, a frameless copy of that spell's art, a soft oval the size of the minion's art, comes down
 * onto the spot the spell landed: bigger and a little blurred at first, sharp and minion sized as it touches. Then the
 * spell lands again: a soft halo breathes off the minion and the two numbers ring.
 *
 * THE TABLE RULE: minions lie flat and the camera looks straight down. "Down" is bigger to smaller over a shadow that
 * tightens. Nothing falls along the screen.
 *
 * A 1:1 port of the locked concept (`fx.locked.js`: `cardAt` drop2, `ghost`, `aura`, `land2`). Everything here is a
 * pure function of time (ms at 1x) in CONCEPT PIXELS: the concept drew a minion frame `CARD_W` wide, and `dropFx.ts`
 * scales that to the real frame. `dropFx.ts` owns when it plays and what it is drawn with.
 */

/** The width of the minion frame the concept was drawn at. Every size below is in that frame. */
export const CARD_W = 190;
/** The concept's card radii (its `RX` / `RY`): the halo and rings are sized off these. */
export const RX = 90;
export const RY = 108;
/** The copy's picture: the concept's 390 x 465 canvas (the art's oval with a soft edge, no frame), drawn this big at
 *  1x (its `UW * 520 / 413` by `UH * 620 / 500`), centred 2 px right of where the copy is. */
export const COPY_W = (190 * 520) / 413;
export const COPY_H = (230 * 620) / 500;
export const COPY_DX = 2;
/** The minion's own art sits 7 px lower than its copy does (the concept's `y + 7`): the flash covers it there. */
export const OWN_DY = 7;

/** The beats (ms at 1x, from the moment the first cast lands). */
export const DROP = {
  /** How long one copy takes to come down (the concept's `L`). */
  fall: 360,
  /** The first extra cast lands this long after the first cast (the concept's `HIT`, `L + 80`). */
  hit: 440,
  /** Each further extra cast lands this long after the one before (the concept's `GAP`). */
  gap: 300,
  /** How long a landing's halo lasts (the concept's `aura`). */
  tail: 900,
  /** How solid the copy is ("Mostly solid", the concept's `op` 80). */
  solid: 0.8,
  /** The most copies one play shows: past this a big multiplier would run for seconds. */
  max: 6,
} as const;

/** When extra cast `k` (0 = the first one) lands, and when its copy starts to come down. */
export const dropHitAt = (k: number): number => DROP.hit + k * DROP.gap;
export const dropStartAt = (k: number): number => dropHitAt(k) - DROP.fall;
/** When repeat `i` (1 = the first extra cast) of a spell's own cast effect plays, ms after the first. With a copy coming
 *  down (`dropped`) it waits for that copy to land; without one (a Ruby, a Gift) it keeps the old quick stagger. */
export const recastLandMs = (i: number, dropped: boolean): number => (dropped ? dropHitAt(i - 1) : i * 200);
/** The longest a landing waits behind its hit: a spell with no target rolls out across the row (`DropLand.delay`). */
export const MAX_LAND_DELAY = 120;
/** How long a play of `n` extra casts lasts. */
export const dropLength = (n: number): number => dropHitAt(Math.max(1, n) - 1) + MAX_LAND_DELAY + DROP.tail;

const clamp = (x: number): number => (x < 0 ? 0 : x > 1 ? 1 : x);
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const eIn = (x: number): number => x * x * x;
const eOut = (x: number): number => 1 - (1 - x) ** 3;
const sst = (a: number, b: number, x: number): number => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const seg = (x: number, a: number, b: number): number => clamp((x - a) / (b - a));
const TAU = Math.PI * 2;

/** Deterministic 0..1 noise (the concept's `R`), so a play is the same picture at any frame rate. */
function rnd(n: number): number {
  let x = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b);
  x ^= x >>> 13; x = Math.imul(x, 0xc2b2ae35); x ^= x >>> 16;
  return (x >>> 0) / 4294967296;
}
const R = (a: number, b: number): number => rnd(a * 7919 + b * 104729 + 17);

/** Where the copy is, `a` ms into its fall (the concept's `cardAt`, drop2). `up` is -1 on your side and 1 on the
 *  enemy's: it comes in from its caster's side by 12 px. */
export interface DropPose { x: number; y: number; s: number; blur: number; alpha: number; rot: number }
export function dropPose(a: number, D: { x: number; y: number }, up: 1 | -1, out: DropPose): DropPose | null {
  if (a <= 0 || a >= DROP.fall) return null;
  const e = eIn(clamp(a / (DROP.fall - 30))), hit = eIn(seg(a, DROP.fall - 30, DROP.fall));
  out.x = D.x;
  out.y = D.y + up * 12 * (1 - e);
  out.s = lerp(1.4, 1, e) * (1 - 0.2 * hit);
  out.blur = 0.35 * (1 - e);
  out.alpha = DROP.solid * (1 - 0.5 * hit);
  out.rot = -0.1 * (1 - e); // the concept's `(D.x > S.x ? 1 : -1)` with the copy given back where it lands
  return out;
}

/** The pictures a play is made of. The four rings are the concept's ring shader at its four settings, each painted
 *  once in Mirror blue (`dropFx.ts`), so only the glows are tinted. */
export const PIC = { GLOW: 0, DARK: 1, RING_AURA: 2, RING_PULSE: 3, RING_STAT: 4, RING_THIN: 5, ART: 6, FLASH: 7 } as const;
/** Where a picture sits: under the minions, over them, the copy itself, and on top (the number rings). */
export const LAYER = { UNDER: 0, MID: 1, ART: 2, TOP: 3 } as const;

/** What `drawDrop` writes into: one call per picture. `w`/`h` are HALF sizes. `heat` is a glow's colour, 0 (deep blue)
 *  to 1 (white); on the copy (`PIC.ART`) it is how far the copy is washed toward pale blue (the concept's `flash`).
 *  `add` is how additive it is (the concept's last blend term): 1 adds light, 0 lays colour over. */
export interface DropSink {
  q(layer: number, pic: number, x: number, y: number, w: number, h: number, rot: number, heat: number, alpha: number, add: number): void;
}

/** One minion the spell lands on again, in concept pixels: where it is (the concept's `tops[i]`), where its Attack and
 *  Health numbers are, how big their rings start, and how long its landing waits behind the hit. */
export interface DropLand { x: number; y: number; ax: number; ay: number; hx: number; hy: number; r: number; delay: number }
/** One play's spot: where the copy comes down, from which side, whether the minion it lands on is the one that casts it
 *  again (Mirrorwing: it rings as it gives the spell back), whether the spell had no target (a wide ring rolls out over
 *  the row), and the minions it lands on. */
export interface DropSpot { x: number; y: number; up: 1 | -1; self: boolean; wave: boolean; lands: readonly DropLand[] }

const pose: DropPose = { x: 0, y: 0, s: 1, blur: 0, alpha: 0, rot: 0 };

/** The concept's `motes`: six small lights that drift off the minion's edge after a landing. */
function motes(e: DropSink, t: number, T: DropLand, sd: number): void {
  if (t < 0) return;
  for (let k = 0; k < 6; k++) {
    const L = 620 * (0.5 + 0.5 * R(k, sd)), p = (t - R(k, sd + 1) * 120) / L;
    if (p <= 0 || p >= 1) continue;
    const a = R(k, sd + 2) * TAU, edge = 0.75 + 0.1 * R(k, sd + 3), far = 70 * eOut(p) * (0.4 + 0.8 * R(k, sd + 4)), z = (2 + 2.4 * R(k, sd + 5)) * (1 - p * 0.5);
    const x = T.x + Math.cos(a) * RX * edge + Math.cos(a) * far, y = T.y + Math.sin(a) * RY * edge + Math.sin(a) * far;
    e.q(LAYER.MID, PIC.GLOW, x, y, z * 3.4, z * 3.4, 0, 0.55, 0.5 * (1 - p), 1);
    e.q(LAYER.MID, PIC.GLOW, x, y, z * 1.5, z * 1.5, 0, 0.97 - p * 0.3, sst(1, 0.5, p), 0.5);
  }
}

/** The spell lands again on `T`, `b` ms ago (the concept's `land2`: `aura` + `land` with no burn and no sparks + the
 *  Health ring). A soft halo that swells off the minion and breathes out with one wide soft ring, the landing's own
 *  ring, a small glow, a few motes, and both numbers ring. No spikes. */
function landing(e: DropSink, b: number, T: DropLand, sd: number): void {
  if (b < 0 || b > DROP.tail) return;
  // aura
  const k = Math.exp(-b * 0.0038), sw = 1 + 0.35 * eOut(clamp(b / 420));
  e.q(LAYER.UNDER, PIC.GLOW, T.x, T.y, 330 * sw, 380 * sw, 0, 0.42, 0.2 * k, 0.9);
  e.q(LAYER.UNDER, PIC.GLOW, T.x, T.y, 215 * sw, 250 * sw, 0, 0.6, 0.18 * k, 0.85);
  const q = clamp(b / 620), far = 1.15 + 0.85 * eOut(q);
  e.q(LAYER.UNDER, PIC.RING_AURA, T.x, T.y, RX * far, RY * far, b * 0.0004, 0.7, 0.3 * (1 - q) * (1 - q), 0.5);
  e.q(LAYER.MID, PIC.GLOW, T.x, T.y, 150, 176, 0, 0.9, 0.3 * Math.exp(-b * 0.007), 0.8);
  // land
  if (b > 560) return;
  if (b <= 320) {
    const u = eOut(b / 320), r = lerp(0.95, 1.5, u) * 1.22;
    e.q(LAYER.UNDER, PIC.RING_PULSE, T.x, T.y, RX * r, RY * r, b * 0.0005, 0.66, 0.9 * (1 - sst(0.35, 1, u * 0.6 + (b / 320) * 0.4)), 0.5);
  }
  e.q(LAYER.MID, PIC.GLOW, T.x, T.y, 165, 190, 0, 0.5, 0.34 * Math.exp(-b * 0.01), 0.85);
  const n = b / 240;
  if (n < 1 && T.r > 0) {
    const r = T.r * (1 + eOut(n));
    e.q(LAYER.TOP, PIC.RING_STAT, T.ax, T.ay, r, r, 0, 1, 1 - n, 0.4);
    e.q(LAYER.TOP, PIC.RING_STAT, T.hx, T.hy, r, r, 0, 1, 1 - n, 0.4);
  }
  motes(e, b - 30, T, 60 + sd);
}

/** The minion's own flash as the spell lands again (the concept's `hurt` flash: half way to white, gone in ~100 ms). */
export const flashAt = (b: number): number => (b < 0 ? 0 : 0.5 * Math.exp(-b * 0.022));

/** One frame of a play: `n` extra casts onto `spot`, `t` ms after the first cast landed. */
export function drawDrop(e: DropSink, t: number, n: number, spot: DropSpot): void {
  for (let k = 0; k < n; k++) {
    const a = t - dropStartAt(k);
    const P = dropPose(a, spot, spot.up, pose);
    if (P) {
      // the shadow tightens and the glow under it gathers as the copy comes down
      const f = 1 - P.blur;
      e.q(LAYER.UNDER, PIC.DARK, spot.x, spot.y + 12, 100 * (1.6 - 0.6 * f), 118 * (1.6 - 0.6 * f), 0, 0, 0.12 + 0.5 * f, 0);
      e.q(LAYER.UNDER, PIC.GLOW, spot.x, spot.y, 150 + 120 * f, 180 + 130 * f, 0, 0.6, 0.7 * f * f, 0.85);
      e.q(LAYER.UNDER, PIC.GLOW, P.x, P.y, 300 * P.s, 350 * P.s, 0, 0.42, 0.12 * P.alpha, 0.9);
      e.q(LAYER.UNDER, PIC.GLOW, P.x, P.y, 200 * P.s, 236 * P.s, 0, 0.6, 0.12 * P.alpha, 0.85);
      // the minion that casts it again rings as it gives the spell back
      if (spot.self && a < 260) {
        const u = a / 260, r = 1.15 + 0.5 * eOut(u);
        e.q(LAYER.UNDER, PIC.RING_THIN, spot.x, spot.y, RX * r, RY * r, 0, 0.9, 1 - u, 0.4);
      }
      // the light blur: seven faint copies round the sharp one, only while it is still far
      const x = P.x + COPY_DX;
      if (P.blur > 0.04) {
        const d = 30 * P.blur * P.s, s = P.s * (1 + 0.05 * P.blur);
        for (let z = 0; z < 7; z++) {
          const an = (z / 7) * TAU;
          e.q(LAYER.ART, PIC.ART, x + Math.cos(an) * d, P.y + Math.sin(an) * d, (COPY_W / 2) * s, (COPY_H / 2) * s, P.rot, 0.5, P.alpha * 0.2, 0);
        }
      }
      e.q(LAYER.ART, PIC.ART, x, P.y, (COPY_W / 2) * P.s, (COPY_H / 2) * P.s, P.rot, 0.08 + 0.2 * P.blur, P.alpha * (1 - 0.15 * P.blur), 0);
    }
    const b = t - dropHitAt(k);
    // a spell with no target lands on the whole row: one wide ring rolls out from where the copy came down
    if (spot.wave && b >= 0 && b < 360) {
      const q = eOut(b / 360);
      e.q(LAYER.UNDER, PIC.RING_THIN, spot.x, spot.y, 120 + 330 * q, 130 + 170 * q, 0, 0.85, (1 - b / 360) * 0.6, 0.4);
    }
    for (let i = 0; i < spot.lands.length; i++) {
      const L = spot.lands[i]!;
      const fl = flashAt(b);
      if (fl > 0.003 && L.r > 0) e.q(LAYER.MID, PIC.FLASH, L.x + COPY_DX, L.y + OWN_DY, COPY_W / 2, COPY_H / 2, 0, 1, fl, 0);
      landing(e, b - L.delay, L, i + k + 2);
    }
  }
}

/** The minion's own flinch as the spell lands again: a quick dip in size that rings out (`scale` keyframes, 420 ms). */
export const KICK_MS = 420;
export function kickFrames(): Keyframe[] {
  return Array.from({ length: 22 }, (_, i) => {
    const b = (KICK_MS * i) / 21;
    return { scale: i === 21 ? '1' : (1 - 0.12 * Math.exp(-b * 0.012) * Math.cos(b * 0.021)).toFixed(4) };
  });
}

/** Mirror blue, dark to white (the concept's `glass` palette): the colour a glow of this heat is. */
const GLASS: ReadonlyArray<readonly [number, number, number]> = [[0x06, 0x0d, 0x1f], [0x27, 0x40, 0x8f], [0x6f, 0xa8, 0xff], [0xd6, 0xec, 0xff], [0xff, 0xff, 0xff]];
export function glassRgb(heat: number): [number, number, number] {
  const h = clamp(heat) * 4, i = Math.min(3, Math.floor(h)), f = sst(0, 1, h - i), a = GLASS[i]!, b = GLASS[i + 1]!;
  return [Math.round(lerp(a[0], b[0], f)), Math.round(lerp(a[1], b[1], f)), Math.round(lerp(a[2], b[2], f))];
}
export function glassColor(heat: number): number {
  const [r, g, b] = glassRgb(heat);
  return (r << 16) | (g << 8) | b;
}
/** The pale blue the copy is washed toward (the concept's palette stop 3). */
export const COPY_WASH = 0xd6ecff;

/** The concept's four ring settings: band width, how broken it is, and how hot its middle is. */
export const RINGS: Readonly<Record<number, { w: number; gate: number; heat: number }>> = {
  [PIC.RING_AURA]: { w: 0.2, gate: 0.3, heat: 0.7 },
  [PIC.RING_PULSE]: { w: 0.13, gate: 0.3, heat: 0.66 },
  [PIC.RING_STAT]: { w: 0.14, gate: 0.2, heat: 1 },
  [PIC.RING_THIN]: { w: 0.06, gate: 0, heat: 0.88 },
};
/** One pixel of a ring texture at radius `d` (1 = the quad's edge) and angle `an`: alpha and colour (the concept's ring
 *  shader, its noise frozen). */
export function ringPixel(kind: number, d: number, an: number): { a: number; heat: number } {
  const o = RINGS[kind]!, nz = 0.5 + 0.25 * Math.sin(an * 3 + 1.3) + 0.15 * Math.sin(an * 7 + 0.4) + 0.1 * Math.sin(an * 13 + 2.1);
  const w = o.w * (0.6 + nz), e = Math.abs(d - 0.82 + (nz - 0.5) * 0.1);
  const a = sst(w, w * 0.15, e) * sst(o.gate - 0.15, o.gate + 0.1, nz + 0.25);
  return { a, heat: o.heat - (0.35 * e) / w };
}
