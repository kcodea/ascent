/**
 * THE SUMMON-FROM-HAND SCENE: everything the effect draws in Pixi, as a plain scene graph with no renderer, so it
 * runs (and is tested) headless. `handSummonFx.ts` mounts `over` on the board FX canvas and `under` on the canvas
 * beneath the cards, and feeds `update(dt)` from the FX clock.
 *
 * ONE READ: this card in my hand put a minion THERE (owner 2026-11-30, rounds 4 and 5: "rushed and kinda janky", then
 * "a 6/10, please clean it up and make it a AAA experience"). In the colour of the card's TRIBE (Beast green for Griff;
 * neutral gold):
 *  - CHARGE: the hand card rises and swells; a sheen sweeps across its art; a glow hugging its own shape flares;
 *  - THROW: a glowing copy of the card (outer glow, a face lit brightest at its leading edge, a faint copy of the
 *    card's own art, a white-hot rim) peels off it and flies in ONE weighted throw, accelerating off the card and
 *    braking into the slot on a slight arc and tilt, morphing into the token oval over its last 40 %. A tapered ribbon
 *    ties it to the hand card the whole way and snaps on the impact; twinkles shed along the path;
 *  - IMPACT: a filled token-sized flash held two frames inside the portrait (never over the stat badges), 12 rays
 *    thrown out between the badges, the minion cut in at full strength underneath;
 *  - AFTERMATH: two ground rings 60 ms apart, twelve sparks falling round the token, a dust kick at its feet.
 *
 * Built the way the game's best effects are (the Arcana and Frost hero attacks): painted textures, tinted; stacked
 * additive layers over a normal body; eased motion; particles staggered and varied; nothing allocated per frame.
 *
 * RULES THIS FILE KEEPS:
 *  - What travels and what flashes is ADDITIVE: where it crosses a card it lights it, it never hides it, and none of it
 *    outlives the impact by more than six frames over a card. The rays and the flash keep off the stat badges.
 *  - What lasts (the rings, the dust) is drawn UNDER the cards, on the board. The dust fades within 300 ms.
 *
 * POOLED. A scene is built ONCE (at boot) and reused: `play()` aims it and rewinds it. No sprite is created per play.
 * All motion is a pure function of the scene clock; scatter is seeded. `update` returns whether anything still draws.
 */
import { Container, Sprite, Texture } from 'pixi.js';
import { clamp01, easeOutCubic, seededRng, whiten } from './heroAttack/easing';
import { HAND_SUMMON_LAND_TAIL_MS, HAND_SUMMON_MAX_DUST, HAND_SUMMON_MAX_SPARKS } from './handSummonConfig';
import { CARD, OVAL, PLATE_FILL, PLATE_H, PLATE_W, SHEEN_H, SHEEN_W, WAVE_D, WAVE_R, type HandSummonTextures } from './handSummonTextures';

export const WHITE = 0xffffff, HOT = 0xfff7df, CREAM = 0xfff4d0, GOLD = 0xffc64a, FILL = 0xfff0c8;
/** Dust: a warm brown that reads on the tan board, thin and moving, gone within 300 ms. */
export const DUST = 0x7a5538;

const span = (t: number, a: number, b: number): number => clamp01((t - a) / (b - a));
const smooth = (a: number, b: number, t: number): number => { const x = span(t, a, b); return x * x * (3 - 2 * x); };

/** Pure: a CSS cubic-bezier timing curve (x1, y1, x2, y2), solved for x by Newton steps. */
export function cubicBezier(x1: number, y1: number, x2: number, y2: number): (t: number) => number {
  const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx;
  const cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
  const X = (s: number): number => ((ax * s + bx) * s + cx) * s;
  const dX = (s: number): number => (3 * ax * s + 2 * bx) * s + cx;
  const Y = (s: number): number => ((ay * s + by) * s + cy) * s;
  return (t: number): number => {
    const x = clamp01(t);
    let s = x;
    for (let i = 0; i < 8; i++) { const d = dX(s); if (Math.abs(d) < 1e-6) break; s -= (X(s) - x) / d; s = clamp01(s); }
    return Y(s);
  };
}
/** The throw's timing (round 5 critic: "accelerates off the card and brakes into the slot"). */
// (0.55, 0, 0.65, 0.9): the critic's (0.55, 0, 0.2, 1) braked so hard the card sat nearly still over the slot for five
// frames (an empty oval waiting). This one is fastest two thirds of the way and still moving on the impact frame.
export const throwEase = cubicBezier(0.55, 0, 0.65, 0.9);

