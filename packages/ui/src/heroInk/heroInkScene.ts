/**
 * THE INKSTROKE SCENE: everything the Inkstroke draws in Pixi, on the shared pooled scene (`../heroAttack/fxPool.ts`), so
 * it runs (and is tested) headless. `heroInk.ts` mounts `root` on the above-portrait overlay and feeds `update(dt)`.
 *
 * THE BRUSHSTROKE is the subject: a textured strip mesh (`STROKE_PTS` x 2 vertices) laid along the stroke's bowed path
 * and REVEALED as the brush travels (the vertices and the UVs both stop at the brush, so the texture is never
 * stretched), under a wider blurred copy of the same profile tinted violet (the light bleeding round the ink). The ink
 * meshes sit in the bottom layer, under everything else, and ride the struck portrait's knock.
 *
 * Draw order, bottom to top: `under` (the stroke bleeds, additive, THEN the ink strokes, normal) | `glow` (additive: the
 * bead's light, the blooms' violet edges) | `body` (normal: drops, the bead, the flood, the slivers, the smoke) | `core`
 * (additive: the white cut's needle and its violet bloom, the flashes and the rim ring). So the flood covers the strokes inside the portrait,
 * and the white cut reads over the flood.
 *
 * Perf: six strip meshes made once per scene and reused; their buffers are rewritten only while a brush is moving.
 * Every sprite is pooled and bounded by `MAX_INK_SPRITES`; the textures are painted once per session.
 */
import { MeshSimple, type Sprite, type Texture } from 'pixi.js';
import type { HeroArcanaTextures } from '../heroArcana/heroArcanaScene';
import { clamp01, easeInOutSine, easeOutCubic, whiten, type Pt } from '../heroAttack/easing';
import { FxPool } from '../heroAttack/fxPool';
import { RibbonTrail } from '../heroAttack/ribbonTrail';
import { beadAt, beadEase, brushEase, strokePoint, type BeadPath, type InkStrokeGeo } from './heroInkConfig';
import { BLOOM_D, BRUSH_FILL, BRUSH_W, DISC_D, DROP_D, SLIVER_L, SMOKE_D, THIN_RING_D, THIN_RING_R } from './heroInkTextures';

export interface HeroInkTextures extends HeroArcanaTextures {
  brushInk: Texture;
  brushInk2: Texture;
  brushCut: Texture;
  cutGlow: Texture;
  brushGlow: Texture;
  inkDrop: Texture;
  inkBloom: Texture;
  inkBloom2: Texture;
  inkDisc: Texture;
  inkSmoke: Texture;
  sliverA: Texture;
  sliverB: Texture;
  sliverC: Texture;
  sliverD: Texture;
  thinRing: Texture;
}

export interface InkColors { ink: number; violet: number; light: number; cut: number; side: number }

export interface InkSceneLook {
  /** The violet bleed's peak opacity round the ink. */
  bleed: number;
  /** The bead's diameter at stage scale 1. */
  beadPx: number;
  /** Ink drops that spiral into the bead while it gathers. */
  gatherDrops: number;
  /** How long the black ink takes to fade once it starts. */
  inkFadeMs: number;
  /** How hard the shattered slivers fly (px/s at stage scale 1). */
  sliverSpeed: number;
}

/** Hard cap on sprites alive at once (Look 2's shatter peaks well under it). */
export const MAX_INK_SPRITES = 260;
/** Points along a stroke mesh (x 2 vertices: under Pixi's 100-vertex batch limit). */
export const STROKE_PTS = 24;
const GLOW_PX = 128;
/** How much wider the violet bleed is than the ink. */
const BLEED_WIDE = 1.4;
/** The white cut's violet bloom band, as a multiple of its own band. */
const CUT_BLOOM_WIDE = 2.4;
/** The brush's drawn span along the texture's U (the canvas keeps a small margin each end). */
const U0 = 10 / BRUSH_W, U1 = (BRUSH_W - 6) / BRUSH_W;
/** The bloom texture's ink reaches about this fraction of its half-size. */
const BLOOM_REACH = 0.82;

interface StrokeSlot {
  glow: MeshSimple; body: MeshSimple;
  gv: Float32Array; bv: Float32Array; guv: Float32Array; buv: Float32Array;
}

interface Stroke {
  slot: StrokeSlot;
  geo: InkStrokeGeo;
  age: number;
  dur: number;
  prog: number;
  fadeAt: number;
  fadeMs: number;
  white: boolean;
  tip: Sprite | null;
  done: boolean;
}

