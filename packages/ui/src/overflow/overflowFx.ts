/**
 * OVERFLOW, playing it for Squatimus (R-SQUATIMUS-WRAITHS-01, owner 2026-12-20: "Into Wraiths, with the waves", "Grave magic"). In a
 * fight, in the Shop, at Start and End of Turn, on both sides. The shared opening is `wraithDraw.ts`, his payoff `squatDraw.ts`, when
 * everything happens `overflowTiming.ts`.
 *
 * One call is one ECHO: every body it had no room for leaps at once, and every Squatimus on that board pays them out together. The answer
 * says when each payout reaches each minion (that is when its number goes up), the same answer whether or not anything can be drawn.
 * Echoes close together play over each other; nothing here ever makes anything wait.
 *
 * Another Overflow card can reuse the opening with its own payoff: `buildOpening` / `drawOpening` only need where the magic goes.
 */
import { pixiFx } from '../pixiFx';
import { FireStage, moveCard } from '../felFire/fireStage';
import { K } from '../felFire/fireMesh';
import { cardReady, CutCard, levelBox, paintCard } from '../shardStream/cardCut';
import { onShopAction } from '../fx/actionPressure';
import { place } from '../thaneClang/clangFx';
import { sfx, type SfxHandle } from '../sfx';
import { stageScale } from '../stage';
import { bodyPicture } from './bodyCards';
import { GRAVE_TEAL } from './overflowFuel';
import { OVERFLOW, type Slam, slamOf, slamsFor, waveAt } from './overflowTiming';
import { PITCH } from './overflowPlan';
import { drawPayoff, type Payoff, payoffEnd, REAR_FROM, rearPose, struckFlash, struckScale, struckTint, STRUCK_MS } from './squatDraw';
import { CARD_W, RX, RY } from './strokes';
import { buildOpening, drawOpening, GHOST_TINT, type GhostPose, ghostPose, type Opening } from './wraithDraw';

/** Above this playback speed (a Skip) nothing is drawn; the numbers still land on time. */
const MAX_SPEED = 8;
const POOL_MAX = 2;
/** Room for six bodies' magic at once. */
export const WRAITH_PICTURES = 4600;
/** How far apart the two rows lie in the concept, and how high the bodies hang in it. */
const ROWS = 333, HANG = 160;

export interface RowCard { uid: string; el: Element | null }
export interface NoRoomBody { cardId: string; golden: boolean }
export interface WraithOpts {
  /** The Squatimuses that pay, in the order they do. */ givers: readonly string[];
  /** The bodies with no room, in order. */ bodies: readonly NoRoomBody[];
  /** Everyone standing on that side, left to right. */ row: readonly RowCard[];
  enemy: boolean; /** Where the bodies come from (screen px along the row); the middle of the row when nothing on the board made them. */ from?: number | null;
  speed?: number; /** Start this long (ms at 1x) from now. */ delayMs?: number; shop?: boolean;
}
export interface WraithPlan {
  /** When the payout of `body` (its place in `bodies`) by `giver` reaches `uid`: ms at 1x from now. */
  at: (body: number, giver: string, uid: string) => number;
  /** When the last number goes up. */ last: number;
}

interface Lit { el: Element; x: number; cut: CutCard; painted: boolean }
interface Play {
  shop: boolean; stage: WraithStage; t: number; speed: number; opening: Opening; payoff: Payoff; bodies: readonly NoRoomBody[]; lits: (Lit | null)[]; cards: (Element | null)[];
  hits: { at: number; j: number }[]; next: number; reared: boolean; begun: boolean; raised: Element[]; sound: SfxHandle | null; end: () => void;
}

/** One play's drawing surface: the magic and the waves under the cards; over them the leaping bodies and the lit card copies. Pooled. */
class WraithStage {
  readonly fire = new FireStage(GRAVE_TEAL, WRAITH_PICTURES);
  private readonly cuts: CutCard[] = [];
  private used = 0;
  constructor() { this.add(); }
  private add(): CutCard { const c = new CutCard(GRAVE_TEAL); this.fire.overBox.addChildAt(c.mesh, 0); this.cuts.push(c); return c; }
  cut(): CutCard { if (this.used >= this.cuts.length) this.add(); return this.cuts[this.used++]!; }
  get firstCut(): CutCard { return this.cuts[0]!; }
  release(): void { this.fire.unmount(); for (const c of this.cuts) c.clear(); this.used = 0; }
  destroy(): void { for (const c of this.cuts) c.destroy(); this.fire.destroy(); }
}

