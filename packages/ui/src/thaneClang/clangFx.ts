/**
 * LIEUTENANT THANE'S CLANG, playing it (R-THANE-CLANG-01, owner 2026-12-18). Replaces the Dwarf ribbon on every ally his Rally
 * gives Attack to: in a fight, in the Shop, at Start and End of Turn, on both sides. The picture is `clangDraw.ts`.
 *
 * `thaneClang` is asked once per swing-set and answers when each ally is struck (ms at 1x from now): that is when its number
 * goes up, and the answer is the same whether or not anything can be drawn. The Shop asks one ally at a time (`askClang`);
 * an ally asked for before the blow joins the swing already under way.
 */
import { offSpot } from '../landingSpot';
import { pixiFx } from '../pixiFx';
import { HOLY_GOLD } from '../felFire/fireMesh';
import { FireStage, moveCard } from '../felFire/fireStage';
import { cardCentre, cardReady, CutCard, frameBox, levelBox, paintCard } from '../shardStream/cardCut';
import { toStage } from '../stage';
import { sfx, type SfxHandle } from '../sfx';
import { allyPose, CLANG, CLANG_CARD_W, clangPasses, drawPass, hitAt, planPass, thanePose, type Caster, type Pass, type SwordPose } from './clangDraw';
import { loadSword, SwordMesh, uploadSword } from './swordMesh';

/** Above this playback speed (a Skip) nothing is drawn; the numbers still land on time. */
const MAX_SPEED = 8;
const POOL_MAX = 2;
/** A swing asked for while the last is still going waits its turn, but never longer than this (1x): a long chain lets go. */
const MAX_WAIT_MS = 2 * CLANG.gap;

/** A card that is lit: its white hot copy, and where it is in the play's units. */
interface Lit { el: Element; x: number; y: number; k: number; tilt: number; cut: CutCard; painted: boolean }
interface Swing { pass: Pass; S: Caster; thane: Lit; allies: Lit[]; begun: boolean; hit: boolean[]; sound: SfxHandle | null; late: (SfxHandle | null)[] }
interface Play { key: Element; stage: ClangStage; t: number; scale: number; speed: number; swings: Swing[]; lits: Map<Element, Lit>; end: () => void }

/** One play's drawing surface: the fire's two layers, the sword over the sparks, and the lit cards under them. Pooled. */
class ClangStage {
  readonly fire = new FireStage(HOLY_GOLD);
  readonly sword = new SwordMesh();
  private readonly cuts: CutCard[] = [];
  private used = 0;
  constructor() { this.fire.overBox.addChild(this.sword.mesh); this.addCut(); }
  private addCut(): CutCard {
    const c = new CutCard(HOLY_GOLD);
    this.fire.overBox.addChildAt(c.mesh, 0);
    this.cuts.push(c);
    return c;
  }
  cut(): CutCard { return this.cuts[this.used++] ?? this.addCut(); }
  get firstCut(): CutCard { return this.cuts[0]!; }
  release(): void {
    this.fire.unmount();
    this.sword.clear();
    for (const c of this.cuts) { c.clear(); c.mesh.position.set(0, 0); c.mesh.rotation = 0; }
    this.used = 0;
  }
  destroy(): void { for (const c of this.cuts) c.destroy(); this.sword.destroy(); this.fire.destroy(); }
}

const pool: ClangStage[] = [];
const live = new Set<Play>();
export const clangsLive = (): number => live.size;

