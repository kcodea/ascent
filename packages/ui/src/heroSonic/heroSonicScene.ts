/**
 * THE SOUND BARRIER SCENE: everything the Sound Barrier draws in Pixi, on the shared pooled scene
 * (`../heroAttack/fxPool.ts`), so it runs (and is tested) headless. `heroSonic.ts` mounts `root` on the above-portrait
 * overlay and feeds `update(dt)`.
 *
 * The subject is SOUND MADE VISIBLE, drawn as light, never as a prop:
 *  - The BREATH: thin rings of air contract onto the striker while fine motes stream in (the hero drawing breath).
 *  - A PRESSURE RING: an arc wavefront centred on the striker that grows as it travels. Each is a stack of ARC BANDS
 *    (one mesh strip each, see `ArcBand`): a dark, soft band of refracted air trailing just inside it (normal blend),
 *    a blue halo, a thin white leading edge, and fainter echo fronts behind it (the compression train).
 *  - THE AIR RIPPLES where a ring lands: refraction doublets (a bright ring with a dark ring hugging its inside) that
 *    expand off the struck portrait, which is the closest a DOM board under a canvas gets to warped air. The runner adds
 *    the portrait's jelly wobble and the camera shudder.
 *  - Tier 2's VAPOUR CONE: a shock shell bursting off the striker, a faint striated feather of vapour behind a crisp
 *    bright leading edge, with fine radial streaks; then the LIGHT (a white flash) and, a beat later, THE THUMP.
 *
 * Perf: every band is a MeshSimple of `2 * (SEG + 1)` vertices (under Pixi's 100-vertex batch limit), its vertex array
 * rewritten in place per frame, its UVs and the shared indices built once; bands and sprites are pooled with hard caps,
 * and nothing allocates per frame.
 */
import { MeshSimple, type Container, type Sprite, type Texture } from 'pixi.js';
import type { HeroArcanaTextures } from '../heroArcana/heroArcanaScene';
import { clamp01, easeInOutSine, easeOutCubic, easeOutQuint, whiten, type Pt } from '../heroAttack/easing';
import { FxPool, type FxLayer } from '../heroAttack/fxPool';
import { waveAt } from './heroSonicConfig';

export interface HeroSonicTextures extends HeroArcanaTextures {
  /** A ring's soft blue halo (a bell across the band; tapers along the arc). */
  waveGlow: Texture;
  /** A ring's thin white edge. */
  waveCore: Texture;
  /** The dark refracted air behind a ring (a wide soft band). */
  waveShade: Texture;
  /** The vapour cone's shock shell (a feather rising to a crisp leading edge, striated). */
  shell: Texture;
}

export interface SonicColors { wave: number; core: number; shade: number; vapour: number; side: number }

export interface SonicLook {
  /** Echo fronts trailing each ring (0..3). */
  echoes: number;
  /** Opacity of the dark refracted band. */
  shade: number;
  /** Motes drawn in on the breath. */
  motes: number;
  /** A ripple's life, and how far it spreads (in struck radii). */
  rippleMs: number;
  rippleReach: number;
  /** Peak opacity of the light flash and the impact flashes. */
  flash: number;
}

/** Hard caps on what is alive at once. */
export const MAX_SONIC_SPRITES = 200;
export const MAX_SONIC_BANDS = 56;
/** Segments per arc band (2 * (SEG + 1) vertices: under Pixi's 100-vertex batch limit). */
export const BAND_SEG = 28;
const GLOW_PX = 128;
const RING_PX = 160;
const STAR_PX = 48;
const STREAK_PX = 64;
const SPARK_PX = 32;

// ── the arc band ─────────────────────────────────────────────────────────────────────────────────────────────

