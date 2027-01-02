import type { CombatEvent, RiseTint } from '@game/core';
import { ALE_IDS } from '@game/core';
import type { Moment } from './compile';
import type { MomentKind } from './kinds';
import { playMomentSfx } from './channels/sfx';
import { deathWaitHoldMs, hasMassiveHit } from './deathWait';
import { handoffsIn, playHandoffFx } from './channels/duosHandoff';
import { spawnFloats, type Float, type DeathFloat } from './channels/float';
import { groupBuffCasts } from './channels/buffCast';
import { groupSelfBuffs } from './channels/buffSelf';
import { sharesTribeCast, STOCK_SELF_BUFF } from '../tribeBuff/tribeGift';
import { raisesHimself } from '../tankerForge/forgeWho';
import { wraithGivers } from '../overflow/overflowPlan';
import { rubiedLandsIn, RUBY_BEAT_MS, RUBY_GAP_MS } from './channels/rubyLanded';
import { bouncesIn } from './channels/bounce';
import {
  ownRallyBindingFor, ownRallyFloatDelayMs, ralliesFiredIn, rallyLeadMs, RALLY_GAP_MS, RALLY_PROC_STRIDE_MS,
  RALLY_PULSE_READ_MS, splitOwnRallyFloats, type RallyFired,
} from './channels/rallyFired';
import { shoutsFiredIn } from './channels/shoutFired';
import { keywordsFiredIn } from './channels/keywordFired';
import { pummelsFiredIn, PUMMEL_STACK_MS } from './channels/pummelFired';
import { releaseSummons } from '../fx/summonHold';
import { getLungeConfig } from '../lungeConfig';
import type { FxBinding } from './bindings';
import { cascade, scheduleLands } from '../fx/land';
import { claimOrHold } from '../fx/statHold';
import { canPlayDefs, playDef } from '../fx/playDef';
import { fanIntensityFor } from '../fx/fanBudget';
import { sfx } from '../sfx';
import { anchorsForUnits } from '../fx/combatAnchors';
import { claimDamageFx, damagedUidsIn, struckUidsIn, expireDamageFxClaim, isDamageFxClaimed } from './cardFx';
import { bindingFor, bindingPlayedIds, sourceBuffDefFor } from './bindings';
import { gasketBodies, gasketLand, thrownLand } from '../felFire/felFireFx';
import { cardHasEcho, isRallyMedallion, triggerFxFor } from './stockTriggerFx';
import { extraWardGainsIn, isOwnWard, wardsGivenIn } from './channels/wardGiven';
import { isTravelledWard, playWardGained } from '../fx/wardGivenLaunch';
import { spellCastsIn, type CombatSpellCast } from './channels/castPreview';
import { bankedCastsIn, type BankedCast } from './channels/bankedCast';
import { hasRuneHit, runeHitsIn } from './channels/runeHits';
import { isRicochetHit } from './channels/ricochetHits';
import { playCombatSpellCastFx } from '../fx/spellCastFx';
import { questCompletesIn } from './questBeats';
import { isQuestEvolveForm } from '../questFx/questFxConfig';

/**
 * The Score (choreographer phase 3) — per moment KIND, the ordered cues (channels + when they fire) that a
 * moment plays. Phase 3a shipped one channel (`sfx`, always `start`). Phase 3b adds `float` (also `start` —
 * a moment becoming current is already the right time to show its numbers/glyphs) and, for `attackExchange`
 * only, `lunge` (`start`) + `impact` (`contact` — a REAL anchor: a GSAP timeline position the lunge channel
 * defines, not a separately-computed hold value). `runMomentCues` is the plain-effect registry (sfx + float,
 * called once per moment from a `useEffect`); the `lunge`/`impact` pair is DOM-measuring/GSAP work, driven
 * instead by `engine.ts`'s `runAttackExchangeCues` from a `useLayoutEffect` — this file still owns the score
 * DATA for both.
 */
export type Channel = 'sfx' | 'float' | 'lunge' | 'impact' | 'auraBurst' | 'auraBreak' | 'auraReform' | 'buffCast' | 'buffSelf' | 'improveSelf' | 'coins' | 'damageFx' | 'summonFx' | 'ascendFx' | 'executeFx' | 'fxDef' | 'rubyFx' | 'rallyFx' | 'shoutFx' | 'bounceFx' | 'pummelFx' | 'keywordFx' | 'startOfCombatFx' | 'avengeFx' | 'deathFx' | 'castPreviewFx' | 'spellCastFx' | 'rebirthFx' | 'bankedCastFx' | 'wardGainFx' | 'duosHandoffFx' | 'questCompleteFx' | 'healFx';
/** When a cue fires within its moment. `start`/`contact` are used today; `landed`/`end` are reserved for
 *  phase 3c (aura bursts) and phase 4 (authoring). */
export type Anchor = 'start' | 'contact' | 'landed' | 'end';
export interface Cue {
  ch: Channel;
  at: Anchor;
  /** ms relative to the anchor (default 0). Negative allowed for contact/landed; start clamps ≥0 (later task). */
  offset?: number;
  /** Does `offset` scale with combatSpeed? default true; false = fixed wall-clock (the reborn re-form). */
  scaled?: boolean;
  /** default true; a disabled cue is skipped by the runner/engine. */
  enabled?: boolean;
}

const BASE: Cue[] = [
  { ch: 'sfx', at: 'start' },
  { ch: 'float', at: 'start' },
  { ch: 'auraBurst', at: 'start', offset: 0 },
  { ch: 'auraBreak', at: 'start', offset: 300, scaled: true },
  // `executeFx` is on EVERY kind for the same reason the aura channels are: `poison` is a RESULT_TYPE, so it
  // collapses into whatever moment it lands in (an Execute kill on an attack is an `attackExchange` moment,
  // NOT a `poisonTick` one). Scoring it on `poisonTick` alone meant it never fired for the common case —
  // owner report 2026-07-22. The runner SKIPS it on `attackExchange`, where the impact channel fires the
  // strike at the lunge's real contact point instead (and replaces the standard hit FX doing it).
  { ch: 'executeFx', at: 'start', offset: 0 },
  // `fxDef` is on EVERY kind as a pure TIMING row, carrying no def of its own — what plays comes from
  // `bindings.json` via `bindingFor`. It used to be added per-kind, which meant binding a def to a kind whose
  // cue list happened not to include one silently played nothing: another instance of the failure mode this
  // whole subsystem keeps producing. Inert wherever nothing is bound, and free wherever defs can't play (the
  // runner checks `canPlayDefs()` before it allocates anything). It sits BEFORE `damageFx` on purpose —
  // an authored effect claims the units it covers synchronously, and the claim has to be standing before the
  // stock hit-burst reads it.
  { ch: 'fxDef', at: 'start', offset: 0 },
  // `rallyFx` is on EVERY kind for the same reason `executeFx` is, and it is the more extreme case: a `rally`
  // event is an `onAttack` trigger, so `absorbIntoWindup` folds it into the ATTACKER'S exchange and the `rally`
  // KIND never occurs in a real fight. A binding reached through the primary event (the `fxDef` row above)
  // therefore could not see a Rally at all — which is why `kinds.rally` sat authored and unplayed until
  // 2026-08-04. This row scans the moment's own events instead. See `channels/rallyFired.ts`.
  { ch: 'rallyFx', at: 'start', offset: 0 },
  // `shoutFx` — a Shout RE-FIRE (`shout` event) in this moment: pulse the re-triggering unit, bloom the Shout's
  // owner, play a def bound at the `shout` kind. On every kind because a fire's moment is its own (`shout`
  // kind) on the swing path AND the death path, but the scan is per event so nothing depends on the kind.
  { ch: 'shoutFx', at: 'start', offset: 0 },
  // `pummelFx` — a PUMMEL (X) fire (`pummelTrigger`: Han Gover, Goldvein — the damage-dealt threshold keyword)
  // in this moment: play the def bound at the `pummelTrigger` kind ON the body that fired. On every kind for
  // the same reason `rallyFx` is: the event is a RESULT_TYPE emitted after the `dmg` that reached X, so it
  // USUALLY folds into that hit's impact (an `attackExchange`-led clash, a `damage` moment, a Fel Spikes wave,
  // a `death` moment…) — but not always: the sim runs the victim's `onDamaged` reactors BEFORE the meter, and
  // a reactor event that is neither a RESULT_TYPE nor a deferred `buff` (Hearth Whisperer's `handBuff`) splits
  // the impact run, leaving the trigger to LEAD a `pummelTrigger`-kind moment of its own. The per-event scan
  // is what makes both shapes play the same. Offset 0: the cue fires the instant the impact becomes current
  // (at a lunge's real contact), and the def carries its own 90/100ms internal `at`s, so the flash lands a hair
  // AFTER the damage number — with the hit, not before it. See `channels/pummelFired.ts`.
  { ch: 'pummelFx', at: 'start', offset: 0 },
  // `keywordFx`: a keyword given or taken inside a moment another event leads (`channels/keywordFired.ts`).
  { ch: 'keywordFx', at: 'start', offset: 0 },
  // `startOfCombatFx` / `avengeFx` — per-card MECHANIC cues (the By-card binder's "On Start of Combat" / "On
  // Avenge" slots). On EVERY kind for the same reason `rallyFx`/`shoutFx` are: neither mechanic is a moment
  // kind of its own — a Start-of-Combat effect's events scatter into whatever it DID (a `scCast`, a `summon`,
  // a `buffWave`), and an Avenge is a bus event whose payoff lands in its consequence's kind (`summon`,
  // `buff`, `toHand`, `maxGold`, …). A binding reached through the primary event's kind could never name
  // "this card's Start of Combat" as one slot, so these scan the moment's events for the simulator's own
  // `key`/`avenge` stamps instead (see the runner blocks). Inert wherever nothing carries the stamp, and free
  // wherever defs can't play (the runner checks `canPlayDefs()` before it allocates).
  { ch: 'startOfCombatFx', at: 'start', offset: 0 },
  { ch: 'avengeFx', at: 'start', offset: 0 },
  // `deathFx` — the By-card "On Death" cue (R-FX-DEATH-01): one play per `death` event, for THE CARD THAT DIED,
  // on that unit. On every kind because a death is a RESULT_TYPE: it rides a `damage` moment or an attack's
  // exchange far more often than a `death` moment of its own, and the `fxDef` row resolves a moment's card from
  // its SOURCE (the killer), so it could never name the dying card. That row now stands down for death kinds.
  { ch: 'deathFx', at: 'start', offset: 0 },
  // `wardGainFx` — the Ward-gained effect (Oathshield Orin's `ward-gain-snap`, the `shieldGain` binding) on EVERY
  // minion that gains a Ward in this moment (R-FX-WARD-GAIN-EVERY-01), not only a `shieldGain` moment's primary (the
  // `fxDef` row plays that one): an Echo's or a Start of Combat's Wards ride other moments. A Ward its giver travels to
  // (Lastlight's "On Ward given") is skipped here: `fx/wardGivenLaunch.ts` plays it as the dome appears.
  { ch: 'wardGainFx', at: 'start', offset: 0 },
  // `castPreviewFx` — a minion CAST A SPELL in this moment (an `sc` event stamped with `spellId`): float the
  // spell's card preview above the caster (owner ask 2026-09-23), once per (caster, spell) per fight. On every
  // kind for the same reason `rallyFx` is: an on-attack cast is absorbed into the caster's wind-up, so the scan
  // is per event, not per kind. See `channels/castPreview.ts`.
  { ch: 'castPreviewFx', at: 'start', offset: 0 },
  // `spellCastFx` — the spell's OWN cast effect (its card-level `spellCast` binding, e.g. Growth's
  // `growth-effect`), once per "X casts Y" `sc` event in the moment (owner 2026-09-24: a spell's effect plays
  // wherever it is cast from, every phase). Per event on every kind for the `castPreviewFx` reason: an on-attack
  // cast is absorbed into the caster's wind-up. Unlike the preview it plays on EVERY cast. See `fx/spellCastFx.ts`.
  { ch: 'spellCastFx', at: 'start', offset: 0 },
];
// `rebirthFx` — a REBIRTH (`reborn { rebirth: true }`) lands at the beat's START (owner 2026-09-26:
// "its not noticeable"): the white streams meet as the beat starts and the body is whole (rebirthReturn/), so the two must start
// together. A Rise lands at the start too (`auraReform`, R-FX-RISE-RETURN-01); it skips rebirth events so nothing plays twice.
const withReform = (): Cue[] => [...BASE, { ch: 'auraReform', at: 'start', offset: 0 }, { ch: 'rebirthFx', at: 'start', offset: 0 }];
/** Every kind runs sfx + float + auraBurst + auraBreak + executeFx + fxDef at start (all adapters no-op for
 *  moments with nothing to show) EXCEPT `attackExchange`, which ALSO still needs sfx (the wind-up whoosh,
 *  `sfx.attack`) + float (absorbed windup events like Rally/buff can carry a float) at `start`, PLUS `lunge`
 *  (the motion) at `start` and `impact` (the smack/FX/recoil) at the `contact` anchor the lunge defines, plus
 *  auraBurst (a death grouped into an attack's absorbed-windup run must still burst in place) and `fxDef` (a
 *  self-buff absorbed into a wind-up produces no `buffWave` moment of its own). A Ward CONSUMED
 *  by the exchange has no `auraBreak` cue here — the engine shatters it at the lunge's real `contact` (see
 *  `onImpactAuras`). The aura sub-channels are on EVERY kind because `death`/`shield` are RESULT_TYPES that
 *  collapse into another kind's moment (e.g. `[dmg, death]` is a `damage`-kind moment CONTAINING a death) —
 *  gating them on death/shieldPop kinds would miss those grouped effects. `auraReform` (the reborn re-form
 *  glow) rides only on the `reborn` kind, since a reborn is never grouped into another kind's moment. The three
 *  aura sub-channels (`auraBurst` = a real death bursting its auras in place at offset 0; `auraBreak` = a
 *  Divine-Shield consume's delayed gold shatter at +300ms scaled; `auraReform` = a Rise's landing at
 *  the start) each carry their own offset so a later authoring pass can retime each
 *  independently. Each kind gets its OWN array (not a shared reference) so a future authoring pass can vary
 *  one kind's cues without mutating others.
 *
 *  WHICH def each kind plays is NOT here — it lives in `bindings.json` (see `bindings.ts`). This table is
 *  timing only. */
