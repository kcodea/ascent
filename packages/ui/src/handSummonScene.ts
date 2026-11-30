/**
 * THE SUMMON-FROM-HAND SCENE: everything the effect draws in Pixi, as a plain scene graph with no renderer, so it
 * runs (and is tested) headless. `handSummonFx.ts` mounts `over` on the board FX canvas and `under` on the canvas
 * beneath the cards, and feeds `update(dt)` from the FX clock.
 *
 * ONE READ: this card in the hand just put a minion there. A soft light gathers behind the hand card, one tight
 * streak of light leaves it and travels a shallow arc to the board slot, and the minion lands with a little weight:
 * light behind the card, a low ground wave, a few sparks and some pale dust. That is all of it.
 *
 * Built the way the game's best effects are (the Arcana and Frost hero attacks): soft painted textures, tinted; a
 * normal-blend body under an additive glow; eased motion; particle births staggered and their life, speed and size
 * varied; nothing allocated per frame.
 *
 * RULES THIS FILE KEEPS:
 *  - NOTHING TINTS THE BOARD OR COVERS CARD ART. Everything at the landing (the light, the wave, the sparks, the
 *    dust) is drawn UNDER the cards. Over a card there is only the streak passing and a flash of a few frames.
 *  - THE STAT MEDALLIONS ARE NEVER COVERED by anything that lasts.
 *  - NOTHING DARK: the dust is paler than the board and it moves.
 *
 * POOLED. A scene is built ONCE (at boot) and reused: `play()` aims it and rewinds it. No sprite is created per play.
 * All motion is a pure function of the scene clock; scatter is seeded. `update` returns whether anything still draws.
 */
import { Container, Sprite, type Texture } from 'pixi.js';
import { clamp01, easeInOutSine, easeOutCubic, easeOutQuint, seededRng } from './heroAttack/easing';
import { HAND_SUMMON_LAND_TAIL_MS, HAND_SUMMON_MAX_DUST, HAND_SUMMON_MAX_SPARKS } from './handSummonConfig';
import { COMET_H, COMET_HEAD, COMET_L, WAVE_D, WAVE_R, type HandSummonTextures } from './handSummonTextures';

export const HOT = 0xfff7df, CREAM = 0xfff0cc, GOLD = 0xffc64a, AMBER = 0xff9a1f, DUST = 0xf6e7cb;

const span = (t: number, a: number, b: number): number => clamp01((t - a) / (b - a));

/** One play's geometry and timing. Screen px and 1x ms. */
export interface HandSummonShot {
  /** The hand card's centre and height. */
  from: { x: number; y: number }; fromH: number;
  /** The board slot's centre, and the card's size there. */
  to: { x: number; y: number }; w: number; h: number;
  /** +1 = the hand is below its board (yours), -1 = above it (the foe's). The hand card lifts toward the board. */
  lift: 1 | -1;
  /** How far the hand card lifts (px), so the light leaves from where the card is. */
  liftPx: number;
  departAt: number; landAt: number;
  /** The path's sideways bow (share of the distance), the streak's size (×), and the landing's strengths. */
  arc: number; streakSize: number; landGlow: number; landWave: number; sparks: number; dust: number;
  /** Reduced motion: the light behind the hand card and behind the landing only. No travel, no particles. */
  quiet?: boolean;
}

/**
 * Pure: where the light is at path progress `u` (0..1): a quadratic arc that leaves the hand card toward the board and
 * ARRIVES STRAIGHT DOWN (or up) INTO THE SLOT, so it never crosses the neighbouring cards in that row (round 1 capture,
 * 2026-11-30: a bowed straight line clipped the next card's art on the enemy side). `arc` adds a sideways bow.
 */
export function streakPoint(shot: Pick<HandSummonShot, 'from' | 'to' | 'arc' | 'lift' | 'liftPx'>, u: number, out: { x: number; y: number } = { x: 0, y: 0 }): { x: number; y: number } {
  const ax = shot.from.x, ay = shot.from.y - shot.lift * shot.liftPx, bx = shot.to.x, by = shot.to.y;
  const dx = bx - ax, dy = by - ay, d = Math.hypot(dx, dy) || 1;
  // The control point sits right over the slot, part of the way up from it: the last stretch is vertical.
  const cx = bx - dx * 0.1 + (-dy / d) * shot.arc * d * (dx >= 0 ? -1 : 1), cy = ay + dy * 0.45;
  const m = 1 - u;
  out.x = m * m * ax + 2 * m * u * cx + u * u * bx;
  out.y = m * m * ay + 2 * m * u * cy + u * u * by;
  return out;
}
/** Pure: the light's progress along its path at `t`: it eases out of the hand and into the slot. */
export function streakProgress(t: number, departAt: number, landAt: number): number {
  return easeInOutSine(span(t, departAt, landAt));
}

