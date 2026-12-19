/**
 * SUNMANE'S SOLAR WAVE, drawn (R-FX-SUNMANE-WAVE-01; the plan and timing are `wavePlan.ts`).
 *
 * One play per spreading-Rally swing: a soft sun forms where the wave leaves (the attacker's arc, or the rune's socket),
 * one clean ring of daylight rolls out, and every Beast it reaches gets a soft wash of light, a thin ring out from its
 * frame and a small pop. Green with a gold core. No rays, no flames, no slam ring.
 *
 * The house pattern (`multicast/dropFx.ts`): the textures are painted ONCE, a stage keeps its sprites and is pooled, the
 * play draws on the FX clock (`pixiFx.addUpdater`, so a Skip races it), everything is warmed at boot (`Game.tsx`) and a
 * hard stop clears it. Coordinates are CONCEPT px (a 190 px minion frame) and the stage is scaled to the real frame.
 * Every frame is a fold of time alone (`drawSolarWave`), so it never reads layout: the spots are measured once, when the
 * swing begins (`measureSolarSwing`).
 */
import { Container, Sprite, Texture } from 'pixi.js';
import { pixiFx } from '../pixiFx';
import { sfx } from '../sfx';
import { WAVE, arcLevel, planSwing, waveCues, type Pt, type SpreadWave, type SwingPlan, type WaveGeometry } from './wavePlan';

// ───────────────────────────────────────────── easing ─────────────────────────────────────────────────────────────
const clamp = (x: number, a = 0, b = 1): number => Math.min(b, Math.max(a, x));
const seg = (t: number, a: number, b: number): number => clamp((t - a) / (b - a));
const sst = (a: number, b: number, x: number): number => { const t = seg(x, a, b); return t * t * (3 - 2 * t); };
const eOut = (x: number): number => 1 - (1 - x) ** 3;
const lerp = (a: number, b: number, u: number): number => a + (b - a) * u;

/** The concept's "Green, gold core" palette. */
const K0 = { glow: 'rgba(70,210,50,.95)', glowSoft: 'rgba(70,210,50,.45)', body: '#38c02e', core: '#ffd24a', hot: '#fff8dc' } as const;
/** The minion frame, concept px: 190 wide. The rim oval is centred 6.2 px below the frame's centre, radii 79 x 102. */
export const CARD_W = 190;
const RIM = { dy: 6.2, rx: 79, ry: 102 } as const;

// ───────────────────────────────────────────── the painted textures ───────────────────────────────────────────────
function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D | null] {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')];
}
const PIC = { SUN: 0, WAVE: 1, RING: 2, GLINT: 3, FLASH: 4 } as const;
/** Each picture's size in texture px. A sprite's `w`/`h` are the picture's FULL box in concept px (the receive ring's
 *  400 x 480 canvas is a 200 x 240 box at 2 px a concept px). */
