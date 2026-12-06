/**
 * THE PRISM SCENE: everything the Prism hero attack draws in Pixi, as a plain scene graph with no renderer, so it runs
 * (and is tested) headless. `heroPrism.ts` mounts `root` on the above-portrait overlay and feeds `update(dt)`.
 *
 * Built on the shared pooled scene (`../heroAttack/fxPool.ts`: four layers, pooled sprites, one-shot effects). Every
 * sprite is additive LIGHT except nothing: there are no props. What the Prism draws:
 *
 * - THE CRYSTAL: a crystal made of light, not a drawn gem. A hexagonal bipyramid turning in 3D, every edge a thin line
 *   of light (dimmer at the back, so it reads as solid), a glint at each vertex as it turns to face you, a pale glow
 *   inside it, and once it has split the light, the six colours swimming inside it.
 * - THE BEAMS: each is three stretched sprites of one bar texture (a wide faint halo, the coloured body, a white-hot
 *   core). The white beam carries a red and a blue fringe either side (the dispersion before it happens); a colour beam
 *   pools its light where it lands, and bright points of light run down every beam.
 * - Tier 4's LANCE: one wide white beam that swells between the folded colours.
 *
 * The persistent pieces (crystals, beams, the lance) are drawn every frame from the scene's own clock and the PURE
 * geometry in `heroPrismConfig.ts` (`beamTip`, `whiteReach`, `lanceWidth`), so the light is exactly where the plan says
 * whatever the frame rate. The scene's clock IS the sequence clock: both start at 0 and both advance by the same step.
 *
 * Contract (FxPool's): sprites are pooled per layer and bounded by `MAX_PRISM_SPRITES`; textures are the caller's;
 * positions are the overlay's px; `setCamera` mirrors the DOM camera; `update` returns whether anything still draws;
 * `destroy()` leaves nothing behind. Scatter is seeded (a replay throws the same sparks).
 */
import type { Sprite, Texture } from 'pixi.js';
import type { HeroBlastTextures } from '../heroBlast/heroBlastScene';
import { FxPool, type FxLayer } from '../heroAttack/fxPool';
import { clamp01, easeInOutSine, easeOutBack, whiten, type Pt } from '../heroAttack/easing';
import {
  PRISM_SPECTRUM, beamSource, beamTip, lanceWidth, whiteReach, type HeroPrismConfig, type PrismGeometry, type PrismPlan,
} from './heroPrismConfig';

export interface HeroPrismTextures extends HeroBlastTextures {
  /** A four-point glint. */
  star: Texture;
  /** A bar of light (soft across, short feathered ends): beams and crystal edges. */
  line: Texture;
  /** A bar of light tapering to nothing at both ends: lens flares. */
  flare: Texture;
}

export interface PrismColors { core: number; accent: number; side: number }

/** Hard cap on sprites alive at once (a Tier 4 impact peaks around 330). */
export const MAX_PRISM_SPRITES = 640;
/** The line texture's box: a beam of visible width `w` px is the bar scaled by `w / LINE_CORE` across. */
const LINE_W = 128;
const LINE_CORE = 16 * 0.28;
const GLOW_PX = 128;
const RING_D = 128;
const RED_FRINGE = 0xff5a7a;
const BLUE_FRINGE = 0x5a9cff;

/** The crystal: a hexagonal bipyramid. Vertex 0 the top, 1 the bottom, 2..7 the girdle. */
const GIRDLE = 6;
const EDGES: readonly [number, number][] = (() => {
  const e: [number, number][] = [];
  for (let i = 0; i < GIRDLE; i++) { e.push([2 + i, 2 + ((i + 1) % GIRDLE)]); e.push([0, 2 + i]); e.push([1, 2 + i]); }
  return e;
})();

interface Beam { halo: Sprite; body: Sprite; core: Sprite; tip: Sprite; pool: Sprite | null; photons: Sprite[]; fringes: Sprite[] }
interface Crystal { edges: Sprite[]; glints: Sprite[]; inner: Sprite; heart: Sprite; halo: Sprite; back: Sprite; caustics: Sprite[]; kick: number; spin: number }

