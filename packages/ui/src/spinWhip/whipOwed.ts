/**
 * THE NUMBERS A SPIN WHIP IS STILL HOLDING BACK (R-SPINETAIL-WHIP-01, R-REALTIME-STATS-01). The game commits a hit or a gain at once; the
 * whip shows it later, as that minion's needle lands or its spines burst. Each minion has one running amount withheld from its badge
 * (`fx/statHold`, an `effect` hold), and each step changes it at its own moment. The Shop and the fight both keep their steps here.
 */
import { holdOrigin, releaseStat, replaceHold } from '../fx/statHold';

export type Gain = { attack: number; health: number };
export interface OwedStep { /** ms from now */ at: number; attack: number; health: number }
/** Runs `run` in `ms`; returns what `cancel` takes. */
export interface Later { later: (run: () => void, ms: number) => number; cancel: (id: number) => void }
interface Pending { when: number; attack: number; health: number }
interface Owed { held: Gain; until: number; timers: [Later, number][]; pending: Pending[] }
/** Two steps this close are one moment (the two halves of a +1/+1): they change the badge in the same frame. */
const SAME_MS = 24;
const owed = new Map<string, Owed>();
const SLACK = 700;
function show(uid: string): void {
  const o = owed.get(uid);
  if (!o) return;
  const left = o.until - performance.now();
  if (left <= 0 || (Math.abs(o.held.attack) < 0.5 && Math.abs(o.held.health) < 0.5)) { releaseStat(uid); return; }
  replaceHold(uid, { attack: Math.round(o.held.attack), health: Math.round(o.held.health) }, { origin: 'effect', ttlMs: left + SLACK });
}
/** Withhold `g` more of this minion's number from now, and change what is withheld at each step. */
export function owe(uid: string, g: Gain, steps: readonly OwedStep[], clock: Later): void {
  const now = performance.now(), last = Math.max(0, ...steps.map((s) => s.at));
  let o = owed.get(uid);
  if (!o || o.until <= now) { o = { held: { attack: 0, health: 0 }, until: 0, timers: [], pending: [] }; owed.set(uid, o); }
  const mine = o;
  mine.held.attack += g.attack; mine.held.health += g.health;
  mine.until = Math.max(mine.until, now + last);
  show(uid);
  for (const s of steps) {
    const when = now + s.at, near = mine.pending.find((p) => Math.abs(p.when - when) < SAME_MS);
    if (near) { near.attack += s.attack; near.health += s.health; continue; }
    const step: Pending = { when, attack: s.attack, health: s.health };
    mine.pending.push(step);
    mine.timers.push([clock, clock.later(() => {
      if (owed.get(uid) !== mine) return;
      mine.pending.splice(mine.pending.indexOf(step), 1);
      mine.held.attack += step.attack; mine.held.health += step.health;
      show(uid);
    }, s.at)]);
  }
}
/** Nothing is owed any more: every number is shown as it is. */
export function forgetOwed(): void {
  for (const [uid, o] of owed) { for (const [clock, id] of o.timers) clock.cancel(id); if (holdOrigin(uid) === 'effect') releaseStat(uid); }
  owed.clear();
}
/** The page's own timer: a fight's steps. */
export const WALL: Later = { later: (run, ms) => window.setTimeout(run, ms), cancel: (id) => window.clearTimeout(id) };
