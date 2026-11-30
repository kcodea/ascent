/**
 * THE QUEST SCENE: everything the Quest complete and the evolve draw in Pixi, as a plain scene graph with no renderer,
 * so it runs (and is tested) headless. `questFx.ts` mounts `over` on the board FX canvas and `under` on the canvas
 * beneath the cards, and feeds `update(dt)` from the FX clock.
 *
 * Built the way the game's best effects are (the Arcana and Frost hero attacks): one small set of soft painted
 * textures, tinted; white-hot cores with a deep amber falloff; eased motion everywhere; particle births staggered and
 * their life, speed and size varied; anticipation, one impact frame, follow-through.
 *
 * THREE RULES THIS FILE KEEPS (owner / critic 2026-11-30):
 *  - NOTHING TINTS THE BOARD OR THE CARD ART. Light that lingers is drawn UNDER the cards (behind the card). The only things over a card's art are the emblem itself, a flash of a few frames, and the flip's own shade.
 *  - THE STAT MEDALLIONS ARE NEVER COVERED. Dust lives on the under canvas; nothing opaque is drawn over the card foot.
 *  - NOTHING DARK LINGERS: the shadow exists only while the card is off the board.
 *
 * POOLED. A scene is built ONCE (boot) in LOCAL space, card centre at (0, 0) and the card `S` px across, and reused:
 * `place(box)` moves and scales its two containers onto a card, `reset()` rewinds it. No sprite is created per play.
 * All motion is a pure function of the scene clock; scatter is seeded. `update` returns whether anything still draws.
 */
import { Container, Sprite, type Texture } from 'pixi.js';
import { clamp01, easeInOutSine, easeOutBack, easeOutCubic, easeOutQuint, mixColor, seededRng } from '../heroAttack/easing';
import { EVOLVE_AT, QUEST_FX } from './questFxConfig';
import type { QuestFxTextures } from './questFxTextures';

export interface QuestBox { cx: number; cy: number; w: number; h: number }

/** The card's size in scene space. */
export const S = 128;
export const HOT = 0xfff6d8, GOLD = 0xffc02a, AMBER = 0xff8a00, BLAZE = 0xff5a00, DEEP = 0xc24e00, WHITE = 0xffffff, CYAN = 0xbfefff;
/** The emblem: how tall it stands (of the card) and where its foot rests (of the card, from its centre; negative = up). */
export const MARK_TALL = 0.72, MARK_FOOT = 0.02;
/**
 * The evolve's lift. The card rises by SCALE and by its shadow, hardly by travel (its centre moves 5% of its height):
 * a lifted card must never cover the row above it, the divider or another card's numbers.
 */
export const LIFT = 0.05, LIFT_SCALE = 1.2;

const easeInCubic = (t: number): number => { const x = clamp01(t); return x * x * x; };
const easeInQuad = (t: number): number => { const x = clamp01(t); return x * x; };
const easeOutQuart = (t: number): number => 1 - Math.pow(1 - clamp01(t), 4);
const span = (t: number, a: number, b: number): number => clamp01((t - a) / (b - a));
const TAU = Math.PI * 2;
/**
 * The narrowest the turning card ever gets (of its width). It is never exactly edge-on: at 90 degrees a card has no
 * pixels at all, and a capture or a slow frame landing there showed a bare rod of light with no card under it.
 */
const EDGE_W = 0.1;
/** The turn angle (degrees) at which the card shows `w` of its width. */
const turnDeg = (w: number): number => (Math.acos(Math.max(0, Math.min(1, w))) * 180) / Math.PI;

/**
 * THE EVOLVE'S CARD POSE: where the card is at `t` ms (1x) into the evolve. Pure. The DOM card's keyframes are this
 * function sampled every frame (`questFx.ts`), and the scene reads it too, so the shadow, the edge and the light
 * always sit on the card. `x`/`y` are px for a card `h` tall (negative y = up); `sx`/`sy` its scale; `tilt` and
 * `flip` degrees.
 */