let sharedIdx: Uint32Array | null = null;
function bandIndices(): Uint32Array {
  if (sharedIdx) return sharedIdx;
  const idx = new Uint32Array(BAND_SEG * 6);
  for (let j = 0; j < BAND_SEG; j++) { const a = j * 2; idx.set([a, a + 1, a + 2, a + 1, a + 3, a + 2], j * 6); }
  sharedIdx = idx;
  return idx;
}
const uvCache: Record<'arc' | 'full', Float32Array | null> = { arc: null, full: null };
function bandUvs(full: boolean): Float32Array {
  const key = full ? 'full' : 'arc';
  const hit = uvCache[key];
  if (hit) return hit;
  const u = new Float32Array((BAND_SEG + 1) * 4);
  for (let j = 0; j <= BAND_SEG; j++) {
    const x = full ? 0.5 : j / BAND_SEG; // a full ring samples the untapered middle column
    u[j * 4] = x; u[j * 4 + 1] = 0; u[j * 4 + 2] = x; u[j * 4 + 3] = 1;
  }
  uvCache[key] = u;
  return u;
}

/**
 * An ANNULAR SECTOR drawn as one textured strip: centre, radius, the heading it is centred on, the half angle and the
 * radial width. `u` runs along the arc, `v` from the inner edge (0) to the outer (1).
 */
export class ArcBand {
  readonly mesh: MeshSimple;
  private readonly v: Float32Array;
  busy = false;

  constructor(parent: Container, texture: Texture, blend: 'normal' | 'add', readonly full: boolean, readonly layer: FxLayer) {
    // Each mesh owns a COPY of the UVs (Pixi may wrap a geometry's arrays in its own buffers).
    this.mesh = new MeshSimple({ texture, vertices: new Float32Array((BAND_SEG + 1) * 4), uvs: bandUvs(full).slice(), indices: bandIndices() });
    this.mesh.blendMode = blend;
    this.mesh.alpha = 0;
    this.mesh.visible = false;
    parent.addChild(this.mesh);
    this.v = this.mesh.vertices as Float32Array;
  }

  draw(cx: number, cy: number, r: number, head: number, half: number, width: number, alpha: number): void {
    if (!(alpha > 0.002) || !(r > 0) || !(width > 0)) { this.mesh.visible = false; return; }
    const ri = Math.max(0, r - width / 2), ro = r + width / 2;
    const h = this.full ? Math.PI : Math.min(Math.PI, half);
    const v = this.v;
    for (let j = 0; j <= BAND_SEG; j++) {
      const a = head - h + (2 * h * j) / BAND_SEG;
      const c = Math.cos(a), s = Math.sin(a);
      v[j * 4] = cx + c * ri; v[j * 4 + 1] = cy + s * ri;
      v[j * 4 + 2] = cx + c * ro; v[j * 4 + 3] = cy + s * ro;
    }
    this.mesh.alpha = Math.min(1, alpha);
    this.mesh.visible = true;
  }

  hide(): void { this.mesh.visible = false; this.mesh.alpha = 0; }
}

// ── the scene's own objects ──────────────────────────────────────────────────────────────────────────────────

interface Breath {
  a: Pt; ar: number; age: number; dur: number; k: number;
  rings: [ArcBand, ArcBand][];
  motes: { s: Sprite; ang: number; r0: number; delay: number }[];
  glow: Sprite | null;
}

interface Ring {
  a: Pt; head: number; dist: number; ar: number; radius: number; flightMs: number; span: number; thick: number; age: number;
  shade: ArcBand; glow: ArcBand; core: ArcBand; echoes: ArcBand[];
}

interface Ripple { c: Pt; r0: number; r1: number; w: number; age: number; dur: number; delay: number; a0: number; core: ArcBand; dark: ArcBand }

interface Cone {
  a: Pt; head: number; ar: number; reach: number; spread: number; age: number; dur: number;
  shell: ArcBand; edge: ArcBand; dark: ArcBand; streaks: { s: Sprite; off: number; len: number }[];
}