export const SCORE_DEFAULTS: Record<MomentKind, Cue[]> = {
  attackExchange: [
    { ch: 'sfx', at: 'start' }, { ch: 'float', at: 'start' },
    { ch: 'lunge', at: 'start' }, { ch: 'impact', at: 'contact', offset: 0 },
    // NB: no `auraBreak` here — a Ward consumed by THIS exchange shatters at the lunge's real `contact` position
    // (engine-driven, `onImpactAuras`), not on a fixed start-relative delay that drifted off the hit and left the
    // bubble lingering disjointed from the unit. `auraBurst` (a death's in-place burst) stays at start.
    { ch: 'auraBurst', at: 'start', offset: 0 },
    // Self-buffs ABSORBED into a wind-up (`absorbIntoWindup` in compile.ts) never produce a `buffWave` moment
    // of their own — a Target Dummy growing as it is hit is exactly this case, which is why `attackExchange`
    // carries an fxDef row at all. (The binding itself is in `bindings.json`.)
    { ch: 'fxDef', at: 'start', offset: 0 },
    { ch: 'rubyFx', at: 'start', offset: 0 },
    { ch: 'bounceFx', at: 'start', offset: 0 },
    // The kind a Rally actually arrives in — every Rally is an `onAttack` trigger, so `absorbIntoWindup` folds
    // its event into this exchange. If `rallyFx` were on only one kind, this would be the one.
    { ch: 'rallyFx', at: 'start', offset: 0 },
    // Same for an ON-ATTACK cast (Fatecarver, Warflame): its "X casts Y" is absorbed into the wind-up, so the
    // cast preview's per-event scan must ride the exchange too (see `channels/castPreview.ts`).
    { ch: 'castPreviewFx', at: 'start', offset: 0 },
    // …and the spell's own cast effect rides the exchange for the same reason (Fatecarver's Growth).
    { ch: 'spellCastFx', at: 'start', offset: 0 },
    // A Pummel fire cannot reach a wind-up today (it follows a `dmg`, which ends the absorb), but the
    // per-event scan is free and keeps the channel's "on every kind" contract honest.
    { ch: 'pummelFx', at: 'start', offset: 0 },
    // A Tauntbreaker's strip is absorbed into its own swing, so this is the kind it really arrives in.
    { ch: 'keywordFx', at: 'start', offset: 0 },
    // An Avenge triggered by a friendly killed in THIS clash pays out here — its payoff can be absorbed into the
    // exchange that caused the death, so `avengeFx` rides the exchange too (its scan no-ops when nothing in the
    // moment carries the `avenge` stamp). Start-of-Combat never lands in an attack, so `startOfCombatFx` is not
    // added here.
    // A unit killed IN this clash dies inside the exchange, so its On Death cue rides it too (R-FX-DEATH-01).
    { ch: 'deathFx', at: 'start', offset: 0 },
    { ch: 'avengeFx', at: 'start', offset: 0 },
    { ch: 'wardGainFx', at: 'start', offset: 0 },
  ],
  // `damageFx` = a NON-melee hit burst (damageBurst + impact ring) at each dmg target. On `damage` (SC nukes,
  // split damage) and `death` (Blaster's Deathrattle AoE lands in its death moment). Melee dmg stays in
  // `attackExchange` (already has the full lunge/impact FX), so it never double-bursts; the handler no-ops on a
  // plain death that carries no dmg events.
  damage: [...BASE, { ch: 'damageFx', at: 'start', offset: 0 }], shieldPop: [...BASE], poisonTick: [...BASE],
  // `shieldGain` = a unit GAINS a Ward mid-combat (`shieldUp`); `venomSpent` = a Venomous charge SPENT, split
  // out of `poisonTick` (the Execute proc), which keeps its crescent strike untouched. Each new kind's cue
  // list is now IDENTICAL to its predecessor's — the splits cost the timing nothing, because what a kind
  // PLAYS is a binding rather than a cue.
  shieldGain: [...BASE], venomSpent: [...BASE],
  death: [...BASE, { ch: 'damageFx', at: 'start', offset: 0 }], riseDeath: [...BASE],
  // A real Start-of-Combat CAST (`sc` with `cast: true`) vs. mid-combat NARRATION, which classifies as
  // `scNarrate` and stays unbound so a spell-power line is silent.
  scCast: [...BASE], scNarrate: [...BASE],
  echoAgain: [...BASE], // drawn by `sylusEcho/`, launched from the beat itself (useCombatReplay)
  // A Shout re-fire's own moment: what a buff wave / a summon show, plus `shoutFx` (in BASE) for the fire itself.
  shout: [...BASE, { ch: 'buffCast', at: 'start', offset: 0 }, { ch: 'buffSelf', at: 'start', offset: 0 }, { ch: 'rubyFx', at: 'start', offset: 0 }, { ch: 'bounceFx', at: 'start', offset: 0 }, { ch: 'summonFx', at: 'start', offset: 250 }],
  // `summonFx` = a dust poof at the arriving unit, at +250ms (scaled) to land on the `summonpop` overshoot (the
  // "bounce") — by then the scale-in has grown the unit to a measurable, full size.
  summon: [...BASE, { ch: 'summonFx', at: 'start', offset: 250 }],
  // A summon FROM THE HAND, its own beat (R-HANDSUMMON-BEAT-01). The same cues as a summon: the effect itself is
  // launched when the body is drawn (`handSummonFx.ts`), and while it plays the stock dust and sound stand down
  // (`isHandSummonInFlight`). A Skip, where nothing flies, falls back to exactly the stock summon.
  handSummon: [...BASE, { ch: 'summonFx', at: 'start', offset: 250 }],
  // `rubyFx` = the Ruby-landed detonation, on every kind a Ruby buff can surface in. It is a CHANNEL and not
  // an `fxDef` binding because `kinds` holds one binding per kind and both of these already spend theirs on
  // the self-buff cue — and because a Ruby is a game event with its own meaning, like `summonFx`, rather than
  // a per-card authored flourish. `attackExchange` is on the list for the same reason it carries `fxDef`:
  // `absorbIntoWindup` folds a Ruby played mid-swing (Crownvein's Rally) into the exchange, where a
  // `buffWave`-only cue would never see it.
  // `bounceFx` = the cross-target RE-CAST ribbon (`ruby-bounce` / `spell-bounce`), on exactly the kinds `rubyFx`
  // is: a combat bounce is always a Ruby buff event carrying `bounce` provenance, so it surfaces wherever a
  // Ruby does (owner ask 2026-09-15). See `channels/bounce.ts`.
  buffWave: [...BASE, { ch: 'buffCast', at: 'start', offset: 0 }, { ch: 'buffSelf', at: 'start', offset: 0 }, { ch: 'rubyFx', at: 'start', offset: 0 }, { ch: 'bounceFx', at: 'start', offset: 0 }],
  reborn: withReform(),
  ascend: [...BASE, { ch: 'ascendFx', at: 'start', offset: 0 }],
  rally: [...BASE], toHand: [...BASE], handBuff: [...BASE],
  maxGold: [...BASE, { ch: 'coins', at: 'start', offset: 0 }],
  improve: [...BASE, { ch: 'improveSelf', at: 'start', offset: 0 }],
  keyword: [...BASE], keywordLost: [...BASE],
  hpGrant: [...BASE], spellProgress: [...BASE], reveal: [...BASE],
  tribeAura: [...BASE], // the wash itself is fired from the per-beat scan in useCombatReplay (like spell power), not a choreo channel
  // Quest/rune beats. These were classified `damage` before their kinds existed, so they carry `damage`'s exact
  // cue list — the split is provably a no-op for everything that already played. `damageFx` rides along INERT:
  // it bursts at the moment's `dmg` events and a quest moment is a single non-result event, so it has none.
  // Anchors: neither event names a unit (`flag`/`questId` + `side`), so `anchorsForUnits(null, null)` returns
  // null and the def skips silently — so although `bindings.json` binds a def at both kinds, the two stay
  // DORMANT until the score can anchor them to a badge/HUD node rather than a board unit.
  questTrigger: [...BASE, { ch: 'damageFx', at: 'start', offset: 0 }],
  questComplete: [...BASE, { ch: 'damageFx', at: 'start', offset: 0 }],
  // QUEST (minion keyword): a minion's Quest completing, staged as its own beat (`questBeats.ts`). `questCompleteFx`
  // plays the completion on the minion at the beat's start (the exclamation point, then its burst). An evolve reward
  // is the NEXT beat, an `ascend` of its own (the flip, `onQuestEvolve`); the clock gives each its full length.
  minionQuestComplete: [...BASE, { ch: 'questCompleteFx', at: 'start', offset: 0 }],
  // A Pummel fire LEADING a moment — reachable in a real fight when an `onDamaged` reactor's
  // non-result event (Hearth Whisperer's `handBuff`) splits it off its hit's impact (see `pummelFx` in BASE).
  // Plain BASE: the `pummelFx` scan plays it (the `fxDef` row stands down for this kind — the one-channel
  // rule below); NO `damageFx` (it is not a hit).
  pummelTrigger: [...BASE],
  // A NEXT-COMBAT SPELL CAST at Start of Combat (owner ask 2026-10-07): `bankedCastFx` floats the spell's card on
  // the CASTER's side of the screen (the player's where rune previews show, an opponent's mirrored on the right)
  // with the rune-cast flourish, at the beat's start; the clock's `bankedCast` hold lets it read before the
  // effect behind it lands. One-shot, transform/opacity only (the cast preview's own CSS).
  bankedCast: [...BASE, { ch: 'bankedCastFx', at: 'start', offset: 0 }],
  // ROSSLER's Handsome (owner 2026-12-03): `healFx` plays the bespoke restoration on every body the fire healed, staggered
  // left to right so a full board reads as a wave of charm rather than one flash. One-shot Pixi layers only.
  heal: [...BASE, { ch: 'healFx', at: 'start', offset: 0 }],
  // VERSUS DUOS (R-DUOS-TAGTEAM-01): the hand-off. The fly-in itself is the units' own one-shot CSS (`.unit.tagin`,
  // transform / opacity only, timed by the fight's speed). Its SOUND rides the `sfx` row and its one-shot accent the
  // `duosHandoffFx` row (2026-11-10, R-DUOS-HANDOFF-BEAT-01: the fallen board's veil and dim, each body's landing dust,
  // the team-coloured slam and shake under the last one). No plate and no ownership marker (owner 2026-10-26).
  boardFallen: [...BASE, { ch: 'duosHandoffFx', at: 'start', offset: 0 }],
  tagIn: [...BASE, { ch: 'duosHandoffFx', at: 'start', offset: 0 }],
  // DUOS (R-DUOS-FLYIN-01): the fly-in after a won fight is the same one-shot `.unit.tagin` entrance, with the
  // lighter cue and the landing dust only.
  flyIn: [...BASE, { ch: 'duosHandoffFx', at: 'start', offset: 0 }],
};