/** One play's geometry, timing and look. Screen px and 1x ms. */
export interface HandSummonShot {
  /** The hand card's drawn box at rest (centre, size), and where its centre sits at the top of its pose. */
  from: { x: number; y: number }; fromW: number; fromH: number; poseX: number; poseY: number; fireScale: number;
  /** The board slot's centre, and the token's size there. */
  to: { x: number; y: number }; w: number; h: number;
  /** +1 = the hand is below its board (yours), -1 = above it (the foe's). */
  lift: 1 | -1;
  /** When the hand card's glow flares (its pose peak), when the light starts to travel (it peels off `peelMs` before),
   *  and when it lands. */
  rimAt: number; peelMs: number; departAt: number; landAt: number;
  /** The path's sideways bow (px), the carrier's size (×). */
  arcPx: number; carrierSize: number;
  /** The size it arrives at (× the token), which is the size the minion is cut in at. */
  arriveScale: number;
  /** The tribe accent (and a light version of it, for additive light). */
  accent: number; accentLight: number;
  /** The card's own art, shown faint inside the travelling card (null: none). */
  art: Texture | null;
  rimFlash: number; landGlow: number; landWave: number; sparks: number; dust: number;
  /** Reduced motion: the hand card's glow and the flash only. No travel, no particles. */
  quiet?: boolean;
}

/** Pure: the tribe accent for an effect: the tribe's own hue; gold for neutral or when there is none. */
export function accentOf(hex: string | undefined): { accent: number; accentLight: number } {
  const ok = !!hex && /^#[0-9a-f]{6}$/i.test(hex) && hex.toLowerCase() !== '#9a8d79' && hex.toLowerCase() !== '#ffffff';
  const accent = ok ? parseInt(hex!.slice(1), 16) : GOLD;
  return { accent, accentLight: whiten(accent, 0.45) };
}

/** Pure: the travelling card's centre on its path at geometric progress `u` (0..1): from the card's face, a quadratic
 *  bowed `arcPx` to one side, into the slot. */
export function streakPoint(shot: Pick<HandSummonShot, 'poseX' | 'poseY' | 'to' | 'arcPx' | 'lift'>, u: number, out: { x: number; y: number } = { x: 0, y: 0 }): { x: number; y: number } {
  const ax = shot.poseX, ay = shot.poseY - shot.lift * PEEL_PX, bx = shot.to.x, by = shot.to.y;
  const dx = bx - ax, dy = by - ay, d = Math.hypot(dx, dy) || 1;
  const side = dx >= 0 ? -1 : 1; // bow to the outside of the turn, so it never doubles back
  const cx = (ax + bx) / 2 + (-dy / d) * shot.arcPx * 2 * side, cy = (ay + by) / 2 + (dx / d) * shot.arcPx * 2 * side;
  const m = 1 - u;
  out.x = m * m * ax + 2 * m * u * cx + u * u * bx;
  out.y = m * m * ay + 2 * m * u * cy + u * u * by;
  return out;
}
/** Pure: the throw's progress at `t`: 0 before it leaves, 1 on the impact frame. */
export function streakProgress(t: number, departAt: number, landAt: number): number {
  return throwEase(span(t, departAt, landAt));
}
/** Pure: the point on the hand card's edge that faces the board, at the top of its pose (the ribbon is tied there). */
export function launchPoint(shot: Pick<HandSummonShot, 'poseX' | 'poseY' | 'fromH' | 'fireScale' | 'lift'>, out: { x: number; y: number } = { x: 0, y: 0 }): { x: number; y: number } {
  out.x = shot.poseX; out.y = shot.poseY - shot.lift * (shot.fromH * shot.fireScale) / 2;
  return out;
}

/** How far the card peels off the hand card's face before it flies (px). */
export const PEEL_PX = 8;
/** The impact flash: full for two frames, gone five frames later (ms after the landing). */
export const BLOOM_HOLD_MS = 34, BLOOM_END_MS = 117;
/** The flash and the rays keep inside the portrait and off the stat badges: the badges sit at the token's lower left
 *  and lower right, so no ray leaves within this many radians of straight down-left or down-right. */