export interface EvolvePose { x: number; y: number; sx: number; sy: number; tilt: number; flip: number }
export function evolvePose(t: number, h: number, out: EvolvePose = { x: 0, y: 0, sx: 1, sy: 1, tilt: 0, flip: 0 }): EvolvePose {
  const A = EVOLVE_AT, L = h * LIFT, K = LIFT_SCALE;
  let x = 0, y = 0, sx = 1, sy = 1, tilt = 0, flip = 0;
  if (t <= 0 || t >= A.end) { /* at rest */ }
  else if (t < A.squash) {
    // CHARGE: the shake ramps from a tremble to a rattle.
    const e = easeInQuad(t / A.squash), amp = h * 0.055 * e;
    x = amp * Math.sin(TAU * t / 34);
    tilt = 2.4 * e * Math.sin(TAU * t / 34 + 1.3);
  } else if (t < A.lift) {
    // ANTICIPATION: a squash down before the spring.
    const u = easeOutCubic(span(t, A.squash, A.lift));
    sx = 1 + 0.1 * u; sy = 1 - 0.14 * u; y = h * 0.04 * u;
  } else if (t < A.poise) {
    // LIFT: 12 frames, ease-out-back: it springs past its height and settles, stretched tall on the way up.
    const u = span(t, A.lift, A.poise), rise = easeOutBack(u, 1.6), grow = 1 + (K - 1) * easeOutBack(u, 1.2);
    const stretch = Math.sin(Math.PI * Math.min(1, u * 1.4)) * 0.1, unsq = 1 - easeOutCubic(span(u, 0, 0.25));
    y = h * 0.04 * (1 - Math.min(1, u * 4)) - L * rise;
    sx = grow * (1 - stretch * 0.6) + 0.1 * unsq; sy = grow * (1 + stretch) - 0.14 * unsq;
  } else if (t < A.flipOut) {
    // POISE: aloft, a small live wobble (never a dead hold).
    const u = span(t, A.poise, A.flipOut);
    y = -L; sx = sy = K; tilt = -2 * Math.sin(Math.PI * u);
  } else if (t < A.edge) {
    // THE TURN, first half. It is the card's WIDTH that is eased (ease-in), not its angle: an eased angle spends its
    // first frames where the card still looks square on, and the eye then sees a turn of three frames, not seven.
    y = -L; sx = sy = K; flip = turnDeg(Math.max(EDGE_W, 1 - Math.pow(span(t, A.flipOut, A.edge), 1.4)));
  } else if (t < A.flipIn) {
    y = -L; sx = sy = K; flip = (t < A.swap ? 1 : -1) * turnDeg(EDGE_W);
  } else if (t < A.aloft) {
    // THE TURN, second half: the new face opens out (ease-out on its width), a touch bigger as it squares up.
    const u = span(t, A.flipIn, A.aloft);
    flip = -turnDeg(Math.max(EDGE_W, 1 - Math.pow(1 - u, 1.4)));
    sx = sy = K * (1 + 0.05 * Math.sin(Math.PI * u)); y = -L;
  } else if (t < A.drop) {
    // ALOFT: the new card, clean and still but for a slow breath, while the player reads it.
    const u = span(t, A.aloft, A.drop);
    sx = sy = K * (1 + 0.012 * Math.sin(Math.PI * u)); y = -L - h * 0.012 * Math.sin(Math.PI * u);
  } else if (t < A.land) {
    // DROP: 6 frames, ease-in. It falls faster and faster, stretched a little by the fall.
    const u = span(t, A.drop, A.land), f = easeInCubic(u), s = K - (K - 1) * f;
    y = -L * (1 - f); sx = s * (1 - 0.04 * u); sy = s * (1 + 0.06 * u);
  } else {
    // IMPACT: a 2-frame squash (X 1.10, Y 0.90), a settle that rings once, and a 3 px shake of four frames.
    const d = t - A.land, hit = d < 33 ? 1 : Math.exp(-(d - 33) / 30) * Math.cos(TAU * (d - 33) / 120);
    sx = 1 + 0.1 * hit; sy = 1 - 0.1 * hit; y = h * 0.03 * Math.max(0, hit);
    x = landShake(d);
  }
  out.x = x; out.y = y; out.sx = sx; out.sy = sy; out.tilt = tilt; out.flip = flip;
  return out;
}

/** The landing's shake: 3 px, four frames, dying away. `d` is ms since contact. The card and the scene share it. */
export function landShake(d: number): number {
  if (d < 0 || d >= 67) return 0;
  return [3, -3, 2, -1][Math.floor(d / 16.7)] ?? 0;
}

interface Track { s: Sprite; from: number; to: number; fn: (t: number, s: Sprite) => void }
interface Part {
  s: Sprite; at: number; life: number; x0: number; y0: number; vx0: number; vy0: number; g: number; drag: number;
  s0: number; s1: number; sy: number; spin: number; a: number; tw: number; streak: number; fadeIn: number; shrink: number;
  /** Nothing is drawn above this y (scene px): a shard or spark never lands on the row above. Optional. */
  top?: number;
  x: number; y: number; vx: number; vy: number; live: boolean;
}
type PartSpec = Omit<Part, 's' | 'live' | 'x' | 'y' | 'vx' | 'vy'>;

export type QuestSceneKind = 'complete' | 'evolve';

export class QuestScene {
  /** Above the cards. */
  readonly over = new Container();
  /** Beneath the cards (light behind the card, the shadow, ground dust). */
  readonly under = new Container();
  private t = 0;
  private baseX = 0;
  private end = 0;
  private readonly tracks: Track[] = [];
  private readonly parts: Part[] = [];
  private cues: { at: number; fn: () => void; done: boolean }[] = [];
  private readonly rnd: () => number;
  private readonly pose: EvolvePose = { x: 0, y: 0, sx: 1, sy: 1, tilt: 0, flip: 0 };
  /** Sprites that wear the minion's tribe colour (set per play), with how far toward white each is mixed. */
  private readonly tribal: { s: Sprite; white: number }[] = [];

  constructor(private readonly tex: QuestFxTextures, readonly kind: QuestSceneKind, seed = 1, readonly quiet = false) {
    this.rnd = seededRng(seed);
    if (kind === 'complete') { if (quiet) this.buildCompleteQuiet(); else this.buildComplete(); }
    else if (quiet) this.buildEvolveQuiet(); else this.buildEvolve();
    this.reset();
  }

  get time(): number { return this.t; }
  get length(): number { return this.end; }
  /** How many sprites this scene owns (tests: fixed for its whole life). */
  get spriteCount(): number { return this.over.children.length + this.under.children.length; }