const KEY = 'ascent.choreoScore';
/** Sparse overrides: kind → channel → partial cue patch. The in-memory `overrides` var is the source of
 *  truth (works with no localStorage); localStorage is persistence only, read once at module load. */
type Overrides = Partial<Record<MomentKind, Partial<Record<Channel, Partial<Cue>>>>>;
let overrides: Overrides = (() => {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '{}') as Overrides;
  } catch {
    return {};
  }
})();

/** The effective score: defaults with per-cue overrides merged in (matched by channel within a kind). Builds
 *  a fresh object each call — callers that read per moment should call it ONCE and iterate the result. */
export function getScore(): Record<MomentKind, Cue[]> {
  const out = {} as Record<MomentKind, Cue[]>;
  for (const kind of Object.keys(SCORE_DEFAULTS) as MomentKind[]) {
    const ov = overrides[kind];
    out[kind] = SCORE_DEFAULTS[kind].map((c) => (ov?.[c.ch] ? { ...c, ...ov[c.ch] } : c));
  }
  return out;
}
export function getCues(kind: MomentKind): Cue[] {
  return getScore()[kind];
}
export function setCue(kind: MomentKind, ch: Channel, patch: Partial<Cue>): void {
  overrides = { ...overrides, [kind]: { ...overrides[kind], [ch]: { ...overrides[kind]?.[ch], ...patch } } };
  try {
    localStorage.setItem(KEY, JSON.stringify(overrides));
  } catch {
    /* ignore */
  }
}
export function resetScore(): void {
  overrides = {};
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}
export function scoreJson(): string {
  return JSON.stringify(getScore(), null, 2);
}

export interface CueContext {
  events: CombatEvent[];
  /** uid→cardId for the fought board — lets the sfx channel play a dying unit's own death voiceline
   *  (cards/<id>.death.mp3). Optional: absent in non-combat callers / older tests. */
  cardIds?: Map<string, string>;
  /** The player's in-combat speed slider — a scaled cue's offset is divided by this before scheduling. */
  combatSpeed: number;
  /** Called when a moment contains a real (non-Rise) death — the caller triggers the board shake. */
  onShake: () => void;
  /** A unit's LAYOUT-frame centre + footprint (the caller's `layoutRectOf` reading — the SLOT, not a
   *  mid-lunge position), or null when it isn't measurable. Every float is positioned in the board-level
   *  overlay from ONE reading taken here at spawn — see `spawnFloats`. */
  slotRectOf: (uid: string) => { cx: number; cy: number; w: number; h: number } | null;
  /** The attacker whose OWN retaliation damage number is suppressed this moment (or null). */
  attackerUid: string | null;
  onFloats: (floats: Float[]) => void;
  /** How long (wall ms from the moment's start) a unit's damage number waits: its hit lands later than the beat starts
   *  (a Red Rake's cut, R-FX-RED-RAKE-01). Absent or 0: on time. */
  floatDelayOf?: (uid: string) => number;
  onDeathFloats: (deaths: DeathFloat[]) => void;
  /** A REAL (non-Rise) death carrying auras → burst them (uid). Wired to channels/aura.ts's burstDeathAuras.
   *  Rise deaths are handled by the replay/engine (defender bursts in place; a pulled-home attacker bursts at
   *  the pull-back's `landed`), NOT here — the runner skips `rise` deaths. */
  onAuraBurst: (uid: string) => void;
  /** A Divine Shield was consumed this moment (uid) → the delayed gold shatter. */
  /** `i` = the event index, so a caller can skip a Ward it already shattered at a lunge's contact. */
  onShieldBreak: (uid: string, i?: number) => void;
  /** A RESILIENT Ward took its first hit this moment (uid) → its crack cue (the Ward-break beat). Optional so the
   *  older harness contexts need not supply it. */
  onWardDowngrade?: (uid: string, i?: number) => void;
  /** A unit was reborn this moment (uid) → schedule the re-form glow. */
  onReborn: (uid: string, rebirth?: boolean, tint?: RiseTint) => void;
  /** This moment's `poison` targets — minions destroyed by an Execute proc. The replay fires the Execution
   *  Strike crescent at each victim's slot. */
  onExecuteFx: (uids: string[]) => void;
  /** This moment's buff-OTHER casts (source !== target), grouped per (source,target). The replay fires a
   *  tendril per cast (Task 4 adds the held-value release / badge flash at the strike). */
  /** This fight's Flashovers: one that answers its own Health gain is handed to `onBuffCasts` (R-FX-FLASHOVER-FUSE-03). */
  fuseGivers?: ReadonlySet<string>;
  onBuffCasts: (casts: import('./channels/buffCast').BuffCast[]) => void;
  /** A moment whose buffs are several trigger fires (`moment.ticks > 1`, R-DEMON-DMG-BEATS-02) → the replay plays ONE
   *  TICK PER FIRE (tendrils + a badge step each) instead of `onBuffCasts` + `onSelfBuffs`. Optional: a context without
   *  it falls back to the one-shot casts. */
  onBuffChain?: (moment: Moment) => void;
  /** This moment's "X casts Y" announcements (`sc` + `spellId`), in order — the cast preview above each caster
   *  (owner ask 2026-09-23). Optional: older callers / tests build contexts without it. */
  onSpellCastPreviews?: (casts: CombatSpellCast[]) => void;
  /** This moment's NEXT-COMBAT spell casts (`bankedCast` events), in order — the Start of Combat cast beat (owner
   *  ask 2026-10-07). Optional: older callers / tests build contexts without it. */
  onBankedCasts?: (casts: BankedCast[]) => void;
  /** Which side a combat uid fights on (the replay's initial boards + summons), or null when unknown. The
   *  `spellCastFx` cue plays an ENEMY caster's board-wide spell effect on the enemy's board. Optional: older
   *  callers / tests omit it, and the cue then reads the side off the body's row. */
  sideOf?: (uid: string) => 'player' | 'enemy' | null;
  /** This moment's SELF-buffs (source === target), grouped per uid. The replay fires a pulse per unit and holds
   *  then flashes its badge to the new value (Task 6). */
  onSelfBuffs: (selfBuffs: import('./channels/buffSelf').SelfBuff[]) => void;
  /** This moment's `improve` targets — a unit whose AURA strengthened (Kennelmaster's Avenge bump, Mama Bear /
   *  Flowing Monk growth). The replay pops an in-place pulse at each, with NO badge hold/flash: an improve grows
   *  the unit's aura (future grants), not its own current Attack/Health. Wired only to the standalone `improve`
   *  moment kind — an improve absorbed into an attack rides that unit's self-buff pulse instead (no double-pop). */
  onImprove: (uids: string[]) => void;
  /** This moment's `maxGold` targets — a unit whose Avenge raised your max Gold (Soulsman, Bone Taxer). The replay
   *  bursts coins at each, on top of the "+N max gold" float. */
  onMaxGold: (uids: string[]) => void;
  /** This moment's NON-melee `dmg` targets — a unit hit by a Start-of-Combat nuke / split damage / Blaster's
   *  Deathrattle AoE. The replay pops a damage burst + impact ring at each, so a cast hit reads like a hit,
   *  not just a number. The melee pair is filtered out before this fires (see `meleePair`). */
  onDamageFx: (uids: string[]) => void;
  /** The attacker+defender of the attack this moment resolves, if any (`meleePairOfImpact`). Their hit FX
   *  already fired on the lunge's impact channel, so the `damageFx` cue drops them — without this the strike
   *  played twice (again on the defender, and once more on the attacker, which takes retaliation damage in
   *  the same collapsed moment). Null for non-melee damage, which bursts at every target. */
  meleePair: { attacker: string; defender: string } | null;
  /** This moment's summoned unit uids (the `minion.uid` of each `summon` event). The replay poofs dust at each
   *  arrival — a stone-into-dust land under the new unit. Fires late (see the cue offset) so the unit is grown. */
  onSummonFx: (uids: string[]) => void;
  /** This moment's `ascend` targets — a unit transforming into another (Tara→Taragosa, Spirit Pup→Worgen). The
   *  replay blooms a flash over each (masking the card swap) + pops the new card in (CSS). */
  onAscend: (uids: string[]) => void;
  /**
   * Flash a rallier's yellow trigger medallion — once per PROC, so a gilded Echohorn's double Rally reads as
   * two beats rather than one pulse followed by two effects (owner call 2026-08-05).
   *
   * The lunge still owns the FIRST pulse of the attacker's own Rally (it fires inside the GSAP timeline, at
   * the top of the wind-up, where it is seek- and speed-safe); this covers every proc after it. Optional
   * because the non-combat callers and older tests have no medallion to flash.
   */
  onRallyPulse?: (uid: string) => void;
  /** A Shout RE-FIRE in this moment (one per fire — each fire is its own moment, see `compileMoments`): the
   *  caller pulses the re-triggering unit and blooms the Shout's owner. Optional like `onRallyPulse`. */
  onShoutProc?: (source: string, target: string, eot?: boolean) => void;
  /** A PUMMEL fire in this moment (`channels/pummelFired.ts`) — called once per body that fired, at
   *  the cue's fire time, whether or not a def is bound/playable, so the caller can play the card's own effect
   *  voiceline and fall back to the stock medallion pulse when nothing is bound. Optional like `onRallyPulse`. */
  onPummelProc?: (uid: string, marker: string, count: number) => void;
  /** QUEST (minion keyword): this minion's Quest completes on this beat (`questBeats.ts`). `evolves` = its evolve is
   *  the next beat, so the completion hands off into it. Optional like `onRallyPulse`. */
  onQuestComplete?: (uid: string, evolves: boolean) => void;
  /** ROSSLER's Handsome fired on this beat: the bodies it healed (left to right) and the side. Optional like `onRallyPulse`. */
  onHeal?: (heals: readonly { target: string; health: number; amount: number }[], side: 'player' | 'enemy') => void;
  /** QUEST: this minion evolves on this beat (an `ascend` into a Quest form): the caller plays the flip, and the
   *  card shows its new form at the flip's edge-on instant. Given this, the `ascendFx` cue plays the evolve here and
   *  NOT through `onAscend`; without it the transform plays as any other. */
  onQuestEvolve?: (uid: string, into: string) => void;
}

