import type { CombatEvent } from '@game/core';
import { hitReactionStart, wardGainSplitEnd } from './choreo/hitReactions';
import { isJoinedShout } from './choreo/dawnclawCalls';
import { giftEnd } from './choreo/partingGift';
import { strikeJoinsAxe } from './gallowsAxe/axePlan';
import { isGiftHit } from './jensenGift/giftTiming';
import { isOverflowTally } from './choreo/overflowBodies';
import { isQuestBeat } from './choreo/questBeats';
import { shopNoteOf } from './shopStir/shopNote';

/**
 * Group the combat event log into **beats** for the replay clock. A beat is one "moment" shown for a fixed
 * length before the next. Pure + deterministic (no React/DOM) so it's unit-testable.
 *
 * The shapes:
 * - An **action** (`attack` / `sc` / a lone `summon`) is its own beat — the wind-up.
 * - A run of **result** events (damage, shields, poison, deaths) collapses into ONE beat — the impact — so
 *   an attack's consequences land together.
 * - A run of **buff** events also collapses into one beat (a single effect buffing many minions at once —
 *   Grim's Deathrattle, a Rally aura — fires them together, not one at a time).
 * - An **attack absorbs its on-attack "flash" events** (Rally, Better Bot's mech-buff, a rally-summoned
 *   token, Stealth reveal) that the sim emits *between* the `attack` and its damage. Those animate during
 *   the wind-up, so the **damage lands at the lunge's connection** instead of a beat later (after the buff
 *   animation). Event ORDER is never changed — only how events are grouped into beats — so the replay's
 *   state derivation (`computeFrame`, which folds events in order) stays correct.
 *
 * Superseded at runtime by `choreo/compile.ts` (`useCombatReplay` consumes `compileMoments`, not `buildBeats`,
 * for the live replay). Kept as the equivalence ORACLE for `choreo/compile.ts` (`compileMoments` re-implements
 * this algorithm on purpose) and as `attackerOfImpact`'s home — do not dedupe one into the other, or the
 * equivalence tests become tautological.
 */

/** Result events — the "impact" of an action. A contiguous run becomes one beat. `keyword` rides here so a
 *  grant fired mid-death-cascade (Mumi's Rise) never splits the impact run (the dmg/death beat).
 *  `pummelTrigger` (2026-09-21) rides here for the same reason: a damage-meter crossing (Han Gover, Goldvein)
 *  is emitted BETWEEN the hit that crossed it and the clash's retaliation, and it is a consequence OF that hit —
 *  the owner's `pummel-trigger` flash plays on the body inside the impact moment (the `pummelFx` channel
 *  scans per event, like `rallyFx`), so the clash stays one moment and the retaliation lands where it did.
 *  (An `onDamaged` reactor's non-result event — Hearth Whisperer's `handBuff` — emitted before the meter can
 *  still split the run; the trigger then leads a `pummelTrigger` moment, which the same per-event scan plays.) */
/** SILENT RIDERS (R-COMBAT-GOLD-EVENT-01): report-only markers that never form or split a beat. One joins the beat it
 *  sits in (inside a clash run, a buff run or a wind-up) or, standing alone, the beat right before it. `bonusGold` is
 *  Gold banked for next turn: it ticks the Gold pill's forecast and nothing else, so the fight's beats are exactly
 *  what they were before the event existed. `compileMoments` and `deferClashBuffs` apply the same rule. */
export const RIDER_TYPES = new Set<CombatEvent['type']>([
  'bonusGold',
  // QUEST (minion keyword): the counter tick and the completion mark. Report-only, so a Quest minion's fight has
  // exactly the beats it would have without the keyword (an `evolve` is the ordinary `ascend` that follows).
  'minionQuestProgress', 'minionQuestComplete',
]);
/** A Shop buff told in a fight rides too (R-SHOP-STIR-02): an Echo's pop-up opens where the minion fell, as it falls, instead of a
 *  beat later, and adds no time to the fight. */
/** A Quest completion the replay STAGED as its own beat (`choreo/questBeats.ts`) is no rider: it stands alone. */
export const isRider = (e: CombatEvent): boolean =>
  e.wave === undefined && ((RIDER_TYPES.has(e.type) && !isQuestBeat(e)) || isOverflowTally(e) || shopNoteOf(e) !== null);

export const RESULT_TYPES = new Set<CombatEvent['type']>([
  'dmg', 'shield', 'wardDowngrade', 'shieldUp', 'poison', 'venomLost', 'death', 'keyword', 'pummelTrigger',
]);