interface Gather { drops: Sprite[]; seeds: { a: number; d: number; s: number; spin: number }[]; bead: Sprite; halo: Sprite; ring: Sprite | null; x: number; y: number; r: number; age: number; dur: number }

interface Bead { path: BeadPath; age: number; dur: number; head: Sprite; halo: Sprite }

interface Bloom { s: Sprite; g: Sprite; x: number; y: number; size: number; delay: number; rot: number; spin: number; tint: number }

interface Flood {
  cx: number; cy: number; R: number; age: number; dur: number; hold: number;
  blooms: Bloom[]; disc: Sprite; halo: Sprite; rim: Sprite;
}

export class HeroInkScene extends FxPool {
  private readonly slots: StrokeSlot[] = [];
  private strokes: (Stroke | null)[] = [null, null, null];
  private gather: Gather | null = null;
  private bead: Bead | null = null;
  private trail: RibbonTrail | null = null;
  private trailGlow: RibbonTrail | null = null;
  private flood: Flood | null = null;

  constructor(private readonly tex: HeroInkTextures, private readonly colors: InkColors, private readonly look: InkSceneLook, scale = 1, seed = 1) {
    super('heroInk', [
      tex.glow, tex.ring, tex.star, tex.inkDrop, tex.inkBloom, tex.inkBloom2, tex.inkDisc, tex.inkSmoke,
      tex.sliverA, tex.sliverB, tex.sliverC, tex.sliverD, tex.thinRing,
    ], scale, seed, MAX_INK_SPRITES);
    // The two ink strokes: both bleeds first, then both inks (so a bleed never washes over the other stroke's ink).
    const g0 = this.mesh('under', tex.brushGlow, 'add'), g1 = this.mesh('under', tex.brushGlow, 'add');
    const b0 = this.mesh('under', tex.brushInk, 'normal'), b1 = this.mesh('under', tex.brushInk2, 'normal');
    // The white cut: its violet bloom, then the needle of light (hot white core), additive, over everything.
    const gc = this.mesh('core', tex.cutGlow, 'add'), bc = this.mesh('core', tex.brushCut, 'add');
    for (const [glow, body] of [[g0, b0], [g1, b1], [gc, bc]] as const) {
      this.slots.push({
        glow, body, gv: glow.vertices as Float32Array, bv: body.vertices as Float32Array,
        guv: glow.geometry.uvs as Float32Array, buv: body.geometry.uvs as Float32Array,
      });
    }
  }

  private mesh(layer: 'under' | 'core', t: Texture, blend: 'normal' | 'add'): MeshSimple {
    const idx = new Uint32Array((STROKE_PTS - 1) * 6);
    for (let j = 0; j < STROKE_PTS - 1; j++) { const a = j * 2; idx.set([a, a + 1, a + 2, a + 1, a + 3, a + 2], j * 6); }
    const m = new MeshSimple({ texture: t, vertices: new Float32Array(STROKE_PTS * 4), uvs: new Float32Array(STROKE_PTS * 4), indices: idx });
    m.blendMode = blend;
    m.autoUpdate = false;
    m.visible = false;
    m.alpha = 0;
    this.layers[layer].addChild(m);
    return m;
  }

  /** Strokes still on screen (drawing, holding or fading). */
  get liveStrokes(): number { return this.strokes.filter((s) => s && !s.done).length; }
  get gathering(): boolean { return this.gather !== null; }
  get beadFlying(): boolean { return this.bead !== null; }
  get flooded(): boolean { return this.flood !== null; }
  /** A stroke's drawn fraction (0..1; -1 = no stroke in that slot). Slot 2 is the white cut. */
  strokeProgress(i: number): number { const s = this.strokes[i]; return s && !s.done ? s.prog : -1; }

  // ── the gather ─────────────────────────────────────────────────────────────────────────────────────────────