/** The two units a moment is ABOUT, read off its PRIMARY event — what an authored def anchors to. `attack`
 *  names its pair differently (attacker/defender); every other event carries at most a `target` plus an
 *  optional `source`. A side the event doesn't carry is `null` (a `shieldUp` has a target but no source), which
 *  `anchorsForUnits` is specified to accept. */
function momentUnits(primary: CombatEvent): { source: string | null; target: string | null } {
  if (primary.type === 'attack') return { source: primary.attacker, target: primary.defender };
  const source = 'source' in primary && typeof primary.source === 'string' ? primary.source : null;
  const target = 'target' in primary && typeof primary.target === 'string' ? primary.target : null;
  return { source, target };
}

/**
 * Every rally in `moment` that has a def bound to it, with the units each proc summoned.
 *
 * THE ONE resolver for that question, because two callers ask it about the same moment and must not be able
 * to disagree: the layout effect in `useCombatReplay` WITHHOLDS these units pre-paint, and the `rallyFx` cue
 * RELEASES them as each sparkle lands. A set the holder computed and the releaser didn't would strand a live
 * minion off the board until its TTL — the one failure this whole path has to be immune to.
 *
 * `canPlayDefs()` is part of the answer rather than a caller's separate check, for exactly the same reason:
 * headless, or before `ensureDefsReady()` resolves, the cue schedules nothing, so nothing must be held.
 */
export function boundRalliesIn(moment: Moment, ctx: Pick<CueContext, 'events' | 'cardIds'>): BoundRally[] {
  if (!canPlayDefs()) return [];
  const out: BoundRally[] = [];
  for (const r of ralliesFiredIn(moment, ctx.events)) {
    const binding = triggerFxFor(ctx.cardIds?.get(r.source) ?? null, 'rally');
    if (binding) out.push({ ...r, binding });
  }
  return out;
}

/** A rally whose card has a def bound at the `rally` kind — `RallyFired` plus the resolved binding. */
export interface BoundRally extends RallyFired {
  binding: FxBinding;
}

/** Every unit a bound Rally is about to deliver in this moment, flattened — what the layout effect
 *  withholds. Flat because the holder doesn't care which proc owns which unit; only the releaser does. */
export function rallyDeliveredUids(moment: Moment, ctx: Pick<CueContext, 'events' | 'cardIds'>): string[] {
  return boundRalliesIn(moment, ctx).flatMap((r) => r.delivered.flat());
}

/**
 * The uid ACTING in this moment — the primary event's source, with the sourceless-damage fallback.
 *
 * A damage moment's primary can be sourceless: a Divine Shield pop (`shield`) leads the wave when the first
 * target has a Ward, so `momentUnits` reads no source though the wave HAS an actor. The first `dmg` event's
 * own `source` is that actor (every hit in one wave shares it). Undefined for legacy/sourceless damage, in
 * which case this stays null and nothing downstream changes.
 */
function momentSourceUid(moment: Moment, ctx: Pick<CueContext, 'events'>): string | null {
  const fromPrimary = momentUnits(moment.primary).source;
  if (fromPrimary !== null) return fromPrimary;
  for (let i = moment.start; i < moment.end; i++) {
    const e = ctx.events[i];
    if (e?.type === 'dmg' && typeof e.source === 'string') return e.source;
  }
  return null;
}

/**
 * WHICH CARD OWNS THIS MOMENT for binding purposes — the SPELL when one was cast, otherwise the acting body.
 *
 * A combat cast (`sc`) names the caster's uid, so without the spell's own id a cast could only be identified
 * by the minion that cast it — and an authored spell effect would have to be bound to every caster, with each
 * new one arriving silently unanimated. `spellId` (stamped by every "X casts Y" emit) makes the SPELL the
 * subject, which is what the player is watching:
 *
 *   *"i added a dragonflame effect that should play anytime dragonflame is played … from cards that cast it
 *   in combat … whenever dragonflame is cast, the animation should play"* — owner, 2026-09-01
 *
 * The caster stays the fallback, so every existing `sc` binding (the Butcher's, the Tormentor's) resolves
 * exactly as before: those emit no `spellId`, because they narrate rather than cast a card.
 *
 * ONE function, read by BOTH the `fxDef` channel (which def plays) and the `buffCast` channel (whether the
 * stock tendril stands down for it). Two copies of this rule would be two chances for the def and the
 * suppression to disagree about whose moment this is — and a disagreement there shows up as a tendril
 * playing under an authored effect, or an authored effect with no tendril and nothing else.
 */
function momentBindingCard(moment: Moment, ctx: Pick<CueContext, 'events' | 'cardIds'>): string | null {
  // BOTH event shapes a cast produces carry the spell: the announcement (`sc`) and each consequence (`buff`).
  // The buff wave matters as much as the announcement — it is a moment of its own, and it is where the stock
  // tendril lives, so attributing it to the caster is what made Dragonflame's casters "trigger tendrils
  // instead" (owner report 2026-09-01).
  const p = moment.primary;
  const castSpellId = p.type === 'sc' || p.type === 'buff' ? p.spellId : undefined;
  if (castSpellId !== undefined) return castSpellId;
  return ctx.cardIds?.get(momentSourceUid(moment, ctx) ?? '') ?? null;
}

/**
 * The cards that fired a MECHANIC in this moment → a body uid to anchor each on.
 *
 * `startOfCombatFx` / `avengeFx` cannot key off the moment's kind (a Start of Combat scatters into a `scCast`
 * or a `summon` or a `buffWave`; an Avenge's payoff lands in its consequence's kind), so they scan the
 * simulator's own per-event stamps instead: `key: 'factory:<do>:<on>'` (so `:startOfCombat` names a SoC
 * effect's events) and `avenge: true` (set on every event an Avenge handler emits — and the Avenge factories
 * self-gate on the count, so these exist ONLY when the Avenge actually completed). `srcCard` on those events
 * is the ACTING CARD — its cardId, which is what `bindingFor` needs — but the sim stamps no uid there, so the
 * anchor comes from the event's own `source` uid when it carried one (a cast/buff does), else the first living
 * body of that card (a summon-only SoC / Avenge carries no source). Grouped by card so one fire per acting card.
 */
function cardMechanicActors(
  moment: Moment,
  events: CombatEvent[],
  matches: (e: CombatEvent) => boolean,
): Map<string, string | null> {
  const out = new Map<string, string | null>();
  for (let i = moment.start; i < moment.end; i++) {
    const e = events[i];
    if (!e || typeof e.srcCard !== 'string' || !matches(e)) continue;
    const uid = 'source' in e && typeof e.source === 'string' ? e.source : null;
    if (!out.has(e.srcCard)) out.set(e.srcCard, uid);
    else if (out.get(e.srcCard) === null && uid !== null) out.set(e.srcCard, uid); // prefer a real anchor
  }
  return out;
}

/** The first living body of `cardId` whose slot resolves — the anchor fallback for a mechanic event that
 *  carried no `source` uid (a summon-only Start of Combat, an Avenge that summons). Ambiguous only when two
 *  copies of the same card fired together, a deliberate simplification (they are acting in concert anyway). */
function firstBodyOfCard(cardId: string, ctx: Pick<CueContext, 'cardIds'>): string | null {
  if (!ctx.cardIds) return null;
  for (const [uid, id] of ctx.cardIds) if (id === cardId && anchorsForUnits(uid, uid)) return uid;
  return null;
}

/** Fire a per-card mechanic binding once, ON the acting body. Shared by the `startOfCombatFx` / `avengeFx`
 *  channels so there is ONE `playDef` for both (the count in `directCalls.ts` is per file). */
function playCardMechanic(
  cardId: string,
  srcUid: string | null,
  kind: 'startOfCombat' | 'avenge' | 'death' | 'echo',
  ctx: Pick<CueContext, 'cardIds'>,
): void {
  // The card's own binding, else the stock effect for that trigger (R-FX-TRIGGER-STOCK-01). `death` has no stock.
  const binding = triggerFxFor(cardId, kind);
  if (!binding) return;
  const uid = srcUid ?? firstBodyOfCard(cardId, ctx);
  if (uid === null) return;
  const anchors = anchorsForUnits(uid, uid);
  // `trackUnits`: a trigger's effect rides its card (and its medallion) for as long as it plays. The body is often
  // moving: an Avenge fires inside the exchange that caused the death, while the board closes the gap (owner
  // 2026-11-19: "that tracking will be necessary for avenge as well").
  if (anchors) playDef(binding.def, anchors, { uids: { source: uid, target: uid }, gain: binding.gain, trackUnits: true });
}

/** Run one moment's plain-effect cues (sfx + float + the three aura sub-channels). Each cue fires at
 *  `start + offset`: an offset ≤0 fires synchronously; a positive offset schedules a timer (÷combatSpeed
 *  unless `scaled:false`, e.g. the reborn re-form's fixed wall-clock). Returns a cleanup that cancels any
 *  pending timers. The `lunge`/`impact` pair is DOM-measuring/GSAP work handled separately by `engine.ts`'s
 *  `runAttackExchangeCues` — this registry silently ignores cue kinds it doesn't own, so `attackExchange`'s
 *  `lunge`/`impact` entries are no-ops here (by design). */