const BADGE_ANGLES = [Math.PI / 4, (3 * Math.PI) / 4];
const BADGE_CLEAR = 0.42;
const RAYS = 12, RIBBON = 22, TWINKLES = 8, RINGS = 2;

interface Ray { s: Sprite; ang: number; reach: number; len: number; delay: number }
interface Spark { s: Sprite; ang: number; speed: number; life: number; delay: number; len: number; accent: boolean }
interface Puff { s: Sprite; side: number; off: number; reach: number; rise: number; delay: number; spin: number }
interface Twinkle { s: Sprite; at: number; life: number; dx: number; dy: number; size: number }

/** Pure: `n` angles round a circle, evenly spread over the arcs that keep clear of the stat badges, jittered. */
export function clearAngles(n: number, R: () => number): number[] {
  const ok = (a: number): boolean => BADGE_ANGLES.every((b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b))) > BADGE_CLEAR);
  const out: number[] = [];
  for (let i = 0; out.length < n && i < n * 8; i++) {
    const a = ((out.length + 0.5) / n) * Math.PI * 2 + (i - out.length) * 0.37 + (R() - 0.5) * 0.2;
    if (ok(a)) out.push(a);
  }
  while (out.length < n) out.push(-Math.PI / 2);
  return out;
}

export class HandSummonScene {
  /** Above the cards: the hand card's charge, the travelling card, its ribbon, the impact and the sparks. */
  readonly over = new Container();
  /** Beneath the cards, on the board: the ground rings and the dust. */
  readonly under = new Container();
  private t = 0;
  private end = 0;
  private shot: HandSummonShot | null = null;
  private readonly p = { x: 0, y: 0 };
  private readonly q = { x: 0, y: 0 };
  private readonly e = { x: 0, y: 0 };

  private readonly handAura: Sprite; private readonly sheen: Sprite;
  private readonly beads: Sprite[] = []; private readonly cores: Sprite[] = [];
  private readonly twinkles: Twinkle[] = [];
  private readonly aura: [Sprite, Sprite]; private readonly fill: [Sprite, Sprite]; private readonly rim: [Sprite, Sprite];
  private readonly art: Sprite;
  private readonly flashEdge: Sprite; private readonly flashCore: Sprite;
  private readonly rays: Ray[] = [];
  private readonly sparks: Spark[] = [];
  private readonly ringBody: Sprite[] = []; private readonly ringGlow: Sprite[] = [];
  private readonly puffs: Puff[] = [];

  constructor(tex: HandSummonTextures, seed = 1) {
    const R = seededRng(seed);
    const mk = (layer: Container, t: Texture, add: boolean, tint: number): Sprite => {
      const s = new Sprite(t);
      s.anchor.set(0.5); s.blendMode = add ? 'add' : 'normal'; s.tint = tint; s.visible = false;
      layer.addChild(s);
      return s;
    };
    // UNDER (the board), back to front.
    for (let i = 0; i < RINGS; i++) { this.ringBody.push(mk(this.under, tex.wave, false, CREAM)); this.ringGlow.push(mk(this.under, tex.wave, true, GOLD)); }
    for (let i = 0; i < HAND_SUMMON_MAX_DUST; i++) {
      this.puffs.push({ s: mk(this.under, tex.puff[i % tex.puff.length]!, false, DUST), side: i % 2 === 0 ? 1 : -1, off: R(), reach: 16 + R() * 14, rise: 4 + R() * 6, delay: R() * 30, spin: (R() - 0.5) * 1.2 });
    }
    // OVER, back to front.
    this.handAura = mk(this.over, tex.aura[CARD], true, GOLD);
    this.sheen = mk(this.over, tex.sheen, true, WHITE);
    for (let i = 0; i < RIBBON; i++) this.beads.push(mk(this.over, tex.glow, true, GOLD));
    for (let i = 0; i < RIBBON; i++) this.cores.push(mk(this.over, tex.glow, true, WHITE));
    for (let i = 0; i < TWINKLES; i++) {
      this.twinkles.push({ s: mk(this.over, tex.glow, true, GOLD), at: 0.12 + (i / TWINKLES) * 0.72 + R() * 0.05, life: 200 + R() * 120, dx: (R() - 0.5) * 18, dy: (R() - 0.5) * 18, size: 9 + R() * 7 });
    }
    this.aura = [mk(this.over, tex.aura[CARD], true, GOLD), mk(this.over, tex.aura[OVAL], true, GOLD)];
    this.fill = [mk(this.over, tex.fill[CARD], true, FILL), mk(this.over, tex.fill[OVAL], true, FILL)];
    this.art = mk(this.over, Texture.EMPTY, false, WHITE);
    this.rim = [mk(this.over, tex.rim[CARD], true, CREAM), mk(this.over, tex.rim[OVAL], true, CREAM)];
    this.flashEdge = mk(this.over, tex.flash, true, GOLD);
    this.flashCore = mk(this.over, tex.flash, true, WHITE);
    const rayAngles = clearAngles(RAYS, R);
    for (let i = 0; i < RAYS; i++) {
      const s = mk(this.over, tex.spark, true, HOT); s.anchor.set(0.92, 0.5);
      this.rays.push({ s, ang: rayAngles[i]!, reach: 30 + R() * 20, len: 30 + R() * 20, delay: R() * 12 });
    }
    const sparkAngles = clearAngles(HAND_SUMMON_MAX_SPARKS, R);
    for (let i = 0; i < HAND_SUMMON_MAX_SPARKS; i++) {
      const s = mk(this.over, tex.spark, true, HOT); s.anchor.set(0.9, 0.5);
      this.sparks.push({ s, ang: sparkAngles[i]!, speed: 220 + R() * 170, life: 350 + R() * 100, delay: 20 + R() * 40, len: 14 + R() * 6, accent: i % 4 === 1 });
    }
    this.reset();
  }