const pool: WraithStage[] = [];
const live = new Set<Play>();
export const wraithsLive = (): number => live.size;

const STEP = 1000 / 120;
const PUNCHES = Math.round(STRUCK_MS / STEP);
const PUNCH: Keyframe[] = Array.from({ length: PUNCHES + 1 }, (_, i) => ({ scale: i === PUNCHES ? '1' : struckScale(i * STEP).toFixed(4) }));
function rearKeys(slams: readonly number[]): { frames: Keyframe[]; ms: number } {
  const ms = slams[slams.length - 1]! + 420 - REAR_FROM, n = Math.round(ms / STEP);
  return { ms, frames: Array.from({ length: n + 1 }, (_, i) => { const p = rearPose(REAR_FROM + (ms * i) / n, slams); return { scale: i === n ? '1 1' : `${p.sx.toFixed(4)} ${p.sy.toFixed(4)}` }; }) };
}

interface Laid { scale: number; y: number; xs: number[]; cards: (Element | null)[]; home: boolean[] }
const mid = (l: number[]): number => [...l].sort((a, b) => a - b)[l.length >> 1]!;
/**
 * Where a row's cards lie, in screen px / `scale`. Read once: a slot still opening (the first arrival) or closing (the dead) is taken
 * as already done, because that is how the row stands by the time the wave rolls along it.
 */
function layOut(row: readonly RowCard[]): Laid | null {
  const spots = row.map((c) => (c.el ? place(c.el) : null)), seen = spots.filter((p) => p !== null && p.w > 0);
  if (seen.length === 0) return null;
  const scale = mid(seen.map((p) => p!.w)) / CARD_W, y = mid(seen.map((p) => p!.y));
  const units = row.map((c) => c.el?.closest<HTMLElement>('.row > .unit') ?? null), box = units.find((u) => u)?.parentElement ?? null;
  const full = Math.max(0, ...units.map((u) => u?.offsetWidth ?? 0));
  const moving = !!box && full > 0 && [...box.children].some((u) => u.classList.contains('unit') && ((u as HTMLElement).offsetWidth < full * 0.98 || u.classList.contains('dying')));
  const n = row.length, r = box?.getBoundingClientRect(), pitch = (full + (box ? parseFloat(getComputedStyle(box).columnGap) || 0 : 0)) * stageScale();
  const xs = row.map((_, i) => {
    const p = spots[i];
    if (moving && r && units[i]) return r.left + r.width / 2 + (i - (n - 1) / 2) * pitch;
    if (!p) return NaN;
    const u = units[i]?.getBoundingClientRect();
    return u && u.width > 0 && Math.abs(p.x - (u.left + u.width / 2)) > u.width * 0.25 ? u.left + u.width / 2 : p.x;
  });
  if (xs.some((x) => !Number.isFinite(x))) return null;
  return { scale, y: y / scale, xs: xs.map((x) => x / scale), cards: spots.map((p) => p?.el ?? null), home: spots.map((p) => p !== null && Math.abs(p.y - y) < p.w * 0.25) };
}
/** How far over their row the bodies hang: half way to the other row, so neither is covered. */
function hangOf(scale: number): number {
  const [a, b] = ['tavern', 'warband'].map((z) => document.querySelector(`.zone[data-zone="${z}"] .row`)?.getBoundingClientRect());
  const gap = a && b && a.height > 0 && b.height > 0 ? Math.abs(a.top + a.height / 2 - b.top - b.height / 2) / scale : ROWS;
  return Math.min(HANG, Math.max(90, (gap * HANG) / ROWS));
}