export class HeroSonicScene extends FxPool {
  private bands: ArcBand[] = [];
  private breath: Breath | null = null;
  private rings: Ring[] = [];
  private ripples: Ripple[] = [];
  private cone: Cone | null = null;

  constructor(private readonly tex: HeroSonicTextures, private readonly colors: SonicColors, private readonly look: SonicLook, scale = 1, seed = 1) {
    super('heroSonic', [tex.glow, tex.ring, tex.star, tex.spark, tex.streak, tex.waveGlow, tex.waveCore, tex.waveShade, tex.shell], scale, seed, MAX_SONIC_SPRITES);
  }

  /** Bands drawing now. */
  get liveBands(): number { let n = 0; for (const b of this.bands) if (b.busy) n++; return n; }
  /** Bands ever built (the pool's size). */
  get pooledBands(): number { return this.bands.length; }
  get breathing(): boolean { return this.breath !== null; }
  get ringsInFlight(): number { return this.rings.length; }
  get coneOn(): boolean { return this.cone !== null; }

  private band(layer: FxLayer, t: Texture, full: boolean, tint: number): ArcBand | null {
    if (this.destroyed) return null;
    let b = this.bands.find((x) => !x.busy && x.full === full && x.layer === layer) ?? null;
    if (!b) {
      if (this.bands.length >= MAX_SONIC_BANDS) return null;
      b = new ArcBand(this.layers[layer], t, layer === 'glow' || layer === 'core' ? 'add' : 'normal', full, layer);
      this.bands.push(b);
    }
    b.mesh.texture = t;
    b.mesh.tint = tint;
    b.busy = true;
    return b;
  }

  /** Overlay px to the pool's stage-scale-1 units (`spawn` folds the stage scale back in). */
  private u(px: number): number { return px / (this.scale || 1); }

  private drop(b: ArcBand | null): void { if (b) { b.busy = false; b.hide(); } }

  // ── the beats ───────────────────────────────────────────────────────────────────────────────────────────────

  /**
   * The hero DRAWS A BREATH over `durMs`: `k` (0 small, 1 big) thin rings of air contract onto its rim one after another,
   * fine motes stream in on a slight spiral, and a cool glow swells at the hero toward the release.
   */
  startBreath(a: Pt, ar: number, durMs: number, k: number): void {
    if (this.breath) return;
    const n = k > 0.5 ? 3 : 2;
    const rings: [ArcBand, ArcBand][] = [];
    for (let i = 0; i < n; i++) {
      const g = this.band('glow', this.tex.waveGlow, true, this.colors.wave);
      const c = this.band('core', this.tex.waveCore, true, this.colors.core);
      if (g && c) rings.push([g, c]); else { this.drop(g); this.drop(c); }
    }
    const motes: Breath['motes'] = [];
    const m = Math.max(0, Math.round(this.look.motes * (0.7 + 0.3 * k)));
    for (let i = 0; i < m; i++) {
      const s = this.take('core', this.tex.spark, i % 3 ? this.colors.wave : this.colors.core);
      if (!s) break;
      s.alpha = 0;
      motes.push({ s, ang: (i / m) * Math.PI * 2 + this.rnd() * 0.4, r0: 1.7 + this.rnd() * 1.1, delay: this.rnd() * 0.45 });
    }
    const glow = this.take('glow', this.tex.glow, this.colors.wave);
    if (glow) { glow.alpha = 0; glow.position.set(a.x, a.y); }
    this.breath = { a, ar, age: 0, dur: Math.max(1, durMs), k, rings, motes, glow };
  }

  private endBreath(): void {
    const b = this.breath;
    if (!b) return;
    for (const [g, c] of b.rings) { this.drop(g); this.drop(c); }
    for (const m of b.motes) this.give(m.s);
    this.give(b.glow);
    this.breath = null;
  }

