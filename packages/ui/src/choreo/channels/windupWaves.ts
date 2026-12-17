import type { CombatEvent } from '@game/core';
import type { Moment } from '../compile';
import { struckUidsIn } from '../cardFx';
import { runeOfHit } from './runeHits';
import { defenderOf, ownStrikeAt } from './rallyFired';
import { wardGainSplitEnd } from '../hitReactions';

/**
 * DOES A WAVE VOLLEY SIT BETWEEN THIS SWING'S WIND-UP AND ITS OWN STRIKE? (Gasket, owner add 2026-10-10)
 *
 * Gasket's Rally sprays the whole board as one presentation WAVE per pass (`ctx.wave`), resolved inside the swing's
 * wind-up and BEFORE its own strike. A wave is never absorbed into the attack moment (`compileMoments` stops at a wave
 * boundary), so each pass is its own beat after the wind-up, and the strike is the beat after those.
 *
 * That is exactly the shape the PARK exists for (`holdAfterWindup`): the attacker holds its reared-back pose while the
 * clock runs through the volleys, then strikes on its own damage beat (or settles, if a volley killed its target).
 * Without the park the lunge's contact advanced the clock into the first VOLLEY, so the strike looked like it dealt
 * the spray and the real hit landed a beat later on nothing.
 *
 * A forced Echo spray (Echohorn → Fel Spikes) is already parked by its `rally` signal; this is the general rule for
 * any wave the swing's own wind-up produced. Pure, scans forward from the attack moment's end: true at the first wave
 * event before the attacker's own strike lands, false at the strike, a new attack, or the end of the log.
 */
export function wavesAheadOf(moment: Moment, events: CombatEvent[], attackerUid: string | null): boolean {
  if (attackerUid === null) return false;
  const defender = defenderOf(moment);
  for (let i = moment.end; i < events.length; i++) {
    const e = events[i]!;
    if (e.type === 'attack') return false;
    if (ownStrikeAt(events, i, attackerUid, defender)) return false;
    if (e.wave !== undefined) return true;
  }
  return false;
}

/**
 * DOES A WARD FORM BETWEEN THIS SWING'S WIND-UP AND ITS OWN STRIKE? (R-FX-WARD-GAIN-THEN-BREAK-01)
 *
 * Rossler's Charming wards the swing's target as the swing winds up, and that Ward is its own beat when this very hit
 * breaks it (`wardGainSplitEnd`). Like a wave volley, that beat sits between the wind-up and the strike, so the
 * attacker parks in its reared-back pose while the Ward forms, then strikes on its own damage beat. Without the park
 * the lunge's contact advanced the clock into the Ward beat and the hit landed a beat late on nothing.
 */
export function wardGainAheadOf(moment: Moment, events: CombatEvent[], attackerUid: string | null): boolean {
  if (attackerUid === null) return false;
  const defender = defenderOf(moment);
  for (let i = moment.end; i < events.length; i++) {
    const e = events[i]!;
    if (e.type === 'attack') return false;
    if (ownStrikeAt(events, i, attackerUid, defender)) return false;
    if (e.type === 'shieldUp' && wardGainSplitEnd(events, i) > i) return true;
  }
  return false;
}

/**
 * THE BREATH AFTER A PASS (owner 2026-11-12, Gasket: "a 200ms pause AFTER the damage is dealt before any followup
 * reactions occur"). `shown` is the beat on screen; when it is a wave pass whose dealing card has a `pass` binding
 * with a `settleMs`, the clock holds that much longer before the next beat (a Rad Rachel tendril, the next pass, the
 * parked strike). 0 for everything else. `resolve` is `bindingFor` in the app (injected so this stays pure).
 */
export function passSettleMs(
  shown: Moment | undefined,
  events: CombatEvent[],
  cardIds: ReadonlyMap<string, string>,
  resolve: (cardId: string | null, kind: Moment['kind']) => { fanOut?: string; settleMs?: number } | null,
): number {
  if (!shown || shown.primary.wave === undefined) return 0;
  for (let i = shown.start; i < shown.end; i++) {
    const e = events[i];
    if (e?.type !== 'dmg' || e.wave === undefined || typeof e.source !== 'string' || runeOfHit(e) !== null) continue;
    const b = resolve(cardIds.get(e.source) ?? null, shown.kind);
    return b?.fanOut === 'pass' ? Math.max(0, b.settleMs ?? 0) : 0;
  }
  return 0;
}

/**
 * The PASS a moment is, when its dealer's `pass` binding draws it with a scene (Gasket, R-FELFIRE-FX-01): who throws it
 * and who it strikes (a Ward-blocked minion included). Null for everything else, after one field read. The beat clock
 * asks this of the beat that is COMING, so the scene can draw in before the damage shows.
 */
export function scenePassOf(
  moment: Moment | undefined,
  events: CombatEvent[],
  cardIds: ReadonlyMap<string, string>,
  resolve: (cardId: string | null, kind: Moment['kind']) => { fanOut?: string; scene?: string } | null,
): { source: string; struck: string[]; wave: number } | null {
  if (!moment || moment.primary.wave === undefined) return null;
  for (let i = moment.start; i < moment.end; i++) {
    const e = events[i];
    if ((e?.type !== 'dmg' && e?.type !== 'shield') || e.wave === undefined || typeof e.source !== 'string' || runeOfHit(e) !== null) continue;
    const b = resolve(cardIds.get(e.source) ?? null, moment.kind);
    if (b?.fanOut !== 'pass' || b.scene === undefined) return null;
    return { source: e.source, struck: struckUidsIn(events, moment.start, moment.end), wave: moment.primary.wave };
  }
  return null;
}
