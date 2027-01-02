import { Fragment, Suspense, lazy, memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent, type TransitionEvent as ReactTransitionEvent, type AnimationEvent as ReactAnimationEvent } from 'react';
import { catchPulse, isPassArrival, mateDoor, noteCastRelease, playDrop } from './versus/passLob';
import { duosPassRefusal, notePassRefused, overMateFrame, passariaAimHoldsHand, passOnRelease } from './versus/duosPassUi';
import { useDuosCombat, useDuosCombatSync } from './versus/duosCombat';
import { duosMateRunNow } from './versus/duosMateRun';
import { useShowOpponentCosmetics } from './cosmetics/opponentCosmetics';

/** No mid-fight hand previews (a stable empty list: the hand row is memoized). */
const NO_HAND_PREVIEWS: CardView[] = [];
import { targetPromptFor } from './targetPrompt';
import { CARD_INDEX, CORE_SHARD_INDEX, CORE_SPELL_IDS, MATCHING_CUT, EQUIPMENT_INDEX, QUEST_INDEX, RUNE_INDEX, activeSet } from '@game/content';
import { useBadgeOrder } from './badgeOrder';
import { runBackgroundOdds } from './simWorker/backgroundOdds';
import { prewarmSimWorker } from './simWorker/client';
import { compileTimeline } from './choreographer/compileTimeline';
import { normalizePresentationBatch } from './choreographer/adapters/presentationBatchAdapter';
import { createTimelinePlayer, runTimeline } from './choreographer/livePlayer';
import { legacyEotRepeatPlan, repeatTickFxIntensity } from './choreographer/repeatPacing';
import { presentConsequence, type PresenterContext } from './choreographer/consequencePresenters';
import { clearShopDamage, floatShopDamage, hurryShopDamage, playStrikeVolley } from './shopStrike/strikeFx';
import { strikeTravelMs } from './shopStrike/strikeTravel';
import { isShopStrike, planRunStrikes, planShopStrikes, STRIKE, strikeHits, type StrikePlan } from './shopStrike/strikePlan';
import { launchShopExecuteGiven } from './fx/executeGivenLaunch';
import { launchShopRiseGiven } from './fx/riseGivenLaunch';
import { playedRiseGrants } from './choreo/channels/riseGiven';
import { playedFlurryGrants } from './choreo/channels/flurryGiven';
import { keywordBeamUnits } from './fx/keywordBeamUnits';
import { unitSelector } from './fx/combatAnchors';
import { meltSoldWard, playWardGained } from './fx/wardGivenLaunch';
import { shardsInCore } from './coreFace';
import { SHARD as CORE_SHARD } from './coreShard/coreShardDraw';
import { givesItselfWard } from './choreo/channels/wardGiven';
import { WARD_STAGGER_MS } from './fx/wardSnapClock';
import { KEYWORD_BEAM_GAP_MS, KEYWORD_BEAM_SOUND_MAX, launchKeywordBeam, type BeamKeyword, holdKeywordLook, isBeamKeyword } from './fx/keywordBeam';
import { heroPowerPoint, keywordOriginPoint, runeSlotPoint, shopKeywordOrigin } from './fx/keywordOrigin';
import { clearCastPreviews, fireCastPreviewAt, type CastPreviewSource } from './castPreview';
import { playCastFanOutBuffFx, playGenericCastSound, playMinionSpellCastFx, playRecordedCastFx, playRuneCastBuffFx, playRuneSpellCastFx, playSpellCastFx, runeNodeCentre } from './fx/spellCastFx';
import { shippedBeatConfig } from './choreographer/beatConfig';
import { draftToEngine } from './beatLab/labSchedule';
import type { BeatPolicyOverrides, BeatTimingOverrides } from './beatLab/beatTiming';
import type { CompiledBeat } from './choreographer/timelineTypes';
import type { ConsequenceEvent, Keyword, MinionQuestDef, PresentationBatch, Tribe } from '@game/core';
import { ALE_IDS, canCopy, enchantMul, gildEnchantGain, minionQuestDefOf, spellRefusesTarget } from '@game/core';
import { DRAKKO_ID, isEchoEffect, SYLUS_ID } from '@game/core'; // R-ECHO-WATCHER-01
import { ALE_WATCHER_ID, aleWatcherUids } from './choreo/aleWatcher';

/** Consequence types whose cosmetic cue a QUIET paced repeat tick skips (its stats still land). R-REPEAT-04. */
const QUIET_TICK_SKIPS: ReadonlySet<string> = new Set(['statsChanged', 'spellResolved']);

/**
 * CHOREOGRAPHER PR 4 — opt into the authoritative End-of-Turn player.
 *
 * DEV-only and OFF by default: the legacy projection path still carries FX the new presenters have not
 * inherited yet (Fodder consumes, quest tendrils, weld rings, the Ruby cascade), so flipping the default
 * before those migrate would be a visible regression. Blueprint PR 4 keeps both paths for comparison; PR 5
 * deletes the old one once the side-by-side checklist passes.
 *
 *   localStorage.setItem('ascent.choreo', '1')   // then reload
 */
const CHOREO_EOT = (() => {
  // Opt-OUT, not opt-in (owner sign-off 2026-08-13: "end of turn seems right with the fixes in place").
  // `ascent.choreo = '0'` restores the legacy projection without a rebuild — a rollback valve for a
  // regression found in the wild, kept for one release and removed with the legacy path itself.
  try { return localStorage.getItem('ascent.choreo') !== '0'; } catch { return true; }
})();
/** A RECORDED End of Turn handed to `playEndOfTurnAuthoritative` by the replay viewer (`CombatFrame.eot`): the
 *  batch as it played live, the Lasso records its presenter reads, the replay speed, and the completion hook that
 *  replaces the commit. */
type RecordedEot = {
  batch: PresentationBatch;
  lassoFx: NonNullable<RunState['lassoFx']>;
  speed: number;
  onDone: () => void;
  /** THE WATCH SCREEN: hold the end of the beats (the lock, the projections) until the watched run leaves the shop. */
  hold?: boolean;
};
// Dev-only breadcrumb so it is unambiguous WHICH End-of-Turn path a session is running.
if (import.meta.env.DEV) {
  (window as unknown as { __choreoEot?: boolean }).__choreoEot = CHOREO_EOT;
}
import { relatedCardIds, relatedPickOneIds } from './cardRefs';
import { nextSpellIdsForCard } from './nextSpell';
import { countedGoldSpent, countedGoldSpentThisTurn, runeFxAnchor } from '@game/sim'; // Big Spender: the counted Gold every spend mechanic reads
import { offerBuyStats, openGravePending, ownLedger, UNDEAD_AURA_ROW } from '@game/sim';
import { isRiseHeld } from './fx/riseHold';
import { RISE_GIVEN } from './riseReturn/riseGiven';
import { INDY_MINION_ID, ancientIndyEvery } from '@game/sim'; // Pete × Genesis
import { carnivalCoinLive } from '@game/sim'; // Juggler × Ancients
import { bankedSpellPowerLive } from '@game/sim'; // Spellmaiden's live sale value (Set 2 Epic, 2026-11-23)
import { discoverOfferCard } from '@game/sim'; // the Discover pick preview (R-DISCOVER-PREVIEW-01)
import { isAncientBuffLabel } from '@game/sim'; // Ancient trigger procs (R-FX-ANCIENT-PROC-01)
import { playAncientProcBurst } from './ancientProcFx';
import { type Action, type AleRecruitFx, auraFxTargets, aleHandMagnitude, shopArrivals, passariaTarget, battlecryTargetAllowed, ancientEnchantedSpellCut, grimToastFold, unityAuraFold, EQUIPMENT_FX_ANCHOR, ancientRiseTint, spiritsPlayedThisTurn, anySpellsCastThisTurn, unusedEquipmentCount, shopSpellsBoughtThisTurn, playerOpponent, alignmentsOf, boardHasCelestial, chooseBothActive, chooseBothStateOf, type ChooseBothState, chooseOneNeedsChoice, type CombatOdds, rubyCastCount, giftCastCount, rubyStatBonus, CONFIG, riftDefFor, type RiftDef, hasTier7Access, maxTierFor, conjuredStats, cardBuff, isTribe, defIsTribe, magnetizesTo, magnetizeTargets, endOfTurnRepeats, endOfTurnTicksOf, projectEndOfTurnSteps, questEndOfTurnBeats, sellValueWithBonus, spellDisplayText, chooseOneBranchText, spellAttackBonusLive, spellHealthBonusLive, spellEscalationLive, squirlScoutBuffLive, conductorBuffLive, orchestralImprovesLive, spellCasts, runeExtraCasts, spellCostReduction, implosionCasts, dragonflameCasts, heldOfferPrice, offerBuyPrice, dominantBoardTribe, effectiveTargetTribe, upgradeCostOf, nextRefreshCostOf, poolOf, type RunState, type ShopCard, type CardBuff, type BoardCard, type BoardSnapshot, gildCopiesNeeded, activePowers, ancientPairingHeroId, runeStacksOf, starformSpellAimsToken, runLossCap, equipmentUsesLeft, selectedEquipmentDef, equipmentAimLegal, runTallyFor } from '@game/sim';
import { createPortal, flushSync } from 'react-dom';
import { setCardId, setCardStats, toggleCardKeyword, setEnemyStats, setEnemyCardId, toggleEnemyKeyword, toggleEnemyGolden, removeEnemy, foeSnapshotOf } from './sandboxEdit';
import { UnitEditor } from './UnitEditor';
import { Card, type CardView } from './Card';
import { equipmentBranchArtFor } from './art';
import { SharpImg } from './SharpImg';
import { MinionSkins, heroPortrait, opponentSkins, seatCosmetics, useCombatFoeSkins, useOpponentSkins } from './skins/skins';
import { PortraitFrame, frameIdOf, usePortraitFrame } from './portraitFrame/PortraitFrame';
import { resolvePortraitFrame } from './portraitFrame/portraitFrameConfig';
import { beginDragTrace, cancelDragTrace, endDragTrace, sampleDragTrace } from './replay/dragTrace';
import { CombatFloats, CombatShake } from './CombatFloats';
import { cardViewEqual, stabilizeViewMap, stabilizeRefMap, stabilizeView } from './cardViewEqual';
import { buildShopViews, type ShopViewCacheEntry } from './shopViewCache';
import { boardDropZone, deriveDragDecision, dragDecisionEqual, computeCastingSpell, handDragLines, handMinionCommits, handReleaseKind, NO_DRAG_DECISION, INSERT_FRAC, indexFromSlots, reorderIndexFromSlots, type DragGeo, type DragDecision } from './dragDecision';
import { giverRect, landingSpotOf, leftAt, leftSpotOf, noteSoldSpot } from './landingSpot';
import { LIVE_DRAG } from './liveDrag';
import { dragStore, useDragSlice, type DragSnapshot, type DragState } from './dragStore';
import { QuestCard } from './QuestCard';
import { RuneforgeDialog } from './runeforgeEntrance/RuneforgeDialog';
import { DiscoverDialog, EntranceOverlay, OfferSheen } from './discoverEntrance/DiscoverDialog';
import { OfferBanner } from './discoverEntrance/OfferBanner';
import { DiscoverPeekToggle } from './discoverEntrance/DiscoverPeekToggle';
import { chooseOneSourceName } from './discoverEntrance/offerSource';
import { powerOccasion, powerOfferCards, powerOfferSource } from './discoverEntrance/powerOffer';
import { discoverOccasion } from './discoverEntrance/useOfferEntrance';
import { prefersReducedMotion } from './discoverEntrance/entrance';
import { RuneLockIn, type RuneLockInCard } from './RuneLockIn';
import { captureRuneLockIn } from './runeLockInCapture';
import { getRuneLockInConfig, stretchLockIn } from './runeLockInConfig';
import { FightRecap } from './FightRecap';
import { equipmentViewsFor, optionRefViews, provideRefViewBuilders } from './refViews';
import { instView, liveCardText, playsAsSpell, rolledFormOf, tribeFace, type LiveTextParams, type SellTextState } from './instView';
import { grantedTriggersOfBoard } from './grantedTriggers';
import { completesTriple, discoverTriples } from './tripleHint';
import { clearAllHandBuffs, diffHandBuffs, fireHandBuff, fireHandBuffOnHandRubies, spellScalesWithSpellPower } from './handBuffFx';
import { fireSpellBuff } from './spellEdge/spellBuffFx';
import { canSpellEdge } from './spellEdge/spellEdgeFx';
import { QUICK_STUDY, type ShopCast, studyInShop } from './studyCast/studySource';
import { spellBuffSourceEl } from './spellEdge/spellEdgeSource';
import { canPick, claimPick, expectPick, playPicks } from './pickyChoice/pickyFx';
import { inHandRange } from './ownHandRange';
import { CHOICE_ID, isPicky, pickedGrants, typeCell } from './pickyChoice/pickyPlan';
import { canLantern, playLantern } from './lanternCast/lanternFx';
import { type HandCast, LANTERN_ID, lanternInShop } from './lanternCast/lanternSource';
import { canBook, clapBook } from './bookClap/bookFx';
import { canCoins, type CoinPay, isGoldenAle, printedGold } from './aleSigns/coinFx';
import { playGoldFountain } from './goldFountain/fountainFx';
import { holdGold } from './aleSigns/goldHold';
import { clapAt, gainsOf, isFrontToBack, strengthOf } from './bookClap/bookTiming';
import { canFist, claimCard, clearFists, expectCard, oweCards, slam } from './aleFist/fistFx';
import { handMoved } from './aleFist/handFlight';
import { ALE_ID, aleGrants, castsInTurn, giftsOf, landsAt, shopKey } from './aleFist/fistPlan';
import { heldBooks } from './bookClap/heldBooks';
import { canSword, raiseSword } from './bloodyAle/swordFx';
import { landWithSwords } from './bloodyAle/swordNumber';
import { comingOf, type Gain, isBloodyAle, SWORD, SWORD_AGAIN, swordSteps } from './bloodyAle/swordTiming';
import { canRise, riseCard } from './championAle/riseFx';
import { castStarts, isChampionsAle, KNOCK_MS, RISE } from './championAle/riseTiming';
import { canShield, flyShields, pourAlone, type ShieldAsk } from './aleShield/shieldFx';
import { landWithShields, type ShieldHit } from './aleShield/shieldNumber';
import { isDefensiveAle, SHIELD, splitCasts } from './aleShield/shieldTiming';
import { clearSwaps, playSwap } from './swapPortal/portalFx';
import { clearSpellEdges } from './spellEdge/spellEdgeFx';
import { HudBar } from './HudBar';
import { LobbyPanel } from './LobbyPanel';
import { TribeFlags } from './TribeFlags';
import { useStableLobby } from './stableLobby';
import { GauntletFoe } from './gauntlet/GauntletFoe';
import { TRIBE_ICON } from './gauntlet/tribeIcon';
import { foePortrait } from './gauntlet/foePortrait';
import { useGoldFuseBreak } from './goldFuseBreak';
import { GOLD_CLOCK_WAITING, goldClockOf, goldClockState, goldClockWaiting, goldTurnClock, practiceClockMult, shopClockInfinite } from './goldClock';
import { CombatOpponent } from './CombatOpponent';
import { OpponentHand } from './OpponentHand';
import { playHeroBlast } from './heroBlast/heroBlast';
import type { HeroAttackHandle } from './heroAttack/options';
import { heroBlastPreviewSpeed } from './heroBlast/heroBlastConfig';
import { playHeroQuake } from './heroQuake/heroQuake';
import { heroQuakePreviewSpeed } from './heroQuake/heroQuakeConfig';
import { playHeroArcana } from './heroArcana/heroArcana';
import { heroArcanaPreviewSpeed } from './heroArcana/heroArcanaConfig';
import { playHeroBlades } from './heroBlades/heroBlades';
import { heroBladesPreviewSpeed } from './heroBlades/heroBladesConfig';
import { playHeroEnraged } from './heroEnraged/heroEnraged';
import { heroEnragedPreviewSpeed } from './heroEnraged/heroEnragedConfig';
import { playHeroPoison } from './heroPoison/heroPoison';
import { playHeroFrost } from './heroFrost/heroFrost';
import { heroFrostPreviewSpeed } from './heroFrost/heroFrostConfig';
import { playHeroHoly } from './heroHoly/heroHoly';
import { heroHolyPreviewSpeed } from './heroHoly/heroHolyConfig';
import { playHeroFire } from './heroFire/heroFire';
import { heroFirePreviewSpeed } from './heroFire/heroFireConfig';
import { playHeroUndead } from './heroUndead/heroUndead';
import { playHeroBeast } from './heroBeast/heroBeast';
import { heroBeastPreviewSpeed } from './heroBeast/heroBeastConfig';
import { playHeroBanana } from './heroBanana/heroBanana';
import { playHeroBleed } from './heroBleed/heroBleed';
import { heroBleedPreviewSpeed } from './heroBleed/heroBleedConfig';
import { playHeroCards } from './heroCards/heroCards';
import { playHeroChess } from './heroChess/heroChess';
import { heroCardsPreviewSpeed } from './heroCards/heroCardsConfig';
import { heroChessPreviewSpeed } from './heroChess/heroChessConfig';
import { playHeroStorm } from './heroStorm/heroStorm';
import { playHeroFireworks } from './heroFireworks/heroFireworks';
import { heroStormPreviewSpeed } from './heroStorm/heroStormConfig';
import { heroFireworksPreviewSpeed } from './heroFireworks/heroFireworksConfig';
import { playHeroCoin } from './heroCoin/heroCoin';
import { heroCoinPreviewSpeed } from './heroCoin/heroCoinConfig';
import { playHeroBoomerang } from './heroBoomerang/heroBoomerang';
import { heroBoomerangPreviewSpeed } from './heroBoomerang/heroBoomerangConfig';
import { playHeroBubble } from './heroBubble/heroBubble';
import { heroBubblePreviewSpeed } from './heroBubble/heroBubbleConfig';
import { playHeroBackstab } from './heroBackstab/heroBackstab';
import { heroBackstabPreviewSpeed } from './heroBackstab/heroBackstabConfig';
import { playHeroBasketball } from './heroBasketball/heroBasketball';
import { heroBasketballPreviewSpeed } from './heroBasketball/heroBasketballConfig';
import { playHeroBaseball } from './heroBaseball/heroBaseball';
import { playHeroCombo } from './heroCombo/heroCombo';
import { playHeroWrestle } from './heroWrestle/heroWrestle';
import { heroBaseballPreviewSpeed } from './heroBaseball/heroBaseballConfig';
import { heroComboPreviewSpeed } from './heroCombo/heroComboConfig';
import { playHeroSoccer } from './heroSoccer/heroSoccer';
import { playHeroPong } from './heroPong/heroPong';
import { heroSoccerPreviewSpeed } from './heroSoccer/heroSoccerConfig';
import { heroPongPreviewSpeed } from './heroPong/heroPongConfig';
import { playHeroVoid } from './heroVoid/heroVoid';
import { playHeroHorizon } from './heroHorizon/heroHorizon';
import { playHeroLode } from './heroLode/heroLode';
import { playHeroPrism } from './heroPrism/heroPrism';
import { playHeroSonic } from './heroSonic/heroSonic';
import { playHeroInk } from './heroInk/heroInk';
import { heroVoidPreviewSpeed } from './heroVoid/heroVoidConfig';
import { heroHorizonPreviewSpeed } from './heroHorizon/heroHorizonConfig';
import { heroLodePreviewSpeed } from './heroLode/heroLodeConfig';
import { heroPrismPreviewSpeed } from './heroPrism/heroPrismConfig';
import { heroSonicPreviewSpeed } from './heroSonic/heroSonicConfig';
import { heroInkPreviewSpeed } from './heroInk/heroInkConfig';
import { playHeroStitch } from './heroStitch/heroStitch';
import { playHeroReaping } from './heroReaping/heroReaping';
import { heroStitchPreviewSpeed } from './heroStitch/heroStitchConfig';
import { heroReapingPreviewSpeed } from './heroReaping/heroReapingConfig';
import { playHeroBulletTime } from './heroBulletTime/heroBulletTime';
import { playHeroStars } from './heroStars/heroStars';
import { playHeroGlass } from './heroGlass/heroGlass';
import { playHeroFold } from './heroFold/heroFold';
import { playHeroWarhost } from './heroWarhost/heroWarhost';
import { heroBulletTimePreviewSpeed } from './heroBulletTime/heroBulletTimeConfig';
import { heroStarsPreviewSpeed } from './heroStars/heroStarsConfig';
import { heroGlassPreviewSpeed } from './heroGlass/heroGlassConfig';
import { heroFoldPreviewSpeed } from './heroFold/heroFoldConfig';
import { heroWarhostPreviewSpeed } from './heroWarhost/heroWarhostConfig';
import { resolveHeroAttackStyle } from './heroBlast/heroAttackStyle';
import { attackerCosmeticOf } from './heroBlast/attackerCosmetic';
import { heroStrikeDamage, heroStrikeKnockout, heroStrikeNumbers } from './heroBlast/heroStrikeDamage';
import { knockoutVariantFor } from './heroAttack/knockoutVariant';
import { tierBadgeAnchor } from './heroAttack/badgeAnchors';
import type { FormationData } from './heroAttack/damageFormation';
import { formationPreviewSpeed } from './heroAttack/formationConfig';
import { playHeroClassic } from './heroAttack/heroClassic';
import { portraitGeometry } from './heroBlast/portraits';
import { holdUntilVersusFight } from './versus/versusHooks';
import { endTurnRefused } from './choreographer/endTurnGate';
import { EndTurnButton } from './EndTurnButton';
import { RiftButton } from './RiftButton';
import { RefreshButton } from './RefreshButton';
import { CombatRoundLabel, combatRound } from './CombatRoundLabel';
import { FreezeButton } from './FreezeButton';
import { SummaryGem } from './SummaryGem';
import { HandMeter } from './HandMeter'; // the hand-room strip under the board frame (owner 2026-12-02)
import { coreOf, handCap, shardPrice } from '@game/sim';
import { Icon } from './Icon';
import { sfx, resumeAudio, beginSkipTurboAudio, stopTurnCharge, turnTickLevel } from './sfx';
import { useBuyoutRefresh } from './buyoutRefreshFx';
import { useShopDeal } from './useShopDeal';
import { useRefreshWarble } from './refreshWarble';
import { warbles } from './refreshWarbleSwitch';
import { castByChoice } from './choiceCast';
import { holdChosen, holdSold, holdSpent, type LookEnd, playSold } from './moveFx/moveFx';
import { isHelpfulDeal, useHelpfulRefreshFx } from './helpfulRefreshFx';
import { presentAction, setActionPresenter, type PresentedAction } from './actionPresenter';
import { observeCombatBoard, observeCombatMoments, observeTurnClock } from './announcer';
import { pixiFx, discoverFx, RUBY_AIM_DEF_ID } from './pixiFx';
import { FxUnderSlot } from './PixiFxLayer';
import { perfMonitor } from './perfMonitor';
import { PerfProfiler } from './perfProfiler';
import { elementAtPoint, readRect } from './layoutRead';
import { createAimRectCache } from './aimRectCache';
import { getSpellPowerFxConfig, floatSpellPowerNumber } from './spellPowerFxConfig';
import { floatRubyPowerNumber, playRubyBuffFx } from './rubyPowerFxConfig';
import { applyWeldWiggle, weldCfgFor, weldLandMs } from './weldFxConfig';
import { waveGapFor, coalesceBuffFxByTarget, getBuffFxConfig } from './buffFxConfig';
import { reformRebirth, reformReborn } from './choreo/channels/aura';
import { useCiaEnchantedFx } from './useCiaEnchantedFx';
import { useOnLoanFx } from './useOnLoanFx';
import { getAimFxConfig } from './aimFxConfig';
import { getInfuseFxConfig } from './infuseFxConfig';
import { playShardStream, SHARD } from './shardStream/shardFx';
import { burnHeld, burnPlace, formCard, holdCard } from './cardForm/formFx';
import { abandonFall, afterFall, armFall, fallLeadMs, grabbed, gripOf, isFalling, isGrabLocked, minionFrameRect, onTouchdown, restingRect, startFall, useFallHold, type HeldMinion } from './freeFall';
import { releaseVelocity } from './freeFallMotion';
import { mergeWhisperFade, planWhisperDissipate, WHISPER_DISSIPATE_MS, type WhisperFadeItem } from './whisperDissipate';
/* THE LASSO BEAM (owner ask 2026-09-22). Stealing a Shop minion throws the owner-authored `lasso` def from
   wherever the steal came FROM — the spell's drop point, Rope Wrangler's medallion, the Equipment slot, the
   rune badge — to the offer it takes, and the card only leaves the Shop (and only reaches the hand) when the
   rope gets there. The hold state machine and its escape hatches live in `lassoHolds.ts`, pinned by a test. */
import { SPELL_HIT } from './moveFx/spellLooks';
import { nextHandSlot } from './handSlot';
import { onlyRubies, rubyStats, type Stats } from './rubyGain';
import { foldLassoHolds, lassoBeamSchedule, lassoCascadeMs, useLassoCascade, LASSO_CONTACT_MS, LASSO_STAGGER_MS, type LassoCascadeHandlers, type LassoSteal } from './lassoHolds';
import { foldShopRefills, pendingRefillSlots } from './choreographer/shopRefillRow';
import type { ProjectedShopRefill } from './choreographer/projection';
import { useEquipBeamCascade, type EquipBeamAnchors } from './equipBeamCascade';
import { equipReach } from './moveFx/gearFx';
import { SHOCK_HIT } from './moveFx/gearLooks';
import { AncientOfferOverlay } from './ancients/AncientOffer';
import { awakeningWaits, useAwakeningHoldsForge } from './ancients/awakeningLeadsForge';
import { pickInScene, useForgeBreak, useForgeBusy, useForgeStage } from './runeforgeBreak/useForgeBreak';
import { braidGoldMs, braidHoldMs, clearBraids } from './gildBraid/braidFx';
import { playGildTrail } from './gildTrail';
import { commitSlidePlan, warbandSlide } from './rowSlides';
import { freshGilds, gildSets, snapshotGildCandidates, type GildCopy, type GildSnap, type GildSource, type Pt } from './gildTrailSources';
import { holdSlides, slideHome } from './rowSlide';
import { playBuySlide, type BuyFrom } from './buySlide';
import { clearHandSummonFx, isHandSummonInFlight, launchHandSummonFlights, playerGrantUidsOf, setPlayerGrantUids, shopHandSummonFlights } from './handSummonFx';
import { fireBuffFx, playRuneBuffTrail, playRuneBuffUnit, tribeLookFor } from './buffFxRender';
import { buffTotalsByLabel, runeIdForBuffLabel, runesThatBuffed } from './fx/runeBuffLabel';
import { planShoutChain, wrapLeadOn } from './choreo/shoutChain';
import { playWrapCall } from './dawnclawWrap/wrapFx';
import { isDawnclaw } from './dawnclawWrap/wrapTiming';
import { holdShopBeats, offerBeat, ownedByBeats, planShopBeats, releaseShopBeat, type ShopBeatCue, type ShopBeatPlan, type ShoutRepeat } from './choreo/drakkoBeatShop';
import { clearSecondBeats, playSecondBeat, type BeatEnd } from './drakkoBeat/beatFx';
import { BEAT } from './drakkoBeat/beatTiming';
import { holdShopEchoes, planShopEchoes, releaseShopEcho, shopSlotOpenMs, shopSlotTakers, type ShopEchoCue, type ShopEchoPlan } from './choreo/echoAgainShop';
import { clearEchoAgain, playEchoAgain, type EchoEnd } from './sylusEcho/echoFx';
import { clearDrawingInTime, playDrawingInTime } from './chronosDraw/drawFx';
import { planEotChannels, withDrawingInTime } from './chronosDraw/eotChannels';
import { clearDeepBreaths, playDeepBreaths } from './hydraBreath/breathFx';
import { isRedRake, shopRakeCasts } from './redRake/rakeCasts';
import { playRedRake } from './redRake/rakeFx';
import { feastEaters, feastMealOf, planFeasts, withDeepBreaths } from './hydraBreath/eotFeast';
import { cardReady, paintCard } from './shardStream/cardCut';
import { HELD_GILD_PAD_MS, gildMustWait, heldGildMayPlay, shopOfferCovering, type HeldGild } from './turnStartGild';
import { NO_SOT_HOLDS, holdSotBeats, planSotBeats, releaseSotCue, sotBeatsMayPlay, sotHornsOn, sotShownStats, type SotCue, type SotHolds } from './sotBeats';
import { releaseSotRuneProcs, sotRunKey } from './sotRuneHold';
import { resolveBuffSource } from './choreo/buffSource';
import { reactionTickStrideMs } from './choreo/hitReactions';
import { grinsInShop, isImpCard } from './choreo/impBuffs';
import { badgeGiver, grin, grinAlone } from './impGrin/grinFx';
import { THANE_ID } from './thaneClang/clangTiming';
import { askClang } from './thaneClang/clangFx';
import { stormHold } from './rachelHorns/hornsFx';
import { clearStirs, playStir } from './shopStir/stirFx';
import { lightEdge } from './shopStir/edgeLight';
import { boardArt } from './shopStir/fightFx';
import { eotStirsOf, holdStirs, holdStruck, ownsShopBuffFx, planStirs, stirsCover, type StirCueAt, type StirRecord } from './shopStir/stirShop';
import { lightGiverShop, tribeHold, tribeHoldOwn } from './tribeBuff/tribeFx';
import { TRIBE_ART } from './tribeBuff/tribeDraw';
import { sharesTribeGift, tribeGift, tribeGiftBeats } from './tribeBuff/tribeGift';
import { TRIBE_CARD_W, TRIBE_LATEST_MS, tribeHitAt } from './tribeBuff/tribeTiming';
import { shopFuse } from './flashoverFuse/fuseFx';
import { hasFuseGiver, shopFuseShare } from './flashoverFuse/fuseShare';
import { FUSE } from './flashoverFuse/fuseDraw';
import { isGrimGift, playShopSkulls, splitShopGifts } from './grimSkull/shopSkulls';
import { giftLandMs, isWraithGift, ownGains, playShopWraiths, wraithGain, wraithLandMs, wraithReadMs } from './overflow/shopWraiths';
import { clearShopWhips, holdShopWhips, isWhipRecord, playShopWhips, whipGain } from './spinWhip/whipShop';
import { isWhipGiver, WHIP_CLOCK } from './spinWhip/whipTiming';
import { clearWraiths } from './overflow/overflowFx';
import { REBIRTH } from './rebirthReturn/rebirthDraw';
import { burnRebirth, gatherRebirth } from './rebirthReturn/rebirthFx';
import { breakRise, clearRiseReturns, gatherRise } from './riseReturn/riseFx';
import { clearSummons, isSummonDrawn, playSummons } from './drawnSummon/summonFx';
import { pairShopRises, shopRisesAhead } from './riseReturn/shopRises';
import { askSkull, echoSkull, echoSkullAgain, noteEchoBurst, noteEchoSkull } from './grimSkull/skullFx';
import { isGrim, SKULL, SKULL_AGAIN_MS } from './grimSkull/skullTiming';
import { shopForge } from './tankerForge/forgeFx';
import { isTankerchief } from './tankerForge/forgeTiming';
import { ECHO_AGAIN } from './sylusEcho/echoTiming';
import { askHorn, hornAlone } from './captainHorn/hornFx';
import { bringToHorn, expectHorns, expectingHorns, holdForHorn, hornNumber } from './captainHorn/hornNumber';
import { CAPTAIN_ID, HORN, hornHitAt, hornLastAt } from './captainHorn/hornTiming';
import { isHornFx } from './choreo/captainHorn';
import { soulEdge, soulEdges } from './soulEdge/edgeFx';
import { EDGE } from './soulEdge/edgeDraw';
import { isUndeadCard, soulsInShop } from './choreo/undeadAura';
import { GRIN } from './impGrin/grinDraw';
import { BREATH } from './dragonBreath/breathDraw';
import { SEED, isGrowth } from './growthSeeds/seedDraw';
import { playAimed } from './hardAim';
import { HERO_AIM_DEF_ID } from './hardAim/looks';
import { playsRubyAim } from './rubyAim';
import { STAR } from './riftStars/starDraw';
import { ASCEND_PRESETS, ascendPreset } from './ascendPresets';
import { QUEST_FX, questEvolveSource } from './questFx/questFxConfig';
import { evolveCardElement, playEvolve, playQuestComplete, type QuestFxBox } from './questFx/questFx';
import { NO_EVOLVE_KW, NO_QUEST_REWARD_HOLD, NO_QUEST_STAMPS, QUEST_REWARD_AT_MS, evolveKeywordHold, heldEvolveKeywords, mergeQuestRewardHolds, questRewardHold, type QuestStamp } from './questFx/questRewardHold';
import { getDragFeel } from './dragFeel';
import { isStrayPress, type LastDrop } from './strayPress';
import { REFUSED_DROP, glowGoldShort, refusedForGold, shakeRefused } from './refusedDrop';
import { getLayout } from './layoutConfig';
import { getFlipConfig } from './flipConfig';
import { commitFlipDeltas, type CommitSweep } from './commitFlip';
import { dragTrailStep, newDragTrail } from './dragTrail';
import { cardFxScale } from './fx/cardScale';
import { playDef, canPlayDefs } from './fx/playDef';
import { EQUIP_CLICK_MS } from './moveFx/powerLooks';
import { playPowerSent, useEquipmentBackFx } from './moveFx/powerPlays';
import { aleBubbleSources } from './fx/aleBubbleSources';
import { resourceFxFor } from './choreographer/resourceFx';
import { amplifiedIdsOf, equipmentFxFor, setEotAmplified } from './choreographer/equipmentFx';
import { castTallyDeltasOf, questTallyDeltasOf, withCastTally, withQuestTally } from './choreographer/questTally'; // R-MINIONQUEST-TALLY-02
import { getShopDeathFxConfig } from './shopDeathFxConfig';
import { getShopDealConfig } from './shopDealConfig';
import { getEquipFxConfig } from './equipFxConfig';
import { anchorsForUnits, combatAnchorsFromRects } from './fx/combatAnchors';
import { rubyLandHolds, RUBY_BEAT_MS, RUBY_GAP_MS, DARK_RUBY_CONSUME_DELAY_MS } from './choreo/channels/rubyLanded';
import { chooseOneHeldSlot } from './chooseOneHold';
import { chooseKey, questOfferKey } from './pings/pingKeys';
import { heroOfferView } from './heroOfferView';
import { StoryScrolls, warmStoryScrolls } from './storyScroll/StoryScrolls';
import { playDealtShards, playShardFeeds, useCoreSettled } from './coreShard/coreShardFx';
import { shardsRaised } from './coreShard/shardFeed';
import { playOutOfCore } from './coreShard/coreCard';
import { captureRecruitSeqs, chooseOneMoment, endOfTurnMoment, minionPlayedMoment, recruitMomentsSince, recruitSeqsOf, selfBuffMoment, shoutMoment, spellCastMoment } from './choreo/recruitMoments';
import { runRecruitMomentCues } from './choreo/recruitCues';
import { bindingDefIds, bindingFor, castFxReplacesTendril, spellCastFxFor } from './choreo/bindings';
import { ancientOfLabel, pickedAncientOf } from './fx/ancientTendrils';
import { lightsShopRally, STOCK_TRIGGER_DEFS, triggerFxFor } from './choreo/stockTriggerFx';
import { QUICK_SALE_ID } from './sellMedallion';
import { buffSourceDelayMs, buffSourceRanks, oneBitePerTarget, playBuffSourceWatcher } from './choreo/buffWatcher';
import { cascade, scheduleLands, waves as asWaves } from './fx/land';
import { heldFor, holdOrigin, holdStat, releaseAllStats, releaseStat, replaceHold, scheduleFor } from './fx/statHold';
import { cancelShopFx, shopFxLater } from './fx/shopFxQueue';
import { clearShopTimeout, shopTimeout } from './fx/shopHurry';
import { runeCastTrailLeadMs } from './fx/runeCastFlourish';
import { goneToken } from './moveFx/goneToken';
import { TRAIL_HIT } from './moveFx/runeLooks';
import { justSold, saleLeavesPlaying, shopInputRapid } from './fx/actionPressure';
import { planShopDestroys, playShopDestroyGhost, SHOP_DESTROY_FX, shopDestroyGhostOf, clearShopDestroyGhosts, shopDestroyBeatMs, startShopDestroyBeat, shopDestroyBeatRemainingMs, type ShopDestroyBox } from './fx/shopDestroyFx';
import { DESTROY_BEAT } from './choreographer/destroyBeat';
import { RAPID_FX } from './fx/rapidConfig';
import { ScreenContext, screenIdOf, useScreenSwapped, useSwapRef, useSwapState } from './screenSwap';
/** Set 4 self-damage in the Shop: how long a hit's dip holds when no +Health follows it on screen, and how long the
 *  Health badge takes to roll back up (owner 2026-10-13: down, a beat, then back up). */
const SELF_DAMAGE_HOLD_MS = 450;
const SELF_DAMAGE_ROLL_MS = 320;
/** A Red Rake's cut in the Shop (R-FX-RED-RAKE-01): the Health stays down at least this long after the cut lands. */
const RAKE_DIP_MS = 220;
import { fodderGainHolds, type FodderGain } from './fx/fodderGains';
import { applyFloatSpeed } from './floatConfig';
import gsap from 'gsap';
import { DiceRoll } from './DiceRoll';
import { diceCosmetics, diceSeed, type DieFace } from './diceRollTimeline';
import { DICE_TEST_EVENT, FLICK_WINDOW_MS, diceRollParamsFor, flickDistanceScale, flickOf, throwLanding, towardBoard, type PointerSample } from './diceRollConfig';
import { Flip } from 'gsap/Flip';
import { elementBelowVeil, hideDragCursorVeil, showDragCursorVeil } from './dragCursorVeil';
import { installAimCursorHide, setAimCursorHidden } from './aimCursorHide';
import { fromSimpleState, getSimpleState, withoutFlipBodyLock, type StageFlipState } from './stageFlip';
import { recordCursorSample, recordsStreamNow, useGame } from './store';
import { startStreamCapture } from './replay/streamRecorder';
import { combatMayEndGame, gateMotionAllowed, resolutionEndsGame } from './rankedGate/endGameGate';
import { requestRankedGate } from './rankedGate/rankedGateController';
import { warmRankedGate } from './rankedGate/RankedGate';
import { holdPostGame, postGameJourney } from './locationReveal/postGame';
import { endGateRevealDelayMs, playPlacementTone } from './placementTone';
import { gateBlocks as tutorialGateBlocks, notifyGateNudge as notifyTutorialGateNudge, tutorialTakesEndCombat } from './tutorial/gateBus';
import { Unit } from './Unit';
import { computeFrame, useCombatReplay } from './useCombatReplay';
import { endCombatReady } from './endCombatGate';
import { AutoAdvance } from './AutoAdvance';
import { hardStopCombat, releaseCombatHold } from './combatHardStop';
import { retryImport } from './retryImport';
import { escapeHasOwner } from './GameMenu';
import { CHARGE_SECONDS, chargeElapsed, shopClockStep, shopDecisionOpen, standardTurnSeconds, turnClock, turnClockMayTick, turnClockReset, useTurnClockRunning, useTurnSeconds, useTurnTimeUp } from './turnClock';
import { useGoodLuckIntroActive } from './goodLuck/goodLuckIntroStore';
import { visibleHandPreviews } from './handPreview';
import { useChargePreview } from './chargeGlyphTune';
import { FuseSim, type FuseGeom } from './fuseSim';
import { FuseRenderer, gemCanvasHalf, type FuseView } from './fuseRender';
import { FUSE_CFG_EVENT, fuseArtSpan, fuseSeed, getFuseCfg } from './fuseTune';
import './backdrop'; // applies the player's saved board backdrop (Settings → Board) before the board paints
import { fuseAppearsAt, fuseExitKind, fusePhaseOnLight, type FuseExit } from './fusePhase';
import { randomSeed } from './fx/rng';
import { gateFx } from './rankedGate/gateFx';
import { PHONE_GPU } from './phoneDiag';
import { fxNote } from './fxLedger';
import { publicArt } from './phoneArt';
import { mountHeldArt } from './heldArt';
import { releaseMenuArt } from './artPreload';
import { warmEndTurnArt, warmVistaDoorArt } from './decodeAhead';
import { crumbTick } from './crashLog';
import { afterBeat, afterSweep, combatBackdropShown, curtainClassFor, shopHeldForCover, vistaClassFor, vistaDrivesMachine, vistaWarmClassFor, VISTA_WARM_MS, wipeSweeping, wipeUp, type VistaWarmStep, type WipeState } from './wipeMachine';
import { VISTA_DOOR_CLIP, VISTA_DOOR_CLIP_ID } from './vistaDoor';
import { getScreenWipeConfig, wipeCssVars } from './screenWipeConfig';
import { stageHost, toStage, toScreen, rectToStage, stageScale, phoneLayoutOn, pageScale, yToStage, xToStage } from './stage';
import { aimReleaseResolves, longPressTookFinger, tapSlopPx } from './touchInput';
import { heroAimRefusesGolden } from './aimTargetRules';
import { touchBuyLine, touchUi } from './touchUi';
import { GOD_ROUND_KEY, GodRoundPrompt, loadGodRound } from './godMode/GodRoundPrompt';
import { findGodBoard, liveGodBoardDeps } from './godMode/godBoards';
import { godEndTurnNeedsPick, runGodPick, type GodPromptState } from './godMode/godPick';
import { heroSlotRuneId, rackRunes, runeNodeEl } from './heroSlotRune';
import { VersusHud, useVersusRecruit } from './versus/VersusHud';
import { useDuosViewingClass } from './duosViewing';
import { finishVersusMatch, useVersusPaused, versusEndCombatPressed, versusMatchEndsAtPress } from './versus/versusStore';
import { noteSpectatorBeat, overlayMinOf, spectatorFightCovered, spectatorResumePending, spectatorStrikeLanded, spectatorStrikeStarted, takeSpectatorResume, useSpectate } from './versus/spectate';
import { useReplayStream } from './replay/replayStreamPlayer';
import { attachFightArena, noteFightBeat } from './replay/fightSeek';
import { replayFightSpeed } from './replay/replayRate';
import { notePlayerBeat, tapOdds, tapOverlay, tapSkipCombat } from './versus/spectateTap';
import { WatchersBadge } from './versus/WatchersBadge';
import { mateTripleIds } from './versus/mateTriples';
import { useMateTripleKey } from './versus/useMateTriples';
import { onPressCue } from './pressCue';
import { COMBAT_GOLD_FOLD, goldForecastOf, liveCombatGold } from './goldForecast';
import { playShopRecasts, primeMulticastArt } from './multicast/dropFx';
import { recastLandMs } from './multicast/dropDraw';
import { makePrefixFold } from './choreo/prefixFold';
import { TierGoldControls } from './TierGoldControls';

/** GOD MODE panel (owner 2026-10-08) — its own chunk, fetched only when a God Mode run reaches the shop. */
const GodModePanel = lazy(() => retryImport(() => import('./godMode/GodModePanel')).then((m) => ({ default: m.GodModePanel })));

/** Golden Ruby's coin cue: a beat after its gem (so the two read as "Ruby, then Gold"), and spaced when a
 *  multi-cast Golden Ruby pays several times in one action. */
const GOLDEN_RUBY_COIN_DELAY_MS = 180;
const GOLDEN_RUBY_COIN_GAP_MS = 220;
/** The return trip's vista layers, back to front (`public/vista-<name>.webp`; owner 2026-10-23: six parallax layers, then
 *  "lets actually not use the floating islands layer", so five). */
const VISTA_LAYERS = ['sky', 'far', 'mid', 'shop', 'fore'] as const;
/** The vista's drawn size in device px: its stage is the window, cover-fit to 16:9 (`.wipevista-stage`). No layout read. */
const vistaDrawnSize = (): { w: number; h: number } => {
  if (PHONE_GPU) return { w: 1280, h: 720 };
  const dpr = window.devicePixelRatio || 1;
  return { w: Math.max(window.innerWidth, window.innerHeight * 1.7778) * dpr, h: Math.max(window.innerHeight, window.innerWidth / 1.7778) * dpr };
};
/** Each vista layer is a HELD canvas (heldArt.ts, R-PERF-PHASE-ART-HELD-01), mounted by these stable refs, so
 *  the trip back never waits on a decode. DESKTOP: a phone holds the ONE
 *  flattened picture (`VISTA_FLAT_HELD`, R-MOBILE-GAME-MEMORY-01). */
const VISTA_HELD: Record<(typeof VISTA_LAYERS)[number], (el: HTMLDivElement | null) => void>
  = Object.fromEntries(VISTA_LAYERS.map((n) => [n, (el: HTMLDivElement | null): void => {
    if (el) mountHeldArt(el, publicArt(`vista-${n}.webp`), vistaDrawnSize);
  }])) as Record<(typeof VISTA_LAYERS)[number], (el: HTMLDivElement | null) => void>;
/** A phone's return trip: the five layers flattened into one picture, held in one 1280 x 720 canvas (3.5 MB). */
const VISTA_FLAT_HELD = (el: HTMLDivElement | null): void => { if (el) mountHeldArt(el, publicArt('vista-flat.webp'), vistaDrawnSize); };
/** The layers behind the doorway, back to front. On a phone only the shop's own slot, which draws the flattened picture. */
const VISTA_BEHIND = VISTA_LAYERS.filter((n) => (PHONE_GPU ? n === 'shop' : n !== 'fore'));
/** The return trip's arrival, ms: the land finishes rising 0.15 + 0.7 s in (styles.css, "THE ARRIVAL"); its sweep backstop. */
const VISTA_ARRIVAL_MS = 800; // 0.85 s -> 0.75 s -> 0.8 s (owner 2026-10-23: "adjust the arrival to .75 s", then "the arrival to .8"); the CSS arrival is scaled to match
/** How many places along the row this buff travels. */
const boardPlaces = (run: RunState, e: { sourceUid?: string; targetUid: string; overflow?: { rune?: string } }): number => { if (e.overflow?.rune) return run.board.findIndex((c) => c.uid === e.targetUid) + 1; /* its badge is past the row's left end */ const at = (u: string | undefined): number => run.board.findIndex((c) => c.uid === u), a = at(e.sourceUid), b = at(e.targetUid); return a < 0 || b < 0 ? 0 : b - a; };
/** How long after its cue this buff's number lands: an effect that has to arrive first (the same ones the Shop's withheld numbers wait for). */
function shopLandDelay(run: RunState, e: RunState['recruitBuffFx'][number]): number {
  if (isGrimGift(e)) return SKULL.hit; // his shard (R-GRIM-SKULL-01)
  if (isWraithGift(e)) return giftLandMs(e, boardPlaces(run, e)); // …or an Overflow's wave or ribbon (R-SQUATIMUS-WRAITHS-01)
  if (e.spellId === 'sp_dragonflame') return BREATH.land;
  if (isGrowth(e.spellId)) return SEED_HOLD_MS;
  if (e.spellId === 'sparkplug') return STAR_HOLD_MS;
  if ((run.auraFx ?? []).some((a) => a.tribe === 'demon') && grinsInShop(run.board, e)) return GRIN.hit;
  if (isHornFx(e)) { // …and a Dwarf's waits for Warhorn Captain's light: the farther, the later (cards stand about 210 apart)
    const at = (uid: string | undefined): number => run.board.findIndex((c) => c.uid === uid);
    return hornLastAt(e.shoutFires!) + hornHitAt((at(e.targetUid) - at(e.sourceUid)) * 210);
  }
  return soulsInShop(run.auraFx, e) ? EDGE.hit : 0;
}

/** The vista's turquoise GEM (on the medallion over the shop door) on SCREEN at the end of the push (screen px, for the
 *  portal burst): measured off the 2560x1440 art (centre 1167, 871; about 14 px across), through the art's cover-fit and
 *  the 1.12 push about (47.7%, 83%), as styles.css lays them out. */
function vistaGemOnScreen(): { x: number; y: number; r: number } {
  const A = 2560 / 1440, W = window.innerWidth, H = window.innerHeight;
  const wi = Math.max(W, H * A), hi = Math.max(H, W / A), left = (W - wi) / 2, top = (H - hi) / 2;
  const push = (u: number, o: number): number => o + (u - o) * 1.12;
  return { x: left + push(1167 / 2560, 0.477) * wi, y: top + push(871 / 1440, 0.83) * hi, r: (14 / 2560) * 1.12 * wi };
}

/** The bodies a DARK RUBY made eat this action (owner Ruby batch 2026-09-24) — their consume is sequenced after
 *  the first gem (see the `shopEaten` watcher and `holdFodderGains`). */
function darkRubyEaters(run: Pick<RunState, 'rubyRiderFx'>): ReadonlySet<string> {
  const out = new Set<string>();
  for (const r of run.rubyRiderFx ?? []) if (r.rider === 'devour') out.add(r.uid);
  return out;
}
/** How long this action's Consume waits: a Dark Ruby's lets its first gem land first. */
function darkRubyDelayOf(run: Pick<RunState, 'rubyRiderFx' | 'shopEaten'>): number {
  const dark = darkRubyEaters(run);
  return dark.size > 0 && (run.shopEaten ?? []).some((e) => !e.silent && dark.has(e.eaterUid)) ? DARK_RUBY_CONSUME_DELAY_MS : 0;
}
/** No Consume on screen (one shared empty list, so a reset is not a re-render). */
const NO_EATS: never[] = [];

gsap.registerPlugin(Flip);

// A stable empty keyword-overlay map, so the End-of-Turn keyword projection has a referentially-constant idle
// value (no new Map() each render when nothing is projected).
/** RISE, in the shop (owner ruling 2026-08-28) — the body dies and re-forms, so it must NOT dissolve. A short
 *  bloom marks the death; the return then arrives as an ordinary summon. Screen blend + a warm glow, the same
 *  language the ascend flash speaks, so a re-forming body reads as a return rather than as a kill. */
// (RISE_BURST retired 2026-09-09: a rising body now dies in full and re-forms on return; see the `rise` shop cue.)
/** A KEYWORD GRANTED in the shop (Rise from a Deathfibrillator, Ward from Orin) — a short cool flash on the card, so
 *  the grant is a beat of its own before whatever follows it (owner 2026-09-09). Combat floats the keyword name;
 *  the shop's pip already names it, so the flash is the cue. */
const KEYWORD_FLASH = { flashSize: 110, flashMs: 260, flashAlpha: 0.6, colorGlow: '#9fd8ff', blend: 'screen' as const };
/** The reborn re-form's offset after the death, matching combat's `auraReform` cue (score.ts `withReform`, 460ms). */
const RISE_REFORM_MS = 460;
/** …and a Rebirth's, which burns down and grows back in white (R-REBIRTH-FX-01): its whole play from the hit to the landing. */
const REBIRTH_REFORM_MS = 760;
/** The shop death-dissolve cue's authored length (`fx/defs/death-dissolve.json` `duration`) — how long a Discover that
 *  follows a shop destroy waits for the body to finish leaving before it opens (owner 2026-09-18, Cage Breaker). */
const DEATH_DISSOLVE_MS = 600;

const EMPTY_KW: ReadonlyMap<string, ReadonlySet<string>> = new Map();
const EMPTY_TRANSFORMS: ReadonlyMap<string, string> = new Map();
const EMPTY_QUEST_TALLY: ReadonlyMap<string, number> = new Map(); // R-MINIONQUEST-TALLY-02
const EMPTY_REFILLS: readonly ProjectedShopRefill[] = [];
const EMPTY_UIDS: ReadonlySet<string> = new Set();
/** A stable empty batch, so a run with no steals never hands `useLassoCascade` a fresh array each render. */
const EMPTY_LASSO_EVENTS: readonly LassoSteal[] = [];


// Shop offers + warband minions are the cards that slide during a drag/reorder (GSAP Flip targets).
/** Growth's number starts a little before its seeds land, so a +1 flips as they do (R-GROWTH-SEEDS-01). */
const SEED_HOLD_MS = SEED.land - 130;
/** Waking Rift's number starts as its first star lands and climbs through the second (R-WAKING-RIFT-STARFALL-01). */
const STAR_HOLD_MS = STAR.land - 10;
const FLIP_SEL_TAVERN = '[data-zone="tavern"] .row .card[data-uid]';
const FLIP_SEL_WARBAND = '[data-zone="warband"] .row .card[data-uid]';
const FLIP_SELECTOR = `${FLIP_SEL_TAVERN}, ${FLIP_SEL_WARBAND}`;

/** How many copies make a gild of this card: two under Rune of Twin Gilding, Midas' Touch or (his Setlist cards) Disco
 *  Dan's Ancient of Bonds, else three. Mirrors the sim's `need` (`gildCopiesNeeded`); the trail count comes from this rule, never from counting the uids that vanished. */
function gildNeedOf(run: RunState, cardId: string): number {
  return gildCopiesNeeded(run, cardId); // the sim's rule: reads the WIELDED power (R-HERO-POWER-REPLACED-01)
}

/** A hand or warband card as it stands on screen, for the gild's sources (its node too: a copy of it stands there until it turns to
 *  light, R-FX-TRIPLE-BRAID-01). Null when it isn't laid out. */
function measureGildCopy(uid: string): GildSource | null {
  const el = document.querySelector<HTMLElement>(
    `[data-zone="hand"] .card[data-uid="${uid}"], [data-zone="warband"] .row .card[data-uid="${uid}"]`,
  );
  return el ? gildCopyOf(el, el.closest('[data-zone="hand"]') !== null) : null;
}
function gildCopyOf(el: HTMLElement | null | undefined, hand = false): GildSource | null {
  const r = el?.getBoundingClientRect();
  return el && r && r.width > 0 ? { x: r.left + r.width / 2, y: r.top + r.height / 2, el, hand, w: r.width, h: r.height } : null;
}
/** Where a copy starts from when nobody saw it (an effect made it, and the triple used it up in the same action): the end of the warband's
 *  row, where it would have come to stand (R-FX-TRIPLE-BRAID-01). Never the middle of the screen. */
function gildUnseenAt(): Pt {
  const row = document.querySelectorAll<HTMLElement>(FLIP_SEL_WARBAND), r = row[row.length - 1]?.getBoundingClientRect();
  if (r && r.width > 0) return { x: Math.min(window.innerWidth * 0.8, r.right + r.width / 2), y: r.top + r.height / 2 };
  const z = document.querySelector('[data-zone="warband"]')?.getBoundingClientRect();
  return z && z.width > 0 ? { x: z.left + z.width / 2, y: z.top + z.height / 2 } : { x: window.innerWidth / 2, y: window.innerHeight * 0.58 };
}

// SANDBOX ONLY: excludes the pinned-opponent cards (`sbfoe-N`, rendered in the tavern row when
// `sbTavernShowsEnemy` is on) from any selector that resolves an arbitrary DOM point/rect to a `data-uid`
// destined for a dispatch, a drag, or a spell/hero-power target. Those cards are edited through their own
// popover (`onSbEnemyPointerDown`), never through the real shop's interaction paths — a selector that can
// still reach one is a bug (see the Fortify hero-power leak this constant was extracted to fix in one place
// instead of three). A no-op outside the sandbox: no element ever carries this uid prefix in a normal run.
const SB_FOE_EXCLUDE = ':not([data-uid^="sbfoe-"])';

/** Fodder-keyword card ids — a constant of the card corpus, computed once so `cardBuffsLive` doesn't walk
 *  the whole CARD_INDEX on every shop action (perf audit 2026-08-06). */
const FODDER_CARD_IDS: readonly string[] = Object.values(CARD_INDEX)
  .filter((d) => d.keywords.includes('FD'))
  .map((d) => d.id);

/** How far into a gem's own effect its number lands. `land.at` is when the effect STARTS; the dust takes a
 *  moment to look like it seated, and the number should arrive with the seating rather than the launch.
 *  Per-cue rather than per-def: a def that wants the number tied to a specific beat of its own motion says
 *  so with a `react` layer, which claims the hold (`claimStat`) and takes the clock over entirely. */
const RUBY_DELIVER_OFFSET_MS = 120;

/** How long a gemmed SHOP offer holds its pre-Ruby badge before rolling up — timed to the shop-gem VOLLEY
 *  landing, not the board cascade. One release for the whole shop (the effect is one spanning play), a touch
 *  later than the board's 120ms so the numbers move just as the gems arrive. Owner-set 2026-08-11. */
const SHOP_RUBY_DELIVER_MS = 200;

// The beam-contact hold (`EQUIP_BUFF_LAND_MS`) and the one-beam-per-fire cascade an Equipment flagged
// `useFxTargetsBuffed` plays live in `equipBeamCascade.ts` (owner ruling 2026-09-22).


/** A measured (screen) rect as a stage-px DOMRect, for a consumer that only writes it as CSS (the sandbox
 *  UnitEditor's anchor). The same object when the stage is unscaled (stage.ts). */
function stageDomRect(r: DOMRect): DOMRect {
  return stageScale() === 1 ? r : DOMRect.fromRect(rectToStage(r));
}

/**
 * A card's RESTING centre in viewport coordinates — where it will BE once the layout settles, not where it
 * happens to be drawn right now.
 *
 * `getBoundingClientRect()` includes the element's own transform, and a card mid-FLIP carries a transform
 * pinning it at its OLD slot while it tweens to the new one. Anchoring an effect to that rect puts the effect
 * where the card just was: owner report 2026-08-02 — playing Frenzied Excavator shifts every minion along, and
 * the Ruby detonations all fired at the pre-shift positions.
 *
 * `offsetLeft`/`offsetTop` are LAYOUT positions and transform-immune — the same property the manual FLIP in
 * this file already relies on for its baseline capture ("transform-immune, so a capture taken while a prior
 * tween is still mid-flight records the true resting spot"). So the effect can fire IMMEDIATELY and still land
 * on the destination, rather than having to wait out the slide.
 *
 * When nothing is animating the plain rect is exact and cheaper to reason about, so that path is kept for the
 * common case; the layout arithmetic only runs when a transform is actually in play.
 *
 * Returns null for an element that isn't laid out (no offset parent — `display:none`, or detached).
 */
/** QUEST FX: a board card's box in screen px, measured ONCE as an effect fires (its resting centre + its frame's size). */
function questBoxOf(el: HTMLElement): QuestFxBox | null {
  const c = restingCenterOf(el);
  const r = (el.querySelector<HTMLElement>('.archbox') ?? el).getBoundingClientRect();
  return c && r.width > 0 && r.height > 0 ? { cx: c.x, cy: c.y, w: r.width, h: r.height } : null;
}

function restingCenterOf(el: HTMLElement): { x: number; y: number } | null {
  // Played a moment ago and in the hand again: its effects start from where it came down (R-FX-PICKED-UP-01).
  const down = el.classList.contains('dragsrc') ? landingSpotOf(el.dataset.uid) : null;
  if (down) return { x: down.x, y: down.y };
  const transform = getComputedStyle(el).transform;
  if (transform === 'none' || transform === '') {
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }
  const parent = el.offsetParent as HTMLElement | null;
  if (!parent) return null;
  const p = parent.getBoundingClientRect();
  // offset* are stage px; the result feeds FX (screen) — toScreen (stage.ts)
  return { x: p.left + toScreen(el.offsetLeft + el.offsetWidth / 2), y: p.top + toScreen(el.offsetTop + el.offsetHeight / 2) };
}

/** How long a sale's Gold float stays mounted: its 0.9 s animation ends invisible, and it is gone by this. */
const SELL_FLOAT_MS = 1000;

/** No drop in progress: nothing was read ahead (R-PERF-APM-03, `dropRectsRef`). */
const NO_DROP_RECTS: { plate?: DOMRect | null; gold?: DOMRect | null; held?: HeldMinion | null; sold?: LookEnd | null; bought?: GildSource | null } = {};

/** The held card as `armFall` wants it (freeFall.ts): one layout read, before the drag's body class comes off. */
function heldMinionOf(sel: string, v: { vx: number; vy: number }): HeldMinion | null {
  const el = document.querySelector<HTMLElement>(sel);
  return el ? { el, width: el.offsetWidth, grip: gripOf(el), frame: minionFrameRect(el), card: el.getBoundingClientRect(), plate: el.querySelector('.cardplate:not(.plate-interior), .plate-frame')?.getBoundingClientRect() ?? null, ...v } : null;
}

type DragSource = 'shop' | 'hand' | 'board';

type Zone = 'tavern' | 'warband' | 'hand';

/** How long the End Turn button stays inert at the start of a recruit round (owner ask 2026-07-27) — long
 *  enough that a double-click meant for the previous round can't skip the new one, short enough that a player
 *  who genuinely wants to end instantly barely notices. */
const END_TURN_LOCK_MS = 2000; // 5000 → 2000 (owner re-tune 2026-07-31: the long lock outstayed its welcome)
// px the pointer must move before a click becomes a drag — live-tunable via the DEV Drag tuner (dragFeel.ts).
// The round timer's schedule (base 18s, +4s/wave, …) and the charge window (CHARGE_SECONDS) live in turnClock.ts
// (`standardTurnSeconds`), shared with the Gold Fuse so the two can never drift.
const CHARGE_HOLD_FADE_MS = 120; // the charge-build sound's fade when the clock is held mid-turn (quick, so it reads as a stop, without a click)

/** The cast count a spell shows (its ×N badge + cast-spark replay): Implosion resolves 1 + your Demons times
 *  (per-Demon recast, read off the live board), and that whole count is MULTIPLIED by the run-wide spell-recast
 *  multiplier (Nimbus / Ancient Runes / Spell Thesis) — matching what the reducer actually resolves (spellCasts ×
 *  implosionCasts). Every other spell just uses the run-wide `spellCasts` multiplier. `spellCasts` is side-effect
 *  free, so calling it here to preview the count is safe. */
const spellCastCount = (run: Parameters<typeof spellCasts>[0], def: Parameters<typeof spellCasts>[1], card?: Parameters<typeof spellCasts>[2]): number =>
  // A RUBY has its own count (Prismcaster's per-Ruby recasts × a live Grimoire charge) and does NOT route
  // through `spellCasts` — it isn't a Shop Spell. Reading `spellCasts` for one showed no badge at all, which is
  // what the owner reported (2026-07-24). `rubyCastCount` is the same helper the reducer casts with.
  def.ruby ? rubyCastCount(run) :
  // A GIFT-class hand spell (Clue, Tower Shield, the Gifts) has its own count too — the badge must show what the
  // gift cast site resolves, not the Shop-spell multiplier (owner 2026-09-18: a Clue under Comet showed ×3 and cast once).
  def.gift ? giftCastCount(run, def, !!def.target) :
  def.id === 'implosion' ? spellCasts(run, def) * implosionCasts(run) :
  def.id === 'sp_dragonflame' ? spellCasts(run, def) * dragonflameCasts(run) : // ×N badge: 1 + your Dragons
  spellCasts(run, def, card); // `card` = the HAND instance, so an Astral Draft pick's extra cast shows on its badge

/** The part of `spellCastCount` the PLAYER cast, for the cast-point burst's repeats. A REPEAT RUNE's share (Rune of
 *  Hoardflame / Dragon Breath "they cast twice") resolves as that RUNE's cast now, flourishing and travelling from
 *  its node on the rail (owner 2026-09-24: "the runes that repeat casts should use the rune-cast visual"), so the
 *  release point repeats only for the player's own resolutions. The ×N badge still shows the whole count. */
/** Where a rune's or a minion's Bloody Ale is poured in the Shop (R-FX-BLOODY-ALE-01): the rune's node, the caster, or where they `stood`. */
const swordFrom = (runeId: string | undefined, casterUid: string | undefined, stood?: { x: number; y: number }): { from: { x: number; y: number } | null; at: number[] } => {
  if (runeId) return { from: runeNodeCentre(runeId), at: [runeCastTrailLeadMs()] };
  const el = casterUid ? document.querySelector<HTMLElement>(`[data-zone="warband"] [data-uid="${casterUid}"]`) : null;
  return { from: el ? restingCenterOf(el) : stood ? { x: stood.x, y: stood.y } : null, at: [0] };
};
/** Where a rune's or a minion's Defensive Ale is poured in the Shop: the rune's node, or behind the caster. */
const shieldFrom = (when: string, runeId: string | undefined, casterUid: string | undefined): ShieldAsk => {
  if (runeId) return { key: `${when}:rune:${runeId}`, from: runeNodeCentre(runeId), delayMs: runeCastTrailLeadMs() };
  const el = casterUid ? document.querySelector<HTMLElement>(`[data-zone="warband"] [data-uid="${casterUid}"]`) : null;
  return { key: `${when}:${casterUid ?? ''}`, from: el ? restingCenterOf(el) : null, body: true };
};
const ownCastCount = (run: Parameters<typeof spellCasts>[0], def: Parameters<typeof spellCasts>[1], card?: Parameters<typeof spellCasts>[2]): number => {
  const n = spellCastCount(run, def, card);
  if (def.ruby || def.gift) return n;
  const base = spellCasts(run, def, card);
  let byRunes = 0;
  for (const e of runeExtraCasts(run, def, card)) byRunes += e.count;
  return byRunes > 0 && base > byRunes ? Math.max(1, Math.round((n * (base - byRunes)) / base)) : n;
};

/** Build the floating drag-card transform with a CONSISTENT function list, so a CSS transition between the
 *  rAF lean and the snap/magslide states interpolates cleanly. tx/ty = top-left offset; rotX/rotY = 3D tilt
 *  deg; `spin` = the static 2D angle (0 = flat, like a card on the table — the lift read comes from the
 *  drop-shadow + scale, not an angle). All dials live in `dragFeel.ts` / the DEV Drag tuner. */
function dragTransform(persp: number, tx: number, ty: number, rotX: number, rotY: number, scale: number, spin: number): string {
  return `perspective(${persp}px) translate(${tx}px, ${ty}px) rotateX(${rotX}deg) rotateY(${rotY}deg) scale(${scale}) rotate(${spin}deg)`;
}

/** Turn countdown (M:SS) as a shop-plaque widget (matches the Gold/Tavern buttons so it reads at a glance).
 *  Subscribes to the clock so ONLY this reads per-second; the plaque + digits turn red in the last 5s. */
export const ShopTimer = memo(function ShopTimer({ practice, goldGoal }: { practice?: boolean; goldGoal?: number | null }) {
  const s = Math.max(0, useTurnSeconds());
  const practiceTimer = useGame((st) => st.practiceTimer);
  const setPracticeTimer = useGame((st) => st.setPracticeTimer);
  // A GOLD FUSE turn (every lobby and Practice: 10 Gold, or the pinned medal's threshold in a ranked game,
  // R-TIMER-FUSE-01 / -02; a Gauntlet round: 30) has no clock until `goldGoal` Gold is spent: the clock sits parked
  // on its waiting value until then (see goldClock.ts).
  const goal = goldGoal ?? 0;
  const goldWaiting = goal > 0 && goldClockWaiting(s);
  // …and while it waits, a bar fills with the Gold spent this turn toward that threshold (owner ask 2026-09-30).
  const goldSpent = useGame((st) => (goal > 0 ? Math.min(st.run.goldSpentThisTurn ?? 0, goal) : 0));
  // THE FUSE BREAK (owner ask 2026-11-01, goldFuseBreak.ts): the moment the threshold is met the bar stays up for the
  // snap (`snap`), then the digits punch in (`punch`). Only a crossing seen while mounted plays it, never a restore.
  const fuseBarRef = useRef<HTMLSpanElement>(null);
  const fuseBreak = useGoldFuseBreak(goal, goldSpent, fuseBarRef);
  const fuseSnap = fuseBreak === 'snap' && goal > 0;
  // THE FINAL-COUNTDOWN BURST (owner 2026-10-07): the owner-authored `final-countdown-tick` effect bursts from the
  // timer digits on each of the last five seconds, with the `turntick` sound. Keyed on the same clock value the tick
  // fires on, so the two land together and a held clock holds both. It BUILDS like the tick (`intensity` = the tick's
  // level, FIVE quietest to ONE fullest). One rect read per second, screen space (Pixi is not on the stage scale).
  const digitsRef = useRef<HTMLSpanElement>(null);
  const unlimited = !!practice && practiceTimer === 0;
  useEffect(() => {
    if (s < 1 || s > 5 || unlimited || goldWaiting) return;
    const el = digitsRef.current;
    if (!el || !canPlayDefs()) return;
    const r = el.getBoundingClientRect();
    const p = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    playDef('final-countdown-tick', { source: p, target: p, cursor: p }, { intensity: turnTickLevel(s).vol });
  }, [s, unlimited, goldWaiting]);
  return (
    <div className={`statcell time${s <= 5 ? ' low' : ''}${goldWaiting || fuseSnap ? ' gwait' : ''}${fuseBreak === 'punch' ? ' gfb-lit' : ''}`} aria-label="Time left this turn">
      {/* Two faces, one shown per HUD look (healthPills.css): the flat Classic glyph and the Gem plate gold clock. */}
      <span className="sc-ic"><Icon name="clock" /><Icon name="timerClock" /></span>
      {/* Practice on Unlimited time: no countdown to read, so show the symbol, not an absurd 1666:39. */}
      {fuseSnap ? (
        <span className="gclock gfb" aria-hidden="true">
          <span className="gclock-bar" ref={fuseBarRef}>
            <span className="gclock-fill gfb-half l" />
            <span className="gclock-fill gfb-half r" />
            <span className="gfb-flash" />
          </span>
          <span className="gclock-n"><span className="gclock-coin"><Icon name="mana" /></span>{goal}/{goal}</span>
        </span>
      ) : goldWaiting ? (
        <span className="gclock" aria-label={`${goldSpent} of ${goal} Gold spent`}>
          <span className="gclock-bar">
            <span className="gclock-fill" style={{ transform: `scaleX(${goldSpent / goal})` }} />
            {/* SPARKS off the growing tip (owner ask 2026-09-30): a one-shot burst, re-keyed on every spend so each
                purchase fires it once. Transform/opacity only; nothing loops. */}
            {/* The GLOW only while the bar moves (owner ask 2026-09-30): a one-shot halo over the fill, re-keyed per spend. */}
            {goldSpent > 0 && (
              <span key={`g${goldSpent}`} className="gclock-glow" style={{ transform: `scaleX(${goldSpent / goal})` }} aria-hidden="true" />
            )}
            {goldSpent > 0 && (
              <span key={goldSpent} className="gclock-sparks" style={{ left: `${(goldSpent / goal) * 100}%` }} aria-hidden="true">
                {[0, 1, 2, 3, 4, 5].map((i) => <span key={i} className="gclock-spark" style={{ ['--i' as string]: i }} />)}
              </span>
            )}
          </span>
          <span className="gclock-n"><span className="gclock-coin"><Icon name="mana" /></span>{goldSpent}/{goal}</span>
        </span>
      ) : (
        <span className={`sc-v${fuseBreak === 'punch' ? ' gfb-punch' : ''}`} ref={digitsRef}>{practice && practiceTimer === 0 ? '∞' : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`}</span>
      )}
      {/* PRACTICE only — practice is the unscored mode, so letting the player slow the clock costs nothing.
          Deliberately absent in scored runs: the turn timer is part of the challenge there. `stopPropagation`
          on the pointer keeps a click on the select from reaching the board's drag handler. */}
      {practice && (
        <select
          className="timermult"
          value={practiceTimer}
          onChange={(e) => setPracticeTimer(Number(e.target.value))}
          onPointerDown={(e) => e.stopPropagation()}
          aria-label="Practice shop timer speed"
        >
          {[1, 2, 3, 4].map((m) => <option key={m} value={m}>{m}×</option>)}
          <option value={0}>∞</option>
        </select>
      )}
      <span className="sbtip">
        {`${goldWaiting
          ? `Gold Fuse: the timer starts once you spend ${goal} Gold this turn.`
          : practice ? 'Time left this turn.' : 'Time left this turn. At 0 your actions lock, so hit End Turn first.'}${practice
          ? ' Practice only: pick 1 to 4× for a longer timer (1× matches ranked), or ∞ for no timer.'
          : ''}`}
      </span>
    </div>
  );
});

/** A phone repaints the charge glyph at most this often (R-PHONE-CHARGE-30HZ-01): ~30 Hz. */
const PHONE_CHARGE_PAINT_MS = 32;
/** The crystal fuse's live pieces for one light: the sim, its renderer, and the measured geometry (stage px). */
interface FuseFx {
  sim: FuseSim;
  renderer: FuseRenderer;
  geom: FuseGeom;
  behindView: FuseView;
  gemView: FuseView;
  behindCtx: CanvasRenderingContext2D | null;
  gemCtx: CanvasRenderingContext2D | null;
  /** The fuse box's width in stage px (the burning front's travel). */
  boxW: number;
  /** The burn span [left tip, right tip] as x fractions of the box, from its measured size (`fuseArtSpan`). */
  span?: [number, number];
  seed: number;
  /** The dev preview's last charge (a jump backwards replays the light). */
  lastPreview: number;
}
/** The end-of-turn CHARGE GLYPH turn timer, drawn as the CRYSTAL FUSE (owner 2026-10-26): over the final `window`
 *  seconds a blue crystal fuse burns away LEFT → RIGHT along the board midline into the End Turn gem, finishing
 *  exactly as the clock hits 0. The broken crystal becomes debris and energy pulled into the gem by a seeded force
 *  simulation (`fuseSim.ts`, drawn by `fuseRender.ts`: behind the cards on `.charge-motes`, over the button on
 *  `.fuse-gemfx`), so every turn's swirl comes out a little different. At 0:00 everything collapses into the gem
 *  with a burst (landing with `sfx.turnExplode()`); the gem then hums, charged, until End Turn fires its strike.
 *  An End Turn before 0:00 makes the remaining fuse flash and fade out very quickly. Hidden during combat.
 *
 *  Timing is 100% synced to the turn clock: the charge window is the ACTUAL turn length (`min(CHARGE_SECONDS,
 *  turnSeconds)`, so short early-wave turns calibrate correctly, not a fixed 20s), and a rAF interpolates WITHIN
 *  each integer second from the clock's own sub-second position (`turnClock.secondProgress`) — so charge starts at
 *  0 on the first lit second and hits 1 EXACTLY as the clock reaches 0. The burn writes `--burn` straight to the box
 *  ref each frame (no per-frame React render) — the heavy card tree is never touched (the clock lives in an external
 *  store; see turnClock.ts). Debris spawns follow the charge, not frame time, so a hitch leaves no gap.
 *
 *  HELD WITH THE CLOCK (owner 2026-10-07, R-TIMER-SYNC-01): whether time is passing is read from the clock itself
 *  (`useTurnClockRunning`), never from a pause list of the glyph's own — that private list drifted from the real gate
 *  (it missed the Ancients offer, the Good Luck intro, the wipe and the Gold Fuse wait), and nothing paused the sound
 *  at all. While the clock is held mid-turn the burn, the debris sim AND the charge-build sound all stop; on resume
 *  they continue from exactly where the clock is, so the build still peaks as the clock hits 0. */
const ChargeGlyph = memo(function ChargeGlyph({ inCombat, window: chargeWindow, covered, quiet = false, released = false }: { inCombat: boolean; window: number; covered: boolean; /** Versus: the player on screen ended the turn early (the shop stays up, the glyph fades as after a lobby End Turn). */ quiet?: boolean; /** End Turn has been pressed (its beats may still be playing, or Versus is waiting on the others): the fuse VISUAL
   *  exits on the press — flash-and-fade before 0:00, released with the gem's strike after it. VISUAL ONLY: the
   *  charge sound keeps following the clock (`lit`) exactly as before (R-TIMER-SYNC-01). */ released?: boolean }) {
  const seconds = Math.max(0, useTurnSeconds());
  const running = useTurnClockRunning();
  const preview = useChargePreview();          // dev tuner force-shows + scrubs the fuse; null in normal play
  const boxRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null); // the debris stream, behind the cards
  const gemRef = useRef<HTMLCanvasElement>(null);    // the gem swirl, over the End Turn button
  const fxRef = useRef<FuseFx | null>(null);
  const windowRef = useRef(chargeWindow);
  windowRef.current = chargeWindow;
  const previewRef = useRef(preview);
  previewRef.current = preview;
  // `covered` = a full-screen surface (title / hero select / career / compendium / leaderboard / balance) is
  // hiding the game — the glyph must not be lit behind it: Recruit stays mounted across EVERY phase, so on the
  // MAIN MENU the wave-1 clock (18s ≤ the 20s window) had it lighting invisibly and firing the ~30s charge-build
  // swell at players sitting on the title (owner-reported). Unlit-when-covered kills the sound (via the fade
  // path's stopTurnCharge), the invisible paint, and the sim rAF. Mid-run POPUPS (Discover / quest / forge)
  // are NOT covered — the board stays visible behind them, so the glyph stays lit and merely pauses.
  const lit = preview != null || (!inCombat && !covered && !quiet && seconds <= chargeWindow);
  // Held = the clock has time left but is not moving (a decision, the Esc menu, the intro, the wipe, ...). A clock at
  // 0 is FINISHED, not held: the collapse, the charged hum and the build's tail all play out over it.
  const held = lit && preview == null && !running && seconds > 0;
  // The fuse APPEARS a lead before the burn window (owner 2026-10-27: appear at 0:21, break down from 0:20). The
  // charge reads 0 through the lead (chargeElapsed clamps), so it sits whole; the sound still waits for `lit`.
  const appearing = preview == null && !inCombat && !covered && !quiet
    && seconds <= fuseAppearsAt(chargeWindow, getFuseCfg().appearLeadS);
  // What is DRAWN: lit (or appearing), and End Turn not yet pressed. Everything visual keys on `shown`; the sound
  // keys on `lit`.
  const shown = (lit || appearing) && !released;
  // The VISUAL hold: the clock is held while the fuse shows (the appear lead included). `held` above stays the sound's.
  const heldFx = shown && preview == null && !running && seconds > 0;
  const heldRef = useRef(heldFx);
  heldRef.current = heldFx;
  // Keep the fuse mounted for a short exit when it stops being lit instead of snapping to null. `mounted` holds the
  // DOM through it; `exit` picks the look (fusePhase.ts): before 0:00 the remaining fuse FLASHES and fades very
  // quickly (owner ask); at/after 0:00 the gem's End Turn strike carries the release, so it just clears.
  const [mounted, setMounted] = useState(shown);
  const [exit, setExit] = useState<FuseExit | null>(null);
  useEffect(() => {
    // Perf-log correlator (audit 2026-08-06): the glyph window is a HYPOTHESIS for shop sluggishness. These marks
    // bracket the lit window in the frame timeline, so an exported slow session shows whether bad frames cluster
    // inside it — measurement before surgery, per the perf doctrine.
    perfMonitor.mark(shown ? 'chargeglyph:lit' : 'chargeglyph:out');
    if (shown) { setMounted(true); setExit(null); return; }
    if (!mounted) return;                 // already unmounted — nothing to fade
    const kind = fuseExitKind(turnClock.get());
    setExit(kind);                         // lit → unlit while on screen: flash-and-fade, or release with the strike
    if (kind === 'release') {
      for (const c of [canvasRef.current, gemRef.current]) c?.getContext('2d')?.clearRect(0, 0, c.width, c.height);
    }
    const t = window.setTimeout(() => { setMounted(false); setExit(null); }, getFuseCfg().flashOutMs);
    return () => window.clearTimeout(t);
  }, [shown, mounted]);
  // The charge-build sound fades out when the CHARGE unlights (End Turn → combat, covered, Versus quiet) — exactly as
  // before the visual could exit early on the press. It is a fire-and-forget clip that would otherwise keep playing
  // under combat.
  const wasLitRef = useRef(lit);
  useEffect(() => {
    if (wasLitRef.current && !lit) stopTurnCharge();
    wasLitRef.current = lit;
  }, [lit]);
  // If the whole component unmounts mid-charge (a new run remounts Recruit via its runKey), the long build clip
  // must die with it — the fade path above only runs while mounted.
  useEffect(() => () => stopTurnCharge(), []);

  // THE CHARGE-BUILD SOUND rides the clock (R-TIMER-SYNC-01). It sounds while the glyph is lit and the clock is
  // moving, and always plays from the clip position that matches the clock: the 21 s `turncharge` build is cut so
  // its peak lands on 0:00 when started with 20 s left, so it starts `elapsed` seconds in. That one rule covers every
  // entry: the clock ticking into the window (offset 0), a resume from a hold (offset = where the clock froze), a
  // Save & Continue or a covering surface closing onto an in-window clock (offset = the time already gone). A hold
  // fades it out quickly; unlighting is the fade-out path's job above. A light at a dead clock (menu closed after
  // time-up) stays silent, and reaching 0 does not flip `audible`, so the tail rings out over the collapse.
  const audible = lit && preview == null && !held;
  useEffect(() => {
    if (!audible) {
      if (held) stopTurnCharge(CHARGE_HOLD_FADE_MS);
      return;
    }
    if (turnClock.get() <= 0) return;
    sfx.turnCharge(chargeElapsed(chargeWindow, performance.now()));
  }, [audible, held, chargeWindow]);

  // SET-UP, once per light: measure the fuse box and the End Turn gem ONCE (screen space → stage px; never per frame,
  // perf north star; again only on a window resize), size both canvases, and start a fresh seeded sim. A light that
  // starts mid-window is pre-warmed (a short, step-capped fast-forward so debris is already in flight); a light onto
  // a dead clock goes straight to the charged hum — no collapse burst, no sound.
  useEffect(() => {
    if (!shown) return;
    const box = boxRef.current, behind = canvasRef.current, gemC = gemRef.current;
    if (!box || !behind || !gemC) return;
    let cfg = getFuseCfg();
    let renderer: FuseRenderer;
    try { renderer = new FuseRenderer(cfg); } catch { return; } // no 2D canvas (a test DOM): the burn still paints
    const seed = fuseSeed.locked ?? randomSeed();
    const sim = new FuseSim(cfg, seed);
    const fx: FuseFx = {
      sim, renderer, seed, boxW: 0, lastPreview: 0,
      geom: { fuseX0: 0, fuseX1: 0, fuseY: 0, fuseThick: 0, gemX: 0, gemY: 0 },
      behindView: { ox: 0, oy: 0, scale: 1, dpr: 1 }, gemView: { ox: 0, oy: 0, scale: 1, dpr: 1 },
      behindCtx: behind.getContext('2d'), gemCtx: gemC.getContext('2d'),
    };
    const applyStatic = (): void => {
      for (const el of [box, behind, gemC]) {
        el.style.setProperty('--flash-ms', `${cfg.flashOutMs}ms`);
        el.style.setProperty('--flash-peak', String(cfg.flashOutPeak));
      }
      box.style.setProperty('--appear-ms', `${cfg.appearFlashMs}ms`);
      box.style.setProperty('--appear-peak', String(cfg.appearFlashPeak));
      box.style.setProperty('--feather', `${cfg.burnFeather}%`);
    };
    const measure = (): void => {
      const br = rectToStage(box.getBoundingClientRect());
      const parent = (box.offsetParent as HTMLElement | null) ?? box.parentElement;
      const pr = parent ? rectToStage(parent.getBoundingClientRect()) : { left: 0, top: 0 };
      const gemEl = document.querySelector('.etbwrap .etb-gembox') ?? document.querySelector('.etbwrap');
      const gr = gemEl ? rectToStage(gemEl.getBoundingClientRect()) : null;
      const [a0, a1] = fuseArtSpan(br.width, br.height);
      fx.span = [a0, a1];
      const fuseY = br.top + br.height / 2;
      const g: FuseGeom = {
        fuseX0: br.left + a0 * br.width, fuseX1: br.left + a1 * br.width, fuseY, fuseThick: br.height * 0.18,
        gemX: gr ? gr.left + gr.width / 2 : br.right, gemY: gr ? gr.top + gr.height / 2 : fuseY,
      };
      fx.geom = g;
      fx.boxW = br.width;
      const scale = stageScale();
      const dpr = Math.min(window.devicePixelRatio || 1, 2) * pageScale();
      // Behind-cards canvas: from the fuse's left tip to past the gem, tall enough for the debris to fan out.
      const pad = 180;
      const left = Math.min(g.fuseX0, g.gemX) - pad, right = Math.max(g.fuseX1, g.gemX) + cfg.captureR + pad;
      const top = Math.min(g.fuseY, g.gemY) - pad, bottom = Math.max(g.fuseY, g.gemY) + pad;
      Object.assign(behind.style, { left: `${left - pr.left}px`, top: `${top - pr.top}px`, width: `${right - left}px`, height: `${bottom - top}px` });
      behind.width = Math.max(1, Math.round((right - left) * scale * dpr));
      behind.height = Math.max(1, Math.round((bottom - top) * scale * dpr));
      fx.behindView = { ox: left, oy: top, scale, dpr };
      renderer.resetBehind(); // a resized canvas is blank, and last frame's rectangle no longer means anything
      // Gem canvas: a square over the button (fixed inside the stage, so stage px are its coordinates).
      // Pieces over the End Turn button draw ON TOP of it (owner 2026-10-27): the gem pass covers the button.
      const btn = document.querySelector('.etbwrap');
      const br2 = btn ? rectToStage(btn.getBoundingClientRect()) : null;
      const buttonR = br2 ? Math.max(br2.width, br2.height) / 2 : 0;
      renderer.setMinCapture(buttonR);
      const half = gemCanvasHalf(cfg, buttonR);
      Object.assign(gemC.style, { left: `${g.gemX - half}px`, top: `${g.gemY - half}px`, width: `${half * 2}px`, height: `${half * 2}px` });
      gemC.width = gemC.height = Math.max(1, Math.round(half * 2 * scale * dpr));
      fx.gemView = { ox: g.gemX - half, oy: g.gemY - half, scale, dpr };
    };
    applyStatic();
    measure();
    const pv = previewRef.current;
    const win = windowRef.current;
    const charge = pv != null ? pv : (win > 0 ? chargeElapsed(win, performance.now()) / win : 0);
    if ((pv == null && fusePhaseOnLight(turnClock.get()) === 'charged') || charge >= 1) {
      sim.collapse(); // straight to the charged hum, off-screen and bounded (no burst, no sound)
      for (let i = 0; i < 300 && !sim.collapseDone; i++) sim.step(1 / 60, 1, fx.geom);
    } else {
      if (charge * (pv == null ? win : CHARGE_SECONDS) > 0.5) sim.prewarm(charge, fx.geom);
      sim.sparkle(cfg.appearSparkles, charge, fx.geom); // the appear burst, with the CSS flash (owner 2026-10-27)
      sfx.fuseAppear(); // ...and a soft crystal glint (owner 2026-10-27: "nothing crazy", an existing sound)
    }
    fxRef.current = fx;
    const onCfg = (): void => { cfg = getFuseCfg(); sim.setCfg(cfg); renderer.setCfg(cfg); applyStatic(); measure(); };
    window.addEventListener('resize', measure);
    window.addEventListener(FUSE_CFG_EVENT, onCfg);
    return () => {
      window.removeEventListener('resize', measure);
      window.removeEventListener(FUSE_CFG_EVENT, onCfg);
      fxRef.current = null;
    };
  }, [shown]);

  // THE FRAME LOOP: one rAF while lit and running — paint the burn, step the sim, draw both passes.
  useEffect(() => {
    if (!shown) return;
    let lastBurn = '';
    const paint = (charge: number): void => {
      const box = boxRef.current;
      if (!box) return;
      const [a0, a1] = fxRef.current?.span ?? fuseArtSpan(box.offsetWidth, box.offsetHeight);
      const burn = a0 + (a1 - a0) * Math.min(1, Math.max(0, charge));
      const key = burn.toFixed(4);
      if (key === lastBurn) return;         // the charged wait writes nothing (flat cost however long it lasts)
      lastBurn = key;
      box.style.setProperty('--burn', key);
    };
    const simFrame = (charge: number, dt: number, now: number): void => {
      const fx = fxRef.current;
      if (!fx) return;
      const { sim, renderer, geom } = fx;
      // Dev tuner replay (Play / Show 0:00 / a scrub backwards): a fresh light — new roll, the appear burst + flash.
      if (previewRef.current != null && charge < 0.999 && (sim.mode !== 'charging' || charge < fx.lastPreview - 0.02)) {
        fx.seed = fuseSeed.locked ?? randomSeed();
        sim.reset(fx.seed);
        sim.sparkle(getFuseCfg().appearSparkles, charge, geom);
        sfx.fuseAppear();
        const box = boxRef.current;
        if (box) { box.style.animation = 'none'; void box.offsetWidth; box.style.animation = ''; }
      }
      if (previewRef.current != null) fx.lastPreview = charge;
      // 0:00 reached while lit: everything collapses into the gem with a burst (lands with sfx.turnExplode()).
      if (charge >= 1 && sim.mode === 'charging' && !heldRef.current) { sim.collapse(); renderer.burst(); }
      if (!heldRef.current) sim.step(dt, charge, geom);
      renderer.drawFrame(fx.behindCtx, fx.gemCtx, sim, geom, fx.behindView, fx.gemView, charge, now / 1000);
    };
    const chargeNow = (): number => {
      if (previewRef.current != null) return previewRef.current; // dev preview: pin to the forced charge (no clock)
      // Live: a pure function of the clock (whole seconds gone + how far into this one), so it hits 1 EXACTLY as the
      // clock reaches 0, and a held clock reads the same value every call.
      return chargeWindow > 0 ? chargeElapsed(chargeWindow, performance.now()) / chargeWindow : 0;
    };
    // Frozen where the clock stopped: one paint + one draw (no sim step), no rAF while held.
    if (heldFx) { const c = chargeNow(); paint(c); simFrame(c, 0, performance.now()); return; }
    let raf = 0;
    // PHONES (R-PHONE-CHARGE-30HZ-01): each write of the burn changes the fuse's mask, which repaints it. A 120 Hz
    // iPhone paid that 120 times a second for the last 20 s of every shop. The fuse moves about a layout px a frame,
    // so ~30 writes a second look the same and cost a quarter; the sim steps on the same beat.
    // Desktop paints every frame, as before: since R-PERF-FUSE-BURN-01 (2026-11-18) the burn write is transform-only
    // (styles.css `.fuse-burn`), so it repaints nothing, and the motion stays as smooth as the display.
    let last = -Infinity;
    let lastStep = performance.now();
    const draw = (now: number): void => {
      if (!PHONE_GPU || now - last >= PHONE_CHARGE_PAINT_MS) {
        last = now;
        const c = chargeNow();
        paint(c);
        // Never one giant catch-up step (a backgrounded tab, a long frame): cap it.
        const dt = Math.min(0.25, Math.max(0, (now - lastStep) / 1000));
        lastStep = now;
        simFrame(c, dt, now);
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [shown, heldFx, chargeWindow, preview]);

  // Render the moment `lit` is true — `mounted` only HOLDS the DOM through the exit. `mounted` alone lags one
  // commit behind `lit` (it's set by an effect), and gating the render on it meant the `[lit]`-keyed set-up/paint
  // effects fired BEFORE the canvas/fuse existed on any re-light where the fuse had been away (turn 2+, where it
  // lights mid-shop) — the engine grabbed null refs and never started. Turn 1 escaped only because the very
  // first render seeded `mounted` from an already-true `lit`.
  if (!shown && !mounted) return null;
  const exitCls = exit === 'flashFade' ? ' flashout' : exit === 'release' ? ' fading' : '';
  return (
    <>
      <div className={`chargeglyph${exitCls}${heldFx ? ' held' : ''}`} ref={boxRef} aria-label={`${seconds}s left`} aria-hidden="true">
        <div className="fuse-burn"><div className="fuse-body" /></div>
      </div>
      <canvas className={`charge-motes${exitCls}`} ref={canvasRef} aria-hidden="true" />
      {createPortal(<canvas className={`fuse-gemfx${exitCls}`} ref={gemRef} aria-hidden="true" />, stageHost())}
    </>
  );
});

/** Cards that reference another card → hovering shows it as a popup. The token a card summons /
 *  creates, or the Fodder it buffs / consumes (so the player can read what it does, and see the
 *  *current* buffed Fodder for Ritualist & co). */
/** A referenced token/spell card view. A referenced SPELL (a caster's Growth / Lantern) folds in the run's live
 *  spell power via `spellLive`, so hovering the caster shows the spell's CURRENT value — the reason the caster's
 *  own text no longer restates it. A token folds in its persistent buff: Fodder ('fred') gets Ritualist's buff,
 *  the Imp token ('impscrap') the run-wide `impBuff` — so each popup shows the token's current stats. */
export function tokenRefView( // exported for tokenRefView.test.ts (bug 86340900 regression)
  id: string,
  cardBuffs?: Record<string, { attack: number; health: number }>,
  impBuff?: { attack: number; health: number },
  spellLive?: { a: number; h: number; ftb: number; ftbH: number; goldSpent: number; goldPouchValue?: number; tier?: number; growthBonus?: number; anySpellsThisTurn?: number; /** Set 4: what a previewed Whisper (Galas's Tome on hover) reads. */ spellsCast?: number; rubyCasts?: number; whisperImprove?: Record<string, number>; /** Juggler × Ancients: `carnivalCoinLive(run)`. */ carnivalCoin?: { gold: number; attack: number; health: number } },
  rubyBonus?: { attack: number; health: number },
  /** The Rubies on the minion whose popup this is (+ its gild) — sizes the Gemheart Golem preview. */
  ownerRuby?: { attack: number; health: number; golden?: boolean },
  /** The run's Clue value above base — a previewed Clue (Inspector Pell's hover) prints what it grants NOW. */
  clueBonus?: number,
  /** Rune of Falling Embers' Star Crash extra — a previewed Star Crash prints what it grants NOW. */
  starCrashBonus?: { attack: number; health: number },
  /** THE FULL live inputs (`liveOptsFromRun`). When given, a referenced SPELL prints through `liveCardText`, the chain the
   *  hand / Shop / Discover use, instead of the partial `spellLive` subset (R-TEXT-SURFACES-01, 2026-10-14). */
  live?: ShopViewOpts,
): CardView {
  const c = CARD_INDEX[id];
  // GEMHEART GOLEM: its stats come from the Rubies on the minion that summons it, so previewing a flat 1/1
  // was a lie about what you'd get (owner 2026-08-06: "the gemheart golem preview should show the stats it
  // will have from that unit"). Mirrors `deathrattleSummonRubyStats` exactly: (1 + owner's Ruby tally) × the
  // owner's gild. `ownerRuby` is absent everywhere except the referenced-card popup, so every other caller
  // keeps the printed token.
  if (id === 'gemheart-shard' && ownerRuby) {
    const g = ownerRuby.golden ? 2 : 1;
    const a = (c.attack + ownerRuby.attack) * g;
    const h = (c.health + ownerRuby.health) * g;
    return {
      name: c.name, cardId: c.id, tribe: c.tribe, universalTribe: !!c.universalTribe,
      attack: a, health: h, keywords: c.keywords, tier: c.tier, text: c.text,
      baseAttack: c.attack, baseHealth: c.health, // so the Ruby-fed gain reads green against the printed 1/1
    };
  }
  // A RUBY previews at what it is worth RIGHT NOW — base 1/1 plus the run's accrued `rubyBonus` (owner
  // 2026-07-25: hovering a card that mentions Rubies should show the Ruby at its current value). Handled
  // before the generic spell branch because a Ruby is flagged `spell` but has no spell-power text of its own.
  if (c.ruby) {
    const a = c.attack + (rubyBonus?.attack ?? 0);
    const h = c.health + (rubyBonus?.health ?? 0);
    return {
      name: c.name, cardId: c.id, tribe: c.tribe, universalTribe: !!c.universalTribe,
      attack: a, health: h, keywords: c.keywords, tier: c.tier,
      // The Ruby's own text has to read live too, or the preview would promise "+1/+1" while granting +3/+3.
      // Same helper the shop's spell slot uses, so the two surfaces can't disagree.
      text: spellDisplayText(c.id, 0, 0, 0, 0, 0, 0, { rubyBonus }),
      spell: c.spell, ruby: true, target: c.target,
      baseAttack: c.attack, baseHealth: c.health, // so the gain reads green against the printed 1/1
    };
  }
  if (c.spell && live) {
    return {
      name: c.name, cardId: c.id, tribe: c.tribe, tribe2: c.tribe2, universalTribe: !!c.universalTribe,
      attack: c.attack, health: c.health, keywords: c.keywords,
      text: liveCardText(c.id, offerLiveTextParams(false, live, c.id)).text,
      tier: c.tier, spell: c.spell, target: c.target,
      baseAttack: c.attack, baseHealth: c.health,
    };
  }
  if (c.spell && spellLive) {
    return {
      name: c.name, cardId: c.id, tribe: c.tribe, tribe2: c.tribe2, universalTribe: !!c.universalTribe,
      attack: c.attack, health: c.health, keywords: c.keywords,
      // `rubyBonus` rides along so a previewed Veinstorm (Storm Chaser's hover) prints the LIVE Ruby value —
      // this path fed the Ruby branch above but starved the spell branch, so Veinstorm previewed at +1/+1
      // while the real cast paid more (owner report 2026-08-08).
      // `growthBonus` rides along too, so Mushy's referenced-Growth popup (and the combat fly-in) prints the
      // Rune of Living Growth-improved value — this chain starved it while the shop/spell-slot chains threaded
      // it, so the popup promised the base +1/+1 (player report 2026-08-27, bug 86340900).
      text: spellDisplayText(c.id, spellLive.a, spellLive.ftb, spellLive.h, spellLive.goldSpent, spellLive.ftbH, spellLive.goldPouchValue ?? 0, { tier: spellLive.tier, rubyBonus, clueBonus, anySpellsThisTurn: spellLive.anySpellsThisTurn, growthBonus: spellLive.growthBonus, spellsCast: spellLive.spellsCast, rubyCasts: spellLive.rubyCasts, whisperImprove: spellLive.whisperImprove, carnivalCoin: spellLive.carnivalCoin }),
      tier: c.tier, spell: c.spell, target: c.target,
      baseAttack: c.attack, baseHealth: c.health,
    };
  }
  const cb = id === 'impscrap' ? (impBuff ?? { attack: 0, health: 0 }) : (cardBuffs?.[id] ?? { attack: 0, health: 0 });
  return {
    name: c.name, cardId: c.id, tribe: c.tribe, tribe2: c.tribe2, universalTribe: !!c.universalTribe,
    attack: c.attack + cb.attack, health: c.health + cb.health,
    keywords: c.keywords, text: c.text, tier: c.tier, spell: playsAsSpell(c) || c.spell, // the Triple Reward is a spell to read, as in the hand
    baseAttack: c.attack, baseHealth: c.health,
  };
}

/**
 * The view for a card a combat effect is CONJURING into your hand — the previews that play during the
 * replay (the fly-in card and the growing hand). Stats come from `conjuredStats`, the same sim helper the
 * reducer settles the real card with, so what flies to your hand is what lands in it.
 *
 * It used to build these previews from base stats + the per-card enchant only, while the reducer also
 * added the creation-time tribe auras — so a Chorus Engine Attachment flew in looking base and then
 * visibly jumped once combat ended (owner report 2026-07-19). Don't recompute these by hand.
 */
export function conjuredView(cardId: string, run: RunState): CardView | null { // exported for the cast preview layer (same live chain as the combat fly-ins)
  const def = CARD_INDEX[cardId];
  if (!def) return null;
  // FULLY LIVE (owner report 2026-08-06: "combat granted spells do not show current values until after
  // combat"). This builder used to pass `undefined` for the live spell state, so tokenRefView fell through
  // to the STATIC def text — every spell-power-scaled grant (Growth, the Ales, Staff of Guel, …) and every
  // scaling granted minion flew in at base and snapped live only at settle. Rubies alone were fixed this way
  // on 2026-08-04 (`run.rubyBonus` below); this finishes the job for everything else.
  // The …Live readers, so a spell granted DURING combat flies in printing the value it would cast for right
  // now — the fight's spell power and escalation included (owner report 2026-09-22).
  const spellLive = {
    a: spellAttackBonusLive(run), h: spellHealthBonusLive(run),
    ftb: spellEscalationLive(run).attack, ftbH: spellEscalationLive(run).health,
    goldSpent: countedGoldSpentThisTurn(run), goldPouchValue: run.goldPouchValue, tier: run.tier,
    growthBonus: run.growthBonus, anySpellsThisTurn: anySpellsCastThisTurn(run),
    spellsCast: run.spellsCast, rubyCasts: run.rubyCasts, whisperImprove: run.whisperImprove,
    carnivalCoin: carnivalCoinLive(run),
  };
  const live = liveOptsFromRun(run);
  const base = tokenRefView(cardId, run.cardBuffs, run.impBuff, spellLive, run.rubyBonus, undefined, run.clueBonus, run.starCrashBonus, live);
  // Spells carry no stats to aura — with `spellLive` threaded, tokenRefView's view is now right for them.
  if (def.spell) return base;
  // A granted MINION reads like a shop offer of itself: the full live-text chain, not the printed base.
  const lt = liveCardText(cardId, offerLiveTextParams(false, live, cardId));
  return { ...base, text: lt.text, ...conjuredStats(run, def) };
}

provideRefViewBuilders({ conjuredView, tokenRefView });

interface ShopViewOpts {
  /** THE SHARD WEAVER: Shards bought so far, for the Surge Shard's number, and what a Shard costs now. */
  shardsBought?: number;
  /** The last Shard bought, by card id (Matching Cut). */
  lastShard?: string;
  shardsFree?: boolean;
  /** Vaultkeeper: the run-wide "Dragons or Dwarves played this game" tallies (`RunState.tribeUnionPlays`), so an offer prints its improved gain. */
  tribeUnionPlays?: Record<string, number>;
  /** Rune of Drakko: the run's type overrides (`RunState.cardTribes`), so a Shop offer's tribe line reads them too. */
  cardTribes?: Record<string, Tribe[]>;
  /** Juggler: his Gold Pouches also buff the board, so the card must print that. */
  juggler?: boolean;
  /** Juggler × Ancients (Fortune's 3 Gold, War's improved buff): what a Carnival Coin prints right now. */
  carnivalCoin?: { gold: number; attack: number; health: number };
  /** "Freedom" rift: the first minion this turn is free → every minion offer shows a 0-Gold price until one is bought. */
  freeFirstBuy?: boolean;
  /** END-OF-TURN animation: the running shop-buff delta this offer has accumulated across the beats so far
   *  (Moira re-firing Market Tormentor / Contract Butcher's Shout). Added to the DISPLAYED stats so the number
   *  ticks up in real time on the beat, rather than jumping only after the phase commits (owner ask 2026-08-12).
   *  In effective (post-golden, display) terms — it comes straight from `offerBuyStats` deltas. */
  /** A number still on its way: added by an End of Turn beat, or (below zero) held back until its Start of Turn beat. */
  eotBuff?: { attack: number; health: number };
  spellCostMod?: number;
  cardBuffs?: Record<string, { attack: number; health: number }>;
  spellBonus?: number;
  spellBonusH?: number;
  frontToBackBonus?: number;
  frontToBackBonusH?: number;
  growthBonus?: number;
  undeadAtk?: number;
  undeadHp?: number;
  /** Rune of the Grim Toast: the Undead Aura a NON-Undead Dwarf offer also shows (`grimToastFold`). */
  grimToast?: { attack: number; health: number };
  /** Deathswarmer / Forsaken Weaver / Karthus run-wide "+Attack to your Undead" — baked into the stats
   *  on buy, so the tavern shows it too ("wherever they are"), matching what the offer becomes once bought. */
  undeadBuyAtk?: number;
  /** Squirl Scout / Scrap Herald run-wide buy auras — previewed on a matching offer so it shows its bought stats. */
  beastBuyAtk?: number;
  beastBuyHp?: number;
  magneticBuyAtk?: number;
  magneticBuyHp?: number;
  /** How many times a spell offer will cast right now (Nimbus doubling / Yazzus) — drives the "×N" badge. */
  castMult?: number;
  /** The run-wide shop buy-bonus a purchased minion inherits: the PERMANENT `tavernBuyBonus` PLUS the
   *  per-turn `tavernBuyBonusTurn` layer (Rune of the Merchant's Chorus, Night Market Horror). Both are
   *  folded by the caller, exactly as `offerBuyStats` folds them — the shop row and the buy must agree, and
   *  omitting the per-turn half meant a shop that promised +2/+2 and rendered the printed base (owner report
   *  2026-08-20). */
  tavernAtk?: number;
  tavernHp?: number;
  /** The per-source ledger behind the PERMANENT half (`run.tavernBuyBonusSources`) — the inspect breakdown
   *  prints one line per source ("Rune of Reinvestment", "Contract Butcher"…) instead of one "Tavern" line. */
  tavernSources?: Record<string, { atk: number; hp: number }>;
  /** Run-wide Deathrattles triggered this game — so a tavern Grim offer shows its live scaling buff. */
  deathrattlesTriggered?: number;
  /** More run-wide live-text inputs so EVERY scaling offer (Guel, Taragosa, Spirit Worgen, Soulsman, …)
   *  shows its current value in the shop, not just Grim. */
  spellsCast?: number;
  spellsThisTurn?: number;
  soulsmanGold?: number;
  /** The run's Imp Aura (run-wide "Improve your Imps by +A/+H") — Chef Raag's offer shows its live grant. */
  impAura?: { attack: number; health: number };
  /** Rubies cast this run — the other half of the spell umbrella Vaultkeeper/Herzog read. */
  rubyCasts?: number;
  fodderConsumed?: { attack: number; health: number };
  /** Gold spent this turn — Patch Job's live total. */
  goldSpent?: number;
  /** Gold spent across the whole RUN — Ancient Wanderer's live "+A/+H" (a different meter from the per-turn
   *  `goldSpent` above; the card names which one it means). */
  goldSpentRun?: number;
  /** Rune of Pillaging's raised Gold Pouch payout — the pouch shows its live value. */
  goldPouchValue?: number;
  /** Card ids played this turn — Pack Leader / Spirit Worgen per-play scaling. */
  playedThisTurn?: string[];
  /** Squirl Scout's run-wide accrued grant size. */
  squirlScoutBuff?: number;
  conductorBuff?: number;
  orchestralImproves?: number;
  /** Dwarven Ales cast this turn — Drunken Oaf's offer shows how many times it will actually repeat. */
  alesThisTurn?: number;
  /** Held Equipment whose charge is still unspent this turn — Shredder's live End-of-Turn total. */
  unusedEquipment?: number;
  /** Gilligan: payouts so far of the improving Quest Rewards, by card id. */
  questBuffImprove?: Record<string, number>;
  /** Shop spells bought this turn. Scrollz prints whether its first-spell discount is still ready. */
  shopSpellsBought?: number;
  /** Name of the most recent spell cast this run — Steward of Spells shows what it copies. */
  lastSpellName?: string;
  firstSpellThisTurnName?: string;
  lastSpellThisTurnName?: string;
  topTribe?: string | null;
  /** Live minion price (Rune of Cadence's armed discount folded in); falls back to the config default. */
  minionCost?: number;
  /** The run's Ruby bonus (Set 2) — Veinstorm shows the live Ruby stat line it grants the shop. */
  rubyBonus?: { attack: number; health: number };
  clueBonus?: number;
  starCrashBonus?: { attack: number; health: number };
  revelerX?: number; revelerExtra?: { attack: number; health: number };
  /** Festival Treasurer's banked Spirit discount (shop only) — its live text names it. */
  spiritDiscount?: number;
  spiritsPlayed?: number;
  /** Set 3 — spells of any kind cast this turn (Stellar Chorus's live total). */
  anySpellsThisTurn?: number;
  /** SHOP spells cast this turn (R-SHOPSPELL-01) — Cinderchef's live per-Rally gain. */
  shopSpellsThisTurn?: number;
  /** Whether this run can actually reach Tier 7 — Beyond the Summit only promises it when true. */
  tier7Access?: boolean;
  /** The run's tavern tier — Lantern Light's shop-slot text scales with it (audit 2026-08-06: the slot was
   *  the ONE surface not passing it, so the spell read base there and live everywhere else). */
  tier?: number;
  /** The run state the (Both) predicate reads — a Choose One offer whose branches are already all enabled
   *  prints (Both) in the tavern too, not a choice the shop is lying about. Built ONLY by
   *  `chooseBothStateOf`: every field is required there precisely so a surface cannot drop one, which is how
   *  the Prismatic Pick's charge went unpainted (owner report 2026-08-31). */
  chooseBothState?: ChooseBothState;
  /** Set 4: the run's Whisper improvements (Runebind), so a Tolan offer prints its live Whisper value. */
  whisperImprove?: Record<string, number>;
  /** Runes that change a card's printed RULE (the green note) — an offer wears it like the card in hand does. */
  runeFlags?: LiveTextParams['runeFlags'];
  /** Rune of the Mammoth owned (the Mammoth's text goes symmetric) — on an offer too. */
  runeMammoth?: boolean;
  /** The run's tier ceiling — the Discover spell's printed tier clamps to it on every surface. */
  maxTier?: number;
  /** Rune of Mastery's Improve repeats — Spirit Worgen's per-spell scaling prints the same on an offer as in hand. */
  improveReps?: number;
  /** Starpath Vendor / Sugarnova's banked next-Shop-spell bonus: `spellBonus` folds it, and a GIFT subtracts it back out
   *  (it neither reads nor spends it) on every surface, not only in hand. */
  nextSpellBonus?: { attack: number; health: number };
}

/**
 * The HAND row's run-wide live-text inputs (`instView`'s `live`). Module level and exported so the live-text surface
 * audit (`liveTextSurfaces.test.ts`) builds the hand exactly as the screen does.
 */
export function handLiveOf(run: RunState, cardBuffsLive: Record<string, { attack: number; health: number }>, sellState: SellTextState) {
  return { lastShard: run.nexus ? coreOf(run)?.core!.last : undefined /* Matching Cut names it */, grimToast: grimToastFold(run), unityAura: unityAuraFold(run), undeadBuyAtk: run.undeadBuyAtk, soulsmanGold: run.soulsmanGold ?? 0, nextSpellBonus: run.nextSpellBonus, cardBuffs: cardBuffsLive, cardTribes: run.cardTribes /* Rune of Drakko: a re-typed card counts for its run tribes in hand too */, growthBonus: run.growthBonus /* Rune of Living Growth: the hand's Growth starved it (R-TEXT-SURFACES-01) */, impAura: run.impBuff, rubyCasts: run.rubyCasts, tribeUnionPlays: run.tribeUnionPlays ?? {} /* Vaultkeeper: the run-wide improve tally ({} = none yet, never the copy's own) */, goldSpent: countedGoldSpentThisTurn(run), goldSpentRun: countedGoldSpent(run), goldPouchValue: run.goldPouchValue, playedThisTurn: run.playedThisTurn, squirlScoutBuff: squirlScoutBuffLive(run), conductorBuff: conductorBuffLive(run), orchestralImproves: orchestralImprovesLive(run), alesThisTurn: run.alesCastThisTurn, unusedEquipment: unusedEquipmentCount(run), questBuffImprove: run.questBuffImprove, shopSpellsBought: shopSpellsBoughtThisTurn(run), lastSpellName: run.lastSpellCastId ? CARD_INDEX[run.lastSpellCastId]?.name : undefined, firstSpellThisTurnName: run.firstSpellThisTurnId ? CARD_INDEX[run.firstSpellThisTurnId]?.name : undefined, lastSpellThisTurnName: run.lastSpellThisTurnId ? CARD_INDEX[run.lastSpellThisTurnId]?.name : undefined, topTribe: dominantBoardTribe(run), frontToBackBonusH: spellEscalationLive(run).health, improveReps: run.runeMastery ? 1 + runeStacksOf(run, 'rune_mastery') : 1, rubyBonus: rubyStatBonus(run), clueBonus: run.clueBonus, starCrashBonus: run.starCrashBonus, revelerX: run.revelerX, revelerExtra: run.revelerExtra, spiritDiscount: run.spiritDiscount, spiritsPlayed: spiritsPlayedThisTurn(run), shopSpellsThisTurn: run.shopSpellsThisTurn ?? 0 /* Cinderchef */, anySpellsThisTurn: anySpellsCastThisTurn(run) /* Stellar Chorus's live total in HAND — the shop chain threaded it, this one starved it (owner report 2026-09-12) */, tier7Access: hasTier7Access(run), grimoireCharged: (run.grimoireMult ?? 0) > 1, runeMammoth: !!run.questFlags?.runeMammoth, runeFlags: runeTextFlagsOf(run), chooseBothState: chooseBothStateOf(run), sellState, whisperImprove: run.whisperImprove /* Set 4: Runebind's run-wide improvement (Whisper + Tolan text) */, carnivalCoin: carnivalCoinLive(run) /* Juggler x Ancients: Fortune's Gold, War / Time's improved buff on a Coin in hand (R-ANCJUGGLER-COIN-HAND-TEXT-01) */ };
}

/** One HAND card's view, exactly as the hand row builds it (spells carry their cast count, minions the in-hand flag). */
export function handCardView(run: RunState, m: BoardCard, live: ReturnType<typeof handLiveOf>, override?: { attack: number; health: number }): CardView {
  const def = CARD_INDEX[m.cardId];
  return instView(m, run.tier, override, spellAttackBonusLive(run), spellHealthBonusLive(run), run.spellsThisTurn, run.deathrattlesTriggered, run.undeadAttackBonus, run.undeadHealthBonus, spellEscalationLive(run).attack, run.wave, run.spellsCast, run.cardBuffs?.cling, run.fodderConsumedThisTurn, def?.spell || def?.ruby ? { ...live, castMult: spellCastCount(run, def!, m), aleMag: aleHandMagnitude(run, def!.id) } : { ...live, inHand: true });
}

/** ShopViewOpts assembled from a raw RunState — the live-text inputs for surfaces that preview a card the
 *  player does NOT own yet (hand-grant fly-ins, Discover options). One builder so no surface can drop a
 *  field again: the 2026-08-06 audit found the grant previews passing NOTHING (static def text until combat
 *  settled — the owner's report) and Discover passing 11 of 30 params. */
export function liveOptsFromRun(run: RunState): ShopViewOpts { // exported for the Scene Builder's hover preview (same live-text chain as the shop)
  return {
    cardTribes: run.cardTribes, // Rune of Drakko: the tribe line reads the run's type overrides
    tribeUnionPlays: run.tribeUnionPlays ?? {}, // Vaultkeeper: the run-wide improve tally (owner 2026-10-20); {} = "the player's, none yet", never the copy's own
    cardBuffs: run.cardBuffs, undeadBuyAtk: run.undeadBuyAtk, deathrattlesTriggered: run.deathrattlesTriggered,
    shardsBought: run.nexus ? coreOf(run)?.core!.bought ?? 0 : undefined, lastShard: run.nexus ? coreOf(run)?.core!.last : undefined, shardsFree: !!run.nexus && shardPrice(run, 'shard_stone') === 0,
    spellsCast: run.spellsCast, spellsThisTurn: run.spellsThisTurn, soulsmanGold: run.soulsmanGold,
    impAura: run.impBuff, rubyCasts: run.rubyCasts, fodderConsumed: run.fodderConsumedThisTurn,
    // The …Live readers fold the combat replay's display-only previews, so a Quil/Sporebat/Mammoth casting
    // Front to Back moves the HELD card's number as the cast happens rather than at settle (owner 2026-08-07),
    // and spell power gained mid-fight moves it too (owner 2026-09-22).
    spellBonus: spellAttackBonusLive(run), spellBonusH: spellHealthBonusLive(run),
    frontToBackBonus: spellEscalationLive(run).attack,
    growthBonus: run.growthBonus,
    frontToBackBonusH: spellEscalationLive(run).health,
    goldSpent: countedGoldSpentThisTurn(run), goldSpentRun: countedGoldSpent(run), goldPouchValue: run.goldPouchValue, playedThisTurn: run.playedThisTurn,
    squirlScoutBuff: squirlScoutBuffLive(run), conductorBuff: conductorBuffLive(run), orchestralImproves: orchestralImprovesLive(run), alesThisTurn: run.alesCastThisTurn, unusedEquipment: unusedEquipmentCount(run), shopSpellsBought: shopSpellsBoughtThisTurn(run),
    lastSpellName: run.lastSpellCastId ? CARD_INDEX[run.lastSpellCastId]?.name : undefined,
    firstSpellThisTurnName: run.firstSpellThisTurnId ? CARD_INDEX[run.firstSpellThisTurnId]?.name : undefined,
    lastSpellThisTurnName: run.lastSpellThisTurnId ? CARD_INDEX[run.lastSpellThisTurnId]?.name : undefined,
    topTribe: dominantBoardTribe(run), rubyBonus: rubyStatBonus(run), clueBonus: run.clueBonus, starCrashBonus: run.starCrashBonus, revelerX: run.revelerX, revelerExtra: run.revelerExtra, spiritDiscount: run.spiritDiscount, spiritsPlayed: spiritsPlayedThisTurn(run), anySpellsThisTurn: anySpellsCastThisTurn(run), tier7Access: hasTier7Access(run),
    shopSpellsThisTurn: run.shopSpellsThisTurn ?? 0, // Cinderchef: its live per-Rally gain
    tier: run.tier,
    chooseBothState: chooseBothStateOf(run),
    whisperImprove: run.whisperImprove, // Set 4: Tolan's live Runebind value on a Discover / fly-in
    // The rule notes and run-level text switches the hand and Discover printed and the Shop did not (2026-10-14 audit,
    // R-TEXT-SURFACES-01): every surface now reads them from this one builder.
    juggler: activePowers(run).some((p) => p.kind === 'baldgecoin'), // the wielded power, as `jugglerBuy` (R-HERO-POWER-REPLACED-01)
    carnivalCoin: carnivalCoinLive(run), // Juggler × Ancients: Fortune's Gold, War's improved buff
    runeFlags: runeTextFlagsOf(run),
    runeMammoth: !!run.questFlags?.runeMammoth,
    maxTier: maxTierFor(run.rift),
    improveReps: run.runeMastery ? 1 + runeStacksOf(run, 'rune_mastery') : 1,
    nextSpellBonus: run.nextSpellBonus,
  };
}

/** A Discover option's live text: the offer chain (`liveOptsFromRun`, rune notes and the tier ceiling included). (Both):
 *  a Discovered Choose One the run already makes do both reads as (Both) here too — the option row is where you decide
 *  to take it, so it must not promise a choice it won't ask. Exported for the live-text surface audit. */
export function discoverCardText(run: RunState, cardId: string, cardBuffsLive: Record<string, { attack: number; health: number }>, pick?: BoardCard | null): { text: string; goldenText: string | undefined } {
  return liveCardText(cardId, {
    // `pick` = the sim's preview of what this option becomes (`discoverOfferCard`): a Gilded pick reads its golden
    // text, and a keyword the pick gains (Keshi × War, Rising Echoes, an Echo's Rise, …) prints as it will in hand.
    ...offerLiveTextParams(!!pick?.golden, { ...liveOptsFromRun(run), cardBuffs: cardBuffsLive }, cardId),
    chooseBoth: chooseBothActive(run, undefined, CARD_INDEX[cardId]),
    ...(pick ? { keywords: pick.keywords } : {}),
  });
}

/** The runes that change a card's printed rule (`runeModifiedNote`), read off the run — one builder for every surface. */
export function runeTextFlagsOf(run: RunState): NonNullable<LiveTextParams['runeFlags']> {
  return { matriarch: !!run.runeMatriarch, brokerage: !!run.runeBrokerage, livingTreasure: !!run.questFlags?.runeLivingTreasure, gambling: !!run.runeGambleBoth, vaultkeeper: !!run.runeVaultkeeper, deepBond: !!run.questFlags?.runeDeepBond, highKing: !!run.questFlags?.runeHighKing, uninvitedGuests: !!run.questFlags?.runeUninvitedGuests, griffsNest: !!run.questFlags?.runeGriffsNest, walkThePlank: !!run.questFlags?.runeWalkThePlank, goodBoy: !!run.questFlags?.runeGoodBoy, earthquaking: !!run.questFlags?.runeEarthquaking, symphony: !!run.questFlags?.runeSymphony, insatiability: run.questFlags?.runeInsatiability ? run.flagCopies?.runeInsatiability ?? 1 : 0, grevlinInc: !!run.questFlags?.runeGrevlinInc, indyEvery: ancientIndyEvery(run, INDY_MINION_ID, 5), bankedSpellPower: bankedSpellPowerLive(run) };
}

/** Per-dispatch extras of the Shop row that are not run fields (memoised in the component). */
export interface ShopOfferExtras {
  cardBuffsLive: Record<string, { attack: number; health: number }>;
  /** End-of-Turn playback's running per-offer buff (`eotShopStats`), or null outside it. */
  eotShopStats?: Record<string, { attack: number; health: number }> | null;
}

/**
 * The opts EVERY Shop offer is built with: the minion row, a Spell Cart spell in the row, and the dedicated spell slot.
 * The live-text half is `liveOptsFromRun` (the same builder Discover and the fly-ins use); the rest is what only a Shop
 * offer has (price, the buy auras it previews, the cast count badge). The spell slot used to build its own literal and
 * dropped `tier` (and a dozen more), so Lantern Light read "+1/+1 for each Tavern Tier" there while the copy in hand
 * read its live total (owner report 2026-10-14, R-TEXT-SURFACES-01). Pass `base` to reuse one `liveOptsFromRun` across a row.
 */
export function shopOfferOpts(run: RunState, o: ShopCard, x: ShopOfferExtras, base: ShopViewOpts = liveOptsFromRun(run)): ShopViewOpts {
  const def = CARD_INDEX[o.cardId];
  return {
    ...base,
    cardBuffs: x.cardBuffsLive,
    grimToast: grimToastFold(run),
    freeFirstBuy: (run.rift === 'freedom' || !!run.questFreeFirstBuy) && !run.freeBuyUsedThisTurn && !o.held && !def?.spell,
    tavernAtk: run.tavernBuyBonus.atk + (run.tavernBuyBonusTurn?.atk ?? 0), tavernHp: run.tavernBuyBonus.hp + (run.tavernBuyBonusTurn?.hp ?? 0), tavernSources: run.tavernBuyBonusSources,
    undeadAtk: run.undeadAttackBonus, undeadHp: run.undeadHealthBonus, undeadBuyAtk: run.undeadBuyAtk, beastBuyAtk: run.beastBuyAtk, beastBuyHp: run.beastBuyHp, magneticBuyAtk: run.magneticBuyAtk, magneticBuyHp: run.magneticBuyHp,
    spellCostMod: spellCostReduction(run, def) + ancientEnchantedSpellCut(run, o) + (o.cartCut ? 1 : 0) + (o.quarterCut ?? 0), // Ayse x Fortune: an Enchanted spell costs 2; End of Quarter: the card's rolled cut
    // the charged price, every discount folded (Treasurer / Trade-In / Gift / Cadence) — owner report 2026-09-12;
    // Darah x Ancient of Fortune: a swapped-away minion buys back for 0
    minionCost: def?.spell ? undefined : o.held ? heldOfferPrice(run, o) : offerBuyPrice(run, o).cost,
    castMult: def?.spell || def?.ruby ? spellCastCount(run, def) : undefined,
    eotBuff: x.eotShopStats?.[o.uid],
  };
}

/** (Both) for an OFFER: the shared predicate, given only what a shop card knows (its gilded flag + the run
 *  flags the offer builders already carry). One call site per surface, never a re-implementation of the rule. */
function offerChoosesBoth(cardId: string, golden: boolean, o: ShopViewOpts): boolean {
  return chooseBothActive(o.chooseBothState ?? {}, { golden }, CARD_INDEX[cardId]);
}

/** Build the LiveTextParams for a shop/Discover OFFER (no per-instance accruals — it isn't owned yet). */
function offerLiveTextParams(golden: boolean, o: ShopViewOpts, cardId?: string): LiveTextParams {
  return {
    tier: o.tier ?? 1, golden, cardTribes: o.cardTribes, shardsBought: o.shardsBought, lastShard: o.lastShard,
    spellBonus: o.spellBonus ?? 0, spellBonusH: o.spellBonusH ?? o.spellBonus ?? 0, frontToBackBonus: o.frontToBackBonus ?? 0,
    spellsThisTurn: o.spellsThisTurn ?? 0, spellsCast: o.spellsCast ?? 0, deathrattlesTriggered: o.deathrattlesTriggered ?? 0,
    clingEnchant: o.cardBuffs?.cling, fodderConsumed: o.fodderConsumed,
    undeadBuyAtk: o.undeadBuyAtk ?? 0, soulsmanGold: o.soulsmanGold ?? 0, cardBuffs: o.cardBuffs, impAura: o.impAura, rubyCasts: o.rubyCasts,
    goldSpent: o.goldSpent ?? 0, goldSpentRun: o.goldSpentRun ?? 0, goldPouchValue: o.goldPouchValue ?? 0, playedThisTurn: o.playedThisTurn, squirlScoutBuff: o.squirlScoutBuff, conductorBuff: o.conductorBuff, orchestralImproves: o.orchestralImproves, alesThisTurn: o.alesThisTurn, unusedEquipment: o.unusedEquipment, questBuffImprove: o.questBuffImprove, shopSpellsBought: o.shopSpellsBought,
    lastSpellName: o.lastSpellName, firstSpellThisTurnName: o.firstSpellThisTurnName, lastSpellThisTurnName: o.lastSpellThisTurnName, topTribe: o.topTribe, rubyBonus: o.rubyBonus, tier7Access: o.tier7Access,
    // Set 3: the shared Reveler value, Spirits played this turn, the Clue value — `ShopViewOpts` carried them but
    // this builder dropped them, so a Reveler read its printed "+1" in the shop, on Discover and on a conjured
    // fly-in (owner report 2026-09-10: "Revelers' text needs to show their buff anywhere you find them").
    revelerX: o.revelerX, revelerExtra: o.revelerExtra, spiritDiscount: o.spiritDiscount, spiritsPlayed: o.spiritsPlayed, clueBonus: o.clueBonus, starCrashBonus: o.starCrashBonus, anySpellsThisTurn: o.anySpellsThisTurn,
    shopSpellsThisTurn: o.shopSpellsThisTurn, // Cinderchef: its live per-Rally gain on an offer
    // Vaultkeeper: an offer owns no per-copy tally, but its improve is RUN-WIDE (owner 2026-10-20), so it prints the run's.
    spiritTally: cardId ? runTallyFor(cardId, o.tribeUnionPlays) : undefined,
    chooseBoth: cardId ? offerChoosesBoth(cardId, golden, o) : false,
    whisperImprove: o.whisperImprove, // Set 4: a Tolan offer prints its Whisper's live value
    // The rest of the live inputs `ShopViewOpts` carries (R-TEXT-SURFACES-01, 2026-10-14): Growth's accrual, Front to
    // Back's Health half, the rune rule notes, the Mammoth switch, the tier ceiling, Rune of Mastery's repeats.
    growthBonus: o.growthBonus, frontToBackBonusH: o.frontToBackBonusH ?? o.frontToBackBonus ?? 0, juggler: o.juggler, carnivalCoin: o.carnivalCoin,
    runeFlags: o.runeFlags, runeMammoth: o.runeMammoth, maxTier: o.maxTier, improveReps: o.improveReps, nextSpellBonus: o.nextSpellBonus,
  };
}
/**
 * The accrued buffs a tavern offer carries, as the sim's `foldOfferBuffs` will bake them: the per-source ledger,
 * then whatever `atk`/`hp` carry beyond it (a legacy offer with no breakdown) as 'Tavern buff' — so the inspect
 * lines always sum to the stats the row prints and the buy pays.
 */
function offerAccruedBuffs(card: ShopCard): CardBuff[] {
  const out: CardBuff[] = [];
  let restA = card.atk ?? 0, restH = card.hp ?? 0;
  for (const b of card.buffs ?? []) {
    if (b.attack || b.health) out.push({ ...b });
    restA -= b.attack; restH -= b.health;
  }
  if (restA || restH) out.push({ source: 'Tavern buff', attack: restA, health: restH, count: 1 });
  return out;
}
/**
 * The ledger a Displacement-HELD offer would hand back if it were restored right now: the stashed body's own
 * buffs, then everything the offer accrued while it sat in the Shop (Veinstorm Rubies, Fortify, a legacy
 * `atk`/`hp` with no breakdown as 'Tavern buff'), merged by source, then a Golden Touch gild's base doubling
 * as its own line — the exact fold `restoreHeldOffer` (sim) performs on buy / swap-back. ONE reader for every
 * surface that asks "what buffs does this held offer carry" (the shop card's stats + inspect breakdown, the
 * hover popup that sizes a Gemheart Golem off the owner's Rubies), so none of them can count the body alone
 * (the way the row did before the owner's 2026-09-21 Veinstorm report) or the accrued stamp alone. The merged
 * Ruby line is also exactly what Ruby Transfer steals from a held neighbour (the sim drains both ledgers).
 */
export function heldOfferLedger(card: ShopCard, enchant?: { attack: number; health: number }): { buffs: CardBuff[]; golden: boolean; gild: { attack: number; health: number } } {
  const h = card.held!;
  const c = CARD_INDEX[card.cardId];
  const gilded = !!card.golden && !h.golden; // a Golden Touch on the held offer re-gilds it on the way back
  const own = gildEnchantGain(c, enchant); // a Spear Warden's death bonus doubles with the gild
  const gild = { attack: gilded ? c.attack + own.attack : 0, health: gilded ? c.health + own.health : 0 };
  const buffs: CardBuff[] = (h.buffs ?? []).map((b) => ({ ...b }));
  for (const b of offerAccruedBuffs(card)) {
    if (!b.attack && !b.health) continue;
    const e = buffs.find((x) => x.source === b.source);
    if (e) { e.attack += b.attack; e.health += b.health; e.count += b.count; }
    else buffs.push({ ...b });
  }
  if (gilded) buffs.push({ source: 'Gild', ...gild, count: 1 });
  return { buffs, golden: h.golden || !!card.golden, gild };
}
export function shopView(card: ShopCard, opts: ShopViewOpts = {}): CardView { // exported for shopSpellLiveText.test.ts
  const c = CARD_INDEX[card.cardId];
  if (c.spell) {
    // A tavern spell: its own (modifiable) cost + a tier pill, no stat footer. Its value text
    // reflects active spell bonuses (Spellbinder + Front to Back's escalation) so it shows what
    // it'll actually grant right now.
    // Spell cost reflects the FULL live reduction (stored spellCostMod + Lazarus's board-presence aura),
    // matching the reducer's buy path (`spellCostReduction`). When it's actually cheaper than the printed
    // cost, flag `costChanged` so the coin renders on a green "discount" box (Lazarus on board → green price).
    const base = c.cost ?? 0;
    // A Shard is not a Shop spell: no spell discount reaches it, only the Shard Weaver's Ancient of Fortune (`shardPrice`).
    const cost = CORE_SHARD_INDEX[c.id] ? (opts.shardsFree ? 0 : base) : Math.max(0, base - (opts.spellCostMod ?? 0));
    return {
      name: c.name, cardId: c.id, tribe: c.tribe, attack: 0, health: 0,
      // A shop SPELL renders from `spellDisplayText`, not `liveCardText` — so the (Both) rendering has to be
      // applied here too, or a Facetwright under its rune would read "Choose One:" in the tavern and
      // (Both) everywhere else. Same predicate, same helper.
      // THE ONE CHAIN (R-TEXT-SURFACES-01, 2026-10-14): a Shop spell prints through `liveCardText`, exactly as the same
      // card in hand and on Discover — never a surface-local `spellDisplayText` extras object. That local object starved
      // a live value four times (Veinstorm 2026-08-08, Growth 2026-08-27, Stellar Chorus 2026-09-13, and Star Crash's
      // Falling Embers / Gamble's rune / the rule notes, found by the 2026-10-14 audit). (Both) rides the chain too.
      keywords: c.keywords, text: liveCardText(c.id, offerLiveTextParams(false, opts, c.id)).text,
      cost, costChanged: cost < base, spell: true,
      chooseBothKey: offerChoosesBoth(c.id, false, opts) ? card.uid : undefined, // (Both) marker hook
      target: c.target, tier: c.tier, castMult: opts.castMult,
    };
  }
  // THE STARFORM (set 3 Celestials): a shop token whose printed stats ARE its counter — base + everything baked
  // onto the offer (`offerBuyStats`' Starform branch), NEVER the live shop channels (the sim folds those onto
  // the offer as they happen, so reading them here too would show them twice). Its coin is its LIVE price
  // (owner rule A, 2026-09-13): `opts.minionCost` is the CHARGED price (`offerBuyPrice` — the offer's `cost`,
  // 6 at creation and −1 per refresh, every discount folded), so the coin can never show a price the buy would
  // not take; it reads green only when a discount (or the free first buy) took it below the token's own price.
  // `starform` marks the card for styling.
  if (card.starform) {
    const offerBuffs = (card.buffs ?? []).filter((b) => b.attack || b.health).map((b) => ({ source: b.source, attack: b.attack, health: b.health, count: b.count }));
    const own = card.cost ?? 6;
    const sfCost = opts.freeFirstBuy ? 0 : (opts.minionCost ?? own);
    return {
      name: c.name, cardId: c.id, tribe: c.tribe, tribe2: c.tribe2, universalTribe: !!c.universalTribe,
      attack: c.attack + (card.atk ?? 0) + (opts.eotBuff?.attack ?? 0), health: c.health + (card.hp ?? 0) + (opts.eotBuff?.health ?? 0), keywords: [...c.keywords],
      text: c.text, buffs: offerBuffs.length > 0 ? offerBuffs : undefined,
      cost: sfCost, costChanged: sfCost < own, tier: c.tier, starform: true,
      baseAttack: c.attack, baseHealth: c.health,
    };
  }
  // Displacement: a stashed minion (held) shows its FULL preserved stats / keywords / golden frame, PLUS
  // whatever the offer accrued while it sat in the Shop (`card.atk`/`hp`/`buffs`: Veinstorm Rubies, Fortify) and
  // a Golden Touch gild — exactly what `restoreHeldOffer` hands back on buy / swap-back. It used to read the
  // held body alone, so a Veinstorm on a displaced Chimerus stamped the offer and showed nothing (owner report
  // 2026-09-21). The held offer's `atk`/`hp` are ONLY the accrued Shop buffs (never seeded from the body), so
  // adding them cannot double-count; `baseAttack`/`baseHealth` stay the printed base so the total reads green
  // like any buffed offer. The inspect breakdown lists the body's own buffs, then the offer's, merged by source.
  if (card.held) {
    const h = card.held;
    const { buffs: heldBuffs, golden, gild } = heldOfferLedger(card, opts.cardBuffs?.[c.id]);
    const heldKeywords = [...h.keywords, ...(card.keywords ?? []).filter((k) => !h.keywords.includes(k))];
    // A Gilded minion Darah swapped away prints that it pays no Triple Reward when played (R-SWAP-GILDED-01).
    const lt = liveCardText(c.id, { ...offerLiveTextParams(golden, opts, c.id), keywords: heldKeywords, noTripleReward: h.noTripleReward, noTripleRewardInShop: true });
    return {
      name: c.name, cardId: c.id, ...tribeFace(c, undefined, opts.cardTribes), universalTribe: !!c.universalTribe,
      attack: Math.max(0, h.attack + (card.atk ?? 0)) + gild.attack + (opts.eotBuff?.attack ?? 0), health: h.health + (card.hp ?? 0) + gild.health + (opts.eotBuff?.health ?? 0),
      keywords: heldKeywords,
      text: lt.text, goldenText: lt.goldenText ?? c.goldenText, cost: opts.minionCost ?? CONFIG.minionCost, tier: c.tier, golden,
      buffs: heldBuffs.length > 0 ? heldBuffs : undefined,
      baseAttack: c.attack * (golden ? 2 : 1), baseHealth: c.health * (golden ? 2 : 1),
    };
  }
  // SUBJECT 1 takes no gain aimed at it, so its buy pays no Shop buff (`offerBuyStats`): the row must not promise one.
  if (c.effects.some((e) => e.do === 'adjacentGainsOnly')) {
    card = { ...card, atk: undefined, hp: undefined, buffs: undefined };
    opts = { ...opts, tavernAtk: 0, tavernHp: 0, tavernSources: undefined, undeadBuyAtk: 0, beastBuyAtk: 0, beastBuyHp: 0, magneticBuyAtk: 0, magneticBuyHp: 0 };
  }
  // A minion offer — fold in the per-offer buff (Fortify hero power), the persistent per-card run buff
  // (Ritualist's Fodder), Staff of Guel's run-wide tavern-buy buff, and the Lantern of Souls aura on
  // Undead — so a buffed offer reads its new stats (green) and carries the baked ones in when bought.
  const typed = opts.cardBuffs?.[c.id] ?? { attack: 0, health: 0 };
  const cbMul = enchantMul(c, card.golden); // a Gilded Spear Warden offer wears its death bonus doubled, as the buy pays it
  const cb = { attack: typed.attack * cbMul, health: typed.health * cbMul };
  // The buy's own test (`undeadBuyBonus`): primary/second tribe, an All-types card, or a type the run gave this card
  // (`opts.cardTribes`, Rune of Drakko's channel).
  const undead = defIsTribe(c, 'undead', opts);
  const beast = defIsTribe(c, 'beast', opts); // Squirl Scout aura preview
  const magnetic = c.keywords.includes('M'); // Scrap Herald aura preview
  // Fodder carries Staff of Guel through its run-wide enchant (cb), not the buy-buff, so don't fold the
  // tavern-buy bonus onto a Fodder offer too (the reducer's buy path skips it the same way).
  const fodder = c.keywords.includes('FD');
  const tavernAtk = fodder ? 0 : opts.tavernAtk ?? 0;
  const tavernHp = fodder ? 0 : opts.tavernHp ?? 0;
  // Veinstorm's run-wide Ruby grant — same rails and same Fodder exclusion as the tavern buy bonus.
  // Preview the run-wide buy auras a fresh minion inherits (Undead/Beast Attack, Magnetic +atk/+hp) so the
  // offer already reads the stats it'll buy in at — the reducer's buy path bakes exactly these.
  // Rune of the Grim Toast: a NON-Undead Dwarf offer shows the Undead Aura it will carry once bought.
  const grimOffer = !undead && opts.grimToast && defIsTribe(c, 'dwarf', opts) ? opts.grimToast : undefined;
  // The Imp Aura: an Imp offer (Membrance restocking a foe's Imps) buys in carrying it (`undeadBuyBonus`), R-IMP-AURA-01.
  const impA = c.imp ? opts.impAura?.attack ?? 0 : 0;
  const impH = c.imp ? opts.impAura?.health ?? 0 : 0;
  const addAtk = (card.atk ?? 0) + cb.attack + tavernAtk + (grimOffer?.attack ?? 0) + impA
    + (undead ? (opts.undeadAtk ?? 0) + (opts.undeadBuyAtk ?? 0) : 0)
    + (beast ? opts.beastBuyAtk ?? 0 : 0) + (magnetic ? opts.magneticBuyAtk ?? 0 : 0);
  const addHp = (card.hp ?? 0) + cb.health + tavernHp + (grimOffer?.health ?? 0) + impH
    + (undead ? opts.undeadHp ?? 0 : 0) + (beast ? opts.beastBuyHp ?? 0 : 0) + (magnetic ? opts.magneticBuyHp ?? 0 : 0);
  // Golden Touch: a gilded offer shows its printed BASE doubled + the golden frame. The base ONLY: every Shop buff
  // counts once, as `offerBuyStats` and the buy pay it (R-GILD-SHOP-STATS-01).
  const goldMul = card.golden ? 2 : 1;
  // Every scaling offer (Grim, Guel, Taragosa, Spirit Worgen, …) shows its live value in the tavern, not just
  // on the board — the same live-text chain the board uses (instView), via the shared liveCardText.
  const offerKeywords = [...c.keywords, ...(card.keywords ?? []).filter((k) => !c.keywords.includes(k))];
  const lt = liveCardText(c.id, { ...offerLiveTextParams(!!card.golden, opts, c.id), keywords: offerKeywords, minionQuestTribe: card.minionQuestTribe }); // an offer granted Rise says so; a Triple Seeker offer prints the type it rolled
  // Itemize the buy-time buffs the offer previews (Fortify, run enchant, Staff of Guel, tribe buy-aura) so the
  // tavern inspect shows WHERE the boosted stats come from — the same sources the reducer's buy path records.
  const offerBuffs: { source: string; attack: number; health: number; count: number }[] = [];
  const pushBuff = (source: string, a: number, h: number, count = 1): void => { if (a || h) offerBuffs.push({ source, attack: a, health: h, count }); };
  // Tavern buffs on the offer (Apples / Fortify / Fried Circuits / next-shop) — their real per-source breakdown
  // (so the inspect names the actual source), then anything the raw atk/hp carry beyond it as 'Tavern buff'.
  for (const b of offerAccruedBuffs(card)) pushBuff(b.source, b.attack, b.health, b.count);
  pushBuff(c.name, cb.attack, cb.health); // persistent per-card run enchant (Ritualist Fodder, Staff of Guel target…)
  // The run-wide shop channel, ONE LINE PER SOURCE (owner ask 2026-09-10) — the same names the buy path bakes
  // onto the bought minion — then whatever the ledger does not name (the per-turn Shop Enchant layer, a legacy
  // save) as "Shop Stats", so the lines still sum to what the offer promised.
  let restA = tavernAtk, restH = tavernHp;
  for (const [source, v] of Object.entries(opts.tavernSources ?? {})) {
    pushBuff(source, v.atk, v.hp);
    restA -= v.atk; restH -= v.hp;
  }
  pushBuff('Shop Stats', restA, restH);
  pushBuff(UNDEAD_AURA_ROW, // the Grim Toast Dwarf's share included, or the lines fall short of the stats
    (grimOffer?.attack ?? 0) + (undead ? (opts.undeadAtk ?? 0) + (opts.undeadBuyAtk ?? 0) : 0), (grimOffer?.health ?? 0) + (undead ? opts.undeadHp ?? 0 : 0));
  pushBuff('Tribe Bond',
    impA + (beast ? opts.beastBuyAtk ?? 0 : 0) + (magnetic ? opts.magneticBuyAtk ?? 0 : 0),
    impH + (beast ? opts.beastBuyHp ?? 0 : 0) + (magnetic ? opts.magneticBuyHp ?? 0 : 0));
  if (card.golden) pushBuff('Golden Touch', c.attack, c.health); // gilded doubles the base stats
  return {
    name: c.name, cardId: c.id, ...tribeFace(c, undefined, opts.cardTribes), universalTribe: !!c.universalTribe,
    chooseBothKey: offerChoosesBoth(c.id, !!card.golden, opts) ? card.uid : undefined, // (Both) marker hook
    attack: c.attack * goldMul + addAtk + (opts.eotBuff?.attack ?? 0), health: c.health * goldMul + addHp + (opts.eotBuff?.health ?? 0),
    keywords: offerKeywords,
    text: lt.text,
    goldenText: lt.goldenText ?? c.goldenText,
    buffs: offerBuffs.length > 0 ? offerBuffs : undefined,
    // Moe's guaranteed Attachment carries a discounted price (`card.cost`) — show it on a green coin.
    // Freedom rift: a minion offer reads FREE (0 Gold, green) until the turn's free buy is spent.
    // `opts.minionCost` is the CHARGED price (`offerBuyPrice`: it already folds Moe's set `card.cost` and every
    // discount), so it wins over the raw `card.cost` — the coin must never show a price the buy would not take.
    cost: opts.freeFirstBuy ? 0 : (opts.minionCost ?? card.cost ?? CONFIG.minionCost), costChanged: opts.freeFirstBuy || card.cost !== undefined || (opts.minionCost !== undefined && opts.minionCost < CONFIG.minionCost),
    tier: c.tier, golden: card.golden,
    baseAttack: c.attack * goldMul, baseHealth: c.health * goldMul,
  };
}

// (`DragState` — the live drag's shape — lives in `dragStore.ts` since 2026-09-17, with the store it rides in.)

export function Recruit() {
  // Render RATE of the biggest component in the app, surfaced to the perf HUD. This is the instrument that
  // was missing when hero-power aiming turned out to re-render the whole tree on every pointermove: the
  // capture showed a long task with no hotspot, because nothing measured React. A number here makes that
  // class of bug self-evident instead of requiring a code read.
  perfMonitor.count('recruit renders');
  // Render+commit COST (not just rate): captured at render-body start, recorded in the earliest post-commit
  // layout effect below as `render:recruit`. This is the piece `measure()` structurally can't reach — React
  // reconciliation happens after setState — and the leading hypothesis for the late-game weld-fanout hitch
  // (the tree grows with the board, so each of the ~90 renders/sec during a drag costs more). Placed before the
  // Flip layout effect so it excludes Flip (timed separately). No-op cost when the monitor is off.
  const renderStart = performance.now();
  const run = useGame((s) => s.run);
  // THE RUN ON SCREEN (R-DUOS-VIEW-NOREMOUNT-01): stable for a whole run, and different while a Duos player watches their
  // teammate (the store then holds the teammate's run). This component is NOT remounted for that swap (Game.tsx holds its
  // key), so `swapped` is true on the render the identity changes, and every ref and state below that a remount used to
  // reset is reset on it (`useSwapRef` / `useSwapState`, screenSwap.ts); the cards read it through `ScreenContext`.
  const screenId = screenIdOf(run);
  const swapped = useScreenSwapped(screenId);
  const dispatch = useGame((s) => s.dispatch);
  // SHOP REFRESH DEAL (2026-12-02, useShopDeal.ts): only the Refresh button and Harlan's Buyout deal; every other shop change is instant.
  /** A dealt offer LANDED (useShopDeal's landing tick): its dust. Set below, beside `puffInShop`. */
  const dealLandRef = useRef<(uid: string) => void>(() => undefined);
  const { dealOrder, shopRowRef, finishDeal, dealRefresh } = useShopDeal(dealLandRef);
  const buyoutMagic = useBuyoutRefresh(dealRefresh, shopRowRef); // Harlan's Buyout deals the new Shop in, as Refresh does
  // A teammate-view swap (Duos) is not a refresh: both runs count uids from the same start, so drop a running deal
  // before paint rather than let it land on their cards.
  useLayoutEffect(() => { finishDeal(); }, [screenId, finishDeal]);
  // The lobby rail's prop keeps its identity across shop actions (R-PERF-LOBBY-STABLE-01, stableLobby.ts).
  const stableLobby = useStableLobby(run.lobby, run.mode === 'versus');
  const heroArmed = useGame((s) => s.heroArmed);
  const compactCards = useGame((s) => s.compactCards);
  const armHero = useGame((s) => s.armHero);
  const setEndTurnAnimating = useGame((s) => s.setEndTurnAnimating);
  // CHOREOGRAPHER PR 4 — the prepared-once End-of-Turn transaction (see `playEndOfTurnAuthoritative`).
  const preparePresentationAction = useGame((s) => s.preparePresentationAction);
  const commitPresentationAction = useGame((s) => s.commitPresentationAction);
  // The end-of-turn proc beats are playing (set in endTurn below) — locks every recruit action until done.
  const eotAnimating = useGame((s) => s.endTurnAnimating);
  const setCombatEnemyDeaths = useGame((s) => s.setCombatEnemyDeaths);
  const setCombatQuestDelta = useGame((s) => s.setCombatQuestDelta);
  const setCombatTriggeredQuests = useGame((s) => s.setCombatTriggeredQuests);
  const setCombatRuneProgress = useGame((s) => s.setCombatRuneProgress);
  const setCombatCompletedQuests = useGame((s) => s.setCombatCompletedQuests);
  const setCombatBuffs = useGame((s) => s.setCombatBuffs);
  // Tutorial always plays combat at 1× — a first-time player should watch each effect at its authored pace,
  // never a sped-up blur (and the coaching's Predict/Confirm beats are timed to normal speed).
  const rawCombatSpeed = useGame((s) => s.combatSpeed);
  // A replayed fight follows the replay's speed menu on top of the viewer's own setting (R-REPLAY-SPEED-01).
  const replayRate = useGame((s) => s.replaySession?.speed ?? 1);
  const combatSpeed = replayFightSpeed(run.mode === 'tutorial' ? 1 : rawCombatSpeed, replayRate);
  const combatRampUp = useGame((s) => s.combatRampUp);
  // Tutorial always plays at a flat 1× (see above), so it never ramps either.
  // Nor does a slowed replay: the speed-up would undo the slow motion.
  const rampEnabled = run.mode !== 'tutorial' && combatRampUp && replayRate >= 1;
  // Keep the combat CSS animations in step with the speed slider. Beat holds divide by combatSpeed but CSS
  // durations are fixed seconds, so at higher speeds an animation outlived the beat that gates it:
  //  - floats were yanked while still fully bright (`floatup` holds opacity 1 until 80%) above ~1.07×;
  //  - DEATH animations were cut mid-fade above ~1.31× (the dying unit unmounts when its beat advances) —
  //    i.e. the blink returned at speed. `--combat-speed` divides every `.unit.dying*` duration + delay
  //    (see styles.css), so the animation and its hold shrink together and the ratio is speed-invariant.
  useEffect(() => {
    applyFloatSpeed(combatSpeed);
    document.documentElement.style.setProperty('--combat-speed', String(combatSpeed > 0 ? combatSpeed : 1));
  }, [combatSpeed]);
  // The pre-run hero picker is open while this is set — freeze the round clock until a hero's chosen.
  const heroSelecting = useGame((s) => s.heroChoices !== null);
  // Recruit stays mounted under the title / leaderboard overlays (see Game.tsx), so the round clock must also
  // pause for those — otherwise the timer keeps ticking (and the last-5s `sfx.tick` fires) on the Hall of
  // Champions / title screen, where there's no active turn.
  // Any full-screen overlay pauses the recruit turn timer + logic AND the combat replay (see `paused` below) — so
  // the saved game never ticks / runs "in the background" (and no combat sfx leak) behind the Career, Leaderboard
  // (Hall of Champions + Rankings), Balance Report, Compendium, or title (an exploit + a confusing UX).
  // The DEV FX workbench is deliberately NOT in this list. Its rail mode exists precisely to watch the fight
  // play under the panel, and `overlayOpen` would freeze the replay the moment the workbench opened. Don't
  // "complete" the list by adding it.
  // `bugReportOpen` rides the same expression (bug reporter PR 1, blueprint §4.1/§4.2): opening the Ctrl+B
  // reporter pauses the recruit clock AND the combat replay through this one path — and it is deliberately
  // NOT in the clock-reset effect's deps below, so open/close resumes from the exact displayed second
  // instead of resetting the turn.
  // A ladder page opened from the IN-GAME MENU (R-ESC-SIDEBAR-01) is part of that menu, which holds the Shop clock only
  // (below): the game keeps running behind it, so it never pauses the combat replay the way a Career opened mid-run does.
  const overlayOpen = useGame((s) => s.showTitle || ((s.showLeaderboard || s.showRankings || s.showCareer) && !s.gameMenuOpen) || s.showBook || s.showBalance || s.bugReportOpen);
  // VERSUS: a disconnect pause (and its 3-2-1) freezes the fight's beat clock like a fullscreen overlay, and holds any
  // in-flight shop death until the resume (owner 2026-10-14: nothing advances or applies during a pause).
  const versusPaused = useVersusPaused();
  // Subscribed alone (not just via `overlayOpen`) so the clock-reset effect can key on the title→play flip: a
  // resumed run does NOT change wave/turnSeconds, so without this the reset never fires and the turn is stuck at
  // 0 (owner Save & Quit bug 2026-08-24). Only the true title screen sets this — opening the Book mid-run doesn't.
  const showTitle = useGame((s) => s.showTitle);
  // The Esc / Settings menu holds the SHOP CLOCK only (owner 2026-09-29, R-TIMER-ESC-01: "yes, lets have it pause
  // the shop timer for now"). Deliberately NOT folded into `overlayOpen`: that one also pauses the combat replay and
  // blanks the Choose-Both markers, which the ruling does not ask for. It feeds the countdown gate, nothing else (the
  // charge glyph follows the clock's own running/held state, R-TIMER-SYNC-01).
  // The in-game menu (the sidebar over the dimmed game, R-ESC-SIDEBAR-01) IS the Esc menu now, with its pages.
  const settingsOpen = useGame((s) => s.settingsOpen || s.gameMenuOpen);
  // Fortify can target a tavern offer too; Gild / Encore act only on your warband.
  // The ARMED slot's wielded power (Mimic's disguise / Void's pair — `activePowers`), not the native hero's:
  // the aim-target rules below must describe the power that will actually fire.
  const heroArmedSlot = useGame((s) => s.heroArmedSlot);
  const equipArmed = useGame((s) => s.equipArmed);
  /** A two-aim Equipment's first pick (`secondTarget`), while the second is being chosen. */
  const [equipFirstUid, setEquipFirstUid] = useState<string | null>(null);
  const armEquipment = useGame((s) => s.armEquipment);
  const heroPowerKind = (activePowers(run)[heroArmedSlot] ?? activePowers(run)[0]!).kind;
  // Quillen's Archive files a friendly OR a Shop minion, so it accepts tavern picks like Fortify does.
  // Sable's Soulbind: the two bound ends wear a ring for the turn the bond is live. Expired by wave, exactly as
  // the reducer + combat read it, so the mark can never outlast the bond it is drawing.
  // Cia's enchanted foil is rendered through the SHARED Pixi layer, not per-card CSS — the controller only
  // needs to know which offers are enchanted, and owns all the per-frame work itself.
  // Drop every enchanted uid the instant combat begins so `useCiaEnchantedFx` tears its looping emitters down
  // AT ONCE (hard teardown, no fade) — otherwise the offers keep `enchanted` through the fight and the loops
  // bleed enchant particles onto the shared overlay during combat (owner ask 2026-08-21). They come back when
  // the shop returns (phase leaves 'combat' and the enchanted offers repopulate this list).
  const enchantedUids = useMemo(
    () => (run.phase === 'combat' ? [] : run.shop.filter((o) => o.enchanted).map((o) => o.uid)),
    [run.shop, run.phase],
  );
  useCiaEnchantedFx(enchantedUids);
  const soulboundUids = useMemo(
    () => (run.sableBond && run.sableBond.wave === run.wave ? new Set([run.sableBond.a, run.sableBond.b]) : new Set<string>()),
    [run.sableBond, run.wave],
  );
  // Albus's Empowerment targets a Shop offer ONLY (it upgrades what's for sale, never your board).
  const heroTargetsTavern = heroPowerKind === 'fortify' || heroPowerKind === 'archive' || heroPowerKind === 'empowerment' || heroPowerKind === 'passaria';
  const heroTargetsTavernOnly = heroPowerKind === 'empowerment';
  // Darah's Swap CAN take a Gilded minion (owner 2026-12-18, R-SWAP-GILDED-01); no hero power refuses one today.
  const heroTargetsNoGolden = false;
  // Priestess's Passaria (R-DUOS-PRIESTESS-01): the engine's own answer, so a Gilded minion or a spell offer never lights.
  // Copy Machine never takes the Shard Weaver's Core (R-CORE-NOCOPY-01).
  const heroAimLegal = useCallback((uid: string): boolean => heroPowerKind === 'copyMachine' ? canCopy(useGame.getState().run.board.find((c) => c.uid === uid)?.cardId ?? '')
    : heroPowerKind !== 'passaria' || !!passariaTarget(useGame.getState().run, uid), [heroPowerKind]);
  // The active +X/+X bonus to stat-granting spells (Spellbinder, etc.) — so spell cards show their
  // real value. One source of truth shared with the reducer's cast math.
  // …Live: the combat replay's display-only spell-power preview folds in, so every spell surface prints the
  // value it would cast for AT THIS MOMENT of the fight rather than the pre-combat number (owner report
  // 2026-09-22). Outside a replay the preview is undefined and this is exactly `spellAttackBonus`.
  const spellBonus = spellAttackBonusLive(run);
  const spellBonusH = spellHealthBonusLive(run);
  // Front to Back's escalation, same treatment. Kept as two SCALARS (never the object) so the memos below can
  // depend on them without a fresh identity every render.
  const ftbLive = spellEscalationLive(run);
  const ftbBonus = ftbLive.attack;
  const ftbBonusH = ftbLive.health;

  // The round timer's per-wave schedule is `standardTurnSeconds` (turnClock.ts): +4s a wave, +6s from round 6,
  // capped at 80s, +12s more from round 12, floored at CHARGE_SECONDS+1 (21s) so no turn ever STARTS inside the
  // charge window. Since 2026-10-07 (R-TIMER-FUSE-01) every lobby and Practice reach it only through the Gold Fuse
  // below (the same seconds, once 10 Gold is spent); the plain path is left to the sandbox's NORMAL rules and the
  // legacy modes. Sandbox (Scene Builder) under GOD rules: a huge fixed clock so the turn never times out.
  // Practice's shop timer is a PLAYER CHOICE (owner 2026-07-25): the dropdown beside the clock picks 1-4x, with
  // 1x being exactly the scored mode's clock. Was a fixed 3x, which is still the default so existing practice
  // runs feel unchanged. Scored modes always run at 1x — the multiplier is never consulted outside practice.
  const practiceTimer = useGame((st) => st.practiceTimer);
  const sbRules = useGame((st) => st.sbRules);
  // Tutorial + the sandbox under GOD rules get an effectively-infinite clock: a first-time player should never
  // be rushed while reading a lesson (blueprint §6.4: "Timer — Disabled"), and the rig is for building. Under
  // NORMAL rules (2026-09-09) the sandbox runs the REAL clock — 1×, not the practice multiplier, since the point
  // of the switch is to feel the shipped pace.
  // Practice's UNLIMITED time (owner 2026-09-27, `practiceTimer` 0) is the same effectively-infinite clock.
  // GOD MODE (owner 2026-10-08) has no clock either, independent of the DEV rules preference (`shopClockInfinite`).
  const infiniteClock = shopClockInfinite(run, sbRules) || run.mode === 'tutorial'
    || (run.mode === 'practice' && !run.sandbox && practiceTimer === 0);
  // THE GOLD FUSE (goldClock.ts): every LOBBY turn and every Practice turn (R-TIMER-FUSE-01: 10 Gold, or the pinned
  // medal's threshold in a ranked game per R-TIMER-FUSE-02, then this
  // round's standard seconds, times Practice's 1-4x) and every GAUNTLET round (R-GAUNTLET-04: 30 Gold, then 60 s)
  // OPEN with no clock, parked on its waiting value; the countdown starts once the fuse's Gold is spent in the turn
  // (see the effect beside the clock reset below). `goldClockOf` is the ONE predicate every surface asks (this, the
  // plaque, the store's Thymepiece stamp, the sell-window readout). Primitive reads so the effects below key on values,
  // not a fresh object per render. `goldClockWaits` flips at most once per turn (goldSpentThisTurn only rises).
  const goldClock = goldClockOf(run, practiceTimer);
  const goldClockGold = goldClock?.gold ?? null;
  const goldClockSeconds = goldClock?.seconds ?? null;
  const goldClockWaits = !!goldClock && goldClockState(goldClock, run.goldSpentThisTurn ?? 0) === 'waiting';
  const turnSeconds = goldClock ? GOLD_CLOCK_WAITING : infiniteClock ? 99999 : standardTurnSeconds(run.wave, practiceClockMult(run, practiceTimer));

  // THE LIVE DRAG, its decision, the sell/buy zone geometry, the magnet slide, the snap-back and the hero-aim
  // target all live in `dragStore` (perf 2026-09-17) — an external store the rows, the drag overlay and the FLIP
  // runner subscribe to on their own. `Recruit` neither reads nor subscribes to any of it: a pointermove, a
  // drop-gap crossing or an aim crossing re-renders the one subtree that draws it, never this component.
  // Handlers read the live snapshot through `dragStore.get()`; the aim line's coordinates go straight to Pixi.
  // SANDBOX ONLY: which board minion the unit editor is open on, and the rect it is seated under. Held as a
  // uid + rect rather than an element so a re-render (a stat edit is a re-render) can't leave a stale node.
  const sbEditMode = useGame((s) => s.sbEditMode);
  const [sbEditing, setSbEditing] = useSwapState<{ uid: string; rect: DOMRect } | null>(null, swapped);
  // SANDBOX ONLY: the toggle that swaps the tavern row from shop offers to the board pinned for the coming
  // fight, and the same index+rect pattern as `sbEditing` for whichever pinned enemy slot is being edited.
  const sbTavernShowsEnemy = useGame((s) => s.sbTavernShowsEnemy);
  const [sbEditingFoe, setSbEditingFoe] = useSwapState<{ index: number; rect: DOMRect } | null>(null, swapped);
  // SANDBOX ONLY: this combat phase is a RE-WATCH of an already-resolved fight, not a fight awaiting
  // resolution. Every combat EXIT below has to branch on it — the whole contract of "run it again" is that
  // it re-runs the animation and nothing else, and the shared exits all resolve a combat.
  const sandboxReplay = useGame((s) => s.sandboxReplay) && run.sandbox === true;
  const exitReplay = useGame((s) => s.exitReplay);
  // Hand cards that just got stronger play the owner-authored `hand-buff` def (see the hand-buff watcher
  // below). `prevHandSigRef` is the last rendered value signature per hand-card uid. The cue itself lives in
  // `handBuffFx.ts`, NOT here — any phase or surface has to be able to start it (end of turn, start of combat,
  // a mid-combat Echo/Avenge); this component just detects the buffs it can see and calls `fireHandBuff`.
  const prevHandSigRef = useSwapRef<Map<string, string>>(new Map(), swapped);
  // Last phase the hand-buff watcher saw — lets it skip the single render where the phase flips (see below).
  // Named apart from the stat-diff watcher's own `prevPhaseRef`, which exists lower down for the same class of
  // reason (suppressing a spurious flash across the combat↔recruit transition) but tracks its own cadence.
  const handBuffPhaseRef = useSwapRef(run.phase, swapped);
  const handSpellSeqRef = useSwapRef(run.spellPowerFxSeq, swapped); // the last spell power gain the hand watcher saw
  // Last weld seq the stat-diff watcher has seen — lets it suppress the generic buff cues for the minions a
  // FRESH weld just landed on (the weld has its own ring + wiggle), without touching any other buff.
  const weldStatSeqRef = useSwapRef<number | undefined>(undefined, swapped);
  const coreBurstRef = useSwapRef(shardsInCore(run.board), swapped); // Shards in the Core the last time the self-buff burst looked
  // A one-shot spark burst at a screen point, fired when a spell is cast.
  const [spark, setSpark] = useSwapState<{ x: number; y: number; key: number } | null>(null, swapped);
  const sparkKeyRef = useRef(0);
  // Channeling the Devourer: a stat "projectile" flung from the devoured minion to its random recipient.
  const [devourBolt, setDevourBolt] = useSwapState<
    { fromX: number; fromY: number; toUids: string[]; attack: number; health: number; key: number } | null
  >(null, swapped);
  const devourBoltRef = useRef<HTMLDivElement>(null);
  // Animate the Devourer bolt: the +A/+B mote arcs from the devoured minion to its recipient, then bursts
  // (a spark on arrival). The recipient's stats already jumped on cast — the bolt sells the transfer.
  useEffect(() => {
    if (!devourBolt) return;
    const host = devourBoltRef.current;
    if (!host) return;
    // One mote per minion fed (Insatiability feeds more than one), all in the air together.
    const tls = devourBolt.toUids.map((toUid, i) => {
    const el = host.children[i] as HTMLElement | undefined;
    if (!el) return null;
    const recip = document.querySelector(`[data-zone="warband"] .row.warband .card[data-uid="${toUid}"]`);
    const r = recip?.getBoundingClientRect();
    const toX = r ? r.left + r.width / 2 : devourBolt.fromX;
    const toY = r ? r.top + r.height / 2 : devourBolt.fromY;
    const tl = gsap.timeline({
      onComplete: () => {
        if (i > 0) return; // the first mote closes the flight for all of them
        sparkKeyRef.current += 1;
        const k = sparkKeyRef.current;
        setSpark({ x: toX, y: toY, key: k });
        window.setTimeout(() => setSpark((s) => (s?.key === k ? null : s)), 600);
        setDevourBolt(null);
      },
    });
    // Measured screen points -> stage px for the GSAP x/y (stage.ts).
    tl.fromTo(
      el,
      { x: xToStage(devourBolt.fromX), y: yToStage(devourBolt.fromY), xPercent: -50, yPercent: -50, scale: 0.5, opacity: 0 },
      { opacity: 1, scale: 1, duration: 0.12, ease: 'power2.out' },
    )
      .to(el, { x: xToStage(toX), y: yToStage(toY), duration: 0.32, ease: 'power2.in' })
      .to(el, { scale: 1.5, opacity: 0, duration: 0.12, ease: 'power1.in' });
    return tl;
    });
    return () => {
      for (const tl of tls) tl?.kill();
    };
  }, [devourBolt]);
  // Chaos hero power: when a Chaos Attachment is granted (every 5th turn), fly the new hand token in from the
  // hero portrait. One-shot, keyed off `chaosGrantSeq` (like fodderEatenSeq); inits to the current value so it
  // doesn't fire on mount (the game-start token is just there).
  const prevChaosSeq = useSwapRef(run.chaosGrantSeq, swapped);
  useEffect(() => {
    const seq = run.chaosGrantSeq;
    if (seq === undefined || seq === prevChaosSeq.current) return;
    prevChaosSeq.current = seq;
    const uid = run.chaosGrantUid;
    if (!uid) return;
    const card = document.querySelector<HTMLElement>(`[data-uid="${uid}"]`);
    const portrait = document.querySelector('.heroimg');
    if (!card || !portrait) return;
    const c = card.getBoundingClientRect();
    const p = portrait.getBoundingClientRect();
    const dx = p.left + p.width / 2 - (c.left + c.width / 2);
    const dy = p.top + p.height / 2 - (c.top + c.height / 2);
    const tween = gsap.from(card, {
      x: toStage(dx), y: toStage(dy), scale: 0.2, opacity: 0, rotate: -20, duration: 0.55, ease: 'back.out(1.4)', // screen delta -> stage px (stage.ts)
      onComplete: () => gsap.set(card, { clearProps: 'all' }), // hand back to its CSS-driven transforms
    });
    return () => { tween.kill(); };
  }, [run.chaosGrantSeq, run.chaosGrantUid]);
  // ale-bubbles (Set 2, Dwarves): a Dwarf GENERATED a Dwarven Ale in the SHOP — Brunni (End of Turn), Tapkeeper
  // (on Gold spent), Doubletap Brewer (Shout). Burst `ale-bubbles` from the generating unit's warband card.
  // One-shot, keyed off `aleGrantSeq` (inits to current so a restored save doesn't fire); the rect is read one
  // frame late so React has committed. Combat-generated ales are fired by the choreographer (score.ts), not here.
  // End-of-Turn ales (Brunni) are fired by the beat (`cardGranted`); `aleBubbleSources` skips the commit's stamp.
  const prevAleSeq = useSwapRef(run.aleGrantSeq, swapped);
  useEffect(() => {
    const seq = run.aleGrantSeq;
    if (seq === prevAleSeq.current) return;
    prevAleSeq.current = seq;
    if (!canPlayDefs()) return;
    const sources = aleBubbleSources(run);
    if (sources.length === 0) return;
    const raf = requestAnimationFrame(() => {
      for (const uid of sources) {
        const el = document.querySelector<HTMLElement>(`[data-zone="warband"] .row .card[data-uid="${uid}"]`);
        if (!el) continue; // the unit left the board (e.g. sold) before the frame — skip silently
        const r = el.getBoundingClientRect();
        const p = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
        playDef('ale-bubbles', { source: p, target: p }, { uids: { source: uid, target: uid } });
      }
    });
    return () => cancelAnimationFrame(raf);
  }, [run.aleGrantSeq]);
  // A SWAP (Darah's own, or the Displacement spell) goes THROUGH THE PORTAL (R-FX-SWAP-PORTAL-01): violet for the spell, white and gold for
  // her. Keyed off `swapFxSeq` (one-shot, the chaosGrantSeq pattern; inits to the current value so a restored save doesn't fire). A LAYOUT
  // effect: the two cards have already traded places in this commit, and must not be seen there before they come out.
  const prevSwapFxSeq = useSwapRef(run.swapFxSeq, swapped);
  useLayoutEffect(() => {
    const seq = run.swapFxSeq;
    if (seq === undefined || seq === prevSwapFxSeq.current) return;
    prevSwapFxSeq.current = seq;
    if (!run.swapFxBoardUid || !run.swapFxShopUid) return;
    const b = document.querySelector<HTMLElement>(`[data-zone="warband"] .card[data-uid="${run.swapFxBoardUid}"]`);
    const t = document.querySelector<HTMLElement>(`[data-zone="tavern"] .card[data-uid="${run.swapFxShopUid}"]`);
    if (b && t) playSwap(b, t, run.swapFxBy === 'hero' ? 'holy' : 'rift');
  }, [run.swapFxSeq, run.swapFxBoardUid, run.swapFxShopUid, run.swapFxBy]);
  useEffect(() => clearSwaps, [run.phase]);
  useEffect(() => clearBraids, [run.phase]); // a triple still coming together is simply in the hand (R-FX-TRIPLE-BRAID-01)
  const onDiscoverPicked = useCallback((cardId: string | undefined, at: GildSource | null): void => { gildCopyRef.current = cardId && at ? { cardId, at } : null; }, []);
  /** A card an Ale gave that a triple used up in the same commit: which one, and where its fist lands. */
  const aleGildFrom = (ales: readonly AleRecruitFx[], onScreen: readonly BoardCard[]): { uid: string; at: { x: number; y: number } } | null => {
    for (const r of ales) {
      const uid = r.uids.find((u) => !onScreen.some((c) => c.uid === u));
      if (!uid) continue;
      const el = r.source.kind === 'minion' ? findEl(r.source.uid) : r.source.kind === 'rune' ? runeNodeEl(r.source.id) : r.source.kind === 'equipment' ? document.querySelector('.equipslot .heropowerbtn') : null, b = el?.getBoundingClientRect();
      const at = b ? { x: b.left + b.width / 2, y: b.top + b.height / 2 } : r.source.kind === 'hand' && lastCastRef.current?.cardId === ALE_ID ? lastCastRef.current.at : null;
      if (at) return { uid, at };
    }
    return null;
  };
  useEffect(() => clearFists, [run.phase]); // a Reinforcing Ale's card still on its way is simply in the hand (R-FX-REINFORCING-ALE-01)
  // NB: the quest tendril is fired from the END-OF-TURN BEAT LOOP (see `endTurn` below), NOT from a reducer
  // signal. `questTendrilFx` is still stamped in the sim and still drives the NODE PULSE in QuestBadges, but
  // the ribbon itself has to be drawn while the board is still on screen: the End-of-Turn commit (`faceOmen`)
  // only lands after every beat has played and the phase has flipped, so an effect keyed off the committed
  // state ran too late to find its target and drew nothing.
  // Spell Power — SPELL POWER JUST WENT UP in the shop, from any source and by any amount (Cinderwing
  // Matron's Shout, a quest reward, a rune…): EDGE FIRE (R-SPELL-EDGE-FIRE-01) runs round its source and into
  // every held spell it improves. Keyed off `spellPowerFxSeq`, the same one-shot dedupe as swapFx; inits to the
  // current value so a restored save never fires on load. Anchored to the shop row — the cue means "your
  // spells got stronger", which is a tavern-wide fact rather than one card's.
  const prevSpellPowerSeq = useSwapRef(run.spellPowerFxSeq, swapped);
  const lastCastRef = useSwapRef<ShopCast | null>(null, swapped); // the last spell you let go of
  const handCastRef = useSwapRef<HandCast | null>(null, swapped); // …and when, for Lantern of Souls (R-FX-LANTERN-SOULS-01)
  useEffect(() => {
    const seq = run.spellPowerFxSeq;
    if (seq === undefined || seq === prevSpellPowerSeq.current) return;
    prevSpellPowerSeq.current = seq;
    const gainA = run.spellPowerFxAtk ?? 0;
    const gainH = run.spellPowerFxHp ?? 0;
    // The End-of-Turn commit (`faceOmen`) bumps this too, AFTER the beats have already played the per-proc
    // flourish — that late bump is the Start-of-Combat pop the owner saw. The beats own End of Turn now, so
    // skip the committed signal for that action and let the shop paths (a cast, a buy) keep it.
    if (run.spellPowerFxUid === undefined && run.phase !== 'recruit') return;
    const uid = run.spellPowerFxUid;
    const raf = requestAnimationFrame(() => {
      // Over the CARD that caused the gain (owner ask 2026-07-21) — read a frame late so React has committed
      // it to the board. A sourceless gain (quest reward, rune tick) has no uid, and a card that LEAVES play
      // as it resolves won't be found, so both fall back to the shop row rather than firing nowhere.
      // A minion's Shout waits for that minion to land (R-PLAY-FREE-FALL-01).
      // Quick Study passes its own fire on (R-FX-QUICK-STUDY-01): from where you dropped it, or out of whoever cast it.
      const now = useGame.getState().run, study = studyInShop(now, lastCastRef.current);
      afterFall(() => fireSpellBuff({ attack: gainA, health: gainH }, { hand: useGame.getState().run.hand, by: study?.by ?? uid, ...(study ? { study: study.at ? { at: study.at } : {} } : {}) }));
    });
    return () => cancelAnimationFrame(raf);
  }, [run.spellPowerFxSeq, run.spellPowerFxAtk, run.spellPowerFxHp, run.spellPowerFxUid]);
  // RUBY POWER FX (owner ask 2026-07-24) — the Ruby-side twin of the effect above, on the same one-shot seq
  // contract. `rubyPowerFxSeq` is stamped from the reducer's `rubyBonus` before/after delta, so this one effect
  // covers the shop, End of Turn AND the combat carry-back (Veinbreaker's Avenge settles onto `rubyBonus`).
  // Guarded like the spell-power twin: a SOURCELESS bump outside the shop is the combat CARRY-BACK, which the
  // mid-combat narration beat has already shown — firing it again is the end-of-combat double-play the owner
  // reported. A sourced bump (a card you played) still fires in any phase.
  const prevRubyPowerSeq = useSwapRef(run.rubyPowerFxSeq, swapped);
  /** The Ruby-power seq the Shout-chime effect last saw, so it can tell "this play raised Ruby strength". */
  const shoutRubySeqRef = useSwapRef(run.rubyPowerFxSeq, swapped);
  useEffect(() => {
    const seq = run.rubyPowerFxSeq;
    if (seq === undefined || seq === prevRubyPowerSeq.current) return;
    prevRubyPowerSeq.current = seq;
    const gainA = run.rubyPowerFxAtk ?? 0;
    const gainH = run.rubyPowerFxHp ?? 0;
    const uid = run.rubyPowerFxUid;
    if (uid === undefined && run.phase !== 'recruit') return;
    const raf = requestAnimationFrame(() => {
      // Over the card that caused it when there is one; otherwise over the player's HAND, because that's where
      // the Rubies that just got stronger actually are (the spell-power twin falls back to the tavern instead,
      // which is the right anchor for ITS "your spells got stronger" read but the wrong one here).
      // An Equipment use (Dual Rubetta's) anchors on the Equipment slot, not the hand (owner report 2026-09-27).
      const el = (uid === EQUIPMENT_FX_ANCHOR ? document.querySelector('.equipslot .heropowerbtn') : null)
        ?? (uid && document.querySelector(`[data-uid="${uid}"]`))
        ?? document.querySelector('.row.hand .card.rubycard')
        ?? document.querySelector('.row.hand')
        ?? document.querySelector('[data-zone="tavern"]');
      if (!el) return;
      const r = el.getBoundingClientRect();
      // The RESTING centre: a card just dropped from the hand is still gliding in from the cursor, and its drawn
      // rect put the gem and the numbers on the mouse instead of the slot it lands in (owner report 2026-11-11).
      const rest = restingCenterOf(el as HTMLElement);
      const x = rest?.x ?? r.left + r.width / 2;
      const y = rest?.y ?? r.top + r.height / 2;
      // The authored `ruby-buff` rides the floating number (it replaced the old hand-coded sparkle, owner 2026-11-10).
      playRubyBuffFx(x, y - r.height * 0.3, gainA, gainH, { x, y, uid: uid && uid !== EQUIPMENT_FX_ANCHOR ? uid : undefined });
      floatRubyPowerNumber(x, y - r.height * 0.3, gainA, gainH);
      // The held Rubies themselves also play the hand-buff cue, so the "these cards got stronger" read is on
      // the cards and not only in the flourish. Fires through the shared bus, hence any phase.
      fireHandBuffOnHandRubies(useGame.getState().run.hand);
    });
    return () => cancelAnimationFrame(raf);
  }, [run.rubyPowerFxSeq, run.rubyPowerFxAtk, run.rubyPowerFxHp, run.rubyPowerFxUid]);
  // RUBY LANDED FX (owner ask 2026-08-01) — the shop half of the Ruby-landed cue: a detonation on each minion a
  // Ruby was just played on. Distinct from the Ruby POWER cue above, which fires when your Rubies get stronger
  // and deliberately never fires per cast; this one is per cast and says nothing about strength, so a card that
  // does both (Crownvein) correctly shows both reads.
  //
  // Covers every recruit source at once — your drag from hand, a board-wide Shout, an End-of-Turn mint — because
  // `rubyLandedFxUids` is derived in the reducer from a `rubiesOnThisTurn` delta rather than stamped per play
  // site. The combat half is the `rubyFx` cue channel, off the `ruby` flag on the buff event.
  const prevRubyLandedSeq = useSwapRef(run.rubyLandedFxSeq, swapped);
  /** The Veinstorm shop-gem HOLD's own guard — the offers withhold their pre-Ruby badge on `veinstormFxSeq`,
   *  a different signal from the per-card cascade's `rubyLandedFxSeq`, so it needs its own advance. */
  const prevVeinstormHoldSeq = useSwapRef(run.veinstormFxSeq, swapped);
  /** The recruit-cue runner's own counter snapshot — see `recruitMoments.ts`. Separate from
   *  `prevRubyLandedSeq`, which the stat-HOLD effect below owns and advances on its own schedule. */
  const prevRecruitSeqs = useSwapRef(recruitSeqsOf(run), swapped);
  /** Live `run` for the cue runner's lookups, so the effect below can depend on the two counters
   *  alone. Assigned every render (a property write, no effect) — see `combatSpeedRef`. */
  const runRef = useRef(run);
  runRef.current = run;
  /**
   * WITHHOLD the stat change so the gem's effect can deliver it (`fx/statHold.ts`) — the shop half of what
   * `score.ts` does for combat.
   *
   * `useLayoutEffect`, not `useEffect`, and that is the entire reason this is its own effect rather than two
   * lines inside the cue below. A layout effect runs after the commit but BEFORE the browser paints; a
   * normal effect runs after. Holding in a normal effect would let the new number paint for one frame and
   * then jump backwards to the old one before rolling — visibly worse than not withholding at all.
   *
   * The per-gem amount is derived rather than carried: `RubyLandedFx` reports `{uid, count}` only, but each
   * minion's `Ruby` CardBuff records the TOTAL that source contributed and how many times, so
   * `total / count` is the per-gem value. Derived UI-side deliberately — the alternative is a new field on
   * `RubyLandedFx`, which is `packages/sim` and the other side of the ownership seam.
   *
   * Anything unusable (no board entry, no Ruby buff yet, a zero count) simply does not hold: the badge shows
   * the truth immediately, which is exactly today's behaviour and the safe direction.
   *
   * No authored layer is required to release this hold. `fx/statHold.ts`'s shared rAF ticker drives every
   * hold whose origin is not `effect`, so a `cue` hold delivers itself on schedule whether or not a `react`
   * layer is armed for `ruby-gem-apply` — unlike the `effect`-origin holds `score.ts` places, which really
   * do need their layer to fire. If a carrying `react` layer IS armed later, it CLAIMS this hold
   * (`claimStat`) as it spawns, which promotes it to `effect` and takes the ticker off it — so the authored
   * timing wins over the automatic floor rather than racing it.
   *
   * Each RECIPIENT is withheld until its own gem, not until the reducer tick. `rubyLandHolds` groups the
   * same `rubyLandSchedule` the fire effect below reads back into one entry per uid, so the number and the
   * dust cannot drift — alignment is structural rather than maintained. Without this, an Excavator dropping
   * gems one at a time across the board moved all seven numbers simultaneously, which visibly proves to the
   * player that the effect is not what is causing them. (Within one recipient's own stack the number still
   * reveals as a single step, not gem by gem — `rubyLandHolds`'s doc comment explains why that's correct
   * rather than a shortfall.)
   */
  useLayoutEffect(() => {
    const seq = run.rubyLandedFxSeq;
    if (seq === undefined || seq === prevRubyLandedSeq.current) return;
    // Advance the guard NOW, so this fires exactly once per Ruby event. The deps include `run.board` (the
    // buff lookup below reads it), so without this line every later board change — buy, sell, freeze, any
    // gem, any action — re-enters and re-places the SAME hold. `holdStat` carries the unrevealed remainder
    // and restarts the roll (see `fx/statHold.ts`), so a re-placed hold grows without bound and the badge
    // collapses toward 0 and rolls on every action. That regressed in #947, which replaced the old cue
    // effect that used to own this advance and deleted the line with it; the two are decoupled now (the
    // recruit-moments runner below keys off `prevRecruitSeqs`), so this effect owns its own guard outright.
    prevRubyLandedSeq.current = seq;
    const lands = run.rubyLandedFx ?? [];
    // Per-gem holds on the cascade's own clock (the sweep the eye follows). `buffOf` reads the board, so a
    // board minion's gem withholds and rolls; a lone Ruby on a shop offer finds no board buff, is skipped, and
    // its badge shows immediately (unchanged behaviour). Veinstorm-gemmed offers are NOT in `lands` at all —
    // the sim routes them to the span, whose own hold effect below withholds them on volley timing.
    const buffOf = (uid: string): CardBuff | undefined =>
      run.board.find((c) => c.uid === uid)?.buffs?.find((b) => b.source === 'Ruby');
    // A DARK RUBY target's gain is split across two deliveries (owner Ruby batch 2026-09-24): the eaten stats are
    // withheld by the consume's own hold (`holdFodderGains`, exact, released as the ghost is pulled in), so the
    // Ruby cascade does not withhold that body too — two holds on one badge would over-withhold and dip it.
    const devoured = new Set((run.rubyRiderFx ?? []).filter((r) => r.rider === 'devour').map((r) => r.uid));
    for (const hold of rubyLandHolds(devoured.size > 0 ? lands.filter((l) => !devoured.has(l.uid)) : lands, buffOf)) {
      holdStat(hold.uid, { attack: hold.attack, health: hold.health },
        { origin: 'cue', startAt: hold.at + RUBY_DELIVER_OFFSET_MS });
    }
  }, [run.rubyLandedFxSeq, run.rubyLandedFx, run.board]);

  /**
   * THE VEINSTORM SHOP-GEM HOLD — the offers show their PRE-Ruby stats, then roll up together ~200ms in, as
   * the single spanning volley lands. Its own effect (not folded into the cascade above) because it keys off
   * a different signal (`veinstormFxSeq`, not `rubyLandedFxSeq`) and reveals as a VOLLEY, not a cascade: every
   * gemmed offer releases at the same `SHOP_RUBY_DELIVER_MS`, no per-recipient `at`.
   *
   * The withheld amount is the EXACT Ruby value Veinstorm added this action, carried on the signal — uniform
   * across every gemmed offer, so each badge shows precisely its pre-Veinstorm number. (Deriving it from the
   * offer's Ruby buff would only be the average — off on an offer that already carried a Ruby before the cast.)
   * A `cue` hold outranks the intrinsic hold `Card` would place on the value change, so it supersedes the
   * instant roll (see `fx/statHold.ts`'s ranks). Own-seq guard, so it fires once per Veinstorm, not per action.
   */
  useLayoutEffect(() => {
    const seq = run.veinstormFxSeq;
    if (seq === undefined || seq === prevVeinstormHoldSeq.current) return;
    prevVeinstormHoldSeq.current = seq;
    const vf = run.veinstormFx;
    if (!vf) return;
    for (const uid of vf.uids) {
      holdStat(uid, { attack: vf.attack, health: vf.health }, { origin: 'cue', startAt: SHOP_RUBY_DELIVER_MS });
    }
  }, [run.veinstormFxSeq, run.veinstormFx]);

  /**
   * THE SHOP CUE RUNNER — what used to be ~35 lines of bespoke React per shop effect (diff a counter, wait a
   * frame, walk a cascade, measure each card, `playDef` a HARDCODED id) is now one loop over
   * `recruitMomentsSince`, with WHICH def plays coming from `bindings.json`.
   *
   * That is the point rather than the line saving: a shop effect is now re-bindable from the workbench, like
   * a combat one. Moments are still DERIVED from the counters the reducer already emits — see
   * `recruitMoments.ts` for why emission stays out of `reducer.ts` for now.
   */
  useEffect(() => {
    // MEASURED, not argued: "this body does not run on unrelated dispatches" is a claim about a count, so a
    // `?perf=1` capture reads `recruit:moment scan` against `recruit renders` (line ~643) and sees it directly.
    // Both are no-ops when the monitor is off. See docs/performance.md §5.
    perfMonitor.count('recruit:moment scan');
    const cur = runRef.current;
    const moments = recruitMomentsSince(drakkoPlan ? { ...cur, recruitBuffFx: cur.recruitBuffFx.filter((b) => !drakkoPlan.owned.has(b)) } : cur, prevRecruitSeqs.current) // a Drakko repeat's play on its beat
      .filter((m) => m.kind !== 'shopBuffAll' || ownsShopBuffFx(m.sourceCardId) || !stirsCover(cur.shopStirFx, m.attack ?? 0, m.health ?? 0)); // a minion's or a spell's own mist shows it (R-SHOP-STIR-01)
    captureRecruitSeqs(cur, prevRecruitSeqs.current);   // in place — no allocation on the per-action path
    if (moments.length === 0) return;
    perfMonitor.count('recruit:moment fired', moments.length);
    // The synchronous half of a real moment — binding lookup + cascade scheduling — on the clock, so
    // "a moment costs one `bindingFor` lookup more than the old code" is a hotspot line, not a belief.
    // Each buffer takes its turn (two Beardsleys bite one after the other; R-FX-BUFF-WATCHER-01).
    const srcRanks = buffSourceRanks(moments.flatMap((m) => (m.kind === 'minionBuffed' && m.sourceCardId ? [{ sourceCardId: m.sourceCardId, sourceUid: m.sourceUid }] : [])));
    // One bite per Beast however many buffers hit it; every buffer still plays its watcher (oneBitePerTarget).
    // A Quest's "Give minions in the Shop +A/+H" reward: its Shop-wide aura waits for the Quest beat (owner 2026-11-30).
    const questAura = (m: (typeof moments)[number]): boolean => m.kind === 'shopBuffAll' && !!m.sourceCardId && (CARD_INDEX[m.sourceCardId]?.quest?.reward.kind === 'shopBuff');
    const late: number[] = [];
    for (const m of moments) {
      if (!questAura(m)) continue;
      late.push(window.setTimeout(() => { runRecruitMomentCues(m, { cardIdOf: (uid) => runRef.current.board.find((c) => c.uid === uid)?.cardId ?? null, measure: (uid) => { const el = document.querySelector<HTMLElement>(`[data-uid="${uid}"]`); return el ? restingCenterOf(el) : null; } }); }, QUEST_REWARD_AT_MS));
    }
    const stops = perfMonitor.measure('recruit:moment cues', () => oneBitePerTarget(moments.filter((m) => !questAura(m))).map((m) => runRecruitMomentCues(m, {
      delayMs: m.kind === 'minionBuffed' && m.sourceUid ? buffSourceDelayMs(srcRanks.get(m.sourceUid)) : 0,
      // Read through the REF, not a captured `run`: a cascade outlives the action that started it, so a card
      // sold or tripled mid-sweep should resolve against the board as it is THEN, not as it was at dispatch.
      cardIdOf: (uid) => runRef.current.board.find((c) => c.uid === uid)?.cardId ?? null,
      measure: (uid) => {
        const el = document.querySelector<HTMLElement>(`[data-uid="${uid}"]`);
        return leftSpotOf(uid, el) ?? (el ? restingCenterOf(el) : null);
      },
      // The gem sound. On a board `rubyLanded` cascade this fires per gem, matching the sweep the eye sees;
      // on a `shopRubied` span the cue calls it ONCE, so the whole shop volley is a single gem sound.
      onLand: m.kind === 'rubyLanded' || m.kind === 'shopRubied' ? () => sfx.gemApply() : undefined,
    })));
    return () => { if (saleLeavesPlaying()) return; for (const stop of stops) stop(); for (const t of late) window.clearTimeout(t); }; // (R-FX-SOLD-PLAYS-ON-01)
    // ONLY the moment counters. Depending on `run` would re-run this on every dispatch — buy, sell, freeze,
    // refresh, drop — to discover it had nothing to do, which is strictly worse than the per-effect code it
    // replaced (that watched its own seq). The board is read through `runRef` instead, so it is not a dep.
    // `veinstormFxSeq` is here because Veinstorm now bumps ONLY it (its gemmed offers were pulled out of
    // `rubyLandedFx`), so without it the shop-gem span would never fire.
    // `shopBuffAllFxSeq` likewise: the run-wide shop buff has its own counter (diffed off `tavernBuyBonus`),
    // so without it here the shop-wide aura would never fire.
  }, [run.rubyLandedFxSeq, run.recruitFxSeq, run.veinstormFxSeq, run.shopBuffAllFxSeq]);
  // GOLDEN RUBY (owner Ruby batch 2026-09-24): "Show the Ruby-played animation AND the Gold-gain animation Paymaster
  // Pim uses." The gem is the ordinary `rubyLanded` cascade above; the Gold cue is Pimm's own `shout` binding
  // (`coin-shout` + its `maxGold` sound), resolved through the binding table rather than a hardcoded def so a
  // re-bind of Pimm carries over. It fires on the Ruby's target a beat after the gem, once per Gold payout.
  const prevRubyRiderSeq = useSwapRef(run.rubyRiderFxSeq, swapped);
  useEffect(() => {
    const seq = run.rubyRiderFxSeq;
    if (seq === undefined || seq === prevRubyRiderSeq.current) return;
    prevRubyRiderSeq.current = seq;
    const golds = (run.rubyRiderFx ?? []).filter((r) => r.rider === 'gold');
    if (golds.length === 0) return;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const stops: (() => void)[] = [];
    golds.forEach((g, i) => {
      timers.push(setTimeout(() => {
        stops.push(runRecruitMomentCues({ kind: 'shout', sourceCardId: 'dw_pimm', recipients: [{ uid: g.uid, count: 1 }] }, {
          cardIdOf: () => 'dw_pimm',
          measure: (uid) => {
            const el = document.querySelector<HTMLElement>(`[data-uid="${uid}"]`);
            return el ? restingCenterOf(el) : null;
          },
        }));
      }, GOLDEN_RUBY_COIN_DELAY_MS + i * GOLDEN_RUBY_COIN_GAP_MS));
    });
    return () => { if (saleLeavesPlaying()) return; for (const t of timers) clearTimeout(t); for (const s of stops) s(); }; // (R-FX-SOLD-PLAYS-ON-01)
    // Keyed on the seq only — the payload is read at the moment it moved (the `bounceFx` watcher's contract).
  }, [run.rubyRiderFxSeq]);
  // ANCIENT OF FORTUNE × HUNCH (2026-09-30): each Rounded Spellbook use raises max Gold by 1. The coin burst out of
  // the GOLD PILL (the authored `coin` def the sell path already plays there) is the beat, one per bump of the sim's
  // presentation counter. Nothing on the first render (the ref starts at the current value).
  const prevBookGoldSeq = useSwapRef(run.ancients?.bookGoldFxSeq, swapped);
  useEffect(() => {
    const seq = run.ancients?.bookGoldFxSeq;
    if (seq === undefined || seq === prevBookGoldSeq.current) return;
    prevBookGoldSeq.current = seq;
    if (!canPlayDefs()) return;
    const goldEl = document.querySelector('.goldpill');
    if (!goldEl) return;
    const gr = goldEl.getBoundingClientRect();
    if (playGoldFountain(gr, 1)) return;
    const g = { x: gr.left + gr.width / 2, y: gr.top + gr.height / 2 };
    playDef('coin', { source: g, target: g, cursor: g });
  }, [run.ancients?.bookGoldFxSeq]);
  const runeLedgerRef = useRef(new Map<string, Map<string, number>>());
  // RUNE-BUFF-UNIT: any minion a rune buffed this SHOP action gets the `rune-buff-unit` sparkle, on the unit
  // (owner ask 2026-08-19). The sim diffs each minion's rune-buff total (`runeBuffFxUnits`), so this fires for
  // every rune that buffs a unit with no per-rune wiring. Measured on the next frame — a stat change re-renders
  // the card, so its box is only trustworthy after layout. Combat + End-of-Turn rune buffs ride their own paths.
  useEffect(() => {
    const uids = run.runeBuffFxUnits;
    if (!uids || uids.length === 0 || !canPlayDefs()) return;
    // Resolved NOW, against the ledger from before this action; the positions are measured on the next frame.
    const trailRunes = new Map<string, string[]>();
    // A rune whose gift has an effect of its own (its Overflow's wave, an Imp's grin) is told by that alone.
    const shown = new Set(run.recruitBuffFx.flatMap((e) => { const id = e.overflow?.rune ?? e.fromRune; return id ? [`${id}|${e.targetUid}`] : []; }));
    const told = new Set(run.recruitBuffFx.flatMap((e) => (e.overflow?.rune || e.fromRune ? [e.targetUid] : [])));
    for (const card of [...run.board, ...run.hand]) {
      if (uids.includes(card.uid)) trailRunes.set(card.uid, runesThatBuffed(runeLedgerRef.current.get(card.uid), card).filter((id) => !shown.has(`${id}|${card.uid}`)));
    }
    const raf = requestAnimationFrame(() => {
      for (const uid of uids) {
        const el = document.querySelector<HTMLElement>(`[data-uid="${uid}"]`);
        const at = el ? restingCenterOf(el) : null;
        if (!at || (told.has(uid) && !trailRunes.get(uid)?.length)) continue; // it left the DOM (sold/tripled) before paint, or its effect plays already
        // THE TRAIL (owner 2026-11-13, R-RUNE-TRAIL-01): `rune-buff-trail` from each rune that buffed this unit, out of
        // the rune's own node and in its colour. Which rune is read off the card's buff ledger (`trailRunes`, below).
        let trail = false;
        for (const runeId of trailRunes.get(uid) ?? []) {
          const node = runeNodeCentre(runeId);
          if (node) { trail = true; playRuneBuffTrail(node, at, { uids: { source: null, target: uid }, rune: runeId }); }
        }
        playRuneBuffUnit(uid, at, trailRunes.get(uid)?.[0], trail ? TRAIL_HIT : 0); // it shines as the trail reaches it
      }
    });
    return () => cancelAnimationFrame(raf);
    // Only the seq — depending on the uid array would re-run on unrelated renders.
  }, [run.runeBuffFxSeq]);
  // The buff ledger as it stood BEFORE the latest action, so the effect above can tell which rune's row grew. Declared
  // after it on purpose: effects run in order, so the trail effect reads the old ledger and this one then replaces it.
  useEffect(() => {
    const m = new Map<string, Map<string, number>>();
    for (const c of [...run.board, ...run.hand]) m.set(c.uid, buffTotalsByLabel(c));
    runeLedgerRef.current = m;
  }, [run.board, run.hand]);
  // Buff Gust — the TAVERN flourish for any shop-time Fodder/Imp buff (owner ask 2026-07-16 ×2:
  // Godfodder's buff pick, Imp Overseer, Maw's End of Turn, Ritualist, Staff of Guel, Rune of Consumption,
  // Bane, …): the violet rush sweeps in from the shop row's flanks, pushed toward the board ends by the
  // `edgeOut` dial. Anchored to the SHOP ROW always (the cue means "the tavern got buffed"), never fired
  // Fodder Infusion — "the unit is SENDING Fodder into the shop" (owner ask 2026-07-16): organic violet
  // tendrils reach from the queuing unit (Maw / Godfodder / Soulfeeder / Korok / Burial Imp) up to the
  // shop line, striking just BELOW the row (never wrapping the shop cards), each with a strike flash +
  // motes and one "sending" pulse at the source. Composed from the existing `pixiFx.buffTendril` ribbons —
  // `count` of them fanned across `spreadFrac` of the row's width, staggered, curves alternating sides.
  const fireFodderInfusion = useCallback((sourceUid: string): void => {
    const st = useGame.getState().run;
    if (!st || st.phase !== 'recruit') return;
    const srcEl = document.querySelector(`[data-uid="${sourceUid}"]`);
    if (!srcEl) return; // source already left the DOM (a consumed Burial Imp) — skip gracefully
    const sr = srcEl.getBoundingClientRect();
    const from = { x: sr.left + sr.width / 2, y: sr.top + sr.height / 2 };
    const rowRects = [...st.shop.map((o) => o.uid), ...(st.spell ? [st.spell.uid] : [])].flatMap((uid) => {
      const el = document.querySelector(`[data-uid="${uid}"]`);
      return el ? [el.getBoundingClientRect()] : [];
    });
    if (rowRects.length === 0) return;
    const left = Math.min(...rowRects.map((r) => r.left));
    const right = Math.max(...rowRects.map((r) => r.right));
    const bottom = Math.max(...rowRects.map((r) => r.bottom));
    const cfg = getInfuseFxConfig();
    const cx = (left + right) / 2;
    const span = (right - left) * cfg.spreadFrac;
    for (let i = 0; i < cfg.count; i++) {
      const f = cfg.count === 1 ? 0.5 : i / (cfg.count - 1); // 0..1 across the fan
      const to = { x: cx - span / 2 + span * f, y: bottom + cfg.endYOff };
      const launch = (): void => pixiFx.buffTendril(from, to, {
        blend: 'add',
        curve: cfg.curve * (i % 2 === 0 ? 1 : -1) * (1 + Math.floor(i / 2) * 0.35), // alternate + widen → the branch look
        wobbleAmp: cfg.wobbleAmp, wobbleFreq: cfg.wobbleFreq,
        travelMs: cfg.travelMs, retractMs: cfg.retractMs,
        baseWidth: cfg.baseWidth, tipWidth: cfg.tipWidth, coreAlpha: cfg.coreAlpha,
        glowWidth: cfg.glowWidth, glowAlpha: cfg.glowAlpha,
        flashSize: cfg.flashSize, flashMs: cfg.flashMs,
        moteCount: cfg.moteCount, moteSpeed: cfg.moteSpeed, moteLife: cfg.moteLife,
        // The "sending" pulse fires once, on the first tendril only (a triple-pulse reads as flicker).
        pulseSize: i === 0 ? cfg.pulseSize : 0, pulseAlpha: cfg.pulseAlpha, pulseMs: i === 0 ? cfg.pulseMs : 0,
        colorCore: cfg.colorCore, colorGlow: cfg.colorGlow, colorFlash: cfg.colorCore, colorMote: cfg.colorGlow,
      });
      if (i === 0 || cfg.staggerMs === 0) launch();
      else window.setTimeout(launch, i * cfg.staggerMs);
    }
  }, []);
  const prevFodderSendSeq = useSwapRef(run.fodderSendSeq, swapped);
  useEffect(() => {
    const seq = run.fodderSendSeq;
    if (seq === undefined || seq === prevFodderSendSeq.current) return;
    prevFodderSendSeq.current = seq;
    const uid = run.fodderSendUid;
    if (!uid || run.phase !== 'recruit') return; // EoT stamps (Maw) land in combat — the beat fires those
    const raf = requestAnimationFrame(() => fireFodderInfusion(uid));
    return () => cancelAnimationFrame(raf);
  }, [run.fodderSendSeq, run.fodderSendUid, run.phase, fireFodderInfusion]);
  // WELD FX: an Attachment fusing onto a host — a ring eases in and converges on the card, then lands with
  // a flash + rising sparks, and the card wiggles ON the landing. For a HAND-PLAYED Magnetic the card's
  // slide-in has already finished by the time the sim dispatch lands, so the ring converges as it merges;
  // auto-welds (Banksly/Beatbot) just play at their own moment. EoT welds (Combinator / Cling / Money Bot)
  // stamp after the phase flips — those fire from the EoT BEAT instead (see playBeat).
  // NB: queries the DOM directly rather than via `findEl` — this lives ABOVE findEl's declaration, and a
  // `[findEl]` dep would read it in the temporal dead zone (crashes the screen on the first weld).
  //
  // BATCHED, and it has to stay that way: a single weld can land on up to a warband's worth of hosts at
  // once (golden Banksly + Beatbot mirrors + Cling Drones), and the naive shape — measure a card, animate
  // it, measure the next — interleaves a layout READ with a style WRITE per host, forcing a synchronous
  // reflow every iteration (`docs/performance.md`: cache the reads). So: measure ALL of them, then fire
  // ALL of them. One reflow per batch instead of N. `weldCfgFor` is hoisted for the same reason — it
  // rebuilds a 30-field object and is identical for every host in the batch.
  const fireWeldFxBatch = useCallback((uids: readonly string[], kind: 'play' | 'auto'): void => {
    if (uids.length === 0) return;
    // Timed as `fx:weldBatch` — the prime suspect for the Banksly/Beatbot weld-fanout hitch: N getBoundingClientRect
    // reads + N Pixi rings + N WAAPI wiggles in one frame. Cheap here → the fanout cost is React/Flip, not FX.
    perfMonitor.measure('fx:weldBatch', () => {
      const hosts: { el: Element; x: number; y: number }[] = [];
      for (const uid of uids) {
        const el = document.querySelector(`[data-zone="warband"] [data-uid="${uid}"]`);
        if (!el) continue;
        const r = (el.querySelector('.archbox') ?? el).getBoundingClientRect(); // READ pass — no writes yet
        hosts.push({ el, x: r.left + r.width / 2, y: r.top + r.height / 2 });
      }
      if (hosts.length === 0) return;
      const cfg = weldCfgFor(kind);
      const land = weldLandMs();
      for (const h of hosts) pixiFx.weldPulse(h.x, h.y, cfg); // WRITE pass
      applyWeldWiggle(hosts.map((h) => h.el), land); // the card reacts to the IMPACT, not the ring appearing
    });
  }, []);
  const prevWeldFxSeq = useSwapRef(run.weldFxSeq, swapped);
  useEffect(() => {
    const seq = run.weldFxSeq;
    if (seq === undefined || seq === prevWeldFxSeq.current) return;
    prevWeldFxSeq.current = seq; // inits to the current value, so a restored save never re-fires
    const uids = run.weldFxUids;
    const kind = run.weldFxKind ?? 'auto';
    if (!uids?.length || run.phase !== 'recruit') return;
    // One weld can land on several minions (a Beatbot mirrors it onto itself) — animate every one.
    const raf = requestAnimationFrame(() => fireWeldFxBatch(uids, kind));
    return () => cancelAnimationFrame(raf);
  }, [run.weldFxSeq, run.phase, fireWeldFxBatch]);
  // Tavern-Fodder consume: a ghost Fred pops in the tavern and swirls into the eater Demon.
  // The ghost carries the Fodder's *effective* stats (attack/health) so a Ritualist-buffed
  // Fred shows e.g. 3/3, not the 1/1 base.
  const [fodderAnim, setFodderAnim] = useSwapState<
    {
      key: number;
      ghosts: { fid: string; attack: number; health: number; x0: number; y0: number; w: number; h: number }[];
    }[]
  >(NO_EATS, swapped);
  const eatKeyRef = useRef(0); // one key per Consume on screen: two that overlap each keep their own meals
  const liveEatsRef = useRef(new Set<() => void>()); // every Consume still playing, so leaving the Shop can end them
  const prevFodderSeq = useSwapRef(run.fodderEatenSeq, swapped);
  const prevShopEatSeq = useSwapRef(run.shopEatenSeq, swapped); // Set 2's shop-minion consume — its own channel (see state.ts)
  const prevEatFlashSeq = useSwapRef(run.fodderEatenSeq, swapped); // the stat-diff flash's own eat tracker (suppresses the eaters' instant pop)
  const prevFxSeq = useSwapRef(run.recruitFxSeq, swapped); // inits to current so it never fires on mount (a resumed save may carry a bumped seq)
  const prevEpicFireSeq = useSwapRef(run.epicFireFxSeq, swapped); // epic multiplier fires (R-FX-EPIC-FIRE-01), same mount rule
  const prevShoutLinkSeq = useSwapRef(run.shoutLinkFxSeq, swapped); // the Shop's Shout chain links (R-SHRIEKER-BEATS-01), same mount rule
  const shoutChainTimersRef = useRef<number[]>([]); // the chain's delayed links + buff waves, cleared on unmount
  /** Buff-FX waves captured while the arena covered the board (a combat-grant's settle-time reactor) — replayed on the shop reveal. */
  const settleFxRef = useSwapRef<RunState['recruitBuffFx']>([], swapped);
  // The buffed minions an ale cast is visualizing this action, so the generic buff tendril is suppressed for
  // them (same rule as `rubyOwned` below). Keyed by `recruitFxSeq` so it only applies to that one action.
  const spellCastOwnedRef = useSwapRef<{ seq: number; uids: Set<string> }>({ seq: -1, uids: new Set() }, swapped);
  const prevAuraSeq = useSwapRef(run.auraFxSeq ?? 0, swapped); // aura-wash FX watcher — same init-to-current contract
  // A one-shot flourish under a freshly-played minion whose Battlecry just fired.
  const [battlecryUids, setBattlecryUids] = useSwapState<Set<string>>(new Set(), swapped);
  // Per-uid clear timers for that flourish. In a ref, not the effect's cleanup, so a hold survives the next
  // board change — see the battlecry effect for what cancelling them cost.
  const bcTimersRef = useRef<Map<string, number>>(new Map());
  // Lazily seeded (perf audit 2026-08-06): `useRef(expr)` evaluates its argument on EVERY render and throws
  // it away after the first — two .map() arrays + two Sets per render, at drag frame rate. The null-guard
  // runs the construction exactly once, with the same first-render seed.
  const prevBoardUidsRef = useSwapRef<Set<string> | null>(null, swapped);
  /** Board uids the PLAYER just placed by a play (see the arrival watcher): their landing is `applyDrop`'s. */
  const playerPlacedRef = useSwapRef<Set<string>>(new Set(), swapped);
  prevBoardUidsRef.current ??= new Set(run.board.map((c) => c.uid));
  // COALESCE watcher state. A card that appears in hand from nowhere gets the arcane materialise; see the
  // effect below for what's deliberately excluded (buys, gilds, Refrain bounces).
  const prevHandUidsRef = useSwapRef<Set<string> | null>(null, swapped);
  prevHandUidsRef.current ??= new Set(run.hand.map((c) => c.uid));
  const prevCoreCardsRef = useSwapRef<number | null>(null, swapped); // Frothing and Spellbound Shards the Core held
  // `minionPlayed` cue state — its OWN board/hand snapshots (NOT the coalesce watcher's `prevHandUidsRef`,
  // which a layout effect advances mid-commit before this effect reads it). A minion played from hand is new
  // to the board this frame AND was in the hand last frame; tokens and Triple-merges never pass through hand.
  const playedPrevBoardRef = useSwapRef<Set<string> | null>(null, swapped);
  playedPrevBoardRef.current ??= new Set(run.board.map((c) => c.uid));
  const playedPrevHandRef = useSwapRef<Set<string> | null>(null, swapped);
  playedPrevHandRef.current ??= new Set(run.hand.map((c) => c.uid));
  const prevTriplesRef = useSwapRef<number>(run.triplesMade ?? 0, swapped);
  /** Where each would-be triple copy stood on the LAST commit — the gild's trails start there, because the sim
   *  consumes the copies inside the commit that reports the triple (see `gildTrailSources.ts`). */
  const gildSnapRef = useSwapRef<Map<string, GildSnap>>(new Map(), swapped);
  /** The copy the player has just let go of or picked, if it finished a triple: it was made and used up in one action, so it was never in
   *  a row. Set before the dispatch, read by the gild in the commit it makes. */
  const gildCopyRef = useSwapRef<GildCopy | null>(null, swapped);
  /** How long this commit's rows wait for the copies of a triple still standing in them (the hand's glide reads it once). */
  const gildHoldMsRef = useRef(0);
  /* Set at the `buy` dispatch: a bought card was already visible in the tavern, so it is acquired rather
     than conjured. It gets its own shop→hand slide (`buySlide`) instead of the arcane coalesce, so this
     carries the release point the slide starts from (owner ruling 2026-07-22).

     It holds the HAND uid, resolved from the store right after the dispatch — NOT the shop uid that was
     dragged. A buy mints a fresh `b<n>` uid for the hand copy (`reducer.ts` `case 'buy'`), so matching on
     the shop uid never matched anything and every bought card still coalesced (owner report 2026-07-23).

     A uid rather than a bare flag, too: as a flag it discarded every fresh card in the commit, so anything
     a buy ALSO conjures in the same tick lost its coalesce — Dupes, Gorr's Four Peat, the Drakko and
     Chronos quest rewards, the Spellslinging gold drip. */
  const buyPendingRef = useSwapRef<{ uid: string; from: BuyFrom } | null>(null, swapped);
  /* Set at a drag-drop that PLACES a minion on the board or REARRANGES one (board / hand / shop reorder).
     The dragged card is excluded from the settle FLIP (it appears at its committed slot with no glide — see
     `handFlipRef`'s `uid !== d.uid`), so it's ours to slide the last stretch home from where you released
     it, using the same `buySlide` motion a buy uses but 30% faster (owner call 2026-07-24). Carries the
     card's uid (kept across a play/reorder, unlike a buy which mints a new one), the row selector to find it
     in, and the release box. Buy + sell are deliberately NOT set here: buy has its own slide, sell removes
     the card. */
  const placePendingRef = useSwapRef<{ uid: string; sel: string; from: BuyFrom } | null>(null, swapped);
  /* cardIds whose in-combat coalesce actually played (see the hand-grant watcher), so the settle-side
     coalesce suppresses exactly those and nothing else. Consumed one-per-card by the coalesce watcher as
     the grants land in the real hand, which happens at `settleCombat` on a win but not until
     `resolveCombat` on a loss — matching there rather than at the phase flip is what keeps both paths
     single-fire. On a SKIPPED replay nothing renders mid-fight, so this stays empty and those grants
     coalesce on arrival instead of losing their effect entirely. */
  const grantPlayedRef = useSwapRef<string[]>([], swapped);
  // How many hand-grant previews have already materialised (index into `handPreviews`).
  const grantsShownRef = useSwapRef(0, swapped);
  /* cardIds an End-of-Turn BEAT has granted to hand so far, appended one beat at a time. `faceOmen` commits
     every End-of-Turn grant in a single dispatch after the LAST beat, so the whole batch used to appear at
     once, after every pulse had already fired. Showing the projection's per-beat grants (`EotStepFx.handGrants`)
     as the beats run puts each card's arrival on its own pulse (owner ask 2026-07-27); the real cards replace
     them at `faceOmen`, and `grantPlayedRef` keeps them from materialising twice. */
  const [eotGrants, setEotGrants] = useSwapState<string[]>([], swapped);
  // GAMBLE'S DIE (owner ask 2026-08-15; 3D die per the 2026-09-17 handoff): the spell rolls the SAME shared
  // `DiceRoll` the Gambler's hero power does — THROWN from the point you released the card (the last pointer
  // position, recorded below) toward the board centre, bouncing across the table (owner follow-up 2026-09-17) —
  // and the card it won is WITHHELD from the hand until the die's FINAL touchdown (`onLand`), not until it settles. The pull itself already resolved in the reducer
  // (deterministic/replayable) — this is purely when you get to see it. The face IS the tier pulled.
  const [gambleDie, setGambleDie] = useSwapState<{ result: DieFace; x: number; y: number; to: { x: number; y: number }; seed: number; key: number } | null>(null, swapped);
  /** Where a Gamble die thrown from `from` lands (owner follow-up 2026-09-17): toward the board centre, bent by the
   *  seeded wobble, clamped inside the viewport and above the hand row. ONE layout read per cast, never per frame. */
  const gambleLanding = (from: { x: number; y: number }, seed: number): { x: number; y: number } => {
    const p = diceRollParamsFor('spell').throw!;
    const board = document.querySelector('[data-zone="warband"]')?.getBoundingClientRect();
    const hand = document.querySelector('.row.hand')?.getBoundingClientRect();
    const centre = board ? { x: board.left + board.width / 2, y: board.top + board.height / 2 } : { x: window.innerWidth / 2, y: window.innerHeight / 2 };
    // The flick just before release sets the direction and (mildly) the distance; a still release throws toward
    // the board centre. Real input, so only the seeded wobble below is the replay-pinned part.
    const flick = flickOf(pointerTrailRef.current, { ...from, t: performance.now() });
    const dir = flick?.dir ?? towardBoard(from, centre);
    const distance = p.distance * (flick ? flickDistanceScale(flick.speed, p.flickScale) : 1);
    const to = throwLanding(from, dir, { distance, jitterDeg: p.jitterDeg }, diceCosmetics(seed).throwJitter,
      { width: window.innerWidth, height: window.innerHeight, handTop: hand?.top ?? window.innerHeight, margin: 60 });
    // DEV fire log (same spirit as the FX fire log): what the throw read, so a "it went the wrong way" report can
    // be checked against the samples rather than guessed at.
    if (import.meta.env.DEV) console.debug('[dice] throw', JSON.stringify({ from, flick, dir, distance, to, samples: pointerTrailRef.current.length, handTop: hand?.top }));
    return to;
  };
  const [gambleHold, setGambleHold] = useSwapState<readonly string[] | null>(null, swapped);
  /* THE LASSO HOLDS (`lassoHolds.ts`). `holds.shop` keeps a STOLEN Shop offer rendered in its own slot — the
     real card, not a placeholder, because the beam has to have something to hit — and `holds.hand` keeps its
     copy out of the fan, both until that steal's beam lands. The sim spliced the offer and pushed the hand
     copy in the same commit; these two put the moment back where the player can read it.

     Derived DURING RENDER (like `heldConsume`), never in an effect: a passive effect runs after the FLIP layout
     effect has already animated the row closing, and the whole point is that the row must not move yet.

     The hand side is keyed by the arrival's own uid, never a blanket flag — a flag threw away every other fresh
     card in the same tick once already (2026-07-23), and the sim hands us the exact uid.

     PHASE GATE: recruit only. An End-of-Turn steal stamps this channel from inside `faceOmen`, after the phase
     has flipped, so it rides its own beat instead — the `cardGranted` presenter on the authoritative path,
     `EotStepFx.steals` on the legacy one.

     The wiring is `useLassoCascade` (seed, clock, escape hatches). It is declared HERE, where the holds are
     rendered, and reaches the beam code far below through `lassoHandlersRef` — assigned during render at its
     definition site, so it is always current before any effect runs. */
  const lassoHandlersRef = useRef<LassoCascadeHandlers>({ onLaunch: () => {}, onContact: () => {} });
  const lassoShopUids = useMemo(() => run.shop.map((o) => o.uid), [run.shop]);
  const lassoCascade = useLassoCascade({
    seq: run.lassoFxSeq ?? 0,
    events: run.lassoFx ?? EMPTY_LASSO_EVENTS,
    phase: run.phase,
    shopUids: lassoShopUids,
    handlers: lassoHandlersRef,
    screen: screenId,
  });
  const lassoHolds = lassoCascade.holds;
  const trackLassoBeatTimer = lassoCascade.trackBeatTimer;
  const pointerRef = useRef({ x: 0, y: 0 });
  // The last ~150 ms of pointer motion (a small ring, newest last) — the THROW's direction is the flick the mouse
  // made just before the card was released (owner ask 2026-09-17), read by `flickOf` at roll start.
  const pointerTrailRef = useRef<PointerSample[]>([]);
  useEffect(() => {
    const onMove = (e: PointerEvent): void => {
      pointerRef.current = { x: e.clientX, y: e.clientY };
      const trail = pointerTrailRef.current;
      const t = performance.now();
      trail.push({ x: e.clientX, y: e.clientY, t });
      while (trail.length > 0 && t - trail[0]!.t > FLICK_WINDOW_MS) trail.shift();
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerdown', onMove, { passive: true });
    return () => { window.removeEventListener('pointermove', onMove); window.removeEventListener('pointerdown', onMove); };
  }, []);
  const prevGambleSeq = useSwapRef(run.gambleRoll?.seq, swapped);
  useEffect(() => {
    const seq = run.gambleRoll?.seq;
    const prev = prevGambleSeq.current;
    prevGambleSeq.current = seq;
    if (!seq || seq === prev) return;
    const tier = run.gambleRoll!.tier;
    if (tier < 1 || tier > 6) return;
    const { x, y } = pointerRef.current;               // where the spell was released
    const held = run.gambleWonUids ?? (run.gambleWonUid ? [run.gambleWonUid] : []);
    if (held.length) setGambleHold(held);                // hold the prize(s) back until the die lands (two under Rune of Gambling)
    const seed = diceSeed('spell', seq);
    setGambleDie({ result: tier as DieFace, x, y, to: gambleLanding({ x, y }, seed), seed, key: seq });
    sfx.gamble();                                       // the die launches
    return () => setGambleHold(null);                   // a second roll mid-tumble never strands the first prize
  }, [run.gambleRoll?.seq, run.gambleRoll?.tier, run.gambleWonUid, run.gambleWonUids]);
  // DEV: the Dice tuner's ▶ Test rolls a spell-tinted die at the screen centre (no Gamble in hand needed).
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const on = (e: Event): void => {
      const face = Math.min(6, Math.max(1, (e as CustomEvent<{ face?: number }>).detail?.face ?? 1)) as DieFace;
      const from = { x: window.innerWidth / 2, y: window.innerHeight * 0.8 };
      const seed = diceSeed('spell', 1000 + face);
      setGambleDie({ result: face, ...from, to: gambleLanding(from, seed), seed, key: -(1000 + face) });
      sfx.gamble();
    };
    window.addEventListener(DICE_TEST_EVENT, on);
    return () => window.removeEventListener(DICE_TEST_EVENT, on);
  }, []);
  /**
   * The uid the Choose One prompt is previewing ON THE BOARD (see `chooseOnePreview`), or undefined. Hidden
   * from the hand ROW while it stands there, so it is in one place rather than two.
   *
   * Filtered at the RENDER site, never out of `handViews`: the row asserts a view exists for every card it
   * iterates (`handViews.get(m.uid)!`), so dropping the entry while the row still walked `run.hand` crashed
   * Card on `undefined.attack` (caught live, 2026-09-01). The view map stays complete; only the row skips it.
   */
  // Held through BOTH open steps of the play — the prompt AND a targeted branch's aim (owner bug 2026-09-25);
  // see `chooseOneHeldSlot`. Memoized on the two fields so the board splice below keeps a stable identity.
  const chooseOneHeld = useMemo(() => chooseOneHeldSlot({ chooseOne: run.chooseOne, pendingTarget: run.pendingTarget }), [run.chooseOne, run.pendingTarget]);
  const chooseOnePreviewUid = chooseOneHeld?.uid;
  const handShown = chooseOnePreviewUid
    ? run.hand.filter((c) => c.uid !== chooseOnePreviewUid)
    : run.hand;
  // …and a LASSOED card is held out of the fan until its beam lands (see `lassoHolds`), on top of the gamble
  // hold. BOTH hiders narrow `handShown` in the one expression, so the row can only ever iterate cards the
  // view map was built from (`handRowViews.test.ts` pins that rule) — and the unheld case keeps the array's
  // identity, so the memoized hand row still bails out.
  /* START OF TURN HOLDS (R-SOT-BEAT-01, `sotBeats.ts`). A Start-of-Turn batch arrives with `resolveCombat`, under the
     return curtain, but its consequences belong to beats that play after the wipe. Everything a batch produced is held
     back until its own cue: the recipients' stat gains (a delta off the real stats) and the new cards (out of the hand,
     board and shop rows). DERIVED DURING RENDER on the seq (the `heldConsume` pattern), never in an effect, so no frame
     ever paints the raised numbers or the new cards, and no row FLIPs toward them early. `sotPlaying` stays true from
     the batch's arrival until its last beat's tail: the turn timer and the Shop's offers wait on it. */
  const [sotHolds, setSotHolds] = useSwapState<SotHolds>(NO_SOT_HOLDS, swapped);
  const [sotPlaying, setSotPlaying] = useSwapState(false, swapped);
  const [sotSeqSeen, setSotSeqSeen] = useSwapState(run.sotBeatFxSeq ?? 0, swapped); // inits to current: a resumed save never holds a stale batch
  if (!swapped && (run.sotBeatFxSeq ?? 0) !== sotSeqSeen) { // a swap is not a new batch: the reset above took the new run's seq
    setSotSeqSeen(run.sotBeatFxSeq ?? 0);
    const batch = run.sotBeatFx ?? [];
    if (batch.length > 0) {
      setSotHolds((prev) => holdSotBeats(prev, batch));
      setSotPlaying(true);
    }
  }
  const sotHeld = sotHolds.stats;
  /* A TRIPLE MADE AT START OF TURN (R-SOT-GILD-01, `turnStartGild.ts`): its golden card stays out of its row and its gild
     is parked until the Shop is in front of the player (the wipe at rest, the Start-of-Turn beats done, no offer such as
     the Runeforge covering it). Parked during render, below the wipe state, so no frame paints the golden early. */
  const [gildHold, setGildHold] = useSwapState<readonly HeldGild[] | null>(null, swapped);
  const [gildTriplesSeen, setGildTriplesSeen] = useSwapState(run.triplesMade ?? 0, swapped);
  // QUEST (minion keyword): the Shop's Quest stamps. EVERY stamp is its own live entry (round 8, owner 2026-11-30: rapid
  // play completed Quests close together and the second one used to cancel the first's evolve and release its reward
  // early): its own reward hold (computed as it arrived), its own evolve swaps, and it leaves only when its own Quest
  // beat (and evolve) has played. Derived during render on the seq, like the Start of Turn holds, so no frame paints a
  // reward or a new form early. A stamp made as the Shop opens (with this commit's Start of Turn batch) is `sot`: its
  // minion's Start of Turn beat plays it and holds what it pays.
  const questFxSeq = run.minionQuestFxSeq ?? 0;
  /** The run the screen last COMMITTED (written after commit): the board an evolve's added keywords are read against. */
  const committedRunRef = useRef(run);
  useLayoutEffect(() => { committedRunRef.current = run; }, [run]);
  /* THE DESTROY BEAT'S ARRIVALS (owner 2026-12-04, `choreographer/destroyBeat.ts`): a minion that arrives on the board in
     the action that destroyed something (an Echo's summon into the freed slot, a Rise, a Shout's token) holds its pop
     until the destroy window ends, so the death reads first. Derived during render on the Shop FX seq, so the card mounts
     already held (its slot is taken at once, as combat's summon takes a held slot, and the ghost plays over it). Only for
     the run it was derived on: the next action's arrivals pop as usual. The player's own placed card is never held. */
  const [destroyPopSeen, setDestroyPopSeen] = useSwapState(run.shopFxSeq, swapped);
  const [destroyPop, setDestroyPop] = useSwapState<{ run: RunState; uids: ReadonlySet<string>; ms: number } | null>(null, swapped);
  if (!swapped && run.shopFxSeq !== destroyPopSeen) {
    setDestroyPopSeen(run.shopFxSeq);
    const n = run.phase === 'recruit' && getShopDeathFxConfig().deathEnabled ? planShopDestroys(run.shopDeathFx ?? []).length : 0;
    const beat = shopDestroyBeatMs(n, { reduced: prefersReducedMotion(), rapid: shopInputRapid() });
    // The destroys themselves wait for the minion that caused them to land, and a minion Shop damage killed for the hit that did it.
    const hitAt = beat > 0 ? Math.max(0, ...(planRunStrikes(run, { travelOf: strikeTravelMs, leadMs: fallLeadMs() })?.struckAt.values() ?? [])) : 0;
    const ms = beat > 0 ? Math.max(beat + fallLeadMs(), hitAt > 0 ? hitAt + shopDestroyBeatMs(1) : 0) : 0;
    const before = new Set(committedRunRef.current.board.map((c) => c.uid));
    const placed = playerPlacedRef.current;
    const uids = ms > 0 ? new Set(run.board.filter((c) => !before.has(c.uid) && !placed.has(c.uid)).map((c) => c.uid)) : null;
    setDestroyPop(uids && uids.size > 0 ? { run, uids, ms } : null);
  }
  const destroyPopLive = !!destroyPop && destroyPop.run === run;
  const [questSeqSeen, setQuestSeqSeen] = useSwapState(questFxSeq, swapped);
  const [questLive, setQuestLive] = useSwapState<readonly QuestStamp[]>(NO_QUEST_STAMPS, swapped);
  if (!swapped && questFxSeq !== questSeqSeen) {
    setQuestSeqSeen(questFxSeq);
    const list = run.minionQuestFx ?? [];
    if (run.phase !== 'combat' && list.length > 0) {
      const sot = (run.sotBeatFxSeq ?? 0) !== sotSeqSeen && (run.sotBeatFx?.length ?? 0) > 0;
      const hold = sot ? NO_QUEST_REWARD_HOLD : questRewardHold(run, list.filter((q) => q.reward !== 'evolve'));
      const was = committedRunRef.current;
      const evolveKw = evolveKeywordHold([...was.board, ...was.hand], run.board, list);
      setQuestLive((prev) => [...prev, { seq: questFxSeq, list, hold, swapped: EMPTY_UIDS, evolveKw, sot }]);
    }
  }
  if (run.phase === 'combat' && questLive.length > 0) setQuestLive(NO_QUEST_STAMPS); // the Shop's moments end with it
  /** A Quest's completion is still playing in the Shop: an overlay its reward opened (a Discover) waits for it. */
  const questFxBusy = run.phase !== 'combat' && questLive.length > 0;
  /**
   * THE REWARD WAITS FOR THE QUEST (owner 2026-11-30, `questFx/questRewardHold.ts`): while a Quest paid by a Shop action
   * plays, what its reward put on screen is held back: a granted card stays out of the hand (or off the board), the Shop
   * offers keep their old stats, the Gold pill its old forecast. Each stamp's hold lands when its own beat ends.
   */
  const questRewardHeld = useMemo(() => mergeQuestRewardHolds(questLive.map((st) => st.hold)), [questLive]);
  // …and a Quest's Shop buff: every offer's number is withheld until the Quest beat ends, then rolls in (`holdStat`).
  // A layout effect, so the commit's own paint already shows the old numbers.
  // Per stamp, once, as it arrives; never snapped by rapid input (a Quest is a rare moment that always plays out).
  const questShopBuffSeenRef = useRef(new Set<number>());
  useLayoutEffect(() => {
    for (const st of questLive) {
      if (questShopBuffSeenRef.current.has(st.seq)) continue;
      questShopBuffSeenRef.current.add(st.seq);
      const buff = st.hold.shopBuff;
      if (buff) for (const o of run.shop) holdStat(o.uid, buff, { origin: 'cue', startAt: QUEST_REWARD_AT_MS, keepUnderRapidInput: true });
    }
  }, [questLive, run.shop]);
  const handHeldBack = (uid: string): boolean => !!gambleHold?.includes(uid) || lassoHolds.hand.has(uid) || !!sotHolds.hand?.has(uid) || questRewardHeld.hand.has(uid) || !!gildHold?.some((g) => g.uid === uid);
  const gambleHand = gambleHold || lassoHolds.hand.size || sotHolds.hand?.size || gildHold || questRewardHeld.hand.size ? handShown.filter((c) => !handHeldBack(c.uid)) : handShown;
  /* WHISPER DISSIPATE (owner 2026-10-14, `whisperDissipate.ts`). On End Turn every unused Whisper plays its drift-and-fade
     in the hand row while the End-of-Turn beats and the combat transition run (never delaying them). The commit removes
     it from `run.hand`; the row then holds it as a GHOST at its slot until its own fade ends, and drops it the moment the
     fade ends, before or after the commit, so the hand glides shut behind it. */
  const [whisperFade, setWhisperFade] = useSwapState<{ items: WhisperFadeItem[]; ghosts: Map<string, BoardCard>; views: Map<string, CardView>; ended: Set<string> } | null>(null, swapped);
  const whisperFadeTimersRef = useRef<number[]>([]);
  /** Set when a dissipated Whisper leaves the row, so the hand's close-the-gap glide runs even once combat has begun. */
  const whisperGlideRef = useSwapRef(false, swapped);
  useEffect(() => () => { for (const t of whisperFadeTimersRef.current) window.clearTimeout(t); }, [screenId]); // and on a screen swap (R-DUOS-VIEW-NOREMOUNT-01)
  // Done once every fade has ended and the commit has taken the cards out of the run (a fade that ends while the
  // End-of-Turn beats still show the old hand keeps hiding it until then).
  useEffect(() => {
    if (!whisperFade || whisperFade.ended.size < whisperFade.items.length) return;
    if (run.hand.some((c) => whisperFade.ended.has(c.uid))) return;
    setWhisperFade(null);
  }, [whisperFade, run.hand]);
  const handRow = useMemo(
    () => (whisperFade ? mergeWhisperFade(gambleHand, whisperFade.items, whisperFade.ghosts, whisperFade.ended) : gambleHand),
    [gambleHand, whisperFade],
  ) as BoardCard[];
  const whisperFadeDelays = useMemo(
    () => (whisperFade ? new Map(whisperFade.items.filter((i) => !whisperFade.ended.has(i.uid)).map((i) => [i.uid, i.delayMs] as const)) : null),
    [whisperFade],
  );
  // Minions summoned to the BOARD during End-of-Turn playback (Moira re-firing a summoner) — injected into the
  // rendered board on their beat so they arrive in real time, replaced by the real cards at commit (same uid).
  const [eotSummons, setEotSummons] = useSwapState<{ uid: string; cardId: string; index?: number }[]>([], swapped);
  // Keywords gained on board minions during End-of-Turn playback — overlaid so the pip shows on the beat.
  const [eotKeywords, setEotKeywords] = useSwapState<ReadonlyMap<string, ReadonlySet<string>>>(EMPTY_KW, swapped);
  // uid -> the card it BECAME this End of Turn (Skybound Ascendant's tier-up), so the swap renders on the beat.
  const [eotTransforms, setEotTransforms] = useSwapState<ReadonlyMap<string, string>>(EMPTY_TRANSFORMS, swapped);
  // A Quest that FILLS during End of Turn: its tally reads full (and done) from the moment its completion starts,
  // before the turn commits, so the exclamation point never plays over a counter that says "14/15".
  const [eotQuestPaid, setEotQuestPaid] = useSwapState<ReadonlySet<string>>(EMPTY_UIDS, swapped);
  /** End of Turn Quest evolves past their swap but not yet landed: the new face, without the keywords it adds. */
  const [eotEvolveAloft, setEotEvolveAloft] = useSwapState<ReadonlySet<string>>(EMPTY_UIDS, swapped);
  // QUEST TALLY ON ITS BEAT (R-MINIONQUEST-TALLY-02): the Quest counts each End of Turn beat has delivered so far, by
  // board uid (`questTally.ts`). The board renders its pre-End-of-Turn counters plus these, so a tally moves on the
  // beat that counted it instead of jumping at the commit.
  const [eotQuestTally, setEotQuestTally] = useSwapState<ReadonlyMap<string, number>>(EMPTY_QUEST_TALLY, swapped);
  const [eotCastTally, setEotCastTally] = useSwapState<ReadonlyMap<string, number>>(EMPTY_QUEST_TALLY, swapped); // R-CAST-TALLY-EOT-01
  // Shop resource deltas delivered so far this End of Turn (upgrade price, free Refreshes, next-turn Gold), folded
  // onto the HUD props so the price on the Tier stone drops on its beat (R-EOT-ECON-01). Null outside playback.
  const [eotResources, setEotResources] = useSwapState<Readonly<Record<string, number>> | null>(null, swapped);
  // Only while the End-of-Turn lock holds: the commit and the lock release land in one tick, so the HUD never adds a
  // delivered delta on top of the committed run (the deltas are cleared when the next End of Turn starts).
  const eotRes = eotAnimating ? eotResources : null;
  // SPELL POWER gained so far this End of Turn. The run only moves at the commit, so the hand prints through this until
  // then (R-REALTIME-01): Edge Fire's number lands on a card that already says it.
  const [eotSpells, setEotSpells] = useSwapState<{ attack: number; health: number } | null>(null, swapped);
  const gainEotSpells = (attack: number, health: number): void => setEotSpells((p) => ({ attack: (p?.attack ?? 0) + attack, health: (p?.health ?? 0) + health }));
  const eotSpellA = eotAnimating ? eotSpells?.attack ?? 0 : 0, eotSpellH = eotAnimating ? eotSpells?.health ?? 0 : 0;
  // The same flourish under minions whose End-of-Turn effect just procced (as the turn ends).
  const [eotProcUids, setEotProcUids] = useSwapState<Set<string>>(new Set(), swapped);
  // Subset of eotProcUids whose effect OFFICIALLY fired this beat (cadence paid off / non-cadence EOT) —
  // these pulse the medallion (ring); progress-only ticks (in eotProcUids but not here) just glow.
  const [eotPulseUids, setEotPulseUids] = useSwapState<Set<string>>(new Set(), swapped);
  const discoverBurstRef = useRef<HTMLDivElement>(null); // mount point for the discover burst FX layer
  // Tokens summoned by a battlecry this play — their card mount-pop is held ~0.2s so the trigger pulse
  // reads first, THEN the token appears (e.g. Alleycat's pulse → Stray pops in just after).
  const [summonDelayUids, setSummonDelayUids] = useSwapState<Set<string>>(new Set(), swapped);
  /** The pop delay of a played minion's tokens while it falls (0 = the stylesheet's own 0.2 s). */
  const [summonPopMs, setSummonPopMs] = useSwapState(0, swapped);
  // …and the destroy beat's arrivals ride the same mount-pop hold, with the window's length (`destroyPop` above).
  const boardPopDelayUids = useMemo<ReadonlySet<string>>(
    () => (destroyPopLive ? new Set([...summonDelayUids, ...destroyPop!.uids]) : summonDelayUids),
    [destroyPopLive, destroyPop, summonDelayUids],
  );
  // Loss-damage sequence: on a defeat, surviving enemy tiers + the opponent's tier fly up into a damage
  // counter above the enemy board, then a Pixi bolt blasts it into the Resolve bar (which drops on impact).
  const [lossPhase, setLossPhase] = useSwapState<null | 'tally' | 'blast' | 'done'>(null, swapped);
  const lossSeqRef = useSwapRef(false, swapped);
  /** The hero attack in flight (Classic or a cosmetic style), held in a REF because the effect's deps (`replay.frame`)
   *  keep changing after the replay ends: it is cancelled only when combat actually ends, and on unmount. */
  const blastRef = useRef<HeroAttackHandle | null>(null);
  // THE COMBAT HARD STOP (R-COMBAT-HARDSTOP-01): set at the End Combat press; freezes the replay's beat clock so no
  // further beat of the fight plays behind the return wipe. Cleared when the fight is left.
  const [combatHalted, setCombatHalted] = useState(false);
  const endTurnPendingRef = useRef(false); // the end-of-turn beat sequence is playing before combat
  /** +padding between the LAST End-of-Turn beat and the combat curtain (owner ask 2026-08-29) — the final
   *  proc gets a breath before the blue sweeps. Turns with NO beats skip it (their fast paths dispatch
   *  immediately, so an empty turn still cuts straight to the curtain). */
  const EOT_COMBAT_PAD_MS = 500;
  /** How long a watch screen's held End of Turn waits for the watched player's next view before settling anyway. 12 s
   *  (was 4 s): a Versus End Turn now starts when the round CLOSES (R-VERSUS-EARLY-EOT-01), so the watched player's
   *  commit trails its beats by the resolver's time too (typically ~2 s, measured up to ~11 s on a cold resolver). */
  const EOT_HOLD_SAFETY_MS = 12_000;
  const eotPadFiredRef = useRef(false); // once-guard: the unmount safety net's finish() must not double-schedule
  /** A WATCH SCREEN End of Turn that has played its beats and waits for the watched player's next view (see the
   *  completion's `recorded.hold`): settled the moment the run leaves the shop, or by the safety net. */
  const eotHeldRef = useRef<{ settle: () => void; timer: number } | null>(null);
  // CHOREOGRAPHER PR 4: cancels the authoritative player's rAF loop and force-commits, so unmounting
  // mid-animation can never strand a prepared transaction with End Turn locked.
  const eotCancelRef = useRef<null | (() => void)>(null);
  // If the recruit screen goes away while the authoritative timeline is playing, stop the loop and DELIVER
  // the rest — which commits the prepared action. The blueprint's rule is that failure or skip must never
  // softlock End Turn (§5.6); because the state was already resolved, finishing early lands exactly the same
  // run as watching it play out.
  useEffect(() => () => {
    eotCancelRef.current?.();
    eotCancelRef.current = null;
    for (const stop of [...liveEatsRef.current]) stop(); // an unmount mid-Consume cannot strand one
  }, [screenId]); // a Duos teammate swap is the same "screen goes away" (R-DUOS-VIEW-NOREMOUNT-01)
  // During the End-of-Turn animation, the per-proc stats to *show* on each minion (uid → live stats),
  // so the board's numbers climb one proc at a time. Null outside the animation (show the real stats).
  const [eotAnimStats, setEotAnimStats] = useSwapState<Record<string, { attack: number; health: number }> | null>(null, swapped);
  // (The Start-of-Turn stat hold, `sotHeld`, is derived with the other Start-of-Turn holds above the hand filter.)
  // During the same animation, the running SHOP-offer buff delta per offer uid — so a shop minion buffed by an
  // End-of-Turn effect (Moira re-firing Market Tormentor / Contract Butcher) shows its stats climb in real time
  // on the beat, not jump only after the phase commits (owner ask 2026-08-12). Null outside the animation.
  const [eotShopStats, setEotShopStats] = useSwapState<Record<string, { attack: number; health: number }> | null>(null, swapped);
  // Shop offers CONSUMED during the End-of-Turn animation (Bob Blart's Consume) — hidden from the row on the
  // eater's beat so they visibly leave in real time, instead of snapping out only at commit (owner report
  // 2026-08-14). Cleared when the animation completes; the committed state has already removed them by then.
  const [eotConsumedUids, setEotConsumedUids] = useSwapState<ReadonlySet<string>>(new Set(), swapped);
  // SHOP MADNESS at End of Turn (R-SHOPMADNESS-REALTIME-01): the refills delivered so far (each shown in the slot of
  // the minion it replaced), and the eaten offers whose refill is still on its way (their slot is held open).
  const [eotRefills, setEotRefills] = useSwapState<readonly ProjectedShopRefill[]>(EMPTY_REFILLS, swapped);
  const [eotRefillPending, setEotRefillPending] = useSwapState<ReadonlySet<string>>(EMPTY_UIDS, swapped);
  // An End-of-Turn REFRESH of the Shop (Gorr x Ancient of Time): the row and spell it left, shown in place of the run's from its
  // beat to the commit, and whether the beats have frozen the Shop (null: as the run has it). R-SHOP-EOT-REFRESH-01.
  const [eotShopRow, setEotShopRow] = useSwapState<{ offers: ShopCard[]; spell: RunState['spell'] } | null>(null, swapped);
  const [eotShopFrozen, setEotShopFrozen] = useSwapState<boolean | null>(null, swapped);
  const shopRow = eotShopRow ? eotShopRow.offers : run.shop;
  const shopSpell = eotShopRow ? eotShopRow.spell : run.spell;
  const shopFrozen = eotShopFrozen ?? !!run.frozen;
  // ...and the offers being eaten right now: their slot stays open until the meal has left it, as it does mid-Shop.
  const [eotEating, setEotEating] = useSwapState<ReadonlySet<string>>(EMPTY_UIDS, swapped);
  const eotHeld = useMemo(() => new Set([...eotRefillPending, ...[...eotEating].filter((u) => !eotRefills.some((r) => r.replaces === u))]), [eotRefillPending, eotEating, eotRefills]);
  // A consumed SHOP minion's slot is HELD OPEN (an invisible placeholder) until its ghost has been pulled into
  // the eater, so the survivors reflow AFTER the card leaves rather than the instant the consume commits (owner
  // ask 2026-08-17). `heldConsume` is the eaten uids + their pre-removal slot index; `heldConsumeSeq` gates the
  // derive-during-render that seeds it from `run.shopEaten`. Declared here (not by the shop row below) because
  // `displayShop` reads it. The paired `shopRectsRef` snapshot (whose `cur` still holds the pre-removal layout
  // while the slot is held) supplies the index + the ghost's launch rect.
  // `hides`: the Shop Madness refill that took this slot in the same commit (R-SHOPMADNESS-REALTIME-01). The slot shows
  // the held placeholder in its place until the ghost has left, THEN the newcomer, instead of both side by side.
  const [heldConsume, setHeldConsume] = useSwapState<{ uid: string; index: number; hides?: string }[]>([], swapped);
  const [heldConsumeSeq, setHeldConsumeSeq] = useSwapState(run.shopEatenSeq, swapped);
  // Double-buffered snapshot of each shop card's centre + size, keyed by uid. A consumed shop minion is spliced
  // from `run.shop` (and the DOM) in the SAME commit that fires its eat cue, so by the time `playFodderEat` runs
  // the card is gone and its slot can't be measured — which is why the ghost used to spawn at the row centre.
  // Layout effects run BEFORE passive effects, so on the consume commit this swaps `cur`→`prev` (capturing the
  // pre-removal layout) BEFORE the seq-watcher (a passive effect) reads it to find the eaten card's real slot.
  // While the slot is HELD (flipKey unchanged), this effect does not run, so `cur` still holds the pre-removal
  // layout — the launch read below falls back to `cur` for exactly that case.
  const shopRectsRef = useSwapRef<{ prev: Map<string, { cx: number; cy: number; w: number; h: number }>; cur: Map<string, { cx: number; cy: number; w: number; h: number }> }>({ prev: new Map(), cur: new Map() }, swapped);
  // During the same animation, the PROJECTED cadence tick per uid (eotTick + 1) so a cadence counter
  // (Money Maker / Frontdrake) visibly ticks up on its beat — the reducer only commits eotTick in faceOmen
  // (after the beats), so without this the counter would jump a turn late. Null outside the animation.
  const [eotAnimTick, setEotAnimTick] = useSwapState<Record<string, number> | null>(null, swapped);
  // Bane's Fodder haze (keyed off run.karwindFlashSeq, the Shout-watcher flash channel) — a one-shot haze.
  const [karwindFlameUids, setKarwindFlameUids] = useSwapState<Set<string>>(new Set(), swapped);
  // The haze's clear timer, held in a ref so a dispatch can't cancel it — see the flash effect.
  const karwindTimerRef = useRef<number | undefined>(undefined);
  const prevKarwindSeq = useSwapRef(run.karwindFlashSeq, swapped);
  // A purple wash over the whole shop when Ritualist's End-of-Turn buffs the Fodder there.
  // Mechs being electrified as Combinator magnetizes Cling Drones onto them (End of Turn).
  const [electrifyUids, setElectrifyUids] = useSwapState<Set<string>>(new Set(), swapped);
  // A SCREEN SWAP (R-DUOS-VIEW-NOREMOUNT-01) drops what the old screen had in flight outside React: its pending flourish
  // timers, a watch screen's held End of Turn (settled now, which drops its lock, instead of 12 s later onto the other
  // screen), and the per-uid stat holds and
  // hand-buff sparkles (both runs mint uids from the same counter, so a survivor would hold SOMEONE ELSE's number, the
  // store's `dropBoardFx` rule). A layout cleanup: it runs in the swap's commit, before the new cards' own layout effects.
  useLayoutEffect(() => () => {
    for (const t of bcTimersRef.current.values()) window.clearTimeout(t);
    bcTimersRef.current.clear();
    window.clearTimeout(karwindTimerRef.current);
    karwindTimerRef.current = undefined;
    const held = eotHeldRef.current;
    if (held) { eotHeldRef.current = null; window.clearTimeout(held.timer); held.settle(); }
    releaseAllStats();
    clearAllHandBuffs();
    clearSpellEdges();
    pixiFx.clearParticles(); // the old screen's dust, sparks and tendrils never play over the new one
  }, [screenId]);

  // --- In-place combat. Instead of swapping to a separate arena screen, the fight
  // plays out on this same board: the shop "closes" (the tavern offers, controls,
  // timer, rope and hand animate away), then the enemy team "arrives" where the
  // tavern was — the warband, hero frame, HUD (ASCENT/wave/tribes/mute) never move.
  // `combatStage` sequences the intro (close → fight); the replay engine runs once
  // the enemies have arrived. After the fight, the warband plays a reset animation. ---
  const inCombat = run.phase === 'combat';
  // ── QUEST (minion keyword): the Shop's Quest-complete and evolve (owner ask 2026-11-29; `questFx.ts`) ──────────
  // The sim stamps `minionQuestFx` (seq-gated) the moment a Quest pays in the Shop, with the board already changed:
  // an evolved card is its new form in the same commit. So the swap is HELD here: `questEvolveHold` maps each
  // evolving uid to the card it was, `displayBoard` renders that until the evolve's swap beat, and the release is
  // what shows the new form. All three are derived during render (never set from an effect), so the frame the commit
  // paints already shows the old card; the effect below only plays the sequence and releases.
  //   questLive      every stamp still presenting (above), each with the uids whose card has already swapped
  const questEvolveHold = useMemo<ReadonlyMap<string, string>>(() => {
    if (inCombat || questLive.length === 0) return EMPTY_TRANSFORMS;
    let out: Map<string, string> | null = null;
    for (const st of questLive) {
      for (const q of st.list) {
        if (q.reward !== 'evolve' || st.swapped.has(q.uid)) continue;
        const from = questEvolveSource(q.cardId, q.from);
        if (from) (out ??= new Map()).set(q.uid, from);
      }
    }
    return out ?? EMPTY_TRANSFORMS;
  }, [inCombat, questLive]);
  // ...and the keywords each of those evolves ADDED stay off the card until it lands (owner 2026-11-30: "dont grant it the
  // ward etc until the new minion plops down"), a stage after the face: `questLand` lets them on.
  const questEvolveKw = useMemo(() => (inCombat ? NO_EVOLVE_KW : heldEvolveKeywords(questLive)), [inCombat, questLive]);
  // END-TURN SOFT LOCK (owner ask 2026-07-27). For the first few seconds of a recruit round the End Turn
  // button is inert, so the second half of a double-click that ended the LAST round can't immediately end the
  // new one. Keyed on the wave so it re-arms every round, and only while the shop is up — in combat the button
  // is the "end combat" control and gating it would strand the player.
  const [roundSettled, setRoundSettled] = useState(false); // NOT reset on a teammate swap: only its wave effect re-arms it
  useEffect(() => {
    if (inCombat) { setRoundSettled(true); return; }
    setRoundSettled(false);
    const t = window.setTimeout(() => setRoundSettled(true), END_TURN_LOCK_MS);
    return () => window.clearTimeout(t);
  }, [run.wave, inCombat]);
  const [combatStage, setCombatStage] = useState<'closing' | 'fighting'>('closing'); // effect-driven (a swap is shop-only)
  const fighting = inCombat && combatStage === 'fighting';
  // BOARD WIPE — a TWO-STAGE full-scene CURTAIN (owner ask 2026-08-28). The first version clipped only the
  // background layer, so everything the phase flip animates (the lobby rail sliding away, the opponent
  // portrait dropping in, the shop closing) played in plain view WHILE the wipe swept — the owner asked for
  // the wipe to swallow those instead. So the curtain (`.wipecurtain`, the boot splash's dark-blue gradient,
  // z ABOVE the whole in-app scene, below the Pixi FX canvas) BLOOMS RADIALLY out of the End Turn gem over
  // EVERYTHING (owner ask 2026-08-29 — the gem as a portal), holds a beat at full blue while the scene
  // settles underneath (and the combat backdrop snaps in, no clip animation of its own any more), then a
  // LINEAR sweep carries the reveal (entry R→L, exit L→R — the hybrid, owner ask 2026-08-29). Leaving
  // combat runs the same choreography (bloom from the End Combat gem → swap back → linear reveal). Sweeps
  // advance on the curtain's clip-path transitionend (+ a backstop timer); holds advance on their own timer.
  // A run RESUMED mid-combat initialises straight to 'combat' (curtain parked, combat backdrop shown).
  // THE OLD BLUE CURTAIN IS GONE (owner 2026-10-23: "if there is anything left over that is playing during these transitions
  // from the old curtain effect, i want them gone"): its gem charge-up sparkles, the wind-up beat they needed, the gem
  // measurement that aimed its bloom, and its hidden glow ring and bar. The states `chargeIn` / `primeOut` remain as a
  // zero-length step (chargeMs 0) so the machine and its tests are unchanged.
  // SKINS: "Show opponent skins" (the NOW FACING portrait honours it; your own portrait never does).
  const showOppSkins = useShowOpponentCosmetics();
  // The portrait-frames tuner's opponent ring for the NOW FACING face (null = today's gold CSS border).
  const foeFrame = usePortraitFrame('opp');
  const [wipe, setWipe] = useSwapState<WipeState>(() => (run.phase === 'combat' ? 'combat' : 'idle'), swapped);
  /* DRAKKO'S SECOND BEAT IN THE SHOP (R-DRAKKO-BEAT-01, `choreo/drakkoBeatShop.ts`): each Shout he makes go off again plays on its
     own, so what it gave is held back (with the Start of Turn holds) until his ring has closed. Derived during render on the seq, so
     no frame paints a number or a card early. Rapid input holds nothing: everything lands at once. */
  const [drakkoSeqSeen, setDrakkoSeqSeen] = useSwapState(run.shoutAgainFxSeq ?? 0, swapped); // inits to current: a resumed save replays nothing
  const [drakkoAct, setDrakkoAct] = useSwapState<{ run: RunState; plan: ShopBeatPlan } | null>(null, swapped);
  // A repeat that opens a Discover beats when ITS offer comes up, after the pick before it.
  const offersLeft = run.discover ? run.discoverQueue?.length ?? 0 : -1;
  const [drakkoOffers, setDrakkoOffers] = useSwapState<{ left: number; repeats: readonly ShoutRepeat[]; beat: ShoutRepeat | null }>(() => ({ left: offersLeft, repeats: [], beat: null }), swapped);
  // One action can hold repeats of both (a Shout that sets off an Echo, an Echo that sets off a Shout): they play side by side, each with its
  // own gains, and a Shout one of Sylus's repeats sets off leaves with that repeat. Sylus's are planned first, so Drakko's can read that.
  const shoutsSot = new Set((run.sotBeatFx ?? []).flatMap((b) => b.shoutAgain ?? []));
  const shoutsNow = !swapped && (run.shoutAgainFxSeq ?? 0) !== drakkoSeqSeen && run.phase === 'recruit' && wipe === 'idle' && !shopInputRapid() ? (run.shoutAgainFx ?? []).filter((r) => !shoutsSot.has(r)) : [];
  const beatsNow = shoutsNow.filter((r) => r.discovers === 0);
  let echoNow: ShopEchoPlan | null = null, echoLead = 0;
  /* SYLUS'S ECHO AGAIN IN THE SHOP (R-SYLUS-ECHO-AGAIN-01, `choreo/echoAgainShop.ts`): each repeat he added to an Echo this action
     plays on its own, so what it gave is held back (with the Start of Turn holds) until his smoke has closed. Derived during render
     on the seq, so no frame paints a number or a card early. Rapid input holds nothing: everything lands at once. */
  const [echoSeqSeen, setEchoSeqSeen] = useSwapState(run.echoAgainFxSeq ?? 0, swapped); // inits to current: a resumed save replays nothing
  const [echoAct, setEchoAct] = useSwapState<{ run: RunState; plan: ShopEchoPlan; takers: readonly string[] } | null>(null, swapped);
  if (!swapped && (run.echoAgainFxSeq ?? 0) !== echoSeqSeen) {
    setEchoSeqSeen(run.echoAgainFxSeq ?? 0);
    const sotOwned = new Set((run.sotBeatFx ?? []).flatMap((b) => b.echoAgain ?? []));
    const repeats = run.phase === 'recruit' && wipe === 'idle' && !shopInputRapid() ? (run.echoAgainFx ?? []).filter((r) => !sotOwned.has(r)) : [];
    if (repeats.length > 0) {
      const dead = getShopDeathFxConfig().deathEnabled ? planShopDestroys(run.shopDeathFx ?? []).length : 0;
      const board = new Set(run.board.map((c) => c.uid)), hand = new Set(run.hand.map((c) => c.uid)), ruby = new Set((run.rubyLandedFx ?? []).map((l) => l.uid));
      const fromHand = (run.handCopiedThisTurn?.length ?? 0) > (committedRunRef.current.handCopiedThisTurn?.length ?? 0); // a hand summon flies in on its own (R-HANDSUMMON-FX-01)
      echoLead = shopDestroyBeatMs(dead, { reduced: prefersReducedMotion() });
      const plan = echoNow = planShopEchoes({
        repeats, buffs: run.recruitBuffFx, links: run.shoutLinkFx ?? [], leadMs: echoLead,
        zoneOf: (uid) => (board.has(uid) ? (fromHand ? null : 'board') : hand.has(uid) ? 'hand' : null),
        landsAfter: (b) => shopLandDelay(run, b), carried: isHornFx, ownedElsewhere: (uid) => ruby.has(uid), taken: ownedByBeats(beatsNow, run.recruitBuffFx),
        readMs: Math.max(isGrim(repeats[0]!.cardId) ? SKULL_AGAIN_MS : 0, wraithReadMs(run.recruitBuffFx.slice(0, repeats[0]!.fxStart), echoLead, (e) => boardPlaces(run, e))),
        selfLandsAfter: (uid) => (run.recruitBuffFx.some((e) => e.sourceUid === uid && e.overflow?.own && isWraithGift(e)) ? wraithLandMs(0) : undefined),
        ownShareAfter: (uid) => (board.has(uid) && run.shopDeathFx?.some((d) => d.kind === 'echo' && d.uid === uid && isGrim(d.cardId)) ? SKULL.hit : undefined),
      });
      setSotHolds((prev) => holdShopEchoes(prev, plan));
      setEchoAct({ run, plan, takers: shopSlotTakers(committedRunRef.current.board, run.board, plan).filter((u) => !beatsNow.some((r) => r.arrivals.includes(u))) });
    } else if (echoAct) setEchoAct(null);
  }
  if (!swapped && (run.shoutAgainFxSeq ?? 0) !== drakkoSeqSeen) {
    setDrakkoSeqSeen(run.shoutAgainFxSeq ?? 0);
    setDrakkoOffers({ left: offersLeft, repeats: shoutsNow.flatMap((r) => Array.from({ length: r.discovers }, () => r)), beat: null });
    if (beatsNow.length > 0) {
      const board = new Set(run.board.map((c) => c.uid)), hand = new Set(run.hand.map((c) => c.uid)), ruby = new Set((run.rubyLandedFx ?? []).map((l) => l.uid));
      const fromHand = (run.handCopiedThisTurn?.length ?? 0) > (committedRunRef.current.handCopiedThisTurn?.length ?? 0); // a hand summon flies in on its own (R-HANDSUMMON-FX-01)
      const plan = planShopBeats({
        repeats: beatsNow, buffs: run.recruitBuffFx, links: run.shoutLinkFx ?? [],
        zoneOf: (uid) => (board.has(uid) ? (fromHand ? null : 'board') : hand.has(uid) ? 'hand' : null),
        landsAfter: (b) => shopLandDelay(run, b), carried: isHornFx, ownedElsewhere: (uid) => ruby.has(uid),
        linkFrom: echoNow ? (l) => (echoNow!.linkAt.get(l) ?? 0) - echoLead : undefined,
      });
      setSotHolds((prev) => holdShopBeats(prev, plan.cues));
      setDrakkoAct({ run, plan });
    } else if (drakkoAct) setDrakkoAct(null);
  } else if (!swapped && offersLeft !== drakkoOffers.left) {
    const beat = offersLeft >= 0 && !shopInputRapid() ? offerBeat(drakkoOffers.repeats, drakkoOffers.left, offersLeft) : null;
    setDrakkoOffers({ left: offersLeft, repeats: beat ? drakkoOffers.repeats : [], beat });
  }
  /** This action's repeats, only for the run they were planned on. */
  const drakkoPlan = drakkoAct?.run === run ? drakkoAct.plan : null;
  /** This action's repeats, only for the run they were planned on. */
  const echoPlan = echoAct?.run === run ? echoAct.plan : null;
  /** THE HITS YOUR MINIONS TOOK IN THIS SHOP ACTION (R-FX-SHOP-STRIKE-01, `shopStrike/strikePlan.ts`): when each volley leaves and lands, and
   *  when a minion it killed dies. One that belongs to a repeat lands with that repeat. */
  const strikePlan = useMemo(() => {
    if (inCombat || wipe !== 'idle' || !run.recruitBuffFx.some(isShopStrike)) return null;
    const sot = run.sotBeatFx?.length ? new Set(run.sotBeatFx.flatMap((b) => b.buffFx ?? [])) : null;
    const beats = drakkoPlan ? new Map(drakkoPlan.cues.flatMap((c) => (c.kind === 'buffs' ? c.buffs.map((b) => [b, c.at] as const) : []))) : null;
    return planRunStrikes(run, { travelOf: strikeTravelMs, leadMs: fallLeadMs(), rapid: shopInputRapid(), notBefore: (e) => echoPlan?.buffAt.get(e) ?? beats?.get(e), skip: (e) => !!sot?.has(e) });
  }, [run.recruitFxSeq, run.shopFxSeq]);
  // Park a triple that landed under the return wipe (R-SOT-GILD-01). Sources resolve NOW, against the snapshot of the
  // pre-combat layout (`gildSnapRef`), which the next recruit commit overwrites.
  if (!swapped && (run.triplesMade ?? 0) !== gildTriplesSeen) { // a swap is not a triple (the reset above took the new count)
    setGildTriplesSeen(run.triplesMade ?? 0);
    if ((run.triplesMade ?? 0) > gildTriplesSeen && gildMustWait(run.phase, wipe)) {
      const prevHand = prevHandUidsRef.current!, prevBoard = prevBoardUidsRef.current!;
      const onScreen = [...run.hand, ...run.board];
      const golds = freshGilds({ onScreen, before: (uid) => prevHand.has(uid) || prevBoard.has(uid), made: (run.triplesMade ?? 0) - gildTriplesSeen, prev: gildSnapRef.current });
      // The copies' own rows are long gone by the time it plays, so only where they stood is kept: they are lights from the start.
      if (golds.length) setGildHold(gildSets({ golds, prev: gildSnapRef.current, onScreen, need: (id) => gildNeedOf(run, id), copies: [], unseen: { x: window.innerWidth / 2, y: window.innerHeight * 0.58 } })
        .map((g) => ({ uid: g.uid, sources: g.sources.map(({ x, y }) => ({ x, y })) })));
    }
  }
  // Every duration, the easing, the shape and the edge come from the Screen wipe tuner (screenWipeConfig.ts;
  // production plays its baked defaults). Read per render: the machine only moves between wipes, so a slider
  // change shows on the next one. The CSS vars below are set FROM the same numbers, and the sweep backstop
  // derives from them (+400ms), so retuning can never strand the state machine mid-sweep.
  const wipeCfg = getScreenWipeConfig();
  useEquipmentBackFx(equipmentUsesLeft(run), !!selectedEquipmentDef(run), sotBeatsMayPlay(run.phase, wipe), screenId);
  const wipeIsSweeping = wipeSweeping(wipe);
  const wipeOnScreen = wipeUp(wipe);
  // `body.wipe-up` while the curtain is up (owner 2026-09-24: "sometimes background elements come through the
  // wipe or it flickers"): hides the hover layers that sit above the curtain's z (card references, cast
  // previews, game tooltips) and holds the lobby's damage float until the reveal is done (lobbyDamageFx.ts).
  useLayoutEffect(() => {
    document.body.classList.toggle('wipe-up', wipeOnScreen);
  }, [wipeOnScreen]);
  useEffect(() => () => document.body.classList.remove('wipe-up'), []);
  // The vista's CSS art, fetched on mount and kept referenced (the network is never the wait). This does NOT keep it
  // ready to draw: the compositor decodes for itself, and drops it again (R-PRESENT-36). On desktop the five big layers
  // are HELD CANVASES instead (`VISTA_HELD`, heldArt.ts): painted once, never decoded again. On a phone THE WARM-UP
  // below readies its one flattened picture.
  const vistaArtRef = useRef<HTMLImageElement[]>([]);
  // The live state, for the vista's animation handlers: only a real trip moves the machine (`vistaDrivesMachine`).
  const wipeNowRef = useRef(wipe);
  wipeNowRef.current = wipe;
  useEffect(() => {
    // Crash-log steps for the falling gate and the trip back (phones; R-TOUCH-CRASH-REPORT-02). A tick: four a round,
    // mid-animation, so no style or rect read (R-PHONE-DIAG-COST-01).
    if (wipe === 'coverIn' || wipe === 'combat' || wipe === 'coverOut' || wipe === 'revealOut') crumbTick(`gate ${wipe}`);
  }, [wipe]);
  // THE TRANSITIONS' ART AND SOUNDS, warmed once on mount so the first trip never waits on a load.
  useEffect(() => {
    releaseMenuArt(); // a phone lets the title and menu pictures go for the run
    // The falling gate's own art and sounds (2026-10-21), so the first End Turn never drops a bare colour.
    new Image().src = publicArt('transition-gate.webp');
    new Image().src = publicArt('transition-poster.webp');
    // …and the return trip's vista: the door's two small pictures, fetched and decoded up front and kept referenced.
    // (Its five big layers are held canvases, painted by their own refs: `VISTA_HELD`.)
    const art = ['doorfill', 'doorglow'].map((n) => `vista-${n}.webp`);
    vistaArtRef.current = art.map((f) => {
      const img = new Image();
      img.src = publicArt(f);
      const decoded = typeof img.decode === 'function' ? img.decode() : Promise.resolve();
      decoded.catch(() => { /* a background still loads on its own */ });
      return img;
    });
    sfx.warmGate(false); // a match under way: not the entry-only cues
    sfx.warmWipeGate();
    // Plain Cinzel (the poster's inked lettering, 700, and the return trip's sky title, 900): fetched now so neither swaps fonts on screen.
    void document.fonts?.load('700 1em Cinzel').catch(() => { /* the fallback serif is fine */ });
    void document.fonts?.load('900 1em Cinzel').catch(() => { /* the fallback serif is fine */ });
    if (!PHONE_GPU) gateFx.warm(); // the landing dust (see the falling gate's sounds below)
  }, []);
  // THE FALLING GATE's sounds: its OWN recordings since 2026-10-22 (owner: "i have new impact sounds i want to use so
  // they are different from the gate sounds"; sfx.wipeGate): the door whoosh as it starts to fall, the layered thuds
  // and the poster's flap as it lands (the hold begins the moment it touches down), and the crank, gears and metal
  // groan as it is winched back up.
  // THE PORTAL (owner 2026-10-23): just before the return trip dives through the shop's door, the doorway charges and
  // bursts with sparks and energy (gateFx.portal, on the ranked gate's particle layer, lifted over the curtain while it is
  // up). Timed off the hold so the burst lands right as the dive starts. Desktop only, like the gate's dust.
  // Its SOUNDS (owner 2026-10-23, bank clips; sfx.vistaTrip): a whoosh and a shimmer as it fades in, the energy burst and a
  // rising whoosh with the portal, a glittering trail through the door. Its OWN effect: it once sat nested inside the gate's sound effect below, an invalid hook call that
  // crashed the shop screen (owner report 2026-10-23).
  // THE TITLE'S WOOSH (owner 2026-10-23: "add a subtle woosh sound to the return to shop text springing out", then
  // "start the woosh sound for the title text .3 seconds earlier", then "delay the woosh by .1 seconds and it should be
  // perfect"): as the hold begins, 0.2 s ahead of the title's entrance (0.2 s into the hold, `vistatitlepop`). Timed off the trip's start (the land settles at
  // VISTA_ARRIVAL_MS) and held in a ref, so the step into the hold does not cancel it; only leaving the trip does.
  const titleWooshRef = useRef(0);
  useEffect(() => {
    if (wipe === 'coverOut') {
      window.clearTimeout(titleWooshRef.current);
      titleWooshRef.current = window.setTimeout(() => sfx.vistaTrip('title'), VISTA_ARRIVAL_MS - 300); // moved 0.3 s earlier with the letters ("pop up .3 seconds earlier"), keeping its lead on them
    } else if (wipe === 'idle' || wipe === 'chargeIn' || wipe === 'combat') window.clearTimeout(titleWooshRef.current);
  }, [wipe]);
  useEffect(() => () => window.clearTimeout(titleWooshRef.current), [screenId]);
  // THROUGH THE DOOR (owner 2026-10-23: "at the moment that we pass through the glowing door completely, have those same
  // fluttery sparks bloom out from all four sides of the player screen"): once the dive has the doorway filling the
  // screen (82% of it, just before the vista fades off the shop), the portal's sparks bloom in off every edge.
  useEffect(() => {
    if (wipe !== 'revealOut' || PHONE_GPU) return undefined;
    const t = window.setTimeout(() => gateFx.edgeBloom(), getScreenWipeConfig().revealMs * 0.82);
    return () => window.clearTimeout(t);
  }, [wipe]);
  // A PHONE HAS NO PARTICLE LAYER HERE (R-MOBILE-GAME-MEMORY-01): for one release it built and destroyed a whole WebGL
  // context for the gate's dust and the portal's sparks, twice a round, at the moment the round's memory peaks.
  useEffect(() => {
    if (wipe === 'coverOut') sfx.vistaTrip('arrive');
    else if (wipe === 'revealOut') sfx.vistaTrip('dive');
    if (wipe !== 'coveredOut') return undefined;
    const charge = 160;
    const t = window.setTimeout(() => {
      sfx.vistaTrip('portal');
      if (!PHONE_GPU) gateFx.portal(vistaGemOnScreen(), charge);
      else fxNote('gate:portal', 'phone-gate');
    // 0.3 s earlier than it first fired (owner 2026-10-23: "have the gem flash ... .3 seconds earlier, so it has a bit more time to flair").
    }, Math.max(0, getScreenWipeConfig().holdOutMs - charge - 420));
    return () => window.clearTimeout(t);
  }, [wipe]);
  useEffect(() => {
    // The combat board is asked for again as the gate starts to fall (decodeAhead.ts): the swap is ~0.35 s away.
    if (wipe === 'chargeIn' || wipe === 'coverIn') warmEndTurnArt();
  }, [wipe]);
  useEffect(() => {
    // The gate's sounds and dust belong to the ENTRY pass only: the return trip is the vista (owner 2026-10-23).
    if (wipe === 'coverIn') sfx.wipeGate('drop');
    else if (wipe === 'coveredIn') {
      sfx.wipeGate('impact');
      // …and the dust it knocks up from the floor (owner 2026-10-21: "create the dust from the bottom"), on the ranked
      // gate's particle layer (lifted over the curtain while it is up). Desktop only (R-MOBILE-GAME-MEMORY-01).
      if (PHONE_GPU) fxNote('gate:land', 'phone-gate'); // the FX ledger: skipped on purpose
      else gateFx.land({ left: 0, right: window.innerWidth, bottom: window.innerHeight });
    }
    else if (wipe === 'revealIn') sfx.wipeGate('crank');
  }, [wipe]);
  const wipeVars = wipeCssVars(wipeCfg, null) as CSSProperties;
  const wipeTimeoutRef = useRef<number | undefined>(undefined);
  const advanceWipe = useCallback((): void => {
    setWipe(afterSweep);
  }, []);
  // Hold timers (the beat at full blue) + the sweep backstop live in one effect keyed on the state.
  useEffect(() => {
    if (wipe === 'coveredIn' || wipe === 'coveredOut') {
      const t = window.setTimeout(() => setWipe(afterBeat(wipe)), wipe === 'coveredIn' ? getScreenWipeConfig().holdInMs : getScreenWipeConfig().holdOutMs);
      return () => window.clearTimeout(t);
    }
    // The tell beats: the zero-circle park is committed by this render; the charge FX plays on the gem,
    // then the bloom launches (a timer, not rAF, so a background tab can't stall the machine).
    if (wipe === 'chargeIn' || wipe === 'primeOut') {
      const t = window.setTimeout(() => setWipe(afterBeat(wipe)), getScreenWipeConfig().chargeMs);
      return () => window.clearTimeout(t);
    }
    if (!wipeIsSweeping) return undefined;
    const c = getScreenWipeConfig();
    // (The return trip's arrival runs its own length, VISTA_ARRIVAL_MS: the flash, the pull back and the rise.)
    wipeTimeoutRef.current = window.setTimeout(advanceWipe, (wipe === 'coverOut' ? VISTA_ARRIVAL_MS : wipe === 'coverIn' ? c.coverMs : c.revealMs) + 400);
    return () => window.clearTimeout(wipeTimeoutRef.current);
  }, [wipe, wipeIsSweeping, advanceWipe]);
  useEffect(() => {
    // A DECISIVE combat exits to the END SCREEN (gameover/victory), not the shop — no curtain, no
    // "returning to shop" announcement (owner ask 2026-08-28). Snap the machine home; the end screen
    // covers the scene itself.
    if (!inCombat && run.phase !== 'recruit') { setWipe('idle'); return; }
    if (inCombat) setWipe((w) => (w === 'idle' || w === 'primeOut' || w === 'coverOut' || w === 'coveredOut' || w === 'revealOut' ? 'chargeIn' : w));
    else setWipe((w) => (w === 'combat' || w === 'chargeIn' || w === 'coverIn' || w === 'coveredIn' || w === 'revealIn' ? 'primeOut' : w));
    // (The wipe once fired a Pixi streak def here — retired 2026-08-28 when the curtain moved ABOVE the FX
    // canvas so it sweeps over scene FX like the End-Turn gem smoke; a def on that canvas would play
    // invisibly behind the blue. The CSS `.wipefront` glow carries the front's look. The `board-wipe` def
    // stays committed in the workbench for a future dedicated above-curtain layer.)
  }, [inCombat]);
  // What each element wears per state lives in wipeMachine.ts (curtainClassFor / vistaClassFor),
  // so the tuner's preview and the tests read the same rules. The backdrop flips only across a hold.
  const curtainClass = curtainClassFor(wipe);
  const combatBgShown = combatBackdropShown(wipe);
  const shopHeld = shopHeldForCover(inCombat, wipe); // the turn has committed, the Shop is still in view (R-SHOP-HOLDS-COVER-01)
  // COMBAT UNITS render on the staged window too (owner ask 2026-08-29): the warband's recruit-cards→Unit
  // swap and the enemy row's arrival both happen while the curtain fully hides the board, so the entry
  // reveal exposes BOTH armies already standing (they hold ~300ms before the first attack — see the
  // combatStage settle), and the shop cards stay untouched in view while the entry cover sweeps.
  const combatUnitsShown = inCombat && combatBgShown;
  // Publish the staged window so components OUTSIDE this file (the foe portrait, a portal) can key their
  // combat entrance/exit on "the curtain is hiding me" instead of the raw phase — see store.combatStaged.
  // The same window drives the `.app.staged` class (the lobby rail's slide-away) below.
  const setCombatStaged = useGame((s) => s.setCombatStaged);
  useEffect(() => { setCombatStaged(combatBgShown); }, [combatBgShown, setCombatStaged]);
  const setWipeIdle = useGame((s) => s.setWipeIdle);
  useEffect(() => { setWipeIdle(wipe === 'idle'); }, [wipe, setWipeIdle]);
  // SHOP OVERLAYS WAIT FOR THE CURTAIN (owner ask 2026-08-28) — the Runeforge / quest / power / Discover /
  // Choose One / scout offers exist in run state the instant combat resolves, but their overlays must not
  // open over the exit curtain: hold their RENDER (state is untouched — the shop timer's pause already keys
  // on the offers' existence, so nothing ticks while held) until the reveal sweep finishes, the same way
  // the start-of-combat beat waits for the entry reveal.
  // …and for the turn's Start of Turn beats (owner 2026-09-27, R-SOT-TIMER-01): an offer a Start-of-Turn source raised
  // (Rune of Fresh Pages' Discover, a quest turn's offer) opens once the beats have played, not over them.
  // …and for the game start (owner 2026-10-31: "have disco dan's discover come up AFTER the start game text"): a turn-1
  // hero Discover, hero-quest offer or any other opening offer waits for the lobby reveal AND the Good Luck words (the
  // reveal keeps that store active while it plays). The same signal holds the shop clock (`introPlaying` below).
  const introHold = useGoodLuckIntroActive();
  // …and for the on-play moment of the minion whose play opened them (R-PLAY-FREE-FALL-01).
  const fallHold = useFallHold(!!run.discover || !!run.chooseOne);
  // …and for the board to rebuild after a rune is taken (R-RUNEFORGE-BREAK-01): what the rune opens comes up over the minions.
  const forgeBusy = useForgeBusy();
  const overlaysHeld = !inCombat && (wipe !== 'idle' || sotPlaying || introHold || fallHold || forgeBusy);
  // A DISCOVER WAITS FOR THE DEATH IT FOLLOWS (owner 2026-09-18: Cage Breaker's Shout destroys a minion and opens a
  // Discover in the SAME commit, and the overlay used to land on top of the body before it had even begun to die).
  // Presentation only — the reducer's order is untouched (`run.discover` is set at once; the pending death settles on
  // the landing timer as always). The overlay's RENDER, its burst and its cue are held: armed the moment a Discover
  // is open with a death pending (the body is still on the board), released one dissolve after the death commits
  // (+ the reborn re-form when the body Rises). Shared by construction: ANY effect that stamps `pendingDeath` and
  // opens a Discover in one action goes through this hold. `discoverHeld` is what the overlay reads.
  const [postDeathHold, setPostDeathHold] = useSwapState(false, swapped);
  const discoverOpen = !!run.discover;
  // …and for the QUEST that opened it (a Quest's Discover reward): the completion plays on the minion first.
  const discoverDeathHold = discoverOpen && (!!run.pendingDeath || postDeathHold || questFxBusy);
  const discoverHeld = overlaysHeld || discoverDeathHold;
  const deathHoldPendingUid = run.pendingDeath?.uid;
  const shopDeathFxRef = useRef(run.shopDeathFx);
  shopDeathFxRef.current = run.shopDeathFx;
  useEffect(() => {
    if (!discoverOpen) { setPostDeathHold(false); return; }
    if (deathHoldPendingUid) { setPostDeathHold(true); return; } // arm while the body still stands
    if (!postDeathHold) return;
    // The death has committed: let the dissolve (and a Rise's re-form) play out, then open.
    const cfg = getShopDeathFxConfig();
    const rose = (shopDeathFxRef.current ?? []).filter((f) => f.kind === 'rise');
    const ms = Math.max(0, cfg.deathDelayMs) + DEATH_DISSOLVE_MS + (rose.some((f) => f.rebirth) ? REBIRTH_REFORM_MS : rose.length > 0 ? RISE_REFORM_MS : 0);
    // Releasing the hold mounts the overlay, whose entrance plays the open cue (see `discoverEntrance/`).
    const t = window.setTimeout(() => setPostDeathHold(false), ms);
    return () => window.clearTimeout(t);
  }, [discoverOpen, deathHoldPendingUid, postDeathHold]);
  const onWipeEnd = useCallback((e: ReactTransitionEvent<HTMLDivElement>): void => {
    // The gate FALLS on a transform transition (2026-10-21). Only the gate's own transition counts, not a child's.
    if (e.propertyName !== 'transform' || e.target !== e.currentTarget) return;
    window.clearTimeout(wipeTimeoutRef.current);
    advanceWipe();
  }, [advanceWipe]);
  // …and is CRANKED back up by a keyframe animation (`wipecrank`), whose end finishes the reveal. (The landing bounce,
  // `wipeslam`, plays inside the hold, which its own timer ends.)
  // The return trip's vista: its fade IN ends the cover (opacity transition), its fade OUT ends the reveal (`vistafade`).
  const onVistaEnd = useCallback((e: ReactTransitionEvent<HTMLDivElement>): void => {
    if (e.propertyName !== 'opacity' || e.target !== e.currentTarget || !vistaDrivesMachine(wipeNowRef.current)) return;
    window.clearTimeout(wipeTimeoutRef.current);
    advanceWipe();
  }, [advanceWipe]);
  const onVistaAnimEnd = useCallback((e: ReactAnimationEvent<HTMLDivElement>): void => {
    // The cover ends when the last layer has risen into place (`vistarisefore`, the flowers); the reveal when the vista fades out.
    const ends = e.animationName === 'vistarisefore' || (e.animationName === 'vistafade' && e.target === e.currentTarget);
    if (!ends || !vistaDrivesMachine(wipeNowRef.current)) return; // (a warm-up's own animations, unseen, never count)
    window.clearTimeout(wipeTimeoutRef.current);
    advanceWipe();
  }, [advanceWipe]);
  const onWipeAnimEnd = useCallback((e: ReactAnimationEvent<HTMLDivElement>): void => {
    if (e.animationName !== 'wipecrank' || e.target !== e.currentTarget) return;
    window.clearTimeout(wipeTimeoutRef.current);
    advanceWipe();
  }, [advanceWipe]);
  // End-Combat crossfade: 'out' fades every combat unit + FX canvas away together, then the phase swaps and
  // 'in' fades the recruit board + survivors back together — one synchronized two-beat transition (see the CSS
  // `.app.combatout`/`.combatin`), so nothing snaps or staggers when you leave the arena.
  // RETIRED as End Combat's exit (owner ask 2026-08-29 — the curtain covers the leave; see `endCombat`).
  // Skip used to drive these classes too (a freeze + crossfade to the resolved board); it fast-forwards the
  // replay now (R-SKIP-TURBO-01). Kept as a const so the className derivation below reads unchanged.
  const combatOutro: null | 'out' | 'in' = null;
  const [showLog, setShowLog] = useSwapState(false, swapped); // the post-combat Combat Summary overlay
  // DEFERRED odds (perf audit 2026-08-01, owner call): faceOmen no longer runs the 200-sim probe on the End
  // Turn click — it stashes `lastCombat.oddsInput` and this effect runs the probe in idle time once the
  // combat is mounted. Keyed on the lastCombat OBJECT (a new fight is a new object), and it also covers a
  // resumed mid-combat run (oddsInput is serialized with the save). Legacy saves with baked odds short-cut.
  const [combatOdds, setCombatOdds] = useSwapState<CombatOdds | null>(null, swapped);
  // A SPECTATOR (owner 2026-10-16: "allow spectators to view the combat summary in combat so they can see the chance to
  // win/lose etc."; R-SPECTATE-LOCAL-01): the odds are the PLAYER's own, computed once on their client and carried on the
  // spectate channel (`spectateTap.tapOdds`), so the numbers are the same and the watch screen runs no probe at all (its
  // synthetic run has no seed to run it with, and it must never hitch the replay).
  const spectatorOn = useSpectate((s) => s.active);
  const watchedOdds = useSpectate((s) => (s.active ? s.odds?.[s.seat] ?? null : null));
  // The run's own loss cap (the Gauntlet has its own table), so the odds cap each sim as the real fight would.
  const oddsLossCap = runLossCap(run);
  useEffect(() => {
    const lc = run.lastCombat;
    setCombatOdds(lc?.odds ?? null); // legacy pre-deferral saves carry odds inline
    if (spectatorOn) return; // the stands show the player's own odds (above), never a probe of their own
    if (!lc?.oddsInput || lc.odds) return;
    // OFF THE MAIN THREAD (perf pass 2026-11-18, R-PERF-SIM-WORKER-01): the 200 sims run in the sim worker and only
    // the result comes back. Where there is no worker the same probe runs in idle slices, never in a frame the
    // browser had to force (simWorker/backgroundOdds.ts). Byte-identical either way (pinned in odds.test.ts and
    // simWorker/handler.test.ts).
    const wave = run.wave;
    return runBackgroundOdds({ input: lc.oddsInput, seed: run.seed, wave, cap: oddsLossCap }, (odds) => {
      setCombatOdds(odds);
      // REPLAY V2 (2026-09-19): the number the player is about to see is the number the replay prints.
      useGame.getState().stampReplayOdds(odds);
      tapOdds(wave, odds); // the stands' Summary shows these exact numbers (a no-op with nobody watching)
    });
  }, [run.lastCombat, run.seed, run.wave, oddsLossCap, spectatorOn]);
  // The sim worker is up before the first fight needs it (a no-op once it is running, or where there is none).
  useEffect(() => { prewarmSimWorker(); }, []);
  const shownOdds = spectatorOn ? (watchedOdds && watchedOdds.w === run.wave ? watchedOdds.o : null) : combatOdds;
  const [discoverMin, setDiscoverMin] = useSwapState(false, swapped); // B2: the Discover overlay is minimized (inspect the board)
  const [powerMin, setPowerMin] = useSwapState(false, swapped); // the hero-power Discover's Peek (same toggle, same contract)
  const [questMin, setQuestMin] = useSwapState(false, swapped); // the Quest overlay is minimized (inspect the shop rolled behind it)
  const [forgeMin, setForgeMin] = useSwapState(false, swapped);
  // The Ancient awakening's pick, minimized (owner ask 2026-11-18, R-ANCIENT-PEEK-01): Peek like the others.
  const [ancientMin, setAncientMin] = useSwapState(false, swapped);
  // THE AWAKENING LEADS THE RUNEFORGE (R-ANCIENT-ORDER-01): the forge waits behind an awakening the last fight filled.
  const forgeHeld = useAwakeningHoldsForge(run);

  /**
   * RUNE LOCK-IN CEREMONY (owner ask 2026-08-29) — the short flourish after a rune is bought.
   *
   * Held HERE rather than inside the forge overlay because the overlay is exactly what disappears: buying
   * clears `runeforgeOffer`, so anything owned by that subtree unmounts with it. This state outlives the
   * forge, which is what lets the ceremony play after the thing it is about is gone.
   */
  const [lockIn, setLockIn] = useSwapState<RuneLockInCard[] | null>(null, swapped);
  /** See the store field: set only by `replayPlayer`, never by live play. */
  const runeLockInCue = useGame((st) => st.runeLockInCue);
  /** Dev-only slow-motion for the demo — the real ceremony always plays at its authored speed. */
  const [lockInSlow, setLockInSlow] = useSwapState(1, swapped);
  // RELEASE A PARKED START-OF-TURN GILD (R-SOT-GILD-01) once the Shop is in front of the player: the golden returns to
  // its row, then (next layout pass, so it is laid out) the trails fly into it and the triple sound plays. `actionSfx`
  // stays silent for a `resolveCombat` triple, so this is its one sound. Leaving the Shop first drops it unplayed.
  const gildOfferCovering = shopOfferCovering({
    runeforge: !!run.runeforgeOffer, forgeMin, runeLockIn: !!lockIn || forgeBusy,
    discover: !!run.discover, discoverMin,
    quest: !!run.questOffer, questMin,
    power: !!run.powerOffer, powerMin,
    chooseOne: !!run.chooseOne, scouting: (run.scoutedNextOpponent?.length ?? 0) > 0, ancientOffer: (run.ancients?.offer?.length ?? 0) > 0, ancientMin,
  });
  const gildPlayRef = useSwapRef<readonly HeldGild[] | null>(null, swapped);
  useEffect(() => {
    if (!gildHold) return undefined;
    if (run.phase !== 'recruit') { setGildHold(null); return undefined; }
    if (!heldGildMayPlay({ phase: run.phase, wipe, sotPlaying, offerCovering: gildOfferCovering })) return undefined;
    const t = window.setTimeout(() => { gildPlayRef.current = gildHold; setGildHold(null); }, HELD_GILD_PAD_MS);
    return () => window.clearTimeout(t);
  }, [gildHold, run.phase, wipe, sotPlaying, gildOfferCovering]);
  useLayoutEffect(() => {
    const held = gildPlayRef.current;
    if (!held || gildHold) return;
    gildPlayRef.current = null;
    let n = 0;
    for (const g of held) {
      const el = document.querySelector<HTMLElement>(`.row .card[data-uid="${CSS.escape(g.uid)}"]`);
      if (!el) continue; // sold, or the Shop left, before it formed: nothing to show
      if (n === 0) sfx.triple();
      playGildTrail(g.sources, el, n++);
    }
  }, [gildHold]);
  /**
   * DEV handle so the ceremony can be replayed without reaching a rune wave — the same shape as
   * `window.__perfHud` / `window.__pixiFx`. Tuning a 1.4s sequence by playing to the Runeforge each time is
   * the kind of friction that means it never gets tuned.
   */
  const lockInDemoRef = useRef<((slow?: number) => void) | null>(null);
  /**
   * THE ARRIVAL HAND-OFF (owner ask 2026-08-31). A ceremony is about one rune, and the badge for that rune
   * already exists — the buy resolved before the ceremony even mounted. So the ceremony OWNS the badge for
   * its duration: `pending` holds the art back while the story is still being told, and `arrived` pops it in
   * as the board comes back, which is the beat the implosion plays on.
   *
   * `occurrence` is which copy of this rune id the new badge is — the LAST one, since a bought rune is
   * appended. Rune of Duplication makes that distinction real: it can put the same id in the tray twice, and
   * only the copy just bought should be holding anything back.
   *
   * Counted against the RACK, not `ownedRunes`: the hero-power forge's rune sits in the power slot and is left
   * out of the rack (R-RUNESLOT-01). When the rack holds no copy at all the occurrence is 0 with no badge to
   * match, so nothing is held back and `badgeCenterOf` lands the implosion on the power slot instead.
   */
  const cueRuneArrival = useCallback((cards: RuneLockInCard[] | null, phase: 'pending' | 'arrived'): void => {
    const chosen = cards?.find((c) => c.chosen);
    if (!chosen) return;
    const run = useGame.getState().run;
    const rack = rackRunes(run.ownedRunes ?? [], heroSlotRuneId(run));
    const occurrence = Math.max(0, rack.filter((r) => r === chosen.rune.id).length - 1);
    useGame.getState().setRuneArrival({ runeId: chosen.rune.id, occurrence, phase, runKey: `${run.seed}:${run.heroId}` });
  }, []);
  const startRuneLockIn = useCallback((el: HTMLElement | null, chosenIndex: number): void => {
    const run = useGame.getState().run;
    if (!el || !run.runeforgeOffer) return;
    // Measure EVERY card once, now — the row is about to stop existing. Shared with the REPLAY path
    // (`captureRuneLockIn`) so a replayed ceremony is measured exactly as a live one is; two copies of this
    // would drift, and the drift would show as the cards jumping on the ceremony's first frame.
    const cards = captureRuneLockIn(run.runeforgeOffer, run.runeforgeDiscounts, chosenIndex, el);
    if (cards) { setLockInSlow(1); setLockIn(cards); cueRuneArrival(cards, 'pending'); }
  }, []);

  // Publish the demo: three real runes laid out where the forge puts them, middle one chosen.
  useEffect(() => {
    lockInDemoRef.current = (slow = 1): void => {
      const ids = Object.keys(RUNE_INDEX).slice(0, 3);
      // RuneCard's own natural size, so the preview is laid out like the real forge row rather than at an
      // invented size. Measured from a live card; the real ceremony never guesses — it reads each card's rect.
      // Layout px -> screen px: the lock-in rect contract is screen space (captureRuneLockIn), see stage.ts.
      const w = toScreen(159);
      const h = toScreen(257);
      const gap = toScreen(28);
      const x0 = window.innerWidth / 2 - (w * 3 + gap * 2) / 2;
      const y = window.innerHeight / 2 - h / 2;
      const cards = ids.map((id, i) => ({
        rune: RUNE_INDEX[id]!,
        cost: RUNE_INDEX[id]!.cost,
        rect: { x: x0 + i * (w + gap), y, w, h },
        // The LEFT card, not the middle one. The middle card of a centred row is already AT the screen centre,
        // so choosing it makes the travel delta zero — the preview showed the grow and the clamp and hid the
        // one thing the ceremony is mostly about. An off-centre pick exercises the real path.
        chosen: i === 0,
      }));
      setLockInSlow(Math.max(1, slow));
      setLockIn(cards);
      // The playback exists to judge ALIGNMENT (owner ask 2026-08-31), so it has to include the arrival —
      // a preview that stopped at the fade would hide the one seam being tuned. The demo's rune is usually
      // not owned, so `useRuneArrivalFx` finds no badge and skips the play: see the fallback there.
      cueRuneArrival(cards, 'pending');
    };
    const win = window as unknown as { __runeLockIn?: (slow?: number) => void };
    win.__runeLockIn = (slow) => lockInDemoRef.current?.(slow);
    return () => { delete (window as unknown as { __runeLockIn?: (slow?: number) => void }).__runeLockIn; };
  }, []); // the Runeforge overlay is minimized (inspect the board behind it)
  // Per-card stat snapshot (attack + health) for the recruit-phase buff flash (declared up here so the
  // combat→recruit transition can re-sync it and avoid a spurious flash on the way back in).
  const prevStatsRef = useSwapRef<Map<string, Stats>>(new Map(), swapped);
  const prevPhaseRef = useSwapRef(run.phase, swapped);
  // Gold floats at the spot a minion was sold (the actual sell value) — fixed-screen, auto-cleared.
  const [sellFloats, setSellFloats] = useSwapState<{ id: number; x: number; y: number; amount: number; at: number }[]>([], swapped);
  /** The one timer that clears the sale floats a second after the LAST sale (see the `sold` presenter). */
  const sellSweepRef = useRef(0);
  const sellFloatId = useRef(0);
  // True on the single render where we flip combat → recruit (prevPhaseRef is updated later, in the
  // layout effect). The warband cards mount on exactly this render, so passing it as `suppressPop`
  // makes them skip the mount-pop (no jiggle) while cards played later still pop normally.
  const returningFromCombat = prevPhaseRef.current === 'combat' && run.phase === 'recruit';
  const findEl = useCallback(
    (uid: string): Element | null =>
      document.querySelector(
        `[data-zone="warband"] [data-uid="${uid}"], [data-zone="tavern"] [data-uid="${uid}"]`,
      ),
    [],
  );
  /** Echoes already played by the LEAD below — skipped when their batch arrives, so one Echo is one burst. */
  const preFiredEchoRef = useSwapRef<Set<string>>(new Set(), swapped);
  /** Set when a death cue fires, consumed by the commit FLIP below: the survivors hold before sliding
   *  into the dead minion's slot, so the death reads before the board rearranges (owner 2026-08-28). */
  const shiftHoldRef = useSwapRef(0, swapped);

  /**
   * THE SHOP'S TWO-STEP DEATH — the landing half (owner design 2026-08-28: "the minion should be coded to
   * literally land as if it was played, but then the immediate next action is that it is destroyed").
   *
   * The reducer LANDS the body and stops, leaving `pendingDeath`. The board therefore really holds it, and it
   * renders through the ordinary arrival path — no projection, no held state, nothing special. This effect is
   * the pause: it lets that landing sit on screen for one beat, then dispatches the death.
   *
   * Deliberately dumb and unskippable-safe: the reducer settles the same pending death on ANY next action, so
   * if this timer is cut short by a click, a route change, or an unmount, the outcome is identical — the
   * player just does not see the pause. That is what keeps a real intermediate game state safe.
   */
  const pendingDeathUid = run.pendingDeath?.uid;
  useEffect(() => {
    if (!pendingDeathUid || versusPaused) return;
    const cfg = getShopDeathFxConfig();
    // A Rise on its way to it lands first (the Open Grave, R-RUNE-KEYWORD-GIVEN-01).
    const ms = Math.max(Math.max(0, cfg.landingMs) + fallLeadMs(), isRiseHeld(pendingDeathUid) ? RISE_GIVEN.fly + 60 : 0,
      // Deathfibrillator's line reaches it first (R-FX-GEAR-LOOKS-01).
      runRef.current.equipFx?.some((f) => f.kind === 'use' && f.targetUid === pendingDeathUid) ? getEquipFxConfig().useDelayMs + SHOCK_HIT : 0); // the beat it rests on the board starts when it is ON the board
    // THE ECHO LEAD (owner 2026-08-28: "trigger slightly earlier"). A negative `echoDelayMs` fires the skull
    // BEFORE the destruction, while the body is still on the board — so the departure lands INTO the burst
    // instead of following it. This is the only place a lead can happen: once the death commits, the moment
    // has passed. The uid is recorded so the cue effect does not fire the same Echo again a beat later.
    const lead = Math.min(ms, Math.max(0, -cfg.echoDelayMs));
    const timers: number[] = [];
    if (lead > 0 && cfg.echoEnabled) {
      timers.push(shopTimeout(() => {
        const el = findEl(pendingDeathUid);
        if (!el) return; // gone early (an interrupting action settled the death) — the cue effect covers it
        const r = el.getBoundingClientRect();
        preFiredEchoRef.current.add(pendingDeathUid);
        (isGrim(runRef.current.board.find((c) => c.uid === pendingDeathUid)?.cardId) ? noteEchoSkull : noteEchoBurst)(pendingDeathUid);
        pixiFx.deathrattle(r.left + r.width / 2 + cfg.offsetX, r.top + r.height / 2 + cfg.offsetY, r.width * cfg.sizeScale, null, 1, { card: () => findEl(pendingDeathUid) ?? shopDestroyGhostOf(pendingDeathUid) });
      }, ms - lead));
    }
    if (ms <= 0) { dispatch({ type: 'resolveShopDeath' }); return () => timers.forEach(clearShopTimeout); }
    timers.push(shopTimeout(() => dispatch({ type: 'resolveShopDeath' }), ms));
    return () => timers.forEach(clearShopTimeout);
  }, [pendingDeathUid, dispatch, findEl, versusPaused]);

  /**
   * EQUIP / RE-EQUIP CUES (owner handoff 2026-08-28) — a body granting its Equipment.
   *
   * Rides the per-action scratch channel every other shop FX uses. The one exception is the Start-of-Turn
   * REBUILD: since 2026-09-27 each source body's re-equip is its own Start of Turn beat (R-SOT-BEAT-01), played by
   * the Start-of-Turn beat player after the return wipe, so this pass skips the cues a beat owns. One cue per
   * SOURCE BODY in board order — duplicates collapse into one selector entry but each source still announces
   * itself, which is what the handoff asks for.
   *
   * THREE things fire, and their relative timing is the owner's to dial (⚙ Equip FX tuner): the authored
   * `equipment-spark` def on the SOURCE, the same def on the SLOT as the icon lands, and the metallic clang.
   * The CSS ring underneath is the always-on floor — authored defs do not ship in production, so without it
   * an equip would be silent and invisible there.
   *
   * Kept BRISK by construction: everything is fired together (staggered per source), not queued behind the
   * player. Nothing here gates gameplay — the state has already committed.
   */
  const prevEquipFxSeq = useSwapRef(run.equipFxSeq, swapped);
  /* THE BEAM CASCADE (owner ruling 2026-09-22: "spiritbinder one beam per fire"). An Equipment whose def flies
     at the body its own effect picked (`useFxTargetsBuffed`) stamps one `use` cue PER FIRE, and
     `useEquipBeamCascade` plays them as N beams `EQUIP_BEAM_STAGGER_MS` apart, each landing on ITS recipient
     with that recipient's badge held to its own contact. Declared here, beside the cue effect it takes those
     cues away from; the DOM work (where the slot is, where a body rests) is handed over through
     `equipBeamAnchorsRef`, assigned during render so it is always this render's before any effect runs. */
  const equipBeamAnchorsRef = useRef<EquipBeamAnchors>({ slot: () => null, body: () => null });
  equipBeamAnchorsRef.current = {
    slot: () => {
      const r = document.querySelector<HTMLElement>('.equipslot .heropowerbtn')?.getBoundingClientRect();
      return r && r.width > 0 ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null;
    },
    // Measured at LAUNCH, inside the beam's own beat, and transform-immune — so the second beam lands where the
    // card IS after any FLIP the meantime caused, never where it was when the press registered.
    body: (uid) => { const el = findEl(uid); return el ? restingCenterOf(el as HTMLElement) : null; },
    // The Equipment's clip rides each beam's launch, one per beat (no flagged Equipment names one today).
    onLaunch: (beam) => {
      const eq = EQUIPMENT_INDEX[beam.cue.equipmentId ?? ''];
      const cfg = getEquipFxConfig();
      if (eq?.useSfxId && cfg.useSfxOn) sfx.equipmentUse(eq.useSfxId, cfg.useSfxDelayMs);
    },
  };
  const equipBeams = useEquipBeamCascade({
    seq: run.equipFxSeq, cues: run.equipFx, phase: run.phase,
    baseDelayMs: () => fallLeadMs() + getEquipFxConfig().useDelayMs, anchors: equipBeamAnchorsRef, screen: screenId,
  });
  /** Retire fns for USE defs (Deathfibrillator, Bloodpot) and for every beam of the cascade above — ONE list.
   *  Held OUTSIDE the cue effect on purpose: that effect re-runs (and cleans up) on the very next action — and
   *  an aimed Equipment's next action is the target's two-step death, ~200ms later — which was cutting the def
   *  off mid-play (owner report 2026-09-09: "it should just play out over top of whatever happens in that
   *  slot"). A use def runs to its own end; the list is retired only when the shop leaves (the cascade's phase
   *  watcher) and on unmount. */
  const useDefStopsRef = equipBeams.stops;
  useLayoutEffect(() => {
    const seq = run.equipFxSeq;
    if (seq === undefined || seq === prevEquipFxSeq.current) return;
    prevEquipFxSeq.current = seq; // advance FIRST — exactly once per action
    // The Start-of-Turn re-equip cues ride their own beats after the return wipe (R-SOT-BEAT-01), not this immediate
    // pass, which fired them under the curtain.
    const sotOwned = run.sotBeatFx?.length ? new Set(run.sotBeatFx.flatMap((b) => b.equipFx ?? [])) : null;
    const cues = sotOwned?.size ? (run.equipFx ?? []).filter((c) => !sotOwned.has(c)) : (run.equipFx ?? []);
    if (cues.length === 0) return;
    const cfg = getEquipFxConfig(); // read at FIRE TIME, so a tuner edit applies to the next equip
    // Where the icon lands. Absent (no second slot rendered yet) → the source half still plays.
    const slotEl = document.querySelector<HTMLElement>('.equipslot .heropowerbtn');
    const slotR = slotEl?.getBoundingClientRect();
    const slot = slotR ? { x: slotR.left + slotR.width / 2, y: slotR.top + slotR.height / 2 } : null;
    const timers: number[] = [];
    const retire: Array<() => void> = [];
    const lead = fallLeadMs(); // the minion that brought it is still falling (R-PLAY-FREE-FALL-01)
    // USING an Equipment is its own shape: the Equipment's authored def travels FROM the slot TO what it was
    // cast on (owner 2026-08-28), with the clip the Equipment names. Handled before the grant cues below
    // because it shares nothing with them but the channel.
    for (const cue of cues) {
      if (cue.kind !== 'use') continue;
      const eq = cue.equipmentId ? EQUIPMENT_INDEX[cue.equipmentId] : undefined;
      if (!eq) continue;
      // A CHOOSE ONE Equipment already announced itself when its prompt opened (see the effect below), which
      // is the moment that reads as pressing it. Playing again here would be two flourishes for one press —
      // and the second would land on a screen that has moved on to the result.
      if (eq.chooseOne?.length) continue;
      // An Equipment whose def is aimed at the body its own effect buffed (`useFxTargetsBuffed`, Spiritbinder,
      // owner ask 2026-09-22) is sorted out BEFORE the target is measured, because neither of its two shapes
      // uses a measurement taken here. When that effect picked NO board body the cue carries no `targetUid`,
      // and the slot fallback below would fire the owner's beam from the button to the button. That reads as a
      // misfire, so the right answer is no beam at all: the hand recipient still pops on its own channel, and
      // nothing claims a board hit that never happened.
      const aimlessBeam = eq.useFxTargetsBuffed === true && !cue.targetUid;
      // …and one that DID pick a body belongs to the beam cascade (`useEquipBeamCascade`, declared above): one
      // beam per fire, staggered, each holding its recipient's badge to its own contact. Nothing plays here, and
      // nothing is MEASURED here either: the cascade reads each recipient at its own launch (`restingCenterOf`),
      // so a rect read in this loop would be one no beam ever uses, N times per press (review 2026-09-22).
      const cascaded = eq.useFxTargetsBuffed === true && !!cue.targetUid;
      const tEl = cue.targetUid && !cascaded ? findEl(cue.targetUid) : null;
      const tR = tEl?.getBoundingClientRect();
      // No target (an untargeted Equipment) → the effect plays ON the slot rather than travelling nowhere.
      const to = tR ? { x: tR.left + tR.width / 2, y: tR.top + tR.height / 2 } : slot;
      if (eq.useFxId && slot && to && !aimlessBeam && !cascaded && canPlayDefs()) {
        const fire = (): void => {
          // The Equipment is ALWAYS the `source` (owner 2026-09-12: "equipment can always be a starting point of an
          // effect") — a travelling def (Bloodpot, Titan Hammer, the Deathfibrillator bolt) leaves the button; a def
          // that wants to play on the body anchors its layers `target`. The per-item `useFxAt` override is gone.
          const from = slot;
          // Fixed POINTS for the geometry, so the def outlives the aimed body (it may die on the next beat) —
          // but the uids travel too, so a `react` layer added to a use def later animates the card it landed on
          // instead of nobody. The Equipment slot is HUD chrome and has no uid of its own.
          const stop = playDef(eq.useFxId!, { source: from, target: to, cursor: to }, { uids: { source: null, target: cue.targetUid ?? null }, reach: equipReach(eq.id, run) });
          if (stop) useDefStopsRef.current.push(stop);
        };
        // The delayed fire lives with the def, not the cue effect's timer list (which the next action clears).
        if (cfg.useDelayMs > 0) { const t = window.setTimeout(fire, cfg.useDelayMs); useDefStopsRef.current.push(() => window.clearTimeout(t)); } else fire();
      }
      // A CASCADED cue's clip rides its beam's launch instead (`equipBeamAnchorsRef.onLaunch`): N fires are N
      // clips on N beats, not N clips at once.
      if (eq.useSfxId && cfg.useSfxOn && !cascaded) sfx.equipmentUse(eq.useSfxId, cfg.useSfxDelayMs);
      // An Equipment that CAST Shop spells (Pourman's Keg → a random Ale) plays each spell's own cast
      // presentation from the slot — the authored def / spark, the trail onto the minions it buffed, Edward's
      // echo and the cast clip — exactly the path a hand-cast Ale takes on release (owner ask 2026-09-09).
      // Staggered so two pours (Gilded) read as two.
      if (cue.spellIds?.length && slot) {
        const aleGifts = (useGame.getState().run.aleRecruitFx ?? []).filter((r) => r.source.kind === 'equipment');
        cue.spellIds.forEach((spellId, i) => {
          const gave = spellId === ALE_ID ? aleGifts.shift() : undefined;
          const pour = (): void => { sfx.castSpell(); if (!gave || !castFist(slot, [gave])) fireSpellCastFx(spellId, slot); };
          const delay = cfg.useDelayMs + i * 220;
          if (delay > 0) timers.push(window.setTimeout(pour, delay)); else pour();
        });
      }
    }
    cues.filter((c) => c.kind !== 'use').forEach((cue, i) => {
      // A RUNE-OWNED Equipment (owner ruling 2026-10-07: "the same animation that an equip unit uses") has no body:
      // the identical animation starts from THAT rune's badge in the rune rack (the rune is the source), falling
      // back to the rack itself. Motion and timing are the minion's, untouched.
      const el = cue.runeId
        ? runeNodeEl(cue.runeId) ?? document.querySelector('.questbadges .runebadge') ?? document.querySelector('.questbadges')
        : findEl(cue.uid);
      const r = el ? restingRect(el as HTMLElement) : null;
      const from = r ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null;
      // A REBUILD fires one cue per surviving source, so it is staggered and (by default) quieter than a
      // fresh equip — a full spark per source every turn is a lot of screen for a bookkeeping step.
      const isRe = cue.kind === 'reequip';
      const base = lead + i * cfg.staggerMs;
      // Both halves carry the SOURCE uid. The slot burst plays at a button rather than on a card, but it is
      // still ABOUT that minion's equip — so a react layer bound to the source fires for either half, which
      // is what `uids` is for. The target is the unit only where the burst actually sits on one.
      const spark = (at: { x: number; y: number } | null, delay: number, onUnit: boolean): void => {
        if (!at || !canPlayDefs()) return;
        if (isRe && !cfg.reequipSparkOn) return;
        const fire = (): void => {
          const stop = playDef(
            'equipment-spark',
            { source: at, target: at, cursor: at },
            // A rune source names no board body, so its react uids stay empty rather than pointing at nothing.
            { uids: { source: cue.runeId ? null : cue.uid, target: onUnit && !cue.runeId ? cue.uid : null } },
          );
          // `playDef` hands back a retire fn — called on cleanup so a route change mid-burst leaves nothing.
          if (stop) retire.push(stop);
        };
        if (delay > 0) timers.push(shopTimeout(fire, delay)); else fire();
      };
      if (cfg.sourceOn) spark(from, base + cfg.sourceDelayMs, true);
      if (cfg.slotOn) spark(slot, base + cfg.slotDelayMs, false);
      // The clang is scheduled on the AUDIO clock (see `sfx.equipClang`), so it cannot drift from the visual.
      if (cfg.sfxOn && (!isRe || cfg.reequipSparkOn)) { // on the click
        const clang = (): void => sfx.equipClang(base - lead + cfg.sfxDelayMs + EQUIP_CLICK_MS);
        if (lead > 0) timers.push(shopTimeout(clang, lead)); else clang();
      }
      // The CSS ring is the floor: a re-equip's quiet mark, and an equip's wherever the spark cannot be drawn.
      const drawn = canPlayDefs() && (!isRe || cfg.reequipSparkOn === 1);
      for (const [at, on] of [[from, cfg.sourceOn], [slot, cfg.slotOn]] as const) {
        if (!at || (drawn && on)) continue; // the spark is the picture there
        const n = document.createElement('div');
        n.className = `equipflash${isRe ? ' reequip' : ''}`;
        n.style.left = `${xToStage(at.x)}px`; // measured screen point -> stage px (stage.ts)
        n.style.top = `${yToStage(at.y)}px`;
        n.style.animationDelay = `${base}ms`;
        stageHost().appendChild(n);
        retire.push(() => n.remove());
      }
    });
    const sweep = window.setTimeout(() => { for (const f of retire.splice(0)) f(); }, 1600 + lead);
    return () => {
      if (saleLeavesPlaying()) return; // it plays on, and `sweep` clears it (R-FX-SOLD-PLAYS-ON-01)
      window.clearTimeout(sweep);
      for (const t of timers) clearShopTimeout(t);
      for (const f of retire.splice(0)) f();
    };
  }, [run.equipFxSeq, run.equipFx, findEl]);

  /**
   * SHOP DEATH + ECHO CUES (owner ask 2026-08-28) — the shop's answer to combat's death visuals.
   *
   * The shop has no beat playback (only End of Turn plays beats), so these ride the same per-action scratch
   * channel every other shop FX uses. The vocabulary is COMBAT'S, deliberately: the same event should not look
   * like two different things depending on the phase.
   *
   *   · an Echo TRIGGERED    → `pixiFx.deathrattle` — the painted skull-shatter. From ANY source: a shop
   *                             destroy, Ossuary Rite, Rune of the Reliquary, a Gravetwin's copy.
   *   · a body DIED          → the authored `death-dissolve` def.
   *   · a body that is RISING → neither: it re-forms rather than dissolving.
   *
   * POSITION. A dead body is already off the board by the time this runs, so `findEl` cannot find it. The
   * cache below keeps the last known centre of every board card; this effect reads it BEFORE the refresh
   * effect (declared after it, so it runs after) overwrites it with the new layout.
   */
  const lastCentreRef = useSwapRef<Map<string, { x: number; y: number; w: number }>>(new Map(), swapped);
  /** The board cards that LEFT in the latest commit, with the centre they last stood at — see the refresh effect. */
  const departedCentreRef = useSwapRef<Map<string, { x: number; y: number; w: number }>>(new Map(), swapped);
  const prevShopFxSeq = useSwapRef(run.shopFxSeq, swapped);
  // The death-cue layout effect and the last-centre refresh that used to sit here run inside `RowFlip` now
  // (perf 2026-09-17) — same order, same bodies — so they land in the commit where the row moves even when
  // that commit was a drag decision that never re-rendered `Recruit`. The refs above are theirs to write.

  /** A paused replay holds its fight too, not only the Shop. */
  const replayHeld = useGame((s) => !!s.replaySession && !s.replaySession.playing);
  const replayRunning = useGame((s) => s.replaySession !== null);
  const replay = useCombatReplay(run.lastCombat, { active: fighting, findEl, combatSpeed, paused: overlayOpen || versusPaused || combatHalted || replayHeld, rampEnabled });
  // THE REPLAY'S HAND ON THE FIGHT (R-REPLAY-SCRUB-01): its bar reads the beat on screen here and can put any beat there.
  const replayArena = useRef({ seek: replay.seekTo, end: replay.skip });
  replayArena.current = { seek: replay.seekTo, end: replay.skip };
  useEffect(() => {
    if (!replayRunning || !fighting || !replay.beatCount) return undefined;
    return attachFightArena({ seek: (k) => replayArena.current.seek(k), end: () => replayArena.current.end() }, replay.beatCount);
  }, [replayRunning, fighting, run.lastCombat, replay.beatCount]);
  useEffect(() => { if (replayRunning && fighting) noteFightBeat(replay.beatIdx, combatSpeed); }, [replayRunning, fighting, replay.beatIdx, combatSpeed]);
  /** The screen's root: the board shake is an attribute on it (`CombatShake`). */
  const appRef = useRef<HTMLDivElement>(null);
  // (PHONES. Desktop skips the play, see below: its layers are held canvases.)
  // THE VISTA'S WARM-UP (R-PRESENT-36; wipeMachine.ts `vistaWarmClassFor`): the moment a fight's replay ends, while it
  // still sits on screen (End Combat only opens now), the return trip's hold and dive play once, unseen, behind the
  // game, so the compositor has drawn every layer at every scale the trip needs. Once per fight. A press during it ends
  // it at once (the real trip takes the element over): whatever it had drawn by then still counts.
  const [vistaWarm, setVistaWarm] = useSwapState<VistaWarmStep | null>(null, swapped);
  const vistaWarmedForRef = useSwapRef<unknown>(null, swapped);
  useEffect(() => {
    if (wipe !== 'combat' || !replay.done || !run.lastCombat || vistaWarmedForRef.current === run.lastCombat) return undefined;
    vistaWarmedForRef.current = run.lastCombat;
    // DESKTOP (R-PERF-PHASE-ART-HELD-01, 2026-11-18): the five big layers are held canvases, so there is nothing to
    // decode and nothing to draw ahead. The invisible play is skipped: it re-decoded all five (25 to 73 ms each) and
    // rastered the door at dive scale while the fight's last hits were still on screen, a 60 to 110 ms hitch at the end
    // of every fight. Only the door's two small CSS pictures are asked for, off the main thread. Phones keep the play
    // (their one flattened picture is a CSS background).
    if (!PHONE_GPU) { warmVistaDoorArt(); return undefined; }
    setVistaWarm('hold');
    const t1 = window.setTimeout(() => setVistaWarm('dive'), VISTA_WARM_MS.hold);
    const t2 = window.setTimeout(() => setVistaWarm(null), VISTA_WARM_MS.hold + VISTA_WARM_MS.dive);
    return () => { window.clearTimeout(t1); window.clearTimeout(t2); };
  }, [wipe, replay.done, run.lastCombat]);
  useEffect(() => { if (wipe !== 'combat') setVistaWarm(null); }, [wipe]);
  // VERSUS DUOS: who is fighting on each side as the hand-offs play (each side's hero slot follows its live board).
  useDuosCombatSync(run.lastCombat, replay.replayEvents, replay.processedEnd, fighting);
  // A VERSUS SPECTATOR switching seats mid-fight continues from the same moment on the other side (both sides of the
  // one fight have the same beats, R-VERSUS-PERSPECTIVE-01): report the beat on screen, and resume at it after a switch.
  const watchingVersus = useSpectate((s) => s.active);
  // The PLAYER's side of the same: the beat its own fight is on (a plain write), which rides the keyframe a spectator who
  // joins mid-fight receives, so they start where the player is (R-SPECTATE-JOIN-01).
  useEffect(() => {
    if (watchingVersus) noteSpectatorBeat(run.wave, replay.beatIdx);
    else if (fighting) notePlayerBeat(run.wave, replay.beatIdx);
  }, [watchingVersus, fighting, run.wave, replay.beatIdx]);
  const seekForResume = replay.seekTo;
  useEffect(() => {
    if (!watchingVersus || !fighting) return;
    const b = takeSpectatorResume(run.wave);
    if (b != null && b > 0) seekForResume(b);
  }, [watchingVersus, fighting, run.lastCombat]);
  // A spectator already in this fight and behind the player's beat: snap to it (spectate.ts `syncFightBeat`).
  // A request that lands during the fight's entrance waits for the fight itself (`fighting`), then runs once.
  // The watched player SKIPPED this fight (R-SPECTATE-SKIP-01): the same skip the Skip button runs, once the fight is
  // actually playing here (a Skip that arrives during the entrance waits for it), once per request.
  const spectatorSkip = useSpectate((s) => s.skip ?? null);
  const skipDoneRef = useRef(0);
  useEffect(() => {
    if (!watchingVersus || !fighting || !spectatorSkip || spectatorSkip.wave !== run.wave || skipDoneRef.current === spectatorSkip.n) return;
    skipDoneRef.current = spectatorSkip.n;
    if (!replay.done) skipCombat();
  }, [spectatorSkip, fighting, watchingVersus, run.wave]);
  // A REPLAY whose recorded player skipped this fight skips it at the same point (R-REPLAY-PLAYBACK-01; the stream's
  // Skip event, `replayStreamPlayer.streamFightShown`), the same skip the button runs, once per request.
  const replayStreamSkip = useReplayStream((s) => s.skip);
  const replaySkipDoneRef = useRef(0);
  useEffect(() => {
    if (!fighting || !replayStreamSkip || replayStreamSkip.wave !== run.wave || replaySkipDoneRef.current === replayStreamSkip.n) return;
    if (!useGame.getState().replaySession) return;
    replaySkipDoneRef.current = replayStreamSkip.n;
    if (!replay.done) skipCombat();
  }, [replayStreamSkip, fighting, run.wave]);
  const spectatorSeek = useSpectate((s) => s.seek ?? null);
  const seekDoneRef = useRef(0);
  useEffect(() => {
    if (!watchingVersus || !fighting || !spectatorSeek || spectatorSeek.wave !== run.wave || seekDoneRef.current === spectatorSeek.n) return;
    seekDoneRef.current = spectatorSeek.n;
    if (spectatorSeek.beat > replay.beatIdx) seekForResume(spectatorSeek.beat);
  }, [spectatorSeek, fighting, watchingVersus, run.wave]);
  // THE ANNOUNCER's MinionHits100Stats during a fight: the TRUTH frame's player units, per beat (seven reads, no
  // allocation; the module reports once per fight and only while unfired). Never the enemy / ghost side.
  useEffect(() => { if (fighting) observeCombatBoard(replay.frame.player, run.wave); }, [fighting, replay.frame, run.wave]);
  // The announcer's IN-FIGHT moments (owner 2026-09-25: "At the moment"): handed the replay's cursor on every beat.
  // WardBreak alone needs stats at an arbitrary event (the foe's Attack vs the Ward-holder's Health at the pop):
  // folded on demand, only when a friendly Ward pops.
  const combatInitial = run.lastCombat?.initial;
  const replayEvents = replay.replayEvents;
  const frameAt = useCallback(
    (i: number) => (combatInitial ? computeFrame(combatInitial, replayEvents, i, i, new Map()) : { player: [], enemy: [] }),
    [combatInitial, replayEvents],
  );
  useEffect(() => {
    if (!fighting) return;
    observeCombatMoments({
      combat: run.lastCombat, initial: combatInitial, events: replayEvents, end: replay.processedEnd,
      done: replay.done, result: replay.result, frame: replay.frame, frameAt,
    }, run.wave);
  }, [fighting, replay.processedEnd, replay.done]); // once per beat: the cursor moves, the rest rides along
  /** Latest replay for handlers that must stay referentially stable (`skipCombat`): the hook returns a fresh
   *  object every render, so a `[replay]` dep would hand the memoized shop controls a new callback each render. */
  const replayRef = useRef(replay);
  replayRef.current = replay;
  /** True while the Fight Recap's Watch replay is playing this fight AGAIN (set by `watchReplay`, cleared when the
   *  rewatch ends or the fight is left). Up here because `skipCombat` reads it: a Skip pressed during a rewatch is
   *  local to this screen (R-SKIP-REWATCH-01). */
  const rewatchingRef = useRef(false);

  // DEV (proc harness): publish the live replay's `seekTo` on a window handle so the FX workbench's rail-mode
  // harness can jump the fight to a moment. NOT a prop and NOT a store field, deliberately:
  //   - a prop is impossible — the workbench is mounted from `DevMenu`, a SIBLING of `Recruit` under `Game`,
  //     so there is no ancestor that can see this replay to thread it through;
  //   - the store is the repo's hottest shared file (see CLAUDE.md's chokepoint list) and this is a dev-only
  //     callback with no business in shipped run state.
  // Same shape as the existing `window.__perfHud` / `window.__pixiFx` dev handles. Published through a ref so
  // the effect runs once per mount rather than re-registering on every combat frame (`seekTo` is a fresh
  // closure each render); the handle is deleted on unmount, so a stale `Recruit` can never be seeked.
  const seekToRef = useRef(replay.seekTo);
  seekToRef.current = replay.seekTo;
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const w = window as unknown as { __fxSeek?: (index: number) => void };
    w.__fxSeek = (index: number) => seekToRef.current(index);
    return () => { delete w.__fxSeek; };
  }, []);

  const inspectView = useGame((s) => s.inspect);
  /**
   * ON LOAN SMOKE — which hand cards the owner-authored `funeral-on-loan` loop rides right now: every card still
   * on loan (`borrowed`; the keys are the `data-on-loan` values the hand views stamp, see `CardView.onLoanKey`).
   * The PAUSE: combat and anything covering the board yield `[]`, which tears the
   * loops down rather than leaving emitters spending frames behind a backdrop.
   */
  const onLoanKeys = useMemo(() => {
    if (run.phase === 'combat' || inCombat) return [];
    if ((run.discover?.length && !discoverMin) || inspectView) return [];
    if (run.chooseOne || run.questOffer || run.powerOffer || run.runeforgeOffer || run.scoutedNextOpponent?.length || heroSelecting || overlayOpen) return [];
    return run.hand.filter((c) => c.borrowed).map((c) => c.uid);
  }, [run, inCombat, discoverMin, heroSelecting, overlayOpen, inspectView]);
  useOnLoanFx(onLoanKeys);

  // A board-covering modal is open (Discover / Choose One / a quest or runeforge offer / a scouted board).
  useEffect(() => {
    // A minimized Discover / Quest overlay leaves the board visible, so it doesn't count as covering.
    const ancOffer = (run.ancients?.offer?.length ?? 0) > 0;
    const modalCovering = showLog || (!overlaysHeld && ((run.discover && !discoverMin && !discoverDeathHold) || (run.questOffer && !questMin) || (run.powerOffer && !powerMin) || (run.runeforgeOffer && !forgeMin && !forgeHeld) || run.chooseOne || (run.scoutedNextOpponent?.length ?? 0) > 0 || (ancOffer && !ancientMin)));
    // The Fight Recap counts too (2026-09-24): without it the hand + hero panels painted OVER its scrim.
    // The hero portrait / pills / power diamond live OUTSIDE the overlay's backdrop root (their own fixed
    // stacking contexts), so the overlay's backdrop-filter can't blur them — mark the body and let CSS blur
    // + dim them to match the rest of the covered board (owner report 2026-07-16). One-shot filter change.
    document.body.classList.toggle('modalup', !!modalCovering);
    // ANCIENTS: the awakening (gate + offer) also marks the body, so the Shop row can step back behind it.
    document.body.classList.toggle('ancoffer', !overlaysHeld && ancOffer && !ancientMin);
    // PEEKING at the awakening (R-ANCIENT-PEEK-01): the gate's backdrop and the offer step aside and the Shop row comes
    // back, while the pick itself stays pending (the reducer still holds the Shop until it is made). See ancients.css.
    document.body.classList.toggle('ancpeek', !overlaysHeld && ancOffer && ancientMin);
    return () => { document.body.classList.remove('modalup'); document.body.classList.remove('ancoffer'); document.body.classList.remove('ancpeek'); };
  }, [run.discover, run.chooseOne, discoverMin, run.questOffer, run.powerOffer, powerMin, questMin, run.runeforgeOffer, forgeMin, overlaysHeld, discoverDeathHold, showLog, run.ancients?.offer, ancientMin, forgeHeld]);
  // B2: each Discover opens expanded — reset the minimized flag whenever the pending Discover changes.
  useEffect(() => { setDiscoverMin(false); }, [run.discover]);
  // The hero-power Discover likewise: Void's second pick and the next turn's Mimicry each open expanded.
  useEffect(() => { setPowerMin(false); }, [run.powerOffer]);
  // Each quest offer opens expanded too — reset the minimized flag when the offer changes.
  useEffect(() => { setQuestMin(false); }, [run.questOffer]);
  useEffect(() => { setForgeMin(false); }, [run.runeforgeOffer]);
  // Each awakening opens expanded (keyed by its seq, not the offer array, so an unrelated clone never re-opens it).
  useEffect(() => { setAncientMin(false); }, [run.ancients?.offerSeq]);
  // THE STANDS FOLLOW THE PLAYER'S MINIMIZE (owner 2026-10-16: "when a player minimizes the runeforge, the spectator
  // doesnt see that"; R-SPECTATE-OVERLAY-01). The player tells the stands which overlays are minimized (a no-op send
  // with nobody watching); a spectator applies the watched player's state AFTER the resets above, so a new offer that
  // arrives already minimized stays minimized. Same setters, so the same transitions play. No state from an older
  // player: nothing changes (all open, as before).
  const watchedOverlay = useSpectate((s) => (s.active ? s.overlay?.[s.seat] ?? null : null));
  useEffect(() => {
    if (spectatorOn) return;
    tapOverlay({ discover: discoverMin, power: powerMin, quest: questMin, forge: forgeMin, ancient: ancientMin });
  }, [spectatorOn, discoverMin, powerMin, questMin, forgeMin, ancientMin]);
  useEffect(() => {
    if (!spectatorOn || !watchedOverlay) return;
    const min = overlayMinOf(watchedOverlay);
    setDiscoverMin(min.discover);
    setPowerMin(min.power);
    setQuestMin(min.quest);
    setForgeMin(min.forge);
    setAncientMin(min.ancient);
  }, [spectatorOn, watchedOverlay, run.discover, run.powerOffer, run.questOffer, run.runeforgeOffer, run.ancients?.offerSeq]);
  // A REPLAY follows the recorded player's minimize the same way (R-REPLAY-PLAYBACK-01): the stream's overlay state at
  // the replay's moment, applied after the same resets. Nothing recorded (an older replay): nothing changes.
  const replayOverlay = useReplayStream((s) => s.overlay);
  useEffect(() => {
    if (spectatorOn || !replayOverlay || !useGame.getState().replaySession) return;
    setDiscoverMin(replayOverlay.discover);
    setPowerMin(replayOverlay.power);
    setQuestMin(replayOverlay.quest);
    setForgeMin(replayOverlay.forge);
    setAncientMin(!!replayOverlay.ancient);
  }, [spectatorOn, replayOverlay, run.discover, run.powerOffer, run.questOffer, run.runeforgeOffer, run.ancients?.offerSeq]);
  // Bridge the live enemy-death count to the store so the StatusBar's Cassen counter ticks up during the
  // replay. Zero it once the combat is SETTLED (not just when we leave combat): at replay's end settleCombat
  // banks the kills into run.cassenKills, so continuing to add the live count too would double-show them
  // (e.g. 1 kill briefly reading 2/5 on the End-Combat screen).
  useEffect(() => {
    setCombatEnemyDeaths(inCombat && !run.combatSettled ? replay.enemyDeaths : 0);
  }, [inCombat, run.combatSettled, replay.enemyDeaths, setCombatEnemyDeaths]);
  // Bridge this fight's live combat quest progress to the store so quest NODES tick combat objectives up as
  // the replay plays. Cleared to `null` once SETTLED — settleCombat folds the tally into the run's quest
  // progress, so the panel then reads it from there (adding the live delta too would briefly double-count).
  useEffect(() => {
    setCombatQuestDelta(inCombat && !run.combatSettled ? replay.questDelta : null);
  }, [inCombat, run.combatSettled, replay.questDelta, setCombatQuestDelta]);
  // Pulse the completed-quest / owned-rune badges as their combat effects fire during the replay (empty otherwise).
  useEffect(() => {
    setCombatTriggeredQuests(inCombat && !run.combatSettled ? replay.triggeredQuests : {});
  }, [inCombat, run.combatSettled, replay.triggeredQuests, setCombatTriggeredQuests]);
  // Each side's rune progress (R-RUNE-LIVE-TEXT-01), so self-improving rune text ticks mid-fight. The player's clears at
  // settle, which writes the fight's growth into the run (both at once would double count). The foe's stays through
  // the settled end screen: an opponent has no run to carry its growth back into.
  useEffect(() => {
    setCombatRuneProgress(inCombat && !run.combatSettled ? replay.playerRuneProgress : null, inCombat ? replay.enemyRuneProgress : null);
  }, [inCombat, run.combatSettled, replay.playerRuneProgress, replay.enemyRuneProgress, setCombatRuneProgress]);
  // Quests that COMPLETE mid-replay — surface them to QuestBadges so their node appears + lights up live (before
  // the quest formally settles as completed). Empty out of combat.
  useEffect(() => {
    setCombatCompletedQuests(inCombat && !run.combatSettled ? replay.completedQuests : []);
  }, [inCombat, run.combatSettled, replay.completedQuests, setCombatCompletedQuests]);
  // Bridge this fight's live run-buff gains (spell power, max Gold) to the store so the Buffs window ticks up
  // in sync with the replay. Cleared to `null` once combat is SETTLED — settleCombat folds the gains into the
  // run state, so the row then reads them from there (adding the live delta too would briefly double-count).
  // `replay.combatBuffs` keeps its reference until a number in it (an aura row included) moves (`useStableValue` in
  // the replay hook), so the effect is keyed on the object itself: no per-render signature of the aura map.
  const combatBuffsNow = replay.combatBuffs;
  const { spellAttack: cbA, spellHealth: cbH } = combatBuffsNow;
  useEffect(() => {
    setCombatBuffs(inCombat && !run.combatSettled ? combatBuffsNow : null);
  }, [inCombat, run.combatSettled, combatBuffsNow, setCombatBuffs]);
  // The Gold pill's forecast (R-COMBAT-TIER-GOLD-01): the fight's `maxGold` / `bonusGold` events tick the "Next turn"
  // rows the moment each one plays (player side, own Duos board only), and the live part drops to 0 at settle, when the
  // run holds the gains itself. A continued prefix fold: each beat pays only for the events past the last one.
  const [foldCombatGold] = useState(() => makePrefixFold(COMBAT_GOLD_FOLD));
  const replayedGold = useMemo(
    () => foldCombatGold(replay.replayEvents, replay.processedEnd, replay.ownHand),
    [foldCombatGold, replay.replayEvents, replay.processedEnd, replay.ownHand],
  );
  const goldForecast = goldForecastOf(run, liveCombatGold(run.phase, run.combatSettled, replayedGold));
  // …and the same fold drives every printed SPELL number (owner report 2026-09-22: "front to backs text /
  // maybe all spells? not updating in real time from buffs in combat"). `simulate` keeps its own spell power
  // live inside the fight, but the run's `spellBonus` is written only at settle — so a Chorus Drake pumping
  // spell power mid-combat left every stat spell in hand, on the board and in the arena printing its
  // pre-combat value until the fight ended. Published into run state as a display-only preview because that
  // is what the card-text chain reads (`spellAttackBonusLive` / `spellHealthBonusLive`).
  //
  // THE SAME BRIDGE now carries the other four display-only previews — Front to Back's escalation, Yirin's
  // spells cast, Cindara's friendly deaths, Gorun's Blade Mastery attacks (review 2026-09-22). All five are
  // ABSOLUTE publishes of a fold over the events played so far, never per-event bumps: an accumulate is only
  // right when every beat plays exactly once, and Skip (runs the beat effect for the LAST beat alone), a seek
  // (re-runs the same beat) and a mid-fight Save & Quit (Continue replays from beat 0) each break that. A fold
  // is also CHEAPER than what it replaces: at most one dispatch per counter per beat instead of one per event.
  const { escalation: cpEsc, spellsCast: cpCasts, friendlyDeaths: cpDeaths, bladeAttacks: cpBlades, scout: cpScout, conductor: cpCond, conductorEnemy: cpCondE, orchestral: cpOrch, orchestralEnemy: cpOrchE } = replay.combatPreviews;
  useEffect(() => {
    const live = inCombat && !run.combatSettled;
    const spA = live ? cbA : 0, spH = live ? cbH : 0;
    const escA = live ? cpEsc.attack : 0, escH = live ? cpEsc.health : 0;
    const casts = live ? cpCasts : 0, deaths = live ? cpDeaths : 0, blades = live ? cpBlades : 0, scout = live ? cpScout : 0;
    const cond = live ? cpCond : 0, condE = live ? cpCondE : 0, orch = live ? cpOrch : 0, orchE = live ? cpOrchE : 0;
    // Only write when a number actually moved: a reducer dispatch mints a new state object and re-renders the
    // hand and board rows, and this effect would otherwise fire five no-ops on every Recruit mount and on every
    // combat exit. CLAUDE.md treats a frame drop as a defect, so the hot path stays quiet.
    const cur = useGame.getState().run;
    if ((cur.fxSpellPowerPreview?.attack ?? 0) !== spA || (cur.fxSpellPowerPreview?.health ?? 0) !== spH) {
      dispatch({ type: 'combatSpellPowerPreview', attack: spA, health: spH });
    }
    if ((cur.fxEscalationPreview?.attack ?? 0) !== escA || (cur.fxEscalationPreview?.health ?? 0) !== escH) {
      dispatch({ type: 'combatEscalationPreview', attack: escA, health: escH });
    }
    if ((cur.fxSpellsCastPreview ?? 0) !== casts) dispatch({ type: 'combatSpellCastPreview', count: casts });
    if ((cur.fxFriendlyDeathPreview ?? 0) !== deaths) dispatch({ type: 'combatFriendlyDeathPreview', count: deaths });
    if ((cur.fxBladeAttacksPreview ?? 0) !== blades) dispatch({ type: 'combatBladeAttackPreview', count: blades });
    // Squirl Scout (R-TEXT-11) + Conductor's run-wide improvement (owner 2026-10-24) share the one bridge action.
    if ((cur.fxScoutPreview ?? 0) !== scout || (cur.fxConductorPreview?.player ?? 0) !== cond || (cur.fxConductorPreview?.enemy ?? 0) !== condE
      || (cur.fxOrchestralPreview?.player ?? 0) !== orch || (cur.fxOrchestralPreview?.enemy ?? 0) !== orchE) {
      dispatch({ type: 'combatScoutPreview', amount: scout, conductor: cond, conductorEnemy: condE, orchestral: orch, orchestralEnemy: orchE });
    }
  }, [inCombat, run.combatSettled, cbA, cbH, cpEsc.attack, cpEsc.health, cpCasts, cpDeaths, cpBlades, cpScout, cpCond, cpCondE, cpOrch, cpOrchE, dispatch]);

  // A WATCH SCREEN SWITCHING SEATS MID-FIGHT (R-SPECTATE-DUOS-SWITCH-01): the other side of the SAME fight lands as a new
  // `lastCombat` to resume at the beat on screen (`takeSpectatorResume`). It is not a fight starting: no closing intro and
  // no 800 ms settle, which showed the fight's opening boards for most of a second before the resume seek. Read during
  // render, before the resume effect below takes the request.
  const keepFightingRef = useRef(false);
  keepFightingRef.current = watchingVersus && inCombat && combatStage === 'fighting' && spectatorResumePending(run.wave);
  // Entering combat: hold on the "shop closing" intro, then let the enemies arrive
  // and the replay begin, and snapshot the hand so post-combat grants can be detected. (The "End of Turn" banner
  // that flashed here was retired 2026-10-29, owner: "that is redundant now".)
  useEffect(() => {
    if (!inCombat) {
      setCombatStage('closing');
      setShowLog(false); // close the log when the fight is over
      return;
    }
    grantsShownRef.current = 0;   // a fresh fight — no hand-grant preview has materialised yet
    grantPlayedRef.current = [];
    setEotAnimStats(null); // the End-of-Turn climb is done + baked in; combat shows the real units
    setEotAnimTick(null); // projected cadence tick is now committed (faceOmen) — drop the override
    setEotShopStats(null); // shop-buff climb is committed too — the real offers now carry it
    for (const stop of [...liveEatsRef.current]) stop();
    setFodderAnim(NO_EATS); // never let a lingering Fodder ghost survive into combat + replay on return
    setHeldConsume([]); // and never carry a held (invisible) consumed slot into combat / the next shop
    if (keepFightingRef.current) return; // a watch-screen seat switch: the same fight goes on (above)
    setCombatStage('closing');
  }, [inCombat, run.lastCombat]);
  // START OF COMBAT waits for the CURTAIN, not a fixed 480ms (owner ask 2026-08-28): with the two-stage
  // wipe, the old timer let the opening beats play while the scene was still covered/being revealed. The
  // enemies arrive and the replay begins only once the reveal sweep has fully exposed the arena
  // (`wipe === 'combat'`). A mid-combat resume initialises the wipe there, so it starts immediately.
  useEffect(() => {
    if (!(inCombat && wipe === 'combat')) return undefined;
    // +800ms settle AFTER the reveal (owner ask 2026-08-29): the armies stand on the exposed arena for a
    // breath before the first attack, instead of the fight igniting the frame the curtain clears.
    const t = window.setTimeout(() => setCombatStage('fighting'), 800);
    return () => window.clearTimeout(t);
    // A NEW FIGHT landing while the arena is already up (R-SPECTATE-FIGHT-SWAP-01: a watch screen whose frames swapped
    // one fight for the next) is reset to 'closing' by the effect above; this re-arms it, or the replay never starts and
    // Skip has nothing to skip. A player's own fight only gets a new `lastCombat` on the way into combat (one run).
  }, [inCombat, wipe, run.lastCombat]);

  // Leaving the fight is the backstop for a Skip's audio + FX (R-SKIP-TURBO-01): a fight left mid-Skip still
  // gets its sound, its whir stopped and its FX clock back to normal for the shop and the next fight.
  useEffect(() => {
    if (!inCombat) { resumeAudio(); pixiFx.setVisible(true, 0); pixiFx.setTimeScale(1); } // restore audio + FX after a Skip
  }, [inCombat]);

  // Once the combat replay finishes, settle the outcome (damage + carry-backs) right here in the combat
  // view — so the Resolve hit lands and is visible before the "End Combat" button returns you to the shop.
  // BOTH decisive outcomes defer settle to the hero-strike sequence below, so the health lands on the blow
  // (owner ask 2026-08-25 — this eager settle on wins is exactly what kept the player's hero from ever
  // striking: the sequence guards on `combatSettled`, and this fired first). Only a DRAW — no winner, no
  // swing — settles immediately.
  useEffect(() => {
    if (fighting && replay.done && !run.combatSettled && replay.result === 'draw' && !versusPaused) dispatch({ type: 'settleCombat' });
  }, [fighting, replay.done, run.combatSettled, replay.result, dispatch, versusPaused]);

  // REPLAY VIEWER (v2): bridge the arena's animation-done flag to the store, so the replay player knows when
  // a spectated fight has finished playing and it's safe to advance to the next frame. During playback the
  // live `dispatch` is swallowed (the player owns state), so the combat→shop step can't ride the normal
  // auto-settle path above — this is how the player learns.
  const spectating = useGame((st) => st.replaying);
  useEffect(() => {
    if (spectating) useGame.setState({ combatReplayDone: replay.done });
  }, [spectating, replay.done]);

  // THE END-GAME GATE: a fight that could end the game has its doors' art and cues decoded while its result is on
  // screen, so a session that never saw the ranked gate (Practice, a game resumed with Continue) still has them
  // when the gem is pressed. Images and sounds only; the gate starts its own FX layer as it plays.
  useEffect(() => {
    if (fighting && replay.done && !spectating && !sandboxReplay && combatMayEndGame(useGame.getState().run)) warmRankedGate({ entry: false, fx: false });
  }, [fighting, replay.done, spectating, sandboxReplay]);

  // REPLAY V2 free-cursor capture (2026-09-19): on the LIVE recruit screen, every pointermove records where the
  // hand is (≤20 Hz, throttled inside; viewport fractions; no layout reads — `clientX/Y` are event fields).
  // A passive window listener, so it can never delay scrolling or the drag session's own move handling; off
  // during combat (nothing to point at) and during playback (`recordCursorSample` guards too).
  useEffect(() => {
    if (spectating || inCombat) return;
    const onMove = (e: PointerEvent): void => { recordCursorSample(e.clientX, e.clientY); };
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => window.removeEventListener('pointermove', onMove);
  }, [spectating, inCombat]);
  // REPLAY V2 SPECTATOR STREAM (owner 2026-10-22, R-REPLAY-STREAM-01): while a run that keeps a replay is on screen,
  // the recorder takes the SAME cursor messages the live spectator sender builds (`versus/cursorSource.ts`), so the
  // replay can play the hand as the stands saw it. In the shop AND the fight (R-SPECTATE-COMBATCURSOR-01), with the
  // emotes shown (R-REPLAY-EMOTE-01); off during playback and on the watch screen. One subscription across the
  // phase change (not re-made per phase).
  const recordsStream = useGame(recordsStreamNow);
  useEffect(() => (recordsStream && !spectating ? startStreamCapture() : undefined), [recordsStream, spectating]);

  // Leaving the arena: fade EVERYTHING out together (units + FX) for one beat, THEN swap to the shop and fade
  // the recruit board + survivors back in together — a single synchronized crossfade instead of an abrupt
  // snap. `resolveCombat` is deferred to the end of the fade-out so the swap happens under cover of opacity 0.
  // Leaving the arena rides the CURTAIN, not the old `combatout` unit crossfade (owner ask 2026-08-29: the
  // armies no longer fade — they simply stand until the blue sweeps over them). The click starts the exit
  // cover sweep IMMEDIATELY, while the phase is still combat; the actual resolve is deferred to the moment
  // the curtain reaches full cover (`coveredOut` — see the wipe hold effect), so the combat→shop swap always
  // happens out of sight. `wipeExitRef` carries the pending exit across that gap and doubles as the
  // double-click guard.
  //
  // THE END-GAME GATE (owner 2026-10-13: "when a player either loses or wins, when they hit the gem to end the
  // combat phase, i want the doors to slide closed and slam for a moment and then reopen to the end game stats
  // screen"). The fight that ENDS the game leaves through the gate's doors instead of the blue sweep. Whether it
  // does is only known once the fight is resolved, and that resolution must run exactly once, so a fight that
  // COULD be the last (`combatMayEndGame`, a cheap check) is resolved here, at the press, through the store's
  // prepared-action seam, and held. If it ends the game the doors close over the fight and the held result is
  // committed behind them; if not, the blue sweep plays as always and commits it at full cover (below). Every other
  // fight is untouched: nothing is resolved at the press. See rankedGate/endGameGate.ts.
  const wipeExitRef = useSwapRef(false, swapped);
  /** Stop everything from the fight at once (R-COMBAT-HARDSTOP-01). Reads refs only, so it is stable. */
  const stopFightNow = useCallback((): void => {
    const strike = blastRef.current;
    if (strike) {
      blastRef.current = null;
      strike.cancel(); // its voices, DOM numbers, camera and Pixi scene; never lands the blow
      spectatorStrikeLanded(); // the watch screen's hold on this blow lets go (a no-op off it)
    }
    document.body.classList.remove('duel-attacker-player', 'duel-attacker-opp', 'duel-striking');
    setCombatHalted(true);
    hardStopCombat();
  }, []);
  const endCombat = useCallback((): void => {
    if (wipeExitRef.current) return; // already leaving — ignore a double-click
    // THE HARD STOP (R-COMBAT-HARDSTOP-01, owner 2026-10-30: "absolutely everything stops the moment that gem is
    // clicked"). A hero strike still playing (only when Versus opens the next shop over it; the gem itself waits for the
    // strike, R-STRIKE-NOSKIP-01) is cancelled with its voices, DOM and Pixi scene; the replay's clock freezes; then
    // `hardStopCombat` cuts every sound the fight started, retires its FX and HOLDS new combat sounds / FX until the shop is shown (released at full cover, below). The
    // blow that never landed is still settled by `resolveCombat` (it settles first when `combatSettled` is false).
    stopFightNow();
    // A COURSE THAT ENDS ON A CARD (Learn Ancients): its last End combat fades to the card, not back to a Shop. The
    // fight is already stopped; nothing will reach full cover, so the hold lifts here.
    if (!sandboxReplay && !spectating && tutorialTakesEndCombat()) { releaseCombatHold(); return; }
    // VERSUS (owner 2026-10-14): End Combat tells the server this player is back, but the fight stays on screen until
    // the next shop opens for both (the other presses, or their 5 s run out); `useVersusRecruit` then leaves it.
    if (!sandboxReplay && !spectating) {
      const run = useGame.getState().run;
      if (!versusMatchEndsAtPress(run) && versusEndCombatPressed(run)) return;
    }
    wipeExitRef.current = true;
    if (!sandboxReplay && !spectating) {
      const st = useGame.getState();
      // VERSUS (owner 2026-10-14): the fight that ends the match leaves through the same end gate, onto the room.
      if (versusMatchEndsAtPress(st.run) && gateMotionAllowed()) {
        void requestRankedGate(() => {
          pixiFx.clearParticles();
          releaseCombatHold(); // the room's own sounds + FX play from here
          finishVersusMatch();
          wipeExitRef.current = false;
        }, 'end');
        return;
      }
      if (combatMayEndGame(st.run)) {
        const tx = st.preparePresentationAction({ type: 'resolveCombat' });
        if (tx && tx.action.type === 'resolveCombat' && resolutionEndsGame(tx.after) && gateMotionAllowed()) {
          // THE POST-GAME JOURNEY (owner 2026-11-27, postGame.tsx): where the game has a location, the doors shut with a crystal
          // that waits for the press, and its shatter carries the player to the post-game screen. The placement tone lands with it.
          const journey = postGameJourney(tx.after, () => { playPlacementTone(useGame.getState().run, 260); });
          if (journey) {
            void requestRankedGate(() => {
              pixiFx.clearParticles();
              releaseCombatHold(); // the end screen's own sounds + FX play from here
              holdPostGame(true); // its rank sequence waits for the wave to reach it
              useGame.getState().commitPresentationAction();
              wipeExitRef.current = false;
            }, 'entry', { reveal: journey, word: false }).finally(() => holdPostGame(false));
            return;
          }
          void requestRankedGate(() => {
            // Behind the shut doors: drop the fight's lingering particles, then land the result. The phase flips
            // to the end of the game, so the end screen mounts out of sight and the doors open on it.
            pixiFx.clearParticles();
            releaseCombatHold(); // the end screen's own sounds + FX play from here
            useGame.getState().commitPresentationAction();
            wipeExitRef.current = false;
            // THE PLACEMENT TONE (owner 2026-10-13): the result's sound (one for 1st to 4th, one for 5th to 8th),
            // set off now to land as the doors start to part on it.
            playPlacementTone(useGame.getState().run, endGateRevealDelayMs());
          }, 'end');
          return;
        }
      }
    }
    setWipe('primeOut'); // one parked-circle frame, then the exit bloom (see the wipe hold effect)
  }, [sandboxReplay, spectating, stopFightNow]);
  // A SPECTATOR (owner 2026-10-15: every animation the player gets): the watched player's End Combat runs this SAME
  // exit (the curtain), cued by the watch screen (versus/spectate.ts), whose shop swap waits for its full cover.
  const watchScreen = useSpectate((s) => s.active);
  useEffect(() => (watchScreen ? onPressCue('endCombat', endCombat) : undefined), [watchScreen, endCombat]);
  useEffect(() => {
    if (wipe !== 'coveredOut' || !wipeExitRef.current) return;
    wipeExitRef.current = false;
    // The old `combatout` crossfade also faded the FX canvas; without it, long-lived combat particles could
    // outlive the fight and drift over the revealed shop. Kill them here, out of sight under the full blue.
    pixiFx.clearParticles();
    // The hard stop's hold ends here, BEFORE the shop is committed: the shop's own mount sounds + FX must play.
    releaseCombatHold();
    // THE WATCH SCREEN: nothing resolves here; the watched player's shop swaps in now, under the full cover.
    if (useSpectate.getState().active) { spectatorFightCovered(); return; }
    // SANDBOX REPLAY: leave the phase, resolve NOTHING. `resolveCombat`'s own guard is only
    // `phase === 'combat' && lastCombat` — it does not re-check `combatSettled` — so dispatching it here
    // would settle the lobby round and run `advanceCombat` a SECOND time for a fight already resolved:
    // wave +1, embers refilled, a fresh opponent served, and the board you authored stranded a wave back.
    // The replay must be a pure animation, so its exit is a pure phase flip (see store `exitReplay`).
    if (sandboxReplay) exitReplay();
    // A fight that could have ended the game was already resolved at the press and is being held (see `endCombat`):
    // land THAT result. Resolving it again would settle the lobby round twice.
    else if (useGame.getState().presentationTx?.action.type === 'resolveCombat') useGame.getState().commitPresentationAction();
    else dispatch({ type: 'resolveCombat' });
    // A game that ended WITHOUT the gate (reduced motion, or the gate's rare miss) still gets its placement tone,
    // as the sweep lifts on the end screen. Nothing plays when the game goes on, or for a place with no tone.
    if (!sandboxReplay) playPlacementTone(useGame.getState().run);
  }, [wipe, dispatch, sandboxReplay, exitReplay]);

  // SKIP fast-forwards the replay (R-SKIP-TURBO-01, owner ask 2026-10-22) instead of jumping to the resolved
  // board: it climbs to the turbo speed (20×) and brakes back to the player's own speed for the hit that decides
  // the fight (skipTurbo.ts), so the outcome still reads. The replay hook drives the rest frame by frame: the
  // game's sounds crossfade against a fast-forward whir, and the Pixi FX clock races and brakes with the fight.
  // Leaving the fight mid-Skip restores both (the hook's teardown + the [inCombat] effect above).
  const skipCombat = useCallback((): void => {
    const r = replayRef.current;
    if (r.turboing || r.done) return;
    // The stands skip with the player (R-SPECTATE-SKIP-01): a no-op with nobody watching, and never from a viewer.
    // Never from a REWATCH either (R-SKIP-REWATCH-01): the fight itself is over, so that Skip is this screen's alone.
    // Sent on, it would skip a spectator's first viewing of the fight and write a second Skip into the recording.
    if (!useGame.getState().replaying && !rewatchingRef.current) tapSkipCombat();
    beginSkipTurboAudio();
    r.turbo();
  }, []);

  // Loss-damage sequence — runs ONCE when a defeat's replay finishes. Surviving enemy tiers + the
  // opponent's tavern tier fly up into a damage counter above the enemy board (clamped to the round cap),
  // then a Pixi bolt blasts it into the Resolve bar, which drops on impact. We read `run` fresh (not via
  // deps) so the mid-sequence settleCombat (which mutates run) can't re-fire this effect + clear the timers.
  useEffect(() => {
    // BOTH outcomes now drive this (owner ask 2026-08-25): the winner's hero strikes the loser, so a WIN plays
    // the sequence in the opposite direction. A draw has no winner, so nothing swings.
    if (!fighting || !replay.done || lossSeqRef.current) return;
    if (replay.result !== 'lose' && replay.result !== 'win') return;
    const run0 = useGame.getState().run;
    if (run0.combatSettled) return;
    lossSeqRef.current = true;
    // Sound must be on for this sequence (owner report 2026-08-25: a skipped combat had no duel sound). A Skip's
    // fade-in has normally finished by here (R-SKIP-TURBO-01); this is the backstop. A no-op when nothing ducked it.
    resumeAudio();

    // The blow comes from the WINNER's surviving board: theirs on a loss, YOURS on a win (owner ask 2026-08-25: a win
    // must build and strike exactly like a loss does).
    const won = replay.result === 'win';
    const survivors = won ? replay.frame.player : replay.frame.enemy;
    // The blow the WINNER lands. On a loss that is what the player takes (`playerLossDamage`, the same function the
    // settle uses: COMBAT DAMAGE ONLY, owner ruling 2026-08-04); on a win it is what the foe takes, the sim's mirror
    // of the same formula capped the same way. One definition (`heroStrikeDamage`) so the numbers can't drift.
    const strikeDmg = heroStrikeDamage(run0, won);
    // A KNOCKOUT always plays the attack's Tier IV ("Huge") version, whatever the number (owner ask 2026-09-29), in
    // both directions: your blow that eliminates the foe, and the foe's blow that eliminates you. Read now, before the
    // settle, off the pools the engine settles from; every style applies it through `attackTier` (heroAttack/tiers.ts).
    const knockout = heroStrikeKnockout(run0, won);

    // THE DAMAGE FORMATION (owner ask 2026-09-28), shared by Classic and every cosmetic attack: each surviving
    // minion's tier badge pulses left to right as its number pops up; they flow up and merge into one minion number;
    // the hero's tier number pops in at the hero; the minion number joins it; the full blow slams in; when the round
    // cap cut it, it crunches down to the cap under a "Damage capped" stamp; then the style's attack carries it.
    // EVERY number is the engine's (`heroStrikeNumbers`: the fight's own breakdown, the uncapped blow, the stamped
    // cap); the badges are only WHERE a number rises from (by the engine's own survivor uid, else the replay's
    // survivor in the same slot, as the old tally paired them).
    const strike = heroStrikeNumbers(run0, won);
    const formation: FormationData = {
      minions: strike.minions.map((m, i) => {
        const a = tierBadgeAnchor(findEl(m.uid ?? survivors[i]?.uid ?? ''));
        return { value: m.tier, at: a?.at ?? null, badges: a?.badges };
      }),
      hero: strike.hero !== null ? { value: strike.hero } : null,
      full: strike.full,
      total: strikeDmg,
      cap: strike.cap,
    };

    const playerWon = won;
    const side: 'player' | 'opp' = playerWon ? 'player' : 'opp';
    const boardRect = document.querySelector('.app')?.getBoundingClientRect();
    const cx = boardRect ? boardRect.left + boardRect.width / 2 : window.innerWidth / 2;
    const cy = boardRect ? boardRect.top + boardRect.height / 2 : window.innerHeight / 2;
    const bh = boardRect?.height ?? window.innerHeight;
    // Both portraits, measured once. A run with no foe portrait still plays, toward the enemy side of the board.
    const geo = portraitGeometry(side);
    const youPt = { x: cx, y: cy + bh * 0.42 }, foePt = { x: cx, y: cy - bh * 0.42 };
    const aPt = geo?.a ?? (playerWon ? youPt : foePt);
    const dPt = geo?.d ?? (playerWon ? foePt : youPt);
    // The combat-speed setting nudges the blow's pace but never rushes it (owner: "satisfying and chunky, not
    // rushed"): the square root, kept between 0.75x and 1.5x. The tuners' slow motion rides on top (DEV only).
    const pace = Math.min(1.5, Math.max(0.75, Math.sqrt(combatSpeed > 0 ? combatSpeed : 1))) * formationPreviewSpeed();

    // THE COSMETIC hero attacks (owner asks 2026-09-28): the formation, then the style carries the blow (Blast: the
    // hero charges and bolts fly; Quake: the hero slams the ground and a quake erupts under the target; Arcana: magic
    // ribbons are lobbed, and the top tier swirls them into a vortex that explodes; Phantom Blades: swords are summoned,
    // aimed and loosed in straight thrusts that stick and shatter, and the top tier brings down a greatsword; Enraged Strike:
    // Classic's own lunge, enraged, with a double strike, a flurry of three and a Tier IV meteor slam; Venom Volley: one
    // dart, and veins that spread, beat and burst; Frost: icicles
    // crystallise and fire, and the top tier rolls a frost nova across the screen that encases and shatters; Consecration:
    // a pillar of light smites, and the top tier drops a holy sword that explodes into light and fires a flat consecrated
    // blast at the target; Inferno: fireballs of live fire are hurled, and the top tier calls down a meteor that detonates
    // and engulfs the target; Grave Call: tendrils drag the target's soul out and let it snap back;
    // Stampede: spirit beasts leap in and front jaws chomp shut on the target, and
    // the top tier raises a colossal beast whose jaws slam over the portrait before it roars; Banana Cannon: Oona's
    // cannon fires a burst and the hero hammers the last banana into the target until it bursts; Hemorrhage: crimson crescents cut gashes that bleed, and the top tier zips a mega-slash
    // across the screen eight times and ends in a bloody explosion; the Rares, two tiers each: Pocket Change flicks a coin that pings and ricochets,
    // Come Back Around throws a boomerang that thwacks and is caught, Bubble Trouble pops a bubble round the face, and
    // Shadow Step fades the striker into smoke and stabs from behind; Nothing But Net: the striker plays ball, a jump shot, a
    // fadeaway, a pull-up three and a self alley-oop slammed into an explosion; Charge the Mound: the target pitches and the striker bats, and the top tier is a beanball, a charge at the mound and a dust-cloud brawl; Soul Stitch, the first Ancient: crystal needles sew the target to the striker on violet thread, a pierce and a cross-stitch the hero pulls until they snap, five pins the target is stretched against until they rip out, and the target dragged into a gold heart-knot that bursts). Same blow, same consequence, only drawn differently;
    // the style is the ATTACKER's (their equipped cosmetic, or the dev override). Every runner takes the same options
    // (`heroAttack/options.ts`).
    // VERSUS DUOS: the board that ended the fight strikes, so its player's attack plays (R-DUOS-FX-01).
    const duosNow = useDuosCombat.getState();
    const attackerCosmeticId = attackerCosmeticOf(run0, side, useGame.getState().showOpponentSkins, duosNow.on ? (side === 'player' ? duosNow.selfSeatId : duosNow.foeSeatId) : null);
    const attackStyle = resolveHeroAttackStyle({ attacker: side, attackerCosmeticId });
    // AN ANCIENT ATTACK'S KNOCKOUT VARIANT (owner ask 2026-10-02): on a knockout, an Ancient-rarity attack that has one
    // plays its Knockout version (its Huge, remixed with more emphasis); every other attack keeps playing Huge.
    const knockoutVariant = knockoutVariantFor({ style: attackStyle, knockout, cosmeticId: attackerCosmeticId });
    if (attackStyle !== 'classic') {
      const runner = attackStyle === 'bullettime'
        ? { play: playHeroBulletTime, preview: heroBulletTimePreviewSpeed() }
        : attackStyle === 'fold'
        ? { play: playHeroFold, preview: heroFoldPreviewSpeed() }
        : attackStyle === 'horizon'
        ? { play: playHeroHorizon, preview: heroHorizonPreviewSpeed() }
        : attackStyle === 'pong'
        ? { play: playHeroPong, preview: heroPongPreviewSpeed() }
        : attackStyle === 'lode'
        ? { play: playHeroLode, preview: heroLodePreviewSpeed() }
        : attackStyle === 'prism'
        ? { play: playHeroPrism, preview: heroPrismPreviewSpeed() }
        : attackStyle === 'sonic'
        ? { play: playHeroSonic, preview: heroSonicPreviewSpeed() }
        : attackStyle === 'ink'
        ? { play: playHeroInk, preview: heroInkPreviewSpeed() }
        : attackStyle === 'stars'
        ? { play: playHeroStars, preview: heroStarsPreviewSpeed() }
        : attackStyle === 'glass'
        ? { play: playHeroGlass, preview: heroGlassPreviewSpeed() }
        : attackStyle === 'reaping'
        ? { play: playHeroReaping, preview: heroReapingPreviewSpeed() }
        : attackStyle === 'warhost'
        ? { play: playHeroWarhost, preview: heroWarhostPreviewSpeed() }
        : attackStyle === 'combo'
        ? { play: playHeroCombo, preview: heroComboPreviewSpeed() }
        : attackStyle === 'wrestle'
        ? { play: playHeroWrestle, preview: 1 }
        : attackStyle === 'fireworks'
        ? { play: playHeroFireworks, preview: heroFireworksPreviewSpeed() }
        : attackStyle === 'chess'
        ? { play: playHeroChess, preview: heroChessPreviewSpeed() }
        : attackStyle === 'stitch'
        ? { play: playHeroStitch, preview: heroStitchPreviewSpeed() }
        : attackStyle === 'basketball'
        ? { play: playHeroBasketball, preview: heroBasketballPreviewSpeed() }
        : attackStyle === 'baseball'
        ? { play: playHeroBaseball, preview: heroBaseballPreviewSpeed() }
        : attackStyle === 'soccer'
        ? { play: playHeroSoccer, preview: heroSoccerPreviewSpeed() }
        : attackStyle === 'void'
        ? { play: playHeroVoid, preview: heroVoidPreviewSpeed() }
        : attackStyle === 'backstab'
        ? { play: playHeroBackstab, preview: heroBackstabPreviewSpeed() }
        : attackStyle === 'bubble'
        ? { play: playHeroBubble, preview: heroBubblePreviewSpeed() }
        : attackStyle === 'boomerang'
        ? { play: playHeroBoomerang, preview: heroBoomerangPreviewSpeed() }
        : attackStyle === 'coin'
        ? { play: playHeroCoin, preview: heroCoinPreviewSpeed() }
        : attackStyle === 'bleed'
        ? { play: playHeroBleed, preview: heroBleedPreviewSpeed() }
        : attackStyle === 'storm'
        ? { play: playHeroStorm, preview: heroStormPreviewSpeed() }
        : attackStyle === 'cards'
        ? { play: playHeroCards, preview: heroCardsPreviewSpeed() }
        : attackStyle === 'banana'
        ? { play: playHeroBanana, preview: 1 }
        : attackStyle === 'beast'
        ? { play: playHeroBeast, preview: heroBeastPreviewSpeed() }
        : attackStyle === 'undead'
        ? { play: playHeroUndead, preview: 1 }
        : attackStyle === 'fire'
        ? { play: playHeroFire, preview: heroFirePreviewSpeed() }
        : attackStyle === 'holy'
        ? { play: playHeroHoly, preview: heroHolyPreviewSpeed() }
        : attackStyle === 'frost'
        ? { play: playHeroFrost, preview: heroFrostPreviewSpeed() }
        : attackStyle === 'poison'
        ? { play: playHeroPoison, preview: 1 }
        : attackStyle === 'enraged'
        ? { play: playHeroEnraged, preview: heroEnragedPreviewSpeed() }
        : attackStyle === 'blades'
        ? { play: playHeroBlades, preview: heroBladesPreviewSpeed() }
        : attackStyle === 'arcana'
        ? { play: playHeroArcana, preview: heroArcanaPreviewSpeed() }
        : attackStyle === 'quake'
          ? { play: playHeroQuake, preview: heroQuakePreviewSpeed() }
          : { play: playHeroBlast, preview: heroBlastPreviewSpeed() };
      setLossPhase('blast');
      spectatorStrikeStarted(); // the watch screen holds its fight until this blow lands (R-SPECTATE-STRIKE-01)
      const landBlast = (): void => {
        // The style punches its own big hit number onto the struck hero (above every flash), so the portrait's small
        // red number is not shown too.
        if (playerWon) useGame.getState().setOppDmgDealt(strikeDmg);
        dispatch({ type: 'settleCombat' }); // the health drop lands on the impact beat, exactly as Classic's
        spectatorStrikeLanded(); // ...and on the watch screen (its dispatch is swallowed), on the same beat
      };
      blastRef.current = runner.play({
        formation,
        total: strikeDmg,
        knockout,
        knockoutVariant,
        // A stable per-blow seed for a style that rolls a variation (the run seed and the round): a replay rolls the same.
        rollSeed: (run0.seed ^ Math.imul(run0.wave + 1, 0x9e3779b1)) >>> 0,
        side,
        attacker: aPt,
        defender: dPt,
        defenderRadius: geo?.radius,
        attackerRadius: geo?.attackerRadius,
        speed: pace * runner.preview,
        attackerEl: geo?.attackerEl ?? null,
        defenderEl: geo?.defenderEl ?? null,
        onImpact: landBlast,
        onDone: () => {
          blastRef.current = null;
          setLossPhase('done');
        },
      });
      return;
    }

    // CLASSIC, the free default (owner review 2026-09-28: the green / red number pills are gone, and Classic now
    // plays on the same one clock as the cosmetic styles): the formation, then the hero coils, LUNGES into the loser
    // and connects with the hit-stop, the strike burst, the knockback and the same big -N; the health drops on
    // contact. Only the attacking side is raised above the other portrait for the swing (see `.duel-attacker-*`).
    setLossPhase('blast');
    spectatorStrikeStarted();
    const zClass = playerWon ? 'duel-attacker-player' : 'duel-attacker-opp';
    document.body.classList.add(zClass);
    blastRef.current = playHeroClassic({
      formation, total: strikeDmg, knockout, side, attacker: aPt, defender: dPt, defenderRadius: geo?.radius, attackerRadius: geo?.attackerRadius,
      attackerEl: geo?.attackerEl ?? null, defenderEl: geo?.defenderEl ?? null,
      speed: pace,
      onImpact: () => {
        if (playerWon) useGame.getState().setOppDmgDealt(strikeDmg);
        dispatch({ type: 'settleCombat' }); // the health drop lands on contact, exactly as every style's
        spectatorStrikeLanded();
      },
      onDone: () => {
        blastRef.current = null;
        document.body.classList.remove(zClass);
        setLossPhase('done');
      },
    });
    // NO cleanup here on purpose: this effect re-runs whenever `replay.frame` ticks, and tearing the timers
    // down on those re-runs killed the swing mid-flight. The sequence is short, self-completing and
    // single-entry (`lossSeqRef`); its timers are cleared when combat ends (below) and on unmount.
  }, [fighting, replay.done, replay.result, replay.frame, findEl, dispatch]);

  // Unmount safety for the strike's timers (leaving the run mid-sequence).
  useEffect(() => () => { blastRef.current?.cancel(); blastRef.current = null; }, [screenId]);

  // Reset the loss sequence when leaving combat (ready for the next fight).
  useEffect(() => {
    if (!fighting) { blastRef.current?.cancel(); blastRef.current = null; document.body.classList.remove('duel-attacker-player', 'duel-attacker-opp', 'duel-striking'); useGame.getState().setOppDmgDealt(0); lossSeqRef.current = false; setLossPhase(null); setCombatHalted(false); }
    // Backstop for the hard stop's hold (R-COMBAT-HARDSTOP-01): every exit releases it before the shop is shown; this
    // covers a path that left the fight some other way, and a new fight never starts held.
    releaseCombatHold();
  }, [fighting]);
  useEffect(() => () => releaseCombatHold(), []); // leaving the run mid-press never strands the hold

  // Returning to recruit after a fight. The warband re-mounts (it was combat Units) and re-enters
  // via the base `cardpop` — a single mount animation, so it can't re-fire from a class toggle (the
  // old `resetting`/`boardreset` toggle flashed twice: once on mount, again when the class cleared).
  // Here we only (a) pop in any cards a combat Deathrattle added to the hand, and (b) re-sync the
  // stat snapshot so the green buff-flash doesn't spuriously fire on the cards coming back in.
  // useLayoutEffect so the snapshot is synced before the buff-flash passive effect reads it.
  useLayoutEffect(() => {
    if (prevPhaseRef.current === 'combat' && run.phase === 'recruit') {
      prevPhaseRef.current = run.phase;
      const snap = new Map<string, Stats>();
      for (const c of [...run.board, ...run.hand]) snap.set(c.uid, { a: c.attack, h: c.health, r: rubyStats(c) });
      prevStatsRef.current = snap;
      // The gold `cardarrive` flash used to fire here for everything that appeared across the combat.
      // Retired 2026-07-22: the coalesce is the arrival announcement now, and a combat-granted card was
      // getting BOTH — materialising mid-fight, then flashing gold again on the way back to the shop.
      //
      // Nothing replaces it here. Suppressing the second materialise for cards the combat granted is the
      // coalesce watcher's own job now (it consumes `grantPlayedRef` as they land), because the grants hit
      // the real hand at `settleCombat` — while the phase is still 'combat' — so a skip set built at this
      // flip was always one dispatch too late (owner report 2026-07-27).
    }
    prevPhaseRef.current = run.phase;
  }, [run.phase]);

  /* ---------------------------------------------------------------- ARCANE COALESCE (card generated)
     A card that appears in hand FROM NOWHERE materialises out of arcane dust. Watching the hand's uid set
     per render is what makes this universal: there are 25 `hand.push` sites across the sim, and hooking each
     would guarantee we miss some. One diff catches them all, then we subtract the things that aren't
     generations:

       - BUYS. Flagged at the dispatch (`buyPendingRef`). A bought card was already visible in the tavern —
         acquired, not conjured — and gets its own shop→hand transition instead (owner ruling 2026-07-22).
       - GILDS / triples. Detected by `run.triplesMade` ticking in the same commit. NB `card.golden` is NOT
         a valid test: a gilded Discover pick and quest `grantGolden` rewards both arrive golden and ARE
         generations, so filtering on it would wrongly suppress them.
       - REFRAIN BOUNCES, where a played minion returns to hand. The uid was on the BOARD last render, so
         it's a return rather than something new.

       - COMBAT GRANTS that already materialised mid-fight, in the hand row, via the watcher below. They
         reach the REAL hand later (at `settleCombat` on a win, `resolveCombat` on a loss) and would
         otherwise materialise a second time there. `grantPlayedRef` is a cardId list, so the match is
         consumed one-per-card and stays correct when the same card is granted twice. */
  useLayoutEffect(() => {
    const prevHand = prevHandUidsRef.current!; // seeded at render (the ??= above) — never null in effects
    const prevBoard = prevBoardUidsRef.current!;
    const made = (run.triplesMade ?? 0) - prevTriplesRef.current, tripled = made > 0;
    const bought = buyPendingRef.current, picked = gildCopyRef.current;
    gildCopyRef.current = null;
    prevTriplesRef.current = run.triplesMade ?? 0;
    buyPendingRef.current = null;
    const granted = grantPlayedRef.current;
    /* Exclusions are PER CARD, not per commit. A blanket `bought`/`tripled` return threw away every fresh
       card in that tick, so anything conjured alongside a buy or a triple silently lost its effect. */
    const fresh = run.hand.filter((c) => {
      if (prevHand.has(c.uid) || prevBoard.has(c.uid)) return false;
      if (bought && c.uid === bought.uid) return false;             // the card you bought — it slides in
      if (tripled && c.golden) return false;                        // the gild owns its own card
      const g = granted.indexOf(c.cardId);
      if (g >= 0) { granted.splice(g, 1); return false; }           // already materialised mid-fight
      return true;
    });
    // REINFORCING ALE (R-FX-REINFORCING-ALE-01): exactly the cards one gave this action, and no other.
    const ales = run.phase === 'recruit' ? (run.aleRecruitFx ?? []).filter((r) => r.phase === 'recruit') : [];
    // The bought card slides into its slot from where you released it, instead of materialising.
    if (bought) {
      const el = document.querySelector<HTMLElement>(`[data-zone="hand"] .card[data-uid="${bought.uid}"]`);
      if (el) playBuySlide(bought.from, el);
    }
    prevHandUidsRef.current = new Set(run.hand.map((c) => c.uid));
    /* ---- GILD: three become one ----------------------------------------------------------------
       Fires on the same `triplesMade` tick the coalesce uses to EXCLUDE gilds, so the two can never both
       claim a card. The new gilded card is normally in hand, but lands on the BOARD when the hand is full,
       so both are searched.

       Each copy turns into a light where it stood, and the lights braid into the new card (R-FX-TRIPLE-BRAID-01).
       How MANY copies comes from the SIM'S OWN RULE — two-copy gilds (the Twin-Gilding rune OR Midas) mirror `need`
       at reducer.ts (`runeTwinGilding || midasTouch`) — never from counting the uids that vanished: a third copy you
       BUY or Discover is minted and consumed inside one commit, so it never shows up as "gone" (owner report
       2026-07-23). It leaves from where you let go of it or picked it. EVERY set one action finished plays. */
    let rewardAfter = 0; // a Triple Reward the same action gave comes after its triples (R-FX-TRIPLE-FIRST-01)
    const onScreen = [...run.hand, ...run.board];
    // A triple parked for the Shop (R-SOT-GILD-01) plays from the release below, not here.
    if (tripled && run.phase === 'recruit' && !gildHold) {
      const golds = freshGilds({ onScreen, before: (uid) => prevHand.has(uid) || prevBoard.has(uid), made, prev: gildSnapRef.current });
      const copies: GildCopy[] = [];
      if (picked) copies.push(picked);
      if (bought && !onScreen.some((c) => c.uid === bought.uid)) copies.push({ at: { x: bought.from.x + bought.from.w / 2, y: bought.from.y + bought.from.h / 2 } });
      const ale = aleGildFrom(ales, onScreen); // one an Ale gave leaves from under the fist
      if (ale) copies.push({ at: ale.at });
      const sets = gildSets({ golds, prev: gildSnapRef.current, onScreen, need: (id) => gildNeedOf(run, id), copies, unseen: gildUnseenAt() });
      let n = 0;
      for (const g of sets) {
        const el = document.querySelector<HTMLElement>(`.row .card[data-uid="${CSS.escape(g.uid)}"]`);
        if (el && playGildTrail(g.sources, el, n)) rewardAfter = Math.max(rewardAfter, braidGoldMs(g.sources.length, ++n));
      }
      // The rows close once the copies standing in them have left.
      if (n > 0) {
        gildHoldMsRef.current = braidHoldMs(sets[0]!.sources.length, n);
        holdSlides(document.querySelectorAll(FLIP_SEL_WARBAND), gildHoldMsRef.current);
      }
    }
    /* Remember where every would-be triple copy stands NOW, for the next commit's gild above. Refreshed AFTER
       the read, so the read always sees the previous layout. Skipped mid-drag (renders are frequent there and
       the settled pre-drag layout is the one worth launching from), and outside the recruit phase. */
    if (run.phase === 'recruit' && !dragStore.get().drag?.active) {
      gildSnapRef.current = snapshotGildCandidates(onScreen, (cardId) => gildNeedOf(run, cardId), measureGildCopy);
    }

    const core = run.board.find((c) => c.core), held = (core?.core?.shards.shard_frothing ?? 0) + (core?.core?.shards.shard_spellbound ?? 0);
    let given = prevCoreCardsRef.current === null || run.phase !== 'recruit' ? 0 : held - prevCoreCardsRef.current; // cards new Shards gave
    prevCoreCardsRef.current = held;
    if (!fresh.length) return;
    /* Deliberately NOT gated on `run.phase`. END-OF-TURN grants (Money Maker, Crypt Scribe, Steward of
       Spells, the Chaos token) land while the phase has ALREADY flipped to combat — see the sibling comment
       on the Maw stamp effect above — so a `phase === 'recruit'` guard silently dropped every one of them
       (owner report 2026-07-22). They were then invisible on the way back too, because the pre-combat hand
       snapshot is taken after they land, so the flip doesn't see them as granted either.
       The real gate is whether the card is actually on screen, which the element lookup below does. Combat
       grants can't double-fire here: the filter above consumed them out of `grantPlayedRef`. */
    // PICKY DRAGON, his Rally set off in the Shop (R-PICKY-SAME-AGAIN-01): each card he got flies out of its type card.
    const picking = new Map<string, () => void>();
    if (run.phase === 'recruit' && canPick()) {
      const casts = (run.castFx ?? []).filter((c) => c.spellId === CHOICE_ID && c.phase === 'recruit' && c.source.kind === 'minion');
      const got = [...fresh];
      for (const c of casts) {
        const uid = c.source.kind === 'minion' ? c.source.uid : '', i = run.board.findIndex((m) => m.uid === uid), from = i >= 0 && isPicky(run.board[i]!.cardId) ? run.board[i + 1] : undefined;
        const type = from && CARD_INDEX[from.cardId]?.tribe, at = type ? got.findIndex((g) => { const d = CARD_INDEX[g.cardId]; return !!d && (d.tribe === type || d.tribe2 === type || !!d.universalTribe); }) : -1;
        if (!from || at < 0) continue;
        const card = got.splice(at, 1)[0]!, key = `shop:${card.uid}`;
        picking.set(card.uid, () => { playPicks([{ key, cell: typeCell(from.cardId), from: document.querySelector(`[data-zone="warband"] .row .card[data-uid="${from.uid}"]`) }], null); });
      }
    }
    // THE CORE GAVE IT: a Frothing or Spellbound Shard's card comes up out of the Core once the Shard is in (R-FX-CORE-GIFTS-01).
    const coreEl = given > 0 && !shopInputRapid() ? document.querySelector(`[data-zone="warband"] .card[data-uid="${core!.uid}"]`) : null;
    for (const c of fresh) {
      // VERSUS DUOS (R-DUOS-PASS-05): a teammate's pass enters by its own flight out of their portrait.
      if (isPassArrival(c.uid)) continue;
      const card = document.querySelector<HTMLElement>(`[data-zone="hand"] .card[data-uid="${c.uid}"]`);
      if (!card) continue;
      if (coreEl && given > 0 && CARD_INDEX[c.cardId]?.spell && playOutOfCore(card, coreEl, fresh.indexOf(c))) { given -= 1; continue; }
      const pick = picking.get(c.uid);
      if (pick && expectPick(`shop:${c.uid}`, card)) { pick(); continue; }
      // RAPID INPUT (R-PERF-APM-01): the materialise hides the card until it has formed, and it draws on a 2D
      // canvas for most of its life. At three or more actions a second the card simply arrives, ready to take.
      if (RAPID_FX.skipPlates && shopInputRapid()) continue;
      if (ales.some((r) => r.uids.includes(c.uid)) && expectCard(shopKey(c.uid), card)) continue; // it jumps up off the table
      formCard(card, 'hand', { after: c.cardId === 'discoverspell' ? rewardAfter : 0 });
    }
  });

  /* Cards showing in the hand row that the run state doesn't own yet — rendered after the real hand so it
     visibly grows at the moment the effect fires, rather than when the dispatch that commits them lands.
     Two sources, and they can't overlap: End-of-Turn beats (still `recruit`, cleared as `faceOmen` flips the
     phase) and in-combat grants. Filtered against CARD_INDEX — a grant of an id the index doesn't know (a
     card-data typo: Big Huggies once granted the empty string) used to throw inside the map and
     white-screen the whole Recruit tree. A bad grant should show nothing, not take down the game.

     CAPPED AT THE HAND LIMIT. A preview is a promise that the card is yours, and the sim only keeps grants
     while there's room — `settleCombat` / the End-of-Turn commit walk the grant list in order and drop
     everything past `CONFIG.handMax`. Without the same cap here the hand visibly overflowed past 10 during
     the replay and then snapped back as combat ended (owner report 2026-07-27). Same first-N rule as the
     reducer, so the cards that materialise are exactly the ones that survive the commit — and a hand that is
     already full shows (and coalesces) nothing at all for the rest of the round. */
  const handRoom = Math.max(0, CONFIG.handMax - run.hand.length);
  /* The hand size End of Turn STARTED with. Arrivals are measured against it, so the preview count can be
     DERIVED rather than cleared in a callback that races the commit — see `visibleHandPreviews`, and player
     report bb5195d5 (the hand briefly showing twice the granted cards). Captured when the preview list first
     becomes non-empty, which is the beat the projection lands. */
  const eotHandBaseRef = useSwapRef(0, swapped);
  if (eotGrants.length === 0) eotHandBaseRef.current = run.hand.length;
  const handPreviews = useMemo(
    () => {
      // COMBAT grants keep the old behaviour: they commit one at a time as the replay plays, so there is no
      // batch commit to race and no baseline to measure against.
      if (inCombat && !run.combatSettled) {
        return replay.handGrantsShown.filter((id) => !!CARD_INDEX[id]).slice(0, handRoom);
      }
      return visibleHandPreviews({
        previews: eotGrants.filter((id) => !!CARD_INDEX[id]),
        baseHandSize: eotHandBaseRef.current,
        handSize: run.hand.length,
        room: handRoom,
      });
    },
    [inCombat, run.combatSettled, replay.handGrantsShown, eotGrants, handRoom, run.hand.length],
  );

  /* In-combat grants (Deathrattle / Rally / Avenge / quest) and End-of-Turn grants alike. The hand visibly
     grows as each one arrives, so the card materialises out of arcane dust RIGHT THERE, identical to a
     shop-phase conjure.

     It used to coalesce on the mid-screen "To your hand" flyer instead, which played as a materialise in
     the middle of the screen, then the card warping into hand a beat later, then a THIRD appearance as the
     settle-side coalesce re-fired on the real card (owner report 2026-07-27). The flyer keeps its labelled
     announcement; the coalesce belongs where the card lands.

     Preview grants are the only cards in the hand row with no `data-uid`, which is how they're addressed;
     the index is tracked so a batch that reveals several at once (a Skipped replay) materialises each of
     them exactly once. The list emptying just resets the index, so it re-arms for the next fight/turn. */
  const pickedKeys = useMemo(() => pickedGrants(replay.replayEvents, (i) => inHandRange(i, replay.ownHand)), [replay.replayEvents, replay.ownHand]);
  const aleKeys = useMemo(() => aleGrants(replay.replayEvents, (i) => inHandRange(i, replay.ownHand)), [replay.replayEvents, replay.ownHand]);
  useLayoutEffect(() => {
    const prev = grantsShownRef.current;
    grantsShownRef.current = handPreviews.length;
    if (handPreviews.length <= prev) return;
    const els = document.querySelectorAll<HTMLElement>('.row.hand > .card:not([data-uid])');
    for (let i = prev; i < handPreviews.length; i++) {
      const el = els[i];
      if (!el) continue;   // committed in the same commit — the settle-side coalesce covers it instead
      if (el.offsetWidth > 0) {
        // One Picky Dragon picked flies out of its type card (R-PICKY-SAME-AGAIN-01).
        const key = inCombat ? pickedKeys.get(i) : undefined;
        // …and one a Reinforcing Ale gave jumps up off the table (R-FX-REINFORCING-ALE-01).
        const ale = inCombat ? aleKeys.get(i) : undefined;
        if (!(key ? expectPick(key, el, useGame.getState().combatSpeed) : ale ? expectCard(ale, el, useGame.getState().combatSpeed) : !inCombat && (claimPick('eot:', el) || claimCard(handPreviews[i]!, el)))) formCard(el);
        grantPlayedRef.current.push(handPreviews[i]!);   // so it doesn't materialise again as it commits
      }
    }
  }, [handPreviews, inCombat, run.combatSettled, pickedKeys, aleKeys]);

  // Hand reorder (drag a hand card sideways): the GSAP Flip state captured at drop, glided by a dedicated
  // layout effect. Separate from the warband/shop FLIP above — the hand's translateY tuck breaks the manual
  // x-tween that path uses, so Flip.from (which preserves the full transform) drives the hand instead.
  const handReorderFlipRef = useSwapRef<StageFlipState | null>(null, swapped);
  // Set true for the ONE commit in which the reorder-Flip above handles a drag-reorder, so the make-room
  // `--hand-glide` effect stands down that commit. Both effects key off `handOrderKey` and would otherwise BOTH
  // fire on a reorder (the drag is already null by the layout phase, so `--hand-glide`'s drag guard misses),
  // re-sliding the neighbours a whole slot on top of the Flip — the "the slide repeats after I let go" bug.
  const reorderGlidedRef = useSwapRef(false, swapped);
  // Each hand card's LAYOUT x (offsetLeft) as of the previous commit — the make-room glide's "from". Layout,
  // not a rect, so no transform (hover zoom, drag slide, live glide) can ever leak into it.
  const handLeftsRef = useSwapRef<Map<string, number>>(new Map(), swapped);
  // Prior-frame left edges (uid → x) of every flipping card, for the commit-branch manual FLIP (a SELL /
  // effect reposition glides survivors from here → their new slot; symmetric where GSAP Flip was not).
  // Keyed by the row composition it was taken under (`CommitSweep`), so a commit that changed no row never diffs
  // against it (owner 2026-09-24: casting Growth slid the whole warband, `commitFlip.ts`).
  const commitRectsRef = useSwapRef<CommitSweep | null>(null, swapped);
  // Set true when a hand card is just PLAYED onto the board, so the next FLIP commit SNAPS instead of running
  // GSAP. A played card is a NEW element entering the flex row: GSAP Flip doesn't take it out of flow, so it
  // fights the reflow (siblings close, then the new card shoves them back open = a jolt). The neighbours are
  // already parted to their final spots by the drag, so we let the card just pop in (CSS `popin`) and hold.
  const handPlaySnapRef = useSwapRef(false, swapped);
  // Neighbours' visual left-edges captured at the instant of a hand-play drop (before the row reflows), so the
  // commit can FLIP each one from exactly where it sat to its final slot — no teleport if the release point
  // outran the rAF-throttled live preview (the "land it far over and a card jumps" bug).
  const handFlipRef = useSwapRef<Map<string, number> | null>(null, swapped);
  // Which row (warband or tavern) the captured `handFlipRef` rects belong to — so the commit FLIPs the right
  // row. A board/hand drop targets the warband; a shop-offer reorder targets the tavern.
  const handFlipSelRef = useSwapRef<string | null>(null, swapped);
  // The Y (viewport px) below which releasing a dragged HAND minion cancels back to hand instead of playing —
  // the "minimum play height". Measured once per drag (see the drag effect); Infinity until then = play anywhere.
  const playFloorRef = useSwapRef(Infinity, swapped);
  // A SPELL arms on its own, LOWER line (closer to the hand) than a minion's play floor — so casting doesn't
  // need a long drag up. Set alongside playFloor from the live `spellLine` knob. Fallback = playFloor.
  const spellFloorRef = useSwapRef(Infinity, swapped);
  // A hand MINION's COMMIT line (R-PLAYLINE-01): the warband makes room at `playFloorRef`, but a release only
  // PLAYS the card above this (higher) line; between the two it goes back to hand. From the `playCommitLine` knob.
  const commitFloorRef = useSwapRef(Infinity, swapped);
  // Where a hand MINION reorders the hand (R-HAND-REORDER-MINION-01): the hand's own top edge, clamped between the
  // commit and react lines (`handDragLines().minionReorder`). Measured once per drag with the other lines.
  const minionReorderFloorRef = useSwapRef(Infinity, swapped);
  /** `castAimRef` mirrors the move flush's `castingSpell` / `castTargetUid` so the same flush can keep the
   *  spell aim line exact every frame. `defId` picks the aim EFFECT for this cast: a Ruby dragged from hand plays
   *  `ruby-target`; everything else leaves it undefined so `setAimLine` uses its default (`spell-target`).
   *  (The exact pointer position is `dragStore.pos`; the floating card, its weighted-drag rAF and the aim-line
   *  effect live in `DragOverlay` — perf 2026-09-17.) */
  const castAimRef = useSwapRef<{ casting: boolean; onTarget: boolean; defId?: string }>({ casting: false, onTarget: false }, swapped);
  /** The drag session's entry + exit (see `startDragSession`): `onCardPointerDown` starts one through the ref
   *  (always the latest render's closure), `endSessionRef` tears the live one down (drop, snap-back, unmount),
   *  `dragSessionSeq` tokens each session so a stale timer cannot end its successor. */
  const startDragSessionRef = useRef<(drag: DragState, touch: boolean) => void>(() => {});
  const endSessionRef = useRef<(() => void) | null>(null);
  const dragSessionSeq = useRef(0);
  /** The last card let go, for the stray-press check on the next press (R-STRAY-PRESS-SELL-01). */
  const lastDropRef = useRef<LastDrop | null>(null);
  /** The latest `applyDrop` (a per-render closure) for the session's drop handler — the `runRef` pattern. */
  const applyDropRef = useRef<(d: DragState, zone: Zone | null, x: number, y: number) => boolean | 'refused'>(() => false);
  // Cached board/shop card rects for spell targeting — populated at drag-start (the board is static
  // during a spell drag: a spell doesn't open an insertion gap), so boardUidAt/shopUidAt hit-test
  // arithmetic instead of calling elementFromPoint every frame. Null outside a spell drag.
  const targetRectsRef = useSwapRef<{ board: { uid: string; r: DOMRect }[]; shop: { uid: string; r: DOMRect }[] } | null>(null, swapped);
  // Cached warband/shop insertion slots (resting left + width per card), populated at drag-start. The row
  // CONTAINERS don't move during a drag — only the cards shift (via GSAP Flip) — so the insertion index can
  // be counted against the cached resting midpoints instead of calling getBoundingClientRect on every card
  // every frame. That live read was the last drag path still forcing a synchronous reflow per frame (a
  // read-after-Flip-write thrash); arithmetic against the cache removes it. Null outside a drag.
  const duosMateRectRef = useSwapRef<DOMRect | null>(null, swapped);
  const insertRectsRef = useSwapRef<{ warband: { uid: string; left: number; width: number }[]; shop: { uid: string; left: number; width: number }[]; hand: { uid: string; left: number; width: number }[] } | null>(null, swapped);
  // Hand cards OVERLAP (negative margin), so their slot spacing isn't the card width — measured once per drag
  // (consecutive cached lefts) into `dragStore.handSlotW`; the hand row multiplies its per-card slot offset by it.
  // Last frame's reorder gap index (warband / shop). A reorder swap must trigger against each neighbour's
  // CURRENT (shifted) position, and that depends on where the gap currently is — hence we carry it frame to
  // frame. -1 = not reordering yet (falls back to the dragged card's home slot).
  const prevWarbandGapRef = useSwapRef(-1, swapped);
  const prevShopGapRef = useSwapRef(-1, swapped);
  const prevHandGapRef = useSwapRef(-1, swapped);
  /**
   * WATCHING, not playing (owner report 2026-08-30: *"the buttons in game like end turn, freeze, and refresh
   * etc should not be clickable as a viewer in a replay ... it looks weird and causes bugs"*).
   *
   * The reducer was already safe — `dispatch` swallows every action while `replaying` — so nothing a viewer
   * clicked ever changed the run. What still happened was all the PRESENTATION around the click: the button
   * pressed and played its sound, a card started a drag, the hero power armed and waited for a target that
   * would never resolve. A control that depresses and does nothing reads as broken, and an armed hero power
   * with no way to fire it is the "bug" in the report.
   *
   * So the board goes inert as a whole (a `viewing` class, see `.app.viewing` in styles.css) rather than
   * `disabled` being threaded through two dozen controls — one gate cannot be forgotten by the next control
   * somebody adds. HOVER is deliberately left alive: reading a card mid-replay is the point of watching one.
   */
  // A Versus SPECTATOR watches the same way (`replaying` with no replay session, versus/spectate.ts).
  const viewing = useGame((st) => !!st.replaySession || st.replaying);

  const timeUp = useTurnTimeUp(); // turn timer expired: lock everything but End Turn (flips once/turn — see turnClock)

  // TIMER-0 CRASH SNAPSHOT (owner ask 2026-08-24). The autosave only writes at PHASE boundaries; a run sitting
  // at 0 seconds is mid-recruit with the board LOCKED, no boundary crossed, so a CRASH there (not a graceful
  // quit, which `flushSave` already covers on tab-hide/close) would resume from the previous round and lose
  // this round's shopping. Flushing the exact locked board the instant the timer expires closes that gap.
  // `timeUp` flips once per turn, so this fires at most once a round — well off the per-action hitch path.
  // Recruit-only: during combat the clock is irrelevant and the run is mid-replay.
  useEffect(() => {
    if (timeUp && !inCombat && !run.sandbox) useGame.getState().flushSave();
  }, [timeUp, inCombat, run.sandbox]);
  // An ARMED hero power / Equipment at 0:00 is dropped (R-TIMER-LOCK-01): the reducer would refuse the pick anyway,
  // so leaving the aim line up would only invite a click that does nothing.
  useEffect(() => {
    if (!timeUp || inCombat) return;
    const g = useGame.getState();
    if (g.heroArmed) g.armHero();
    if (g.equipArmed) g.armEquipment();
  }, [timeUp, inCombat]);

  const zoneAt = (x: number, y: number): Zone | null => {
    const el = elementBelowVeil(x, y)?.closest('[data-zone]'); // the drag's cursor veil is up while this runs
    return (el?.getAttribute('data-zone') as Zone) ?? null;
  };
  const hitCachedUid = (cards: { uid: string; r: DOMRect }[], x: number, y: number): string | null => {
    for (const { uid, r } of cards) if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) return uid;
    return null;
  };
  /** The uid of the board minion under a point (for spell / battlecry targeting), or null. */
  const boardUidAt = (x: number, y: number): string | null => {
    const cached = targetRectsRef.current;
    if (cached) return hitCachedUid(cached.board, x, y);
    const el = elementAtPoint(x, y)?.closest('[data-zone="warband"] .row .card[data-uid]');
    return el?.getAttribute('data-uid') ?? null;
  };
  /** The uid of the tavern minion offer under a point (for `any` spell targeting — e.g. Shatter onto an
   *  offer to buff it pre-buy), or null. Excludes the pinned spell offer. */
  const shopUidAt = (x: number, y: number): string | null => {
    const cached = targetRectsRef.current;
    if (cached) return hitCachedUid(cached.shop, x, y);
    const el = elementAtPoint(x, y)?.closest(`[data-zone="tavern"] .card[data-uid]:not(.spellcard)${SB_FOE_EXCLUDE}`);
    return el?.getAttribute('data-uid') ?? null;
  };
  /** The STARFORM offer under a point, or null — the one offer a friendly Celestial-aimed spell (Star Crash) may
   *  land on. The per-drag cache already holds only the token for such a drag; the fallback re-checks the run. */
  const starformUidAt = (x: number, y: number): string | null => {
    const uid = shopUidAt(x, y);
    return uid && run.shop.find((o) => o.uid === uid)?.starform ? uid : null;
  };
  // Insertion index in the warband, from the pointer's x against the cards' centres: `indexFromSlots` /
  // `reorderIndexFromSlots` (dragDecision.ts) count the cached slot midpoints. Both sides are SCREEN px (the
  // cached rects and the pointer), so the count is the same at any stage scale.
  const warbandIndexAt = (x: number, excludeUid?: string): number => {
    const cached = insertRectsRef.current;
    if (cached)
      return excludeUid
        ? reorderIndexFromSlots(cached.warband, x, excludeUid, prevWarbandGapRef.current)
        : indexFromSlots(cached.warband, x);
    const cards = [...document.querySelectorAll<HTMLElement>('[data-zone="warband"] .row .card[data-uid]')];
    let i = 0;
    for (const c of cards) {
      if (c.getAttribute('data-uid') === excludeUid) continue;
      const r = readRect(c);
      if (x > r.left + r.width * INSERT_FRAC) i++;
    }
    return i;
  };
  // Insertion index among the shop's *minion* offers (the spell stays pinned at the end).
  const shopIndexAt = (x: number, excludeUid?: string): number => {
    const cached = insertRectsRef.current;
    if (cached)
      return excludeUid
        ? reorderIndexFromSlots(cached.shop, x, excludeUid, prevShopGapRef.current)
        : indexFromSlots(cached.shop, x);
    const cards = [...document.querySelectorAll<HTMLElement>('[data-zone="tavern"] .row .card[data-uid]')].filter(
      (c) => c.getAttribute('data-uid') !== run.spell?.uid,
    );
    let i = 0;
    for (const c of cards) {
      if (c.getAttribute('data-uid') === excludeUid) continue;
      const r = readRect(c);
      if (x > r.left + r.width * INSERT_FRAC) i++;
    }
    return i;
  };
  // Insertion index in the HAND from the drag x (for reordering) — counts cached slot midpoints the cursor
  // passed (against the live gap, so swaps trigger symmetrically), excluding the dragged card. Result is the
  // index in the post-removal array (matches the reducer's splice). Mirrors shopIndexAt.
  const handIndexAt = (x: number, excludeUid?: string): number => {
    const cached = insertRectsRef.current;
    if (cached?.hand)
      return excludeUid
        ? reorderIndexFromSlots(cached.hand, x, excludeUid, prevHandGapRef.current)
        : indexFromSlots(cached.hand, x);
    const cards = [...document.querySelectorAll<HTMLElement>('.row.hand .card[data-uid]')];
    let i = 0;
    for (const c of cards) {
      if (c.getAttribute('data-uid') === excludeUid) continue;
      const r = readRect(c);
      if (x > r.left + r.width * INSERT_FRAC) i++;
    }
    return i;
  };

  // Stable per-card view objects, keyed by uid. Recompute only when the underlying run data
  // changes — during a drag nothing dispatches, so `run.*` refs are stable and these stay
  // cached, which is what lets the memoized Card skip re-render on every pointermove.
  // Heckbinder's Fodder aura is LIVE (it applies while the card is on board), so it sits OUTSIDE the
  // permanent `run.cardBuffs` enchant map. The sim folds the two together in `cardBuff()`, but the UI was
  // passing the RAW map straight through — so a Fodder card whose only buff came from Heckbinder displayed
  // its base stats with no highlight (owner report). Rebuild the map through `cardBuff()` itself rather than
  // re-deriving the aura here, so the display can't drift from what the card is actually created with.
  // Perf (audit 2026-08-06): the Fodder-card id list is a constant of the card corpus — computed once at
  // module scope (see FODDER_CARD_IDS) instead of walking the whole CARD_INDEX (an Object.values allocation
  // over every card in the game) inside this memo. And the memo keys on the two run fields it actually
  // reads — cardBuffs (the enchant map) and board (what Heckbinder's live aura derives from) — not the whole
  // `run`, which has a fresh identity after EVERY action and forced this to recompute on each buy/roll/sell.
  const cardBuffsLive = useMemo(() => {
    const out: Record<string, { attack: number; health: number }> = { ...(run.cardBuffs ?? {}) };
    for (const id of FODDER_CARD_IDS) {
      const b = cardBuff(run, id);
      if (b.attack !== 0 || b.health !== 0) out[id] = b;
    }
    return out;
    // (deps are exact: cardBuff(run, id) reads only state.cardBuffs + state.board — verified in recruit.ts)
  }, [run.cardBuffs, run.board]);

  // Value-stability caches (perf, fix #1): the reducer `structuredClone`s the run every dispatch, so these
  // view memos rebuild fresh objects for EVERY card each action — defeating `Card`'s memo, so all cards
  // re-render on every buy/play/sell/roll. Each cache holds the previous render's view objects; the
  // `stabilize*` helpers reuse an object when its displayed content is unchanged, restoring the memo bailout so
  // only the card that actually changed re-renders. The returned map IS the next cache (current uids only, no
  // leak). See `cardViewEqual.ts`.
  // (Both): every offer surface reads the run flags through `liveOptsFromRun` (`chooseBothState: chooseBothStateOf(run)`),
  // the ONE builder, so a Shop row offer, the spell slot and Discover cannot disagree (owner report 2026-08-28).
  /* THE SHOP ROW, WITH LASSOED OFFERS STILL IN IT. A stolen offer is gone from `run.shop`, so every downstream
     read — the view builder, `displayShop`, `rowsKey`/`flipKey`, the drag's home-slot order — would drop it the
     instant the reducer resolved. Folding the holds back in HERE, above the view memo, is what lets the held
     card render as its real self (the view builder only ever sees offers) instead of an invisible placeholder
     like a consumed slot.

     REVERSE order on re-insertion: each record's `index` was taken against the row as it stood when THAT steal
     spliced, so the later (smaller) row is rebuilt first and the earlier indices then land correctly. */
  const shopWithHolds = useMemo(
    () => foldShopRefills(foldLassoHolds(shopRow, lassoHolds) as ShopCard[], eotRefills),
    [shopRow, lassoHolds, eotRefills],
  );
  // A Start of Turn buff on a Shop minion is held off its number until its beat, as a board minion's is (R-SHOP-STIR-01).
  const shopNumbers = useMemo(() => {
    const held = sotHeld ? run.shop.filter((o) => sotHeld[o.uid]) : [];
    return held.length ? { ...(eotShopStats ?? {}), ...Object.fromEntries(held.map((o) => [o.uid, { attack: -sotHeld![o.uid]!.attack, health: -sotHeld![o.uid]!.health }])) } : eotShopStats;
  }, [sotHeld, run.shop, eotShopStats]);
  const shopViewCache = useSwapRef(new Map<string, ShopViewCacheEntry<CardView>>(), swapped); // per-offer signature memo — see shopViewCache.ts
  const spellViewCache = useSwapRef<CardView | null>(null, swapped);
  const refViewCache = useSwapRef(new Map<string, CardView[]>(), swapped);
  const boardViewCache = useSwapRef(new Map<string, CardView>(), swapped);
  const handViewCache = useSwapRef(new Map<string, CardView>(), swapped);
  const shopViews = useMemo(
    // The spell-display opts (cost mod + bonuses) ride along too, so Spell Cart's spell offers in the minion
    // row read their right cost + value, like the spell slot.
    // PER-OFFER MEMO (perf 2026-09-17): each offer's view is keyed on a signature of the offer + the opts it is
    // built with, so a dispatch that left four of five offers untouched builds one view, not five — see
    // `shopViewCache.ts`. `stabilizeView` still value-compares a rebuilt view against its predecessor.
    () => perfMonitor.measure('view:shop', () => {
      // ONE opts builder for every Shop offer (`shopOfferOpts`), the spell slot included; the live-text half is built once
      // per rebuild and shared across the row.
      const base = liveOptsFromRun(run);
      const optsFor = (o: ShopCard): ShopViewOpts => shopOfferOpts(run, o, { cardBuffsLive, eotShopStats: shopNumbers }, base);
      const built = buildShopViews(shopWithHolds, optsFor, (o, opts) => shopView(o, opts), shopViewCache.current, (fresh, prev) => stabilizeView(fresh, prev) ?? fresh);
      shopViewCache.current = built.cache;
      return built.views;
    }),
    // DEP COMPLETENESS (owner report 2026-08-19: an Imp Overseer's live "(X/Y)" froze). Nine values were READ
    // above but missing here — `impBuff` (the Imp Aura the summoned-Imp stats print), `rubyCasts`,
    // `growthBonus`, `frontToBackBonusH`, the three spell-name ids, `cadenceMinionOff` and `tier`. In ordinary
    // play the omission is MASKED: the reducer `structuredClone`s the run every action, so `run.shop`'s
    // identity changes and this memo rebuilds anyway. It only bites when one of these moves while the shop
    // identity does not — which is exactly what a live-verified repro showed (board read the new Imp stats,
    // the shop row stayed on the old ones). Listing them makes the memo honest rather than relying on that
    // incidental rebuild; `stabilizeViewMap` keeps the `Card` bailout, so the added deps cost nothing when the
    // rendered content is unchanged.
    // DEP COMPLETENESS BY CONSTRUCTION (2026-10-14): `shopOfferOpts` reads the run broadly (it is the same builder the
    // spell slot and Discover use), so the memo keys on `run` itself; `buildShopViews`' per-offer signature keeps an
    // unchanged offer's view (and its `Card` memo) when the rebuild finds nothing new.
    [shopWithHolds, run, cardBuffsLive, shopNumbers],
  );
  const spellView = useMemo(
    () => {
      const fresh = shopSpell ? shopView(shopSpell, shopOfferOpts(run, shopSpell, { cardBuffsLive, eotShopStats })) : null; // the SAME opts as the row (Lantern Light read base here: R-TEXT-SURFACES-01)
      spellViewCache.current = stabilizeView(fresh, spellViewCache.current);
      return spellViewCache.current;
    },
    [run, shopSpell, cardBuffsLive, eotShopStats],
  );
  // Smart Refreshes' warble (refreshWarble.ts): the views of the offers a helpful Refresh changed, as they were drawn.
  const wasN = run.helpfulRefresh?.was ? run.helpfulRefresh.shown?.n : undefined;
  const wasViews = useMemo(() => {
    const was = wasN === undefined ? undefined : run.helpfulRefresh?.was;
    if (!was || !warbles(run.helpfulRefresh)) return undefined;
    const base = liveOptsFromRun(run);
    return new Map(was.map((o) => [o.uid, { card: o, view: shopView(o, shopOfferOpts(run, o, { cardBuffsLive, eotShopStats: shopNumbers }, base)) }]));
    // Once per helpful Refresh: they are on screen for under half a second.
  }, [wasN]);
  // Per-card referenced-card popups (uid → the cards it references). Stable across a drag (only
  // recomputes when the board / shop / hand or the Fodder buff changes), so it preserves the memo.
  const refViewsByUid = useMemo(() => {
    const m = new Map<string, CardView[]>();
    // The hover popup's referenced spells print through the one live chain (R-TEXT-SURFACES-01).
    const refLive: ShopViewOpts = { ...liveOptsFromRun(run), cardBuffs: cardBuffsLive };
    const add = (uid: string, cardId: string, owner?: { buffs?: { source: string; attack: number; health: number }[]; golden?: boolean; boardFirstSpellId?: string; minionQuestRolled?: MinionQuestDef }): void => {
      // The manual map first (Fodder/Imp cards whose references aren't effect params — e.g. Feed *consumes*
      // Fodder), then every card the effects actually name (summoned tokens, granted/transformed cards) so ANY
      // card that mentions another in its text surfaces it. De-duped, manual order wins.
      // The manual map + every effect-named card + the derived Ruby rule — ONE rule, shared with the Compendium
      // (`cardRefs.ts`), so a card previews the same things in the shop and in the book.
      // Then the spell it would cast or copy right now, when it remembers one (R-TEXT-NEXT-SPELL-01).
      const refs = [...new Set([...relatedCardIds(cardId, rolledFormOf(owner?.minionQuestRolled)), ...nextSpellIdsForCard(run, cardId, owner?.boardFirstSpellId)])];
      const spellLive = { a: spellBonus, h: spellBonusH, ftb: ftbBonus, ftbH: ftbBonusH, goldSpent: countedGoldSpentThisTurn(run), goldPouchValue: run.goldPouchValue, tier: run.tier, growthBonus: run.growthBonus, anySpellsThisTurn: anySpellsCastThisTurn(run), spellsCast: run.spellsCast, rubyCasts: run.rubyCasts, whisperImprove: run.whisperImprove, carnivalCoin: carnivalCoinLive(run) };
      // `cardBuffsLive`, NOT `run.cardBuffs` — the raw map holds only the PERMANENT enchants, so a Fodder
      // token previewed here printed 3/3 while the shop card next to it showed 6/6, dropping Heckbinder's
      // live `fodderAura` (owner report 2026-07-21). Every surface that prints a buffed stat routes through
      // `cardBuff()`; this popup was the last raw reader.
      const or = owner?.buffs?.find((b) => b.source === 'Ruby');
      const ownerRuby = { attack: or?.attack ?? 0, health: or?.health ?? 0, golden: owner?.golden };
      const pool = relatedPickOneIds(cardId);
      const equipment = equipmentViewsFor(cardId, owner?.golden, run); // the Equipment an Equip minion gives, first
      if (equipment.length || refs.length || pool.length) m.set(uid, [...equipment, ...refs.map((id) => tokenRefView(id, cardBuffsLive, run.impBuff, spellLive, run.rubyBonus, ownerRuby, run.clueBonus, run.starCrashBonus, refLive)), ...pool.map((id) => ({ ...tokenRefView(id, cardBuffsLive, run.impBuff, spellLive, run.rubyBonus, ownerRuby, run.clueBonus, run.starCrashBonus, refLive), refPick: true }))]);
    };
    for (const c of run.board) add(c.uid, c.cardId, c);
    for (const c of run.hand) add(c.uid, c.cardId, c);
    // A Displacement-HELD offer owns its stashed body's Rubies PLUS the ones it accrued in the Shop — the same
    // ledger the row and the restore read (`heldOfferLedger`), so the Gemheart Golem preview sizes off both.
    for (const o of shopRow) add(o.uid, o.cardId, o.held ? heldOfferLedger(o, run.cardBuffs?.[o.cardId]) : o);
    refViewCache.current = stabilizeRefMap(m, refViewCache.current); // reuse unchanged ref-popup arrays (memo bailout)
    return refViewCache.current;
  }, [run, shopRow, cardBuffsLive]); // `refLive` reads the run broadly: keyed on it whole (`stabilizeRefMap` keeps unchanged popups)
  // During the End-of-Turn animation the board shows each minion's per-proc stats (`eotAnimStats`),
  // so the numbers visibly tick up as each effect fires; otherwise the real stats.
  // Frank × Ancient of Fortune's "Sells for N Gold." line: only what `sellValueOf` reads (the picked Ancient, not the
  // whole meter state, so a meter tick does not rebuild every view).
  // `heroId` here is the PAIRING's hero (the power held in slot 0), so a shifted-away pairing stops printing
  // (R-HERO-POWER-REPLACED-02).
  const pairingHeroId = ancientPairingHeroId(run);
  const sellState = useMemo(
    () => ({ runeBartering: run.runeBartering, runeStacks: run.runeStacks, ancientsEnabled: run.ancientsEnabled, heroId: pairingHeroId, ancients: run.ancients?.picked ? ({ picked: run.ancients.picked } as RunState['ancients']) : undefined, sellBonusWindow: run.sellBonusWindow }),
    [run.runeBartering, run.runeStacks, run.ancientsEnabled, pairingHeroId, run.ancients?.picked, run.sellBonusWindow],
  );
  const live = useMemo(
    () => handLiveOf(run, cardBuffsLive, sellState),
    // `run.board` is a dep because `topTribe` is derived from it — without it the memo held the stale tribe
    // (and the stale spell names) until some other dep happened to move (audit find, live-verified 2026-07-31).
    // `cardBuffsLive` is the value actually consumed (not raw `run.cardBuffs`) — listing it explicitly was an
    // audit find 2026-08-06: coverage was previously incidental via the board dep.
    [run.ancientsEnabled, run.ancients?.picked, run.ancients?.jugglerCoinBonus?.attack, run.ancients?.jugglerCoinBonus?.health /* carnivalCoinLive */, run.whisperImprove, run.cardTribes, run.growthBonus, run.questFlags?.runeGrimToast, run.questFlags?.runeUnity, run.undeadAttackBonus, run.undeadHealthBonus, run.undeadBuyAtk, run.soulsmanGold, run.nextSpellBonus, cardBuffsLive, run.goldSpentThisTurn, run.goldSpent, run.goldSpentExtraThisTurn, run.goldSpentExtra, run.goldPouchValue, run.playedThisTurn, run.squirlScoutBuff, run.fxScoutPreview, run.conductorBuff, run.fxConductorPreview, run.orchestralImproves, run.fxOrchestralPreview, run.alesCastThisTurn, run.shopSpellBuys, run.wave, run.lastSpellCastId, run.firstSpellThisTurnId, run.lastSpellThisTurnId, run.shopSpellsThisTurn, run.board, ftbBonusH, run.runeMastery, run.runeStacks, run.rubyBonus, run.grimoireMult, run.questFlags?.runeMammoth, run.runeMatriarch, run.runeBrokerage, run.questFlags?.runeLivingTreasure, run.questFlags?.runeDeepBond, run.questFlags?.runeUninvitedGuests, run.spellBonus, run.fxSpellPowerPreview, run.runeFacetwright, run.runeUnbrokenVein, run.impBuff, sellState],
  );
  // The board as RENDERED during End-of-Turn playback: the real board, plus any minion summoned this beat
  // (Moira re-firing a summoner) injected as a synthetic card, plus keywords granted this beat overlaid so the
  // pip shows on the beat. GUARDED: with nothing projected this is `run.board` by identity, so normal play (and
  // the memo below) is byte-identical — the injection only activates during an EoT that summons / grants a kw.
  /**
   * THE CHOOSE ONE PREVIEW (owner ask 2026-08-31): *"when a choose one minion is played on board, they should
   * remain on board as the choose one options are presented. if the player then cancels … the card should be
   * removed from the board and coalesce back in hand."*
   *
   * PRESENTATION ONLY — the reducer's deferral is untouched. That matters more than it looks: the 2026-08-28
   * ruling (a Choose One play commits nothing until the branch is picked) is what makes a cancel a true no-op
   * and what keeps every consequence firing once, in order, on the replayed play. Reversing it would mean the
   * minion really lands and a cancel has to un-land it — and REPLAYS record action sequences, so old
   * recordings would replay `play` → `chooseOne` against different intermediate state.
   *
   * So the body is shown where it is going, not put there: spliced into the rendered board at the slot the
   * player dropped it on (`chooseOne.toIndex`), and hidden from hand for as long as the prompt is open. Cancel
   * simply stops previewing, and the card is in hand because it never left.
   */
  /**
   * THE COALESCE (owner ask 2026-08-31): a cancelled Choose One minion glides from the board slot it was
   * previewing back into the hand, rather than blinking between the two.
   *
   * GSAP Flip, the same tool the hand's own reorder uses — and it works across containers precisely because
   * the card carries a stable `data-flip-id`. The capture has to happen BEFORE React commits the change, so
   * it is taken in the cancel HANDLER (not a layout effect, which runs after the DOM has already moved) and
   * replayed by the effect below once the card is back in its hand slot.
   */
  const coalesceRef = useSwapRef<ReturnType<typeof Flip.getState> | null>(null, swapped);
  const captureCoalesce = useCallback((): void => {
    const uid = chooseOneHeldSlot(useGame.getState().run)?.uid;
    if (!uid) return;
    const el = document.querySelector<HTMLElement>(`.row.board .card[data-uid="${CSS.escape(uid)}"]`)
      ?? document.querySelector<HTMLElement>(`.card[data-uid="${CSS.escape(uid)}"]`);
    coalesceRef.current = el ? Flip.getState(el) : null;
  }, []);
  useLayoutEffect(() => {
    const st = coalesceRef.current;
    if (!st || chooseOneHeld) return;   // still open — the capture is for the frame it CLOSES
    coalesceRef.current = null;
    withoutFlipBodyLock(() => Flip.from(st, { duration: getFlipConfig().commitMs / 1000, ease: 'power2.out', absolute: true }));
  }, [chooseOneHeld]);

  const chooseOnePreview = useMemo<{ card: BoardCard; at: number } | null>(() => {
    const held = chooseOneHeld;                              // a spell takes no slot; an Equipment has no card
    if (!held) return null;
    const card = run.hand.find((c) => c.uid === held.uid);
    if (!card) return null;
    return { card, at: Math.max(0, Math.min(held.toIndex ?? run.board.length, run.board.length)) };
  }, [chooseOneHeld, run.hand, run.board.length]);

  const displayBoard = useMemo<BoardCard[]>(() => {
    // A body a Start-of-Turn beat summons stays off the row until its beat lands it (R-SOT-BEAT-01).
    const sotOff = sotHolds.board;
    // …and a golden whose Start-of-Turn gild is parked (a full hand puts it on the board; R-SOT-GILD-01).
    const gildOff = gildHold ? new Set(gildHold.map((g) => g.uid)) : null;
    // …and a card a Quest's reward overflowed onto the board waits for the Quest beat to end (`questRewardHeld`).
    const questOff = questRewardHeld.board;
    const board = sotOff?.size || gildOff?.size || questOff.size ? run.board.filter((c) => !sotOff?.has(c.uid) && !gildOff?.has(c.uid) && !questOff.has(c.uid)) : run.board;
    if (chooseOnePreview) {
      const out = [...board];
      out.splice(Math.min(chooseOnePreview.at, out.length), 0, chooseOnePreview.card);
      return out;
    }
    if (!eotSummons.length && !eotKeywords.size && !eotTransforms.size && !questEvolveHold.size && !questEvolveKw.size && !eotQuestPaid.size && !eotQuestTally.size && !eotCastTally.size) return board;
    const withKw = board.map((mRun) => {
      const m0 = withCastTally(withQuestTally(mRun, eotQuestTally), eotCastTally); // a Quest tally an End of Turn beat moved (R-MINIONQUEST-TALLY-02)
      // A QUEST EVOLVE whose swap has not played yet: the card it WAS, Quest paid, until the evolve's swap beat.
      const heldFrom = questEvolveHold.get(m0.uid);
      const heldDef = heldFrom && heldFrom !== m0.cardId ? CARD_INDEX[heldFrom] : undefined;
      const paidGoal = !heldDef && eotQuestPaid.has(m0.uid) ? minionQuestDefOf(CARD_INDEX[m0.cardId], m0)?.goal.count : undefined;
      // ...and the keywords that evolve added wait for its landing (its old keywords stay as they were).
      const kwHeld = questEvolveKw.get(m0.uid);
      const m1: BoardCard = kwHeld ? { ...m0, keywords: m0.keywords.filter((k) => !kwHeld.includes(k)) } : m0;
      const m: BoardCard = heldDef
        ? { ...m1, cardId: heldDef.id, tribe: heldDef.tribe, minionQuestOwner: m0.uid, minionQuestProgress: heldDef.quest?.goal.count ?? 0, minionQuestDone: true }
        : paidGoal !== undefined ? { ...m1, minionQuestOwner: m1.minionQuestOwner ?? m1.uid, minionQuestProgress: paidGoal, minionQuestDone: true } : m1;
      // TRANSFORMED THIS BEAT (Skybound Ascendant): swap the identity IN PLACE, keeping the uid and slot, so
      // the new card is rendered from the frame its beat lands rather than snapping in at the commit. Stats
      // are NOT taken from the new def — `eotAnimStats` already carries the projected absolute values (the
      // base-stat change arrived as this beat's `statsChanged`), so reading them here would double-count.
      const became = eotTransforms.get(m.uid);
      const def = became && became !== m.cardId ? CARD_INDEX[became] : undefined;
      // A Quest evolve still in the air (End of Turn, `eotEvolveAloft`) wears the new face but not yet its keywords.
      const base = def ? { ...m, cardId: def.id, tribe: def.tribe, keywords: eotEvolveAloft.has(m.uid) ? m.keywords : [...new Set([...m.keywords, ...def.keywords])] as Keyword[] } : m;
      const add = eotKeywords.get(m.uid);
      if (!add || add.size === 0 || [...add].every((k) => base.keywords.includes(k as Keyword))) return base;
      return { ...base, keywords: [...new Set([...base.keywords, ...add])] as Keyword[] };
    });
    // SPLICED at each summon's committed slot (an Imp arrives ADJACENT to its summoner) rather than appended —
    // appending flashed every arrival right-most, then the commit "corrected" it (owner report 2026-08-20).
    // Summons arrive in delivery order carrying their committed board index, so sequential splices reproduce
    // the committed order; a summon without an index (legacy batch) still appends.
    const out: BoardCard[] = [...withKw];
    for (const s of eotSummons) {
      if (run.board.some((c) => c.uid === s.uid)) continue; // once committed, the real card takes over
      const def = CARD_INDEX[s.cardId];
      const ghost = { uid: s.uid, cardId: s.cardId, tribe: def?.tribe ?? 'neutral', attack: def?.attack ?? 0, health: def?.health ?? 0, keywords: [...(def?.keywords ?? [])], golden: false } as BoardCard;
      out.splice(s.index !== undefined ? Math.min(s.index, out.length) : out.length, 0, ghost);
    }
    return out;
  }, [run.board, sotHolds.board, gildHold, eotSummons, eotKeywords, eotTransforms, eotEvolveAloft, chooseOnePreview, questEvolveHold, questEvolveKw, eotQuestPaid, eotQuestTally, eotCastTally, questRewardHeld.board]);
  // `view:board` / `view:hand` (perf export): building the per-card view + live text for every board/hand card.
  // Memoized, but rebuilds whenever `run.board`/`run.hand` identity changes — i.e. every dispatch (buy/play/weld).
  // If a heavily-attached late-game board makes these dominate a fanout frame, this is where it shows.
  const boardViews = useMemo(
    () => perfMonitor.measure('view:board', () => {
      const fresh = new Map(displayBoard.map((m) => {
        const v = instView(m, run.tier, eotAnimStats?.[m.uid] ?? sotShownStats(sotHeld, m.uid, m.attack, m.health), spellBonus, spellBonusH, run.spellsThisTurn, run.deathrattlesTriggered, run.undeadAttackBonus, run.undeadHealthBonus, ftbBonus, run.wave, run.spellsCast, run.cardBuffs?.cling, run.fodderConsumedThisTurn, { ...live, onBoard: true, goldHeld: run.embers /* the Gold plate: within reach (R-TEXT-GOLD-PLATE-01) */, eotTickOverride: eotAnimTick?.[m.uid] });
        const tint = ancientRiseTint(run, m); // Ancients × Lord of the Risen (War): the Undying target's Rise is RED
        return [m.uid, tint ? { ...v, riseTint: tint } : v] as const;
      }));
      boardViewCache.current = stabilizeViewMap(fresh, boardViewCache.current);
      return boardViewCache.current;
    }),
    [displayBoard, run.ancients, run.ancientsEnabled, run.heroId, run.tier, eotAnimStats, sotHeld, eotAnimTick, spellBonus, spellBonusH, run.spellsThisTurn, run.deathrattlesTriggered, run.undeadAttackBonus, run.undeadHealthBonus, ftbBonus, run.wave, run.spellsCast, run.cardBuffs, run.fodderConsumedThisTurn, live, run.embers],
  );
  // R-HAND-02 (owner 2026-09-09): a hand card a combat effect buffs grows ON ITS BEAT. The replay's reached
  // deltas ride the same stat-override slot the End-of-Turn animation uses, on top of the run hand's stats;
  // once the fight settles the buff is in the run hand itself and the replay's map is empty again.
  const combatHandBuffs = inCombat && !run.combatSettled ? replay.handBuffsShown : null;
  const combatHandSummoned = inCombat && !run.combatSettled ? replay.handSummonedShown : null; // set 3 Spirits: greyed once a copy was summoned
  const handStatOverride = (m: BoardCard): { attack: number; health: number } | undefined => {
    const d = combatHandBuffs?.[m.uid];
    if (d) return { attack: m.attack + d.attack, health: m.health + d.health };
    return eotAnimStats?.[m.uid];
  };
  const handViews = useMemo(
    () => perfMonitor.measure('view:hand', () => {
      const shown: RunState = eotSpellA || eotSpellH ? { ...run, fxSpellPowerPreview: { attack: eotSpellA, health: eotSpellH } } : run;
      const fresh = new Map(run.hand.map((m) => [m.uid, handCardView(shown, m, live, handStatOverride(m))] as const));
      handViewCache.current = stabilizeViewMap(fresh, handViewCache.current);
      return handViewCache.current;
    }),
    // `handStatOverride` is a per-render closure over `eotAnimStats` + `combatHandBuffs`; both are listed below.
    [run.hand, run.tier, eotAnimStats, eotSpellA, eotSpellH, combatHandBuffs, spellBonus, spellBonusH, run.spellsThisTurn, run.deathrattlesTriggered, run.undeadAttackBonus, run.undeadHealthBonus, ftbBonus, run.wave, run.spellsCast, run.cardBuffs, run.fodderConsumedThisTurn, live, run.board, run.nextSpellExtraCasts, run.edictCharges, run.edictExtra],
  );
  // DUOS, THE FIGHTER VIEW (owner 2026-11-12, R-DUOS-FIGHTER-VIEW-01): "the player that is fighting should show their
  // full view, so their runes, cards in hand etc." While my TEAMMATE's board fights on my side the hand row shows THEIR
  // hand (read once as they step in, render-only: nothing in a fight can be played from a hand). Mine returns when my
  // board is the one up, and in the Shop.
  const duosMateLive = useDuosCombat((st) => st.on && st.mateLive);
  const duosHandRun = useMemo(() => (duosMateLive && inCombat ? duosMateRunNow() : null), [duosMateLive, inCombat]);
  const duosHand = useMemo(() => {
    if (!duosHandRun) return null;
    const liveOpts = handLiveOf(duosHandRun, duosHandRun.cardBuffs ?? {}, sellState);
    return {
      cards: duosHandRun.hand,
      order: duosHandRun.hand.map((c) => c.uid),
      views: new Map(duosHandRun.hand.map((m) => [m.uid, handCardView(duosHandRun, m, liveOpts)] as const)),
    };
  }, [duosHandRun, sellState]);
  // The hand row's views: a dissipating Whisper the commit already removed keeps the view it last showed.
  const handRowViews = useMemo(() => {
    if (!whisperFade || handRow.every((c) => handViews.has(c.uid))) return handViews;
    const m = new Map(handViews);
    for (const [uid, v] of whisperFade.views) if (!m.has(uid)) m.set(uid, v);
    return m;
  }, [handViews, handRow, whisperFade]);
  /** Start the Whisper dissipate for every unused Whisper in the hand row (End Turn, live or a replay's recorded one). */
  const beginWhisperDissipate = (): void => {
    const items = planWhisperDissipate(gambleHand, (id) => !!CARD_INDEX[id]?.whisper);
    if (!items.length) return;
    for (const t of whisperFadeTimersRef.current) window.clearTimeout(t);
    whisperFadeTimersRef.current = [];
    const ghosts = new Map(items.map((i) => [i.uid, gambleHand[i.index]!] as const));
    const views = new Map(items.flatMap((i) => { const v = handViews.get(i.uid); return v ? [[i.uid, v] as const] : []; }));
    setWhisperFade({ items, ghosts, views, ended: new Set() });
    for (const it of items) {
      // It burns away in its slot: a copy does, and the real card holds the slot open, unseen.
      whisperFadeTimersRef.current.push(window.setTimeout(() => {
        const card = document.querySelector<HTMLElement>(`.row.hand > .card[data-uid="${it.uid}"]`), held = holdCard(card);
        if (!card || !held) return; // nothing can be drawn: it fades (`.whisperdissipate`)
        card.style.animation = 'none';
        card.style.opacity = '0';
        burnHeld(held, 'whisper');
      }, it.delayMs));
      // Its fade is over: out of the row (the hand glides shut, `whisperGlideRef`).
      whisperFadeTimersRef.current.push(window.setTimeout(() => {
        whisperGlideRef.current = true;
        setWhisperFade((prev) => (prev ? { ...prev, ended: new Set([...prev.ended, it.uid]) } : prev));
      }, it.delayMs + WHISPER_DISSIPATE_MS));
    }
  };
  // HAND BUFF cue (owner 2026-09-15, replacing the 2026-07-23 spell-buff grow/shrink + spark blast): when ANY
  // hand card gets stronger — a minion gaining stats, or a spell / Ruby / Clue / token whose printed value
  // went up — the owner-authored `hand-buff` def plays on that card, so the player sees exactly which cards
  // a buff touched. `diffHandBuffs` owns the read: a spell's stats never change (it's a 0/1 card), its
  // printed VALUE is what moves, so value cards diff the rendered live text plus stats — every scaling source
  // at once (spell power, Front to Back's escalation, the Ruby stat line, a "next Shop spell" grant, …) without
  // enumerating them; a minion diffs its stats and fires only on a GAIN. Only cards ALREADY in hand can fire
  // it, so drawing a card never flashes. Before this a minion buffed in hand played NOTHING in the shop.
  useEffect(() => {
    const { next, changed } = diffHandBuffs(
      prevHandSigRef.current,
      [...handViews].map(([uid, v]) => ({ uid, spell: v.spell, ruby: v.ruby, text: v.text, attack: v.attack, health: v.health })),
    );
    prevHandSigRef.current = next;
    // This watcher owns SHOP-PHASE buffs only. End of Turn and mid-combat are driven from their BEATS instead
    // (the EoT beat runner below, and the `handBuff` / `sc` narration handlers in `useCombatReplay`), because
    // run state doesn't move at the moment those buffs happen — it moves at the commit, which is too late to
    // read as "this card just got stronger". (A hand MINION buffed at End of Turn is the one exception that
    // needs no presenter: the EoT projection's `handStats` ride `handStatOverride` into `handViews` on the
    // beat, while the phase is still `recruit`, so this diff sees the gain exactly when it lands.)
    //
    // That split is what fixes the double-play (owner report 2026-07-24: "cards play an additional buffed
    // animation at the end of combat if they were buffed mid-combat"). A mid-combat gain is announced once, on
    // its beat; then `settleCombat` applies the carry-back — while the phase is STILL `combat` — and the
    // printed text finally changes, which this diff would otherwise fire on a second time.
    //
    // So: fire only in steady-state recruit. Skipping the phase-FLIP renders matters too, in both directions —
    // a card's printed text can legitimately differ between phases, so diffing across a flip would flash the
    // whole hand for no buff at all. Signatures above are recorded on every render regardless, so the baseline
    // stays current and a real shop buff on the very next render fires normally.
    const phaseFlipped = handBuffPhaseRef.current !== run.phase;
    handBuffPhaseRef.current = run.phase;
    // A spell whose number spell power just raised has Edge Fire on its way (R-SPELL-EDGE-FIRE-01): one buff, one effect.
    const spellBuffed = handSpellSeqRef.current !== run.spellPowerFxSeq;
    handSpellSeqRef.current = run.spellPowerFxSeq;
    if (phaseFlipped || run.phase !== 'recruit' || eotAnimating || changed.length === 0) return;
    fireHandBuff(spellBuffed ? changed.filter((uid) => !spellScalesWithSpellPower(run.hand.find((c) => c.uid === uid)?.cardId ?? '')) : changed);
  }, [handViews, run.phase]);
  // DEV: `window.__handBuffTest()` fires the cue on every card currently in hand, so the def can be checked
  // without waiting for a real buff. It goes through the SAME `fireHandBuff` the real watcher uses.
  useEffect(() => {
    if (!import.meta.env.DEV) return undefined;
    const w = window as { __handBuffTest?: () => void };
    w.__handBuffTest = (): void => { fireHandBuff([...handViews.keys()]); };
    return () => { delete w.__handBuffTest; };
  }, [handViews]);
  // `render:recruit` / `render:combat` (perf export) are recorded by `<RenderMark start={renderStart}/>` in the
  // JSX below — placed after the rows and before `RowFlip`, exactly where the inline layout effect used to sit.
  // Tavern offers that would complete a Gild if bought — flagged with a gold glow + floating arrows. Mirrors
  // `checkTriples`' counting AND its threshold: the copies needed is 3 normally but 2 under Rune of Twin
  // Gilding or Midas' Touch, so the number you must already hold is `need - 1`. This was hardcoded to 2, so a
  // Midas player (who Gilds at 2) saw NO highlight on the duplicate that would complete it (owner 2026-08-21).
  const tripleReadyCache = useRef<Set<string>>(new Set());
  const tripleReadyUids = useMemo(() => {
    const completes = completesTriple(run); // the Discover options ask the same rule (R-TRIPLE-HINT-DISCOVER-01)
    const out = new Set<string>();
    for (const o of run.shop) if (!o.golden && completes(o.cardId)) out.add(o.uid);
    // The same uids as last time: hand back the same Set, so the shop row keeps its memo (the run's arrays are new
    // objects after every action, so this memo re-runs on each one; R-PERF-LOBBY-STABLE-01).
    const prev = tripleReadyCache.current;
    if (prev.size === out.size && [...out].every((u) => prev.has(u))) return prev;
    tripleReadyCache.current = out;
    return out;
  }, [run.board, run.hand, run.shop, run.heroId, run.runeTwinGilding]);
  // DUOS (owner 2026-11-02, R-DUOS-MATE-TRIPLE-01): "when a teammate has a pair, and the minion shows up in your shop. we
  // need something that shows you can give that to your teammate for a triple." A shop offer or a held card my teammate
  // is one copy short of a Gild on wears the triple hint tinted teal (`mateTriple`). My own triple hint wins on an offer
  // that completes both. Empty (one shared set) outside Duos, so no other run renders anything new.
  const mateTripleKey = useMateTripleKey();
  const mateTripleUids = useMemo(() => {
    if (!mateTripleKey) return NO_UIDS;
    const ids = mateTripleIds(mateTripleKey);
    const out = new Set<string>();
    for (const o of run.shop) if (!o.golden && !tripleReadyUids.has(o.uid) && ids.has(o.cardId)) out.add(o.uid);
    for (const c of run.hand) if (!c.golden && ids.has(c.cardId)) out.add(c.uid);
    return out.size ? out : NO_UIDS;
  }, [mateTripleKey, run.shop, run.hand, tripleReadyUids]);

  // A single stable pointer-down handler shared by every card: it reads the grabbed card's uid
  // + zone from the DOM and its view from this ref, so the handler's identity never changes
  // mid-drag (a fresh per-card closure would defeat Card's memo). Replaces the old per-card
  // `beginDrag(uid, source, view)` factory.
  const viewsRef = useRef({ shopViews, spellView, boardViews, handViews, spellUid: shopSpell?.uid });
  viewsRef.current = { shopViews, spellView, boardViews, handViews, spellUid: shopSpell?.uid };
  const onCardPointerDown = useCallback(
    (e: ReactPointerEvent): void => perfMonitor.measure('input:pointerdown', () => {
      if (e.button !== 0 || inCombat || useGame.getState().endTurnAnimating) return; // no dragging in combat / mid end-of-turn
      // A REPLAY VIEWER may not drag. The buy/sell it would produce is swallowed by `dispatch` anyway, so the
      // only thing a drag could do here is pick a card up and put it back — while fighting the playback that
      // owns the board. Read live from the store: this callback's deps do not include the session.
      if (useGame.getState().replaying) return;
      // Edit mode claims the click outright: a bare pointerdown on a board card otherwise starts a drag, and a
      // drag that begins under an open editor would move the card you are editing. Read sbEditMode/run LIVE
      // from the store (not the component-scope `sbEditMode`/`run` closed over here) — this callback's deps
      // are [timeUp, inCombat], so those closures can be stale by the time a click lands (same reasoning as
      // the Disco Dan `liveRun` read just below).
      {
        const { sbEditMode: liveEditMode, run: liveRun } = useGame.getState();
        if (liveEditMode && liveRun.sandbox) {
          const editEl = (e.currentTarget as HTMLElement).closest('[data-uid]');
          const editUid = editEl?.getAttribute('data-uid');
          if (editUid !== null && editUid !== undefined && liveRun.board.some((c) => c.uid === editUid)) {
            e.preventDefault();
            e.stopPropagation();
            setSbEditing({ uid: editUid, rect: stageDomRect((editEl as HTMLElement).getBoundingClientRect()) });
            return;
          }
        }
      }
      const el = e.currentTarget as HTMLElement;
      const uid = el.dataset.uid;
      if (!uid) return;
      if (isGrabLocked(uid)) return; // just dropped: not selectable until its grab moment (R-PLAY-FREE-FALL-01)
      grabbed(uid);
      const zone = el.closest('[data-zone]')?.getAttribute('data-zone');
      const source: DragSource = zone === 'warband' ? 'board' : zone === 'hand' ? 'hand' : 'shop';
      // Pressing a shop card mid-deal snaps the deal to its end, so the card under the pointer is at rest and takeable.
      if (source === 'shop') finishDeal();
      // Disco Dan: a Setlist card is locked in hand until you reach its shop tier — it can't be dragged out
      // or played (the reducer also refuses the play). Read the LIVE run from the store (not this callback's
      // closed-over `run`, which is only refreshed on [timeUp, inCombat]): so an upgrade unlocks the card the
      // SAME turn, and a stale run left over from a previous hero can't false-lock a uid-colliding card
      // (both runs start uidSeq at 0, so a fresh buy can share a locked Setlist card's uid).
      if (source === 'hand') {
        // Passaria's aim owns the pointer (R-DUOS-PRIESTESS-GOLD-01): a hand drag under it would be the separate 1 Gold pass.
        if (passariaAimHoldsHand(useGame.getState())) return;
        const liveRun = useGame.getState().run;
        const hc = liveRun.hand.find((c) => c.uid === uid);
        if (hc?.lockedUntilTier && liveRun.tier < hc.lockedUntilTier) return;
        // Brackus's Summit pick: same guard on the GOLD meter (the reducer also rejects it, this stops the drag).
        if (hc?.lockedUntilGoldSpent && countedGoldSpent(liveRun) < hc.lockedUntilGoldSpent) return;
        if (hc?.lockedUntilEpicRune) return; // Guardian × Ancient of Genesis
      }
      // When the timer's up you can still REORDER your board, but not play / buy / sell — so allow a board
      // drag through, block hand + shop drags.
      if (timeUp && source !== 'board') return;
      const v = viewsRef.current;
      const view =
        source === 'board'
          ? v.boardViews.get(uid)
          : source === 'hand'
            ? v.handViews.get(uid)
            : uid === v.spellUid
              ? v.spellView ?? undefined
              : v.shopViews.get(uid);
      if (!view) return;
      const r = el.getBoundingClientRect();
      // The floating card renders at its FULL, untransformed size — but a hand card is scaled down by the fan
      // (~0.9) and tucked, so `getBoundingClientRect` returns the SCALED box. Sizing the wrapper from that made
      // it smaller than the `<Card>` inside, so the art box overflowed and the text drawer sat off-centre. Use
      // the layout size (`offsetWidth/Height`, which ignore transforms) for the wrapper, and take the grab
      // point as a scale-invariant FRACTION of the rect mapped onto the full size. For an untransformed
      // board/shop card `offsetWidth === r.width`, so this is a no-op there.
      // The drag's geometry (w/h/ox/oy/grab) is SCREEN px like the pointer; offset* are stage px -> toScreen (stage.ts).
      const w = toScreen(el.offsetWidth) || r.width;
      const h = toScreen(el.offsetHeight) || r.height;
      const fracX = r.width ? (e.clientX - r.left) / r.width : 0.5;
      const fracY = r.height ? (e.clientY - r.top) / r.height : 0.5;
      // capture the pointer so move/up keep firing even if it leaves the window or races
      // ahead of the floating card — events still bubble to the window listeners.
      try { el.setPointerCapture(e.pointerId); } catch { /* unsupported / detached */ }
      // REPLAY V2 drag-path capture ("1:1 hands"): the grab point opens the trace. Capture is the product
      // (DEV + prod alike); guarded off during playback, where input is inert anyway. One push, no layout.
      if (!useGame.getState().replaying) beginDragTrace(view.cardId, e.clientX, e.clientY, uid);
      // The drag SESSION (perf 2026-09-17): the listeners, the per-drag rect caches and the move flush are
      // installed imperatively from here, through the latest `startDragSession` (a ref — it closes over this
      // render's `run` and geometry), instead of by an effect keyed on the drag — so picking a card up, crossing
      // the threshold and putting it down never re-render `Recruit`. Touch/pen → snap to the finger.
      // A MICROTASK, not inline: the session's one layout pass (the rect caches) would otherwise land inside
      // this handler's `input:pointerdown` span and be tallied as `layout:read-in-move` — the counter that must
      // read 0 for reads on the MOVE path. The microtask runs in this same task, before any further event.
      const touch = e.pointerType !== 'mouse';
      const stray = isStrayPress(lastDropRef.current, uid, e.timeStamp);
      queueMicrotask(() => startDragSessionRef.current({
        uid, source, view,
        ox: w / 2, oy: h / 2,                        // anchor = centre → the card rides centred on the cursor
        grabOx: fracX * w, grabOy: fracY * h,        // where you actually grabbed (recentre starts here), full-size
        w, h,
        startX: e.clientX, startY: e.clientY,
        x: e.clientX, y: e.clientY,
        active: false,
        ...(stray ? { strayPress: true as const } : {}),
      }, touch));
    }),
    [timeUp, inCombat],
  );

  /**
   * THE DRAG SESSION (perf 2026-09-17). Everything that used to be the `[drag?.uid]` effect — the per-drag rect
   * caches, the window listeners, the rAF-coalesced move flush and the drop handler — as one function that
   * `onCardPointerDown` calls DIRECTLY (through `startDragSessionRef`, so it always closes over the latest
   * render's `run` and geometry, the `runRef` pattern). Nothing about it waits for React: a drag starts,
   * decides and ends by writing `dragStore`, and the only React that runs for those writes is the row whose
   * gap moved, the drag overlay and the FLIP runner. `Recruit` itself renders when a DROP dispatches, as any
   * action does, and at no other point of the gesture.
   *
   * `endSession` is idempotent and token-guarded: a snap-back or magnet-slide timer from a drag the player has
   * already replaced with a new one cannot tear the new one down (the old `setDrag(null)` in a timeout could).
   */
  const startDragSession = (drag: DragState, touch: boolean): void => {
    // A finger always wobbles: below TAP_SLOP a touch stays a TAP (inspect / pick), never a micro-drag. Mouse keeps
    // the DEV-tuned threshold (0 = engage at once). Screen px on purpose: the slop is a physical distance.
    // A fired LONG-PRESS (Inspect / emotes, R-TOUCH-LONGPRESS-01) owns the rest of that finger: no drag starts under it.
    const dragThreshold = (): number => (touch ? (longPressTookFinger() ? Infinity : Math.max(tapSlopPx(), getDragFeel().threshold)) : getDragFeel().threshold);
    endSessionRef.current?.(); // never two sessions at once
    const token = ++dragSessionSeq.current;
    dragStore.pos = null;
    // The sell region is the whole upper screen — everything above the warband. A board minion released
    // anywhere up there sells (not just over the tavern box). `source`/`view` are fixed for the drag.
    // Cache the zone geometry once per drag: the zone *containers* hold their position while dragging
    // (only the cards inside them shift), so we can hit-test the pointer against cached rects instead of
    // calling elementFromPoint / getBoundingClientRect every frame — both force a synchronous layout,
    // the main source of drag micro-stutter.
    // Dev Layout Lab "Buy/Sell zones": nudge the sell/buy boundaries (both the overlay + the drop hit-test).
    // getLayout() is a cheap singleton read (defaults → 0 in prod, so a no-op there). Read once per drag start.
    const zoneCfg = getLayout();
    // THE sell line (R-SELL-LINE-01): above it letting go sells, below it the row reorders. The preview and the release both read this one number.
    const wbTop = (document.querySelector('[data-zone="warband"]')?.getBoundingClientRect().top ?? 0) - toScreen(getDragFeel().sellLift); // tuned offsets are layout px (stage.ts)
    // The board's horizontal midline (background divider): the .app's vertical centre, since the board art is
    // cover-centred so its centre split maps there. Buying requires releasing a shop card BELOW this line.
    const appR = document.querySelector('.app')?.getBoundingClientRect();
    // TOUCH (owner 2026-10-18, R-TOUCH-BUYZONE-01): a finger drag buys from a line raised toward the shop row, so a
    // short pull down off the offer is enough. A mouse (and a touch device without the touch UI) keeps the midline.
    const midlineY = touchBuyLine((appR ? appR.top + appR.height / 2 : wbTop) + toScreen(zoneCfg.buyZoneY ?? 0), appR?.height ?? 0, touch && touchUi().on);
    const zoneRects = [...document.querySelectorAll<HTMLElement>('[data-zone]')].map((el) => ({
      zone: el.getAttribute('data-zone') as Zone,
      r: el.getBoundingClientRect(),
    }));
    const zoneAtCached = (x: number, y: number): Zone | null => {
      for (const { zone, r } of zoneRects) {
        if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) return zone;
      }
      return null;
    };
    const wbRect = zoneRects.find((z) => z.zone === 'warband')?.r;
    const tvRect = zoneRects.find((z) => z.zone === 'tavern')?.r;
    const handRect = zoneRects.find((z) => z.zone === 'hand')?.r;
    // The three lines come from ONE helper (`handDragLines`), the same one the Drag Feel tuner draws its guides with.
    // LOWER playLine = the warband reacts sooner; `playCommitLine` is where a release actually plays (R-PLAYLINE-01);
    // `spellLine` is where a spell arms (higher = less drag to cast).
    const handTops = touch && touchUi().small && drag.source === 'hand'
      ? [...document.querySelectorAll<HTMLElement>('.row.hand .card[data-uid]')].map((el) => el.getBoundingClientRect().top) : [];
    const lines = handDragLines(wbRect, handRect, tvRect, getDragFeel(), handTops.length ? Math.min(...handTops) : undefined);
    playFloorRef.current = lines.react;
    commitFloorRef.current = lines.commit;
    spellFloorRef.current = lines.spell;
    minionReorderFloorRef.current = lines.minionReorder;
    // For a spell drag (targeting a friendly minion / any offer), cache the candidate card rects up front:
    // the board/shop don't shift during a spell drag, so targeting hit-tests these instead of elementFromPoint.
    const measureCards = (sel: string): { uid: string; r: DOMRect }[] =>
      [...document.querySelectorAll<HTMLElement>(sel)]
        .map((el) => ({ uid: el.getAttribute('data-uid') ?? '', r: restingRect(el) }))
        .filter((c) => c.uid);
    targetRectsRef.current =
      (drag.view.spell || drag.view.ruby) && (drag.view.target === 'friendly' || drag.view.target === 'any')
        ? {
            board: measureCards('[data-zone="warband"] .row .card[data-uid]'),
            // A friendly CELESTIAL-aimed spell (Star Crash) may land on the Starform offer and nothing else in the row
            // (`starformSpellAimsToken`, the same gate the reducer's cast path reads — set 3 Celestials 2026-09-12).
            shop: drag.view.target === 'any' ? measureCards(`[data-zone="tavern"] .card[data-uid]:not(.spellcard)${SB_FOE_EXCLUDE}`)
              : starformSpellAimsToken(CARD_INDEX[drag.view.cardId] ?? {}) ? measureCards('[data-zone="tavern"] .card.starform[data-uid]') : [],
          }
        : null;
    // Cache the resting insertion slots (left + width) for the reorder/magnetize gap, so warbandIndexAt/
    // shopIndexAt count cached midpoints instead of forcing a getBoundingClientRect reflow every frame.
    const measureSlots = (sel: string): { uid: string; left: number; width: number }[] =>
      [...document.querySelectorAll<HTMLElement>(sel)]
        .map((el) => {
          const r = restingRect(el); // a minion still falling counts where it will land
          return { uid: el.getAttribute('data-uid') ?? '', left: r.left, width: r.width };
        })
        .filter((c) => c.uid);
    // Measure the hand slots directly — rotated fan rects and all. Each card's rotation pivots near its centre,
    // so the axis-aligned bbox stays centred on the card and the slot midpoints match the flat centres within a
    // pixel or two. (Flattening the fan first to "clean up" the rects would transition them back on removal —
    // the cards visibly flatten then re-fan on every pickup, the jiggle we're avoiding.)
    const handSlots = measureSlots('.row.hand .card[data-uid]');
    // VERSUS DUOS (R-DUOS-PASS-01): the teammate's portrait, the pass target, measured ONCE per drag (never per frame).
    // HAND cards only (owner 2026-10-25: "you aren't supposed to be able to pass a card off your board, only from
    // hand"): a board drag never measures it, so it gets no pass glow and drops like any board drag.
    duosMateRectRef.current = run.duos && drag.source === 'hand' && !useSpectate.getState().active
      ? document.querySelector('[data-duos-mate]')?.getBoundingClientRect() ?? null : null;
    insertRectsRef.current = {
      warband: measureSlots('[data-zone="warband"] .row .card[data-uid]'),
      shop: measureSlots('[data-zone="tavern"] .row .card[data-uid]').filter((c) => c.uid !== run.spell?.uid),
      hand: handSlots,
    };
    // No FLIP baseline is captured for the drag (R-PHONE-DRAG-02): the pre-emptive slides are the cards' own CSS
    // transitions on their `slideDir` transforms (see `RowFlip`), which read no layout.
    // Hand slot spacing = the gap between consecutive card lefts (they overlap, so it's < card width). Used to
    // size the reorder parting so cards shift exactly one slot. Falls back to the card width for a 1-card hand.
    const handSlotW = handSlots.length >= 2 ? handSlots[1]!.left - handSlots[0]!.left : handSlots[0]?.width ?? 0;
    // Fresh drag → no prior gap yet; the index fns fall back to the dragged card's home slot for frame one.
    prevWarbandGapRef.current = -1;
    prevShopGapRef.current = -1;
    prevHandGapRef.current = -1;
    const boardMinion = drag.source === 'board' && !drag.view.spell;
    // ONE store write for the pickup — the drag, its zone geometry and the hand spacing land as a single snapshot
    // (the rows and the overlay see a consistent pickup, and React batches the one notification).
    dragStore.set({
      drag, overZone: null, decision: NO_DRAG_DECISION, castingSpell: false, snapping: false, magSlide: false, touch, handSlotW,
      ...(drag.source === 'board' && !drag.view.spell ? { sellTop: wbTop } : {}),
      ...(drag.source === 'shop' ? { buyTop: midlineY } : {}),
    });
    // Buying: a shop card released BELOW the board's midline (the background divider) buys it — the whole lower
    // half (warband row + hand). Above the line it snaps back, so a card hovered up by the offers won't buy.
    const inBuyRegion = (y: number): boolean => drag.source === 'shop' && y > midlineY;
    /**
     * Does the DRAGGED card still owe a Choose One decision? Such a card never enters aim mode: it is dragged up
     * like an untargeted spell and the aim picker opens after the branch is picked (owner ruling 2026-08-28).
     * A card whose branches are already settled — a Gilded Orivax, a Veinbreaker under its rune — keeps aiming
     * straight from the drag, because there is no question to ask. Fixed for the drag: nothing dispatches mid-drag.
     */
    const asksFirst = chooseOneNeedsChoice(run, run.hand.find((c) => c.uid === drag.uid), CARD_INDEX[drag.view.cardId]);
    // A Ruby (or ruby-themed spell) cast from hand gets its own aim effect (`ruby-target`); anything else uses the default.
    const castDefId = playsRubyAim(CARD_INDEX[drag.view.cardId]) ? RUBY_AIM_DEF_ID : undefined;
    const aimsStarform = starformSpellAimsToken(CARD_INDEX[drag.view.cardId] ?? {});
    // A `targetNoGolden` spell (Handout, CueBee's Pass; owner 2026-10-31, R-DUOS-PASS-GOLDEN-TARGET-01: golden minions
    // are "not targeted by spells that pass") never takes a Golden minion as its target: no target glow, no cast.
    // Second Draft (`targetNotCards`) never takes Recaller either: the same shared refusal as the run's cast.
    const castDef = CARD_INDEX[drag.view.cardId];
    const goldenUids = castDef && (castDef.targetNoGolden || castDef.targetNotCards || run.board.some((c) => spellRefusesTarget(castDef, c)))
      ? new Set([...run.board, ...run.shop].filter((c) => spellRefusesTarget(castDef, c)).map((c) => c.uid)) : null;
    const castRefuses = goldenUids ? (uid: string): boolean => goldenUids.has(uid) : undefined;
    // Move handling has TWO rates, deliberately.
    //
    // rAF-coalescing alone caps re-renders at the REFRESH rate — which is 60/s on a 60Hz panel but 240/s on
    // a 240Hz one, so a high-refresh monitor quadruples React's work for the identical drag. That showed up
    // in the 2026-07-19 capture as buckets of 100-388 `recruit renders`/sec, and a 74ms long task whose only
    // measured hotspot was a 0.4ms reducer call (i.e. it was all React).
    //
    // So: VISUALS run frame-exact off `dragStore.pos` (card transform, aim line, trail — none of them need a
    // render), while the store only advances once the pointer has moved far enough to change a layout
    // decision. Every derived value the rows draw from the position — the insertion slot, the magnet hover
    // target, the cast target, the lift threshold, the drop zone — changes at CARD-scale distances (~100px).
    // Motion-trail bookkeeping: the viewport point of the last wisp emit (null until the drag goes active).
    const trail = newDragTrail();
    let moveRaf = 0;
    let lastMove: PointerEvent | null = null;
    // The position/zone last pushed into the store — the baseline the decision gate is measured against.
    let committed: { x: number; y: number } | null = null;
    let lastZone: Zone | null = null;
    // The geometry hit-tests the decision needs — this render's closures over the per-drag rect cache above.
    const gateGeo: DragGeo = { warbandIndexAt, shopIndexAt, handIndexAt, boardUidAt, shopUidAt, starformUidAt };
    const decOf = (d0: DragState | null, x: number, y: number, z: Zone | null, magSlide = dragStore.get().magSlide): DragDecision =>
      deriveDragDecision({
        drag: d0, x, y, overZone: z, magSlide, playFloor: playFloorRef.current, spellFloor: spellFloorRef.current, commitFloor: commitFloorRef.current,
        minionReorderFloor: minionReorderFloorRef.current,
        collapseY: toScreen(getDragFeel().collapseY) /* owner-tuned layout px vs a screen-px lift (stage.ts) */, boardMax: CONFIG.boardMax, board: run.board, spellUid: run.spell?.uid, geo: gateGeo,
        asksChoiceFirst: asksFirst, aimsStarform: !!d0 && aimsStarform, castRefuses,
      });
    /** Publish a decision point: the drag at (x, y), the zone, the decision and the cast state — one store write,
     *  so the subscribers see one consistent snapshot — and carry each row's live gap to the next flush so
     *  `reorderIndexFromSlots` can place neighbours at their CURRENT (shifted) spots (symmetric swap thresholds).
     *  Only while actually reordering (gap >= 0), exactly as the old per-gap effects did. */
    const publish = (next: DragState, zone: Zone | null, patch: Partial<DragSnapshot> = {}): DragDecision => {
      const dec = decOf(next, next.x, next.y, zone, patch.magSlide ?? dragStore.get().magSlide);
      const casting = computeCastingSpell(next, next.y, spellFloorRef.current, asksFirst);
      castAimRef.current = { casting, onTarget: !!dec.castTargetUid, defId: castDefId };
      dragStore.set({ ...patch, drag: next, overZone: zone, decision: dec, castingSpell: casting });
      if (dec.gapIndex >= 0) prevWarbandGapRef.current = dec.gapIndex;
      if (dec.shopGapIndex >= 0) prevShopGapRef.current = dec.shopGapIndex;
      if (dec.handGapIndex >= 0) prevHandGapRef.current = dec.handGapIndex;
      return dec;
    };
    const flushMove = (): void => { perfMonitor.measure('drag:flushMove', () => {
      moveRaf = 0;
      const e = lastMove;
      if (!e) return;
      lastMove = null;
      const d0 = dragStore.get().drag;
      const willBeActive = !!d0 && (d0.active || Math.hypot(e.clientX - d0.startX, e.clientY - d0.startY) > dragThreshold());
      // The spell aim line follows the cursor EXACTLY (every frame), even though the state behind it only
      // advances on the decision gate — otherwise the line would visibly step.
      if (castAimRef.current.casting && d0) {
        pixiFx.setAimLine({ x: d0.startX, y: d0.startY }, { x: e.clientX, y: e.clientY }, castAimRef.current.onTarget, getAimFxConfig(), castAimRef.current.defId);
      }
      const zone = boardMinion ? boardDropZone(e.clientY, wbTop, !timeUp, zoneAtCached(e.clientX, e.clientY)) : inBuyRegion(e.clientY) ? 'hand' : zoneAtCached(e.clientX, e.clientY);
      // VERSUS DUOS: over the teammate's portrait? (the cached rect; the pass's refusal reason when it would be refused)
      if (d0 && duosMateRectRef.current) {
        const over = overMateFrame(duosMateRectRef.current, e.clientX, e.clientY);
        const why = over ? duosPassRefusal(useGame.getState().run, d0.uid) : null;
        const passOver = over ? (why ? 'no' : 'ok') : null;
        const snapNow = dragStore.get();
        if (snapNow.passOver !== passOver || snapNow.passReason !== why) dragStore.set({ passOver, passReason: why });
      }
      // Publish only when a VISIBLE decision changes — not on every quantum of travel. The dragged card, aim
      // line and trail all ride `dragStore.pos` frame-exact, so a store write only ever buys the DECISION-driven
      // layer: the drop-gap slides, the magnetize/cast highlights, and the aim reticle. Those change at CARD
      // scale (~100px) or on an aim/zone crossing — comparing the decision at the exact cursor to the one still
      // shown (from the last committed point) drops the ~10-20× no-op writes a position quantum would make.
      // Zone + active are kept as explicit terms: `overZone` also drives the sell/buy-zone glow + `canDropHand`,
      // and the active flip must never be delayed.
      const shownDec = committed ? decOf(d0, committed.x, committed.y, lastZone) : null;
      const decisionChanged =
        !shownDec ||
        !dragDecisionEqual(decOf(d0, e.clientX, e.clientY, zone), shownDec) ||
        computeCastingSpell(d0, e.clientY, spellFloorRef.current, asksFirst)
          !== computeCastingSpell(d0, committed!.y, spellFloorRef.current, asksFirst);
      if (d0 && (decisionChanged || willBeActive !== d0.active || zone !== lastZone)) {
        committed = { x: e.clientX, y: e.clientY };
        lastZone = zone;
        // Drive the closed-fist cursor strictly off the drag going active, so it can never get stranded on
        // (the bug where the grab cursor stuck after the first drag) — `endSession` always removes it.
        if (willBeActive && !d0.active) { document.body.classList.add('dragging'); showDragCursorVeil(); }
        publish({ ...d0, x: e.clientX, y: e.clientY, active: willBeActive }, zone);
      }
      // Wind-whoosh trail: distance-gated wisps behind the dragged card (gold for Divine Shield, blue for Reborn).
      const dNow = dragStore.get().drag;
      // The card rides centred on the cursor (ox/oy are the centre). One step shared with the watch screen (dragTrail.ts).
      if (dNow?.active) dragTrailStep(trail, e.clientX, e.clientY, dNow.view.keywords);
      else trail.last = null;
    }); };
    // `input:pointermove` / `input:pointerup` (perf PR 1, 2026-09-17): the raw handlers, timed so a long
    // task during a drag can be laid at the event's door (the rAF-coalesced work is `drag:flushMove`).
    const onMove = (e: PointerEvent): void => perfMonitor.measure('input:pointermove', () => {
      dragStore.pos = { x: e.clientX, y: e.clientY }; // exact, every event — the visual layers read this
      sampleDragTrace(e.clientX, e.clientY); // replay drag-path capture — self-throttled to ~30 Hz, no layout
      lastMove = e;
      if (!moveRaf) moveRaf = requestAnimationFrame(flushMove);
    });
    /** Tear the session down: listeners off, caches dropped, the store back to idle. Token-guarded so a timer
     *  left over from THIS session cannot end a newer one. Idempotent. */
    const endSession = (): void => {
      if (dragSessionSeq.current !== token) return;
      if (moveRaf) cancelAnimationFrame(moveRaf);
      moveRaf = 0;
      targetRectsRef.current = null;
      insertRectsRef.current = null;
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      window.removeEventListener('contextmenu', onCtx);
      document.body.classList.remove('dragging');
      hideDragCursorVeil();
      castAimRef.current = { casting: false, onTarget: false };
      endSessionRef.current = null;
      dragStore.endDrag();
    };
    const onUp = (e: PointerEvent): void => perfMonitor.measure('input:pointerup', () => {
      dragStore.pos = null; // this drag is over — never let its last point bleed into the next one
      const d = dragStore.get().drag;
      // Recompute "did it move" from the up event too: with the rAF-throttle a flick completed inside one
      // frame may not have flushed `active` yet, but it's still a drag if the pointer cleared the threshold.
      const moved = !!d && (d.active || Math.hypot(e.clientX - d.startX, e.clientY - d.startY) > dragThreshold());
      if (!d || !moved) {
        cancelDragTrace(); // a click, not a drag — nothing to replay
        document.body.classList.remove('dragging');
        hideDragCursorVeil();
        // a click, not a drag — let onClick (hero targeting) handle it
        endSession();
        return;
      }
      lastDropRef.current = { uid: d.uid, at: e.timeStamp };
      // REPLAY V2 drag-path capture: close the trace at the release point, BEFORE the drop resolves — the
      // drop's dispatch (same tick, or the magnetic-merge slide ~260 ms later) takes it; a drop that
      // dispatches nothing just leaves it to go stale (takeDragTrace discards it).
      endDragTrace(e.clientX, e.clientY);
      // VERSUS DUOS (R-DUOS-PASS-01/03): RELEASED over the teammate's bottom-right portrait frame (the disc itself, a
      // real pointerup; never a hover, a near miss or a cancelled touch): pass it (1 Gold, the drop), or refuse with
      // the reason and spring back. Ahead of every other drop region. Anywhere else the drag resolves as usual.
      const mateRect = duosMateRectRef.current;
      dragStore.set({ passOver: null, passReason: null });
      if (mateRect && passOnRelease(mateRect, e)) {
        dragStore.set({ passOver: null, passReason: null });
        document.body.classList.remove('dragging');
        hideDragCursorVeil();
        // The LIVE run (not the drag's start): Gold or the hand may have moved during the drag.
        const live = useGame.getState().run;
        const why = duosPassRefusal(live, d.uid);
        const sent = (live.duos?.outbox.length ?? 0);
        if (!why) dispatch({ type: 'passCard', uid: d.uid });
        if (!why && (useGame.getState().run.duos?.outbox.length ?? 0) > sent) {
          // The pass (R-DUOS-PASS-05, owner 2026-10-26): the card dissolves where it is and streams into the portrait.
          // It starts EXACTLY on the floating drag card: its centre, its visual size (layout size times its lift zoom)
          // and its plate. One layout read, at the release.
          const dc = document.querySelector<HTMLElement>(LIVE_DRAG);
          const dr = dc?.getBoundingClientRect();
          const zoom = parseFloat(dc?.style.zoom || '1') || 1;
          const from = dc && dr && dr.width > 0
            ? { cx: dr.left + dr.width / 2, cy: dr.top + dr.height / 2, w: dc.offsetWidth * zoom, h: dc.offsetHeight * zoom }
            : { cx: e.clientX, cy: e.clientY, w: toStage(d.w), h: toStage(d.h) };
          const plate = dc?.querySelector<HTMLElement>('.cardplate:not(.plate-interior)')?.getBoundingClientRect() ?? null;
          const door = mateDoor();
          // The coin only when Gold was paid (Brian's Pal's free pass sends none, R-DUOS-CARDS-01).
          const paid = useGame.getState().run.duos?.outbox[sent]?.paid ?? 1;
          playDrop({ from, zoom, plate, to: door?.getBoundingClientRect() ?? mateRect, face: dc?.querySelector<HTMLElement>('.dragshrink > .card') ?? dc?.querySelector<HTMLElement>('.card') ?? null, coin: paid > 0, onLand: () => catchPulse(door) });
          // (The pass's own send cue plays inside `playDrop`: it used to ring the SELL sound here.)
          endSession();
          return;
        }
        sfx.deny();
        notePassRefused(why ?? 'Passing is closed');
        publish({ ...d, x: d.startX - d.grabOx + d.w / 2, y: d.startY - d.grabOy + d.h / 2 }, lastZone, { snapping: true });
        window.setTimeout(() => endSession(), getDragFeel().snapMs);
        return;
      }
      // Resolve the drop zone *before* clearing body.dragging, so the status bar (and
      // hero) stay click-through and a card can land on the hand tucked behind them.
      // A board minion released anywhere above the warband sells (the whole upper screen); a shop card
      // released anywhere below the warband line buys (the whole lower screen).
      const zone = boardMinion ? boardDropZone(e.clientY, wbTop, !timeUp, zoneAt(e.clientX, e.clientY)) : inBuyRegion(e.clientY) ? 'hand' : zoneAt(e.clientX, e.clientY);
      // Snapshot the row's live positions BEFORE it reflows (and before body.dragging removal snaps their
      // transforms) so a hand-play / board-reorder / shop-reorder commit can FLIP each neighbour from where it
      // actually sits to its final slot — no jump when a fast "land it far over" release outran the throttled
      // preview, and no replay of the dragged card's whole move.
      // A hand minion released between the react and commit lines goes back to hand (R-PLAYLINE-01): not a play.
      // Over the warband OR anywhere above it: a play lands from wherever it was let go (R-PLAY-FREE-FALL-01).
      const handMinionDrop = d.source === 'hand' && !d.view.spell && !d.view.ruby && zone !== 'hand'
        && handMinionCommits(e.clientY, playFloorRef.current, commitFloorRef.current);
      const boardReorderDrop = d.source === 'board' && zone === 'warband';
      const shopReorderDrop = d.source === 'shop' && zone === 'tavern' && d.uid !== run.spell?.uid;
      // A SELL (board→tavern) re-centres the WARBAND; a BUY (shop→hand) re-centres the TAVERN. The warband held its
      // places for the whole drag (R-SELL-HOLD-01) and closes from there; during a buy's pull-out the shop already
      // slid its survivors to the closed-gap (re-centred) spots via shopSlide. So snapshot their LIVE positions here too and route them through the same
      // drop-time FLIP as a reorder. The commit then glides each survivor from where it visually sits (already
      // re-centred) → its final slot ≈ zero motion — instead of the commit-branch FLIP snapping them back to
      // the full-row layout and re-sliding (the reported "replay the sliding motion after a sell/buy").
      const sellDrop = d.source === 'board' && zone === 'tavern' && !d.view.spell && !timeUp && !d.strayPress;
      const buyDrop = d.source === 'shop' && zone === 'hand';
      const flipZoneSel =
        handMinionDrop || boardReorderDrop || sellDrop
          ? '[data-zone="warband"] .row .card[data-uid]'
          : shopReorderDrop || buyDrop
            ? '[data-zone="tavern"] .row .card[data-uid]'
            : null;
      if (flipZoneSel) {
        const m = new Map<string, number>();
        document.querySelectorAll<HTMLElement>(flipZoneSel).forEach((el) => {
          const uid = el.dataset.uid;
          // Exclude the dragged card itself on a reorder: it rode the drag overlay, so its in-row element still
          // sits at its OLD slot. Capturing it would make the commit FLIP replay the whole move (the "swap
          // replays after the drop" bug). Left out → it just appears at its committed slot with no slide.
          if (uid && uid !== d.uid) m.set(uid, el.getBoundingClientRect().left);
        });
        handFlipRef.current = m;
        handFlipSelRef.current = flipZoneSel; // remember which row to FLIP when the commit lands
      }
      // The release box of the floating `.dragcard` (its true visual spot, lag included) for the place-slide below.
      // READ HERE, BEFORE `body.dragging` comes off (gameplay perf 2026-10-09): that class gates a `body.dragging *`
      // cursor rule, so removing it restyles the whole document, and a rect read after it forced that full restyle
      // synchronously inside this handler (~31 ms on a heavy board). Nothing between here and the old read moves
      // the drag card, so it is the same box; the restyle now lands in the next frame's own style pass.
      const placeBox = (handMinionDrop || boardReorderDrop || shopReorderDrop) && flipZoneSel
        ? document.querySelector<HTMLElement>(LIVE_DRAG)?.getBoundingClientRect()
        : undefined;
      // ...AND THE TWO RECTS THE DROP'S OWN PRESENTATION READS (R-PERF-APM-03): the played card's plate (its dissolve)
      // and the Gold pill (a sale's coins). `applyDrop` used to read them AFTER the class came off below, which forced
      // that whole-document restyle inside this handler after all, on every play and every sale (profiled 2026-11-18:
      // 4 to 5 ms each on an engine board, twice the handler's other work). Same boxes, read in the layout pass the row
      // snapshot above already paid for.
      dropRectsRef.current = {
        // Any hand minion, not only one released over the warband zone: a play needs the play line, not the zone.
        plate: d.source === 'hand' && !d.view.spell && !d.view.ruby ? document.querySelector<HTMLElement>(`${LIVE_DRAG} .cardplate`)?.getBoundingClientRect() ?? null : undefined,
        gold: sellDrop ? document.querySelector<HTMLElement>('.goldpill')?.getBoundingClientRect() ?? null : undefined,
        sold: sellDrop ? holdSold() : null,
        // A spell let go over the table with no effect of its own: its card turns to light if it is cast (R-FX-SPELL-LOOKS-01).
        spent: d.source === 'hand' && d.view.spell && e.clientY < spellFloorRef.current && bindingFor(d.view.cardId, 'spellCast')?.def === 'spell-sparks' ? holdSpent({ x: e.clientX, y: e.clientY }) : null,
        // The bought copy as it is let go, in case this buy completes a triple (R-FX-TRIPLE-BRAID-01).
        bought: buyDrop ? gildCopyOf(document.querySelector<HTMLElement>(`${LIVE_DRAG} .card`)) : undefined,
        held: handMinionDrop ? heldMinionOf(`${LIVE_DRAG} .card`, releaseVelocity(pointerTrailRef.current, performance.now())) : null,
      };
      document.body.classList.remove('dragging'); // cursor reverts on release
      hideDragCursorVeil();

      // Magnetic merge: a Magnetic minion dropped onto a friendly minion sharing one of its tribes
      // first "lands", then slides in (left→right) with electricity, and only then merges.
      const magIdx =
        d.source === 'hand' && d.view.keywords.includes('M') && zone === 'warband'
          && handMinionCommits(e.clientY, playFloorRef.current, commitFloorRef.current)
          ? warbandIndexAt(e.clientX - d.ox + d.w / 2)
          : -1;
      const magMech = magIdx >= 0 ? run.board[magIdx] : undefined;
      if (magMech && magnetizesTo(d.view.cardId, magMech.cardId, magMech.addedTribes, magMech.allTribes)) {
        const el = document.querySelector(`[data-zone="warband"] .row .card[data-uid="${magMech.uid}"]`);
        if (el) {
          const r = el.getBoundingClientRect();
          // The drone shrinks straight into the Mech, and the Mech crackles as it absorbs it. Once the slide
          // starts the warband settles (the decision is re-derived with `magSlide` on — no more shove preview).
          publish({ ...d, x: r.left + r.width / 2, y: r.top + r.height / 2 }, lastZone, { magSlide: true, magTargetUid: magMech.uid });
        }
        window.setTimeout(() => {
          dispatch({ type: 'play', uid: d.uid, toIndex: magIdx }); // reducer merges into the Mech (stats pop)
          endSession();
          // let the Mech keep crackling a beat past the merge, then settle on the green buff flash
          window.setTimeout(() => dragStore.set({ magTargetUid: null }), 120);
          // Commit `magWeldLeadMs` BEFORE the slide ends so the weld ring starts while the card is still
          // finishing its shrink. Previously the dispatch waited for the full slide, so the card vanished,
          // then nothing happened for a dispatch + commit + rAF, and only THEN did the ring appear — a dead
          // beat in the middle of a ~640ms sequence, which is what read as janky when playing Attachments.
        }, el ? Math.max(0, getDragFeel().magSlideMs - getDragFeel().magWeldLeadMs) : 0);
        return;
      }

      const dropped = applyDropRef.current(d, zone, e.clientX, e.clientY);
      const acted = dropped === true;
      dropRectsRef.current = NO_DROP_RECTS; // this drop's reads are spent: a spectator's replayed action measures for itself
      // Route drag-drop commits through the manual per-card FLIP (see `handPlaySnapRef`) instead of the
      // whole-row Flip.from, which would replay the dragged card's move after the drop. Covers a played hand
      // minion entering the board, a board/shop-offer reorder, AND a SELL / BUY pull-out — each snapshotted its
      // row's live spots above and glides only the cards that actually shifted (the dragged card is excluded,
      // so it never re-slides; on a sell/buy the survivors already sat re-centred, so they barely move).
      if (acted && (handMinionDrop || boardReorderDrop || shopReorderDrop || sellDrop || buyDrop)) handPlaySnapRef.current = true;
      // Slide the DRAGGED card the last stretch into its committed slot (the settle FLIP excludes it, so it
      // would otherwise teleport). Same motion as a buy, 30% faster. Only place/reorder — a buy runs its own
      // slide, a sell removes the card. The release box is the live `.dragcard` rect (its true visual spot,
      // lag included), captured before the session ends and unmounts it below.
      if (acted && (handMinionDrop || boardReorderDrop || shopReorderDrop) && flipZoneSel) {
        const b = placeBox;
        if (b && b.width > 0) {
          placePendingRef.current = { uid: d.uid, sel: flipZoneSel, from: { x: b.left, y: b.top, w: b.width, h: b.height } };
        }
      }
      if (dropped === 'refused') {
        // A refused buy or play (R-REFUSED-DROP-01): a slower glide home, then a small shake in the slot.
        publish({ ...d, x: d.startX - d.grabOx + d.w / 2, y: d.startY - d.grabOy + d.h / 2 }, null, { snapping: true, refused: true });
        window.setTimeout(() => {
          if (dragSessionSeq.current !== token) return; // another card was picked up meanwhile
          endSession();
          requestAnimationFrame(() => shakeRefused(d.uid)); // after the slot shows its card again
        }, REFUSED_DROP.glideMs);
      } else if (acted || d.view.spell || d.view.ruby) {
        // a spell / Ruby that misses just ends — it was never lifted from the hand
        endSession();
      } else {
        // invalid drop — snap the card cleanly + quickly back to its original slot. The card rides CENTRED on
        // the cursor, so aim its centre at the slot centre (press point − grab offset + half-card).
        publish({ ...d, x: d.startX - d.grabOx + d.w / 2, y: d.startY - d.grabOy + d.h / 2 }, lastZone, { snapping: true });
        window.setTimeout(() => endSession(), getDragFeel().snapMs);
      }
    });
    // Right-click while aiming a spell cancels it (snaps back to the hand).
    const onCtx = (e: MouseEvent): void => {
      const cur = dragStore.get().drag;
      // Right-click drops ANY card lifted from the hand back into its slot (R-PLAYLINE-01; spells always did).
      if (cur?.source === 'hand' || cur?.view.spell || cur?.view.ruby) {
        e.preventDefault();
        cancelDragTrace(); // an aborted aim never labels a later action
        endSession();
      }
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    window.addEventListener('contextmenu', onCtx);
    endSessionRef.current = endSession;
  };
  startDragSessionRef.current = startDragSession;
  // Unmounting mid-drag (a new run remounts Recruit via its runKey) must never strand the listeners or the store.
  useEffect(() => () => { endSessionRef.current?.(); }, [screenId]); // a live drag ends on a teammate swap too
  // Opening the IN-GAME MENU (Escape or the gear, R-ESC-SIDEBAR-01) drops any drag in hand: the card springs back and
  // nothing is played. A store subscription, so the menu flag never re-renders this tree for it.
  useEffect(() => useGame.subscribe((st, prev) => {
    if (st.gameMenuOpen && !prev.gameMenuOpen && endSessionRef.current) { cancelDragTrace(); endSessionRef.current(); }
  }), []);

  // Align the charge glyph to the board's midline (the background divider) at any resolution/aspect. The glyph is
  // a direct child of `.app` (NOT the warband zone), so it's independent of the warband layout offset (x/y/scale) —
  // it sticks to the board sigil no matter how the warband cards are repositioned. `--charge-y` = the offset from
  // `.app`'s top down to its vertical centre (where the cover-centred board's split lands), set on `.app` so the
  // glyph inherits it. A ResizeObserver re-measures on window / letterbox / resolution changes.
  useLayoutEffect(() => {
    const app = document.querySelector<HTMLElement>('.app');
    if (!app) return;
    const update = (): void => {
      const ah = toStage(app.getBoundingClientRect().height); // a CSS length -> stage px (stage.ts)
      // The art divider sits a touch above the exact centre, so bias the anchor up a smidge to land on it. The
      // bias must SCALE with the stage (19 reference px = the tuned 14px at the owner's 0.745-scale stage) —
      // fixed px rode proportionally higher on a short phone stage ("rope too high", owner's mobile test).
      app.style.setProperty('--charge-y', `${ah / 2 - 19 * (ah / 1440)}px`);
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(app);
    return () => ro.disconnect();
  }, [inCombat]);

  // Hero Power targeting: arm by pressing the hero, then drag a glowing line to a minion
  // and release on it. Fortify targets "a minion" — your warband OR a tavern offer (not the
  // tavern spell); a tavern buff rides in when the offer is bought. Release off a minion to
  // cancel; a plain click stays armed for a follow-up click.
  useEffect(() => {
    // A VIEWER (replay / spectator) never aims with their own mouse (R-SPECTATE-AIM-01): the watched player's aim is
    // drawn from their broadcast cursor (`SpectatorCursor`), which also owns the target highlight.
    if (viewing) return;
    if ((!heroArmed && !equipArmed) || inCombat) {
      dragStore.set({ aimTargetUid: null, aimHeldUid: null });
      if (equipFirstUid !== null) setEquipFirstUid(null); // the aim ended: a held first pick goes with it
      return;
    }
    // CASCADES (owner 2026-11-29). A TRIBE-GATED Equipment ("a friendly Beast", `targetTribe`) lights only
    // that type; a TWO-AIM Equipment (`secondTarget`; none since the Culling Knife went to one aim, 2026-11-30) takes its first pick, holds it lit, and fires on
    // the second. The picker asks the reducer's own aim rule (`equipmentAimLegal`), so the two cannot disagree.
    const equipDef = equipArmed ? selectedEquipmentDef(run) : undefined;
    const equipFirst = equipDef?.secondTarget ? equipFirstUid : null;
    let moved = false;
    // A press that STARTS after the aim armed (R-TOUCH-AIMTAP-01): the second tap of tap-power-then-tap-minion. A finger
    // tap sends no pointermove, so `moved` alone left the power armed forever on a phone (owner 2026-10-18 audit).
    let pressedSinceArm = false;
    // Fortify may buff a tavern offer; Gild / Encore are warband-only (you can't gild or replay an
    // unbought offer), so they only accept warband targets.
    // An Equipment aims at YOUR board (Bloodpot, Soul Jar) or, for a Shop-aimed one (Napkin), at the Shop row.
    const equipAimsShop = equipArmed && selectedEquipmentDef(run)?.targetMode === 'shop';
    const sel = equipArmed
      ? (equipAimsShop ? `[data-zone="tavern"] .row .card[data-uid]${SB_FOE_EXCLUDE}` : '[data-zone="warband"] .row .card[data-uid]')
      : heroTargetsTavernOnly
      ? `[data-zone="tavern"] .row .card[data-uid]${SB_FOE_EXCLUDE}` // Albus upgrades the SHOP, never your board
      : heroTargetsTavern
        ? `[data-zone="warband"] .row .card[data-uid], [data-zone="tavern"] .row .card[data-uid]${SB_FOE_EXCLUDE}`
        : '[data-zone="warband"] .row .card[data-uid]';
    // R-TARGET-03 (owner 2026-09-18): an aimed Equipment never lands on the body that granted it — the reducer
    // refuses the self-aim, so the picker must not light it up either. `equipmentAimLegal` is the whole rule the
    // reducer enforces (its own body, the Equipment's tribe, a Shop MINION for a Shop-aimed one), in one place.
    // Hit-tested against rects measured ONCE per aim (refreshed off the input path), never `elementFromPoint` per
    // move: a hit test is a layout read, 1,813 of them in the owner's 2026-09-30 capture (`aimRectCache.ts`).
    const rects = createAimRectCache(sel);
    const minionAt = (x: number, y: number): { uid: string } | null => {
      const uid = rects.hit(x, y);
      if (!uid || uid === run.spell?.uid) return null; // a minion, never the spell
      // The ONE aim rule (`equipmentAimLegal`, sim): never its own granting body, an off-tribe first pick, a Shop
      // spell, a full hand for a hand-bound Equipment; with a first pick held, the second aim is a different minion.
      if (equipArmed && !equipmentAimLegal(run, uid, equipFirst)) return null;
      // Displace can't target a golden (triple) — it never lights up as a valid pick.
      // Swap's own rule, never an Equipment's (R-TARGET-EQUIP-GOLDEN-01).
      if (heroAimRefusesGolden(equipArmed, heroTargetsNoGolden, !!run.board.find((c) => c.uid === uid)?.golden)) return null;
      if (heroArmed && !heroAimLegal(uid)) return null;
      return { uid };
    };
    // ANCHOR: measured ONCE per aim. The hero-power button cannot move while you're aiming, so re-reading
    // its rect on every pointermove was pure waste (and the same "cache the reads" rule the drag path
    // already follows via `insertRectsRef`).
    //
    // ...and it must be the button that is ACTUALLY ARMED. `.statusbar .heropowerbtn` matches the FIRST power
    // button in document order, which is always the hero's native one — so aiming Equipment drew its line out
    // of the hero power instead (owner report 2026-08-28). Three buttons can exist at once now (native, a
    // second power, Equipment), so the anchor is chosen from what is armed rather than from what is first.
    const anchorSel = equipArmed
      ? '.statusbar .equipslot .heropowerbtn'
      : heroArmedSlot === 1
        ? '.statusbar .heropanel2 .heropowerbtn'
        : '.statusbar .heropanel:not(.heropanel2):not(.equipslot) .heropowerbtn';
    const anchorEl = document.querySelector(anchorSel)
      // Fall back to the first button, then the hero frame — an anchor is better than no aim line at all.
      ?? document.querySelector('.statusbar .heropowerbtn')
      ?? document.querySelector('.statusbar .hero .f');
    if (!anchorEl) { rects.dispose(); return; }
    const ar = anchorEl.getBoundingClientRect();
    const ox = ar.left + ar.width / 2;
    const oy = ar.top + ar.height / 2;

    // The aim line is drawn by PIXI, not React — so the cursor coordinates never need to be React state.
    // Only `targetUid` does (it drives the `targeted` highlight on a card). Previously every pointermove
    // called setAim() with a fresh object, re-rendering the largest component in the app at pointer rate
    // (well above 60Hz on a gaming mouse). Now: coordinates go straight to pixiFx, and we setState ONLY
    // when the hovered target actually changes — which is a handful of times per aim instead of hundreds.
    let raf = 0;
    let pending: { x: number; y: number } | null = null;
    let lastUid: string | null = null;
    const flush = (): void => perfMonitor.measure('input:aim-flush', () => {
      raf = 0;
      const pt = pending;
      pending = null;
      if (!pt) return;
      const target = minionAt(pt.x, pt.y);
      const uid = target?.uid ?? null;
      pixiFx.setAimLine({ x: ox, y: oy }, { x: pt.x, y: pt.y }, !!target, getAimFxConfig(), HERO_AIM_DEF_ID); // gold: it comes from your hero, not a card
      if (uid !== lastUid) {
        lastUid = uid;
        dragStore.set({ aimTargetUid: uid }); // rare — only when you cross onto/off a different minion
      }
    });
    const move = (e: PointerEvent): void => perfMonitor.measure('input:pointermove', () => {
      moved = true;
      // rAF-coalesced: a 1000Hz mouse still produces at most one update per frame.
      pending = { x: e.clientX, y: e.clientY };
      if (!raf) raf = requestAnimationFrame(flush);
    });
    const up = (e: PointerEvent): void => perfMonitor.measure('input:pointerup', () => {
      if (e.button === 2) return; // a right-click only ever backs out (`disarm` below), even released over a minion
      // The release of the press that ARMED it (no move, no new press) stays armed for a follow-up tap / click.
      if (!aimReleaseResolves(moved, pressedSinceArm)) return;
      const target = minionAt(e.clientX, e.clientY);
      if (target && !timeUp) {
        // EQUIPMENT and a hero power share the aim gesture but are different actions — and different usage
        // budgets. Whichever is armed is the one that fires; arming either clears the other (see the store).
        if (equipArmed && equipDef?.secondTarget && equipFirst === null) {
          // The first of two aims: hold it lit and stay armed. Nothing is dispatched, so backing out costs nothing.
          dragStore.set({ aimHeldUid: target.uid });
          setEquipFirstUid(target.uid);
          return;
        }
        playAimed(target.uid, () => useGame.getState().run, () => {
          if (equipArmed) dispatch(equipFirst !== null ? { type: 'activateEquipment', targetUid: equipFirst, targetUid2: target.uid } : { type: 'activateEquipment', targetUid: target.uid });
          else dispatch({ type: 'heroPower', uid: target.uid, slot: useGame.getState().heroArmedSlot }); // Void: fire the ARMED slot's power
        });
        // The authored 'hero-power-target' FX at the targeted unit (owner ask 2026-08-14). Feed the click
        // point to source/target AND cursor — the def anchors on `cursor`, which is ORIGIN if unsupplied.
        const p = { x: e.clientX, y: e.clientY };
        // THE AUCTIONEER'S PULSE has its own authored effect + clip (owner 2026-08-30), and it plays INSTEAD
        // of the generic spark rather than on top of it: `auctioneer-hp` is four layers of particles and two
        // shockwaves, and stacking the generic burst under that reads as two effects fired by accident.
        //
        // Anchored on the MINION, not on the pointer. The owner's ask is "played on the target minion" and
        // the def's own layers all anchor `target`, so the click point — which can land anywhere on a card,
        // including its corner — is the wrong origin. `minionAt` already found the element, so its rect gives
        // the true centre for free.
        // The FIRED power's FX: the armed slot's wielded power, so a Mimic wearing Pulse gets it and an Auctioneer who
        // shifted Pulse away does not (R-HERO-POWER-REPLACED-01).
        const isAuctioneer = !equipArmed && activePowers(useGame.getState().run)[useGame.getState().heroArmedSlot]?.kind === 'replayBattlecry';
        if (isAuctioneer) {
          // The same selector `minionAt` used to FIND it, so the two cannot disagree about what a targetable
          // minion is. Falls back to the click point if the card has gone (it cannot have, on this frame —
          // but an FX is never worth a crash).
          const el = document.querySelector<HTMLElement>(`[data-zone="warband"] .row .card[data-uid="${target.uid}"]`);
          const r = el?.getBoundingClientRect();
          const c = r ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : p;
          // The UID travels too, not just the point (see `playDefUids.test.ts`). Every layer here is Pixi
          // today, which needs only coordinates — but a def that omits the uid keeps working right up until
          // someone adds a `react` layer to it, and then animates nobody. That defect shipped three times in
          // one day, which is why the guard exists; passing it costs nothing.
          playDef('auctioneer-hp', { source: c, target: c, cursor: c }, { uids: { target: target.uid } });
          sfx.auctioneerPower();
        } else {
          // An Equipment with an effect of its own sends that instead (the use cue above).
          if (!equipArmed || !equipDef?.useFxId) playPowerSent(anchorEl, target.uid, p, equipArmed);
        }
      } else if (equipArmed) armEquipment(); // released on nothing — cancels, spending no Gold and no use
      else armHero(); // released without a valid target — snaps back / cancels
    });
    const press = (e: PointerEvent): void => { if (e.button === 0) pressedSinceArm = true; };
    // Right-click and Esc back out of a power or Equipment aim the way they back out of a card's (R-TARGET-CANCEL-01).
    const disarm = (): void => { if (equipArmed) armEquipment(); else armHero(); };
    const rightClick = (e: MouseEvent): void => {
      if ((e as PointerEvent).pointerType === 'touch') return;
      e.preventDefault();
      e.stopPropagation();
      disarm();
    };
    const escape = (e: KeyboardEvent): void => {
      if (e.key !== 'Escape' || escapeHasOwner(useGame.getState())) return;
      e.stopImmediatePropagation();
      disarm();
    };
    document.body.classList.add('aimpower'); // no card preview while this is on (R-AIM-PREVIEW-01)
    window.addEventListener('pointerdown', press, true);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('contextmenu', rightClick, true);
    window.addEventListener('keydown', escape, true);
    return () => {
      if (raf) cancelAnimationFrame(raf);
      rects.dispose();
      document.body.classList.remove('aimpower');
      window.removeEventListener('pointerdown', press, true);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('contextmenu', rightClick, true);
      window.removeEventListener('keydown', escape, true);
    };
  }, [heroArmed, equipArmed, equipFirstUid, armEquipment, heroArmedSlot, heroTargetsTavern, heroTargetsTavernOnly, heroTargetsNoGolden, heroAimLegal, run.board, run.shop, run.equipment, run.hand.length, run.runeforgeOffer, run.spell?.uid, timeUp, dispatch, armHero, inCombat, viewing]);

  // Targeted Battlecry (Toxin Tender): the dropped minion stands in its slot, still in `run.hand`, with a pending
  // target — aim a glowing line from it to a friendly minion and click to grant the keyword (mirrors the Hero Power).
  // A click off target, a right-click or Esc sends it back to hand with nothing played (R-TARGET-CANCEL-01).
  const pendingTarget = run.pendingTarget;
  const equipAimPrompt = equipArmed ? selectedEquipmentDef(run)?.aimPrompt?.[equipFirstUid !== null ? 1 : 0] : undefined;
  // The targeting pill's text: "Select a <noun> to <what the pick does>", read off the pending card's live view.
  const pendingView = pendingTarget ? (boardViews.get(pendingTarget.uid) ?? handViews.get(pendingTarget.uid)) : undefined;
  const pendingShown = pendingView ? (pendingView.golden ? (pendingView.goldenText ?? pendingView.text) : pendingView.text) : undefined;
  const targetPromptSegs = useMemo(
    () => (pendingTarget ? targetPromptFor(run, pendingShown, spellBonus, spellBonusH) : null),
    [pendingTarget, run, pendingShown, spellBonus, spellBonusH],
  );
  // Which board minions are valid picks for the pending targeted Battlecry — all friends for an
  // unrestricted pick (no targetTribe), or only the required tribe (never self) for a restricted one
  // (Toxin Tender → Undead).
  const isPendingTarget = useCallback((uid: string): boolean => {
    if (!pendingTarget) return false;
    const def = CARD_INDEX[pendingTarget.cardId];
    // Common Ground: the SECOND pick can't be the first minion (averaging with itself is a no-op).
    if (pendingTarget.spell && uid === pendingTarget.spellFirstUid) return false;
    // R-TARGET-03 (owner 2026-09-18, global): an aimed Shout never picks its own body (the reducer refuses it).
    if (uid === pendingTarget.uid) return false;
    // Runes can LIFT a tribe restriction (Rune of Open Appetite frees the Appetite Agent's aim), so the aim UI
    // asks the same helper the reducer's target check does. Reading `def.targetTribe` here directly would let
    // the UI refuse a pick the reducer would have accepted — the rune would half-apply and read as broken.
    const aimTribe = effectiveTargetTribe(run, def);
    const c = run.board.find((b) => b.uid === uid);
    // Roomworks (owner 2026-10-10): only a minion with an End of Turn effect, through the reducer's own predicate.
    if (def && c && !battlecryTargetAllowed(def, c)) return false;
    if (!aimTribe) return true;
    if (uid === pendingTarget.uid) return false;
    return c ? isTribe(c, aimTribe) : false; // dual-types (Bane = Dragon/Demon) are valid picks
  }, [pendingTarget, run]);
  useEffect(() => {
    // A pending target in the WATCHED run is the player's aim, not the viewer's (owner 2026-10-15: "when a player has a
    // targeting animation out, it actually goes to the spectator's mouse position if moved"; R-SPECTATE-AIM-01). No
    // listener here: `SpectatorCursor` draws it from the player's cursor and lights their target.
    if (viewing) return;
    if (!pendingTarget || inCombat) {
      dragStore.set({ aimTargetUid: null });
      return;
    }
    // A tribe-restricted Battlecry (Toxin Tender → a friendly Undead, never self) only accepts matching
    // targets; an unrestricted one (no targetTribe) accepts any friendly minion.
    const def = CARD_INDEX[pendingTarget.cardId];
    const valid = (uid: string): boolean => {
      if (pendingTarget.spell && uid === pendingTarget.spellFirstUid) return false; // Common Ground: not the first pick
      if (uid === pendingTarget.uid) return false; // R-TARGET-03: never itself (every aimed Shout)
      const c = run.board.find((b) => b.uid === uid);
      if (def && c && !battlecryTargetAllowed(def, c)) return false; // Roomworks: an End of Turn minion only
      const aimTribe = effectiveTargetTribe(run, def); // after runes: Open Appetite lifts the Agent's Demon rule
      if (!aimTribe) return true;
      if (uid === pendingTarget.uid) return false;
      return c ? isTribe(c, aimTribe) : false; // dual-types (Bane) are valid picks
    };
    // An `any` Choose One (Crest of the Climb) may land on a TAVERN offer as well as a warband minion — the
    // reducer's target pool says so, so the picker has to offer it, or choosing "+4 Attack" would silently
    // narrow the spell to the board (it could always hit an offer when the drag did the aiming).
    const aimsTavern = pendingTarget.deferredPlay && !pendingTarget.shoutAim && def?.target === 'any';
    // Cached hit-testing, as in the hero-power aim above (`aimRectCache.ts`): no layout read on the move path.
    const boardRects = createAimRectCache('[data-zone="warband"] .row .card[data-uid]');
    const shopRects = aimsTavern ? createAimRectCache(`[data-zone="tavern"] .card[data-uid]:not(.spellcard)${SB_FOE_EXCLUDE}`) : null;
    const minionAt = (x: number, y: number): { uid: string } | null => {
      const uid = boardRects.hit(x, y);
      if (uid && valid(uid)) return { uid };
      const offer = shopRects?.hit(x, y) ?? null;
      return offer ? { uid: offer } : null;
    };
    // Same treatment as the hero-power aim: anchor measured once (the source card can't move while you
    // aim), coordinates driven straight into Pixi, and React state touched only when the target changes.
    // Common Ground's source is a SPELL in HAND (not a board minion), so fall back to the hand card as the
    // aim origin — otherwise the picker never activates and the second target can't be chosen.
    const originEl = document.querySelector<HTMLElement>(`[data-zone="warband"] .row .card[data-uid="${pendingTarget.uid}"]`)
      ?? document.querySelector<HTMLElement>(`[data-zone="hand"] .card[data-uid="${pendingTarget.uid}"]`);
    if (!originEl) { boardRects.dispose(); shopRects?.dispose(); return; }
    const orr = restingRect(originEl); // a Shout minion may still be falling: aim from where it lands (R-PLAY-FREE-FALL-01)
    const ox = orr.left + orr.width / 2;
    const oy = orr.top + orr.height / 2;
    let raf = 0;
    let pending: { x: number; y: number } | null = null;
    let lastUid: string | null = null;
    const flush = (): void => perfMonitor.measure('input:target-flush', () => {
      raf = 0;
      const pt = pending;
      pending = null;
      if (!pt || isFalling(pendingTarget.uid)) return; // no arrow until it is down
      const target = minionAt(pt.x, pt.y);
      const uid = target?.uid ?? null;
      pixiFx.setAimLine({ x: ox, y: oy }, { x: pt.x, y: pt.y }, !!target, getAimFxConfig());
      if (uid !== lastUid) { lastUid = uid; dragStore.set({ aimTargetUid: uid }); }
    });
    const move = (e: PointerEvent): void => perfMonitor.measure('input:pointermove', () => {
      pending = { x: e.clientX, y: e.clientY };
      if (!raf) raf = requestAnimationFrame(flush);
    });
    const cancelAim = (): void => {
      if (pendingTarget.deferredPlay) { captureCoalesce(); dispatch({ type: 'cancelChoice' }); }
    };
    const pick = (e: PointerEvent): void => perfMonitor.measure('input:pointerdown', () => {
      if (e.button !== 0 || timeUp) return;
      const target = minionAt(e.clientX, e.clientY);
      if (target) {
        const before = useGame.getState().run;
        playAimed(target.uid, () => useGame.getState().run, () => dispatch({ type: 'battlecryTarget', targetUid: target.uid }));
        const cast = castByChoice(before, useGame.getState().run); // a Choose One spell is cast here, not when it was dropped (R-FX-CHOICE-CAST-01)
        if (cast) presentAction({ kind: 'cast', ...cast, at: { x: e.clientX, y: e.clientY }, targetUid: target.uid });
        return;
      }
      // CLICK AWAY = CANCEL (owner rulings 2026-08-28 and 2026-11-03, R-TARGET-CANCEL-01): nothing has been played, so
      // the card simply returns to hand untouched. A tap on empty space is this same pointerdown. Only a committed aim
      // from an older save ignores the click: its body is on the board, so there is nothing clean to back out to.
      cancelAim();
    });
    // Right-click backs out too. Capture phase, so the ping menu (R-PINGS) never opens over the aim it just closed; a
    // touch long-press is not a right-click and keeps its own meaning.
    const rightClick = (e: MouseEvent): void => {
      if (!pendingTarget.deferredPlay || (e as PointerEvent).pointerType === 'touch') return;
      e.preventDefault();
      e.stopPropagation();
      cancelAim();
    };
    // Esc backs out of the aim before it opens the menu; an open menu, book or inspect keeps its own Esc.
    const escape = (e: KeyboardEvent): void => {
      if (e.key !== 'Escape' || !pendingTarget.deferredPlay || escapeHasOwner(useGame.getState())) return;
      e.stopImmediatePropagation();
      cancelAim();
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerdown', pick);
    window.addEventListener('contextmenu', rightClick, true);
    window.addEventListener('keydown', escape, true);
    // No card hover while the aim is open (R-AIM-HOVER-01): the minions stop taking the pointer (styles.css).
    document.body.classList.add('aimpick');
    return () => {
      document.body.classList.remove('aimpick');
      if (raf) cancelAnimationFrame(raf);
      boardRects.dispose();
      shopRects?.dispose();
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerdown', pick);
      window.removeEventListener('contextmenu', rightClick, true);
      window.removeEventListener('keydown', escape, true);
    };
  }, [pendingTarget, timeUp, dispatch, inCombat, run.board, captureCoalesce, viewing]);

  // Reset the round clock at the start of each recruit wave, and whenever the hero picker opens or
  // closes (so wave 1 always begins at full time the moment a hero is chosen — even on a fresh run
  // that died on wave 1, where run.wave doesn't change). Recruit stays mounted across combat, but NOT
  // behind the title — the board unmounts there since 2026-08-30, so Continue is a fresh mount.
  // The clock lives in an external store (turnClock), NOT React state, so its per-second tick
  // re-renders only the tiny ring/rope subscribers — never the heavy card tree. See turnClock.ts.
  // Layout effect so the clock is full BEFORE the first paint (the store starts at 0 — without this the
  // first frame would flash "0" / a locked board until a passive effect ran).
  /**
   * The resume is a ONE-SHOT, and this effect can run more than once for the same turn — so remember which
   * wave we restored, or the second pass overwrites the restored clock with a full one.
   *
   * That is the whole of bug 9fceed6b (player report 2026-08-31: *"timer from saving and quitting is not
   * correct, it is restarting the timer from the beginning of the round"*). Quitting at 0:08 and pressing
   * Continue gave 0:20. The first pass applied 8 and consumed `pendingResumeSeconds`; the second saw `null`
   * and fell into the `else`, which opens the turn at full time.
   *
   * It began working this way when the board stopped being mounted behind the title (2026-08-30): Continue
   * used to be a re-render of a live component and is now a genuine MOUNT, and a mount is where an effect
   * gets invoked twice. The comment a few lines up still said "Recruit stays mounted" — it is corrected
   * below, because a stale claim like that is how the next person misreads this.
   */
  const resumedWaveRef = useSwapRef<number | null>(null, swapped);
  useLayoutEffect(() => {
    // Behind the title the clock is hidden and paused (via overlayOpen); the resumed value is applied the moment
    // showTitle flips back to false on Continue — this effect keys on showTitle precisely so that flip fires it.
    if (showTitle) return;
    if (run.mode === 'versus') return; // VERSUS: the shared server deadline sets the clock (useVersusRecruit)
    // A resume hands us the exact seconds the turn was quit with (owner ask 2026-08-24); consume it one-shot.
    // The DECISION lives in `turnClockReset` so it is testable without a DOM — see its tests, which pin the
    // second-pass case this effect gets wrong on its own.
    const next = turnClockReset({
      resume: useGame.getState().pendingResumeSeconds,
      resumedWave: resumedWaveRef.current,
      wave: run.wave,
      turnSeconds,
    });
    if (!next) return; // already restored this turn — leave the clock alone
    turnClock.set(next.set);
    if (next.consumeResume) {
      useGame.getState().clearPendingResume();
      resumedWaveRef.current = run.wave;
    }
    // `goldClockSeconds` re-opens the turn when the fuse's length changes mid-turn, which only Practice's timer
    // dropdown does (its wave changes ride `run.wave`). `turnSeconds` alone can't see it: a fuse turn and Practice's
    // ∞ both read 99999, so a running fuse switched to ∞ (or back) would otherwise keep its countdown. Re-opened, a
    // fuse turn parks and the start effect below relights it at the new length if its Gold is already spent — the
    // same "pick a new multiplier, get the full new turn" the plain clock always gave.
  }, [run.wave, turnSeconds, goldClockSeconds, heroSelecting, showTitle]);

  // THE GOLD FUSE LIGHTS once its Gold is spent in the turn (every lobby + Practice: 10 Gold, or the medal's
  // threshold in a ranked game → this round's standard
  // seconds; Gauntlet: 30 → 60 s): move the parked clock to the config's seconds. Declared AFTER the
  // reset above so, on any commit where both run, it sees the value the reset (or a Continue's resume) left — a
  // countdown already running, including seconds restored by Continue, is never restarted (`goldTurnClock`).
  // Layout effect, like the reset, so the plaque never paints the parked value once the threshold is met.
  useLayoutEffect(() => {
    if (goldClockGold == null || goldClockSeconds == null || showTitle) return;
    const next = goldTurnClock({ clock: { gold: goldClockGold, seconds: goldClockSeconds }, goldSpent: run.goldSpentThisTurn ?? 0, current: turnClock.get() });
    if (next != null) turnClock.set(next);
  }, [goldClockGold, goldClockSeconds, goldClockWaits, run.wave, heroSelecting, showTitle]);

  /**
   * REPLAY PACING for the shop clock (owner report 2026-08-30: *"speed doesnt change the time's speed"*).
   *
   * The countdown below is the one clock in the game that free-ran on wall time: a literal
   * `setTimeout(tick, 1000)`. Playback speed scales how fast FRAMES advance, so at 3x a recorded turn went by
   * in a third of the time while the timer on screen still counted one second per real second — the replay
   * and its own clock disagreeing on how long the turn was.
   *
   * Dividing the tick by the speed keeps them telling the same story. Live play has no `replaySession`, so
   * the divisor is 1 and nothing about the real game's timing changes.
   */
  const replaySpeed = useGame((st) => st.replaySession?.speed ?? 1);
  // The "Good Luck" game-start intro is up: the countdown below holds until it ends or is skipped.
  const introPlaying = useGoodLuckIntroActive();
  const tickMs = (): number => 1000 / Math.max(0.1, replaySpeed);
  // THE CLOCK-WINDOW SELL BONUS (Thymepiece, owner rework 2026-10-21): the reducer never reads a clock, so the
  // tick below is what ENDS the window — it dispatches `sellWindowExpired` the moment the clock crosses
  // `untilClock`. Read through a ref rather than a dep: adding the window to the effect's deps would restart
  // the self-scheduling loop on every activation and hand the player a free partial second each time.
  const sellWindowRef = useRef(run.sellBonusWindow);
  sellWindowRef.current = run.sellBonusWindow;
  // The announcer's TimeRunningOut hears only a REAL clock (never the tutorial's / God sandbox's infinite one).
  // A ref, not a dep, for the same reason as the window above: the loop must not restart when it flips.
  const infiniteClockRef = useRef(infiniteClock);
  infiniteClockRef.current = infiniteClock;

  // Round timer: count down each recruit turn; at 0 the player is forced into combat (paused while a
  // Discover pick is open, and frozen while the hero picker is open). UI-only — the engine is untimed.
  // A self-scheduling loop (not keyed on `seconds`, which no longer lives in React state): it reads/
  // writes turnClock directly, so ticking never re-renders Recruit. The reset effect above runs first
  // on a new turn (effect order), so the clock is back at full time before this re-schedules.
  useEffect(() => {
    // `chooseOne` is a forced mid-play decision like a Discover, so the timer pauses for it. An AIM (`pendingTarget`) is
    // not (owner 2026-11-03, R-TIMER-AIM-01): the clock runs under it, and 0:00 closes it like a cancel, card back in
    // hand. That close is what keeps the old softlock shut (owner report 2026-07-22: an aim the UI would not let you
    // answer at 0:00, with End Turn refused too).
    // The "Good Luck" intro holds the clock too (owner ask 2026-09-24): the turn starts at full time the moment
    // the intro fades or is skipped. The gate itself lives in `turnClockMayTick` so it is testable.
    if (run.mode === 'versus') return; // VERSUS: the shared server deadline drives the clock (useVersusRecruit)
    if (!turnClockMayTick({
      recruitPhase: run.phase === 'recruit',
      decisionOpen: shopDecisionOpen(run),
      heroSelecting,
      overlayOpen,
      introPlaying,
      // The clock starts once the return wipe has come to rest (nothing is playable under the curtain). It does NOT
      // wait for the Start of Turn beats: the Shop is playable while they play (owner 2026-09-27: "maybe just start
      // the clock as normal though since you can play right away"; R-SOT-TIMER-01).
      // Nor does it run while the board rebuilds after a rune is taken: nothing is playable there either (R-RUNEFORGE-BREAK-01).
      transitionPlaying: wipe !== 'idle' || forgeBusy,
      settingsOpen,
      clockWaiting: goldClockWaits, // a Gold Fuse turn (any lobby / Practice / Gauntlet) before its Gold is spent: no clock yet
    })) return;
    let id = 0;
    const tick = (): void => {
      const cur = turnClock.get();
      if (cur <= 0) { turnClock.halt(); return; } // at 0 the timer just stops — actions lock (except End Turn); no auto-combat
      // ONE STEP OF THE CLOCK (R-VERSUS-CLOCK-LOCK-01): the lock lands on the very step that shows 0:00, never on the one
      // that shows 0:01, so the last displayed second is a whole second of play (`shopClockStep`).
      const { next, expire } = shopClockStep(cur);
      if (expire) {
        sfx.turnExplode(); // timer hits 0 — shop locks; syncs with the charge glyph's completion flash
        captureCoalesce(); // a minion held in a slot under an aim glides home as the lock closes the aim (R-TIMER-AIM-01)
        // …and the ENGINE locks with it (owner 2026-09-30, R-TIMER-LOCK-01: "make sure hero powers cant be used after
        // timer ends"). A real action, like Thymepiece's expiry, so the reducer refuses the Shop's player actions
        // (`blockedByShopClock`) and a recording replays the lock where it was lived.
        dispatch({ type: 'shopClockExpired' });
      }
      turnClock.set(next);
      if (!infiniteClockRef.current) {
        observeTurnClock(next, run.wave); // the announcer's "Low on time" warning (15 s left, every Shop turn)
        // THE FINAL COUNTDOWN (owner 2026-10-07): a clock tick on FIVE, FOUR, THREE, TWO, ONE, building as it goes; the
        // explosion above owns 0:00. Fired from this tick, so whatever holds the clock holds the count with it.
        if (next >= 1 && next <= 5) sfx.turnTick(next);
        else if (next > 5 && next <= 10) sfx.warmTurnTick();
      }
      // Thymepiece's window closes on the SAME tick that moves the clock, so whatever pauses this loop (a
      // Discover, a Choose One, hero select — the effect's gate above) pauses the window with it. Once:
      // the reducer clears the window, so the next tick reads none. Replay pacing divides this tick too, so a
      // recorded window plays back over the same clock-seconds it was lived in.
      const win = sellWindowRef.current;
      if (win && win.untilClock !== null && next <= win.untilClock) dispatch({ type: 'sellWindowExpired' });
      if (next <= 0) { turnClock.halt(); return; }
      id = window.setTimeout(tick, turnClock.startSecond(tickMs(), performance.now()));
    };
    // A clock at 0 has nothing to run (a re-run of this effect after time-up must not report it as ticking).
    if (turnClock.get() <= 0) { turnClock.halt(); return; }
    // Resume a held second where it stopped (R-TIMER-SYNC-01): `startSecond` returns only what is left of it, and the
    // cleanup's `hold` freezes it for every reason this effect tears down. The charge glyph, its motes and the
    // charge-build sound all read this running/held state, so they stop and start with the clock, never on their own.
    id = window.setTimeout(tick, turnClock.startSecond(tickMs(), performance.now()));
    return () => { window.clearTimeout(id); turnClock.hold(performance.now()); };
  }, [run.phase, run.discover, run.questOffer, run.powerOffer, run.runeforgeOffer, run.chooseOne, run.ancients?.offer, heroSelecting, overlayOpen, settingsOpen, introPlaying, run.wave, replaySpeed, wipe, forgeBusy, sotPlaying, goldClockWaits, run.scoutedNextOpponent?.length]);

  // Detect a self-buff (a minion's own stats jump in the recruit phase) and fire its self-buff cue. The
  // readout itself is the badge's own job now — see the cut below.
  useEffect(() => {
    const prev = prevStatsRef.current;
    const next = new Map<string, Stats>();
    const newly: string[] = [];
    // A fresh Fodder eat this action: the EATERS' reaction is choreographed to the consume tendril's
    // ARRIVAL (the wiggle + delayed float) — suppress the instant stat-diff flash/float for them, or the
    // Demon pops twice (once now, once when the tendril lands — owner bug report 2026-07-16).
    const eatUids = new Set<string>();
    if (run.fodderEatenSeq !== prevEatFlashSeq.current) {
      prevEatFlashSeq.current = run.fodderEatenSeq;
      for (const ev of run.fodderEaten ?? []) eatUids.add(ev.eaterUid);
      for (const ev of run.shopEaten ?? []) eatUids.add(ev.eaterUid); // shop consumes suppress the pop the same way
    }
    // Only WHICH cards gained is needed now, not by how much: the exact delta used to feed the +X/+X float,
    // and the badge carries that itself since the float was cut (see below).
    for (const c of [...run.board, ...run.hand]) {
      const cur = { a: c.attack, h: c.health, r: rubyStats(c) };
      next.set(c.uid, cur);
      const p = prev.get(c.uid);
      if (!inCombat && p && cur.a + cur.h > p.a + p.h && !eatUids.has(c.uid)) newly.push(c.uid);
    }
    // Tavern offers can be buffed too (the hero power can Fortify a shop minion) —
    // track their effective stats (base + the stored offer buff) so they flash as well.
    for (const o of run.shop) {
      const base = CARD_INDEX[o.cardId];
      if (!base) continue;
      const cur = { a: base.attack + (o.atk ?? 0), h: base.health + (o.hp ?? 0), r: rubyStats(o) };
      next.set(o.uid, cur);
      const p = prev.get(o.uid);
      if (!inCombat && p && cur.a + cur.h > p.a + p.h) newly.push(o.uid);
    }
    prevStatsRef.current = next;
    // While the combat arena is up, keep the baseline synced (so re-entering recruit doesn't read a
    // stale jump) but never cue — a self-buff cue firing for the End-of-Turn buff that landed at
    // "Face the Omen" would be invisible with the arena covering the board anyway.
    if (inCombat) {
      return;
    }
    if (newly.length === 0) return;
    // The new source→target FX (tendril/descend) already lands on any target captured in `recruitBuffFx` this
    // action — skip the self-buff cue for those so it doesn't double up with the FX.
    const fxTargets = new Set(run.recruitBuffFx.map((e) => e.targetUid));
    // FLASHOVER'S FUSE on a SELF-buff (R-FX-FLASHOVER-FUSE-02): Matriarch's own +Health has no record (a self-buff is this
    // pulse's, not a tendril's), so the fuse is lit from the diff here. The layout pass above already holds its Attack;
    // `askFuse` moves that hold to the real ignite.
    if (hasFuseGiver(run.board)) {
      for (const uid of newly) {
        if (fxTargets.has(uid)) continue;
        const c = run.board.find((b) => b.uid === uid);
        const p = prev.get(uid);
        if (c && p) shopFuse(run.board, uid, c.attack - p.a, c.health - p.h)?.();
      }
    }
    // WELD (owner 2026-07-18): an Attachment fusing on gets its OWN cue — the converging ring + wiggle — so
    // the generic self-buff cue is suppressed for the minions this weld just landed on. Self-contained seq
    // check: only the render carrying a FRESH weld stamp suppresses, so a LATER buff on the same minion
    // cues normally.
    const freshWeld = run.weldFxSeq !== undefined && run.weldFxSeq !== weldStatSeqRef.current;
    weldStatSeqRef.current = run.weldFxSeq;
    const weldedNow = freshWeld ? new Set(run.weldFxUids ?? []) : new Set<string>();
    // …and the same for the body an Equipment's own use def is landing ON (`useFxTargetsBuffed` — Spiritbinder's
    // beam, 2026-09-22). That body has no `recruitBuffFx` entry by design (an Equipment with an authored def
    // skips the capture, so its def is the one cue), which would otherwise drop it straight into this pulse and
    // give one press a beam AND a burst — the double the 2026-08-11 ruling forbids. Narrow to the flagged
    // Equipment on purpose: an AIMED one's behaviour here is unchanged.
    const beamedNow = new Set(
      (run.equipFx ?? [])
        .filter((f) => f.kind === 'use' && f.targetUid && EQUIPMENT_INDEX[f.equipmentId ?? '']?.useFxTargetsBuffed)
        .map((f) => f.targetUid!),
    );
    // …and a Ruby is not a self-buff: its gem is its whole effect (R-RUBY-FX-01).
    const rubied = (u: string): boolean => { const p = prev.get(u), c = next.get(u); return !!p && !!c && onlyRubies(p, c); };
    // A Shard's crystal is the whole cue for what it gives the Core (R-FX-CORE-SHARD-01): no burst at the purchase.
    const inCore = shardsInCore(run.board), fedCore = inCore > coreBurstRef.current ? run.board.find((c) => c.core)?.uid : undefined;
    coreBurstRef.current = inCore;
    const burstable = newly.filter((u) => !rubied(u) && !fxTargets.has(u) && !weldedNow.has(u) && !beamedNow.has(u) && u !== fedCore && !forgedRef.current.has(u));
    // The pulse channel = shop SELF-buffs (a minion buffing itself — Ashscribe): `captureBuffFx` skips them (no
    // source→target pair for a tendril) so they land here rather than in `recruitBuffFx`. Played through the
    // bound self-buff def for the minion's card, via the SAME recruit cue runner rubyLanded/minionBuffed use.
    // WHAT THIS PLAYS, checked against `choreo/bindings.json` on 2026-09-22: `kinds.minionSelfBuffed` still
    // carries a GENERIC default — `self-buff-burst` — so every uid that reaches `burstable` DOES play something,
    // whether or not its card has its own `minionSelfBuffed` override. (The comment that used to sit here said
    // the 2026-09-02 owner ask had removed the default and that this fired nothing; that was wrong, and it is
    // exactly the fact the `beamedNow` filter above depends on. Deleting that filter on the strength of the old
    // comment would put a beam AND a burst on one press again.) One moment per self-buffer, keyed by its own
    // card; only fires when defs can play. Fire-and-forget (no teardown collected).
    if (burstable.length > 0 && canPlayDefs()) {
      for (const uid of burstable) {
        const cardId = runRef.current.board.find((c) => c.uid === uid)?.cardId;
        if (!cardId || sharesTribeGift(uid, cardId, run)) continue; // its own gain is in the tribe effect it plays
        runRecruitMomentCues(selfBuffMoment(uid, cardId), {
          cardIdOf: (u) => runRef.current.board.find((c) => c.uid === u)?.cardId ?? null,
          measure: (u) => {
            const el = document.querySelector<HTMLElement>(`[data-uid="${u}"]`);
            return leftSpotOf(u, el) ?? (el ? restingCenterOf(el) : null);
          },
        });
      }
    }
    // CUT (owner, 2026-08-04): the recruit-phase "+X/+X" float is gone, for the same reason the COMBAT one
    // went in `choreo/channels/float.ts` — the stat badge now carries its own change, withholding the new
    // number and rolling to it (`fx/statHold.ts`, and `Card`'s intrinsic roll for buffs nobody authored).
    // A float saying "+2/+2" beside a badge counting 4→6 is two things asking for the eye, in the same
    // place, at the same moment, saying the same thing. The generic green card-flash that used to draw the
    // eye here (`.cardbuff`) is retired too — the self-buff cue above and the badge's own roll carry that job.
  }, [run.board, run.hand, run.shop, inCombat, run.recruitBuffFx]);

  // SHOP WARD GAIN (owner ask 2026-09-08): a minion that GAINS Ward (`'DS'`) in the shop — a Battlecry / Shout /
  // rune granting Divine Shield — plays the Ward-gained effect (`playWardGained`, the one combat uses). A keyword board-diff, like the self-buff detector above.
  // Combat owns its own shieldGain cue (the `shieldUp` moment), so this idles during a fight.
  //
  // Two ways to gain it: an EXISTING minion transitions no-Ward → Ward, and a minion PLAYED THIS ACTION whose
  // own Shout grants it (Oathshield Orin — "Shout: gain Ward"), which arrives already warded in one reducer
  // action. The discriminator for a just-arrived minion is its CARD DEF: a base-Ward minion you BOUGHT lists
  // `'DS'` in its def and came with it (no blast); Orin's def has no `'DS'` and its Shout added it (blast).
  // A layout effect, so the card's own Ward is held before the first paint that would show it whole.
  const prevWardRef = useSwapRef<Map<string, boolean> | null>(null, swapped);
  // A keyword from a SHARD has no beam of its own: the crystal brings it, so it waits for the landing (R-FX-CORE-SHARD-01).
  const coreHeldRef = useSwapRef(shardsInCore(run.board), swapped);
  useLayoutEffect(() => {
    if (inCombat) { prevWardRef.current = null; return; }
    const prev = prevWardRef.current;
    if (prev && canPlayDefs()) {
      let wardBeams = 0;
      let formed = 0;
      for (const c of run.board) {
        if (!c.keywords.includes('DS')) continue;
        const had = prev.get(c.uid);
        if (had === true) continue; // already warded last render
        // `undefined` = new on the board this render: a GAIN only if the card doesn't grant Ward intrinsically
        // (an on-play Shout/Battlecry added it), not a bought base-Ward minion. `false` = an existing minion
        // that just transitioned to Ward — always a gain.
        if (had === undefined && (CARD_INDEX[c.cardId]?.keywords.includes('DS') ?? false)) continue;
        // GIVEN BY A SPELL OR A HERO POWER (R-FX-KEYWORD-ORIGIN-01): an EXISTING minion's Ward travels from the
        // pointer, the hero portrait or the hero power slot, and its dome and blast wait for the landing.
        const wardFrom = had === false && !(c.core && shardsInCore(run.board) > coreHeldRef.current) ? keywordOriginPoint(shopKeywordOrigin()) : null;
        if (wardFrom && launchKeywordBeam('DS', wardFrom, c.uid, { launchAt: wardBeams * KEYWORD_BEAM_GAP_MS, sound: wardBeams < KEYWORD_BEAM_SOUND_MAX })) { wardBeams++; continue; }
        const index = formed++, lead = c.core && shardsInCore(run.board) > coreHeldRef.current ? CORE_SHARD.land : fallLeadMs(), own = givesItselfWard(c.cardId); // its own Ward forms the calm way (R-FX-WARD-OWN-01)
        if (lead <= 0) { playWardGained(c.uid, c.cardId, { index, own }); continue; }
        // Given by a minion that is still falling (R-PLAY-FREE-FALL-01): the shell forms once it is down.
        holdKeywordLook('DS', c.uid, lead + 50);
        shopFxLater(() => { holdKeywordLook('DS', c.uid, 0); playWardGained(c.uid, c.cardId, { index, own }); }, lead);
      }
    }
    prevWardRef.current = new Map(run.board.map((c) => [c.uid, c.keywords.includes('DS')]));
  }, [run.board, inCombat]);

  // SHOP RISE GIVEN BY A PLAYED MINION (owner 2026-11-13, Runic Beetle's Rise option: "No beam played"). A mid-turn
  // play resolves without a presentation batch, so the keyword cue above never sees it. Read it off the board: a
  // minion that gains Rise in the action that lands a Rise-giving minion. A layout effect, so the dome is held
  // before the first paint that would show it. End of Turn grants arrive with no fresh giver and are left alone.
  //
  // GIVEN BY A SPELL OR A HERO POWER (R-FX-KEYWORD-ORIGIN-01, owner 2026-11-13): a Rise or Execute gained in an
  // action the store noted as a targeted spell leaves the POINTER; an untargeted spell, the HERO PORTRAIT; a hero
  // power (Lord of the Risen), the HERO POWER SLOT. Ward is the effect below (it owns the Ward-gained blast).
  const prevRiseRef = useSwapRef<Map<string, boolean> | null>(null, swapped);
  const prevExecuteRef = useSwapRef<Map<string, boolean> | null>(null, swapped);
  const prevFlurryRef = useSwapRef<Map<string, boolean> | null>(null, swapped);
  const prevCritRef = useSwapRef<Map<string, boolean> | null>(null, swapped);
  const prevTauntRef = useSwapRef<Map<string, boolean> | null>(null, swapped);
  const prevResilientRef = useSwapRef<Map<string, boolean> | null>(null, swapped);
  const runeGiftRef = useSwapRef('', swapped); // the last rune gift that left its badge
  const riseBeamOwnedRef = useSwapRef<{ seq: number; pairs: Set<string> }>({ seq: -1, pairs: new Set() }, swapped);
  useLayoutEffect(() => {
    if (inCombat) { prevRiseRef.current = null; prevExecuteRef.current = null; prevFlurryRef.current = null; prevCritRef.current = null; prevTauntRef.current = null; prevResilientRef.current = null; return; }
    const prev = prevRiseRef.current;
    const prevV = prevExecuteRef.current;
    const prevW = prevFlurryRef.current;
    const prevCR = prevCritRef.current;
    const prevT = prevTauntRef.current;
    const prevRW = prevResilientRef.current;
    // THE SHOP ROW TOO (owner 2026-11-13: "i can bulwark a minion in shop, it should get the same effect"): an offer's
    // keywords are its card's own plus any it was given (`ShopCard.keywords`).
    const beamUnits = keywordBeamUnits(run.board, run.shop);
    const claimed = new Set<string>();
    const claimedW = new Set<string>();
    if (prev) {
      const played = playedRiseGrants(prev, run.board);
      for (const g of played) if (launchShopRiseGiven(g, 'played')) claimed.add(g.target);
      // The Rise beam replaces the giver's buff tendril on the same minion (owner 2026-11-13, Runic Beetle).
      if (claimed.size > 0) riseBeamOwnedRef.current = { seq: run.recruitFxSeq, pairs: new Set(played.filter((g) => claimed.has(g.target)).map((g) => `${g.source}|${g.target}`)) };
    }
    // FLURRY GIVEN BY A PLAYED MINION (owner 2026-11-13, Runic Beetle's other option): its bound beam leaves the
    // minion that was just played, and replaces that minion's buff tendril on the receiver like the Rise beam does.
    if (prevW) {
      const pairs: string[] = [];
      for (const g of playedFlurryGrants(prevW, run.board)) {
        const b = bindingFor(g.cardId, 'flurryGiven');
        const giver = (): { x: number; y: number } | null => {
          const r = giverRect(g.source, document.querySelector(unitSelector(g.source)));
          return r && (r.width > 0 || r.height > 0) ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null;
        };
        if (b && launchKeywordBeam('W', giver, g.target, { def: b.def, gain: b.gain, launchAt: fallLeadMs(), later: shopTimeout })) { claimedW.add(g.target); pairs.push(`${g.source}|${g.target}`); }
      }
      if (pairs.length > 0) {
        const cur = riseBeamOwnedRef.current.seq === run.recruitFxSeq ? [...riseBeamOwnedRef.current.pairs] : [];
        riseBeamOwnedRef.current = { seq: run.recruitFxSeq, pairs: new Set([...cur, ...pairs]) };
      }
    }
    const at = prev && prevV && prevW && prevCR && prevT ? keywordOriginPoint(shopKeywordOrigin()) : null;
    // A RUNE gave it (R-RUNE-KEYWORD-GIVEN-01): Shallow Graves to the card just bought, the Open Grave to the minion about to be destroyed.
    const saved = openGravePending(run);
    for (const g of [...(run.runeKeywordFx ?? []), ...(saved ? [{ rune: 'rune_open_grave', uid: saved, keyword: 'R' }] : [])]) {
      const key = `${run.seed}|${g.rune}|${g.uid}|${run.wave}`, badge = runeSlotPoint(g.rune);
      if (!prev || runeGiftRef.current === key || !badge || !isBeamKeyword(g.keyword)) continue;
      runeGiftRef.current = key;
      launchKeywordBeam(g.keyword, badge, g.uid);
    }
    if (at) {
      // A promise for the next combat (`promised`) shows as that fight opens, unless an Equipment made it: Poop's Taunt and Rise.
      const byEquipment = shopKeywordOrigin()?.kind === 'equipment';
      const has = (c: (typeof beamUnits)[number], kw: BeamKeyword): boolean => c.keywords.includes(kw) && (byEquipment || !c.promised?.includes(kw));
      let k = 0;
      const fed = shardsInCore(run.board) > coreHeldRef.current ? run.board.find((c) => c.core)?.uid : undefined;
      // A Shard's gift of a keyword (Resonant) leaves the Core once the Shard is in it (R-FX-CORE-GIFTS-01).
      const from = fed === undefined ? at : (): { x: number; y: number } | null => { const r = document.querySelector(unitSelector(fed))?.getBoundingClientRect(); return r && r.width > 0 ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null; };
      for (const c of beamUnits) {
        if (c.uid === fed) continue;
        const gains: BeamKeyword[] = [];
        if (prev!.get(c.uid) === false && has(c, 'R') && !claimed.has(c.uid)) gains.push('R');
        if (prevV!.get(c.uid) === false && has(c, 'V')) gains.push('V');
        if (prevW!.get(c.uid) === false && has(c, 'W') && !claimedW.has(c.uid)) gains.push('W');
        if (prevCR!.get(c.uid) === false && has(c, 'CR')) gains.push('CR');
        if (prevT!.get(c.uid) === false && has(c, 'T')) gains.push('T');
        if (prevRW?.get(c.uid) === false && has(c, 'RW') && prevWardRef.current?.get(c.uid)) gains.push('RW'); // a plain Ward made Resilient (Warden x War)
        for (const kw of gains) { launchKeywordBeam(kw, from, c.uid, { launchAt: (fed === undefined ? 0 : CORE_SHARD.land) + k * KEYWORD_BEAM_GAP_MS, sound: k < KEYWORD_BEAM_SOUND_MAX }); k++; }
      }
    }
    prevRiseRef.current = new Map(beamUnits.map((c) => [c.uid, c.keywords.includes('R')]));
    prevExecuteRef.current = new Map(beamUnits.map((c) => [c.uid, c.keywords.includes('V')]));
    prevFlurryRef.current = new Map(beamUnits.map((c) => [c.uid, c.keywords.includes('W')]));
    prevCritRef.current = new Map(beamUnits.map((c) => [c.uid, c.keywords.includes('CR')]));
    prevTauntRef.current = new Map(beamUnits.map((c) => [c.uid, c.keywords.includes('T')]));
    prevResilientRef.current = new Map(beamUnits.map((c) => [c.uid, c.keywords.includes('RW')]));
    coreHeldRef.current = shardsInCore(run.board);
  }, [run.board, run.shop, inCombat]);

  // A MINION ARRIVING FROM ANY SOURCE (owner 2026-09-24: "all spell animations and sfx should be wired to play whenever
  // a spell or minion is cast/played from any source"). The player's own play lands with the landing dust
  // (`puffOnBoard`) and a sound; a minion a rune, hero power, quest, Discover, spell or Shout put on the board only
  // popped in, silent. Any NEW board uid in the Shop now gets the same landing dust and the summon sound. The player's
  // play is excluded (`playerPlacedRef`, it already has both), and so is a gild (the gild owns its card). The sound is
  // `sfx.summon`, gated per clip (a mass summon rings each clip once). End-of-Turn summons ride `cardSummoned`.
  const arrivalPrevRef = useSwapRef<Set<string> | null>(null, swapped);
  const arrivalTriplesRef = useSwapRef<number>(run.triplesMade ?? 0, swapped);
  useEffect(() => {
    const prev = arrivalPrevRef.current;
    const tripled = (run.triplesMade ?? 0) > arrivalTriplesRef.current;
    arrivalTriplesRef.current = run.triplesMade ?? 0;
    arrivalPrevRef.current = new Set(run.board.map((c) => c.uid));
    const placed = playerPlacedRef.current;
    playerPlacedRef.current = new Set();
    if (!prev || inCombat || run.phase !== 'recruit') return;
    const fresh = run.board.filter((c) => !prev.has(c.uid) && !placed.has(c.uid) && !(tripled && c.golden));
    // A body that arrives in the action that DESTROYED something (an Echo's summon into the freed slot, a Rise) lands
    // when the destroy beat ends (`choreographer/destroyBeat.ts`), with its card's pop (`destroyArrivals` below).
    const lead = fresh.length > 0 ? shopDestroyBeatRemainingMs() : 0;
    for (const c of fresh) {
      // A body summoned FROM THE HAND lands with its own dust and sound, on its landing (R-HANDSUMMON-FX-01).
      if (isHandSummonInFlight(c.uid)) continue;
      const land = (): void => { arrivalPuff(c.uid); sfx.summon(c.cardId); };
      const shout = drakkoPlan?.arriveAt.get(c.uid); // a Shout Drakko made go off again summoned it: it lands with that one
      if (shout !== undefined) { shopFxLater(land, lead + shout + 30); continue; }
      const echo = echoPlan?.arriveAt.get(c.uid); // one of Sylus's repeats summoned it: it lands with that repeat
      if (echo !== undefined) { shopFxLater(land, echo + 30); continue; }
      if (lead > 0) shopFxLater(land, lead); else land();
    }
  }, [run.board, inCombat]);

  // SUMMONED FROM HAND, Shop half (owner ask 2026-10-23, R-HANDSUMMON-FX-01): a Spirit's hand-summon fired in the
  // Shop (`summonCopyFromHandShop`) grows `handCopiedThisTurn` in the same commit that puts the copy on the board, so
  // the pair is exact: the hand card lifts out and travels to the new body, which crossfades in. The
  // same flight combat plays (`useCombatReplay`). A LAYOUT effect, so the body is hidden on its first painted frame.
  // Bodies End-of-Turn playback already drew (`eotSummons`) are on screen: nothing to fly.
  const eotShownRef = useSwapRef<Set<string>>(new Set(), swapped);
  useEffect(() => { for (const e of eotSummons) eotShownRef.current.add(e.uid); }, [eotSummons]);
  const handSummonPrevRef = useSwapRef<{ copied: readonly string[]; board: Set<string> } | null>(null, swapped);
  useLayoutEffect(() => {
    const prev = handSummonPrevRef.current;
    const copied = run.handCopiedThisTurn ?? [];
    handSummonPrevRef.current = { copied, board: new Set(run.board.map((c) => c.uid)) };
    if (inCombat) { eotShownRef.current.clear(); return; }
    if (!prev || run.phase !== 'recruit') return;
    launchHandSummonFlights(shopHandSummonFlights(prev.copied, copied, prev.board, run.board, run.hand, eotShownRef.current), findEl);
    // (the Shop's landing rings its own summon sound: the arrival effect below stands down for these bodies)
  }, [run.board, run.handCopiedThisTurn, inCombat]);
  useEffect(() => () => clearHandSummonFx(), [screenId]);

  // EVERY OTHER SUMMON, Shop half (R-FX-SUMMON-DRAWN-01): any minion the ROW has just gained, in the commit that shows it, so one a
  // beat holds back (End of Turn, a repeated Shout or Echo, a Quest's reward) is drawn when it is let go. Not the player's own play or
  // the Choose One it is previewing, a gild, a Rise coming back, or a Start of Turn arrival (it forms out of arcane dust): each of
  // those has its own. A LAYOUT effect declared after the hand's, so the card is hidden on its first painted frame.
  const rowSeenRef = useSwapRef<Set<string> | null>(null, swapped);
  const rowWasRef = useSwapRef<{ triples: number; held: readonly HeldGild[] | null; hand: ReadonlySet<string> }>({ triples: run.triplesMade ?? 0, held: null, hand: EMPTY_UIDS }, swapped);
  useLayoutEffect(() => {
    const prev = rowSeenRef.current, was = rowWasRef.current, shop = !inCombat && run.phase === 'recruit';
    rowSeenRef.current = shop ? new Set(displayBoard.map((c) => c.uid)) : null;
    rowWasRef.current = { triples: run.triplesMade ?? 0, held: gildHold, hand: new Set(run.hand.map((c) => c.uid)) };
    if (!prev || !shop) return;
    const tripled = (run.triplesMade ?? 0) > was.triples, back = new Set((run.shopDeathFx ?? []).filter((f) => f.kind === 'rise').map((f) => f.uid));
    const fresh = displayBoard.filter((c) => !prev.has(c.uid) && !was.hand.has(c.uid) && !playerPlacedRef.current.has(c.uid) && c.uid !== chooseOnePreview?.card.uid && !(c.golden && (tripled || was.held?.some((g) => g.uid === c.uid)))
      && !back.has(c.uid) && !sotArrivedRef.current.has(c.uid) && !isHandSummonInFlight(c.uid));
    if (fresh.length === 0) return;
    const fall = fallLeadMs();
    playSummons(fresh.map((c) => ({ uid: c.uid, el: findEl(c.uid), cardId: c.cardId, tribe: c.tribe, delay: destroyPopLive && destroyPop!.uids.has(c.uid) ? destroyPop!.ms : fall })));
  }, [displayBoard, run.hand, inCombat, run.phase]);
  useEffect(() => () => clearSummons(), [screenId]);


  /** Givers whose own gain is in the tribe effect they play this action (R-FX-SALE-GIVER-01). True: its number still waits for it. */
  const ownGiftRef = useRef(new Map<string, boolean>());

  // Replay a batch of captured buff-other events as source→target tendrils (living minion) or descends
  // (spell / Deathrattle / sourceless), using the same renderer as combat. Shared by the per-action watcher
  // below AND the End-of-Turn beat sequence (whose events come from the projection, since the real commit
  // lands after the phase flips — see `projectEndOfTurnSteps`).
  // `staggerMs` > 0 plays the events SEQUENTIALLY (one strike per step) — the EoT beats use it so a
  // per-z reward (Blueprint Cache's +2/+2 per Attachment) reads as N hits landing one after another,
  // not one simultaneous burst. Rects are measured at fire time (inside the timeout) so a late strike
  // still lands on the card's current position.
  // `impWave`: these events come with an Imp buff, so each Imp on the board shows the grin (R-IMP-GRIN-01).
  const replayBuffFxEvents = useCallback((all: RunState['recruitBuffFx'], staggerMs = 0, leadMs = 0, impWave = false): void => {
    // AN OVERFLOW is one effect, however many gifts it is made of (R-SQUATIMUS-WRAITHS-01): its records leave the list here.
    // …and so is a SPIN WHIP (R-SPINETAIL-WHIP-01): the hits and gains of Spinetail's Shout are one effect per fire.
    const wraiths = all.filter(isWraithGift), whips = all.filter(isWhipRecord), struck = strikeHits(all), events = wraiths.length || whips.length || struck.length ? all.filter((e) => !isWraithGift(e) && !isWhipRecord(e) && !isShopStrike(e)) : all;
    // Pinned NOW: the departure cache is rebuilt every render, and a staggered wave fires from a timeout after
    // later renders have already replaced it.
    const departedAtReplay = leftAt(departedCentreRef.current), owns = ownGiftRef.current;
    // An action that destroyed something plays its wave when the destroy beat ends (`choreographer/destroyBeat.ts`);
    // the departures stay pinned from NOW, so an Echo's tendril still leaves the slot its body died in.
    const body = (): void => {
    // A Shop action's own hits are played as it commits (`strikePlan`); these came with a beat or a parked wave, whose Health has settled.
    for (const v of planShopStrikes({ hits: struck, deaths: [], echoed: new Set(), travelOf: strikeTravelMs })?.volleys ?? []) {
      const slot = (uid: string) => departedAtReplay.get(uid);
      shopFxLater(() => playStrikeVolley({ sourceUid: v.sourceUid, cardId: v.cardId, hits: v.hits.map((h) => h.uid), travelMs: v.contactAt - v.launchAt }, slot), v.launchAt);
      shopFxLater(() => { for (const h of v.hits) floatShopDamage(h.uid, h.damage, slot); }, v.contactAt);
    }
    if (wraiths.length) playShopWraiths(wraiths, (uid) => departedAtReplay.get(uid));
    if (whips.length) { const { board } = runRef.current; playShopWhips(whips, board.map((c) => c.uid), (uid) => board.find((c) => c.uid === uid)?.cardId); }
    // What his hits set off (a minion that answers being hurt) waits for the first needle to land.
    const whipLead = whips.length ? WHIP_CLOCK.lead : 0;
    // One watcher sound per buffer per replay; its later plays are visuals only (R-FX-BUFF-WATCHER-01).
    const watcherRang = new Set<string>();
    const watcherRanks = buffSourceRanks(events ?? []);
    // Itemized per-z rewards tag their events with `fxWave` — every event in a wave fires TOGETHER (so all
    // the Mechs pulse at once) and the stagger applies only BETWEEN waves. Untagged events keep the old
    // per-event behaviour.
    const fireOne = (ev: RunState['recruitBuffFx'][number]): void => {
      // AN AUTHORED DEF REPLACES THE STOCK CUE (owner ruling 2026-08-11).
      //
      // A bound card plays its def through `runRecruitMomentCues` off the SAME `recruitBuffFx` entries this
      // loop draws tendrils from, so before this every bound card got both — Karwind rang AND threw a ribbon,
      // which reads as two effects for one event and is not what anyone authored.
      //
      // The rule is general rather than a Karwind special case: binding a def to a moment IS the statement
      // "I have authored what this looks like", so the default stops. Same shape as combat's `claimDamageFx`,
      // which suppresses the stock hit-burst for units a bound def covers.
      //
      // Keyed on the SOURCE card and `minionBuffed` — exactly the pair `runRecruitMomentCues` resolves for
      // this event (see its `bindingCard`), so the two can never disagree about whether a def is playing.
      // SET 4 SELF-DAMAGE (owner 2026-10-13): a HIT record (`damage`), not a buff. It plays the dealer's bound `damage`
      // def, the same binding combat resolves for that card: Eatah's ribbon from where it stood to each Beast it hit,
      // Hawg's burst on itself. Paced like every other record (its own `fxWave`, before the Health that follows).
      if (ev.damage) {
        const hit = bindingFor(ev.sourceCardId, 'damage');
        if (!hit || !canPlayDefs()) return;
        const hEl = findEl(ev.targetUid);
        const at = hEl ? restingCenterOf(hEl as HTMLElement) : null;
        if (!at) return;
        const from = ev.sourceUid === ev.targetUid ? at : resolveBuffSource({
          label: false,
          live: () => { const el = ev.sourceUid ? findEl(ev.sourceUid) : null; return el ? restingCenterOf(el as HTMLElement) : null; },
          lastSlot: () => { const d = ev.sourceUid ? departedAtReplay.get(ev.sourceUid) : undefined; return d ? { x: d.x, y: d.y } : null; },
        }).center ?? at;
        playDef(hit.def, { source: from, target: at, cursor: at }, { uids: { source: ev.sourceUid ?? null, target: ev.targetUid } });
        return;
      }
      // FLASHOVER'S FUSE (R-FX-FLASHOVER-FUSE-01): the Attack Flashover gave burns in along the Dragon's bottom edge. The rest
      // of this gain (its Health) keeps whatever presents it below.
      shopFuse(runRef.current.board, ev.targetUid, ev.attack, ev.health);
      // FRONT TO BACK, cast by a minion or a rune, claps its book on the minion instead of a tendril (R-FX-FRONT-TO-BACK-01).
      if (isFrontToBack(ev.spellId) && clapBook(findEl(ev.targetUid), [ev.attack + ev.health], { held: heldBooks })) return;
      // BLOODY ALE, cast by a minion or a rune, raises its sword over the minion (R-FX-BLOODY-ALE-01).
      const pourer = isBloodyAle(ev.spellId) ? ev.castByUid ?? ev.sourceUid : undefined;
      if (isBloodyAle(ev.spellId) && raiseSword(findEl(ev.targetUid), swordFrom(ev.sourceRuneId, pourer, pourer ? departedAtReplay.get(pourer) : undefined))) return;
      // CHAMPION'S ALE, poured by a minion or a rune, raises the minion on its arrow (R-FX-CHAMPION-ALE-01).
      if (isChampionsAle(ev.spellId)) {
        const by = ev.castByUid ?? ev.sourceUid, byEl = by && !ev.sourceRuneId ? findEl(by) : null, gone = by ? departedAtReplay.get(by) : undefined;
        const from = ev.sourceRuneId ? runeNodeCentre(ev.sourceRuneId) : byEl ? restingCenterOf(byEl as HTMLElement) : gone ? { x: gone.x, y: gone.y } : null;
        if (riseCard(findEl(ev.targetUid), { from, at: castStarts(1, false, ev.sourceRuneId ? runeCastTrailLeadMs() : 0) })) return;
      }
      // DEFENSIVE ALE, cast by a minion or a rune, sends its shield in behind the minion (R-FX-DEFENSIVE-ALE-01).
      if (isDefensiveAle(ev.spellId) && flyShields(shieldFrom('shop', ev.sourceRuneId, ev.castByUid ?? ev.sourceUid), findEl(ev.targetUid))) return;
      // Its bite plays off the moment cues and its On Watcher effect in the pre-pass below: no tendril.
      if (bindingFor(ev.sourceCardId, 'minionBuffed')) return;
      // A SPELL'S OWN EFFECT REPLACES THE CASTER'S TENDRIL (owner ruling 2026-09-24: "the growth and waking rift
      // effects should replace the tendril for a card that carried those effects, like fatecarver as an example").
      // The sim tags a buff a minion's cast produced (`spellId`); when that spell has a card-level cast effect, the
      // effect (played off `castFx`, `fx/spellCastFx.ts`) is the whole presentation of the cast. Unbound spells keep
      // their tendril. Legacy End-of-Turn beats replay these same events, so they follow the same rule.
      if (castFxReplacesTendril(ev.spellId)) return;
      const tEl = findEl(ev.targetUid);
      if (!tEl) return;
      // RESTING centres, not raw rects (owner report 2026-09-14): a minion that was JUST DROPPED is still mid-FLIP
      // — its element sits at the pointer's drop point under a transform — so a reaction that buffs the played
      // card itself (Aspect: "whenever you play a Spirit, 3 random friendly Spirits +1/+1" can draw the new
      // Spirit) sent its ribbon to the cursor. `restingCenterOf` reads the slot the card is settling into; the
      // Ward-gain cue above already measures this way.
      const target = restingCenterOf(tEl as HTMLElement);
      if (!target) return;
      // A RUNE'S CAST STEMS FROM THE RUNE (owner ruling 2026-09-24: "spells cast from runes and cards should use
      // the spell effects … they can stem from the rune if there needs to be a source position"). The buff has no
      // body to leave from, so it used to be routed sourceless and draw nothing; it now plays the spell's per-buff
      // row (an Ale's volley, Dragonflame's column) or, unbound, the stock trail, from the rune's node.
      if (ev.sourceRuneId && playRuneCastBuffFx({ runeId: ev.sourceRuneId, spellId: ev.spellId, target, targetUid: ev.targetUid })) return;
      // A MINION'S CAST of a spell with a per-buff row (a Mage-Pup's taught Dragonflame, a shop Rally's Dragonflame, an
      // Ale a minion poured) plays that row, exactly as the player's own cast does: Dragonflame's column on the minion,
      // an Ale's volley from the caster's body (owner 2026-09-24: "all spell animations and sfx should be wired to play
      // whenever a spell or minion is cast/played from any source"). It used to fall to the generic descend below.
      if (ev.spellId && !ev.sourceRuneId) {
        const casterUid = ev.castByUid ?? ev.sourceUid;
        const casterEl = casterUid ? findEl(casterUid) : null;
        const from = casterEl ? restingCenterOf(casterEl as HTMLElement) : null;
        if (playCastFanOutBuffFx({ spellId: ev.spellId, from, target, targetUid: ev.targetUid })) return;
      }
      // A FALLEN ECHO STREAMS FROM WHERE IT FELL (owner report 2026-09-16, Dawn Sentinel — `choreo/buffSource.ts`).
      // A `deathrattle` capture's body has already left the board — a shop destroy (Cage Breaker, Graverobber,
      // EMS), a Funeral on Loan return, a Reveler's sell — so `findEl` finds nothing; the departure cache still
      // holds the slot it stood in, and the tribe ribbon leaves from there. An Echo fired on a LIVING body
      // (Ossuary Rite, Deathsayer, the Reliquary) simply measures the body. Only a `spell` capture is sourceless.
      // A HERO POWER'S grant (Ancient of Bonds × Hunch): the generic tendril from the hero-power button, the shop
      // twin of the combat replay's `heroPowerBuffLabelFor` route. With no button measurable it falls through to
      // the sourceless path below.
      if (ev.fromHeroPower) {
        const btn = document.querySelector<HTMLElement>('.statusbar .heropanel:not(.heropanel2):not(.equipslot) .heropowerbtn')
          ?? document.querySelector<HTMLElement>('.statusbar .heropowerbtn');
        const br = btn?.getBoundingClientRect();
        if (br && (br.width > 0 || br.height > 0)) {
          fireBuffFx({ source: { x: br.left + br.width / 2, y: br.top + br.height / 2 }, target, cardId: '', tribe: 'neutral', sourceless: false, uids: { source: null, target: ev.targetUid }, ancient: ev.ancient });
          return;
        }
      }
      const src = resolveBuffSource({
        label: ev.kind === 'spell' || !ev.sourceUid,
        live: () => { const el = ev.sourceUid ? findEl(ev.sourceUid) : null; return el ? restingCenterOf(el as HTMLElement) : null; },
        lastSlot: () => { const d = ev.sourceUid ? departedAtReplay.get(ev.sourceUid) : undefined; return d ? { x: d.x, y: d.y } : null; },
      });
      // AN IMP BUFF GRINS (R-IMP-GRIN-01, owner 2026-12-17) instead of drawing the ribbon.
      if (impWave && grinsInShop(runRef.current.board, ev)) { grin(ev.targetUid, tEl, src.center ?? (ev.fromRune ? runeNodeCentre(ev.fromRune) : null)); return; } // a rune's from its badge (R-RUNE-IMP-GRIN-01)
      // THE UNDEAD AURA RISING IS THE SOUL EDGE (R-UNDEAD-SOUL-EDGE-01, owner 2026-12-17) instead of the ribbon.
      if (soulsInShop(runRef.current.auraFx, ev) && soulEdge(tEl) >= 0) return;
      fireBuffFx({
        source: src.center,
        target,
        cardId: ev.sourceCardId, tribe: ev.sourceTribe,
        sourceless: src.sourceless,
        uids: { source: ev.sourceUid, target: ev.targetUid },
        // A `trigger`-origin Ancient grant: still leaves the minion, plays the Ancient's own tendril (R-FX-ANCIENT-TENDRIL-02).
        ancient: ev.ancient,
        core: ev.core?.gift,
        gain: Math.max(0, ev.attack) + Math.max(0, ev.health),
        ...(isHornFx(ev) ? { shout: { fires: ev.shoutFires!, gain: ev.attack + ev.health } } : {}),
      });
      // …and a giver that raised itself too is lit like them, its number with it (R-FX-SALE-GIVER-01).
      if (ev.sourceUid && src.center && owns.has(ev.sourceUid) && tribeGift(ev)) {
        const uid = ev.sourceUid, ms = lightGiverShop(uid, src.center), held = ms === null ? null : heldFor(uid);
        if (ms !== null && held && holdOrigin(uid) === 'cue' && owns.get(uid)) { owns.set(uid, false); replaceHold(uid, held, { origin: 'cue', startAt: ms }); }
      }
    };
    // THE BUFFER'S ON WATCHER EFFECT, from EVERY buffer to each minion it buffs (R-FX-BUFF-WATCHER-01). Played off the
    // UNCOALESCED events: the coalescer below folds two Beardsleys buffing one Beast into one record, which would drop
    // the second Beardsley's watcher. Each buffer waits for its turn (`buffSourceDelayMs`), in step with its bite.
    for (const ev of events) {
      if (ev.damage || !ev.sourceUid || !bindingFor(ev.sourceCardId, 'minionBuffed')) continue;
      const sourceUid = ev.sourceUid;
      const el = findEl(sourceUid);
      const at = el ? restingCenterOf(el as HTMLElement) : (departedAtReplay.get(sourceUid) ?? null);
      if (!at) continue;
      const tEl = findEl(ev.targetUid);
      const to = tEl ? restingCenterOf(tEl as HTMLElement) : null;
      const mute = watcherRang.has(sourceUid);
      watcherRang.add(sourceUid);
      const play = (): void => playBuffSourceWatcher(ev.sourceCardId, sourceUid, { x: at.x, y: at.y }, to ? { uid: ev.targetUid, at: { x: to.x, y: to.y } } : undefined, mute);
      const wait = buffSourceDelayMs(watcherRanks.get(sourceUid));
      if (wait > 0) shopFxLater(play, wait); else play(); // paced steps drop under rapid input (fx/shopFxQueue.ts)
    }
    // Collapse K Brightwing tendrils to one per target before grouping — see `coalesceBuffFxByTarget`. This is
    // the fix for the "many Brightwings slow it down" jank: K×(M−1) ribbons → M−1, presentation-only.
    const coalesced = coalesceBuffFxByTarget(events);
    const waves = new Map<number, RunState['recruitBuffFx']>();
    coalesced.forEach((ev, i) => {
      const key = ev.fxWave ?? -1 - i; // untagged → its own wave, preserving per-event stagger
      const list = waves.get(key) ?? [];
      list.push(ev);
      waves.set(key, list);
    });
    // Cap the wave COUNT, not just the total duration — an Attachment build can produce ~30 waves, at which
    // point the per-wave gap collapses to a strobe.
    // Scheduled by `scheduleLands` like every other traversal — the tendrils are WAVES in the vocabulary's
    // terms: members of a wave land together, and `gap` spaces wave from wave. The group CAP that used to be
    // used to be a separate `coalesceWaves` is now `maxGroups`, so an Attachment build's ~30 waves collapse rather than
    // strobing. Events are indexed so a land can find the event it belongs to (a land carries a uid, and a
    // wave can hold several events for different targets).
    const ordered = [...waves.keys()].sort((a, b) => a - b).map((k) => waves.get(k)!);
    // Each land carries its EVENT's index, not the target uid: two records on one target (a stat spell's descend and
    // Hunch × Bonds' hero-power tendril, kept apart by `coalesceBuffFxByTarget`) must each play once, where a uid key
    // played the later one twice and dropped the other.
    const keyOf = new Map(coalesced.map((ev, i) => [ev, String(i)]));
    const byKey = new Map(coalesced.map((ev, i) => [String(i), ev]));
    const lands = scheduleLands(
      asWaves(ordered.map((wave) => wave.map((ev) => ({ uid: keyOf.get(ev)! })))),
      { gap: staggerMs, maxGroups: getBuffFxConfig().waveMaxCount },
    );
    // SET 4 SELF-DAMAGE (owner 2026-10-13: "it should show the health value like go down and stuff then back up"): a
    // HIT record withholds its damage on the target's Health badge the moment it lands (the badge drops), and rolls it
    // back up when that target's own +Health lands, one or more waves later. The committed board already holds the
    // net value, so the hold IS the dip: "show `damage` less than you are", released on the mend's schedule.
    const atOf = new Map<RunState['recruitBuffFx'][number], number>();
    for (const land of lands) { const ev = byKey.get(land.uid); if (ev) atOf.set(ev, land.at); }
    const mendAfterHit = (hit: RunState['recruitBuffFx'][number]): number => {
      const hitAt = atOf.get(hit) ?? 0;
      let best = Infinity;
      for (const [ev, at] of atOf) {
        if (ev.damage || ev.targetUid !== hit.targetUid || ev.health <= 0 || at <= hitAt) continue;
        if (ev.sourceCardId !== hit.sourceCardId && ev.sourceUid !== hit.sourceUid) continue;
        best = Math.min(best, at);
      }
      return Number.isFinite(best) ? best - hitAt : SELF_DAMAGE_HOLD_MS;
    };
    // SEVERAL TRIBE BUFFS ON ONE MINION, wave after wave (R-TRIBE-BUFF-01): each brings its own part of the number, the rest waits.
    for (const uid of new Set(lands.map((l) => byKey.get(l.uid)?.targetUid ?? ''))) {
      const his = lands.flatMap((l) => { const ev = byKey.get(l.uid); return ev?.targetUid === uid ? [{ ev, at: l.at }] : []; });
      if (his.length > 1 && !expectingHorns(uid) && his.every((h) => tribeGift(h.ev))) expectHorns(uid, his.map((h) => Math.max(0, h.ev.attack) + Math.max(0, h.ev.health)), his[his.length - 1]!.at + TRIBE_LATEST_MS);
    }
    // RED RAKE (R-FX-RED-RAKE-01): the hits a listed card deals together are ONE cast, from where it stands (or stood) to every
    // minion it hit. Each Health goes down as its own cut lands, and comes back up when its +Health does.
    const rakedAt = new Map<number, RunState['recruitBuffFx']>();
    for (const land of lands) {
      const ev = byKey.get(land.uid);
      if (ev?.damage && isRedRake(ev.sourceCardId)) rakedAt.set(land.at, [...(rakedAt.get(land.at) ?? []), ev]);
    }
    for (const [at, hits] of rakedAt) for (const cast of shopRakeCasts(hits)) {
      const end = (uid: string): BeatEnd => {
        const unit = findEl(uid) as HTMLElement | null, gone = unit ? undefined : departedAtReplay.get(uid);
        return { unit, slot: gone ? { cx: gone.x, cy: gone.y, w: gone.w } : null };
      };
      const fire = (): void => {
        const got = playRedRake({ source: { unit: end(cast.source) }, targets: cast.hits.map((h) => end(h.targetUid)) });
        cast.hits.forEach((ev, i) => {
          const hit = got?.hits[i] ?? 0;
          const dip = (): void => { floatShopDamage(ev.targetUid, ev.damage!, (uid) => departedAtReplay.get(uid)); holdStat(ev.targetUid, { health: ev.damage! }, { origin: 'cue', startAt: Math.max(got ? RAKE_DIP_MS : 0, mendAfterHit(ev) - hit), rollMs: SELF_DAMAGE_ROLL_MS }); };
          if (hit <= 0) dip(); else shopFxLater(dip, hit);
        });
      };
      if (at <= 0) fire(); else shopFxLater(fire, at);
    }
    for (const land of lands) {
      const ev = byKey.get(land.uid);
      if (!ev) continue;
      if (ev.damage && isRedRake(ev.sourceCardId)) continue; // its cast plays it, above
      const fire = (): void => {
        if (ev.damage) { floatShopDamage(ev.targetUid, ev.damage, (uid) => departedAtReplay.get(uid)); holdStat(ev.targetUid, { health: ev.damage }, { origin: 'cue', startAt: mendAfterHit(ev), rollMs: SELF_DAMAGE_ROLL_MS }); }
        fireOne(ev);
      };
      if (land.at + whipLead <= 0) fire();
      else shopFxLater(fire, land.at + whipLead);
    }
    };
    if (leadMs > 0) shopFxLater(body, leadMs); else body();
  }, [findEl]);

  // SHOP DAMAGE LANDS (R-FX-SHOP-STRIKE-01, owner 2026-12-26: "we need hit numbers and animations"): each volley leaves its source, and
  // as it lands every minion it hit shows the fight's damage number and loses the Health then, not in the commit. The window it
  // reserves is the destroy beat's, so everything that answers the hits (a buff, a Ruby, a summon) comes after them. A LAYOUT effect,
  // ahead of the numbers' own below: what a minion is given on top of its hit is withheld with it, and let go after.
  const prevStrikeSeq = useSwapRef(run.recruitFxSeq, swapped);
  useLayoutEffect(() => {
    if (run.recruitFxSeq === prevStrikeSeq.current) return;
    prevStrikeSeq.current = run.recruitFxSeq;
    const plan = strikePlan;
    if (!plan) return;
    const rapid = shopInputRapid(), here = new Set(run.board.map((c) => c.uid)), departed = leftAt(departedCentreRef.current), slot = (uid: string) => departed.get(uid);
    const later = (fn: () => void, ms: number): void => { if (ms <= 0) fn(); else shopFxLater(fn, ms); };
    if (!rapid) {
      startShopDestroyBeat(Math.max(shopDestroyBeatRemainingMs(), plan.landedAt + STRIKE.read));
      const owed = new Map<string, { health: number; at: number }>();
      for (const v of plan.volleys) for (const h of v.hits) { const o = owed.get(h.uid); owed.set(h.uid, { health: (o?.health ?? 0) - h.damage, at: Math.max(o?.at ?? 0, v.contactAt) }); }
      for (const [uid, o] of owed) if (here.has(uid)) holdStat(uid, { health: o.health }, { origin: 'cue', startAt: o.at + 60, rollMs: 1 });
    }
    for (const v of plan.volleys) {
      later(() => playStrikeVolley({ sourceUid: v.sourceUid, cardId: v.cardId, hits: v.hits.map((h) => h.uid), travelMs: v.contactAt - v.launchAt }, slot), v.launchAt);
      later(() => {
        for (const h of v.hits) {
          floatShopDamage(h.uid, h.damage, slot);
          if (rapid || !here.has(h.uid) || holdOrigin(h.uid) === 'effect') continue;
          // The badge drops by exactly this hit. What is still owed to it (a later volley, a buff that answered) keeps its own time.
          const held = heldFor(h.uid), next = { attack: held?.attack ?? 0, health: (held?.health ?? 0) + h.damage }, due = scheduleFor(h.uid);
          if (next.attack === 0 && next.health === 0) releaseStat(h.uid);
          else replaceHold(h.uid, next, { origin: 'cue', startAt: Math.max(120, (due?.startAt ?? 0) - v.contactAt) });
        }
      }, v.contactAt);
    }
  }, [run.recruitFxSeq]);

  // THE DESTROY BEAT'S NUMBERS (owner 2026-12-04, `choreographer/destroyBeat.ts`): in an action that destroyed something,
  // the buff wave waits for the death (below), so its numbers wait too, or every gain would land on the survivors while
  // the ghost is still dying. A LAYOUT effect, in the commit that raises them (the `holdStat` rule): `RowFlip`, a child,
  // has already started the window by now. Ruby lands keep their own hold; a hit record (`damage`) is not a gain.
  const prevDestroyHoldSeq = useSwapRef(run.recruitFxSeq, swapped);
  useLayoutEffect(() => {
    if (run.recruitFxSeq === prevDestroyHoldSeq.current) return;
    prevDestroyHoldSeq.current = run.recruitFxSeq;
    const lead = shopDestroyBeatRemainingMs();
    const own = new Map<string, boolean>();
    if (!inCombat) for (const c of run.board) if (sharesTribeGift(c.uid, c.cardId, run)) own.set(c.uid, false);
    ownGiftRef.current = own;
    // …and an Imp's number waits for its grin to sink in (R-IMP-GRIN-01). A Shout chain's Imps wait for their own link.
    const impWave = (run.auraFx ?? []).some((a) => a.tribe === 'demon');
    // …and a Dragonflame a minion or a rune cast: the number waits for the breath (R-DRAGONFLAME-BREATH-01). The player's own
    // cast carries no tag and holds its numbers in `fireSpellCastFx`.
    const breathed = run.recruitBuffFx.some((e) => e.spellId === 'sp_dragonflame' || isGrowth(e.spellId) || e.spellId === 'sparkplug' || (e.spellId !== undefined && e.spellId in SPELL_HIT) || (isFrontToBack(e.spellId) && canBook()) || (isChampionsAle(e.spellId) && canRise()) || (isBloodyAle(e.spellId) && canSword()) || (isDefensiveAle(e.spellId) && canShield()));
    // …and an Undead's number waits for its blades to meet (R-UNDEAD-SOUL-EDGE-01).
    const soulWave = (run.auraFx ?? []).some((a) => a.tribe === 'undead');
    // …and the Attack Flashover gave a Dragon waits for its fuse to ignite (R-FX-FLASHOVER-FUSE-01).
    const fuseBoard = hasFuseGiver(run.board);
    // …and a Dwarf's number waits for Warhorn Captain's horn (R-CAPTAIN-HORN-01); the horn itself then says exactly when.
    // (The tribe buffs of a Shout chain wait the same way, each for its own link: R-TRIBE-BUFF-01.)
    const hornWave = run.recruitBuffFx.some((e) => isHornFx(e) || tribeGift(e));
    // …and what a Dawnclaw's call sets off waits for its rings to close (R-DAWNCLAW-WRAP-01).
    const wrapWave = !!run.shoutLinkFx?.some((l) => isDawnclaw(l.fromCardId));
    // …and what an Overflow card gives for a minion with no room waits for its wave or ribbon (R-SQUATIMUS-WRAITHS-01).
    const wraithWave = run.recruitBuffFx.some(isWraithGift);
    // …and everything a Spin Whip does waits for its needles (R-SPINETAIL-WHIP-01): withheld here, in the commit, and taken over when it plays.
    if (!inCombat && wipe === 'idle' && run.recruitBuffFx.some(isWhipRecord)) {
      const sot = run.sotBeatFx?.length ? new Set(run.sotBeatFx.flatMap((b) => b.buffFx ?? [])) : null;
      const his = run.recruitBuffFx.filter((e) => isWhipRecord(e) && !sot?.has(e) && !drakkoPlan?.owned.has(e));
      const chain = his.length && run.shoutLinkFx?.length ? planShoutChain(run.shoutLinkFx, run.recruitBuffFx, drakkoPlan, wrapLeadOn(run.board)).links : [];
      const wait = Math.max(0, ...his.map((e) => chain.find((l) => l.buffs.includes(e))?.buffAtMs ?? 0));
      if (his.length) holdShopWhips(his, run.board.map((c) => c.uid), (uid) => run.board.find((c) => c.uid === uid)?.cardId, lead + wait + 900);
    }
    if ((lead <= 0 && !impWave && !breathed && !soulWave && !fuseBoard && !hornWave && !wrapWave && !wraithWave) || inCombat || wipe !== 'idle' || run.recruitBuffFx.length === 0) return;
    const links = (impWave || soulWave || hornWave || wrapWave || wraithWave) && run.shoutLinkFx?.length ? planShoutChain(run.shoutLinkFx, run.recruitBuffFx, drakkoPlan, wrapLeadOn(run.board)).links : [];
    // When a buff's link delivers, from the end of the destroy window (a Dawnclaw call's times are from the action).
    const linkAt = (e: RunState['recruitBuffFx'][number]): number => { const l = links.find((x) => x.buffs.includes(e)); return l ? (l.wrap ? Math.max(0, l.buffAtMs - lead) : l.buffAtMs) : 0; };
    const grinAt = new Map<string, number>(), raised = new Set<string>();
    const horned = new Set<string>(), shielded = new Set<string>();
    const swords = new Map<string, { at: number; gain: Gain }[]>();
    const rubyOwned = new Set((run.rubyLandedFx ?? []).map((l) => l.uid));
    const sotOwned = run.sotBeatFx?.length ? new Set(run.sotBeatFx.flatMap((b) => b.buffFx ?? [])) : null;
    const gains = new Map<string, { attack: number; health: number }>();
    for (const e of run.recruitBuffFx) {
      if (isGrimGift(e)) continue; // below, shard by shard
      if (e.damage || isWhipRecord(e) || rubyOwned.has(e.targetUid) || sotOwned?.has(e) || drakkoPlan?.owned.has(e) || echoPlan?.buffAt.has(e)) continue;
      const g = gains.get(e.targetUid) ?? { attack: 0, health: 0 };
      g.attack += Math.max(0, e.attack);
      g.health += Math.max(0, e.health);
      gains.set(e.targetUid, g);
      if (impWave && !grinAt.has(e.targetUid) && grinsInShop(run.board, e)) grinAt.set(e.targetUid, GRIN.hit + linkAt(e));
      if (soulWave && !grinAt.has(e.targetUid) && soulsInShop(run.auraFx, e)) grinAt.set(e.targetUid, EDGE.hit + linkAt(e));
      if (hornWave && !grinAt.has(e.targetUid) && isHornFx(e)) { grinAt.set(e.targetUid, HORN.hit + linkAt(e)); horned.add(e.targetUid); }
      if (wraithWave && !grinAt.has(e.targetUid) && isWraithGift(e)) grinAt.set(e.targetUid, giftLandMs(e, boardPlaces(run, e)) + linkAt(e));
      if (hornWave && !grinAt.has(e.targetUid) && tribeGift(e)) { const look = tribeGift(e)!; grinAt.set(e.targetUid, tribeHitAt(look, TRIBE_CARD_W) + linkAt(e) + (e.core?.shard ? CORE_SHARD.land : 0)); horned.add(e.targetUid); }
      if (wrapWave && !grinAt.has(e.targetUid) && links.some((l) => l.wrap && l.buffs.includes(e))) grinAt.set(e.targetUid, linkAt(e));
      if (breathed && e.spellId === 'sp_dragonflame' && !grinAt.has(e.targetUid)) grinAt.set(e.targetUid, BREATH.land);
      // …and a spell whose own effect flies to the minion: the number waits for it (R-FX-SPELL-LOOKS-01).
      const hitAt = e.spellId ? SPELL_HIT[e.spellId] : undefined;
      if (breathed && hitAt && !grinAt.has(e.targetUid)) grinAt.set(e.targetUid, hitAt);
      // …and a Growth a minion or a rune cast: the number waits for its seeds (R-GROWTH-SEEDS-01).
      if (breathed && isGrowth(e.spellId) && !grinAt.has(e.targetUid)) grinAt.set(e.targetUid, SEED_HOLD_MS);
      // …and a Waking Rift: the number waits for its first star (R-WAKING-RIFT-STARFALL-01).
      if (breathed && e.spellId === 'sparkplug' && !grinAt.has(e.targetUid)) grinAt.set(e.targetUid, STAR_HOLD_MS);
      // …and a Front to Back: the number waits for the book to clap (R-FX-FRONT-TO-BACK-01).
      if (breathed && isFrontToBack(e.spellId) && canBook() && !grinAt.has(e.targetUid)) grinAt.set(e.targetUid, clapAt(strengthOf(e.attack + e.health), 0) + linkAt(e));
      // …and a Bloody Ale: the number waits for its sword to land, each cast's part for its own (R-FX-BLOODY-ALE-01).
      if (breathed && isBloodyAle(e.spellId) && canSword()) {
        const had = swords.get(e.targetUid) ?? [], at = SWORD.hit + (e.sourceRuneId ? runeCastTrailLeadMs() : 0) + linkAt(e) + SWORD_AGAIN * had.length;
        swords.set(e.targetUid, [...had, { at, gain: { attack: Math.max(0, e.attack), health: Math.max(0, e.health) } }]);
        if (!grinAt.has(e.targetUid)) grinAt.set(e.targetUid, at);
      }
      // …and a Champion's Ale: the number waits for the card to land (R-FX-CHAMPION-ALE-01).
      if (breathed && isChampionsAle(e.spellId) && canRise() && !grinAt.has(e.targetUid)) { grinAt.set(e.targetUid, RISE.hit + (e.sourceRuneId ? runeCastTrailLeadMs() : 0) + linkAt(e)); raised.add(e.targetUid); }
      // …and a Defensive Ale: the number waits for its shield to lock in (R-FX-DEFENSIVE-ALE-01).
      if (breathed && isDefensiveAle(e.spellId) && canShield() && !grinAt.has(e.targetUid)) { grinAt.set(e.targetUid, SHIELD.hit + (e.sourceRuneId ? runeCastTrailLeadMs() : 0) + linkAt(e)); shielded.add(e.targetUid); }
    }
    if (wraithWave) { // what he gave himself: no record names it
      const his = run.recruitBuffFx.filter((e) => isWraithGift(e) && !sotOwned?.has(e) && !drakkoPlan?.owned.has(e) && !echoPlan?.buffAt.has(e));
      for (const [uid, own] of ownGains(his)) {
        const g = gains.get(uid) ?? { attack: 0, health: 0 };
        gains.set(uid, { attack: g.attack + own.attack, health: g.health + own.health });
        if (!grinAt.has(uid)) grinAt.set(uid, wraithLandMs(0) + linkAt(his.find((e) => e.sourceUid === uid)!));
      }
    }
    const shown = new Set([...run.board, ...run.hand].map((c) => c.uid));
    for (const uid of horned) { // a chain (Dawnclaw's Echo) can set the horn off more than once: each link brings its own part
      const given = links.map((l) => ({ at: l.buffAtMs, gain: l.buffs.reduce((n, e) => n + (e.targetUid === uid && (isHornFx(e) || tribeGift(e)) ? e.attack + e.health : 0), 0) })).filter((l) => l.gain > 0);
      expectHorns(uid, given.map((l) => l.gain), lead + (given[given.length - 1]?.at ?? 0) + HORN.end); // (a Shard's gains are one replay: it splits them itself)
    }
    for (const [uid, g] of gains) {
      const startAt = lead + (grinAt.get(uid) ?? 0);
      // With nothing else timing this number, only the fuse's Attack waits (its Health lands as it always has). Moved to the
      // real ignite when the fuse is lit (`askFuse`).
      const fz = fuseBoard && startAt <= 0 && shown.has(uid) ? shopFuseShare(run.board, uid, g) : null;
      const o = fz ? holdOrigin(uid) : null;
      if (fz && (o === null || o === 'intrinsic')) holdStat(uid, { attack: fz.attack }, { origin: 'cue', startAt: FUSE.ignite });
      else if (startAt > 0 && shown.has(uid)) { if (horned.has(uid)) holdForHorn(uid, g, startAt); else if (swords.has(uid)) landWithSwords(uid, swordSteps(swords.get(uid)!, g, lead)); else if (shielded.has(uid)) landWithShields(uid, [{ at: startAt, gain: g }]); else holdStat(uid, g, { origin: 'cue', startAt, ...(raised.has(uid) ? { rollMs: KNOCK_MS } : {}) }); }
    }
    // …and a giver that raised itself too waits for the light on its own card, when its look puts one there. Its gain is on no record.
    for (const uid of own.keys()) {
      const c = run.board.find((x) => x.uid === uid)!, p = prevStatsRef.current.get(uid), o = holdOrigin(uid);
      const e = run.recruitBuffFx.find((x) => x.sourceUid === uid && tribeGift(x) && !sotOwned?.has(x) && !drakkoPlan?.owned.has(x) && !echoPlan?.buffAt.has(x)), look = e ? tribeGift(e) : null;
      if (!e || !look || !TRIBE_ART[look].land || !p || gains.has(uid) || (o !== null && o !== 'intrinsic')) continue;
      const g = { attack: Math.max(0, c.attack - p.a), health: Math.max(0, c.health - p.h) };
      if (g.attack + g.health <= 0) continue;
      holdStat(uid, g, { origin: 'cue', startAt: lead + linkAt(e) + tribeHitAt(look, 0) });
      own.set(uid, true);
    }
    // …and a Dragon that buffed ITSELF (Matriarch's "+4 Health to your minions" includes her): `captureBuffFx` records no
    // self-buff, so its gain is read off the board diff (`prevStatsRef` still holds the last render's numbers here; the
    // pulse effect below moves it on). Its fuse is lit there (R-FX-FLASHOVER-FUSE-02).
    if (fuseBoard && lead <= 0) {
      for (const c of run.board) {
        if (gains.has(c.uid)) continue;
        const p = prevStatsRef.current.get(c.uid);
        if (!p) continue;
        const fz = shopFuseShare(run.board, c.uid, { attack: c.attack - p.a, health: c.health - p.h });
        const o = fz ? holdOrigin(c.uid) : null;
        if (fz && (o === null || o === 'intrinsic')) holdStat(c.uid, { attack: fz.attack }, { origin: 'cue', startAt: FUSE.ignite });
      }
    }
  }, [run.recruitFxSeq]);

  // GRIM'S ECHO IN A SHOP ACTION (R-GRIM-SKULL-01): every mask it raises and every number those deliver, in the commit that
  // raised them. One with no Beast to give to still breaks. Under the fight or the curtain it waits with the rest of the wave.
  const prevGrimSeqs = useSwapRef(`${run.recruitFxSeq}|${run.shopFxSeq}`, swapped);
  const grimPlayedRef = useRef(-1);
  const grimStatsRef = useSwapRef<Map<string, { attack: number; health: number }>>(new Map(), swapped);
  useLayoutEffect(() => {
    const was = grimStatsRef.current, seqs = `${run.recruitFxSeq}|${run.shopFxSeq}`;
    grimStatsRef.current = new Map(run.board.filter((c) => isGrim(c.cardId)).map((c) => [c.uid, { attack: c.attack, health: c.health }]));
    if (seqs === prevGrimSeqs.current) return;
    const buffed = prevGrimSeqs.current.split('|')[0] !== String(run.recruitFxSeq);
    prevGrimSeqs.current = seqs;
    if (inCombat || wipe !== 'idle') return;
    const sotOwned = run.sotBeatFx?.length ? new Set(run.sotBeatFx.flatMap((b) => b.buffFx ?? [])) : null;
    const all = buffed ? run.recruitBuffFx.filter((e) => isGrimGift(e) && !sotOwned?.has(e)) : [];
    if (all.length) grimPlayedRef.current = run.recruitFxSeq;
    // An Echo a Sylus or a Drakko made go off again has its own moment, and that plan holds its numbers: only the mask is raised here.
    const { gifts, later, held } = splitShopGifts(all, echoPlan, drakkoPlan, drakkoPlan ? shopDestroyBeatRemainingMs() : 0);
    playShopSkulls(gifts, (uid) => leftAt(departedCentreRef.current).get(uid), (uid) => {
      const a = was.get(uid), b = grimStatsRef.current.get(uid);
      if (!a || !b) return null;
      const theirs = held(uid);
      return { attack: b.attack - a.attack - theirs.attack, health: b.health - a.health - theirs.health };
    }, later);
  }, [run.recruitFxSeq, run.shopFxSeq, run.board]);

  // TANKERCHIEF RAISED HIMSELF IN A SHOP ACTION (R-TANKERCHIEF-FORGE-01): his own row of his buff list grew. After every hold above is
  // placed (he bursts as the gains that set it off land) and before the first paint. The stock self-buff rings below stay away.
  const ownCountRef = useSwapRef<Map<string, number> | null>(null, swapped);
  const forgedRef = useRef<ReadonlySet<string>>(new Set());
  useLayoutEffect(() => {
    const was = ownCountRef.current, his = run.board.filter((c) => isTankerchief(c.cardId)), rushed = new Set<string>();
    ownCountRef.current = new Map(his.map((c) => [c.uid, ownLedger(c).count]));
    forgedRef.current = rushed;
    if (!was || inCombat || wipe !== 'idle' || run.phase !== 'recruit') return;
    for (const c of his) {
      const p = prevStatsRef.current.get(c.uid), had = was.get(c.uid), o = holdOrigin(c.uid);
      if (!p || had === undefined || ownLedger(c).count <= had) continue;
      const gain = o === null || o === 'intrinsic' ? { attack: Math.max(0, c.attack - p.a), health: Math.max(0, c.health - p.h) } : null;
      if (shopForge(c.uid, gain, run.board.flatMap((x) => (x.uid === c.uid ? [] : [x.uid])), fallLeadMs())) rushed.add(c.uid);
    }
  }, [run.board]);

  // Shop-phase buff FX: when the sim captured buff-others this action (recruitFxSeq bumped), replay them.
  useEffect(() => {
    if (run.recruitFxSeq === prevFxSeq.current) return;
    prevFxSeq.current = run.recruitFxSeq;
    if (run.recruitBuffFx.length === 0) return;
    // A Ruby landing owns its own cue (`ruby-gem-apply`), so the generic buff tendril is suppressed for the
    // cards it hit THIS action — otherwise a Frenzied Excavator draws seven tendrils under seven detonations
    // and neither read survives (owner ask 2026-08-02). Correlated by uid rather than by tagging the buff
    // event, because "was this stat gain a Ruby" is already answered by the Ruby signal the same action
    // computes; a second source of that truth could disagree with the first.
    // An ale's authored cast trail (Step 3 above) owns the same "the ale draws it, not the generic tendril"
    // rule as a Ruby land — claimed via `spellCastOwnedRef`, keyed by THIS action's `recruitFxSeq` so a stale
    // claim from a previous action never suppresses an unrelated buff wave.
    const rubyOwned = new Set((run.rubyLandedFx ?? []).map((l) => l.uid));
    const aleOwned = spellCastOwnedRef.current.seq === run.recruitFxSeq ? spellCastOwnedRef.current.uids : new Set<string>();
    const owned = (rubyOwned.size > 0 || aleOwned.size > 0) ? new Set<string>([...rubyOwned, ...aleOwned]) : null;
    // An Ale's claim covers only the SPELL-kind entries on its targets: a reaction the Ale caused on the same
    // body (Kneel's self-buff) is a separate cue that still plays as itself.
    // A HERO POWER's grant (`fromHeroPower`, Hunch × Bonds) is never the Ruby's or the cast's: it keeps its own tendril.
    const riseOwned = riseBeamOwnedRef.current.seq === run.recruitFxSeq ? riseBeamOwnedRef.current.pairs : null;
    const buffFxAll = strikePlan ? run.recruitBuffFx.filter((e) => !isShopStrike(e)) : run.recruitBuffFx; // the hits played as the action committed (R-FX-SHOP-STRIKE-01)
    const buffFxRaw = riseOwned?.size ? buffFxAll.filter((e) => !(e.kind === 'minion' && riseOwned.has(`${e.sourceUid}|${e.targetUid}`))) : buffFxAll;
    // A Hydraskus feast's meals (mid-Shop) play Consume and his Deep Breaths only, never the Demon tribe look (R-FX-HYDRA-BREATH-01).
    const feastMeal = feastMealOf(run.shopEaten), buffFx0 = run.shopEaten?.some((m) => m.feast) ? buffFxRaw.filter((e) => !feastMeal(e)) : buffFxRaw;
    const owned0 = owned ? buffFx0.filter((e) => e.fromHeroPower || !(rubyOwned.has(e.targetUid) || (aleOwned.has(e.targetUid) && e.kind === 'spell' && !e.sourceRuneId && !e.castByUid && !e.fromRune && !e.overflow?.rune))) : buffFx0;
    // A record a START OF TURN beat captured is presented BY that beat, after the wipe (R-SOT-BEAT-01): the same
    // objects ride `sotBeatFx[i].buffFx`, so they are left out of this wave rather than played twice.
    const sotOwned = run.sotBeatFx?.length ? new Set(run.sotBeatFx.flatMap((b) => b.buffFx ?? [])) : null;
    const grimPlayed = grimPlayedRef.current === run.recruitFxSeq; // his masks are already up (above)
    const events = sotOwned?.size || drakkoPlan || grimPlayed ? owned0.filter((e) => !sotOwned?.has(e) && !drakkoPlan?.owned.has(e) && !(grimPlayed && isGrimGift(e))) : owned0; // …and Drakko's repeats play theirs on their own beat
    if (events.length === 0) return;
    // A BUFF CAPTURED UNDER THE ARENA WAITS FOR THE SHOP (owner report 2026-09-19: Gangplank buffed Han Gover —
    // "the stats went up but the animation didn't play"). A card a COMBAT grants to hand (Han Gover's Ale at
    // 40 damage, Pillager's Pouch, a Flash copy) comes home at `settleCombat`, where the reducer's hand diff
    // re-fires "a card was added to your hand" on the RUN board — Gangplank's permanent payout, captured on
    // this channel with its seq bumped while the phase is still `combat`. The warband is not in the DOM under
    // the arena, so `findEl` found nothing, the ribbon was dropped and the seq consumed: back in the shop the
    // recipient simply stood there with bigger numbers. Park the wave and play it on the reveal instead.
    // The same park holds for a capture made UNDER THE RETURN CURTAIN (owner 2026-09-26, R-SOT-BEAT-01): every
    // Start-of-Turn effect resolves inside `resolveCombat`, which lands while the exit wipe fully covers the scene
    // (`coveredOut`), so its wave played under the blue. It waits for the wipe to rest, like the settle wave.
    if (inCombat || wipe !== 'idle') { settleFxRef.current = [...settleFxRef.current, ...events]; return; }
    // A REPEAT-pattern play (Squirl Scout's "Repeat for every Beast you own", a Dragonflame cast) tags one wave
    // per repeat (R-REPEAT-01, owner 2026-09-22). Pace those waves apart, as the End-of-Turn beats do, so the
    // repeats read as repeats rather than one burst; an untagged action keeps its simultaneous replay.
    // A SHOUT CHAIN this action (Dawnclaw / Ryme Echo, High King Mykel — R-SHRIEKER-BEATS-01): each fire's buffs
    // play on ITS link, after the trigger-er's tendril lands (drawn by the `shoutLinkFxSeq` watcher below), one
    // fire at a time. Everything else this action captured plays as before.
    const chain = run.shoutLinkFx?.length ? planShoutChain(run.shoutLinkFx, run.recruitBuffFx, drakkoPlan, wrapLeadOn(run.board)) : null;
    // The destroy beat this action reserved (0 when it destroyed nothing): the whole wave waits for it.
    const destroyLead = shopDestroyBeatRemainingMs();
    const impWave = (run.auraFx ?? []).some((a) => a.tribe === 'demon');
    const unlinked = chain || echoPlan ? events.filter((e) => !chain?.claimed.has(e) && !echoPlan?.buffAt.has(e)) : events;
    // …and what a bought Shard sets off waits until it is in the Core (R-FX-CORE-GIFTS-01).
    const fromShard = unlinked.filter((e) => e.core?.shard), rest = fromShard.length ? unlinked.filter((e) => !e.core?.shard) : unlinked;
    if (fromShard.length) shoutChainTimersRef.current.push(shopFxLater(() => replayBuffFxEvents(fromShard), CORE_SHARD.land));
    // …and what each of Sylus's repeats gave plays with that repeat (R-SYLUS-ECHO-AGAIN-01).
    if (echoPlan) {
      const at = new Map<number, RunState['recruitBuffFx']>();
      for (const e of events) { const ms = chain?.claimed.has(e) ? undefined : echoPlan.buffAt.get(e); if (ms !== undefined) at.set(ms, [...(at.get(ms) ?? []), e]); }
      for (const [ms, wave] of at) shoutChainTimersRef.current.push(shopFxLater(() => {
        replayBuffFxEvents(wave, 0, 0, impWave);
        const souls = wave.filter((e) => soulsInShop(run.auraFx, e)).map((e) => e.targetUid);
        if (souls.length) fireAuraWave('undead', undefined, souls);
      }, ms));
    }
    if (chain) {
      const playing = new Set(events);
      for (const p of chain.links) {
        const mine = p.buffs.filter((b) => playing.has(b));
        if (mine.length) shoutChainTimersRef.current.push(shopFxLater(() => replayBuffFxEvents(mine, 0, 0, impWave), echoPlan?.linkAt.has(p.link) ? echoPlan.linkAt.get(p.link)! + p.buffAtMs - p.linkAtMs : p.buffAtMs + (p.wrap ? 0 : destroyLead)));
      }
    }
    if (rest.length === 0) return;
    const taggedWaves = new Set(rest.filter((e) => e.fxWave !== undefined).map((e) => e.fxWave)).size;
    // Set 4 self-damage waves (a HIT record present) pace on the shared reaction-tick stride (#2074: 160 ms, the chain
    // capped at 1.6 s), so a Shop Hawg / Eatah reads at the same rhythm as every combat damage reaction.
    const selfDamage = rest.some((e) => e.damage);
    replayBuffFxEvents(rest, taggedWaves > 1 ? (selfDamage ? reactionTickStrideMs(taggedWaves) : waveGapFor(Math.min(taggedWaves, getBuffFxConfig().waveMaxCount))) : 0, destroyLead, impWave);
  }, [run.recruitFxSeq]);
  // WARHORN CAPTAIN WITH NO OTHER DWARF TO HEAR HIM blows the horn all the same (R-CAPTAIN-HORN-01): nothing above has a gain to
  // draw. The tally is new on every action that set a Shout off, and a second Captain would have been given stats.
  useEffect(() => {
    const fires = run.lastShoutFiresBy?.[CAPTAIN_ID] ?? 0;
    if (fires === 0 || inCombat || wipe !== 'idle' || run.phase !== 'recruit' || run.recruitBuffFx.some(isHornFx)) return;
    const captain = run.board.find((c) => c.cardId === CAPTAIN_ID);
    if (captain) hornAlone(captain.uid, fires);
  }, [run.lastShoutFiresBy]);
  // …and the chain's LINKS: the trigger-er's tribe tendril (Dawnclaw's beast ribbon, Mykel's dwarf ribbon) to each
  // Shout's owner, one per fire, `SHOP_CHAIN_SLOT_MS` apart, left neighbour first. Skipped under the arena or the
  // curtain, exactly where the wave above parks instead of chaining (the records then play in the settle wave).
  useEffect(() => {
    if (run.shoutLinkFxSeq === prevShoutLinkSeq.current) return;
    prevShoutLinkSeq.current = run.shoutLinkFxSeq;
    const links = run.shoutLinkFx ?? [];
    if (links.length === 0 || inCombat || wipe !== 'idle') return;
    const departedAtLink = leftAt(departedCentreRef.current);
    const beatsLead = drakkoPlan ? shopDestroyBeatRemainingMs() : fallLeadMs();
    // DAWNCLAW CALLS BOTH NEIGHBOURS AT ONCE (R-DAWNCLAW-WRAP-01): one call per pair of links, instead of a tendril each. A destroyed
    // one calls as a spirit of its card, from where it stood: its picture is taken now, while its ghost is still on the board.
    const wrapCalls = new Map<string, { at: number; from: string; to: string[] }>();
    const spiritOf = new Map<string, HTMLCanvasElement | null>();
    for (const p of planShoutChain(links, run.recruitBuffFx, drakkoPlan, wrapLeadOn(run.board)).links) {
      if (p.wrap) {
        const at = echoPlan?.linkAt.get(p.link) ?? p.linkAtMs, key = `${p.link.fromUid}@${at}`;
        (wrapCalls.get(key) ?? wrapCalls.set(key, { at, from: p.link.fromUid, to: [] }).get(key)!).to.push(p.link.toUid);
        if (!spiritOf.has(p.link.fromUid) && !findEl(p.link.fromUid)) { const g = shopDestroyGhostOf(p.link.fromUid); spiritOf.set(p.link.fromUid, g && cardReady(g) ? paintCard(g) : null); }
        continue;
      }
      const fire = (): void => {
        if (!canPlayDefs()) return;
        const tEl = findEl(p.link.toUid);
        const target = tEl ? restingCenterOf(tEl as HTMLElement) : null;
        if (!target) return;
        // The trigger-er may have left the board (a shop destroy fired its Echo): stream from where it stood.
        const src = resolveBuffSource({
          label: false,
          live: () => { const el = findEl(p.link.fromUid); return el ? restingCenterOf(el as HTMLElement) : null; },
          lastSlot: () => { const d = departedAtLink.get(p.link.fromUid); return d ? { x: d.x, y: d.y } : null; },
        });
        if (src.sourceless || !src.center) return;
        fireBuffFx({
          source: src.center, target, cardId: p.link.fromCardId, tribe: CARD_INDEX[p.link.fromCardId]?.tribe ?? 'neutral', sourceless: false,
          uids: { source: p.link.fromUid, target: p.link.toUid },
          link: true,
        });
      };
      const linkAt = echoPlan?.linkAt.get(p.link) ?? p.linkAtMs + beatsLead;
      if (linkAt <= 0) fire();
      else shoutChainTimersRef.current.push(shopFxLater(fire, linkAt));
    }
    for (const c of wrapCalls.values()) {
      const call = (): void => shopWrapCall(c.from, c.to, departedAtLink.get(c.from), spiritOf.get(c.from) ?? null);
      if (c.at <= 0) call();
      else shoutChainTimersRef.current.push(shopFxLater(call, c.at));
    }
  }, [run.shoutLinkFxSeq]);
  /** One of Dawnclaw's calls in the Shop (R-DAWNCLAW-WRAP-01): its card calls, or its spirit where it stood. */
  const shopWrapCall = (fromUid: string, toUids: readonly string[], gone: { x: number; y: number; w: number } | undefined, picture: HTMLCanvasElement | null): void => {
    if (!canPlayDefs()) return;
    const el = findEl(fromUid);
    if (!el && !gone) return;
    playWrapCall({
      key: fromUid, spirit: !el, picture: el ? null : picture,
      caller: el ? { unit: el } : { unit: null, slot: { cx: gone!.x, cy: gone!.y, w: gone!.w } },
      targets: toUids.map((u) => ({ unit: findEl(u) })),
    });
  };
  useEffect(() => {
    if (run.epicFireFxSeq === prevEpicFireSeq.current) return;
    prevEpicFireSeq.current = run.epicFireFxSeq;
    if (inCombat || wipe !== 'idle') return;
    const fires = run.epicFireFx ?? [];
    afterFall(() => fireEpicWatchers(fires));
  }, [run.epicFireFxSeq]);
  useEffect(() => () => { for (const t of shoutChainTimersRef.current) cancelShopFx(t); shoutChainTimersRef.current = []; clearWraiths(); clearShopWhips(); clearShopDamage(); }, [screenId]);
  // …and the parked wave plays once the curtain has revealed the shop (`wipe` back to `idle` with the phase on
  // `recruit`), when the warband is measurable again. A decisive combat (end screen) drops it — no board to land on.
  useEffect(() => {
    if (inCombat || wipe !== 'idle') return;
    if (run.phase !== 'recruit') { settleFxRef.current = []; return; }
    const pending = settleFxRef.current;
    if (pending.length === 0) return;
    settleFxRef.current = [];
    replayBuffFxEvents(pending);
  }, [inCombat, wipe, run.phase, replayBuffFxEvents]);

  /**
   * START OF TURN BEATS (R-SOT-BEAT-01). Owner 2026-09-26: "this also does not have a start of turn beat, please wire
   * one in and make sure we bake time for the screen wipe transition." Owner 2026-09-27: "yes they all need their own
   * beat, and the timer/turn shouldnt start until after they complete. also, they need to wait until the transition
   * back from combat finishes."
   *
   * The batch (`RunState.sotBeatFx`, one entry per Start-of-Turn SOURCE in sim order, recorded by
   * `packages/sim/src/sotBeat.ts`) arrives with `resolveCombat`, under the fully covered exit curtain. Its holds are
   * derived during render (above the hand filter); here it is QUEUED, then played only once the wipe is at rest on the
   * revealed Shop, plus a pad (`planSotBeats`). Per beat: the source pulses (the hero-power button's burst + the hero's
   * power sound; a minion's medallion; a rune's badge burst, released from `sotRuneHold`; a quest badge; the Equipment
   * body + slot ring), then each recipient's gain lands with the buff tendril from the source and its number rises on
   * that cue, then each new card arrives in its row with the materialise. When the last beat's tail ends,
   * `sotPlaying` drops: the turn timer starts and the Shop's offers open. Timers live in a ref, not an effect cleanup,
   * so a re-render mid-beat never strands a hold; a phase change away from the Shop drops the queue and every hold.
   *
   * INPUT is NOT blocked while the beats play (blocking read as sluggish): the Shop stays usable, only the clock waits.
   * The holds are deltas / uid sets over the live run, so an action taken mid-beat still reads right.
   */
  /* …and DRAKKO'S SECOND BEAT plays its plan (`drakkoPlan`, above): his heart, then what that repeat gave, then the minion's own
     Shout effect again. */
  const drakkoTimersRef = useRef<number[]>([]);
  const drakkoLeftRef = useSwapRef<readonly ShopBeatCue[]>([], swapped);
  /** Land everything still held, now. */
  const flushDrakkoBeats = useCallback((): void => {
    drakkoTimersRef.current.forEach(clearShopTimeout);
    drakkoTimersRef.current = [];
    const left = drakkoLeftRef.current;
    drakkoLeftRef.current = [];
    if (left.length) setSotHolds((prev) => left.reduce(releaseShopBeat, prev));
  }, [drakkoLeftRef, setSotHolds]);
  const beatEndOf = useCallback((uid: string): BeatEnd => {
    const unit = document.querySelector<HTMLElement>(`[data-zone="warband"] .row .card[data-uid="${CSS.escape(uid)}"]`);
    const gone = unit ? undefined : leftAt(departedCentreRef.current).get(uid); // it left the board: where it last stood
    return { unit, slot: gone ? { cx: gone.x, cy: gone.y, w: gone.w } : null };
  }, []);
  useLayoutEffect(() => {
    if (!drakkoAct) return;
    flushDrakkoBeats();
    const { run: acted, plan } = drakkoAct, lead = shopDestroyBeatRemainingMs(), impWave = (acted.auraFx ?? []).some((a) => a.tribe === 'demon');
    const ctx = {
      cardIdOf: (uid: string) => runRef.current.board.find((c) => c.uid === uid)?.cardId ?? null,
      measure: (uid: string) => { const el = document.querySelector<HTMLElement>(`[data-uid="${uid}"]`); return leftSpotOf(uid, el) ?? (el ? restingCenterOf(el) : null); },
    };
    const play = (c: ShopBeatCue): void => {
      if (c.kind === 'stir') playSecondBeat({ drakko: beatEndOf(c.repeat.sourceUid), minion: beatEndOf(c.repeat.targetUid), speed: plan.speed });
      else if (c.kind === 'pay') {
        // A minion just played shows its Shout burst again. One another minion set off (a chain) never showed it.
        if (!acted.shoutLinkFx?.some((l) => l.toUid === c.repeat.targetUid)) runRecruitMomentCues(shoutMoment(c.repeat.targetUid, c.repeat.cardId), { ...ctx, muteSound: acted.rubyPowerFxUid === c.repeat.targetUid });
      }
      else if (c.kind === 'buffs') {
        replayBuffFxEvents(c.buffs.filter((b) => !isGrimGift(b) && !isShopStrike(b)), 0, 0, impWave); // Grim's masks are raised on their own (R-GRIM-SKULL-01)
        for (const m of recruitMomentsSince({ ...acted, recruitBuffFx: c.buffs }, { ...recruitSeqsOf(acted), recruitFx: undefined })) runRecruitMomentCues(m, ctx);
        const souls = c.buffs.filter((e) => soulsInShop(acted.auraFx, e)).map((e) => e.targetUid);
        if (souls.length) fireAuraWave('undead', undefined, souls);
      } else setSotHolds((prev) => releaseShopBeat(prev, c));
    };
    drakkoLeftRef.current = plan.cues;
    // One timer for each moment, so a number is let go in the same breath as the effect that carries it.
    const at = new Map<number, ShopBeatCue[]>();
    for (const c of plan.cues) (at.get(c.at) ?? at.set(c.at, []).get(c.at)!).push(c);
    drakkoTimersRef.current = [...at].map(([ms, cues]) => shopTimeout(() => {
      drakkoLeftRef.current = drakkoLeftRef.current.filter((x) => !cues.includes(x));
      // The horn this repeat sounds takes its numbers over, in the one frame that lets them go (R-CAPTAIN-HORN-01).
      const horned = cues.filter((c) => c.kind === 'gain' && c.carried);
      for (const c of horned) if (c.kind === 'gain') bringToHorn(c.uid, { attack: c.attack, health: c.health }, HORN.hit);
      if (horned.length) flushSync(() => setSotHolds((prev) => horned.reduce(releaseShopBeat, prev)));
      for (const c of cues) if (!horned.includes(c)) play(c);
    }, lead + ms));
  }, [drakkoAct]);
  // The player is acting fast, or has left the Shop: nothing waits.
  useEffect(() => {
    if (drakkoLeftRef.current.length === 0 || (run.phase === 'recruit' && !(shopInputRapid() && !saleLeavesPlaying() && drakkoAct?.run !== run))) return;
    flushDrakkoBeats();
    clearSecondBeats();
  }, [run]);
  useEffect(() => () => { drakkoTimersRef.current.forEach(clearShopTimeout); drakkoTimersRef.current = []; drakkoLeftRef.current = []; clearSecondBeats(); }, [screenId]);
  // A Discover a repeat queued: his heart beats while that offer comes up. It never holds the offer back: the menu stays up from one
  // pick to the next (R-DISCOVER-STAYS-01).
  useEffect(() => {
    const beat = drakkoOffers.beat;
    if (!beat) return undefined;
    playSecondBeat({ drakko: beatEndOf(beat.sourceUid), minion: beatEndOf(beat.targetUid) });
    const t = window.setTimeout(() => setDrakkoOffers((prev) => (prev.beat === beat ? { ...prev, beat: null } : prev)), BEAT.payout);
    return () => window.clearTimeout(t);
  }, [drakkoOffers.beat, drakkoOffers.left]);
  /* …and SYLUS'S ECHO AGAIN plays its plan (`echoPlan`, above): his smoke, then what that repeat gave. */
  const echoTimersRef = useRef<number[]>([]);
  const echoLeftRef = useSwapRef<readonly ShopEchoCue[]>([], swapped);
  /** Where a destroyed body stood, and the last picture of it, taken while its ghost is still on the board. */
  const echoBodyRef = useRef(new Map<string, { slot: { cx: number; cy: number; w: number } | null; picture: HTMLCanvasElement | null }>());
  /** Land everything still held, now. */
  const flushShopEchoes = useCallback((): void => {
    echoTimersRef.current.forEach(clearShopTimeout);
    echoTimersRef.current = [];
    const left = echoLeftRef.current;
    echoLeftRef.current = [];
    if (left.length) setSotHolds((prev) => left.reduce(releaseShopEcho, prev));
  }, [echoLeftRef, setSotHolds]);
  const echoEndOf = useCallback((uid: string): EchoEnd => ({ unit: document.querySelector(`[data-zone="warband"] .row .card[data-uid="${CSS.escape(uid)}"]`) }), []);
  useLayoutEffect(() => {
    if (!echoAct) return;
    flushShopEchoes();
    const bodies = echoBodyRef.current;
    bodies.clear();
    for (const c of echoAct.plan.cues) {
      if (c.kind !== 'stir' || bodies.has(c.repeat.targetUid) || echoAct.run.board.some((b) => b.uid === c.repeat.targetUid)) continue;
      const at = leftAt(departedCentreRef.current).get(c.repeat.targetUid), el = shopDestroyGhostOf(c.repeat.targetUid);
      bodies.set(c.repeat.targetUid, { slot: at ? { cx: at.x, cy: at.y, w: at.w } : null, picture: el && cardReady(el) ? paintCard(el) : null });
    }
    echoLeftRef.current = echoAct.plan.cues;
    echoTimersRef.current = echoAct.plan.cues.map((c) => shopTimeout(() => {
      echoLeftRef.current = echoLeftRef.current.filter((x) => x !== c);
      if (c.kind === 'gain' && c.carried) { // the horn about to sound takes the number over (R-CAPTAIN-HORN-01)
        bringToHorn(c.uid, { attack: c.attack, health: c.health }, HORN.hit);
        flushSync(() => setSotHolds((prev) => releaseShopEcho(prev, c)));
        return;
      }
      if (c.kind !== 'stir') { setSotHolds((prev) => releaseShopEcho(prev, c)); return; }
      const gone = bodies.get(c.repeat.targetUid), slot = gone?.slot ?? null;
      // What the Echo itself summoned stands there now: the smoke goes to it, as in a fight, with no ghost.
      const off = (n: Element): number => { const r = n.getBoundingClientRect(); return Math.abs(r.left + r.width / 2 - (slot?.cx ?? 0)); };
      const standing = gone ? echoAct.takers.map((u) => echoEndOf(u)).filter((e) => e.unit).sort((a, b) => off(a.unit!) - off(b.unit!))[0] : undefined;
      playEchoAgain({ sylus: echoEndOf(c.repeat.sourceUid), body: standing ?? (gone ? { unit: null, slot } : echoEndOf(c.repeat.targetUid)), ghost: !!gone?.picture && !standing, picture: gone?.picture ?? null });
    }, c.at));
  }, [echoAct]);
  // The player is acting fast, or has left the Shop: nothing waits.
  useEffect(() => {
    if (echoLeftRef.current.length === 0 || (run.phase === 'recruit' && !(shopInputRapid() && !saleLeavesPlaying() && echoAct?.run !== run))) return;
    flushShopEchoes();
    clearEchoAgain();
  }, [run]);
  useEffect(() => () => { echoTimersRef.current.forEach(clearShopTimeout); echoTimersRef.current = []; echoLeftRef.current = []; clearEchoAgain(); }, [screenId]);

  /* A BUFF ON THE SHOP'S MINIONS (R-SHOP-STIR-01): purple mist from the pointer (a spell), the rune's badge, or just above the minion that gives
     it, round each Shop minion that gets it. Each number goes up as the mist lands on that minion. */
  const castAtRef = useSwapRef<{ x: number; y: number } | null>(null, swapped); // where the player let the last spell go
  const playShopStirs = useCallback((cues: readonly StirCueAt[], speed = 1): ReadonlyMap<string, number>[] => {
    const landed = cues.map(({ rec, at }) => {
      const giver = rec.sourceUid ? findEl(rec.sourceUid) as HTMLElement | null : null, gone = rec.sourceUid && !giver ? leftAt(departedCentreRef.current).get(rec.sourceUid) : undefined;
      const hits = playStir({
        from: rec.sourceUid ? null : rec.runeId ? runeNodeCentre(rec.runeId) : rec.kind === 'heroPower' ? heroPowerPoint() : castAtRef.current,
        giver, giverAt: giver ? restingCenterOf(giver) : gone ?? null, all: rec.all, speed, delayMs: at,
        to: rec.hits.map((h) => ({ uid: h.uid, el: document.querySelector(`[data-zone="tavern"] .row .card[data-uid="${CSS.escape(h.uid)}"]`) })),
      });
      return { rec, hits };
    });
    holdStirs(landed, speed);
    return landed.map((l) => l.hits);
  }, [findEl, castAtRef]);
  const prevStirSeq = useSwapRef(run.shopStirFxSeq ?? 0, swapped); // inits to current: a resumed save replays nothing
  useLayoutEffect(() => {
    if ((run.shopStirFxSeq ?? 0) === prevStirSeq.current) return;
    prevStirSeq.current = run.shopStirFxSeq ?? 0;
    if (run.phase !== 'recruit' || inCombat || wipe !== 'idle') return; // a Start of Turn beat plays its own after the wipe
    const all = run.shopStirFx ?? [], sotOwned = new Set((run.sotBeatFx ?? []).flatMap((b) => b.stir ?? []));
    // A repeat Drakko or Sylus adds pays on its own beat; what a fallen minion's Echo gives waits for its skull.
    const lead = shopDestroyBeatRemainingMs();
    const beats = [...(drakkoPlan?.cues ?? []).map((c) => ({ c, lead })), ...(echoPlan?.cues ?? []).map((c) => ({ c, lead: 0 }))]
      .flatMap(({ c, lead: from }) => (c.kind === 'pay' && c.repeat.stir ? [{ at: from + c.at, stir: c.repeat.stir }] : []));
    const beatAt = (i: number): number | null => beats.filter((b) => b.stir[0] <= i && i < b.stir[1]).sort((a, b) => (a.stir[1] - a.stir[0]) - (b.stir[1] - b.stir[0]))[0]?.at ?? null;
    const cues = planStirs(all, beatAt).filter((c) => !sotOwned.has(c.rec));
    // The minion this play drops lands first, whoever gives the buff (R-PLAY-FREE-FALL-01); a fallen giver or a rune also waits for the skulls.
    // What a Shard gives the Shop leaves the Core once the Shard is in it (R-FX-CORE-SHARD-01).
    const waits = (r: StirRecord): number => (CORE_SHARD_INDEX[r.cardId] ? CORE_SHARD.land : r.kind === 'rune' || r.kind === 'heroPower' || (r.sourceUid && !run.board.some((b) => b.uid === r.sourceUid)) ? lead : fallLeadMs());
    playShopStirs(cues.map((c) => (beatAt(all.indexOf(c.rec)) === null ? { ...c, at: c.at + waits(c.rec) } : c)));
  }, [run.shopStirFxSeq]);
  useEffect(() => clearStirs, [screenId]);
  // THE SHOP WENT UP A TIER, whatever raised it: light runs from the Upgrade button into each Shard for sale that gives more now (R-FX-SHARD-UP-01).
  const shardShopRef = useSwapRef({ tier: run.tier, shop: run.shop }, swapped);
  useLayoutEffect(() => {
    const was = shardShopRef.current;
    shardShopRef.current = { tier: run.tier, shop: run.shop };
    if (run.tier <= was.tier || !run.nexus || run.phase !== 'recruit' || inCombat || wipe !== 'idle') return;
    playShardFeeds(shardsRaised(was.shop, run.shop, was.tier, run.tier).flatMap((up) => {
      const card = document.querySelector<HTMLElement>(`[data-zone="tavern"] .row .card[data-uid="${CSS.escape(up.uid)}"]`);
      return card ? [{ up, card }] : [];
    }));
  }, [run.tier, run.shop]);

  const prevSotSeq = useSwapRef(run.sotBeatFxSeq ?? 0, swapped); // inits to current: a resumed save never replays a stale beat
  const sotQueueRef = useSwapRef<NonNullable<RunState['sotBeatFx']>>([], swapped);
  const sotTimersRef = useRef<number[]>([]);
  const sotArrivedRef = useSwapRef<Set<string>>(new Set(), swapped); // released arrivals waiting for their element to materialise
  const [sotQueued, setSotQueued] = useSwapState(0, swapped);
  useLayoutEffect(() => {
    const seq = run.sotBeatFxSeq ?? 0;
    if (seq === prevSotSeq.current) return;
    prevSotSeq.current = seq;
    const beats = run.sotBeatFx ?? [];
    if (beats.length === 0) return;
    sotQueueRef.current = [...sotQueueRef.current, ...beats];
    setSotQueued((n) => n + 1);
  }, [run.sotBeatFxSeq]);
  const sotRunKeyNow = sotRunKey(run);
  useEffect(() => {
    if (inCombat || run.phase !== 'recruit') {
      // Left the Shop before (or while) the batch played: nothing to land on. Drop it and show the real state.
      // ONLY when there is something to drop: this effect re-runs on every wipe step of the return, and an
      // unconditional reset queued at `coveredOut` could land AFTER the batch that `resolveCombat` brings in the
      // same tick had set its holds during render — un-holding it and starting the clock under the beats (caught
      // on the prod build, 2026-09-27).
      if (sotQueueRef.current.length || sotTimersRef.current.length) {
        sotQueueRef.current = [];
        sotTimersRef.current.forEach(window.clearTimeout);
        sotTimersRef.current = [];
        sotArrivedRef.current.clear();
        setSotHolds(NO_SOT_HOLDS);
        setSotPlaying(false);
      }
      return;
    }
    if (!sotBeatsMayPlay(run.phase, wipe) || sotQueueRef.current.length === 0) return;
    const beats = sotQueueRef.current;
    sotQueueRef.current = [];
    const runKey = sotRunKeyNow;
    const centreOf = (el: Element | null | undefined): { x: number; y: number } | undefined => {
      const r = el?.getBoundingClientRect();
      return r && (r.width > 0 || r.height > 0) ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : undefined;
    };
    const powerBtn = (): HTMLElement | null =>
      document.querySelector<HTMLElement>('.statusbar .heropanel:not(.heropanel2):not(.equipslot) .heropowerbtn')
      ?? document.querySelector<HTMLElement>('.statusbar .heropowerbtn');
    const badge = (id: string, rune: boolean): Element | null =>
      // A rune resolves through `runeNodeEl`: its rack badge, or the hero-power slot it sits in (R-RUNESLOT-01).
      rune ? runeNodeEl(id) : document.querySelector(`.questbadge[data-source-id="${CSS.escape(id)}"]`);
    const slotEl = (): Element | null => document.querySelector('.equipslot .heropowerbtn');
    const unitEl = (uid: string): HTMLElement | null => document.querySelector<HTMLElement>(`.card[data-uid="${CSS.escape(uid)}"]`);
    /** Where a beat's source stands on screen (the tendril's origin). A Gift has no standing node: sourceless. */
    const sourceAt = (src: SotCue['source']): { x: number; y: number } | undefined => {
      switch (src.kind) {
        case 'hero': return centreOf(powerBtn());
        case 'minion': { const el = unitEl(src.uid); return el ? restingCenterOf(el) ?? undefined : undefined; }
        case 'rune': return centreOf(badge(src.id, true));
        case 'quest': return centreOf(badge(src.id, false));
        case 'equipment': return centreOf(slotEl());
        default: return undefined;
      }
    };
    /** A one-shot ring on a source (transform + opacity only, `.sotflash`). */
    const ring = (at: { x: number; y: number } | undefined, cls = ''): void => {
      if (!at) return;
      const n = document.createElement('div');
      n.className = `sotflash${cls}`;
      n.style.left = `${xToStage(at.x)}px`; // measured screen point -> stage px (stage.ts)
      n.style.top = `${yToStage(at.y)}px`;
      stageHost().appendChild(n);
      const t = window.setTimeout(() => n.remove(), 900);
      sotTimersRef.current.push(t);
    };
    const pulseUnit = (uid: string): void => {
      setBattlecryUids((prev) => (prev.has(uid) ? prev : new Set([...prev, uid])));
      const t = window.setTimeout(() => setBattlecryUids((prev) => {
        if (!prev.has(uid)) return prev;
        const n = new Set(prev);
        n.delete(uid);
        return n;
      }), 760);
      sotTimersRef.current.push(t);
    };
    const fire = (cue: SotCue): void => {
      if (cue.kind === 'pulse') {
        const src = cue.source;
        releaseSotRuneProcs(runKey, cue.procs); // the rune badge bursts on its own beat (`sotRuneHold.ts`)
        if (src.kind === 'hero') {
          // The hero-power trigger pulse: the power button's activation burst + the hero's power sound.
          const c = centreOf(powerBtn());
          if (c) pixiFx.heroPowerBurst(c.x, c.y, getAimFxConfig());
          sfx.heroPower(src.id);
          // An ANCIENT's Start of Turn fire also plays the rune-trigger burst on the button (R-FX-ANCIENT-PROC-01).
          if (isAncientBuffLabel(src.label)) playAncientProcBurst();
        } else if (src.kind === 'minion') {
          pulseUnit(src.uid); // the minion's own medallion
          sfx.triggerPulse();
          // QUEST (minion keyword): a Quest paid on this Start of Turn beat plays its completion (and evolve) here.
          const quest = questSotPendingRef.current.get(src.uid);
          if (quest) { questSotPendingRef.current.delete(src.uid); playQuestSequenceRef.current(quest); }
        } else if (src.kind === 'rune' || src.kind === 'quest') {
          ring(sourceAt(src));
        } else if (src.kind === 'equipment') {
          // The re-equip: the source body and the slot ring on this beat (the old immediate cue played under the curtain).
          const body = unitEl(src.uid);
          ring(body ? restingCenterOf(body) ?? undefined : undefined, ' reequip');
          ring(centreOf(slotEl()), ' reequip');
          if (getEquipFxConfig().reequipSparkOn) sfx.equipClang(0);
        }
        return;
      }
      if (cue.kind === 'keyword') {
        // A KEYWORD THE SOURCE GAVE (R-FX-KEYWORD-ORIGIN-01): its beam leaves the source's own slot (the rune, the hero
        // power, the minion), and the look appears when it lands.
        const from = sourceAt(cue.source);
        if (from && isBeamKeyword(cue.keyword)) launchKeywordBeam(cue.keyword, from, cue.uid, { index: cue.index, sound: cue.index < KEYWORD_BEAM_SOUND_MAX });
        return;
      }
      if (cue.kind === 'shoutAgain') { playSecondBeat({ drakko: beatEndOf(cue.repeat.sourceUid), minion: beatEndOf(cue.repeat.targetUid) }); return; }
      if (cue.kind === 'echoAgain') { playEchoAgain({ sylus: echoEndOf(cue.repeat.sourceUid), body: echoEndOf(cue.repeat.targetUid), ghost: false }); return; }
      // The mist takes each Shop number over in the one frame that lets it go (R-SHOP-STIR-01).
      if (cue.kind === 'shopStir') {
        playShopStirs(planStirs(cue.stirs));
        flushSync(() => setSotHolds((prev) => releaseSotCue(prev, cue)));
        return;
      }
      // WARHORN CAPTAIN'S SHOUT, set off by an Ancient: the horn sounds from him, and the number waits for it (R-CAPTAIN-HORN-01).
      if (cue.kind === 'gain') {
        const horns = sotHornsOn(beats[cue.beat]!, cue.uid, cue.repeat), each = (Math.max(0, cue.attack) + Math.max(0, cue.health)) / horns.reduce((n, h) => n + h.fires, 0);
        let horned = false;
        for (const h of horns) {
          const hits = askHorn(h.uid, cue.uid, h.fires);
          if (!hits) continue;
          if (!horned) {
            bringToHorn(cue.uid, { attack: Math.max(0, cue.attack), health: Math.max(0, cue.health) }, hits[0]!);
            flushSync(() => setSotHolds((prev) => releaseSotCue(prev, cue)));
          }
          horned = true;
          hornNumber(cue.uid, hits, each);
        }
        if (horned) return;
        // THE GIVER'S TRIBE EFFECT (R-TRIBE-BUFF-01): the number waits until it reaches this ally. The hold it hands over and the
        // one it takes go in one frame, or the badge dips for one.
        const from = cue.source, el = unitEl(cue.uid), to = el ? restingCenterOf(el) : null;
        if (from.kind === 'minion' && isWhipGiver(from.cardId) && whipGain(from.uid, runRef.current.board.map((c) => c.uid), cue.uid, cue.attack, cue.health)) { // Spinetail's Spin Whip (R-SPINETAIL-WHIP-01)
          flushSync(() => setSotHolds((prev) => releaseSotCue(prev, cue)));
          return;
        }
        if (from.kind === 'minion' && to && tribeHold({ cardId: from.cardId, uid: from.uid }, sourceAt(from) ?? null, to, cue.uid, cue.attack, cue.health)) {
          flushSync(() => setSotHolds((prev) => releaseSotCue(prev, cue)));
          shopFuse(runRef.current.board, cue.uid, cue.attack, cue.health)?.();
          return;
        }
      }
      setSotHolds((prev) => releaseSotCue(prev, cue));
      if (cue.kind === 'arrive') {
        sotArrivedRef.current.add(cue.uid); // materialised by the layout pass below once the row renders it
        return;
      }
      const el = unitEl(cue.uid);
      const target = el ? restingCenterOf(el) : null;
      if (!target) return;
      const source = sourceAt(cue.source);
      shopFuse(runRef.current.board, cue.uid, cue.attack, cue.health)?.(); // Flashover's fuse, its Attack at the ignite (R-FX-FLASHOVER-FUSE-01)
      const srcCard = cue.source.kind === 'minion' ? CARD_INDEX[cue.source.cardId] : undefined;
      fireBuffFx({
        source, target, cardId: srcCard?.id ?? '', tribe: srcCard?.tribe ?? 'neutral', sourceless: !source,
        uids: { source: cue.source.kind === 'minion' ? cue.source.uid : null, target: cue.uid },
        // A Start of Turn Ancient beat (labelled with the Ancient's name) plays its own tendril (R-FX-ANCIENT-TENDRIL-02).
        ancient: cue.source.kind === 'hero' ? ancientOfLabel(cue.source.label, pickedAncientOf(runRef.current)) : undefined,
      });
    };
    // A Quest paid on a beat: its reward lands after the Quest complete (and its evolve) has played (owner 2026-11-30).
    const plan = planSotBeats(beats, (b) => {
      const q = b.source.kind === 'minion' ? questSotPendingRef.current.get(b.source.uid) : undefined;
      return q ? QUEST_REWARD_AT_MS + (q.reward === 'evolve' ? QUEST_FX.evolveMs : 0) : undefined;
    });
    // Each given keyword's look stays hidden until its beam lands (the launch re-arms the hold on time).
    for (const cue of plan.cues) if (cue.kind === 'keyword' && isBeamKeyword(cue.keyword)) holdKeywordLook(cue.keyword, cue.uid, cue.at + 600);
    for (const cue of plan.cues) {
      const id = window.setTimeout(() => {
        sotTimersRef.current = sotTimersRef.current.filter((t) => t !== id);
        fire(cue);
      }, cue.at);
      sotTimersRef.current.push(id);
    }
    // The batch has played: release anything still held (a card sold mid-beat) and let the turn start.
    const done = window.setTimeout(() => {
      sotTimersRef.current = sotTimersRef.current.filter((t) => t !== done);
      if (sotQueueRef.current.length > 0) return; // a later batch is queued behind: it ends the hold
      setSotHolds(NO_SOT_HOLDS);
      setSotPlaying(false);
    }, plan.durationMs);
    sotTimersRef.current.push(done);
  }, [inCombat, wipe, run.phase, sotQueued]);
  // A released arrival materialises out of arcane dust in its row, the same coalesce a conjured card plays. Runs every
  // commit (no deps) but costs one Set read when nothing is pending.
  useLayoutEffect(() => {
    if (sotArrivedRef.current.size === 0) return;
    for (const uid of [...sotArrivedRef.current]) {
      const el = document.querySelector<HTMLElement>(`.card[data-uid="${CSS.escape(uid)}"]`);
      if (!el) continue;
      sotArrivedRef.current.delete(uid);
      formCard(el, 'turn');
    }
  });
  useEffect(() => () => { sotTimersRef.current.forEach(window.clearTimeout); sotTimersRef.current = []; }, [screenId]);

  // AURA WAVE: a run-wide tribe-aura channel rose this action (auraFxSeq bumped) — bloom a tribe-colored wave
  // from the board CENTRE out to both edges. It's a GLOBAL cue (the aura touched the whole board), so it fires
  // over the board region regardless of which cards match (the old per-card wash showed nothing when no matching
  // card was on screen). Full board width from the zone, vertical band hugging the card row. Colors come from the
  // tribe's tendril palette so the aura language matches the tribe's buff language.
  // AN IMP BUFF WITH NO IMP ON THE BOARD (R-IMP-GRIN-01): the grin shows alone beside its giver: a minion, or a rune's badge. With no
  // giver known (a spell) it is the minion just played, else the middle of the row.
  const grinWithoutImps = useCallback((giverUid?: string, rune?: string): void => {
    const board = runRef.current.board;
    if (board.some((c) => isImpCard(c.cardId))) return;
    const seen = prevBoardUidsRef.current, uid = giverUid ?? board.find((c) => seen && !seen.has(c.uid))?.uid ?? board[Math.floor(board.length / 2)]?.uid;
    const el = uid ? findEl(uid) as HTMLElement | null : null, at = el && restingCenterOf(el);
    // The Imp that fades in shows an Imp's numbers before and after this buff (the run's Imp buff is already raised).
    const now = runRef.current.impBuff ?? { attack: 0, health: 0 }, d = runRef.current.auraFx?.find((x) => x.tribe === 'demon');
    const after = { attack: 1 + now.attack, health: 1 + now.health }, before = { attack: after.attack - (d?.attack ?? 0), health: after.health - (d?.health ?? 0) };
    const size = document.querySelector('.row .card')?.getBoundingClientRect(), badge = rune && size ? badgeGiver(runeNodeEl(rune), size.width, size.height) : null;
    if (badge) grinAlone('grin:shop', badge, 1, { before, after });
    else if (el && at) { const w = el.offsetWidth ? el.getBoundingClientRect() : null; if (w) grinAlone('grin:shop', { left: at.x - w.width / 2, top: at.y - w.height / 2, width: w.width, height: w.height }, 1, { before, after }); }
  }, [findEl]);
  // LANTERN OF SOULS SETS THEM FREE (R-FX-LANTERN-SOULS-01), whoever cast it: one soul for every Undead the Aura reaches, your board and
  // the Shop's offers. A LAYOUT effect, in the commit that raises the numbers, so each is held until its own soul is in.
  const lanternSeqRef = useRef(-1);
  const prevLanternSeq = useSwapRef(run.auraFxSeq ?? 0, swapped);
  useLayoutEffect(() => {
    const seq = run.auraFxSeq ?? 0;
    if (seq === prevLanternSeq.current) return;
    prevLanternSeq.current = seq;
    const rise = run.auraFx?.find((x) => x.tribe === 'undead'), who = rise && !inCombat && canLantern() ? lanternInShop(run, handCastRef.current, performance.now()) : null;
    if (!rise || !who) return;
    handCastRef.current = null;
    const wait = shopDestroyBeatRemainingMs(), uids = rise.targets.filter((uid) => !run.hand.some((c) => c.uid === uid));
    const lands = playLantern({ key: `shop:${seq}`, ...(who.at ? { at: who.at } : { el: who.by ? spellBuffSourceEl(who.by) : null }), delayMs: wait }, uids.map((uid) => findEl(uid)));
    lanternSeqRef.current = seq;
    lands.forEach((ms, i) => { if (ms >= 0) holdStat(uids[i]!, { attack: rise.attack, health: rise.health }, { origin: 'cue', startAt: ms, rollMs: 120 }); });
  }, [run.auraFxSeq]);
  const fireAuraWave = useCallback((tribe: NonNullable<RunState['auraFx']>[number]['tribe'], giverUid?: string, targets?: readonly string[], rune?: string): void => {
    if (tribe === 'demon') grinWithoutImps(giverUid, rune);
    // GENERIC AURA-WAVE VISUAL REMOVED 2026-09-02 (owner ask: replace every stock buff cue with an authored
    // pixi effect). The run-wide tribe-aura channel (`auraFxSeq` / `auraFx`) still bumps and fires this on the
    // action it rose — so the moment + its tribe are preserved and a replacement effect anchored to the board
    // region drops straight in here.
    // UNDEAD AURA (owner-authored `undead-aura-buff`, wired 2026-09-16): every rise of the run-wide Undead Aura —
    // Deathswarmer's Shout, Forsaken Weaver, Karthus, Anubis's Lantern, a Soul Script bake — plays the
    // camera-anchored surge over the board. Per-card tendrils on the bodies it buffs stay as they are.
    // SOUL EDGE (R-UNDEAD-SOUL-EDGE-01, owner 2026-12-17): the surge is now two blades of soul light down the rim of every
    // Undead the Aura reaches (your board and the Shop's offers), meeting at the Attack number. With no Undead on screen
    // the old surge still plays, so the rise is never silent to the eye.
    if (tribe === 'undead') {
      sfx.undeadAura(); // the owner's surge clip, exclusive — never overlaps itself
      const run = runRef.current, uids = targets ?? run.auraFx?.find((x) => x.tribe === 'undead')?.targets ?? [];
      // A card this action also buffed gets its blades with that buff, on its own beat (`replayBuffFxEvents`). The rest
      // (the Shop's offers, a rise that only folds into the printed numbers) get theirs here.
      const buffed = new Set(run.recruitBuffFx.filter((e) => soulsInShop(run.auraFx, e)).map((e) => e.targetUid));
      const drawn = soulEdges(uids.filter((uid) => !buffed.has(uid)).map((uid) => findEl(uid)));
      if (drawn === 0 && buffed.size === 0 && canPlayDefs()) playDef('undead-aura-buff', { camera: { x: window.innerWidth / 2, y: window.innerHeight / 2 } });
    }
  }, [grinWithoutImps, findEl]);
  useEffect(() => {
    if ((run.auraFxSeq ?? 0) === prevAuraSeq.current) return;
    prevAuraSeq.current = run.auraFxSeq ?? 0;
    if (inCombat) return;
    const waves = (run.auraFx ?? []).filter((e) => e.tribe !== 'undead' || lanternSeqRef.current !== run.auraFxSeq);
    afterFall(() => { for (const entry of waves) fireAuraWave(entry.tribe, undefined, entry.targets, entry.rune); });
  }, [run.auraFxSeq]);

  // A freshly-played minion with a Battlecry gets a one-shot flourish beneath it. Diff the
  // board's uids; a new card whose def has an onPlay effect (or Choose One) just fired its
  // Battlecry. (Summoned tokens like Strays have no onPlay, so they don't flash.)
  useEffect(() => {
    if (inCombat) {
      prevBoardUidsRef.current = new Set(run.board.map((c) => c.uid));
      // Drop any pending holds on the way into a fight — the flourish belongs to the shop, and a timer that
      // outlives the phase would clear a uid that the next recruit phase has legitimately re-flagged.
      for (const t of bcTimersRef.current.values()) window.clearTimeout(t);
      bcTimersRef.current.clear();
      return;
    }
    const prev = prevBoardUidsRef.current!; // seeded at render (the ??= above) — never null in effects
    const fresh = run.board
      .filter((c) => {
        if (prev.has(c.uid)) return false;
        const def = CARD_INDEX[c.cardId];
        return !!def && (def.effects.some((e) => e.on === 'onPlay') || (def.chooseOne?.length ?? 0) > 0);
      })
      .map((c) => c.uid);
    prevBoardUidsRef.current = new Set(run.board.map((c) => c.uid));
    if (fresh.length === 0) return;
    // A Shout with an authored burst (the generic `shout` binding → `shout-icon-effect`, or a card override)
    // shows the burst INSTEAD of the medallion pulse — the same suppression the `spellCast` / `minionBuffed`
    // cues use above so a bound effect never double-ups with the stock CSS pulse. A Shout with no binding keeps
    // the medallion pulse as the fallback. The Shout SOUND stays either way.
    const pulseFallback = fresh.filter(
      (uid) => !bindingFor(run.board.find((c) => c.uid === uid)?.cardId ?? null, 'shout'),
    );
    // Only when a card actually takes the medallion pulse (R-PERF-APM-03): the unconditional write handed React a NEW
    // Set on every played Shout, bound burst or not, which is one whole extra `Recruit` render per play.
    // Its Shout is heard and seen at its on-play moment, `playMs` after it was let go (R-PLAY-FREE-FALL-01).
    const announce = (): void => {
    if (pulseFallback.length > 0) setBattlecryUids((s) => new Set([...s, ...pulseFallback]));
    // ...except when the card that just landed is the one that raised RUBY strength in this same action: the Ruby
    // cue rings its own whoosh + pickaxe strike, and the generic chime on top was one sound too many (owner
    // 2026-11-11). Read off the reducer's own stamp (`rubyPowerFxUid`), not the card's printed effects, so it
    // covers a Shout AND a Choose One pick (Cave Cutter's "+1/+1"), and still chimes for the other pick.
    const rubySeq = run.rubyPowerFxSeq;
    // A Choose One pick may stamp no uid; with one fresh card it can only be that card.
    const rubyUid = rubySeq !== shoutRubySeqRef.current ? (run.rubyPowerFxUid ?? (fresh.length === 1 ? fresh[0] : undefined)) : undefined;
    const raisedRubies = !!rubyUid && fresh.includes(rubyUid);
    shoutRubySeqRef.current = rubySeq;
    if (!raisedRubies || fresh.length > 1) sfx.triggerPulse(); // the Shout sound stays, whether the visual is the burst or the medallion pulse (deduped)
    // The SAME signal, published as a bindable moment. `fresh` is already "a minion whose Shout just fired",
    // which is the source `recruitMoments.ts` requires before a kind may exist — this adds no new detection,
    // it names the one that was already driving the medallion.
    //
    // ONE MOMENT PER MINION, each naming its own card as the source: two different minions played in the same
    // action must each resolve their own binding, and a single moment carrying both recipients would make the
    // second silently take the first's effect.
    for (const uid of fresh) {
      const cardId = run.board.find((c) => c.uid === uid)?.cardId ?? null;
      if (cardId === null) continue;
      runRecruitMomentCues(
        shoutMoment(uid, cardId),
        {
          cardIdOf: (u) => runRef.current.board.find((c) => c.uid === u)?.cardId ?? null,
          measure: (u) => {
            const el = document.querySelector<HTMLElement>(`[data-uid="${u}"]`);
            return leftSpotOf(u, el) ?? (el ? restingCenterOf(el) : null);
          },
          // The Shout burst keeps its visuals but drops its own sound when this card's Shout raised Ruby strength.
          muteSound: uid === rubyUid,
        },
      );
    }
    /* The 760ms clear is PER UID and must outlive this effect's next run. It used to be a single timeout
       cancelled by the effect's own cleanup — and the deps are `[run.board, inCombat]`, so ANY board change
       inside that window (a buff writing a new array, a sell, a reorder) killed the clear and left the minion
       flagged in `battlecryUids` forever. That is what produced the errant reorder pulses the owner reported:
       the medallion keeps `.pulsing`, and React moving a keyed child on a warband reorder re-inserts its DOM
       node — which RESTARTS the CSS animation. So a long-dead Battlecry flashed again every time you shuffled
       cards past it. Same defect, and same fix, as the combat medallion hold (#735). */
    for (const uid of pulseFallback) { // only the uids that actually got the medallion pulse need a clear
      const prevT = bcTimersRef.current.get(uid);
      if (prevT !== undefined) window.clearTimeout(prevT);
      bcTimersRef.current.set(uid, window.setTimeout(() => {
        bcTimersRef.current.delete(uid);
        setBattlecryUids((s) => {
          if (!s.has(uid)) return s;
          const n = new Set(s);
          n.delete(uid);
          return n;
        });
      }, 760));
    }
    };
    afterFall(announce, true);
  }, [run.board, inCombat]);

  // `minionPlayed` cue — fire the by-card "played from hand" binding (e.g. Void Panther → its growl). A minion
  // played from hand is NEW to the board this frame AND was in the hand LAST frame (a played card keeps its
  // uid moving hand→board), which excludes tokens summoned by other cards and Triple-merges (a merged minion
  // is a brand-new uid, never in hand). Its own board/hand snapshots — not the Shout effect's `prevBoardUidsRef`
  // (which that effect mutates) nor the coalesce watcher's `prevHandUidsRef` (advanced mid-commit) — so the
  // two detectors can't race. Unbound cards cost one `bindingFor` lookup and play nothing.
  useEffect(() => {
    if (inCombat) {
      playedPrevBoardRef.current = new Set(run.board.map((c) => c.uid));
      playedPrevHandRef.current = new Set(run.hand.map((c) => c.uid));
      return;
    }
    const prevBoard = playedPrevBoardRef.current!; // seeded at render (the ??= above) — never null in effects
    const prevHand = playedPrevHandRef.current!;
    const played = run.board.filter((c) => !prevBoard.has(c.uid) && prevHand.has(c.uid));
    playedPrevBoardRef.current = new Set(run.board.map((c) => c.uid));
    playedPrevHandRef.current = new Set(run.hand.map((c) => c.uid));
    // ONE moment per minion, each naming its own card as the source, so two minions played in the same action
    // each resolve their own binding (mirrors the Shout cue's per-uid loop).
    for (const c of played) {
      onTouchdown(c.uid, () => runRecruitMomentCues(
        minionPlayedMoment(c.uid, c.cardId),
        {
          cardIdOf: (u) => runRef.current.board.find((b) => b.uid === u)?.cardId ?? null,
          measure: (u) => {
            const el = document.querySelector<HTMLElement>(`[data-uid="${u}"]`);
            return leftSpotOf(u, el) ?? (el ? restingCenterOf(el) : null);
          },
        },
      ));
    }
  }, [run.board, run.hand, inCombat]);

  // (Removed 2026-08-06, owner call: the golden-deploy self-buff PULSE. It fired `pixiFx.pulse` — the same
  // "this unit was just empowered" flourish combat uses — on every new golden uid landing on the board, even
  // though a deploy buffs nothing. It read as a phantom buff. It was invisible to the 2026-08-04 repro attempt
  // because that probe checked DOM classes and this was a canvas draw. Golden deploys now land quietly.)

  /**
   * QUEST (minion keyword) IN THE SHOP: play each stamped completion on its minion, and for an evolve reward chain
   * the evolve behind it (the exclamation point and its burst, then the flip: the card becomes its new form at the
   * flip's edge-on instant). Times are `QUEST_FX` (the same table combat's clock uses). One-shots only.
   *
   * An evolve a fight earned is never stamped (`settleCombat`; combat played it on its own beats, R-EVOLVE-ART-01). A stamp made as the
   * Shop opens (Start of Turn: the rewards a fight or End of Turn left due, a "stay N turns" Quest) plays on that
   * minion's own Start of Turn beat (`questSotPendingRef`, fired from the beat's source pulse below), not under the
   * return wipe.
   */
  const questTimersRef = useRef<number[]>([]);
  const questSotPendingRef = useSwapRef<Map<string, { uid: string; reward: string; seq: number; cardId: string; from?: string | undefined }>>(new Map(), swapped);
  /** The stamps whose presentation has started, and how many of each stamp's entries are still playing. */
  const questStartedRef = useRef(new Map<number, number>());
  /** One of a stamp's entries has finished: the stamp leaves (its holds land) when its last one has. */
  const questEntryDone = (seq: number): void => {
    const left = (questStartedRef.current.get(seq) ?? 1) - 1;
    questStartedRef.current.set(seq, left);
    if (left <= 0) setQuestLive((prev) => (prev.some((st) => st.seq === seq) ? prev.filter((st) => st.seq !== seq) : prev));
  };
  const questSwap = (seq: number, uid: string): void => {
    setQuestLive((prev) => prev.map((st) => (st.seq === seq && !st.swapped.has(uid) ? { ...st, swapped: new Set([...st.swapped, uid]) } : st)));
  };
  /** The evolve on `uid` has landed: the keywords it added are drawn from now on. */
  const questLand = (seq: number, uid: string): void => {
    setQuestLive((prev) => prev.map((st) => {
      if (st.seq !== seq || !st.evolveKw.has(uid)) return st;
      const evolveKw = new Map(st.evolveKw);
      evolveKw.delete(uid);
      return { ...st, evolveKw };
    }));
  };
  const playQuestSequenceRef = useRef<(q: { uid: string; reward: string; seq: number; cardId: string; from?: string | undefined }) => void>(() => undefined);
  playQuestSequenceRef.current = (q) => {
    const boxNow = (): QuestFxBox | null => {
      const el = findEl(q.uid) as HTMLElement | null;
      return el ? questBoxOf(el) : null;
    };
    const finish = (): void => questEntryDone(q.seq);
    const box = boxNow();
    // Its tribe colours the light: the Quest minion as it is (for an evolve, the form it is about to leave).
    const questCard = q.reward === 'evolve' ? questEvolveSource(q.cardId, q.from) ?? q.cardId : q.cardId;
    const locate = (): HTMLElement | null => document.querySelector<HTMLElement>(`[data-zone="warband"] .row .card[data-uid="${q.uid}"]`);
    if (box) playQuestComplete(q.uid, box, { card: evolveCardElement(findEl(q.uid)), cardId: questCard, locate });
    if (q.reward !== 'evolve') { questTimersRef.current.push(window.setTimeout(finish, QUEST_FX.completeMs)); return; }
    // The evolve follows the completion: the flip plays on the card, and the hold drops (the new form renders) at
    // its edge-on instant. Plain timers, never `shopFxLater`: a Quest is never shortened or dropped by rapid input, and
    // a dropped step must not leave a card on its old form (`playEvolve` delivers the swap on every path).
    questTimersRef.current.push(window.setTimeout(() => {
      const b = boxNow();
      const el = findEl(q.uid);
      const swap = (): void => questSwap(q.seq, q.uid);
      const land = (): void => questLand(q.seq, q.uid);
      if (!b || !el) { swap(); land(); finish(); return; }
      playEvolve(q.uid, evolveCardElement(el), b, { into: q.cardId, from: questCard, tribe: CARD_INDEX[q.cardId]?.tribe, onEdge: swap, onLand: land, onDone: finish, locate });
    }, QUEST_FX.completeMs));
  };
  /**
   * A QUEST EVOLVE EARNED AT END OF TURN gets its moment too. End of Turn resolves inside `faceOmen`, which also flips
   * the screen to the fight, so by the time the stamp is committed the Shop is gone and the fight starts with the new
   * form already standing there. The End-of-Turn presentation holds the resolved state BEFORE it commits
   * (`prepared.after`), so this plays the completion and the flip on the Shop board right after the last End-of-Turn
   * beat, with the swap delivered through the same projected-transform slot a beat uses (`eotTransforms`), and only
   * then lets the commit through. No stamp, no evolve: `done` runs at once and the turn ends exactly as before.
   */
  const playEotQuestEvolves = (after: RunState, done: () => void): void => {
    const before = runRef.current;
    const list = (after.minionQuestFxSeq ?? 0) !== (before.minionQuestFxSeq ?? 0)
      ? (after.minionQuestFx ?? []).filter((q) => q.reward === 'evolve' && before.board.some((c) => c.uid === q.uid && c.cardId !== q.cardId))
      : [];
    if (list.length === 0) { done(); return; }
    let left = list.length;
    const one = (): void => { left -= 1; if (left === 0) done(); };
    // TALLY, then EXCLAMATION, then EVOLVE: the counter ticks full first (`eotQuestPaid`), the emblem arrives over a
    // counter that already reads done, and the flip follows the completion.
    list.forEach((q, i) => {
      questTimersRef.current.push(window.setTimeout(() => {
        setEotQuestPaid((prev) => (prev.has(q.uid) ? prev : new Set([...prev, q.uid])));
        // The face swaps at the edge with the new form's keywords still held (`eotEvolveAloft`); they land with it.
        const swap = (): void => {
          setEotEvolveAloft((prev) => (prev.has(q.uid) ? prev : new Set([...prev, q.uid])));
          setEotTransforms((prev) => new Map(prev).set(q.uid, q.cardId));
        };
        const land = (): void => setEotEvolveAloft((prev) => { if (!prev.has(q.uid)) return prev; const next = new Set(prev); next.delete(q.uid); return next; });
        questTimersRef.current.push(window.setTimeout(() => {
          const el = findEl(q.uid) as HTMLElement | null;
          const box = el ? questBoxOf(el) : null;
          if (!el || !box) { swap(); land(); one(); return; }
          const fromCard = questEvolveSource(q.cardId, q.from) ?? q.cardId;
          playQuestComplete(q.uid, box, { card: evolveCardElement(el), cardId: fromCard });
          questTimersRef.current.push(window.setTimeout(() => {
            playEvolve(q.uid, evolveCardElement(el), box, { into: q.cardId, from: fromCard, tribe: CARD_INDEX[q.cardId]?.tribe, onEdge: swap, onLand: land, onDone: one });
          }, QUEST_FX.completeMs));
        }, QUEST_FX.eotTallyLeadMs));
      }, i * 140));
    });
  };
  useEffect(() => {
    // Every new live stamp starts on its own; nothing here cancels a stamp already playing (round 8).
    for (const st of questLive) {
      if (questStartedRef.current.has(st.seq)) continue;
      questStartedRef.current.set(st.seq, st.list.length);
      if (st.sot) {
        // Stamped as the Shop opened: each plays on its minion's own Start of Turn beat. A safety release covers a beat
        // that never pulses (its minion left the board): the stamp's holds drop.
        for (const q of st.list) questSotPendingRef.current.set(q.uid, { uid: q.uid, reward: q.reward, seq: st.seq, cardId: q.cardId, from: q.from });
        questTimersRef.current.push(window.setTimeout(() => {
          for (const [uid, q] of questSotPendingRef.current) if (q.seq === st.seq) questSotPendingRef.current.delete(uid);
          questStartedRef.current.set(st.seq, 0);
          setQuestLive((prev) => prev.filter((x) => x.seq !== st.seq));
        }, 8000));
        continue;
      }
      st.list.forEach((q, i) => {
        const go = (): void => playQuestSequenceRef.current({ uid: q.uid, reward: q.reward, seq: st.seq, cardId: q.cardId, from: q.from });
        if (i === 0) go(); else questTimersRef.current.push(window.setTimeout(go, i * 140)); // several at once: a short left-to-right stagger
      });
    }
    if (questLive.length === 0 && questStartedRef.current.size > 64) questStartedRef.current.clear();
  }, [questLive]);
  useEffect(() => () => { for (const t of questTimersRef.current) window.clearTimeout(t); }, []);

  // Shop-phase TRANSFORM flash: a board card whose cardId changed IN PLACE (uid stable) just transformed — Spirit
  // Pup → Spirit Worgen on its 10th spell (`spellCastTransform` keeps the uid, swaps cardId). Bloom the SAME ascend
  // flash combat uses, at the card's slot, so a shop transform reads as dramatically as a combat one. Gated to a def
  // that can actually morph (spellCastTransform / ascendInto) so a triple / golden / Magnetic merge never false-fires.
  const prevBoardCardIdsRef = useSwapRef<Map<string, string> | null>(null, swapped);
  useEffect(() => {
    const current = new Map(run.board.map((c) => [c.uid, c.cardId]));
    if (prevBoardCardIdsRef.current === null || inCombat) { prevBoardCardIdsRef.current = current; return; }
    const prev = prevBoardCardIdsRef.current;
    prevBoardCardIdsRef.current = current;
    for (const c of run.board) {
      const was = prev.get(c.uid);
      if (!was || was === c.cardId) continue;
      const wasDef = CARD_INDEX[was];
      if (!wasDef || !(wasDef.effects.some((e) => e.do === 'spellCastTransform') || wasDef.ascendInto)) continue;
      const el = findEl(c.uid);
      if (!el) continue;
      const r = (el.querySelector<HTMLElement>('.archbox') ?? el).getBoundingClientRect();
      const cfg = ASCEND_PRESETS[ascendPreset(c.cardId, c.tribe)];
      pixiFx.flashBloom(r.left + r.width / 2, r.top + r.height / 2, {
        flashSize: cfg.flashSize, flashMs: cfg.flashMs, flashAlpha: cfg.flashAlpha, colorGlow: cfg.colorGlow, blend: 'screen',
      });
    }
  }, [run.board, inCombat]);

  /**
   * AN EQUIPMENT'S CHOOSE ONE OPENED → its authored flourish, over the window (owner ask 2026-08-31:
   * "this effect should play WHEN the choose one happens ... on top of the choose one immediately").
   *
   * Keyed on the Equipment id rather than on a sequence number, because the prompt IS the event: it appears
   * exactly once per press and cannot repeat without closing first. The ref is what makes a re-render during
   * the open prompt a no-op.
   *
   * Fired immediately — no tuner delay. The prompt is a decision the player is about to make, so a flourish
   * that arrives after they have started reading is late by definition.
   *
   * The def carries `slot: 'above'`, which is what puts it over the z160 overlay; a camera-anchored def
   * needs no staged anchors (`playDef` fills the viewport centre in), but the centre is passed for source and
   * target too so a future layer on another anchor still lands somewhere sensible rather than in the corner.
   */
  const prevChooseOneEq = useSwapRef<string | undefined>(undefined, swapped);
  useEffect(() => {
    const eqId = run.chooseOne?.equipmentId;
    if (eqId === prevChooseOneEq.current) return;
    prevChooseOneEq.current = eqId;
    if (!eqId) return;
    const eq = EQUIPMENT_INDEX[eqId];
    if (!eq) return;
    const c = { x: window.innerWidth / 2, y: window.innerHeight / 2 };
    if (eq.useFxId && canPlayDefs()) playDef(eq.useFxId, { source: c, target: c, cursor: c, camera: c });
    if (eq.useSfxId && getEquipFxConfig().useSfxOn) sfx.equipmentUse(eq.useSfxId);
  }, [run.chooseOne?.equipmentId]);

  // Discover opened → erupt the golden magic burst on the overlay's behind-the-cards FX layer. Fired once
  // the burst app has initialised (attach resolves immediately if already created).
  useEffect(() => {
    if (!run.discover || discoverDeathHold) return; // held behind a shop death: the burst fires when the overlay does
    const el = discoverBurstRef.current;
    if (!el) return;
    void discoverFx.attach(el).then(() => discoverFx.discoverBurst(window.innerWidth / 2, window.innerHeight / 2));
  }, [run.discover, discoverDeathHold]);
  // The hero-power Discover wears the same burst. Its offer can open behind the turn-start curtain (Mimicry), so
  // this waits on `overlaysHeld`: the layer only mounts with the dialog. A Return from Peek does not re-fire it.
  useEffect(() => {
    if (!run.powerOffer || overlaysHeld) return;
    const el = discoverBurstRef.current;
    if (!el) return;
    void discoverFx.attach(el).then(() => discoverFx.discoverBurst(window.innerWidth / 2, window.innerHeight / 2));
  }, [run.powerOffer, overlaysHeld]);

  // THE SHOUT-WATCHER FLASH (`run.karwindFlash`, the sim's name for the channel): Bane's purple Fodder haze (~0.5s).
  // Karwind stamps the same channel, but his Dragons play the Dragon tribe buff look now (R-TRIBE-BUFF-01, owner
  // 2026-12-21: "lets add the new dragon tribe effect to karwind and remove his old effect"), so his orange flame is
  // gone and only the haze is drawn. A minion another buffer reached with an effect of its own (a binding or its tribe
  // look) never hazes too: one buff, one effect.
  useEffect(() => {
    if (run.karwindFlashSeq === prevKarwindSeq.current) return;
    prevKarwindSeq.current = run.karwindFlashSeq;
    const covered = new Set<string>();
    for (const e of run.recruitBuffFx ?? []) {
      if (e.sourceCardId === '' || e.sourceUid === undefined) continue;
      if (bindingFor(e.sourceCardId, 'minionBuffed') !== null || tribeLookFor(e.sourceCardId) !== null) covered.add(e.targetUid);
    }
    // Only a body that HAZES is kept (Bane himself, or a Fodder card): any other uid on the channel would draw nothing,
    // and setting it would cost a whole Shop render on every Karwind proc for no picture (R-PERF-APM-03).
    const hazes = (u: string): boolean => {
      const id = run.board.find((c) => c.uid === u)?.cardId;
      return id === 'bane' || (id !== undefined && CARD_INDEX[id]?.keywords.includes('FD') === true);
    };
    const uids = (run.karwindFlash ?? []).filter((u) => !covered.has(u) && hazes(u));
    if (uids.length === 0) return;
    setKarwindFlameUids(new Set(uids));
    /* The 520ms clear lives in a REF, not this effect's cleanup. `run.karwindFlash` is in the deps and the
       reducer `structuredClone`s state on every dispatch (reducer.ts), so that array gets a fresh identity on
       EVERY action — this effect re-runs constantly, and a cleanup-owned timer was cancelled by the next
       dispatch. The seq guard above then early-returns, so nothing rescheduled it and the haze stuck on
       until the next proc. Same defect as the two medallion pulses (#735, #736). */
    if (karwindTimerRef.current !== undefined) window.clearTimeout(karwindTimerRef.current);
    karwindTimerRef.current = window.setTimeout(() => {
      karwindTimerRef.current = undefined;
      setKarwindFlameUids(new Set());
    }, 520);
  }, [run.karwindFlashSeq, run.karwindFlash, run.recruitBuffFx, run.board]);

  // The living aim line (the SPELL-drag half + the `body.aiming` cursor) is synced by `DragOverlay` (perf
  // 2026-09-17), which subscribes to the drag it draws from; the hero-power / Battlecry paths push their own
  // coordinates straight into Pixi from their rAF-coalesced move handlers above.

  // A CONSUME (R-FX-CONSUME-SHARDS-01, owner 2026-12-18): a copy of the meal stands where the meal stood (a Fodder, which has
  // no slot, pops in above the shop line), and SHARD STREAM plays from it into whoever ate it (`shardStream/shardFx.ts`): the
  // eater gathers a ball of energy, the meal shatters as it goes off, and the shards crumble into mist that streams in.
  // Shared by the per-action watchers below AND the End-of-Turn beats, so every Consume looks and sounds the same. Returns
  // a cancel fn. One call = every meal eaten at one moment: an eater with several meals takes ONE hit for all of them.
  const playFodderEat = useCallback((events: NonNullable<RunState['fodderEaten']>, startDelayMs = 0): (() => void) => {
    // `startDelayMs` (Dark Ruby, owner Ruby batch 2026-09-24): the copy appears in its slot at once, but the Consume
    // waits, so the eaten minion stays visible while the Ruby's first gem lands.
    const key = ++eatKeyRef.current;
    let raf = 0;
    let tries = 0;
    let delayTimer = 0;
    let dropTimer = 0;
    let stopPlay: (() => void) | null = null;
    const drop = (): void => setFodderAnim((prev) => (prev.some((a) => a.key === key) ? prev.filter((a) => a.key !== key) : prev));
    const cancel = (): void => {
      liveEatsRef.current.delete(cancel);
      cancelAnimationFrame(raf);
      clearShopTimeout(delayTimer);
      window.clearTimeout(dropTimer);
      stopPlay?.();
      drop();
    };
    // Measure + play once the tavern row is actually in the DOM. If it isn't yet (a consume that procs
    // before the shop has laid out / mid-transition), RETRY on the next frames instead of bailing — the
    // old code marked the seq seen and returned, so that consume's anim was lost forever (never replays).
    const tryShow = (): void => {
      const rowEl = document.querySelector('[data-zone="tavern"] .row');
      if (!rowEl || !rowEl.getClientRects().length) {
        if (tries++ < 40) raf = requestAnimationFrame(tryShow); // ~0.65s of frames for the tavern to mount
        else cancel();
        return;
      }
      const rr = rowEl.getBoundingClientRect();
      const sample = rowEl.querySelector('.card:not(.dragsrc)')?.getBoundingClientRect();
      const w = sample?.width ?? rr.height * 0.752;
      const h = sample?.height ?? rr.height;
      const slotted: boolean[] = [];
      const ghosts = events.map((ev, i) => {
        // Start from the eaten card's OWN slot — its pre-removal centre, captured in `shopRectsRef.prev`. A shop-minion
        // consume carries the offer's `uid`; a Fodder token has none, and an unmeasured slot (a consume before the shop
        // laid out) also misses: both fall back to a fanned row-centre, hovering just above the shop line.
        const uid = (ev as { uid?: string }).uid;
        // `cur` still holds the card while its slot is held open (the snapshot effect never swapped), and is the
        // freshest; once the row has closed over it, only `prev` has it.
        const seen = uid ? (shopRectsRef.current.cur.get(uid) ?? shopRectsRef.current.prev.get(uid)) : undefined;
        // Best of all is the slot itself, still in the row: the card, or the empty box that holds its place (no height,
        // but its middle is the card's middle). The snapshot can be a few px old when the row moved without re-dealing.
        const slot = uid ? rowEl.querySelector(`.card[data-uid="${uid}"]`)?.getBoundingClientRect() : undefined;
        const snap = slot && slot.width > 0
          ? { cx: slot.left + slot.width / 2, cy: slot.top + slot.height / 2, w: slot.width, h: slot.height || seen?.h || h }
          : seen;
        slotted.push(!!snap);
        const gw = snap?.w ?? w;
        const gh = snap?.h ?? h;
        const x0 = snap ? snap.cx - gw / 2 : rr.left + rr.width / 2 + (i - (events.length - 1) / 2) * (w * 0.72) - w / 2;
        const y0 = snap ? snap.cy - gh / 2 : rr.top - h * 0.62;
        return { fid: ev.fodderId, attack: ev.attack, health: ev.health, x0, y0, w: gw, h: gh };
      });
      setFodderAnim((prev) => [...prev, { key, ghosts }]);
      // `setFodderAnim` only schedules a render, so wait across frames until the copies are in the DOM, then play once.
      let startTries = 0;
      const start = (): void => {
        const els = ghosts.map((_, i) => document.querySelector<HTMLElement>(`.fodderghost[data-gkey="${key}"][data-gidx="${i}"]`));
        if (els.some((el) => !el)) {
          if (startTries++ < 30) raf = requestAnimationFrame(start);
          else cancel();
          return;
        }
        // The eater is a WARBAND body or, since Set 3, the STARFORM token sitting in the tavern row (its `shopEaten`
        // record carries the token's own uid as the eater; see `starformStandIn`): the same Consume in starlight blue.
        const mouthOf = (uid: string): { el: Element | null; star: boolean } => {
          const body = document.querySelector(`[data-zone="warband"] .row .card[data-uid="${uid}"]`);
          if (body) return { el: body, star: false };
          const token = document.querySelector(`[data-zone="tavern"] .card.starform[data-uid="${uid}"]`);
          return { el: token, star: !!token };
        };
        const meals = events.map((ev, i) => {
          const m = mouthOf(ev.eaterUid);
          return { ghost: els[i]!, eater: m.el, pop: !slotted[i], star: m.star };
        });
        const stops = [false, true].flatMap((star) => {
          const mine = meals.filter((m) => m.star === star);
          return mine.length ? [playShardStream(mine, { star })] : [];
        });
        stopPlay = () => { for (const stop of stops) stop(); };
        dropTimer = window.setTimeout(() => { drop(); dropTimer = window.setTimeout(() => liveEatsRef.current.delete(cancel), SHARD.end - SHARD.slotFree + 100); }, SHARD.slotFree);
      };
      if (startDelayMs > 0) delayTimer = shopTimeout(start, startDelayMs);
      else raf = requestAnimationFrame(start);
    };
    liveEatsRef.current.add(cancel);
    tryShow();
    return cancel;
  }, [setFodderAnim]);

  /**
   * WITHHOLD each eater's gain until the last of the mist reaches it (`fx/statHold.ts`) — the fodder sibling of the
   * ruby cascade's hold above, and placed under the same rule: **in the commit that raises the value**.
   *
   * That rule is the whole reason this is a separate function called from layout effects rather than two
   * lines inside `playFodderEat`. A hold is a DELTA subtracted from whatever the badge currently shows, so a
   * commit that applies the hold without the raise prints `old − gain` — a number strictly below anything
   * the minion has ever had, on the readout players buy and position from. `playFodderEat` is reached from a
   * passive effect (after paint) and from the End-of-Turn beat loop (before its `setEotAnimStats`), and its
   * DOM-retry loop can fire up to ~0.65s late — long enough that `Card`'s intrinsic roll for the same change
   * has already finished and been deleted, so the hold would land fresh, with the full delta, on a badge
   * already showing the new number, and snap it backwards for about a second.
   *
   * `startAt` is measured from THIS commit rather than from when the ghost happened to render. In the normal
   * case those are the same frame and the number lands exactly on the hit; in the rare late-layout case
   * the number keeps its own honest schedule and the mist arrives after it. Losing the sync is the
   * acceptable half of that trade — printing a wrong number is not.
   */
  const holdFodderGains = useCallback((gains: readonly FodderGain[], delayed?: ReadonlySet<string>): void => {
    // The number goes up ON the hit: the last of the meal landing in the eater (R-FX-CONSUME-SHARDS-01).
    // A Dark Ruby eater's consume waits for its first gem (`DARK_RUBY_CONSUME_DELAY_MS`), so its release waits too.
    for (const g of gains) holdStat(g.uid, { attack: g.attack, health: g.health }, { origin: 'cue', startAt: fallLeadMs() + SHARD.hit + (delayed?.has(g.uid) ? DARK_RUBY_CONSUME_DELAY_MS : 0) });
  }, []);

  // The mid-shop consume's raise arrives on `run.board` in the same commit as the seq bump, so the hold goes
  // in from a LAYOUT effect keyed on that seq — before paint, and before the passive watcher below runs.
  // Its own prev-seq ref, because the watcher's is bookkeeping for the choreography, not for this.
  const prevFodderHoldSeq = useSwapRef(run.fodderEatenSeq, swapped);
  useLayoutEffect(() => {
    if (run.fodderEatenSeq === prevFodderHoldSeq.current) return;
    prevFodderHoldSeq.current = run.fodderEatenSeq;
    holdFodderGains(fodderGainHolds(run.fodderEaten ?? []));
  }, [run.fodderEatenSeq, run.fodderEaten, holdFodderGains]);

  const prevShopEatHoldSeq = useSwapRef(run.shopEatenSeq, swapped);
  useLayoutEffect(() => {
    if (run.shopEatenSeq === prevShopEatHoldSeq.current) return;
    prevShopEatHoldSeq.current = run.shopEatenSeq;
    holdFodderGains(fodderGainHolds(run.shopEaten ?? []), darkRubyEaters(run));
  }, [run.shopEatenSeq, run.shopEaten, holdFodderGains]);

  /**
   * The End-of-Turn beat loop's raise is `setEotAnimStats`, not `run.board`, so its hold cannot ride either
   * seq above. The beat stashes what it is about to raise and this drains it in the commit that raises it.
   *
   * Stash-then-drain rather than holding beside `setEotAnimStats` directly, because the two updates travel
   * different lanes: a hold reaches React through `useSyncExternalStore` (sync) and `eotAnimStats` through
   * `useState` (default). React is free to commit the sync one alone, and that commit is the one that prints
   * `old − gain`. A layout effect on `eotAnimStats` can only run in a commit that already carries the raise.
   */
  const pendingFodderHolds = useSwapRef<FodderGain[] | null>(null, swapped);
  useLayoutEffect(() => {
    const pending = pendingFodderHolds.current;
    if (pending === null) return;
    pendingFodderHolds.current = null;
    holdFodderGains(pending);
  }, [eotAnimStats, holdFodderGains]);

  // Tavern Fodder was auto-eaten mid-shop (fodderEatenSeq bumped) — play the eat choreography.
  // A LAYOUT effect, like the one below: the copies must be up in the frame the real cards go, or the slots blink empty.
  useLayoutEffect(() => {
    if (run.fodderEatenSeq === prevFodderSeq.current) return;
    prevFodderSeq.current = run.fodderEatenSeq;
    const events = run.fodderEaten ?? [];
    if (events.length === 0) return;
    playFodderEat(events, fallLeadMs()); // no cleanup: a second Consume must not cut the first one short (`liveEatsRef` ends them on leaving)
    // Keyed on the seq ONLY: `run.fodderEaten` gets a fresh array ref every action. The seq only changes when
    // Fodder is actually eaten, so the snapshot read of `run.fodderEaten` here is current.
  }, [run.fodderEatenSeq]);

  // A SHOP MINION was consumed (Set 2's Demons) — its own sequence, so it can't be confused with a Fodder eat.
  // Shares `playFodderEat`: the payload shapes match, and a Consume looks the same whatever was eaten.
  useLayoutEffect(() => {
    if (run.shopEatenSeq === prevShopEatSeq.current) return;
    prevShopEatSeq.current = run.shopEatenSeq;
    // A creation's `silent` meal draws nothing here — the `starform-create` cue (the starformFx watcher) is it.
    const events = (run.shopEaten ?? []).filter((e) => !e.silent).map((e) => ({ ...e, fodderId: e.cardId }));
    if (events.length === 0) return;
    // DARK RUBY (owner Ruby batch 2026-09-24): "Ruby played -> consume effect -> Ruby played" — its consume waits
    // for the first gem to land, then the second gem lands on the Consume's hit (`spaceLands` in the cue).
    // The copy is placed NOW (its slot is measured this commit) and only the Consume waits.
    const delay = darkRubyDelayOf(run) + fallLeadMs();
    playFodderEat(events, delay);
    // HYDRASKUS'S END OF TURN SET OFF MID-SHOP (Dusk's power, a Roomworks Shout): every bite lands at once and he breathes once with
    // them (R-FX-HYDRA-BREATH-01). The End of Turn's own feast plays on its beats and never reaches here.
    for (const feast of new Set(events.flatMap((e) => (e.feast ? [e.feast] : [])))) playDeepBreaths({ hydraskus: beatEndOf(feast), bites: [delay] });
  }, [run.shopEatenSeq]);

  // THE STARFORM PULL (owner-authored `starform-pull`, 2026-09-12): a warband minion CONSUMES the token (Corona
  // Devotee) or COLLAPSES it (Nova Herald) — the def plays FROM the token TO each body gaining, one play per
  // receiver, all fired together (the Collapse's three targets each get their own beam). Keyed on
  // `run.starformFxSeq`, the sim's per-action channel (see `RunState.starformFx`). The `consumeShop` kind (the
  // token EATING a Shop minion) is deliberately NOT played here: that meal is also on `shopEaten`, whose ghost
  // path above plays the Consume into the token — playing it here too would be two pulls for one bite.
  //
  // SOURCE RECT: the token is spliced from `run.shop` in the same commit that bumps the seq, so its card is
  // already gone when this passive effect runs. `shopRectsRef` (the drag layer's double-buffered measure
  // cache) still holds its pre-removal centre — `prev` after the layout snapshot swapped, `cur` while a slot is
  // held — so the pull launches from where the token sat, on a copy of the token (`goneToken`).
  const prevStarformFxSeq = useSwapRef(run.starformFxSeq ?? 0, swapped);
  // The token's own card, as last drawn: a pull plays its fall on a copy of it (R-FX-COMBAT-LOOKS-01).
  const tokenElRef = useRef<HTMLElement | null>(null);
  useEffect(() => { tokenElRef.current = document.querySelector<HTMLElement>('[data-zone="tavern"] .card.starform') ?? tokenElRef.current; }, [run.shop, run.starformFxSeq]);
  useEffect(() => {
    const seq = run.starformFxSeq ?? 0;
    if (seq === prevStarformFxSeq.current) return;
    prevStarformFxSeq.current = seq;
    const events = (run.starformFx ?? []).filter((e) => e.kind !== 'consumeShop' && e.kind !== 'created');
    // THE CREATE CUE (owner-authored `starform-create`, 2026-09-14): a Starform was FORMED — into an open slot or
    // over a meal alike — and the def plays ON the token's card (both layers anchor `target`). The token mounts in
    // this same commit, so its element can lag a frame — retry like the pull below rather than dropping it.
    const created = (run.starformFx ?? []).filter((e) => e.kind === 'created');
    if (created.length > 0) {
      let cRaf = 0, cTries = 0;
      const fireCreate = (): void => {
        const tEl = document.querySelector(`[data-zone="tavern"] .card.starform[data-uid="${created[0]!.toUids[0]}"]`);
        const tr = tEl?.getBoundingClientRect();
        if (!tr || tr.width === 0) { if (cTries++ < 40) cRaf = requestAnimationFrame(fireCreate); return; }
        const at = { x: tr.left + tr.width / 2, y: tr.top + tr.height / 2 };
        playDef('starform-create', { source: at, target: at, camera: { x: window.innerWidth / 2, y: window.innerHeight / 2 } }, { uids: { source: created[0]!.fromUid, target: created[0]!.toUids[0] } });
      };
      fireCreate();
      if (events.length === 0) return () => { if (cRaf) cancelAnimationFrame(cRaf); };
    }
    if (events.length === 0) return;
    let raf = 0;
    let tries = 0;
    const centre = (r: DOMRect): { x: number; y: number } => ({ x: r.left + r.width / 2, y: r.top + r.height / 2 });
    // The receiving body is a board card; a Shout played from hand lands it in this same commit, but the
    // warband row can lay out a frame or two later — retry briefly (the `playFodderEat` pattern) rather than
    // dropping the play.
    const fire = (): void => {
      const camera = { x: window.innerWidth / 2, y: window.innerHeight / 2 };
      let fired = 0, missing = 0;
      for (const ev of events) {
        const live = findEl(ev.fromUid)?.getBoundingClientRect();
        const snap = shopRectsRef.current.prev.get(ev.fromUid) ?? shopRectsRef.current.cur.get(ev.fromUid);
        const source = live && live.width > 0 ? centre(live) : snap ? { x: snap.cx, y: snap.cy } : null;
        if (!source) continue; // never measured (a consume before the tavern laid out) — nothing to launch from
        let copy: LookEnd | null = null;
        for (const toUid of ev.toUids) {
          const tEl = document.querySelector(`[data-zone="warband"] .row .card[data-uid="${toUid}"]`);
          const tr = tEl?.getBoundingClientRect();
          if (!tr || tr.width === 0) { missing += 1; continue; }
          copy ??= goneToken(live && live.width > 0 ? null : tokenElRef.current, snap);
          const el = copy?.still?.el;
          const stop = playDef('starform-pull', { source, target: centre(tr), camera }, { uids: { source: ev.fromUid, target: toUid }, ...(copy ? { giver: copy } : {}), onDone: () => el?.remove() });
          if (!stop) el?.remove();
          fired += 1;
        }
      }
      if (fired === 0 && missing > 0 && tries++ < 40) { raf = requestAnimationFrame(fire); return; }
      // ONE gulp per action, not per target — `sfx.consume` de-dupes on a short cooldown besides.
      if (fired > 0) sfx.consume();
    };
    fire();
    return () => { if (raf) cancelAnimationFrame(raf); };
    // Keyed on the seq ONLY (see the fodder watcher above): the array ref changes every action.
  }, [run.starformFxSeq]);

  // A SPELL CAST AGAIN (R-FX-MULTICAST-DROP-01, owner 2026-12-18): each extra resolution the sim recorded this action
  // (`RunState.recastFx`: the player's own multiplied play, Mirrorwing, Crash Course) brings a copy of the spell's art
  // down onto the spot it landed. SHOP PHASE ONLY, like the cast preview below. One rAF so the boxes are read after
  // this commit's layout, once.
  // A spell with no target lands again on each minion whose numbers it moved: the board's numbers as of the last
  // action, kept by the small effect after this one (declared after it, so this one reads them first).
  const prevRecastFxSeq = useSwapRef(run.recastFxSeq ?? 0, swapped);
  const recastStatsRef = useRef<ReadonlyMap<string, number>>(new Map());
  useEffect(() => {
    const seq = run.recastFxSeq ?? 0;
    if (seq === prevRecastFxSeq.current) return;
    prevRecastFxSeq.current = seq;
    if (run.phase !== 'recruit') return;
    const records = run.recastFx ?? [];
    const changed = new Set<string>();
    if (records.some((r) => !r.targetUid)) {
      for (const c of run.board) if (recastStatsRef.current.get(c.uid) !== c.attack * 65536 + c.health) changed.add(c.uid);
    }
    const raf = requestAnimationFrame(() => { playShopRecasts(records, changed); });
    return () => cancelAnimationFrame(raf);
    // Keyed on the seq ONLY (see the fodder watcher above): the array ref changes every action.
  }, [run.recastFxSeq]);
  useEffect(() => {
    recastStatsRef.current = new Map(run.board.map((c) => [c.uid, c.attack * 65536 + c.health]));
  }, [run.board]);
  // A Shop spell in hand that will cast more than once gets its copy cut ahead (off the frame), so its first drop never
  // waits on the picture. Most hands have none: then this reads a count or two and does nothing.
  useEffect(() => {
    if (run.phase !== 'recruit') return;
    for (const c of run.hand) {
      const def = CARD_INDEX[c.cardId];
      if (def?.spell && !def.ruby && !def.gift && ownCastCount(run, def, c) > 1) primeMulticastArt(def.id);
    }
    // Keyed on the hand: the multipliers that decide the count move with it (a play, a buy, a rune).
  }, [run.hand, run.phase]);

  // THE CAST PREVIEW (owner ask 2026-09-23): a spell a RUNE or a MINION cast this action floats its own card
  // preview above the caster for ~2 s (see `castPreview.ts`). Keyed on `run.castFxSeq`, the sim's per-action
  // channel (`RunState.castFx`, stamped by `castSpell` off the recruit cast-actor stack). SHOP PHASE ONLY: an
  // End-of-Turn cast commits after the phase flips and rides its beat instead — the `spellResolved` presenter
  // on the authoritative path, `EotStepFx.casts` on the legacy one (the `lassoFx` split). The caster's element
  // can lag the commit a frame (summoned-and-cast in one action), so `fireCastPreviewAt` retries briefly.
  const prevCastFxSeq = useSwapRef(run.castFxSeq ?? 0, swapped);
  useEffect(() => {
    const seq = run.castFxSeq ?? 0;
    if (seq === prevCastFxSeq.current) return;
    prevCastFxSeq.current = seq;
    if (run.phase !== 'recruit') return;
    // The spell's OWN cast effect (Growth's `growth-effect`), once per cast — every rune / minion cast in the
    // Shop (owner 2026-09-24: "by any means … any phase"). Independent of the preview gate. See `fx/spellCastFx.ts`.
    playRecordedCastFx(giftsOf(run.castFx ?? [], run.aleRecruitFx ?? [], new Set(run.hand.map((c) => c.uid))), 'recruit');
    const cancels = (run.castFx ?? []).filter((c) => c.phase === 'recruit').map((c) => fireCastPreviewAt(c.source, c.spellId));
    return () => { for (const cancel of cancels) cancel(); };
    // Keyed on the seq ONLY (see the fodder watcher above): the array ref changes every action.
  }, [run.castFxSeq]);
  // A phase flip drops whatever preview is still up: a shop cast must not linger over the combat board, nor a
  // combat cast over the next shop (positions are meaningless across the flip).
  useEffect(() => { clearCastPreviews(); }, [run.phase]);

  // THE BOUNCE (owner-authored `ruby-bounce` + the placeholder `spell-bounce`, 2026-09-15): a spell or Ruby was
  // RE-CAST onto a DIFFERENT body because of where the original cast landed — Star Crash's random friend, Crash
  // Course's two Celestials, Reflector's spread, a RUBY under Rune of Distillation (a Shop offer → your left-most),
  // Rune of Redirection, Rune of the Conduit. (A SPELL Distillation / Shared Reflection echoes is the RUNE's cast
  // since 2026-09-24: it travels from the rune's node, not as a hop — "the runes that repeat casts should use the
  // rune-cast visual".) The def's ribbon travels FROM the body the original cast landed on TO the
  // bounce recipient. Keyed on `run.bounceFxSeq`, the sim's per-action channel (see `RunState.bounceFx`); one
  // play per HOP, walked as the same cascade-of-stacks the Ruby sweep uses (`gap` between distinct pairs,
  // `beat` within a doubled one) so a multiplied hop is countable. Same-target recasts never reach this channel
  // (the sim drops them — cross-target only, owner ruling).
  //
  // ANCHORS: `anchorsForUnits` reads both rows, so a Shop-offer source (Distillation, Star Crash on the Starform
  // token) resolves like a board one. The recipient can land a frame late (a spell resolving in the same commit
  // that mounts a body) — retry briefly like the Starform pull above rather than dropping the play.
  const prevBounceFxSeq = useSwapRef(run.bounceFxSeq ?? 0, swapped);
  useEffect(() => {
    const seq = run.bounceFxSeq ?? 0;
    if (seq === prevBounceFxSeq.current) return;
    prevBounceFxSeq.current = seq;
    if (!canPlayDefs()) return;
    // Group identical hops into stacks, first-appearance order — the signal is one entry per cast.
    const hops: { kind: 'spell' | 'ruby'; from: string; to: string; count: number }[] = [];
    for (const ev of run.bounceFx ?? []) {
      const cur = hops.find((h) => h.kind === ev.kind && h.from === ev.fromUid && h.to === ev.toUid);
      if (cur) cur.count += 1;
      else hops.push({ kind: ev.kind, from: ev.fromUid, to: ev.toUid, count: 1 });
    }
    if (hops.length === 0) return;
    const timers: ReturnType<typeof setTimeout>[] = [];
    let raf = 0, tries = 0;
    const fireAll = (): void => {
      // Wait until every end is measurable (max ~40 frames), then walk the whole schedule at once so the
      // cascade's rhythm is not stretched by a straggling mount.
      const ready = hops.every((h) => anchorsForUnits(h.from, h.to) !== null);
      if (!ready && tries++ < 40) { raf = requestAnimationFrame(fireAll); return; }
      for (const land of scheduleLands(cascade(hops.map((h) => ({ uid: `${h.from}>${h.to}`, count: h.count }))), { gap: RUBY_GAP_MS, beat: RUBY_BEAT_MS })) {
        const hop = hops[land.group]!;
        const fire = (): void => {
          const anchors = anchorsForUnits(hop.from, hop.to);
          if (!anchors) return; // sold / moved mid-sweep — skip rather than launching from an empty slot
          // Two literal ids (not a lookup) so the direct-call scan sees both — see `directCalls.ts`.
          if (hop.kind === 'ruby') playDef('ruby-bounce', anchors, { uids: { source: hop.from, target: hop.to }, index: land.group });
          else playDef('spell-bounce', anchors, { uids: { source: hop.from, target: hop.to }, index: land.group });
        };
        if (land.at <= 0) fire();
        else timers.push(setTimeout(fire, land.at));
      }
    };
    fireAll();
    return () => { if (raf) cancelAnimationFrame(raf); for (const t of timers) clearTimeout(t); };
    // Keyed on the seq ONLY (see the Starform watcher above): the array ref changes every action.
  }, [run.bounceFxSeq]);

  /* ------------------------------------------------------------------- THE LASSO CASCADE (owner 2026-09-22)
     One rope per steal, in resolution order, `LASSO_STAGGER_MS` apart, each landing `LASSO_CONTACT_MS` after
     its own launch — and the card only leaves the Shop (and only appears in hand) when ITS beam lands. Keyed
     on `run.lassoFxSeq`, the sim's per-action channel.

     THREE ORIGINS, one def. A hand-cast Lasso leaves the next open hand slot; Rope Wrangler's casts
     leave Rope Wrangler's medallion; Whiplass-o leaves the Equipment slot; Rune of Lassoing leaves the rune
     badge. Each is resolved to a screen point ONCE, at the start of its own beat — never per frame.

     ESCAPE HATCHES, because a stuck hold means an invisible card, live in `useLassoCascade` (declared up beside
     the holds it renders): a second lasso mid-cascade resolves the first IN THE SEED — `gambleHold`'s rule,
     moved out of an effect cleanup after the cleanup ate the very batch the render had just seeded — the phase
     watcher does the same when the shop leaves, and an unmount drops every pending timer.

     What lives HERE is only what has to touch the DOM: where each beam comes from and what plays when it
     lands. Both are handed to the cascade through `lassoHandlersRef`. */
  /** Throw ONE lasso: origin → the stolen offer's card. Every caller (the action cascade below, both
   *  End-of-Turn paths) goes through here, so the three sources can never drift apart. Each end is measured ONCE, here, at the start of this beat. */
  const fireLassoBeam = useCallback((ev: NonNullable<RunState['lassoFx']>[number], index: number): void => {
    if (!canPlayDefs()) return;
    const centre = (el: Element | null | undefined): { x: number; y: number } | null => {
      const r = el?.getBoundingClientRect();
      return r && r.width > 0 ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null;
    };
    let from: { x: number; y: number } | null = null;
    let fromUid: string | null = null;
    if (ev.origin.startsWith('board:')) {
      // ROPE WRANGLER (and any other minion that casts Lasso): out of its own medallion.
      fromUid = ev.origin.slice('board:'.length);
      const card = document.querySelector(`[data-zone="warband"] .row .card[data-uid="${fromUid}"]`);
      from = centre(card?.querySelector('.cgem')) ?? centre(card);
    } else if (ev.origin === 'hero') {
      // TRADESMAN × ANCIENT OF GENESIS ("Every 2 Refreshes, cast Lasso"): out of the hero-power button.
      from = centre(document.querySelector('.statusbar .heropanel:not(.heropanel2):not(.equipslot) .heropowerbtn'))
        ?? centre(document.querySelector('.statusbar .heropowerbtn'));
    } else if (ev.origin === 'equipment') {
      // WHIPLASS-O: out of the Equipment slot beside the hero power (owner 2026-09-12: "equipment can always
      // be a starting point of an effect"). Whiplass-o has no `useFxId`, so this is the slot's only cue.
      from = centre(document.querySelector('.equipslot .heropowerbtn'));
    } else if (ev.origin.startsWith('rune:')) {
      // ANY OTHER RUNE that casts Lasso (Recurrence, a repeat rune): out of THAT rune's badge (owner 2026-09-24).
      from = centre(runeNodeEl(ev.origin.slice('rune:'.length)))
        ?? centre(document.querySelector('.questbadges .runebadge'));
    } else if (ev.origin === 'rune') {
      // RUNE OF LASSOING: out of the rune's own badge in the HUD tray — the rune is the actor, as the
      // arrival implosion already treats it (`useRuneArrivalFx`). SCOPED to `.questbadges`, and named by
      // `data-source-id`, the way the quest-tendril lookups below already do it: the opponent frame renders
      // its own `.runebadge` nodes EARLIER in the document, so a bare `.runebadge` threw the rope out of the
      // opponent's tray whenever the previewed seat held a rune (fixed 2026-09-22).
      from = centre(runeNodeEl('rune_lassoing'))
        ?? centre(document.querySelector('.questbadges .runebadge'))
        ?? centre(document.querySelector('.questbadges'));
    } else {
      // THE SPELL: out of the next open hand slot, where the stolen card arrives, wherever the card was let go (owner 2026-12-29).
      from = nextHandSlot(runRef.current.hand, ev.handUid);
    }
    const snap = shopRectsRef.current.cur.get(ev.offer.uid) ?? shopRectsRef.current.prev.get(ev.offer.uid);
    const to = centre(document.querySelector(`[data-zone="tavern"] .card[data-uid="${ev.offer.uid}"]`))
      ?? (snap ? { x: snap.cx, y: snap.cy } : null);
    if (!from || !to) return;
    playDef('lasso', { source: from, target: to }, { uids: { source: fromUid, target: ev.offer.uid }, index });
  }, []);
  /** The arcane materialise on a lassoed card, fired when the rope delivers it rather than when the reducer
   *  pushed it — the universal hand-diff watcher never sees it, because the card was held out of the row. */
  const coalesceHandUid = useCallback((handUid: string): void => {
    if (!handUid) return;
    // Two frames: after the render that reveals the card, and after the layout effect that measures it.
    requestAnimationFrame(() => requestAnimationFrame(() => {
      const el = document.querySelector<HTMLElement>(`[data-zone="hand"] .card[data-uid="${handUid}"]`);
      if (el) formCard(el);
    }));
  }, []);
  /* The cascade's three hooks into the screen, handed over by plain assignment DURING render — the component
     body runs top to bottom before any effect, so what `useLassoCascade` reads is always this render's. */
  lassoHandlersRef.current = {
    onLaunch: fireLassoBeam,
    onContact: (ev) => coalesceHandUid(ev.handUid),
  };

  // RELEASE the held consumed slots (see `heldConsume` above) once the meal's mist has left the slot for the eater
  // (`SHARD.slotFree`, after a Dark Ruby's wait for its first gem). Dropping them here changes
  // `flipKey`, which fires the committed-move FLIP branch and glides the survivors closed from where they were
  // holding. Keyed on the array ref: seeding it re-arms the timer, clearing it (to `[]`) re-runs to a no-op.
  useEffect(() => {
    if (!heldConsume.length) return;
    const timer = window.setTimeout(() => setHeldConsume([]), SHARD.slotFree + darkRubyDelayOf(run));
    return () => window.clearTimeout(timer);
  }, [heldConsume]);

  // --- Live warband drag: a dragged board minion is *lifted out* of the row entirely
  // (the floating copy IS the card) for the whole drag; the rest hold their places until it is sold
  // (R-SELL-HOLD-01), and an empty drop-slot opens at the live insertion point while over the warband.
  // Dropping lands the card straight into that slot — no post-drop "swap". A played
  // hand card opens the same slot. ---
  // Everything the drag draws as the pointer moves — the drop-gap indices, the magnetize/cast highlights, the
  // lift state — is derived by the pure `deriveDragDecision` (see dragDecision.ts for the full rationale of
  // each rule: centre-tracking, the play floor, magnetize suppression, the collapse lift). The SAME function
  // backs `flushMove`'s re-render gate, so the state we render here and the decision that decides whether to
  // re-render can never disagree. The dragged card's own transform/aim/trail bypass this (ref-driven, frame-exact).
  // (Since 2026-09-17 the decision is derived ONCE, in the drag session's move flush, and published to
  // `dragStore`; the rows, the drag overlay and `RowFlip` read it from there. Nothing here recomputes it.)
    // CELESTIAL alignment, one read per render, shared by every board card below. Gated on a Celestial being
  // present so an ordinary board computes nothing. The arc itself is a CHILD of each card (see Card.tsx), so
  // this only decides the COLOUR — position is the card's own business, which is what fixed "they hate being
  // moved" (owner 2026-08-06). Recruit-phase only: alignment locks at combat start, and until the locked
  // read is wired the arcs stand down in combat rather than showing a value deaths would falsify.
  const boardAligns = useMemo(
    () => (boardHasCelestial(displayBoard) ? alignmentsOf(displayBoard) : undefined),
    [displayBoard],
  );
  // HOLD the consumed slot open (Part 2 of the consume-slide). The sim splices the eaten offer from `run.shop`
  // in the same commit that bumps `shopEatenSeq`, so a naive `displayShop` loses the slot immediately and FLIP
  // reflows the survivors AT ONCE. Instead, on the commit that raises the seq we derive the eaten uids + their
  // pre-removal slot index (read from `shopRectsRef.cur`, still the pre-removal layout at this point in render)
  // and re-inject an invisible placeholder at that index — so `flipKey` is byte-identical to the pre-consume
  // frame and nothing reflows. A timer (below) clears `heldConsume` once the ghost has been pulled into the
  // eater (`SHARD.slotFree`), and only THEN does the slot drop and the survivors glide closed. Derive-
  // during-render (not an effect) is required: a passive effect would run AFTER the FLIP layout effect had
  // already animated the reflow.
  if (!swapped && run.shopEatenSeq !== heldConsumeSeq) { // a swap is not a consume (the reset above took the new seq)
    setHeldConsumeSeq(run.shopEatenSeq);
    const order = [...shopRectsRef.current.cur.keys()];
    // A Starform creation's meal is `silent` (2026-09-14): the token already sits in the victim's slot, so holding
    // the slot open would put SIX cards in a five-slot row and shove the survivors around — exactly the shift the
    // owner saw. No hold: the row is byte-identical before and after.
    // SHOP MADNESS: the offer that took each eaten slot in this same commit (paired by the row diff the sim's beats use).
    const tookSlot = new Map<string, string>();
    for (const a of shopArrivals(order, run.shop)) if (a.replaces) tookSlot.set(a.replaces, run.shop[a.index]!.uid);
    const fresh = (run.shopEaten ?? [])
      .filter((e) => !e.silent)
      .map((e) => ({ uid: e.uid, index: order.indexOf(e.uid), ...(tookSlot.has(e.uid) ? { hides: tookSlot.get(e.uid)! } : {}) }))
      .filter((h) => h.index >= 0);
    if (fresh.length) setHeldConsume((prev) => {
      const seen = new Set(prev.map((h) => h.uid));
      return [...prev, ...fresh.filter((h) => !seen.has(h.uid))];
    });
  }
  // An eaten offer whose Shop Madness refill has not landed yet keeps its slot (a held placeholder, `heldUids`), so the
  // row does not close the gap and reopen it a moment later (R-SHOPMADNESS-REALTIME-01).
  let displayShop = eotConsumedUids.size ? shopWithHolds.filter((o) => !eotConsumedUids.has(o.uid) || eotHeld.has(o.uid)) : shopWithHolds;
  // An offer a Start-of-Turn beat creates (Rune of First Light's Starform) arrives on its beat (R-SOT-BEAT-01).
  if (sotHolds.shop?.size) { const off = sotHolds.shop; displayShop = displayShop.filter((o) => !off.has(o.uid)); }
  if (heldConsume.length) {
    const arr = [...displayShop];
    for (const h of [...heldConsume].sort((a, b) => a.index - b.index)) {
      if (arr.some((o) => o.uid === h.uid)) continue;
      const placeholder = { uid: h.uid } as (typeof run.shop)[number];
      const took = h.hides ? arr.findIndex((o) => o.uid === h.hides) : -1;
      if (took >= 0) arr[took] = placeholder; // the refill waits under the held slot until the ghost has gone
      else arr.splice(Math.min(h.index, arr.length), 0, placeholder);
    }
    displayShop = arr;
  }
  // SANDBOX ONLY: the pinned opponent board (if any) for the CURRENT wave, and the click handler that opens
  // the unit editor on one of its slots. Mirrors `sbEditing`'s uid+rect pattern, but keyed by index — a
  // `BoardSnapshot`'s minions are a plain array with no uid of their own.
  // A LOBBY sandbox (2026-09-09) fights the paired seat unless the rig authored this wave (`sandboxFoeWave`),
  // so with no authored pin the row shows the seat's board — what the fight will actually serve — instead of
  // the turn boundary's unused pool pick. Editing it writes an authored pin (below), which then takes over.
  // Only computed while the row is showing: resolving the seat prepares a driver board, which is not free.
  const sbEnemySnap: BoardSnapshot | null = sbTavernShowsEnemy && run.sandbox ? foeSnapshotOf(run) : null;
  const applyFoe = (next: BoardSnapshot): void => {
    // Never persist a zero-minion pin: an empty served board ends combat before it starts, which reads as a
    // broken rig rather than an authored one. `removeEnemy` already refuses at one minion, so this is
    // belt-and-braces against any future caller of `applyFoe` that isn't as careful.
    if (next.minions.length === 0) return;
    const liveRun = useGame.getState().run;
    // `sandboxFoeWave` is what makes a lobby fight serve this pin instead of the paired seat.
    useGame.setState({ run: { ...liveRun, servedBoards: { ...(liveRun.servedBoards ?? {}), [liveRun.wave]: next }, sandboxFoeWave: liveRun.wave } });
  };
  const onSbEnemyPointerDown = useCallback((e: React.PointerEvent): void => {
    // Read live: this handler is a stable `useCallback` (the memoized tavern row takes it as a prop), so
    // `sbEditMode`/`run` must come from the store — the same pattern as `onCardPointerDown`'s live read a
    // few thousand lines up.
    const { sbEditMode: liveEditMode, run: liveRun } = useGame.getState();
    if (!liveEditMode || !liveRun.sandbox) return;
    const el = (e.currentTarget as HTMLElement).closest('[data-uid]');
    const foeUid = el?.getAttribute('data-uid') ?? '';
    const index = Number(foeUid.replace('sbfoe-', ''));
    if (!Number.isInteger(index) || index < 0) return;
    e.preventDefault();
    e.stopPropagation();
    setSbEditingFoe({ index, rect: stageDomRect((el as HTMLElement).getBoundingClientRect()) });
  }, []);
  // The spell stays rendered (dimmed) while being bought — like a minion offer — so the row keeps its width and
  // the offers slide to fill its slot. So it's always "shown" for FLIP-key purposes until the buy commits.
  const spellShown = shopSpell?.uid ?? '';
  // The per-row slides (`boardSlide` / `shopSlide` / `handSlide`) are computed INSIDE each memoized row from its
  // `dragStore` slice (perf 2026-09-17); the FLIP that glides them, the shop-rect snapshot and the death cues
  // run in `RowFlip` below the rows. The rows only need each zone's uid ORDER for the dragged card's home slot.
  const boardOrder = useMemo(() => run.board.map((m) => m.uid), [run.board]);
  const shopOrder = useMemo(() => shopWithHolds.map((o) => o.uid), [shopWithHolds]);
  const handOrder = useMemo(() => run.hand.map((c) => c.uid), [run.hand]);
  // Row composition + order — the non-pointer half of the FLIP key (`RowFlip` folds the live gap indices in).
  const rowsKey = displayShop.map((o) => o.uid).join(',') + '|' + spellShown + '|' + displayBoard.map((m) => m.uid).join(',');
  const flipRefs = useRef<FlipRefs>({ commitRectsRef, handPlaySnapRef, handFlipRef, handFlipSelRef, placePendingRef, shiftHoldRef, shopRectsRef, lastCentreRef, departedCentreRef, prevShopFxSeq, preFiredEchoRef }).current;

  // Hand reorder glide: a drag-reorder (applyDrop) captured the fan's pre-move layout into handReorderFlipRef;
  // when the new hand order commits here, Flip.from animates each card from its old slot to its new one. GSAP
  // Flip (not the warband/shop manual x-tween) so the cards keep their translateY tuck through the glide. Only
  // fires when a reorder actually captured a state — a buy/play that also changes the order is left to its own
  // pop-in.
  // The RENDERED row, not `run.hand`: a card lifted out for the Choose One preview changes what the row
  // shows, and the hand should close the gap behind it rather than jump when it comes back.
  const handOrderKey = handRow.map((c) => c.uid).join(',');
  useLayoutEffect(() => {
    // Kill the hand cards' CSS `transition: transform` first (like the warband/shop commit does): on drop the
    // dragged card's slide resets to 0 and the neighbours' slides clear, and if the base transition is live it
    // animates those resets AT THE SAME TIME as this Flip — the two fight and that's the drop judder. Flip owns
    // the settle; restore the transition on complete.
    const glide = (st: StageFlipState): void => {
      const targets = gsap.utils.toArray<HTMLElement>('.row.hand > .card');
      gsap.set(targets, { transition: 'none' });
      // Simple on both sides (2026-09-04), via stageFlip so a scaled stage slides the right distance.
      fromSimpleState(st, {
        duration: getFlipConfig().commitMs / 1000,
        ease: 'power2.out',
        onComplete: () => gsap.set(targets, { clearProps: 'transition' }),
      });
    };
    /* A drag-REORDER is Flip's: it captures at drop time, while `body.dragging` neutralises the `:hover`
       rule, so its measurement can't be polluted (styles.css). Everything else goes through the CSS
       `--hand-glide` channel below — never Flip — because a capture taken outside a drag WOULD see that
       hover `scale(1.06)`, and Flip morphs width/height from what it measures (see the 2026-07-28 devlog). */
    const st = handReorderFlipRef.current;
    if (!st) return;
    handReorderFlipRef.current = null;
    reorderGlidedRef.current = true; // this commit's hand motion is the Flip's — the `--hand-glide` effect below stands down
    glide(st);
  }, [handOrderKey]);

  /* ---- MAKE ROOM / CLOSE THE GAP when the hand's card count changes (owner ask 2026-07-27) -------------
     A buy, a play, a cast — anything that adds or removes a hand card — re-centres the fan, and every other
     card would blink to its new slot. Seed each survivor with the delta back to where it just sat, then
     release it to 0 so the row's own `transition: transform` carries it home.

     Measured with **`offsetLeft`, not a rect**: offsetLeft is the pure LAYOUT position and is immune to any
     transform — the hover zoom, the drag's make-room slide, an in-flight glide. That is the whole reason
     this replaced the Flip version, which measured rects and baked the hover scale into layout width. (The
     warband's commit FLIP documents the same offsetLeft-vs-rect reasoning.)

     Skipped mid-drag: the drag owns the row's motion through `handSlidePx`, and the pre-emptive slide has
     already opened the gap. On the drop commit the drag is over, and because offsetLeft ignored the slide
     transforms the delta we seed is exactly where the card visually sits — so it continues rather than
     snapping back. Entering cards have no previous position and are skipped; `playBuySlide` owns those. */
  useLayoutEffect(() => perfMonitor.measure('layout:handglide:seed', () => {
    // A drag-REORDER is the Flip effect's job (it already glided these cards from their captured spots). Both
    // effects key off `handOrderKey`; the Flip effect runs first and sets this flag so we don't ALSO seed a
    // full-slot make-room glide here — which would replay the slide a second time after release. Reset it
    // unconditionally so a later count-change (buy/play) still glides normally.
    const glidedByFlip = reorderGlidedRef.current;
    reorderGlidedRef.current = false;
    const hold = gildHoldMsRef.current;
    gildHoldMsRef.current = 0;
    // A dissipated Whisper leaving the row glides the hand shut even when combat has already begun (owner 2026-10-14).
    const whisperGlide = whisperGlideRef.current;
    whisperGlideRef.current = false;
    if ((inCombat && !whisperGlide) || dragStore.get().drag?.active || glidedByFlip) return;
    const prev = handLeftsRef.current;
    const els = [...document.querySelectorAll<HTMLElement>('.row.hand > .card[data-uid]')];
    // READ every position first, THEN write (perf 2026-10-11). Interleaving the two forced a fresh style + layout
    // for each card (the previous card's seed had dirtied the tree): ~16 forced restyles inside one play.
    const moved: Array<[HTMLElement, number]> = [];
    for (const el of els) {
      const old = prev.get(el.dataset.uid ?? '');
      if (old === undefined) continue;                 // just arrived — not ours to move
      const d = old - el.offsetLeft;
      if (Math.abs(d) < 0.5) continue;                 // didn't move
      moved.push([el, d]);
    }
    if (moved.length === 0) return;
    for (const [el, d] of moved) {
      el.style.setProperty('transition', 'none');      // seed instantly, or the seed itself animates
      el.style.setProperty('--hand-glide', `${d}px`);
    }
    void document.body.offsetWidth;                    // commit the seed before releasing it
    const release = (): void => {
      for (const [el] of moved) {
        el.style.removeProperty('transition');         // hand the motion back to the CSS transition
        el.style.setProperty('--hand-glide', '0px');
      }
    };
    // A triple's copies are still standing in the hand (R-FX-TRIPLE-BRAID-01): it closes once they have left.
    if (hold > 0) window.setTimeout(release, hold); else release();
    // Deliberately NO cleanup timer: the var settles at `0px`, which is what the default already resolves
    // to, so leaving it inline is inert. A timer here would be one more hold to leak (see the 2026-07-27
    // stuck-cue audit).
  }), [handOrderKey, inCombat]);

  /* Every hand card's layout x, refreshed for the glide above. Declared AFTER it so that within one commit
     the glide reads the PREVIOUS frame's positions and this then overwrites them. One forced layout over at
     most `CONFIG.handMax` cards — the same shape as the warband's `commitRectsRef`.

     GATED (perf 2026-09-16): this used to run on EVERY commit — a forced layout after the FLIP effect's
     style writes, on every drag-decision render, every overlay toggle, every combat beat — measured at
     39.8 ms in the owner's worst frame. The read only has to happen when a hand card's layout x can have
     moved: the row's order / count (`handOrderKey`), the grant previews appended after the real cards (the
     row is centred, so they shift everything), compact mode (card width), and the combat flip. Anything else
     (a drag, a hover, an overlay) moves cards by TRANSFORM only, which `offsetLeft` ignores. A viewport
     resize moves everything without a commit, so the same read is repeated on `resize`. The glide effect
     above keys on a subset of this, so within one commit it still reads the previous positions first. */
  const handLayoutKey = `${handOrderKey}|${handPreviews.length}|${compactCards ? '1' : '0'}`;
  useLayoutEffect(handMoved, [handLayoutKey]); // a card on its way heads for its new place (R-FX-REINFORCING-ALE-01)
  useLayoutEffect(() => {
    if (inCombat && !whisperFade) { handLeftsRef.current.clear(); return; }
    const refresh = (): void => {
      perfMonitor.measure('layout:handglide', () => {
        const next = new Map<string, number>();
        for (const el of document.querySelectorAll<HTMLElement>('.row.hand > .card[data-uid]')) {
          next.set(el.dataset.uid ?? '', el.offsetLeft);
        }
        handLeftsRef.current = next;
      });
    };
    refresh();
    window.addEventListener('resize', refresh);
    return () => window.removeEventListener('resize', refresh);
  }, [handLayoutKey, inCombat]);

  // Pop a one-shot spark burst at a screen point (when a spell resolves).
  const fireSpark = (x: number, y: number): void => {
    sparkKeyRef.current += 1;
    const key = sparkKeyRef.current;
    setSpark({ x, y, key });
    window.setTimeout(() => setSpark((s) => (s?.key === key ? null : s)), 600);
  };

  // Root-level press feedback (cosmetic; never blocks the real handlers). Two cases:
  //  • pressing any shop / hand / board card → a soft "card touch", fired here (not in the card's own
  //    handler) so it plays AT ANY TIME — even when the timer's up, the hero is armed, or end-of-turn is
  //    animating, all of which detach the card's drag handler.
  //  • a primary click on the *empty table* (no card/control) → the click "thock" + a tiny dust puff.
  const onBoardPointerDown = (e: React.PointerEvent<HTMLDivElement>): void => {
    if (e.button !== 0) return;
    if (viewing) return;   // replay viewer — no card touch cue, no drag, no click thock (see `viewing`)
    const t = e.target as HTMLElement;
    if (t.closest('[data-zone] .card')) { presentAction({ kind: 'touch' }); return; }
    if (heroArmed || equipArmed || dragStore.get().drag) return;
    if (t.closest('button, a, input, [role="dialog"], .bar, .shopbar')) return;
    sfx.clickThock();
    // Small dust at the cursor (sibling of the card-landing dust) — the authored `click-puff` def. Feed the
    // click point to source/target AND cursor so the def emits at the click whichever anchor it declares
    // (it uses `cursor`, which resolves to ORIGIN if not supplied — the "puff fires in the corner" bug).
    const p = { x: e.clientX, y: e.clientY };
    playDef('click-puff', { source: p, target: p, cursor: p });
  };

  /**
   * CHOREOGRAPHER PR 4 — End of Turn driven by the AUTHORITATIVE event batch (blueprint §21 PR 4).
   *
   * The difference from the legacy path below is not cosmetic. Legacy *projects* what the reducer is about to
   * do (`projectEndOfTurnSteps`), animates that projection on two hardcoded constants, and only then
   * dispatches `faceOmen` — two models of one turn, which is why Beat Lab timing could never reach the screen.
   *
   * Here: resolve once → compile the emitted batch → play it → commit the state that was already resolved.
   * The board keeps rendering `before`; each value appears when its delivery marker fires, never sooner.
   *
   * Returns false if it cannot run (nothing emitted), so the caller falls back to legacy rather than
   * softlocking End Turn — the blueprint's hard failure rule (§5.6).
   *
   * REPLAY (owner report 2026-10-02: a replay showed "no animation or beats at all" at End of Turn): `recorded`
   * plays a RECORDED batch (`CombatFrame.eot`) through this same path instead of preparing one. Nothing is
   * resolved and nothing commits: completion calls `recorded.onDone`, and the replay player renders the fight.
   */
  const playEndOfTurnAuthoritative = (recorded?: RecordedEot): boolean => {
    const prepared = recorded ? null : preparePresentationAction({ type: 'faceOmen' });
    if (!recorded && !prepared) return false; // could not prepare at all — let the caller fall back rather than stall
    const eotBatch = recorded ? recorded.batch : prepared!.batch;
    const finishEot = recorded ? recorded.onDone : (): void => playEotQuestEvolves(prepared!.after, commitPresentationAction);
    if (!eotBatch) {
      // Nothing emitted: an early turn with no End-of-Turn content. There is nothing to animate, so commit
      // straight through. The legacy path would reach the same place, having also found no beats to play.
      finishEot();
      return true;
    }
    // CHOREOGRAPHER PR 10: compile with the COMMITTED config, so a beat tuned in the tool and committed to
    // `beat-defaults.json` actually paces the live game. Without this the compiler used its defaults and
    // authored timings were written to a file nothing read — the last piece of "my edits do nothing".
    // PR 19: when the Beat Lab's LIVE toggle is on, the UNCOMMITTED session draft layers on top — tune a
    // beat, close the Lab, end a real turn, judge. DEV only, explicit opt-in, banner shown while active
    // (blueprint §15: "live gameplay must not silently use unsaved draft values").
    const liveDraft = import.meta.env.DEV && useGame.getState().beatDraftLive ? useGame.getState().beatDraft : null;
    const converted = liveDraft
      ? draftToEngine(liveDraft.timings as BeatTimingOverrides, liveDraft.policies as BeatPolicyOverrides)
      : null;
    const timeline = compileTimeline(normalizePresentationBatch(eotBatch), {
      config: shippedBeatConfig(),
      ...(converted ? { draft: converted.draft, modeDraft: converted.modeDraft } : {}),
    });
    if (import.meta.env.DEV && timeline.diagnostics.length) {
      // Surfaced, not swallowed: a diagnostic here is a real coverage gap, and the whole point of this pivot
      // is that such gaps stop being invisible.
      console.info('[choreographer] End-of-Turn diagnostics', timeline.diagnostics);
    }
    if (import.meta.env.DEV) {
      console.info(`[choreographer] authoritative End of Turn — ${timeline.beats.length} beats, ${timeline.consequenceDeliveries.length} deliveries, ${Math.round(timeline.durationMs)}ms`);
    }
    // Nothing emitted (an early turn with no End-of-Turn content) — commit straight through rather than
    // holding a lock for an empty animation.
    if (timeline.beats.length === 0) { finishEot(); return true; }

    // SHOP MADNESS (R-SHOPMADNESS-REALTIME-01): every refill this End of Turn makes, known up front, so an eaten slot
    // whose replacement is coming stays held open between the eat and the refill's own delivery.
    const allRefills: ProjectedShopRefill[] = [];
    for (const e of eotBatch.events) {
      if (e.type === 'shopChanged' && e.change === 'refilled' && e.target.uid) {
        allRefills.push({ uid: e.target.uid, cardId: e.target.cardId ?? '', index: e.index ?? Number.MAX_SAFE_INTEGER, ...(e.replaces ? { replaces: e.replaces } : {}) });
      }
    }
    let refillKey = '';
    let refreshShown: string | null = null; // the End-of-Turn refresh on screen (R-SHOP-EOT-REFRESH-01)
    let rowBase = new Map<string, { attack: number; health: number }>(); // ...and what its offers show above the run's own numbers
    let frozenShown: boolean | null = null;
    if (allRefills.length) setEotRefillPending(pendingRefillSlots(allRefills, [])); // held from the first frame
    // Absolute stat floor the projection's deltas are applied to — the board as it looks right now.
    const baseStats: Record<string, { attack: number; health: number }> = {};
    for (const c of [...run.board, ...run.hand]) baseStats[c.uid] = { attack: c.attack, health: c.health };

    /* THE LASSO, AT END OF TURN (owner ask 2026-09-22). Rope Wrangler's casts and Rune of Lassoing steal from
       the Shop, and the batch emits one `cardGranted` per steal — the records come off the already-resolved
       `after` state (this path resolves once, then plays), keyed by the hand uid the grant hands us.

       THE PACING IS A FLOOR, NOT A STAGGER, and that is deliberate. Measured live on 2026-09-22, a gilded Rope
       Wrangler's five grants all deliver inside the same millisecond, so firing on the delivery alone put five
       ropes on screen at once — the opposite of the owner's ask. Each beam therefore launches no earlier than
       300 ms after the previous one; a beat sequence that IS spread out further than that pays nothing extra.
       Self-correcting either way, rather than an index-times-300 that would double-space real beats.

       The card is held on BOTH sides until its own beam lands: the offer stays in the Shop row (the row is
       still showing `before`, so nothing has to hold it open) and leaves at contact, and the hand PREVIEW is
       filtered out of the projection's grant list until then. Without that the preview appeared as the rope
       left. The completion pad below waits out whatever cascade is still in the air. */
    const lassoSteals = (recorded ? recorded.lassoFx : prepared!.after.lassoFx) ?? [];
    const lassoByHandUid = new Map(lassoSteals.map((e) => [e.handUid, e]));
    const lassoPendingHandUids = new Set(lassoSteals.map((e) => e.handUid).filter(Boolean));
    let lassoNextLaunchAt = 0; // a `performance.now()` floor for the next rope
    let lassoGrantedCards: { zone: string; uid: string; cardId: string }[] = [];
    const applyEotGrants = (): void => {
      setEotGrants(lassoGrantedCards.filter((g) => g.zone === 'hand' && !lassoPendingHandUids.has(g.uid)).map((g) => g.cardId));
    };

    if (heroArmed) armHero(); // a stray armed Hero Power must not fire mid-animation
    if (equipArmed) armEquipment(); // …and a stray armed Equipment likewise
    eotPadFiredRef.current = false;
    endTurnPendingRef.current = true;
    setEndTurnAnimating(true); // interaction lock (§12.5): shop, board, hero power and End Turn all disabled
    setEotShopStats(null);
    setEotSpells(null);
    setEotResources(null); // read only while `eotAnimating`, so the commit (same tick) never double-counts
    setEotAmplified(new Set()); // Rune of Amplification's slot state, also read only while the lock holds

    /**
     * CHOREOGRAPHER PR 5 — the FX surface the presenters draw through. Every entry is an EXISTING helper;
     * what changes is who decides to call it. Legacy decided by scanning card definitions for factory ids
     * (which is how a second card raising spell power played no cue at all — owner report 2026-07-28);
     * here the emitted consequence says what happened, so any card producing it animates, including ones
     * not written yet.
     */
    const centreOf = (uid: string): { x: number; y: number } | null => {
      const el = document.querySelector<HTMLElement>(`[data-uid="${uid}"]`);
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    };
    /** The card's RESTING centre (transform-immune) — for the buff ribbons, which must aim at the slot a card
     *  settles into rather than wherever a pulse or a FLIP has it drawn this frame (see `restingCenterOf`). */
    const restingOf = (uid: string): { x: number; y: number } | null => {
      const el = document.querySelector<HTMLElement>(`[data-uid="${uid}"]`);
      return el ? restingCenterOf(el) : null;
    };
    // R-REPEAT-05: the particle quantity of the consequence being presented (`repeatTickFxIntensity`), set per delivery.
    let tickFxIntensity = 1;
    // Is the consequence being presented part of an Imp buff's beat? Set per delivery.
    let impBeat = false;
    // The buff the current beat gives the Shop's minions, and when its mist left (R-SHOP-STIR-01).
    const stirByBeat = new Map<string, { rec: StirRecord; at: number; hits: ReadonlyMap<string, number> } | null>();
    let stirNow: { rec: StirRecord; at: number; hits: ReadonlyMap<string, number> } | null = null;
    let clangHeld = false; // Lieutenant Thane's swing (R-THANE-CLANG-01), Warhorn Captain's horn, Grim's mask or Flashover's fuse placed a hold in this tick
    /** Grim's Echo gives this minion its share: its number waits for the shard (R-GRIM-SKULL-01). False: he is nowhere on screen. */
    const grimGain = (from: string, at: { x: number; y: number } | null, uid: string, attack: number, health: number): boolean => {
      const ms = askSkull(from, at, uid);
      if (ms === null) return false;
      holdStat(uid, { attack: Math.max(0, attack), health: Math.max(0, health) }, { origin: 'cue', startAt: ms });
      clangHeld = true;
      return true;
    };
    const impBeats = new Set(timeline.consequenceDeliveries.filter((d) => { const p = d.consequence.payload as ConsequenceEvent; return p.type === 'auraChanged' && p.aura === 'impAura'; }).map((d) => d.beatId));
    const impRunes = new Map(timeline.consequenceDeliveries.flatMap((d) => { const p = d.consequence.payload as ConsequenceEvent; return p.type === 'auraChanged' && p.aura === 'impAura' && p.rune ? [[d.beatId, p.rune] as const] : []; }));
    // …or of an Undead Aura rise's (R-UNDEAD-SOUL-EDGE-01)?
    // …or one of Hydraskus's bites, and who eats on it (R-FX-HYDRA-BREATH-01)? Their gain is the meal's: Consume's Shard Stream delivers it.
    let feastNow: ReadonlySet<string> | null = null;
    const feastBeats = feastEaters(timeline);
    let soulBeat = false, eotStudy: { by?: string } | null = null;
    const eotAles = castsInTurn(timeline); // what each Reinforcing Ale of this turn gives (R-FX-REINFORCING-ALE-01)
    /** The cards this cast gives, told to the hand as it plays, and the board waits until they are there. */
    const eotAleGift = (cardId: string, source: { kind: string; uid?: string; id?: string }): { cards: readonly string[] } | undefined => {
      const mine = cardId === ALE_ID ? eotAles.findIndex((c) => c.by === (source.kind === 'rune' ? source.id : source.uid)) : -1;
      if (mine < 0) return undefined;
      const cards = eotAles.splice(mine, 1)[0]!.keys;
      if (cards.length > 0 && canFist()) { oweCards(cards); pickLandsAt = Math.max(pickLandsAt, performance.now() + (source.kind === 'rune' ? 400 : 0) + 170 + landsAt(cards.length)); }
      return { cards };
    };
    let pickLandsAt = 0; // when the last card Picky Dragon picked is in the hand (R-PICKY-SAME-AGAIN-01)
    let eotLantern: { key: string; el: Element | null; until: number } | null = null; // …and Lantern of Souls' (R-FX-LANTERN-SOULS-01)
    const lanternNow = (): boolean => eotLantern !== null && performance.now() < eotLantern.until && canLantern();
    const soulBeats = new Set(timeline.consequenceDeliveries.filter((d) => { const p = d.consequence.payload as ConsequenceEvent; return p.type === 'auraChanged' && p.aura === 'undeadAura'; }).map((d) => d.beatId));
    // Whose Echo each of Sylus's repeats is: what that beat gives leaves THAT minion, in its own effect.
    const echoOwners = new Map(timeline.consequenceDeliveries.flatMap((d) => { const p = d.consequence.payload as ConsequenceEvent; return p.type === 'echoAgain' && p.target.uid ? [[d.beatId, { uid: p.target.uid, cardId: p.cardId }] as const] : []; }));
    const giftBeats = tribeGiftBeats(timeline, echoOwners);
    /** Champion's Ale at End of Turn, whoever poured it (R-FX-CHAMPION-ALE-01): the number waits for the card to land. */
    const riseAtEnd = (uid: string, from: { x: number; y: number } | null, gain: { attack: number; health: number }, lead: number): boolean => {
      const at = riseCard(findEl(uid), { from, at: castStarts(1, false, lead) });
      if (!at) return false;
      const fuse = shopFuse(runRef.current.board, uid, gain.attack, gain.health);
      holdStat(uid, { attack: Math.max(0, gain.attack), health: Math.max(0, gain.health) }, { origin: 'cue', startAt: at[0]!, rollMs: KNOCK_MS });
      fuse?.();
      clangHeld = true;
      return true;
    };
    const presenterCtx: PresenterContext = {
      echoOwner: (beatId) => echoOwners.get(beatId),
      // A spell the beat's RUNE or MINION cast (owner ask 2026-09-23): its card preview above the caster, on the
      // beat. A hero / quest / spell-sourced beat has no badge or body to hang it on and is skipped.
      spellCast: (cardId, source) => {
        // The spell's own cast effect, on the cast's beat, whatever the source (fx/spellCastFx.ts); a RUNE'S cast
        // (Rune of Recurrence) stems from its node on the rail (owner ruling 2026-09-24).
        // A rune's cast also FLOURISHES on its node first (owner 2026-09-24: the rune cast flourish).
        const gave = eotAleGift(cardId, source);
        if (source.kind === 'rune') playRuneSpellCastFx(cardId, source.id, {}, 0, gave);
        else if (source.kind === 'minion') playMinionSpellCastFx(cardId, source.uid, gave);
        else playSpellCastFx(cardId);
        // Its gain comes next, on the spell's own beat, which names no body: remember who cast it (R-FX-QUICK-STUDY-01).
        if (cardId === QUICK_STUDY) eotStudy = { by: source.kind === 'rune' && source.id ? runeFxAnchor(source.id) : source.uid };
        if (cardId === LANTERN_ID && canLantern()) {
          const by = source.kind === 'rune' && source.id ? runeFxAnchor(source.id) : source.uid;
          eotLantern = { key: `eot:${by ?? ''}`, el: by ? spellBuffSourceEl(by) : null, until: performance.now() + 1500 };
        }
        if (cardId === CHOICE_ID && source.kind === 'minion' && source.uid) { // Picky Dragon's pick (R-PICKY-SAME-AGAIN-01)
          const board = runRef.current.board, i = board.findIndex((m) => m.uid === source.uid), from = i >= 0 && isPicky(board[i]!.cardId) ? board[i + 1] : undefined;
          if (from) pickLandsAt = Math.max(pickLandsAt, performance.now() + 260 + playPicks([{ key: `eot:${source.uid}:${performance.now()}`, cell: typeCell(from.cardId), from: spellBuffSourceEl(from.uid) }], null));
        }
        playGenericCastSound(cardId, source.kind === 'minion'); // the cast sound, from every source (owner 2026-09-24; burst-gated per spell)
        const src: CastPreviewSource | null = source.kind === 'minion' && source.uid ? { kind: 'minion', uid: source.uid }
          : source.kind === 'rune' ? { kind: 'rune', id: source.id } : null;
        if (src) fireCastPreviewAt(src, cardId);
      },
      // The generic green burst is retired (`.cardbuff`), so a stat gain with no SOURCE minion plays nothing
      // here (a rune/quest ribbon, an aura wash and a Ruby are their own cues). A buff FROM another minion —
      // Kringle paying the end Dwarves, an Echo buffing its neighbours — draws what the legacy commit-time
      // replay drew for it: the source card's bound `minionBuffed` def when one is authored, else the stock
      // source→target tendril. ON ITS BEAT now, because the End-of-Turn completion advances the legacy
      // trackers past the commit (nothing may replay after the beats — owner 2026-09-01), and until this the
      // commit replay was the ONLY place these tendrils were drawn under the authoritative path.
      spellHasCastFx: castFxReplacesTendril,
      // A gain a RUNE'S cast produced (Rune of Recurrence's End-of-Turn re-cast): it lands under the spell's own
      // child beat, which has no body to ribbon from, so it drew nothing. It now stems from the rune's node: the
      // spell's per-buff row (an Ale, Dragonflame) or the stock trail (owner ruling 2026-09-24).
      runeCastGain: (runeId, spellId, uid, index, gain) => {
        if (isChampionsAle(spellId) && riseAtEnd(uid, runeNodeCentre(runeId), gain, runeCastTrailLeadMs())) return;
        const target = restingOf(uid);
        if (target) playRuneCastBuffFx({ runeId, spellId, target, targetUid: uid, index });
      },
      // A MINION'S End-of-Turn cast of a spell with a per-buff row: Dragonflame's column on the minion, an Ale's volley
      // from the caster's body (owner 2026-09-24, spell effects from every source). It used to draw nothing.
      // The RUN-WIDE shop buff (Staff of Guel, Soul Defiler's cast of it) on its beat: the same shop-wide cue the Shop and
      // the legacy End-of-Turn path play; the authoritative path drew nothing (owner 2026-09-24, every source).
      shopBuffAll: (attack, health, sourceCardId) => {
        if (stirNow?.rec.all) return; // that minion's mist shows it (R-SHOP-STIR-01)
        runRecruitMomentCues(
          { kind: 'shopBuffAll', recipients: runRef.current.shop.map((o) => ({ uid: o.uid, count: 1 })), attack, health, ...(sourceCardId ? { sourceCardId } : {}) },
          {
            cardIdOf: () => sourceCardId ?? null,
            measure: (u) => { const el = document.querySelector<HTMLElement>(`[data-uid="${u}"]`); return el ? restingCenterOf(el) : null; },
          },
        );
      },
      // FRONT TO BACK at End of Turn, whoever cast it (R-FX-FRONT-TO-BACK-01): the number waits for its clap. DEFENSIVE ALE the same
      // way: the number waits for its shield (R-FX-DEFENSIVE-ALE-01).
      spellOnTarget: (spellId, uid, gain, by) => {
        if (isBloodyAle(spellId)) { // …and BLOODY ALE's for its sword (R-FX-BLOODY-ALE-01)
          const lands = raiseSword(findEl(uid), swordFrom(by?.runeId, by?.uid));
          if (!lands) return false;
          shopFuse(runRef.current.board, uid, gain.attack, gain.health);
          landWithSwords(uid, [{ at: lands[0]!, gain: { attack: Math.max(0, gain.attack), health: Math.max(0, gain.health) } }]);
          clangHeld = true;
          return true;
        }
        const at = isFrontToBack(spellId) ? clapBook(findEl(uid), [gain.attack + gain.health], { held: heldBooks }) : isDefensiveAle(spellId) ? flyShields(shieldFrom('eot', by?.runeId, by?.uid), findEl(uid)) : null;
        if (!at) return false;
        const fuse = shopFuse(runRef.current.board, uid, gain.attack, gain.health);
        const g = { attack: Math.max(0, gain.attack), health: Math.max(0, gain.health) };
        if (isDefensiveAle(spellId)) landWithShields(uid, [{ at: at[0]!, gain: g }]); else holdStat(uid, g, { origin: 'cue', startAt: at[0]! });
        fuse?.();
        clangHeld = true;
        return true;
      },
      castFanOutGain: (spellId, casterUid, uid, index, gain) => {
        shopFuse(runRef.current.board, uid, gain.attack, gain.health); // Flashover's fuse; the spell's own row holds the number
        if (isChampionsAle(spellId) && riseAtEnd(uid, casterUid ? restingOf(casterUid) : null, gain, 0)) return true;
        const target = restingOf(uid);
        if (!target) return false;
        const hitAt = spellId === 'sp_dragonflame' ? BREATH.land : SPELL_HIT[spellId];
        if (hitAt) holdStat(uid, { attack: Math.max(0, gain.attack), health: Math.max(0, gain.health) }, { origin: 'cue', startAt: hitAt });
        return playCastFanOutBuffFx({ spellId, from: casterUid ? restingOf(casterUid) : null, target, targetUid: uid, index });
      },
      // WARHORN CAPTAIN SOUNDS THE HORN (R-CAPTAIN-HORN-01), once for every time its Shout fired, also when a rune or an Ancient
      // set it off. Each part of the number waits for its own Shout.
      shoutGain: (shouts, uid, gain) => {
        const mine = shouts.filter((s) => s.cardId === CAPTAIN_ID), each = (Math.max(0, gain.attack) + Math.max(0, gain.health)) / mine.reduce((n, s) => n + s.fires, 0);
        let played = false;
        for (const s of mine) {
          const hits = askHorn(s.uid, uid, s.fires);
          if (!hits) continue;
          if (!played) bringToHorn(uid, { attack: Math.max(0, gain.attack), health: Math.max(0, gain.health) }, hits[0]!);
          played = clangHeld = true;
          hornNumber(uid, hits, each);
        }
        return played;
      },
      // AN OVERFLOW PAID OUT (R-SQUATIMUS-WRAITHS-01), whatever set the summon off: the number waits for its wave or ribbon.
      overflowGain: (overflows, uid, gain) => { const his = wraithGain(overflows, uid, gain, (u) => leftAt(departedCentreRef.current).get(u)); if (his) clangHeld = true; return his; },
      statGain: (uid, _zone, attack, health, from) => {
        const fuse = shopFuse(runRef.current.board, uid, attack, health); // Flashover's fuse (R-FX-FLASHOVER-FUSE-01)
        // SPINETAIL'S SPIN WHIP (R-SPINETAIL-WHIP-01), his own gain included: the number waits for that minion's spines to burst.
        if (from && isWhipGiver(from.cardId) && whipGain(from.uid, runRef.current.board.map((c) => c.uid), uid, attack, health)) { clangHeld = true; return; }
        // A HYDRASKUS BITE (R-FX-HYDRA-BREATH-01): the Demon gains what it ate, which Consume's Shard Stream brings in and its number
        // waits for. Nothing of his plays on the eater (the Demon tribe effect did): his part is Deep Breaths, under his own card.
        if (!from || from.uid === uid || feastNow?.has(uid)) { if (fuse?.()) clangHeld = true; return; }
        // RESTING centres at both ends (owner ask 2026-09-15, the rule #1483 set for the per-action replay): the
        // beat's source is mid-pulse (`eotAnimTick` scales it) and a card can still be settling into a slot a
        // summon shifted, so the raw rect can put either end of the ribbon off the card.
        const target = restingOf(uid);
        if (!target) return;
        if (bindingFor(from.cardId, 'minionBuffed')) {
          if (!canPlayDefs()) return;
          runRecruitMomentCues(
            { kind: 'minionBuffed', sourceCardId: from.cardId, recipients: [{ uid, count: 1 }] },
            {
              cardIdOf: (u) => runRef.current.board.find((c) => c.uid === u)?.cardId ?? null,
              measure: (u) => { const el = document.querySelector<HTMLElement>(`[data-uid="${u}"]`); return el ? restingCenterOf(el) : null; },
            },
          );
          return;
        }
        const source = restingOf(from.uid);
        // AN IMP BUFF GRINS (R-IMP-GRIN-01), and the number waits for it.
        const impEl = impBeat && isImpCard(runRef.current.board.find((c) => c.uid === uid)?.cardId) ? findEl(uid) : null;
        if (impEl) {
          holdStat(uid, { attack: Math.max(0, attack), health: Math.max(0, health) }, { origin: 'cue', startAt: grin(uid, impEl, source) });
          return;
        }
        // THE UNDEAD AURA RISING IS THE SOUL EDGE (R-UNDEAD-SOUL-EDGE-01), and the number waits for the blades to meet.
        const soulEl = soulBeat && isUndeadCard(runRef.current.board.find((c) => c.uid === uid)?.cardId) ? findEl(uid) : null;
        const soulAt = soulEl ? lanternNow() ? playLantern(eotLantern!, [soulEl])[0]! : soulEdge(soulEl) : -1;
        if (soulAt >= 0) {
          holdStat(uid, { attack: Math.max(0, attack), health: Math.max(0, health) }, { origin: 'cue', startAt: soulAt });
          return;
        }
        // LIEUTENANT THANE'S SWING (R-THANE-CLANG-01), and the number waits for its wave.
        const clangAt = from.cardId === THANE_ID && attack > 0 && health <= 0 ? askClang(from.uid, uid) : null;
        if (clangAt !== null) {
          holdStat(uid, { attack }, { origin: 'cue', startAt: clangAt });
          clangHeld = true;
          return;
        }
        if (stormHold(from, uid, attack, health)) { clangHeld = true; return; }
        if (fuse?.()) clangHeld = true; // the fuse's Attack waits
        // GRIM'S SKULL BREAKS (R-GRIM-SKULL-01), and the number waits for its shard.
        if (isGrim(from.cardId) && grimGain(from.uid, source, uid, attack, health)) return;
        // THE GIVER'S TRIBE EFFECT (R-TRIBE-BUFF-01), and the number waits until it reaches this ally.
        if (tribeHold(from, source, target, uid, attack, health)) { clangHeld = true; return; }
        fireBuffFx({
          source: source ?? undefined, target, cardId: from.cardId, tribe: CARD_INDEX[from.cardId]?.tribe ?? 'neutral', sourceless: !source,
          uids: { source: from.uid, target: uid },
          ...(tickFxIntensity < 1 ? { intensity: tickFxIntensity } : {}),
        });
      },
      heroPowerGain: (uid, heroId, label) => {
        // A HERO POWER paying a minion at End of Turn (Aevor's Tempest — owner ask 2026-09-15): the generic
        // tendril from the hero-power button to the recipient, the shop twin of the combat replay's
        // `heroPowerBuffLabelFor` branch. The button is the only thing on screen the grant can leave from; with
        // no button measurable the sourceless path keeps the roll's clock and draws nothing, as before.
        const target = restingOf(uid);
        if (!target) return;
        const btn = document.querySelector<HTMLElement>('.statusbar .heropanel:not(.heropanel2):not(.equipslot) .heropowerbtn')
          ?? document.querySelector<HTMLElement>('.statusbar .heropowerbtn');
        const br = btn?.getBoundingClientRect();
        const source = br && (br.width > 0 || br.height > 0) ? { x: br.left + br.width / 2, y: br.top + br.height / 2 } : undefined;
        fireBuffFx({ source, target, cardId: '', tribe: 'neutral', sourceless: !source, uids: { source: null, target: uid }, ancient: ancientOfLabel(label, pickedAncientOf(runRef.current)) });
        if (source) sfx.heroPower(heroId);
      },
      // TANKERCHIEF, FRESH FROM THE FORGE (R-TANKERCHIEF-FORGE-01): he bursts as the gain that set it off lands, and his number with it.
      ownGain: (uid, cardId, gain, rest) => {
        if (!isTankerchief(cardId) || !shopForge(uid, rest ? null : { attack: Math.max(0, gain.attack), health: Math.max(0, gain.health) }, runRef.current.board.flatMap((c) => (c.uid === uid ? [] : [c.uid])))) return false;
        if (!rest) clangHeld = true;
        return true;
      },
      selfGain: (uid, cardId, attack, health) => isGrim(cardId) && grimGain(uid, restingOf(uid), uid, attack, health),
      selfBuff: (uid, beatId, gain) => {
        if (giftBeats.has(beatId)) { // its own gain is in the tribe effect it plays (R-FX-SALE-GIVER-01)
          const cardId = echoOwners.get(beatId)?.cardId ?? runRef.current.board.find((c) => c.uid === uid)?.cardId;
          if (cardId && tribeHoldOwn({ cardId, uid }, restingOf(uid) ?? null, gain.attack, gain.health)) clangHeld = true;
          return;
        }
        // A self-buff on this beat plays the minion's own authored self-buff def, mirroring the per-action
        // `minionSelfBuffed` path: routed through the same recruit cue runner, keyed by the minion's own card.
        // The generic `self-buff-gold` default was REMOVED 2026-09-02 (owner ask), so this plays nothing unless
        // the card has its own override — the moment is still fired as the hook for a replacement effect.
        const cardId = runRef.current.board.find((c) => c.uid === uid)?.cardId;
        if (cardId && canPlayDefs()) {
          runRecruitMomentCues(selfBuffMoment(uid, cardId), {
            cardIdOf: (u) => runRef.current.board.find((c) => c.uid === u)?.cardId ?? null,
            measure: (u) => { const el = document.querySelector<HTMLElement>(`[data-uid="${u}"]`); return el ? restingCenterOf(el) : null; },
          });
        }
      },
      // SHOP DAMAGE AT END OF TURN (R-FX-SHOP-STRIKE-01): the volley leaves on its delivery, and what it took lands with it.
      shopStrike: (v, speed) => playStrikeVolley({ ...v, travelMs: strikeTravelMs(v.cardId) }, (u) => leftAt(departedCentreRef.current).get(u), speed * (recorded?.speed ?? 1)),
      strikeLand: (uid, damage) => floatShopDamage(uid, damage, (u) => leftAt(departedCentreRef.current).get(u), recorded?.speed ?? 1),
      rubyLanded: (uid, count) => {
        runRecruitMomentCues(
          { kind: 'rubyLanded', recipients: [{ uid, count }] },
          {
            cardIdOf: (u) => runRef.current.board.find((c) => c.uid === u)?.cardId ?? null,
            measure: (u) => { const el = document.querySelector<HTMLElement>(`[data-uid="${u}"]`); return el ? restingCenterOf(el) : null; },
            onLand: () => sfx.gemApply(),
          },
        );
      },
      spellPower: (by, attack, health) => {
        gainEotSpells(attack, health); // the held spells print it on this beat, not at the commit
        fireSpellBuff({ attack, health }, { hand: runRef.current.hand, by: by ?? eotStudy?.by, ...(eotStudy ? { study: {} } : {}) });
        eotStudy = null;
      },
      impAura: (giverUid, rune) => fireAuraWave('demon', giverUid, undefined, rune),
      // A RUNE BUFFED YOUR IMPS ON THIS BEAT (R-RUNE-IMP-GRIN-01): they grin at its badge, and the number waits.
      impRuneGain: (beatId, uid, attack, health) => {
        const rune = impRunes.get(beatId), el = rune && isImpCard(runRef.current.board.find((c) => c.uid === uid)?.cardId) ? findEl(uid) : null;
        if (!el) return false;
        holdStat(uid, { attack: Math.max(0, attack), health: Math.max(0, health) }, { origin: 'cue', startAt: grin(uid, el, runeNodeCentre(rune!)) });
        return true;
      },
      // THE UNDEAD AURA ROSE (R-RUNE-SOUL-EDGE-01): a rune's rise buffs no card, it only raises what every Undead shows, so the blades
      // go down each of them here: your board and the Shop. One a minion buffed on this beat has its blades from `statGain`.
      undeadAura: (beatId) => {
        const beat = beatsById.get(beatId), gave = new Set(beat?.source.kind !== 'minion' ? [] : timeline.consequenceDeliveries.flatMap((d) => {
          const p = d.consequence.payload as ConsequenceEvent;
          return d.beatId === beatId && p.type === 'statsChanged' && p.target.uid && p.target.uid !== beat.source.uid ? [p.target.uid] : [];
        }));
        const uids = auraFxTargets(runRef.current, 'undead').filter((uid) => !gave.has(uid));
        if (lanternNow()) { playLantern(eotLantern!, uids.map((uid) => findEl(uid))); eotLantern!.until = performance.now() + 100; return; } // a rise later on is its own
        sfx.undeadAura();
        if (soulEdges(uids.map((uid) => findEl(uid))) === 0 && gave.size === 0 && canPlayDefs()) playDef('undead-aura-buff', { camera: { x: window.innerWidth / 2, y: window.innerHeight / 2 } });
      },
      rubyAura: (sourceUid, attack, health) => {
        // "Your Rubies gain +X" landing on its beat — the ruby twin of `spellPower` above, reusing the exact
        // FX the legacy `rubyPowerFxSeq` watcher plays. Anchor over the source card, else a held Ruby, else the
        // hand row (where the Rubies that just grew actually are). Before this, a proc that only raised ruby
        // STRENGTH (Deepvein via Moira) emitted nothing and showed no beat (owner report 2026-08-14).
        const el = (sourceUid && document.querySelector(`[data-uid="${sourceUid}"]`))
          ?? document.querySelector('.row.hand .card.rubycard')
          ?? document.querySelector('.row.hand')
          ?? document.querySelector('[data-zone="tavern"]');
        if (el) {
          const r = el.getBoundingClientRect();
          const rest = restingCenterOf(el as HTMLElement); // the slot it lands in, not the mid-glide rect
          const x = rest?.x ?? r.left + r.width / 2, y = rest?.y ?? r.top + r.height / 2;
          playRubyBuffFx(x, y - r.height * 0.3, attack, health, { x, y, uid: sourceUid || undefined });
          floatRubyPowerNumber(x, y - r.height * 0.3, attack, health);
        }
        fireHandBuffOnHandRubies(runRef.current.hand);
      },
      cardGranted: (cardId, _uid, sourceUid) => {
        // A LASSOED card: throw the rope on this beat, and let the offer leave the Shop (and the preview enter
        // the hand) only when it lands. `_uid` is the arrival's own uid, which is what the sim's record is
        // keyed by — a uid, never a blanket flag, so everything else granted on this beat is untouched.
        const steal = _uid ? lassoByHandUid.get(_uid) : undefined;
        if (steal) {
          const now = performance.now();
          const launchAt = Math.max(now, lassoNextLaunchAt);
          lassoNextLaunchAt = launchAt + LASSO_STAGGER_MS;
          const delay = launchAt - now;
          const index = lassoSteals.indexOf(steal);
          // Tracked so an UNMOUNT drops them (they outlive the beat they were scheduled on). Deliberately not
          // on the phase-change hatch: these beams play across the flip to combat by design, and the beat has
          // already reserved room for the whole cascade (`lassoCascadeMs`).
          trackLassoBeatTimer(window.setTimeout(() => fireLassoBeam(steal, index), delay));
          trackLassoBeatTimer(window.setTimeout(() => {
            setEotConsumedUids((s2) => new Set([...s2, steal.offer.uid]));
            lassoPendingHandUids.delete(steal.handUid);
            applyEotGrants();
          }, delay + LASSO_CONTACT_MS));
        }
        // The hand preview is driven by the projection; arrival FX lands with the commit. The one thing that
        // must play HERE (while the board is still on screen) is ale-bubbles for a Dwarf's End-of-Turn Ale —
        // Brunni. The reactive `aleGrantSeq` watcher can't reach it: that only bumps at the `faceOmen` commit,
        // by which point the phase has flipped and the warband card is gone. Fire from the granting UNIT; a
        // rune/quest ale grant has no `sourceUid` and is skipped (bubbles are a unit effect).
        if (!sourceUid || !canPlayDefs() || !ALE_IDS.includes(cardId)) return;
        const el = document.querySelector<HTMLElement>(`[data-zone="warband"] .row .card[data-uid="${sourceUid}"]`);
        if (!el) return;
        const r = el.getBoundingClientRect();
        const p = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
        playDef('ale-bubbles', { source: p, target: p }, { uids: { source: sourceUid, target: sourceUid } });
      },
      // A minion an End-of-Turn beat summoned: the landing dust + summon sound every other arrival gets (owner
      // 2026-09-24, every source). The body is injected onto the displayed board by the beat itself.
      cardSummoned: (cardId, uid) => { arrivalPuff(uid); sfx.summon(cardId); },
      echoFired: (uid, cardId) => {
        // The skull-shatter ON ITS BEAT, on the Echo minion — the same `pixiFx.deathrattle` the shop destroy
        // and combat play. Marked pre-fired so the legacy commit-time `shopDeathFx` stamp for this uid (still
        // written at the chokepoint) does not play it a second time at the phase flip.
        const el = findEl(uid);
        if (!el) return;
        const cfg = getShopDeathFxConfig();
        if (!cfg.echoEnabled) return;
        const r = el.getBoundingClientRect();
        preFiredEchoRef.current.add(uid);
        if (isGrim(cardId)) echoSkull(uid); else noteEchoBurst(uid);
        pixiFx.deathrattle(r.left + r.width / 2 + cfg.offsetX, r.top + r.height / 2 + cfg.offsetY, r.width * cfg.sizeScale, null, 1, { card: () => findEl(uid), lives: true });
      },
      shoutAgain: (drakkoUid, uid, speed) => { playSecondBeat({ drakko: beatEndOf(drakkoUid), minion: beatEndOf(uid), speed }); },
      echoAgain: (sylusUid, uid, speed, cardId) => {
        playEchoAgain({ sylus: echoEndOf(sylusUid), body: echoEndOf(uid), ghost: false, speed });
        if (isGrim(cardId)) echoSkullAgain(uid, leftAt(departedCentreRef.current).get(uid), ECHO_AGAIN.payout / speed);
      },
      cardDestroyed: (uid, zone, cardId, rise) => {
        // A shop offer consumed on its beat (Bob Blart's End of Turn) leaves the row NOW — so the minion
        // disappears as the eater procs, not at commit (owner report 2026-08-14). The crumble choreography
        // rides the paired `fodderEaten` consequence (below); this is just the departure.
        if (zone === 'shop' && uid) { setEotConsumedUids((s) => new Set([...s, uid])); return; }
        // A BOARD minion destroyed in the shop — Graverobber's meal, Funeral on Loan's borrowed body vacating
        // after its Echo. Until 2026-08-28 nothing was emitted for this at all, so the body simply was not
        // there once the phase committed: no window, no animation, the "immediate and janky" the owner
        // reported. The visual vocabulary is COMBAT'S, deliberately — the same death should not read as two
        // different events depending on which phase it happened in:
        //   · has an Echo  → the painted skull-shatter (`pixiFx.deathrattle`),
        //   · no Echo      → the authored `death-dissolve` def,
        //   · rising       → NEITHER: the body re-forms, so it must not dissolve. It gets the aura burst, and
        //                    its return rides the ordinary summon path as a fresh body.
        if (zone !== 'board' || !uid) return;
        const el = findEl(uid);
        if (!el) return;
        const r = el.getBoundingClientRect();
        // A rising body dies IN FULL (owner 2026-09-09) — its return is the `rise` shop cue (the reborn re-form
        // on the new body), so `rise` no longer short-circuits to a bloom in place.
        const hasEcho = !!cardId && !!CARD_INDEX[cardId]?.effects?.some(isEchoEffect);
        if (isGrim(cardId)) echoSkull(uid); else if (hasEcho) noteEchoBurst(uid);
        if (hasEcho) hurryShopDamage(uid);
        if (hasEcho) { pixiFx.deathrattle(r.left + r.width / 2, r.top + r.height / 2, r.width, null, 1, rise ? undefined : { card: () => findEl(uid), atOnce: true }); return; }
        if (!canPlayDefs()) return;
        const a = anchorsForUnits(null, uid); // no source: the anchors fold onto the dying unit
        if (a) playDef('death-dissolve', a, { uids: { source: null, target: uid } });
      },
      // The climb is the projection's `shopStats`; a minion's own buff withholds each number until its mist lands (R-SHOP-STIR-01).
      shopBuffed: (uid, attack, health) => {
        const hit = stirNow?.hits.get(uid);
        if (!stirNow || hit === undefined) return;
        holdStruck(uid, { attack, health }, Math.max(0, stirNow.at + hit / (recorded?.speed ?? 1) - performance.now()));
        clangHeld = true;
      },
      // END OF TURN ECONOMY (owner 2026-10-02, R-EOT-ECON-01): the number itself rides the projection
      // (`eotResources` → the Tier / Refresh / Gold props below), and THIS is the moment it moves: the authored
      // `self-buff-burst` on the control that owns the number (Rune of Shopkeep and Tradesman × Time on the Tier
      // stone). One-shot, fire-and-forget, the same def every self-buff plays.
      resourceChanged: (resource, amount) => {
        const fx = resourceFxFor(resource, amount);
        if (!fx || !canPlayDefs()) return;
        const el = document.querySelector<HTMLElement>(fx.selector);
        if (!el) return;
        const r = el.getBoundingClientRect();
        const p = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
        playDef('self-buff-burst', { source: p, target: p }); // == RESOURCE_FX_DEF (pinned by eotEconomyBeats.test)
      },
      // Weld rings are still legacy-only (see the PR 5 gap list). RUNE OF AMPLIFICATION (owner 2026-10-03,
      // R-EOT-AMPLIFY-01): an `equipmentAmplified:<id>` counter is the rune's End-of-Turn beat. The authored
      // `self-buff-burst` plays on the Equipment slot here; the blue charge rides the projection (`setEotAmplified`).
      counterChanged: (counter, amount) => {
        const fx = equipmentFxFor(counter, amount);
        if (!fx || !canPlayDefs()) return;
        const el = document.querySelector<HTMLElement>(fx.selector);
        if (!el) return;
        const r = el.getBoundingClientRect();
        const p = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
        playDef('self-buff-burst', { source: p, target: p }); // == EQUIPMENT_FX_DEF (pinned by eotAmplificationBeat.test)
      },
      cardTransformed: (uid, toCardId) => {
        // CHOREOGRAPHER: a shop-phase transform now plays ON ITS BEAT (owner report 2026-08-20 — Skybound
        // Ascendant's tier-up "should happen in real time"). The swap itself rides the projection
        // (`eotTransforms` → `displayBoard`); this is the flourish, the SAME ascend flash the commit-time
        // watcher and combat both bloom, anchored on the transforming slot.
        const el = findEl(uid);
        if (!el) return;
        const r = (el.querySelector<HTMLElement>('.archbox') ?? el).getBoundingClientRect();
        const cfg = ASCEND_PRESETS[ascendPreset(toCardId, CARD_INDEX[toCardId]?.tribe ?? 'neutral')];
        pixiFx.flashBloom(r.left + r.width / 2, r.top + r.height / 2, {
          flashSize: cfg.flashSize, flashMs: cfg.flashMs, flashAlpha: cfg.flashAlpha, colorGlow: cfg.colorGlow, blend: 'screen',
        });
      },
      keywordChanged: (uid, keyword, gained, from, index = 0, origin) => {
        // The pip itself renders from the projection; the GRANT gets a flash so it reads as its own beat before
        // whatever it enables (a Deathfibrillator's Rise, then the death) — owner 2026-09-09. Losses stay silent.
        if (!gained) return;
        // EXECUTE GIVEN by a minion with a bound effect (Raven's forced Rally): its beam travels from the giver and
        // the aura waits for it, exactly as in combat. The beam replaces the generic flash (R-FX-EXECUTE-GIVEN-01).
        if (keyword === 'V' && from && launchShopExecuteGiven({ cardId: from.cardId, source: from.uid, target: uid }, from.beatId)) return;
        // RISE GIVEN by a minion with a bound effect: the same travel, one after another when a beat gives several.
        if (keyword === 'R' && from && launchShopRiseGiven({ cardId: from.cardId, source: from.uid, target: uid }, from.beatId)) return;
        // GIVEN BY A RUNE OR THE HERO (R-FX-KEYWORD-ORIGIN-01): the keyword's beam leaves the rune's own slot, or the
        // hero power slot, a gap apart when one beat gives several.
        if (origin && (keyword === 'R' || keyword === 'V' || keyword === 'DS' || keyword === 'W' || keyword === 'CR' || keyword === 'T' || keyword === 'RW')) {
          const at = origin.kind === 'rune' ? runeSlotPoint(origin.id) : origin.kind === 'hero' || origin.kind === 'heroPower' ? heroPowerPoint() : null;
          if (at && launchKeywordBeam(keyword, at, uid, { launchAt: index * KEYWORD_BEAM_GAP_MS, sound: index < KEYWORD_BEAM_SOUND_MAX })) return;
        }
        const el = findEl(uid);
        if (!el) return;
        // WARD (R-FX-WARD-SNAP-01): from the minion that gave it, else it forms where it is. The same effect as every phase.
        if (keyword === 'DS') {
          const giver = from && from.uid !== uid ? findEl(from.uid)?.getBoundingClientRect() : null;
          if (giver && launchKeywordBeam('DS', { x: giver.left + giver.width / 2, y: giver.top + giver.height / 2 }, uid, { launchAt: index * WARD_STAGGER_MS })) return;
          if (playWardGained(uid, from?.cardId ?? null, { index, own: from?.uid === uid && givesItselfWard(from.cardId) })) return;
        }
        const r = el.getBoundingClientRect();
        pixiFx.flashBloom(r.left + r.width / 2, r.top + r.height / 2, KEYWORD_FLASH);
      },
      // ── PR 6: the beat-level sequences, now event-derived rather than hardcoded per effect ──
      questTendril: (_kind, sourceId, targetUid) => {
        // Anchored by the rune/quest ID (`data-source-id`, added alongside this) rather than by the effect
        // name legacy matched on — so EVERY rune/quest reward that lands on a unit draws its ribbon, not the
        // two effects that were spelled out in the UI.
        // …or the hero-power slot, when the rune is the one the hero's forge sold (R-RUNESLOT-01).
        const nodeEl = document.querySelector(`.questbadges [data-source-id="${sourceId}"]`) ?? runeNodeEl(sourceId);
        const unitEl = document.querySelector(`[data-uid="${targetUid}"]`);
        if (!nodeEl || !unitEl) return;
        const nr = nodeEl.getBoundingClientRect();
        const ur = unitEl.getBoundingClientRect();
        playRuneBuffTrail(
          { x: nr.left + nr.width / 2, y: nr.top + nr.height / 2 },
          { x: ur.left + ur.width / 2, y: ur.top + ur.height / 2 },
          { uids: { source: null, target: targetUid }, rune: sourceId },
        );
      },
      // The buff-gust EFFECT was removed 2026-08-17 (owner: old, and ~half of all jank). The CUE stays on the
      // presenter surface so the beat keeps its shape and a replacement can be dropped straight in.
      tavernGust: () => { /* no effect authored — see docs/devlog 2026-08-17 */ },
      weldPulse: (hostUid) => {
        const at = centreOf(hostUid);
        if (at) pixiFx.weldPulse(at.x, at.y, weldCfgFor('auto'));
      },
      fodderEaten: (meal) => {
        // CHOREOGRAPHER PR 11 — the crumble now plays ON ITS BEAT. Until the `fodderEaten` consequence
        // existed this was the last End-of-Turn visual stuck on the commit path, because a `cardDestroyed`
        // carries only a target and the choreography needs the whole meal (who ate what, and the gain).
        // `playFodderEat` already speaks exactly this shape, so the presenter just hands it the event.
        // `uid` = the eaten SHOP offer (absent for Fodder), so the ghost launches from the slot it actually sat in.
        const entry = { eaterUid: meal.eaterUid, fodderId: meal.fodderId, attack: meal.attack, health: meal.health, gainA: meal.gainAttack, gainH: meal.gainHealth, ...(meal.offerUid ? { uid: meal.offerUid } : {}) };
        // Withhold the eater's badge gain until the last of the mist lands.
        holdFodderGains(fodderGainHolds([entry]));
        playFodderEat([entry]);
        const offer = meal.offerUid;
        if (offer) {
          setEotEating((s) => new Set([...s, offer]));
          window.setTimeout(() => setEotEating((s) => (s.has(offer) ? new Set([...s].filter((u) => u !== offer)) : s)), SHARD.slotFree);
        }
      },
    };
    const beatsById = new Map<string, CompiledBeat>();
    const wrapCalled = new Set<string>(); // Dawnclaw's calls already played (R-DAWNCLAW-WRAP-01)

    const player = createTimelinePlayer(timeline, {
      onConsequence: (delivery) => {
        const beat = beatsById.get(delivery.beatId);
        if (!beat) return;
        const consequence = delivery.consequence.payload as ConsequenceEvent;
        // A QUIET repeat tick (R-REPEAT-04, `choreographer/repeatPacing.ts`): its stats still land (the projection
        // folds every delivery), but its ribbon and cast flourish are skipped, so 100+ fast ticks do not throw 200
        // ribbons at the board. Accent ticks (the lead-in, spaced slot starts, the final tick) still draw theirs.
        if (beat.pace && !beat.pace.accent && QUIET_TICK_SKIPS.has(consequence.type)) return;
        // A sped-up accent tick draws its ribbons lighter (R-REPEAT-05); the chain's first tick plays as authored.
        tickFxIntensity = repeatTickFxIntensity(beat.pace);
        impBeat = impBeats.has(delivery.beatId);
        if (!stirByBeat.has(beat.id) && (consequence.type === 'shopChanged' || consequence.type === 'auraChanged')) {
          const recs = beat.pace && !beat.pace.accent ? [] : eotStirsOf(beat, timeline.consequenceDeliveries, runRef.current.shop.filter((o) => !CARD_INDEX[o.cardId]?.spell).length);
          const hits = new Map<string, number>(); // the first mist to reach a minion starts its number
          if (recs.length) for (const m of playShopStirs(recs.map((rec) => ({ rec, at: 0 })), recorded?.speed ?? 1)) for (const [uid, ms] of m) hits.set(uid, Math.min(ms, hits.get(uid) ?? ms));
          stirByBeat.set(beat.id, recs.length ? { rec: recs.find((r) => r.all) ?? recs[0]!, at: performance.now(), hits } : null);
        }
        stirNow = stirByBeat.get(beat.id) ?? null;
        soulBeat = soulBeats.has(delivery.beatId);
        feastNow = feastBeats.get(delivery.beatId) ?? null;
        try { presentConsequence({ consequence, beat, ctx: presenterCtx }); } finally { tickFxIntensity = 1; }
      },
      onBeatActivate: (beat) => {
        beatsById.set(beat.id, beat); // indexed here so a consequence can always resolve its source beat
        // A QUIET repeat tick plays no source cue and no trigger sound: the chain's accents already carry them,
        // spaced at least `accentGapMs` apart, so a fast chain ticks without a wall of noise (R-REPEAT-04).
        if (beat.pace && !beat.pace.accent) return;
        if (beat.trigger === 'shoutAgain' || beat.trigger === 'echoAgain') return; // Drakko's heartbeat (R-DRAKKO-BEAT-01) and Sylus's smoke (R-SYLUS-ECHO-AGAIN-01) are the cue, not the stock pulse
        // An ANCIENT's End of Turn entry (a hero source named for an Ancient) plays the rune-trigger burst on the
        // hero-power button as its beat lands (R-FX-ANCIENT-PROC-01).
        if (beat.source.kind === 'hero' && isAncientBuffLabel(beat.source.label)) playAncientProcBurst();
        // Only a beat with a card instance can light a medallion; rune/quest beats animate via their rail.
        const uid = beat.source.uid;
        // A MINION-sourced beat that belongs to a RUNE (Rune of the Reliquary firing an Echo, Lasting Cadence
        // firing a Rally, Combat Prowess firing a Start of Combat — identity `rune:<id>:…`, source the acting
        // minion) draws the rune's ribbon to that minion AS its beat lands. A rune-sourced beat's ribbons ride
        // its consequences (`questTendril` in the presenters); a minion-sourced one has no rune-sourced
        // consequence to hang them on, and the commit-time stamp lands after the phase flips (owner report
        // 2026-09-01: the Reliquary "had no beats, animations or anything firing").
        const runeId = beat.source.kind === 'minion' && beat.policyKey?.startsWith('rune:') ? beat.policyKey.split(':')[1] : undefined;
        if (runeId && uid) presenterCtx.questTendril('rune', runeId, uid, 0);
        // A LINK of a sequential chain (R-SHRIEKER-BEATS-01, owner 2026-10-10): Shrieker's End of Turn triggers each
        // Shout as its own beat, and THIS beat's tendril flies from Shrieker to the minion it is triggering, one at a
        // time. The tendril is the trigger-er's tribe ribbon (`tendril-trail-dragon` for Shrieker) through the shared
        // `fireBuffFx`; the compiler holds the link's consequences until it lands (`CHAIN_LINK_PACING.linkLeadMs`).
        const link = beat.chainLink;
        // Dawnclaw calls both neighbours at once (R-DAWNCLAW-WRAP-01): one call for the links that start together, no tendril.
        if (link && isDawnclaw(link.from.id) && link.from.uid) {
          const from = link.from.uid, key = `${from}@${beat.startMs}`;
          if (!wrapCalled.has(key)) {
            wrapCalled.add(key);
            const to = timeline.beats.filter((b) => b.chainLink?.from.uid === from && b.startMs === beat.startMs && b.source.uid).map((b) => b.source.uid!);
            shopWrapCall(from, to, leftAt(departedCentreRef.current).get(from), null);
          }
        } else if (link && link.from.kind === 'minion' && link.from.uid && uid && link.from.uid !== uid && canPlayDefs()) {
          const from = restingOf(link.from.uid);
          const to = restingOf(uid);
          if (from && to) {
            fireBuffFx({
              source: from, target: to, cardId: link.from.id, tribe: CARD_INDEX[link.from.id]?.tribe ?? 'neutral', sourceless: false,
              uids: { source: link.from.uid, target: uid },
              link: true,
            });
          }
        }
        // An End of Turn with an effect of its own (the card's On End of Turn slot, else the stock one) shows that
        // effect INSTEAD of the stock cues (R-FX-TRIGGER-STOCK-01): the medallion pulse, AND the medallion glow and
        // under-card flourish that `eotProcUids` draws (owner 2026-11-19: "i still see the old medallion pulse effect
        // on top of the new pixi effect (used gemling as a test)"). The same test the `endOfTurn` cue below makes
        // before it plays, so a cadence tick that only glows (nothing plays) keeps its glow. The sound stays.
        const eotCardId = uid ? run.board.find((c) => c.uid === uid)?.cardId ?? null : null;
        const eotFxBound = beat.family === 'endOfTurn' && beat.mode === 'ownBeat' && canPlayDefs() && eotCardId !== null && triggerFxFor(eotCardId, 'endOfTurn') !== null;
        setEotProcUids(uid && !eotFxBound ? new Set([uid]) : new Set());
        setEotPulseUids(uid && beat.mode === 'ownBeat' && !eotFxBound ? new Set([uid]) : new Set());
        if (beat.mode === 'ownBeat') sfx.triggerPulse(); else sfx.triggerGlow();
        // A Rally set off in the Shop lights its minion's medallion, as every Rally in a fight does (R-FX-RALLY-MEDALLION-01).
        if (uid && canPlayDefs() && lightsShopRally(beat, runRef.current.board.find((c) => c.uid === uid)?.keywords, timeline.beats)) {
          const at = restingOf(uid);
          if (at) playDef(STOCK_TRIGGER_DEFS.rally, { source: at, target: at }, { uids: { source: uid, target: uid } });
        }
        if (uid) {
          const card = run.board.find((c) => c.uid === uid);
          if (card) setEotAnimTick((prev) => ({ ...(prev ?? {}), [uid]: (card.eotTick ?? 0) + 1 }));
          // `endOfTurn` cue — the By-card binder's "On End of Turn" flourish, ON the card whose OWN End of Turn
          // just fired. Gated on the beat's own family so a rune/consequence beat riding this player doesn't
          // trip it, and on `ownBeat` so a cadence tick that only glows (didn't fire) plays nothing. The buff
          // it lands on OTHERS still rides its own `minionBuffed`/`selfBuff` consequence cue — this is the
          // trigger, not the payoff. Plays nothing unless the card is bound (one `bindingFor` lookup).
          if (card && beat.family === 'endOfTurn' && beat.mode === 'ownBeat' && canPlayDefs()) {
            runRecruitMomentCues(endOfTurnMoment(uid, card.cardId), {
              cardIdOf: (u) => runRef.current.board.find((b) => b.uid === u)?.cardId ?? null,
              measure: (u) => { const el = document.querySelector<HTMLElement>(`[data-uid="${u}"]`); return el ? restingCenterOf(el) : null; },
            });
          }
        }
      },
      onProjection: (p) => {
        // Board + hand: absolute values = the pre-End-of-Turn floor plus everything delivered SO FAR. This is
        // the mechanism that makes a buff appear on its beat instead of the moment End Turn is pressed.
        const stats: Record<string, { attack: number; health: number }> = {};
        for (const [uid, floor] of Object.entries(baseStats)) {
          const d = p.boardStats.get(uid) ?? p.handStats.get(uid);
          stats[uid] = d ? { attack: floor.attack + d.attack, health: floor.health + d.health } : floor;
        }
        // The number Thane's swing (or the Captain's horn) withholds and the total it is withheld from go up in ONE frame, or the badge dips for one.
        if (clangHeld) { clangHeld = false; flushSync(() => setEotAnimStats(stats)); } else setEotAnimStats(stats);
        // THE SHOP REFRESHED (R-SHOP-EOT-REFRESH-01): the new row takes the old one's place in one step, dealt in as the Refresh
        // button deals it. Skipped or sped up, it simply changes. The ice, and the light along the Shop's edge, come after it.
        const roll = p.shopRefresh;
        if (roll && roll.eventId !== refreshShown) {
          refreshShown = roll.eventId;
          const offers = roll.offers.map((o) => o.offer as ShopCard);
          rowBase = new Map(roll.offers.flatMap((o) => {
            const was = offerBuyStats(run, o.offer as ShopCard), attack = o.attack - was.attack, health = o.health - was.health;
            return attack || health ? [[o.offer.uid, { attack, health }] as const] : [];
          }));
          const show = (): void => { setEotShopRow({ offers, spell: roll.spell as RunState['spell'] }); setEotShopStats(Object.fromEntries(rowBase)); };
          const before = [...(shopRowRef.current?.querySelectorAll<HTMLElement>(':scope > .card[data-uid]') ?? [])].map((el) => el.dataset.uid!);
          if ((recorded?.speed ?? 1) > 2) show();
          else dealRefresh(show, { before, after: [...offers.map((o) => o.uid), ...(roll.spell ? [roll.spell.uid] : [])] });
        }
        if (p.shopFrozen !== frozenShown) {
          frozenShown = p.shopFrozen;
          setEotShopFrozen(frozenShown);
          if (frozenShown && (recorded?.speed ?? 1) <= 2) {
            sfx.freeze();
            const table = canPlayDefs() ? boardArt(true) : null;
            if (table) lightEdge(table, 1, true);
          }
        }
        if (allRefills.length) {
          const key = p.shopRefills.map((r) => r.uid).join(',');
          if (key !== refillKey) {
            refillKey = key;
            setEotRefills(p.shopRefills);
            setEotRefillPending(pendingRefillSlots(allRefills, p.shopRefills));
          }
        }
        if (p.shopStats.size) {
          const shop: Record<string, { attack: number; health: number }> = Object.fromEntries(rowBase);
          for (const [uid, d] of p.shopStats) shop[uid] = { attack: d.attack + (rowBase.get(uid)?.attack ?? 0), health: d.health + (rowBase.get(uid)?.health ?? 0) };
          setEotShopStats(shop);
        }
        // Hand grants (conjures) preview in the hand; board summons (Moira re-firing a summoner) inject onto
        // the board — split by zone so a summon no longer wrongly shows as a hand card.
        lassoGrantedCards = p.grantedCards.map((g) => ({ zone: g.zone, uid: g.uid, cardId: g.cardId }));
        applyEotGrants(); // a lassoed card's preview waits for its beam (see `lassoPendingHandUids`)
        setEotSummons(p.grantedCards.filter((g) => g.zone === 'board').map((g) => ({ uid: g.uid, cardId: g.cardId, index: g.index })));
        setEotKeywords(p.keywordChanges.size ? new Map([...p.keywordChanges].map(([u, s]) => [u, new Set(s)])) : EMPTY_KW);
        setEotTransforms(p.transformedCards.size ? new Map(p.transformedCards) : EMPTY_TRANSFORMS);
        // Shop numbers an End-of-Turn beat moved (R-EOT-ECON-01): the Tier price drops ON its beat, not at commit.
        setEotResources(p.resources.size ? Object.fromEntries(p.resources) : null);
        // Equipment Rune of Amplification Amplified on a delivered beat (R-EOT-AMPLIFY-01): the slot turns blue now.
        setEotAmplified(amplifiedIdsOf(p.counters));
        // A Quest tally an End of Turn beat counted moves ON that beat (R-MINIONQUEST-TALLY-02).
        setEotQuestTally(questTallyDeltasOf(p.counters));
        setEotCastTally(castTallyDeltasOf(p.counters)); // and so do a cast meter's nodes (R-CAST-TALLY-EOT-01)
      },
      onComplete: () => {
        // Same +pad as the legacy path's completion (see EOT_COMBAT_PAD_MS). Once-guarded because the
        // unmount safety net's `finish()` can re-deliver completion while the pad timer is pending.
        // RESERVE the rest of the lasso cascade. Counting beats is not the same as giving them room: without
        // this the commit (and the flip to combat) could land on top of a rope still in the air. Computed
        // ABOVE the once-guard so the completion block below stays contiguous (`reliquaryRibbon.test.ts`
        // source-pins the trackers it advances by slicing from the line under this one).
        const lassoTail = lassoNextLaunchAt > 0
          ? Math.max(0, lassoNextLaunchAt - LASSO_STAGGER_MS + LASSO_CONTACT_MS + 250 - performance.now())
          : 0;
        const pickTail = Math.max(0, pickLandsAt - performance.now()); // …and a card he picked still on its way
        if (eotPadFiredRef.current) return;
        eotPadFiredRef.current = true;
        window.setTimeout(() => {
        const settleEot = (): void => {
        setEotProcUids(new Set());
        setEotPulseUids(new Set());
        setElectrifyUids(new Set());
        endTurnPendingRef.current = false;
        setEndTurnAnimating(false);
        // Dropped in the SAME commit that puts the real cards in hand, or both lists render for a frame.
        setEotGrants([]);
        setEotSummons([]);       // the real summoned cards are on run.board after commit
        setEotKeywords(EMPTY_KW); // the real keywords are on run.board after commit
        setEotTransforms(EMPTY_TRANSFORMS); // the real (transformed) cards are on run.board after commit
        setEotQuestPaid(EMPTY_UIDS);
        setEotEvolveAloft(EMPTY_UIDS);
        setEotQuestTally(EMPTY_QUEST_TALLY); // the real counters are on run.board after commit
        setEotCastTally(EMPTY_QUEST_TALLY);
        eotCancelRef.current = null;
        setEotShopRow(null); // the committed row holds the same offers, by the same uids
        setEotShopFrozen(null);
        if (recorded && !recorded.hold) { setEotConsumedUids(new Set()); setEotRefills(EMPTY_REFILLS); setEotRefillPending(EMPTY_UIDS); recorded.onDone(); return; }
        if (!recorded) commitPresentationAction();
        // The shop-consume crumble + eater-gain hold already played on their beats (the `fodderEaten` presenter);
        // advance both legacy commit-time watchers' refs past the now-committed seq so they don't replay them.
        // Mid-shop consumes (not the authoritative EoT) still animate — those bump the seq outside this path.
        const committedShopEatSeq = useGame.getState().run.shopEatenSeq;
        prevShopEatSeq.current = committedShopEatSeq;
        prevShopEatHoldSeq.current = committedShopEatSeq;
        // The same rule for EVERY legacy per-action FX channel this commit bumps. The beats already presented
        // the Rubies (`rubyPlayed`), the stat climbs and the shop buffs, so the moment-cue runner and the buff
        // tendril watcher must not replay them at the phase flip — the board is still on screen under the
        // combat curtain, and they DID replay (owner 2026-09-01: "kobebes triggers again at the end" — its
        // Echo's Rubies cascading a second time at commit). Mid-shop actions bump these seqs outside this
        // path and still animate exactly as before.
        const committed = useGame.getState().run;
        captureRecruitSeqs(committed, prevRecruitSeqs.current);
        prevFxSeq.current = committed.recruitFxSeq;
        // …and the Echo skulls: every End-of-Turn Echo played its skull on its own beat (`echoFired`), so the
        // per-uid pre-fired set is not enough when one body fires twice (Chronos, or two runes on the same
        // Echo) — the second stamp would still replay at the flip. Advance the stamp tracker like the rest.
        prevShopFxSeq.current = committed.shopFxSeq;
        // R-EOTFX-01 (owner 2026-10-05: "it goes off a second time when it shouldnt"): the rest of the channels
        // End of Turn bumps. Fodder eats (Abyssal Feeder, Feasting Bogrot) crumbled on their `fodderEaten` beat and
        // replayed the whole eat + hold here; Rubies (Kobold Alchemist) cascaded on their beat and the commit
        // re-held every number to roll it a second time; Brunni's Ale bubbled on its `cardGranted` beat.
        // `eotCommitSeqs.test.ts` fails when an End-of-Turn card bumps a channel that is neither listed here
        // nor recorded as safe there.
        prevFodderSeq.current = committed.fodderEatenSeq;
        prevFodderHoldSeq.current = committed.fodderEatenSeq;
        prevRubyLandedSeq.current = committed.rubyLandedFxSeq;
        prevAleSeq.current = committed.aleGrantSeq;
        prevStirSeq.current = committed.shopStirFxSeq ?? 0; // buffs on the Shop's minions left on their beats (R-SHOP-STIR-01)
        setDrakkoSeqSeen(committed.shoutAgainFxSeq ?? 0); // Drakko's repeats played on their beats (R-DRAKKO-BEAT-01)
        setEchoSeqSeen(committed.echoAgainFxSeq ?? 0); // Sylus's repeats played on their beats (R-SYLUS-ECHO-AGAIN-01)
        prevShoutLinkSeq.current = committed.shoutLinkFxSeq; // Dawnclaw / Mykel chains played on their beats (R-SHRIEKER-BEATS-01)
        setEotConsumedUids(new Set());
        setEotRefills(EMPTY_REFILLS); // the committed row holds the same refills, by the same uids
        setEotRefillPending(EMPTY_UIDS);
        };
        // THE WATCH SCREEN (owner 2026-10-15): the resolved state is the watched player's NEXT view, which can trail
        // these beats by a network beat. The lock and the projections hold until it lands (the effect on `run.phase`
        // below), exactly as the player's own commit drops them in one go, and the trackers then advance past ITS
        // seqs, so the beats are not replayed at the flip (R-EOTFX-01). Never a shop shown unlocked in between.
        if (recorded?.hold) {
          const timer = window.setTimeout(() => { const h = eotHeldRef.current; if (h) { eotHeldRef.current = null; h.settle(); } }, EOT_HOLD_SAFETY_MS);
          eotHeldRef.current = { settle: settleEot, timer };
          recorded.onDone();
          return;
        }
        // VERSUS (R-VERSUS-EARLY-EOT-01): this End Turn started when the round closed, while the resolver was still at it.
        // Its commit lands the fight, so the lock and the projections hold (the board exactly as the beats left it) until
        // the fight is in, then settle in one go as usual.
        if (!recorded && holdUntilVersusFight(runRef.current, { type: 'faceOmen' }, settleEot)) return;
        // QUEST: an evolve this End of Turn earned plays on the board first, then the turn commits.
        if (!recorded && prepared) playEotQuestEvolves(prepared.after, settleEot); else settleEot();
        }, EOT_COMBAT_PAD_MS + Math.max(lassoTail, pickTail));
      },
    });

    // CHRONOS DRAWS IN TIME (R-CHRONOS-DRAW-01): each run of his repeats starts its lead-in before the repeat, over what plays before it.
    const eotSpeed = recorded?.speed ?? 1;
    const drawn = withDrawingInTime(player, planEotChannels(timeline.beats), ({ plan }, from) => {
      playDrawingInTime({ chronos: beatEndOf(plan.chronos), repeats: plan.repeats.map((r) => ({ at: r.at, lead: r.lead, minion: r.minion ? beatEndOf(r.minion) : null })), release: plan.release, speed: eotSpeed, from });
    });
    // HYDRASKUS BREATHES (R-FX-HYDRA-BREATH-01): one play for each feast, from his first Demon's bite until after the last one lands.
    const fed = withDeepBreaths(drawn, planFeasts(timeline), (f, late) => {
      playDeepBreaths({ hydraskus: beatEndOf(f.uid), bites: f.bites, speed: eotSpeed, from: late });
    });
    const cancel = runTimeline(fed, { speed: eotSpeed });
    // Unmount safety net (§5.6): cancel the loop and COMMIT — never leave End Turn locked with a prepared
    // action stranded. `finish()` delivers everything remaining, so a skip lands the same state as watching.
    eotCancelRef.current = () => { cancel(); player.finish(); clearDrawingInTime(); clearDeepBreaths(); };
    return true;
  };

  // End Turn → face the Omen. End-of-Turn effects play out *one at a time* on the still-mounted
  // recruit board so the player sees each one fire — and each repeats `chronosRepeats` times when a
  // Chronos is in play (mirrors `applyEndOfTurn`'s per-card-then-repeat order). Each beat flashes the
  // proc flourish under its card plus a tailored effect: Ritualist washes the whole shop purple (it
  // buffs the Fodder there), Combinator electrifies the Mechs it magnetizes onto. Then it faces the
  // Omen. (The effects themselves still *resolve* inside `faceOmen` — this is purely the telegraph.)
  const endTurn = (): void => {
    if (inCombat || endTurnPendingRef.current) return;
    // The gate and the combat board start decoding now, off the main thread, so the swap under the gate never waits on
    // them (decodeAhead.ts, R-PERF-PHASE-ART-HELD-01). A no-op when they are still decoded.
    warmEndTurnArt();
    // VERSUS (2026-10-13): End Turn LOCKS the round on the server; the real End Turn plays once the round's one
    // fight is in (`useVersusRecruit` re-enters here with the gate open), so its commit lands that fight.
    if (versusGate.intercept()) return;
    // TUTORIAL gate: a guided step can block ending the turn (e.g. before a minion is bought). The choreographed
    // End-of-Turn path commits through `commitPresentationAction`, NOT `dispatch` (where the gate normally
    // lives), so check it here at the single End Turn entry — covering both the authoritative and legacy paths.
    const gate = tutorialGateBlocks({ type: 'faceOmen' }, run);
    if (gate.blocked) { if (gate.reason) notifyTutorialGateNudge(gate.reason); return; }
    // GOD MODE (owner 2026-10-08): End Turn first asks which round the opponent board should be from; the pick
    // (`pickGodRound`) fetches + pins a real board and re-enters here with the gate open.
    if (godEndTurnNeedsPick(run, godFoeReadyRef.current)) { if (!godPrompt) setGodPrompt({ busy: false, message: null }); return; }
    // A REFUSED End Turn does nothing at all (owner report 2026-10-29, R-REPEAT-06: "my kringle is buffing 1 by 1 again
    // for some reason, it doesnt happen everytime but it randomly does this"). The store refuses to resolve End of Turn
    // while a Versus match is paused (its 3-2-1 included) or the store's run is not this player's (the replay viewer,
    // the Duos teammate view). The authoritative path below then could not prepare, and this used to FALL BACK to the
    // legacy runner: one 930 ms beat per Kringle tick, a minute of ribbons flying one at a time, with End Turn locked
    // the whole while, and its closing `faceOmen` refused by the same guard anyway. Versus re-asks End Turn once the
    // match can take it (`useVersusRecruit`: the resume effect and its watchdog), and the real path plays it then.
    // Checked BEFORE the Whispers dissipate, so a refused press changes nothing on screen.
    if (CHOREO_EOT && endTurnRefused(useGame.getState())) return;
    // Unused Whispers dissipate now, in parallel with whatever End of Turn plays next (owner 2026-10-14).
    beginWhisperDissipate();
    // CHOREOGRAPHER PR 4: the authoritative path. Resolve End of Turn ONCE, animate the emitted batch through
    // the shared compiler + player, then commit the already-resolved state. With the choreographer on (the default),
    // End of Turn NEVER falls through to the legacy runner below: `playEndOfTurnAuthoritative` can only return false
    // when the store refused to prepare (R-REPEAT-06 above), and a refused End Turn plays nothing. The legacy runner
    // is reachable only through the `ascent.choreo = '0'` rollback valve.
    if (CHOREO_EOT) { playEndOfTurnAuthoritative(); return; }
    const repeats = endOfTurnRepeats(run);
    type Beat = { uid: string; kind: 'combinator' | 'generic'; targets: string[]; completes: boolean; label?: string; gust?: boolean; infuse?: boolean; eotEffect?: string };
    const beats: Beat[] = [];
    for (const card of run.board) {
      const def = CARD_INDEX[card.cardId];
      if (!def?.effects.some((e) => e.on === 'endOfTurn')) continue;
      const kind: Beat['kind'] = card.cardId === 'combinator' ? 'combinator' : 'generic';
      // A cadence End-of-Turn effect (Frontdrake: every `every` turns) only *officially* fires on its due
      // turn — other turns it just ticks toward it (progress → glow only). Non-cadence EOT effects fire
      // every turn (→ pulse every turn). `completes` drives glow-vs-pulse + the trigger sound.
      const cadence = def.effects.find(
        (e) => e.on === 'endOfTurn' && typeof e.params?.every === 'number' && e.params.every > 1,
      );
      const every = (cadence?.params?.every as number | undefined) ?? 1;
      const completes = !cadence || (((card.eotTick ?? 0) + 1) % every === 0);
      // Combinator welds onto 2 *random* friendly Mechs each proc — derive the exact same uids the
      // reducer will (shared seeded picker), so the electrify highlights the Mechs that actually get
      // buffed. Computed per proc (r), since each repeat picks a fresh random pair.
      const slot = run.board.indexOf(card);
      // Fodder/Imp-buffing End-of-Turn effects (Maw's +1/+1, Ritualist's escalating grant) fire the tavern
      // gust ON THEIR BEAT — the faceOmen stamp lands after the phase flips to combat, so the watcher
      // (correctly) skips it; the beat is when the buff visibly happens in the shop.
      const gust = completes && def.effects.some((e) => e.on === 'endOfTurn' && (e.do === 'battlecryBuffFodder' || e.do === 'buffFodderImpsImproving'));
      // Fodder-QUEUEING End-of-Turn effects (Maw's "add a Fodder to your next shop") reach the infusion
      // tendrils on their beat too — same shop-visible timing rationale as the gust.
      const infuse = completes && def.effects.some((e) => e.on === 'endOfTurn' && (e.do === 'addTavernFodder' || e.do === 'addFodderNextShops'));
      // REPEAT PER TICK (owner 2026-09-22): a "give X. Repeat for every Y" card (Mother Moss, Kringle) takes one
      // beat PER TICK — `endOfTurnTicksOf` is the same count `projectEndOfTurnSteps` projects, so the beat list
      // and the projected steps stay aligned 1:1 and each tick's stat roll lands on its own beat.
      const ticks = endOfTurnTicksOf(run, card);
      for (let r = 0; r < repeats; r++) {
        const targets =
          kind === 'combinator' ? magnetizeTargets(run.board, card.uid, 2, run.seed, run.wave, slot, r) : [];
        for (let t = 0; t < ticks; t++) beats.push({ uid: card.uid, kind, targets, completes, gust, infuse });
      }
    }
    // Quest/rune recurring End-of-Turn REWARDS (Rune of Spending, Rune of Action, Echoing Roar, …) fire AFTER
    // the warband's own effects (matching `applyEndOfTurn`) and were previously invisible. Append a beat per
    // (effect × repeat) — the stat climb is auto-derived from the projection diff below, so no source card is
    // needed; the beat just anchors the flourish/label on whatever minion(s) actually gain.
    for (const qb of questEndOfTurnBeats(run)) {
      // `qb.uid` when the reward HAS a source card (Rune of Lasting Cadence: each beat is one minion's Rally,
      // so the proc flourish + pulse belong on that minion). Sourceless rewards keep '' and descend.
      beats.push({ uid: qb.uid ?? '', kind: 'generic', targets: [], completes: true, label: qb.label, eotEffect: qb.effect });
    }
    if (beats.length === 0) {
      dispatch({ type: 'faceOmen' });
      return;
    }
    // Per-proc cumulative stats (aligned 1:1 with `beats`) so the board's numbers visibly climb as each
    // effect fires — then `faceOmen` bakes the same totals in for real. The pre-EoT stats are the floor.
    // `fx` carries each beat's captured buff-others + Fodder consumes (also 1:1 with `beats`) — the real
    // commit lands inside `faceOmen` AFTER the phase flips, so the beats are the only place to show them.
    const { steps, fx: beatFx } = projectEndOfTurnSteps(run);
    const baseStats: Record<string, { attack: number; health: number }> = {};
    for (const c of [...run.board, ...run.hand]) baseStats[c.uid] = { attack: c.attack, health: c.health };
    // Pre-animation cadence tick per uid — the counter projects to baseTick+1 when a card's beat fires
    // (eotTick advances once per turn regardless of Chronos repeats), matching what faceOmen commits.
    const baseTick: Record<string, number> = {};
    for (const c of run.board) baseTick[c.uid] = c.eotTick ?? 0;
    if (heroArmed) armHero(); // a stray armed Hero Power shouldn't fire mid-animation
    if (equipArmed) armEquipment();
    endTurnPendingRef.current = true;
    setEndTurnAnimating(true); // lock the shop / board / hero power while the beats play
    setEotSpells(null);
    setEotShopStats(null); // fresh shop-buff climb for this turn (drained + baked when combat starts)
    const BEAT = 760;
    const GAP = 170;
    // R-REPEAT-06: a repeat chain's ticks (a Kringle's "Repeat for every card played") accelerate and batch on the same
    // schedule the authoritative path uses, instead of one 930 ms beat each. 1:1 with `beats`.
    const pacing = legacyEotRepeatPlan(beats.map((b) => b.uid), BEAT, GAP);
    const playBeat = (i: number): void => {
      if (i >= beats.length) {
        // The whole completion block is DEFERRED by the pad so the previews still drop in the SAME commit
        // `faceOmen` puts the real cards in hand (the two lists would otherwise both render for a frame and
        // the hand would visibly double). The board stays locked through the pad (endTurnAnimating holds).
        window.setTimeout(() => {
          setEotProcUids(new Set());
          setEotPulseUids(new Set());
          setElectrifyUids(new Set());
          endTurnPendingRef.current = false;
          setEndTurnAnimating(false);
          setEotGrants([]);
          dispatch({ type: 'faceOmen' });
        }, EOT_COMBAT_PAD_MS);
        return;
      }
      const b = beats[i]!;
      setEotProcUids(new Set([b.uid]));
      setEotPulseUids(b.completes ? new Set([b.uid]) : new Set()); // pulse only when it officially fires
      // Tick this card's cadence counter up (projected) in lock-step with its beat — so Money Maker /
      // Frontdrake visibly climbs 1/2 → 2/2 as the medallion fires, not a turn later. (No-op for uids
      // without a cadence counter; '' quest beats carry no source card.)
      if (b.uid && baseTick[b.uid] !== undefined) {
        const projected = baseTick[b.uid]! + 1;
        setEotAnimTick((prev) => ({ ...(prev ?? {}), [b.uid]: projected }));
      }
      // Medallion cue: officially firing → the energy-release pulse; progress-only (cadence ticked but
      // didn't fire, e.g. Frontdrake's countdown) → the softer glow cue.
      const accent = pacing[i]?.accent ?? true; // a batched repeat tick lands its stats silently (R-REPEAT-06)
      if (accent) { if (b.completes) sfx.triggerPulse(); else sfx.triggerGlow(); }
      // SPELL POWER — fired from the BEAT, for the same reason as the tendril below: the End-of-Turn commit
      // lands after the phase flips, so the reducer-keyed signal played at Start of Combat instead of on the
      // proc (owner report 2026-07-21 — Aeon Guard). Driving it here puts the flourish on the unit, at its
      // moment, once PER PROC — a Chronos-repeated End of Turn now pops once per beat.
      if (b.uid) {
        const bd = CARD_INDEX[run.board.find((c) => c.uid === b.uid)?.cardId ?? ''];
        const gold = run.board.find((c) => c.uid === b.uid)?.golden ? 2 : 1;
        // SPELL POWER raised on this beat. Driven by the PROJECTION's measured delta, not by matching a
        // factory id: this used to test `eff.do === 'battlecryBuffSpellPower'`, which is Aeon Guard's factory
        // and nobody else's — so Void Curator, which raises the same channel through
        // `endOfTurnBuffSpellsAndImps`, played no cue at all (owner report 2026-07-28). Reading the delta means
        // any card that moves spell power at End of Turn animates, including ones not written yet.
        //
        // Still beat-driven rather than state-driven: `faceOmen` commits after every beat has played and flips
        // the phase as it lands, so a state-driven cue arrives at Start of Combat instead of on the proc.
        const spGain = beatFx[i]?.spellPower;
        if (spGain) {
          gainEotSpells(spGain.attack, spGain.health);
          fireSpellBuff(spGain, { hand: run.hand, by: b.uid, ...(beatFx[i]?.casts?.some((c) => c.spellId === QUICK_STUDY) ? { study: {} } : {}) });
        }
        // IMP AURA washed on this beat (Void Curator). The action-level wash watcher is gated on the run still
        // being in recruit AFTER the action, and End of Turn flips to combat — so an End-of-Turn imp buff never
        // washed. The board is still on screen during the beats, so it plays here.
        if (beatFx[i]?.impAura) fireAuraWave('demon', b.uid);
        // RUBY strength raised at End of Turn — same beat-driven treatment, so it's already wired for whenever
        // a card grants it on an End of Turn (no shipped card does today; `rubyStatGain` is Shout/cast-only).
        for (const eff of bd?.effects ?? []) {
          if (eff.on !== 'endOfTurn' || eff.do !== 'rubyStatGain') continue;
          const gA = Number(eff.params?.attack ?? 0) * gold;
          const gH = Number(eff.params?.health ?? 0) * gold;
          if (gA <= 0 && gH <= 0) continue;
          const el = document.querySelector(`[data-uid="${b.uid}"]`);
          if (!el) continue;
          const r = el.getBoundingClientRect();
          const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
          playRubyBuffFx(cx, cy - r.height * 0.3, gA, gH, { x: cx, y: cy, uid: b.uid });
          floatRubyPowerNumber(cx, cy - r.height * 0.3, gA, gH);
          fireHandBuffOnHandRubies(run.hand);
        }
      }
      // QUEST TENDRIL — fired from the BEAT, not from reducer state. The End-of-Turn commit (`faceOmen`)
      // lands only after every beat has played and the phase has flipped, so a reducer-driven signal arrives
      // when the board is already gone — which is why this never showed at End of Turn while ▶ Test worked
      // (owner report 2026-07-21). Driving it here also gives the per-proc timing: one ribbon per beat.
      if (b.eotEffect) {
        // Resolve the unit this reward hits, mirroring `runRecurringEndOfTurn`'s pick.
        const targetUid = b.eotEffect === 'triggerLeftmostShout'
          ? run.board.find((c) => { const d = CARD_INDEX[c.cardId]; return !!d && d.effects.some((e) => e.on === 'onPlay'); })?.uid
          : b.eotEffect === 'triggerLeftmostEcho'
            ? run.board.find((c) => CARD_INDEX[c.cardId]?.effects.some(isEchoEffect))?.uid
            : undefined;
        const nodeEl = document.querySelector(`.questbadges [data-eot-effect="${b.eotEffect}"]`)
          ?? document.querySelector(`.statusbar .heropowerbtn[data-eot-effect="${b.eotEffect}"]`); // the hero-slot rune (R-RUNESLOT-01)
        const unitEl = targetUid ? document.querySelector(`[data-uid="${targetUid}"]`) : null;
        if (nodeEl && unitEl) {
          const nr = nodeEl.getBoundingClientRect();
          const ur = unitEl.getBoundingClientRect();
          playRuneBuffTrail(
            { x: nr.left + nr.width / 2, y: nr.top + nr.height / 2 },
            { x: ur.left + ur.width / 2, y: ur.top + ur.height / 2 },
            { uids: { source: null, target: targetUid }, rune: b.label ? runeIdForBuffLabel(b.label) : null },
          );
        }
      }
      // `b.gust` still rides the beat (Maw / Ritualist) but has no effect authored since the buff gust was
      // removed 2026-08-17. Left in place so a replacement needs no re-plumbing.
      if (b.infuse && b.uid) fireFodderInfusion(b.uid); // Maw: send-Fodder tendrils reach the shop on the beat
      if (b.kind === 'combinator') setElectrifyUids(new Set(b.targets));
      // This beat's captured FX from the projection: buff-others tendril/descend out of the firing card
      // (incl. a Hunter reacting to the beat's Attack gain), and Fodder consumes (Abyssal Feeder /
      // Feasting Bogrot) as the full ghost-crumble eat choreography.
      const bfx = beatFx[i];
      if (bfx) {
        // Itemized per-z rewards land one WAVE per step (every eligible minion inside a wave fires
        // together), paced by the ✨ Buff FX tuner's minimum wave gap rather than beat ÷ event-count —
        // the old formula compressed a big board into an unreadable smear (owner 2026-07-18).
        if (bfx.buffFx.length > 0 && accent) {
          // Targets that took a RUBY this beat get the gem cascade below instead of the generic descend —
          // the same "authored replaces stock" rule the shop's `rubyOwned` filter applies (owner 2026-08-12).
          const rubied = new Set((bfx.ruby ?? []).map((l) => l.uid));
          const evts = rubied.size > 0 ? bfx.buffFx.filter((e) => !rubied.has(e.targetUid)) : bfx.buffFx;
          if (evts.length > 0) {
            const waveCount = new Set(evts.map((e, k) => e.fxWave ?? -1 - k)).size;
            replayBuffFxEvents(evts, waveGapFor(Math.min(waveCount, getBuffFxConfig().waveMaxCount)), 0, !!bfx?.impAura);
          }
        }
        if (bfx.eaten.length > 0) playFodderEat(bfx.eaten);
        // Cards this beat grants to hand arrive ON the beat — each coalesces beside the pulse that produced
        // it, instead of the whole turn's batch materialising at once when `faceOmen` finally commits.
        // LEGACY PATH ONLY (`ascent.choreo = '0'`). All of a Rope Wrangler's casts land in ONE projection beat
        // here, so the cascade is staggered by hand at the owner's 300 ms — the same floor the authoritative
        // path applies to its own deliveries. The stolen cards' previews are pulled out of this beat's grants
        // and re-added as each beam lands, so the Shop card and the hand copy still move together.
        const steals = bfx.steals ?? [];
        const grants = [...bfx.handGrants];
        for (const ev of steals) { const k = grants.indexOf(ev.offer.cardId); if (k >= 0) grants.splice(k, 1); }
        if (grants.length > 0) setEotGrants((g) => [...g, ...grants]);
        const stealSchedule = lassoBeamSchedule(steals.length);
        steals.forEach((ev, k) => {
          const { launchAt, contactAt } = stealSchedule[k]!;
          // Tracked for the unmount hatch — see the note on the authoritative path above.
          trackLassoBeatTimer(window.setTimeout(() => fireLassoBeam(ev, k), launchAt));
          trackLassoBeatTimer(window.setTimeout(() => {
            setEotConsumedUids((s2) => new Set([...s2, ev.offer.uid]));
            setEotGrants((g) => [...g, ev.offer.cardId]);
          }, contactAt));
        });
        // Spells this beat's rune / minion cast (Rope Wrangler's Lasso, Rune of Recurrence) — the cast preview
        // above the caster, on the beat, while the board is still on screen (owner ask 2026-09-23).
        playRecordedCastFx(bfx.casts); // each cast's own spell effect (Growth's `growth-effect`), on the beat
        for (const c of bfx.casts ?? []) fireCastPreviewAt(c.source, c.spellId);
        // Auto-welds on this beat (Combinator / Cling Drones / Money Bots) — ring each host as it fuses.
        fireWeldFxBatch(bfx.welds, 'auto');
        // Shop offers this beat grew (a Moira re-firing Market Tormentor's Shout at End of Turn; Soul Defiler's
        // buy-bonus) — a green burst + "+A/+H" float on each, so the shop buff plays out while the shop is still
        // on screen instead of landing silently after the phase flips to combat (owner report 2026-08-11).
        if (bfx.shopBuff?.length) {
          // Tick the DISPLAYED shop-offer stats up on THIS beat (accumulated across beats), so the number climbs
          // in real time as the Shout re-fires — not just a float over a static number (owner ask 2026-08-12).
          setEotShopStats((prev) => {
            const next = { ...(prev ?? {}) };
            for (const sb of bfx.shopBuff!) {
              const cur = next[sb.uid] ?? { attack: 0, health: 0 };
              next[sb.uid] = { attack: cur.attack + sb.attack, health: cur.health + sb.health };
            }
            return next;
          });
          // The stat change creates an intrinsic "hold" (Card shows the OLD number until a roll/FX drains it).
          // Board minions' holds drain via their buff-FX descend; a shop offer has none, so its hold would sit
          // through the whole animation and the number would appear to change only after End of Turn (owner
          // report 2026-08-12). Release the hold once the new stats have committed (double rAF: after the render
          // + the layout effect that CREATES the hold), so the printed number lands on the beat under the float.
          const buffedUidList = bfx.shopBuff.map((sb) => sb.uid);
          requestAnimationFrame(() => requestAnimationFrame(() => { for (const u of buffedUidList) releaseStat(u); }));
          for (const sb of bfx.shopBuff) {
            const el = document.querySelector(`[data-zone="tavern"] .card[data-uid="${sb.uid}"]`);
            if (!el) continue;
            const r = el.getBoundingClientRect();
            const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
            pixiFx.spellPower(cx, cy, getSpellPowerFxConfig());
            floatSpellPowerNumber(cx, cy - r.height * 0.3, sb.attack, sb.health);
          }
        }
        // RUBIES this beat played onto board minions (Rune of the Lapidary) — fire the SAME bound gem cascade
        // the shop plays, ON the beat: the reducer-keyed cue only advances when `faceOmen` commits, after the
        // phase has flipped and the board elements are gone (owner report 2026-08-12). The board is still on
        // screen during the beats, so this is where the gems can land.
        if (bfx.ruby?.length) {
          runRecruitMomentCues(
            { kind: 'rubyLanded', recipients: bfx.ruby.map((l) => ({ uid: l.uid, count: l.count })) },
            {
              cardIdOf: (uid) => runRef.current.board.find((c) => c.uid === uid)?.cardId ?? null,
              measure: (uid) => {
                const el = document.querySelector<HTMLElement>(`[data-uid="${uid}"]`);
                return el ? restingCenterOf(el) : null;
              },
              onLand: () => sfx.gemApply(),
            },
          );
        }
        // RUNE-BUFF-UNIT this beat (Spending, Action, Lassoing, …): the sparkle on each minion a rune buffed
        // at End of Turn, on the beat — like the gems, the action-level cue can't (the board is gone once
        // `faceOmen` commits). `bfx.runeBuffUnits` is the sim's per-beat source-label diff.
        if (bfx.runeBuffUnits?.length && canPlayDefs()) {
          for (const uid of bfx.runeBuffUnits) {
            const el = document.querySelector<HTMLElement>(`[data-uid="${uid}"]`);
            const at = el ? restingCenterOf(el) : null;
            if (at) playRuneBuffUnit(uid, at, b.label ? runeIdForBuffLabel(b.label) : null);
          }
        }
        // The RUN-WIDE shop buff this beat produced (Soul Defiler, Display Curator) — the shop-wide aura, on
        // the beat, for the same reason the gems are here: the action-level cue only advances once `faceOmen`
        // commits, by which time the phase has flipped and the shop is gone. `shopBuffAll` is the
        // `tavernBuyBonus` delta specifically, so a Moira-re-fired Market Tormentor growing ONE offer keeps
        // its per-offer float above and does not summon the whole-shop aura.
        if (bfx.shopBuffAll) {
          runRecruitMomentCues(
            {
              kind: 'shopBuffAll',
              recipients: runRef.current.shop.map((o) => ({ uid: o.uid, count: 1 })),
              attack: bfx.shopBuffAll.attack,
              health: bfx.shopBuffAll.health,
              ...(bfx.shopBuffAll.sourceCardId ? { sourceCardId: bfx.shopBuffAll.sourceCardId } : {}),
            },
            {
              cardIdOf: () => bfx.shopBuffAll?.sourceCardId ?? null, // the card that raised the channel, when the beat names one
              measure: (uid) => {
                const el = document.querySelector<HTMLElement>(`[data-uid="${uid}"]`);
                return el ? restingCenterOf(el) : null;
              },
            },
          );
        }
      }
      // Tick the affected minions' stats up to this proc's values + flash whoever just gained.
      const cur = steps[i];
      if (cur) {
        // Withhold the eaters' gains for THIS raise, drained by the layout effect that watches
        // `eotAnimStats` — see `pendingFodderHolds`. Inside the `if (cur)` deliberately: with no raise there
        // is nothing to withhold, and a hold stashed against a raise that never comes would be applied by
        // whatever beat raised next, against a number it has nothing to do with.
        if (bfx && bfx.eaten.length > 0) pendingFodderHolds.current = fodderGainHolds(bfx.eaten);
        setEotAnimStats(cur);
      }
      // End-of-turn cue: every proc plays the glow sound. For a glow-only beat this is the SAME sound the
      // medallion cue above just fired for the same card — the built-in dedup collapses them to one play.
      if (accent) sfx.triggerGlow();
      // A beat that threw lassos RESERVES the time its cascade needs — counting beats is not the same as
      // giving them room (the choreography rule), and five casts at 300 ms overrun a 760 ms beat by half.
      // A paced repeat tick holds only its slot (R-REPEAT-06); a tick that shares its slot with the next plays it at once.
      const pace = pacing[i];
      const lasso = lassoCascadeMs(bfx?.steals?.length ?? 0);
      const beatMs = Math.max(pace?.holdMs ?? BEAT, lasso, bfx?.eaten.length ? SHARD.hit : 0);
      const gapMs = pace?.gapMs ?? GAP;
      if (beatMs + gapMs <= 0) { playBeat(i + 1); return; }
      window.setTimeout(() => {
        setEotProcUids(new Set());
        setEotPulseUids(new Set());
        setElectrifyUids(new Set());
        window.setTimeout(() => playBeat(i + 1), gapMs);
      }, beatMs);
    };
    playBeat(0);
  };
  /** `endTurn` closes over most of this component and is rebuilt every render; the memoized shop controls take
   *  this stable wrapper instead, which always calls the LATEST one (a ref, the `runRef` pattern). */
  const endTurnRef = useRef(endTurn);
  endTurnRef.current = endTurn;
  const endTurnStable = useCallback((): void => { endTurnRef.current(); }, []);
  // VERSUS (2026-10-13): End Turn locks the round; the shared server deadline drives the clock; the real End Turn
  // re-enters `endTurn` once the round's one fight is committed. Inert outside Versus.
  const versusGate = useVersusRecruit(run, endTurnStable, endCombat, screenId);
  // GOD MODE (owner 2026-10-08): End Turn asks for the opponent's round first; a pick fetches + pins a real board,
  // then re-enters endTurn with the gate open. Double-pick guard: the prompt's buttons are disabled while `busy`,
  // and a board that arrives after the shop moved on (phase / round changed) is dropped, never pinned.
  const [godPrompt, setGodPrompt] = useSwapState<GodPromptState>(null, swapped);
  const godFoeReadyRef = useRef(false);
  const pickGodRound = useCallback(async (round: number): Promise<void> => {
    await runGodPick(round, {
      getRun: () => useGame.getState().run,
      setRun: (r) => useGame.setState({ run: r }),
      findBoard: (r, setId) => findGodBoard(r, setId, liveGodBoardDeps()),
      setId: (r) => r.setId ?? activeSet().id,
      setPrompt: setGodPrompt,
      remember: (r) => { try { localStorage.setItem(GOD_ROUND_KEY, String(r)); } catch { /* ignore */ } },
      fight: () => { godFoeReadyRef.current = true; try { endTurnRef.current(); } finally { godFoeReadyRef.current = false; } },
    });
  }, []);
  const closeGodPrompt = useCallback((): void => { setGodPrompt((p) => (p?.busy ? p : null)); }, []);
  /* REPLAY VIEWER: play a RECORDED End of Turn when the replay player asks (owner report 2026-10-02: "when
     watching this back, the end of turn with lasting cadence etc wasnt showing any animation or beats at all").
     The cue carries the batch the live End Turn played (`CombatFrame.eot`); it runs through the SAME compiler,
     timeline player and presenters as a live End Turn, over the shop frame on screen, and completion stamps
     `replayEotDone` instead of committing. Keyed, so a cue is played once, and a completion that lands after a
     seek or an exit (the cue has moved on) is ignored. */
  const replayEotCue = useGame((st) => st.replayEotCue);
  const replayEotPlayedRef = useRef(0);
  // A held WATCH SCREEN End of Turn settles the moment the watched run leaves the shop (its fight has landed). In the
  // store's own notification, BEFORE the render, as the player's commit does: the per-action FX watchers must see the
  // trackers already advanced past the new view's seqs, or they would park the beats' buffs and replay them later.
  useEffect(() => useGame.subscribe((st) => {
    const h = eotHeldRef.current;
    if (!h || st.run.phase === 'recruit') return;
    eotHeldRef.current = null;
    window.clearTimeout(h.timer);
    h.settle();
  }), []);
  useEffect(() => {
    if (!replayEotCue || replayEotCue.key === replayEotPlayedRef.current) return;
    replayEotPlayedRef.current = replayEotCue.key;
    const key = replayEotCue.key;
    const onDone = (): void => {
      if (useGame.getState().replayEotCue?.key === key) useGame.setState({ replayEotDone: key });
    };
    if (!inCombat && !endTurnPendingRef.current) beginWhisperDissipate(); // the replay's End Turn dissipates its Whispers too
    const ok = !inCombat && !endTurnPendingRef.current && playEndOfTurnAuthoritative({
      batch: replayEotCue.eot.batch,
      lassoFx: replayEotCue.eot.lassoFx ?? [],
      speed: replayEotCue.speed,
      ...(replayEotCue.hold ? { hold: true } : {}),
      onDone,
    });
    if (!ok) onDone(); // nothing playable here: never hold the replay on a beat that cannot run
    // Keyed on the cue alone: the End-of-Turn player closure is rebuilt every render and read fresh here.
  }, [replayEotCue]);
  // Spark on a targeted minion's card centre (falls back to the drop point).
  const sparkAtUid = (uid: string, fx: number, fy: number): void => {
    const el = document.querySelector(`[data-zone="warband"] .row .card[data-uid="${uid}"]`);
    if (el) {
      const r = el.getBoundingClientRect();
      fireSpark(r.left + r.width / 2, r.top + r.height / 2);
    } else fireSpark(fx, fy);
  };
  // Yazzus replays the cast: fire the spell's spark once per resolution (2× / 3× when golden — AIMED
  // spells only, matching `spellCasts`), staggered, so a doubled cast visibly procs more than once.
  const castSparks = (fn: () => void, cardId: string, card?: Parameters<typeof spellCasts>[2]): void => {
    const def = CARD_INDEX[cardId];
    // `card` = the HAND instance just cast (read before the dispatch removed it), so a per-card multiplier (a
    // Rounded Spellbook copy that casts twice, Ancient of Time × Hunch) gets one burst per cast.
    const n = def ? ownCastCount(useGame.getState().run, def, card) : 1;
    fn();
    // A Shop spell's repeats land as its copies touch down (`multicast/dropDraw`); a Ruby or a Gift has no copy.
    const dropped = !!def && !def.ruby && !def.gift;
    for (let i = 1; i < n; i++) window.setTimeout(fn, recastLandMs(i, dropped));
  };

  // EDWARD KEG-HANDS watching an Ale: his card plays its "On Watcher" binding (`keghands-watcher-pulse`) as the
  // Ale is cast, so his doubling reads on him (owner ask 2026-11-04). Not bound / defs off: nothing plays.
  const fireAleWatchers = (cardId: string): void => {
    if (!canPlayDefs()) return;
    for (const uid of aleWatcherUids(cardId, useGame.getState().run.board)) {
      const b = bindingFor(ALE_WATCHER_ID, 'watcher');
      const el = b ? document.querySelector<HTMLElement>(`[data-zone="warband"] .row .card[data-uid="${uid}"]`) : null;
      const c = el ? restingCenterOf(el) : null;
      if (b && c) playDef(b.def, { source: c, target: c }, { uids: { source: uid, target: uid }, gain: b.gain });
    }
  };

  // EPIC multipliers (Drakko, Sylus, Chronos, Yazzus, Uron, Zyff, Elderhorn, Orivax, Attachment Conductor): each one
  // the engine stamped as adding fires this action plays its On Watcher binding on its card, once per action
  // (R-FX-EPIC-FIRE-01). Not bound / defs off: nothing plays.
  const fireEpicWatchers = (uids: readonly string[]): void => {
    if (!canPlayDefs()) return;
    for (const uid of new Set(uids)) {
      const card = useGame.getState().run.board.find((c) => c.uid === uid);
      if (card?.cardId === DRAKKO_ID || card?.cardId === SYLUS_ID) continue; // each shows himself on every repeat instead (R-DRAKKO-BEAT-01, R-SYLUS-ECHO-AGAIN-01)
      const b = card ? bindingFor(card.cardId, 'watcher') : null;
      const el = b ? document.querySelector<HTMLElement>(`[data-zone="warband"] .row .card[data-uid="${uid}"]`) : null;
      const c = el ? restingCenterOf(el) : null;
      if (b && c) for (const id of bindingDefIds(b)) playDef(id, { source: c, target: c }, { uids: { source: uid, target: uid }, gain: b.gain });
    }
  };

  // A tavern spell cast plays its AUTHORED def from the release point (the `cursor` anchor) when one is bound,
  // and SUPPRESSES the generic spark for it — the same "authored replaces stock" rule the buff/Karwind paths
  // follow. Unbound spells keep today's spark (Yazzus re-fire included). A BUFF ale (Champion's/Defensive/
  // Bloody) additionally carries the minions it buffed THIS action as trail targets, so the def fans out
  // cursor→minion instead of firing once at the point, and claims them for the buff-FX suppression filter
  // (Step 4 below) so the generic tendril pop doesn't ALSO play on top of the authored trail.
  /** Your own Front to Back (R-FX-FRONT-TO-BACK-01): one book on each minion it buffed, one clap for each time it was cast. False: undrawn. */
  const castBook = (cardId: string, card?: Parameters<typeof spellCasts>[2]): boolean => {
    if (!isFrontToBack(cardId) || !canBook()) return false;
    const st = useGame.getState().run, def = CARD_INDEX[cardId], mine = new Map<string, { attack: number; health: number }[]>();
    for (const e of st.recruitBuffFx) {
      if (e.kind !== 'spell' || e.sourceRuneId || e.castByUid || e.fromHeroPower || e.fromRune || e.overflow?.rune) continue;
      mine.set(e.targetUid, [...(mine.get(e.targetUid) ?? []), { attack: Math.max(0, e.attack), health: Math.max(0, e.health) }]);
    }
    const drawn = new Set<string>();
    for (const [uid, got] of mine) {
      const at = clapBook(findEl(uid), gainsOf(got.map((g) => g.attack + g.health), def ? ownCastCount(st, def, card) : 1), { held: heldBooks });
      if (!at) continue;
      drawn.add(uid);
      const last = at[at.length - 1]! - at[0]!;
      holdStat(uid, { attack: got.reduce((n, g) => n + g.attack, 0), health: got.reduce((n, g) => n + g.health, 0) }, { origin: 'cue', startAt: at[0]!, ...(last > 0 ? { rollMs: last + 120 } : {}) });
    }
    if (drawn.size > 0) spellCastOwnedRef.current = { seq: st.recruitFxSeq, uids: drawn };
    return drawn.size > 0;
  };
  /** Your own Defensive Ale (R-FX-DEFENSIVE-ALE-01): out of the froth where you let go, a shield to each minion a cast buffed. False: undrawn. */
  const pourShields = (pt: { x: number; y: number }, hits: RunState['recruitBuffFx'], casts: number): boolean => {
    if (!canShield()) return false;
    const seq = useGame.getState().run.recruitFxSeq, landed = new Map<string, ShieldHit[]>();
    if (hits.length === 0) { pourAlone(pt); return true; }
    splitCasts(hits, casts, (e) => e.targetUid).forEach((cast, k) => {
      const wait = recastLandMs(k, true), pour = (): void => { for (const e of cast) flyShields({ key: `hand:${seq}:${k}`, from: pt }, findEl(e.targetUid)); };
      for (const e of cast) landed.set(e.targetUid, [...(landed.get(e.targetUid) ?? []), { at: wait + SHIELD.hit, gain: { attack: Math.max(0, e.attack), health: Math.max(0, e.health) } }]);
      if (wait > 0) shopFxLater(pour, wait); else pour();
    });
    for (const [uid, at] of landed) landWithShields(uid, at);
    return true;
  };
  /** REINFORCING ALE (R-FX-REINFORCING-ALE-01): one fist at `at` for each cast in `gave`, spaced as every repeat is, and the cards it put
   *  in the hand jump up from under it. False when it cannot be drawn: the plain cast plays, and the cards form in the hand. */
  const castFist = (at: { x: number; y: number }, gave: readonly AleRecruitFx[]): boolean => {
    if (gave.length === 0 || !canFist()) return false;
    fireAleWatchers(ALE_ID);
    const held = new Set(useGame.getState().run.hand.map((c) => c.uid));
    gave.forEach((g, i) => { slam(at, g.uids.filter((u) => held.has(u)).map(shopKey), { delayMs: i > 0 ? recastLandMs(i, true) : 0 }); });
    return true;
  };
  const fireSpellCastFx = (cardId: string, pt: { x: number; y: number }, card?: Parameters<typeof spellCasts>[2], fromHand = false, aim?: string, chosen?: { spent?: LookEnd | null }): void => {
    fireAleWatchers(cardId);
    if (cardId === QUICK_STUDY && canSpellEdge()) return; // the card itself burns (R-FX-QUICK-STUDY-01)
    if (cardId === LANTERN_ID && canLantern()) return; // …and this one folds into its own flame (R-FX-LANTERN-SOULS-01)
    if (!bindingFor(cardId, 'spellCast')) { castSparks(() => fireSpark(pt.x, pt.y), cardId, card); return; }
    const st = useGame.getState().run;
    const def = CARD_INDEX[cardId];
    // The minions this cast buffed THIS action are the trail targets (leftmost / 3 randoms); distinct uids.
    // SPELL-kind entries only (the sourceless capture the cast itself runs under): a minion REACTING to the
    // cast — Kneel gaining Health because a Dwarf the Ale lifted gained Attack — records a `minion`-kind
    // self-buff in the same action, and sweeping that in made the Ale's trail land on Kneel and suppressed
    // his own self-buff cue (owner report 2026-09-09).
    // A RUNE'S cast in the same action (Rune of Might answering this cast) is not this cast's: it plays from its
    // own rune node (`sourceRuneId`), so it neither joins this volley nor gets claimed out of the buff replay.
    // A MINION'S cast in the same action (`castByUid`: a Sporebat re-casting it) is the minion's, likewise.
    // A HERO POWER's grant the cast set off (`fromHeroPower`, Hunch × Bonds) is not the cast's own: it plays its tendril.
    const spellHits = st.recruitBuffFx.filter((e) => e.kind === 'spell' && !e.sourceRuneId && !e.castByUid && !e.fromHeroPower && !e.fromRune && !e.overflow?.rune);
    const targets = Array.from(new Set(spellHits.map((e) => e.targetUid)));
    // A picked option turns to light in the middle of the screen: its buffs keep their own effect on the minions.
    if (targets.length > 0 && !chosen) spellCastOwnedRef.current = { seq: st.recruitFxSeq, uids: new Set(targets) };
    // `count` is how many BUFFS landed on that body this action, not just that it was hit — a multicast spell
    // buffs the same minion once per resolution, so the count IS the cast count for a `buffedOn` def (owner
    // 2026-09-01). The ale volley ignores counts and fires once per distinct uid, exactly as before.
    const hits = new Map<string, number>();
    for (const e of spellHits) hits.set(e.targetUid, (hits.get(e.targetUid) ?? 0) + 1);
    const recipients = targets.map((uid) => ({ uid, count: hits.get(uid) ?? 1 }));
    // BLOODY ALE: a sword over each minion a cast buffed, and its Attack goes up as the sword lands (R-FX-BLOODY-ALE-01).
    if (isBloodyAle(cardId) && canSword()) {
      for (const [uid, c] of comingOf(spellHits, def ? ownCastCount(st, def, card) : 1)) {
        const lands = raiseSword(findEl(uid), { from: pt, at: c.at });
        if (lands) landWithSwords(uid, lands.map((at, k) => ({ at, gain: c.gains[k]! })));
      }
      return;
    }
    if (isDefensiveAle(cardId) && pourShields(pt, spellHits, def ? ownCastCount(st, def, card) : 1)) return;
    // DRAGONFLAME: each number starts up as the first breath passes and keeps climbing while more follow. Great Pot's and Runebind's wait
    // for their own light to land (R-FX-SPELL-LOOKS-01).
    const hitAt = cardId === 'sp_dragonflame' ? BREATH.land : SPELL_HIT[cardId];
    if (hitAt) {
      for (const r of recipients) {
        const mine = spellHits.filter((e) => e.targetUid === r.uid);
        holdStat(r.uid, { attack: mine.reduce((n, e) => n + Math.max(0, e.attack), 0), health: mine.reduce((n, e) => n + Math.max(0, e.health), 0) },
          { origin: 'cue', startAt: hitAt, ...(r.count > 1 ? { rollMs: recastLandMs(r.count - 1, true) } : {}) /* the last cast lands with its drop (R-FX-MULTICAST-DROP-01) */ });
      }
    }
    // WAKING RIFT: each number starts up as its blue star lands and reaches the full value with the gold one.
    if (cardId === 'sparkplug') {
      for (const r of recipients) {
        const mine = spellHits.filter((e) => e.targetUid === r.uid);
        holdStat(r.uid, { attack: mine.reduce((n, e) => n + Math.max(0, e.attack), 0), health: mine.reduce((n, e) => n + Math.max(0, e.health), 0) },
          { origin: 'cue', startAt: STAR_HOLD_MS, rollMs: STAR.again + 40 });
      }
    }
    // CHAMPION'S ALE: the arrow raises the minion, once for each cast, and its number goes up as it lands (R-FX-CHAMPION-ALE-01).
    if (isChampionsAle(cardId) && recipients.length > 0) {
      const drawn = recipients.filter((r) => {
        const mine = spellHits.filter((e) => e.targetUid === r.uid);
        const at = riseCard(findEl(r.uid), { from: pt, at: castStarts(Math.max(r.count, targets.length === 1 && def ? ownCastCount(st, def, card) : 1), true) });
        if (!at) return false;
        const last = at[at.length - 1]! - at[0]!;
        holdStat(r.uid, { attack: mine.reduce((n, e) => n + Math.max(0, e.attack), 0), health: mine.reduce((n, e) => n + Math.max(0, e.health), 0) },
          { origin: 'cue', startAt: at[0]!, rollMs: last + KNOCK_MS });
        return true;
      });
      if (drawn.length > 0) return;
    }
    // GROWTH: each number goes up as its seeds land, and keeps climbing while more casts follow (R-GROWTH-SEEDS-01).
    if (isGrowth(cardId)) {
      for (const r of recipients) {
        const mine = spellHits.filter((e) => e.targetUid === r.uid);
        holdStat(r.uid, { attack: mine.reduce((n, e) => n + Math.max(0, e.attack), 0), health: mine.reduce((n, e) => n + Math.max(0, e.health), 0) },
          { origin: 'cue', startAt: SEED_HOLD_MS, ...(r.count > 1 ? { rollMs: recastLandMs(r.count - 1, true) } : {}) /* the last cast lands with its drop (R-FX-MULTICAST-DROP-01) */ });
      }
    }
    const ctx = {
      cardIdOf: (uid: string) => runRef.current.board.find((c) => c.uid === uid)?.cardId ?? null,
      measure: (uid: string) => { const el = document.querySelector<HTMLElement>(`[data-uid="${uid}"]`); return el ? restingCenterOf(el) : null; },
    };
    // Base volley: from the cursor (release point).
    // The RESOLUTION COUNT rides along, so an authored def procs once per cast exactly as the generic spark
    // does (`castSparks` above). Read from the run BEFORE this action's bookkeeping cleared its one-shot
    // freebies would be wrong — this runs after the dispatch, and `spellCastCount` is the same read the
    // spark path makes at the same moment, so the two agree by construction.
    const casts = def ? ownCastCount(st, def, card) : 1;
    // GOLDEN ALE (R-FX-GOLDEN-ALE-01): a coin for every Gold. From hand, Edward's x2 / x3 is in it, and the counter counts them in; under
    // rapid input it shows the truth at once, like every withheld number.
    let coins: CoinPay | undefined;
    if (isGoldenAle(cardId)) {
      const gold = printedGold(cardId) * (fromHand ? aleHandMagnitude(st, cardId) : 1), held = fromHand && canCoins() && !shopInputRapid();
      if (held) holdGold(st.embers, gold * casts);
      coins = { gold, held };
    }
    const spent = chosen ? chosen.spent : fromHand ? dropRectsRef.current.spent : null;
    runRecruitMomentCues({ ...spellCastMoment(cardId, pt, recipients, casts, coins), ...(aim ? { aim } : spent ? { spent } : {}) }, ctx);
    // (Edward Keg-hands' echo volley lived here until 2026-11-14: he made Ales cast extra times, so the deduped fan-out
    // was re-fired from his card per extra cast. He now multiplies an Ale's numbers on ONE cast (R-EDWARD-01), so there
    // is no repeat to show; his own On Watcher pulse still plays, `fireAleWatchers`.)
  };

  // A puff of dry-dirt dust ringing a card that just landed on / moved across the board. We wait for the
  // GSAP Flip (0.18s) to settle, then measure the card's *landed* rect by uid — so the dust follows where
  // the card actually ends up (e.g. snapping back to the middle), not where it was dropped.
  //
  // The landed card is NOT raised (R-PRESENT-HAND-OVER-BOARD-01, owner 2026-11-01: "the card art in hand should be
  // on top of the minion on board here"). It used to get an inline `z-index: 111` for 850 ms so the dust would tuck
  // behind it, on the belief that `.app` is not a stacking context. It is (`.app { z-index: 1 }`), so at rest the
  // raise never beat `.pixifx` (the dust always painted over the card anyway) and only lifted the card over the hand
  // zone (z25). Worse, hovering a hand card DISSOLVES `.app` (the hand-hover rule in styles.css), and then the z111
  // card outranked the lifted hand card (zone z70): play a minion, lift the next hand card, and the new minion's
  // badges and tier banner painted across its top edge. The dust itself draws on the canvas BEHIND the cards (the def's
  // `slot: 'under'`, owner 2026-12-31), so nothing has to be raised and no hole is cut in it for the card.
  const puffOnBoard = (uid: string): void => {
    // Next frame, not after the Flip settles (a 200 ms wait read as the dust arriving late, owner 2026-12-02):
    // the card is mounted by then, and its RESTING slot comes from layout (`restingCenterOf`, transform-immune),
    // so the dust lands where the card ends up even while the slide is still running.
    requestAnimationFrame(() => {
      const el = document.querySelector<HTMLElement>(`[data-zone="warband"] .row.warband .card[data-uid="${uid}"]`);
      const c = el && (leftSpotOf(uid, el) ?? restingCenterOf(el)); // picked up again already: the dust still rises where it came down
      if (!el || !c) return;
      // The authored `landing-dust` def: sized to this card (`scale`, from the layout width so a mid-slide
      // transform can't shrink it) and +50% denser here than the combat-summon poof (`intensity`).
      playDef('landing-dust', { source: c, target: c },
        { scale: cardFxScale(toScreen(el.offsetWidth)), intensity: 1.5, uids: { source: uid, target: uid } });
    });
  };

  /** A minion that was SUMMONED: its frame is drawn in light and turns to smoke (`playSummons` below, R-FX-SUMMON-DRAWN-01). The dust is
   *  for the ones that is not drawn for: a Rise coming back, and every summon with reduced motion. */
  const arrivalPuff = (uid: string): void => { requestAnimationFrame(() => { if (!isSummonDrawn(uid)) puffOnBoard(uid); }); };

  // The same puff for a SHOP offer (R-PRESENT-SHOP-LANDING-DUST-01): one rearranged in the tavern row, exactly as a
  // rearranged warband minion gets it, and each offer a Refresh deals as it lands (`intensity` from the Shop Deal
  // tuner there; 0 = none). Same next-frame read of the RESTING slot, so a slide or a clatter still running cannot
  // move or shrink it.
  const puffInShop = (uid: string, intensity = 1.5): void => {
    if (intensity <= 0) return;
    requestAnimationFrame(() => {
      const el = document.querySelector<HTMLElement>(`[data-zone="tavern"] .row > .card[data-uid="${uid}"]`);
      const c = el && restingCenterOf(el);
      if (!el || !c) return;
      // A SPELL's frame is smaller than a minion's, so its dust is shrunk to start at that frame's edge (Shop Deal tuner).
      const fit = el.classList.contains('spellcard') ? getShopDealConfig().landDustSpellSize : 1;
      playDef('landing-dust', { source: c, target: c },
        { scale: cardFxScale(toScreen(el.offsetWidth)) * fit, intensity, uids: { source: uid, target: uid } });
    });
  };
  /** Shardfall / Matching Cut: each Shard they dealt in lands in its own colour (R-FX-CORE-SPELL-01). */
  const lightDealtShards = (was: readonly { uid: string }[], now: RunState, cut: boolean): void => {
    const order = [...now.shop].reverse().filter((o) => !was.some((w) => w.uid === o.uid));
    requestAnimationFrame(() => {
      const core = now.board.find((c) => c.core), at = (uid: string): HTMLElement | null => document.querySelector<HTMLElement>(`.row > .card[data-uid="${CSS.escape(uid)}"]`);
      playDealtShards(order.flatMap((o, i) => { const card = CORE_SHARD_INDEX[o.cardId] ? at(o.uid) : null; return card ? [{ id: o.cardId, card, at: i }] : []; }), cut, core ? at(core.uid) : null);
    });
  };
  // A helpful Refresh (Smart Refreshes) lands in sparks instead of dust: the dust would fill the Shop's particle budget and thin them.
  dealLandRef.current = (uid: string): void => { if (!isHelpfulDeal(run.helpfulRefresh) && !buyoutMagic.current) puffInShop(uid, getShopDealConfig().landDust); };

  // Dispatch a `play` and, if it summoned token(s) (new board minions other than the played card), hold
  // their mount-pop ~0.2s so the trigger pulse reads first and the token appears right after. Runs
  // synchronously, so the delay flag is set in the same React batch as the dispatch — before the token's
  // card mounts (a post-render detection would be too late; the pop would already have played).
  // VERSUS DUOS (R-DUOS-PASS-RELEASE-01): note where a card was let go, so a team send it causes (Broshake, Tribe
  // Bundle, a Shout that sends) streams into the teammate portrait from there, not from its hand slot. Duos runs only;
  // one rect read at the release. `leaves`: a spell (its face dissolves at the point); a played minion stays.
  const noteDuosRelease = (d: { uid: string; w: number; h: number }, x: number, y: number, leaves: boolean): void => {
    if (!run.duos) return;
    noteCastRelease(d.uid, { pointer: { x, y }, size: { w: toStage(d.w), h: toStage(d.h) }, leaves });
  };

  const playWithSummonDelay = (action: { type: 'play'; uid: string; toIndex?: number; targetUid?: string }): void => {
    const before = new Set(run.board.map((c) => c.uid));
    presentAction({ kind: 'placing', uid: action.uid }); // the player's own play: its landing is `applyDrop`'s, not the arrival watcher's
    dispatch(action);
    const tokens = useGame.getState().run.board.filter((c) => !before.has(c.uid) && c.uid !== action.uid).map((c) => c.uid);
    if (tokens.length === 0) return;
    const lead = fallLeadMs(); // its tokens pop after it has landed
    setSummonPopMs(lead > 0 ? Math.round(lead) + 200 : 0);
    setSummonDelayUids((s) => new Set([...s, ...tokens]));
    window.setTimeout(() => setSummonDelayUids((s) => {
      const n = new Set(s);
      for (const u of tokens) n.delete(u);
      return n;
    }), 600 + lead);
  };

  /* ONE ACTION, ONE PRESENTATION (`actionPresenter.ts`, owner 2026-10-15: spectators get everything the player gets).
     The player's input handlers above and the spectator's action queue (versus/spectate.ts) both present through
     here, so a watcher sees and hears exactly what the player did: the touch, the own play landing (plate dissolve,
     dust, not counted as an arrival), a spell's cast FX or sparks, a reposition's dust, a sale's Gold float and coins. */
  /** The rects the player's own drop read before the drag's body class came off (see `onUp`). `undefined` = not read
   *  for this drop (the consumer measures for itself); `null` = read, and the element was not there. */
  const dropRectsRef = useRef<{ plate?: DOMRect | null; gold?: DOMRect | null; held?: HeldMinion | null; sold?: LookEnd | null; spent?: LookEnd | null; bought?: GildSource | null }>(NO_DROP_RECTS);
  const presentRef = useRef<(a: PresentedAction) => void>(() => undefined);
  presentRef.current = (a: PresentedAction): void => {
    switch (a.kind) {
      case 'touch': sfx.cardTouch(); return;
      case 'placing': playerPlacedRef.current.add(a.uid); return;
      case 'played':
        // IT IS FALLING (freeFall.ts, R-PLAY-FREE-FALL-01): its plate already burns off up there, and the dust is the landing's.
        if (isFalling(a.uid)) { onTouchdown(a.uid, () => puffOnBoard(a.uid)); return; }
        // It landed at once: the light its plate burns off in, where the plate was (`cardForm/formFx.ts`). Not under rapid input (R-PERF-APM-01).
        if (a.plate && a.plate.width > 0 && !(RAPID_FX.skipPlates && shopInputRapid())) burnPlace(a.plate, 'drop');
        puffOnBoard(a.uid);
        return;
      case 'repositioned': puffOnBoard(a.uid); return;
      case 'shopRepositioned': puffInShop(a.uid); return;
      case 'dropping': {
        // A VIEWER's live drop (R-SPECTATE-SMOOTH-01): prime the same commit FLIP `onUp` primes for the player's own
        // drop, so the rows settle from where they stand (the held card's gap open) and the card slides home.
        const sel = a.drop === 'place' || a.drop === 'reposition' || a.drop === 'sell'
          ? '[data-zone="warband"] .row .card[data-uid]' : '[data-zone="tavern"] .row .card[data-uid]';
        const m = new Map<string, number>();
        document.querySelectorAll<HTMLElement>(sel).forEach((el) => { const uid = el.dataset.uid; if (uid && uid !== a.uid) m.set(uid, el.getBoundingClientRect().left); });
        handFlipRef.current = m;
        handFlipSelRef.current = sel;
        handPlaySnapRef.current = true;
        const from = a.from && a.from.width > 0 ? { x: a.from.left, y: a.from.top, w: a.from.width, h: a.from.height } : null;
        if (from && a.drop === 'place') { const held = heldMinionOf('.replay-dragghost .ghostcardwrap .card, .vsspec-cursor .ghostcardwrap .card', { vx: 0, vy: 0 }); if (held) armFall(a.uid, held); }
        if (from && a.drop !== 'sell' && a.drop !== 'buy') placePendingRef.current = { uid: a.uid, sel, from };
        if (from && a.drop === 'buy' && a.boughtUid) buyPendingRef.current = { uid: a.boughtUid, from };
        return;
      }
      case 'cast': {
        // A RUBY plays no spell-cast burst: its gem landing (`ruby-gem-apply`) IS its cast effect (owner 2026-11-10:
        // "remove it for all ruby target spells").
        if (CARD_INDEX[a.cardId]?.ruby) return;
        castAtRef.current = a.at;
        lastCastRef.current = { uid: a.card?.uid, cardId: a.cardId, at: a.at };
        handCastRef.current = { cardId: a.cardId, at: a.at, when: performance.now() };
        if (a.cardId === 'displacement' && canSpellEdge()) return; // the portals are its cast (R-FX-SWAP-PORTAL-01)
        // A spell with no effect of its own that buffs the Shop: the mist leaving the pointer IS its cast (R-SHOP-STIR-01).
        if (!a.chosen?.spent && !spellCastFxFor(a.cardId) && !a.asksFirst && useGame.getState().run.shopStirFx?.some((r) => r.kind === 'spell' && !r.sourceUid && !r.runeId && r.cardId === a.cardId)) return;
        if (castBook(a.cardId, a.card)) return; // the book is its cast (R-FX-FRONT-TO-BACK-01)
        if (a.cardId === ALE_ID && castFist(a.at, (useGame.getState().run.aleRecruitFx ?? []).filter((r) => r.source.kind === 'hand'))) return; // …and the fist (R-FX-REINFORCING-ALE-01)
        if (a.targetUid) {
          const target = a.targetUid;
          if (bindingFor(a.cardId, 'spellCast')) fireSpellCastFx(a.cardId, a.at, a.card, true, target);
          else castSparks(() => sparkAtUid(target, a.at.x, a.at.y), a.cardId, a.card); // spark per cast (Yazzus, aimed)
        } else {
          // A Choose One that is about to open its prompt casts nothing yet: firing the cast FX here would flash a
          // spell that has not resolved (and would fire again on the real cast).
          if (!a.asksFirst) fireSpellCastFx(a.cardId, a.at, a.card, true, undefined, a.chosen); // authored def if bound; else the generic spark
        }
        return;
      }
      case 'sold': {
        // Float the actual Gold gained where the minion was released (not over the Gold counter).
        const id = ++sellFloatId.current;
        // ONE RENDER PER SALE, NOT TWO (R-PERF-APM-03). Each float used to be removed by its own timer a second later:
        // a whole `Recruit` render to unmount a number that had already faded (its animation ends invisible at 0.9 s).
        // Finished floats now leave in the NEXT sale's own commit, and a single sweep follows the last sale. A lone
        // sale behaves exactly as before.
        const soldAt = performance.now();
        setSellFloats((f) => [...f.filter((s) => soldAt - s.at < SELL_FLOAT_MS), { id, x: a.at.x, y: a.at.y, amount: a.amount, at: soldAt }]);
        window.clearTimeout(sellSweepRef.current);
        sellSweepRef.current = window.setTimeout(() => setSellFloats((f) => (f.length > 0 ? [] : f)), SELL_FLOAT_MS);
        // The coins leap out of the GOLD PILL and fall (R-FX-GOLD-FOUNTAIN-01); where that cannot be drawn, the plain `coin` def, fed the
        // pill's centre as every anchor.
        // The player's own drop read the pill's box before the drag ended (`dropRectsRef`, no second layout); a
        // spectator's replayed sale measures it here.
        const gr = dropRectsRef.current.gold !== undefined ? dropRectsRef.current.gold : document.querySelector('.goldpill')?.getBoundingClientRect() ?? null;
        if (gr && !playGoldFountain(gr, a.amount)) {
          const g = { x: gr.left + gr.width / 2, y: gr.top + gr.height / 2 };
          playDef('coin', { source: g, target: g, cursor: g });
        }
        meltSoldWard(dropRectsRef.current.sold?.still?.el, dropRectsRef.current.sold?.ward); // its Ward melts into light (R-FX-WARD-HELD-01)
        playSold(dropRectsRef.current.sold, a.at); // the card itself turns to gold and is gone (R-FX-BOARD-LOOKS-01)
        // The sold card's own On Sell effect, where it was let go (R-FX-SELL-01). `sell` is the picture above: only its sound is left.
        // A sale that cashes Quick Sale's bonus Gold also plays Quick Sale's On Sell effect on the unit, once per def.
        const played = new Set<string>();
        for (const sb of [a.cardId ? bindingFor(a.cardId, 'sell') : null, a.quickSale ? bindingFor(QUICK_SALE_ID, 'sell') : null]) {
          if (sb) for (const id of bindingDefIds(sb)) if (!played.has(id)) { played.add(id); playDef(id, { source: a.at, target: a.at, cursor: a.at }, { gain: sb.gain, soundOnly: id === 'sell' }); }
        }
        return;
      }
    }
  };
  useEffect(() => setActionPresenter((a) => presentRef.current(a)), []);

  const applyDrop = (d: DragState, zone: Zone | null, x: number, y: number): boolean | 'refused' => {
    // Insertion uses the dragged card's centre (not the raw drop pointer), matching the live preview.
    const cx = x - d.ox + d.w / 2;
    if (d.source === 'shop' && zone === 'hand') {
      // The hand copy is a NEW uid, so read it back off the store rather than assuming the shop one carries
      // over. Synchronous, like `playWithSummonDelay` above — the dispatch has already reduced by here, and
      // the card's own layout effect (which plays the slide) runs after this commit.
      const s0 = useGame.getState().run;
      const before = new Set(s0.hand.map((c) => c.uid));
      const triples0 = s0.triplesMade ?? 0;
      // As it is let go: the dispatch takes it away. Read before the drag's body class came off (`dropRectsRef`, R-PERF-APM-03).
      const held = dropRectsRef.current.bought !== undefined ? dropRectsRef.current.bought : gildCopyOf(document.querySelector<HTMLElement>(`${LIVE_DRAG} .card`));
      dispatch({ type: 'buy', uid: d.uid }); // a refusal plays the deny sound (`actionSfx`)
      const s1 = useGame.getState().run;
      if (s1 === s0) {
        if (refusedForGold(s0, { type: 'buy', uid: d.uid })) glowGoldShort();
        return 'refused';
      }
      const added = s1.hand.find((c) => !before.has(c.uid));
      /* Nothing added = a buy that puts no card in hand (a Shard, the Starform).
         Triples ticked = this buy COMPLETED A TRIPLE, and `checkTriples` runs inside the same `buy` action:
         the copy you bought was consumed on the spot and the only new hand card is the GILDED one. Sliding
         that card would hand the gild's own card two owners — and worse, the slide's `opacity: 1 !important`
         would cancel the gild's hide, so the gilded card sat in hand from the first frame and its flight home
         had nothing left to deliver (owner report 2026-07-23). The gild owns that moment; no slide, and the copy you
         let go of leaves from right there. */
      if ((s1.triplesMade ?? 0) > triples0) gildCopyRef.current = { cardId: d.view.cardId, at: held ?? { x: x - d.ox + d.w / 2, y: y - d.oy + d.h / 2 } };
      if (added && (s1.triplesMade ?? 0) === triples0) {
        buyPendingRef.current = { uid: added.uid, from: { x: x - d.ox, y: y - d.oy, w: d.w, h: d.h } };
      }
      return true;
    }
    // A shop offer dropped back in the tavern reorders it (so it lands where you drop it,
    // like the warband, instead of snapping back). The spell stays pinned at the end.
    if (d.source === 'shop' && zone === 'tavern' && d.uid !== run.spell?.uid) {
      // Land it exactly where the preview showed the gap (last rendered), not at a freshly recomputed release
      // point — otherwise a fast drop resolves a different slot than the neighbours opened for, so they visibly
      // reverse (the "rebound"). Fall back to the release point only if no gap was rendered.
      dispatch({ type: 'reorderShop', uid: d.uid, toIndex: prevShopGapRef.current >= 0 ? prevShopGapRef.current : shopIndexAt(cx, d.uid) });
      presentAction({ kind: 'shopRepositioned', uid: d.uid }); // dust around the offer at its landed slot, as on the warband
      return true;
    }
    // A minion grabbed by a stray press is never sold: it springs back to its slot (R-STRAY-PRESS-SELL-01).
    if (d.strayPress && d.source === 'board' && zone === 'tavern') return false;
    // Sell a *board* minion by dropping it on the tavern. A minion must be played to the board first
    // before it can be sold — a hand minion flung up to the tavern just snaps back to the hand (it
    // falls through to the invalid-drop snap-back below). Spells are never sold (cast/play gesture).
    if (d.source === 'board' && zone === 'tavern' && !d.view.spell && !timeUp) {
      // Float the actual Gold gained at the spot the minion was released (not over the Gold counter).
      const card = run.board.find((c) => c.uid === d.uid);
      if (card) presentAction({ kind: 'sold', at: { x: x - d.ox + d.w / 2, y: y - d.oy + d.h / 2 }, amount: sellValueWithBonus(card, run), cardId: card.cardId, quickSale: (run.nextSellBonus ?? 0) > 0 }); // bartering- AND Quick-Sale-aware
      dispatch({ type: 'sell', uid: d.uid });
      return true;
    }
    // A HAND card (minion OR spell) released DOWN in the hand region REORDERS it — takes precedence over
    // play/cast, so spells reorder too. Lands where the live gap opened (prevHandGapRef, WYSIWYG). The settle
    // Flip is captured here EXCLUDING the dragged card, so it just appears in its new slot — no replay of the
    // drag. A drop on its own slot is a no-op (it settles back in place). Spells use their own LOWER line, so
    // they only reorder when dropped down near the hand — lifted a little clear of it already arms the cast.
    // A MINION reorders below its own line, the hand's top edge (R-HAND-REORDER-MINION-01): the eager react line
    // sits below the hand cards on the default layout, so gating on it alone sent every sideways move back home.
    // A hand MINION released short of the commit line (R-PLAYLINE-01) but above the hand goes back to its OWN
    // slot: the player changed their mind, so it must not reorder the hand or play. The blue glow was off.
    const handRelease = d.source === 'hand'
      ? handReleaseKind(y, !!(d.view.spell || d.view.ruby), { play: playFloorRef.current, commit: commitFloorRef.current, spell: spellFloorRef.current, minionReorder: minionReorderFloorRef.current })
      : null;
    if (handRelease === 'home') {
      return false; // the snap-back springs it home, like any refused drop
    }
    if (handRelease === 'reorder') {
      const from = run.hand.findIndex((c) => c.uid === d.uid);
      const to = prevHandGapRef.current >= 0 ? prevHandGapRef.current : handIndexAt(cx, d.uid);
      if (from >= 0 && from !== to) {
        const els = [...document.querySelectorAll<HTMLElement>('.row.hand .card[data-uid]')].filter((el) => el.dataset.uid !== d.uid);
        // `simple: true` (owner drag-stutter trace 2026-09-04): without it, Flip's default capture builds a global
        // matrix per card by APPENDING a temporary element, reading three rects and removing it — a forced layout
        // per card, twice (from + to state). On a 7-card hand that was ~40 recalc/layout pairs inside ONE React
        // commit, 36 ms each, fired every time the dragged card crossed a hand slot: 13 dropped frames on a
        // 360 Hz display per crossing. The hand fan has no rotation (`--fan-rot: 0deg`), so the bounding-box
        // capture is exact; the board's own drag flip used to rely on the same.
        handReorderFlipRef.current = getSimpleState(els);
        dispatch({ type: 'reorderHand', uid: d.uid, toIndex: to });
      }
      return true;
    }
    // Cast a spell — playable anywhere above the (low) spell line, since spells can't be sold. A targeted
    // spell hits the minion under the cursor; an untargeted spell just resolves once it's above the line.
    if (d.source === 'hand' && (d.view.spell || d.view.ruby)) {
      const up = y < spellFloorRef.current;
      // A REFUSED cast (Mend at 5 Armor or more, Growth on an empty board) hands back the same run: nothing was cast, so
      // nothing plays and the card goes home, like a drop on a bad target (R-FX-SPELL-REFUSED-01).
      const cast = (targetUid?: string): boolean => {
        const before = useGame.getState().run, play = (): void => { dispatch({ type: 'play', uid: d.uid, ...(targetUid ? { targetUid } : {}) }); };
        playAimed(targetUid, () => useGame.getState().run, () => { if (CORE_SPELL_IDS.has(d.view.cardId)) dealRefresh(play); else play(); }); // her own spells deal their Shards in as Refresh does
        const after = useGame.getState().run;
        if (after !== before && CORE_SPELL_IDS.has(d.view.cardId)) lightDealtShards(before.shop, after, d.view.cardId === MATCHING_CUT);
        return after !== before;
      };
      // CHOOSE ONE ASKS FIRST (owner ruling 2026-08-28: "drag the spell up, then choose one, then target a
      // minion to buff"). A targeted Choose One is therefore dragged up like an UNTARGETED spell — the drop
      // needs no target at all; the prompt opens, and the aim picker takes over once a branch is chosen. Only
      // when the card will not ask (`chooseBothActive`) does it keep aiming from the drag.
      const asksFirst = chooseOneNeedsChoice(run, run.hand.find((c) => c.uid === d.uid), CARD_INDEX[d.view.cardId]);
      if ((d.view.target === 'friendly' || d.view.target === 'any') && !asksFirst) {
        // Explicit drop only: release squarely over a friendly minion (or, for `any` spells like Shatter,
        // a tavern offer). No auto-target in empty space (that silently buffed a random minion — felt broken).
        // …or, for a friendly Celestial-aimed spell (Star Crash), the STARFORM offer (`starformSpellAimsToken`).
        const targetUid = boardUidAt(x, y) ?? (d.view.target === 'any' ? shopUidAt(x, y) : starformSpellAimsToken(CARD_INDEX[d.view.cardId] ?? {}) ? starformUidAt(x, y) : null);
        if (!targetUid) return false; // not on a valid target → snap back to hand, no cast
        // Tier-gated spells (Eyes of Aresmar: ≤T4) only land on a valid-tier friendly BOARD minion —
        // otherwise snap back WITHOUT consuming the spell (a >T4 minion, or a tavern offer, isn't legal).
        const maxTier = CARD_INDEX[d.view.cardId]?.targetMaxTier;
        if (maxTier !== undefined) {
          const tCard = run.board.find((c) => c.uid === targetUid);
          const tTier = tCard ? CARD_INDEX[tCard.cardId]?.tier : undefined;
          if (tTier === undefined || tTier > maxTier) return false; // invalid target → snap back, no cast
        }
        // Displacement: can't trade away a golden (triple). A golden target → snap back WITHOUT consuming the spell.
        // Handout / CueBee's Pass: a Golden minion is no target, on the board or in the Shop (R-DUOS-PASS-GOLDEN-TARGET-01).
        { const cd = CARD_INDEX[d.view.cardId]; const tc = [...run.board, ...run.shop].find((c) => c.uid === targetUid);
          if (cd && tc && spellRefusesTarget(cd, tc)) return false; } // + Second Draft never takes Recaller
        // Its card stands in its slot, unseen, while it is aimed: the copy that burns away there once it is cast (R-FX-COALESCE-01).
        const spentCard = d.view.ruby || (RAPID_FX.skipPlates && shopInputRapid()) ? null : holdCard(document.querySelector<HTMLElement>(`[data-zone="hand"] .card[data-uid="${CSS.escape(d.uid)}"]`));
        if (d.view.cardId === 'devour') {
          // Capture the devoured minion's centre BEFORE the cast removes it, then fling its stats over.
          const el = document.querySelector(`[data-zone="warband"] .row.warband .card[data-uid="${targetUid}"]`);
          const r = el?.getBoundingClientRect();
          const fromX = r ? r.left + r.width / 2 : x;
          const fromY = r ? r.top + r.height / 2 : y;
          if (!cast(targetUid)) return false;
          burnHeld(spentCard, 'aimed');
          const fx = useGame.getState().run.devourFx;
          if (fx) {
            sparkKeyRef.current += 1;
            setDevourBolt({ fromX, fromY, toUids: [fx.toUid, ...(fx.alsoTo ?? [])], attack: fx.attack, health: fx.health, key: sparkKeyRef.current });
          }
          return true;
        }
        const castCard = run.hand.find((c) => c.uid === d.uid); // the instance, before the cast removes it
        noteDuosRelease(d, x, y, true);
        if (!cast(targetUid)) return false;
        burnHeld(spentCard, 'aimed');
        presentAction({ kind: 'cast', cardId: d.view.cardId, at: { x, y }, ...(castCard ? { card: castCard } : {}), targetUid });
        return true;
      }
      if (up) {
        const castCard = run.hand.find((c) => c.uid === d.uid); // the instance, before the cast removes it
        noteDuosRelease(d, x, y, true);
        if (!cast()) return false;
        // A Choose One that is about to open its prompt casts nothing yet (`asksFirst`, see the presenter).
        presentAction({ kind: 'cast', cardId: d.view.cardId, at: { x, y }, ...(castCard ? { card: castCard } : {}), asksFirst });
        return true;
      }
      return false;
    }
    if (d.source === 'hand' && !d.view.spell && !d.view.ruby) {
      // Released UP in the play area (the reorder case, y ≥ play floor, is handled above) → PLAY it if there's
      // room. You needn't hit the warband row exactly; land where the preview's gap was last rendered
      // (WYSIWYG) so neighbours don't rebound. Board full → refused (R-REFUSED-DROP-01).
      if (run.board.length >= CONFIG.boardMax) { sfx.deny(); return 'refused'; }
      const to = prevWarbandGapRef.current >= 0 ? prevWarbandGapRef.current : warbandIndexAt(cx);
      // The plate is measured on the LIVE drag card (`applyDrop` runs before `setDrag(null)`, so it is still mounted).
      // (read with the drop's row snapshot, before the drag's body class came off: `dropRectsRef`, R-PERF-APM-03)
      const plate = dropRectsRef.current.plate !== undefined ? dropRectsRef.current.plate : document.querySelector<HTMLElement>(`${LIVE_DRAG} .cardplate`)?.getBoundingClientRect() ?? null;
      noteDuosRelease(d, x, y, false);
      if (dropRectsRef.current.held) armFall(d.uid, dropRectsRef.current.held); // BEFORE the play: its sounds and effects wait for the landing
      playWithSummonDelay({ type: 'play', uid: d.uid, toIndex: to });
      presentAction({ kind: 'played', uid: d.uid, plate }); // the plate dissolves, the minion lands in its dust
      return true;
    }
    if (d.source === 'board' && zone === 'warband') {
      const to = prevWarbandGapRef.current >= 0 ? prevWarbandGapRef.current : warbandIndexAt(cx, d.uid);
      dispatch({ type: 'reposition', uid: d.uid, toIndex: to });
      presentAction({ kind: 'repositioned', uid: d.uid }); // dust around the minion at its landed slot
      return true;
    }
    return false;
  };

  // The drop handler closes over this render's `run`; the drag session (installed at pointerdown, long before
  // this render) reaches the LATEST one through the ref — the `runRef` pattern.
  applyDropRef.current = applyDrop;
  // STABLE HANDLERS for the memoized subtrees (perf 2026-09-16). Each one used to be an inline arrow in the
  // JSX — a new function every render, which is exactly what defeats a `React.memo` child.
  const openSummary = useCallback((): void => setShowLog(true), []);
  const closeLog = useCallback((): void => setShowLog(false), []);
  // WATCH REPLAY (fight recap, 2026-09-24): close the recap and run THIS fight's replay again from its first
  // moment. The board is a pure fold of (initial, events, upto), so a seek to 0 is the same replay the player
  // just watched. Offered only once the fight has SETTLED (the recap passes it through only then), so the
  // post-fight settle and the damage strike can never run a second time.
  // A rewatch hands the player BACK to the recap when it ends (played out or Skipped), so they land where they
  // pressed the button (owner report 2026-09-24). Cleared when the fight is left, so a new fight never reopens it.
  // The seek to 0 also drops a Skip the fight was already given, so the diamond offers Skip again for the rewatch
  // (R-SKIP-REWATCH-01, owner 2026-11-27). `rewatchingRef` is declared beside `replayRef`.
  const watchReplay = useCallback((): void => { rewatchingRef.current = true; setShowLog(false); replayRef.current.seekTo(0); }, []);
  useEffect(() => {
    if (!inCombat) { rewatchingRef.current = false; return; }
    if (replay.done && rewatchingRef.current) { rewatchingRef.current = false; setShowLog(true); }
  }, [replay.done, inCombat]);
  const onFreeze = useCallback((): void => dispatch({ type: 'freeze' }), [dispatch]);
  // The roll goes through `dealRefresh`: it snapshots the old offers, rolls, and deals the new ones right to left.
  const onRefresh = useCallback((): void => { buyoutMagic.current = false; dealRefresh(() => dispatch({ type: 'roll' })); }, [dispatch, dealRefresh, buyoutMagic]);
  const onUpgrade = useCallback((): void => dispatch({ type: 'upgrade' }), [dispatch]);
  // The held-open consumed slots as a Set — memoized so an unchanged `heldConsume` keeps the row's prop stable.
  const heldUids = useMemo(() => {
    const gone = [...eotHeld].filter((u) => eotConsumedUids.has(u));
    return heldConsume.length || gone.length ? new Set([...heldConsume.map((h) => h.uid), ...gone]) : null;
  }, [heldConsume, eotHeld, eotConsumedUids]);
  // The grant previews' views, built once per (previews, run) instead of inside the hand row's map on every render.
  // Keyed on the whole run (the builders read it broadly), so it re-runs on every action: an unchanged list keeps its
  // identity (no previews = one shared empty array; otherwise the last array when every view is equal), so the hand
  // row keeps its memo (R-PERF-LOBBY-STABLE-01).
  const handPreviewCache = useRef<CardView[]>(NO_HAND_PREVIEWS);
  const handPreviewViews = useMemo(
    () => {
      if (handPreviews.length === 0) { handPreviewCache.current = NO_HAND_PREVIEWS; return NO_HAND_PREVIEWS; }
      const fresh = handPreviews.map((cardId) => conjuredView(cardId, run) ?? tokenRefView(cardId, cardBuffsLive, run.impBuff, undefined, run.rubyBonus));
      const prev = handPreviewCache.current;
      if (prev.length === fresh.length && fresh.every((v, i) => cardViewEqual(prev[i]!, v))) return prev;
      handPreviewCache.current = fresh;
      return fresh;
    },
    [handPreviews, run, cardBuffsLive],
  );
  // R-HAND-GRANT-SUMMON-01 (owner 2026-10-23): a minion granted mid-fight is in the combat hand under the uid its
  // `toHand` carries. The combat previews follow the player's `toHand` order, so preview i is the i-th uid here:
  // a hand buff on it grows the preview, and a copy summoned from it greys it, exactly like a starting hand card.
  const combatGrantUids = useMemo(
    () => (inCombat && !run.combatSettled ? playerGrantUidsOf(replay.replayEvents, (id) => !!CARD_INDEX[id], replay.ownHand) : null),
    [inCombat, run.combatSettled, replay.replayEvents],
  );
  // The same list is where a hand-summon of a GRANTED card lifts from: the grant's preview has no `data-uid`, so the
  // player source finds it by this position (`setPlayerGrantUids`, R-HANDSUMMON-FX-01). Without it the lift found no
  // origin and the minion just popped in.
  useEffect(() => { setPlayerGrantUids(combatGrantUids ?? []); }, [combatGrantUids]);
  useEffect(() => () => setPlayerGrantUids([]), [screenId]);
  const handPreviewShown = useMemo(() => {
    if (!combatGrantUids || !combatHandBuffs) return handPreviewViews;
    let changed = false;
    const out = handPreviewViews.map((v, i) => {
      const uid = combatGrantUids[i];
      const d = uid ? combatHandBuffs[uid] : undefined;
      if (!d) return v;
      changed = true;
      return { ...v, attack: v.attack + d.attack, health: v.health + d.health };
    });
    return changed ? out : handPreviewViews;
  }, [handPreviewViews, combatGrantUids, combatHandBuffs]);
  const handPreviewSpent = useMemo(() => {
    if (!combatGrantUids || !combatHandSummoned || combatHandSummoned.size === 0) return null;
    const out = handPreviewViews.map((_, i) => { const uid = combatGrantUids[i]; return !!uid && combatHandSummoned.has(uid); });
    return out.some(Boolean) ? out : null;
  }, [handPreviewViews, combatGrantUids, combatHandSummoned]);

  return (
    // Every card below reads the run on screen (R-DUOS-VIEW-NOREMOUNT-01): see `ScreenContext`.
    <ScreenContext.Provider value={screenId}>
    <div
      className={`app${run.lobby ? ' lobby' : ''}${compactCards ? ' compactui' : ''}${inCombat ? ' combat' : ''}${combatBgShown ? ' staged' : ''}${fighting ? ' fighting' : ''}${
        inCombat && replay.done ? ` done ${replay.result}` : ''
      }${combatOutro === 'out' ? ' combatout' : combatOutro === 'in' ? ' combatin' : ''}${viewing ? ' viewing' : ''}${spectatorOn ? ' spectating' : ''}`}
      ref={appRef}
      onPointerDown={onBoardPointerDown}
    >
      <CombatShake fx={replay.fx} app={appRef} />
      {/* Board art on a full-viewport layer behind the 16:9 stage — extends into the margins on off-16:9 monitors
          (see `.boardbg` in styles.css) rather than letterboxing to black. */}
      <div className="boardbg" aria-hidden="true"><div className="boardbg-tex" /><div className="boardbg-shade" />
        {/* The hand meter rides the board art (its geometry vars live on .boardbg). */}
        <HandMeter count={(duosHandRun ?? run).hand.length} cap={handCap(duosHandRun ?? run)} />
      </div>
      {/* COMBAT board layer — a second `.boardbg` painting the combat art. No clip animation of its own any
          more: it snaps in/out while the CURTAIN below fully hides the swap (see the wipe state machine).
          Tree position after `.boardbg` keeps it painting above the shop art, below every zone. */}
      <div className={`boardbg boardbg--combat${combatBgShown ? ' shown' : ''}`} aria-hidden="true"><div className="boardbg-tex" /><div className="boardbg-shade" /></div>
      {/* The CURTAIN + its glowing front: PORTALED TO THE STAGE (`stageHost()`) — the hero panel (.statusbar z40),
          the foe portrait (.combatopp, a portal itself, z42/z100), and the eot banner (z95) all live OUTSIDE
          `.app` in their own fixed stacking contexts, so an in-app curtain could never cover them (owner report
          2026-08-28: both hero panels floated over the blue). At z3000 it sits above EVERY in-game layer, FX
          canvases and floats included (owner 2026-10-19; see `.wipecurtain` in styles.css and
          curtainLadder.test.ts); only the wipe FX canvas rides on it. The curtain's clip-path transition is the
          sanctioned one-shot kind. */}
      {createPortal(<>
      <div className={curtainClass} aria-hidden="true" onTransitionEnd={onWipeEnd} onAnimationEnd={onWipeAnimEnd} style={wipeVars}>
        {/* THE POSTER (owner 2026-10-22): a separate parchment nailed to the gate by one loose nail, which swings on it when
            the gate slams and as it is cranked up. The announcement rides on it, so it swings too (`.wipeposter`). */}
        <div className="wipeposter">
        {/* NOW FACING — the versus announcement on the blue (owner ask 2026-08-28). A child of the curtain,
            so its clip-path carries it: the cover sweep reveals the splash and the reveal sweep wipes it
            away, no timing of its own. Entry only (the exit curtain is a plain blue beat), lobby runs only
            (practice/tutorial have no foe seat to announce). */}
        {(wipe === 'coverIn' || wipe === 'coveredIn' || wipe === 'revealIn') && run.lobby && (() => {
          const foe = playerOpponent(run.lobby);
          if (!foe?.seat) return null;
          return (
            <div className="wipevs">
              <div className="wipevs-label">Now Facing</div>
              {(() => {
                // GAUNTLET: the stage opponent has no hero (its `heroId` is a stand-in), so the disc wears the
                // stage's tribe emblem — the same face the combat portrait and the in-run panel show.
                const gFace = run.mode === 'gauntlet' ? foePortrait(run.gauntletStage ?? 0) : undefined;
                const tribe = gFace?.tribe;
                const face = gFace
                  ? gFace.art
                    ? <img decoding="sync" className="wipevs-face wipevs-cardart" src={gFace.art} alt="" draggable={false} />
                    : <span className="wipevs-face wipevs-emblem"><Icon name={tribe ? TRIBE_ICON[tribe] : 'anvil'} /></span>
                  : <SharpImg className="wipevs-face" src={heroPortrait(foe.seat.heroId, opponentSkins(showOppSkins, seatCosmetics(foe.seat, foe.board)))} alt="" draggable={false} />;
                // The foe's recorded portrait frame (through "Show opponent cosmetics", owner 2026-10-01) wins; else
                // the tuner's opponent ring (`foeFrame` also keeps this subscribed to tuner writes). With a frame on,
                // the face sits in a disc-sized host that carries the ring; without one the markup is unchanged.
                const ring = gFace ? foeFrame : resolvePortraitFrame('opp', frameIdOf(opponentSkins(showOppSkins, seatCosmetics(foe.seat, foe.board))));
                return ring ? (
                  <span className="wipevs-facewrap pf-on" style={ring.hostStyle}>{face}<PortraitFrame frame={ring} /></span>
                ) : face;
              })()}
              <div className="wipevs-name">{foe.seat.label}</div>
            </div>
          );
        })()}
        </div>
      </div>
      {/* THE RETURN TRIP (owner 2026-10-23): the exit pass's own transition, the shop's VISTA (six parallax layers; one
          flattened picture on phones), RETURNING TO SHOP in its sky (`vistaClassFor`, `.wipevista` in styles.css). The
          fade in and the dive out drive the machine like the gate does (`onVistaEnd` / `onVistaAnimEnd`). */}
      <div className={vistaWarm && wipe === 'combat' ? vistaWarmClassFor(vistaWarm) : vistaClassFor(wipe)} aria-hidden="true" onTransitionEnd={onVistaEnd} onAnimationEnd={onVistaAnimEnd} style={wipeVars}>
        {/* The doorway's hole, as a shape (vistaDoor.ts, R-PRESENT-36): `.wipevista-masked` clips to it. No picture to decode. */}
        <svg className="wipevista-defs" width="0" height="0" aria-hidden="true" focusable="false">
          <clipPath id={VISTA_DOOR_CLIP_ID} clipPathUnits="objectBoundingBox"><path clipRule="evenodd" d={VISTA_DOOR_CLIP} /></clipPath>
        </svg>
        {/* The Shop seen through the door starts in shadow and brightens as you go through (`.wipevista-dusk`). */}
        <div className="wipevista-dusk" />
        <div className="wipevista-stage">
          {/* THE PORTAL (owner 2026-10-23): everything BEHIND the shop's doorway is cut away there (`.wipevista-masked`),
              the doorway's own painted interior sits in the hole (`.wipevista-doorfill`) and fades out as the dive
              starts, so the dive flies through an open door onto the real Shop. The flowers stay in front of it all. */}
          <div className="wipevista-masked">
            {/* The layers behind the house each sit in a dive wrapper that slows their zoom (parallax in the dive). */}
            {/* RETURNING TO SHOP sits just BEHIND the shop (owner 2026-10-23: "put it behind the shop layer, so the shop
                roof may clip over it slightly"), moving with the sky (`.wipevista-dive-title` / `.wipevista-titlebox`). */}
            {VISTA_BEHIND.map((n) => n === 'shop'
              ? <Fragment key={n}>
                <div className="wipevista-dive wipevista-dive-title"><div className="wipevista-titlebox">
                  <div className="wipevista-title wipevs-label"><span>Returning</span><span>To Shop</span></div>
                </div></div>
                <div className={`wipevista-layer ${PHONE_GPU ? 'wipevista-flat' : 'wipevista-shop'} canvased`} ref={PHONE_GPU ? VISTA_FLAT_HELD : VISTA_HELD.shop} />
              </Fragment>
              : <div key={n} className={`wipevista-dive wipevista-dive-${n}`}><div className={`wipevista-layer wipevista-${n} canvased`} ref={VISTA_HELD[n]} /></div>)}
          </div>
          <div className="wipevista-doorwrap"><div className="wipevista-doorfill"><div className="wipevista-doordark" /></div><div className="wipevista-doorglow" /></div>
          {!PHONE_GPU && <div className="wipevista-dive wipevista-dive-fore"><div className={`wipevista-layer wipevista-fore canvased`} ref={VISTA_HELD.fore} /></div>}
        </div>
        {/* The flash that hides the cut from the fight into the sky (`.wipevista-flash`). */}
        <div className="wipevista-flash" />
      </div>
      </>, stageHost())}
      {/* Charge glyph — the board's etched sigil, anchored to the board midline. Lives HERE (a direct child of
          `.app`, before the zones) rather than inside the warband zone, so the warband layout offset (x/y/scale)
          never moves it; it stays on the board sigil. z:0 + earliest tree position keeps it BEHIND the cards but
          above the board backdrop (see `.chargeglyph` in styles.css). */}
      <ChargeGlyph
        inCombat={inCombat}
        window={Math.min(CHARGE_SECONDS, turnSeconds)}
        covered={!!(heroSelecting || overlayOpen)}
        quiet={versusGate.clockQuiet}
        released={eotAnimating || versusGate.gemLocked || versusGate.gemReady}
      />
      {/* UNDER-CARD FX canvas — the host for `slot: 'under'` effect defs. Position in this child list is
          load-bearing (above `.boardbg`, below every zone); see `FxUnderSlot` for why it can't live beside
          `.pixifx` outside `.app`. */}
      <FxUnderSlot />
      {/* `render:recruit` BY CHILD (perf PR 1, 2026-09-17): dev-only React.Profiler regions — see `perfProfiler.tsx`. */}
      <PerfProfiler id="render:recruit:hud">
      <HudBar />
      {/* LOBBY RAIL — the 8-seat table down the right edge of the stage. A direct child of `.app` (not the HUD
          bar) so it can be anchored to the STAGE height and run tall beside the board, instead of hanging off
          the top-right corner where it had to stay short and wide. */}
      {/* A GAUNTLET run is a 2-seat table against one authored foe: no rail at all, just the opponent's emblem
          portrait + name floating on the right (round / 10 + the Gauntlet cap under it), nothing to scout
          (GauntletFoe.tsx; owner ask 2026-09-29). */}
      {/* GOD MODE (owner 2026-10-08): the background table is invisible — the player picks each round's foe. */}
      {run.lobby && !run.godMode && (run.mode === 'gauntlet'
        ? <GauntletFoe />
        : <LobbyPanel lobby={stableLobby ?? run.lobby} />)}
      {/* THE TRIBE FLAGS (R-TRIBE-FLAGS-01): the tribes of this game, above Refresh and the round. Mounted once the Shop is on
          screen, so they are seen dropping in. Not in the Tutorial, whose steps point at the board. */}
      {run.lobby && run.mode !== 'tutorial' && !heroSelecting && !introPlaying && <TribeFlags />}
      {/* GOD MODE panel: shop phase only — gone for the fight (owner: "the panel should not be visible during the
          fight phase") and while End of Turn plays out (the same interaction lock as the shop / board); also kept off
          hero select, the Good Luck intro and the full-screen pages (title, Compendium, …), which it would float over. */}
      {run.godMode && !inCombat && !eotAnimating && !heroSelecting && !introPlaying && !overlayOpen && <Suspense fallback={null}><GodModePanel /></Suspense>}
      {/* The foe's face for the duel — drops onto the Refresh button's anchor while the rail slides away
          (owner ask 2026-08-25). Self-gates on lobby + combat. Also the lunge target for the hero strike. */}
      {/* Sibling keys MUST differ (R-OPP-PORTRAIT-ONCE-01): this and OpponentHand once both used the bare screenId, and
          React's duplicate-key reconcile then lost track of the portrait's portal, so every combat render mounted ANOTHER
          foe portrait (its entrance replaying) and none was ever removed: hundreds of stacked drop shadows, a black disc
          that carried into the Shop (owner report 2026-10-29). */}
      <CombatOpponent key={`opp:${screenId}`} />
      {/* The foe's hand, face down, left of its runes (R-OPP-HAND-01): the count, the mid-fight grants, the greys. */}
      <OpponentHand key={`opphand:${screenId}`} events={replay.replayEvents} through={replay.processedEnd} summoned={replay.enemyHandSummonedShown} live={inCombat} />
      {run.mode === 'versus' && <VersusHud />}
      {/* Who is watching this player (Versus or a live ranked lobby game): top left, R-SPECTATE-WATCHERS-01. */}
      <WatchersBadge />

      {godPrompt && run.godMode && !inCombat && (
        <GodRoundPrompt lastRound={loadGodRound()} busy={godPrompt.busy} message={godPrompt.message}
          onPick={(r) => { void pickGodRound(r); }} onClose={closeGodPrompt} />
      )}
      <ShopControls
        screen={screenId}
        fighting={fighting} inCombat={inCombat} mode={run.mode} sandbox={!!run.sandbox} godMode={run.godMode === true} goldClockGold={goldClockGold} readyNote={versusGate.readyNote} gemLocked={versusGate.gemLocked} gemReady={versusGate.gemReady} gemLabel={versusGate.gemLabel}
        replayDone={replay.done} replayTurboing={replay.turboing} replayResult={replay.result} sandboxReplay={sandboxReplay} lossPhase={lossPhase} combatSettled={run.combatSettled}
        eotAnimating={eotAnimating} hasQuestOffer={!!run.questOffer} hasPowerOffer={!!run.powerOffer} hasRuneforgeOffer={!!run.runeforgeOffer}
        roundSettled={roundSettled} timeUp={timeUp} combatBgShown={combatBgShown} shopHeld={shopHeld} frozen={shopFrozen} embers={run.embers}
        refreshCost={(eotRes?.freeRefresh ?? 0) > 0 ? 0 : nextRefreshCostOf(run)} freeRolls={run.freeRolls + (eotRes?.freeRefresh ?? 0)} tier={run.tier} maxTier={maxTierFor(run.rift)}
        upgradeCost={Math.max(0, upgradeCostOf(run) + (eotRes?.upgradeCost ?? 0))}
        nextTurnGold={goldForecast.next + (eotRes?.nextTurnGold ?? 0) - questRewardHeld.maxGold} afterNextGold={goldForecast.afterNext - questRewardHeld.maxGold} wave={run.wave} rift={run.rift ? riftDefFor(run.rift, run.mode) : null}
        combatRoundNo={combatRound(run.lobby, run.wave)}
        onSummary={openSummary} onEndTurn={endTurnStable} onEndCombat={endCombat} onFreeze={onFreeze} onRefresh={onRefresh} onUpgrade={onUpgrade} onSkip={skipCombat}
      />
      </PerfProfiler>

      {/* The sell / buy zones + the floating drag card — `DragOverlay` draws them straight from `dragStore`
          (perf 2026-09-17), so a drag decision never reaches this component. Same DOM position as before. */}
      <DragOverlay timeUp={timeUp} heroArmed={heroArmed} equipArmed={equipArmed} hasPendingTarget={!!pendingTarget} />

      {/* THE ROWS ARE NOT KEYED on the run on screen (R-DUOS-VIEW-NOREMOUNT-01): on a Duos teammate swap React reuses each
          card's DOM for the other screen's card with the same uid, which is most of what the swap saves (keyed rows
          measured slower than the old full remount). Each `Card` reads `ScreenContext` so the reuse plays nothing, and the
          FLIP baselines (`lastCentreRef`, `commitRectsRef`, ...) are swap refs, so nothing glides. The overlays (mostly
          empty, cheap) and the foe pieces ARE keyed: their local state is the other screen's. */}
      <PerfProfiler id="render:recruit:shop">
      <TavernRow
        frozen={shopFrozen && (!inCombat || shopHeld)} replay={combatUnitsShown ? replay : null}
        sbEnemyShown={sbTavernShowsEnemy && !!run.sandbox} sbEnemySnap={sbEnemySnap} sbEditMode={sbEditMode} onSbEnemyPointerDown={onSbEnemyPointerDown}
        displayShop={displayShop} heldUids={heldUids} shopOrder={shopOrder} shopViews={shopViews} refViewsByUid={refViewsByUid}
        heroArmed={heroArmed} heroTargetsTavern={heroTargetsTavern} heroAimLegal={heroAimLegal}
        tripleReadyUids={tripleReadyUids} mateTripleUids={mateTripleUids} returningFromCombat={returningFromCombat} onCardPointerDown={onCardPointerDown}
        spell={shopSpell} spellView={spellView} helpful={run.helpfulRefresh} wasViews={wasViews}
        dealOrder={swapped ? undefined : dealOrder} rowRef={shopRowRef}
      />
      </PerfProfiler>

      <PerfProfiler id="render:recruit:board">
      <WarbandRow
        replay={combatUnitsShown ? replay : null}
        displayBoard={displayBoard} boardOrder={boardOrder} boardAligns={boardAligns} boardViews={boardViews} refViewsByUid={refViewsByUid}
        heroArmed={heroArmed} heroAimLegal={heroAimLegal} isPendingTarget={isPendingTarget}
        soulboundUids={soulboundUids} battlecryUids={battlecryUids} eotProcUids={eotProcUids} eotPulseUids={eotPulseUids}
        summonDelayUids={boardPopDelayUids} electrifyUids={electrifyUids} karwindFlameUids={karwindFlameUids}
        returningFromCombat={returningFromCombat} hasPendingTarget={!!pendingTarget} onCardPointerDown={onCardPointerDown}
        destroyPopMs={Math.max(destroyPopLive ? destroyPop!.ms : 0, summonPopMs) || undefined}
      />
      </PerfProfiler>

      <PerfProfiler id="render:recruit:hand">
      <HandRow
        gambleHand={duosHand ? duosHand.cards : handRow} handOrder={duosHand ? duosHand.order : handOrder} goldSpentRun={countedGoldSpent(run)} tier={run.tier} wave={run.wave}
        handViews={duosHand ? duosHand.views : handRowViews} fadeDelays={whisperFadeDelays} refViewsByUid={refViewsByUid} combatHandSummoned={duosHand ? null : combatHandSummoned}
        onCardPointerDown={onCardPointerDown} handPreviewViews={duosHand ? NO_HAND_PREVIEWS : handPreviewShown} handPreviewSpent={handPreviewSpent}
        mateTripleUids={mateTripleUids}
      />
      </PerfProfiler>

      {/* `render:recruit` for THIS render (after every card's own layout effect, before the FLIP) — see RenderMark. */}
      <RenderMark start={renderStart} phase={run.phase} />
      {/* The warband / tavern FLIP + the shop death cues, in the commit where a row moves (see RowFlip). */}
      <RowFlip strikes={strikePlan} slotOpenMs={echoPlan ? shopSlotOpenMs(echoPlan, getFlipConfig().commitMs, (echoAct?.takers.length ?? 0) > 0) : 0} rowsKey={rowsKey} shopFxSeq={run.shopFxSeq} shopDeathFx={run.shopDeathFx} findEl={findEl} refs={flipRefs} />

      {/* Measured overlay positions below (replay floats/bolts, sell floats) are SCREEN px, converted
          to stage px here at the CSS write (stage.ts); the producers keep screen px because Pixi shares them. */}
      {/* Start-of-Combat bolts fly from caster to target (measured in the replay). */}
      {fighting &&
        replay.projectiles.map((p) => (
          <span
            key={`proj-${p.id}`}
            className={p.kind === 'blast' ? 'proj blast' : 'proj'}
            style={{ left: xToStage(p.x), top: yToStage(p.y), '--dx': `${toStage(p.dx)}px`, '--dy': `${toStage(p.dy)}px` } as CSSProperties}
          />
        ))}

      {/* ── Combat damage numbers, PORTALLED TO <body> ────────────────────────────────────────────────
          Damage numbers, keyword glyphs and the max-Gold pill used to render as children of their `<Unit>`,
          where the Pixi FX canvas covered them (the owner's "death-dissolve plays over the damage number"
          report). TWO nested stacking traps caused that, and the fix has to clear BOTH:

            1. `.unit` is its own stacking context in combat (`.attacking` z8, `.struck` z12, `.reborn` z14),
               so an in-unit float's `z-index: 25` only ordered it against its own card — globally it painted
               at 8/12/14, under `.pixifx` (z110). No canvas z-index can fix that from inside the unit: pick
               20 and it covers the number on a struck unit; pick 7 and every effect drops under the unit.
            2. `.app` is itself `position: relative; z-index: 1` and a SIBLING of `.pixifx` under `#root` —
               so nothing rendered anywhere inside `.app` can beat the canvas either, at any z-index. (Browser-
               verified: an anchor at z112 inside `.app` still lost the `elementFromPoint` test to `.pixifx`;
               the same node appended to <body> won it.)

          Hence the portal: these overlays mount beside `.pixifx` in the ROOT stacking context, where
          `.floatanchor`/`.deathfloat` (z112) genuinely outrank it. Same house pattern as `Card`'s hover
          reveal. They're `pointer-events: none`, so nothing about input changes.

          Each `.floatanchor` reproduces the unit's card box (centre + footprint SNAPSHOT at spawn — see
          `spawnFloats`), so every per-kind CSS rule and both keyframes still resolve against a card-sized box
          exactly as they did inside the unit. */}
      {gambleDie && (
        <DiceRoll
          key={gambleDie.key}
          result={gambleDie.result}
          anchor={{ x: gambleDie.x, y: gambleDie.y }}
          throwTo={gambleDie.to}
          variant="spell"
          seed={gambleDie.seed}
          holdMs={900}
          onLand={() => setGambleHold(null)}             // the FINAL touchdown — award the card NOW
          onRetire={() => setGambleDie((d) => (d && d.key === gambleDie.key ? null : d))}
        />
      )}
      {fighting && <CombatFloats fx={replay.fx} />}

      {/* Gold gained from a sale, floating at the spot the minion was released (the actual sell value).
          Deliberately NOT portalled with the combat numbers above: this is the shop, where the only thing on
          the FX canvas is the sell-coin sprinkle — which is meant to read as coins spilling AROUND the pill,
          not as something burying a damage number. Moving it would be churn for a defect nobody has. */}
      {sellFloats.map((f) => (
        <div key={`sell-${f.id}`} className="deathfloat" style={{ left: xToStage(f.x), top: yToStage(f.y) } as CSSProperties}>
          {/* Above-base sells (Hoarder, Trail Forager, Rune of Bartering) float GREEN so the bonus reads. */}
          <span className={`float ${f.amount > 1 ? 'sellup' : 'gold'}`}>+{f.amount}</span>
        </div>
      ))}

      {/* The mid-screen "To your hand" flyer used to live here. Retired 2026-07-27: the granted card now
          materialises IN THE HAND on the very beat its effect procs, so the flyer showed a second copy of the
          same card, at the same instant, in the middle of the screen — the duplicate announcement the owner
          asked us to get rid of. `replay.handGrant` and the `.handgrant` CSS are kept, so restoring this is
          just putting the block back. */}

      {/* The floating drag card is portalled to <body> by `DragOverlay` (mounted with the drop zones above). */}

      {/* The targeting line (hero power / targeted Battlecry / targeted spell) is the LIVING Pixi curve
          now — synced in the aim-line effect above; the old dotted SVG render retired (owner 2026-07-16). */}

      {/* Targeted-Battlecry prompt: a Toxin Tender held in its slot waits for you to pick the friendly minion its grant
          lands on (click a warband minion; anywhere else, right-click or Esc sends it back to hand). */}
      {/* It says what the pick will DO, at its live value (owner ask 2026-11-01): "Select a Dwarf to grant +18 Health". */}
      {pendingTarget && !inCombat && targetPromptSegs && (
        <div className="targetprompt" aria-live="polite">
          {targetPromptSegs.map((seg, i) => (seg.tone ? <b key={i} className={`tp-${seg.tone}`}>{seg.t}</b> : <span key={i}>{seg.t}</span>))}
        </div>
      )}
      {/* An aimed Equipment that names its picks (Cascades Beasts): the same pill, one line per aim, so a two-aim
          Equipment says which of its two picks is being made. */}
      {equipAimPrompt && !inCombat && !pendingTarget && (
        <div className="targetprompt" aria-live="polite"><span>{equipAimPrompt}</span></div>
      )}

      {/* Spell spark: a one-shot radiating burst where a cast spell resolved. */}
      {spark && (
        <div className="spellspark" key={spark.key} style={{ left: xToStage(spark.x), top: yToStage(spark.y) }} aria-hidden="true">
          <span className="ss-flash" />
          {[18, 70, 128, 162, 215, 268, 305, 340].map((a) => (
            <span className="ss-ray" key={a} style={{ '--a': `${a}deg` } as CSSProperties} />
          ))}
        </div>
      )}

      {/* Channeling the Devourer — the devoured minion's stats fly to a random friend as a glowing mote. */}
      {devourBolt && (
        <div key={devourBolt.key} ref={devourBoltRef} aria-hidden="true">
          {devourBolt.toUids.map((uid) => <div className="devourbolt" key={uid}>+{devourBolt.attack}/+{devourBolt.health}</div>)}
        </div>
      )}

      {/* The meals of every Consume on screen: a copy of each eaten minion where it stood, with the stats it was eaten at.
          `shardStream/shardFx.ts` moves it, then hides it on the frame it shatters. */}
      {!inCombat &&
        fodderAnim.flatMap((eat) => eat.ghosts.map((g, i) => {
          const def = CARD_INDEX[g.fid];
          if (!def) return null;
          const view: CardView = {
            name: def.name, cardId: def.id, tribe: def.tribe, attack: g.attack, health: g.health,
            keywords: def.keywords, text: def.text, tier: def.tier,
            baseAttack: def.attack, baseHealth: def.health, // so a buffed Fred reads its gain in green
          };
          return (
            <div
              key={`${eat.key}-${i}`}
              className="fodderghost"
              data-gkey={eat.key}
              data-gidx={i}
              style={{ left: xToStage(g.x0), top: yToStage(g.y0), width: toStage(g.w), height: toStage(g.h) } as CSSProperties}
              aria-hidden="true"
            >
              <Card card={view} onBoard />
            </div>
          );
        }))}

      <PerfProfiler key={screenId} id="render:recruit:overlays">
      <CombatLogOverlay
        showLog={showLog} result={replay.result} combatOdds={shownOdds} lastCombat={run.lastCombat}
        lobby={run.lobby} board={run.board} wave={run.wave} mode={run.mode} gauntletStage={run.gauntletStage}
        procs={replay.procs} fullLog={replay.fullLog}
        onWatchReplay={run.combatSettled && !spectatorOn ? watchReplay : undefined} onClose={closeLog}
      />

      <ChooseOneOverlay overlaysHeld={overlaysHeld} run={run} spellBonus={spellBonus} spellBonusH={spellBonusH} dispatch={dispatch} captureCoalesce={captureCoalesce} />

      <DiscoverOverlay overlaysHeld={discoverHeld} run={run} discoverMin={discoverMin} setDiscoverMin={setDiscoverMin} cardBuffsLive={cardBuffsLive} dispatch={dispatch} discoverBurstRef={discoverBurstRef} onPicked={onDiscoverPicked} />

      <ScoutOverlay overlaysHeld={overlaysHeld} scouted={run.scoutedNextOpponent} dispatch={dispatch} />

      <QuestOverlay overlaysHeld={overlaysHeld} questOffer={run.questOffer} questMin={questMin} setQuestMin={setQuestMin} dispatch={dispatch} heroRun={run.story || run.nexus ? run : undefined} />

      <PowerOverlay overlaysHeld={overlaysHeld} run={run} occasion={powerOccasion(run)} powerMin={powerMin} setPowerMin={setPowerMin} dispatch={dispatch} burstRef={discoverBurstRef} />

      {/* ANCIENTS: the awakening Discover. It waits for every other decision overlay, and for the curtain, so it never
          stacks on one. The exception (R-ANCIENT-ORDER-01): a Runeforge it leads waits for IT (`forgeHeld`). */}
      <AncientOfferOverlay held={overlaysHeld || awakeningWaits(run)} run={run} dispatch={dispatch} cardView={conjuredView}
        minimized={ancientMin} setMinimized={setAncientMin} />

      <RuneforgeOverlay
        overlaysHeld={overlaysHeld || forgeHeld} run={run} forgeMin={forgeMin} setForgeMin={setForgeMin} lockIn={lockIn} lockInSlow={lockInSlow} setLockIn={setLockIn}
        runeLockInCue={runeLockInCue} cueRuneArrival={cueRuneArrival} startRuneLockIn={startRuneLockIn} dispatch={dispatch}
      />
      </PerfProfiler>

      {/* SANDBOX ONLY: the unit editor popover, opened by the click intercept in onCardPointerDown. Every
          apply reads and writes the LIVE store run rather than this render's `run` — a stat edit is itself a
          re-render, so a stale closure here could otherwise drop a fast second keystroke's edit. */}
      {sbEditMode && sbEditing !== null && (() => {
        const card = run.board.find((c) => c.uid === sbEditing.uid);
        if (card === undefined) return null; // it left the board under us — close rather than crash
        const apply = (compute: (liveBoard: typeof run.board) => typeof run.board): void => {
          const liveRun = useGame.getState().run;
          useGame.setState({ run: { ...liveRun, board: compute(liveRun.board) } });
        };
        return (
          <UnitEditor
            value={{ cardId: card.cardId, attack: card.attack, health: card.health, keywords: card.keywords }}
            anchor={sbEditing.rect}
            cards={poolOf(run).buyable.map((c) => ({ id: c.id, name: c.name }))}
            onChange={(patch) => {
              if (patch.cardId !== undefined) {
                const cardId = patch.cardId;
                apply((liveBoard) => setCardId(liveBoard, card.uid, cardId, (id) => CARD_INDEX[id]));
              } else {
                apply((liveBoard) => setCardStats(liveBoard, card.uid, patch));
              }
            }}
            onToggleKeyword={(kw) => apply((liveBoard) => toggleCardKeyword(liveBoard, card.uid, kw))}
            onClose={() => setSbEditing(null)}
          />
        );
      })()}

      {/* SANDBOX ONLY: the unit editor popover for the pinned opponent, opened by `onSbEnemyPointerDown`.
          `applyFoe` re-reads the live store (see its definition above) for the same stale-closure reason as
          the player editor's `apply`. */}
      {sbEditMode && sbEditingFoe !== null && sbEnemySnap !== null && sbEnemySnap.minions[sbEditingFoe.index] !== undefined && (() => {
        const m = sbEnemySnap.minions[sbEditingFoe.index]!;
        const i = sbEditingFoe.index;
        return (
          <UnitEditor
            value={{ cardId: m.cardId, attack: m.attack, health: m.health, keywords: m.keywords ?? [] }}
            anchor={sbEditingFoe.rect}
            cards={poolOf(run).buyable.map((c) => ({ id: c.id, name: c.name }))}
            onChange={(patch) => {
              const liveSnap = useGame.getState().run.servedBoards?.[useGame.getState().run.wave] ?? sbEnemySnap;
              if (patch.cardId !== undefined) {
                const cardId = patch.cardId;
                applyFoe(setEnemyCardId(liveSnap, i, cardId, (id) => CARD_INDEX[id]));
              } else {
                applyFoe(setEnemyStats(liveSnap, i, patch));
              }
            }}
            onToggleKeyword={(kw) => {
              const liveSnap = useGame.getState().run.servedBoards?.[useGame.getState().run.wave] ?? sbEnemySnap;
              applyFoe(toggleEnemyKeyword(liveSnap, i, kw));
            }}
            golden={m.golden === true}
            onToggleGolden={() => {
              const liveSnap = useGame.getState().run.servedBoards?.[useGame.getState().run.wave] ?? sbEnemySnap;
              applyFoe(toggleEnemyGolden(liveSnap, i));
            }}
            onRemove={() => {
              const liveSnap = useGame.getState().run.servedBoards?.[useGame.getState().run.wave] ?? sbEnemySnap;
              applyFoe(removeEnemy(liveSnap, i));
              setSbEditingFoe(null);
            }}
            onClose={() => setSbEditingFoe(null)}
          />
        );
      })()}
    </div>
    </ScreenContext.Provider>
  );
}

/* ------------------------------------------------------------------------------------------------------------
 * MEMOIZED SUBTREES (perf 2026-09-16 — owner-approved mechanical cleanup, no visible change).
 *
 * `Recruit` subscribes to the whole `run` plus a dozen store slices and holds ~40 pieces of local state, so
 * before this every one of those changes — a drag decision, an aim target, a loss tally tick, an overlay
 * toggle, a combat beat — reconciled the ENTIRE shop screen: three card rows, seven buttons, the timer and
 * every overlay. The JSX below is the same JSX that used to sit inline in `Recruit`'s return, moved VERBATIM
 * into `React.memo` components that take only the slices they render from (primitives, memoized maps/sets,
 * `useCallback`'d handlers). A change now re-renders the one subtree it belongs to. DOM order, class names,
 * data attributes and handler semantics are unchanged — the source-scanning tests (`handRowViews`,
 * `chooseOnePreview`, the FX call-site scans) still read these blocks in this file.
 * ---------------------------------------------------------------------------------------------------------- */

/** The shop furniture + the End Turn / Skip / End Combat diamond + the combat Summary pill — everything
 *  between the HUD and the drag zones. Memoized on primitives + stable handlers (perf 2026-09-16: a drag
 *  tick or an overlay toggle no longer reconciles seven buttons and the timer for nothing). */
const ShopControls = memo(function ShopControls({
  fighting, inCombat, mode, sandbox, godMode, replayDone, replayTurboing, replayResult, sandboxReplay, lossPhase, combatSettled, eotAnimating,
  hasQuestOffer, hasPowerOffer, hasRuneforgeOffer, roundSettled, timeUp, combatBgShown, shopHeld, frozen, embers,
  refreshCost, freeRolls, tier, maxTier, upgradeCost, nextTurnGold, afterNextGold, wave, rift, combatRoundNo,
  onSummary, onEndTurn, onEndCombat, onFreeze, onRefresh, onUpgrade, onSkip, goldClockGold, readyNote, gemLocked, gemReady = false, gemLabel = null, screen,
}: {
  /** The run on screen (`screenId`): the gem's one-shot strike state starts over on a Duos teammate swap. */
  screen: string;
  fighting: boolean; inCombat: boolean; mode: RunState['mode']; sandbox: boolean; replayDone: boolean; replayTurboing: boolean;
  /** GOD MODE (owner 2026-10-08): no clock, so no timer plaque at all. */
  godMode: boolean;
  /** The gold-spend clock's threshold this turn (`goldClockOf(run)?.gold`), null for the standard clock. */
  goldClockGold: number | null;
  /** VERSUS: "Players ready N/2" while this player waits on the other one (null otherwise). */
  readyNote: string | null;
  /** VERSUS: the gem is spent while this player waits on the other (End Turn or End Combat pressed early). */
  gemLocked: boolean;
  /** VERSUS (R-VERSUS-READY-01): End Turn pressed as a READY signal: the gem shows pressed but stays live (a second press
   *  takes the signal back) and nothing else on the screen is held. */
  gemReady?: boolean;
  /** LIVE READY (R-VERSUS-READY-02): the gem's shop-phase hover label in a live game ("Ready up"); null elsewhere. */
  gemLabel?: string | null;
  replayResult: 'win' | 'lose' | 'draw' | null; sandboxReplay: boolean; lossPhase: null | 'tally' | 'blast' | 'done'; combatSettled: boolean;
  eotAnimating: boolean; hasQuestOffer: boolean; hasPowerOffer: boolean; hasRuneforgeOffer: boolean;
  roundSettled: boolean; timeUp: boolean; combatBgShown: boolean;
  /** The turn has committed but the gate has not covered the Shop yet: every piece stays as End of Turn left it. */
  shopHeld: boolean; frozen: boolean; embers: number;
  refreshCost: number; freeRolls: RunState['freeRolls']; tier: number; maxTier: number; upgradeCost: number;
  nextTurnGold: number; afterNextGold: number; wave: number; rift: RiftDef | null; combatRoundNo: number | null;
  onSummary: () => void; onEndTurn: () => void; onEndCombat: () => void; onFreeze: () => void;
  onRefresh: () => void; onUpgrade: () => void; onSkip: () => void;
}) {
  const mateView = useDuosViewingClass(); // the action tray dims while I watch my Duos teammate (duosViewing.ts)
  const combatGateOpen = endCombatReady({ replayDone, replayResult, sandboxReplay, strikePhase: lossPhase, combatSettled });
  // SKIP lives on the diamond (R-SKIP-DIAMOND-01, owner ask 2026-10-22): from the moment the fight starts until
  // Skip is pressed or the replay ends, the diamond glows yellow and skips; then it is End Combat as before.
  const skipReady = fighting && !replayDone && !replayTurboing;
  const fightShown = inCombat && !shopHeld;
  const shopLockedNow = eotAnimating || shopHeld; // the Shop's own buttons, dead and dim through End of Turn and until the cover
  return (
    <>
      {!fighting ? (
      <>
      {/* SHOP controls — a labelled row of gold plaque buttons (Gold · Tavern · Reroll · Freeze) framed by
          shopbutton.webp. The turn timer now lives in the header; End Turn is a standalone button (right). */}
      <div className={`shopbar${fightShown ? ' closing' : ''}`}>
        {/* Info plaques (Shop tier + turn Time) as widgets — same plaque language as the action row so they
            read at a glance instead of as loose text. The tier value takes the card tier-badge colour. */}
        {/* Info strip — the turn's read-only stats (Gold · Tier · Setup Time) grouped in one segmented
            plaque. Styled tooltips (.sbtip) replace the native title so hover hints match the dark-pill format. */}
        {/* Gold moved to a standalone glass pill bottom-right of the board; Tier moved onto the Tavern Up stone
            (owner ask 2026-08-11). The top strip now carries only the turn timer. */}
        {/* The turn timer is hidden entirely in the tutorial — a first-time player is never on the clock
            (`turnSeconds` is already effectively infinite there; this just removes the misleading countdown). */}
        {/* GOD MODE (owner 2026-10-08) has no clock either: hide the plaque rather than count down an untimed turn. */}
        {mode !== 'tutorial' && !godMode && (
          <div className="statstrip">
            <ShopTimer practice={mode === 'practice' && !sandbox} goldGoal={goldClockGold} />
          </div>
        )}
        {/* Action tray — the turn's actions grouped into one control bar (Reroll · Freeze), framed by
            shopbutton.webp. Tavern Up moved onto the board as the standalone STONE button (TavernUpButton,
            mounted below with the End Turn diamond); Reroll/Freeze are queued for the same treatment. */}
        <div className={`shoprow actiontray${mateView}`}>
          {/* The Reroll tray plaque was replaced by the standalone REFRESH crystal, stage-pinned top-centre
              (see <RefreshButton/> below) — same reducer wiring, so nothing about rolling changed. */}
          {/* Freeze moved out of the tray to the board's TOP-RIGHT, opposite the Tavern stone — see
              <FreezeButton/> below. Same reducer wiring; only the placement changed. */}
        </div>
      </div>
      </>
      ) : (
        <div className="combatctl">
          {/* Empty spacer — Skip and End Combat live on the diamond and Summary is the board's top gem (below);
              the .combatctl footprint stays so the enemy warband keeps its vertical spot. */}
          <div className="cbtns" />
        </div>
      )}

      {/* End Turn — the standalone DIAMOND button on the board's middle-right (de-coupled from the shop
          tray, owner direction 2026-07-16). Mounted through BOTH phases: the lit gem during recruit, the
          pressed (dim) gem from the click all the way through the combat screen. Keyed off `inCombat` (the
          phase itself), NOT `fighting` (which waits for the intro), so the art swap is IMMEDIATE on the
          click. Once the replay finishes and the winner's hero strike has played out it doubles as END COMBAT — clicking relights it with a clean shine, no strike. */}
      {/* SUMMARY — the diamond painted on the combat board's top rail (R-SUMMARY-GEM-01, owner 2026-12-02, replacing the
          Summary pill). Mounted with the combat board; it glows yellow and takes the click once the fight is over, the hero strike included
          (R-STRIKE-NOSKIP-01: the recap would cover the blow). */}
      {inCombat && combatBgShown && <SummaryGem ready={combatGateOpen} onSummary={onSummary} />}
      {/* RIFT — the purple swirling plaque directly above the diamond, mounted only while this run has a
          pinned rift and only in the SHOP phase (in combat that slot belongs to the Summary pill). Reads
          the run's pinned rift, never the live registry, so a replayed run still shows the rift it was played under. */}
      {!fightShown && rift && (
        <RiftButton rift={rift} />
      )}
      {/* A WIN or a LOSS holds End Combat until the hero strike has played out (`lossPhase === 'done'`, R-STRIKE-NOSKIP-01).
          In a sandbox REPLAY that sequence never runs at all — it early-returns on `run.combatSettled`,
          which is `true` throughout a replay by design — so `lossPhase` stays null forever and the gate
          below would leave no enabled way out of the phase (Skip unmounts once the replay is done).
          Nothing is being waited on, so nothing is held. The same holds for a fight that was ALREADY SETTLED
          when the screen mounted (a finished fight reopened by Continue after a reload, bug 2026-09-28): the
          sequence early-returns on `combatSettled` there too. The rule lives in `endCombatReady`. */}
      <EndTurnButton
        screen={screen}
        onEndTurn={onEndTurn}
        onEndCombat={onEndCombat}
        combatReady={inCombat && combatGateOpen}
        skipReady={inCombat && skipReady}
        onSkip={onSkip}
        disabled={inCombat
          ? !(combatGateOpen || skipReady) || gemLocked
          : eotAnimating || hasQuestOffer || hasPowerOffer || hasRuneforgeOffer || !roundSettled || gemLocked}
        pressed={inCombat || eotAnimating || gemLocked || gemReady}
        readyOn={!inCombat && !eotAnimating && gemReady}
        label={inCombat ? null : gemLabel}
        note={readyNote}
        urgent={timeUp && !inCombat}
      />
      {/* AUTO ADVANCE (R-PHONE-AUTO-ADVANCE-01): phones only, under the diamond. Never in a replay or the tutorial, which
          stop on a finished fight on purpose. */}
      {inCombat && combatBgShown && !sandboxReplay && mode !== 'tutorial' && (
        <AutoAdvance ready={combatGateOpen && !gemLocked} replayDone={replayDone} strike={lossPhase} />
      )}

      {/* Tavern Up — the standalone STONE button on the board's left (replaces the tray plaque; same
          reducer wiring + disabled conditions — a re-skin, not a behavior change). Mounted through BOTH
          phases (owner note 2026-07-16): in combat it's a passive TIER INDICATOR — inert, cost coin hidden,
          art at full strength. The max-tier condition lives in the component (the broken "complete" gem). */}
      {/* Freeze — pinned TOP-RIGHT, opposite the Tavern stone. NOT gated on `timeUp` (owner 2026-07-21):
          freezing after the clock runs out is a legitimate last action — the shop is still on screen until
          the End-of-Turn animation starts, and the reducer never gated it, only this button did.
          Hidden during combat like the other shop controls (owner ask 2026-08-29) — gated on the curtain's
          staged window so it vanishes and returns under the blue. */}
      {!combatBgShown && (
      <FreezeButton
        frozen={frozen}
        disabled={shopLockedNow || hasQuestOffer || hasPowerOffer || hasRuneforgeOffer}
        combat={fightShown}
        onFreeze={onFreeze}
      />
      )}
      {/* Refresh — the standalone crystal pinned TOP-CENTRE, replacing the tray's Reroll plaque. It used to
          stay mounted through combat as inert furniture (owner ask 2026-08-17), but the foe portrait now
          drops onto this very anchor and the owner asked for it GONE during the fight (2026-08-29). Gated on
          the curtain's staged window — not the raw phase — so it vanishes and returns under the blue, never
          in view. */}
      {/* `nextRefreshCostOf`, not `refreshCostOf`: the pill prints what THIS roll charges, folding banked
          free rolls AND Rune of Window Shopping's first-3-free allowance (bug 3abab276 — the pill kept
          showing 1 while the rune paid). Same helper gates `disabled`, so a free roll stays clickable at
          0 Gold, matching the reducer's charge order exactly. */}
      {!combatBgShown && (
      <RefreshButton
        cost={refreshCost}
        freeRolls={freeRolls}
        disabled={embers < refreshCost || timeUp || shopLockedNow || hasQuestOffer || hasPowerOffer || hasRuneforgeOffer}
        combat={fightShown}
        onRefresh={onRefresh}
      />
      )}
      {/* Tavern stone + Gold STAY through combat (R-COMBAT-TIER-GOLD-01, owner ask 2026-11-20, superseding the
          2026-08-29 "hidden in combat" ruling): same pieces, same anchors, so nothing shifts at the swap. In the
          fight the stone is an inert tier readout (`combat`: disabled, no cost coin, no glow, no sheen) and the pill
          shows the Gold left over from the turn that ended, its forecast ticking live off the replay. */}
      <TierGoldControls
        tier={tier}
        maxTier={maxTier} // Summit raises the ceiling to 7
        upgradeCost={upgradeCost}
        upgradeDisabled={embers < upgradeCost || timeUp || shopLockedNow || hasQuestOffer || hasPowerOffer || hasRuneforgeOffer}
        combat={combatBgShown}
        onUpgrade={onUpgrade}
        gold={embers} nextTurnGold={nextTurnGold} afterNextGold={afterNextGold} wave={wave}
      />

      {/* ROUND X — white, top-centre (owner ask 2026-09-25). Mounted for the WHOLE fight (replay + settled screen).
          Keeps the old Skip pill's stage anchor in CSS (Skip itself is on the diamond now, R-SKIP-DIAMOND-01).
          Hidden in God Mode: the player picks each fight's round there, so the label means nothing (owner
          2026-10-08, R-GODMODE-06). */}
      {fightShown && !godMode && <CombatRoundLabel round={combatRoundNo} />}
    </>
  );
});

/** The tavern zone: the shop offers + the pinned spell (or, in combat, the enemy units; in the sandbox, the
 *  pinned foe). Memoized on the view maps + primitives + stable handlers, so a render that did not touch the
 *  shop (an overlay, the loss tally, a hover-driven local state) reconciles none of these cards. `replay` is
 *  passed ONLY while combat units show — the hook hands back a fresh object every render. */
/** The pointer-state slice a row draws from (perf 2026-09-17): the drag's identity + the decision scalars, read
 *  through `useDragSlice` so a decision change re-renders the row whose gap moved and NOTHING above it. Module
 *  level so the selector is referentially stable (see `useDragSlice`'s caching contract). Exported for the
 *  replay-hover test only.
 *
 *  `viewerDrag` — is the VIEWER holding a card — is what the cards' hover previews key off (`Card`'s
 *  `dragging`): a replayed GHOST drag (`drag.ghost`, the recorded player's card in flight) sets the same
 *  `active` slice so the rows dim the source and open the gap, but it is not the viewer's hand, so it must not
 *  cancel their hover (owner report 2026-09-20: the related-card / keyword previews never appeared while a
 *  replay played — every recorded drag was hiding them). Drags and clicks stay inert in a replay regardless
 *  (`onCardPointerDown` refuses them). */
export const selectTavernDrag = (s: DragSnapshot) => ({
  dragActive: s.drag?.active === true, dragUid: s.drag?.uid, dragSource: s.drag?.source,
  viewerDrag: s.drag?.active === true && s.drag.ghost !== true,
  dragTarget: s.drag?.view.target, dragCardId: s.drag?.view.cardId,
  castingSpell: s.castingSpell, castTargetUid: s.decision.castTargetUid, aimTargetUid: s.aimTargetUid,
  shopGapIndex: s.decision.shopGapIndex, collapsedLift: s.decision.collapsedLift,
});
export const selectWarbandDrag = (s: DragSnapshot) => ({
  dragActive: s.drag?.active === true, dragUid: s.drag?.uid, dragSource: s.drag?.source,
  viewerDrag: s.drag?.active === true && s.drag.ghost !== true,
  dragCardId: s.drag?.view.cardId,
  castingSpell: s.castingSpell, castTargetUid: s.decision.castTargetUid, aimTargetUid: s.aimTargetUid, aimHeldUid: s.aimHeldUid,
  gapIndex: s.decision.gapIndex,
  dropok: s.decision.overWarband || s.decision.wouldMagnetize, magTargetUid: s.magTargetUid,
});
export const selectHandDrag = (s: DragSnapshot) => ({
  dragActive: s.drag?.active === true, dragUid: s.drag?.uid, dragSource: s.drag?.source,
  viewerDrag: s.drag?.active === true && s.drag.ghost !== true,
  handGapIndex: s.decision.handGapIndex, handSlotW: s.handSlotW,
  // A shop card over the hand will buy it — glow the hand to confirm the drop target.
  canDropHand: s.drag?.active === true && s.drag.source === 'shop' && s.overZone === 'hand',
});

const TavernRow = memo(function TavernRow({
  frozen, replay, sbEnemyShown, sbEnemySnap, sbEditMode, onSbEnemyPointerDown, displayShop, heldUids, shopOrder,
  shopViews, refViewsByUid, heroArmed, heroTargetsTavern, heroAimLegal,
  tripleReadyUids, mateTripleUids, returningFromCombat, onCardPointerDown, spell, spellView, helpful, wasViews, dealOrder, rowRef,
}: {
  frozen: boolean; replay: ReturnType<typeof useCombatReplay> | null; sbEnemyShown: boolean;
  sbEnemySnap: BoardSnapshot | null; sbEditMode: boolean; onSbEnemyPointerDown: (e: React.PointerEvent) => void;
  displayShop: ShopCard[]; heldUids: ReadonlySet<string> | null;
  /** `run.shop`'s uid order — the dragged offer's home slot for the reorder slide (memoized by the caller). */
  shopOrder: readonly string[];
  shopViews: ReadonlyMap<string, CardView>; refViewsByUid: ReadonlyMap<string, CardView[]>;
  heroArmed: boolean; heroTargetsTavern: boolean; heroAimLegal: (uid: string) => boolean;
  tripleReadyUids: ReadonlySet<string>; returningFromCombat: boolean;
  /** DUOS: offers my teammate is one copy short of a Gild on (R-DUOS-MATE-TRIPLE-01). */
  mateTripleUids: ReadonlySet<string>;
  onCardPointerDown: (e: ReactPointerEvent) => void; spell: RunState['spell'];
  spellView: CardView | null;
  /** Smart Refreshes: what the last helpful Refresh did (a new object only when a Refresh changes it). */
  helpful: RunState['helpfulRefresh'];
  /** The warble: the offers it changed, as they were drawn (uid → offer and view). */
  wasViews: ReadonlyMap<string, { card: ShopCard; view: CardView }> | undefined;
  /** The Refresh deal: uid -> drop delay index (rightmost 0) while it runs (useShopDeal.ts). Never the spell. */
  dealOrder: ReadonlyMap<string, number> | undefined;
  /** The tavern `.row`, read once per Refresh to copy the outgoing offers. */
  rowRef: React.RefObject<HTMLDivElement>;
}) {
  const { dragActive, viewerDrag, dragUid, dragSource, dragTarget, dragCardId, castingSpell, castTargetUid, aimTargetUid, shopGapIndex, collapsedLift } = useDragSlice(selectTavernDrag);
  const draggingShop = dragActive && dragSource === 'shop';
  const isDragging = (uid: string): boolean => dragActive && dragUid === uid;
  // The spell is pinned at the END of the shop row, so buying it collapses like removing the last offer: treat
  // its index as the row length, and every minion offer (all before it) recentres a half slot to fill the gap.
  const draggedShopIdx = draggingShop
    ? dragUid === spell?.uid
      ? shopOrder.length
      : shopOrder.indexOf(dragUid ?? '')
    : -1;
  // Per-card slide offset (in slots) that opens the drop gap by shifting the cards themselves. A CSS
  // `transition: transform` (while dragging) glides these — the pre-emptive "make room" animation.
  const shopSlide = (i: number): number => {
    if (!draggingShop) return 0;
    if (shopGapIndex < 0) {
      // Buying: dragged up/down out of the shop far enough — close the gap the offer leaves behind. Same as the
      // warband: the row loses a card and re-centres, so survivors move a HALF slot toward centre (+0.5 before,
      // -0.5 after), not a full slot to the bought card's old spot.
      if (collapsedLift && draggedShopIdx >= 0)
        return i === draggedShopIdx ? 0 : i < draggedShopIdx ? 0.5 : -0.5;
      return 0;
    }
    if (i === draggedShopIdx) return 0;
    const p = i < draggedShopIdx ? i : i - 1;
    return (p < shopGapIndex ? p : p + 1) - i;
  };
  // SKINS (2026-09-28): the enemy row is the FOE's, so it paints with their recorded skins (or default art when
  // "Show opponent skins" is off); the shop offers below stay in your own scope.
  useBadgeOrder(rowRef);
  useHelpfulRefreshFx(helpful, rowRef); // Smart Refreshes: the magic over a helpful Refresh
  // Its warble: the row as it was drawn, for a moment. A changed offer is keyed apart while it shows its old card, so
  // the real one arrives as a new card: its numbers never roll from the other minion's, and it neither drops nor pops in.
  const was = useRefreshWarble(helpful, rowRef) ? wasViews : undefined;
  const warped = (uid: string): boolean => !was && !!wasViews?.has(uid);
  const foeSkins = useCombatFoeSkins();
  const sbFoeSkins = useOpponentSkins(sbEnemySnap?.cosmetics);
  return (
      <div className={`zone${frozen ? ' frozen' : ''}`} data-zone="tavern">
        <div className="row" ref={rowRef}>
          {replay ? (
            <MinionSkins snapshot={foeSkins}>
            {replay.visibleFrame.enemy.map((u) => (
              <Unit
                key={u.uid}
                u={u}
                side="foe"
                anim={replay.anims[u.uid]}
                triggered={replay.triggerUids.has(u.uid)}
                rallyPulse={replay.rallyPulseUids.get(u.uid)}
                watcherPulse={replay.watcherPulseUids.get(u.uid)}
                framePulse={replay.framePulseUids.get(u.uid)}
                holdStep={replay.done}
              />
            ))}
            </MinionSkins>
          ) : sbEnemyShown ? (
            <MinionSkins snapshot={sbFoeSkins}>{
            /* SANDBOX: the board pinned for the coming fight, shown in the row enemies actually occupy — so
               the on-screen distance an effect travels here is the distance it will travel in the real fight.
               Gated on `run.sandbox` (belt-and-braces alongside the store flag) and nested INSIDE the
               non-fighting branch, so a live combat can never be affected by this toggle. */
            (sbEnemySnap?.minions ?? []).map((m, i) => (
              <Card
                onBoard
                key={`sbfoe-${i}`}
                uid={`sbfoe-${i}`}
                card={{
                  name: CARD_INDEX[m.cardId]?.name ?? m.cardId,
                  cardId: m.cardId,
                  tribe: CARD_INDEX[m.cardId]?.tribe ?? 'neutral',
                  attack: m.attack,
                  health: m.health,
                  keywords: m.keywords ?? [],
                  golden: m.golden ?? false,
                  text: CARD_INDEX[m.cardId]?.text ?? '',
                  tier: CARD_INDEX[m.cardId]?.tier,
                  grantedTriggers: grantedTriggersOfBoard(m), // granted Echo / graft on the medallion (R-MEDAL-GRANTED-01)
                }}
                onPointerDown={sbEditMode ? onSbEnemyPointerDown : undefined}
              />
            ))}</MinionSkins>
          ) : (
          <>
          {displayShop.map((o, i) => (
            <Fragment key={o.uid}>
              {/* Gap opened by sliding the offers (`slideDir`); the dragged offer stays here invisible
                  (`dimmed`) to hold its slot — same model as the warband, no re-centre jerk. */}
              {heldUids?.has(o.uid) ? (
                // A just-consumed slot, held open (invisible, opacity 0 via `dragsrc`) so the survivors don't
                // reflow until the ghost has been pulled into the eater. `.card.compact` gives it the exact slot
                // width; `data-uid` keeps FLIP counting it, so `flipKey` is unchanged and nothing moves yet.
                <div className="card compact dragsrc" data-uid={o.uid} aria-hidden="true" />
              ) : (
              <Card
                key={was?.has(o.uid) ? 'was' : 'now'}
                uid={o.uid}
                slideDir={shopSlide(i)}
                dimmed={isDragging(o.uid)}
                card={was?.get(o.uid)?.view ?? shopViews.get(o.uid)!}
                refCards={refViewsByUid.get(o.uid)}
                dragging={viewerDrag}
                highlight={(heroArmed && heroTargetsTavern && heroAimLegal(o.uid)) || (castingSpell && !(o.golden && CARD_INDEX[dragCardId ?? '']?.targetNoGolden) && (dragTarget === 'any' || (!!o.starform && starformSpellAimsToken(CARD_INDEX[dragCardId ?? ''] ?? {}))))}
                targeted={(heroArmed && heroTargetsTavern && aimTargetUid === o.uid) || castTargetUid === o.uid}
                tripleReady={!was?.has(o.uid) && tripleReadyUids.has(o.uid)}
                mateTriple={!was?.has(o.uid) && mateTripleUids.has(o.uid)}
                contraband={(was?.get(o.uid)?.card ?? o).contraband}
                enchanted={o.enchanted}
                suppressPop={returningFromCombat || warped(o.uid)}
                dealIndex={warped(o.uid) ? undefined : dealOrder?.get(o.uid)}
                onPointerDown={heroArmed ? undefined : onCardPointerDown}
              />
              )}
            </Fragment>
          ))}
          {spell && (
            <Card
              key={was?.has(spell.uid) ? `${spell.uid}:was` : spell.uid}
              uid={spell.uid}
              suppressPop={warped(spell.uid)}
              dimmed={draggingShop && dragUid === spell.uid}
              card={was?.get(spell.uid)?.view ?? spellView!}
              dragging={viewerDrag}
              dealIndex={warped(spell.uid) ? undefined : dealOrder?.get(spell.uid)}
              onPointerDown={heroArmed ? undefined : onCardPointerDown}
            />
          )}
          </>
          )}
        </div>
      </div>
  );
});

/** The warband zone: your board (or, in combat, your units). Memoized the same way as `TavernRow`. */
const WarbandRow = memo(function WarbandRow({
  replay, displayBoard, boardOrder, boardAligns, boardViews, refViewsByUid, heroArmed, heroAimLegal,
  isPendingTarget, soulboundUids, battlecryUids, eotProcUids,
  summonDelayUids, electrifyUids, karwindFlameUids,
  returningFromCombat, hasPendingTarget, onCardPointerDown, destroyPopMs,
}: {
  /** The destroy beat's window this commit (ms), when it holds an arrival's pop (`destroyBeat.ts`); else undefined. */
  destroyPopMs?: number;
  replay: ReturnType<typeof useCombatReplay> | null; displayBoard: BoardCard[];
  /** `run.board`'s uid order — the dragged minion's home slot for the reorder slide (memoized by the caller). */
  boardOrder: readonly string[];
  boardAligns: ReturnType<typeof alignmentsOf> | undefined;
  boardViews: ReadonlyMap<string, CardView>; refViewsByUid: ReadonlyMap<string, CardView[]>;
  heroArmed: boolean; heroAimLegal: (uid: string) => boolean; isPendingTarget: (uid: string) => boolean;
  soulboundUids: ReadonlySet<string>; battlecryUids: ReadonlySet<string>;
  eotProcUids: ReadonlySet<string>; eotPulseUids: ReadonlySet<string>; summonDelayUids: ReadonlySet<string>;
  electrifyUids: ReadonlySet<string>; karwindFlameUids: ReadonlySet<string>;
  returningFromCombat: boolean; hasPendingTarget: boolean; onCardPointerDown: (e: ReactPointerEvent) => void;
}) {
  const { dragActive, viewerDrag, dragUid, dragSource, dragCardId, castingSpell, castTargetUid, aimTargetUid, aimHeldUid, gapIndex, dropok, magTargetUid } = useDragSlice(selectWarbandDrag);
  // A `targetNoGolden` spell (Handout, CueBee's Pass) lights no Golden minion (R-DUOS-PASS-GOLDEN-TARGET-01).
  // Second Draft (`targetNotCards`) lights no Recaller, through the same shared refusal.
  const castDef = castingSpell ? CARD_INDEX[dragCardId ?? ''] : undefined;
  const castRefused = (m: { golden?: boolean; cardId: string }): boolean => !!castDef && spellRefusesTarget(castDef, m);
  const draggingBoard = dragActive && dragSource === 'board';
  const isDragging = (uid: string): boolean => dragActive && dragUid === uid;
  // The dragged card STAYS in the row (rendered invisible via `dimmed`) so its slot holds the row width —
  // that's what stops the neighbours re-centring inward the instant you lift it (the "snap in then back out").
  // The gap moves via per-card slide transforms (see `boardSlide`), not by removing the card.
  const draggedBoardIdx = draggingBoard ? boardOrder.indexOf(dragUid ?? '') : -1;
  const boardSlide = (i: number): number => warbandSlide(i, draggedBoardIdx, draggingBoard, gapIndex);
  const minionRow = useRef<HTMLDivElement>(null);
  useBadgeOrder(minionRow);
  return (
      <div className={`zone${dropok ? ' dropok' : ''}`} data-zone="warband" style={destroyPopMs ? ({ '--pop-delay': `${destroyPopMs}ms` } as CSSProperties) : undefined}>
        <div className="row warband" ref={minionRow}>
          {replay ? (
            replay.visibleFrame.player.map((u) => (
              <Unit
                key={u.uid}
                u={u}
                side="you"
                anim={replay.anims[u.uid]}
                triggered={replay.triggerUids.has(u.uid)}
                rallyPulse={replay.rallyPulseUids.get(u.uid)}
                watcherPulse={replay.watcherPulseUids.get(u.uid)}
                framePulse={replay.framePulseUids.get(u.uid)}
                holdStep={replay.done}
              />
            ))
          ) : (
            <>
              {displayBoard.map((m, i) => (
                <Fragment key={m.uid}>
                  {/* No drop-slot element: the gap is opened by shifting the cards via `slideDir` (a CSS
                      transition glides it). The dragged card stays here rendered invisible (`dimmed`) so its
                      slot holds the row width — no re-centre jerk on pickup. */}
                  <Card
                    onBoard
                    shopWarband
                    uid={m.uid}
                    align={boardAligns?.[i]}
                    slideDir={boardSlide(i)}
                    dimmed={isDragging(m.uid)}
                    card={boardViews.get(m.uid)!}
                    refCards={refViewsByUid.get(m.uid)}
                    dragging={viewerDrag}
                    highlight={(heroArmed && heroAimLegal(m.uid)) || (castingSpell && !castRefused(m)) || isPendingTarget(m.uid)}
                    targeted={((heroArmed || isPendingTarget(m.uid)) && aimTargetUid === m.uid) || castTargetUid === m.uid || aimHeldUid === m.uid}
                    soulbound={soulboundUids.has(m.uid)}
                    battlecry={battlecryUids.has(m.uid) || eotProcUids.has(m.uid)}
                    // Medallion: a Battlecry / an officially-firing End-of-Turn pulses (ring); a cadence
                    // card that only ticked this turn (proc'd but not complete) just glows.
                    popDelay={summonDelayUids.has(m.uid)}
                    electrify={electrifyUids.has(m.uid) || magTargetUid === m.uid}
                    karwind={karwindFlameUids.has(m.uid) ? 'haze' : false}
                    suppressPop={returningFromCombat}
                    onPointerDown={heroArmed || hasPendingTarget ? undefined : onCardPointerDown}
                  />
                </Fragment>
              ))}
            </>
          )}
        </div>
      </div>
  );
});

/** The hand zone: the fanned hand + the grant previews. Memoized like the other rows; `handSlotW` is the drag's
 *  measured slot spacing passed as a value (it was read off a ref at render). */
/** One shared empty uid set (a stable reference, so a memoized row sees no change). */
const NO_UIDS: ReadonlySet<string> = new Set<string>();

const HandRow = memo(function HandRow({
  gambleHand, handOrder, goldSpentRun, tier, wave, handViews, fadeDelays, refViewsByUid, combatHandSummoned,
  onCardPointerDown, handPreviewViews, handPreviewSpent, mateTripleUids,
}: {
  /** DUOS: held cards my teammate is one copy short of a Gild on (R-DUOS-MATE-TRIPLE-01). */
  mateTripleUids: ReadonlySet<string>;
  /** Whispers dissipating at End of Turn: uid -> fade delay ms (`whisperDissipate.ts`). */
  fadeDelays: ReadonlyMap<string, number> | null;
  gambleHand: BoardCard[];
  /** `run.hand`'s uid order — the dragged card's home slot for the reorder slide (memoized by the caller). */
  handOrder: readonly string[];
  goldSpentRun: number; tier: number; wave: number;
  handViews: ReadonlyMap<string, CardView>; refViewsByUid: ReadonlyMap<string, CardView[]>;
  combatHandSummoned: ReadonlySet<string> | null;
  onCardPointerDown: (e: ReactPointerEvent) => void; handPreviewViews: CardView[];
  /** Per preview: a copy was summoned from this mid-fight grant (greyed for the fight, R-HAND-GRANT-SUMMON-01). */
  handPreviewSpent: readonly boolean[] | null;
}) {
  const { dragActive, viewerDrag, dragUid, dragSource, handGapIndex, handSlotW, canDropHand } = useDragSlice(selectHandDrag);
  const isDragging = (uid: string): boolean => dragActive && dragUid === uid;
  // Hand reorder slide (mirror of shopSlide). Reorder mode = the dragged HAND card sits DOWN in the hand
  // region (its centre below the play line), not lifted up to play/cast — then the gap opens at the drop
  // index and every OTHER hand card shifts one slot when the gap crosses it. `handSlidePx` (in the JSX)
  // multiplies this by the measured overlap spacing so the fan parts by exactly one slot.
  const draggingHand = dragActive && dragSource === 'hand';
  const draggedHandIdx = draggingHand ? handOrder.indexOf(dragUid ?? '') : -1;
  // `handGapIndex` (the drop slot for a hand reorder) comes from `deriveDragDecision` (the move flush).
  const handSlide = (i: number): number => {
    if (!draggingHand || handGapIndex < 0 || i === draggedHandIdx) return 0;
    const p = i < draggedHandIdx ? i : i - 1;
    return (p < handGapIndex ? p : p + 1) - i;
  };
  return (
      <div
        className={`zone${canDropHand ? ' dropok' : ''}`}
        data-zone="hand"
      >
        <div className="row hand">
          {gambleHand.map((m, i) => {
            // Fan splay: each card tilts ~1.8° more than its neighbour out from the centre (capped at ±7° so a
            // big hand never over-fans; a lone card sits straight). The rotation is applied in CSS via the
            // `--fan-rot` var (see `.row.hand .card` in styles.css); it stays fanned through drags.
            const n = gambleHand.length;
            const fanRot = n <= 1 ? 0 : Math.max(-7, Math.min(7, (i - (n - 1) / 2) * 1.8));
            // Locked cards are greyed + padlocked (and can't be played). TWO meters feed this:
            // Disco Dan's Setlist locks until a SHOP TIER, Brackus's Summit until a run GOLD SPEND — the
            // label shows whichever applies, with the gold one counting down so the wait is legible.
            const goldSpent = goldSpentRun;
            const tierLocked = !!m.lockedUntilTier && tier < m.lockedUntilTier;
            const goldLocked = !!m.lockedUntilGoldSpent && goldSpent < m.lockedUntilGoldSpent;
            // Hourglass Reserve's pick is "locked in hand until next turn" (`lockedUntilWave`). The reducer
            // already refuses to play it, but this lock was missing here — so it was functionally locked while
            // still LOOKING playable (owner 2026-07-24). It now wears the same greyed padlock treatment as
            // Disco Dan's tier lock and Brackus's gold lock.
            const waveLocked = !!m.lockedUntilWave && wave < m.lockedUntilWave;
            const locked = tierLocked || goldLocked || waveLocked || !!m.lockedUntilEpicRune;
            const lockLabel = tierLocked
              ? `Tier ${m.lockedUntilTier}`
              : goldLocked
                ? `${m.lockedUntilGoldSpent! - goldSpent} Gold`
                : waveLocked
                  // Turns left (Soren x Genesis locks a copy for 3 turns): the last locked turn reads "Next turn".
                  ? m.lockedUntilWave! - wave > 1 ? `${m.lockedUntilWave! - wave} turns` : 'Next turn'
                  : m.lockedUntilEpicRune
                    ? 'Epic rune' // Guardian × Ancient of Genesis
                    : undefined;
            return (
              <Card
                key={m.uid}
                uid={m.uid}
                card={handViews.get(m.uid)!}
                refCards={refViewsByUid.get(m.uid)}
                dragging={viewerDrag}
                dimmed={isDragging(m.uid)}
                spent={combatHandSummoned?.has(m.uid) ?? false}
                handSlidePx={toStage(handSlide(i) * handSlotW)} /* handSlotW is measured (screen) -> stage px (stage.ts) */
                fanRot={fanRot}
                dissipate={fadeDelays?.get(m.uid)}
                onPointerDown={onCardPointerDown}
                locked={locked}
                lockLabel={lockLabel}
                mateTriple={mateTripleUids.has(m.uid)}
                forceFull
                plated
              />
            );
          })}
          {/* Cards an End-of-Turn beat or a combat effect just granted, so the hand grows at the moment the
              effect fires (the real commit lands later, at `faceOmen` / `settleCombat`). See `handPreviews`. */}
          {handPreviewViews.map((view, i) => (
            /* `plated` to match the real hand cards exactly — the preview is swapped for the committed card,
               and an unplated preview made that swap read as a flicker. */
            <Card key={`grant-${i}`} card={view} spent={handPreviewSpent?.[i] ?? false} suppressPop forceFull plated />
          ))}
        </div>
      </div>
  );
});

/**
 * `render:recruit` (perf export): render body + React reconciliation + DOM commit for ONE `Recruit` render — the
 * delta from `renderStart` (top of `Recruit`'s body) to this layout effect. Its own component (perf 2026-09-17)
 * placed AFTER the rows and BEFORE `RowFlip`, so that in tree order it still runs after every card's own layout
 * effect and before the FLIP (timed separately) — exactly where the inline effect used to sit — and so that a
 * row re-rendering on its own (a drag decision, which no longer touches `Recruit`) records nothing here.
 * `render:combat` while a combat is on screen: a beat's React commit is a different cost from a shop commit.
 */
const RenderMark = memo(function RenderMark({ start, phase }: { start: number; phase: RunState['phase'] }) {
  useLayoutEffect(() => { perfMonitor.record(phase === 'combat' ? 'render:combat' : 'render:recruit', performance.now() - start); });
  return null;
});

/** The mutable bookkeeping the FLIP runner shares with `Recruit`'s handlers — created once in `Recruit` (the
 *  drop handlers and the End-of-Turn presenters write into it) and handed to `RowFlip` as one stable object. */
interface FlipRefs {
  commitRectsRef: { current: CommitSweep | null };
  handPlaySnapRef: { current: boolean };
  handFlipRef: { current: Map<string, number> | null };
  handFlipSelRef: { current: string | null };
  placePendingRef: { current: { uid: string; sel: string; from: BuyFrom } | null };
  shiftHoldRef: { current: number };
  shopRectsRef: { current: { prev: Map<string, { cx: number; cy: number; w: number; h: number }>; cur: Map<string, { cx: number; cy: number; w: number; h: number }> } };
  lastCentreRef: { current: Map<string, { x: number; y: number; w: number }> };
  departedCentreRef: { current: Map<string, { x: number; y: number; w: number }> };
  prevShopFxSeq: { current: number | undefined };
  preFiredEchoRef: { current: Set<string> };
}

const selectFlipDrag = (s: DragSnapshot) => ({
  dragActive: s.drag?.active === true, gapIndex: s.decision.gapIndex, shopGapIndex: s.decision.shopGapIndex, collapsedLift: s.decision.collapsedLift,
});

/**
 * THE ROW FLIP RUNNER (perf 2026-09-17) — the three layout effects that must run in the commit where a warband /
 * tavern card moves: the shop-death cue (which reads the PREVIOUS layout and arms the shift hold), the FLIP
 * itself, and the last-centre refresh. They used to be `Recruit`'s own layout effects, keyed on a `flipKey` that
 * folded in the live drop-gap indices — so the drag's decision HAD to re-render `Recruit` for the cards to
 * slide. The gap indices now come from `dragStore`; this component subscribes to them, re-renders (returning
 * nothing) when they move, and runs the FLIP in that commit, right after the rows have committed their slides.
 * Declaration order inside is load-bearing and unchanged: cue → snapshot → FLIP → refresh.
 */
const RowFlip = memo(function RowFlip({ strikes, slotOpenMs, rowsKey, shopFxSeq, shopDeathFx, findEl, refs }: {
  /** The hits of this action (R-FX-SHOP-STRIKE-01): a minion one killed stands until it lands, and the row holds still for it. */
  strikes: StrikePlan | null;
  /** How long a destroyed body's slot stays open for Sylus's repeats (R-SYLUS-ECHO-AGAIN-01); 0 = none. */
  slotOpenMs: number;
  /** Row composition + order (shop uids · spell · board uids) — the non-pointer half of the FLIP key. */
  rowsKey: string;
  shopFxSeq: RunState['shopFxSeq']; shopDeathFx: RunState['shopDeathFx'];
  findEl: (uid: string) => Element | null; refs: FlipRefs;
}) {
  const { dragActive, gapIndex, shopGapIndex, collapsedLift } = useDragSlice(selectFlipDrag);
  const { commitRectsRef, handPlaySnapRef, handFlipRef, handFlipSelRef, placePendingRef, shiftHoldRef, shopRectsRef, lastCentreRef, departedCentreRef, prevShopFxSeq, preFiredEchoRef } = refs;
  // THE SHOP DESTROY (R-SHOP-DESTROY-FX-01): every board card's last node + offset box, refreshed in the same pass as
  // `lastCentreRef` (no extra layout read), so the cue effect can stand a ghost where a destroyed body was.
  const lastBoxRef = useRef<Map<string, ShopDestroyBox & { rect: { left: number; top: number; width: number; height: number } }>>(new Map());
  useEffect(() => () => { clearShopDestroyGhosts(); clearRiseReturns(); }, []);
  // A RESIZE re-lays both rows out under cards that did not move, so the last commit sweep no longer describes the
  // screen: drop it, and the next row change snaps instead of flinging every survivor in from the old layout (the
  // same stale-baseline fault as the Growth report, `commitFlip.ts`). One listener, no layout read.
  useEffect(() => {
    const drop = (): void => { commitRectsRef.current = null; };
    window.addEventListener('resize', drop);
    return () => window.removeEventListener('resize', drop);
  }, [commitRectsRef]);
  /**
   * THE SHOP'S DEATH CUES (owner 2026-08-28) — see the block comment above `FlipRefs`' owner in `Recruit`.
   *   · an Echo TRIGGERED    → `pixiFx.deathrattle` — the painted skull-shatter.
   *   · a body DIED          → the authored `death-dissolve` def.
   *   · a body that is RISING → neither: it re-forms rather than dissolving.
   * POSITION. A dead body is already off the board by the time this runs, so `findEl` cannot find it. The
   * cache below keeps the last known centre of every board card; this effect reads it BEFORE the refresh
   * effect (declared after it, so it runs after) overwrites it with the new layout.
   */
  useLayoutEffect(() => {
    const seq = shopFxSeq;
    if (seq === undefined || seq === prevShopFxSeq.current) return;
    prevShopFxSeq.current = seq; // advance FIRST — fires exactly once per action, like the Ruby cue above
    const cues = shopDeathFx ?? [];
    const cfg = getShopDeathFxConfig(); // read at FIRE TIME, so a tuner edit applies to the next death
    // WHICH BODIES DIED THIS ACTION. An Echo belonging to a dying body must play WHERE THE CARD WAS (owner
    // 2026-08-28) — so for those we go straight to the last-known centre and never consult the live DOM,
    // where the uid is either absent or, after a Rise, a DIFFERENT body standing in its place.
    const dying = new Set(cues.filter((f) => f.kind === 'death').map((f) => f.uid));
    const rises = pairShopRises(cues), rebirths = pairShopRises(cues, true);
    const fellAs = (risen: string): string => [...rises, ...rebirths].find(([, r]) => r === risen)?.[0] ?? risen;
    // Hold the row for the NEXT commit's slide. Set here rather than in the FLIP effect because only
    // this one knows a death happened; the FLIP effect sees an ordinary board change.
    if (dying.size > 0) shiftHoldRef.current = Math.max(0, cfg.shiftDelayMs, slotOpenMs, strikes ? strikes.landedAt + (strikes.struckAt.size > 0 ? STRIKE.fallen : STRIKE.read) : 0);
    /** How much later than usual this body dies: it was killed by a hit that has to land first. */
    const lateBy = (uid: string): number => strikes?.struckAt.get(uid) ?? 0;
    let hitsEnd = strikes ? strikes.landedAt + STRIKE.read : 0;
    // THE DESTROY GHOST (owner 2026-12-04, R-SHOP-DESTROY-FX-01): the body is already gone from this commit, so a copy
    // of its last node stands in its old slot and plays combat's death (struck dip, then the pop or the fade). Stood up
    // HERE, before paint, so no frame shows the slot empty. Its smoke rides the remembered rect (below).
    // THE DESTROY BEAT (owner 2026-12-04, `choreographer/destroyBeat.ts`): several destroys stagger, each with combat's
    // death sound as it starts, and the window they reserve is published for this action's other watchers (the
    // arrivals' dust and pop, the buff wave and its numbers), which start when it ends.
    const destroyedRect = new Map<string, { left: number; top: number; width: number; height: number }>();
    /** When each ghost starts, ms from this commit: its smoke starts with it. */
    const ghostDelay = new Map<string, number>();
    if (cfg.deathEnabled) {
      const reduced = prefersReducedMotion();
      const rapid = shopInputRapid();
      let k = 0;
      for (const plan of planShopDestroys(cues)) {
        const box = lastBoxRef.current.get(plan.uid);
        if (!box || box.el.isConnected) continue; // never measured, or still on the board (not a departure)
        const late = lateBy(plan.uid), delayMs = late > 0 ? late : fallLeadMs() + k * DESTROY_BEAT.staggerMs;
        // A Rising body's sound is its return (the `rise` cue); every other death rings combat's death bed.
        const played = playShopDestroyGhost(plan.uid, box, plan.variant === 'pull' && !cfg.echoEnabled ? 'pop' : plan.variant, { reduced, rapid, delayMs, ...(plan.variant !== 'fade' ? { onStart: () => sfx.death() } : {}) });
        if (played <= 0) continue;
        if (late > 0) hitsEnd = Math.max(hitsEnd, late + shopDestroyBeatMs(1, { reduced, rapid })); else k++;
        ghostDelay.set(plan.uid, delayMs);
        if (plan.smoke && !reduced) destroyedRect.set(plan.uid, box.rect);
      }
      startShopDestroyBeat(Math.max(hitsEnd, k > 0 ? fallLeadMs() + shopDestroyBeatMs(k, { reduced, rapid }) : 0));
      // A RISE (R-FX-RISE-RETURN-01): the fallen body's copy comes apart where combat's would (after its dip), the pieces are drawn to
      // where the new body stands, and that body shows on the frame it lands. The landing is when it always was.
      const landsAfter = Math.max(0, cfg.deathDelayMs + RISE_REFORM_MS);
      if (!reduced && cues.some((c) => c.kind === 'death' && c.rise)) {
        const row = Array.from(document.querySelectorAll<HTMLElement>(FLIP_SEL_WARBAND), (el) => el.dataset.uid ?? '');
        const came = row.filter((uid) => !lastBoxRef.current.has(uid) && uid !== placePendingRef.current?.uid);
        for (const [died, ahead] of shopRisesAhead(cues, came, row.length >= CONFIG.boardMax)) {
          const starts = ghostDelay.get(died), risen = rises.get(died), body = risen === undefined ? null : findEl(risen);
          if (starts === undefined || (ahead.returns && !body)) continue;
          const lands = landsAfter + lateBy(died);
          body?.setAttribute('data-risewait', '');
          if (body) shopTimeout(() => body.removeAttribute('data-risewait'), lands + 60); // …whatever else happens
          const breaks = Math.min(lands - 60, starts + (rapid ? 0 : SHOP_DESTROY_FX.struckMs));
          shopTimeout(() => {
            const ghost = shopDestroyGhostOf(died);
            if (!ahead.returns && (ghost?.querySelector('.rebirthcard') || ghost?.matches('.rebirthcard'))) { burnRebirth(died, ghost, { returns: false }); return; } // a Rebirth with no room
            // One that cannot return goes at twice the pace: what took its place is there in a third of a second.
            if (!breakRise(died, ghost, { ahead, speed: ahead.returns ? 1 : 2 })) return;
            sfx.rebornShatter();
            if (risen !== undefined) gatherRise(died, lands - breaks, findEl(risen));
          }, breaks);
        }
        // A REBIRTH (R-REBIRTH-FX-01), the same way: its copy burns down, and white streams run up where the new body stands.
        for (const [died, risen] of rebirths) {
          const starts = ghostDelay.get(died), body = findEl(risen);
          if (starts === undefined || !body) continue;
          const lands = Math.max(0, cfg.deathDelayMs + REBIRTH_REFORM_MS) + lateBy(died), breaks = Math.min(lands - 60, starts + (rapid ? 0 : SHOP_DESTROY_FX.struckMs)), gathers = Math.max(breaks, lands - REBIRTH.gather);
          body.setAttribute('data-risewait', '');
          shopTimeout(() => body.removeAttribute('data-risewait'), lands + 60);
          shopTimeout(() => { burnRebirth(died, shopDestroyGhostOf(died), { returns: true, to: body }); }, breaks);
          shopTimeout(() => gatherRebirth(died, lands - gathers, findEl(risen)), gathers);
        }
      }
    }
    for (const fx of cues) {
      const cached = lastCentreRef.current.get(fx.uid);
      const live = dying.has(fx.uid) ? null : findEl(fx.uid);
      const base = live
        ? (() => { const r = live.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width }; })()
        : cached;
      if (!base) continue;
      const at = { x: base.x + cfg.offsetX, y: base.y + cfg.offsetY, w: base.w * cfg.sizeScale };
      const fire = (): void => {
        if (fx.kind === 'echo') { if (dying.has(fx.uid)) hurryShopDamage(fx.uid); pixiFx.deathrattle(at.x, at.y, at.w, null, 1, { card: () => (dying.has(fx.uid) ? shopDestroyGhostOf(fx.uid) : findEl(fx.uid)), lives: !dying.has(fx.uid) && live !== null }); return; }
        // A RISEN body has returned (owner 2026-09-09): combat's reborn re-form on the new card, one beat after the
        // death it followed. `base` was read from the live, freshly-mounted element above.
        // A REBIRTH return lands in its own white (cross-phase: the same one combat plays).
        if (fx.kind === 'rise') { const body = findEl(fx.uid) as HTMLElement | null; body?.removeAttribute('data-risewait'); (fx.rebirth ? reformRebirth : reformReborn)(body, fellAs(fx.uid)); return; }
        // A body that will Rise dies IN FULL first (dissolve here, its Echo skull on its own cue) — the return is
        // the `rise` cue above, not a bloom in place (owner 2026-09-09: "just as if it had happened in combat").
        if (!canPlayDefs()) return;
        // The body has left the DOM, so the smoke anchors on the rect it was last measured at (a uid lookup finds
        // nothing, which is why this smoke never played before 2026-12-04). Only a plain death smokes: an Echo body
        // has its skull, a Rising one its re-form, and reduced motion is the plain fade.
        const rect = destroyedRect.get(fx.uid);
        const anchors = rect ? combatAnchorsFromRects({ source: null, target: rect, viewport: { w: window.innerWidth, h: window.innerHeight } }) : null;
        if (anchors) playDef('death-dissolve', anchors, { uids: { source: null, target: fx.uid } });
      };
      if (fx.kind === 'echo' && preFiredEchoRef.current.delete(fx.uid)) continue; // the lead already played it
      if (fx.kind === 'echo' && !cfg.echoEnabled) continue;
      if (fx.kind === 'death' && !cfg.deathEnabled) continue;
      const delay = (fx.kind === 'echo' ? cfg.echoDelayMs : fx.kind === 'rise' ? cfg.deathDelayMs + (fx.rebirth ? REBIRTH_REFORM_MS : RISE_REFORM_MS) : cfg.deathDelayMs) + (fx.kind === 'death' ? ghostDelay.get(fx.uid) ?? 0 : fx.kind === 'echo' ? lateBy(fx.uid) : lateBy(fellAs(fx.uid)));
      if (fx.kind === 'echo') (isGrim(fx.cardId) ? noteEchoSkull : noteEchoBurst)(fx.uid, Math.max(0, delay)); // his mask rises out of it (and what overflowed leaps after it)
      if (delay > 0) shopTimeout(fire, delay); else fire();
    }
  }, [shopFxSeq, shopDeathFx, findEl, strikes]);

  // FLIP key tracks row composition + order AND the live drop-slot index, so cards slide smoothly *as the
  // gap moves during a drag* (not just on drop). GSAP Flip animates this robustly — it reads in a batch,
  // uses GPU transforms, and blends interruptions natively, so rapid gap moves don't storm the way the old
  // hand-rolled FLIP did (which is why that one had to be limited to discrete changes).
  const flipKey = rowsKey + '|' + shopGapIndex + '|' + gapIndex + '|' + (collapsedLift ? '1' : '0');
  // Snapshot each shop card's centre + size (declared in Recruit, near the consume state that also reads it).
  // SKIPPED WHEN THE TAVERN CANNOT HAVE MOVED (gameplay perf 2026-10-09): the flip key also carries the WARBAND's
  // drop gap, so a board drag re-ran this sweep on every slot crossing, a `getBoundingClientRect` per shop card
  // right after the row's own writes (a forced style + layout each time: 71 ms across three board drags in the
  // heavy-shop capture). The tavern only re-lays out when its own composition, its own gap or the lifted-card
  // collapse changes, so the sweep keys on exactly those; an identical sweep would only have copied `cur` to
  // `prev` with the same rects.
  const tavernLayoutKey = rowsKey + '|' + shopGapIndex + '|' + (collapsedLift ? '1' : '0');
  const lastTavernSweepRef = useRef<string | null>(null);
  useLayoutEffect(() => {
    if (dragActive && lastTavernSweepRef.current === tavernLayoutKey) return;
    lastTavernSweepRef.current = tavernLayoutKey;
    const cur = new Map<string, { cx: number; cy: number; w: number; h: number }>();
    for (const el of document.querySelectorAll<HTMLElement>('[data-zone="tavern"] .card[data-uid]')) {
      const uid = el.dataset.uid;
      if (!uid) continue;
      const r = el.getBoundingClientRect();
      if (r.width === 0) continue; // an unlaid-out / hidden card measures at the corner — skip it
      // An eaten card's held slot is an empty box with no height: it keeps the height the card had.
      cur.set(uid, { cx: r.left + r.width / 2, cy: r.top + r.height / 2, w: r.width, h: r.height || shopRectsRef.current.cur.get(uid)?.h || r.width });
    }
    shopRectsRef.current = { prev: shopRectsRef.current.cur, cur };
  }, [flipKey]);

  // The row FLIP for COMMITTED moves (a drop, a sell, a summon): a manual per-card slide off the sweeps below.
  // Newly-mounted cards (a freshly bought/played card) aren't in the prior sweep, so they pop in (cardpop) instead
  // of sliding from nowhere; removed cards (sold) just leave. DURING a drag this effect writes and reads nothing
  // (R-PHONE-DRAG-02): the pre-emptive parting is the cards' CSS transition (see the dragging branch below).
  useLayoutEffect(() => {
   // Timed as `layout:flip` (perf export): GSAP Flip animation + the forced reflows + the per-commit
   // Flip.getState / commitRects rebuild (O(cards) offsetLeft reads). Runs on every flipKey change — a heavy
   // branch here is the fanout-frame cost that's neither the sim nor the weld FX.
   perfMonitor.measure('layout:flip', () => {
    // Consumed once: the hold applies to the single commit that follows the death, never to later ones.
    const shiftHold = shiftHoldRef.current;
    shiftHoldRef.current = 0;
    const draggingNow = dragActive;
    // SPLIT INTO ITS TWO HALVES (perf, 2026-09-15): `layout:flip:write` is the animation branch — Flip.from
    // or the manual tweens — and `layout:flip:read` is the state capture (Flip.getState / the offsetLeft
    // sweep). The 2026-09-11 capture put this effect at ~7.3 ms mean, 98% of it during drags, and could not
    // say which half; nested spans make `layout:flip` itself ~0 self time so the offenders list charges the
    // halves, not the wrapper.
    //
    // THE SWEEP COMES FIRST (perf 2026-09-17). The offsetLeft sweep used to run AFTER the write pass, which
    // made it a third forced layout on a drop commit (kill-transition reflow, tween seeds, then this) and a
    // second one on every other commit. `offsetLeft` is a LAYOUT position — transform-immune, so no write in
    // this effect can change it — and reading it on the flush React's own DOM writes already made unavoidable
    // costs nothing extra. The commit branch below then diffs this sweep against the previous one, so a commit
    // that moved nothing (a roll) writes nothing and forces nothing. A drag commit forces nothing at all.
    const flipCfg = getFlipConfig();
    let commitLefts: Map<string, number> | null = null;
    if (!draggingNow) perfMonitor.measure('layout:flip:read', () => {
      // Persist each flipping card's LAYOUT left (offsetLeft — transform-immune, so a capture taken while a
      // prior tween is still mid-flight records the true resting spot) for the NEXT commit's manual FLIP — and
      // for THIS commit's, which diffs it against the previous sweep below. Not refreshed during a drag: the
      // commit branch never runs mid-drag, the drop's own commit lands in the `handPlaySnapRef` branch, and a
      // drag that ends in a snap-back changed no layout at all.
      commitLefts = new Map(
        Array.from(document.querySelectorAll<HTMLElement>(FLIP_SELECTOR), (el) => [el.dataset.uid ?? '', el.offsetLeft]),
      );
    });
    perfMonitor.measure('layout:flip:write', () => {
      /**
       * Slide every card that MOVED since the previous commit's sweep, from its old spot home — off the offsetLeft
       * sweeps alone, so it reads nothing new. HOW FAR, and whether anything moved at all, is `commitFlipDeltas`
       * (R-PRESENT-14): a delta only when the rows themselves changed, so a spell cast or a resize slides nothing.
       * `dropSel` is the row a drop commit already animates off its own drop-time capture; those cards are left to
       * it (`commitSlidePlan`, R-SLIDE-01). Used by the no-drag commit branch (a sell, a summon, an effect) for
       * every card, and by the drop branch for the row the card was NOT dragged in — a drag-buy that completes a
       * triple empties copies out of the warband, and a played minion's Shout can take a card out of the shop.
       */
      const slideFromSweep = (dropSel: string | null): void => {
        const all = Array.from(document.querySelectorAll<HTMLElement>(FLIP_SELECTOR));
        const inDrop = (el: HTMLElement): boolean => dropSel !== null && el.matches(dropSel);
        const moved = commitLefts ? commitFlipDeltas(commitRectsRef.current, { key: rowsKey, lefts: commitLefts }) : new Map<string, number>();
        const plan = commitSlidePlan(
          all.map((el) => ({ uid: el.dataset.uid ?? '', inDropRow: inDrop(el) })),
          moved,
          dropSel !== null,
        );
        if (plan.length === 0) return;
        const deltas = new Map(plan.map((p) => [p.uid, p.delta]));
        // THE SLIDE IS A COMPOSITOR ANIMATION (R-PERF-ROW-SLIDE-01, rowSlide.ts), not a GSAP tween. A tween wrote each
        // moved card's `transform` every frame for 200 ms, and a script write on a layer makes the main thread rebuild
        // the page's layer list that frame (0.6 ms, on 83% of the frames of a four-actions-a-second turn). `slideHome`
        // animates `translate` with the same curve, duration and death hold: no per-frame script, style or layer work,
        // no computed-transform read at start (R-PERF-FLIP-BATCH-01's forced recalc is gone with the tween), and no
        // card's `transition` has to be killed, because nothing writes its `transform`.
        const movers: HTMLElement[] = [];
        const moverDeltas: number[] = [];
        for (const el of all) {
          if (inDrop(el)) continue;
          const delta = deltas.get(el.dataset.uid ?? '');
          if (delta === undefined) continue; // unmoved (or new) card
          movers.push(el);
          moverDeltas.push(delta);
        }
        // A DEATH holds the row still for a beat first (owner 2026-08-28) — the survivors stand at their old offsets
        // and simply wait there, so the gap stays open under the animation playing over it. Zero for every other commit.
        slideHome(movers, moverDeltas, flipCfg.commitMs, shiftHold > 0 ? shiftHold : 0);
      };
      if (draggingNow) {
        // The PRE-EMPTIVE slide: as the drag crosses a slot boundary, the drop slot moves and the cards glide to
        // make room. That glide is the cards' own CSS transition on their `slideDir` transform
        // (`body.dragging .zone[data-zone=…] .card { transition: transform 0.36s … !important }`, styles.css): a
        // compositor animation that retargets smoothly when the gap moves again mid-glide. Nothing to do here.
        //
        // Until 2026-10-29 this ran a GSAP `Flip.from` off a state captured after the previous crossing, then
        // re-captured. It never showed (R-PHONE-DRAG-02): the capture COMPLETES an in-flight flip on its targets, so
        // the moved row's flip ended in the same task it began, and the other row's ran a zero-offset tween; the
        // `!important` CSS transition masked GSAP's inline writes either way. It cost two forced style + layout
        // passes and a full inline-style restore on every row card at every slot crossing, which a phone pays as a
        // dropped frame mid-drag (owner 2026-10-29: "stuttering trying to catch up").
      } else if (handPlaySnapRef.current) {
        // A drag-drop just committed (a hand card landed, or a board / shop card was reordered). We do a MANUAL
        // FLIP on the settled row's cards only (never a full Flip.from — for a hand-play the freshly played card
        // is an entering element GSAP would jolt; for a reorder the dragged card would replay its whole move). All
        // exclude the dragged/played card from the captured rects, so it just appears at its committed slot while
        // its neighbours glide from where they sat. First kill the base `.card { transition: transform 0.12s }`
        // so the slideDir→0 reset is instant (else it animates the reset over the reflow = a rebound). Then, for
        // any neighbour whose real pre-commit spot (captured at drop) differs from its final slot — i.e. the
        // release outran the throttled preview — glide it from there to home so it settles instead of jumping.
        // (This branch keeps its reflow: the rects it needs are VISUAL positions, and until the transition is
        // killed and flushed the just-cleared slides are still mid-transition in them. The offsetLeft sweep
        // above is what no longer costs a third flush after the tweens are seeded.)
        handPlaySnapRef.current = false;
        const rects = handFlipRef.current;
        handFlipRef.current = null;
        const sel = handFlipSelRef.current ?? '[data-zone="warband"] .row .card[data-uid]';
        handFlipSelRef.current = null;
        const targets = Array.from(document.querySelectorAll<HTMLElement>(sel));
        for (const el of targets) el.style.transition = 'none';
        void document.body.offsetWidth; // reflow so transform:0 is the instant baseline (no rebound)
        // READ every card's rect FIRST, then write (R-PERF-FLIP-BATCH-01). The loop used to read a rect, then write
        // that card's transition / tween, then read the next rect: every read after a write forced a fresh style
        // recalc. A card's rect is unaffected by a sibling's transform or transition, so reading them all up front
        // returns exactly the values the interleaved loop saw.
        const movers: HTMLElement[] = [];
        const moverDeltas: number[] = [];
        const settled: HTMLElement[] = [];
        for (const el of targets) {
          const uid = el.dataset.uid;
          const old = uid ? rects?.get(uid) : undefined;
          // Two rect lefts = a screen delta; GSAP x is stage px (stage.ts).
          const delta = old === undefined ? 0 : toStage(old - el.getBoundingClientRect().left);
          if (Math.abs(delta) < 0.5) settled.push(el); // static card (or the new one)
          else { movers.push(el); moverDeltas.push(delta); }
        }
        // Every card gets its base transition back at once: the reflow above already applied the cleared slides
        // instantly, and the neighbours' glide animates `translate` on the compositor (R-PERF-ROW-SLIDE-01,
        // rowSlide.ts), which the `transform` transition does not touch.
        for (const el of settled) el.style.transition = '';
        for (const el of movers) el.style.transition = '';
        slideHome(movers, moverDeltas, flipCfg.commitMs);
        // The dragged card itself now sits at its committed slot (excluded from the FLIP above). Slide IT the
        // last stretch from where you released it — same motion as a buy, 30% faster. WAAPI transform, so it
        // doesn't fight the neighbours' GSAP x-tween. Runs here (not a separate effect) to guarantee it fires
        // AFTER the card is at its final slot in this same commit.
        const place = placePendingRef.current;
        placePendingRef.current = null;
        if (place) {
          const card = document.querySelector<HTMLElement>(
            place.sel.replace('[data-uid]', `[data-uid="${place.uid}"]`),
          );
          // A minion played from the hand FALLS into its slot; anything already on the table slides (R-PLAY-FREE-FALL-01).
          if (!card) abandonFall(place.uid);
          else if (!startFall(place.uid, card)) playBuySlide(place.from, card, 0.7);
        }
        // THE OTHER ROW (R-SLIDE-01). The capture above only covers the row the card was dragged in, but this
        // commit can re-lay-out the other one too — a buy that completes a triple takes copies out of the
        // warband. Without this its survivors jumped to their new slots (owner 2026-09-24).
        if (flipCfg.commitMs > 0) slideFromSweep(sel);
      } else if (flipCfg.commitMs > 0) {
        // A COMMITTED move with NO drag (a SELL / buy-back, a summoned token, an effect repositioning) — opt-in
        // via commitMs > 0. We do a MANUAL per-card FLIP off the previous commit's offsetLeft sweep rather than
        // GSAP's `Flip.from`: on a REMOVAL that re-centers the row, Flip's auto-matching glided the right
        // survivor while teleporting the left one (the reported "janky shuffle") — a manual delta→0 tween is
        // symmetric by construction.
        //
        // READ FIRST, WRITE ONLY IF SOMETHING MOVED (perf 2026-09-17). This branch used to kill the transition on
        // every card, force a reflow, and only THEN discover that nothing had moved — which is the common case
        // (a roll swaps five cards into the same five slots; a buff changes no layout at all). The deltas come
        // off the sweep above; a commit with no delta touches no style, and one that DID move a card runs
        // exactly the writes it always did.
        //
        // ONLY A ROW CHANGE MOVES A CARD (owner 2026-09-24: "when casting growth it randomly moves the warband").
        // The key also flips on a spell drag's lift and release, which changes no row; diffing that release against
        // an old sweep replayed any layout change since (a resize, a docked panel) as the whole warband sliding in.
        // `commitFlipDeltas` (inside `slideFromSweep`) returns nothing unless the rows changed since the sweep.
        slideFromSweep(null);
      }
      // else: committed with commitMs 0 → snap (no animation); the drag preview already positioned everything.
    });
    if (commitLefts) commitRectsRef.current = { key: rowsKey, lefts: commitLefts };
   });
  }, [flipKey]);

  /**
   * Refresh the last-known-centre cache. Declared AFTER the cue effect on purpose: React runs layout effects
   * in declaration order, so the cue above still sees the PREVIOUS layout — which is the only place a body
   * that just died still has a position. Reads at most a board's worth of rects, once per render (never per
   * frame), and skips entirely mid-drag where renders are frequent and nothing is dying.
   */
  useLayoutEffect(() => {
    if (dragStore.get().drag?.active) return;
    const next = new Map<string, { x: number; y: number; w: number }>();
    const boxes: typeof lastBoxRef.current = new Map();
    for (const el of document.querySelectorAll<HTMLElement>(FLIP_SEL_WARBAND)) {
      const uid = el.dataset.uid;
      if (!uid) continue;
      const r = el.getBoundingClientRect();
      next.set(uid, { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width });
      // Offsets are read on the layout the rect read above already flushed: free. `offsetParent` is where a ghost goes.
      const host = el.offsetParent;
      if (host) boxes.set(uid, { el, host, left: el.offsetLeft, top: el.offsetTop, width: el.offsetWidth, height: el.offsetHeight, rect: { left: r.left, top: r.top, width: r.width, height: r.height } });
    }
    lastBoxRef.current = boxes;
    // WHO LEFT THIS COMMIT (2026-09-16): a board card that was measured last render and is gone now — a
    // destroyed / sold / borrowed body. Its Echo's buff-others are replayed by the post-paint `recruitFxSeq`
    // effect in Recruit, which runs AFTER this layout effect in the same commit and needs the slot the card fell
    // from to stream the tendril. Rebuilt every render, so it only ever holds this commit's departures.
    const departed = new Map<string, { x: number; y: number; w: number }>();
    for (const [uid, c] of lastCentreRef.current) if (!next.has(uid)) { departed.set(uid, c); if (justSold()) noteSoldSpot(uid, c); }
    departedCentreRef.current = departed;
    lastCentreRef.current = next;
  });
  return null;
});

const selectOverlayDrag = (s: DragSnapshot) => ({
  drag: s.drag, castingSpell: s.castingSpell, snapping: s.snapping, refused: s.refused, magSlide: s.magSlide, passOver: s.passOver,
  wouldMagnetize: s.decision.wouldMagnetize, castTargetUid: s.decision.castTargetUid,
  willCommit: s.decision.willCommit, overZone: s.overZone, sellTop: s.sellTop, buyTop: s.buyTop, touch: s.touch,
});

/**
 * THE DRAG OVERLAY (perf 2026-09-17): the sell / buy zones and the floating drag card, plus the two effects that
 * animate them — the weighted-drag rAF and the spell aim line. Everything here draws from `dragStore` and is the
 * only React that renders on a drag decision besides the row whose gap moved; `Recruit` itself no longer holds
 * any of it. The JSX is the same JSX that sat inline in `Recruit`'s return (same class names, same portal).
 */
const DragOverlay = memo(function DragOverlay({ timeUp, heroArmed, equipArmed, hasPendingTarget }: {
  timeUp: boolean; heroArmed: boolean; equipArmed: boolean; hasPendingTarget: boolean;
}) {
  const { drag, castingSpell, snapping, refused, magSlide, passOver, wouldMagnetize, castTargetUid, willCommit, overZone, sellTop, buyTop, touch } = useDragSlice(selectOverlayDrag);
  // A viewer (replay / spectator) aims nothing of their own (R-SPECTATE-AIM-01).
  const viewing = useGame((st) => !!st.replaySession || st.replaying);
  // Weighted-drag motion: the floating .dragcard lags slightly behind the cursor and tilts toward its
  // motion. Driven by a per-frame rAF that writes the card's transform directly (no React re-render), so it
  // stays compositor-only. `dragCardRef` is the floating node; `dragMotionRef` holds its smoothed position.
  // When the card is snapping back or magnet-sliding, React/CSS own the transform instead (see the JSX).
  const dragCardRef = useRef<HTMLDivElement>(null);
  // The inner tilt wrapper. The 3D dive (rotateX/rotateY) lives HERE so it pivots about the card's OWN centre,
  // decoupled from the outer's big position translate — otherwise the perspective foreshortens that translate
  // and the card slides sideways instead of pitching cleanly (see `.dragtilt` in styles.css).
  const dragTiltRef = useRef<HTMLDivElement>(null);
  const dragMotionRef = useRef({ rx: 0, ry: 0, ax: 0, ay: 0, vx: 0, vy: 0 }); // rx/ry = smoothed pos; ax/ay = anchor (grab→centre); vx/vy = smoothed travel (drives the dive)
  // Letting go right now would sell it (R-SELL-SIGNAL-01): the same test as the release, a stray press included.
  const willSell = !!drag && drag.source === 'board' && overZone === 'tavern' && !drag.view.spell && !timeUp && !drag.strayPress && !snapping;
  const reactDrivesDrag = snapping || magSlide; // these use a CSS transition, not the rAF lean
  const reactDrivesDragRef = useRef(reactDrivesDrag);
  reactDrivesDragRef.current = reactDrivesDrag;

  // The weighted-drag rAF: while a card is actively dragged (and not snapping/magnet-sliding), smooth the
  // card's render position toward the cursor (OUTER element) and dive it toward its motion (INNER `.dragtilt`).
  // The card's per-frame travel feeds a smoothed velocity; the dive pitches the LEADING edge toward the board,
  // one uniform gain on both axes, settling flat when the cursor stops. Pure compositor transforms — no layout
  // reads. Position and tilt live on SEPARATE elements so the perspective never foreshortens the big position
  // translate (which slid the card sideways instead of pitching it).
  useLayoutEffect(() => {
    if (!drag?.active) return;
    const el = dragCardRef.current;
    const tiltEl = dragTiltRef.current;
    if (!el) return;
    const m = dragMotionRef.current;
    const d0 = dragStore.get().drag;
    // OUTER = position only: a plain 2D translate + `zoom` lift, and it carries the `perspective` PROPERTY so
    // the inner dive foreshortens about the card centre (NOT baked into this translate → no slide). A flat
    // `staticRotate` rides here too. LIFT via CSS `zoom` (a crisp LAYOUT scale), NOT `transform: scale` — a
    // 3D-transformed layer rasterises at 1× and a scale upscales that one texture, blurring the card; `zoom`
    // re-rasterises at the enlarged size. Because zoom also scales the translate, divide it by the lift.
    // Only what CHANGED is written (R-PHONE-DRAG-01): the lift, the depth and (once the recentre has settled) the origin
    // hold still for the whole drag, and re-setting any of them can cost a restyle + layer update of the card (a `zoom`
    // write may be treated as a layout change), so a frame carries only the values that moved.
    const written = { zoom: '', persp: '', origin: '', tf: '' };
    const writePos = (f: ReturnType<typeof getDragFeel>): void => {
      const zoom = String(f.scale);
      if (zoom !== written.zoom) { el.style.setProperty('zoom', zoom); written.zoom = zoom; }
      const persp = `${f.perspective}px`;
      if (persp !== written.persp) { el.style.perspective = persp; written.persp = persp; }
      // m.* are screen px (pointer + grab) -> stage px for the CSS writes (stage.ts)
      const origin = `${toStage(m.ax)}px ${toStage(m.ay)}px`;
      if (origin !== written.origin) { el.style.transformOrigin = origin; written.origin = origin; }
      const tf = `translate(${toStage(m.rx) / f.scale - toStage(m.ax)}px, ${toStage(m.ry) / f.scale - toStage(m.ay)}px) rotate(${f.staticRotate}deg)`;
      if (tf !== written.tf) { el.style.transform = tf; written.tf = tf; }
    };
    if (d0) {
      m.rx = d0.x; m.ry = d0.y;        // start at the cursor so the lift doesn't jump
      m.ax = d0.grabOx; m.ay = d0.grabOy; // anchor starts at the grab point → the card appears where you grabbed
      m.vx = 0; m.vy = 0;              // no dive on the first frame
      writePos(getDragFeel());
      if (tiltEl) tiltEl.style.transform = 'rotateX(0deg) rotateY(0deg)'; // flat before-paint, no flash
    }
    let lastTilt = tiltEl?.style.transform ?? '';
    // A HOLOGRAPHIC card in the hand answers the TILT (owner 2026-12-05: "the holographic doesnt show when dragging the
    // card"): the dragged copy takes no pointer, so its finish (SkinFinish.tsx) never hears a hover. The dive stands in
    // for the pointer: written on the finish's own host (`.art`), so only that small subtree restyles, only on a frame
    // the tilt changed, and never for a card with no finish. Looked for over the first frames (its maps may land late).
    let foilHost: HTMLElement | null = null;
    let foilTries = 30;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number): void => {
      const dt = Math.min(48, now - last);
      last = now;
      raf = requestAnimationFrame(tick);
      if (!foilHost && foilTries > 0 && tiltEl) {
        foilTries -= 1;
        foilHost = tiltEl.querySelector<HTMLElement>('.sf')?.parentElement ?? null;
        foilHost?.style.setProperty('--ha', '1');
      }
      const d = dragStore.get().drag;
      if (!d || reactDrivesDragRef.current) { // snap/magslide → React+CSS own the transform; rewrite all once they hand back
        written.zoom = written.persp = written.origin = written.tf = lastTilt = '';
        return;
      }
      const f = getDragFeel();
      // On touch, override the mouse-tuned weighted lag with a near-instant catch-up so the card tracks the
      // fingertip (trailing under a finger reads as stutter, not weight). Mouse keeps the dialed `follow`.
      const follow = touch ? Math.max(f.follow, 0.9) : f.follow;
      const k = follow >= 1 ? 1 : 1 - Math.pow(1 - follow, dt / 16.667); // frame-rate-independent catch-up
      // recentre the anchor from the grab point toward the card centre — but only once the pointer has dragged
      // `recenterAfter` px from the grab point, and at its own (slower) `recenter` rate so the glide reads.
      if (Math.hypot(d.x - d.startX, d.y - d.startY) >= f.recenterAfter) {
        const kc = f.recenter >= 1 ? 1 : 1 - Math.pow(1 - f.recenter, dt / 16.667);
        // Hand cards hang from a lower point (`handGrabY`, near their stat badges); shop/board ride centred.
        const tgtY = d.source === 'hand' ? d.h * f.handGrabY : d.h / 2;
        m.ax += (d.w / 2 - m.ax) * kc;
        m.ay += (tgtY - m.ay) * kc;
      }
      // Chase the EXACT pointer, not the coarse committed state — `drag.x/y` only advances in decision steps,
      // so following it here would make the card visibly stair-step.
      const live = dragStore.pos ?? d;
      const gx = live.x - m.rx;
      const gy = live.y - m.ry;
      const stepX = gx * k;   // the card's ACTUAL per-frame travel (how far m.rx moves this frame)
      const stepY = gy * k;
      m.rx += stepX;
      m.ry += stepY;
      // Smoothed travel velocity = EMA of the per-frame step. `tiltEase` = 1 → tracks it raw (dive follows the
      // motion and snaps flat the instant the cursor stops); lower = a softer build/settle. This is the
      // "distance travelled" signal that drives the dive.
      const ek = f.tiltEase >= 1 ? 1 : 1 - Math.pow(1 - f.tiltEase, dt / 16.667);
      m.vx += (stepX - m.vx) * ek;
      m.vy += (stepY - m.vy) * ek;
      const clamp = (v: number): number => Math.max(-f.tiltMax, Math.min(f.tiltMax, v));
      // Dive: the LEADING edge dips toward the board, one uniform gain for both axes (screen y is down+):
      //   south (vy>0) → rotX<0 → bottom edge recedes → bottom corners pinch; east (vx>0) → rotY>0 → right recedes.
      const rotX = clamp(-f.tiltGain * m.vy);
      const rotY = clamp(f.tiltGain * m.vx);
      writePos(f);
      const tilt = `rotateX(${rotX}deg) rotateY(${rotY}deg)`;
      if (tiltEl && tilt !== lastTilt) {
        tiltEl.style.transform = tilt; lastTilt = tilt;
        if (foilHost && f.tiltMax > 0) {
          foilHost.style.setProperty('--hx', (0.5 + rotY / f.tiltMax / 2).toFixed(3));
          foilHost.style.setProperty('--hy', (0.5 - rotX / f.tiltMax / 2).toFixed(3));
        }
      }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // `castingSpell` too: it gates whether the .dragcard is mounted, so when it flips the effect must re-run to
    // (re)bind the freshly-mounted node and write its transform before paint (no top-left flash / stranding).
  }, [drag?.active, castingSpell, touch]);

  // The living aim line (owner redesign 2026-07-16): sync the Pixi curved line to whichever targeting
  // gesture is live — the armed hero power / a pending targeted Battlecry (the `aim` state), or a
  // targeted spell being cast from hand (the drag). Replaces the old dotted SVG line; the arch is rolled
  // fresh inside pixiFx each time an aim STARTS.
  // The hero-power / Battlecry paths push their own coordinates straight into Pixi from their
  // rAF-coalesced move handlers, so this effect does not drive them — it only owns the SPELL-drag line
  // and the teardown.
  // A viewer is never aiming (R-SPECTATE-AIM-01): their OS cursor stays, and the watched player's line belongs to
  // `SpectatorCursor`, so nothing here draws or clears it.
  const aimingNow = !viewing && !!((heroArmed || equipArmed || hasPendingTarget) || (castingSpell && drag));
  useEffect(() => {
    if (viewing) { document.body.classList.remove('aiming'); setAimCursorHidden(false); return; }
    if (castingSpell && drag) {
      // Use the exact live position, not the quantised state, so this render-time placement agrees with the
      // per-frame update in the move flush (otherwise the line would flick back on every commit).
      const lp = dragStore.pos ?? { x: drag.x, y: drag.y };
      const defId = playsRubyAim(CARD_INDEX[drag.view.cardId]) ? RUBY_AIM_DEF_ID : undefined; // a Ruby / ruby spell → ruby-target
      pixiFx.setAimLine({ x: drag.startX, y: drag.startY }, lp, !!castTargetUid, getAimFxConfig(), defId);
    } else if (!heroArmed && !equipArmed && !hasPendingTarget) {
      pixiFx.clearAimLine(); // no targeting gesture of any kind is live
    }
    // While the targeter is live, the aim line IS the pointer — hide the OS cursor (restored the moment
    // the aim ends). Hidden on the element under the pointer only (aimCursorHide.ts, R-PERF-AIM-CURSOR-01): a
    // universal `body.aiming *` rule restyled the whole page twice per aim. `body.aiming` stays as a flag.
    document.body.classList.toggle('aiming', aimingNow);
    setAimCursorHidden(aimingNow);
    // `castTargetUid` rides `drag` (a new decision is a new `drag` object), so every change that matters
    // already re-runs this.
  }, [aimingNow, heroArmed, equipArmed, hasPendingTarget, castingSpell, drag, viewing]);
  useEffect(() => { installAimCursorHide(); return () => { pixiFx.clearAimLine(); document.body.classList.remove('aiming'); setAimCursorHidden(false); }; }, []); // never strand the line/cursor on unmount

  return (
    <>
      {/* Sell zone — the whole screen above the warband lights up while dragging a board minion, and
          releasing anywhere in it sells (`boardDropZone`, in the drop handler). */}
      {drag?.active && !drag.ghost && drag.source === 'board' && !drag.view.spell && !timeUp && (
        <div className={`sellzone${overZone === 'tavern' ? ' on' : ''}`} style={{ height: toStage(sellTop) } as CSSProperties} aria-hidden="true" />
      )}

      {/* Buy zone — mirror of the sell zone: the whole screen *below* the warband lights up while dragging
          a shop card, and releasing anywhere in it buys (handled by inBuyRegion in the drop handler). */}
      {drag?.active && !drag.ghost && drag.source === 'shop' && (
        <div className={`buyzone${overZone === 'hand' ? ' on' : ''}`} style={{ top: toStage(buyTop) } as CSSProperties} aria-hidden="true" />
      )}

      {/* Portaled to <body> so the floating drag copy escapes `.app`'s stacking context (`.app` is
          `position:relative; z-index:1`). Board furniture at the ROOT level — the `.statusbar` at z-index 40,
          which holds the hero portrait, hero power and rune badges — otherwise painted OVER the dragcard, so a
          dragged minion frame / card plate slid BEHIND them (owner report 2026-08-20). At root, the dragcard's
          own z-index 115 wins over all that furniture while still sitting below the modal overlays (460+). It is
          `position:fixed` and positioned in viewport coords by the rAF, so the DOM move doesn't shift it, and
          the layout vars it reads (`--u`/`--ccw`/…) are defined on `:root`, so they still resolve under body. */}
      {drag?.active && !drag.ghost && !castingSpell && createPortal((
        <div
          ref={dragCardRef}
          className={`dragcard${snapping ? ' snap' : ''}${wouldMagnetize ? ' electric' : ''}${magSlide ? ' magslide' : ''}${willCommit ? ' willplay' : ''}${willSell ? ' willsell' : ''} from${drag.source}${passOver && drag.source === 'hand' ? ` pass-${passOver}` : ''}`}
          style={{
            width: toStage(drag.w), // drag geometry is screen px -> stage (stage.ts)
            height: toStage(drag.h),
            // Normal drag lifts via `zoom` (crisp), written by the rAF — leave it undefined here so React
            // doesn't fight it. The React-driven release animations (snap / magnet-slide) keep `transform:
            // scale`, so force zoom back to 1 for them or the rAF's leftover zoom would stack (double-size).
            zoom: reactDrivesDrag ? 1 : undefined,
            // Normal drag: the rAF (above) owns this OUTER's `transform` + `transform-origin` (position: a
            // weighted lag + recentre onto the cursor) and its `perspective`, while the dive lives on the inner
            // `.dragtilt`. Written straight to the nodes so React re-renders don't fight them. Snap-back /
            // magnet-slide use a CSS transition, so React drives those here — the origin is the card centre
            // (matching the recentred anchor), the durations come from the config.
            transformOrigin: reactDrivesDrag ? `${toStage(drag.w / 2)}px ${toStage(drag.h / 2)}px` : undefined,
            transform: magSlide
              ? dragTransform(getDragFeel().perspective, toStage(drag.x - drag.ox), toStage(drag.y - drag.oy), 0, 0, 0.06, 0)
              : snapping
                ? dragTransform(getDragFeel().perspective, toStage(drag.x - drag.ox), toStage(drag.y - drag.oy), 0, 0, getDragFeel().scale, getDragFeel().staticRotate)
                : undefined,
            transitionDuration: magSlide ? `${getDragFeel().magSlideMs}ms` : snapping ? `${refused ? REFUSED_DROP.glideMs : getDragFeel().snapMs}ms` : undefined,
            // accelerate + fade fully out as it shrinks in, so it vanishes cleanly into the Mech
            opacity: magSlide ? 0 : 1,
          }}
        >
          {/* Inner tilt layer: the rAF writes rotateX/rotateY here (dive about the card's own centre). During
              snap/magnet-slide React flattens it so the frozen last-frame rotation clears. */}
          <div className="dragtilt" ref={dragTiltRef} style={{ transform: reactDrivesDrag ? 'none' : undefined }}>
            {/* Grab-shrink layer — eases the hover→held size change (hand drags only). Its own layer so the
                one-shot scale can't fight the rAF's position/tilt writes above. See `.dragshrink` in styles.css. */}
            <div className="dragshrink">
              <Card card={drag.view} forceFull={drag.source === 'hand'} plated={drag.source === 'hand'} onBoard={drag.source === 'board'} shopWarband={drag.source === 'board'} sellSignal={drag.source === 'board'} copyOf={drag.uid} />
            </div>
          </div>
        </div>
      ), stageHost())}
    </>
  );
});

/** The post-combat FIGHT RECAP (owner redesign 2026-09-24; was the "Combat Summary"). Memoized so that, while it
 *  is closed (the whole shop phase), a Recruit render costs it a handful of prop compares and nothing else; the
 *  recap itself (FightRecap.tsx) only mounts while open. */
const CombatLogOverlay = memo(function CombatLogOverlay({ showLog, result, combatOdds, lastCombat, lobby, board, wave, mode, gauntletStage, procs, fullLog, onWatchReplay, onClose }: {
  showLog: boolean; result: 'win' | 'lose' | 'draw' | null; combatOdds: CombatOdds | null; lastCombat: RunState['lastCombat'];
  lobby: RunState['lobby']; board: RunState['board']; wave: number; mode: RunState['mode']; gauntletStage?: number;
  procs: ReturnType<typeof useCombatReplay>['procs']; fullLog: ReturnType<typeof useCombatReplay>['fullLog'];
  onWatchReplay?: () => void; onClose: () => void;
}) {
  if (!showLog) return null;
  return (
    <FightRecap
      result={result} combatOdds={combatOdds} lastCombat={lastCombat} lobby={lobby} board={board} wave={wave} mode={mode}
      gauntletStage={gauntletStage} procs={procs} fullLog={fullLog} onWatchReplay={onWatchReplay} onClose={onClose}
    />
  );
});

/** The Choose One prompt. Takes the whole `run` (it reads the prompt, the equipment ledger, board + hand) — so it
 *  re-renders per dispatch exactly as before, but no longer on every drag decision / local state change. */
const ChooseOneOverlay = memo(function ChooseOneOverlay({ overlaysHeld, run, spellBonus, spellBonusH, dispatch, captureCoalesce }: {
  overlaysHeld: boolean; run: RunState; spellBonus: number; spellBonusH: number; dispatch: (a: Action) => void; captureCoalesce: () => void;
}) {
  const replaySpeed = useGame((st) => st.replaySession?.speed ?? 1);
  return (
    <>
      {!overlaysHeld && run.chooseOne && (
        // CLICK OUTSIDE THE OPTIONS = CANCEL (owner ruling 2026-08-28): the card returns to hand untouched.
        // Nothing was committed when it was played, so this is a pure no-op in the reducer — no effects, no
        // Gold, no triggers, no RNG. The handler is on the BACKDROP and checks `currentTarget`, so a click
        // that lands on the panel (or on an option card) is never a cancel. Escape does the same.
        // The Discover ENTRANCE plays here too (owner 2026-09-25): the options float in with dust and a shimmer. A
        // press during it only settles it (never a cancel, never a pick on an option still in flight). No open cue:
        // a Choose One never had one. `occasion` null: it plays on every opening (there is no minimize to restore).
        <EntranceOverlay
          occasion={null} speed={replaySpeed}
          // The Discover's spotlight backdrop too (owner 2026-09-25): a Choose One is the same kind of decision.
          className="disc-look"
          role="dialog" aria-label="Choose One" tabIndex={-1}
          onPointerDown={(e) => { if (!(e.target as Element).closest('.disc-slot')) { captureCoalesce(); dispatch({ type: 'cancelChoice' }); } }}
          onKeyDown={(e) => { if (e.key === 'Escape') { captureCoalesce(); dispatch({ type: 'cancelChoice' }); } }}
        >{(entrance) => (<>
          {/* Reuses the DISCOVER chrome (transparent panel, ornate title banner, card row) rather than the old
              bespoke cream text-buttons — a Choose One is the same kind of decision as a Discover, so the
              player picks a CARD, not a paragraph (owner 2026-07-24). Each option renders the real card with
              only that branch's text printed, so what you click is exactly what lands on your board. */}
          <div className="disc-panel">
            {/* The ornate gold title (owner 2026-09-25), naming what opened the prompt: the card being played, or
                the Equipment (Prismatic Pick). The source moved from the line below into the banner's subtitle. */}
            <OfferBanner title="Choose One" source={chooseOneSourceName(run.chooseOne, { cards: CARD_INDEX, equipment: EQUIPMENT_INDEX })} />
            <div className="disc-sub">Click away to cancel</div>
            <div className="disc-cards">
              {(() => {
                // A golden Choose One doubles each option's effect (gold(self) in the factories) — so show each
                // option's `goldenText` (Wildwood Shaper: +2/+6 / two Strays). The card is on the board (Battlecry
                // Choose One) or in hand (spell Choose One).
                const co = run.chooseOne!;
                // AN EQUIPMENT'S CHOOSE ONE (Prismatic Pick): there is no card behind the prompt, so each
                // option is drawn as the SOURCE MINION wearing that branch's text — the Artificer's own art
                // and name, which is what the player is looking at when they press the Equipment button. The
                // gilded wording follows the GRANT's version, not a board instance: a gilded Artificer can be
                // sold and its Equipment kept, and the Pick stays gilded.
                if (co.equipmentId) {
                  const eq = EQUIPMENT_INDEX[co.equipmentId];
                  if (!eq?.chooseOne?.length) return null;
                  const grant = run.equipment?.available.find((g) => g.equipmentId === co.equipmentId);
                  const gilded = grant?.version === 'gilded';
                  // The source may have been sold — the Equipment outlives it within the turn — so fall back
                  // to the Equipment's own identity rather than assuming a body is still standing.
                  const srcUid = grant?.sourceUids.find((u) => run.board.some((b) => b.uid === u));
                  const src = CARD_INDEX[run.board.find((b) => b.uid === srcUid)?.cardId ?? ''];
                  return eq.chooseOne.map((opt, i) => (
                    <div className="disc-slot" data-pick-sfx key={i} style={{ '--c': `var(--t-${src?.tribe ?? 'neutral'})` } as CSSProperties} data-ping={chooseKey(eq.id, i)}>
                      <Card
                        card={{
                          // Each branch wears its OWN illustration (owner 2026-08-31), passed explicitly
                          // because the art is the Equipment's, not the card's — see `equipmentBranchArtFor`
                          // for why an Equipment numbers every branch instead of reusing its icon for the first.
                          artUrl: equipmentBranchArtFor(eq.id, i),
                          name: eq.name, cardId: src?.id ?? eq.id, tribe: src?.tribe ?? 'neutral',
                          universalTribe: false, golden: gilded,
                          attack: src?.attack ?? 0, health: src?.health ?? 0, keywords: [],
                          tier: src?.tier ?? 1, spell: false, ruby: false,
                          text: gilded ? (opt.goldenText ?? opt.text) : opt.text,
                          goldenText: opt.goldenText ?? opt.text,
                        }}
                        refCards={optionRefViews({ text: opt.text }, run)}
                        forceFull
                        plated
                        suppressPop
                        onClick={() => { if (entrance.canPick(i)) dispatch({ type: 'chooseOne', index: i }); }}
                      />
                      <OfferSheen />
                    </div>
                  ));
                }
                const c = CARD_INDEX[co.cardId];
                if (!c) return null;
                const inst = run.board.find((x) => x.uid === co.uid) ?? run.hand.find((x) => x.uid === co.uid);
                const golden = !!inst?.golden;
                // A SPELL Choose One casts its branch through the same factories as any spell, so a branch that
                // folds spell power grants MORE than its authored number — the option must print the live value
                // (owner ask 2026-09-12; the hard live-text rule). `chooseOneBranchText` greens exactly the
                // magnitudes the factories scale (flat branches and minion Battlecry branches stay authored).
                // A gift spell subtracts the next-Shop-spell bonus it cannot use, as `liveCardText` does.
                const coBonusA = c.spell ? spellBonus - (c.gift ? (run.nextSpellBonus?.attack ?? 0) : 0) : 0;
                const coBonusH = c.spell ? spellBonusH - (c.gift ? (run.nextSpellBonus?.health ?? 0) : 0) : 0;
                return (c.chooseOne ?? []).map((opt, i) => (
                  <div className="disc-slot" data-pick-sfx key={i} style={{ '--c': `var(--t-${c.tribe})` } as CSSProperties} data-ping={chooseKey(c.id, i)}>
                    <Card
                      // The option's own text IS the card's text here — the whole point of showing two cards is
                      // that each reads as the thing it would become. Stats come from the live instance when
                      // there is one (a played minion may already be buffed), else the printed base.
                      card={{
                        name: c.name, cardId: c.id, ...tribeFace(c, inst?.addedTribes, run.cardTribes), universalTribe: !!c.universalTribe,
                        golden, attack: inst?.attack ?? c.attack, health: inst?.health ?? c.health,
                        keywords: inst?.keywords ?? c.keywords, tier: c.tier, spell: !!c.spell, ruby: !!c.ruby,
                        text: chooseOneBranchText(c.id, i, golden, coBonusA, coBonusH),
                        goldenText: chooseOneBranchText(c.id, i, true, coBonusA, coBonusH),
                        // Each option previews the ART it would become, not just its text — the picture is half
                        // of what's being chosen (owner 2026-07-25).
                        chosenOption: i,
                      }}
                      // Only what THIS option makes or names, never the other option's cards.
                      refCards={optionRefViews({ def: c, index: i }, run)}
                      // `forceFull` regardless of the compact-cards preference: on every other surface the text
                      // drawer is optional detail you can hover for, but here the two texts ARE the decision —
                      // a Choose One with both drawers collapsed is two identical portraits.
                      forceFull
                      // `plated` so the option wears the same carved stone plate it has in hand / the Compendium
                      // (owner ask 2026-08-19) — a Choose One is picking the real card, so it should look like one.
                      plated
                      suppressPop
                      onClick={() => {
                        if (!entrance.canPick(i)) return; // still in flight: the press settled the entrance instead
                        // `chooseOne` cue — the By-card binder's "On Choose One" flourish, fired as the player
                        // commits the branch, ON the chosen minion. Keyed by the choosing card. Distinct from the
                        // `minionPlayed` cue that also fires as the body settles — this is the pick itself. Plays
                        // nothing unless the card is bound; the runner skips gracefully if the body isn't measurable.
                        if (canPlayDefs() && co.uid) {
                          runRecruitMomentCues(chooseOneMoment(co.uid, co.cardId), {
                            cardIdOf: (u) => run.board.find((b) => b.uid === u)?.cardId ?? null,
                            measure: (u) => { const el = document.querySelector<HTMLElement>(`[data-uid="${u}"]`); return el ? restingCenterOf(el) : null; },
                          });
                        }
                        // A SPELL's option turns to light when picking it casts the spell (R-FX-CHOICE-CAST-01); one that still needs an aim only closes.
                        const option = document.querySelector(`.disc-slot[data-ping="${CSS.escape(chooseKey(c.id, i) ?? '')}"] .card`);
                        const before = useGame.getState().run;
                        dispatch({ type: 'chooseOne', index: i });
                        const cast = castByChoice(before, useGame.getState().run);
                        // The dialog is still on screen until this handler ends, so the copy is taken only when it is needed.
                        const spent = cast && bindingFor(c.id, 'spellCast')?.def === 'spell-sparks' ? holdChosen(option) : null;
                        if (cast) presentAction({ kind: 'cast', ...cast, at: spent ? { x: spent.x, y: spent.y } : { x: window.innerWidth / 2, y: window.innerHeight / 2 }, chosen: { spent } });
                      }}
                    />
                    <OfferSheen />
                  </div>
                ));
              })()}
            </div>
          </div>
        </>)}</EntranceOverlay>
      )}
    </>
  );
});

/** The Discover overlay + its minimize toggle. The three option views are built here, so they are rebuilt only
 *  when this component renders (a dispatch), not on every render of the shop. */
const DiscoverOverlay = memo(function DiscoverOverlay({ overlaysHeld, run, discoverMin, setDiscoverMin, cardBuffsLive, dispatch, discoverBurstRef, onPicked }: {
  /** The option the player is about to take, as it stands on screen: if it finishes a triple, it leaves from there. */
  onPicked: (cardId: string | undefined, at: GildSource | null) => void;
  overlaysHeld: boolean; run: RunState; discoverMin: boolean; setDiscoverMin: React.Dispatch<React.SetStateAction<boolean>>;
  cardBuffsLive: Record<string, { attack: number; health: number }>; dispatch: (a: Action) => void; discoverBurstRef: React.RefObject<HTMLDivElement>;
}) {
  // A replay plays its Discover entrance at the replay's speed (live play has no session: 1).
  const replaySpeed = useGame((st) => st.replaySession?.speed ?? 1);
  return (
    <>
      {/* One button, always in the same fixed spot just below the Discover cards: it toggles between Peek (inspect
          the board) and Return, so the player can flip back and forth without moving the mouse. Gold-trimmed to
          match the Discover banner (owner 2026-09-25); see `DiscoverPeekToggle`. */}
      {!overlaysHeld && run.discover && (
        <DiscoverPeekToggle minimized={discoverMin} onToggle={() => setDiscoverMin((m) => !m)} />
      )}

      {!overlaysHeld && run.discover && !discoverMin && (
        // The Discover panel + its ENTRANCE (owner ask 2026-09-25: the cards float in with a little dust, shimmer and
        // sound). Shared with the entrance tuner's sandbox, so the preview is the real row. See `DiscoverDialog`.
        <DiscoverDialog
          ids={run.discover}
          cards={run.discover.map((id, i) => {
            const c = CARD_INDEX[id];
            // A Discover option shows its CURRENT value too (Grim's +32/+32, Guel's live grant, …) — the
            // same live-text chain the shop + board use.
            // The FULL live param set (audit 2026-08-06: this surface passed 11 of 30 params, so a
            // dozen scaling cards read base only in Discover). Built by the same builders as every other
            // offer surface, plus the overlay-only extras (rune notes, the tier ceiling).
            // THE PICK PREVIEW (owner 2026-11-16, R-DISCOVER-PREVIEW-01): the sim builds the card this option becomes with
            // the one pick body the pick itself runs (`discoverOfferCard`), so every pick-time grant (Keshi × War's
            // keyword, a Gilded Discover, Rising Echoes, Quillen × Death's Gild, an Empowerment Rise, Second Path's
            // stats) is on the option before you choose it. Null for a Ruby (minted at the run's Ruby strength).
            const pick = discoverOfferCard(run, i);
            const lt = discoverCardText(run, c.id, cardBuffsLive, pick);
            // `spell`/`ruby` are carried so a discovered SPELL renders as a spell — the type pill in
            // place of the Attack/Health badges (owner 2026-07-24: spells were showing a meaningless
            // 0/1 here). Every other surface passes these through `instView`; this panel builds its
            // card view by hand, which is how they got dropped.
            // A MINION option shows the stats it will land with: the same creation auras the pick bakes in
            // (`conjuredStats`: per-card enchant, the tribe buy auras, the Imp Aura), not the printed base. An Imp
            // Discovered by Underdweller read 1/1 here and landed bigger (owner report 2026-10-28, R-IMP-AURA-01).
            // Rune of the Second Path's SET stats replace them, as the pick does.
            const stats = c.spell || c.ruby || !pick ? { attack: c.attack, health: c.health } : { attack: pick.attack, health: pick.health };
            return { name: c.name, cardId: c.id, ...tribeFace(c, undefined, run.cardTribes), universalTribe: !!c.universalTribe, attack: stats.attack, health: stats.health, keywords: pick?.keywords ?? c.keywords, golden: !!pick?.golden,
              // A Gilded option reads its stats against the golden base (gold, not green), as every Gilded card does.
              ...(pick?.golden ? { baseAttack: c.attack * 2, baseHealth: c.health * 2 } : {}),
              text: lt.text, goldenText: lt.goldenText, tier: c.tier, spell: !!c.spell, ruby: !!c.ruby,
              // (Both) marker hook — a Discover option has no uid, so it is keyed by its slot.
              chooseBothKey: chooseBothActive(run, undefined, c) ? `disc:${i}` : undefined };
          })}
          triples={discoverTriples(run)}
          onPick={(i) => { onPicked(run.discover?.[i], gildCopyOf(discoverBurstRef.current?.parentElement?.querySelectorAll<HTMLElement>('.disc-slot')[i]?.querySelector<HTMLElement>('.card'))); dispatch({ type: 'discover', index: i }); }}
          pingSet="disc"
          occasion={discoverOccasion(run)}
          speed={replaySpeed}
          burstRef={discoverBurstRef}
          // THE PHONE LAYOUT (R-PHONE-LAYOUT-01): the options are full cards with their text, as Choose One's are. A
          // phone has no hover to read a compact tile's text, and the text is the decision.
          full={phoneLayoutOn()}
        />
      )}
    </>
  );
});

/** Farseer's Report — the scouted-board reveal. */
const ScoutOverlay = memo(function ScoutOverlay({ overlaysHeld, scouted, dispatch }: {
  overlaysHeld: boolean; scouted: RunState['scoutedNextOpponent']; dispatch: (a: Action) => void;
}) {
  // SKINS: these are the NEXT foe's minions, so they wear that seat's recorded skins. Read once per report (keyed
  // on the scouted list), never on a shop click: the pairing is what the report was scouted against.
  const scoutedFoe = useMemo(() => {
    const lobby = scouted && scouted.length > 0 ? useGame.getState().run.lobby : undefined;
    const foe = lobby ? playerOpponent(lobby) : null;
    return foe ? seatCosmetics(foe.seat, foe.board) : null;
  }, [scouted]);
  const scoutedSkins = useOpponentSkins(scoutedFoe);
  return (
    <MinionSkins snapshot={scoutedSkins}>
    <>
      {/* Farseer's Report — a read-only Discover-style reveal of the next opponent's scouted minions, at their
          actual stats (green above the printed base; golden treatment for a triple). No pick; the Close button
          sits where the Discover MINIMIZE toggle usually is (`.disc-toggle`, fixed). Reuses the `.discover-ov` chrome. */}
      {!overlaysHeld && scouted && scouted.length > 0 && (
        <button className="disc-toggle" onClick={() => dispatch({ type: 'closeScout' })} aria-description="Close the scout">
          <Icon name="eye" /> Close
        </button>
      )}
      {!overlaysHeld && scouted && scouted.length > 0 && (
        <div className="discover-ov" role="dialog" aria-label="Scouted minions">
          <div className="disc-panel">
            <span className="disc-gem disc-gem-top" aria-hidden="true" />
            <div className="disc-banner"><span className="disp">Scouted</span></div>
            <div className="disc-cards">
              {scouted.map((m, i) => {
                const c = CARD_INDEX[m.cardId];
                if (!c) return null;
                // Effective base = the CardDef stats, doubled for a golden — so a plain golden reads gold (not
                // green), while any minion buffed ABOVE its base reads green.
                const mul = m.golden ? 2 : 1;
                return (
                  <div className="disc-slot" key={`${m.cardId}-${i}`} style={{ '--c': `var(--t-${c.tribe})` } as CSSProperties}>
                    <Card onBoard card={{ name: c.name, cardId: c.id, ...tribeFace(c, (m as { addedTribes?: Tribe[] }).addedTribes), universalTribe: !!c.universalTribe, golden: !!m.golden, attack: m.attack, health: m.health, baseAttack: c.attack * mul, baseHealth: c.health * mul, keywords: c.keywords, text: c.text, goldenText: c.goldenText, tier: c.tier, buffs: m.buffs }} />
                  </div>
                );
              })}
            </div>
            <span className="disc-gem disc-gem-bot" aria-hidden="true" />
          </div>
        </div>
      )}
    </>
    </MinionSkins>
  );
});

/** The Quest Shop overlay + its minimize toggle. */
const QuestOverlay = memo(function QuestOverlay({ overlaysHeld, questOffer, questMin, setQuestMin, dispatch, heroRun }: {
  overlaysHeld: boolean; questOffer: RunState['questOffer']; questMin: boolean; setQuestMin: React.Dispatch<React.SetStateAction<boolean>>; dispatch: (a: Action) => void;
  /** The Storyteller's and Nexus's choices ride the same offer (`heroOffers.ts`); only those two heroes pass their run. */
  heroRun?: RunState;
}) {
  const hero = useMemo(() => (heroRun ? heroOfferView(heroRun) : undefined), [heroRun]);
  const replaySpeed = useGame((st) => st.replaySession?.speed ?? 1);
  const scrolls = hero?.adventures !== undefined;
  useEffect(() => { if (scrolls) warmStoryScrolls(); }, [scrolls]); // while the curtain is still up
  // An Awakening, and the Twin Shard's Discover, open once the Shard that asked for them is in the Core.
  const settled = useCoreSettled(hero && /^(core|shard):/.test(questOffer?.[0] ?? '') ? hero.occasion : null);
  // A hero's choice IS the Discover screen (owner 2026-12-26): its dialog, entrance, title and Peek button.
  if (hero && questOffer) {
    if (overlaysHeld || !settled) return null;
    return (
      <>
        <DiscoverPeekToggle minimized={questMin} onToggle={() => setQuestMin((m) => !m)} greysShop noun={hero.noun} className={hero.adventures ? 'sc-peek' : 'ho-peek'} />
        {!questMin && hero.adventures && <StoryScrolls title={hero.title} cards={hero.cards} captions={hero.captions} adventures={hero.adventures} occasion={hero.occasion} speed={replaySpeed}
          pingKeyOf={(i) => questOfferKey(questOffer[i]!) ?? ''} onPick={(i) => dispatch({ type: 'buyQuest', index: i })} />}
        {!questMin && !hero.adventures && <DiscoverDialog className="hero-choice" title={hero.title} label={hero.title} ids={questOffer} cards={hero.cards} captions={hero.captions} refs={hero.refs} occasion={hero.occasion} speed={replaySpeed}
          pingKeyOf={(i) => questOfferKey(questOffer[i]!)} onPick={(i) => dispatch({ type: 'buyQuest', index: i })} />}
      </>
    );
  }
  return (
    <>
      {/* Quest overlay — mirrors the Discover flow: a blurred modal that can be MINIMIZED to inspect the shop
          (rolled up front now) + board, then returned to, so the quest pick is shop-informed. Reuses the
          `.discover-ov` chrome (blur backdrop, panel, gems); the toggle sits in the same fixed spot. */}
      {!overlaysHeld && questOffer && (
        <button
          className="disc-toggle quest-toggle"
          onClick={() => setQuestMin((m) => !m)}
          aria-description={questMin ? 'Return to the quest offer' : 'Inspect the shop, then return to choose a quest'}
        >
          {questMin
            ? <><Icon name="up" /> Return to Quests · {questOffer.length} options</>
            : <><Icon name="eye" /> Inspect the shop</>}
        </button>
      )}
      {!overlaysHeld && questOffer && !questMin && (
        <div className="discover-ov quest-ov" role="dialog" aria-label="Choose a quest">
          <div className="disc-panel quest-ov-panel">
            <span className="disc-gem disc-gem-top" aria-hidden="true" />
            <div className="disc-banner"><span className="disp">Quest Shop</span></div>
            <div className="disc-sub">Choose a quest to begin the turn</div>
            <div className="disc-cards quest-ov-cards">
              {questOffer.map((id, i) => {
                const q = QUEST_INDEX[id];
                return q ? <QuestCard key={id} quest={q} onBuy={() => dispatch({ type: 'buyQuest', index: i })} pingKey={questOfferKey(id)} /> : null;
              })}
            </div>
            <span className="disc-gem disc-gem-bot" aria-hidden="true" />
          </div>
        </div>
      )}
    </>
  );
});

/** The hero-power Discover (Mimic / Void / Power Shifter) + its Peek toggle. */
const PowerOverlay = memo(function PowerOverlay({ overlaysHeld, run, occasion, powerMin, setPowerMin, dispatch, burstRef }: {
  overlaysHeld: boolean; run: RunState; occasion: string | null; powerMin: boolean;
  setPowerMin: React.Dispatch<React.SetStateAction<boolean>>; dispatch: (a: Action) => void; burstRef: React.RefObject<HTMLDivElement>;
}) {
  // A replay plays the entrance at the replay's speed (live play has no session: 1).
  const replaySpeed = useGame((st) => st.replaySession?.speed ?? 1);
  const powerOffer = run.powerOffer;
  // Built once per run state (the offer blocks every other action, so that is once per offer), keeping the option
  // cards' identity across a Peek / Return. Each card previews its pick against the run: its live cost coin, its
  // Active / Passive usage tag and its live text (R-POWER-PICK-INFO-01).
  const cards = useMemo(() => (powerOffer ? powerOfferCards(run) : []), [run, powerOffer]);
  return (
    <>
      {/* HERO-POWER DISCOVER (Mimic every turn / Void's turn-4 pair / the Power Shifter spell): it IS the Discover
          screen (owner ask 2026-10-12) — the same dialog, backdrop, banner, entrance and Peek toggle, with each
          power drawn as a full spell card (`powerCardView`). The pick is still mandatory: Peek only hides the
          offer to read the board, and the reducer blocks everything else until a power is chosen. */}
      {!overlaysHeld && powerOffer && (
        <DiscoverPeekToggle minimized={powerMin} onToggle={() => setPowerMin((m) => !m)} greysShop />
      )}
      {!overlaysHeld && powerOffer && !powerMin && (
        <DiscoverDialog
          ids={powerOffer.heroIds}
          cards={cards}
          onPick={(i) => dispatch({ type: 'pickPower', index: i })}
          pingSet="pow"
          occasion={occasion}
          speed={replaySpeed}
          burstRef={burstRef}
          source={powerOfferSource(powerOffer.slot)}
          label="Discover a hero power"
          full
        />
      )}
    </>
  );
});

/** The Runeforge overlay + its toggle, and the two rune lock-in ceremony mounts (the live one and the replay
 *  cue's) that sit between them in the tree. Takes `run` (offer, discounts, Gold, the re-roll flags). */
export const RuneforgeOverlay = memo(function RuneforgeOverlay({ overlaysHeld, run, forgeMin, setForgeMin, lockIn, lockInSlow, setLockIn, runeLockInCue, cueRuneArrival, startRuneLockIn, dispatch }: {
  overlaysHeld: boolean; run: RunState; forgeMin: boolean; setForgeMin: React.Dispatch<React.SetStateAction<boolean>>;
  lockIn: RuneLockInCard[] | null; lockInSlow: number; setLockIn: React.Dispatch<React.SetStateAction<RuneLockInCard[] | null>>;
  runeLockInCue: RuneLockInCard[] | null; cueRuneArrival: (cards: RuneLockInCard[] | null, phase: 'pending' | 'arrived') => void;
  startRuneLockIn: (el: HTMLElement | null, chosenIndex: number) => void; dispatch: (a: Action) => void;
}) {
  // THE BREAK (R-RUNEFORGE-BREAK-01): the forge comes up through the board itself. Off (reduced motion, no WebGL 2): the plain panel.
  const breaking = useForgeBreak();
  useForgeStage(!!run.runeforgeOffer, run.phase === 'recruit');
  // A replay plays its forge entrance at the replay's speed (live play has no session: 1).
  const replaySpeed = useGame((st) => st.replaySession?.speed ?? 1);
  return (
    <>
      {/* Runeforge: a stone/engraved shop. Buy ONE of the offered runes (or Skip), then it closes and the shop
          begins. A minimize toggle lets you inspect the board behind it. The Runesmith's turn-6 forge draws the
          normal runeset; a quest can open the higher-power EPIC forge (`runeforgeEpic`) — same UI, Epic label. */}
      {!overlaysHeld && run.runeforgeOffer && (
        <button
          className={`disc-toggle forge-toggle${breaking ? ' rfb-toggle' : ''}`}
          onClick={() => setForgeMin((m) => !m)}
          aria-description={forgeMin ? 'Return to the Runeforge' : 'Inspect the board, then return to the forge'}
        >
          {forgeMin && breaking ? 'Back to the runes' : forgeMin
            ? <><Icon name="up" /> Return to the {run.runeforgeEpic ? 'Epic Runeforge' : 'Runeforge'} · {run.runeforgeOffer.length} runes</>
            : <><Icon name="eye" /> Inspect the board</>}
        </button>
      )}
      {/* The lock-in ceremony. Outside the forge's own gate on purpose — it plays AFTER `runeforgeOffer`
          clears, which is precisely when the forge is gone. */}
      {lockIn && (
        <RuneLockIn
          cards={lockIn}
          onDone={() => { cueRuneArrival(lockIn, 'arrived'); setLockIn(null); }}
          timing={lockInSlow === 1 ? undefined : stretchLockIn(getRuneLockInConfig(), lockInSlow)}
        />
      )}
      {/* The same ceremony, armed by PLAYBACK rather than by a click (`replayPlayer` measured the forge row
          the instant before the frame that cleared it). Kept as a second mount rather than merged into the
          state above so the two paths cannot interfere: a live ceremony is never interrupted by a scrub, and
          clearing the cue is the player's business, not this component's local state. */}
      {runeLockInCue && (
        <RuneLockIn
          key={`cue:${runeLockInCue.find((c) => c.chosen)?.rune.id ?? 'x'}`}
          cards={runeLockInCue}
          onDone={() => { cueRuneArrival(runeLockInCue, 'arrived'); useGame.setState({ runeLockInCue: null }); }}
        />
      )}
      {!overlaysHeld && run.runeforgeOffer && (!forgeMin || breaking) && (
        // The forge panel + its ENTRANCE (owner ask 2026-09-24: the tablets drop in with dust, the forge ignites).
        // Shared with the entrance tuner's sandbox, so the preview is the real row. See `RuneforgeDialog`.
        <RuneforgeDialog
          offer={run.runeforgeOffer}
          epic={!!run.runeforgeEpic}
          embers={run.embers}
          discounts={run.runeforgeDiscounts}
          rerollSpent={!!run.runeforgeRerolled || !!run.runeforgeRerollUsed}
          duplicating={!!run.runeDuplication && !!run.runeforgeEpic}
          occasion={`${run.seed}:${run.wave}`}
          speed={replaySpeed}
          breaking={breaking} away={forgeMin}
          onBuy={(i, el) => {
            const id = run.runeforgeOffer?.[i];
            if (breaking && id && pickInScene(i, id, () => dispatch({ type: 'buyRune', index: i }))) return;
            // CAPTURE BEFORE DISPATCH. The buy clears `runeforgeOffer`, so this overlay unmounts on the same
            // frame — after that there is nothing on screen to measure. The ceremony re-renders clones at these
            // exact rects, which is why the handover is invisible.
            startRuneLockIn(el, i);
            dispatch({ type: 'buyRune', index: i });
          }}
          onReroll={() => dispatch({ type: 'rerollRuneforge' })}
          pingable
        />
      )}
    </>
  );
});