interface Mote { s: Sprite; at: number; life: number; dx: number; dy: number; size: number }
interface Spark { s: Sprite; delay: number; life: number; ang: number; speed: number; size: number; drag: number }
interface Puff { s: Sprite; delay: number; life: number; dir: number; speed: number; rise: number; s0: number; s1: number; spin: number; off: number }

export class HandSummonScene {
  /** Above the cards: the streak, its motes and the few frames of landing flash. */
  readonly over = new Container();
  /** Beneath the cards: the light behind the hand card and the landing, the ground wave, the sparks, the dust. */
  readonly under = new Container();
  private t = 0;
  private end = 0;
  private shot: HandSummonShot | null = null;
  private readonly p = { x: 0, y: 0 };
  private readonly q = { x: 0, y: 0 };

  private readonly handGlow: Sprite; private readonly handCore: Sprite;
  private readonly body: Sprite; private readonly bloom: Sprite; private readonly head: Sprite;
  private readonly flash: Sprite;
  private readonly halo: Sprite; private readonly haloCore: Sprite;
  private readonly waveBody: Sprite; private readonly waveGlow: Sprite;
  private readonly motes: Mote[] = [];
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
    this.handGlow = mk(this.under, tex.glow, false, AMBER);
    this.handCore = mk(this.under, tex.glow, true, GOLD);
    this.halo = mk(this.under, tex.glow, false, AMBER);
    this.haloCore = mk(this.under, tex.glow, true, CREAM);
    this.waveBody = mk(this.under, tex.wave, false, CREAM);
    this.waveGlow = mk(this.under, tex.wave, true, GOLD);
    for (let i = 0; i < HAND_SUMMON_MAX_DUST; i++) {
      const dir = (i % 2 === 0 ? 1 : -1) * (0.35 + R() * 0.65);
      this.puffs.push({
        s: mk(this.under, tex.puff[i % tex.puff.length]!, false, DUST), delay: R() * 50, life: 380 + R() * 200, dir, speed: 0.55 + R() * 0.5,
        rise: 0.05 + R() * 0.1, s0: 0.3 + R() * 0.12, s1: 0.62 + R() * 0.25, spin: (R() - 0.5) * 1.2, off: (R() - 0.5) * 0.3,
      });
    }
    // OVER, back to front.
    for (let i = 0; i < 6; i++) {
      this.motes.push({ s: mk(this.over, tex.glow, true, i % 2 ? GOLD : AMBER), at: 0.16 + (i / 6) * 0.66 + R() * 0.05, life: 130 + R() * 90, dx: (R() - 0.5) * 0.16, dy: (R() - 0.5) * 0.16, size: 0.07 + R() * 0.06 });
    }
    this.bloom = mk(this.over, tex.comet, true, AMBER);
    this.body = mk(this.over, tex.comet, false, CREAM);
    this.head = mk(this.over, tex.glow, true, HOT);
    this.bloom.anchor.set(COMET_HEAD, 0.5); this.body.anchor.set(COMET_HEAD, 0.5);
    this.flash = mk(this.over, tex.glow, true, HOT);
    for (let i = 0; i < HAND_SUMMON_MAX_SPARKS; i++) {
      // Fanned over the upper half and out to the sides: nothing shoots down through the stat medallions.
      const ang = -Math.PI / 2 + (i % 2 === 0 ? 1 : -1) * (0.25 + R() * 1.15);
      // UNDER the cards (round 2 capture, 2026-11-30: sparks born inside the card crossed its art). Where one is behind
      // the landing card it is simply hidden; what shows is what flies out past its edge.
      const s = mk(this.under, tex.spark, true, i % 3 === 0 ? HOT : i % 3 === 1 ? GOLD : AMBER);
      s.anchor.set(0.9, 0.5);
      this.sparks.push({ s, delay: R() * 45, life: 210 + R() * 190, ang, speed: 1.5 + R() * 1.9, size: 0.5 + R() * 0.45, drag: 3.6 + R() * 1.8 });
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

  private draw(): void {
    const sh = this.shot!, t = this.t, W = sh.w, L = sh.landAt, D = sh.departAt;
    const quiet = !!sh.quiet;

    // ── THE HAND CARD ACKNOWLEDGES: a soft light gathers behind it and lets go as the streak leaves. ──
    {
      const a = easeOutCubic(span(t, 0, D + 40)) * (1 - easeInOutSine(span(t, D + 40, D + 300)));
      const on = a > 0.004;
      const hx = sh.from.x, hy = sh.from.y - sh.lift * sh.liftPx * 0.5;
      const size = (sh.fromH * (1.25 + 0.2 * span(t, 0, D + 300))) / 128;
      this.handGlow.visible = on; this.handCore.visible = on;
      if (on) {
        this.handGlow.position.set(hx, hy); this.handGlow.scale.set(size * 1.25); this.handGlow.alpha = 0.5 * a;
        this.handCore.position.set(hx, hy); this.handCore.scale.set(size * 0.9); this.handCore.alpha = 0.55 * a;
      }
    }

    // ── THE STREAK: one tight comet of light on a shallow arc, stretched by its speed. ──
    const flying = !quiet && t >= D && t < L + 30;
    this.body.visible = flying; this.bloom.visible = flying; this.head.visible = flying;
    if (flying) {
      const raw = span(t, D, L), u = streakProgress(t, D, L);
      const p = streakPoint(sh, u, this.p), q = streakPoint(sh, Math.max(0, u - 0.03), this.q);
      const rot = u < 0.03 ? Math.atan2(sh.to.y - sh.from.y, sh.to.x - sh.from.x) : Math.atan2(p.y - q.y, p.x - q.x);
      const speed = Math.sin(Math.PI * raw); // 0 at both ends, 1 mid-flight
      // It is born small on the card, grows as it picks up speed and sinks into the landing.
      const grow = easeOutCubic(span(raw, 0, 0.2)), sink = 1 - easeOutCubic(span(t, L - 20, L + 30));
      const k = W * sh.streakSize * grow * sink;
      const len = (k * (0.42 + 0.95 * speed)) / COMET_L, wid = (k * 0.3) / COMET_H;
      this.body.position.set(p.x, p.y); this.body.rotation = rot; this.body.scale.set(len, wid); this.body.alpha = 0.95;
      this.bloom.position.set(p.x, p.y); this.bloom.rotation = rot; this.bloom.scale.set(len * 1.25, wid * 1.9); this.bloom.alpha = 0.75;
      this.head.position.set(p.x, p.y); this.head.scale.set((k * 0.46) / 128); this.head.alpha = 0.9;
    }
    // A few motes shed along the path: each hangs where it was dropped, drifts a hair and goes out.
    for (const m of this.motes) {
      const born = D + (L - D) * m.at; // the instant the head passes this point of the path (in raw time, near enough)
      const age = t - born;
      // Out by the landing: a mote shed near the slot would otherwise hang over the minion's art as it forms.
      const life = Math.max(1, Math.min(m.life, L + 20 - born));
      const on = !quiet && age >= 0 && age < life;
      m.s.visible = on;
      if (!on) continue;
      const a = age / life;
      const p = streakPoint(sh, streakProgress(born, D, L), this.q);
      m.s.position.set(p.x + m.dx * W * a, p.y + m.dy * W * a);
      m.s.scale.set((W * m.size * (1 - 0.6 * a)) / 128);
      m.s.alpha = 0.7 * (1 - a) * (1 - a);
    }

    // ── THE LANDING. ──
    const since = t - L;
    // A flash of a few frames as the light arrives: it is what the minion appears out of.
    {
      // Gone by the time the minion is solid (~50 ms): it never sits over the art (round 2 capture, 2026-11-30).
      const on = !quiet && since >= -20 && since < 60;
      this.flash.visible = on;
      if (on) {
        const a = since < 0 ? span(since, -20, 0) : 1 - easeOutCubic(span(since, 0, 60));
        this.flash.position.set(sh.to.x, sh.to.y); this.flash.scale.set((W * (0.9 + 0.4 * span(since, -20, 60))) / 128); this.flash.alpha = 0.8 * a;
      }
    }
    // Light BEHIND the card: it swells once and fades. Never over the art.
    {
      const on = sh.landGlow > 0 && since >= 0 && since < 420;
      this.halo.visible = on; this.haloCore.visible = on;
      if (on) {
        const a = (1 - easeOutCubic(span(since, 0, 420))) * Math.min(1, since / 30) * sh.landGlow;
        const size = (W * (1.7 + 0.7 * easeOutQuint(span(since, 0, 420)))) / 128;
        this.halo.position.set(sh.to.x, sh.to.y); this.halo.scale.set(size * 1.2); this.halo.alpha = 0.7 * a;
        this.haloCore.position.set(sh.to.x, sh.to.y); this.haloCore.scale.set(size); this.haloCore.alpha = 0.75 * a;
      }
    }
    // The ground wave: a broken, soft-edged wave lying flat under the card's foot, thinning as it spreads.
    {
      const on = !quiet && sh.landWave > 0 && since >= 0 && since < 380;
      this.waveBody.visible = on; this.waveGlow.visible = on;
      if (on) {
        const u = span(since, 0, 380), e = easeOutCubic(u);
        const d = (W * (0.75 + 1.25 * e)) / (WAVE_D * WAVE_R);
        const fy = sh.to.y + sh.h * 0.4, a = (1 - u) * (1 - u) * Math.min(1, since / 25) * sh.landWave;
        this.waveBody.position.set(sh.to.x, fy); this.waveBody.scale.set(d, d * 0.3); this.waveBody.rotation = 0; this.waveBody.alpha = 0.5 * a;
        this.waveGlow.position.set(sh.to.x, fy); this.waveGlow.scale.set(d * 1.01, d * 0.3); this.waveGlow.alpha = 0.6 * a;
      }
    }
    // Sparks: a few, up and out, slowing as they go.
    for (let i = 0; i < this.sparks.length; i++) {
      const sp = this.sparks[i]!;
      const age = since - sp.delay;
      const on = !quiet && i < sh.sparks && age >= 0 && age < sp.life;
      sp.s.visible = on;
      if (!on) continue;
      const sec = age / 1000, a = age / sp.life;
      const reach = (W * sp.speed * (1 - Math.exp(-sp.drag * sec))) / sp.drag;
      const vx = Math.cos(sp.ang), vy = Math.sin(sp.ang);
      const x = sh.to.x + vx * (W * 0.2 + reach), y = sh.to.y - sh.h * 0.05 + vy * (W * 0.2 + reach) + 0.5 * W * 2.2 * sec * sec;
      const slow = Math.exp(-sp.drag * sec);
      sp.s.position.set(x, y);
      sp.s.rotation = Math.atan2(vy * slow + 2.2 * sec, vx * slow);
      sp.s.scale.set((W * 0.2 * sp.size * (0.35 + 0.65 * slow)) / 64, (W * 0.05 * sp.size) / 12);
      sp.s.alpha = (1 - a) * (1 - a * a);
    }
    // Dust: pale puffs pushed out along the ground, growing and thinning. Under the cards.
    for (let i = 0; i < this.puffs.length; i++) {
      const pf = this.puffs[i]!;
      const age = since - pf.delay;
      const on = !quiet && i < sh.dust && age >= 0 && age < pf.life;
      pf.s.visible = on;
      if (!on) continue;
      const a = age / pf.life, e = easeOutCubic(a);
      pf.s.position.set(sh.to.x + pf.dir * W * (0.3 + pf.speed * e) + pf.off * W * 0.2, sh.to.y + sh.h * 0.42 - pf.rise * W * e);
      const sc = (W * (pf.s0 + (pf.s1 - pf.s0) * e)) / 128;
      pf.s.scale.set(sc, sc * 0.62);
      pf.s.rotation = pf.spin * a;
      pf.s.alpha = 0.5 * Math.min(1, a / 0.12) * (1 - a) * (1 - a);
    }
  }

  destroy(): void {
    this.over.destroy({ children: true });
    this.under.destroy({ children: true });
  }
}
