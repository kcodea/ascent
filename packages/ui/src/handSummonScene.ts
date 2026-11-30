/**
 * THE SUMMON-FROM-HAND SCENE: everything the effect draws in Pixi, as a plain scene graph with no renderer, so it
 * runs (and is tested) headless. `handSummonFx.ts` mounts `over` on the board FX canvas and `under` on the canvas
 * beneath the cards, and feeds `update(dt)` from the FX clock.
 *
 * ONE READ: this card in my hand put a minion THERE (owner 2026-11-30; round 4 after a critic's 3/10, "a stray spark
 * followed by a fade-in"). So what travels is the CARD:
 *  - the hand card fires: a bright rim flashes round its edge for a few frames at the top of its pose;
 *  - a card-shaped light peels off its edge (the edge that faces the board) and flies to the slot, tethered to the hand
 *    card by a thick ribbon of light the whole way, shrinking and morphing from the card's shape into the token's oval;
 *  - it lands as a token-sized bloom held for two frames while the minion cuts in underneath at full strength;
 *  - then the aftermath, outside the token's outline where it can be seen: a ground ring past its feet, sparks thrown
 *    up and out, pale dust kicked out at its feet.
 *
 * Built the way the game's best effects are (the Arcana and Frost hero attacks): soft painted textures, tinted; a
 * normal-blend body under an additive glow; eased motion; particle births staggered and their life, speed and size
 * varied; nothing allocated per frame.
 *
 * RULES THIS FILE KEEPS:
 *  - NOTHING LINGERS OVER CARD ART. Over the cards: the rim flash (the hand card's EDGE only), the impact bloom (gone
 *    within five frames) and sparks born outside the token's outline. The travelling card, its ribbon and everything
 *    that lasts (the ring, the dust, the glow round the token) are drawn UNDER the cards.
 *  - NOTHING DARK: the dust is paler than the board and it moves.
 *
 * POOLED. A scene is built ONCE (at boot) and reused: `play()` aims it and rewinds it. No sprite is created per play.
 * All motion is a pure function of the scene clock; scatter is seeded. `update` returns whether anything still draws.
 */
import { Container, Sprite, type Texture } from 'pixi.js';
import { clamp01, easeOutCubic, seededRng } from './heroAttack/easing';
import { HAND_SUMMON_LAND_TAIL_MS, HAND_SUMMON_MAX_DUST, HAND_SUMMON_MAX_SPARKS } from './handSummonConfig';
import { COMET_H, COMET_HEAD, COMET_L, PLATE_FILL, PLATE_H, PLATE_W, WAVE_D, WAVE_R, type HandSummonTextures } from './handSummonTextures';

export const HOT = 0xfff7df, CREAM = 0xfff0cc, GOLD = 0xffc64a, PALE = 0xffe2a0, AMBER = 0xff9a1f, DUST = 0xfbf1dc;

const span = (t: number, a: number, b: number): number => clamp01((t - a) / (b - a));
const smooth = (a: number, b: number, t: number): number => { const x = span(t, a, b); return x * x * (3 - 2 * x); };
/** A card's width over its height. */
const CARD_ASPECT = 0.73;

/** One play's geometry and timing. Screen px and 1x ms. */
export interface HandSummonShot {
  /** The hand card's centre at rest and its visible size. */
  from: { x: number; y: number }; fromW: number; fromH: number;
  /** The board slot's centre, and the token's size there. */
  to: { x: number; y: number }; w: number; h: number;
  /** +1 = the hand is below its board (yours), -1 = above it (the foe's). The hand card rises toward the board. */
  lift: 1 | -1;
  /** How far the hand card rises (px) and how much it swells (×) at the top of its pose, and when that is (ms). */
  liftPx: number; fireScale: number; fireAt: number;
  departAt: number; landAt: number;
  /** The path's sideways bow, the carrier's size (×), and the landing's strengths. */
  arc: number; carrierSize: number; rimFlash: number; landGlow: number; landWave: number; sparks: number; dust: number;
  /** Reduced motion: the rim flash and the glow under the token only. No travel, no particles. */
  quiet?: boolean;
}

