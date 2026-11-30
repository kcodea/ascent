/**
 * THE QUEST SCENE: everything the Quest complete and the evolve draw in Pixi, as a plain scene graph with no renderer,
 * so it runs (and is tested) headless. `questFx.ts` mounts `over` on the board FX canvas and `under` on the canvas
 * beneath the cards, and feeds `update(dt)` from the FX clock.
 *
 * Built the way the game's best effects are (the Arcana and Frost hero attacks): white textures painted once and
 * tinted, every element in LAYERS (a normal-blend body that keeps its colour on the light board, an additive glow on
 * top, a white-hot core only at impact frames), eased motion everywhere (never linear), anticipation before each hit,
 * one bright impact frame, and follow-through after it. One hero colour (gold) plus the minion's tribe colour on the
 * evolve; white only where the eye should be.
 *
 * Contract: every sprite is created when the effect is BUILT (nothing is allocated per frame), all motion is a pure
 * function of the scene clock, scatter is seeded (a replay throws the same sparks), `update` returns whether anything
 * still draws, and `destroy()` leaves nothing behind. Positions are screen px.
 */
import { Container, Sprite, type Texture } from 'pixi.js';
import { clamp01, easeInOutSine, easeOutBack, easeOutCubic, easeOutQuint, mixColor, seededRng } from '../heroAttack/easing';
import { EVOLVE_AT, QUEST_FX } from './questFxConfig';
import type { QuestFxTextures } from './questFxTextures';

export interface QuestBox { cx: number; cy: number; w: number; h: number }

export const GOLD = 0xffc933, GOLD_DEEP = 0xff9d1a, GOLD_PALE = 0xfff0b3, WHITE = 0xffffff, STONE = 0x8a7a66;

const easeInCubic = (t: number): number => { const x = clamp01(t); return x * x * x; };
const easeInQuad = (t: number): number => { const x = clamp01(t); return x * x; };
const span = (t: number, a: number, b: number): number => clamp01((t - a) / (b - a));
const TAU = Math.PI * 2;

/**
 * THE EVOLVE'S CARD POSE: where the card is at `t` ms (1x) into the evolve. Pure. The DOM card's keyframes are this
 * function sampled every frame (`questFx.ts`), and the scene reads it too, so the light always sits on the card.
 * `x`/`y` are px for a card `h` tall (negative y = up); `sx`/`sy` its scale; `tilt` and `flip` degrees.
 */
export interface EvolvePose { x: number; y: number; sx: number; sy: number; tilt: number; flip: number }
export function evolvePose(t: number, h: number, out: EvolvePose = { x: 0, y: 0, sx: 1, sy: 1, tilt: 0, flip: 0 }): EvolvePose {
  const A = EVOLVE_AT, L = h * 0.24;
  let x = 0, y = 0, sx = 1, sy = 1, tilt = 0, flip = 0;
  if (t <= 0 || t >= A.end) { /* at rest */ }
  else if (t < A.squash) {
    // CHARGE: the shake ramps from a tremble to a violent rattle.
    const e = easeInQuad(t / A.squash), amp = h * 0.062 * e;
    x = amp * Math.sin(TAU * t / 34);
    tilt = 2.6 * e * Math.sin(TAU * t / 34 + 1.3);
    const sw = 1 + 0.03 * e; sx = sw; sy = sw;
  } else if (t < A.lift) {
    // ANTICIPATION: a squash down before the spring.
    const u = easeOutCubic(span(t, A.squash, A.lift));
    sx = 1.03 + 0.08 * u; sy = 1.03 - 0.14 * u; y = h * 0.035 * u;
  } else if (t < A.flipOut) {
    // LIFT: springs up past its height and settles, stretched tall on the way.
    const u = span(t, A.lift, A.flipOut), rise = easeOutBack(u, 1.7), grow = 1 + 0.16 * easeOutCubic(u);
    const stretch = Math.sin(Math.PI * Math.min(1, u * 1.25)) * 0.12, unsq = 1 - easeOutCubic(span(u, 0, 0.3));
    y = h * 0.035 * (1 - rise) - L * rise;
    sx = grow * (1 - stretch * 0.6) + 0.11 * unsq; sy = grow * (1 + stretch) - 0.11 * unsq;
  } else if (t < A.edge) {
    y = -L; sx = sy = 1.16; flip = 90 * easeInCubic(span(t, A.flipOut, A.edge));
  } else if (t < A.flipIn) {
    y = -L; sx = sy = 1.16; flip = t < A.swap ? 90 : -90;
  } else if (t < A.aloft) {
    // REVEAL: the new face swings round past flat and back, bigger than it will rest.
    const u = span(t, A.flipIn, A.aloft);
    flip = -90 * (1 - easeOutBack(u, 1.5));
    const s = 1.16 + 0.05 * u + 0.12 * Math.sin(Math.PI * Math.min(1, u * 1.15));
    sx = sy = s; y = -L;
  } else if (t < A.drop) {
    const u = span(t, A.aloft, A.drop);
    sx = sy = 1.21 - 0.04 * easeInOutSine(u); y = -L - h * 0.014 * Math.sin(Math.PI * u);
  } else if (t < A.land) {
    // DROP: it accelerates, stretched a little by the fall.
    const u = span(t, A.drop, A.land), f = easeInCubic(u), s = 1.17 - 0.17 * f;
    y = -L * (1 - f); sx = s * (1 - 0.05 * u); sy = s * (1 + 0.07 * u);
  } else {
    // IMPACT: a squash, one small bounce, rest.
    const d = t - A.land, q = Math.exp(-d / 52) * Math.cos(TAU * d / 150);
    sx = 1 + 0.1 * q; sy = 1 - 0.14 * q;
    y = -h * 0.05 * Math.abs(Math.sin(Math.PI * d / 170)) * Math.exp(-d / 70) + h * 0.02 * Math.max(0, q);
  }
  out.x = x; out.y = y; out.sx = sx; out.sy = sy; out.tilt = tilt; out.flip = flip;
  return out;
}