export class HeroPrismScene extends FxPool {
  private clock = 0;
  private readonly crystals: Crystal[] = [];
  private readonly whites: Beam[] = [];
  private readonly beams: Beam[] = [];
  private lance: Beam | null = null;
  private hot: Sprite | null = null;
  private charge: { glow: Sprite; x: number; y: number; r: number } | null = null;
  private own = true;
  // scratch for the crystal's projected vertices
  private readonly vx = new Float32Array(2 + GIRDLE);
  private readonly vy = new Float32Array(2 + GIRDLE);
  private readonly vz = new Float32Array(2 + GIRDLE);

  constructor(
    private readonly tex: HeroPrismTextures, private readonly colors: PrismColors, private readonly plan: PrismPlan,
    private readonly geo: PrismGeometry, private readonly c: HeroPrismConfig, scale = 1, seed = 1,
  ) {
    super('heroPrism', [tex.glow, tex.spark, tex.ring, tex.star, tex.line, tex.flare, tex.streak], scale, seed, MAX_PRISM_SPRITES);
    if (plan.reduced) { this.own = false; return; }
    const L = (layer: FxLayer, t: Texture, tint: number): Sprite => { const s = this.take(layer, t, tint)!; s.visible = false; return s; };
    for (let i = 0; i < plan.crystals.length; i++) {
      this.crystals.push({
        back: L('under', tex.glow, 0x0a0820), halo: L('glow', tex.glow, colors.accent), inner: L('glow', tex.glow, colors.accent), heart: L('core', tex.glow, colors.core),
        edges: EDGES.map(() => L('core', tex.line, colors.core)),
        glints: Array.from({ length: 2 + GIRDLE }, () => L('core', tex.star, colors.core)),
        caustics: PRISM_SPECTRUM.map((col) => L('glow', tex.glow, col)),
        kick: 0, spin: this.rnd() * Math.PI * 2,
      });
      this.whites.push(this.beam(0xeaf6ff, Math.max(0, Math.round(c.photons + 1)), true, false));
    }
    for (const b of plan.beams) this.beams.push(this.beam(b.color, Math.max(0, Math.round(c.photons)), false, true));
    if (plan.fold) this.lance = this.beam(colors.core, 0, false, false);
    this.hot = L('glow', tex.glow, colors.core);
  }

  private beam(tint: number, photons: number, fringe: boolean, pool: boolean): Beam {
    const L = (layer: FxLayer, t: Texture, ti: number): Sprite => { const s = this.take(layer, t, ti)!; s.visible = false; return s; };
    return {
      halo: L('glow', this.tex.line, tint), body: L('glow', this.tex.line, tint), core: L('core', this.tex.line, whiten(tint, 0.75)),
      tip: L('core', this.tex.glow, whiten(tint, 0.3)), pool: pool ? L('glow', this.tex.glow, tint) : null,
      photons: Array.from({ length: photons }, () => L('core', this.tex.spark, whiten(tint, 0.6))),
      fringes: fringe ? [L('glow', this.tex.line, RED_FRINGE), L('glow', this.tex.line, BLUE_FRINGE)] : [],
    };
  }

  /** The scene's clock (equal to the sequence clock while the attack plays). */
  get t(): number { return this.clock; }

  // ── beats ──────────────────────────────────────────────────────────────────────────────────────────────────

