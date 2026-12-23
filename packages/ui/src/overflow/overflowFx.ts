/**
 * OVERFLOW, playing it (R-SQUATIMUS-WRAITHS-01, owner 2026-12-20 and 21: "Into Wraiths", "Grave magic"). In a fight, in the Shop, at
 * Start and End of Turn, on both sides. The shared opening is `wraithDraw.ts`; the payoffs are `squatDraw.ts` (Squatimus's waves) and
 * `pickDraw.ts` (Bicycle Bob and Flowing Monk's ribbons, and a card that buffs only itself); which card gets which is `overflowKind.ts`,
 * who pays when `payoff.ts`.
 *
 * One call is one ECHO: every body it had no room for leaps at once, and every Overflow card on that board pays them out. The answer
 * says when each payout reaches each minion (that is when its number goes up), the same answer whether or not anything can be drawn.
 * Echoes close together play over each other; nothing here ever makes anything wait.
 *
 * Another Overflow card joins with one line in `overflowKind.ts` (one of these payoffs), or a payoff of its own beside them: the opening
 * only needs to know where the magic goes.
 */
import { atHome, type Home } from '../cardCarry';
import { CardFollow } from '../cardFollow';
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
import { OVERFLOW, waveAt } from './overflowTiming';
import { isRuneGiver, type Payer } from './overflowKind';
import { graveMix } from './overflowMix';
import { PITCH } from './overflowPlan';
import { type Gift, type Settled, settle } from './payoff';
import { arcOver, drawPicks, pickEnd, type PickScene } from './pickDraw';
import { drawArrival, drawPayoff, type Payoff, payoffEnd, REAR_LEAD, rearPose, struckFlash, struckScale, struckTint, STRUCK_MS } from './squatDraw';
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
  /** The Overflow cards that pay, in the order they do. */ payers: readonly Payer[]; /** Everything they give, in order. */ gifts: readonly Gift[];
  /** The bodies with no room, in order. */ bodies: readonly NoRoomBody[];
  /** Everyone standing on that side, left to right. */ row: readonly RowCard[];
  /** The badge of the rune that is one of `payers` (R-RUNE-OVERFLOW-FX-01); no `el`: it is not on screen. */ badge?: RowCard;
  enemy: boolean; /** Where the bodies come from (screen px along the row); the middle of the row when nothing on the board made them. */ from?: number | null;
  speed?: number; /** Start this long (ms at 1x) from now. */ delayMs?: number; shop?: boolean;
}
export interface WraithPlan {
  /** When the payout of `body` (its place in `bodies`) by `giver` reaches `uid`: ms at 1x from now. */
  at: (body: number, giver: string, uid: string) => number;
  /** When the last number goes up. */ last: number;
}

interface Lit { el: Element; cut: CutCard; painted: boolean }
/** A card that pays, on its feet: which of the row it is, when it goes up and when its magic is in. `up`: how far it rises. */
interface Riser { j: number; pays: readonly number[]; land: number; up: number; self: boolean; done: boolean }
/** Squatimus rears up over his neighbours; a card that picks only rises a little. */
const REAR = 0.26, RISE = 0.15;
interface Play {
  shop: boolean; stage: WraithStage; t: number; speed: number; opening: Opening; payoff: Payoff; picks: PickScene; risers: Riser[]; settled: Settled; bodies: readonly NoRoomBody[]; lits: (Lit | null)[]; cards: (Element | null)[];
  scale: number; /** Each of the row's own slot and how far it is from it; and what says so (`cardFollow.ts`). */ homes: Home[]; follow: (CardFollow | null)[];
  hits: { at: number; j: number }[]; next: number; begun: boolean; raised: { el: Element; until: number }[]; sound: SfxHandle | null; end: () => void;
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
  release(): void { this.fire.unmount(); for (const c of this.cuts) { c.clear(); c.mesh.position.set(0, 0); c.mesh.rotation = 0; } this.used = 0; }
  destroy(): void { for (const c of this.cuts) c.destroy(); this.fire.destroy(); }
}

const pool: WraithStage[] = [];
const live = new Set<Play>();
export const wraithsLive = (): number => live.size;

