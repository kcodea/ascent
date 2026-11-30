/**
 * THE RICOCHET SCENE (keyword `RC`, owner 2026-11-30: "make an animation for this effect as it'll be re-used"; renamed
 * Ricochet the same day: "since a ricochet bounces"). Everything the effect draws in Pixi, as a plain scene graph with no
 * renderer, so it runs (and is tested) headless. `ricochetFx.ts` mounts `over` on the board FX canvas and `under` on
 * the canvas beneath the cards, and feeds `update(dt)` from the FX clock.
 *
 * ONE READ: the hit BOUNCED off the target into two others. In the attacker's tribe light (`questPalette.ts`):
 *  - THE KICK (0 ms, the main hit's contact): a burst of light on the struck face, a few stone chips knocked off it;
 *  - THE GLANCE (`launchMs`): each fragment leaves the target with a white-hot skid streak along its new heading, the
 *    way a struck stone glances off, then CAROMS on a high ballistic arc (fast off the bounce, a true parabola, so it
 *    reads as a bounce, not a homing shot) toward its minion: a stone chip (normal blend) under a tight glow, two
 *    smaller chips riding beside it, a tapering glowing trail;
 *  - THE LANDING: a small flash inside the portrait (never over the stat badges), a soft bloom, a ring rolling out on
 *    the board under the card, sparks and chips thrown UP and out (they leave the card before they fall). The number
 *    pops here: the splash beat is held for exactly this (`ricochetLeadMs`).
 *
 * Built the way the game's best effects are (the Arcana and Frost hero attacks, the Quest FX): painted textures, tinted;
 * a normal-blend body under additive light; a fake bloom (a big faint additive glow, no filter); eased motion; particles
 * staggered and varied (seeded); nothing allocated per frame.
 *
 * RULES THIS FILE KEEPS:
 *  - What flashes is ADDITIVE and brief (gone 120 ms after a landing). Nothing tints a card; nothing sits on the stat
 *    badges: the landing flash stays in the upper portrait and the sparks fly in the upper half-plane.
 *  - What lasts longer (the ring) is drawn UNDER the cards. Everything is gone by `ricochetLengthMs`.
 *
 * POOLED. A scene is built ONCE (at boot) and reused: `play()` aims it and rewinds it. All motion is a pure function of
 * the scene clock; scatter is seeded. `update` returns whether anything still draws.
 */
import { Container, Sprite, type Texture } from 'pixi.js';
import { clamp01, easeOutCubic, mixColor, seededRng } from '../heroAttack/easing';
import { CHIP_D, type RicochetTextures } from './ricochetFxTextures';
import { RICOCHET_FX, RICOCHET_MAX_TARGETS, ricochetDepartAt, ricochetLandAt, ricochetLengthMs } from './ricochetFxConfig';

export const WHITE = 0xffffff;
/** The authored (neutral) light: a white-hot core, gold, amber, a deep ember; and the stone's warm grey dust tone. */
export interface RicochetPalette { hot: number; gold: number; amber: number; deep: number; dust: number }
export const GOLD_PALETTE: RicochetPalette = { hot: 0xfff7df, gold: 0xffc64a, amber: 0xff9a2e, deep: 0xb8501a, dust: 0xe8dccb };

export interface Box { x: number; y: number; w: number; h: number }
/** One play: the struck target's box (centre, size), the boxes it bounces to (1 or 2), the light, and the look. */
export interface RicochetShot {
  origin: Box;
  targets: Box[];
  palette: RicochetPalette;
  /** Phones: fewer particles. */
  lite?: boolean;
  /** Reduced motion: the kick and the landing flashes only. No travel, no particles. */
  quiet?: boolean;
}

const TRAIL = 9, FOLLOWERS = 2;
const span = (t: number, a: number, b: number): number => clamp01((t - a) / (b - a));