  get time(): number { return this.t; }
  get length(): number { return this.end; }
  /** How many sprites this scene owns (tests: fixed for its whole life). */
  get spriteCount(): number { return this.over.children.length + this.under.children.length; }

  /** Rewind: clock at 0, everything hidden. */
  reset(): void {
    this.t = 0;
    this.shot = null;
    this.art.texture = Texture.EMPTY;
    for (const c of this.over.children) c.visible = false;
    for (const c of this.under.children) c.visible = false;
  }

  /** Aim the scene and rewind it. */
  play(shot: HandSummonShot): void {
    this.reset();
    this.shot = shot;
    this.end = shot.landAt + HAND_SUMMON_LAND_TAIL_MS;
    // The tribe colour, set once per play.
    this.handAura.tint = shot.accentLight;
    for (const b of this.beads) b.tint = shot.accentLight;
    for (const tw of this.twinkles) tw.s.tint = shot.accentLight;
    for (const a of this.aura) a.tint = shot.accent;
    this.flashEdge.tint = shot.accentLight;
    for (const g of this.ringGlow) g.tint = shot.accentLight;
    for (const sp of this.sparks) sp.s.tint = sp.accent ? shot.accentLight : HOT;
    this.art.texture = shot.art ?? Texture.EMPTY;
    this.draw();
  }

  /** Advance by `dtMs` of scene time (1x ms). Returns false once nothing draws any more. */
  update(dtMs: number): boolean {
    if (!this.shot) return false;
    this.t += dtMs;
    if (this.t >= this.end) { for (const c of this.over.children) c.visible = false; for (const c of this.under.children) c.visible = false; return false; }
    this.draw();
    return true;
  }

  /** Size a plate sprite so its SHAPE (not its glow margin) is `w` x `h`; `flipY` puts its bright edge at the bottom. */
  private static plate(s: Sprite, x: number, y: number, w: number, h: number, alpha: number, rot = 0, flipY = false): void {
    s.visible = alpha > 0.004 && w > 0.5 && h > 0.5;
    if (!s.visible) return;
    s.position.set(x, y);
    s.scale.set(w / (PLATE_W * PLATE_FILL), (flipY ? -1 : 1) * (h / (PLATE_H * PLATE_FILL)));
    s.rotation = rot;
    s.alpha = alpha;
  }