const STEP = 1000 / 120;
const PUNCHES = Math.round(STRUCK_MS / STEP);
const PUNCH: Keyframe[] = Array.from({ length: PUNCHES + 1 }, (_, i) => ({ scale: i === PUNCHES ? '1' : struckScale(i * STEP).toFixed(4) }));
/** How big a card that pays is drawn, with a punch of its own for each hit when it is itself what gets buffed. */
function riserPose(r: Riser, t: number): { sx: number; sy: number; lift: number } {
  const p = rearPose(t, r.pays, r.up, r.land);
  if (r.self) { const h = r.pays.reduce((m, a) => (t >= a ? a : m), -1); if (h >= 0) { const k = struckScale(t - h); p.sx *= k; p.sy *= k; } }
  if (r.up < REAR) p.lift *= 0.6;
  return p;
}
function rearKeys(r: Riser): { frames: Keyframe[]; ms: number } {
  const from = r.pays[0]! - REAR_LEAD, ms = r.pays[r.pays.length - 1]! + (r.self ? STRUCK_MS : 420) - from, n = Math.round(ms / STEP);
  return { ms, frames: Array.from({ length: n + 1 }, (_, i) => { const p = riserPose(r, from + (ms * i) / n); return { scale: i === n ? '1 1' : `${p.sx.toFixed(4)} ${p.sy.toFixed(4)}` }; }) };
}

interface Laid { scale: number; y: number; xs: number[]; cards: (Element | null)[]; /** The row is opening or closing: `xs` is where it will have come to rest. */ moving: boolean }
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
  return { scale, y: y / scale, xs: xs.map((x) => x / scale), cards: spots.map((p) => p?.el ?? null), moving };
}
/** A RUNE'S PLACE (R-RUNE-OVERFLOW-FX-01): one place past the end of the row nearest its badge, where its waves start. The magic goes to
 *  the badge itself and its light is drawn there, at its size. Read once, with the row. */
function seatBadge(laid: Laid, el: Element | null): Home {
  const r = el?.getBoundingClientRect(), left = laid.xs[0]!, right = laid.xs[laid.xs.length - 1]!, seen = !!r && r.width > 0;
  const bx = seen ? (r.left + r.width / 2) / laid.scale : -Infinity, x = bx > (left + right) / 2 ? right + PITCH : left - PITCH, off = atHome();
  if (seen) { off.dx = bx - x; off.dy = (r.top + r.height / 2) / laid.scale - laid.y; off.s = r.width / laid.scale / CARD_W; }
  return { x, y: laid.y, off };
}
/** How far over their row the bodies hang: half way to the other row, so neither is covered. */
function hangOf(scale: number): number {
  const [a, b] = ['tavern', 'warband'].map((z) => document.querySelector(`.zone[data-zone="${z}"] .row`)?.getBoundingClientRect());
  const gap = a && b && a.height > 0 && b.height > 0 ? Math.abs(a.top + a.height / 2 - b.top - b.height / 2) / scale : ROWS;
  return Math.min(HANG, Math.max(90, (gap * HANG) / ROWS));
}