  /** Ink drops spiral in from round the striker and pool into a growing bead, a violet light swelling under it. */
  startGather(at: Pt, radius: number, durMs: number): void {
    if (this.gather) return;
    const bead = this.take('body', this.tex.inkDrop, 0xffffff);
    const halo = this.take('glow', this.tex.glow, this.colors.violet);
    if (!bead || !halo) { this.give(bead); this.give(halo); return; }
    const n = Math.max(0, Math.min(24, Math.round(this.look.gatherDrops)));
    const drops: Sprite[] = [];
    const seeds: Gather['seeds'] = [];
    for (let i = 0; i < n; i++) {
      const s = this.take('body', this.tex.inkDrop, 0xffffff);
      if (!s) break;
      s.alpha = 0;
      drops.push(s);
      seeds.push({ a: (i / Math.max(1, n)) * Math.PI * 2 + this.rnd() * 0.5, d: 1.05 + this.rnd() * 0.9, s: 0.5 + this.rnd() * 0.6, spin: 1.6 + this.rnd() * 1.2 });
    }
    bead.alpha = 0; halo.alpha = 0;
    // A ring of violet light closing in with the drops (the pull of the gather).
    const ring = this.take('core', this.tex.thinRing, this.colors.violet);
    if (ring) ring.alpha = 0;
    this.gather = { drops, seeds, bead, halo, ring, x: at.x, y: at.y, r: radius, age: 0, dur: Math.max(1, durMs) };
  }

  private dropGather(): void {
    const g = this.gather;
    if (!g) return;
    for (const s of g.drops) this.give(s);
    this.give(g.bead); this.give(g.halo); this.give(g.ring);
    this.gather = null;
  }

  // ── the bead ───────────────────────────────────────────────────────────────────────────────────────────────

  /** The bead leaves the striker along `path`, a black streak edged in violet behind it. `age0` = ms already late. */
  launchBead(path: BeadPath, durMs: number, age0 = 0): void {
    this.dropGather();
    const head = this.take('body', this.tex.inkDrop, 0xffffff);
    const halo = this.take('glow', this.tex.glow, this.colors.violet);
    if (!head || !halo) { this.give(head); this.give(halo); return; }
    this.trailGlow ??= new RibbonTrail(this.layers.glow, this.tex.ribbonSoft, this.colors.violet, 'add');
    this.trail ??= new RibbonTrail(this.layers.body, this.tex.ribbonBody, this.colors.ink, 'normal');
    // A small kick of ink off the striker as the bead leaves.
    this.splatter(path.a, Math.atan2(path.c.y - path.a.y, path.c.x - path.a.x), 4, 0.55, 0.45);
    this.bead = { path, age: Math.max(0, age0), dur: Math.max(1, durMs), head, halo };
    this.drawBead();
  }

  private beadPos(ms: number): Pt { const b = this.bead!; return beadAt(b.path, beadEase(ms / b.dur)); }

  private drawBead(): void {
    const b = this.bead;
    if (!b) return;
    const S = this.scale;
    const p = this.beadPos(Math.min(b.age, b.dur));
    const k = (this.look.beadPx * S) / DROP_D;
    b.head.position.set(p.x, p.y); b.head.scale.set(k); b.head.alpha = 1;
    b.halo.position.set(p.x, p.y); b.halo.scale.set((this.look.beadPx * 3.2 * S) / GLOW_PX); b.halo.alpha = 0.55;
    const w = this.look.beadPx * 1.15 * S;
    this.trail?.draw((ms) => this.beadPos(ms), b.age, Math.min(110, b.dur * 0.55), w, 1);
    this.trailGlow?.draw((ms) => this.beadPos(ms), b.age, Math.min(130, b.dur * 0.65), w * 3, 0.55);
  }

  private dropBead(): void {
    const b = this.bead;
    if (!b) return;
    this.give(b.head); this.give(b.halo);
    this.trail?.hide(); this.trailGlow?.hide();
    this.bead = null;
  }

  // ── the strokes ────────────────────────────────────────────────────────────────────────────────────────────

  /**
   * A brushstroke: slot 0 / 1 the two ink strokes, slot 2 the white cut. It draws in `durMs`, holds, then fades over
   * `fadeMs` starting `fadeAt` ms after it began. `age0` = ms already late.
   */
  stroke(slot: 0 | 1 | 2, geo: InkStrokeGeo, durMs: number, fadeAt: number, fadeMs: number, age0 = 0): void {
    const sl = this.slots[slot];
    if (!sl || this.destroyed) return;
    if (slot !== 2 && this.bead) {
      // The bead lands and becomes the brush: a little press of ink where it touches down.
      const land = strokePoint(geo, 0);
      this.splatter(land, geo.ang + Math.PI, 5, 0.5, 0.5);
      this.dropBead();
    }
    const old = this.strokes[slot];
    if (old?.tip) this.give(old.tip);
    const white = slot === 2;
    const tip = this.take('core', this.tex.glow, white ? this.colors.cut : whiten(this.colors.violet, 0.35));
    if (tip) tip.alpha = 0;
    sl.body.tint = white ? this.colors.cut : 0xffffff;
    sl.glow.tint = this.colors.violet;
    this.strokes[slot] = { slot: sl, geo, age: Math.max(0, age0), dur: Math.max(1, durMs), prog: 0, fadeAt, fadeMs: Math.max(1, fadeMs), white, tip, done: false };
    this.drawStroke(this.strokes[slot]!);
  }