/** On-attack "flash" events the sim emits between an `attack` and its damage — pulled into the attack's
 *  wind-up beat so they don't delay the impact. (Pure stat buffs to other minions, the rally cue, a
 *  rally-summoned token, the Stealth reveal — none of which change the attack's own damage numbers.) */
const WINDUP_ABSORB = new Set<CombatEvent['type']>([
  'buff', 'rally', 'summon', 'reveal', 'improve', 'spellcast', 'questTrigger', 'toHand', 'handBuff', 'keyword', 'keywordLost',
  'teamSend', // DUOS (R-DUOS-RUNES-02): a team gift a Rally sent (Toot Toot) is a consequence of the swing, like a toHand
  'bonusGold', // R-COMBAT-GOLD-EVENT-01: Gold banked for next turn is a consequence of the swing (a Bounty Bot kill)
  'minionQuestProgress', 'minionQuestComplete', // QUEST (minion keyword): silent riders beside what they counted
  'runeSequence', // Rune of Sequencing's meter tick: a silent marker beside the cast that moved it
  'runeMeter', // a combat-local rune meter tick (Returning Pack): a silent marker beside the summon that moved it
  'shopSpellTally', // Cinderchef's live Shop-spell count: a silent marker beside the cast that moved it
]);

export interface Beat {
  start: number;
  end: number;
  primary: CombatEvent;
}

/** The attacker uid whose damage number is suppressed on the result (impact) beat at `resultIndex`. An
 *  `attack` is its own wind-up beat, so its damage — the attacked unit's hit AND the attacker's retaliation
 *  (a clash is two-way) — lands in the NEXT beat; only the unit being attacked shows a number, so the
 *  attacker (the previous beat's `attack` primary) is dropped. Also handles an `attack` grouped alongside its
 *  own damage, defensively. Returns null when this impact isn't an attack's (SC/Deathrattle damage, etc.). */
export function attackerOfImpact(beats: Beat[], resultIndex: number): string | null {
  // A WAVE beat is never the swing's impact (it is a volley the wind-up set off), and the swing's own clash lands
  // AFTER any waves its wind-up sprayed (Gasket's Rally, Echohorn forcing Fel Spikes), so look back past them.
  if (beats[resultIndex]?.primary.wave !== undefined) return null;
  const prev = beats[swingBeatBefore(beats, resultIndex)];
  if (prev?.primary.type === 'attack') return prev.primary.attacker;
  const self = beats[resultIndex]?.primary;
  return self?.type === 'attack' ? self.attacker : null;
}

/** The two units of the melee exchange this RESULT moment resolves, or null when it isn't one. Both already
 *  received the clash's hit FX from the lunge's impact channel (fired once at contact, on the DEFENDER), so
 *  the `damageFx` cue must skip them or the strike reads twice — see the guard in `score.ts`. Deliberately a
 *  sibling of `attackerOfImpact` rather than an extension of it: that function answers "whose damage NUMBER
 *  is suppressed", this one answers "whose hit FX is already covered", and the two must stay free to diverge. */
export function meleePairOfImpact(beats: Beat[], resultIndex: number): { attacker: string; defender: string } | null {
  // A wave beat (a Rally / forced-Echo volley in the wind-up) is not the melee exchange: its victims include the
  // defender, which must keep its authored hit FX. The clash after the waves IS the exchange (see `attackerOfImpact`).
  if (beats[resultIndex]?.primary.wave !== undefined) return null;
  const prev = beats[swingBeatBefore(beats, resultIndex)]?.primary;
  return prev?.type === 'attack' ? { attacker: prev.attacker, defender: prev.defender } : null;
}

/** The index of the beat a result beat at `resultIndex` follows, skipping any WAVE beats in between (a swing's
 *  wind-up volleys sit between its `attack` beat and its own clash). Without waves this is `resultIndex - 1`. */
function swingBeatBefore(beats: Beat[], resultIndex: number): number {
  let j = resultIndex - 1;
  while (j >= 0 && beats[j]!.primary.wave !== undefined) j--;
  return j;
}

