/**
 * THE EVENT HORIZON SCENE: everything the attack draws in Pixi, on the shared pooled scene (`../heroAttack/fxPool.ts`),
 * so it runs (and is tested) headless. `heroHorizon.ts` mounts `root` on the above-portrait overlay and feeds
 * `update(dt)` with the sequence clock, so the scene's own time IS the sequence time.
 *
 * GRAVITATIONAL LENSING, drawn as light on our own layer (the board is DOM underneath and is never warped):
 * - THE HOLE: a near-black disc (NORMAL blend, so it is black on any board), a photon glow hugging its edge, and the
 *   EINSTEIN RING, a thin bright line of bent light just outside it (a `LightRing`: a clean line at any radius).
 * - LENSED STARLIGHT: a field of stars round the hole, each drawn where a point lens puts it (`lensImages`): pushed out
 *   past the ring and smeared ALONG it into an arc, with a faint second image on the far side. As the hole opens the
 *   stars swing out into arcs; as they drift round, the arcs slide along the ring (the shimmer); on the collapse they
 *   are swept in.
 * - BENT STREAKS: streaks of light on paths integrated once (`bendPath`), drawn as ribbon trails sampled back in time:
 *   some curve in and drain through the horizon, some whip round it, the rest are only bent.
 * - LENSING RINGS: thin rings that shimmer outward from the Einstein ring through the hold.
 * - TIER 3+: a thin bright DISC of light spins up edge-on (the far half behind the hole, the near half in front, and the
 *   far side bent up over the top as a halo), and sparks are pulled off the board along curved paths into it.
 * - TIER 4: a veil over the whole view, streaks from every edge, then the DARK beat (a near-black quad over everything
 *   under our light) with one trembling pinpoint, and the blow-out ring across the whole view.
 *
 * LAYERS (FxPool's): under (normal: the shades and the dark) | glow (add: stars, streaks, photon glow, far disc) |
 * body (normal: the hole) | core (add: the rings, the near disc, flashes). Light under the hole is hidden by it, as it
 * would be.
 *
 * Contract: sprites are pooled (FxPool, capped by `MAX_HORIZON_SPRITES`); streak trails and light rings are pooled
 * meshes (capped by `MAX_HORIZON_RAYS` / `MAX_HORIZON_RINGS`); textures are the caller's; positions are the overlay's
 * px; scatter is seeded; `destroy()` leaves nothing behind.
 */
import { Container, Sprite, Texture } from 'pixi.js';
import type { HeroArcanaTextures } from '../heroArcana/heroArcanaScene';
import { clamp01, easeOutCubic, easeOutQuint, whiten, type Pt } from '../heroAttack/easing';
import { FxPool } from '../heroAttack/fxPool';
import { RibbonTrail } from '../heroAttack/ribbonTrail';
import {
  BEND_SAMPLES, bendPath, darkAmount, holeAmount, lensAmount, lensImages, type HorizonPlan, type HorizonRay,
} from './heroHorizonConfig';
import { LightRing } from './heroHorizonRing';

export interface HeroHorizonTextures extends HeroArcanaTextures {
  hole: Texture;
  photon: Texture;
  arc: Texture;
  discRing: Texture;
  discFront: Texture;
  halo: Texture;
  shade: Texture;
}

export interface HorizonColors { light: number; ring: number; disc: number; side: number; shadow: number }

export interface HorizonLook {
  openMs: number;
  photonGlow: number;
  ringAlpha: number;
  starDrift: number;
  starSize: number;
  arcStretch: number;
  secondImage: number;
  rayTrailMs: number;
  rayWidth: number;
  rayCapture: number;
  lensRingGrow: number;
  lensRingMs: number;
  discSize: number;
  discFlat: number;
  discTilt: number;
  discSpin: number;
  blowRing: number;
  flashAlpha: number;
}

/** Where everything is (overlay px). */
export interface HorizonGeom {
  a: Pt;
  d: Pt;
  /** The hole's centre. */
  hole: Pt;
  /** The struck / striking portrait radii. */
  r: number;
  ar: number;
  /** How far out an edge streak starts (Tier 4), and how far the blow-out ring travels. */
  reach: number;
  /** 1 = the light drifts clockwise. */
  spin: 1 | -1;
}

/** Hard cap on sprites alive at once (a Tier 4 peaks near 300). */
export const MAX_HORIZON_SPRITES = 520;
/** Hard cap on streaks alive at once (two trail meshes each). */
export const MAX_HORIZON_RAYS = 36;
/** Hard cap on light rings alive at once (two strips each). */
export const MAX_HORIZON_RINGS = 18;

// Texture geometry (px at scale 1), matching `heroHorizonTextures.ts`.
const HOLE_R = 128 * 0.46;
const PHOTON_R = 256 * 0.2;
const DISC_R = 320 * 0.42;
const HALO_R = 256 * 0.45;
const SHADE_R = 64;
const GLOW_R = 64;
const ARC_W = 64, ARC_H = 16;

interface Star { beta: number; phi: number; size: number; tw: number; tint: number; a: Sprite | null; b: Sprite | null }

interface Ray {
  def: HorizonRay;
  xs: Float32Array; ys: Float32Array;
  /** Ms after the start at which it crosses the horizon (-1 = never). */
  fallMs: number;
  age: number;
  glow: RibbonTrail; core: RibbonTrail;
  head: Sprite | null;
  width: number;
  bright: number;
  glinted: boolean;
}

