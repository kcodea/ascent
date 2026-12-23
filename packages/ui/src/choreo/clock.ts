import { whipHoldMs } from '../spinWhip/whipTiming';
import type { Moment } from './compile';
import { RESULT_TYPES } from '../combatBeats';
import { getLungeConfig } from '../lungeConfig';
import { combatKeyedHoldMs } from '../choreographer/combatHolds';
import { HIT_REACTION_LEAD_MS, reactionChainMs } from './hitReactions';
import { isWardReformEvent } from './clashOrder';
import { WARD_FORM_READ_MS } from '../fx/wardSnapClock';

/** A WARD RE-FORM (R-DWARF-1021-03, Foamguard): base-speed (1x) gap from the buff beat that precedes it to the Ward
 *  re-forming. The buff beat itself shows `beatDelay('buff')` x tempo (210 ms) after the break, so break to re-form
 *  is ~370 ms: the shatter reads, the +10/+10 lands, then the Ward comes back. */
export const WARD_REFORM_AFTER_BUFF_MS = 160;
/** …and from the break itself when no buff beat sits between them (a re-form with no stat gain). */
export const WARD_REFORM_AFTER_BREAK_MS = 320;

/** Moment kinds whose hold is a plain timeout — the only ones an authored hold may replace. */
export const KEYED_HOLD_KINDS = new Set([
  'questTrigger', 'questComplete', 'buffWave', 'improve', 'keyword', 'keywordLost',
  'tribeAura', 'hpGrant', 'toHand', 'handBuff', 'maxGold', 'spellProgress',
]);
import { getChoreoConfig, beatDelay } from './choreoConfig';
import { tagEntranceMs } from './channels/duosHandoffTiming';
import { QUEST_FX, isQuestEvolveForm } from '../questFx/questFxConfig';
import { ECHO_AGAIN } from '../sylusEcho/echoTiming';
import { HAND_SUMMON_LEAD_MS, handSummonBeatMs } from '../handSummonConfig';

/**
 * The replay clock (choreographer phase 2, weld retired in phase 3b) — the pure hold formula that decides
 * how long the moment currently ON SCREEN (`shown`) lingers before `next` shows, for every moment kind
 * EXCEPT the attack-wind-up → its impact transition (that one is now driven by the choreo engine's GSAP
 * timeline — see `engine.ts` + `useCombatReplay.ts`'s scheduler guard — anchored at the lunge's real
 * `contact` position instead of a separately-computed formula here). Reads choreoConfig (tempo + per-type
 * holds) + lungeConfig (only for the post-impact `attackGap` breather, unrelated to the old weld).
 * `combatSpeed` is the player's in-combat multiplier.
 */
/** Consequence beats that RIDE on the preceding action instead of waiting their full linger — a summon
 *  appearing, a Reborn re-forming, or an aura strengthening (`improve`: Kennelmaster's Avenge bump, Tara's
 *  ascend tally, Baby Cub's Rally, …). When one of these is the NEXT beat (and there is a beat on screen), it
 *  starts after `overlapMs` instead of `beatDelay × speed`, so e.g. the death → summon → reborn chain (and a
 *  death → aura-improve pulse) plays nearly in tandem. The preceding beat's FX are fire-and-forget (skull,
 *  aura burst, summon pop, ✦ pulse), so nothing is cut off — only the next beat starts sooner. Attacks never
 *  appear here (their advance is engine-driven; see useCombatReplay's scheduler guard), so swing pacing is
 *  untouched. */
const OVERLAP_INTO = new Set<string>(['summon', 'reborn', 'improve']);

/**
 * QUEST (minion keyword): the Quest-complete beat and the evolve beat each get their REAL length
 * (`questFxConfig.ts` `QUEST_FX`, one table for the Shop and combat). A hold is the wait before `next`, so a beat's
 * own screen time is keyed on `shown`:
 *   - into a Quest-complete beat: a short lead, so the hit that filled the counter reads first;
 *   - a Quest-complete beat on screen: its whole length (the mark pops, holds, bursts) before anything follows,
 *     its own evolve included;
 *   - a Quest EVOLVE on screen (an `ascend` into a Quest form): the whole flip (shake, lift, flip, land). Nothing
 *     else resolves while the card is in the air. Tara's ascension and Spirit Pup's transform are not Quest forms
 *     and keep the pacing they had.
 * Null = not a Quest transition.
 */