interface Track { s: Sprite; from: number; to: number; fn: (t: number, s: Sprite) => void }
interface Part {
  s: Sprite; at: number; life: number; x: number; y: number; vx: number; vy: number; g: number; drag: number;
  s0: number; s1: number; sy: number; spin: number; a: number; tw: number; streak: number; fadeIn: number; live: boolean;
}

export class QuestScene {
  /** Above the cards. */
  readonly over = new Container();
  /** Beneath the cards (the ground glow, the shadow). */
  readonly under = new Container();
  private t = 0;
  private end = 0;
  private readonly tracks: Track[] = [];
  private readonly parts: Part[] = [];
  private readonly cues: { at: number; fn: () => void; done: boolean }[] = [];
  private readonly rnd: () => number;
  private readonly pose: EvolvePose = { x: 0, y: 0, sx: 1, sy: 1, tilt: 0, flip: 0 };

  constructor(private readonly tex: QuestFxTextures, seed = 1) { this.rnd = seededRng(seed); }

  get time(): number { return this.t; }
  get length(): number { return this.end; }
  /** How many sprites this scene owns (tests: the count is fixed once built). */
  get spriteCount(): number { return this.over.children.length + this.under.children.length; }

  /** Call `fn` once as the clock crosses `at` (the sound cues and the swap ride the same clock as the picture). */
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
  private part(layer: Container, t: Texture, add: boolean, tint: number, p: Omit<Part, 's' | 'live'>): void {
    const s = this.sprite(layer, t, add, tint);
    this.parts.push({ ...p, s, live: false });
    if (p.at + p.life > this.end) this.end = p.at + p.life;
  }

  /** A puff of dust at board level: two tones (a shadowed underside, a lit top), kicked sideways, rising a little. */
  private dust(n: number, at: number, cx: number, gy: number, b: QuestBox, power: number): void {
    const R = this.rnd;
    for (let i = 0; i < n; i++) {
      const dir = i % 2 ? 1 : -1, sp = b.w * (1.4 + R() * 2.8) * power, lit = i % 3 === 0;
      this.part(this.over, this.tex.puff, false, lit ? 0xf1e4cd : mixColor(0xa88c6c, 0xc9b08d, R()), {
        at: at + R() * 45, life: 300 + R() * 180, x: cx + dir * b.w * (0.12 + 0.3 * R()), y: gy + b.h * (0.02 + 0.03 * R()), vx: dir * sp, vy: -b.h * (0.5 + R() * 0.9), g: -b.h * 0.3, drag: 4.6,
        s0: (b.w * (0.2 + R() * 0.12)) / 96, s1: (b.w * (0.5 + R() * 0.32)) / 96, sy: 0.8, spin: (R() - 0.5) * 2.4, a: lit ? 0.3 : 0.4, tw: 0, streak: 0, fadeIn: 0.1,
      });
    }
  }
  /** A shockwave: a thick first instant that thins into a crisp edge with a soft trail, in normal + additive layers. */
  private shock(at: number, x: number, y: number, d0: number, d1: number, ms: number, tint: number, strength = 1, thick = 0.45): void {
    const T = this.tex;
    const out = (u: number): number => 1 - (1 - u) * (1 - u); // it keeps moving as it fades: never a ring that sits still
    const gone = (u: number): number => (1 - u) * (1 - u);
    if (thick > 0) this.track(this.over, T.ringThick, false, tint, at, at + ms * 0.26, (t, s) => { const u = span(t, at, at + ms * 0.26); s.position.set(x, y); s.scale.set((d0 + (d1 - d0) * 0.26 * out(u)) / 106); s.alpha = thick * strength * (1 - u); });
    this.track(this.over, T.wave, false, tint, at, at + ms, (t, s) => { const u = span(t, at, at + ms); s.position.set(x, y); s.scale.set((d0 + (d1 - d0) * out(u)) / 246); s.alpha = 0.8 * strength * gone(u); });
    this.track(this.over, T.wave, true, mixColor(tint, WHITE, 0.6), at, at + ms, (t, s) => { const u = span(t, at, at + ms); s.position.set(x, y); s.scale.set(((d0 + (d1 - d0) * out(u)) / 246) * 0.995); s.alpha = strength * gone(u); });
  }

