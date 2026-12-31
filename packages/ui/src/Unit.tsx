import { memo, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { damageMeterOf } from '@game/core';
import { CARD_INDEX } from '@game/content';
import { grantedTriggersOfSnapshot } from './grantedTriggers';
import { chooseBothActive, hasTier7Access, unusedEquipmentCount, runeStacksOf, spellAttackBonusLive, spellHealthBonusLive, spellEscalationLive, squirlScoutBuffLive, conductorBuffLive, orchestralImprovesLive, spiritsPlayedThisTurn, tribesPlayedThisTurn, runTallyFor } from '@game/sim';
import { countedGoldSpent, countedGoldSpentThisTurn } from '@game/sim';
import { Card, type CardView } from './Card';
import { stepProgress } from './cardText';
import { LINKED_TAG, liveCardText } from './instView';
import { useGame } from './store';
import { keepIfSame, runSansPreviews } from './combatRun';
import { perfMonitor } from './perfMonitor';
import { isSpeedTimedAnim, liveCombatSpeed } from './floatConfig';
import { withDeathTally, type UnitFrame } from './useCombatReplay';
import { questEvolveSource } from './questFx/questFxConfig';
import { awaitEvolveSwap, evolveAddedKeywords } from './questFx/evolveHold';
import { INDY_MINION_ID, ancientIndyEvery } from '@game/sim'; // Pete × Genesis

/* Floats (damage numbers, keyword glyphs) used to render HERE, as siblings of the `<Card>`. They now live in
   a board-level overlay in `Recruit.tsx` (`.floatanchor`) so their z-index is globally comparable and the
   numbers stay readable OVER the Pixi FX canvas — the reasoning is in `choreo/channels/float.ts`. A unit
   therefore no longer re-renders when a float spawns or expires. */
interface UnitProps {
  u: UnitFrame;
  side: 'foe' | 'you';
  anim?: string;
  /** Pulse the trigger medallion this beat — this unit's effect just fired in combat. */
  triggered?: boolean;
  /** Pulse the trigger medallion YELLOW — a Rally fired as this unit attacks (fired mid-lunge, at the
   *  wind-up pause, so it's timed to the strike rather than the beat start). Takes precedence over `triggered`.
   *  A per-fire nonce (not a bool) so a repeat Rally in the same combat restarts the pulse (used as a `key`). */
  rallyPulse?: number;
  /** Pulse the trigger medallion LIGHT BLUE — this unit is a watcher that answered an ally's attack. Nonce. */
  watcherPulse?: number;
  /** Bloom this unit's card frame light blue — the watcher's frame surface (CSS fallback). Nonce. */
  framePulse?: number;
  /** The replay is DONE (the last beat has played and the end-of-combat sequence is running). A damage meter's
   *  step counter (Han Gover / Goldvein) then stays up instead of fading ~3s after its last tick, so the
   *  increment from the blow that ended the fight is still readable through the tally / hero strike / curtain
   *  until the shop takes over (owner ask 2026-09-19: "even when it's the last minion in combat"). */
  holdStep?: boolean;
}

const sameKeywords = (a: string[], b: string[]): boolean =>
  a === b || (a.length === b.length && a.every((k, i) => k === b[i]));

/** A combat unit — the same Card as recruit, wrapped for animations and the DS ring. */
function UnitInner({ u: live, side, anim, framePulse, holdStep }: UnitProps) {
  // QUEST EVOLVE (owner direction 2026-11-29): the evolve is a flip, and the card becomes its new form at the
  // edge-on instant, not when the engine's `ascend` lands (the start of its beat). So when this unit's card turns
  // into the Quest form OF the card it was, it keeps drawing the old face (Quest paid) until the flip releases it
  // (`evolveHold.ts`: the evolve beat claims and releases; unclaimed, it releases itself in a moment). State adjusted
  // during render, only on a card change, so an ordinary beat costs one comparison. Stats are never held.
  // …AND THE NEW FORM'S KEYWORDS WAIT FOR THE LANDING (owner 2026-11-30: "dont grant it the ward etc until the new
  // minion plops down"): what the evolve added (the Ward dome, Taunt, Flurry, Cleave, ...) stays off the card until the
  // flip has put the new minion down, a stage later than the face. The old form's own keywords are never touched.
  const [face, setFace] = useState<{ uid: string; cardId: string; heldFrom: string | null; heldKw: readonly string[] | null; heldDs: boolean }>(
    { uid: live.uid, cardId: live.cardId, heldFrom: null, heldKw: null, heldDs: false });
  /** What the last committed render drew (keywords, Ward): the "before" of an evolve. Written after commit only. */
  const drawnRef = useRef<{ keywords: readonly string[]; ds: boolean }>({ keywords: live.keywords, ds: !!live.divineShield });
  if (face.uid !== live.uid || face.cardId !== live.cardId) {
    const evolved = face.uid === live.uid && questEvolveSource(live.cardId, face.cardId) === face.cardId;
    const was = drawnRef.current;
    const added = evolved ? evolveAddedKeywords(was.keywords, live.keywords) : [];
    const ds = evolved && !!live.divineShield && !was.ds;
    setFace({ uid: live.uid, cardId: live.cardId, heldFrom: evolved ? face.cardId : null, heldKw: evolved && (added.length > 0 || ds) ? added : null, heldDs: ds });
  }
  const current = face.uid === live.uid && face.cardId === live.cardId;
  const heldFrom = current ? face.heldFrom : null;
  const heldKw = current ? face.heldKw : null;
  const heldDs = current && face.heldDs;
  const holding = !!heldFrom || !!heldKw || heldDs;
  useEffect(() => {
    if (!holding) return;
    return awaitEvolveSwap(live.uid, {
      swap: () => setFace((f) => (f.heldFrom ? { ...f, heldFrom: null } : f)),
      land: () => setFace((f) => (f.heldFrom || f.heldKw || f.heldDs ? { ...f, heldFrom: null, heldKw: null, heldDs: false } : f)),
    });
  }, [holding, live.uid]);
  const heldDef = heldFrom ? CARD_INDEX[heldFrom] : undefined;
  const shownKw = heldKw?.length ? live.keywords.filter((k) => !heldKw.includes(k)) : live.keywords;
  const kwLive: UnitFrame = heldKw || heldDs ? { ...live, keywords: shownKw, divineShield: heldDs ? false : live.divineShield } : live;
  useLayoutEffect(() => { drawnRef.current = { keywords: kwLive.keywords, ds: !!kwLive.divineShield }; });
  const u: UnitFrame = heldDef
    ? { ...kwLive, cardId: heldDef.id, name: heldDef.name, tribe: heldDef.tribe, tribe2: heldDef.tribe2, minionQuestProgress: heldDef.quest?.goal.count ?? 0, minionQuestDone: true, minionQuestStopped: undefined }
    : kwLive;
  // How many units actually re-rendered this second — the memo above is supposed to keep this at 1–3 per
  // beat; a number near the board size means the comparator is missing. One branch when the monitor is off.
  perfMonitor.count('unit renders');
  // A released ghost closes its slot instead of vanishing (R-COMBAT-GHOST-CLOSE-01, `ghostLeaving`).
  const animCls = u.ghostLeaving ? [anim, 'ghostleave'].filter(Boolean).join(' ') : anim;
  const cls = ['unit', side, u.divineShield ? 'ds' : '', animCls ?? ''].filter(Boolean).join(' ');
  // A death / Rise / Rebirth / summon animation is timed by `--combat-speed` (styles.css). Stamp the LIVE speed on the
  // unit as it starts, rather than the auto-ramp writing :root every frame (floatConfig.ts "The LIVE speed").
  // The Duos fly-in (`tagin`) too (R-DUOS-HANDOFF-BEAT-01). Which animations: `isSpeedTimedAnim`.
  const speedTimed = isSpeedTimedAnim(animCls);
  const unitStyle: CSSProperties | undefined = u.ghost || speedTimed
    ? { ...(u.ghost ? { visibility: 'hidden' } : null), ...(speedTimed ? { '--combat-speed': String(liveCombatSpeed()) } : null) } as CSSProperties
    : undefined;
  const def = CARD_INDEX[u.cardId];
  const goldMul = u.golden ? 2 : 1;
  // Run-level scalers. For a PLAYER minion these come from the live run (frozen during combat so the text
  // reflects the value the fight used). For an ENEMY minion (side === 'foe') they come from the OPPONENT's
  // captured snapshot (`lastCombat.enemyScalers`) — so an enemy Grim / Taragosa / Watcher / Hoardbreaker /
  // Pack Leader / Runescale reads at the value THAT player had, not ours (mirrors the per-side sim math).
  const foe = side === 'foe';
  // …Live: the run banks spell power only at settle, so a spell's combat text used to print its PRE-COMBAT
  // value for the whole fight (owner report 2026-09-22). The replay folds the simulator's own "+A/+H Spell
  // Power" narrations into a display-only preview, and these readers add it — primitive selectors, so a unit
  // re-renders only when the printed number actually moves.
  const runSpA = useGame((s) => spellAttackBonusLive(s.run));
  const runSpH = useGame((s) => spellHealthBonusLive(s.run));
  // Front to Back's escalation, same treatment: a cast that happens DURING the fight (a Rally that casts, an
  // Echo, Chorus Drake, a Rune of Adventuring re-trigger) moves the printed step as it lands.
  const runFtbA = useGame((s) => spellEscalationLive(s.run).attack);
  const runFtbH = useGame((s) => spellEscalationLive(s.run).health);
  const runDrTally = useGame((s) => s.run.deathrattlesTriggered);
  const runSpellsThisTurn = useGame((s) => s.run.spellsThisTurn);
  const runPlayedThisTurn = useGame((s) => s.run.playedThisTurn);
  const enemyScalers = useGame((s) => s.run.lastCombat?.enemyScalers);
  // Vaultkeeper: its improve is a RUN-WIDE tally (owner 2026-10-20), so the player's body reads the run's count; a foe
  // reads the count its snapshot stamped into the body's tally slot. Constant through a fight (nothing is played).
  // War Colt (Cascades Beasts): a foe reads ITS run's tallies off the fight (`enemyScalers.tribeUnionPlays`), so a
  // body summoned mid-fight prints the count its Rally pays too. An older capture carries none and keeps the stamp.
  const runTally = useGame((s) => (foe
    ? (s.run.lastCombat?.enemyScalers?.tribeUnionPlays ? runTallyFor(u.cardId, s.run.lastCombat.enemyScalers.tribeUnionPlays) : undefined)
    : runTallyFor(u.cardId, s.run.tribeUnionPlays)));
  const spiritTallyShown = runTally ?? u.spiritTally;
  // Rune of the Zoo: Beardsley's combat text prints the NEXT summon's live grant. A primitive selector — units
  // only re-render when the summon tally actually moves (a rare board-reflow beat), and only with the rune held.
  const zooSummons = useGame((s) => (s.run.questFlags?.runeZoo ? (s.combatQuestDelta?.summonCombat ?? 0) : undefined));
  const spA = foe ? (enemyScalers?.spellPower.attack ?? 0) : runSpA;
  const spH = foe ? (enemyScalers?.spellPower.health ?? 0) : runSpH;
  // Grim's Echo total ticks LIVE mid-fight (owner ruling 2026-09-25): the run tally is frozen until settle, so fold
  // in this fight's Echoes replayed so far (the replay's step-tagged `questDelta.deathrattle`, the same engine
  // timeline `bumpDeathrattles` feeds the payout from). Only a tally card subscribes, so an Echo beat re-renders
  // Grim and nothing else. The enemy's tally is its frozen snapshot value, exactly what the simulator reads.
  const echoTally = !!def?.effects.some((e) => e.do === 'deathrattleBuffTribeByTally');
  const liveEchoes = useGame((s) => (echoTally && !foe ? (s.combatQuestDelta?.deathrattle ?? 0) : 0));
  const drTally = foe ? (enemyScalers?.deathrattles ?? 0) : runDrTally + liveEchoes;
  const spellsThisTurn = foe ? (enemyScalers?.spellsThisTurn ?? 0) : runSpellsThisTurn;
  // Pack Leader's grant: the player counts qualifying plays from the card-id array; the enemy's beast count is
  // pre-computed in its snapshot (the ids aren't carried), so pass the number straight through.
  const beastsPlayed: string[] | number | undefined = foe ? (enemyScalers?.beastsPlayed ?? 0) : runPlayedThisTurn;
  // Combat live text — the SAME `liveCardText` the shop/board use, so every card reads identically in both phases
  // and any newly-added scaling card is covered automatically (no parallel chain to drift). Per-instance values
  // come from the snapshot (u.*); run-level scalers are per-side (player = the live run, frozen for the fight;
  // enemy = its captured `enemyScalers`); run-wide economy (Steward's last spell, Cling enchant, Soulsman Gold,
  // Eternal Knight's run tally, …) is player-only — an enemy carries no run, so those fall back to base text.
  // THE FROZEN RUN, NOT THE WHOLE RUN (R-PERF-COMBAT-PREVIEW-01): this object's identity moves only when a field other
  // than a display preview moved, and it carries no preview at all. Subscribing to `s.run` re-rendered every unit and
  // its whole Card on each preview publish (a friendly death, a spell cast). The two previews this text prints that
  // are not read above (Squirl Scout, Conductor) get their own primitive selectors.
  const run = useGame((s) => runSansPreviews(s.run));
  // Spellmaiden: the banked Shop spell power she multiplies, live mid-fight (primitive selectors, hers only).
  const bankPreviewA = useGame((s) => (!foe && u.cardId === 'n2_spellmaiden' ? s.run.fxSpellPowerPreview?.attack ?? 0 : 0));
  const bankPreviewH = useGame((s) => (!foe && u.cardId === 'n2_spellmaiden' ? s.run.fxSpellPowerPreview?.health ?? 0 : 0));
  const scoutLive = useGame((s) => (foe ? 0 : squirlScoutBuffLive(s.run)));
  const conductorLive = useGame((s) => (foe ? (s.run.lastCombat?.enemyScalers?.conductorBuff ?? 0) + (s.run.fxConductorPreview?.enemy ?? 0) : conductorBuffLive(s.run)));
  const orchestralLive = useGame((s) => (foe ? (s.run.lastCombat?.enemyScalers?.orchestralImproves ?? 0) + (s.run.fxOrchestralPreview?.enemy ?? 0) : orchestralImprovesLive(s.run)));
  const { text: liveText, goldenText: liveGoldenText } = def
    ? liveCardText(u.cardId, {
        tier: run.tier, golden: u.golden,
        spellBonus: spA, spellBonusH: spH,
        // PARITY (owner report 2026-09-10): every run-scoped scaler the snapshot carries now reaches the FOE side
        // through `enemyScalers` — an enemy Vaultkeeper / Chef Raag / Steward / Oaf / Archivist prints its OWNER's
        // value. What stays player-only is what the snapshot genuinely does not carry (Gold meters, Soulsman,
        // Squirl Scout, rune flags) — those fall back to base text on the foe side, stats still right.
        frontToBackBonus: foe ? (enemyScalers?.spellEscalation.attack ?? 0) : runFtbA,
        frontToBackBonusH: foe ? (enemyScalers?.spellEscalation.health ?? 0) : runFtbH,
        // Vaultkeeper's umbrella ticks LIVE: the run's lifetime count + this side's casts so far THIS fight (the
        // carry-back only lands on `run.spellsCast` at settle — owner report 2026-09-18).
        spellsThisTurn, spellsCast: (foe ? (enemyScalers?.spellsCast ?? 0) : run.spellsCast) + (u.spellsCastCombat ?? 0), deathrattlesTriggered: drTally, echoIncludesSelf: !foe,
        // Cinderchef: Shop spells this turn, LIVE — the side's latest replayed `shopSpellTally` (recruit turn + this
        // fight's Shop casts), else its frozen recruit-turn count (the foe's from its snapshot). Symmetric.
        shopSpellsThisTurn: u.shopSpellsLive ?? (foe ? (enemyScalers?.shopSpellsThisTurn ?? 0) : (run.shopSpellsThisTurn ?? 0)),
        rubyCasts: foe ? (enemyScalers?.rubyCasts ?? 0) : run.rubyCasts, // the Vaultkeeper umbrella — was never passed in combat, either side
        // Set 3 Whispers: Tolan's / Whaloo's live Runebind value, per side (the foe's from its snapshot), raised LIVE by
        // every combat Runebind landed so far (`whisperImproveLive`, the side's running totals).
        whisperImprove: u.whisperImproveLive
          ? { ...(foe ? enemyScalers?.whisperImprove : run.whisperImprove), ...u.whisperImproveLive }
          : (foe ? enemyScalers?.whisperImprove : run.whisperImprove),
        whisperCastsUsed: u.whisperCastsUsed, // Whaloo: "(3 times per combat)" counts down live
        attacksMade: u.attacksMade, // Immune Iggy: "(Twice per combat)" counts down live
        avengeSeen: u.avengeSeen, // Brood Matron: "(Max 3 Imps per combat.)" counts down live
        seedEchoes: u.seedEchoes, // Seed (Set 3): the granted Drake Pup Echo stacks
        grantedEchoSummons: u.grantedEchoSummons, // a Runic Beetle's grafted Echo (R-TEXT-GRANTED-ECHO-01)
        whisperTick: u.whisperTick, // Hatcher: its Whisper's current tier
        clingEnchant: foe ? enemyScalers?.cardBuffs.cling : run.cardBuffs?.cling,
        fodderConsumed: foe ? enemyScalers?.fodderConsumed : run.fodderConsumedThisTurn,
        undeadBuyAtk: foe ? (enemyScalers?.undeadBuyAtk ?? 0) : run.undeadBuyAtk, soulsmanGold: foe ? 0 : (run.soulsmanGold ?? 0),
        impAura: foe ? enemyScalers?.impAura : run.impBuff,
        // Death-count tallies (Grim's kill count, Spear Warden) move mid-fight: the side's frozen value plus this
        // fight's deaths so far (`cardBuffsLive`). Once the player's fight settles, the run already holds them.
        cardBuffs: withDeathTally(foe ? enemyScalers?.cardBuffs : run.cardBuffs, foe || !run.combatSettled ? u.cardBuffsLive : undefined),
        growthBonus: foe ? (enemyScalers?.growthBonus ?? 0) : run.growthBonus,
        rubyBonus: foe ? enemyScalers?.rubyBonus : run.rubyBonus,
        improveReps: foe ? 1 : (run.runeMastery ? 1 + runeStacksOf(run, 'rune_mastery') : 1), // Rune of Mastery's rep count (Conductor / Spirit Worgen) — was never passed in combat
        soldProgress: u.soldProgress, // Runic Archivist: per-instance, rides the body
        keeperFirstSpellName: u.boardFirstSpellId ? CARD_INDEX[u.boardFirstSpellId]?.name : undefined, // Spell Warden: per-instance
        chosenOption: u.chosenOption, // a resolved Choose One prints only the branch it became
        // (Both) — a golden Orivax / a Veinbreaker under its rune records NO branch (it gained them all), so in
        // combat it must still read as doing both rather than falling back to a "Choose One:" it never asked.
        // Player-side only: an enemy snapshot carries no run, the same fallback every run-scoped input takes.
        chooseBoth: foe ? false : chooseBothActive(run, u, def),
        rallySpreadAtk: u.rallySpreadAtk, // Sunmane: the rally's live escalating grant
        grantedRallyShout: u.grantedRallyShout, // Auctioneer × War: the granted Rally prints in combat too
        taughtSpellId: u.taughtSpellId, // a Mage-Pup names the spell it was taught
        spellProgress: u.spellProgress, spiritTally: spiritTallyShown, ascendProgress: u.ascendProgress, summonBonus: u.summonBonus,
        minionQuestProgress: u.minionQuestProgress, minionQuestDone: u.minionQuestDone, minionQuestTribe: u.minionQuestTribe, minionQuestRolled: u.minionQuestRolled, core: u.core, // QUEST (minion keyword): ticks live mid-fight
        overflowBonus: u.overflowBonus, hpGrantBonus: u.hpGrantBonus, eotBonus: u.eotBonus, eotTick: u.eotTick,
        sellBonus: u.sellBonus, attackSeen: u.attackSeen, permaGain: u.permaGain,
        // Squirl Scout's snowball LIVE (R-TEXT-11): a combat Squirl Scout Shout grows it mid-fight, and the replay's
        // display-only fold (`fxScoutPreview`) rides on the frozen run value so the printed grant moves on the beat.
        playedThisTurn: beastsPlayed, squirlScoutBuff: scoutLive,
        // CONDUCTOR (owner 2026-10-24): the SIDE's run-wide improvement, live — the player's run value + this
        // fight's replayed growth; a served foe's own snapshot value + ITS growth (symmetric, never the player's).
        conductorBuff: conductorLive, orchestralImproves: orchestralLive, // ORCHESTRAL: the side's improves, live the same way
        // Drunken Oaf's rep count. Player-only: `enemyScalers` carries no Ale tally, so a served Oaf reads its
        // printed text — the same fallback every other run-scoped scaler takes on the foe side.
        alesThisTurn: foe ? enemyScalers?.alesLastTurn : run.alesCastThisTurn,
        // Shredder's Equipment count. Player-only (an enemy snapshot carries no Equipment): in combat the turn's
        // marks have expired, so this reads the Equipment the player holds going into the next turn.
        unusedEquipment: foe ? 0 : unusedEquipmentCount(run),
        questBuffImprove: foe ? undefined : run.questBuffImprove, // Gilligan. Player-only: an enemy snapshot carries no run tally

        goldSpent: foe ? 0 : countedGoldSpentThisTurn(run),
        // Ancient Wanderer's run-lifetime meter. Player-only: an enemy snapshot carries no run, so a served
        // Wanderer reads its printed rate — the same fallback every other run-scoped scaler takes on the foe
        // side (its STATS are still right; they were baked in the shop).
        goldSpentRun: foe ? 0 : countedGoldSpent(run),
        lastSpellName: foe
          ? (enemyScalers?.lastSpellCastId ? CARD_INDEX[enemyScalers.lastSpellCastId]?.name : undefined)
          : (run.lastSpellCastId ? CARD_INDEX[run.lastSpellCastId]?.name : undefined),
        // Runesnout Archivist's journal + Ashen Heir's banked Imp stats, LIVE during the fight: both cards are
        // entirely about a number that moves mid-combat, so the printed text has to move with it (the hard
        // live-value rule). The journal is run-side (player only, like lastSpellName); the bank rides the
        // combat body itself, so a served Heir shows its own.
        rememberedSpellNames: (foe ? (enemyScalers?.rememberedSpellIds ?? []) : (run.rememberedSpellIds ?? []))
          .map((id) => CARD_INDEX[id]?.name).filter((n): n is string => !!n),
        impBank: u.impBank,
        // The Dragon copiers' targets are frozen with the rest of the run for the fight — player-side only,
        // same as lastSpellName (an enemy carries no run, so it falls back to its printed text).
        firstSpellThisTurnName: foe ? undefined : (run.firstSpellThisTurnId ? CARD_INDEX[run.firstSpellThisTurnId]?.name : undefined),
        lastSpellThisTurnName: foe ? undefined : (run.lastSpellThisTurnId ? CARD_INDEX[run.lastSpellThisTurnId]?.name : undefined),
        // Rune-modified card rules read live in COMBAT too (owner audit 2026-08-02) — player-side only.
        runeMammoth: foe ? undefined : !!run.questFlags?.runeMammoth,
        // Tier-7 ACCESS, live in combat too (the hard live-value rule): Skybound Ascendant's "(up to Tier 7)"
        // is a promise only a Summit / Rune-of-the-Summit run can keep, so a served body reads Tier 6.
        // Player-side only — an enemy snapshot carries no run, the same fallback every run-scoped input takes.
        tier7Access: foe ? false : hasTier7Access(run),
        zooSummons: foe ? undefined : zooSummons, // Beardsley + Rune of the Zoo: the next summon's live grant

        runeFlags: foe ? undefined : { matriarch: !!run.runeMatriarch, brokerage: !!run.runeBrokerage, livingTreasure: !!run.questFlags?.runeLivingTreasure, gambling: !!run.runeGambleBoth, vaultkeeper: !!run.runeVaultkeeper, deepBond: !!run.questFlags?.runeDeepBond, highKing: !!run.questFlags?.runeHighKing, uninvitedGuests: !!run.questFlags?.runeUninvitedGuests, griffsNest: !!run.questFlags?.runeGriffsNest, walkThePlank: !!run.questFlags?.runeWalkThePlank, goodBoy: !!run.questFlags?.runeGoodBoy, earthquaking: !!run.questFlags?.runeEarthquaking, symphony: !!run.questFlags?.runeSymphony, insatiability: run.questFlags?.runeInsatiability ? run.flagCopies?.runeInsatiability ?? 1 : 0, grevlinInc: !!run.questFlags?.runeGrevlinInc, indyEvery: ancientIndyEvery(run, INDY_MINION_ID, 5), bankedSpellPower: { attack: (run.spellBonus?.attack ?? 0) + bankPreviewA, health: (run.spellBonus?.health ?? 0) + bankPreviewH } },
        // Set 3 Spirits: the shared Reveler value + Spirits played this turn, frozen for the fight (Kindled Sprite's
        // Rally, Nurturer, the Revelers, Luminary). Player-side only, like the other run-scoped scalers.
        revelerX: foe ? enemyScalers?.revelerX : run.revelerX, revelerExtra: foe ? undefined : run.revelerExtra /* Rune of the Traveling Festival (player side; a foe Reveler is never sold mid-fight) */, spiritsPlayed: foe ? enemyScalers?.spiritsPlayed : spiritsPlayedThisTurn(run),
        // Bicycle Bob's Undead-played count, per side (2026-09-18): the foe's rides its snapshot's per-tribe map; the
        // player's is derived from the frozen `playedThisTurn` ids by the same predicate the sim froze it with.
        tribesPlayed: foe ? enemyScalers?.tribesPlayed : tribesPlayedThisTurn(run),
        // Granted Rise leads the text while the body still HAS it (owner 2026-09-26): spent on Rising, back on a
        // regain. `u.keywords` is already in the memo comparator, so no extra re-render trigger is needed.
        keywords: u.keywords,
      })
    : { text: '', goldenText: undefined };
  const nextView: CardView = {
    name: u.name, cardId: u.cardId, tribe: u.tribe, tribe2: u.tribe2 ?? def?.tribe2, // the combat body's folded pair (Rune of Drakko / Anomaly Reactor)
    chosenOption: u.chosenOption, // the branch's ART rides into combat with it, same as its text
    attack: u.attack,
    health: Math.max(0, u.health),
    keywords: u.keywords, golden: u.golden,
    riseTint: u.riseTint, // Ancients × Lord of the Risen: War's red / Death's regained blue Rise
    // Granted triggers (Seed's Echo, a copied Echo, a graft) join the medallion (R-MEDAL-GRANTED-01). One shared
    // array per shape, so the per-beat frame copy never churns it.
    grantedTriggers: grantedTriggersOfSnapshot(u),
    // Cindy × Ancient of Bonds (R-ANCCINDY-06): a Linked body wears the same gold tag as its shop card.
    text: u.linked ? `${liveText} ${LINKED_TAG}` : liveText,
    // liveCardText already folds golden-awareness + the golden-variant fallback into its goldenText (Card renders
    // that for goldens), so pass it straight through — same source of truth as the shop.
    goldenText: u.linked && (liveGoldenText ?? def?.goldenText) !== undefined ? `${liveGoldenText ?? def?.goldenText} ${LINKED_TAG}` : liveGoldenText ?? def?.goldenText,
    tier: def?.tier,
    // Two thresholds in combat: green above the *printed* base (it's buffed), red below the *floor* it
    // entered the fight with (it's been damaged/debuffed). So a recruit-buffed 5/5 stays green until
    // it's chipped below 5 — it doesn't flip to red/neutral the instant combat begins.
    baseAttack: (def?.attack ?? 0) * goldMul, baseHealth: (def?.health ?? 0) * goldMul,
    floorAttack: u.baseAttack, floorHealth: u.baseHealth,
    buffs: u.buffs, // per-source breakdown (recruit + combat) for the right-click inspect panel
    ...(u.core ? { core: u.core } : {}),
    // Live step counter (Guel 1/4, Crypt Drake 1/2, …) — ticks mid-fight from the unit's per-instance accruals.
    stepProgress: stepProgress(u.cardId, {
      spellProgress: u.spellProgress, spiritTally: spiritTallyShown, summonBonus: u.summonBonus,
      ascendProgress: u.ascendProgress, attackSeen: u.attackSeen,
      avengeSeen: u.avengeSeen, bleedAttacks: u.bleedAttacks,
      damageDealt: u.damageDealt, // Pummel (Han Gover 40, Goldvein 6): the lifetime damage meter, seeded from the run card and ticking on each landed hit it deals; prints `total mod X`
      // QUEST (minion keyword): the tally ticks live off each `minionQuestProgress` event. A body that does not track
      // (a Risen / summoned copy) carries no counter and shows none; a paid one shows none.
      minionQuestProgress: u.minionQuestStopped ? undefined : u.minionQuestProgress, minionQuestDone: u.minionQuestDone, minionQuestRolled: u.minionQuestRolled,
      // orbitTick deliberately absent: Orbits are a shop mechanic, no combat counter (audit 2026-08-06).
      // A cadence minion's ARMED gem shows in combat (R-VOSS-ARMED-01); both sides (a served snapshot carries its eotTick).
      combatEotTick: u.eotTick ?? 0,
    }) ?? undefined,
    // Combat: the counter fades in on each tick and fades out after ~3s (see `.stepcounter.ephemeral`).
    // Shop/recruit paths (instView) leave this undefined so the counter stays persistently visible. Once the
    // replay is done, a DAMAGE METER's counter holds instead (see `holdStep`) — its final reading is the point.
    // The AVENGE TALLY holds for the whole fight, so each mark can be seen landing (R-TEXT-AVENGE-TALLY-01). A minion's
    // turn countdown does not show in combat at all (owner 2026-12-03: "this pill does not need to stay in combat").
    stepEphemeral: !(holdStep && def && damageMeterOf(def)) && !(def && def.effects.some((e) => e.on === 'avenge' || (e.on === 'endOfTurn' && (e.params as { every?: number } | undefined)?.every !== undefined))),
  };
  // The SAME view object while nothing in it changed (compared by value): `Card` is memo'd on its props, so a unit
  // that re-renders only for its own wrapper (an `anim` class: a lunge, a hit) no longer re-renders its whole Card.
  const viewRef = useRef<CardView | null>(null);
  const view = keepIfSame(viewRef.current, nextView);
  viewRef.current = view;
  return (
    // A `ghost` (a dead body kept only to anchor its own still-playing FX) is hidden but keeps its layout box,
    // so the volley launches from its slot and the board doesn't reflow into the gap until the effect finishes.
    <div className={cls} data-uid={u.uid} data-card={u.cardId} style={unitStyle}>
      {/* `uid` connects this badge to the shared hold store (`fx/statHold`), so a combat buff rolls the same
          way a shop gem does; `autoRoll={false}` keeps damage instant — damage is an unheld change, so the
          number updates immediately and the pop still fires off it, while a buff (an `effect`-origin hold
          the replay itself drives via `driveRoll`) is the only thing that rolls. See `useCombatReplay`. */}
      <Card card={view} uid={u.uid} own={!foe} mine={!foe} autoRoll={false} pulseFrame={framePulse} onBoard inFight />
    </div>
  );
}

/**
 * Memoized so an unchanged unit skips re-render on every combat beat. `computeFrame` rebuilds fresh
 * `UnitFrame` objects each beat, so a reference compare always misses — we compare the rendered fields
 * by VALUE. Result: only the 1–3 units that actually changed in a beat reconcile, instead of the whole board
 * (×2 in dev StrictMode). Floats are no longer part of this at all — they render board-level, so a spawning
 * or expiring number costs the units nothing.
 */
/** Value-equality of two small id -> number maps (a side's live Whisper improvements). */
function sameStatRecord(a: Readonly<Record<string, { attack: number; health: number }>> | undefined, b: Readonly<Record<string, { attack: number; health: number }>> | undefined): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  const ka = Object.keys(a);
  if (ka.length !== Object.keys(b).length) return false;
  for (const k of ka) if (a[k]?.attack !== b[k]?.attack || a[k]?.health !== b[k]?.health) return false;
  return true;
}