  /** Rewind for another play: clock at 0, everything hidden, particles back at their births, cues dropped. */
  reset(): void {
    this.t = 0;
    this.cues = [];
    for (const tr of this.tracks) tr.s.visible = false;
    for (const p of this.parts) { p.s.visible = false; p.live = false; p.x = p.x0; p.y = p.y0; p.vx = p.vx0; p.vy = p.vy0; }
  }
  /** Put the scene on a card (screen px). */
  place(b: QuestBox): void {
    this.baseX = b.cx;
    for (const c of [this.over, this.under]) { c.position.set(b.cx, b.cy); c.scale.set(b.w / S, b.h / S); }
  }
  setTribe(color: number): void {
    for (const x of this.tribal) x.s.tint = mixColor(color, WHITE, x.white);
  }
  /** Call `fn` once as the clock crosses `at` (the sounds and the swap ride the same clock as the picture). */
  cue(at: number, fn: () => void): void { this.cues.push({ at, fn, done: false }); }

  private sprite(layer: Container, t: Texture, add: boolean, tint = WHITE): Sprite {
    const s = new Sprite(t);
    s.anchor.set(0.5); s.blendMode = add ? 'add' : 'normal'; s.tint = tint; s.visible = false;
    layer.addChild(s);
    return s;
  }
  private track(layer: Container, t: Texture, add: boolean, tint: number, from: number, to: number, fn: (t: number, s: Sprite) => void): Sprite {
    const s = this.sprite(layer, t, add, tint);
    this.tracks.push({ s, from, to, fn });
    if (to > this.end) this.end = to;
    return s;
  }
  private part(layer: Container, t: Texture, add: boolean, tint: number, p: PartSpec): Sprite {
    const s = this.sprite(layer, t, add, tint);
    this.parts.push({ ...p, s, live: false, x: p.x0, y: p.y0, vx: p.vx0, vy: p.vy0 });
    if (p.at + p.life > this.end) this.end = p.at + p.life;
    return s;
  }