  // ─────────────────────────────────────────── QUEST COMPLETE ───────────────────────────────────────────
  buildComplete(b: QuestBox): void {
    const T = this.tex, Q = QUEST_FX, R = this.rnd, k = b.w / 128;
    const mx = b.cx, my = b.cy - b.h * 0.44, gy = b.cy + b.h * 0.5;
    const mk = (b.h * 1.0) / 190; // the glyph is about 190 px tall on its canvas: it stands as tall as the card
    const A = Q.arriveAtMs, B = Q.burstAtMs, SL = A - Q.slamMs, END = Q.completeSceneMs;

    // RIM LIGHT: the edge of the card picks up gold, flares with the burst, and lingers as an afterglow.
    const rim = (t: number): number => (t < A ? 0.6 * easeOutCubic(t / A) : t < B ? 0.6 + 0.1 * Math.sin((t - A) / 110) : 1.0 * (1 - easeOutCubic(span(t, B, B + 560))));
    const rimPose = (s: Sprite, grow: number): void => { s.position.set(b.cx, b.cy); s.scale.set((b.w * 1.3 * grow) / 192, (b.h * 1.3 * grow) / 192); };
    this.track(this.over, T.rim, false, GOLD_DEEP, 0, B + 560, (t, s) => { rimPose(s, 1); s.alpha = 0.42 * rim(t); });
    this.track(this.over, T.rim, true, GOLD, 0, B + 560, (t, s) => { rimPose(s, 1 + 0.05 * span(t, B, B + 560)); s.alpha = 0.7 * rim(t); });

    // LIT EMBLEM: behind the mark, from the impact to the burst: a dark backing (so the gold glyph is the brightest
    // thing there), wide soft rays, a warm halo. Normal blend carries the colour on the light board; the additive
    // copy is the light.
    const lit = (t: number): number => (t < A ? 0 : t < B ? easeOutBack(span(t, A, A + 180), 1.8) : 1 + 0.5 * easeOutCubic(span(t, B, B + 130)));
    const litA = (t: number): number => (t < A ? 0 : t < B ? Math.min(1, (t - A) / 60) : 1 - span(t, B, B + 130));
    const raySize = (b.h * 3.5) / 256;
    this.track(this.over, T.rays, false, GOLD_DEEP, A, B + 130, (t, s) => { s.position.set(mx, my); s.scale.set(raySize * lit(t)); s.rotation = t * 0.0011; s.alpha = 0.46 * litA(t); });
    this.track(this.over, T.rays, true, GOLD, A, B + 130, (t, s) => { s.position.set(mx, my); s.scale.set(raySize * 0.82 * lit(t)); s.rotation = -t * 0.0016 + 0.4; s.alpha = 0.5 * litA(t); });
    this.track(this.over, T.glow, false, 0xff8a00, A, B + 130, (t, s) => { s.position.set(mx, my); s.scale.set(((b.h * 2.3) / 128) * lit(t) * (1 + 0.04 * Math.sin(t / 90))); s.alpha = 0.5 * litA(t); });
    this.track(this.over, T.puff, false, 0x4a1c00, A, B + 90, (t, s) => { s.position.set(mx, my); s.scale.set(((b.h * 1.02) / 96) * lit(t), ((b.h * 1.3) / 96) * lit(t)); s.alpha = 0.5 * litA(t); });

    // ANTICIPATION: streaks of light are drawn in to the point the mark will strike.
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * TAU + R() * 0.3, r0 = b.h * (0.9 + R() * 0.6), d0 = R() * 36, len = (0.5 + R() * 0.5) * k;
      this.track(this.over, T.streak, true, i % 3 ? GOLD : GOLD_PALE, d0, A - 6, (t, s) => {
        const u = easeInCubic(span(t, d0, A - 6)), r = r0 * (1 - u) + b.h * 0.04;
        s.position.set(mx + Math.cos(a) * r, my + Math.sin(a) * r); s.rotation = a + Math.PI;
        s.scale.set(len * (0.5 + 1.6 * u), 0.3 * k); s.alpha = Math.min(1, 0.25 + u * 3);
      });
    }
    this.track(this.over, T.glow, true, GOLD_PALE, 30, A, (t, s) => { const u = easeInCubic(span(t, 30, A)); s.position.set(mx, my); s.scale.set((b.h * (0.9 - 0.55 * u)) / 128); s.alpha = 0.85 * u; });

