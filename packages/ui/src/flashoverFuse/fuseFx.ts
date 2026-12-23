/**
 * FLASHOVER'S FUSE, playing it (R-FX-FLASHOVER-FUSE-01, owner 2026-12-19). Replaces the stock Dragon ribbon for the Attack
 * Flashover gives a Dragon that gained Health: in a fight, in the Shop, at Start and End of Turn, on both sides. The picture
 * is `fuseDraw.ts`; the surface is the fel fire's, burning Health red into Attack gold.
 *
 * Callers ask for one Dragon at a time (`flashoverFuse`) and get back the ms, at 1x, until its Attack ignites: that is when
 * its number goes up. Everything asked for in the same task joins ONE play, so Matriarch lighting six Dragons is two draw
 * calls and one flare on Flashover. A Dragon asked for again while its fuse is still burning rides that fuse (a fast repeat
 * never stacks fuses on a card); once it has ignited, a new gain lights a new one.
 */
import { pixiFx } from '../pixiFx';
import { FireStage, moveCard } from '../felFire/fireStage';
import { settledRect } from '../soulEdge/edgeFx';
import { sfx } from '../sfx';
import { heldFor, holdOrigin, holdStat, replaceHold } from '../fx/statHold';
import { shopInputRapid } from '../fx/actionPressure';
import type { BoardCard } from '@game/sim';
import { shopFuseShare } from './fuseShare';
import { drawFlare, drawFuse, flarePose, type Flared, FUSE, FUSE_CARD_W, FUSE_FUEL, type Fused } from './fuseDraw';

/** Above this playback speed (a Skip) nothing is drawn; the numbers still land. */
const MAX_SPEED = 8;
const POOL_WARM = 1;
const POOL_MAX = 3;
/** A second gain on a Dragon rides its fuse while there is at least this long (1x) left before it ignites. */
const JOIN_LEAD_MS = 40;
/** One flare on a Flashover however many Dragons it lights inside this long (1x). */
const FLARE_GAP_MS = 300;

interface Card extends Fused { el: Element }
interface Flare extends Flared { el: Element; posed: boolean }
interface Play { stage: FireStage; t: number; scale: number; speed: number; cards: Card[]; flares: Flare[]; end: () => void }

const pool: FireStage[] = [];
const live = new Set<Play>();
let opening: Play | null = null;
export const fusesLive = (): number => live.size;

const POSE_MS = 420;
let poseFrames: Keyframe[] | null = null;
const flareFrames = (): Keyframe[] => (poseFrames ??= Array.from({ length: 31 }, (_, i) => ({ scale: i === 30 ? '1' : flarePose((POSE_MS * i) / 30).toFixed(4) })));

function open(scale: number, speed: number): Play {
  if (opening && opening.speed === speed && Math.abs(opening.scale - scale) < 0.02) return opening;
  const stage = pool.pop() ?? new FireStage(FUSE_FUEL);
  stage.mount(scale);
  let done = false;
  const wall = setTimeout(() => play.end(), 4000 / Math.min(1, speed)); // a hidden tab stops the frame clock
  const play: Play = {
    stage, t: 0, scale, speed, cards: [], flares: [],
    end: () => {
      if (done) return;
      done = true;
      clearTimeout(wall);
      stop();
      live.delete(play);
      if (opening === play) opening = null;
      stage.unmount();
      if (pool.length < POOL_MAX) pool.push(stage); else stage.destroy();
    },
  };
  const rate = speed / Math.max(0.01, pixiFx.getTimeScale()); // the FX clock already carries a Skip's extra speed
  const stop = pixiFx.addUpdater((dt) => {
    play.t += dt * rate;
    const o = stage.over.buf, u = stage.under.buf;
    o.reset(); u.reset();
    let over = true;
    for (const f of play.flares) {
      if (play.t >= f.from + 520) continue;
      over = false;
      drawFlare(o, play.t, f);
      if (!f.posed && play.t >= f.from) { f.posed = true; moveCard(f.el, flareFrames(), POSE_MS, speed); }
    }
    for (const c of play.cards) {
      if (play.t >= c.from + FUSE.end) continue;
      over = false;
      drawFuse(o, u, play.t, c);
    }
    if (over) { play.end(); return; }
    stage.over.commit(); stage.under.commit();
  });
  live.add(play);
  opening = play;
  queueMicrotask(() => { if (opening === play) opening = null; });
  return play;
}