const SIZE: ReadonlyArray<readonly [number, number]> = [[256, 256], [1024, 1024], [400, 480], [128, 128], [200, 240]];
let painted: Texture[] | null = null;
function textures(): Texture[] {
  if (painted) return painted;
  const out: Texture[] = [];
  const tex = (c: HTMLCanvasElement | null): Texture => (c ? Texture.from(c) : Texture.WHITE);
  { // the sun: a soft hot core and a green corona (`T.sun`). No spikes.
    const [c, g] = canvas(256, 256);
    if (g) {
      const r = g.createRadialGradient(128, 128, 0, 128, 128, 126);
      r.addColorStop(0, '#fff'); r.addColorStop(0.16, K0.hot); r.addColorStop(0.34, K0.core); r.addColorStop(0.6, K0.glowSoft); r.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = r; g.fillRect(0, 0, 256, 256);
    }
    out[PIC.SUN] = tex(g ? c : null);
  }
  { // the wave: one ring, a green body with a gold core and a hot line (`T.wave`, radius 490 of 1024)
    const [c, g] = canvas(1024, 1024);
    if (g) {
      g.beginPath(); g.arc(512, 512, 490, 0, Math.PI * 2);
      g.shadowColor = K0.glow; g.shadowBlur = 18; g.lineWidth = 12; g.strokeStyle = K0.body; g.stroke(); g.shadowBlur = 0;
      g.lineWidth = 5; g.strokeStyle = K0.core; g.stroke(); g.lineWidth = 2; g.strokeStyle = K0.hot; g.stroke();
    }
    out[PIC.WAVE] = tex(g ? c : null);
  }
  { // the receive ring: the frame's own oval, a thin line (`T.ring`, 2 px per concept px)
    const [c, g] = canvas(400, 480);
    if (g) {
      g.beginPath(); g.ellipse(200, 240, (RIM.rx + 3) * 2, (RIM.ry + 3) * 2, 0, 0, Math.PI * 2);
      g.shadowColor = K0.glow; g.shadowBlur = 10; g.lineWidth = 5; g.strokeStyle = K0.body; g.stroke(); g.shadowBlur = 0;
      g.lineWidth = 2.5; g.strokeStyle = K0.core; g.stroke(); g.lineWidth = 1; g.strokeStyle = K0.hot; g.stroke();
    }
    out[PIC.RING] = tex(g ? c : null);
  }
  { // the launch glint: a four-point sparkle (`T.glint`)
    const [c, g] = canvas(128, 128);
    if (g) {
      g.translate(64, 64);
      const ray = (l: number, w: number): void => { g.beginPath(); g.moveTo(-l, 0); g.quadraticCurveTo(0, -w, l, 0); g.quadraticCurveTo(0, w, -l, 0); g.fill(); };
      g.fillStyle = K0.core; g.shadowColor = K0.glow; g.shadowBlur = 8; ray(60, 7); g.rotate(Math.PI / 2); ray(42, 6);
      g.shadowBlur = 0; g.rotate(-Math.PI / 2); g.fillStyle = K0.hot; ray(40, 3); g.rotate(Math.PI / 2); ray(28, 3);
      const r = g.createRadialGradient(0, 0, 0, 0, 0, 16);
      r.addColorStop(0, '#fff'); r.addColorStop(0.5, K0.hot); r.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = r; g.beginPath(); g.arc(0, 0, 16, 0, Math.PI * 2); g.fill();
    }
    out[PIC.GLINT] = tex(g ? c : null);
  }
  { // the soft wash: the card's oval in the palette's hottest colour, a soft edge (the concept's `softFlash`, .22)
    const [c, g] = canvas(200, 240);
    if (g) {
      g.translate(100, 120); g.scale(1, (RIM.ry + 6) / (RIM.rx + 6));
      const r = g.createRadialGradient(0, 0, 0, 0, 0, RIM.rx + 6);
      r.addColorStop(0, K0.hot); r.addColorStop(0.86, K0.hot); r.addColorStop(1, 'rgba(255,248,220,0)');
      g.fillStyle = r; g.beginPath(); g.arc(0, 0, RIM.rx + 6, 0, Math.PI * 2); g.fill();
    }
    out[PIC.FLASH] = tex(g ? c : null);
  }
  painted = out;
  return out;
}

// ───────────────────────────────────────────── the picture, as a fold of time ─────────────────────────────────────
/** Where a play's sprites go: concept px, `add` the share drawn additively (the concept's `add`). */
export interface WaveSink { q(pic: number, x: number, y: number, w: number, h: number, rot: number, alpha: number, add: number): void }
/** One placed wave: its start (ms after the Rally), its source point, and each Beast's arc centre + landing. */
export interface PlacedWave { start: number; src: Pt; far: number; lands: Array<{ c: Pt; hit: number; m: number }> }

