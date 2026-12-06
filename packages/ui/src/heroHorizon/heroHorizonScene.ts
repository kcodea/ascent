/**
 * THE EVENT HORIZON SCENE: everything the attack draws in Pixi, on the shared pooled scene (`../heroAttack/fxPool.ts`),
 * so it runs (and is tested) headless. `heroHorizon.ts` mounts `root` on the above-portrait overlay and feeds
 * `update(dt)` with the sequence clock, so the scene's own time IS the sequence time.
 *
 * GRAVITATIONAL LENSING, drawn as light on our own layer (the board is DOM underneath and is never warped):
 * - THE HOLE: a near-black disc (NORMAL blend, so it is black on any board), a photon glow hugging its edge, and the
 *   EINSTEIN RING, a thin bright line of bent light just outside it.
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
 *   under our light) with one trembling pinpoint, and the blow-out ring.
 *
 * LAYERS (FxPool's): under (normal: the shades and the dark) | glow (add: stars, streaks, photon glow, far disc) |
 * body (normal: the hole) | core (add: the ring, the near disc, flashes). Light under the hole is hidden by it, as it
 * would be.
 *
 * Contract: sprites are pooled (FxPool, capped by `MAX_HORIZON_SPRITES`), streak trails are pooled meshes capped by
 * `MAX_HORIZON_RAYS`; textures are the caller's; positions are the overlay's px; scatter is seeded; `destroy()` leaves
 * nothing behind.
 */
import { Container, Sprite, Texture } from 'pixi.js';
import type { HeroArcanaTextures } from '../heroArcana/heroArcanaScene';
import { clamp01, easeOutCubic, mixColor, whiten, type Pt } from '../heroAttack/easing';
import { FxPool } from '../heroAttack/fxPool';
import { RibbonTrail } from '../heroAttack/ribbonTrail';
import {
  BEND_SAMPLES, bendPath, darkAmount, holeAmount, lensAmount, lensImages, type HorizonPlan, type HorizonRay,
} from './heroHorizonConfig';

export interface HeroHorizonTextures extends HeroArcanaTextures {
  hole: Texture;
  einstein: Texture;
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

// Texture geometry (px at scale 1), matching `heroHorizonTextures.ts`.
const HOLE_R = 128 * 0.46;
const RING_R = 320 * 0.45;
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
  width: number;
  bright: number;
  glinted: boolean;
}