  /** The striker gathers white light: a glow swelling on the portrait and motes drawn in. */
  startCharge(x: number, y: number, radius: number, durMs: number): void {
    const S = this.scale;
    const glow = this.take('glow', this.tex.glow, this.colors.side);
    if (glow) { glow.position.set(x, y); glow.alpha = 0; this.charge = { glow, x, y, r: radius }; }
    const n = 10;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + this.rnd() * 0.5;
      const r = radius * (1.7 + this.rnd() * 0.8);
      const dur = durMs * (0.7 + this.rnd() * 0.3);
      // Straight in at constant speed (drag 1), landing on the portrait as the beam leaves.
      const sp = (r / (dur / 1000)) / S;
      this.spawn('core', this.tex.star, i % 2 ? this.colors.core : this.colors.accent, x + Math.cos(a) * r, y + Math.sin(a) * r, {
        dur, from: 0.25, to: 0.55, a0: 0.9, mode: 'punch', peakAt: 0.5, vx: -Math.cos(a) * sp, vy: -Math.sin(a) * sp, drag: 1, ease: 'linear', spin: 0.004,
      });
    }
    // The crystal's own glints converge on its spot as it forms.
    for (const p of this.geo.crystals) {
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + this.rnd() * 0.4;
        const r = this.geo.crystalH * (2.2 + this.rnd() * 1.2);
        const dur = durMs * (0.6 + this.rnd() * 0.3);
        const sp = (r / (dur / 1000)) / S;
        this.spawn('core', this.tex.star, i % 3 ? this.colors.accent : this.colors.core, p.x + Math.cos(a) * r, p.y + Math.sin(a) * r, {
          dur, from: 0.2, to: 0.5, a0: 1, mode: 'punch', peakAt: 0.6, vx: -Math.cos(a) * sp, vy: -Math.sin(a) * sp, drag: 1, ease: 'linear',
        });
      }
    }
  }

  /** The white beam leaves the striker for crystal `i`: a flash on the portrait and a lens flare. */
  fire(i: number): void {
    const a = this.geo.a;
    const p = this.geo.crystals[i] ?? this.geo.d;
    const S = this.scale;
    this.spawn('core', this.tex.glow, this.colors.core, a.x, a.y, { dur: 180, from: 0.5, to: 1.3, a0: 0.75 });
    this.spawn('glow', this.tex.ring, this.colors.accent, a.x, a.y, { dur: 260, from: 0.3, to: 1.4, a0: 0.7 });
    this.flare(a.x, a.y, this.geo.radius * 3.2, 7 * S, Math.atan2(p.y - a.y, p.x - a.x) + Math.PI / 2, 220, 0.55, this.colors.core);
  }

  /** The white beam reaches crystal `i`: it flares, kicks its spin, and throws a few coloured sparks toward the target. */
  split(i: number): void {
    const p = this.geo.crystals[i];
    const cr = this.crystals[i];
    if (!p || !cr) return;
    cr.kick = 1;
    const H = this.geo.crystalH;
    this.spawn('core', this.tex.glow, this.colors.core, p.x, p.y, { dur: 240, from: (H * 1.4) / GLOW_PX / this.scale, to: (H * 3.4) / GLOW_PX / this.scale, a0: 0.9 });
    this.spawn('glow', this.tex.ring, this.colors.accent, p.x, p.y, { dur: 300, from: (H * 0.8) / RING_D / this.scale, to: (H * 3) / RING_D / this.scale, a0: 0.7 });
    this.flare(p.x, p.y, H * 7, 6 * this.scale, 0, 300, 0.8, this.colors.core);
    const head = Math.atan2(this.geo.d.y - p.y, this.geo.d.x - p.x);
    this.burst('core', this.tex.spark, PRISM_SPECTRUM, p.x, p.y, 6, { speed: 420, dir: head, spread: 1.4, life: 320, size: 0.35, drag: 0.2, align: true });
  }

  /** Colour beam `j` lands: a glint of its colour, a small ring and a few sparks. */
  arrive(j: number): void {
    const b = this.plan.beams[j];
    const p = beamTip(this.plan, this.geo, j, b ? b.arriveAt : this.clock, this.c);
    if (!b || !p) return;
    this.spawn('core', this.tex.glow, whiten(b.color, 0.4), p.x, p.y, { dur: 200, from: 0.3, to: 0.9, a0: 0.9 });
    this.spawn('glow', this.tex.ring, b.color, p.x, p.y, { dur: 280, from: 0.2, to: 0.8, a0: 0.75 });
    const back = Math.atan2(-this.geo.dir.y, -this.geo.dir.x);
    this.burst('core', this.tex.spark, [b.color, whiten(b.color, 0.5)], p.x, p.y, 4, { speed: 360, dir: back, spread: 2.2, life: 280, size: 0.3, drag: 0.15, align: true });
  }

  /** Tier 3: the lights lock on: a snap of white and a tight ring on the target. */
  lock(): void {
    const d = this.geo.d;
    this.spawn('core', this.tex.glow, this.colors.core, d.x, d.y, { dur: 160, from: 0.6, to: 1.4, a0: 0.6 });
    this.spawn('glow', this.tex.ring, this.colors.accent, d.x, d.y, { dur: 220, from: (this.geo.radius * 3) / RING_D / this.scale, to: (this.geo.radius * 1.2) / RING_D / this.scale, a0: 0.7, ease: 'cubic' });
  }

  /** Tier 4: the fold begins: the crystal blazes (drawn in the frame) and a flare crosses it. */
  fold(): void {
    const p = this.geo.crystals[this.geo.crystals.length - 1];
    if (!p) return;
    this.flare(p.x, p.y, this.geo.crystalH * 10, 8 * this.scale, 0, 420, 0.7, this.colors.core);
  }

  /**
   * THE impact. Everything starts AT its peak so the first frame is the brightest: a flash over the portrait, a white
   * burst, a lens flare across it, a crisp ring, a ring split into the beams' colours (dispersion), and spectral sparks
   * sprayed on along the light. Tier 4 adds the blinding flash and the rainbow rings fading off the portrait.
   */
  impact(x: number, y: number, dir: Pt, radius: number, o: { tier: number; k: number; burst: number; flashAlpha: number; sparks: number; lance: boolean }): void {
    const S = this.scale;
    const fs = o.burst;
    const portrait = (radius * 2) / GLOW_PX / S;
    const ringR = (radius * 2) / RING_D / S;
    this.spawn('core', this.tex.glow, this.colors.core, x, y, { dur: 120, from: portrait * 0.8, to: portrait * 1.05, a0: 0.5 * o.flashAlpha });
    this.spawn('core', this.tex.glow, this.colors.core, x, y, { dur: 200, from: 0.8 * fs, to: Math.min(3, 2.1 * fs), a0: 0.85 * o.flashAlpha });
    this.spawn('glow', this.tex.glow, this.colors.accent, x, y, { dur: 460, from: 1.6 * fs, to: Math.min(6, 3.6 * fs), a0: 0.3 * o.flashAlpha });
    this.flare(x, y, radius * (4 + 1.5 * o.k), 9 * S, 0, 320, 0.85, this.colors.core);
    this.flare(x, y, radius * (2.6 + o.k), 6 * S, Math.atan2(dir.y, dir.x), 260, 0.6, this.colors.accent);
    this.spawn('core', this.tex.ring, this.colors.core, x, y, { dur: 300, from: ringR * 0.5, to: ringR * (1.5 + 0.4 * o.k), a0: 0.95 });
    // The ring of colour: one ring per beam colour, each a hair wider than the last (the impact is dispersed too).
    const hues = this.plan.beams.map((b) => b.color);
    // Three colours from across the beams (first, middle, last), so a six-colour ring is not all warm.
    const set = o.lance || !hues.length ? [] : [hues[0]!, hues[Math.floor((hues.length - 1) / 2)]!, hues[hues.length - 1]!];
    set.forEach((col, i) => {
      this.spawn('glow', this.tex.ring, col, x, y, { dur: 520, from: ringR * 0.6, to: ringR * (1.9 + 0.5 * o.k) * (1 + 0.05 * i), a0: 0.6 });
    });
    const head = Math.atan2(dir.y, dir.x);
    this.burst('core', this.tex.spark, PRISM_SPECTRUM, x, y, Math.round(o.sparks * 0.6), { speed: 900, dir: head, spread: 2, life: 520, size: 0.42, drag: 0.12, align: true });
    this.burst('core', this.tex.star, PRISM_SPECTRUM, x, y, Math.round(o.sparks * 0.4), { speed: 520, life: 640, size: 0.4, drag: 0.2, grav: 40, spin: 0.01 });
    if (o.tier >= 3) this.spawn('glow', this.tex.glow, this.colors.side, x, y, { dur: 900, from: 2.2 * fs, to: 2.8 * fs, a0: 0.2 });
    if (o.lance) {
      // TIER 4: blinding, then the rainbow rings fade off the portrait in spectrum order.
      this.spawn('core', this.tex.glow, this.colors.core, x, y, { dur: 220, from: portrait * 1.6, to: portrait * 2.2, a0: 0.6 * o.flashAlpha });
      this.spawn('glow', this.tex.glow, this.colors.core, x, y, { dur: 420, from: 2 * fs, to: Math.min(9, 5 * fs), a0: 0.45 * o.flashAlpha });
      const reach = (radius * 2 * this.c.ringReach) / RING_D / S;
      PRISM_SPECTRUM.forEach((col, i) => {
        // Spaced well apart (each its own ring, not one white band) and following one another off the portrait.
        this.spawn('glow', this.tex.ring, col, x, y, { dur: 1000, from: ringR * (0.8 + 0.05 * i), to: reach * (1 + 0.16 * i), a0: 0.9, delay: i * 55, ease: 'cubic' });
      });
      this.spawn('core', this.tex.ring, this.colors.core, x, y, { dur: 320, from: ringR * 0.7, to: reach * 0.9, a0: 0.55 });
      this.flare(x, y, radius * 7, 12 * S, 0, 520, 0.9, this.colors.core);
      this.burst('core', this.tex.spark, PRISM_SPECTRUM, x, y, Math.round(o.sparks * 0.5), { speed: 1300, life: 620, size: 0.5, drag: 0.1, align: true });
    }
  }

  /** A lens flare: the tapered bar `len` px long, `h` px tall, at `rot`. */
  private flare(x: number, y: number, len: number, h: number, rot: number, dur: number, a0: number, tint: number): void {
    const S = this.scale;
    const sx = len / LINE_W / S;
    const sy = (h / 16) / (len / LINE_W);
    this.spawn('core', this.tex.flare, tint, x, y, { dur, from: sx * 0.6, to: sx, a0, sy, rot, ease: 'quint' });
  }

  // ── the frame ──────────────────────────────────────────────────────────────────────────────────────────────

  protected override tick(dt: number): boolean {
    this.clock += dt;
    if (!this.own) return false;
    const p = this.plan;
    const t = this.clock;
    const fade = 1 - clamp01((t - p.fadeAt) / Math.max(1, this.c.beamFadeMs));
    const thin = 0.45 + 0.55 * fade;
    const S = this.scale;

    const ch = this.charge;
    if (ch) {
      const u = clamp01((t - p.chargeAt) / Math.max(1, p.fireAt - p.chargeAt));
      const out = clamp01((t - p.fireAt) / 220);
      const sc = (ch.r * (1.2 + 1.2 * u + 0.8 * out)) / GLOW_PX;
      ch.glow.scale.set(sc);
      ch.glow.alpha = 0.55 * easeInOutSine(u) * (1 - out);
      if (out >= 1) { this.release(ch.glow); this.charge = null; }
    }

    // Tier 4: how far the fold has gone (the crystal blazes, the lance swells).
    const foldK = p.fold ? clamp01((t - p.foldAt) / Math.max(1, p.impactAt - p.foldAt)) : 0;
    const lanceW = lanceWidth(p, t, this.c.lanceWidth * S);

    // ── the crystals ──
    for (let i = 0; i < this.crystals.length; i++) this.drawCrystal(i, t, dt, fade, foldK);

    // ── the white beams (striker to crystal) ──
    for (let i = 0; i < this.whites.length; i++) {
      const w = this.whites[i]!;
      const cr = p.crystals[i]!;
      const reach = whiteReach(p, i, t);
      if (reach <= 0 || fade <= 0) { this.hideBeam(w); continue; }
      const a = this.geo.a, q = this.geo.crystals[i]!;
      const tip = { x: a.x + (q.x - a.x) * reach, y: a.y + (q.y - a.y) * reach };
      const width = p.width * S * (1.15 + 1.1 * foldK) * thin;
      const shimmer = 0.92 + 0.08 * Math.sin(t * 0.047 + i * 2);
      this.drawBeam(w, a, tip, width, fade * shimmer, reach < 1, t - cr.fireAt);
      // The fringe: red on one side, blue on the other (the dispersion to come, already at its edges).
      const nx = -(tip.y - a.y), ny = tip.x - a.x, nl = Math.hypot(nx, ny) || 1;
      const off = width * 0.8;
      w.fringes.forEach((f, k) => {
        const sgn = k === 0 ? 1 : -1;
        const o = { x: (nx / nl) * off * sgn, y: (ny / nl) * off * sgn };
        this.place(f, { x: a.x + o.x, y: a.y + o.y }, { x: tip.x + o.x, y: tip.y + o.y }, width * 0.5, this.c.fringe * 0.7 * fade);
      });
    }

    // ── the colour beams (crystal to target) ──
    const n = this.beams.length;
    let landed = 0;
    for (let j = 0; j < n; j++) {
      const bm = this.beams[j]!;
      const b = p.beams[j]!;
      const tip = beamTip(p, this.geo, j, t, this.c, lanceW || this.c.lanceWidth * S);
      if (!tip || fade <= 0) { this.hideBeam(bm); continue; }
      const src = beamSource(p, this.geo, j, t, this.c.lanceWidth * S);
      const travelling = t < b.arriveAt;
      if (!travelling) landed++;
      const shimmer = 0.9 + 0.1 * Math.sin(t * 0.052 + j * 1.7);
      // Folded colours thin to lines along the lance's edges.
      const width = p.width * S * (1 - 0.45 * foldK) * thin;
      this.drawBeam(bm, src, tip, width, fade * shimmer, travelling, t - b.leaveAt);
      if (bm.pool) {
        // The pool of light where it lands (a stage light on the floor). It grows in as it lands, and merges into
        // the lance's white in the fold.
        const inK = clamp01((t - b.arriveAt) / 120);
        const pr = this.geo.radius * (p.sweep ? 1.5 : 1.15);
        bm.pool.visible = inK > 0;
        bm.pool.position.set(tip.x, tip.y);
        bm.pool.scale.set((pr * 2 * (0.7 + 0.3 * inK)) / GLOW_PX);
        bm.pool.alpha = this.c.poolAlpha * inK * fade * (1 - foldK) * (p.sweep ? 1.15 : 1);
      }
    }

    // ── the lance (Tier 4) ──
    if (this.lance) {
      const src = this.geo.crystals[this.geo.crystals.length - 1]!;
      if (lanceW > 0.2 && fade > 0) this.drawBeam(this.lance, src, this.geo.d, lanceW * thin, Math.min(1, 0.4 + foldK) * fade, false, t);
      else this.hideBeam(this.lance);
    }

    // ── the hot spot on the target: brighter with each colour that lands, blinding in the fold ──
    if (this.hot) {
      const d = this.geo.d;
      const a = (n ? 0.22 * (landed / n) : 0) + 0.55 * foldK * foldK;
      this.hot.visible = a > 0.002 && fade > 0;
      this.hot.position.set(d.x, d.y);
      this.hot.scale.set((this.geo.radius * (1.1 + 0.9 * foldK)) / GLOW_PX * 2);
      this.hot.alpha = Math.min(0.9, a) * fade;
    }
    return fade > 0 || t < p.fadeAt;
  }

  /** One crystal of light: the turning bipyramid of edges, its vertex glints, the glow inside, the colours swimming. */
  private drawCrystal(i: number, t: number, dt: number, fade: number, foldK: number): void {
    const p = this.plan;
    const cr = this.crystals[i]!;
    const at = this.geo.crystals[i]!;
    const born = p.chargeAt + i * 70;
    const formU = clamp01((t - born) / Math.max(1, p.fireAt - p.chargeAt));
    const show = t >= born && fade > 0;
    for (const s of [cr.back, cr.halo, cr.inner, cr.heart, ...cr.edges, ...cr.glints, ...cr.caustics]) s.visible = show;
    if (!show) return;
    // It forms (an overshoot), then dissolves on the fade (opening up as it goes).
    const grow = easeOutBack(formU, 1.6) * (1 + 0.25 * (1 - fade));
    const H = this.geo.crystalH * grow * (1 + 0.12 * foldK);
    const R = H * 0.52;
    cr.kick = Math.max(0, cr.kick - dt / 420);
    cr.spin += dt * ((this.c.crystalSpin * Math.PI * 2) / 1000) * (1 + 5 * cr.kick * cr.kick + 3 * foldK);
    const split = p.crystals[i] ? clamp01((t - p.crystals[i]!.splitAt) / 160) : 0;
    // Its energy: pale while it forms, bright once it carries the light, blazing in the fold.
    const energy = (0.55 + 0.35 * split + 0.6 * cr.kick + 0.9 * foldK) * fade * Math.min(1, formU * 1.6);
    const tilt = 0.42;
    const ct = Math.cos(tilt), st = Math.sin(tilt);
    const { vx, vy, vz } = this;
    const put = (k: number, x: number, y: number, z: number): void => {
      const cs = Math.cos(cr.spin), sn = Math.sin(cr.spin);
      const rx = x * cs + z * sn, rz = -x * sn + z * cs;
      vx[k] = at.x + rx; vy[k] = at.y + y * ct - rz * st; vz[k] = y * st + rz * ct;
    };
    put(0, 0, -H, 0);
    put(1, 0, H * 0.92, 0);
    for (let g = 0; g < GIRDLE; g++) { const a = (g / GIRDLE) * Math.PI * 2; put(2 + g, Math.cos(a) * R, -H * 0.14, Math.sin(a) * R); }
    const S = this.scale;
    const edgeW = 1.7 * S;
    for (let e = 0; e < EDGES.length; e++) {
      const [ia, ib] = EDGES[e]!;
      const z = (vz[ia]! + vz[ib]!) * 0.5;
      const front = clamp01(0.5 + z / Math.max(1, R * 1.4));
      this.place(cr.edges[e]!, { x: vx[ia]!, y: vy[ia]! }, { x: vx[ib]!, y: vy[ib]! }, edgeW * (0.8 + 0.5 * front), energy * (0.28 + 0.72 * front));
    }
    for (let g = 0; g < cr.glints.length; g++) {
      const s = cr.glints[g]!;
      const front = clamp01(0.5 + vz[g]! / Math.max(1, R * 1.2));
      const tw = 0.6 + 0.4 * Math.sin(t * 0.021 + g * 2.1);
      s.position.set(vx[g]!, vy[g]!);
      s.scale.set((H / 60) * (0.35 + 0.45 * front * front) * (1 + cr.kick));
      s.rotation = 0;
      s.alpha = energy * front * front * tw;
    }
    cr.halo.position.set(at.x, at.y); cr.halo.scale.set((H * 5.2) / GLOW_PX); cr.halo.alpha = 0.32 * energy;
    cr.inner.position.set(at.x, at.y); cr.inner.scale.set((R * 2.6) / GLOW_PX, (H * 2.1) / GLOW_PX); cr.inner.alpha = 0.5 * energy;
    cr.heart.position.set(at.x, at.y); cr.heart.scale.set((H * (0.7 + 1.6 * foldK)) / GLOW_PX); cr.heart.alpha = Math.min(1, 0.38 * energy + 0.5 * foldK);
    // A faint dark backing (normal blend) so the light reads on a bright board too.
    cr.back.position.set(at.x, at.y); cr.back.scale.set((H * 3.4) / GLOW_PX); cr.back.alpha = 0.2 * Math.min(1, energy) * fade;
    // The dispersed light swimming inside it (only once it has split the white).
    for (let k = 0; k < cr.caustics.length; k++) {
      const s = cr.caustics[k]!;
      const a = cr.spin * 1.3 + (k / cr.caustics.length) * Math.PI * 2;
      s.position.set(at.x + Math.cos(a) * R * 0.45, at.y + Math.sin(a * 1.4) * H * 0.35);
      s.scale.set((H * 0.75) / GLOW_PX);
      s.alpha = 0.6 * split * energy * (1 - foldK);
    }
  }

  /** Halo, body, core along a segment, its tip glowing while it travels, photons running down it. */
  private drawBeam(b: Beam, from: Pt, to: Pt, width: number, alpha: number, travelling: boolean, age: number): void {
    this.place(b.halo, from, to, width * this.c.beamGlow, 0.3 * alpha);
    this.place(b.body, from, to, width, 0.85 * alpha);
    this.place(b.core, from, to, width * this.c.beamCore, alpha);
    b.tip.visible = alpha > 0.01;
    b.tip.position.set(to.x, to.y);
    b.tip.scale.set((width * (travelling ? 7 : 4.5)) / GLOW_PX);
    b.tip.alpha = (travelling ? 0.95 : 0.5) * alpha;
    const len = Math.hypot(to.x - from.x, to.y - from.y);
    const np = b.photons.length;
    for (let k = 0; k < np; k++) {
      const s = b.photons[k]!;
      // Each photon crosses the beam in ~300 ms (light running down it), spaced evenly.
      const u = ((age / 300) + k / np) % 1;
      s.visible = len > 4 && alpha > 0.01;
      s.position.set(from.x + (to.x - from.x) * u, from.y + (to.y - from.y) * u);
      s.rotation = Math.atan2(to.y - from.y, to.x - from.x);
      s.scale.set((width * 1.6) / 32, (width * 0.7) / 32);
      s.alpha = alpha * Math.sin(Math.PI * u) * 0.9;
    }
  }

  /** Stretch a line sprite from `a` to `b`, `w` px wide (its bright band), at `alpha`. */
  private place(s: Sprite, a: Pt, b: Pt, w: number, alpha: number): void {
    const dx = b.x - a.x, dy = b.y - a.y;
    const len = Math.hypot(dx, dy);
    s.visible = len > 0.5 && alpha > 0.004;
    if (!s.visible) return;
    s.position.set((a.x + b.x) / 2, (a.y + b.y) / 2);
    s.rotation = Math.atan2(dy, dx);
    // The bar's feathered ends overhang a little so the joins at the crystal and the target stay bright.
    s.scale.set((len + w * 0.8) / LINE_W, w / LINE_CORE);
    s.alpha = alpha;
  }

  private hideBeam(b: Beam): void {
    for (const s of [b.halo, b.body, b.core, b.tip, ...b.photons, ...b.fringes]) s.visible = false;
    if (b.pool) b.pool.visible = false;
  }

  /** Every persistent sprite of a beam, for the cleanup. */
  private beamSprites(b: Beam): Sprite[] { return [b.halo, b.body, b.core, b.tip, ...b.photons, ...b.fringes, ...(b.pool ? [b.pool] : [])]; }

  /** Live counts (tests and the capture rig). */
  get liveBeams(): number { return this.beams.filter((b) => b.body.visible).length + this.whites.filter((b) => b.body.visible).length; }
  get liveCrystals(): number { return this.crystals.filter((c) => c.heart.visible).length; }

  /** Hand a persistent sprite back to the pool (the pool only takes back a sprite that is showing). */
  private release(s: Sprite): void { s.visible = true; this.give(s); }

  protected override clearOwn(): void {
    for (const cr of this.crystals) for (const s of [cr.back, cr.halo, cr.inner, cr.heart, ...cr.edges, ...cr.glints, ...cr.caustics]) this.release(s);
    for (const b of [...this.whites, ...this.beams, ...(this.lance ? [this.lance] : [])]) for (const s of this.beamSprites(b)) this.release(s);
    if (this.hot) this.release(this.hot);
    if (this.charge) this.release(this.charge.glow);
    this.crystals.length = 0; this.whites.length = 0; this.beams.length = 0;
    this.lance = null; this.hot = null; this.charge = null; this.own = false;
  }
}

