import type { CombatEvent } from '@game/core';
import { isQuestBeat } from './questBeats';

/**
 * Presentation KIND of a moment (choreographer phase 2) — a coarser label than the raw event type, keyed to
 * how the moment is authored/scored (see docs/combat-events.md + the spec's Score section). Derived from the
 * moment's PRIMARY (first) event. Purely additive metadata in phase 2: the clock still keys hold TIMES by the
 * primary event type for exact-reproduction; kinds become the hold key + score key in phases 3-4.
 */
export type MomentKind =
  | 'attackExchange'
  | 'damage' | 'shieldPop' | 'shieldGain' | 'poisonTick' | 'venomSpent'
  | 'death'
  | 'riseDeath'
  | 'scCast' | 'scNarrate'
  | 'summon' | 'buffWave' | 'reborn' | 'ascend' | 'rally' | 'shout' | 'toHand' | 'handBuff' | 'maxGold' | 'improve'
  | 'keyword' | 'keywordLost' | 'hpGrant' | 'spellProgress' | 'reveal' | 'tribeAura'
  | 'questTrigger' | 'questComplete'
  // QUEST (minion keyword): a minion's Quest completing, staged as its own beat by the replay order (questBeats.ts).
  | 'minionQuestComplete'
  // A minion summoned FROM THE HAND (Griff, the Spirits): its own beat with a reserved window (R-HANDSUMMON-BEAT-01).
  | 'handSummon'
  // SYLUS makes an Echo go off again: one moment per repeat, with its time reserved (R-SYLUS-ECHO-AGAIN-01).
  | 'echoAgain'
  | 'pummelTrigger'
  | 'bankedCast'
  // VERSUS DUOS (R-DUOS-TAGTEAM-01): a board falls, then the teammate's board flies in.
  | 'boardFallen' | 'tagIn'
  // DUOS (R-DUOS-FLYIN-01): after a won fight, the unfought teammate board flies into the empty slots.
  | 'flyIn'
  // ROSSLER's Handsome: one fire restores every damaged friendly minion (one `heal` event per fire, its own beat).
  | 'heal';