  /** Lay the strip meshes along the stroke up to `prog` (vertices and UVs, so the brush texture is revealed, not stretched). */
  private layStroke(st: Stroke): void {
    const { geo, slot } = st;
    const hb0 = geo.width / BRUSH_FILL / 2; // the band's half-height for the ink
    const flip = geo.flip;
    // While the brush is moving its leading edge narrows to a point (the cut to a needle), so the reveal never shows
    // a square cross-section of the texture.
    const head = st.prog < 1 ? (st.white ? 0.16 : 0.06) : 0;
    for (let j = 0; j < STROKE_PTS; j++) {
      const u = (st.prog * j) / (STROKE_PTS - 1);
      const p = strokePoint(geo, u);
      const nx = -p.ty, ny = p.tx;
      const f = head > 0 ? clamp01((st.prog - u) / head) : 1;
      const hb = hb0 * (st.white ? f : 0.3 + 0.7 * Math.sqrt(f));
      const hg = hb * (st.white ? CUT_BLOOM_WIDE : BLEED_WIDE);
      const o = j * 4;
      slot.bv[o] = p.x + nx * hb; slot.bv[o + 1] = p.y + ny * hb; slot.bv[o + 2] = p.x - nx * hb; slot.bv[o + 3] = p.y - ny * hb;
      slot.gv[o] = p.x + nx * hg; slot.gv[o + 1] = p.y + ny * hg; slot.gv[o + 2] = p.x - nx * hg; slot.gv[o + 3] = p.y - ny * hg;
      const tu = U0 + (U1 - U0) * u;
      // The bleed is the same blurred profile on a band BLEED_WIDE times wider: a soft halo past the ink's edges.
      const v0 = flip ? 1 : 0, v1 = flip ? 0 : 1;
      slot.buv[o] = tu; slot.buv[o + 1] = v0; slot.buv[o + 2] = tu; slot.buv[o + 3] = v1;
      slot.guv[o] = tu; slot.guv[o + 1] = v0; slot.guv[o + 2] = tu; slot.guv[o + 3] = v1;
    }
    for (const m of [slot.body, slot.glow]) {
      m.geometry.getBuffer('aPosition').update();
      m.geometry.getBuffer('aUV').update();
    }
  }

  private drawStroke(st: Stroke): void {
    const prev = st.prog;
    st.prog = brushEase(st.age / st.dur);
    if (st.prog !== prev || st.age === 0) this.layStroke(st);
    const fade = 1 - clamp01((st.age - st.fadeAt) / st.fadeMs);
    const { body, glow } = st.slot;
    const on = st.prog > 0.001 && fade > 0;
    body.visible = on; glow.visible = on;
    body.alpha = fade;
    // The bleed blooms as the brush passes and dies a little before the ink does.
    const bleedIn = clamp01(st.age / (st.dur * 0.6));
    const bleedOut = 1 - clamp01((st.age - st.fadeAt + st.fadeMs * 0.3) / (st.fadeMs * 0.7));
    glow.alpha = (st.white ? 0.85 : this.look.bleed) * bleedIn * bleedOut;
    // The ink rides the struck portrait's knock.
    body.position.set(this.fox, this.foy); glow.position.set(this.fox, this.foy);
    if (st.tip) {
      const p = strokePoint(st.geo, st.prog);
      st.tip.position.set(p.x + this.fox, p.y + this.foy);
      const live = 1 - clamp01((st.age - st.dur) / 90);
      st.tip.alpha = (st.white ? 1 : 0.75) * live * clamp01(st.age / 30);
      st.tip.scale.set((st.geo.width * (st.white ? 1.6 : 1.4)) / GLOW_PX);
      if (live <= 0) { this.give(st.tip); st.tip = null; }
    }
    if (fade <= 0) this.endStroke(st);
  }

  private endStroke(st: Stroke): void {
    st.done = true;
    st.slot.body.visible = false; st.slot.glow.visible = false;
    st.slot.body.alpha = 0; st.slot.glow.alpha = 0;
    if (st.tip) { this.give(st.tip); st.tip = null; }
  }

