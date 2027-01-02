import { playRosslerHealFx } from './rosslerHeal/rosslerHealFx'; // Rossler's Handsome restoration
import { rosslerHealLengthMs } from './rosslerHeal/rosslerHealConfig';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { castFxTravels, clearWaitingCastFx, playCastFanOutBuffFx, playGenericCastSound, releaseCastFx, runeNodeCentre } from './fx/spellCastFx';
import { runeIdForBuffLabel } from './fx/runeBuffLabel';
import { TRAIL_HIT } from './moveFx/runeLooks';
import { perfMonitor } from './perfMonitor';
import { toScreen, toStage } from './stage';
import gsap from 'gsap';
import { damageMeterOf, type CombatEvent, type CombatResult, type Keyword, type MinionBuff, type MinionSnapshot, type RiseTint, type Side, type Tribe } from '@game/core';
import { CARD_INDEX } from '@game/content';
import { whisperCombatBuffLabel } from './buffExpiry';
import { runeProgress, runeProgressKey, triggerCounts } from './choreo/triggerCounts';
import { fireSpellBuff } from './spellEdge/spellBuffFx';
import { playSpellEdge } from './spellEdge/spellEdgeFx';
import { studyInFight } from './studyCast/studySource';
import { canLantern, clearLanterns, playLantern } from './lanternCast/lanternFx';
import { LANTERN_ID, lanternInFight } from './lanternCast/lanternSource';
import { avengeIsFist, avengeRings, canAvengeFist, clearAvenges, playAvenge } from './avengeFist/avengeFx';
import { avengesIn, planAvenges } from './avengeFist/avengePlan';
import { clapBook, clearBooks } from './bookClap/bookFx';
import { clearCoins } from './aleSigns/coinFx';
import { gainsOf, isFrontToBack } from './bookClap/bookTiming';
import { heldBooks } from './bookClap/heldBooks';
import { clearSwords, raiseSword } from './bloodyAle/swordFx';
import { isBloodyAle, SWORD_AGAIN } from './bloodyAle/swordTiming';
import { clearRises, riseCard } from './championAle/riseFx';
import { castStarts, isChampionsAle, KNOCK_MS } from './championAle/riseTiming';
import { clearShields, flyShields } from './aleShield/shieldFx';
import { isDefensiveAle } from './aleShield/shieldTiming';
import { clearSpellEdges } from './spellEdge/spellEdgeFx';
import { floatRubyPowerNumber, playRubyBuffFx } from './rubyPowerFxConfig';
import { fireHandBuff, fireHandBuffOnHandSpells, fireHandBuffOnHandRubies } from './handBuffFx';
import { useGame } from './store'; // `useGame.getState()` — read the live hand for the mid-combat spell/Ruby buff cue
import { pixiFx } from './pixiFx';
import { sfx, setSkipTurboAudio, endSkipTurboAudio } from './sfx';
import { getChoreoConfig } from './choreo/choreoConfig';
import { applyFloatSpeed, liveCombatSpeed, setLiveCombatSpeed, speedVars } from './floatConfig';
import { tagAnimClass } from './choreo/channels/duosHandoffTiming';
import { followSlot } from './slotFollow';
import { buildAuthoredTimeline, getCombatRampConfig, rampSpeed } from './combatRampConfig';
import { decisiveBeatIndex, remainingNow, skipTurboSpeed, turboAmount } from './skipTurbo';
import { RESULT_TYPES, attackerOfImpact, meleePairOfImpact, type Beat } from './combatBeats';
import { holdMs } from './choreo/clock';
import { ConsequenceLedger, defReadMs, finalHoldMs, pummelReadMs, pummelRemainingMs, type PummelFire } from './choreo/finalHold';
import { formMs } from './cardForm/formFx';
import { PUMMEL_STACK_MS } from './choreo/channels/pummelFired';
import type { Moment } from './choreo/compile';
import { playBuffSourceWatcher } from './choreo/buffWatcher';
import { epicFiresOf, replayBeats, replayOrder } from './choreo/replayOrder';
import { undeliveredRollPlan } from './choreo/buffDelivery';
import { prefoldedShareOf } from './choreo/clashOrder';
import { getScore, rallyDeliveredUids, runMomentCues } from './choreo/score';
import { CastPreviewMemory } from './choreo/channels/castPreview';
import { bankedCastPlayerAnchor, clearCastPreviews, showBankedCastPreviews, showCombatCastPreviews } from './castPreview';
import { inHandRange, ownHandRange, WHOLE_LOG, type HandRange } from './ownHandRange';
import { hasRicochetHit, ricochetHitsIn, ricochetLeadMs } from './choreo/channels/ricochetHits';
import { buffsAnImp, impRuneOf, isImpCard, lonelyImpAuras } from './choreo/impBuffs';
import { badgeGiver, clearGrins, grin, grinAlone } from './impGrin/grinFx';
import { GRIN, grinStep } from './impGrin/grinDraw';
import { clearBreaths } from './dragonBreath/breathFx';
import { BREATH } from './dragonBreath/breathDraw';
import { SPELL_HIT } from './moveFx/spellLooks';
import { clearSeeds } from './growthSeeds/seedFx';
import { clearLobs } from './oonaLob/lobFx';
import { SEED, isGrowth } from './growthSeeds/seedDraw';
import { clearStars } from './riftStars/starFx';
import { clearEdges, soulEdge, soulEdges } from './soulEdge/edgeFx';
import { isSoulBuff, isUndeadCard } from './choreo/undeadAura';
import { clangBeatMs, clangsBySource, clangSwings, clangWindupExtraMs } from './choreo/thaneClang';
import { clearThaneClangs, place, thaneClang } from './thaneClang/clangFx';
import { claimFuseNumber, clearFuses, flashoverFuse, fuseLater, fuseOwnsRoll, showAllButAttack } from './flashoverFuse/fuseFx';
import { fuseGiversOf, isFuseCast } from './flashoverFuse/fuseShare';
import { clearForge, forgeBurst } from './tankerForge/forgeFx';
import { hitFor } from './tankerForge/forgeTiming';
import { raisesHimself } from './tankerForge/forgeWho';
import { FUSE } from './flashoverFuse/fuseDraw';
import { echoOfDeath, firesIn, grimBuffsIn, grimFiresOf, grimHold, grimWindupExtraMs, planGrimFires } from './choreo/grimSkull';
import { breakSkull, burnGrim, clearGrimSkulls, type SkullHandle, type Slot } from './grimSkull/skullFx';
import { type Gift, giftAt, giftHoldMs, giftLeadMs, giftOfDeath, giftsThrownIn, planGifts } from './choreo/partingGift';
import { clearGifts, type GiftHandle, throwGift } from './jensenGift/giftFx';
import { GIFT } from './jensenGift/giftTiming';
import { ECHO_BURST_MS, SKULL } from './grimSkull/skullTiming';
import { hornBeatMs, hornFires, hornsBySource } from './choreo/captainHorn';
import { clearHorns, soundHorn } from './captainHorn/hornFx';
import { clearStorms, stormRow } from './rachelHorns/hornsFx';
import { clearPops, playPop } from './shopStir/fightFx';
import { CARD_FRAME, popHoldMs, popsIn } from './shopStir/fightPlan';
import { popRuneOf } from './shopStir/shopNote';
import { POP, POP_HOME_MS, POP_SWING } from './shopStir/stirTiming';
import { clearTribeBuffs, lightGiver, tribeReach, type TribeEnd } from './tribeBuff/tribeFx';
import { TRIBE_ART } from './tribeBuff/tribeDraw';
import { stockSelfBuff } from './tribeBuff/tribeGift';
import { tribeHitAt, type TribeLook } from './tribeBuff/tribeTiming';
import { rachelFiresByTick, rowFar } from './rachelHorns/hornsPlan';
import { clearWraiths, playWraiths, type WraithPlan } from './overflow/overflowFx';
import { clearWhips, playWhip, type WhipPlan } from './spinWhip/whipFx';
import { forgetOwed, owe, WALL } from './spinWhip/whipOwed';
import { isWhipGiver, tagWhipBeats, WHIP_CLOCK, whipBeatOf } from './spinWhip/whipTiming';
import { LEAP_AFTER_ARRIVAL_MS, payoutFrom, payoutHoldMs, payoutLast, payoutsIn, payoutsOf, stepsAt } from './overflow/overflowPlan';
import { warmBodies } from './overflow/bodyCards';
import { isRuneGiver, runeOfGiver } from './overflow/overflowKind';
import { overflowOf } from './choreo/overflowBodies';
import { runeFlagEl } from './fx/keywordOrigin';
import { stormHitAt } from './rachelHorns/hornsTiming';
import { CAPTAIN_ID } from './captainHorn/hornTiming';
import { echoAgainAheadOf, echoAgainOf, fallenAt, lastEchoAgainOf, nextEchoAgain } from './choreo/channels/echoAgain';
import { ECHO_AGAIN, ECHO_AGAIN_AFTER_DEATH_MS } from './sylusEcho/echoTiming';
import { clearEchoAgain, playEchoAgain, type EchoEnd } from './sylusEcho/echoFx';
import { runCleanCutCues } from './cleanCut/cutCues';
import { clearCleanCuts } from './cleanCut/cutFx';
import { axeStruck, clearAxes, freeClock, throwAxes } from './gallowsAxe/axeFx';
import { clearFists } from './aleFist/fistFx';
import { clearPicks, playPicks } from './pickyChoice/pickyFx';
import { isPickAt, PICK, picksIn, typeCell } from './pickyChoice/pickyPlan';
import { AXE, axeHits, axeNumberShift, freeAxes } from './gallowsAxe/axePlan';
import { echoNumberMs } from './echoSkull/echoTiming';
import { riseAhead } from './riseReturn/riseAhead';
import { REBIRTH } from './rebirthReturn/rebirthDraw';
import { gatherRebirth } from './rebirthReturn/rebirthFx';
import { clearRiseReturns, gatherRise, leanRises } from './riseReturn/riseFx';
import { clearSummons, isSummonDrawn, playSummons, summonReadMs } from './drawnSummon/summonFx';
import { RISE } from './riseReturn/riseDraw';
import { aimExecute, beingExecuted, clearExecutes, executeDraws, strikeExecute, type Strike } from './executeFx/executeFx';
import { type ExecuteKill, executeKillsIn } from './executeFx/executeKills';
import { BRAKKA_ID, cutBlow, cutHits, cutterOf, sameBlow } from './cleanCut/cutPlan';
import { drakkoBeatLead, drakkoRepeatOf } from './choreo/channels/drakkoRepeat';
import { clearSecondBeats, playSecondBeat, type BeatEnd } from './drakkoBeat/beatFx';
import { rakeCasts } from './redRake/rakeCasts';
import { clearRedRakes, playRedRake } from './redRake/rakeFx';
import { clearDrawingInTime, playDrawingInTime } from './chronosDraw/drawFx';
import { chronosLeadIn, chronosRepeatOf } from './chronosDraw/combatDraw';
import { DRAW } from './chronosDraw/drawTiming';
import { STAR } from './riftStars/starDraw';
import { clearFelFire, gasketBodies, gasketInhale, THROWN_IMPACT_MS, throwScene, type ThrownScene } from './felFire/felFireFx';
import { clearRicochetFx, launchRicochets } from './ricochetFx/ricochetFx';
import { clearHandSummonFx, combatHandSummonOrigins, handSummonRemainingMs, isHandSummonInFlight, launchHandSummonFlights, type HandCardLike, type HandSummonFlight } from './handSummonFx';
import { anySummonHeld, holdSummon, isSummonHeld, releaseAllSummons, releaseSummons, subscribeSummonHolds, summonHoldVersion } from './fx/summonHold';
import { notifyTutorialPresented } from './tutorial/presentationBus';
import { RALLY_PULSE_READ_MS, RALLY_PROC_STRIDE_MS, attackSummonUids, isOwnNarration, ownRallyBindingFor, ownRallyFloatDelayMs, ownStrikeAt, rallyProcsFor, strikeFollowsWindup } from './choreo/channels/rallyFired';
import { getLungeConfig } from './lungeConfig';
import { getCleaveFxConfig } from './cleaveFxConfig';
import { shoutsAheadOf } from './choreo/channels/shoutFired';
import { hasRuneHit, runeHitsIn, runeOfHit, throwsThroughHits, type RuneHitGroup } from './choreo/channels/runeHits';
import { passSettleMs, scenePassOf, wardGainAheadOf, wavesAheadOf } from './choreo/channels/windupWaves';
import { HIT_REACTION_LEAD_MS, chainEligible, chainTendrilPlan, chainTickCount, hitReactionStart, reactionChainMs, reactionTickStrideMs, reactionTicks, type ReactionTick } from './choreo/hitReactions';
import { buffOriginOf, groupBuffCasts, type BuffCast } from './choreo/channels/buffCast';
import { ancientOfLabel, ancientTendrilDef, pickedAncientOf } from './fx/ancientTendrils';
import type { AncientId } from '@game/sim';
import { groupSelfBuffs, type SelfBuff } from './choreo/channels/buffSelf';
import { RALLY_PAUSE_MS, runAttackExchangeCues, runRiseReturn } from './choreo/engine';
import { killLiveLunges, setTransition } from './choreo/channels/lunge';
import { WARD_FLIGHT_RUNE, WardLauncher, isWardPulse, planWardFlights, wardFlightHold } from './choreo/channels/wardFlights';
import { burstDeathAuras, breakShieldAura, crackResilientWard, reformReborn, reformRebirth } from './choreo/channels/aura';
import { KW_FLOAT } from './choreo/channels/float';
import { createCombatFxStore, type CombatFxStore } from './combatFxStore';
import type { CombatQuestDelta } from './store'; // type-only (erased) — no runtime edge back to the store
import { PULSE_PRESETS, pulsePreset } from './pulsePresets';
import { ASCEND_PRESETS, ascendPreset } from './ascendPresets';
import { QUEST_FX, isQuestEvolveForm, questEvolveSource } from './questFx/questFxConfig';
import { evolveCardElement, playEvolve, playQuestComplete } from './questFx/questFx';
import { claimEvolveSwap, releaseEvolveHold, releaseEvolveSwap } from './questFx/evolveHold';
import { BLADE_HIT } from './moveFx/combatLooks';
import { fireBuffFx, playRuneBuffTrail, playRuneBuffUnit, tribeLookFor, TENDRIL_TRAIL_TRAVEL_MS as TENDRIL_LAND_MS } from './buffFxRender';
import { isShoutChainTrigger } from './choreo/shoutChain';
import { resolveBuffSource } from './choreo/buffSource';
import { cardFxScale } from './fx/cardScale';
import { canPlayDefs, playDef } from './fx/playDef';
import { createSettlingPoint, settledSlotCenter } from './fx/settledSlot';
import { SOURCE_CASCADE_MS, sourceCascadeRanks, steppedRevealPlan, type RevealStep } from './choreo/sourceCascade';
import { SUNPONY_RUNE_ID, SUN_LAUNCH_AT_MS, WAVE, planSwing, solarWavesIn, waveBuffIndices } from './sunWave/wavePlan';
import { measureSolarSwing, playSolarWave } from './sunWave/waveFx';
import { carriedAfter, clearSunArcs, dropSunArc, flareSunArc, landSunArc, rebuildSunArcs, sunArcOf } from './sunWave/arcStore';
import { authoredBuffDefFor, bindingDefIds, bindingFor, bindingPlayedIds, heroPowerBuffLabelFor, labelBuffFxFor, sourceBuffDefFor, castFxReplacesTendril } from './choreo/bindings';
import { ANCIENT_CAP_SPENT_FLAG } from '@game/core';
import { DRAKKO_ID, isEchoEffect, SYLUS_ID } from '@game/core'; // R-ECHO-WATCHER-01
import { HERO_FX_ANCHOR, runeFxAnchor, ROSSLER_CHARMING_FLAG, ROSSLER_HANDSOME_FLAG, ANCIENT_CLEARANCE_STACK_FLAG, ANCIENT_DRAKKO_SHOUT_FLAG, ANCIENT_EW_AVENGE_FLAG, ANCIENT_GORUN_GIFT_FLAG, ANCIENT_RALLY_GOLD_FLAG, ANCIENT_REFRESH_AVENGE_FLAG, ANCIENT_SWAP_CHARGE_FLAG, isRuneBuffSource, playerOpponent, type RuneCombatProgress } from '@game/sim';
import { anchorsForUnits, anchorsFromRectToUnit } from './fx/combatAnchors';
import { startTravelledWards, launchWardsGiven } from './fx/wardGivenLaunch';
import { startExecutesGiven } from './fx/executeGivenLaunch';
import { startRisesGiven, launchRisesGiven } from './fx/riseGivenLaunch';
import { startRuneKeywordBeams } from './fx/runeKeywordBeams';
import { spellPowerNarrationAnchor } from './choreo/spellPowerAnchor';
import { getDef } from './fx/fxDefs';
import { WATCHER_PULSE_DEF_ID, watcherPixiReady } from './fx/watcherPulse';
import { watcherPulseUids } from './choreo/channels/watcherPulse';
import { triggerPulseScan } from './choreo/channels/triggerPulse';
import { isRallyMedallion, STOCK_TRIGGER_DEFS, triggerFxFor } from './choreo/stockTriggerFx';
import { combatBuffDeltas, combatDamageDeltas, driveRoll, driveRollSegment } from './fx/combatBuffRoll';
import { HOLD_GRACE_MS, heldFor, holdStat, quietStats, releaseStat, replaceHold, settleAllStats } from './fx/statHold';
import { onCombatHardStop } from './combatHardStop';
import { hitDamageOf, planClatter, type SlotRect } from './hitClatter/clatterPlan';
import { deathWaitHoldMs } from './choreo/deathWait';
import { combatHeld } from './combatHold';
import { cancelClatters } from './hitClatter/clatterPlayer';
import { leadCorner, playMomentClatter } from './hitClatter/playMoment';
import { fightBodies } from './fightRoster';
import { useStableValue } from './combatRun';
import { eventsOfType, makePrefixFold, type PrefixFoldSpec } from './choreo/prefixFold';
import { COMBAT_BUFF_FOLD, COMBAT_PREVIEW_FOLD, type CombatBuffDelta, type CombatPreviewFold } from './runBuffs';
import { isDawnclaw, lastDawnclawCallOf } from './choreo/dawnclawCalls';
import { callingDeaths, wrapHold, type WrapPlan } from './dawnclawWrap/wrapFight';
import { clearWraps, playWrapCall, type WrapEnd } from './dawnclawWrap/wrapFx';

/** Card display name from its id (for combat-log lines about generated cards). */
const cardName = (id: string): string => CARD_INDEX[id]?.name ?? id;

/** Map a just-presented CombatEvent to the tutorial's coarse "what was shown" vocabulary and report it to the
 *  tutorial presentation bus. READ-ONLY: it observes the beat the replay already decided to show — no timing,
 *  order, or FX change — and is a no-op (one set check inside the bus) whenever no tutorial is observing. */
function notifyPresented(e: CombatEvent): void {
  switch (e.type) {
    case 'rally': return notifyTutorialPresented({ kind: 'rally', srcUid: e.source, srcCard: e.srcCard });
    case 'buff': return notifyTutorialPresented({ kind: 'buff', srcUid: e.source, srcCard: e.srcCard });
    case 'summon': return notifyTutorialPresented({ kind: 'summon', srcUid: e.source, srcCard: e.srcCard });
    case 'death': return notifyTutorialPresented({ kind: 'death', srcUid: e.target, srcCard: e.srcCard });
    case 'attack': return notifyTutorialPresented({ kind: 'attack', srcUid: e.attacker, srcCard: e.srcCard });
    case 'sc': return notifyTutorialPresented({ kind: e.cast ? 'startOfCombat' : 'shout', srcUid: e.source, srcCard: e.srcCard });
    case 'shout': return notifyTutorialPresented({ kind: 'shout', srcUid: e.source, srcCard: e.srcCard });
    default: return;
  }
}

/** How long a combat badge roll takes, in ms (before the combat-speed divide) — both a buff counting UP and a
 *  hit counting the HP DOWN. Owner-tuned 2026-08-07 to 650ms (up from the shop's `DEFAULT_ROLL_MS`, 420) so the
 *  count runs slower and reads more clearly in a fight; it is its own constant precisely so a fight-paced roll
 *  can diverge from the shop's pace like this. */
/** How long after an AUTHORED buff def lands its target's stat roll starts. The stock tendril uses its own
 *  flight time; a def has no flight, so this is its stand-in — short, because the whole reason an on-attack
 *  cast is absorbed into the wind-up is that its numbers should reconcile while the attacker is still held
 *  (owner ask 2026-09-01). */
const AUTHORED_BUFF_ROLL_MS = 140;
/** Who cast it, for a spell's effect that lands on its target yet comes from the caster (Runebind, R-FX-SPELL-LOOKS-01). */
const castOrigin = (uid: string | null, find: (uid: string) => Element | null): { origin?: { x: number; y: number; uid: string } } => {
  const r = uid ? find(uid)?.getBoundingClientRect() : undefined;
  return uid && r ? { origin: { x: r.left + r.width / 2, y: r.top + r.height / 2, uid } } : {};
};
/** When a spell's own per-buff effect delivers the number: Dragonflame's waits for its breath (R-DRAGONFLAME-BREATH-01). */
const authoredRollMs = (spellId?: string): number => (spellId === 'sp_dragonflame' ? BREATH.land : isGrowth(spellId) ? SEED_ROLL_MS : spellId === 'sparkplug' ? STAR_ROLL_MS : SPELL_HIT[spellId ?? ''] ?? AUTHORED_BUFF_ROLL_MS);
/** Waking Rift's number starts rolling a little before its first star lands and climbs through the second (R-WAKING-RIFT-STARFALL-01). */
const STAR_ROLL_MS = STAR.land - 30;
/** Growth's number starts rolling a little before its seeds land, so a +1 flips as they do (R-GROWTH-SEEDS-01). */
const SEED_ROLL_MS = SEED.land - 210;
/** The same for a STEPPED roll (one step per throw, when Growth is cast more than once in a moment): a step shows sooner. */
const SEED_STEP_MS = SEED.land - 150;
/** When throw `k`'s step starts (1x). A later step's roll is cut to the gap, so it shows sooner: it starts a little later. */
const seedStepAt = (k: number): number => SEED_STEP_MS + k * SEED.again + (k > 0 ? 50 : 0);
/** How long (1x) a beat that buffs an Imp stays: until the grin lands plus a first look at the number, the reaction beat's own read. */
const GRIN_READ_MS = GRIN.hit + 120;
/** How often an in-flight travel effect re-measures its target's settled slot, and the longest it keeps doing so
 *  (a backstop — the play's own `onDone` normally stops it). See `settleTarget`. */
const SETTLE_REMEASURE_MS = 100;
/** One step of a stepped reveal (`scheduleSteppedRoll`), at most: a step is cut to the gap before the next strike. */
const STEP_ROLL_MS = 320;
const SETTLE_MAX_MS = 3000;
const COMBAT_ROLL_MS = 650;

/**
 * How long the install effect's pre-buff hold survives before the store's own fail-open forces it, in ms
 * (before the combat-speed divide) — Task 6, found only by tracing the browser gate.
 *
 * `fx/statHold`'s default TTL (`HOLD_TTL_MS`, 1200ms) is sized for the SHOP's authored gem-apply timeline
 * (900ms end to end, per that constant's own doc comment) and is a floor `holdStat` applies automatically —
 * fine there, but combat's OWN delivery timeline routinely runs longer: the wind-up before a buff's tendril
 * even launches (`LUNGE_DEFAULTS.windupDur`, 540ms owner-tuned) PLUS the tendril's own travel
 * (`BUFF_PRESETS[...].travelMs`, up to 780ms for the slowest tribe) PLUS the roll itself (`COMBAT_ROLL_MS`,
 * 420ms) is ~1740ms at 1x combat speed alone — already close to the 1200ms floor, and every one of those
 * three legs gets divided by combat speed the same way this constant is below, so a deliberately slowed-down
 * replay (0.5x, the slowest the in-combat slider allows) pushes the REAL wait past 3400ms.
 *
 * Before Task 6, this race was invisible: the strike timer almost always got CANCELLED outright by the beat
 * advance (the bug Task 6 fixes), so `driveRoll` rarely survived long enough to run into the TTL at all. Once
 * the strike timer survives, this second, previously-masked race surfaces — the store's fail-open fires
 * BEFORE the strike lands, snapping the badge to the true value moments before the (still-pending) roll would
 * have started, which then finds nothing left to reveal (a correct no-op against an already-gone hold, but
 * the wrong OUTCOME — a snap instead of a roll). `fx/statHold.ts` is off-limits for this task (see the brief),
 * so this passes an explicit `ttlMs` from the call site instead of touching the shared default: 2000ms at 1x
 * — the ~1740ms worst-case chain above plus a margin for real-world jitter (dispatch overhead, a dropped
 * frame) — comfortably clears the roll's own natural completion without weakening the TTL's actual job: an
 * unclaimed hold (an off-screen target, a bug elsewhere) still fails open in a few seconds, not never.
 *
 * KNOWN ASYMMETRY (fix round 1, Finding 2, deliberately left open): `ttlMs` is computed ONCE, off the speed
 * live at PLACEMENT time, and baked into `holdStat`'s `until` (`fx/statHold.ts`) — a fixed wall-clock deadline.
 * `driveRoll`'s roll, by contrast, re-reads speed every frame (the whole point of the speed-GETTER change
 * above). A slider drag that SLOWS DOWN combat mid-roll lengthens the roll in real time but does not move
 * `until` — so a slowdown severe/late enough can make the TTL force-deliver before the (now slower) roll
 * finishes, printing the true value a little early instead of the last stretch of the animation. This is
 * still FAIL OPEN — the value shown is the correct true one, just earlier than the roll would have arrived on
 * its own — so it is not an invariant break, only a lost few frames of animation in an edge case (an active
 * mid-roll slowdown, not just a slow *replay*: this constant's own 1/speed division already covers a combat
 * that STARTS slow). Left as a documented gap rather than fixed: closing it properly means re-arming a live
 * hold's `until` without resetting `revealed` (what `holdStat` does) or its schedule (what `claimStat` does
 * without touching TTL) — no existing `fx/statHold.ts` export does that, and that file is off-limits for this
 * task. A same-file workaround (a second, ttlMs-scaling timer chasing the live speed) would just be this exact
 * asymmetry moved one level up, not resolved.
 */
const COMBAT_HOLD_TTL_MS = 2000;

/**
 * How long a unit's OWN on-attack summons are withheld before they slide onto the board — so Errand Fiend's
 * Imps arrive a beat after the swing instead of snapping in at wind-up start (owner ask 2026-08-07). Measured
 * from the instant the attack beat becomes current, and scaled by combat speed at the call site so the lead
 * shrinks with a faster replay. Kept short so the reveal stays well inside the attack beat (always longer than
 * this) — which is what lets the Imp mount while its `summoned` anim is still live and play `summonpop`.
 */
const IMP_SUMMON_LEAD_MS = 300;

/** A live combat unit, folded from the initial snapshot + the event log up to a beat. */
export interface UnitFrame {
  uid: string;
  cardId: string;
  name: string;
  tribe: Tribe;
  /** A folded ADDED second tribe (Rune of Drakko / Anomaly Reactor); the printed one comes from the card. */
  tribe2?: Tribe;
  attack: number;
  health: number;
  keywords: Keyword[];
  divineShield: boolean;
  alive: boolean;
  /** A DEAD unit kept on the board ONLY to anchor its own still-playing FX (a Deathrattle whose Echo fires a
   *  beat after the body left — Fel Spikes' spike volley). Rendered INVISIBLE, but it holds its slot so the
   *  board doesn't reflow into the gap until the effect finishes. Set by `computeFrame`'s damage-source
   *  retention; never on a live unit. */
  ghost?: boolean;
  /** A ghost released on this beat: kept one more beat, invisible, while its slot CLOSES (R-COMBAT-GHOST-CLOSE-01). */
  ghostLeaving?: true;
  golden: boolean;
  /** Live summon-buff bonus (Kennelmaster) — climbs via `improve` events mid-fight. */
  summonBonus: number;
  /** Flowing Monk's flat grant bonus (triple combine) — static; feeds the live card text. */
  overflowBonus?: number;
  /** Crypt Drake: ally attacks seen this combat — drives the live "current buff / N to go" text. */
  attackSeen?: number;
  /** Ashen Heir: stats banked from dead Imps, waiting for the next one (live during the fight). */
  impBank?: { attack: number; health: number };
  /** Avenge units: this side's running FRIENDLY-death tally this combat (drives the "N/threshold" Avenge counter).
   *  Combat-only (set by `computeFrame`); undefined outside a fight → no shop counter. */
  avengeSeen?: number;
  /** Bloodbinder: total GLOBAL attack swings this combat (either side) — drives the Bleed's "N/every" counter. */
  bleedAttacks?: number;
  /** Tara: how many stat-grants have accumulated toward ascension this combat. */
  ascendProgress?: number;
  /** QUEST (minion keyword): the counter (seeded from the snapshot, then each `minionQuestProgress` event), the paid
   *  mark (`minionQuestComplete`) and the rolled type, for the live combat text. */
  minionQuestProgress?: number;
  minionQuestDone?: boolean;
  minionQuestTribe?: MinionSnapshot['minionQuestTribe'];
  minionQuestRolled?: MinionSnapshot['minionQuestRolled'];
  core?: MinionSnapshot['core'];
  /** QUEST: this body no longer tracks (it died this fight, or it arrived as a summoned copy). Its counter is kept
   *  for the card text, but the tally under the card is gone: only a counting body wears one. */
  minionQuestStopped?: true;
  /** Guel: spells cast while on the run board (seeded from the snapshot) — for the live combat text. */
  spellProgress?: number;
  /** Spells this unit's SIDE has cast so far THIS combat (stamped on every unit by `computeFrame` from the
   *  `spellcast` events). Vaultkeeper's spell umbrella reads `run.spellsCast + this` so its printed grant and
   *  "N spells to next step" tick AS the casts land (owner report 2026-09-18: "Vaultkeeper's text doesn't update
   *  in real time in combat") — the run's counter only takes the carry-back at settle. */
  spellsCastCombat?: number;
  /** Cinderchef: this unit's SIDE's Shop spells cast THIS TURN so far, from the latest `shopSpellTally` marker (the
   *  recruit-turn count plus the fight's Shop casts). Undefined until a Shop spell resolves in this fight. */
  shopSpellsLive?: number;
  /** Whaloo (Set 3): Whispers it has cast so far THIS fight (its "3 times per combat" cap, printed live). */
  whisperCastsUsed?: number;
  /** Immune Iggy (Set 3, 2026-10-15): this body's swings so far this fight, for its live immune countdown. */
  attacksMade?: number;
  /** Seed (Set 3, 2026-10-15): the granted Drake Pup Echo stacks it carries (from the snapshot), for the live text. */
  seedEchoes?: number;
  /** The triggers it carries beyond its print (the snapshot's `grantedTriggers`, by reference), for the medallion. */
  grantedTriggers?: MinionSnapshot['grantedTriggers'];
  /** Its grafted / copied summon Echoes (the snapshot's `grantedEchoSummons`, by reference), for the text (R-TEXT-GRANTED-ECHO-01). */
  grantedEchoSummons?: MinionSnapshot['grantedEchoSummons'];
  /** Hatcher (Set 3, 2026-10-15): its Whisper's tier progression, from the snapshot (display-only). */
  whisperTick?: number;
  /** Set 3 Whispers: this unit's SIDE's per-Whisper improvement as the fight has raised it so far (a combat Runebind),
   *  stamped on every unit of that side once one lands. Tolan / a Whisper print it live; absent = the run's value. */
  whisperImproveLive?: Readonly<Record<string, number>>;
  /** Death-count tallies (Season 1 Grim's kill tally, Spear Warden): this unit's SIDE's run-wide `cardBuffs` GAINS so
   *  far THIS fight, by key, folded off the `death` events (one per `noteCardDeath` in the sim). Stamped only on a body
   *  whose text reads a death tally (`readsDeathTally`); absent = nothing gained yet. Added to the frozen run value. */
  cardBuffsLive?: Readonly<Record<string, { attack: number; health: number }>>;
  /** Set 3 Spirits: the body's per-instance tally (Forest Colossus / Festival Keeper / Aspect live text). */
  spiritTally?: number;
  /** Pummel (Han Gover, Goldvein): total damage this body has dealt this fight (the seeded snapshot value, undefined for a once-per-combat meter, plus its landed hits). */
  damageDealt?: number;
  /** Runic Archivist's sales owed / Spell Warden's first-spell record — display-only, so the combat card prints
   *  the same live text the shop does (parity pass 2026-09-10). */
  soldProgress?: number;
  boardFirstSpellId?: string;
  /** Sergeant: accumulated HP bonus on the Deathrattle (grows each time Sergeant gains Attack). */
  hpGrantBonus?: number;
  /** Ritualist's End-of-Turn grant accrual, Trail Forager's sell bonus, and the cadence End-of-Turn counter
   *  (Frontdrake / Money Maker / Vineweaver) — all seeded from the snapshot purely so the live combat card text
   *  reads the same value the shop shows. (Without carrying these here they were silently dropped, so those cards
   *  reverted to their printed base in combat.) */
  eotBonus?: number;
  sellBonus?: number;
  eotTick?: number;
  /** Thundering Abomination (Engraved): permanent stat gains accrued mid-combat. */
  permaGain?: { attack: number; health: number };
  /** Per-source buff breakdown for the right-click inspect panel: the recruit-phase buffs this minion
   *  entered the fight with (carried in the snapshot), plus the combat `buff` events it gains as the log
   *  folds — merged by source name. Mirrors the shop inspect's breakdown. */
  buffs?: MinionBuff[];
  /** Combat-start stats — the values this unit *entered the fight* with (for tokens, its summon stats).
   *  This is the in-combat baseline for the green/red stat colouring: health below it reads red
   *  (damaged), attack below it reads red (debuffed), above reads green (buffed). It is NOT the printed
   *  card base used in the shop — a buffed 5/5 that drops to 5/3 in combat shows red, not green.
   *  Reset on Reborn (a returned minion is "fresh" at its new stats). */
  baseAttack: number;
  baseHealth: number;
  /** Choose One: the branch this instance became (`BoardCard.chosenOption`) — so the combat card prints only
   *  the option it took, matching the shop. Display-only; carried from the snapshot. */
  chosenOption?: number;
  /** Mage-Pup: the id of the spell it was taught — so the combat card names the spell it casts. Display-only. */
  taughtSpellId?: string;
  /** Sunmane Herald: the live escalating rally grant, so the combat card shows its current value. Display-only. */
  rallySpreadAtk?: number;
  /** Ancients × the Auctioneer (War): the body carries the granted "Rally: trigger this minion's Shout". Display-only. */
  grantedRallyShout?: boolean;
  /** Ancients × Lord of the Risen: the body's Rise wears a tinted look (War red, Death's regained blue). Display-only. */
  riseTint?: RiseTint;
  /** Cindy × Ancient of Bonds: one of a Linked pair, so the combat card prints "Linked" (R-ANCCINDY-06). Display-only. */
  linked?: true;
}

// Stable empty list for the hand-grant memo — a fresh [] each render would churn every downstream memo.
const EMPTY_GRANTS: string[] = [];
const EMPTY_HAND_BUFFS: Record<string, { attack: number; health: number }> = {};
const EMPTY_HAND_SUMMONED: ReadonlySet<string> = new Set();

const fromSnap = (s: MinionSnapshot): UnitFrame => ({
  uid: s.uid, cardId: s.cardId, name: s.name, tribe: s.tribe, ...(s.tribe2 ? { tribe2: s.tribe2 } : {}), attack: s.attack, health: s.health,
  keywords: [...s.keywords], divineShield: s.keywords.includes('DS'), alive: true,
  golden: s.golden ?? false, summonBonus: s.summonBonus ?? 0, overflowBonus: s.overflowBonus,
  hpGrantBonus: s.hpGrantBonus, // Sergeant: seed the live combat text from the run-board accrual (frame 1)
  ascendProgress: s.ascendProgress, // Tara: seed the ascend tracker from the run-board total, then count up
  ...(s.minionQuestProgress !== undefined ? { minionQuestProgress: s.minionQuestProgress } : {}), // QUEST (minion keyword)
  ...(s.minionQuestDone ? { minionQuestDone: true } : {}),
  ...(s.minionQuestTribe ? { minionQuestTribe: s.minionQuestTribe } : {}),
  ...(s.minionQuestRolled ? { minionQuestRolled: s.minionQuestRolled } : {}),
  ...(s.core ? { core: s.core } : {}), // NEXUS: the Core
  spellProgress: s.spellProgress, // Guel: seed his on-board spell tally for the live combat text
  spiritTally: s.spiritTally, // Set 3 Spirits: the carried tally, so Forest Colossus / Keeper / Aspect print live in combat
  damageDealt: s.damageDealt, // Pummel (Han Gover, Goldvein): the snapshot's seed (the run card's lifetime tally), then count each landed hit it deals on top
  soldProgress: s.soldProgress, // Runic Archivist (display-only)
  boardFirstSpellId: s.boardFirstSpellId, // Spell Warden (display-only)
  eotBonus: s.eotBonus, // Ritualist: seed the per-tick grant so the combat text isn't stuck at base
  sellBonus: s.sellBonus, // Trail Forager: seed the accrued sell value for the combat text
  eotTick: s.eotTick, // Frontdrake / Money Maker / Vineweaver: seed the cadence counter for the combat text
  baseAttack: s.attack, baseHealth: s.health, // the stats it entered the fight (or was summoned) with
  chosenOption: s.chosenOption, // Choose One: the combat card prints the branch it became
  taughtSpellId: s.taughtSpellId, // Mage-Pup: the combat card names the spell it was taught
  rallySpreadAtk: s.rallySpreadAtk, // Sunmane Herald: the combat card shows the live escalating rally grant
  grantedRallyShout: s.grantedRallyShout, // Auctioneer × War: the combat card prints the granted Rally
  seedEchoes: s.seedEchoes, // Seed (Set 3): the Drake Pup Echo stacks print in combat too
  grantedTriggers: s.grantedTriggers, // granted triggers beyond the print: the medallion shows them (R-MEDAL-GRANTED-01)
  grantedEchoSummons: s.grantedEchoSummons, // a Runic Beetle's grafted Echo prints in combat too (R-TEXT-GRANTED-ECHO-01)
  whisperTick: s.whisperTick, // Hatcher: its Whisper's tier prints in combat too
  riseTint: s.riseTint, // Risen × War: the Undying target's Rise is red from the first frame
  ...(s.linked ? { linked: true as const } : {}), // Cindy × Bonds: the combat card prints "Linked"
  // Clone the recruit-buff breakdown so the per-beat fold can merge in combat buffs without mutating the snapshot.
  buffs: s.buffs ? s.buffs.map((b) => ({ ...b })) : undefined,
});

/** Frack Attack (`friendlyAttacksPlayRubiesSelf`): a body whose `attackSeen` meter counts every FRIENDLY swing. Cached
 *  per cardId: `computeFrame` folds the whole log every beat, so the def scan runs once per card, not per attack. */
const friendlyAttackMeter = new Map<string, boolean>();
/** Charlie (`anyAttacksAttackNow`): a body whose `attackSeen` meter counts every OTHER swing on either side. Cached per cardId. */
const anyAttackMeter = new Map<string, boolean>();
export function countsAnyAttacks(cardId: string): boolean {
  let v = anyAttackMeter.get(cardId);
  if (v === undefined) {
    v = !!CARD_INDEX[cardId]?.effects.some((x) => x.do === 'anyAttacksAttackNow');
    anyAttackMeter.set(cardId, v);
  }
  return v;
}
export function countsFriendlyAttacks(cardId: string): boolean {
  let v = friendlyAttackMeter.get(cardId);
  if (v === undefined) {
    v = !!CARD_INDEX[cardId]?.effects.some((x) => x.do === 'friendlyAttacksPlayRubiesSelf');
    friendlyAttackMeter.set(cardId, v);
  }
  return v;
}

/** Merge one buff into a per-source breakdown (find-and-sum by source, else push) — the combat counterpart
 *  of sim's recruit `bumpBuff`, used to fold `buff` events into a unit's inspect breakdown. */
/** COPY-ON-WRITE: returns a NEW list (and a new row for the one it changed). A frame already handed to React shares
 *  the old list, so editing it in place would change a frame that is still on screen (see the frame fold's ONE RULE). */
function recordBuff(buffs: MinionBuff[] | undefined, source: string, attack: number, health: number): MinionBuff[] {
  const list = buffs ?? [];
  const at = list.findIndex((b) => b.source === source);
  if (at < 0) return [...list, { source, attack, health, count: 1 }];
  const e = list[at]!;
  const next = list.slice();
  next[at] = { ...e, attack: e.attack + attack, health: e.health + health, count: e.count + 1 };
  return next;
}

/**
 * The cardIds a combat has put in the player's hand as of `beatIdx` — every `toHand` through the beat that
 * is CURRENTLY ON SCREEN. The recruit hand stays the pre-combat hand until `resolveCombat`, so the combat
 * view appends these and the hand grows as the cards arrive.
 *
 * **`beatIdx` is the beat about to play; the one on screen is `beats[beatIdx - 1]`** (see the scheduler's
 * `shown`/`next` split, and `processedEnd` — the same index the live frame folds through). Everything here
 * hangs off that: the card must materialise on the beat whose effect granted it, in lockstep with that
 * unit's trigger-medallion pulse, which is derived from the same `beats[beatIdx - 1]` window.
 *
 * Slicing one beat further (`beats[beatIdx].end`) puts the card in hand a beat BEFORE its own pulse. With two
 * Avenge granters that desynchronises the whole read — the pulses and the coalesces stop pairing up, which is
 * exactly what the owner reported on 2026-07-27. Don't "fix" a late-looking grant by widening this window; if
 * a card seems to arrive only after combat, check first that the effect emits a `toHand` event at all (a
 * DEFERRED economy Battlecry did not, until `replayCombatBattlecry` began announcing named grants).
 */
export function grantsShownThrough(events: CombatEvent[], beats: Beat[], beatIdx: number, own: HandRange = WHOLE_LOG): string[] {
  const through = beatIdx === 0 ? 0 : (beats[beatIdx - 1]?.end ?? events.length);
  // YOUR hand only: since R-SYMMETRY-01 (2026-10-13) the foe's grants fly to ITS hand in the log too (side-tagged).
  // And in Duos YOUR board's only, not your teammate's (`own`, R-DUOS-HAND-OWN-01).
  const out: string[] = [];
  for (const { i, e } of eventsOfType(events, 'toHand')) { // the fight's `toHand` events only, in log order
    if (i >= through) break;
    if (e.side === 'player' && inHandRange(i, own)) out.push(e.cardId);
  }
  return out;
}

/**
 * R-HAND-02 (owner 2026-09-09): the hand-card buffs the replay has REACHED, summed per hand uid — the same
 * beat-cursor read `grantsShownThrough` makes, so a hand card grows on the beat its `handBuff` event plays,
 * not when the fight settles. The hand row adds these deltas onto the run hand's stats until settle lands
 * the permanent buff (at which point the replay resets and this is empty again — no double count).
 */
export function handBuffsShownThrough(events: CombatEvent[], beats: Beat[], beatIdx: number, own: HandRange = WHOLE_LOG): Record<string, { attack: number; health: number }> {
  const through = beatIdx === 0 ? 0 : (beats[beatIdx - 1]?.end ?? events.length);
  const out: Record<string, { attack: number; health: number }> = {};
  for (const { i, e } of eventsOfType(events, 'handBuff')) {
    if (i >= through) break;
    if (e.side !== 'player' || !inHandRange(i, own)) continue;
    const cur = out[e.uid] ?? { attack: 0, health: 0 };
    out[e.uid] = { attack: cur.attack + e.attack, health: cur.health + e.health };
  }
  return out;
}

/**
 * The player-side hand cards a beat's `handBuff` events land on, in event order, one entry PER EVENT — the
 * cue's fan-out for the combat surface (the shop's is `diffHandBuffs` in `handBuffFx.ts`). Only `start`/`end`
 * are read off the beat.
 */
export function handBuffUidsIn(beat: { start: number; end: number }, events: readonly CombatEvent[], own: HandRange = WHOLE_LOG): string[] {
  const out: string[] = [];
  for (let i = beat.start; i < beat.end; i++) {
    const e = events[i];
    if (e?.type === 'handBuff' && e.side === 'player' && inHandRange(i, own)) out.push(e.uid);
  }
  return out;
}

/** Hand uids a COPY has been summoned from so far (set 3 Spirits' hand-summon), through the beat cursor — the hand
 *  card greys on that beat and stays grey for the fight; the card itself is untouched (owner design 2026-09-09).
 *  `side` defaults to YOUR hand; the foe's face-down hand greys off the `'enemy'` call (R-OPP-HAND-01). */
export function handSummonedShownThrough(events: CombatEvent[], beats: Beat[], beatIdx: number, withheld?: (boardUid: string) => boolean, side: Side = 'player'): ReadonlySet<string> {
  const through = beatIdx === 0 ? 0 : (beats[beatIdx - 1]?.end ?? events.length);
  const out = new Set<string>();
  for (const { i, e } of eventsOfType(events, 'summon')) {
    if (i >= through) break;
    if (e.side !== side || !e.fromHandUid || withheld?.(e.minion.uid)) continue;
    // A card with summons left this fight (Griff's Nest: `fromHandLeft`) is not spent yet: it greys on its LAST one.
    if (e.fromHandLeft && e.fromHandLeft > 0) out.delete(e.fromHandUid); else out.add(e.fromHandUid);
  }
  return out;
}

/** The foe's recorded starting hand minions (the served board's snapshot), for matching its hand-summons to a
 *  face-down card. Empty outside a lobby, for a bot / authored seat, or an older recording. */
function foeHandMinions(): readonly HandCardLike[] {
  const run = useGame.getState().run;
  // A Scene Builder rig's AUTHORED board for this wave wins over the paired seat's, as it does for the fight itself.
  if (run.sandboxFoeWave === run.wave) return run.servedBoards?.[run.wave]?.handMinions ?? [];
  const foe = run.lobby ? playerOpponent(run.lobby) : null;
  return foe?.board.snapshot?.handMinions ?? [];
}

/**
 * THE FRAME FOLD (R-PERF-COMBAT-FOLD-01, perf 2026-11-18): the event log folded into the live board, as a state that
 * can be CONTINUED. `computeFrame` used to rebuild every body from the starting snapshot and replay events
 * `0..upto` on every beat: a fight cost O(events x beats), and every beat threw the whole board away and built it
 * again. The fold now has three parts:
 *
 *   newFrameFold(initial)                 the starting boards and empty tallies
 *   stepFrameFold(f, e, i, names)         ONE event applied to the state (everything the old loop body did)
 *   frameOf(f, events, upto, beatStart)   the frame to draw: fresh copies of the bodies on screen, stamped with the
 *                                         live tallies. Reads the state, never writes it.
 *
 * `computeFrame` is the three run from scratch (the reference, and what a backward seek falls back to).
 * `makeFrameFolder()` keeps one fold alive and steps it forward from where it stopped.
 *
 * THE ONE RULE for anyone editing `stepFrameFold`: the state's bodies are handed out as SHALLOW copies, so a nested
 * array or object on a body (`keywords`, `buffs`, `permaGain`, `impBank`) is REPLACED, never edited in place. An
 * in-place `push` would also change the frame React is still holding from the previous beat, and the unit would not
 * re-render. `frameFold.test.ts` holds both halves: the continued fold equals the from-scratch fold at every beat, and
 * no frame already handed out ever changes.
 */
interface FrameFold {
  /** The log being folded (set by the folder): per-fight lookups such as `riseLeftTokens` read it. */
  log?: CombatEvent[];
  player: UnitFrame[];
  enemy: UnitFrame[];
  // ASHEN HEIR banks a dying Imp's MAX Health, not the 0 it has left after the killing blow — so the replay
  // has to know each body's max. `UnitFrame` doesn't carry one, and adding it would widen a hot per-beat
  // structure for one card, so it is tracked here instead: seeded from the starting/summoned body and grown
  // by every Health buff, which is exactly how the sim's `maxHealth` moves.
  maxHp: Map<string, number>;
  // Per-uid Avenge floors, stamped on Rise AND on every mid-combat summon — a risen body's counter restarts at 0
  // and a summoned body counts from its own arrival (mirrors the sim's `avengeBaseline`; subtracted where
  // `avengeSeen` is stamped in `frameOf`).
  avengeBase: Map<string, number>;
  /** uid -> the index of its EARLIEST death since it last returned (absent = standing, or risen again). */
  deathAt: Map<string, number>;
  /** uids with a rise-flagged death since their last `reborn` (a body that may be on its way back). */
  risePending: Set<string>;
  // Running tallies for the live Avenge / Bleed step counters: FRIENDLY deaths per side (a Rise death counts too,
  // owner 2026-07-27 — matches the sim's Avenge gate) and total GLOBAL attack swings (Bloodbinder's Bleed fires
  // every N, either side).
  deaths: Record<'player' | 'enemy', number>;
  attackCount: number;
  // Spells cast per side THIS combat (Vaultkeeper's live umbrella). Counted here rather than read off the event's
  // `count`, which the sim seeds with the player's run-lifetime total (and 0 for the enemy) — the run already
  // supplies that half, so the frame carries only the in-fight delta.
  spellCasts: Record<'player' | 'enemy', number>;
  // Cinderchef: each side's live "Shop spells cast this turn" (the sim's own running total, last marker wins).
  shopTally: Record<'player' | 'enemy', number | undefined>;
  // Set 3 Whispers: each side's live per-Whisper improvement (the `sc.whisperImprove` totals) and each caster's Whisper
  // cast count (Whaloo's cap), folded from the combat Whisper casts so far.
  whisperImp: Record<'player' | 'enemy', Record<string, number> | undefined>;
  whisperCasts: Map<string, number>;
  /** Each side's run-wide `cardBuffs` gains this fight from the `cardDeathScaler` death counts (see `cardBuffsLive`). */
  deathTally: Record<'player' | 'enemy', Record<string, { attack: number; health: number }> | undefined>;
  attacksBy: Map<string, number>; // Immune Iggy: each body's swings so far (its immune countdown)
  whisperTriggerSeen: Set<string>;
  /** uid → how far below 0 its last hit took it (see the `dmg` branch). */
  overkill: Map<string, number>;
}

/** The `cardBuffs` step a dying body of `cardId` grants its side (its `cardDeathScaler` marker, the sim's
 *  `noteCardDeath` rule: key = the marker's `cardId` or its own, step defaults to +1/+1), or null. Cached per card. */
const deathTallyStepCache = new Map<string, { key: string; attack: number; health: number } | null>();
function deathTallyStep(cardId: string): { key: string; attack: number; health: number } | null {
  if (deathTallyStepCache.has(cardId)) return deathTallyStepCache.get(cardId)!;
  const eff = CARD_INDEX[cardId]?.effects.find((x) => x.on === 'passive' && x.do === 'cardDeathScaler');
  const p = eff?.params ?? {};
  const attack = typeof p.attack === 'number' ? p.attack : 1;
  const health = typeof p.health === 'number' ? p.health : 1;
  const step = eff && (attack !== 0 || health !== 0)
    ? { key: typeof p.cardId === 'string' && p.cardId ? p.cardId : cardId, attack, health }
    : null;
  deathTallyStepCache.set(cardId, step);
  return step;
}
/** Does `cardId`'s text read a death-count tally (a `cardDeathScaler` marker, or an Echo whose grant reads `killTally`)? */
const readsDeathTallyCache = new Map<string, boolean>();
export function readsDeathTally(cardId: string): boolean {
  let r = readsDeathTallyCache.get(cardId);
  if (r === undefined) {
    r = !!CARD_INDEX[cardId]?.effects.some((x) => (x.on === 'passive' && x.do === 'cardDeathScaler') || typeof (x.params as { killTally?: unknown } | undefined)?.killTally === 'string');
    readsDeathTallyCache.set(cardId, r);
  }
  return r;
}

/** `base` with this fight's death-count gains (`UnitFrame.cardBuffsLive`) added per key. `base` itself when none. */
export function withDeathTally(
  base: Readonly<Record<string, { attack: number; health: number }>> | undefined,
  live: Readonly<Record<string, { attack: number; health: number }>> | undefined,
): Record<string, { attack: number; health: number }> | undefined {
  if (!live) return base as Record<string, { attack: number; health: number }> | undefined;
  const out: Record<string, { attack: number; health: number }> = { ...(base ?? {}) };
  for (const [k, g] of Object.entries(live)) out[k] = { attack: (out[k]?.attack ?? 0) + g.attack, health: (out[k]?.health ?? 0) + g.health };
  return out;
}

function newFrameFold(initial: { player: MinionSnapshot[]; enemy: MinionSnapshot[] }): FrameFold {
  const player = initial.player.map(fromSnap);
  const enemy = initial.enemy.map(fromSnap);
  const maxHp = new Map<string, number>();
  for (const u of [...player, ...enemy]) maxHp.set(u.uid, u.health);
  return {
    player, enemy, maxHp, avengeBase: new Map(), deathAt: new Map(), risePending: new Set(),
    deaths: { player: 0, enemy: 0 }, attackCount: 0, spellCasts: { player: 0, enemy: 0 },
    shopTally: { player: undefined, enemy: undefined }, whisperImp: { player: undefined, enemy: undefined },
    whisperCasts: new Map(), deathTally: { player: undefined, enemy: undefined }, attacksBy: new Map(), whisperTriggerSeen: new Set(), overkill: new Map(),
  };
}

/** Apply event `i` of the log to the fold. See THE ONE RULE above: replace a body's nested values, never edit them. */
function stepFrameFold(f: FrameFold, e: CombatEvent, i: number, names: Map<string, string>): void {
  const { player, enemy, maxHp, avengeBase, deathAt, risePending, deaths, spellCasts, shopTally, whisperImp, whisperCasts, attacksBy, whisperTriggerSeen, overkill, deathTally } = f;
  const find = (uid: string) => player.find((u) => u.uid === uid) ?? enemy.find((u) => u.uid === uid);
  // A RISING body (see `frameOf`): a rise-flagged death since its last return. Any `reborn` clears it.
  if (e.type === 'death' && e.rise) risePending.add(e.target);
  else if (e.type === 'reborn') risePending.delete(e.target);
  if (e.type === 'attack') {
    f.attackCount++; attacksBy.set(e.attacker, (attacksBy.get(e.attacker) ?? 0) + 1);
    // FRACK ATTACK's meter (owner report 2026-10-22: "frack attack's counter isnt working in combat"). The sim ticks
    // `attackSeen` on every living Frack on the attacker's side per swing (`friendlyAttacksPlayRubiesSelf`, the onAttack
    // bus fires once per `attack` event, Flurry swings included), but nothing crossed the event boundary, so the
    // combat counter sat on the snapshot's value all fight. Mirror the same rule off the log: the N/3 under the card
    // ticks on the swing's beat, and the Ruby repeat lands on its own `ownBeat` right after.
    const arr = player.some((u) => u.uid === e.attacker) ? player : enemy.some((u) => u.uid === e.attacker) ? enemy : null;
    if (arr) for (const u of arr) if (u.alive && u.health > 0 && countsFriendlyAttacks(u.cardId)) u.attackSeen = (u.attackSeen ?? 0) + 1;
    // CHARLIE's meter (Season 1, `anyAttacksAttackNow`): every swing by ANOTHER minion, on EITHER side.
    for (const u of player) if (u.uid !== e.attacker && u.alive && u.health > 0 && countsAnyAttacks(u.cardId)) u.attackSeen = (u.attackSeen ?? 0) + 1;
    for (const u of enemy) if (u.uid !== e.attacker && u.alive && u.health > 0 && countsAnyAttacks(u.cardId)) u.attackSeen = (u.attackSeen ?? 0) + 1;
  }
  if (e.type === 'spellcast') spellCasts[e.side]++;
  if (e.type === 'shopSpellTally') shopTally[e.side] = e.count;
  if (e.type === 'sc' && e.spellId && e.target && CARD_INDEX[e.spellId]?.whisper) {
    // One TRIGGER per (caster, step): a Queen Morro repeat is the same trigger cast again (same step), so Whaloo's
    // "3 times per combat" counts its triggers, never the extra casts.
    const key = `${e.source}@${(e as { step?: number }).step ?? i}`;
    if (!whisperTriggerSeen.has(key)) { whisperTriggerSeen.add(key); whisperCasts.set(e.source, (whisperCasts.get(e.source) ?? 0) + 1); }
    if (e.whisperImprove !== undefined && e.side) whisperImp[e.side] = { ...(whisperImp[e.side] ?? {}), [e.spellId]: e.whisperImprove };
  }
  if (e.type === 'dmg') {
    const u = find(e.target);
    if (u) {
      // OVERKILL DEBT (R-DEMON-DMG-DEATH-01): `remainingHp` is floored at 0, but a body a pass takes BELOW 0 is not
      // dead yet: the pass's Demon-damage reactions (Rad Rachel) buff it before its death check, and the sim adds
      // that Health to the true (negative) value. Remember how far under 0 it went, so those buffs pay the debt
      // first and the badge reads the engine's number (3 - 4 + 5 = 4, not 0 + 5).
      const under = e.remainingHp <= 0 ? Math.max(0, e.amount - Math.max(0, u.health)) : 0;
      if (under > 0) overkill.set(u.uid, under); else overkill.delete(u.uid);
      u.health = e.remainingHp;
    }
    // The PUMMEL meters (Han Gover, Goldvein — core's `DAMAGE_METER_MARKERS`): a meter is the sum of every
    // landed hit its body dealt — the `dmg` events stamped with it as `source`, the same amounts the sim's
    // `noteDamageDealt` added — on top of the seeded value (the run card's lifetime tally, so the badge picks
    // up where the shop left it and `damageMeterReading` prints `total mod X`). Keyed off the card's MARKER, not an id: the
    // id gate (`dw3_hangover` only) is why Goldvein's badge never moved in combat (owner report 2026-09-19).
    // This fold runs to the END of the beat being cued, so the badge ticks on the beat the damage lands —
    // the same moment the damage number pops — including the blow that ends the fight (the `done` frame
    // folds the whole log, so the last increment stays on the badge through the end-of-combat sequence).
    if (e.source) {
      const src = find(e.source);
      if (src && damageMeterOf(CARD_INDEX[src.cardId])) src.damageDealt = (src.damageDealt ?? 0) + e.amount;
    }
  } else if (e.type === 'heal') {
    // ROSSLER's Handsome: the body is restored to its max Health (absolute, like a `dmg`'s `remainingHp`). Any overkill
    // debt is spent (the body is whole again); its max-Health track is untouched.
    for (const h of e.heals) {
      const u = find(h.target);
      if (u) { u.health = h.health; overkill.delete(u.uid); }
    }
  } else if (e.type === 'sc' && e.setHealth !== undefined) {
    // A cast that SETS a body's Health (Weaken -> 1): absolute, like a `dmg`'s `remainingHp`. Without this fold
    // the card kept its full Health on screen until the next hit (owner report 2026-10-13).
    const u = find(e.source);
    if (u) { u.health = e.setHealth; maxHp.set(u.uid, e.setHealth); }
  } else if (e.type === 'shield') {
    const u = find(e.target);
    if (u) { u.divineShield = false; u.keywords = u.keywords.filter((k) => k !== 'DS' && k !== 'RW'); }
  } else if (e.type === 'wardDowngrade') {
    // A Resilient Ward took its first hit: it drops to a plain Ward (the card's orange layer cracks away).
    const u = find(e.target);
    if (u) u.keywords = u.keywords.filter((k) => k !== 'RW');
  } else if (e.type === 'shieldUp') {
    const u = find(e.target);
    if (u) { u.divineShield = true; if (!u.keywords.includes('DS')) u.keywords = [...u.keywords, 'DS']; }
  } else if (e.type === 'poison') {
    const u = find(e.target);
    if (u) u.health = 0;
  } else if (e.type === 'reborn') {
    // Returns at base stats: overwrite attack/health/keywords/shield (not a delta) so the buffed
    // body sheds its combat buffs + granted keywords and the blue Reborn aura drops (no more 'R').
    const u = find(e.target);
    if (u) {
      u.health = e.hp;
      u.attack = e.attack;
      // The returned body is a fresh one: the overkill debt of the blow that killed it is spent (the sim set its
      // Health outright), and its max-Health track restarts. A stale debt swallowed the first Health buffs the
      // risen body took, so they never showed (owner report 2026-10-14, R-REALTIME-STATS-01).
      overkill.delete(u.uid);
      maxHp.set(u.uid, e.hp);
      u.keywords = [...e.keywords];
      u.riseTint = undefined; // the tinted Rise is spent by this return (a regained one re-tints on its `keyword` beat)
      u.divineShield = e.keywords.includes('DS');
      // A risen body's Avenge restarts (owner ruling 2026-08-08) — the sim stamps its baseline AFTER its
      // own rise-death was tallied, and the reborn event lands after that death here too, so the current
      // side tally IS the baseline. The counter below subtracts it, mirroring `avengeCountFor`.
      avengeBase.set(u.uid, player.includes(u) ? deaths.player : deaths.enemy);
      u.baseAttack = e.attack; // a returned minion is "fresh" — its stats become the new baseline
      u.baseHealth = e.hp;
      u.buffs = undefined; // back at base stats — the old buff breakdown no longer applies
      // A returned body (Rise AND Rebirth) starts its per-combat caps fresh (owner 2026-10-21, R-RETURN-RESET-01): the
      // live "N left this combat" counters (Whaloo's casts, Immune Iggy / Bounty Bot's immune swings) restart.
      whisperCasts.delete(u.uid);
      attacksBy.delete(u.uid);
      // Frack Attack's 3-attack meter starts over on a return too (`resetPerCombatLimits`, R-KOBOLD-1022-02). Crypt
      // Drake's `attackSeen` is a cadence, not a limit, and keeps running in the sim, so it keeps running here.
      if (countsFriendlyAttacks(u.cardId)) u.attackSeen = undefined;
      // A RISE returns the fresh printed copy (R-RISE-01): mirror the sim's per-instance reset so the combat card
      // text prints the risen body's reset value, not the original's stacks. Combat only: the Shop card keeps
      // the original's stacks (R-RISE-06). A Rebirth is the full body and keeps them.
      if (!e.rebirth) {
        u.summonBonus = 0;
        u.hpGrantBonus = undefined;
        u.eotBonus = undefined;
        u.sellBonus = undefined;
        u.overflowBonus = undefined;
      }
      u.alive = true; // a Rise dies FIRST (a `rise` death precedes this) → bring the body back to life…
      deathAt.delete(e.target); // …and un-remove it if that death landed in an earlier beat
      // Re-slot to the RIGHT of `after` — the token its Deathrattle summoned into its old slot — so the
      // risen body returns to that token's right (mirrors the sim's board move). No `after` → it stays put.
      if (e.after) {
        const arr = player.includes(u) ? player : enemy;
        const from = arr.indexOf(u);
        if (from >= 0) {
          arr.splice(from, 1);
          const anchor = arr.findIndex((x) => x.uid === e.after);
          arr.splice(anchor >= 0 ? anchor + 1 : arr.length, 0, u);
        }
      }
    }
  } else if (e.type === 'reveal') {
    const u = find(e.target);
    if (u) u.keywords = u.keywords.filter((k) => k !== 'ST'); // Stealth lost on attack
  } else if (e.type === 'keyword') {
    // A combat effect granted a keyword (Mumi → Rise, a Ryme-replayed keyword battlecry) — the
    // pill appears on the card from this beat on. DS also raises the shield flag (bubble).
    const u = find(e.target);
    if (u && !u.keywords.includes(e.keyword)) {
      u.keywords = [...u.keywords, e.keyword];
      if (e.keyword === 'DS') u.divineShield = true;
    }
    if (u && e.keyword === 'R' && e.tint) u.riseTint = e.tint; // Risen × Death: the regained Rise is blue
  } else if (e.type === 'keywordLost') {
    // A combat effect STRIPPED a keyword (Tauntbreaker → Taunt/Rise off the enemy it hit) — drop the pill.
    const u = find(e.target);
    if (u) u.keywords = u.keywords.filter((k) => k !== e.keyword);
  } else if (e.type === 'venomLost') {
    const u = find(e.target);
    if (u) u.keywords = u.keywords.filter((k) => k !== 'V'); // Venomous spent on its first proc
  } else if (e.type === 'death') {
    const u = find(e.target);
    if (u) { u.alive = false; u.health = 0; if (u.minionQuestProgress !== undefined) u.minionQuestStopped = true; } // QUEST: death stops the tally for the fight
    // ASHEN HEIR's bank, re-derived from the log exactly the way Crypt Drake's `attackSeen` is. The sim banks
    // a dying friendly Imp's stats onto each friendly Heir, and empties the bank when an Imp arrives — both
    // halves are mirrored here (the summon half below) so the Heir's printed text can show what the NEXT Imp
    // would actually inherit. Nothing new crosses the event boundary; the replay just applies the same rule.
    if (u && CARD_INDEX[u.cardId]?.imp) {
      // `u.health` is already 0 by now, so the banked Health comes from the max-Health track — the Heir
      // passes on what the Imp WAS, which is the `maxHealth` the sim read.
      const arr = e.side === 'player' ? player : enemy;
      const banked = { attack: Math.max(0, u.attack), health: Math.max(0, maxHp.get(e.target) ?? 0) };
      // Only a death with NO living Imp left to receive it reaches the bank — otherwise the stats went
      // straight to that Imp as a normal buff event, which the replay already applies. Mirrors the sim's
      // rule exactly; a mirror that banked unconditionally would show a bank the fight doesn't have.
      const anyImpAlive = arr.some((m) => m !== u && m.alive && CARD_INDEX[m.cardId]?.imp);
      if (!anyImpAlive && (banked.attack > 0 || banked.health > 0)) {
        for (const h of arr) if (h.cardId === 'ashen_heir' && h.alive) {
          h.impBank = { attack: (h.impBank?.attack ?? 0) + banked.attack,
            health: (h.impBank?.health ?? 0) + banked.health };
        }
      }
    }
    // A RISE death counts (owner ruling 2026-07-27, and `killOrReborn` in the sim calls `emitAvenge` for it).
    // This skipped `e.rise`, so the DISPLAYED Avenge counter disagreed with the tally that actually fires the
    // effect — a Kennelmaster/Solaris behind a Rise minion looked stuck while its Avenge really was advancing
    // (owner report 2026-07-29). The replay must mirror the sim, not hold its own older rule.
    if (e.side === 'player' || e.side === 'enemy') deaths[e.side] += 1; // friendly-death tally → Avenge counter
    // DEATH-COUNT TALLIES (Season 1 Grim's kill tally, Spear Warden; R-TEXT-DEATH-TALLY-COMBAT-01): the sim's
    // `noteCardDeath` runs at exactly the sites that log a `death` (real, Rise and Rebirth deaths), and grants the dying
    // card's `cardDeathScaler` step to the side's run-wide `cardBuffs`. That gain only reached the run at settle, so a
    // Grim printed its pre-fight kill count all fight (owner report 2026-12-21). Fold the same step here, so the text
    // moves on the death's beat. A new map each time (THE ONE RULE: a frame already handed out never changes).
    if (e.side === 'player' || e.side === 'enemy') {
      const dying = find(e.target);
      const step = dying ? deathTallyStep(dying.cardId) : null;
      if (step) {
        const prev = deathTally[e.side]?.[step.key];
        deathTally[e.side] = { ...(deathTally[e.side] ?? {}), [step.key]: { attack: (prev?.attack ?? 0) + step.attack, health: (prev?.health ?? 0) + step.health } };
      }
    }
    // The EARLIEST death since the body's last return: `frameOf` reads it as gone once that death is before the beat
    // on screen (a death IN the current beat is kept one beat, so the killing blow reads).
    if (!deathAt.has(e.target)) deathAt.set(e.target, i);
  } else if (e.type === 'buff') {
    const u = find(e.target);
    // A buff the replay slid past an event that already CARRIES its stats (a later hit's absolute `remainingHp`, its
    // own body's `summon` snapshot) folds only the share that event does not hold (`prefoldedShareOf`, R-REALTIME-STATS-01).
    const pre = prefoldedShareOf(e);
    if (u && pre !== 'all') {
      u.attack += e.attack;
      const gainHp = pre === 'health' ? 0 : e.health;
      const debt = gainHp > 0 ? overkill.get(u.uid) ?? 0 : 0;
      if (debt > 0) {
        const paid = Math.min(debt, gainHp);
        if (debt - paid > 0) overkill.set(u.uid, debt - paid); else overkill.delete(u.uid);
        u.health += gainHp - paid;
      } else u.health += gainHp;
      // The held gain was already on the body when the later hit landed, so that hit's overkill debt was measured against
      // a Health that was short by it. Take it off the debt, or the next gains pay for damage that never happened.
      if (pre === 'health' && e.health > 0) {
        const over = (overkill.get(u.uid) ?? 0) - e.health;
        if (over > 0) overkill.set(u.uid, over); else overkill.delete(u.uid);
      }
      if (e.health > 0) maxHp.set(u.uid, (maxHp.get(u.uid) ?? u.health) + e.health); // Ashen Heir's max-Health track
      // Itemize the buff under its source for the inspect panel (combat buffs merge alongside recruit ones).
      if (e.attack !== 0 || e.health !== 0) {
        // A source is EITHER a minion uid (resolved through `names`) or an authored label a rune passed in
        // ("Rune of Savagery"). Collapsing the second kind to 'Combat' hid which rune granted what — every
        // rune buff read as anonymous in the inspect panel. Combat uids are `m<n>` / `e<n>`, so anything
        // that doesn't match that shape is a label and is kept verbatim.
        const isUid = /^[me]\d+$/.test(e.source ?? '');
        // A combat WHISPER cast (Whaloo's Runebind, a Whisp echo) is its own named row, "Runebind" (owner 2026-10-14:
        // Runebind is a tracked buff, and "doesnt need to say 'this combat'"), not the caster's name.
        u.buffs = recordBuff(u.buffs, whisperCombatBuffLabel(e.spellId) ?? names.get(e.source) ?? (!isUid && e.source ? e.source : 'Combat'), e.attack, e.health);
      }
      // Tara: tally stat-grants on minions with ascendAt toward their ascend threshold.
      if ((e.attack !== 0 || e.health !== 0) && CARD_INDEX[u.cardId]?.ascendAt) {
        u.ascendProgress = (u.ascendProgress ?? 0) + 1;
      }
      // Thundering Abomination (EG): accumulate permanent stat gains for live card text.
      if (u.keywords.includes('EG') && (e.attack !== 0 || e.health !== 0)) {
        u.permaGain = {
          attack: (u.permaGain?.attack ?? 0) + e.attack,
          health: (u.permaGain?.health ?? 0) + e.health,
        };
      }
    }
    // Crypt Drake: detect its self-buff (source === target, attack > 0) to count ally-attack triggers.
    // Its onAllyAttackBuffAll buffs all friends including itself — this event is uniquely self-sourced.
    if (e.source === e.target && e.attack > 0) {
      const src = find(e.source);
      if (src?.cardId === 'cryptdrake') src.attackSeen = (src.attackSeen ?? 0) + 1;
    }
  } else if (e.type === 'hpGrant') {
    const u = find(e.target);
    if (u) u.hpGrantBonus = e.amount; // Sergeant: absolute cumulative HP-grant bonus → live card text
  } else if (e.type === 'spellProgress') {
    const u = find(e.target);
    if (u) u.spellProgress = e.amount; // Archmagus Guel: on-board spell tally after a combat cast → live countdown
  } else if (e.type === 'minionQuestProgress') {
    const u = find(e.target);
    if (u) u.minionQuestProgress = e.progress; // QUEST (minion keyword): the absolute counter → live card text
  } else if (e.type === 'minionQuestComplete') {
    const u = find(e.target);
    if (u) u.minionQuestDone = true; // QUEST: it paid (an `evolve` then swaps the card on the `ascend` that follows)
  } else if (e.type === 'improve') {
    const u = find(e.target);
    if (u) u.summonBonus += e.amount; // Kennelmaster's aura climbs mid-fight → live card text
  } else if (e.type === 'tagIn') {
    // VERSUS DUOS (R-DUOS-TAGTEAM-01): the teammate's board steps in. The side's row becomes its bodies (the fallen
    // board's dead are gone), and its Avenge tally restarts with it, as the sim's does (its own fight starts now).
    const arr = e.side === 'player' ? player : enemy;
    arr.length = 0;
    for (const m of e.minions) { arr.push(fromSnap(m)); maxHp.set(m.uid, m.health); avengeBase.set(m.uid, 0); }
    deaths[e.side] = 0;
    spellCasts[e.side] = 0;
    shopTally[e.side] = undefined; // the teammate's own count takes over (its snapshot value)
  } else if (e.type === 'flyIn') {
    // DUOS (R-DUOS-FLYIN-01): the fight is won and the unfought teammate board flies into the empty slots, after the
    // survivors, left to right. They trigger nothing; they stand there so the damage formation counts them.
    const arr = e.side === 'player' ? player : enemy;
    for (const m of e.minions) { arr.push(fromSnap(m)); maxHp.set(m.uid, m.health); avengeBase.set(m.uid, deaths[e.side]); }
  } else if (e.type === 'summon') {
    const arr = e.side === 'player' ? player : enemy;
    const arrived = fromSnap(e.minion);
    if (arrived.minionQuestProgress !== undefined) arrived.minionQuestStopped = true; // QUEST: a summoned copy does not track
    // A token a dead RISE body summons goes to its LEFT: the body returns to the token's right (the `reborn` re-slot
    // below), so placing the token there now means the held slot and the return never swap places (combat
    // smoothness 2026-12-01: two minions visibly swapped in one frame).
    const lefts = e.source && risePending.has(e.source) ? riseLeftTokens(f.log ?? []) : null;
    let riser = lefts?.has(e.minion.uid) ? arr.findIndex((x) => x.uid === e.source) : -1;
    // newest leftmost, as the sim stacks them: in front of the tokens already placed on the body's left
    while (riser > 0 && lefts!.has(arr[riser - 1]!.uid)) riser--;
    arr.splice(riser >= 0 ? riser : Math.min(e.index, arr.length), 0, arrived);
    maxHp.set(e.minion.uid, e.minion.health);
    // A SUMMONED body's Avenge counts from its own arrival (rule R-AVWIN-01 "Late entry starts at zero"): the
    // sim stamps `avengeBaseline = deaths[side]` in `placeSummon`, AFTER the death that summoned it was
    // tallied, and the log carries that death before this summon, so the current side tally IS the baseline.
    // Only the Rise branch stamped it before, so a Dunkey that Bullseye's Echo summoned after two friendly
    // deaths landed reading 2/4 while the sim's own window for it read 0/4 (owner report 2026-09-21).
    avengeBase.set(e.minion.uid, deaths[e.side]);
    // Ashen Heir, the paying half: an arriving Imp inherits the bank, so the bank empties (see the death branch).
    if (CARD_INDEX[e.minion.cardId]?.imp) {
      for (const h of arr) if (h.cardId === 'ashen_heir' && h.alive) h.impBank = undefined;
    }
  } else if (e.type === 'ascend') {
    // A mid-combat transform (Tara → Taragosa, Spirit Pup → Spirit Worgen): adopt the new form's identity so
    // the card's art / name / tribe / rule text / new-form keyword pills update live, exactly as the sim does
    // in `ascendMinion` (the stat buffs keep landing on the same uid via `buff` events). Without this the card
    // kept its pre-ascension face for the rest of the replay.
    const u = find(e.target);
    const def = CARD_INDEX[e.into];
    // ANCIENT OF TIME: an in-fight GILD rides this event (`gild`, same card) — the body turns golden for the
    // fight; its doubled stats land as the `buff` that follows.
    if (u && e.gild) u.golden = true;
    if (u && def) {
      u.cardId = e.into;
      u.name = def.name;
      u.tribe = def.tribe;
      for (const k of def.keywords) if (!u.keywords.includes(k)) u.keywords = [...u.keywords, k];
      if (def.keywords.includes('DS')) u.divineShield = true;
    }
  }
}

/**
 * A DEATH THAT ENDS IN A SUMMON NEVER CLOSES ITS SLOT (owner ruling 2026-12-01, R-COMBAT-SLOT-HOLD-01: "there should
 * never be a closing animation on an event that ultimately results in summoning a minion except for cleave"). Mike's
 * report was the shape: the Echo minion dies, the warband holds the opening, closes it just before the summon, then
 * the summon snaps it back open.
 *
 * Every death whose body does not come back (a Rise that finds the board full counts) and later SOURCES a summon (a
 * Deathrattle / Echo summon names the dying body as `source`, and lands beside it) maps to that first summon. The body's slot is then held — its death fades in place
 * (`holdslot`), its invisible ghost keeps the width — until that summon lands and takes the slot over in place
 * (`summoned inslot`). Later summons from the same death genuinely add bodies and open their own slots. Built once
 * per fight log.
 */
/** How long (ms at 1x) a dying body's SLOT keeps closing, mirroring styles.css: the collapse's delay + its length.
 *  0 = its slot does not close (a Rise fade, a held slot): nothing to wait for. R-COMBAT-ANIM-LIFETIME-01. */
export function dyingCollapseMs(cls: string): number {
  const c = cls.split(' ');
  if (c.includes('rising') || c.includes('holdslot') || c.includes('holdecho')) return 0;
  if (c.includes('dr')) return (c.includes('returning') ? 720 : 380) + 320;
  if (c.includes('returning')) return 480 + 320;
  return 140 + 320; // --death-hold + --death-dur
}
/** The entrance token an anim class carries (kept through later beats until it has played), or null. */
export function entranceToken(cls: string): string | null {
  const c = cls.split(' ');
  if (c.includes('summoned')) return c.includes('inslot') ? 'summoned inslot' : 'summoned';
  if (c.includes('reborn')) return cls.slice(cls.indexOf('reborn'));
  return null;
}
/** The classes that leave a body exactly where it stands on their first frame, and alive: a lunging one may trade
 *  `attacking` for one of these in a single render (see `lungeUid`). Anything else (a death, an arrival) is not here. */
const STANDING_ANIMS: ReadonlySet<string> = new Set(['attacking', 'aimed', 'struck', 'stripped', 'shatter', 'shieldgain', 'poisoned', 'venomspent', 'buffed', 'goldproc', 'sccast', 'flare']);
export function standsStill(cls: string | undefined): boolean {
  return !cls || cls.split(' ').every((c) => STANDING_ANIMS.has(c));
}
/** How long an entrance plays (ms): a summon is speed-true (0.34s), a Rise pop is 0.7s, a Rebirth's squeeze 0.42s. */
export function entranceMs(tok: string, spd: number): number {
  if (tok.startsWith('summoned')) return 340 / spd;
  if (tok.includes('rebirthing')) return REBIRTH_FORM_MS / spd;
  return 700;
}
/** The tokens a dead RISE body summons that it later returns BESIDE: its `reborn` re-slots it right of `after`, so
 *  `after` and every summon it sourced after `after` go to its left, in the sim's order (newest leftmost); earlier
 *  ones, and a hand summon anchored on the body afterwards, keep the sim's place. Per fight, memoised. */
const riseLeftMemo = new WeakMap<CombatEvent[], Set<string>>();
function riseLeftTokens(events: CombatEvent[]): Set<string> {
  let s = riseLeftMemo.get(events);
  if (s) return s;
  s = new Set();
  const since = new Map<string, string[]>(); // dead rising body -> summons it sourced since its death
  for (const e of events) {
    if (e.type === 'death' && e.rise) since.set(e.target, []);
    else if (e.type === 'summon' && e.source && since.has(e.source)) since.get(e.source)!.push(e.minion.uid);
    else if (e.type === 'reborn') {
      const list = since.get(e.target);
      since.delete(e.target);
      if (!list || !e.after) continue;
      const k = list.indexOf(e.after);
      // The sim stacks each token just right of the body (newest nearest), then returns the body right of `after`: so
      // `after` and every token summoned after it end on the body's left, newest leftmost.
      if (k >= 0) for (const uid of list.slice(k)) s.add(uid);
    }
  }
  riseLeftMemo.set(events, s);
  return s;
}
/** uid -> the index of the LAST damage it sources in the log (per fight, memoised). */
const lastDealtMemo = new WeakMap<CombatEvent[], Map<string, number>>();
function lastDealtOf(events: CombatEvent[]): Map<string, number> {
  let m = lastDealtMemo.get(events);
  if (m) return m;
  m = new Map();
  for (let i = 0; i < events.length; i++) { const e = events[i]!; if (e.type === 'dmg' && typeof e.source === 'string') m.set(e.source, i); }
  lastDealtMemo.set(events, m);
  return m;
}
export interface SlotSummon { death: number; summon: number }
const slotSummonMemo = new WeakMap<CombatEvent[], Map<string, SlotSummon>>();
export function slotSummonsOf(events: CombatEvent[]): Map<string, SlotSummon> {
  const hit = slotSummonMemo.get(events);
  if (hit) return hit;
  const out = new Map<string, SlotSummon>();
  const pending = new Map<string, number>(); // dead uid -> its death index, awaiting the summon it sources
  for (let i = 0; i < events.length; i++) {
    const e = events[i]!;
    if (e.type === 'death') pending.set(e.target, i);
    else if (e.type === 'reborn') {
      // It came back: its slot was held for its own return, so no summon took it over.
      pending.delete(e.target);
      const had = out.get(e.target);
      if (had && (events[had.death] as { rise?: boolean }).rise) out.delete(e.target);
    }
    else if (e.type === 'summon' && e.source && pending.has(e.source)) {
      out.set(e.source, { death: pending.get(e.source)!, summon: i });
      pending.delete(e.source);
    }
  }
  slotSummonMemo.set(events, out);
  return out;
}
/** …except a CLEAVE kill (the same ruling): a death whose killing blow came from a Cleave attacker closes as before. */
export function killedByCleave(events: CombatEvent[], deathIdx: number, victim: string, cleaves: (uid: string) => boolean): boolean {
  const step = events[deathIdx]?.step;
  for (let i = deathIdx - 1; i >= 0; i--) {
    const e = events[i]!;
    if (step !== undefined && e.step !== undefined && e.step !== step) break;
    if (e.type === 'dmg' && e.target === victim && typeof e.source === 'string') return cleaves(e.source);
  }
  return false;
}
/** The held-slot pairs of this log that are not Cleave kills, plus the summon indexes that take a held slot over. */
function heldSlots(events: CombatEvent[], cleaves: (uid: string) => boolean): { byDead: Map<string, SlotSummon>; bySummon: Map<number, number> } {
  const byDead = new Map<string, SlotSummon>();
  const bySummon = new Map<number, number>(); // summon index -> its death index
  for (const [uid, s] of slotSummonsOf(events)) {
    if (killedByCleave(events, s.death, uid, cleaves)) continue;
    byDead.set(uid, s);
    bySummon.set(s.summon, s.death);
  }
  return { byDead, bySummon };
}

/**
 * The frame to draw from a fold that has consumed `events[0, upto)`. Deaths from *before* the current beat (index <
 * `beatStart`) are removed outright; a minion dying in the current beat is kept one beat (rendered with its death
 * pop, no grey) so the killing blow reads, then it's gone next beat. READ-ONLY on the fold.
 */
/** The dead bodies a frame keeps as invisible GHOSTS (slot holders), for the window `[beatStart, upto)`; see `frameOf`. */
function ghostHolds(f: FrameFold, events: CombatEvent[], upto: number, beatStart: number): { held: Set<string>; handedOver: Set<string> } {
  const { deathAt, risePending } = f;
  const gone = (uid: string): boolean => { const d = deathAt.get(uid); return d !== undefined && d < beatStart; };
  // Keep a DEAD unit on screen for the beat in which it is still DEALING damage — a Deathrattle whose Echo
  // sprays the board (Fel Spikes) fires its volley one beat AFTER its body would have left, and a source→target
  // FX anchored to that body needs it present to launch from. Only the CURRENT beat's damage ([beatStart, upto))
  // counts, so the body lingers exactly for its own eruption and is gone the next beat. Sourceless damage (no
  // `source`) retains nothing, so ordinary trades and the resting end-frame (beatStart === upto → empty window)
  // are untouched.
  //
  // …AND THROUGH ITS SPRAY'S REACTION BEATS (owner report 2026-10-13, Fel Spikes "doing a weird jank. the minions dance
  // around as if it gets resummoned between volleys"). Since a volley's Demon-damage reactions became their own beat
  // (R-DEMON-DMG-BEATS-01/02), that beat sits BETWEEN two volleys and deals no damage, so the ghost was dropped for it:
  // the survivors slid into the sprayer's slot, then slid back out when the next volley re-held it. A beat that belongs
  // to one of the sprayer's waves (same wave id) keeps the ghost, so the row reflows ONCE, after the spray.
  const dealingSources = new Set<string>();
  const beatWaves = new Set<number>();
  const end = Math.min(upto, events.length);
  for (let i = beatStart; i < end; i++) {
    const e = events[i];
    if (e?.type === 'dmg' && typeof e.source === 'string') dealingSources.add(e.source);
    if (e?.wave !== undefined) beatWaves.add(e.wave);
  }
  if (beatWaves.size > 0) {
    // Every sourced hit of those waves played so far, from the per-fight index (not a scan of the whole log).
    const byWave = logIndexOf(events).waveHits;
    for (const w of beatWaves) for (const h of byWave.get(w) ?? []) { if (h.i >= end) break; dealingSources.add(h.source); }
  }
  // A RISING body's slot is HELD from its (rise-flagged) death until its `reborn` lands (owner report 2026-10-14, Eatah:
  // "it janks the board around when it rises"). Between the two the sim fires its Echo (Eatah's hits, the reactions,
  // the +Health), and without the hold the survivors slid into the empty slot on the first beat that was not the body's
  // own damage, then slid back out when it rose. Only a death whose Rise really returns LATER in the log holds (a Rise
  // that found no room stays dead, and its slot closes as before); the held body is a ghost, invisible.
  // …AND FROM ITS DEATH TO ITS LAST HIT (combat smoothness 2026-12-01): a sprayer whose first volley is a beat or more
  // after its death (a quiet beat between) was dropped on that beat and re-held on the volley, so its slot closed and
  // reopened. A gone body that still SOURCES damage at or after this beat keeps its slot until then.
  const lastDealt = lastDealtOf(events);
  for (const [uid, li] of lastDealt) if (li >= beatStart && gone(uid)) dealingSources.add(uid);
  // …AND UNTIL SYLUS HAS CALLED ITS ECHO BACK FOR THE LAST TIME (R-SYLUS-ECHO-AGAIN-01): the smoke reaches for its empty
  // place. Not when a minion it summoned stands there.
  for (const [uid, li] of lastEchoAgainOf(events)) if (li >= beatStart && gone(uid) && !slotSummonsOf(events).has(uid)) dealingSources.add(uid);
  const risingHeld = new Set<string>();
  if (risePending.size > 0) {
    // The body's NEXT life event at or after the cursor decides: a `reborn` holds the slot, another death does not.
    const life = logIndexOf(events).life;
    for (const uid of risePending) {
      if (!gone(uid)) continue;
      const next = life.get(uid)?.find((x) => x.i >= end);
      if (next?.reborn) risingHeld.add(uid);
    }
  }
  // A body whose death ends in a summon keeps its (invisible) slot until that summon lands in it
  // (R-COMBAT-SLOT-HOLD-01, `slotSummonsOf`). The summon itself is processed at `< end`: from that frame on the
  // summon stands in the slot and the ghost is gone, in one commit, so the row never moves.
  const slotHeld = new Set<string>();
  const handedOver = new Set<string>();
  const pairs = slotSummonsOf(events);
  if (pairs.size > 0) {
    const byUid = new Map<string, UnitFrame>();
    for (const u of f.player) byUid.set(u.uid, u);
    for (const u of f.enemy) byUid.set(u.uid, u);
    const cleaves = (uid: string): boolean => !!byUid.get(uid)?.keywords.includes('C') || !!CARD_INDEX[byUid.get(uid)?.cardId ?? '']?.keywords?.includes('C');
    for (const [uid, s] of heldSlots(events, cleaves).byDead) {
      if (!gone(uid)) continue;
      if (s.summon >= end) slotHeld.add(uid);
      else handedOver.add(uid); // its summon has landed in the slot: released WITHOUT a close
    }
  }
  // A fallen Grim's slot stays open while his mask rises out of it, to his last Echo (R-GRIM-SKULL-01).
  for (const g of grimFiresOf(events)) if (g.died !== undefined && g.last >= beatStart && g.died < beatStart && gone(g.uid) && !handedOver.has(g.uid)) slotHeld.add(g.uid);
  // …and a fallen Dawnclaw's, while its spirit calls from it, to its last call (R-DAWNCLAW-WRAP-01).
  for (const [uid, li] of lastDawnclawCallOf(events)) if (li >= beatStart && gone(uid) && !handedOver.has(uid)) slotHeld.add(uid);
  // …and Jensen & Fi's, until what they threw out of it has gone off (R-JENSEN-GIFT-01).
  for (const g of planGifts(events)) if (g.hit >= beatStart && g.died < beatStart && gone(g.uid) && !handedOver.has(g.uid)) slotHeld.add(g.uid);
  const held = new Set<string>();
  for (const set of [dealingSources, risingHeld, slotHeld]) for (const uid of set) if (gone(uid)) held.add(uid);
  return { held, handedOver };
}


/**
 * The frame to draw (see the doc above `slotSummonsOf` for the holds). A ghost RELEASED on this beat — held on the
 * previous beat, not on this one, and not handed over to a summon that took its slot — is kept ONE more beat as
 * `ghostLeaving`, so its slot CLOSES (`.unit.ghostleave`, styles.css) instead of vanishing in one frame. Owner
 * report 2026-12-01 (R-COMBAT-GHOST-CLOSE-01): Fel Spikes' held slot after its last volley snapped the row ~65px in a
 * single frame.
 */
function frameOf(f: FrameFold, events: CombatEvent[], upto: number, beatStart: number, prevBeatStart?: number): { player: UnitFrame[]; enemy: UnitFrame[] } {
  const { deathAt } = f;
  const gone = (uid: string): boolean => { const d = deathAt.get(uid); return d !== undefined && d < beatStart; };
  const { held, handedOver } = ghostHolds(f, events, upto, beatStart);
  const leaving = new Set<string>();
  if (prevBeatStart !== undefined && prevBeatStart < beatStart && upto > beatStart) {
    for (const uid of ghostHolds(f, events, beatStart, prevBeatStart).held) {
      if (!held.has(uid) && !handedOver.has(uid) && gone(uid)) leaving.add(uid);
    }
    // A RISE that found no room and summoned nothing: it faded in place without closing its slot, so it closes now
    // (unless the row is already seven without it, R-COMBAT-ROW-CAP-01).
    for (const [uid, d] of deathAt) {
      const e = d >= prevBeatStart && d < beatStart ? events[d] : undefined;
      if (e?.type !== 'death' || !e.rise || held.has(uid) || handedOver.has(uid)) continue;
      const row = (e.side === 'player' ? f.player : f.enemy).filter((u) => !gone(u.uid) || held.has(u.uid) || leaving.has(u.uid));
      if (row.length < 7) leaving.add(uid);
    }
  }
  const { deaths, attackCount, spellCasts, shopTally, whisperImp, whisperCasts, attacksBy, avengeBase, deathTally } = f;
  /** One side's bodies to draw: a fresh COPY of each (the fold's own objects are never handed out), stamped with the
   *  live step-counter tallies: its OWN side's death count (Avenge) and the global attack count (Bleed). stepProgress
   *  only reads these for the qualifying cards; others ignore them. */
  const draw = (arr: UnitFrame[], side: 'player' | 'enemy'): UnitFrame[] => {
    const out: UnitFrame[] = [];
    for (const src of arr) {
      let ghost = false;
      if (gone(src.uid)) {
        if (!held.has(src.uid) && !leaving.has(src.uid)) continue;
        ghost = true; // kept ONLY to hold its slot / anchor its FX → invisible
      }
      const u: UnitFrame = { ...src };
      u.avengeSeen = deaths[side] - (avengeBase.get(u.uid) ?? 0); u.bleedAttacks = attackCount; u.spellsCastCombat = spellCasts[side]; u.shopSpellsLive = shopTally[side];
      if (whisperCasts.size > 0) { const n = whisperCasts.get(u.uid); if (n) u.whisperCastsUsed = n; }
      // Only the bodies whose text reads it (Immune Iggy), so no other unit's memo churns on every swing.
      if (CARD_INDEX[u.cardId]?.attackImmuneTurns) { const n = attacksBy.get(u.uid); if (n) u.attacksMade = n; }
      const imp = whisperImp[side];
      if (imp) u.whisperImproveLive = imp;
      // Only the bodies whose text reads a death tally (Grim, Spear Warden), so no other unit's memo churns on a death.
      const tally = deathTally[side];
      if (tally && readsDeathTally(u.cardId)) u.cardBuffsLive = tally;
      if (ghost) u.ghost = true;
      if (leaving.has(u.uid)) u.ghostLeaving = true;
      out.push(u);
    }
    return out;
  };
  return { player: draw(f.player, 'player'), enemy: draw(f.enemy, 'enemy') };
}


/**
 * Fold the event log up to `upto` into the live board state, FROM SCRATCH. Deaths from *before*
 * the current beat (index < `beatStart`) are removed outright; a minion dying in
 * the current beat is kept one beat (rendered with its death pop, no grey) so the
 * killing blow reads, then it's gone next beat.
 */
export function computeFrame(
  initial: { player: MinionSnapshot[]; enemy: MinionSnapshot[] },
  events: CombatEvent[],
  upto: number,
  beatStart: number,
  names: Map<string, string>,
  /** The previous beat's start: a ghost released on this beat closes its slot (`ghostLeaving`). */
  prevBeatStart?: number,
): { player: UnitFrame[]; enemy: UnitFrame[] } {
  const f = newFrameFold(initial);
  f.log = events;
  const n = Math.min(upto, events.length);
  for (let i = 0; i < n; i++) stepFrameFold(f, events[i]!, i, names);
  return frameOf(f, events, upto, beatStart, prevBeatStart);
}

/**
 * `computeFrame`, CONTINUED (R-PERF-COMBAT-FOLD-01): the returned function has `computeFrame`'s signature and result,
 * but keeps its fold between calls and only applies the events past where it stopped. Stepping forward (the replay
 * playing, at any speed, or a Skip to the end) costs the new events only. Anything else starts over from the snapshot:
 * a different fight (`initial` / `events` / `names` by identity) or a cursor that went BACKWARD (a seek, a rewatch, a
 * spectator resume). One folder per replay hook.
 */
export function makeFrameFolder(): typeof computeFrame {
  let fold: FrameFold | null = null;
  let pos = 0;
  let kInitial: unknown = null, kEvents: unknown = null, kNames: unknown = null;
  return (initial, events, upto, beatStart, names, prevBeatStart) => {
    const n = Math.max(0, Math.min(upto, events.length));
    if (fold === null || initial !== kInitial || events !== kEvents || names !== kNames || n < pos) {
      fold = newFrameFold(initial);
      fold.log = events;
      pos = 0;
      kInitial = initial; kEvents = events; kNames = names;
    }
    for (; pos < n; pos++) stepFrameFold(fold, events[pos]!, pos, names);
    return frameOf(fold, events, upto, beatStart, prevBeatStart);
  };
}

/**
 * PER-FIGHT LOOKUPS over one event log, built once (one pass) and kept for as long as the log is alive. They answer
 * the questions the frame used to scan the whole log for on every beat.
 */
interface LogIndex {
  /** wave id -> every sourced hit of that wave, in log order (a dead sprayer's ghost is kept through its waves). */
  waveHits: Map<number, { i: number; source: string }[]>;
  /** uid -> its deaths and returns, in log order (is a fallen Rise body coming back?). */
  life: Map<string, { i: number; reborn: boolean }[]>;
}
const logIndexes = new WeakMap<readonly CombatEvent[], LogIndex>();
function logIndexOf(events: readonly CombatEvent[]): LogIndex {
  let ix = logIndexes.get(events);
  if (ix) return ix;
  ix = { waveHits: new Map(), life: new Map() };
  for (let i = 0; i < events.length; i++) {
    const e = events[i];
    if (!e) continue;
    if (e.type === 'dmg' && typeof e.source === 'string' && e.wave !== undefined) {
      let a = ix.waveHits.get(e.wave);
      if (!a) ix.waveHits.set(e.wave, a = []);
      a.push({ i, source: e.source });
    } else if (e.type === 'death' || e.type === 'reborn') {
      let a = ix.life.get(e.target);
      if (!a) ix.life.set(e.target, a = []);
      a.push({ i, reborn: e.type === 'reborn' });
    }
  }
  logIndexes.set(events, ix);
  return ix;
}

/** Enemy minions killed so far: enemy-side deaths, matching simulate's `minion.side === 'enemy'` tally exactly (the
 *  death event carries `side`), so the live count agrees with the settled total. A Rise's death isn't a kill (it
 *  returns), as in the sim's `enemyDeaths`. */
const ENEMY_DEATHS_FOLD: PrefixFoldSpec<{ n: number }, number> = {
  init: () => ({ n: 0 }),
  step: (s, e) => { if (e.type === 'death' && e.side === 'enemy' && !e.rise) s.n++; },
  read: (s) => s.n,
};

/** The LOG half of the live quest tally (`questDelta`): friendly damage landed so far (Albus × War's hero Pummel
 *  readout: a `dmg` whose dealer is a player body, and the player's bodies are the starting board plus every
 *  player-side summon replayed so far), the Ancient pairings' per-fight flags, and friendly deaths. `ctx` = the
 *  fight's starting player board. `read` hands back a whole fresh tally with the step-tagged half still at zero. */
interface QuestEventAcc {
  mine: Set<string>;
  friendlyDamage: number; clearanceStacks: number; friendlyDeaths: number; freeRefreshes: number; rallyFires: number;
  swapCharges: number; capSpent: number; shoutFires: number; ewAvengeFired: number; attackGifts: number; handsomeFires: number; charmingFires: number; avengeDeaths: number; shopSpellTally?: number;
}
const QUEST_EVENT_FOLD: PrefixFoldSpec<QuestEventAcc, ReturnType<typeof emptyQuestDelta>, readonly MinionSnapshot[] | undefined> = {
  init: (board) => ({
    mine: new Set((board ?? []).map((m) => m.uid)),
    friendlyDamage: 0, clearanceStacks: 0, friendlyDeaths: 0, freeRefreshes: 0, rallyFires: 0, swapCharges: 0, capSpent: 0, shoutFires: 0, ewAvengeFired: 0, attackGifts: 0, handsomeFires: 0, charmingFires: 0, avengeDeaths: 0,
  }),
  step: (d, e) => {
    if (e.type === 'summon') { if (e.side === 'player') d.mine.add(e.minion.uid); }
    else if (e.type === 'dmg' && e.source && e.amount > 0 && d.mine.has(e.source)) d.friendlyDamage += e.amount;
    else if (e.type === 'questTrigger' && e.side === 'player' && e.flag === ANCIENT_CLEARANCE_STACK_FLAG) d.clearanceStacks += 1;
    else if (e.type === 'questTrigger' && e.side === 'player' && e.flag === ANCIENT_REFRESH_AVENGE_FLAG) d.freeRefreshes += 1;
    else if (e.type === 'questTrigger' && e.side === 'player' && e.flag === ANCIENT_RALLY_GOLD_FLAG) d.rallyFires += 1;
    else if (e.type === 'questTrigger' && e.side === 'player' && e.flag === ANCIENT_SWAP_CHARGE_FLAG) d.swapCharges += 1;
    else if (e.type === 'questTrigger' && e.side === 'player' && e.flag === ANCIENT_CAP_SPENT_FLAG) d.capSpent += 1;
    else if (e.type === 'questTrigger' && e.side === 'player' && e.flag === ANCIENT_DRAKKO_SHOUT_FLAG) d.shoutFires += 1;
    else if (e.type === 'questTrigger' && e.side === 'player' && e.flag === ANCIENT_EW_AVENGE_FLAG) d.ewAvengeFired += 1;
    else if (e.type === 'questTrigger' && e.side === 'player' && e.flag === ANCIENT_GORUN_GIFT_FLAG) d.attackGifts += 1;
    else if (e.type === 'questTrigger' && e.side === 'player' && e.flag === ROSSLER_HANDSOME_FLAG) d.handsomeFires += 1;
    else if (e.type === 'questTrigger' && e.side === 'player' && e.flag === ROSSLER_CHARMING_FLAG) d.charmingFires += 1;
    else if (e.type === 'shopSpellTally' && e.side === 'player') d.shopSpellTally = e.count;
    else if (e.type === 'death' && e.side === 'player') {
      // Every friendly death, a Rise / Rebirth death included, is an Avenge tick in the simulator (`emitAvenge` on all
      // three death paths): Rossler's Handsome disc counts these. `friendlyDeaths` keeps its true-deaths meaning.
      d.avengeDeaths += 1;
      if (!e.rise) d.friendlyDeaths += 1;
    }
  },
  read: (d) => ({
    ...emptyQuestDelta(),
    friendlyDamage: d.friendlyDamage, clearanceStacks: d.clearanceStacks, friendlyDeaths: d.friendlyDeaths, freeRefreshes: d.freeRefreshes,
    ...(d.shopSpellTally !== undefined ? { shopSpellTally: d.shopSpellTally } : {}),
    rallyFires: d.rallyFires, swapCharges: d.swapCharges, capSpent: d.capSpent, shoutFires: d.shoutFires, ewAvengeFired: d.ewAvengeFired, attackGifts: d.attackGifts, handsomeFires: d.handsomeFires, charmingFires: d.charmingFires, avengeDeaths: d.avengeDeaths,
  }),
};

/** The log half of the live tally at event `upto` of a fight, read fresh (tests, and anything that wants the value at
 *  one beat without the hook): the SAME fold the replay continues beat by beat. */
export function questEventDeltaAt(events: readonly CombatEvent[], upto: number, board?: readonly MinionSnapshot[]): ReturnType<typeof emptyQuestDelta> {
  return makePrefixFold(QUEST_EVENT_FOLD)(events, upto, board);
}

/** A zeroed live quest tally: same shape as `playerQuestTally` (total + by-tribe per kind) plus the log-half readouts. */
function emptyQuestDelta() {
  return {
    attack: 0, summonCombat: 0, slaughter: 0, slaughterKeyword: 0, deathrattle: 0, friendlyDeath: 0, rally: 0, summonImp: 0,
    attackByTribe: {} as Partial<Record<Tribe, number>>,
    summonCombatByTribe: {} as Partial<Record<Tribe, number>>,
    slaughterByTribe: {} as Partial<Record<Tribe, number>>,
    friendlyDamage: 0,
    clearanceStacks: 0,
    friendlyDeaths: 0,
    freeRefreshes: 0,
    rallyFires: 0,
    swapCharges: 0,
    capSpent: 0,
    shoutFires: 0,
    ewAvengeFired: 0,
    attackGifts: 0,
    handsomeFires: 0,
    charmingFires: 0,
    avengeDeaths: 0,
  };
}

// Per-beat lengths (ms) + the global tempo baseline + float/hold lifetimes all live in `choreo/choreoConfig.ts`,
// live-tunable via the DEV Pacing tuner. The beat clock's hold formula lives in the pure `holdMs`
// (`choreo/clock.ts`) — it reads choreoConfig by primary event type each beat, so retuning applies to the
// next beat, and welds the `attack` (wind-up) beat to the lunge connection time (from lungeConfig.ts) so the
// damage float always lands ON contact, independent of pacing.

/** Is this `rally` beat a LATER trigger of a swing still under way (Echohorn with Sylus, Gilded Echohorn)? Its attacker
 *  already pulsed as the swing opened and pulses once per swing (owner 2026-08-24), so it must not flash again: the flash
 *  showed on every trigger but the first (R-ECHO-LAUNCH-02). */
export function midSwingRally(beat: Moment, events: CombatEvent[], at: number): boolean {
  const e = events[at];
  if (e?.type !== 'rally' || beat.primary.type !== 'rally') return false;
  for (let i = beat.start - 1; i >= 0; i--) {
    const p = events[i];
    if (p?.type === 'attack') return p.attacker === e.source;
  }
  return false;
}

/** The transient animation class for the unit the active event acts on. */
export function animFor(e: CombatEvent | undefined): Record<string, string> {
  if (!e) return {};
  switch (e.type) {
    case 'attack': return { [e.attacker]: 'attacking', [e.defender]: 'aimed' };
    case 'dmg': return { [e.target]: 'struck' };
    case 'shield': return { [e.target]: 'shatter' };
    case 'wardDowngrade': return { [e.target]: 'shatter' };
    case 'shieldUp': return { [e.target]: 'shieldgain' };
    case 'poison': return { [e.target]: 'poisoned' };
    case 'venomLost': return { [e.target]: 'venomspent' };
    // A REBIRTH is whole as its beat starts (`rebirthReturn/`): `rebirthing` drops the Rise's own pop.
    case 'reborn': return { [e.target]: e.rebirth ? 'reborn rebirthing' : e.tint ? `reborn risetint-${e.tint}` : 'reborn' };
    case 'buff': return { [e.target]: 'buffed' };
    case 'improve': return { [e.target]: 'buffed' };
    // QUEST (minion keyword): the completion is the exclamation point over the minion (`questFx.ts`, the
    // `questCompleteFx` cue), so the unit wears no stock pulse.
    case 'minionQuestComplete': return {};
    case 'keyword': return { [e.target]: 'buffed' }; // a granted keyword pulses like a buff landing
    case 'keywordLost': return { [e.target]: 'struck stripped' }; // a stripped keyword flinches like a hit
    case 'maxGold': return { [e.target]: 'goldproc' };
    case 'sc': return e.cast ? { [e.source]: 'sccast' } : {}; // only a genuine SoC cast flashes; narration (spell power, etc.) is silent
    case 'death': return { [e.target]: 'dying' };
    case 'summon': return { [e.minion.uid]: 'summoned' };
    // VERSUS DUOS: the fly-in. Each body wears its TURN off the edge (`tagi-N`, by its place in the event, mirrored for
    // the other team), so the stagger follows the arriving bodies and never the slot (R-DUOS-HANDOFF-BEAT-01).
    case 'tagIn': return Object.fromEntries(e.minions.map((m, i) => [m.uid, tagAnimClass(e.side, i, e.minions.length)]));
    case 'flyIn': return Object.fromEntries(e.minions.map((m, i) => [m.uid, tagAnimClass(e.side, i, e.minions.length)])); // DUOS: the same entrance (R-DUOS-FLYIN-01)
    case 'rally': return { [e.source]: 'sccast', [e.target]: 'flare' }; // Deathsayer pulses; the Deathrattle minion flares
    case 'echoAgain': return {}; // drawn by `sylusEcho/`
    case 'shout': return { [e.target]: 'sccast' }; // the Shout's owner flashes as it fires; the re-trigger source pulses per proc from `onShoutProc`
    // transform: the new card pops in under the flash bloom (fired by onAscend). A QUEST evolve is a flip on the
    // card itself (`questFx.ts` `playEvolve`), so it does not also wear Tara's CSS pop.
    case 'ascend': return !e.gild && isQuestEvolveForm(e.into) ? {} : { [e.target]: 'ascendpop' };
    case 'reveal': return { [e.target]: 'revealed' }; // Stealth breaks (unit attacks) → a quick de-cloak shimmer into full view
    default: return {};
  }
}

/** Verbose narration for the Combat Log — every event spelled out, with damage and the
 *  defender's remaining Health, tagged by kind so the overlay can colour each line. */
function narrateLog(e: CombatEvent, names: Map<string, string>): { text: string; kind: string } | null {
  const n = (uid: string): string => names.get(uid) ?? 'a minion';
  switch (e.type) {
    case 'sc': return { text: e.text, kind: 'sc' };
    case 'attack': return { text: `${n(e.attacker)} strikes ${n(e.defender)} for ${e.swing}.`, kind: 'attack' };
    case 'dmg': return { text: `${n(e.target)} takes ${e.amount} damage (${Math.max(0, e.remainingHp)} HP left).`, kind: 'dmg' };
    case 'shield': return { text: `${n(e.target)}'s Ward absorbs the hit.`, kind: 'shield' };
    case 'wardDowngrade': return { text: `${n(e.target)}'s Resilient Ward absorbs the hit. A Ward remains.`, kind: 'shield' };
    case 'shieldUp': return { text: `${n(e.target)} gains a Ward.`, kind: 'shield' };
    case 'poison': return { text: `Execute destroys ${n(e.target)}.`, kind: 'poison' };
    case 'venomLost': return { text: `${n(e.target)}'s Execute is spent.`, kind: 'poison' };
    case 'reborn': return { text: e.rebirth ? `${n(e.target)} is reborn at ${e.attack}/${e.hp}.` : `${n(e.target)} rises at ${e.hp} HP.`, kind: 'reborn' };
    case 'reveal': return { text: `${n(e.target)} breaks Stealth.`, kind: 'reveal' };
    case 'death': return { text: `${n(e.target)} is destroyed.`, kind: 'death' };
    case 'summon': return { text: `${e.minion.name} (${e.minion.attack}/${e.minion.health}) is summoned.`, kind: 'summon' };
    case 'boardFallen': return { text: `${e.side === 'player' ? 'Your' : 'Their'} board has fallen.`, kind: 'death' };
    case 'tagIn': return { text: `${e.side === 'player' ? 'Your' : 'Their'} teammate's board steps in.`, kind: 'summon' };
    case 'flyIn': return { text: `${e.side === 'player' ? 'Your' : 'Their'} teammate's minions fly in to the empty slots.`, kind: 'summon' };
    case 'buff': return { text: `${n(e.target)} grows +${e.attack}/+${e.health}.`, kind: 'buff' };
    case 'improve': { const d = e.display ?? e.amount; return d > 0 ? { text: `${n(e.target)}'s effect improves by ${d}.`, kind: 'buff' } : null; }
    case 'keyword': return { text: `${n(e.target)} gains ${KW_FLOAT[e.keyword] ?? e.keyword}${e.source ? ` from ${n(e.source)}` : ''}.`, kind: 'buff' };
    case 'keywordLost': return { text: `${n(e.target)} loses ${KW_FLOAT[e.keyword] ?? e.keyword}${e.source ? ` to ${n(e.source)}` : ''}.`, kind: 'dmg' };
    case 'maxGold': return { text: `${n(e.target)}'s Avenge raises ${whose(e.side)} max Gold by ${e.amount}.`, kind: 'buff' };
    case 'rally': return { text: `${n(e.source)}'s Rally triggers ${n(e.target)}'s Echo.`, kind: 'sc' };
    case 'echoAgain': return { text: `${n(e.source)} triggers ${n(e.target)}'s Echo again.`, kind: 'sc' };
    case 'shout': return { text: `${n(e.source)} triggers ${n(e.target)}'s ${e.eot ? 'End of Turn' : 'Shout'}.`, kind: 'sc' };
    case 'toHand': return { text: `${cardName(e.cardId)} is added to ${whose(e.side)} hand.`, kind: 'summon' };
    case 'handBuff': return { text: `${cardName(e.cardId)} in ${whose(e.side)} hand grows +${e.attack}/+${e.health}.`, kind: 'buff' };
    case 'pummelTrigger': return { text: `${n(e.source)}'s Pummel triggers.`, kind: 'sc' };
    default: return null;
  }
}

/** The seat a hand / max-Gold line belongs to, from the viewer's chair (R-SYMMETRY-01: either side gets them). */
const whose = (side: 'player' | 'enemy'): string => (side === 'player' ? 'your' : 'their');

function narrate(e: CombatEvent, names: Map<string, string>): string | null {
  const n = (uid: string) => names.get(uid) ?? 'a minion';
  switch (e.type) {
    case 'sc': return e.text;
    case 'attack': return `${n(e.attacker)} strikes ${n(e.defender)}.`;
    case 'shield': return 'A Ward absorbs the blow!';
    case 'shieldUp': return `${n(e.target)} gains a Ward.`;
    case 'poison': return `Execute! ${n(e.target)} is destroyed.`;
    case 'reborn': return e.rebirth ? `${n(e.target)} is reborn, whole.` : `${n(e.target)} rises at 1 Health.`;
    case 'death': return `${n(e.target)} falls.`;
    case 'summon': return `${e.minion.name} joins the fray.`;
    case 'buff': return `${n(e.target)} grows +${e.attack}/+${e.health}.`;
    case 'improve': { const d = e.display ?? e.amount; return d > 0 ? `${n(e.target)}'s effect improves (+${d}).` : null; }
    case 'keyword': return `${n(e.target)} gains ${KW_FLOAT[e.keyword] ?? e.keyword}!`;
    case 'keywordLost': return `${n(e.target)} loses ${KW_FLOAT[e.keyword] ?? e.keyword}!`;
    case 'maxGold': return `${n(e.target)} raises ${whose(e.side)} max Gold by ${e.amount}!`;
    case 'rally': return `${n(e.source)}'s Rally fires ${n(e.target)}'s Echo!`;
    case 'echoAgain': return `${n(e.source)} triggers ${n(e.target)}'s Echo again!`;
    case 'shout': return `${n(e.source)} triggers ${n(e.target)}'s ${e.eot ? 'End of Turn' : 'Shout'}!`;
    case 'toHand': return `${cardName(e.cardId)} is added to ${whose(e.side)} hand.`;
    case 'handBuff': return `${cardName(e.cardId)} in ${whose(e.side)} hand grows +${e.attack}/+${e.health}.`;
    case 'pummelTrigger': return `${n(e.source)}'s Pummel triggers!`;
    default: return null;
  }
}

/** A per-source proc report for the "Procs" tab — who triggered what, and how many times. Reads
 *  attribution off the events: `rally` (source → the Deathrattle it fired), `toHand`/`summon`/`buff`
 *  carry their producing minion's uid. So you get lines like "Deathsayer → Arcane Weaver's Deathrattle
 *  — 1×" and "Arcane Weaver → Spirit Fire — 2×". Headers are tagged kind `head`. */
function procReport(events: CombatEvent[], names: Map<string, string>): { text: string; kind: string }[] {
  const n = (uid: string): string => names.get(uid) ?? uid;
  const inc = (m: Map<string, number>, k: string): void => void m.set(k, (m.get(k) ?? 0) + 1);
  let attacks = 0, dmg = 0, deaths = 0, reborn = 0, poison = 0, shieldUp = 0, shieldBreak = 0;
  const rally = new Map<string, number>();
  const shout = new Map<string, number>(); // a Shout re-fire, per source → owner pair (× Drakko fires)
  const generated = new Map<string, number>();
  const summoned = new Map<string, number>();
  const startCombat = new Map<string, number>(); // Start-of-Combat effects that fired (by source)
  const buffs = new Map<string, { n: number; atk: number; hp: number }>();
  const maxGold = new Map<string, { n: number; total: number }>(); // Soulsman's Avenge → max Gold raised
  for (const e of events) {
    if (e.type === 'attack') attacks++;
    else if (e.type === 'dmg') dmg += e.amount;
    else if (e.type === 'death' && !e.rise) deaths++; // a Rise's death isn't a kill — the body returns
    else if (e.type === 'reborn') reborn++;
    else if (e.type === 'poison') poison++;
    else if (e.type === 'shieldUp') shieldUp++;
    else if (e.type === 'shield') shieldBreak++;
    else if (e.type === 'rally') inc(rally, `${n(e.source)} → ${n(e.target)}'s Echo`);
    else if (e.type === 'shout') inc(shout, `${n(e.source)} → ${n(e.target)}'s ${e.eot ? 'End of Turn' : 'Shout'}`);
    else if (e.type === 'sc') inc(startCombat, n(e.source || (e.rune ?? ''))); // a rune's own narration has no body
    else if (e.type === 'toHand') inc(generated, e.source ? `${n(e.source)} → ${cardName(e.cardId)}` : cardName(e.cardId));
    else if (e.type === 'summon') {
      inc(summoned, e.source ? `${n(e.source)} → ${e.minion.name}` : e.minion.name);
    }
    else if (e.type === 'buff') {
      const k = n(e.source);
      const t = buffs.get(k) ?? { n: 0, atk: 0, hp: 0 };
      t.n++; t.atk += e.attack; t.hp += e.health;
      buffs.set(k, t);
    }
    else if (e.type === 'maxGold') {
      const k = n(e.target);
      const t = maxGold.get(k) ?? { n: 0, total: 0 };
      t.n++; t.total += e.amount;
      maxGold.set(k, t);
    }
  }
  const out: { text: string; kind: string }[] = [];
  out.push({ text: `${attacks} attacks · ${dmg} damage dealt · ${deaths} deaths`, kind: 'total' });
  const kw: string[] = [];
  if (shieldUp) kw.push(`${shieldUp} Wards gained`);
  if (shieldBreak) kw.push(`${shieldBreak} Wards broken`);
  if (poison) kw.push(`${poison} Execute kills`);
  if (reborn) kw.push(`${reborn} rises`);
  if (kw.length) out.push({ text: kw.join(' · '), kind: 'total' });
  if (startCombat.size) { out.push({ text: 'Start of Combat', kind: 'head' }); for (const [k, c] of startCombat) out.push({ text: c > 1 ? `${k} · ${c}×` : k, kind: 'sc' }); }
  if (rally.size) { out.push({ text: 'Rally', kind: 'head' }); for (const [k, c] of rally) out.push({ text: `${k} · ${c}×`, kind: 'rally' }); }
  if (shout.size) { out.push({ text: 'Shout', kind: 'head' }); for (const [k, c] of shout) out.push({ text: `${k} · ${c}×`, kind: 'sc' }); }
  if (generated.size) { out.push({ text: 'Cards generated', kind: 'head' }); for (const [k, c] of generated) out.push({ text: `${k} · ${c}×`, kind: 'summon' }); }
  if (summoned.size) { out.push({ text: 'Summoned', kind: 'head' }); for (const [k, c] of summoned) out.push({ text: `${k} · ${c}×`, kind: 'summon' }); }
  if (buffs.size) { out.push({ text: 'Buffs', kind: 'head' }); for (const [k, t] of buffs) out.push({ text: `${k} · ${t.n}× (+${t.atk}/+${t.hp})`, kind: 'buff' }); }
  if (maxGold.size) { out.push({ text: 'Max Gold', kind: 'head' }); for (const [k, t] of maxGold) out.push({ text: `${k} · +${t.total} (${t.n}×)`, kind: 'buff' }); }
  return out;
}

export interface CombatReplay {
  /** The TRUTH board at the current beat. Use this for anything that counts or measures (the loss-damage
   *  survivor tally) — it includes units an effect is still withholding. */
  frame: { player: UnitFrame[]; enemy: UnitFrame[] };
  /** The board as it should be DRAWN: `frame` minus anything `fx/summonHold.ts` is holding back so an
   *  effect can deliver it. Identical to `frame` (by identity) whenever nothing is held, which is every
   *  fight without a bound Rally. Render from this; never count from it. */
  visibleFrame: { player: UnitFrame[]; enemy: UnitFrame[] };
  anims: Record<string, string>;
  lungeUid: string | null;
  projectiles: { id: number; x: number; y: number; dx: number; dy: number; kind?: string }[];
  /** The live damage numbers and the board shake (`combatFxStore.ts`), read by `CombatFloats` / `CombatShake` alone, so a
   *  number coming or going never re-renders the screen. Rendered in a board-level overlay (`.floatanchor`) rather than
   *  inside the `.unit`, so the numbers sit ABOVE the Pixi FX canvas in every unit state (`choreo/channels/float.ts`). */
  fx: CombatFxStore;
  log: string;
  /** The whole fight narrated in detail (every attack, hit, shield, death…) for the
   *  post-combat Combat Log — each line tagged with its kind for styling. */
  fullLog: { text: string; kind: string }[];
  /** Per-source proc report for the "Procs" tab (who triggered what, how many times). */
  procs: { text: string; kind: string }[];
  /** A card a combat effect just granted to the hand, shown flying to the hand (null when none). */
  handGrant: { cardId: string; key: number } | null;
  /** Card ids granted to the hand so far in the replay — appended to the combat hand so it grows live. */
  handGrantsShown: string[];
  /** R-HAND-02: per hand uid, the stat deltas the replay has reached — the hand row adds them so a buffed
   *  hand card grows on its beat. Empty once the fight settles (the buff is then in the run hand itself). */
  handBuffsShown: Record<string, { attack: number; health: number }>;
  /** Hand uids a copy was summoned from so far (greyed in the hand row for the fight). */
  handSummonedShown: ReadonlySet<string>;
  /** The same for the FOE's face-down hand (`OpponentHand`, R-OPP-HAND-01). */
  enemyHandSummonedShown: ReadonlySet<string>;
  /** uids whose effect fired in the current window — their trigger medallion pulses. */
  triggerUids: Set<string>;
  /** uid → a per-fire nonce for units mid-Rally (used as the medallion `key` so each pulse restarts). */
  rallyPulseUids: Map<string, number>;
  /** uid → a per-fire nonce for watchers (units, other than the attacker, that fired an effect on an
   *  attack beat) — the medallion `key` so each light-blue pulse restarts. */
  watcherPulseUids: Map<string, number>;
  /** uid → a per-fire nonce for the watcher's card-frame bloom (CSS fallback when the Pixi def can't play). */
  framePulseUids: Map<string, number>;
  done: boolean;
  /** The beat on screen (a Versus spectator switching seats mid-fight resumes the other side at it). */
  beatIdx: number;
  result: CombatResult['result'] | null;
  beatCount: number;
  /** The replay's event order (presentation order, the one `processedEnd` indexes) and its cursor: everything
   *  before `processedEnd` is on screen. The announcer's in-fight moments fold through it. */
  replayEvents: CombatEvent[];
  /** The part of `replayEvents` that is this player's own board in a Duos fight (R-DUOS-HAND-OWN-01). */
  ownHand: HandRange;
  processedEnd: number;
  /** Enemy minions killed so far in the replay (up to the current beat) — drives Cassen's live counter. */
  enemyDeaths: number;
  /** Run-buff gains telegraphed so far this fight (spell power, max Gold) — drives the live Buffs window. */
  combatBuffs: CombatBuffDelta;
  /** The four display-only preview counters folded over the events played so far (escalation, spells cast,
   *  friendly deaths, Blade Mastery attacks). Recruit publishes them into run state ABSOLUTELY, so a skip, a
   *  scrub and a resumed save all land on the number settle banks — see `combatPreviewFold`. */
  combatPreviews: CombatPreviewFold;
  /** Combat quest progress landed so far this fight (up to the replayed beat) — quest nodes tick live off it. */
  questDelta: CombatQuestDelta;
  /** Badge id → times its combat effect has fired so far this fight; each bump pulses the node once. */
  triggeredQuests: Record<string, number>;
  /** Each side's rune triggers (by flag) + friendly deaths replayed so far (R-RUNE-LIVE-TEXT-01); null before the
   *  first beat. */
  playerRuneProgress: RuneCombatProgress | null;
  enemyRuneProgress: RuneCombatProgress | null;
  /** Quest ids that COMPLETED mid-replay — QuestBadges renders + lights these before the quest formally settles. */
  completedQuests: string[];
  skip: () => void;
  /**
   * SKIP TURBO (R-SKIP-TURBO-01): fast-forward the rest of the fight and ease back to the player's speed for the
   * hit that decides it (skipTurbo.ts). `onLand` runs once, when the replay reaches that hit (or the end of the
   * fight, when the deciding hit already played). A second call while one runs is ignored. A fight with no beats
   * falls back to `skip`.
   */
  turbo: (onLand?: () => void) => void;
  /** True from a `turbo` call until the next fight starts, or until this one starts over (`seekTo(0)`, a rewatch). */
  turboing: boolean;
  /**
   * DEV (proc harness): jump the replay to `index`, clearing per-beat transient state as a fresh fight would,
   * then continue forward on the normal clock.
   *
   * **Follows the hook's index convention:** `beatIdx = N` is the moment ABOUT TO PLAY, and the one on screen
   * is `beats[N - 1]`. So `seekTo(N)` does not "show moment N" — it plays *into* moment N, which is what you
   * want when the point is to watch that moment's effect fire. The corollary is worth stating outright,
   * because it surprises: since every cue effect renders `beats[beatIdx - 1]`, `seekTo(N)` immediately
   * replays moment **N−1**'s cues and only reaches N one hold later. To put moment N's effect on screen
   * right now, seek to `N + 1`.
   *
   * Re-seeking the index you are already on replays it (a seek nonce drives the cue effects, since `beatIdx`
   * itself would not change). The index is clamped to `beats.length - 1`, so the last moment can be played
   * into but can never be the resting displayed state — that is `beatIdx === beats.length`, what `skip`
   * produces.
   *
   * Safe for any index because the board is a pure fold of `(initial, events, upto)` — see
   * `computeFrame.purity.test.ts`, which exists to keep that true.
   */
  seekTo: (index: number) => void;
}

/** Death read-lead (ms, at 1× speed) held BEFORE a death's on-screen CONSEQUENCE so the death reads FIRST and
 *  there's a breath of empty slot before the consequence lands — instead of the token/returned body appearing
 *  the instant the body clears (which reads as rushed). Three consequences get a lead:
 *   - **Deathrattle → summon** (`DR_SUMMON_LEAD`): the bone-skull pops (`DR_POP_MS` 320) + holds + poofs
 *     (~600ms; embers ~800ms) before its tokens appear.
 *   - **Rise → reborn** (`REBORN_LEAD`): the `.dying.rising` body fully fades before it re-forms.
 *   - **Deathrattle → buff** (`DR_BUFF_LEAD`): the OPPOSITE problem to the two above. A buffing Deathrattle's
 *     beat is a `buffWave`, whose base hold is only `beatDelay('buff')` 140 × 1.5 = **210ms** — but its FX
 *     needs longer: the tribe tendril streams from the FALLEN body's last slot (`lastRectRef`, since 2026-09-16
 *     — before that a dead buffer was `sourceless` and drew a 340ms descend), `travelMs` ~384 to land, then
 *     the stat-hold releases and the badge flashes 360ms ⇒ **~750ms of read**. Without a lead the beat tore
 *     down mid-flight, dropping the stat holds so the target's numbers SNAPPED instead of landing with the
 *     ribbon. The lead also keeps the ribbon from leaving BEFORE the death has read. Note this is the one lead
 *     that makes a beat LONGER than its animation would otherwise get, rather than holding a consequence back.
 *  An ATTACKER that died mid-lunge is first pulled home (~0.34s, see runRiseReturn / `.dr.returning`), so its
 *  skull/fade starts later — hence the higher `attacker` figure. The lead is layered ON TOP of the generic
 *  `overlapMs` (which alone measured the consequence from the IMPACT's start, landing it on top of the FX).
 *  Returns 0 for any other transition. */
const DR_SUMMON_LEAD = { defender: 800, attacker: 1150 }; // Deathrattle death → its summoned tokens
const REBORN_LEAD = { defender: 800, attacker: 1150 };    // Rise death → the body returning
const DR_BUFF_LEAD = { defender: 500, attacker: 500 };    // Deathrattle death → its buff descend (+210 base ⇒ ~710ms)
/**
 * A unit's LAYOUT-frame centre + footprint: its live rect with any in-flight GSAP transform divided back out.
 *
 * `getBoundingClientRect()` reports where a card is *right now* — including a lunge, a knockback recover, or a
 * dying attacker's pull-home. FX that MARK a unit (a burst, a pulse, a dust poof, a shatter) must land at the
 * unit's SLOT, because that is where the card lives and returns to; anchoring them to a mid-flight position
 * paints them over empty board. That was the proven root cause of the "phantom mid-board ring" (owner clip
 * 2026-07-21): the death moment's damage burst fired at a dying attacker's mid-pull-home rect and masqueraded
 * as a misplaced strike ring through three wrong fixes. Every unit-marking FX now measures through here so the
 * next one can't regress the same way.
 *
 * `w`/`h` are de-scaled too — a card measured mid-wind-up is inflated by `windupScale`, which would otherwise
 * over-size footprint-driven FX (the summon dust, the aura shatter).
 *
 * NOT for: the attack vector in `runAttackExchangeCues` (the engine does its own layout-frame correction —
 * correcting here too would double it), and not for the buff tendril's endpoints (a *travelling* FX drawn
 * between two cards, where anchoring to the visible card is defensible — left as its own call).
 */
export function layoutRectOf(el: Element, r: DOMRect = el.getBoundingClientRect()): { cx: number; cy: number; w: number; h: number } {
  const sx = Number(gsap.getProperty(el, 'scaleX')) || 1;
  const sy = Number(gsap.getProperty(el, 'scaleY')) || 1;
  return { // screen px (feeds FX): the GSAP offset is layout px -> toScreen (stage.ts)
    cx: r.left + r.width / 2 - toScreen(Number(gsap.getProperty(el, 'x')) || 0),
    cy: r.top + r.height / 2 - toScreen(Number(gsap.getProperty(el, 'y')) || 0),
    w: r.width / sx,
    h: r.height / sy,
  };
}

/** `layoutRectOf` for many units: every box is measured before any GSAP value is looked up (R-PERF-FX-READS-FIRST-01). */
function layoutRectsOf(els: ReadonlyMap<string, Element>): [string, ReturnType<typeof layoutRectOf>][] {
  return [...els].map(([uid, el]) => ({ uid, el, box: el.getBoundingClientRect() })).map(({ uid, el, box }) => [uid, layoutRectOf(el, box)]);
}

export function deathConsequenceLead(
  shown: Moment | undefined,
  next: Moment,
  events: CombatEvent[],
  cardIds: Map<string, string>,
  attackerUid: string | null,
  /** The beats shown just BEFORE `shown` (oldest first). A returning body's death is not always in the beat right
   *  before its return: the killer's own reaction (a Target Dummy's onDamaged `buff`) can sit between them, and the
   *  return then skipped its read-lead entirely and popped back ~0.2s after dying (owner 2026-09-26, a 1v1
   *  Rebirth). The reborn branch looks back through these for the returning body's own death. */
  recent: Moment[] = [],
): number {
  if (!shown) return 0;
  // SYLUS stirs once the skull of the Echo he repeats has gone off (R-SYLUS-ECHO-AGAIN-01).
  if (next.primary.type === 'echoAgain') {
    const { target } = next.primary;
    for (let i = shown.start; i < shown.end; i++) { const e = events[i]; if (e?.type === 'death' && e.target === target) return ECHO_AGAIN_AFTER_DEATH_MS[target === attackerUid ? 'attacker' : 'defender']; }
    return 0;
  }
  const summon = next.primary.type === 'summon';
  const reborn = next.primary.type === 'reborn';
  const buff = next.primary.type === 'buff';
  if (!summon && !reborn && !buff) return 0;
  if (reborn) {
    const returning = new Set<string>();
    for (let i = next.start; i < next.end; i++) { const e = events[i]; if (e?.type === 'reborn') returning.add(e.target); }
    let lead = 0;
    for (const m of [...recent, shown]) {
      for (let i = m.start; i < m.end; i++) {
        const e = events[i];
        // A Rise/Rebirth death (`rise:true`) → hold the body's return until its fade (and, for a Rebirth, its
        // burn-up and hovering embers) has read.
        if (e?.type !== 'death' || !e.rise || !returning.has(e.target)) continue;
        lead = Math.max(lead, e.target === attackerUid ? REBORN_LEAD.attacker : REBORN_LEAD.defender);
      }
    }
    return lead;
  }
  let lead = 0;
  for (let i = shown.start; i < shown.end; i++) {
    const e = events[i];
    if (e?.type !== 'death') continue;
    if (reborn) {
      // A Rise's death (`rise:true`) → hold the body's return until its fade has read.
      if (!e.rise) continue;
      lead = Math.max(lead, e.target === attackerUid ? REBORN_LEAD.attacker : REBORN_LEAD.defender);
      continue;
    }
    // summon | buff — only a Deathrattle's OWN consequence waits on its skull/descend. A plain summon (a SoC
    // token) or an unrelated buff wave that merely follows a death doesn't.
    if (!CARD_INDEX[cardIds.get(e.target) ?? '']?.effects?.some(isEchoEffect)) continue;
    const table = summon ? DR_SUMMON_LEAD : DR_BUFF_LEAD;
    lead = Math.max(lead, e.target === attackerUid ? table.attacker : table.defender);
  }
  return lead;
}

/** How long a REBIRTH return keeps the stage before the next beat (ms at 1× speed, ADDED to the base hold). Owner
 *  2026-09-26: "it needs the same combat beat style as rise, so it rises before the next beat occurs". The body
 *  is whole as this beat starts (R-REBIRTH-FX-01) and its landing squeeze settles over `REBIRTH_FORM_MS`: the next swing
 *  waits for that, base hold (~360ms before an attack) + this = 0.56s. The death → return side already matches Rise exactly: a rebirth's death
 *  carries `rise: true`, so it fades soft in place (`dying rising`) and `REBORN_LEAD` holds its return. */
export const REBIRTH_FORM_MS = 420;
export const REBIRTH_SETTLE_LEAD = 200;
export function rebirthSettleLead(shown: Moment | undefined, events: CombatEvent[]): number {
  if (!shown) return 0;
  for (let i = shown.start; i < shown.end; i++) {
    const e = events[i];
    if (e?.type === 'reborn' && e.rebirth) return REBIRTH_SETTLE_LEAD;
  }
  return 0;
}

/** A PLAIN attacker death (no Rise / Deathrattle consequence to lead the hold) still gets pulled back to its
 *  slot before it dies (`runRiseReturn` + `.dying.returning`), so hold this beat long enough for the ~0.34s
 *  pull-home + the collapse to read in the unit's own slot — otherwise the base beat hold unmounts the body
 *  mid-pull and the return is cut. Only when the SHOWN beat contains the impact attacker's death; the Rise
 *  case already gets a (larger) consequence lead, so the caller takes the max.
 *
 *  Two figures, because the two `returning` variants have different CSS timelines (see styles.css):
 *   - **Deathrattle** (`.dying.dr.returning`): the skull fires at `landed` and needs ~0.38s to pop+burst before
 *     the slot may reflow → fade 0.6s→0.92s, collapse 0.72s→1.04s. Hold must cover 1.04s.
 *   - **Plain** (`.dying.returning`): nothing to read after landing, so the fade starts AS IT LANDS →
 *     fade 0.36s→0.68s, collapse 0.48s→0.80s. Holding the DR figure here parked a landed, fully-faded card
 *     for ~250ms of dead air on every ordinary trade. */
const PULL_HOME_HOLD_DR = 1050;   // ms (pre-speed): pull-home + skull read + the soft fade at home (collapse ends ~1.04s)
// NB leads are ADDED to the base hold, so this is 500 + 550 = 1050ms after contact. A plain attacker death
// fires NO Pixi FX (burstDeathAuras is gated on isRise, the skull on hasDR) — unlike the Rise/DR cases there
// is no debris to outlive the fade. Its collapse ends at 800ms, so the binding constraint is the 1000ms
// deathFloat over the body, not the animation. Was 850 (⇒1350ms, ~350ms of dead air past the float).
const PULL_HOME_HOLD_PLAIN = 550;
function pulledHomeAttackerHold(
  shown: Moment | undefined,
  attackerUid: string | null,
  events: CombatEvent[],
  cardIds: Map<string, string>,
): number {
  if (!shown || !attackerUid) return 0;
  for (let i = shown.start; i < shown.end; i++) {
    const e = events[i];
    if (e?.type === 'death' && e.target === attackerUid) {
      const hasDR = !!CARD_INDEX[cardIds.get(attackerUid) ?? '']?.effects?.some(isEchoEffect);
      return hasDR ? PULL_HOME_HOLD_DR : PULL_HOME_HOLD_PLAIN;
    }
  }
  return 0;
}

// ── PROJECTILE-DELIVERED ECHO (Fel Spikes) ──────────────────────────────────────────────────────────────
// A `launchOnDeath` binding (see `choreo/bindings`) fires its spike VOLLEY from the dying body a beat before
// its Echo damage lands, and the damage beat is HELD (a travel lead) so the numbers/health/kills land when the
// spikes connect. These three pure helpers answer the questions the death handler + the beat clock ask.

/** The ms into `defId` at which its impact reaches the TARGET — the largest `at` among its target-anchored
 *  layers. Drives the damage beat's travel lead, derived from the def so retuning the beam keeps them in sync.
 *  0 if the def has no target layers (nothing to wait for). */
export function projectileImpactMs(defId: string): number {
  const def = getDef(defId);
  if (!def) return 0;
  if (def.marks) return def.marks.impactMs ?? 0;
  let at = 0;
  for (const l of def.layers) if (l.anchor === 'target') at = Math.max(at, l.at ?? 0);
  return at;
}

/** Every `wave` that `dyingUid` sprays after `startIdx` (up to `endIdx`, exclusive), each with the distinct
 *  units it struck (damaged OR ward-blocked). A `dmg` carries its source; a `shield` (ward pop) belongs to the
 *  wave by its shared wave id. Golden Fel Spikes sprays twice → two entries, in order; a normal one → a single
 *  entry. `endIdx` bounds the scan to ONE trigger burst — a death-fired spray scans to the end (the body sprays
 *  once), but a forced trigger (Echohorn, alive) fires repeatedly, so each rally passes the NEXT rally as its
 *  `endIdx` to claim only its own waves. */
export function echoWaves(events: CombatEvent[], dyingUid: string, startIdx: number, endIdx: number = events.length): { uids: string[]; wave: number }[] {
  const mine = new Set<number>();
  for (let j = startIdx + 1; j < endIdx; j++) {
    const ev = events[j];
    if (ev?.wave !== undefined && ev.type === 'dmg' && ev.source === dyingUid && runeOfHit(ev) === null) mine.add(ev.wave); // not its Hellfire or Tyrant hits
  }
  if (mine.size === 0) return [];
  const byWave = new Map<number, { uids: string[]; seen: Set<string> }>();
  const order: number[] = [];
  for (let j = startIdx + 1; j < endIdx; j++) {
    const ev = events[j];
    if (ev?.wave === undefined || !mine.has(ev.wave)) continue;
    if (ev.type !== 'dmg' && ev.type !== 'shield') continue;
    const t = ev.target;
    if (typeof t !== 'string') continue;
    let entry = byWave.get(ev.wave);
    if (!entry) { entry = { uids: [], seen: new Set() }; byWave.set(ev.wave, entry); order.push(ev.wave); }
    if (!entry.seen.has(t)) { entry.seen.add(t); entry.uids.push(t); }
  }
  return order.map((w) => ({ uids: byWave.get(w)!.uids, wave: w }));
}

/** How many DISTINCT units the wave `wave` of `dyingUid`'s spray dealt actual DAMAGE to — i.e. a `dmg` event, so
 *  a damage number fires. Ward-absorbed strikes (a `shield` pop, no number) are excluded on purpose. The land cue
 *  gates on this being > 0 — one play per volley, silent for a fully ward-absorbed one (owner ask 2026-08-22).
 *  Same `[startIdx, endIdx)` bounds as {@link echoWaves}. */
export function echoWaveDamagedCount(events: CombatEvent[], dyingUid: string, wave: number, startIdx: number, endIdx: number = events.length): number {
  const seen = new Set<string>();
  for (let j = startIdx + 1; j < endIdx; j++) {
    const e = events[j];
    if (e?.type === 'dmg' && e.wave === wave && e.source === dyingUid && typeof e.target === 'string') seen.add(e.target);
  }
  return seen.size;
}

/**
 * A beat of stillness before a PARKED attacker commits its swing (owner ask 2026-09-01).
 *
 * Returns 0 unless `next` carries the parked attacker's own damage — so an ordinary swing, and every beat of
 * the Echo in between, are untouched. `parkedCommitRef` is written by the park and cleared by its release.
 */
function parkedCommitLead(next: Moment, events: CombatEvent[]): number {
  const held = parkedCommitRef.uid;
  if (!held) return 0;
  for (let i = next.start; i < next.end; i++) {
    // Its non-wave `dmg`, OR its blow absorbed by the defender's Ward — a `shield` is a landed strike too
    // (the 2026-09-16 freeze: a Warded strike had no `dmg`, so the park was never released).
    if (ownStrikeAt(events, i, held, parkedCommitRef.defender)) return PARKED_COMMIT_LEAD_MS;
  }
  return 0;
}

/** How long a parked attacker sits still after its Echo finishes, before its own swing lands. */
const PARKED_COMMIT_LEAD_MS = 260;

/** Who is currently parked, for `parkedCommitLead`. Module-scoped so the lead helper can sit beside its
 *  siblings instead of the beat effect threading a ref through every one of them. */
const parkedCommitRef: { uid: string | null; defender: string | null } = { uid: null, defender: null };

/**
 * What a PARKED swing's contact does — bound at RESUME time (see the beat clock), read by the lunge's
 * `onParkedContact`. Null while nothing is resuming, so a stray contact (a timeline replayed by a seek) is inert.
 */
const parkedContactRef: { current: (() => void) | null } = { current: null };

/** If the resumed strike's contact never fires — a timeline gutted by an earlier kill plays as an empty shell
 *  — the clock still advances after this long (ms at 1× speed), so a park can never stall the fight. Longer
 *  than any strike drive (130–190 ms) plus its rebound, so a real contact always wins. */
const PARKED_RESUME_FALLBACK_MS = 900;

/** How many TICKS the hit-reaction beat wave `wave` (its contiguous slice, found from `from`) splits off plays as, or 0
 *  when it splits off none. The same predicates the compiler uses (`hitReactionStart`, `chainTickCount`), so the volley
 *  schedule and the moment list agree (R-DEMON-DMG-BEATS-02). */
function waveHitReactionTicks(events: CombatEvent[], wave: number, from: number): number {
  let a = -1;
  for (let j = Math.max(0, from); j < events.length; j++) if (events[j]?.wave === wave) { a = j; break; }
  if (a < 0) return 0;
  let b = a;
  while (b < events.length && events[b]!.wave === wave) b++;
  const split = hitReactionStart(events, a, b);
  return split > a ? chainTickCount(events, split, b) : 0;
}

/** The card's `damage` binding for the ECHO-SPRAY launch paths. Null for a minion whose hits launch through the thrown-hit
 *  channel instead (Backdraft, `runeHits.ts`), so one hit never throws two spikes. */
const echoSprayBinding = (cardId: string | undefined): ReturnType<typeof bindingFor> =>
  (throwsThroughHits(cardId) ? null : bindingFor(cardId ?? null, 'damage'));

/**
 * A FORCED Echo spray with NO launch signal (R-ECHO-LAUNCH-01, bug d3a682a6). Rune of the Herald ("Start of Combat:
 * trigger all your Echoes") fires the Echo of a LIVING body straight from the rune: the log carries the rune's
 * `questTrigger` and then the spray's waves, with no `death` of the sprayer and no `rally` targeting it. Those are the
 * only two places a `launchOnDeath` volley (Fel Spikes) used to launch, so the spikes never flew, while the damage
 * beat still claimed and hid the stock hit burst: the spray landed with no animation at all.
 *
 * Returns the sprayer, its def and the end of this burst (exclusive) when `next` OPENS such a spray, or null. A
 * continuation of a spray already under way (the event before `next` belongs to one of the sprayer's waves, e.g. a
 * golden second pass after its reaction beat), a spray some death or rally already launched, and a sprayer that has
 * died (its death path owns its volleys) all return null, so no volley is ever thrown twice.
 */
export function unsignalledEchoLaunch(
  shown: Moment | undefined,
  next: Moment,
  events: CombatEvent[],
  cardIds: Map<string, string>,
): { src: string; def: string; endIdx: number } | null {
  if (!shown || next.primary.wave === undefined) return null;
  let src: string | null = null;
  for (let i = next.start; i < next.end; i++) {
    const ev = events[i];
    if (ev?.type === 'dmg' && ev.wave !== undefined && typeof ev.source === 'string' && runeOfHit(ev) === null) { src = ev.source; break; }
  }
  if (!src) return null;
  const binding = echoSprayBinding(cardIds.get(src));
  if (!binding?.launchOnDeath) return null;
  const srcWaves = new Set<number>();
  for (const ev of events) if (ev.type === 'dmg' && ev.wave !== undefined && ev.source === src) srcWaves.add(ev.wave);
  const before = events[next.start - 1];
  if (before?.wave !== undefined && srcWaves.has(before.wave)) return null; // a later pass of a spray under way
  // The latest launch signal for this sprayer before `next`: a death (the body is gone, its death path owns every
  // volley it throws) or a rally whose burst has not yet sprayed (the rally path launched it).
  for (let i = next.start - 1; i >= 0; i--) {
    const ev = events[i];
    if (ev?.type === 'dmg' && ev.wave !== undefined && ev.source === src) break; // an earlier, finished burst
    if ((ev?.type === 'rally' || ev?.type === 'echoAgain') && ev.target === src) return null;
  }
  for (let i = 0; i < next.start; i++) {
    const ev = events[i];
    if (ev?.type === 'death' && ev.target === src) return null;
  }
  let endIdx = next.start;
  while (endIdx < events.length) {
    const w = events[endIdx]!.wave;
    if (w === undefined || !srcWaves.has(w)) break;
    endIdx++;
  }
  return { src, def: binding.def, endIdx };
}

/** The travel lead (ms, 1× speed) to HOLD before `next` when it is a `launchOnDeath` Echo damage wave whose
 *  spray was launched from a death in `shown` — so the wave's damage lands as the spikes connect. 0 otherwise. */
export function echoDeliveryLead(shown: Moment | undefined, next: Moment, events: CombatEvent[], cardIds: Map<string, string>, atkUid: string | null = null): number {
  if (!shown || next.primary.wave === undefined) return 0; // not a wave beat
  // The sprayer = the source of the wave's damage (scanned, so a leading ward pop doesn't hide it).
  let src: string | null = null;
  for (let i = next.start; i < next.end; i++) {
    const ev = events[i];
    if (ev?.type === 'dmg' && typeof ev.source === 'string' && runeOfHit(ev) === null) { src = ev.source; break; }
  }
  if (!src) return 0;
  const binding = echoSprayBinding(cardIds.get(src));
  if (!binding?.launchOnDeath) return 0;
  // FIRST volley — the sprayer DIED in `shown`, so its spikes launched from there. Hold until THIS spike
  // connects (launch + beam travel + a read buffer). Each LATER volley lands as ITS OWN spike connects (the
  // subsequent branch below), so the victim's number CLIMBS one spike at a time (4, then 8). The victim stays
  // on the board through the whole spray (the engine defers its death), and all the deferred deaths resolve
  // together AFTER the last volley in their own step (owner ask 2026-08-20: aggregate per fire, resolve after).
  for (let i = shown.start; i < shown.end; i++) {
    const e = events[i];
    // The spray LAUNCHED in `shown` — either the sprayer DIED there (death-fired: hold the full skull→spray
    // gap) or a forced trigger (Echohorn's Rally, sprayer still alive: a shorter launch gap, no skull to read,
    // so a golden/Sylus-multiplied burst's waves come faster one after another). Both throw the spike from that
    // beat, so hold until it connects; the number climbs per wave exactly like a death-fired spray per pass.
    // A sprayer that died on its own swing is pulled home first and launches from there, so its hold covers that too.
    if (e?.type === 'death' && e.target === src) return (src === atkUid ? PULL_HOME_MS : 0) + ECHO_LAUNCH_DELAY_MS + impactReadMs(binding.def);
    if (e?.type === 'rally' && e.target === src) return rallyLaunchDelayMs(shown) + impactReadMs(binding.def);
    // SYLUS'S REPEAT (R-SYLUS-ECHO-AGAIN-01): the spikes leave as the ring closes.
    if (e?.type === 'echoAgain' && e.target === src) return ECHO_AGAIN.payout + impactReadMs(binding.def);
  }
  // A forced Echo with no launch signal (Rune of the Herald): the volley launches from the living body as `shown`
  // plays (see the cue effect), exactly like a rally-forced one, so hold for the same launch + travel.
  if (unsignalledEchoLaunch(shown, next, events, cardIds)) return ECHO_RALLY_LAUNCH_DELAY_MS + impactReadMs(binding.def);
  // After the previous volley's REACTION beat (R-DEMON-DMG-BEATS-01): hold until its tendrils have read; the spike
  // schedule (`scheduleEchoVolleys`) was pushed back by the same amount, so this volley still lands on its spike.
  if (shown.hitReaction) return reactionChainMs(shown.ticks ?? 1);
  // A SUBSEQUENT volley of the same spray (the sprayer died in an EARLIER beat): its spike connects one
  // pass-gap after the previous one, so hold that long — the number climbs by this volley's amount as it lands.
  return ECHO_PASS_GAP_MS;
}

/** Delay (ms, 1× speed) from the Echo SKULL to its spike volley launching — a beat so the skull reads on its own
 *  before the spray begins (owner ask 2026-08-21: widen the skull→spray gap). Slides the whole spray (launch +
 *  the numbers that trail it) later as one; travel, impact buffer and climb spacing are unaffected. */
const ECHO_LAUNCH_DELAY_MS = 400;
/** After a Red Rake's last cut lands, this long (ms at 1x) before the next beat: the hit is seen before anything answers it. */
const RAKE_READ_MS = 90;
/** Delay (ms, 1× speed) from a FORCED Echo trigger (Echohorn's Rally) to its spike volley launching. Shorter
 *  than the death path's skull gap — a rally has no skull to read, and a golden Echohorn / Sylus can fire the
 *  Echo several times, so each rally-fired wave launches sooner and the waves come faster one after another
 *  (owner ask 2026-08-21: speed up the gap between each wave). */
const ECHO_RALLY_LAUNCH_DELAY_MS = 120;
/** From a beat's rally to the volley it throws. The swing's own beat has already shown the signal during its wind-up, so the
 *  volley follows the park. A LATER trigger of the same swing (Sylus, Gilded) is its own `rally` beat whose signal starts
 *  with it, so it waits as long as the first one did: every trigger reads the same, the last included (R-ECHO-LAUNCH-02). */
export const rallyLaunchDelayMs = (beat: Moment): number =>
  ECHO_RALLY_LAUNCH_DELAY_MS + (beat.primary.type === 'rally' ? RALLY_PAUSE_MS - RALLY_PULSE_READ_MS : 0);
/** Gap (ms, 1× speed) between a GOLDEN Fel Spikes' two sprays, so the volley reads as two quick taps rather
 *  than one merged cascade (owner report 2026-08-20). */
const ECHO_PASS_GAP_MS = 240;
/** Hold (ms, 1× speed) past the beam's target `at` before the number tallies. Small, so the number lands as the
 *  impact burst reaches its BRIGHTEST frame rather than its very first one — the tally then reads in sync with
 *  the strike's visual peak instead of finishing a touch ahead of it (owner 2026-08-21). Was 150 (number landed
 *  well after the blast, back when a landing number could KILL a unit early); the number only CLIMBS now. */
const ECHO_IMPACT_BUFFER_MS = 80;
/** From a volley's launch to its damage number. The fel skewer strikes at full force in one frame, so its number lands
 *  with it (R-FEL-SKEWER-01); every other volley builds to its peak over the buffer. */
const impactReadMs = (defId: string): number => projectileImpactMs(defId) + (defId === 'fel-skewer' ? 0 : ECHO_IMPACT_BUFFER_MS);
/** How long a dying attacker takes to get home, where its Echo launches from (`runRiseReturn`: 0.1 s wait + 0.24 s pull). */
const PULL_HOME_MS = 340;

/** The fel skewer's crystals shrink when one volley throws more than two, so a full board stays readable
 *  (R-FEL-SKEWER-01). Every other volley def keeps its authored size. */
export const volleyScale = (defId: string, targets: number): number => (defId === 'fel-skewer' && targets > 2 ? 0.72 : 1);

/** The fel skewer plays at the combat speed, because its number's wait is divided by it: they still land together at 3x. */
export const volleySpeed = (defId: string, combatSpeed: number): number => (defId === 'fel-skewer' ? combatSpeed : 1);

/** Where the burst a rally at `at` triggers on `src` ends (exclusive): the next rally to it, its death, or the next attack.
 *  Whatever `src` sprays after that has its own launch. The LAST rally used to run to the end of the fight, so it also
 *  threw the volley Fel Spikes throws when it dies later (owner 2026-12-17: "the second double fires quickly"). */
function rallyBurstEnd(events: CombatEvent[], at: number, src: string): number {
  for (let j = at + 1; j < events.length; j++) {
    const n = events[j];
    if (n?.type === 'attack' || ((n?.type === 'rally' || n?.type === 'death' || n?.type === 'echoAgain') && n.target === src)) return j;
  }
  return events.length;
}

/** The forced Echo volleys a beat's rallies throw (Echohorn's Rally, Hawkus), one per rally to a sprayer, each bounded to
 *  its own burst so no volley is ever thrown twice (R-ECHO-LAUNCH-02). */
export function ralliedVolleys(beat: Moment, events: CombatEvent[], cardIds: Map<string, string>): Array<{ def: string; src: string; at: number; endIdx: number }> {
  const out: Array<{ def: string; src: string; at: number; endIdx: number }> = [];
  for (let i = beat.start; i < beat.end; i++) {
    const e = events[i];
    if (e?.type !== 'rally' || typeof e.target !== 'string') continue;
    const binding = echoSprayBinding(cardIds.get(e.target));
    if (!binding?.launchOnDeath) continue;
    out.push({ def: binding.def, src: e.target, at: i, endIdx: rallyBurstEnd(events, i, e.target) });
  }
  return out;
}

/** What a PARKED swing throws as it parks, and how long the next beat waits for it (R-ECHO-LAUNCH-02). The wait is the
 *  volley's own launch + flight, so the number lands with the hit. No volley = no wait. */
export function parkedVolleys(cur: Moment, next: Moment | undefined, events: CombatEvent[], cardIds: Map<string, string>): { volleys: Array<{ def: string; src: string; at: number; endIdx: number }>; lead: number } {
  const volleys = ralliedVolleys(cur, events, cardIds);
  const forced = next ? unsignalledEchoLaunch(cur, next, events, cardIds) : null;
  if (next && forced) volleys.push({ def: forced.def, src: forced.src, at: next.start - 1, endIdx: forced.endIdx });
  return { volleys, lead: next && volleys.length > 0 ? echoDeliveryLead(cur, next, events, cardIds) : 0 };
}

/** Schedule the spike volley(s) a dying `launchOnDeath` unit throws: one per `echoWaves` wave, each launched a
 *  breath after the skull (`ECHO_LAUNCH_DELAY_MS`), and each golden pass a `ECHO_PASS_GAP_MS` after the last so
 *  two sprays read as two taps. Anchors resolve at FIRE time (inside the timer) so a pulled-home attacker's
 *  moved rect is honoured and the still-visible body is the launch point. `register` receives each timer id for
 *  the caller's cleanup. */
function scheduleEchoVolleys(defId: string, dyingUid: string, startIdx: number, events: CombatEvent[], speed: number, register: (id: number) => void, endIdx?: number, launchDelayMs: number = ECHO_LAUNCH_DELAY_MS, contacts?: Map<number, number>): void {
  if (!canPlayDefs()) return;
  const s = speed > 0 ? speed : 1;
  const impactMs = projectileImpactMs(defId);
  // A volley whose hits fired an `ownBeat` reaction (R-DEMON-DMG-BEATS-01: Rad Rachel / Ruinous Lord / Todd) is
  // followed by that reaction's own beat, so the NEXT volley's damage beat comes `LEAD + READ` after it instead of
  // one pass gap (see `echoDeliveryLead`). Each later spike is pushed back by that difference so it still connects
  // on its own damage beat.
  // The shift is the reaction beat's REAL length (`reactionChainMs` of its tick count), the same number the beat clock
  // holds it for, so a long chain pushes the next spike back exactly as far as it pushes the next volley's beat.
  let reactionShift = 0;
  echoWaves(events, dyingUid, startIdx, endIdx).forEach((wv, w) => {
    const shiftNow = reactionShift;
    const reactTicks = waveHitReactionTicks(events, wv.wave, startIdx);
    if (reactTicks > 0) reactionShift += HIT_REACTION_LEAD_MS + reactionChainMs(reactTicks) - ECHO_PASS_GAP_MS;
    // Did THIS wave deal any actual damage (a number fires)? Gates the land cue — a fully ward-absorbed volley
    // (only `shield` pops, no number) stays silent (see `echoWaveDamagedCount`).
    const dealtDamage = echoWaveDamagedCount(events, dyingUid, wv.wave, startIdx, endIdx) > 0;
    contacts?.set(wv.wave, performance.now() + (launchDelayMs + w * ECHO_PASS_GAP_MS + shiftNow + impactReadMs(defId)) / s);
    const fire = (): void => {
      // ONE launch cue per volley, fired the instant the projectile pixi launches — not per target.
      sfx.felSpikeEcho();
      wv.uids.forEach((uid, k) => {
        const a = anchorsForUnits(dyingUid, uid);
        if (a) playDef(defId, a, { uids: { source: dyingUid, target: uid }, index: k, scale: volleyScale(defId, wv.uids.length), speed: volleySpeed(defId, s) });
      });
    };
    const delay = (launchDelayMs + w * ECHO_PASS_GAP_MS + shiftNow) / s;
    if (delay <= 0) fire();
    else register(window.setTimeout(fire, delay));
    // Land cue: ONE play per volley, timed to when its spikes CONNECT (launch + beam travel), only if the volley
    // dealt damage.
    if (dealtDamage) {
      const landDelay = delay + impactMs / s;
      if (landDelay <= 0) sfx.felSpikeEchoLand();
      else register(window.setTimeout(() => sfx.felSpikeEchoLand(), landDelay));
    }
  });
}

// ── RUNE SPIKES (R-RUNE-SPIKE-FX-01, owner 2026-11-13: "for pitchforks and other similar runes/effects, use the fel
// spikes animation") ──────────────────────────────────────────────────────────────────────────────────────────────
// A rune's own hits (Pitchforks, Imp Legion, Hellfire, Wildfire: `choreo/channels/runeHits.ts`; Mirror Sheen has
// its own, `choreo/channels/wardFlights.ts`) play their `launchOnDeath` binding the way Fel Spikes' forced Echo does: the volley LAUNCHES as the beat before the
// hits plays (the rune's trigger beat, or the swing that carries it) from the body the rune names, and the hit beat
// is held for the spike's travel (`runeSpikeLead`, which REPLACES the base hold the way `echoDeliveryLead` does), so
// each number lands as its spike connects. A whole volley (Hellfire / Wildfire hit every enemy) is ONE spray: one
// launch cue, one spike per target thrown together, one landing cue. Nothing stacks: each volley is its own beat.

/** Delay (ms, 1x speed) from the rune's trigger beat to its spikes launching: Fel Spikes' forced-Echo timing. */
const RUNE_SPIKE_LAUNCH_DELAY_MS = ECHO_RALLY_LAUNCH_DELAY_MS;

/** One thrown volley: who it strikes and what draws it (a def, or a hand-built scene in its place). */
type RuneVolley = RuneHitGroup & { def: string; scene?: ThrownScene };
/** When a volley connects, from its launch (ms, 1x speed). */
const volleyImpactMs = (v: RuneVolley): number => (v.scene ? THROWN_IMPACT_MS[v.scene] : projectileImpactMs(v.def));

/** The rune hits in `next` whose binding launches early (`launchOnDeath`), each with its def. Empty for almost every
 *  moment (the cheap `hasRuneHit` scan first). */
export function boundRuneVolleys(next: Moment, events: CombatEvent[]): RuneVolley[] {
  if (!hasRuneHit(next, events)) return [];
  const out: RuneVolley[] = [];
  for (const g of runeHitsIn(next, events)) {
    if (g.runeId === WARD_FLIGHT_RUNE) continue; // its tendril starts on the Ward's break (`wardFlights.ts`)
    const b = bindingFor(g.runeId, 'damage');
    if (b?.launchOnDeath && g.targets.length > 0) out.push({ ...g, def: b.def, ...(b.scene && b.scene !== 'gasket' ? { scene: b.scene } : {}) });
  }
  return out;
}

/** The hold (ms, 1x speed) before `next` when it carries rune spikes launched a beat early: launch + travel + the
 *  same read buffer Fel Spikes uses. 0 when it carries none. */
export function runeSpikeLead(next: Moment, events: CombatEvent[]): number {
  let impact = -1;
  // A scene's impact IS its brightest frame, so its number needs no read buffer after it.
  for (const v of boundRuneVolleys(next, events)) impact = Math.max(impact, volleyImpactMs(v) + (v.scene ? 0 : ECHO_IMPACT_BUFFER_MS));
  return impact < 0 ? 0 : RUNE_SPIKE_LAUNCH_DELAY_MS + impact;
}

/** Where each rune-effect SOURCE stood as it died (a viewport rect), for a volley that launches after its body has
 *  left the board. Written only for a dying body a later rune trigger names (`from`), dropped once its volley fires
 *  or the combat resets, so it stays a handful of entries. */
const runeSourceRects = new Map<string, { left: number; top: number; width: number; height: number }>();

/** At a beat with deaths: remember the rect of every dying body that a rune trigger shortly after names as its
 *  source (one rect read per such death, none otherwise). */
function rememberRuneSourceRects(beat: Moment, events: CombatEvent[], findEl: (uid: string) => Element | null): void {
  if (runeSourceRects.size > 32) runeSourceRects.clear(); // a bound, never a leak across fights
  for (let i = beat.start; i < beat.end; i++) {
    const e = events[i];
    if (e?.type !== 'death') continue;
    for (let j = i + 1; j < Math.min(events.length, i + 80); j++) {
      const t = events[j];
      if (t?.type !== 'questTrigger' || t.from !== e.target) continue;
      // Its SLOT (`layoutRectOf`), not where a lunge left it: a body that died mid-swing still throws from its own place.
      const el = findEl(e.target);
      const r = el ? layoutRectOf(el) : null;
      if (r && r.w > 0) runeSourceRects.set(e.target, { left: r.cx - r.w / 2, top: r.cy - r.h / 2, width: r.w, height: r.h });
      break;
    }
  }
}

/** Throw each rune volley: one launch cue per volley, one spike per struck unit from the volley's source body (on the
 *  struck unit itself when the source has already left the screen: the spike still bursts where it lands), and one
 *  landing cue timed to the connect when the volley dealt damage. Anchors resolve at FIRE time. */
function scheduleRuneSpikes(volleys: RuneVolley[], speed: number, register: (id: number) => void, windupMs = 0): void {
  if (!canPlayDefs() || volleys.length === 0) return;
  const s = speed > 0 ? speed : 1;
  for (const v of volleys) {
    // On a swing (Hellfire) the hits wait for the whole wind-up, so the volley leaves late enough to land as it ends.
    const delay = Math.max(RUNE_SPIKE_LAUNCH_DELAY_MS, windupMs - volleyImpactMs(v)) / s;
    const fire = (): void => {
      sfx.felSpikeEcho();
      // A source that already left the board (Wildfire's dead enemy, a dead Demon's Hellfire) throws from where it
      // stood: its rect was remembered as it died (`rememberRuneSourceRects`).
      const gone = v.from ? runeSourceRects.get(v.from) : undefined;
      if (v.scene) { throwScene(v.scene, v.from, v.targets, gone, s); return; } // R-FELFIRE-FX-01
      v.targets.forEach((uid, k) => {
        const live = v.from ? anchorsForUnits(v.from, uid) : null;
        const a = live ?? (gone ? anchorsFromRectToUnit(gone, uid) : null) ?? anchorsForUnits(uid, uid);
        if (a) playDef(v.def, a, { uids: { source: v.from ?? uid, target: uid }, index: k });
      });
    };
    register(window.setTimeout(fire, delay));
    if (v.damaged > 0) register(window.setTimeout(() => sfx.felSpikeEchoLand(), delay + volleyImpactMs(v) / s));
  }
}

/**
 * The combat-replay engine, decoupled from layout. Folds `combat`'s event log into a
 * beat-by-beat animation: `active` gates whether the clock is ticking (so the caller
 * can hold on a "shop closing / enemies arriving" intro before the fight starts), and
 * `findEl` resolves a unit's live DOM node for measuring lunges + projectile bolts
 * (so the same engine works in any layout). The UI only *replays* — it never computes
 * the outcome (that's `simulate()`).
 */
export function useCombatReplay(
  combat: CombatResult | null | undefined,
  opts: { active: boolean; findEl: (uid: string) => Element | null; combatSpeed?: number; paused?: boolean; rampEnabled?: boolean },
): CombatReplay {
  const { active, findEl, paused = false, rampEnabled = false } = opts;
  /**
   * LAST-KNOWN slot rect per unit uid, refreshed every beat.
   *
   * Source-anchored FX (Ruby Power, spell power, proc crits) resolve their anchor through `findEl`, which
   * only sees LIVING units. A proc fired by a DYING body — Parting Cry replaying its own Shout as it dies —
   * therefore had no element by the time the beat rendered, so the effect bailed and nothing was drawn even
   * though the gain applied (owner report 2026-08-17: Deepvein Tender's +1 Health showed no Ruby flourish).
   * Keeping the previous beat's rect gives those procs somewhere to land.
   */
  const lastRectRef = useRef(new Map<string, { cx: number; cy: number; w: number; h: number }>());
  /** The repeat Drakko's heart last beat for (its event index): a pause in the same wait never beats it twice. */
  const drakkoBeatAtRef = useRef(-1);
  /** The axe Gallows has in the air with no swing under it: the damage it is for (its event index), and when it lands (R-GALLOWS-AXE-01). */
  /** PICKY DRAGON (R-PICKY-SAME-AGAIN-01): what he picks between `from` and `to`, on his swing or on its own. Real ms until it is in the hand. */
  const pickFrom = (from: number, to: number, swing: Parameters<typeof playPicks>[1]): number => {
    let ms = 0;
    for (const { picks } of picksIn(events, from, to)) {
      ms = Math.max(ms, playPicks(picks.map((p) => ({ key: p.key, cell: typeCell(cardIds.get(p.from)), from: findEl(p.from) })), swing, combatSpeedRef.current));
    }
    return ms;
  };
  /** …when the last one with no swing under it is in the hand: his own attack waits for it. */
  const pickDueRef = useRef(0);
  const freeAxeRef = useRef<{ start: number; due: number } | null>(null);
  /** RED RAKE (R-FX-RED-RAKE-01): the casts of the beat on screen. `at`: when each struck minion's hit lands (wall ms from the
   *  beat's start); `until`: when the last one has landed and been read. */
  const rakeRef = useRef<{ key: string; start: number; at: Map<string, number>; until: number }>({ key: '', start: -1, at: new Map(), until: 0 });
  /** …and the repeat Chronos last drew in (R-CHRONOS-DRAW-01). */
  const chronosDrawAtRef = useRef(-1);
  // Bloom the board aura-wash for a run-wide tribe aura that rose mid-combat — the same cue the recruit phase
  // shows off `auraFxSeq`, anchored to the player's board region. `'any'` (a board-wide aura) uses the neutral
  // palette. Mirrors Recruit.fireAuraWave 1:1 so the two phases read identically (owner ask 2026-07-21).
  /** Lantern of Souls out of whoever cast it (R-FX-LANTERN-SOULS-01), or from where they fell. Real ms until each number goes up, -1 undrawn. */
  const castLantern = (caster: string, targets: readonly (Element | null | undefined)[]): number[] => {
    const was = lastRectRef.current.get(caster);
    return playLantern({ key: `fight:${caster}`, el: findEl(caster), spot: was ? { x: was.cx, y: was.cy } : null, speed: combatSpeedRef.current > 0 ? combatSpeedRef.current : 1 }, targets);
  };
  /** Front to Back's book on a minion, one clap a cast (R-FX-FRONT-TO-BACK-01). Your held copies light up only for your own side. */
  const combatBook = (spellId: string | undefined, target: string, el: Element, total: number, casts = 1): number[] | null => {
    if (!isFrontToBack(spellId)) return null;
    const mine = !frameRef.current?.enemy.some((u) => u.uid === target);
    return clapBook(el, gainsOf([total], casts), { speed: combatSpeedRef.current > 0 ? combatSpeedRef.current : 1, ...(mine ? { held: heldBooks } : {}) });
  };
  /** An Ale whose number goes up in one step, as its sword or shield lands. */
  const isWholeAle = (spellId: string | undefined): boolean => isBloodyAle(spellId) || isDefensiveAle(spellId);
  /** Bloody Ale's sword over a minion, one a cast (R-FX-BLOODY-ALE-01), poured by whoever cast it, from where they fell, or by a rune's node. */
  const combatSwords = (spellId: string | undefined, caster: string, target: string, el: Element, casts = 1): number[] | null => {
    if (!isBloodyAle(spellId)) return null;
    const his = findEl(caster), at = his ? layoutRectOf(his) : lastRectRef.current.get(caster);
    const node = at || frameRef.current?.enemy.some((u) => u.uid === target) ? null : runeNodeCentre(runeIdForBuffLabel(caster)); // only your own runes are on screen
    return raiseSword(el, { from: at ? { x: at.cx, y: at.cy } : node, speed: combatSpeedRef.current > 0 ? combatSpeedRef.current : 1, at: Array.from({ length: Math.max(1, casts) }, (_, k) => k * SWORD_AGAIN) });
  };
  /** Whichever cast plays on the minion itself: Front to Back's book, or Champion's Ale's arrow (R-FX-CHAMPION-ALE-01), poured by `caster`
   *  or from where they fell. When each cast's number goes up (real ms from now), or null: neither, or it can not be drawn. */
  const combatCast = (spellId: string | undefined, caster: string, target: string, el: Element, total: number, casts = 1): number[] | null => {
    if (!isChampionsAle(spellId)) return combatBook(spellId, target, el, total, casts);
    const body = caster === target ? null : findEl(caster)?.getBoundingClientRect(), was = caster === target ? undefined : lastRectRef.current.get(caster);
    const from = body ? { x: body.left + body.width / 2, y: body.top + body.height / 2 } : was ? { x: was.cx, y: was.cy } : null;
    return riseCard(el, { from, speed: combatSpeedRef.current > 0 ? combatSpeedRef.current : 1, at: castStarts(casts, false) });
  };
  /** Defensive Ale's shield in behind a minion, one a cast (R-FX-DEFENSIVE-ALE-01), from behind whoever cast it or a rune's own node. */
  const combatShields = (spellId: string | undefined, caster: string, el: Element, casts = 1): number[] | null => {
    if (!isDefensiveAle(spellId)) return null;
    const his = findEl(caster), at = his ? layoutRectOf(his) : lastRectRef.current.get(caster), node = at ? null : runeNodeCentre(caster);
    return flyShields({ key: `fight:${caster}`, from: at ? { x: at.cx, y: at.cy } : node, body: !node, speed: combatSpeedRef.current > 0 ? combatSpeedRef.current : 1 }, el, casts);
  };
  const fireCombatAuraWave = (tribe: string, side: 'player' | 'enemy' = 'player', lantern: string | null = null): void => {
    // GENERIC AURA-WAVE VISUAL REMOVED 2026-09-02 (owner ask: replace every stock buff cue with an authored
    // pixi effect). The run-wide tribe-aura MOMENT still fires this on the beat it rose (see the `tribeAura`
    // loop below) with the tribe in hand — so a replacement effect anchored to the board region drops straight
    // in here.
    // UNDEAD AURA (owner-authored `undead-aura-buff`, wired 2026-09-16): the same surge the recruit phase plays
    // off `auraFxSeq`, so an Undead Aura rising mid-combat (Ryme-style replays, Lantern of Souls) reads identically.
    // SOUL EDGE (R-UNDEAD-SOUL-EDGE-01, owner 2026-12-17): two blades of soul light down the rim of every Undead on the
    // side whose Aura rose, meeting at the Attack number. Either side. With no Undead of that side on screen the old
    // surge still plays for you (it is anchored to the screen, so it was never a foe's cue).
    if (tribe === 'undead') {
      if (!lantern) sfx.undeadAura(); // the owner's surge clip, exclusive — never overlaps itself
      const units = (side === 'player' ? frameRef.current?.player : frameRef.current?.enemy) ?? [];
      const els = units.filter((u) => isUndeadCard(cardIds.get(u.uid))).map((u) => findEl(u.uid));
      if (lantern) { castLantern(lantern, els); return; }
      const drawn = soulEdges(els, combatSpeedRef.current > 0 ? combatSpeedRef.current : 1);
      const yours = side === 'player';
      if (drawn === 0 && yours && canPlayDefs()) playDef('undead-aura-buff', { camera: { x: window.innerWidth / 2, y: window.innerHeight / 2 } });
    }
  };
  // User-controlled replay speed (in-combat slider). 1 = the tuned default; >1 faster, <1 slower. Every
  // beat delay / float lifetime / final hold is divided by it, and each lunge is timeScaled to match.
  const combatSpeed = opts.combatSpeed && opts.combatSpeed > 0 ? opts.combatSpeed : 1;
  // Slide onDamaged buffs (Target Dummy et al.) to the tail of their clash so a +N stat gain never splits the
  // impact — the whole exchange lands at its real values, then the buff floats. Presentation-only; the sim
  // event log is untouched (see deferClashBuffs). Both `beats` below AND `computeFrame` fold THIS array —
  // `computeFrame` needs the ordered EVENTS on their own (not just the compiled moments), so `replayOrder` is
  // still called here directly rather than only through `replayBeats`.
  // …then hold every Avenge payoff beat until AFTER the death cascade's summons deploy (deferAvengeAfterSummons):
  // a multi-death clash or a deferred attack-on-summon token would otherwise show the Avenge (a buff pulse, a
  // coin burst) before the token pops in. Composed on the clash-normalized copy; both folds see THIS array.
  // Both transforms live in `replayOrder` — the single source of truth for this ordering, so anything (like
  // the proc harness's `scanProcs`) that computes a moment index for `seekTo` folds the SAME array and can't
  // silently address a different moment than the one the replay is actually showing.
  const events = useMemo(() => replayOrder(combat?.events ?? []), [combat]);
  /** Whose Avenge goes off on which death (R-FX-AVENGE-FIST-01), read once per fight. */
  const avengePlan = useMemo(() => (combat ? planAvenges(events, combat.initial) : []), [combat, events]);
  // Duos: the part of the log that is MY board's, for everything that draws MY hand (R-DUOS-HAND-OWN-01).
  const ownHand = useMemo(() => ownHandRange(events, combat?.duosMember), [events, combat?.duosMember]);
  // Moments are Beat-shaped (choreographer phase 1): identical grouping to the old buildBeats (equivalence-
  // tested), now carrying stepGroups for later phases. buildBeats itself remains only as the test oracle.
  // `replayBeats` folds `compileMoments(replayOrder(events))` as ONE definition — see its doc comment for why
  // that composition, not `replayOrder` alone, is the seam the proc harness must also call.
  const beats = useMemo(() => {
    const list = replayBeats(combat?.events ?? []);
    if (!combat) return list;
    // …and the moments of a Spin Whip are marked, so the clock can pace them to its needles (R-SPINETAIL-WHIP-01).
    const cards = new Map(fightBodies(combat).map((b) => [b.uid, b.cardId] as const));
    return tagWhipBeats(list, combat.events, (uid) => cards.get(uid));
  }, [combat]);
  const [beatIdx, setBeatIdx] = useState(0);
  // Reset the replay index the instant a new combat arrives — DURING RENDER, not in the `[combat]` effect
  // below. A set-function called during render is applied by React BEFORE it commits or renders children, so
  // the FIRST committed render of a new fight already has `beatIdx === 0`. That closes the async gap the old
  // `seenCombatRef` gate could not: the ref was written synchronously in the reset effect but `setBeatIdx(0)`
  // was async, so one render saw the ref already say "new combat" while `beatIdx` still held the PREVIOUS
  // fight's value — `processedEnd` then fell through to `events.length` and `triggeredQuests` fired every
  // trigger of the whole fight at once (the Hatchery End-Turn burst spike, owner probe 2026-08-20). Resetting
  // here makes that window impossible; the `[combat]` effect keeps the imperative cleanup (GSAP kills, roll
  // cancellation, summon-hold release) it always did.
  const [renderedCombat, setRenderedCombat] = useState(combat);
  // A Skip's fast-forward (R-SKIP-TURBO-01): the beat it eases back down for + the once-only landing callback.
  // Reset with the beat index, so it never carries into the next fight.
  const [turbo, setTurbo] = useState<null | { anchor: number; onLand?: () => void; landed?: boolean }>(null);
  /** The beat whose waiting deaths have started (`Moment.deathWaitMs`); -1 = none. */
  const [deathsPlayed, setDeathsPlayed] = useState(-1);
  const turboRef = useRef(turbo);
  turboRef.current = turbo;
  // `finished` lags `replayComplete` by a short hold (see the final-hold effect) so the FINAL beat's death animation +
  // damage float fully play before the replay reports `done` (which cleans up the dead + triggers the round-end UI).
  // Without it, the last kill was cut off mid-pop with no number.
  const [finished, setFinished] = useState(false);
  if (combat !== renderedCombat) {
    setRenderedCombat(combat);
    setBeatIdx(0);
    setTurbo(null);
    setDeathsPlayed(-1);
    // …and `done` with them (R-SKIP-DIAMOND-01, bug 2026-10-27). Left to the `[combat]` effect (`resetTo`), the FIRST
    // committed frame of every new fight still reported the PREVIOUS fight's `done: true`, which opened the End
    // Combat gate for that frame: the diamond showed "End combat" at the start of the fight, then flipped to Skip
    // for the whole replay, and a press on it was swallowed or started the exit before the fight had played.
    setFinished(false);
  }
  // Mirrors read by the rAF ramp loop WITHOUT making it a React dep (so pause / beat advance don't re-arm it).
  const beatIdxRef = useRef(0);
  beatIdxRef.current = beatIdx;
  const pausedRef = useRef(paused);
  pausedRef.current = paused;
  // Authored (base-speed) duration table for "time remaining" — O(1) per frame. Rebuilt only when the fight
  // (its beats) changes. `holdMs(next, prev, 1)` is the base-speed hold before each beat shows.
  const authored = useMemo(
    () => buildAuthoredTimeline(beats, (next, prev) => holdMs(next, prev, 1) + deathWaitHoldMs(prev, 1), getChoreoConfig().finalHold + deathWaitHoldMs(beats[beats.length - 1], 1)),
    [beats],
  );
  // Bumped by every seek. `beatIdx` alone cannot express "replay the beat you are already on": React bails
  // out of an identical setState, so no cue effect re-runs and the board just clears. Re-watching one moment
  // while tuning is the harness's whole workflow, so the nonce gives those effects something that always
  // changes. It never moves during ordinary playback, so the normal path is untouched.
  const [seekNonce, setSeekNonce] = useState(0);
  // Re-arms the FINAL HOLD (the `finished` timer) on every seek and Skip. The final-hold effect otherwise keys
  // on `replayComplete` flipping false→true, and for a ZERO-BEAT fight (an empty player board: `simulate`
  // emits no events at all) it never flips: `beatIdx` is 0 and `beats.length` is 0 before AND after a seek, so
  // `resetTo` cleared `finished` and nothing ever set it again. That was the Fight Recap's Watch replay hang
  // (owner report 2026-09-24): the arena sat on the enemy board with Skip showing, and Skip (`beatIdx =
  // beats.length`, again 0) was a no-op too. Bumping this makes both paths always reach `done`.
  const [endNonce, setEndNonce] = useState(0);
  /** The numbers and the shake, outside React state here (R-PERF-COMBAT-RENDERS-01). Stable for the life of the hook. */
  const [fx] = useState(createCombatFxStore);
  const [triggers, setTriggers] = useState<Set<string>>(new Set()); // uids whose effect just fired → medallion pulse
  // The pulse's hold, per uid, and the timers that end holds. In refs, not the effect's cleanup, so a hold outlives the
  // beat that started it — see the trigger effect for what cancelling them on every beat cost.
  //   `pulseHoldRef`   uid -> the id of its STANDING hold (a re-trigger inside the window takes a new id)
  //   `pulseTimersRef` every hold timer still pending (cleared together on a reset)
  // ONE timer per batch of uids, not one per uid (perf 2026-11-18): the units a beat pulses together are released
  // together, in one state update and one render, instead of one timer and one render of the whole screen each. A uid
  // is only released by the hold that is still its standing one, so each unit's pulse still lasts exactly as long.
  const pulseHoldRef = useRef<Map<string, number>>(new Map());
  const pulseTimersRef = useRef<Set<number>>(new Set());
  const pulseSeqRef = useRef(0);
  const holdPulses = useCallback((uids: Iterable<string>): void => {
    const batch = [...uids];
    if (batch.length === 0) return;
    const id = ++pulseSeqRef.current;
    for (const uid of batch) pulseHoldRef.current.set(uid, id);
    const t = window.setTimeout(() => {
      pulseTimersRef.current.delete(t);
      const over = batch.filter((uid) => pulseHoldRef.current.get(uid) === id);
      if (over.length === 0) return;
      for (const uid of over) pulseHoldRef.current.delete(uid);
      setTriggers((prev) => {
        let next: Set<string> | null = null;
        for (const uid of over) if (prev.has(uid)) { next ??= new Set(prev); next.delete(uid); }
        return next ?? prev;
      });
    }, 1150);
    pulseTimersRef.current.add(t);
  }, []);
  // uid → a monotonic nonce, bumped on EACH Rally fire. The nonce is used as a React `key` on the medallion
  // (see Card) so it REMOUNTS every fire and the gold pulse animation restarts — a rally unit's own Rally also
  // sets the normal trigger pulse, so `.pulsing` never leaves the element between swings and a plain class
  // re-add wouldn't replay the CSS animation (that's why the 2nd Rally in a combat pinged sound but no visual).
  const [rallyPulse, setRallyPulse] = useState<Map<string, number>>(new Map());
  const rallyNonceRef = useRef(0);
  // Watcher pulse: same nonce mechanism as rallyPulse, but for the light-blue medallion (a non-attacker
  // friendly unit that fired an effect on an attack beat). Frame pulse mirrors it for the CSS card-frame
  // bloom fallback (used only when the Pixi `watcher-pulse` def can't play — see the trigger effect below).
  const [watcherPulse, setWatcherPulse] = useState<Map<string, number>>(new Map());
  const watcherNonceRef = useRef(0);
  const [framePulse, setFramePulse] = useState<Map<string, number>>(new Map());
  const frameNonceRef = useRef(0);
  // ONE flash, used by both pulse owners: the lunge fires the attacker's opener from inside its GSAP
  // timeline, and the `rallyFx` cue fires every proc after it (owner call 2026-08-05 — the medallion pulses
  // once per proc, not once per Rally). Sharing the function is what guarantees the 2nd pulse is identical
  // to the 1st; the nonce is what makes it VISIBLE, since it keys the medallion's remount (see Card.tsx) and
  // a plain class re-add would not restart the CSS animation.
  /**
   * The "+A/+H Spell Power" narration flourish: the burst + climbing number over the source, and the held
   * spells' pop. Factored out of the beat-start loop (2026-09-01) so it reads as one body; a Shout re-fire's
   * narration rides its own fire's moment and so goes through this same loop, one fire at a time.
   *
   * PLAYER-SIDE ONLY. The `sc` narration carries no `side`, and an ENEMY spell-power source (an enemy Aeon
   * Guard) resolved to an enemy unit — so the flourish drew on the opponent's half of the board (owner report).
   * Gate on the player's uids: the initial player board plus everything the player summoned this fight.
   */
  const spellPowerNarration = useCallback((
    e: CombatEvent | undefined,
    playerUids: ReadonlySet<string>,
    study = false,
  ): void => {
    const at = spellPowerNarrationAnchor(e, playerUids);
    const speed = combatSpeedRef.current > 0 ? combatSpeedRef.current : 1;
    if (!at) {
      // An opponent's Quick Study burns over the body that cast it, and nothing of yours answers (R-FX-QUICK-STUDY-01).
      if (study && e?.type === 'sc' && e.source) playSpellEdge({ attack: 0, health: 0 }, { hand: [], by: e.source, el: findEl(e.source), fight: true, speed, study: { foe: true } });
      return;
    }
    // EDGE FIRE (R-SPELL-EDGE-FIRE-01): round the body, the hero's power (Hunch x Ancient of Death, owner 2026-09-30: never on
    // the board) or the rune that did it, and into the held spells whose printed values just moved. It fires from this beat
    // because run state does not change until the settle.
    fireSpellBuff({ attack: at.attack, health: at.health }, {
      hand: useGame.getState().run.hand, fight: true, speed, ...(study ? { study: {} } : {}),
      ...(at.kind === 'unit' ? { by: at.uid, el: findEl(at.uid) } : { by: at.kind === 'rune' ? runeFxAnchor(at.runeId) : HERO_FX_ANCHOR }),
    });
    // The printed NUMBER is not moved here: it rides `combatBuffDelta`'s fold of the same narrations over
    // `events[0, processedEnd)` (see the `fxSpellPowerPreview` bridge in Recruit). A fold is scrub-safe — a
    // skip or a re-played beat recomputes it — where accumulating per event would double-count.
  }, []);
  /** The card-frame bloom alone (nonce → remount → the animation restarts), so a Shout's owner can bloom once
   *  PER FIRE — the beat-level `sccast` flash class fires once per beat and cannot repeat within it. */
  const bloomFrame = useCallback((uid: string): void => {
    const fn = ++frameNonceRef.current;
    setFramePulse((prev) => new Map(prev).set(uid, fn));
    window.setTimeout(() => setFramePulse((prev) => { const m = new Map(prev); if (m.get(uid) === fn) m.delete(uid); return m; }), 1150);
  }, []);
  /** The light-blue WATCHER medallion + card-frame bloom on `uid` — a reaction card acting. The same pair the
   *  beat-start watcher loop fires, factored so a Shout re-fire proc can pulse its re-triggering unit at the
   *  proc's own time. */
  const pulseWatcher = useCallback((uid: string): void => {
    const wn = ++watcherNonceRef.current;
    setWatcherPulse((prev) => new Map(prev).set(uid, wn));
    window.setTimeout(() => setWatcherPulse((prev) => { const m = new Map(prev); if (m.get(uid) === wn) m.delete(uid); return m; }), 1150);
    if (watcherPixiReady(!!getDef(WATCHER_PULSE_DEF_ID), canPlayDefs())) {
      const a = anchorsForUnits(uid, uid);
      if (a) playDef('watcher-pulse', a, { uids: { source: uid, target: uid } });
    } else {
      bloomFrame(uid);
    }
  }, [bloomFrame]);
  /** The stock WHITE trigger-medallion pulse on one unit, outside the per-beat scan — the same keyed hold that
   *  scan uses (a re-fire inside the window restarts its own timer; the clear only removes the uid if this fire
   *  is still the standing one). Used as the FALLBACK when a cue that normally plays an authored def finds
   *  nothing bound (a Pummel fire with no `pummelTrigger` binding). */
  const pulseTrigger = useCallback((uid: string): void => {
    sfx.triggerPulse();
    setTriggers((prev) => new Set([...prev, uid]));
    holdPulses([uid]);
  }, [holdPulses]);
  // uid → cardId for the callbacks declared above the `cardIds` memo (kept current right after it).
  const cardIdsRef = useRef<Map<string, string>>(new Map());
  const firePulse = useCallback((uid: string): void => {
    sfx.triggerPulse();
    // EVERY Rally lights the rallier's medallion, beside whatever effect the card has of its own (R-FX-RALLY-MEDALLION-01).
    if (canPlayDefs()) {
      const a = anchorsForUnits(uid, uid);
      if (a) playDef(STOCK_TRIGGER_DEFS.rally, a, { uids: { source: uid, target: uid }, trackUnits: true, speed: combatSpeedRef.current > 0 ? combatSpeedRef.current : 1 });
      return;
    }
    const n = ++rallyNonceRef.current;
    setRallyPulse((prev) => new Map(prev).set(uid, n));
    // Cleared only if THIS fire is still the current one — a later proc's nonce must not be cancelled by an
    // earlier proc's timer, or the second pulse would vanish partway through.
    window.setTimeout(() => setRallyPulse((prev) => {
      const m = new Map(prev);
      if (m.get(uid) === n) m.delete(uid);
      return m;
    }), 1150);
  }, []);
  // uids this instance currently holds in the module store (`fx/statHold`) — the install effect below
  // releases exactly what THIS beat placed before placing the next. A uid drops off this list the moment its
  // strike is SCHEDULED (`scheduleRoll`, not when the strike actually fires — see that function's own note
  // for why the distinction is load-bearing), because from that point its delivery belongs to the roll
  // registry below, not to this beat's plain release-on-advance. See the install effect for the ordering.
  const combatHeldRef = useRef<string[]>([]);
  /** The beat arrival whose holds the install effect last placed (see its ONCE PER ARRIVAL note). */
  const installedRef = useRef<{ events: CombatEvent[]; seekNonce: number; beatIdx: number } | null>(null);
  // Task 6: every buff's strike-delay timer + the roll it hands off to, keyed by an incrementing id (not
  // uid — a target can be re-buffed before its first roll lands, so a second registration must not stomp
  // the first one's cancel). Lives for the WHOLE combat, unlike the per-beat `timers` arrays that
  // `fireBuffCasts`/`fireSelfBuffs` used to schedule this same timer into below.
  //
  // That per-beat array is cleared by the cue/windup effects' cleanup on EVERY beat advance, and beat
  // advance fires at lunge CONTACT (`runAttackExchangeCues`'s `advance()`), which routinely races the strike
  // timer close enough to lose it outright — margins of 5.3ms and 44ms measured in real fights (Task 6
  // brief). When contact wins, the strike timer is cancelled before it fires, `driveRoll` never starts, and
  // the badge's hold is delivered by the NEXT beat's install-effect release instead — a snap, not a roll.
  //
  // This registry is reachable only from `scheduleRoll` (writes) and `cancelPendingRolls` (reads/clears),
  // and `cancelPendingRolls` is called ONLY from `resetTo` below — never from the per-beat cue/windup
  // cleanups. That is HALF the fix: the beat advance can no longer cancel the strike timer outright. The
  // other half is `scheduleRoll` dropping the uid out of `combatHeldRef` at SCHEDULE time — otherwise the
  // very same beat advance still snaps the badge from a DIFFERENT angle (the install effect's own plain
  // release of `combatHeldRef` leftovers); see that function's comment for the browser trace that found it.
  const rollRegistryRef = useRef<Map<number, { uid: string; strikeTimer: number | null; cancelRoll: (() => void) | null }>>(new Map());
  const rollRegistryIdRef = useRef(0);
  // R-FINAL-CONSEQUENCES-01: the wall-clock end of every consequence presentation this replay has fired (a stat
  // roll, a summon's dust, a card coalescing into hand, a coin burst, an Avenge def), so the final hold waits out
  // whatever the last beats left running before `done` hands the fight back. See `choreo/finalHold.ts`.
  const consequenceLedgerRef = useRef(new ConsequenceLedger());
  /** Grim's masks by the log index of their Echo (R-GRIM-SKULL-01), each told when its shards land. */
  const grimPlaysRef = useRef(new Map<number, SkullHandle>());
  /** Jensen & Fi's gifts by the log index of their blast (R-JENSEN-GIFT-01), each told when the killer goes. */
  const giftPlaysRef = useRef(new Map<number, GiftHandle>());
  /** What an Overflow is paying out, by Echo (R-SQUATIMUS-WRAITHS-01): its times, and when they started (performance.now). */
  const payoutPlaysRef = useRef(new Map<number, { plan: WraithPlan; born: number }>());
  /** Spinetail's whips this fight, by his uid: the fire that is playing, and whether its hits have been shown (R-SPINETAIL-WHIP-01). */
  const whipPlaysRef = useRef(new Map<string, { plan: WhipPlan; born: number; hits: boolean }>());
  // Combat-lifetime timers for a dying unit's Echo spike VOLLEYS (Fel Spikes). Each spray is launched from the
  // death beat but its later volleys fire whole beats later (one `ECHO_PASS_GAP_MS` apart), AFTER the replay has
  // advanced past the death beat — so they CANNOT live in the per-beat `timers` array, which the cue effect's
  // cleanup clears on every beat advance (that silently dropped a gilded+Sylus spray's 3rd/4th volleys). Kept
  // here instead, cleared ONLY on reset/seek (`cancelPendingRolls`), so every volley fires but a scrub cancels
  // the ones still pending.
  const echoVolleyTimersRef = useRef<number[]>([]);
  /** Which fight, seek and beat Sunmane's arcs were last synced to (R-FX-SUNMANE-WAVE-01): a jump rebuilds them. */
  const sunArcSyncRef = useRef<{ events: readonly CombatEvent[] | null; seek: number; beat: number }>({ events: null, seek: 0, beat: -1 });
  // Out of combat, no arcs: the Shop's cards share uids with the fight's.
  useEffect(() => {
    if (active) return;
    clearSunArcs();
    sunArcSyncRef.current = { events: null, seek: 0, beat: -1 };
  }, [active]);
  /** When each scheduled volley connects (wave → `performance.now()`): a Gilded spray's second wave waits for its own hit. */
  const echoContactsRef = useRef<Map<number, number>>(new Map());
  /** RICOCHET (R-RICOCHET-01): when each splash beat's bounce launched (`performance.now()`), keyed by the beat's start. */
  const ricochetLaunchRef = useRef(new Map<number, number>());
  // Combat-lifetime timers for the LATER sources of a source cascade (`sourceCascadeRanks`: the second Oona's
  // banana 200 ms after the first). Same reason as the volleys above: a fire can outlive its beat. Cleared on
  // reset/seek only.
  const srcCascadeTimersRef = useRef<number[]>([]);
  /**
   * FLOAT REMOVAL TIMERS — combat-lifetime, NOT per-beat (owner report 2026-09-01: *"dmg values being left
   * behind from fel spike's trigger"*).
   *
   * A float lives ~1.5s and is removed by its own timer. Those timers used to sit in the beat effect's
   * `timers` array, which its cleanup clears on every beat change — so any float still on screen when the beat
   * advanced lost its removal and stayed forever. A Fel Spikes spray is the worst case: many floats, spawned
   * across several fast wave beats.
   *
   * Latent all along, and exposed by splitting a swing's results into their own beats (2026-09-01) — more,
   * shorter beats means the race is lost far more often. This is the same fix, for the same reason, that
   * `scheduleRoll` and `echoVolleyTimersRef` already carry: a timer whose job outlives the beat that scheduled
   * it does not belong to that beat.
   */
  const floatTimersRef = useRef<number[]>([]);
  // HELD WINDUP (Echohorn firing a forced Fel Spikes spray on its swing): its lunge PARKS at the top of the
  // wind-up while the whole spray plays across the following beats, then resumes its strike when the attacker's
  // own attack lands — or is killed if the spray killed the attacker first. Combat-lifetime (survives per-beat
  // cleanup); cleared on reset/seek.
  /** A PARKED lunge: the attacker, the body it was swinging at, and the timeline holding its pose. The
   *  `defender` is what lets a CANCELLED swing be told apart from a pending one — see the release below. */
  const heldLungeRef = useRef<{ uid: string; defender: string; tl: ReturnType<typeof gsap.timeline>; resumed: boolean } | null>(null);
  // A PARKED SWING NEVER OUTLIVES THE REPLAY (R-PERF-LUNGE-LEAK-01, 2026-10-27). A held-windup lunge is a PAUSED gsap
  // timeline (`tl.addPause`, lunge.ts), and a paused timeline stays in gsap's global timeline until it is resumed or
  // killed. The next fight's reset kills it, but leaving the game unmounts this hook with no next fight, so the park
  // survived: its onUpdate closes over the lunge callbacks, which close over the shop screen, so every game's whole
  // screen (~1,160 DOM nodes, ~455 listeners) stayed in memory for the rest of the session (perf:gauntlet --games soak).
  // Other lunges could be stranded the same way (a release path that nulls the ref without a kill), so every live
  // lunge is killed here too (`killLiveLunges`, lunge.ts).
  useEffect(() => () => {
    clearCleanCuts(); // Brakka's swings (R-BRAKKA-CUT-01)
    clearAxes(); // Gallows' thrown axes (R-GALLOWS-AXE-01)
    clearPicks(); // Picky Dragon's cards (R-PICKY-SAME-AGAIN-01)
    clearAvenges();
    clearFists(); // Reinforcing Ale's (R-FX-REINFORCING-ALE-01)
    clearRiseReturns();
    clearSummons();
    clearExecutes();
    heldLungeRef.current?.tl.kill();
    killLiveLunges(); // any other lunge left paused or in flight (a release path that dropped its reference)
    cancelClatters(); // R-HIT-CLATTER-01
    heldLungeRef.current = null;
    parkedCommitRef.uid = null;
    parkedCommitRef.defender = null;
    parkedContactRef.current = null;
  }, []);
  /** Event indices of Ward breaks / Resilient downgrades already shattered AT A LUNGE'S CONTACT (`breakWards`), so
   *  the swing's result moment does not play them a second time through its `auraBreak` cue (owner report
   *  2026-09-26: "the ward lost isnt playing when a normal ward breaks"). */
  const contactWardIdxRef = useRef<Set<number>>(new Set());
  /** The same for Executes played at a lunge's contact: their beat's `executeFx` cue skips them (R-FX-EXECUTE-THROUGH-01). */
  const contactExecuteIdxRef = useRef<Set<number>>(new Set());
  /** Mirror Sheen's tendrils in the air. */
  const wardLauncherRef = useRef(new WardLauncher());
  /** This beat's Tankerchiefs that raise themselves, and when (wall ms from the beat) the other gains on it land (R-TANKERCHIEF-FORGE-01). */
  const forgeRef = useRef<{ due: ReadonlySet<string>; lands: number[] }>({ due: new Set(), lands: [] });

  // Schedule a buff's strike-delay timer in the combat-lifetime registry above (not the caller's per-beat
  // `timers`), so an ordinary beat advance cannot cancel it. When the delay elapses, hand off to `driveRoll`
  // with a LIVE speed getter (Task 6) — a mid-roll combat-speed change re-scales the remainder instead of
  // the roll finishing on whatever speed happened to be live when the strike landed.
  /**
   * `scheduleRoll`, STEPPED: each `RevealStep` rolls its slice of the unit's hold when its strike lands
   * (`steppedRevealPlan`), so two Oona doublings read as two numbers, each on its own banana. Same registry and
   * the same `combatHeldRef` hand-off as `scheduleRoll`, so a seek/reset or a same-unit hit cancels every step.
   * The hold is re-placed with a TTL that outlives the LAST step when the default would not — a cascade of
   * four sources ends well past `COMBAT_HOLD_TTL_MS`, and an early fail-open would snap the final number in.
   */
  const scheduleSteppedRoll = useCallback((uid: string, steps: RevealStep[], stepMs = STEP_ROLL_MS): void => {
    if (steps.length === 0) return;
    combatHeldRef.current = combatHeldRef.current.filter((u) => u !== uid);
    const speed = combatSpeedRef.current > 0 ? combatSpeedRef.current : 1;
    if (forgeRef.current.due.has(uid)) for (const s of steps) forgeBurst(findEl(uid), s.atMs, speed); // one burst a step, or one for steps close together
    else forgeRef.current.lands.push(steps[steps.length - 1]!.atMs);
    const endMs = steps[steps.length - 1]!.atMs + stepMs / speed + HOLD_GRACE_MS;
    consequenceLedgerRef.current.note(performance.now(), endMs);
    const held = heldFor(uid); // just placed this beat, nothing revealed yet: the whole delta
    if (held && endMs > COMBAT_HOLD_TTL_MS / speed) replaceHold(uid, held, { origin: 'effect', ttlMs: endMs });
    steps.forEach((step, k) => {
      // Each step finishes before the NEXT strike lands, so a close cascade (200 ms apart) still reads as
      // separate numbers instead of the next step cutting this roll short. `step.atMs` is wall-clock, and
      // `driveRollSegment` divides by speed, so the gap is converted back into speed-1 ms here.
      const next = steps[k + 1];
      const rollMs = next ? Math.min(stepMs, Math.max(0, (next.atMs - step.atMs) * speed)) : stepMs;
      const id = ++rollRegistryIdRef.current;
      const entry: { uid: string; strikeTimer: number | null; cancelRoll: (() => void) | null } =
        { uid, strikeTimer: null, cancelRoll: null };
      entry.strikeTimer = window.setTimeout(() => {
        entry.strikeTimer = null;
        entry.cancelRoll = driveRollSegment(uid, step.from, step.to, rollMs, () => combatSpeedRef.current, () => {
          rollRegistryRef.current.delete(id);
        });
      }, step.atMs);
      rollRegistryRef.current.set(id, entry);
    });
  }, []);

  const scheduleRoll = useCallback((uid: string, strikeMs: number, rollMs = COMBAT_ROLL_MS): void => {
    // TANKERCHIEF, FRESH FROM THE FORGE (R-TANKERCHIEF-FORGE-01): whatever delivers his number, he bursts as it goes up, and that is
    // when the gains that set it off land, never before he has had time to heat up.
    const forge = forgeRef.current, speed = combatSpeedRef.current > 0 ? combatSpeedRef.current : 1, his = forge.due.has(uid);
    const ms = his ? hitFor([strikeMs, ...forge.lands], speed) : strikeMs;
    if (his) forgeBurst(findEl(uid), ms, speed); else forge.lands.push(strikeMs);
    if (fuseOwnsRoll(uid, ms)) return; // Flashover's fuse delivers this number at its ignite (R-FX-FLASHOVER-FUSE-01)
    // The number lands at the strike and rolls for COMBAT_ROLL_MS ÷ speed (`driveRoll`): that is when it reads.
    consequenceLedgerRef.current.note(performance.now(), ms + rollMs / (combatSpeedRef.current > 0 ? combatSpeedRef.current : 1));
    const id = ++rollRegistryIdRef.current;
    const entry: { uid: string; strikeTimer: number | null; cancelRoll: (() => void) | null } =
      { uid, strikeTimer: null, cancelRoll: null };
    // Drop `uid` from `combatHeldRef` NOW, at SCHEDULE time — not when the strike actually fires. This is
    // the second half of the Task 6 fix, found only by tracing the browser gate: cancelling the strike
    // timer's cleanup (the registry above) stops the beat-advance race from cancelling the timer outright,
    // but a SEPARATE beat-advance race was still snapping the badge anyway — the install effect below
    // releases every uid still sitting in `combatHeldRef` at the TOP of every beat it runs (THE INVARIANT:
    // "last beat's leftovers"). If the beat advances before this uid's strike fires (the same lunge-CONTACT
    // race the registry exists for), the NEXT beat's install effect found `uid` still parked in
    // `combatHeldRef` and released it outright — a snap — moments before the (still-pending) strike/roll
    // ever got to run; `revealStat` against the now-gone hold was then correctly a no-op, so nothing about
    // the roll itself was visibly wrong, it simply had nothing left to reveal. Removing `uid` here, the
    // instant the strike is scheduled, tells the install effect this uid's delivery is the registry's job
    // from now on (whether still counting down or already rolling) — mirroring `cancelPendingRolls`, which
    // is the only OTHER thing allowed to resolve it early (on teardown/re-seek). A target that never reaches
    // `scheduleRoll` at all (its element wasn't measurable when `fireBuffCasts`/`fireSelfBuffs` ran) is
    // untouched by this and still falls through to `combatHeldRef`'s plain release, exactly as before.
    combatHeldRef.current = combatHeldRef.current.filter((u) => u !== uid);
    entry.strikeTimer = window.setTimeout(() => {
      entry.strikeTimer = null;
      // `onComplete` prunes this entry the moment the roll finishes on its own (fix round 1, Finding 4) — so
      // a combat with many buffs doesn't accumulate a completed-roll entry per buff for the rest of the
      // fight. Bounded either way (cleared in full by `cancelPendingRolls`/`cancelRollForUid`), just tidier.
      entry.cancelRoll = driveRoll(uid, rollMs, () => combatSpeedRef.current, () => {
        rollRegistryRef.current.delete(id);
      });
    }, ms);
    rollRegistryRef.current.set(id, entry);
  }, []);

  // Cancel every pending strike timer and every in-flight roll, and release each one's hold outright — see
  // THE INVARIANT on the install effect below: a hold nothing will finish must not sit frozen mid-reveal.
  // `releaseStat` is safe/cheap when nothing is held (the strike already fired and the roll already
  // completed on its own), which covers most entries in the common case.
  //
  // Called ONLY from `resetTo` (a fresh combat replacing this instance, or an explicit seek) — belt-and-
  // braces with `dropBoardFx`'s `releaseAllStats` (store.ts), which already clears every hold on the actual
  // phase flip out of combat. This registry exists for the narrower case `releaseAllStats` doesn't cover:
  // THIS instance's own in-flight rolls being superseded by a fresh combat or a re-seek, both of which the
  // hook survives (it persists across fights) without ever leaving the combat phase.
  const cancelPendingRolls = useCallback((): void => {
    for (const entry of rollRegistryRef.current.values()) {
      if (entry.strikeTimer !== null) window.clearTimeout(entry.strikeTimer);
      entry.cancelRoll?.();
      releaseStat(entry.uid);
    }
    rollRegistryRef.current.clear();
    // Cancel any Echo spike volleys still pending from a death this instance already replayed — a fresh combat
    // or a re-seek supersedes them (they'd otherwise fire a stale spray onto the new frame).
    for (const id of echoVolleyTimersRef.current) window.clearTimeout(id);
    echoVolleyTimersRef.current = [];
    echoContactsRef.current.clear();
    for (const id of srcCascadeTimersRef.current) window.clearTimeout(id);
    srcCascadeTimersRef.current = [];
    for (const id of floatTimersRef.current) window.clearTimeout(id);
    floatTimersRef.current = [];
    // A parked held-windup lunge from a swing this instance already replayed must not survive a fresh combat or
    // a re-seek — kill it and drop the frozen pose.
    if (heldLungeRef.current) { heldLungeRef.current.tl.kill(); heldLungeRef.current = null; }
    wardLauncherRef.current.clear();
    contactWardIdxRef.current.clear(); // indices belong to the previous combat's event log
    contactExecuteIdxRef.current.clear();
    parkedCommitRef.uid = null; // a reset/re-seek drops the park, so it must drop its commit hold too
    parkedContactRef.current = null;
  }, []);

  /**
   * THE FIGHT IS OVER: SETTLE ITS NUMBERS (R-COMBAT-END-STATS-01, owner report 2026-11-21: "the number values of
   * minions are bouncing and rolling after combat ends").
   *
   * Every pending strike timer and every roll in flight is cancelled, and every withheld number is delivered QUIETLY
   * (`settleAllStats`: the true value at once, no roll, no badge pop, no safety-net timer left behind). Called from the
   * three places a fight stops playing:
   *  · its final hold ran out (`done`): a last-beat number whose effect never delivered it has no next beat to release
   *    it, so it used to wait for the 2 s safety net and pop on the finished board;
   *  · End Combat (`onCombatHardStop`, R-COMBAT-HARDSTOP-01): the hard stop cut the fight's sound and FX, and its
   *    number rolls kept running under the return wipe;
   *  · a Skip that JUMPS to the result (`skip`). The Skip button fast-forwards instead (R-SKIP-TURBO-01), which plays
   *    out to `done` and settles there.
   *
   * `statsSettledRef` stays true until a new fight or a seek (`resetTo`): a beat that still advances after the settle
   * (a lunge already in flight at the press) places no holds and prints its numbers quietly (the install effect).
   */
  const statsSettledRef = useRef(false);
  const settleStats = useCallback((): void => {
    statsSettledRef.current = true;
    for (const entry of rollRegistryRef.current.values()) {
      if (entry.strikeTimer !== null) window.clearTimeout(entry.strikeTimer);
      entry.cancelRoll?.();
    }
    rollRegistryRef.current.clear();
    combatHeldRef.current = [];
    settleAllStats();
  }, []);
  useEffect(() => (active ? onCombatHardStop(settleStats) : undefined), [active, settleStats]);

  /**
   * Fix round 1 (adversarial review): damage is instant and AUTHORITATIVE, so it must interrupt a mid-reveal
   * buff roll on the same uid, not coexist with one.
   *
   * `Card.tsx` prints `live - held` — a live stat straight off `frame` (already reflecting every event up to
   * and including this beat, damage included) minus whatever delta is still withheld. That self-corrects
   * across a further BUFF or TRADE (the install effect below always releases-before-places, so a fresh delta
   * replaces the stale one), but NOT across the live stat DROPPING while a hold from an EARLIER buff is still
   * mid-roll: the withheld amount keeps subtracting from a number that has since fallen, and if the drop is
   * big enough the print goes BELOW the unit's true floor — a number it never had. Worked case: a 3/4
   * self-buffs +0/+2 (hold placed, `held.health=2`, badge correctly holds pre-buff 4, live climbs to 6);
   * before the roll finishes, the SAME unit takes 3 counter-damage (live drops to 3); `live - held` prints
   * `3 - 2 = 1`, but the true floor across the whole exchange is 3 (4 -> 6 -> 3, damage never took it below
   * 3). This is NEW as of the beat-advance fix above: pre-fix, the roll was always cancelled at the beat
   * boundary (a snap), so a stale delta never survived long enough to meet a later damage frame.
   *
   * Cancels every registry entry for `uid` (pending strike timer AND/OR live roll — whichever phase it's in)
   * and releases the store hold outright, same shape as `cancelPendingRolls` but scoped to one uid instead of
   * the whole combat. Safe/cheap when nothing is live for `uid` (the common case — most damage lands on a
   * unit with no buff in flight). Called from the install effect below for every `dmg` event's target in the
   * beat just committed, so "you got hit" always wins over "you're still owed a roll": the badge snaps
   * straight to the true, already-damaged number instead of continuing to count up from a floor that no
   * longer applies. A unit buffed and damaged in the very same beat gets the same treatment — the hold this
   * beat's own buff pass just placed is interrupted immediately after, so the beat still nets out at
   * `frame`'s true value (both events already folded into it) rather than animating a roll whose start point
   * (`live - delta`) may not actually be a value the unit ever had, given the sim's real intra-beat event
   * order.
   */
  const cancelRollForUid = useCallback((uid: string): void => {
    for (const [id, entry] of rollRegistryRef.current) {
      if (entry.uid !== uid) continue;
      if (entry.strikeTimer !== null) window.clearTimeout(entry.strikeTimer);
      entry.cancelRoll?.();
      rollRegistryRef.current.delete(id);
    }
    // `combatHeldRef` too: a hold this beat's OWN buff pass just pushed there (below) hasn't reached
    // `scheduleRoll` yet (that happens later, from the FX effect, once the strike/pulse actually fires) — so
    // it wouldn't be caught by the registry loop above. Drop it here too, or the (buff-beat) install effect's
    // NEXT pass would try to release it a second time against an already-gone hold (harmless, but stale).
    combatHeldRef.current = combatHeldRef.current.filter((u) => u !== uid);
    releaseStat(uid); // safe/cheap no-op if nothing was actually held — covers the common undamaged-buff case
  }, []);
  /**
   * WHICH MINION IS MID-ATTACK (the `attacking` class; the lunge MOTION is GSAP's, React never sets a transform on a unit).
   *
   * Only the layout effect below knows it for sure: a swing needs both bodies on screen. It used to be state set there,
   * which cost a second render of the whole screen on nearly every beat (R-PERF-COMBAT-RENDERS-01). The render now works
   * it out from the beat (`lungeUid`, by the anims), and the effect re-renders only when that answer was wrong:
   *   `lungeRef`       what the effect last settled: the lunging uid of the beat on screen.
   *   `lungeDrawnRef`  what the last render drew.
   *   `lungeFix`       the effect's own answer for a beat it had to correct, before that beat's first paint.
   */
  const lungeRef = useRef<string | null>(null);
  const lungeDrawnRef = useRef<string | null>(null);
  const [lungeFix, setLungeFix] = useState<{ beat: Beat | undefined; uid: string | null } | null>(null);
  // True only when the choreo engine's GSAP timeline is driving THIS beat's advance (an attack whose elements
  // resolved). The scheduler consults it so it skips the attack transition ONLY when the engine actually took
  // over — if the lunge couldn't run (elements unresolved), the scheduler still advances, so the replay never
  // stalls (restoring the pre-engine unconditional-advance robustness).
  const engineAdvancingRef = useRef(false);
  // Latest combat speed, read by the cue effect's float-expiry timers WITHOUT being a dep (so a mid-beat speed
  // toggle doesn't re-run the effect and re-fire that beat's sfx/shake — sfx is only per-call deduped).
  const combatSpeedRef = useRef(combatSpeed);
  // When NOT ramping, the ref tracks the base slider every render (today's behavior). While the ramp loop is
  // live it owns this ref; a stray render can only clobber it for a single frame before the loop reasserts.
  // A Skip's turbo owns it the same way (R-SKIP-TURBO-01).
  if (!((rampEnabled || turbo) && active)) combatSpeedRef.current = combatSpeed;

  // AUTO-RAMP (owner ask 2026-08-18): while a fight plays with the toggle on, ease the effective speed up from
  // the base slider to the ceiling after a grace hold, then back down to base as the fight's estimated time
  // runs out. Drives a ref + the live float speed only (no DOM write, no React render; see floatConfig.ts
  // `setLiveCombatSpeed`). Off-path costs nothing.
  useEffect(() => {
    const root = typeof document !== 'undefined' ? document.documentElement.style : null;
    if (!active || (!rampEnabled && !turbo)) return; // off / not fighting → base drives everything (see the gated ref write)
    let raf = 0;
    let elapsed = 0;
    // Clocked off the frame timestamps alone (the first frame seeds it), never mixed with performance.now().
    let last = -1;
    // "Landed" lives on the turbo itself, not this closure: the loop re-arms on a slider change, and a landing
    // must fire once.
    let landNow = false;
    // Where the replay is INSIDE the current hold (authored ms since `beatIdx` was armed), so the turbo's speed
    // moves every frame instead of stepping once per beat (skipTurbo.ts `remainingNow`).
    let heldBeat = -1;
    let heldMs = 0;
    let lastSpd = combatSpeedRef.current;
    const tick = (now: number): void => {
      const dt = last < 0 ? 0 : now - last;
      last = now;
      if (!pausedRef.current) elapsed += dt;
      const cfg = getCombatRampConfig();
      const ceiling = Math.min(cfg.ceiling, 5); // never exceed the store's 5× cap
      const remaining = authored.remainingAt(beatIdxRef.current);
      let spd = rampEnabled ? rampSpeed(combatSpeed, elapsed, remaining, { ...cfg, ceiling }) : combatSpeed;
      // SKIP TURBO (R-SKIP-TURBO-01): the same curve, aimed at the deciding hit. This loop is re-armed when the
      // turbo starts, so `elapsed` counts from the Skip press. The faster of the two curves wins, so a Skip
      // never slows an auto-ramp that is already ahead of it.
      if (turbo && !turbo.landed) {
        const k = beatIdxRef.current;
        if (k !== heldBeat) { heldBeat = k; heldMs = 0; } else if (!pausedRef.current) heldMs += dt * lastSpd;
        const toAnchor = remainingNow(authored, k, heldMs, turbo.anchor, beats.length);
        spd = Math.max(spd, skipTurboSpeed(combatSpeed, elapsed, toAnchor, cfg));
        if (k >= turbo.anchor) { turbo.landed = true; landNow = true; spd = Math.max(spd, combatSpeed); }
        // The game's sounds crossfade against the whir, and the FX clock races and brakes with the fight. Both
        // read the turbo relative to the player's own speed, so they are back at normal exactly as it lands.
        const amt = turbo.landed ? 0 : turboAmount(spd, combatSpeed, cfg);
        setSkipTurboAudio(amt);
        pixiFx.setTimeScale(turbo.landed ? 1 : spd / combatSpeed);
      }
      lastSpd = spd;
      combatSpeedRef.current = spd;
      // NO :root write here: a root custom property restyles the whole document, and this runs every frame of
      // the ramp. The live speed is stamped by whatever starts an animation (floatConfig.ts `speedVars`).
      setLiveCombatSpeed(spd);
      if (landNow) {
        landNow = false;
        endSkipTurboAudio(); // the last stretch of the fade-in, never a snap
        turbo?.onLand?.(); // after the speed is back, so the hit starts at it
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      if (turbo && !turbo.landed) { pixiFx.setTimeScale(1); endSkipTurboAudio(); } // a fight left (or a re-arm) mid-Skip
      // Restore base on teardown so the post-combat UI + the next fight start from the slider value.
      combatSpeedRef.current = combatSpeed;
      setLiveCombatSpeed(combatSpeed);
      if (root && root.getPropertyValue('--combat-speed') !== String(combatSpeed > 0 ? combatSpeed : 1)) {
        root.setProperty('--combat-speed', String(combatSpeed > 0 ? combatSpeed : 1));
      }
      applyFloatSpeed(combatSpeed);
    };
    // combat in deps → new fight rebuilds `authored` and resets `elapsed`. `paused`/`beatIdx` intentionally
    // excluded (read via refs) so they never re-arm the loop.
  }, [active, rampEnabled, combat, combatSpeed, authored, turbo, beats.length]);
  // Mirror of the per-beat `frame` (declared far below via useMemo) so the cue effect can look up a target's
  // live stats WITHOUT depending on `frame` directly (which would reorder/re-trigger the effect). Assigned
  // right after the `frame` useMemo.
  const frameRef = useRef<{ player: UnitFrame[]; enemy: UnitFrame[] } | null>(null);
  const [projectiles, setProjectiles] = useState<{ id: number; x: number; y: number; dx: number; dy: number; kind?: string }[]>([]);
  // A card a combat effect just granted to the hand (Arcane Weaver → Spirit Fire) — shown flying to the
  // hand for the duration of its beat, so the player sees it happen instead of it just appearing later.
  const [handGrant, setHandGrant] = useState<{ cardId: string; key: number } | null>(null);
  /** Is there a grant / a bolt up to clear? A beat with neither must not call the setter at all: even a no-op one re-renders the screen. */
  const handGrantUpRef = useRef(false);
  const projectilesUpRef = useRef(false);
  // The most recent PUMMEL flash (a Pummel fire's `pummel-trigger`) this replay fired, wall-clock —
  // so the final hold can wait out one fired a beat or two BEFORE the end (Han Gover's crossing trails its Ale's
  // `toHand` beat and the death beat). See `choreo/finalHold.ts`. A stale entry from an earlier fight is
  // harmless (already elapsed → 0), and `resetTo` clears it anyway.
  const lastPummelFireRef = useRef<PummelFire | null>(null);
  // THE CAST PREVIEW's once-per-fight memory (owner detail 2026-09-23: "for card like fatecarver or warflame that
  // casts the same spell every time, it should only do the quick pop one time in combat"). Reset with the
  // replay (`resetTo`): a new fight, a seek, a rewatch all start it over.
  const castPreviewMemoryRef = useRef(new CastPreviewMemory());
  // Tab visibility — pause the beat clock while backgrounded so beats/lunges don't pile up and then fire
  // all at once (a loud burst of sounds) when you tab back in.
  const [hidden, setHidden] = useState(() => typeof document !== 'undefined' && document.hidden);
  const replayComplete = beatIdx >= beats.length;
  const done = finished;

  /**
   * Put the replay at `index` and clear every piece of transient per-beat state.
   *
   * Extracted from the fresh-combat reset so a SEEK can reuse it: jumping to an arbitrary beat needs exactly
   * the same clearing that starting a new fight does. The board itself needs no repair — the frame fold starts
   * over from `initial` whenever the cursor goes backward (`makeFrameFolder`, `frameFold.test.ts`), and every
   * running readout does the same (`choreo/prefixFold.ts`) — but this transient state is
   * accumulated per beat and would otherwise carry stale floats, pulses and holds across the jump.
   *
   * `useCallback` with one dep (`cancelPendingRolls`, itself stable — see its own definition): every setter
   * here is otherwise stable, so the identity still never changes and callers can hold it without
   * re-subscribing.
   *
   * This is also THE teardown point for the combat-lifetime roll registry (Task 6): both callers below —
   * the fresh-combat effect and `seekTo` — need every in-flight buff roll from the PREVIOUS beat/fight
   * cancelled before the jump, or a roll started under the old fight/beat keeps driving `revealStat` against
   * a uid a re-staged fight may reuse. Ordinary beat advance never calls `resetTo`, so a normal roll is
   * untouched by this.
   */
  const resetTo = useCallback((index: number): void => {
    // FIRST, before the index is set. Killing a live lunge timeline makes GSAP re-render it and run the
    // `.add()` callbacks at its endpoint (see channels/lunge.ts) — including `ctx.advance()` and its
    // `setBeatIdx(k => k + 1)`. A timeline already PAST contact is protected: `onContact` is `once()`-wrapped,
    // so that is a harmless re-fire. But one seeked into BEFORE contact still has an unfired guard, so the
    // kill runs the advance for the FIRST time — and that functional update would otherwise queue AFTER our
    // absolute set and land the seek one beat late. Killing first puts the functional update ahead of the
    // absolute one, so the absolute value wins.
    gsap.killTweensOf('[data-zone] .unit');
    cancelClatters(); // every struck card back to rest (R-HIT-CLATTER-01)
    cancelPendingRolls(); // see the registry's own note: this is its only teardown call site
    statsSettledRef.current = false; // a new fight / a seek plays again: its numbers roll as normal (`settleStats`)
    setBeatIdx(index);
    // …and drop the pulse holds with it, or a timer from the last fight clears a uid mid-pulse in this one.
    for (const t of pulseTimersRef.current) window.clearTimeout(t);
    pulseTimersRef.current.clear();
    pulseHoldRef.current.clear();
    setTriggers(new Set());
    setRallyPulse(new Map());
    setWatcherPulse(new Map());
    setFramePulse(new Map());
    setFinished(false);
    lastPummelFireRef.current = null;
    consequenceLedgerRef.current.clear();
    castPreviewMemoryRef.current.reset();
    clearCastPreviews();
    setDeathsPlayed(-1);
    lungeRef.current = null;
    setLungeFix(null);
    // (the `[data-zone] .unit` kill that stopped any lunge left mid-flight by the previous fight now runs
    //  first, at the top of this callback — see the comment there for why the ordering is load-bearing)
    setProjectiles([]);
    projectilesUpRef.current = false;
    // The numbers go, and the shake FLAGS with their counter. The shake effect bails on a zero counter, so zeroing it
    // cancelled their 300ms clear (effect cleanup) and then early-returned — leaving the mark latched on
    // into the next fight. Only reachable when a fight starts within 300ms of a shake (a Skip), but it is the
    // same cleanup-cancels-the-clear defect as #735 / #736.
    fx.set({ floats: [], deathFloats: [], shake: 0, shaking: false, critShaking: false });
    setHandGrant(null);
    handGrantUpRef.current = false;
    // …and drop any withheld summon too (combat's own stat holds are cleared by `cancelPendingRolls` above
    // and by the install layout effect). A summon hold surviving a seek or a fresh fight would hide a live
    // minion until its TTL, which is the one direction that feature must never fail in.
    releaseAllSummons();
    // …and any summoned-from-hand ghost in flight: a seek / a fresh fight must never leave a body hidden.
    clearHandSummonFx();
    clearGrins(); // …and the Imps' grins
    clearBreaths(); // …and Dragonflame's breath
    clearSeeds(); // …and Growth's seeds
    clearLobs(); // …and King Oona's bananas
    clearStars(); // …and Waking Rift's stars
    clearAvenges(); // …and every Avenge's fist (R-FX-AVENGE-FIST-01)
    clearEdges(); // …and the Undead Aura's blades
    clearLanterns(); // …and Lantern of Souls' souls
    clearBooks(); // …and Front to Back's book
    clearSwords(); // …and Bloody Ale's swords
    clearCoins(); // …and Golden Ale's coins
    clearRises(); // …and Champion's Ale's arrow
    clearShields(); // …and Defensive Ale's shields
    clearAxes(); // …and Gallows' axes
    freeAxeRef.current = null;
    clearPicks(); // …and Picky Dragon's cards
    clearFists(); // …and Reinforcing Ale's
    pickDueRef.current = 0;
    clearSpellEdges(); // …and Edge Fire
    clearCleanCuts(); // Brakka's swings: every cut card is whole again
    clearSummons();
    clearRiseReturns(); // …and every Rise between its death and its return
    clearExecutes(); // …and every executed card
    clearThaneClangs(); // …and Lieutenant Thane's swings, with their sound
    clearFuses(); // …and Flashover's fuses (R-FX-FLASHOVER-FUSE-01)
    clearForge(); // …and Tankerchief's forge (R-TANKERCHIEF-FORGE-01)
    clearGrimSkulls(); // …and Grim's masks, with theirs
    clearWraps(); // …and Dawnclaw's calls (R-DAWNCLAW-WRAP-01)
    grimPlaysRef.current.clear();
    clearGifts(); // …and Jensen & Fi's dynamite, with its own
    giftPlaysRef.current.clear();
    clearHorns(); // …and Warhorn Captain's horns, with theirs
    clearStorms(); // …and Rad Rachel's lightning
    clearPops(); // …and the Shop buffs' pop-ups
    clearWraiths(); // …and Squatimus's Overflows, with their sound
    payoutPlaysRef.current.clear();
    clearWhips(); // …and Spinetail's whips, with the numbers they still held
    forgetOwed();
    whipPlaysRef.current.clear();
    clearTribeBuffs(); // …and the tribes' buff effects, with their sound
    clearSecondBeats(); // …and Drakko's heart
    clearRedRakes(); // …and every Red Rake
    rakeRef.current = { key: '', start: -1, at: new Map(), until: 0 };
    drakkoBeatAtRef.current = -1;
    clearDrawingInTime(); // …and Chronos drawing in time
    chronosDrawAtRef.current = -1;
    clearEchoAgain(); // …and Sylus's repeats
    clearWaitingCastFx();
    clearFelFire(); // …and Backdraft's and Gasket's fire
    clearRicochetFx(); // …and any Ricochet bounce still flying (a seek / a fresh fight starts clean)
    ricochetLaunchRef.current.clear();
  }, [cancelPendingRolls, fx]);

  // A fresh combat resets the replay to the top (the hook persists across fights). `beatIdx` is already back
  // to 0 from the during-render reset above; this effect does the IMPERATIVE half — cancel pending rolls,
  // kill in-flight GSAP, drop withheld summons — which must run in an effect, not during render.
  useEffect(() => {
    resetTo(0);
  }, [combat, resetTo]);

  // uid → cardId for the whole fight (initial boards + everything summoned) — used to spot which dying
  // unit has a Deathrattle (so its medallion pulses) and which is a Blaster (purple blast bolts).
  const cardIds = useMemo(() => {
    const m = new Map<string, string>();
    if (!combat) return m;
    for (const b of fightBodies(combat)) m.set(b.uid, b.cardId); // + every tagIn body (R-DUOS-FX-01)
    return m;
  }, [combat]);
  cardIdsRef.current = cardIds;
  // Every body that is Flashover at some point in the fight, one that evolves mid-fight included (R-FX-FLASHOVER-FUSE-03).
  const fuseGivers = useMemo<ReadonlySet<string>>(() => (combat ? fuseGiversOf(combat) : new Set()), [combat]);

  // The PLAYER's uids for the whole fight: the initial player board + every player-side summon in the log + the
  // teammate's board that steps in on a `tagIn` (R-DUOS-FX-01). Enemy-sourced narrations (spell power, auras) are
  // filtered against this so they never draw on the player's board and vice-versa. Once per fight.
  const playerUidsOfFight = useMemo(() => {
    const set = new Set<string>();
    if (combat) for (const b of fightBodies(combat, events)) if (b.side === 'player') set.add(b.uid);
    return set;
  }, [combat, events]);

  // uid → side for the whole fight (initial boards + every summon), so a side-scoped presentation never has to
  // guess from the DOM: an ENEMY Fatecarver's Growth plays on the enemy's board (owner bug 2026-09-27).
  const unitSides = useMemo(() => {
    const m = new Map<string, 'player' | 'enemy'>();
    if (!combat) return m;
    for (const b of fightBodies(combat)) m.set(b.uid, b.side); // + every tagIn body (R-DUOS-FX-01)
    return m;
  }, [combat]);
  // GRIM'S SKULL BREAKS (R-GRIM-SKULL-01): every time his Echo goes off this fight, and the masks already up. Worked out here,
  // during render and before the frame below is drawn, which keeps his slot by it.
  const grimFires = useMemo(() => planGrimFires(events, cardIds, unitSides), [events, cardIds, unitSides]);
  // JENSEN & FI'S PARTING GIFT (R-JENSEN-GIFT-01): every time they blow up what killed them.
  const gifts = useMemo(() => planGifts(events), [events]);
  // THE OVERFLOWS (R-SQUATIMUS-WRAITHS-01): every Echo with no room that Squatimus, Bicycle Bob or Flowing Monk pays out. Their pictures are made as the fight opens.
  const payouts = useMemo(() => payoutsOf(events, cardIds), [events, cardIds]);
  useEffect(() => { if (payouts.length) warmBodies(payouts.flatMap((p) => p.bodies)); }, [payouts]);

  // Fire a moment's buff-OTHER casts: a source→target tendril per cast (or a rain-down descend when the source is
  // a Deathrattle buffer), then roll each target's badge from its pre-buff value to the new one at the
  // strike/landing. Shared by the `buffWave` path (`onBuffCasts`) and the attack-wind-up path (on-attack / Rally
  // buffers, launched from the lunge timeline so the beat reads pulse → tendril → lunge). The release timer is
  // scheduled in the combat-lifetime roll registry (`scheduleRoll`, near `resetTo`) — NOT the caller's per-beat
  // `timers` array — so an ordinary beat advance can't cancel it out from under the roll it starts.
  /** A settling landing point for a travel effect aimed at `uid` (see `fx/settledSlot.ts`): starts at the unit's
   *  settled slot, re-measured every `SETTLE_REMEASURE_MS` until the play ends (`stop`) or the backstop expires. */
  const settleTarget = useCallback((uid: string, el: Element): { start: { x: number; y: number }; get: () => { x: number; y: number }; stop: () => void } | null => {
    const start = settledSlotCenter(el);
    if (!start) return null;
    const pt = createSettlingPoint(start);
    const iv = setInterval(() => { const g = settledSlotCenter(findEl(uid)); if (g) pt.setGoal(g); }, SETTLE_REMEASURE_MS);
    const backstop = setTimeout(() => clearInterval(iv), SETTLE_MAX_MS);
    return { start, get: pt.get, stop: () => { clearInterval(iv); clearTimeout(backstop); } };
  }, [findEl]);

  /**
   * RED RAKE (R-FX-RED-RAKE-01): the damage a listed card deals to its own side in this beat, one cast per source per wave. Answers
   * when each struck minion's hit lands (wall ms from now): its Health goes down then, and so does its number. Played once per beat
   * shown; a minion that is not on screen is left to the stock path.
   */
  const rakeBeat = useCallback((beat: Moment, nonce: number): ReadonlyMap<string, number> => {
    const key = `${nonce}|${beat.start}`;
    if (rakeRef.current.key === key) return rakeRef.current.at;
    const at = new Map<string, number>(), speed = combatSpeedRef.current > 0 ? combatSpeedRef.current : 1;
    const end = (uid: string): BeatEnd => { const unit = findEl(uid); return { unit, slot: unit ? layoutRectOf(unit) : lastRectRef.current.get(uid) ?? null }; };
    let last = 0;
    for (const cast of rakeCasts(events, beat.start, beat.end, cardIds)) {
      const badge = cast.rune ? runeFlagEl(cast.rune.flag, cast.rune.side) : null, b = badge?.getBoundingClientRect(); // a rune's leaves its badge (R-RUNE-RED-RAKE-01)
      const got = playRedRake({ source: b && b.width > 0 ? { point: { x: b.left + b.width / 2, y: b.top + b.height / 2 }, badge } : { unit: end(cast.source) }, targets: cast.targets.map((t) => end(t.uid)), speed });
      got?.hits.forEach((ms, i) => { at.set(cast.targets[i]!.uid, ms / speed); last = Math.max(last, ms); });
    }
    rakeRef.current = { key, start: beat.start, at, until: at.size ? performance.now() + (last + RAKE_READ_MS) / speed : 0 };
    return at;
  }, [events, cardIds, findEl]);

  /**
   * LIEUTENANT THANE'S SWINGS among these casts (R-THANE-CLANG-01): each Thane swings once for every two gains, all of them
   * drawn together, and each gain is written to `strikes` (wall ms) at the moment its wave lands. Returns the casts it took
   * ("source|target"); the rest keep their own effect. A Thane or an ally that is not on screen is left to the stock path.
   */
  const swingThane = useCallback((casts: readonly BuffCast[], strikes: Map<string, { gain: number; atMs: number }[]>): ReadonlySet<string> => {
    const taken = new Set<string>(), speed = combatSpeedRef.current > 0 ? combatSpeedRef.current : 1;
    for (const [source, gains] of clangsBySource(casts, cardIds)) {
      const el = findEl(source), allies = gains.flatMap((g) => { const at = findEl(g.target); return at ? [{ ...g, el: at }] : []; });
      const hits = el ? thaneClang(el, allies, { speed, enemy: !frameRef.current?.player.some((u) => u.uid === source) }) : null;
      hits?.forEach((ms, i) => {
        const a = allies[i]!, list = strikes.get(a.target) ?? [], end = ms[ms.length - 1]! + STEP_ROLL_MS + COMBAT_HOLD_TTL_MS / 2;
        for (const at of ms) list.push({ gain: a.attack / a.count, atMs: at / speed });
        strikes.set(a.target, list);
        taken.add(`${source}|${a.target}`);
        const held = end > COMBAT_HOLD_TTL_MS ? heldFor(a.target) : null; // three swings or more outlast the usual hold
        if (held) replaceHold(a.target, held, { origin: 'effect', ttlMs: end / speed });
      });
    }
    return taken;
  }, [cardIds, findEl]);

  /**
   * GRIM'S ECHOES in this stretch of the log (R-GRIM-SKULL-01): each raises its own mask, `SKULL.gap` apart when one moment holds
   * several, and each of his gains here is written to `strikes` (wall ms) at the moment its shard lands. Returns the buffs it
   * took; every other one keeps its own effect.
   */
  const breakSkulls = useCallback((m: { start: number; end: number }, strikes: Map<string, { gain: number; atMs: number }[]>): ReadonlySet<number> => {
    const speed = combatSpeedRef.current > 0 ? combatSpeedRef.current : 1, plays = grimPlaysRef.current;
    const slideOf = (el: Element | null): { slide?: () => number } => { const slide = followSlot(el); return slide ? { slide } : {}; };
    const raise = (f: (typeof grimFires)[number], delayMs: number): SkullHandle => {
      const el = findEl(f.uid), p = el && place(el), was = lastRectRef.current.get(f.uid);
      const at: Slot = p && p.w > 0 ? { x: p.x, y: p.y, w: p.w, ...(f.died !== undefined ? slideOf(el) : {}) } : { x: was?.cx ?? 0, y: was?.cy ?? 0, w: was?.w ?? 0 };
      const h = breakSkull(f.uid, at, f.gains.flatMap((g) => { const t = findEl(g.target); return t ? [{ uid: g.target, el: t }] : []; }), { speed, delayMs });
      plays.set(f.at, h);
      consequenceLedgerRef.current.note(performance.now(), (delayMs + SKULL.end) / speed);
      return h;
    };
    firesIn(grimFires, m).forEach((f, k) => raise(f, k * SKULL.gap));
    const took = grimBuffsIn(grimFires, m);
    if (took.size) for (const f of grimFires) for (const g of f.gains) {
      if (!took.has(g.i)) continue;
      const list = strikes.get(g.target) ?? [];
      list.push({ gain: g.gain, atMs: (plays.get(f.at) ?? raise(f, 0)).hitIn() });
      strikes.set(g.target, list);
    }
    return took;
  }, [findEl, grimFires]);
  /** WARHORN CAPTAIN'S SHOUTS among these casts (R-CAPTAIN-HORN-01), the same way: what is struck, when, and which casts it took. */
  const blowHorns = useCallback((casts: readonly BuffCast[], strikes: Map<string, { gain: number; atMs: number }[]>): ReadonlySet<string> => {
    const taken = new Set<string>(), speed = combatSpeedRef.current > 0 ? combatSpeedRef.current : 1;
    for (const [source, gains] of hornsBySource(casts, cardIds)) {
      const el = findEl(source), dwarves = gains.flatMap((g) => { const at = findEl(g.target); return at ? [{ ...g, el: at }] : []; });
      const hits = el ? soundHorn(el, dwarves, { speed }) : null;
      hits?.forEach((ms, i) => {
        const a = dwarves[i]!, list = strikes.get(a.target) ?? [], end = ms[ms.length - 1]! + STEP_ROLL_MS + COMBAT_HOLD_TTL_MS / 2;
        for (const at of ms) list.push({ gain: a.gain / a.count, atMs: at / speed });
        strikes.set(a.target, list);
        taken.add(`${source}|${a.target}`);
        const held = end > COMBAT_HOLD_TTL_MS ? heldFor(a.target) : null; // a long run outlasts the usual hold
        if (held) replaceHold(a.target, held, { origin: 'effect', ttlMs: end / speed });
      });
    }
    return taken;
  }, [cardIds, findEl]);

  /**
   * RAD RACHEL'S LIGHTNING HORNS in these ticks (R-RACHEL-HORNS-01): every Rachel that fired on one landed hit sends ONE run of
   * lightning down her row (two on the same hit share it), `strideMs` (1x) apart from tick to tick, and each of her gains is written
   * to `strikes` (wall ms) at the moment the lightning reaches that minion, hers included. Positions are the SLOTS (a Rachel mid-lunge
   * keeps her place in the row). Returns the buffs it took; every other one keeps its own effect.
   */
  const stormRachels = useCallback((ticks: readonly { start: number; end: number }[], strideMs: number, strikes: Map<string, { gain: number; atMs: number }[]>): ReadonlySet<number> => {
    const took = new Set<number>(), speed = combatSpeedRef.current > 0 ? combatSpeedRef.current : 1;
    rachelFiresByTick(events, ticks, cardIds).forEach((fires, k) => {
      for (const side of ['player', 'enemy'] as const) {
        const mine = fires.filter((f) => (unitSides.get(f.source) ?? 'player') === side);
        if (!mine.length) continue;
        const gain = new Map<string, number>(), rachels = mine.map((f) => f.source);
        for (const f of mine) for (const g of f.gifts) { gain.set(g.target, (gain.get(g.target) ?? 0) + g.gain); took.add(g.i); }
        const row = [...new Set([...rachels, ...gain.keys()])].map((uid) => {
          const el = findEl(uid), r = el ? layoutRectOf(el) : null, was = lastRectRef.current.get(uid);
          return { uid, el, at: r ? { x: r.cx, y: r.cy } : was ? { x: was.cx, y: was.cy } : undefined };
        });
        const order = row.filter((c) => c.at).sort((a, b) => a.at!.x - b.at!.x), far = rowFar(order.map((c) => c.uid), rachels);
        const hits = stormRow(order.map((c) => ({ uid: c.uid, el: c.el, at: c.at, far: far.get(c.uid) ?? 1 })), { rachels, enemy: side === 'enemy', speed, delayMs: k * strideMs });
        for (const [uid, g] of gain) {
          const list = strikes.get(uid) ?? [];
          list.push({ gain: g, atMs: (hits.get(uid) ?? k * strideMs + stormHitAt(1)) / speed });
          strikes.set(uid, list);
        }
      }
    });
    return took;
  }, [events, cardIds, unitSides, findEl]);

  /**
   * AN OVERFLOW IS PAID OUT in this stretch of the log (R-SQUATIMUS-WRAITHS-01): the bodies with no room leap from where they
   * were summoned, and each gift is written to `strikes` (wall ms) at the moment its wave or ribbon reaches that minion. One play an
   * Echo, however many beats the log spreads it over. Returns the buffs it took; every other one keeps its own effect.
   */
  const payOverflow = useCallback((m: { start: number; end: number }, strikes: Map<string, { gain: number; atMs: number }[]>): ReadonlySet<number> => {
    const took = new Set<number>(), speed = combatSpeedRef.current > 0 ? combatSpeedRef.current : 1, now = performance.now();
    for (const p of payoutsIn(payouts, m)) {
      let play = payoutPlaysRef.current.get(p.echo);
      if (!play) {
        const source = p.bodies[0]?.source, el = source ? findEl(source) : null, was = source ? lastRectRef.current.get(source) : undefined;
        // Squatimus gives to everyone still standing; without him, whoever is.
        const rune = p.payers.find((x) => isRuneGiver(x.uid)); // …and a rune gives from its badge (R-RUNE-OVERFLOW-FX-01)
        const all = p.payers.some((x) => x.kind === 'all'), paid = new Set(p.buffs.map((b) => b.target).concat(p.payers.map((x) => x.uid)));
        const row = (p.side === 'player' ? frameRef.current?.player : frameRef.current?.enemy) ?? [];
        play = { born: now, plan: playWraiths({
          payers: p.payers, gifts: p.buffs.map((b) => ({ body: b.body, giver: b.giver, to: b.target })), bodies: p.bodies, enemy: p.side === 'enemy', speed, from: was?.cx ?? (el ? layoutRectOf(el).cx : null),
          row: row.filter((u) => paid.has(u.uid) || (!all && u.health > 0 && !u.ghost && !u.ghostLeaving)).map((u) => ({ uid: u.uid, el: findEl(u.uid) })),
          ...(rune ? { badge: { uid: rune.uid, el: runeFlagEl(runeOfGiver(rune.uid), p.side) } } : {}),
        }) };
        payoutPlaysRef.current.set(p.echo, play);
        consequenceLedgerRef.current.note(now, (play.plan.last + STEP_ROLL_MS) / speed);
      }
      const gone = now - play.born, mine = new Map<string, { gain: number; atMs: number }[]>();
      for (const b of p.buffs) {
        if (b.i < m.start || b.i >= m.end) continue;
        took.add(b.i);
        const list = mine.get(b.target) ?? [];
        list.push({ gain: b.gain, atMs: Math.max(0, play.plan.at(b.body, b.giver, b.target) / speed - gone) });
        mine.set(b.target, list);
      }
      for (const [uid, list] of mine) strikes.set(uid, [...(strikes.get(uid) ?? []), ...stepsAt(list)]);
    }
    return took;
  }, [payouts, findEl]);
  /**
   * ONE FIRE OF SPINETAIL'S SHOUT (R-SPINETAIL-WHIP-01), starting `delay` from now (ms at 1x): he spins and his needles fly at everyone
   * the moment `hits` damages. The play is remembered under his uid: its hits and its gains read their times off it.
   */
  const lashWhip = useCallback((giver: string, hits: { start: number; end: number }, delay: number): { plan: WhipPlan; born: number; hits: boolean } => {
    const speed = combatSpeedRef.current > 0 ? combatSpeedRef.current : 1, now = performance.now();
    const hit = new Set<string>([giver]), fed = new Set<string>();
    for (let i = hits.start; i < hits.end; i++) { const e = events[i]; if (e?.type === 'dmg' && e.source === giver) hit.add(e.target); }
    const after = beats.find((b) => b.start >= hits.end && b.whip !== undefined);
    if (after?.whip?.giver === giver && after.whip.beat === 'gain') for (let i = after.start; i < after.end; i++) { const e = events[i]; if (e?.type === 'buff') fed.add(e.target); }
    const row = ((unitSides.get(giver) ?? 'player') === 'player' ? frameRef.current?.player : frameRef.current?.enemy) ?? [];
    const play = { born: now, hits: false, plan: playWhip({ giver, speed, delay, row: row.filter((u) => hit.has(u.uid)).map((u) => ({ uid: u.uid, el: findEl(u.uid), fed: fed.has(u.uid) })) }) };
    whipPlaysRef.current.set(giver, play);
    consequenceLedgerRef.current.note(now, (play.plan.end + STEP_ROLL_MS) / speed);
    return play;
  }, [events, beats, unitSides, findEl]);
  const lashWhipRef = useRef(lashWhip);
  lashWhipRef.current = lashWhip;
  /** The gains of a Spin Whip in this moment: his spines are their effect, so no other one is played for them. Returns their events. */
  const lashGains = useCallback((m: { start: number; end: number }): { took: ReadonlySet<number>; giver: string | null } => {
    const took = new Set<number>(), w = m.end > m.start ? whipBeatOf(m, events, (uid) => cardIds.get(uid)) : null;
    if (!w || w.beat !== 'gain') return { took, giver: null };
    for (let i = m.start; i < m.end; i++) { const e = events[i]; if (e?.type === 'buff' && e.source === w.giver) took.add(i); }
    return { took, giver: w.giver };
  }, [events, cardIds]);
  /** The two ends of a tribe buff (R-TRIBE-BUFF-01), each at its SLOT: a giver mid-lunge keeps its place in the row, and one that has
   *  fallen gives from its last place. */
  const tribeEnds = useCallback((source: string, target: string): { speed: number; enemy: boolean; from: TribeEnd; to: TribeEnd } => {
    const end = (uid: string): TribeEnd => {
      const el = findEl(uid), was = lastRectRef.current.get(uid), r = el ? layoutRectOf(el) : null;
      const up = r && r.w > 0 && el?.isConnected && !el.matches('.dying') ? r : null;
      return { uid, el: up ? el : null, x: (up ?? was)?.cx ?? 0, y: (up ?? was)?.cy ?? 0 };
    };
    return { speed: combatSpeedRef.current > 0 ? combatSpeedRef.current : 1, enemy: (unitSides.get(source) ?? 'player') === 'enemy', from: end(source), to: end(target) };
  }, [findEl, unitSides]);

  // `rolls: false` = draw the FX only and leave the numbers to the caller (`fireBuffChain`, which steps them per tick).
  const fireBuffCasts = useCallback((casts: BuffCast[], rolls = true, intensity = 1): void => {
    // target uid → the first landing cast's tendril flight time. A target can take several casts in one
    // moment, but they all release the SAME store hold together, so only the timing of the first is needed
    // — later casts on the same target no longer aggregate atk/hp here (the store already holds the beat's
    // full delta, installed by the layout effect below).
    const perTarget = new Map<string, number>(), raised = new Set<string>();
    // Cascade order for source-authored buff defs (a minion buffing several others — Standard Bearer's rally):
    // each successive beam gets the next `index`, so a def that staggers its layers fans out one-by-one instead
    // of all at once. Only the source-authored branch advances it; the generic tendril has no per-target stagger.
    let srcAuthoredIndex = 0;
    // The granting side's picked Ancient, which settles a power-name label ("Aegis" is Warden × Bonds AND × Time). Known
    // for the player's own run only; an opponent's ambiguous label falls back to the generic trail (R-FX-ANCIENT-TENDRIL-02).
    const playerPicked = pickedAncientOf(useGame.getState().run);
    const sidePicked = (uid: string): AncientId | undefined =>
      frameRef.current?.player.some((u) => u.uid === uid) ? playerPicked : undefined;
    // ONE SOUND PER BUFFER PER STEP (owner 2026-11-09, Kennelmaster biting every Beast at Start of Combat): the first
    // def a buffer plays here rings; its later ones in the same step play their visuals only (R-FX-BUFF-WATCHER-01).
    const srcRang = new Set<string>();
    // ONE BITE PER MINION (owner 2026-11-09): two Beardsleys on one Beast -> the first to fire bites, the rest play only
    // their On Watcher effect. Only for buffers with a watcher (King Oona's bananas still play per buffer). Checked AT FIRE TIME, so "first" is the left-most buffer (the cascade order).
    const bitten = new Set<string>();
    const steppedStrikes = new Map<string, { gain: number; atMs: number; whole?: boolean }[]>();
    const seedStrikes = new Map<string, { gain: number; atMs: number }[]>();
    /** What the ribbon and the tribe effects bring, and which allies a tribe effect reaches (each gain then waits for its own). */
    const giftStrikes = new Map<string, { gain: number; atMs: number }[]>(), tribeGifted = new Set<string>();
    const swung = new Set([...swingThane(casts, steppedStrikes), ...blowHorns(casts, steppedStrikes)]);
    // FLASHOVER'S FUSE (R-FX-FLASHOVER-FUSE-01): target → when its Attack ignites (1x) and how much Attack the fuse carries.
    const fused = new Map<string, { at: number; attack: number }>();
    const srcRank = sourceCascadeRanks(
      casts,
      (uid) => {
        const el = findEl(uid);
        if (el) { const r = el.getBoundingClientRect(); return r.left + r.width / 2; }
        return lastRectRef.current.get(uid)?.cx ?? null;
      },
      // The casts the source-authored branch below plays: a minion's own buff, no spell behind it, with a def.
      (c) => c.spellId === undefined && cardIds.has(c.source) && sourceBuffDefFor(cardIds.get(c.source) ?? null) !== null,
    );
    for (const c of casts) {
      if (swung.has(`${c.source}|${c.target}`)) continue; // Lieutenant Thane's wave, or Warhorn Captain's horn, lands on it
      // FLASHOVER'S FUSE replaces the Dragon ribbon for the Attack Flashover gives (R-FX-FLASHOVER-FUSE-01), for either side.
      // One buff per Dragon carries the full amount (a Gilded one or two Flashovers burn ONE fuse). Not drawn: the stock path.
      if (isFuseCast(c, fuseGivers)) {
        const dEl = findEl(c.target);
        const at = dEl ? flashoverFuse(findEl(c.source), dEl, combatSpeedRef.current > 0 ? combatSpeedRef.current : 1) : null;
        if (at !== null) {
          const had = fused.get(c.target);
          fused.set(c.target, { at: Math.max(had?.at ?? 0, at), attack: (had?.attack ?? 0) + c.attack });
          continue;
        }
        // Flashover's own gain has nowhere to travel from: on a Skip only its number lands.
        if (c.source === c.target) { if (!perTarget.has(c.target)) perTarget.set(c.target, AUTHORED_BUFF_ROLL_MS); continue; }
      }
      const tEl = findEl(c.target);
      if (!tEl) continue; // target not on screen → nothing to land on
      const tr = tEl.getBoundingClientRect();
      const tc = { x: tr.left + tr.width / 2, y: tr.top + tr.height / 2 };
      // A HERO-POWER grant (an Ancient's, United Front's: a label, never a body) keeps its tendril even when it landed
      // inside a spell cast (R-FX-ANCIENT-TENDRIL-01): the cast's own effect presents the CAST's buffs, not the power's.
      const heroGrant = !cardIds.has(c.source) && heroPowerBuffLabelFor(c.source) !== null;
      // AUTHORED REPLACES STOCK, per BUFF (owner report 2026-09-01: *"they are back to casting tendrils instead
      // of dragonflame"*). A spell whose combat def is bound `buffedOn` plays ON the buffed unit INSTEAD of the
      // generic tendril — the two reach the same body on the same beat, so firing both draws one effect twice.
      //
      // Decided here rather than at the moment level because an on-attack cast now resolves INSIDE the wind-up:
      // the moment belongs to the ATTACK, so the spell is no longer visible from the moment's own binding and
      // only the individual buff still knows which spell caused it.
      // FRONT TO BACK CLAPS ITS BOOK SHUT on the minion (R-FX-FRONT-TO-BACK-01) and CHAMPION'S ALE raises it, for either side.
      if (!heroGrant) {
        const claps = combatCast(c.spellId, c.source, c.target, tEl, c.attack + c.health, c.count) ?? combatSwords(c.spellId, c.source, c.target, tEl, c.count) ?? combatShields(c.spellId, c.source, tEl, c.count);
        if (claps && (claps.length > 1 || isWholeAle(c.spellId))) { // each cast's own part goes up on its own clap
          steppedStrikes.set(c.target, [...(steppedStrikes.get(c.target) ?? []), ...claps.map((atMs) => ({ gain: Math.max(0, c.attack + c.health) / claps.length, atMs, whole: isWholeAle(c.spellId) }))]);
          continue;
        }
        if (claps && isChampionsAle(c.spellId)) raised.add(c.target); // it changes in one knock, as the card lands
        if (claps) { perTarget.set(c.target, Math.max(perTarget.get(c.target) ?? 0, claps[0]! * (combatSpeedRef.current > 0 ? combatSpeedRef.current : 1))); continue; }
      }
      const authored = heroGrant ? null : authoredBuffDefFor(c.spellId);
      if (authored !== null) {
        playDef(authored, { source: tc, target: tc, cursor: tc, camera: { x: window.innerWidth / 2, y: window.innerHeight / 2 } },
          { uids: { source: c.target, target: c.target }, ...castOrigin(cardIds.has(c.source) && c.source !== c.target ? c.source : null, findEl) });
        // The tendril's flight time is what normally releases the withheld stats; with no tendril, the roll
        // rides the def's own arrival instead. Kept SHORT on purpose — the number should reconcile while the
        // attacker is still held in its pre-strike pose, which is the whole point of absorbing the cast.
        if (!perTarget.has(c.target)) perTarget.set(c.target, authoredRollMs(c.spellId));
        continue;
      }
      // A SPELL'S PER-BUFF ROW, cast in combat (an Ale a minion pours, a rune's re-cast): the row the player's own cast
      // plays in the Shop, from the caster to this unit, INSTEAD of the tendril (owner 2026-09-24: "all spell
      // animations and sfx should be wired to play whenever a spell or minion is cast/played from any source"). The
      // same helper every other phase uses (`playCastFanOutBuffFx`), so the sound keeps its 120 ms burst gap.
      const casterEl = c.spellId && cardIds.has(c.source) ? findEl(c.source) : null;
      const casterRect = casterEl?.getBoundingClientRect();
      const casterAt = casterRect ? { x: casterRect.left + casterRect.width / 2, y: casterRect.top + casterRect.height / 2 } : null;
      if (!heroGrant && playCastFanOutBuffFx({ spellId: c.spellId, from: casterAt, target: tc, targetUid: c.target })) {
        if (!perTarget.has(c.target)) perTarget.set(c.target, authoredRollMs(c.spellId));
        continue;
      }
      // A SPELL WITH ITS OWN CAST EFFECT REPLACES THE TENDRIL (owner ruling 2026-09-24: "the growth and waking rift
      // effects should replace the tendril for a card that carried those effects, like fatecarver as an example").
      // The effect itself plays once per cast off the `sc` announcement (`spellCastFx` cue); each buff this cast
      // produced (`spellId`, stamped by `withCastingSpell`) draws no ribbon. The badge still rolls to the new value
      // on the authored clock. Unbound spells fall through to the tendril.
      if (!heroGrant && castFxReplacesTendril(c.spellId)) {
        releaseCastFx(c.spellId, c.source); // Growth's seeds leave now, and the number goes up as they land (R-GROWTH-SEEDS-01)
        if (isGrowth(c.spellId)) {
          // Cast more than once in one moment (Queen Morro, a Gilded caster): each throw leaves `SEED.again` after the one
          // before, and each one's gain rolls in as its own seeds land. One cast keeps the plain roll below.
          const list = seedStrikes.get(c.target) ?? [], n = c.count ?? 1, each = (Math.max(0, c.attack) + Math.max(0, c.health)) / n;
          for (let k = 0; k < n; k++) list.push({ gain: each, atMs: seedStepAt(list.length) / (combatSpeedRef.current > 0 ? combatSpeedRef.current : 1) });
          seedStrikes.set(c.target, list);
        }
        if (!perTarget.has(c.target)) perTarget.set(c.target, authoredRollMs(c.spellId));
        continue;
      }
      const cardId = cardIds.get(c.source) ?? '';
      const tribe = (CARD_INDEX[cardId]?.tribe ?? 'neutral') as Tribe;
      /**
       * SOURCELESS also covers a grant attributed to a NAME rather than a body (owner report 2026-09-01:
       * *"gorun's buff doesn't get added at the right time, it's at resolution"*).
       *
       * `ctx.buff`'s `source` is usually the buffer's uid, but a hero power or a rune has no body on the
       * board and passes a LABEL instead — `'Blade Mastery'`, `'Rune of the Wild Hunt'`, `'The Old Hunt'`,
       * and about twenty more. `cardIds` has no entry for those, so `findEl` found nothing and the whole cast
       * was `continue`d — dropping not just the tendril but the `scheduleRoll` with it, which is why the badge
       * sat still until the hold expired long after the swing.
       *
       * A label grant genuinely has nowhere to travel FROM, which is exactly what the sourceless path is for
       * (it rains a descend instead of drawing a tendril) — so this is the presentation it should have had all
       * along, and it now gets its number rolled on the same clock as every other buff on the swing.
       */
      /**
       * A FALLEN SOURCE STILL HAS A SLOT (owner report 2026-09-16: "Dawn Sentinel isn't triggering the
       * tendril" — see `choreo/buffSource.ts`). An Echo buffer is dead by the time its buff wave plays, so
       * `findEl` finds no body — and the old rule routed EVERY Echo buffer (`isDeathrattleBufferCard`) to the
       * sourceless path, which draws nothing. `lastRectRef` keeps every unit's last measured slot rect (the dying
       * body is still on screen for its death beat), so the ribbon streams from where the card fell — a beat
       * AFTER the death read, courtesy of `DR_BUFF_LEAD`. Also covers Wolvie's gift on the next summon and a dead
       * Grim's aura on a later Beast. Only a LABEL (hero power / rune) or a body never rendered is sourceless.
       */
      const src = resolveBuffSource({
        label: !cardIds.has(c.source), // a hero power / rune label — never a body
        live: () => { const el = findEl(c.source); if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; },
        lastSlot: () => { const r = lastRectRef.current.get(c.source); return r ? { x: r.cx, y: r.cy } : null; },
      });
      const sourceless = src.sourceless;
      // AN IMP BUFF GRINS (R-IMP-GRIN-01, owner 2026-12-17): the Wicked Grin replaces the ribbon on every Imp it lands on,
      // for either side. The number goes up as the face sinks in, also when the Imp took another buff in this moment.
      if (c.imp && isImpCard(cardIds.get(c.target))) {
        const landMs = grin(c.target, tEl, src.center ?? null, combatSpeedRef.current > 0 ? combatSpeedRef.current : 1);
        perTarget.set(c.target, Math.max(perTarget.get(c.target) ?? 0, landMs));
        continue;
      }
      // THE UNDEAD AURA RISING IS THE SOUL EDGE (R-UNDEAD-SOUL-EDGE-01, owner 2026-12-17): two blades down the card's rim
      // replace the ribbon on every Undead it lands on, for either side. The number goes up as the blades meet.
      if (isSoulBuff(c, cardIds)) {
        const freed = c.spellId === LANTERN_ID ? castLantern(c.source, [tEl])[0]! : -1; // a Lantern's: its soul, not the blades
        if (freed >= 0) { perTarget.set(c.target, Math.max(perTarget.get(c.target) ?? 0, freed)); continue; }
        const landMs = soulEdge(tEl, combatSpeedRef.current > 0 ? combatSpeedRef.current : 1);
        if (landMs >= 0) { sfx.undeadAura(); perTarget.set(c.target, Math.max(perTarget.get(c.target) ?? 0, landMs)); continue; }
      }
      // AUTHORED REPLACES STOCK, for a LABEL grant (owner 2026-09-01, Gorun's Blade Mastery). A hero power has
      // no body to travel from, so its def rides the DESCEND convention the sourceless path already sets: the
      // pair is a point above the card → the card itself, which is what `fireBuffFx` draws generically and what
      // a `travel`-anchored ribbon reads as coming down onto the minion that earned it.
      const labelFx = sourceless ? labelBuffFxFor(c.source) : null;
      // FROM THE HERO POWER BUTTON (owner report 2026-09-01: *"gorun's hero power trail isn't originating
      // from the hero power button"*). A hero power has no body on the board, but it DOES have a control on
      // screen, and that is where the player watches it charge — so a `travel`-anchored ribbon should leave
      // from there rather than from a point in space above the card, which is what a generic descend uses.
      //
      // The ENEMY's power lives in its own corner (`.opp-power`), so the side is picked from where the
      // buffed body actually is. If neither button is on screen the descend is the fallback: an effect
      // slightly out of place beats no effect at all, and that was the pre-existing behaviour.
      const heroPowerFrom = (): { x: number; y: number } => {
        const onEnemy = !frameRef.current?.player.some((u) => u.uid === c.target);
        const powerEl = document.querySelector<HTMLElement>(
          onEnemy ? '.heropowerbtn.opp-power' : '.statusbar .heropanel:not(.heropanel2):not(.equipslot) .heropowerbtn',
        ) ?? document.querySelector<HTMLElement>(onEnemy ? '.opp-power' : '.statusbar .heropowerbtn');
        const pr = powerEl?.getBoundingClientRect();
        return pr && (pr.width > 0 || pr.height > 0)
          ? { x: pr.left + pr.width / 2, y: pr.top + pr.height / 2 }
          : { x: tc.x, y: tc.y - tr.height };
      };
      if (labelFx) {
        playDef(labelFx.def, { source: heroPowerFrom(), target: tc, cursor: tc, camera: { x: window.innerWidth / 2, y: window.innerHeight / 2 } },
          { uids: { source: null, target: c.target } });
        if (labelFx.heroId) sfx.heroPower(labelFx.heroId);
        if (!perTarget.has(c.target)) perTarget.set(c.target, labelFx.def === 'gorun-hp' ? BLADE_HIT : AUTHORED_BUFF_ROLL_MS);
        continue;
      }
      // A HERO POWER with no authored def (Emissary's United Front — owner ask 2026-09-15): the GENERIC buff
      // tendril, from the hero-power button to each recipient, through the one shared `fireBuffFx` path so the
      // roll lands on the ribbon's arrival like every minion-sourced buff. Base ribbon (a hero is tribeless).
      // Before this the grant was sourceless with nothing authored — it landed with no cue at all.
      const heroFx = sourceless ? heroPowerBuffLabelFor(c.source) : null;
      if (heroFx) {
        const strikeMs = fireBuffFx({
          source: heroPowerFrom(), target: tc, cardId: '', tribe: 'neutral', sourceless: false,
          uids: { source: null, target: c.target },
          ancient: ancientOfLabel(c.source, sidePicked(c.target)), // that Ancient's own tendril once saved (R-FX-ANCIENT-TENDRIL-02)
        });
        if (heroFx.heroId) sfx.heroPower(heroFx.heroId);
        if (!perTarget.has(c.target)) perTarget.set(c.target, strikeMs);
        continue;
      }
      // AUTHORED REPLACES STOCK, for a SOURCE MINION whose own on-attack buff has no spell behind it (Paragon's
      // rally-buff, absorbed into the swing so it never reaches the `buffWave` cue). The spell path above covers
      // buffs a SPELL cast; this covers a minion buffing others directly. Bound at `buffWave`/`buffed` keyed by
      // the buffer's card — the same binding the un-absorbed wave reads — the def flies source→target IN PLACE
      // of the generic tendril (both are source→target travel effects; drawing both reads as one buff twice).
      const sc = src.center;
      // An Ancient's `trigger`-origin grant (`label` names the Ancient, `source` is the minion that set it off) plays
      // the Ancient's own tendril from that minion once one is saved, ahead of the minion's own buff def
      // (R-FX-ANCIENT-TENDRIL-02). Unsaved, it keeps the minion's presentation exactly as before.
      const ancient = ancientOfLabel(c.label, sidePicked(c.target));
      const srcAuthored = sourceless || ancientTendrilDef(ancient) ? null : sourceBuffDefFor(cardId);
      if (srcAuthored && sc) {
        // LAND WHERE THE UNIT ENDS UP (owner 2026-09-24, King Oona's banana): a summoned target is still growing
        // into its slot, and a later summon in the same cascade keeps sliding it over, so its fire-time rect is
        // not where it settles. Aim at the SETTLED slot (`settledSlotCenter`) and re-measure it on a light timer
        // for the flight only — a few layout reads per play, never one per frame — easing onto each new goal.
        // LEFT-MOST SOURCE FIRST (owner 2026-09-24, two King Oonas): several minions firing their own buff def in
        // one beat go one after another, `SOURCE_CASCADE_MS` apart (speed-scaled), instead of all at once. The
        // settled target is measured when each one actually fires, so a late one still lands on the moved unit.
        const index = srcAuthoredIndex++;
        const muteSound = srcRang.has(c.source);
        srcRang.add(c.source);
        const oneBite = bindingFor(cardId, 'watcher') !== null; // only a buffer whose watcher shows it (the Beast bite)
        const fire = (): void => {
          const liveEl = findEl(c.target) ?? tEl;
          const target = settleTarget(c.target, liveEl) ?? undefined;
          // The buffer's On Watcher effect travels from it to THIS minion (R-FX-BUFF-WATCHER-01).
          playBuffSourceWatcher(cardId, c.source, sc, { uid: c.target, at: target?.start ?? tc }, muteSound);
          const biteKey = srcAuthored + '|' + c.target;
          if (oneBite && bitten.has(biteKey)) { target?.stop(); return; }
          bitten.add(biteKey);
          // A `followSource` def rides both cards: its target end stays on the buffed minion as it moves (playDef).
          playDef(srcAuthored, { source: sc, target: target?.start ?? tc, cursor: tc, camera: { x: window.innerWidth / 2, y: window.innerHeight / 2 } },
            { uids: { source: c.source, target: c.target }, index, target: target?.get, onDone: target?.stop, muteSound, ...(intensity < 1 ? { intensity } : {}) });
        };
        const delayMs = (srcRank.get(c.source) ?? 0) * SOURCE_CASCADE_MS / (combatSpeedRef.current > 0 ? combatSpeedRef.current : 1);
        if (delayMs > 0) srcCascadeTimersRef.current.push(window.setTimeout(fire, delayMs));
        else fire();
        // THE NUMBER WAITS FOR ITS STRIKE, one gain at a time (owner 2026-09-24): no flat roll for this target —
        // each fire's gain rolls in when that fire's def reaches the unit (its target-anchored impact layer),
        // scheduled after the loop once every strike on the target is known. Casts arrive in LOG order, which is
        // the order the gains were applied, so `steppedRevealPlan` can walk the badge through each true value.
        const strikes = steppedStrikes.get(c.target) ?? [];
        strikes.push({ gain: Math.max(0, c.attack) + Math.max(0, c.health), atMs: delayMs + projectileImpactMs(srcAuthored) });
        steppedStrikes.set(c.target, strikes);
        continue;
      }
      const look = sourceless ? null : tribeLookFor(cardId, { ancient, fight: true, arrived: c.arrived, core: c.core });
      const strikeMs = fireBuffFx({
        source: sc,
        target: tc,
        cardId, tribe,
        sourceless,
        uids: { source: c.source, target: c.target },
        ...(intensity < 1 ? { intensity } : {}),
        ancient,
        arrived: c.arrived,
        core: c.core,
        ...(look ? { fight: tribeEnds(c.source, c.target) } : {}),
      });
      const gifts = giftStrikes.get(c.target) ?? [];
      gifts.push({ gain: Math.max(0, c.attack) + Math.max(0, c.health), atMs: strikeMs / (combatSpeedRef.current > 0 ? combatSpeedRef.current : 1) });
      giftStrikes.set(c.target, gifts);
      if (look) tribeGifted.add(c.target);
      if (!perTarget.has(c.target)) perTarget.set(c.target, strikeMs);
    }
    if (!rolls) return;
    for (const [target, list] of seedStrikes) if (list.length > 1 && !steppedStrikes.has(target)) steppedStrikes.set(target, list);
    // SEVERAL GAINS ON ONE ALLY (R-TRIBE-BUFF-01): each rolls in as its own effect reaches it.
    for (const target of tribeGifted) {
      const list = giftStrikes.get(target)!, stepped = steppedStrikes.get(target);
      if (stepped) stepped.push(...list); else if (list.length > 1) steppedStrikes.set(target, list);
    }
    // THE FUSE'S NUMBERS: the Health (and whatever else this moment gave the Dragon) goes up as the spark lights the fuse,
    // and the Attack Flashover gave waits for the ignite. A Dragon whose gains already step one by one adds the ignite as
    // one more step.
    for (const [target, f] of fused) {
      const speed = combatSpeedRef.current > 0 ? combatSpeedRef.current : 1;
      const stepped = steppedStrikes.get(target);
      if (stepped) { stepped.push({ gain: f.attack, atMs: f.at / speed }); continue; }
      perTarget.set(target, f.at);
      claimFuseNumber(target, performance.now() + f.at / speed);
      fuseLater(() => showAllButAttack(target, f.attack, COMBAT_HOLD_TTL_MS / speed), Math.min(FUSE.light, f.at) / speed);
    }
    const unitOf = (uid: string) =>
      frameRef.current?.player.find((u) => u.uid === uid) ?? frameRef.current?.enemy.find((u) => u.uid === uid);
    for (const [target, strikes] of steppedStrikes) {
      perTarget.delete(target);
      if (!unitOf(target)) continue;
      // A sword's Attack (R-FX-BLOODY-ALE-01) and a shield's Health (R-FX-DEFENSIVE-ALE-01) go up in one step as they land.
      scheduleSteppedRoll(target, steppedRevealPlan(strikes.map((x) => x.gain), strikes.map((x) => x.atMs)), strikes.every((x) => x.whole) ? 1 : undefined);
    }
    for (const [target, strikeMs] of perTarget) {
      const tgt = unitOf(target);
      if (!tgt) continue;
      // The HOLD is installed pre-paint by the layout effect below — deliberately NOT here. Setting it from
      // this post-paint effect meant the browser painted the already-buffed number for one frame, then the
      // hold snapped it back to the pre-buff value, then the strike released it again: the "stat goes up,
      // down, then up with the tendrils" the owner filmed (2026-07-25). This path now owns only the RELEASE
      // — and the release is a ROLL (Task 3), not a snap: `driveRoll` walks the store's hold from 0 to 1 on
      // the strike's own clock, and the badge pop fires off the value moving (`useBadgePop`), with nothing
      // else to author here. `scheduleRoll` is what actually starts that clock, on its own combat-lifetime
      // timer (Task 6) rather than one the next beat's cleanup can cancel — see its own comment.
      const ms = strikeMs / (combatSpeedRef.current > 0 ? combatSpeedRef.current : 1);
      scheduleRoll(target, ms, raised.has(target) ? KNOCK_MS : undefined);
    }
  }, [findEl, cardIds, fuseGivers, scheduleRoll, scheduleSteppedRoll, settleTarget, swingThane, blowHorns, tribeEnds]);

  /** A giver that raised itself with its allies is lit like them (R-FX-SALE-GIVER-01): when (ms at 1x), or null when it is not. Asked
   *  right after its gifts are. */
  const lightOwn = useCallback((s: SelfBuff): number | null => {
    if (forgeRef.current.due.has(s.uid)) return null; // Tankerchief has his own burst (R-TANKERCHIEF-FORGE-01)
    if (s.spellId !== undefined || !stockSelfBuff(cardIds.get(s.uid) ?? '')) return null;
    return lightGiver(tribeEnds(s.uid, s.uid));
  }, [cardIds, tribeEnds]);

  /**
   * ONE TICK PER TRIGGER FIRE (R-DEMON-DMG-BEATS-02, owner 2026-10-13: *"every trigger of the effect should get its own
   * beat ... the buffs should per tick if possible."*). Plays `ticks` (contiguous slices of one moment, one per fire
   * round: `reactionTicks`) `strideMs` apart (1x, divided by combat speed): tick k draws its own tendrils (the same
   * `fireBuffCasts` FX, numbers left to us), and every unit's badge STEPS through the true value after each tick, each
   * step landing with that tick's tendril (`steppedRevealPlan` / `scheduleSteppedRoll`, King Oona's mechanism). The beat
   * clock holds the moment for `reactionChainMs(ticks.length)`, which is this schedule's length plus the read.
   *
   * Self-buffs (Rad Rachel's own gain, Leech, Axeman) draw nothing, exactly as `fireSelfBuffs`; their step lands with
   * the tick's tendrils. Timers ride `srcCascadeTimersRef`, so a seek/reset cancels a chain mid-way.
   */
  const fireBuffChain = useCallback((ticks: ReactionTick[], strideMs: number): void => {
    const speed = combatSpeedRef.current > 0 ? combatSpeedRef.current : 1;
    const steps = new Map<string, { gain: number; atMs: number }[]>();
    // INSIDE THE PERF BAR (`chainTendrilPlan`): tendrils on every tick while the ribbons alive at once fit the budget,
    // else the full fan on the first tick only and the later ticks told by their badge steps; bursts thinned to about
    // the particle load ONE summed beat used to carry.
    const skulls = new Set([...breakSkulls({ start: ticks[0]?.start ?? 0, end: ticks[ticks.length - 1]?.end ?? 0 }, steps), ...stormRachels(ticks, strideMs, steps), ...payOverflow({ start: ticks[0]?.start ?? 0, end: ticks[ticks.length - 1]?.end ?? 0 }, steps)]); // …and so do Grim's masks, Rad Rachel's lightning and Squatimus's waves
    const allCasts = ticks.map((tk) => groupBuffCasts(tk as Moment, events, skulls, fuseGivers));
    const swung = new Set([...swingThane(allCasts.flat(), steps), ...blowHorns(allCasts.flat(), steps)]); // Lieutenant Thane's swings and Warhorn Captain's horns pace themselves, over the whole chain
    const castsPerTick = allCasts.map((l) => l.filter((c) => !swung.has(`${c.source}|${c.target}`)));
    const grins = (c: BuffCast): boolean => c.imp === true && isImpCard(cardIds.get(c.target)); // no ribbon: never thinned
    // A tribe's own effect is one light play per giver, not a fan of ribbons: it plays on every tick too (R-TRIBE-BUFF-01).
    const lookOfCast = (c: BuffCast): TribeLook | null => {
      const giver = cardIds.get(c.source);
      if (!giver || c.source === c.target || c.spellId || grins(c) || isSoulBuff(c, cardIds) || sourceBuffDefFor(giver) !== null) return null;
      return tribeLookFor(giver, { ancient: ancientOfLabel(c.label, undefined), fight: true, arrived: c.arrived, core: c.core });
    };
    const always = (c: BuffCast): boolean => grins(c) || c.source === c.target || lookOfCast(c) !== null; // (its own source: Flashover's own fuse)
    const plan = chainTendrilPlan(castsPerTick.map((c) => c.filter((x) => !always(x)).length), strideMs);
    /** Each grinning Imp's face: when it started, and when its latest buff lands (1x). */
    const faces = new Map<string, { from: number; last: number }>();
    const intensity = plan.intensity;
    ticks.forEach((tk, k) => {
      // A tick that is one more cast of Growth is one more throw of seeds: those leave `SEED.again` apart, and each tick's
      // number lands with its own seeds (R-GROWTH-SEEDS-01).
      const seeded = castsPerTick[k]!.length > 0 && castsPerTick[k]!.every((c) => isGrowth(c.spellId));
      const at = seeded ? (k * SEED.again) / speed : (k * strideMs) / speed;
      const casts = k === 0 || plan.everyTick ? castsPerTick[k]! : castsPerTick[k]!.filter(always);
      const grinning = new Set(castsPerTick[k]!.filter(grins).map((c) => c.target));
      if (casts.length) {
        const fire = (): void => { fireBuffCasts(casts, false, intensity); for (const s of groupSelfBuffs(tk as Moment, events, skulls, fuseGivers)) lightOwn(s); };
        if (at <= 0) fire();
        else srcCascadeTimersRef.current.push(window.setTimeout(fire, at));
      }
      // This tick's gain per unit (Rubies excluded: a chain never holds one, see `chainEligible`).
      const gain = new Map<string, number>();
      for (let i = tk.start; i < tk.end; i++) {
        const e = events[i];
        if (e?.type !== 'buff' || e.ruby || skulls.has(i) || swung.has(`${buffOriginOf(e)}|${e.target}`)) continue;
        gain.set(e.target, (gain.get(e.target) ?? 0) + Math.max(0, e.attack) + Math.max(0, e.health));
      }
      for (const [uid, g] of gain) {
        const list = steps.get(uid) ?? [];
        const gift = castsPerTick[k]!.find((c) => c.target === uid && lookOfCast(c) !== null);
        const mine = gift ? undefined : castsPerTick[k]!.find((c) => c.source === uid && lookOfCast(c) !== null), own = mine ? lookOfCast(mine)! : null; // it gave this tick
        const reach = gift ? tribeReach({ look: lookOfCast(gift)!, ...tribeEnds(gift.source, uid) }) : own && TRIBE_ART[own].land ? tribeHitAt(own, 0) : null;
        let landMs = seeded ? seedStepAt(k) : k * strideMs + (reach ?? TENDRIL_LAND_MS);
        if (grinning.has(uid)) { // the same answer the picture gets (`grinStep`), so the number and the ring agree
          const f = faces.get(uid), step = grinStep(f ? k * strideMs - f.from : null, f?.last);
          const start = f && !step.fresh ? f.from : k * strideMs;
          faces.set(uid, { from: start, last: step.land });
          landMs = start + step.land;
        }
        list.push({ gain: g, atMs: landMs / speed });
        steps.set(uid, list);
      }
    });
    const unitOf = (uid: string) =>
      frameRef.current?.player.find((u) => u.uid === uid) ?? frameRef.current?.enemy.find((u) => u.uid === uid);
    for (const [uid, list] of steps) {
      if (!unitOf(uid)) continue;
      scheduleSteppedRoll(uid, steppedRevealPlan(list.map((x) => x.gain), list.map((x) => x.atMs)));
    }
  }, [breakSkulls, stormRachels, payOverflow, events, cardIds, fuseGivers, fireBuffCasts, scheduleSteppedRoll, swingThane, blowHorns, tribeEnds, lightOwn]);

  // Fire a moment's SELF-buffs (a unit empowering ITSELF): one in-place pulse per unit, then after its own
  // hold time, roll its badge from the pre-buff value to the new one — the blast "causes" the tick. Shared by
  // the `buffWave` path (`onSelfBuffs`) and the attack-wind-up path (on-attack / on-ally-attack self-buffers
  // absorbed into the exchange, which `groupBuffCasts` deliberately skips). Same combat-lifetime registry as
  // `fireBuffCasts` above, via `scheduleRoll` — not the caller's per-beat `timers`.
  const fireSelfBuffs = useCallback((selfBuffs: SelfBuff[]): void => {
    const unitOf = (uid: string) =>
      frameRef.current?.player.find((u) => u.uid === uid) ?? frameRef.current?.enemy.find((u) => u.uid === uid);
    for (const s of selfBuffs) {
      const el = findEl(s.uid);
      if (!el) continue;
      // SLOT, not mid-flight: an ON-ATTACK self-buff is absorbed into the wind-up, so this fires while the
      // unit is leaning back — and the pulse marks the unit, so it belongs where the unit lives.
      const { cx, cy } = layoutRectOf(el);
      // AUTHORED REPLACES STOCK — the third path, and the last one (owner report 2026-09-01: *"they are also
      // triggering a 'self buff' animation and i want to remove that animation"*). A spell that buffs a RANDOM
      // friendly can roll its own caster; that buff has `source === target`, so it is sorted here rather than
      // into the tendril channel and needed the identical rule. Same helper, so all three paths agree.
      //
      // The def plays HERE rather than being skipped outright: this body was buffed like any other, so the
      // spell's effect belongs on it — dropping the pulse without playing the def would leave the one minion
      // the spell hit hardest showing nothing at all.
      // …and so does a caster that chose itself for Front to Back: the book claps on it (R-FX-FRONT-TO-BACK-01).
      const claps = combatCast(s.spellId, s.uid, s.uid, el, s.attack + s.health, s.count) ?? combatSwords(s.spellId, s.uid, s.uid, el, s.count) ?? combatShields(s.spellId, s.uid, el, s.count);
      if (claps) {
        if (!unitOf(s.uid)) continue;
        if (claps.length > 1 || isWholeAle(s.spellId)) scheduleSteppedRoll(s.uid, steppedRevealPlan(claps.map(() => Math.max(0, s.attack + s.health) / claps.length), claps), isWholeAle(s.spellId) ? 1 : undefined);
        else scheduleRoll(s.uid, claps[0]!, isChampionsAle(s.spellId) ? KNOCK_MS : undefined);
        continue;
      }
      const authored = authoredBuffDefFor(s.spellId);
      if (authored !== null) {
        const at = { x: cx, y: cy };
        playDef(authored, { source: at, target: at, cursor: at, camera: { x: window.innerWidth / 2, y: window.innerHeight / 2 } },
          { uids: { source: s.uid, target: s.uid } });
        if (unitOf(s.uid)) scheduleRoll(s.uid, authoredRollMs(s.spellId));
        continue;
      }
      // …and a per-buff spell row (an Ale) that rolled its own caster plays on it too (see `fireBuffCasts`).
      if (playCastFanOutBuffFx({ spellId: s.spellId, from: null, target: { x: cx, y: cy }, targetUid: s.uid })) {
        if (unitOf(s.uid)) scheduleRoll(s.uid, authoredRollMs(s.spellId));
        continue;
      }
      // …and the Undead that raised its own Aura (Deathswarmer's Shout set off in a fight) gets its blades with the rest.
      if (isSoulBuff({ source: s.uid, target: s.uid, ...(s.spellId !== undefined ? { spellId: s.spellId } : {}) }, cardIds)) {
        const freed = s.spellId === LANTERN_ID ? castLantern(s.uid, [el])[0]! : -1;
        if (freed >= 0) { if (unitOf(s.uid)) scheduleRoll(s.uid, freed); continue; }
        const landMs = soulEdge(el, combatSpeedRef.current > 0 ? combatSpeedRef.current : 1);
        if (landMs >= 0) { sfx.undeadAura(); if (unitOf(s.uid)) scheduleRoll(s.uid, landMs); continue; }
      }
      // …and a caster buffed by its own travelling cast (Sparkscale's Growth) gets its seeds and its number with the rest.
      if (castFxTravels(s.spellId)) {
        const n = isGrowth(s.spellId) ? s.count ?? 1 : 1, speed = combatSpeedRef.current > 0 ? combatSpeedRef.current : 1;
        for (let k = 0; k < n; k++) releaseCastFx(s.spellId, s.uid);
        if (!unitOf(s.uid)) continue;
        // Its own number goes up once per throw too, with everyone else's.
        if (n > 1) scheduleSteppedRoll(s.uid, steppedRevealPlan(Array.from({ length: n }, () => (Math.max(0, s.attack) + Math.max(0, s.health)) / n), Array.from({ length: n }, (_, k) => seedStepAt(k) / speed)));
        else scheduleRoll(s.uid, authoredRollMs(s.spellId));
        continue;
      }
      const cardId = cardIds.get(s.uid) ?? '';
      // GENERIC SELF-BUFF PULSE REMOVED 2026-09-02 (owner ask: replace every stock buff cue with an authored
      // pixi effect). The moment + its roll are kept — `cfg` still supplies the hold time so the badge rolls on
      // the same clock — and a replacement effect can fire here off `cx,cy`. Draws nothing in the meantime.
      const cfg = PULSE_PRESETS[pulsePreset(cardId, (CARD_INDEX[cardId]?.tribe ?? 'neutral') as Tribe)];

      const tgt = unitOf(s.uid);
      if (!tgt) continue; // no frame entry → nothing to release
      // Hold installed pre-paint by the layout effect below (see the note in `fireBuffCasts`); release only
      // — and the release is a roll now (Task 3): `driveRoll` walks the store's hold on the pulse's clock.
      const pulseHoldMs = (lightOwn(s) ?? cfg.holdMs) / (combatSpeedRef.current > 0 ? combatSpeedRef.current : 1);
      scheduleRoll(s.uid, pulseHoldMs);
    }
  }, [findEl, cardIds, scheduleRoll, lightOwn]);

  /** He has fallen: his card burns away as the purple skull over it bursts. */
  const burnGrimCard = useCallback((uid: string): void => {
    const el = findEl(uid), slide = followSlot(el);
    if (el) burnGrim(uid, el, { speed: combatSpeedRef.current, ...(slide ? { slide } : {}) });
  }, [findEl]);
  /** Executes, ready to play: who falls, to whom, and which way the blow goes (slot to slot, wherever the two stand now). */
  const strikesOf = useCallback((kills: readonly ExecuteKill[]): Strike[] => kills.map((k) => {
    const el = findEl(k.victim) as HTMLElement | null, wearer = k.wearer ? findEl(k.wearer) as HTMLElement | null : null;
    const v = el && layoutRectOf(el), w = wearer && layoutRectOf(wearer);
    // Grim and Jensen & Fi fall in a way of their own.
    const own = grimFires.some((g) => g.uid === k.victim && g.died !== undefined) || gifts.some((g) => g.uid === k.victim);
    return { victim: k.victim, el, wearer, whole: !k.returns && !own, dir: v && w ? Math.atan2(v.cy - w.cy, v.cx - w.cx) : v && v.cy > window.innerHeight / 2 ? Math.PI / 2 : -Math.PI / 2 };
  }), [findEl, grimFires, gifts]);
  const skullRate = (): number => Math.max(0.05, combatSpeedRef.current) / pixiFx.getTimeScale();
  /** One of Dawnclaw's calls, starting now (R-DAWNCLAW-WRAP-01). */
  const callWrap = useCallback((plan: WrapPlan, speed: number): void => {
    const end = (uid: string): WrapEnd => { const unit = findEl(uid); return { unit, slot: unit ? layoutRectOf(unit) : lastRectRef.current.get(uid) ?? null }; };
    playWrapCall({ key: plan.call.source, caller: end(plan.call.source), targets: plan.call.targets.map(end), spirit: plan.spirit, speed });
  }, [findEl]);
  /** The same for a moment whose other buffs play as they always do: his numbers are scheduled here, and the rest are handed on. */
  const playSkulls = useCallback((m: { start: number; end: number }): { casts: (l: BuffCast[]) => void; selfs: (l: SelfBuff[]) => void } => {
    const strikes = new Map<string, { gain: number; atMs: number }[]>();
    const lash = lashGains(m);
    const took = new Set([...breakSkulls(m, strikes), ...stormRachels([m], 0, strikes), ...payOverflow(m, strikes), ...lash.took]), mine = new Set<string>(); // …and Rad Rachel's lightning, Squatimus's waves and Spinetail's whip
    for (const i of took) { const e = events[i]; if (e?.type === 'buff') mine.add(`${e.source}|${e.target}`); }
    for (const [uid, list] of strikes) scheduleSteppedRoll(uid, steppedRevealPlan(list.map((x) => x.gain), list.map((x) => x.atMs)));
    return {
      casts: (l) => {
        const rest = mine.size ? l.filter((c) => !mine.has(`${c.source}|${c.target}`)) : l, shared = rest.filter((c) => strikes.has(c.target));
        if (rest.length > shared.length) fireBuffCasts(rest.filter((c) => !strikes.has(c.target)));
        if (shared.length) fireBuffCasts(shared, false); // the number is already on its way, whole
      },
      selfs: (l) => { const rest = l.filter((b) => !strikes.has(b.uid) && b.uid !== lash.giver); if (rest.length) fireSelfBuffs(rest); },
    };
  }, [breakSkulls, stormRachels, payOverflow, lashGains, events, fireBuffCasts, fireSelfBuffs, scheduleSteppedRoll]);

  // Track tab visibility (drives the pause-while-hidden gate on the beat clock).
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const onVis = (): void => setHidden(document.hidden);
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  // Show the flying "→ hand" card only while its `toHand` beat is current; clear on any other beat.
  useEffect(() => {
    const beat = active ? beats[beatIdx] : undefined;
    // YOUR hand only: a foe's grant (side-tagged since R-SYMMETRY-01) is logged, not flown into your hand.
    if (beat && beat.primary.type === 'toHand' && beat.primary.side === 'player' && inHandRange(beat.start, ownHand)) { handGrantUpRef.current = true; setHandGrant({ cardId: beat.primary.cardId, key: beatIdx }); }
    else if (handGrantUpRef.current) { handGrantUpRef.current = false; setHandGrant(null); }
    // `seekNonce`: `resetTo` nulls the flying card, so without this a re-seek onto a `toHand` beat would
    // clear the grant and never restore it — that moment's animation just wouldn't replay.
  }, [active, beatIdx, seekNonce, beats]);

  // MIRROR SHEEN (R-MIRROR-TENDRIL-FX-01, `choreo/channels/wardFlights.ts`): the broken Ward charges the rune, and the
  // rune's tendril carries its glass into the enemy.
  const wardFlights = useMemo(() => planWardFlights(beats, events), [beats, events]);
  const wardBreaks = useMemo(() => new Set(wardFlights.filter((f) => f.parts > 0).map((f) => f.breakIdx)), [wardFlights]);
  /** This Ward break is told by its own glass, so the stock pop stands down (only when the effect can really play). */
  const thrownWard = useCallback((i: number): boolean => wardBreaks.has(i) && canPlayDefs(), [wardBreaks]);
  // Launch on the beat the Ward breaks. A LAYOUT effect, so the glass is up in the paint that drops the dome, and so the
  // clock effect below already knows the tendril is on its way.
  useLayoutEffect(() => {
    const def = bindingFor(WARD_FLIGHT_RUNE, 'damage')?.def;
    if (!active || wardFlights.length === 0 || !def || !canPlayDefs()) return;
    const shownBeat = beatIdx - 1;
    const launcher = wardLauncherRef.current;
    const boxOf = (uid: string): { cx: number; cy: number; w: number; h: number } | null => {
      const r = findEl(uid)?.getBoundingClientRect(); // LIVE, like every Ward break: the dome rides its minion's lunge
      return r && r.width > 0 ? { cx: r.left + r.width / 2, cy: r.top + r.height / 2, w: r.width, h: r.height } : null;
    };
    const slotOf = (uid: string): ReturnType<typeof boxOf> => { const el = findEl(uid); return el ? layoutRectOf(el) : null; };
    // A Skip's turbo races the FX clock itself, so the rate handed to the effect is what that clock does not already have.
    const speed = Math.max(0.05, combatSpeedRef.current) / pixiFx.getTimeScale();
    for (const f of wardFlights) {
      if (f.launchBeat === shownBeat && !launcher.has(f.id)) {
        if (f.parts > 0 && f.part === 0) sfx.shieldBreak();
        launcher.launch(f, def, speed, boxOf(f.from), slotOf);
      }
      if (f.hitBeat !== shownBeat) continue;
      // A hit that the enemy's own Ward takes pops that Ward as the tendril lands (unless that Ward throws its own glass).
      const m = beats[shownBeat]!;
      for (let i = m.start; i < m.end; i++) {
        const e = events[i];
        if ((e?.type !== 'shield' && e?.type !== 'wardDowngrade') || e.target !== f.target || runeOfHit(e) !== WARD_FLIGHT_RUNE || thrownWard(i) || contactWardIdxRef.current.has(i)) continue;
        contactWardIdxRef.current.add(i);
        (e.type === 'shield' ? breakShieldAura : crackResilientWard)(boxOf(e.target), e.target);
      }
    }
  }, [active, beatIdx, seekNonce, wardFlights, beats, events, findEl, thrownWard]);

  // THE PARTING GIFT (R-JENSEN-GIFT-01): thrown as Jensen & Fi fall, and the beat that takes the killer off the board sets it off. A
  // LAYOUT effect: the killer's card and the blast change places in one paint, and the clock below already knows the fuse is lit.
  useLayoutEffect(() => {
    if (!active || gifts.length === 0 || beatIdx === 0) return;
    const m = beats[beatIdx - 1], plays = giftPlaysRef.current, speed = combatSpeedRef.current > 0 ? combatSpeedRef.current : 1;
    if (!m) return;
    const toss = (g: Gift, o: { leadMs?: number; due?: boolean }): void => {
      const was = lastRectRef.current.get(g.uid);
      plays.set(g.hit, throwGift(findEl(g.target), findEl(g.uid), was ? { x: was.cx, y: was.cy, w: was.w } : null, { speed, ...o }));
    };
    const due = giftAt(gifts, m);
    if (due) {
      const h = plays.get(due.hit);
      if (h) h.blow(); else toss(due, { due: true });
      consequenceLedgerRef.current.note(performance.now(), (GIFT.end - GIFT.blow) / speed);
    }
    for (const g of giftsThrownIn(gifts, m)) if (!plays.has(g.hit) && g !== due) toss(g, { leadMs: giftLeadMs(g, events, m, attackerOfImpact(beats, beatIdx - 1)) });
  }, [active, beatIdx, seekNonce, beats, events, findEl, gifts]);

  // Advance one beat at a time (a beat = an action + all its result events) — only once `active` (the intro
  // animation has finished and the fight is on), and NOT while the tab is hidden (so beats + GSAP lunges
  // don't pile up in the background and fire as one loud burst on tab-in; the clock resumes on return).
  useEffect(() => {
    // `paused` (a fullscreen overlay — Leaderboard / Balance Report / Career — is open) freezes the beat clock
    // just like `hidden` (backgrounded tab): the replay + its per-beat sfx stop, and resume when it's dismissed.
    if (!active || hidden || paused || beatIdx >= beats.length) return;
    // The moment on screen is beats[beatIdx-1]; the clock decides how long it stays before beats[beatIdx].
    // EXCEPT the attack-wind-up → its impact transition: the choreo engine's GSAP timeline (see the layout
    // effect below, `runAttackExchangeCues`) advances that one itself, anchored at the lunge's real
    // `contact` position — the former clock.ts smack-lead weld is retired, not duplicated here.
    const shown = beatIdx > 0 ? beats[beatIdx - 1] : undefined;
    if (shown?.kind === 'attackExchange' && engineAdvancingRef.current) return;
    const next = beats[beatIdx]!;
    let d = holdMs(next, shown, combatSpeedRef.current);
    // A minion still arriving from the hand (R-HANDSUMMON-FX-01) finishes landing before the next beat shows: the
    // flight's remaining real time is a floor on this hold (0 when none runs, so every other fight is unchanged).
    d = Math.max(d, handSummonRemainingMs());
    // A Deathrattle summon (skull) or a Rise return (body fade) waits for the death to read — and an attacker
    // to settle home — before the consequence-overlap gap, so the tokens/returned body land AFTER the proc
    // reads, not on top of it.
    const atkUid = attackerOfImpact(beats, beatIdx - 1);
    // A Fel-Spikes-style Echo: the death holds for EXACTLY the volley's launch + travel — REPLACING the base
    // hold, not adding to it — so the damage numbers land ON the spike's strike, not a base-hold later (owner:
    // the damage felt late). The launch+travel is already ample death-read time, so nothing is lost.
    // …and a RUNE's spikes (R-RUNE-SPIKE-FX-01) the same way: they launched as `shown` played, so the hits wait for them.
    // …and a RICOCHET's splash (keyword `RC`): its bounce launched as the impact beat (`shown`) played, so the splash
    // beat waits for the fragments to land and its numbers pop on the landing (`ricochetLeadMs`, R-RICOCHET-01).
    // The bounce launched on the IMPACT beat, which may be a beat or two back (a target's on-damaged reaction can sit
    // between the hit and the splash), so the hold is what is LEFT of its flight, never less than one frame.
    const ricoLead = shown ? ricochetLeadMs(next, events) : 0;
    const ricoT0 = ricoLead > 0 ? ricochetLaunchRef.current.get(next.start) : undefined;
    const ricoHold = ricoLead > 0 ? Math.max(1, ricoT0 !== undefined ? ricoLead - (performance.now() - ricoT0) * combatSpeedRef.current : ricoLead) : 0;
    const echoHold = Math.max(echoDeliveryLead(shown, next, events, cardIds, atkUid), shown ? runeSpikeLead(next, events) : 0, ricoHold);
    if (echoHold > 0) {
      // A later wave of a volley already in flight waits for its real contact: counted from the last beat, each beat's
      // commit time would add up and the number would trail the crystal.
      const due = next.primary.wave !== undefined ? echoContactsRef.current.get(next.primary.wave) : undefined;
      d = due !== undefined ? Math.max(1, due - performance.now()) : echoHold / combatSpeedRef.current;
    } else {
      // Hold for the death cascade's consequence (DR summon / Rise return), OR — with no consequence — for a
      // plain attacker being pulled home to die in its slot. Max: a Rise/DR lead already covers its pull.
      const lead = Math.max(
        deathConsequenceLead(shown, next, events, cardIds, atkUid, beats.slice(Math.max(0, beatIdx - 3), Math.max(0, beatIdx - 1))),
        pulledHomeAttackerHold(shown, atkUid, events, cardIds),
        // A REBIRTH finishes re-forming out of its fire before anything else plays (owner 2026-09-26).
        rebirthSettleLead(shown, events),
        // A PARKED attacker's own damage beat waits a moment first (owner ask 2026-09-01: *"we need a slight
        // delay after the final resolution before the echohorn actually commits its attack"*). Its forced Echo
        // has just finished — a spray, a charger's whole exchange — and the swing it has been holding should
        // read as a separate, deliberate act rather than the tail of that.
        //
        // Deliberately ADDITIVE, through this same `lead` path every other consequence hold uses. The previous
        // attempt REPLACED the hold and fired the release from this effect while the park was also driving the
        // advance — two owners of one clock, which is what desynced the frame. This only lengthens a beat; it
        // moves no callbacks and changes nothing about who advances.
        parkedCommitLead(next, events),
      );
      if (lead) d += lead / combatSpeedRef.current;
    }
    // Grim's Echo: his purple skull to its burst, the mask to its break, his numbers to their read (R-GRIM-SKULL-01).
    if (shown) {
      const grim = grimHold(grimFires, shown, next, atkUid);
      if (grim.exact !== undefined) d = grim.exact / combatSpeedRef.current;
      else if (grim.floor !== undefined && shown.primary.type !== 'attack') d = Math.max(d, grim.floor / combatSpeedRef.current);
    }
    // A grin has to land, and its number has to start, before anything else happens to that Imp (R-IMP-GRIN-01).
    if (shown && buffsAnImp(events, shown.start, shown.end, cardIds)) d = Math.max(d, GRIN_READ_MS / combatSpeedRef.current);
    // …and every cut of a Red Rake has to land before what answers it (R-FX-RED-RAKE-01): a reaction would otherwise beat the hit.
    if (shown && rakeRef.current.start === shown.start && rakeRef.current.until > 0) d = Math.max(d, rakeRef.current.until - performance.now());
    // …and Lieutenant Thane's wave has to land, when his Rally is set off without an attack (his own swing waits in its wind-up).
    if (shown && shown.primary.type !== 'attack') d = Math.max(d, clangBeatMs(clangSwings(events, shown, cardIds)) / combatSpeedRef.current);
    // …and every horn Warhorn Captain sounds in this beat, so two Shouts are seen as two (R-CAPTAIN-HORN-01).
    if (shown && shown.primary.type !== 'attack') d = Math.max(d, hornBeatMs(hornFires(events, shown, cardIds)) / combatSpeedRef.current);
    // AN OVERFLOW (R-SQUATIMUS-WRAITHS-01): the bodies leap as the first arrival lands, and nothing follows until the last
    // number it carries has gone up.
    if (shown && next.kind === 'buffWave' && shown.primary.type === 'summon' && payoutFrom(payouts, next)) d = Math.min(d, LEAP_AFTER_ARRIVAL_MS / combatSpeedRef.current);
    if (shown) for (const p of payoutsIn(payouts, shown)) {
      const play = payoutPlaysRef.current.get(p.echo);
      if (!p.buffs.some((b) => b.i >= shown.end)) d = Math.max(1, payoutHoldMs(play?.plan.last ?? payoutLast(p), next) / combatSpeedRef.current - (play ? performance.now() - play.born : 0));
    }
    // A big kill's ring-out (R-HIT-CLATTER-01): its deaths start late, so whatever follows them does too.
    d += deathWaitHoldMs(shown, combatSpeedRef.current);
    // Jensen & Fi's gift: the killer goes as the fuse runs out, and the blast is seen before anything follows it (R-JENSEN-GIFT-01).
    const gift = giftAt(gifts, next);
    if (gift) d = Math.max(1, giftPlaysRef.current.get(gift.hit)?.blowIn() ?? (shown ? giftHoldMs(gift, events, shown, atkUid) / combatSpeedRef.current : d));
    else if (giftAt(gifts, shown)) d = Math.max(d, GIFT.read / combatSpeedRef.current);
    // A wave pass with a `settleMs` (Gasket) stays a breath longer after its damage, before whatever follows.
    const settle = passSettleMs(shown, events, cardIds, bindingFor);
    if (settle > 0) d += settle / combatSpeedRef.current;
    // MIRROR SHEEN (R-MIRROR-TENDRIL-FX-01): its hit is due when the tendril lands, read off the effect's own clock.
    if (wardFlights.length > 0) {
      const launcher = wardLauncherRef.current;
      const flying = wardFlights.find((f) => beatIdx > f.launchBeat && beatIdx <= f.hitBeat && launcher.has(f.id));
      if (flying) {
        const pace = launcher.pace(flying.id);
        const hold = wardFlightHold(wardFlights, beatIdx, isWardPulse(next, events), d / pace, (id) => launcher.left(id));
        if (hold !== null) d = Math.max(hold * pace, handSummonRemainingMs());
      }
    }
    // Brakka's blow lands whole: the rest of one the log splits at a Ward shows with its first part (R-BRAKKA-CUT-01).
    if (atkUid !== null && cardIds.get(atkUid) === BRAKKA_ID && sameBlow(shown, next, events)) d = 1;
    // A PARKED swing whose own damage beat is `next`: after the stillness, RESUME the strike and let its real
    // contact advance the clock — exactly what an ordinary swing's lunge does. The clock used to advance on the
    // timer alone and the layout effect resumed the strike as the damage beat became current, so the numbers
    // and the health had already changed while the attacker was still travelling — *"they attack immediately /
    // resolve their attack extremely fast"* (owner 2026-09-01, on a Shout re-fire; the same gap Echohorn's
    // forced Echo had carried as a known issue). Guarded so a park with no live timeline falls back to the
    // timer, and a fallback timer covers a resumed timeline whose contact never comes.
    const held = heldLungeRef.current;
    if (parkedCommitLead(next, events) > 0 && held && !held.resumed) {
      let fallback: number | null = null;
      let done = false;
      const go = (): void => {
        if (done) return;
        done = true;
        if (fallback !== null) window.clearTimeout(fallback);
        parkedContactRef.current = null;
        setBeatIdx((k) => k + 1);
      };
      const id = window.setTimeout(() => {
        const h = heldLungeRef.current;
        if (!h || h.resumed) { go(); return; }
        h.resumed = true;
        parkedContactRef.current = go;
        fallback = window.setTimeout(go, PARKED_RESUME_FALLBACK_MS / combatSpeedRef.current);
        h.tl.play(); // strike → contact (→ `go`) → settle, out of the held pose
      }, d);
      return () => { window.clearTimeout(id); if (fallback !== null) window.clearTimeout(fallback); };
    }
    // A pass drawn by a SCENE (Gasket's roar, R-FELFIRE-FX-01) shows in `d` ms: it starts drawing in now, to land with it.
    const pass = scenePassOf(next, events, cardIds, bindingFor);
    if (pass) gasketInhale(pass.wave, () => gasketBodies(pass.source, pass.struck), d, combatSpeedRef.current);
    // DAWNCLAW CALLS BOTH NEIGHBOURS AT ONCE (R-DAWNCLAW-WRAP-01): its spirit (or its card) calls during this wait, and both Shouts
    // land at its end.
    const wrap = wrapHold(events, shown ?? null, next, atkUid, d * combatSpeedRef.current);
    let wrapCue: number | null = null;
    if (wrap) {
      const speed = combatSpeedRef.current;
      d = wrap.exact / speed;
      wrapCue = window.setTimeout(() => callWrap(wrap, speed), wrap.at / speed);
    }
    // DRAKKO MAKES A SHOUT GO OFF AGAIN (R-DRAKKO-BEAT-01): his heart beats through the end of this wait, once for each repeat.
    const again = drakkoRepeatOf(next);
    let heart: number | null = null;
    if (again && drakkoBeatAtRef.current !== next.start) {
      const speed = combatSpeedRef.current, lead = drakkoBeatLead(d, speed);
      d = lead.hold;
      const end = (uid: string): BeatEnd => { const unit = findEl(uid); return { unit, slot: unit ? layoutRectOf(unit) : lastRectRef.current.get(uid) ?? null }; };
      heart = window.setTimeout(() => { drakkoBeatAtRef.current = next.start; playSecondBeat({ drakko: end(again.drakko), minion: end(again.target), speed }); }, lead.at);
    }
    // GALLOWS' RALLY, SET OFF WITHOUT A SWING (R-GALLOWS-AXE-01): he throws through the end of this wait, and the axe sticks in as the
    // damage shows. One already in the air (the clock was re-armed) keeps its own landing time.
    const thrown = freeAxes(events, next);
    let axe: number | null = null;
    if (thrown) {
      const speed = combatSpeedRef.current, flight = AXE.hit / speed, air = freeAxeRef.current;
      if (air?.start === next.start) d = Math.max(1, air.due - performance.now());
      else {
        d = Math.max(d, flight);
        axe = window.setTimeout(() => {
          freeAxeRef.current = { start: next.start, due: performance.now() + flight };
          throwAxes(findEl(thrown.thrower), thrown.hits, findEl, freeClock(speed), speed);
        }, d - flight);
      }
    }
    // PICKY DRAGON, SET OFF WITHOUT A SWING (R-PICKY-SAME-AGAIN-01): the next attack waits until his card is in the hand.
    if (next.primary.type === 'attack') d = Math.max(d, pickDueRef.current - performance.now());
    // CHRONOS DRAWS IN TIME (R-CHRONOS-DRAW-01): an End of Turn he repeats mid-fight; his lead-in plays through the end of this wait.
    const drawnIn = chronosRepeatOf(next);
    let drawing: number | null = null;
    if (drawnIn && chronosDrawAtRef.current !== next.start) {
      const speed = combatSpeedRef.current, lead = chronosLeadIn(d, speed);
      const end = (uid: string): BeatEnd => { const unit = findEl(uid); return { unit, slot: unit ? layoutRectOf(unit) : lastRectRef.current.get(uid) ?? null }; };
      drawing = window.setTimeout(() => {
        chronosDrawAtRef.current = next.start;
        playDrawingInTime({ chronos: end(drawnIn.chronos), repeats: [{ at: lead.lead, lead: lead.lead, minion: end(drawnIn.target) }], release: lead.lead + DRAW.out, speed });
      }, lead.at);
    }
    // A RISE GATHERS (R-FX-RISE-RETURN-01): the pieces of a body whose return is the next beat are drawn back in through the end of this
    // wait, and it is whole as that beat starts. The wait is as long as it always was.
    // A REBIRTH's white streams (R-REBIRTH-FX-01) run up in the end of the same wait.
    const rising: string[] = [], rebirths: string[] = [];
    for (let i = next.start; i < next.end; i++) { const e = events[i]; if (e?.type === 'reborn') (e.rebirth ? rebirths : rising).push(e.target); }
    const streamMs = REBIRTH.gather / combatSpeedRef.current;
    const streams = rebirths.length === 0 ? null : window.setTimeout(() => { for (const uid of rebirths) gatherRebirth(uid, Math.min(d, streamMs)); }, Math.max(0, d - streamMs));
    const gatherMs = RISE.gather / combatSpeedRef.current;
    const gather = rising.length === 0 ? null : window.setTimeout(() => { for (const uid of rising) gatherRise(uid, Math.min(d, gatherMs)); }, Math.max(0, d - gatherMs));
    const id = window.setTimeout(() => setBeatIdx((k) => k + 1), d);
    return () => { window.clearTimeout(id); if (gather !== null) window.clearTimeout(gather); if (streams !== null) window.clearTimeout(streams); if (heart !== null) window.clearTimeout(heart); if (axe !== null) window.clearTimeout(axe); if (wrapCue !== null) window.clearTimeout(wrapCue); if (drawing !== null) window.clearTimeout(drawing); };
    // `seekNonce`: not a cue, but a same-index re-seek must RESTART this hold rather than inherit whatever
    // remains of the original one — re-seek late in a beat and the replayed cues would be cut off almost
    // immediately, showing a flash instead of the moment. The cleanup clears the pending timeout, so the
    // extra dep can only restart the timer; it can never double-advance.
  }, [active, hidden, paused, beatIdx, seekNonce, beats, combatSpeed, events, cardIds, wardFlights, grimFires, gifts, payouts]);

  // Hold on the final beat: once the clock reaches the end, wait FINAL_HOLD_MS before reporting `done` — so
  // the last kill's death collapse + damage float fully play before cleanup + the round-end UI take over.
  // A `returning` death in the LAST beat needs a longer, WALL-CLOCK floor: the pull-home fade is fixed CSS
  // (`.dying.dr.returning` ends ≈ 0.72s delay + 0.42s fade = 1.14s regardless of combatSpeed), while finalHold
  // divides by speed — without the floor the fight settles at ~900ms (or less at higher speed) and rips the
  // last clash's returning card out mid-fade (the end-of-fight blink).
  useEffect(() => {
    if (!active || !replayComplete) return;
    const last = beats[beats.length - 1];
    // The floor is that death's OWN pull-home hold + a small buffer for the fade's tail — so a plain trade
    // settles ~200ms sooner than a Deathrattle one instead of everything paying the DR figure.
    const pull = last ? pulledHomeAttackerHold(last, attackerOfImpact(beats, beats.length - 1), events, cardIds) : 0;
    // A PUMMEL fire on the killing blow (Goldvein / Han Gover, 2026-09-21) adds a third, WALL-CLOCK
    // floor: the owner's `pummel-trigger` must play out in full before `done` starts the hand-off. Pure —
    // see `choreo/finalHold.ts` for the argument and the tests.
    const hold = finalHoldMs(last, events, cardIds, {
      finalHold: getChoreoConfig().finalHold, combatSpeed, pull,
      pendingPummelMs: pummelRemainingMs(lastPummelFireRef.current, performance.now()),
      pendingConsequenceMs: consequenceLedgerRef.current.remainingMs(performance.now()),
    }) + deathWaitHoldMs(last, combatSpeed);
    // THE FINAL BEATS' CONSEQUENCES FINISH FIRST (R-FINAL-CONSEQUENCES-01). The last beat's cues may fire in the same
    // commit as this effect (or a beat timer a moment later), so the ledger is read AGAIN when the hold runs out: a
    // consequence still running then (an Avenge tendril launched with the last beat) is waited out, re-checked, and
    // only an empty ledger reports `done`. Nothing pending → `done` at the same instant as before.
    let t = 0;
    const settle = (): void => {
      const left = consequenceLedgerRef.current.remainingMs(performance.now());
      if (left > 0) t = window.setTimeout(settle, left);
      // THE FIGHT IS OVER (R-COMBAT-END-STATS-01): whatever is still withheld lands now, quietly, in the same
      // commit as `done`. Nothing is left to roll or pop on the finished board.
      else { settleStats(); setFinished(true); }
    };
    t = window.setTimeout(settle, hold);
    return () => window.clearTimeout(t);
  }, [active, replayComplete, combatSpeed, beats, events, cardIds, endNonce, settleStats]);

  // Trigger-medallion pulse — when a unit's EFFECT fires this beat (Start-of-Combat, Deathrattle/summon,
  // buff/aura, Rally, Avenge, Sergeant's HP-grant, Reborn), its trigger icon releases a ring of energy.
  // We tag the acting unit's uid, then clear it after the pulse animation so it always completes (and a
  // re-trigger restarts it). Held a fixed ~1.15s (glow flash + delayed ring) regardless of combat speed.
  useEffect(() => perfMonitor.measure('choreo:step', () => {
    if (!active || beatIdx === 0) return;
    const beat = beats[beatIdx - 1];
    if (!beat) return;
    const trig = new Set<string>(); // the units that show the stock medallion pulse
    const beatWatchers: string[] = [];
    // The player's uids: the initial player board + every player-side summon in the whole log. Enemy-sourced
    // narrations (spell power, auras) are filtered against this so they never draw on the player's board and
    // vice-versa. Cheap — a Set built once per beat effect from data already in scope.
    // + the teammate's board that steps in on a `tagIn` (R-DUOS-FX-01).
    const playerUids = playerUidsOfFight; // (built once per fight, below the hook's lookups; it was rebuilt here every beat)
    // Refresh the last-known rects for everyone still on screen, THEN resolve anchors below through
    // `anchorOf`. Order matters: a unit that dies in this beat is already gone from the DOM, so its entry has
    // to come from the previous beat's snapshot.
    // BOTH sides (2026-09-16): a fallen ENEMY Echo buffer streams its tendril from its last slot too
    // (`fireBuffCasts`), so the enemy board's rects are kept as well.
    // ONE query for the units on screen (R-PERF-COMBAT-FOLD-01), not one per body the fight ever had: this looped
    // every uid of the fight (50-150 in a summon-heavy one) through a document-wide `querySelector`, and a fallen
    // body's selector misses, so each miss walked the whole document. The first element per uid in document order is
    // the one `findEl` would have returned (a unit's wrapper comes before the card inside it).
    const rects = lastRectRef.current;
    const swept = new Map<string, Element>();
    for (const el of document.querySelectorAll('[data-zone="warband"] [data-uid], [data-zone="tavern"] [data-uid]')) {
      const uid = el.getAttribute('data-uid');
      if (!uid || swept.has(uid) || !cardIds.has(uid)) continue;
      swept.set(uid, el);
    }
    for (const [uid, r] of layoutRectsOf(swept)) rects.set(uid, r);
    /** The slot to hang a source-anchored effect on: live if the unit is still up, else where it last was. */
    const anchorOf = (uid: string): { cx: number; cy: number; w: number; h: number } | null => {
      const el = findEl(uid);
      if (el) { const r = layoutRectOf(el); rects.set(uid, r); return r; }
      return rects.get(uid) ?? null;
    };
    // PICKY DRAGON, set off by something other than his own swing (Rallying, a rune, an Echo): on its own clock (R-PICKY-SAME-AGAIN-01).
    if (beat.primary.type !== 'attack') {
      const ms = pickFrom(beat.start, beat.end, null);
      if (ms > 0) pickDueRef.current = Math.max(pickDueRef.current, performance.now() + ms);
    }
    for (let i = beat.start; i < beat.end; i++) {
      const e = events[i];
      if (!e) continue;
      // TUTORIAL (read-only): report this event as PRESENTED so a Predict/Confirm coach step can advance at the
      // right beat. A no-op on every non-tutorial fight (the bus is empty). Never changes timing/order/FX.
      notifyPresented(e);
    }
    // WHO fired, and who still wears the stock medallion pulse (`channels/triggerPulse.ts`). `rally` is not in
    // the scan: a Rally pulses YELLOW from the lunge's wind-up pause (see the attack layout effect), so it reads at
    // the swing. A `shout` pulses through `onShoutProc`. A Start of Combat, an Avenge or an Echo whose effect is
    // bound (the card's own, or the stock one) plays that effect INSTEAD of the pulse (R-FX-TRIGGER-STOCK-01).
    const pulseScan = triggerPulseScan(
      beat, events, cardIds,
      (cardId, on) => !!CARD_INDEX[cardId]?.effects?.some((f) => f.on === on),
      (cardId, trigger) => (trigger === 'avenge' && avengeIsFist(cardId)) || (canPlayDefs() && triggerFxFor(cardId, trigger) !== null),
    );
    const avenging = avengesIn(avengePlan, beat); // …their fists start with the deaths, in the cue effect below
    const payers = new Set(payoutsIn(payouts, beat).flatMap((p) => p.payers.map((x) => x.uid))); // an Overflow card's own effect stands in for its pulse and its sound (R-SQUATIMUS-WRAITHS-01)
    const forging = forgeRef.current.due; // Tankerchief's forge stands in for the pulse, the rings and their sound (R-TANKERCHIEF-FORGE-01)
    for (const uid of pulseScan.pulse) if (!payers.has(uid) && !forging.has(uid)) trig.add(uid);
    const firedUids = new Set(pulseScan.fired.filter((uid) => !forging.has(uid)));
    // WATCHER pulse: on an attack beat, a non-attacker unit (any side, mirroring the trigger scan) that fired
    // an effect this beat is a watcher answering the swing (Crypt Drake, Mineral Master, …). Give it the distinct
    // light-blue look — medallion recolored + a card-frame bloom — instead of the generic white medallion pulse.
    // Additive: it keeps a medallion pulse (now blue) and gains the frame. Purely presentation; timed to the same
    // beat the white pulse would have fired.
    if (beat.primary.type === 'attack') {
      const watchers = watcherPulseUids(beat, events, beat.primary.attacker, forging);
      for (const uid of watchers) {
        trig.delete(uid); // take the light-blue medallion class, not white
        firedUids.delete(uid);
        beatWatchers.push(uid); // still feed the SFX gate below so watcher-only beats keep their sound
        // The watcher's own effect (its By-card On Watcher slot, else the stock one) REPLACES the light-blue
        // medallion pulse (R-FX-TRIGGER-STOCK-01). The card-frame bloom below stays either way.
        const wb = canPlayDefs() ? triggerFxFor(cardIds.get(uid) ?? null, 'watcher') : null;
        // light-blue medallion (nonce → remount → animation restarts, mirroring firePulse/rallyPulse)
        if (!wb) {
          const wn = ++watcherNonceRef.current;
          setWatcherPulse((prev) => new Map(prev).set(uid, wn));
          window.setTimeout(() => setWatcherPulse((prev) => { const m = new Map(prev); if (m.get(uid) === wn) m.delete(uid); return m; }), 1150);
        }
        // card-frame bloom: Pixi ring-bloom when the def is committed + playable, else the CSS overlay
        if (watcherPixiReady(!!getDef(WATCHER_PULSE_DEF_ID), canPlayDefs())) {
          const a = anchorsForUnits(uid, uid); // source = target = the watcher's own card
          // Literal id (not WATCHER_PULSE_DEF_ID) so the directCalls scanner — a text pass over literal
          // playDef calls, see fx/directCallScan.ts — can attribute this site; keep in sync with
          // WATCHER_PULSE_DEF_ID in fx/watcherPulse.ts.
          if (a) playDef('watcher-pulse', a, { uids: { source: uid, target: uid } });
        } else {
          const fn = ++frameNonceRef.current;
          setFramePulse((prev) => new Map(prev).set(uid, fn));
          window.setTimeout(() => setFramePulse((prev) => { const m = new Map(prev); if (m.get(uid) === fn) m.delete(uid); return m; }), 1150);
        }
        // A card can bind an effect/sound to WATCHING (the By-card binder's On Watcher slot), and the stock
        // watcher effect covers every card without one: play it on the reacting card as it answers an ally's
        // swing. Per-card volume rides the binding's `gain`. No-op when nothing is bound / defs don't ship.
        if (wb) {
          const a = anchorsForUnits(uid, uid);
          if (a) playDef(wb.def, a, { uids: { source: uid, target: uid }, gain: wb.gain });
        }
      }
    }
    // SPELL POWER gained mid-combat: `grantSpellPower` already emits an `sc` narration carrying the SOURCE
    // unit and a "+A/+H Spell Power" text, so the flourish rides that rather than needing a new choreo
    // channel. Fired over the unit that caused it, matching the shop behaviour (owner ask 2026-07-21).
    // An attacker with its own "On Rally" effect (Chorus Drake) plays that effect at the top of the wind-up, so its
    // OWN spell-power flourish waits the same read gap the plain floats do (R-FX-RALLY-FLOAT-01) — the effect goes
    // off first, then the +1.
    const spAtk = beat.kind === 'attackExchange' && beat.primary.type === 'attack' ? beat.primary.attacker : null;
    const spOwnRally = spAtk !== null && canPlayDefs()
      && !!ownRallyBindingFor(beat, events, spAtk, cardIds.get(spAtk) ?? null, true, triggerFxFor);
    const spLater: CombatEvent[] = [];
    for (let i = beat.start; i < beat.end; i++) {
      const e = events[i];
      if (studyInFight(events, i)) { spellPowerNarration(e, playerUids, true); continue; } // the burning card is the effect that goes first
      if (spOwnRally && isOwnNarration(e, spAtk)) { if (e) spLater.push(e); continue; }
      spellPowerNarration(e, playerUids);
    }
    if (spLater.length) {
      const speed = combatSpeedRef.current > 0 ? combatSpeedRef.current : 1;
      window.setTimeout(() => { for (const e of spLater) spellPowerNarration(e, playerUids); },
        ownRallyFloatDelayMs(getLungeConfig().windupDur) / speed);
    }
    // SPELLS CAST / FRIENDLY DEATHS / BLADE MASTERY ATTACKS mid-combat (owner asks 2026-08-07 + 2026-08-24, for
    // Yirin's Attunement, Cindara's Hoard and Gorun's Blade Mastery) no longer dispatch from here. They ride
    // `combatPreviews` — one FOLD over the events played so far, published absolutely by Recruit's bridge, the
    // same shape spell power uses. Per-event bumps could not survive a Skip (the beat effect runs for the last
    // beat only), a seek (the same beat re-runs) or a mid-fight Save & Quit (Continue replays from beat 0), and
    // a fold also collapses what was one reducer dispatch PER EVENT into at most one per beat per counter.
    // A HAND CARD BUFFED mid-combat (owner ask 2026-09-15): every player-side `handBuff` event — Nurturer's
    // Echo, Shared Spirit, a Rising Tide proc — plays the owner-authored `hand-buff` def on THAT hand card, on
    // the same beat R-HAND-02 grows its badge (`handBuffsShownThrough`). One play per event, so a card hit
    // twice in a beat pops twice; the cascade inside `fireHandBuff` spaces several cards hit by one effect.
    fireHandBuff(handBuffUidsIn(beat, events, ownHand));
    // FRONT TO BACK improving itself mid-combat (owner ask 2026-08-07): the resolver narrates each
    // improvement, and this moves the HELD card's printed value live via the display-only preview action.
    // Player-side only — `side` is stamped on the narration, so an enemy Quil's casts don't touch your hand.
    for (let i = beat.start; i < beat.end; i++) {
      const e = events[i];
      if (!e || e.type !== 'sc' || !e.text || e.side !== 'player') continue;
      const m = /improves \+(\d+)\/\+(\d+)$/.exec(e.text);
      if (!m) continue;
      // The printed NUMBER rides the `combatPreviews` fold (see above), not a bump from here — this loop keeps
      // only the per-fire CUE, which genuinely belongs on the moment the improvement lands.
      fireHandBuffOnHandSpells(useGame.getState().run.hand); // pop the held spells, same cue as spell power
    }
    // RUBY POWER gained mid-combat (owner ask 2026-07-24) — Veinbreaker's Avenge and friends. `gainRubyBonus`
    // used to accumulate silently and only surface at settle, so there was nothing to hang a cue on at the
    // moment it fired; it now emits the same `sc` narration shape spell power does, which is what this reads.
    // Player-side gating is identical and for the same reason: `sc` carries no `side`, so an enemy source would
    // otherwise draw the flourish on the opponent's half of the board.
    for (let i = beat.start; i < beat.end; i++) {
      const e = events[i];
      if (!e || e.type !== 'sc' || !e.source || !e.text) continue;
      const m = /^\+(-?\d+)\/\+(-?\d+) Ruby Power$/.exec(e.text);
      if (!m) continue;
      const gA = Number(m[1]), gH = Number(m[2]);
      if (gA <= 0 && gH <= 0) continue;
      if (!playerUids.has(e.source)) continue;
      const a = anchorOf(e.source);
      if (!a) continue;
      const { cx, cy, h } = a;
      playRubyBuffFx(cx, cy - h * 0.3, gA, gH, { x: cx, y: cy, uid: e.source });
      floatRubyPowerNumber(cx, cy - h * 0.3, gA, gH);
      // …and pop the held Rubies themselves, so the player sees WHICH cards the gain lands on. The spell-buff
      // bus is callable from here precisely because it no longer lives in Recruit's state.
      fireHandBuffOnHandRubies(useGame.getState().run.hand);
    }
    // PROC CRIT (Karwind's 20% double trigger). Unlike the two gains above this carries its own `source` uid
    // on a dedicated event, so no text-matching and no side-gating heuristic is needed — an enemy Karwind's
    // crit simply resolves to an enemy slot and draws there, which is correct.
    for (let i = beat.start; i < beat.end; i++) {
      const e = events[i];
      if (!e || e.type !== 'proccrit') continue;
      const a = anchorOf(e.source);
      if (!a) continue;
      const { cx, cy, h } = a; // SLOT, not the live rect — the proccer may be mid-lunge
      pixiFx.procCritText(cx, cy - h * 0.45, `${e.mult}x`);
    }
    // RUNE-BUFF-UNIT (owner ask 2026-08-19): any minion a RUNE buffs this beat gets the sparkle, on the unit.
    // Combat rune buffs (Ruins, Aftershocks, Wild Hunt, Inheritance, Hatchery's stat grant, …) carry a rune
    // SOURCE LABEL on the buff event (`'Rune of Ruins'`, etc.), not a source uid, so this fires independently
    // of the tendril grouping (which keys on a living source). Both sides — an enemy's rune buff sparkles on
    // its own minion, which is correct.
    if (canPlayDefs()) {
      for (let i = beat.start; i < beat.end; i++) {
        const e = events[i];
        if (!e || e.type !== 'buff' || !isRuneBuffSource(e.source) || overflowOf(e)?.rune) continue; // its Overflow wave is what shows it
        const a = anchorOf(e.target);
        if (!a) continue;
        const rune = runeIdForBuffLabel(e.source);
        // THE TRAIL (owner 2026-11-13: "yes add the trail in combat too"): `rune-buff-trail`, in the rune's colour, from the rune's
        // own node to the unit, as in the Shop. Only the PLAYER's runes have a node on screen (the rack, or the
        // hero-power slot), so an enemy's rune buff and a label that names no rune keep the sparkle alone.
        const node = unitSides.get(e.target) === 'player' ? runeNodeCentre(rune) : null;
        if (node) playRuneBuffTrail(node, { x: a.cx, y: a.cy }, { uids: { source: null, target: e.target }, rune });
        playRuneBuffUnit(e.target, { x: a.cx, y: a.cy }, rune, node ? TRAIL_HIT : 0);
      }
    }
    // SHOP BUFFS EARNED IN THE FIGHT (R-SHOP-STIR-02): the word Shop above the minion that gave it, wherever it stands, and
    // the light along the Shop's edge of the board. Yours only, as before. A Rally's goes off in the middle of the backswing;
    // an Echo's as its minion falls.
    const pops = popsIn(events, beat.start, beat.end, (uid) => playerUids.has(uid));
    if (pops.length > 0) {
      const foes = [...swept.keys()].filter((uid) => unitSides.get(uid) === 'enemy').map((uid) => rects.get(uid)!.cy).sort((x, y) => x - y);
      // A card's size off the whole board, so a giver caught mid-swing does not size its own pop-up.
      const widths = [...swept.keys()].map((uid) => rects.get(uid)!.w).sort((x, y) => x - y);
      for (const p of pops) {
        const rune = popRuneOf(p.uid), badge = rune === null ? null : runeFlagEl(rune, 'player')?.getBoundingClientRect();
        const at = rune === null ? anchorOf(p.uid) : badge && badge.width > 0 ? { cx: badge.left + badge.width / 2, cy: badge.top + badge.height / 2, w: 0 } : null;
        if (!at) continue;
        let fell = false;
        for (let i = beat.start; i < beat.end && !fell; i++) { const e = events[i]; fell = e?.type === 'death' && e.target === p.uid; }
        const delayMs = beat.primary.type === 'attack' ? POP_SWING.at
          : fell ? (beat.deathWaitMs ?? 0) + (attackerOfImpact(beats, beatIdx - 1) === p.uid ? POP_HOME_MS : 0) : 0;
        playPop({ ...p, giver: { x: at.cx, y: at.cy }, unit: fell ? null : findEl(p.uid), cardW: (widths[widths.length >> 1] ?? at.w) * CARD_FRAME, foeY: foes[foes.length >> 1] ?? null, fell, speed: combatSpeedRef.current, delayMs });
        consequenceLedgerRef.current.note(performance.now(), (delayMs + p.fires[p.fires.length - 1]!.at + POP.gone) / combatSpeedRef.current);
      }
    }
    // RUN-WIDE TRIBE AURA rose this beat (Ryme, Anubis's Lantern of Souls, Deathswarmer, …): bloom the board
    // aura-wash, the SAME cue the recruit phase shows off `auraFxSeq`. Player side only — the wash is a
    // "your board got stronger" read, and the recruit version is player-only too. Deduped per (tribe) so a
    // multi-source beat washes each tribe once. (owner ask 2026-07-21.)
    const washedTribes = new Set<string>();
    for (let i = beat.start; i < beat.end; i++) {
      const e = events[i];
      // The Undead Aura's blades play for either side (R-UNDEAD-SOUL-EDGE-01, R-SYMMETRY-01); the other tribes' cue is yours only.
      if (!e || e.type !== 'tribeAura' || (e.side !== 'player' && e.tribe !== 'undead')) continue;
      const key = `${e.side}:${e.tribe}`;
      if (washedTribes.has(key)) continue;
      washedTribes.add(key);
      fireCombatAuraWave(e.tribe, e.side, e.tribe === 'undead' && canLantern(combatSpeedRef.current) ? lanternInFight(events, i) : null);
    }
    // AN IMP BUFF WITH NO IMP TO LAND ON (R-IMP-GRIN-01): the grin shows alone beside its giver, once per side, so a buff
    // that only helps the next Imps is still seen. Either side.
    for (const e of lonelyImpAuras(events, beat.start, beat.end, cardIds)) {
      const giver = (e.side === 'player' ? frameRef.current?.player : frameRef.current?.enemy)?.find((u) => cardIds.get(u.uid) === e.srcCard);
      const was = giver && lastRectRef.current.get(giver.uid), now = giver && findEl(giver.uid)?.getBoundingClientRect();
      // …or beside the badge of the rune that gave it, on either side (R-RUNE-IMP-GRIN-01).
      const rune = giver ? null : impRuneOf(events, e), body = rune ? [...lastRectRef.current.values()][0] : undefined;
      const at = now ?? (was ? { left: was.cx - was.w / 2, top: was.cy - was.h / 2, width: was.w, height: was.h } : body ? badgeGiver(runeFlagEl(rune!, e.side), body.w, body.h) : null);
      // The Imp that fades in shows an Imp's numbers before and after. Yours are known here: the run's Imp buff already
      // holds this fight's whole gain, so take that off and add back what has landed so far. A foe's total is not in the
      // log, so its Imp shows no numbers rather than wrong ones.
      let stats: { before: { attack: number; health: number }; after: { attack: number; health: number } } | undefined;
      if (e.side === 'player') {
        const run = useGame.getState().run, all = run.impBuff ?? { attack: 0, health: 0 }, gain = run.lastCombat?.playerImpBuffGain ?? { attack: 0, health: 0 };
        let a = 1 + Math.max(0, all.attack - gain.attack), h = 1 + Math.max(0, all.health - gain.health);
        for (let j = 0; j < events.length && events[j] !== e; j++) { const p = events[j]!; if (p.type === 'tribeAura' && p.aura === 'imp' && p.side === 'player') { a += p.attack ?? 0; h += p.health ?? 0; } }
        stats = { before: { attack: a, health: h }, after: { attack: a + (e.attack ?? 0), health: h + (e.health ?? 0) } };
      }
      if (at) grinAlone(`grin:${e.side}`, at, combatSpeedRef.current > 0 ? combatSpeedRef.current : 1, stats);
    }
    // A SPELL CAST MID-COMBAT plays the SPELL's own clip, not just the caster's (owner ask 2026-09-01:
    // Dragonflame's sound must follow the spell "from cards that cast it in combat"). `spellId` is stamped on
    // every "X casts Y" event, so this is the sound half of the same identity the FX binding reads in
    // `score.ts` — without it the spell's clip could only be reached by giving every caster its own copy.
    //
    // NOT deduped by card the way the per-unit loop below is, and NOT gated on `trig`: two casts of the same
    // spell in one beat are two casts, and the owner asked for every one of them to be shown.
    for (let i = beat.start; i < beat.end; i++) {
      const e = events[i];
      if (e?.type === 'sc' && e.spellId) {
        sfx.cardEffect(e.spellId);
        // …and the generic cast sound, as a Shop cast rings (owner 2026-09-24: every source; burst-gated per spell,
        // so two Fatecarvers casting Growth in one beat ring once).
        playGenericCastSound(e.spellId, !e.rune);
      }
    }
    if (firedUids.size === 0 && beatWatchers.length === 0) return;
    if (beatWatchers.length > 0 || [...firedUids].some((uid) => !payers.has(uid) && !(pulseScan.avenged.includes(uid) && (avengeRings(uid) || (avenging.has(uid) && canAvengeFist()))))) sfx.triggerPulse(); // an Avenge rings as its fist lands. Otherwise once per beat regardless of how many units pulse (the dedupe is built in too)
    // Each triggering unit also plays its OWN effect voiceline (cards/<id>.effect.mp3) — the combat half of the
    // per-card effect sound (the shop half fires from store.ts on a Battlecry). Deduped by cardId so a beat with
    // several copies of one card firing plays that clip once. Silent until the clip is recorded. Watchers are
    // included here (though rerouted out of `trig` above) so a watcher-only beat still plays its trigger sound.
    const firedEffect = new Set<string>();
    for (const uid of [...firedUids, ...beatWatchers]) {
      const cid = cardIds.get(uid);
      if (cid && !firedEffect.has(cid)) { firedEffect.add(cid); sfx.cardEffect(cid); }
    }
    setTriggers((prev) => new Set([...prev, ...trig]));
    /* The ~1150ms hold is PER UID and must outlive the beat. This used to be one timeout cancelled by the
       effect's own cleanup, which was invisible only while every beat ran longer than the hold: the moment
       `toHand` dropped to 410 (×1.5 ≈ 615ms) the beat advanced first, the cleanup killed the pending clear,
       and the uid was never removed from the set. A unit that had pulsed once stayed flagged forever, so its
       next trigger couldn't toggle the class off→on and simply did not animate — the owner's "the effect icon
       doesn't pulse every time" (the Avenge counter, driven separately, kept firing). Keyed timers in a ref
       survive the beat change; a re-trigger inside the window restarts its own hold. */
    holdPulses(trig); // one hold for the beat's units together (see `holdPulses`)
    // `seekNonce`: re-seeking the beat you are already on leaves `beatIdx` identical, so without it this
    // per-beat cue would not re-run and the pulse would never replay. Constant during normal playback.
  }), [active, beatIdx, seekNonce, beats, events, cardIds, playerUidsOfFight, holdPulses]);

  // Combat cues — sfx (choreo/channels/sfx.ts) + floats (choreo/channels/float.ts) for the moment just
  // resolved, dispatched via the Score's channel registry (choreo/score.ts). The melee smack/impact-FX/
  // recoil for an attack's OWN contact fire separately, from the lunge's GSAP timeline (see the layout
  // effect below) — anchored at the real `contact` position instead of this beat-boundary effect.
  useEffect(() => perfMonitor.measure('choreo:step', () => {
    if (!active || beatIdx === 0) return; // only during the live replay (avoids a phantom cue at shop swap-in)
    const beat = beats[beatIdx - 1];
    if (!beat) return;
    const timers: number[] = [];
    // A unit's live VIEWPORT center+footprint (for the taunt death-burst + the reborn re-form glow, both of
    // which draw on the viewport-fixed FX layer). null when the unit isn't currently measurable.
    const rectOf = (uid: string): { cx: number; cy: number; w: number; h: number } | null => {
      const el = findEl(uid);
      return el ? layoutRectOf(el) : null; // SLOT, not mid-flight — see layoutRectOf
    };
    // The reborn re-form glow is scheduled +460ms (the auraReform cue offset), but its FOOTPRINT must be the
    // unit's rect at BEAT-START — not at fire time, when the `risepop` CSS has scaled the card up to full size
    // (that would size the glow larger than pre-choreographer-panel behavior). Pre-measure here so the glow's
    // size stays byte-identical while its timing rides the cue offset.
    const rebornRects = new Map<string, { cx: number; cy: number; w: number; h: number } | null>();
    for (let i = beat.start; i < beat.end; i++) { const e = events[i]; if (e?.type === 'reborn') rebornRects.set(e.target, rectOf(e.target)); }
    // His masks first (a swing raises its own from the wind-up, and a chain its own): what they deliver, no stock cue does.
    const skulls = playSkulls(beat.kind === 'attackExchange' || (beat.ticks ?? 1) > 1 ? { start: 0, end: 0 } : beat);
    /** This beat is Jensen & Fi's blast: its picture, its sound and its shake are the gift's own (R-JENSEN-GIFT-01). */
    const blast = giftAt(gifts, beat);
    const stop = runMomentCues(beat, {
      events,
      cardIds, // lets the sfx channel play a dying unit's own death voiceline (cards/<id>.death.mp3)
      combatSpeed: combatSpeedRef.current,
      // A forced-Echo CONTINUATION beat (Echohorn's 2nd+ rally, split into its own moment by the Echo's
      // consequences) must NOT re-pulse the attacker's medallion: it already pulsed at its wind-up opener, and
      // the gilded doubling reads through the repeated SPARKLE + EFFECT, not a second pulse (owner 2026-08-24).
      // `heldLungeRef` is the mid-swing attacker held through its Echo; suppress only its pulse here — the
      // sparkle (an authored `playDef`, not this callback) still fires per proc, and every other rallier pulses.
      onRallyPulse: (uid: string) => { if (heldLungeRef.current?.uid !== uid) firePulse(uid); },
      // A Shout RE-FIRE's own moment (`channels/shoutFired.ts`): the re-triggering unit pulses (the reaction
      // medallion), the Shout's owner blooms. Its consequences — the buff wave, the float, the Ruby — are this
      // moment's own events and play through the ordinary channels; the swing that caused it is parked.
      // When a `shout` burst is bound (the generic `shout-icon-effect`, or a card override) the `shoutFx` cue
      // plays it ON THE OWNER (`f.target`), so suppress the OWNER's stock frame bloom — the burst replaces it,
      // exactly as the shop suppresses a bound Shout's medallion pulse. The re-triggering unit keeps its
      // watcher pulse (the burst is no longer on it). Same `bindingFor(source)` check the `shoutFx` cue makes
      // to decide whether the def plays (the binding resolves off the re-triggering card).
      onShoutProc: (source: string, target: string, eot?: boolean) => {
        // Dawnclaw's call is its own effect: no pulse on it and no tendril to the Shout (R-DAWNCLAW-WRAP-01, `dawnclawWrap/`).
        const wrapped = !eot && source !== target && isDawnclaw(events, source);
        // SPINETAIL'S SHOUT IS HIS SPIN WHIP (R-SPINETAIL-WHIP-01): he starts to spin so that his first needle lands as the hits do.
        const lashed = beats[beatIdx];
        if (lashed?.whip?.beat === 'hits' && lashed.whip.giver === target && isWhipGiver(cardIds.get(target))) lashWhipRef.current(target, lashed, Math.max(0, holdMs(lashed, beat, 1) - WHIP_CLOCK.lead));
        if (!wrapped) pulseWatcher(source);
        // Warhorn Captain with no other Dwarf to hear it blows the horn all the same (R-CAPTAIN-HORN-01).
        if (!eot && cardIds.get(target) === CAPTAIN_ID && !hornsBySource(groupBuffCasts(beat, events), cardIds).has(target)) {
          const el = findEl(target);
          if (el) soundHorn(el, [], { speed: combatSpeedRef.current });
        }
        if (!(eot ? triggerFxFor(cardIds.get(target) ?? null, 'endOfTurn') : bindingFor(cardIds.get(source) ?? null, 'shout'))) bloomFrame(target);
        // A CHAIN trigger-er (Dawnclaw / Ryme's Echo — R-SHRIEKER-BEATS-01, owner 2026-10-10: "dawnclaw and mykel
        // should also do one at a time"): its tribe tendril to the Shout it is firing, on that fire's own moment (one
        // moment per `shout` already, left neighbour first). An Echo's body has usually fallen, so it streams from its
        // last slot, the Echo-buffer rule (`choreo/buffSource.ts`).
        const srcCard = cardIds.get(source) ?? null;
        if (srcCard && source !== target && !wrapped && (eot || isShoutChainTrigger(srcCard)) && canPlayDefs()) { // Roomworks' link to the End of Turn it fires
          const tEl = findEl(target);
          const tr = tEl?.getBoundingClientRect();
          const src = resolveBuffSource({
            label: false,
            live: () => { const el = findEl(source); if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; },
            lastSlot: () => { const r = lastRectRef.current.get(source); return r ? { x: r.cx, y: r.cy } : null; },
          });
          if (tr && src.center && !src.sourceless) {
            fireBuffFx({
              source: src.center, target: { x: tr.left + tr.width / 2, y: tr.top + tr.height / 2 }, cardId: srcCard,
              tribe: CARD_INDEX[srcCard]?.tribe ?? 'neutral', sourceless: false, uids: { source, target }, link: true,
            });
          }
        }
      },
      // A PUMMEL (X) fire (`pummelTrigger` — Han Gover, Goldvein; the damage-dealt threshold keyword,
      // 2026-09-21): the `pummelFx` cue plays the owner's `pummel-trigger` ON the body's medallion, and that
      // def carries its own `triggerpulse` sound layer — so the body is deliberately NOT added to the per-beat
      // `trig` scan (its white CSS pulse + `sfx.triggerPulse()` would stack a second pulse and a second copy of
      // the same clip under the burst — the shop's rule for a bound Shout). The card's own effect voiceline
      // still plays; when NOTHING is bound at the kind the stock pulse + sound stand in, so unbinding the def
      // in the workbench never leaves a fire silent.
      onPummelProc: (uid: string, _marker: string, count: number) => {
        const cid = cardIds.get(uid) ?? null;
        if (cid) sfx.cardEffect(cid);
        if (!bindingFor(cid, 'pummelTrigger')) { pulseTrigger(uid); return; }
        // Remember the flash's wall-clock end so a fight that ends a beat or two later still waits it out
        // (the final-hold floor — `choreo/finalHold.ts`). A body fired twice in one moment reads a stride longer.
        const read = pummelReadMs(cid);
        if (read > 0) {
          const spd = combatSpeedRef.current > 0 ? combatSpeedRef.current : 1;
          lastPummelFireRef.current = { at: performance.now(), readMs: read + ((count - 1) * PUMMEL_STACK_MS) / spd };
        }
      },

      onShake: () => { if (!blast) fx.set({ shake: fx.get().shake + 1 }); },
      // Every float (including the killing-blow one) is anchored from this SLOT reading, taken once at
      // spawn — see spawnFloats' "the position snapshot" note.
      slotRectOf: rectOf,
      attackerUid: attackerOfImpact(beats, beatIdx - 1),
      meleePair: meleePairOfImpact(beats, beatIdx - 1),
      // A Red Rake's number shows as its cut lands, not as the beat starts (R-FX-RED-RAKE-01).
      floatDelayOf: (uid) => (rakeRef.current.start === beat.start ? rakeRef.current.at.get(uid) ?? 0 : 0),
      onFloats: (spawnedRaw) => {
        // Stamp the speed it STARTS at on the float itself (floatConfig.ts "The LIVE speed"), not on :root.
        const sv = speedVars(combatSpeedRef.current);
        // …and neither is a needle of Spinetail's whip: it sticks in the card, and the Health badge counts the 1 as it lands (R-SPINETAIL-WHIP-01)
        const lasher = beat.whip?.beat === 'hits' ? beat.whip.giver : null;
        const needle = (id: number): boolean => { const e = events[id]; return lasher !== null && e?.type === 'dmg' && e.source === lasher; };
        const spawned = (blast ? spawnedRaw.filter((s) => s.id !== blast.hit) : spawnedRaw).filter((s) => !needle(s.id)).map((s) => ({ ...s, y: s.y + s.h * axeNumberShift(events, s.id), sv })); // a blast is not a number
        // Upsert by id: a re-spawned float (a climbing Fel Spikes volley number — same stable id, higher
        // running total) REPLACES the prior one in place so the number ticks up on ONE anchor instead of
        // stacking a pop per volley. Non-climbing floats always carry a fresh event-index id, so for them this
        // is a plain append (no id collides). The first volley's removal timer supersedes any later re-spawn's,
        // trimming the final number ~one pass-gap early — invisible against the ~1.5s float lifetime.
        const next = new Map(spawned.map((s) => [s.id, s] as const));
        const was = fx.get().floats, present = new Set(was.map((x) => x.id));
        fx.set({ floats: [...was.map((x) => next.get(x.id) ?? x), ...spawned.filter((s) => !present.has(s.id))] });
        const ids = new Set(spawned.map((s) => s.id));
        floatTimersRef.current.push(window.setTimeout(() => fx.set({ floats: fx.get().floats.filter((x) => !ids.has(x.id)) }), getChoreoConfig().floatMs / combatSpeedRef.current));
      },
      onDeathFloats: (deathsRaw) => {
        const sv = speedVars(combatSpeedRef.current);
        // The blow that fells a Grim has gone by the time his mask comes up in its place (R-GRIM-SKULL-01), and the one that fells Jensen &
        // Fi by the time their dynamite is thrown out of it (R-JENSEN-GIFT-01).
        const fallen = (id: number): boolean => { const e = events[id]; return e?.type === 'dmg' && (grimFires.some((g) => g.uid === e.target && g.died !== undefined && g.died >= beat.start && g.died < beat.end) || gifts.some((g) => g.uid === e.target && g.died >= beat.start && g.died < beat.end)); };
        // …and the one that fells any other minion with an Echo by the time its skull takes the card (R-FX-ECHO-SKULL-01).
        const striker = attackerOfImpact(beats, beatIdx - 1);
        const echoed = (id: number): string | null => { const e = events[id]; return e?.type === 'dmg' && CARD_INDEX[cardIds.get(e.target) ?? '']?.effects?.some(isEchoEffect) ? e.target : null; };
        const numberMs = (id: number): number | null => { const sp = combatSpeedRef.current; if (fallen(id)) return Math.round((ECHO_BURST_MS + 60) / sp); const u = echoed(id); return u ? echoNumberMs(sp, u === striker) : null; };
        const axeShift = (id: number): number => { const k = axeNumberShift(events, id), e = events[id]; return k && e?.type === 'dmg' ? k * (rectOf(e.target)?.h ?? 0) : 0; };
        const deaths = (blast ? deathsRaw.filter((s) => s.id !== blast.hit) : deathsRaw).map((d) => ({ ...d, y: d.y + axeShift(d.id), sv: numberMs(d.id) !== null ? { ...sv, '--death-float-dur': `${numberMs(d.id)}ms` } : sv }));
        const standing = fx.get().deathFloats;
        fx.set({ deathFloats: [...standing, ...deaths.filter((s) => !standing.some((x) => x.id === s.id))] });
        const ids = new Set(deaths.map((s) => s.id));
        floatTimersRef.current.push(window.setTimeout(() => fx.set({ deathFloats: fx.get().deathFloats.filter((x) => !ids.has(x.id)) }), getChoreoConfig().deathFloatMs / combatSpeedRef.current));
      },
      onAuraBurst: (uid) => burstDeathAuras(uid, rectOf(uid), combatSpeedRef.current),
      // Skipped when the swing's lunge already shattered this Ward at contact (see `contactWardIdxRef`).
      // …or when Mirror Sheen throws its glass: that IS the break (R-MIRROR-TENDRIL-FX-01).
      onShieldBreak: (uid, i) => { if (i !== undefined && (contactWardIdxRef.current.delete(i) || thrownWard(i))) return; breakShieldAura(rectOf(uid), uid); },
      onWardDowngrade: (uid, i) => { if (i !== undefined && contactWardIdxRef.current.delete(i)) return; crackResilientWard(rectOf(uid), uid); },
      // A Rise lands in its own colour, a REBIRTH in white: one call per event.
      onReborn: (uid, rebirth, tint) => (rebirth ? reformRebirth(findEl(uid) as HTMLElement | null, uid, { rect: rebornRects.get(uid) ?? rectOf(uid), speed: combatSpeedRef.current }) : reformReborn(findEl(uid) as HTMLElement | null, uid, { rect: rebornRects.get(uid) ?? rectOf(uid), tint, speed: combatSpeedRef.current })),
      // An Execute no swing has played at its contact: a Bleed, a sourced effect, a parked swing (R-FX-EXECUTE-THROUGH-01).
      onExecuteFx: (uids) => {
        const kills = executeKillsIn(events, beat.start, beat.end).filter((k) => uids.includes(k.victim) && !contactExecuteIdxRef.current.delete(k.i));
        if (kills.length) strikeExecute(strikesOf(kills), combatSpeedRef.current);
      },
      // buff-OTHER casts (source ≠ target) → tendril/descend + badge flash (shared with the attack-wind-up path).
      fuseGivers,
      onBuffCasts: skulls.casts,
      onBuffChain: (m) => { const n = m.ticks ?? 1; fireBuffChain(reactionTicks(events, m.start, m.end), reactionTickStrideMs(n)); },
      // "X casts Y" → the spell's card preview above X (owner ask 2026-09-23), once per (caster, spell) per
      // fight. Anchored from the SLOT reading (`rectOf`), like a float — not a mid-lunge position.
      // The memory is CLAIMED only once the caster has a rect: a cast whose body is not on screen yet must not
      // burn its one preview for the fight. `Once per fight` is a Cast Preview tuner switch (default on).
      // OFF for now (owner 2026-09-24: runes only) — the gate lives in `showCombatCastPreviews`.
      onSpellCastPreviews: (casts) => { showCombatCastPreviews(casts, rectOf, castPreviewMemoryRef.current); },
      // A NEXT-COMBAT SPELL cast at Start of Combat (owner ask 2026-10-07) → the rune-cast preview on the caster's
      // side: the player's at the rune rack, an opponent's mirrored on the right. The cast sound rings with it (as a
      // rune's Shop cast does), and the effect behind it lands on the beats that follow.
      onBankedCasts: (casts) => {
        for (const c of casts) playGenericCastSound(c.spellId);
        showBankedCastPreviews(casts, bankedCastPlayerAnchor, typeof window === 'undefined' ? 0 : window.innerWidth, combat?.enemyScalers?.spellPower);
      },
      sideOf: (uid) => unitSides.get(uid) ?? null,
      onSelfBuffs: skulls.selfs,
      // An aura STRENGTHENED (Kennelmaster's Avenge bump, Mama Bear / Flowing Monk growth) → a bare in-place pulse
      // at the unit. No badge hold/flash: an `improve` grows the unit's AURA (future grants), not its own Atk/HP.
      onImprove: (uids) => {
        for (const uid of uids) {
          const el = findEl(uid);
          if (!el) continue;
          const { cx, cy } = layoutRectOf(el);
          const cardId = cardIds.get(uid) ?? '';
          const cfg = PULSE_PRESETS[pulsePreset(cardId, (CARD_INDEX[cardId]?.tribe ?? 'neutral') as Tribe)];
          pixiFx.pulse(cx, cy, cfg);
        }
      },
      // A max-Gold gain (Soulsman / Bone Taxer Avenge) → a coins burst at the unit, on top of the "+N max gold" float.
      onMaxGold: (uids) => {
        for (const uid of uids) {
          const el = findEl(uid);
          if (!el) continue;
          const { cx, cy } = layoutRectOf(el);
          playDef('coins', { source: { x: cx, y: cy }, target: { x: cx, y: cy } }, { uids: { source: uid, target: uid } });
          consequenceLedgerRef.current.note(performance.now(), defReadMs('coins'));
        }
      },
      // A NON-melee hit (SC nuke / split damage / Blaster AoE) → a damage burst + impact ring at each target, so a
      // cast hit reads like a hit and not just a number. The melee pair is filtered out upstream (see `meleePair`
      // in score.ts): their hit FX rides the attack's own impact channel, fired once at contact on the defender.
      onDamageFx: (uids) => {
        if (beat.whip?.beat === 'hits') return; // Spinetail's needles are the hit (R-SPINETAIL-WHIP-01)
        // Everyone Brakka's Clean Cut reaches has already been shown taking it (R-BRAKKA-CUT-01): no stock burst on top.
        const swing = cutterOf(beats, beatIdx - 1, events, cardIds);
        const cut = swing ? cutHits(events, beat.start, beat.end, swing) : [];
        const raked = rakeRef.current.start === beat.start ? rakeRef.current.at : null; // a Red Rake has its own hit (R-FX-RED-RAKE-01)
        for (const uid of uids) {
          if (raked?.has(uid) || axeStruck(uid)) continue; // …and so has Gallows' axe (R-GALLOWS-AXE-01)
          if (cut.some((h) => h.uid === uid) || uid === blast?.target || beingExecuted(uid)) continue; // …nor on the one Jensen & Fi have just blown up, or an executed one
          const el = findEl(uid);
          if (!el) continue;
          // SLOT, not the mid-flight rect — this cue also rides `death` moments, where a dying ATTACKER is
          // mid-pull-home. See layoutRectOf: this exact site was the phantom mid-board ring.
          const { cx, cy } = layoutRectOf(el);
          // The crimson hit burst is the authored `damage-burst` def (migrated out of `pixiFx`); the impact
          // ring beside it is still hand-written — it takes a per-call size, which `playDef` cannot pass yet.
          playDef('damage-burst', { source: { x: cx, y: cy }, target: { x: cx, y: cy } }, { uids: { source: uid, target: uid } });
          pixiFx.impactPulse(cx, cy);
        }
      },
      // A summon arrival → a dust poof under the new unit. Fired late (cue offset) so the summonpop scale-in has
      // grown it to a measurable, full size; skip if the element isn't resolvable (e.g. a summon off-screen).
      onSummonFx: (uids) => {
        for (const uid of uids) {
          if (isHandSummonInFlight(uid)) continue; // a summoned-from-hand body arrives with its flight from the hand instead
          const el = findEl(uid);
          if (!el) continue;
          const { cx, cy, w, h } = layoutRectOf(el);
          if (w < 1 || h < 1) continue; // not laid out yet → no valid spawn rect
          leanRises(cx, cy); // a place its own Echo is filling leans toward each of them (R-FX-RISE-RETURN-01)
          if (isSummonDrawn(uid)) continue; // its frame is drawn and turns to smoke instead (R-FX-SUMMON-DRAWN-01)
          // Where that cannot be drawn: the authored `landing-dust` def, sized to THIS card via `playDef`'s per-call `scale` (which is
          // what the hand-written `pixiFx.dust(cx, cy, w, h)` used its w/h for).
          playDef('landing-dust', { source: { x: cx, y: cy }, target: { x: cx, y: cy } }, { scale: cardFxScale(w), uids: { source: uid, target: uid } });
          consequenceLedgerRef.current.note(performance.now(), defReadMs('landing-dust'));
        }
      },
      // A transform (Tara→Taragosa, Spirit Pup→Worgen) → bloom a flash over the unit, masking the card swap
      // (owner-tuned `flash` morph). The new card's pop-in rides the CSS `ascendpop` anim (see the anims map).
      // QUEST (minion keyword): a Quest completes on this beat. The exclamation point pops in over the minion (either
      // side), holds, and bursts into sparks and dust (`questFx.ts`), timed by the fight's live speed.
      // ROSSLER's Handsome (owner 2026-12-03): the restoration, from his power button (the side's own corner) to every body
      // the fire healed, left to right; each Health number waits for its own landing (`rosslerHeal/rosslerHealFx.ts`).
      onHeal: (heals, side) => {
        const powerEl = document.querySelector<HTMLElement>(side === 'enemy' ? '.heropowerbtn.opp-power' : '.statusbar .heropanel:not(.heropanel2):not(.equipslot) .heropowerbtn')
          ?? document.querySelector<HTMLElement>(side === 'enemy' ? '.opp-power' : '.statusbar .heropowerbtn');
        const targets = heals.map((h) => {
          const el = findEl(h.target);
          if (!el) return null;
          const b = layoutRectOf(el);
          return b.w < 1 || b.h < 1 ? null : { uid: h.target, cx: b.cx, cy: b.cy, w: b.w, h: b.h, amount: h.amount, el: evolveCardElement(el) };
        }).filter((t): t is NonNullable<typeof t> => !!t).sort((a, b) => a.cx - b.cx);
        if (!targets.length) return;
        const pr = powerEl?.getBoundingClientRect();
        const from = pr && pr.width > 0 ? { x: pr.left + pr.width / 2, y: pr.top + pr.height / 2 } : { x: targets[0]!.cx, y: targets[0]!.cy + targets[0]!.h * 1.6 };
        playRosslerHealFx({ from, targets, speed: () => combatSpeedRef.current });
        sfx.heroPower('rossler');
        consequenceLedgerRef.current.note(performance.now(), rosslerHealLengthMs(targets.length) / (combatSpeedRef.current > 0 ? combatSpeedRef.current : 1));
      },
      onQuestComplete: (uid) => {
        const el = findEl(uid);
        if (!el) return;
        const box = layoutRectOf(el);
        if (box.w < 1 || box.h < 1) return;
        const questCard = cardIds.get(uid);
        playQuestComplete(uid, box, { speed: () => combatSpeedRef.current, card: evolveCardElement(el), ...(questCard ? { cardId: questCard } : {}) });
        consequenceLedgerRef.current.note(performance.now(), QUEST_FX.completeMs / (combatSpeedRef.current > 0 ? combatSpeedRef.current : 1));
      },
      // A QUEST EVOLVE, its own beat (the `ascendFx` cue routes it here instead of `onAscend`): the card shakes,
      // lifts and flips; `Unit` is still drawing the old face (`evolveHold.ts`) and shows the new one when the flip
      // is edge-on, and the new form's keywords (its Ward, Taunt, ...) when it lands. A Skip finishes it at once: the
      // new form, flat on the board, every keyword on. Tara's ascension and Spirit Pup's
      // transform still go through `onAscend` below and play exactly what they did.
      onQuestEvolve: (uid, into) => {
        const el = findEl(uid);
        const box = el ? layoutRectOf(el) : null;
        if (!el || !box || box.w < 1 || box.h < 1) { releaseEvolveHold(uid); return; }
        claimEvolveSwap(uid);
        const fromCard = questEvolveSource(into, cardIds.get(uid));
        playEvolve(uid, evolveCardElement(el), box, { speed: () => combatSpeedRef.current, into, ...(fromCard ? { from: fromCard } : {}), tribe: CARD_INDEX[into]?.tribe, onEdge: () => releaseEvolveSwap(uid), onLand: () => releaseEvolveHold(uid) });
        consequenceLedgerRef.current.note(performance.now(), QUEST_FX.evolveMs / (combatSpeedRef.current > 0 ? combatSpeedRef.current : 1));
      },
      onAscend: (uids) => {
        for (const uid of uids) {
          const el = findEl(uid);
          if (!el) continue;
          const { cx, cy } = layoutRectOf(el);
          const cardId = cardIds.get(uid) ?? '';
          const cfg = ASCEND_PRESETS[ascendPreset(cardId, (CARD_INDEX[cardId]?.tribe ?? 'neutral') as Tribe)];
          pixiFx.flashBloom(cx, cy, {
            flashSize: cfg.flashSize, flashMs: cfg.flashMs, flashAlpha: cfg.flashAlpha, colorGlow: cfg.colorGlow, blend: 'screen',
          });
        }
      },
    });
    // THE CLATTER (R-HIT-CLATTER-01): every card this moment hits tumbles by the damage IT took, and a large or massive
    // hit's aftershock runs through its neighbours. Slots are read here, together, before anything is written.
    {
      let hits = false;
      for (let i = beat.start; i < beat.end && !hits; i++) {
        const t = events[i]?.type;
        hits = t === 'dmg' || t === 'shield' || t === 'wardDowngrade';
      }
      if (hits) {
        const slots: SlotRect[] = [];
        let slotH = 0;
        for (const side of ['player', 'enemy'] as const) {
          (frameRef.current?.[side] ?? []).forEach((u, index) => {
            const r = rectOf(u.uid);
            if (!r || r.w < 1) return;
            slots.push({ uid: u.uid, side, index, cx: r.cx, cy: r.cy, w: r.w });
            slotH = Math.max(slotH, toStage(r.h));
          });
        }
        const pair = meleePairOfImpact(beats, beatIdx - 1);
        const a = pair ? slots.find((x) => x.uid === pair.attacker) : undefined;
        const d = pair ? slots.find((x) => x.uid === pair.defender) : undefined;
        const lever = a && d ? leadCorner(toStage(d.cx - a.cx), toStage(d.cy - a.cy), getLungeConfig().faceOnRamp) : null;
        // A melee moment opens at contact; its hit plays at the impact cue's offset, after a Cleave's hit-stop.
        let baseDelayMs = 0;
        if (pair) {
          const cue = getScore().attackExchange.find((c) => c.ch === 'impact' && c.at === 'contact' && c.enabled !== false);
          const unit = frameRef.current?.player.find((u) => u.uid === pair.attacker) ?? frameRef.current?.enemy.find((u) => u.uid === pair.attacker);
          const cleaves = !!unit?.keywords.includes('C') || !!CARD_INDEX[cardIds.get(pair.attacker) ?? '']?.keywords?.includes('C');
          baseDelayMs = Math.max(0, (cue?.offset ?? 0) + (cleaves ? getCleaveFxConfig().hitStopMs : 0));
        }
        // Brakka's Clean Cut moves the cards it hits itself (R-BRAKKA-CUT-01): no tumble, aftershock or kick on top of it.
        if (!blast && cutterOf(beats, beatIdx - 1, events, cardIds) === null) playMomentClatter(planClatter(events, beat.start, beat.end, slots, pair ? { attacker: pair.attacker, lever: lever ?? { x: 0, y: 0 } } : undefined), {
          findEl, slotH, speed: () => combatSpeedRef.current, baseDelayMs,
          extras: !turboRef.current || turboRef.current.landed === true,
          onShake: () => fx.set({ critShake: fx.get().critShake + 1 }),
          // The kick moves every CARD, never a row: a transform on a row makes each board its own stacking context for
          // its length, and attacker-over-defender only holds while all units sort in one (styles.css, the combat z-order note).
          rows: () => [...document.querySelectorAll('[data-zone="tavern"] .unit .card, [data-zone="warband"] .unit .card')],
          slotOf: (uid) => slots.find((x) => x.uid === uid) ?? null,
        });
      }
    }
    // EVERY HELD NUMBER GETS A DELIVERER (R-REALTIME-STATS-01, owner 2026-10-14): a stat change no cue rolls in (a
    // Ruby in a buff wave or a Shout: its gem carries no number) was withheld until the NEXT beat snapped it in. Roll
    // it on this moment's own clock instead, a Ruby as its gem lands. Arithmetic over this beat's events only.
    for (const r of undeliveredRollPlan(beat, events, combatSpeedRef.current, AUTHORED_BUFF_ROLL_MS)) scheduleRoll(r.uid, r.atMs);
    // R-FINAL-CONSEQUENCES-01: the presentations this beat starts that are not stat rolls (those note themselves in
    // `scheduleRoll`): a card of YOURS arriving in hand coalesces there (`Recruit.tsx`, the plate coalesce's own
    // length), and an Avenge plays its card's bound def. Noted from the beat's own events, so a beat with neither notes
    // nothing.
    {
      const now = performance.now();
      const ledger = consequenceLedgerRef.current;
      const avenged = new Set<string>();
      for (let i = beat.start; i < beat.end; i++) {
        const e = events[i];
        if (!e) continue;
        if (e.type === 'toHand' && e.side === 'player' && inHandRange(i, ownHand)) ledger.note(now, isPickAt(events, i) ? PICK.land / combatSpeedRef.current : formMs());
        if (e.avenge && typeof e.srcCard === 'string' && !avenged.has(e.srcCard)) {
          avenged.add(e.srcCard);
          const b = canPlayDefs() ? triggerFxFor(e.srcCard, 'avenge') : null;
          if (b) ledger.note(now, defReadMs(b.def));
        }
      }
    }

    // A Rise DEFENDER (dying but NOT the impact attacker being pulled home) explodes in place immediately —
    // the runner skips rise deaths, and the engine's runRiseReturn only handles the pulled-home ATTACKER.
    const impactAtk = attackerOfImpact(beats, beatIdx - 1);
    // A BIG KILL RINGS OUT FIRST (R-HIT-CLATTER-01): on a waiting beat the dying pose and everything launched by the
    // deaths start after the wait (the beat holds that much longer), together, exactly as they start at once otherwise.
    const deathWait = deathWaitHoldMs(beat, combatSpeedRef.current);
    const onDeaths = (fn: () => void): void => {
      if (deathWait <= 0) fn();
      else timers.push(window.setTimeout(() => { if (!combatHeld()) fn(); }, deathWait));
    };
    if (deathWait > 0) onDeaths(() => setDeathsPlayed(beatIdx));
    // AN AVENGE STARTS ON THE DEATH THAT FILLS ITS TALLY (R-FX-AVENGE-FIST-01), under whatever it then does: no beat waits for it.
    const avenging = avengesIn(avengePlan, beat);
    if (avenging.size > 0) onDeaths(() => {
      for (const [uid, fallen] of avenging) {
        if (!avengeIsFist(cardIds.get(uid))) continue;
        const spots = fallen.flatMap((f) => { const r = lastRectRef.current.get(f); return r ? [{ x: r.cx, y: r.cy }] : []; });
        const ms = playAvenge({ uid, el: findEl(uid), fallen: spots, speed: combatSpeedRef.current });
        if (ms > 0) consequenceLedgerRef.current.note(performance.now(), ms);
      }
    });
    onDeaths(() => {
      for (let i = beat.start; i < beat.end; i++) {
        const e = events[i];
        if (e?.type === 'death' && e.rise && e.target !== impactAtk) burstDeathAuras(e.target, rectOf(e.target), combatSpeedRef.current, riseAhead(events, i));
      }
    });
    // "On Ward given" (Lastlight): hide each Ward its giver will travel to, until the launch below lands it; a FORCED
    // Echo's (Spots, an Echohorn Rally) launches right here, from the living giver.
    startTravelledWards(beat, events, cardIds, combatSpeedRef.current, (id) => echoVolleyTimersRef.current.push(id));
    // "On Execute given" (Raven, Tort): hide each given Execute aura until its giver's effect lands. A Rally's grant
    // sits in the giver's own wind-up, so it leaves at the medallion pulse (the wind-up's length from now).
    startExecutesGiven(beat, events, cardIds, combatSpeedRef.current, (id) => echoVolleyTimersRef.current.push(id),
      beat.primary.type === 'attack' ? beat.primary.attacker : null, getLungeConfig().windupDur * 1000);
    // "On Rise given" (Mumi, Wolvie, Anubis, Gravewarden): hide each given Rise dome until its giver's effect lands.
    // A living giver's leave now, one after another; an Echo's leave from its slot after its skull (below).
    startRisesGiven(beat, events, cardIds, combatSpeedRef.current, (id) => echoVolleyTimersRef.current.push(id),
      beat.primary.type === 'attack' ? beat.primary.attacker : null, getLungeConfig().windupDur * 1000);
    // A RUNE that gives Rise, Execute or Ward sends that keyword's beam from its own slot (R-FX-KEYWORD-ORIGIN-01).
    startRuneKeywordBeams(beat, events, combatSpeedRef.current, (id) => echoVolleyTimersRef.current.push(id));
    // EPIC multipliers (Drakko, Sylus, Uron, Zyff, Elderhorn, Orivax, Echo Warden, Deepdelve): each one the engine
    // marked as adding fires to a trigger in this beat plays its On Watcher effect on its own card, once per beat
    // (R-FX-EPIC-FIRE-01). Not bound / defs off: nothing plays.
    if (canPlayDefs()) {
      const pulsed = new Set<string>();
      for (let i = beat.start; i < beat.end; i++) {
        for (const uid of epicFiresOf(events[i])) {
          const card = cardIds.get(uid);
          if (pulsed.has(uid) || card === DRAKKO_ID || card === SYLUS_ID) continue; // each shows every repeat itself (the beat clock, and below)
          pulsed.add(uid);
          const eb = bindingFor(cardIds.get(uid) ?? null, 'watcher');
          const a = eb ? anchorsForUnits(uid, uid) : null;
          if (eb && a) for (const id of bindingDefIds(eb)) playDef(id, a, { uids: { source: uid, target: uid }, gain: eb.gain });
        }
      }
    }
    // A dying body a rune trigger names as its source (Wildfire's enemy, a dead Demon's Hellfire): remember where it
    // stood, so its volley can still launch from there after the slot collapses (R-RUNE-SPIKE-FX-01).
    rememberRuneSourceRects(beat, events, findEl);
    const goldenAt = (uid: string): boolean =>
      !!(combat?.initial.player.find((m) => m.uid === uid)?.golden ?? combat?.initial.enemy.find((m) => m.uid === uid)?.golden);
    // Deathrattle skull-shatter: any dying unit whose card has an onDeath effect (a Deathrattle) fires the
    // painted bone skull — INCLUDING a Rise death. A unit with both Rise + a Deathrattle procs its rattle as it
    // dies (owner ruling), so the skull pops even though the body will re-form; a pure-Rise unit (no onDeath)
    // still gets nothing. EXCEPTION: the impact ATTACKER (it died mid-lunge) is pulled back to its slot first,
    // and fires its skull at `landed` from the layout effect below — so we skip it here (no mid-lunge skull).
    onDeaths(() => { for (let i = beat.start; i < beat.end; i++) {
      const e = events[i];
      if (e?.type !== 'death' || e.target === impactAtk) continue;
      // NOTE: a card's On-Death FX/sound binding (the By-card binder's `death` kind) is NOT played here — the
      // combat SCORE's `fxDef` channel already resolves `bindingFor(cardId, 'death')` for every death moment
      // (see `score.ts`), so firing it here too would double it. This block only owns the GENERIC death visual.
      if (!CARD_INDEX[cardIds.get(e.target) ?? '']?.effects?.some(isEchoEffect)) {
        // …and a PLAIN death (no Deathrattle) gets the authored `death-dissolve` def instead. It lives in the
        // `else` of the SKULL's own gate, in the skull's own loop, so the two can never both fire for one unit
        // — the reason this isn't an `fxDef` cue in the Score: a cue is chosen by moment KIND, and a kind is
        // derived from the event alone, which cannot see whether the dying card has an onDeath effect.
        // Rise deaths are excluded too (the body re-forms — it doesn't dissolve). Inert in production, where
        // defs don't ship (`canPlayDefs()` false), and a no-op until `death-dissolve` is authored (`playDef`
        // returns null for an unknown id).
        if (!e.rise && e.target !== blast?.target && canPlayDefs()) {
          const a = anchorsForUnits(null, e.target); // no source: the anchors fold onto the dying unit
          if (a) playDef('death-dissolve', a, { uids: { source: null, target: e.target } });
        }
        continue;
      }
      const r = rectOf(e.target);
      // A Grim whose Echo goes off: his skull keeps the fight's pace, and his card waits for its burst (R-GRIM-SKULL-01).
      const grims = echoOfDeath(grimFires, i);
      if (grims) burnGrimCard(e.target);
      // …and so does a Dawnclaw's that calls: its spirit flares up out of the burst (R-DAWNCLAW-WRAP-01).
      if (r) pixiFx.deathrattle(r.cx, r.cy, r.w, followSlot(findEl(e.target)), grims || giftOfDeath(gifts, i) || callingDeaths(events).has(i) ? skullRate() : 1, grims ? undefined : { card: () => findEl(e.target), cardRate: skullRate() }); // rides the body as the row closes up
      // …and an Echo that GIVES Ward (Lastlight) launches its bound effect from this slot a breath after the skull.
      if (r) launchWardsGiven(e.target, r, beat, events, cardIds, combatSpeedRef.current, (id) => echoVolleyTimersRef.current.push(id), goldenAt(e.target));
      // …and an Echo that GIVES Rise (Mumi, Wolvie, Anubis) launches its own from this slot, one after another.
      if (r) launchRisesGiven(e.target, r, beat, events, cardIds, combatSpeedRef.current, (id) => echoVolleyTimersRef.current.push(id));
      // Fel Spikes' Echo: LAUNCH the spike volley from the dying body — a breath after the skull, while it is
      // still on screen — toward every unit its upcoming spray will strike, a beat before the damage lands (the
      // beat clock holds that beat for the beam's travel, `echoDeliveryLead`). Golden sprays twice as two quick
      // taps. The stock hit-burst on the damage beat is still claimed + suppressed by the fxDef fan-out; only
      // the projectile is relocated here.
      const echoBinding = echoSprayBinding(cardIds.get(e.target));
      if (r && echoBinding?.launchOnDeath) {
        // Combat-lifetime registry, NOT `timers`: later volleys fire after the beat advances, so the per-beat
        // cleanup must not clear them (see `echoVolleyTimersRef`). A seek/reset cancels them via cancelPendingRolls.
        scheduleEchoVolleys(echoBinding.def, e.target, i, events, combatSpeedRef.current, (id) => echoVolleyTimersRef.current.push(id), nextEchoAgain(events, i, e.target), undefined, echoContactsRef.current);
      }
    } });
    // SYLUS MAKES AN ECHO GO OFF AGAIN (R-SYLUS-ECHO-AGAIN-01): this beat IS the repeat. The smoke runs from his place to the
    // place of the minion whose Echo it is: the body itself, or (a summon has already taken its slot) the one standing there.
    const again = echoAgainOf(beat);
    if (again) {
      const dead = fallenAt(events, beat.start, again.target), taker = dead && !findEl(again.target) ? slotSummonsOf(events).get(again.target) : undefined;
      const standing = taker && taker.summon < beat.start ? events[taker.summon] : undefined;
      const end = (uid: string, stand: string | null = null): EchoEnd => {
        const unit = findEl(uid) ?? (stand ? findEl(stand) : null);
        return { unit, slot: unit ? layoutRectOf(unit) : lastRectRef.current.get(uid) ?? null };
      };
      playEchoAgain({
        sylus: end(again.source), body: end(again.target, standing?.type === 'summon' ? standing.minion.uid : null),
        ghost: dead && findEl(again.target) !== null, enemy: !!frameRef.current?.enemy.some((u) => u.uid === again.source || u.uid === again.target), speed: combatSpeedRef.current,
      });
      // …and what a Fel Spikes throws in it leaves as the ring closes. (A forced Echo's volley rides its `rally`, just after.)
      const spray = echoSprayBinding(cardIds.get(again.target)), after = events[beat.start + 1];
      if (spray?.launchOnDeath && !(after?.type === 'rally' && after.target === again.target)) {
        scheduleEchoVolleys(spray.def, again.target, beat.start, events, combatSpeedRef.current, (id) => echoVolleyTimersRef.current.push(id), rallyBurstEnd(events, beat.start, again.target), ECHO_AGAIN.payout, echoContactsRef.current);
      }
    }
    // FORCED Echo trigger (Echohorn's Rally / Hawkus / Spots): the sprayer is ALIVE — there is no death to hang
    // the volley on — so launch its spikes from the LIVING body when its rally fires. Same combat-lifetime
    // registry + same `echoDeliveryLead` hold as the death path, so travel + the climbing numbers read
    // identically. Each rally claims only ITS OWN waves (bounded by the NEXT rally to the same sprayer), so a
    // golden Echohorn's two rallies throw two sprays instead of one launch double-counting the other's waves.
    if (canPlayDefs()) {
      // A PARKED swing (Echohorn's own) throws its volleys when it parks, from `onWindupHeld` (R-ECHO-LAUNCH-02).
      const parked = beat.primary.type === 'attack' && heldLungeRef.current?.uid === beat.primary.attacker;
      if (!parked) {
        for (const v of ralliedVolleys(beat, events, cardIds)) {
          if (rectOf(v.src)) onDeaths(() => scheduleEchoVolleys(v.def, v.src, v.at, events, combatSpeedRef.current, (id) => echoVolleyTimersRef.current.push(id), v.endIdx, rallyLaunchDelayMs(beat), echoContactsRef.current));
        }
      }
      // FORCED Echo with NO signal (Rune of the Herald, R-ECHO-LAUNCH-01): no death and no rally to hang the volley
      // on, so it launches from the living body as the beat BEFORE its first wave plays (the rune's pulse), on the
      // rally timing. `echoDeliveryLead` holds that wave for the same launch + travel.
      const upcoming = beats[beatIdx];
      const forced = upcoming && !parked ? unsignalledEchoLaunch(beat, upcoming, events, cardIds) : null;
      if (forced && rectOf(forced.src)) {
        onDeaths(() => scheduleEchoVolleys(forced.def, forced.src, upcoming!.start - 1, events, combatSpeedRef.current, (id) => echoVolleyTimersRef.current.push(id), forced.endIdx, ECHO_RALLY_LAUNCH_DELAY_MS, echoContactsRef.current));
      }
      // A RUNE's hits in the upcoming beat (R-RUNE-SPIKE-FX-01): launch their spikes now, from the body the rune
      // names; `runeSpikeLead` holds that beat until they connect.
      if (upcoming) onDeaths(() => scheduleRuneSpikes(boundRuneVolleys(upcoming, events), combatSpeedRef.current, (id) => echoVolleyTimersRef.current.push(id), beat.primary.type === 'attack' ? getLungeConfig().windupDur * 1000 : 0));
    }
    // RICOCHET (keyword `RC`, R-RICOCHET-01): the splash beat is NEXT — this beat is the swing's impact, so the hit has
    // just landed. Throw the bounce now, from the struck target to each splash target; the clock holds the splash beat
    // for its flight (`ricochetLeadMs`). Hand-built Pixi (not a def), so it plays in every build.
    // The splash may sit a beat or two past the impact (a target's on-damaged reaction between them): look ahead to the
    // swing's next `attack`, and launch on the beat that carries the main hit on the bounce's origin (or, failing that,
    // on the beat right before the splash). Launched once per splash beat.
    for (let k = beatIdx; k < Math.min(beats.length, beatIdx + 5); k++) {
      const up = beats[k]!;
      if (up.primary.type === 'attack') break;
      if (!hasRicochetHit(up, events) || ricochetLaunchRef.current.has(up.start)) continue;
      const groups = ricochetHitsIn(up, events);
      let struck = false;
      for (let i = beat.start; i < beat.end && !struck; i++) {
        const e = events[i];
        struck = !!e && (e.type === 'dmg' || e.type === 'shield' || e.type === 'wardDowngrade') && groups.some((g) => g.origin === e.target)
          && !(e as { key?: string }).key;
      }
      if (struck || k === beatIdx) {
        // Off a ringing kill it leaves with the death: the splash beat waits that much longer too.
        onDeaths(() => {
          ricochetLaunchRef.current.set(up.start, performance.now());
          launchRicochets(groups, rectOf, combatSpeedRef.current);
        });
      }
      break;
    }
    // HELD WINDUP resolve: a parked Echohorn lunge resumes its strike the beat its OWN attack lands (a non-wave
    // `dmg` it deals), or is released into its death animation if the deferred spray killed it first. A death in
    // the beat wins — a dead attacker never swings.
    const held = heldLungeRef.current;
    if (held) {
      let died = false;
      let struck = false;
      let targetGone = false;
      // The WHOLE beat is scanned before deciding: the old loop broke on the attacker's death, so a beat
      // carrying both its strike and its death read as a death alone.
      for (let i = beat.start; i < beat.end; i++) {
        const e = events[i];
        if (e?.type === 'death' && e.target === held.uid) died = true;
        if (e?.type === 'death' && e.target === held.defender) targetGone = true;
        if (ownStrikeAt(events, i, held.uid, held.defender)) struck = true; // its `dmg`, or a Ward absorbing its blow
      }
      if (held.resumed && (struck || died)) {
        // The beat clock already resumed this strike and its contact (or the fallback) brought us here: the
        // swing is in flight or landed, so the park is simply over. A death in this beat is handled the way a
        // normal swing's retaliation death is — the dying-attacker pull-home — not by killing the pose.
        heldLungeRef.current = null;
        parkedCommitRef.uid = null;
      } else if (died) {
        held.tl.kill(); // drop the parked pose so the death plays from rest; the lunge never fires
        const el = findEl(held.uid);
        if (el) { setTransition(el, ''); gsap.set(el, { clearProps: 'transform,zIndex' }); }
        heldLungeRef.current = null;
        parkedCommitRef.uid = null;
      } else if (struck) {
        // Reached only when the clock could not resume (no live timeline at the time) — the old release.
        held.tl.play(); // resume: strike → contact → settle, out of the held pose
        heldLungeRef.current = null;
        parkedCommitRef.uid = null;
      } else if (targetGone) {
        /**
         * ITS TARGET DIED BEFORE IT COULD SWING — the swing is cancelled and the body relaxes.
         *
         * The park is released by the attacker's OWN damage landing. Since 2026-09-01 the engine SKIPS the
         * clash when the target died in the wind-up (no damage out, no retaliation back), so that damage never
         * comes and the release had no third way out: the attacker stood reared back for the rest of the
         * fight. Two conditions were never enough — a swing can also simply be cancelled.
         *
         * Tweened home rather than the death branch's `clearProps` snap, because this body is alive and on
         * screen: it should relax out of the pose, not teleport out of it. No strike — there is nothing left
         * to hit, and lunging into an empty slot reads as a miss the engine never had.
         */
        held.tl.kill();
        const el = findEl(held.uid);
        if (el) {
          gsap.to(el, {
            x: 0, y: 0, rotation: 0, scale: 1,
            duration: 0.24 / (combatSpeedRef.current > 0 ? combatSpeedRef.current : 1),
            ease: 'power2.out',
            onComplete: () => { setTransition(el, ''); gsap.set(el, { clearProps: 'transform,zIndex' }); },
          });
        }
        heldLungeRef.current = null;
        parkedCommitRef.uid = null;
      }
    }
    // Stop showing a CLIMBING Fel Spikes number on a unit that DIES: its number is a persistent (held) float,
    // so drop it when its victim's death lands — a dead unit shows no lingering tally (owner ask 2026-08-22).
    const dyingThisBeat = new Set<string>();
    for (let i = beat.start; i < beat.end; i++) { const e = events[i]; if (e?.type === 'death') dyingThisBeat.add(e.target); }
    if (dyingThisBeat.size > 0) {
      onDeaths(() => {
        const left = fx.get().floats.filter((x) => !(x.kind === 'dmg' && dyingThisBeat.has(x.uid)));
        if (left.length < fx.get().floats.length) fx.set({ floats: left });
      });
    }
    return () => {
      timers.forEach((id) => window.clearTimeout(id));
      // The buff strike timer + the roll it hands off to are NOT in `timers` (Task 6) — `fireBuffCasts`/
      // `fireSelfBuffs` schedule those in the combat-lifetime roll registry instead (`scheduleRoll`, near
      // `resetTo`), which this ordinary per-beat cleanup deliberately does not touch. That's what makes a
      // buff's roll survive the race against lunge CONTACT advancing the beat — see the registry's own
      // comment for the measured margins that used to lose the timer to this exact cleanup.
      stop();
    };
    // `seekNonce`: see the trigger-pulse effect above — a re-seek to the same beat must re-fire these cues.
  }), [active, beatIdx, seekNonce, beats, events, findEl, cardIds, fuseGivers, unitSides, fireBuffCasts, fireSelfBuffs, fireBuffChain, scheduleRoll, ownHand, gifts, fx]);

  // No verdict sting when the replay finishes (the round won / lost chimes were removed 2026-09-23 with the
  // lobby background music, owner ask): the music carries the verdict through uninterrupted.

  // Measure lunge + SC projectiles AFTER the beat commits, so positions reflect the
  // frame on screen (not the previous one). Runs synchronously before paint.
  useLayoutEffect(() => perfMonitor.measure('choreo:step', () => {
    const cur = beatIdx > 0 ? beats[beatIdx - 1] : undefined;
    // SUNMANE'S ARCS (R-FX-SUNMANE-WAVE-01). A new fight or a seek rebuilds them from the log as it stands before this
    // beat (a fold, only on a jump); a death takes its unit's arc with it. The wave below lands the rest.
    const arcSync = sunArcSyncRef.current;
    if (arcSync.events !== events || arcSync.seek !== seekNonce || beatIdx !== arcSync.beat + 1) rebuildSunArcs(events, cur?.start ?? 0);
    sunArcSyncRef.current = { events, seek: seekNonce, beat: beatIdx };
    if (cur) for (let i = cur.start; i < cur.end; i++) { const e = events[i]; if (e?.type === 'death') dropSunArc(e.target); }
    let lunging: string | null = null; // the attacker of this beat's swing, once both bodies are found
    let sunHandled = false; // a swing below launched this beat's Solar Wave (it lands the arcs as the light arrives)
    const center = (uid: string): { x: number; y: number } | null => {
      const el = findEl(uid);
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    };

    // A RISE ATTACKER dying to retaliation returns HOME first: the engine's `runRiseReturn` kills the slow
    // elastic settle and pulls the unit straight back to its slot (a short hold so the contact reads, then a
    // quick pull), then fires the spirit burst the moment the body lands — so burst + fade + re-form all land
    // in its own slot. A Rise DEFENDER never gets pulled → the cue effect bursts it in place immediately.
    if (cur) {
      const impactAtk = attackerOfImpact(beats, beatIdx - 1);
      if (impactAtk) {
        for (let i = cur.start; i < cur.end; i++) {
          const e = events[i];
          if (e?.type !== 'death' || e.target !== impactAtk) continue;
          const el = findEl(impactAtk) as HTMLElement | null;
          if (!el) continue;
          // An ATTACKER that died mid-lunge is pulled straight back to its slot, then its on-death FX fire the
          // moment it LANDS — the Rise spirit burst AND/OR the Deathrattle skull — so both play at HOME, in the
          // unit's own slot, not mid-flight. (A Rise DEFENDER never gets pulled → the cue effect bursts it in
          // place immediately; a non-attacking Deathrattle death fires its skull immediately in the cue effect.)
          const isRise = !!e.rise;
          const hasDR = !!CARD_INDEX[cardIds.get(impactAtk) ?? '']?.effects?.some(isEchoEffect);
          // EVERY dying attacker is pulled home (not just Rise/Deathrattle ones): a plain death — e.g. a REBORN
          // unit's true death, which has shed its `R` and has no rattle — otherwise fades mid-lunge, which reads
          // jarring. The pull is universal; the on-land FX below stay gated (only Rise bursts / only DR skulls).
          // Capture the unit's rect NOW (it's present — we just passed the `!el` guard). In a MUTUAL kill
          // (attacker + defender both die), the dying attacker can be dropped from the DOM before the ~0.34s
          // pull-back's `onLanded` fires, so re-finding it there returns null and the skull/burst was LOST.
          // Fall back to this captured rect so the FX always fire — at home when the unit survives the
          // pull-back, at its last-known spot otherwise.
          // Captured in the LAYOUT frame: this runs while the attacker is still mid-lunge, so its live rect is
          // in flight. As a fallback for the FX below it must be the unit's SLOT — the pull-home is heading
          // there, and a mid-flight fallback would drop the skull/burst over empty board.
          const capRect = layoutRectOf(el);
          runRiseReturn(el, combatSpeedRef.current, () => {
            const rEl = findEl(impactAtk);
            const rect = rEl ? layoutRectOf(rEl) : capRect;
            if (isRise) burstDeathAuras(impactAtk, rect, combatSpeedRef.current, riseAhead(events, i));                       // spirit release, at home
            const grims = echoOfDeath(grimFires, i);
            if (grims) burnGrimCard(impactAtk);
            if (hasDR) pixiFx.deathrattle(rect.cx, rect.cy, rect.w, followSlot(findEl(impactAtk)), grims || giftOfDeath(gifts, i) || callingDeaths(events).has(i) ? skullRate() : 1, grims ? undefined : { card: () => findEl(impactAtk), cardRate: skullRate() });            // bone-skull shatter — always fires
            // An Echo that gives Ward (Lastlight killed mid-attack) launches from HOME, after its skull.
            if (hasDR) launchWardsGiven(impactAtk, rect, cur, events, cardIds, combatSpeedRef.current, (id) => echoVolleyTimersRef.current.push(id), !!combat?.initial.player.concat(combat.initial.enemy).find((m) => m.uid === impactAtk)?.golden);
            if (hasDR) launchRisesGiven(impactAtk, rect, cur, events, cardIds, combatSpeedRef.current, (id) => echoVolleyTimersRef.current.push(id));
            // Fel Spikes killed MID-ATTACK (it swung and died to retaliation) lands here, not the immediate
            // death loop — so its Echo volley must launch from the pulled-home body here too, or the death
            // shows no spikes (owner report 2026-08-20: a second Fel Spikes didn't fire). Registered in the
            // combat-lifetime registry (like the immediate path) so later volleys survive the beat advance and
            // a seek/reset still cancels them.
            const echoBinding = echoSprayBinding(cardIds.get(impactAtk));
            if (echoBinding?.launchOnDeath) {
              scheduleEchoVolleys(echoBinding.def, impactAtk, i, events, combatSpeedRef.current, (id) => echoVolleyTimersRef.current.push(id), nextEchoAgain(events, i, impactAtk), undefined, echoContactsRef.current);
            }
          });
        }
      }
    }

    // On the attack beat the attacker is marked (the glow) and the choreo engine runs the whole cue
    // timeline — wind up, strike toward the defender, the contact-anchored impact FX/sfx/recoil, the
    // beat-clock ADVANCE itself (fired from the SAME GSAP position — see choreo/engine.ts), then an
    // elastic settle.
    if (cur?.primary.type === 'attack') {
      const atkEl = findEl(cur.primary.attacker);
      const a = center(cur.primary.attacker);
      const d = center(cur.primary.defender);
      // Wards this exchange consumed (attacker/defender): shatter them AT the lunge's contact (onImpactAuras),
      // not on the old fixed start+300ms cue that drifted off the hit — see score.ts (auraBreak removed here). The
      // ward is CSS now, so the shatter fires at the unit's live rect (no Pixi bubble to read coords from).
      const wardTargets: string[] = [];
      for (let i = cur.start; i < cur.end; i++) { const e = events[i]; if (e?.type === 'shield') wardTargets.push(e.target); }
      // THE SWING'S OWN RESULTS: `buildBeats` puts the hit (dmg / shield / death) in the NEXT beat, right after the
      // attack's wind-up beat, so the Wards this swing breaks live THERE, not in `cur`. Without this the loop above
      // found nothing, the burst never rode the contact, and it played ~300ms late off the result moment's
      // `auraBreak` cue, after the death dissolve had already taken the eye (owner report 2026-09-26). Claim them
      // here; the result moment's `auraBreak` skips claimed indices, so nothing plays twice.
      const hit = beats[beatIdx];
      const hitIsThisSwing = !!hit && hit.start === cur.end && RESULT_TYPES.has(hit.primary.type);
      // Brakka's Clean Cut (R-BRAKKA-CUT-01) lands its whole blow at once, even where the log splits it in two.
      const blow = cardIds.get(cur.primary.attacker) === BRAKKA_ID ? cutBlow(beats, beatIdx, events, cur.primary.attacker, cur.primary.defender) : null;
      const hitEnd = hitIsThisSwing ? (blow?.start === hit.start ? blow.end : hit.end) : 0;
      if (hitIsThisSwing) {
        for (let i = hit.start; i < hitEnd; i++) {
          const e = events[i];
          if (e?.type === 'shield') { if (!thrownWard(i)) wardTargets.push(e.target); contactWardIdxRef.current.add(i); }
        }
      }
      // A Resilient Ward's first hit (its orange layer bursts off the plain Ward, `resilient-ward-burst`): at the same
      // contact, and no Ward break, since a Ward is still standing. One sound per exchange: quiet when a real Ward break (or an earlier downgrade) plays it.
      const downgrades: string[] = [];
      for (let i = cur.start; i < cur.end; i++) { const e = events[i]; if (e?.type === 'wardDowngrade') downgrades.push(e.target); }
      if (hitIsThisSwing) {
        for (let i = hit.start; i < hitEnd; i++) {
          const e = events[i];
          if (e?.type === 'wardDowngrade') { downgrades.push(e.target); contactWardIdxRef.current.add(i); }
        }
      }
      // DELIBERATELY the LIVE rect, not `layoutRectOf`: the Ward dome is CSS drawn ON the card, so it rides the
      // lunge — the gold shatter has to pop where the bubble visibly is (mid-strike, at contact), not back at
      // the unit's empty slot. The opposite call from the unit-marking FX; don't "fix" this to match them.
      const rectFor = (uid: string) => { const r = findEl(uid)?.getBoundingClientRect(); return r ? { cx: r.left + r.width / 2, cy: r.top + r.height / 2, w: r.width, h: r.height } : null; };
      // The shell bursts away from the blow: from the other body of this swing.
      const swing = cur.primary;
      const blowFrom = (uid: string) => rectFor(uid === swing.attacker ? swing.defender : swing.attacker);
      const breakWards = wardTargets.length || downgrades.length ? () => { for (const t of wardTargets) breakShieldAura(rectFor(t), t, blowFrom(t)); downgrades.forEach((t, i) => crackResilientWard(rectFor(t), t, wardTargets.length > 0 || i > 0, blowFrom(t))); } : undefined;
      if (atkEl && a && d) {
        lunging = cur.primary.attacker;
        // A Rally firing as THIS unit attacks → the lunge pauses at the top of the wind-up and flashes the
        // attacker's YELLOW trigger pulse before the strike (so the Rally + its effects read as one beat).
        // ANY attacker with the RL keyword rallies on its own swing — check the unit's LIVE keywords first (the
        // frame mirror covers a Rally granted mid-combat too), then its printed keyword off the card index, then
        // the `rally` event (Deathsayer's Rally→Echo — a subset kept as a final fallback).
        const atkUid = cur.primary.attacker;
        const atkUnit = frameRef.current?.player.find((u) => u.uid === atkUid) ?? frameRef.current?.enemy.find((u) => u.uid === atkUid);
        let rallies = !!atkUnit?.keywords.includes('RL') || !!CARD_INDEX[cardIds.get(atkUid) ?? '']?.keywords?.includes('RL');
        if (!rallies) for (let i = cur.start; i < cur.end; i++) { const e = events[i]; if (e?.type === 'rally' && e.source === atkUid) { rallies = true; break; } }
        // SUNMANE'S SOLAR WAVE (R-FX-SUNMANE-WAVE-01): the spreading Rally's buffs (engine-marked `rallySpread`) are told
        // by the wave, after the attack starts. A log from before the stamp has none, and plays as it always did.
        const sunWaves = solarWavesIn(cur, events);
        // The wave IS this Rally's effect, so the stock On Rally effect stands down for it; a card's own authored one
        // still plays.
        const ownRally = ownRallyBindingFor(cur, events, atkUid, cardIds.get(atkUid) ?? null, rallies, sunWaves.length ? bindingFor : triggerFxFor);
        // Buffs absorbed into this attack's wind-up (on-attack / on-ally-attack / Rally buffers) → fire their FX at
        // the top of the wind-up (after the yellow rally pulse), so the beat reads pulse → tendril → lunge. Buff-
        // OTHERS rain a tendril/descend; the buffer's own SELF-buff (which `groupBuffCasts` skips) pops an in-place
        // pulse — the same split the `buffWave` path makes, so an on-attack aura-of-self reads like a standalone one.
        // …and the stock tendril and self-buff cues skip the wave's buffs.
        const sunSkip = sunWaves.length ? waveBuffIndices(cur, events) : undefined;
        const windupCasts = groupBuffCasts(cur, events, sunSkip, fuseGivers);
        const windupSelfBuffs = groupSelfBuffs(cur, events, sunSkip, fuseGivers);
        const windupSkulls = firesIn(grimFires, cur).length; // Grim's Echoes this swing sets off (Echohorn beside him)
        /**
         * DOES THIS SWING CHANGE STATS AT ALL? — the question the wind-up pause actually turns on.
         *
         * `groupBuffCasts`/`groupSelfBuffs` answer "which stock buff cue should fire", and they deliberately
         * skip a RUBY (its gem detonation tells it instead) and know nothing about a run-wide aura. Both are
         * still stat changes the swing caused, so gating the PAUSE on those two lists alone meant a Ruby-on-
         * attack (Boulderdash's Rally) rolled its numbers with no hold at all, while an ordinary buffer held
         * (owner ask 2026-09-01: make the timing apply "across the board for any buffs that happen from
         * attacks … to boulderdash rubies, to anything like that").
         *
         * Deliberately NOT included: `summon` (its arrival has its own hold) and `improve` (an accrual that
         * feeds later summons — no badge on screen moves, so there is nothing to wait for).
         */
        let windupStatChange = windupCasts.length > 0 || windupSelfBuffs.length > 0;
        // One tick per Rally proc when the swing's Rally fired more than once (split at each of the attacker's `rally`
        // events; anything before the first rides tick 0). Empty when it is a single proc or a spell cast.
        const windupProcTicks: ReactionTick[] = [];
        if (!sunWaves.length && rallyProcsFor(cur, events, atkUid) > 1 && chainEligible(events, cur.start, cur.end)) {
          let from = cur.start;
          let seenRally = false;
          for (let i = cur.start; i < cur.end; i++) {
            const e = events[i];
            if (e?.type !== 'rally' || e.source !== atkUid) continue;
            if (seenRally) { windupProcTicks.push({ start: from, end: i }); from = i; }
            seenRally = true;
          }
          windupProcTicks.push({ start: from, end: cur.end });
        }
        /**
         * The units this swing RUBIED, which need their badge rolled by hand.
         *
         * A Ruby's stat change is withheld by the `rubyFx` cue and released by whatever delivers it — and
         * `ruby-gem-apply`'s `react` layer does NOT carry the number, so nothing delivers it and the hold
         * simply EXPIRES. That expiry is `HOLD_TTL_MS` (1200ms), which lands just past the end of the
         * wind-up pause: the gem detonates in the hold, the pause ends, the lunge goes out, and only then
         * does the badge tick over. Exactly the report (owner 2026-09-01): *"boulderdash/maybe rubies are
         * not updating the values until after the lunge."*
         *
         * Rolling them here puts them on the same clock as every other wind-up stat change, rather than
         * making the fix an edit to an authored def (ticking `carries` on that `react` layer would also
         * work, but that is the owner's tuning surface, not plumbing).
         */
        const windupRubyUids: string[] = [];
        for (let i = cur.start; i < cur.end; i++) {
          const e = events[i];
          // A Solar Wave buff is not a wind-up stat change: the wave delivers it after the attack starts.
          if (!sunSkip?.has(i) && (e?.type === 'buff' || e?.type === 'tribeAura')) windupStatChange = true;
          if (e?.type === 'buff' && e.ruby && !windupRubyUids.includes(e.target)) windupRubyUids.push(e.target);
        }
        // HELD WINDUP: this swing's own Rally FORCE-TRIGGERS an Echo (Echohorn / Deathsayer). Whatever the Echo
        // does, the simulator resolves it BETWEEN the attacker's rally and the attacker's own strike, and only
        // the flash types (`buff`/`rally`/`summon`/…) get absorbed into the wind-up — a Fel Spikes spray's `dmg`,
        // and equally a Battlecry-replay Echo's `sc` (Dawnclaw firing an adjacent Shout), are NOT absorbed and so
        // fall out as their OWN beats after the lunge. So PARK the lunge at the top of the wind-up for ANY forced
        // Echo (proven for Dawnclaw: its `sc` + the replayed Shout's `buff` land as separate post-attack beats,
        // 2026-08-24): the attacker holds its reared-back pose through the whole Echo — every pulse, skull and
        // volley — and strikes (or dies) only once its own `dmg` finally lands (the resume above). Marked by the
        // attacker emitting a `rally` on this swing (the force-triggered-Echo signal), before its own strike.
        //
        // ── WHY THIS IS STILL THE FORCED-ECHO SIGNAL, AND NOT "did this swing absorb anything" ──────────────
        //
        // It was briefly widened to `cur.end > cur.start + 1` (2026-09-01) to get an on-attack CAST resolving
        // inside the wind-up. That worked, and broke the swing: *"the damage is being dealt from the attack
        // slightly too early, before the unit actually lunges into the attack."*
        //
        // Parking is a BEAT-SPANNING device. It advances the clock at the top of the wind-up and resumes the
        // strike on a later beat, which is exactly right for a forced Echo — whose consequences land in beats
        // of their own — and exactly wrong for a swing whose consequences were ABSORBED. Absorbed consequences
        // are inside this very moment, so there is no later beat to wait for: parking just let the damage beat
        // start while the strike was still held, and the numbers landed before the lunge had moved.
        //
        // The absorbed case needs no park at all. It needs a LONGER WIND-UP, which the lunge timeline already
        // does (`rallyPauseMs` → fire the consequences → hold the pose → strike). Everything after the pause —
        // the lunge, its speed, contact, and the damage that rides it — keeps its original timing, which is
        // what the owner asked for: *"it should only be adding a slight pause before the lunge goes off."*
        let heldWindup = false;
        if (rallies) {
          for (let i = cur.start; i < events.length; i++) {
            const e = events[i];
            if (e?.type === 'attack' && i > cur.start) break;
            if (e?.type === 'rally' && e.source === atkUid) { heldWindup = true; break; }
          }
        }
        // A SHOUT RE-FIRE ahead of this swing's own strike (Hawkus forcing Dawnclaw's Echo → Wardkeeper ×
        // Drakko; Chorus Drake; Embercrest) parks the swing exactly like a forced Echo does: each fire is its
        // own moment (`compileMoments`'s `shout` branch) with its own frame commit and number roll, played
        // while the attacker holds its pose; the strike resumes on its own damage beat through the same
        // `heldLungeRef` release (struck / died / target gone). Owner call 2026-09-01, after the absorbed
        // version — every fire committing at once, then a frozen pause — was rejected.
        if (!heldWindup && shoutsAheadOf(cur, events, atkUid)) heldWindup = true;
        // A WAVE VOLLEY the swing's own wind-up sprayed (Gasket's Rally, one wave per pass) parks it the same way:
        // the volleys play as their own beats while the attacker holds, then it strikes (see `windupWaves.ts`).
        if (!heldWindup && wavesAheadOf(cur, events, atkUid)) heldWindup = true;
        // An Echo a rune set off in the wind-up, that Sylus repeats: each repeat is its own beat (R-SYLUS-ECHO-AGAIN-01).
        if (!heldWindup && echoAgainAheadOf(cur, events, atkUid)) heldWindup = true;
        // A WARD the wind-up gave that this very hit breaks (Rossler's Charming) is its own beat too: park through it
        // (R-FX-WARD-GAIN-THEN-BREAK-01, `wardGainAheadOf`).
        if (!heldWindup && wardGainAheadOf(cur, events, atkUid)) heldWindup = true;
        // A forced Echo that resolved ENTIRELY inside this moment (a Mammoth's summons, an Armadiyo's tribe buff
        // — every absorbed type) has no later beat for a park to span: the next event IS the attacker's own
        // strike. Parking it advanced the clock straight into that damage beat with the body still frozen, so
        // the numbers committed before the lunge moved and the strike replayed after the fact (owner report
        // 2026-09-16: *"it will hang in the pause state and then never actually complete the lunge attack
        // because it misses its beat / happens immediately"*). It is the ABSORBED case described above — a
        // longer wind-up, then an ordinary strike whose contact advances the clock — with the parked swing's
        // post-Echo stillness folded into the hold so the sparkles and arrivals finish reading first.
        let absorbedEcho = false;
        if (heldWindup && strikeFollowsWindup(cur, events, atkUid)) { heldWindup = false; absorbedEcho = true; }
        // THE SOLAR WAVE'S SWING (R-FX-SUNMANE-WAVE-01, owner 2026-12-18: *"Have the attack start then the rally
        // animation go off"*). The wave leaves while the attacker pulls back; nothing holds the wind-up for it unless
        // the strike would land before its first Beast lit. When the wave is ALL this swing's wind-up carries, the
        // stock Rally pause stands down too (its medallion pulse rides the launch). Measured ONCE, here.
        const sunSide: 'player' | 'enemy' = frameRef.current?.enemy.some((u) => u.uid === atkUid) ? 'enemy' : 'player';
        const sunSwing = sunWaves.length
          ? measureSolarSwing(sunWaves, atkUid, sunSide, SUNPONY_RUNE_ID, (u) => sunArcOf(u)?.carried ?? 0)
          : null;
        const sunPlan = sunSwing?.plan ?? (sunWaves.length ? planSwing(sunWaves, [], atkUid) : null);
        const sunOnly = sunWaves.length > 0 && !windupStatChange && !ownRally && !heldWindup && !absorbedEcho
          && rallyProcsFor(cur, events, atkUid) <= 1;
        const launchSun = sunPlan ? (): void => {
          const speed = combatSpeedRef.current > 0 ? combatSpeedRef.current : 1;
          flareSunArc(atkUid);
          if (rallies && sunOnly) firePulse(atkUid); // with no wind-up pause there is no Rally pulse, so the medallion rides the launch
          if (sunSwing) {
            playSolarWave({
              swing: sunSwing, waves: sunWaves, speed,
              carrier: sunWaves.map((w) => w.fromRune || cardIds.get(w.source) !== 'b2_sunmane'),
            });
          }
          // Each Beast's number and arc land as the light reaches it (`WAVE.lead`: this fires before the Rally itself).
          const gains = new Map<string, Array<{ gain: number; atMs: number }>>();
          sunWaves.forEach((w, k) => w.targets.forEach((t, j) => {
            const atMs = (WAVE.lead + (sunPlan.hits[k]?.[j] ?? WAVE.go)) / speed;
            let list = gains.get(t.uid);
            if (!list) gains.set(t.uid, list = []);
            list.push({ gain: Math.max(0, t.attack), atMs });
            echoVolleyTimersRef.current.push(window.setTimeout(() => landSunArc(t.uid, carriedAfter(t.uid, t.attack)), atMs));
          }));
          for (const [uid, list] of gains) {
            if (list.length > 1) scheduleSteppedRoll(uid, steppedRevealPlan(list.map((x) => x.gain), list.map((x) => x.atMs)));
            else scheduleRoll(uid, list[0]!.atMs);
          }
        } : undefined;
        const advance = () => setBeatIdx((k) => k + 1);
        // WHAT THIS SWING EXECUTES (R-FX-EXECUTE-THROUGH-01), read off the events and never the keyword, which is spent on one kill. The blow
        // is in the NEXT moment (its counter sometimes in the one after; a parked swing's later still), and it plays here, on the contact; its own beat then skips it.
        const span = cutBlow(beats, beatIdx, events, atkUid, cur.primary.defender);
        const kills = span && executeDraws(combatSpeedRef.current) ? executeKillsIn(events, span.start, span.end).filter((k) => k.wearer === atkUid || k.victim === atkUid) : [];
        const executes = kills.length ? (): void => {
          if (strikeExecute(strikesOf(kills), combatSpeedRef.current)) for (const k of kills) contactExecuteIdxRef.current.add(k.i);
        } : undefined;
        // BROAD-AXE BRAKKA (R-BRAKKA-CUT-01): the Clean Cut IS this card's attack. Same context, same timeline contract.
        const defenderUid = cur.primary.defender;
        // GALLOWS (R-GALLOWS-AXE-01): his Rally's damage is his axe, thrown as he swings. A parked swing lands on a later beat than the axe.
        const axes = heldWindup ? [] : axeHits(events, cur.start);
        // PICKY DRAGON (R-PICKY-SAME-AGAIN-01): what this attack made him pick, on his own swing.
        const picked = picksIn(events, cur.start, cur.end).length > 0;
        const swingCues: typeof runAttackExchangeCues = cardIds.get(atkUid) === BRAKKA_ID
          ? (m, from, to, _dx, _dy, ctx) => runCleanCutCues(m, from, to, blow ? cutHits(events, blow.start, blow.end, atkUid) : [], findEl, ctx)
          : runAttackExchangeCues;
        const tl = swingCues(cur, atkEl, findEl(defenderUid), d.x - a.x, d.y - a.y, {
          combatSpeed: combatSpeedRef.current, advance,
          holdAfterWindup: heldWindup,
          // The spray's first wave is the next beat, and the clock's own hold never runs for a parked swing (the engine
          // advances it). So the park launches the volley AND waits for it: the number lands with the hit.
          onWindupHeld: heldWindup ? () => {
            const next = beats[beatIdx];
            const { volleys, lead } = parkedVolleys(cur, next, events, cardIds);
            if (!lead) { advance(); return; }
            const keep = (id: number): void => { echoVolleyTimersRef.current.push(id); };
            for (const v of volleys) scheduleEchoVolleys(v.def, v.src, v.at, events, combatSpeedRef.current, keep, v.endIdx, ECHO_RALLY_LAUNCH_DELAY_MS, echoContactsRef.current);
            keep(window.setTimeout(advance, lead / combatSpeedRef.current));
          } : undefined,
          // Bound at RESUME time by the beat clock (see `parkedContactRef`): the strike's contact advances into
          // the attacker's own damage beat. Read through the ref so the timeline built now can fire the release
          // decided many beats later.
          onParkedContact: heldWindup ? () => parkedContactRef.current?.() : undefined,
          onRallyPulse: rallies && !sunOnly ? (holdMs) => {
            firePulse(atkUid);
            // The swing parks here and the next beat is a pass drawn by a SCENE (Gasket): it draws in through the hold.
            const pass = heldWindup ? scenePassOf(beats[beatIdx], events, cardIds, bindingFor) : null;
            if (pass) gasketInhale(pass.wave, () => gasketBodies(pass.source, pass.struck), holdMs, combatSpeedRef.current);
            // An ORDINARY Rally (no ally proc) plays the card's own "On Rally" binding on itself, with the pulse.
            // Ally procs (Echohorn) keep the `rallyFx` cue's source→target path; see `ownRallyBindingFor`.
            if (ownRally && canPlayDefs()) {
              const a = anchorsForUnits(atkUid, atkUid);
              // `also` rides along (Gasket's Rally sound is its own def), like every other binding's extra defs.
              // `trackUnits`: the rallier is leaning back in its wind-up as this plays, so the effect rides the card
              // (and its medallion) instead of sitting on the slot it left.
              if (a) for (const id of bindingPlayedIds(ownRally)) if (!isRallyMedallion(id)) playDef(id, a, { uids: { source: atkUid, target: atkUid }, gain: ownRally.gain, trackUnits: true });
            }
          } : undefined,
          // How many procs this swing carries — the wind-up stretches to fit their pulse→sparkle pairs.
          // Only Echohorn can exceed 1 today (see `rallyProcsFor`).
          rallyProcs: rallyProcsFor(cur, events, atkUid),
          // The absorbed forced Echo's stillness before the strike — the parked swing's lead, on the wind-up.
          // …plus the card's own On Rally hold (`holdMs`): Gasket's damage pass waits for the sizzle in its Rally clip.
          windupSettleMs: (absorbedEcho ? PARKED_COMMIT_LEAD_MS : 0) + (ownRally?.holdMs ?? 0) + clangWindupExtraMs(clangSwings(events, cur, cardIds))
            + grimWindupExtraMs(windupSkulls, RALLY_PAUSE_MS + getLungeConfig().buffLeadMs + getLungeConfig().windupSettleMs)
            // …plus the last repeat of its own Shop buff, which must have played before the swing goes out (R-SHOP-STIR-02).
            + (rallies ? popHoldMs(popsIn(events, cur.start, cur.end, (uid) => playerUidsOfFight.has(uid)), atkUid, getLungeConfig().windupDur * 1000, RALLY_PAUSE_MS + (windupStatChange ? getLungeConfig().buffLeadMs + getLungeConfig().windupSettleMs : 0)) : 0),
          // Supplying this does two things: it fires the stock buff cues at the top of the wind-up, AND it is
          // what switches the wind-up PAUSE on (see `windupPauseS` in `channels/lunge.ts`). For a Ruby or an
          // aura both lists are empty and the callback fires nothing — the gem and the board wash are told by
          // their own channels — but the pause still happens, which is the whole point.
          onWindupBuffs: windupStatChange
            ? () => {
              // A MULTIPLIED RALLY (Gilded Echohorn forcing an Echo twice) is one tick per proc, each landing with its
              // own pulse (`RALLY_PROC_STRIDE_MS` apart, the stride the wind-up already stretches by), instead of one
              // summed tendril at the first pulse (R-DEMON-DMG-BEATS-02). A cast (Dragonflame) is never chained.
              if (windupProcTicks.length > 1) fireBuffChain(windupProcTicks, RALLY_PROC_STRIDE_MS);
              else { const skulls = playSkulls(cur); skulls.casts(windupCasts); skulls.selfs(windupSelfBuffs); }
              // …and the Rubies' numbers, which have their own FX but no deliverer (see `windupRubyUids`).
              // Same lead the authored buff defs use, so every number on this swing lands together.
              for (const uid of windupRubyUids) scheduleRoll(uid, AUTHORED_BUFF_ROLL_MS);
            }
            : undefined,
          onImpactAuras: executes ? () => { breakWards?.(); executes(); } : breakWards,
          onSwing: axes.length || picked ? (tl, contactS) => {
            if (axes.length) throwAxes(atkEl, axes, findEl, { tl, contactS }, combatSpeedRef.current);
            if (picked) pickFrom(cur.start, cur.end, heldWindup ? null : { tl, contactS });
          } : undefined,
          onStrikeLead: executes ? (leadMs) => aimExecute(strikesOf(kills), leadMs, combatSpeedRef.current) : undefined,
          // The Solar Wave: launched inside the wind-up; the strike connects no sooner than its first Beast lit + 150
          // (and the attacker's own gain + 90), the times measured from the launch.
          onSpreadLaunch: launchSun,
          spreadAtMs: SUN_LAUNCH_AT_MS,
          spreadGateMs: sunPlan ? WAVE.lead + sunPlan.gate : undefined,
          // IMMUNE WHILE ATTACKING: the engine flagged this swing as one its immunity covers (a spent charge never is).
          immune: cur.primary.immune === true,
          // CHARGE / DECOY (R-CHARGE-01 / R-DECOY-01): the engine's own marks on the swing.
          charge: cur.primary.charge === true,
          decoyFrom: cur.primary.decoyFrom ? findEl(cur.primary.decoyFrom) : null,
          hitDamage: hitDamageOf(events, cur.start),
          onCritImpact: cur.primary.crit ? () => fx.set({ critShake: fx.get().critShake + 1 }) : undefined,
          // Flurry (W): the engine fires the wind-slash gust on the EXTRA swing (swing ≥ 1). Check the unit's
          // LIVE keywords (covers Flurry granted mid-combat), then the printed keyword off the card index.
          flurry: !!atkUnit?.keywords.includes('W') || !!CARD_INDEX[cardIds.get(atkUid) ?? '']?.keywords?.includes('W'),
          execute: kills.some((k) => k.wearer === atkUid),
          // Cleave -> hit-stop + claw rake. Live keywords first so a mid-combat grant/strip is honoured.
          cleave: !!atkUnit?.keywords.includes('C') || !!CARD_INDEX[cardIds.get(atkUid) ?? '']?.keywords?.includes('C'),
        });
        engineAdvancingRef.current = tl !== null; // engine owns the advance; if it couldn't build, the scheduler falls back
        if (tl !== null && launchSun) sunHandled = true;
        // Remember a PARKED lunge so a later beat can resume its strike (attacker's own hit) or kill it (attacker
        // died in the spray). Cleared on resolve/reset. If the lunge couldn't build, there's nothing to park.
        // A NON-PARKED swing must not clear an existing park: Echohorn's Rally can summon a body that attacks
        // DURING the park, and an unconditional `: null` drops the handle to its held lunge — leaving it parked
        // with nobody able to release it. A park is cleared only by its own release, or by a reset.
        if (heldWindup && tl !== null) {
          heldLungeRef.current = { uid: atkUid, defender: cur.primary.defender, tl, resumed: false };
          parkedCommitRef.uid = atkUid;
          parkedCommitRef.defender = cur.primary.defender;
        } else if (heldLungeRef.current?.uid === atkUid) {
          heldLungeRef.current = null;
        parkedCommitRef.uid = null; // this attacker is swinging again, un-parked — its old park is void
        }
        if (tl === null) breakWards?.(); // lunge cue dropped → no contact anchor to ride; shatter now so it isn't lost
      } else {
        engineAdvancingRef.current = false; // elements unresolved — let the scheduler advance so the replay never stalls
        breakWards?.(); // no lunge to anchor to → shatter now (the bubble's last-tracked spot) rather than drop it
      }
    } else {
      engineAdvancingRef.current = false;
    }
    lungeRef.current = lunging;
    if (lungeDrawnRef.current !== lunging) setLungeFix({ beat: cur, uid: lunging });
    // A spreading Rally no wave carried this beat (no swing to ride, a board not on screen, a Rally fired outside an
    // attack): its arcs land at once, so the mark is never lost.
    if (cur && !sunHandled) {
      for (let i = cur.start; i < cur.end; i++) {
        const e = events[i];
        if (e?.type === 'buff' && e.rallySpread) landSunArc(e.target, carriedAfter(e.target, e.attack));
      }
    }

    // Projectiles: Start-of-Combat bolts (caster → its next-beat dmg targets), plus Blaster's Deathrattle
    // — purple bolts from the dying Blaster to every minion its AOE hit (the dmg events in the same beat).
    const ps: { id: number; x: number; y: number; dx: number; dy: number; kind?: string }[] = [];
    if (cur?.primary.type === 'sc' && cur.primary.cast) {
      // Only a genuine Start-of-Combat damage cast fires the projectile bolt. A mid-combat narration `sc`
      // (a spell-power gain from Cinderwing-via-Ryme, Gnasher, Bladesmith…) has no `cast` flag, so it no
      // longer flings a phantom "Ember Whelp" bolt at whatever the next beat's damage happens to be.
      const src = center(cur.primary.source);
      const next = beats[beatIdx];
      if (src && next) {
        for (let i = next.start; i < next.end; i++) {
          const ev = events[i];
          if (ev?.type === 'dmg') {
            const t = center(ev.target);
            if (t) ps.push({ id: i, x: src.x, y: src.y, dx: t.x - src.x, dy: t.y - src.y });
          }
        }
      }
    }
    if (cur) {
      for (let i = cur.start; i < cur.end; i++) {
        const ev = events[i];
        if (ev?.type !== 'death' || cardIds.get(ev.target) !== 'blaster') continue;
        const src = center(ev.target); // the dying Blaster is kept this beat, so it's still measurable
        if (!src) continue;
        for (let j = i + 1; j < cur.end; j++) {
          const d = events[j];
          if (d?.type === 'dmg') {
            const t = center(d.target);
            if (t) ps.push({ id: 100000 + j, x: src.x, y: src.y, dx: t.x - src.x, dy: t.y - src.y, kind: 'blast' });
          }
        }
      }
    }
    if (ps.length > 0 || projectilesUpRef.current) { projectilesUpRef.current = ps.length > 0; setProjectiles(ps); }
    fx.beat(); // the beat's own effects run before its paint (see `CombatFxStore.beat`)
    // No cleanup needed: this effect no longer owns any teardown-able resource of its own. The wind-up
    // buffs' strike timer + roll used to be tracked here (`windupTimers`, cleared on every beat advance) —
    // that per-beat clearing was the Task 6 bug. They now live in the combat-lifetime roll registry (see
    // `scheduleRoll`/`cancelPendingRolls` near `resetTo`), which this effect never reaches into.
    // `seekNonce`: see the trigger-pulse effect above — a re-seek to the same beat must re-measure + re-lunge.
  }), [beatIdx, seekNonce, beats, events, findEl, cardIds, fuseGivers, fireBuffCasts, fireSelfBuffs, fireBuffChain, fx]);

  const names = useMemo(() => {
    const m = new Map<string, string>();
    if (!combat) return m;
    for (const b of fightBodies(combat)) m.set(b.uid, b.name); // + every tagIn body (R-DUOS-FX-01)
    return m;
  }, [combat]);

  // `beatIdx` can briefly outlive its beats: when a new (often shorter) combat's event log replaces the
  // previous one, this render runs with the OLD, larger beatIdx for one render *before* the reset effect
  // (`setBeatIdx(0)` on `[combat]`) fires. Guard the lookup so that stale render shows the final frame
  // instead of reading `.end`/`.start` off an out-of-range (undefined) beat — which threw, and with no
  // error boundary crash-looped the whole app into a hard lock (a long fight followed by a shorter one).
  const processedEnd = beatIdx === 0 ? 0 : (beats[beatIdx - 1]?.end ?? events.length);
  // TRUE only on that one stale render: `beatIdx` is from the previous fight, so `processedEnd` fell back to
  // `events.length` and every derived "…so far this fight" count would briefly read the WHOLE new fight at
  // once. Harmless for the self-correcting live-tick displays (they fix on the very next render), but
  // `triggeredQuests` drives a ONE-SHOT rune-badge burst that cannot be un-fired — a spike there fired every
  // one of the fight's triggers at the instant combat began (owner report 2026-08-19: "it triggers many
  // times when I press End Turn"). Gate that one memo on this.
  // Defensive: `beatIdx` should never point past `beats` now that the during-render reset (top of the hook)
  // snaps it to 0 the instant `combat` changes — `beats` and `beatIdx` update in the SAME render, so the stale
  // window that used to fire `triggeredQuests` for the whole fight at combat start (the Hatchery End-Turn
  // spike, owner probe 2026-08-20) no longer exists. Kept as cheap insurance so a future out-of-range `beatIdx`
  // still can't leak the `events.length` fallback into the one-shot rune-badge burst.
  const beatIdxIsStale = beatIdx !== 0 && beats[beatIdx - 1] === undefined;
  // This hook's continued folds (one each, for the life of the hook; each resets itself on a new fight or a seek back).
  const [{ foldFrame, foldEnemyDeaths, foldBuffs, foldPreviews, foldQuestEvents }] = useState(() => ({
    foldFrame: makeFrameFolder(),
    foldEnemyDeaths: makePrefixFold(ENEMY_DEATHS_FOLD),
    foldBuffs: makePrefixFold(COMBAT_BUFF_FOLD),
    foldPreviews: makePrefixFold(COMBAT_PREVIEW_FOLD),
    foldQuestEvents: makePrefixFold(QUEST_EVENT_FOLD),
  }));
  // Mid-replay, keep the current beat's dying minions one beat; once done, drop
  // every dead minion so the result shows only survivors.
  const beatStart = done ? processedEnd : beatIdx === 0 ? 0 : (beats[beatIdx - 1]?.start ?? 0);
  const prevBeatStart = done || beatIdx < 2 ? undefined : (beats[beatIdx - 2]?.start ?? undefined);
  // `choreo:frame` — the fold of the event log into this beat's board (perf). `choreo:step` is the cue
  // effects that fire on the beat (the five per-beat effects below); together they are a combat beat's JS.
  // CONTINUED, not rebuilt (R-PERF-COMBAT-FOLD-01): `foldFrame` is `computeFrame` that keeps its fold between beats and
  // applies only the new events. A backward cursor (seek / rewatch / spectator resume) or a new fight starts it over.
  const frame = useMemo(
    () => perfMonitor.measure('choreo:frame', () => (combat ? foldFrame(combat.initial, events, processedEnd, beatStart, names, prevBeatStart) : { player: [], enemy: [] })),
    [combat, events, processedEnd, beatStart, prevBeatStart, names, foldFrame],
  );
  frameRef.current = frame;

  // ── Buff stat HOLDS, installed BEFORE the browser paints this beat ────────────────────────────────────
  //
  // `frame` already includes the buffs of the beat now being cued (`processedEnd` = the previous beat's end),
  // because the FX for a beat plays while the frame shows that beat's outcome. The display is meant to lag —
  // a buffed badge holds its PRE-buff number until the tendril lands, then ticks up. That hold used to be
  // installed from the post-paint cue effect, which meant every buff painted three times: the new value for
  // one frame, then the hold snapping back to the old value, then the release ticking up again. That is the
  // "attack goes up, then down, then up when the tendrils come out" the owner filmed (2026-07-25).
  //
  // A LAYOUT effect commits the hold in the same paint as the frame advance, so the intermediate value is
  // never shown. Cheap by construction — arithmetic over one beat's buff events, no DOM measurement — so it
  // doesn't put layout work on the beat boundary. The FX path (`fireBuffCasts` / `fireSelfBuffs`) still owns
  // the RELEASE, which is what has to be timed to the animation — and, as of Task 3, the release is a ROLL
  // (`driveRoll`), not a snap: combat's `Card` now carries a `uid`, so it reads this hold the same way a shop
  // card reads a gem's.
  //
  // Places the beat's buffs into the shared module store (`fx/statHold`) at `effect` origin — its ticker
  // skips `effect` holds outright, so combat's own strike timers stay the only clock driving delivery.
  //
  // THE INVARIANT: every uid this beat is about to (re-)place must be RELEASED first, whether or not its
  // strike already fired. Two lists jointly guarantee that — `combatHeldRef` (last beat's leftovers: a uid
  // whose `driveRoll` never got to run) AND this beat's own `combatBuffDeltas` (uids whose `driveRoll`
  // *did* already fire and start walking a live hold). Releasing only the first was the Task 3 regression:
  // `driveRoll` drops a uid from `combatHeldRef` the moment it takes over delivery (so the *next* beat's
  // release-first doesn't yank a roll out from under it), but that also means a SAME-beat re-seek — a manual
  // scrub back onto the beat already on screen, mid-roll (`seekNonce` bumps, `beatIdx` doesn't) — no longer
  // finds that uid in `combatHeldRef`. `holdStat` then lands on the still-live, partially-revealed hold and
  // takes the "carry the unrevealed remainder" path: it ADDS the fresh delta on top of what's already been
  // shown, instead of replacing it — e.g. a 24-point buff half-revealed (12 shown, 12 still owed) plus a
  // fresh 24 held again totals 36 held against a 49-attack unit, printing 13 for a frame: BELOW the 25
  // pre-buff floor, a number the minion never had. Releasing this beat's own uids unconditionally (not just
  // `combatHeldRef`'s) closes that gap: `holdStat` always sees a clean slate for a uid it's about to place.
  useLayoutEffect(() => perfMonitor.measure('choreo:step', () => {
    // ONCE PER ARRIVAL AT A BEAT (R-COMBAT-END-STATS-01, owner report 2026-11-21: "the number values of minions are
    // bouncing and rolling after combat ends"). `frame` is a dep because the passes below read it, but a new `frame`
    // is not a new beat: when the replay reports `done` the board is rebuilt without the dead (`beatStart` moves), and
    // this effect ran again for the beat that had ALREADY played. It withheld that beat's numbers a second time: the
    // last hit's Health jumped back up and counted down again, and a last-beat buff dropped to its old value until
    // the 2 s safety net returned it. A beat's holds are placed when the replay arrives at it (a new fight, a beat
    // advance, a seek) and at no other time.
    const was = installedRef.current;
    if (active && was !== null && was.events === events && was.seekNonce === seekNonce && was.beatIdx === beatIdx) return;
    installedRef.current = active && beatIdx !== 0 ? { events, seekNonce, beatIdx } : null;
    // Release last beat's leftover holds — see THE INVARIANT above. On every pass through this effect,
    // including the inactive/beat-0 early-out just below: skipping it would leave a stale hold live into the
    // next real beat, and `holdStat` ACCUMULATES same-origin deltas onto a live hold rather than replacing
    // them, double-counting one beat's buff.
    for (const uid of combatHeldRef.current) releaseStat(uid);
    combatHeldRef.current = [];
    if (!active || beatIdx === 0) return;
    const beat = beats[beatIdx - 1];
    if (!beat) return;
    // A SETTLED FIGHT PLACES NO HOLDS (R-COMBAT-END-STATS-01, `settleStats`). A beat arriving after the fight was
    // stopped or jumped to its result prints its numbers as they are, with no roll and no pop.
    if (statsSettledRef.current) {
      quietStats([...frame.player, ...frame.enemy].map((u) => u.uid));
      return;
    }
    // Who raises himself on this beat (R-TANKERCHIEF-FORGE-01): `scheduleRoll` bursts with his number.
    forgeRef.current = { due: raisesHimself(beat, events, (uid) => [...frame.player, ...frame.enemy].find((u) => u.uid === uid)?.cardId), lands: [] };
    // Computed once and reused for both the release pass and the place pass below, rather than calling
    // `combatBuffDeltas` twice for the same beat.
    const deltas = combatBuffDeltas(beat, events, frame);
    // Same-beat damage per SURVIVING target. A unit buffed AND hit in one beat NETS into a single roll from
    // its pre-beat HP to `frame`'s true HP — both real values, so never a below-floor print — instead of a
    // health buff hold and a separate health down-roll fighting over the badge. Built once; read by the place
    // pass here and the damage pass below (`buffedThisBeat` tells that pass which uids are already handled).
    const dmgByUid = new Map(combatDamageDeltas(beat, events, frame).map((d) => [d.uid, d.health]));
    const buffedThisBeat = new Set(deltas.map((d) => d.uid));
    // Release THIS beat's own targets too, even the ones no longer in `combatHeldRef` because their strike
    // already fired and `driveRoll` took over — see THE INVARIANT above. Safe/cheap when nothing is held
    // (`releaseStat` no-ops), which covers the ordinary forward-playback case where nothing has fired yet.
    // A SPIN WHIP'S +1/+1 (R-SPINETAIL-WHIP-01): each minion's gain waits for its own spines to burst, on the whip's own ledger
    // (`whipOwed`), which also still holds a Health drop whose needle has not landed yet.
    const gainOf = beat.whip?.beat === 'gain' ? whipPlaysRef.current.get(beat.whip.giver) : undefined;
    const gainSpeed = combatSpeedRef.current > 0 ? combatSpeedRef.current : 1, gainNow = performance.now();
    for (const d of deltas) releaseStat(d.uid);
    for (const d of deltas) {
      // `effect` origin: the store's ticker leaves it alone, so the badge holds pre-buff until the STRIKE
      // drives it — same contract an authored `react` layer gets from `carries`; combat's strike timers are
      // that layer's hand-rolled equivalent here. A hold nobody claims still fails OPEN on its own TTL
      // (`fx/statHold`), so a lost release (skip / speed change / unmount mid-beat) can't freeze a badge.
      // `ttlMs` explicit (Task 6): the default TTL floor is too tight for combat's own wind-up+travel+roll
      // chain — see `COMBAT_HOLD_TTL_MS`'s own comment for the browser-traced race this closes.
      //
      // Net the same-beat damage into HEALTH only (a hit never moves Attack): a self-buffer met by counter-
      // damage in one beat rolls both stats together on the buff's own strike clock and lands exactly on
      // `frame`. The badge holds `frame - netHealth` = the pre-beat HP and rolls to `frame` — no intermediate
      // value the unit never had. A net of 0 stores nothing (`holdStat` drops a zero delta), so the number
      // simply doesn't move, which is correct when a buff and a hit cancel out.
      const netHealth = d.health - (dmgByUid.get(d.uid) ?? 0);
      if (gainOf) {
        const burst = Math.max(1, (gainOf.plan.burst.get(d.uid) ?? 0) / gainSpeed - (gainNow - gainOf.born));
        owe(d.uid, { attack: d.attack, health: netHealth }, [{ at: burst, attack: -d.attack, health: -netHealth }], WALL);
        continue;
      }
      // NEVER ACCUMULATE ONTO A FOREIGN HOLD. The release pass above clears the holds THIS effect placed, but
      // a cue can have placed one for the same beat — the Ruby cue in `choreo/score.ts` is the case that bit
      // (owner report 2026-08-31). Equal ranks accumulate, so landing on top of one withholds the same change
      // twice and prints a number below the unit's floor.
      //
      // Released rather than skipped, because THIS delta is the authoritative one: it is the whole beat and
      // it nets same-beat damage into Health, which a per-Ruby land cannot see. Both sides of the race are
      // covered — whichever placer runs first, exactly one hold survives with the correct total — and a
      // carrying layer still claims whatever is live at its peak, so the gem keeps delivering its own number.
      // Synchronous, inside this layout effect: no frame can paint the released value.
      // A gain of an earlier beat still counting up is shown whole here, so its counter stops too: left running, it would spend
      // THIS beat's gain before the effect that carries it has landed (two Shouts close together, R-REALTIME-STATS-01).
      cancelRollForUid(d.uid);
      replaceHold(d.uid, { attack: d.attack, health: netHealth }, {
        origin: 'effect',
        ttlMs: COMBAT_HOLD_TTL_MS / (combatSpeedRef.current > 0 ? combatSpeedRef.current : 1),
      });
      combatHeldRef.current.push(d.uid);
    }
    // Fix round 1: damage in THIS beat interrupts any live buff roll on its target — see
    // `cancelRollForUid`'s own comment for the worked case (a below-floor print) this closes. Deliberately
    // AFTER the buff-place pass above, not before: a unit buffed AND damaged in the SAME beat (a self-buff-
    // on-attack immediately met by counter-damage, both landing in one attack-exchange beat) would otherwise
    // have its just-placed hold survive this pass, and `frame` already reflects both events regardless of
    // their order within the beat — releasing after placing always nets out at `frame`'s true value. Scans
    // every `dmg` event in the beat, not just this beat's own buff targets: the far more common case is a
    // buff from an EARLIER beat still rolling when a LATER, unrelated beat damages that same unit.
    // `dmg`-only assumption: this scan and the negative-`buff` release pass above are jointly meant to cover
    // EVERY way a held unit's live stat can fall — `dmg` here, a negative-amount `buff` there. That's exhaustive
    // today only because `ascend` transforms are strict stat upgrades and `reborn` is always preceded by the
    // death's own `dmg` event, so nothing else currently moves a stat downward. A future stat-reducing event
    // type (a decay/wither tick, a stat-lowering transform) would slip both nets: neither pass would cancel the
    // in-flight roll, so `live - held` could print below the unit's true floor until the ~2s `COMBAT_HOLD_TTL_MS`
    // fail-open backstop expires. Extend this scan (and/or the release pass above) when such an event lands.
    // Damage ROLLS the HP badge DOWN — the mirror of a buff rolling it up (owner ask 2026-08-07). This result
    // beat is already scheduled to land on CONTACT (see lungeConfig.ts's header), so a `cue` hold placed here
    // with `startAt: 0` counts the badge down from the pre-hit number the instant the blow lands; the shared
    // ticker delivers it with no strike registry, and the ease-out (`fx/statHold`) settles it onto the true
    // HP. `rollMs` is speed-scaled so a sped-up replay tightens the count exactly as `driveRoll` does for buffs.
    //
    // Three targets do NOT take this cue path:
    //  - one BUFFED this same beat — already NETTED into the buff-place pass above (its health delta had the
    //    same-beat damage subtracted), so it rolls once from pre-beat HP to `frame` on the buff's own clock;
    //    a second roll here would double it, so it's marked handled and skipped;
    //  - one with an EARLIER-beat HEALTH roll still live (`heldFor(uid).health !== 0`, and NOT buffed this
    //    beat) — netting a prior beat's live health up-roll against this down-roll is the below-floor case, so
    //    it SNAPS. An attack-only hold does not count (attack is orthogonal to the HP badge), so its HP rolls;
    //  - one that DIES this beat — excluded inside `combatDamageDeltas`, so the death collapse + float own that
    //    moment rather than a counter racing toward 0 under a dissolving card.
    // Every other (clean, survivable) hit rolls.
    const dmgRollMs = COMBAT_ROLL_MS / (combatSpeedRef.current > 0 ? combatSpeedRef.current : 1);
    const rolledDown = new Set<string>();
    // A SPIN WHIP'S HITS (R-SPINETAIL-WHIP-01): each minion's Health goes down as its own first needle lands. The whip is already
    // spinning when his Shout was called; a fire with no call before it (Gilded: the second) starts here.
    const whipSpeed = combatSpeedRef.current > 0 ? combatSpeedRef.current : 1;
    const whipNow = performance.now();
    let whip = beat.whip?.beat === 'hits' ? whipPlaysRef.current.get(beat.whip.giver) : undefined;
    if (beat.whip?.beat === 'hits' && (!whip || whip.hits || whipNow - whip.born > 4000 / whipSpeed)) whip = lashWhipRef.current(beat.whip.giver, beat, 0);
    if (whip) whip.hits = true;
    const needleIn = (uid: string): number => (whip ? Math.max(0, (whip.plan.hit.get(uid) ?? 0) / whipSpeed - (whipNow - whip.born)) : 0);
    // RED RAKE (R-FX-RED-RAKE-01): a minion one cuts keeps its Health until its own cut lands (R-REALTIME-STATS-01).
    const raked = rakeBeat(beat, seekNonce);
    for (const d of combatDamageDeltas(beat, events, frame)) {
      if (buffedThisBeat.has(d.uid)) { rolledDown.add(d.uid); continue; } // netted into the buff roll above
      const held = heldFor(d.uid);
      if (held && held.health !== 0) continue;   // an EARLIER-beat health roll is live → fall through to snap
      cancelRollForUid(d.uid);                   // clear any attack-only hold so the cue owns the counter
      if (whip) owe(d.uid, { attack: 0, health: -d.health }, [{ at: Math.max(1, needleIn(d.uid)), attack: 0, health: d.health }], WALL); // down as its needle lands
      else holdStat(d.uid, { health: -d.health }, { origin: 'cue', startAt: raked.get(d.uid) ?? 0, rollMs: dmgRollMs });
      rolledDown.add(d.uid);
    }
    for (let i = beat.start; i < beat.end; i++) {
      const e = events[i];
      if (e?.type === 'dmg' && !rolledDown.has(e.target)) cancelRollForUid(e.target);
    }
    // `seekNonce`: this is the ONLY installer of these holds, and it's what makes a same-beat re-seek re-run
    // this effect at all (`beatIdx` alone wouldn't change). `frame` can't stand in — it is memoised on
    // `processedEnd`/`beatStart`, both derived from `beatIdx`, so it too is unchanged by a same-index
    // re-seek. Without `seekNonce` the badge shows the POST-buff number for the whole replayed beat instead
    // of holding pre-buff and rolling up at the tendril — the up-then-down-then-up artifact this effect
    // exists to kill.
  }), [active, beatIdx, seekNonce, beats, events, frame, cancelRollForUid, rakeBeat]);

  // ── Summon HOLDS, installed in the same pre-paint window and for the same reason ───────────────────────
  //
  // A Rally's summon is committed to the frame the instant its moment becomes current, which puts the cub on
  // the board ahead of the effect that procced it (owner report 2026-08-05, Echohorn Rallying a Manasaber:
  // "the cubs come out immediately, before the timing of the effect"). `fx/summonHold.ts` withholds them from
  // the RENDERED board and the `rallyFx` cue releases each proc's litter as its own sparkle lands.
  //
  // A LAYOUT effect for the identical reason the buff holds above are one: `runMomentCues` runs post-paint,
  // so holding there would paint the cub, remove it, then bring it back — that artifact, one layer over.
  //
  // Cleared wholesale first, so a hold whose release timer was lost (a skip, a seek, a mid-flight speed
  // change) can never outlive its beat and strand a live minion off the board. The module's TTL is the
  // backstop for a replay that stops re-rendering entirely; this is the ordinary path.
  useLayoutEffect(() => perfMonitor.measure('choreo:step', () => {
    releaseAllSummons();
    if (!active || beatIdx === 0) return;
    const beat = beats[beatIdx - 1];
    if (!beat) return;
    for (const uid of rallyDeliveredUids(beat, { events, cardIds })) holdSummon(uid);
    // Errand Fiend (and any unit that summons on its OWN attack): withhold the attacker's own on-attack summons
    // and reveal them a short lead later, so the Imps slide in just after the swing instead of snapping onto the
    // board at wind-up start (owner ask 2026-08-07). Triggered by "summons on its own attack" (`source ===
    // attacker`), NOT the RL keyword — a card's "Rally: summon…" is an onAttack EFFECT and carries no RL keyword
    // (Errand Fiend's keywords are just `['W']`), so an RL gate here never fired. The reveal rides a speed-scaled
    // timer cleared on the next beat/seek; the summon-hold TTL is the fail-open backstop if it is ever lost.
    let impReveal: number | undefined;
    if (beat.kind === 'attackExchange' && beat.primary.type === 'attack') {
      const impUids = attackSummonUids(beat, events, beat.primary.attacker);
      if (impUids.length) {
        for (const uid of impUids) holdSummon(uid);
        const speed = combatSpeedRef.current > 0 ? combatSpeedRef.current : 1;
        impReveal = window.setTimeout(() => releaseSummons(impUids), IMP_SUMMON_LEAD_MS / speed);
      }
    }
    return () => { if (impReveal !== undefined) clearTimeout(impReveal); };
  }), [active, beatIdx, seekNonce, beats, events, cardIds]);

  // The board as it should be DRAWN: `frame` minus anything an effect is still holding back. Kept separate
  // from `frame` rather than filtered in place because `frame` is the TRUTH — the loss-damage tally counts
  // survivors off it, and a withheld cub is a live minion that simply hasn't been revealed yet.
  const summonHeldV = useSyncExternalStore(subscribeSummonHolds, summonHoldVersion, summonHoldVersion);
  const visibleFrame = useMemo(() => {
    // `summonHeldV` is the dep that matters (a release must re-render); referenced so it isn't dropped as
    // unused. The `anySummonHeld` fast path means every fight without a bound Rally returns `frame` BY
    // IDENTITY, so this costs one property read per beat and allocates nothing.
    void summonHeldV;
    if (!anySummonHeld()) return frame;
    return { player: frame.player.filter((u) => !isSummonHeld(u.uid)), enemy: frame.enemy.filter((u) => !isSummonHeld(u.uid)) };
  }, [frame, summonHeldV]);

  // ── SUMMONED FROM HAND (owner ask 2026-10-23, R-HANDSUMMON-FX-01) ─────────────────────────────────────────────
  // A body that came out of the hand (a Spirit's hand-summon: `fromHandUid`; Rune of the Waking Reserve) gets the
  // summon-from-hand effect (its hand card lifts, a light drops into the slot) the moment it is DRAWN — when it enters `visibleFrame`, so a Rally summon that
  // `summonHold` withholds flies when its sparkle releases it, not at moment start. A LAYOUT effect: the body is
  // hidden on its first painted frame. Presentation only; nothing about the beat or its order moves. A seek or a
  // Skip (beat jumped, turbo) records what is drawn without flying anything.
  const handOrigins = useMemo(
    () => (active ? combatHandSummonOrigins(events, useGame.getState().run.hand) : new Map<string, string>()),
    [active, events],
  );
  // The FOE's hand-summons fly from its face-down hand (R-OPP-HAND-01): `OpponentHand` registers the 'enemy' source.
  const enemyHandOrigins = useMemo(
    () => (active ? combatHandSummonOrigins(events, foeHandMinions(), 'enemy') : new Map<string, string>()),
    [active, events],
  );
  const handFlightSeenRef = useRef<{ uids: Set<string>; beat: number } | null>(null);
  // Bodies seen WITHHELD: their beat already rang the summon sound, so their landing does not ring it again.
  const handHeldSeenRef = useRef<Set<string>>(new Set());
  useLayoutEffect(() => {
    if (!active || (handOrigins.size === 0 && enemyHandOrigins.size === 0)) { handFlightSeenRef.current = null; handHeldSeenRef.current.clear(); return; }
    const prev = handFlightSeenRef.current;
    // A body the summon-hold layout effect (declared above, so it already ran for this commit) has just withheld is
    // NOT drawn: the re-render it scheduled removes it before paint. It flies when the hold releases it.
    // Keyed per side ('p:' / 'e:'): the two boards come from different runs, so their uids can coincide.
    const drawn = new Set<string>();
    for (const u of visibleFrame.player) {
      if (!isSummonHeld(u.uid)) drawn.add(`p:${u.uid}`);
      else if (handOrigins.has(u.uid)) handHeldSeenRef.current.add(u.uid);
    }
    for (const u of visibleFrame.enemy) {
      if (!isSummonHeld(u.uid)) drawn.add(`e:${u.uid}`);
      else if (enemyHandOrigins.has(u.uid)) handHeldSeenRef.current.add(u.uid);
    }
    handFlightSeenRef.current = { uids: drawn, beat: beatIdx };
    if (!prev) return;
    const stepped = beatIdx === prev.beat || beatIdx === prev.beat + 1;
    if (!stepped || turbo) return;
    const flights: HandSummonFlight[] = [];
    for (const u of visibleFrame.player) {
      if (prev.uids.has(`p:${u.uid}`) || !drawn.has(`p:${u.uid}`)) continue;
      const handUid = handOrigins.get(u.uid);
      if (handUid) flights.push({ handUid, boardUid: u.uid, cardId: u.cardId });
    }
    for (const u of visibleFrame.enemy) {
      if (prev.uids.has(`e:${u.uid}`) || !drawn.has(`e:${u.uid}`)) continue;
      const handUid = enemyHandOrigins.get(u.uid);
      if (handUid) flights.push({ handUid, boardUid: u.uid, cardId: u.cardId, side: 'enemy' });
    }
    const heldSeen = handHeldSeenRef.current;
    launchHandSummonFlights(flights, findEl, { speed: combatSpeedRef.current, ownSound: (f) => !heldSeen.has(f.boardUid) });
  }, [active, handOrigins, enemyHandOrigins, visibleFrame, beatIdx, turbo, findEl]);

  // ── EVERY OTHER SUMMON (R-FX-SUMMON-DRAWN-01) ── a body a `summon` put on either board has its frame drawn in light the moment
  // it is DRAWN (a withheld one, when it is let go), whichever beat carried it. One that came back (a Rise, a Rebirth), flew in with
  // a Duos teammate or came out of a hand has its own arrival. Declared after the hand's, so those are already in flight here.
  const summonedKeys = useMemo(() => {
    const s = new Set<string>();
    if (active) for (const e of events) if (e.type === 'summon') s.add(`${e.side === 'player' ? 'p' : 'e'}:${e.minion.uid}`);
    return s;
  }, [active, events]);
  const summonSeenRef = useRef<{ keys: Set<string>; beat: number; events: readonly CombatEvent[] } | null>(null);
  useLayoutEffect(() => {
    if (!active || summonedKeys.size === 0) { summonSeenRef.current = null; return; }
    const prev = summonSeenRef.current?.events === events ? summonSeenRef.current : null;
    const seen = prev?.keys ?? new Set<string>(), fresh: { uid: string; cardId: string; tribe: Tribe; tribe2?: Tribe | undefined }[] = [];
    for (const [k, row] of [['p', visibleFrame.player], ['e', visibleFrame.enemy]] as const) for (const u of row) {
      const key = `${k}:${u.uid}`;
      if (!summonedKeys.has(key) || seen.has(key) || isSummonHeld(u.uid)) continue;
      seen.add(key);
      fresh.push(u);
    }
    const stepped = !!prev && (beatIdx === prev.beat || beatIdx === prev.beat + 1);
    summonSeenRef.current = { keys: seen, beat: beatIdx, events };
    if (!stepped || turbo || fresh.length === 0) return;
    const speed = combatSpeedRef.current;
    const took = playSummons(fresh.filter((u) => !isHandSummonInFlight(u.uid)).map((u) => ({ uid: u.uid, el: findEl(u.uid), cardId: u.cardId, tribe: u.tribe, tribe2: u.tribe2 })), speed);
    if (took > 0) consequenceLedgerRef.current.note(performance.now(), summonReadMs(took, speed));
  }, [active, events, summonedKeys, visibleFrame, beatIdx, turbo, findEl]);

  // Enemy minions killed so far (deaths landed up to the current beat) — Cassen's Collision counter ticks
  // up live in combat off this; settleCombat banks the same total at the end.
  // (Continued beat by beat, like every running readout here: `choreo/prefixFold.ts`.)
  const enemyDeaths = useMemo(() => foldEnemyDeaths(events, processedEnd, undefined), [events, processedEnd, foldEnemyDeaths]);

  // Run-buff gains telegraphed so far this fight (spell power, max Gold) — folded into the live Buffs window so
  // it ticks up in sync with the replay, then settles into the run state at combat end. Same up-to-the-beat
  // accumulation as `enemyDeaths`.
  // (Every fold below is handed on through `useStableValue`: the SAME reference until its content moves, so a beat
  // that changed nothing in it writes nothing to the store and re-renders nothing that reads it.)
  const combatBuffs = useStableValue(useMemo(() => foldBuffs(events, processedEnd, undefined), [events, processedEnd, foldBuffs]));

  // The four display-only PREVIEW counters, folded the same way and for the same reason (review 2026-09-22):
  // escalation, spells cast, friendly deaths, Blade Mastery attacks. Derived from the log rather than bumped
  // per event, so a skip, a scrub and a resumed save all land on the number settle banks. Recruit publishes
  // these into run state, where the card-text and hero-pill chains read them.
  const combatPreviews = useStableValue(useMemo(() => foldPreviews(events, processedEnd, undefined), [events, processedEnd, foldPreviews]));

  // Combat quest progress landed so far this fight — for the quest panel to LIVE-TICK. Counts the engine's
  // step-tagged `playerQuestEvents` up to the current step (= the last processed event's step), so it agrees
  // exactly with the settled tally. Same shape as `playerQuestTally` (total + by-tribe per kind).
  const questDeltaRaw = useMemo(() => {
    // The log half (friendly damage, the Ancient flags, friendly deaths): a continued fold of the events played so far.
    const d = foldQuestEvents(events, combat ? processedEnd : 0, combat?.initial.player);
    const qe = combat?.playerQuestEvents;
    if (!qe || processedEnd <= 0) return d;
    const curStep = events[processedEnd - 1]?.step ?? Infinity;
    for (const e of qe) {
      if (e.step > curStep) continue; // not replayed yet
      d[e.kind] += 1;
      if (e.kind !== 'deathrattle' && e.kind !== 'friendlyDeath' && e.kind !== 'rally' && e.kind !== 'summonImp' && e.kind !== 'slaughterKeyword') { // these carry no tribe breakdown
        const by = e.kind === 'attack' ? d.attackByTribe : e.kind === 'summonCombat' ? d.summonCombatByTribe : d.slaughterByTribe;
        for (const t of e.tribes) by[t] = (by[t] ?? 0) + 1;
      }
    }
    return d;
  }, [combat, events, processedEnd, foldQuestEvents]);
  const questDelta = useStableValue(questDeltaRaw);

  // Quest/rune badges whose COMBAT effect has fired so far this fight (player side): each `questTrigger` event's
  // `flag` resolves to its badge id (via content). The node glows the moment its trigger is REPLAYED (up-to-the-
  // beat, like questDelta), so the player sees e.g. The Bone Throne's Avenge actually go off. Cosmetic only.
  const triggeredQuests = useStableValue(useMemo(
    () => triggerCounts(events, processedEnd, beatIdxIsStale),
    [events, processedEnd, beatIdxIsStale],
  ));

  // Each side's RUNE PROGRESS so far this fight (R-RUNE-LIVE-TEXT-01): its rune triggers (by flag) and its friendly
  // deaths, up to the replayed step, so a self-improving rune's text ticks in real time on both sides. Each is keyed on
  // its CONTENT, so the store (and the badges reading it) only re-render on a beat where a rune actually moved, never
  // on every beat of the fight (performance.md: keep per-beat props referentially stable).
  const playerRuneRaw = useMemo(
    () => runeProgress(events, processedEnd, beatIdxIsStale, 'player', combat?.playerQuestEvents),
    [combat, events, processedEnd, beatIdxIsStale],
  );
  const enemyRuneRaw = useMemo(
    () => runeProgress(events, processedEnd, beatIdxIsStale, 'enemy', combat?.enemyCarry?.questEvents),
    [combat, events, processedEnd, beatIdxIsStale],
  );
  const playerRuneKey = runeProgressKey(playerRuneRaw);
  const enemyRuneKey = runeProgressKey(enemyRuneRaw);
  const playerRuneProgress = useMemo(() => playerRuneRaw, [playerRuneKey]);
  const enemyRuneProgress = useMemo(() => enemyRuneRaw, [enemyRuneKey]);

  // Quests that COMPLETED mid-combat so far this fight (player side): each `questComplete` event's questId, up to
  // the replayed beat. The quest node doesn't exist in the badge row yet (it only settles as `completed` after
  // the replay), so the QuestBadges row renders + pulses these live off this set — the reward "lights up" the
  // instant its objective crosses, matching the effect (Feeding Line etc.) that just went live in the fight.
  const completedQuests = useStableValue(useMemo(() => {
    if (processedEnd <= 0) return [] as string[];
    const curStep = events[processedEnd - 1]?.step ?? Infinity;
    const ids: string[] = [];
    for (const { e } of eventsOfType(events, 'questComplete')) { // by STEP, so not a prefix: the fight's completions only
      if (e.side === 'player' && (e.step ?? 0) <= curStep) ids.push(e.questId);
    }
    return ids;
  }, [events, processedEnd]));

  // Death reflow is CSS-driven (see `.unit.dying` / `.unit.summoned` in styles.css): the dying unit
  // collapses its own flex slot AS it plays its death pop, so the survivors glide in simultaneously
  // (one smooth phase) instead of waiting a beat and then sliding. CSS flex animates the neighbours for
  // free, and — unlike a JS FLIP — it composes cleanly with the GSAP lunge (layout vs transform).

  const currentBeat = beatIdx > 0 ? beats[beatIdx - 1] : undefined;
  const anims: Record<string, string> = {};
  if (currentBeat) {
    // A Rise ATTACKER dying to retaliation gets `returning` too: the fade DELAYS while GSAP pulls the unit
    // back to its slot (see the pull-back in the layout effect), so it dies in place, not mid-lunge.
    const impactAtk = attackerOfImpact(beats, beatIdx - 1);
    // R-COMBAT-SLOT-HOLD-01: a death that ends in a summon holds its slot, and that summon takes it over in place.
    const cleaver = (uid: string): boolean => {
      const u = frame.player.find((x) => x.uid === uid) ?? frame.enemy.find((x) => x.uid === uid);
      return !!u?.keywords.includes('C') || !!CARD_INDEX[cardIds.get(uid) ?? '']?.keywords?.includes('C');
    };
    const held = slotSummonsOf(events).size > 0 ? heldSlots(events, cleaver) : null;
    for (let i = currentBeat.start; i < currentBeat.end; i++) {
      for (const [uid, cls] of Object.entries(animFor(events[i]))) {
        if (cls === 'sccast' && midSwingRally(currentBeat, events, i)) continue;
        // The venom-spent flourish lands first in its beat; don't let the poisoner's same-beat
        // retaliation `struck` clobber it. A death still wins (the demise reads over the flourish).
        if (anims[uid] === 'venomspent' && cls.startsWith('struck')) continue;
        // A unit SUMMONED this beat keeps its arrival entrance (`summonpop`) against a same-beat soft
        // overlay: Errand Fiend summons an Imp AND buffs your Imps in one swing, so the fresh Imp's uid gets
        // both a `summon` and a `buff` anim — and a unit can't pulse a buff before it has even appeared. The
        // summon wins regardless of event order (it either survives this guard or overwrites below). Death is
        // exempt (`cls === 'dying'` falls through to the demise block), so a summoned-then-killed unit still
        // reads its death rather than its arrival.
        if (anims[uid]?.startsWith('summoned') && cls !== 'dying') continue;
        // A Rise body dies SOFT — `dying rising` fades it in place (no bounce/spin/slot collapse; see
        // styles.css) since its spirit bursts over it and the body re-forms in that same slot next beat.
        if (cls === 'dying') {
          // A big kill rings out first (R-HIT-CLATTER-01): the body keeps what it wears until the wait is over.
          if (currentBeat.deathWaitMs && deathsPlayed !== beatIdx && uid !== impactAtk) continue;
          const u = frame.player.find((x) => x.uid === uid) ?? frame.enemy.find((x) => x.uid === uid);
          // A Rise AND a Rebirth death both carry `rise: true` (the body returns): both fade soft in place, so the
          // two keywords share Rise's beat style (owner 2026-09-26). The keyword check stays for older logs.
          const ev = events[i];
          if ((ev?.type === 'death' && ev.rise) || u?.keywords.includes('R')) {
            anims[uid] = uid === impactAtk ? 'dying rising returning' : 'dying rising';
          } else if (CARD_INDEX[cardIds.get(uid) ?? '']?.effects?.some(isEchoEffect)) {
            // Deathrattle: fade the card IN PLACE (no bounce) under the skull burst. A Deathrattle ATTACKER
            // that died mid-lunge also gets `returning` — the fade DELAYS while GSAP pulls it home, so the
            // skull pops in its OWN slot (fired at `landed`), not mid-flight.
            const base = uid === impactAtk ? 'dying dr returning' : 'dying dr';
            // A launchOnDeath sprayer (Fel Spikes) keeps spraying for SECONDS after it dies. `holdecho` cancels
            // its slot-collapse (the card still fades) so the survivors don't slide into the gap and then reverse
            // when its ghost re-holds the slot — they wait, and reflow ONCE when the ghost is finally dropped
            // after the last volley (owner report 2026-08-21).
            const echoB = echoSprayBinding(cardIds.get(uid));
            anims[uid] = echoB?.launchOnDeath && echoWaves(events, uid, i).length > 0 ? `${base} holdecho` : base;
          } else if (uid === impactAtk) {
            // A PLAIN attacker (no Rise, no Deathrattle — e.g. a reborn unit's true death) that died mid-lunge:
            // `dying returning` delays the collapse + pop until GSAP has pulled it home (see styles.css), so it
            // dies in its OWN slot, not mid-flight. A plain DEFENDER death keeps the immediate in-place collapse.
            anims[uid] = 'dying returning';
          } else {
            anims[uid] = cls;
          }
          // R-COMBAT-SLOT-HOLD-01: a summon will land in this body's place, so its slot never closes (styles.css).
          // Only when that summon lands in a LATER beat: a death and its own summon in the same beat close and open
          // together, or the row is a slot too wide for the beat and snaps.
          const pair = held?.byDead.get(uid);
          const calledBack = (lastEchoAgainOf(events).get(uid) ?? -1) >= currentBeat.end && !slotSummonsOf(events).has(uid); // R-SYLUS-ECHO-AGAIN-01
          if ((calledBack || (pair?.death === i && pair.summon >= currentBeat.end)) && !anims[uid]!.includes('rising') && !anims[uid]!.includes('holdecho')) anims[uid] += ' holdslot';
          // …nor a fallen Grim's, until his mask has risen out of it and broken (R-GRIM-SKULL-01).
          // (and Jensen & Fi's, until their dynamite has gone off: R-JENSEN-GIFT-01)
          else if ((echoOfDeath(grimFires, i) || giftOfDeath(gifts, i)) && !anims[uid]!.includes('rising')) anims[uid] += ' holdslot';
          // …nor a fallen Dawnclaw's, while its spirit calls (R-DAWNCLAW-WRAP-01).
          else if (callingDeaths(events).has(i) && !anims[uid]!.includes('rising')) anims[uid] += ' holdslot';
          continue;
        }
        const heldDeath = cls === 'summoned' ? held?.bySummon.get(i) : undefined;
        anims[uid] = heldDeath !== undefined && heldDeath < currentBeat.start ? 'summoned inslot' : cls;
      }
    }
  }

  // The attacker's motion is run by GSAP in the layout effect above; here we just apply its glow class.
  // Worked out from the beat, so a beat is one render and not two; the effect corrects it when a body was not on screen.
  // ONE BEAT STILL TAKES TWO: a lunging body (this beat's or the last one's) that also falls or arrives on it. Its class
  // moves its box or marks it `dying`, and the beat's effects read both, so they must find it as they always have: still
  // wearing the last beat's class. The effect then puts the real one on, before the paint.
  const swingUid = currentBeat?.primary.type === 'attack' ? currentBeat.primary.attacker : null;
  const lungedUid = lungeRef.current;
  const readByEffects = [swingUid, lungedUid].some((uid) => uid !== null && !standsStill(anims[uid]));
  const lungeUid = lungeFix && lungeFix.beat === currentBeat ? lungeFix.uid : readByEffects ? lungedUid : swingUid;
  lungeDrawnRef.current = lungeUid;
  // Cleave used to add a second `cleaving` class here (a white glare bar swiped across the ATTACKER). Retired
  // 2026-07-21: the keyword's read is now the hit-stop plus the red claw rake on the TARGET, and the two were
  // competing cues on the same swing. Every attacker gets the same glow class again.
  if (lungeUid) anims[lungeUid] = 'attacking';

  // ── ANIMATIONS OUTLIVE THEIR BEAT (R-COMBAT-ANIM-LIFETIME-01, combat smoothness 2026-12-01) ─────────────────────────
  // An anim class lives for ONE beat, and a dying body is dropped from the frame the beat after its death. When the next
  // beat comes sooner than the CSS animation (a summon riding the death at the overlap gap, the auto-ramp late in a
  // fight), the animation was cut: a death's slot vanished mid-collapse and the row snapped 40 to 50px, a summon's
  // slot stopped opening and snapped wide, a Rise return's pop was cut by its own next swing. Two time-based holds fix
  // it without touching the beat clock:
  //   - a DYING body dropped while its collapse is still running LINGERS (same element, same class, so the animation
  //     simply continues) at its old place in the row until it ends;
  //   - an ENTRANCE (`summoned`, `reborn`) keeps its class token through later beats until its animation is done.
  // Durations mirror styles.css as an upper bound (never shorter than the 1x length). A seek, a Skip, a turbo or the end
  // of the fight drops everything held.
  const lifeRef = useRef<{
    key: unknown; beat: number; prev: { player: UnitFrame[]; enemy: UnitFrame[] } | null;
    dying: Map<string, { cls: string; until: number }>;
    entrance: Map<string, { tok: string; until: number; beat: number }>;
    linger: Map<string, { u: UnitFrame; side: 'player' | 'enemy'; cls: string; until: number; before: string | null }>;
  }>({ key: null, beat: -1, prev: null, dying: new Map(), entrance: new Map(), linger: new Map() });
  const [, setLifeTick] = useState(0);
  const life = lifeRef.current;
  const lifeNow = typeof performance !== 'undefined' ? performance.now() : 0;
  if (life.key !== combat || beatIdx < life.beat || done || turbo !== null) {
    life.key = combat; life.prev = null; life.dying.clear(); life.entrance.clear(); life.linger.clear();
  }
  life.beat = beatIdx;
  let entranceEnd = Infinity; // when the next entrance kept past its own beat is done
  let shownFrame = visibleFrame;
  if (!done && turbo === null) {
    // An UPPER bound on each animation's length: the speed it was stamped with can lag the live one, and holding a
    // class or a collapsed body a little past its end changes nothing on screen, while dropping it early is the cut.
    const spd = Math.min(1, liveCombatSpeed() || 1);
    for (const [uid, cls] of Object.entries(anims)) {
      if (cls.startsWith('dying')) {
        const rec = life.dying.get(uid);
        if (!rec || rec.cls !== cls) life.dying.set(uid, { cls, until: lifeNow + dyingCollapseMs(cls) / spd });
      }
      const tok = entranceToken(cls);
      const was = life.entrance.get(uid);
      // Once per beat: a render later in the same beat must not start a finished entrance's time again.
      if (tok && (!was || (was.until <= lifeNow && was.beat !== beatIdx))) life.entrance.set(uid, { tok, until: lifeNow + entranceMs(tok, spd), beat: beatIdx });
    }
    // An entrance still playing keeps its token through this beat's class (never over a death).
    for (const [uid, e] of life.entrance) {
      const cur = anims[uid];
      if (e.until <= lifeNow) { if (e.beat !== beatIdx) life.entrance.delete(uid); continue; }
      if (cur?.startsWith('dying')) { life.entrance.delete(uid); continue; }
      if (!cur || !cur.split(' ').includes(e.tok.split(' ')[0]!)) {
        anims[uid] = cur ? `${cur} ${e.tok}` : e.tok;
        entranceEnd = Math.min(entranceEnd, e.until);
      }
    }
    // A dying body the frame has just dropped, while its slot is still closing, lingers.
    if (life.prev) {
      for (const side of ['player', 'enemy'] as const) {
        const now = new Set(visibleFrame[side].map((u) => u.uid));
        const prevSide = life.prev[side];
        prevSide.forEach((u, i) => {
          if (now.has(u.uid) || life.linger.has(u.uid) || u.ghost) return;
          const d = life.dying.get(u.uid);
          if (!d || d.until <= lifeNow || dyingCollapseMs(d.cls) === 0) return;
          let before: string | null = null;
          for (let j = i + 1; j < prevSide.length; j++) if (now.has(prevSide[j]!.uid)) { before = prevSide[j]!.uid; break; }
          life.linger.set(u.uid, { u, side, cls: d.cls, until: d.until, before });
        });
      }
    }
    for (const [uid, l] of life.linger) if (l.until <= lifeNow || visibleFrame[l.side].some((u) => u.uid === uid)) life.linger.delete(uid);
    if (life.linger.size > 0) {
      const add = (side: 'player' | 'enemy'): UnitFrame[] => {
        const out = [...visibleFrame[side]];
        for (const l of life.linger.values()) {
          if (l.side !== side) continue;
          const at = l.before ? out.findIndex((u) => u.uid === l.before) : -1;
          out.splice(at >= 0 ? at : out.length, 0, l.u);
          anims[l.u.uid] = l.cls;
        }
        return out;
      };
      shownFrame = { player: add('player'), enemy: add('enemy') };
    }
  }
  life.prev = shownFrame;
  // (an entrance's end too: no number or shake re-renders the screen any more, so nothing else would drop its class on time)
  const nextLifeEnd = Math.min(entranceEnd, ...[...life.linger.values()].map((l) => l.until));
  useEffect(() => {
    if (!Number.isFinite(nextLifeEnd)) return;
    const id = window.setTimeout(() => setLifeTick((n) => n + 1), Math.max(0, nextLifeEnd - performance.now()) + 20);
    return () => window.clearTimeout(id);
  }, [nextLifeEnd]);


  let log = 'The boards take their positions…';
  for (let i = processedEnd - 1; i >= 0; i--) {
    const line = narrate(events[i]!, names);
    if (line) { log = line; break; }
  }
  // Floats are handed back as ONE flat list for the board-level overlay to render. There used to be a
  // per-uid bucketing memo here, because each float was a child of its own `<Unit>` and the memoized Unit
  // needed a stable array reference per uid to avoid re-rendering the whole board every beat. Now that a
  // float is board-level DOM, the unit never re-renders for a float at all — the bucketing Map (rebuilt on
  // every float spawn AND every expiry) went with it, and only the small overlay list reconciles.
  const fullLog = useMemo(
    () => events.map((e) => narrateLog(e, names)).filter((l): l is { text: string; kind: string } => l !== null),
    [events, names],
  );
  const procs = useMemo(() => procReport(events, names), [events, names]);
  /* Cards granted to the hand by combat effects (Arcane Weaver → Spirit Fire, a Deathrattle's Patch Job) —
     see `grantsShownThrough` for the beat window and why it is the beat ON SCREEN.

     Gated on `active`, which is false through the shop-closing intro. The hook persists across fights and
     `beatIdx` is reset in an effect, so on the first commit of a new combat it still holds the PREVIOUS
     fight's value — usually past the new `beats` array, where the `?? events.length` fallback means "the
     replay is done" and hands back EVERY grant at once. That painted the whole fight's grants into the hand
     for one frame the instant you pressed Start Combat, coalesce and all, before the reset wiped them (owner
     clip 2026-07-27). `active` only turns true after the intro, by which point the reset has landed. */
  const handGrantsShown = useStableValue(useMemo(
    () => (active ? grantsShownThrough(events, beats, beatIdx, ownHand) : EMPTY_GRANTS),
    [active, beatIdx, beats, events, ownHand],
  ));
  const handSummonedShown = useStableValue(useMemo(
    // The hand card greys the moment its body is DRAWN (as its copy lifts away), not while a hold still withholds it.
    () => (active ? handSummonedShownThrough(events, beats, beatIdx, (uid) => summonHeldV >= 0 && isSummonHeld(uid)) : EMPTY_HAND_SUMMONED),
    [active, events, beats, beatIdx, summonHeldV],
  ));
  const enemyHandSummonedShown = useStableValue(useMemo(
    () => (active ? handSummonedShownThrough(events, beats, beatIdx, (uid) => summonHeldV >= 0 && isSummonHeld(uid), 'enemy') : EMPTY_HAND_SUMMONED),
    [active, events, beats, beatIdx, summonHeldV],
  ));
  const handBuffsShown = useStableValue(useMemo(
    () => (active ? handBuffsShownThrough(events, beats, beatIdx, ownHand) : EMPTY_HAND_BUFFS),
    [active, beatIdx, beats, events],
  ));

  return {
    frame, visibleFrame: shownFrame, anims, lungeUid, projectiles, fx, log, fullLog, procs, handGrant, handGrantsShown, handBuffsShown, handSummonedShown, enemyHandSummonedShown,
    triggerUids: triggers,
    rallyPulseUids: rallyPulse,
    watcherPulseUids: watcherPulse,
    framePulseUids: framePulse,
    done, beatIdx, result: combat ? combat.result : null,
    beatCount: beats.length, replayEvents: events, ownHand, processedEnd, enemyDeaths, combatBuffs, combatPreviews, questDelta, triggeredQuests, playerRuneProgress, enemyRuneProgress, completedQuests, skip: () => { settleStats(); setBeatIdx(beats.length); setEndNonce((n) => n + 1); },
    turbo: (onLand?: () => void) => {
      if (turbo) return;
      if (beats.length === 0) { setBeatIdx(beats.length); setEndNonce((n) => n + 1); onLand?.(); return; }
      // Ease down for the deciding hit when it is still ahead; once it has played, run the rest out to the end.
      const decisive = decisiveBeatIndex(beats, events);
      setTurbo({ anchor: beatIdxRef.current < decisive ? decisive : beats.length, onLand });
    },
    turboing: turbo !== null,
    // Clamped here rather than at the call site: an out-of-range seek from a stale moment list (the fight
    // was re-staged while the harness still showed the old one) must land somewhere valid, not wedge the
    // replay past its end. The outer `max` also floors the no-combat case (`beats.length === 0`, where the
    // inner `min` yields -1) at 0 — a negative `beatIdx` would read `beats[beatIdx - 1]` off the front AND
    // slip past every `beatIdx === 0` guard, and `replayComplete` (`beatIdx >= beats.length`) would never
    // become true.
    seekTo: (index: number) => {
      setSeekNonce((n) => n + 1); // here, not in `resetTo` — a fresh combat already changes `combat` identity
      setEndNonce((n) => n + 1);  // …and re-arm the final hold (a zero-beat fight never flips `replayComplete`)
      const to = Math.max(0, Math.min(beats.length - 1, index));
      // A seek back to the TOP is the fight starting over (the Fight Recap's Watch replay), so it drops the Skip
      // like a new fight does (R-SKIP-REWATCH-01). Left latched, a fight Skipped once reported `turboing` for its
      // whole rewatch: the diamond stayed dead and a second Skip was ignored. The speed loop's teardown restores
      // the FX clock and the sound when the dropped Skip was still racing. A seek FORWARD keeps it: that is a
      // spectator catching up to the player's beat mid-Skip.
      if (to === 0) setTurbo(null);
      resetTo(to);
    },
  };
}
