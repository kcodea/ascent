/**
 * RAD RACHEL'S LIGHTNING HORNS, playing it (R-RACHEL-HORNS-01, owner 2026-12-20). Replaces the stock Demon tendril on every minion
 * her "When a Demon deals damage" gives to: in a fight, in the Shop and at End of Turn, on both sides. The picture is `hornsDraw.ts`.
 *
 * One trigger is one RUN of lightning down her row (`stormRow`). It answers when each minion is struck (that is when its number goes
 * up), the same answer whether or not anything can be drawn. It fires many times a fight, so:
 *  - every run plays over whatever is still up (nothing waits for anything), and the fight's clock is never held for it;
 *  - Rachels that fire on the same hit share ONE run: the lightning leaves each of them and a minion is struck once, by the nearest,
 *    with all of their gains together;
 *  - a Rachel triggered again while her horns are still up sends the lightning down the line again without raising them, as a
 *    lighter run with a quieter zap; the sound of runs close together is softened and thinned (`hornsMix.ts`).
 */
import { pixiFx } from '../pixiFx';
import { FireStage, moveCard } from '../felFire/fireStage';
import type { Fuel } from '../felFire/fireMesh';
import { cardReady, CutCard, levelBox, paintCard } from '../shardStream/cardCut';
import { onShopAction } from '../fx/actionPressure';
import { place, type Placed } from '../thaneClang/clangFx';
import { sfx, type SfxHandle } from '../sfx';
import { toStage } from '../stage';
import { holdStat } from '../fx/statHold';
import { buildStorm, drawStorm, rachelPose, RACHEL_MS, STORM_CARD_W, struckPose, STRUCK_MS, type Storm } from './hornsDraw';
import { RACHEL_ID, STORM, stormHitAt } from './hornsTiming';

/** Demon purple (the Imp buff's ramp, the concept's `vio`), with the light-on-the-table shapes (ribbons and rings). */
export const DEMON_VIO: Fuel = { ramp: ['#14042b', '#5a17bd', '#9a45ff', '#cf9bff', '#f6ecff'], dark: 'vec3(.028, .008, .06)', holy: true };

/** Above this playback speed (a Skip) nothing is drawn; the numbers still land on time. */
const MAX_SPEED = 8;
const POOL_MAX = 2;
/** Runs drawn at once in one play. Past it a new run is lighter (its numbers are not affected). */
const FULL_RUNS = 2;
/** The view's small shake as the horns strike (concept px), and how long it lasts. */
const SHAKE_PX = 3.5, SHAKE_MS = 420;

/** A card that is lit: its white hot copy, and where it is in the play's units. */
interface Lit { el: Element; x: number; y: number; k: number; tilt: number; cut: CutCard; painted: boolean }
/** One minion a run reaches. `lit`: null when its card is away from its slot (a lunge), so only the slot lights. */
interface Member { el: Element | null; lit: Lit | null; hit: number; self: boolean; moved: boolean }
interface Run { from: number; storm: Storm; members: Member[]; again: boolean; begun: boolean; shook: boolean; sound: SfxHandle | null; uids: string[] }
interface Play { shop: boolean; stage: StormStage; t: number; scale: number; speed: number; runs: Run[]; lits: Map<Element, Lit>; /** Push back the wall-clock backstop. */ arm: () => void; end: () => void }

/** One play's drawing surface: the light under the cards, and the lit card copies over them. Pooled. */
class StormStage {
  readonly fire = new FireStage(DEMON_VIO);
  private readonly cuts: CutCard[] = [];
  private used = 0;
  constructor() { this.addCut(); }
  private addCut(): CutCard {
    const c = new CutCard(DEMON_VIO);
    this.fire.overBox.addChildAt(c.mesh, 0);
    this.cuts.push(c);
    return c;
  }
  cut(): CutCard { return this.cuts[this.used++] ?? this.lend(); }
  private lend(): CutCard { const c = this.addCut(); this.used = this.cuts.length; return c; }
  get firstCut(): CutCard { return this.cuts[0]!; }
  release(): void {
    this.fire.unmount();
    for (const c of this.cuts) { c.clear(); c.mesh.position.set(0, 0); c.mesh.rotation = 0; }
    this.used = 0;
  }
  destroy(): void { for (const c of this.cuts) c.destroy(); this.fire.destroy(); }
}

const pool: StormStage[] = [];
const live = new Set<Play>();
export const stormsLive = (): number => live.size;