  /** Bring a stroke's fade forward (Look 2: the shatter clears the last of the ink). */
  fadeStroke(slot: 0 | 1 | 2, inMs: number, overMs: number): void {
    const st = this.strokes[slot];
    if (!st || st.done) return;
    const at = st.age + Math.max(0, inMs);
    if (at < st.fadeAt) { st.fadeAt = at; st.fadeMs = Math.max(1, overMs); }
  }

  // ── splatter, ticks and the impact ─────────────────────────────────────────────────────────────────────────

  /** Ink drops flung from `at` along `ang` (radians), stretched along their flight, falling. */
  private splatter(at: Pt, ang: number, n: number, speed = 1, size = 1): void {
    this.burst('body', this.tex.inkDrop, [0xffffff], at.x, at.y, n, {
      speed: 820 * speed, dir: ang, spread: 0.9, life: 650, size: (15 * size) / DROP_D, grav: 1150, drag: 0.45, align: true, to: 0.75, mode: 'hold',
    });
  }

  /** A stroke lands (a tick, or Look 1's impact): ink spatters off its end, and a violet ring and light on the face. */
  strike(geo: InkStrokeGeo, centre: Pt, radius: number, o: { drops: number; big: boolean; flash: number }): void {
    const end = strokePoint(geo, 1);
    this.splatter({ x: end.x + this.fox, y: end.y + this.foy }, geo.ang, o.drops, o.big ? 1.15 : 1, o.big ? 1.15 : 1);
    const c = this.colors;
    const S = this.scale;
    const R = radius / S;
    const k = o.big ? 1 : 0.6;
    this.spawn('core', this.tex.glow, c.violet, centre.x, centre.y, { dur: 300, from: (R * 1.6) / GLOW_PX, to: (R * 3.4 * k) / GLOW_PX, a0: 0.45 * o.flash * k + 0.1, mode: 'punch', peakAt: 0.12, follow: true });
    this.spawn('core', this.tex.thinRing, c.violet, centre.x, centre.y, { dur: o.big ? 420 : 300, from: (R * 1.0) / (THIN_RING_D * THIN_RING_R), to: (R * (o.big ? 1.55 : 1.3)) / (THIN_RING_D * THIN_RING_R), a0: o.big ? 0.75 : 0.45, ease: 'cubic' });
    if (o.big) {
      this.spawn('core', this.tex.glow, whiten(c.violet, 0.6), centre.x, centre.y, { dur: 200, from: (R * 1.2) / GLOW_PX, to: (R * 2.2) / GLOW_PX, a0: 0.5 * o.flash, mode: 'punch', peakAt: 0.1, follow: true });
      this.burst('core', this.tex.star, [c.light, c.violet, whiten(c.violet, 0.5)], centre.x, centre.y, 8, { speed: 520, life: 440, size: 0.32, drag: 0.1, grav: 300 });
    }
  }

  // ── Look 2: the flood, the cut, the shatter ────────────────────────────────────────────────────────────────