/** Pure: the point on the hand card's edge that faces the board, at the top of its pose. The light launches here. */
export function launchPoint(shot: Pick<HandSummonShot, 'from' | 'fromH' | 'lift' | 'liftPx' | 'fireScale'>, out: { x: number; y: number } = { x: 0, y: 0 }): { x: number; y: number } {
  out.x = shot.from.x; out.y = shot.from.y - shot.lift * ((shot.fromH * shot.fireScale) / 2 + shot.liftPx);
  return out;
}

/**
 * Pure: where the travelling card's centre is at path progress `u` (0..1). A cubic: it leaves the launch edge, slides
 * across low to under the slot, and rises STRAIGHT into the slot (or drops, for the foe),
 * so it never crosses the neighbouring cards in that row (round 4: a straight rise from a hand card that sits under a
 * neighbour crossed that neighbour's stats). `arc` bows it sideways.
 */
export function streakPoint(shot: Pick<HandSummonShot, 'from' | 'fromH' | 'to' | 'h' | 'arc' | 'lift' | 'liftPx' | 'fireScale'>, u: number, out: { x: number; y: number } = { x: 0, y: 0 }): { x: number; y: number } {
  const ax = shot.from.x, ay = shot.from.y - shot.lift * ((shot.fromH * shot.fireScale) / 2 + shot.liftPx);
  const bx = shot.to.x, by = shot.to.y;
  const gap = Math.abs(by - ay);
  const bow = shot.arc * gap;
  // It slides across to under the slot first, low (the hand sits right under the row: there is no room to pass beside
  // a neighbour higher up), then rises straight in as the slot opens.
  const p1x = bx + bow, p1y = ay - shot.lift * gap * 0.06;
  const p2x = bx + bow, p2y = by + shot.lift * gap * 0.45;
  const m = 1 - u, m2 = m * m, u2 = u * u;
  out.x = m2 * m * ax + 3 * m2 * u * p1x + 3 * m * u2 * p2x + u2 * u * bx;
  out.y = m2 * m * ay + 3 * m2 * u * p1y + 3 * m * u2 * p2y + u2 * u * by;
  return out;
}
/** Pure: the carrier's progress along its path at `t`. It is already moving as it leaves (the peel carried it out of
 *  the edge), so it starts at a gentle speed rather than from a dead stop, and eases into the slot. */
export function streakProgress(t: number, departAt: number, landAt: number): number {
  const u = span(t, departAt, landAt);
  return 0.18 * u + 0.82 * (u * u * (3 - 2 * u));
}
/** How long the impact bloom holds at full strength, and when it is gone (ms after the landing). */
export const BLOOM_HOLD_MS = 34, BLOOM_END_MS = 84;
/** How long the card takes to peel off the hand card's edge before it flies (ms). */
const PEEL_MS = 60;

interface Spark { s: Sprite; delay: number; life: number; ang: number; speed: number; size: number; drag: number }
interface Puff { s: Sprite; delay: number; life: number; side: number; reach: number; rise: number; s0: number; s1: number; spin: number; off: number }

export class HandSummonScene {
  /** Above the cards: the rim flash, the impact bloom, the sparks. */
  readonly over = new Container();
  /** Beneath the cards: the travelling card and its ribbon, the glow round the landed token, the ground ring, the dust. */
  readonly under = new Container();
  private t = 0;
  private end = 0;
  private shot: HandSummonShot | null = null;
  private readonly p = { x: 0, y: 0 };
  private readonly q = { x: 0, y: 0 };
  private readonly e = { x: 0, y: 0 };

  private readonly rim: Sprite;
  private readonly tether: Sprite;
  private readonly cardGlow: Sprite; private readonly cardBody: Sprite;
  private readonly ovalGlow: Sprite; private readonly ovalBody: Sprite;
  private readonly bloom: Sprite;
  private readonly halo: Sprite;
  private readonly ringBody: Sprite; private readonly ringGlow: Sprite;
  private readonly sparks: Spark[] = [];
  private readonly puffs: Puff[] = [];

