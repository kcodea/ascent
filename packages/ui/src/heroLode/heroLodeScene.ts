/**
 * THE LODESTONE SCENE: everything the Lodestone draws in Pixi, on the shared pooled scene (`../heroAttack/fxPool.ts`),
 * so it runs (and is tested) headless. `heroLode.ts` mounts `root` on the above-portrait overlay and feeds `update(dt)`.
 *
 * The subject is a MAGNET FIELD made visible, drawn as light, never as a prop:
 *  - THE POLES: a clean thin ring, a fainter breathing ring and a soft glow on each portrait (the striker blue, the
 *    struck hero red). Tier 4 swaps them when the polarity flips.
 *  - THE FILINGS: about two thousand fine steel lines in ONE `ParticleContainer` (one draw for all of them; a second
 *    one lays a faint dark steel underlay under them, so they read on a light board too), each swinging
 *    from a scattered angle onto the true field line through it as a wave crosses the board from the striker. Bright and
 *    dense by the poles, faint across the middle. Tier 4 makes them tremble, swings every one round in a wave on the
 *    flip, then pours the whole board along the field into the target. Tier 3 lifts the ones near the heroes and streams
 *    them in. A flowing filing stretches along its heading into a streak of light (motion blur), so a stream reads as
 *    light flowing down the lines, not beads on a string.
 *  - PULSES and RIVERS: streaks of light running down the real field lines (`LineStreak`: one soft and one hot strip
 *    sampled along the line by arc length, so they bend with it). Tiers 1-2 send pulses of force; Tiers 3-4 send rivers
 *    of light with the stream.
 *  - THE HIT: a flash, a ring off the portrait, sparks; Tiers 3-4 steel needles bristle up round the struck portrait and
 *    lie down; Tier 4 a shock ring crosses the board.
 *
 * The field's motion is a function of the scene's own clock (which is the sequence clock: the scene is born at t = 0
 * and advanced by the same steps), so a capture at any beat shows that beat. Only the flowing filings integrate.
 *
 * Perf: the filings are two batched draws (light and underlay) whose particle fields are rewritten in place each frame (no allocation); the
 * strips are `MeshSimple`s of `2 * STREAK_PTS` or `2 * (RING_SEG + 1)` vertices (under Pixi's 100-vertex batch limit),
 * rewritten in place; sprites, strips and rings are pooled with hard caps; the field is precomputed once.
 */
import { MeshSimple, Particle, ParticleContainer, type Container, type Sprite, type Texture } from 'pixi.js';
import type { HeroArcanaTextures } from '../heroArcana/heroArcanaScene';
import { clamp01, easeInOutSine, easeOutBack, easeOutCubic, mixColor, whiten, type Pt } from '../heroAttack/easing';
import { FxPool, type FxLayer } from '../heroAttack/fxPool';
import { buildFilings, buildLines, fieldAt, lineAt, type FieldBox, type FieldGeo, type FieldLine, type Filings } from './heroLodeField';
import { FILING_CORE_PX, FILING_W, NEEDLE_W, RING_AT, RING_PX } from './heroLodeTextures';

export interface HeroLodeTextures extends HeroArcanaTextures {
  /** One fine steel filing (a thin line tapered at both ends). */
  filing: Texture;
  /** A steel needle (base at the left edge, sharp bright tip). */
  needle: Texture;
  /** A clean thin ring with a soft glow (the poles). */
  poleRing: Texture;
}

export interface LodeColors {
  filing: number;
  pulse: number;
  /** The striker's pole (and, after Tier 4's flip, the struck hero's). */
  north: number;
  south: number;
  /** The filings' dark underlay. */
  shade: number;
}

export interface LodeLook {
  filingLen: number;
  filingWidth: number;
  /** Tier 1's band: how far it fades out past its edge, in struck radii. */
  bandFeather: number;
  /** A pulse's tail and width, in sketch px (x the portrait scale). */
  pulseTail: number;
  pulseWidth: number;
  riverTail: number;
  riverWidth: number;
  /** How long the stream's launch wave takes to cross the poles' distance (ms). */
  streamSpread: number;
  /** Tier 3: how far either side of the line between the poles the filings lift, in struck radii. */
  liftReach: number;
  swingMs: number;
  flipSpread: number;
  flipSwing: number;
  fadeMs: number;
  flash: number;
  shockReach: number;
  poleMs: number;
  /** Opacity of the filings' dark underlay, against their light (0 = light only). */
  shade: number;
  /** How strongly the filings clump into chains along the field lines (0 = an even scatter), and the chains' spacing (radians at the striker). */
  chains: number;
  chainGap: number;
}

/** The beats the scene runs itself (absolute sequence ms), from the plan. */
export interface LodeTimes {
  tier: 1 | 2 | 3 | 4;
  chargeAt: number;
  alignAt: number;
  alignMs: number;
  band: number;
  pulses: readonly number[];
  streamAt: number | null;
  trembleAt: number | null;
  flipAt: number | null;
  pourAt: number | null;
  rivers: number;
  glow: number;
  impactAt: number;
}

/** Hard caps on what is alive at once. */
export const MAX_LODE_SPRITES = 180;
export const MAX_LODE_STREAKS = 72;
export const MAX_LODE_RINGS = 8;
/** Points per streak strip (2 x 22 = 44 vertices) and segments per ring (2 x 41 = 82 vertices): under 100. */
export const STREAK_PTS = 22;
export const RING_SEG = 40;
const GLOW_PX = 128;
const SPARK_PX = 32;
const STREAK_PX = 64;

const seg = (t: number, a: number, b: number): number => clamp01((t - a) / Math.max(1e-6, b - a));
const easeInOutCubic = (u: number): number => { const x = clamp01(u); return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };
/** 0xRRGGBB -> the BGR a particle's colour carries. */
const bgr = (c: number): number => ((c & 0xff) << 16) | (c & 0xff00) | ((c >> 16) & 0xff);

// ── a streak of light along a field line ─────────────────────────────────────────────────────────────────────────