/** Pure: the point where the bounce leaves the target (a little above its centre: the face that was struck). */
export function departPoint(o: Box): { x: number; y: number } { return { x: o.x, y: o.y - o.h * 0.12 }; }
/** Pure: where a fragment lands on its minion (the portrait, above the badge line). */
export function landPoint(b: Box): { x: number; y: number } { return { x: b.x, y: b.y - b.h * 0.12 }; }
/** Pure: the arc's height for a flight of `d` px. */
export function arcHeight(d: number): number {
  return Math.min(RICOCHET_FX.arcMaxPx, Math.max(RICOCHET_FX.arcMinPx, d * RICOCHET_FX.arcShare));
}
/** Pure: a fragment's flight at time share `s` (0..1): ballistic, so the horizontal runs a touch fast off the bounce
 *  (it braked against the struck face's spin) and the height is a true parabola. Always bows UP the screen. */
export function flightPoint(a: { x: number; y: number }, b: { x: number; y: number }, arc: number, s: number, out = { x: 0, y: 0 }): { x: number; y: number } {
  const t = clamp01(s);
  const u = t * (1.18 - 0.18 * t);
  out.x = a.x + (b.x - a.x) * u;
  out.y = a.y + (b.y - a.y) * t - arc * 4 * t * (1 - t);
  return out;
}

interface Chip { s: Sprite; ang: number; speed: number; spin: number; size: number; delay: number; life: number }
interface Spark { s: Sprite; ang: number; reach: number; len: number; delay: number; life: number }
interface Fragment {
  trail: Sprite[]; streak: Sprite; body: Sprite; glow: Sprite; core: Sprite; followers: { s: Sprite; lag: number; off: number; size: number; spin: number }[];
  glance: Sprite;
  flashEdge: Sprite; flashCore: Sprite; bloom: Sprite; ring: Sprite;
  chips: Chip[]; sparks: Spark[];
  spin: number; size: number;
}

export class RicochetScene {
  /** Above the cards: the kick, the fragments, the landings. */
  readonly over = new Container();
  /** Beneath the cards, on the board: the landing rings. */
  readonly under = new Container();
  private t = 0;
  private end = 0;
  private shot: RicochetShot | null = null;
  private readonly p = { x: 0, y: 0 };
  private readonly q = { x: 0, y: 0 };
  private readonly kickEdge: Sprite; private readonly kickCore: Sprite;
  private readonly kickChips: Chip[] = [];
  private readonly frags: Fragment[] = [];