/** Every sprite of the play at `t` ms after the Rally (negative: the sun is forming). Pure. */
export function drawSolarWave(sink: WaveSink, t: number, waves: readonly PlacedWave[]): void {
  for (const w of waves) {
    const tl = t - w.start;
    if (tl < -WAVE.sunLead) continue;
    // The sun forms on the arc, then swells a little and fades as the wave leaves it.
    if (tl < WAVE.go + 120) {
      const sz = tl < WAVE.go ? eOut(seg(tl, -WAVE.sunLead, WAVE.go)) : 1 + 0.3 * eOut(seg(tl, WAVE.go, WAVE.go + 120));
      const al = tl < WAVE.go ? 1 : 1 - seg(tl, WAVE.go, WAVE.go + 120);
      sink.q(PIC.SUN, w.src.x, w.src.y, 120 * sz, 120 * sz, 0, al, 1);
    }
    // The launch glint pops and turns a quarter.
    if (tl >= 0 && tl <= WAVE.glint) {
      const u = tl / WAVE.glint, s = (1 + 0.5 * Math.sin(Math.PI * Math.min(1, u * 1.6))) * (1 - 0.5 * u);
      sink.q(PIC.GLINT, w.src.x, w.src.y, 64 * s, 64 * s, u * 0.8, 1 - sst(0.55, 1, u), 1);
    }
    // The one ring of daylight, out at 3 px a ms, fading as it passes the last Beast.
    if (tl >= WAVE.go) {
      const r = (tl - WAVE.go) * WAVE.v + WAVE.near;
      if (r < w.far) sink.q(PIC.WAVE, w.src.x, w.src.y, r * 2.09, r * 2.09, 0, 0.85 * (1 - sst(w.far - 300, w.far, r)), 0.6);
    }
    // Each Beast it reaches: a soft wash of daylight, a thin ring out from the frame, the card a touch brighter.
    for (const l of w.lands) {
      const b = tl - l.hit;
      if (b < 0) continue;
      if (b <= WAVE.light) {
        const u = b / WAVE.light;
        sink.q(PIC.SUN, l.c.x, l.c.y, 210, 240, 0, 0.3 * sst(0, 0.12, u) * (1 - sst(0.25, 1, u)), 1);
      }
      if (b <= WAVE.ring) {
        const u = b / WAVE.ring, s = lerp(1, 1.22 + 0.06 * l.m, eOut(u));
        sink.q(PIC.RING, l.c.x, l.c.y, 200 * s, 240 * s, 0, 0.95 * (1 - sst(0.3, 1, u)), 0.6);
      }
      if (b <= WAVE.flash) sink.q(PIC.FLASH, l.c.x, l.c.y, 200, 240, 0, 0.22 * Math.exp(-b * 0.014), 0);
    }
  }
}
/** How long a play runs, ms after the Rally. */
export function solarWaveLength(waves: readonly PlacedWave[]): number {
  let end = 0;
  for (const w of waves) {
    end = Math.max(end, w.start + WAVE.go + (w.far - WAVE.near) / WAVE.v, w.start + WAVE.glint);
    for (const l of w.lands) end = Math.max(end, w.start + l.hit + WAVE.flash);
  }
  return end;
}

// ───────────────────────────────────────────── one play's sprites ─────────────────────────────────────────────────
class Run {
  private readonly list: Sprite[] = [];
  private at = 0;
  private shown = 0;
  constructor(private readonly box: Container, private readonly tex: Texture, private readonly add: boolean) {}
  private grow(): Sprite {
    const s = new Sprite(this.tex);
    s.anchor.set(0.5);
    s.visible = false;
    if (this.add) s.blendMode = 'add';
    this.box.addChild(s);
    this.list.push(s);
    return s;
  }
  next(): Sprite {
    const s = this.list[this.at] ?? this.grow();
    this.at += 1;
    s.visible = true;
    return s;
  }
  end(): void {
    for (let i = this.at; i < this.shown; i++) this.list[i]!.visible = false;
    this.shown = this.at;
    this.at = 0;
  }
  /** Grow to `n` sprites now, hidden, so a play never grows mid-flight. */
  reserve(n: number): void { while (this.list.length < n) this.grow(); }
  get size(): number { return this.list.length; }
}