/** Where a card's middle lies, in screen px, and how wide it is: its RESTING place (a card just played is still sliding in). */
function placeOf(unit: Element): { el: Element; x: number; y: number; w: number } | null {
  const card = unit.querySelector('.card') ?? unit, r = settledRect(unit, card);
  return r.width > 0 ? { el: card, x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width } : null;
}

/**
 * Light the fuse on one Dragon. `giver` = the Flashover's unit on screen (null or the Dragon itself: no spark, the fuse just
 * lights), `target` = the Dragon's. Returns how long from now (ms, at 1x) until its Attack ignites, or null when nothing is
 * drawn (no renderer, a Skip, a card with no size): the caller keeps its stock presentation then.
 */
export function flashoverFuse(giver: Element | null, target: Element, speed = 1): number | null {
  const rate = Number.isFinite(speed) && speed > 0 ? speed : 1;
  if (pixiFx.renderer === null || rate > MAX_SPEED) return null;
  const T = placeOf(target);
  if (!T) return null;
  // A fast repeat on the same Dragon rides the fuse already burning there.
  for (const p of live) {
    if (p.speed !== rate) continue;
    for (const c of p.cards) {
      if (c.el !== T.el) continue;
      const left = c.from + FUSE.ignite - p.t;
      if (left >= JOIN_LEAD_MS) return left;
    }
  }
  const play = open(T.w / FUSE_CARD_W, rate), k = play.scale, x = T.x / k, y = T.y / k;
  const G = giver && giver !== target ? placeOf(giver) : null;
  const self = !G || G.el === T.el;
  if (G && !self) {
    const gx = G.x / k, gy = G.y / k;
    if (!play.flares.some((f) => f.el === G.el && play.t - f.from < FLARE_GAP_MS)) play.flares.push({ x: gx, y: gy, from: play.t + FUSE.flare, el: G.el, posed: false });
  }
  const first = play.cards.length === 0;
  play.cards.push({ x, y, from: play.t, seed: play.cards.length, giver: self || !G ? null : [G.x / k, G.y / k], el: T.el });
  if (first) sfx.flashoverFuse(rate);
  return FUSE.ignite;
}

// ───────────────────────────────────────────── the Shop ─────────────────────────────────────────────
const boardUnit = (uid: string): Element | null => document.querySelector(`[data-zone="warband"] [data-uid="${uid}"]`);
/**
 * Outside a fight: light the fuse on this board Dragon from that Flashover. Returns when it ignites (ms from now), or null when
 * nothing is drawn (the Dragon is not on the board, a Skip, the player acting three times a second). A number already held
 * for the fuse alone (Attack only, a `cue`'s) is moved to land at the ignite: a later wave starts its fuse later.
 */
export function askFuse(giverUid: string, targetUid: string): number | null {
  if (typeof document === 'undefined' || shopInputRapid()) return null;
  const target = boardUnit(targetUid);
  if (!target) return null;
  const at = flashoverFuse(boardUnit(giverUid), target, 1);
  const held = at !== null ? heldFor(targetUid) : null;
  if (held && held.health === 0 && holdOrigin(targetUid) === 'cue') replaceHold(targetUid, held, { origin: 'cue', startAt: at! });
  return at;
}

/**
 * A Shop gain on a board Dragon (`attack` / `health` as the gain was recorded, Flashover's share folded in): light its fuse
 * when Flashover gave some of that Attack. Returns how to hold the fuse's number (true when it held it: only when nothing else
 * is holding this unit's number), or null when there is no fuse.
 */