  /**
   * The ink blooms into the struck portrait like ink dropped in water: blots seep out of the stroke lines first, then
   * between them, each growing soft and lobed with violet light at its edge, and over the last half the whole portrait
   * soaks black (the disc fades up under the blooms). `durMs` to the full soak.
   */
  startFlood(centre: Pt, radius: number, strokes: readonly InkStrokeGeo[], count: number, durMs: number): void {
    if (this.flood || this.destroyed) return;
    const c = this.colors;
    const R = radius;
    const n = Math.max(0, Math.min(20, Math.round(count)));
    // Where the blooms start: along the strokes inside the portrait first, then scattered between them.
    const seeds: { x: number; y: number; delay: number }[] = [];
    const along = Math.ceil(n * 0.45);
    for (let i = 0; i < along && strokes.length; i++) {
      const g = strokes[i % strokes.length]!;
      const u = 0.5 + ((Math.floor(i / strokes.length) / Math.max(1, Math.ceil(along / strokes.length) - 1)) - 0.5) * 0.36 + (this.rnd() - 0.5) * 0.06;
      const p = strokePoint(g, u);
      seeds.push({ x: p.x, y: p.y, delay: this.rnd() * 0.18 });
    }
    // Then lobes creeping in from the rim, then a few between.
    const rim = along + Math.ceil(n * 0.3);
    while (seeds.length < n) {
      const fromRim = seeds.length < rim;
      const a = this.rnd() * Math.PI * 2, d = fromRim ? R * (0.82 + this.rnd() * 0.14) : R * Math.sqrt(this.rnd()) * 0.6;
      seeds.push({ x: centre.x + Math.cos(a) * d, y: centre.y + Math.sin(a) * d, delay: (fromRim ? 0.08 : 0.2) + this.rnd() * 0.25 });
    }
    const blooms: Bloom[] = [];
    for (const sd of seeds) {
      const g = this.take('glow', this.tex.glow, c.violet);
      const s = this.take('body', this.rnd() < 0.5 ? this.tex.inkBloom : this.tex.inkBloom2, 0xffffff);
      if (!s || !g) { this.give(s); this.give(g); break; }
      const dist = Math.hypot(sd.x - centre.x, sd.y - centre.y);
      // Reach the rim and a little past it (a soft inky edge), never far beyond the portrait.
      const reach = Math.max(R * 0.3, Math.min(R * 0.62, R * 1.04 - dist * 0.7)) * (0.88 + this.rnd() * 0.22);
      s.alpha = 0; g.alpha = 0;
      blooms.push({ s, g, x: sd.x, y: sd.y, size: reach / ((BLOOM_D / 2) * BLOOM_REACH), delay: sd.delay, rot: this.rnd() * Math.PI * 2, spin: (this.rnd() - 0.5) * 0.0004, tint: 0xffffff });
    }
    // The soaked disc sits UNDER the blooms (its own layer), so their lobed edges and tendrils stay on top and the black reads as ink that bloomed in, not a lid.
    const disc = this.take('under', this.tex.inkDisc, 0xffffff);
    const halo = this.take('glow', this.tex.glow, c.violet);
    const rimS = this.take('core', this.tex.thinRing, c.light);
    if (!disc || !halo || !rimS) { this.give(disc); this.give(halo); this.give(rimS); for (const b of blooms) { this.give(b.s); this.give(b.g); } return; }
    disc.alpha = 0; halo.alpha = 0; rimS.alpha = 0;
    disc.rotation = this.rnd() * Math.PI * 2;
    this.flood = { cx: centre.x, cy: centre.y, R, age: 0, dur: Math.max(1, durMs), hold: 0, blooms, disc, halo, rim: rimS };
    this.drawFlood(0);
  }

  private drawFlood(dt: number): void {
    const f = this.flood;
    if (!f) return;
    const ox = this.fox, oy = this.foy;
    const u = f.age / f.dur;
    for (const b of f.blooms) {
      const v = clamp01((u - b.delay) / 0.55);
      const e = easeOutCubic(v);
      b.rot += b.spin * dt;
      const sc = b.size * (0.12 + 0.88 * e);
      b.s.position.set(b.x + ox, b.y + oy); b.s.rotation = b.rot; b.s.scale.set(sc);
      // Translucent: the portrait stays faintly visible under the ink until the soak.
      b.s.alpha = 0.74 * clamp01(v * 4);
      b.g.position.set(b.x + ox, b.y + oy);
      b.g.scale.set((sc * BLOOM_D * 1.3) / GLOW_PX);
      b.g.alpha = 0.22 * clamp01(v * 3) * (1 - 0.5 * clamp01((u - 0.7) / 0.3));
    }
    // The portrait goes fully black only at the very end of the flood (then holds black briefly before the cut).
    const soak = easeInOutSine(clamp01((u - 0.78) / 0.22));
    const breathe = 1 + 0.012 * Math.sin(f.age * 0.009);
    f.disc.position.set(f.cx + ox, f.cy + oy);
    f.disc.scale.set(((f.R * 0.97) / (DISC_D / 2 - 2)) * breathe);
    f.disc.rotation += 0.00035 * dt;
    f.disc.alpha = 0.94 * soak;
    const lit = clamp01(u / 0.6);
    f.halo.position.set(f.cx + ox, f.cy + oy);
    f.halo.scale.set((f.R * 2.3) / (GLOW_PX / 2));
    f.halo.alpha = 0.32 * lit * (0.85 + 0.15 * Math.sin(f.age * 0.012));
    f.rim.position.set(f.cx + ox, f.cy + oy);
    f.rim.scale.set((f.R * 1.01) / (THIN_RING_D * THIN_RING_R));
    f.rim.alpha = 0.45 * soak * (0.8 + 0.2 * Math.sin(f.age * 0.015));
  }