export interface Placed { el: Element; x: number; y: number; w: number; tilt: number }
/** Where a card lies on screen, and how far over it is tilted (Thane is leaning back into his attack when he swings). */
export function place(unit: Element): Placed | null {
  const el = unit.querySelector('.card') ?? unit;
  const m = typeof getComputedStyle === 'function' ? /^matrix\(([^,]+),([^,]+)/.exec(getComputedStyle(unit).transform) : null;
  const tilt = m ? Math.atan2(+m[2]!, +m[1]!) : 0, f = frameBox(el, levelBox(el, tilt));
  if (!f) return null;
  const c = cardCentre(f), off = offSpot(unit);
  return { el, x: c.x + off.x, y: c.y + off.y, w: f.w, tilt };
}

const STEP = 1000 / 120;
const sampled = (ms: number, at: (t: number) => Keyframe): Keyframe[] => {
  const n = Math.round(ms / STEP);
  return Array.from({ length: n + 1 }, (_, i) => (i === n ? { scale: '1', rotate: '0rad', translate: '0px 0px' } : at((ms * i) / n)));
};
let thaneFrames: Keyframe[] | null = null;
const thaneKeys = (): Keyframe[] => (thaneFrames ??= sampled(CLANG.card, (t) => {
  const p = thanePose(t);
  return { scale: p.s.toFixed(4), rotate: `${p.rot.toFixed(4)}rad`, translate: '0px 0px' };
}));
const BRACE_MS = 50;
const allyKeys = (dir: number, scale: number): Keyframe[] => sampled(BRACE_MS + CLANG.hitEnd, (t) => {
  const p = allyPose(t - BRACE_MS, dir);
  return { scale: p.s.toFixed(4), rotate: '0rad', translate: `${toStage(p.x * scale).toFixed(2)}px 0px` };
});

function open(key: Element, scale: number, speed: number): Play {
  const stage = pool.pop() ?? new ClangStage();
  stage.fire.mount(scale);
  const rate = speed / Math.max(0.01, pixiFx.getTimeScale()); // the FX clock already carries a Skip's extra speed
  let done = false, wall: ReturnType<typeof setTimeout> | null = null;
  const swords: SwordPose[] = [];
  const play: Play = {
    key, stage, t: 0, scale, speed, swings: [], lits: new Map(),
    end: () => {
      if (done) return;
      done = true;
      if (wall) clearTimeout(wall);
      stop();
      live.delete(play);
      stage.release();
      if (pool.length < POOL_MAX) pool.push(stage); else stage.destroy();
    },
  };
  wall = setTimeout(() => play.end(), 8000 / Math.min(1, speed)); // a hidden tab stops the frame clock
  const stop = pixiFx.addUpdater((dt) => {
    play.t += dt * rate;
    const { under, over } = stage.fire;
    under.buf.reset(); over.buf.reset(); swords.length = 0;
    let busy = false;
    for (const w of play.swings) {
      const t = play.t - w.pass.from;
      if (t < CLANG.end) busy = true;
      if (t < 0 || t >= CLANG.end) continue;
      if (!w.begun) begin(play, w);
      const s = drawPass(under.buf, over.buf, t, w.S, w.pass);
      if (s) swords.push(s);
      w.pass.allies.forEach((a, i) => {
        if (w.hit[i] || t < hitAt(a.dist, a.far) - BRACE_MS) return;
        w.hit[i] = true;
        moveCard(w.allies[i]!.el, allyKeys(a.dir, play.scale), BRACE_MS + CLANG.hitEnd, speed);
      });
    }
    if (!busy) { play.end(); return; }
    under.commit(); over.commit();
    stage.sword.draw(swords);
    light(play);
  });
  live.add(play);
  return play;
}

/** A swing starts: its sound (one clang for each blow) and Thane's own card. */
function begin(play: Play, w: Swing): void {
  w.begun = true;
  w.sound = sfx.thaneClang(w.pass.allies.map((a) => hitAt(a.dist, a.far)), play.speed, w.pass.from > 0);
  moveCard(w.thane.el, thaneKeys(), CLANG.card, play.speed);
}

/** The cards themselves going white hot. One card is copied per frame, well before its light is due. */
function light(play: Play): void {
  const glow = new Map<Lit, { flash: number; tint: number; x: number; s: number; rot: number }>();
  const add = (l: Lit, p: ReturnType<typeof thanePose>): void => {
    const g = glow.get(l);
    if (!g || p.flash > g.flash) glow.set(l, p);
  };
  for (const w of play.swings) {
    const t = play.t - w.pass.from;
    if (t < 0 || t > CLANG.end) continue;
    add(w.thane, thanePose(t));
    w.pass.allies.forEach((a, i) => add(w.allies[i]!, allyPose(t - hitAt(a.dist, a.far), a.dir)));
  }
  let painting = true;
  for (const [l, p] of glow) {
    if (painting && !l.painted && cardReady(l.el)) {
      painting = false;
      l.painted = true;
      l.cut.setCard(paintCard(l.el, true, levelBox(l.el, l.tilt)), pixiFx.renderer);
    }
    l.cut.mesh.position.set(l.x + p.x, l.y);
    l.cut.mesh.rotation = l.tilt + p.rot;
    l.cut.drawLit(0, 0, l.k * p.s, p.flash, p.tint);
  }
}

export interface ClangAlly { el: Element; /** How many times he gave it Attack (a Gilded Thane can pick it twice). */ count?: number }
/**
 * Swing at these allies. `thane` and each `el` are the cards' units on screen. Returns, for each ally, when it is struck (ms at
 * 1x from now, one for every time it was given to), or null when Thane cannot be found on screen.
 */
export function thaneClang(thane: Element, allies: readonly ClangAlly[], o: { enemy?: boolean; speed?: number } = {}): number[][] | null {
  const speed = o.speed !== undefined && o.speed > 0 && Number.isFinite(o.speed) ? o.speed : 1;
  const at = place(thane), all = allies.map((a) => place(a.el));
  const first = all.find((p) => p !== null);
  if (!at || !first || allies.length === 0) return null;
  const scale = first.w / CLANG_CARD_W, u = (p: Placed): { x: number; y: number } => ({ x: p.x / scale, y: p.y / scale });
  const lifted = at.w / first.w > 1.1; // wound up for his attack, so nearer the camera: the sword is bigger, his swing is not doubled
  const S: Caster = { ...u(at), k: lifted ? 1.16 : 1, up: o.enemy ? -1 : 1 };
  const perAlly = clangPasses(allies.map((a) => Math.max(1, a.count ?? 1)));
  const swings = Math.max(...perAlly.flat()) + 1;

  const canDraw = pixiFx.renderer !== null && speed <= MAX_SPEED;
  let play = [...live].find((p) => p.key === thane && p.speed === speed) ?? null;
  const last = play?.swings[play.swings.length - 1], wait = play && last ? last.pass.from + CLANG.gap - play.t : 0;
  const start = Math.min(MAX_WAIT_MS, Math.max(0, wait)), drawn = canDraw && wait <= MAX_WAIT_MS;
  if (drawn && last && wait > 0) last.pass.hurry = 110;
  if (drawn) play ??= open(thane, scale, speed);

  const out: number[][] = allies.map(() => []);
  const lit = (p: Placed): Lit => {
    let l = play!.lits.get(p.el);
    if (!l) { l = { el: p.el, ...u(p), k: p.w / CLANG_CARD_W / scale, tilt: p.tilt, cut: play!.stage.cut(), painted: false }; play!.lits.set(p.el, l); }
    return l;
  };
  for (let k = 0; k < swings; k++) {
    const who = perAlly.flatMap((s, i) => (s.includes(k) ? [i] : []));
    const pass = planPass(S, who.map((i) => u(all[i] ?? first)), start + k * CLANG.gap, k < swings - 1 ? 110 : 0);
    who.forEach((i, n) => out[i]!.push(pass.from + hitAt(pass.allies[n]!.dist, pass.allies[n]!.far)));
    if (!drawn || !play) continue;
    play.swings.push({ pass: { ...pass, from: pass.from + play.t }, S, thane: lit(at), allies: who.map((i) => lit(all[i] ?? first)), begun: false, hit: who.map(() => false), sound: null, late: [] });
  }
  return out;
}

// ───────────────────────────────────────────── the Shop ─────────────────────────────────────────────
const boardUnit = (uid: string): Element | null => document.querySelector(`[data-zone="warband"] [data-uid="${uid}"]`);
/** A swing takes on an ally until this long (ms at 1x) after it began: well before its blow. A beat hands its gains out one by one. */
const JOIN_MS = 170;
/** This ally is struck by the swing already under way, if that swing has room for it. When it lands (ms from now), or null. */
function joinSwing(thane: Element, ally: Element): number | null {
  const play = [...live].find((p) => p.key === thane && p.speed === 1), w = play?.swings[play.swings.length - 1];
  if (!play || !w || w.allies.length >= 2 || play.t - w.pass.from > JOIN_MS) return null;
  const at = place(ally);
  if (!at || w.allies.some((l) => l.el === at.el)) return null;
  const l = play.lits.get(at.el) ?? { el: at.el, x: at.x / play.scale, y: at.y / play.scale, k: at.w / CLANG_CARD_W / play.scale, tilt: at.tilt, cut: play.stage.cut(), painted: false };
  play.lits.set(at.el, l);
  w.allies.push(l);
  w.hit.push(false);
  const pass = planPass(w.S, w.allies, w.pass.from, w.pass.hurry), hit = pass.allies[pass.allies.length - 1]!;
  w.pass = w.begun ? { ...pass, left: w.pass.left } : pass; // a sword already turning does not change its mind
  const land = w.pass.from + hitAt(hit.dist, hit.far) - play.t;
  if (w.begun) w.late.push(sfx.thaneClangHit(land));
  return land;
}
/**
 * Outside a fight each gain arrives on its own. Strikes this ally, with the swing already under way when there is one, and
 * returns when the wave lands on it (ms from now): its number waits until then. Null when Thane or the ally is not on the board
 * (the caller keeps the stock ribbon).
 */
export function askClang(thaneUid: string, allyUid: string): number | null {
  if (typeof document === 'undefined') return null;
  const thane = boardUnit(thaneUid), ally = boardUnit(allyUid);
  if (!thane || !ally) return null;
  return joinSwing(thane, ally) ?? thaneClang(thane, [{ el: ally }])?.[0]?.[0] ?? null;
}

/** End every swing now, with its sound: a seek, a reset, the hard stop. */
export function clearThaneClangs(): void {
  for (const p of [...live]) {
    for (const w of p.swings) for (const h of [w.sound, ...w.late]) h?.stop();
    p.end();
  }
}

let warmed = false;
/** WARM-UP, once at boot: the sword is decoded and on the GPU and the shaders compiled before his first Rally. */
export function warmThaneClang(): void {
  if (warmed || typeof document === 'undefined') return;
  warmed = true;
  void loadSword();
  sfx.warmThaneClang();
  const stage = (): ClangStage => { if (pool.length === 0) pool.push(new ClangStage()); return pool[0]!; };
  setTimeout(stage, 0);
  pixiFx.onRendererReady((renderer, slot) => {
    if (slot === 'above') return;
    setTimeout(() => {
      const s = stage();
      if (slot === 'under') { s.fire.under.link(renderer); return; }
      s.fire.over.link(renderer); s.sword.link(renderer); s.firstCut.link(renderer);
      uploadSword(renderer);
    }, 0);
  });
  void import('../combatHardStop').then((m) => { m.onCombatHardStop(clearThaneClangs); });
}

// DEV / perf bench: how many swings are on screen, and a way to set one off. Stripped from player builds.
if ((import.meta.env.DEV || import.meta.env.VITE_PERF_BENCH === '1') && typeof window !== 'undefined') {
  Object.assign(window as unknown as Record<string, unknown>, { __clangLive: clangsLive, __clang: thaneClang });
}
