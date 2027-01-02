/**
 * TANKERCHIEF, FRESH FROM THE FORGE, playing it (R-TANKERCHIEF-FORGE-01, owner 2027-01-02: "Fresh from the forge isn't bad but don't have other
 * minions react from it, only tankerchief", then "Build it"). It replaces the stock self-buff rings for what he gives himself.
 *
 * The picture is a look (`moveFx/forgeLook.ts`): it goes wherever his card goes, and plays on him alone. This file says when.
 */
import { pixiFx } from '../pixiFx';
import { MAX_SPEED, playLook } from '../moveFx/moveFx';
import { sfx } from '../sfx';
import { heldFor, holdStat, replaceHold, scheduleFor, type StatDelta } from '../fx/statHold';
import { shopInputRapid } from '../fx/actionPressure';
import { addHit, FORGE, hitFor } from './forgeTiming';

/** What one card has coming: the bursts asked for, and those already playing. */
interface Play { t: number; hits: number[]; begun: number; stops: Array<() => void>; end: () => void }
const live = new Map<Element, Play>();
export const forgeLive = (): number => live.size;

function open(card: Element, speed: number): Play {
  const rate = speed / Math.max(0.01, pixiFx.getTimeScale()); // the FX clock already carries a Skip's extra speed
  const play: Play = { t: 0, hits: [], begun: -Infinity, stops: [], end: () => { stop(); live.delete(card); } };
  const stop = pixiFx.addUpdater((dt) => {
    play.t += dt * rate;
    if (!card.isConnected || play.hits.every((h) => play.t >= h - FORGE.hit + FORGE.end)) { play.end(); return; } // a look ends by itself
    begin(card, play, speed);
  });
  live.set(card, play);
  return play;
}
/** Start each burst whose time to heat up has come. */
function begin(card: Element, play: Play, speed: number): void {
  for (const h of play.hits) {
    const into = play.t - (h - FORGE.hit);
    if (h <= play.begun || into < 0) continue;
    play.begun = h;
    const stop = playLook('tankerchief-forge', { to: [{ x: 0, y: 0, card }], speed, into });
    if (stop) play.stops.push(stop);
  }
}

/**
 * Heat him up so that he bursts `hitIn` ms (wall) from now. `unit`: him on screen, his `.unit` or his card. A call for less time than it
 * needs starts it part way in, so it is never late. False when nothing is drawn (a Skip, no such card).
 */
export function forgeBurst(unit: Element | null | undefined, hitIn: number, speed = 1): boolean {
  const rate = Number.isFinite(speed) && speed > 0 ? speed : 1;
  const card = unit && (unit.matches('.card') ? unit : unit.querySelector('.card'));
  if (!card || pixiFx.renderer === null || rate > MAX_SPEED) return false;
  const play = live.get(card) ?? open(card, rate);
  const hits = addHit(play.hits, play.t + hitIn * rate);
  if (hits.length > play.hits.length) { play.hits = hits; sfx.forgeBurst(hitIn, rate); begin(card, play, rate); }
  return true;
}

// ───────────────────────────────────────────── the Shop and End of Turn ─────────────────────────────────────────────
const boardCard = (uid: string): Element | null => document.querySelector(`[data-zone="warband"] [data-uid="${uid}"]`);
/**
 * Outside a fight: he raised himself. `gain` is his whole gain when nothing else is bringing his number (null: something is). He
 * bursts as the gains that set it off land on the others, or as his own does, and his number waits for it. Those holds are
 * placed in the same task as this call, in no fixed order, so they are read once it is over. False: nothing is drawn.
 */
export function shopForge(uid: string, gain: StatDelta | null, others: readonly string[], least = 0): boolean {
  if (typeof document === 'undefined' || pixiFx.renderer === null) return false;
  if (gain) holdStat(uid, gain, { origin: 'cue', startAt: hitFor([least]) });
  queueMicrotask(() => {
    const land = (u: string): number => { const h = heldFor(u); return h && h.attack > 0 ? scheduleFor(u)?.startAt ?? 0 : 0; };
    const hit = hitFor([least, land(uid), ...others.map(land)]), held = heldFor(uid);
    if (held && !shopInputRapid() && scheduleFor(uid)?.startAt !== hit) replaceHold(uid, held, { origin: 'cue', startAt: hit });
    forgeBurst(boardCard(uid), hit, 1);
  });
  return true;
}

/** End every burst now: a seek, a reset, the hard stop. */
export function clearForge(): void { for (const p of [...live.values()]) { p.end(); for (const stop of p.stops) stop(); } }

let warmed = false;
/** WARM-UP, once at boot: the sounds decoded before the first one. The picture is the looks' own, warmed with them. */
export function warmForge(): void {
  if (warmed || typeof document === 'undefined') return;
  warmed = true;
  sfx.warmForge();
  void import('../combatHardStop').then((m) => { m.onCombatHardStop(clearForge); });
}

// DEV / perf bench: how many cards have one, and a way to play one. Stripped from player builds.
if ((import.meta.env.DEV || import.meta.env.VITE_PERF_BENCH === '1') && typeof window !== 'undefined') {
  Object.assign(window as unknown as Record<string, unknown>, { __forgeLive: forgeLive, __forge: forgeBurst });
}