function open(o: WraithOpts, laid: Laid, slams: readonly Slam[], givers: readonly number[], speed: number, delay: number): Play {
  const stage = pool.pop() ?? new WraithStage(), { xs, y, scale } = laid, inw = o.enemy ? 1 : -1;
  const left = xs[0]!, right = xs[xs.length - 1]!, from = o.from !== undefined && o.from !== null && Number.isFinite(o.from) ? o.from / scale : (left + right) / 2;
  const payoff: Payoff = { row: xs, y, givers, slams };
  const opening = buildOpening({ bodies: o.bodies.length, from, left, right, y, inw, hang: hangOf(scale), into: givers.map((g) => xs[g]!) });
  stage.fire.mount(scale);
  const until = payoffEnd(payoff), rate = speed / Math.max(0.01, pixiFx.getTimeScale()); // the FX clock already carries a Skip's extra speed
  let done = false;
  const hits = slams.flatMap((s) => xs.map((x, j) => ({ at: waveAt(s, x - xs[givers[s.giver]!]!), j }))).sort((a, b) => a.at - b.at);
  const play: Play = {
    shop: o.shop === true, stage, t: -delay, speed, opening, payoff, bodies: o.bodies, cards: laid.cards, hits, next: 0, reared: false, begun: false, raised: [], sound: null,
    lits: laid.cards.map((el, i) => (el && laid.home[i] ? { el, x: xs[i]!, cut: stage.cut(), painted: false } : null)),
    end: () => {
      if (done) return;
      done = true;
      clearTimeout(wall);
      stop();
      live.delete(play);
      for (const u of play.raised) u.removeAttribute('data-rearing');
      stage.release();
      if (pool.length < POOL_MAX) pool.push(stage); else stage.destroy();
    },
  };
  const ghosts = o.bodies.map(() => stage.cut()), shown = o.bodies.map(() => false);
  const wall = setTimeout(() => play.end(), (delay + until + 6000) / Math.min(1, speed)); // a hidden tab stops the frame clock
  const stop = pixiFx.addUpdater((dt) => {
    play.t += dt * rate;
    if (play.t >= until) { play.end(); return; }
    frame(play, ghosts, shown);
  });
  live.add(play);
  return play;
}

const pose: GhostPose = { x: 0, y: 0, s: 1, lift: 0, al: 0, er: 0, flash: 0 };
function frame(play: Play, ghosts: readonly CutCard[], shown: boolean[]): void {
  const { t, opening, payoff, stage } = play, { buf } = stage.fire.under;
  if (t < 0) return;
  beats(play);
  buf.reset();
  play.payoff.givers.forEach((g, i) => { // the shadow that slides away as he rears
    const u = rearPose(t, mine(payoff, i)).lift;
    if (u > 0.01) buf.q(K.DARK, payoff.row[g]! + 46 * u, payoff.y + 62 * u, RX * 1.9, RY * 1.85, 0, 0, 0.85 * Math.min(1, u * 1.6), 0);
  });
  play.bodies.forEach((b, i) => {
    const c = opening.bodies[i]!, g = ghosts[i]!, on = ghostPose(t, c, opening, pose);
    if (on && !shown[i]) { const tex = bodyPicture(b.cardId, b.golden); if (tex) { g.lendCard(tex); shown[i] = true; } }
    if (on) buf.q(K.DARK, pose.x + 46 * pose.lift, pose.y + 62 * pose.lift, RX * pose.s * 1.9, RY * pose.s * 1.85, 0, 0, 0.75 * pose.al * Math.max(0, 1 - pose.er * 2), 0);
    g.drawWraith(pose.x, pose.y, pose.s, pose.er, pose.flash, on ? pose.al : 0, GHOST_TINT);
  });
  drawOpening(buf, t, opening);
  drawPayoff(buf, t, payoff);
  stage.fire.under.commit();
  light(play);
}
/** The slams that are this Squatimus's own. With more than two, the rest rear with the second. */
const mine = (p: Payoff, giver: number): number[] => {
  const own = p.slams.filter((s) => s.giver === giver).map((s) => s.at);
  return own.length ? own : [p.slams[p.slams.length - 1]!.at];
};

/** What happens once, on its moment: the sound, his rear and slam, and each card's punch as the wave passes under it. */
function beats(play: Play): void {
  const { t, payoff } = play;
  if (!play.begun) { play.begun = true; play.sound = sfx.graveMagic(play.speed, payoff.slams.length > 1); }
  if (!play.reared && t >= REAR_FROM) {
    play.reared = true;
    payoff.givers.forEach((g, i) => {
      const card = play.cards[g], unit = card?.closest('.unit'), k = rearKeys(mine(payoff, i));
      if (!card) return;
      const up = unit ?? card; // outside a fight the card is its own slot
      up.setAttribute('data-rearing', ''); // over his neighbours while he is up (styles.css)
      play.raised.push(up);
      moveCard(card, k.frames, k.ms, play.speed);
    });
  }
  if (play.raised.length && t >= payoff.slams[payoff.slams.length - 1]!.at + 420) { for (const u of play.raised) u.removeAttribute('data-rearing'); play.raised = []; }
  for (; play.next < play.hits.length && play.hits[play.next]!.at <= t; play.next++) {
    const { j } = play.hits[play.next]!, el = play.cards[j];
    if (el && !payoff.givers.includes(j)) moveCard(el, PUNCH, STRUCK_MS, play.speed);
  }
}