    // THE MARK. One pose function drives the picture, its glow copy, its sheen and its white flash together.
    const poseMark = (t: number, s: Sprite, grow = 1): void => {
      let sx = 1, sy = 1, rot = 0, dy = 0;
      if (t < A) {
        // THE SLAM: it falls from large, stretched along its fall.
        const u = easeInCubic(span(t, SL, A)), big = 2.5 - 1.5 * u;
        sx = big * (1 - 0.12 * u); sy = big * (1 + 0.2 * u); rot = -0.26 * (1 - u); dy = -b.h * 0.5 * (1 - u);
      } else {
        // IMPACT: squash, then ring out to rest. A small rotation settles with it.
        const d = t - A, q = Math.exp(-d / 62) * Math.cos(TAU * d / 150);
        sx = 1 + 0.28 * q; sy = 1 - 0.26 * q; rot = 0.09 * Math.exp(-d / 85) * Math.sin(TAU * d / 165); dy = b.h * 0.05 * q;
        const breathe = 1 + 0.028 * Math.sin(TAU * Math.max(0, d - 160) / 340) * span(d, 160, 220);
        const squeeze = 1 - 0.14 * easeInQuad(span(t, Q.squeezeAtMs, B));
        sx *= breathe * squeeze; sy *= breathe * (2 - squeeze) * squeeze;
      }
      s.position.set(mx, my + dy); s.scale.set(mk * sx * grow, mk * sy * grow); s.rotation = rot;
    };
    const markA = (t: number): number => Math.min(1, (t - SL) / 45);
    this.track(this.over, T.markWhite, true, GOLD_DEEP, SL, B, (t, s) => { poseMark(t, s, 1.14); s.alpha = 0.5 * markA(t); });
    this.track(this.over, T.mark, false, WHITE, SL, B, (t, s) => { poseMark(t, s); s.alpha = markA(t); });
    // The sheen: six baked frames of a band crossing the glyph, crossfaded (no mask, no filter).
    const S0 = A + 110, S1 = A + 330;
    T.sheen.forEach((sh, i) => {
      this.track(this.over, sh, true, WHITE, S0, S1, (t, s) => { poseMark(t, s); const u = span(t, S0, S1) * 5; s.alpha = 0.95 * Math.max(0, 1 - Math.abs(u - i)); });
    });
    // White-hot on the impact frame, and again as it gathers to break.
    this.track(this.over, T.markWhite, true, WHITE, A - 30, B, (t, s) => {
      poseMark(t, s);
      s.alpha = t < A ? 0.5 * span(t, A - 30, A) : Math.max(1 - easeOutCubic(span(t, A, A + 150)), 0.95 * easeInCubic(span(t, Q.squeezeAtMs, B)));
    });

    // THE IMPACT FRAME: a flash behind the mark and one short ring.
    const flash = (b.h * 2.4) / 128;
    this.track(this.over, T.glow, true, WHITE, A, A + 150, (t, s) => { const u = span(t, A, A + 150); s.position.set(mx, my); s.scale.set(flash * (0.7 + 0.5 * easeOutCubic(u))); s.alpha = 1 - easeOutCubic(u); });
    this.shock(A, mx, my, b.h * 0.5, b.h * 2.3, 300, GOLD, 0.9);

    // HOLD: a few sparkles twinkle round it.
    const twinkles: readonly [number, number, number][] = [[-0.62, -0.5, 70], [0.66, -0.2, 150], [-0.5, 0.34, 235], [0.56, 0.5, 300]];
    for (const [ox, oy, d] of twinkles) {
      const t0 = A + d, size = (b.h * 0.42) / 48;
      this.track(this.over, T.star, true, WHITE, t0, t0 + 230, (t, s) => { const u = span(t, t0, t0 + 230), p = Math.sin(Math.PI * u); s.position.set(mx + ox * b.h * 0.6, my + oy * b.h * 0.6); s.scale.set(size * p); s.rotation = u * 1.1; s.alpha = Math.min(1, p * 1.6); });
    }