  private draw(): void {
    const sh = this.shot!, t = this.t, W = sh.w, H = sh.h, L = sh.landAt, D = sh.departAt, P = sh.peelMs;
    const quiet = !!sh.quiet;
    const since = t - L;
    const cw = sh.fromW * sh.fireScale, ch = sh.fromH * sh.fireScale;

    // ── CHARGE: a glow hugging the hand card flares at the top of its pose (two frames full, six out); a sheen sweeps
    // across its art as it rises. ──
    {
      const a = sh.rimFlash * smooth(sh.rimAt - 60, sh.rimAt, t) * (1 - smooth(sh.rimAt + 34, sh.rimAt + 134, t));
      HandSummonScene.plate(this.handAura, sh.poseX, sh.poseY, cw * 1.02, ch * 1.02, a);
      const p = span(t, 20, 150);
      const on = !quiet && p > 0 && p < 1;
      this.sheen.visible = on;
      if (on) {
        this.sheen.position.set(sh.poseX - cw * 0.62 + cw * 1.24 * p, sh.poseY);
        this.sheen.rotation = 0.38;
        this.sheen.scale.set((cw * 0.3) / SHEEN_W, (ch * 1.2) / SHEEN_H);
        this.sheen.alpha = 0.65 * Math.sin(Math.PI * p);
      }
    }

    // ── THE THROW. ──
    const peelFrom = D - P;
    const flying = !quiet && t >= peelFrom && since < 0;
    // It leaves a little smaller than the hand card (it crosses the neighbours on the way: less of it over them).
    // ...but never smaller than about half a token, so it reads as a card even off the foe's small face-down card.
    const cw0 = Math.max(cw * 0.7, W * 0.55) * sh.carrierSize, ch0 = cw0 * (ch / cw);
    // It arrives at the size the minion is cut in at (`popFrom`), so the token takes over from it without a jump.
    const cw1 = W * sh.arriveScale * sh.carrierSize, ch1 = H * sh.arriveScale * sh.carrierSize;
    let cx = sh.poseX, cy = sh.poseY, pw = cw0, ph = ch0, oval = 0, rot = 0, peelA = 1, u = 0;
    if (flying) {
      if (t < D) {
        // The peel: it lifts off the card's face, PEEL_PX toward the board, as it lights up.
        const g = easeOutCubic(span(t, peelFrom, D));
        cy = sh.poseY - sh.lift * PEEL_PX * g; peelA = g;
      } else {
        u = streakProgress(t, D, L);
        const p = streakPoint(sh, u, this.p);
        cx = p.x; cy = p.y;
        // Morph into the token over the last 40 % of the path: shape, then size.
        const m = smooth(0.6, 1, u);
        oval = m;
        pw = cw0 + (cw1 - cw0) * m; ph = ch0 + (ch1 - ch0) * m;
        // A slight tilt into the direction of travel, levelled out over the last frames.
        const q = streakPoint(sh, Math.min(1, u + 0.02), this.q);
        const vx = q.x - p.x, vy = q.y - p.y, v = Math.hypot(vx, vy) || 1;
        rot = (vx / v) * 0.09 * (1 - smooth(0.8, 1, u)) * sh.lift;
      }
    }
    const fa = flying ? peelA : 0;
    const flip = sh.lift < 0; // the foe's card travels DOWN: its bright edge is the bottom one
    HandSummonScene.plate(this.aura[CARD], cx, cy, pw * 1.04, ph * 1.04, fa * 0.9 * (1 - oval), rot);
    HandSummonScene.plate(this.aura[OVAL], cx, cy, pw * 1.04, ph * 1.04, fa * 0.9 * oval, rot);
    HandSummonScene.plate(this.fill[CARD], cx, cy, pw, ph, fa * 0.85 * (1 - oval), rot, flip);
    HandSummonScene.plate(this.fill[OVAL], cx, cy, pw, ph, fa * 0.85 * oval, rot, flip);
    HandSummonScene.plate(this.rim[CARD], cx, cy, pw, ph, fa * (1 - oval), rot);
    HandSummonScene.plate(this.rim[OVAL], cx, cy, pw, ph, fa * oval, rot);
    // The card's own art, faint, inside it (so it is THIS card flying), until it turns into the token.
    {
      const tex = this.art.texture;
      const on = flying && !!sh.art && tex !== Texture.EMPTY && tex.width > 1;
      this.art.visible = on;
      if (on) {
        const k = Math.max((pw * 0.78) / tex.width, (ph * 0.56) / tex.height);
        this.art.position.set(cx, cy - ph * 0.08);
        this.art.scale.set(Math.min(k, (pw * 0.78) / tex.width), Math.min(k, (ph * 0.56) / tex.height));
        this.art.rotation = rot;
        this.art.alpha = 0.45 * fa * (1 - oval);
      }
    }

    // ── THE RIBBON: tied to the hand card's edge, tapering to nothing there, as wide as 70 % of the card at the head.
    // It follows the card's own path and snaps off on the impact. ──
    {
      const e = launchPoint(sh, this.e);
      // The head is tied to the card's TRAILING edge (half a card back along the path), so the ribbon trails it and
      // never runs through it (round 5 pass B: through the oval it made a teardrop); it shows only once that edge has
      // cleared the hand card (before, it ran DOWN into the hand card's art).
      const ax = sh.poseX, ay = sh.poseY - sh.lift * PEEL_PX;
      const pathLen = Math.hypot(sh.to.x - ax, sh.to.y - ay) || 1;
      const head = since < 0 ? (t < D ? 0 : Math.max(0, u - (ph * 0.5) / pathLen)) : Math.max(0, 1 - (ch1 * 0.5) / pathLen);
      const hp = streakPoint(sh, head, this.p);
      const cleared = smooth(0, 24, (e.y - hp.y) * sh.lift);
      const snap = since < 0 ? 1 : 1 - span(since, 0, 50);
      const on = !quiet && t >= D && snap > 0 && cleared > 0;
      for (let i = 0; i < RIBBON; i++) {
        const b = this.beads[i]!, c = this.cores[i]!;
        b.visible = on; c.visible = on;
        if (!on) continue;
        const f = i / (RIBBON - 1);
        const p = streakPoint(sh, head * f, this.q);
        // Blend from the card's edge at the tail to the path at the head.
        const x = p.x + (e.x - ax) * (1 - f), y = p.y + (e.y - ay) * (1 - f);
        // A streak, not a wedge: widest where it meets the card (16 % of it), nothing at the hand card's edge (a wide
        // wedge under the oval read as a speech-bubble pointer, round 5 pass C).
        const wid = Math.max(3, (since < 0 ? pw : cw1) * 0.16 * Math.pow(f, 0.8));
        b.position.set(x, y); b.scale.set(wid / 76); b.alpha = 0.55 * snap * cleared;
        c.position.set(x, y); c.scale.set((wid * 0.45) / 76); c.alpha = 0.45 * snap * cleared;
      }
    }
    // Twinkles shed along the path as the card passes.
    for (const tw of this.twinkles) {
      const born = D + (L - D) * tw.at;
      const age = t - born;
      const on = !quiet && age >= 0 && age < tw.life;
      tw.s.visible = on;
      if (!on) continue;
      const a = age / tw.life;
      const p = streakPoint(sh, streakProgress(born, D, L), this.q);
      tw.s.position.set(p.x + tw.dx * a, p.y + tw.dy * a);
      tw.s.scale.set((tw.size * (0.6 + 0.4 * Math.sin(Math.PI * a))) / 76);
      tw.s.alpha = 0.9 * (1 - a);
    }

    // ── THE IMPACT: a filled flash inside the portrait (above the badges' line), full for two frames. ──
    {
      const on = sh.landGlow > 0 && since >= 0 && since < BLOOM_END_MS;
      const a = since < BLOOM_HOLD_MS ? 1 : 1 - easeOutCubic(span(since, BLOOM_HOLD_MS, BLOOM_END_MS));
      const fx = sh.to.x, fy = sh.to.y - H * 0.08;
      if (on) {
        HandSummonScene.plate(this.flashEdge, fx, fy, W * 0.92, H * 0.78, sh.landGlow * a);
        HandSummonScene.plate(this.flashCore, fx, fy, W * 0.74, H * 0.6, sh.landGlow * a);
      } else if (flying && oval > 0) {
        // While it morphs into the token the oval FILLS with light (it never reads as an empty ring), and that light is
        // what bursts on the impact.
        HandSummonScene.plate(this.flashEdge, cx, cy, pw * 0.96, ph * 0.9, 0.45 * oval * sh.landGlow, rot);
        HandSummonScene.plate(this.flashCore, cx, cy, pw * 0.72, ph * 0.66, 0.6 * oval * sh.landGlow, rot);
      } else { this.flashEdge.visible = false; this.flashCore.visible = false; }
    }
    // Rays, thrown out from the flash's edge between the badges.
    for (const r of this.rays) {
      const age = since - r.delay;
      const on = !quiet && sh.landGlow > 0 && age >= 0 && age < 100;
      r.s.visible = on;
      if (!on) continue;
      const a = age / 100, g = easeOutCubic(a);
      const ex = Math.cos(r.ang) * W * 0.46, ey = Math.sin(r.ang) * H * 0.4;
      const out = r.reach * g;
      r.s.position.set(sh.to.x + ex + Math.cos(r.ang) * out, sh.to.y - H * 0.08 + ey + Math.sin(r.ang) * out);
      r.s.rotation = r.ang;
      r.s.scale.set((r.len * (1 - 0.5 * a)) / 64, 4.5 / 12);
      r.s.alpha = 1 - a * a;
    }
    // Sparks: born on the token's outline all round (not over the badges), thrown out and FALLING.
    for (let i = 0; i < this.sparks.length; i++) {
      const sp = this.sparks[i]!;
      const age = since - sp.delay;
      const on = !quiet && i < sh.sparks && age >= 0 && age < sp.life;
      sp.s.visible = on;
      if (!on) continue;
      const sec = age / 1000, a = age / sp.life;
      const vx = Math.cos(sp.ang) * sp.speed, vy = Math.sin(sp.ang) * sp.speed - 120;
      const x = sh.to.x + Math.cos(sp.ang) * W * 0.5 + vx * sec, y = sh.to.y + Math.sin(sp.ang) * H * 0.48 + vy * sec + 0.5 * 900 * sec * sec;
      sp.s.position.set(x, y);
      sp.s.rotation = Math.atan2(vy + 900 * sec, vx);
      sp.s.scale.set((sp.len * 1.3) / 64, 5 / 12);
      sp.s.alpha = 1 - a * a;
    }
    // Two ground rings at the token's feet, 60 ms apart, spreading past its edge (on the board, under the cards).
    for (let k = 0; k < RINGS; k++) {
      const age = since - k * 60;
      const on = !quiet && sh.landWave > 0 && age >= 0 && age < 280;
      this.ringBody[k]!.visible = on; this.ringGlow[k]!.visible = on;
      if (!on) continue;
      // Centred on the token's foot line and wide (to 2x the token) so it shows on the board past the neighbours and
      // below the row: round 5 pass E found it hidden behind the tokens either side.
      const u2 = age / 280, e2 = 1 - (1 - u2) * (1 - u2);
      const d = (W * (0.9 + 1.1 * e2)) / (WAVE_D * WAVE_R);
      const fy = sh.to.y + H * 0.48, a = Math.pow(1 - u2, 1.1) * Math.min(1, age / 16) * sh.landWave;
      this.ringBody[k]!.position.set(sh.to.x, fy); this.ringBody[k]!.scale.set(d, d * 0.4); this.ringBody[k]!.alpha = 0.95 * a;
      this.ringGlow[k]!.position.set(sh.to.x, fy); this.ringGlow[k]!.scale.set(d * 1.03, d * 0.43); this.ringGlow[k]!.alpha = a;
    }
    // Dust kicked out at the token's feet: thin, moving, gone within 300 ms.
    for (let i = 0; i < this.puffs.length; i++) {
      const pf = this.puffs[i]!;
      const age = since - pf.delay;
      const on = !quiet && i < sh.dust && age >= 0 && age < 300;
      pf.s.visible = on;
      if (!on) continue;
      const a = age / 300, g = easeOutCubic(a);
      // Below the token's foot line, where the board shows (between the tokens it hid behind them, round 5 pass E).
      pf.s.position.set(sh.to.x + pf.side * (W * (0.18 + pf.off * 0.12) + pf.reach * 1.4 * g), sh.to.y + H * 0.55 + pf.rise * 0.5 * g);
      const sc = (W * 0.42 * (0.6 + 0.8 * g)) / 128;
      pf.s.scale.set(sc, sc * 0.62);
      pf.s.rotation = pf.spin * a;
      pf.s.alpha = 0.55 * Math.min(1, a / 0.15) * (1 - a);
    }
  }

  destroy(): void {
    this.over.destroy({ children: true });
    this.under.destroy({ children: true });
  }
}