function open(o: WraithOpts, laid: Laid, seat: Home | null, settled: Settled, idx: ReadonlyMap<string, number>, speed: number, delay: number): Play {
  const stage = pool.pop() ?? new WraithStage(), { y, scale } = laid, row = laid.xs, xs = seat ? [...row, seat.x] : row, inw = o.enemy ? 1 : -1;
  const left = row[0]!, right = row[row.length - 1]!, from = o.from !== undefined && o.from !== null && Number.isFinite(o.from) ? o.from / scale : (left + right) / 2;
  const { slams } = settled, at = (uid: string): number => idx.get(uid)!, hang = hangOf(scale), uids = o.row.map((c) => c.uid);
  const homes = xs.map((x, j): Home => (seat && j === row.length ? seat : { x, y, off: atHome() })), follow = laid.cards.map((el) => CardFollow.of(el));
  const payoff: Payoff = { row: xs, badge: seat !== null, y, cards: homes, givers: settled.squats.map(at), slams, rings: (s, j) => settled.waveRings(s, uids[j]!) };
  const picks: PickScene = {
    y, shared: settled.shared, own: settled.own.map((a) => ({ ...a, x: xs[at(a.uid)]!, b: homes[at(a.uid)]! })),
    picks: settled.picks.filter((p) => idx.has(p.to)).map((p) => ({ ...p, x: xs[at(p.to)]!, a: homes[at(p.giver)]!, b: homes[at(p.to)]!, arc: arcOver(xs[at(p.giver)]!, xs[at(p.to)]!, y, inw, hang / HANG) })),
  };
  const risers = settled.payers.map((p): Riser => ({ j: at(p.uid), pays: paysOf(settled, p), land: settled.arrive.get(p.uid)!, up: isRuneGiver(p.uid) ? 0 : p.kind === 'all' ? REAR : RISE, self: p.kind === 'self', done: false }));
  const opening = buildOpening({ bodies: o.bodies.length, from, left, right, y, inw, hang, into: risers.map((r) => xs[r.j]!) });
  opening.cards = risers.map((r) => homes[r.j]!);
  stage.fire.mount(scale);
  const until = Math.max(payoffEnd(payoff), pickEnd(picks)), rate = speed / Math.max(0.01, pixiFx.getTimeScale()); // the FX clock already carries a Skip's extra speed
  let done = false;
  const hits = [
    ...slams.flatMap((s) => row.map((x, j) => ({ at: waveAt(s, x - xs[payoff.givers[s.giver]!]!), j }))),
    ...picks.picks.map((p) => ({ at: p.hit, j: at(p.to) })), ...settled.own.filter((a) => a.kind === 'self').map((a) => ({ at: a.at, j: at(a.uid) })),
  ].sort((a, b) => a.at - b.at);
  const play: Play = {
    shop: o.shop === true, stage, t: -delay, speed, opening, payoff, picks, risers, settled, bodies: o.bodies, cards: laid.cards, hits, next: 0, begun: false, raised: [], sound: null,
    lits: laid.cards.map((el, i) => (el && follow[i] ? { el, cut: stage.cut(), painted: false } : null)), scale, homes, follow,
    end: () => {
      if (done) return;
      done = true;
      clearTimeout(wall);
      stop();
      live.delete(play);
      for (const u of play.raised) u.el.removeAttribute('data-rearing');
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
  play.follow.forEach((f, j) => { // where every card is now; what the row's own slide has left to do is part of it
    if (!f) return;
    const { now, y0 } = f.update(), h = play.homes[j]!, o = h.off!;
    o.dx = now.x / play.scale - h.x; o.dy = (now.y - y0) / play.scale; o.s = now.s; o.tilt = now.tilt;
  });
  beats(play);
  buf.reset();
  for (const r of play.risers) { // the shadow that slides away as it goes up
    const u = riserPose(r, t).lift;
    buf.on(play.homes[r.j]!);
    if (u > 0.01 && r.up > 0) buf.q(K.DARK, payoff.row[r.j]! + 46 * u, payoff.y + 62 * u, RX * 1.9, RY * 1.85, 0, 0, 0.85 * Math.min(1, u * 1.6), 0);
  }
  buf.free();
  play.bodies.forEach((b, i) => {
    const c = opening.bodies[i]!, g = ghosts[i]!, on = ghostPose(t, c, opening, pose);
    if (on && !shown[i]) { const tex = bodyPicture(b.cardId, b.golden); if (tex) { g.lendCard(tex); shown[i] = true; } }
    if (on) buf.q(K.DARK, pose.x + 46 * pose.lift, pose.y + 62 * pose.lift, RX * pose.s * 1.9, RY * pose.s * 1.85, 0, 0, 0.75 * pose.al * Math.max(0, 1 - pose.er * 2), 0);
    g.drawWraith(pose.x, pose.y, pose.s, pose.er, pose.flash, on ? pose.al : 0, GHOST_TINT);
  });
  drawOpening(buf, t, opening);
  for (const r of play.risers) if (!r.self) { buf.on(play.homes[r.j]!); drawArrival(buf, t - r.land, payoff.row[r.j]!, payoff.y); }
  buf.free();
  drawPayoff(buf, t, payoff);
  drawPicks(buf, t, play.picks);
  stage.fire.under.commit();
  light(play);
}
/** When this card pays: a Squatimus's own slams (with more than two of them, the rest rear with the second), else its own auras. */
function paysOf(s: Settled, p: Payer): number[] {
  if (p.kind !== 'all') return s.own.filter((a) => a.uid === p.uid).map((a) => a.at);
  const g = s.squats.indexOf(p.uid), own = s.slams.filter((x) => x.giver === g).map((x) => x.at);
  return own.length ? own : [s.slams[s.slams.length - 1]!.at];
}

/** What happens once, on its moment: the sound, each payer going up, and each card's punch as its buff gets there. */
function beats(play: Play): void {
  const { t } = play;
  if (!play.begun) { play.begun = true; play.sound = sfx.graveMagic(play.speed, graveMix(play.settled)); }
  for (const r of play.risers) {
    if (r.done || t < r.pays[0]! - REAR_LEAD) continue;
    r.done = true;
    const card = play.cards[r.j], k = rearKeys(r);
    if (!card) continue;
    if (r.up >= REAR) {
      const el = card.closest('.unit') ?? card; // outside a fight the card is its own slot
      el.setAttribute('data-rearing', ''); // over his neighbours while he is up (styles.css)
      play.raised.push({ el, until: r.pays[r.pays.length - 1]! + 420 });
    }
    const a = moveCard(card, k.frames, k.ms, play.speed);
    play.follow[r.j]?.own(a);
  }
  if (play.raised.some((u) => t >= u.until)) play.raised = play.raised.filter((u) => { if (t < u.until) return true; u.el.removeAttribute('data-rearing'); return false; });
  for (; play.next < play.hits.length && play.hits[play.next]!.at <= t; play.next++) {
    const { j } = play.hits[play.next]!, el = play.cards[j];
    if (el && !play.risers.some((r) => r.j === j)) { const a = moveCard(el, PUNCH, STRUCK_MS, play.speed); play.follow[j]?.own(a); }
  }
}

/** The cards flashing as their buff reaches them, never their numbers. One card is copied a frame, well before its light is due. */
function light(play: Play): void {
  let painting = play.t > 200;
  play.lits.forEach((l, j) => {
    if (!l) return;
    if (painting && !l.painted && cardReady(l.el)) { painting = false; l.painted = true; l.cut.setCard(paintCard(l.el, true, levelBox(l.el, play.follow[j]!.now.tilt)), pixiFx.renderer); }
    let b = -1;
    for (const h of play.hits) if (h.j === j && play.t >= h.at) b = play.t - h.at;
    const r = play.risers.find((x) => x.j === j), s = r ? riserPose(r, play.t).sx : struckScale(b);
    const { x, y, off } = play.homes[j]!;
    l.cut.mesh.position.set(x + off!.dx, y + off!.dy);
    l.cut.mesh.rotation = off!.tilt;
    l.cut.drawLit(0, 0, s * off!.s, b < STRUCK_MS ? struckFlash(b) : 0, struckTint(b));
  });
}

/** One Echo's Overflow, paid out by every Overflow card on that board. */
export function playWraiths(o: WraithOpts): WraithPlan {
  const speed = o.speed !== undefined && o.speed > 0 && Number.isFinite(o.speed) ? o.speed : 1, delay = Math.max(0, o.delayMs ?? 0);
  const s = settle(o.bodies.length, o.payers, o.gifts), idx = new Map(o.row.map((c, i) => [c.uid, i]));
  const laid = typeof document === 'undefined' || o.bodies.length === 0 || o.payers.length === 0 ? null : layOut(o.row);
  const seat = laid && o.badge ? seatBadge(laid, o.badge.el) : null;
  if (o.badge) idx.set(o.badge.uid, o.row.length);
  const x = (uid: string): number | null => { if (uid === o.badge?.uid) return seat ? seat.x : -PITCH; const i = idx.get(uid); return i === undefined ? null : laid ? laid.xs[i]! : i * PITCH; };
  const at = (body: number, giver: string, uid: string): number => {
    // The wave that carries it may be another Squatimus's (more than two of them share two slams).
    const by = s.squats.includes(giver) ? s.squats[Math.min(s.squats.indexOf(giver), OVERFLOW.cap - 1)]! : giver, a = x(by), b = x(uid);
    return delay + s.at(body, giver, a === null || b === null ? 0 : b - a);
  };
  const last = Math.max(delay + OVERFLOW.slam, ...o.gifts.map((g) => at(g.body, g.giver, g.to)));
  if (laid && pixiFx.renderer !== null && speed <= MAX_SPEED && o.payers.every((p) => idx.has(p.uid))) open(o, laid, seat, s, idx, speed, delay);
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