interface Spark { s: Sprite; age: number; life: number; r0: number; a0: number; turns: number; lastX: number; lastY: number; size: number }

/** A light ring in motion: its radius eases from `r0` to `r1`; its widths thin as it goes. */
interface RingFx {
  ring: LightRing; x: number; y: number; age: number; dur: number; delay: number; r0: number; r1: number;
  ease: 'out' | 'in' | 'linear'; a0: number; peakAt: number; coreW: number; glowW: number; thin: number; tint: number; glowTint: number;
}
export type RingOpts = Omit<RingFx, 'ring' | 'age'>;

/** Below this, nothing draws. */
const EPS = 0.004;

export class HeroHorizonScene extends FxPool {
  private t = 0;
  private readonly hx: number;
  private readonly hy: number;
  /** The disc's full radius (px). */
  private readonly holePx: number;
  private readonly fieldPx: number;
  // persistent sprites
  private readonly veil: Sprite | null;
  private readonly shadeS: Sprite | null;
  private readonly photonS: Sprite | null;
  private readonly holeS: Sprite | null;
  private readonly pinS: Sprite | null;
  private readonly pinGlowS: Sprite | null;
  private readonly einstein: LightRing;
  private readonly echo: LightRing;
  private readonly discBack: Container | null = null;
  private readonly discFront: Container | null = null;
  private readonly discSpinS: Sprite | null = null;
  private readonly discFrontS: Sprite | null = null;
  private readonly haloS: Sprite | null = null;
  private readonly stars: Star[] = [];
  private rays: Ray[] = [];
  private readonly freeTrails: { glow: RibbonTrail; core: RibbonTrail }[] = [];
  private trailsMade = 0;
  private nextRay = 0;
  private rings: RingFx[] = [];
  private readonly freeRings: LightRing[] = [];
  private ringsMade = 2;
  private sparks: Spark[] = [];
  private sparksBorn = 0;
  private discRot = 0;
  private released = false;
  private readonly scratch: Pt = { x: 0, y: 0 };

  constructor(
    private readonly tex: HeroHorizonTextures,
    private readonly colors: HorizonColors,
    private readonly look: HorizonLook,
    private readonly plan: HorizonPlan,
    private readonly geom: HorizonGeom,
    scale = 1,
    seed = 1,
  ) {
    super('heroHorizon', [tex.glow, tex.spark, tex.streak, tex.ring, tex.star, tex.ribbonSoft, tex.ribbonBody, tex.hole, tex.photon, tex.arc, tex.discRing, tex.discFront, tex.halo, tex.shade], scale, seed, MAX_HORIZON_SPRITES);
    this.hx = geom.hole.x; this.hy = geom.hole.y;
    this.holePx = Math.max(2, plan.hole * geom.r);
    this.fieldPx = Math.max(this.holePx * 4, plan.field * geom.r);
    const own = (layer: 'under' | 'glow' | 'body' | 'core', t: Texture, tint: number): Sprite | null => {
      const s = this.take(layer, t, tint);
      if (s) { s.alpha = 0; s.visible = false; s.position.set(this.hx, this.hy); }
      return s;
    };
    // UNDER: the whole-view veil and dark (Tier 4), and the shade round the hole that lets the light read.
    this.veil = plan.tier >= 4 ? own('under', Texture.WHITE, colors.shadow) : null;
    this.shadeS = own('under', tex.shade, colors.shadow);
    // GLOW: the photon glow, the far half of the disc (Tier 3+), the stars.
    this.photonS = own('glow', tex.photon, whiten(colors.light, 0.2));
    if (plan.disc) {
      this.discBack = new Container(); this.discBack.label = 'horizon-disc-back';
      this.discSpinS = new Sprite(tex.discRing); this.discSpinS.anchor.set(0.5); this.discSpinS.blendMode = 'add'; this.discSpinS.tint = colors.disc;
      this.discBack.addChild(this.discSpinS);
      this.discBack.visible = false;
      this.layers.glow.addChild(this.discBack);
    }
    // The stars: seeded scatter, crowded toward the ring (where lensing smears them into arcs), thinning outward.
    const thetaE = this.holePx * plan.ring;
    for (let i = 0; i < plan.stars; i++) {
      const u = this.rnd();
      const beta = Math.min(this.fieldPx, thetaE * 0.1 + Math.pow(u, 1.1) * this.fieldPx);
      const tint = i % 7 === 3 ? whiten(colors.side, 0.55) : i % 3 === 1 ? 0xffffff : colors.light;
      this.stars.push({
        beta, phi: this.rnd() * Math.PI * 2, size: 0.65 + this.rnd() * 0.75, tw: this.rnd() * Math.PI * 2, tint,
        a: own('glow', tex.arc, tint), b: own('glow', tex.arc, tint),
      });
    }
    // BODY: the hole.
    this.holeS = own('body', tex.hole, colors.shadow);
    // CORE: the Einstein ring and its faint echo, the near half of the disc, the halo, the pinpoint.
    this.einstein = new LightRing(this.layers.core, tex.ribbonSoft, tex.ribbonBody);
    this.echo = new LightRing(this.layers.core, tex.ribbonSoft, tex.ribbonBody);
    if (plan.disc) {
      this.discFront = new Container(); this.discFront.label = 'horizon-disc-front';
      this.discFrontS = new Sprite(tex.discFront); this.discFrontS.anchor.set(0.5); this.discFrontS.blendMode = 'add'; this.discFrontS.tint = whiten(colors.disc, 0.3);
      this.discFront.addChild(this.discFrontS);
      this.discFront.visible = false;
      this.layers.core.addChild(this.discFront);
      this.haloS = own('core', tex.halo, whiten(colors.disc, 0.4));
    }
    this.pinGlowS = own('core', tex.glow, whiten(colors.light, 0.5));
    this.pinS = own('core', tex.spark, 0xffffff);
  }