  constructor(tex: HandSummonTextures, seed = 1) {
    const R = seededRng(seed);
    const mk = (layer: Container, t: Texture, add: boolean, tint: number): Sprite => {
      const s = new Sprite(t);
      s.anchor.set(0.5); s.blendMode = add ? 'add' : 'normal'; s.tint = tint; s.visible = false;
      layer.addChild(s);
      return s;
    };
    // UNDER, back to front.
    this.halo = mk(this.under, tex.glow, true, GOLD);
    this.ringBody = mk(this.under, tex.wave, false, CREAM);
    this.ringGlow = mk(this.under, tex.wave, true, GOLD);
    for (let i = 0; i < HAND_SUMMON_MAX_DUST; i++) {
      this.puffs.push({
        s: mk(this.under, tex.puff[i % tex.puff.length]!, false, DUST), delay: R() * 40, life: 360 + R() * 160, side: i % 2 === 0 ? 1 : -1,
        reach: 0.3 + R() * 0.35, rise: 0.06 + R() * 0.12, s0: 0.26 + R() * 0.1, s1: 0.5 + R() * 0.2, spin: (R() - 0.5) * 1.2, off: R(),
      });
    }
    // THE TRAVELLING CARD IS UNDER THE CARDS too (round 4b): the hand sits right under the board row, so a light over
    // the cards crossed the neighbours' stat medallions on its way. Under them it peels out from BEHIND the hand card's
    // top edge, passes behind any card in its way, and shows on the board between them, in the slot opening for it.
    this.tether = mk(this.under, tex.comet, true, GOLD);
    this.tether.anchor.set(COMET_HEAD, 0.5);
    this.cardBody = mk(this.under, tex.card, false, CREAM);
    this.cardGlow = mk(this.under, tex.card, true, PALE);
    this.ovalBody = mk(this.under, tex.oval, false, CREAM);
    this.ovalGlow = mk(this.under, tex.oval, true, PALE);
    // OVER, back to front.
    this.rim = mk(this.over, tex.rim, true, HOT);
    this.bloom = mk(this.over, tex.oval, true, HOT);
    for (let i = 0; i < HAND_SUMMON_MAX_SPARKS; i++) {
      // Thrown up and out, born on the token's outline: none starts over its art, none flies down through its stats.
      const ang = -Math.PI / 2 + ((i / (HAND_SUMMON_MAX_SPARKS - 1)) * 2 - 1) * 1.05 + (R() - 0.5) * 0.18;
      const s = mk(this.over, tex.spark, true, i % 3 === 0 ? HOT : i % 3 === 1 ? GOLD : AMBER);
      s.anchor.set(0.9, 0.5);
      this.sparks.push({ s, delay: R() * 40, life: 240 + R() * 160, ang, speed: 1.8 + R() * 1.6, size: 0.6 + R() * 0.5, drag: 4 + R() * 2 });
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
    for (const c of this.over.children) c.visible = false;
    for (const c of this.under.children) c.visible = false;
  }

  /** Aim the scene and rewind it. */
  play(shot: HandSummonShot): void {
    this.reset();
    this.shot = shot;
    this.end = shot.landAt + HAND_SUMMON_LAND_TAIL_MS;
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

  /** Size a plate sprite so its SHAPE (not its glow margin) is `w` x `h`. */
  private static plate(s: Sprite, x: number, y: number, w: number, h: number, alpha: number): void {
    s.visible = alpha > 0.004;
    if (!s.visible) return;
    s.position.set(x, y);
    s.scale.set(w / (PLATE_W * PLATE_FILL), h / (PLATE_H * PLATE_FILL));
    s.alpha = alpha;
  }

  private draw(): void {
    const sh = this.shot!, t = this.t, W = sh.w, H = sh.h, L = sh.landAt, D = sh.departAt;
    const quiet = !!sh.quiet;
    const since = t - L;

    // ── THE HAND CARD FIRES: a bright rim round its edge at the top of its pose, held for about two frames. ──
    {
      const a = sh.rimFlash * (since < 0 ? smooth(sh.fireAt - 40, sh.fireAt - 8, t) * (1 - smooth(sh.fireAt + 34, sh.fireAt + 90, t)) : 0);
      const cy = sh.from.y - sh.lift * sh.liftPx;
      HandSummonScene.plate(this.rim, sh.from.x, cy, sh.fromW * sh.fireScale * 1.02, sh.fromH * sh.fireScale * 1.02, a);
    }

    // ── THE CARD TRAVELS: peels off the launch edge, flies tethered, shrinks and morphs into the token's oval. ──
    const e = launchPoint(sh, this.e); // no allocation per frame
    const flying = !quiet && t >= D - PEEL_MS && since < 0;
    // It leaves as a smaller copy of the CARD (card proportions, not the hand card's visible crop) and arrives the
    // token's size: it stays small for most of the flight and grows in the last stretch, as the slot opens, so it
    // never sits over the neighbouring cards (round 4 frames 40-44).
    // Never smaller than about half a token, so it reads as a card even off the foe's small face-down card.
    const cw0 = Math.max(Math.min(sh.fromW, W) * 0.62, W * 0.45) * sh.carrierSize, ch0 = cw0 / CARD_ASPECT;
    const cw1 = W * 0.9 * sh.carrierSize, ch1 = H * 0.9 * sh.carrierSize;
    let cx = e.x, cy = e.y, cw = cw0, ch = ch0, oval = 0;
    if (flying) {
      if (t < D) {
        // The peel: it grows out of the edge, its far side leading, the near side still on the card.
        const g = easeOutCubic(span(t, D - PEEL_MS, D));
        ch = ch0 * g;
        cy = e.y - sh.lift * (ch / 2);
      } else {
        const u = streakProgress(t, D, L);
        const p = streakPoint(sh, u, this.p);
        // The path is from the launch edge; the card's centre starts half a card past it and joins the path smoothly.
        const k = 1 - smooth(0, 0.35, u);
        cx = p.x; cy = p.y - sh.lift * (ch0 / 2) * k;
        const m = smooth(0.7, 1, u);
        cw = cw0 + (cw1 - cw0) * m; ch = ch0 + (ch1 - ch0) * m;
        oval = smooth(0.3, 0.85, u);
      }
    }
    const fa = flying ? 1 : 0;
    HandSummonScene.plate(this.cardBody, cx, cy, cw, ch, fa * 0.4 * (1 - oval));
    HandSummonScene.plate(this.cardGlow, cx, cy, cw * 1.06, ch * 1.06, fa * 0.8 * (1 - oval));
    HandSummonScene.plate(this.ovalBody, cx, cy, cw, ch, fa * 0.4 * oval);
    HandSummonScene.plate(this.ovalGlow, cx, cy, cw * 1.06, ch * 1.06, fa * 0.8 * oval);
    // The ribbon: a thick trail of light behind the card, along its own path (never a straight chord across the board,
    // which crossed the neighbouring cards on the foe side). It reaches back to the hand card while the card is close,
    // trails about a card and a half once it is out, and snaps off at the impact.
    {
      const on = flying && t >= D - PEEL_MS / 2;
      this.tether.visible = on;
      if (on) {
        const u = t < D ? 0 : streakProgress(t, D, L);
        const back = t < D ? e : streakPoint(sh, Math.max(0, u - 0.12), this.q);
        let dx = cx - back.x, dy = cy - back.y;
        const d = Math.hypot(dx, dy) || 1;
        if (t < D) { dx = 0; dy = -sh.lift; }
        const len = Math.min(Math.hypot(cx - e.x, cy - e.y), ch * 1.6);
        this.tether.position.set(cx, cy);
        this.tether.rotation = Math.atan2(dy / d, dx / d);
        this.tether.scale.set(Math.max(1, len) / (COMET_L * COMET_HEAD), (cw * 0.42) / COMET_H);
        this.tether.alpha = 0.85 * smooth(D - PEEL_MS / 2, D, t);
      }
    }

    // ── THE IMPACT: a token-sized bloom, full strength for two frames, spreading a little as it goes. ──
    {
      const on = !quiet && sh.landGlow > 0 && since >= 0 && since < BLOOM_END_MS;
      if (on) {
        const a = since < BLOOM_HOLD_MS ? 1 : 1 - easeOutCubic(span(since, BLOOM_HOLD_MS, BLOOM_END_MS));
        const s = 1 + 0.28 * easeOutCubic(span(since, 0, BLOOM_END_MS));
        HandSummonScene.plate(this.bloom, sh.to.x, sh.to.y, W * s, H * s, sh.landGlow * a);
      } else this.bloom.visible = false;
    }
    // Light round the landed token, under it: what shows is the rim of light past its outline.
    {
      const on = sh.landGlow > 0 && since >= 0 && since < 320;
      this.halo.visible = on;
      if (on) {
        const a = (1 - easeOutCubic(span(since, 0, 320))) * sh.landGlow;
        this.halo.position.set(sh.to.x, sh.to.y); this.halo.scale.set((W * 2.1) / 128, (H * 1.7) / 128); this.halo.alpha = 0.75 * a;
      }
    }
    // The ground ring: lies flat at the token's feet and spreads well past its edge.
    {
      const on = !quiet && sh.landWave > 0 && since >= 0 && since < 340;
      this.ringBody.visible = on; this.ringGlow.visible = on;
      if (on) {
        const u = span(since, 0, 340), g = easeOutCubic(u);
        const d = (W * (0.9 + 1.3 * g)) / (WAVE_D * WAVE_R);
        const fy = sh.to.y + H * 0.38, a = Math.pow(1 - u, 1.4) * Math.min(1, since / 20) * sh.landWave;
        this.ringBody.position.set(sh.to.x, fy); this.ringBody.scale.set(d, d * 0.34); this.ringBody.alpha = 0.8 * a;
        this.ringGlow.position.set(sh.to.x, fy); this.ringGlow.scale.set(d * 1.01, d * 0.34); this.ringGlow.alpha = 0.9 * a;
      }
    }
    // Sparks: born on the token's outline, thrown up and out, slowing and falling a little.
    for (let i = 0; i < this.sparks.length; i++) {
      const sp = this.sparks[i]!;
      const age = since - sp.delay;
      const on = !quiet && i < sh.sparks && age >= 0 && age < sp.life;
      sp.s.visible = on;
      if (!on) continue;
      const sec = age / 1000, a = age / sp.life;
      const reach = (W * sp.speed * (1 - Math.exp(-sp.drag * sec))) / sp.drag;
      const vx = Math.cos(sp.ang), vy = Math.sin(sp.ang);
      const ox = sh.to.x + vx * W * 0.56, oy = sh.to.y + vy * H * 0.54;
      const slow = Math.exp(-sp.drag * sec);
      sp.s.position.set(ox + vx * reach, oy + vy * reach + 0.5 * W * 1.6 * sec * sec);
      sp.s.rotation = Math.atan2(vy * slow + 1.6 * sec, vx * slow);
      sp.s.scale.set((W * 0.3 * sp.size * (0.35 + 0.65 * slow)) / 64, (W * 0.07 * sp.size) / 12);
      sp.s.alpha = (1 - a) * (1 - a * a);
    }
    // Dust: pale puffs kicked out sideways at the token's feet, growing and thinning.
    for (let i = 0; i < this.puffs.length; i++) {
      const pf = this.puffs[i]!;
      const age = since - pf.delay;
      const on = !quiet && i < sh.dust && age >= 0 && age < pf.life;
      pf.s.visible = on;
      if (!on) continue;
      const a = age / pf.life, g = easeOutCubic(a);
      pf.s.position.set(sh.to.x + pf.side * W * (0.36 + pf.off * 0.12 + pf.reach * g), sh.to.y + H * 0.44 - pf.rise * W * g);
      const sc = (W * (pf.s0 + (pf.s1 - pf.s0) * g)) / 128;
      pf.s.scale.set(sc, sc * 0.6);
      pf.s.rotation = pf.spin * a;
      pf.s.alpha = 0.85 * Math.min(1, a / 0.1) * (1 - a) * (1 - a);
    }
  }

  destroy(): void {
    this.over.destroy({ children: true });
    this.under.destroy({ children: true });
  }
}