let streakUvs: Float32Array | null = null;
let streakIdx: Uint32Array | null = null;
function streakGeometry(): { uvs: Float32Array; idx: Uint32Array } {
  if (!streakUvs || !streakIdx) {
    streakUvs = new Float32Array(STREAK_PTS * 4);
    for (let j = 0; j < STREAK_PTS; j++) {
      const x = 1 - j / (STREAK_PTS - 1); // the head is u = 1 (full), the tail u = 0 (the texture fades it in)
      streakUvs[j * 4] = x; streakUvs[j * 4 + 1] = 0; streakUvs[j * 4 + 2] = x; streakUvs[j * 4 + 3] = 1;
    }
    streakIdx = new Uint32Array((STREAK_PTS - 1) * 6);
    for (let j = 0; j < STREAK_PTS - 1; j++) { const a = j * 2; streakIdx.set([a, a + 1, a + 2, a + 1, a + 3, a + 2], j * 6); }
  }
  return { uvs: streakUvs, idx: streakIdx };
}

const sxs = new Float32Array(STREAK_PTS);
const sys = new Float32Array(STREAK_PTS);
const pt = { x: 0, y: 0 };

/** One strip laid along a field line from arc length `s - tail` (the faded tail) to `s` (the head). */
export class LineStrip {
  readonly mesh: MeshSimple;
  private readonly v: Float32Array;
  busy = false;

  constructor(parent: Container, texture: Texture, readonly layer: FxLayer) {
    const g = streakGeometry();
    this.mesh = new MeshSimple({ texture, vertices: new Float32Array(STREAK_PTS * 4), uvs: g.uvs.slice(), indices: g.idx });
    this.mesh.blendMode = 'add';
    this.mesh.alpha = 0;
    this.mesh.visible = false;
    parent.addChild(this.mesh);
    this.v = this.mesh.vertices as Float32Array;
  }

  draw(L: FieldLine, s: number, tail: number, width: number, alpha: number): void {
    if (!(alpha > 0.002) || !(width > 0) || !(tail > 0) || s - tail >= L.len) { this.hide(); return; }
    for (let j = 0; j < STREAK_PTS; j++) {
      lineAt(L, s - (tail * j) / (STREAK_PTS - 1), pt);
      sxs[j] = pt.x; sys[j] = pt.y;
    }
    let lx = 0, ly = 1;
    const v = this.v;
    for (let j = 0; j < STREAK_PTS; j++) {
      const a = Math.max(0, j - 1), b = Math.min(STREAK_PTS - 1, j + 1);
      const tx = sxs[a]! - sxs[b]!, ty = sys[a]! - sys[b]!;
      const l = Math.hypot(tx, ty);
      if (l > 0.01) { lx = -ty / l; ly = tx / l; }
      const f = j / (STREAK_PTS - 1);
      const h = width * 0.5 * (1 - 0.85 * f);
      v[j * 4] = sxs[j]! + lx * h; v[j * 4 + 1] = sys[j]! + ly * h;
      v[j * 4 + 2] = sxs[j]! - lx * h; v[j * 4 + 3] = sys[j]! - ly * h;
    }
    this.mesh.alpha = Math.min(1, alpha);
    this.mesh.visible = true;
  }

  hide(): void { this.mesh.visible = false; this.mesh.alpha = 0; }
}

// ── a full ring of light (constant width, any radius) ────────────────────────────────────────────────────────────

let ringUvs: Float32Array | null = null;
let ringIdx: Uint32Array | null = null;
function ringGeometry(): { uvs: Float32Array; idx: Uint32Array } {
  if (!ringUvs || !ringIdx) {
    ringUvs = new Float32Array((RING_SEG + 1) * 4);
    for (let j = 0; j <= RING_SEG; j++) { ringUvs[j * 4] = 0.92; ringUvs[j * 4 + 1] = 0; ringUvs[j * 4 + 2] = 0.92; ringUvs[j * 4 + 3] = 1; }
    ringIdx = new Uint32Array(RING_SEG * 6);
    for (let j = 0; j < RING_SEG; j++) { const a = j * 2; ringIdx.set([a, a + 1, a + 2, a + 1, a + 3, a + 2], j * 6); }
  }
  return { uvs: ringUvs, idx: ringIdx };
}

export class RingStrip {
  readonly mesh: MeshSimple;
  private readonly v: Float32Array;
  busy = false;

  constructor(parent: Container, texture: Texture, readonly layer: FxLayer) {
    const g = ringGeometry();
    this.mesh = new MeshSimple({ texture, vertices: new Float32Array((RING_SEG + 1) * 4), uvs: g.uvs.slice(), indices: g.idx });
    this.mesh.blendMode = 'add';
    this.mesh.alpha = 0;
    this.mesh.visible = false;
    parent.addChild(this.mesh);
    this.v = this.mesh.vertices as Float32Array;
  }