interface Spark { s: Sprite; age: number; life: number; r0: number; a0: number; turns: number; lastX: number; lastY: number; size: number }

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
  private readonly ringS: Sprite | null;
  private readonly ring2S: Sprite | null;
  private readonly pinS: Sprite | null;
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
    super('heroHorizon', [tex.glow, tex.spark, tex.streak, tex.ring, tex.star, tex.ribbonSoft, tex.ribbonBody, tex.hole, tex.einstein, tex.photon, tex.arc, tex.discRing, tex.discFront, tex.halo, tex.shade], scale, seed, MAX_HORIZON_SPRITES);
    this.hx = geom.hole.x; this.hy = geom.hole.y;
    this.holePx = Math.max(2, plan.hole * geom.r);
    this.fieldPx = Math.max(this.holePx * 3, plan.field * geom.r);
    const own = (layer: 'under' | 'glow' | 'body' | 'core', t: Texture, tint: number): Sprite | null => {
      const s = this.take(layer, t, tint);
      if (s) { s.alpha = 0; s.visible = false; s.position.set(this.hx, this.hy); }
      return s;
    };
    // UNDER: the whole-view veil and dark (Tier 4), and the shade round the hole that lets the light read.
    this.veil = plan.blackout || plan.tier >= 4 ? own('under', Texture.WHITE, colors.shadow) : null;
    this.shadeS = own('under', tex.shade, colors.shadow);
    // GLOW: the photon glow. The stars and the far disc are added below.
    this.photonS = own('glow', tex.photon, whiten(colors.light, 0.15));
    // Tier 3+: the disc of light (the far half spins behind the hole; the near half crosses in front).
    if (plan.disc) {
      this.discBack = new Container(); this.discBack.label = 'horizon-disc-back';
      this.discSpinS = new Sprite(tex.discRing); this.discSpinS.anchor.set(0.5); this.discSpinS.blendMode = 'add'; this.discSpinS.tint = colors.disc;
      this.discBack.addChild(this.discSpinS);
      this.discBack.visible = false;
      this.layers.glow.addChild(this.discBack);
    }
    // The stars: seeded scatter, uniform over the field's area, thinning toward its rim.
    for (let i = 0; i < plan.stars; i++) {
      const q = 0.14;
      const beta = Math.sqrt(q * q + this.rnd() * (1 - q * q)) * this.fieldPx;
      const tint = i % 7 === 3 ? whiten(colors.side, 0.55) : i % 5 === 1 ? 0xffffff : colors.light;
      this.stars.push({
        beta, phi: this.rnd() * Math.PI * 2, size: 0.6 + this.rnd() * 0.8, tw: this.rnd() * Math.PI * 2, tint,
        a: own('glow', tex.arc, tint), b: own('glow', tex.arc, tint),
      });
    }
    // BODY: the hole.
    this.holeS = own('body', tex.hole, colors.shadow);
    // CORE: the Einstein ring (a crisp line and a faint wider echo), the near disc, the halo, the pinpoint.
    this.ringS = own('core', tex.einstein, colors.ring);
    this.ring2S = own('core', tex.einstein, whiten(colors.light, 0.2));
    if (plan.disc) {
      this.discFront = new Container(); this.discFront.label = 'horizon-disc-front';
      this.discFrontS = new Sprite(tex.discFront); this.discFrontS.anchor.set(0.5); this.discFrontS.blendMode = 'add'; this.discFrontS.tint = whiten(colors.disc, 0.25);
      this.discFront.addChild(this.discFrontS);
      this.discFront.visible = false;
      this.layers.core.addChild(this.discFront);
      this.haloS = own('core', tex.halo, whiten(colors.disc, 0.35));
    }
    this.pinS = own('core', tex.spark, 0xffffff);
  }

  /** Streaks alive. */
  get liveRays(): number { return this.rays.length; }
  /** Streak trails ever made (they are pooled: never more than `MAX_HORIZON_RAYS`). */
  get trailCount(): number { return this.trailsMade; }
  /** Sparks being pulled in. */
  get liveSparks(): number { return this.sparks.length; }
  /** Lensed star images on screen right now. */
  get visibleStars(): number { let n = 0; for (const s of this.stars) { if (s.a?.visible) n++; if (s.b?.visible) n++; } return n; }
  /** The hole sprite's on-screen radius right now (px). */
  get holeRadius(): number { return this.holeS && this.holeS.visible ? this.holeS.scale.x * HOLE_R : 0; }
  /** The Einstein ring's radius right now (px). */
  get ringRadius(): number { return this.ringS && this.ringS.visible ? this.ringS.scale.x * RING_R : 0; }
  /** The dark's opacity right now. */
  get darkAlpha(): number { return this.veil && this.veil.visible ? this.veil.alpha : 0; }
  /** Where the hole is (overlay px). */
  get holeAt(): Pt { return { x: this.hx, y: this.hy }; }

  // ── one-shots (the runner's cues) ──────────────────────────────────────────────────────────────────────────

  /** The charge: a lens ring TIGHTENS over the striker (light being focused), over `ms`. */
  charge(ms: number): void {
    const { a, ar } = this.geom;
    const S = this.scale;
    this.spawn('core', this.tex.einstein, whiten(this.colors.side, 0.45), a.x, a.y, { dur: ms + 120, from: (ar * 1.75) / RING_R / S, to: (ar * 0.98) / RING_R / S, a0: 0.75, mode: 'punch', peakAt: 0.55, ease: 'cubic' });
    this.spawn('core', this.tex.einstein, whiten(this.colors.light, 0.4), a.x, a.y, { dur: ms + 60, from: (ar * 2.3) / RING_R / S, to: (ar * 1.05) / RING_R / S, a0: 0.35, mode: 'punch', peakAt: 0.6, ease: 'cubic', delay: 60 });
    this.spawn('glow', this.tex.glow, this.colors.side, a.x, a.y, { dur: ms + 160, from: (ar * 1.6) / GLOW_R / S, to: (ar * 1.2) / GLOW_R / S, a0: 0.22, mode: 'punch', peakAt: 0.7 });
  }

  /** The hole opens: a pinpoint flash, and a ring of bent light snapping out to the Einstein radius. */
  open(): void {
    const S = this.scale, x = this.hx, y = this.hy;
    const re = this.holePx * this.plan.ring;
    this.spawn('core', this.tex.glow, 0xffffff, x, y, { dur: 260, from: (this.holePx * 1.2) / GLOW_R / S, to: (this.holePx * 3.4) / GLOW_R / S, a0: 0.95, mode: 'punch', peakAt: 0.12 });
    this.spawn('core', this.tex.einstein, this.colors.ring, x, y, { dur: 420, from: (re * 0.2) / RING_R / S, to: (re * 1.7) / RING_R / S, a0: 0.85, ease: 'cubic' });
    this.spawn('glow', this.tex.glow, this.colors.light, x, y, { dur: 520, from: (re * 0.8) / GLOW_R / S, to: (re * 2.2) / GLOW_R / S, a0: 0.3, mode: 'punch', peakAt: 0.25 });
  }

  /** A lensing ring shimmering outward from the Einstein ring. */
  lensRing(i: number): void {
    const S = this.scale;
    const re = this.holePx * this.plan.ring * Math.max(0.6, lensAmount(this.plan, this.t, this.look.openMs));
    const tint = i % 3 === 2 ? whiten(this.colors.side, 0.6) : i % 2 ? this.colors.light : this.colors.ring;
    const grow = this.look.lensRingGrow * (1 + 0.25 * this.plan.k);
    this.spawn('core', this.tex.einstein, tint, this.hx, this.hy, { dur: this.look.lensRingMs, from: re / RING_R / S, to: (re * grow) / RING_R / S, a0: 0.55, ease: 'cubic', sy: 1 });
    this.spawn('core', this.tex.einstein, tint, this.hx, this.hy, { dur: this.look.lensRingMs * 0.9, from: (re * 0.96) / RING_R / S, to: (re * grow * 0.9) / RING_R / S, a0: 0.22, ease: 'cubic', delay: 70 });
  }

  /** The collapse: light rushes IN (a ring closing from the field's rim onto the hole). */
  collapse(ms: number): void {
    const S = this.scale;
    const from = (this.plan.tier >= 4 ? this.geom.reach : this.fieldPx * 1.1);
    this.spawn('core', this.tex.einstein, this.colors.ring, this.hx, this.hy, { dur: ms, from: from / RING_R / S, to: (this.holePx * 0.3) / RING_R / S, a0: 0.7, mode: 'punch', peakAt: 0.7, ease: 'linear' });
    this.spawn('core', this.tex.einstein, this.colors.light, this.hx, this.hy, { dur: ms * 0.85, from: (from * 0.7) / RING_R / S, to: (this.holePx * 0.3) / RING_R / S, a0: 0.4, mode: 'punch', peakAt: 0.7, ease: 'linear', delay: ms * 0.15 });
  }

  /** THE BLOW-OUT: a flare, light blowing outward in a clean ring, freed starlight and straight rays thrown out. */
  impact(dir: Pt): void {
    const S = this.scale, x = this.hx, y = this.hy, p = this.plan, k = p.k, R = this.geom.r;
    const big = p.burst;
    this.released = true;
    // The flare.
    this.spawn('core', this.tex.glow, 0xffffff, x, y, { dur: 360 + 120 * k, from: (R * 0.4) / GLOW_R / S, to: (R * (1.4 + 1.2 * k) * big) / GLOW_R / S, a0: this.look.flashAlpha, mode: 'punch', peakAt: 0.08 });
    this.spawn('glow', this.tex.glow, this.colors.light, x, y, { dur: 620 + 200 * k, from: (R * 0.8) / GLOW_R / S, to: (R * (2.4 + 2.2 * k) * big) / GLOW_R / S, a0: 0.55, mode: 'punch', peakAt: 0.1 });
    this.spawn('glow', this.tex.glow, this.colors.disc, x, y, { dur: 760 + 260 * k, from: (R * 1) / GLOW_R / S, to: (R * (3 + 3 * k) * big) / GLOW_R / S, a0: 0.3, mode: 'punch', peakAt: 0.12 });
    // The clean ring of light blowing outward (Tier 4: across the whole view), a softer echo behind it.
    const reach = (p.tier >= 4 ? this.geom.reach * 1.5 : R * (2.6 + 1.8 * k)) * this.look.blowRing;
    const ringMs = 520 + 340 * k;
    this.spawn('core', this.tex.einstein, this.colors.ring, x, y, { dur: ringMs, from: (this.holePx * 1.2) / RING_R / S, to: reach / RING_R / S, a0: 1, ease: 'cubic' });
    this.spawn('core', this.tex.einstein, this.colors.light, x, y, { dur: ringMs * 1.1, from: (this.holePx) / RING_R / S, to: (reach * 0.82) / RING_R / S, a0: 0.5, ease: 'cubic', delay: 50 });
    this.spawn('glow', this.tex.ring, this.colors.disc, x, y, { dur: ringMs * 0.9, from: (this.holePx * 2) / (128 * 0.4) / S, to: (reach * 0.7) / (128 * 0.4) / S, a0: 0.28, ease: 'cubic', delay: 30 });
    // Straight rays: light is free again, so it flies out straight.
    const rays = 8 + Math.round(10 * k);
    for (let i = 0; i < rays; i++) {
      const ang = (i / rays) * Math.PI * 2 + this.rnd() * 0.3;
      const sp = (900 + 900 * k) * (0.7 + this.rnd() * 0.5);
      this.spawn('core', this.tex.streak, i % 3 ? this.colors.light : this.colors.ring, x + Math.cos(ang) * this.holePx * 2, y + Math.sin(ang) * this.holePx * 2, {
        dur: 300 + 160 * k, from: 0.45 + 0.25 * k, to: 0.2, a0: 0.9, ease: 'linear', vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, drag: 0.15, align: true, sy: 0.45,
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
        dur: 420 + 200 * k, from: (st.size * 1.6 * this.look.starSize) / 8, to: 0.1, a0: 0.9, ease: 'linear',
        vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, drag: 0.2, align: true, sy: 0.5,
      });
      freed++;
    }
    // Glitter, thrown mostly along the blow.
    const gl = p.glitter;
    this.burst('core', this.tex.star, [0xffffff, this.colors.light, this.colors.ring, whiten(this.colors.side, 0.6)], x, y, Math.ceil(gl * 0.5), {
      speed: 420 + 260 * k, life: 620 + 200 * k, size: 0.22 + 0.06 * k, drag: 0.12, spin: 0.01,
    });
    this.burst('core', this.tex.star, [0xffffff, this.colors.light], x, y, Math.floor(gl * 0.5), {
      speed: 520 + 300 * k, dir: Math.atan2(dir.y, dir.x), spread: 1.6, life: 560 + 160 * k, size: 0.2 + 0.05 * k, drag: 0.12, spin: 0.01,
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
    const start = def.edge ? this.geom.reach / this.holePx : (def.reach * this.fieldPx * 1.15) / this.holePx;
    const path = bendPath(start, def.ang, def.b, this.look.rayCapture);
    const fallMs = path.fell >= 0 ? (path.fell / (BEND_SAMPLES - 1)) * def.ms : -1;
    const tint = def.edge ? whiten(this.colors.light, 0.2) : this.rays.length % 4 === 3 ? whiten(this.colors.side, 0.5) : this.colors.light;
    tr.glow.mesh.tint = tint;
    tr.core.mesh.tint = whiten(tint, 0.7);
    this.rays.push({
      def, xs: path.xs, ys: path.ys, fallMs, age: 0, glow: tr.glow, core: tr.core,
      width: this.look.rayWidth * this.scale * (def.edge ? 0.7 : 1), bright: def.edge ? 0.7 : 1, glinted: false,
    });
  }

  /** A streak's head `ms` into its life (overlay px), into the shared scratch point. */
  private rayAt(r: Ray, ms: number): Pt {
    const u = Math.min(1, Math.max(0, ms / r.def.ms)) * (BEND_SAMPLES - 1);
    const i = Math.min(BEND_SAMPLES - 2, Math.floor(u));
    const f = u - i;
    const x = r.xs[i]! + (r.xs[i + 1]! - r.xs[i]!) * f;
    const y = r.ys[i]! + (r.ys[i + 1]! - r.ys[i]!) * f;
    this.scratch.x = this.hx + x * this.holePx;
    this.scratch.y = this.hy + y * this.holePx;
    return this.scratch;
  }

  private drawRays(dt: number): void {
    const p = this.plan;
    while (this.nextRay < p.rays.length && p.rays[this.nextRay]!.at <= this.t) {
      const def = p.rays[this.nextRay++]!;
      if (this.t < p.impactAt) this.launchRay(def);
    }
    const trailMs = this.look.rayTrailMs;
    const kill = this.t >= p.impactAt ? clamp01((this.t - p.impactAt) / 120) : 0;
    for (let i = this.rays.length - 1; i >= 0; i--) {
      const r = this.rays[i]!;
      r.age += dt;
      const life = r.def.ms;
      const end = r.fallMs >= 0 ? r.fallMs + trailMs : life;
      const fadeIn = clamp01(r.age / (life * 0.18));
      const fadeOut = r.fallMs >= 0 ? 1 - clamp01((r.age - r.fallMs) / trailMs) * 0.6 : 1 - clamp01((r.age - life * 0.72) / (life * 0.28));
      const a = r.bright * fadeIn * fadeOut * (1 - kill);
      if (r.age >= end || a <= EPS && r.age > life * 0.2) {
        r.glow.hide(); r.core.hide();
        this.freeTrails.push({ glow: r.glow, core: r.core });
        this.rays.splice(i, 1);
        continue;
      }
      const span = Math.min(r.def.edge ? trailMs * 0.5 : trailMs, r.age);
      const sample = (ms: number): Pt => this.rayAt(r, ms);
      const now = Math.min(r.age, life);
      r.glow.draw(sample, now, span, r.width * 2.6, a * 0.55);
      r.core.draw(sample, now, span, r.width * 0.7, a);
      // A streak falling in sparks once on the photon sphere.
      if (r.fallMs >= 0 && !r.glinted && r.age >= r.fallMs) {
        r.glinted = true;
        const h = this.rayAt(r, r.fallMs);
        const S = this.scale;
        this.spawn('core', this.tex.glow, whiten(this.colors.light, 0.5), h.x, h.y, { dur: 220, from: (this.holePx * 0.5) / GLOW_R / S, to: (this.holePx * 1.1) / GLOW_R / S, a0: 0.8 * a, mode: 'punch', peakAt: 0.15 });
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
    const base = 5.2 * S * L.starSize;
    const dRad = (L.starDrift * this.geom.r) / 1000;
    for (const st of this.stars) {
      const beta = st.beta * pull;
      const phi = st.phi + this.geom.spin * dRad * (this.t - p.openAt) / Math.max(this.holePx * 2, st.beta);
      const rim = 1 - Math.pow(st.beta / this.fieldPx, 3);
      const tw = 0.75 + 0.25 * Math.sin(this.t * 0.011 + st.tw);
      const alpha = show * rim * tw * (1 - sweep * 0.7);
      const im = lensImages(beta, thetaE);
      const c = Math.cos(phi), s = Math.sin(phi);
      const sz = base * st.size;
      if (st.a) {
        const vis = alpha > EPS;
        st.a.visible = vis;
        if (vis) {
          const tan = Math.min(L.arcStretch, im.tan1), rad = Math.max(0.35, im.rad1);
          st.a.position.set(this.hx + c * im.r1, this.hy + s * im.r1);
          st.a.rotation = phi + Math.PI / 2;
          st.a.scale.set((sz * tan) / ARC_W, (sz * rad) / ARC_H);
          st.a.alpha = Math.min(1, alpha * (0.65 + 0.35 * Math.min(2, tan * rad)));
        }
      }
      if (st.b) {
        const a2 = alpha * L.secondImage * Math.min(1, im.tan2 * 1.4) * hole;
        const vis = a2 > EPS && im.r2 > this.holePx * hole * 0.9;
        st.b.visible = vis;
        if (vis) {
          const tan = Math.min(L.arcStretch, Math.max(1, im.tan2)), rad = Math.max(0.3, im.rad2 * 2);
          st.b.position.set(this.hx - c * im.r2, this.hy - s * im.r2);
          st.b.rotation = phi + Math.PI / 2;
          st.b.scale.set((sz * 0.8 * tan) / ARC_W, (sz * 0.8 * rad) / ARC_H);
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
        this.sparks.push({ s, age: 0, life, r0, a0, turns: (1.1 + this.rnd() * 0.9) * this.geom.spin, lastX: this.hx + Math.cos(a0) * r0, lastY: this.hy + Math.sin(a0) * r0, size: 0.18 + this.rnd() * 0.16 });
        // A tiny glint where it is torn off the board.
        this.spawn('core', this.tex.spark, whiten(this.colors.disc, 0.6), this.hx + Math.cos(a0) * r0, this.hy + Math.sin(a0) * r0, { dur: 200, from: 0.25, to: 0.6, a0: 0.7, mode: 'punch', peakAt: 0.2 });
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
      q.s.alpha = Math.sin(Math.PI * Math.min(1, u * 1.1)) * 0.9;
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

    // The shade round the hole (so the light reads on any board) and Tier 4's veil and dark.
    const veilIn = t >= p.openAt && t < p.impactAt + 260 ? clamp01((t - p.openAt) / 300) * (t > p.impactAt ? 1 - clamp01((t - p.impactAt) / 260) : 1) : 0;
    if (this.shadeS) {
      const a = p.veil * veilIn * (0.6 + 0.4 * lens);
      this.shadeS.visible = a > EPS;
      if (this.shadeS.visible) { this.shadeS.alpha = a; this.shadeS.scale.set((this.fieldPx * 1.45) / SHADE_R); }
    }
    if (this.veil) {
      // Tier 4: the whole view sinks a little as its light is bent in, then goes near-black for the dark beat.
      const sink = p.tier >= 4 ? 0.3 * veilIn * Math.min(1, (t - p.openAt) / Math.max(1, p.collapseAt - p.openAt)) : 0;
      const a = Math.max(sink, 0.93 * dark);
      this.veil.visible = a > EPS;
      if (this.veil.visible) {
        this.veil.alpha = a;
        this.veil.width = this.veil.height = Math.max(8000, this.geom.reach * 8);
      }
    }

    // The hole, its photon glow and the Einstein ring.
    const on = hole > EPS;
    if (this.holeS) {
      this.holeS.visible = on && t < p.collapseEnd;
      if (this.holeS.visible) { this.holeS.alpha = 1; this.holeS.scale.set(hp / HOLE_R); }
    }
    if (this.photonS) {
      const a = L.photonGlow * flick * Math.min(1, hole) * (t < p.collapseEnd ? 1 : 0);
      this.photonS.visible = a > EPS;
      if (this.photonS.visible) { this.photonS.alpha = a; this.photonS.scale.set((hp * 1.04) / PHOTON_R); }
    }
    const re = this.holePx * p.ring * Math.max(lens, hole * 0.6);
    if (this.ringS) {
      const a = L.ringAlpha * lens * (0.85 + 0.15 * Math.sin(t * 0.021)) * (t < p.collapseEnd ? 1 : 0);
      this.ringS.visible = a > EPS;
      if (this.ringS.visible) {
        // The ring hugs the disc: on the collapse it closes onto it and brightens.
        const rr = t < p.collapseAt ? re : Math.max(hp * 1.15, re * (1 - 0.6 * clamp01((t - p.collapseAt) / Math.max(1, p.collapseEnd - p.collapseAt))));
        this.ringS.alpha = Math.min(1, a * (t < p.collapseAt ? 1 : 1.25)); this.ringS.scale.set(rr / RING_R);
        // A faint wider echo, breathing (the lensed light is never quite still).
        if (this.ring2S) { this.ring2S.visible = true; this.ring2S.alpha = a * 0.32 * (0.6 + 0.4 * Math.sin(t * 0.009 + 1)); this.ring2S.scale.set((rr * (1.12 + 0.03 * Math.sin(t * 0.006))) / RING_R); }
      } else if (this.ring2S) this.ring2S.visible = false;
    }

    // Tier 3+: the disc of light, spinning up edge-on, imploding on the collapse.
    if (this.discBack && this.discFront && this.discSpinS && this.discFrontS) {
      const spin = easeOutCubic((t - p.openAt) / Math.max(1, (p.collapseAt - p.openAt) * 0.7));
      const shrink = t < p.collapseAt ? 1 : 1 - 0.85 * Math.pow(clamp01((t - p.collapseAt) / Math.max(1, p.collapseEnd - p.collapseAt)), 2);
      const a = t >= p.openAt && t < p.collapseEnd ? spin * (t < p.collapseAt ? 1 : 0.6 + 0.4 * shrink) : 0;
      const vis = a > EPS;
      this.discBack.visible = vis; this.discFront.visible = vis;
      if (vis) {
        this.discRot += this.geom.spin * L.discSpin * (0.4 + 1.6 * spin + 3 * (1 - shrink)) * (dt / 1000) * Math.PI * 2;
        const rr = this.holePx * L.discSize * (0.55 + 0.45 * spin) * shrink;
        for (const c of [this.discBack, this.discFront]) { c.position.set(x, y); c.rotation = L.discTilt; c.scale.set(rr / DISC_R, (rr / DISC_R) * L.discFlat); }
        this.discSpinS.rotation = this.discRot;
        this.discSpinS.alpha = a * 0.95;
        this.discFrontS.alpha = a * 0.85 * flick;
        if (this.haloS) {
          this.haloS.visible = true;
          this.haloS.alpha = a * 0.75;
          this.haloS.position.set(x, y);
          this.haloS.rotation = L.discTilt;
          this.haloS.scale.set((hp * 1.5) / HALO_R, (hp * 1.38) / HALO_R);
        }
      } else if (this.haloS) this.haloS.visible = false;
    }

    // The pinpoint: what is left of the hole after the collapse (Tier 4: trembling alone in the dark).
    if (this.pinS) {
      const a = t >= p.collapseEnd - 40 && t < p.impactAt ? 1 : 0;
      this.pinS.visible = a > 0;
      if (a) {
        const tremble = p.blackout ? 0.8 + 0.35 * Math.sin(t * 0.09) * Math.sin(t * 0.053) : 1;
        this.pinS.alpha = 1;
        this.pinS.position.set(x + (p.blackout ? Math.sin(t * 0.21) * 1.2 * S : 0), y + (p.blackout ? Math.sin(t * 0.17) * 1.2 * S : 0));
        this.pinS.scale.set((0.38 + 0.12 * p.k) * tremble);
      }
    }

    this.drawStars(lens, Math.min(1, hole));
    this.drawRays(dt);
    this.drawSparks(dt);
    return t < p.impactAt + 300 || this.rays.length > 0 || this.sparks.length > 0;
  }

  protected override clearOwn(): void {
    for (const r of this.rays) { r.glow.hide(); r.core.hide(); this.freeTrails.push({ glow: r.glow, core: r.core }); }
    this.rays = [];
    for (const q of this.sparks) this.give(q.s);
    this.sparks = [];
    for (const s of [this.veil, this.shadeS, this.photonS, this.holeS, this.ringS, this.ring2S, this.pinS, this.haloS]) if (s) s.visible = false;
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