class WaveStage implements WaveSink {
  private readonly box = new Container();
  /** [pic][0 = laid over, 1 = added] */
  private readonly runs: Array<[Run, Run]> = [];
  private off: (() => void) | null = null;
  constructor() {
    const t = textures();
    const lay = new Container(), add = new Container();
    this.box.addChild(lay, add);
    for (let p = 0; p < SIZE.length; p++) this.runs[p] = [new Run(lay, t[p]!, false), new Run(add, t[p]!, true)];
    // A full row's worth up front, so a play never grows mid-flight: 2 waves x (sun, glint, ring) + 7 Beasts x 3.
    for (const p of [PIC.SUN, PIC.WAVE, PIC.RING, PIC.GLINT, PIC.FLASH]) for (const r of this.runs[p]!) r.reserve(p === PIC.SUN || p === PIC.RING ? 9 : p === PIC.FLASH ? 7 : 2);
  }
  q(pic: number, x: number, y: number, w: number, h: number, rot: number, alpha: number, add: number): void {
    if (alpha <= 0.003 || w <= 0 || h <= 0) return;
    const pair = this.runs[pic];
    if (!pair) return;
    const [tw, th] = SIZE[pic]!;
    for (let i = 0; i < 2; i++) {
      const part = i === 0 ? 1 - add : add;
      if (part <= 0.001) continue;
      const s = pair[i]!.next();
      s.position.set(x, y);
      s.scale.set(w / tw, h / th); // `w`/`h` are concept px; the ring is painted at 2 px a concept px, so it is drawn 200 x 240
      s.rotation = rot;
      s.alpha = Math.min(1, alpha * part);
    }
  }
  end(): void { for (const pair of this.runs) { pair[0].end(); pair[1].end(); } }
  mount(k: number): void { this.box.scale.set(k); this.off = pixiFx.mountLayer(this.box); }
  unmount(): void { this.off?.(); this.off = null; this.end(); this.end(); }
  destroy(): void { this.box.destroy({ children: true }); }
  get sprites(): number { let n = 0; for (const pair of this.runs) n += pair[0].size + pair[1].size; return n; }
}

// ───────────────────────────────────────────── the pool ───────────────────────────────────────────────────────────
const POOL_MAX = 2;
const pool: WaveStage[] = [];
const live = new Set<() => void>();
export const solarWaveLive = (): number => live.size;
export const solarWavePooled = (): number => pool.length;
/** Above this playback speed (a Skip) nothing is drawn; the numbers and arcs still land. */
export const SOLAR_WAVE_MAX_SPEED = 8;