  /**
   * A pressure ring leaves the striker at `a` toward `d`. `age0` = ms already elapsed (a late frame). The release puffs
   * a ring of air off the hero's rim.
   */
  launch(a: Pt, d: Pt, o: { ar: number; radius: number; flightMs: number; span: number; thick: number; big: boolean; age0?: number }): void {
    this.endBreath();
    const S = this.scale;
    const dist = Math.hypot(d.x - a.x, d.y - a.y) || 1;
    const head = Math.atan2(d.y - a.y, d.x - a.x);
    const c = this.colors;
    const shade = this.band('under', this.tex.waveShade, false, c.shade);
    const glow = this.band('glow', this.tex.waveGlow, false, c.wave);
    const core = this.band('core', this.tex.waveCore, false, c.core);
    if (!shade || !glow || !core) { this.drop(shade); this.drop(glow); this.drop(core); return; }
    const echoes: ArcBand[] = [];
    for (let i = 0; i < Math.min(3, Math.round(this.look.echoes)); i++) {
      const e = this.band('glow', this.tex.waveCore, false, whiten(c.wave, 0.3));
      if (e) echoes.push(e);
    }
    this.rings.push({ a, head, dist, ar: o.ar, radius: o.radius, flightMs: o.flightMs, span: o.span, thick: o.thick, age: Math.max(0, o.age0 ?? 0), shade, glow, core, echoes });
    // The release: a pale pop at the rim facing the target, and a thin ring of air off the whole hero.
    const rim = { x: a.x + Math.cos(head) * o.ar, y: a.y + Math.sin(head) * o.ar };
    this.spawn('glow', this.tex.glow, c.wave, rim.x, rim.y, { dur: 220, from: (50 * o.thick) / GLOW_PX, to: (140 * o.thick) / GLOW_PX, a0: 0.55, mode: 'punch', peakAt: 0.12 });
    this.ripple(a, o.ar * 1.0, o.ar * (1.35 + 0.15 * o.thick), 6 * S, 300, 0, 0.55);
  }

  /** Tier 2: the VAPOUR CONE bursts off the striker toward `d` over `durMs`, reaching `reach` striker radii. */
  burstCone(a: Pt, d: Pt, ar: number, o: { durMs: number; reach: number; spread: number; streaks: number }): void {
    const c = this.colors;
    const head = Math.atan2(d.y - a.y, d.x - a.x);
    const shell = this.band('glow', this.tex.shell, false, c.vapour);
    const edge = this.band('core', this.tex.waveCore, false, c.core);
    const dark = this.band('under', this.tex.waveShade, false, c.shade);
    if (!shell || !edge || !dark) { this.drop(shell); this.drop(edge); this.drop(dark); return; }
    const streaks: Cone['streaks'] = [];
    const n = Math.max(0, Math.min(16, Math.round(o.streaks)));
    for (let i = 0; i < n; i++) {
      const s = this.take('core', this.tex.streak, whiten(c.vapour, 0.4));
      if (!s) break;
      s.alpha = 0;
      streaks.push({ s, off: (n === 1 ? 0 : i / (n - 1) - 0.5) * o.spread * 1.55 + (this.rnd() - 0.5) * 0.06, len: 0.32 + this.rnd() * 0.22 });
    }
    this.cone = { a, head, ar, reach: o.reach, spread: o.spread, age: 0, dur: Math.max(1, o.durMs), shell, edge, dark, streaks };
    // The breath let go: a white flash on the hero.
    this.spawn('glow', this.tex.glow, c.vapour, a.x, a.y, { dur: 300, from: this.u(ar * 1.6) / GLOW_PX, to: this.u(ar * 3.4) / GLOW_PX, a0: 0.6, mode: 'punch', peakAt: 0.1 });
    this.spawn('core', this.tex.star, c.core, a.x + Math.cos(head) * ar, a.y + Math.sin(head) * ar, { dur: 200, from: 30 / STAR_PX, to: 110 / STAR_PX, a0: 0.9, mode: 'punch', peakAt: 0.15, rot: head });
  }