  // ─────────────────────────────────────── shared pieces ───────────────────────────────────────
  /**
   * One shockwave, drawn BENEATH the cards: the irregular noise-broken ring, a white-hot inner edge inside an amber
   * body, additive, thinning to nothing by 70% of its growth.
   */
  private shock(at: number, x: number, y: number, d0: number, d1: number, ms: number, ease: (u: number) => number): void {
    const [thick, thin] = this.tex.shock as [Texture, Texture];
    const size = (u: number): number => (d0 + (d1 - d0) * ease(u)) / (256 * 0.8);
    const rot = this.rnd() * TAU, fade = (u: number): number => 1 - span(u, 0, 0.7);
    this.track(this.under, thick, true, AMBER, at, at + ms * 0.7, (t, s) => { const u = span(t, at, at + ms); s.position.set(x, y); s.rotation = rot + u * 0.25; s.scale.set(size(u)); s.alpha = 0.85 * fade(u); });
    this.track(this.under, thin, true, HOT, at, at + ms * 0.7, (t, s) => { const u = span(t, at, at + ms); s.position.set(x, y); s.rotation = rot + 2.1 - u * 0.2; s.scale.set(size(u) * 0.985); s.alpha = Math.min(1, u * 8) * fade(u); });
  }
  /**
   * BLOOM: light that falls off through several hues, white-hot at its heart to deep orange at its edge (and the
   * tribe's colour beyond, when `tribal`). Held `holdMs`, then let go. This is the soft glow the house effects have.
   */
  private bloom(layer: Container, at: number, x: number, y: number, size: number, holdMs: number, fadeMs: number, tribal = false): void {
    const rings: readonly [number, number, number][] = [[BLAZE, 1, 0.4], [AMBER, 0.76, 0.5], [GOLD, 0.54, 0.6], [HOT, 0.36, 0.8], [WHITE, 0.2, 1]];
    const end = at + holdMs + fadeMs;
    const a = (t: number): number => Math.min(1, (t - at) / 17 + 0.6) * (1 - easeOutCubic(span(t, at + holdMs, end)));
    if (tribal) {
      const s = this.track(layer, this.tex.glow, true, WHITE, at, end, (t, sp) => { sp.position.set(x, y); sp.scale.set((size * 1.25 * (1 + 0.2 * span(t, at, end))) / 128); sp.alpha = 0.4 * a(t); });
      this.tribal.push({ s, white: 0.1 });
    }
    for (const [tint, k, alpha] of rings) {
      this.track(layer, this.tex.glow, true, tint, at, end, (t, s) => { s.position.set(x, y); s.scale.set((size * k * (1 + 0.15 * span(t, at, end))) / 128); s.alpha = alpha * a(t); });
    }
  }
  /**
   * Tapered sparks, stretched along their flight: births staggered over `staggerMs`, and length, speed, life and drag
   * all varied, a quarter of them flickering.
   */
  private sparks(n: number, at: number, staggerMs: number, born: (i: number, a: number) => [number, number], speed: [number, number], life: [number, number], tribalShare: number, top?: number): void {
    const R = this.rnd;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + (R() - 0.5) * 0.6, sp = speed[0] + R() * R() * (speed[1] - speed[0]) * 1.4, [x0, y0] = born(i, a);
      const tribal = R() < tribalShare, cool = !tribal && R() < 0.06, long = R();
      const s = this.part(this.over, this.tex.spark, true, cool ? CYAN : i % 3 === 0 ? HOT : i % 3 === 1 ? GOLD : AMBER, {
        at: at + R() * staggerMs, life: life[0] + R() * (life[1] - life[0]), x0, y0, vx0: Math.cos(a) * sp, vy0: Math.sin(a) * sp, g: 140, drag: 3.4 + R() * 3,
        s0: 0.28 + long * long * 0.85, s1: 0.1, sy: 0.45 + R() * 0.4, spin: 0, a: 1, tw: i % 4 === 0 ? 16 + R() * 10 : 0, streak: 1, fadeIn: 0, shrink: 0,
        ...(top !== undefined ? { top } : {}),
      });
      s.anchor.set(0.92, 0.5); // the head leads; the tail trails behind it
      if (tribal) this.tribal.push({ s, white: 0.25 });
    }
  }
  /**
   * DUST, always LIGHTER than what it covers: warm off-white painted puffs, thrown out in mirrored pairs (the same
   * puff left and right, so the cloud is symmetric), growing and thinning as they go. Normal blend. Never stationary.
   */
  private dust(layer: Container, pairs: number, at: number, x: number, y: number, spread: number, vx: [number, number], vy: [number, number], flatten: number, life: number, size: [number, number], alpha: number): void {
    const R = this.rnd;
    for (let i = 0; i < pairs; i++) {
      const tint = mixColor(0xfff6e6, 0xf1dfc2, R()), ox = spread * (0.25 + 0.75 * R()), oy = (R() - 0.5) * 4, v = vx[0] + R() * (vx[1] - vx[0]), up = vy[0] + R() * (vy[1] - vy[0]);
      const birth = at + R() * 34, lifeMs = life * (0.82 + R() * 0.18), s0 = size[0] * (0.8 + R() * 0.4), s1 = size[1] * (0.8 + R() * 0.4), spin = (R() - 0.5) * 1.6, shape = i % this.tex.smoke.length;
      for (const side of [-1, 1]) {
        this.part(layer, this.tex.smoke[shape]!, false, tint, {
          at: birth, life: lifeMs, x0: x + side * ox, y0: y + oy, vx0: side * v, vy0: up, g: 0, drag: 4.5,
          s0, s1, sy: flatten, spin: spin * side, a: alpha, tw: 0, streak: 0, fadeIn: 0.12, shrink: 0,
        });
      }
    }
  }

  // ─────────────────────────────────────────── QUEST COMPLETE ───────────────────────────────────────────
  private buildComplete(): void {
    const T = this.tex, Q = QUEST_FX, R = this.rnd;
    // The emblem stands two thirds of a card tall with its foot at the card's centre: it never reaches the row above.
    const MH = S * MARK_TALL, mk = MH / T.glyphH, baseY = S * MARK_FOOT, my = baseY - MH / 2;
    const baseA = 0.5 + T.glyphH / (2 * T.markH); // the mark's foot on its canvas
    const A = Q.arriveAtMs, B = Q.burstAtMs, SL = A - Q.slamMs;
    const TOP = -S * 0.8; // nothing from the burst is drawn above this: the row above keeps its badges clean

    // BEHIND THE CARD: a warm halo that swells with the emblem and pulses out with the burst. Never over the art.
    const halo = (t: number): number => (t < A ? 0.5 * easeOutCubic(t / A) : t < B ? 0.8 + 0.08 * Math.sin((t - A) / 80) : 1 - easeOutCubic(span(t, B, B + 380)));
    this.track(this.under, T.glow, false, AMBER, 0, B + 380, (t, s) => { s.position.set(0, 0); s.scale.set((S * (2.0 + 0.5 * span(t, B, B + 380))) / 128); s.alpha = 0.6 * halo(t); });
    this.track(this.under, T.glow, true, GOLD, 0, B + 380, (t, s) => { s.position.set(0, 0); s.scale.set((S * 1.5) / 128); s.alpha = 0.5 * halo(t); });
    // ON THE RIM: the frame catches the light while the emblem is lit (a hollow band: nothing of it is over the art).
    this.track(this.over, T.rim, true, GOLD, A, B + 200, (t, s) => { s.position.set(0, 0); s.scale.set((S * 1.28) / 192); s.alpha = 0.34 * (t < B ? easeOutCubic(span(t, A, A + 120)) : 1 - easeOutCubic(span(t, B, B + 200))); });

    // ANTICIPATION: sparks are drawn in to the point the emblem will strike, births staggered.
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * TAU + R() * 0.4, r0 = S * (0.8 + R() * 0.45), d0 = R() * 60, len = 0.3 + R() * 0.3;
      this.track(this.over, T.spark, true, i % 3 ? GOLD : HOT, d0, A - 10, (t, s) => {
        const u = easeInCubic(span(t, d0, A - 10)), r = r0 * (1 - u) + 3;
        s.position.set(Math.cos(a) * r, my + Math.sin(a) * r * 0.8); s.rotation = a + Math.PI;
        s.scale.set(len * (0.5 + 1.2 * u), 0.5); s.alpha = Math.min(1, 0.2 + u * 3);
      });
    }
    this.track(this.over, T.glow, true, HOT, 40, A, (t, s) => { const u = easeInCubic(span(t, 40, A)); s.position.set(0, my); s.scale.set((S * (0.7 - 0.4 * u)) / 128); s.alpha = 0.8 * u; });

    // THE EMBLEM'S OWN LIGHT, behind it: a deep amber body and a hot core (white-hot centre, amber falloff).
    const lit = (t: number): number => (t < A ? 0 : t < B ? easeOutBack(span(t, A, A + 140), 1.6) : 0);
    this.track(this.over, T.glow, false, DEEP, A, B, (t, s) => { s.position.set(0, my); s.scale.set(((MH * 1.7) / 128) * lit(t)); s.alpha = 0.45; });
    this.track(this.over, T.glow, true, AMBER, A, B, (t, s) => { s.position.set(0, my); s.scale.set(((MH * 1.25) / 128) * lit(t) * (1 + 0.04 * Math.sin(t / 70))); s.alpha = 0.5; });

    // THE EMBLEM. One pose drives the picture, its flash copy and its sheen together. It is opaque from its first
    // frame and never bigger than 1.16x; it is NEVER scaled unevenly (the dot stays a circle): the impact is a drop
    // past its place and a bounce back, then a small even pop.
    const poseMark = (t: number, s: Sprite): void => {
      let k = 1, rot = 0, dy = 0;
      if (t < A) {
        const u = easeInCubic(span(t, SL, A));
        k = 1.16 - 0.16 * u; rot = -0.1 * (1 - u); dy = -S * 0.07 * (1 - u);
      } else {
        const d = t - A;
        dy = S * 0.035 * Math.exp(-d / 42) * Math.cos(TAU * d / 135);
        k = 1 + 0.07 * Math.sin(Math.PI * span(d, 30, 170)) * (1 - span(d, 30, 170));
        rot = 0.045 * Math.exp(-d / 70) * Math.sin(TAU * d / 150);
        k *= 1 + 0.02 * Math.sin(TAU * Math.max(0, d - 170) / 330) * span(d, 170, 230);
        k *= 1 - 0.07 * easeInQuad(span(t, Q.squeezeAtMs, B));
      }
      s.anchor.set(0.5, baseA); s.position.set(0, baseY + dy); s.scale.set(mk * k); s.rotation = rot;
    };
    this.track(this.over, T.emblem, false, WHITE, SL, B, (t, s) => { poseMark(t, s); s.alpha = 1; });
    const S0 = A + 120, S1 = A + 330; // the sheen: six baked frames of a band crossing the mark, crossfaded
    T.sheen.forEach((sh, i) => {
      this.track(this.over, sh, true, HOT, S0, S1, (t, s) => { poseMark(t, s); const u = span(t, S0, S1) * 5; s.alpha = 0.4 * Math.max(0, 1 - Math.abs(u - i)); });
    });
    // The impact flash is an additive copy of the SAME silhouette, gone in four frames: the shape is never lost.
    this.track(this.over, T.emblemWhite, true, HOT, A, B, (t, s) => {
      poseMark(t, s);
      s.alpha = Math.max(0.22 * (1 - span(t, A, A + 67)), 0.4 * easeInCubic(span(t, Q.squeezeAtMs, B)));
    });
    // THE IMPACT FRAME: a soft flare at the foot of the emblem. No ring: light only.
    this.track(this.over, T.flare, true, HOT, A, A + 120, (t, s) => { const u = span(t, A, A + 120); s.position.set(0, my); s.scale.set((S * (0.9 + 0.5 * easeOutCubic(u))) / 256); s.rotation = 0.3; s.alpha = 0.5 * (1 - easeOutCubic(u)); });

    // HOLD: four glints twinkle round it, one of them cool.
    const glints: readonly [number, number, number][] = [[-0.3, -0.62, 70], [0.34, -0.4, 150], [-0.3, -0.16, 235], [0.3, -0.7, 300]];
    glints.forEach(([ox, oy, d], i) => {
      const t0 = A + d, size = (S * 0.34) / 48;
      this.track(this.over, T.star, true, i === 2 ? CYAN : HOT, t0, t0 + 230, (t, s) => { const u = span(t, t0, t0 + 230), p = Math.sin(Math.PI * u); s.position.set(ox * S, oy * S); s.scale.set(size * p); s.rotation = u * 1.1; s.alpha = Math.min(1, p * 1.6); });
    });

    // ── THE BURST: the emblem is gone in one frame behind a bloom, and everything it was flies apart ──
    this.bloom(this.over, B, 0, my, S * 2.3, 50, 120);
    this.track(this.over, T.flare, true, WHITE, B, B + 170, (t, s) => { const u = span(t, B, B + 170); s.position.set(0, my); s.scale.set((S * (2.6 + 1.0 * easeOutQuint(u))) / 256); s.rotation = -0.2 + u * 0.3; s.alpha = u < 0.3 ? 1 : 1 - easeOutCubic(span(u, 0.3, 1)); });
    this.shock(B + 10, 0, my, S * 0.4, S * 2.3, 300, easeOutCubic);
    // 16 shards in four cuts (sliver, wedge, chunk, chip), 6 to 26 px, from the stem AND the dot alike. They leave
    // FAST and are stopped hard by drag: far in five frames, then nearly still, shrinking to nothing from half life.
    // Thrown upward they are slowed to a third (and clipped at `TOP`), so none parks on the row above.
    for (let i = 0; i < 16; i++) {
      const fromDot = i % 4 === 3, oy = fromDot ? baseY - MH * 0.1 : baseY - MH * (0.4 + 0.55 * R());
      const a = R() * TAU, sp = 1500 + R() * 900, vy = Math.sin(a) * sp, big = R();
      this.part(this.over, T.shard[i % T.shard.length]!, false, WHITE, {
        at: B + R() * 30, life: 210 + R() * 90, x0: (R() - 0.5) * MH * 0.2, y0: oy, vx0: Math.cos(a) * sp, vy0: vy < 0 ? vy * 0.33 : vy * 0.4, g: 300, drag: 10,
        s0: 0.13 + big * big * 0.41, s1: 0.13 + big * big * 0.41, sy: 1, spin: (6 + R() * 8) * (R() < 0.5 ? -1 : 1), a: 1, tw: 0, streak: 0, fadeIn: 0, shrink: 0.6, top: TOP,
      });
    }
    this.sparks(44, B, 67, () => [(R() - 0.5) * 12, my + (R() - 0.5) * MH * 0.6], [380, 760], [220, 440], 0, TOP);
    // Dust: seven pale puffs each way from the burst, out and up, gone in 0.4 s.
    this.dust(this.over, 4, B + 15, 0, my + MH * 0.15, S * 0.16, [200, 380], [-190, -60], 0.9, 400, [0.28, 0.85], 0.5);
    // A few embers drift up and twinkle out.
    for (let i = 0; i < 9; i++) {
      const a = R() * TAU, sp = 40 + R() * 90;
      this.part(this.over, T.star, true, i % 4 === 0 ? CYAN : i % 2 ? GOLD : HOT, { at: B + 30 + R() * 80, life: 300 + R() * 140, x0: Math.cos(a) * 16, y0: my + Math.sin(a) * 22, vx0: Math.cos(a) * sp, vy0: Math.sin(a) * sp - 30, g: -70, drag: 2.4, s0: 0.3 + R() * 0.2, s1: 0.04, sy: 1, spin: (R() - 0.5) * 3, a: 1, tw: 14 + R() * 10, streak: 0, fadeIn: 0, shrink: 0, top: TOP });
    }
  }

  /** Reduced motion: the emblem fades in where it rests, holds, and fades out. No slam, no particles. */
  private buildCompleteQuiet(): void {
    const T = this.tex, Q = QUEST_FX;
    const MH = S * MARK_TALL, mk = MH / T.glyphH, my = S * MARK_FOOT - MH / 2, B = Q.burstAtMs;
    const a = (t: number): number => Math.min(span(t, 0, 200), 1 - span(t, B, B + 260));
    this.track(this.under, T.glow, false, AMBER, 0, B + 260, (t, s) => { s.position.set(0, 0); s.scale.set((S * 2.0) / 128); s.alpha = 0.5 * a(t); });
    this.track(this.over, T.emblem, false, WHITE, 0, B + 260, (t, s) => { s.position.set(0, my); s.scale.set(mk); s.alpha = a(t); });
  }

  // ─────────────────────────────────────────────── EVOLVE ───────────────────────────────────────────────
  private buildEvolve(): void {
    const T = this.tex, R = this.rnd, A = EVOLVE_AT, P = this.pose;
    const L = S * LIFT, K = LIFT_SCALE;
    const at = (t: number): EvolvePose => evolvePose(t, S, P);
    /** How far off the board the card is, 0..1 (read from its scale: it rises by growing). */
    const lifted = (t: number): number => clamp01((at(t).sy - 1) / (K - 1));
    const END = A.land + 450;

    // ── UNDER THE CARD ──
    // ONE soft dark shadow, which is what says "height" on a top-down board: it appears as the card leaves the
    // board, slides down and right, grows and thins with height, and comes back the same way on the drop.
    this.track(this.under, T.shade, false, 0x1a0d05, A.lift, A.land + 34, (t, s) => {
      const l = t < A.poise || t >= A.drop ? lifted(t) : 1, k = 1 + 0.34 * l;
      s.position.set(S * 0.17 * l, S * 0.3 + S * 0.25 * l); s.scale.set((S * 1.04 * k) / 96, (S * 0.56 * k) / 96);
      s.alpha = (0.4 - 0.18 * l) * Math.min(1, l * 7 + span(t, A.lift, A.lift + 30));
    });
    // Light leaking out from BEHIND the card: it builds through the charge, peaks at the turn, and lets go.
    const leak = (t: number): number => (t < A.squash ? easeInQuad(t / A.squash) * (0.85 + 0.15 * Math.sin(t / 21)) : t < A.reveal ? 1 : 1 - easeOutCubic(span(t, A.reveal, A.reveal + 420)));
    this.track(this.under, T.glow, false, AMBER, 0, A.reveal + 420, (t, s) => { const p = at(t); s.position.set(p.x, p.y); s.scale.set((S * (1.9 + 0.5 * span(t, 0, A.squash))) / 128); s.alpha = 0.7 * leak(t); });
    this.track(this.under, T.glow, true, HOT, 0, A.reveal + 420, (t, s) => { const p = at(t); s.position.set(p.x, p.y); s.scale.set((S * 1.45) / 128); s.alpha = 0.6 * leak(t); });

    // ── CHARGE: light is drawn in toward the card, four glints wink on its frame, and the frame's rim warms ──
    for (let i = 0; i < 20; i++) {
      const a = R() * TAU, r0 = S * (1.1 + R() * 0.7), d0 = R() * (A.squash - 220), d1 = d0 + 190 + R() * 60, len = 0.3 + R() * 0.3;
      const s = this.track(this.over, T.spark, true, i % 2 ? GOLD : HOT, d0, d1, (t, sp) => {
        const u = easeInCubic(span(t, d0, d1)), r = r0 * (1 - u) + S * 0.5;
        sp.position.set(Math.cos(a) * r, Math.sin(a) * r * 1.05); sp.rotation = a + Math.PI;
        sp.scale.set(len * (0.5 + 1.3 * u), 0.5); sp.alpha = Math.min(1, 0.25 + u * 4) * (1 - span(u, 0.86, 1));
      });
      if (i % 5 === 0) this.tribal.push({ s, white: 0.3 });
    }
    const winks: readonly [number, number, number][] = [[-0.5, -0.38, 120], [0.52, -0.1, 200], [-0.44, 0.34, 270], [0.4, -0.5, 330]];
    winks.forEach(([ox, oy, d], i) => {
      this.track(this.over, T.star, true, i === 1 ? CYAN : HOT, d, d + 200, (t, s) => { const u = span(t, d, d + 200), p = Math.sin(Math.PI * u); s.position.set(ox * S + at(t).x, oy * S); s.scale.set(((S * 0.3) / 48) * p); s.rotation = u; s.alpha = Math.min(1, p * 1.6); });
    });
    this.track(this.over, T.rim, true, GOLD, 0, A.poise, (t, s) => {
      const p = at(t); s.position.set(p.x, p.y); s.scale.set((S * 1.28 * p.sx) / 192, (S * 1.28 * p.sy) / 192);
      s.alpha = 0.34 * (t < A.squash ? easeInQuad(t / A.squash) : 1 - span(t, A.lift, A.poise));
    });
    // The spring up and the short poise: motes rise past the card (the hold is never dead).
    for (let i = 0; i < 9; i++) {
      this.part(this.over, T.glow, true, i % 2 ? GOLD : HOT, { at: A.lift + 30 + R() * (A.flipOut - A.lift), life: 240 + R() * 120, x0: (R() < 0.5 ? -1 : 1) * S * (0.5 + R() * 0.22), y0: S * (0.1 + R() * 0.5), vx0: (R() - 0.5) * 20, vy0: -170 - R() * 110, g: 0, drag: 1.2, s0: 0.05 + R() * 0.04, s1: 0.02, sy: 1, spin: 0, a: 0.9, tw: 0, streak: 0, fadeIn: 0.2, shrink: 0 });
    }

    // ── THE TURN ──
    // The face darkens as it turns away (50 to 90 degrees) and the new one lightens as it comes round.
    this.track(this.over, T.shade, false, 0x0d0a12, A.flipOut, A.aloft, (t, s) => {
      const p = at(t), deg = Math.abs(p.flip), c = Math.cos((deg * Math.PI) / 180);
      s.position.set(p.x, p.y); s.scale.set((S * 1.06 * p.sx * c) / 96, (S * 1.12 * p.sy) / 96); s.alpha = 0.62 * span(deg, 50, 88);
    });
    // The card's EDGE: a strip of frame metal with a specular, exactly as tall as the card, seen only near edge-on.
    this.track(this.over, T.edge, false, WHITE, A.edge - 50, A.flipIn + 50, (t, s) => {
      const p = at(t), deg = Math.abs(p.flip);
      s.position.set(p.x, p.y); s.scale.set((9 / 24) * K, (S * 1.02 * p.sy) / 256); s.alpha = span(deg, 72, 85);
    });
    // The seam of light: a soft lens streak, tapering to nothing at both ends, three frames, no taller than the card.
    const SW = A.swap;
    this.track(this.over, T.lens, true, GOLD, SW - 25, SW + 34, (t, s) => { const u = 1 - Math.abs(span(t, SW - 25, SW + 34) * 2 - 1); s.position.set(0, -L); s.rotation = Math.PI / 2; s.scale.set((S * K * 1.0) / 256, 0.9); s.alpha = easeOutCubic(u); });
    this.track(this.over, T.lens, true, WHITE, SW - 17, SW + 25, (t, s) => { const u = 1 - Math.abs(span(t, SW - 17, SW + 25) * 2 - 1); s.position.set(0, -L); s.rotation = Math.PI / 2; s.scale.set((S * K * 0.86) / 256, 0.4); s.alpha = easeOutCubic(u); });
    // A WHITE-HOT GLINT runs down the edge as it passes edge-on: the light catching the metal.
    this.track(this.over, T.star, true, WHITE, SW - 42, SW + 58, (t, s) => {
      const u = span(t, SW - 42, SW + 58), p = Math.sin(Math.PI * u);
      s.position.set(0, -L + S * K * (-0.42 + 0.6 * u)); s.scale.set(((S * 0.62) / 48) * p); s.rotation = 0.2 + u * 0.9; s.alpha = Math.min(1, p * 1.8);
    });
    this.track(this.over, T.glow, true, HOT, SW - 42, SW + 58, (t, s) => { const u = span(t, SW - 42, SW + 58), p = Math.sin(Math.PI * u); s.position.set(0, -L + S * K * (-0.42 + 0.6 * u)); s.scale.set((S * 0.5) / 128); s.alpha = 0.8 * p; });

    // ── REVEAL ──
    const V = A.reveal, ly = -L;
    // BLOOM behind the card as the new face opens: white-hot to deep orange, the tribe's colour at its edge.
    this.bloom(this.under, V, 0, ly, S * 4.0, 50, 330, true);
    // THE FLASH ON THE NEW FACE as it squares up: seven frames of additive white over the card, fading to nothing.
    const F0 = A.flipIn + (A.aloft - A.flipIn) * 0.4, F1 = F0 + 117;
    this.track(this.over, T.glow, true, WHITE, F0, F1, (t, s) => {
      const u = span(t, F0, F1), p = at(t), c = Math.cos((p.flip * Math.PI) / 180);
      s.position.set(0, ly); s.scale.set((S * 1.9 * K * c) / 128, (S * 2.1 * K) / 128); s.alpha = 0.9 * (1 - u) * (1 - u);
    });
    // ONE ring, leaving from the card's rim, beneath the cards.
    this.shock(V, 0, ly, S * K * 1.0, S * K * 2.6, 350, easeOutQuart);
    // Sparks born ON the card's outline, thrown along its outward normal. A fifth wear the tribe's colour.
    const rx = S * 0.5 * K, ry = S * 0.56 * K;
    this.sparks(60, V, 67, (_i, a) => [Math.cos(a) * rx, ly + Math.sin(a) * ry], [300, 700], [240, 520], 0.2);
    // A dozen twinklers hang in the air a little longer.
    for (let i = 0; i < 12; i++) {
      const a = R() * TAU, sp = 60 + R() * 130;
      const s = this.part(this.over, T.star, true, i % 6 === 1 ? CYAN : i % 2 ? GOLD : HOT, { at: V + 30 + R() * 90, life: 250 + R() * 120, x0: Math.cos(a) * rx * 1.08, y0: ly + Math.sin(a) * ry * 1.08, vx0: Math.cos(a) * sp, vy0: Math.sin(a) * sp - 30, g: -80, drag: 2.2, s0: 0.3 + R() * 0.24, s1: 0.04, sy: 1, spin: (R() - 0.5) * 3, a: 1, tw: 13 + R() * 10, streak: 0, fadeIn: 0, shrink: 0 });
      if (i % 5 === 0) this.tribal.push({ s, white: 0.3 });
    }

    // ── LANDING: a flash of light along the foot and pale dust thrown out both ways, under the card ──
    this.dust(this.under, 8, A.land, 0, S * 0.5, S * 0.38, [200, 540], [-70, -6], 0.72, 320, [0.14, 0.46], 0.45);
    this.track(this.under, T.lens, true, HOT, A.land, A.land + 120, (t, s) => { const u = span(t, A.land, A.land + 120); s.position.set(0, S * 0.52); s.scale.set((S * (1.2 + 1.2 * easeOutQuint(u))) / 256, 0.8); s.alpha = 0.7 * (1 - easeOutCubic(u)); });
    if (END > this.end) this.end = END;
  }

  /** Reduced motion: a soft pulse of light behind the card while it changes. No shake, no flip, no particles. */
  private buildEvolveQuiet(): void {
    const T = this.tex, A = EVOLVE_AT;
    this.track(this.under, T.glow, false, AMBER, 0, A.swap + 500, (t, s) => { s.position.set(0, 0); s.scale.set((S * 2.1) / 128); s.alpha = 0.7 * Math.min(easeInOutSine(span(t, 0, A.swap)), 1 - span(t, A.swap, A.swap + 500)); });
  }

  /** Advance the clock by `dtMs` (already scaled by the fight speed). Returns whether anything still draws. */
  update(dtMs: number): boolean {
    const prev = this.t;
    this.t = prev + Math.max(0, dtMs);
    const t = this.t;
    for (const c of this.cues) if (!c.done && t >= c.at) { c.done = true; c.fn(); }
    for (const tr of this.tracks) {
      const on = t >= tr.from && t < tr.to;
      if (on) { tr.s.visible = true; tr.fn(t, tr.s); } else if (tr.s.visible) tr.s.visible = false;
    }
    if (this.kind === 'evolve' && !this.quiet) { const x = this.baseX + landShake(t - EVOLVE_AT.land); this.over.position.x = x; this.under.position.x = x; }
    const dt = (t - prev) / 1000;
    for (const p of this.parts) {
      const age = t - p.at;
      if (age < 0) continue;
      if (age >= p.life) { if (p.s.visible) p.s.visible = false; continue; }
      if (!p.live) { p.live = true; p.s.visible = true; const first = Math.min(dt, age / 1000); p.x += p.vx * first; p.y += p.vy * first; }
      else {
        const damp = Math.exp(-p.drag * dt);
        p.vx *= damp; p.vy = p.vy * damp + p.g * dt;
        p.x += p.vx * dt; p.y += p.vy * dt;
      }
      const u = age / p.life;
      let size = p.s0 + (p.s1 - p.s0) * easeOutCubic(u);
      if (p.shrink > 0 && u > 1 - p.shrink) size *= (1 - u) / p.shrink;
      let a = p.a * (p.fadeIn > 0 && u < p.fadeIn ? u / p.fadeIn : 1) * (p.shrink > 0 ? 1 : 1 - u * u);
      if (p.tw > 0) a *= 0.5 + 0.5 * Math.sin(age * 0.001 * p.tw * TAU + p.s0 * 50);
      if (p.top !== undefined && p.y < p.top) a = 0;
      p.s.position.set(p.x, p.y); p.s.alpha = a;
      if (p.streak) {
        // A streak is never longer than the path it has flown: a spark thrown off the card's rim cannot trail back over the art.
        const sp = Math.hypot(p.vx, p.vy), flown = (Math.hypot(p.x - p.x0, p.y - p.y0) + 5) / 96;
        p.s.rotation = Math.atan2(p.vy, p.vx); p.s.scale.set(Math.min(flown, size * Math.min(2.2, 0.35 + sp / 300)), size * p.sy);
      }
      else { p.s.rotation += p.spin * dt; p.s.scale.set(size, size * p.sy); }
    }
    return t < this.end;
  }

  destroy(): void {
    this.over.destroy({ children: true });
    this.under.destroy({ children: true });
    this.tracks.length = 0; this.parts.length = 0; this.cues.length = 0;
  }
}