export function buildBeats(events: CombatEvent[]): Beat[] {
  // ONE SWING'S RESULTS ARE ONE BEAT — mirrors `swingOpeners` in `choreo/compile.ts`, which this function is
  // the equivalence oracle for. Without it a summoned charger's exchange and the parked attacker's exchange
  // collapse into a single beat (owner report 2026-09-01).
  const opensSwing = new Array<boolean>(events.length).fill(false);
  {
    const pending = new Map<string, number>();
    for (let i = 0; i < events.length; i++) {
      const e = events[i]!;
      if (e.type === 'attack') pending.set(e.attacker, i);
      // A WAVE hit is never the swing's own (R-RUNE-SPIKE-FX-01: a Hellfire volley the attacker deals as it winds up).
      else if (e.type === 'dmg' && e.wave === undefined && typeof e.source === 'string' && pending.has(e.source)) {
        opensSwing[i] = !strikeJoinsAxe(events, pending.get(e.source)!, i); // Gallows' axe and his swing are one blow (R-GALLOWS-AXE-01)
        pending.delete(e.source);
      }
    }
  }
  const beats: Beat[] = [];
  let i = 0;
  while (i < events.length) {
    const start = i;
    const t = events[i]!.type;
    const w = events[i]!.wave;
    // A rider standing alone joins the beat before it (see RIDER_TYPES).
    const prevBeat = beats[beats.length - 1];
    if (isRider(events[i]!) && prevBeat && prevBeat.end === i) { prevBeat.end = ++i; continue; }
    if (giftEnd(events, start) > start) {
      i = giftEnd(events, start); // Jensen & Fi's blast is its own beat (R-JENSEN-GIFT-01; mirrors `compileMoments`)
    } else if (w !== undefined) {
      // A presentation WAVE (multi-pass AoE echo — Fel Spikes): every event of one pass carries the SAME wave id
      // regardless of type — its volley of damage, the reactor buffs those hits fire, and any deaths — so the
      // whole pass reads as ONE simultaneous moment, and the next pass (a new id) becomes its own moment with a
      // pause before it. This runs BEFORE the type rules so a wave is never split by an interleaved reactor buff.
      while (i < events.length && events[i]!.wave === w && !(i > start && isGiftHit(events[i]))) i++;
      // …except its trailing `ownBeat` hit reactions, which are their own beat after the pass (R-DEMON-DMG-BEATS-01).
      // Mirrors the wave branch of `compileMoments`.
      const split = hitReactionStart(events, start, i);
      if (split > start) {
        beats.push({ start, end: split, primary: events[start]! });
        beats.push({ start: split, end: i, primary: events[split]! });
        continue;
      }
    } else if (RESULT_TYPES.has(t) && wardGainSplitEnd(events, start) > start) {
      i = wardGainSplitEnd(events, start); // a Ward this swing breaks forms on its own beat (mirrors `compileMoments`)
    } else if (RESULT_TYPES.has(t)) {
      while (i < events.length && events[i]!.wave === undefined && (RESULT_TYPES.has(events[i]!.type) || isRider(events[i]!))
        && !(i > start && (opensSwing[i] || isGiftHit(events[i])))) i++; // group the impact (a rider rides along)
    } else if (t === 'buff') {
      while (i < events.length && events[i]!.wave === undefined && (events[i]!.type === 'buff' || isRider(events[i]!))) i++; // a multi-target buff lands at once
    } else if (t === 'attack') {
      i++; // the attack (the wind-up itself) …
      // … then absorb the on-attack flashes that precede the damage, so they play during the lunge and the
      // NEXT beat — the result run — lands at the connection. Stop at the first result event / new action / wave.
      // A mid-combat NARRATION (`sc` without `cast`) is a flash too — a shop buff earned on the swing, or the
      // announcement of a spell the swing cast. Absorbing it is what lets the loop carry on into the buffs
      // BEHIND it, so a Rally that casts a spell keeps its whole cast inside the wind-up (owner 2026-09-01).
      // Mirrors `isWindupNarration` in `choreo/compile.ts` — this function is that algorithm's oracle, so the
      // two rules must move together or the equivalence tests start lying about which one is right.
      while (i < events.length && events[i]!.wave === undefined
        && !isQuestBeat(events[i]!)
        && (WINDUP_ABSORB.has(events[i]!.type) || (events[i]!.type === 'sc' && !(events[i]! as { cast?: true }).cast))) i++;
    } else if (t === 'shout') {
      // A Shout RE-FIRE + the consequences behind it (the same set a swing absorbs) — one beat per FIRE.
      // Mirrors the `shout` branch in `choreo/compile.ts` (this function is its oracle).
      i++;
      while (i < events.length && events[i]!.wave === undefined
        && !isQuestBeat(events[i]!)
        && (WINDUP_ABSORB.has(events[i]!.type) || (events[i]!.type === 'sc' && !(events[i]! as { cast?: true }).cast)
          || isJoinedShout(events[i]))) i++;
    } else {
      i++; // a single action (sc, a lone summon, toHand, maxGold, …)
    }
    beats.push({ start, end: i, primary: events[start]! });
  }
  return beats;
}