  /** The air ripples on the struck face: `n` refraction doublets expanding off its rim, a soft flash on it. A tick or the impact. */
  hit(d: Pt, radius: number, head: number, o: { strength: number; ripples: number; flash?: number }): void {
    const S = this.scale;
    const c = this.colors;
    const P = o.strength;
    this.spawn('glow', this.tex.glow, c.wave, d.x, d.y, { dur: 260, from: this.u(radius * 1.4) / GLOW_PX, to: this.u(radius * (2 + 0.6 * P)) / GLOW_PX, a0: (o.flash ?? 0.45) * this.look.flash, mode: 'punch', peakAt: 0.1, follow: true });
    for (let i = 0; i < o.ripples; i++) {
      this.ripple(d, radius * (0.85 + 0.05 * i), radius * (1 + this.look.rippleReach * P * (1 - 0.14 * i)), (8 + 4 * P) * S, this.look.rippleMs * (0.85 + 0.15 * P), i * 85, 0.95 - 0.12 * i);
    }
    // A fine spray of air streaks pushed on through along the blow.
    const n = Math.round(4 + 4 * P);
    for (let i = 0; i < n; i++) {
      const a = head + (this.rnd() - 0.5) * 1.5;
      const sp = (420 + this.rnd() * 380) * P;
      this.spawn('core', this.tex.streak, i % 2 ? c.core : c.wave, d.x + Math.cos(a) * radius * 0.6, d.y + Math.sin(a) * radius * 0.6, {
        dur: 260 + this.rnd() * 140, from: 26 / STREAK_PX, to: 10 / STREAK_PX, a0: 0.8, sy: 0.35, ease: 'cubic',
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, drag: 0.05, align: true,
      });
    }
  }

  /** Tier 2: the LIGHT lands first. A white flash fills the face and a hard ring snaps out; no sound yet, no ripples. */
  light(d: Pt, radius: number): void {
    const c = this.colors;
    const F = this.look.flash;
    this.spawn('glow', this.tex.glow, c.core, d.x, d.y, { dur: 320, from: this.u(radius * 2.2) / GLOW_PX, to: this.u(radius * 3.4) / GLOW_PX, a0: F, mode: 'punch', peakAt: 0.08, follow: true });
    this.spawn('core', this.tex.glow, c.core, d.x, d.y, { dur: 200, from: this.u(radius * 1.2) / GLOW_PX, to: this.u(radius * 1.8) / GLOW_PX, a0: F * 0.9, mode: 'punch', peakAt: 0.06, follow: true });
    this.spawn('glow', this.tex.ring, c.wave, d.x, d.y, { dur: 260, from: this.u(radius * 2.2) / RING_PX, to: this.u(radius * 3.2) / RING_PX, a0: 0.7, ease: 'cubic' });
  }

  /** THE impact. Tier 1: the second ring's ripples, harder. Tier 2: THE THUMP, a heavy pressure wave off the face. */
  impact(d: Pt, radius: number, head: number, o: { big: boolean; ripples: number }): void {
    const c = this.colors;
    const S = this.scale;
    this.hit(d, radius, head, { strength: o.big ? 1.6 : 1.15, ripples: o.ripples, flash: o.big ? 0.5 : 0.6 });
    this.spawn('core', this.tex.star, c.core, d.x, d.y, { dur: 240, from: this.u(radius * 0.6) / STAR_PX, to: this.u(radius * (o.big ? 1.7 : 1.2)) / STAR_PX, a0: 0.85, mode: 'punch', peakAt: 0.12, rot: head, follow: true });
    if (o.big) {
      // The pressure front: one wide dark-edged shell of air thrown off the whole portrait.
      this.ripple(d, radius * 1.0, radius * 3.2, 22 * S, 520, 0, 0.8);
      this.spawn('under', this.tex.glow, c.shade, d.x, d.y, { dur: 420, from: this.u(radius * 2.4) / GLOW_PX, to: this.u(radius * 3.6) / GLOW_PX, a0: 0.35, mode: 'punch', peakAt: 0.1 });
      this.burst('core', this.tex.spark, [c.core, c.wave, whiten(c.wave, 0.5)], d.x, d.y, 14, { speed: 620, life: 420, size: 0.5, drag: 0.04 });
    }
  }