/** The cards flashing as the wave reaches them, never their numbers. One card is copied a frame, well before its light is due. */
function light(play: Play): void {
  let painting = play.t > 200;
  play.lits.forEach((l, j) => {
    if (!l) return;
    if (painting && !l.painted && cardReady(l.el)) { painting = false; l.painted = true; l.cut.setCard(paintCard(l.el, true, levelBox(l.el, 0)), pixiFx.renderer); }
    let b = -1;
    for (const h of play.hits) if (h.j === j && play.t >= h.at) b = play.t - h.at;
    const s = play.payoff.givers.includes(j) ? rearPose(play.t, mine(play.payoff, play.payoff.givers.indexOf(j))).sx : struckScale(b);
    l.cut.drawLit(l.x, play.payoff.y, s, b < STRUCK_MS ? struckFlash(b) : 0, struckTint(b));
  });
}

/** One Echo's Overflow, paid out by every Squatimus on that board. */
export function playWraiths(o: WraithOpts): WraithPlan {
  const speed = o.speed !== undefined && o.speed > 0 && Number.isFinite(o.speed) ? o.speed : 1, delay = Math.max(0, o.delayMs ?? 0);
  const slams = slamsFor(o.bodies.length, o.givers.length), idx = new Map(o.row.map((c, i) => [c.uid, i]));
  const givers = o.givers.map((g) => idx.get(g) ?? -1);
  const laid = typeof document === 'undefined' || slams.length === 0 ? null : layOut(o.row);
  const x = (uid: string): number | null => { const i = idx.get(uid); return i === undefined ? null : laid ? laid.xs[i]! : i * PITCH; };
  const at = (body: number, giver: string, uid: string): number => {
    const g = o.givers.indexOf(giver), s = slams[slamOf(body, Math.max(0, g), o.bodies.length, o.givers.length)] ?? { at: OVERFLOW.slam }, a = x(o.givers[(s as Slam).giver ?? 0] ?? giver), b = x(uid);
    return delay + (a === null || b === null ? s.at : waveAt(s as Slam, b - a));
  };
  const last = Math.max(delay + OVERFLOW.slam, ...o.row.flatMap((c) => o.bodies.flatMap((_, b) => o.givers.map((g) => at(b, g, c.uid)))));
  if (laid && pixiFx.renderer !== null && speed <= MAX_SPEED && givers.every((g) => g >= 0)) open(o, laid, slams, givers, speed, delay);
  return { at, last };
}

// Rapid Shop input (R-PERF-APM-01): an Overflow of an earlier action that has not started does not.
onShopAction((rapid) => { if (rapid) for (const p of [...live]) if (p.shop && !p.begun) p.end(); });

/** End every play now, with its sound: a seek, a reset, the hard stop. */
export function clearWraiths(): void {
  for (const p of [...live]) { p.sound?.stop(); p.end(); }
}

let warmed = false;
/** WARM-UP, once at boot: the shaders compiled and one stage built before the first one. The sounds load with the card (`CARD_FX_CLIPS`). */
export function warmWraiths(): void {
  if (warmed || typeof document === 'undefined') return;
  warmed = true;
  const stage = (): WraithStage => { if (pool.length === 0) pool.push(new WraithStage()); return pool[0]!; };
  setTimeout(stage, 0);
  pixiFx.onRendererReady((renderer, slot) => {
    if (slot === 'above') return;
    setTimeout(() => { const s = stage(); if (slot === 'under') s.fire.under.link(renderer); else s.firstCut.link(renderer); }, 0);
  });
  void import('../combatHardStop').then((m) => { m.onCombatHardStop(clearWraiths); });
}

// DEV / perf bench: how many are on screen, their clocks, and a way to set one off. Stripped from player builds.
if ((import.meta.env.DEV || import.meta.env.VITE_PERF_BENCH === '1') && typeof window !== 'undefined') {
  Object.assign(window as unknown as Record<string, unknown>, { __wraithsLive: wraithsLive, __wraiths: playWraiths, __wraithsT: () => [...live].map((p) => ({ t: Math.round(p.t), n: p.stage.fire.under.buf.n })) });
}