  private dropFlood(): void {
    const f = this.flood;
    if (!f) return;
    for (const b of f.blooms) { this.give(b.s); this.give(b.g); }
    this.give(f.disc); this.give(f.halo); this.give(f.rim);
    this.flood = null;
  }

  /**
   * THE SHATTER (Look 2's impact): the soaked ink skin splits along the white cut into irregular glassy slivers that
   * fly apart away from the cut, spinning and shrinking, and dissolve into puffs of ink smoke. A white flash and rings.
   */
  shatter(centre: Pt, radius: number, cut: InkStrokeGeo | null, o: { slivers: number; smoke: number; flash: number }): void {
    const c = this.colors;
    const S = this.scale;
    const R = radius;
    const cx = centre.x + this.fox, cy = centre.y + this.foy;
    // The soaked skin stays a beat under the slivers (fading and swelling a touch), so it reads as BREAKING, not vanishing.
    const f = this.flood;
    if (f) {
      this.spawn('under', this.tex.inkDisc, 0xffffff, cx, cy, { dur: 90, from: f.disc.scale.x / this.scale, to: (f.disc.scale.x / this.scale) * 1.06, a0: f.disc.alpha, mode: 'out', ease: 'cubic', rot: f.disc.rotation });
    }
    this.dropFlood();
    const n = Math.max(0, Math.min(28, Math.round(o.slivers)));
    const cn = cut ? { x: -Math.sin(cut.ang), y: Math.cos(cut.ang) } : { x: 0, y: 1 };
    const sl = [this.tex.sliverA, this.tex.sliverB, this.tex.sliverC, this.tex.sliverD];
    const golden = Math.PI * (3 - Math.sqrt(5));
    const pts: Pt[] = [];
    for (let i = 0; i < n; i++) {
      const a = i * golden + this.rnd() * 0.4, d = R * 0.85 * Math.sqrt((i + 0.5) / n);
      const x = cx + Math.cos(a) * d, y = cy + Math.sin(a) * d;
      pts.push({ x, y });
      const rx = Math.cos(a), ry = Math.sin(a);
      const side = (x - cx) * cn.x + (y - cy) * cn.y >= 0 ? 1 : -1;
      let vx = cn.x * side * 0.85 + rx * 0.6, vy = cn.y * side * 0.85 + ry * 0.6;
      const vl = Math.hypot(vx, vy) || 1;
      const sp = this.look.sliverSpeed * (0.6 + this.rnd() * 0.55) * (0.75 + 0.45 * (d / R));
      vx = (vx / vl) * sp; vy = (vy / vl) * sp - 60;
      // Thin shards about half a radius long, stretched along their flight (align), shrinking as they go.
      const len = R * (0.5 + this.rnd() * 0.35);
      const k = len / SLIVER_L / S;
      this.spawn('body', sl[i % sl.length]!, 0xffffff, x, y, {
        dur: 300 + this.rnd() * 160, from: k, to: k * 0.35, a0: 1, mode: 'hold', ease: 'cubic', sy: 1.3 + this.rnd() * 0.8,
        vx, vy, drag: 0.08, grav: 700, align: true,
      });
    }
    // Fine ink droplets thrown off the break, and a wisp or two of ink smoke.
    this.burst('body', this.tex.inkDrop, [0xffffff], cx, cy, 16, { speed: 1100, life: 420, size: 5 / DROP_D, grav: 900, drag: 0.15, align: true, to: 0.6, mode: 'hold' });
    const m = Math.max(0, Math.min(20, Math.round(o.smoke)));
    for (let i = 0; i < m; i++) {
      const p = pts[(i * 3) % Math.max(1, pts.length)] ?? { x: cx, y: cy };
      const a = Math.atan2(p.y - cy, p.x - cx);
      const sz = (R * (0.45 + this.rnd() * 0.25)) / (SMOKE_D / 2) / S;
      this.spawn('body', this.tex.inkSmoke, 0xffffff, p.x, p.y, {
        dur: 620 + this.rnd() * 300, from: sz * 0.5, to: sz * 1.5, a0: 0.55, mode: 'out', ease: 'cubic',
        vx: Math.cos(a) * (80 + this.rnd() * 80), vy: Math.sin(a) * (80 + this.rnd() * 80) - 40, drag: 0.3, delay: this.rnd() * 60, rot: this.rnd() * Math.PI * 2, spin: (this.rnd() - 0.5) * 0.002,
      });
    }
    // The light that breaks out of the ink: a tight white flash, a violet bloom held near the portrait, a tight
    // violet-white rim ring and a crown of ink drops thrown off the rim (a splash, not a shock ring).
    const Rs = R / S;
    this.spawn('core', this.tex.glow, c.cut, cx, cy, { dur: 180, from: (Rs * 1.0) / GLOW_PX, to: (Rs * 1.9) / GLOW_PX, a0: 0.45 * o.flash, mode: 'punch', peakAt: 0.1 });
    this.spawn('core', this.tex.glow, c.violet, cx, cy, { dur: 380, from: (Rs * 1.4) / GLOW_PX, to: (Rs * 2.6) / GLOW_PX, a0: 0.34 * o.flash, mode: 'punch', peakAt: 0.14 });
    this.spawn('core', this.tex.thinRing, whiten(c.violet, 0.5), cx, cy, { dur: 300, from: (Rs * 0.98) / (THIN_RING_D * THIN_RING_R), to: (Rs * 1.4) / (THIN_RING_D * THIN_RING_R), a0: 0.8, ease: 'cubic' });
    const crown = 14;
    for (let i = 0; i < crown; i++) {
      const a = (i / crown) * Math.PI * 2 + this.rnd() * 0.3;
      const sp = 520 + this.rnd() * 380;
      this.spawn('body', this.tex.inkDrop, 0xffffff, cx + Math.cos(a) * R * 0.95, cy + Math.sin(a) * R * 0.95, {
        dur: 300 + this.rnd() * 140, from: (7 + this.rnd() * 6) / DROP_D, to: 0.004, a0: 1, mode: 'hold', ease: 'linear',
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, drag: 0.05, grav: 600, align: true,
      });
    }
    this.burst('core', this.tex.star, [c.cut, c.light, c.violet], cx, cy, 8, { speed: 900, life: 380, size: 0.3, drag: 0.1, grav: 400 });
    // The ink strokes still on the face go with the skin.
    this.fadeStroke(0, 0, 160); this.fadeStroke(1, 0, 160);
  }