  constructor(tex: RicochetTextures, seed = 1) {
    const R = seededRng(seed);
    const mk = (layer: Container, t: Texture, add: boolean): Sprite => {
      const s = new Sprite(t);
      s.anchor.set(0.5); s.blendMode = add ? 'add' : 'normal'; s.visible = false;
      layer.addChild(s);
      return s;
    };
    const chip = (layer: Container, i: number, up: boolean): Chip => ({
      s: mk(layer, tex.chips[i % tex.chips.length]!, false),
      // Thrown UP and out (the upper half-plane, never down over the badges), with a spread.
      ang: up ? -Math.PI / 2 + (R() - 0.5) * 2.3 : R() * Math.PI * 2,
      speed: 190 + R() * 170, spin: (R() - 0.5) * 22, size: 11 + R() * 6, delay: R() * 25, life: 230 + R() * 70,
    });
    for (let k = 0; k < RICOCHET_MAX_TARGETS; k++) {
      const under = mk(this.under, tex.ring, true);
      const trail: Sprite[] = [];
      for (let i = 0; i < TRAIL; i++) trail.push(mk(this.over, tex.glow, true));
      const glance = mk(this.over, tex.streak, true); glance.anchor.set(0.15, 0.5);
      const followers = Array.from({ length: FOLLOWERS }, (_, i) => ({
        s: mk(this.over, tex.chips[(k + i + 1) % tex.chips.length]!, false), lag: 0.05 + i * 0.05 + R() * 0.02,
        off: (i % 2 === 0 ? 1 : -1) * (11 + R() * 9), size: 16 + R() * 5, spin: (R() - 0.5) * 30,
      }));
      const streak = mk(this.over, tex.streak, true); streak.anchor.set(0.92, 0.5);
      const body = mk(this.over, tex.chips[k % tex.chips.length]!, false);
      const glow = mk(this.over, tex.glow, true);
      const core = mk(this.over, tex.glow, true); // the white-hot heart over the chip's leading face
      const bloom = mk(this.over, tex.glow, true);
      const flashEdge = mk(this.over, tex.glow, true);
      const flashCore = mk(this.over, tex.glow, true);
      const chips = Array.from({ length: RICOCHET_FX.landChips }, (_, i) => chip(this.over, i + k, true));
      const sparks: Spark[] = [];
      for (let i = 0; i < RICOCHET_FX.landSparks; i++) {
        const s = mk(this.over, tex.spark, true); s.anchor.set(0.85, 0.5);
        // The upper half-plane, evenly spread and jittered: they never cross the stat badges at the card's foot.
        const ang = -Math.PI + ((i + 0.5) / RICOCHET_FX.landSparks) * Math.PI + (R() - 0.5) * 0.3;
        sparks.push({ s, ang, reach: 40 + R() * 34, len: 24 + R() * 14, delay: R() * 18, life: 140 + R() * 60 });
      }
      this.frags.push({ trail, streak, body, glow, core, followers, glance, flashEdge, flashCore, bloom, ring: under, chips, sparks, spin: (k % 2 ? -1 : 1) * (14 + R() * 6), size: 36 + R() * 4 });
    }
    this.kickEdge = mk(this.over, tex.glow, true);
    this.kickCore = mk(this.over, tex.glow, true);
    for (let i = 0; i < RICOCHET_FX.kickChips; i++) this.kickChips.push(chip(this.over, i, true));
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

  /** Aim the scene, colour it and rewind it. */
  play(shot: RicochetShot): void {
    this.reset();
    const targets = shot.targets.slice(0, RICOCHET_MAX_TARGETS);
    this.shot = { ...shot, targets };
    this.end = ricochetLengthMs(targets.length);
    const P = shot.palette;
    this.kickEdge.tint = P.gold; this.kickCore.tint = P.hot;
    const stone = mixColor(WHITE, P.dust, 0.35); // stone, faintly in the tribe's light: never a coloured rock
    for (const c of this.kickChips) c.s.tint = stone;
    for (const f of this.frags) {
      f.trail.forEach((s, i) => { s.tint = i < 3 ? P.hot : i < 6 ? P.gold : P.amber; });
      f.body.tint = stone; for (const fo of f.followers) fo.s.tint = stone;
      f.glow.tint = P.gold; f.core.tint = P.hot; f.glance.tint = P.hot; f.streak.tint = P.gold;
      f.flashEdge.tint = P.gold; f.flashCore.tint = P.hot; f.bloom.tint = P.amber; f.ring.tint = P.gold;
      for (const c of f.chips) c.s.tint = stone;
      f.sparks.forEach((sp, i) => { sp.s.tint = i % 3 === 1 ? P.gold : P.hot; });
    }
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

  private static glowAt(s: Sprite, x: number, y: number, size: number, alpha: number, sy = 1): void {
    s.visible = alpha > 0.004 && size > 0.5;
    if (!s.visible) return;
    s.position.set(x, y);
    s.scale.set(size / 128, (size * sy) / 128); // the Blast glow is 128 px
    s.alpha = Math.min(1, alpha);
  }
  /** A chip thrown from (x, y) at `age` ms: out along its heading, falling, spinning, fading. */
  private static throwChip(c: Chip, x: number, y: number, age: number, scale: number): void {
    const on = age >= 0 && age < c.life;
    c.s.visible = on;
    if (!on) return;
    const sec = age / 1000, a = age / c.life;
    c.s.position.set(x + Math.cos(c.ang) * c.speed * sec, y + Math.sin(c.ang) * c.speed * sec + 0.5 * 1500 * sec * sec);
    c.s.rotation = c.spin * sec;
    c.s.scale.set((c.size * scale) / (CHIP_D * 0.8));
    c.s.alpha = a < 0.6 ? 1 : 1 - (a - 0.6) / 0.4;
  }

  private draw(): void {
    const sh = this.shot!, t = this.t, quiet = !!sh.quiet, lite = !!sh.lite;
    const o = sh.origin, A = departPoint(o);
    const k0 = Math.max(0.6, Math.min(1.4, o.w / 110)); // particle scale with the card size

    // ── THE KICK: light on the struck face, chips knocked off it. ──
    {
      const u = span(t, 0, RICOCHET_FX.kickMs);
      const a = t < 34 ? 1 : 1 - easeOutCubic(span(t, 34, RICOCHET_FX.kickMs));
      const on = t < RICOCHET_FX.kickMs;
      RicochetScene.glowAt(this.kickEdge, A.x, A.y, o.w * (1.15 + 0.5 * easeOutCubic(u)), on ? 0.85 * a : 0);
      RicochetScene.glowAt(this.kickCore, A.x, A.y, o.w * (0.5 + 0.28 * easeOutCubic(u)), on ? 1 * a : 0);
      this.kickChips.forEach((c, i) => {
        if (quiet || (lite && i >= 2)) { c.s.visible = false; return; }
        RicochetScene.throwChip(c, A.x, A.y, t - c.delay, k0);
      });
    }

    this.frags.forEach((f, k) => {
      const b = sh.targets[k];
      if (!b) { for (const s of [...f.trail, f.streak, f.body, f.glow, f.core, f.glance, f.flashEdge, f.flashCore, f.bloom, f.ring, ...f.followers.map((x) => x.s), ...f.chips.map((x) => x.s), ...f.sparks.map((x) => x.s)]) s.visible = false; return; }
      const D = ricochetDepartAt(k), L = ricochetLandAt(k);
      const B = landPoint(b);
      const arc = arcHeight(Math.hypot(B.x - A.x, B.y - A.y));
      const flying = !quiet && t >= D && t < L;
      const s = span(t, D, L);
      const since = t - L;

      // The glance: a white-hot skid streak at the target along the fragment's new heading, as it leaves.
      {
        const age = t - D, on = !quiet && age >= 0 && age < 110;
        f.glance.visible = on;
        if (on) {
          const q = flightPoint(A, B, arc, 0.06, this.p);
          const ang = Math.atan2(q.y - A.y, q.x - A.x);
          const g = age / 110;
          f.glance.position.set(A.x, A.y);
          f.glance.rotation = ang;
          f.glance.scale.set((o.w * (0.95 + 0.85 * easeOutCubic(g))) / 64, (17 * (1 - 0.6 * g)) / 18);
          f.glance.alpha = 1 - g * g;
        }
      }
      // The trail: glowing beads at the fragment's own recent positions, shrinking and fading toward the tail.
      for (let i = 0; i < TRAIL; i++) {
        const bead = f.trail[i]!;
        const lagS = s - (i + 1) * 0.045;
        const on = flying && lagS > 0;
        bead.visible = on;
        if (!on) continue;
        const p = flightPoint(A, B, arc, lagS, this.p);
        const fade = 1 - i / TRAIL;
        RicochetScene.glowAt(bead, p.x, p.y, (lite ? 44 : 58) * k0 * (0.4 + 0.6 * fade), 0.95 * fade * fade);
      }
      // The fragment: a stone chip (normal) under a tight glow (additive), and two smaller chips riding beside it.
      {
        const p = flightPoint(A, B, arc, s, this.p);
        f.body.visible = flying;
        f.glow.visible = flying;
        f.core.visible = flying;
        f.streak.visible = flying;
        if (flying) {
          // A motion streak behind the fragment, along its heading (stretches with its speed: long off the bounce).
          const q = flightPoint(A, B, arc, Math.max(0, s - 0.04), this.q);
          const vx = p.x - q.x, vy = p.y - q.y, v = Math.hypot(vx, vy);
          f.streak.position.set(p.x, p.y);
          f.streak.rotation = Math.atan2(vy, vx);
          f.streak.scale.set(Math.min(190, 30 + v * 5.2) * k0 / 64, (24 * k0) / 18);
          f.streak.alpha = 0.85;
          f.body.position.set(p.x, p.y);
          f.body.rotation = f.spin * (t - D) / 1000;
          f.body.scale.set((f.size * k0) / (CHIP_D * 0.8));
          f.body.alpha = 1;
          RicochetScene.glowAt(f.glow, p.x, p.y, 104 * k0, 0.95);
          RicochetScene.glowAt(f.core, p.x, p.y, 40 * k0, 0.9);
        }
        for (const fo of f.followers) {
          const fs = s - fo.lag;
          const on = flying && !lite && fs > 0;
          fo.s.visible = on;
          if (!on) continue;
          const q = flightPoint(A, B, arc, fs, this.p);
          // Offset across the heading, narrowing to nothing at the landing (they all strike together).
          const nx = -(B.y - A.y), ny = B.x - A.x, nl = Math.hypot(nx, ny) || 1;
          const w = fo.off * Math.sin(Math.PI * clamp01(fs));
          fo.s.position.set(q.x + (nx / nl) * w, q.y + (ny / nl) * w);
          fo.s.rotation = fo.spin * (t - D) / 1000;
          fo.s.scale.set((fo.size * k0) / (CHIP_D * 0.8));
          fo.s.alpha = 1;
        }
      }
      // THE LANDING: a small flash in the portrait (two frames full, gone by 120 ms), a soft bloom, a ring under the card.
      {
        const on = since >= 0 && since < 120;
        const a = since < 34 ? 1 : 1 - easeOutCubic(span(since, 34, 120));
        RicochetScene.glowAt(f.flashEdge, B.x, B.y, b.w * 1.15, on ? 0.6 * a : 0, 0.9);
        RicochetScene.glowAt(f.flashCore, B.x, B.y, b.w * 0.6, on ? 1 * a : 0, 0.9);
        const bl = since >= 0 && since < 200 ? (1 - span(since, 0, 200)) : 0;
        RicochetScene.glowAt(f.bloom, B.x, B.y, b.w * 2.4, quiet ? 0 : 0.4 * bl);
        const ra = since >= 0 && since < 280 ? span(since, 0, 280) : -1;
        f.ring.visible = !quiet && ra >= 0;
        if (f.ring.visible) {
          const d = (b.w * (0.9 + 1.5 * easeOutCubic(ra))) / (160 * 0.8); // the Blast ring is drawn at 0.8 of its 160 px
          f.ring.position.set(b.x, b.y + b.h * 0.05);
          f.ring.scale.set(d, d * 0.62);
          f.ring.alpha = Math.min(1, 1.25 * (1 - ra)) * Math.min(1, since / 16);
        }
      }
      // Sparks out of the landing (upper half-plane) and chips thrown up and away.
      for (let i = 0; i < f.sparks.length; i++) {
        const sp = f.sparks[i]!;
        const age = since - sp.delay;
        const on = !quiet && !(lite && i % 2 === 1) && age >= 0 && age < sp.life;
        sp.s.visible = on;
        if (!on) continue;
        const a = age / sp.life, g = easeOutCubic(a);
        const r0 = b.w * 0.18 + sp.reach * k0 * g;
        sp.s.position.set(B.x + Math.cos(sp.ang) * r0, B.y + Math.sin(sp.ang) * r0);
        sp.s.rotation = sp.ang;
        sp.s.scale.set((sp.len * k0 * (1 - 0.5 * a)) / 32, 4 / 32 * 3.4);
        sp.s.alpha = 1 - a * a;
      }
      f.chips.forEach((c, i) => {
        if (quiet || (lite && i >= 2)) { c.s.visible = false; return; }
        RicochetScene.throwChip(c, B.x, B.y, since - c.delay, k0);
      });
    });
  }

  destroy(): void {
    this.over.destroy({ children: true });
    this.under.destroy({ children: true });
  }
}