function sameNumRecord(a: Readonly<Record<string, number>> | undefined, b: Readonly<Record<string, number>> | undefined): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  const ka = Object.keys(a);
  if (ka.length !== Object.keys(b).length) return false;
  for (const k of ka) if (a[k] !== b[k]) return false;
  return true;
}

/** Does this card print the fight's global attack count (the bleed cadence, `scArmBleed`)? Cached per card id. */
const bleedCard = new Map<string, boolean>();
function printsBleed(cardId: string): boolean {
  let v = bleedCard.get(cardId);
  if (v === undefined) { v = !!CARD_INDEX[cardId]?.effects.some((e) => e.do === 'scArmBleed'); bleedCard.set(cardId, v); }
  return v;
}

export const Unit = memo(UnitInner, (a, b) =>
  a.side === b.side &&
  a.anim === b.anim &&
  a.triggered === b.triggered &&
  a.rallyPulse === b.rallyPulse &&
  a.watcherPulse === b.watcherPulse &&
  a.framePulse === b.framePulse &&
  a.holdStep === b.holdStep && // flips once per fight (replay done) — one re-render of the board
  a.u.uid === b.u.uid &&
  a.u.attack === b.u.attack &&
  a.u.health === b.u.health &&
  a.u.divineShield === b.u.divineShield &&
  a.u.ghost === b.u.ghost &&
  a.u.ghostLeaving === b.u.ghostLeaving &&
  a.u.golden === b.u.golden &&
  a.u.summonBonus === b.u.summonBonus &&
  a.u.attackSeen === b.u.attackSeen &&
  a.u.damageDealt === b.u.damageDealt && // Pummel (Han Gover, Goldvein): only its own hits move it, so this is a per-unit compare
  // avengeSeen only ticks on a death (a rare board-reflow beat) — cheap to compare, and it's what
  // restarts the avenge counter's fade-in. (bleedAttacks is the GLOBAL attack count stamped on every
  // unit every attack; comparing it for every unit would re-render the whole board each beat, so it is
  // compared below for bleed cards only.)
  a.u.avengeSeen === b.u.avengeSeen &&
  a.u.ascendProgress === b.u.ascendProgress &&
  a.u.minionQuestProgress === b.u.minionQuestProgress && // QUEST (minion keyword): only its own ticks move it
  a.u.minionQuestDone === b.u.minionQuestDone &&
  a.u.minionQuestStopped === b.u.minionQuestStopped && // QUEST: the tally leaves a body that stopped tracking (it died)
  a.u.hpGrantBonus === b.u.hpGrantBonus &&
  a.u.spellProgress === b.u.spellProgress &&
  a.u.shopSpellsLive === b.u.shopSpellsLive && // ticks only on a Shop-spell cast mid-fight (rare) — Cinderchef's live gain
  a.u.spellsCastCombat === b.u.spellsCastCombat && // ticks only on a spellcast beat (rare) — Vaultkeeper's live umbrella
  a.u.whisperCastsUsed === b.u.whisperCastsUsed && // Whaloo's live cap (only its own casts move it)
  a.u.attacksMade === b.u.attacksMade && // Immune Iggy's live immune countdown (only its own swings move it)
  a.u.seedEchoes === b.u.seedEchoes && // Seed's Drake Pup Echo stacks
  a.u.grantedTriggers === b.u.grantedTriggers && // granted triggers for the medallion (the snapshot's own array, copied by reference)
  a.u.grantedEchoSummons === b.u.grantedEchoSummons && // grafted summon Echoes for the text (the snapshot's own array, by reference)
  a.u.grantedRallyShout === b.u.grantedRallyShout && // the Auctioneer's granted Rally (medallion + text)
  a.u.whisperTick === b.u.whisperTick && // Hatcher's tier
  sameNumRecord(a.u.whisperImproveLive, b.u.whisperImproveLive) &&
  sameStatRecord(a.u.cardBuffsLive, b.u.cardBuffsLive) && // a death-count tally moved (Grim / Spear Warden only, R-TEXT-DEATH-TALLY-COMBAT-01) // a combat Runebind landed: compared BY VALUE (the frame rebuilds the map every beat)
  a.u.spiritTally === b.u.spiritTally &&
  a.u.soldProgress === b.u.soldProgress &&
  a.u.boardFirstSpellId === b.u.boardFirstSpellId &&
  a.u.permaGain?.attack === b.u.permaGain?.attack &&
  a.u.permaGain?.health === b.u.permaGain?.health &&
  a.u.name === b.u.name &&
  a.u.cardId === b.u.cardId &&
  a.u.tribe === b.u.tribe &&
  a.u.baseAttack === b.u.baseAttack &&
  a.u.baseHealth === b.u.baseHealth &&
  a.u.riseTint === b.u.riseTint &&
  // EVERY per-instance field the text / view reads is compared here (R-PERF-COMBAT-PREVIEW-01). Until 2026-11-18 a
  // unit also re-rendered on every run change (a friendly death's preview publish, a spell cast), which is what kept
  // the fields below fresh by accident: Ashen Heir's bank grows on exactly the deaths that re-rendered the board.
  // With the run subscription narrowed, each one is compared for itself.
  a.u.tribe2 === b.u.tribe2 &&
  a.u.chosenOption === b.u.chosenOption &&
  a.u.taughtSpellId === b.u.taughtSpellId &&
  a.u.rallySpreadAtk === b.u.rallySpreadAtk &&
  a.u.overflowBonus === b.u.overflowBonus &&
  a.u.eotBonus === b.u.eotBonus &&
  a.u.eotTick === b.u.eotTick &&
  a.u.sellBonus === b.u.sellBonus &&
  a.u.linked === b.u.linked &&
  a.u.impBank?.attack === b.u.impBank?.attack &&
  a.u.impBank?.health === b.u.impBank?.health &&
  // The global attack count moves on every swing: compared only for a card that prints it (the bleed cadence).
  (a.u.bleedAttacks === b.u.bleedAttacks || !printsBleed(b.u.cardId)) &&
  sameKeywords(a.u.keywords, b.u.keywords),
);