  /** Streaks alive. */
  get liveRays(): number { return this.rays.length; }
  /** Streak trails ever made (they are pooled: never more than `MAX_HORIZON_RAYS`). */
  get trailCount(): number { return this.trailsMade; }
  /** Light rings ever made, the Einstein ring and its echo included (pooled: never more than `MAX_HORIZON_RINGS`). */
  get ringCount(): number { return this.ringsMade; }
  /** Light rings in motion. */
  get liveRings(): number { return this.rings.length; }
  /** Sparks being pulled in. */
  get liveSparks(): number { return this.sparks.length; }
  /** Lensed star images on screen right now. */
  get visibleStars(): number { let n = 0; for (const s of this.stars) { if (s.a?.visible) n++; if (s.b?.visible) n++; } return n; }
  /** The hole sprite's on-screen radius right now (px). */
  get holeRadius(): number { return this.holeS && this.holeS.visible ? this.holeS.scale.x * HOLE_R : 0; }
  /** The Einstein ring's radius right now (px; 0 = not drawn). */
  get ringRadius(): number { return this.einstein.core.visible ? this.ringR : 0; }
  private ringR = 0;
  /** The dark's opacity right now. */
  get darkAlpha(): number { return this.veil && this.veil.visible ? this.veil.alpha : 0; }

  // ── light rings ────────────────────────────────────────────────────────────────────────────────────────────

  private ring(o: RingOpts): void {
    let ring = this.freeRings.pop();
    if (!ring) {
      if (this.ringsMade >= MAX_HORIZON_RINGS) return;
      this.ringsMade++;
      ring = new LightRing(this.layers.core, this.tex.ribbonSoft, this.tex.ribbonBody);
    }
    this.rings.push({ ...o, ring, age: 0 });
  }