export function questHoldMs(next: Moment, shown: Moment | undefined, spd: number): number | null {
  if (!shown) return null;
  if (shown.kind === 'minionQuestComplete') return QUEST_FX.completeMs / spd;
  const p = shown.primary;
  if (p.type === 'ascend' && !p.gild && isQuestEvolveForm(p.into)) return QUEST_FX.evolveMs / spd;
  if (next.kind === 'minionQuestComplete') return QUEST_FX.leadMs / spd;
  return null;
}

/**
 * A MINION SUMMONED FROM THE HAND IS ITS OWN BEAT (R-HANDSUMMON-BEAT-01, owner 2026-11-30: "it should have its own
 * beat in combat and be very clean when it triggers"). A hold is the wait before `next`, so:
 *   - a hand-summon beat ON SCREEN holds for the effect's whole length (`handSummonBeatMs`: the hand card
 *     acknowledges, the light travels, the minion lands and settles). Nothing else resolves in that window: not the
 *     next swing, not a second hand summon, not the buffs its landing set off;
 *   - INTO a hand-summon beat: at least `HAND_SUMMON_LEAD_MS`, so the beat before it (the death, the Echo's summons,
 *     the Rise return) reads first instead of the summon riding it. Never shorter than the ordinary hold.
 * Two hand summons in one death step are two `summon` events, so two beats, in log order.
 */
export function handSummonShownMs(shown: Moment | undefined, spd: number): number | null {
  return shown?.kind === 'handSummon' ? handSummonBeatMs() / spd : null;
}

export function holdMs(next: Moment, shown: Moment | undefined, combatSpeed: number): number {
  const spd = combatSpeed > 0 ? combatSpeed : 1;
  // Checked first: whatever follows a hand summon (a Quest completion's short lead included) waits for all of it.
  const hand = handSummonShownMs(shown, spd);
  if (hand != null) return hand;
  const quest = questHoldMs(next, shown, spd);
  if (quest != null) return quest;
  // A SPIN WHIP's moments follow its needles (R-SPINETAIL-WHIP-01), and never wait longer than they would have.
  const whip = whipHoldMs(next, shown, spd);
  if (whip != null) return Math.min(whip, baseHoldMs(next, shown, combatSpeed));
  // SYLUS'S REPEAT (R-SYLUS-ECHO-AGAIN-01): the Echo goes off again exactly as the ring closes, whatever kind of beat that is.
  if (shown?.kind === 'echoAgain') return ECHO_AGAIN.payout / spd;
  let base = baseHoldMs(next, shown, combatSpeed);
  // A WARD THE NEXT BEAT BREAKS forms first (R-FX-WARD-GAIN-THEN-BREAK-01): the ring has to be back on the shell before the hit.
  if (shown?.kind === 'shieldGain' && next.kind === 'shieldPop') base = Math.max(base, WARD_FORM_READ_MS / spd);
  return shown && next.kind === 'handSummon' ? Math.max(base, HAND_SUMMON_LEAD_MS / spd) : base;
}

