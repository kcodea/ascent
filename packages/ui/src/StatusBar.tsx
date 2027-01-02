import { ancientPairingHeroId } from '@game/sim';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { useAncientProcFx } from './ancientProcFx';
import { ANCIENT_PROC_KEY } from './choreo/triggerCounts';
import { createPortal } from 'react-dom';
import { AncientSplit } from './ancients/AncientMeter';
import { AncientPlate } from './ancients/AncientPlate';
import { AncientTipBar } from './ancients/AncientTipBar';
import { AncientGate } from './ancients/AncientGate';
import { ancientTextColor, ancientVars } from './ancients/ancientsConfig';
import { renameTerms } from './terms';
import { magicHatBadge } from './magicHatUi';
import './versus/hatSend'; // registers the Magic Hat's send (the copy's face rising out of this button) with the pass module
import { activePowerPayout, passivePowerReady } from './powerArmedUi';
import { Card, mdBold } from './Card';
import { instView } from './instView';
import { ANCIENTS, dragonTamerCostOf, heroPowerCostOf, INDY_GILD_RECHARGE_GOLD, KESHI_CROWN_THRESHOLD, roundedSpellbookCostOf, allInPayoutOf, exhibitionGrantOf, tempestGrantOf, bladeMasteryGrantOf, hoardWhelpStatsOf, TEMPEST_KILLS_PER_STEP, BLADE_ATTACKS_PER_STEP, heroPowerText, heroPowerParts, commissionOffer, COMMISSION_NAME, commissionRewardOf, commissionDelayOf, ancientDrumlineNeed, getHero, spellAmplifyBonus, spellAttackBonusLive, spellHealthBonusLive, spellEscalationLive, rubyStatBonus, heroPowerLockTurns, activePowers, type RunState, type HeroPower } from '@game/sim';
import { countedGoldSpent, rosslerActiveFace, rosslerPowerArtKey, ROSSLER_FACE_NAME, ROSSLER_HANDSOME } from '@game/sim';
import { rosslerBadges } from './rossler/rosslerBadges'; // Rossler's live "N left" pill + Avenge tally
import { ancientArchiveNeed, passariaHasTarget, gratitudeView } from '@game/sim'; // Quillen × Ancients (Genesis: fills at 2)
import { ancientCounters, type AncientCounter, CONTRABANANA_EVERY, ancientCoinNeed, heroPowerTurnCountdown, runeTurnCountdown, type TurnCountdown } from '@game/sim'; // Pete / Juggler × Ancients (the live cadence)
import { LUCKY_SEAT_NEED, POCKET_CHARGE_DEATHS, ancientCommissionSecond, pocketCharges, pocketChargeView, pocketUsesBadge } from '@game/sim'; // Ayse, Merrin's charges, Cassen × Time (two slots)
import { ancientVanguardSpellId, heroGrantOf, shopLocked, henchmanOffer, ancientDiceLockTurns, ancientCopyCharges, ancientCopyChargeReady, ancientClearanceStacks, ancientClearanceUsesBadge, ancientInvestmentTally, ancientSwapCharges, ancientSwapUsesBadge } from '@game/sim';
import { useEotAmplified } from './choreographer/equipmentFx';
import { equipmentHasLegalAim, equipmentWillAmplify, equipmentCostOf, equipmentPrintedCost, equipmentPool, equipmentState, equipmentText, equipmentUsesLeft, selectedEquipment, selectedEquipmentDef } from '@game/sim';
import { playedThisTurnFor } from '@game/sim';
import { useEquipRailHover } from './equipRailHover';
import { equipRepeatTribe } from './cardText'; // Treat Bag's live repeat count
import { CARD_INDEX, EQUIPMENT_INDEX } from '@game/content';
import { equipmentArtFor } from './art';
import { heroPowerArt, questArt, runeArt } from './art';
import { heroPortrait, useRunSkins } from './skins/skins';
import { useSharpArt } from './fullResArt';
import { Icon } from './Icon';
import { BuffsFrame } from './BuffsFrame';
import { QuestBadges } from './QuestBadges';
import { liveRuneText } from './runeText';
import { equipmentNextSpell } from './nextSpell';
import { NextSpellLine } from './NextSpellLine';
import { runeTipLines } from './runeTipBody';
import { usePlayerRuneLive } from './useRuneLive';
import { gatherRunBuffs } from './runBuffs';
import { questObjectiveText, questProgressText, questRewardText, questRewardLiveText, questRewardLiveOf } from './questText';
import { TurnPips } from './TurnPips';
import { AvengeTally } from './AvengeTally';
import { playQuestComplete } from './questFx/questFx';
import { AncientCounterView } from './PowerCounters';
import { StoryLog, storyLog } from './StoryLog';
import { EquipTip } from './EquipTip';
import { PowerTipFoot, powerKindLabel } from './PowerTipFoot';
import { runeTally } from './runeTally';
import { QUEST_INDEX, RUNE_INDEX } from '@game/content';
import { getEquipFxConfig } from './equipFxConfig';
import { getEquipSlotConfig } from './equipSlotConfig';
import { useEquipLook } from './equipLookConfig';
import { EquipNamePlate } from './EquipNamePlate';
import { SellWindowReadout } from './SellWindowReadout';
import { goldClockOf } from './goldClock';
import { GlassPower } from './gemFeel/GlassPower';
import { fireHeroPower } from './buyoutRefreshFx';
import { sfx } from './sfx';
import { onPressCue } from './pressCue';
import { useWatchedName } from './versus/spectate';
import { useDuosCombat } from './versus/duosCombat';
import { duosMateRunNow } from './versus/duosMateRun';
import { canPlayDefs, playDef } from './fx/playDef';
import { AMPLIFIED_MS, EQUIP_CLICK_MS } from './moveFx/powerLooks';
import { middleOf, untilClick } from './moveFx/powerPlays';
import { useAmplifiedReleaseFx } from './useAmplifiedSlotFx';
import { DiceRoll } from './DiceRoll';
import { diceSeed, type DieFace } from './diceRollTimeline';
import { useGame } from './store';
import { useHeldWhile } from './screenSwap';
import { getHeroPowerBtnConfig } from './heroPowerBtnConfig';
import { pixiFx } from './pixiFx';
import { getAimFxConfig } from './aimFxConfig'; // also reflects the --hpb-* vars at load (side-effect)
import './amplifiedSlot.css'; // the Amplified Equipment look (.eq-amp-set): compositor-only loops
import './heroPanelConfig'; // side-effect: reflects the --hpn-* hero-panel transform vars at load
import { onStageChange, rectToStage, stageHost, stageViewport, yToStage, xToStage } from './stage';
import { openEmoteMenu } from './emotes/emoteRuntime';
import { useFitRefPopup, type RefPopupPos } from './useFitRefPopup';
import { PortraitFrame, frameIdOf, pfClass, usePortraitFrame } from './portraitFrame/PortraitFrame';
import { publicArt } from './phoneArt';
import { touchUi } from './touchUi';
import { PING_EQUIP, PING_HERO, PING_HEROPOWER2 } from './pings/pingKeys';


/** Shrink a pill's TEXT to fit its box (owner note 2026-07-16: no ellipsis — "Lord of the Risen" should
 *  fit): after layout, if the text overflows the pill's max-width, scale the font down by the overflow
 *  ratio (one measurement, no loops). Re-fits when the text changes and on window resize (--u shifts). */
function useFitText(text: string) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const fit = (): void => {
      const el = ref.current;
      if (!el) return;
      el.style.fontSize = ''; // back to the stylesheet size before measuring
      if (el.scrollWidth > el.clientWidth) {
        // Ratio over the CONTENT box (padding doesn't scale with the font — a whole-box ratio under-shrinks),
        // with a hair of slack for subpixel rounding.
        const cs = getComputedStyle(el);
        const pad = parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight);
        const base = parseFloat(cs.fontSize);
        el.style.fontSize = `${Math.max(6, base * ((el.clientWidth - pad) / (el.scrollWidth - pad)) * 0.98)}px`;
      }
    };
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, [text]);
  return ref;
}

/** "twice per game" reads better than "2 per game" at the counts we actually use (2 and 3); anything larger
 *  falls back to the numeral rather than inventing English for a case no hero has. */