const prefersReducedMotion = (): boolean =>
  typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** The small pop each Beast gives as the light reaches it (`softFlash`'s spring), a one-shot transform. */
function popFrames(): Keyframe[] {
  return Array.from({ length: 16 }, (_, i) => {
    const b = (WAVE.flash * i) / 15;
    return { scale: i === 15 ? '1' : (1 + 0.05 * Math.exp(-b * 0.0085) * Math.cos(b * 0.019)).toFixed(4) };
  });
}

// ───────────────────────────────────────────── measuring a swing, once ────────────────────────────────────────────
function frameRect(el: Element | null): { cx: number; cy: number; w: number } | null {
  const f = el?.querySelector('.cinner')?.getBoundingClientRect();
  if (f && f.width > 0) return { cx: f.left + f.width / 2, cy: f.top + f.height / 2, w: f.width };
  const b = el?.querySelector('.card')?.getBoundingClientRect();
  return b && b.width > 0 ? { cx: b.left + b.width / 2, cy: b.top + b.height / 2, w: b.width * 1.2347 } : null;
}
const unitEl = (uid: string): HTMLElement | null => document.querySelector<HTMLElement>(`[data-zone] .unit[data-uid="${uid}"]`);
/** The rune's socket on screen: the player's badge, or the foe's beside its portrait. */
function runeEl(runeId: string, side: 'player' | 'enemy'): HTMLElement | null {
  const all = [...document.querySelectorAll<HTMLElement>(`.questbadge.runebadge[data-source-id="${runeId}"]`)];
  return all.find((e) => e.classList.contains('combatopp-rune') === (side === 'enemy')) ?? null;
}

/** A swing measured: its scale, its plan (ms after the Rally) and the placed waves to draw. */
export interface MeasuredSwing {
  k: number;
  plan: SwingPlan;
  placed: PlacedWave[];
  /** Each wave's target cards (null: off screen), for the pop. */
  cards: Array<Array<HTMLElement | null>>;
}
/**
 * Read where every wave leaves from and where each of its Beasts sits, ONCE, as the swing begins (no layout is read
 * while it plays). Null when nothing is on screen to measure (a hidden board): the caller still lands the numbers.
 */
export function measureSolarSwing(waves: readonly SpreadWave[], attacker: string, side: 'player' | 'enemy', runeId: string, carried: (uid: string) => number): MeasuredSwing | null {
  if (typeof document === 'undefined' || waves.length === 0) return null;
  const atkF = frameRect(unitEl(attacker));
  let k = atkF ? atkF.w / CARD_W : 0;
  const cards: Array<Array<HTMLElement | null>> = [];
  const frames = waves.map((w, i) => {
    const els = w.targets.map((t) => unitEl(t.uid));
    cards[i] = els.map((e) => e?.querySelector<HTMLElement>('.card') ?? null);
    return els.map((e) => frameRect(e));
  });
  if (!(k > 0)) { const f = frames.flat().find((x) => x); k = f ? f.w / CARD_W : 0; }
  if (!(k > 0)) return null;
  const centre = (f: { cx: number; cy: number }): Pt => ({ x: f.cx / k, y: f.cy / k + RIM.dy });
  const apex = (f: { cx: number; cy: number }): Pt => { const c = centre(f); return { x: c.x, y: c.y - RIM.ry }; };
  const geo: WaveGeometry[] = waves.map((w, i) => {
    let src: Pt | null = null;
    if (w.fromRune) {
      const r = runeEl(runeId, side)?.getBoundingClientRect();
      if (r && r.width > 0) src = { x: (r.left + r.width / 2 + (r.width / 2) * 0.9) / k, y: (r.top + r.height / 2) / k };
    }
    if (!src && atkF) src = apex(atkF);
    return { src: src ?? { x: 0, y: 0 }, apexes: frames[i]!.map((f) => (f ? apex(f) : null)) };
  });
  const plan = planSwing(waves, geo, attacker);
  const placed: PlacedWave[] = waves.map((w, i) => {
    const g = geo[i]!;
    let far = 300;
    const lands: PlacedWave['lands'] = [];
    w.targets.forEach((t, j) => {
      const f = frames[i]![j];
      const a = g.apexes[j];
      if (a) far = Math.max(far, Math.hypot(a.x - g.src.x, a.y - g.src.y));
      if (f) lands.push({ c: centre(f), hit: plan.hits[i]![j]! - plan.starts[i]!, m: 1 + 0.3 * arcLevel(carried(t.uid) + t.attack) });
    });
    return { start: plan.starts[i]!, src: g.src, far: far + 200, lands };
  });
  return { k, plan, placed, cards };
}

// ───────────────────────────────────────────── a play ─────────────────────────────────────────────────────────────
export interface SolarWavePlay {
  swing: MeasuredSwing;
  waves: readonly SpreadWave[];
  /** Is each wave's source a carrier (or the rune), not Sunmane itself? Its call is softer and a touch higher. */
  carrier: readonly boolean[];
  speed?: number;
  /** Does this play make its sounds? */
  sound?: boolean;
}
/**
 * Play the swing's waves. Starts at `-WAVE.lead` ms (the sun forming before the Rally): call it that long before the
 * Rally. False if nothing could be drawn (the numbers and arcs are the caller's and land either way).
 */
export function playSolarWave(o: SolarWavePlay): boolean {
  const speed = o.speed ?? 1;
  if (typeof document === 'undefined' || pixiFx.renderer === null || speed > SOLAR_WAVE_MAX_SPEED) return false;
  const stage = pool.pop() ?? new WaveStage();
  stage.mount(o.swing.k);
  const rate = speed / Math.max(0.01, pixiFx.getTimeScale());
  const length = solarWaveLength(o.swing.placed);
  const moves: Animation[] = [];
  // Every sound and every pop, in time order, ms after the Rally.
  const cues: Array<{ at: number; fire: () => void }> = [];
  o.swing.placed.forEach((w, i) => {
    if (o.sound !== false) {
      for (const c of waveCues(w.lands.map((l) => l.hit), o.carrier[i] ?? false)) cues.push({ at: w.start + c.at, fire: () => sfx.solarWave(c.clip, c.gain, c.rate) });
    }
    if (prefersReducedMotion()) return;
    const els = o.swing.cards[i] ?? [];
    const hits = o.swing.plan.hits[i] ?? [];
    els.forEach((el, j) => {
      if (!el) return;
      cues.push({ at: hits[j]!, fire: () => {
        if (!el.isConnected || typeof el.animate !== 'function') return;
        try { moves.push(el.animate(popFrames(), { duration: WAVE.flash / speed, easing: 'linear' })); } catch { /* no pop */ }
      } });
    });
  });
  cues.sort((a, b) => a.at - b.at);
  let t = -WAVE.lead, done = false, next = 0;
  const finish = (): void => {
    if (done) return;
    done = true;
    clearTimeout(wall);
    stop();
    for (const a of moves) { try { a.cancel(); } catch { /* gone with its card */ } }
    stage.unmount();
    if (pool.length < POOL_MAX) pool.push(stage); else stage.destroy();
    live.delete(finish);
  };
  const stop = pixiFx.addUpdater((dtMs) => {
    if (done) return;
    t += dtMs * rate;
    if (t >= length) { finish(); return; }
    while (next < cues.length && t >= cues[next]!.at) { cues[next]!.fire(); next += 1; }
    drawSolarWave(stage, t, o.swing.placed);
    stage.end();
  });
  const wall = setTimeout(finish, (length + WAVE.lead) / speed + 800); // a hidden tab stops the frame clock
  live.add(finish);
  return true;
}

// ───────────────────────────────────────────── boot and teardown ──────────────────────────────────────────────────
/** End every play now. */
export function clearSolarWave(): void {
  for (const end of [...live]) end();
  live.clear();
}

let warmed = false;
/** WARM-UP, once at boot (`Game.tsx`): paint the textures and build one stage, each in its own task, decode the sounds,
 *  and upload the textures once a renderer is up, so the first Sunmane swing compiles nothing. */
export function warmSolarWave(): void {
  if (warmed || typeof document === 'undefined') return;
  warmed = true;
  sfx.warmClips(['fx/vo-b2-sunmane', 'fx/flurry-whoosh', 'fx/combo-punch']);
  setTimeout(() => {
    textures();
    setTimeout(() => {
      if (pool.length === 0) pool.push(new WaveStage());
      pixiFx.onRendererReady((renderer, slot) => {
        if (slot !== 'over') return;
        setTimeout(() => {
          const system = (renderer as unknown as { texture?: { initSource?: (s: unknown) => void } }).texture;
          for (const t of painted ?? []) { try { system?.initSource?.(t.source); } catch { /* the first play uploads it */ } }
        }, 0);
      });
    }, 0);
  }, 0);
  void import('../combatHardStop').then((m) => { m.onCombatHardStop(clearSolarWave); });
}

// DEV / perf bench: how many plays are on screen, and the stage's sprite count. Stripped from player builds.
if ((import.meta.env.DEV || import.meta.env.VITE_PERF_BENCH === '1') && typeof window !== 'undefined') {
  const w = window as unknown as { __swLive?: () => number; __swSprites?: () => number };
  w.__swLive = solarWaveLive;
  w.__swSprites = () => pool.reduce((n, s) => n + s.sprites, 0);
}