function baseHoldMs(next: Moment, shown: Moment | undefined, combatSpeed: number): number {
  const cfg = getChoreoConfig();
  const c = getLungeConfig();
  const spd = combatSpeed > 0 ? combatSpeed : 1;
  // CHOREOGRAPHER PR 21 (audit step 4): a KEYED quest/rune trigger's authored hold is how long it stays on
  // screen — checked on SHOWN, not `next`, and that distinction was found live, not in review. `holdMs(next,
  // shown)` is the delay before showing NEXT, so a beat's read time is the hold computed while it is the
  // shown one. Keying on `next` looked right and did nothing: a gems fire always follows an attack, and the
  // post-attack transition skips holdMs entirely (engine-advanced, contact-anchored) — so the next-keyed
  // check sat on the one transition that never runs. The owner's own words are the spec here: "how long
  // individual triggers have to show they have triggered." Checked BEFORE the overlap rules so an authored
  // read outranks ride-the-previous. Null everywhere else — byte-identical pacing to today.
  // SAFE KINDS ONLY — found by paired measurement, not review: with the flag on, an Oona+Pack fight never
  // settled (12s cap vs 1.7s baseline). A summon's pacing is engine-coupled (withholding, cue release, death
  // leads), and overriding its hold stalls that machinery. The authored hold applies only to plain read-kinds
  // whose hold really is just a timeout; everything else keeps its native scheduling whatever the config says.
  const keyedShown = shown && KEYED_HOLD_KINDS.has(shown.kind)
    ? combatKeyedHoldMs(shown.primary as { type: string; flag?: string })
    : null;
  if (keyedShown != null) return keyedShown / spd;
  // THE DUOS HAND-OFF HAS LANDED BEFORE ANYTHING FOLLOWS IT (R-DUOS-HANDOFF-BEAT-01). A hold is the wait BEFORE `next`
  // shows, so the time a tag-in spends on screen is whatever the NEXT beat's kind allows: 360 ms for a swing, 240 ms
  // for a summon riding it, against an entrance of up to 880 ms. The `tagIn` key's 960 ms was meant to cover the
  // fly-in but sat BEFORE it, as dead air after the fallen board, so the new board's first swing wound up while its
  // bodies were still in the air, at every speed. The entrance's own length (for the bodies that actually arrive) is
  // now the floor under whatever follows a tag-in or a fly-in, and the lead-in before the tag-in gave the same time
  // back (`choreoConfig.ts` `tagIn`), so no fight is longer. Checked before the ride-the-previous rules: a summon
  // must not ride a board that has not landed.
  if (shown && (shown.kind === 'tagIn' || shown.kind === 'flyIn') && (shown.primary.type === 'tagIn' || shown.primary.type === 'flyIn')) {
    const base = OVERLAP_INTO.has(next.primary.type) ? cfg.overlapMs : beatDelay(next.primary.type) * cfg.speed;
    return Math.max(base, tagEntranceMs(shown.primary.minions.length, 1)) / spd;
  }
  // A wave pass's REACTION beat (R-DEMON-DMG-BEATS-01): it starts right after the pass lands, and nothing after it
  // (the next pass, the parked swing's strike) starts until its tendrils have reached their targets.
  if (shown && next.hitReaction) return HIT_REACTION_LEAD_MS / spd;
  // A Ward re-form (R-DWARF-1021-03): a short fixed gap after the break / its buff beat, so it reads as break → buff →
  // Ward back in one breath, not a full result-beat wait. A reaction chain still finishes its read first.
  if (shown && isWardReformEvent(next.primary)) {
    const lead = shown.kind === 'buffWave' ? WARD_REFORM_AFTER_BUFF_MS : WARD_REFORM_AFTER_BREAK_MS;
    const chain = shown.hitReaction || (shown.ticks ?? 1) > 1 ? reactionChainMs(shown.ticks ?? 1) : 0;
    return Math.max(lead, chain) / spd;
  }
  // …and holds until its LAST tick has read (R-DEMON-DMG-BEATS-02: one tick per trigger fire, `reactionChainMs`). A
  // stand-alone buff wave of several fires holds for its chain the same way.
  if (shown && (shown.hitReaction || (shown.ticks ?? 1) > 1)) {
    const base = beatDelay(next.primary.type) * cfg.speed;
    return Math.max(base, reactionChainMs(shown.ticks ?? 1)) / spd;
  }
  if (shown && OVERLAP_INTO.has(next.primary.type)) return cfg.overlapMs / spd; // ride on the preceding FX
  // A REPEATED NARRATION rides the one before it, for the same reason those consequence beats do.
  //
  // Every repeated-trigger card logs one `sc` line per fire (`X triggers Y's Battlecry` — Ryme/Dawnclaw,
  // Thunderous Sovereign, Chorus Drake, the Deepvein cascade), and each was a full-weight beat: 720 × the
  // 1.5 tempo = 1080ms, spent saying the same thing again. A gilded Echohorn beside a Sylus procs Dawnclaw
  // four times into two Shout neighbours — eight of them, 8.6 SECONDS of pauses (owner report 2026-08-07).
  //
  // The FIRST of a run keeps its full weight, so the cascade still announces itself; only the repeats ride.
  // Nothing is cut off: a narration beat's cues are fire-and-forget (trigger pulse, log line, float), exactly
  // like the `OVERLAP_INTO` beats above, so every Shout keeps its own read.
  //
  // Keyed on the KIND rather than the `sc` event type, because `sc` is two different beats: `scCast` is a
  // genuine Start-of-Combat damage cast and each one is a different thing happening, so a run of those keeps
  // full pacing. Only narration compresses.
  if (shown && next.kind === 'scNarrate' && shown.kind === 'scNarrate') return cfg.overlapMs / spd;
  let d = beatDelay(next.primary.type) * cfg.speed;
  if (shown && RESULT_TYPES.has(shown.primary.type) && next.primary.type === 'attack') {
    d += c.attackGap * 1000; // a breather after an impact before the next swing
  }
  return d / spd;
}