    // ── THE BURST ──
    // One white-gold core frame, then it falls away.
    const core = (b.h * 2.6) / 128;
    this.track(this.over, T.glow, false, GOLD, B, B + 320, (t, s) => { const u = span(t, B, B + 320); s.position.set(mx, my); s.scale.set(core * 0.8 * (0.7 + 0.5 * easeOutCubic(u))); s.alpha = 0.6 * (1 - easeOutCubic(u)); });
    this.track(this.over, T.glow, true, WHITE, B, B + 160, (t, s) => { const u = span(t, B, B + 160); s.position.set(mx, my); s.scale.set(core * (0.6 + 0.6 * easeOutQuint(u))); s.alpha = u < 0.11 ? 1 : 1 - easeOutCubic(u); });
    // The mark SHATTERS: its five shards fly apart, turning, falling, each with a bright edge that dies first.
    for (const sh of T.shards) {
      const dx = sh.cx - 0.5, dy = sh.cy - 0.5, len = Math.hypot(dx, dy * 1.8) || 1;
      const ux = dx / len + (R() - 0.5) * 0.9, uy = (dy * 1.8) / len - 0.4, sp = b.h * (2.8 + R() * 1.8), spin = (R() - 0.5) * 12;
      const fly = (t: number, s: Sprite, grow: number): number => {
        const d = (t - B) / 1000, u = span(t, B, B + 460);
        s.position.set(mx + ux * sp * d * (1 - 0.35 * u), my + uy * sp * d * (1 - 0.35 * u) + 0.5 * b.h * 5.4 * d * d);
        s.scale.set(mk * grow * (1 - 0.4 * easeOutCubic(u))); s.rotation = spin * d;
        return u;
      };
      this.track(this.over, sh.tex, false, WHITE, B, B + 460, (t, s) => { const u = fly(t, s, 1); s.alpha = 1 - easeInQuad(u); });
      this.track(this.over, sh.tex, true, WHITE, B, B + 220, (t, s) => { fly(t, s, 1.03); s.alpha = 0.9 * (1 - span(t, B, B + 220)); });
    }
    // The shockwave: born thick, thinning as it grows; a softer second behind it.
    this.shock(B, mx, my, b.h * 0.5, b.h * 4.6, 460, GOLD);
    this.shock(B + 90, mx, my, b.h * 0.4, b.h * 3.0, 560, GOLD_DEEP, 0.45);
    // Fast thin streaks, thrown out and pulled down.
    for (let i = 0; i < 34; i++) {
      const a = R() * TAU, sp = b.h * (4.4 + R() * 5.0);
      this.part(this.over, T.streak, true, i % 4 === 0 ? WHITE : i % 2 ? GOLD : GOLD_PALE, { at: B, life: 300 + R() * 240, x: mx, y: my, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - b.h * 1.2, g: b.h * 9, drag: 3.4, s0: (0.8 + R() * 0.8) * k, s1: 0.2 * k, sy: 0.3, spin: 0, a: 1, tw: 0, streak: 1, fadeIn: 0 });
    }
    // Slow glittering embers that drift up and twinkle out.
    for (let i = 0; i < 26; i++) {
      const a = R() * TAU, sp = b.h * (0.6 + R() * 1.7);
      this.part(this.over, i % 2 ? T.star : T.spark, true, i % 3 ? GOLD : GOLD_PALE, { at: B + R() * 60, life: 600 + R() * 400, x: mx + Math.cos(a) * b.h * 0.14, y: my + Math.sin(a) * b.h * 0.14, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, g: -b.h * 1.1, drag: 2.6, s0: (i % 2 ? 0.5 : 0.62) * k * (0.7 + R() * 0.7), s1: 0.06 * k, sy: 1, spin: (R() - 0.5) * 3, a: 1, tw: 14 + R() * 12, streak: 0, fadeIn: 0 });
    }
    // A low puff of dust that spreads sideways along the board and fades.
    this.dust(12, B + 40, b.cx, gy, b, 1);
    if (END > this.end) this.end = END;
  }

  // ─────────────────────────────────────────────── EVOLVE ───────────────────────────────────────────────
  buildEvolve(b: QuestBox, tribe: number): void {
    const T = this.tex, R = this.rnd, A = EVOLVE_AT, k = b.w / 128, P = this.pose;
    const cx = b.cx, cy = b.cy, gy = b.cy + b.h * 0.5, L = b.h * 0.24;
    const cardY = (t: number): number => cy + evolvePose(t, b.h, P).y;
    const END = QUEST_FX.evolveSceneMs;
    const warm = mixColor(GOLD, tribe, 0.3);

    // ── UNDER THE CARD ──
    // The shadow the card leaves on the board: it shrinks and softens as the card rises, and snaps back as it lands.
    this.track(this.under, T.puff, false, 0x1c0e04, A.squash, A.end, (t, s) => {
      const lift = clamp01(-evolvePose(t, b.h, P).y / L), fade = 1 - span(t, A.land + 60, A.end);
      s.position.set(cx, gy + b.h * 0.04); s.scale.set((b.w * (1.36 - 0.42 * lift)) / 96, (b.h * (0.4 - 0.14 * lift)) / 96);
      s.alpha = (0.8 - 0.34 * lift) * span(t, A.squash, A.lift) * fade;
    });
    // Light leaking out from behind the card: it builds through the charge, flares at the seam, lingers and fades.
    const glowA = (t: number): number => (t < A.squash ? 0.85 * easeInQuad(t / A.squash) * (0.86 + 0.14 * Math.sin(t / 22)) : t < A.reveal ? 0.85 + 0.15 * span(t, A.flipOut, A.swap) : 0.9 * (1 - easeOutCubic(span(t, A.reveal, A.land + 320))));
    const glowS = (t: number): number => (b.h * (2.2 + 1.3 * easeOutCubic(span(t, 0, A.squash)) + 0.5 * easeOutCubic(span(t, A.swap, A.reveal + 200)))) / 128;
    this.track(this.under, T.glow, false, 0xff8a00, 0, A.land + 320, (t, s) => { s.position.set(cx, cardY(t)); s.scale.set(glowS(t)); s.alpha = 0.7 * glowA(t); });
    this.track(this.under, T.glow, true, warm, 0, A.land + 320, (t, s) => { s.position.set(cx, cardY(t)); s.scale.set(glowS(t) * 0.8); s.alpha = 0.8 * glowA(t); });
    const rayS = (t: number): number => (b.h * (2.8 + 1.4 * easeOutCubic(span(t, 0, A.squash)) + 1.4 * easeOutBack(span(t, A.reveal, A.reveal + 200), 1.6))) / 256;
    const rayA = (t: number): number => (t < A.reveal ? 0.8 * easeInQuad(span(t, 0, A.squash)) : 1 - easeOutCubic(span(t, A.reveal + 60, A.reveal + 460)));
    this.track(this.under, T.rays, false, GOLD_DEEP, 0, A.reveal + 460, (t, s) => { s.position.set(cx, cardY(t)); s.scale.set(rayS(t)); s.rotation = t * 0.0013; s.alpha = 0.55 * rayA(t); });
    this.track(this.under, T.rays, true, warm, 0, A.reveal + 460, (t, s) => { s.position.set(cx, cardY(t)); s.scale.set(rayS(t) * 0.84); s.rotation = -t * 0.0019 + 0.7; s.alpha = 0.7 * rayA(t); });
    // A pool of light on the board under it.
    this.track(this.under, T.glow, true, GOLD, 0, A.land + 260, (t, s) => { s.position.set(cx, gy); s.scale.set((b.w * 2.6) / 128, (b.h * 0.6) / 128); s.alpha = 0.7 * (t < A.land ? easeInQuad(span(t, 0, A.squash)) * (1 - 0.5 * span(t, A.lift, A.flipOut)) : 1 - span(t, A.land, A.land + 260)); });

    // ── CHARGE: the rim of the card heats up, and light is drawn in toward it ──
    const heat = (t: number): number => (t < A.squash ? easeInQuad(t / A.squash) * (0.8 + 0.2 * Math.sin(t / 20)) : 1 - span(t, A.flipOut, A.edge));
    const heatPose = (t: number, s: Sprite): void => { const p = evolvePose(t, b.h, P); s.position.set(cx + p.x, cy + p.y); s.scale.set((b.w * 1.3 * p.sx) / 192, (b.h * 1.3 * p.sy) / 192); };
    this.track(this.over, T.rim, false, 0xff8a00, 0, A.edge, (t, s) => { heatPose(t, s); s.alpha = 0.5 * heat(t); });
    this.track(this.over, T.rim, true, GOLD_PALE, 0, A.edge, (t, s) => { heatPose(t, s); s.alpha = 0.85 * heat(t); });
    for (let i = 0; i < 16; i++) {
      const a = R() * TAU, r0 = b.h * (1.0 + R() * 0.7), d0 = R() * (A.squash - 200), d1 = d0 + 190 + R() * 50, size = (0.5 + R() * 0.5) * k;
      this.track(this.over, i % 2 ? T.spark : T.star, true, i % 3 ? GOLD_PALE : mixColor(tribe, WHITE, 0.4), d0, d1, (t, s) => {
        const u = easeInCubic(span(t, d0, d1)), r = r0 * (1 - u) + b.w * 0.34;
        s.position.set(cx + Math.cos(a + u * 0.7) * r, cy + Math.sin(a + u * 0.7) * r * 0.92);
        s.scale.set(size * (0.6 + 0.6 * u)); s.alpha = Math.min(1, u * 5) * (1 - span(u, 0.9, 1));
      });
    }
    for (let i = 0; i < 30; i++) {
      const a = R() * TAU, r0 = b.h * (1.2 + R() * 0.8), d0 = R() * (A.squash - 230), d1 = d0 + 210 + R() * 60, len = (0.5 + R() * 0.6) * k;
      this.track(this.over, T.streak, true, i % 2 ? GOLD : mixColor(tribe, WHITE, 0.3), d0, d1, (t, s) => {
        const u = easeInCubic(span(t, d0, d1)), r = r0 * (1 - u) + b.w * 0.3;
        s.position.set(cx + Math.cos(a) * r, cy + Math.sin(a) * r * 0.92); s.rotation = a + Math.PI;
        s.scale.set(len * (0.5 + 1.8 * u), 0.46 * k); s.alpha = Math.min(1, 0.3 + u * 4) * (1 - span(u, 0.88, 1));
      });
    }

    // ── LIFT-OFF: a ring of dust kicks out along the board ──
    this.dust(14, A.lift, cx, gy, b, 1.1);

    // ── FLIP: speed lines trail the turning edge ──
    for (let i = 0; i < 9; i++) {
      const oy = (i / 8 - 0.5) * b.h * 1.1, t0 = A.flipOut + 10 + R() * 90, len = (b.w * (0.6 + R() * 0.6)) / 64;
      this.track(this.over, T.streak, true, i % 2 ? GOLD_PALE : WHITE, t0, t0 + 150, (t, s) => {
        const u = span(t, t0, t0 + 150);
        s.position.set(cx + b.w * (0.6 - 1.1 * easeOutCubic(u)), cy - L + oy); s.rotation = Math.PI;
        s.scale.set(len * (0.4 + Math.sin(Math.PI * u)), 0.24 * k); s.alpha = 0.85 * Math.sin(Math.PI * u);
      });
    }

    // ── THE SEAM: at the edge-on instant a vertical line of light flares. The card becomes its new form under it. ──
    const seam = (thick: number, tint: number, add: boolean, alpha: number): void => {
      this.track(this.over, T.beam, add, tint, A.edge - 40, A.reveal + 120, (t, s) => {
        const up = easeOutQuint(span(t, A.edge - 40, A.swap)), out = easeOutCubic(span(t, A.swap, A.reveal + 120));
        s.position.set(cx, cy - L); s.rotation = Math.PI / 2;
        s.scale.set((b.h * (0.5 + 1.35 * up)) / 64, (b.w * thick * (1 - 0.8 * out) * (0.4 + 0.6 * up)) / 64);
        s.alpha = alpha * (t < A.swap ? up : 1 - out);
      });
    };
    seam(0.62, 0xff8a00, false, 0.7); seam(0.38, GOLD, true, 1); seam(0.14, WHITE, true, 1);
    const seamFlash = (b.h * 1.5) / 128;
    this.track(this.over, T.glow, true, WHITE, A.swap - 20, A.swap + 170, (t, s) => { const u = span(t, A.swap - 20, A.swap + 170); s.position.set(cx, cy - L); s.scale.set(seamFlash * (0.5 + 0.5 * easeOutQuint(u)), seamFlash * (0.9 + 0.5 * easeOutQuint(u))); s.alpha = u < 0.12 ? 1 : 0.95 * (1 - easeOutCubic(u)); });

    // ── REVEAL: the new face comes round ──
    const V = A.reveal, ly = cy - L;
    this.track(this.over, T.glow, true, WHITE, V, V + 90, (t, s) => { const u = span(t, V, V + 90); s.position.set(cx, ly); s.scale.set(((b.h * 1.7) / 128) * (0.6 + 0.6 * easeOutQuint(u))); s.alpha = 0.55 * (1 - easeOutCubic(u)); });
    // One thick fast shockwave (it thins as it grows), then a softer, slower second in the tribe colour.
    this.shock(V, cx, ly, b.h * 1.2, b.h * 5.6, 440, GOLD, 1, 0);
    this.shock(V + 110, cx, ly, b.h * 1.0, b.h * 3.8, 640, mixColor(tribe, GOLD, 0.6), 0.5, 0);
    // A strong radial burst: gold streaks plus the tribe colour.
    for (let i = 0; i < 66; i++) {
      const a = (i / 66) * TAU + R() * 0.2, sp = b.h * (5.4 + R() * 5.6), own = i % 3 === 0;
      this.part(this.over, T.streak, true, own ? mixColor(tribe, WHITE, 0.2) : i % 4 === 1 ? WHITE : GOLD, { at: V + R() * 30, life: 320 + R() * 280, x: cx + Math.cos(a) * b.w * 0.56, y: ly + Math.sin(a) * b.h * 0.6, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, g: b.h * 6, drag: 3.6, s0: (0.8 + R() * 0.9) * k, s1: 0.2 * k, sy: 0.3, spin: 0, a: 1, tw: 0, streak: 1, fadeIn: 0 });
    }
    for (let i = 0; i < 24; i++) {
      const a = R() * TAU, sp = b.h * (0.7 + R() * 1.8);
      this.part(this.over, i % 2 ? T.star : T.spark, true, i % 3 === 0 ? mixColor(tribe, WHITE, 0.3) : GOLD_PALE, { at: V + 40 + R() * 90, life: 640 + R() * 440, x: cx + Math.cos(a) * b.w * 0.56, y: ly + Math.sin(a) * b.h * 0.6, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, g: -b.h * 1.0, drag: 2.4, s0: (i % 2 ? 0.52 : 0.64) * k * (0.7 + R() * 0.7), s1: 0.06 * k, sy: 1, spin: (R() - 0.5) * 3, a: 1, tw: 13 + R() * 12, streak: 0, fadeIn: 0 });
    }
    // A sheen sweeps across the new face.
    const SH0 = A.flipIn + 120, SH1 = SH0 + 260;
    this.track(this.over, T.beam, true, WHITE, SH0, SH1, (t, s) => {
      const u = easeInOutSine(span(t, SH0, SH1));
      s.position.set(cx + b.w * (-0.6 + 1.2 * u), cardY(t)); s.rotation = Math.PI / 2 + 0.34;
      s.scale.set((b.h * 1.15) / 64, (b.w * 0.32) / 64); s.alpha = 0.6 * Math.sin(Math.PI * span(t, SH0, SH1));
    });
    // The rim of the new card holds the light, then lets it go.
    const rimA = (t: number): number => (t < V ? 0 : t < A.land ? 0.9 - 0.3 * span(t, V, A.land) : 0.75 * (1 - easeOutCubic(span(t, A.land, A.land + 420))));
    const rimPose = (t: number, s: Sprite): void => { const p = evolvePose(t, b.h, P); s.position.set(cx, cy + p.y); s.scale.set((b.w * 1.3 * p.sx) / 192, (b.h * 1.3 * p.sy) / 192); };
    this.track(this.over, T.rim, false, GOLD_DEEP, V, A.land + 420, (t, s) => { rimPose(t, s); s.alpha = 0.25 * rimA(t); });
    this.track(this.over, T.rim, true, GOLD, V, A.land + 420, (t, s) => { rimPose(t, s); s.alpha = 0.6 * rimA(t); });

    // ── LANDING ──
    const D = A.land;
    this.track(this.over, T.glow, true, GOLD_PALE, D, D + 150, (t, s) => { const u = span(t, D, D + 150); s.position.set(cx, gy); s.scale.set((b.w * (1.4 + 1.8 * easeOutQuint(u))) / 128, (b.h * 0.28) / 128); s.alpha = 0.8 * (1 - easeOutCubic(u)); });
    this.dust(18, D, cx, gy, b, 1.35);
    for (let i = 0; i < 8; i++) {
      const dir = i % 2 ? 1 : -1;
      this.part(this.over, T.spark, false, mixColor(STONE, 0x5c4a38, R()), { at: D + R() * 20, life: 340 + R() * 180, x: cx + dir * b.w * (0.3 + 0.2 * R()), y: gy, vx: dir * b.w * (1.4 + R() * 2.4), vy: -b.h * (1.8 + R() * 1.8), g: b.h * 11, drag: 1.2, s0: (0.3 + R() * 0.2) * k, s1: 0.16 * k, sy: 1, spin: 0, a: 1, tw: 0, streak: 0, fadeIn: 0 });
    }
    if (END > this.end) this.end = END;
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
      const u = age / p.life, size = p.s0 + (p.s1 - p.s0) * easeOutCubic(u);
      let a = p.a * (p.fadeIn > 0 && u < p.fadeIn ? u / p.fadeIn : 1) * (1 - u * u * u);
      if (p.tw > 0) a *= 0.55 + 0.45 * Math.sin(age * 0.001 * p.tw * TAU + p.s0 * 50);
      p.s.position.set(p.x, p.y); p.s.alpha = a;
      if (p.streak) { const sp = Math.hypot(p.vx, p.vy); p.s.rotation = Math.atan2(p.vy, p.vx); p.s.scale.set(size * Math.min(2.6, 0.5 + sp / 620), size * p.sy); }
      else { p.s.rotation += p.spin * dt; p.s.scale.set(size, size * p.sy); }
    }
    return t < this.end;
  }

  /** Fire every cue that has not fired (a cancelled play still delivers its swap). */
  flushCues(only?: (at: number) => boolean): void {
    for (const c of this.cues) if (!c.done && (!only || only(c.at))) { c.done = true; c.fn(); }
  }

  destroy(): void {
    this.over.destroy({ children: true });
    this.under.destroy({ children: true });
    this.tracks.length = 0; this.parts.length = 0; this.cues.length = 0;
  }
}