function usesPerGame(n: number): string {
  return `${n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`} per game`;
}

/**
 * SLOT-AWARE HERO-POWER READOUTS. Extracted so slot 0 (the hero's main power) AND slot 1 (Void's second power)
 * render the SAME cost coin, tracker pill and centre magnitude from one source of truth — the owner ask is a
 * 1:1 second power (2026-08-24). Everything a readout needs is run-global EXCEPT the firing slot's own
 * activation state, threaded in as `spent` / `uses` (Void keeps `heroPowerSpent2` / `heroPowerUses2`).
 */
// The cost coin reads `heroPowerCostOf` from @game/sim — the SAME helper the reducer charges — so the price a
// slot prints is provably the price it pays (a local copy of the fallback chain is exactly how the two drift).
function heroPowerCenterOf(power: HeroPower, run: RunState, combatEnemyDeaths: number): string | null {
  switch (power.kind) {
    case 'exhibition': return `+${exhibitionGrantOf(run)}/+${exhibitionGrantOf(run)}`; // Odelle
    // Aevor — the End-of-Turn grant right now (0 below the unlock → blank, so the centre isn't a hollow +0/+0).
    case 'tempest': { const g = tempestGrantOf({ ...run, tempestKills: (run.tempestKills ?? 0) + combatEnemyDeaths }); return g > 0 ? `+${g}/+${g}` : null; }
    // Gorun — the Attack a swing grants right now, folding the live combat preview.
    case 'bladeMastery': return `+${bladeMasteryGrantOf({ ...run, bladeAttacks: (run.bladeAttacks ?? 0) + (run.fxBladeAttacksPreview ?? 0) })}`;
    // Cindara — the stats her next Whelp arrives with (1/1 base + banked hoard).
    case 'hoard': { const w = hoardWhelpStatsOf(run); return `${w.attack}/${w.health}`; }
    // Vale — United Front's per-type grant, ticking live like Yirin's pill as combat casts resolve.
    case 'unitedFront': { const n = run.spellsCast + (run.fxSpellsCastPreview ?? 0); return `+${n}/+${n}`; }
    default: return null;
  }
}
export function heroPowerTallyOf(
  power: HeroPower, run: RunState,
  o: { spent: boolean; uses: number; combatEnemyDeaths: number; diceLock: number },
): string | null {
  const { spent, uses, combatEnemyDeaths } = o;
  const withinUses = power.maxUses ? uses < power.maxUses : true;
  const gildSpent = spent && run.indyGildRearmAt != null
    ? Math.max(0, Math.min(INDY_GILD_RECHARGE_GOLD, (countedGoldSpent(run)) - (run.indyGildRearmAt - INDY_GILD_RECHARGE_GOLD)))
    : 0;
  switch (power.kind) {
    case 'gild': return spent ? `${gildSpent}/${INDY_GILD_RECHARGE_GOLD}g` : null; // Indy — recharging
    case 'spellAmplify': return `${(run.spellsCast + (run.fxSpellsCastPreview ?? 0)) % 10}/10`; // Yirin
    case 'collision': return `${Math.min(5, run.cassenKills + combatEnemyDeaths)}/5`; // Cassen
    case 'quest': return spent ? null : `${run.drakkoBuys}/${ancientDrumlineNeed(run)}`; // Drakko (Ancient of Genesis: 6, 5, 4)
    case 'questChronos': return spent ? null : `${run.eotMinionBuys ?? 0}/4`; // Chronos
    case 'sellGold': return (run.bonusEmbersNextTurn ?? 0) > 0 ? `${run.bonusEmbersNextTurn}g` : null; // Robin
    case 'scalingGold': return spent ? null : `${1 + run.wave}g`; // Bagger Ben
    // Turn countdowns (Runesmith, Runeguard, Re-Pete, Gambler, Aster, Cassen and the retired Fi / Coran / Gildmaster)
    // are not text: they draw as pips off `heroPowerCountdownOf` below (R-TEXT-TURN-PIPS-01).
    case 'dynamiteDig': return `Tier ${run.tier}`; // Jenkins
    case 'fourPeat': return `${Math.min(3, run.gorrBuys?.length ?? 0)}/3`; // Gorr
    case 'contraband': return `${(run.refreshCount ?? 0) % CONTRABANANA_EVERY}/${CONTRABANANA_EVERY}`; // Pete
    case 'archive': return `${(run.archivedTribes?.length ?? 0)}/${ancientArchiveNeed(run)}`; // Quillen
    case 'investment': { // Bram — an Ancient pairing may reshape it (Death: deaths toward 16, live; Time: no bank)
      const ancient = run.ancientsEnabled ? ancientInvestmentTally(run, run.fxFriendlyDeathPreview ?? 0) : undefined;
      return ancient !== undefined ? ancient : `${run.bramInvested ?? 0}/4`;
    }
    case 'luckySeat': return `${run.ciaEnchantedBought ?? 0}/${LUCKY_SEAT_NEED}`; // Ayse
    case 'exhibition': return `${(run.cardsPlayedTotal ?? 0) % 4}/4`; // Odelle
    case 'allIn': return withinUses ? `${allInPayoutOf(run)}g` : null; // Rascal
    case 'soulbind': return `${Math.max(0, 3 - uses)} left`; // Sable
    case 'baldgecoin': return `${run.jugglerBuys ?? 0}/${ancientCoinNeed(run)}`; // Juggler (Ancient of Genesis: every 2)
    case 'magicHat': return magicHatBadge(run)?.tally ?? null; // Magician: buys toward the hat (R-DUOS-MAGICIAN-01)
    case 'crownTally': return `${run.keshiTierPoints}/${KESHI_CROWN_THRESHOLD}`; // Keshi
    // Aevor — kills toward the next +4/+4 step, climbing live via `combatEnemyDeaths`; below 15 it counts to the UNLOCK.
    case 'tempest': {
      const kills = (run.tempestKills ?? 0) + combatEnemyDeaths;
      return kills < TEMPEST_KILLS_PER_STEP ? `${kills}/${TEMPEST_KILLS_PER_STEP}` : `${kills % TEMPEST_KILLS_PER_STEP}/${TEMPEST_KILLS_PER_STEP}`;
    }
    // Gorun — attacks toward the next +3, climbing live via the replay preview.
    case 'bladeMastery': return `${((run.bladeAttacks ?? 0) + (run.fxBladeAttacksPreview ?? 0)) % BLADE_ATTACKS_PER_STEP}/${BLADE_ATTACKS_PER_STEP}`;
    // Cindara — friendly deaths toward the next Avenge (4), off the live combat preview (0 between fights).
    case 'hoard': return `${(run.fxFriendlyDeathPreview ?? 0) % 4}/4`;
    // Fibbsy — activations left this turn (refreshes each turn); `usesPerTurn` is the cap.
    case 'rubyWealth': return `${Math.max(0, (power.usesPerTurn ?? 0) - (run.heroUsesThisTurn ?? 0))} left`;
    // Nadja × Ancient of Fortune: Goldspring twice a turn (the pairing's `usesPerTurn` override) — uses left this turn.
    case 'gainMaxMana': return power.usesPerTurn ? `${Math.max(0, power.usesPerTurn - (run.heroUsesThisTurn ?? 0))} left` : null;
    // Merrin — friendly deaths toward the next charge, live through a fight. Uses left are the red count (2 or more).
    case 'pocketMagic': return `${pocketChargeView(run, run.fxFriendlyDeathPreview ?? 0).deaths}/${POCKET_CHARGE_DEATHS}`;
    // Priestess × Ancient of Time (Duos, R-ANCPRIESTESS-05): Passaria twice a turn (the same override) — uses left this turn.
    case 'passaria': return power.usesPerTurn ? `${Math.max(0, power.usesPerTurn - (run.heroUsesThisTurn ?? 0))} left` : null;
    default: return null;
  }
}

/**
 * THE TURN COUNTDOWN of a power (owner ask 2026-12-03, R-TEXT-TURN-PIPS-01): the pips that replace the old "2t" / "now"
 * pill. Straight from the engine's `heroPowerTurnCountdown`, the same numbers the reducer opens and fires on (Re-Pete's
 * Second Hand reads `ancientSecondHandCountdown` through it). `diceLock` is the live lock the caller already computed.
 */
export function heroPowerCountdownOf(power: HeroPower, run: RunState, o: { spent: boolean; diceLock: number }): TurnCountdown | null {
  return heroPowerTurnCountdown(run, power.kind, { spent: o.spent, lockTurns: o.diceLock });
}

/**
 * A power's live VALUE printed on its art (R-HUD-POWER-COUNTERS-01): x/y progress, banked Gold ("3g", the g in gold), a
 * stored value or a tier. Longer text steps the size down so it never outgrows the face. Keyed by the caller on the
 * text, so a change replays the one-shot pop.
 */
function FaceValue({ text, sub, payout, name }: { text: string; sub?: boolean; payout?: boolean; name: string }): JSX.Element {
  const gold = /^\d+g$/.test(text);
  const len = text.replace(/g$/, '').length;
  return (
    <span className={`hpb-face-xy${sub ? ' sub' : ''}${payout ? ' payout' : ''}${gold ? ' gold' : ''}`} data-len={len > 5 ? 'long' : len > 3 ? 'mid' : undefined}
      role="img" aria-label={`${name}: ${gold ? `${text.slice(0, -1)} Gold` : text.replace('/', ' of ')}`}>
      {gold ? <>{text.slice(0, -1)}<small className="hpb-face-g">g</small></> : text}
    </span>
  );
}

/** Bottom bar, rooted across the whole round: Embers and Resolve flank the hero. */
/**
 * THE CHARGED DUST of the Amplified look (owner 2026-11-01: "need a bit more to it"): eight soft blue motes
 * that rise off the slot's sides and top and fade. Positions are fractions of the glow box (just outside the frame),
 * so none of them crosses the art; `dx` drifts each one outward, `d` staggers them. Transform / opacity only.
 */
const AMP_MOTES: { x: string; y: string; dx: string; d: string }[] = [
  { x: '-3%', y: '80%', dx: '-1', d: '0s' },
  { x: '103%', y: '72%', dx: '1', d: '-0.7s' },
  { x: '-3%', y: '50%', dx: '-1', d: '-1.5s' },
  { x: '103%', y: '44%', dx: '1', d: '-2.2s' },
  { x: '30%', y: '-3%', dx: '-0.5', d: '-2.9s' },
  { x: '-3%', y: '22%', dx: '-1', d: '-3.6s' },
  { x: '70%', y: '-3%', dx: '0.5', d: '-4.3s' },
  { x: '103%', y: '16%', dx: '1', d: '-5s' },
];

export function StatusBar() {
  const ownRun = useGame((s) => s.run);
  // DUOS, THE FIGHTER VIEW (owner 2026-11-12, R-DUOS-FIGHTER-VIEW-01, replacing R-DUOS-SLOTS-02's "my slot is always
  // mine"): "only show the player's portrait that is fighting in the left side area ... it should show the current
  // hero's hero power etc as well. just keep it 1:1 as if it were their view in a fight". While my TEAMMATE's board
  // fights on my side this whole cluster is drawn from THEIR run (hero, name, frame, hero power, buffs, runes), read
  // once as they step in and render-only: nothing here can be pressed in a fight. I stand in the teammate dock
  // (`DuosMateDock`) until my board is the one up.
  const duosFighter = useDuosCombat((s) => (s.on && s.mateLive ? s.fighter : null));
  const duosFighterRun = useMemo(() => (duosFighter ? duosMateRunNow() : null), [duosFighter]);
  const run = duosFighterRun ?? ownRun;
  // Practice's timer choice: the Gold Fuse's length (and so a parked fuse's Thymepiece reading) folds it in.
  const practiceTimer = useGame((s) => s.practiceTimer);
  // GORUN'S COUNTER, LIVE (owner report 2026-08-31). `run.bladeAttacks` is banked at settle, so during a fight
  // the printed "improves in N attacks" was frozen for the whole combat — the one stretch anybody is watching
  // it. `combatQuestDelta.attack` is the friendly-attack tally the replay already keeps for quests; folding it
  // in makes the text count down with the swings, and it is null outside a fight so the shop is unchanged.
  const combatAttacks = useGame((s) => s.combatQuestDelta?.attack ?? 0);
  // RISEN × TIME, LIVE (owner 2026-09-26, R-ANCRISEN-07): friendly summons replayed SO FAR this fight, from the same
  // step-tagged quest tally. Undefined outside a fight (and once it settles), so the text falls back to the banked
  // "Last combat" count the next Start of Turn pays.
  const combatSummons = useGame((s) => s.combatQuestDelta?.summonCombat);
  // ALBUS × WAR, LIVE (R-REALTIME-01): friendly damage landed so far this fight, with Rune of the Heavy Hand's extra
  // share per copy (the same multiplier the simulator applies to the Pummel tally). Undefined outside a fight.
  const combatDamage = useGame((s) => s.combatQuestDelta?.friendlyDamage);
  const heavyShare = run.questFlags?.runeHeavyHand ? Math.max(1, run.flagCopies?.runeHeavyHand ?? 1) : 0;
  const friendlyDamage = combatDamage === undefined ? undefined : combatDamage * (1 + heavyShare);
  // FRANK × WAR, LIVE (R-REALTIME-01): Clearance stacks gained so far this fight. Undefined outside a fight.
  const clearanceStacks = useGame((s) => s.combatQuestDelta?.clearanceStacks);
  const combatFriendlyDeaths = useGame((s) => s.combatQuestDelta?.friendlyDeaths);
  // TRADESMAN × DEATH / WAR, LIVE (R-REALTIME-01): free Refreshes and Rally Gold fires so far this fight.
  const combatFreeRefreshes = useGame((s) => s.combatQuestDelta?.freeRefreshes);
  const combatRallyFires = useGame((s) => s.combatQuestDelta?.rallyFires);
  // DARAH × WAR, LIVE (R-REALTIME-01): Swap charges its Pummel gained so far this fight. Undefined outside a fight.
  const combatSwapCharges = useGame((s) => s.combatQuestDelta?.swapCharges);
  // DRAKKO × BONDS, EMERALD WARDEN × DEATH, GORUN × DEATH, LIVE (R-ANCSYS-04): Shout fires, the once-per-turn Avenge
  // payout and Attack gifts so far this fight. Undefined outside a fight.
  const combatShoutFires = useGame((s) => s.combatQuestDelta?.shoutFires);
  const combatEwAvenge = useGame((s) => s.combatQuestDelta?.ewAvengeFired);
  const combatAttackGifts = useGame((s) => s.combatQuestDelta?.attackGifts);
  // RAYSE / LORD OF THE RISEN capped pairings, LIVE (R-ANCFIX-09): the per-combat budget spent so far this fight.
  const combatCapSpent = useGame((s) => s.combatQuestDelta?.capSpent);
  // ROSSLER's Handsome, LIVE: heals fired so far this fight (its "left this combat"). Undefined outside a fight.
  const combatHandsome = useGame((s) => s.combatQuestDelta?.handsomeFires);
  const combatCharming = useGame((s) => s.combatQuestDelta?.charmingFires); // ROSSLER's Charming Wards so far this fight
  const combatAvengeDeaths = useGame((s) => s.combatQuestDelta?.avengeDeaths);
  // The hero-slot rune (Runesmith / Guardian forge) prints its CURRENT value like a rack rune (R-RUNE-LIVE-TEXT-01).
  const runeLive = usePlayerRuneLive();
  const combatShopSpellTally = useGame((s) => s.combatQuestDelta?.shopSpellTally); // TOBIN × FORTUNE
  const heroPowerLive = useMemo(() => ({ attacks: combatAttacks, shopSpellTally: combatShopSpellTally, summons: combatSummons, friendlyDamage, clearanceStacks, friendlyDeaths: combatFriendlyDeaths, freeRefreshes: combatFreeRefreshes, rallyFires: combatRallyFires, swapCharges: combatSwapCharges, shoutFires: combatShoutFires, ewAvengeFired: combatEwAvenge, attackGifts: combatAttackGifts, capSpent: combatCapSpent, handsomeFires: combatHandsome, charmingFires: combatCharming, avengeDeaths: combatAvengeDeaths }), [combatShopSpellTally, combatCharming, combatAttacks, combatSummons, friendlyDamage, clearanceStacks, combatFriendlyDeaths, combatFreeRefreshes, combatRallyFires, combatSwapCharges, combatShoutFires, combatEwAvenge, combatAttackGifts, combatCapSpent, combatHandsome, combatAvengeDeaths]);
  // ANCIENT TRIGGER PROCS (R-FX-ANCIENT-PROC-01): an event-fired Ancient bursts the hero-power button with the rune-trigger
  // flourish once per fire, in the Shop (`ancients.procs`) and in combat (the replayed proc count).
  const combatAncientProcs = useGame((s) => s.combatTriggeredQuests[ANCIENT_PROC_KEY] ?? 0);
  useAncientProcFx(ownRun?.ancients?.procs ?? 0, combatAncientProcs);
  // While spectating a replay, the hero panel belongs to the RECORDED player, so show their name — not the
  // local account's. Falls back to your own name for normal play (replaySession is null outside playback).
  // A Versus SPECTATOR: the hero panel is the WATCHED player's, so their name, never the spectator's own (live bug
  // 2026-10-14). Their portrait skin and frame already come from the watched run's recorded cosmetics (`useRunSkins`).
  const watchedName = useWatchedName();
  const ownName = useGame((s) => s.replaySession?.authorName ?? s.playerName);
  const duosFallen = useDuosCombat((s) => s.on && (s.mateLive ? s.mateFallen : s.meFallen));
  const duosSlide = useDuosCombat((s) => (s.on ? s.slideSeq : 0));
  const playerName = duosFighter ? duosFighter.name : watchedName ?? ownName;
  const heroArmed = useGame((s) => s.heroArmed);
  const heroArmedSlot = useGame((s) => s.heroArmedSlot);
  const armHero = useGame((s) => s.armHero);
  const dispatch = useGame((s) => s.dispatch);
  // The turn has committed but the falling gate has not covered the Shop yet: this bar stays as End of Turn left it
  // (R-SHOP-HOLDS-COVER-01). `combatStaged` is that cover, published by Recruit.
  const combatStaged = useGame((s) => s.combatStaged);
  const shopHeld = run.phase === 'combat' && !combatStaged;
  const eotAnimating = useGame((s) => s.endTurnAnimating) || shopHeld;
  // THE SHOP CLOCK LOCK (owner 2026-09-30, R-TIMER-LOCK-01: "make sure hero powers cant be used after timer ends").
  // The reducer refuses a hero power / Equipment / Henchman once the clock hit 0:00 (`shopLocked`); the buttons go
  // dead on the same tick (the clock's tick dispatches `shopClockExpired` as it lands on 0): no ready glow, no press.
  // Read from RUN state, the very predicate the reducer applies, so the button and the engine can never disagree.
  const clockLocked = shopLocked(run);
  const combatEnemyDeaths = useGame((s) => s.combatEnemyDeaths);
  // The hero + its power are data (HEROES registry); the panel renders whatever the run is on.
  // `activePowers`, not `hero.power`: Mimic wields a different hero's power each turn and Void wields TWO —
  // the main button always shows slot 0, and a second button (below) appears for slot 1.
  const hero = getHero(run.heroId);
  // SKINS: your portrait (the combat hero too: it is the lunge target) wears the skin recorded on this run.
  const ownSkins = useRunSkins();
  const runSkins = ownSkins;
  // R-PHONE-HERO-SHARP-01: a phone draws this ~300 device px, so it loads the 512 px master once decoded.
  // DUOS (R-DUOS-FIGHTER-VIEW-01): my teammate's own portrait (their skin) while their board fights.
  const heroImg = useSharpArt(heroPortrait(hero.id, runSkins));
  const shownHeroImg = duosFighter ? duosFighter.art ?? heroImg : heroImg;
  // The portrait frame RECORDED on this run, like the skin (owner 2026-10-01), else the portrait-frames tuner's ring
  // (null = today's look). The disc host is `.herolunge`, so the ring lunges too. `socket`: the owner-tuned seat over
  // the board's baked socket, used here only (SOCKET_FIT).
  const ownFrame = usePortraitFrame('self', frameIdOf(runSkins), 'socket');
  // DUOS (R-DUOS-FIGHTER-VIEW-01): while my teammate fights, the ring is THEIRS (the same surface and seat).
  const fighterFrame = usePortraitFrame('self', duosFighter ? duosFighter.frameId : null, 'socket');
  const frame = duosFighter ? fighterFrame : ownFrame;
  const powers = activePowers(run);
  const power = powers[0]!;
  const secondPower = powers[1];

  // ── EQUIPMENT readouts (owner handoff 2026-08-28) ─────────────────────────────────────────────────────
  // Derived from `run.equipment`, never from slot-local state: the handoff requires that game-state and
  // effect code make no assumption about which visual component Equipment lives in.
  const equipArmed = useGame((s) => s.equipArmed);
  const armEquipment = useGame((s) => s.armEquipment);
  const equipOptions = equipmentState(run).available;
  const selectedEquip = selectedEquipment(run);
  const equipAt = equipOptions.findIndex((g) => g.equipmentId === selectedEquip?.equipmentId); // which of them the slot shows
  const selectedEquipDef = selectedEquipmentDef(run);
  // The SELECTED Equipment's charges: its own once-per-turn charge + the shared bonus pool (owner ruling
  // 2026-09-11). The pool is what makes the number read GREEN — it is above the Equipment's own baseline.
  const equipUsesNow = equipmentUsesLeft(run);
  const equipPoolNow = equipmentPool(run);
  // AMPLIFIED (owner design 2026-09-16): the selected Equipment's next activation triggers twice — its own stack
  // (Rune of Amplification / the Grand Workshop) or a pending Calibration Wrench charge it can spend (set 3
  // Neutrals, 2026-09-18; never the Wrench itself). The charge indicator turns BLUE while it does.
  // RUNE OF AMPLIFICATION'S END OF TURN BEAT (owner 2026-10-03, R-EOT-AMPLIFY-01): while the End-of-Turn playback
  // holds the lock the run is still the pre-commit one, so an Equipment the rune Amplified turns blue when its beat
  // delivers (the projection, via `useEotAmplified`), with the burst, never before and never only at the commit.
  const eotAmplified = useEotAmplified();
  const eotLock = useGame((s) => s.endTurnAnimating);
  const equipAmplifiedNow = selectedEquipDef && (equipmentWillAmplify(run, selectedEquipDef.id) || (eotLock && eotAmplified.has(selectedEquipDef.id))) ? 1 : 0;
  const equipCostNow = selectedEquipDef ? equipmentCostOf(run, selectedEquipDef) : 0;
  // DISCOUNTED below the definition's printed cost (Efficient Tooling, Quick Release, Overcharge, Empty Hands /
  // Last Tool, a temporary reduction): the coin goes GREEN, the same cue the Rune pivot and the offer price use.
  // The pill ALWAYS renders — a plain 0-cost Equipment shows '0' (owner report 2026-09-18: Bloodpot at 0 showed no
  // coin at all, which read as a missing price rather than a free press).
  const equipDiscountedNow = !!selectedEquipDef && equipCostNow < equipmentPrintedCost(run, selectedEquipDef);
  // Visible but DISABLED when unaffordable or spent — the handoff is explicit that the slot keeps showing the
  // Equipment and explains why it cannot be used, rather than vanishing.
  // R-EQUIP-NO-AIM-01 (Mike's live report 2026-12-21): a targeted Equipment with nothing it may aim at (the Culling
  // Knife with Umbra as the only Beast) is not ready either. It used to arm, show its prompt, light nothing and cancel.
  const equipReadyNow = !!selectedEquipDef && run.phase === 'recruit' && !clockLocked && equipUsesNow > 0 && run.embers >= equipCostNow
    && equipmentHasLegalAim(run);
  // The commit hands every charge back and drops this turn's discounts: the slot shows that only once it is covered.
  const { equipUses, equipPool, equipAmplified, equipCost, equipDiscounted, equipReady } = useHeldWhile(shopHeld, {
    equipUses: equipUsesNow, equipPool: equipPoolNow, equipAmplified: equipAmplifiedNow, equipCost: equipCostNow,
    equipDiscounted: equipDiscountedNow, equipReady: equipReadyNow,
  });
  // The wording for the version this player actually holds — a Gilded source prints the Gilded rule, and an
  // Amplified clock-window Equipment prints the doubled window it will really open (owner 2026-09-22).
  // Treat Bag (Cascades Beasts): "Repeat for every Beast you played this turn" prints its live repeat count.
  const equipRepeatOf = selectedEquipDef ? equipRepeatTribe(selectedEquipDef.effectId, selectedEquipDef.params) : null;
  const equipRepeatPlays = equipRepeatOf ? playedThisTurnFor(run, equipRepeatOf) : 0;
  const equipRule = selectedEquipDef && selectedEquip
    ? equipmentText(selectedEquipDef, selectedEquip.version, { amplified: equipAmplified > 0, chooseBothCharges: run.chooseBothCharges ?? 0, repeatPlays: equipRepeatPlays })
    : '';
  // Recollection (Recaller): the spell it would copy right now (R-TEXT-NEXT-SPELL-01).
  const equipNext = selectedEquipDef && selectedEquip ? equipmentNextSpell(run, selectedEquipDef, selectedEquip.version) : null;
  const equipArt = equipmentArtFor(selectedEquipDef?.id);
  // The HOUSING look (owner ask 2026-10-03): Classic draws the bronze bitmap frame; the CSS looks need no image.
  const equipLook = useEquipLook();

  /**
   * THE LEAVING FADE (owner ask 2026-08-28: "can you add a brief fade in/fade out for the equipment so it
   * doesn't simply disappear immediately?").
   *
   * Fading IN is free — a CSS animation on mount. Fading OUT is not: the slot renders off `run.equipment`, so
   * the frame the source minion dies or is sold, there is nothing left to paint. React has already unmounted
   * the thing we want to watch leave.
   *
   * So the panel LINGERS. The last frame that had an Equipment is kept, and when the run stops having one the
   * panel keeps rendering FROM THAT SNAPSHOT for the length of the fade, then drops. The lingering copy is
   * inert — no rail, no arming, button disabled — because it is a picture of something the player no longer
   * has, and letting them click it would be a lie about state.
   *
   * A ref, not state, for the snapshot itself: it is written on every render that has an Equipment and must
   * never cause one. Only the leaving FLAG is state, because that is the thing a re-render has to react to.
   */
  /**
   * THE ART SHEEN (owner ask 2026-08-29) — a band of light sweeps the Equipment ART when the slot's PICTURE
   * changes, with a clip alongside it.
   *
   * ── The trigger is the ART, not the equip ─────────────────────────────────────────────────────────────
   *
   * Owner: *"this sheen should not play if the player already has equipment shown and they play another equip
   * minion … the first equip / going from 0→1 equipment, or when equipment is swapped in the slot."*
   *
   * So it keys on the Equipment ID CURRENTLY SHOWN, and nothing else. A second Alchemist Frank leaves that id
   * unchanged, so there is no sweep, though the equip burst does play (R-FX-EQUIP-COPY-01: the copy adds a charge).
   * The two ask different questions: the burst "did a minion equip something?", this one "did the picture change?".
   * Swapping the rail to an Equipment you already held is the other way round: the sheen plays and the burst does
   * not. Keeping them separate is what makes both correct.
   *
   * The Start-of-Turn rebuild is silent for the same reason: same id, same picture.
   *
   * `key`-remounting the band is what restarts the CSS animation — re-adding a class to a live element does
   * not replay it, and a swap back and forth must sweep each time.
   */
  const shownEquipId = selectedEquipDef?.id;
  // The seq restarts the animation; `rev` carries the direction dial, which CSS cannot read from a number.
  const [sheen, setSheen] = useState<{ seq: number; rev: boolean }>({ seq: 0, rev: false });
  const lastShownRef = useRef<string | undefined>(shownEquipId);
  useEffect(() => {
    if (lastShownRef.current === shownEquipId) return;
    lastShownRef.current = shownEquipId;
    if (!shownEquipId) return; // losing the slot is a fade-out, not an arrival
    const cfg = getEquipSlotConfig();
    if (!cfg.sheenOn) return;
    // Both offsets are relative to the SLOT BURST — the moment the icon lands — so a negative dial reads as
    // "before the burst" rather than clamping against the cue.
    const granted = run.equipFx?.some((c) => c.kind !== 'use' && c.equipmentId === shownEquipId); // else swapped on the rail: no burst
    const burst = getEquipFxConfig().slotDelayMs + (granted ? EQUIP_CLICK_MS : 0);
    const at = Math.max(0, burst + cfg.sheenDelayMs);
    const rev = cfg.sheenDir === 1;
    const t = window.setTimeout(() => { setSheen((p) => ({ seq: p.seq + 1, rev })); }, at);
    if (cfg.sheenSfxOn) {
      sfx.equipmentSheen(cfg.sheenSfxVolume, Math.max(0, burst + cfg.sheenSfxDelayMs));
    }
    return () => { window.clearTimeout(t); };
  }, [shownEquipId]);

  const hasEquip = equipOptions.length > 0 && !!selectedEquip && !!selectedEquipDef;
  // The rail's hover intent: opens off the art, stays open across the gap to the rail (R-EQUIP-RAIL-HOVER-01).
  const equipSlotRef = useRef<HTMLDivElement | null>(null);
  useEquipRailHover(equipSlotRef, hasEquip && equipOptions.length > 1 && !equipArmed);

  /**
   * THE AMPLIFIED LOOK (owner ask 2026-09-22): *"it should only play when a usable equipment is equipped/selected.
   * if an equipment has 0 charges it should not show the animation."* Redone 2026-11-01 (owner-approved "Charged"
   * look): no longer a Pixi loop but a CSS state on the slot (`.eq-amp-set` below, equipSlot.css), with the same rule.
   *
   * The look shows on the slot while the SELECTED Equipment will Amplify its next
   * activation (`equipAmplified` — its own stack, Empty Hands' permanent Amplification, or a pending Calibration
   * it can spend: the same read that paints the charge number blue) AND has a charge to spend (`equipUses`: its
   * own once-per-turn charge plus the shared pool). Zero charges = no loop, exactly as the owner said, so using
   * the Equipment stops it in the same render that drops the number (unless Overcharge kept the charge and
   * Empty Hands kept the Amplification, in which case both stay true and so does the glow).
   *
   * `run.phase === 'recruit'` is LOAD-BEARING, not decoration: End of Turn resets every Equipment's own charge in
   * the same action that flips the phase to combat, and this bar stays mounted through the fight — without the
   * gate an Amplified Equipment reads a charge again during the whole combat and the loop runs over the arena.
   *
   * Paused (torn down, never left running unseen) under anything that covers the slot. Two reads, because the
   * overlays live in two places:
   *  - RUN-state overlays (`overlayCovering`): a Discover, a Choose One, a quest / power / Runeforge offer, a
   *    scouted board. They cover the slot, so the loops would run unseen behind a backdrop. A minimised Discover
   *    counts as covering (this bar cannot read the minimise flag), which errs on the side of not paying.
   *  - UI-store overlays (`uiCovering`): the Compendium (Tab), the Inspect view, the Ctrl+B bug reporter, the
   *    ladder / balance pages and the title. Every one is a fixed full-viewport backdrop above that canvas too
   *    (review finding 2026-09-22: the Book left the ring burning behind its blur). The set is the one Recruit
   *    folds into `overlayOpen`, which pauses the shop clock and the combat replay,
   *    PLUS the Inspect view, which nothing on it wants this glow behind. Keep the two lists in step. ONE boolean
   *    selector, so the bar re-renders when the answer flips and not when any one flag does. (`showTitle` is
   *    here for parity: today `isPreRun` unmounts this bar with the title and the unmount teardown catches it.)
   */
  const overlayCovering = !!(run.discover?.length || run.chooseOne || run.questOffer || run.powerOffer
    || run.runeforgeOffer || run.scoutedNextOpponent?.length);
  const uiCovering = useGame((s) => s.showTitle || s.showLeaderboard || s.showRankings || s.showCareer || s.showBook
    || s.showBalance || s.bugReportOpen || !!s.inspect);
  const ampShow = hasEquip && equipAmplified > 0 && equipUses > 0 && (run.phase === 'recruit' || shopHeld) && !overlayCovering && !uiCovering;
  // THE RELEASE (owner ask 2026-11-01): the Amplified activation firing lets the charge go in two soft rings on the
  // slot, one per trigger. Keyed on the Equipment that WAS Amplified and a fresh use cue for it.
  useAmplifiedReleaseFx(run.equipFxSeq, run.equipFx, hasEquip && equipAmplified > 0 && selectedEquipDef ? selectedEquipDef.id : null);

  /**
   * "EMPTY" — the Equipment ran out of uses (owner ask 2026-08-29).
   *
   * *"there will be cases where players have more than 1 use available, this should only play when the player
   * has 0 equipment uses left. if a player then GAINS an equipment use somehow, and then again uses it and
   * hits 0, this would play as well. it's essentially an 'empty' effect."*
   *
   * So the trigger is the TRANSITION to zero, not the state of being at zero. Spending the first of two uses
   * leaves one and is silent; spending the second empties it and fires. A bonus use granted mid-turn takes it
   * off zero, and spending that one fires again — which falls out of watching the edge rather than the value,
   * with no special case for "how did it get back above zero".
   *
   * A fresh mount at zero is silent for the same reason the sheen is: the ref starts at the current value, so
   * only a change while mounted counts. Returning from combat would otherwise puff every time.
   */
  const equipEmptyRef = useRef(equipUses);
  const equipPressAt = useRef(-Infinity);
  const wasAmplified = useRef(false);
  const equipCoolTimer = useRef<number | undefined>(undefined);
  useEffect(() => {
    const was = equipEmptyRef.current;
    equipEmptyRef.current = equipUses;
    const amplified = wasAmplified.current;
    wasAmplified.current = equipAmplified > 0;
    if (!hasEquip || equipUses !== 0 || was === 0) return;
    if (!canPlayDefs()) return;
    const play = (): void => {
      const el = document.querySelector<HTMLElement>('.statusbar .equipslot:not(.leaving) .heropowerbtn');
      if (!el) return;
      const at = middleOf(el);
      playDef('equipment-used-up', { source: at, target: at, cursor: at });
    };
    // Right after a press the click of that press comes first, and it cools from there. An Amplified use lets both its rings go first.
    const wait = Math.max(amplified ? AMPLIFIED_MS : 0, untilClick(equipPressAt.current, performance.now()));
    if (wait === 0) { play(); return; }
    window.clearTimeout(equipCoolTimer.current); // in a ref: a render in between must not cancel it
    equipCoolTimer.current = window.setTimeout(play, wait);
  }, [equipUses, hasEquip, equipAmplified]);
  useEffect(() => () => window.clearTimeout(equipCoolTimer.current), []);

  // ANCIENT OF GENESIS × HUNCH (2026-09-30): every 5th spell recharges Rounded Spellbook at 1 Gold. The button plays
  // the authored `hero-power-spark` (the press flourish) plus the pulse cue, one per bump of the sim's presentation
  // counter; a fresh mount is silent (the ref starts at the current value).
  const rechargeSeq = run.ancients?.rechargeFxSeq;
  const rechargeRef = useRef(rechargeSeq);
  useEffect(() => {
    if (rechargeSeq === undefined || rechargeSeq === rechargeRef.current) return;
    rechargeRef.current = rechargeSeq;
    if (!canPlayDefs()) return;
    const el = document.querySelector<HTMLElement>('.statusbar .heropanel:not(.heropanel2):not(.equipslot) .heropowerbtn')
      ?? document.querySelector<HTMLElement>('.statusbar .heropowerbtn');
    if (!el) return;
    const r = el.getBoundingClientRect();
    const at = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    sfx.pulse();
    playDef('hero-power-spark', { source: at, target: at });
  }, [rechargeSeq]);

  const equipSnapRef = useRef<{ name: string; rule: string; art?: string; cost: number; discounted: boolean; version: string } | null>(null);
  if (hasEquip) {
    equipSnapRef.current = {
      name: selectedEquipDef!.name, rule: equipRule, art: equipArt,
      cost: equipCost, discounted: equipDiscounted, version: selectedEquip!.version,
    };
  }
  const [equipLeaving, setEquipLeaving] = useState(false);
  const hadEquipRef = useRef(hasEquip);
  useEffect(() => {
    if (hadEquipRef.current === hasEquip) return;
    hadEquipRef.current = hasEquip;
    if (hasEquip) { setEquipLeaving(false); return; }
    setEquipLeaving(true);
    const t = window.setTimeout(() => { setEquipLeaving(false); }, getEquipSlotConfig().fadeOutMs);
    return () => { window.clearTimeout(t); };
  }, [hasEquip]);
  // What the leaving copy paints from. Null only if the slot has never held anything, in which case
  // `equipLeaving` is false too and none of this renders.
  const equipSnap = equipSnapRef.current;
  // HENCHMAN offer (owner spec 2026-08-03): the hero's bound recruit at its decayed price — null for the many
  // heroes with none authored yet, and after the once-per-run buy. PLACEHOLDER SURFACE: a plain chip under the
  // power pill so the mechanic is playable end-to-end; the real presentation is Mike's to design.
  const henchman = run.phase === 'recruit' || shopHeld ? henchmanOffer(run) : null;
  const henchmanDef = henchman ? CARD_INDEX[henchman.cardId] : undefined;
  // Some powers unlock on a later turn (Myra's Encore — turn 3); locked (and unusable) before then.
  const unlockWave = power.unlockWave ?? 1;
  const unlocked = run.wave >= unlockWave;
  // Passive powers (Spellbinder) are always-on — never armed, never "used".
  const isPassive = !!power.passive;
  // Once-per-game powers (Indy's Gild) gate on heroPowerSpent; the rest recharge each wave. Fortify can
  // target a warband minion OR a tavern offer, so it's usable whenever ready — no friend required.
  const withinUses = power.maxUses ? (run.heroPowerUses ?? 0) < power.maxUses : true;
  // Jenkins's Dynamite Dig has an ESCALATING cost (1 Gold + 1 per prior use), not a fixed `power.cost`.
  const digCost = power.kind === 'dynamiteDig' ? (run.heroPowerUses ?? 0) : undefined;
  // Tiff's Dragon Tamer has a SHRINKING cost (5 − a discount per Dragon/spell bought since the last use).
  const tamerCost = power.kind === 'dragonTamer' ? dragonTamerCostOf(run) : undefined;
  // Hunch's Rounded Spellbook also shrinks — 3, −1 per turn since the last use (shared helper, so the coin
  // shows exactly what the reducer charges).
  const bookCost = power.kind === 'roundedSpellbook' ? roundedSpellbookCostOf(run) : undefined;
  // (Harlan's Buyout and every other price ride `liveCost` below — the shared `heroPowerCostOf`.)
  // CROUPIER CIA: her power art is the SUIT that will pay next, not one fixed image — the button is how the
  // player sees which reward they are working toward. Falls back to her plain portrait art if a suit image is
  // ever missing, so a half-wired art folder degrades instead of rendering nothing.
  // Cassen while a commission is in flight: the button is LOCKED but its art must stay bright, because that
  // art is how the player sees which commission is running. Without this the shared "unusable active power"
  // rule dims the art to 10% and the button reads as empty (owner report 2026-08-17).
  // Cassen × Ancient of Time: a second slot keeps the button usable while the first runs.
  const commissionLocked = !!run.commission && !ancientCommissionSecond(run).open;
  const committed = power.kind === 'commission' && commissionLocked;
  // Once a quest/rune has been granted, the slot IS that grant: its own rule replaces the hero's ("get a quest
  // on turn 3" is no longer true or useful), and a quest also shows its objective progress.
  // `heroGrantOf`, never `run.heroGrantArt`: the grant only counts while the hero's OWN power holds the slot, so a
  // power gained mid-run shows its own art, name and rule (owner report 2026-10-26, R-HERO-GRANT-RELEASE-01).
  const grant = heroGrantOf(run);
  const grantQuest = grant?.kind === 'quest' ? run.activeQuests?.find((q) => q.questId === grant.id) : undefined;
  const grantQuestDef = grant?.kind === 'quest' ? QUEST_INDEX[grant.id] : undefined;
  const grantRuneDef = grant?.kind === 'rune' ? RUNE_INDEX[grant.id] : undefined;
  // Once the quest is DONE the objective is history — what matters is what it now gives you, so the tooltip
  // flips to the reward (owner report 2026-08-17: it still read "Cast 8 Rubies" after completing).
  const powerRule = grantQuestDef
    ? (grantQuest?.completed
      ? questRewardText(grantQuestDef.reward, { completed: true })
      : questObjectiveText(grantQuestDef.objective))
    : grantRuneDef ? liveRuneText(grantRuneDef.id, grantRuneDef.text, runeLive)
    : heroPowerText(run, 0, heroPowerLive);
  // THE TWO-SECTION TIP (owner 2026-12-09, R-TEXT-POWER-TIP-SECTIONS-01): with an Ancient picked, the hover shows the
  // power's own rule, then the Ancient in its own tinted section, and the live readouts only in the footer. The same
  // words as `powerRule`, cut by the engine (`heroPowerParts`); undefined with no written pairing (one block, as before).
  const powerParts = !grantQuestDef && !grantRuneDef ? heroPowerParts(run, heroPowerLive) : undefined;
  // ROSSLER (owner 2026-12-15: his power "looks normal, like the rest of the heroes"): once a face is picked his hover is the
  // standard tip, titled with that face, so the rule drops the face name the live text starts with. Before the pick it is
  // the standard tip too (owner 2026-12-22, R-HERO-ROSSLER-TIP-01).
  const rosslerFace = power.kind === 'rosslerCharm' ? run.rosslerFace : undefined;
  const tipRule = powerParts ? renameTerms(powerParts.power) : powerRule;
  const tipRuleShown = rosslerFace ? tipRule.replace(`**${ROSSLER_FACE_NAME[rosslerFace]}.** `, '') : tipRule;
  const adventure = storyLog(run); // THE STORYTELLER: his power tells the adventure (R-HERO-STORY-LOG-01)
  // …and the REWARD, on its own line beneath. The objective alone says what to do but not what you get — the
  // half that decides whether the quest is worth steering the run toward (owner ask 2026-08-22). Only while
  // the quest is UNFINISHED: once complete, `powerRule` above has already flipped to the reward, and printing
  // it twice would read as a bug. Live-first so a scaling reward shows its current magnitude, not the base.
  // A rune in the hero slot (Runesmith, Guardian) keeps the spell line its rack tip prints (R-TEXT-NEXT-SPELL-01).
  const slotRuneTip = grantRuneDef ? runeTipLines(grantRuneDef.id, { run, live: runeLive }) : null;
  const powerReward = grantQuestDef && !grantQuest?.completed
    ? (questRewardLiveText(grantQuestDef.reward, questRewardLiveOf(run, grantQuestDef.reward))
      ?? questRewardText(grantQuestDef.reward))
    : null;
  // …and CASSEN's button wears the art of the commission currently running, reverting to his plain art the
  // moment it matures. Both fall back to the hero's own art if a variant image is missing, so a half-wired
  // folder degrades instead of rendering nothing (there is no CassenHP3 yet).
  // Fi / Coran / Runesmith / Guardian: once their granted quest or rune is chosen, the button wears ITS art —
  // the grant is the power. Falls back to the hero's own art if that piece is unwired.
  const grantArt = grant
    ? (grant.kind === 'rune' ? runeArt(grant.id) : questArt(grant.id))
    : undefined;
  // The art follows the WIELDED power's hero (Mimic's disguise / Void's first pick) — the native id for
  // everyone else. Suit/commission variants resolve against the same id, so a mimicked Lucky Seat shows the
  // queued suit exactly as Ayse would.
  const artHeroId = run.voidPowerIds?.[0] ?? run.adoptedPowerId ?? run.mimicPowerId ?? hero.id;
  const powerArt = grantArt ?? (power.kind === 'luckySeat' && run.ciaSuit
    ? (heroPowerArt(`cia-${run.ciaSuit}`) ?? heroPowerArt(artHeroId))
    : power.kind === 'commission' && run.commission
      ? (heroPowerArt(`cassen-${run.commission.kind}`) ?? heroPowerArt(artHeroId))
      // ROSSLER (owner 2026-12-03): his default power art until the turn-4 pick, then the picked face's art for good.
      : (heroPowerArt(rosslerPowerArtKey(artHeroId, rosslerActiveFace(run))) ?? heroPowerArt(artHeroId)));
  // Gambler's Dice locks for as many turns as it rolled — how many turns remain.
  // Turns still owed on a recharge-locked power (Gambler's dice, Aster's Preparation). Shared with the
  // tutorial's readiness predicate via `heroPowerLockTurns` so the button, the coach and the reducer agree —
  // Preparation used to be missing here, so a locked power looked armed and clicking it silently no-opped.
  // GAMBLER × ANCIENT OF DEATH, LIVE (R-AVENGE-PER-COMBAT-01): each Avenge the fight on screen has fired takes its turn off
  // the lock right then, so the pill and the "locked Nt" line drop mid-fight and land where settle banks them.
  const diceLock = power.kind === 'dice' ? ancientDiceLockTurns(run, combatFriendlyDeaths ?? 0) : heroPowerLockTurns(run, power.kind);
  // GAMBLER'S DICE ROLL (owner ask 2026-08-14; 3D die per the 2026-09-17 handoff): the shared `DiceRoll`
  // overlay tumbles a real die and lands it ON the power button, then HANDS OFF to the held face below as it
  // fades — so the number is never taken away. Presentation only — the value is the seeded roll the reducer
  // already made (`heroDiceRoll`; `heroDiceLockUntil - wave` is the same number); the die only reveals it.
  // The button's rect is read ONCE per roll, here, never per frame. `settled` flips at t = 1 so the held face
  // appears under the fading overlay; `null` again once the overlay has retired.
  const powerBtnRef = useRef<HTMLButtonElement>(null);
  const powerBtn2Ref = useRef<HTMLButtonElement>(null);
  // THE PORTRAIT'S DROP SHADOW, UNDER THE BOARD (owner 2026-10-29: "make sure the hero portrait shadow ... is also behind
  // the hero power/board"). The shadow is a soft circle in the board's shade layer (styles.css .boardbg-shade), which
  // cannot see the portrait, so this writes where the portrait disc sits (stage px) as --psh-cx/--psh-cy/--psh-r0. Read
  // on mount, once more after the entrance settles, and on a stage change (resize/rotation): never per frame, and never
  // mid-lunge, so the shadow stays put under the resting portrait.
  const portraitRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = portraitRef.current;
    if (!el) return undefined;
    const root = document.documentElement.style;
    let raf = 0;
    const measure = (): void => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        // Against the stage as it is drawn RIGHT NOW (its box and its current scale), not the published fit: the
        // spectate theater eases its scale, so mid-glide the fit is already the target while the portrait is still
        // drawn at the old size (R-SPECTATE-THEATER-02). Same answer at rest. Theater only (never on a phone, so never
        // the rotated sideways stage); elsewhere the fit.
        const st = document.documentElement.hasAttribute('data-lv-theater') ? document.getElementById('stage') : null;
        const sr = st?.getBoundingClientRect();
        const cur = st && sr && st.offsetWidth > 0 ? sr.width / st.offsetWidth : 0;
        const pr = el.getBoundingClientRect();
        const r = cur > 0 && sr
          ? { left: (pr.left - sr.left) / cur, top: (pr.top - sr.top) / cur, width: pr.width / cur, height: pr.height / cur }
          : rectToStage(pr);
        if (!(r.width > 0)) return;
        root.setProperty('--psh-cx', `${r.left + r.width / 2}px`);
        root.setProperty('--psh-cy', `${r.top + r.height / 2}px`);
        root.setProperty('--psh-r0', `${r.width / 2}px`);
      });
    };
    measure();
    const settle = window.setTimeout(measure, 700);
    const off = onStageChange(measure);
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(settle);
      off();
      for (const k of ['--psh-cx', '--psh-cy', '--psh-r0']) root.removeProperty(k);
    };
  }, []);
  // A Versus SPECTATOR sees the hero-power press the player made (`pressCue.ts`): the same cue, SFX and spark.
  useEffect(() => onPressCue('heroPower', () => {
    sfx.pulse();
    sfx.heroPower(hero.id);
    const r = powerBtnRef.current?.getBoundingClientRect();
    if (r) playDef('hero-power-spark', { source: { x: r.left + r.width / 2, y: r.top + r.height / 2 }, target: { x: r.left + r.width / 2, y: r.top + r.height / 2 } });
  }), [hero.id]);
  // FRANK × ANCIENT OF WAR: each Clearance stack an Avenge gains MID-FIGHT pops the power with the one-shot
  // 'hero-power-spark' as it happens (the red uses count re-keys and bumps alongside). One rect read per gain, never
  // per frame; a new fight resets the delta to 0, which is not a gain.
  // DARAH × ANCIENT OF WAR rides the same pop: a Swap charge its Pummel pays mid-fight.
  const liveHeroStacks = (clearanceStacks ?? 0) + (combatSwapCharges ?? 0);
  const prevClearanceStacks = useRef(liveHeroStacks);
  useEffect(() => {
    const now = liveHeroStacks;
    const was = prevClearanceStacks.current;
    prevClearanceStacks.current = now;
    if (now <= was) return;
    const el = powerBtnRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    playDef('hero-power-spark', { source: { x: cx, y: cy }, target: { x: cx, y: cy } });
  }, [liveHeroStacks]);
  const [dieRoll, setDieRoll] = useState<{ result: DieFace; anchor: { x: number; y: number }; seed: number; settled: boolean } | null>(null);
  const prevDiceLock = useRef(run.heroDiceLockUntil);
  useEffect(() => {
    const prev = prevDiceLock.current;
    prevDiceLock.current = run.heroDiceLockUntil;
    // A NEW roll only ever pushes the lock later. Gambler × Ancient of Death SHORTENS it, which is not a roll: no tumble.
    if (power.kind !== 'dice' || !run.heroDiceLockUntil || run.heroDiceLockUntil === prev || run.heroDiceLockUntil < (prev ?? 0)) return;
    const rolled = run.heroDiceRoll ?? (run.heroDiceLockUntil - run.wave);
    if (rolled < 1 || rolled > 6) return;
    const r = powerBtnRef.current?.getBoundingClientRect();
    if (!r) return;
    setDieRoll({
      result: rolled as DieFace,
      anchor: { x: r.left + r.width / 2, y: r.top + r.height / 2 },
      seed: diceSeed('power', run.wave, rolled),
      settled: false,
    });
    sfx.gamble(); // the die launches (the same cue the Gamble spell's throw uses)
  }, [run.heroDiceLockUntil, run.heroDiceRoll, run.wave, power.kind]);
  // The settled face STAYS UP for the rest of the turn (owner ruling 2026-08-16) — it used to hand the slot
  // back to the lock countdown after 1.1s, which read as the number being taken away. `heroDiceRollWave` is the
  // authority on "this turn", so a reload mid-turn still shows it and the next turn drops it with no explicit
  // clear. Only the tumble itself is local state — and while the 3D die is still in the air the held face
  // waits (it takes over at the die's settle, under the overlay's fade).
  const diceHeld = power.kind === 'dice' && run.heroDiceRollWave === run.wave ? (run.heroDiceRoll ?? null) : null;
  const diceHeldShown = diceHeld != null && (dieRoll == null || dieRoll.settled);
  useEffect(() => { if (diceHeld == null) setDieRoll(null); }, [diceHeld]);
  // HUNCH'S SPELL PREVIEW (owner ask 2026-08-14): hovering the power shows the spell it would hand you. Built
  // through the SHARED `instView`, so the preview prints the spell's LIVE value (spell power et al.) — the
  // card-text rule: never show a base number where the real one is knowable.
  // Cassen: the commission picker is local to this component, which owns the button — no cross-component
  // plumbing for a panel only one hero ever opens.
  const [pickingCommission, setPickingCommission] = useState(false);
  // WHICH slot opened the picker (Void can hold Commission/First-or-Last in slot 1) — threaded into the
  // picker's dispatch so the prize charges the slot that asked for it.
  const [pickerSlot, setPickerSlot] = useState(0);
  const [pickingFlash, setPickingFlash] = useState(false);
  const [hunchTip, setHunchTip] = useState<RefPopupPos | null>(null);
  // Measured pass: re-place on the preview's real size so it never runs off screen (2026-10-08).
  const hunchPopRef = useRef<HTMLDivElement | null>(null);
  useFitRefPopup(hunchPopRef, hunchTip, setHunchTip);
  const hunchHover = hunchTip !== null;
  /** Place the preview to the SIDE of the power (owner ask 2026-08-14) — the same floating side-popup a minion
   *  hover uses (`.cardref`), portalled to <body> so nothing in the status bar clips it, and flipped to the
   *  left when it would run off the right edge. */
  const showHunchTip = (el: HTMLElement): void => {
    const r = rectToStage(el.getBoundingClientRect()); // stage px (stage.ts): written as the popup's CSS left/top
    const vp = stageViewport();
    const cs = getComputedStyle(document.documentElement);
    const zoom = (parseFloat(cs.getPropertyValue('--inspect-zoom')) || 1) * (parseFloat(cs.getPropertyValue('--z-inspect-s')) || 1);
    const cardW = r.width * zoom * 1.5; // plate footprint, same estimate the card popup uses
    const gap = 10;
    const flip = r.right + gap + cardW > vp.w - 6;
    const estH = cardW * 1.5550; // plate aspect (800x1244)
    setHunchTip({
      left: flip ? Math.max(6, r.left - gap - cardW) : r.right + gap,
      top: Math.max(6, Math.min(r.top - estH / 3, vp.h - estH - 6)),
      origin: flip ? 'right' : 'left',
      anchorLeft: r.left, anchorRight: r.right, prefTop: r.top - estH / 3,
    });
  };
  // Powers whose HOVER shows the card they would hand you (owner asks 2026-08-14 Hunch, 2026-08-24 Fibbsy) —
  // you cannot judge the power without seeing what it produces. Hunch shows the spell it re-grants; Fibbsy
  // shows a Ruby at its LIVE value (base 1/1 + the run's accrued `rubyBonus`), so the player sees each Ruby is
  // currently, say, a 3/3. Both render from the same live `instView` the shop uses, so the printed value is real.
  const previewCardId = power.kind === 'roundedSpellbook' ? run.lastSpellCastId
    : power.kind === 'rubyWealth' ? 'ruby'
    // EMERALD WARDEN × WAR (owner ask 2026-11-22): Vanguard names Waking Rift, so its hover shows the spell.
    : power.kind === 'vanguard' ? ancientVanguardSpellId(run)
    : undefined;
  // THE CARDS IT NAMES (NamedCardsLayer): the quest or rune that owns the slot, else the power held now and its Ancient.
  // A power whose hover already shows its card (the block below) keeps that one.
  const heldPower = run.voidPowerIds?.[0] ?? run.adoptedPowerId ?? run.mimicPowerId ?? run.heroId;
  const powerRefs = grantQuestDef ? `quest:${grantQuestDef.id}` : grantRuneDef ? `rune:${grantRuneDef.id}` : previewCardId ? undefined
    : `hero:${heldPower}${run.ancientsEnabled && run.ancients?.picked ? ` ancient:${ancientPairingHeroId(run)}:${run.ancients.picked}` : ''}`;
  // A Ruby is a MINION token, so — unlike Hunch's spell — its preview needs real instance stats: the def's
  // base plus the run's LIVE ruby bonus (`rubyStatBonus`, the same value the shop's Ruby offer shows). A spell
  // carries no stats, so it stays 0/0. `instView` reads the stat footer AND the "+A/+H" grant text off these.
  const previewRuby = previewCardId === 'ruby';
  const previewRb = previewRuby ? rubyStatBonus(run) : { attack: 0, health: 0 };
  const previewBase = previewRuby ? CARD_INDEX['ruby'] : undefined;
  const hunchPreview = hunchHover && previewCardId
    ? instView(
      {
        uid: 'power-preview', cardId: previewCardId, tribe: 'neutral',
        attack: (previewBase?.attack ?? 0) + previewRb.attack,
        health: (previewBase?.health ?? 0) + previewRb.health,
        keywords: [], golden: false,
      },
      // …Live, like every other card-text surface: a Hunch preview hovered DURING a fight must print the value
      // the spell would cast for at this moment, not the pre-combat one (review 2026-09-22).
      run.tier, undefined, spellAttackBonusLive(run), spellHealthBonusLive(run), run.spellsThisTurn, run.deathrattlesTriggered,
      run.undeadAttackBonus, run.undeadHealthBonus, spellEscalationLive(run).attack, run.wave, run.spellsCast, undefined, undefined,
      { rubyBonus: previewRuby ? previewRb : run.rubyBonus, impAura: run.impBuff, topTribe: null },
    )
    : null;
  // Indy's Gild recharges after INDY_GILD_RECHARGE_GOLD spent since the last use — how much is banked so far.
  // The literal 40 that used to sit here (three times) was the pre-2026-08-07 value and never followed the
  // rebalance, so the pill promised a recharge at 40 Gold that the reducer only granted at 75.
  const gildSpent = power.kind === 'gild' && run.heroPowerSpent && run.indyGildRearmAt != null
    ? Math.max(0, Math.min(INDY_GILD_RECHARGE_GOLD, (countedGoldSpent(run)) - (run.indyGildRearmAt - INDY_GILD_RECHARGE_GOLD)))
    : 0;
  // The price this power ACTUALLY costs right now: a per-hero override when it has one, else the printed cost.
  // Rendered by the coin below and checked by `canHero` — the two must read the same value or they drift.
  // ANCIENTS: the chosen Ancient (only on a run that has them), tagged in the power's tip title.
  const pickedAncient = run.ancientsEnabled ? run.ancients?.picked : undefined;
  const liveCost = heroPowerCostOf(power, run, run.heroPowerUses ?? 0);
  /** How far a power's art is turned down while it cannot be pressed: less when only the Gold is missing (R-GLASS-TACTILE-01). */
  const powerDull = (cost: number | null | undefined): number => (cost && run.embers < cost ? 0.42 : 0.62);
  const canHero =
    !isPassive &&
    unlocked &&
    !eotAnimating &&
    !clockLocked &&
    withinUses &&
    // ANCIENT OF WAR × Frantic Frank: a banked Clearance stack re-arms a spent Clearance (the reducer's `stackUse`).
    // ANCIENT OF GENESIS × Xerox: a banked Copy Machine charge re-arms the spent once-per-game use (the reducer's `chargeUse`).
    (power.oncePerGame ? !run.heroPowerSpent || (power.kind === 'copyMachine' && ancientCopyChargeReady(run)) : run.heroReady || (power.kind === 'clearance' && ancientClearanceStacks(run) > 0) || (power.kind === 'displace' && ancientSwapCharges(run) > 0) || (power.kind === 'pocketMagic' && pocketCharges(run) > 0)) &&
    // ONE price, checked once. A shrinking power (Dragon Tamer / Dynamite Dig / Hunch / Buyout) used to be
    // gated by its DISCOUNTED cost *and* its printed base cost, so between the two you could see the real,
    // payable price on the coin while the button read as unaffordable — and the art dimmed to 10% (the
    // `:not(.ready)` rule in styles.css), which looks exactly like the hero-power art vanishing (owner bug
    // 2026-08-17). `liveCost` is the same fallback chain the coin renders, so shown price == checked price.
    (!liveCost || run.embers >= liveCost) &&
    diceLock === 0 && // Gambler: the roll is unusable while its lock runs
    !(power.kind === 'commission' && commissionLocked) && // Cassen: locked until the running commission pays out (Ancient of Time: two slots)
    !(power.kind === 'passaria' && !passariaHasTarget(run)) && // Priestess: no teammate, or nothing she may pass
    !(power.kind === 'gratitude' && !run.duos); // Cindy: no teammate to thank
  // CINDY'S GOLDEN GRATITUDE (R-DUOS-CINDY-01): pressed and waiting on the teammate's next minion buy. The button wears a
  // modest gold glow while it waits (a static shadow breathing by opacity, the kwglow rule), and the line says so.
  const gratitude = power.kind === 'gratitude' ? gratitudeView(run).state : null;
  // MAGICIAN'S MAGIC HAT (owner 2026-11-10, R-DUOS-MAGICIAN-01): a PASSIVE power that still calls out. While the next
  // buy would send the copy (the hat is one buy short of full, 2/3, with a copy left this turn) the panel and the button
  // wear the existing `ready` classes (the READY CALL, as authored) on top of `passive`, and keep them until that buy. Never in combat (`hat.ready` is Shop only), and never
  // while this turn's two copies are spent. The same component renders my teammate's view of my board, so they see it too.
  const hat = magicHatBadge(run);
  // THE SAME CALL FOR EVERY COUNTING PASSIVE (owner 2026-11-10: "perfect, add it to those too"): Re-Pete, Gorr, Juggler,
  // Pete, Ayse and Drakko wear it through the one shared predicate the hat now reads too (`passivePowerReady`): armed =
  // "your next action, or the end of this turn, fires this power". It follows the HELD power (Mimic, Power Shifter).
  const passiveReady = passivePowerReady(run, 0) && !eotAnimating;
  // QUILLEN (owner 2026-11-10: "add it to quillen when his is at 2/3 too"): a pressable power already wears the ready call
  // at every count, so "the next press pays out" is carried by the counter pill reading gold (colour only).
  const payout = activePowerPayout(run, 0, canHero);
  // Live power TALLY (owner ask 2026-07-16) — the Avenge-style numerals riding ABOVE the diamond for powers
  // that track a value: recharge/quest progress, cadence countdowns, scaling values, Jenkins's dig tier.
  // Null hides it (e.g. a completed quest fades away by unmounting; Robin with nothing banked shows nothing).
  // FRANK × ANCIENT OF WAR (owner 2026-09-30): the Clearance uses available right now (the turn's own + banked stacks +
  // stacks gained so far in the fight on screen), shown as a RED count at the top centre of the power while it is 2+.
  // DARAH × ANCIENT OF WAR: banked Swap charges read through the same red uses count and "N uses left" line.
  const ownPowerUses = power.usesPerTurn ? Math.max(0, power.usesPerTurn - (run.heroUsesThisTurn ?? 0)) : run.heroReady ? 1 : 0;
  const clearanceUses = power.kind === 'clearance' && run.ancientsEnabled ? ancientClearanceUsesBadge(run, clearanceStacks ?? 0)
    : power.kind === 'displace' && run.ancientsEnabled ? ancientSwapUsesBadge(run, combatSwapCharges ?? 0)
    // MERRIN (owner 2026-12-29): Pocket Magic's own uses this turn plus the banked charges.
    : power.kind === 'pocketMagic' ? pocketUsesBadge(run, ownPowerUses, combatFriendlyDeaths ?? 0) : null;
  const clearanceStackCount = power.kind === 'clearance' && run.ancientsEnabled ? ancientClearanceStacks(run)
    : power.kind === 'displace' && run.ancientsEnabled ? ancientSwapCharges(run)
    : power.kind === 'pocketMagic' ? pocketCharges(run) : 0;
  // A TURN countdown draws as pips instead of the text pill (R-TEXT-TURN-PIPS-01): the power's own, or a granted rune's
  // turn cadence. A granted quest's tracker is never a turn count, so it keeps the slot as text.
  const powerCountdown: TurnCountdown | null = (grantQuest && grantQuestDef) ? null
    : grantRuneDef ? runeTurnCountdown(run, grantRuneDef.id)
    : heroPowerCountdownOf(power, run, { spent: !!run.heroPowerSpent, diceLock });
  // ROSSLER's Handsome (owner 2026-12-03: "the rossler heal needs an avenge counter when it is selected"): the shared
  // Avenge tally in the header stack fills with each friendly death and resets on each heal, and the "N left" pill beside
  // it carries the fires left this combat (2). Before the pick his turn-4 countdown is the power's turn pips
  // (`heroPowerTurnCountdown`). Read off the fight on screen, so a spectator's view (the watched run) shows the same.
  const rsBadges = power.kind === 'rosslerCharm'
    ? rosslerBadges({ face: rosslerActiveFace(run), picked: !!run.rosslerFace, wave: run.wave }, { friendlyDeaths: combatAvengeDeaths, handsomeFires: combatHandsome, charmingFires: combatCharming })
    : null;
  const rsAvengeLeft = rsBadges?.avenge ?? null;
  const rsTally = rsBadges ? rsBadges.pill : undefined;
  const powerTally: string | null = rsTally !== undefined ? rsTally : (grantQuest && grantQuestDef)
    // A granted QUEST owns the slot while it runs: its objective tracker is the useful number.
    ? questProgressText(grantQuest.progress, grantQuestDef.objective, grantQuest.completed)
    // A granted RUNE (Runesmith / Guardian's forge pick) sits HERE, not in the rack (R-RUNESLOT-01), so the slot
    // carries the live x/N meter its rack badge used to show.
    : grantRuneDef ? runeTally(run, grantRuneDef.id)
    : heroPowerTallyOf(power, run, { spent: !!run.heroPowerSpent, uses: run.heroPowerUses ?? 0, combatEnemyDeaths, diceLock });
  // A live MAGNITUDE printed on the power art itself (the pill above it carries progress). Odelle only, for
  // now — the slot exists because "how much is this giving me" and "how close is the next step" are two
  // different questions, and one pill cannot answer both (owner ask 2026-08-22).
  // The picked Ancient's live counters (R-HUD-POWER-COUNTERS-01), from the engine, live through the fight on screen.
  // Bram's own tally already IS his Ancient's Avenge count (`ancientInvestmentTally`), so his is not drawn twice.
  // WHERE EACH COUNTER GOES (owner 2026-12-03: "this node ... should mostly sit in the hero power as text"): every live
  // VALUE the power prints (x/y progress, banked Gold, a stored value, a tier) is text ON the art (`faceXY`; an Ancient's
  // value is a smaller line there). Only what reads as a strip sits above the medallion: the Avenge tally, the turn pips,
  // and "N left" uses.
  const faceXY = powerTally && !/ left$/.test(powerTally) ? powerTally : null;
  const headerTally = powerTally && !faceXY ? powerTally : null;
  const ancientCounterList = run.ancientsEnabled
    ? ancientCounters(run, heroPowerLive).filter((c) => !(c.id === 'avenge' && power.kind === 'investment'))
    : [];
  const ancientFaceXY = ancientCounterList.filter((c): c is Extract<AncientCounter, { kind: 'xy' }> => c.kind === 'xy');
  const ancientHeaderCounters = ancientCounterList.filter((c) => c.kind !== 'xy');
  // THE ANCIENT'S QUEST COMPLETES (owner 2026-12-26: "needs an animation when it completes somewhat similar to minion
  // completes"): the minion Quest's own completion scene, on the hero power. Once per run; a loaded run plays nothing.
  const heroQuestDone = !!run.ancients?.heroQuest?.done;
  const heroQuestSeenRef = useRef(`${run.seed}:${heroQuestDone}`);
  useEffect(() => {
    const was = heroQuestSeenRef.current;
    heroQuestSeenRef.current = `${run.seed}:${heroQuestDone}`;
    const r = heroQuestDone && was === `${run.seed}:false` ? powerBtnRef.current?.getBoundingClientRect() : undefined;
    if (r && r.width > 0) playQuestComplete('hero-power', { cx: r.left + r.width / 2, cy: r.top + r.height / 2, w: r.width, h: r.height }, { card: powerBtnRef.current });
  }, [run.seed, heroQuestDone]);
  const powerCenter = heroPowerCenterOf(power, run, combatEnemyDeaths); // (a hero Avenge is a tally in the header stack now)
  // ROSSLER's Handsome Avenge (3) on the shared tally (R-TEXT-AVENGE-TALLY-01): deaths since the last fire, filling up,
  // then the reset after the heal. Null once both fires are spent (the pill dims instead).
  const rosslerTally = rsAvengeLeft != null ? { have: ROSSLER_HANDSOME.every - rsAvengeLeft, need: ROSSLER_HANDSOME.every } : null;
  // The big line under the hero name: what tapping the power does *right now*.
  const powerLine = isPassive
    ? power.kind === 'spellAmplify'
      ? `${power.name} · +${spellAmplifyBonus(run.spellsCast)}/+${spellAmplifyBonus(run.spellsCast)} · ${run.spellsCast % 10}/10`
      : power.kind === 'quest'
        ? `${power.name} · ${run.heroPowerSpent ? 'complete' : `${run.drakkoBuys}/${ancientDrumlineNeed(run)}`}`
        : power.kind === 'questChronos'
          ? `${power.name} · ${run.heroPowerSpent ? 'complete' : `${run.eotMinionBuys ?? 0}/4`}`
          : power.kind === 'collision'
            ? `${power.name} · ${Math.min(5, run.cassenKills + combatEnemyDeaths)}/5`
            : power.kind === 'recurringGoldcrafter'
                ? `${power.name} · ${run.wave % 4 === 0 ? 'this turn' : `in ${4 - (run.wave % 4)} turn${4 - (run.wave % 4) === 1 ? '' : 's'}`}`
                : power.kind === 'crownTally'
                  ? `${power.name} · ${run.keshiTierPoints}/${KESHI_CROWN_THRESHOLD}`
                  : hat
                    ? `${power.name} · ${hat.status}`
                    : `${power.name} · passive`
    : heroArmed
      ? 'Pick a minion…'
      : !unlocked
        ? `${power.name} · unlocks turn ${unlockWave}`
        : power.kind === 'fortify'
          ? `${power.name} · +${run.tier}/+${run.tier}`
          : power.kind === 'gainMaxMana'
            ? `${power.name} · ${!run.heroReady ? 'used' : run.embers >= (power.cost ?? 0) ? `${power.cost} Gold` : `need ${power.cost} Gold`}`
            : power.kind === 'rubyWealth'
              ? `${power.name} · ${!run.heroReady ? 'used' : !power.cost ? 'FREE' : run.embers >= (power.cost ?? 0) ? `${power.cost} Gold` : `need ${power.cost} Gold`}`
            : power.kind === 'gild'
              ? `${power.name} · ${run.heroPowerSpent ? `${gildSpent}/${INDY_GILD_RECHARGE_GOLD} Gold` : 'ready'}`
              : power.kind === 'scalingGold'
                  ? `${power.name} · ${run.heroPowerSpent ? 'spent' : `+${1 + run.wave} Gold`}`
                  : power.kind === 'dynamiteDig'
                    ? `${power.name} · ${!run.heroReady ? 'used' : digCost === 0 ? 'FREE' : run.embers >= digCost! ? `${digCost} Gold` : `need ${digCost} Gold`}`
                    : power.kind === 'dragonTamer'
                      ? `${power.name} · ${!run.heroReady ? 'used' : tamerCost === 0 ? 'FREE' : run.embers >= tamerCost! ? `${tamerCost} Gold` : `need ${tamerCost} Gold`}`
                      : power.kind === 'roundedSpellbook'
                        ? `${power.name} · ${!run.heroReady ? 'used' : bookCost === 0 ? 'FREE' : run.embers >= bookCost! ? `${bookCost} Gold` : `need ${bookCost} Gold`}`
                        : diceLock > 0
                          ? `${power.name} · locked for ${diceLock} turn${diceLock === 1 ? '' : 's'}`
                          // A once-per-GAME power must never read "once per turn" (owner report 2026-08-14 — Xerox).
                          : gratitude
                            ? `${power.name} · ${gratitude === 'armed' ? 'waiting for your teammate' : gratitude === 'paid' ? 'spent' : run.duos ? 'once per game' : 'needs a teammate'}`
                          : power.oncePerGame
                            // ANCIENT OF GENESIS × Xerox: banked Copy Machine charges read as uses left.
                            ? power.kind === 'copyMachine' && ancientCopyCharges(run) > 0
                              ? `${power.name} · ${(run.heroPowerSpent ? 0 : 1) + ancientCopyCharges(run)} uses left`
                              : `${power.name} · ${run.heroPowerSpent ? 'spent' : 'once per game'}`
                            // …and neither must a capped-USES power (Rascal: twice a game, not once a turn —
                            // owner report 2026-08-16). The cap is the headline; the once-per-turn gate is
                            // still enforced, it just isn't what the player needs told.
                            : power.maxUses
                              ? `${power.name} · ${(run.heroPowerUses ?? 0) >= power.maxUses ? 'spent' : usesPerGame(power.maxUses)}`
                              // FRANK × WAR: with banked stacks it is no longer once per turn, so say how many uses remain.
                              : clearanceStackCount > 0
                                ? `${power.name} · ${ownPowerUses + clearanceStackCount} ${ownPowerUses + clearanceStackCount === 1 ? 'use' : 'uses'} left`
                                : `${power.name} · ${run.heroReady ? 'once per turn' : 'used'}`;
  // The live status line (current magnitude + countdown) shown ON HOVER, with the leading "Name · " stripped
  // (the name is the tip's header). Reuses the same live computations the old always-visible line did.
  const powerStatus = powerLine.startsWith(`${power.name} · `) ? powerLine.slice(power.name.length + 3) : powerLine;
  // The tip footer's right side (R-TEXT-POWER-TIP-FOOT-01): the live status, unless it only repeats the kind label on
  // the left ("passive", "once per turn", ...) or says "ready"; a ready ACTIVE power with a price shows the price.
  const statusSaysKind = !powerStatus || /^(ready|passive|once per turn|once per game|(once|twice|\d+ times) per game)$/i.test(powerStatus);
  const powerFootState: string | null = !statusSaysKind ? powerStatus.charAt(0).toUpperCase() + powerStatus.slice(1)
    : !isPassive && liveCost && run.heroReady ? `${liveCost} Gold` : null;
  // REFRESH FLASH (owner note 2026-07-16, mirroring the End Turn diamond's relight): when the power comes
  // back up for usage the face blooms once. The signal is canHero AND the shop being on screen — a re-arm
  // that lands during combat (the reducer preps next-turn state early) defers its bloom to the moment the
  // shop returns, instead of firing invisibly mid-fight and reading "late"/missed (owner report). Covers
  // every re-arm path: start-of-shop recharge, Indy's Gild mid-shop, re-affording a costed power. One-shot
  // on mount (the layer unmounts after the tuner's `flash · refresh` ms + the 0.2s CSS delay); 0 disables.
  // ACTIVATION BURST (owner ask 2026-07-16): when the power actually FIRES — heroReady flipping
  // true→false mid-recruit (per-turn powers) or heroPowerSpent flipping false→true (once-per-game) —
  // spray sparks in all directions from the diamond. Covers targeted + untargeted paths alike.
  const prevReady = useRef(run.heroReady);
  const prevSpent = useRef(run.heroPowerSpent);
  useEffect(() => {
    const used = (prevReady.current && !run.heroReady) || (!prevSpent.current && run.heroPowerSpent);
    prevReady.current = run.heroReady;
    prevSpent.current = run.heroPowerSpent;
    if (!used || run.phase !== 'recruit') return;
    const el = document.querySelector('.heropowerbtn');
    if (!el) return;
    const r = el.getBoundingClientRect();
    pixiFx.heroPowerBurst(r.left + r.width / 2, r.top + r.height / 2, getAimFxConfig());
  }, [run.heroReady, run.heroPowerSpent, run.phase]);

  // MAGICIAN (R-DUOS-MAGICIAN-01): the copy just left (this turn's sent count rose in the Shop): the same activation
  // burst a used power sprays, under the copy's face as it rises out of the hat (`versus/hatSend.tsx`).
  const hatSent = hat && run.magicHatSentWave === run.wave ? run.magicHatSent ?? 0 : 0;
  const prevHatSent = useRef(hatSent);
  useEffect(() => {
    const rose = hatSent > prevHatSent.current;
    prevHatSent.current = hatSent;
    if (!rose || run.phase !== 'recruit') return;
    const el = document.querySelector('.heropowerbtn');
    if (!el) return;
    const r = el.getBoundingClientRect();
    pixiFx.heroPowerBurst(r.left + r.width / 2, r.top + r.height / 2, getAimFxConfig());
  }, [hatSent, run.phase]);

  const [refreshFlash, setRefreshFlash] = useState(false);
  // (`passiveReady`: a passive power turning armed blooms once, exactly as a power coming back up does.)
  const flashSignal = (canHero || passiveReady) && run.phase === 'recruit';
  const prevFlashSignal = useRef(false);
  const flashTimerRef = useRef<number | undefined>(undefined);   // see below — must outlive the effect
  useEffect(() => {
    const was = prevFlashSignal.current;
    prevFlashSignal.current = flashSignal;
    if (!flashSignal || was) return;
    const ms = getHeroPowerBtnConfig().refreshFlash;
    if (ms <= 0) return;
    setRefreshFlash(true);
    /* Clear timer in a REF, not this effect's cleanup: `flashSignal` going true→false inside the hold made the
       cleanup cancel the clear, and the rising-edge guard above then early-returns — so the flash stayed lit
       for good. Same defect as the medallion pulses (#735, #736). */
    if (flashTimerRef.current !== undefined) window.clearTimeout(flashTimerRef.current);
    flashTimerRef.current = window.setTimeout(() => {
      flashTimerRef.current = undefined;
      setRefreshFlash(false);
    }, ms + 280);
  }, [flashSignal]);
  // Pill text auto-fits its box (no ellipsis / no tooltip needed — owner note 2026-07-16).
  const playerNameRef = useFitText(playerName);
  // When effective HP drops (Armor or Resolve — a wave broke through), shake the chip + float the −X.
  const prevHp = useRef(run.resolve + run.armor);
  const [hit, setHit] = useState<{ amt: number; key: number } | null>(null);
  const hitTimerRef = useRef<number | undefined>(undefined);   // see below — must outlive the effect
  useEffect(() => {
    const prev = prevHp.current;
    const now = run.resolve + run.armor;
    prevHp.current = now;
    if (now < prev) {
      setHit({ amt: prev - now, key: prev });
      /* Ref timer, same reason as the refresh flash: effective HP moving again inside the 1100ms hold — armor
         gained, Resolve healed — cancelled the clear via the cleanup and took the `now < prev` branch out of
         play, leaving the −X float parked on the chip permanently. */
      if (hitTimerRef.current !== undefined) window.clearTimeout(hitTimerRef.current);
      hitTimerRef.current = window.setTimeout(() => {
        hitTimerRef.current = undefined;
        setHit(null);
      }, 1100);
    }
  }, [run.resolve, run.armor]);

  // Hero-portrait buff FLASH — a blast/shard pop with a small eased ripple whenever ANY run buff grows (spell
  // power, a tribe aura, max Gold, …). Keyed off the SUMMED magnitude of the run-buff rows, so a buff of any
  // kind rising bumps the key and replays the one-shot. Recruit-phase only source (run state, not the combat
  // delta) — combat has its own per-unit FX, and flashing the portrait every beat would be noise. (owner ask
  // 2026-07-21.) One-shot transform/opacity animation, so it never repaints at rest.
  const buffMag = gatherRunBuffs(run).reduce((sum, r) => {
    for (const m of r.value.matchAll(/-?\d+/g)) sum += Math.abs(Number(m[0]));
    return sum;
  }, 0);
  const prevBuffMag = useRef(buffMag);
  const [buffFlash, setBuffFlash] = useState(0);
  // Run-buff rows for the pop-out (folds in live combat gains via `combatBuffs`), plus its open state. The
  // pop-out is toggled by clicking the hero portrait and expands UPWARD out of its top edge.
  const combatBuffs = useGame((s) => s.combatBuffs);
  const buffRows = gatherRunBuffs(run, combatBuffs);
  const [buffsOpen, setBuffsOpen] = useState(false);
  // A PHONE (owner 2026-12-16: "Where can the player see the game wide buffs"): a tap on the portrait always opens the panel,
  // saying so when there are none yet, and a tap anywhere else closes it.
  const phone = touchUi().small;
  const buffsTap = buffRows.length > 0 || phone;
  useEffect(() => {
    if (!buffsOpen || !phone) return undefined;
    const away = (e: PointerEvent): void => { if (!(e.target as Element | null)?.closest?.('.statusbar .hero .f')) setBuffsOpen(false); };
    window.addEventListener('pointerdown', away, true);
    return () => window.removeEventListener('pointerdown', away, true);
  }, [buffsOpen, phone]);
  useEffect(() => {
    if (buffMag > prevBuffMag.current) setBuffFlash((n) => n + 1);
    prevBuffMag.current = buffMag;
  }, [buffMag]);

  return (
    // `shopphase`: the Shop is open, so a usable power can call for a press (the READY CALL in styles.css). Its `ready`
    // class alone stays on in combat, where a power cannot be used.
    <div className={`statusbar${run.phase === 'recruit' || shopHeld ? ' shopphase' : ''}`}>
      {/* ANCIENTS: the bronze plate on the table frame (R-ANCIENT-PLATE-01). First, so the hero cluster paints over it. */}
      {run.ancientsEnabled && <AncientPlate run={run} borrowed={!!duosFighterRun} />}
      {/* Completed-quest trophies — a horizontal row of art circles sitting directly above the hero panel. */}
      <QuestBadges run={duosFighterRun ?? undefined} />
      <div className="statusrow">
        {/* `pf-top` (owner report 2026-09-29): with a portrait-frame ring on, the whole hero block ranks ABOVE
            the hero-power diamond (a z41 sibling inside the bar's stacking context), so the ring's overhang
            paints over the button instead of under it. See `.statusbar .hero.pf-top` in styles.css. */}
        <div
          className={`hero${isPassive ? ' passive' : canHero ? '' : ' spent'}${heroArmed ? ' armed' : ''}${canHero && !heroArmed ? ' ready' : ''}${frame ? ' pf-top' : ''}`}
        >
          {/* Run buffs pop-out — expands UPWARD out of the portrait's top edge into the empty top-left board
              space when the portrait is clicked, anchored at the bottom so it grows up (owner rework 2026-08-14;
              it used to be a side drawer with a tab). */}
          <BuffsFrame open={buffsOpen} rows={buffRows} empty={phone ? 'No game-wide buffs yet' : undefined} />
          {/* The portrait holds the hero art; the PLAYER name rides the bottom pill, and CLICKING it toggles the
              run-buffs pop-out (the up-arrow at its top + the dark hover overlay are the cues). */}
          <div
            ref={portraitRef}
            className={`f${buffRows.length ? ' hasbuffs' : ''}${buffsOpen ? ' buffsopen' : ''}`}
            // LIVE PINGS (R-PING-08): a teammate or mentor pings the hero; the player's own right-click stays the emotes.
            data-ping={PING_HERO} data-ping-own="" data-ping-at="tiny"
            onClick={() => { if (buffsTap) setBuffsOpen((o) => !o); }}
            // EMOTES (owner 2026-10-13): right-click YOUR portrait for the emote menu. The browser menu is suppressed
            // here only; the left click (Buffs) and the hero power button are untouched. One rect read per open.
            onContextMenu={(e) => {
              e.preventDefault();
              const r = e.currentTarget.getBoundingClientRect();
              openEmoteMenu({ x: xToStage(r.left + r.width / 2), y: yToStage(r.top) });
            }}
            role={buffsTap ? 'button' : undefined}
            aria-expanded={buffsTap ? buffsOpen : undefined}
            aria-label={buffsTap ? (buffsOpen ? 'Hide run buffs' : 'Show run buffs') : undefined}
          >
            {/* THE LUNGE TARGET (owner ask 2026-08-25): a transform-clean wrapper GSAP owns for the post-combat
                hero strike. `.f` itself carries a base `transform: scale(1.2)`, and GSAP animating scale on it
                overwrote that — the portrait shrank to 1.0 mid-swing and the translate fought the base matrix.
                This wrapper has NO base transform, so the lunge is clean; the 1.2 lives on `.f` as its ancestor
                (heroStrike divides by the measured scale, so the geometry is unaffected). Everything visual —
                the art, name and attack pill — rides it together. */}
            <div className={`herolunge${pfClass(frame)}${duosSlide ? ' duosslide' : ''}${duosFallen ? ' duosfallen' : ''}`} style={frame?.hostStyle}>
            {/* Buff flash — remounts on `buffFlash` so the one-shot shard+ripple replays each time a run buff
                grows. `aria-hidden`, pointer-events none; sits over the art, under the name pill. */}
            {buffFlash > 0 && <span key={buffFlash} className="herobuff-blast" aria-hidden="true" />}
            {/* (The post-combat green attack pill and the red damage-taken number were retired 2026-09-28: the shared
                damage formation builds the blow and every hero attack punches the same big -N onto the target.) */}
            {shownHeroImg ? (
              <img decoding="sync" className="heroimg" src={shownHeroImg} alt={duosFighter ? duosFighter.name : hero.name} draggable={false} />
            ) : (
              <Icon name="anvil" />
            )}
            {/* Buffs affordance — the little arrow at the top of the portrait (only when there are buffs). */}
            {buffRows.length > 0 && <span className="herobuffs-arrow" aria-hidden="true">{buffsOpen ? '▾' : '▴'}</span>}
            {/* Hover affordance — the portrait darkens and spells out the click action (only when there are
                buffs to open; without any, the click is a no-op and there's nothing to explain). */}
            {buffRows.length > 0 && (
              <span className="herohover" aria-hidden="true">
                Click hero portrait to open / close the Buffs Panel
              </span>
            )}
            <PortraitFrame frame={frame} />
            </div>
            {/* The player NAME sits OUTSIDE `.herolunge`, so it stays put while the portrait lunges — matching
                the anchored health and the foe's anchored name (owner ask 2026-08-25). */}
            {playerName && <div className="heroname hudpill-name" ref={playerNameRef}>{playerName}</div>}
          </div>
          {/* Health as a compact white box under the hero — the number is Resolve (+Armor). Keeps the hit-shake
              + −X float when a wave breaks through. VERSUS reads the same box since 2026-10-26 (R-VERSUS-HEALTH-01: the
              run lands the resolver's Health and Armor when a fight settles; hearts are gone). In Duos it is the
              team's shared pool, which the run carries. */}
          <div
            className={`hpbox hudpill-hp${hit ? ' hit' : ''}`}
            aria-label={`Health: ${run.resolve} of ${run.maxResolve}${run.maxArmor ? ` · Armor ${run.armor} of ${run.maxArmor}` : ''}`}
          >
            <Icon name="heartPill" />
            <span className="hpval">{run.resolve}{run.armor > 0 && <b className="armval hudpill-arm" aria-description="Armor. Absorbs damage before your Health."><Icon name="armor" /><span className="hp-armplus">+</span>{run.armor}</b>}</span>
            {hit && <span className="resfx" key={hit.key}>−{hit.amt}</span>}
          </div>
        </div>
        {/* Hero power — its OWN box to the right of the hero frame, sized up so an ACTIVE power reads as an
            obvious press-me button. The whole box glows (`.ready`) when the power is usable this turn, so it's a
            standing reminder to press it; it firms up (`.armed`) while aiming. A PASSIVE hero's box shows the art
            (dimmed, no glow, not clickable). The button keeps the `.heropowerbtn` class so Recruit's aim line
            still anchors to it. Clicking the frame does nothing — this button is the ONLY trigger. */}
        <div
          className={`heropanel${isPassive ? ' passive' : heroArmed ? ' armed' : canHero ? ' ready' : ''}${passiveReady ? ' ready' : ''}${gratitude === 'armed' ? ' gratitude-waiting' : ''}`}
          data-refs={powerRefs} data-refs-mine=""
          data-hat={hat ? (hat.active ? 'active' : hat.capped ? 'capped' : 'counting') : undefined}
        >
          <div className="hpwrap">
            <button
              ref={powerBtnRef}
              type="button"
              className={`heropowerbtn${isPassive ? ' passive' : heroArmed ? ' armed' : canHero ? ' ready' : ''}${passiveReady ? ' ready' : ''}${committed ? ' committed' : ''}`}
              data-spec="heropower" // the spectator cursor / hover anchor (versus/cursorSpace.ts)
              disabled={isPassive || (!canHero && !heroArmed)}
              // The forge rune this slot wears (R-RUNESLOT-01): it has no rack badge, so the rune FX anchors
              // (`runeNodeEl`, `badgeCenterOf`, the End-of-Turn tendril's `data-eot-effect`) find it here.
              data-hero-rune={grantRuneDef?.id}
              data-eot-effect={grantRuneDef?.reward.kind === 'recurringEndOfTurn' ? grantRuneDef.reward.effect : undefined}
              aria-label={`${grantQuestDef?.name ?? grantRuneDef?.name ?? power.name}: ${renameTerms(powerRule).replace(/\*\*/g, '')}`}
              // Hunch only: reveal the spell this would grant. Cheap — the state is a boolean and the preview
              // is only built while hovering (and only for that hero).
              onPointerEnter={previewCardId ? (e) => showHunchTip(e.currentTarget) : undefined}
              onPointerLeave={previewCardId ? () => setHunchTip(null) : undefined}
              onPointerDown={(e) => {
                // B1: arm on PRESS, not click — so a press-drag-release onto a minion is one continuous
                // gesture (like dragging a card). A quick tap without dragging just arms it, preserving the
                // press-then-click-target flow (the aim line then follows the cursor; see Recruit).
                e.stopPropagation();
                if (isPassive || !canHero || heroArmed || run.phase !== 'recruit') return; // no power is pressed in a fight (R-GLASS-TACTILE-01)
                sfx.pulse(); // the hero-power "pulse" cue, on pressing the button (fire or arm)
                sfx.heroPower(hero.id); // + this hero's own power SFX (heroes/<id>.power.mp3), layered; silent if absent
                // The authored 'hero-power-spark' FX (FX workbench) from the button's centre on press (owner
                // ask 2026-08-14). Fires when the power is actually used/armed, not on an inert press.
                {
                  const r = e.currentTarget.getBoundingClientRect();
                  const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
                  playDef('hero-power-spark', { source: { x: cx, y: cy }, target: { x: cx, y: cy } });
                }
                // CASSEN: the power is a CHOICE, so pressing it opens a picker rather than firing. It fires
                // when an option is chosen (below). Untargeted, but not immediate.
                // …and it is INERT while one is already running (owner ask 2026-08-16) — the reducer refuses
                // it too, so this just stops the panel opening on a click that could not do anything.
                if (power.kind === 'commission') { if (!commissionLocked) { setPickerSlot(0); setPickingCommission(true); } }
                else if (power.kind === 'firstOrLast') { setPickerSlot(0); setPickingFlash(true); }
                else if (power.untargeted) fireHeroPower(power.kind, e.currentTarget, () => dispatch({ type: 'heroPower' }));
                else armHero();
              }}
            >
              {/* CIRCLE treatment (owner ask 2026-08-14): the bronze frame png underneath is gone — the button
                  is JUST the hero-power art, clipped to a perfect circle. The ready/armed cue + refresh bloom
                  are now pure-CSS circular glows behind/over the art (no frame pngs), so nothing but the power
                  image shows. The 💠 tuner still moves/scales the art inside the circle via --hpb-art-*. */}
              <span className="hpb-glow" aria-hidden="true" />
              {gratitude === 'armed' && <span className="hpb-gratitude" aria-hidden="true" />}
              {/* Art sits in a CIRCULAR clipping wrapper so the 💠 tuner's art offset/scale dials move the art
                  INSIDE the circle without moving the clip. */}
              {powerArt && !isPassive && (
                <GlassPower
                  key={hero.id}
                  button={powerBtnRef} art={powerArt} enabled={(canHero || heroArmed) && run.phase === 'recruit'} armed={heroArmed && heroArmedSlot === 0} ready={canHero && !heroArmed}
                  dull={canHero || heroArmed || committed || gratitude === 'armed' ? 0 : powerDull(liveCost)} split={!!pickedAncient} cue
                >
                  {run.ancientsEnabled && <AncientSplit run={run} />}
                </GlassPower>
              )}
              {powerArt
                ? <span className="hpb-artwrap" aria-hidden="true"><img decoding="sync" className="hpb-art" src={powerArt} alt="" draggable={false} /></span>
                : <Icon name="sc" />}
              {/* ANCIENTS (proof of concept): the awakened split — hero art left, the Ancient's face right. Inert
                  (renders nothing) unless the run has Ancients on. */}
              {run.ancientsEnabled && !(powerArt && !isPassive) && <AncientSplit run={run} />}
              {/* The REFRESH bloom — a one-shot circular flash as the power re-arms (never a loop). */}
              {refreshFlash && <span className="hpb-flash" aria-hidden="true" />}
            </button>
            {/* The GOLD COST coin on the medallion's top-left rim, its seat from before the header column (owner 2026-12-03:
                "make it so the cost chip is back on the hero power itself"). */}
            {liveCost && !isPassive ? <span className="hpcost"><span className="costn">{liveCost}</span></span> : null}
            {run.ancientsEnabled && <AncientGate run={run} />}
            {/* Keyed on its text so every change replays the compositor-only bump (the Avenge-tally feel).
                While the Gambler's 3D die is in the air the slot waits; the held face takes it at the settle. */}
            {diceHeldShown
              ? <span key="die-held" className="hpb-tally hpb-dice">{diceHeld}</span>
              : dieRoll != null ? null
                : clearanceUses != null
                  ? <span key={`cu${clearanceUses}`} className="hpb-tally clearance-uses" data-testid="clearance-uses">{clearanceUses}</span>
                  // Every other counter lives in the header stack above the medallion (R-HUD-POWER-COUNTERS-01).
                  : null}
            {dieRoll && (
              <DiceRoll
                result={dieRoll.result}
                anchor={dieRoll.anchor}
                variant="power"
                seed={dieRoll.seed}
                onComplete={() => setDieRoll((d) => (d ? { ...d, settled: true } : d))}
                onRetire={() => setDieRoll(null)}
              />
            )}
            {/* CENTRE READOUT — a live magnitude printed ON the power art, distinct from the small pill above
                it (which carries the countdown). Odelle's Exhibition is the first: the grant she is giving
                RIGHT NOW. Suppressed while the Gambler's die owns the centre, so two heroes can never both
                claim the slot (only reachable at all through a Void holding both). */}
            {/* THE FACE (owner 2026-12-03, R-HUD-POWER-COUNTERS-01: "the 0/6 counter should sit as text over his hero
                power"): an x/y PROGRESS count prints ON the art, centred, in the stat numerals' look over a soft scrim. A
                live magnitude (Odelle's grant) keeps the big line and the x/y drops to a second line; the picked
                Ancient's x/y (a Pummel) is a smaller line in its colour. Never a hit target: the button under it still
                takes the hover and the click. Each value is keyed, so a tick replays a one-shot pop on that number. */}
            {(powerCenter || faceXY || ancientFaceXY.length > 0) && dieRoll == null && diceHeld == null && (
              <span className={`hpb-face${powerCenter ? ' has-main' : ''}`}>
                {powerCenter && <span key={`m${powerCenter}`} className="hpb-face-main">{powerCenter}</span>}
                {faceXY && <FaceValue key={`x${faceXY}`} text={faceXY} sub={!!powerCenter} payout={!!payout} name={power.name} />}
                {ancientFaceXY.map((c) => (
                  <span key={`a${c.now}/${c.of}`} className={`hpb-face-anc${c.id === 'heroQuest' ? ' quest' : ''}`} data-len={c.of > 9 ? 'mid' : undefined} style={pickedAncient ? ancientVars(pickedAncient) as CSSProperties : undefined} role="img" aria-label={`${power.name}: ${c.id === 'heroQuest' ? `Quest ${c.now} of ${c.of}` : `Pummel ${c.now} of ${c.of} damage`}`}>{c.now}/{c.of}</span>
                ))}
              </span>
            )}
            {/* CASSEN'S COMMISSION PICKER — reuses the Discover overlay's shell so it reads as the same kind of
          decision, but its options are plain text tiles rather than cards (a commission is not a card). Only
          the OFFERED commissions appear, so the one started last is absent (never the same one twice in a row). */}
      {pickingCommission && createPortal(
        <div className="discover-ov commission-ov" role="dialog" aria-label="Choose a commission">
          <div className="disc-panel">
            <div className="disc-banner"><span className="disp">Choose a Commission</span></div>
            <div className="commission-opts">
              {commissionOffer(run).map((kind) => (
                <button
                  key={kind}
                  type="button"
                  className="questcard has-art"
                  style={{ '--c': 'var(--t-neutral)' } as CSSProperties}
                  onClick={() => { setPickingCommission(false); dispatch({ type: 'heroPower', commission: kind, slot: pickerSlot }); }}
                >
                  {heroPowerArt(`cassen-${kind}`) && <img decoding="sync" className="questcard-art" src={heroPowerArt(`cassen-${kind}`)} alt="" aria-hidden />}
                  <span className="questcard-emblem" aria-hidden><Icon name="target" /></span>
                  <div className="questcard-head">
                    <div className="questcard-tier">Commission · {commissionDelayOf(run, kind)} {commissionDelayOf(run, kind) === 1 ? 'turn' : 'turns'}</div>
                    <div className="questcard-name">{COMMISSION_NAME[kind]}</div>
                  </div>
                  <div className="questcard-body">
                    <div className="questcard-sect reward">
                      <div className="questcard-lbl"><Icon name="gift" /> Reward</div>
                      <div className="questcard-txt">{commissionRewardOf(run, kind)}</div>
                    </div>
                  </div>
                  <span className="questcard-gem" aria-hidden />
                </button>
              ))}
            </div>
          </div>
        </div>, stageHost())}
      {/* FLASH'S CHOOSE ONE — the SAME markup as Cassen's picker above, so the quest-style treatment in
          styles.css dresses both from one place rather than drifting into two lookalike panels. */}
      {pickingFlash && createPortal(
        <div className="discover-ov commission-ov" role="dialog" aria-label="First or Last">
          <div className="disc-panel">
            <div className="disc-banner"><span className="disp">First or Last</span></div>
            <div className="commission-opts">
              {(['first', 'last'] as const).map((end) => (
                <button
                  key={end}
                  type="button"
                  className="questcard has-art"
                  style={{ '--c': 'var(--t-neutral)' } as CSSProperties}
                  onClick={() => { setPickingFlash(false); dispatch({ type: 'heroPower', flashPick: end, slot: pickerSlot }); }}
                >
                  {heroPowerArt(`flash-${end}`) && <img decoding="sync" className="questcard-art" src={heroPowerArt(`flash-${end}`)} alt="" aria-hidden />}
                  <span className="questcard-emblem" aria-hidden><Icon name="target" /></span>
                  <div className="questcard-head">
                    <div className="questcard-tier">Claim · next combat</div>
                    <div className="questcard-name">{end === 'first' ? 'First Place' : 'Last Place'}</div>
                  </div>
                  <div className="questcard-body">
                    <div className="questcard-sect reward">
                      <div className="questcard-lbl"><Icon name="gift" /> Reward</div>
                      <div className="questcard-txt">
                        {end === 'first' ? 'A copy of the FIRST minion you kill' : 'A copy of the LAST minion you kill'}
                      </div>
                    </div>
                  </div>
                  <span className="questcard-gem" aria-hidden />
                </button>
              ))}
            </div>
          </div>
        </div>, stageHost())}
      {/* Hunch: hovering the power shows the SPELL it would hand you (owner ask 2026-08-14) — you can't
                judge the price without knowing what you're buying. Rendered from the same live view the shop
                uses, so its printed value is the real one. */}
            {hunchPreview && hunchTip && createPortal(
              <div className="cardref offbook" ref={hunchPopRef} style={{ left: hunchTip.left, top: hunchTip.top }}>
                <div className="cardref-shadow"><div className="cardref-inner" style={{ transformOrigin: `${hunchTip.origin} center` }}>
                  <Card card={hunchPreview} forceFull plated />
                </div></div>
              </div>,
              stageHost(),
            )}
          </div>
          {/* The power NAME now lives in the pill for passives too (mirrors the active-power pill, e.g. Soren's
              Reclaim); the "Passive"/status detail moves to the hover tip below. */}
          {/* THE HEADER STACK (owner 2026-12-03, R-HUD-POWER-COUNTERS-01): one column above the medallion, never over its
              art: a row of COUNTERS. The power's own come first (its turn pips, its x/N or uses); then the picked
              Ancient's, each in that Ancient's colour (its Avenge tally, Pummel x/y, per-fight uses), so the two sources
              never share a slot or a value. NO NAME PILL (owner 2026-12-03: "Mouse over doesn't even need to show name
              cause it shows tooltip anyways"): the hover tip's title band carries the name (a granted quest's or rune's
              when one owns the slot). The hover tip opens from the top of this stack. */}
          <div className="hphead">
            {(powerCountdown || rosslerTally || headerTally || ancientHeaderCounters.length > 0) && (
              <div className="hpsub">
                {powerCountdown && <TurnPips key="tp" countdown={powerCountdown} name={grantRuneDef?.name ?? power.name} className="cplate hpc hpsub-pips" />}
                {rosslerTally && <span key="rt" data-testid="rossler-avenge"><AvengeTally have={rosslerTally.have} need={rosslerTally.need} name={power.name} className="hpc" /></span>}
                {headerTally && <span key="pt" className={`cplate hpc hpc-text hpb-tally hpb-pill${payout ? ' payout' : ''}${rsBadges?.spent ? ' spent' : ''}`} data-testid={rsBadges ? 'rossler-fires' : undefined}>{headerTally}</span>}
                {ancientHeaderCounters.map((c) => (
                  <AncientCounterView key={c.id} c={c} ancient={pickedAncient} name={power.name} />
                ))}
              </div>
            )}
            <div className="herotip" role="tooltip">
              <div className="herotip-head">
                <b>{grantQuestDef?.name ?? grantRuneDef?.name ?? (rosslerFace ? ROSSLER_FACE_NAME[rosslerFace] : power.name)}</b>
                {/* ANCIENTS: "Masterwork (Death)", the tag in the Ancient's colour, so the power reads as modified. */}
                {powerParts
                  ? <span className="hptip-kind">{powerKindLabel(power)}</span>
                  : pickedAncient && <span className="herotip-anc" style={{ color: ancientTextColor(pickedAncient) }}>{ANCIENTS[pickedAncient].name}</span>}
              </div>
              {/* `**word**` = a keyword reference → renders BOLD (mdBold), never raw asterisks. */}
              {adventure ? <><span className="herotip-rule">{adventure.name}</span><StoryLog log={adventure} /></>
                : <span className="herotip-rule" dangerouslySetInnerHTML={{ __html: mdBold(tipRuleShown) }} />}
              {slotRuneTip?.liveLine && <NextSpellLine note={{ text: slotRuneTip.liveLine, ...(slotRuneTip.liveCardId ? { cardId: slotRuneTip.liveCardId } : {}) }} />}
              {powerReward && (
                <span className="herotip-reward">
                  <b>Reward</b>
                  <span dangerouslySetInnerHTML={{ __html: mdBold(powerReward) }} />
                </span>
              )}
              {/* QUILLEN: the archived TYPES, each in its own tribe colour, with unused slots as "Empty". A
                  plain rule string cannot carry per-word colour, so the live state is rendered here instead of
                  being folded into the text (owner ask 2026-08-17). */}
              {power.kind === 'archive' && (
                <span className="herotip-types">
                  {Array.from({ length: ancientArchiveNeed(run) }, (_, i) => {
                    const t = run.archivedTribes?.[i];
                    return (
                      <span
                        key={i}
                        className={`herotip-type${t ? '' : ' empty'}`}
                        style={t ? ({ '--tc': `var(--t-${t})` } as CSSProperties) : undefined}
                      >
                        {t ? t.charAt(0).toUpperCase() + t.slice(1) : 'Empty'}
                      </span>
                    );
                  })}
                </span>
              )}
              {/* Live status (current magnitude + countdown) on hover — the progress text was removed from the
                  always-visible hero box, so it reads here instead. */}
              {/* The status chip only when it tells you something (owner 2026-09-25: "remove the "ready" pill"). */}
              {/* THE FOOTER (R-TEXT-POWER-TIP-FOOT-01): the kind on the left, the live state on the right, baked into the
                  panel's bottom edge. Replaces the floating status pill and the title's "passive" tag. */}
              {/* THE ANCIENT'S SECTION: its name and limit in its colour, then what it adds (or, for a pairing that rewrites
                  the power, what it changed). Static paint. */}
              {powerParts && pickedAncient && (
                <span className="hptip-anc-sec" style={ancientVars(pickedAncient) as CSSProperties}>
                  <span className="hptip-anc-lab">
                    <span>{ANCIENTS[pickedAncient].name}</span>
                    {powerParts.limit && <span>{powerParts.limit}</span>}
                  </span>
                  <span className="herotip-rule" dangerouslySetInnerHTML={{ __html: mdBold(renameTerms(powerParts.ancient)) }} />
                </span>
              )}
              <PowerTipFoot
                kind={powerParts ? '' : grantQuestDef ? 'Quest' : grantRuneDef ? 'Rune' : powerKindLabel(power)}
                countdown={powerCountdown}
                lock={diceLock > 0}
                state={powerFootState}
                name={grantRuneDef?.name ?? power.name}
                ancient={powerParts && pickedAncient ? { color: ancientTextColor(pickedAncient), texts: powerParts.live.map(renameTerms) } :
                  pickedAncient && ancientCounterList.length > 0 ? { color: ancientTextColor(pickedAncient), texts: ancientCounterList.map((c) => (c.kind === 'tally' ? `Avenge ${c.have}/${c.need}` : c.kind === 'xy' ? `Pummel ${c.now}/${c.of}` : `${c.left} left`)) } : null}
              />
              {/* The Ancient meter, until the pick (owner 2026-12-22, R-ANCIENT-PLATE-02). */}
              <AncientTipBar run={run} />
            </div>
          </div>
          {/* ANCIENTS (proof of concept): the chosen Ancient's pill, under the power's name. */}
          {/* HENCHMAN recruit chip — placeholder presentation (see the `henchman` derivation above). */}
          {henchman && henchmanDef && (
            <button
              className="hmn-btn gtip"
              disabled={run.embers < henchman.cost || eotAnimating || clockLocked}
              onClick={() => dispatch({ type: 'buyHenchman' })}
              aria-description={`Recruit ${henchmanDef.name}, your hero's henchman. Costs ${henchman.cost} Gold. It gets cheaper every round: win −3, loss −2.`}
              data-tip={`Recruit ${henchmanDef.name}, your hero's henchman. Costs ${henchman.cost} Gold. It gets cheaper every round: win −3, loss −2.`}
            >
              {henchmanDef.name} · {henchman.cost === 0 ? 'FREE' : `${henchman.cost}g`}
            </button>
          )}
        </div>
        {/* VOID'S SECOND POWER (owner spec 2026-08-22): the slot-1 wielded power, seated to the right of the
            hero under the main power button. Position/scale are the owner's to place — the 👥 Second Power
            tuner drives `--hp2-x/--hp2-y/--hp2-scale` (secondPowerConfig.ts), with the CSS fallbacks as the
            shipped seat. A simplified button on purpose: the escalating-cost powers (Jensen/Tiff/Hunch/
            Harlan) key their coins off slot-0 state and are rare picks; the tooltip still shows the live rule
            via heroPowerText(run, 1, heroPowerLive). */}
        {secondPower && (() => {
          const p2 = secondPower;
          const passive2 = !!p2.passive;
          const uses2 = run.heroPowerUses2 ?? 0;
          const spent2 = p2.oncePerGame ? !!run.heroPowerSpent2 : p2.maxUses ? uses2 >= p2.maxUses : false;
          const diceLock2 = p2.kind === 'dice' ? ancientDiceLockTurns(run, combatFriendlyDeaths ?? 0) : heroPowerLockTurns(run, p2.kind);
          // The SAME readouts the main power computes — from slot-1 state — so the second power's coin, tracker
          // and centre magnitude are 1:1 with a regular hero power (owner ask 2026-08-24).
          const liveCost2 = heroPowerCostOf(p2, run, uses2);
          const tally2 = heroPowerTallyOf(p2, run, { spent: !!run.heroPowerSpent2, uses: uses2, combatEnemyDeaths, diceLock: diceLock2 });
          const countdown2 = heroPowerCountdownOf(p2, run, { spent: !!run.heroPowerSpent2, diceLock: diceLock2 });
          const center2 = heroPowerCenterOf(p2, run, combatEnemyDeaths);
          const ready2 = !passive2 && !spent2 && !clockLocked && ((run.heroReady2 ?? true) || (p2.kind === 'pocketMagic' && pocketCharges(run) > 0)) && run.wave >= (p2.unlockWave ?? 1)
            && (!liveCost2 || run.embers >= liveCost2) && diceLock2 === 0
            && !(p2.kind === 'commission' && commissionLocked);
          const armed2 = heroArmed && heroArmedSlot === 1;
          // A PASSIVE second power (Void) wears the same armed call as the main one (`passivePowerReady`, slot 1).
          const passiveReady2 = passive2 && passivePowerReady(run, 1) && !eotAnimating;
          const payout2 = activePowerPayout(run, 1, ready2);
          const art2 = run.voidPowerIds?.[1] ? heroPowerArt(run.voidPowerIds[1]) : undefined;
          return (
            <div data-refs={`hero:${run.voidPowerIds?.[1] ?? ''}`} data-refs-mine="" className={`heropanel heropanel2${passive2 ? ' passive' : armed2 ? ' armed' : ready2 ? ' ready' : ''}${passiveReady2 ? ' ready' : ''}`}>
              {/* The SAME `.hpwrap` wrapper the main power uses — its absolutely-positioned pill / centre /
                  cost only pick up their styling under `.hpwrap`, so without it the second power's tracker
                  rendered as bare static text (owner bug 2026-08-25). Keeps the two powers 1:1. */}
              <div className="hpwrap" data-ping={PING_HEROPOWER2}>
              <button
                ref={powerBtn2Ref}
                className={`heropowerbtn${passive2 ? ' passive' : armed2 ? ' armed' : ready2 ? ' ready' : ''}${passiveReady2 ? ' ready' : ''}`}
                data-spec="heropower2" // the spectator cursor / hover anchor
                disabled={passive2 || (!ready2 && !armed2)}
                aria-label={`${p2.name}: ${renameTerms(heroPowerText(run, 1, heroPowerLive)).replace(/\*\*/g, '')}`}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  if (passive2 || !ready2 || armed2 || run.phase !== 'recruit') return;
                  sfx.pulse();
                  const c = middleOf(e.currentTarget);
                  playDef('hero-power-spark', { source: c, target: c });
                  // The choice-powers open their pickers exactly as the main button does — a slot-1 Commission
                  // fired bare would reach the reducer with no `commission` chosen and no-op.
                  if (p2.kind === 'commission') { if (!commissionLocked) { setPickerSlot(1); setPickingCommission(true); } }
                  else if (p2.kind === 'firstOrLast') { setPickerSlot(1); setPickingFlash(true); }
                  else if (p2.untargeted) fireHeroPower(p2.kind, e.currentTarget, () => dispatch({ type: 'heroPower', slot: 1 }));
                  else armHero(1); // targeted: arm slot 1 — Recruit fires { slot: heroArmedSlot } on the pick
                }}
              >
                <span className="hpb-glow" aria-hidden="true" />
                {art2 && !passive2 && (
                  <GlassPower
                    key={art2}
                    button={powerBtn2Ref} art={art2} enabled={(ready2 || armed2) && run.phase === 'recruit'} armed={armed2} ready={ready2 && !armed2}
                    dull={ready2 || armed2 || (p2.kind === 'commission' && commissionLocked) ? 0 : powerDull(liveCost2)} split={false}
                  />
                )}
                {art2
                  ? <span className="hpb-artwrap" aria-hidden="true"><img decoding="sync" className="hpb-art" src={art2} alt="" draggable={false} /></span>
                  : <span className="hpb-glyph" aria-hidden="true">✦</span>}
              </button>
              {/* Cost coin, tracker pill and centre magnitude — the same three the main power shows, from
                  slot-1 state. `liveCost2` (not `p2.cost`) so an escalating/shrinking cost reads its live price. */}
              {liveCost2 ? <span className="hpcost"><span className="costn">{liveCost2}</span></span> : null}
              {countdown2
                ? <TurnPips key={`tp${countdown2.period}:${countdown2.turnsLeft}`} countdown={countdown2} name={p2.name} className={`hpb-tally hpb-pill hpb-pips${payout2 ? ' payout' : ''}`} />
                // An x/y progress count prints on the art, as on the main power (R-HUD-POWER-COUNTERS-01).
                : tally2 && !/ left$/.test(tally2)
                  ? <span className="hpb-face"><FaceValue key={`x${tally2}`} text={tally2} payout={!!payout2} name={p2.name} /></span>
                : tally2 ? <span key={tally2} className={`hpb-tally hpb-pill${payout2 ? ' payout' : ''}`}>{tally2}</span> : null}
              {center2 && <span key={center2} className="hpb-tally hpb-center">{center2}</span>}
              </div>
              <div className="hplabel">{p2.name}</div>
              <div className="herotip" role="tooltip">
                <div className="herotip-head"><b>{p2.name}</b></div>
                <span className="herotip-rule" dangerouslySetInnerHTML={{ __html: mdBold(heroPowerText(run, 1, heroPowerLive)) }} />
                <PowerTipFoot
                  kind={powerKindLabel(p2)}
                  countdown={countdown2}
                  lock={diceLock2 > 0}
                  state={countdown2 ? null : tally2 ?? (!passive2 && spent2 ? 'Spent' : !passive2 && !(run.heroReady2 ?? true) ? 'Used' : !passive2 && liveCost2 ? `${liveCost2} Gold` : null)}
                  name={p2.name}
                />
              </div>
            </div>
          );
        })()}
        {/* ── EQUIPMENT (owner handoff 2026-08-28) ────────────────────────────────────────────────────────
            A minion-granted, hero-power-shaped ability in the SECOND slot. It renders BESIDE a native second
            power rather than replacing it: the handoff's rule is that both stay reachable and their usage is
            independent, and this engine already tracks slot-1 usage separately, so covering one with the other
            would be hiding state that is still live.

            Deliberately built off `run.equipment` rather than any slot-local state — the handoff asks that
            "game-state and effect code must not assume Equipment permanently lives inside a particular visual
            component", and moving this to a dedicated button later should be a change to THIS block alone. */}
        {!hasEquip && equipLeaving && equipSnap && (
          /* THE LEAVING COPY — the last Equipment, on its way out. Inert by construction: no rail, no
             tooltip, a disabled button. See the `equipLeaving` block above for why it exists at all.
             `aria-hidden` because a screen reader should not be told about something already gone. */
          <div className="heropanel equipslot leaving" aria-hidden="true">
            <div className="hpwrap">
              {equipLook === 'classic' && (
                <img decoding="sync" className="equipframe" src={publicArt(`frames/equipment-frame.webp`)}
                     alt="" aria-hidden="true" draggable={false} />
              )}
              <button type="button" className="heropowerbtn" disabled tabIndex={-1}>
                <span className="hpb-glow" aria-hidden="true" />
                {equipSnap.art
                  ? <span className="hpb-artwrap" aria-hidden="true"><img decoding="sync" className="hpb-art" src={equipSnap.art} alt="" draggable={false} /></span>
                  : <span className="hpb-glyph" aria-hidden="true">⚒</span>}
              </button>
              <span className={`hpcost${equipSnap.discounted ? ' discounted' : ''}`}><span className="costn">{equipSnap.cost}</span></span>
            </div>
            <EquipNamePlate name={equipSnap.name} look={equipLook} />
          </div>
        )}
        {hasEquip && selectedEquip && selectedEquipDef && (
          <div ref={equipSlotRef} data-refs={`equip:${selectedEquipDef.id}${equipNext?.cardId ? ` card:${equipNext.cardId}` : ''}`} data-refs-mine="" className={`heropanel equipslot entering${equipArmed ? ' armed' : equipReady ? ' ready' : ''}${equipUses === 0 ? ' spent' : ''}`}>
            <div className="hpwrap" data-ping={PING_EQUIP}>
              {/* THE FRAME (owner art 2026-08-28: "add the equipment frame around the equipment"). A sibling
                  of the button rather than a background ON it: the button is a square box whose art is
                  clipped to a circle, and a frame painted as its background would be clipped with it. As a
                  sibling it can also be sent BEHIND the icon or left in front of it, which is a dial.
                  `aria-hidden` + no pointer events — it is chrome, and must never eat the click that arms.
                  CLASSIC ONLY since the housing rebuild (owner ask 2026-10-03): the CSS looks draw their socket from
                  the theme tokens in equipSlot.css (`.hpwrap::before` / `::after`), so they skip the bitmap. */}
              {equipLook === 'classic' && (
                <img decoding="sync" className="equipframe" src={publicArt(`frames/equipment-frame.webp`)}
                     alt="" aria-hidden="true" draggable={false} />
              )}
              {/* AMPLIFIED (owner-approved "Charged" look, 2026-11-01): a breathing blue halo, a thin second ring breathing
                  out of phase, a glint travelling the rim and soft motes rising off the sides. Opacity / transform only
                  (equipSlot.css), never over the art; mounted only while it shows (`ampShow`). */}
              {ampShow && (
                <span className="eq-amp-set" data-testid="eq-amp" aria-hidden="true">
                  <span className="eq-amp" />
                  <span className="eq-amp-ring" />
                  <span className="eq-amp-sheen" />
                  <span className="eq-amp-motes">
                    {AMP_MOTES.map((m, i) => (
                      <i key={i} style={{ '--mx': m.x, '--my': m.y, '--mdx': m.dx, '--md': m.d } as CSSProperties} />
                    ))}
                  </span>
                </span>
              )}
              <button
                type="button"
                className={`heropowerbtn${equipArmed ? ' armed' : equipReady ? ' ready' : ''}`}
                data-spec="equipment" // the spectator cursor / hover anchor
                disabled={!equipReady && !equipArmed}
                aria-label={`${selectedEquipDef.name}: ${renameTerms(equipRule).replace(/\*\*/g, '')}${equipNext ? ` ${equipNext.text}` : ''}`}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  if (!equipReady || equipArmed || shopHeld) return;
                  sfx.pulse();
                  equipPressAt.current = performance.now();
                  // An Amplified one that fires on the press plays its own two rings instead (`useAmplifiedReleaseFx`).
                  if (equipAmplified === 0 || selectedEquipDef.targetMode !== 'none') {
                    const c = middleOf(e.currentTarget);
                    playDef('equipment-spark', { source: c, target: c, cursor: c });
                  }
                  // Untargeted Equipment fires immediately; a targeting one ARMS and waits for a pick — and
                  // because activation is atomic, nothing has been spent until that pick happens.
                  if (selectedEquipDef.targetMode === 'none') dispatch({ type: 'activateEquipment' });
                  else armEquipment();
                }}
              >
                <span className="hpb-glow" aria-hidden="true" />
                {/* The authored icon when one exists; the glyph is the fallback, exactly as before any art. */}
                {equipArt
                  ? (
                    <span className="hpb-artwrap" aria-hidden="true">
                      <img decoding="sync" className="hpb-art" src={equipArt} alt="" draggable={false} />
                      {/* The band lives INSIDE the art wrapper on purpose (owner: "it should play on the card
                          art itself and not the equipment slot png"). That wrapper is already the circular
                          clip, so the sweep is bounded by the art and cannot cross the frame. Remounted by
                          `key` to replay the animation. */}
                      {sheen.seq > 0 && <span key={sheen.seq} className={`equipsheen${sheen.rev ? ' rev' : ''}`} />}
                    </span>
                  )
                  : <span className="hpb-glyph" aria-hidden="true">⚒</span>}
              </button>
              <span className={`hpcost${equipDiscounted ? ' discounted' : ''}`} data-testid="equip-cost"><span className="costn">{equipCost}</span></span>
              {/* THIS Equipment's charges — its own + the shared bonus pool. GREEN (`boosted`) while the pool is
                  above zero: the number is modified above the Equipment's own baseline of 1, and spending the
                  pool through ANY Equipment drops every one of them back to plain. */}
              {/* AMPLIFIED wins the colour: BLUE says "the next press triggers twice", which matters more than the
                  pool's green. `data-fx="equipment-amplified"` marks the tally for tooling; the owner's authored
                  cue is the Amplified look on the slot itself (the `.eq-amp-set` halo, ring, glint and motes since 2026-11-01), which
                  adds the "and it has a charge to spend" half the colour alone does not carry. */}
              <span
                className={`hpb-tally${equipAmplified > 0 ? ' amplified' : equipPool > 0 ? ' boosted' : ''}`}
                data-fx={equipAmplified > 0 ? 'equipment-amplified' : undefined}
              >{equipUses}</span>
            </div>
            <EquipNamePlate name={selectedEquipDef.name} look={equipLook} />
            {/* A clock-window sell bonus in flight (Thymepiece): "Sell +1 Gold · 6s", counting on the turn clock. Its own
                leaf so the per-second subscription never reaches this component (see SellWindowReadout). */}
            {run.sellBonusWindow && <SellWindowReadout window={run.sellBonusWindow} goldClockSeconds={goldClockOf(run, practiceTimer)?.seconds ?? null} />}
            <EquipTip
              name={selectedEquipDef.name} gilded={selectedEquip.version === 'gilded'} rule={equipRule} next={equipNext}
              uses={equipUses} shared={equipPool} amplified={equipAmplified > 0} tooDear={equipCost > 0 && run.embers < equipCost}
            />
            {/* THE SELECTOR — a rail that slides out to the RIGHT on hover (owner ask 2026-08-28: "when i
                mouse over the equipment, can it show the available equipment options slide out to the right?
                then i can click on an option to select it"). It replaced a permanent row of text buttons
                under the slot, which spent space every turn on a choice that is made rarely.

                Only when there is a choice to make — with one Equipment a picker is a control that can only
                do nothing. Swapping is free by contract: no Gold, no use, no exhaustion change.

                NOT rendered while ARMED. An armed Equipment means the player is aiming at the board, and a
                rail hanging off the slot would sit under the cursor on the way out and eat the pick.

                Reveal is CSS (`:hover`/`:focus-within` on the slot) rather than React state — no re-render on
                a mouse crossing a button, and the transition is transform + opacity only. The rail is a child
                of the slot so the pointer never leaves the hover target crossing into it. */}
            {/* A PHONE has no hover to open the rail with, and a tap uses the Equipment, so the count is a button under it: each
                tap shows the next one, with its description (owner 2026-12-17, R-PHONE-EQUIP-SWAP-01). */}
            {phone && equipOptions.length > 1 && !equipArmed && (
              <button type="button" className="eqnext" aria-label={`Next Equipment. Showing ${equipAt + 1} of ${equipOptions.length}`}
                onClick={(e) => {
                  e.stopPropagation();
                  sfx.equipmentSelect(getEquipSlotConfig().selectVolume);
                  dispatch({ type: 'selectEquipment', equipmentId: equipOptions[(equipAt + 1) % equipOptions.length].equipmentId });
                }}>
                <Icon name="refresh" />{equipAt + 1}/{equipOptions.length}
              </button>
            )}
            {equipOptions.length > 1 && !equipArmed && (
              <div className="equiprail">
                {/* The outer box carries the hoverable GAP as padding; this inner one is the visible panel.
                    Splitting them is what stops the rail closing while the pointer crosses to it. */}
                <div className="equiprail-in" role="group" aria-label="Choose Equipment">
                {equipOptions.map((g) => {
                  const def = EQUIPMENT_INDEX[g.equipmentId];
                  const art = equipmentArtFor(g.equipmentId);
                  const on = g.equipmentId === selectedEquip.equipmentId;
                  return (
                    <button
                      key={g.equipmentId}
                      type="button"
                      data-refs={`equip:${g.equipmentId}`} data-refs-mine=""
                      className={`equiprailbtn${on ? ' on' : ''}`}
                      aria-pressed={on}
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        if (on) return;
                        sfx.equipmentSelect(getEquipSlotConfig().selectVolume);
                        dispatch({ type: 'selectEquipment', equipmentId: g.equipmentId });
                      }}
                    >
                      <span className="equiprail-icon" aria-hidden="true">
                        {art ? <img decoding="sync" src={art} alt="" draggable={false} /> : <span className="equiprail-glyph">⚒</span>}
                      </span>
                      <span className="equiprail-name">{def?.name ?? g.equipmentId}</span>
                      {def ? <span className="equiprail-cost">{equipmentCostOf(run, def)}</span> : null}
                    </button>
                  );
                })}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