export function momentKind(primary: CombatEvent): MomentKind {
  switch (primary.type) {
    case 'attack': return 'attackExchange';
    case 'dmg': return 'damage';
    // Ward CONSUMED (`shield`) and Ward GAINED (`shieldUp`) are opposite beats that shared one kind. They are
    // split so the score can author them independently — a gain can carry its own FX without that FX also
    // firing on every shatter. Pacing is untouched: the clock keys holds by PRIMARY EVENT TYPE (clock.ts's
    // `beatDelay(next.primary.type)`), and the kind-facing `holdMsForKind` maps `shieldGain`→the `shieldUp`
    // pacing key, whose value equals `shield`'s — so both classifications hold for the same time.
    case 'shield': return 'shieldPop';
    // A Resilient Ward's first hit rides the Ward-break beat (owner 2026-09-26: "it follows the existing Ward break
    // choreography"), paced on its own `wardDowngrade` key (= `shield`).
    case 'wardDowngrade': return 'shieldPop';
    case 'shieldUp': return 'shieldGain';
    // Same split, same reason, as `shield`/`shieldUp` above: an Execute PROC (`poison`, a kill) and a Venomous
    // charge being SPENT (`venomLost`) shared one kind, so a def authored for "Venom spent" would have fired on
    // every Execute kill too — and `poisonTick` already runs the `executeFx` cue (the crescent strike), which is
    // exactly the FX a shared kind would double up on. Pacing is untouched: the clock keys holds by PRIMARY EVENT
    // TYPE, and `holdMsForKind` maps `venomSpent`→the `venomLost` pacing key, whose value equals `poison`'s.
    case 'poison': return 'poisonTick';
    case 'venomLost': return 'venomSpent';
    case 'death': return primary.rise ? 'riseDeath' : 'death';
    // `sc` is TWO different beats behind one type: a genuine Start-of-Combat damage CAST (`cast: true` — the UI
    // plays the zap/bolt/flash) and mid-combat NARRATION (a spell-power gain: log line + trigger pulse only).
    // They shared `scCast`, so a caster muzzle-flash def would also have flashed on every narration line. The
    // narration keeps every cue it had, under its own name; `scCast` now means what it says. Both map to the
    // `sc` pacing key, so holds are unchanged either way.
    case 'sc': return primary.cast ? 'scCast' : 'scNarrate';
    // A summon OUT OF THE HAND is its own beat (R-HANDSUMMON-BEAT-01): the hand card acknowledges, the light travels,
    // the minion lands, and the clock holds the whole of it (`clock.ts`). One absorbed into a swing's wind-up
    // (Seedling Spirit's Rally) never leads a moment, so it stays part of that swing.
    case 'summon': return primary.fromHandUid ? 'handSummon' : 'summon';
    case 'buff': return 'buffWave';
    case 'reborn': return 'reborn';
    case 'ascend': return 'ascend';
    case 'rally': return 'rally';
    // A Shout RE-FIRE — one moment per FIRE, carrying the consequences that fire produced (see the `shout`
    // branch in `compileMoments`). Paced like a narration beat; scored like a buff wave, since that is what
    // a re-fired Shout most often is.
    case 'shout': return 'shout';
    case 'echoAgain': return 'echoAgain';
    case 'toHand': return 'toHand';
    case 'handBuff': return 'handBuff'; // R-HAND-02: a hand card grew mid-fight — its own moment, paced like a buff
    case 'maxGold': return 'maxGold';
    case 'improve': return 'improve';
    case 'keyword': return 'keyword';
    case 'keywordLost': return 'keywordLost'; // Tauntbreaker strips Taunt/Rise — was unhandled → "cues is not iterable" crash
    case 'hpGrant': return 'hpGrant';
    case 'spellProgress': return 'spellProgress'; // Archmagus Guel's on-board spell tally tick
    case 'teamSend': return 'spellProgress'; // DUOS real-time gift marker (R-DUOS-RUNES-02): silent, zero hold
    case 'minionQuestProgress': return 'spellProgress'; // QUEST (minion keyword): the counter tick, silent, zero hold
    // QUEST: the completion. In the raw log it is a silent rider; the replay order stages it as its own beat
    // (`questBeats.ts`), and only that staged copy is the `minionQuestComplete` moment with real time.
    case 'minionQuestComplete': return isQuestBeat(primary) ? 'minionQuestComplete' : 'spellProgress';
    case 'bonusGold': return 'spellProgress'; // Gold banked for next turn (R-COMBAT-GOLD-EVENT-01): ticks the Gold forecast, silent, zero hold
    case 'shopSpellTally': return 'spellProgress'; // Cinderchef's live Shop-spell count (2026-11-15): silent, zero hold
    case 'runeMeter': return 'spellProgress'; // a combat-local rune meter (Returning Pack, 2026-12-03): silent, zero hold
    case 'runeSequence': return 'spellProgress'; // Rune of Sequencing's live meter (2026-11-14): silent, zero hold
    case 'reveal': return 'reveal';
    case 'tribeAura': return 'tribeAura'; // a run-wide combat aura → the board aura-wash
    // Quest/rune beats had NO case of their own, so they fell through to the `damage` default below and were
    // classified as damage moments — which own the `damageFx` cue (the crimson burst + impact ring). Harmless
    // while nothing was authored on `damage` (a quest moment is a single non-result event, so it contains no
    // `dmg` for that cue to burst at), but it made `damage` the ONLY place a quest def could be scored, and a
    // def scored there fires on every real hit in the fight. They get their own kinds instead; both map to the
    // `dmg` pacing key, so `holdMsForKind` is unchanged from the `damage` classification they had.
    case 'questTrigger': return 'questTrigger';
    case 'questComplete': return 'questComplete';
    // A PUMMEL (X) fire (Han Gover / Goldvein — the damage-dealt threshold keyword, 2026-09-21). It is a
    // RESULT_TYPE emitted after the `dmg` that reached X, so it USUALLY folds into that hit's impact and the
    // `pummelFx` channel (on every kind) finds it there. It DOES lead a moment of its own in a real fight when
    // the victim's `onDamaged` reactor emits a non-result, non-`buff` event between the `dmg` and the trigger
    // (the sim runs `onDamaged` before the meter): Hearth Whisperer's `handBuff` splits the impact run, and the
    // trigger heads `[pummelTrigger, death]`. The kind exists so it is a `BindingKind` — `bindings.json` binds
    // the owner's `pummel-trigger` def at it — and so that leading instance is scored as its own quiet beat
    // (the `pummelFx` scan plays it once; the `fxDef` row stands down) rather than as a `damage` moment (the
    // crimson hit burst). Paced on its own `pummelTrigger` key, tuned equal to `dmg`, so the clock holds a
    // leading fire (and the death riding in it) like the hit it belongs to.
    case 'pummelTrigger': return 'pummelTrigger';
    // A NEXT-COMBAT SPELL resolving at Start of Combat (owner ask 2026-10-07): its own beat, so the spell card can
    // read before its effect (the buff / keyword / summon / Weaken behind it) lands. Paced on its own key.
    case 'bankedCast': return 'bankedCast';
    // VERSUS DUOS: the fallen board's breath, then the hand-off (the teammate's board flies in: `.unit.tagin`).
    case 'boardFallen': return 'boardFallen';
    case 'tagIn': return 'tagIn';
    // DUOS: the winner's unfought teammate board flies into the empty slots (the same `.unit.tagin` entrance).
    case 'flyIn': return 'flyIn';
    // ROSSLER's Handsome (owner 2026-12-03): the fire is its own beat, paced on its own `heal` key, and plays the
    // bespoke restoration (`healFx`) on every body it healed.
    case 'heal': return 'heal';
    // Defensive: any future event type falls back to a quiet damage-style moment instead of crashing the replay
    // (momentKind must NEVER return undefined — `getScore()[undefined]` is not iterable).
    default: return 'damage';
  }
}