  draw(cx: number, cy: number, r: number, width: number, alpha: number): void {
    if (!(alpha > 0.002) || !(r > 0) || !(width > 0)) { this.hide(); return; }
    const ri = Math.max(0, r - width / 2), ro = r + width / 2;
    const v = this.v;
    for (let j = 0; j <= RING_SEG; j++) {
      const a = (j / RING_SEG) * Math.PI * 2;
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

interface Pole { at: Pt; r: number; ring: Sprite | null; halo: Sprite | null; glow: Sprite | null; from: number; to: number; swapAt: number; foe: boolean }

interface Streak {
  line: FieldLine; launch: number; arrive: number; tail: number; width: number; tint: number; alpha: number;
  soft: LineStrip | null; hot: LineStrip | null; head: Sprite | null; headPx: number;
}

interface Ring {
  c: Pt; r0: number; r1: number; w0: number; w1: number; start: number; dur: number; a0: number; linear: boolean; follow: boolean;
  soft: RingStrip | null; hot: RingStrip | null;
}

interface Needle { s: Sprite; ang: number; len: number; tilt: number }

export class HeroLodeScene extends FxPool {
  private t = 0;
  private geo: FieldGeo | null = null;
  private times: LodeTimes | null = null;
  private field: Filings | null = null;
  private lines: FieldLine[] = [];
  private pc: ParticleContainer | null = null;
  private parts: Particle[] = [];
  /** The filings' dark steel underlay (normal blend): what makes them read on a light board. One more batched draw. */
  private pcShade: ParticleContainer | null = null;
  private shadeParts: Particle[] = [];
  /** The flow: per filing, its state (0 resting, 1 flowing, 2 absorbed), position, launch time, top speed and heading. */
  private fState = new Uint8Array(0);
  private fPx = new Float32Array(0);
  private fPy = new Float32Array(0);
  private fL = new Float32Array(0);
  private fV = new Float32Array(0);
  private fH = new Float32Array(0);
  private fSpd = new Float32Array(0);
  private poles: Pole[] = [];
  private strips: LineStrip[] = [];
  private ringPool: RingStrip[] = [];
  private streaks: Streak[] = [];
  private rings: Ring[] = [];
  private needles: Needle[] = [];
  private needleAt = 0;
  private needleR = 0;
  private needleC: Pt = { x: 0, y: 0 };
  private fieldOn = false;
  /** The filings still being built (spread over the lead-in so the attack's first frame stays cheap), or null once built. */
  private build: { seed: number; box: FieldBox; density: number; stage: number; i: number } | null = null;
  private readonly bSteel: number;
  private readonly bHot: number;
  private readonly bWhite: number;
  private readonly bShade: number;

  constructor(private readonly tex: HeroLodeTextures, private readonly colors: LodeColors, private readonly look: LodeLook, scale = 1, seed = 1, readonly maxFilings = 2000) {
    super('heroLode', [tex.glow, tex.spark, tex.streak, tex.ribbonSoft, tex.ribbonBody, tex.needle, tex.poleRing], scale, seed, MAX_LODE_SPRITES);
    this.bSteel = bgr(colors.filing);
    this.bHot = bgr(whiten(mixColor(colors.filing, colors.pulse, 0.5), 0.45));
    this.bWhite = bgr(0xffffff);
    this.bShade = bgr(colors.shade);
  }

  /** Sequence ms the scene has run (its own clock: the sequence's). */
  get clock(): number { return this.t; }
  /** Filings on the board (the batched draw's size). */
  get filingCount(): number { this.finishBuild(); return this.field?.n ?? 0; }
  /** The field lines that reach the struck hero. */
  get fieldLines(): readonly FieldLine[] { return this.lines; }
  /** Filings drawing now (alpha above zero). */
  get liveFilings(): number { let n = 0; for (const p of this.parts) if ((p.color >>> 24) > 0 && p.scaleX > 0) n++; return n; }
  /** Filings flowing now / already taken in by the struck hero. */
  get flowing(): number { let n = 0; for (let i = 0; i < this.fState.length; i++) if (this.fState[i] === 1) n++; return n; }
  get absorbed(): number { let n = 0; for (let i = 0; i < this.fState.length; i++) if (this.fState[i] === 2) n++; return n; }
  get liveStreaks(): number { return this.streaks.length; }
  get pooledStrips(): number { return this.strips.length; }
  get liveRings(): number { return this.rings.length; }
  get needlesUp(): number { return this.needles.length; }
  /** The one batched draw holding every filing (tests, the capture rig). */
  get filingLayer(): ParticleContainer | null { this.finishBuild(); return this.pc; }

  /** Finish building the filings now (the charge is due, or a test or the capture rig wants them). */
  finishBuild(): void { this.stepBuild(Infinity); }

  /**
   * Build the filings for up to `budgetMs`: the field scan in one step (a few ms), then the particles in chunks, then
   * the batched draws go on stage and the flow is scheduled. Deterministic: the seed was drawn in `start`.
   */
  private stepBuild(budgetMs: number): void {
    const b = this.build, geo = this.geo;
    if (!b || !geo || this.destroyed) return;
    const t0 = performance.now();
    const over = (): boolean => budgetMs !== Infinity && performance.now() - t0 > budgetMs;
    if (b.stage === 0) {
      const f = buildFilings(geo, b.box, b.seed, Math.max(0, Math.round(this.maxFilings)), b.density, this.look.chains, this.look.chainGap);
      this.field = f;
      const n = f.n;
      this.fState = new Uint8Array(n); this.fPx = new Float32Array(n); this.fPy = new Float32Array(n); this.fL = new Float32Array(n);
      this.fV = new Float32Array(n); this.fH = new Float32Array(n); this.fSpd = new Float32Array(n);
      b.stage = 1;
      if (over()) return;
    }
    const f = this.field!;
    if (b.stage === 1) {
      while (b.i < f.n) {
        const i = b.i++;
        const p = new Particle({ texture: this.tex.filing, x: f.x[i]!, y: f.y[i]!, anchorX: 0.5, anchorY: 0.5, rotation: f.a0[i]!, scaleX: 0, scaleY: 0 });
        p.color = this.bSteel;
        this.parts.push(p);
        const q = new Particle({ texture: this.tex.filing, x: f.x[i]!, y: f.y[i]!, anchorX: 0.5, anchorY: 0.5, rotation: f.a0[i]!, scaleX: 0, scaleY: 0 });
        q.color = this.bShade;
        this.shadeParts.push(q);
        if ((b.i & 127) === 0 && over()) return;
      }
      b.stage = 2;
    }
    const pc = new ParticleContainer({ texture: this.tex.filing, dynamicProperties: { position: true, rotation: true, vertex: true, color: true, uvs: false } });
    pc.blendMode = 'add';
    pc.label = 'heroLode-filings';
    if (this.parts.length) pc.addParticle(...this.parts);
    const shade = new ParticleContainer({ texture: this.tex.filing, dynamicProperties: { position: true, rotation: true, vertex: true, color: true, uvs: false } });
    shade.label = 'heroLode-filings-shade';
    if (this.shadeParts.length) shade.addParticle(...this.shadeParts);
    this.root.addChildAt(shade, 0);
    this.root.addChildAt(pc, 1);
    this.pc = pc;
    this.pcShade = shade;
    this.build = null;
    this.scheduleFlow();
    this.fieldOn = true;
  }

  /** Overlay px to the pool's stage-scale-1 units (`spawn` folds the stage scale back in). */
  private u(px: number): number { return px / (this.scale || 1); }

  // ── setup (once per attack, during the damage formation) ───────────────────────────────────────────────────

  /**
   * Build the field between the poles and every filing on `box`, and schedule the beats the scene runs itself (the
   * filing waves, the pulses, the rivers, the poles). Call once, right after construction (at sequence time 0).
   */
  start(geo: FieldGeo, box: FieldBox, times: LodeTimes, density = 1): void {
    if (this.destroyed || this.geo) return;
    this.geo = geo;
    this.times = times;
    // The filings are built over the lead-in frames (a few ms each), not all at once: see `stepBuild`.
    this.build = { seed: Math.floor(this.rnd() * 1e9), box, density, stage: 0, i: 0 };
    this.lines = buildLines(geo, box);
    // The poles: the striker blue, the struck hero red (Tier 4 swaps them as the flip's wave passes each one).
    const flipAt = times.flipAt;
    this.poles = [
      this.pole(geo.a, geo.ar, this.colors.north, this.colors.south, flipAt ?? Infinity, false),
      this.pole(geo.d, geo.dr, this.colors.south, this.colors.north, flipAt !== null ? flipAt + this.look.flipSpread : Infinity, true),
    ];
    // Tiers 1-2: the pulses of force, each down its own field line, all landing on the impact.
    const order = [0, 3, 4, 7, 8];
    times.pulses.forEach((at, i) => {
      const line = this.lines[order[i]!] ?? this.lines[i] ?? this.lines[0];
      if (line) this.streak(line, at, times.impactAt, this.look.pulseTail * geo.unit, 9 * geo.unit * this.look.pulseWidth, this.colors.pulse, 1, 26 * geo.unit);
    });
    // Tiers 3-4: rivers of light down the field lines with the flow, the last arriving on the impact.
    const flow = times.pourAt ?? times.streamAt;
    if (flow !== null && times.rivers > 0) {
      const nl = times.tier === 4 ? this.lines.length : Math.min(7, this.lines.length);
      const win = Math.max(1, times.impactAt - flow);
      for (let m = 0; m < times.rivers; m++) {
        for (let l = 0; l < nl; l++) {
          const launch = flow + win * 0.5 * (m / times.rivers) + (l % 3) * 30 + this.rnd() * 40;
          const arrive = launch + (times.impactAt - launch) * (0.7 + 0.3 * ((m + 1) / times.rivers));
          const tint = (l + m) % 3 === 0 ? this.colors.pulse : this.colors.filing;
          this.streak(this.lines[l]!, launch, arrive, this.look.riverTail * geo.unit * (0.7 + 0.5 * this.rnd()), 3.2 * geo.unit * this.look.riverWidth, tint, 0.75, 0);
        }
      }
    }
  }

  private pole(at: Pt, r: number, from: number, to: number, swapAt: number, foe: boolean): Pole {
    const ring = this.take('core', this.tex.poleRing, from);
    const halo = this.take('glow', this.tex.poleRing, from);
    const glow = this.take('glow', this.tex.glow, from);
    for (const s of [ring, halo, glow]) if (s) { s.alpha = 0; s.position.set(at.x, at.y); }
    return { at, r, ring, halo, glow, from, to, swapAt, foe };
  }

  /** Which filings flow and when each launches (Tier 3: the ones near the heroes; Tier 4: the whole board, behind the wave). */
  private scheduleFlow(): void {
    const f = this.field, T = this.times;
    if (!f || !T) return;
    const flow = T.pourAt ?? T.streamAt;
    if (flow === null) return;
    const big = T.tier === 4;
    const spread = this.look.streamSpread * (big ? 1.6 : 1);
    const lastLaunch = T.impactAt - 160;
    for (let i = 0; i < f.n; i++) {
      const w = f.w[i]!;
      if (!big && (f.perp[i]! > this.look.liftReach || w > 1.25)) continue;
      const L = Math.min(lastLaunch, flow + (Math.min(1.3, w) / 1.3) * spread + f.j[i]! * 70);
      this.fL[i] = L;
      this.fState[i] = 0;
      this.fV[i] = 1; // marks a participant (its top speed is set on launch)
    }
  }

  private streak(line: FieldLine, launch: number, arrive: number, tail: number, width: number, tint: number, alpha: number, headPx: number): void {
    if (this.streaks.length >= MAX_LODE_STREAKS) return;
    const soft = this.strip('glow', this.tex.ribbonSoft, tint);
    const hot = this.strip('core', this.tex.ribbonSoft, whiten(tint, 0.6));
    const head = headPx > 0 ? this.take('core', this.tex.glow, tint) : null;
    if (head) head.alpha = 0;
    this.streaks.push({ line, launch, arrive: Math.max(launch + 60, arrive), tail, width, tint, alpha, soft, hot, head, headPx });
  }

  private strip(layer: FxLayer, t: Texture, tint: number): LineStrip | null {
    if (this.destroyed) return null;
    let s = this.strips.find((x) => !x.busy && x.layer === layer) ?? null;
    if (!s) {
      if (this.strips.length >= MAX_LODE_STREAKS * 2) return null;
      s = new LineStrip(this.layers[layer], t, layer);
      this.strips.push(s);
    }
    s.mesh.texture = t;
    s.mesh.tint = tint;
    s.busy = true;
    return s;
  }

  private ringStrip(layer: FxLayer, t: Texture, tint: number): RingStrip | null {
    if (this.destroyed) return null;
    let s = this.ringPool.find((x) => !x.busy && x.layer === layer) ?? null;
    if (!s) {
      if (this.ringPool.length >= MAX_LODE_RINGS * 2) return null;
      s = new RingStrip(this.layers[layer], t, layer);
      this.ringPool.push(s);
    }
    s.mesh.texture = t;
    s.mesh.tint = tint;
    s.busy = true;
    return s;
  }

  private dropStrip(s: LineStrip | RingStrip | null): void { if (s) { s.busy = false; s.hide(); } }

  /** A ring of light expanding from `r0` to `r1` (linear: a wave front the filings keep pace with; else easing out). */
  private ring(c: Pt, o: { r0: number; r1: number; w0: number; w1: number; start: number; dur: number; a0: number; linear?: boolean; follow?: boolean; tint: number }): void {
    if (this.rings.length >= MAX_LODE_RINGS) return;
    const soft = this.ringStrip('glow', this.tex.ribbonSoft, o.tint);
    const hot = this.ringStrip('core', this.tex.ribbonBody, whiten(o.tint, 0.6));
    this.rings.push({ c, r0: o.r0, r1: o.r1, w0: o.w0, w1: o.w1, start: o.start, dur: Math.max(1, o.dur), a0: o.a0, linear: o.linear ?? false, follow: o.follow ?? false, soft, hot });
  }

  // ── the beats the runner fires ─────────────────────────────────────────────────────────────────────────────

  /** Tier 4: the polarity FLIPS. A white flash on both poles and the flip's front rolling off the striker. */
  flip(): void {
    const g = this.geo;
    if (!g || this.destroyed) return;
    const c = this.colors;
    for (const p of [g.a, g.d]) {
      const r = p === g.a ? g.ar : g.dr;
      this.spawn('glow', this.tex.glow, 0xffffff, p.x, p.y, { dur: 340, from: this.u(r * 2.2) / GLOW_PX, to: this.u(r * 3.6) / GLOW_PX, a0: 0.55 * this.look.flash, mode: 'punch', peakAt: 0.12 });
    }
    const spread = Math.max(1, this.look.flipSpread);
    const reach = g.dist * 1.7;
    this.ring(g.a, { r0: g.ar, r1: reach, w0: 34 * g.unit, w1: 60 * g.unit, start: this.t, dur: (spread * reach) / g.dist, a0: 0.5, linear: true, tint: mixColor(c.pulse, c.south, 0.35) });
  }

  /** Tier 4: the POUR. A shockwave rolls off the striker and the board pours along the field behind it. */
  pour(): void {
    const g = this.geo;
    if (!g || this.destroyed) return;
    const spread = this.look.streamSpread * 1.6;
    const reach = g.dist * 1.35;
    this.ring(g.a, { r0: g.ar, r1: reach, w0: 18 * g.unit, w1: 40 * g.unit, start: this.t, dur: Math.max(1, (spread * reach) / (g.dist * 1.0)), a0: 0.7, linear: true, tint: this.colors.pulse });
    this.spawn('glow', this.tex.glow, this.colors.pulse, g.a.x, g.a.y, { dur: 300, from: this.u(g.ar * 2) / GLOW_PX, to: this.u(g.ar * 3.4) / GLOW_PX, a0: 0.45, mode: 'punch', peakAt: 0.1 });
  }

  /** A pulse leaves the striker: a small bright pop on its rim where the line starts. */
  launchPop(i: number): void {
    const g = this.geo;
    if (!g) return;
    const s = this.streaks[i];
    if (!s) return;
    lineAt(s.line, 0, pt);
    this.spawn('core', this.tex.glow, this.colors.pulse, pt.x, pt.y, { dur: 220, from: this.u(16 * g.unit) / GLOW_PX, to: this.u(60 * g.unit) / GLOW_PX, a0: 0.8, mode: 'punch', peakAt: 0.12 });
  }

  /**
   * THE IMPACT on the struck hero: a flash, a ring off the portrait and sparks (heavier per tier); Tiers 3-4 the steel
   * needles bristle up round it; Tier 4 a shock ring crosses the whole board.
   */
  impact(o: { tier: number; needles: number; needleLen: number }): void {
    const g = this.geo;
    if (!g || this.destroyed) return;
    const c = this.colors;
    const d = g.d, r = g.dr, U = g.unit, P = o.tier;
    const F = this.look.flash;
    this.spawn('glow', this.tex.glow, c.pulse, d.x, d.y, { dur: 300, from: this.u(r * 2.2) / GLOW_PX, to: this.u(r * (2.8 + 0.35 * P)) / GLOW_PX, a0: F * (0.7 + 0.1 * P), mode: 'punch', peakAt: 0.08, follow: true });
    this.spawn('core', this.tex.glow, 0xffffff, d.x, d.y, { dur: 220, from: this.u(r * 1.6) / GLOW_PX, to: this.u(r * 2.1) / GLOW_PX, a0: F * 0.55, mode: 'punch', peakAt: 0.05, follow: true });
    const ring0 = r + 6 * U;
    this.spawn('core', this.tex.poleRing, whiten(c.pulse, 0.4), d.x, d.y, {
      dur: 560, from: this.u(ring0 * 2) / (RING_AT * 2 * RING_PX), to: this.u((ring0 + (50 + 34 * P) * U) * 2) / (RING_AT * 2 * RING_PX), a0: 0.95, ease: 'cubic', follow: true,
    });
    if (P >= 2) {
      this.spawn('glow', this.tex.poleRing, c.south, d.x, d.y, {
        dur: 700, delay: 60, from: this.u(ring0 * 2) / (RING_AT * 2 * RING_PX), to: this.u((ring0 + (30 + 30 * P) * U) * 2) / (RING_AT * 2 * RING_PX), a0: 0.6, ease: 'cubic', follow: true,
      });
    }
    // Steel sparks thrown off the face (thin streaks of light, aligned to their flight).
    const n = 8 + 5 * P;
    for (let i = 0; i < n; i++) {
      const a = this.rnd() * Math.PI * 2;
      const sp = (380 + this.rnd() * 420) * (0.8 + 0.15 * P);
      this.spawn('core', this.tex.streak, i % 3 ? c.filing : c.pulse, d.x + Math.cos(a) * r * 0.85, d.y + Math.sin(a) * r * 0.85, {
        dur: 280 + this.rnd() * 200, from: 22 / STREAK_PX, to: 8 / STREAK_PX, a0: 0.85, sy: 0.3, ease: 'cubic',
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, drag: 0.04, align: true,
      });
    }
    if (P >= 3) this.burst('core', this.tex.spark, [0xffffff, c.pulse, c.filing], d.x, d.y, 6 + 4 * (P - 3), { speed: 520, life: 420, size: (10 * U) / SPARK_PX / (this.scale || 1), drag: 0.05 });
    if (P >= 4) {
      // The shock ring across the board, a second softer one behind it, and a big flash.
      this.ring(d, { r0: r * 1.05, r1: r * this.look.shockReach, w0: 34 * U, w1: 8 * U, start: this.t, dur: 720, a0: 0.85, tint: c.pulse, follow: true });
      this.ring(d, { r0: r, r1: r * this.look.shockReach * 0.6, w0: 50 * U, w1: 16 * U, start: this.t + 110, dur: 640, a0: 0.45, tint: c.south, follow: true });
      this.spawn('glow', this.tex.glow, 0xffffff, d.x, d.y, { dur: 420, from: this.u(r * 3) / GLOW_PX, to: this.u(r * 5.5) / GLOW_PX, a0: F * 0.5, mode: 'punch', peakAt: 0.06, follow: true });
    }
    // The needles bristle up round the portrait (Tiers 1-2 a few short ones), then lie down.
    const nN = Math.max(0, Math.min(48, Math.round(o.needles)));
    this.needleAt = this.t; this.needleR = r + 8 * U; this.needleC = d;
    for (let i = 0; i < nN; i++) {
      const s = this.take('core', this.tex.needle, i % 4 ? c.filing : whiten(c.pulse, 0.3));
      if (!s) break;
      s.anchor.set(0, 0.5);
      s.alpha = 0;
      const len = (0.33 + this.rnd() * 0.63) * r * o.needleLen;
      this.needles.push({ s, ang: (i / nN) * Math.PI * 2 + (this.rnd() - 0.5) * 0.15, len, tilt: (this.rnd() < 0.5 ? -1 : 1) * (0.45 + this.rnd() * 0.3) });
    }
  }

  // ── the clock ───────────────────────────────────────────────────────────────────────────────────────────────

  protected override tick(dt: number): boolean {
    this.t += dt;
    const t = this.t;
    let alive = false;
    if (this.build) {
      // Spread the build over the lead-in; it must be whole before the charge lights the field.
      if (this.times && t + dt * 2 >= this.times.chargeAt) this.finishBuild(); else { this.stepBuild(2); alive = true; }
    }
    if (this.fieldOn) alive = this.drawFilings(t, dt) || alive;
    alive = this.drawPoles(t) || alive;
    alive = this.drawStreaks(t) || alive;
    alive = this.drawRings(t) || alive;
    alive = this.drawNeedles(t) || alive;
    return alive;
  }

  /** Every filing for time `t`: the swing onto the field, Tier 1's band, Tier 4's tremble and flip, the flow. */
  private drawFilings(t: number, dt: number): boolean {
    const f = this.field, T = this.times, g = this.geo, pc = this.pc;
    if (!f || !T || !g || !pc) return false;
    const L = this.look;
    const fadeFrom = T.impactAt + 250, fadeTo = fadeFrom + L.fadeMs;
    if (t >= fadeTo + 400) {
      for (const p of this.parts) { p.scaleX = 0; p.color = this.bSteel; }
      for (const p of this.shadeParts) p.scaleX = 0;
      pc.visible = false;
      if (this.pcShade) this.pcShade.visible = false;
      this.fieldOn = false;
      return false;
    }
    const appear = easeOutCubic(seg(t, T.chargeAt, T.chargeAt + L.poleMs));
    const fade = 1 - seg(t, fadeFrom, fadeTo);
    const band = T.band, feather = Math.max(0.05, L.bandFeather);
    const thick = (Math.min(2.4, Math.max(1.1, 0.8 * g.unit)) * L.filingWidth) / FILING_CORE_PX;
    const glow = T.glow;
    const tr = T.trembleAt !== null && T.flipAt !== null ? Math.pow(seg(t, T.trembleAt, T.flipAt), 1.5) : 0;
    const flow = T.pourAt ?? T.streamAt;
    // Tier 3: the filings that do not lift dim back as the stream takes the eye.
    const lift = T.streamAt !== null ? 0.55 * seg(t, T.streamAt, T.streamAt + 300) : 0;
    let alive = false;
    const fv = { x: 0, y: 0 };
    for (let i = 0; i < f.n; i++) {
      const p = this.parts[i]!;
      const st = this.fState[i]!;
      if (st === 2) { if (p.scaleX !== 0) { p.scaleX = 0; p.color = this.bSteel; } continue; }
      const s = f.s[i]!, w = f.w[i]!, j = f.j[i]!;
      let bandA = 1;
      if (band > 0) { const over = f.perp[i]! - band; if (over > 0) bandA = Math.max(0, 1 - over / feather); }
      if (bandA <= 0) { p.scaleX = 0; continue; }
      const u = easeOutCubic(seg(t, T.alignAt + w * T.alignMs + j * 50, T.alignAt + w * T.alignMs + j * 50 + L.swingMs));
      let ang = f.a0[i]! + f.d[i]! * u;
      // Unaligned: dim steel. The wave lights each one as it swings into line (that change of state is the look), and
      // once aligned it keeps a steel-blue sheen, brightest on the chains so the curved arcs read pole to pole, and
      // stronger by the poles than across the middle (a uniformly bright field reads as static).
      const c = f.c[i]!;
      const sheen = c > 0.5 ? 0.7 + 0.3 * Math.pow(s, 0.7) : 0.1 + 0.25 * s;
      const swing = Math.sin(Math.PI * u);
      let bright = appear * bandA * glow * ((1 - u) * 0.1 * (0.3 + 0.7 * s) + u * sheen + 0.7 * swing * (0.3 + 0.7 * c));
      if (tr > 0) {
        const fl = T.flipAt !== null ? seg(t, T.flipAt + w * L.flipSpread, T.flipAt + w * L.flipSpread + L.flipSwing) : 0;
        const k = tr * (1 - fl);
        ang += k * 0.3 * Math.sin(t * 0.06 + j * 40);
        bright *= 1 + 0.7 * k;
      }
      if (T.flipAt !== null && t >= T.flipAt) {
        const fu = easeInOutCubic(seg(t, T.flipAt + w * L.flipSpread, T.flipAt + w * L.flipSpread + L.flipSwing));
        ang += Math.PI * fu;
        bright *= 1 + 1.1 * Math.sin(Math.PI * fu);
      }
      const len = f.len[i]! * L.filingLen;
      const part = flow !== null && this.fV[i] === 1 && st === 0;
      if (st === 0 && part && t >= this.fL[i]!) {
        // Launch: off the board and along the field. Its top speed gets it home by the impact.
        this.fState[i] = 1;
        this.fPx[i] = f.x[i]!; this.fPy[i] = f.y[i]!;
        const left = Math.max(120, T.impactAt - this.fL[i]! - 30);
        this.fSpd[i] = (Math.hypot(f.x[i]! - g.d.x, f.y[i]! - g.d.y) * 1.3) / left;
        this.fH[i] = ang;
      }
      if (this.fState[i] === 1) {
        alive = true;
        // Integrate along the field (homing harder on the target as the impact nears), in small steps.
        const L0 = this.fL[i]!, prog = seg(t, L0, T.impactAt);
        const ramp = Math.min(1, 0.25 + 0.75 * seg(t, L0, L0 + 180));
        const spd = this.fSpd[i]! * ramp;
        let x = this.fPx[i]!, y = this.fPy[i]!;
        let hx = Math.cos(this.fH[i]!), hy = Math.sin(this.fH[i]!);
        let left = dt;
        while (left > 0) {
          const h = Math.min(16, left); left -= h;
          fieldAt(g, x, y, fv);
          const fm = Math.hypot(fv.x, fv.y) || 1;
          const tx = g.d.x - x, ty = g.d.y - y, td = Math.hypot(tx, ty) || 1;
          let wgt = prog * prog;
          if (td < g.dr * 2.4) wgt = Math.max(wgt, 1 - (td - g.dr) / (g.dr * 1.4));
          wgt = clamp01(wgt);
          hx = (fv.x / fm) * (1 - wgt) + (tx / td) * wgt; hy = (fv.y / fm) * (1 - wgt) + (ty / td) * wgt;
          const hm = Math.hypot(hx, hy) || 1; hx /= hm; hy /= hm;
          x += hx * spd * h; y += hy * spd * h;
          if (Math.hypot(g.d.x - x, g.d.y - y) < g.dr * 0.8) { this.fState[i] = 2; break; }
        }
        this.fPx[i] = x; this.fPy[i] = y; this.fH[i] = Math.atan2(hy, hx);
        if (this.fState[i] === 2 || t >= T.impactAt + 160) { this.fState[i] = 2; p.scaleX = 0; continue; }
        const late = 1 - seg(t, T.impactAt, T.impactAt + 160);
        // Taken in by the struck hero: each one dims as it reaches the portrait (no white pile-up on the face).
        const td = Math.hypot(g.d.x - x, g.d.y - y);
        const into = clamp01((td - g.dr * 0.8) / (g.dr * 1.6));
        const a = Math.min(1, (0.18 + 0.82 * s) * Math.min(1, glow) * late * (0.35 + 0.65 * into));
        p.x = x; p.y = y; p.rotation = this.fH[i]!;
        // Motion blur: the streak is as long as the ground it covers in ~20 ms, so a stream reads as flowing light.
        p.scaleX = (len * 1.2 + spd * 20) / FILING_W;
        p.scaleY = thick * 1.15;
        p.color = (prog > 0.55 ? this.bWhite : this.bHot) + ((a * 255 | 0) << 24);
        continue;
      }
      const a = Math.min(1, bright * (part ? 1 : 1 - lift) * fade);
      if (a < 0.01) { p.scaleX = 0; continue; }
      alive = true;
      p.x = f.x[i]!; p.y = f.y[i]!;
      p.rotation = ang;
      p.scaleX = len / FILING_W;
      p.scaleY = thick * (0.9 + 0.7 * f.c[i]!);
      // The swing flashes white; resting it is the steel-blue sheen.
      p.color = (u > 0 && u < 1 && swing > 0.55 ? this.bHot : this.bSteel) + ((a * 255 | 0) << 24);
    }
    // The dark steel underlay: the same filing, a touch longer and wider, at a share of its light's opacity.
    const K = L.shade;
    for (let i = 0; i < f.n; i++) {
      const p = this.parts[i]!, q = this.shadeParts[i]!;
      const a = (p.color >>> 24) / 255;
      if (!(p.scaleX > 0) || a <= 0 || K <= 0) { q.scaleX = 0; continue; }
      q.x = p.x; q.y = p.y; q.rotation = p.rotation;
      q.scaleX = p.scaleX * 1.04; q.scaleY = p.scaleY * 1.5;
      // A thin dark edge under the light only: enough to lift it off a light board, never a dirty smear.
      q.color = this.bShade + ((Math.min(1, a * K * (this.fState[i] === 1 ? 0.5 : 1)) * 255 | 0) << 24);
    }
    return alive || t < fadeTo;
  }

  private drawPoles(t: number): boolean {
    const T = this.times, g = this.geo;
    if (!T || !g || !this.poles.length) return false;
    const L = this.look;
    const on = easeOutCubic(seg(t, T.chargeAt, T.chargeAt + L.poleMs)) * (1 - seg(t, T.impactAt + 200, T.impactAt + 700));
    if (t > T.impactAt + 700) { for (const p of this.poles) { this.give(p.ring); this.give(p.halo); this.give(p.glow); } this.poles = []; return false; }
    let charge = 0.4;
    if (T.trembleAt !== null && T.flipAt !== null) charge = 0.4 + 0.6 * seg(t, T.trembleAt, T.flipAt);
    const k = on * (0.6 + charge);
    for (const p of this.poles) {
      const swap = easeInOutSine(seg(t, p.swapAt, p.swapAt + 220));
      const tint = mixColor(p.from, p.to, swap);
      const flash = Math.sin(Math.PI * swap);
      const ox = p.foe ? this.fox : 0, oy = p.foe ? this.foy : 0;
      const jit = T.trembleAt !== null && T.flipAt !== null && t < T.flipAt ? seg(t, T.trembleAt, T.flipAt) * 0.012 * Math.sin(t * 0.09 + (p.foe ? 1 : 0)) : 0;
      const rr = p.r + 7 * g.unit;
      if (p.ring) {
        p.ring.tint = whiten(tint, 0.15 + 0.5 * flash);
        p.ring.position.set(p.at.x + ox, p.at.y + oy);
        p.ring.scale.set(((rr * 2) / (RING_AT * 2 * RING_PX)) * (1 + jit));
        p.ring.alpha = Math.min(1, 0.85 * k + 0.4 * flash * on);
      }
      if (p.halo) {
        const hr = p.r + (13 + 3 * Math.sin(t * 0.009)) * g.unit;
        p.halo.tint = tint;
        p.halo.position.set(p.at.x + ox, p.at.y + oy);
        p.halo.scale.set((hr * 2) / (RING_AT * 2 * RING_PX));
        p.halo.alpha = 0.4 * k;
      }
      if (p.glow) {
        p.glow.tint = tint;
        p.glow.position.set(p.at.x + ox, p.at.y + oy);
        p.glow.scale.set((p.r * 3.1) / GLOW_PX);
        p.glow.alpha = (0.2 + 0.25 * flash) * k;
      }
    }
    return true;
  }

  private drawStreaks(t: number): boolean {
    for (let i = this.streaks.length - 1; i >= 0; i--) {
      const q = this.streaks[i]!;
      if (t < q.launch) continue;
      const dur = Math.max(1, q.arrive - q.launch);
      const u = (t - q.launch) / dur;
      // Accelerating down the line (pulled into the pole), then the tail drains into it at the arrival speed.
      const len = q.line.len;
      const s = u <= 1 ? len * Math.pow(u, 1.6) : len + ((1.6 * len) / dur) * (t - q.arrive);
      if (s - q.tail >= len) {
        this.dropStrip(q.soft); this.dropStrip(q.hot); this.give(q.head);
        this.streaks.splice(i, 1);
        continue;
      }
      const born = clamp01((t - q.launch) / 60);
      const a = q.alpha * born;
      const tail = Math.min(q.tail, Math.max(4, s));
      q.soft?.draw(q.line, s, tail, q.width * 3.4, a * 0.45);
      q.hot?.draw(q.line, s, tail, q.width, a);
      if (q.head) {
        if (s < len) {
          lineAt(q.line, s, pt);
          q.head.position.set(pt.x, pt.y);
          q.head.scale.set((q.headPx * 2) / GLOW_PX);
          q.head.alpha = a * 0.9;
        } else q.head.alpha = 0;
      }
    }
    return this.streaks.length > 0;
  }

  private drawRings(t: number): boolean {
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const q = this.rings[i]!;
      if (t < q.start) { q.soft?.hide(); q.hot?.hide(); continue; }
      const u = clamp01((t - q.start) / q.dur);
      const e = q.linear ? u : easeOutCubic(u);
      const r = q.r0 + (q.r1 - q.r0) * e;
      const w = q.w0 + (q.w1 - q.w0) * u;
      const a = q.a0 * (q.linear ? Math.min(1, u * 8) * (1 - u) : (1 - u) * (1 - u));
      const cx = q.c.x + (q.follow ? this.fox : 0), cy = q.c.y + (q.follow ? this.foy : 0);
      q.soft?.draw(cx, cy, r, w * 2.4, a * 0.6);
      q.hot?.draw(cx, cy, r, w * 0.35, a);
      if (u >= 1) { this.dropStrip(q.soft); this.dropStrip(q.hot); this.rings.splice(i, 1); }
    }
    return this.rings.length > 0;
  }

  private drawNeedles(t: number): boolean {
    if (!this.needles.length) return false;
    const u = t - this.needleAt;
    const grow = easeOutBack(seg(u, 0, 140), 1.8);
    const down = 1 - easeInOutCubic(seg(u, 350, 800));
    if (u > 820) { for (const n of this.needles) { n.s.anchor.set(0.5); this.give(n.s); } this.needles = []; return false; }
    const cx = this.needleC.x + this.fox, cy = this.needleC.y + this.foy;
    const thick = Math.max(0.6, 0.5 * (this.geo?.unit ?? 1));
    for (const n of this.needles) {
      const L = n.len * grow * (0.35 + 0.65 * down);
      n.s.position.set(cx + Math.cos(n.ang) * this.needleR, cy + Math.sin(n.ang) * this.needleR);
      n.s.rotation = n.ang + n.tilt * (1 - down);
      n.s.scale.set(Math.max(0.001, L / NEEDLE_W), thick);
      n.s.alpha = 0.95 * down * Math.min(1, u / 40);
    }
    return true;
  }

  protected override clearOwn(): void {
    for (const p of this.poles) { this.give(p.ring); this.give(p.halo); this.give(p.glow); }
    this.poles = [];
    for (const q of this.streaks) { this.dropStrip(q.soft); this.dropStrip(q.hot); this.give(q.head); }
    this.streaks = [];
    for (const q of this.rings) { this.dropStrip(q.soft); this.dropStrip(q.hot); }
    this.rings = [];
    for (const n of this.needles) { n.s.anchor.set(0.5); this.give(n.s); }
    this.needles = [];
    this.build = null;
    for (const p of this.parts) { p.scaleX = 0; }
    for (const p of this.shadeParts) p.scaleX = 0;
    if (this.pc) this.pc.visible = false;
    if (this.pcShade) this.pcShade.visible = false;
    this.fieldOn = false;
  }

  override destroy(): void {
    if (this.destroyed) return;
    super.destroy(); // the root's children (the filings' container and every strip) are destroyed with it
    this.build = null;
    this.parts = [];
    this.shadeParts = [];
    this.pcShade = null;
    this.strips = [];
    this.ringPool = [];
    this.pc = null;
  }
}