export function runMomentCues(moment: Moment, ctx: CueContext): () => void {
  // A damageFx claim (see `cardFx.ts`) is scoped to the step that made it — drop it the moment the replay
  // moves on, so it can never silence a burst in a later beat or a later fight.
  expireDamageFxClaim(moment.primary.step);
  const timers: ReturnType<typeof setTimeout>[] = [];
  const at = (cue: Cue, fn: () => void): void => {
    const off = Math.max(0, cue.offset ?? 0) / (cue.scaled === false ? 1 : (ctx.combatSpeed > 0 ? ctx.combatSpeed : 1));
    if (off <= 0) fn();
    else timers.push(setTimeout(fn, off));
  };
  // A BIG KILL RINGS OUT FIRST (R-HIT-CLATTER-01): everything that belongs to the death waits, the hit does not.
  const deathWait = deathWaitHoldMs(moment, ctx.combatSpeed);
  const atDeath = (cue: Cue, fn: () => void): void => {
    if (deathWait <= 0) at(cue, fn);
    else timers.push(setTimeout(() => at(cue, fn), deathWait));
  };
  const cues = getScore()[moment.kind];
  for (const cue of cues) {
    if (cue.enabled === false) continue;
    if (cue.ch === 'sfx') {
      const speed = ctx.combatSpeed > 0 ? ctx.combatSpeed : 1;
      const ring = (part: 'all' | 'hit' | 'death'): void => {
        const { shake } = playMomentSfx(moment, ctx.events, ctx.cardIds, speed, part);
        if (shake && (deathWait <= 0 || !hasMassiveHit(moment, ctx.events))) ctx.onShake(); // a massive hit already shook the board
      };
      if (deathWait <= 0) at(cue, () => ring('all'));
      else { at(cue, () => ring('hit')); atDeath(cue, () => ring('death')); }
    }
    // The Duos hand-off's accent (`channels/duosHandoff.ts`): read off the moment's own events, timed by the live speed.
    else if (cue.ch === 'duosHandoffFx') at(cue, () => {
      playHandoffFx(handoffsIn(moment, ctx.events), {
        speed: ctx.combatSpeed > 0 ? ctx.combatSpeed : 1,
        slotRectOf: ctx.slotRectOf,
        later: (fn, ms) => { timers.push(setTimeout(fn, ms)); },
        shake: ctx.onShake,
      });
    });
    else if (cue.ch === 'float') at(cue, () => {
      const { floats, deathFloats } = spawnFloats(moment, ctx.events, ctx.slotRectOf, ctx.attackerUid,
        (uid) => canPlayDefs() && bindingFor(ctx.cardIds?.get(uid) ?? null, 'rally') !== null);
      // An ordinary Rally with its own "On Rally" effect: hold the rallier's own number until just after that
      // effect goes off (R-FX-RALLY-FLOAT-01). Only when the effect will actually play, so an unbound Rally or
      // a no-FX playback keeps its number on time.
      const atk = moment.kind === 'attackExchange' && moment.primary.type === 'attack' ? moment.primary.attacker : null;
      const ownRally = atk !== null && canPlayDefs()
        ? ownRallyBindingFor(moment, ctx.events, atk, ctx.cardIds?.get(atk) ?? null, true, triggerFxFor)
        : null;
      if (ownRally && atk !== null) {
        const { now, later } = splitOwnRallyFloats(floats, atk);
        if (now.length) ctx.onFloats(now);
        if (later.length) {
          const speed = ctx.combatSpeed > 0 ? ctx.combatSpeed : 1;
          const wait = Math.max(0, ownRallyFloatDelayMs(getLungeConfig().windupDur) / speed - (cue.offset ?? 0));
          timers.push(setTimeout(() => ctx.onFloats(later), wait));
        }
      } else if (floats.length) {
        const wait = (f: Float): number => (f.kind === 'dmg' && ctx.floatDelayOf ? Math.max(0, ctx.floatDelayOf(f.uid) - (cue.offset ?? 0)) : 0);
        const now = floats.filter((f) => wait(f) <= 0);
        if (now.length) ctx.onFloats(now);
        for (const f of floats) { const ms = wait(f); if (ms > 0) timers.push(setTimeout(() => ctx.onFloats([f]), ms)); }
      }
      if (deathFloats.length) ctx.onDeathFloats(deathFloats);
    });
    // a real (non-Rise) death anywhere in the moment bursts its auras in place. `death` with `rise` is
    // intentionally NOT handled here — a Rise DEFENDER bursts in place (replay), a pulled-home Rise ATTACKER
    // bursts at the engine's `landed` (see the phase-3c integration task).
    else if (cue.ch === 'auraBurst') atDeath(cue, () => {
      for (let i = moment.start; i < moment.end; i++) { const e = ctx.events[i]; if (e?.type === 'death' && !e.rise) ctx.onAuraBurst(e.target); }
    });
    else if (cue.ch === 'auraBreak') at(cue, () => {  // DS consumed: delayed gold shatter
      for (let i = moment.start; i < moment.end; i++) {
        const e = ctx.events[i];
        if (e?.type === 'shield') ctx.onShieldBreak(e.target, i);
        else if (e?.type === 'wardDowngrade') ctx.onWardDowngrade?.(e.target, i);
      }
    });
    // Execute proc: the crescent strike at each victim. SKIPPED on `attackExchange` — there the impact channel
    // fires it at the lunge's real contact point (and replaces the standard hit FX), so running it here too
    // would double-slash, once at the victim's slot and once at contact. This path covers the non-melee procs
    // (a Start-of-Combat nuke or split damage from an Execute minion), which have no lunge to anchor to.
    else if (cue.ch === 'executeFx') at(cue, () => {
      if (moment.kind === 'attackExchange') return;
      const uids: string[] = [];
      // Claimed units are covered by an authored effect (see `claimDamageFx`) — the strike is part of the
      // stock hit presentation this replaces, so it is skipped for the same units the burst is.
      for (let i = moment.start; i < moment.end; i++) {
        const e = ctx.events[i];
        if (e?.type === 'poison' && !isDamageFxClaimed(e.step, e.target)) uids.push(e.target);
      }
      if (uids.length) ctx.onExecuteFx(uids);
    });
    else if (cue.ch === 'auraReform') at(cue, () => {  // Rise: the aqua re-form glow (a Rebirth plays on `rebirthFx`)
      for (let i = moment.start; i < moment.end; i++) { const e = ctx.events[i]; if (e?.type === 'reborn' && !e.rebirth) { if (e.tint) ctx.onReborn(e.target, false, e.tint); else ctx.onReborn(e.target, false); } }
    });
    else if (cue.ch === 'rebirthFx') at(cue, () => {  // Rebirth: its landing, once per rebirth event
      for (let i = moment.start; i < moment.end; i++) { const e = ctx.events[i]; if (e?.type === 'reborn' && e.rebirth) ctx.onReborn(e.target, true); }
    });
    else if (cue.ch === 'buffCast') at(cue, () => {
      // AUTHORED REPLACES STOCK (owner report 2026-09-01): *"flamebeat drake and warflame both cast dragonflame
      // in combat, but both are triggering tendrils instead. please replace the tendrils with the dragonflame
      // effect."* A `buffedOn` def plays ON each buffed minion — the same bodies the tendril reaches for and
      // the same beat — so the two read as one effect drawn twice. This is the combat twin of the shop's rule
      // (`Recruit.tsx` skips a tendril whose source has a `minionBuffed` binding), and the reason it keys off
      // the FAN-OUT rather than "is anything bound": `buffed` is deliberately ADDITIVE (written for Karwind's old
      // flame ring riding on top of its tendrils, owner ruling 2026-08-11), and `buffedOn` is the one that replaces.
      // NB: the authored-def substitution is NOT made here. Both this channel and the attack wind-up hand their
      // casts to the SAME `fireBuffCasts`, which owns that rule — one place, so a spell cannot animate on a
      // standalone buff wave and tendril on a swing (which is exactly the bug that produced it).
      // SEVERAL TRIGGER FIRES → one tick per fire (R-DEMON-DMG-BEATS-02): the chain plays every tendril and every
      // badge step, self-buffs included, so the `buffSelf` cue below stands down for the same moment.
      if ((moment.ticks ?? 1) > 1 && ctx.onBuffChain) { ctx.onBuffChain(moment); return; }
      const casts = groupBuffCasts(moment, ctx.events, undefined, ctx.fuseGivers);
      if (casts.length) ctx.onBuffCasts(casts);
    });
    else if (cue.ch === 'buffSelf') at(cue, () => {
      if ((moment.ticks ?? 1) > 1 && ctx.onBuffChain) return; // the chain owns these steps (see `buffCast`)
      const selfBuffs = groupSelfBuffs(moment, ctx.events, undefined, ctx.fuseGivers);
      if (selfBuffs.length) ctx.onSelfBuffs(selfBuffs);
    });
    else if (cue.ch === 'bankedCastFx') at(cue, () => {
      const casts = bankedCastsIn(moment, ctx.events);
      if (casts.length) ctx.onBankedCasts?.(casts);
    });
    else if (cue.ch === 'castPreviewFx') at(cue, () => {
      const casts = spellCastsIn(moment, ctx.events);
      if (casts.length) ctx.onSpellCastPreviews?.(casts);
    });
    // Guarded before `at()` like `rubyFx`: with no defs ready this allocates nothing.
    else if (cue.ch === 'spellCastFx') {
      if (!canPlayDefs()) continue;
      at(cue, () => { playCombatSpellCastFx(spellCastsIn(moment, ctx.events), ctx.sideOf, ctx.combatSpeed); });
    }
    else if (cue.ch === 'improveSelf') at(cue, () => {
      const uids: string[] = [];
      for (let i = moment.start; i < moment.end; i++) { const e = ctx.events[i]; if (e?.type === 'improve') uids.push(e.target); }
      if (uids.length) ctx.onImprove(uids);
    });
    else if (cue.ch === 'coins') at(cue, () => {
      const uids: string[] = [];
      for (let i = moment.start; i < moment.end; i++) { const e = ctx.events[i]; if (e?.type === 'maxGold') uids.push(e.target); }
      if (uids.length) ctx.onMaxGold(uids);
    });
    else if (cue.ch === 'damageFx') at(cue, () => {
      const uids = new Set<string>();
      for (let i = moment.start; i < moment.end; i++) {
        const e = ctx.events[i];
        // Skip a unit an authored per-card effect already claimed for this step (see `claimDamageFx`): its
        // impact is that effect's job, and firing the generic burst too reads as the old effect never having
        // been replaced.
        // A RICOCHET hit (R-RICOCHET-01) lands with its own bounce (`ricochetFx`): the stock burst would double it.
        if (e?.type === 'dmg' && !isDamageFxClaimed(e.step, e.target) && !isRicochetHit(e)) uids.add(e.target);
      }
      // A melee clash is TWO-WAY: the defender's hit and the attacker's retaliation are both `dmg` events in
      // this one collapsed moment. Both units' hit FX were already fired by the lunge's impact channel (once,
      // at contact, on the defender), so bursting them again here doubled the strike on the defender AND put
      // a second one on the attacker — the "two strike animations" (owner report 2026-07-21). Skip exactly
      // that pair. Splash targets (Cleave neighbours, AoE) are NOT covered by the impact channel and keep
      // their burst, which is the whole point of this cue.
      if (ctx.meleePair) { uids.delete(ctx.meleePair.attacker); uids.delete(ctx.meleePair.defender); }
      if (uids.size) ctx.onDamageFx([...uids]);
    });
    // A RUBY landed on one or more units in this moment (set 2 Kobolds) — one detonation each, walked down the
    // board rather than fired together. Guarded before `at()` exactly like `fxDef`: with no defs ready this
    // costs two property reads and allocates nothing.
    else if (cue.ch === 'rubyFx') {
      if (!canPlayDefs()) continue;
      at(cue, () => {
        // A CASCADE of N-STACKS: `gap` walks between recipients, `beat` repeats within one. Nested, not
        // flattened — two Rubies on a minion play as two hits on THAT minion before the sweep moves on, which
        // is what says "each unit got two" rather than "everyone got hit twice". Offsets divide by
        // `combatSpeed` inside `scheduleLands`, so a 4× replay sweeps 4× faster and still lands inside its beat.
        // The traversal arithmetic lives in `scheduleLands`, not here — see `fx/land.ts`. This site only says
        // WHAT a land does; the schedule says WHEN.
        const rubyLands = rubiedLandsIn(moment, ctx.events);
        // WITHHOLD the stat change so the effect can deliver it. Done here, at cue time, because the cue is
        // the only place that knows the number; a `react` layer with "carries the number" releases it at its
        // peak (see `fx/statHold.ts`). If the bound def has no such layer the hold expires on its own and the
        // badge simply tells the truth — opting in is authoring, not plumbing.
        //
        // Known simplification: a STACK (two Rubies on one body) is held as one total and delivered whole by
        // the first gem's release, so the badge steps once rather than twice. Correct, just less expressive
        // than the gems themselves; splitting it needs a partial release, which needs the def to know the
        // per-gem amount.
        //
        // CLAIM AN EXISTING HOLD; NEVER STACK ON ONE (owner report 2026-08-31: *"the stats dance around a
        // lot in combat, setting to randomly low values / the badges go red, then they correct"*).
        //
        // The replay places ONE hold per unit for the whole beat's delta — Rubies included — at `effect`
        // rank, and this cue is `effect` rank too. `holdStat` ACCUMULATES equal ranks, by design: two of them
        // usually are two changes. Here they are the same change, so the Ruby was withheld TWICE and the
        // badge printed `current - 2x` — a number the unit never had, below its own floor, which is what
        // paints the plate red until the rolls catch up.
        //
        // The replay's delta is the authoritative one (it nets same-beat damage into Health, which a
        // per-Ruby land cannot see), so the right move is to take that hold over rather than add to it:
        // `claimStat` changes the OWNER and leaves the delta, the schedule and the expiry alone. Placing is
        // still correct when nothing is live — a Ruby moment with no replay hold behind it.
        for (const l of rubyLands) claimOrHold(l.uid, { attack: l.attack, health: l.health });
        for (const land of scheduleLands(cascade(rubyLands), {
          gap: RUBY_GAP_MS, beat: RUBY_BEAT_MS, speed: ctx.combatSpeed,
        })) {
          // Both ends are the same unit: a Ruby lands ON a minion, there is no pair to travel between.
          // Anchors resolve INSIDE the timer rather than up front, so a unit that dies mid-sweep is skipped
          // instead of detonating over an empty slot.
          const fire = (): void => {
            const rubyAnchors = anchorsForUnits(land.uid, land.uid);
            if (rubyAnchors) playDef('ruby-gem-apply', rubyAnchors, { uids: { source: land.uid, target: land.uid }, index: land.group }); // literal, not the constant — see RUBY_LANDED_DEF
            // One play per GEM, not per moment — the ear carries the same count the eye does.
            sfx.gemApply();
          };
          if (land.at <= 0) fire();
          else timers.push(setTimeout(fire, land.at));
        }
      });
    }
    // A BOUNCE landed inside this moment — a spell/Ruby RE-CAST onto a different body off where the original
    // cast landed (Trouble, Candle Conduit, a Resonance Idol / Reflector spread). One ribbon per hop, walked as
    // the same cascade-of-stacks the Ruby sweep uses: `gap` between distinct (from → to) pairs, `beat` within
    // one. Guarded before `at()` exactly like `rubyFx`: with no defs ready this allocates nothing.
    else if (cue.ch === 'bounceFx') {
      if (!canPlayDefs()) continue;
      at(cue, () => {
        const hops = bouncesIn(moment, ctx.events);
        if (!hops.length) return;
        for (const land of scheduleLands(cascade(hops.map((h) => ({ uid: `${h.from}>${h.to}`, count: h.count }))), {
          gap: RUBY_GAP_MS, beat: RUBY_BEAT_MS, speed: ctx.combatSpeed,
        })) {
          const hop = hops[land.group]!;
          // Anchors resolve INSIDE the timer, like the Ruby sweep: a body that died mid-sweep skips its ribbon
          // rather than launching it from an empty slot. Two literal ids (not `BOUNCE_DEF[kind]`) so the
          // direct-call scan sees both — see `directCalls.ts`.
          const fire = (): void => {
            const anchors = anchorsForUnits(hop.from, hop.to);
            if (!anchors) return;
            if (hop.kind === 'ruby') playDef('ruby-bounce', anchors, { uids: { source: hop.from, target: hop.to }, index: land.group });
            else playDef('spell-bounce', anchors, { uids: { source: hop.from, target: hop.to }, index: land.group });
          };
          if (land.at <= 0) fire();
          else timers.push(setTimeout(fire, land.at));
        }
      });
    }
    // A RALLY fired inside this moment — the rallier's own authored flourish at the ally it procced. Unlike
    // `fxDef` (one binding per moment, off the primary event) this resolves a binding PER RALLY EVENT, because
    // a Rally is absorbed into its attacker's wind-up and so never owns the moment it lives in. See
    // `channels/rallyFired.ts` for the whole argument. Guarded before `at()` exactly like `fxDef`/`rubyFx`.
    else if (cue.ch === 'rallyFx') {
      if (!canPlayDefs()) continue;
      // Bindings resolve UP FRONT (in `boundRalliesIn`), and unbound ralliers are dropped there rather than
      // inside the timer, so the cascade's `gap` walks only the pairs that actually play — an unbound rallier
      // must not leave a hole in the rhythm. `fanOut` is deliberately ignored on this row: a Rally's fan-out IS
      // its pair, and the two ends come from the event rather than from a scan the binding chooses.
      const fired = boundRalliesIn(moment, ctx);
      if (!fired.length) continue;
      // DEV-only, and modelled on the `fxDef` fan-out's log for the same reason it exists there: every miss in
      // this path is SILENT — the effect simply doesn't appear, which is indistinguishable from "the binding
      // isn't wired". This row is the one that says a Rally was seen, whose it was, and HOW MANY procs it
      // carried, which is the number the cascade's `beat` exists to make visible.
      if (import.meta.env.DEV) {
        for (const r of fired) {
          const held = r.delivered.flat();
          console.info(`[fx] rally ${r.source}→${r.target} → '${r.binding.def}' ×${r.count}${held.length ? ` (delivering ${held.join(', ')})` : ''}`);
        }
      }
      at(cue, () => {
        // The same CASCADE-of-N-STACKS shape the Ruby sweep uses: `gap` walks between distinct rallier→ally
        // pairs, `beat` repeats within one. `land.group` indexes `fired` because `cascade` emits exactly one
        // group per entry, in order; `land.member` is the proc index within that pair.
        //
        // The `beat` is a whole PROC STRIDE rather than a bare gap: it spaces each proc's SPARKLE so a gilded
        // double reads as two lands rather than one thick detonation. The medallion now pulses ONCE per Rally
        // at the opener (owner call 2026-08-24, reversing the 2026-08-05 once-per-proc call) — the doubling
        // reads through the repeated effect, not a repeated pulse — but the stride still sequences the effects.
        //
        // `lead` is the sequencing from 2026-08-04: the attacker's pulse fires at the top of the wind-up and
        // the sparkle follows it rather than landing on top of it. Only on `attackExchange` — the only kind
        // with a wind-up to wait for; a standalone rally moment would otherwise sit doing nothing for half a
        // second. Read live (not frozen into the score table) so a retuned wind-up carries both with it.
        const inExchange = moment.kind === 'attackExchange';
        const speed = ctx.combatSpeed > 0 ? ctx.combatSpeed : 1;
        // The lunge already pulses the ATTACKER once, at the top of its wind-up, from inside the GSAP timeline —
        // so this cue never pulses the attacker at all (its opener is the lunge's; its extra procs don't pulse).
        // A NON-lunge rallier still gets its own single opener pulse (member 0). Keyed on the attacker uid.
        const lungePulsed = inExchange && moment.primary.type === 'attack' ? moment.primary.attacker : null;
        for (const land of scheduleLands(cascade(fired.map((r) => ({ uid: r.target, count: r.count }))), {
          gap: RALLY_GAP_MS, beat: RALLY_PROC_STRIDE_MS, speed,
          lead: inExchange ? rallyLeadMs(getLungeConfig().windupDur) : 0,
        })) {
          const r = fired[land.group];
          if (!r) continue;
          // ONE pulse per Rally: only the OPENER (member 0) pulses the rallier's medallion. Extra procs still
          // fire their own SPARKLE (below) but no extra pulse, so a gilded double reads as one pulse then
          // sparkle → sparkle (owner call 2026-08-24, reversing the 2026-08-05 once-per-proc call — the
          // doubling reads through the repeated sparkle + effect, not a repeated pulse). The attacker's opener
          // is the lunge's own wind-up pulse, so this cue owns the opener only for a NON-lunge rallier.
          if (ctx.onRallyPulse && land.member === 0 && r.source !== lungePulsed) {
            const src = r.source;
            const pulseAt = Math.max(0, land.at - RALLY_PULSE_READ_MS / speed);
            const pulse = (): void => ctx.onRallyPulse?.(src);
            if (pulseAt <= 0) pulse();
            else timers.push(setTimeout(pulse, pulseAt));
          }
          // THIS proc's litter — `land.member` is its index within the pair's stack, which is the same order
          // `delivered` is built in. So a gilded Echohorn's first sparkle reveals the first pair of cubs and
          // its second reveals the second, instead of both arriving on the first.
          const litter = r.delivered[land.member] ?? [];
          // Anchors resolve INSIDE the timer, like the Ruby sweep: either end can die mid-cascade (the ally's
          // own Echo can kill it), and a dead unit should be skipped rather than played over an empty slot.
          const fire = (): void => {
            const rallyAnchors = anchorsForUnits(r.source, r.target);
            // At the fight's speed, like the waits around it: at 1x the signal would still be up when a faster volley leaves.
            // The medallion is the RALLIER's, lit by its pulse: never a second one on the ally whose effect it set off.
            if (rallyAnchors && !isRallyMedallion(r.binding.def)) playDef(r.binding.def, rallyAnchors, { uids: { source: r.source, target: r.target }, index: land.group, gain: r.binding.gain, speed });
            // Released whether or not the def could anchor. The hold is a PRESENTATION debt: if the effect
            // can't play there is nothing left to deliver the unit, and leaving it withheld to time out would
            // hide a live minion for the sake of an effect that never happened.
            releaseSummons(litter);
          };
          if (land.at <= 0) fire();
          else timers.push(setTimeout(fire, land.at));
        }
      });
    }
    // A SHOUT RE-FIRED in this moment (`shout` event — normally exactly one, since each fire compiles to its own
    // moment): pulse the re-triggering unit, bloom the Shout's owner, and play a def bound at the re-trigger
    // card's `shout` kind at the pair's anchors. The fire's CONSEQUENCES (its buff wave, its narration float,
    // its Ruby) are this moment's own events and play through the ordinary channels — that is the whole point
    // of one-moment-per-fire: the frame commits, the numbers roll, and the next fire waits its turn.
    else if (cue.ch === 'shoutFx') {
      const fired = shoutsFiredIn(moment, ctx.events);
      if (!fired.length) continue;
      if (import.meta.env.DEV) {
        for (const f of fired) console.info(`[fx] shout ${f.source}→${f.target}${f.count > 1 ? ` ×${f.count}` : ''}`);
      }
      at(cue, () => {
        for (const f of fired) {
          ctx.onShoutProc?.(f.source, f.target, !!f.eot);
          if (!canPlayDefs()) continue;
          // An End of Turn fired mid-fight (R-ROOMWORKS-02) plays the flourish bound to the card whose End of Turn it
          // is, the Shop's `endOfTurnMoment` cue, rather than the re-trigger card's Shout burst.
          const binding = f.eot ? triggerFxFor(ctx.cardIds?.get(f.target) ?? null, 'endOfTurn') : bindingFor(ctx.cardIds?.get(f.source) ?? null, 'shout');
          if (!binding) continue;
          // Play the shout FX ON THE OWNER (`f.target`) — whose Shout is firing — not travelling from the
          // re-triggering unit. Both anchors are the owner, so a combat re-fire is byte-for-byte the shop cast
          // (the recruit path fires with source === target too), which is what the def was authored against:
          // an `aimMode:'travel'` layer degenerates to its `angle` there, so the burst sprays exactly as in the
          // shop rather than aiming along the re-triggerer→owner axis (owner ask 2026-09-09).
          const anchors = anchorsForUnits(f.target, f.target);
          if (anchors) playDef(binding.def, anchors, { uids: { source: f.target, target: f.target } });
        }
      });
    }
    // A PUMMEL FIRE in this moment (`pummelTrigger` — Han Gover's Ale meter, Goldvein's Gold meter): tell the
    // caller (voiceline / fallback pulse), then play the def bound at the `pummelTrigger` kind for the body's
    // card — the owner's `pummel-trigger` (2026-09-21) — ON that body: both anchors are the same unit, and the
    // def's `anchorPart: medallion` layers resolve to its trigger gem inside `playDef` (the `uids` are what make
    // that resolution possible). One play per event, spaced by `PUMMEL_STACK_MS` when a body fired more than
    // once in the moment (every shipped Pummel is once per combat; the counter is the contract). Like `shoutFx`,
    // the proc callback fires even when defs cannot play; the def itself is skipped silently if the body has
    // already left the screen.
    else if (cue.ch === 'pummelFx') {
      const fired = pummelsFiredIn(moment, ctx.events);
      if (!fired.length) continue;
      if (import.meta.env.DEV) {
        for (const f of fired) console.info(`[fx] pummel ${f.uid} (${f.marker})${f.count > 1 ? ` ×${f.count}` : ''}`);
      }
      at(cue, () => {
        for (const f of fired) ctx.onPummelProc?.(f.uid, f.marker, f.count);
        if (!canPlayDefs()) return;
        const speed = ctx.combatSpeed > 0 ? ctx.combatSpeed : 1;
        for (const land of scheduleLands(cascade(fired.map((f) => ({ uid: f.uid, count: f.count }))), { gap: 0, beat: PUMMEL_STACK_MS, speed })) {
          const f = fired[land.group];
          if (!f) continue;
          const binding = bindingFor(ctx.cardIds?.get(f.uid) ?? null, 'pummelTrigger');
          if (!binding) continue;
          // Anchors resolve INSIDE the timer for a stacked second play, like the Ruby sweep: the body can die in
          // this very clash (a fatal trade), and the first play has already sampled its slot.
          const fire = (): void => {
            const a = anchorsForUnits(f.uid, f.uid);
            if (a) playDef(binding.def, a, { uids: { source: f.uid, target: f.uid }, index: land.member });
          };
          if (land.at <= 0) fire();
          else timers.push(setTimeout(fire, land.at));
        }
      });
    }
    else if (cue.ch === 'keywordFx') {
      const fired = keywordsFiredIn(moment, ctx.events);
      if (!fired.length) continue;
      at(cue, () => {
        if (!canPlayDefs()) return;
        for (const f of fired) {
          const binding = bindingFor(ctx.cardIds?.get(f.uid) ?? null, f.kind);
          const a = binding && anchorsForUnits(f.uid, f.uid);
          if (binding && a) playDef(binding.def, a, { uids: { source: f.uid, target: f.uid } });
        }
      });
    }
    // A START-OF-COMBAT effect fired in this moment (the By-card "On Start of Combat" cue): its events carry
    // `key: 'factory:<do>:startOfCombat'`. One fire per SoC card, on that card. Guarded before `at()` like the
    // scan channels above — no defs ready, no allocation. See `cardMechanicActors` for why this scans rather
    // than reading the moment's kind, and the KNOWN LIMIT: a SoC that does two DIFFERENT things (a nuke AND a
    // buff) lands in two moments, so the cue fires once per consequence moment — a double for those rare cards.
    else if (cue.ch === 'startOfCombatFx') {
      if (!canPlayDefs()) continue;
      const actors = cardMechanicActors(moment, ctx.events, (e) => typeof e.key === 'string' && e.key.endsWith(':startOfCombat'));
      if (!actors.size) continue;
      at(cue, () => { for (const [cardId, uid] of actors) playCardMechanic(cardId, uid, 'startOfCombat', ctx); });
    }
    // An AVENGE paid out in this moment (the By-card "On Avenge" cue): the sim stamps `avenge: true` on every
    // event an Avenge handler emits, and the factories self-gate on the count, so these exist ONLY when the
    // Avenge completed (Avenge 3 fires on the third friendly death). One fire per avenging card, on that card.
    // Same known limit as SoC: an Avenge that does two different things spans two moments and cues twice.
    // A unit DIED in this moment (the By-card "On Death" cue, R-FX-DEATH-01): play the DYING card's binding on
    // the dying unit, once per death event. Keyed on the death's own `target`, never the moment's source (that is
    // the killer). Guarded before `at()` like the other scans: no defs ready, no allocation.
    else if (cue.ch === 'deathFx') {
      if (!canPlayDefs()) continue;
      // …and its ECHO (the By-card "On Echo" slot, else the stock Echo effect): a dying card with an Echo of its own
      // plays that on the same body, in place of the medallion pulse (R-FX-TRIGGER-STOCK-01).
      const dying: Array<[string, string, 'death' | 'echo']> = [];
      for (let i = moment.start; i < moment.end; i++) {
        const e = ctx.events[i];
        if (e?.type !== 'death') continue;
        const cardId = ctx.cardIds?.get(e.target);
        if (cardId && bindingFor(cardId, 'death')) dying.push([cardId, e.target, 'death']);
        if (cardId && cardHasEcho(cardId) && triggerFxFor(cardId, 'echo')) dying.push([cardId, e.target, 'echo']);
      }
      if (!dying.length) continue;
      atDeath(cue, () => { for (const [cardId, uid, kind] of dying) playCardMechanic(cardId, uid, kind, ctx); });
    }
    else if (cue.ch === 'wardGainFx') {
      if (!canPlayDefs()) continue;
      const gains = extraWardGainsIn(moment, ctx.events, ctx.cardIds, isTravelledWard);
      if (!gains.length) continue;
      // The moment's own primary is the first of the group (the `fxDef` row plays that one).
      const first = moment.kind === 'shieldGain' ? 1 : 0;
      at(cue, () => { gains.forEach((g, k) => playWardGained(g.target, g.srcCard, { index: first + k, speed: ctx.combatSpeed, own: g.own })); });
    }
    else if (cue.ch === 'avengeFx') {
      if (!canPlayDefs()) continue;
      const actors = cardMechanicActors(moment, ctx.events, (e) => e.avenge === true);
      if (!actors.size) continue;
      at(cue, () => { for (const [cardId, uid] of actors) playCardMechanic(cardId, uid, 'avenge', ctx); });
    }
    else if (cue.ch === 'summonFx') at(cue, () => {
      const uids: string[] = [];
      for (let i = moment.start; i < moment.end; i++) { const e = ctx.events[i]; if (e?.type === 'summon') uids.push(e.minion.uid); }
      if (uids.length) ctx.onSummonFx(uids);
    });
    else if (cue.ch === 'healFx') {
      // ROSSLER's Handsome: one fire is one `heal` event; the caller plays the restoration (`rosslerHeal/`) on every
      // body it healed, left to right, and holds each Health number to its own landing frame.
      for (let i = moment.start; i < moment.end; i++) {
        const e = ctx.events[i];
        if (e?.type === 'heal' && e.heals.length) { const fire = e; at(cue, () => { ctx.onHeal?.(fire.heals, fire.side); }); }
      }
    }
    else if (cue.ch === 'questCompleteFx') at(cue, () => {
      for (const q of questCompletesIn(ctx.events, moment.start, moment.end)) ctx.onQuestComplete?.(q.uid, q.evolves);
    });
    else if (cue.ch === 'ascendFx') at(cue, () => {
      const uids: string[] = [];
      // A QUEST evolve (the form is some Quest's `evolve` reward) is routed to its own callback when the caller has
      // one; every other transform (Tara, Spirit Pup, an in-fight Gild) plays what it always did.
      const evolved: [string, string][] = [];
      for (let i = moment.start; i < moment.end; i++) {
        const e = ctx.events[i];
        if (e?.type !== 'ascend') continue;
        if (ctx.onQuestEvolve && !e.gild && isQuestEvolveForm(e.into)) evolved.push([e.target, e.into]); else uids.push(e.target);
      }
      if (uids.length) ctx.onAscend(uids);
      for (const [uid, into] of evolved) ctx.onQuestEvolve!(uid, into);
    });
    // An AUTHORED FX def (fx/playDef) plays at this moment — in production too, since the un-gate. Guarded
    // BEFORE `at()` so the NOT-READY path costs nothing: headless, and during the window before
    // `ensureDefsReady()` resolves, `canPlayDefs()` is false (two property reads, short-circuiting on the
    // first) and this allocates no closure and schedules no timer.
    else if (cue.ch === 'fxDef') {
      if (!canPlayDefs()) continue;
      // A RUNE's own hits (R-RUNE-SPIKE-FX-01: Pitchforks, Imp Legion, Hellfire, Wildfire → `fel-spike`;
      // R-MIRROR-TENDRIL-FX-01: Mirror Sheen → `ward-tendril`).
      // Their projectile launched a beat early, from the body the rune's trigger names (`useCombatReplay`'s rune-spike
      // launch, held by `runeSpikeLead`), exactly like Fel Spikes' own `launchOnDeath` volley, so all this row does is
      // CLAIM the stock hit burst on the struck units (synchronously, before the `damageFx` cue is scheduled): the
      // spike's own impact is their hit. Only the rune-stamped hits are claimed, never the rest of the moment.
      if (hasRuneHit(moment, ctx.events)) {
        const runeStruck = runeHitsIn(moment, ctx.events)
          .filter((g) => bindingFor(g.runeId, 'damage')?.launchOnDeath)
          .flatMap((g) => g.targets);
        // …and a thrown SCENE (R-FELFIRE-FX-01) is told its damage is up, so it lands on this very frame.
        if (runeStruck.length > 0) { claimDamageFx(moment.primary.step, runeStruck); at(cue, () => thrownLand(runeStruck)); }
      }
      // The ONE-CHANNEL RULE (the same one the Ruby cue applies to the generic buff channels): a Rally is told
      // by `rallyFx`, which scans every rally event in the moment and plays one per PROC at that proc's own
      // pair. This row would play the `rally` binding a second time — once, at the primary event's pair — for
      // any moment that happened to be classified `rally`. Standing down is what keeps the count honest.
      // The same rule for a Pummel fire: `pummelFx` scans every `pummelTrigger` in the moment and plays one
      // per event on the body. When the trigger LEADS its moment (a Hearth Whisperer's `handBuff` reactor split
      // it off the hit — a real Set 3 fight, not a synthetic log) this row would play the `pummel-trigger`
      // binding a second time at the primary's (source, null) pair: the owner's burst, shockwave and
      // `triggerpulse` clip twice for one fire (review finding 2026-09-21).
      if (moment.kind === 'rally' || moment.kind === 'pummelTrigger') continue;
      // …and for a DEATH: `deathFx` plays the dying card's On Death binding per death event. This row would resolve
      // the card from the moment's SOURCE (the killer) and play the wrong card's sound, or none (R-FX-DEATH-01).
      if (moment.kind === 'death' || moment.kind === 'riseDeath') continue;
      // …and a Ward its giver TRAVELS to (a forced Lastlight Echo's beat leads with its Ward): the launch plays the
      // Ward-gained effect when the beam lands (fx/wardGivenLaunch.ts), so this row must not play it at beat start too.
      if (moment.kind === 'shieldGain' && moment.primary.type === 'shieldUp') {
        const primaryTarget = moment.primary.target;
        if (wardsGivenIn(moment, ctx.events, ctx.cardIds).some((w) => w.target === primaryTarget && isTravelledWard(w))) continue;
      }
      // The card comes from `ctx.cardIds` — the replay's own uid→card map, already threaded in for the sfx
      // channel's death voicelines. It replaces a DOM lookup (`[data-card]`), which was the most suspect link
      // in this chain: it depended on the unit being rendered, findable by selector, and carrying an attribute
      // added for this feature. Combat state knows the answer without any of that.
      const target = momentUnits(moment.primary).target;
      // Both from the shared resolvers above, so the `buffCast` channel's stand-down decision and this
      // channel's choice of def are answering the same question with the same code.
      const source = momentSourceUid(moment, ctx);
      const cardId = momentBindingCard(moment, ctx);
      // ale-bubbles (Set 2, Dwarves): a Dwarf that GENERATES a Dwarven Ale in combat — Doubletap Brewer's Echo,
      // Blade Thrower's Rally — emits a `toHand` event whose cardId is an Ale, carrying the generator's uid as
      // `source`. Burst from that unit. Keyed on the GRANTED card being an Ale (not on the generator's id), so
      // any future combat ale-generator is covered for free. Additive to and independent of the generic
      // `to-hand` binding below; one fxDef cue per toHand moment, so the scan can't double-fire.
      if (moment.kind === 'toHand') {
        const aleSources = new Set<string>();
        for (let i = moment.start; i < moment.end; i++) {
          const e = ctx.events[i];
          if (e?.type === 'toHand' && e.side === 'player' && typeof e.source === 'string' && ALE_IDS.includes(e.cardId)) {
            aleSources.add(e.source);
          }
        }
        if (aleSources.size > 0) {
          at(cue, () => {
            for (const src of aleSources) {
              const aleAnchors = anchorsForUnits(src, src);
              if (aleAnchors) playDef('ale-bubbles', aleAnchors, { uids: { source: src, target: src } });
            }
          });
        }
      }
      // Resolved ONCE, here, rather than separately for the claim and again inside the deferred callback —
      // two lookups of the same key are two chances to disagree.
      const binding = bindingFor(cardId, moment.kind);
      if (!binding) continue;                    // nothing bound at this kind/card → nothing to schedule
      // A WARD GAINED has one owner in every phase: it hides the card's own Ward until the effect seats it, brings the
      // sound, and stands down for a Ward still flying in from a rune (R-FX-WARD-SNAP-01).
      if (moment.kind === 'shieldGain' && target) { at(cue, () => { playWardGained(target, cardId, { speed: ctx.combatSpeed, own: isOwnWard(moment.primary) }); }); continue; }
      // A thrown hit is told once, above. The minion that DEALT it (a Gasket or a Fel Spikes swinging with Hellfire, or
      // hurt beside a Tyrant) does not also play its own volley.
      if ((binding.fanOut === 'pass' || binding.launchOnDeath) && hasRuneHit(moment, ctx.events)) continue;
      if (binding.fanOut === 'damaged' || binding.fanOut === 'struck') {
        // Claim the stock hit-burst for the units this binding will cover, SYNCHRONOUSLY — before `at()`
        // defers anything. Moments are scheduled in log order and the `damage` moment follows its own cast,
        // so the claim is standing by the time that moment's `damageFx` cue is scheduled. Doing it inside the
        // deferred callback would race: the burst is scheduled first and would fire regardless.
        // Scanned ONCE and then reused by the deferred play, for the same reason the binding is resolved once:
        // the claim suppresses the stock burst for exactly this set, so a second scan that disagreed would
        // silence one set of units while the def played at another — silently, and only in the divergent case.
        // `struck` also covers a WARD-blocked victim (Fel Spikes' spike flies at it and the Ward shatters);
        // those carry a `shield` event, not a `dmg`, so they never had a stock burst to suppress — claiming
        // them is a harmless no-op that keeps one code path for both fan-outs.
        const hitUids = binding.fanOut === 'struck'
          ? struckUidsIn(ctx.events, moment.start, moment.end)
          : damagedUidsIn(ctx.events, moment.start, moment.end);
        // Drop the MELEE PAIR (attacker + defender). A melee attack's impact is ALSO a `damage` moment, so a
        // source→target binding on `damage` — Fel Spikes' Echo volley — would otherwise fire every time the
        // unit SWINGS, not only on its Echo spray (owner report 2026-08-20). The stock `damageFx` cue drops the
        // same pair for the same reason (the lunge's impact channel owns their hit FX). The Echo wave is not an
        // attack, so its `meleePair` is null and every victim survives the filter.
        const claimed = ctx.meleePair
          ? hitUids.filter((u) => u !== ctx.meleePair!.attacker && u !== ctx.meleePair!.defender)
          : hitUids;
        claimDamageFx(moment.primary.step, claimed);
        // DEV-only, and deliberately loud about the FAILURE case. Every miss in this path so far has been
        // silent — the effect simply doesn't appear and the stock burst does, which is indistinguishable
        // from "the binding isn't wired". A binding that matched but found no targets is the specific bug
        // that already happened once (searching the wrong moment), so it gets a warning, not a log line — but
        // NOT when the melee-pair filter emptied a non-empty hit set (that is the expected "own swing" case).
        if (import.meta.env.DEV) {
          if (hitUids.length === 0) {
            console.warn(
              `[fx] '${cardId ?? moment.kind}' → '${binding.def}' matched at '${moment.kind}' but found NO ` +
                `target units in step ${String(moment.primary.step)} — nothing will play.`,
            );
          } else if (claimed.length > 0) {
            console.info(`[fx] '${cardId ?? moment.kind}' → '${binding.def}' ×${claimed.length}`, claimed);
          }
        }
        // `launchOnDeath` (Fel Spikes' Echo): the claim above still suppresses the stock burst on this damage
        // beat, but the projectile itself is NOT played here — it launched a beat earlier from the dying body
        // (see `useCombatReplay`'s death handling), and this beat is held back so the damage lands when it
        // connects. So only SCHEDULE the play for the ordinary same-beat case.
        if (!binding.launchOnDeath) {
          at(cue, () => {
            // The cast's own event carries no target (Bloodbinder emits one `sc` then a damage event per
            // marked enemy), so travel to each unit it actually damaged instead of collapsing onto the source.
            // A def with a FAN BUDGET (Gasket's blast: ~372 particles × up to 13 targets) spawns every play at the
            // same evenly reduced density when the fan is wide, so the pass stays inside the frame budget and every
            // target still reads the hit. One target (or a fan that fits) plays exactly as authored (intensity 1).
            const intensity = fanIntensityFor(binding.def, claimed.length);
            claimed.forEach((uid, i) => {
              const fanAnchors = anchorsForUnits(source, uid);
              if (fanAnchors) playDef(binding.def, fanAnchors, { uids: { source, target: uid }, index: i, gain: binding.gain, ...(intensity < 1 ? { intensity } : {}) });
            });
          });
        }
      } else if (binding.fanOut === 'selfBuffed') {
        at(cue, () => {
          // Both ends are the same unit: a self-buff has no pair to travel between, so `source` and `target`
          // resolve to the same card and a travelling layer simply stays put on it.
          const waves = wraithGivers(moment, ctx.events, ctx.cardIds); // an Overflow card's own effect lifts it too (R-SQUATIMUS-WRAITHS-01)
          const gifts = binding.def === STOCK_SELF_BUFF ? groupBuffCasts(moment, ctx.events) : [];
          const forging = raisesHimself(moment, ctx.events, (uid) => ctx.cardIds?.get(uid)); // Tankerchief's forge is his whole effect (R-TANKERCHIEF-FORGE-01)
          for (const sb of groupSelfBuffs(moment, ctx.events)) {
            if (sb.spellId === undefined && sharesTribeCast(sb.uid, ctx.cardIds, gifts)) continue; // its own gain is in the tribe effect it plays (R-FX-SALE-GIVER-01)
            if (waves.has(sb.uid) || forging.has(sb.uid)) continue;
            if (moment.whip?.beat === 'gain' && moment.whip.giver === sb.uid) continue; // his own +1/+1 is his spines bursting (R-SPINETAIL-WHIP-01)
            const selfAnchors = anchorsForUnits(sb.uid, sb.uid);
            if (selfAnchors) playDef(binding.def, selfAnchors, { uids: { source: sb.uid, target: sb.uid }, gain: binding.gain });
          }
        });
      } else if (binding.fanOut === 'buffed') {
        at(cue, () => {
          // Once per unit the source EMPOWERED (source !== target) — King Oona's banana on each Beast. Rides the
          // exact same `groupBuffCasts` the tendril channel uses, so the def lands on precisely the units that
          // grew, at their own anchor (`target`). `index` drives per-recipient `stagger`, matching `damaged`.
          // ONE PLAY PER BUFF (owner 2026-09-24, King Oona's banana: "banana replaces tendril"). A buff a MINION
          // gave with no spell behind it is the `buffCast` channel's: `fireBuffCasts` plays this same def IN
          // PLACE of the tendril (`sourceBuffDefFor`), on a standalone wave as well as a swing. Playing it here
          // too threw two bananas (and two Karwind flame rings) at every unit. The `buffedOn` mirror below skips
          // spell buffs for the same reason. What is left here is a buff a spell produced.
          groupBuffCasts(moment, ctx.events)
            .filter((c) => !(c.spellId === undefined && sourceBuffDefFor(ctx.cardIds?.get(c.source) ?? null) !== null))
            .forEach((c, i) => {
              const fanAnchors = anchorsForUnits(c.source, c.target);
              if (fanAnchors) playDef(binding.def, fanAnchors, { uids: { source: c.source, target: c.target }, index: i, gain: binding.gain });
            });
        });
      } else if (binding.fanOut === 'buffedOn') {
        at(cue, () => {
          // Same recipients as `buffed`, ON each of them instead of travelling to them: BOTH anchors are the
          // buffed unit, so a def authored against `source` (a column of flame, not a projectile) engulfs the
          // minion that grew rather than firing from the caster. The recruit half of this rule lives in
          // `runBuffedOnFire`, and the two must agree — a spell bound at both kinds is ONE authored effect,
          // and having it land on the caster in combat and on the target in the shop would read as a bug in
          // whichever phase the player saw second (owner 2026-09-01, Dragonflame).
          // A buff a SPELL produced (`spellId`) is the `fire*` functions' (the `buffCast` cue hands it to
          // `fireBuffCasts`, which plays the spell's authored def: the one owner of that rule, attack wind-up and
          // standalone wave alike). Playing it here too drew Dragonflame's column TWICE on every unit of a standalone
          // wave (a cast not on a swing: Spellhide's re-cast), found by the 2026-09-24 every-source audit. What is left
          // here is a caster-card `buffedOn` binding on buffs no spell produced.
          groupBuffCasts(moment, ctx.events).filter((c) => c.spellId === undefined).forEach((c, i) => {
            const fanAnchors = anchorsForUnits(c.target, c.target);
            if (fanAnchors) playDef(binding.def, fanAnchors, { uids: { source: c.target, target: c.target }, index: i, gain: binding.gain });
          });
        });
      } else if (binding.fanOut === 'pass') {
        // ONCE per wave pass, on the source (Gasket's board-wide burst). A melee strike is a `damage` moment too and
        // carries no `wave`, so the card's own swing plays nothing here. No claim: each victim keeps its stock hit.
        if (moment.primary.wave === undefined || !source) continue;
        const src = source;
        at(cue, () => {
          // A pass drawn by a SCENE (Gasket's roar, R-FELFIRE-FX-01): it has been drawing in since before this beat; the
          // damage is up now, so it lands now.
          if (binding.scene === 'gasket') gasketLand(moment.primary.wave ?? 0, () => gasketBodies(src, struckUidsIn(ctx.events, moment.start, moment.end)), ctx.combatSpeed);
          const anchors = anchorsForUnits(src, src);
          // `also` rides along: the pass's own sound (Gasket's sizzle) lands with the damage, at any combat speed.
          if (anchors) for (const id of bindingPlayedIds(binding)) playDef(id, anchors, { uids: { source: src, target: src }, gain: binding.gain });
        });
      } else {
        // `primary` (the default, and what an absent `fanOut` means): once, at the moment's own pair.
        at(cue, () => {
          const anchors = anchorsForUnits(source, target);
          if (!anchors) return;                  // the unit already left the screen → skip silently
          // Unknown def id → `playDef` returns null, so a build without this def's JSON is a silent no-op. The
          // returned stop() is deliberately NOT wired into this runner's cleanup: every channel here is
          // fire-and-forget (an aura burst outlives its moment too), and cancelling on moment-change would cut
          // the effect off mid-play.
          playDef(binding.def, anchors, { uids: { source, target }, gain: binding.gain });
        });
      }
    }
    // lunge/impact are engine-driven (runAttackExchangeCues) — no-op here, by design.
  }
  return () => timers.forEach((id) => clearTimeout(id));
}