  private drawRings(dt: number): void {
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const q = this.rings[i]!;
      if (q.delay > 0) { q.delay -= dt; if (q.delay > 0) { q.ring.hide(); continue; } }
      q.age += dt;
      const u = clamp01(q.age / q.dur);
      if (u >= 1) { q.ring.hide(); this.freeRings.push(q.ring); this.rings.splice(i, 1); continue; }
      const e = q.ease === 'out' ? easeOutQuint(u) : q.ease === 'in' ? u * u * u : u;
      const r = q.r0 + (q.r1 - q.r0) * e;
      const a = u < q.peakAt ? q.a0 * (u / Math.max(1e-3, q.peakAt)) : q.a0 * (1 - (u - q.peakAt) / (1 - q.peakAt)) ** 1.4;
      const w = 1 - q.thin * e;
      q.ring.draw(q.x, q.y, r, q.coreW * w, q.glowW * w, a, q.tint, q.glowTint);
    }
  }

  // ── one-shots (the runner's cues) ──────────────────────────────────────────────────────────────────────────

  /** The charge: a lens ring TIGHTENS over the striker (light being focused), over `ms`. */
  charge(ms: number): void {
    const { a, ar } = this.geom;
    const S = this.scale;
    const side = whiten(this.colors.side, 0.4);
    this.ring({ x: a.x, y: a.y, dur: ms + 120, delay: 0, r0: ar * 1.7, r1: ar * 1.02, ease: 'out', a0: 0.9, peakAt: 0.5, coreW: 2.4 * S, glowW: 14 * S, thin: 0, tint: whiten(side, 0.5), glowTint: side });
    this.ring({ x: a.x, y: a.y, dur: ms + 40, delay: 70, r0: ar * 2.2, r1: ar * 1.08, ease: 'out', a0: 0.5, peakAt: 0.55, coreW: 1.5 * S, glowW: 8 * S, thin: 0, tint: this.colors.ring, glowTint: this.colors.light });
    this.spawn('glow', this.tex.glow, this.colors.side, a.x, a.y, { dur: ms + 160, from: (ar * 1.6) / GLOW_R / S, to: (ar * 1.2) / GLOW_R / S, a0: 0.22, mode: 'punch', peakAt: 0.7 });
  }

  /** The hole opens: a pinpoint flash, and a ring of bent light snapping out past the Einstein radius. */
  open(): void {
    const S = this.scale, x = this.hx, y = this.hy;
    const re = this.holePx * this.plan.ring;
    this.spawn('core', this.tex.glow, 0xffffff, x, y, { dur: 280, from: (this.holePx * 1.2) / GLOW_R / S, to: (this.holePx * 3.6) / GLOW_R / S, a0: 1, mode: 'punch', peakAt: 0.12 });
    this.spawn('core', this.tex.spark, 0xffffff, x, y, { dur: 200, from: 1.4, to: 0.4, a0: 1, mode: 'out' });
    this.ring({ x, y, dur: 460, delay: 0, r0: re * 0.3, r1: re * 2.2, ease: 'out', a0: 1, peakAt: 0.06, coreW: 2.4 * S, glowW: 16 * S, thin: 0.5, tint: this.colors.ring, glowTint: this.colors.light });
    this.spawn('glow', this.tex.glow, this.colors.light, x, y, { dur: 520, from: (re * 0.8) / GLOW_R / S, to: (re * 2.2) / GLOW_R / S, a0: 0.35, mode: 'punch', peakAt: 0.25 });
  }

  /** A lensing ring shimmering outward from the Einstein ring. */
  lensRing(i: number): void {
    const S = this.scale;
    const re = this.holePx * this.plan.ring * Math.max(0.6, lensAmount(this.plan, this.t, this.look.openMs));
    const tint = i % 3 === 2 ? whiten(this.colors.side, 0.65) : this.colors.ring;
    const grow = this.look.lensRingGrow * (1 + 0.3 * this.plan.k);
    const dur = this.look.lensRingMs;
    this.ring({ x: this.hx, y: this.hy, dur, delay: 0, r0: re * 1.02, r1: re * grow, ease: 'out', a0: 0.85, peakAt: 0.12, coreW: 1.8 * S, glowW: 11 * S, thin: 0.55, tint, glowTint: this.colors.light });
    this.ring({ x: this.hx, y: this.hy, dur: dur * 0.9, delay: 80, r0: re, r1: re * grow * 0.86, ease: 'out', a0: 0.4, peakAt: 0.15, coreW: 1.2 * S, glowW: 6 * S, thin: 0.5, tint: this.colors.light, glowTint: this.colors.light });
  }

  /** The collapse: light rushes IN (rings closing from far out onto the hole). */
  collapse(ms: number): void {
    const S = this.scale;
    const from = this.plan.tier >= 4 ? this.geom.reach : this.fieldPx * 1.3;
    const to = this.holePx * 0.5;
    this.ring({ x: this.hx, y: this.hy, dur: ms, delay: 0, r0: from, r1: to, ease: 'in', a0: 0.9, peakAt: 0.75, coreW: 2.4 * S, glowW: 18 * S, thin: 0.3, tint: this.colors.ring, glowTint: this.colors.light });
    this.ring({ x: this.hx, y: this.hy, dur: ms * 0.85, delay: ms * 0.15, r0: from * 0.65, r1: to, ease: 'in', a0: 0.55, peakAt: 0.75, coreW: 1.6 * S, glowW: 10 * S, thin: 0.3, tint: this.colors.light, glowTint: this.colors.light });
  }

  /** THE BLOW-OUT: a flare, light blowing outward in a clean ring, freed starlight and straight rays thrown out. */
  impact(dir: Pt): void {
    const S = this.scale, x = this.hx, y = this.hy, p = this.plan, k = p.k, R = this.geom.r;
    const big = p.burst;
    this.released = true;
    // The flare.
    this.spawn('core', this.tex.glow, 0xffffff, x, y, { dur: 360 + 140 * k, from: (R * 0.4) / GLOW_R / S, to: (R * (1.3 + 1.1 * k) * big) / GLOW_R / S, a0: this.look.flashAlpha, mode: 'punch', peakAt: 0.08 });
    this.spawn('glow', this.tex.glow, this.colors.light, x, y, { dur: 620 + 220 * k, from: (R * 0.8) / GLOW_R / S, to: (R * (2.2 + 2 * k) * big) / GLOW_R / S, a0: 0.55, mode: 'punch', peakAt: 0.1 });
    this.spawn('glow', this.tex.glow, this.colors.disc, x, y, { dur: 760 + 260 * k, from: (R * 1) / GLOW_R / S, to: (R * (2.8 + 2.8 * k) * big) / GLOW_R / S, a0: 0.3, mode: 'punch', peakAt: 0.12 });
    this.spawn('core', this.tex.spark, 0xffffff, x, y, { dur: 220, from: 3 + 2 * k, to: 1, a0: 1, mode: 'out' });
    // The clean ring of light blowing outward (Tier 4: across the whole view), and a softer echo behind it.
    const reach = (p.tier >= 4 ? this.geom.reach * 1.6 : R * (2.6 + 2 * k)) * this.look.blowRing;
    const ringMs = 560 + 380 * k;
    this.ring({ x, y, dur: ringMs, delay: 0, r0: this.holePx * 1.5, r1: reach, ease: 'out', a0: 1, peakAt: 0.04, coreW: (3 + 2 * k) * S, glowW: (22 + 22 * k) * S, thin: 0.55, tint: this.colors.ring, glowTint: this.colors.light });
    this.ring({ x, y, dur: ringMs * 1.15, delay: 60, r0: this.holePx, r1: reach * 0.78, ease: 'out', a0: 0.5, peakAt: 0.06, coreW: 1.6 * S, glowW: (14 + 10 * k) * S, thin: 0.5, tint: this.colors.light, glowTint: this.colors.disc });
    if (k > 0.5) this.ring({ x, y, dur: ringMs * 1.3, delay: 140, r0: this.holePx, r1: reach * 0.55, ease: 'out', a0: 0.35, peakAt: 0.08, coreW: 1.2 * S, glowW: 10 * S, thin: 0.5, tint: whiten(this.colors.side, 0.6), glowTint: this.colors.light });
    // Straight rays: light is free again, so it flies out straight.
    const rays = 8 + Math.round(12 * k);
    for (let i = 0; i < rays; i++) {
      const ang = (i / rays) * Math.PI * 2 + this.rnd() * 0.3;
      const sp = (1000 + 1100 * k) * (0.7 + this.rnd() * 0.5);
      this.spawn('core', this.tex.streak, i % 3 ? this.colors.light : this.colors.ring, x + Math.cos(ang) * this.holePx * 2, y + Math.sin(ang) * this.holePx * 2, {
        dur: 300 + 180 * k, from: 0.5 + 0.3 * k, to: 0.2, a0: 0.9, ease: 'linear', vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, drag: 0.15, align: true, sy: 0.4,
      });
    }
    // The freed starlight streams out from where it was (the stars that were lensed round the hole).
    let freed = 0;
    for (const st of this.stars) {
      if (freed >= 40) break;
      const ang = st.phi;
      const r0 = Math.max(this.holePx * 1.5, st.beta * 0.4);
      const sp = (500 + 700 * k) * (0.6 + this.rnd() * 0.6) * (0.6 + st.beta / this.fieldPx);
      this.spawn('glow', this.tex.arc, st.tint, x + Math.cos(ang) * r0, y + Math.sin(ang) * r0, {
        dur: 420 + 220 * k, from: (st.size * 10 * this.look.starSize) / ARC_H, to: 0.15, a0: 0.9, ease: 'linear',
        vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, drag: 0.2, align: true, sy: 0.6,
      });
      freed++;
    }
    // Glitter, thrown every way and along the blow.
    const gl = p.glitter;
    this.burst('core', this.tex.star, [0xffffff, this.colors.light, this.colors.ring, whiten(this.colors.side, 0.6)], x, y, Math.ceil(gl * 0.5), {
      speed: 420 + 300 * k, life: 620 + 220 * k, size: 0.24 + 0.08 * k, drag: 0.12, spin: 0.01,
    });
    this.burst('core', this.tex.star, [0xffffff, this.colors.light], x, y, Math.floor(gl * 0.5), {
      speed: 520 + 340 * k, dir: Math.atan2(dir.y, dir.x), spread: 1.6, life: 560 + 180 * k, size: 0.22 + 0.06 * k, drag: 0.12, spin: 0.01,
    });
    // The struck hero lit up.
    this.spawn('core', this.tex.glow, whiten(this.colors.light, 0.4), this.geom.d.x, this.geom.d.y, { dur: 300, from: (R * 1.1) / GLOW_R / S, to: (R * 1.5) / GLOW_R / S, a0: 0.45, mode: 'punch', peakAt: 0.1 });
  }

  // ── the continuous light (driven by the clock) ─────────────────────────────────────────────────────────────

  private trail(): { glow: RibbonTrail; core: RibbonTrail } | null {
    const f = this.freeTrails.pop();
    if (f) return f;
    if (this.trailsMade >= MAX_HORIZON_RAYS) return null;
    this.trailsMade++;
    return {
      glow: new RibbonTrail(this.layers.glow, this.tex.ribbonSoft, this.colors.light, 'add'),
      core: new RibbonTrail(this.layers.glow, this.tex.ribbonBody, 0xffffff, 'add'),
    };
  }

  private launchRay(def: HorizonRay): void {
    const tr = this.trail();
    if (!tr) return;
    // A streak starts just outside the starfield (an edge streak from far across the view) and is bent near the hole.
    const start = def.edge ? this.geom.reach / this.holePx : (this.fieldPx * (0.42 + 0.3 * def.reach)) / this.holePx;
    const path = bendPath(start, def.ang, def.b, this.look.rayCapture);
    const fallMs = path.fell >= 0 ? (path.fell / (BEND_SAMPLES - 1)) * def.ms : -1;
    const tint = def.edge ? whiten(this.colors.light, 0.15) : this.rays.length % 4 === 3 ? whiten(this.colors.side, 0.45) : this.colors.light;
    tr.glow.mesh.tint = tint;
    tr.core.mesh.tint = whiten(tint, 0.45);
    const head = this.take('core', this.tex.glow, whiten(tint, 0.5));
    if (head) { head.alpha = 0; head.visible = false; }
    this.rays.push({
      def, xs: path.xs, ys: path.ys, fallMs, age: 0, glow: tr.glow, core: tr.core, head,
      width: this.look.rayWidth * this.scale * (def.edge ? 0.7 : 1), bright: def.edge ? 0.75 : 1, glinted: false,
    });
  }

  /** A streak's head `ms` into its life (overlay px), into the shared scratch point. */
  private rayAt(r: Ray, ms: number): Pt {
    const u = Math.min(1, Math.max(0, ms / r.def.ms)) * (BEND_SAMPLES - 1);
    const i = Math.min(BEND_SAMPLES - 2, Math.floor(u));
    const f = u - i;
    this.scratch.x = this.hx + (r.xs[i]! + (r.xs[i + 1]! - r.xs[i]!) * f) * this.holePx;
    this.scratch.y = this.hy + (r.ys[i]! + (r.ys[i + 1]! - r.ys[i]!) * f) * this.holePx;
    return this.scratch;
  }

  private dropRay(i: number): void {
    const r = this.rays[i]!;
    r.glow.hide(); r.core.hide();
    this.give(r.head);
    this.freeTrails.push({ glow: r.glow, core: r.core });
    this.rays.splice(i, 1);
  }

  private drawRays(dt: number): void {
    const p = this.plan;
    while (this.nextRay < p.rays.length && p.rays[this.nextRay]!.at <= this.t) {
      const def = p.rays[this.nextRay++]!;
      if (this.t < p.impactAt) this.launchRay(def);
    }
    const S = this.scale;
    const trailMs = this.look.rayTrailMs;
    const kill = this.t >= p.impactAt ? clamp01((this.t - p.impactAt) / 120) : 0;
    for (let i = this.rays.length - 1; i >= 0; i--) {
      const r = this.rays[i]!;
      r.age += dt;
      const life = r.def.ms;
      const tms = r.def.edge ? trailMs * 0.6 : trailMs;
      const end = r.fallMs >= 0 ? r.fallMs + tms : life;
      const fadeIn = clamp01(r.age / (life * 0.15));
      const fadeOut = r.fallMs >= 0 ? 1 - clamp01((r.age - r.fallMs) / tms) * 0.5 : 1 - clamp01((r.age - life * 0.7) / (life * 0.3));
      const a = r.bright * fadeIn * fadeOut * (1 - kill);
      if (r.age >= end || (a <= EPS && r.age > life * 0.2)) { this.dropRay(i); continue; }
      const span = Math.min(tms, r.age);
      const sample = (ms: number): Pt => this.rayAt(r, ms);
      const now = Math.min(r.age, life);
      r.glow.draw(sample, now, span, r.width * 3.4, a * 0.85);
      r.core.draw(sample, now, span, r.width * 0.42, a * 0.85);
      // The photon itself: a small bright head while it is still travelling.
      if (r.head) {
        const live = r.fallMs < 0 || r.age < r.fallMs;
        const h = this.rayAt(r, now);
        r.head.visible = live && a > EPS;
        if (r.head.visible) { r.head.position.set(h.x, h.y); r.head.alpha = a * 0.85; r.head.scale.set((r.width * 1.6) / GLOW_R); }
      }
      // A streak falling in sparks once on the photon sphere.
      if (r.fallMs >= 0 && !r.glinted && r.age >= r.fallMs) {
        r.glinted = true;
        const h = this.rayAt(r, r.fallMs);
        this.spawn('core', this.tex.glow, whiten(this.colors.light, 0.5), h.x, h.y, { dur: 240, from: (this.holePx * 0.6) / GLOW_R / S, to: (this.holePx * 1.3) / GLOW_R / S, a0: 0.9 * a, mode: 'punch', peakAt: 0.15 });
      }
    }
  }

  private drawStars(lens: number, hole: number): void {
    const p = this.plan, S = this.scale, L = this.look;
    // Stars appear as the hole opens, are swept in on the collapse, and are gone (freed) on the blow-out.
    const show = this.released ? 0 : clamp01((this.t - p.openAt) / 260);
    const sweep = this.t > p.collapseAt ? clamp01((this.t - p.collapseAt) / Math.max(1, p.collapseEnd - p.collapseAt)) : 0;
    const pull = 1 - 0.92 * sweep * sweep;
    const thetaE = this.holePx * p.ring * lens;
    const base = 9 * S * L.starSize;
    const dRad = (L.starDrift * this.geom.r) / 1000;
    for (const st of this.stars) {
      const beta = st.beta * pull;
      const phi = st.phi + (this.geom.spin * dRad * (this.t - p.openAt)) / Math.max(this.holePx * 2, st.beta);
      const rim = 1 - Math.pow(st.beta / this.fieldPx, 3);
      const tw = 0.7 + 0.3 * Math.sin(this.t * 0.011 + st.tw);
      const alpha = show * rim * tw * (1 - sweep * 0.6);
      const im = lensImages(beta, thetaE);
      const c = Math.cos(phi), s = Math.sin(phi);
      const sz = base * st.size;
      if (st.a) {
        const vis = alpha > EPS;
        st.a.visible = vis;
        if (vis) {
          const tan = Math.min(L.arcStretch, im.tan1), rad = Math.max(0.45, im.rad1);
          st.a.position.set(this.hx + c * im.r1, this.hy + s * im.r1);
          st.a.rotation = phi + Math.PI / 2;
          st.a.scale.set((sz * tan) / ARC_W * 1.6, (sz * rad) / ARC_H);
          st.a.alpha = Math.min(1, alpha * (0.75 + 0.35 * Math.min(2, tan * rad)));
        }
      }
      if (st.b) {
        const a2 = alpha * L.secondImage * Math.min(1, im.tan2 * 1.6) * hole;
        const vis = a2 > EPS && im.r2 > this.holePx * hole * 1.02;
        st.b.visible = vis;
        if (vis) {
          const tan = Math.min(L.arcStretch, Math.max(1, im.tan2)), rad = Math.max(0.4, im.rad2 * 2);
          st.b.position.set(this.hx - c * im.r2, this.hy - s * im.r2);
          st.b.rotation = phi + Math.PI / 2;
          st.b.scale.set((sz * 0.75 * tan) / ARC_W * 1.6, (sz * 0.75 * rad) / ARC_H);
          st.b.alpha = Math.min(1, a2);
        }
      }
    }
  }

  private drawSparks(dt: number): void {
    const p = this.plan;
    if (p.sparks > 0 && this.t < p.collapseAt && this.t > p.openAt + 120) {
      // Born at a steady rate through the hold.
      const want = Math.min(p.sparks, Math.floor(((this.t - p.openAt - 120) / Math.max(1, p.collapseAt - p.openAt - 220)) * p.sparks));
      while (this.sparksBorn < want) {
        this.sparksBorn++;
        const s = this.take('glow', this.tex.streak, this.rnd() < 0.5 ? this.colors.disc : whiten(this.colors.disc, 0.5));
        if (!s) break;
        const r0 = this.geom.r * (0.9 + this.rnd() * (p.field * (p.tier >= 4 ? 1.3 : 1)));
        const a0 = this.rnd() * Math.PI * 2;
        const life = 640 + this.rnd() * 420;
        s.alpha = 0;
        this.sparks.push({ s, age: 0, life, r0, a0, turns: (1.1 + this.rnd() * 0.9) * this.geom.spin, lastX: this.hx + Math.cos(a0) * r0, lastY: this.hy + Math.sin(a0) * r0, size: 0.22 + this.rnd() * 0.18 });
        // A tiny glint where it is torn off the board.
        this.spawn('core', this.tex.spark, whiten(this.colors.disc, 0.6), this.hx + Math.cos(a0) * r0, this.hy + Math.sin(a0) * r0, { dur: 220, from: 0.3, to: 0.7, a0: 0.8, mode: 'punch', peakAt: 0.2 });
      }
    }
    const L = this.look, S = this.scale;
    const ct = Math.cos(L.discTilt), sn = Math.sin(L.discTilt);
    const kill = this.t >= p.collapseAt ? clamp01((this.t - p.collapseAt) / Math.max(1, p.collapseEnd - p.collapseAt)) : 0;
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const q = this.sparks[i]!;
      q.age += dt * (1 + 2 * kill);
      const u = clamp01(q.age / q.life);
      if (u >= 1) { this.give(q.s); this.sparks.splice(i, 1); continue; }
      // A curved fall: the radius closes (slow, then fast), the angle winds on, and it settles into the disc's plane.
      const e = u * u * (3 - 2 * u);
      const r = q.r0 * (1 - e) + this.holePx * 1.05 * e;
      const ang = q.a0 + q.turns * Math.PI * u * (0.6 + u);
      const flat = 1 - (1 - L.discFlat) * e;
      const lx = Math.cos(ang) * r, ly = Math.sin(ang) * r * flat;
      const x = this.hx + lx * ct - ly * sn, y = this.hy + lx * sn + ly * ct;
      const vx = x - q.lastX, vy = y - q.lastY;
      q.lastX = x; q.lastY = y;
      q.s.position.set(x, y);
      const v = Math.hypot(vx, vy);
      if (v > 0.01) q.s.rotation = Math.atan2(vy, vx);
      q.s.scale.set(q.size * S * (1 + Math.min(3, v / (6 * S))), q.size * S * 0.55);
      q.s.alpha = Math.sin(Math.PI * Math.min(1, u * 1.1)) * 0.95;
    }
  }

  protected override tick(dt: number): boolean {
    this.t += dt;
    const p = this.plan, L = this.look, S = this.scale, t = this.t, x = this.hx, y = this.hy;
    const hole = holeAmount(p, t, L.openMs);
    const lens = lensAmount(p, t, L.openMs);
    const dark = darkAmount(p, t);
    const hp = this.holePx * hole;
    const flick = 0.92 + 0.08 * Math.sin(t * 0.037) * Math.sin(t * 0.0131 + 1.7);
    const held = t < p.collapseEnd;

    // The shade round the hole (so the light reads on any board) and Tier 4's veil and dark.
    const veilIn = t >= p.openAt && t < p.impactAt + 260 ? clamp01((t - p.openAt) / 300) * (t > p.impactAt ? 1 - clamp01((t - p.impactAt) / 260) : 1) : 0;
    if (this.shadeS) {
      const a = p.veil * veilIn * (0.6 + 0.4 * lens);
      this.shadeS.visible = a > EPS;
      if (this.shadeS.visible) { this.shadeS.alpha = a; this.shadeS.scale.set((this.fieldPx * 1.5) / SHADE_R); }
    }
    if (this.veil) {
      // Tier 4: the whole view sinks a little as its light is bent in, then goes near-black for the dark beat.
      const sink = 0.32 * veilIn * clamp01((t - p.openAt) / Math.max(1, p.collapseAt - p.openAt));
      const a = Math.max(sink, 0.93 * dark);
      this.veil.visible = a > EPS;
      if (this.veil.visible) { this.veil.alpha = a; this.veil.width = this.veil.height = Math.max(8000, this.geom.reach * 8); }
    }

    // The hole and its photon glow.
    if (this.holeS) {
      this.holeS.visible = hole > EPS && held;
      if (this.holeS.visible) { this.holeS.alpha = 1; this.holeS.scale.set(hp / HOLE_R); }
    }
    if (this.photonS) {
      const a = L.photonGlow * flick * Math.min(1, hole) * (held ? 1 : 0);
      this.photonS.visible = a > EPS;
      if (this.photonS.visible) { this.photonS.alpha = a; this.photonS.scale.set((hp * 1.03) / PHOTON_R); }
    }
    // The Einstein ring: it hugs the disc; on the collapse it closes onto it and brightens. A faint wider echo breathes.
    const re = this.holePx * p.ring * Math.max(lens, hole * 0.6);
    const ra = L.ringAlpha * lens * (0.88 + 0.12 * Math.sin(t * 0.021)) * (held ? 1 : 0);
    this.ringR = t < p.collapseAt ? re : Math.max(hp * 1.15, re * (1 - 0.6 * clamp01((t - p.collapseAt) / Math.max(1, p.collapseEnd - p.collapseAt))));
    const boost = t < p.collapseAt ? 1 : 1.3;
    this.einstein.draw(x, y, this.ringR, (1.6 + 0.8 * p.k) * S * boost, (11 + 5 * p.k) * S, ra * boost, this.colors.ring, this.colors.light);
    this.echo.draw(x, y, this.ringR * (1.16 + 0.03 * Math.sin(t * 0.006)), 1 * S, 7 * S, ra * 0.35 * (0.6 + 0.4 * Math.sin(t * 0.009 + 1)), whiten(this.colors.light, 0.3), this.colors.light);

    // Tier 3+: the disc of light, spinning up edge-on, imploding on the collapse.
    if (this.discBack && this.discFront && this.discSpinS && this.discFrontS) {
      const spin = easeOutCubic((t - p.openAt) / Math.max(1, (p.collapseAt - p.openAt) * 0.7));
      const shrink = t < p.collapseAt ? 1 : 1 - 0.85 * Math.pow(clamp01((t - p.collapseAt) / Math.max(1, p.collapseEnd - p.collapseAt)), 2);
      const a = t >= p.openAt && held ? spin * (t < p.collapseAt ? 1 : 0.6 + 0.4 * shrink) : 0;
      const vis = a > EPS;
      this.discBack.visible = vis; this.discFront.visible = vis;
      if (vis) {
        this.discRot += this.geom.spin * L.discSpin * (0.4 + 1.6 * spin + 3 * (1 - shrink)) * (dt / 1000) * Math.PI * 2;
        const rr = this.holePx * L.discSize * (0.55 + 0.45 * spin) * shrink;
        for (const c of [this.discBack, this.discFront]) { c.position.set(x, y); c.rotation = L.discTilt; c.scale.set(rr / DISC_R, (rr / DISC_R) * L.discFlat); }
        this.discSpinS.rotation = this.discRot;
        this.discSpinS.alpha = a;
        this.discFrontS.alpha = a * 0.9 * flick;
        if (this.haloS) {
          this.haloS.visible = true;
          this.haloS.alpha = a * 0.8;
          this.haloS.position.set(x, y);
          this.haloS.rotation = L.discTilt;
          this.haloS.scale.set((hp * 1.5) / HALO_R, (hp * 1.4) / HALO_R);
        }
      } else if (this.haloS) this.haloS.visible = false;
    }

    // The pinpoint: what is left of the hole after the collapse (Tier 4: trembling alone in the dark).
    if (this.pinS && this.pinGlowS) {
      const on = t >= p.collapseEnd - 40 && t < p.impactAt;
      this.pinS.visible = on; this.pinGlowS.visible = on;
      if (on) {
        const tremble = p.blackout ? 0.75 + 0.4 * Math.sin(t * 0.09) * Math.sin(t * 0.053) : 1;
        const jx = p.blackout ? Math.sin(t * 0.21) * 1.2 * S : 0, jy = p.blackout ? Math.sin(t * 0.17) * 1.2 * S : 0;
        this.pinS.alpha = 1; this.pinS.position.set(x + jx, y + jy); this.pinS.scale.set((0.45 + 0.15 * p.k) * tremble * S);
        this.pinGlowS.alpha = 0.55 * tremble; this.pinGlowS.position.set(x + jx, y + jy); this.pinGlowS.scale.set(((10 + 6 * p.k) * S * tremble) / GLOW_R);
      }
    }

    this.drawStars(lens, Math.min(1, hole));
    this.drawRays(dt);
    this.drawSparks(dt);
    this.drawRings(dt);
    return t < p.impactAt + 300 || this.rays.length > 0 || this.sparks.length > 0 || this.rings.length > 0;
  }

  protected override clearOwn(): void {
    for (let i = this.rays.length - 1; i >= 0; i--) this.dropRay(i);
    for (const q of this.sparks) this.give(q.s);
    this.sparks = [];
    for (const q of this.rings) { q.ring.hide(); this.freeRings.push(q.ring); }
    this.rings = [];
    this.einstein.hide(); this.echo.hide();
    for (const s of [this.veil, this.shadeS, this.photonS, this.holeS, this.pinS, this.pinGlowS, this.haloS]) if (s) s.visible = false;
    for (const st of this.stars) { if (st.a) st.a.visible = false; if (st.b) st.b.visible = false; }
    if (this.discBack) this.discBack.visible = false;
    if (this.discFront) this.discFront.visible = false;
  }

  override destroy(): void {
    if (this.destroyed) return;
    // The disc's containers own their sprites (FxPool's teardown destroys only its layers' direct children).
    this.discBack?.destroy({ children: true });
    this.discFront?.destroy({ children: true });
    super.destroy();
  }
}