export function shopFuse(board: readonly BoardCard[], uid: string, attack: number, health: number): (() => boolean) | null {
  const share = shopFuseShare(board, uid, { attack, health });
  const at = share ? askFuse(share.giverUid, uid) : null;
  if (!share || at === null) return null;
  return () => {
    const o = holdOrigin(uid);
    if (o !== null && o !== 'intrinsic') return false;
    holdStat(uid, { attack: share.attack }, { origin: 'cue', startAt: at });
    return true;
  };
}

// ───────────────────────────────────────────── numbers ─────────────────────────────────────────────
const timers = new Set<ReturnType<typeof setTimeout>>();
/** Run `fn` in `ms` (wall), unless the fuses are cleared first (a seek, a reset, the hard stop). */
export function fuseLater(fn: () => void, ms: number): void {
  const id = setTimeout(() => { timers.delete(id); fn(); }, Math.max(0, ms));
  timers.add(id);
}

/**
 * THE HEALTH FIRST, THE ATTACK AT THE IGNITE: one hold carries a unit's whole withheld change, so this swaps it for one that
 * withholds only the Attack the fuse still carries. Everything else lands now (the spark has hit the Health number). The new
 * hold is the effect's (`effect`: nothing rolls it early) and the ignite rolls it; it fails open after `ttlMs` like any hold.
 */
export function showAllButAttack(uid: string, attack: number, ttlMs: number): void {
  const held = heldFor(uid);
  if (!held) return;
  const a = Math.min(Math.max(0, attack), Math.max(0, held.attack));
  if (a === held.attack && held.health === 0) return; // only the fuse's Attack is held already
  replaceHold(uid, { attack: a }, { origin: 'effect', ttlMs });
}

/**
 * A fight's Dragon whose number the fuse owns until it ignites (uid → `performance.now()` of the ignite). A Dragon that
 * buffed ITSELF in the same moment (Sparkscale's Growth) rolls its number from the self-buff path too, and that roll would
 * show the fuse's Attack before the fuse got there: `fuseOwnsRoll` tells the replay to leave the number to the fuse.
 */
const owned = new Map<string, number>();
export function claimFuseNumber(uid: string, igniteAtWall: number): void { owned.set(uid, Math.max(owned.get(uid) ?? 0, igniteAtWall)); }
/** Would a roll of this unit's number `ms` from now come before its fuse ignites? */
export function fuseOwnsRoll(uid: string, ms: number, now: number = typeof performance !== 'undefined' ? performance.now() : 0): boolean {
  const until = owned.get(uid);
  if (until === undefined) return false;
  if (now > until) { owned.delete(uid); return false; }
  return now + ms < until - 20;
}

/** End every play now: a seek, a reset, the hard stop. */
export function clearFuses(): void {
  for (const id of timers) clearTimeout(id);
  timers.clear();
  owned.clear();
  for (const p of [...live]) p.end();
}

let warmed = false;
/** WARM-UP, once at boot: the pool is built, the shader compiled and the sounds decoded before the first fuse. */
export function warmFlashoverFuse(): void {
  if (warmed || typeof document === 'undefined') return;
  warmed = true;
  sfx.warmFlashoverFuse();
  setTimeout(() => { if (pool.length < POOL_WARM) pool.push(new FireStage(FUSE_FUEL)); }, 0);
  pixiFx.onRendererReady((renderer, slot) => {
    if (slot === 'above') return;
    setTimeout(() => {
      if (pool.length === 0) pool.push(new FireStage(FUSE_FUEL));
      pool[0]![slot === 'under' ? 'under' : 'over'].link(renderer);
    }, 0);
  });
  void import('../combatHardStop').then((m) => { m.onCombatHardStop(clearFuses); });
}

// DEV / perf bench: how many plays are on screen, and a way to light one. Stripped from player builds.
if ((import.meta.env.DEV || import.meta.env.VITE_PERF_BENCH === '1') && typeof window !== 'undefined') {
  Object.assign(window as unknown as Record<string, unknown>, { __fuseLive: fusesLive, __fuse: flashoverFuse });
}