  protected override tick(dt: number): boolean {
    let alive = false;
    const g = this.gather;
    if (g) {
      g.age += dt;
      const u = clamp01(g.age / g.dur);
      const S = this.scale;
      const k = easeOutCubic(u);
      for (let i = 0; i < g.drops.length; i++) {
        const sd = g.seeds[i]!;
        const v = clamp01(u * 1.15 - i * 0.012);
        const d = g.r * sd.d * (1 - easeInOutSine(v));
        const a = sd.a + sd.spin * v;
        const s = g.drops[i]!;
        s.position.set(g.x + Math.cos(a) * d, g.y + Math.sin(a) * d);
        s.scale.set(((16 + 12 * sd.s) * S * (1 - 0.45 * v)) / DROP_D);
        s.alpha = clamp01(v * 5) * (v >= 1 ? 0 : 1);
      }
      g.bead.position.set(g.x, g.y);
      g.bead.scale.set((this.look.beadPx * S * (0.3 + 0.7 * k)) / DROP_D);
      g.bead.alpha = clamp01(u * 4);
      g.halo.position.set(g.x, g.y);
      g.halo.scale.set((this.look.beadPx * S * (3.5 + 3 * k)) / GLOW_PX);
      g.halo.alpha = 0.85 * k;
      if (g.ring) {
        g.ring.position.set(g.x, g.y);
        g.ring.scale.set((g.r * (1.7 - 1.35 * easeInOutSine(u))) / (THIN_RING_D * THIN_RING_R));
        g.ring.alpha = 0.7 * Math.sin(Math.PI * Math.min(1, u * 1.05));
      }
      alive = true;
    }
    const b = this.bead;
    if (b) {
      b.age += dt;
      this.drawBead();
      // The bead is held at the landing until the first stroke takes over (never a gap with nothing on screen).
      if (b.age > b.dur + 240) this.dropBead();
      alive = true;
    }
    for (const st of this.strokes) {
      if (!st || st.done) continue;
      st.age += dt;
      this.drawStroke(st);
      if (!st.done) alive = true;
    }
    if (this.flood) {
      this.flood.age += dt;
      this.drawFlood(dt);
      alive = true;
    }
    return alive;
  }

  protected override clearOwn(): void {
    this.dropGather();
    this.dropBead();
    this.dropFlood();
    for (const st of this.strokes) if (st && !st.done) this.endStroke(st);
    this.strokes = [null, null, null];
  }
}