  /** One refraction doublet: a bright thin ring with a dark ring hugging its inside, expanding `r0` to `r1`. */
  private ripple(c: Pt, r0: number, r1: number, w: number, dur: number, delay: number, a0: number): void {
    const core = this.band('core', this.tex.waveCore, true, this.colors.core);
    const dark = this.band('under', this.tex.waveShade, true, this.colors.shade);
    if (!core || !dark) { this.drop(core); this.drop(dark); return; }
    this.ripples.push({ c, r0, r1, w, age: 0, dur: Math.max(1, dur), delay, a0, core, dark });
  }

  // ── the clock ───────────────────────────────────────────────────────────────────────────────────────────────

  protected override tick(dt: number): boolean {
    const S = this.scale;
    const b = this.breath;
    if (b) {
      b.age += dt;
      const u = clamp01(b.age / b.dur);
      // Rings of air pulled in onto the rim, one after another.
      b.rings.forEach(([g, cr], i) => {
        const st = i * 0.22, w = clamp01((u - st) / 0.6);
        const r = b.ar * (2.5 - 1.45 * easeInOutSine(w));
        // The last ring pulled in CLINGS to the rim (the breath held) until the release instead of fading.
        const env = i === b.rings.length - 1 && w > 0.5 ? Math.max(Math.sin(Math.PI * w), 0.75) : Math.sin(Math.PI * w);
        const al = env * (0.55 + 0.25 * b.k);
        g.draw(b.a.x, b.a.y, r, 0, Math.PI, 26 * S, al * 0.8);
        cr.draw(b.a.x, b.a.y, r, 0, Math.PI, 7 * S, al);
      });
      // Motes streaming in on a slight spiral, quickening as they fall.
      for (const m of b.motes) {
        const w = clamp01((u - m.delay) / Math.max(0.2, 1 - m.delay - 0.05));
        if (w <= 0 || w >= 1) { m.s.alpha = 0; continue; }
        const e = w * w;
        const r = b.ar * (m.r0 - (m.r0 - 1) * e);
        const ang = m.ang + 0.9 * e;
        m.s.position.set(b.a.x + Math.cos(ang) * r, b.a.y + Math.sin(ang) * r);
        m.s.scale.set(((5 + 4 * e) * S) / SPARK_PX);
        m.s.alpha = 0.85 * Math.min(1, w * 4) * (1 - Math.pow(w, 6));
      }
      if (b.glow) {
        b.glow.scale.set((b.ar * (1.9 + 0.5 * u)) / GLOW_PX);
        b.glow.alpha = (0.25 + 0.25 * b.k) * easeInOutSine(u);
      }
    }
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const g = this.rings[i]!;
      g.age += dt;
      const f = waveAt(g.age, g.flightMs, g.dist, g.ar, g.radius, g.span);
      if (f.alpha <= 0 && g.age > g.flightMs) {
        this.drop(g.shade); this.drop(g.glow); this.drop(g.core); for (const e of g.echoes) this.drop(e);
        this.rings.splice(i, 1);
        continue;
      }
      const T = g.thick * S;
      // The dark refracted band trails just inside the bright edge; the halo and the edge on top.
      g.shade.draw(g.a.x, g.a.y, f.r - 15 * T, g.head, f.half * 1.02, 44 * T, f.alpha * this.look.shade);
      g.glow.draw(g.a.x, g.a.y, f.r, g.head, f.half, 52 * T, f.alpha);
      g.core.draw(g.a.x, g.a.y, f.r, g.head, f.half * 0.97, 11 * T, f.alpha);
      // The echo fronts: fainter, thinner, further back, never inside the striker.
      g.echoes.forEach((e, k) => {
        const off = [13, 28, 46][k]! * T;
        const r = f.r - off;
        e.draw(g.a.x, g.a.y, r, g.head, f.half * (0.93 - 0.05 * k), 8 * T, r > g.ar * 1.05 ? f.alpha * [0.6, 0.34, 0.16][k]! : 0);
      });
    }
    for (let i = this.ripples.length - 1; i >= 0; i--) {
      const q = this.ripples[i]!;
      if (q.delay > 0) { q.delay -= dt; if (q.delay > 0) continue; }
      q.age += dt;
      const u = clamp01(q.age / q.dur);
      const r = q.r0 + (q.r1 - q.r0) * easeOutQuint(u);
      const al = q.a0 * (1 - u) * (1 - u);
      const cx = q.c.x + this.fox, cy = q.c.y + this.foy;
      q.core.draw(cx, cy, r, 0, Math.PI, q.w * (1 - 0.4 * u), al);
      q.dark.draw(cx, cy, r - q.w * 1.4, 0, Math.PI, q.w * 3, al * 0.55 * this.look.shade / 0.3);
      if (u >= 1) { this.drop(q.core); this.drop(q.dark); this.ripples.splice(i, 1); }
    }
    const cn = this.cone;
    if (cn) {
      cn.age += dt;
      const k = clamp01(cn.age / cn.dur);
      if (k >= 1) this.endCone();
      else {
        const R = cn.ar * (1.05 + (cn.reach - 1.05) * easeOutCubic(k));
        const inner = cn.ar * 0.95;
        const fade = (1 - k) * (1 - k * 0.3);
        const born = clamp01(cn.age / 50);
        cn.shell.draw(cn.a.x, cn.a.y, (R + inner) / 2, cn.head, cn.spread, R - inner, fade * born * 0.95);
        cn.edge.draw(cn.a.x, cn.a.y, R - 3 * S, cn.head, cn.spread * 0.94, 10 * S, fade * born);
        // The shock front bends the air just ahead of it: a dark band hugging the outside of the bright edge.
        cn.dark.draw(cn.a.x, cn.a.y, R + 8 * S, cn.head, cn.spread * 0.96, 30 * S, fade * born * this.look.shade * 0.8);
        for (const st of cn.streaks) {
          const a = cn.head + st.off;
          const r0 = R * (1 - st.len), r1 = R - 6 * S;
          const L = Math.max(1, r1 - r0);
          st.s.position.set(cn.a.x + Math.cos(a) * (r0 + r1) / 2, cn.a.y + Math.sin(a) * (r0 + r1) / 2);
          st.s.rotation = a;
          st.s.scale.set(L / STREAK_PX, (3.2 * S) / (STREAK_PX / 3.5));
          st.s.alpha = 0.4 * fade * born;
        }
      }
    }
    return this.breath !== null || this.rings.length > 0 || this.ripples.length > 0 || this.cone !== null;
  }

  private endCone(): void {
    const cn = this.cone;
    if (!cn) return;
    this.drop(cn.shell); this.drop(cn.edge); this.drop(cn.dark);
    for (const s of cn.streaks) this.give(s.s);
    this.cone = null;
  }

  protected override clearOwn(): void {
    this.endBreath();
    for (const g of this.rings) { this.drop(g.shade); this.drop(g.glow); this.drop(g.core); for (const e of g.echoes) this.drop(e); }
    this.rings = [];
    for (const q of this.ripples) { this.drop(q.core); this.drop(q.dark); }
    this.ripples = [];
    this.endCone();
  }

  override destroy(): void {
    if (this.destroyed) return;
    super.destroy(); // the layers' children (the band meshes included) are destroyed with them
    this.bands = [];
  }
}