const STEP = 1000 / 120;
const sampled = (ms: number, at: (t: number) => number): Keyframe[] => {
  const n = Math.round(ms / STEP);
  return Array.from({ length: n + 1 }, (_, i) => ({ scale: i === n ? '1' : at((ms * i) / n).toFixed(4) }));
};
/** A struck card only punches in place (scale), so its row can still slide to make room. Rachel swells from the play's start. */
const PUNCH = sampled(STRUCK_MS, (b) => struckPose(b).s);
const SWELL = sampled(RACHEL_MS, (t) => rachelPose(t - STORM.lead).s);

const runEnd = (r: Run): number => r.from + STORM.lead + r.storm.end;
/** Its time in the concept's clock (0 = the trigger). */
const sketchT = (play: Play, r: Run): number => play.t - r.from - STORM.lead;

function open(scale: number, speed: number, shop: boolean): Play {
  const stage = pool.pop() ?? new StormStage();
  stage.fire.mount(scale);
  const rate = speed / Math.max(0.01, pixiFx.getTimeScale()); // the FX clock already carries a Skip's extra speed
  let done = false, wall: ReturnType<typeof setTimeout> | null = null;
  const play: Play = {
    shop, stage, t: 0, scale, speed, runs: [], lits: new Map(),
    arm: () => { if (wall) clearTimeout(wall); wall = setTimeout(() => play.end(), 8000 / Math.min(1, speed)); }, // a hidden tab stops the frame clock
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
  play.arm();
  const stop = pixiFx.addUpdater((dt) => {
    play.t += dt * rate;
    const under = stage.fire.under;
    under.buf.reset();
    let busy = false;
    for (const r of play.runs) {
      if (play.t >= runEnd(r)) continue;
      busy = true;
      const t = sketchT(play, r);
      if (t < -STORM.lead) continue;
      beats(play, r, t);
      drawStorm(under.buf, t, r.storm);
    }
    if (!busy) { play.end(); return; }
    under.commit();
    light(play);
  });
  live.add(play);
  return play;
}

/** What happens once, on its moment: the sound and Rachel's swell as it starts, the shake as the horns strike, each card's punch. */
function beats(play: Play, r: Run, t: number): void {
  if (!r.begun) {
    r.begun = true;
    r.sound = sfx.rachelHorns(play.speed, r.again);
    if (!r.again) for (const m of r.members) if (m.self && m.el) moveCard(m.el, SWELL, RACHEL_MS, play.speed);
  }
  if (!r.shook && !r.again && t >= STORM.strike) { r.shook = true; shakeRows(play.scale, play.speed); }
  for (const m of r.members) {
    if (m.moved || t < m.hit || !m.el) continue;
    m.moved = true;
    if (!m.self || r.again) moveCard(m.el, PUNCH, STRUCK_MS, play.speed);
  }
}

let shaking = 0;
/** The view's small shake, worn by the two rows (the compositor runs it alone). One at a time: a burst never adds up. */
function shakeRows(scale: number, speed: number): void {
  if (typeof document === 'undefined' || performance.now() < shaking) return;
  shaking = performance.now() + SHAKE_MS / speed;
  const n = Math.round(SHAKE_MS / STEP), k = SHAKE_PX * scale;
  const frames = Array.from({ length: n + 1 }, (_, i): Keyframe => {
    const b = (SHAKE_MS * i) / n, a = i === n ? 0 : k * Math.exp(-b * 0.011);
    return { translate: `${toStage(a * Math.sin(b * 0.083)).toFixed(2)}px ${toStage(a * Math.cos(b * 0.067)).toFixed(2)}px` };
  });
  for (const row of document.querySelectorAll(".zone[data-zone='tavern'] .row, .zone[data-zone='warband'] .row")) moveCard(row, frames, SHAKE_MS, speed);
}

/** The cards themselves flashing white hot and cooling through purple. One card is copied per frame, well before its light is due. */
function light(play: Play): void {
  const glow = new Map<Lit, { s: number; flash: number; tint: number }>();
  for (const r of play.runs) {
    const t = sketchT(play, r);
    if (t < -STORM.lead || play.t >= runEnd(r)) continue;
    for (const m of r.members) {
      if (!m.lit) continue;
      const p = m.self && !r.again ? rachelPose(t) : struckPose(t - m.hit), g = glow.get(m.lit);
      if (!g || p.flash > g.flash) glow.set(m.lit, p);
    }
  }
  let painting = true;
  for (const [l, p] of glow) {
    if (painting && !l.painted && cardReady(l.el)) {
      painting = false;
      l.painted = true;
      l.cut.setCard(paintCard(l.el, true, levelBox(l.el, l.tilt)), pixiFx.renderer);
    }
    l.cut.mesh.position.set(l.x, l.y);
    l.cut.mesh.rotation = l.tilt;
    l.cut.drawLit(0, 0, l.k * p.s, p.flash, p.tint);
  }
  for (const l of play.lits.values()) if (!glow.has(l)) l.cut.mesh.visible = false;
}

/** One minion of a row, as the caller sees it: its card on screen, where its slot is (screen px; a card mid-lunge is drawn at its
 *  slot), and how many places it is from the nearest Rachel that fired (0 = a Rachel that fired). */
export interface StormMember { uid: string; el: Element | null; at?: { x: number; y: number }; far: number }
export interface StormOpts {
  /** The Rachels that fired (their uids, each also a member with `far` 0). */ rachels: readonly string[];
  /** Her side: the horns curl up past her top edge on yours, and are turned over on the enemy's. */ enemy: boolean;
  speed?: number; /** Start this long (ms at 1x) from now. */ delayMs?: number; shop?: boolean;
}

/** When each Rachel last raised her horns (performance.now at 1x of their start). */
const hornsAt = new Map<string, number>();
/** Uids of the Rachels on screen that are raising (or have just raised) their horns: a test hook. */
export const hornsRaisedAt = (uid: string): number | undefined => hornsAt.get(uid);

/**
 * Send one run of lightning down a row. Returns, for each member's uid, when it is struck (ms at 1x from now). The answer does not
 * depend on whether anything can be drawn.
 */
export function stormRow(members: readonly StormMember[], o: StormOpts): Map<string, number> {
  const speed = o.speed !== undefined && o.speed > 0 && Number.isFinite(o.speed) ? o.speed : 1, delay = Math.max(0, o.delayMs ?? 0);
  const out = new Map<string, number>();
  for (const m of members) out.set(m.uid, delay + stormHitAt(m.far));
  if (members.length === 0 || typeof document === 'undefined') return out;
  // Her horns rise unless they are still up from her trigger before.
  const now = performance.now() + delay / speed, horned = new Set<string>();
  for (const uid of o.rachels) {
    const was = hornsAt.get(uid);
    if (was === undefined || (now - was) * speed >= STORM.again) { horned.add(uid); hornsAt.set(uid, now); }
  }
  if (pixiFx.renderer === null || speed > MAX_SPEED) return out;
  const placed = members.map((m) => (m.el ? place(m.el) : null)), sized = placed.find((p): p is Placed => p !== null && p.w > 0);
  if (!sized) return out;
  let play = [...live].find((p) => p.speed === speed && p.shop === (o.shop === true) && Math.abs(p.scale - sized.w / STORM_CARD_W) / p.scale < 0.04) ?? null;
  const scale = play?.scale ?? sized.w / STORM_CARD_W;
  // Positions in the play's units, in row order (left to right on screen).
  const pts = members.map((m, i) => {
    const p = placed[i], at = m.at ?? (p ? { x: p.x, y: p.y } : null);
    return at ? { m, p, x: at.x / scale, y: at.y / scale } : null;
  }).filter((v): v is NonNullable<typeof v> => v !== null).sort((a, b) => a.x - b.x);
  if (pts.length === 0) return out;
  const again = horned.size === 0;
  play ??= open(scale, speed, o.shop === true);
  const busy = play.runs.filter((r) => play!.t < runEnd(r) && !r.again).length;
  const storm = buildStorm(pts.map((q) => ({ x: q.x, y: q.y, far: q.m.far })), pts.flatMap((q, i) => (o.rachels.includes(q.m.uid) ? [{ i, horns: horned.has(q.m.uid) }] : [])), o.enemy ? 1 : -1, again || busy >= FULL_RUNS);
  const to = play;
  const memberOf = (q: (typeof pts)[number], i: number): Member => {
    const home = q.p && Math.hypot(q.p.x / scale - q.x, q.p.y / scale - q.y) < 0.25 * STORM_CARD_W;
    return { el: q.m.el, lit: home && q.p ? litAt(to, q.p) : null, hit: storm.row[i]!.hit, self: q.m.far === 0, moved: false };
  };
  play.runs.push({ from: play.t + delay, storm, members: pts.map(memberOf), again, begun: false, shook: false, sound: null, uids: pts.map((q) => q.m.uid) });
  play.arm();
  return out;
}

const litAt = (play: Play, p: Placed): Lit => {
  let l = play.lits.get(p.el);
  if (!l) { l = { el: p.el, x: p.x / play.scale, y: p.y / play.scale, k: p.w / STORM_CARD_W / play.scale, tilt: p.tilt, cut: play.stage.cut(), painted: false }; play.lits.set(p.el, l); }
  return l;
};

// ───────────────────────────────────────────── the Shop ─────────────────────────────────────────────
const boardUnit = (uid: string): Element | null => document.querySelector(`[data-zone="warband"] [data-uid="${uid}"]`);
/** Your board's minions, left to right (the Shop's row). */
const boardRow = (): { uid: string; el: Element; x: number }[] =>
  [...document.querySelectorAll('[data-zone="warband"] .row .card[data-uid]')]
    .map((el) => ({ uid: el.getAttribute('data-uid') ?? '', el, x: el.getBoundingClientRect().left }))
    .filter((c) => c.uid !== '')
    .sort((a, b) => a.x - b.x);

interface ShopRun { rachel: string; at: number; hit: (uid: string) => number | null; given: Set<string> }
const shopRuns: ShopRun[] = [];
/**
 * Outside a fight each gain arrives on its own: one record per minion she gives to. The whole of her row is struck by one run (she
 * gives to every minion you have), started on the first of them; a gain for a minion that run has not struck yet joins it, and one
 * for a minion it has already given to means she triggered again: a new run. Returns when this minion is struck (ms from now), or
 * null when she or it is not on the board (the caller keeps the stock tendril).
 */
export function askStorm(rachelUid: string, targetUid: string): number | null {
  if (typeof document === 'undefined') return null;
  if (!boardUnit(rachelUid) || !boardUnit(targetUid)) return null;
  const now = performance.now();
  const open = [...shopRuns].reverse().find((r) => r.rachel === rachelUid && now - r.at < STORM.join && !r.given.has(targetUid));
  for (let i = shopRuns.length - 1; i >= 0; i--) if (now - shopRuns[i]!.at > 2000) shopRuns.splice(i, 1);
  if (open) { open.given.add(targetUid); return open.hit(targetUid); }
  const row = boardRow(), me = row.findIndex((c) => c.uid === rachelUid);
  if (me < 0) return null;
  const hits = stormRow(row.map((c, i) => ({ uid: c.uid, el: c.el, far: Math.abs(i - me) })), { rachels: [rachelUid], enemy: false, shop: true });
  const at = now;
  const run: ShopRun = {
    rachel: rachelUid, at, given: new Set([targetUid]),
    // asked for late: its lightning may already have passed it, so it is struck as soon as it can be
    hit: (uid) => { const h = hits.get(uid); return h === undefined ? null : Math.max(h - (performance.now() - at), STORM.step); },
  };
  shopRuns.push(run);
  return run.hit(targetUid);
}
/** End of Turn: a gift from `from` to `uid`, if it is Rachel's, joins her run of lightning and its number waits for it. False when
 *  it is not hers or there is no run to wait for (the caller plays its own effect). */
export function stormHold(from: { cardId: string; uid: string }, uid: string, attack: number, health: number): boolean {
  const at = from.cardId === RACHEL_ID && (attack > 0 || health > 0) ? askStorm(from.uid, uid) : null;
  if (at === null) return false;
  holdStat(uid, { attack: Math.max(0, attack), health: Math.max(0, health) }, { origin: 'cue', startAt: at });
  return true;
}
// Rapid Shop input (R-PERF-APM-01): a run of an earlier action that has not started does not.
onShopAction((rapid) => {
  if (!rapid) return;
  for (const p of live) if (p.shop) p.runs = p.runs.filter((r) => r.begun);
});

/** End every run now, with its sound: a seek, a reset, the hard stop. */
export function clearStorms(): void {
  for (const p of [...live]) {
    for (const r of p.runs) r.sound?.stop();
    p.end();
  }
  hornsAt.clear();
  shopRuns.length = 0;
}

let warmed = false;
/** WARM-UP, once at boot: the shaders compiled and one stage built before her first trigger. Her sounds load with her card
 *  (`CARD_FX_CLIPS`). */
export function warmRachelHorns(): void {
  if (warmed || typeof document === 'undefined') return;
  warmed = true;
  const stage = (): StormStage => { if (pool.length === 0) pool.push(new StormStage()); return pool[0]!; };
  setTimeout(stage, 0);
  pixiFx.onRendererReady((renderer, slot) => {
    if (slot === 'above') return;
    setTimeout(() => {
      const s = stage();
      if (slot === 'under') { s.fire.under.link(renderer); return; }
      s.fire.over.link(renderer); s.firstCut.link(renderer);
    }, 0);
  });
  void import('../combatHardStop').then((m) => { m.onCombatHardStop(clearStorms); });
}

// DEV / perf bench: how many are on screen, and a way to set one off. Stripped from player builds.
if ((import.meta.env.DEV || import.meta.env.VITE_PERF_BENCH === '1') && typeof window !== 'undefined') {
  Object.assign(window as unknown as Record<string, unknown>, { __stormsLive: stormsLive, __storm: stormRow });
}
