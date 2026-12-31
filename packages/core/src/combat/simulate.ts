import { megamimicBoard } from './megamimic';
import { bladeGrantForAttacks } from './bladeMastery'; // Gorun (Blade Mastery): the one grant rule
import type {
  AncientGrave,
  BoardMinion,
  CardDef,
  EnemyScalers,
  CombatCarryBacks,
  CombatConfig,
  CombatContext,
  CombatReserve,
  CombatTagTeam,
  CombatEvent,
  CombatOutcome,
  CombatResult,
  CombatSideState,
  EffectDef,
  Keyword,
  Minion,
  MinionQuestGoal,
  MinionSnapshot,
  QuestCombatMods,
  PendingCombatQuest,
  RiseTint,
  ShoutCarry,
  Side,
  Tribe,
} from '../types';
import { CASCADES_DK_RUNES } from '../cascadesDwarvesKobolds';
import { ALE_IDS, DRAGON_RUNES_BASIC, ENGRAVE_KEEPS_KEYWORDS, SPECIAL_RUBY_IDS, damageMeterOf, alignAllows, echoRepeatSources, extraTriggerContributors, extraTriggerFires, boardShoutExtras, foldEchoExtraFires, socTwilightExtraFires, COMBATATIVE_RUBIES_ATTACKS, BODY_COUNTING_DEATHS, GOLEMING_AVENGE, GOLEMING_RUBIES, BROODPIT_AVENGE, ROSEYS_GARDEN_GAIN, RUPTURED_RUBY_BOUNCES, soulFurnaceHealth } from '../types';
import { SET2_BASIC_NEUTRAL } from '../set2RunesBasicNeutral';
import { makeRng, type Rng } from '../rng';
import { CombatBus } from '../events';
import { inRunTribes } from '../tribeGate';
import { canBeGilded } from '../gild'; // the one Gild guard (`noGild`)
import { isCardOrFork } from '../forkBase'; // a Season 1 fork pays as its base (R-S6-FORK-BASE-01)
import { handSummonOnDeathCap } from '../handSummonCap'; // Griff's cap, shared with the card text (R-GRIFF-TEXT-01)
import { rollableWhisperIds } from '../whisperTier'; // R-WHISPER-TIER-01
import { combatTierCeiling, isLegalRandomMinion } from '../randomPool'; // R-RANDOM-POOL-01
import { FACTORIES, woundThenBuffCombat, castWhisperInCombat, playRubyOn, castInCombat, combatCastable, resolveCombatSpellCast, replayCombatBattlecry, drakkoMark, drakkoRepeats, fireShout, livingNeighbours, logEchoAgain, logEpicFire, triggerEcho, SILENT_ONPLAY, isShopPoolSpell, shopSpellGrowth } from '../effects/factories';
import { SEASON1_RUNES } from '../season1Runes'; // Season 1 runes (set 6)
import { pickAutoTarget, randomClaimOrder, woundActive } from '../effects/arena'; // R-TARGET-07: the one un-aimed target pick; R-ONE-PER-TRIBE-RANDOM-01
import { grantedEchoSummonOf, isEchoEffect } from '../effects/echo'; // R-ECHO-WATCHER-01, R-TEXT-GRANTED-ECHO-01
import { AFTER_ATTACK_VOLLEY_EFFECT, HEALTH_TO_ATTACK_EFFECT, healthToAttackLanding, healthToAttackRate, withHealthToAttack } from '../effects/cascadesDemonsDragons'; // Cascades, Demons + Dragons
import { ATTACK_TO_HEALTH_EFFECT, WARD_TAUNT_EFFECT, attackToHealthLanding, attackToHealthRate, withAttackToHealth } from '../effects/season1Undead'; // Season 1 Undead (Waster, Black Ice)
import { FERAL_RETURN_GAIN, HELLFIRE_DAMAGE, WILDFIRE_PER_COMBAT, GEM_RAIN_RUBIES, minionQuestTribe, minionQuestDefOf, RICOCHET_HIT_KEY, RICOCHET_TARGETS, ricochetSplashAmount, CHARGE_HALVED_KEY, chargeCounterDamage } from '../types'; // Set 2 Epic tribal runes (2026-11-12); the minion Quest tribe rule
import type { AncientGrantOriginMod, GrantedEchoSummon } from '../types'; // R-FX-ANCIENT-ORIGIN-01, R-TEXT-GRANTED-ECHO-01
import { SEED_TOKEN_ID, addedSecondTribe, instantiate, resetPerCombatLimits, seedEchoCount, type CardIndex } from './minion';
import { defIsTribe } from './tribe';
import { EMPTY_SIDE } from './side';
import { DRAGONFLAME_ID, SET2_TRIBAL_RUNES } from '../set2TribalRunes'; // Set 2 rune batch, Basic tribal (2026-11-13)
import { enchantMul, gildEnchantGain } from '../gild'; // a Gilded Spear Warden wears its bonus doubled (R-SPEARWARDEN-GILD-01)
import { SET3_UNDEAD_RUNES, SKELETON_TOKEN_ID, SPEAR_WARDEN_ID, rankAndFileTaunts } from '../set3UndeadRunes'; // Set 3 Undead runes (2026-11-23)
import { advanceSequence } from '../runeSequencing'; // Set 2 Epic Dragon rune Sequencing (2026-11-14)
import { advanceWizenedGems, WIZENED_GEMS } from '../runeWizenedGems'; // Set 2 + 3 Basic (2026-11-23)
import { applyBankedOpeners, bankedSpellIdIn, openingEvents, BANKED_CAST_KEY, BANKED_SPELL_OF } from './bankedOpeners';
import { tallyKey } from '../effects/cascadesBeasts'; // Cascades Beasts (owner 2026-11-29)

/** Rune of Enchantment's combat grant (balance 9/23: +4/+6 → +6/+8, and the rune is combat-only). */
export const ENCHANTMENT_COMBAT = { attack: 6, health: 8 } as const;

const OTHER: Record<Side, Side> = { player: 'enemy', enemy: 'player' };
/** The combat-only half of an exact copy (`exactCopyBody` in `simulate`): what a `BoardMinion` cannot carry. */
type ExactCopyLive = { effects: EffectDef[]; tribe: Minion['tribe']; tribe2?: Minion['tribe2']; rubyGain?: { attack: number; health: number } };
// On-attack WATCHERS (on a minion other than the attacker) that are gated on the attacker's Rally and so must
// scale with Rally doublers. Generic ally-attack watchers (Crypt Drake) are intentionally NOT here — they
// count every swing, not every Rally.
//
// ONE set for BOTH synthetic Rally paths (Doc Bot `firePaths` lane, 2026-09-11). It used to be two: the
// multiplier re-fire knew only Paragon, while the free-Rally fix (Bug Board 7e04222d) listed all three RL-gated
// watchers — so with Uron on the board a real Rally re-fired Paragon but NOT Hawkus or Mineral Master, the
// exact "stuck at ×1" shape the owner reported for Paragon on 2026-08-14. Every `onAttack` effect gated on the
// ATTACKER carrying `RL` — "when a Rally is triggered" watchers on OTHER bodies (Paragon / Standard Bearer,
// Hawkus, Mineral Master) — hears a free Rally (Rune of Rallying, Backbeat, Hunting Bell, `triggerRally`) and
// each multiplier extra exactly as it hears a real swing. The lane derives the membership behaviourally
// (`rallyDerivation` in packages/sim/src/docbot/firePaths.ts) and fails when a watcher misses either path.
/** ANCIENTS: a per-combat Ancient budget just spent one (Rayse × War / Genesis, Lord of the Risen × Death / Genesis),
 *  pulsed as a player `questTrigger` so the hero power's "(N left this combat)" counts down live with the replay. Only
 *  one pairing is active per run, so one flag serves every capped pairing (R-ANCFIX-09). */
export const ANCIENT_CAP_SPENT_FLAG = 'ancientCapSpent';
/** One friendly attack counted toward Fibbsy × War's Ruby: a live counter for the replay, never a proc. */
export const ANCIENT_ATTACK_TICK_FLAG = 'ancientAttackTick';
/** ANCIENT TRIGGER PROC (owner 2026-11-17, R-FX-ANCIENT-PROC-01): "ancients that fire from events, like warden's fortune
 *  ... should play the same animation that runes do when they trigger". An Ancient whose effect fires from a combat EVENT
 *  pulses one `questTrigger` of this flag per fire, for the side it belongs to, the moment it fires (before its
 *  consequences), and the UI plays the rune-trigger burst on that side's hero-power button. Presentation only: nothing
 *  reads it back. A pairing that already pulses its own per-fire Ancient flag (the live counters, R-ANCSYS-04) is
 *  aliased in the sim's `ANCIENT_PROC_ALIAS_FLAGS` instead of pulsing this one too. */
export const ANCIENT_PROC_FLAG = 'ancientProc';

const NO_CORES: [] = [];
export const RALLY_WATCHER_EFFECTS = new Set<string>(['onRallyBuffOnePerTribe', 'onRallyProcLeftmostEcho', 'onRallyPlayRubiesTribe']);
const ITERATION_GUARD = 300;
/** BODY GUARD (2026-10-28): the most bodies one side's board array may ever hold in one fight (the dead stay in it). A
 *  self-feeding summon loop (a dev-only Ancient pair, Xerox's Avenge copy + Genesis's extra body, on a Wolves Den board)
 *  re-summoned forever under the 7-living cap; every death scan walks the whole array, so the fight never ended (the
 *  tag-team fuzz in CI hung). Past this many bodies a summon is refused silently, like a full board but with no overflow
 *  payoff (an overflow watcher must not keep a runaway loop alive). Real boards stay far below it. */
const BODY_GUARD = 400;
const REATTACK_GUARD = 50;
/** Rune of Ruins: the flat per-stat grant each landed friendly-Demon hit gives that side's board. */
export const RUNE_RUINS_BUFF = 2;
const IMMEDIATE_ATTACK_GUARD = 64; // bounds a chain of attack-on-summon Whelps (each kill can spawn another); one queue item per token — a deferred summon strikes inline in the same drain step

/**
 * Resolve a combat deterministically (handoff A.3) and return an event log the
 * UI can replay. Pure: depends only on its inputs and the seeded `rng`. Clones
 * every minion — shared CardDefs are never mutated.
 */
/** Set 2 — does this combat minion count as `tribe`? Reads its snapshot tribes plus the CardDef's
 *  `universalTribe` (Lab Experiment counts as every tribe), matching the tribe checks in the effect factories. */
function isTribeOf(m: Minion, tribe: string, cards: Record<string, CardDef>): boolean {
  return m.tribe === tribe || m.tribe2 === tribe || (!!m.universalTribe || !!cards[m.cardId]?.universalTribe);
}

/** The enemy side's run-level scalers for the UI's live card text — EVERY run-scoped input the text chain reads,
 *  not a hand-picked few (owner report 2026-09-10: an enemy Vaultkeeper printed its base +2/+2 because
 *  `spellsCast` never left the side state). `undefined` when nothing scaled, so a procedural threat / a bare
 *  board costs nothing and the UI's base-text fallback stays exact. */
export function enemyScalersOf(e: CombatSideState): EnemyScalers | undefined {
  const out: EnemyScalers = {
    spellPower: { attack: e.spellPowerAtk, health: e.spellPowerHp },
    spellsThisTurn: e.spellsThisTurn,
    ...(e.shopSpellsThisTurn ? { shopSpellsThisTurn: e.shopSpellsThisTurn } : {}),
    beastsPlayed: e.beastsPlayed,
    deathrattles: e.deathrattles,
    conductorBuff: e.conductorBuff ?? 0,
    ...(e.orchestralImproves ? { orchestralImproves: e.orchestralImproves } : {}),
    spellsCast: e.spellsCast ?? 0,
    rubyCasts: e.rubyCasts ?? 0,
    spiritsPlayed: e.spiritsPlayed ?? 0,
    tribesPlayed: e.tribesPlayed ?? {},
    ...(e.tribeUnionPlays && Object.keys(e.tribeUnionPlays).length > 0 ? { tribeUnionPlays: { ...e.tribeUnionPlays } } : {}),
    revelerX: e.revelerX ?? 0,
    impAura: { attack: e.impAtk, health: e.impHp },
    fodderConsumed: { attack: e.fodderConsumedAtk, health: e.fodderConsumedHp },
    undeadBuyAtk: e.undeadBuyAtk,
    cardBuffs: e.cardBuffs ?? {},
    alesLastTurn: e.alesLastTurn ?? 0,
    lastSpellCastId: e.lastSpellCastId,
    rememberedSpellIds: e.rememberedSpellIds ?? [],
    spellEscalation: e.spellEscalation ?? { attack: 0, health: 0 },
    growthBonus: e.growthBonus ?? 0,
    rubyBonus: e.rubyBonus ?? { attack: 0, health: 0 },
    ...(e.whisperImprove && Object.keys(e.whisperImprove).length > 0 ? { whisperImprove: { ...e.whisperImprove } } : {}),
  };
  const pair = (p: { attack: number; health: number }): boolean => !!(p.attack || p.health);
  const any = pair(out.spellPower) || out.spellsThisTurn > 0 || (out.shopSpellsThisTurn ?? 0) > 0 || out.beastsPlayed > 0 || out.deathrattles > 0 || out.conductorBuff > 0 || (out.orchestralImproves ?? 0) > 0
    || out.spellsCast > 0 || out.rubyCasts > 0 || out.spiritsPlayed > 0 || out.revelerX > 0 || Object.values(out.tribesPlayed).some((n) => (n ?? 0) > 0) || !!out.tribeUnionPlays
    || pair(out.impAura) || pair(out.fodderConsumed) || out.undeadBuyAtk > 0 || Object.keys(out.cardBuffs).length > 0
    || out.alesLastTurn > 0 || !!out.lastSpellCastId || out.rememberedSpellIds.length > 0 || pair(out.spellEscalation)
    || out.growthBonus > 0 || pair(out.rubyBonus) || !!out.whisperImprove;
  return any ? out : undefined;
}

/**
 * The combat-hand uid of the hand grant at `idx` in a side's `handGrants` list (R-HAND-GRANT-SUMMON-01, owner
 * 2026-10-23: "a minion added to hand CAN be summoned that same fight"). A MINION grant that fits the hand joins
 * the side's combat hand pool under this uid, rides its `toHand` event, and is how settle finds the run card that
 * grant became (a mid-fight `handBuff` on it carries back onto that card). Side-NEUTRAL, so a fight and its
 * side-swapped mirror log identical events (R-SYMMETRY-01); the per-fight hand bookkeeping is keyed by side.
 */
export function handGrantUid(idx: number): string {
  return `hg${idx}`;
}

export function simulate(
  player: BoardMinion[],
  enemy: BoardMinion[],
  rng: Rng,
  cards: CardIndex,
  /** The PLAYER side's run-level combat context (auras, spell power, tribe tallies, tier, tribes, quest mods).
   *  Built from live `RunState`. Defaults to the neutral all-zero side, so a bare `simulate(player, enemy, rng,
   *  cards)` behaves exactly as it always did. */
  playerState: CombatSideState = EMPTY_SIDE,
  /** The ENEMY side's run-level context — the SAME struct — reconstituted from its board snapshot, so an enemy
   *  Grim / Taragosa / Pack Leader / Runescale / Watcher scales with the OPPONENT's values, not the current
   *  player's. Defaults to the neutral side (procedural threat / synthetic foe with no run economy). */
  enemyState: CombatSideState = EMPTY_SIDE,
  /** One-fight combat overrides: Pre-emptive Assault's attack-first (per side), the legacy Rally-double, the
   *  tutorial's forced target, and the `firstSide` tie-break (see `CombatConfig`). */
  config: CombatConfig = {},
): CombatResult {
  const { playerAttacksFirst = false, enemyAttacksFirst = false, playerRallyDouble = false, forceEnemyFirstTargetCard } = config;
  // ── SIDE SYMMETRY (owner ruling 2026-10-13, R-SYMMETRY-01) ─────────────────────────────────────────────────────
  // "it's imperative that both sides are equal in what's captured, represented, buffed etc. they should be 1:1
  // exact." Every rule below runs identically for `player` and `enemy`; the labels only name the two boards. The
  // ONE thing that cannot be symmetric is the tie-break for things that happen "at the same time" to both sides
  // (the Start-of-Combat passes, a board-wide spray, which board's uids are minted first, which side's random hand
  // grants draw from the fight's main stream). `firstSide` names that side; it defaults to `player`, which is the
  // order every recorded fight was resolved in, so a default fight is byte-identical to before. The mirror test
  // (`sideSymmetry.test.ts`) resolves A-vs-B as player and B-vs-A with `firstSide: 'enemy'` and requires the two
  // fights to be identical up to the side swap.
  const firstSide: Side = config.firstSide ?? 'player';
  const SIDES: readonly [Side, Side] = firstSide === 'enemy' ? ['enemy', 'player'] : ['player', 'enemy'];
  // PER-FIGHT MODS (owner ruling 2026-10-07, Problem B): the one-shot banks below are SPENT in place as the fight
  // resolves (Solid Ground's countdown, Containment, Stolen Initiative, a pending quest's mods folded in mid-fight).
  // The caller's `questMods` is shared — a served snapshot's object, or the side the deferred odds probe re-runs —
  // so this fight spends its OWN shallow copy and the caller's stays exactly as armed. The hand minions are cloned for
  // the same reason: a hand buff grows this fight's copy live (either side), never the caller's (or a snapshot's).
  const armedMods = { player: playerState.questMods ?? {}, enemy: enemyState.questMods ?? {} }; // as armed (read by the opening below)
  const cloneHand = (s: CombatSideState): CombatSideState['handMinions'] =>
    s.handMinions ? s.handMinions.map((h) => ({ ...h, keywords: [...h.keywords] })) : s.handMinions;
  playerState = { ...playerState, questMods: { ...playerState.questMods }, handMinions: cloneHand(playerState) };
  enemyState = { ...enemyState, questMods: { ...enemyState.questMods }, handMinions: cloneHand(enemyState) };
  /** This side's run-level combat context (the per-side struct). */
  const stateOf = (side: Side): CombatSideState => (side === 'player' ? playerState : enemyState);
  /** A bank's cast beat names the side's own Season 1 fork of the spell when its pool holds one (R-S6-FORK-BASE-01). */
  const bankedSpellOf = (side: Side, spellId: string): string => bankedSpellIdIn(stateOf(side).poolIds, spellId);
  const forkBankedCasts = (evs: readonly CombatEvent[]): void => { for (const e of evs) if (e.type === 'bankedCast') e.spellId = bankedSpellOf(e.side, e.spellId); };
  // ── TAG-TEAM (Versus Duos, owner 2026-10-25, R-DUOS-TAGTEAM-01) ─────────────────────────────────────────────────
  // "one combat per round, team vs team. Your board fights first; when it is wiped, your teammate's board steps in
  // against whatever survived on the other side." `config.reserve[side]` is that side's SECOND board (its own run
  // context). When the side's board is wiped, the reserve STEPS IN (see `stepIn`): the side's run context becomes the
  // reserve's, every per-side value below is re-initialized for that side from it (`sideReset`), its board is
  // instantiated, and its Start of Combat runs against the live survivors. The first board's carry-backs are taken
  // at that moment, so each teammate's run settles with only what its own board did. No reserve = none of this runs,
  // so a 1v1 / group / lobby fight is byte-identical.
  const reserveOf: Partial<Record<Side, CombatReserve>> = { ...config.reserve }; // a copy: a step-in spends its entry
  /** TEAM-WIDE death tallies (Salandaman, R-DUOS-SALANDAMAN-TEAM-01): per side, the per-card enchant the FIRST board's
   *  team-tally deaths owe its reserve. Banked while the reserve waits; folded into the reserve's run context (and onto
   *  its bodies) when it steps in, so the teammate's board fights at the size its run will be once the `cardDeath` team
   *  effect lands. Never carried back from here: the teammate's run receives the effect itself. */
  const mateCardGains: Record<Side, Record<string, { attack: number; health: number }>> = { player: {}, enemy: {} };
  const hasReserve = !!(reserveOf.player || reserveOf.enemy);
  // MEGAMIMIC (Duos rune token, R-DUOS-RUNES-03): each side's first board copies its TEAMMATE's (the reserve's) locked
  // board, and a reserve that steps in copies the first board as it was locked (`lockedFirst`). Tie-break order.
  const lockedFirst: Record<Side, BoardMinion[]> = { player, enemy };
  if (hasReserve) {
    const mimicked: Record<Side, BoardMinion[]> = { player, enemy };
    for (const s of SIDES) mimicked[s] = megamimicBoard(lockedFirst[s], config.reserve?.[s]?.board, rng, cards);
    player = mimicked.player;
    enemy = mimicked.enemy;
  }
  /** Which team member's board a side is fighting with: 0 = its first board, 1 = its reserve (after `stepIn`). */
  const activeMember: Record<Side, number> = { player: 0, enemy: 0 };
  /** Does either side's RESERVE hold a mod? Widens a registration-time gate so a listener the reserve needs exists
   *  (its handler reads the live side's mods). Always false without a reserve, so the gate is unchanged. */
  const reserveHas = (pred: (m: QuestCombatMods) => boolean): boolean =>
    hasReserve && (['player', 'enemy'] as const).some((s) => !!reserveOf[s] && pred(reserveOf[s]!.state.questMods ?? {}));
  /** Per-side values declared through this are re-initialized for ONE side when its reserve steps in: `mk` runs again
   *  (it reads the side's NEW run context) and that side's half is copied over. Initial evaluation is unchanged. */
  const sideResetters: ((side: Side) => void)[] = [];
  const sideReset = <T extends Record<Side, unknown>>(mk: () => T): T => {
    const v = mk();
    if (hasReserve) sideResetters.push((s) => { v[s] = mk()[s]; });
    return v;
  };
  /** Queen Morro's live extra combat casts for `side`: +`extra` per living Morro, x2 Gilded. Declared via `boards`
   *  lazily (called only once the fight is running). */
  const combatSpellsExtra = (side: Side): number => {
    let n = 0;
    for (const m of boards[side]) {
      if (m.dead || m.health <= 0) continue;
      for (const e of m.effects) if (e.do === 'combatSpellsCastExtra') n += (typeof e.params?.extra === 'number' ? e.params.extra : 1) * (m.golden ? 2 : 1);
    }
    return n;
  };
  // NEXT-COMBAT SPELL BANKS, FOR WHICHEVER SIDE HOLDS THEM (Fleeting Vigor, the banked keywords, Open the Gates'
  // Imps, Marked Target): the reducer's historical player pre-bake, run here on copies, before anything reads the
  // boards (so `startCount` and every Start-of-Combat effect see them exactly as they did). See `bankedOpeners.ts`.
  const inputBoards = { player, enemy };
  const opened = applyBankedOpeners(
    inputBoards,
    armedMods,
    { player: { attack: playerState.impAtk, health: playerState.impHp }, enemy: { attack: enemyState.impAtk, health: enemyState.impHp } },
    cards,
  );
  player = opened.boards.player;
  enemy = opened.boards.enemy;
  // TUTORIAL ONLY: consumed once, on the enemy's opening swing (see the target pick below).
  let forcedEnemyTargetPending = !!forceEnemyFirstTargetCard;
  // Per-side quest/rune combat modifiers: each side reads its OWN captured mods.
  const modsFor = (side: Side): QuestCombatMods => (side === 'player' ? playerState.questMods : enemyState.questMods);
  // RUNE DUPLICATE STACKING (owner approve 2026-08-27, q-runedup-boolean-flags): how many copies of a boolean
  // combat flag this side holds — repeatable flag dispatchers fire once per copy. `flagCopies` is the same
  // channel the rune Avenge dispatchers have consumed since 2026-08-06; `?? 1` keeps every single-copy run
  // (and every pre-counter snapshot) byte-identical.
  /** SEASON 1 (set 6): does this side hold `flag` under its Season 1 rule (`season1Runes.ts`) instead of the shipped one? */
  const s1Rune = (side: Side, flag: string): boolean => !!modsFor(side).season1Runes?.[flag];
  const flagCopiesOf = (side: Side, flag: string): number => Math.max(1, modsFor(side).flagCopies?.[flag] ?? 1);
  // ── SET 2 RUNE BATCH, EPIC TRIBAL (owner 2026-11-12, reworked 2026-11-13): Wildfire's bookkeeping ──
  /** Wildfire: hits left this fight per side (3 per copy held, the Deathtouched Apple budget shape). */
  const wildfireLeft: Record<Side, number> = sideReset(() => ({
    player: modsFor('player').runeWildfire ? WILDFIRE_PER_COMBAT * flagCopiesOf('player', 'runeWildfire') : 0,
    enemy: modsFor('enemy').runeWildfire ? WILDFIRE_PER_COMBAT * flagCopiesOf('enemy', 'runeWildfire') : 0,
  }));
  /** uid → the MINION credited with the hit that left the body at 0 Health (or executed it): the `poisoner` /
   *  dealer `applyDamage` was handed (an attacker, a retaliator, an Echo / Rally sprayer, a Bleeder, a Hellfire Demon),
   *  or `null` for sourceless damage (a rune volley, Wildfire itself, a spell). The latest lethal hit wins. Read and
   *  cleared by the death watchers (Wildfire: "When one of your minions kills an enemy"); a body killed by a destroy
   *  has no entry. */
  const lethalSource = new Map<string, Minion | null>();
  /** Set 3 rune batch 3 (owner 2026-09-25): Rune of Echoing Kobolds' "Echo: get a Ruby" (one Ruby per copy held, a
   *  Gilded Kobold still gets the same count: `fixed`) and Rune of Aggressive Golems' Rally, grafted onto a combat
   *  SUMMON. Idempotent by factory id, so a body that already carries the Shop graft is untouched. */
  const graftBatch3Runes = (minion: Minion, card: CardDef, side: Side): void => {
    const m = modsFor(side);
    if (m.runeEchoingKobolds && isTribeOf(minion, 'kobold', cards) && !minion.effects.some((e) => e.do === 'deathrattleGetRubies' && e.params?.fixed)) {
      minion.effects = [...minion.effects, { on: 'onDeath', do: 'deathrattleGetRubies', params: { count: flagCopiesOf(side, 'runeEchoingKobolds'), fixed: true } }];
    }
    // Set 3 design pass, Rune of Stellar Echoes: a summoned Celestial carries "Echo: give your Starform +2/+2" (per copy).
    if (m.runeStellarEchoes && isTribeOf(minion, 'celestial', cards) && !minion.effects.some((e) => e.do === 'deathrattleBuffStarform')) {
      const n = 2 * flagCopiesOf(side, 'runeStellarEchoes');
      minion.effects = [...minion.effects, { on: 'onDeath', do: 'deathrattleBuffStarform', params: { attack: n, health: n, fixed: true } }];
    }
    // ANCIENT OF WAR × Tradesman (owner 2026-10-02): "Your minions gain Rally: Gain 1g next turn" — a body summoned in
    // the fight carries the graft too (the board's own bodies brought it from the Shop). Never on a spell / Ruby body.
    // Season 1 Warm-Up: "Your minions gain Rally: gain 1 Gold next turn." The same graft, one Gold per copy held.
    const warmUp = m.runeWarmUp && s1Rune(side, 'runeWarmUp') ? SEASON1_RUNES.warmUpGold * flagCopiesOf(side, 'runeWarmUp') : 0;
    const rg = m.ancientRallyGold || warmUp ? { gold: (m.ancientRallyGold?.gold ?? 0) + warmUp } : undefined;
    if (rg && !card.spell && !card.ruby && !minion.effects.some((e) => e.do === 'rallyGoldNextTurn')) {
      minion.effects = [...minion.effects, { on: 'onAttack', do: 'rallyGoldNextTurn', params: { gold: rg.gold, fixed: true } }];
      if (!minion.keywords.includes('RL')) minion.keywords.push('RL');
    }
    // ANCIENT OF DEATH × Midas (owner 2026-10-27): a GILDED body summoned in the fight carries "Echo: get a Gold Pouch"
    // (one Pouch: `fixed`). Found by its marker, so a copied Echo of the same factory is never mistaken for it.
    const ge = m.ancientGildedEcho;
    if (ge && minion.golden && !card.spell && !card.ruby && !minion.effects.some((e) => e.params?.ancientMidasEcho)) {
      minion.effects = [...minion.effects, { on: 'onDeath', do: 'deathrattleGrantCardToHand', params: { cardId: ge.cardId, count: 1, fixed: true, ancientMidasEcho: true } }];
    }
    set2TribalGraft(minion, card, side); // Set 2 runes: Imp Legion's Echo on a summoned Imp; Last Howl's carried Echoes
    if (m.runeAggressiveGolems && card.id === 'gemheart-shard' && !minion.effects.some((e) => e.do === 'rallyGiveAttackToRight')) {
      minion.effects = [...minion.effects, { on: 'onAttack', do: 'rallyGiveAttackToRight', params: {} }];
      if (!minion.keywords.includes('RL')) minion.keywords.push('RL');
    }
  };
  // Beast Attack aura, PER SIDE, mutable so The Old Hunt (oldHuntStep) can pump it live as Beasts attack —
  // later from-base Beast bodies (summons / Reborn) then inherit the grown value. Its Health sibling
  // (Pack Mentality) is fixed for the fight. Enemy values come from the served snapshot.
  const beastAtkAuraFor: Record<Side, number> = sideReset(() => ({ player: playerState.beastBuyAtk, enemy: enemyState.beastBuyAtk }));
  const beastHpAuraFor: Record<Side, number> = sideReset(() => ({ player: playerState.questMods.beastAuraHp ?? 0, enemy: enemyState.questMods.beastAuraHp ?? 0 }));
  // ── SYMMETRIC CARRY-BACKS (balance bot, 2026-09-15; fully symmetric since R-SYMMETRY-01, 2026-10-13) ─────────
  // Every settle-time carry-back below is tracked PER SIDE. The `player` half feeds the `player*` result fields
  // exactly as it always has; the `enemy` half is reported on the additive `CombatResult.enemyCarry` so a live
  // run fighting as the `enemy` side (eight-seat self-play, Versus) settles with what it earned. Both halves are
  // the SAME live computation: an enemy Grim reads its live tally, enemy spell power / Imp Aura / per-card stacks
  // grow mid-fight, the enemy's hand grants are telegraphed (side-tagged events) and its reactors fire. Where the
  // SECOND side's grant needs a random pick (Badgington, Carrion Coin, Last Call, Salvage, Returning Pack) it draws
  // from a SIDE stream seeded off the fight RNG's opening state — `state()` is a read, not a draw — so the main
  // stream's sequence follows the first side alone and the pick is still a pure function of the seed.
  const zero = (): { attack: number; health: number } => ({ attack: 0, health: 0 });
  const perSide = <T,>(mk: () => T): Record<Side, T> => ({ player: mk(), enemy: mk() });
  const beastBuyAtkGain: Record<Side, number> = sideReset(() => ({ player: 0, enemy: 0 })); // Pack Mentality: its LEVEL grown this combat → carried back (R-AURA-03)
  // GORUN (Blade Mastery): attacks made THIS fight, per side. The run-lifetime total rides in on
  // `mods.bladeMastery.attacks`; adding this to it is what lets the grant step up mid-combat as the running
  // total crosses each step (BLADE_ATTACKS_PER_STEP). Its own counter (per side) rather than the quest tally's attack count, so the
  // grant reads only this fight's swings on top of the run-lifetime total.
  const bladeAttacks: Record<Side, number> = sideReset(() => ({ player: 0, enemy: 0 }));
  /** Blade Mastery's grant for `side` right now (run-lifetime + this fight's attacks); numbers in `bladeMastery.ts`. */
  const bladeGrantOf = (side: Side): number => bladeGrantForAttacks((modsFor(side).bladeMastery?.attacks ?? 0) + bladeAttacks[side]);
  // CINDARA (Hoard): the improvement her Whelps have banked ABOVE the token's 1/1 base, per side. Seeded from
  // the run's saved level and grown +2/+2 per Avenge (4) fire; the player's growth carries back at settle.
  const hoardLevel: Record<Side, { attack: number; health: number }> = sideReset(() => ({
    player: { ...(playerState.questMods.hoard ?? { attack: 0, health: 0 }) },
    enemy: { ...(enemyState.questMods.hoard ?? { attack: 0, health: 0 }) },
  }));
  /** Hoard fires this fight, per side (Cindara × Genesis keys on the first), and Cindara × Death's once-per-combat latch. */
  const hoardFires: Record<Side, number> = sideReset(() => ({ player: 0, enemy: 0 }));
  const hoardRiseUsed: Record<Side, boolean> = sideReset(() => ({ player: false, enemy: false }));
  const hoardStart: Record<Side, { attack: number; health: number }> = sideReset(() => ({
    player: { attack: hoardLevel.player.attack, health: hoardLevel.player.health },
    enemy: { attack: hoardLevel.enemy.attack, health: hoardLevel.enemy.health },
  }));
  // Pack Mentality: the LIVE growth of its combat Beast buff, PER SIDE (every `per` Beasts summoned this fight grow
  // it by step, applied at once to living Beasts and to later Beast summons). `beastScaleProgress` counts toward
  // the next step. Since 2026-09-28 (R-AURA-03) the buff itself is combat-only: `beastBuyAtkGain`/`beastBuyHpGain`
  // now carry back ONLY the grown LEVEL (the "Improve this"), which the reducer folds into the quest's level —
  // never into run-wide Beast stats. The Old Hunt and Beastial Swarm no longer feed them.
  // Both sides grow and tick (R-SYMMETRY-01, 2026-10-13; it used to be player-only, so an enemy Pack Mentality was
  // frozen at its served level and its carry-back was absent).
  const beastScaleFor: Record<Side, QuestCombatMods['beastSummonScale']> = sideReset(() => ({
    player: playerState.questMods.beastSummonScale,
    enemy: enemyState.questMods.beastSummonScale,
  }));
  const beastBuyHpGain: Record<Side, number> = sideReset(() => ({ player: 0, enemy: 0 }));
  const beastScaleProgress: Record<Side, number> = sideReset(() => ({
    player: beastScaleFor.player?.progress ?? 0,
    enemy: beastScaleFor.enemy?.progress ?? 0,
  }));
  const events: CombatEvent[] = [];
  // Resolution-step tag (choreographer spec 2026-07-06): `stepN` identifies the atomic resolution moment
  // each event belongs to. `emit` stamps it; `nextStep()` is called wherever a NEW atomic resolution begins
  // (one attack swing's exchange, one victim's death resolution, its rattle's effects, one SC cast, …).
  // Pure metadata: zero logic/RNG/order impact — outcomes are locked by the determinism + golden suites.
  // Rule of thumb when extending the sim: finer is safer (the UI compiler can MERGE steps, never split them).
  let stepN = 0;
  // AUDIT PROBE (`CombatConfig.probe`, test-only): armed once the starting snapshot is taken, it sees the live boards at
  // every step boundary. One boolean check per step when unset.
  const probe = config.probe;
  let probeArmed = false;
  const nextStep = (): void => { if (probeArmed) probe!(events.length, boards); stepN++; };
  // `inAvenge` is true only while an Avenge handler bus-emission is running (see `emitAvenge`). Every event a
  // handler emits during that window is stamped `avenge:true` — pure presentation metadata (like `step`) that
  // lets the replay hold Avenge payoff beats until after the death's summons deploy. Zero effect on outcomes.
  let inAvenge = false;
  // CHOREOGRAPHER PR 23 — the ACTIVE EFFECT context, mirroring `inAvenge`: while a minion's combat effect
  // runs, every event it emits is stamped with the effect's registry key + the card that ran it. Identity
  // travels ON the events gameplay already emits — no new event types, no count/order changes, so replay
  // grouping is untouched. Presentation metadata only; resolution never reads it.
  let effectCtx: { key: string; srcCard: string } | null = null;
  const withEffect = (self: Minion, effect: EffectDef, run: () => void): void => {
    const prev = effectCtx;
    effectCtx = { key: `factory:${effect.do}:${effect.on}`, srcCard: self.cardId };
    try { run(); } finally { effectCtx = prev; }
  };
  // Presentation WAVE tag (multi-pass echo pacing — Fel Spikes). Unlike `stepN`, which a death bumps mid-pass,
  // `waveN` stays constant for a whole pass, so all of a pass's damage + its synchronous reactor buffs + the
  // deaths it resolves share one id; the replay groups a same-`wave` run into one volley moment and pauses
  // between waves. `waveSeq` only ever increments (monotonic ids), so re-fires (Sylus) get fresh waves too.
  // Opt-in via `ctx.wave(fn)`; `waveN` is undefined everywhere else, so untagged combat is byte-identical.
  let waveN: number | undefined;
  let waveSeq = 0;
  // ── A PASS LANDS WHOLE, THEN ITS REACTIONS, THEN ITS DEATHS (R-DEMON-DMG-DEATH-01, owner 2026-10-13) ──────────
  // *"i think the echohorn dies before getting the buff ... it shouldnt die, and should actually get the buffs from
  // rachel. if the damage is > the buff from rachel, then yea it dies"*. Inside a wave (a Gasket Rally pass, a Fel
  // Spikes volley) every landed Demon hit is QUEUED here instead of firing its `friendlyDemonDealtDamage` reactions
  // on the spot; the queue flushes, in hit order, once the pass's damage is all dealt (`flushDemonReactions`: at the
  // end of the wave, or the moment the pass asks for its first death check, whichever is first). While it flushes,
  // a body the pass left at <=0 but has not killed yet still counts as living (`pendingCountsLiving`), so Rad Rachel
  // and her kind buff it before its death is checked: it dies only if the damage beat its Health after the buffs.
  // Side-neutral: both sides' passes queue and flush the same way. Outside a wave nothing is queued.
  // Each entry also names the VICTIM (passed to the emit as `target`).
  let demonReactQueue: { dealer: Minion; victim: Minion }[] | null = null;
  // Has any body in this fight ever carried Flashover's marker? `ctx.buff` is the hottest path in a fight, so its
  // Flashover read is skipped outright until one has (set at effect registration, which an evolve goes through).
  let healthToAttackSeen = false;
  // SUBJECT 1 (Season 1): has any body in this fight carried its `adjacentGainsOnly` marker? Same hot-path skip as above.
  let subjectSeen = false;
  // WASTER (Season 1 Undead): has any body in this fight carried its `tribeAttackGainAlsoHealth` marker? Same hot-path skip.
  let attackToHealthSeen = false;
  let pendingCountsLiving = false;
  // ── EXECUTE ALWAYS KILLS (R-EXECUTE-04, owner 2026-10-15) ─────────────────────────────────────────────────────
  // *"can you make sure execute full kills any minion it hits as long as it deals dmg to it"*. An Execute hit that
  // LANDS marks its victim here, at damage application. The mark is the kill: every death check (`isFelled`) reads it,
  // so a Health gain that resolves later in the same damage resolution (Axeman's +3/+3 when its own retaliation lands,
  // a wave's Rad Rachel buffs, a heal) cannot save the body, and `living()` stops counting it. `killOrReborn` clears
  // the mark, so a Rise / Rebirth return is a fresh body. A PREVENTED hit (Ward, Resilient Ward, Immune, 0 damage)
  // never reaches the mark. Side-neutral: keyed by uid, the same for both boards.
  const executed = new Set<string>();
  /** A body on the board that must die at the next death check: at <=0 Health, or executed this resolution. */
  const isFelled = (m: Minion): boolean => !m.dead && (m.health <= 0 || executed.has(m.uid));
  const flushDemonReactions = (): void => {
    const q = demonReactQueue;
    if (!q || q.length === 0) return;
    demonReactQueue = null; // a reaction's own damage (none today) would fire on the spot, not re-queue
    pendingCountsLiving = true;
    try { for (const hit of q) emitDemonDealtDamage(hit.dealer, hit.victim); }
    finally { pendingCountsLiving = false; demonReactQueue = []; }
  };
  const withWave = <T,>(fn: () => T): T => {
    const prev = waveN;
    const prevQueue = demonReactQueue;
    waveN = ++waveSeq;
    demonReactQueue = [];
    // The flush runs INSIDE the wave (before `waveN` resets), so the reactions keep the pass's wave tag.
    try { return fn(); } finally { flushDemonReactions(); demonReactQueue = prevQueue; waveN = prev; }
  };
  // ── Multi-volley Echo: deferred-death scope ─────────────────────────────────────────────────────────
  // A Fel-Spikes-style Deathrattle (`deathrattleDamageAllExceptTribe`) that sprays the whole board can fire
  // MANY times over one death: gilded sprays twice, and any Echo doubler (Sylus, Funeral Engine, a golden
  // Echohorn's re-trigger) re-fires the whole rattle. Every fire must hit the SAME victims and their deaths
  // must resolve ONCE, AFTER the last fire — otherwise a body that summons tokens on death (Void Panther →
  // two Void Cubs) dies to volley 1 and its fresh tokens are mown down by volley 2, and a low-HP victim
  // vanishes before later volleys' reactors (Axeman / Leech) can proc (owner ruling 2026-08-20). While a
  // scope is open, `resolveEchoDeath` QUEUES a ≤0 victim instead of killing it; the OUTERMOST scope flushes
  // the queue in capture order once firing is done. The scope wraps EVERY death's own rattle firing, but only
  // Fel-Spikes-style effects ever call `resolveEchoDeath`, so it is a no-op — byte-identical events — for
  // every other death (proven by the determinism harness).
  let echoDeferDepth = 0;
  const echoDeferredDeaths: { victim: Minion; killer?: Minion }[] = [];
  const flushEchoDeaths = (): void => {
    const pending = echoDeferredDeaths.splice(0);
    for (const { victim, killer } of pending) if (isFelled(victim)) killOrReborn(victim, killer);
  };
  const withEchoDefer = <T,>(fire: () => T): T => {
    echoDeferDepth++;
    try { return fire(); }
    finally { echoDeferDepth--; if (echoDeferDepth === 0 && echoDeferredDeaths.length > 0) flushEchoDeaths(); }
  };
  // ENGRAVED KEYWORDS (owner 2026-10-21, R-ENGRAVE-03): "change the engrave mechanic to also include keywords gained in
  // combat". Per side, keyed by the RUN-board uid (`sourceUid`): the keywords each starting body opened the fight with
  // (after the Shop's next-combat banks and the run-wide auras, so a recruit-cast "next combat only" keyword is part of
  // this baseline and never reads as a combat gain), and the carryable keywords it GAINED while Engraved, in gain order.
  // Gains are sampled on every `emit` (each keyword grant lands with its own event), which is what makes a keyword
  // gained and then lost in the same fight (a Ward that breaks) still count. `engraveKwScan` stays unset for a fight
  // with no run-board bodies (harness / bots), so those pay nothing. See `scanEngravedKeywords`.
  // REGAINED TEMPORARY KEYWORDS (owner 2026-10-21: "if it re-gained in a 'legit' way it should carry back"): the baseline
  // is tracked through the fight, not only as "on the starting list". `engraveKwPerm` is the part of the baseline the run
  // card holds PERMANENTLY (its input `keywords` minus `tempKeywords`), which never counts, lost or not. Every other
  // baseline keyword is TEMPORARY (Maw's one-fight Ward, Lord of the Risen's one-fight Rise, a Shop-cast next-combat
  // keyword, a Whisper keyword, a run-wide start aura): the starting copy never counts, but once the body is seen WITHOUT
  // it (`engraveKwLost`), a later combat-time grant is a real gain.
  const engraveKwStart: Record<Side, Map<string, Set<Keyword>>> = sideReset(() => ({ player: new Map(), enemy: new Map() }));
  const engraveKwPerm: Record<Side, Map<string, Set<Keyword>>> = sideReset(() => ({ player: new Map(), enemy: new Map() }));
  const engraveKwLost: Record<Side, Map<string, Set<Keyword>>> = sideReset(() => ({ player: new Map(), enemy: new Map() }));
  const engraveKwGained: Record<Side, Map<string, Keyword[]>> = sideReset(() => ({ player: new Map(), enemy: new Map() }));
  let engraveKwScan: (() => void) | undefined;
  // BLACK ICE (Season 1 Undead): "this minion has Taunt while Warded". Every Ward change in the sim is logged (`shield` =
  // a break, `shieldUp` = a gain, a granted `DS` keyword), so the sync rides the one place they all pass: `emit`. Unset
  // until a body with the `tauntWhileWarded` marker registers, so other fights pay nothing. `wardTauntOwned` = the bodies
  // whose Taunt came from this rule (a Taunt from anywhere else is never taken away, and never Engraved home).
  let wardTauntScan: ((uid: string) => void) | undefined;
  const wardTauntOwned = new Set<string>();
  const emit = (e: CombatEvent): void => {
    events.push({ ...e, step: stepN, ...(inAvenge ? { avenge: true as const } : {}), ...(effectCtx ? { key: effectCtx.key, srcCard: effectCtx.srcCard } : {}), ...(waveN !== undefined ? { wave: waveN } : {}) });
    if (engraveKwScan) engraveKwScan();
    if (wardTauntScan && (e.type === 'shield' || e.type === 'shieldUp' || (e.type === 'keyword' && e.keyword === 'DS'))) wardTauntScan(e.target);
  };
  // A completed quest / owned rune's COMBAT effect just fired — emit a marker the UI folds into a badge pulse
  // (the `flag` maps to the quest/rune id via content). Purely cosmetic; zero effect on resolution.
  const fireTrigger = (flag: string, side: Side, from?: string, shop?: { attack: number; health: number }): void => emit({ type: 'questTrigger', flag, side, ...(from !== undefined ? { from } : {}), ...(shop ? { shop } : {}) });
  /** An Ancient's event-fired effect just fired for `side` (R-FX-ANCIENT-PROC-01): one call per fire, at the point it
   *  resolves, before its consequences. Cosmetic only. */
  const ancientProc = (side: Side): void => fireTrigger(ANCIENT_PROC_FLAG, side);
  /** RUNE HIT IDENTITY (R-RUNE-SPIKE-FX-01, owner 2026-11-13: "for pitchforks and other similar runes/effects, use
   *  the fel spikes animation"). After a rune's own damage call on `target` (begun at log index `from`), stamp the
   *  hit's own event (its `dmg`, or the Ward pop that absorbed it) with `key: 'rune:<id>:hit'` + `srcCard: <id>`, so
   *  the replay can tell exactly which hits are the rune's and play its authored effect on them. Only that ONE event
   *  is stamped: anything the hit cascaded into (a death, an Echo, another rune) keeps its own identity. Presentation
   *  metadata only; resolution never reads it. */
  const tagRuneHit = (runeId: string, target: Minion, from: number): void => {
    for (let i = from; i < events.length; i++) {
      const e = events[i]!;
      if ((e.type === 'dmg' || e.type === 'shield' || e.type === 'wardDowngrade') && e.target === target.uid) {
        events[i] = { ...e, key: `rune:${runeId}:hit`, srcCard: runeId };
        return;
      }
    }
  };
  /** RICOCHET: stamp the splash hit on `target` (its `dmg`, or the Ward pop / downgrade that absorbed it) as the Ricochet's,
   *  naming the attacker's card, so the presentation can tell it from Cleave or a volley (`choreo/channels/ricochetHits`).
   *  PRESENTATION ONLY: resolution never reads it. */
  const tagRicochetHit = (attacker: Minion, target: Minion, from: number): void => {
    for (let i = from; i < events.length; i++) {
      const e = events[i]!;
      if ((e.type === 'dmg' || e.type === 'shield' || e.type === 'wardDowngrade') && e.target === target.uid) {
        events[i] = { ...e, key: RICOCHET_HIT_KEY, srcCard: attacker.cardId };
        return;
      }
    }
  };
  /** CHARGE: stamp the halved hit back on `attacker` (its `dmg`, or the Ward pop / downgrade that absorbed it) so the
   *  presentation can meet it with the Charge flare. PRESENTATION ONLY: resolution never reads it. */
  const tagChargeHit = (attacker: Minion, from: number): void => {
    for (let i = from; i < events.length; i++) {
      const e = events[i]!;
      if ((e.type === 'dmg' || e.type === 'shield' || e.type === 'wardDowngrade') && e.target === attacker.uid) {
        events[i] = { ...e, key: CHARGE_HALVED_KEY, srcCard: attacker.cardId };
        return;
      }
    }
  };
  /** Rune of Unbroken Scales: fires per side per combat, and the presentation key its re-formed Ward carries. */
  const UNBROKEN_SCALES_PER_COMBAT = 2;
  const UNBROKEN_SCALES_KEY = 'rune:runeUnbrokenScales';
  const bus = new CombatBus();
  // Fire the Avenge bus with `inAvenge` set, so every event the handlers emit (buff / improve / maxGold /
  // shieldUp / summon / …) is stamped `avenge:true`. try/finally guarantees the flag clears even if a handler
  // throws. The two call sites are the two friendly-death tallies (a true death, and a board-full Rise that
  // stays dead). Presentation-only tag; resolution is unchanged.
  const emitAvenge = (side: Side, count: number, victim?: Minion): void => {
    inAvenge = true;
    // `victim` is ADDITIVE: every existing Avenge consumer reads only side/count, so passing the dead body is
    // free, and a watcher that cares WHAT died (Endless Overseer: only Imps) can now ask.
    try { bus.emit('avenge', { side, count, victim }); } finally { inAvenge = false; }
  };
  let uidCounter = 0;
  const mkUid = (): string => `m${uidCounter++}`;
  const handGrants = sideReset(() => (perSide<string[]>(() => []))); // cards a side's deathrattles add to its hand after combat
  const handBuffs = sideReset(() => (perSide<{ uid: string; attack: number; health: number; source?: string }[]>(() => []))); // R-HAND-02: hand cards buffed mid-fight, carried back permanently
  /** Rune of Grave Refreshment's per-side Echo counter. Combat-local: the rune reads "in combat", so the
   *  remainder is deliberately NOT banked across fights. */
  const echoRefreshTick: Record<Side, number> = sideReset(() => ({ player: 0, enemy: 0 }));
  /** Rune of the Returning Pack's per-side Beast-summon counter. Combat-local for the same reason. */
  const packSummonTick: Record<Side, number> = sideReset(() => ({ player: 0, enemy: 0 }));
  /** Rune of Combatative Rubies' per-side attack meter, seeded with the run's carried progress (a RUNNING meter,
   *  owner 2026-09-25). Settle writes the new progress back from the fight's attack tally. */
  const combatativeTick: Record<Side, number> = sideReset(() => ({ player: modsFor('player').runeCombatativeTick ?? 0, enemy: modsFor('enemy').runeCombatativeTick ?? 0 }));
  /** Balance 9/23 — the CROSS-PHASE Shout tally: Shout (Battlecry) FIRES this fight per side (one per
   *  `battlecryTriggered` emit: Ryme / Dawnclaw / Sovereign re-fires, parting cries, Drakko repeats), carried
   *  back as `shoutFires` so the run's Shout trackers (quest objectives, Bane's Presence, the Author's Hand)
   *  count combat Shouts too. */
  const shoutFires: Record<Side, number> = sideReset(() => ({ player: 0, enemy: 0 }));
  /** …and the "when you trigger N Shouts" RUNE METERS (the Chorus / Hoardcalling), copied in from the side's
   *  mods WITH their shop ticks so the ONE counter continues here: every fire advances them, a trip pays into
   *  `handGrants` at once, and the final ticks go home (`shoutMeters`) for the next shop to keep counting. */
  const copyShoutMeters = (side: Side): NonNullable<QuestCombatMods['shoutMeters']> =>
    (modsFor(side).shoutMeters ?? []).map((m) => ({ ...m, grantOneOf: m.grantOneOf ? [...m.grantOneOf] : undefined, grantCards: m.grantCards ? [...m.grantCards] : undefined, buff: m.buff ? { ...m.buff } : undefined }));
  const shoutMeters: Record<Side, ReturnType<typeof copyShoutMeters>> = sideReset(() => ({ player: copyShoutMeters('player'), enemy: copyShoutMeters('enemy') }));
  /** DUOS RUNES (R-DUOS-RUNES-01): Shoutful Bounty / Echoing Results, copied in with the shop's tick and this turn's
   *  payouts (the ONE cross-phase counter). A trip sends the gift to the teammate at once (`sendTeam`: a `teamSend`
   *  event, real time), at most `cap` per turn; the final state rides `ShoutCarry.duosMeters` home. Symmetric. */
  const copyDuosMeters = (side: Side): NonNullable<QuestCombatMods['duosMeters']> =>
    (modsFor(side).duosMeters ?? []).map((m) => ({ ...m, gift: { ...m.gift } }));
  const duosMeters: Record<Side, ReturnType<typeof copyDuosMeters>> = sideReset(() => ({ player: copyDuosMeters('player'), enemy: copyDuosMeters('enemy') }));
  const tickDuosMeters = (side: Side, meter: 'shout' | 'echo', n: number): void => {
    for (const m of duosMeters[side]) {
      if (m.meter !== meter || m.per <= 0) continue;
      for (let i = 0; i < n; i++) {
        // At the turn's cap the meter keeps counting but parks one short of a trip (the shop's rule).
        if (m.paid >= m.cap) { m.tick = Math.min(m.tick + 1, m.per - 1); continue; }
        m.tick += 1;
        if (m.tick < m.per) continue;
        m.tick -= m.per;
        m.paid += 1;
        ctx.sendTeam?.(m.gift, false, true, side);
      }
    }
  };
  // THE CROSS-PHASE SHOUT TALLY (balance 9/23): every Shout FIRE on a side counts, and the side's "when you trigger
  // N Shouts" rune meters tick with it — paying mid-fight through `handGrants` (a random Shop spell, never an Ale,
  // from the side's own pool at its tier; or one of the named cards), exactly what the shop pays on a trip. The
  // enemy half accumulates silently (no `toHand` event), like every other symmetric carry-back. Registered HERE,
  // before the Start-of-Combat pass, so a Herald / Sovereign / Twilight Shout at Start of Combat counts too
  // (`ctx` / `grantRngFor` are consts declared below; the handler only runs once the fight is underway).
  // ANCIENT OF BONDS × the Auctioneer (owner 2026-09-26: "Shout triggers buff adjacent minions +4/+3"): every Shout
  // fire on a side buffs the living minions next to the Shouting minion, the moment it fires (the emit follows the
  // Shout's own effect, so the buff lands right after it). Registered before the tally so it runs first per fire.
  // ANCIENTS x Lord of the Risen, on every Rise (the moment the body is back): FORTUNE counts it (Gold next turn);
  // BONDS (owner 2026-09-26: "When a minion Rises, trigger an adjacent Echo"; "random adjacent Echo if both
  // neighbours have one, nothing if neither") fires the Echo of a living neighbour through the shared forced-Echo
  // path (`triggerEcho`: every Echo multiplier the side has, each proc through the `asEcho` chokepoint, a `rally`
  // cue from the risen body), real time. The Ancient's own fire is never gilded (`sourceMul` 1).
  bus.on('onRise', (payload) => {
    const { minion, side } = payload as { minion: Minion; side: Side };
    if (modsFor(side).ancientCountRises) riseLog[side] += 1;
    // R-COMBAT-GOLD-EVENT-01: Fortune x Risen's Gold for this Rise, logged now (report only; settle pays off `rises`).
    const riseGold = modsFor(side).ancientCountRises ? (modsFor(side).ancientRiseGold ?? 0) : 0;
    if (riseGold > 0) emit({ type: 'bonusGold', side, amount: riseGold, source: minion.uid });
    if (modsFor(side).ancientProcOn?.rise) ancientProc(side); // RISEN × FORTUNE fires (paid at settle, R-FX-ANCIENT-PROC-01)
    const bonds = modsFor(side).ancientRiseEcho;
    if (!bonds || minion.dead) return;
    const echoes = livingNeighbours(ctx, minion).filter((n) => n.effects.some(isEchoEffect));
    if (echoes.length === 0) return;
    const target = echoes.length === 1 ? echoes[0]! : rng.pick(echoes);
    nextStep();
    ancientProc(side); // RISEN × BONDS fires (R-FX-ANCIENT-PROC-01)
    emit({ type: 'sc', source: minion.uid, text: `${bonds.label}: ${target.name}'s Echo` });
    triggerEcho(ctx, minion, target, 1);
  });
  bus.on('battlecryTriggered', (payload) => {
    const { side, minion } = payload as { side: Side; minion?: Minion };
    const adj = modsFor(side).ancientShoutAdjacent;
    if (!adj || !minion) return;
    for (const n of livingNeighbours(ctx, minion)) ctx.buff(n, adj.attack, adj.health, adj.label);
  });
  // ANCIENT OF BONDS × Drakko (owner 2026-10-09): "Your Drakkos gain +2/+2 when you trigger a Shout." Every friendly Shout
  // FIRE (a Drakko repeat is its own fire) gives every living Drakko body +a/+h, permanently (`permaGain`, the Indy War
  // carry-back; an Engraved body already keeps its gains).
  // Ancient pass 1 (owner 2026-11-16): with `improveEvery` the gain starts at the carried +a/+h and grows by `step` every
  // `improveEvery`th fire (the count carried in as `shouts`); the hand and Shop Drakkos are paid at settle from the
  // fight's `shoutFires` on the same sequence.
  const drakkoBonds: Record<Side, { a: number; h: number; n: number }> = sideReset(() => ({
    player: { a: modsFor('player').ancientShoutBuffsCard?.attack ?? 0, h: modsFor('player').ancientShoutBuffsCard?.health ?? 0, n: modsFor('player').ancientShoutBuffsCard?.shouts ?? 0 },
    enemy: { a: modsFor('enemy').ancientShoutBuffsCard?.attack ?? 0, h: modsFor('enemy').ancientShoutBuffsCard?.health ?? 0, n: modsFor('enemy').ancientShoutBuffsCard?.shouts ?? 0 },
  }));
  bus.on('battlecryTriggered', (payload) => {
    const { side } = payload as { side: Side };
    const sb = modsFor(side).ancientShoutBuffsCard;
    if (!sb) return;
    const cur = drakkoBonds[side];
    for (const m of boards[side]) {
      if (m.dead || m.health <= 0 || m.cardId !== sb.cardId) continue;
      buffFromNext = grantFrom(sb.origin, (payload as { minion?: Minion }).minion, m);
      ctx.buffForGood(m, cur.a, cur.h, sb.label); // booked home under its giver's own name (R-PERMA-LABEL-01)
    }
    if (sb.improveEvery && sb.improveEvery > 0) {
      cur.n += 1;
      if (cur.n % sb.improveEvery === 0) { cur.a += sb.step ?? 0; cur.h += sb.step ?? 0; }
    }
    if (sb.flag) fireTrigger(sb.flag, side); // the replay's live X / count (R-ANCSYS-04)
  });
  // PEP TALK (Duos rune, owner 2026-11-01, R-DUOS-RUNES-04: "When you trigger a Shout, give your teammate's left-most
  // minion +2/+3"; "these types of triggers need to work in combat so if you go second, they have the buff"). The board
  // FIGHTING holds the rune (its live mods); while its teammate's board is still the waiting RESERVE, every Shout fire on
  // that side gives the reserve's left-most minion the buff, combat-only (a per-fight copy of the locked board; the run
  // board never sees it), so it steps in already buffed. Symmetric: read per side, never by label.
  if (hasReserve) {
    bus.on('battlecryTriggered', (payload) => {
      const { side } = payload as { side: Side };
      const res = reserveOf[side];
      const pep = modsFor(side).duosPepTalk;
      if (!res || !pep || res.board.length === 0 || (pep.attack <= 0 && pep.health <= 0)) return;
      const [first, ...rest] = res.board;
      reserveOf[side] = { ...res, board: [{ ...first!, attack: first!.attack + pep.attack, health: first!.health + pep.health }, ...rest] };
    });
  }
  bus.on('battlecryTriggered', (payload) => {
    const { side, minion: shouter } = payload as { side: Side; minion?: Minion };
    shoutFires[side] += 1;
    tickMinionQuests(side, 'shout', 1); // QUEST (minion keyword): "trigger N Shouts", per fire
    if (duosMeters[side].length > 0) tickDuosMeters(side, 'shout', 1);
    const sideState = stateOf(side);
    for (const meter of shoutMeters[side]) {
      if (shouter && meter.exceptShoutsFrom?.includes(shouter.cardId)) continue; // Rune of the Whelps: a Brood Whelp's Shout never counts
      meter.tick += 1;
      while (meter.tick >= meter.per) {
        meter.tick -= meter.per;
        const draw = grantRngFor(side);
        if (meter.grantSpell) {
          const pool = ctx.poolCards(side).filter((c) => c.spell && !c.token && c.tier <= sideState.tier && !ALE_IDS.includes(c.id));
          for (let i = 0; i < meter.grantSpell && pool.length > 0; i++) {
            const pick = pool[Math.floor(draw.next() * pool.length)]!;
            const uid = recordHandGrant(side, pick.id);
            emit({ type: 'toHand', cardId: pick.id, side, ...(uid ? { uid } : {}) });
          }
        }
        if (meter.grantOneOf?.length) {
          const pick = meter.grantOneOf[Math.floor(draw.next() * meter.grantOneOf.length)]!;
          if (cards[pick]) {
            const uid = recordHandGrant(side, pick);
            emit({ type: 'toHand', cardId: pick, side, ...(uid ? { uid } : {}) });
          }
        }
        // Rune of the Whelps (2026-10-07): the named card(s), into the hand — the shop's `grantCards` payout.
        for (const id of meter.grantCards ?? []) {
          if (!cards[id]) continue;
          const uid = recordHandGrant(side, id);
          emit({ type: 'toHand', cardId: id, side, ...(uid ? { uid } : {}) });
        }
        // Rune of the Echoing Shouts (2026-10-07): this side's LIVING tribe members gain +A/+H the moment the Shout
        // fires (R-REALTIME-01), for this fight — the Drake Skull / Starsong combat rule. A Dragon in the HAND is not
        // on the field; the shop's half reaches the hand.
        if (meter.buff) {
          const b = meter.buff;
          for (const c of living(side)) if (isTribeOf(c, b.tribe, cards)) ctx.buff(c, b.attack, b.health, b.label);
        }
      }
    }
  });
  const slaughterCopyId: Record<Side, string | undefined> = sideReset(() => ({ player: undefined, enemy: undefined })); // Rune of the Trophy: the first friendly slaughterer's card id
  const spellPowerGain = sideReset(() => (perSide(zero))); // run-wide spell-power gained this combat (Skullblade)
  const rubyGrants = sideReset(() => (perSide(() => ({ n: 0 })))); // Set 2 — Rubies to mint into hand after combat (Rikk / Gemline), carried back
  const rubyGrantIds = sideReset(() => (perSide((): string[] => []))); // RANDOM-type Rubies (Kobe's Pummel, 2026-09-24) — the drawn ids, carried back
  // Per SIDE, and read LIVE (owner rule 2026-08-02): a mid-combat Ruby buff (Crownvein Vanguard's Rally)
  // must reach the Rubies played LATER in the same fight (Gemstorm Instigator's Avenge, Mineral Master's
  // Rally, Rune of Attacking Gems) — it used to be a settle-time carry-back only, so every in-combat Ruby
  // minted at the pre-combat snapshot. `rubyBonusFor` folds this in on every read; the player half still
  // carries back via `playerRubyBonusGain` (enemies have no run to persist to).
  const rubyMintCount: Record<Side, number> = sideReset(() => ({ player: 0, enemy: 0 })); // "get N Rubies" refired in combat — settle mints via the run's real mintRubies
  const handSummonedUids = new Set<string>(); // hand minions taken by Rope Wrangler's Echo (per-fight, both sides; keyed `handKey`)
  const handSummoned = sideReset(() => (perSide<string[]>(() => []))); // per side, carried back so settle removes them from the hand
  const handCopiedUids = new Set<string>(); // set 3 Spirits: hand cards a COPY was summoned from this fight — NOT consumed, just spent as a summon source
  /** GRIFF (Cascades Beasts, owner 2026-11-29): times each hand card's own `handSummonOnTribeDeath` has summoned it
   *  this fight (keyed `handKey`). 1 is the cap; Griff's Nest makes it 2. */
  const handDeathSummons = new Map<string, number>();
  /** Bloodmoon's after-the-swing reactions, one frame per attack in progress (see `resolveAttack`). */
  const afterSwingFrames: (() => void)[][] = [];
  /** The two hands' bookkeeping key: a hand uid is only unique within its own side (two captured hands, or the two
   *  sides' mid-fight grants `hg0`, can share one). */
  const handKey = (side: Side, uid: string): string => `${side}:${uid}`;
  // MID-FIGHT HAND GRANTS ARE SUMMONABLE (R-HAND-GRANT-SUMMON-01, owner 2026-10-23: "a minion added to hand CAN be
  // summoned that same fight"). Every MINION recorded in `handGrants` gets a combat hand entry here (base stats,
  // printed keywords; gilded / exact when the grant is), ordered after the starting hand. It is a candidate only
  // while it would FIT the real hand at settle: settle mints the fight's Rubies first, then walks `handGrants` in
  // order, each one taking a slot (spells too) until the cap. So grant `idx` fits while `idx < room - rubies`.
  type HandEntry = { uid: string; cardId: string; attack: number; health: number; keywords: Keyword[]; golden: boolean; grantIdx: number };
  const grantedHand = sideReset(() => (perSide<HandEntry[]>(() => [])));
  const handRoomAtStart = sideReset(() => (perSide<number>(() => 0)));
  for (const side of ['player', 'enemy'] as const) {
    const st = stateOf(side);
    handRoomAtStart[side] = Math.max(0, st.handRoom ?? 10 - (st.handMinions?.length ?? 0) - (st.handSpellIds?.length ?? 0));
  }
  const grantFits = (side: Side, idx: number): boolean =>
    idx < handRoomAtStart[side] - rubyGrants[side].n - rubyGrantIds[side].length - rubyMintCount[side];
  /** The side's combat hand: the starting hand, then the mid-fight minion grants that still fit. */
  const handPool = (side: Side): NonNullable<CombatSideState['handMinions']> => {
    const start = stateOf(side).handMinions ?? [];
    const granted = grantedHand[side];
    if (granted.length === 0) return start;
    const fit = granted.filter((e) => grantFits(side, e.grantIdx));
    return fit.length === 0 ? start : [...start, ...fit];
  };
  /** Record a hand grant (settle lands it, capped) and, when it is a minion that fits, enter it into the combat hand.
   *  Returns the combat uid it was entered under (rides the `toHand` event), or undefined. */
  const recordHandGrant = (side: Side, cardId: string): string | undefined => {
    const idx = handGrants[side].length;
    handGrants[side].push(cardId);
    const def = cards[cardId];
    if (!def || def.spell || def.ruby || !grantFits(side, idx)) return undefined;
    const uid = handGrantUid(idx);
    const st = grantedHandStats(side, def);
    grantedHand[side].push({ uid, cardId, attack: st.attack, health: st.health, keywords: [...def.keywords], golden: false, grantIdx: idx });
    return uid;
  };
  /** The stats a granted minion holds AS A HAND CARD right now: the printed stats plus every BAKED run-wide buff,
   *  the same derivation settle conjures it with (`conjuredStats`: the per-card run enchant, the Undead / Beast /
   *  Attachment buy-time auras, read LIVE so a gain earlier this fight counts). The FOLDED auras (the Undead Aura,
   *  this fight's per-card stacks) are not in a hand card's stats; they land when it is summoned (`handFold`).
   *  Both sides read their own run (a recorded board carries all of these). Owner 2026-10-23: "a new card would get
   *  its printed stats plus any potential aura/run-wide buffs". */
  const grantedHandStats = (side: Side, def: CardDef): { attack: number; health: number } => {
    const st = stateOf(side);
    const runTribes = st.cardTribes?.[def.id] ?? [];
    const isT = (t: Tribe): boolean => defIsTribe(def, t) || runTribes.includes(t);
    const cb = st.cardBuffs?.[def.id];
    let attack = def.attack + (cb?.attack ?? 0);
    let health = def.health + (cb?.health ?? 0);
    if (isT('undead')) attack += undeadAura[side].buyAtk;
    if (isT('beast')) { attack += beastAtkAuraFor[side]; health += beastHpAuraFor[side]; }
    if (def.keywords.includes('M')) { attack += magneticAuraFor[side].attack; health += magneticAuraFor[side].health; }
    return { attack, health };
  };
  const grantedEntry = (side: Side, idx: number): HandEntry | undefined => grantedHand[side].find((e) => e.grantIdx === idx);
  const rubyBonusGain: Record<Side, { attack: number; health: number }> = sideReset(() => ({
    player: { attack: 0, health: 0 },
    enemy: { attack: 0, health: 0 },
  }));
  const boardBuffGain = sideReset(() => (perSide(zero))); // Rune of Overflow — permanent, carried back to the warband
  const tavernBuyGain = sideReset(() => (perSide(zero))); // Demon Horse — carried back to `tavernBuyBonus`
  // …and WHO raised it, by name (a rune or the body): the run's per-source shop-stat ledger (owner ask 2026-09-10).
  const tavernBuyGainSources = sideReset(() => (perSide<Record<string, { attack: number; health: number }>>(() => ({}))));
  const creditTavern = (side: Side, name: string, attack: number, health: number): void => {
    const cur = tavernBuyGainSources[side][name] ?? { attack: 0, health: 0 };
    tavernBuyGainSources[side][name] = { attack: cur.attack + attack, health: cur.health + health };
  }; // Set 2 — rubyBonus gained this combat (Veinbreaker), carried back
  const nextTurnSpellCopies = sideReset(() => (perSide(() => ({ n: 0 })))); // Set 2 — Scalefeather Echoes: next-turn first-spell copies, carried back
  const undeadBuyAtkGain: Record<Side, number> = sideReset(() => ({ player: 0, enemy: 0 })); // permanent Undead buy-time attack from this combat (Karthus)
  const beastExtraGain: Record<Side, { hunt: number; ritual: number }> = sideReset(() => ({ // Elderhorn refired in combat —
    player: { hunt: 0, ritual: 0 }, // both sides read live for the rest of the fight; player half carries back
    enemy: { hunt: 0, ritual: 0 },
  }));
  const undeadAuraGain = sideReset(() => (perSide(zero))); // permanent Undead aura (attack+health) from this combat (Watcher's Lantern)
  // Set 3 design pass: Starform growth banked this fight, per source (the Starform is a Shop token: settle applies it).
  const starformGain = sideReset(() => (perSide<{ source: string; attack: number; health: number }[]>(() => [])));
  const bankStarform = (side: Side, attack: number, health: number, source: string): void => {
    if (attack <= 0 && health <= 0) return;
    const row = starformGain[side].find((g) => g.source === source);
    if (row) { row.attack += attack; row.health += health; } else starformGain[side].push({ source, attack, health });
  };
  const impBuffGain = sideReset(() => (perSide(zero))); // permanent Imp buff from this combat (Imp King / Brood Avenge)
  const rightmostSlotGain = sideReset(() => (perSide(zero))); // permanent right-most Shop-slot buff (Right Hand Hank's Echo)
  const magneticBuffGain = sideReset(() => (perSide(zero))); // permanent Attachment enchant from this combat (Chorus Engine)
  const fodderBuffGain = sideReset(() => (perSide(zero))); // permanent run-wide Fodder enchant from this combat (Bane via Ryme)
  const cardBuffGains = sideReset(() => (perSide<{ cardId: string; attack: number; health: number }[]>(() => []))); // run-wide card-type buffs (Grave Knit)
  const fodderGrants: Record<Side, number> = sideReset(() => ({ player: 0, enemy: 0 })); // Fodder queued into the next tavern (Burial Imp's Deathrattle)
  const fodderSchedule = sideReset(() => (perSide<number[]>(() => []))); // Fodder queued across the next several shops (Pit Supplier's Avenge)
  const maxGoldGain: Record<Side, number> = sideReset(() => ({ player: 0, enemy: 0 })); // permanent max-Gold gain (Soulsman's Avenge)
  const bonusGoldGain: Record<Side, number> = sideReset(() => ({ player: 0, enemy: 0 })); // one-time Gold granted into the next shop (Bounty Bot's Slaughter)
  const buffCounts = new Map<string, number>(); // # of stat-grants per minion this combat (Tara → Taragosa ascend)
  const freeRollGrants: Record<Side, number> = sideReset(() => ({ player: 0, enemy: 0 })); // free shop rerolls banked from combat (Gryphon's on-damaged)
  const attachmentShopGrants: Record<Side, number> = sideReset(() => ({ player: 0, enemy: 0 })); // Moe: shops that must contain a guaranteed Magnetic offer, banked from combat
  // Running spell tally per side for in-combat casts (Taragosa's Growth). The player side is seeded from
  // the run's spellsCast so Guel's grant scales correctly; `playerCombatSpells` is the delta carried back.
  // Both sides seed from their own run (R-SYMMETRY-01: the enemy's used to start at 0, so a served Guel/Taragosa
  // read the wrong tally).
  const spellTotals: Record<Side, number> = sideReset(() => ({ player: playerState.spellsCast, enemy: enemyState.spellsCast ?? 0 }));
  const combatSpells: Record<Side, number> = sideReset(() => ({ player: 0, enemy: 0 })); // spells a side cast THIS combat → added to the run's spellsCast at settle
  // SHOP spells this turn, LIVE (Cinderchef, R-CINDERCHEF-01): seeded from each side's recruit-turn count, bumped by
  // every Shop-pool spell (R-SHOPSPELL-01) that resolves mid-fight, so "cast this turn" includes the fight so far.
  const shopSpellsLive: Record<Side, number> = sideReset(() => ({ player: playerState.shopSpellsThisTurn ?? 0, enemy: enemyState.shopSpellsThisTurn ?? 0 }));
  /** Escalating-spell improvement earned this fight (Quil casting Front to Back). Live for the REST of the
   *  fight — a second cast grants the improved value — and the player's half carries back at settle. */
  const spellEscalationGain: Record<Side, { attack: number; health: number }> =sideReset(() => (
    { player: { attack: 0, health: 0 }, enemy: { attack: 0, health: 0 } }));
  /** Discover spells cast mid-fight (Quil / Sporebat / a taught Pup) — the modal can't open here, so the
   *  cast carries back and settle queues the real pick. Per side, like every hand channel. */
  const discoverCasts = sideReset(() => (perSide<string[]>(() => [])));
  /** Shop-buff spells cast mid-fight → a one-time NEXT-shop buff (the run's `nextShopBuff` channel). */
  const nextShopBuffGain = sideReset(() => (perSide(zero)));
  /** Extra combat casts each side has been granted (Runebloom Matriarch). 0 = a Shop Spell resolves once.
   *  Locked in at Start of Combat, so losing the granter mid-fight does not retract it — the same contract
   *  every other Start-of-Combat mode installs. Read by `castInCombat` via `spellCastRepsFor`. */
  // ANCIENT OF WAR × Hunch (owner 2026-09-30): "Shop Spells cast an additional time in combat" seeds this same channel
  // for the whole fight (Runebloom Matriarch's grant, from the hero), so every `castInCombat` caster reads it.
  const spellCastExtra: Record<Side, number> = sideReset(() => ({
    player: Math.max(0, modsFor('player').ancientSpellCastExtra ?? 0),
    enemy: Math.max(0, modsFor('enemy').ancientSpellCastExtra ?? 0),
  }));
  /** Rune of the Crucible: the bodies sacrificed at Start of Combat, per side, captured as EXACT copies (owner
   *  2026-12-03, R-RUNE-CRUCIBLE-EXACT-01: "It should summon exact copies of the minions destroyed") — the
   *  `exactCopyBody` capture The Reclaimer uses, so a Gem Carver keeps its Rubies, a copied Echo stays, and every
   *  tally rides along. It used to keep only stats / keywords / gilding, and the copy lost the rest. Summoned when
   *  that side's LAST minion dies — see the wipe check in `killOrReborn`. Emptied on use, so a side can only be
   *  brought back once per fight. */
  const crucibleBank: Record<Side, { board: BoardMinion; live: ExactCopyLive }[]> =sideReset(() => (
    { player: [], enemy: [] }));
  /** Rune of the Second Litter: has the once-per-combat copy already fired, per side? */
  const secondLitterUsed: Record<Side, boolean> = sideReset(() => ({ player: false, enemy: false }));
  // ── Set 3 batch 2 (2026-09-16), tranche C ──
  /** Rune of the Final Gate: every friendly Undead that REALLY died this combat (printed body: cardId + golden),
   *  in death order, per side. A Rise / Rebirth death whose body came back is not a corpse and is not recorded;
   *  one whose return overflowed IS (it stayed dead). Read once, when the side's board becomes empty. */
  const finalGateGraves: Record<Side, { cardId: string; golden: boolean }[]> = sideReset(() => ({ player: [], enemy: [] }));
  /** Rune of the Final Gate: has this side's once-per-combat gate already opened? */
  const finalGateUsed: Record<Side, boolean> = sideReset(() => ({ player: false, enemy: false }));
  /** Rune of Dreamed Graves: has this side's first hand-summon already taken its Rebirth? */
  const dreamedGravesUsed: Record<Side, boolean> = sideReset(() => ({ player: false, enemy: false }));
  /** The NEXT body this side places came FROM THE HAND (a Spirit hand-summon, Rope Wrangler's Echo). Set by the
   *  two hand-summon ctx paths, consumed by `placeSummon` — success or overflow — so it can never leak onto an
   *  unrelated summon. */
  const pendingHandSummon: Record<Side, boolean> = sideReset(() => ({ player: false, enemy: false }));
  // SET 3 UNDEAD RUNES (owner review 2026-11-23): their per-fight state, declared this early because the ctx Aura
  // verbs (Requiem) and the Spear Warden death count (Night Watch) read it. The handlers live under "SET 3 UNDEAD RUNES".
  /** Requiem: Aura rises it has paid on this fight, per side (bounded by the side's `requiemLeft`). */
  const requiemPaid: Record<Side, number> = sideReset(() => ({ player: 0, enemy: 0 }));
  /** Grave Tithe: friendly Rises this fight, per side (the 3rd one pays). */
  const graveTitheRises: Record<Side, number> = sideReset(() => ({ player: 0, enemy: 0 }));
  /** Second Burial: uids of the bodies that have Risen this fight (either side; a uid is unique to its side). */
  const secondBurialRose = new Set<string>();
  /** Night Watch: the Spear Wardens it summoned, whose death-count bonus counts twice. */
  const nightWatchUids = new Set<string>();
  /** REBIRTH's Ward restore: uids whose Ward BROKE this combat. A Warded body that dies has, in practice, lost
   *  its Ward first — and the owner's example ("a Warded 50/50 dies and comes back a Warded 50/50") wants it
   *  back, so the return restores a Ward the body carried at any point this fight. */
  const wardBroken = new Set<string>();
  /** RESILIENT WARD's twin of `wardBroken`: uids whose Resilient layer was stripped this combat, so a Rebirth return
   *  (the FULL body) comes back with the Resilient Ward it carried. */
  const resilientBroken = new Set<string>();
  /** RISE KEEPS THE BOARD CARD'S STACKS (owner 2026-10-12, R-RISE-06): "rise rises a 'fresh copy' of something, but
   *  that is a combat only thing. the recruit phase would still have the original copy with all its stacks." The
   *  ORIGINAL body's per-instance carry-back fields, frozen at the moment of its FIRST Rise (before the reset). Every
   *  per-instance carry-back in `carryBacksFor` reads a risen body through this snapshot, so the board card keeps
   *  what the original had when it died (pre-fight stacks + growth it earned before dying), and nothing the risen
   *  fresh copy accrues or resets flows home. Keyed by combat uid (a Rise keeps the uid). The one deliberate
   *  exception is Rune of the Second Wind, whose "+2/+2 permanently" is ABOUT the Rise and is added here
   *  (R-SET3RUNE-08). Declared early so a ctx closure (`grantCopiedEcho`) can read it at any point of the fight. */
  const riseCarry = new Map<string, {
    summonBonus: number;
    hpGrantBonus?: number;
    spellProgress?: number;
    buffCount: number;
    permaGain?: { attack: number; health: number };
    permaRuby?: { attack: number; health: number };
    permaRows?: { label: string; attack: number; health: number }[];
    permaGifts?: { label: string; attack: number; health: number }[];
    engraved: boolean;
  }>();
  /** R-ENGRAVE-05 (owner ruling 2026-11-03): the ledger label an Engraved body's kept combat gain carries home, the
   *  SAME label the Shop would give that gain, so Engraved never re-types a buff. A Ruby is 'Ruby'; a gain made while a
   *  named spell resolves is that spell's (Growth stays Growth); a gain from a body is that body's name (the Shop's
   *  `nameOf(self)`); a labelled grant ('Anvil', a rune's name) keeps its label. 'Engraved' only when nothing names it. */
  function engravedLabelOf(source: string | undefined, ruby: true | undefined): string {
    if (ruby) return 'Ruby';
    const spellId = ctx.castingSpellId;
    if (spellId !== undefined) { const sp = cards[spellId]; if (sp) return sp.name; }
    if (!source) return 'Engraved';
    const body = boards.player.find((m) => m.uid === source) ?? boards.enemy.find((m) => m.uid === source);
    return body ? body.name : source;
  }
  /** TRANSCENDANT's live adjacency aura: the living Transcendant beside `target` when `target` is a Dragon, else
   *  undefined. Read at the moment of a gain (stats in `ctx.buff`, keywords in `scanEngravedKeywords`), which is what
   *  makes "while alive and adjacent" literally true. */
  function transcendantBeside(target: Minion): Minion | undefined {
    const side = boards[target.side];
    const i = side.indexOf(target);
    if (i < 0) return undefined;
    // `isTribeOf`, not a bare tribe compare — an all-tribes body (Paragon, Lab Experiment) IS a Dragon
    // for every other Dragon check in the engine, so it must be one here too (owner 2026-08-17).
    if (!isTribeOf(target, 'dragon', cards)) return undefined;
    for (const nb of [side[i - 1], side[i + 1]]) {
      if (nb && !nb.dead && nb.health > 0 && nb.cardId === 'd2_transcendence') return nb;
    }
    return undefined;
  }
  /** ENGRAVED KEYWORDS (owner 2026-10-21, R-ENGRAVE-03): record every carryable keyword a run-board body GAINED this
   *  fight while it was Engraved. Only the PRIMARY body counts: a body that has Risen is a fresh combat-only copy
   *  (`riseCarry`, R-RISE-06), so nothing it gains reaches the board card; a summon without the run card's `sourceUid`
   *  is never looked at. A keyword the body already had when the fight opened is not a gain (no duplicate), and one it
   *  was seen holding while NOT Engraved is folded into its baseline, so a later Engrave does not retro-keep it.
   *  Idempotent: a recorded keyword is never recorded twice, and losing a keyword never removes the record.
   *  REGAINS (owner 2026-10-21): a TEMPORARY baseline keyword the body is seen without is marked lost; holding it again
   *  later is a gain like any other. A PERMANENT baseline keyword (`engraveKwPerm`) never counts, lost and regained or
   *  not: the card already keeps it. */
  function scanEngravedKeywords(): void {
    for (const side of SIDES) {
      const start = engraveKwStart[side];
      if (start.size === 0) continue;
      const gained = engraveKwGained[side];
      for (const m of boards[side]) {
        const su = m.sourceUid;
        if (su === undefined || riseCarry.has(m.uid)) continue;
        const base = start.get(su);
        if (!base) continue;
        const perm = engraveKwPerm[side].get(su);
        let lost = engraveKwLost[side].get(su);
        for (const k of base) {
          if (perm?.has(k) || m.keywords.includes(k)) continue;
          if (!lost) { lost = new Set(); engraveKwLost[side].set(su, lost); }
          lost.add(k);
        }
        let engraved: boolean | undefined;
        for (const k of m.keywords) {
          if (!ENGRAVE_KEEPS_KEYWORDS.has(k) || perm?.has(k)) continue;
          if (k === 'T' && wardTauntOwned.has(m.uid)) continue; // Black Ice's Ward-Taunt is a state, not a gained keyword
          if (base.has(k) && !lost?.has(k)) continue;
          const got = gained.get(su);
          if (got && got.includes(k)) continue;
          engraved ??= m.keywords.includes('EG') || transcendantBeside(m) !== undefined;
          if (!engraved) { base.add(k); lost?.delete(k); continue; }
          if (got) got.push(k); else gained.set(su, [k]);
        }
      }
    }
  }
  /** ANCIENTS (Warden's Fortune / Genesis): the cardId of each Ward that BROKE this fight, per side — recorded only
   *  for a side whose mods carry `ancientTrackWardBreaks`, so every other fight's result stays byte-identical. */
  const wardBreakLog: Record<Side, string[]> = sideReset(() => ({ player: [], enemy: [] }));
  /** CINDY × ANCIENT OF WAR (R-ANCCINDY-03): the run uids of the Engraved bodies the Start-of-Combat gild Gilded. Per
   *  member (a reserve that steps in starts its own), carried home as `ancientGildKept`. */
  const gildKeptLog: Record<Side, string[]> = sideReset(() => ({ player: [], enemy: [] }));
  /** ANCIENT OF GENESIS × Warden: the run's break window, copied in so the ONE counter continues here and pays the
   *  copy the moment the Nth Ward breaks (real-time, not at settle). */
  const wardWindow: Record<Side, string[]> = sideReset(() => ({
    player: [...(modsFor('player').ancientWardCopy?.window ?? [])],
    enemy: [...(modsFor('enemy').ancientWardCopy?.window ?? [])],
  }));
  /** ANCIENTS × Lord of the Risen: the combat uids of the bodies Undying marked (matched by `sourceUid` against
   *  `ancientUndying.uids` once the boards exist), the ones whose Death regain is spent, and each body's tinted
   *  Rise look (War's red, Death's regained blue), read by `snapshot` and stamped on the `reborn` / `keyword` events. */
  const undyingUids = new Set<string>();
  const undyingRegained = new Set<string>();
  const riseTint = new Map<string, RiseTint>();
  /** How many times each body has spent a Rise this fight. "Did it die and rise during this exchange?" compares this
   *  before and after, rather than reading `rebornAvailable` flipping to false: a body that REGAINS Rise the moment
   *  it returns (Risen x Death, the Deathtouched Apple) holds Rise again afterwards, and would read as never dying. */
  const riseSerial = new Map<string, number>();
  const risesOf = (m: Minion): number => riseSerial.get(m.uid) ?? 0;
  /** ANCIENTS (Risen's Fortune / Time): friendly Rises and friendly summons this fight, per side — counted only for
   *  a side whose mods ask (`ancientCountRises` / `ancientCountSummons`), so every other result is byte-identical. */
  const riseLog: Record<Side, number> = sideReset(() => ({ player: 0, enemy: 0 }));
  const summonLog: Record<Side, number> = sideReset(() => ({ player: 0, enemy: 0 }));
  /** ANCIENT OF WAR × Albus: the side-wide hero-Pummel tally (seeded LIFETIME, like the keyword) and its
   *  once-per-combat latch. Only read for a side whose mods carry `ancientPummel`. */
  const ancientPummelDealt: Record<Side, number> = sideReset(() => ({
    player: modsFor('player').ancientPummel?.dealt ?? modsFor('player').ancientPummelCopy?.dealt ?? modsFor('player').ancientPummelCharge?.dealt ?? modsFor('player').ancientFlash?.pummel?.dealt ?? 0,
    enemy: modsFor('enemy').ancientPummel?.dealt ?? modsFor('enemy').ancientPummelCopy?.dealt ?? modsFor('enemy').ancientPummelCharge?.dealt ?? modsFor('enemy').ancientFlash?.pummel?.dealt ?? 0,
  }));
  const ancientPummelPaid: Record<Side, boolean> = sideReset(() => ({ player: false, enemy: false }));
  /** ANCIENT PASS 2: payouts made this fight by a capped repeating hero Pummel (Gorr's once a turn, Flash's twice). */
  const ancientPummelPays: Record<Side, number> = sideReset(() => ({ player: 0, enemy: 0 }));
  /** `ancientPummelCharge`'s own payout count this fight (its cap is `perCombat`, default 1). */
  const ancientPummelChargePaid: Record<Side, number> = sideReset(() => ({ player: 0, enemy: 0 }));
  /** WARM-UP (Set 2 batch): the side-wide Pummel (180) tally (seeded LIFETIME from the run) and its payouts this fight (max 2). */
  const warmUpDealt: Record<Side, number> = sideReset(() => ({ player: modsFor('player').runeWarmUpDealt ?? 0, enemy: modsFor('enemy').runeWarmUpDealt ?? 0 }));
  /** Season 1 Golden Handshake: improves so far this game, per side. */
  const handshakeImproves: Record<Side, number> = sideReset(() => ({ player: modsFor('player').season1HandshakeImproves ?? 0, enemy: modsFor('enemy').season1HandshakeImproves ?? 0 }));
  const warmUpPaid: Record<Side, number> = sideReset(() => ({ player: 0, enemy: 0 }));

  /** ANCIENT OF DEATH × Hunch: the spell improvement this fight's Avenges granted, per side (carried back). */
  const ancientSpellImproved: Record<Side, { attack: number; health: number }> = sideReset(() => ({ player: { attack: 0, health: 0 }, enemy: { attack: 0, health: 0 } }));
  /** ANCIENT OF WAR × Frantic Frank: Clearance stacks this fight's hero Avenge gained, per side. */
  const clearanceStacksGained: Record<Side, number> = sideReset(() => ({ player: 0, enemy: 0 }));
  /** ANCIENT OF DEATH × Nadja: max-Gold Avenge fires this fight, per side (carried back, paid at settle). */
  const maxGoldAvengeFires: Record<Side, number> = sideReset(() => ({ player: 0, enemy: 0 }));
  // ── ANCIENTS, the 2026-11-10 batch C (Underdweller, Gorun, Mimic). All per side, off `modsFor`. ──
  /** ANCIENT OF WAR × Underdweller: every true death this fight (both sides), as the body stood when it died. One log:
   *  whichever side asked for it carries it home. Never reset by a tag-in (it is the whole fight's record). */
  const ancientGraveLog: (Omit<AncientGrave, 'own'> & { side: Side })[] = [];
  /** ANCIENT OF TIME × Underdweller: the first true death on the OTHER side, per claiming side. */
  const firstFoeDeath: Record<Side, { cardId: string; uid: string } | undefined> = sideReset(() => ({ player: undefined, enemy: undefined }));
  /** ANCIENT OF FORTUNE × Gorun: friendly attacks counted this fight, per side (added to the carried-in tick). */
  const ancientAttackCount: Record<Side, number> = sideReset(() => ({ player: 0, enemy: 0 }));
  /** ANCIENT OF BONDS × Gorun: the Blade Mastery grant the side's previous attacker earned (0 = none yet). */
  const bladeBondsCarry: Record<Side, number> = sideReset(() => ({ player: 0, enemy: 0 }));
  /** Wolvie (Echo): one-shot buffs queued for the next tribe minion each side summons (FIFO). */
  const nextSummonBuffs: Record<Side, { tribe: Tribe; attack: number; health: number; sourceUid?: string }[]> = sideReset(() => ({ player: [], enemy: [] }));
  /** Wolvie's Echoes STACK onto the NEXT matching summon (owner 2026-08-12): four queued Echoes all land on the
   *  next Beast summoned, then the queue is spent — they are still for the next summon ONLY, just summed. Called
   *  from BOTH the normal summon chokepoint AND the Rise re-slot — a Rise re-enters play as a summon (owner
   *  ruling 2026-07-13), so it is "the next Beast you summon" too. */
  function applyNextSummonBuff(minion: Minion, side: Side): void {
    if (minion.dead || nextSummonBuffs[side].length === 0) return;
    const matches = (b: { tribe: Tribe }): boolean =>
      minion.tribe === b.tribe || minion.tribe2 === b.tribe || (!!minion.universalTribe || !!cards[minion.cardId]?.universalTribe);
    let a = 0, h = 0;
    let sourceUid: string | undefined;
    for (const b of nextSummonBuffs[side]) if (matches(b)) { a += b.attack; h += b.health; sourceUid ??= b.sourceUid; }
    if (a === 0 && h === 0) return;
    nextSummonBuffs[side] = nextSummonBuffs[side].filter((b) => !matches(b)); // spent on this one body
    // Attributed to the FIRST Wolvie that queued (stacked Echoes stay ONE summed buff — the log shape is
    // unchanged), so the replay streams the beast tendril from that fallen Wolvie's slot instead of nothing.
    ctx.buff(minion, a, h, sourceUid ?? 'Wolvie');
  }
  /** Rune of Beastial Swarm: the current per-Beast-death buff amount, per side (grows via Avenge(2); the player
   *  side's final value carries back into the run). Seeded from the run-persisted level (default 2). */
  const beastialLevel: Record<Side, number> = sideReset(() => ({
    player: playerState.questMods?.beastialSwarmLevel ?? 2,
    enemy: enemyState.questMods?.beastialSwarmLevel ?? 2,
  }));
  const beastialStart = { player: beastialLevel.player, enemy: beastialLevel.enemy };
  /** Rune of Beastial Swarm: the running total each side's Beasts were given this fight. A Rebirth body that was dead
   *  while a payout landed (its own death's, at least) is owed the difference on its return (R-DEATH-RETURN-01). */
  const beastialGiven: Record<Side, number> = sideReset(() => ({ player: 0, enemy: 0 }));
  /** Rune of Packcraft (owner rework 2026-09-23): the current per-summon grant, per side — starts at the run's
   *  persisted level (default the printed +2/+1), grows by that base step on every friendly summon, and the
   *  player side's grown value carries back. `PACKCRAFT_BASE` mirrors `PACKCRAFT_STEP` in @game/sim state
   *  (core cannot import sim); the reducer seeds an ungrown run with the same numbers. */
  const PACKCRAFT_BASE = { attack: 2, health: 1 } as const;
  const packcraftLevel: Record<Side, { attack: number; health: number }> = sideReset(() => ({
    player: { ...(playerState.questMods?.packcraftLevel ?? PACKCRAFT_BASE) },
    enemy: { ...(enemyState.questMods?.packcraftLevel ?? PACKCRAFT_BASE) },
  }));
  const packcraftStart = { player: { ...packcraftLevel.player }, enemy: { ...packcraftLevel.enemy } };
  /** Rossler's Charming: Wards granted this combat, per side (spent on a GRANT, never on a body already Warded). */
  const charmingFired: Record<Side, number> = sideReset(() => ({ player: 0, enemy: 0 }));
  /** Rune of Dragonscale: Ward grants still owed this combat, per side. */
  const runeDragonscaleLeft: Record<Side, number> = sideReset(() => ({
    player: playerState.questMods.runeDragonscale ?? 0,
    enemy: enemyState.questMods.runeDragonscale ?? 0,
  }));
  // Economy battlecries Ryme re-fired in combat (Fodder / Gold / shop / gain-minion) — can't run in pure combat,
  // so they're recorded here and replayed through their real recruit factory at settle (full RunState access).
  // Since R-REALTIME-03 (owner 2026-09-26) only the SHOP-ONLY Shouts land here (`SHOP_ONLY_SHOUTS`); `uid` is the
  // re-fired body's run-board card, so the settle replay acts AS that card (its slot, its per-instance fields).
  const deferredBattlecries = sideReset(() => (perSide<{ cardId: string; golden: boolean; uid?: string }[]>(() => [])));
  /** Run-state grants Shouts made LIVE this fight (R-REALTIME-03) — see `ShoutCarry`. */
  const shoutCarry = sideReset(() => (perSide<ShoutCarry>(() => ({}))));
  // RUNE OF SEQUENCING (2026-11-14): each side's sequence, seeded from the run's (`QuestCombatMods.runeSequence`) so a
  // sequence started in the Shop continues here; advanced by `sequencingCombat`, written home through `shoutCarry`.
  // WIZENED GEMS (2026-11-23): each side's running count of Shop spells, seeded from the run's so a count started in the
  // Shop continues here; advanced by `wizenedGemsCombat`, written home through `shoutCarry`.
  const wizenedTick: Record<Side, number> = sideReset(() => ({ player: modsFor('player').runeWizenedGemsTick ?? 0, enemy: modsFor('enemy').runeWizenedGemsTick ?? 0 }));
  let wizenedPaying = false;
  const runeSeq = sideReset(() => ({ player: [...(modsFor('player').runeSequence ?? [])], enemy: [...(modsFor('enemy').runeSequence ?? [])] }));
  /** Set 3 Dragon runes (Basic): Rune of Deep Breaths' Dragon swings used, and Rune of Ember Inheritance's once-per-fight latch. */
  const deepBreathsUsed: Record<Side, number> = sideReset(() => ({ player: 0, enemy: 0 }));
  const emberInheritanceUsed: Record<Side, boolean> = sideReset(() => ({ player: false, enemy: false }));
  /** Squirl Scout's snowball, live: the side's run value, grown by every combat re-fire this fight. */
  const scoutBuff: Record<Side, number> = sideReset(() => ({ player: playerState.squirlScoutBuff ?? 0, enemy: enemyState.squirlScoutBuff ?? 0 }));
  /** Orchestral improves, live: the side's run count, grown by every combat Shout that improves them. */
  const orchestralLive: Record<Side, number> = sideReset(() => ({ player: playerState.orchestralImproves ?? 0, enemy: enemyState.orchestralImproves ?? 0 }));
  // Declared up here (not beside the functions that use them, further down) because a Start-of-Combat cast can
  // already reach them: a Star Crash / Ruby cast in the Start-of-Combat pass read them before their `let`/`const`
  // line ran and threw (a temporal-dead-zone crash the mirror test found, 2026-10-13).
  /** Rune of the Gem Star: Rubies already credited this fight, per side (see `runeRubyCastCombat`). */
  const gemStarUsed: Record<Side, number> = sideReset(() => ({ player: 0, enemy: 0 }));
  /** Rune of the Haunted Hand (Set 3 hybrid, 2026-11-23): hand gains already paid this fight, per side (see `hauntedHandCombat`). */
  const hauntedHandUsed: Record<Side, number> = sideReset(() => ({ player: 0, enemy: 0 }));
  /** Rune of the Meteor Storm's re-entrancy latch (see `runeMeteorStorm`). */
  let meteorEchoing = false;

  /**
   * AURAS — run-wide buffs that follow a player minion EVERYWHERE: the warband + shop (folded into the
   * recruit card view) and every combat body (start, summon, Reborn, resummon). Two storage styles feed them:
   *   • aggregate bonuses — the **Undead Aura** (Lantern of Souls' +A/+H, plus the buy-time Attack from
   *     Deathswarmer / Forsaken Weaver / Karthus) and the **Imp Aura** (Fodder Feeder / Ritualist / Bane);
   *   • per-card enchants in `cardBuffs` — the **Fodder Aura** (Ritualist / Bane / Staff of Guel) and the
   *     **Eternal Knight** card-type enchant.
   *
   * `fromBase` distinguishes a body built from BASE card stats (a summon or a Reborn — nothing baked in) from
   * one built off the run board (combat start, resummon — the buy-time Attack + prior per-card enchant are
   * already folded into its stats, so they must NOT be re-added). The stacks banked THIS fight (`cardBuffGains`)
   * apply to every fresh body regardless. To DECLARE a new aggregate aura, add an entry to `AURAS`; per-card
   * enchants flow automatically from `cardBuffs`.
   */
  const isUndeadMinion = (m: Minion): boolean =>
    m.tribe === 'undead' || m.tribe2 === 'undead' || !!m.universalTribe;

  // The Imp Aura is PER-SIDE (unlike the other aggregate auras, which are the player's run state). The player's
  // seeds from run state (impAtkBonus/impHpBonus); each side's in-combat imp-buffers (Imp King / Brood Matron via
  // `grantImpBuff`) then accrue onto their OWN side, so Imps summoned LATER inherit the gain — for both sides.
  // Fixes: enemy Imps spawning at 1/1 (enemy had no aura), and a later-summoned player Imp missing an earlier buff.
  const impAura: Record<Side, { attack: number; health: number }> = sideReset(() => ({
    player: { attack: playerState.impAtk, health: playerState.impHp },
    enemy: { attack: enemyState.impAtk, health: enemyState.impHp },
  }));

  // Bleed (Bloodbinder): at Start of Combat the bleeder MARKS a fixed set of enemies (chosen once, in `armBleed`);
  // then every `everyN` attack swings made this fight (either side), it deals its current Attack (golden ×2) to
  // those SAME marked enemies that are still alive. `globalAttacks` counts every swing; `procBleed` fires the hit.
  const bleeders: { minion: Minion; everyN: number; marked: Minion[] }[] = [];
  let globalAttacks = 0;

  // The Undead Aura is side-scoped for the same reason: an enemy Karthus / Deathswarmer / Watcher grants its
  // Undead aura IN COMBAT (via grantUndeadBuyAtk / grantUndeadAura), and Undead the enemy summons/Reborns after
  // must inherit it — just like the player's. `buyAtk` is the Attack slice baked at buy time (player) or accrued
  // in-combat (enemy), re-added only to a from-base body; `attack`/`health` (Lantern) apply to all Undead.
  const undeadAura: Record<Side, { attack: number; health: number; buyAtk: number }> = sideReset(() => ({
    player: { attack: playerState.undeadAtk, health: playerState.undeadHp, buyAtk: playerState.undeadBuyAtk },
    enemy: { attack: enemyState.undeadAtk, health: enemyState.undeadHp, buyAtk: enemyState.undeadBuyAtk },
  }));
  // RUNE OF THE SOUL FURNACE (Set 3 design pass, 2026-09-27): the Undead Aura also gives Health = ceil(Aura Attack / 2)
  // per copy. The run keeps the term inside `undeadHealthBonus`, so the fight is SEEDED with it (inside `undeadHp`);
  // `furnaceHp` records that slice so a mid-fight Aura Attack rise re-derives it live (`resyncSoulFurnace`). The live
  // delta is never carried back: the run re-derives its own term from the carried-back Attack at settle.
  const furnaceCopies = (side: Side): number => (modsFor(side).runeSoulFurnace ? flagCopiesOf(side, 'runeSoulFurnace') : 0);
  const furnaceHp: Record<Side, number> = sideReset(() => ({
    player: soulFurnaceHealth(undeadAura.player.attack + undeadAura.player.buyAtk, furnaceCopies('player')),
    enemy: soulFurnaceHealth(undeadAura.enemy.attack + undeadAura.enemy.buyAtk, furnaceCopies('enemy')),
  }));

  // RUNE OF UNITY (Set 3 design pass tranche 5): the bodies Unity made "every type" on each side (their `universalTribe`
  // is Unity's, not printed), and the bodies it already handed the Undead Aura to (never twice in one fight).
  const unityGranted: Record<Side, Set<Minion>> = sideReset(() => ({ player: new Set(), enemy: new Set() }));
  const unityAuraGiven = new Set<Minion>();

  // Attachment/Magnetic aura (Scrap Herald / Banksly welds), PER SIDE — a served enemy carries its own captured
  // value, so enemy from-base Magnetics (summoned/Reborn) get it too, just like Beasts.
  const magneticAuraFor: Record<Side, { attack: number; health: number }> = sideReset(() => ({
    player: { attack: playerState.magneticAtk, health: playerState.magneticHp },
    enemy: { attack: enemyState.magneticAtk, health: enemyState.magneticHp },
  }));

  // Each aura yields the +atk/+hp it grants a given minion (0/0 = doesn't apply). `bakedAtk` is the slice of
  // Attack already folded into run-board stats at buy time (re-added only to a from-base body). The Imp Aura is
  // handled separately (side-scoped, above) so it applies to both sides.
  const AURAS: { label: string; grant: (m: Minion) => { attack: number; health: number; bakedAtk?: number; bakedHp?: number } }[] = [
    {
      // Squirl Scout — run-wide Beast Attack aura, all baked at buy time (no combat-gained slice), so it's
      // re-added only to from-base bodies (summoned/Reborn Beasts); starting Beasts already carry it.
      label: 'Beast Aura',
      grant: (m) =>
        m.tribe === 'beast' || m.tribe2 === 'beast' || m.universalTribe
          ? { attack: 0, health: 0, bakedAtk: beastAtkAuraFor[m.side], bakedHp: beastHpAuraFor[m.side] }
          : { attack: 0, health: 0 },
    },
    {
      // Scrap Herald — run-wide Attachment/Magnetic aura (+atk AND +hp), all baked at buy, so it's re-added
      // only to from-base bodies (summoned/Reborn Magnetics); starting Magnetics already carry it. Per-side.
      label: 'Attachment Aura',
      grant: (m) =>
        m.keywords.includes('M')
          ? { attack: 0, health: 0, bakedAtk: magneticAuraFor[m.side].attack, bakedHp: magneticAuraFor[m.side].health }
          : { attack: 0, health: 0 },
    },
  ];

  const applyAuras = (m: Minion, fromBase: boolean): void => {
    // Imp Aura is SIDE-SCOPED, so it applies to both sides' Imps — an enemy Imp King's buff reaches enemy Imps
    // summoned later, exactly like the player's. BAKED, like the Beast/Attachment auras: the shop writes it into a
    // run-board Imp's stored stats (`buffImpsRunWide`, the recruit summon, the post-combat carry-back), so it is
    // re-added only to a from-base body (summon / Reborn). Re-adding it to a starting Imp paid it twice (bug
    // 2026-09-30: a 4/4 board Imp under a +3/+3 aura entered combat at 7/7).
    if (fromBase && cards[m.cardId]?.imp) {
      const ia = impAura[m.side];
      if (ia.attack > 0) m.attack = Math.max(0, m.attack + ia.attack);
      if (ia.health > 0) { m.health += ia.health; m.maxHealth += ia.health; }
    }
    // Undead Aura is side-scoped too: apply each side's Undead aura to its Undead. The `buyAtk` slice is baked at
    // buy time, so it's re-added only to a from-base body (summoned/Reborn); the attack/health (Lantern) apply to all.
    if (isUndeadMinion(m)) {
      const ua = undeadAura[m.side];
      const a = ua.attack + (fromBase ? ua.buyAtk : 0);
      if (a > 0) m.attack = Math.max(0, m.attack + a);
      if (ua.health > 0) { m.health += ua.health; m.maxHealth += ua.health; }
    } else if (grimToastDwarf(m)) {
      // RUNE OF THE GRIM TOAST (Set 3 design pass): a NON-Undead Dwarf gets the whole Undead Aura. The buy channel is
      // never baked into a Dwarf, so it applies to every body, not only a from-base one.
      const ua = undeadAura[m.side];
      const a = ua.attack + ua.buyAtk;
      if (a > 0) m.attack = Math.max(0, m.attack + a);
      if (ua.health > 0) { m.health += ua.health; m.maxHealth += ua.health; }
    }
    // Beast / Attachment auras: baked into starting stats at buy time, so re-added only to a from-base body.
    // Both are per-side — a served enemy carries its own captured aura value (`beastAtkAuraFor` / `magneticAuraFor`),
    // so enemy from-base Beasts / Magnetics (summons / Reborn) inherit it, just like the player's.
    for (const aura of AURAS) {
      const g = aura.grant(m);
      const a = g.attack + (fromBase ? g.bakedAtk ?? 0 : 0);
      const h = g.health + (fromBase ? g.bakedHp ?? 0 : 0);
      if (a > 0) m.attack = Math.max(0, m.attack + a);
      if (h > 0) { m.health += h; m.maxHealth += h; }
    }
    // Per-card run enchant (Fodder Aura + Eternal Knight). The side's prior-run total is authoritative in its
    // `cardBuffs` (a served board carries its owner's); failing that, the minion's own buff breakdown (keyed under
    // the card's name) carries it inline — so a captured Eternal Knight re-gains its enchant when it Rises (built
    // from base). The stacks banked THIS fight (`cardBuffGains`) fold onto either side's bodies (R-SYMMETRY-01).
    const def = cards[m.cardId];
    const run = fromBase ? stateOf(m.side).cardBuffs?.[m.cardId] : undefined;
    // The inline fallback is what THIS body already wore, so a Gilded body's doubling is inside it.
    const prior = run ?? (fromBase && def ? m.buffs?.find((b) => b.source === def.name) : undefined);
    const x = enchantMul(def, m.golden);
    const priorX = run ? x : 1;
    const gain = cardBuffGains[m.side].find((c) => c.cardId === m.cardId);
    const a = (prior?.attack ?? 0) * priorX + (gain?.attack ?? 0) * x;
    const h = (prior?.health ?? 0) * priorX + (gain?.health ?? 0) * x;
    if (a > 0) m.attack = Math.max(0, m.attack + a);
    if (h > 0) { m.health += h; m.maxHealth += h; }
  };

  // A resummon (The Reclaimer) copies the minion's START-of-combat body, which ALREADY carries the live
  // auras + its prior per-card enchant (they were folded in before the copy was taken). So it only needs the
  // per-card stacks banked LATER this fight (e.g. its own destroy + other Eternal Knight deaths) re-applied.
  const applyCombatGains = (m: Minion): void => {
    const gain = cardBuffGains[m.side].find((c) => c.cardId === m.cardId); // either side (R-SYMMETRY-01)
    if (!gain) return;
    const x = enchantMul(cards[m.cardId], m.golden);
    if (gain.attack > 0) m.attack = Math.max(0, m.attack + gain.attack * x);
    if (gain.health > 0) { m.health += gain.health * x; m.maxHealth += gain.health * x; }
  };

  const startCount: Record<Side, number> = { player: player.length, enemy: enemy.length };
  // The first side's board mints its uids first (the `firstSide` tie-break; `player` by default, as always).
  const boards: Record<Side, Minion[]> = { player: [], enemy: [] };
  for (const s of SIDES) boards[s] = (s === 'player' ? player : enemy).map((b) => instantiate(b, s, cards, mkUid));
  // Fold the run-wide auras into BOTH sides' starting minions (already baked → live part only). It used to run
  // for the player only, so a served board's Undead fought without its owner's Lantern aura (R-SYMMETRY-01).
  for (const s of SIDES) for (const m of boards[s]) applyAuras(m, false);
  for (const s of SIDES) syncUnityCombat(s, true); // Rune of Unity: the starting boards, before Start of Combat (the `initial` snapshot shows it)
  // ENGRAVED KEYWORDS: the baseline every later keyword is measured against (see `engraveKwStart`). Taken here, once the
  // starting bodies carry everything the Shop gave them, before any Start of Combat effect can grant one.
  for (const s of SIDES) for (const m of boards[s]) if (m.sourceUid !== undefined) engraveKwStart[s].set(m.sourceUid, new Set(m.keywords));
  // The PERMANENT part comes from the INPUT boards (before the Shop's next-combat banks are stamped on): the run card's
  // own keywords, minus the ones it marks temporary (`tempKeywords`).
  for (const s of SIDES) {
    if (engraveKwStart[s].size === 0) continue;
    for (const b of inputBoards[s]) {
      if (b.sourceUid === undefined) continue;
      const temp = b.tempKeywords;
      const own = b.keywords ?? cards[b.cardId]?.keywords ?? [];
      engraveKwPerm[s].set(b.sourceUid, new Set(temp?.length ? own.filter((k) => !temp.includes(k)) : own));
    }
  }
  if (engraveKwStart.player.size > 0 || engraveKwStart.enemy.size > 0) engraveKwScan = scanEngravedKeywords;
  // ANCIENTS × Lord of the Risen: find the Undying bodies (the run card's uid rides in as `sourceUid`). War's Rise on
  // them is RED (Death's BLUE) from the first frame (the `initial` snapshot reads `riseTint`).
  for (const side of SIDES) {
    const u = modsFor(side).ancientUndying;
    if (!u) continue;
    for (const m of boards[side]) {
      if (!m.sourceUid || !u.uids.includes(m.sourceUid)) continue;
      undyingUids.add(m.uid);
      if (u.war && m.rebornAvailable) riseTint.set(m.uid, 'red');
      else if (u.regainRise && m.rebornAvailable) riseTint.set(m.uid, 'blue'); // Death: blue from the first frame too
    }
  }

  // Persistent tribe buffs (Grim's Deathrattle): registered when it fires, then applied to every matching
  // friend summoned for the *rest of combat*. Side-scoped; multiple Grims stack.
  const tribeAuras: { side: Side; tribe: Tribe | 'any'; attack: number; health: number; source: string }[] = [];

  // Player-side Deathrattle firings this combat — feeds Grim's "+1/+1 per Deathrattle this game" tally
  // (added to the run-wide base passed in), and is carried back to accumulate the run-wide count.
  const deathrattlesFired: Record<Side, number> = sideReset(() => ({ player: 0, enemy: 0 }));
  // Grave Contract / Last Rites: their "first Echo each combat fires extra" bonus is a one-shot per fight —
  // this flips true the first time a player Echo actually triggers so the bonus is spent exactly once.
  // These "first each combat" one-shots are now PER SIDE (a served enemy runs its own quest/rune doublers):
  // `firstEchoDone`/`firstRallyDone`/`firstSlaughterDone` gate the "first Echo/Rally/Slaughter each combat fires
  // extra" bonuses; `pitDone` gates Pit Without End's once-per-fight summon.
  const resonantEcho = new Map<Minion, number>(); // NEXUS: see `noteResonantEcho`
  const firstEchoDone: Record<Side, boolean> = sideReset(() => ({ player: false, enemy: false }));
  // ANCIENT OF DEATH × Soren: the uid of the body Reclaim is destroying at this moment (read by `playerEchoExtras`).
  let reclaimEchoUid: string | undefined;
  // Player Rally (on-attack) triggers this combat — the `rally` quest objective.
  const ralliesFired: Record<Side, number> = sideReset(() => ({ player: 0, enemy: 0 }));
  const firstRallyDone: Record<Side, boolean> = sideReset(() => ({ player: false, enemy: false }));
  // Imps the player summoned this combat — the `summonImp` objective.
  const impsSummoned: Record<Side, number> = sideReset(() => ({ player: 0, enemy: 0 }));
  const pitDone: Record<Side, boolean> = sideReset(() => ({ player: false, enemy: false }));
  /** Rune of Finality's own once-per-fight latch — separate from `pitDone` so holding both runes pays both. */
  const finalityDone: Record<Side, boolean> = sideReset(() => ({ player: false, enemy: false }));
  /** Rune of the Wild Hunt's escalating per-attack Health grant, per side. */
  // Seeded from each side's run context — the Wild Hunt's growth is PERMANENT across combats (owner fix
  // 2026-08-01), so the fight opens where the last one left off.
  const wildHuntGrown: Record<Side, number> = sideReset(() => ({ player: playerState.wildHuntGrown ?? 0, enemy: enemyState.wildHuntGrown ?? 0 }));
  /** Friendly minions summoned this combat — the Remains' threshold and Reinvestment's settle-time multiplier. */
  const summonCount: Record<Side, number> = sideReset(() => ({ player: 0, enemy: 0 }));
  /** Per-side count of combat summons so far (this one included), read by Rune of the Zoo to scale Beardsley. */
  const summonOrdinal: Record<Side, number> = sideReset(() => ({ player: 0, enemy: 0 }));
  const firstSlaughterDone: Record<Side, boolean> = sideReset(() => ({ player: false, enemy: false }));

  // Enemy-side deaths this combat — Cassen's Collision banks these toward its 5-kill payoff (carried back).
  let enemyDeaths = 0;
  // Flash: the IDENTITY of the first and last enemy body you put down, not just how many. Recorded at both
  // enemy-death sites so a Rise's real death counts exactly like an ordinary one.
  // Per KILLER side: `kills.player` = enemy bodies the player put down; `kills.enemy` the mirror.
  const kills: Record<Side, { first?: string; last?: string }> = sideReset(() => ({ player: {}, enemy: {} }));
  // Rune of the Deathtouched Apple: 2 re-arms per COMBAT per side. A budget rather than a flag because
  // re-granting Rise on a Rise is otherwise unbounded — each return would arm the next forever.
  // 2 uses per copy held (boolean-flag family, owner 2026-08-27).
  const appleBudget: Record<Side, { left: number } | null> = sideReset(() => ({
    player: modsFor('player').runeDeathtouchedApple ? { left: 2 * flagCopiesOf('player', 'runeDeathtouchedApple') } : null,
    enemy: modsFor('enemy').runeDeathtouchedApple ? { left: 2 * flagCopiesOf('enemy', 'runeDeathtouchedApple') } : null,
  }));
  const appleUsesFor = (side: Side): { left: number } | null => appleBudget[side];
  const flashPickFor: Record<Side, QuestCombatMods['flashPick']> = sideReset(() => ({ player: playerState.questMods?.flashPick, enemy: enemyState.questMods?.flashPick }));
  // Rune of the Wishbone on Flash: the claim grants TWO copies (owner ruling 2026-08-19 — "2 copies of the
  // minion for either choice"). The mark itself is unchanged; what doubles is the payout, which is the only
  // thing about this power that CAN double — arming a mark twice is the same mark.
  const flashCopiesFor: Record<Side, number> = sideReset(() => ({
    player: Math.max(1, playerState.questMods?.flashCopies ?? 1),
    enemy: Math.max(1, enemyState.questMods?.flashCopies ?? 1),
  }));
  const flashDone: Record<Side, boolean> = sideReset(() => ({ player: false, enemy: false }));
  /** ANCIENT PASS 2 × Gorun × Death: Attack gifts made this fight (capped by `ancientDeathGivesAttack.left`). */
  const deathGivesUsed: Record<Side, number> = sideReset(() => ({ player: 0, enemy: 0 }));
  /** ROSSLER × ANCIENT OF DEATH: enemy-death Attack gifts made this fight (capped by `ancientRosslerFoeDeath.perCombat`). */
  const rosslerFoeGives: Record<Side, number> = sideReset(() => ({ player: 0, enemy: 0 }));
  /** ANCIENTS × Flash: the body each kill copies (its stats / keywords / Gilded as it died, for Bonds' exact copy),
   *  the last one per side, and the kill count (Death pays on the 2nd). */
  type FlashBody = { cardId: string; attack: number; health: number; keywords: Keyword[]; golden: boolean };
  const flashBodyOf = (m: Minion): FlashBody =>
    ({ cardId: m.cardId, attack: Math.max(0, m.attack), health: Math.max(1, m.maxHealth ?? m.health), keywords: [...m.keywords], golden: !!m.golden });
  const lastKillBody: Record<Side, FlashBody | undefined> = sideReset(() => ({ player: undefined, enemy: undefined }));
  const killCount: Record<Side, number> = sideReset(() => ({ player: 0, enemy: 0 }));
  /** ONE Flash copy to hand (a live `toHand`). Under Ancient of Bonds the grant's index rides `ShoutCarry.handExact`,
   *  so settle lands it as an EXACT copy of `body` rather than the printed card. A spell / Ruby is never copied. */
  /** ANCIENT PASS 2 × Flash × Fortune: the hand-grant indices of this fight's CLAIMED (First or Last) copies. */
  const flashClaimIdx: Record<Side, number[]> = sideReset(() => ({ player: [], enemy: [] }));
  function flashToHand(side: Side, body: FlashBody, sourceUid?: string, claim = false): void {
    const def = cards[body.cardId];
    if (!def || def.spell || def.ruby) return;
    const idx = handGrants[side].length;
    ctx.grantToHand(body.cardId, side, sourceUid);
    if (claim && handGrants[side].length > idx) {
      const fl = modsFor(side).ancientFlash;
      if (fl?.gildOnLoss) flashClaimIdx[side].push(idx);
      // ANCIENT OF TIME × Flash (ancient pass 2, owner 2026-11-16): "minions granted from first or last grant its stats to
      // a random friendly minion." The copy's stats (the printed card: a plain copy) go to one random living friendly
      // body right then, PERMANENTLY (`permaGain`, settle carries it home), on its own beat.
      if (fl?.claimStats && (def.attack > 0 || def.health > 0)) {
        const band = boards[side].filter((m) => !m.dead && m.health > 0);
        if (band.length > 0) {
          const heir = band[grantRngFor(side).int(band.length)]!;
          nextStep();
          ctx.buffForGood(heir, def.attack, def.health, fl.label); // booked home under its giver's own name (R-PERMA-LABEL-01)
        }
      }
    }
    if (modsFor(side).ancientFlash?.exact && handGrants[side].length > idx) {
      (shoutCarry[side].handExact ??= []).push({ idx, attack: body.attack, health: body.health, keywords: [...body.keywords], golden: body.golden });
      // The combat hand entry is the same exact copy settle lands (R-HAND-GRANT-SUMMON-01).
      const e = grantedEntry(side, idx);
      if (e) Object.assign(e, { attack: body.attack, health: body.health, keywords: [...body.keywords], golden: body.golden });
    }
  }
  /** A body of the victim's side died: the OTHER side put it down. */
  const noteKill = (victim: Minion): void => {
    const { cardId, uid } = victim;
    const killer: Side = victim.side === 'player' ? 'enemy' : 'player';
    const k = kills[killer];
    k.first ??= cardId;
    k.last = cardId;
    const body = flashBodyOf(victim);
    lastKillBody[killer] = body;
    killCount[killer] += 1;
    // FIRST is knowable the instant it happens, so it flies to hand right then. LAST cannot be known until the
    // fight ends — it is granted at the final step below, still inside the replay so it animates the same way.
    // (The enemy side's claim is a silent carry-back — see the symmetric carry-back note at the top.)
    if (flashPickFor[killer] === 'first' && !flashDone[killer]) {
      flashDone[killer] = true;
      for (let i = 0; i < flashCopiesFor[killer]; i++) flashToHand(killer, body, uid, true);
    }
    // ANCIENT OF DEATH × Flash (owner 2026-10-09): "Also get a copy of the 2nd minion that dies." The 2nd enemy minion
    // this side kills, while First or Last is armed (it is an addition to that claim), live.
    if (killCount[killer] === 2 && flashPickFor[killer] && modsFor(killer).ancientFlash?.second) { ancientProc(killer); flashToHand(killer, body, uid); } // FLASH × DEATH fires (R-FX-ANCIENT-PROC-01)
  };

  // ── Combat-phase quest tallies (carried back via playerQuestTally) ──────────────────────────────────────
  // Player attacks / mid-combat summons / enemy slaughters, each with a by-tribe breakdown (the acting or
  // summoned minion's tribe(s); universal-tribe minions count for every tribe). Beast quest objectives read
  // these post-combat. The Echo (Deathrattle) objective reuses `playerDeathrattles`.
  const mkQuestTally = () => ({
    attack: 0, summonCombat: 0, slaughter: 0, slaughterKeyword: 0,
    attackByTribe: {} as Partial<Record<Tribe, number>>,
    summonCombatByTribe: {} as Partial<Record<Tribe, number>>,
    slaughterByTribe: {} as Partial<Record<Tribe, number>>,
    statGainByTribe: {} as Partial<Record<Tribe, number>>,
  });
  const questTallies = sideReset(() => (perSide(mkQuestTally)));
  const ALL_TRIBES: Tribe[] = ['beast', 'dragon', 'undead', 'mech', 'demon'];
  const tribesFor = (m: Minion): Tribe[] => {
    if (m.universalTribe) return ALL_TRIBES; // counts as every tribe (like the run-wide auras)
    return [m.tribe, m.tribe2].filter((t): t is Tribe => !!t && t !== 'neutral');
  };
  // Per-tick timeline (step-tagged) so the UI can LIVE-TICK quest progress during the replay — one entry per
  // objective increment. `tribes` lets the panel narrow ("…with Beasts"); an entry with step ≤ the replay's
  // current step is "already counted". Deathrattle (Echo) entries carry no tribe (the Echo objective is
  // tribe-agnostic). Carried back via `CombatResult.playerQuestEvents`.
  type QuestEventKind = 'attack' | 'summonCombat' | 'slaughter' | 'slaughterKeyword' | 'deathrattle' | 'friendlyDeath' | 'rally' | 'summonImp';
  const questEventsFor = sideReset(() => (perSide<{ step: number; kind: QuestEventKind; tribes: Tribe[] }[]>(() => [])));
  // ── Mid-combat quest completion (either side, R-SYMMETRY-01) ─────────────────────────────────────────────
  // Active combat-objective quests threaded in via `pendingQuests`. As their tally climbs, the moment one crosses
  // its threshold we (a) fold its reward's ONGOING combat mods into that side's `questMods` — so effects like
  // Feeding Line trigger for the REST of this fight (Start-of-Combat mods, already applied, stay no-ops) — and
  // (b) emit a `questComplete` event so the UI lights the node on that beat. The actual completion + reward grant
  // still settles in the reducer; this only makes the in-fight activation live. `checkPendingQuests(side)` is
  // called after every objective tally bump; firing is one-shot per quest. Per side since 2026-10-13: an enemy
  // board that carries its own pending quests (a recorded snapshot, a live Versus opponent) completes them too.
  const pendingFor: Record<Side, { def: PendingCombatQuest; fired: boolean }[]> = sideReset(() => ({
    player: (playerState.pendingQuests ?? []).map((p) => ({ def: p, fired: false })),
    enemy: (enemyState.pendingQuests ?? []).map((p) => ({ def: p, fired: false })),
  }));
  const pendingCount = (p: PendingCombatQuest, side: Side): number => {
    const qt = questTallies[side];
    switch (p.event) {
      case 'attack': return p.tribe ? (qt.attackByTribe[p.tribe] ?? 0) : qt.attack;
      case 'summonCombat': case 'summon': return p.tribe ? (qt.summonCombatByTribe[p.tribe] ?? 0) : qt.summonCombat;
      case 'slaughter': return p.tribe ? (qt.slaughterByTribe[p.tribe] ?? 0) : qt.slaughter;
      case 'slaughterKeyword': return qt.slaughterKeyword;
      case 'deathrattle': return deathrattlesFired[side];
      case 'rally': return ralliesFired[side];
      case 'summonImp': return impsSummoned[side];
      default: return 0; // friendlyDeath / tribeStats / compound / recruit objectives: settle-time only (no mid-combat proc)
    }
  };
  const checkPendingQuests = (side: Side): void => {
    const pending = pendingFor[side];
    if (pending.length === 0) return;
    for (const p of pending) {
      if (p.fired || p.def.progress + pendingCount(p.def, side) < p.def.count) continue;
      p.fired = true;
      if (p.def.mods) Object.assign(stateOf(side).questMods, p.def.mods); // activate ongoing combat effects from here on
      emit({ type: 'questComplete', questId: p.def.questId, side });
      // Fly the reward card to hand as a live VISUAL only — a bare `toHand` event, NOT `ctx.grantToHand` (which
      // would also record it in the hand grants). The reducer grants the reward for real at settle
      // (`applyQuestReward`), so emitting here would otherwise double it.
      if (p.def.rewardCardId) emit({ type: 'toHand', cardId: p.def.rewardCardId, side });
    }
  };
  const bumpQuestTally = (kind: 'attack' | 'summonCombat' | 'slaughter', m: Minion, side: Side): void => {
    const tribes = tribesFor(m);
    const tally = questTallies[side];
    tally[kind] += 1;
    const by = kind === 'attack' ? tally.attackByTribe : kind === 'summonCombat' ? tally.summonCombatByTribe : tally.slaughterByTribe;
    for (const t of tribes) by[t] = (by[t] ?? 0) + 1;
    questEventsFor[side].push({ step: stepN, kind, tribes });
    // Pack Mentality: a Beast summoned in combat ticks the aura toward its next step; on each step, grow the live
    // Beast aura + buff EVERY living Beast immediately (matching "wherever they are"), then carry the gain +
    // leftover progress back to the run at settle. The just-summoned Beast is already on the board, so it's
    // included in the buff. Either side (R-SYMMETRY-01).
    const beastScale = beastScaleFor[side];
    if (kind === 'summonCombat' && beastScale && tribes.includes('beast')) {
      beastScaleProgress[side] += 1;
      while (beastScaleProgress[side] >= beastScale.per) {
        beastScaleProgress[side] -= beastScale.per;
        beastAtkAuraFor[side] += beastScale.stepAttack;
        beastHpAuraFor[side] += beastScale.stepHealth;
        beastBuyAtkGain[side] += beastScale.stepAttack;
        beastBuyHpGain[side] += beastScale.stepHealth;
        for (const b of boards[side]) if (!b.dead && b.health > 0 && isBeast(b)) ctx.buff(b, beastScale.stepAttack, beastScale.stepHealth, 'Pack Mentality');
      }
    }
    checkPendingQuests(side);
  };
  // --- QUEST, THE MINION KEYWORD (2026-11-25; not the run quests above) ---
  // `minionQuestLive` = the bodies still counting: a Quest minion that STARTED the fight on its side's board with an
  // unfinished Quest (armed below, after the boards are built). A body leaves the set for good the moment it dies
  // (owner ruling: a Quest minion that dies stops tracking combat tasks for the rest of the fight, and what it
  // counted is kept), so a Rise / Rebirth return does not track, and a copy or a summon never enters it. Both sides,
  // one code path (R-SYMMETRY-01). `minionQuestTracked` keeps every body that ever counted, for the carry-back.
  const minionQuestLive = new Set<Minion>();
  const minionQuestTracked: Minion[] = [];
  function armMinionQuest(m: Minion): void {
    const q = minionQuestDefOf(cards[m.cardId], m);
    if (m.minionQuestProgress === undefined || m.minionQuestDone || !q) return;
    // Already full coming in (it filled at End of Turn, after the Shop closed): nothing left to count. Its reward is
    // due at the next Shop; an `evolve` the run has not applied yet happens here, before the first attack.
    if (m.minionQuestProgress >= q.goal.count) { if (q.reward.kind === 'evolve') queueAscension(m, q.reward.into); return; }
    minionQuestLive.add(m);
    minionQuestTracked.push(m);
  }
  /** Count `n` of `kind` for `side`'s live Quest minions. `subject` = the minion the thing happened to (the summoned
   *  body), for the goal's tribe; `only` = the one body a personal goal belongs to (`damageDealt`, `buffed`). Every
   *  tick logs the body's absolute counter; the tick that fills the goal logs `minionQuestComplete` once and, for an
   *  `evolve` reward, queues the transform on the shared ascension queue (it lands at the next clean beat). Every
   *  other reward is paid by the run at the start of the next Shop, from the counter carried back. O(board). */
  function tickMinionQuests(side: Side, kind: MinionQuestGoal['kind'], n: number, subject?: Minion, only?: Minion): void {
    if (minionQuestLive.size === 0 || n <= 0) return;
    for (const m of boards[side]) {
      if (!minionQuestLive.has(m) || (only && m !== only)) continue;
      const q = minionQuestDefOf(cards[m.cardId], m);
      if (!q || q.goal.kind !== kind) continue;
      const want = minionQuestTribe(q.goal, m.minionQuestTribe);
      if (subject && want !== undefined && (want === false || !isTribeOf(subject, want, cards))) continue;
      m.minionQuestProgress = (m.minionQuestProgress ?? 0) + n;
      emit({ type: 'minionQuestProgress', target: m.uid, progress: m.minionQuestProgress });
      if (m.minionQuestProgress < q.goal.count) continue;
      minionQuestLive.delete(m);
      m.minionQuestDone = true;
      emit({ type: 'minionQuestComplete', target: m.uid, side, reward: q.reward.kind });
      if (q.reward.kind === 'evolve') queueAscension(m, q.reward.into);
    }
  }
  /** A body died (a Rise or Rebirth death too). Its own Quest stops counting for this fight, except Fable's (owner
   *  2026-12-26: his fight goals count for the whole fight). Then the death itself counts for its side's goals. */
  function endMinionQuest(m: Minion): void {
    if (minionQuestLive.size === 0) return;
    if (!minionQuestDefOf(cards[m.cardId], m)?.countsWhenDead) minionQuestLive.delete(m);
    tickMinionQuests(m.side, 'friendDeath', 1);
    tickMinionQuests(m.side === 'player' ? 'enemy' : 'player', 'enemyDeath', 1);
  }
  // QUEST (minion keyword), "get N Rubies" (R-MINIONQUEST-RUBIES-01, owner 2026-12-03: "That is our standard is real
  // time updating"): a Ruby won mid-fight counts on its own signal, the `onGetRuby` every combat Ruby path raises right
  // after its `toHand` (Rikk's Rally, Gemline's Avenge, a re-fired "get N Rubies" Shout, a random Ruby, a Gem Sage's
  // duplicate). The tally moves on that Ruby's beat; the settle's real mint holds the count so it is never made twice.
  bus.on('onGetRuby', (payload) => { tickMinionQuests((payload as { side: Side }).side, 'rubies', 1); });

  // Deathrattle triggers (Echo objective + Grim tally) — increment + record for the live-tick timeline.
  const bumpDeathrattles = (n: number, side: Side): void => {
    if (n <= 0) return;
    deathrattlesFired[side] += n;
    tickMinionQuests(side, 'echo', n); // QUEST (minion keyword): "trigger N Echoes" (Fable)
    for (let i = 0; i < n; i++) questEventsFor[side].push({ step: stepN, kind: 'deathrattle', tribes: [] });
    if (duosMeters[side].length > 0) tickDuosMeters(side, 'echo', n);
    checkPendingQuests(side);
  };
  // Rally (on-attack) triggers — the `rally` objective + live-tick timeline. Each fire (base + doubler
  // re-fires) counts one Rally trigger, matching the Shout/Echo convention.
  const bumpRally = (n: number, side: Side, rallier?: Minion): void => {
    if (n <= 0) return;
    // RUNE OF CALL AND ANSWER (Set 3 design pass): each Rally fire of a friendly SPIRIT pays the left-most hand minion.
    if (rallier && modsFor(side).runeCallAndAnswer && isTribeOf(rallier, 'spirit', cards)) for (let i = 0; i < n; i++) callAndAnswer(side, rallier.uid);
    ralliesFired[side] += n;
    tickMinionQuests(side, 'rally', n); // QUEST (minion keyword): "trigger N Rallies"
    for (let i = 0; i < n; i++) questEventsFor[side].push({ step: stepN, kind: 'rally', tribes: [] });
    // RUNE OF THE HERDING HORN: every Rally banks a free Shop refresh, carried back at settle. Hooked HERE
    // rather than at each Rally site so it counts exactly what the `rally` quest objective counts — every
    // fire, doubler re-fires included — instead of drifting from the game's own definition of "a Rally".
    if (modsFor(side).runeHerdingHorn) { fireTrigger('runeHerdingHorn', side); ctx.grantFreeRolls(n, side); }
    checkPendingQuests(side);
  };
  // The Red Trail: a Slaughter-KEYWORD trigger — a player minion with an on-kill effect felling an enemy. One per
  // kill (the primary trigger; doubler re-fires aren't counted). Tribe-agnostic.
  const bumpSlaughterKeyword = (side: Side): void => {
    questTallies[side].slaughterKeyword += 1;
    questEventsFor[side].push({ step: stepN, kind: 'slaughterKeyword', tribes: [] });
    checkPendingQuests(side);
  };
  const isBeast = (m: Minion): boolean => m.tribe === 'beast' || m.tribe2 === 'beast' || !!m.universalTribe;
  const isDemon = (m: Minion): boolean => m.tribe === 'demon' || m.tribe2 === 'demon' || !!m.universalTribe;

  // Blood Trail: each side's leftmost living minion, captured at Start of Combat, "gains Slaughter: get a random
  // Beast" for this fight — each enemy it kills conjures a random Beast to hand (via ctx.grantRandomMinion).
  const bloodTrailMinion: Record<Side, Minion | undefined> = sideReset(() => ({ player: undefined, enemy: undefined }));

  /** The triggers `m` carries beyond its printed card (copied Echoes, Shop / rune grafts), deduped `{ on, do }` pairs,
   *  for the snapshot's `grantedTriggers` (display-only: the portrait medallion). Seed stacks and the Auctioneer's Rally
   *  have their own snapshot fields. Printed effects are shared references from the CardDef, so identity tells them apart. */
  const grantedTriggersOf = (m: Minion): { grantedTriggers?: { on: EffectDef['on']; do: EffectDef['do'] }[] } => {
    const printed = cards[m.cardId]?.effects;
    if (!printed || m.effects === printed) return {};
    let out: { on: EffectDef['on']; do: EffectDef['do'] }[] | undefined;
    for (const e of m.effects) {
      if (printed.includes(e)) continue;
      if (e.do === 'rallyTriggerOwnShout' || (e.do === 'deathrattleSummon' && e.params?.seed === true)) continue;
      if (out?.some((g) => g.on === e.on && g.do === e.do)) continue;
      (out ??= []).push({ on: e.on, do: e.do });
    }
    return out ? { grantedTriggers: out } : {};
  };
  /** The granted summon Echoes `m` carries beyond its print (a Runic Beetle graft, a copied summon Echo), one per graft,
   *  for the combat card's text (R-TEXT-GRANTED-ECHO-01). Same identity rule as `grantedTriggersOf`; Seed stacks excluded. */
  const grantedEchoSummonsOf = (m: Minion): { grantedEchoSummons?: GrantedEchoSummon[] } => {
    const printed = cards[m.cardId]?.effects;
    if (!printed || m.effects === printed) return {};
    let out: GrantedEchoSummon[] | undefined;
    for (const e of m.effects) {
      if (printed.includes(e)) continue;
      const g = grantedEchoSummonOf(e, !!m.golden);
      if (g) (out ??= []).push(g);
    }
    return out ? { grantedEchoSummons: out } : {};
  };
  const snapshot = (m: Minion): MinionSnapshot => ({
    uid: m.uid,
    cardId: m.cardId,
    name: m.name,
    tribe: m.tribe,
    ...(addedSecondTribe(m, cards) ? { tribe2: m.tribe2 } : {}), // a folded added tribe (Rune of Drakko)
    attack: m.attack,
    health: m.health,
    keywords: [...m.keywords],
    golden: m.golden,
    summonBonus: m.summonBonus,
    eotBonus: m.eotBonus,
    chosenOption: m.chosenOption, // Choose One: display-only, so the combat card prints the branch it became
    rallySpreadAtk: m.rallySpreadAtk, // Sunmane: the live escalating rally value, for the card text
    ...(m.effects.some((e) => e.do === 'rallyTriggerOwnShout') ? { grantedRallyShout: true as const } : {}), // Auctioneer × War: print the granted Rally
    ...(seedEchoCount(m.effects) > 0 ? { seedEchoes: seedEchoCount(m.effects) } : {}), // Seed (Set 3): the granted Drake Pup Echo stacks
    ...grantedTriggersOf(m), // granted triggers beyond the print, for the portrait medallion (R-MEDAL-GRANTED-01)
    ...grantedEchoSummonsOf(m), // granted summon Echoes beyond the print, for the combat card text (R-TEXT-GRANTED-ECHO-01)
    ...(riseTint.has(m.uid) && m.keywords.includes('R') ? { riseTint: riseTint.get(m.uid) } : {}), // Risen × War / Death: the tinted Rise look
    ...(m.sourceUid && modsFor(m.side).duosLinks?.some((l) => l.uid === m.sourceUid) ? { linked: true as const } : {}), // Cindy × Bonds: "Linked"
    taughtSpellId: m.taughtSpellId, // Mage-Pup: display-only, so the combat card names the spell it cast
    sellBonus: m.sellBonus,
    eotTick: m.eotTick,
    whisperTick: m.whisperTick, // Hatcher: its Whisper's tier, for the live combat text
    overflowBonus: m.overflowBonus,
    hpGrantBonus: m.hpGrantBonus,
    ascendProgress: m.ascendProgress,
    // QUEST (minion keyword): the counter, the paid mark and the rolled type, for the live combat text.
    ...(m.minionQuestProgress !== undefined ? { minionQuestProgress: m.minionQuestProgress } : {}),
    ...(m.minionQuestDone ? { minionQuestDone: true } : {}),
    ...(m.minionQuestTribe ? { minionQuestTribe: m.minionQuestTribe } : {}),
    ...(m.minionQuestRolled ? { minionQuestRolled: m.minionQuestRolled } : {}),
    ...(m.core ? { core: m.core } : {}), // Nexus's Core: its Pulse and Shards, for the live text
    spellProgress: m.spellProgress, // Guel: the live combat text reads his on-board spell tally
    spiritTally: m.spiritTally, // Set 3 Spirits: Forest Colossus's Start of Combat reads it; Keeper / Aspect print it
    damageDealt: m.damageDealt, // Pummel (Han Gover, Goldvein): the seeded lifetime damage tally (the replay counts this fight's hits on top)
    soldProgress: m.soldProgress, // Runic Archivist (display-only)
    boardFirstSpellId: m.boardFirstSpellId, // Spell Warden (display-only)

    buffs: m.buffs, // recruit-phase buff breakdown → the combat inspect panel (absent on summoned tokens)
  });

  // `pendingCountsLiving`: while a wave pass flushes its Demon-damage reactions, a body the pass left at <=0 but has
  // not killed yet is still on the board and still gets buffed (R-DEMON-DMG-DEATH-01, see `flushDemonReactions`).
  // An executed body is never living, even if a later gain lifted its Health (R-EXECUTE-04).
  const living = (side: Side): Minion[] => boards[side].filter((m) => !m.dead && !executed.has(m.uid) && (m.health > 0 || pendingCountsLiving));
  /** Set 3 rune batch 3: cast a Ruby on `n` DISTINCT random living friendly Kobolds (All-types bodies count) through
   *  `playRubyOn`, the one combat Ruby primitive, each Kobold its own source (the Gemstorm convention: a rune has no
   *  body). `permanent` = the Ruby carries back (Rune of Combatative Rubies). Fewer Kobolds = each gets one. */
  const rubyOnRandomKobolds = (side: Side, n: number, permanent: boolean): void => {
    const pool = living(side).filter((m) => isTribeOf(m, 'kobold', cards));
    for (let i = 0; i < n && pool.length > 0; i++) {
      const k = pool.splice(rng.int(pool.length), 1)[0]!;
      playRubyOn(ctx, k, k, 1, permanent);
    }
  };
  /** The room check every summon reads. A dying body — Rise or Rebirth included — holds NO slot while it is dead
   *  (owner ruling 2026-09-18, reversing the 2026-09-09 "a rising body holds its slot"): the Echo fires from the
   *  death and takes the freed room first, THEN the body attempts to return, and on a full board it is the RETURN
   *  that finds no room (an overflow; the body stays dead). So `occupied` is simply the living count. */
  const occupied = (side: Side): number => living(side).length;
  // Like `living`, but RETAINS a body already at ≤0 HP whose death is being DEFERRED across a multi-volley
  // Echo (Fel Spikes): it stays on the board until the spray's flush, so a later volley / re-fire re-hits the
  // SAME accumulating set instead of skipping a body volley 1 already dropped. Only differs from `living` while
  // an echo-defer scope is open — elsewhere no body sits at ≤0-not-dead, so it returns exactly `living`.
  const onBoard = (side: Side): Minion[] => boards[side].filter((m) => !m.dead);
  // Non-allocating count of living minions on a side. The main loop guard checks this twice per iteration
  // (up to ~600×/sim); using this instead of `living(side).length` avoids building a throwaway array each time.
  const countLiving = (side: Side): number => {
    let n = 0;
    for (const m of boards[side]) if (!m.dead && m.health > 0) n++;
    return n;
  };

  // Live spell power, PER SIDE: starts at the side's run value, then mid-combat grants (Gnasher's kills,
  // Bladesmith deaths) bump it IN PLACE via grantSpellPower — so Taragosa's Growth and any spell cast later this
  // fight read the gain in real time, not just at settle. `spellPowerGain` is the separate carry-back delta. Both
  // sides are live (R-SYMMETRY-01, 2026-10-13): the enemy's used to stay frozen at its served value all fight.
  const spellPower = { attack: playerState.spellPowerAtk, health: playerState.spellPowerHp };
  const enemySpellPower = { attack: enemyState.spellPowerAtk, health: enemyState.spellPowerHp };
  const spellPowerOf: Record<Side, { attack: number; health: number }> = { player: spellPower, enemy: enemySpellPower };

  // The SECOND side's grant stream (`firstSide` tie-break; the enemy by default): seeded off the fight RNG's opening
  // state, created lazily so a fight that never grants that side a random card allocates nothing. `rng.state()` is
  // a read — the main stream is not advanced by taking it. The first side's random hand grants draw from the fight
  // stream itself, as the player's always have, so a default fight is byte-identical; the mirror test relies on
  // the stream following the ROLE, not the label.
  const openingRngState = rng.state();
  let secondGrantRng: Rng | undefined;
  const grantRngFor = (side: Side): Rng => side === firstSide ? rng : (secondGrantRng ??= makeRng((openingRngState ^ 0x5a17c0de) | 0));

  // Sable's Soulbind re-entrancy guard — declared beside `ctx` because `ctx.buff` mirrors onto its partner by
  // calling itself. See the mirror block inside `buff`.
  let soulbindMirroring = false;
  let sharpening = false; // Sharpened (Cascades): its own Health grant never Sharpens again (see ctx.buff)
  let xeroxBondMirroring = false; // Xerox × Ancient of Bonds: the one-hop guard (see ctx.buff)
  let duosLinkMirroring = false; // Cindy × Ancient of Bonds: the one-hop guard (see ctx.buff)
  /** SUBJECT 1 (Season 1): `subjectGrantTarget` is the body the mirror is paying RIGHT NOW (claimed by that one `ctx.buff`
   *  call, so nothing nested inside it counts as the mirror); `subjectMirroring` is the one-hop guard. */
  let subjectGrantTarget: Minion | undefined;
  let subjectMirroring = false;
  const isSubjectMinion = (m: Minion): boolean => m.effects.some((e) => e.do === 'adjacentGainsOnly');
  /** ANCIENT OF BONDS: set while its own +Attack lands, so that grant can never trigger Bonds again. */
  let ancientBondsFiring = false;
  let ancientGildedBondsFiring = false; // Midas × Ancient of Bonds: its own grant never re-triggers it
  /** R-FX-ANCIENT-ORIGIN-01 (presentation only): the `from` the NEXT `ctx.buff` stamps on its event (claimed and cleared
   *  there). Set right before an Ancient's grant whose tendril starts at a body rather than the hero-power button. */
  let buffFromNext: string | undefined;
  /** The body an Ancient grant visibly starts from, per its mod's `origin`: the minion that set it off, or the recipient
   *  (a self-buff). Undefined = the hero-power button (no `from`). */
  const grantFrom = (origin: AncientGrantOriginMod | undefined, trigger: Minion | undefined, recipient: Minion): string | undefined =>
    origin === 'self' ? recipient.uid : origin === 'trigger' ? trigger?.uid : undefined;

  /**
   * "A card was added to your hand" — broadcast to the side's reactors (owner report 2026-08-29). Called from
   * `ctx.grantToHand`, `ctx.grantRubies` / `grantRandomRubies` and the random grants (`grantRandomSpell` /
   * `grantRandomMinion`, since R-REALTIME-03) — every way a card reaches a hand mid-fight.
   *
   * DEPTH-GUARDED even though nothing today needs it: no current `onGainCard` reactor grants a card, so the
   * chain cannot recurse — but this is a broadcast whose handlers run arbitrary effects, and the one that
   * eventually grants a card would otherwise loop forever with no symptom until it hung a fight. One level
   * is all the game means: a card arriving pays out, and whatever that payout grants does not pay out again.
   */
  let gainCardDepth = 0;
  function emitGainCard(cardId: string, side: Side): void {
    if (gainCardDepth > 0) return;
    gainCardDepth++;
    try {
      bus.emit('onGainCard', { cardId, side });
      // RUNE OF THE SATCHEL (Set 3 design pass): a card reached this side's hand → its living Dwarves +1/+1 per copy
      // (a combat buff, for the fight; the card's arrival at settle pays the Shop half on the board).
      if (modsFor(side).runeSatchel) {
        const dwarves = living(side).filter((m) => isTribeOf(m, 'dwarf', cards));
        if (dwarves.length > 0) {
          fireTrigger('runeSatchel', side);
          const n = flagCopiesOf(side, 'runeSatchel');
          for (const m of dwarves) ctx.buff(m, n, n, 'Satchel');
        }
      }
    } finally { gainCardDepth--; }
  }
  const ctx: CombatContext = {
    onGilded: (m) => goldenHandshakeCombat(m), // Golden Handshake (Set 2 batch): a factory's combat Gild
    rng,
    bus,
    boards,
    events,
    spellsThisTurn: playerState.spellsThisTurn,
    beastsPlayedThisTurn: playerState.beastsPlayed,
    spiritsPlayedThisTurn: playerState.spiritsPlayed,
    spellPower,
    enemySpellPower,
    spellPowerFor: (side) => spellPowerOf[side],
    sideOrder: SIDES,
    rubyBonusFor: (side) => {
      // Base (the run's Ruby strength at combat start) + everything gained SO FAR this fight — so a Rally
      // that buffs Rubies raises the very next in-combat Ruby play (owner rule 2026-08-02).
      const base = (side === 'player' ? playerState.rubyBonus : enemyState.rubyBonus) ?? { attack: 0, health: 0 };
      const live = rubyBonusGain[side];
      return { attack: base.attack + live.attack, health: base.health + live.health };
    },
    leftmostHandSpellFor: (side) => (side === 'player' ? playerState.handSpellIds : enemyState.handSpellIds)?.[0],
    handSpellsFor: (side) => (side === 'player' ? playerState.handSpellIds : enemyState.handSpellIds) ?? [],
    spellEscalationFor: (side) => {
      const base = (side === 'player' ? playerState : enemyState).spellEscalation ?? { attack: 0, health: 0 };
      const live = spellEscalationGain[side];
      return { attack: base.attack + live.attack, health: base.health + live.health };
    },
    grantSpellEscalation: (attack, health, side) => {
      spellEscalationGain[side].attack += attack;
      spellEscalationGain[side].health += health;
    },
    tierFor: (side) => (side === 'player' ? playerState : enemyState).tier,
    rubiesPermanentFor: (side) => !!modsFor(side).runeEngravingGems, // Rune of Engraving Gems

    spellsThisTurnFor: (side) => stateOf(side).spellsThisTurn,
    shopSpellsThisTurnFor: (side) => shopSpellsLive[side],
    firstSpellThisTurnIdFor: (side) => (side === 'player' ? playerState : enemyState).firstSpellThisTurnId,
    // Rune of Mastery: +1 extra Improve step per copy held (owner 2026-08-27) — the mods field carries the
    // copy count; a legacy snapshot's bare `true` reads as 1 (the classic double).
    improveRepsFor: (side) => {
      const m = modsFor(side).runeMastery;
      return m ? 1 + (typeof m === 'number' ? Math.max(1, m) : 1) : 1;
    },
    // SHOP→COMBAT CARRY-OVER (owner ruling 2026-08-26): consumed once per combat-triggered Shout by
    // `replayCombatBattlecry`. The first Shout gets the whole unspent War Drum multiplier (its own latch),
    // and each of the next N Shouts one extra fire while the carried Warm Embers charges last — the two
    // STACK on the first Shout, mirroring the recruit fold (`shoutFireCount`).
    shoutCarryExtras: (side) => {
      let extra = 0;
      const wd = modsFor(side).warDrumExtra;
      if (wd && !warDrumCarrySpent[side]) { warDrumCarrySpent[side] = true; extra += wd; }
      if (shoutDoubleCarryLeft[side] > 0) { shoutDoubleCarryLeft[side] -= 1; extra += 1; }
      // Warm Embers / Opening Act: this fight's own first-Shout double (R-SHOUT-01 per-phase charge).
      if (modsFor(side).warmEmbersFirst && !warmFirstSpent[side]) { warmFirstSpent[side] = true; extra += 1; }
      // Demand an Encore (R-TURN-01, owner ruling 2026-08-27): a turn-long BUFF, not a charge — every
      // combat-triggered Shout gets the extras, nothing is latched or decremented (mirrors the shop
      // counter's `n += state.shoutExtraTurn` on every played Shout).
      extra += modsFor(side).encoreExtra ?? 0;
      // Rune of the Choir & co. (R-SHOUT-TRIGGER-01, owner 2026-10-03): the PERMANENT Shout extras, every
      // combat-triggered Shout, nothing consumed. The badge pulse rides `questTrigger` (runeChoir → rune_choir).
      const always = modsFor(side).shoutExtraAlways ?? 0;
      if (always > 0) { extra += always; fireTrigger('runeChoir', side); }
      // Orivax (owner 2026-10-07, "While on board"): the side's LIVING Orivaxes add their Shout extras to every
      // combat-triggered Shout, additively with the Choir above (the Shop mirror is `shoutFireCount`).
      extra += boardShoutExtras(living(side), (id) => cards[id]);
      return extra;
    },
    beastsPlayedFor: (side) => stateOf(side).beastsPlayed,
    spiritsPlayedFor: (side) => stateOf(side).spiritsPlayed ?? 0,
    // The per-tribe channel (2026-09-18). `combatSide()` reconciles the map with the legacy scalars, so a side built
    // from `{ spiritsPlayed: 2 }` answers 2 here for 'spirit' exactly as `spiritsPlayedFor` does.
    playedThisTurnFor: (side, tribe) => (side === 'player' ? playerState : enemyState).tribesPlayed?.[tribe] ?? 0,
    // War Colt (Cascades Beasts, 2026-11-29): the side's run-wide "played this game" tally, frozen at combat start.
    playedThisGameFor: (side, tribes) => stateOf(side).tribeUnionPlays?.[tallyKey(tribes)] ?? 0,
    // Bloodmoon: "After a friendly Beast attacks" waits for the swing now resolving (see `resolveAttack`).
    afterSwing: (fn) => {
      const frame = afterSwingFrames[afterSwingFrames.length - 1];
      if (!frame) { fn(); return; }
      // The deferred half keeps its effect's presentation stamp (`withEffect`): the events it emits later still name
      // the factory and card that raised them.
      const owner = effectCtx;
      frame.push(() => {
        const prev = effectCtx;
        effectCtx = owner;
        try { fn(); } finally { effectCtx = prev; }
      });
    },
    cardsBoughtThisTurnFor: (side) => (side === 'player' ? playerState.cardsBoughtThisTurn : enemyState.cardsBoughtThisTurn),
    fodderConsumedFor: (side) => (side === 'player'
      ? { attack: playerState.fodderConsumedAtk, health: playerState.fodderConsumedHp }
      : { attack: enemyState.fodderConsumedAtk, health: enemyState.fodderConsumedHp }),
    // LIVE for both sides (R-SYMMETRY-01, 2026-10-13): the run's tally + this fight's fires. An enemy Grim used to
    // read its frozen snapshot value all fight.
    deathrattleTally: (side) => (stateOf(side).deathrattles ?? 0) + deathrattlesFired[side],
    log: (event) => {
      emit(event);
    },
    living,
    onBoard,
    withEchoDefer,
    getCard: (id) => {
      const card = cards[id];
      if (!card) throw new Error(`Unknown card: ${id}`);
      return card;
    },
    allCards: () => Object.values(cards),
    // SET-SCOPED draw pool. `poolIds` empty/absent = unrestricted, so the harness and procedural threats are
    // unchanged; a real run pins its set and every random pick below narrows to it.
    poolCards: (side) => {
      const ids = (side === 'player' ? playerState : enemyState).poolIds;
      if (!ids || ids.length === 0) return Object.values(cards);
      const allow = new Set(ids);
      return Object.values(cards).filter((c) => allow.has(c.id));
    },
    // R-PERMA-LABEL-01: a gain that stays after the fight, booked under the name of what gave it. An Engraved body has
    // already kept it inside `ctx.buff` (`permaRows`), so it is never booked twice.
    buffForGood: (target, attack, health, source) => {
      const label = engravedLabelOf(source, undefined); // read first: a reaction inside the buff may cast a spell of its own
      if (ctx.buff(target, attack, health, source).kept) return;
      target.permaGain = { attack: (target.permaGain?.attack ?? 0) + attack, health: (target.permaGain?.health ?? 0) + health };
      const rows = (target.permaGifts ??= []);
      const row = rows.find((r) => r.label === label);
      if (row) { row.attack += attack; row.health += health; } else rows.push({ label, attack, health });
    },
    buff: (target, attack, health, source, ruby, bounce, rider) => {
      // SUBJECT 1 (Season 1, owner planner 2026-12-21): "This minion only gains stats when adjacent minions do." A gain
      // aimed at a Subject 1 loses its positive part unless it IS the mirror's grant (claimed here, so a reaction nested
      // inside the grant is gated like any other). A loss still lands. Its own carry-back is gated at settle (`addBuff`).
      const subjectGrant = subjectGrantTarget === target;
      if (subjectGrant) subjectGrantTarget = undefined;
      if (subjectSeen && !subjectGrant && (attack > 0 || health > 0) && isSubjectMinion(target)) {
        attack = Math.min(0, attack);
        health = Math.min(0, health);
        if (attack === 0 && health === 0) return { attack: 0, health: 0, kept: false };
      }
      // TRANSCENDANT: Engraved as a LIVE ADJACENCY AURA rather than a one-shot grant (owner respec
      // 2026-08-17). Resolved HERE, at the moment stats are gained, which is what makes "while alive and
      // adjacent" literally true: gains made beside a living Transcendant carry back, and gains made after it
      // dies do not. Granting the EG keyword instead would be wrong — the keyword persists, so a single
      // adjacent buff would silently engrave the rest of the fight.
      const transcendant = transcendantBeside(target);
      // Golden Taurus doubles every combat stat-gain its engraved neighbours receive (`gainMult`), and a GOLDEN
      // Transcendant does the same for its adjacent Dragons — live rather than stamped, so the doubling stops
      // the moment it dies. The LARGER of the two wins rather than the product: two separate "2x stats" sources
      // should not compound into 4x.
      const gm = Math.max(target.gainMult ?? 1, transcendant?.golden ? 2 : 1);
      if (gm !== 1) { attack *= gm; health *= gm; }
      target.attack = Math.max(0, target.attack + attack); // Attack never drops below 0
      target.health += health;
      if (health > 0) target.maxHealth += health;
      // Spread the flag in only when set, so a non-Ruby buff event keeps its EXACT previous shape — an explicit
      // `ruby: undefined` key would show up in the golden logs and in any deep-equality assertion over events.
      // `castingSpellId` is set for the duration of a named-spell cast (see `castNamedSpellInCombat`), so a
      // buff produced BY that spell says so. Presentation reads it to attribute the whole wave to the spell
      // rather than to the caster's body — which is what lets a spell's authored def replace the stock tendril.
      // `bounce` is spread the same way: only a cross-target re-cast carries it, so every other buff event is
      // byte-identical to before (see the `buff` event's note in types.ts).
      // `from` (R-FX-ANCIENT-ORIGIN-01): claimed once, by the very next buff, so a reaction nested inside never inherits it.
      const from = buffFromNext;
      buffFromNext = undefined;
      emit({ type: 'buff', target: target.uid, attack, health, source, ...(ruby ? { ruby } : {}), ...(ctx.castingSpellId !== undefined ? { spellId: ctx.castingSpellId } : {}), ...(bounce ? { bounce } : {}), ...(from !== undefined ? { from } : {}), ...(rider?.rallySpread ? { rallySpread: true as const } : {}) });
      // "Give <tribe> N total stats" (Skybound Pact / Taragosa's Inheritance): every positive combat stat gain on
      // a PLAYER minion counts toward its tribe(s), so combat buffs advance the `tribeStats` quest like recruit
      // ones (owner: Skybound Pact stats in combat should count). Uses the post-gainMult value actually applied.
      {
        const g = Math.max(0, attack) + Math.max(0, health);
        const sg = questTallies[target.side].statGainByTribe;
        if (g > 0) for (const t of tribesFor(target)) sg[t] = (sg[t] ?? 0) + g;
      }
      if (transcendant) target.auraEngraved = true; // so the carry-back entry attributes it correctly
      // Engraved: a minion that keeps its combat gains accrues every buff into permaGain, which carries
      // back to the run board after the fight (Flowing Monk records its gift directly for non-Engraved).
      // (A Xerox Bonds MIRROR never accrues here: the source's own permanent gain is mirrored by the Shop at settle.)
      // `kept` is reported back to the caller with the AMOUNT actually applied (after `gainMult`), so a Ruby can
      // label exactly the share it engraved (R-RUBY-ENGRAVED-01: a golden Taurus's doubled Ruby, or a Ruby on a
      // Transcendant-adjacent Dragon, carries home as Ruby, not as a generic Engraved gain).
      const kept = (target.keywords.includes('EG') || !!transcendant) && !xeroxBondMirroring;
      if (kept) {
        target.permaGain = {
          attack: (target.permaGain?.attack ?? 0) + attack,
          health: (target.permaGain?.health ?? 0) + health,
        };
        // R-ENGRAVE-05: keep the gain AS ITSELF, under its original source label (see `permaRows`).
        if (attack !== 0 || health !== 0) {
          const label = engravedLabelOf(source, ruby);
          const rows = (target.permaRows ??= []);
          const row = rows.find((r) => r.label === label);
          if (row) { row.attack += attack; row.health += health; }
          else rows.push({ label, attack, health });
        }
      }
      // Tara: tally each stat-grant on a minion that ascends after N grants (`cards[id].ascendAt`). Carried
      // back via playerAscendCount + transformed at settle, AND — once the running total (seeded prior progress
      // + this fight's grants) crosses the threshold — it ascends MID-combat to `ascendInto` (queued, swapped at
      // the next clean beat). No `sc` narration here: the live "N to ascend" tracker counts buff events in the
      // replay, and a per-buff `sc` would fire a phantom Start-of-Combat cast in the UI (the old Ember Whelp bug).
      const ascendDef = cards[target.cardId];
      // QUEST (minion keyword): "buff this minion N times" counts each stat GAIN that lands on it.
      if (attack > 0 || health > 0) tickMinionQuests(target.side, 'buffed', 1, undefined, target);
      if ((attack !== 0 || health !== 0) && ascendDef?.ascendAt) {
        const n = (buffCounts.get(target.uid) ?? 0) + 1;
        buffCounts.set(target.uid, n);
        if (ascendDef.ascendInto && (target.ascendProgress ?? 0) + n >= ascendDef.ascendAt) {
          queueAscension(target, ascendDef.ascendInto);
        }
      }
      // Hunter watches its own Attack rising: emit onGainAttack on a positive delta. The bus snapshots its
      // handlers, so this nested emit is safe; health-only buffs (the common case) skip it, and onGainAttack
      // handlers grant Health only (no further Attack gain) so it can't loop. Cheap when unsubscribed (a Map miss).
      if (attack > 0) bus.emit('onGainAttack', { minion: target, side: target.side });
      // RUNE OF THE ANVIL (Set 3 design pass): a friendly Dwarf's Attack gain also gives that much Health (per copy).
      // Health-only, so the nested buff never emits `onGainAttack` again: no loop.
      if (attack > 0 && !target.dead && modsFor(target.side).runeAnvil && isTribeOf(target, 'dwarf', cards)) {
        fireTrigger('runeAnvil', target.side);
        ctx.buff(target, 0, attack * flagCopiesOf(target.side, 'runeAnvil'), 'Anvil');
      }
      // SHARPENED (Cascades, owner 2026-11-29): "When a Dwarf gains Attack, it also gains +2 Health" (per copy).
      // Health-only, so it never re-emits `onGainAttack`. The latch covers the one way back in: a watcher that answers
      // this Health with Attack on a Dwarf (a "gains Health, gains that much Attack" body) is not Sharpened again.
      if (attack > 0 && !target.dead && !sharpening && modsFor(target.side).runeSharpened && isTribeOf(target, 'dwarf', cards)) {
        sharpening = true;
        try {
          fireTrigger('runeSharpened', target.side);
          ctx.buff(target, 0, CASCADES_DK_RUNES.sharpenedHealth * flagCopiesOf(target.side, 'runeSharpened'), 'Sharpened');
        } finally { sharpening = false; }
      }
      // SHARPENED MUGS (Set 2 Epic, owner 2026-12-10): "When a Dwarf gains Attack, give it +3 Health" (per copy). The same
      // rule and the same latch as Sharpened; a side holding both gets both.
      if (attack > 0 && !target.dead && !sharpening && modsFor(target.side).runeSharpenedMugs && isTribeOf(target, 'dwarf', cards)) {
        sharpening = true;
        try {
          fireTrigger('runeSharpenedMugs', target.side);
          ctx.buff(target, 0, CASCADES_DK_RUNES.sharpenedMugsHealth * flagCopiesOf(target.side, 'runeSharpenedMugs'), 'Sharpened Mugs');
        } finally { sharpening = false; }
      }
      // FLASHOVER, its becomes-form (Cascades, 2026-11-29): "When a friendly Dragon gains Health, it gains that much
      // Attack." Read here, where every combat stat gain lands, off the LIVING bodies' live effect lists (so a
      // Flashover that evolves mid-fight counts from that moment). One per copy, two for a Gilded one. The grant is
      // Attack only and runs under `withHealthToAttack`, so nothing it sets off (the Anvil's Health on a body that is
      // both a Dwarf and a Dragon) is answered by a Flashover again. A plain combat buff: combat-only unless Engraved.
      if (health > 0 && healthToAttackSeen && !target.dead && !healthToAttackLanding()) {
        const rate = healthToAttackRate(living(target.side), (m) => m.effects, (tribe) => isTribeOf(target, tribe, cards));
        if (rate > 0) {
          const giver = living(target.side).find((m) => m.effects.some((e) => e.do === HEALTH_TO_ATTACK_EFFECT));
          withHealthToAttack(() => { ctx.buff(target, health * rate, 0, giver?.uid ?? 'Flashover'); });
        }
      }
      // WASTER (Season 1 Undead, owner planner 2026-12-21): "Your Undead gain Health when they gain Attack." Flashover's
      // mirror, read here off the LIVING bodies' live effect lists: one per copy, two for a Gilded one. One hop each way:
      // it never answers its own grant or a Flashover grant, and its grant lands under Flashover's guard too, so the two
      // can never feed each other. A plain combat buff: combat-only unless Engraved.
      if (attack > 0 && attackToHealthSeen && !target.dead && !attackToHealthLanding() && !healthToAttackLanding()) {
        const rate = attackToHealthRate(living(target.side), (m) => m.effects, (tribe) => isTribeOf(target, tribe, cards));
        if (rate > 0) {
          const giver = living(target.side).find((m) => m.effects.some((e) => e.do === ATTACK_TO_HEALTH_EFFECT));
          withAttackToHealth(() => withHealthToAttack(() => { ctx.buff(target, 0, attack * rate, giver?.uid ?? 'Waster'); }));
        }
      }
      // Sable's Soulbind: a stat gain on one bound body is gained by the other, in full and ONCE. The mirrored
      // grant re-enters this very function, so `soulbindMirroring` is the load-bearing guard — without it the
      // pair buff each other forever. Player-side only: the bond is forged in the player's shop.
      // ANCIENT OF BONDS × Warden (owner 2026-09-26: "When a Warded minion gains stats, give another Warded minion
      // +5 attack. this doesnt re-trigger itself"): a positive gain on a WARDED body (a Resilient Ward is a Ward)
      // hands a random OTHER living Warded friend +attack. The grant re-enters this function, so
      // `ancientBondsFiring` is the load-bearing guard — the +5 never fires Bonds again. Combat-only, like every
      // combat gain (an Engraved recipient keeps it through the Engraved rule above).
      const bonds = modsFor(target.side).ancientBonds;
      if (bonds && !ancientBondsFiring && target.divineShield && !target.dead && (attack > 0 || health > 0)) {
        const others = boards[target.side].filter((m) => m !== target && !m.dead && m.health > 0 && m.divineShield);
        if (others.length > 0) {
          const pick = rng.pick(others);
          ancientProc(target.side); // WARDEN × BONDS fires (R-FX-ANCIENT-PROC-01)
          ancientBondsFiring = true;
          // Not the cast's own buff: no `spellId`, so a spell's cast effect never replaces Warden's hero-power tendril
          // (the Hunch × Bonds shape, `ancientSpellEdges` below). Presentation only.
          const casting = ctx.castingSpellId;
          ctx.castingSpellId = undefined;
          buffFromNext = grantFrom(bonds.origin, target, pick);
          try { ctx.buff(pick, bonds.attack, 0, bonds.label); } finally { ancientBondsFiring = false; ctx.castingSpellId = casting; }
        }
      }
      // ANCIENT OF BONDS × Midas (owner 2026-10-27: "When a Gilded minion gains stats, your other Gilded minions gain
      // +2/+2."): a positive gain on a GILDED body gives every OTHER living Gilded friend the grant. The grants re-enter
      // this function, so `ancientGildedBondsFiring` is the load-bearing guard: they never fire it again.
      const gb = modsFor(target.side).ancientGildedBonds;
      if (gb && !ancientGildedBondsFiring && target.golden && !target.dead && (attack > 0 || health > 0)) {
        const others = boards[target.side].filter((m) => m !== target && !m.dead && m.health > 0 && m.golden);
        if (others.length > 0) {
          ancientProc(target.side); // MIDAS × BONDS fires (R-FX-ANCIENT-PROC-01)
          ancientGildedBondsFiring = true;
          try { for (const o of others) { buffFromNext = grantFrom(gb.origin, target, o); ctx.buff(o, gb.attack, gb.health, gb.label); } } finally { ancientGildedBondsFiring = false; }
        }
      }
      // ANCIENT OF BONDS × Xerox (owner 2026-10-02): "The copy and the original are bound. Stats one gains, the other
      // gains too." The Soulbind shape below, for a bond that lasts the run: matched on the run-board uid (`sourceUid`),
      // gains only, one hop (`xeroxBondMirroring`).
      // Either side's bond (R-SYMMETRY-01): the bond lives in the TARGET's side mods and binds two of its bodies.
      const xb = modsFor(target.side).ancientXeroxBond;
      if (xb && !xeroxBondMirroring && (attack > 0 || health > 0)) {
        const runUid = (m: Minion): string => m.sourceUid ?? m.uid;
        const tid = runUid(target);
        const otherUid = tid === xb.a ? xb.b : tid === xb.b ? xb.a : undefined;
        const partner = otherUid ? boards[target.side].find((m) => runUid(m) === otherUid && !m.dead && m !== target) : undefined;
        if (partner) {
          ancientProc(target.side); // XEROX × BONDS fires (R-FX-ANCIENT-PROC-01)
          xeroxBondMirroring = true;
          try { ctx.buff(partner, Math.max(0, attack), Math.max(0, health), xb.label); } finally { xeroxBondMirroring = false; }
        }
      }
      // CINDY × ANCIENT OF BONDS (Duos only, owner 2026-11-14, R-ANCCINDY-06): "The copies of your cards are Linked. When
      // one gains stats, the other does too." The twin lives on the TEAMMATE's board, so inside a fight it can only be
      // reached while that board is this side's waiting reserve (the first board is fighting): the gain is added to the
      // reserve's per-fight locked copy, combat-only (Pep Talk's rule), so the twin steps in that much bigger. Gains only,
      // one hop. A gain this body KEEPS (Engraved) also reaches the twin's run for good: its own run mirrors it at settle.
      const dl = hasReserve && !duosLinkMirroring && activeMember[target.side] === 0 && (attack > 0 || health > 0) ? modsFor(target.side).duosLinks : undefined;
      const dlRes = dl ? reserveOf[target.side] : undefined;
      if (dl && dlRes) {
        const tid = target.sourceUid ?? target.uid;
        const id = dl.find((l) => l.uid === tid)?.id;
        const twinUid = id !== undefined ? dlRes.state.questMods?.duosLinks?.find((l) => l.id === id)?.uid : undefined;
        const at = twinUid !== undefined ? dlRes.board.findIndex((b) => b.sourceUid === twinUid) : -1;
        if (at >= 0) {
          duosLinkMirroring = true;
          try {
            const board = [...dlRes.board];
            const b = board[at]!;
            board[at] = { ...b, attack: b.attack + Math.max(0, attack), health: b.health + Math.max(0, health) };
            reserveOf[target.side] = { ...dlRes, board };
          } finally { duosLinkMirroring = false; }
        }
      }
      const bond = modsFor(target.side).soulbind; // either side's bond (R-SYMMETRY-01)
      if (bond && !soulbindMirroring && (attack !== 0 || health !== 0)) {
        // Match on `sourceUid` — the RUN-BOARD uid the bond was forged against. A combat minion is a fresh
        // clone with its own uid (`m0`, `m1`, …), so comparing `m.uid` never matched and the bond did nothing
        // once the fight began: verified byte-identical buff logs with and without a bond (owner 2026-08-21,
        // "it should carry through combat"). `uid` stays in the comparison for synthetic boards (tests, the
        // harness) that set no `sourceUid`.
        const idOf = (m: Minion): string => m.sourceUid ?? m.uid;
        const tid = idOf(target);
        const otherUid = tid === bond.a ? bond.b : tid === bond.b ? bond.a : undefined;
        const partner = otherUid ? boards[target.side].find((m) => idOf(m) === otherUid && !m.dead) : undefined;
        if (partner) {
          soulbindMirroring = true;
          try { ctx.buff(partner, attack, health, source ?? 'Soulbind', ruby); } finally { soulbindMirroring = false; }
        }
      }
      // SUBJECT 1: the positive part of this gain is gained by each living Subject 1 beside the target (x2 if that one is
      // Gilded), a plain combat buff sourced from the Subject itself, kept only by an Engraved one. ONCE PER INSTANCE (owner
      // ruling 2026-12-21): it passes on down a chain of adjacent Subject 1s, each taking the original gain at most once
      // (`fed`), so it never bounces back. Nothing a copied gain sets off starts a new instance (`subjectMirroring`).
      if (subjectSeen && !subjectMirroring && (attack > 0 || health > 0)) {
        const fed = new Set<Minion>([target]);
        const queue: Minion[] = [target];
        subjectMirroring = true;
        try {
          while (queue.length > 0) {
            const cur = queue.shift()!;
            for (const nb of livingNeighbours(ctx, cur)) {
              if (fed.has(nb) || !isSubjectMinion(nb)) continue;
              fed.add(nb);
              queue.push(nb);
              const g = nb.golden ? 2 : 1;
              subjectGrantTarget = nb;
              try { ctx.buff(nb, Math.max(0, attack) * g, Math.max(0, health) * g, nb.uid); } finally { subjectGrantTarget = undefined; }
            }
          }
        } finally { subjectMirroring = false; }
      }
      return { attack, health, kept };
    },
    addTribeAura: (side, tribe, attack, health, source) => {
      tribeAuras.push({ side, tribe, attack, health, source });
      // Telegraph the wash — the run-wide aura is a board-wide event, so it gets the same bloom the recruit
      // phase shows off `auraFxSeq` (owner ask 2026-07-21: Ryme + Deathswarmer, Anubis's Lantern, …). Only a
      // real gain is worth a wave; a 0/0 aura (shouldn't happen) draws nothing.
      // Carry the amounts + the Buffs-panel row this feeds ('undead' Lantern, 'beast' Old Hunt, 'attachment'
      // Scrap Herald) so the UI both washes the board AND ticks that row live. `neutral`/`any` still washes.
      // No 'beast' row: Beast buffs are combat-only (R-AURA-03), never a run-wide Aura — the wash still blooms.
      const auraKey = tribe === 'undead' ? 'undead' : tribe === 'mech' ? 'attachment' : undefined;
      if (attack !== 0 || health !== 0) emit({ type: 'tribeAura', side, tribe, attack, health, aura: auraKey });
    },
    damage: (target, amount, poison = false, bypassShield = false, source) =>
      dealDamage(target, amount, poison, bypassShield, source),
    // Multi-volley Echo: apply WITHOUT resolving death (overkill), so a captured target keeps reading each
    // volley and its death is held for `resolveEchoDeath` at the end — see the CombatContext doc.
    damageDeferred: (target, amount, source) => applyDamage(target, amount, false, false, source, true),
    woundHits: (fn) => {
      const outer = heldDamaged;
      const mine: { minion: Minion; side: Side; amount: number }[] = [];
      heldDamaged = mine;
      try { fn(); } finally { heldDamaged = outer; }
      return mine.map((hit) => () => { bus.emit('onDamaged', hit); });
    },
    resolveEchoDeath: (target, source) => {
      flushDemonReactions(); // the pass's reactions land BEFORE any death check (R-DEMON-DMG-DEATH-01)
      if (!isFelled(target)) return; // an executed body dies whatever the reactions gave it (R-EXECUTE-04)
      // Inside a multi-fire echo scope, HOLD the death — the outermost `withEchoDefer` flushes the whole set
      // at once after every volley + re-fire, so tokens (Void Cubs) land after all the damage and a low-HP
      // victim reads every volley instead of dying to the first. Outside any scope, resolve immediately.
      if (echoDeferDepth > 0) {
        if (!echoDeferredDeaths.some((d) => d.victim === target)) echoDeferredDeaths.push({ victim: target, killer: source });
      } else killOrReborn(target, source);
    },
    armBleed: (minion, everyN, targets) => {
      if (everyN <= 0 || targets <= 0) return;
      // MARK a fixed set of enemies now (Start of Combat) — up to `targets` distinct random living foes. These
      // stay marked for the whole fight; the proc later hits whichever of them are still alive (never re-rolled).
      const foe: Side = minion.side === 'player' ? 'enemy' : 'player';
      const pool = living(foe);
      const marked: Minion[] = [];
      for (let i = 0; i < targets && pool.length > 0; i++) {
        marked.push(pool.splice(rng.int(pool.length), 1)[0]!);
      }
      if (marked.length === 0) return;
      emit({ type: 'sc', source: minion.uid, text: `${minion.name} marks ${marked.length} ${marked.length === 1 ? 'enemy' : 'enemies'}`, cast: true });
      bleeders.push({ minion, everyN, marked });
    },
    wave: withWave,
    summon: (side, card, nearUid, grantKeywords, golden, attackNow, copyStats, attackFloor) => summonMinion(side, card, nearUid, grantKeywords, golden, attackNow, copyStats, false, attackFloor),
    grantDeathrattle: (target, effects) => {
      // Graft copied Echoes onto `target` and register them so they fire on its death (Grave Body). Effects were
      // already registered at combat start for their source; these are fresh copies bound to `target`.
      for (const e of effects) {
        target.effects = [...target.effects, e];
        registerEffect(target, e);
      }
    },
    flushImmediateAttacks: () => flushImmediateAttacks(),
    attackNow: (minion, shieldFirst, forcedTarget) => {
      // Solaris Fang's Avenge: an existing minion takes a bonus strike out of turn order via the same
      // attack-on-summon queue (drained by the next flushImmediateAttacks). `shieldFirst` grants a fresh Ward
      // right before the strike — so a golden Solaris, which queues two, goes in shielded on BOTH.
      // `forcedTarget` (Arena Heckler) steers the strike at ONE named body — honoured by `performAttack` only
      // while that body is still a live, legal target (Porkbelly's vanguard rule).
      if (!minion.dead && minion.health > 0) pendingAttackOnSummon.push({ minion, shieldFirst, forcedTarget });
    },
    countDeathrattle: (side) => {
      // A Deathrattle triggered WITHOUT a death (Sporeling's Battlecry proc) still counts toward the tally
      // that feeds Grim + the run's deathrattlesTriggered (carried back via playerDeathrattles).
      bumpDeathrattles(1, side);
    },
    // The one Echo-multiplier read, shared with the Rally-proc factories (see the CombatContext doc).
    echoExtras: (minion) => playerEchoExtras(minion),
    echoRepeatSources: (minion) => sylusRepeats(minion),
    grantToHand: (cardId, side, sourceUid) => {
      // Combat can't touch the recruit hand directly; record player-side grants so the
      // run loop can add them after the replay (Arcane Weaver → a Spirit Fire copy), and log a
      // `toHand` event so the replay shows the card flying to your hand as it happens.
      const uid = recordHandGrant(side, cardId);
      emit({ type: 'toHand', cardId, side, source: sourceUid, ...(uid ? { uid } : {}) });
      // "A card was added to your hand" — the reactors (Gangplank, Kegheart Dwarf) fire NOW, during the
      // fight, not only at settle (owner report 2026-08-29). This is the one combat chokepoint every
      // grant-to-hand passes through, which is exactly why the trigger belongs here rather than at the
      // dozen call sites that grant. EITHER side (R-SYMMETRY-01, 2026-10-13): the enemy's grant is telegraphed
      // (side-tagged) and its own reactors fire, exactly like the player's. It used to be recorded silently.
      emitGainCard(cardId, side);
    },
    handMinionsFor: (side) => {
      const pool = handPool(side);
      // Neither a consumed card (Rope Wrangler) nor one already copied this fight (a Spirit summon) is a candidate.
      return pool.filter((h) => !handSummonedUids.has(handKey(side, h.uid)) && !handCopiedUids.has(handKey(side, h.uid)));
    },
    // R-HAND-COPIED-01 (owner 2026-12-15): a card a copy was summoned from is still in the hand.
    handHeldFor: (side) => handPool(side).filter((h) => !handSummonedUids.has(handKey(side, h.uid))),
    summonCopyFromHand: (side, uid, nearUid, ward, statMult = 1) => {
      const pool = handPool(side);
      const h = pool.find((x) => x.uid === uid);
      if (!h || h.locked || handSummonedUids.has(handKey(side, uid)) || handCopiedUids.has(handKey(side, uid))) return undefined; // a locked card never reaches the board
      const def = cards[h.cardId];
      if (!def || def.spell) return undefined;
      const kws = [...h.keywords, ...(ward && !h.keywords.includes('DS') ? (['DS'] as Keyword[]) : [])];
      pendingHandSummon[side] = true; // Rune of Dreamed Graves reads this at placement
      // Spent BEFORE it lands: a rune that reacts to the landing (Kindred Rally firing a Seedling Spirit) can summon from
      // the hand again inside this call, and must not pick this same card (R-SET3-NEW-SPIRIT-04).
      handCopiedUids.add(handKey(side, uid));
      const logFrom = events.length;
      const copy = summonMinion(side, def, nearUid, kws, h.golden, false,
        // `statMult` (a Gilded Griff, owner 2026-12-15: "summon this from hand with double stats"): the COPY lands with the
        // hand card's stats times it. Combat-only, like the copy: the hand card itself is not changed.
        { attack: h.attack * statMult, health: h.health * statMult, maxHealth: h.health * statMult, divineShield: !!ward || h.keywords.includes('DS'), handFold: true });
      // A FULL board: `placeSummon` overflowed (the overflow payoffs fired) and the copy never landed — so the
      // hand card is NOT spent. It is still summonable by the next summoner once there is room (owner report
      // 2026-09-10: a second Seedling Spirit found room and summoned nothing, because the first attempt had
      // marked the card). "Once per combat" means once SUMMONED, not once attempted: no summon event = not summoned.
      if (!events.slice(logFrom).some((ev) => ev.type === 'summon' && ev.minion.uid === copy.uid)) { handCopiedUids.delete(handKey(side, uid)); return undefined; }
      // Once per combat; the card itself stays in hand and keeps taking buffs.
      // Stamp the hand origin onto the summon event just emitted — the replay greys that hand card for the fight.
      // Found by uid, scanning back: a grant that lands ON the placed body (Rune of Dreamed Graves' Rebirth) emits
      // after the summon, so "the last event" is no longer guaranteed to be it.
      for (let i = events.length - 1; i >= 0; i--) {
        const ev = events[i]!;
        if (ev.type === 'summon' && ev.minion.uid === copy.uid) { ev.fromHandUid = uid; break; }
      }
      copy.fromHandUid = uid; // an ENGRAVED copy carries its kept gains home to this hand card at settle (R-GRIFF-ENGRAVED-01)
      return boards[side].includes(copy) ? copy : undefined; // landed, then died to what its own landing set off
    },
    buffHand: (uid, attack, health, side, sourceUid) => {
      // R-HAND-02 (owner 2026-09-09): "cards buffed in hand are always permanent". Either side (R-SYMMETRY-01):
      // this fight's copy of the hand entry is grown (the caller's / snapshot's never is: `simulate` cloned the
      // hand), so a later hand-summon (Rope Wrangler's Echo) fields the buffed body; the run hand is grown at
      // settle from the carry-back; and the event lets the replay grow the hand card on its beat.
      if (attack === 0 && health === 0) return;
      const card = handPool(side).find((h) => h.uid === uid);
      if (!card || handSummonedUids.has(handKey(side, uid))) return;
      // RUNE OF THE DEEP SLUMBER (Set 3 new-concept Epic, owner 2026-11-23): "Minions in your hand gain double stats from
      // every source." Every combat hand gain passes HERE, so the gain is paid once more per copy held, folded into this
      // one grant (its own pulse, same beat). A gain only: a 0 / negative lane is never multiplied. Bounded: nothing is
      // re-dispatched from the extra. The carry-back below records the doubled amount, so the run hand matches.
      if (modsFor(side).runeDeepSlumber) {
        const mult = 1 + flagCopiesOf(side, 'runeDeepSlumber');
        if (attack > 0) attack *= mult;
        if (health > 0) health *= mult;
        fireTrigger('runeDeepSlumber', side);
      }
      handBuffs[side].push({ uid, attack, health, ...(sourceUid ? { source: sourceUid } : {}) });
      card.attack += attack;
      card.health += health;
      emit({ type: 'handBuff', uid, cardId: card.cardId, side, attack, health, ...(sourceUid ? { source: sourceUid } : {}) });
      if (attack > 0 || health > 0) hauntedHandCombat(side, card.cardId); // Set 3 new hybrid runes: a hand minion gained stats
    },
    grantSpellPower: (attack, health, side, sourceUid, rune) => {
      // Either side (R-SYMMETRY-01): accumulate the carry-back delta AND keep the side's spell power LIVE, so a
      // Taragosa's Growth on that side scales with the gain at once.
      spellPowerGain[side].attack += attack;
      spellPowerGain[side].health += health;
      spellPowerOf[side].attack += attack;
      spellPowerOf[side].health += health;
      // Telegraph it mid-combat (it otherwise applies silently at settle) so the gain is seen. `side` rides the
      // event (as on the Ruby Power twin) so the Buffs drawer never counts a foe's gain into your row.
      // A rune's own gain has no body, so it is narrated under the rune.
      if ((sourceUid || rune) && (attack !== 0 || health !== 0)) emit({ type: 'sc', source: sourceUid ?? '', side, text: `+${attack}/+${health} Spell Power`, ...(rune ? { rune } : {}) });
    },
    grantRubies: (count, side, sourceUid) => {
      // Set 2 (Rikk / Gemline) — either side: mint `count` Rubies into hand after combat (carried back via
      // the side's `rubyGrants`, minted with the run's live rubyBonus). Emit a `toHand` per Ruby for the replay.
      if (count <= 0) return;
      rubyGrants[side].n += count;
      // A Ruby IS a card reaching hand — the shop half has fired `onGainCard` per mint since 2026-08-26, so
      // combat matches it: one reactor firing per Ruby, alongside each `toHand`.
      for (let i = 0; i < count; i++) {
        emit({ type: 'toHand', cardId: 'ruby', side, source: sourceUid });
        emitGainCard('ruby', side);
        bus.emit('onGetRuby', { side }); // R-RUBY-03: a Ruby reached this hand, the get-a-Ruby watchers (Gem Sage) pay now
      }
    },
    grantRandomRubies: (count, side, sourceUid) => {
      // "Get a Special Ruby" (R-RUBY-SPECIAL-01): each Ruby is drawn SEPARATELY from the five that are not plain, at
      // equal odds, on the side's grant stream (the player's is the fight RNG, so a replay reproduces it). The
      // drawn TYPE rides the `toHand` so the replay flies the real Ruby; the mint happens at settle through the
      // run's `mintRubies`, baked with the live Ruby strength, the same as `grantRubies`.
      if (count <= 0) return;
      const draw = grantRngFor(side);
      for (let i = 0; i < count; i++) {
        const id = SPECIAL_RUBY_IDS[draw.int(SPECIAL_RUBY_IDS.length)]!;
        rubyGrantIds[side].push(id);
        emit({ type: 'toHand', cardId: id, side, source: sourceUid });
        emitGainCard(id, side);
        bus.emit('onGetRuby', { side }); // R-RUBY-03 (a Sage's own grant comes through here too; its latch stops the loop)
      }
    },
    queueNextTurnSpellCopy: (count, side) => {
      // Either side — accumulated and carried back via the side's `nextTurnSpellCopies`, applied to the run at settle.
      if (count <= 0) return;
      nextTurnSpellCopies[side].n += count;
    },
    gainTavernBuy: (attack, health, side, sourceUid, sourceName) => {
      tavernBuyGain[side].attack += attack;
      tavernBuyGain[side].health += health;
      creditTavern(side, sourceName ?? (sourceUid ? boards[side].find((m) => m.uid === sourceUid)?.name : undefined) ?? 'Combat', attack, health);
      // Same telegraph as the Imp buff above — it otherwise applies to the NEXT shop with nothing shown here.
      if (sourceUid && (attack !== 0 || health !== 0)) emit({ type: 'sc', source: sourceUid, side, text: `+${attack}/+${health} Shop` });
    },
    takeRandomHandMinion: (side) => {
      // The starting hand only: no live card uses this primitive (Rope Wrangler's old Echo), and the owner asked for no
      // behaviour change to it in R-HAND-GRANT-SUMMON-01 (2026-10-23).
      const pool = stateOf(side).handMinions ?? [];
      const left = pool.filter((h) => !h.locked && !handSummonedUids.has(handKey(side, h.uid))); // Rope Wrangler skips a locked card too
      if (left.length === 0) return undefined;
      const pick = left[Math.floor(rng.next() * left.length)]!;
      handSummonedUids.add(handKey(side, pick.uid));
      handSummoned[side].push(pick.uid); // settle removes it from the run hand
      pendingHandSummon[side] = true; // the caller summons it next — Rune of Dreamed Graves reads this at placement
      return pick;
    },
    mintRubies: (count, side, sourceUid) => {
      if (count <= 0) return;
      rubyMintCount[side] += count;
      // The replay sees each Ruby fly to hand on the trigger beat; the actual mint happens at settle through
      // the run's real `mintRubies` (rubyBonus baked in, Candle Conduit fired, hand cap respected).
      for (let i = 0; i < count; i++) { emit({ type: 'toHand', cardId: 'ruby', side, source: sourceUid }); bus.emit('onGetRuby', { side }); } // R-RUBY-03
    },
    gainRubyBonus: (attack, health, side, sourceUid) => {
      // Set 2 (Veinbreaker / Crownvein) — BOTH sides accumulate, because the value is read live mid-fight
      // (see `rubyBonusFor`): an enemy Crownvein's Rally must grow the enemy's own later Ruby plays too.
      // Only the player half carries back to the run at settle (enemies have no run).
      rubyBonusGain[side].attack += attack;
      rubyBonusGain[side].health += health;
      // Telegraph it mid-combat (it otherwise applies silently at settle) so the player sees the gain, and so the
      // UI has something to hang the Ruby Power FX on at the moment the Echo/Avenge fires rather than at settle.
      // Same channel + text shape as `grantSpellPower` above, so the replay parses both the same way.
      // `side` rides the event: BOTH sides can gain Ruby Power (and Spell Power, R-SYMMETRY-01), and the Buffs
      // drawer's live delta must not count an enemy Crownvein's gain into YOUR row.
      if (sourceUid && (attack !== 0 || health !== 0)) emit({ type: 'sc', source: sourceUid, side, text: `+${attack}/+${health} Ruby Power` });
    },
    grantCardBuff: (cardId, attack, health, side) => {
      // Either side — accumulate per cardId (read live by `applyAuras` / `applyCombatGains`) and carry back.
      const e = cardBuffGains[side].find((g) => g.cardId === cardId);
      if (e) { e.attack += attack; e.health += health; }
      else cardBuffGains[side].push({ cardId, attack, health });
    },
    cardBuffOf: (cardId, side) => {
      const run = stateOf(side).cardBuffs?.[cardId];
      const gain = cardBuffGains[side].find((g) => g.cardId === cardId);
      return { attack: (run?.attack ?? 0) + (gain?.attack ?? 0), health: (run?.health ?? 0) + (gain?.health ?? 0) };
    },
    grantTavernFodder: (count, side) => {
      fodderGrants[side] += count;
    },
    scheduleFodder: (counts, side) => {
      const sched = fodderSchedule[side];
      counts.forEach((c, i) => { sched[i] = (sched[i] ?? 0) + c; }); // Pit Supplier: Fodder over the next N shops
    },
    deferBattlecry: (cardId, golden, side, sourceUid) => {
      deferredBattlecries[side].push({ cardId, golden, ...(sourceUid ? { uid: sourceUid } : {}) });
    },
    gainStarform: (attack, health, side, source) => {
      bankStarform(side, attack, health, source);
    },
    // ── SHOUTS IN REAL TIME (R-REALTIME-03): run-state grants made the moment a combat Shout fires ──
    grantNextSpellExtraCasts: (count, side, sourceUid) => {
      if (count <= 0) return;
      const c = shoutCarry[side];
      c.nextSpellExtraCasts = (c.nextSpellExtraCasts ?? 0) + count;
      if (sourceUid) emit({ type: 'sc', source: sourceUid, side, text: `Your next spell: +${count} cast${count === 1 ? '' : 's'}` });
    },
    grantNextSpellBonus: (attack, health, side, sourceUid) => {
      if (attack === 0 && health === 0) return;
      const c = shoutCarry[side];
      const prev = c.nextSpellBonus ?? { attack: 0, health: 0 };
      c.nextSpellBonus = { attack: prev.attack + attack, health: prev.health + health };
      if (sourceUid) emit({ type: 'sc', source: sourceUid, side, text: `Your next spell +${attack}/+${health}` });
    },
    armGrimoire: (mult, side) => {
      const c = shoutCarry[side];
      c.grimoireMult = Math.max(c.grimoireMult ?? 0, mult);
    },
    grantScoutBuff: (step, side) => {
      if (step === 0) return;
      scoutBuff[side] += step;
      const c = shoutCarry[side];
      c.squirlScoutBuff = (c.squirlScoutBuff ?? 0) + step;
    },
    scoutBuffFor: (side) => scoutBuff[side],
    grantRunShopBuff: (attack, health, side, sourceUid, sourceName, sourceCardId) => {
      if (attack <= 0 && health <= 0) return;
      const source = sourceName ?? (sourceUid ? boards[side].find((m) => m.uid === sourceUid)?.name : undefined) ?? 'Combat';
      (shoutCarry[side].runShopBuffs ??= []).push({ source, ...(sourceCardId ? { cardId: sourceCardId } : {}), attack, health });
      if (sourceUid) emit({ type: 'sc', source: sourceUid, side, text: `+${attack}/+${health} Shop` });
    },
    deferShopSpellHalf: (spellId, side) => {
      (shoutCarry[side].shopSpellHalves ??= []).push(spellId);
    },
    // SET 3 WHISPERS (Whaloo, 2026-10-14): the side's per-Whisper improvement, LIVE (seeded from its run, raised by every
    // combat Runebind). The running totals ride `shoutCarry.whisperImprove` so settle can raise the run to them; the
    // enemy's are tracked the same way (R-SYMMETRY-01) and simply have no run to land on.
    whisperImproveFor: (side, whisperId) => shoutCarry[side].whisperImprove?.[whisperId] ?? stateOf(side).whisperImprove?.[whisperId] ?? 0,
    // RUNE OF RUNIC TRANSPOSITION (owner 2026-10-21): asked only when a Whisper's Health is landing on a Dragon, so the
    // badge pulses exactly when the rune adds Attack.
    runicTranspositionFor: (side) => {
      if (!modsFor(side).runeRunicTransposition) return 0;
      fireTrigger('runeRunicTransposition', side);
      return flagCopiesOf(side, 'runeRunicTransposition');
    },
    addWhisperImprove: (side, whisperId, n) => {
      const map = (shoutCarry[side].whisperImprove ??= { ...(stateOf(side).whisperImprove ?? {}) });
      map[whisperId] = (map[whisperId] ?? 0) + n;
      return map[whisperId]!;
    },
    onWhisperCast: (side, whisperId, target, casterUid) => {
      dragonRunesWhisperCast(side, whisperId, target, casterUid); // Set 3 Dragon runes
      gemWhispersCombat(side, target); // Set 3 new hybrid runes: Rune of Gem Whispers
    },
    grantWhisperToHand: (whisperId, side, mult, sourceUid) => {
      // UNGATED on purpose (R-WHISPER-TIER-01): its callers are Tamby's copy (exempt: "tamby should always copy a whisper
      // cast on it, even above tier") and `grantRandomWhispers`, whose pool is already tier-gated. A NEW gated combat
      // source must check `whisperAllowedAtTier` itself.
      const idx = handGrants[side].length;
      ctx.grantToHand(whisperId, side, sourceUid);
      if (mult > 1 && handGrants[side].length > idx) (shoutCarry[side].handWhisperMults ??= []).push({ idx, mult });
    },
    grantRandomWhispers: (count, side, mult, sourceUid) => {
      // The gated pool (R-WHISPER-TIER-01): Whispers of tier <= this side's shop tier whose owning Dragon is in the side's
      // pinned set (`poolIds`; none = unrestricted), the same helper the Shop's Jar of Secrets reads.
      const poolIds = stateOf(side).poolIds;
      const inSet = poolIds && poolIds.length > 0 ? new Set(poolIds) : undefined;
      const ids = rollableWhisperIds(cards, ctx.tierFor(side), inSet ? (id) => inSet.has(id) : undefined);
      if (ids.length === 0 || count <= 0) return;
      const draw = grantRngFor(side);
      for (let i = 0; i < count; i++) ctx.grantWhisperToHand?.(ids[draw.int(ids.length)]!, side, mult, sourceUid);
    },
    grantToHandThenEcho: (cardId, side, sourceUid) => {
      const idx = handGrants[side].length;
      ctx.grantToHand(cardId, side, sourceUid);
      (shoutCarry[side].handEchoes ??= []).push(idx);
    },
    grantCopiedEcho: (minion, effects, name) => {
      if (!minion.sourceUid || effects.length === 0) return;
      // A risen fresh copy's graft is combat-only: the board card keeps the original's (R-RISE-06).
      if (riseCarry.has(minion.uid)) return;
      (shoutCarry[minion.side].copiedEchoes ??= []).push({ uid: minion.sourceUid, effects, ...(name ? { name } : {}) });
    },
    revelerValueFor: (side) => Math.max(1, (side === 'player' ? playerState : enemyState).revelerX ?? 1),
    goldSpentThisTurnFor: (side) => (side === 'player' ? playerState : enemyState).goldSpentThisTurn ?? 0,
    cardsPlayedThisTurnFor: (side) => (side === 'player' ? playerState : enemyState).cardsPlayedThisTurn ?? 0,
    unusedEquipmentFor: (side) => (side === 'player' ? playerState : enemyState).unusedEquipment ?? 0,
    lastSpellThisTurnIdFor: (side) => (side === 'player' ? playerState : enemyState).lastSpellThisTurnId,
    fullMeasureFor: (side) => !!modsFor(side).runeFullMeasure,
    grantMaxGold: (amount, side) => {
      maxGoldGain[side] += amount;
    },
    ancientProc: (side) => ancientProc(side), // R-FX-ANCIENT-PROC-01 (Midas × Death's grafted Echo)
    grantBonusGold: (amount, side, source) => {
      bonusGoldGain[side] += amount;
      // R-COMBAT-GOLD-EVENT-01: log the bank the moment it happens (report only; settle reads `bonusGold`).
      if (amount > 0) emit({ type: 'bonusGold', side, amount, ...(source ? { source } : {}) });
    },
    // The echo-trigger chokepoint, exposed so the FORCED-trigger factories (Echohorn / Hawkus / Spots)
    // pay the same "an Echo fired" runes a real death does. Lazily referenced — `asEcho` is declared below
    // this literal and is only ever invoked long after.
    asEcho: (side, fn, source) => { asEcho(side, fn, source); },
    grantFreeRolls: (count, side) => {
      freeRollGrants[side] += count;
    },
    grantGuaranteedAttachments: (count, side) => {
      attachmentShopGrants[side] += count;
    },
    grantRandomSpell: (count, side, sourceUid) => {
      // Pick the ACTUAL spell now (tavern tier passed in) and route it through grantToHand — so the replay
      // shows the real card flying to your hand (a `toHand` event), and settle just adds the carried cardId.
      // Set-scoped (owner report 2026-07-27: a Set-1 Badgington handed out a Set-2 spell). Reward-exclusive
      // spells (Feed the Alpha) stay excluded via `!token`.
      const sideState = side === 'player' ? playerState : enemyState;
      const pool = ctx.poolCards(side).filter((c) => c.spell && !c.token && c.tier <= sideState.tier);
      const draw = grantRngFor(side);
      for (let i = 0; i < count && pool.length > 0; i++) {
        const pick = pool[Math.floor(draw.next() * pool.length)]!;
        const uid = recordHandGrant(side, pick.id);
        // A random card reaching hand IS a card reaching hand: the reactors (Gangplank, Kegheart) fire now, the
        // same as `grantToHand` (R-REALTIME-03 — a Shout's Discover re-fired in combat must wake them). Either side.
        emit({ type: 'toHand', cardId: pick.id, side, source: sourceUid, ...(uid ? { uid } : {}) }); emitGainCard(pick.id, side);
      }
    },
    grantRandomMinion: (count, tribe, side, exclude, sourceUid, fixedTier, shoutOnly) => {
      const sideState = side === 'player' ? playerState : enemyState;
      // Wayfinder's `tribe: 'uncontrolled'` is a SENTINEL, not a real tribe — "a minion from a tribe you don't
      // control". Resolve it here to the active tribes absent from your board, mirroring `uncontrolledTribes`
      // in the recruit factory. Without this, a combat re-fire (Ryme / Drakko) filtered for a literal tribe
      // `'uncontrolled'`, matched no card, and granted nothing — Wayfinder's Shout silently failed to proc off
      // Ryme (owner report 2026-07-22). Controlling every active tribe (or a single-tribe run) → fall back to any.
      let uncontrolled: Set<string> | null = null;
      if (tribe === 'uncontrolled') {
        // "Controlled" tribes = every tribe on your board, counting DEAD minions too. Ryme is itself dead when
        // its Deathrattle fires this, so skipping the dead would wrongly re-open Ryme's own Undead as
        // "uncontrolled". The recruit `uncontrolledTribes` reads the whole persistent board; match that.
        const onBoard = new Set<string>();
        for (const m of boards[side]) {
          const def = cards[m.cardId];
          if (!def) continue;
          for (const t of [def.tribe, def.tribe2]) if (t && t !== 'neutral') onBoard.add(t);
        }
        const missing = sideState.tribes.filter((t) => t !== 'neutral' && !onBoard.has(t));
        uncontrolled = missing.length > 0 ? new Set(missing) : null;
      }
      const inTribe = (c: (typeof cards)[string]): boolean =>
        uncontrolled
          ? uncontrolled.has(c.tribe) || (!!c.tribe2 && uncontrolled.has(c.tribe2)) || !!c.universalTribe
          : !tribe || tribe === 'uncontrolled' || c.tribe === tribe || c.tribe2 === tribe || !!c.universalTribe;
      // Same as spells but for the buyable-minion pool (tribe-filtered, ≤ tavern tier, active tribes only).
      const pool = ctx.poolCards(side).filter(
        (c) =>
          !c.token && !c.spell && (fixedTier ? c.tier === fixedTier : c.tier <= sideState.tier) && c.id !== exclude &&
          inRunTribes(c, sideState.tribes) &&
          inTribe(c) &&
          // Roarcollector: restrict to SHOUT minions — a real (non-silent) `onPlay`.
          (!shoutOnly || c.effects.some((e) => e.on === 'onPlay' && !SILENT_ONPLAY.has(e.do))),
      );
      const draw = grantRngFor(side);
      for (let i = 0; i < count && pool.length > 0; i++) {
        const pick = pool[Math.floor(draw.next() * pool.length)]!;
        const uid = recordHandGrant(side, pick.id);
        emit({ type: 'toHand', cardId: pick.id, side, source: sourceUid, ...(uid ? { uid } : {}), ...(ctx.castingSpellId !== undefined ? { spellId: ctx.castingSpellId } : {}) }); emitGainCard(pick.id, side);
      }
    },
    grantImpBuff: (attack, health, side) => {
      // Advance the granting SIDE's live Imp Aura so Imps summoned later this fight inherit it (both sides).
      impAura[side].attack += attack;
      impAura[side].health += health;
      // Both sides carry the gain back (the enemy's on `enemyCarry`).
      impBuffGain[side].attack += attack; impBuffGain[side].health += health;
      // Imps are Demons — a demon board-wash + a live 'imp' row tick (owner report 2026-07-21: neither played
      // in combat because this granted the buff silently). Side-tagged, either side.
      if (attack !== 0 || health !== 0) emit({ type: 'tribeAura', side, tribe: 'demon', attack, health, aura: 'imp' });
      // NO `sc` telegraph here on purpose: the `tribeAura` emit above ALREADY drives the board aura-wash in the
      // replay, so adding one would double-cue the same gain. The Imp path was never silent — only the Shop one.
    },
    grantRightmostSlotBuff: (attack, health, side, sourceUid) => {
      // Player-side only — the enemy shop is regenerated each wave, so its slot buff would never be read.
      rightmostSlotGain[side].attack += attack; rightmostSlotGain[side].health += health;
      // Told like the whole-Shop buff (`gainTavernBuy`), so the replay can show who gave it and how much (R-SHOP-STIR-02).
      if (sourceUid && (attack > 0 || health > 0)) emit({ type: 'sc', source: sourceUid, side, text: `+${attack}/+${health} right-most Shop minion` });
    },
    queueNextSummonBuff: (side, tribe, attack, health, sourceUid) => {
      if (attack > 0 || health > 0) nextSummonBuffs[side].push({ tribe, attack, health, sourceUid });
    },
    zooReps: (side) => (modsFor(side).runeZoo ? Math.max(1, summonOrdinal[side]) : 1),
    grantMagneticBuff: (attack, health, side) => {
      magneticBuffGain[side].attack += attack;
      magneticBuffGain[side].health += health;
      // Attachments are Mechs — the same board-wash the Mech aura channel plays in the shop, so the grant is
      // visible in combat instead of landing silently (the Imp-aura lesson, owner report 2026-07-21).
      if (attack !== 0 || health !== 0) emit({ type: 'tribeAura', side, tribe: 'mech', attack, health, aura: 'magnetic' });
    },
    impAura: (side) => ({ ...impAura[side] }), // Chef Raag reads the live Imp Aura to buff your minions by it
    // CONDUCTOR: the side's run-wide improvement. It grows per Conductor PLAYED, so a fight only reads it.
    conductorTally: (side) => stateOf(side).conductorBuff ?? 0,
    // ORCHESTRAL (R-S6-ORCHESTRAL-01): every combat Shout trigger counts one more improve; the growth rides the side's
    // ShoutCarry and lands permanently at settle. Each side reads only its own run.
    orchestralImproves: (side) => orchestralLive[side],
    improveOrchestral: (times, side) => {
      if (times === 0) return;
      orchestralLive[side] += times;
      const c = shoutCarry[side];
      c.orchestralImproves = (c.orchestralImproves ?? 0) + times;
    },
    // DUOS (owner design 2026-10-30, R-DUOS-CARDS-01): a team effect from a combat body rides the side's carry to
    // settle, where the side's own run lands its half and queues its teammate's. Symmetric: each side carries its own.
    sendTeam: (effect, toSelf, toMate, side, srcUid) => {
      if (!toSelf && !toMate) return;
      const list = (shoutCarry[side].teamEffects ??= []);
      list.push({ effect: { ...effect }, self: toSelf, mate: toMate });
      // REAL TIME (R-DUOS-RUNES-02): the teammate's half is announced at this moment, on the beat of the trigger that
      // caused it (no step of its own), so the sender's client ships it when the replay gets here.
      if (toMate) emit({ type: 'teamSend', side, member: activeMember[side], idx: list.length - 1, ...(srcUid ? { uid: srcUid } : {}) });
      // R-COMBAT-GOLD-EVENT-01: this board's OWN half of a team max-Gold raise (Richmond) is logged now as a `maxGold` on the
      // sender, so its forecast ticks live (report only: settle still lands it off `teamEffects`). The teammate's half
      // reaches their run in real time through the pass channel above.
      if (toSelf && effect.kind === 'maxGold' && effect.amount > 0 && srcUid) emit({ type: 'maxGold', target: srcUid, side, amount: effect.amount });
    },
    grantFodderBuff: (attack, health, side) => {
      fodderBuffGain[side].attack += attack;
      fodderBuffGain[side].health += health;
      if (attack !== 0 || health !== 0) emit({ type: 'tribeAura', side, tribe: 'demon', attack, health, aura: 'fodder' });
    },
    gainBeastExtra: (hunt, ritual, side, sourceUid) => {
      beastExtraGain[side].hunt += hunt;
      beastExtraGain[side].ritual += ritual;
      if (sourceUid && (hunt !== 0 || ritual !== 0)) {
        const what = hunt !== 0 ? 'Rallies' : 'Echoes';
        emit({ type: 'sc', source: sourceUid, text: `your Beast ${what} trigger +${hunt || ritual} more` });
      }
    },
    grantUndeadBuyAtk: (amount, side) => {
      // Advance the granting SIDE's live Undead buy-aura so Undead summoned / Reborn LATER this fight inherit it
      // (applyAuras re-adds it to every from-base body). Karthus / Forsaken Weaver route through here — on the
      // enemy side too, so a captured board's Undead-granter now buffs enemy Undead it summons afterward.
      undeadAura[side].buyAtk += amount;
      undeadBuyAtkGain[side] += amount; // carry-back delta
      grimToastLive(side, amount, 0); // the Grim Toast's Dwarves feel the Aura rise too
      resyncSoulFurnace(side); // the Aura's Attack rose: the Soul Furnace's Health term follows, live
      if (amount > 0) requiemCombat(side); // Set 3 Undead rune Requiem hears every Aura rise
    },
    grantUndeadAura: (attack, health, side) => {
      // Watcher casting Lantern of Souls: bump the granting side's run-wide Undead aura (+Attack/+Health to its
      // Undead EVERYWHERE) — the SAME channel a shop-cast Lantern uses. Live (so Undead summoned/Reborn later this
      // fight inherit it via applyAuras); the player's carries back via CombatResult.playerUndeadAuraGain.
      undeadAura[side].attack += attack;
      undeadAura[side].health += health;
      undeadAuraGain[side].attack += attack; undeadAuraGain[side].health += health;
      grimToastLive(side, attack, health); // the Grim Toast's Dwarves feel the Aura rise too
      resyncSoulFurnace(side); // the Aura's Attack rose: the Soul Furnace's Health term follows, live
      if (attack > 0 || health > 0) requiemCombat(side); // Set 3 Undead rune Requiem hears every Aura rise
    },
    castSpell: (side) => {
      spellTotals[side] += 1; // count the cast first (the triggering spell is included, like recruit-phase Guel)
      combatSpells[side] += 1; // carried back → permanently bumps the run's spellsCast
      tickMinionQuests(side, 'spellCombat', 1); // QUEST (minion keyword): "cast N spells in combat"
      tickMinionQuests(side, 'cast', 1); // …and Fable's "cast N spells", which counts in both phases
      emit({ type: 'spellcast', side, count: spellTotals[side] }); // the replay's live-counter beat
      // Rune of Enchantment (balance 9/23: "When you cast a Shop Spell in combat, give your minions +6/+8" — the
      // rune is COMBAT-ONLY now; the +2/+3 shop half was retired). Temporary like any combat buff.
      // AFTER the counter beat, so the replay's tick and the buff land in the order they read. (owner 2026-08-11)
      const ench = modsFor(side).runeEnchantment;
      if (ench) {
        fireTrigger('runeEnchantment', side); // burst on the combat cast too, like every other combat rune
        // +6/+8 per copy held (the mods field carries the copy count; a legacy `true` reads as 1).
        const en = typeof ench === 'number' ? Math.max(1, ench) : 1;
        for (const m of boards[side]) if (!m.dead && m.health > 0) ctx.buff(m, ENCHANTMENT_COMBAT.attack * en, ENCHANTMENT_COMBAT.health * en, 'Enchantment');
      }
      // ANCIENT OF BONDS × Hunch (owner 2026-09-30): "Casting spells grants your left and right-most minion +2/+3."
      // Every combat cast (one per repetition), right after the counter beat: the left-most and right-most LIVING
      // minions, once when they are the same body. A combat buff, so it lasts the fight (the standing rule).
      const edges = modsFor(side).ancientSpellEdges;
      if (edges) {
        const alive = living(side);
        const ends = alive.length <= 1 ? alive : [alive[0]!, alive[alive.length - 1]!];
        // Not the cast's own buff: clear the cast-in-flight mark so the grant carries no `spellId` (a spell with its own
        // cast effect, e.g. Growth, replaces every tendril its buffs carry; this one must keep the hero-power tendril).
        const casting = ctx.castingSpellId;
        ctx.castingSpellId = undefined;
        try { for (const m of ends) ctx.buff(m, edges.attack, edges.health, edges.label); } finally { ctx.castingSpellId = casting; }
      }
      // ANCIENT OF TIME × Warden (owner 2026-11-16): "your spells give Ward minions Attack". Every combat cast (one per
      // repetition): each living friendly minion whose Ward is up gains the Attack. A combat buff, not the cast's own.
      const wardAtk = modsFor(side).ancientSpellWardAttack;
      if (wardAtk) {
        const warded = living(side).filter((m) => m.divineShield);
        if (warded.length > 0) ancientProc(side); // WARDEN × TIME fires (R-FX-ANCIENT-PROC-01)
        const casting = ctx.castingSpellId;
        ctx.castingSpellId = undefined;
        try { for (const m of warded) ctx.buff(m, wardAtk.attack, 0, wardAtk.label); } finally { ctx.castingSpellId = casting; }
      }
      // ANCIENT OF BONDS × Merrin (owner 2026-11-10): "Casting a spell gives a minion of each type +3/+4." Every combat
      // cast (one per repetition): one LIVING friendly minion of each type, United Front's selection (All-types bodies
      // always collect). A combat buff. Like the edges grant, it is not the cast's own buff, so it carries no `spellId`.
      const banners = modsFor(side).ancientSpellBanners;
      if (banners) {
        const each = unitedFrontRecipients(side);
        if (each.length > 0) ancientProc(side); // MERRIN × BONDS fires (R-FX-ANCIENT-PROC-01)
        const casting = ctx.castingSpellId;
        ctx.castingSpellId = undefined;
        try { for (const m of each) ctx.buff(m, banners.attack, banners.health, banners.label); } finally { ctx.castingSpellId = casting; }
      }
      // ANCIENT OF GENESIS × Emissary (owner 2026-11-10): "Every 5 spells you cast, get a random Shop spell." The running
      // count rides in (`tick`); the cast that lands on a multiple pays right then, mid-fight (a live `toHand`).
      const scg = modsFor(side).ancientSpellCountGrant;
      const spe = modsFor(side).ancientProcOn?.spellEvery; // MERRIN × TIME fires (its recharge is paid at settle, R-FX-ANCIENT-PROC-01)
      if (spe && (spe.tick + combatSpells[side]) % Math.max(1, spe.every) === 0) ancientProc(side);
      if (scg && (scg.tick + combatSpells[side]) % Math.max(1, scg.every) === 0) {
        nextStep();
        ancientProc(side); // EMISSARY × GENESIS fires (R-FX-ANCIENT-PROC-01)
        // Ancient pass 1: a Tier 3+ pool rides in as `ids` (an empty pool grants nothing).
        if (scg.ids) { if (scg.ids.length > 0) ctx.grantToHand(scg.ids[grantRngFor(side).int(scg.ids.length)]!, side, undefined); }
        else ctx.grantRandomSpell(1, side, undefined);
      }
      bus.emit('spellCast', { side, count: spellTotals[side] });
    },
    spellResolved: (side, spellId) => {
      flamekeeperCombat(side, spellId); // Set 2 rune Flamekeeper: a Dragonflame cast, any caster
      sequencingCombat(side, spellId); // Set 2 rune Sequencing: every combat cast, any caster, before the Shop-spell gate
      // RUNE OF THE STAR TAP (Set 3 design pass): a Dwarven Ale cast in combat banks +3/+3 for the Starform (per copy).
      if (ALE_IDS.includes(spellId) && modsFor(side).runeStarTap) {
        fireTrigger('runeStarTap', side);
        const n = 3 * flagCopiesOf(side, 'runeStarTap');
        ctx.gainStarform(n, n, side, 'Star Tap');
      }
      brewedWhispersCombat(side, spellId); // Set 3 new hybrid runes: Rune of Brewed Whispers
      // CHAMPION INU (owner 2026-10-21): "After you cast a Dwarven Ale, give your Dwarves +2/+2." The Ale watchers
      // (`spellCastBuffAll` with `aleOnly`) need the spell's identity, which only this per-repetition hook carries;
      // the factory ignores the bare `spellCast` bus emit. A combat buff (R-BUFF-PERM).
      if (ALE_IDS.includes(spellId)) {
        for (const m of living(side)) {
          for (const eff of m.effects) {
            if (eff.on !== 'spellCast' || eff.do !== 'spellCastBuffAll' || eff.params?.aleOnly !== true) continue;
            withEffect(m, eff, () => FACTORIES.spellCastBuffAll!(ctx, m, eff.params ?? {}, { side, spellId }));
          }
        }
        // BRATWORST BUCK (Duos batch A): "When you cast a Dwarven Ale, give your teammate a copy." The same per-cast hook.
        for (const m of living(side)) {
          for (const eff of m.effects) {
            if (eff.on !== 'spellCast' || (eff.do !== 'aleCastGiftTeammate' && eff.do !== 'aleCastBuffShop')) continue; // ...and ALEUS (2026-11-25)
            withEffect(m, eff, () => FACTORIES[eff.do]!(ctx, m, eff.params ?? {}, { side, spellId }));
          }
        }
      }
      // GOLDILOX (owner 2026-09-24): "shop spells cast from anywhere count, not rubies, clues or generic spells …
      // this should work in combat, so if spells are cast in combat, goldilox gains stats and those stats are
      // permanent". `castInCombat` reports each finished repetition with the spell it cast; only a Shop-POOL
      // spell of this side's set (Ales included) wakes the spell-identity watchers.
      if (!isShopPoolSpell(cards[spellId], ctx.poolCards(side))) return;
      // CINDERCHEF (owner 2026-11-15, real time by default): the cast counts toward "Shop spells cast this turn" the
      // moment it resolves, and the replay's live text ticks on the marker.
      shopSpellsLive[side] += 1;
      if (!wizenedGemsCombat(side)) emit({ type: 'shopSpellTally', side, count: shopSpellsLive[side] }); // Wizened Gems counts the cast and emits the tally with its own count in it
      // RUNE OF SHARED SCRIPTURE (owner bug 2026-10-07: "this rune is not working at all"): the warband's FIRST
      // Shop-spell cast in a fight fires the left-most Shout and the left-most Rally. It listens HERE, the per-cast
      // chokepoint EVERY combat caster reports through (`castInCombat`), not inside `resolveCombatSpellCast`, which
      // only some casters reach: Fatecarver / Taragosa / Hoardbreaker's Growth, Watcher's Lantern of Souls, Spell
      // Drummer and friends cast real Shop spells without it, so the rune never heard them (R-SCRIPTURE-01).
      sharedScripture(side);
      // RUNE OF RUBYWIRE (owner 2026-09-25): a Shop spell cast in combat (any caster) casts a Ruby on 2 random
      // friendly Kobolds, once per copy held. The same Shop-spell test Goldilox reads (R-SHOPSPELL-01).
      if (modsFor(side).runeRubywire) {
        fireTrigger('runeRubywire', side);
        for (let k = 0; k < flagCopiesOf(side, 'runeRubywire'); k++) rubyOnRandomKobolds(side, 2, false);
      }
      // FATED (Season 1): the same Shop-spell test; one random living friend of each type +2/+3, this fight, per copy.
      if (modsFor(side).runeFated) {
        for (let k = 0; k < flagCopiesOf(side, 'runeFated'); k++) {
          const each = unitedFrontRecipients(side);
          if (each.length === 0) break;
          fireTrigger('runeFated', side);
          for (const m of each) ctx.buff(m, SEASON1_RUNES.fated.attack, SEASON1_RUNES.fated.health, 'Fated');
        }
      }
      // SPELL-FED SCALES (Set 3 Dragon runes, owner 2026-10-21): the same Shop-spell test; a random living friendly Dragon
      // +6/+7 per copy, a combat buff (R-BUFF-PERM). No Dragon: nothing.
      if (modsFor(side).runeSpellFedScales && living(side).some((m) => isTribeOf(m, 'dragon', cards))) {
        fireTrigger('runeSpellFedScales', side);
        for (let k = 0; k < flagCopiesOf(side, 'runeSpellFedScales'); k++) {
          const pick = pickAutoTarget(rng, living(side).filter((m) => isTribeOf(m, 'dragon', cards)));
          if (pick) ctx.buff(pick, DRAGON_RUNES_BASIC.spellFedScales.attack, DRAGON_RUNES_BASIC.spellFedScales.health, 'Spell-Fed Scales');
        }
      }
      // BOARD: the living bodies' own factories (Goldilox's permanent self-growth, Livewire's Rubies), in board order.
      for (const m of living(side)) {
        for (const eff of m.effects) {
          if (eff.on !== 'spellCast') continue;
          if (eff.do === 'shopSpellCastGrowSelf') FACTORIES[eff.do]?.(ctx, m, eff.params ?? {}, { side, spellId });
          // LIVEWIRE (R-LIVEWIRE-COMBAT-01, owner 2026-12-31): the same Shop-spell test; Rubies on itself and 2 others.
          else if (eff.do === 'onSpellCastPlayRubiesSelfAndRandomTribe') withEffect(m, eff, () => FACTORIES[eff.do]?.(ctx, m, eff.params ?? {}, { side, spellId }));
        }
      }
      // HAND: "Gains 2x while in hand" — the hand card grows through `buffHand`, which is permanent (R-HAND-02),
      // carried back at settle and shown live in the replay. Attributed to the card itself (source = its uid).
      for (const h of ctx.handHeldFor(side)) {
        const def = cards[h.cardId];
        if (!def || def.spell) continue;
        const golden = !!handPool(side).find((x) => x.uid === h.uid)?.golden;
        for (const eff of def.effects) {
          if (eff.on !== 'spellCast' || eff.do !== 'shopSpellCastGrowSelf') continue;
          const g = shopSpellGrowth(eff.params, golden, true);
          ctx.buffHand(h.uid, g.attack, g.health, side, h.uid);
        }
      }
    },
    groveweaverSelfFor: (side) => !!modsFor(side).runeGroveweaver,
    broodmasterSelfFor: (side) => !!modsFor(side).runeBroodmaster,
    floodedVaultFor: (side) => !!modsFor(side).runeFloodedVault,
    uninvitedGuestsFor: (side) => !!modsFor(side).runeUninvitedGuests, // Set 2 Epic (2026-11-23): Party Crasher also hits Beasts
    // Rune of Ruptured Rubies (owner 2026-09-25): each combat Ruby hops this many times after landing (see `playRubyOn`).
    rubyRuptureBouncesFor: (side) => (modsFor(side).runeRupturedRubies ? RUPTURED_RUBY_BOUNCES * flagCopiesOf(side, 'runeRupturedRubies') : 0),
    rubyConduitBouncesFor: (side) => Math.max(0, modsFor(side).runeConduit ?? 0), // Rune of the Conduit (copy count)
    roughCutCopiesFor: (side) => (modsFor(side).runeRoughCut ? flagCopiesOf(side, 'runeRoughCut') : 0), // Set 2 rune Rough Cut
    battleRefractionRepsFor: (side) => {
      // Rune of Battle Refraction: each living Prismcaster repeats a combat Ruby once (golden twice) — the
      // shop-side `rubyExtraCast` convention, read live so a Prismcaster that died stops paying.
      if (!modsFor(side).runeBattleRefraction) return 0;
      return living(side).reduce((n, m) => n + (m.cardId === 'k_prismcaster' ? (m.golden ? 2 : 1) : 0), 0);
    },
    growthBonusFor: (side) => (side === 'player' ? playerState : enemyState).growthBonus ?? 0,
    starCrashBonusFor: (side) => modsFor(side).starCrashBonus ?? { attack: 0, health: 0 },
    onStarCrashCast: (side, caster, target) => runeMeteorStorm(side, caster, target),
    onRubyCast: (side, caster, target, per, attack, health) => runeRubyCastCombat(side, caster, target, per, attack, health),
    alesLastTurnFor: (side) => (side === 'player' ? playerState : enemyState).alesLastTurn ?? 0,
    crit: (sourceUid, mult) => emit({ type: 'proccrit', source: sourceUid, mult }),
    // QUEEN MORRO (Set 3, owner 2026-10-14): "Your spells cast an additional time in combat" (Gilded 2), read LIVE (a
    // dead Morro stops paying) and ADDED to the other extras (Runebloom, Ancient of War), the additive convention.
    spellCastRepsFor: (side) => 1 + spellCastExtra[side], // Queen Morro's Shop-spell extras are added in `castInCombat`
    combatSpellsExtraFor: (side) => combatSpellsExtra(side),
    rubyCastOn: (target, rubies) => { tickMinionQuests(target.side, 'rubyOnSelf', rubies, undefined, target); },
    grantSpellCastExtra: (side, n) => { spellCastExtra[side] += n; },
    lastSpellCastFor: (side) => (side === 'player' ? playerState : enemyState).lastSpellCastId,
    rememberedSpellsFor: (side) => (side === 'player' ? playerState : enemyState).rememberedSpellIds ?? [],
    returnStrongestDead: (side, count, by) => {
      for (let i = 0; i < count; i++) {
        let best: (typeof fallen)[Side][number] | undefined;
        for (const rec of fallen[side]) {
          if (rec.uid === by.uid || resummonedUids.has(rec.uid) || !cards[rec.cardId]) continue;
          if (!best || rec.attack > best.attack) best = rec; // the first to die wins a tie
        }
        if (!best || occupied(side) >= 7) return;
        resummonedUids.add(best.uid);
        summonMinion(side, cards[best.cardId]!, by.uid, undefined, best.golden, true, { attack: best.attack, health: best.maxHealth, maxHealth: best.maxHealth });
      }
    },
    resummonDeadBeasts: (side, count, excludeUid) => {
      // Earliest-first, skipping the caller's own corpse ("other Beasts") and anything already brought back,
      // so a second Colossus Echo doesn't re-raise the same three. `summonMinion` is the shared placement
      // chokepoint, so each returning body fires onSummon, collects tribe auras and respects the 7-slot cap.
      let brought = 0;
      // SNAPSHOT the graveyard before summoning. A resummoned body can die again inside this very loop (it
      // lands in front of a lethal attacker), which pushes a fresh corpse onto `deadBeasts[side]` — iterating
      // the live array therefore feeds itself and never terminates. Caught by the two-Colossi test, which
      // raised 66 bodies instead of 2.
      for (const rec of [...deadBeasts[side]]) {
        if (brought >= count) break;
        if (rec.uid === excludeUid || resummonedUids.has(rec.uid)) continue;
        if (occupied(side) >= 7) break;
        const def = cards[rec.cardId];
        if (!def) continue;
        resummonedUids.add(rec.uid);
        // Rune of the Old Pack: bring the FIRST resummoned Beast back at its full (pre-death) stats, not base.
        // One full-stat return per copy held (boolean-flag family, owner 2026-08-27).
        const copyStats = modsFor(side).oldPack && oldPackUsed[side] < flagCopiesOf(side, 'oldPack') && rec.attack !== undefined && rec.maxHealth !== undefined
          ? { attack: rec.attack, health: rec.maxHealth, maxHealth: rec.maxHealth } : undefined;
        if (copyStats) { oldPackUsed[side] += 1; fireTrigger('oldPack', side); }
        raisedBodies.add(summonMinion(side, def, undefined, undefined, rec.golden, false, copyStats).uid);
        brought += 1;
      }
      return brought;
    },
    triggerRally: (m) => fireFreeRally(m, m.side),
    queueDiscoverCast: (spellId, side) => { discoverCasts[side].push(spellId); },
    gainNextShopBuff: (attack, health, side) => {
      nextShopBuffGain[side].attack += attack;
      nextShopBuffGain[side].health += health;
    },
    matriarchRepsFor: (side) => (modsFor(side).runeMatriarch ? 2 : 1),
    baneDemonWidenFor: (side) => modsFor(side).baneDemonWiden,
    activeTribesFor: (side) => (side === 'player' ? playerState : enemyState).tribes,
    mammothHealthFor: (side) => !!modsFor(side).runeMammoth,
    runeHeldFor: (side, flag) => !!(modsFor(side) as Record<string, unknown>)[flag],
    runePulse: (side, flag) => fireTrigger(flag, side),
    vaultkeeperAllFor: (side) => !!modsFor(side).runeVaultkeeper, // Rune of the Vaultkeeper: the pulse reaches every Dragon
  };

  /**
   * Apply the persistent tribe auras (Kennelmaster's Start-of-Combat Beast aura, Grim's Echo, Solaris's
   * Rally) to a minion that enters play — so a matching Beast summoned, Reborn (Rise), OR resummoned mid-fight
   * all inherit the "wherever they are" buff, not just fresh token summons.
   */
  function applyTribeAuras(minion: Minion): void {
    for (const aura of tribeAuras) {
      if (aura.side === minion.side && (aura.tribe === 'any' || minion.tribe === aura.tribe || minion.tribe2 === aura.tribe || (aura.tribe !== 'neutral' && !!minion.universalTribe))) {
        ctx.buff(minion, aura.attack, aura.health, aura.source);
      }
    }
  }

  /**
   * Dispatch `onSummon` to every LIVING watcher in CURRENT board order, left→right, summoning side first
   * (owner ruling 2026-08-12: after the auras land, the augmenting triggers — Beardsley / King Oona /
   * Groveweaver — fire in board order). Replaces the bus broadcast for this event, whose order was
   * REGISTRATION order and drifted from the visible board as bodies re-slotted and summoned mid-fight.
   *
   * Mirrors the `registerEffect` wrapper's guards for this event: a dead watcher fires nothing, an
   * alignment-gated half stays inert off its side of the sky (alignment is locked at setup, so the
   * per-fire check equals the registration-time one), and iterating each watcher's CURRENT `effects`
   * self-disables handlers an ascension swapped out. Boards are snapshotted so a watcher that summons
   * mid-dispatch can't reshuffle the iteration.
   */
  function emitOnSummonOrdered(minion: Minion, side: Side): void {
    const payload = { minion, side };
    for (const s of [side, side === 'player' ? 'enemy' : 'player'] as Side[]) {
      for (const w of [...boards[s]]) {
        if (w.dead || w.health <= 0) continue;
        for (const effect of [...w.effects]) {
          if (effect.on !== 'onSummon') continue;
          const fn = FACTORIES[effect.do];
          if (!fn) continue;
          if (!alignAllows(effect, w.align)) continue;
          withEffect(w, effect, () => fn(ctx, w, effect.params ?? {}, payload));
        }
      }
    }
  }

  /**
   * Summon one minion (the single summon chokepoint). Because this lives in the summon path, run-wide
   * auras, keyword grants, attack-on-summon and the onSummon event apply to *any* summon (token
   * Deathrattles, `deathrattleFillTribe`'s real minions, Brood Matron, future effects).
   */
  /** XEROX × Ancients: the side's highest-`stat` living minion (ties: the left-most). */
  function xeroxTop(side: Side, stat: 'attack' | 'health'): Minion | undefined {
    let best: Minion | undefined;
    for (const m of boards[side]) if (!m.dead && m.health > 0 && (!best || m[stat] > best[stat])) best = m;
    return best;
  }
  /** XEROX × Ancients: an exact copy of `src` (current combat stats, its keywords, Ward / Rise), beside it. */
  function xeroxCopy(side: Side, src: Minion): void {
    const def = cards[src.cardId];
    if (!def) return;
    // Granted keywords ride along; the Ward / Rise STATE comes from the body (a popped Ward stays popped).
    const kws = src.keywords.filter((k) => k !== 'DS' && k !== 'RW' && ((k !== 'R' && k !== 'RB') || !!src.rebornAvailable));
    summonMinion(side, def, src.uid, kws, src.golden, false, {
      attack: src.attack, health: src.health, maxHealth: src.maxHealth,
      divineShield: src.divineShield, rebornAvailable: src.rebornAvailable,
    });
  }
  function summonMinion(side: Side, card: CardDef, nearUid: string | undefined, grantKeywords?: Keyword[], golden = false, attackNow = false, copyStats?: { attack: number; health: number; maxHealth: number; divineShield?: boolean; rebornAvailable?: boolean; stripReturn?: boolean; handFold?: boolean }, doubled = false, attackFloor?: number): Minion {
    // A GILDED token (golden: true): doubled base stats + the golden flag, for summoners whose golden form
    // upgrades the token rather than the count (Manasaber's 0/4 cubs).
    // Rune of Drakko: a card the side's run re-typed (`cardTribes`) arrives with those types, like its board copies.
    const runTribes = (side === 'player' ? playerState : enemyState).cardTribes?.[card.id];
    const minion = instantiate(
      { cardId: card.id, attack: card.attack * (golden ? 2 : 1), health: card.health * (golden ? 2 : 1), golden, ...(runTribes?.length ? { addedTribes: [...runTribes] } : {}) },
      side, cards, mkUid,
    );
    // Mirrorhide Rhino — an EXACT copy: override to the SOURCE's current combat body (stats + shield/reborn),
    // set BEFORE the summon snapshot so the replay shows the copy at its real stats, not the base card.
    if (copyStats) {
      minion.attack = copyStats.attack;
      minion.health = copyStats.health;
      minion.maxHealth = copyStats.maxHealth;
      if (copyStats.divineShield) minion.divineShield = true;
      if (copyStats.rebornAvailable) minion.rebornAvailable = true;
      // ANCIENT OF GENESIS x Lord of the Risen: the extra body a Rise / Rebirth return summons comes WITHOUT the
      // returning keyword (a printed Rise / Rebirth included), so it is a plain copy that stays dead.
      if (copyStats.stripReturn) {
        minion.keywords = minion.keywords.filter((k) => k !== 'R' && k !== 'RB');
        minion.rebornAvailable = false;
      }
    }
    // Echo summons (a Deathrattle is resolving right now): Rune of the Undertow routes the body onto the
    // immediate-attack queue so it lands + strikes as one beat (the Whelp path). Rune of Aftershocks no
    // longer touches the summon — as of 2026-07-21 it buffs your whole board when an Echo TRIGGERS (see asEcho).
    // (Rune of the Undertow's old echo-summons-attack-immediately behaviour lived here; the 2026-07-31
    // rework grants combat summons WARD instead — see the grant beside the Living Treasure graft below.)
    // Rune of the Hatchery: bodies summoned IN COMBAT come in +3/+3 with Taunt. Applied at the summon site so
    // it lands before the summon snapshot — the replay shows the real body, not the base card.
    //
    // Owner rework 2026-08-03: this used to be gated on `echoDepth > 0` (Echo summons only), which made it
    // dead weight for every summon line that isn't a Deathrattle — Start-of-Combat fills, Rally summons,
    // token generators. Now it covers every combat summon, matching Rune of the Undertow just below (which
    // grants Ward on the same "summoned in combat" scope).
    // `deferred`: this body will queue and be judged against the board cap at LAND time (flushImmediateAttacks),
    // not now. Every other summon is placed inline just below, so the cap it meets is the one standing right now.
    const deferredLanding = !!card.attackOnSummon || attackNow || (!!modsFor(side).gemheartCharge && card.id === 'gemheart-shard');
    const summonGrant = applyCombatSummonGrants(minion, side, deferredLanding);
    if (summonGrant.attackNow) attackNow = true;
    if (summonGrant.ward) grantKeywords = [...(grantKeywords ?? []), 'DS'];
    // Heart of the Mountain: Gemheart Golems attack the instant they land, riding the same `attackNow` queue
    // the Whelp and Rune of the Undertow use — so the summon and its strike land as one beat.
    if (modsFor(side).gemheartCharge && card.id === 'gemheart-shard') attackNow = true;
    // Rune of Living Treasure (owner rework 2026-09-23): your Gemheart Golems gain REBIRTH — the keyword that
    // returns a body ONCE with its full current stats, which is exactly what the 2026-07-31 exact-copy Echo graft
    // was hand-building (Rise was rejected then because it resummons the PRINTED body: a 7/3 shard came back a
    // 1/1). Granted here, before the summon snapshot, to every shard that lands mid-fight; the shards already on
    // the board get theirs in the Start-of-Combat pass. A Rebirth RETURN never comes back through this site (it
    // re-slots the same instance and runs `summonEntryEffects` only), so the chain terminates at one return, as
    // the keyword says.
    if (modsFor(side).runeLivingTreasure && card.id === 'gemheart-shard' && !minion.keywords.includes('RB')) {
      fireTrigger('runeLivingTreasure', side);
      minion.keywords.push('RB');
    }
    // SET 3 RUNE BATCH 3 (owner 2026-09-25): the two aura-style grafts reach bodies SUMMONED mid-fight too ("all
    // friendly Kobolds / Gemheart Golems, now and later"). Board bodies already carry them from the Shop graft
    // (`grantedEffects`, folded in at instantiate); a hand-summoned body may too, so each is added only when absent.
    // Grafted here, before `placeSummon` registers the effects, so the summoned body's Echo / Rally is live at once.
    graftBatch3Runes(minion, card, side);
    rankAndFileTaunt(minion); // Set 3 Undead rune Rank and File: a summoned Footman / Spear Warden has Taunt
    // Aug-11 minion-grant runes — Ward/Taunt on a specific summoner's token. `nearUid` is the summoner's uid
    // (combatArena.summonToken passes self.uid), so these scope to "summoned by your Imp Wranglers / Geode
    // Guardians" rather than every Imp / Golem. Granted before the summon snapshot so the keyword shows frame 1.
    if ((modsFor(side).runeWrangler && card.id === 'impscrap') || (modsFor(side).runeLivingGeode && card.id === 'gemheart-shard')) {
      const summoner = nearUid ? boards[side].find((m) => m.uid === nearUid) : undefined;
      const wardOnly = card.id === 'gemheart-shard' && summoner?.cardId === 'k_geode';
      const wardTaunt = card.id === 'impscrap' && summoner?.cardId === 'dm_wrangler';
      if (wardOnly || wardTaunt) {
        // Two runes share this guard; attribute by which one actually granted, so the right badge bursts.
        fireTrigger(wardTaunt ? 'runeWrangler' : 'runeLivingGeode', side);
        minion.divineShield = true;
        if (!minion.keywords.includes('DS')) minion.keywords.push('DS');
        if (wardTaunt && !minion.keywords.includes('T')) minion.keywords.push('T');
      }
    }
    // ANVILSHADE: the token inherits the summoner's Attack when higher. Applied here, after every summon grant and
    // before the body lands (auras then stack on top at placement), and remembered on the body so `placeSummon`
    // hands it to every extra copy of this summon: Ancient of Genesis / Echo Warden copy "what it summoned", which
    // is a Soldier carrying the inherited Attack, never the printed 3/1 token (owner report 2026-11-21,
    // R-GENESIS-INHERIT-01).
    if (attackFloor !== undefined) {
      minion.inheritedAttack = attackFloor;
      if (attackFloor > minion.attack) minion.attack = attackFloor;
    }
    // Attack-on-summon tokens (Whelp; Steadfast Champion's Spear Warden via `attackNow`) DEFER their whole
    // summon: rather than land + announce here, they queue onto the immediate-attack queue and are placed at
    // the next flushImmediateAttacks — i.e. AFTER the current clash's death cascade fully resolves. So the
    // token's `summon` event and its out-of-turn strike land together, as one discrete beat, never interleaved
    // with the other units' deaths/Deathrattles in the same clash (owner ruling 2026-07-10). Consequence: the
    // token is OFF the board for the rest of the cascade, so a same-clash Deathrattle can no longer buff it
    // before it exists — which also keeps the buff/summon event order consistent for the UI's computeFrame.
    if (card.attackOnSummon || attackNow) {
      /**
       * BOARD CAP AT LAND TIME, SEQUENTIALLY (owner ruling 2026-09-01).
       *
       *   *"if it dies, the next charging soldier now has room and should be summoned and immediately attack …
       *   the second summon from the chicken brawl is still from the first echohorn attack, so both of those
       *   charging soldiers would trigger and attack before the echohorn's actual resolution attack."*
       *
       * Sylus doubles the Echo, so one wind-up queues two chargers. They land ONE AT A TIME (`flushImmediateAttacks`
       * places each and takes its strike inline before the next), so the first can die to its own retaliation and
       * free the slot the second needs. Checking the cap when they were QUEUED read the board before any of them
       * had lived and died, and rejected the second on a fullness that no longer existed by its turn.
       *
       * `placeSummon` re-checks the cap as each one lands and emits `summonOverflow` when there is genuinely no
       * room, so over-cap summons are still lost — just judged at the moment they actually arrive.
       *
       * This replaces the queue-time check added for the 2026-08-11 report (a token landing because the ATTACKER's
       * own death freed the slot). That case is closed a different way now: an on-attack summon flushes during the
       * WIND-UP, before the attacker's clash, so the attacker is still alive and still occupying its slot when the
       * cap is judged — the death that used to make room happens after the decision, not before it.
       */
      pendingAttackOnSummon.push({ summon: { minion, side, card, nearUid, grantKeywords, golden, copyStats, doubled }, seq: immediateSummonSeq++ });
      return minion;
    }
    return placeSummon(minion, side, card, nearUid, grantKeywords, golden, false, copyStats, doubled);
  }

  /**
   * THE "SUMMONED IN COMBAT" BODY GRANTS — Rune of the Hatchery, Rune of Packcraft, Rune of the Spare Chair,
   * Rune of the Food Chain and Rune of the Undertow. One helper, called from EVERY way a friendly body enters
   * play mid-fight: an ordinary summon (`summonMinion`, before the summon snapshot) AND a Rise / Rebirth return
   * (`killOrReborn`, before the `reborn` event). A Rise or Rebirth return IS a summon for every listener that
   * cares about summons (owner 2026-10-06: "rune of the undertow didnt proc on a rising minion. it should, it
   * should also proc on a rebirth minion"; R-SUMMON-RETURN-01). Until then these grants lived inline in
   * `summonMinion`, which a return never passes through (it re-slots the SAME instance), so every one of them
   * silently skipped returning bodies while the summon-entry suite (`summonEntryEffects`) already heard them.
   *
   * Returns the two grants the caller must place itself: `attackNow` (Spare Chair: the body strikes the instant
   * it lands) and `ward` (Spare Chair's Ward, which a normal summon applies through `grantKeywords`).
   */
  function applyCombatSummonGrants(minion: Minion, side: Side, capJudgedElsewhere = false): { attackNow: boolean; ward: boolean } {
    const out = { attackNow: false, ward: false };
    // ANCIENT OF WAR × Rayse (owner 2026-10-09): "Your first 3 summoned minions attack immediately." The first N friendly
    // bodies to enter play this fight (a return included, R-SUMMON-RETURN-01) ride the attacks-immediately queue.
    const sa = modsFor(side).ancientSummonsAttack;
    if (sa && minion.side === side && summonsAttackUsed[side] < sa.count) {
      summonsAttackUsed[side] += 1;
      out.attackNow = true;
      fireTrigger(ANCIENT_CAP_SPENT_FLAG, side); // the power's "(N left this combat)" ticks live
      ancientProc(side); // RAYSE × WAR fires (R-FX-ANCIENT-PROC-01)
    }
    const hatch = modsFor(side).runeHatchery;
    if (hatch) {
      fireTrigger('runeHatchery', side); // owner call 2026-08-19: a continuous modifier bursts on each body it buffs
      minion.attack += hatch.attack;
      minion.health += hatch.health;
      minion.maxHealth = Math.max(minion.maxHealth ?? minion.health, minion.health);
      if (!minion.keywords.includes('T')) minion.keywords.push('T');
    }
    // Rune of Packcraft (owner rework 2026-08-04): bodies summoned IN COMBAT come in +6/+6. Applied here, next
    // to the Hatchery grant, for the same two reasons: it lands before the summon snapshot (so the replay shows
    // the real body rather than the base card), and it is in place before the token can attack — a Whelp or a
    // Gemheart Golem that strikes the instant it lands would otherwise swing at its base Attack.
    //
    // It USED to be an `onSummon` bus listener that buffed your whole Beast line whenever a Beast was summoned.
    // That shape can't express "the minion you summoned gets +6/+6": by the time `onSummon` fires the body is
    // already on the board and already snapshotted, and the old version was tribe-gated besides.
    //
    // OWNER REWORK 2026-09-23: ESCALATING. The body gains the CURRENT level (starts +2/+1), then the level grows
    // by the printed step — "improve this permanently": the grown level rides back into the run
    // (`packcraftLevel` carry-back) so the next fight's first summon starts from it. Both the grant and the step
    // land once per copy held (boolean-flag family, owner 2026-08-27). The enemy side runs its own level off
    // its snapshot and only accumulates (no run to persist to).
    if (modsFor(side).runePackcraft) {
      fireTrigger('runePackcraft', side); // as Hatchery — owning both pops both badges on the same summon, which is true
      const copies = flagCopiesOf(side, 'runePackcraft');
      const lvl = packcraftLevel[side];
      minion.attack += lvl.attack * copies;
      minion.health += lvl.health * copies;
      minion.maxHealth = Math.max(minion.maxHealth ?? minion.health, minion.health);
      packcraftLevel[side] = { attack: lvl.attack + PACKCRAFT_BASE.attack * copies, health: lvl.health + PACKCRAFT_BASE.health * copies };
    }
    // RUNE OF THE SPARE CHAIR: a board that started FULL-but-one (exactly 6) has kept a seat open, and the
    // first body to take it arrives Warded and swinging. `startCount` is the start-of-combat size, so a board
    // that reaches 6 by losing a minion mid-fight doesn't qualify — "begin combat with exactly 6".
    // One qualifying summon per copy held (boolean-flag family, owner 2026-08-27).
    if (modsFor(side).runeSpareChair && spareChairUsed[side] < flagCopiesOf(side, 'runeSpareChair') && startCount[side] === 6) {
      spareChairUsed[side] += 1;
      out.attackNow = true;
      out.ward = true;
      fireTrigger('runeSpareChair', side);
    }
    // Rune of Living Treasure: your Gemheart Golems enter with Rise — the keyword IS "summon an exact copy of
    // this without Echo", so this reuses Rise rather than stamping a bespoke Deathrattle onto the token.
    // Rune of the Food Chain (owner rework 2026-09-23): the FIRST body summoned this combat gains the stats of
    // the side's left-most LIVING Demon, read at this moment (its current Attack/Health) — no longer captured
    // at Start of Combat. First summon only: a summon with no living Demon spends the one chance and pays
    // nothing, which is what the text says. The captured stats land × copies held (boolean-flag family).
    //
    // LANDED SUMMONS ONLY (owner 2026-10-08: "this should only work on first actual summon on board, not an
    // overflow"; R-FOODCHAIN-LANDED-01): a summon lost to the 7-slot cap is not the first summon and does not spend
    // the chance — the same gate as Rune of the Undertow below. A deferred (attack-on-summon) body that took it and
    // then overflows at land time hands it back in `placeSummon`. A Rise / Rebirth return always lands.
    const overflowsNow = !capJudgedElsewhere && !out.attackNow && occupied(side) >= 7;
    if (modsFor(side).runeFoodChain && !foodChainUsed[side] && !overflowsNow) {
      foodChainUsed[side] = true;
      foodChainTaken.add(minion);
      // `m !== minion`: a returning Demon (Rise / Rebirth) is already back on the board — it never feeds itself.
      const demon = boards[side].find((m) => m !== minion && !m.dead && m.health > 0 && (m.tribe === 'demon' || m.tribe2 === 'demon' || !!m.universalTribe));
      if (demon) {
        const fcN = flagCopiesOf(side, 'runeFoodChain');
        fireTrigger('runeFoodChain', side);
        minion.attack += demon.attack * fcN;
        minion.health += demon.health * fcN;
        minion.maxHealth = Math.max(minion.maxHealth ?? minion.health, minion.health);
      }
    }
    // Rune of the Undertow (owner sheet 2026-07-31): minions summoned in combat arrive with Ward. Granted
    // BEFORE the summon event is emitted, so the snapshot carries the shield from the first frame.
    // RUNE OF THE UNDERTOW — capped at 4 Wards a combat (owner ruling 2026-08-08; it was unbounded, so a
    // token engine warded its whole cascade). Per side and per fight, counting only the bodies that actually
    // TAKE a Ward: a summon that already had one costs nothing from the allowance.
    //
    // ONLY BODIES THAT ACTUALLY LAND (owner bug 2026-10-08: "rune of the undertow needs to work every round, i think
    // it's only working for 4 total uses"; R-UNDERTOW-LANDED-01). A summon onto a FULL board is lost
    // (`summonOverflow`), so it was never "summoned" and must not spend the allowance. It used to: a 7-wide token
    // board burned all 4 Wards on overflowed tokens, so the bodies that did land arrived bare, fight after fight.
    // An inline summon meets the cap right now, so a full board skips it here (no Ward, no pulse). A deferred one
    // (attack-on-summon queue) is judged when it lands; `placeSummon` refunds its Ward if it overflows then. A
    // Rise / Rebirth return always lands (its body still holds its own slot), so it passes `capJudgedElsewhere`.
    const undertow = modsFor(side).runeUndertow;
    if (undertow && !overflowsNow && !minion.divineShield && undertowUsed[side] < (typeof undertow === 'number' ? undertow : 4)) {
      fireTrigger('runeUndertow', side);
      undertowUsed[side] += 1;
      undertowWarded.add(minion);
      undertowFresh.add(minion);
      minion.divineShield = true;
      if (!minion.keywords.includes('DS')) minion.keywords.push('DS');
    }
    return out;
  }

  /** The return-path twin of a placed summon's arrival rules: a Rise / Rebirth return re-slots the SAME instance
   *  (it never passes `summonMinion` / `placeSummon`), so this runs, in the placed summon's order, the "summoned in
   *  combat" grants (`applyCombatSummonGrants`; Spare Chair's Ward applied straight onto the body), then Solid
   *  Ground, then the foe's Containment pin — all BEFORE the `reborn` event, which carries the resulting body.
   *  Returns whether the body must strike the instant it lands (the caller queues it after `reborn`). */
  function returnSummonGrants(minion: Minion): { attackNow: boolean } {
    const g = applyCombatSummonGrants(minion, minion.side, true); // a return already holds its slot: it always lands
    if (g.ward) {
      minion.divineShield = true;
      if (!minion.keywords.includes('DS')) minion.keywords.push('DS');
    }
    applySolidGround(minion, minion.side);
    applyContainment(minion, minion.side);
    rankAndFileTaunt(minion); // Set 3 Undead rune Rank and File: a return is a summon (its printed keywords came back)
    return { attackNow: g.attackNow };
  }



  /** SOLID GROUND (spell): the first N minions YOU summon this fight land bigger. Counted down per body, so a wave
   *  of tokens spends it in arrival order and the 4th arrives plain. Side-general: it is the SUMMONING side's own
   *  banked charges that pay. Shared by `placeSummon` and the Rise / Rebirth returns (R-SUMMON-RETURN-01). */
  function applySolidGround(minion: Minion, side: Side): void {
    const sg = modsFor(side);
    if ((sg.solidGroundLeft ?? 0) > 0) {
      const amt = sg.solidGroundStat ?? 4;
      sg.solidGroundLeft = (sg.solidGroundLeft ?? 0) - 1;
      ctx.buff(minion, amt, amt, 'Solid Ground');
    }
  }
  /** CONTAINMENT RUNE (spell): the FIRST body the OPPOSING side summons is pinned to 1/1 — the flag lives on the
   *  CASTER's mods and fires on their opponent's summon. One-shot: spent on that summon whatever it was, which is
   *  the gamble (a throwaway token can eat it). A Rise / Rebirth return is a summon too (R-SUMMON-RETURN-01). */
  function applyContainment(minion: Minion, side: Side): void {
    const foeMods = modsFor(OTHER[side]);
    if (foeMods.containFirstEnemySummon) {
      foeMods.containFirstEnemySummon = false;
      minion.attack = 1;
      minion.health = 1;
      minion.maxHealth = 1;
      emit({ type: 'sc', source: minion.uid, text: 'Contained (1/1)' });
    }
  }

  /** A BODY WITH NO ROOM: log which one it was (display only, R-SQUATIMUS-WRAITHS-01), then tell the Overflow watchers. The one
   *  way an Overflow is announced, so the replay always knows whose picture to show. */
  function overflowed(side: Side, body: { cardId: string; golden?: boolean }, source: string | undefined): void {
    emit({ type: 'overflow', side, cardId: body.cardId, ...(body.golden ? { golden: true as const } : {}), ...(source ? { source } : {}) });
    bus.emit('summonOverflow', { side });
  }

  /**
   * Land an already-instantiated summon on the board: board-cap check, splice, auras, granted keywords,
   * effect registration, the `summon` event, quest tallies, onSummon + tribe auras, the attack-on-summon
   * strike-queue push, and Echo Warden doubling. Split out of summonMinion so attack-on-summon tokens can
   * DEFER to flushImmediateAttacks (which calls this at flush time) while plain summons run it inline.
   */
  function placeSummon(minion: Minion, side: Side, card: CardDef, nearUid: string | undefined, grantKeywords: Keyword[] | undefined, golden: boolean, attackNow: boolean, copyStats: { attack: number; health: number; maxHealth: number; divineShield?: boolean; rebornAvailable?: boolean; handFold?: boolean } | undefined, doubled: boolean): Minion {
    // Board cap of 7 (handoff A.2): a full board can't receive summons — but Flowing Monk pays off
    // on the wasted body (the combat half of its recruit overflow buff). `occupied`, not `living`: a body
    // mid-Rise still holds its slot (owner 2026-09-09).
    const fromHand = pendingHandSummon[side];
    pendingHandSummon[side] = false; // consumed by THIS placement, landed or not
    if (occupied(side) >= 7) {
      // Rune of the Undertow: a deferred body that took a Ward at queue time but never landed gives it back
      // (R-UNDERTOW-LANDED-01) — the allowance counts bodies that were really summoned.
      if (undertowWarded.delete(minion)) undertowUsed[side] -= 1;
      rubiesOnLanding.delete(minion); // Goleming: an overflowed Golem takes its Rubies with it
      // Rune of the Food Chain: likewise, a deferred body that never landed was not the first summon
      // (R-FOODCHAIN-LANDED-01) — the chance re-opens for the next body that does land.
      if (foodChainTaken.delete(minion)) foodChainUsed[side] = false;
      overflowed(side, minion, nearUid);
      // Rune of Overflow: a summon that does not fit buffs your whole board PERMANENTLY. Buffed live here so it
      // matters this fight, and banked for the carry-back so it survives the settle — the word "permanently" is
      // the whole card, and a combat-only buff would silently drop it.
      const ov = modsFor(side).runeOverflow ?? 0;
      if (ov > 0) {
        nextStep(); fireTrigger('runeOverflow', side);
        for (const m of boards[side]) if (!m.dead && m.health > 0) ctx.buff(m, ov, ov, 'Overflow');
        boardBuffGain[side].attack += ov; boardBuffGain[side].health += ov;
      }
      // ANCIENT OF GENESIS x Lord of the Risen (owner 2026-09-26: "make sure these count as overflows"): the extra
      // body is still summoned, so on a full board it is a REAL overflow of its own (every overflow watcher hears it).
      summonGenesisExtras(side, card, nearUid, grantKeywords, golden, attackNow, copyStats, doubled, minion.inheritedAttack);
      return minion;
    }
    if (boards[side].length >= BODY_GUARD) {
      // BODY GUARD: a runaway summon loop stops here, silently (see BODY_GUARD). Same bookkeeping as an overflow.
      if (undertowWarded.delete(minion)) undertowUsed[side] -= 1;
      rubiesOnLanding.delete(minion);
      if (foodChainTaken.delete(minion)) foodChainUsed[side] = false;
      return minion;
    }
    const arr = boards[side];
    let index = arr.length;
    if (nearUid) {
      const near = arr.findIndex((x) => x.uid === nearUid);
      if (near >= 0) index = near + 1;
    }
    arr.splice(index, 0, minion);
    // AVENGE COUNTS FROM ARRIVAL (owner report 2026-08-24): a minion SUMMONED mid-combat must not inherit the
    // side's running death tally, or an Avenge body summoned onto a board that has already lost N minions fires
    // the instant it lands — Bullseye/Mammoth rolling a 7/7 Solaris that immediately Wards + strikes, or a
    // summoned Dunkey instantly summoning an Armadiyo. It is the SAME rule a Rise already uses (see
    // `avengeBaseline` at the killOrReborn site): everything before this body existed is not its progress.
    // The initial board never reaches placeSummon, so start-of-fight minions keep baseline 0 and count from the
    // opening — exactly as before.
    minion.avengeBaseline = deaths[side];
    if (!copyStats) applyAuras(minion, true); // a plain summon starts from base; an exact copy already carries its final stats
    // A HAND card's stats are its run stats: the baked auras are in them, the FOLDED ones (the Undead Aura, Grim Toast,
    // this fight's per-card stacks) are not (the Shop folds them on display and on the board). So a body summoned FROM
    // HAND takes the folded auras on top, exactly as a board body does at the opening (`applyAuras(m, false)`), never
    // the baked ones twice (owner 2026-10-23, R-HAND-GRANT-SUMMON-01: "an undead card granted to hand mid fight would
    // still inherit undead aura buffs").
    else if (copyStats.handFold) applyAuras(minion, false);
    // SOLID GROUND (spell): the first N minions YOU summon this fight land bigger. Counted down per body, so a
    // wave of tokens spends it in arrival order and the 4th arrives plain.
    // Side-general: it is the SUMMONING side's own banked charges that pay.
    applySolidGround(minion, side);
    applyContainment(minion, side);
    // Grant keywords (e.g. Taunt from Broodmother) BEFORE snapshotting so the UI sees them from frame 1.
    if (grantKeywords) {
      for (const kw of grantKeywords) {
        if (!minion.keywords.includes(kw)) {
          minion.keywords.push(kw);
          if (kw === 'DS') minion.divineShield = true;
          // A Resilient Ward is always a Ward too (see the `RW` keyword).
          if (kw === 'RW') { minion.divineShield = true; if (!minion.keywords.includes('DS')) minion.keywords.push('DS'); }
        }
      }
    }
    registerEffects(minion);
    emit({ type: 'summon', minion: snapshot(minion), side, index, source: nearUid, ...arrivedWarded(minion) });
    // CINDARA × FORTUNE: "Whenever you summon a Whelp, gain 1 Gold next turn." Every Cindara Whelp that lands this fight.
    const whelpGold = card.id === 'cindarawhelp' ? modsFor(side).ancientHoard?.whelpGold ?? 0 : 0;
    if (whelpGold > 0) {
      ancientProc(side);
      ctx.grantBonusGold(whelpGold, side, minion.uid);
    }
    // RUNE OF DREAMED GRAVES (set 3 batch 2, 2026-09-16): the FIRST minion summoned from the hand each combat
    // gains Rebirth. Granted on the placed body, as a foldable `keyword` grant on its own beat, once per fight.
    if (fromHand && !dreamedGravesUsed[side] && modsFor(side).runeDreamedGraves && !minion.keywords.includes('RB')) {
      dreamedGravesUsed[side] = true;
      nextStep(); fireTrigger('runeDreamedGraves', side);
      minion.keywords.push('RB');
      emit({ type: 'keyword', target: minion.uid, keyword: 'RB' });
    }
    // RUNE OF THE OPEN HAND (set 3 batch 2, tranche D, 2026-09-16): EVERY minion summoned from the hand that lands
    // gives its CURRENT stats to another random friendly minion. Read at the same `pendingHandSummon` moment as
    // Dreamed Graves (a Spirit hand-summon, Rope Wrangler's Echo, the Waking Reserve's copy), after the keyword
    // grant above so the Rebirth pill and the gift sit on separate beats. One grant per copy held (boolean-flag
    // family, owner 2026-08-27), each to a fresh random receiver; nothing with no other living friendly.
    if (fromHand && modsFor(side).runeOpenHand) {
      for (let k = 0; k < flagCopiesOf(side, 'runeOpenHand'); k++) {
        const others = boards[side].filter((m) => m !== minion && !m.dead && m.health > 0);
        if (others.length === 0) break;
        const t = others[ctx.rng.int(others.length)]!;
        nextStep(); fireTrigger('runeOpenHand', side);
        ctx.buff(t, minion.attack, minion.health, 'Open Hand');
      }
    }
    // RUNE OF THE KINDRED RALLY (Set 3 new-concept Epic, owner 2026-11-23): "When you summon a minion from your hand in
    // combat, trigger your left-most Rally." The same landed-from-hand moment as the Open Hand, after it: the left-most
    // living Rally body (the arrival itself when it is the left-most) fires a free Rally once per copy held, every Rally
    // multiplier folded (`fireFreeRally`). Bounded: a hand card summons once per combat, so a Rally that summons from
    // the hand (Seedling Spirit) chains at most once per hand card. No Rally body: nothing (no pulse).
    if (fromHand && modsFor(side).runeKindredRally) {
      const lead = boards[side].find((m) => canRally(m));
      if (lead) {
        nextStep(); fireTrigger('runeKindredRally', side);
        for (let k = 0; k < flagCopiesOf(side, 'runeKindredRally'); k++) { if (canRally(lead)) fireFreeRally(lead, side); }
      }
    }
    summonEntryEffects(minion, side);
    // GOLEMING: a deferred Golem's owed Rubies are cast as it lands (before its strike), on their own beat.
    const owed = rubiesOnLanding.get(minion);
    if (owed) { rubiesOnLanding.delete(minion); nextStep(); playRubyOn(ctx, minion, minion, owed); }
    // Attack-on-summon (Whelp) / `attackNow` (Spear Warden): the immediate strike is NOT queued here. We only
    // reach placeSummon for these tokens from flushImmediateAttacks (they defer in summonMinion), which strikes
    // the placed body inline right after this returns — so the token summons, then swings, before the next
    // deferred token lands (preserving the sequential board-cap "room after the first has attacked" logic).
    // Echo Warden: while it's on your board, "your summons trigger one more time" — each successful summon spawns
    // an extra copy (the copy carries `doubled=true`, so it never re-triggers). Golden Echo Warden adds two; each
    // Echo Warden stacks. Either side (R-SYMMETRY-01: it was player-only, so a served Echo Warden did nothing).
    // A full board short-circuits above (no room).
    if (!doubled) {
      let extra = 0;
      const wardens: string[] = [];
      for (const m of boards[side]) if (m !== minion && !m.dead && m.health > 0 && m.cardId === 'echowarden') { extra += m.golden ? 2 : 1; wardens.push(m.uid); }
      if (extra > 0) logEpicFire({ log: emit }, wardens); // R-FX-EPIC-FIRE-01
      for (let k = 0; k < extra; k++) summonMinion(side, card, minion.uid, grantKeywords, golden, attackNow, copyStats, true, minion.inheritedAttack);
    }
    summonGenesisExtras(side, card, minion.uid, grantKeywords, golden, attackNow, copyStats, doubled, minion.inheritedAttack);
    return minion;
  }

  /**
   * ANCIENT OF GENESIS x Lord of the Risen (owner 2026-09-26: "Your summons summon an extra minion in combat. adds 1
   * to any and all summon effects in combat, including rise"; "this also makes echo summons summon an extra body").
   * Every summon this side makes summons `ancientSummonExtra` more copies of what it summoned, through the normal
   * summon path (`summonMinion`): the copy lands beside it, counts as a summon for every watcher and tally, and on
   * a full board is a real overflow. A copy carries `doubled`, so it never makes copies of its own (Echo Warden's
   * guard). Called from BOTH halves of `placeSummon` (landed or overflowed).
   */
  function summonGenesisExtras(side: Side, card: CardDef, nearUid: string | undefined, grantKeywords: Keyword[] | undefined, golden: boolean, attackNow: boolean, copyStats: Parameters<typeof summonMinion>[6], doubled: boolean, attackFloor?: number): void {
    const n = doubled ? 0 : summonExtraFor(side);
    for (let k = 0; k < n; k++) summonMinion(side, card, nearUid, grantKeywords, golden, attackNow, copyStats, true, attackFloor);
  }

  /** ANCIENT OF GENESIS: how many extra copies THIS summon makes (`ancientSummonExtra`), spending one from Rayse's
   *  `ancientSummonExtraLimit` budget when the side has one (the first N summons only). 0 once it is spent. */
  const summonExtraBudget: Record<Side, number | undefined> = sideReset(() => ({
    player: modsFor('player').ancientSummonExtraLimit,
    enemy: modsFor('enemy').ancientSummonExtraLimit,
  }));
  function summonExtraFor(side: Side): number {
    const n = modsFor(side).ancientSummonExtra ?? 0;
    if (n <= 0) return 0;
    // RAYSE × GENESIS (owner 2026-11-16: "only when you have room"): no free slot, no copy, and the budget is kept.
    if (modsFor(side).ancientSummonExtraNeedsRoom && occupied(side) >= 7) return 0;
    const left = summonExtraBudget[side];
    if (left !== undefined) {
      if (left <= 0) return 0;
      summonExtraBudget[side] = left - 1;
      fireTrigger(ANCIENT_CAP_SPENT_FLAG, side); // the power's "(N left this combat)" ticks live
    }
    ancientProc(side); // RISEN / RAYSE × GENESIS fires: every caller summons the extras next (R-FX-ANCIENT-PROC-01)
    return n;
  }

  /** ANCIENT OF GENESIS for a RETURN (a Rise or a Rebirth, which re-slot the same body rather than place a new
   *  one): one more copy of the returned body beside it, at its return stats, WITHOUT the returning keyword. When
   *  the return itself overflowed (`overflow`), the copy is attempted too, so it overflows as well. */
  function summonReturnExtras(minion: Minion, overflow = false): void {
    const def = cards[minion.cardId];
    if (!def) return;
    const n = summonExtraFor(minion.side);
    if (n <= 0) return;
    const hp = Math.max(1, overflow ? 1 : minion.health);
    const stats = { attack: minion.attack, health: hp, maxHealth: Math.max(hp, minion.maxHealth), divineShield: !overflow && minion.divineShield, stripReturn: true };
    const kws = minion.keywords.filter((k) => k !== 'R' && k !== 'RB');
    for (let k = 0; k < n; k++) summonMinion(minion.side, def, minion.uid, kws, !!minion.golden, false, stats, true);
  }

  /**
   * Everything that fires when a minion ENTERS PLAY — the single summon-entry suite, called from BOTH the
   * normal placement chokepoint (`placeSummon`) and the Rise return (`killOrReborn`). A minion that Rises IS
   * a summon (owner ruling 2026-08-12, closing the earlier "quest count only" carve-out): it fires onSummon
   * watchers (Beardsley / King Oona / Groveweaver / Broodwright), advances the Zoo ordinal and the Remains
   * counter, collects Emberline's bank, can be Second Litter's first Beast, and takes Savagery / Jungle /
   * Wolvie — exactly like any other body entering play.
   */
  /** Summoning Bulwark: the first N bodies each side summons this combat gain Taunt. Decremented on the GRANT
   *  (a body that already has Taunt does not burn one), so the spell delivers N Taunts, not N attempts. */
  const summonTauntsLeft: Record<Side, number> = sideReset(() => ({
    player: playerState.questMods?.summonTaunts ?? 0,
    enemy: enemyState.questMods?.summonTaunts ?? 0,
  }));
  /** ANCIENT OF WAR × Rayse: friendly summons that have already used the "attacks immediately" grant this fight. */
  const summonsAttackUsed: Record<Side, number> = sideReset(() => ({ player: 0, enemy: 0 }));
  /**
   * DECOY (keyword `DY`, owner 2026-12-19, R-DECOY-01): *"When this minion is summoned, the attacker hits this first. if
   * it kills it, it then attacks its first target, too."* Each side's Decoys SUMMONED this fight, in arrival order (first
   * summoned, first to step in). A Decoy enters the queue at the one summon-entry chokepoint below, so a token, a hand
   * summon, a Reclaim and a Rise (a Rise IS a summon, owner 2026-08-12) all count; the opening board never does ("when
   * summoned"). The next enemy attack at that side takes the first live, attackable one off the queue (`takeDecoy`).
   */
  const pendingDecoys: Record<Side, Minion[]> = sideReset(() => ({ player: [] as Minion[], enemy: [] as Minion[] }));
  /** DECOY: the first live Decoy waiting on `side`, taken off the queue (spent). A dead or removed one is dropped; a
   *  Stealthed one cannot be attacked, so it keeps its place and the next one steps in. */
  function takeDecoy(side: Side): Minion | undefined {
    const q = pendingDecoys[side];
    for (let i = 0; i < q.length; ) {
      const m = q[i]!;
      if (m.dead || m.health <= 0 || !boards[side].includes(m) || !m.keywords.includes('DY')) { q.splice(i, 1); continue; }
      if (m.keywords.includes('ST')) { i += 1; continue; }
      q.splice(i, 1);
      return m;
    }
    return undefined;
  }
  function summonEntryEffects(minion: Minion, side: Side): void {
    syncUnityCombat(side); // Rune of Unity: a summon can complete the full house, and a new body joins it
    if (minion.keywords.includes('DY') && !minion.dead && !pendingDecoys[minion.side].includes(minion)) pendingDecoys[minion.side].push(minion);
    if (summonTauntsLeft[side] > 0 && !minion.dead && !minion.keywords.includes('T')) {
      summonTauntsLeft[side] -= 1;
      minion.keywords.push('T');
      emit({ type: 'keyword', target: minion.uid, keyword: 'T' });
    }
    summonOrdinal[side] += 1; // before onSummon fires, so Rune of the Zoo reads THIS summon's ordinal
    {
      bumpQuestTally('summonCombat', minion, side); // "Summon N minions in combat" quests
      tickMinionQuests(side, 'summonCombat', 1, minion); // QUEST (minion keyword): the same summons, per Quest minion
      tickMinionQuests(side, 'summon', 1, minion); // QUEST (minion keyword): "summon N" counts in every phase (Season 1 Moshmellows)
      // Rune of the Remains / Rune of Reinvestment both key off friendly summons. Counted here, at the single
      // entry chokepoint, so a token, a Rise and a resummon all count exactly once each.
      if (minion.side === side) {
        summonCount[side] += 1;
        if (modsFor(side).ancientCountSummons) summonLog[side] += 1; // ANCIENT OF TIME x Lord of the Risen
        // Rune of Reinvestment (owner text 2026-09-23: "When you summon a minion in combat…"): the badge pulses
        // on EACH friendly summon; the Shop buff itself is still paid once at settle (× summons), see below.
        const reinvest = modsFor(side).runeReinvestment;
        if (reinvest) fireTrigger('runeReinvestment', side, undefined, { attack: reinvest.attack, health: reinvest.health });
        const remains = modsFor(side).runeRemains ?? 0;
        if (remains > 0 && summonCount[side] % 5 === 0) {
          fireTrigger('runeRemains', side, undefined, { attack: remains, health: remains });
          ctx.gainTavernBuy(remains, remains, side, undefined, 'Remains');
        }
      }
      if (cards[minion.cardId]?.imp) {
        impsSummoned[side] += 1; questEventsFor[side].push({ step: stepN, kind: 'summonImp', tribes: [] }); // Imp Census / Implosion / Pit Without End
        // R-COMBAT-GOLD-EVENT-01: Rune of Ashen Payroll's 1 Gold next turn per Imp, logged now (report only; settle pays
        // off `impsSummoned`).
        if (modsFor(side).runeAshenPayroll) emit({ type: 'bonusGold', side, amount: 1, source: minion.uid });
      }
    }
    pitchforksOnSummon(minion, side); // Set 2 rune Pitchforks: a summoned Imp deals 3 damage to 2 enemies
    // RUNE OF THE RETURNING PACK: every Nth BEAST you summon this combat hands over a random Beast next shop.
    // Counted at this single summon chokepoint, so a token, a Rise and a resummon each count exactly once —
    // the same contract the Remains / Reinvestment counters above rely on. Either side: `grantRandomMinion`
    // rides the side's hand grants.
    const packN = modsFor(side).runeReturningPack ?? 0;
    if (packN > 0 && minion.side === side
        && (minion.tribe === 'beast' || minion.tribe2 === 'beast' || (!!minion.universalTribe || !!cards[minion.cardId]?.universalTribe))) {
      packSummonTick[side] += 1;
      // The live meter (owner ask 2026-12-03): every counted Beast moves the rune's x/N on this beat, and the payout
      // beat reads 0 (it resets, never holds full). Emitted HERE, the one place it counts, so the badge, the
      // tooltip, a spectator and a skipped replay all read the engine's own number.
      emit({ type: 'runeMeter', side, flag: 'runeReturningPack', count: packSummonTick[side] % packN, per: packN });
      if (packSummonTick[side] % packN === 0) {
        fireTrigger('runeReturningPack', side);
        // Same meter, one Beast per copy held (owner revise 2026-08-27: "2 rune of the returning
        // pack, every 6 beast summons you'd get 2 random beasts"; the threshold is 5 since owner 2026-12-03).
        ctx.grantRandomMinion(flagCopiesOf(side, 'runeReturningPack'), 'beast', side, undefined, minion.uid);
      }
    }
    // RUNE OF EMBERLINE, the paying half: the next Imp to arrive inherits the banked stats, once per combat.
    if (modsFor(side).runeEmberline && !emberlinePaid[side] && emberlineBank[side] && cards[minion.cardId]?.imp
        && !minion.dead) {
      const bank = emberlineBank[side]!;
      emberlinePaid[side] = true;
      fireTrigger('runeEmberline', side);
      // The banked stats land once per copy held (boolean-flag family, owner 2026-08-27).
      const el = flagCopiesOf(side, 'runeEmberline');
      ctx.buff(minion, bank.attack * el, bank.health * el, 'Emberline');
    }
    // ── ORDER (owner ruling 2026-08-12) ──────────────────────────────────────────────────────────────────
    // AURAS FIRST: the "wherever they are" buffs (Grim / Kennelmaster / Solaris) are always-present state, so
    // they land on the arriving body before ANY augmenting trigger reads it. A 0/2 Void Cub arriving after
    // Grim died becomes 8/10 FIRST — and only then do Oona / Savagery / Jungle double the grown stats. (Oona
    // used to fire off the pre-aura body because the onSummon bus ran before the aura pass.)
    applyTribeAuras(minion);
    // …THEN the augmenting onSummon watchers, in CURRENT board order left→right (bus order was registration
    // order, which drifts from the visible board as bodies re-slot and summon).
    emitOnSummonOrdered(minion, side);
    // RUNE OF THE RUNEBOUND BROOD (owner 2026-10-21): "Drake Pups you summon cast Runebind on themselves." Every Drake
    // Pup arriving on this side (a Seed Echo, a copy, a return) casts Runebind on itself once per copy held, after its
    // own arrival watchers. The Shop twin is `runeboundBroodShop` (sim/recruit.ts).
    if (minion.cardId === SEED_TOKEN_ID && minion.side === side && modsFor(side).runeRuneboundBrood) {
      for (let k = 0; k < flagCopiesOf(side, 'runeRuneboundBrood'); k++) {
        if (minion.dead || minion.health <= 0) break;
        nextStep(); fireTrigger('runeRuneboundBrood', side);
        runeCastRunebind(minion, 'rune_runebound_brood', 'Runebound Brood');
      }
    }
    // ANCIENT OF DEATH × Robin: "Summoned minions gain +3/+2 for every count of Spoils this turn." Every friendly summon
    // (this chokepoint: a token, a Rise, a resummon) gains the turn's live amount, after its own watchers (the Shop's
    // Den Marker order), a combat buff.
    const spoilsGain = modsFor(side).ancientSummonGain;
    if (spoilsGain && minion.side === side && !minion.dead && (spoilsGain.attack > 0 || spoilsGain.health > 0)) {
      ancientProc(side); // RAYSE × FORTUNE fires (its only source today, R-FX-ANCIENT-PROC-01)
      ctx.buff(minion, spoilsGain.attack, spoilsGain.health, spoilsGain.label);
    }
    // ANCIENT OF BONDS × Rayse (owner 2026-10-09): "When a minion is summoned in combat, give 2 friendly minions +3/+3."
    // N distinct random OTHER living friendly minions (the arriving body never picks itself), a combat buff.
    const sbo = modsFor(side).ancientSummonBuffOthers;
    if (sbo && minion.side === side) {
      const pool = boards[side].filter((m) => m !== minion && !m.dead && m.health > 0);
      if (pool.length > 0) {
        const draw = grantRngFor(side);
        const chosen: Minion[] = [];
        for (let i = 0; i < sbo.count && pool.length > 0; i++) chosen.push(pool.splice(draw.int(pool.length), 1)[0]!);
        nextStep();
        ancientProc(side); // RAYSE × BONDS fires (R-FX-ANCIENT-PROC-01)
        for (const m of chosen) ctx.buff(m, sbo.attack, sbo.health, sbo.label);
      }
    }
    // RUNE OF THE SECOND LITTER: the FIRST Beast summoned each combat summons another copy. `doubled: true`
    // on the copy is the standard no-recursion guard (Echo Warden's) — the copy must not itself be "the first
    // Beast" and spawn a third. Fired after the triggers so the copy is made from the body as it landed.
    if (modsFor(side).runeSecondLitter && !secondLitterUsed[side] && !minion.dead
        && (minion.tribe === 'beast' || minion.tribe2 === 'beast' || (!!minion.universalTribe || !!cards[minion.cardId]?.universalTribe))) {
      const def = cards[minion.cardId];
      if (def) {
        secondLitterUsed[side] = true;
        fireTrigger('runeSecondLitter', side);
        // One extra copy per rune copy held (boolean-flag family, owner 2026-08-27). `doubled: true` still
        // keeps every copy from counting as "the first Beast".
        for (let k = 0; k < flagCopiesOf(side, 'runeSecondLitter'); k++) {
          summonMinion(side, def, minion.uid, [...minion.keywords], !!minion.golden, false,
            { attack: minion.attack, health: minion.maxHealth ?? minion.health, maxHealth: minion.maxHealth ?? minion.health }, true);
        }
      }
    }
    // RUNE OF SAVAGERY: a Beast summoned in combat doubles its Attack — applied LAST, after the summon
    // watchers and the tribe auras have paid out (owner ruling 2026-08-07).
    //
    // It used to run FIRST, which is why the rune read as doing nothing: the body was doubled at its bare
    // arrival stats, then Groveweaver's +3/+3 and every aura landed on top un-doubled. A Beast arriving 1/1
    // beside a Groveweaver went 1 → 2 → 5 Attack, when the rune's whole point is that it should go
    // 1 → 4 → 8. Doubling last is what makes it compose with the summon payoffs it is meant to reward.
    if (modsFor(side).runeSavagery && minion.attack > 0 && !minion.dead
        && (minion.tribe === 'beast' || minion.tribe2 === 'beast' || (!!minion.universalTribe || !!cards[minion.cardId]?.universalTribe))) {
      fireTrigger('runeSavagery', side);
      // One doubling per copy held (boolean-flag family, owner 2026-08-27) — each reads the grown Attack.
      for (let k = 0; k < flagCopiesOf(side, 'runeSavagery'); k++) ctx.buff(minion, minion.attack, 0, 'Savagery');
    }
    // RUNE OF THE JUNGLE: a Beast summoned in combat doubles its Health. Sibling of Savagery (Attack), applied
    // here so it composes with the summon payoffs; `minion.health` (current) is added again to double it.
    if (modsFor(side).runeJungle && minion.health > 0 && !minion.dead
        && (minion.tribe === 'beast' || minion.tribe2 === 'beast' || (!!minion.universalTribe || !!cards[minion.cardId]?.universalTribe))) {
      fireTrigger('runeJungle', side);
      // One doubling per copy held (boolean-flag family, owner 2026-08-27) — each reads the grown Health.
      for (let k = 0; k < flagCopiesOf(side, 'runeJungle'); k++) ctx.buff(minion, 0, minion.health, 'Jungle');
    }
    // WOLVIE (Echo): a queued next-summon buff pays this body if its tribe matches. Applied after auras/Savagery
    // so it stacks on the final body.
    applyNextSummonBuff(minion, side);
  }

  // Runs `run()` as an ECHO (Deathrattle) trigger. The `echoDepth` counter that used to live here — marking
  // "a Deathrattle is resolving right now" so summons inside it could be treated as Echo summons — is gone as
  // of 2026-08-03: Aftershocks stopped reading it in the 2026-07-21 rework (it buffs on TRIGGER now, not on
  // summon), Undertow moved to all combat summons, and the Hatchery rework removed its last reader. Rather
  // than leave a counter nothing consults, it is deleted; the wrapper still exists for the Aftershocks grant.
  const asEcho = (side: Side, run: () => void, source?: Minion): void => {
    {
      run();
      // RUNE OF THE BURROW (owner rework 2026-08-19): triggering a BEAST's Echo banks a free Shop refresh.
      // It rides the echo chokepoint rather than the death site, so an Echo forced by Echohorn / Hawkus /
      // Spots / Rune of the Herald — no death involved — pays exactly like one that came from dying. (Those
      // forced paths reached this chokepoint only from 2026-08-20; before that they fired the `onDeath`
      // factories directly. The Reliquary is NOT among them — its trigger is an End-of-Turn recruit effect,
      // and this rune, like Aftershocks, is combat-scoped.) `fireTrigger` bursts the rune's badge (#1102) —
      // it now fires on forced Echoes too, which is the point: the badge should burst whenever it pays.
      // One free refresh per copy held (boolean-flag family, owner 2026-08-27).
      if (source && modsFor(side).runeBurrow && isBeast(source)) { fireTrigger('runeBurrow', side); ctx.grantFreeRolls(flagCopiesOf(side, 'runeBurrow'), side); }
      // RUNE OF THE WAKE (Set 3 design pass): an Undead Echo TRIGGER raises the Undead Aura +1 Attack per copy, live
      // (the living Undead feel it now) and carried back (R-AURA-02). Forced Echoes reach this chokepoint too.
      if (source && modsFor(side).runeWake && isUndeadMinion(source)) { fireTrigger('runeWake', side); raiseUndeadAura(side, flagCopiesOf(side, 'runeWake'), 'Wake'); }
      // RUNE OF THE GUIDING STAR (Set 3 design pass): a Celestial Echo TRIGGER casts a Star Crash on a random living
      // friendly Celestial, once per copy (a real combat cast: spell counters and cast watchers hear it).
      if (source && modsFor(side).runeGuidingStar && isTribeOf(source, 'celestial', cards)) {
        fireTrigger('runeGuidingStar', side);
        for (let k = 0; k < flagCopiesOf(side, 'runeGuidingStar'); k++) runeCastStarCrash(side, source);
      }
      // RUNE OF GRAVE REFRESHMENT: every Nth friendly Echo TRIGGER banks a free Shop refresh for next turn.
      // The same chokepoint as the Burrow above (not the death site), so a forced Echo — Echohorn, Hawkus,
      // Spots, the Herald — counts exactly like one that came from dying. The meter is combat-local: it
      // measures "in combat", so it starts fresh each fight rather than banking a remainder across the course.
      const graveN = modsFor(side).runeGraveRefreshment ?? 0;
      if (graveN > 0) {
        echoRefreshTick[side] += 1;
        // The live meter (owner standard 2026-12-03, the Returning Pack pattern): every counted Echo moves the rune's
        // x/N on this beat, 0 on the one that pays. Emitted HERE, the one place it counts.
        emit({ type: 'runeMeter', side, flag: 'runeGraveRefreshment', count: echoRefreshTick[side] % graveN, per: graveN });
        // Same meter, one refresh per copy held (threshold family, owner revise 2026-08-27: doubled OUTPUT).
        if (echoRefreshTick[side] % graveN === 0) { fireTrigger('runeGraveRefreshment', side); ctx.grantFreeRolls(flagCopiesOf(side, 'runeGraveRefreshment'), side); }
      }
      // WRAP ONE ECHO **TRIGGER** — never one EFFECT and never one WATCHER. Aftershocks grants +4/+4 to the
      // whole board here, so every extra wrap is a whole extra board buff. Both ways of getting that wrong
      // shipped and produced the owner's "continuously triggers after attacks" (2026-08-09):
      //   · a body with TWO onDeath effects paid twice per trigger (the loops below now wrap once, outside);
      //   · every board minion holding any onDeath effect paid on EVERY death, because the bus broadcasts to
      //     all watchers and each factory self-filters AFTER being called — so N rattle-bodies meant N grants
      //     per death, of which N-1 did nothing at all.
      // Rune of Aftershocks (reworked 2026-07-21): TRIGGERING an Echo gives your minions +4/+4 (it used to
      // bake +4/+4 into Echo-summoned bodies instead). Fires after the Echo resolves, so a body it summoned is
      // already on the board and shares the grant. Per side; a nested Echo is its own trigger.
      if (modsFor(side).runeAftershocks) {
        fireTrigger('runeAftershocks', side); // pulse the rune's badge when its Echo grant fires
        // +4/+4 per copy held (boolean-flag family, owner 2026-08-27).
        const as4 = 4 * flagCopiesOf(side, 'runeAftershocks');
        for (const m of boards[side]) if (!m.dead && m.health > 0) ctx.buff(m, as4, as4, 'Aftershocks');
      }
    }
  };

  /** The Burning Legion's per-side use counter. */
  const burningLegionSpent: Record<string, number> = {};
  /** Can this body take a FREE rally — a card Rally, a welded Mech rally, or a welded spell rally? */
  const canRally = (m: Minion): boolean => {
    if (m.dead || m.health <= 0) return false;
    return (m.keywords.includes('RL') && m.effects.some((e) => e.on === 'onAttack'))
      || (m.rallyMechAtk ?? 0) > 0 || (m.rallySpellWeld ?? 0) > 0;
  };

  /**
   * Fire one minion's Rally WITHOUT an attack. Extracted from Rune of Rallying (2026-07-30) so the Hunting
   * Bell's Avenge-paced rally is the same thing rather than a near-copy — the tally bump below was already
   * missed once in the original (audit 2026-07-21), and a second hand-rolled copy would drift the same way.
   * Callers own the `nextStep()` and the badge pulse; this owns what a rally IS.
   */
  const fireFreeRally = (minion: Minion, side: Side): void => {
    emit({ type: 'sc', source: minion.uid, text: 'Rally' });
    // A free rally is still a Rally TRIGGER — it counts toward the Rally quests and the Author's Hand rally
    // half exactly like an attack-path rally. Per side, like every tally.
    bumpRally(1, side, minion);
    if (minion.keywords.includes('RL') && minion.effects.some((e) => e.on === 'onAttack')) {
      for (const effect of minion.effects) {
        if (effect.on !== 'onAttack') continue;
        withEffect(minion, effect, () => FACTORIES[effect.do]?.(ctx, minion, effect.params ?? {}, { minion, side: minion.side }));
      }
      // …and the Rally WATCHERS on the rest of the side hear it, as they do a real swing (the `onAttack` bus
      // is deliberately NOT emitted — a free Rally is not an attack, and ally-ATTACK watchers must stay quiet).
      // A SNAPSHOT of the board, like the bus's fixed subscriber list: a watcher that summons (Hawkus procs an
      // Echo) inserts bodies mid-walk, and a live for-of would shift the watcher right and visit it AGAIN
      // (Doc Bot `firePaths`, 2026-09-11 — Hawkus fired twice per multiplier extra).
      for (const m of [...boards[side]]) {
        if (m === minion || m.dead || m.health <= 0) continue;
        for (const effect of m.effects) {
          if (effect.on === 'onAttack' && RALLY_WATCHER_EFFECTS.has(effect.do)) {
            withEffect(m, effect, () => FACTORIES[effect.do]?.(ctx, m, effect.params ?? {}, { minion, side: minion.side }));
          }
        }
      }
      // R-RALLY-FORCED-01 (owner 2026-10-07: forced Rallies are boosted): a Rally fired WITHOUT an attack folds every
      // Rally multiplier exactly as a swing does: the card multipliers (Uron, Elderhorn) and the additive doublers
      // (Law of Teeth, War Council, Rallying Offensive, Rune of Adventuring, Spark Permit's first Rally). Each extra
      // re-runs the rallier's OWN on-attack effects and the rally-gated watchers, logs its own Rally line, and counts.
      const forcedExtras = rallyCardExtras(minion) + playerRallyExtras(minion);
      for (let r = 0; r < forcedExtras; r++) {
        emit({ type: 'sc', source: minion.uid, text: 'Rally' });
        for (const effect of minion.effects) {
          if (effect.on !== 'onAttack') continue;
          withEffect(minion, effect, () => FACTORIES[effect.do]?.(ctx, minion, effect.params ?? {}, { minion, side: minion.side }));
        }
        refireRallyWatchers(minion);
      }
      bumpRally(forcedExtras, side, minion);
    }
    if ((minion.rallyMechAtk ?? 0) > 0) {
      for (const m of boards[side]) {
        if (!m.dead && m.health > 0 && m !== minion && (m.tribe === 'mech' || m.tribe2 === 'mech' || !!m.universalTribe)) ctx.buff(m, minion.rallyMechAtk!, 0, minion.uid); // the HOST's uid: the weld's Rally streams from the body that swung (2026-09-16)
      }
    }
    if ((minion.rallySpellWeld ?? 0) > 0) { // the HOST's side draws from its own pool (R-SYMMETRY-01)
      const pool = ctx.poolCards(minion.side).filter((c) => c.spell && !c.token);
      if (pool.length > 0) for (let i = 0; i < minion.rallySpellWeld!; i++) ctx.grantToHand(ctx.rng.pick(pool).id, minion.side, minion.uid);
    }
  };

  /** Per-side use counts for the two "while you have room" runes — both are bounded per combat. */
  const broodSpent: Record<Side, number> = sideReset(() => ({ player: 0, enemy: 0 }));
  const echoesSpent: Record<Side, number> = sideReset(() => ({ player: 0, enemy: 0 }));
  /** Rune of the War Chorus' once-per-combat latch, per side. */
  const warChorusSpent: Record<Side, boolean> = sideReset(() => ({ player: false, enemy: false }));
  /** Rune of the Warpath re-entrancy latch: the chained attack must not chain again (the right-most could
   *  BE the left-most on a one-minion board, and a chain-of-chains is an infinite loop). */
  const warpathChaining: Record<Side, boolean> = sideReset(() => ({ player: false, enemy: false }));
  /** Rune of the Food Chain: has this side's FIRST summon already happened? The rune reads the left-most living
   *  Demon's stats at that moment (owner rework 2026-09-23; it used to capture them at Start of Combat). */
  const foodChainUsed: Record<Side, boolean> = sideReset(() => ({ player: false, enemy: false }));
  /** The body that spent this side's Food Chain chance, so a deferred one that overflows can hand it back. */
  const foodChainTaken = new WeakSet<Minion>();
  /** Slots this side has taken: living bodies PLUS deferred summons still queued to land (an attacks-immediately
   *  body sits on `pendingAttackOnSummon` until the next flush). Counting only the living let Living Echoes see the
   *  same free slot three times and spend every charge at once, the extra Sunmanes then finding no room
   *  (R-ECHOES-CHARGE-01, owner 2026-11-03). */
  const slotsTaken = (side: Side): number =>
    countLiving(side) + pendingAttackOnSummon.filter((q) => q.summon?.side === side).length;
  /**
   * Rune of the Brood / Rune of Living Echoes: while a side has an empty board slot, fill it.
   *
   * Called after each attack's death cascade settles (beside `flushSpaceQueue`) — the moment a slot actually
   * frees up. BOUNDED per combat: an unbounded version refills every slot the instant it empties, so a board
   * can never shrink and the fight stops resolving.
   */
  function fillFreeSlots(): void {
    for (const side of SIDES) {
      // Decoy Sigil: each banked cast fills ONE freed slot with a Training Dummy (1/1 Taunt + Ward), far
      // right (the default append position). Same bounded once-per-cast shape as the Brood below.
      const decoys = modsFor(side).decoySigils ?? 0;
      const dummy = cards['trainingdummy'];
      while (decoys > 0 && decoysSpent[side] < decoys && slotsTaken(side) < 7 && dummy) {
        decoysSpent[side] += 1;
        nextStep();
        emit({ type: 'sc', source: boards[side].find((m) => !m.dead)?.uid ?? '', text: 'Decoy Sigil deploys a Training Dummy', cast: true });
        summonMinion(side, dummy, undefined, ['T', 'DS']);
      }
      const brood = modsFor(side).runeBrood ?? 0;
      const imp = cards['impscrap'];
      while (brood > 0 && broodSpent[side] < brood && slotsTaken(side) < 7 && imp) {
        broodSpent[side] += 1;
        nextStep(); fireTrigger('runeBrood', side);
        summonMinion(side, imp, undefined, ['DS', 'T']);
      }
      const echoes = modsFor(side).runeLivingEchoes ?? 0;
      const herald = cards['b2_sunmane'];
      while (echoes > 0 && echoesSpent[side] < echoes && slotsTaken(side) < 7 && herald) {
        echoesSpent[side] += 1;
        nextStep(); fireTrigger('runeLivingEchoes', side);
        summonMinion(side, herald, undefined, undefined, false, true); // attacks immediately
      }
    }
  }

  const decoysSpent: Record<Side, number> = sideReset(() => ({ player: 0, enemy: 0 }));

  /**
   * THE BETWEEN-ATTACKS SETTLE: everything an attack set off resolves before the next normal attacker is chosen.
   *
   *   1. `flushImmediateAttacks` — tokens the death cascade summoned to "attack immediately" land and strike.
   *   2. `flushSpaceQueue` — every "when you have space" summon still waiting (the Reclaimer's bodies, Brackus x
   *      War's copies, Warden / Mirror March / Waking Reserve) takes a freed slot, first queued first (R-SPACE-PENDING-01).
   *   3. `fillFreeSlots` — Brood / Living Echoes / Decoy Sigil fill what is still free.
   *
   * and REPEATS while step 3 (or anything else) left an immediate attacker queued. The repeat is the fix for the
   * owner's 2026-09-26 report: *"when the sunmane is summoned, it is supposed to attack immediately after being
   * summoned, cutting in front of the order. a 'attacks immediately' mechanic cuts the line."* Living Echoes'
   * Sunmane is summoned in step 3 — AFTER step 1 had already drained the queue — so it sat there until the NEXT
   * attacker's wind-up flush, which runs after that attacker's `attack` event: the next minion lunged, the
   * Sunmane landed and swung, and only then did the lunge's hit land. The Sunmane's own swing can free another
   * slot (it dies to retaliation), so the loop keeps settling until nothing is left queued; the per-combat rune
   * counters and `IMMEDIATE_ATTACK_GUARD` bound it.
   */
  function settleBetweenAttacks(): void {
    let rounds = 0;
    do {
      flushImmediateAttacks();
      flushSpaceQueue();
      fillFreeSlots();
    } while (pendingAttackOnSummon.length > 0 && rounds++ < IMMEDIATE_ATTACK_GUARD);
  }
  /** The Sealed Vault's once-per-combat latch, per side. */
  const avengeDoubleSpent: Record<string, boolean> = {};
  function registerEffect(minion: Minion, effect: EffectDef): void {
    if (effect.do === HEALTH_TO_ATTACK_EFFECT) healthToAttackSeen = true; // Flashover's marker is in this fight (see `ctx.buff`)
    if (effect.do === 'adjacentGainsOnly') subjectSeen = true; // Subject 1 is in this fight (see `ctx.buff`)
    if (effect.do === ATTACK_TO_HEALTH_EFFECT) attackToHealthSeen = true; // Waster is in this fight (see `ctx.buff`)
    if (effect.do === WARD_TAUNT_EFFECT) { // Black Ice: arm the Ward-Taunt sync (see `emit`); a body that arrives Warded has Taunt from its first frame
      wardTauntScan ??= (uid) => { for (const s of SIDES) { const m = boards[s].find((b) => b.uid === uid); if (m) { syncWardTaunt(m, false); return; } } };
      syncWardTaunt(minion, true);
    }
    const fn = FACTORIES[effect.do];
    if (!fn) return; // recruit-phase effects without a combat factory are inert here
    // CELESTIAL: an alignment-gated half is inert for a body on the wrong side of the sky. Checked ONCE at
    // registration rather than per fire, because alignment locked at combat setup and cannot change mid-fight
    // (owner ruling 2026-08-03) — so a gate that fails here can never start passing later.
    if (!alignAllows(effect, minion.align)) return;
    // `onSummon` no longer travels the bus AT ALL: `emitOnSummonOrdered` dispatches it in current board order
    // (owner ruling 2026-08-12 — auras first, then the augmenting watchers left→right). Registering here too
    // would double-fire every watcher if a bus emit ever came back, so the event is excluded at the source.
    if (effect.on === 'onSummon') return;
    bus.on(effect.on, (payload) => {
      // A mid-combat ascension swaps a minion's effects; the CombatBus can't unregister, so a handler whose
      // effect is no longer in the minion's current set self-disables — the old form's abilities stop firing.
      if (!minion.effects.includes(effect)) return;
      // A dead minion fires nothing except its own Deathrattle — AND its own Slaughter (on-kill): a minion
      // that kills an enemy but dies in the SAME clash (a mutual kill) still procs its Slaughter (owner
      // ruling 2026-07-17, revising the old "a mutual kill procs nothing" behavior). The on-kill factories
      // are all attacker-guarded (`payload.attacker === self`), so on this broadcast only the minion that
      // actually landed the kill acts; every other dead minion's on-kill handler no-ops. A dead minion can
      // only BE the attacker of a kill in this same-clash mutual case (it can't swing again once dead), so
      // this stays precisely scoped to "killed and died together".
      if (minion.dead && effect.on !== 'onDeath' && effect.on !== 'onKill') return;
      // R-AVWIN-10 (fixed 2026-09-10): a source DYING in the same batch observes none of it. Clash deaths resolve
      // sequentially (cleave victims → target → attacker), so a mortally wounded source whose own death is still
      // queued would otherwise count the batch-mates resolved before it and fire while dying. At ≤0 Health its
      // window is already closed — the avenge broadcast never reaches it.
      if (effect.on === 'avenge' && minion.health <= 0) return;
      // A RISE broadcast (`ownAlreadyFired`) reaches every WATCHER but must not re-run the dying body's own
      // Deathrattle — `fireOwnDeathrattles` already ran it, with its own Echo-extras handling. Without this
      // guard the emit doubled it: a Spear Warden came back 9/5 instead of 6/3, its Eternal-Knight enchant
      // applied twice (owner report chased 2026-07-27).
      if (effect.on === 'onDeath'
        && (payload as { ownAlreadyFired?: boolean; minion?: Minion }).ownAlreadyFired
        && (payload as { minion?: Minion }).minion === minion) return;
      // Cratering Missive: drop the tribe filter on the Cratering Hulk's overflow buff so it hits ALL your minions.
      const params =
        effect.do === 'onSummonOverflowBuffTribe' && modsFor(minion.side).crateringMissive
          ? { ...(effect.params ?? {}), tribe: '' }
          : effect.params ?? {};
      // An Echo counts as TRIGGERED only for the body whose Echo it is. The bus broadcasts `onDeath` to every
      // watcher, and a watcher reacting to someone else's death (Brood Matron, Endless Overseer) is not its
      // own Echo firing — wrapping those made Aftershocks pay once per rattle-body per death.
      const ownEcho = isEchoEffect(effect) && (payload as { minion?: Minion } | undefined)?.minion === minion;
      if (ownEcho) asEcho(minion.side, () => withEffect(minion, effect, () => fn(ctx, minion, params, payload)), minion);
      else withEffect(minion, effect, () => fn(ctx, minion, params, payload));
      // Rune of Fury: your Avenges trigger twice — re-run the avenge effect once more. Per side (a served enemy's
      // Fury doubles its own minions' Avenges too).
      if (modsFor(minion.side).runeFury && effect.on === 'avenge') {
        // Fury modifies OTHER runes' Avenges, so its badge pops beside theirs — it genuinely caused the
        // second trigger, and without this the extra fire has no attribution at all. One extra fire per
        // Fury copy held (boolean-flag family, owner 2026-08-27).
        fireTrigger('runeFury', minion.side);
        for (let k = 0; k < flagCopiesOf(minion.side, 'runeFury'); k++) fn(ctx, minion, effect.params ?? {}, payload);
      }
      // The Sealed Vault: the FIRST Avenge each combat triggers twice — tracked per side, so a served enemy
      // holding the same quest gets its own re-fire rather than sharing the player's.
      //
      // The `avenge` bus event fires on EVERY friendly death, and each avenge factory decides for itself
      // whether this death meets its threshold (`count % params.count !== 0 → return`). So the latch has to be
      // spent on a death that actually PAYS OUT, not on the first death that merely broadcasts: latching on the
      // broadcast burned the doubler on a no-op and the reward did nothing at any board size. Every avenge
      // effect in content declares `params.count`, so the threshold is readable here.
      else if (modsFor(minion.side).avengeFirstDouble && effect.on === 'avenge' && !avengeDoubleSpent[minion.side]) {
        const threshold = Math.max(1, Number((effect.params as { count?: number } | undefined)?.count ?? 0) || 1);
        const deaths = Number((payload as { count?: number }).count ?? 0);
        if (deaths > 0 && deaths % threshold === 0) {
          avengeDoubleSpent[minion.side] = true;
          fn(ctx, minion, effect.params ?? {}, payload);
        }
      }
    });
  }
  /** Black Ice: Warded → it has Taunt (marked as this rule's); not Warded → the Taunt this rule gave goes. `quiet` at
   *  registration, where the body's snapshot (the `initial` board, its `summon` event) already carries the keyword. */
  function syncWardTaunt(m: Minion, quiet: boolean): void {
    if (!m.effects.some((e) => e.do === WARD_TAUNT_EFFECT)) return;
    if (m.divineShield && !m.dead) {
      if (m.keywords.includes('T')) return;
      m.keywords.push('T');
      wardTauntOwned.add(m.uid);
      if (!quiet) emit({ type: 'keyword', target: m.uid, keyword: 'T', source: m.uid });
    } else if (wardTauntOwned.delete(m.uid)) {
      m.keywords = m.keywords.filter((k) => k !== 'T');
      if (!quiet) emit({ type: 'keywordLost', target: m.uid, keyword: 'T', source: m.uid });
    }
  }
  function registerEffects(minion: Minion): void {
    for (const effect of minion.effects) registerEffect(minion, effect);
  }

  // --- Mid-combat ascension (Tara → Taragosa, Spirit Pup → Spirit Worgen): when a minion crosses its
  // threshold it transforms IN PLACE at the next clean beat — swapping to its ascend form's identity + effects
  // and gaining the new form's keywords, while KEEPING its current stats/buffs — and emits an `ascend` event
  // for the UI to animate. Queued (not applied mid-buff/mid-attack) so the swap lands between actions; the gap
  // between a Flurry's two swings is one of those moments (R-EVOLVE-FLURRY-01). ---
  const pendingAscensions: { minion: Minion; into: string }[] = [];
  function queueAscension(minion: Minion, into: string): void {
    if (minion.cardId === into || pendingAscensions.some((p) => p.minion === minion)) return;
    pendingAscensions.push({ minion, into });
  }
  function ascendMinion(minion: Minion, into: string): void {
    const def = cards[into];
    if (!def || minion.dead || minion.health <= 0 || minion.cardId === into) return;
    nextStep(); // a mid-combat transform is its own moment (bumped after the guard — no empty steps)
    minion.cardId = into;
    minion.name = def.name;
    minion.tribe = def.tribe;
    minion.tribe2 = def.tribe2;
    for (const k of def.keywords) {
      if (minion.keywords.includes(k)) continue;
      minion.keywords.push(k);
      // Sync the paired state flags — a printed DS/R on the ascended form must actually arm, not just
      // render (the same rule as granted keywords; today's forms grant neither, so this is future-proofing).
      if (k === 'DS') minion.divineShield = true;
      if (k === 'RW') { minion.divineShield = true; if (!minion.keywords.includes('DS')) minion.keywords.push('DS'); }
      if (k === 'R') minion.rebornAvailable = true;
    }
    minion.effects = def.effects; // old handlers self-disable (the includes-guard above); register the new ones
    registerEffects(minion);
    emit({ type: 'ascend', target: minion.uid, into });
  }
  function flushAscensions(): void {
    while (pendingAscensions.length > 0) {
      const { minion, into } = pendingAscensions.shift()!;
      ascendMinion(minion, into);
    }
  }

  for (const side of SIDES) {
    for (const minion of boards[side]) { registerEffects(minion); armMinionQuest(minion); }
  }

  const initial = {
    player: boards.player.map(snapshot),
    enemy: boards.enemy.map(snapshot),
  };
  probeArmed = !!probe;

  // Running death tally per side — drives Avenge (X) (A.4).
  const deaths: Record<Side, number> = sideReset(() => ({ player: 0, enemy: 0 }));
  // The immediate-attack queue, drained by flushImmediateAttacks after each attack's death cascade settles.
  // Two item kinds, processed in FIFO order so a token's summon and its strike stay adjacent:
  //   • `{ summon }` — a DEFERRED attack-on-summon token (Twilight Whelp's 3/3 Whelp, Spear Warden): its whole
  //     summon (placement + `summon` event) was held back from mid-cascade; placeSummon lands it at flush time,
  //     which then pushes its own `{ minion }` strike as the next item.
  //   • `{ minion, shieldFirst }` — an already-on-board minion taking an out-of-turn strike (a placed token's
  //     own swing, or Solaris Fang / Feeding Line / Bloodlust granting an existing body a bonus attack).
  const pendingAttackOnSummon: (
    | { summon: { minion: Minion; side: Side; card: CardDef; nearUid: string | undefined; grantKeywords: Keyword[] | undefined; golden: boolean; copyStats: { attack: number; health: number; maxHealth: number; divineShield?: boolean; rebornAvailable?: boolean; handFold?: boolean } | undefined; doubled: boolean }; seq: number; minion?: undefined }
    | { minion: Minion; shieldFirst?: boolean; forcedTarget?: Minion; summon?: undefined; interrupts?: undefined; seq?: undefined }
    // ANCIENT OF WAR x Lord of the Risen: a body that RETURNED to attack immediately (the Undying Rise). A Rise is a
    // summon, so for R-ORD-05 it interrupts like one (the between-swings and wind-up flushes pick it up by `seq`).
    | { minion: Minion; interrupts: true; seq: number; shieldFirst?: undefined; forcedTarget?: undefined; summon?: undefined }
  )[] = [];
  /** GOLEMING (Set 3 Kobold rune, owner 2026-10-22): Rubies owed to a summoned body whose landing was DEFERRED (an
   *  attacks-immediately Golem rides `pendingAttackOnSummon`). Cast in `placeSummon` the moment it lands; dropped when it
   *  overflows (no body, no Rubies). A body placed inline never enters this map: its Rubies are cast right away. */
  const rubiesOnLanding = new Map<Minion, number>();
  /** Monotonic stamp on each deferred summon, so a swing's wind-up flush drains ONLY what its own wind-up queued
   *  (an earlier Flurry swing's summon strikes between the swings instead; see `performAttack`). */
  let immediateSummonSeq = 0;

  // Fire a minion's OWN Deathrattle / on-death effects directly (no global onDeath broadcast / Avenge / death
  // event) — used by Reborn so a reborn death procs the unit's own Deathrattle without re-triggering other
  // minions' death-watchers. Sylus the Reaper re-procs it (a reborn death is still a death).
  // How many EXTRA times a minion's Echo fires beyond the base trigger — every echo doubler folded in
  // ADDITIVELY (owner ruling 2026-07-08): Sylus the Reaper (golden ×2, multiple stack) + Funeral Engine's
  // permanent `echoExtraAlways` + Grave Contract / Last Rites' `echoFirstEachCombat` on the FIRST player echo of
  // the fight — per side, from that side's own mods. Consumes the first-echo bonus (once per combat), so call ONLY
  // for a minion that actually has a Deathrattle.
  function playerEchoExtras(minion: Minion): number {
    // Sylus (stacking) + Uron (best-copy) — resolved from card DATA rather than a hardcoded id, so a new
    // multiplier is a card field and not another branch in this function.
    // `!m.dead` (NOT `health > 0`): a doubler that took lethal damage from the very Echo it is doubling — a
    // gilded Fel Spikes sprays its own non-Demon Sylus to ≤0 on the base fire — is mid-DEFERRED-death, still on
    // the board, and was alive when the Deathrattle triggered, so it must still double (owner report
    // 2026-08-21: gilded + Sylus should fire "4 twice, twice"). Outside a defer scope nothing sits at
    // ≤0-not-dead, so this is identical to the old filter for every non-spraying Deathrattle.
    // Elderhorn (owner 2026-10-07) is a TRIBE-SCOPED additive entry in the same fold: it reads the dying body's tribe.
    const reaperExtras = extraTriggerFires('deathrattle', boards[minion.side].filter((m) => !m.dead), (id) => cards[id], (t) => isTribeOf(minion, t, cards));
    // Called only as an Echo fires, so the card multipliers that add to it pulse now (R-FX-EPIC-FIRE-01).
    if (reaperExtras > 0) logEpicFire({ log: emit }, extraTriggerContributors('deathrattle', boards[minion.side].filter((m) => !m.dead), (id) => cards[id], (t) => isTribeOf(minion, t, cards)));
    // Elderhorn (Ritual): BEAST Echoes fire an extra time (tribe-scoped, so it never touches other tribes).
    const beastRitualExtra = isTribeOf(minion, 'beast', cards)
      ? (stateOf(minion.side).beastRitualExtra ?? 0)
        + beastExtraGain[minion.side].ritual // a mid-fight Elderhorn re-fire counts from now on
      : 0;
    const mods = modsFor(minion.side); // per-side: a served enemy's Funeral Engine / Grave Contract doublers apply too
    const runeFirst = mods.echoFirstEachCombat ?? 0;
    const ancientFirst = mods.ancientFirstEcho?.extra ?? 0; // TOBIN × DEATH
    let firstEchoBonus = 0;
    if (runeFirst + ancientFirst > 0 && !firstEchoDone[minion.side]) {
      if (runeFirst > 0) fireTrigger('runeCatacomb', minion.side);
      if (ancientFirst > 0) ancientProc(minion.side); // R-FX-ANCIENT-PROC-01
      firstEchoBonus = runeFirst + ancientFirst;
      firstEchoDone[minion.side] = true;
    }
    // The SAME fold the recruit-side Echo path uses (`fireRecruitDeathrattles`) — one definition of the
    // Echo-multiplier set across both phases (owner principle 2026-08-20).
    // ANCIENT OF DEATH × Soren: the Echo Reclaim's Start-of-Combat destroy triggers fires `echoExtra` more times. Scoped to
    // the one body Reclaim is destroying right now (`reclaimEchoUid`), so no other death is touched.
    const reclaimExtra = reclaimEchoUid !== undefined && reclaimEchoUid === minion.uid ? mods.ancientReclaim?.echoExtra ?? 0 : 0;
    if (reclaimExtra > 0) ancientProc(minion.side); // SOREN × DEATH fires: the Reclaimed Echo fires extra (R-FX-ANCIENT-PROC-01)
    return foldEchoExtraFires({ reaperExtras, beastRitualExtra, echoExtraAlways: mods.echoExtraAlways ?? 0, firstEchoBonus }) + reclaimExtra
      + takeResonantEcho(minion); // NEXUS: the minions next to a Resonant Core
  }

  /** The Sylus behind each extra fire `playerEchoExtras` just counted (the same bodies it reads). Presentation only. */
  const sylusRepeats = (minion: Minion): string[] => echoRepeatSources(boards[minion.side].filter((m) => !m.dead));

  // How many EXTRA times a player minion's Rally (on-attack effects) fires beyond the base trigger — every
  // Rally doubler folded in ADDITIVELY: Law of Teeth (Beast RL) + Rallying Offensive (`playerRallyDouble`) +
  // Infinite Assembly (`rallyExtraAlways`) + Spark Permit / Overclocked Core (`rallyFirstEachCombat`, the FIRST
  // player Rally of the fight only). Consumes the first-rally bonus once; call only for a player RL attacker.
  function playerRallyExtras(attacker: Minion): number {
    const mods = modsFor(attacker.side); // per-side: a served enemy's Law of Teeth / Infinite Assembly / Spark Permit apply too
    let extra = 0;
    if (mods.lawOfTeeth && isBeast(attacker)) extra += 1;
    // The tribe-parameterised twin (War Council and friends). Kept beside `lawOfTeeth` rather than replacing it:
    // the Beast flag is load-bearing for existing runs and saved boards.
    if (mods.tribeRallySlaughterExtra && isTribeOf(attacker, mods.tribeRallySlaughterExtra, cards)) extra += 1;
    // Rallying Offensive — per side since 2026-10-07 (owner: "rallying offensive … should work for opponents"). The
    // legacy player-only config flag is OR-ed in, never added, so a caller passing both still doubles once.
    if (mods.rallyDouble || (attacker.side === 'player' && playerRallyDouble)) extra += 1;
    extra += mods.rallyExtraAlways ?? 0;
    if (mods.rallyExtraAlways) fireTrigger('runeAdventuring', attacker.side);
    const first = mods.rallyFirstEachCombat ?? 0;
    if (first > 0 && !firstRallyDone[attacker.side]) { fireTrigger('runeStampede', attacker.side); extra += first; firstRallyDone[attacker.side] = true; }
    return extra;
  }

  // The CARD-DATA Rally multipliers on the rallier's side (Uron, Elderhorn for a Beast, from `triggerMultiplier`) plus
  // the legacy Elderhorn Hunt run mode. One definition for the natural swing AND a forced Rally (`fireFreeRally`).
  function rallyCardExtras(attacker: Minion): number {
    const resonant = coresBeside(attacker, 'coreResonant').length; // NEXUS: the minions next to a Resonant Core
    const huntExtra = isTribeOf(attacker, 'beast', cards)
      ? (stateOf(attacker.side).beastHuntExtra ?? 0)
        + beastExtraGain[attacker.side].hunt // a mid-fight Elderhorn re-fire counts from now on
      : 0;
    const ralliers = boards[attacker.side].filter((m) => !m.dead && m.health > 0);
    const cardExtra = extraTriggerFires('rally', ralliers, (id) => cards[id], (t) => isTribeOf(attacker, t, cards));
    if (cardExtra > 0) logEpicFire({ log: emit }, extraTriggerContributors('rally', ralliers, (id) => cards[id], (t) => isTribeOf(attacker, t, cards))); // R-FX-EPIC-FIRE-01
    return cardExtra + huntExtra + resonant;
  }

  // A Rally WATCHER on ANOTHER minion (Paragon's `onRallyBuffOnePerTribe`) scales with the number of Rally
  // triggers — it fires once on the base swing (via the `onAttack` bus) but the doubler loops re-run only the
  // attacker's OWN effects, so the watcher was silently stuck at ×1 (owner report 2026-08-14). Re-fire it per
  // extra. Deliberately NARROW: generic ally-attack watchers (Crypt Drake) count every swing and must NOT
  // double — only rally-gated watchers named here re-fire.
  const refireRallyWatchers = (attacker: Minion): void => {
    // Snapshot, not the live board: a watcher that summons (Hawkus → an Echo's tokens) would shift itself
    // right under a live for-of and fire again (Doc Bot `firePaths`, 2026-09-11).
    for (const m of [...boards[attacker.side]]) {
      if (m === attacker || m.dead || m.health <= 0) continue;
      for (const effect of m.effects) {
        if (effect.on === 'onAttack' && RALLY_WATCHER_EFFECTS.has(effect.do)) {
          withEffect(m, effect, () => FACTORIES[effect.do]?.(ctx, m, effect.params ?? {}, { minion: attacker, side: attacker.side }));
        }
      }
    }
  };

  /** Fire a body's OWN Echo. `killer` is the minion that landed the lethal blow, when there was one —
   *  Jensen & Fi's "destroy the minion that killed this" needs it, and a RISE death used to drop it on the
   *  floor (owner report 2026-08-08): the Rise branch calls this directly and then emits `onDeath` with
   *  `ownAlreadyFired`, so the bus carrying the killer never reaches the dying body's own handler. A forced
   *  Echo (Echoing Coop, Bone Throne) legitimately has no killer and passes none. */
  function fireOwnDeathrattles(minion: Minion, killer?: Minion): void {
    noteResonantEcho(minion);
    const fireOnce = (): void => {
      for (const effect of minion.effects) {
        if (!isEchoEffect(effect)) continue;
        asEcho(minion.side, () => withEffect(minion, effect, () => FACTORIES[effect.do]?.(ctx, minion, effect.params ?? {}, { minion, side: minion.side, killer })), minion);
      }
    };
    // Defer any Fel-Spikes-style board deaths across the base fire + all re-fires (see the withEchoDefer note).
    withEchoDefer(() => {
      fireOnce();
      if (!minion.effects.some(isEchoEffect)) return; // no Echo → no extra fires / tally to spend
      const extra = playerEchoExtras(minion);
      const again = extra > 0 ? sylusRepeats(minion) : [];
      for (let r = 0; r < extra; r++) { logEchoAgain({ log: emit }, again, minion.uid, r + 1); fireOnce(); }
      // Doubler re-triggers count as extra Echo triggers (Reborn / Echoing Coop / Bone Throne). The caller
      // already counted the base trigger; add the extras (player only — enemy Echoes don't feed quests).
      bumpDeathrattles(extra, minion.side);
    });
  }

  /**
   * SPEAR WARDEN's death count (owner rework 2026-09-18: "Has +4/+2 for every Spear Warden that died this game").
   *
   * Called from every death site — the real death, a Rise death and a Rebirth death all count ("died"), right
   * where `deaths[side]` is tallied, so the rule lives in ONE place. A body whose card carries the passive
   * `cardDeathScaler` marker grants its card type the printed per-death amount: the living copies on this side
   * feel it NOW (`ctx.buff`, so the fight is fought at the new size), and `grantCardBuff` records it for the
   * run-wide `cardBuffs` enchant every copy — board, hand, future, a Rune of the Warden token — inherits at
   * settle. NOT an Echo: a Deathsayer / Echohorn proc is not a death, an Echo multiplier does not double it, and
   * a gilded Warden dying is still ONE death (a LIVING gilded Warden gains double, `enchantMul`). The dying body itself is skipped (`ctx.living` excludes it) — a
   * Rise brings it back through `applyAuras`, which re-reads `cardBuffs`.
   */
  function noteCardDeath(minion: Minion): void {
    syncUnityCombat(minion.side); // Rune of Unity: a death can break the full house (every death path notes here)
    const eff = cards[minion.cardId]?.effects.find((e) => e.on === 'passive' && e.do === 'cardDeathScaler');
    if (!eff) return;
    const p = eff.params ?? {};
    const cardId = typeof p.cardId === 'string' && p.cardId ? p.cardId : minion.cardId;
    const a = typeof p.attack === 'number' ? p.attack : 1;
    const h = typeof p.health === 'number' ? p.health : 1;
    if (a === 0 && h === 0) return;
    // A GILDED Warden gains double (owner 2026-12-24, R-SPEARWARDEN-GILD-01).
    const x = (m: Minion): number => enchantMul(cards[m.cardId], m.golden);
    for (const m of living(minion.side)) if (m.cardId === cardId) ctx.buff(m, a * x(m), h * x(m), minion.uid);
    for (const m of living(minion.side)) if (m.cardId === cardId && nightWatchUids.has(m.uid)) ctx.buff(m, a * x(m), h * x(m), 'Night Watch'); // Set 3 Undead rune Night Watch: double its bonus
    ctx.grantCardBuff(cardId, a, h, minion.side);
    // TEAM-WIDE (Salandaman, owner 2026-11-01: "this means it counts both sides game wide"; R-DUOS-SALANDAMAN-TEAM-01):
    // the teammate's run counts this death too. Sent in real time (the `teamSend` beat), and banked for this side's
    // reserve when the teammate's board has yet to step in, so it steps in already that much bigger.
    if (p.team === true) {
      ctx.sendTeam?.({ kind: 'cardDeath', cardId, count: 1 }, false, true, minion.side);
      if (reserveOf[minion.side]) {
        const g = (mateCardGains[minion.side][cardId] ??= { attack: 0, health: 0 });
        g.attack += a;
        g.health += h;
      }
    }
  }

  /**
   * PUMMEL (X) — the damage meter ("Pummel (40): Get a Dwarven Ale. (Once per combat)" — Han Gover, Set 3
   * Dwarf/Undead; "Pummel (6): Gain 3 Gold next turn. (Once per combat)" — Goldvein, Set 3 Kobold). Owner keyword
   * 2026-09-21: "Triggers each time this minion has dealt another X damage. The damage count carries over
   * between combats."
   *
   * Called from the ONE place every landed hit passes through (`applyDamage`, right after the `dmg` event), so
   * attacks, retaliation and incidental damage (an Echo volley, a bolt) all count, and a hit that never landed
   * (Immune, a popped Ward, 0 damage) never does — exactly the hits the replay's `dmg` events carry, which is
   * what the UI re-derives the live meter from. A body whose card carries a `DAMAGE_METER_MARKERS` passive adds
   * the FULL amount of the hit to its per-instance `damageDealt`, a LIFETIME tally: seeded from the run card at
   * instantiate, carried back whole at settle, kept by a Rise / Rebirth body (carry-over ruling 2026-09-21 —
   * "it needs to carry over from turn to turn and combat to shop"). Each time the tally crosses a MULTIPLE of
   * `every` the marker pays out — but at most ONCE per combat: the "(Once per combat)" rider is the
   * `pummelFires` count (on the instance; a fresh combat re-arms it, and so does a Rise / Rebirth return,
   * R-RETURN-RESET-01). Overkill counts (a 30-Attack swing into a 1-Health body is 30 damage dealt). One enormous hit
   * that crosses several multiples still pays once, and the uncredited crossings are SPENT, not banked — the
   * tally already advanced by the full amount, so a 120 hit from 0 pays once and the next payout waits for 160.
   * A second crossing in the same fight likewise pays nothing (the latch holds); the tally still moves, and the
   * badge keeps printing `total mod X` toward the multiple that pays next combat.
   */
  function noteDamageDealt(dealer: Minion, amount: number, struck?: Minion): void {
    tickMinionQuests(dealer.side, 'damageDealt', amount, undefined, dealer); // QUEST (minion keyword): "this deals N damage"
    noteAncientPummel(dealer, amount, struck);
    noteWarmUp(dealer, amount);
    // ONE meter, several bodies (`DAMAGE_METER_DOS`): the tally advances the same way for every marker; the
    // marker's `do` decides the payout. Han Gover grants `count` random Dwarven Ales (×2 gilded) through
    // `grantToHand` — the standard combat→hand channel, so the card flies to hand in the replay and settles into
    // the real hand via `playerHandGrants`. Goldvein banks `gold` (×2 gilded) through `grantBonusGold` (the
    // Tromboneer / Bounty Bot carry-back). Gilded doubles the payout, never the fire count.
    const meter = damageMeterOf(cards[dealer.cardId]);
    if (!meter) return;
    const eff = cards[dealer.cardId]!.effects.find((e) => e.do === meter.do)!;
    const p = eff.params ?? {};
    const every = meter.every;
    const before = dealer.damageDealt ?? 0;
    // RUNE OF THE HEAVY HAND (Set 3 design pass tranche 5): this side's damage counts double toward Pummel, one extra
    // share per copy. It scales the TALLY only; the per-combat payout cap below still binds.
    const heavy = modsFor(dealer.side).runeHeavyHand ? flagCopiesOf(dealer.side, 'runeHeavyHand') : 0;
    if (heavy > 0) fireTrigger('runeHeavyHand', dealer.side);
    const after = before + amount * (1 + heavy);
    dealer.damageDealt = after;
    // The crossing math (pre-#1607, restored 2026-09-21): a payout is owed only when this hit carried the
    // lifetime tally over a multiple of X (47 → 52 owes nothing; 35 → 40 owes one; 0 → 120 owes three, paid up to the cap).
    // The cap comes FIRST so a crossing past this fight's cap is spent silently.
    //
    // THE PER-COMBAT CAP (`params.maxPerCombat`, default 1 — the "(Once per combat)" rider; Han Gover's
    // "(Max 5 per combat.)" is 5, owner 2026-09-24): the fire count rides the combat instance (`pummelFires`,
    // fresh every fight, and reset by a Rise / Rebirth return, R-RETURN-RESET-01). A hit that crosses several multiples pays once PER multiple up to
    // what the cap has left — the keyword is "triggers each time this minion has dealt another X damage"; under a
    // cap of 1 that is the old "one payout, the rest spent" reading exactly. Uncredited crossings are SPENT.
    const cap = Math.max(1, typeof p.maxPerCombat === 'number' ? p.maxPerCombat : 1);
    const firedSoFar = dealer.pummelFires ?? 0;
    if (firedSoFar >= cap) return;
    const crossings = Math.floor(after / every) - Math.floor(before / every);
    if (crossings <= 0) return;
    const pays = Math.min(crossings, cap - firedSoFar);
    // THE TRIGGER MOMENT (2026-09-21): a Pummel that PAYS emits one `pummelTrigger` PER PAYOUT — the presentation
    // cue the owner authored (`pummel-trigger`) plays off it, on the body that fired, AFTER the `dmg` that did it
    // and BEFORE the payout's own events. "After" is not "immediately after": `applyDamage` runs the victim's
    // `onDamaged` reactors before it reaches this meter, so a reactor's own events (a Target Dummy's `buff`, a
    // Hearth Whisperer's `handBuff`) sit between the `dmg` and the trigger — the replay's `pummelFx` scan is per
    // event, so it finds the trigger wherever the beat compiler put it (and counts a stack). ONLY the trigger
    // emit is wrapped in `withEffect`, so the EVENT carries the meter's OWN identity
    // (`factory:dealtDamage…:passive`) instead of inheriting whatever effect dealt the hit; the payout itself
    // stays OUTSIDE the wrap, exactly as it was before the trigger existed. A Pummel that pays NOTHING (a set
    // with no Ales) emits nothing and does not count toward the cap: there is no trigger to show. Emitting
    // touches no RNG; determinism holds.
    const fired = (): void => {
      dealer.pummelFires = (dealer.pummelFires ?? 0) + 1;
      withEffect(dealer, eff, () => {
        emit({ type: 'pummelTrigger', source: dealer.uid, side: dealer.side, marker: eff.do });
      });
    };
    const g = dealer.golden ? 2 : 1;
    if (eff.do === 'dealtDamageGoldNextTurn') {
      const gold = Math.max(0, typeof p.gold === 'number' ? p.gold : 3) * g;
      if (gold <= 0) return;
      for (let k = 0; k < pays; k++) {
        fired();
        ctx.grantBonusGold(gold, dealer.side, dealer.uid);
      }
      return;
    }
    const count = Math.max(0, typeof p.count === 'number' ? p.count : 1) * g;
    if (count <= 0) return;
    if (eff.do === 'dealtDamageSummonToken') {
      // Impossible Todd (owner balance 2026-10-10): "Pummel (20): Summon an Imp. (Once per combat.)" - each payout summons
      // `count` (x2 gilded) of the named token beside the body through the ONE combat summon (`ctx.summon`: the board
      // cap, the summon grants, the side's Imp Aura and every on-summon watcher all apply). A full board summons
      // nothing, like any summon. Real time: the Imp lands on the hit that crossed, after the trigger flash.
      const named = p.tokenId;
      const token = cards[typeof named === 'string' && named ? named : 'impscrap'];
      if (!token) return;
      // ZAPDASH (owner 2026-10-27): "Pummel (12): Summon a Gemheart Golem and cast 2 Rubies on it." A `rubies` rider
      // casts that many plain Rubies (`playRubyOn`) on EACH token that actually landed. With a rider, Gilded doubles the
      // Rubies, never the bodies (Geode Guardian's convention); without one, Todd's Gilded doubles the bodies as before.
      const rubies = typeof p.rubies === 'number' ? Math.max(0, p.rubies) : 0;
      const bodies = rubies > 0 ? Math.max(0, typeof p.count === 'number' ? p.count : 1) : count;
      for (let k = 0; k < pays; k++) {
        fired();
        for (let i = 0; i < bodies; i++) {
          const m = ctx.summon(dealer.side, token, dealer.uid);
          if (rubies > 0 && boards[dealer.side].includes(m) && !m.dead) playRubyOn(ctx, dealer, m, rubies * g);
        }
      }
      return;
    }
    if (eff.do === 'dealtDamageGrantRandomTribe') {
      // Maestro Lux (owner 2026-09-24): "Pummel (12): Get a random Celestial. (Once per combat.)" — the shared
      // combat random-minion grant (`grantRandomMinion`: the run's pool, ≤ the side's shop tier, active tribes;
      // Grobbus's Avenge channel), so the card flies to hand in the replay and settles via `playerHandGrants`.
      const named = p.tribe;
      const tribe = typeof named === 'string' && named ? named : 'celestial';
      for (let k = 0; k < pays; k++) {
        fired();
        ctx.grantRandomMinion(count, tribe, dealer.side, undefined, dealer.uid);
      }
      return;
    }
    if (eff.do === 'dealtDamageGetRandomSpell') {
      // Tauntbreaker (owner 2026-10-03): "Pummel (25): Get a random Shop Spell. (Once per combat)" — each payout hands over `count`
      // (x2 gilded) random Shop Spells through the shared combat spell grant (`grantRandomSpell`: the run's set pool,
      // up to the side's shop tier, a live `toHand` mid-fight, settled via `playerHandGrants`). Once per combat
      // (owner ruling 2026-10-03, the `maxPerCombat` default of 1).
      for (let k = 0; k < pays; k++) {
        fired();
        ctx.grantRandomSpell(count, dealer.side, dealer.uid);
      }
      return;
    }
    if (eff.do === 'dealtDamageGetRandomRuby') {
      // Kobe (owner Ruby batch 2026-09-24): "Pummel (15): Get a random Ruby. (Twice per combat)" — each payout
      // hands over `count` (x2 gilded) Rubies, each a random type, through the combat Ruby carry-back.
      for (let k = 0; k < pays; k++) {
        fired();
        ctx.grantRandomRubies(count, dealer.side, dealer.uid);
      }
      return;
    }
    const ales = ctx.poolCards(dealer.side).filter((c) => ALE_IDS.includes(c.id));
    if (ales.length === 0) return; // a set without the Ales grants nothing (same rule as Rune of Last Call)
    const draw = grantRngFor(dealer.side);
    for (let k = 0; k < pays; k++) {
      fired();
      for (let i = 0; i < count; i++) ctx.grantToHand(draw.pick(ales).id, dealer.side, dealer.uid);
    }
  }

  /**
   * ANCIENT OF WAR × Albus (owner 2026-09-28): "Pummel (80): Get 2 Strange Revisions. (Once per Combat)". The hero's
   * Pummel reads the SAME landed hits the minion keyword does (this is called from `noteDamageDealt`, so a popped
   * Ward, Immune or a 0 hit never counts), from ANY friendly minion, into one side-wide tally. It follows the keyword's
   * rules exactly: a LIFETIME tally carried across combats, Rune of the Heavy Hand's extra share, a payout per multiple
   * of X crossed, at most one per combat, and crossings past the cap are spent. The payout is real time: the cards
   * fly to hand on the hit that crossed (`grantToHand`, a live `toHand`), mid-fight.
   */
  /**
   * WARM-UP (Set 2 batch, owner 2026-11-12; re-tuned 2026-11-21): "Pummel (180): gain 2 Gold next turn. Counts all
   * your minions. Twice per combat." A SIDE-WIDE Pummel over the same landed hits the keyword reads (called from `noteDamageDealt`), from every
   * friendly minion, into one LIFETIME tally (seeded from the run, carried home as `ShoutCarry.warmUpDealt`: the
   * keyword's carry-over rule). Rune of the Heavy Hand's extra share applies. The first TWO crossings of a multiple of
   * 180 each fight bank 2 Gold each for next turn per copy held (`grantBonusGold`, live); later crossings are spent.
   */
  function noteWarmUp(dealer: Minion, amount: number): void {
    const side = dealer.side;
    if (!modsFor(side).runeWarmUp || s1Rune(side, 'runeWarmUp') || amount <= 0) return;
    const heavy = modsFor(side).runeHeavyHand ? flagCopiesOf(side, 'runeHeavyHand') : 0;
    const before = warmUpDealt[side];
    const after = before + amount * (1 + heavy);
    warmUpDealt[side] = after;
    shoutCarry[side].warmUpDealt = after;
    const every = SET2_BASIC_NEUTRAL.warmUp.every;
    const crossed = Math.floor(after / every) - Math.floor(before / every);
    // Each crossing pays (one hit can cross two multiples), up to `perCombat` payouts a fight (R-SET2-RUNES-BN-04).
    const pays = Math.min(crossed, SET2_BASIC_NEUTRAL.warmUp.perCombat - warmUpPaid[side]);
    for (let i = 0; i < pays; i++) {
      warmUpPaid[side]++;
      fireTrigger('runeWarmUp', side);
      ctx.grantBonusGold(SET2_BASIC_NEUTRAL.warmUp.gold * flagCopiesOf(side, 'runeWarmUp'), side);
    }
  }

  /** GOLDEN HANDSHAKE, the combat half (Set 2 batch, owner 2026-11-12): a combat Gild (Auric Runemaster's Shout via
   *  `ctx.onGilded`, the Ancient of Time) gives the side's living minions +2/+2 for this fight (R-BUFF-PERM), per copy
   *  held, real time. */
  function goldenHandshakeCombat(gilded: Minion): void {
    const gside = gilded.side;
    if (!modsFor(gside).runeGoldenHandshake) return;
    const band = living(gside);
    if (band.length === 0) return;
    const k = flagCopiesOf(gside, 'runeGoldenHandshake');
    nextStep();
    fireTrigger('runeGoldenHandshake', gside);
    // Season 1: +3/+2, and every Gild improves it by the same amount for the rest of the game (the count goes home).
    const s1 = s1Rune(gside, 'runeGoldenHandshake');
    const level = s1 ? handshakeImproves[gside] + 1 : 1;
    const grant = s1 ? SEASON1_RUNES.goldenHandshake : SET2_BASIC_NEUTRAL.goldenHandshake;
    if (s1) { handshakeImproves[gside] += 1; shoutCarry[gside].season1HandshakeImproves = handshakeImproves[gside]; }
    for (const m of band) ctx.buff(m, grant.attack * level * k, grant.health * level * k, 'Golden Handshake');
  }

  /** `struck`: the body this hit landed on (it may already be at <=0, its death not yet resolved). */
  function noteAncientPummel(dealer: Minion, amount: number, struck?: Minion): void {
    const ap = modsFor(dealer.side).ancientPummel;
    const pc = modsFor(dealer.side).ancientPummelCopy;
    const pch = modsFor(dealer.side).ancientPummelCharge;
    const pf = modsFor(dealer.side).ancientFlash?.pummel;
    if ((!ap && !pc && !pch && !pf) || amount <= 0) return;
    const side = dealer.side;
    const heavy = modsFor(side).runeHeavyHand ? flagCopiesOf(side, 'runeHeavyHand') : 0;
    const before = ancientPummelDealt[side];
    const after = before + amount * (1 + heavy);
    ancientPummelDealt[side] = after;
    // ANCIENT OF WAR × Gorr: "pummel (200): get a copy of a minion in your warband." Repeating: one plain copy of a random
    // living friendly minion per multiple of `every` crossed by this hit (the side's grant stream picks it).
    // ANCIENT PASS 2 (owner 2026-11-16): "once per turn" = `max` payouts a fight (the tally keeps counting past it).
    if (pc) {
      const every = Math.max(1, pc.every);
      const crossed = Math.floor(after / every) - Math.floor(before / every);
      const draw = grantRngFor(side);
      for (let i = 0; i < crossed; i++) {
        if (pc.max !== undefined && ancientPummelPays[side] >= pc.max) break;
        const band = boards[side].filter((m) => !m.dead && m.health > 0);
        if (band.length === 0) break;
        ancientPummelPays[side] += 1;
        ancientProc(side); // GORR × WAR fires (R-FX-ANCIENT-PROC-01)
        ctx.grantToHand(band[draw.int(band.length)]!.cardId, side, dealer.uid);
      }
    }
    // ANCIENT OF WAR × Darah: "Pummel (140): Get a charge of Swap. (Once per combat.)" Albus' latch exactly: the first
    // crossing this fight pays ONE charge (a flagged `questTrigger`, live; settle banks it), later crossings are spent.
    // ANCIENT OF WAR × Frank (ancient pass 2, owner 2026-11-16: "pummel (300)"): `repeat`, every crossing pulses once.
    // Ancient pass 1 (owner 2026-11-16): otherwise `perCombat` lifts the cap (Darah pays on up to 2 crossings per fight).
    if (pch?.repeat) {
      const crossed = Math.floor(after / Math.max(1, pch.every)) - Math.floor(before / Math.max(1, pch.every));
      for (let i = 0; i < crossed; i++) fireTrigger(pch.flag, side);
    } else if (pch && !ancientPummelPaid[side]) {
      const crossed = Math.floor(after / Math.max(1, pch.every)) - Math.floor(before / Math.max(1, pch.every));
      const pay = Math.min(crossed, Math.max(1, pch.perCombat ?? 1) - ancientPummelChargePaid[side]);
      for (let i = 0; i < pay; i++) {
        ancientPummelChargePaid[side]++;
        fireTrigger(pch.flag, side);
      }
      if (ancientPummelChargePaid[side] >= Math.max(1, pch.perCombat ?? 1)) ancientPummelPaid[side] = true;
    }
    // ANCIENT OF WAR × Flash (owner 2026-10-09): "Pummel (400): get a copy of a random enemy minion (once per combat)."
    // Albus' latch: the first crossing this fight pays one copy of a random LIVING enemy body, live (Bonds: exact).
    // ANCIENT PASS 2 (owner 2026-11-16): "twice per combat" (`max`, absent = the original once).
    if (pf) {
      const crossed = Math.floor(after / Math.max(1, pf.every)) - Math.floor(before / Math.max(1, pf.every));
      const foe: Side = side === 'player' ? 'enemy' : 'player';
      // THE FINAL HIT STILL PAYS (owner 2026-11-16, R-FINAL-HIT-01: "the final kill or death etc still needs to finish all
      // triggers"). The pool is the enemy bodies still standing; when the crossing hit itself felled the LAST of them
      // (the fight is about to end), the copy is of the body that hit just struck: it was an enemy minion at the moment
      // the threshold was crossed, the same body Flash's own Last claim copies. Only with nothing to copy at all is no
      // payout spent (a payout is counted only when a copy is given). Mid-fight picks are unchanged (same pool, same draw).
      for (let i = 0; i < crossed && ancientPummelPays[side] < Math.max(1, pf.max ?? 1); i++) {
        const band = boards[foe].filter((m) => !m.dead && m.health > 0);
        const pick = band.length > 0 ? band[grantRngFor(side).int(band.length)]! : struck && struck.side === foe ? struck : undefined;
        if (!pick) break;
        ancientPummelPays[side] += 1;
        ancientProc(side); // FLASH × WAR fires (R-FX-ANCIENT-PROC-01)
        flashToHand(side, flashBodyOf(pick), dealer.uid);
      }
    }
    if (!ap) return;
    if (ancientPummelPaid[side]) return;
    const every = Math.max(1, ap.every);
    if (Math.floor(after / every) - Math.floor(before / every) <= 0) return;
    ancientPummelPaid[side] = true;
    ancientProc(side); // ALBUS × WAR fires (R-FX-ANCIENT-PROC-01)
    for (let i = 0; i < ap.count; i++) ctx.grantToHand(ap.cardId, side, dealer.uid);
  }

  function killOrReborn(minion: Minion, killer?: Minion): void {
    nextStep(); // this victim's death is its own resolution step (the exchange's damage came before)
    // EXECUTE (R-EXECUTE-04): the mark is spent on this death. A gain that lifted an executed body's Health after the
    // hit is void: it dies at 0, and a Rise / Rebirth return below is a fresh body with no mark.
    if (executed.delete(minion.uid) && minion.health > 0) minion.health = 0;
    // Reborn (A.3 step 6): a minion's FIRST death fires its Deathrattle / on-death effects, then it returns
    // ONCE at its *base ATTACK* with **1 Health** (Hearthstone-style — regardless of its printed Health),
    // shedding combat buffs + granted keywords (Divine Shield, etc.), keeping printed keywords (minus the spent
    // Reborn). Golden → base attack ×2, but STILL 1 Health (owner ruling 2026-07-02) — auras apply on top after.
    // So a 7/8 buffed to a 13/10 body comes back a 7/1.
    // Undead carry-through + run-wide auras are still re-applied on top (Lantern/buy-time "everywhere" + the
    // Eternal-Knight enchant); general stat / Imp / Fodder buffs do NOT carry.
    // ── REBIRTH (new keyword, owner 2026-09-16) — resolved BEFORE Rise ────────────────────────────────────
    // The body returns ONCE with its FULL current body: stats (Health refilled to its max), granted buffs,
    // keywords (Rebirth itself spent; a Ward it carried at any point this fight restored), effects and every
    // per-instance counter — nothing is rebuilt from the def. Ordering rules, chosen here and pinned in tests:
    //   · Rebirth before Rise. A body holding both comes back whole first (its Rise stays armed, so its NEXT
    //     death Rises the printed body). The stronger return goes first so the buffs are not thrown away.
    //   · Echo fires on the Rebirth death exactly as on a Rise death (die → Echo → return to the RIGHT of what
    //     the Echo summoned), and the death is a REAL death (Avenge, tallies, on-death watchers, kill credit).
    //   · Taunt / Ward / Flurry / every other keyword comes back with the body (Rise sheds granted ones).
    //   · NOT a Rise: `onRise` watchers (Revenant, Rising Tide) stay quiet — Rebirth is its own keyword.
    //   · It IS a summon in full (the owner's Rise ruling 2026-08-12): the summon-entry suite runs, so Savagery /
    //     Jungle / onSummon watchers fire on the return.
    //   · A full board (7 living) at the return = an overflow; the body stays dead (Rise's rule).
    //   · Not re-armed: the returned body has no Rebirth unless something re-grants it.
    //   · Avenge progress restarts on the return (Rise's rule; a side-level tally is not part of the "body").
    //   · A body that dies to retaliation on its own swing and returns is NEXT TO ATTACK AGAIN (the Rise rewind
    //     in the main loop applies to a Rebirth return too).
    // Re-aligned with the Rise branch on 2026-09-16 (owner: "it acts like rise, so copy that"): every step below
    // is the Rise branch's step in the same order — death (rise-flagged) → reservation → tally → own Echo →
    // on-death watchers → kill credit → Avenge → overflow check → return → re-slot → `reborn` → summon-entry —
    // with the ONE intended difference that nothing is rebuilt from the def. Rise's Apple re-arm and `onRise`
    // are Rise-only by design.
    if (minion.keywords.includes('RB')) {
      minion.keywords = minion.keywords.filter((k) => k !== 'RB');
      if (minion.effects.some(isEchoEffect)) bumpDeathrattles(1, minion.side);
      const arr = boards[minion.side];
      const before = new Set(arr.map((m) => m.uid));
      const slot = arr.indexOf(minion);
      const body = { attack: minion.attack, maxHealth: Math.max(1, minion.maxHealth), keywords: [...minion.keywords] };
      minion.dead = true;
      endMinionQuest(minion); // QUEST: a death ends its tracking for this fight, a return included
      minion.health = 0;
      emit({ type: 'death', target: minion.uid, side: minion.side, rise: true });
      nextStep();
      // A Rebirth death is a REAL death for every death listener (R-DEATH-RETURN-01, owner 2026-10-06): the same
      // watchers the true-death branch runs, at the same point (right after the `death` event).
      const swarmBefore = beastialGiven[minion.side];
      deathWatchers(minion, true);
      firePartingCry(minion);
      deaths[minion.side] += 1; // counted before the Echo (R-AVWIN-02), as for a Rise
      noteCardDeath(minion);
      fireOwnDeathrattles(minion, killer);
      bus.emit('onDeath', { minion, side: minion.side, killer, ownAlreadyFired: true });
      if (minion.side === 'enemy') enemyDeaths++;
      noteKill(minion);
      questEventsFor[minion.side].push({ step: stepN, kind: 'friendlyDeath', tribes: [] });
      beastialSwarmImprove(minion.side); // R-DEATH-RETURN-01: the Avenge-paced watchers count this death too
      emitAvenge(minion.side, deaths[minion.side], minion);
      avengePacedDeathWatchers(minion, false);
      // Echo first, THEN the return (owner 2026-09-18): the Echo's summons took the freed room; no room now = an
      // overflow and the body stays dead — the same rule as a Rise.
      if (living(minion.side).length >= 7) {
        overflowed(minion.side, minion, minion.uid);
        if (isUndeadMinion(minion)) finalGateGraves[minion.side].push({ cardId: minion.cardId, golden: !!minion.golden }); // it stayed dead
        summonReturnExtras(minion, true); // ANCIENT OF GENESIS: the extra does not fit either (a real overflow)
        handSummonOnDeath(minion); // the return was attempted first and did not fit: the board is full, so Griff is not spent
        return;
      }
      minion.dead = false;
      minion.attack = body.attack;
      minion.maxHealth = body.maxHealth;
      minion.health = body.maxHealth;
      minion.keywords = body.keywords;
      if (wardBroken.has(minion.uid) && !minion.keywords.includes('DS')) minion.keywords.push('DS');
      wardBroken.delete(minion.uid);
      if (resilientBroken.has(minion.uid) && !minion.keywords.includes('RW')) minion.keywords.push('RW');
      resilientBroken.delete(minion.uid);
      if (minion.keywords.includes('RW') && !minion.keywords.includes('DS')) minion.keywords.push('DS');
      minion.divineShield = minion.keywords.includes('DS');
      minion.rebornAvailable = minion.keywords.includes('R');
      // Its AVENGE progress restarts, exactly as on a Rise (owner: "1/3 should reset to 0/3") and as on any body
      // placed mid-combat (`placeSummon` stamps the same baseline). Avenge progress is a side-level deaths tally,
      // not a buff, keyword or effect — so it is NOT part of the "full body" Rebirth keeps (owner 2026-09-16:
      // "it acts like rise, so copy that"). Stamped after its own death was tallied, so that death is no progress.
      minion.avengeBaseline = deaths[minion.side];
      // EVERY PER-BODY PER-COMBAT LIMIT RESETS on a return (owner 2026-10-21, R-RETURN-RESET-01, extending Foamguard's
      // R-DWARF-1021-02): Pummel caps, Brood Matron / Evolving Abomination, Whaloo, Immune Iggy / Bounty Bot, Gryphon,
      // Yeti, Foamguard. Bounded: a return needs a spent Rebirth / Rise. See `resetPerCombatLimits`.
      resetPerCombatLimits(minion, cards[minion.cardId]);
      let at = arr.indexOf(minion);
      arr.splice(at, 1);
      while (at < arr.length && !before.has(arr[at]!.uid)) at++;
      arr.splice(at, 0, minion);
      const after = at > slot ? arr[at - 1]!.uid : undefined;
      // A Rebirth return IS a combat summon (R-SUMMON-RETURN-01): the "summoned in combat" body grants
      // (Undertow's Ward, Hatchery, Packcraft, Food Chain, Spare Chair, Solid Ground, Containment) land on it before the `reborn` event, so
      // the return shows them from its first frame, exactly as a placed summon's snapshot does.
      nextStep();
      const rbGrant = returnSummonGrants(minion); // after nextStep: the rune pulse shares the return's beat
      emit({ type: 'reborn', target: minion.uid, hp: minion.health, attack: minion.attack, keywords: [...minion.keywords], ...(after ? { after } : {}), rebirth: true, ...arrivedWarded(minion) });
      // RUNE OF BEASTIAL SWARM on a Rebirth return (owner 2026-10-06: "a minion that rises/rebirths should get benefits
      // from beastial swarm"): the body kept everything it had, but the payouts that landed while it was dead (its own
      // death's, at least) reached only the living. "All Friendly and summoned Beasts" includes a returning one, so it
      // takes them now, as its own buff beat. (A Rise return gets the same through `applyAuras`' Beast pool.)
      const swarmOwed = beastialGiven[minion.side] - swarmBefore;
      if (swarmOwed > 0 && (isBeast(minion) || !!cards[minion.cardId]?.universalTribe)) { nextStep(); ctx.buff(minion, swarmOwed, swarmOwed, 'Beastial Swarm'); }
      if (rbGrant.attackNow && !minion.dead && minion.health > 0) pendingAttackOnSummon.push({ minion, interrupts: true, seq: immediateSummonSeq++ });
      summonEntryEffects(minion, minion.side);
      summonReturnExtras(minion); // ANCIENT OF GENESIS × Lord of the Risen: a Rebirth return is a summon too
      handSummonOnDeath(minion); // Griff: AFTER the body's own return (owner 2026-11-30, R-GRIFF-01), right of where it stands
      return;
    }
    if (minion.rebornAvailable) {
      minion.rebornAvailable = false;
      riseSerial.set(minion.uid, risesOf(minion) + 1); // the Rise is spent (see `risesOf`)
      // It really died: proc the unit's own Deathrattle / on-death effects (each death procs them) BEFORE the
      // body returns — so the Whelp's spawn + the Eternal Knight's +3/+2 land per death, not just on the last.
      if (minion.effects.some(isEchoEffect)) bumpDeathrattles(1, minion.side);
      // Rise = die → Deathrattle → return to the RIGHT of what it summoned (owner ruling 2026-07-06). The body
      // genuinely LEAVES its slot FIRST — flag it dead + emit a `death` (marked `rise`) so the replay shows the
      // removal before the rattle, then the rattle's summons fill the vacated slot, then the Rise re-inserts to
      // their right. The `rise` flag means the UI shows the death but does NOT count it as a kill: a Rise is
      // still NOT a friendly death for Avenge / the enemy-death tally / onDeath watchers (unchanged). `before`
      // snapshots the board so we can find the summoned block for the re-slot.
      const arr = boards[minion.side];
      const before = new Set(arr.map((m) => m.uid));
      const slot = arr.indexOf(minion);
      minion.dead = true;
      endMinionQuest(minion); // QUEST: a death ends its tracking for this fight, a return included
      minion.health = 0;
      emit({ type: 'death', target: minion.uid, side: minion.side, rise: true });
      nextStep(); // the rattle's effects are a separate resolution from the death itself
      // A Rise death is a REAL death for every death listener (R-DEATH-RETURN-01, owner 2026-10-06): the same
      // watchers the true-death branch runs, at the same point (right after the `death` event).
      deathWatchers(minion, true);
      firePartingCry(minion);
      // NO slot is held while the body is dead (owner 2026-09-18, reversing 2026-09-09): the Echo fires from the
      // death and its summons take the freed room first; the Rise is attempted only afterwards, below.
      // R-AVWIN-02 (fixed 2026-09-10): the death is COUNTED before its Echo fires, so an Avenge source the Echo
      // summons stamps a baseline that already includes this death — "the summoning death does not count".
      // The avenge broadcast itself still goes out after the Echo, unchanged.
      deaths[minion.side] += 1;
      noteCardDeath(minion);
      fireOwnDeathrattles(minion, killer); // a Rise death still has a killer — Jensen & Fi must reach it
      // A Rise death is a REAL death (owner ruling 2026-07-27, reversing 2026-07-02/07-06): it counts for
      // Avenge, the enemy-death tally, friendly-death quests and on-death watchers. The body genuinely leaves
      // play before returning — "minions that die and then rise should still count as a death".
      //
      // Tallied AFTER the rattle, matching the regular death path.
      //
      // …and every on-death WATCHER sees it too (owner 2026-07-27: "the minion effectively dies and should
      // trigger all on death effects"). `ownAlreadyFired` stops the broadcast re-running the dying body's own
      // rattle, which `fireOwnDeathrattles` handled a line above — see the guard in `registerEffect`.
      bus.emit('onDeath', { minion, side: minion.side, killer, ownAlreadyFired: true });
      if (minion.side === 'enemy') enemyDeaths++;
      noteKill(minion);
      // (`deaths[side]` was incremented above, before the Echo — R-AVWIN-02.)
      questEventsFor[minion.side].push({ step: stepN, kind: 'friendlyDeath', tribes: [] });
      beastialSwarmImprove(minion.side); // R-DEATH-RETURN-01: the Avenge-paced watchers count this death too
      emitAvenge(minion.side, deaths[minion.side], minion);
      avengePacedDeathWatchers(minion, false);
      // ECHO FIRST, THEN THE RISE ATTEMPTS (owner ruling 2026-09-18: "the Echo triggers first, then the minion
      // attempts to Rise" — for ALL Rise/Echo interactions; reverses the 2026-09-09 "a rising body holds its
      // slot"). The Echo's summons took the freed slot; if the side is at 7 living now, the return does not fit —
      // and that COUNTS AS AN OVERFLOW (unchanged: "it DOES count as overflowing if a rising minion does not
      // fit"): the overflow watchers fire, and the body stays dead for real. Its (rise-flagged) death was
      // already emitted and tallied above, so nothing is pushed twice.
      if (living(minion.side).length >= 7) {
        overflowed(minion.side, minion, minion.uid);
        if (isUndeadMinion(minion)) finalGateGraves[minion.side].push({ cardId: minion.cardId, golden: !!minion.golden }); // Final Gate: it stayed dead
        summonReturnExtras(minion, true); // ANCIENT OF GENESIS: the extra does not fit either (a real overflow)
        handSummonOnDeath(minion); // the return was attempted first and did not fit: the board is full, so Griff is not spent
        return;
      }
      // Rise: revive the SAME body (keeps its uid → "reborn attacks again" + every per-instance carry-back
      // still work) at base ATTACK with 1 Health, shedding combat buffs + granted keywords.
      minion.dead = false;
      // R-RISE-06: freeze what the ORIGINAL copy carries home, before anything below resets it. Only the first Rise
      // records (a Deathtouched Apple's second Rise is already a fresh copy).
      if (!riseCarry.has(minion.uid)) {
        riseCarry.set(minion.uid, {
          summonBonus: minion.summonBonus,
          hpGrantBonus: minion.hpGrantBonus,
          spellProgress: minion.spellProgress,
          buffCount: buffCounts.get(minion.uid) ?? 0,
          permaGain: minion.permaGain ? { ...minion.permaGain } : undefined,
          permaRuby: minion.permaRuby ? { ...minion.permaRuby } : undefined,
          permaRows: minion.permaRows ? minion.permaRows.map((r) => ({ ...r })) : undefined,
          permaGifts: minion.permaGifts ? minion.permaGifts.map((r) => ({ ...r })) : undefined,
          engraved: minion.keywords.includes('EG') || !!minion.auraEngraved,
        });
      }
      const def = cards[minion.cardId];
      const mul = minion.golden ? 2 : 1;
      // RUNE OF THE GEM CRYPT (Set 3 design pass): the Ruby stats this body carries (its Shop Rubies + this fight's) are
      // read BEFORE the Rise resets its stats, and come back with it below.
      const gemCryptRuby = modsFor(minion.side).runeGemCrypt
        ? { attack: (minion.buffs?.find((b) => b.source === 'Ruby')?.attack ?? 0) + (minion.rubyGain?.attack ?? 0), health: (minion.buffs?.find((b) => b.source === 'Ruby')?.health ?? 0) + (minion.rubyGain?.health ?? 0) }
        : null;
      // (Rune of Rebirth no longer alters this path — as of 2026-07-21 it GRANTS Rise to 2 random allies at
      // Start of Combat instead of changing the Health a Rise returns at.)
      if (def) {
        minion.attack = Math.max(0, def.attack * mul);
        minion.health = 1; // Rise always returns at 1 Health
        minion.maxHealth = minion.health;
        minion.keywords = def.keywords.filter((k) => k !== 'R');
        minion.divineShield = def.keywords.includes('DS');
      } else {
        minion.keywords = minion.keywords.filter((k) => k !== 'R');
        minion.health = 1;
        minion.maxHealth = 1;
      }
      // RUNE OF THE DEATHTOUCHED APPLE: a minion that Rises gets Rise BACK, so it can go again. Budgeted per
      // combat (2 uses) — without a budget this is an infinite loop, since each Rise would re-arm the next.
      // Re-armed AFTER the strip above, which is what clears `R` in both branches.
      const apple = appleUsesFor(minion.side);
      if (apple && apple.left > 0) {
        apple.left -= 1;
        if (!minion.keywords.includes('R')) minion.keywords.push('R');
        minion.rebornAvailable = true;
        emit({ type: 'keyword', target: minion.uid, keyword: 'R' });
        fireTrigger('runeDeathtouchedApple', minion.side);
      }
      // Granted blessings shed with the granted keywords: a golden-Taurus ×2 (`gainMult`) doesn't survive
      // the Rise — the EG it came with is already gone, and a lingering multiplier would double gains the
      // carry-back no longer records (display-vs-persist divergence).
      minion.gainMult = undefined;
      // A RISEN BODY IS THE PRINTED BODY (owner ruling 2026-08-08): everything GRANTED to this instance
      // during the fight resets with its stats. The Sunmane/Better-Bot/Spell-Weld/Empty-Graves rallies were
      // riding through the Rise — a body came back "fresh" yet still carried another minion's gift.
      minion.rallySpreadAtk = undefined;
      minion.rallyMechAtk = undefined;
      minion.rallySpellWeld = undefined;
      minion.emptyGravesRally = undefined;
      minion.bloodlustRally = undefined;
      // A risen body is the card AS PRINTED (owner 2026-09-09, R-RISE-01): the per-instance improvements it had
      // accrued — Sergey's Echo HP grant, a Chef's tally, an overflow bank, an End-of-Turn escalation — reset
      // with its stats and keywords, exactly as the shop's Rise rebuilds the body from the def.
      minion.hpGrantBonus = undefined;
      minion.summonBonus = 0; // combat only: the board card keeps the original's count (R-RISE-06, `riseCarry`)
      minion.eotBonus = undefined;
      minion.sellBonus = undefined;
      minion.overflowBonus = undefined;
      minion.chefGrantedLast = undefined;
      // THE RUBIES PLAYED ON THIS BODY reset too (owner report 2026-10-26, R-RISE-07): "the golems summoned should have
      // been 1/1's since the risen copy had 0 rubies played on it". Every Ruby read (`rubyTallyOf`: Gem Carver, Geode,
      // Kurse; Ruby Shrapnel; Gem Golem; Porkbelly) is the carried shop 'Ruby' entry plus this fight's `rubyGain`, so
      // both go. `buffs` is SHARED BY REFERENCE with the run board card, so it is REPLACED, never mutated — the Shop
      // card keeps its Ruby ledger (R-RISE-06). Only the per-card run enchant entry stays: `applyAuras(m, true)` below
      // reads it as the fallback for a served board's Eternal Knight (an Aura, which R-RISE-01 re-applies). The
      // carry-back is unaffected: `riseCarry` froze the original's `permaRuby` above. Gem Crypt keeps the Rubies
      // explicitly, below, by re-seeding `rubyGain` with them.
      {
        const kept = def ? minion.buffs?.filter((b) => b.source === def.name) : undefined;
        minion.buffs = kept && kept.length > 0 ? kept : undefined;
      }
      minion.rubyGain = undefined;
      // Ashen Heir's bank of Imp stats is accrued BY this body, waiting for its next Imp: a fresh copy holds none.
      minion.impBank = undefined;
      resetPerCombatLimits(minion, def); // every per-body per-combat limit starts fresh (R-RETURN-RESET-01, owner 2026-10-21)
      // …and its AVENGE progress restarts (owner: "1/3 should reset to 0/3"). Avenge counts are a side-level
      // deaths tally, so the reset is a per-instance BASELINE: everything before this moment no longer counts
      // for this body. Stamped AFTER its own rise-death was tallied, so that death isn't "progress" either.
      minion.avengeBaseline = deaths[minion.side];
      applyAuras(minion, true); // Reborn reset stats to base — re-apply every run-wide aura on top
      if (gemCryptRuby && (gemCryptRuby.attack > 0 || gemCryptRuby.health > 0)) {
        minion.attack += gemCryptRuby.attack;
        minion.health += gemCryptRuby.health;
        minion.maxHealth += gemCryptRuby.health;
        // The kept Rubies are still "this minion's Rubies" for every Ruby read (R-SET3RUNE-31), now that the Rise
        // cleared the ledger above (R-RISE-07): a Gem Crypt Carver's risen copy still summons Ruby Golems.
        minion.rubyGain = { attack: gemCryptRuby.attack, health: gemCryptRuby.health };
        fireTrigger('runeGemCrypt', minion.side);
      }
      // Re-slot the risen body to just after the contiguous block its Deathrattle summoned into its old slot
      // (each freshly-summoned token isn't in `before`) → it returns to their RIGHT. No summons → it stays put.
      let at = arr.indexOf(minion);
      arr.splice(at, 1);
      while (at < arr.length && !before.has(arr[at]!.uid)) at++; // skip the tokens the rattle just summoned
      arr.splice(at, 0, minion);
      const after = at > slot ? arr[at - 1]!.uid : undefined; // anchor the UI re-slot to the token on its left
      // ANCIENT OF WAR × Lord of the Risen (owner 2026-09-26: "The minion chosen by Undying returns with double Attack
      // and attacks immediately"): the returned body's Attack doubles (after its auras), before the `reborn` event,
      // so the return shows the doubled number. Its strike is queued below, once the return has settled.
      const undying = undyingUids.has(minion.uid) ? modsFor(minion.side).ancientUndying : undefined;
      if (undying?.war) minion.attack *= 2;
      const spentTint = riseTint.get(minion.uid);
      riseTint.delete(minion.uid);
      nextStep(); // the body's return is its own moment, after the rattle's summons
      if (undying?.war) ancientProc(minion.side); // RISEN × WAR fires on the Undying body's return (R-FX-ANCIENT-PROC-01)
      // A Rise return IS a combat summon (R-SUMMON-RETURN-01): the "summoned in combat" body grants (Undertow's
      // Ward, Hatchery, Packcraft, Food Chain, Spare Chair, Solid Ground, Containment) land on the printed body it returns as, after its
      // Auras, before the `reborn` event — so the return shows them from its first frame.
      const riseGrant = returnSummonGrants(minion); // after nextStep: the rune pulse shares the return's beat
      emit({ type: 'reborn', target: minion.uid, hp: minion.health, attack: minion.attack, keywords: [...minion.keywords], ...(after ? { after } : {}), ...(spentTint ? { tint: spentTint } : {}), ...arrivedWarded(minion) });
      // ANCIENT OF DEATH × Lord of the Risen (owner 2026-09-26: "Undying's target gains Rise after rising. (Once per
      // combat.)"): right after its return the Undying body regains Rise, ONCE per combat, as a BLUE Rise (the
      // regained keyword arrives on its own `keyword` beat, carrying the tint). Its next Rise is a normal one.
      if (undying?.regainRise && !undyingRegained.has(minion.uid)) {
        undyingRegained.add(minion.uid);
        if (!minion.keywords.includes('R')) minion.keywords.push('R');
        minion.rebornAvailable = true;
        riseTint.set(minion.uid, 'blue');
        nextStep();
        ancientProc(minion.side); // RISEN × DEATH fires (R-FX-ANCIENT-PROC-01)
        emit({ type: 'keyword', target: minion.uid, keyword: 'R', source: minion.uid, tint: 'blue' });
        fireTrigger(ANCIENT_CAP_SPENT_FLAG, minion.side); // the power's "(N left this combat)" ticks live
      }
      // `onRise` — the Rise watchers (Revenant, Rising Tide). Emitted once the body is BACK (auras re-applied,
      // re-slotted) so a watcher that buffs "your minions" reaches the risen body itself. The shop's twin is
      // `fireOnRise` in recruit.ts, off the same return (owner 2026-09-09: both phases, shop payouts permanent).
      bus.emit('onRise', { minion, side: minion.side });
      runeRiseRunes(minion); // Set 3 design pass: the Second Wind, then the Restless (after the minion watchers)
      // A Rise IS a summon, in FULL (owner ruling 2026-08-12, superseding the 2026-07-13 "quest count only"
      // carve-out): the returned body runs the same summon-entry suite as any placed summon — onSummon
      // watchers (Beardsley / King Oona / Groveweaver), tribe auras, the Zoo ordinal, Remains, Emberline,
      // Second Litter, Savagery / Jungle, Wolvie, and the quest tallies (all inside the shared helper).
      summonEntryEffects(minion, minion.side);
      // ANCIENT OF GENESIS × Lord of the Risen: a Rise is a summon, so it summons an extra body too: a copy of the
      // risen body at its return stats, WITHOUT Rise (a real overflow on a full board).
      summonReturnExtras(minion);
      // ANCIENT OF WAR: the returned Undying body attacks immediately. It cuts the line like an "attacks immediately"
      // summon (R-ORD-05): it strikes once this return settles, before the next normal attacker, and between the
      // swings of a Flurry (it rides the queue as an interrupting item with its own sequence stamp).
      // Rune of the Spare Chair on a return ("the first minion you summon … attacks immediately") rides the same
      // single queue item, so a body both grants pick strikes once, not twice.
      if ((undying?.war || riseGrant.attackNow) && !minion.dead && minion.health > 0) {
        pendingAttackOnSummon.push({ minion, interrupts: true, seq: immediateSummonSeq++ });
      }
      // Griff: AFTER the dying body's own Echo AND its own return (owner 2026-11-30: "griff is summoning ahead of rise
      // which is wrong, the rise should resolve first"; R-GRIFF-01). The risen body kept its uid, so "beside the fallen
      // body" is now immediately to the RIGHT of the risen one. It used to run inside `avengePacedDeathWatchers`,
      // before the return, where it took the freed room first (on a full board the Rise then overflowed).
      handSummonOnDeath(minion);
      return;
    }
    minion.dead = true;
    noteResonantEcho(minion);
    endMinionQuest(minion); // QUEST: a death ends its tracking for this fight
    minion.health = 0;
    emit({ type: 'death', target: minion.uid, side: minion.side });
    // RUNE OF THE FINAL GATE's graveyard: every Undead that really dies, printed body, in death order.
    if (isUndeadMinion(minion)) finalGateGraves[minion.side].push({ cardId: minion.cardId, golden: !!minion.golden });
    deathWatchers(minion, false);
    // Count enemy deaths (Cassen's Collision banks them toward its 5-kill payoff) and remember WHICH bodies
    // they were, first and last, for Flash.
    if (minion.side === 'enemy') enemyDeaths++;
    noteKill(minion);
    // Count your Deathrattles as they trigger (before firing, so Grim's own death counts toward its buff).
    const hasDeathrattle = minion.effects.some(isEchoEffect);
    if (hasDeathrattle) bumpDeathrattles(1, minion.side);
    nextStep(); // Deathrattles + on-death watchers resolve as their own step
    firePartingCry(minion);
    // Defer any Fel-Spikes-style board deaths across the base Echo (fired via the bus) + every re-fire below,
    // so all volleys land before a deferred victim resolves (see the withEchoDefer note). A no-op — byte-
    // identical events — for every death whose rattle never calls `resolveEchoDeath`.
    // R-AVWIN-02 (fixed 2026-09-10): the death is COUNTED before its Echo fires. An Avenge source summoned by
    // this body's Echo stamps `avengeBaseline = deaths[side]` on arrival, so counting first is exactly what keeps
    // the death that created it OUTSIDE its window. The avenge broadcast still fires after the Echo (below),
    // so resolution order is unchanged — only the tally the new body reads on arrival moved.
    deaths[minion.side] += 1;
    noteCardDeath(minion);
    withEchoDefer(() => {
      bus.emit('onDeath', { minion, side: minion.side, killer });
      // Rune of the Crucible: the sacrificed bodies return when the side's LAST minion dies. Checked AFTER the
      // Echoes fire, so an Echo that summons keeps the side alive and defers the return — the wipe has to be
      // real. Emptied on use: one resurrection per fight, and the returning bodies can't re-trigger it.
      if (crucibleBank[minion.side].length > 0 && boards[minion.side].every((m) => m.dead || m.health <= 0)) {
        const bank = crucibleBank[minion.side];
        crucibleBank[minion.side] = [];
        fireTrigger('runeCrucible', minion.side);
        // Each copy lands to the RIGHT of the one before it, so they come back in the order they were destroyed.
        // A full board (a Twilight pass banked six or more) drops the rest, like any summon that does not fit.
        let anchor: Minion = minion;
        for (const b of bank) {
          if (!cards[b.board.cardId]) continue;
          if (occupied(minion.side) >= 7) { overflowed(minion.side, b.board, minion.uid); continue; }
          anchor = landResummon(anchor, { ...b.board, keywords: [...(b.board.keywords ?? [])] }, minion.side, undefined, b.live);
        }
      }
      // RUNE OF THE FINAL GATE (set 3 batch 2, 2026-09-16): the FIRST time each combat the side's board becomes
      // EMPTY, summon three random Undead that died this combat — printed bodies (the Rise / Colossus precedent),
      // drawn without replacement from the death list, seeded. Mirrors the Crucible's wipe check above and runs
      // AFTER it: a Crucible return that refills the board means the wipe was not real, and the gate stays armed.
      // Once per fight, whatever it found (an empty graveyard still spends it — the board WAS empty).
      if (modsFor(minion.side).runeFinalGate && !finalGateUsed[minion.side]
          && boards[minion.side].every((m) => m.dead || m.health <= 0)) {
        finalGateUsed[minion.side] = true;
        const pool = [...finalGateGraves[minion.side]];
        if (pool.length > 0) {
          nextStep(); fireTrigger('runeFinalGate', minion.side);
          for (let i = 0; i < 3 && pool.length > 0; i++) {
            const g = pool.splice(ctx.rng.int(pool.length), 1)[0]!;
            const def = cards[g.cardId];
            if (!def) continue;
            summonMinion(minion.side, def, undefined, undefined, g.golden, false);
          }
        }
      }
      // Echo doublers re-proc the dying minion's own Deathrattle extra times — Sylus + Funeral Engine + the
      // first-echo-each-combat bonus, all folded additively in `playerEchoExtras` (see its note). Only for a
      // minion that actually has a Deathrattle (so the first-echo bonus isn't spent on a rattle-less body).
      const extra = hasDeathrattle ? playerEchoExtras(minion) : 0;
      const again = extra > 0 ? sylusRepeats(minion) : [];
      for (let r = 0; r < extra; r++) {
        logEchoAgain({ log: emit }, again, minion.uid, r + 1);
        // One wrap around the whole re-trigger: a body with two Echo effects is still ONE Echo triggering.
        asEcho(minion.side, () => {
          for (const effect of minion.effects) {
            if (!isEchoEffect(effect)) continue;
            withEffect(minion, effect, () => FACTORIES[effect.do]?.(ctx, minion, effect.params ?? {}, { minion, side: minion.side }));
          }
        }, minion);
      }
      // Each RE-TRIGGER is another Echo "triggered" (owner ruling 2026-07-08: TRIGGER-based counts — the Echo
      // objective + Grim's tally — scale with doublers; a MINION dying is still one death). Added after the
      // re-fires so all firings read the same tally value (the value at death), only the count grows.
      if (hasDeathrattle) bumpDeathrattles(extra, minion.side);
    });
    // Avenge: notify that side's avengers (the death was counted above, before the Echo — R-AVWIN-02).
    questEventsFor[minion.side].push({ step: stepN, kind: 'friendlyDeath', tribes: [] });
    beastialSwarmImprove(minion.side);
    emitAvenge(minion.side, deaths[minion.side], minion);
    avengePacedDeathWatchers(minion, true);
  }

  // ── DEATH WATCHERS (R-DEATH-RETURN-01, owner 2026-10-06) ──────────────────────────────────────────────────────
  // "a death that leads to a Rise or Rebirth is a real death for every death listener." The inline death listeners
  // below used to sit on `killOrReborn`'s TRUE-death branch only, so a body that died and then Rose or was Reborn
  // never reached them (Rune of Beastial Swarm was the owner's report). They now live here, ONE implementation,
  // called from all three death branches (true death, Rise death, Rebirth death) at the same point in each: the
  // watchers right after the `death` event, the Avenge-paced ones around `emitAvenge`. The bus `onDeath` broadcast,
  // the tallies and the dying body's own Echo were already shared and are untouched, so nothing fires twice.
  // Graveyards (Mossmemory Colossus, Final Gate) and the "your board is empty" checks (Pit Without End, Finality,
  // Crucible) stay true-death only: a returning body is not in the grave and its board is not empty.

  /** The death listeners that read the dying body. `returning` = this is a Rise / Rebirth death. */
  /** NEXUS'S CORE: every living Core with the marker `mark` that stands next to `m` (`m` may have just died), with the
   *  living minion on the Core's OTHER side. Dead bodies between them are stepped over, as every "adjacent" read does. */
  function coresBeside(m: Minion, mark: 'coreResonant' | 'coreFollowsAttacks'): [Minion, Minion | undefined][] {
    const row = boards[m.side];
    let out: [Minion, Minion | undefined][] | undefined;
    for (let i = 0; i < row.length; i++) {
      const core = row[i]!;
      if (!core.core || core === m || core.dead || core.health <= 0 || !core.effects.some((e) => e.do === mark)) continue;
      const step = (d: 1 | -1): Minion | undefined => {
        for (let k = i + d; k >= 0 && k < row.length; k += d) { const b = row[k]!; if (b === m || (!b.dead && b.health > 0)) return b; }
        return undefined;
      };
      const l = step(-1), r = step(1);
      if (l === m) (out ??= []).push([core, r]);
      else if (r === m) (out ??= []).push([core, l]);
    }
    return out ?? NO_CORES;
  }

  /** RESONANT CORE: who stood beside it is read BEFORE the Echo's first fire. Its own summons land between the two, so a
   *  read at the extra fires found the summons next to the Core and never the body. Taken once, by `playerEchoExtras`. */
  function noteResonantEcho(m: Minion): void { resonantEcho.set(m, coresBeside(m, 'coreResonant').length); }
  function takeResonantEcho(m: Minion): number {
    const n = resonantEcho.get(m);
    resonantEcho.delete(m);
    return n ?? coresBeside(m, 'coreResonant').length;
  }

  function deathWatchers(minion: Minion, returning: boolean): void {
    // ANCIENTS, batch C. WAR × Underdweller: the body as it died (true deaths only: a Rise / Rebirth body came back).
    // TIME × Underdweller: the first true death on the other side. DEATH × Gorun: the dying minion's Attack goes to a
    // random living friendly minion (a Rise death is a real death), a combat buff on its own beat.
    if (!returning) {
      if (playerState.questMods.ancientGraves || enemyState.questMods.ancientGraves) {
        ancientGraveLog.push({ cardId: minion.cardId, side: minion.side, attack: minion.attack, health: Math.max(1, minion.maxHealth), keywords: [...minion.keywords] });
      }
      const foe = OTHER[minion.side];
      if (modsFor(foe).ancientFirstFoeDeathCopy && !firstFoeDeath[foe]) firstFoeDeath[foe] = { cardId: minion.cardId, uid: minion.uid };
    }
    // ROSSLER × ANCIENT OF DEATH (owner 2026-12-03): "When an enemy minion dies, a random friendly minion gains its Attack
    // for this combat. (twice per combat)". The OTHER side's pairing hears this death (a Rise death is a real death).
    const killer = OTHER[minion.side];
    const rfd = modsFor(killer).ancientRosslerFoeDeath;
    if (rfd && minion.attack > 0 && rosslerFoeGives[killer] < Math.max(0, rfd.perCombat)) {
      const band = boards[killer].filter((m) => !m.dead && m.health > 0);
      if (band.length > 0) {
        rosslerFoeGives[killer] += 1;
        const heir = band[grantRngFor(killer).int(band.length)]!;
        nextStep(); // its own beat, not the death's
        ancientProc(killer); // ROSSLER × DEATH fires (R-FX-ANCIENT-PROC-01)
        fireTrigger(ANCIENT_CAP_SPENT_FLAG, killer); // the power's "(N left this combat)" ticks live
        ctx.buff(heir, minion.attack, 0, rfd.label);
      }
    }
    const dga = modsFor(minion.side).ancientDeathGivesAttack;
    // ANCIENT PASS 2 (owner 2026-11-16): "twice per turn" — `left` is what the Shop turn left of the budget.
    if (dga && minion.attack > 0 && (dga.left === undefined || deathGivesUsed[minion.side] < dga.left)) {
      const band = boards[minion.side].filter((m) => m !== minion && !m.dead && m.health > 0);
      if (band.length > 0) {
        deathGivesUsed[minion.side] += 1;
        const heir = band[grantRngFor(minion.side).int(band.length)]!;
        nextStep(); // its own beat, not the death's
        ctx.buff(heir, minion.attack, 0, dga.label);
        if (dga.flag) fireTrigger(dga.flag, minion.side); // the replay's live "left this turn" (R-ANCSYS-04)
      }
    }
    // MOSSMEMORY COLOSSUS's graveyard: every Beast that dies is recorded in DEATH ORDER, so its Echo can bring
    // back the three that fell earliest. The PRINTED body is what's recorded (cardId + golden), matching the
    // Rise precedent — "Rise resummons the PRINTED body" — rather than whatever the corpse had grown into.
    // Recorded here at the real death site so a Rise death (handled above, and a real death by the 2026-07-27
    // ruling) still counts. Both sides record: a served Colossus resummons its OWN dead.
    // A body that ALREADY came back this way is not recorded again. Without this the Colossus is its own
    // fuel: it is itself a Beast, so two of them resurrect each other, each new copy dies, enters the
    // graveyard under a fresh uid and is raised again — 134 bodies in the two-Colossi test before this guard.
    // "The first 3 other Beasts that died this combat" means three corpses, not three per resurrection.
    // RUNE OF EMBERLINE: the FIRST Imp to die each combat banks its stats for the next Imp summoned. The
    // Ashen Heir's rule, narrowed to one payout a fight — `maxHealth` for the same reason (what the Imp WAS,
    // not what the killing blow left). Per side, so a served board runs its own.
    // RUNE OF MOONHOWL: a dying Mage-Pup casts the Shop spell it was taught — the taught spell rides the
    // instance (`taughtSpellId`), and `battlecryCastTaughtSpell` is the exact combat cast the Shout re-fires
    // use (targeted spells pick a seeded-random living friendly), so the Echo is the Shout, on death.
    if (modsFor(minion.side).runeMoonhowl && minion.cardId === 'b2_magepup' && minion.taughtSpellId) {
      // Not routed through `battlecryCastTaughtSpell`: that factory refuses a DEAD caster (correct for the
      // Shout re-fires it serves), and an Echo's caster is by definition dead. Same cast, inlined — targeted
      // spells pick a seeded-random living friendly, and the whole thing rides `castInCombat` so it is a
      // genuine cast (a Runebloom Matriarch multiplies it).
      const taught = cards[minion.taughtSpellId];
      if (taught?.spell && combatCastable(taught)) {
        nextStep(); fireTrigger('runeMoonhowl', minion.side);
        castInCombat(ctx, minion, () => {
          const friends = living(minion.side);
          if (taught.target && friends.length === 0) return;
          const targets = taught.target ? [pickAutoTarget(rng, friends)!] : undefined;
          if (resolveCombatSpellCast(ctx, minion, taught, targets)) {
            emit({ type: 'sc', source: minion.uid, text: `${minion.name} casts ${taught.name}`, spellId: taught.id });
          }
        });
      }
    }
    // RUNE OF ANCESTRAL ROAR: a dying Dragon with a Shout fires that Shout as an Echo. Same firing block the
    // War Chorus uses, aimed at the dying body rather than the left-most one — this is the minion's OWN Shout,
    // granted to it as an Echo, so there is no left-most pick to make and no once-per-combat latch: the rune
    // grants an ability to every qualifying Dragon rather than firing once itself.
    if (modsFor(minion.side).runeAncestralRoar
        && isTribeOf(minion, 'dragon', cards) // R-ALL-TYPES-EVERYWHERE-01
        && minion.effects.some((e) => e.on === 'onPlay')) {
      nextStep(); fireTrigger('runeAncestralRoar', minion.side);
      // q-interact-combat-shout-multipliers (owner APPROVE 2026-08-27): the granted Echo's Shout folds the
      // Battlecry multipliers (Drakko) like every other combat Shout re-fire (Ryme / Sovereign / Dawnclaw).
      const roarReps = drakkoRepeats(ctx, minion.side);
      for (let r = 0; r < roarReps; r++) fireShout(ctx, minion, minion, r); // R-SHOUT-TRIGGER-01: the shared Shout path
    }
    // RUNE OF RUBY SHRAPNEL: a dying Ruby-buffed body scatters its Ruby stats across the survivors. The tally
    // is the same read the Gemheart line and Rune of the Gem Golem use — the carried shop 'Ruby' buff plus
    // this fight's `rubyGain` — so a Ruby counts the same whether it was played in the shop or mid-fight.
    // Split evenly and FLOORED: 5 Attack across 2 survivors is 2 each, not 2.5, and a share that rounds to
    // nothing simply doesn't land rather than being topped up to 1 (which would make wide boards free value).
    if (modsFor(minion.side).runeRubyShrapnel) {
      const carried = minion.buffs?.find((b) => b.source === 'Ruby');
      // The split lands once per copy held (boolean-flag family, owner 2026-08-27): the survivors share the
      // Ruby stats × copies, dealt through the same round-robin dispersal.
      const rs = flagCopiesOf(minion.side, 'runeRubyShrapnel');
      const tally = {
        attack: ((carried?.attack ?? 0) + (minion.rubyGain?.attack ?? 0)) * rs,
        health: ((carried?.health ?? 0) + (minion.rubyGain?.health ?? 0)) * rs,
      };
      const survivors = living(minion.side).filter((m) => m !== minion);
      if (survivors.length > 0 && (tally.attack > 0 || tally.health > 0)) {
        // DISPERSE the literal stats rather than dividing them (owner ruling 2026-08-07). An even split floors,
        // and a floor loses points: 2 Attack across 3 survivors used to pay nothing at all. Handing them out
        // one at a time, round-robin from the left, spends every point — 2 across 3 gives the first two
        // survivors +1 each and the third nothing. Attack and Health are dealt independently, both starting at
        // the left, so a 2/2 body's Attack and Health land on the same two minions rather than scattering.
        const share = survivors.map(() => ({ attack: 0, health: 0 }));
        for (let i = 0; i < tally.attack; i++) share[i % survivors.length]!.attack += 1;
        for (let i = 0; i < tally.health; i++) share[i % survivors.length]!.health += 1;
        nextStep(); fireTrigger('runeRubyShrapnel', minion.side);
        for (let i = 0; i < survivors.length; i++) {
          const sh = share[i]!;
          if (sh.attack > 0 || sh.health > 0) ctx.buff(survivors[i]!, sh.attack, sh.health, 'Ruby Shrapnel');
        }
      }
    }
    if (modsFor(minion.side).runeEmberline && !emberlineBank[minion.side] && cards[minion.cardId]?.imp) {
      emberlineBank[minion.side] = { attack: Math.max(0, minion.attack), health: Math.max(0, minion.maxHealth) };
    }
    // RUNE OF BACKBEAT: the first Echo triggered each combat also fires your LEFT-MOST Rally. Hooked at the
    // real death site — a Deathrattle is dispatched through the `onDeath` bus, so `fireOwnDeathrattles` (the
    // FORCED-Echo path used by Echoing Coop and Bone Throne) is not where an ordinary Echo passes. Gated on
    // the dying body actually HAVING an Echo, so a plain death can't spend the rune, and on a living Rally
    // body, since a free Rally on a corpse pays nothing.
    if (modsFor(minion.side).runeBackbeat && !backbeatUsed[minion.side]
        && minion.effects.some(isEchoEffect)) {
      const lead = living(minion.side).find((m) => m.keywords.includes('RL') && m.effects.some((e) => e.on === 'onAttack'));
      if (lead) {
        backbeatUsed[minion.side] = true;
        fireTrigger('runeBackbeat', minion.side);
        // One Rally fire per copy held (boolean-flag family, owner 2026-08-27).
        for (let k = 0; k < flagCopiesOf(minion.side, 'runeBackbeat'); k++) fireFreeRally(lead, minion.side);
      }
    }
    if (!returning) fallen[minion.side].push({ uid: minion.uid, cardId: minion.cardId, golden: minion.golden, attack: minion.attack, maxHealth: Math.max(1, minion.maxHealth) });
    // Only a body that STAYS dead enters the Colossus graveyard: a Rise / Rebirth body is back on the board, and
    // resurrecting it would copy a living minion (the Final Gate graveyard follows the same rule).
    if (!returning && (minion.tribe === 'beast' || minion.tribe2 === 'beast' || (!!minion.universalTribe || !!cards[minion.cardId]?.universalTribe))
        && !raisedBodies.has(minion.uid)) {
      deadBeasts[minion.side].push({ uid: minion.uid, cardId: minion.cardId, golden: minion.golden, attack: minion.attack, maxHealth: minion.maxHealth ?? minion.health });
    }
    const dyingIsBeast = minion.tribe === 'beast' || minion.tribe2 === 'beast' || (!!minion.universalTribe || !!cards[minion.cardId]?.universalTribe);
    // RUNE OF BEASTIAL SWARM: "When a friendly Beast dies, give all your Beasts +N/+N. Avenge (2): Improve this."
    // (owner rulings 2026-09-28, R-AURA-03 — in combat a Beast grant lasts the fight; the Shop half lives in
    // recruit.ts `fireOnFriendDeath`). Living Beasts gain it on the spot
    // and later Beast summons this fight inherit it (the side's combat Beast pool, `beastAtkAuraFor`), but NOTHING
    // carries back — the 2026-09-23 run-wide Beast Aura carry is gone. Only the per-death LEVEL persists (Avenge
    // improvement, `beastialSwarmLevel`). Once per copy held (boolean-flag family, owner 2026-08-27).
    if (dyingIsBeast && modsFor(minion.side).runeBeastialSwarm) {
      const n = beastialLevel[minion.side];
      if (n > 0) {
        const side = minion.side;
        nextStep(); fireTrigger('runeBeastialSwarm', side);
        const bs = n * flagCopiesOf(side, 'runeBeastialSwarm');
        beastAtkAuraFor[side] += bs;
        beastialGiven[side] += bs; // what a Rebirth body dead at this moment is owed on its return
        beastHpAuraFor[side] += bs;
        for (const m of living(side)) if (m.tribe === 'beast' || m.tribe2 === 'beast' || (!!m.universalTribe || !!cards[m.cardId]?.universalTribe)) ctx.buff(m, bs, bs, 'Beastial Swarm');
      }
    }
    // Candlelight Toll: your Kobolds have "Echo: get a Ruby". Implemented as a run-wide rule rather than by
    // stamping an effect onto each body, so Kobolds summoned mid-combat carry it too. Grants through the same
    // carry-back channel every hand grant uses.
    //
    // BUG FIX 2026-08-14 (owner report): this used `grantToHand('ruby', …)`, which carries back a RAW POOL COPY
    // of the Ruby card — a flat 1/1 — so a Kobold deck that had built its Rubies up to +3/+3 got 1/1 Rubies out
    // of the quest while every other source paid full strength. Rubies are MINTED, never conjured: `grantRubies`
    // rides `playerRubyGrants`, which runs the run's real `mintRubies` at settle with the live `rubyBonus` baked
    // in (and fires the Motherlode / Candle Conduit "when you GET a Ruby" watchers, which the hand-grant channel
    // also skipped). Same replay `toHand` event either way.
    if (modsFor(minion.side).candlelightToll && isTribeOf(minion, 'kobold', cards)) { // R-ALL-TYPES-EVERYWHERE-01
      ctx.grantRubies(1, minion.side, minion.uid);
    }
    // Rune of the Gem Golem (owner rework 2026-09-23): a dying Kobold summons a GEMHEART GOLEM — the printed 1/1
    // token — carrying the Kobold's Rubies on top (the carried shop 'Ruby' buff plus this fight's gains, the same
    // read the arena's `rubyTallyOf` does). It lands whether or not the Kobold held any Rubies: the text no
    // longer gates on them (it used to summon a bare token with stats EQUAL to the Ruby bonuses, or nothing).
    // The Golem is itself a Kobold, so a dying Golem is EXCLUDED — otherwise every Golem death would summon the
    // next one and the chain would never end (the old Ruby gate was what stopped it at one link).
    if (modsFor(minion.side).runeGemGolem && minion.cardId !== 'gemheart-shard'
        && (minion.tribe === 'kobold' || minion.tribe2 === 'kobold' || (!!minion.universalTribe || !!cards[minion.cardId]?.universalTribe))) {
      const carried = minion.buffs?.find((b) => b.source === 'Ruby');
      const tally = {
        attack: (carried?.attack ?? 0) + (minion.rubyGain?.attack ?? 0),
        health: (carried?.health ?? 0) + (minion.rubyGain?.health ?? 0),
      };
      const golemDef = cards['gemheart-shard'];
      if (golemDef) {
        fireTrigger('runeGemGolem', minion.side);
        // One token per copy held (boolean-flag family, owner 2026-08-27) — board room permitting.
        for (let k = 0; k < flagCopiesOf(minion.side, 'runeGemGolem'); k++) {
          summonMinion(minion.side, golemDef, minion.uid, undefined, false, false,
            { attack: golemDef.attack + tally.attack, health: golemDef.health + tally.health, maxHealth: golemDef.health + tally.health });
        }
      }
    }
  }

  /**
   * GRIFF (Cascades Beasts, owner 2026-11-29): "When a friendly Beast dies, summon Griff. (Once per combat)". A HAND
   * watcher: the card carries the passive marker `handSummonOnTribeDeath` and, while it sits in this side's hand, a
   * friendly `tribe` death summons a COPY of it beside the fallen body through the Spirit hand-summon
   * (`summonCopyFromHand`: current hand stats, keywords and gilding; the card stays in hand; a real summon, so every
   * "when you summon a Beast" watcher hears it). Every death counts (a Rise or Rebirth death is a real death,
   * R-DEATH-RETURN-01), after the dying body's own Echo AND its own return (Rise / Rebirth: the body comes back first
   * and the copy lands immediately to its right; owner 2026-11-30), in hand order. Once per combat per card; GRIFF'S NEST makes it
   * twice. A full board spends nothing: the card waits for the next Beast death. A Griff on the BOARD does nothing
   * (the marker is never dispatched), and a locked hand card never leaves the hand. Either side.
   */
  function handSummonOnDeath(dead: Minion): void {
    const side = dead.side;
    const pool = handPool(side);
    if (pool.length === 0) return;
    for (const h of [...pool]) {
      if (h.locked) continue;
      const eff = cards[h.cardId]?.effects.find((e) => e.do === 'handSummonOnTribeDeath');
      if (!eff) continue;
      const want = eff.params?.tribe;
      const tribe = typeof want === 'string' ? want : '';
      if (tribe && !isTribeOf(dead, tribe, cards)) continue;
      // "A DIFFERENT friendly Beast" (owner 2026-12-11, R-GRIFF-DIFFERENT-01): a dying body of the watcher's own card
      // never summons it, so a Griff copy (or a Griff played to the board) dying does not bring out another Griff.
      if (eff.params?.different && dead.cardId === h.cardId) continue;
      const key = handKey(side, h.uid);
      // ONE cap function, read by the printed "(Once / Twice per combat)" too (R-GRIFF-TEXT-01).
      const cap = handSummonOnDeathCap(eff.params, !!modsFor(side).runeGriffsNest);
      const used = handDeathSummons.get(key) ?? 0;
      if (used >= cap) continue;
      // A hand card is spent as a summon source the first time it is copied. Its second Nest summon re-opens it for
      // this one call; if the copy does not land (a full board) the mark goes back, so nothing else can take it.
      const reopened = used > 0 && handCopiedUids.delete(key);
      if (used === 0 && handCopiedUids.has(key)) continue; // something else already summoned it this fight
      nextStep();
      const logFrom = events.length;
      // GILDED (owner 2026-12-15): "summon this from hand with double stats" (`goldenStatMult` on the marker).
      const gildedMult = h.golden && typeof eff.params?.goldenStatMult === 'number' ? eff.params.goldenStatMult : 1;
      ctx.summonCopyFromHand(side, h.uid, dead.uid, false, gildedMult);
      if (handCopiedUids.has(key)) {
        handDeathSummons.set(key, used + 1);
        // Presentation: how many more times this card can still summon itself this fight (Griff's Nest), stamped on the
        // summon so the hand card greys only once it is really spent (R-HANDSUMMON-BEAT-01). Absent = spent.
        const left = cap - (used + 1);
        if (left > 0) {
          for (let i = logFrom; i < events.length; i++) {
            const ev = events[i]!;
            if (ev.type === 'summon' && ev.side === side && ev.fromHandUid === h.uid) { ev.fromHandLeft = left; break; }
          }
        }
        if (used > 0) fireTrigger('runeGriffsNest', side); // the rune's pulse: this summon is the one it bought
      } else if (reopened) handCopiedUids.add(key);
    }
  }

  /** PARTING CRY (spell): one-shot, so a body pays it on its FIRST death, Rise / Rebirth deaths included. */
  function firePartingCry(minion: Minion): void {
    // PARTING CRY (spell): this body's SHOUT fires as it dies, before its Echo. One-shot — spent here, so a
    // Rise/resummon of the same body never pays twice.
    if (minion.partingCry) {
      minion.partingCry = false;
      if (minion.effects.some((e) => e.on === 'onPlay')) {
        // `cast: true` is what makes the UI PLAY something: an `sc` without it is classified as narration
        // (log line + a small trigger pulse) and draws no animation at all — see the `sc` case in
        // useCombatReplay. The cry is a real, visible proc, so it flashes on the dying body (owner report
        // 2026-08-17: "why isn't parting cry showing the shout animations").
        // Route through the SAME machinery every other Shout-trigger uses (Dawnclaw, Ryme, Thunderous
        // Sovereign): `replayCombatBattlecry` for the effect itself, then the `battlecryTriggered` bus emit.
        // Calling the `onPlay` FACTORIES directly — as this used to — fired the effect but skipped the emit,
        // so every "after you trigger a Shout" watcher silently missed it (owner report 2026-08-16:
        // Embermouth Whelp gained nothing, and Deepvein Tender's +1 Health never showed its buff text).
        // q-interact-combat-shout-multipliers (owner APPROVE 2026-08-27): the cry folds the Battlecry
        // multipliers (Drakko) like every other combat Shout re-fire — one sc + emit per fire, Ryme-style.
        const reps = drakkoRepeats(ctx, minion.side);
        for (let r = 0; r < reps; r++) {
          emit({ type: 'sc', source: minion.uid, text: `${minion.name}'s parting cry`, cast: true, ...drakkoMark(ctx, minion.side, r) });
          replayCombatBattlecry(ctx, minion); // emits `battlecryTriggered` per fire (R-SHOUT-TRIGGER-01)
        }
      }
    }
  }

  /** Rune of Beastial Swarm's Avenge (2) improvement. Called right before `emitAvenge` on every death path. */
  function beastialSwarmImprove(side: Side): void {
    // RUNE OF BEASTIAL SWARM — Avenge (2): every 2 friendly deaths, raise the per-death amount by +2. Permanent:
    // the player side's grown level carries back into the run (`playerBeastialSwarmLevel`).
    if (modsFor(side).runeBeastialSwarm && deaths[side] % 2 === 0) {
      beastialLevel[side] += 2;
      fireTrigger('runeBeastialSwarm', side);
    }
  }

  // ── SET 2 RUNE BATCH, EPIC TRIBAL (owner 2026-11-12, reworked 2026-11-13): the rune-damage runes ──
  /** A rune volley DEALT BY a minion (owner 2026-11-13: Hellfire, Pitchforks and Imp Legion are Demon damage): `amount`
   *  to each of `targets`, the Fel Spikes spray shape (`sprayDamageExceptFriendlyTribe`). Every hit lands first, with
   *  its `friendlyDemonDealtDamage` reactions QUEUED (R-DEMON-DMG-DEATH-01), then the queue flushes in hit order (one
   *  reaction per LANDED hit: Rad Rachel, Impossible Todd, Ruinous Lord, Rune of Ruins), then each felled body dies in
   *  order, the dealer credited as its killer. Because the dealer is the source, each landed hit also advances its
   *  Pummel meter and an Execute dealer executes what it lands on (its venom spends on the first landed hit, exactly as
   *  a spray's). A dead dealer (a dying Demon) deals it the same way, as Fel Spikes' Echo. PRESENTATION ONLY
   *  (R-RUNE-SPIKE-FX-01): each hit is stamped as `runeId`'s own (`tagRuneHit`), and the hits + their flushed reactions
   *  carry one bare `waveN` tag, so the volley is ONE beat (one fel spike spray) and a swinging dealer parks reared back
   *  until it lands (`wavesAheadOf`). Not `withWave`: the queueing above is this function's own, so nothing about
   *  resolution changes. */
  function sourcedVolley(dealer: Minion, targets: Minion[], amount: number, runeId?: string): void {
    const outerQueue = demonReactQueue;
    demonReactQueue = [];
    const prevWave = waveN;
    waveN = ++waveSeq;
    try {
      // `runeId` absent = a minion's own volley (Pit Lord): the hits are plain sourced damage, with no rune stamp.
      for (const t of targets) { const at = events.length; applyDamage(t, amount, false, false, dealer); if (runeId) tagRuneHit(runeId, t, at); }
      flushDemonReactions(); // the volley's reactions land BEFORE its death checks, as a spray's
    } finally { demonReactQueue = outerQueue; waveN = prevWave; }
    for (const t of targets) if (isFelled(t)) killOrReborn(t, dealer);
  }
  /** HELLFIRE's volley: 1 damage to every living enemy, DEALT BY `demon` (the swinging or the dying Demon). */
  function hellfireVolley(demon: Minion): void {
    sourcedVolley(demon, living(OTHER[demon.side]), HELLFIRE_DAMAGE, 'rune_hellfire');
  }
  /** HELLFIRE: one volley per copy held, each its own beat, dealt by `demon` (the swinging or the dying Demon). */
  function runeHellfire(demon: Minion): void {
    const side = demon.side;
    for (let k = 0; k < flagCopiesOf(side, 'runeHellfire'); k++) {
      if (living(OTHER[side]).length === 0) break;
      nextStep(); fireTrigger('runeHellfire', side, demon.uid);
      hellfireVolley(demon);
    }
  }
  /** Every death path's rune-damage watchers (a Rise / Rebirth death is a real death, R-DEATH-RETURN-01):
   *  HELLFIRE's death half ("When a Demon dies") and WILDFIRE (owner rework 2026-11-13: "When one of your minions
   *  kills an enemy, deal that enemy's Attack as damage to a random enemy minion. (3 times per combat.)").
   *  Wildfire reads the MINION credited with the lethal hit (`lethalSource`): it fires only when that minion is on the
   *  rune's side (an attack, a retaliation, Cleave, an Echo / Rally / Bleed it deals, a Hellfire volley; the dealer
   *  may itself be dead). A sourceless kill (a rune volley without a dealer, a spell, Wildfire's own hit) or a destroy
   *  never counts, so it CANNOT CHAIN: its own hit is sourceless. Damage = the dead enemy's Attack as it died, to ONE
   *  random living enemy minion (seeded `rng`). A 0-Attack death, or no enemy left, spends no use. */
  function runeFireOnDeath(minion: Minion): void {
    const src = lethalSource.get(minion.uid);
    lethalSource.delete(minion.uid);
    if (modsFor(minion.side).runeHellfire && isTribeOf(minion, 'demon', cards)) runeHellfire(minion);
    const owner = OTHER[minion.side];
    if (src && src.side === owner && wildfireLeft[owner] > 0 && minion.attack > 0) {
      const pool = living(minion.side);
      if (pool.length === 0) return;
      wildfireLeft[owner] -= 1;
      // `from` = the enemy that just died (presentation only): its Attack is flung out of its body at the target.
      nextStep(); fireTrigger('runeWildfire', owner, minion.uid);
      const hit = rng.pick(pool);
      const at = events.length;
      dealDamage(hit, minion.attack, false, false);
      tagRuneHit('rune_wildfire', hit, at);
    }
  }
  /** The Avenge-paced side watchers (deaths[side] % N), called right after `emitAvenge` on every death path. The
   *  last-minion checks only on a true death (`trueDeath`): a Rise / Rebirth body is about to return. */
  function avengePacedDeathWatchers(minion: Minion, trueDeath: boolean): void {
    runeFireOnDeath(minion); // Set 2 Epic tribal runes (2026-11-12): Hellfire's death half, Wildfire
    // Griff (Cascades Beasts, 2026-11-29): a hand card that summons itself on this death. A body that is about to
    // RETURN resolves its return first (owner 2026-11-30, R-GRIFF-01): `killOrReborn`'s Rise and Rebirth branches call
    // `handSummonOnDeath` themselves, once the body is back (or has failed to fit).
    if (trueDeath) handSummonOnDeath(minion);
    const side = minion.side; // per-side quest/rune death effects — a served enemy runs its own
    // The Bone Throne: every N friendly deaths, trigger your leftmost living Echo (like Echoing Coop, but
    // paced by the death counter). Fires the leftmost minion that HAS a Deathrattle — its own doublers apply.
    const throneStep = modsFor(side).boneThroneStep ?? 0;
    if (throneStep > 0 && deaths[side] % throneStep === 0) {
      const lead = boards[side].find((m) => !m.dead && m.health > 0 && m.effects.some(isEchoEffect));
      if (lead) { nextStep(); fireTrigger('boneThroneStep', side); bumpDeathrattles(1, side); fireOwnDeathrattles(lead); }
    }
    // Assembly Line: every N friendly deaths (Avenge N), add a Money Bot to your hand. Either side (the
    // side's hand grants). Avenge-paced like The Bone Throne.
    const asmStep = modsFor(side).assemblyLineStep ?? 0;
    if (asmStep > 0 && deaths[side] % asmStep === 0) { nextStep(); fireTrigger('assemblyLine', side); ctx.grantToHand('moneybot', side, minion.uid); }
    // Pit Without End: the friendly death that empties your board summons N Imps (a last stand, once per fight).
    const pitImps = modsFor(side).pitWithoutEndImps ?? 0;
    if (trueDeath && pitImps > 0 && !pitDone[side] && countLiving(side) === 0) {
      pitDone[side] = true;
      const imp = cards['impscrap'];
      if (imp) { nextStep(); for (let i = 0; i < pitImps; i++) summonMinion(side, imp, undefined); }
    }
    // Rune of Blood and Coin: every N friendly deaths banks Gold for next turn. Either side (the enemy's lands on
    // `enemyCarry`).
    const bacStep = modsFor(side).runeBloodAndCoin ?? 0;
    if (bacStep > 0 && deaths[side] % 4 === 0) { // balance 9/23: Avenge(4) (owner 2026-08-11 had it at 5)
      fireTrigger('runeBloodAndCoin', side);
      ctx.grantBonusGold(bacStep, side, minion.uid); // the same bank as before, now logged (R-COMBAT-GOLD-EVENT-01)
    }
    // Rune of Finality: the Warded sibling of Pit Without End — same "your last minion died" trigger, but the
    // Imps arrive with Ward. Its own latch, so holding both runes pays both once rather than one eating the other.
    const finalImps = modsFor(side).runeFinality ?? 0;
    if (trueDeath && finalImps > 0 && !finalityDone[side] && countLiving(side) === 0) {
      finalityDone[side] = true;
      fireTrigger('runeFinality', side);
      const imp = cards['impscrap'];
      if (imp) { nextStep(); for (let i = 0; i < finalImps; i++) summonMinion(side, imp, undefined, ['DS']); }
    }
  }

  // The Reclaimer's pending resummons. A marked minion is destroyed at Start of Combat (its
  // Deathrattle fires + overflows the board); the exact body waits here and "reclaims" its slot the
  // next time the board has room — i.e. after a friend dies — never mid-summon-cascade. So its own
  // tokens win the immediate scramble and the original returns later. `anchor` is the dead body it
  // was killed from, so the copy comes back in (or next to) its original slot.
  /** Every body that really died this fight, in order (Fable's Avenger). */
  const fallen: Record<Side, { uid: string; cardId: string; golden?: boolean; attack: number; maxHealth: number }[]> = sideReset(() => ({ player: [], enemy: [] }));
  const deadBeasts: Record<Side, { uid: string; cardId: string; golden?: boolean; attack?: number; maxHealth?: number }[]> = sideReset(() => ({ player: [], enemy: [] }));
  // Rune of the Old Pack: the FIRST Beast resummoned each combat returns at full stats (per side, once).
  const oldPackUsed: Record<Side, number> = sideReset(() => ({ player: 0, enemy: 0 })); // full-stat returns paid (one per Old Pack copy)
  const resummonedUids = new Set<string>(); // a corpse comes back at most once, however many Colossi Echo
  const emberlineBank: Record<Side, { attack: number; health: number } | undefined> = sideReset(() => ({ player: undefined, enemy: undefined }));
  const emberlinePaid: Record<Side, boolean> = sideReset(() => ({ player: false, enemy: false }));
  const spareChairUsed: Record<Side, number> = sideReset(() => ({ player: 0, enemy: 0 })); // qualifying summons paid (one per Spare Chair copy)
  const backbeatUsed: Record<Side, boolean> = sideReset(() => ({ player: false, enemy: false }));
  const scriptureSpent: Record<Side, boolean> = sideReset(() => ({ player: false, enemy: false }));
  /** RUNE OF SHARED SCRIPTURE: once per side per fight, on the first Shop-spell cast (`spellResolved`). The
   *  left-most minion WITH a Shout Shouts and the left-most minion WITH a Rally Rallies (they may be two bodies;
   *  the Rune of Rallying / War Chorus "left-most" convention). Latched BEFORE firing, so a Shout that itself casts
   *  a spell cannot re-enter. One fire of each per copy held (boolean-flag family, owner 2026-08-27). */
  function sharedScripture(side: Side): void {
    if (!modsFor(side).runeSharedScripture || scriptureSpent[side]) return;
    const shout = living(side).find((m) => m.effects.some((e) => e.on === 'onPlay'));
    const rally = living(side).find((m) => canRally(m));
    if (!shout && !rally) return;
    scriptureSpent[side] = true;
    nextStep(); fireTrigger('runeSharedScripture', side);
    for (let k = 0; k < flagCopiesOf(side, 'runeSharedScripture'); k++) {
      if (shout && !shout.dead && shout.health > 0) {
        // q-interact-combat-shout-multipliers (owner APPROVE 2026-08-27): the forced Shout folds the Battlecry
        // multipliers (Drakko). R-SHOUT-TRIGGER-01: a forced Shout is a Shout, fired through the shared `fireShout`
        // (a counted `shout` beat, the side's Shout extras, `battlecryTriggered` per fire), never a hand-rolled loop.
        const reps = drakkoRepeats(ctx, side);
        for (let r = 0; r < reps; r++) fireShout(ctx, shout, shout, r);
      }
      // R-RALLY-FORCED-01: `fireFreeRally` folds Uron / Elderhorn and the additive Rally doublers itself.
      if (rally && !rally.dead && rally.health > 0) fireFreeRally(rally, side);
    }
  }
  // SHOP→COMBAT CARRY-OVER (owner ruling 2026-08-26): an UNSPENT War Drum charge applies to the FIRST Shout
  // triggered in combat, and unspent Warm Embers double-charges apply to the next N. Per side, so a served
  // rival whose snapshot carried its own unspent charges gets them too. Spend trackers live here (per-combat),
  // never on shared defs; consumed via ctx.shoutCarryExtras in replayCombatBattlecry.
  const warDrumCarrySpent: Record<Side, boolean> = sideReset(() => ({ player: false, enemy: false }));
  // Warm Embers / Opening Act: "your first Shout each round triggers twice" is a per-PHASE charge (R-SHOUT-01, owner
  // 2026-08-27: "the first shout triggered EACH shop or combat phase"), so each fight opens with its own, spent by
  // the first Shout triggered in it (R-SHOUT-TRIGGER-01).
  const warmFirstSpent: Record<Side, boolean> = sideReset(() => ({ player: false, enemy: false }));
  const shoutDoubleCarryLeft: Record<Side, number> = sideReset(() => ({
    player: modsFor('player').shoutDoubleCharges ?? 0,
    enemy: modsFor('enemy').shoutDoubleCharges ?? 0,
  }));
  // Rune of the Undertow's Ward budget — PER FIGHT and per side (a fresh allowance every combat, both sides), spent
  // only by bodies that land (R-UNDERTOW-LANDED-01). `undertowWarded` remembers which bodies took one, so a deferred
  // summon that overflows at land time can refund it.
  const undertowUsed: Record<Side, number> = sideReset(() => ({ player: 0, enemy: 0 }));
  const undertowWarded = new WeakSet<Minion>();
  /** Bodies whose Undertow Ward has not been shown yet: their arrival names the rune, once (R-RUNE-KEYWORD-GIVEN-01). */
  const undertowFresh = new WeakSet<Minion>();
  const arrivedWarded = (m: Minion): { wardFrom?: string } => (undertowFresh.delete(m) && m.divineShield ? { wardFrom: 'runeUndertow' } : {});
  const raisedBodies = new Set<string>(); // uids of bodies that ARE a resurrection — their deaths don't re-bank
  /**
   * THE "WHEN YOU HAVE SPACE" QUEUE (R-SPACE-PENDING-01, owner bug 2026-10-21: *"a 'when you have space' mechanic
   * should fire whenever the player truly has a slot for the minion to summon"*). ONE queue for both sides holds every
   * summon that is WAITING for room: Rune of the Warden, Rune of the Mirror March, Rune of the Waking Reserve, the
   * Reclaimer's resummons (Soren and its Ancients) and Brackus x War's Tier 7 copies. Each entry lands the moment its
   * side has a free slot:
   *   - at Start of Combat, straight away, when the board already has room (`queueSpaceSummon` flushes on enqueue);
   *   - otherwise at the first settle after a friendly minion dies or leaves (`settleBetweenAttacks` runs
   *     `flushSpaceQueue` after every attack's death cascade, and once before round 1).
   * ORDER: first queued, first landed (FIFO, by enqueue time, across both sides). A side with no room is skipped and
   * its entries keep their place, so within a side the order is strictly FIFO. Start of Combat enqueues in its normal
   * order: the Reclaimer's bodies, then Brackus x War, then the rune pass (Warden, Mirror March, Waking Reserve), the
   * first side before the second. Each landing is its own beat (`nextStep`) and emits its own trigger + `summon`.
   * LIFETIME: combat-only. Whatever is still waiting when the fight ends is dropped (no text says it carries over).
   * `occupied` (living bodies) is the room test, so a slot held through a Rise is not room.
   */
  const spaceQueue: { side: Side; land: () => void }[] = [];
  function flushSpaceQueue(): void {
    for (let i = 0; i < spaceQueue.length; ) {
      const p = spaceQueue[i]!;
      if (occupied(p.side) >= 7) { i++; continue; }
      spaceQueue.splice(i, 1);
      p.land();
    }
  }
  /** Queue a "when you have space" summon and land it now if its side already has room (FIFO behind older waiters). */
  function queueSpaceSummon(side: Side, land: () => void): void {
    spaceQueue.push({ side, land });
    flushSpaceQueue();
  }
  // ANCIENT OF WAR x Brackus: a Start-of-Combat Tier 7 copy waiting for room. Summoned from the source's body as it
  // stands when the slot opens, or from its Start-of-Combat body (`kws` / `stats`) if it has died since.
  function landSummitCopy(side: Side, src: Minion, kws: Keyword[], stats: { attack: number; health: number; maxHealth: number; divineShield?: boolean; rebornAvailable?: boolean }): void {
    nextStep(); // the copy landing is its own moment
    if (!src.dead && src.health > 0) xeroxCopy(side, src);
    else {
      const def = cards[src.cardId];
      if (def) summonMinion(side, def, src.uid, kws, src.golden, false, stats);
    }
  }
  /**
   * EXACT COPY of a combat body, as it stands right now: the shared capture behind The Reclaimer's resummon and Rune
   * of the Crucible's return (owner 2026-12-03: "It should summon exact copies of the minions destroyed"). `board`
   * carries every per-instance field `instantiate` can seed (stats, keywords, gilding, the recruit buff ledger with its
   * Ruby entry, tallies, quest counter, Chef / Ritualist / Ashen Heir banks, the welded Rally parts); `live` carries
   * the parts that only exist on the combat body (its effects list with any copied / granted Echoes, its folded
   * tribes, its mid-combat Ruby tally). Land it with `landResummon(anchor, body.board, side, reclaim, body.live)`.
   * `rallyMechAtk` stores only the WELDED part (instantiate re-adds the card's own base).
   */
  function exactCopyBody(minion: Minion): { board: BoardMinion; live: ExactCopyLive } {
    const def = cards[minion.cardId];
    const weldedRally = (minion.rallyMechAtk ?? 0) - (def?.rallyMechAtk ?? 0) * (minion.golden ? 2 : 1);
    const board: BoardMinion = {
      cardId: minion.cardId,
      attack: minion.attack,
      health: minion.health,
      keywords: [...minion.keywords],
      golden: minion.golden,
      align: minion.align,
      critChance: minion.critChance,
      summonBonus: minion.summonBonus,
      chefGrantedLast: minion.chefGrantedLast,
      eotBonus: minion.eotBonus,
      chosenOption: minion.chosenOption,
      taughtSpellId: minion.taughtSpellId,
      sellBonus: minion.sellBonus,
      whisperTick: minion.whisperTick,
      eotTick: minion.eotTick,
      overflowBonus: minion.overflowBonus,
      hpGrantBonus: minion.hpGrantBonus,
      ascendProgress: minion.ascendProgress,
      ...(minion.minionQuestProgress !== undefined ? { minionQuestProgress: minion.minionQuestProgress } : {}),
      ...(minion.minionQuestDone ? { minionQuestDone: true } : {}),
      ...(minion.minionQuestTribe ? { minionQuestTribe: minion.minionQuestTribe } : {}),
      ...(minion.minionQuestRolled ? { minionQuestRolled: minion.minionQuestRolled } : {}),
      ...(minion.core ? { core: minion.core } : {}),
      spiritTally: minion.spiritTally,
      damageDealt: minion.damageDealt,
      soldProgress: minion.soldProgress,
      boardFirstSpellId: minion.boardFirstSpellId,
      spellProgress: minion.spellProgress,
      sourceUid: minion.sourceUid,
      rallyMechAtk: weldedRally > 0 ? weldedRally : undefined,
      rallySpellWeld: minion.rallySpellWeld, // welded-only already (no card component); carry the copy exactly
      bloodlust: minion.bloodlust,
      bloodbinderMode: minion.bloodbinderMode,
      universalTribe: minion.universalTribe,
      bloodlustRally: minion.bloodlustRally,
      impBank: minion.impBank ? { ...minion.impBank } : undefined,
      partingCry: minion.partingCry,
      closedCasket: minion.closedCasket,
      buffs: minion.buffs,
    };
    const live: ExactCopyLive = {
      effects: minion.effects.map((e) => (e.params ? { ...e, params: { ...e.params } } : { ...e })),
      tribe: minion.tribe,
      tribe2: minion.tribe2,
      rubyGain: minion.rubyGain ? { ...minion.rubyGain } : undefined,
    };
    return { board, live };
  }
  /** The Reclaimer: one queued body re-enters (called by the space queue once its side has room). Also lands Rune of
   *  the Crucible's exact copies. `live` = the combat-only half of an `exactCopyBody` capture. Returns the new body. */
  function landResummon(anchor: Minion, board: BoardMinion, side: Side, reclaim?: { gain?: number; bonds?: boolean; label: string }, live?: ExactCopyLive): Minion {
    nextStep(); // each reclaimed body re-entering is its own moment
    const copy = instantiate(board, side, cards, mkUid);
    if (live) {
      copy.effects = live.effects.map((e) => (e.params ? { ...e, params: { ...e.params } } : { ...e }));
      copy.tribe = live.tribe;
      copy.tribe2 = live.tribe2;
      if (live.rubyGain) copy.rubyGain = { ...live.rubyGain };
    }
    applyCombatGains(copy); // re-apply per-card stacks banked this fight (either side)
    // A RECLAIMED body IS a combat summon (owner 2026-10-16: "rune of the food chain should work with soren's hero
    // power resummon, and anything that summons a minion in combat basically"; R-SUMMON-RECLAIM-01). This path
    // inserts the copy directly rather than through `summonMinion` / `placeSummon`, so it used to skip the whole
    // "summoned in combat" grant helper (Food Chain, Hatchery, Packcraft, Spare Chair, Undertow, the Ancient of
    // War summon-attack) plus Solid Ground and Containment. Run here, in the placed summon's order (grants before
    // the slot, Solid Ground + Containment after), all before the `summon` snapshot so the replay shows the real
    // body from its first frame, and the rune pulses share this beat. Room was just checked above, so the cap is
    // judged here (`capJudgedElsewhere`): the copy always lands. Run before the splice, so Food Chain's left-most
    // Demon is never the copy itself.
    const reclaimGrant = applyCombatSummonGrants(copy, side, true);
    if (reclaimGrant.ward) {
      copy.divineShield = true;
      if (!copy.keywords.includes('DS')) copy.keywords.push('DS');
    }
    const at = boards[side].indexOf(anchor);
    boards[side].splice(at >= 0 ? at + 1 : boards[side].length, 0, copy);
    // A RECLAIMED body is a body placed mid-combat, so its Avenge counts from its return (rule R-AVWIN-01 "Late
    // entry starts at zero"; docs/GAME-RULES.md: progress restarts "as any body placed mid-combat"). This path
    // inserts the copy directly rather than through `placeSummon`, so it missed the stamp that every other
    // summon, Rise and Rebirth gets: a Reclaimed Kennelmaster counted its OWN Start-of-Combat destruction and
    // paid its Avenge (4) at the side's 4th death instead of the 4th after its return. `killOrReborn` tallied
    // that destruction before we got here, so stamping now leaves the copy reading 0 on arrival, exactly what
    // the combat card prints (computeFrame stamps the same floor on every `summon` event).
    copy.avengeBaseline = deaths[side];
    applySolidGround(copy, side);
    applyContainment(copy, side);
    registerEffects(copy);
    emit({ type: 'summon', minion: snapshot(copy), side, index: boards[side].indexOf(copy), source: anchor.uid });
    // The single summon-entry suite (R-SUMMON-RECLAIM-01), as every placed summon and every Rise runs it: tribe
    // auras FIRST, then the onSummon watchers left→right (both were called by hand here before), plus everything
    // else that counts a combat summon (quest tallies, Remains / Reinvestment, Returning Pack, Emberline, Unity,
    // Summoning Bulwark's Taunts, Robin's Spoils gain).
    summonEntryEffects(copy, side);
    // ANCIENTS × Soren, on the return. Both are ordinary COMBAT buffs through `ctx.buff` (owner 2026-10-02: "fight
    // only, but engraving etc would carry it back"; Bonds "That fight only"), so Engraved and every other keeper apply.
    if (reclaim && !copy.dead && copy.health > 0) {
      // WAR: the returned copy gains +X/+X (X = the run's live, improving amount).
      if ((reclaim.gain ?? 0) > 0) { nextStep(); ancientProc(side); ctx.buff(copy, reclaim.gain!, reclaim.gain!, reclaim.label); } // SOREN × WAR fires (R-FX-ANCIENT-PROC-01)
      // BONDS: the minions next to it gain Attack equal to its Attack (read after War, so it is the body that landed).
      if (reclaim.bonds && copy.attack > 0) {
        const near = livingNeighbours(ctx, copy);
        if (near.length > 0) { nextStep(); ancientProc(side); for (const n of near) ctx.buff(n, copy.attack, 0, reclaim.label); } // SOREN × BONDS fires (R-FX-ANCIENT-PROC-01)
      }
    }
    // Spare Chair / Ancient of War on a reclaimed body: it strikes the instant it lands, riding the same single
    // interrupting queue item a Rise return uses.
    if (reclaimGrant.attackNow && !copy.dead && copy.health > 0) {
      pendingAttackOnSummon.push({ minion: copy, interrupts: true, seq: immediateSummonSeq++ });
    }
    return copy;
  }

  /**
   * Apply one damage instance WITHOUT resolving a resulting death — phase 1 of an attack's simultaneous
   * exchange (see performAttack). The HP change, dmg/shield/poison events, and on-damaged notifications all
   * land here; a victim left at ≤0 Health stays on the board (excluded from living()) until the caller
   * resolves it with killOrReborn.
   */
  /** A friendly-relative Demon's hit LANDED: fire the `friendlyDemonDealtDamage` reactions and Rune of Ruins. Called at
   *  the hit, or from `flushDemonReactions` once a wave pass's damage is all dealt (R-DEMON-DMG-DEATH-01). */
  function emitDemonDealtDamage(poisoner: Minion, victim: Minion): void {
    // `target` = the body the hit landed on (no reactor reads it since the 2026-11-30 Backdraft rework).
    bus.emit('friendlyDemonDealtDamage', { minion: poisoner, side: poisoner.side, target: victim });
    // RUNE OF RUINS: the same landed hit pumps that side's whole board. Run-wide (no minion source), so it
    // rides the emit rather than a card effect. NOT permanent by itself — the gains carry back only for a
    // body that is Engraved, which is the standing rule for every combat stat gain.
    if (modsFor(poisoner.side).runeRuins) {
      fireTrigger('runeRuins', poisoner.side);
      // The buff lands once per copy held (boolean-flag family, owner 2026-08-27).
      const rr = RUNE_RUINS_BUFF * flagCopiesOf(poisoner.side, 'runeRuins');
      for (const m of living(poisoner.side)) ctx.buff(m, rr, rr, 'Ruins');
    }
  }

  /** Set 4 `woundHits`: the `onDamaged` emits held during a self-damage hit beat (null = emit at once). */
  let heldDamaged: { minion: Minion; side: Side; amount: number }[] | null = null;
  function applyDamage(
    target: Minion,
    amount: number,
    poison: boolean,
    bypassShield: boolean,
    poisoner?: Minion,
    overkill = false,
  ): void {
    // `overkill`: keep dealing to a body already at ≤0 that has NOT yet been resolved to `dead`. A multi-volley
    // Echo (Fel Spikes, gilded / Sylus / Echohorn) hits the SAME captured targets each pass and defers death to
    // the end, so a low-HP victim reads EVERY volley's damage — and procs the per-volley reactors + pops a Ward
    // on the first, takes damage on the next — instead of vanishing after the first hit.
    if (target.dead || (!overkill && target.health <= 0)) return;
    // Immune: takes no damage at all (A.4) — even from Venomous or destroy effects.
    if (target.keywords.includes('IMM')) return;
    // A 0-damage hit is a non-event: it can't pop a Divine Shield, proc Venomous, or wake on-damaged
    // watchers — and it would bloat the replay with `dmg 0` beats. Load-bearing since 0-Attack
    // retaliators exist (Manasaber's 0/2 cubs): trading into one must not spend the attacker's shield.
    if (amount <= 0) return;
    // A thrown hit (a wave) a Ward absorbs names its dealer, so its spike leaves the right body. Presentation only.
    const wardHitBy = poisoner && waveN !== undefined ? { source: poisoner.uid } : {};
    // RESILIENT WARD (owner 2026-09-26: "takes 2 hits to break"): the FIRST hit on a Resilient Ward is absorbed
    // exactly like a Ward's (it blocks Execute/Venomous too, and the venom is not spent) but only strips the
    // Resilient layer — the minion keeps a plain Ward, so the SECOND hit breaks it below as usual. Not a break:
    // `onLoseDivineShield` stays quiet and nothing counts it as a lost Ward. A shield-bypassing destroy skips both
    // layers, as it skips a Ward.
    if (!bypassShield && target.divineShield && target.keywords.includes('RW')) {
      target.keywords = target.keywords.filter((k) => k !== 'RW');
      resilientBroken.add(target.uid); // Rebirth restores it (see `killOrReborn`)
      emit({ type: 'wardDowngrade', target: target.uid, ...wardHitBy });
      return;
    }
    // Divine Shield absorbs the first instance — and still blocks Venomous (A.3).
    if (!bypassShield && target.divineShield) {
      if (modsFor(target.side).ancientTrackWardBreaks) wardBreakLog[target.side].push(target.cardId);
      target.divineShield = false;
      target.keywords = target.keywords.filter((k) => k !== 'DS');
      wardBroken.add(target.uid); // Rebirth restores it (see `killOrReborn`)
      emit({ type: 'shield', target: target.uid, ...wardHitBy });
      // ANCIENT OF FORTUNE × Warden: the break banks Gold for next turn (paid at settle); the Ancient's proc plays NOW.
      if (modsFor(target.side).ancientProcOn?.wardBreak) ancientProc(target.side);
      // R-COMBAT-GOLD-EVENT-01: that Gold, logged now (report only; settle pays off `wardBreaks`).
      const wardGold = modsFor(target.side).ancientTrackWardBreaks ? (modsFor(target.side).ancientWardBreakGold ?? 0) : 0;
      if (wardGold > 0) emit({ type: 'bonusGold', side: target.side, amount: wardGold, source: target.uid });
      // ANCIENT OF GENESIS × Warden (real-time): the break joins the window; the Nth pays a copy NOW, after the break.
      const wardCopy = modsFor(target.side).ancientWardCopy;
      if (wardCopy) {
        const win = wardWindow[target.side];
        win.push(target.cardId);
        if (win.length >= wardCopy.every) {
          const pickId = win[Math.floor(grantRngFor(target.side).next() * win.length)]!;
          wardWindow[target.side] = [];
          const def = cards[pickId];
          ancientProc(target.side); // the Nth break: Warden × Genesis fires (R-FX-ANCIENT-PROC-01)
          if (def && !def.spell) ctx.grantToHand(pickId, target.side, target.uid);
        }
      }
      bus.emit('onLoseDivineShield', { minion: target, side: target.side });
      return;
    }
    target.health -= amount;
    // Stamp the dealer's uid when we have one (attacker, poisoner, an AoE caster like Fel Spikes) so a damage
    // MOMENT can be attributed to its actor for source→target FX. Conditional so genuinely sourceless damage
    // stays byte-identical (no `source: undefined` key on the event).
    emit({ type: 'dmg', target: target.uid, amount, remainingHp: Math.max(0, target.health), ...(poisoner ? { source: poisoner.uid } : {}) });
    // The hit landed (Immune + Divine Shield already returned above) — notify on-damaged watchers (Gryphon).
    // `amount` rides the payload for reactors that echo the hit (Yeti); the older watchers ignore it.
    // Set 4 (R-WOUND-01): inside a `woundHits` beat the reaction is HELD and released after the hits (its own wave).
    if (amount > 0) {
      const hit = { minion: target, side: target.side, amount };
      if (heldDamaged) heldDamaged.push(hit); else bus.emit('onDamaged', hit);
    }
    // Pummel (Han Gover, Goldvein): the dealer's running damage tally (see `noteDamageDealt`).
    if (amount > 0 && poisoner) noteDamageDealt(poisoner, amount, target);
    // Set 2: a FRIENDLY-relative Demon just dealt damage that LANDED (Immune / Divine Shield / 0-dmg all
    // returned above, so a Ward-absorbed hit never gets here). Watchers filter by side; the emit filters to Demons.
    if (amount > 0 && poisoner && isTribeOf(poisoner, 'demon', cards)) {
      // Inside a wave pass the reactions wait for the whole pass's damage (R-DEMON-DMG-DEATH-01).
      if (demonReactQueue) demonReactQueue.push({ dealer: poisoner, victim: target });
      else emitDemonDealtDamage(poisoner, target);
    }
    // Venomous: reaching here means the hit actually landed (Immune + Divine Shield already returned
    // above), so any damage from a Venomous source destroys the target — even if the raw hit was
    // already lethal. So attacking a Venomous minion is fatal *unless you were shielded from the
    // damage*, and the venom procs/drops off whichever side it lands on (main hit or retaliation).
    // EXECUTE from ANY path (R-EXECUTE-04, owner 2026-10-15): the attack exchange passes `poison` (captured at the
    // swing, so a Cleave clash fells all three), and any other landed hit an Execute dealer puts on an ENEMY minion (a
    // Bleed, a sourced effect or Echo spray) executes too. Friendly fire from an Execute body (a Set 4 self-wound, a
    // Fel Spikes spray on its own non-Demons) is NOT executed: an open owner question, kept as before until ruled.
    // The mark makes the kill stick past later Health gains.
    if (poison || (!!poisoner && poisoner.side !== target.side && poisoner.keywords.includes('V'))) {
      if (target.health > 0) target.health = 0;
      executed.add(target.uid);
      emit({ type: 'poison', target: target.uid });
      // Venomous proc: the poisoner spends its venom (drops off for the rest of combat).
      if (poisoner && poisoner.keywords.includes('V')) {
        poisoner.keywords = poisoner.keywords.filter((k) => k !== 'V');
        emit({ type: 'venomLost', target: poisoner.uid });
      }
    }
    // Wildfire: remember which minion (if any) felled this body (read at its death, `runeFireOnDeath`).
    if (target.health <= 0 || executed.has(target.uid)) lethalSource.set(target.uid, poisoner ?? null);
  }

  /** One-shot damage (effects, bolts, Deathrattle damage): apply + resolve any death immediately. Attack
   *  exchanges use the two-phase form instead (applyDamage × N, then killOrReborn per victim). */
  function dealDamage(
    target: Minion,
    amount: number,
    poison: boolean,
    bypassShield: boolean,
    poisoner?: Minion,
  ): void {
    applyDamage(target, amount, poison, bypassShield, poisoner);
    if (isFelled(target)) killOrReborn(target, poisoner);
  }

  // Targeting: random among living enemies, Taunts first if any (A.3 step 4).
  // Stealth minions can't be targeted (A.4); if every defender is Stealthed there's
  // no legal target and the swing is skipped.
  function chooseTarget(defenderSide: Side): Minion | undefined {
    const live = living(defenderSide).filter((m) => !m.keywords.includes('ST'));
    if (live.length === 0) return undefined;
    const taunts = live.filter((m) => m.keywords.includes('T'));
    return rng.pick(taunts.length > 0 ? taunts : live);
  }

  // Bleed proc (Bloodbinder): deal the bleeder's current Attack to its still-living MARKED enemies — the fixed set
  // chosen at Start of Combat (1, or 2 for golden), never re-rolled. Ends the moment the bleeder dies (guarded here),
  // skips while it's 0-Attack or once every mark is dead. Its own beat, so the replay shows a discrete hit.
  function procBleed(b: { minion: Minion; marked: Minion[] }): void {
    if (b.minion.dead || b.minion.health <= 0 || b.minion.attack <= 0) return;
    const targets = b.marked.filter((m) => !m.dead && m.health > 0);
    if (targets.length === 0) return;
    nextStep();
    emit({ type: 'sc', source: b.minion.uid, text: `${b.minion.name} bleeds`, cast: true });
    for (const t of targets) dealDamage(t, b.minion.attack, false, false, b.minion);
  }

  // ── AFTER THE SWING (Bloodmoon + Pit Lord, Cascades, 2026-11-29) ────────────────────────────────
  // "After a friendly Beast attacks" / "After this attacks" resolves once the swing that raised it has landed (damage,
  // deaths, Slaughters and their cascades done), as its own step. The swing settles its frame at its own end (see the
  // Pit Lord block in `performAttack`); `resolveAttack` settles whatever a swing that ended early left behind.
  // Each attack owns a frame, so a nested attack (an "attacks immediately" summon,
  // Porkbelly's vanguard) settles its own reactions and never the outer swing's. A Flurry's two swings each settle
  // theirs: the first swing's reactions land before the second swing begins.
  function flushAfterSwing(): void {
    const frame = afterSwingFrames[afterSwingFrames.length - 1];
    if (!frame || frame.length === 0) return;
    const run = frame.splice(0);
    nextStep();
    for (const fn of run) fn();
  }
  /** Every attack enters here: it opens the attack's after-the-swing frame around `performAttack` (the swings). */
  function resolveAttack(attacker: Minion, defenderSide: Side, depth: number, forcedTarget?: Minion, followUp = false): void {
    afterSwingFrames.push([]);
    try {
      performAttack(attacker, defenderSide, depth, forcedTarget, followUp);
      flushAfterSwing();
    } finally { afterSwingFrames.pop(); }
  }
  /** `followUp`: DECOY's follow-up attack at the attacker's first target (R-DECOY-01): one swing, never redirected. */
  function performAttack(attacker: Minion, defenderSide: Side, depth: number, forcedTarget?: Minion, followUp = false): void {
    if (attacker.dead || attacker.health <= 0) return;
    // STOLEN INITIATIVE (spell): after the OPPONENT'S FIRST attack, the caster's right-most body strikes out of
    // turn order. Queued through the existing `attackNow` lane (the same one Solaris Fang / attack-on-summon
    // use), so it drains at the normal flush point rather than re-entering the attack loop here — turn order
    // itself is untouched, which is the hard line on this file.
    const victimMods = modsFor(defenderSide);
    if (victimMods.stolenInitiative) {
      victimMods.stolenInitiative = false; // one-shot, spent on the opponent's opening swing
      const mine = boards[defenderSide].filter((m) => !m.dead && m.health > 0);
      const rightmost = mine[mine.length - 1];
      if (rightmost) {
        emit({ type: 'sc', source: rightmost.uid, text: `${rightmost.name} steals the initiative` });
        ctx.attackNow?.(rightmost);
      }
    }
    nextStep(); // a new exchange begins (re-attacks and Whelp strikes each get their own step too)
    // Stealth is lost the moment a minion attacks (A.4) — it becomes targetable.
    if (attacker.keywords.includes('ST')) {
      attacker.keywords = attacker.keywords.filter((k) => k !== 'ST');
      emit({ type: 'reveal', target: attacker.uid });
    }
    const swings = !followUp && attacker.keywords.includes('W') ? 2 : 1; // Windfury (A.3 step 5); a Decoy follow-up is one attack
    // A Flurry minion that DIES on its first swing and RISES does not get the second swing (owner ruling
    // 2026-07-21). Rise sets `dead = false` and restores Health mid-exchange, so the plain liveness guard
    // below saw a healthy attacker and let swing 2 through — the minion appeared to attack twice after dying.
    // The risen body is a fresh body: its turn is over, the next minion attacks, and it swings again on a
    // later turn like anything else. (Granted Flurry is already shed by the Rise itself, which rebuilds
    // `keywords` from the card def; an INNATE Flurry survives but still doesn't re-swing this exchange.)
    const risesAtStart = risesOf(attacker);
    for (let s = 0; s < swings; s++) {
      // "ATTACKS IMMEDIATELY" INTERRUPTS A FLURRY (owner ruling 2026-09-26, reversing the same-day "doesn't
      // interrupt a flurry"): *"a minion summoned that attacks immediately SHOULD interrupt a flurry"*. A summon
      // queued by swing 1's cascade (a Whelp-maker it killed) lands and strikes HERE, between the two swings, as
      // its own clean beat: never inside swing 2's lunge. Swing 2 then goes (if the Flurry minion still lives).
      if (s > 0) flushAfterSwing(); // the first swing's "after it attacks" reactions land before the second swing
      if (s > 0 && pendingAttackOnSummon.some((q) => q.summon || q.interrupts)) flushImmediateAttacks(true);
      // AN EVOLVE EARNED BY THE FIRST SWING HAPPENS NOW (owner 2026-12-31, R-EVOLVE-FLURRY-01: "evolve should happen
      // mid-flurry attack and effects should take hold then as well, not after a flurry's double attack"). Every queued
      // transform lands here, whoever earned it, so the second swing is made with (and into) the new forms. Only between
      // the swings of the outermost attack: a nested Flurry (an "attacks immediately" body inside another's wind-up)
      // must not transform a minion whose own swing is still under way; it is flushed as soon as that swing settles.
      if (s > 0 && afterSwingFrames.length === 1) flushAscensions();
      if (attacker.dead || attacker.health <= 0) break;
      if (risesOf(attacker) !== risesAtStart) break; // it died and rose during this exchange
      let target = chooseTarget(defenderSide);
      // PORKBELLY'S VANGUARD: the golem below is handed its summoner's victim, so it swings at that body
      // rather than rolling its own. Only honoured while the body is still a live, legal target.
      if (forcedTarget && !forcedTarget.dead && forcedTarget.health > 0) target = forcedTarget;
      // TUTORIAL scripted death: on the enemy's FIRST swing, steer it onto the flagged card (if still alive),
      // regardless of where the player placed it. One-shot; normal random targeting resumes after.
      if (forcedEnemyTargetPending && attacker.side === 'enemy') {
        forcedEnemyTargetPending = false;
        const forced = living(defenderSide).find((m) => m.cardId === forceEnemyFirstTargetCard && !m.keywords.includes('ST'));
        if (forced) target = forced;
      }
      if (!target) break;
      // DECOY (R-DECOY-01): the first Decoy summoned on the defending side steps in front of THIS swing, whatever it
      // was aimed at (a Taunt included: the Decoy's own rule is the explicit one). One swing per Decoy, then it is spent.
      // An aimed swing (a vanguard golem, a forced strike) and a Decoy's own follow-up are never redirected. A swing that
      // was already aimed at the Decoy simply spends it. `decoyFrom` remembers the first target for the follow-up.
      let decoyFrom: Minion | undefined;
      if (!forcedTarget && !followUp) {
        const decoy = takeDecoy(defenderSide);
        if (decoy && decoy !== target) { decoyFrom = target; target = decoy; }
      }
      // WHEN THIS IS ATTACKED (Isaac, Season 1, 2026-12-21: "When this is attacked, summon an Imp with Decoy"): a swing
      // aimed at a body carrying the marker runs it now, before the swing lands, and then looks for a Decoy again, so the
      // Imp it summoned takes THIS swing (and, if it dies, the attacker follows up onto the body it was aimed at). A
      // swing an older Decoy already took never reached the body; a follow-up is the same attack, so neither fires it.
      if (!followUp && !decoyFrom && !target.dead && target.health > 0 && target.effects.some((e) => e.do === 'whenAttackedSummonDecoy')) {
        nextStep();
        const victim = target;
        for (const e of victim.effects.filter((x) => x.do === 'whenAttackedSummonDecoy')) {
          withEffect(victim, e, () => FACTORIES.whenAttackedSummonDecoy?.(ctx, victim, e.params ?? {}, { minion: victim, side: victim.side, attacker }));
        }
        if (!forcedTarget) {
          const decoy = takeDecoy(defenderSide);
          if (decoy && decoy !== target) { decoyFrom = target; target = decoy; }
        }
      }
      /** Set by the vanguard block below when its swing killed the target — including a death a Rise undid. */
      let vanguardKilled = false;
      // ── PORKBELLY: the vanguard swing (owner spec 2026-08-31) ────────────────────────────────────────────
      //
      // "When Porkbelly attacks, if there is space, he summons a Gemheart Golem that gains his Ruby bonuses
      // (double if gilded), and the golem attacks Porkbelly's target FIRST. If the target dies, Porkbelly
      // settles and does not attack or take any damage. If it does not die, Porkbelly completes his attack."
      //
      // Placed HERE — after the target is chosen, before the `attack` event is emitted — for the reason that
      // makes the whole card work: a settled Porkbelly must leave no trace of a swing. Emitting first and
      // cancelling later would show an attack that never happened, and would have already run the on-attack
      // bus (Rally, the rune block above). Nothing has fired yet at this point.
      //
      // The golem takes a REAL attack through this same function (`forcedTarget`), so it retaliates, dies,
      // procs Echoes and counts for everything a swing counts for. It is summoned beside Porkbelly, which
      // puts it to his right and makes it the next body in the turn order — the owner's stated placement.
      if (cards[attacker.cardId]?.vanguardGolem && !attacker.dead && attacker.health > 0 && depth < 6) {
        const golemDef = cards['gemheart-shard'];
        if (golemDef && countLiving(attacker.side) < 7) {
          // The Gemheart read: the carried shop 'Ruby' buff plus this fight's gains, doubled when gilded —
          // the same tally `rubyTallyOf` returns, so a Porkbelly with no Rubies still fields a plain 1/1.
          const carried = attacker.buffs?.find((b) => b.source === 'Ruby');
          const g = attacker.golden ? 2 : 1;
          const atk = (1 + (carried?.attack ?? 0) + (attacker.rubyGain?.attack ?? 0)) * g;
          const hp = (1 + (carried?.health ?? 0) + (attacker.rubyGain?.health ?? 0)) * g;
          nextStep();
          const golem = summonMinion(attacker.side, golemDef, attacker.uid, undefined, false, false,
            { attack: atk, health: hp, maxHealth: hp });
          // A RISE HIDES A DEATH. `rebornAvailable` is spent by the Rise that brings a body back, so a target
          // that had it before the vanguard swung and does not after DIED in that exchange — even though it
          // is standing there alive again. Without this the settle reads `target.dead === false` and Porkbelly
          // swings at a body his vanguard already killed (owner ruling 2026-09-01: he should NOT).
          const risesBefore = risesOf(target);
          if (golem && !golem.dead && golem.health > 0) resolveAttack(golem, defenderSide, depth + 1, target);
          if (risesOf(target) !== risesBefore) vanguardKilled = true;
        }
      }
      // The vanguard felled it (or something in that exchange did): Porkbelly settles. No swing, no
      // retaliation, and — since nothing was emitted above — no attack in the log either.
      //
      // `vanguardKilled` covers the case a liveness check cannot see: a target with Rise dies and comes
      // straight back inside the vanguard's own exchange, so by the time we look it is alive at 1 Health.
      // The owner's ruling is that the kill still happened and Porkbelly still settles.
      if (target.dead || target.health <= 0 || vanguardKilled) break;
      if (attacker.dead || attacker.health <= 0) break; // the vanguard's exchange could have killed him too
      if (s > 0) nextStep(); // each Windfury swing is its own exchange
      // Critical Strike (Commander Impala): roll per swing — a hit doubles this swing's OUTGOING damage (main
      // hit + cleave splash), not the retaliation. Only consumes RNG for a minion that actually has critChance.
      const crit = !!attacker.critChance && attacker.critChance > 0 && rng.next() < attacker.critChance;
      const critMult = crit ? 2 : 1;
      const windupSeq = immediateSummonSeq; // deferred summons stamped from here on belong to THIS swing's wind-up
      // IMMUNE WHILE ATTACKING (owner 2026-10-18: "they should gain a blue/gold shield when they wind up to attack"):
      // flag the swing the clash below will exempt from retaliation, read off the SAME charge count, so the shield
      // forms only on a swing the immunity actually covers (a spent "Twice per combat" swing carries no flag).
      const immuneSwing = (attacker.attackImmuneLeft ?? 0) > 0;
      // CHARGE (R-CHARGE-01): marked for the presentation (the flare); the halving itself is read at the clash below.
      const chargeSwing = !immuneSwing && attacker.keywords.includes('CH');
      emit({ type: 'attack', attacker: attacker.uid, defender: target.uid, swing: s, ...(crit ? { crit: true } : {}), ...(immuneSwing ? { immune: true as const } : {}),
        ...(chargeSwing ? { charge: true as const } : {}), ...(decoyFrom ? { decoyFrom: decoyFrom.uid } : {}), ...(followUp ? { followUp: true as const } : {}) });
      bus.emit('onAttack', { minion: attacker, side: attacker.side, target }); // Rally + on-attack effects (target = the enemy being hit this swing)
      // RUNE OF THE SUNPONY (owner 2026-10-07): "When a Beast attacks, give all of your Beasts +1 Attack and this
      // Rune's effect." Sunmane Herald's spreading Rally with the RUNE as the source: the SAME arena body
      // (`rallySpreadTribeBuff`, `fixed` + `includeSelf`), so every Beast (the attacker too) gains +1 Attack per copy,
      // banks it as spread-Rally value and carries the identical Sunmane graft (one graft per body, whichever source
      // landed it first). Fires per swing, after the attacker's own Rally, combat-only like Sunmane.
      if (modsFor(attacker.side).runeSunpony && !attacker.dead && isTribeOf(attacker, 'beast', cards)) {
        fireTrigger('runeSunpony', attacker.side);
        FACTORIES.rallySpreadTribeBuff?.(ctx, attacker, { tribe: 'beast', attack: flagCopiesOf(attacker.side, 'runeSunpony'), fixed: true, includeSelf: true }, { minion: attacker, side: attacker.side });
      }
      // SEASON 1 BEAST RUNES, per friendly Beast swing. HORNED UP: "When a friendly Beast attacks, give all friendly and
      // summoned Beasts +3 Attack" (the living Beasts now, later arrivals through the side's Beast aura, this fight only).
      // AGGRESSIVE: "When a friendly Beast attacks, deal 1 damage to it and give it +3/+3, twice" (each hit wakes every
      // damage-taken effect; the +3 Health heals it inside the same step, so it never kills).
      if ((modsFor(attacker.side).runeHornedUp || modsFor(attacker.side).runeAggressive) && !attacker.dead && attacker.health > 0 && isTribeOf(attacker, 'beast', cards)) {
        const aside = attacker.side;
        if (modsFor(aside).runeHornedUp) {
          const n = SEASON1_RUNES.hornedUpAttack * flagCopiesOf(aside, 'runeHornedUp');
          fireTrigger('runeHornedUp', aside, attacker.uid);
          const pack = living(aside).filter((m) => isTribeOf(m, 'beast', cards));
          ctx.addTribeAura(aside, 'beast', n, 0, attacker.uid);
          for (const m of pack) ctx.buff(m, n, 0, 'Horned Up');
        }
        if (modsFor(aside).runeAggressive) {
          const ag = SEASON1_RUNES.aggressive;
          for (let k = 0; k < ag.times * flagCopiesOf(aside, 'runeAggressive') && !attacker.dead && attacker.health > 0; k++) {
            fireTrigger('runeAggressive', aside, attacker.uid);
            woundThenBuffCombat(ctx, attacker, ag.damage, ag.attack, ag.health, 'Aggressive');
          }
        }
      }
      // PACK TACTICS (Set 2 Epic Beast rune, owner 2026-11-12): "Your Beasts' Rallies also trigger when that Beast is
      // attacked." The swing's TARGET, if it is a living friendly-to-the-rune Beast that can Rally, fires its Rally as a
      // free Rally (`fireFreeRally`: every Rally multiplier, the watchers, the tally), on its own beat after the
      // attacker's Rally and before the hit lands. Once per copy held. Cleave / splash neighbours are not "attacked".
      if (modsFor(target.side).runePackTactics && canRally(target) && isTribeOf(target, 'beast', cards)) {
        nextStep(); fireTrigger('runePackTactics', target.side);
        for (let k = 0; k < flagCopiesOf(target.side, 'runePackTactics'); k++) { if (canRally(target)) fireFreeRally(target, target.side); }
      }
      // ROSSLER — CHARMING (owner 2026-12-06, R-HERO-ROSSLER-04): "when an ally is attacked, give it ward. (2 times per
      // combat)". The swing's TARGET gains Ward as the swing winds up, before the hit lands, so the Ward takes this very
      // hit. A charge is spent on a GRANT only (a target already Warded keeps the charge, the Dragonscale rule). Cleave /
      // splash neighbours are not "attacked". Each grant pulses `flag` so the replay counts it live.
      {
        const ch = modsFor(target.side).rosslerCharming;
        if (ch && charmingFired[target.side] < Math.max(0, ch.perCombat) && !target.dead && target.health > 0 && !target.divineShield) {
          charmingFired[target.side] += 1;
          nextStep(); fireTrigger(ch.flag, target.side);
          emit({ type: 'sc', source: target.uid, text: `${ch.label}: Ward`, side: target.side, heroPower: true });
          target.divineShield = true;
          if (!target.keywords.includes('DS')) target.keywords.push('DS');
          emit({ type: 'shieldUp', target: target.uid });
        }
      }
      // VAULT LORD (R-VAULT-LORD-01): "When this is attacked, give the enemy's Attack to adjacent minions." Read here so the
      // attacker's own Rally is already in its Attack. Every swing really aimed at it counts (each Flurry swing, and the
      // follow-up after a Decoy took the first); Cleave / splash hits are not "attacked".
      if (!target.dead && target.health > 0 && target.effects.some((e) => e.do === 'whenAttackedGiveAttackAdjacent')) {
        const lord = target;
        nextStep();
        for (const e of lord.effects.filter((x) => x.do === 'whenAttackedGiveAttackAdjacent')) {
          withEffect(lord, e, () => FACTORIES.whenAttackedGiveAttackAdjacent?.(ctx, lord, e.params ?? {}, { minion: lord, side: lord.side, attacker }));
        }
      }
      // HELLFIRE (Set 2 Epic Demon rune, owner 2026-11-12), the attack half: "When a Demon attacks, deal 1 damage to all
      // enemies." As the swing winds up (the Rally moment), dealt BY the attacker (Demon damage, owner 2026-11-13). It
      // can fell the target first: the swing is then spent (the dead-target rule below).
      if (modsFor(attacker.side).runeHellfire && !attacker.dead && isTribeOf(attacker, 'demon', cards)) runeHellfire(attacker);
      // DEEP BREATHS (Set 3 Dragon runes, owner 2026-10-21): each of the side's first 2 Dragon swings this fight casts
      // Growth, once per copy (a real rune cast through the attacker; Windfury swings count as attacks, as for Rallies).
      if (modsFor(attacker.side).runeDeepBreaths && !attacker.dead && isTribeOf(attacker, 'dragon', cards)
          && deepBreathsUsed[attacker.side] < DRAGON_RUNES_BASIC.deepBreathsAttacks) {
        deepBreathsUsed[attacker.side] += 1;
        fireTrigger('runeDeepBreaths', attacker.side);
        for (let k = 0; k < flagCopiesOf(attacker.side, 'runeDeepBreaths'); k++) runeCastGrowth(attacker);
      }
      // RUNE OF THE GROWING INFERNO (owner 2026-10-21): "Dragon attacks in combat cast Growth." Every friendly Dragon
      // swing casts Growth once per copy held, after the attacker's own Rally (the Sunpony slot), the rune as caster.
      if (modsFor(attacker.side).runeGrowingInferno && !attacker.dead && isTribeOf(attacker, 'dragon', cards)) {
        runeGrowingInferno(attacker);
      }
      // RUNE OF THE CHEF: an attacking Chef Gary Toast buffs ANOTHER random friendly Dwarf by the combined
      // stats it handed out last shop turn. The tally rides on the INSTANCE (`chefGrantedLast`), so two Chefs
      // each pay their own, and a Chef bought this turn has banked nothing and pays nothing.
      //
      // `m !== attacker` (owner ruling 2026-08-07): the Chef can never feed itself. A lone Chef with no other
      // Dwarf therefore does nothing — which is the honest reading of "another", not an edge case to paper
      // over. Two Chefs CAN feed each other, since each is "another" from the other's view.
      {
        const banked = attacker.chefGrantedLast ?? 0;
        if (banked > 0 && modsFor(attacker.side).runeChef && !attacker.dead && isCardOrFork(attacker.cardId, 'dw_chef')) { // the Season 1 fork too
          const dwarves = boards[attacker.side].filter((m) => m !== attacker && !m.dead && m.health > 0
            && (m.tribe === 'dwarf' || m.tribe2 === 'dwarf' || (!!m.universalTribe || !!cards[m.cardId]?.universalTribe)));
          if (dwarves.length > 0) {
            fireTrigger('runeChef', attacker.side);
            ctx.buff(rng.pick(dwarves), banked, banked, attacker.uid);
          }
        }
      }
      // Rune of Dragonscale: an attacking Dragon earns Ward (= Divine Shield), N times per combat. The
      // allowance is decremented on the GRANT, not the attack, so a Dragon that already has a shield does not
      // burn a charge — the sheet promises 3 shields, not 3 attempts.
      {
        const dsLeft = runeDragonscaleLeft[attacker.side];
        const isDragon = attacker.tribe === 'dragon' || attacker.tribe2 === 'dragon'
          || (!!attacker.universalTribe || !!cards[attacker.cardId]?.universalTribe);
        if (dsLeft > 0 && isDragon && !attacker.divineShield && !attacker.dead) {
          runeDragonscaleLeft[attacker.side] = dsLeft - 1;
          fireTrigger('runeDragonscale', attacker.side);
          attacker.divineShield = true;
          if (!attacker.keywords.includes('DS')) attacker.keywords.push('DS');
          emit({ type: 'shieldUp', target: attacker.uid });
        }
      }
      // Rune of Attacking Gems: every friendly attack PLAYS a Ruby on your whole board — through `playRubyOn`, the
      // one Ruby-play primitive, so it folds in the side's Ruby strength, Deepdelve Paragon's multiplier, Battle
      // Refraction's repeats, Engraving permanence, the target's on-Ruby watchers, the
      // `rubyGain` ledger and the Ruby-landed cue. It used to hand-roll `ctx.buff(1 + strength)` — the exact bug
      // the Gemstorm rune shipped with (2026-08-06) — so a Paragon never amplified it (owner audit 2026-09-10).
      // The attacker is the play's source: its swing casts the Ruby.
      const gems = modsFor(attacker.side).runeAttackingGems ?? 0;
      if (gems > 0) {
        nextStep(); fireTrigger('runeAttackingGems', attacker.side);
        for (const m of boards[attacker.side]) {
          if (m.dead || m.health <= 0) continue;
          playRubyOn(ctx, attacker, m, gems);
        }
      }
      // Rune of the Warpath: after your LEFT-most minion attacks, your RIGHT-most attacks too — out of turn
      // order, via the same immediate-attack queue the Whelp/Spear Warden use. Guards, each load-bearing: the
      // attacker must BE the left-most living body; the right-most must be a DIFFERENT minion (else a
      // one-minion board chains into itself); and `warpathChaining` stops the chained attack chaining again.
      if (modsFor(attacker.side).runeWarpath && !warpathChaining[attacker.side]) {
        const living = boards[attacker.side].filter((m) => !m.dead && m.health > 0);
        const tail = living[living.length - 1];
        if (living[0] === attacker && tail && tail !== attacker) {
          warpathChaining[attacker.side] = true;
          nextStep(); fireTrigger('runeWarpath', attacker.side);
          // One chained attack per copy held (boolean-flag family, owner 2026-08-27); the latch still
          // prevents any chained attack from chaining again.
          for (let k = 0; k < flagCopiesOf(attacker.side, 'runeWarpath'); k++) {
            if (tail.dead || tail.health <= 0) break;
            ctx.attackNow?.(tail, false);
          }
          warpathChaining[attacker.side] = false;
        }
      }
      // Rune of the War Chorus: your FIRST Rally each combat also triggers your left-most Shout. Gated on the
      // attacker actually having a Rally, so a plain swing does not spend it.
      if (modsFor(attacker.side).runeWarChorus && !warChorusSpent[attacker.side] && canRally(attacker)) {
        const lead = boards[attacker.side].find((m) => !m.dead && m.health > 0 && m.effects.some((e) => e.on === 'onPlay'));
        if (lead) {
          warChorusSpent[attacker.side] = true;
          nextStep(); fireTrigger('runeWarChorus', attacker.side);
          // q-interact-combat-shout-multipliers (owner APPROVE 2026-08-27): the chorus' forced Shout folds
          // the Battlecry multipliers (Drakko) like every other combat Shout re-fire — AND fires once per
          // rune copy held (boolean-flag duplicate family, owner 2026-08-27). The two multiply.
          const chorusReps = drakkoRepeats(ctx, attacker.side) * flagCopiesOf(attacker.side, 'runeWarChorus');
          for (let r = 0; r < chorusReps; r++) fireShout(ctx, lead, lead, r); // R-SHOUT-TRIGGER-01: the shared Shout path
        }
      }
      // The Burning Legion: an attacking Imp summons a copy of itself, while uses remain AND there is room.
      // Bounded by `burningLegionUses` — an unbounded version fills the board on the first swing and turns
      // every fight into a 7-Imp wall regardless of what else you built.
      const legion = modsFor(attacker.side).burningLegionUses ?? 0;
      if (legion > 0 && cards[attacker.cardId]?.imp && !attacker.dead) {
        const def = cards[attacker.cardId];
        if (def && countLiving(attacker.side) < 7) {
          burningLegionSpent[attacker.side] = (burningLegionSpent[attacker.side] ?? 0) + 1;
          if (burningLegionSpent[attacker.side]! <= legion) summonMinion(attacker.side, def, attacker.uid);
        }
      }
      // Uron: your RALLIES trigger extra times. Deliberately NOT a second bus.emit — that would also
      // re-tick Rally quests and re-notify broadcast ally-attack watchers (Crypt Drake). Only the
      // attacker's own on-attack effects repeat.
      // Gate on the RL keyword: `on: 'onAttack'` covers BOTH true Rallies and broadcast ally-attack
      // watchers (Crypt Drake counts every ally swing). Only the former are "Rallies" — repeating the
      // latter would inflate a counter Uron has no business touching. Caught by a test that asserts
      // Crypt Drake's payout count is unchanged with Uron on board.
      // Elderhorn (Hunt) adds extra fires for BEAST rallies only — tribe-scoped, unlike the board-wide
      // card multipliers (Drakko/Uron) that `extraTriggerFires` reads.
      const rallyExtra = attacker.keywords.includes('RL') ? rallyCardExtras(attacker) : 0;
      for (let i = 0; i < rallyExtra; i++) {
        for (const effect of attacker.effects) {
          if (effect.on !== 'onAttack') continue;
          withEffect(attacker, effect, () => FACTORIES[effect.do]?.(ctx, attacker, effect.params ?? {}, { minion: attacker, side: attacker.side, target }));
        }
        refireRallyWatchers(attacker); // Paragon scales with the Uron/Drakko rally multiplier too
      }
      // …and each of those extra fires COUNTS as a Rally trigger, exactly like the additive doublers below
      // (Law of Teeth / Rallying Offensive / Infinite Assembly / Spark Permit) already do. Missing this was
      // a real bug: with Uron out, two rallying minions read as 2 toward "Trigger 7 Rallies" instead of 4
      // (owner report). Per side, matching every other quest tally.
      bumpRally(rallyExtra, attacker.side, attacker);
      // The Old Hunt: each Beast attack pumps that SIDE's run-wide Beast Attack aura by `oldHuntStep` — live
      // (every current Beast gains it; later summons inherit via the grown aura). A served enemy pumps its own
      // captured aura; the player also carries the gain back (the enemy has no run to persist to).
      // Rune of the Wild Hunt (owner rework 2026-08-19): the ATTACKING Beast gains +N Attack, and N improves
      // permanently with every Beast attack. It used to be a board-wide Health drip; it is now a single-body
      // Attack snowball, so it rewards one Beast swinging often rather than a wide board. The grown step
      // carries back across combats (`playerWildHuntGrown`), which is what "permanently" buys.
      const wildStep = modsFor(attacker.side).runeWildHunt ?? 0;
      if (wildStep > 0 && isBeast(attacker) && !attacker.dead && attacker.health > 0) {
        wildHuntGrown[attacker.side] += wildStep;
        ctx.buff(attacker, wildHuntGrown[attacker.side], 0, 'Wild Hunt');
        fireTrigger('runeWildHunt', attacker.side);
      }
      // GORUN — BLADE MASTERY. Every friendly attack grants the ATTACKER +3 Attack, and the grant improves by
      // another +3 for every 8 attacks made. Placed here, before the exchange below, so the grant sharpens the
      // very swing that earned it — the natural reading of "when your minions attack, give them +3 Attack",
      // and the same timing Rune of the Wild Hunt uses one block up.
      //
      // The level reads the count BEFORE this swing, so "improves every 8 attacks" means the 9th attack is the
      // first bigger one. Combat-only (owner ruling 2026-08-23): `ctx.buff` without a carry-back channel, so a
      // fight's snowball dies with the fight and the board opens clean next round. Per side, off `modsFor`.
      const blade = modsFor(attacker.side).bladeMastery;
      if (blade && !attacker.dead && attacker.health > 0) {
        const grant = bladeGrantOf(attacker.side);
        // ANCIENT OF WAR × Gorun: "Blade Mastery also gives the same Health."
        ctx.buff(attacker, grant, modsFor(attacker.side).ancientBladeHealth ? grant : 0, 'Blade Mastery');
        bladeAttacks[attacker.side] += 1;
        fireTrigger('bladeMastery', attacker.side);
        // ANCIENT OF BONDS × Gorun: "When a minion attacks, your next attacker also gets its bonus." This attacker also
        // gains what the previous attacker's Blade Mastery gave; then ITS OWN grant (never the carried one) becomes the
        // next attacker's, so the chain cannot feed itself.
        const bb = modsFor(attacker.side).ancientBladeBonds;
        if (bb) {
          const carried = bladeBondsCarry[attacker.side];
          if (carried > 0 && !attacker.dead && attacker.health > 0) ctx.buff(attacker, carried, 0, bb.label);
          bladeBondsCarry[attacker.side] = grant;
        }
      }
      // ANCIENT OF FORTUNE × Gorun: "Every 5 attacks, gain 1 Gold next turn." One running count across fights.
      const ag = modsFor(attacker.side).ancientAttackGold;
      if (ag) {
        ancientAttackCount[attacker.side] += 1;
        if (ag.ruby) fireTrigger(ANCIENT_ATTACK_TICK_FLAG, attacker.side); // the power's "(N more to go)" ticks live
        if ((ag.tick + ancientAttackCount[attacker.side]) % Math.max(1, ag.every) === 0) {
          if (ag.ruby) {
            // ANCIENT OF WAR × Fibbsy: "Every 3 attacks by your minions, cast a Ruby on the attacker. It is permanent." The one
            // combat Ruby primitive, the attacker its own source, before the exchange (it sharpens the swing that earned it).
            nextStep(); fireTrigger(ag.flag, attacker.side);
            if (!attacker.dead && attacker.health > 0) playRubyOn(ctx, attacker, attacker, 1, true);
          } else {
            ctx.grantBonusGold(ag.gold, attacker.side, attacker.uid);
            fireTrigger(ag.flag, attacker.side);
          }
        }
      }
      const oldHuntStep = modsFor(attacker.side).oldHuntStep ?? 0;
      if (oldHuntStep > 0 && isBeast(attacker)) {
        // "Whenever a Beast attacks, give all your Beasts +N/+N" (owner rulings 2026-09-28, R-AURA-03), in combat:
        // the living Beasts gain it and later Beast summons this fight inherit it — nothing carries back.
        beastAtkAuraFor[attacker.side] += oldHuntStep;
        beastHpAuraFor[attacker.side] += oldHuntStep;
        for (const m of boards[attacker.side]) if (!m.dead && m.health > 0 && isBeast(m)) ctx.buff(m, oldHuntStep, oldHuntStep, 'The Old Hunt');
      }
      // Empty Graves: the Start-of-Combat-marked body triggers your LEFT-MOST living Echo each time it attacks.
      // Fired through `asEcho`, so it counts as a real Echo trigger (Rune of Aftershocks/Undertow see it too).
      if (attacker.emptyGravesRally && !attacker.dead && attacker.health > 0) {
        const echo = boards[attacker.side].find((m) => !m.dead && m.health > 0 && m.effects.some(isEchoEffect));
        if (echo) {
          nextStep();
          fireTrigger('emptyGraves', attacker.side);
          // q-interact-empty-graves-flat (owner APPROVE 2026-08-27): the forced Echo folds the side's Echo
          // multipliers (Sylus / Uron / Funeral Engine / the first-Echo bonus, via `playerEchoExtras`) and
          // the marked body's gild — like every other forced-Echo path (Rune of the Herald, `triggerEcho`).
          // One `asEcho` wrap PER PROC (a two-Echo body is still one trigger; each multiplier proc is its
          // own), deaths deferred across all procs to mirror the death-fired path's scope.
          const fires = 1 + playerEchoExtras(echo);
          const again = sylusRepeats(echo);
          const procs = fires * (attacker.golden ? 2 : 1);
          withEchoDefer(() => {
            for (let r = 0; r < procs; r++) {
              logEchoAgain({ log: emit }, again, echo.uid, r % fires);
              asEcho(attacker.side, () => {
                for (const effect of echo.effects) {
                  if (!isEchoEffect(effect)) continue;
                  withEffect(echo, effect, () => FACTORIES[effect.do]?.(ctx, echo, effect.params ?? {}, { minion: echo, side: attacker.side }));
                }
              }, echo);
            }
          });
        }
      }
      // A Rally (RL minion attacking) re-runs this attacker's OWN on-attack effects once per additive doubler
      // (Law of Teeth / Rallying Offensive / Infinite Assembly / Spark Permit — see playerRallyExtras), PER SIDE.
      // Direct calls, not via the bus, so other minions' on-attack watchers don't double-fire. The rally quest
      // TALLY (base + extras) is per side.
      if (attacker.keywords.includes('RL') && !attacker.dead && attacker.health > 0) {
        bumpRally(1, attacker.side, attacker);
        const extras = playerRallyExtras(attacker);
        for (let r = 0; r < extras && !attacker.dead && attacker.health > 0; r++) {
          for (const effect of attacker.effects) {
            if (effect.on !== 'onAttack') continue;
            withEffect(attacker, effect, () => FACTORIES[effect.do]?.(ctx, attacker, effect.params ?? {}, { minion: attacker, side: attacker.side }));
          }
          refireRallyWatchers(attacker); // Paragon scales with the additive rally doublers too
        }
        bumpRally(extras, attacker.side, attacker);
      }
      bumpQuestTally('attack', attacker, attacker.side); // "Attack N times with Beasts" quest
      tickMinionQuests(attacker.side, 'attack', 1); // Fable's "attack N times with your minions"
      // NEXUS x WAR: a minion next to the Core attacks, so the Core attacks too, once this swing has settled.
      for (const [core] of coresBeside(attacker, 'coreFollowsAttacks')) pendingAttackOnSummon.push({ minion: core });
      // RUNE OF COMBATATIVE RUBIES (owner 2026-09-25): a RUNNING meter over friendly attacks, carried in from the run
      // (`runeCombatativeTick`); every 3rd casts a PERMANENT Ruby on 2 random friendly Kobolds, per copy held. Ticked
      // beside the quest tally's `attack` count, which is what settle advances the run's meter by, so the two agree.
      if (modsFor(attacker.side).runeCombatativeRubies) {
        const cside = attacker.side;
        combatativeTick[cside] += 1;
        if (combatativeTick[cside] % COMBATATIVE_RUBIES_ATTACKS === 0) {
          nextStep(); fireTrigger('runeCombatativeRubies', cside);
          for (let k = 0; k < flagCopiesOf(cside, 'runeCombatativeRubies'); k++) rubyOnRandomKobolds(cside, 2, true);
        }
      }
      // Better Bot (Rally): each time this attacks — once per swing, so a Windfury body rallies TWICE if it
      // survives the first swing — give your OTHER Mechs +N Attack (N = accrued rallyMechAtk, stacks via
      // magnetize). Fires per hit alongside the onAttack rallies (rallyBuff / rallyProcDeathrattle) above.
      if (attacker.rallyMechAtk && attacker.rallyMechAtk > 0) {
        for (const m of boards[attacker.side]) { // iterate the board directly — no living() array per swing
          if (!m.dead && m.health > 0 && m !== attacker && (m.tribe === 'mech' || m.tribe2 === 'mech' || !!m.universalTribe)) {
            ctx.buff(m, attacker.rallyMechAtk, 0, attacker.uid); // the HOST's uid, not the 'Better Bot' label — a label is bodiless to the replay and drew no tendril (2026-09-16)
          }
        }
      }
      // Bloodlust weld (the Bloodlust spell also grants its target a Rally): on each of its own swings, give a
      // random OTHER friendly living minion Attack equal to this minion's current Attack. Fires per swing, and
      // is one-fight like Bloodlust itself (stripped at settle).
      if (attacker.bloodlustRally && attacker.attack > 0) {
        const pool = boards[attacker.side].filter((m) => !m.dead && m.health > 0 && m !== attacker);
        if (pool.length > 0) ctx.buff(ctx.rng.pick(pool), attacker.attack, 0, attacker.uid); // the swinger's uid, not the 'Bloodlust' label (2026-09-16: the label drew no tendril)
      }
      // Perfect Core (welded Rally): each time this host attacks, add N random spells to your hand after combat
      // (N = accrued rallySpellWeld, stacks via magnetize; golden already baked at weld time). Mirrors the
      // standalone `rallyGrantSpell` factory — a standalone Perfect Core grants via its own effect instead, so no
      // double-count. Fires per swing (a Windfury host grants twice if it survives the first).
      if (attacker.rallySpellWeld && attacker.rallySpellWeld > 0) {
        const pool = ctx.poolCards(attacker.side).filter((c) => c.spell && !c.token); // the host's own pool (R-SYMMETRY-01)
        if (pool.length > 0) {
          for (let i = 0; i < attacker.rallySpellWeld; i++) ctx.grantToHand(ctx.rng.pick(pool).id, attacker.side, attacker.uid);
        }
      }

      /**
       * THE WIND-UP RESOLVES BEFORE THE SWING (owner ruling 2026-09-01).
       *
       *   *"echohorn should wind up and trigger rally, which triggers the chicken brawl. chicken brawl's
       *   summoned minion attacks IMMEDIATELY … it is summoned and attacks BEFORE the echohorn's attack
       *   resolves. the echo is always fully resolved before the attack goes off for a minion like echohorn
       *   (this is the same logic for deathsayer)."*
       *
       * An attack-on-summon token DEFERS its whole summon onto `pendingAttackOnSummon` and lands at the next
       * flush. Every flush point was AFTER a clash, so a token conjured by an on-attack trigger — Echohorn's
       * Rally force-firing Chicken Brawl's Echo — landed and swung only once the attacker's own damage had
       * already been dealt. Its arrival read as an afterthought to a swing it was supposed to precede.
       *
       * Draining the queue HERE, between the on-attack triggers above and the clash below, makes the wind-up a
       * complete unit: everything the swing sets off finishes, and only then does the swing land. It supersedes
       * the 2026-07-10 ruling ONLY for this window — a token queued by a DEATH cascade still flushes after that
       * cascade, which is what that ruling was actually about.
       *
       * Guarded on `attacker.dead`: the flushed token can kill the attacker (it swings into a board that can
       * retaliate), and a dead body must not go on to complete its own clash.
       */
      /*
       * The wind-up flush drains only the summons THIS swing's wind-up queued (`windupSeq`, stamped just before
       * the `attack` event). A summon an EARLIER swing of a Flurry queued already struck between the swings (the
       * flush at the top of the swing loop), so it can never land inside this swing's lunge.
       */
      if (pendingAttackOnSummon.some((q) => (q.summon || q.interrupts) && q.seq >= windupSeq)) flushImmediateAttacks(true, windupSeq);
      if (attacker.dead || attacker.health <= 0) return;
      /**
       * THE TARGET DIED IN THE WIND-UP — so there is no clash (owner ruling 2026-09-01).
       *
       *   *"if echohorn attacks and triggers fel spikes, and that fel spike triggers and kills the initial
       *   target, echohorn does not then take dmg from that now DEAD target. the echohorn simply settles and
       *   does not take additional damage."*
       *
       * Everything the swing set off resolves before it lands (the flush above), and that includes damage: a
       * forced Echo's spray can kill the very body being swung at. The clash below is written for a live
       * exchange and ran anyway — so the attacker dealt its damage into a corpse AND took retaliation FROM
       * that corpse, which is where the phantom hit came from.
       *
       * No retarget: the swing is spent, not redirected. That is what the owner asked for and it matches the
       * presentation, which settles the attacker in place rather than lunging at an empty slot.
       *
       * A Reborn body that died and returned is NOT gone — `rebornAvailable` has flipped and it is on the
       * board alive, so it fails this check and the clash proceeds against the risen body, as before.
       */
      if (target.dead || target.health <= 0 || !boards[target.side].includes(target)) return;

      const targetWasAlive = !target.dead && target.health > 0;
      const targetRises0 = risesOf(target); // a Reborn target that "dies" returns to life (see `risesOf`)
      const poison = attacker.keywords.includes('V'); // Venomous

      // === The exchange is SIMULTANEOUS, in two phases (owner ruling 2026-07-02). ===
      // PHASE 1 — every hit of the clash APPLIES before any death resolves: cleave neighbours, the main hit,
      // and the retaliation. A unit that trades into a Deathrattle minion takes its damage WITH the kill —
      // not after the rattle's summons/effects (the old inline cascade ran the defender's whole death,
      // deathrattles and all, before the attacker's counter damage even landed).
      // `victims` collects each body hit this clash, in damage order, for phase 2. `couldReborn` is the
      // pre-clash Reborn state (nothing flips it until phase 2), so a spent Rise reads as a kill below.
      const victims: { m: Minion; killer: Minion; rises0: number }[] = [];

      // Cleave hits the target's neighbours in the same clash (A.3 step 5). Uses LIVING adjacency, not raw array
      // index: dead minions are kept in `boards[side]` (never spliced), so an index-based lookup would splash a
      // dead slot and skip the living neighbour beyond it — the exact bug where a Cleave over a fallen unit missed
      // the still-standing minion next to it (owner repro 2026-07-13). The visual board is the living order.
      if (attacker.keywords.includes('C')) {
        const live = boards[defenderSide].filter((m) => !m.dead && m.health > 0);
        const di = live.indexOf(target);
        const neighbours = [live[di - 1], live[di + 1]].filter((n): n is Minion => !!n);
        for (const n of neighbours) {
          victims.push({ m: n, killer: attacker, rises0: risesOf(n) });
          applyDamage(n, attacker.attack * critMult, poison, false, attacker);
        }
      }
      // Mauron's splash — ONE adjacent enemy, or BOTH when gilded. Deliberately separate from Cleave (which
      // always hits both and carries the C badge): same living-order neighbour lookup, narrower by default.
      if (cards[attacker.cardId]?.splashAdjacent) {
        const live = boards[defenderSide].filter((m) => !m.dead && m.health > 0);
        const di = live.indexOf(target);
        const both = [live[di - 1], live[di + 1]].filter((n): n is Minion => !!n);
        const hit = attacker.golden ? both : both.slice(0, 1); // ungilded: the first available side
        for (const n of hit) {
          victims.push({ m: n, killer: attacker, rises0: risesOf(n) });
          applyDamage(n, attacker.attack * critMult, poison, false, attacker);
        }
      }

      // Snapshot the defender's counter-attack BEFORE the hit. (With two-phase damage a Rise can no longer
      // reset stats mid-exchange — deaths wait for phase 2 — but the snapshot stays as belt-and-braces
      // documentation of the rule: retaliation uses the body that actually clashed.)
      const counterAttack = target.attack;
      const counterVenom = target.keywords.includes('V');
      // RICOCHET's victims die where Cleave's do (splash victims → target → attacker): they are slotted in here, though
      // their hits land after the retaliation (see the Ricochet block below).
      const splashAt = victims.length;
      victims.push({ m: target, killer: attacker, rises0: targetRises0 });
      applyDamage(target, attacker.attack * critMult, poison, false, attacker); // main hit (Critical Strike doubles it)
      // Bounty Bot: "immune while attacking" for its first N swings this combat — take no retaliation, and
      // spend one charge of immunity per swing (so it protects the first N attacks, not the first N combats).
      if ((attacker.attackImmuneLeft ?? 0) > 0) {
        // Mauron's immunity never depletes — it is "while attacking", not a charge count.
        if (!cards[attacker.cardId]?.attackImmuneAlways) attacker.attackImmuneLeft = attacker.attackImmuneLeft! - 1;
      } else {
        victims.push({ m: attacker, killer: target, rises0: risesOf(attacker) });
        // CHARGE (keyword `CH`, owner 2026-12-19, R-CHARGE-01: "this minion takes 50% damage while attacking"): the hit
        // back from the defender during its OWN swing is halved, rounded down (1 deals 0). Nothing else is halved: not a
        // hit it takes when attacked, not effect damage. A Ward still takes the (halved) hit; a halved hit of 0 is no hit
        // at all, so it pops no Ward and carries no Execute. A Gilded Charge is the same keyword (no doubling).
        const charged = attacker.keywords.includes('CH');
        const at = events.length;
        applyDamage(attacker, charged ? chargeCounterDamage(counterAttack) : counterAttack, counterVenom, false, target); // retaliation
        if (charged) tagChargeHit(attacker, at);
      }
      // RICOCHET (keyword `RC`, owner 2026-11-30: "half of this minion's damage is also dealt to 2 random enemy minions").
      // Part of the same simultaneous clash as Cleave: its hits land in PHASE 1 and its deaths resolve in PHASE 2 with
      // the swing's others, slotted where Cleave's sit. The hits are applied AFTER the main hit and the retaliation only
      // so the presentation can read them as a consequence of the hit (their own wave beat, `ricochetSplash`); nothing in
      // phase 1 resolves a death, so the board they read is the same. Amount: half the damage this swing deals its target
      // (Attack x Critical Strike), rounded UP. Targets: 2 distinct random enemy minions still standing, never the target,
      // never the hero, drawn from the fight's seeded stream (only when the keyword is present, so every other fight's
      // stream is untouched). A neighbour Cleave already felled is not standing and is not picked; one Cleave hit and
      // left standing can be. Each hit is ordinary damage dealt BY the attacker (shields absorb it; Execute rides it as
      // Cleave's does; no retaliation). Stamped `kw:ricochet:hit` for the presentation, carried on one wave tag.
      if (attacker.keywords.includes('RC')) {
        const amount = ricochetSplashAmount(attacker.attack * critMult);
        const pool = living(defenderSide).filter((m) => m !== target);
        const picks: Minion[] = [];
        while (picks.length < RICOCHET_TARGETS && pool.length > 0) picks.push(pool.splice(rng.int(pool.length), 1)[0]!);
        if (amount > 0 && picks.length > 0) {
          const prevWave = waveN;
          const outerQueue = demonReactQueue;
          demonReactQueue = [];
          waveN = ++waveSeq;
          // A body already in the clash (a Cleave neighbour) keeps its one death entry: never two kills, two Slaughters.
          const fresh = picks.filter((n) => !victims.some((v) => v.m === n)).map((n) => ({ m: n, killer: attacker, rises0: risesOf(n) }));
          try {
            for (const n of picks) {
              const at = events.length;
              applyDamage(n, amount, poison, false, attacker);
              tagRicochetHit(attacker, n, at);
            }
            flushDemonReactions(); // a Demon's landed splash reactions land with the splash, as a volley's do
          } finally { demonReactQueue = outerQueue; waveN = prevWave; }
          // Deaths: slotted with the splash victims (before the target), each credited to the attacker.
          victims.splice(splashAt, 0, ...fresh);
        }
      }

      // PHASE 2 — deaths resolve in damage order (cleave victims → target → attacker). Each fallen body's
      // Deathrattle / Rise runs only now, after every hit of the clash has landed — so death effects see the
      // full post-exchange board (e.g. a mutual kill counts both bodies down before either rattle fires).
      for (const { m, killer } of victims) {
        if (isFelled(m)) killOrReborn(m, killer);
      }

      // On-kill (owner ruling 2026-07-03): EVERY kill in the clash procs the killer's on-kill effects —
      // cleave splash and the defender felling its attacker included, matching the card text ("when this
      // kills"), not just the main-target kill. Dropping a Reborn body to 0 counts as a kill even though
      // it returns — it spent its Reborn. Emitted in damage order after phase 2, crediting each fallen
      // body's killer. A killer that died in the same clash (a mutual kill) still procs its Slaughter (owner
      // 2026-07-17) and every Slaughter extra below (R-SLAUGHTER-MUTUAL-01, owner 2026-11-17).
      nextStep(); // on-kill rewards resolve as their own step, after every death in the clash
      for (const { m, killer, rises0 } of victims) {
        // Slaughter (on-kill) fires ONLY when THIS minion ATTACKS and kills (owner ruling 2026-07-08, revising
        // the 2026-07-03 "defender fells attacker counts" rule): the attacker's own kills — the main target and
        // cleave splash — proc it, but a defender felling its attacker via retaliation does NOT (its `killer` is
        // the target, not this exchange's `attacker`). So gate on `killer === attacker`.
        if ((m.dead || m.health <= 0 || risesOf(m) !== rises0) && killer === attacker) {
          bus.emit('onKill', { attacker: killer, victim: m });
          // Uron: your SLAUGHTERS trigger extra times — the killer's own on-kill effects only. The KILL
          // count (`slaughter`) still counts one, but each re-trigger bumps the "Trigger N Slaughters" tally.
          // NOT `beastHuntExtra` — Elderhorn's first branch is RALLIES ONLY as of 2026-07-31 (owner). It used to
          // read here as well, so after the text was narrowed the card was still doubling Slaughters: it promised
          // less than it did. `extraTriggerFires` still covers Uron and the tribe-scoped quest flags, which are
          // the effects that genuinely mean "your Slaughters trigger again".
          const killExtra = extraTriggerFires('slaughter', boards[killer.side].filter((x) => !x.dead && x.health > 0), (id) => cards[id]);
          const killerHasSlaughter = killer.effects.some((e) => e.on === 'onKill');
          for (let i = 0; i < killExtra; i++) {
            for (const effect of killer.effects) {
              if (effect.on !== 'onKill') continue;
              withEffect(killer, effect, () => FACTORIES[effect.do]?.(ctx, killer, effect.params ?? {}, { attacker: killer, victim: m }));
            }
          }
          // Each Uron re-fire that actually re-triggers a Slaughter EFFECT counts toward "Trigger N Slaughters"
          // (`slaughterKeyword`) — the kill count (`slaughter`) stays one, owner ruling 2026-07-21: a Slaughter
          // is a kill, but a Slaughter EFFECT can trigger multiple times. Matches the Rally treatment (#594).
          if (killExtra > 0 && killerHasSlaughter && m.side !== killer.side) {
            for (let i = 0; i < killExtra; i++) bumpSlaughterKeyword(killer.side);
          }
          // A player minion felling an enemy by attacking is a "Slaughter" — tally it for the Slaughter quests
          // (credited to the KILLER's tribe for "with Beasts").
          if (m.side !== killer.side) { // this attacker felled an OPPONENT minion — a Slaughter, for whichever side
            const kmods = modsFor(killer.side); // per-side quest/rune Slaughter effects
            // R-SLAUGHTER-MUTUAL-01 (owner ruling 2026-11-17): every effect that adds to or repeats a Slaughter fires on
            // a MUTUAL kill too, exactly as the dead killer's own Slaughter already does (owner ruling 2026-07-17).
            // None of the blocks below gates on the killer being alive any more: an extra fire re-runs the dead
            // killer's own on-kill effects against its dead body (the same way the bus runs its first Slaughter),
            // Blood Trail still conjures its Beast, Feeding Line counts the next Beast from the killer's own slot
            // (dead bodies stay in `boards`), and Bloodscent's permanent +4/+4 lands on the dead body and carries home.
            {
              bumpQuestTally('slaughter', killer, killer.side);
              if (killer.effects.some((e) => e.on === 'onKill')) bumpSlaughterKeyword(killer.side); // The Red Trail: a Slaughter-keyword trigger
              // Rune of the Trophy (reworked 2026-07-21): record the FIRST enemy minion you KILL this combat —
              // a plain copy of the VICTIM (was: of the killer) is conjured to hand at settle ("get a plain copy
              // of the first minion you kill each combat"). Either side.
              // Conjured fresh from the card def at settle, so the copy is plain — none of the victim's buffs.
              if (kmods.runeTrophy && slaughterCopyId[killer.side] === undefined) {
                slaughterCopyId[killer.side] = m.cardId;
                fireTrigger('runeTrophy', killer.side); // the first kill claims the copy — pulse the badge on it
                // Fly the copy to hand as a live VISUAL only, on the kill beat — the real plain copy is still
                // conjured at settle from `slaughterCopyId` (a bare `toHand` is presentation, NOT a hand-grant
                // record, exactly like the quest-reward toHand above). Owner directive 2026-08-14: combat card
                // grants should arrive in real time, not snap in at settle. Either side (R-SYMMETRY-01).
                emit({ type: 'toHand', cardId: m.cardId, side: killer.side, source: killer.uid });
              }
              // Blood Trail (Beast → hand): the side's Start-of-Combat-marked body's kills conjure a random Beast.
              // Either side (R-SYMMETRY-01: the mark and the payout used to exist on the player board only).
              if (kmods.bloodTrail && killer === bloodTrailMinion[killer.side]) ctx.grantRandomMinion(1, 'beast', killer.side, undefined, killer.uid);
              set2TribalOnKill(killer); // Set 2 runes Bloodscent + Trophy Hunter: a Beast's kill
            }
            // Law of Teeth: a Beast's Slaughter triggers one extra time — re-run only this killer's own on-kill
            // effects once more (direct call, not via the bus, so other minions' on-kills don't double-fire). Per side.
            if (((kmods.lawOfTeeth && isBeast(killer)) || (kmods.tribeRallySlaughterExtra && isTribeOf(killer, kmods.tribeRallySlaughterExtra, cards)))) {
              let refired = false;
              for (const effect of killer.effects) {
                if (effect.on !== 'onKill') continue;
                withEffect(killer, effect, () => FACTORIES[effect.do]?.(ctx, killer, effect.params ?? {}, { attacker: killer, victim: m }));
                refired = true;
              }
              // The extra Slaughter EFFECT trigger counts toward "Trigger N Slaughters" (player only).
              if (refired) bumpSlaughterKeyword(killer.side);
            }
            // Author's Hand: the FIRST Slaughter each combat fires an extra time (any tribe; additive with Law of
            // Teeth). Re-runs only this killer's own on-kill effects, once per combat. Per side.
            const slfe = kmods.slaughterFirstEachCombat ?? 0;
            if (slfe > 0 && !firstSlaughterDone[killer.side]) {
              firstSlaughterDone[killer.side] = true;
              const authorsHasSlaughter = killer.effects.some((e) => e.on === 'onKill');
              for (let r = 0; r < slfe; r++) {
                for (const effect of killer.effects) {
                  if (effect.on !== 'onKill') continue;
                  withEffect(killer, effect, () => FACTORIES[effect.do]?.(ctx, killer, effect.params ?? {}, { attacker: killer, victim: m }));
                }
              }
              // Each extra Slaughter EFFECT trigger counts toward "Trigger N Slaughters" (player only).
              if (authorsHasSlaughter) for (let r = 0; r < slfe; r++) bumpSlaughterKeyword(killer.side);
            }
            // Feeding Line (Beast capstone): a Beast's Slaughter gives your NEXT living Beast (in board order,
            // after the killer) an immediate out-of-turn attack — queued like a Twilight Whelp strike and drained
            // by flushImmediateAttacks below, so it can chain. Per side.
            if (kmods.feedingLine && isBeast(killer)) {
              const arr = boards[killer.side];
              for (let j = arr.indexOf(killer) + 1; j < arr.length; j++) {
                const nb = arr[j]!;
                if (!nb.dead && nb.health > 0 && nb.attack > 0 && isBeast(nb)) {
                  pendingAttackOnSummon.push({ minion: nb });
                  break;
                }
              }
            }
            // BLOOD FRENZY (Set 2 Epic Beast rune, owner 2026-11-12): "When a Beast kills a minion, trigger your left-most
            // Rally." Every enemy minion a friendly Beast kills by attacking (the Slaughter kill, the killer alive or not)
            // fires the left-most living Rally once per copy held: a free Rally (`fireFreeRally`), every multiplier folded.
            if (kmods.runeBloodFrenzy && isTribeOf(killer, 'beast', cards)) {
              const lead = boards[killer.side].find((x) => canRally(x));
              if (lead) {
                nextStep(); fireTrigger('runeBloodFrenzy', killer.side);
                for (let k = 0; k < flagCopiesOf(killer.side, 'runeBloodFrenzy'); k++) { if (canRally(lead)) fireFreeRally(lead, killer.side); }
              }
            }
          }
        }
      }
      // PIT LORD (Cascades, 2026-11-29): "After this attacks, deal N damage to all enemies." The swing's clash and
      // its deaths and Slaughters have resolved; a Pit Lord still standing now deals its volley to every living enemy
      // minion, as its own step. Dealt BY the Pit Lord, so it is Demon damage (the `sourcedVolley` shape: hits, then
      // their reactions, then deaths). A Pit Lord the clash felled deals nothing. Gilded doubles the damage.
      // It rides the ONE after-the-swing queue (`afterSwingFrames`, Bloodmoon's): queued behind whatever the
      // swing's own triggers deferred, then the swing's frame is settled here, before an on-kill re-attack or a Bleed
      // (each a new attack) begins.
      if (!attacker.dead && attacker.health > 0) {
        const volley = attacker.effects.find((e) => e.do === AFTER_ATTACK_VOLLEY_EFFECT);
        const amount = volley ? Number(volley.params?.amount ?? 0) * (attacker.golden ? 2 : 1) : 0;
        if (amount > 0 && living(OTHER[attacker.side]).length > 0) {
          afterSwingFrames[afterSwingFrames.length - 1]!.push(() => {
            const foes = living(OTHER[attacker.side]);
            if (!attacker.dead && attacker.health > 0 && foes.length > 0) sourcedVolley(attacker, foes, amount);
          });
        }
      }
      flushAfterSwing(); // "after it attacks": this swing's deferred reactions land now, as one step
      // DECOY (R-DECOY-01): the swing killed the Decoy that stepped in, and the attacker still stands (not risen), so it
      // makes a separate attack at the target it first aimed at, if that one is still on the board and attackable. A
      // Rise that undid the Decoy's death still counts as the kill (the Porkbelly rule). The follow-up is its own attack
      // (its own wind-up, Rally and triggers), one swing, never redirected by another Decoy.
      if (decoyFrom) {
        const back = decoyFrom;
        const decoyKilled = targetWasAlive && (target.dead || target.health <= 0 || risesOf(target) !== targetRises0);
        if (decoyKilled && !attacker.dead && attacker.health > 0 && risesOf(attacker) === risesAtStart
            && !back.dead && back.health > 0 && boards[back.side].includes(back) && !back.keywords.includes('ST') && depth < REATTACK_GUARD) {
          resolveAttack(attacker, defenderSide, depth + 1, back, true);
        }
      }
      // On-kill re-attack (Gnasher) stays keyed to the MAIN target's kill only.
      const killed =
        targetWasAlive &&
        (target.dead || target.health <= 0 || risesOf(target) !== targetRises0);
      if (killed && attacker.reAttackOnKill && !attacker.dead && attacker.health > 0 && depth < REATTACK_GUARD) {
        resolveAttack(attacker, defenderSide, depth + 1);
      }
      // Bleed (Bloodbinder): this swing is one more combat attack — every `everyN`, the armed bleeder(s) fire.
      // Counted after the clash (and any reattack) resolves, so the AoE lands between exchanges, not mid-clash.
      if (bleeders.length > 0) {
        globalAttacks++;
        for (const b of bleeders) if (globalAttacks % b.everyN === 0) procBleed(b);
      }
    }
  }

  // Drain the immediate-attack queue AFTER the current clash's death cascade has fully settled: deferred
  // attack-on-summon tokens (Twilight Whelp's 3/3 Whelps) are placed + announced here and then strike, so the
  // whole summon lands as one discrete beat past the cascade. A placed token queues its own strike as the next
  // item; a Whelp's hit can spawn the enemy's Whelps (a chain), bounded by IMMEDIATE_ATTACK_GUARD. A Whelp with
  // no living foe is skipped (combat may be ending).
  /**
   * Drain the immediate-attack queue.
   *
   * `onlySummons` drains ONLY the deferred SUMMONS, leaving queued strikes by bodies already on the board
   * where they are. The wind-up flush (see `performAttack`) uses it because the owner's ruling is about a
   * summoned body — *"chicken brawl's summoned minion attacks IMMEDIATELY"* — and an `attackNow` on an
   * EXISTING body is a different mechanism whose ordering is tied to its own grant sequence: Solaris Fang's
   * Avenge re-grants a Ward BEFORE each of its two strikes, so draining those early strips the second Ward.
   */
  function flushImmediateAttacks(onlySummons = false, fromSeq = 0): void {
    if (flushingImmediates) return; // already draining — see `flushingImmediates`
    flushingImmediates = true;
    try { drainImmediateAttacks(onlySummons, fromSeq); } finally { flushingImmediates = false; }
  }

  /**
   * TRUE WHILE THE QUEUE IS DRAINING, so a flush cannot nest inside itself.
   *
   * Each queued token is landed and takes its strike INLINE, and that strike runs `performAttack` — which now
   * flushes the queue during its own wind-up (the 2026-09-01 ordering rule). Without this guard the first
   * charger's swing drained the queue mid-wind-up and ran the SECOND charger's entire summon, attack and death
   * before its own damage landed:
   *
   *   summon m3 · attack m3 · summon m4 · attack m4 · dmg m4 · death m4 · dmg m3 · death m3
   *
   * The owner's rule is sequential — *"summons a charging soldier that attacks immediately and settles or
   * dies, then the second is summoned … and attacks immediately, and then settles or dies"* — which is what
   * the outer drain loop already produces on its own. It just has to be left alone to do it.
   */
  let flushingImmediates = false;

  function drainImmediateAttacks(onlySummons: boolean, fromSeq: number): void {
    let guard = 0;
    while (guard++ < IMMEDIATE_ATTACK_GUARD) {
      const at = onlySummons
        ? pendingAttackOnSummon.findIndex((q) => (q.summon || q.interrupts) && q.seq >= fromSeq)
        : (pendingAttackOnSummon.length > 0 ? 0 : -1);
      if (at < 0) break;
      const item = pendingAttackOnSummon.splice(at, 1)[0]!;
      // A deferred summon: land the token NOW (a fresh beat), then take its immediate strike as its own beat
      // right after — so it summons and swings as one discrete unit, past the cascade that queued it. Doing the
      // strike inline (not as a separate queue item) keeps a multi-token Deathrattle sequential: each token
      // summons + strikes before the next lands, so the board-cap "room after the first has attacked" logic
      // (golden Whelp on a near-full board) still holds.
      if (item.summon) {
        const s = item.summon;
        nextStep();
        const m = placeSummon(s.minion, s.side, s.card, s.nearUid, s.grantKeywords, s.golden, true, s.copyStats, s.doubled);
        // Only a body that actually landed strikes — an overflowed summon (full board) returns unplaced.
        if (boards[m.side].includes(m) && !m.dead && m.health > 0 && m.attack > 0 && countLiving(OTHER[m.side]) > 0) {
          nextStep();
          resolveAttack(m, OTHER[m.side], 0);
        }
        continue;
      }
      // Each out-of-turn strike opens a fresh moment: a Solaris shield grant lands here, then performAttack's
      // own entry bump gives the swing itself the next step (grant → strike, two beats, never merged into the
      // death resolution that queued them).
      nextStep();
      const { minion: m, shieldFirst, forcedTarget } = item;
      // Grant a fresh Ward immediately before this strike (Solaris Fang's Avenge). Paired with the strike so a
      // golden Solaris — which queues two — goes in shielded on EACH. Idempotent (no double shield).
      if (shieldFirst && !m.dead && m.health > 0 && !m.divineShield) {
        m.divineShield = true;
        if (!m.keywords.includes('DS')) m.keywords.push('DS');
        emit({ type: 'shieldUp', target: m.uid });
      }
      if (m.dead || m.health <= 0 || m.attack <= 0) continue;
      if (countLiving(OTHER[m.side]) === 0) continue;
      resolveAttack(m, OTHER[m.side], 0, forcedTarget);
    }
  }

  // --- The Reclaimer: a marked player minion is destroyed at the start of combat — its Deathrattle
  //     fires NOW (tokens summon and may overflow a full board) — and the exact body is queued to be
  //     resummoned in its slot the next time the board has room (a friend dies). It does NOT take
  //     priority over its own tokens: they win the immediate scramble, and it reclaims its spot later.
  //     If the board already has room after the Deathrattle, the flush right below brings it back at
  //     once (so on a non-full board it still rejoins before the normal Start of Combat effects). ---
  const socReclaim = (sides: readonly Side[]): void => {
    // ANCIENT OF DEATH × Mimic: "Start of Combat: destroy your left-most Echo minion, and resummon it when you have
    // space." Soren's Reclaim exactly, aimed automatically: the left-most living minion with an Echo is marked, and the
    // loop below does the rest (a minion Reclaim itself already marked is simply Reclaimed once).
    for (const s of sides) {
      if (!modsFor(s).ancientAutoReclaim) continue;
      const echo = boards[s].find((m) => !m.dead && m.health > 0 && m.effects.some(isEchoEffect));
      if (echo) { echo.resummon = true; fireTrigger('ancientAutoReclaim', s); }
    }
    for (const minion of sides.flatMap((s) => [...boards[s]])) {
      if (!minion.resummon || minion.dead || minion.health <= 0) continue;
      // Capture the full combat state for an exact copy (`exactCopyBody`, shared with Rune of the Crucible).
      // `sourceUid` rides along so the copy's carry-backs (Kennelmaster's Avenge, Engraved permaGain, Sergeant's
      // accrual, Tara's tally) still reach the originating run card — duplicate-safe at settle: the set-style
      // channels take the copy's (later) entry, and the add-style ones are empty on the SC-destroyed original. The
      // copy's Deathrattle re-arms on the new body — a re-proc is intended (owner ruling 2026-07-03), the same rule
      // as every resummon.
      const copyBody = exactCopyBody(minion);
      const copyBoard = copyBody.board;
      minion.rebornAvailable = false; // force a true death (skip Reborn) so the Deathrattle fires
      // ANCIENTS × Soren (the side's own mods; absent = Reclaim exactly as before).
      const rc = modsFor(minion.side).ancientReclaim;
      reclaimEchoUid = rc?.echoExtra ? minion.uid : undefined; // DEATH: this destroy's Echo fires extra times
      try { killOrReborn(minion); } finally { reclaimEchoUid = undefined; } // tokens summon now and may overflow the board
      const reclaim = rc && (rc.gain || rc.bonds) ? { gain: rc.gain, bonds: rc.bonds, label: rc.label } : undefined;
      // Pushed straight onto the space queue (no flush yet): every marked body is destroyed first, then the flush below.
      const anchor = minion, rside = minion.side;
      spaceQueue.push({ side: rside, land: () => { landResummon(anchor, copyBoard, rside, reclaim, copyBody.live); } });
      // TIME: "Reclaim summons twice". The extra copy is the same body again, but WITHOUT the run card's `sourceUid`, so
      // its carry-backs (an Engraved gain, a tally) never reach the run card twice; the first copy keeps that link.
      if ((rc?.copies ?? 1) > 1) ancientProc(rside); // SOREN × TIME fires: one per Reclaim (R-FX-ANCIENT-PROC-01)
      for (let k = 1; k < (rc?.copies ?? 1); k++) {
        const extra: BoardMinion = { ...copyBoard, keywords: [...(copyBoard.keywords ?? [])], sourceUid: undefined };
        spaceQueue.push({ side: rside, land: () => { landResummon(anchor, extra, rside, reclaim, copyBody.live); } });
      }
    }
    flushSpaceQueue(); // non-full board → the original rejoins immediately; full board → it waits
  };
  // ── SET 3 UNDEAD RUNES (owner review 2026-11-23) — the combat halves ─────────────────────────────────────────────────
  // Declared BEFORE the first Start of Combat pass, so a Start-of-Combat Rise, death or Overflow already hears them.
  // Every handler reads the side's OWN mods (R-SYMMETRY-01) and scales by its copy count (`flagCopiesOf`). Their state
  // is declared up top (beside `pendingHandSummon`); the Shop halves live in packages/sim/src/set3UndeadRunes.ts, the
  // numbers in core/src/set3UndeadRunes.ts. Bone Pile / Night Watch run in `runRuneStartOfCombat`; Undying Legion is an
  // Avenge rune beside Goleming.
  /** RANK AND FILE: a friendly Footman / Spear Warden arriving (a summon, a Rise / Rebirth return) has Taunt. */
  function rankAndFileTaunt(minion: Minion): void {
    if (!modsFor(minion.side).runeRankAndFile || !rankAndFileTaunts(minion.cardId) || minion.keywords.includes('T')) return;
    minion.keywords.push('T');
  }
  /** REQUIEM: the side's Undead Aura just rose (either Aura verb). While the turn's budget lasts (`requiemLeft`, what
   *  the Shop left of the cap), the living friendly Undead gain +1/+1 per copy, PERMANENTLY (`permaGain`, carried back
   *  at settle like Rosey's Garden). On its own beat. A plain buff, never an Aura rise, so it cannot re-trigger. */
  function requiemCombat(side: Side): void {
    const m = modsFor(side);
    if (!m.runeRequiem || (!s1Rune(side, 'runeRequiem') && requiemPaid[side] >= (m.requiemLeft ?? SET3_UNDEAD_RUNES.requiemPerTurn))) return; // Season 1: no cap
    requiemPaid[side] += 1;
    const n = flagCopiesOf(side, 'runeRequiem');
    const a = SET3_UNDEAD_RUNES.requiem.attack * n;
    const h = SET3_UNDEAD_RUNES.requiem.health * n;
    nextStep();
    fireTrigger('runeRequiem', side);
    for (const u of living(side)) {
      if (!isUndeadMinion(u)) continue;
      ctx.buffForGood(u, a, h, 'Requiem'); // booked home under its giver's own name (R-PERMA-LABEL-01)
    }
  }
  bus.on('onRise', (payload) => {
    const { minion, side } = payload as { minion: Minion; side: Side };
    // SECOND BURIAL: this body has now Risen, so its next death (any death) is the one the rune hears.
    secondBurialRose.add(minion.uid);
    // GRAVE TITHE: the side's 3rd Rise this fight banks 2 Gold next turn, per copy, once per combat (`===`). Shown on
    // the Rise that paid it (`grantBonusGold` logs the replay's Gold beat).
    graveTitheRises[side] += 1;
    if (modsFor(side).runeGraveTithe && s1Rune(side, 'runeGraveTithe')) { // Season 1: every Rise banks 1 Gold next turn
      nextStep();
      fireTrigger('runeGraveTithe', side);
      ctx.grantBonusGold(SEASON1_RUNES.graveTitheGold * flagCopiesOf(side, 'runeGraveTithe'), side, minion.uid);
    } else if (modsFor(side).runeGraveTithe && graveTitheRises[side] === SET3_UNDEAD_RUNES.graveTitheRises) {
      nextStep();
      fireTrigger('runeGraveTithe', side);
      ctx.grantBonusGold(SET3_UNDEAD_RUNES.graveTitheGold * flagCopiesOf(side, 'runeGraveTithe'), side, minion.uid);
    }
  });
  bus.on('avenge', (payload) => {
    // SECOND BURIAL: a friendly body that already Rose this fight dies (a true death or another Rise death): a Skeleton
    // with its Attack (the Anvilshade `attackFloor`: the token's Attack is raised to the body's, Auras on top), beside
    // it, per copy held. A plain summon: a full board overflows it.
    const { side, victim } = payload as { side: Side; victim?: Minion };
    if (!victim || !modsFor(side).runeSecondBurial || !secondBurialRose.has(victim.uid)) return;
    const skel = cards[SKELETON_TOKEN_ID];
    if (!skel) return;
    nextStep();
    fireTrigger('runeSecondBurial', side);
    for (let k = 0; k < flagCopiesOf(side, 'runeSecondBurial'); k++) {
      summonMinion(side, skel, victim.uid, undefined, false, false, undefined, false, victim.attack);
    }
  });
  bus.on('summonOverflow', (payload) => {
    // DEAD WEIGHT: every friendly Overflow raises the side's Undead Aura +2 Attack per copy (the Lantern channel: the
    // living Undead feel it now and it carries home, R-AURA-02). Raising the Aura is not a summon: it cannot loop.
    const { side } = payload as { side: Side };
    if (!modsFor(side).runeDeadWeight) return;
    nextStep();
    fireTrigger('runeDeadWeight', side);
    raiseUndeadAura(side, SET3_UNDEAD_RUNES.deadWeightAttack * flagCopiesOf(side, 'runeDeadWeight'), 'Dead Weight');
  });
  // ── SET 2 RUNES, BASIC TRIBAL (owner review 2026-11-12) — the combat halves ─────────────────────────────────────────
  // Declared BEFORE the first Start of Combat pass (socReclaim below) so a Start-of-Combat summon, kill or death already
  // hears them. Every handler reads the side's OWN mods (R-SYMMETRY-01) and scales by its copy count (`flagCopiesOf`).
  // The Shop halves live in packages/sim/src/set2RunesBasicTribal.ts; the numbers in core/src/set2TribalRunes.ts.
  const trophyHunterPaid: Record<Side, number> = sideReset(() => ({ player: 0, enemy: 0 }));
  const lastHowlUsed: Record<Side, boolean> = sideReset(() => ({ player: false, enemy: false }));
  /** The Echoes a Last Howl resummon carries beyond its printed ones (a grafted Echo), set around its `summonMinion`. */
  let lastHowlCarry: { cardId: string; effects: EffectDef[] } | null = null;
  /** Imp Legion's graft on a summoned Imp (idempotent by factory), and Last Howl's carried Echoes on its resummon. */
  function set2TribalGraft(minion: Minion, card: CardDef, side: Side): void {
    if (modsFor(side).runeImpLegion && card.imp && !minion.effects.some((e) => e.do === 'deathrattleDamageLowestEnemy')) {
      minion.effects = [...minion.effects, { on: 'onDeath', do: 'deathrattleDamageLowestEnemy', params: { amount: SET2_TRIBAL_RUNES.impLegionDamage, hits: flagCopiesOf(side, 'runeImpLegion'), fixed: true } }];
    }
    if (lastHowlCarry && lastHowlCarry.cardId === card.id) {
      const extra = lastHowlCarry.effects.filter((e) => !minion.effects.some((x) => x.do === e.do));
      if (extra.length > 0) minion.effects = [...minion.effects, ...extra];
    }
  }
  /** PITCHFORKS: "Imps deal 3 damage to 2 enemies when summoned." Every friendly Imp arrival (a token, a Rise return, a
   *  resummon: the summon-entry chokepoint), per copy held: 2 DIFFERENT random living enemies, picked up front, each hit
   *  by the Imp. DEMON DAMAGE (owner 2026-11-13): one copy's throw is a `sourcedVolley` (the Fel Spikes spray rule:
   *  both hits land, one Demon-damage reaction per landed hit, then the deaths, the Imp credited). No enemy: nothing. */
  function pitchforksOnSummon(minion: Minion, side: Side): void {
    if (!modsFor(side).runePitchforks || minion.side !== side || minion.dead || !cards[minion.cardId]?.imp) return;
    const foe: Side = side === 'player' ? 'enemy' : 'player';
    for (let k = 0; k < flagCopiesOf(side, 'runePitchforks'); k++) {
      const pool = living(foe);
      if (pool.length === 0) return;
      const picks: Minion[] = [];
      for (let i = 0; i < SET2_TRIBAL_RUNES.pitchforksTargets && pool.length > 0; i++) picks.push(pool.splice(rng.int(pool.length), 1)[0]!);
      nextStep();
      fireTrigger('runePitchforks', side, minion.uid);
      sourcedVolley(minion, picks.filter((t) => !t.dead && t.health > 0), SET2_TRIBAL_RUNES.pitchforksDamage, 'rune_pitchforks');
    }
  }
  /** BLOODSCENT + TROPHY HUNTER: `killer` (an attacker) just killed an opponent's minion (a Slaughter, the Rune of the
   *  Trophy reading of "kills"). Bloodscent: the killing Beast gains +4/+4 per copy, PERMANENTLY (`permaGain`) — a killer
   *  that died in the same clash too (R-SLAUGHTER-MUTUAL-01): the dead body's run card keeps the gain.
   *  Trophy Hunter: 1 Gold next turn per copy, the first 3 kills each combat (the side's own cap). */
  function set2TribalOnKill(killer: Minion): void {
    const side = killer.side;
    const m = modsFor(side);
    if (!(m.runeBloodscent || m.runeTrophyHunter) || !isTribeOf(killer, 'beast', cards)) return;
    if (m.runeBloodscent) {
      const n = flagCopiesOf(side, 'runeBloodscent');
      const a = SET2_TRIBAL_RUNES.bloodscent.attack * n, h = SET2_TRIBAL_RUNES.bloodscent.health * n;
      nextStep();
      fireTrigger('runeBloodscent', side);
      ctx.buffForGood(killer, a, h, 'Bloodscent'); // booked home under its giver's own name (R-PERMA-LABEL-01)
    }
    if (m.runeTrophyHunter && trophyHunterPaid[side] < SET2_TRIBAL_RUNES.trophyHunterPerCombat) {
      trophyHunterPaid[side] += 1;
      fireTrigger('runeTrophyHunter', side);
      ctx.grantBonusGold(SET2_TRIBAL_RUNES.trophyHunterGold * flagCopiesOf(side, 'runeTrophyHunter'), side, killer.uid);
    }
  }
  /** FLAMEKEEPER: one Dragonflame repetition resolved on `side` (`castInCombat`'s per-cast hook, any caster): the side's
   *  living Dragons gain +2/+2 per copy, PERMANENTLY. No Dragon: nothing. */
  function flamekeeperCombat(side: Side, spellId: string): void {
    if (spellId !== DRAGONFLAME_ID || !modsFor(side).runeFlamekeeper) return;
    const dragons = living(side).filter((d) => isTribeOf(d, 'dragon', cards));
    if (dragons.length === 0) return;
    const n = flagCopiesOf(side, 'runeFlamekeeper');
    const a = SET2_TRIBAL_RUNES.flamekeeper.attack * n, h = SET2_TRIBAL_RUNES.flamekeeper.health * n;
    fireTrigger('runeFlamekeeper', side);
    for (const d of dragons) {
      ctx.buffForGood(d, a, h, 'Flamekeeper'); // booked home under its giver's own name (R-PERMA-LABEL-01)
    }
  }
  /** RUNE OF SEQUENCING: one combat cast resolved on `side` (`castInCombat`'s per-cast hook, any caster, every spell kind
   *  it names). The run's ONE sequence advances through core's `advanceSequence` (the Shop calls the same rule); the
   *  third different spell sends a copy of the FIRST to the hand right now (one per copy held, a live `toHand`; settle
   *  lands it under the normal hand cap). Every change is announced (`runeSequence`) so the rune's text and meter tick
   *  on this beat, and rides `shoutCarry` home. */
  function sequencingCombat(side: Side, spellId: string): void {
    if (!modsFor(side).runeSequencing) return;
    const step = advanceSequence(runeSeq[side], cards[spellId]);
    if (!step) return;
    runeSeq[side] = step.seq;
    if (step.pay && cards[step.pay]) {
      fireTrigger('runeSequencing', side);
      for (let k = 0; k < flagCopiesOf(side, 'runeSequencing'); k++) {
        const uid = recordHandGrant(side, step.pay);
        emit({ type: 'toHand', cardId: step.pay, side, ...(uid ? { uid } : {}) });
      }
    }
    shoutCarry[side].runeSequence = [...step.seq];
    emit({ type: 'runeSequence', side, seq: [...step.seq] });
  }
  /** WIZENED GEMS: one Shop spell cast on `side` in combat. Counts on the run's ONE meter; the third pays right then: the
   *  side's Rubies +1/+1 (live, carried home) and a Ruby to hand, both once per copy held. A cast its own payout sets off
   *  (a watcher on the Ruby it hands over casting a Shop spell) does not count, so it can never feed itself. The silent `shopSpellTally`
   *  marker carries the new count, so the rune's x/3 ticks on this beat (R-REALTIME-01). False = not counted. */
  function wizenedGemsCombat(side: Side): boolean {
    if (!modsFor(side).runeWizenedGems || wizenedPaying) return false;
    const step = advanceWizenedGems(wizenedTick[side], 1);
    wizenedTick[side] = step.tick;
    shoutCarry[side].wizenedGemsTick = step.tick;
    emit({ type: 'shopSpellTally', side, count: shopSpellsLive[side], wizened: step.tick });
    if (step.trips <= 0) return true;
    const n = step.trips * flagCopiesOf(side, 'runeWizenedGems');
    fireTrigger('runeWizenedGems', side);
    wizenedPaying = true;
    try {
      ctx.gainRubyBonus(WIZENED_GEMS.attack * n, WIZENED_GEMS.health * n, side, undefined);
      ctx.grantRubies(n, side, undefined);
    } finally { wizenedPaying = false; }
    return true;
  }
  // LAST HOWL + RUBY DUST hear a friendly death on the `avenge` broadcast: it goes out once per friendly death (a Rise death
  // included), AFTER the body's own Echo and its re-fires, so the Echo's summons take the room first (the 2026-09-18
  // room ruling) and a Ruby the Echo cast is already on the board.
  if (playerState.questMods.runeLastHowl || enemyState.questMods.runeLastHowl || playerState.questMods.runeRubyDust || enemyState.questMods.runeRubyDust
      || reserveHas((m) => !!m.runeLastHowl || !!m.runeRubyDust)) {
    bus.on('avenge', (payload) => {
      const { side, victim } = payload as { side: Side; victim?: Minion };
      if (!victim || victim.side !== side) return;
      const m = modsFor(side);
      // LAST HOWL: the FIRST friendly Beast with an Echo to die this combat returns as its base card (gilded = doubled
      // base), its printed Echo plus any grafted one intact. One body per copy held (the Second Litter precedent).
      if (m.runeLastHowl && !lastHowlUsed[side] && isTribeOf(victim, 'beast', cards) && victim.effects.some(isEchoEffect)) {
        const def = cards[victim.cardId];
        if (def) {
          lastHowlUsed[side] = true;
          nextStep();
          fireTrigger('runeLastHowl', side);
          lastHowlCarry = { cardId: def.id, effects: victim.effects.filter((e) => isEchoEffect(e) && !def.effects.includes(e)) };
          try {
            for (let k = 0; k < flagCopiesOf(side, 'runeLastHowl'); k++) summonMinion(side, def, victim.uid, undefined, !!victim.golden);
          } finally { lastHowlCarry = null; }
        }
      }
      // RUBY DUST: a friendly minion carrying Rubies (its Shop Rubies or this fight's) died: a PERMANENT Ruby on a random
      // living friendly Kobold, per copy (each a fresh pick). No Kobold left: nothing.
      if (m.runeRubyDust) {
        const shopRuby = victim.buffs?.find((b) => b.source === 'Ruby');
        const hadRubies = (!!shopRuby && (shopRuby.attack > 0 || shopRuby.health > 0)) || (!!victim.rubyGain && (victim.rubyGain.attack > 0 || victim.rubyGain.health > 0));
        if (hadRubies && living(side).some((k) => isTribeOf(k, 'kobold', cards))) {
          nextStep();
          fireTrigger('runeRubyDust', side);
          for (let k = 0; k < flagCopiesOf(side, 'runeRubyDust'); k++) rubyOnRandomKobolds(side, 1, true);
        }
      }
    });
  }
  socReclaim(SIDES);

  // --- CLOSED CASKET (spell): a marked body is DESTROYED at the start of combat (owner ruling 2026-08-15).
  //     Deliberately a REAL death through the normal kill path rather than a bespoke "fire its Echo" hook:
  //     everything that keys off a death comes along for free — its Echo, Avenge counters, friend-death
  //     watchers, the Deathrattle tally, Rune of the Burrow, and so on. Reborn is NOT suppressed here (unlike
  //     The Reclaimer above, which forces a true death because it resummons the body itself): "destroy" should
  //     behave like any other destruction, so a Rise body dies, pays its Echo, and returns. ---
  const socCasket = (sides: readonly Side[]): void => {
    for (const minion of sides.flatMap((s) => [...boards[s]])) {
      if (!minion.closedCasket || minion.dead || minion.health <= 0) continue;
      minion.closedCasket = false; // one-shot, spent as it fires
      nextStep();
      emit({ type: 'sc', source: minion.uid, text: `${minion.name}'s casket closes` });
      killOrReborn(minion);
    }
  };
  socCasket(SIDES);

  // --- Start of Combat: player minions left→right first (A.3 step 1), then the enemy's (owner ruling
  //     2026-07-03: a captured board's Start-of-Combat effects are live, not inert — an enemy Taurus
  //     engraves its line too). Effects reading the player's RUN state (Abhorrent Horror's consumed-Fodder
  //     tally) side-gate themselves, since an enemy snapshot carries no run state. ---
  // Blood Trail: mark each holding side's leftmost living minion — its kills this fight conjure a random Beast (above).
  const socRunLevel = (sides: readonly Side[]): void => {
    for (const s of sides) if (modsFor(s).bloodTrail) bloodTrailMinion[s] = boards[s].find((m) => !m.dead && m.health > 0);
    // Run-level SoC quest/rune grants, PER SIDE (a served enemy runs its own): Rulebreaker's Crown, Umbral Energy,
    // Contract Rewrite. Enemy values come from the captured mods / scalers.
    for (const scSide of sides) {
      const smods = modsFor(scSide);
      // ANCIENT OF TIME (proof of concept, owner 2026-09-25): the right-most living minion becomes GILDED for this
      // fight — golden flag (so its effects double, as any gilded body's do) plus its printed stats again (the gild's
      // doubled base, as `gildMinion` does in the Shop). The combat body only: the run card is never touched, so the
      // gild reverts after the fight. First in the Start-of-Combat pass so its own Start of Combat fires gilded.
      if (smods.ancientTimeGild) {
        const tail = [...boards[scSide]].reverse().find((m) => !m.dead && m.health > 0);
        if (tail && !tail.golden && canBeGilded(cards[tail.cardId])) {
          const def = cards[tail.cardId];
          nextStep();
          ancientProc(scSide); // INDY × TIME fires (R-FX-ANCIENT-PROC-01)
          tail.golden = true;
          emit({ type: 'ascend', target: tail.uid, into: tail.cardId, gild: true });
          // An ENGRAVED body keeps the Gilded status after combat (the owner's Engraved ruling for Cindy × War, mirrored
          // here, R-ANCFIX-05): the doubled stats come home through the Engraved rule (`kept`) and its run uid rides
          // `ancientGildKept`, so settle keeps the flag too.
          const own = gildEnchantGain(def, ctx.cardBuffOf?.(tail.cardId, scSide)); // a Spear Warden's death bonus doubles too
          const kept = def && (def.attack > 0 || def.health > 0) ? ctx.buff(tail, def.attack + own.attack, def.health + own.health, smods.ancientTimeGild.label).kept : false;
          if ((kept || tail.keywords.includes('EG') || !!tail.auraEngraved) && tail.sourceUid) gildKeptLog[scSide].push(tail.sourceUid);
          goldenHandshakeCombat(tail); // Golden Handshake (Set 2 batch): a combat Gild
        }
      }
      // CINDY × ANCIENT OF WAR (Duos only, owner 2026-11-14, R-ANCCINDY-03): "Start of Combat: your left-most minion is
      // Gilded." The Time gild's shape on the LEFT-most living minion, for the fight only, "unless that minion is
      // Engraved, in which case it keeps the Gilded status after combat": an Engraved body keeps the doubled stats
      // through the Engraved rule (`kept`) and its run uid comes home in `ancientGildKept`, so settle keeps it Gilded.
      if (smods.ancientSocGildLeftmost) {
        const head = boards[scSide].find((m) => !m.dead && m.health > 0);
        if (head && !head.golden && canBeGilded(cards[head.cardId])) {
          const def = cards[head.cardId];
          nextStep();
          ancientProc(scSide); // CINDY × WAR fires (R-FX-ANCIENT-PROC-01)
          head.golden = true;
          emit({ type: 'ascend', target: head.uid, into: head.cardId, gild: true });
          const own = gildEnchantGain(def, ctx.cardBuffOf?.(head.cardId, scSide)); // a Spear Warden's death bonus doubles too
          const kept = def && (def.attack > 0 || def.health > 0) ? ctx.buff(head, def.attack + own.attack, def.health + own.health, smods.ancientSocGildLeftmost.label).kept : false;
          if ((kept || head.keywords.includes('EG') || !!head.auraEngraved) && head.sourceUid) gildKeptLog[scSide].push(head.sourceUid);
          goldenHandshakeCombat(head); // Golden Handshake (Set 2 batch): a combat Gild
        }
      }
      // ANCIENT OF WAR × Xerox (owner 2026-10-02): "Start of Combat: Summon a copy of your highest health minion." An exact
      // copy (the Mirror March `copyStats` path + its keywords) of the highest-Health living minion (ties: the left-most),
      // beside it. Owner 2026-11-16: "when you have space": a full board waits in the shared space queue for the first
      // open slot (R-SPACE-PENDING-01), Brackus x War's shape (`landSummitCopy`).
      if (smods.ancientXeroxSoc) {
        const src = xeroxTop(scSide, 'health');
        if (src) {
          nextStep();
          ancientProc(scSide); // XEROX × WAR fires (R-FX-ANCIENT-PROC-01)
          emit({ type: 'sc', source: src.uid, text: `${smods.ancientXeroxSoc.label}: a copy of ${src.name}` });
          if (occupied(scSide) < 7) xeroxCopy(scSide, src);
          else {
            const kws = src.keywords.filter((k) => k !== 'DS' && k !== 'RW' && ((k !== 'R' && k !== 'RB') || !!src.rebornAvailable));
            const stats = { attack: src.attack, health: src.health, maxHealth: src.maxHealth, divineShield: src.divineShield, rebornAvailable: src.rebornAvailable };
            spaceQueue.push({ side: scSide, land: () => landSummitCopy(scSide, src, kws, stats) });
          }
        }
      }
      // ANCIENT OF WAR × Braum (owner 2026-10-06): "Start of Combat: Give your minions +8/+8 for every Gilded minion you've
      // played this game." The grant arrives pre-multiplied; every living friendly minion gains it, a combat buff.
      const socAll = smods.ancientSocBuffAll;
      if (socAll && (socAll.attack > 0 || socAll.health > 0)) {
        // FLINT × WAR (owner 2026-11-10) narrows it to one type: "give your Dwarves +1/+1 for each Dwarf bought this game".
        const band = boards[scSide].filter((m) => !m.dead && m.health > 0 && (!socAll.tribe || isTribeOf(m, socAll.tribe, cards)));
        if (band.length > 0) {
          nextStep();
          ancientProc(scSide); // Braum / Flint × War (every `ancientSocBuffAll` source) fired (R-FX-ANCIENT-PROC-01)
          for (const m of band) {
            // BRAUM × WAR (ancient pass 1): a permanent grant rides home (`permaGain`; an Engraved body already kept it).
            if (socAll.permanent) ctx.buffForGood(m, socAll.attack, socAll.health, socAll.label);
            else ctx.buff(m, socAll.attack, socAll.health, socAll.label);
          }
        }
      }
      // ANCIENT OF BONDS × Braum (ancient pass 1, owner 2026-11-16): "Start of Combat, triple your Neutral minions' stats."
      // Every living friendly minion with no type gains twice its current Attack and Health (so it ends at triple), a
      // combat buff. An All-types body is every type, so it is not Neutral.
      if (smods.ancientTripleNeutrals) {
        const band = boards[scSide].filter((m) => !m.dead && m.health > 0 && isTribeOf(m, 'neutral', cards) && !m.tribe2 && !m.universalTribe && !cards[m.cardId]?.universalTribe);
        if (band.length > 0) {
          nextStep();
          emit({ type: 'sc', source: band[0]!.uid, text: `${smods.ancientTripleNeutrals.label}: Neutral minions triple their stats`, side: scSide, heroPower: true });
          ancientProc(scSide); // Braum × Bonds fired (R-FX-ANCIENT-PROC-01)
          const before = band.map((m) => ({ m, a: Math.max(0, m.attack), h: Math.max(0, m.health) }));
          for (const { m, a, h } of before) if (a > 0 || h > 0) ctx.buff(m, a * 2, h * 2, smods.ancientTripleNeutrals.label);
        }
      }
      // ANCIENT OF WAR × Magician (Duos only, owner 2026-11-10): "Start of Combat: A minion that both you and your
      // teammate control copies of gain each others stats." A tag-team fight's OPENING only (the first board is
      // fighting, its teammate's board is the waiting reserve), whichever of the two carries it, so both copies gain
      // whoever fights first. For every card both boards hold: the left-most copy on each gains the other's Attack and
      // Health, every stat read before any gain. The fighting body: a combat buff (`ctx.buff`); the reserve: on its
      // per-fight locked copy, so it steps in that much bigger (Pep Talk's rule). The run boards never see it.
      const mateRes = activeMember[scSide] === 0 ? reserveOf[scSide] : undefined;
      const mateSwap = mateRes ? smods.ancientMateSwap ?? mateRes.state.questMods?.ancientMateSwap : undefined;
      if (mateRes && mateSwap) {
        const pairs: { mine: Minion; at: number; mineA: number; mineH: number; mateA: number; mateH: number }[] = [];
        const seen = new Set<string>();
        for (const m of boards[scSide]) {
          if (m.dead || m.health <= 0 || seen.has(m.cardId)) continue;
          const at = mateRes.board.findIndex((b) => b.cardId === m.cardId);
          if (at < 0) continue;
          seen.add(m.cardId);
          const b = mateRes.board[at]!;
          pairs.push({ mine: m, at, mineA: Math.max(0, m.attack), mineH: Math.max(0, m.health), mateA: Math.max(0, b.attack), mateH: Math.max(0, b.health) });
        }
        if (pairs.length > 0) {
          nextStep();
          ancientProc(scSide); // MAGICIAN × WAR fires, whichever board of the team carries it (R-FX-ANCIENT-PROC-01)
          const board = [...mateRes.board];
          for (const p of pairs) {
            ctx.buff(p.mine, p.mateA, p.mateH, mateSwap.label);
            const b = board[p.at]!;
            board[p.at] = { ...b, attack: b.attack + p.mineA, health: b.health + p.mineH };
          }
          reserveOf[scSide] = { ...mateRes, board };
        }
      }
      // CINDARA × TIME (owner 2026-12-05): "Start of Combat: Trigger Hoard." One full Hoard fire (Genesis counts it).
      if (smods.ancientHoard?.soc && smods.hoard) {
        ancientProc(scSide);
        hoardFire(scSide);
      }
      // ANCIENT OF GENESIS × Gorun (owner 2026-11-10): "Start of Combat: Your two left-most minions gain Ward and Flurry."
      // For that combat (the combat bodies only).
      const swf = smods.ancientSocWardFlurry;
      if (swf) {
        const front = boards[scSide].filter((m) => !m.dead && m.health > 0).slice(0, Math.max(0, swf.count));
        if (front.length > 0) {
          nextStep();
          ancientProc(scSide); // GORUN × GENESIS fires (R-FX-ANCIENT-PROC-01)
          for (const m of front) {
            if (!m.keywords.includes('W')) { m.keywords.push('W'); emit({ type: 'keyword', target: m.uid, keyword: 'W' }); }
            if (!m.divineShield) {
              m.divineShield = true;
              if (!m.keywords.includes('DS')) m.keywords.push('DS');
              emit({ type: 'shieldUp', target: m.uid });
            }
          }
        }
      }
      // ANCIENT OF WAR × Midas (owner 2026-11-18, replacing the 2026-11-16 "2 per Gilded enemy minion"): "Start of Combat:
      // give a friendly minion Ward for every Gilded minion you control." One Ward for each living Gilded body on THIS
      // side's own board (board only, never hand), each to a distinct random living friendly body without Ward, for that
      // combat. More Gilded bodies than open bodies: the rest fizzle. Everyone already Warded: nothing. (A snapshot
      // recorded under the old rule may still carry `per`: it is ignored, so both sides always fight by the current text.)
      const mw = smods.ancientMidasWard;
      if (mw) {
        let n = boards[scSide].filter((m) => !m.dead && m.health > 0 && m.golden).length;
        const open = boards[scSide].filter((m) => !m.dead && m.health > 0 && !m.divineShield);
        if (n > 0 && open.length > 0) {
          const draw = grantRngFor(scSide);
          nextStep();
          emit({ type: 'sc', source: open[0]!.uid, text: `${mw.label}: Ward`, side: scSide, heroPower: true });
          ancientProc(scSide); // MIDAS × WAR fires (R-FX-ANCIENT-PROC-01)
          while (n > 0 && open.length > 0) {
            const m = open.splice(draw.int(open.length), 1)[0]!;
            m.divineShield = true;
            if (!m.keywords.includes('DS')) m.keywords.push('DS');
            emit({ type: 'shieldUp', target: m.uid });
            n--;
          }
        }
      }
      // ROSSLER × ANCIENT OF WAR (owner 2026-12-03): "Start of Combat: Your left-most minion gains Immune while attacking.
      // (Twice per combat)". Bounty Bot's immunity: `charges` swings that take no retaliation, on the left-most living body.
      const rim = smods.ancientRosslerImmune;
      if (rim) {
        const lead = boards[scSide].find((m) => !m.dead && m.health > 0);
        if (lead) {
          nextStep();
          ancientProc(scSide); // ROSSLER × WAR fires (R-FX-ANCIENT-PROC-01)
          emit({ type: 'sc', source: lead.uid, text: `${rim.label}: Immune while attacking`, side: scSide, heroPower: true });
          lead.attackImmuneLeft = (lead.attackImmuneLeft ?? 0) + Math.max(0, rim.charges);
        }
      }
      // ROSSLER × ANCIENT OF BONDS (owner 2026-12-03): "Start of Combat: Destroy your lowest health minion and grant its
      // stats to 2 friendly minions." The lowest-Health living body (ties: the left-most) is destroyed through the real kill
      // path (its Echo, Avenge counters and death watchers all hear it); `recipients` random OTHER living bodies each gain
      // the Attack and Health it had, a combat buff. A lone minion has nobody to receive, so nothing is destroyed.
      const rb = smods.ancientRosslerBonds;
      if (rb) {
        const alive = boards[scSide].filter((m) => !m.dead && m.health > 0);
        if (alive.length >= 2) {
          const victim = alive.reduce((lo, m) => (m.health < lo.health ? m : lo));
          const gainA = Math.max(0, victim.attack), gainH = Math.max(0, victim.health);
          const others = alive.filter((m) => m !== victim);
          const draw = grantRngFor(scSide);
          const heirs: Minion[] = [];
          while (heirs.length < Math.max(0, rb.recipients) && others.length > 0) heirs.push(others.splice(draw.int(others.length), 1)[0]!);
          nextStep();
          ancientProc(scSide); // ROSSLER × BONDS fires (R-FX-ANCIENT-PROC-01)
          emit({ type: 'sc', source: victim.uid, text: `${rb.label}: ${victim.name} gives its stats`, side: scSide, heroPower: true });
          killOrReborn(victim);
          for (const h of heirs) if (!h.dead && h.health > 0 && (gainA > 0 || gainH > 0)) ctx.buff(h, gainA, gainH, rb.label);
        }
      }
      // ANCIENT OF TIME × Gorun (owner 2026-11-10): "Start of Combat: each of your minions gains Blade Mastery once." The
      // current grant, on every living friendly minion; no attack is counted, so the grant itself does not step up.
      const sb = smods.ancientSocBlade;
      if (sb && smods.bladeMastery) {
        const band = boards[scSide].filter((m) => !m.dead && m.health > 0);
        if (band.length > 0) {
          const grant = bladeGrantOf(scSide);
          nextStep();
          ancientProc(scSide); // GORUN × TIME fires (R-FX-ANCIENT-PROC-01)
          for (const m of band) ctx.buff(m, grant, 0, 'Blade Mastery');
        }
      }
      // ANCIENT OF WAR × Drakko (owner 2026-10-09): "Start of Combat: Give a minion +1/+1. Repeat for every Shout triggered
      // this turn." The repeat-vs-lump rule: the base step plus one repeat per Shout, EACH its own beat, each a random
      // living friendly minion (re-drawn per step).
      const srb = smods.ancientSocRandomBuffs;
      if (srb && (srb.attack > 0 || srb.health > 0)) {
        const draw = grantRngFor(scSide);
        for (let r = 0; r < srb.reps; r++) {
          const band = boards[scSide].filter((m) => !m.dead && m.health > 0);
          if (band.length === 0) break;
          nextStep();
          if (r === 0) ancientProc(scSide); // DRAKKO × WAR fires: one Start of Combat fire, its repeats are its magnitude (R-FX-ANCIENT-PROC-01)
          ctx.buff(band[draw.int(band.length)]!, srb.attack, srb.health, srb.label);
        }
      }
      // ANCIENT OF TIME × Flash (owner 2026-10-09): "Start of Combat: get a copy of a random enemy minion." A random living
      // enemy body, to hand right now (a live `toHand`; Bonds makes it exact).
      if (smods.ancientFlash?.soc) {
        const foe: Side = scSide === 'player' ? 'enemy' : 'player';
        const band = boards[foe].filter((m) => !m.dead && m.health > 0);
        if (band.length > 0) {
          const pick = band[grantRngFor(scSide).int(band.length)]!;
          nextStep();
          emit({ type: 'sc', source: pick.uid, text: `${smods.ancientFlash.label}: a copy of ${pick.name}`, side: scSide, heroPower: true });
          flashToHand(scSide, flashBodyOf(pick), pick.uid);
        }
      }
      // ANCIENT OF WAR × Brackus (owner 2026-10-06): "Start of Combat: When you have space, summon a copy of your Tier 7
      // minion." The left-most living Tier 7; an exact copy (`xeroxCopy`) right now when there is room, else it waits in
      // the shared space queue for the first open slot (R-SPACE-PENDING-01).
      if (smods.ancientSummitCopy) {
        const src = boards[scSide].find((m) => !m.dead && m.health > 0 && cards[m.cardId]?.tier === 7 && !cards[m.cardId]?.spell);
        if (src) {
          nextStep();
          emit({ type: 'sc', source: src.uid, text: `${smods.ancientSummitCopy.label}: a copy of ${src.name}` });
          ancientProc(scSide); // Brackus × War fired (R-FX-ANCIENT-PROC-01)
          // BRACKUS × WAR (ancient pass 1): "and get one too": a plain copy to hand, live (a full hand gets none at settle).
          if (smods.ancientSummitCopy.toHand) ctx.grantToHand(src.cardId, scSide, src.uid);
          if (occupied(scSide) < 7) xeroxCopy(scSide, src);
          else {
            const kws = src.keywords.filter((k) => k !== 'DS' && k !== 'RW' && ((k !== 'R' && k !== 'RB') || !!src.rebornAvailable));
            const stats = { attack: src.attack, health: src.health, maxHealth: src.maxHealth, divineShield: src.divineShield, rebornAvailable: src.rebornAvailable };
            spaceQueue.push({ side: scSide, land: () => landSummitCopy(scSide, src, kws, stats) });
          }
        }
      }
      // ANCIENT OF TIME × the Auctioneer (owner 2026-09-26): "Start of Combat: trigger your left-most and right-most
      // Shouts. If you have only one Shout, trigger it once." The two edges are read once, up front; each fires through
      // the shared combat Shout path (`fireShout`: a counted `shout` event, the Shout's combat half, the
      // `battlecryTriggered` emit), folding Drakko like every combat Shout re-fire.
      if (smods.ancientEdgeShouts) {
        const shouters = boards[scSide].filter((m) => !m.dead && m.health > 0 && m.effects.some((e) => e.on === 'onPlay' && !SILENT_ONPLAY.has(e.do)));
        // DRAKKO × TIME (ancient pass 1): `leftOnly` fires the left-most Shout minion alone.
        const edges = shouters.length === 0 ? [] : smods.ancientEdgeShouts.leftOnly ? [shouters[0]!] : [...new Set([shouters[0]!, shouters[shouters.length - 1]!])];
        let edgeProc = false; // one Start-of-Combat fire, however many edges it triggers (R-FX-ANCIENT-PROC-01)
        for (const m of edges) {
          if (m.dead || m.health <= 0) continue;
          nextStep();
          if (!edgeProc) { edgeProc = true; ancientProc(scSide); } // AUCTIONEER / DRAKKO × TIME fires
          emit({ type: 'sc', source: m.uid, text: `${smods.ancientEdgeShouts.label}: ${m.name}'s Shout` });
          for (let r = 0; r < drakkoRepeats(ctx, scSide); r++) fireShout(ctx, m, m, r);
        }
      }
      // ANCIENT OF WAR × Guardian (owner 2026-12-29): "Start of Combat: give your left-most minion Taunt and +10/+10 for each rune
      // you own." The left-most living minion, this combat's body only.
      const lead10 = smods.ancientSocLeftmost ? boards[scSide].find((m) => !m.dead && m.health > 0) : undefined;
      if (lead10 && smods.ancientSocLeftmost) {
        const g = smods.ancientSocLeftmost;
        nextStep();
        ancientProc(scSide); // GUARDIAN × WAR fires (R-FX-ANCIENT-PROC-01)
        if (!lead10.keywords.includes('T')) { lead10.keywords.push('T'); emit({ type: 'keyword', target: lead10.uid, keyword: 'T' }); }
        if (g.attack > 0 || g.health > 0) ctx.buff(lead10, g.attack, g.health, g.label);
      }
      // ANCIENT OF DEATH × Runesmith (owner 2026-12-29): "Start of Combat: trigger your left-most Echo. With 3 runes, trigger it
      // twice." The left-most living minion with an Echo, through the one Echo path (multipliers, watchers and tallies hear it).
      if (smods.ancientSocEcho) {
        const m = boards[scSide].find((x) => !x.dead && x.health > 0 && x.effects.some(isEchoEffect));
        for (let r = 0; m && r < smods.ancientSocEcho.reps; r++) {
          if (m.dead || m.health <= 0) break;
          nextStep();
          if (r === 0) ancientProc(scSide); // RUNESMITH × DEATH fires: one Start of Combat fire (R-FX-ANCIENT-PROC-01)
          emit({ type: 'sc', source: m.uid, text: `${smods.ancientSocEcho.label}: ${m.name}'s Echo` });
          triggerEcho(ctx, m, m, 1);
        }
      }
      // ANCIENT OF WAR × Nadja (owner 2026-10-06): "Start of Combat: Your left-most minion gains Rally: give your minions +3
      // attack per gold spent this turn." The left-most living minion gains Rally and a grafted `rallyBuff` (the Attack
      // already folded from the Gold spent, every friendly minion itself included, `fixed`: a hero grant, so a Gilded body
      // gives the same). Registered explicitly (Contract Rewrite's shape: effects were registered at combat start), so
      // the Rally doublers re-run it like any printed Rally. The combat body only: the run card never carries it.
      if (smods.ancientSocRally && smods.ancientSocRally.attack > 0) {
        const lead = boards[scSide].find((m) => !m.dead && m.health > 0);
        if (lead) {
          nextStep();
          emit({ type: 'sc', source: lead.uid, text: `${smods.ancientSocRally.label}: ${lead.name} gains Rally`, side: scSide, heroPower: true });
          ancientProc(scSide); // Nadja × War fired (R-FX-ANCIENT-PROC-01)
          const eff: EffectDef = { on: 'onAttack', do: 'rallyBuff', params: { attack: smods.ancientSocRally.attack, health: 0, self: true, fixed: true } };
          lead.effects = [...lead.effects, eff];
          registerEffect(lead, eff);
          if (!lead.keywords.includes('RL')) lead.keywords.push('RL');
          emit({ type: 'keyword', target: lead.uid, keyword: 'RL', source: lead.uid });
        }
      }
      // Rulebreaker's Crown: the leftmost living minion gains +Attack equal to its Attack (doubles it).
      if (smods.doubleLeftmostAttack) {
        const lead = boards[scSide].find((m) => !m.dead && m.health > 0);
        if (lead && lead.attack > 0) { nextStep(); fireTrigger('doubleLeftmostAttack', scSide); ctx.buff(lead, lead.attack, 0, lead.uid); }
      }
      // Atrius's Possession: the leftmost living minion gains the rightmost's Attack, and the rightmost gains
      // the leftmost's Health — simultaneous (both read the pre-buff values). Needs 2+ living minions.
      if (smods.possession) {
        const living = boards[scSide].filter((m) => !m.dead && m.health > 0);
        if (living.length >= 2) {
          const first = living[0]!, last = living[living.length - 1]!;
          const gainAtk = last.attack, gainHp = first.health;
          if (gainAtk > 0) { nextStep(); ctx.buff(first, gainAtk, 0, first.uid); }
          if (gainHp > 0) { nextStep(); ctx.buff(last, 0, gainHp, last.uid); }
        }
      }
      // Umbral Energy: give every living Dragon +3/+3 for every spell cast this game (lifetime spellsCast, per side).
      const scSpells = stateOf(scSide).spellsCast ?? 0;
      if (smods.umbralEnergy && scSpells > 0) {
        const amt = 3 * scSpells;
        let stepped = false;
        for (const m of boards[scSide]) {
          if (m.dead || m.health <= 0) continue;
          if (m.tribe !== 'dragon' && m.tribe2 !== 'dragon' && !m.universalTribe) continue;
          if (!stepped) { nextStep(); stepped = true; fireTrigger('umbralEnergy', scSide); } // its own beat + badge pulse
          ctx.buff(m, amt, amt, m.uid);
        }
      }
      // PACK MENTALITY (owner rulings 2026-09-28, R-AURA-03): "Start of Combat: give all your Beasts +A/+H."
      // The quest's current level rides in on `beastSummonScale.attack/health`; it buffs the living Beasts now and
      // joins the side's combat Beast pool so later Beast summons this fight inherit it. Combat-only — no carry-back.
      // (A pre-2026-09-28 run baked its level into `beastBuyAtk` instead and carries no level here, so it never
      // double-dips.) Per side: a served snapshot applies its own frozen level.
      const pack = smods.beastSummonScale;
      if (pack && ((pack.attack ?? 0) > 0 || (pack.health ?? 0) > 0)) {
        const pa = pack.attack ?? 0, ph = pack.health ?? 0;
        beastAtkAuraFor[scSide] += pa;
        beastHpAuraFor[scSide] += ph;
        let stepped = false;
        for (const m of boards[scSide]) {
          if (m.dead || m.health <= 0 || !isBeast(m)) continue;
          if (!stepped) { nextStep(); stepped = true; }
          ctx.buff(m, pa, ph, 'Pack Mentality');
        }
      }
      // Contract Rewrite: the rightmost living Demon gains a Deathrattle — summon 2 Imps with Ward. Gets its own
      // beat + badge pulse (it used to apply silently — no event at all).
      if (smods.contractRewrite) {
        const demon = [...boards[scSide]].reverse().find((m) => !m.dead && m.health > 0 && isDemon(m));
        if (demon) {
          nextStep();
          fireTrigger('contractRewrite', scSide);
          const eff: EffectDef = { on: 'onDeath', do: 'deathrattleSummon', params: { tokenId: 'impscrap', count: 2, fixed: true, keyword: 'DS' } };
          demon.effects = [...demon.effects, eff];
          registerEffect(demon, eff); // register just the new Deathrattle (effects were registered at combat start)
        }
      }
    }
  };
  socRunLevel(SIDES);
  // Taurus the Truth Bringer "triggers first": run any scEngraveAll BEFORE the normal SoC pass so every minion's
  // own Start-of-Combat gains are engraved too. Both sides (a captured enemy board's Taurus is live).
  const socMinions = (sides: readonly Side[]): void => {
    for (const side of sides) {
      for (const minion of [...boards[side]]) {
        if (minion.dead || minion.health <= 0) continue;
        for (const effect of minion.effects) {
          // CELESTIAL: skip a half gated to the other alignment (see `registerEffect` — SC is dispatched
          // directly, so it needs its own gate).
          if (!alignAllows(effect, minion.align)) continue;
          if (effect.on === 'startOfCombat' && effect.do === 'scEngraveAll') { nextStep(); withEffect(minion, effect, () => FACTORIES[effect.do]?.(ctx, minion, effect.params ?? {}, {})); }
        }
      }
    }
    for (const side of sides) {
      // Uron: Start-of-Combat effects fire extra times. Resolved per SIDE from that side's own board.
      const scReps = 1 + extraTriggerFires('startOfCombat', boards[side].filter((m) => !m.dead && m.health > 0), (id) => cards[id]);
      if (scReps > 1) logEpicFire({ log: emit }, extraTriggerContributors('startOfCombat', boards[side].filter((m) => !m.dead && m.health > 0), (id) => cards[id])); // R-FX-EPIC-FIRE-01
      for (let rep = 0; rep < scReps; rep++) {
        for (const minion of [...boards[side]]) {
          if (minion.dead || minion.health <= 0) continue;
          for (const effect of minion.effects) {
            if (effect.do === 'scEngraveAll') continue; // already ran in the priority pass above
            if (effect.on !== 'startOfCombat') continue;
            // CELESTIAL: an alignment-gated half is inert for a body on the wrong side of the sky. Start of
            // Combat is dispatched by direct iteration (not through the bus), so the registration-time gate
            // in `registerEffect` does NOT cover it — this is the second half of the same rule.
            if (!alignAllows(effect, minion.align)) continue;
            const fn = FACTORIES[effect.do];
            if (fn) { nextStep(); withEffect(minion, effect, () => fn(ctx, minion, effect.params ?? {}, {})); }
          }
        }
      }
    }
  };
  socMinions(SIDES);
  // Start-of-Combat RUNE grants, PER SIDE (a served enemy runs its own runes). Enemy mods come from the captured
  // snapshot. The whole section is ONE function so Rune of Twilight can run it again (owner ruling 2026-09-21:
  // "Twilight repeats all rune Start-of-Combat effects too" — it used to re-fire only the MINION pass, so Rune
  // of the Underdog never doubled twice). `pass` 0 is the base pass and emits the same log it always did;
  // passes 1..N are Twilight's extra fires, run AFTER the whole base pass for the side so a no-Twilight log is
  // byte-identical and every second-pass block reads the board the first pass left (Underdog re-sorts by the
  // doubled Attack, Forthcoming re-picks the living front, Rebirth skips the body it already marked).
  // MEMBERSHIP IS BY PRINTED TEXT: a rune whose text begins "Start of Combat:" fires on every pass, and so does
  // Sylus (the ability it GRANTS is printed "Start of Combat:"); a block that merely RUNS here (Warden's room
  // summon, Dawnclaw's granted Echo, Shared Circuit's listener, the spell marks, the quest and hero grants) is
  // gated to the base pass. Same block order on every pass; `flagCopiesOf` multiplies WITHIN a pass — Twilight
  // multiplies passes, copies multiply within a pass.
  // Rune of First Claws runs its own passes at its later site (after the Avenge / Inheritance listeners exist).
  /** Rune of Twilight's ONE badge pulse per side, on the beat of its FIRST extra effect — minion or rune. */
  const twilightFired: Record<Side, boolean> = sideReset(() => ({ player: false, enemy: false }));
  const twilightPulse = (side: Side, pass: number): void => {
    if (pass > 0 && !twilightFired[side]) { twilightFired[side] = true; fireTrigger('runeTwilight', side); }
  };
  const runRuneStartOfCombat = (rside: Side, pass: number): void => {
    const rmods = modsFor(rside);
    const base = pass === 0;
    // THE "WHEN YOU HAVE SPACE" RUNES (R-SPACE-PENDING-01, owner bug 2026-10-21). Each one QUEUES its summon on the
    // shared space queue (`queueSpaceSummon`): it lands right now when the side has room, else the first time a slot
    // frees up later in the fight. Everything a summon reads (the left-most minion, the best hand card) is read when
    // it LANDS, because that is when it happens (real-time by default). One queue entry per rune copy held, so each
    // copy is its own beat and waits for its own slot. They used to check for room once at Start of Combat and give
    // up when the board was full.
    //
    // Rune of the Warden: "When you have room in combat, summon a Spear Warden." Base pass only: its text is not a
    // Start-of-Combat effect, so Twilight does not repeat it.
    if (base && rmods.runeWarden) {
      queueSpaceSummon(rside, () => {
        const knit = cards['knit'];
        if (knit) { nextStep(); fireTrigger('runeWarden', rside); summonMinion(rside, knit, undefined); }
      });
    }
    // Rune of the Mirror March: "Start of Combat: when you have room, summon a copy of your left-most minion." An
    // EXACT copy of the left-most living minion AT LANDING (current combat stats + shield/Rise, the Mirrorhide
    // `copyStats` path), placed to its right. No living minion when it lands: nothing (the entry is spent).
    if (rmods.runeMirrorMarch) {
      // One copy per rune copy held (boolean-flag family, owner 2026-08-27).
      for (let k = 0; k < flagCopiesOf(rside, 'runeMirrorMarch'); k++) {
        queueSpaceSummon(rside, () => {
          const lead = boards[rside].find((m) => !m.dead && m.health > 0);
          const leadDef = lead ? cards[lead.cardId] : undefined;
          if (!lead || !leadDef) return;
          nextStep();
          twilightPulse(rside, pass);
          fireTrigger('runeMirrorMarch', rside);
          summonMinion(rside, leadDef, lead.uid, undefined, lead.golden, false, {
            attack: lead.attack, health: lead.health, maxHealth: lead.maxHealth,
            divineShield: lead.divineShield, rebornAvailable: lead.rebornAvailable,
          });
        });
      }
    }
    // RUNE OF THE WAKING RESERVE (set 3 batch 2, tranche D, 2026-09-16): with room on the board, summon a COPY of
    // the highest-stat (Attack + Health; ties → the left-most in hand) minion in hand — current hand stats,
    // keywords and gilding, the Mirror March `copyStats` path. It IS a hand-summon (`pendingHandSummon`: Dreamed
    // Graves / the Open Hand hear it) but the card is NOT marked — neither `handCopiedUids` nor `fromHandUid`
    // — so a Spirit may still summon it later this fight and the replay does not grey it. One copy per rune copy
    // held. The hand is read when the copy LANDS; an empty (or spell-only / all-locked) hand then gives nothing.
    if (rmods.runeWakingReserve) {
      for (let k = 0; k < flagCopiesOf(rside, 'runeWakingReserve'); k++) {
        queueSpaceSummon(rside, () => {
          const rawHand = handPool(rside);
          const pool = ctx.handMinionsFor(rside).filter((h) => !h.locked && !cards[h.cardId]?.spell);
          if (pool.length === 0) return;
          const top = pool.reduce((a, b) => (b.attack + b.health > a.attack + a.health ? b : a));
          const raw = rawHand.find((h) => h.uid === top.uid);
          const def = cards[top.cardId];
          if (!raw || !def) return;
          nextStep();
          twilightPulse(rside, pass);
          fireTrigger('runeWakingReserve', rside);
          pendingHandSummon[rside] = true; // a hand-summon for Dreamed Graves / the Open Hand — the card itself stays unmarked
          summonMinion(rside, def, undefined, [...raw.keywords], raw.golden, false,
            { attack: raw.attack, health: raw.health, maxHealth: raw.health, divineShield: raw.keywords.includes('DS'), handFold: true });
          pendingHandSummon[rside] = false; // consumed by the placement; cleared here too in case it never placed
        });
      }
    }
    // Rune of Twilight, MINION half: the board's Start-of-Combat effects trigger an ADDITIONAL time — extra
    // minion SoC pass(es), run here (base pass only) so the log keeps its shape; the RUNE half is the extra
    // `runRuneStartOfCombat` passes the driver below adds. The pass count comes from `socTwilightExtraFires`,
    // THE shared definition the shop End-of-Turn replay (Rune of Combat Prowess) also consults — owner
    // reversal 2026-08-20: the two runes STACK, so the count must have one home. The badge pulse is shared
    // with the rune passes: whichever extra effect lands first announces the rune.
    if (base) {
      for (let twPass = 0; twPass < socTwilightExtraFires(rmods); twPass++) {
        for (const minion of [...boards[rside]]) {
          if (minion.dead || minion.health <= 0) continue;
          for (const effect of minion.effects) {
            if (effect.on !== 'startOfCombat') continue;
            if (!alignAllows(effect, minion.align)) continue; // CELESTIAL gate (see above)
            const fn = FACTORIES[effect.do];
            if (fn) {
              nextStep();
              twilightPulse(rside, twPass + 1);
              withEffect(minion, effect, () => fn(ctx, minion, effect.params ?? {}, {}));
            }
          }
        }
      }
    }
    // Shared Circuit: give up to N friendly Mechs (leftmost first, skipping already-shielded) a Ward. Base pass
    // only: a quest/hero grant, not a rune, and its listener must register once.
    if (base && (rmods.sharedCircuitWard ?? 0) > 0) {
      const sideMods = rmods.sharedCircuitWard!;
      let left = sideMods;
      let sharedFired = false;
      for (const m of boards[rside]) {
        if (left <= 0) break;
        if (m.dead || m.health <= 0 || m.divineShield) continue;
        if (!isTribeOf(m, 'mech', cards)) continue; // R-ALL-TYPES-EVERYWHERE-01
        nextStep();
        if (!sharedFired) { fireTrigger('sharedCircuit', rside); sharedFired = true; } // one pulse for the SoC grant
        m.divineShield = true;
        if (!m.keywords.includes('DS')) m.keywords.push('DS');
        emit({ type: 'shieldUp', target: m.uid });
        left--;
      }
      // …and when a friendly Mech LOSES its Ward, pass a fresh Ward to another unshielded friendly Mech — up to
      // N transfers this combat (chains as those break too). `sc` is captured per side so the two boards don't share it.
      let transfers = sideMods;
      const tSide = rside;
      bus.on('onLoseDivineShield', (payload) => {
        const { minion, side } = payload as { minion: Minion; side: Side };
        if (side !== tSide || transfers <= 0) return;
        if (!isTribeOf(minion, 'mech', cards)) return; // R-ALL-TYPES-EVERYWHERE-01
        const next = boards[tSide].find((m) => !m.dead && m.health > 0 && !m.divineShield && isTribeOf(m, 'mech', cards));
        if (!next) return;
        transfers--;
        nextStep();
        next.divineShield = true;
        if (!next.keywords.includes('DS')) next.keywords.push('DS');
        emit({ type: 'shieldUp', target: next.uid });
      });
    }
    // Rune of Warding: give the RIGHT-most living minion a Ward and DOUBLE its Health (owner ruling 2026-07-29;
    // was the left-most, Ward only). Right-most so it protects the tail your opponent reaches last, and the
    // doubling is why it wants a big body rather than a spare one.
    // Rune of the Vanguard: give your three LEFT-most living minions Critical Strike and Ward. Left-most (not
    // right) because these are the bodies that swing first — the Crit wants to land early.
    // (Rune of the Food Chain's Start-of-Combat capture lived here until 2026-09-23; the rune now reads the
    // left-most living Demon WHEN the first summon lands — see `summonMinion` — and its text no longer begins
    // "Start of Combat:", so it left this pass and Twilight no longer repeats it.)
    // Weaken (next-combat spell): set N random living ENEMIES (from this side's view) to 1 Health. Base pass only.
    const weaken = base ? (rmods.weakenTargets ?? 0) : 0;
    if (weaken > 0) {
      // The Start of Combat cast beat, inline so the card shows right before the Health drops. No `nextStep()`:
      // a pure presentation marker must not re-number the steps after it.
      emit({ type: 'bankedCast', side: rside, spellId: bankedSpellOf(rside, BANKED_SPELL_OF.weakenTargets), ...(weaken > 1 ? { count: weaken } : {}), key: BANKED_CAST_KEY });
      const other: Side = rside === 'player' ? 'enemy' : 'player';
      const pool = boards[other].filter((m) => !m.dead && m.health > 1);
      for (let w = 0; w < weaken && pool.length > 0; w++) {
        const m = pool.splice(ctx.rng.int(pool.length), 1)[0]!;
        nextStep();
        m.health = 1;
        m.maxHealth = Math.min(m.maxHealth ?? 1, 1) || 1;
        // `setHealth` carries the new value to the replay: without it the `sc` was narration only and the
        // card kept showing its full Health until the next hit (owner report 2026-10-13, "weaken is simply not
        // working"). The engine always set it; the screen never showed it.
        emit({ type: 'sc', source: m.uid, text: `${m.name} is Weakened to 1 Health`, cast: true, setHealth: 1 });
      }
    }
    // Overflowing Crypt (next-combat spell, Set 3 owner 2026-10-23): "Start of Combat: Summon 2 Skeletons." REAL
    // summons through `summonMinion`, so the board cap applies and a Skeleton that does not fit Overflows (Ending,
    // Bicycle Bob, Rune of Overflow pay off). Every pass, so Rune of Twilight repeats it like the other Start-of-Combat
    // banks (owner report 2026-08-12). Either side: a served snapshot carries it in its `questMods`.
    const skeletons = rmods.bankedSkeletons ?? 0;
    const skeletonDef = cards['u3_skeleton'];
    if (skeletons > 0 && skeletonDef) {
      twilightPulse(rside, pass);
      emit({ type: 'bankedCast', side: rside, spellId: bankedSpellOf(rside, BANKED_SPELL_OF.bankedSkeletons), key: BANKED_CAST_KEY });
      for (let k = 0; k < skeletons; k++) {
        nextStep();
        summonMinion(rside, skeletonDef, undefined);
      }
    }
    // Rune of Forthcoming (owner sheet 2026-07-31): the LEFT-MOST minion gains Ward and attacks immediately.
    // Replaces the old "you always attack first" turn-priority version (see the reducer's playerAttacksFirst).
    if (rmods.runeForthcoming) {
      const front = boards[rside].filter((m) => !m.dead && m.health > 0)[0];
      if (front) {
        nextStep(); twilightPulse(rside, pass); fireTrigger('runeForthcoming', rside);
        if (!front.divineShield) {
          front.divineShield = true;
          if (!front.keywords.includes('DS')) front.keywords.push('DS');
          emit({ type: 'shieldUp', target: front.uid });
        }
        // One immediate attack per copy held (boolean-flag family, owner 2026-08-27).
        for (let k = 0; k < flagCopiesOf(rside, 'runeForthcoming'); k++) {
          if (front.dead || front.health <= 0) break;
          ctx.attackNow?.(front, false);
          flushImmediateAttacks();
        }
      }
    }
    // RUNE OF SPELLHIDE: re-cast the turn's remembered stat spell onto the very Beast it was cast on in the
    // shop. The spell RUNS again rather than its stats being copied, so anything that scales with run state
    // pays its live value here. The recorded uid is the RUN board card's; combat bodies get fresh uids
    // (`mkUid`: m0, m1, ...) and carry the run uid on `sourceUid` (the reducer bridge sets it), so the Beast is
    // matched by `sourceUid`, with `uid` kept as a fallback for a hand-built side that names the combat uid.
    // If it isn't on the board any more, the re-cast is simply skipped.
    // Base pass only: its text is "cast on it again at Start of Combat", a spell replay, not a Start-of-Combat rune.
    const hide = base ? (stateOf(rside).spellhide ?? []) : [];
    for (const rec of hide) {
      const def = cards[rec.spellId];
      const onto = boards[rside].find((m) => !m.dead && m.sourceUid === rec.uid)
        ?? boards[rside].find((m) => !m.dead && m.uid === rec.uid);
      if (!def?.spell || !onto || !combatCastable(def)) continue;
      nextStep();
      fireTrigger('runeSpellhide', rside);
      // The re-cast ANNOUNCES itself (owner ruling 2026-09-24: "spells cast from runes and cards should use the
      // spell effects"): every combat cast logs one "X casts Y" `sc` stamped with the spell, which is what the
      // spell's own cast effect (`spellCastFx` cue) and the Combat Log key on. Before this Spellhide re-cast
      // silently. `rune` names the caster — the Beast is only the body the cast resolves through — so the
      // effect stems from the rune's node; `side` scopes that to the side that owns the rune.
      if (resolveCombatSpellCast(ctx, onto, def, def.target ? [onto] : undefined)) {
        emit({ type: 'sc', source: onto.uid, text: `Spellhide casts ${def.name}`, spellId: def.id, rune: 'rune_spellhide', side: rside });
      }
    }
    if (rmods.runeFiveBanners) {
      // Rune of the Five Banners: ONE friendly minion of each type gains +6/+6 — the Paragon rule, so a
      // dual-type body can stand in for either tribe and an all-type body (Paragon itself) always collects.
      const living = boards[rside].filter((m) => !m.dead && m.health > 0);
      const recipients: Minion[] = living.filter((m) => !!cards[m.cardId]?.universalTribe);
      const taken = new Set<string>();
      for (const m of living) {
        if (cards[m.cardId]?.universalTribe) continue;
        for (const t of [m.tribe, m.tribe2]) {
          if (!t || t === 'neutral' || taken.has(t)) continue;
          taken.add(t);
          if (!recipients.includes(m)) recipients.push(m);
          break; // one banner per body: a Dragon/Demon covers whichever tribe was still open
        }
      }
      if (recipients.length > 0) {
        nextStep(); twilightPulse(rside, pass); fireTrigger('runeFiveBanners', rside);
        // +6/+6 per copy held (boolean-flag family, owner 2026-08-27: "+6/+6 twice").
        const fb = 6 * flagCopiesOf(rside, 'runeFiveBanners');
        for (const m of recipients) ctx.buff(m, fb, fb, 'Five Banners');
      }
    }
    // RUNE OF THE WAR COUNCIL (owner 2026-10-21): "Start of Combat: Cast Runebind on 3 random Dragons." Three DIFFERENT
    // living friendly Dragons (all of them when fewer), seeded draws off the fight's stream, one cast each; again
    // per copy held (re-drawn). Each cast reads the live Runebind value, so later casts land bigger. A Start of Combat
    // rune, so Twilight repeats it with the other passes.
    if (rmods.runeWarCouncil) {
      for (let k = 0; k < flagCopiesOf(rside, 'runeWarCouncil'); k++) {
        const pool = boards[rside].filter((m) => !m.dead && m.health > 0 && isTribeOf(m, 'dragon', cards));
        if (pool.length === 0) break;
        const picks: Minion[] = [];
        while (picks.length < 3 && pool.length > 0) picks.push(pool.splice(rng.int(pool.length), 1)[0]!);
        nextStep(); twilightPulse(rside, pass); fireTrigger('runeWarCouncil', rside);
        for (const t of picks) { if (t !== picks[0]) nextStep(); runeCastRunebind(t, 'rune_war_council', 'War Council'); }
      }
    }
    // RED START (Set 3 Kobold rune, owner 2026-10-22): "Start of Combat: Cast a Permanent Ruby on your Kobolds." One
    // PERMANENT Ruby (`playRubyOn(..., permanent)`, the Combatative Rubies permanence: it carries back to the Shop
    // board) on EACH living friendly Kobold, All-types bodies included, each its own caster. Again per copy held. A
    // Start of Combat rune, so Twilight repeats it with the other passes.
    if (rmods.runeRedStart) {
      for (let k = 0; k < flagCopiesOf(rside, 'runeRedStart'); k++) {
        const kobolds = living(rside).filter((m) => isTribeOf(m, 'kobold', cards));
        if (kobolds.length === 0) break;
        nextStep(); twilightPulse(rside, pass); fireTrigger('runeRedStart', rside);
        for (const kb of kobolds) playRubyOn(ctx, kb, kb, 1, true);
      }
    }
    // BONE PILE (Set 3 Undead rune, owner 2026-11-23): "Start of Combat: summon a Skeleton for every 2 Undead you
    // control." The living friendly Undead are counted ONCE when it fires (so its own Skeletons do not feed the same
    // fire), then floor(count / 2) Skeletons per copy held, each a plain summon (a full board overflows it). A Start of
    // Combat rune, so Twilight repeats it (and that pass re-counts).
    if (rmods.runeBonePile) {
      const skel = cards[SKELETON_TOKEN_ID];
      const n = Math.floor(living(rside).filter(isUndeadMinion).length / SET3_UNDEAD_RUNES.bonePilePer) * flagCopiesOf(rside, 'runeBonePile');
      if (skel && n > 0) {
        nextStep(); twilightPulse(rside, pass); fireTrigger('runeBonePile', rside);
        for (let i = 0; i < n; i++) { if (i > 0) nextStep(); summonMinion(rside, skel, undefined); }
      }
    }
    // NIGHT WATCH (Set 3 Undead rune, owner 2026-11-23): "Start of Combat: summon a Spear Warden. It gets double its
    // bonus." A plain Warden summon per copy held; its summon carries the Warden enchant once (`applyAuras`: the run's
    // `cardBuffs` plus this fight's gains), the rune adds it once more, and every Warden death this fight pays it twice
    // (`nightWatchUids` in `noteCardDeath`). Combat-only like any combat summon. Twilight repeats it.
    // SEASON 1: "Start of Combat: give all friendly Spear Wardens Rise." Every living Warden without Rise, on one beat.
    if (rmods.runeNightWatch && s1Rune(rside, 'runeNightWatch')) {
      const wardens = boards[rside].filter((x) => !x.dead && x.health > 0 && !x.rebornAvailable && isCardOrFork(x.cardId, SPEAR_WARDEN_ID));
      if (wardens.length > 0) {
        nextStep(); twilightPulse(rside, pass); fireTrigger('runeNightWatch', rside);
        for (const x of wardens) {
          x.rebornAvailable = true;
          if (!x.keywords.includes('R')) x.keywords.push('R');
          emit({ type: 'keyword', target: x.uid, keyword: 'R', source: x.uid });
        }
      }
    } else if (rmods.runeNightWatch) {
      const knit = cards[SPEAR_WARDEN_ID];
      for (let k = 0; knit && k < flagCopiesOf(rside, 'runeNightWatch'); k++) {
        nextStep(); twilightPulse(rside, pass); fireTrigger('runeNightWatch', rside);
        const w = summonMinion(rside, knit, undefined);
        if (!boards[rside].includes(w)) continue; // overflowed
        nightWatchUids.add(w.uid);
        const run = stateOf(rside).cardBuffs?.[SPEAR_WARDEN_ID];
        const live = cardBuffGains[rside].find((g) => g.cardId === SPEAR_WARDEN_ID);
        const ba = (run?.attack ?? 0) + (live?.attack ?? 0);
        const bh = (run?.health ?? 0) + (live?.health ?? 0);
        if (ba > 0 || bh > 0) ctx.buff(w, ba, bh, 'Night Watch');
      }
    }
    if (base && rmods.unitedFront && rmods.unitedFront > 0) {
      // Emissary (United Front), a hero power (base pass only): the Five Banners rule — one friendly of each
      // type gains +N/+N, where N is the number of spells cast this GAME (owner respec 2026-08-17; it was the
      // hero's tavern tier). Same one-banner-per-body selection: a body claims the first type nobody has claimed yet.
      // EMISSARY × ANCIENTS (a no-op without them): War fires it `reps` times, Bonds widens it to every minion. The grant
      // itself is `fireUnitedFront`, the one entry point (Death's Avenge calls it too).
      const n = rmods.unitedFront;
      const shape = rmods.ancientFrontShape;
      for (let r = 0; r < Math.max(1, shape?.reps ?? 1); r++) fireUnitedFront(rside, n, shape?.all);
    }
    // ROSSLER — CHARMING is no longer a Start of Combat effect (owner 2026-12-06): it fires as a swing winds up at a
    // friendly minion, in `resolveAttack` beside Pack Tactics.
    // ANCIENT OF WAR × Mimic (owner 2026-11-10): United Front once more, as a passive, after the wielded power's own.
    // BASE behaviour through the one entry point: one fire, one minion per type. It never reads `ancientFrontShape`
    // (Emissary's pairings are Emissary's).
    if (base && (rmods.ancientUnitedFront ?? 0) > 0) fireUnitedFront(rside, rmods.ancientUnitedFront!, false);
    if (rmods.runeCenterline) {
      // Rune of the Centerline: a positional payoff — if the two END minions are of DIFFERENT types, the
      // middle one gains Ward + Critical Strike. Needs at least three bodies for "ends" and "middle" to mean
      // anything, and the ends must both have a real (non-neutral) type to be different.
      const living = boards[rside].filter((m) => !m.dead && m.health > 0);
      if (living.length >= 3) {
        const left = living[0]!;
        const right = living[living.length - 1]!;
        const mid = living[Math.floor(living.length / 2)]!;
        const typeOf = (m: Minion): string | undefined => (m.tribe && m.tribe !== 'neutral' ? m.tribe : undefined);
        const lt = typeOf(left);
        const rt = typeOf(right);
        if (lt && rt && lt !== rt) {
          nextStep(); twilightPulse(rside, pass); fireTrigger('runeCenterline', rside);
          // Logged, like a rune-given Flurry, so the replay can show the grant (R-FX-CRIT-GIVEN-01).
          if (!mid.keywords.includes('CR')) { mid.keywords.push('CR'); emit({ type: 'keyword', target: mid.uid, keyword: 'CR' }); }
          if (!mid.divineShield) {
            mid.divineShield = true;
            if (!mid.keywords.includes('DS')) mid.keywords.push('DS');
            emit({ type: 'shieldUp', target: mid.uid });
          }
        }
      }
    }
    if (rmods.runeTemperedTime) {
      // Rune of Tempered Time: +Health equal to HALF each minion's Attack (floored — a 5-Attack body gains 2).
      const living = boards[rside].filter((m) => !m.dead && m.health > 0);
      const gains = living.filter((m) => Math.floor(m.attack / 2) > 0);
      if (gains.length > 0) {
        nextStep(); twilightPulse(rside, pass); fireTrigger('runeTemperedTime', rside);
        // The grant lands once per copy held (boolean-flag family, owner 2026-08-27).
        const tt = flagCopiesOf(rside, 'runeTemperedTime');
        for (const m of gains) ctx.buff(m, 0, Math.floor(m.attack / 2) * tt, 'Tempered Time');
      }
    }
    if (rmods.runeHerald) {
      // Rune of the Herald: trigger EVERY Echo on the side. "Any onDeath effect is an Echo" — the same rule
      // Echohorn's proc uses (a factory-id prefix filter was the bug there). The bodies do NOT die; each Echo
      // simply fires once, and every Echo multiplier the side has (Sylus, Uron, Elderhorn…) applies.
      const echoes = boards[rside].filter((m) => !m.dead && m.health > 0 && m.effects.some(isEchoEffect));
      if (echoes.length > 0) {
        nextStep(); twilightPulse(rside, pass); fireTrigger('runeHerald', rside);
        // The whole pass runs once per copy held (boolean-flag family, owner 2026-08-27).
        const heraldReps = flagCopiesOf(rside, 'runeHerald');
        for (const target of echoes) {
          // Every Echo multiplier the side has, either side (R-SYMMETRY-01: the enemy's Herald used to fold none).
          const fires = 1 + playerEchoExtras(target);
          const again = sylusRepeats(target);
          const procs = fires * heraldReps;
          for (let r = 0; r < procs; r++) {
            logEchoAgain({ log: emit }, again, target.uid, r % fires);
            // ONE wrap per proc: each re-fire is its own Echo TRIGGER, and everything hanging off `asEcho`
            // (Aftershocks, Burrow) must see a Herald-forced Echo exactly like a death-fired one.
            asEcho(rside, () => {
              ctx.countDeathrattle?.(target.side);
              for (const effect of target.effects) {
                if (!isEchoEffect(effect)) continue;
                withEffect(target, effect, () => FACTORIES[effect.do]?.(ctx, target, effect.params ?? {}, { minion: target, side: target.side }));
              }
            }, target);
          }
        }
      }
    }
    // Rune of Dawnclaw: your Dawnclaws ALSO fire their adjacent-Shout Echo at Start of Combat (they don't die).
    // R-RUNE-DAWNCLAW-MULT-01 (owner bug 2026-12-05: "the dawnclaw rune isnt triggering enough times w/ my uron and
    // sylus multipliers"): it is a Start of Combat trigger AND an Echo, so every multiplier of both families applies.
    // Uron's Start of Combat extras and each rune copy repeat the trigger, and each trigger is a full Echo that Sylus /
    // Elderhorn fire extra times (like Herald). Still the base pass only: Twilight's extra rune passes keep their
    // printed-text membership rule (a rune whose text does not begin "Start of Combat:" fires once per pass set).
    if (base && rmods.runeDawnclaw) {
      const socBoard = (): Minion[] => boards[rside].filter((x) => !x.dead && x.health > 0);
      const dawnclaws = socBoard().filter((x) => x.cardId === 'b2_dawnclaw' || x.cardId === 's6_b2_dawnclaw'); // the Season 1 fork too
      if (dawnclaws.length > 0) {
        const uronReps = 1 + extraTriggerFires('startOfCombat', socBoard(), (id) => cards[id]);
        if (uronReps > 1) logEpicFire({ log: emit }, extraTriggerContributors('startOfCombat', socBoard(), (id) => cards[id])); // R-FX-EPIC-FIRE-01
        const reps = uronReps * flagCopiesOf(rside, 'runeDawnclaw');
        for (const m of dawnclaws) {
          for (let rep = 0; rep < reps; rep++) {
            if (m.dead || m.health <= 0) break;
            nextStep(); fireTrigger('runeDawnclaw', rside);
            const procs = 1 + playerEchoExtras(m);
            const again = sylusRepeats(m);
            for (let r = 0; r < procs; r++) {
              logEchoAgain({ log: emit }, again, m.uid, r);
              // A Dawnclaw firing its own Echo without dying is still an Echo TRIGGER (see `asEcho`): one wrap per proc.
              asEcho(rside, () => {
                // The card's OWN params (both neighbours since 2026-11-29), never a copy that can drift from the print.
                const own = m.effects.find((e) => e.on === 'onDeath' && e.do === 'deathrattleReplayAdjacentBattlecry')?.params ?? {};
                FACTORIES['deathrattleReplayAdjacentBattlecry']?.(ctx, m, own, { minion: m, side: rside });
              }, m);
            }
          }
        }
      }
    }
    // Rune of Sylus: your Sylus double their own Health at Start of Combat. EVERY pass (review call 2026-09-21,
    // pending the owner's confirmation): the ability the rune grants is printed on the Sylus as "Start of
    // Combat: double this minion's Health", so Twilight's "your Start-of-Combat effects trigger an additional
    // time" reaches it exactly as it reaches Underdog. It lives here as a rune block rather than as a granted
    // minion effect (so Uron's minion-pass multiplier still does not see it — see the 2026-09-21 devlog).
    if (rmods.runeSylus) {
      for (const m of boards[rside].filter((x) => !x.dead && x.health > 0 && x.cardId === 'sylus')) {
        nextStep(); twilightPulse(rside, pass); fireTrigger('runeSylus', rside);
        ctx.buff(m, 0, m.health, m.uid);
      }
    }
    if (rmods.runeCrucible) {
      // Rune of the Crucible: sacrifice the N left-most now; when the side's LAST minion dies, summon exact copies.
      // Captured BEFORE the destroy, so each copy is the body you gave up (stats, buffs, Rubies, Echoes, tallies).
      const n = rmods.runeCrucible ?? 3;
      const doomed = boards[rside].filter((m) => !m.dead && m.health > 0).slice(0, n);
      if (doomed.length > 0) {
        nextStep(); twilightPulse(rside, pass); fireTrigger('runeCrucible', rside);
        // APPEND, never assign: a Twilight pass destroys the NEXT three and they must return with the first
        // three (assigning would drop pass 1's bodies). Empty on the base pass, so append reads the same.
        crucibleBank[rside].push(...doomed.map((m) => exactCopyBody(m)));
        for (const m of doomed) killOrReborn(m);
      }
    }
    if (rmods.runeUnderdog) {
      // Rune of the Underdog: double the stats of the TWO lowest-Attack living minions (ties by board order,
      // so the pick is a seating decision rather than RNG — Rune of Rallying's rule).
      const lowest = boards[rside].filter((m) => !m.dead && m.health > 0)
        .slice().sort((a, b) => a.attack - b.attack).slice(0, 2);
      if (lowest.length > 0) {
        nextStep(); twilightPulse(rside, pass); fireTrigger('runeUnderdog', rside);
        // One doubling per copy held (boolean-flag family, owner 2026-08-27) — each reads the grown body.
        for (let k = 0; k < flagCopiesOf(rside, 'runeUnderdog'); k++) {
          for (const m of lowest) ctx.buff(m, m.attack, m.health, 'Underdog');
        }
      }
    }
    if (rmods.runeStokedMenagerie) {
      // Rune of the Stoked Menagerie: controlling EVERY active minion type doubles 3 random minions. "All 5"
      // is read off the side's OWN active tribe list rather than a hardcoded 5, so a set with a different tribe
      // count still asks for a full house (the same rule `uncontrolled` uses for the Menagerie payoffs).
      const living = boards[rside].filter((m) => !m.dead && m.health > 0);
      const onBoard = new Set<string>();
      for (const m of living) {
        const def = cards[m.cardId];
        for (const t of [def?.tribe, def?.tribe2]) if (t && t !== 'neutral') onBoard.add(t);
        // A universal-tribe body (Amalgam-likes) counts as every active type at once.
        if (def?.universalTribe) for (const t of ctx.activeTribesFor(rside)) if (t !== 'neutral') onBoard.add(t);
      }
      const wanted = ctx.activeTribesFor(rside).filter((t) => t !== 'neutral');
      if (wanted.length > 0 && wanted.every((t) => onBoard.has(t)) && living.length > 0) {
        // Pick 3 WITHOUT replacement — "3 random minions" is three bodies, not three rolls that can collide.
        const pool = living.slice();
        const picked: typeof pool = [];
        for (let i = 0; i < 3 && pool.length > 0; i++) picked.push(...pool.splice(rng.int(pool.length), 1));
        nextStep(); twilightPulse(rside, pass); fireTrigger('runeStokedMenagerie', rside);
        // One doubling per copy held (boolean-flag family, owner 2026-08-27) — same three bodies.
        for (let k = 0; k < flagCopiesOf(rside, 'runeStokedMenagerie'); k++) {
          for (const m of picked) ctx.buff(m, m.attack, m.health, 'Stoked Menagerie');
        }
      }
    }
    if (rmods.runeVanguard) {
      const front = boards[rside].filter((m) => !m.dead && m.health > 0).slice(0, 3);
      if (front.length > 0) {
        nextStep(); twilightPulse(rside, pass); fireTrigger('runeVanguard', rside);
        for (const m of front) {
          if (!m.keywords.includes('CR')) { m.keywords.push('CR'); emit({ type: 'keyword', target: m.uid, keyword: 'CR' }); }
          if (!m.divineShield) {
            m.divineShield = true;
            if (!m.keywords.includes('DS')) m.keywords.push('DS');
            emit({ type: 'shieldUp', target: m.uid });
          }
        }
      }
    }
    // DEFIANT WINGS (Set 3 Dragon runes, owner 2026-10-21): "Start of Combat:" (so Twilight repeats it). Per copy, 2
    // distinct random living friendly Dragons +3/+6 (a combat buff) and Ward. Fewer Dragons: all of them.
    if (rmods.runeDefiantWings && boards[rside].some((m) => !m.dead && m.health > 0 && isTribeOf(m, 'dragon', cards))) {
      nextStep(); twilightPulse(rside, pass); fireTrigger('runeDefiantWings', rside);
      for (let k = 0; k < flagCopiesOf(rside, 'runeDefiantWings'); k++) {
        const pool = boards[rside].filter((m) => !m.dead && m.health > 0 && isTribeOf(m, 'dragon', cards));
        for (let i = 0; i < DRAGON_RUNES_BASIC.defiantWings.count && pool.length > 0; i++) {
          const m = pool.splice(rng.int(pool.length), 1)[0]!;
          ctx.buff(m, DRAGON_RUNES_BASIC.defiantWings.attack, DRAGON_RUNES_BASIC.defiantWings.health, 'Defiant Wings');
          if (!m.divineShield) {
            m.divineShield = true;
            if (!m.keywords.includes('DS')) m.keywords.push('DS');
            emit({ type: 'shieldUp', target: m.uid });
          }
        }
      }
    }
    if (rmods.runeWarding) {
      const living = boards[rside].filter((m) => !m.dead && m.health > 0);
      const lead = living[living.length - 1];
      if (lead) {
        nextStep(); twilightPulse(rside, pass); fireTrigger('runeWarding', rside);
        if (!lead.divineShield) {
          lead.divineShield = true;
          if (!lead.keywords.includes('DS')) lead.keywords.push('DS');
          emit({ type: 'shieldUp', target: lead.uid });
        }
        // TRIPLE the current Health (owner sheet 2026-07-30; was double). `gain` is 2x because it is ADDED to
        // the existing body. One tripling per copy held (boolean-flag family, owner 2026-08-27) — each reads
        // the grown Health. Through `ctx.buff`, like every other Start-of-Combat rune grant: it lifts
        // maxHealth so healing/Rise can't clip the body back down, AND it is the one place Engrave is
        // resolved — a warded Dragon beside a Transcendant keeps its tripled Health after the fight. The old
        // direct `lead.health +=` bypassed that, so the rune's gain silently evaporated at carry-back
        // (Bug Board 7130a89b, 2026-09-09).
        for (let k = 0; k < flagCopiesOf(rside, 'runeWarding'); k++) ctx.buff(lead, 0, lead.health * 2, lead.uid);
      }
    }
    // RUNE OF HELD STRENGTH (owner rework 2026-08-27, q-runedup-oneshot revise — was a one-shot on purchase):
    // Start of Combat, the left and right-most living minions gain the stats of the LEFT-MOST card the run
    // held in hand when this combat was built (`mods.runeHeldStrength`, captured live at combat build; a
    // served rival's snapshot carries its own captured value). `copies` fires the grant once per rune copy.
    if (rmods.runeHeldStrength && (rmods.runeHeldStrength.attack > 0 || rmods.runeHeldStrength.health > 0)) {
      const hs = rmods.runeHeldStrength;
      const alive = boards[rside].filter((m) => !m.dead && m.health > 0);
      const ends = alive.length === 0 ? [] : alive.length === 1 ? [alive[0]!] : [alive[0]!, alive[alive.length - 1]!];
      if (ends.length > 0) {
        nextStep(); twilightPulse(rside, pass); fireTrigger('runeHeldStrength', rside);
        const reps = Math.max(1, hs.copies ?? 1);
        for (const m of ends) ctx.buff(m, hs.attack * reps, hs.health * reps, 'Held Strength');
      }
    }
    // Echoing Coop: trigger every minion's Echo once, without killing the body (Sylus doubles them).
    if (base && rmods.echoingCoop) { // a quest, base pass only
      let coopFired = false;
      for (const minion of [...boards[rside]]) {
        if (minion.dead || minion.health <= 0 || !minion.effects.some(isEchoEffect)) continue;
        nextStep();
        if (!coopFired) { fireTrigger('echoingCoop', rside); coopFired = true; }
        emit({ type: 'sc', source: minion.uid, text: 'Echo' });
        bumpDeathrattles(1, rside);
        fireOwnDeathrattles(minion);
      }
    }
    // Rune of Rallying: trigger each minion's Rally (on-attack) effects once — a free rally without an attack.
    // Rune of Rallying (owner clarification 2026-07-31): trigger the LEFT-MOST Rally effect only — it used
    // to fire every Rally on the board.
    if (rmods.runeRallying) {
      const first = [...boards[rside]].find((m) => canRally(m));
      if (first) {
        nextStep();
        twilightPulse(rside, pass);
        fireTrigger('runeRallying', rside);
        // One Rally fire per copy held (boolean-flag family, owner 2026-08-27: "trigger your left-most Rally twice").
        for (let k = 0; k < flagCopiesOf(rside, 'runeRallying'); k++) fireFreeRally(first, rside);
      }
    }
    // Empty Graves (reworked 2026-07-21): give your LEFT-MOST minion "Rally: trigger your left-most Echo".
    // Previously the first friendly death summoned a Gravebody. The grant rides the body (not the position),
    // so it dies with that minion rather than sliding onto whoever is leftmost later.
    if (base && rmods.emptyGraves) { // a quest, base pass only
      const lm = boards[rside].find((m) => !m.dead && m.health > 0);
      if (lm) {
        nextStep();
        fireTrigger('emptyGraves', rside);
        lm.emptyGravesRally = true;
        if (!lm.keywords.includes('RL')) lm.keywords.push('RL');
        emit({ type: 'keyword', target: lm.uid, keyword: 'RL', source: lm.uid });
      }
    }
    // Rune of Rebirth (owner sheet 2026-07-31): ONE random friendly minion gains the EXACT-COPY Echo —
    // the same Rise-vs-copy distinction Living Treasure hit (Rise returns the printed body; the Echo copies
    // current stats). Registered explicitly: the initial board's effects were already registered before
    // Start of Combat, so the normal registration pass will not see this graft.
    // RUNE OF REBIRTH (owner 2026-09-16, replacing the 2026-07-31 exact-copy Echo): Start of Combat — ONE random
    // friendly minion gains REBIRTH (`RB`, the new keyword: it returns once with its full body). A foldable
    // `keyword` grant on its own beat; the id is unchanged.
    // RUNE OF LIVING TREASURE (owner rework 2026-09-23): every Gemheart Golem already on the board gains REBIRTH
    // at the bell (the ones summoned mid-fight get it at the summon site). Base pass only — its text is "Your
    // Gemheart Golems gain Rebirth", a standing grant, not a "Start of Combat:" rune, so Twilight does not repeat
    // it (there is nothing to repeat: a body holds one Rebirth). One beat, one badge pulse, however many shards.
    if (base && rmods.runeLivingTreasure) {
      const shards = boards[rside].filter((m) => !m.dead && m.health > 0 && m.cardId === 'gemheart-shard' && !m.keywords.includes('RB'));
      if (shards.length > 0) {
        nextStep();
        fireTrigger('runeLivingTreasure', rside);
        for (const m of shards) {
          m.keywords.push('RB');
          emit({ type: 'keyword', target: m.uid, keyword: 'RB' });
        }
      }
    }
    if (rmods.runeRebirth) {
      // One grant per copy held (boolean-flag family, owner 2026-08-27) — each lands on a fresh eligible body.
      for (let k = 0; k < flagCopiesOf(rside, 'runeRebirth'); k++) {
        const eligible = boards[rside].filter((m) => !m.dead && m.health > 0 && !m.keywords.includes('RB'));
        if (eligible.length === 0) break;
        const m = eligible[ctx.rng.int(eligible.length)]!;
        nextStep(); // step FIRST so the badge pulse lands on the grant's own beat
        twilightPulse(rside, pass);
        fireTrigger('runeRebirth', rside);
        m.keywords.push('RB');
        emit({ type: 'keyword', target: m.uid, keyword: 'RB' });
      }
    }
    // Rune of Rising Graves: give the two left-most Undead Rise (Reborn) — a foldable `keyword` R grant.
    if (rmods.runeRisingGraves) {
      let given = 0;
      // 2 Rise grants per copy held (boolean-flag family, owner 2026-08-27) — the walk simply reaches deeper.
      const graveCap = 2 * flagCopiesOf(rside, 'runeRisingGraves');
      for (const m of boards[rside]) {
        if (given >= graveCap) break;
        if (m.dead || m.health <= 0 || m.rebornAvailable || !isUndeadMinion(m)) continue;
        nextStep(); // step FIRST so the badge pulse lands on the grant's own beat, not the previous one
        twilightPulse(rside, pass);
        if (given === 0) fireTrigger('runeRisingGraves', rside);
        m.rebornAvailable = true;
        if (!m.keywords.includes('R')) m.keywords.push('R');
        emit({ type: 'keyword', target: m.uid, keyword: 'R', source: m.uid });
        given++;
      }
    }
    // SHIELD WALL (Set 2 batch, owner 2026-11-12): "Start of Combat: give your Taunt minions +4/+6." Every living friendly
    // Taunt minion, a combat buff (R-BUFF-PERM), per copy held. A Start of Combat rune, so Twilight repeats it.
    if (rmods.runeShieldWall) {
      const taunts = living(rside).filter((m) => m.keywords.includes('T'));
      if (taunts.length > 0) {
        nextStep(); twilightPulse(rside, pass); fireTrigger('runeShieldWall', rside);
        const k = flagCopiesOf(rside, 'runeShieldWall');
        for (const m of taunts) ctx.buff(m, SET2_BASIC_NEUTRAL.shieldWall.attack * k, SET2_BASIC_NEUTRAL.shieldWall.health * k, 'Shield Wall');
      }
    }
    // ── SET 2 RUNE BATCH, EPIC NEUTRAL (owner 2026-11-12). Both texts begin "Start of Combat:", so Twilight repeats them. ──
    // BASTION, Season 1: "Start of Combat: give your 2 left-most minions Ward. If they have Ward, upgrade it to Resilient
    // Ward." The 2 left-most living bodies: no Ward = a Ward; a plain Ward = Resilient (`RW` beside `DS`); already Resilient =
    // nothing. Once per copy held and per Twilight pass, so a second pass upgrades what the first one gave.
    if (rmods.runeBastion && s1Rune(rside, 'runeBastion')) {
      for (let k = 0; k < flagCopiesOf(rside, 'runeBastion'); k++) {
        const ends = boards[rside].filter((m) => !m.dead && m.health > 0).slice(0, SEASON1_RUNES.bastionTargets).filter((m) => !(m.divineShield && m.keywords.includes('RW')));
        if (ends.length === 0) break;
        nextStep(); twilightPulse(rside, pass); fireTrigger('runeBastion', rside);
        for (const m of ends) {
          if (m.divineShield) {
            m.keywords.push('RW');
            emit({ type: 'keyword', target: m.uid, keyword: 'RW', source: m.uid });
            continue;
          }
          m.divineShield = true;
          if (!m.keywords.includes('DS')) m.keywords.push('DS');
          emit({ type: 'shieldUp', target: m.uid });
        }
      }
    }
    // BULWARK LINE: every living friendly Taunt minion without a Ward gains one (a normal Ward). One beat; idempotent,
    // so a duplicate pays the sweetener instead (RUNE_DUP_SWEETENER).
    if (rmods.runeBulwarkLine && !s1Rune(rside, 'runeBulwarkLine')) {
      const taunts = boards[rside].filter((m) => !m.dead && m.health > 0 && m.keywords.includes('T') && !m.divineShield);
      if (taunts.length > 0) {
        nextStep(); twilightPulse(rside, pass); fireTrigger('runeBulwarkLine', rside);
        for (const m of taunts) {
          m.divineShield = true;
          if (!m.keywords.includes('DS')) m.keywords.push('DS');
          emit({ type: 'shieldUp', target: m.uid });
        }
      }
    }
    // DOUBLE BILL: trigger the left-most and the right-most living minion WITH a Shout (the Shared Scripture "left-most
    // Shout" convention). One Shout minion is both ends and fires once. Each fire goes through the shared `fireShout`
    // (R-SHOUT-TRIGGER-01: a counted `shout` beat, the Shout extras, `battlecryTriggered`), Drakko-folded, per copy.
    if (rmods.runeDoubleBill) {
      const shouts = boards[rside].filter((m) => !m.dead && m.health > 0 && m.effects.some((e) => e.on === 'onPlay'));
      const ends = shouts.length <= 1 ? shouts : [shouts[0]!, shouts[shouts.length - 1]!];
      if (ends.length > 0) {
        nextStep(); twilightPulse(rside, pass); fireTrigger('runeDoubleBill', rside);
        for (let k = 0; k < flagCopiesOf(rside, 'runeDoubleBill'); k++) {
          for (const m of ends) {
            if (m.dead || m.health <= 0) continue;
            const reps = drakkoRepeats(ctx, rside);
            for (let r = 0; r < reps; r++) fireShout(ctx, m, m, r);
          }
        }
      }
    }
    // ── SET 2 RUNE BATCH, EPIC TRIBAL (owner 2026-11-12) ──
    // FERAL RETURN: "Start of Combat: give your left-most Beast Rise." The left-most living Beast that does not already
    // hold Rise (the Rising Graves walk, so a copy is never wasted on a body that has it), one per copy held. A
    // "Start of Combat:" rune, so Twilight repeats it (the next pass reaches the next Beast). Its "+5/+5 on Rise" half is
    // `runeRiseRunes`.
    if (rmods.runeFeralReturn) {
      for (let k = 0; k < flagCopiesOf(rside, 'runeFeralReturn'); k++) {
        const m = boards[rside].find((x) => !x.dead && x.health > 0 && !x.rebornAvailable && isTribeOf(x, 'beast', cards));
        if (!m) break;
        nextStep(); twilightPulse(rside, pass); fireTrigger('runeFeralReturn', rside);
        m.rebornAvailable = true;
        if (!m.keywords.includes('R')) m.keywords.push('R');
        emit({ type: 'keyword', target: m.uid, keyword: 'R', source: m.uid });
      }
    }
    // GEM RAIN: "Start of Combat: cast 2 permanent Rubies on all your minions." The Red Start shape on every living
    // friendly minion: `playRubyOn(..., permanent)`, each body its own caster, so Ruby strength, the Paragon, Battle
    // Refraction, bounces and every Ruby watcher see real casts. Engraving Gems adds nothing here (already permanent).
    // Per copy held; Twilight repeats it.
    if (rmods.runeGemRain) {
      for (let k = 0; k < flagCopiesOf(rside, 'runeGemRain'); k++) {
        const all = living(rside);
        if (all.length === 0) break;
        nextStep(); twilightPulse(rside, pass); fireTrigger('runeGemRain', rside);
        for (const m of all) playRubyOn(ctx, m, m, GEM_RAIN_RUBIES, true);
      }
    }
  };
  const socRunes = (sides: readonly Side[]): void => {
    for (const rside of sides) {
      // The base pass, then one full extra rune pass per Twilight fire (0 without the rune).
      const twilightPasses = socTwilightExtraFires(modsFor(rside));
      for (let pass = 0; pass <= twilightPasses; pass++) runRuneStartOfCombat(rside, pass);
    }
  };
  socRunes(SIDES);
  // ── SET 3 RUNE DESIGN PASS (owner 2026-09-27): shared combat halves ───────────────────────────────────────────
  /** Re-derive the Soul Furnace's Health term after the side's Undead Aura Attack rose: the living Undead gain the
   *  difference now, and bodies summoned or risen later inherit it through `applyAuras` (it rides `undeadAura.health`). */
  function resyncSoulFurnace(side: Side): void {
    const copies = furnaceCopies(side);
    if (copies === 0) return;
    const ua = undeadAura[side];
    const delta = soulFurnaceHealth(ua.attack + ua.buyAtk, copies) - furnaceHp[side];
    if (delta <= 0) return;
    furnaceHp[side] += delta;
    ua.health += delta;
    // R-RUNE-COMBAT-FLASH-01: the rune paid out right now, so its badge pulses on this beat. A marker event only.
    fireTrigger('runeSoulFurnace', side);
    for (const m of living(side)) if (isUndeadMinion(m)) ctx.buff(m, 0, delta, 'Soul Furnace');
    grimToastLive(side, 0, delta);
  }
  /** "Give your Undead Aura +N Attack" in combat: the living Undead feel it now, the side's Aura rises for later
   *  bodies, and the gain is carried back to the run (the Lantern channel, R-AURA-02). */
  function raiseUndeadAura(side: Side, attack: number, source: string): void {
    if (attack <= 0) return;
    for (const m of living(side)) if (isUndeadMinion(m)) ctx.buff(m, attack, 0, source);
    ctx.grantUndeadAura(attack, 0, side);
  }
  /** RUNE OF THE SECOND WIND / THE RESTLESS, combat half: after a friendly Rise the risen body gains +2/+2 per copy,
   *  permanently (carried back like any permanent gift), then its Echo triggers once per Restless copy through the
   *  shared forced-Echo path (every Echo multiplier, the `asEcho` chokepoint). */
  function runeRiseRunes(minion: Minion): void {
    const side = minion.side;
    const m = modsFor(side);
    if (m.runeSecondWind && s1Rune(side, 'runeSecondWind')) {
      // SEASON 1: "After a friendly minion Rises, give your minions +3/+2 permanently." Every living friend, the risen body
      // included, booked home like the shipped one below (a body that Rose this fight keeps it through its `riseCarry`).
      const k = flagCopiesOf(side, 'runeSecondWind');
      const a = SEASON1_RUNES.secondWind.attack * k;
      const h = SEASON1_RUNES.secondWind.health * k;
      const band = living(side);
      if (band.length > 0) { nextStep(); fireTrigger('runeSecondWind', side); }
      const plus = (g?: { attack: number; health: number }): { attack: number; health: number } => ({ attack: (g?.attack ?? 0) + a, health: (g?.health ?? 0) + h });
      for (const f of band) {
        ctx.buffForGood(f, a, h, 'Second Wind');
        const snap = riseCarry.get(f.uid);
        if (!snap) continue;
        snap.permaGain = plus(snap.permaGain);
        const rows = (snap.permaRows ??= []);
        const row = rows.find((r) => r.label === 'Second Wind');
        if (row) { row.attack += a; row.health += h; } else rows.push({ label: 'Second Wind', attack: a, health: h });
      }
    } else if (m.runeSecondWind && !minion.dead && minion.health > 0) {
      const n = 2 * flagCopiesOf(side, 'runeSecondWind');
      nextStep();
      fireTrigger('runeSecondWind', side);
      ctx.buffForGood(minion, n, n, 'Second Wind'); // booked home under its giver's own name (R-PERMA-LABEL-01)
      // R-RISE-06 x R-SET3RUNE-08: the risen copy's gains stay in combat, but this one is ABOUT the Rise and prints
      // "permanently", so it is booked onto the original's frozen carry-back and reaches the board card.
      const snap = riseCarry.get(minion.uid);
      if (snap) snap.permaGain = { attack: (snap.permaGain?.attack ?? 0) + n, health: (snap.permaGain?.health ?? 0) + n };
      // R-ENGRAVE-05: booked under its own name, so it never goes home as a generic "Engraved" row.
      if (snap) { const rows = (snap.permaRows ??= []); const row = rows.find((r) => r.label === 'Second Wind'); if (row) { row.attack += n; row.health += n; } else rows.push({ label: 'Second Wind', attack: n, health: n }); }
    }
    if (m.runeRestless && !minion.dead && minion.health > 0 && minion.effects.some(isEchoEffect)) {
      nextStep();
      fireTrigger('runeRestless', side);
      for (let k = 0; k < flagCopiesOf(side, 'runeRestless'); k++) triggerEcho(ctx, minion, minion, 1);
    }
    // FERAL RETURN (Set 2 Epic Beast rune, owner 2026-11-12): "Beasts that Rise gain +5/+5." Any friendly Beast's Rise,
    // whatever gave it the Rise. A combat gain (no "permanently"), per copy held, on its own beat after the return.
    if (m.runeFeralReturn && !minion.dead && minion.health > 0 && isTribeOf(minion, 'beast', cards)) {
      const n = FERAL_RETURN_GAIN * flagCopiesOf(side, 'runeFeralReturn');
      nextStep();
      fireTrigger('runeFeralReturn', side);
      ctx.buff(minion, n, n, 'Feral Return');
    }
  }
  /** RUNE OF UNITY: does `side` NATURALLY control every active minion type? Printed tribes and All-types cards only
   *  (the Stoked Menagerie's reading), never Unity's own grant, so the rune cannot hold itself up. */
  function unityHolds(side: Side): boolean {
    const wanted = stateOf(side).tribes.filter((t) => t !== 'neutral');
    if (wanted.length === 0) return false;
    const have = new Set<string>();
    for (const m of boards[side]) {
      if (m.dead || m.health <= 0) continue;
      const def = cards[m.cardId];
      if (def?.universalTribe) return true;
      for (const t of [def?.tribe, def?.tribe2]) if (t && t !== 'neutral') have.add(t);
    }
    return wanted.every((t) => have.has(t));
  }
  /** RUNE OF UNITY in combat: while the side controls every active type, its living minions count as every type
   *  (`universalTribe`, which every combat tribe check reads); when a death breaks the full house, Unity's grant is
   *  withdrawn (a printed All-types body keeps its own). A body that newly counts as Undead takes the whole Undead
   *  Aura once, as the Shop fold shows it (`foldedAuraOf`); an Aura already given is not taken back mid-fight. */
  function syncUnityCombat(side: Side, opening = false): void {
    const always = !!modsFor(side).ancientAllTypes; // TOBIN × BONDS: no full house needed, and never withdrawn
    if (!modsFor(side).runeUnity && !always) return;
    const granted = unityGranted[side];
    if (always || unityHolds(side)) {
      let fresh = false;
      const shown: { uid: string; attack: number; health: number }[] = [];
      for (const m of boards[side]) {
        if (m.dead || m.health <= 0 || m.universalTribe) continue;
        const naturalUndead = defIsTribe(cards[m.cardId], 'undead');
        const hadAura = naturalUndead || grimToastDwarf(m);
        m.universalTribe = true;
        granted.add(m);
        fresh = true;
        if (!hadAura && !unityAuraGiven.has(m)) {
          unityAuraGiven.add(m);
          const ua = undeadAura[side];
          const a = ua.attack + ua.buyAtk;
          const before = m.attack;
          if (a > 0) m.attack = Math.max(0, m.attack + a);
          if (ua.health > 0) { m.health += ua.health; m.maxHealth += ua.health; }
          const da = m.attack - before;
          const dh = Math.max(0, ua.health);
          if (da !== 0 || dh !== 0) shown.push({ uid: m.uid, attack: da, health: dh });
        }
      }
      if (fresh && modsFor(side).runeUnity) fireTrigger('runeUnity', side);
      // REAL-TIME STATS (R-REALTIME-STATS-01, owner 2026-10-14): the Undead Aura a body takes on joining the full house
      // moves its badges on this beat. It used to land silently (no event), so the replay showed the old stats until a
      // later hit or buff re-based them. The opening pass is in the `initial` snapshot already. Presentation only: a
      // `buff` event the replay folds, never `ctx.buff` (this is an aura, not a gain, so no stat-gain reactor or
      // carry-back may hear it).
      if (!opening) for (const s of shown) emit({ type: 'buff', target: s.uid, attack: s.attack, health: s.health, source: 'Unity' });
    } else if (granted.size > 0) {
      for (const m of granted) m.universalTribe = undefined;
      granted.clear();
    }
  }
  /** RUNE OF THE GRIM TOAST: is this a NON-Undead Dwarf on a side holding the rune (an Undead Dwarf has the Aura already)? */
  function grimToastDwarf(m: Minion): boolean {
    return !!modsFor(m.side).runeGrimToast && !isUndeadMinion(m) && isTribeOf(m, 'dwarf', cards);
  }
  /** The Undead Aura rose by `attack`/`health` on `side` mid-fight: the Grim Toast's living Dwarves feel it now (later
   *  bodies inherit it through `applyAuras`). */
  function grimToastLive(side: Side, attack: number, health: number): void {
    if ((attack <= 0 && health <= 0) || !modsFor(side).runeGrimToast) return;
    const dwarves = living(side).filter(grimToastDwarf);
    if (dwarves.length === 0) return;
    // R-RUNE-COMBAT-FLASH-01: the rune buffed someone right now, so its badge pulses on this beat. A marker event only.
    fireTrigger('runeGrimToast', side);
    for (const m of dwarves) ctx.buff(m, attack, health, 'Grim Toast');
  }
  /** A combat Ruby cast landed `per` Rubies (`attack`/`health` in total) on `target`. The Keepsake Gem lands the same on
   *  the left-most hand minion (a hand buff, permanent, per copy; an empty hand = nothing). The Gem Star gives the
   *  Starform one Ruby's stats for each of the turn's remaining `gemStarLeft` Rubies (per copy; banked for settle). */
  function runeRubyCastCombat(side: Side, caster: Minion, target: Minion, per: number, attack: number, health: number): void {
    // A Ruby played in combat is a spell cast (R-RUBY-CAST-COMBAT-01): EVERY living `spellCast` watcher that opts into
    // Rubies (`includeRubies`) hears it, once per Ruby, through its own combat body: Matriarch, Petah, Forsaken Mage and
    // whatever opts in next. This was a hand-kept list of two effects, so Forsaken Mage never heard a Boulderdash Ruby
    // (report 2026-12-23). The Shop half is `fireSpellCastWatchersForRuby`. The Spellstone adds nothing here: a combat Ruby
    // is never a `castSpell` (R-SPELLSTONE-01), so no Ruby is paid a second time through the Shop-spell watchers.
    for (const w of living(side)) {
      for (const eff of w.effects) {
        if (eff.on !== 'spellCast' || eff.params?.includeRubies !== true) continue;
        const body = FACTORIES[eff.do];
        if (!body) continue; // a Shop-only watcher
        for (let r = 0; r < per && !w.dead; r++) withEffect(w, eff, () => body(ctx, w, eff.params ?? {}, { side }));
      }
    }
    const m = modsFor(side);
    if (m.runeKeepsakeGem && (attack > 0 || health > 0)) {
      const left = ctx.handHeldFor(side)[0];
      if (left) {
        fireTrigger('runeKeepsakeGem', side);
        const n = flagCopiesOf(side, 'runeKeepsakeGem');
        ctx.buffHand(left.uid, attack * n, health * n, side, caster.uid);
      }
    }
    const left = m.runeGemStar ? Math.max(0, (m.gemStarLeft ?? 0) - gemStarUsed[side]) : 0;
    if (left > 0 && per > 0) {
      const k = Math.min(left, per);
      gemStarUsed[side] += k;
      const n = flagCopiesOf(side, 'runeGemStar');
      fireTrigger('runeGemStar', side);
      ctx.gainStarform(Math.round((attack / per) * k) * n, Math.round((health / per) * k) * n, side, 'Gem Star');
    }
    // ROSEY'S GARDEN (Set 3 Kobold rune, owner 2026-10-22): "When you cast a Ruby, give a random minion +4/+5
    // permanently." Once PER RUBY (`per`, the Trouble / Rosey ruling) and per copy held, each a fresh seeded pick among
    // the side's living minions. PERMANENT: `permaGain`, carried back at settle like Rosey's own gain. A plain buff,
    // never a Ruby, so no Ruby watcher (Rosey, this rune, a bounce) hears it: no loop.
    if (m.runeRoseysGarden && per > 0) {
      const copies = flagCopiesOf(side, 'runeRoseysGarden');
      let fired = false;
      for (let r = 0; r < per * copies; r++) {
        const pool = living(side);
        if (pool.length === 0) break;
        if (!fired) { fireTrigger('runeRoseysGarden', side); fired = true; }
        const pick = pool[rng.int(pool.length)]!;
        ctx.buffForGood(pick, ROSEYS_GARDEN_GAIN.attack, ROSEYS_GARDEN_GAIN.health, "Rosey's Garden"); // booked home under its giver's own name (R-PERMA-LABEL-01)
      }
    }
    void target;
  }
  // RUNE OF THE PALLBEARER (Set 3 design pass): every friendly UNDEAD death gives the left-most hand minion +2/+2 per copy.
  bus.on('avenge', (payload) => {
    const { side, victim } = payload as { side: Side; victim?: Minion };
    if (!victim || !modsFor(side).runePallbearer || !isUndeadMinion(victim)) return;
    const left = ctx.handHeldFor(side)[0];
    if (!left) return;
    const n = 2 * flagCopiesOf(side, 'runePallbearer');
    fireTrigger('runePallbearer', side);
    ctx.buffHand(left.uid, n, n, side, victim.uid);
  });
  /** RUNE OF THE METEOR STORM (owner pick 2026-09-27): a Star Crash just resolved on `target` → cast it again, once per
   *  copy, on a DIFFERENT random living friendly Celestial (a real cast, the rune as caster). The extra casts run under
   *  a latch, so they never repeat themselves (no loop). No other Celestial: nothing. */
  function runeMeteorStorm(side: Side, caster: Minion, target: Minion): void {
    if (meteorEchoing || !modsFor(side).runeMeteorStorm) return;
    const spell = cards['starcrash'];
    if (!spell?.spell) return;
    const others = (): Minion[] => living(side).filter((m) => m !== target && isTribeOf(m, 'celestial', cards));
    if (others().length === 0) return;
    meteorEchoing = true;
    try {
      fireTrigger('runeMeteorStorm', side);
      const shim = { ...caster, golden: false } as Minion;
      for (let k = 0; k < flagCopiesOf(side, 'runeMeteorStorm'); k++) {
        const pool = others();
        if (pool.length === 0) break;
        const pick = pickAutoTarget(rng, pool)!; // R-TARGET-07
        castInCombat(ctx, shim, () => {
          if (resolveCombatSpellCast(ctx, shim, spell, [pick])) emit({ type: 'sc', source: caster.uid, text: `Meteor Storm casts ${spell.name} again`, spellId: spell.id, rune: 'rune_meteor_storm', side });
        }, spell.id);
      }
    } finally { meteorEchoing = false; }
  }
  /** DEEP BREATHS: one rune cast of Growth through the attacking Dragon (an ungilded stand-in, so a Gilded attacker does
   *  not double it). `castInCombat` counts it as a real spell cast (counters, Queen Morro, watchers). */
  function runeCastGrowth(source: Minion): void {
    const spell = cards['growth'];
    if (!spell?.spell || !combatCastable(spell)) return;
    const caster = { ...source, golden: false } as Minion;
    nextStep();
    castInCombat(ctx, caster, () => {
      if (resolveCombatSpellCast(ctx, caster, spell, undefined)) {
        emit({ type: 'sc', source: source.uid, text: `Deep Breaths casts ${spell.name}`, spellId: spell.id, rune: 'rune_deep_breaths', side: source.side });
      }
    }, spell.id);
  }
  /** SET 3 DRAGON RUNES (owner 2026-10-21): one resolved combat Whisper cast (Whaloo, Whisp's echo), each repetition.
   *  BORROWED FLAME: a cast on a living friendly Dragon gives it the side's live value (per copy; a combat buff), then
   *  the value improves now (real time) and the gain carries home. SPELL TEMPERING: the carried meter ticks; every 4th
   *  cast raises the side's spell power +1/+1 per copy (live, carried home through the spell-power channel). */
  function dragonRunesWhisperCast(side: Side, _whisperId: string, target: Minion, casterUid: string): void {
    const m = modsFor(side);
    const carry = shoutCarry[side];
    if (m.runeBorrowedFlame && !target.dead && target.health > 0 && target.side === side && isTribeOf(target, 'dragon', cards)) {
      const v = (m.runeBorrowedFlame + (carry.borrowedFlameGain ?? 0)) * flagCopiesOf(side, 'runeBorrowedFlame');
      fireTrigger('runeBorrowedFlame', side);
      ctx.buff(target, v, v, 'Borrowed Flame');
      carry.borrowedFlameGain = (carry.borrowedFlameGain ?? 0) + ctx.improveRepsFor(side);
    }
    if (m.runeSpellTempering) {
      carry.whispersCast = (carry.whispersCast ?? 0) + 1;
      if (((m.runeSpellTemperingTick ?? 0) + carry.whispersCast) % DRAGON_RUNES_BASIC.spellTemperingPer === 0) {
        fireTrigger('runeSpellTempering', side);
        const n = ctx.improveRepsFor(side) * flagCopiesOf(side, 'runeSpellTempering');
        ctx.grantSpellPower(n, n, side, casterUid, 'rune_spell_tempering');
      }
    }
  }
  // ── SET 3 NEW HYBRID RUNES (owner review board 2026-11-23): the combat halves. Shop halves: sim/recruit.ts. ──
  /** RUNE OF GEM WHISPERS: a resolved combat Whisper cast on a living friendly minion also casts one plain Ruby on it per
   *  copy, through `playRubyOn` (the one combat Ruby primitive; the target is its own source, the Gemstorm convention). A
   *  combat Ruby (R-BUFF-PERM). The Ruby is not a Whisper, so it never re-enters this. */
  function gemWhispersCombat(side: Side, target: Minion): void {
    if (!modsFor(side).runeGemWhispers || target.dead || target.health <= 0 || target.side !== side) return;
    fireTrigger('runeGemWhispers', side);
    for (let k = 0; k < flagCopiesOf(side, 'runeGemWhispers') && !target.dead; k++) playRubyOn(ctx, target, target, 1, false);
  }
  /** RUNE OF BREWED WHISPERS: every Dwarven Ale cast in combat (each repetition its own) gets one random Whisper per copy,
   *  through `grantRandomWhispers` (the tier-gated pool, R-WHISPER-TIER-01). */
  function brewedWhispersCombat(side: Side, spellId: string): void {
    if (!ALE_IDS.includes(spellId) || !modsFor(side).runeBrewedWhispers) return;
    fireTrigger('runeBrewedWhispers', side);
    ctx.grantRandomWhispers?.(flagCopiesOf(side, 'runeBrewedWhispers'), side, 1, undefined);
  }
  /** RUNE OF THE HAUNTED HAND: a hand MINION that gained stats (`buffHand`, the one combat hand-gain chokepoint) raises the
   *  side's Undead Aura +1 Attack per copy, live and carried home (R-AURA-02), while the turn's cap has uses left
   *  (`hauntedHandLeft`, what the Shop left of the 5). Bounded by that cap, so an Aura rise that grows a hand card cannot loop. */
  function hauntedHandCombat(side: Side, cardId: string): void {
    const m = modsFor(side);
    if (!m.runeHauntedHand || cards[cardId]?.spell) return;
    if (hauntedHandUsed[side] >= (m.hauntedHandLeft ?? 0)) return;
    hauntedHandUsed[side] += 1;
    fireTrigger('runeHauntedHand', side);
    raiseUndeadAura(side, flagCopiesOf(side, 'runeHauntedHand'), 'Haunted Hand');
  }
  /** RUNE OF THE GUIDING STAR: one rune cast of Star Crash from a Celestial Echo, aimed at a random living friendly
   *  Celestial (none = no cast). The rune is the caster: an ungilded stand-in for the Echo body, so a Gilded Celestial
   *  does not double it, and `castInCombat` counts it as a real spell cast (spell counters, multi-cast, watchers). */
  function runeCastStarCrash(side: Side, source: Minion): void {
    const spell = cards['starcrash'];
    if (!spell?.spell) return;
    const cels = living(side).filter((m) => isTribeOf(m, 'celestial', cards));
    if (cels.length === 0) return;
    const caster = { ...source, golden: false } as Minion;
    nextStep();
    castInCombat(ctx, caster, () => {
      const pool = living(side).filter((m) => isTribeOf(m, 'celestial', cards));
      if (pool.length === 0) return;
      const target = pickAutoTarget(rng, pool)!; // R-TARGET-07
      if (resolveCombatSpellCast(ctx, caster, spell, [target])) {
        emit({ type: 'sc', source: source.uid, text: `Guiding Star casts ${spell.name}`, spellId: spell.id, rune: 'rune_guiding_star', side });
      }
    }, spell.id);
  }
  /** RUNE OF THE GROWING INFERNO (owner 2026-10-21): one rune cast of Growth per copy held, through the attacking
   *  Dragon's body as an UNGILDED stand-in (a Gilded Dragon does not double it; the rune is the caster). A real cast:
   *  `castInCombat` counts it (spell tallies, Queen Morro's extra casts, watchers) and `resolveCombatSpellCast` pays
   *  Growth's live value (spell power, Rune of Living Growth). Combat buffs only (R-BUFF-PERM). */
  function runeGrowingInferno(attacker: Minion): void {
    const spell = cards['growth'];
    if (!spell?.spell) return;
    const side = attacker.side;
    const caster = { ...attacker, golden: false } as Minion;
    for (let k = 0; k < flagCopiesOf(side, 'runeGrowingInferno'); k++) {
      nextStep();
      fireTrigger('runeGrowingInferno', side);
      castInCombat(ctx, caster, () => {
        if (resolveCombatSpellCast(ctx, caster, spell, undefined)) {
          emit({ type: 'sc', source: attacker.uid, text: `Growing Inferno casts ${spell.name}`, spellId: spell.id, rune: 'rune_growing_inferno', side });
        }
      }, spell.id);
    }
  }
  /** RUNEBIND FROM A RUNE (War Council, the Runebound Brood; owner 2026-10-21): one real combat Whisper cast of Runebind
   *  on `target` (`castWhisperInCombat`: counted, Morro-repeated, Whisp-echoed, Tamby-copied; its stats combat-only,
   *  its improve permanent and real time), the rune as the caster (the `sc` carries `rune`), at the plain value. */
  function runeCastRunebind(target: Minion, runeId: string, runeName: string): void {
    const def = cards['w4_runebind'];
    if (!def?.whisper || target.dead || target.health <= 0) return;
    castWhisperInCombat(ctx, target, target, def, 1, `${runeName} casts ${def.name}`, runeId);
  }
  /** RUNE OF CALL AND ANSWER, combat half: the left-most minion in this side's hand (the fight's hand snapshot, minus
   *  any summoned out) +2/+2 per copy, through `buffHand` (permanent, R-HAND-02; either side's hand). */
  function callAndAnswer(side: Side, sourceUid: string): void {
    const left = ctx.handHeldFor(side)[0];
    if (!left) return;
    const n = 2 * flagCopiesOf(side, 'runeCallAndAnswer');
    fireTrigger('runeCallAndAnswer', side);
    ctx.buffHand(left.uid, n, n, side, sourceUid);
  }
  // RUNE OF CALL AND ANSWER: a friendly SPIRIT Shout fire (the Rally half rides `bumpRally`).
  bus.on('battlecryTriggered', (payload) => {
    const { side, minion } = payload as { side: Side; minion?: Minion };
    if (minion && modsFor(side).runeCallAndAnswer && isTribeOf(minion, 'spirit', cards)) callAndAnswer(side, minion.uid);
  });
  // TWIN SUN OATH / RUNE OF THE DRAKE SKULL in combat (R-SHOUT-TRIGGER-01, cross-phase by default): "whenever you
  // trigger a Shout, give your left and right-most (Dragon) +X/+Y" hears a COMBAT Shout fire too, once per fire, like
  // the Shop half in `fireBattlecryTriggered`. A combat buff (for this fight), like the Starsong's. One body at both
  // ends is buffed once.
  bus.on('battlecryTriggered', (payload) => {
    const { side } = payload as { side: Side };
    const m = modsFor(side);
    const edges = (pool: Minion[]): Minion[] => (pool.length === 0 ? [] : [...new Set([pool[0]!, pool[pool.length - 1]!])]);
    if (m.shoutEdgeBuff) {
      const ends = edges(living(side));
      if (ends.length) { fireTrigger('twinSunOath', side); for (const e of ends) ctx.buff(e, m.shoutEdgeBuff.attack, m.shoutEdgeBuff.health, 'Twin Sun Oath'); }
    }
    if (m.shoutEdgeTribeBuff) {
      const t = m.shoutEdgeTribeBuff;
      const ends = edges(living(side).filter((c) => isTribeOf(c, t.tribe, cards)));
      if (ends.length) { fireTrigger('runeDrakeSkull', side); for (const e of ends) ctx.buff(e, t.attack, t.health, 'Drake Skull'); }
    }
  });
  // RUNE OF THE HERALDING STAR / THE STARSONG (Set 3 design pass): every friendly CELESTIAL Shout fire. The Heralding
  // Star banks +3/+3 for the Starform (settle applies it: the token lives in the Shop); the Starsong gives the living
  // Celestials +2/+2 now (a combat buff, for this fight). One payout per fire and per copy held.
  bus.on('battlecryTriggered', (payload) => {
    const { side, minion } = payload as { side: Side; minion?: Minion };
    if (!minion || !isTribeOf(minion, 'celestial', cards)) return;
    const m = modsFor(side);
    if (m.runeHeraldingStar) {
      const n = 3 * flagCopiesOf(side, 'runeHeraldingStar');
      fireTrigger('runeHeraldingStar', side);
      ctx.gainStarform(n, n, side, 'Heralding Star');
    }
    if (m.runeStarsong) {
      const n = 2 * flagCopiesOf(side, 'runeStarsong');
      fireTrigger('runeStarsong', side);
      for (const c of living(side)) if (isTribeOf(c, 'celestial', cards)) ctx.buff(c, n, n, 'Starsong');
    }
  });
  // Rune-granted run-wide AVENGE effects (no minion source): a bus handler fires every N friendly deaths. Rune of
  // Fury doubles them, matching how a minion's Avenge doubles (see registerEffect). Registered before the attack
  // loop so they catch every death.
  // `economy: true` marks a rune whose payoff is RUN state (spell power, Gold, a hand card, Fodder). Since
  // R-SYMMETRY-01 (2026-10-13) it fires identically for both sides — badge pulse included (side-tagged); the
  // enemy's payoff lands on `enemyCarry`. The flag is kept as documentation of where the payoff goes.
  const runeAvenge = (everyN: number, flag: string, mask: (m: QuestCombatMods, side: Side) => boolean, fire: (side: Side, victim?: Minion) => void, economy = false): void => {
    void economy;
    bus.on('avenge', (payload) => {
      const { side, count, victim } = payload as { side: Side; count: number; victim?: Minion };
      if (count % everyN !== 0) return;
      const m = modsFor(side);
      if (!mask(m, side)) return;
      fireTrigger(flag, side); // pulse the rune's badge when its Avenge fires
      // COPIES (Rune of Duplication, owner report 2026-08-06): a boolean flag can't say "twice", so the
      // copy count says it here. Two Rune of the Procession = two fires. `?? 1` keeps every single-copy run
      // byte-identical, and Rune of Fury multiplies the whole thing exactly as it always did.
      const copies = Math.max(1, m.flagCopies?.[flag] ?? 1);
      for (let c = 0; c < copies; c++) {
        fire(side, victim);
        // "your Avenge effects trigger twice" — per side, one extra fire per Fury copy held (owner 2026-08-27).
        if (m.runeFury) for (let k = 0; k < flagCopiesOf(side, 'runeFury'); k++) fire(side, victim);
      }
    });
  };
  // RUNE OF BODY COUNTING (owner 2026-09-25; 8 -> 6 on 2026-09-27): "When 6 friendly minions die" — a RUNNING death meter carried in from
  // the run (`runeBodyCountTick`, which the Shop's deaths advance too). NOT an Avenge (the text never says so), so
  // Rune of Fury does not double it. Every 8th death gets a random Undead (the side's pool, at or below its tier)
  // through the hand carry-back; one per copy held. Settle advances the run's meter by the fight's deaths.
  bus.on('avenge', (payload) => {
    const { side, count, victim } = payload as { side: Side; count: number; victim?: Minion };
    const m = modsFor(side);
    if (!m.runeBodyCounting || ((m.runeBodyCountTick ?? 0) + count) % BODY_COUNTING_DEATHS !== 0) return;
    nextStep();
    fireTrigger('runeBodyCounting', side);
    ctx.grantRandomMinion(flagCopiesOf(side, 'runeBodyCounting'), 'undead', side, undefined, victim?.uid);
  });
  // AN AVENGE (N) IS PER COMBAT (owner 2026-11-18, R-AVENGE-PER-COMBAT-01): "avenge (x): do not carry over combat to
  // combat. if it were 'when x minions die' that carries over, but avenge means it needs to happen in combat." The ONE
  // test every hero-level Ancient Avenge below uses: the fight's own friendly-death count (the bus `count`, 0 at the
  // start of every fight) reaching a multiple of N. The mods' `tick` (the old carried running count) is IGNORED here, so
  // a stored snapshot that still carries one fights by the same rule. A counter worded "When N friendly minions die"
  // (Rune of Body Counting, Braum × Death) is NOT an Avenge and keeps its carried tick.
  const avengeDue = (every: number, count: number): boolean => count % Math.max(1, every) === 0;
  // The CARRY-OVER counter ("When N friendly minions die": Braum × Death, and since the owner's 2026-11-19 ruling
  // R-ANCIENT-CARRYOVER-01 Gildmaster × Death and Cindy × Death too): the carried running count `tick` plus the fight's
  // own deaths reaching a multiple of N. Not an Avenge, so Rune of Fury never repeats one.
  const carriedDue = (every: number, tick: number, count: number): boolean => (tick + count) % Math.max(1, every) === 0;
  // ANCIENT OF WAR × Frantic Frank (owner 2026-09-30): "Avenge (3): Gain a Clearance stack." A hero-level Avenge, like
  // Cindara's Hoard: every `every`th friendly death this fight is one stack, gained right then (a `questTrigger` the
  // replay counts, so the power text ticks mid-fight, R-REALTIME-01), and Rune of Fury fires it again per copy. The
  // stacks are spent in the Shop (a Clearance past the turn's own use), so the total comes home as a carry-back.
  bus.on('avenge', (payload) => {
    const { side, count } = payload as { side: Side; count: number };
    const cs = modsFor(side).ancientClearanceStacks;
    if (!cs || count % Math.max(1, cs.every) !== 0) return;
    const fires = 1 + (modsFor(side).runeFury ? flagCopiesOf(side, 'runeFury') : 0);
    for (let k = 0; k < fires; k++) {
      clearanceStacksGained[side] += 1;
      fireTrigger(cs.flag, side);
    }
  });
  // ANCIENT OF DEATH × Nadja (owner 2026-10-06): "Goldspring becomes: Avenge (6): Gain 1 max gold." A hero Avenge on ONE
  // running count across Shop and combat (`tick` carried in, the Xerox Death shape). Each fire is shown right then (a
  // `maxGold` float on the death that paid it + a `questTrigger`); the max Gold itself is paid at settle from the
  // carried-back fire count. Rune of Fury fires it again, like every hero Avenge.
  bus.on('avenge', (payload) => {
    const { side, count, victim } = payload as { side: Side; count: number; victim?: Minion };
    const mg = modsFor(side).ancientMaxGoldAvenge;
    if (!mg || !avengeDue(mg.every, count)) return;
    const fires = 1 + (modsFor(side).runeFury ? flagCopiesOf(side, 'runeFury') : 0);
    for (let k = 0; k < fires; k++) {
      maxGoldAvengeFires[side] += 1;
      if (victim) emit({ type: 'maxGold', target: victim.uid, side, amount: mg.gold });
      fireTrigger(mg.flag, side);
    }
  });
  // ANCIENT OF DEATH × Xerox (owner 2026-10-02): "Avenge (5): Summon a copy of your highest attack minion." A hero Avenge
  // on ONE running count across Shop and combat (`tick` carried in: the Rune of Body Counting meter shape). Each fire
  // summons an exact copy of the highest-Attack living minion (ties: the left-most) beside it, room permitting; Rune of
  // Fury fires it again, like every hero Avenge.
  bus.on('avenge', (payload) => {
    const { side, count, victim } = payload as { side: Side; count: number; victim?: Minion };
    const xa = modsFor(side).ancientXeroxAvenge;
    if (!xa || !avengeDue(xa.every, count)) return;
    const fires = 1 + (modsFor(side).runeFury ? flagCopiesOf(side, 'runeFury') : 0);
    for (let k = 0; k < fires; k++) {
      if (occupied(side) >= 7) return;
      const src = xeroxTop(side, 'attack');
      if (!src) return;
      nextStep();
      ancientProc(side); // XEROX × DEATH fires (R-FX-ANCIENT-PROC-01)
      emit({ type: 'sc', source: victim?.uid ?? src.uid, text: `${xa.label}: a copy of ${src.name}`, side, heroPower: true });
      xeroxCopy(side, src);
    }
  });
  const gorrAvengePaid: Record<Side, number> = sideReset(() => ({ player: 0, enemy: 0 }));
  // ANCIENT OF DEATH × Gorr (owner 2026-10-02): "Avenge (6): Get a copy of a minion you bought last turn." The Xerox Death
  // running count; each fire a plain copy of a random last-turn buy to hand (none bought: nothing). Rune of Fury repeats.
  bus.on('avenge', (payload) => {
    const { side, count, victim } = payload as { side: Side; count: number; victim?: Minion };
    const ga = modsFor(side).ancientGorrAvenge;
    if (!ga || ga.ids.length === 0 || !(ga.carry ? carriedDue(ga.every, ga.tick, count) : avengeDue(ga.every, count))) return;
    // EMERALD WARDEN × DEATH (ancient pass 1): "once per turn". `limit` = the triggers this fight may still pay; Rune of
    // Fury still repeats a paying trigger.
    if (ga.limit !== undefined && gorrAvengePaid[side] >= ga.limit) return;
    gorrAvengePaid[side] += 1;
    if (ga.flag) fireTrigger(ga.flag, side);
    const fires = 1 + (!ga.carry && modsFor(side).runeFury ? flagCopiesOf(side, 'runeFury') : 0);
    const draw = grantRngFor(side);
    for (let k = 0; k < fires; k++) {
      ancientProc(side); // GORR / MERRIN / EMERALD WARDEN × DEATH fires, one per Fury repeat (R-FX-ANCIENT-PROC-01)
      if (ga.rubies) ctx.grantRubies(ga.rubies, side, victim?.uid); // FIBBSY × DEATH: Rubies, minted at settle with the live Ruby strength
      else ctx.grantToHand(ga.ids[draw.int(ga.ids.length)]!, side, victim?.uid);
    }
  });
  // ANCIENT OF DEATH × Guardian (owner 2026-12-29): "Avenge (3): give a random friendly minion Ward." Each fire picks a living
  // friendly minion without Ward (all warded: nothing). Rune of Fury repeats.
  bus.on('avenge', (payload) => {
    const { side, count } = payload as { side: Side; count: number };
    const wa = modsFor(side).ancientWardAvenge;
    if (!wa || !avengeDue(wa.every, count)) return;
    const fires = 1 + (modsFor(side).runeFury ? flagCopiesOf(side, 'runeFury') : 0);
    const draw = grantRngFor(side);
    for (let k = 0; k < fires; k++) {
      const open = boards[side].filter((m) => !m.dead && m.health > 0 && !m.divineShield);
      nextStep();
      ancientProc(side); // GUARDIAN × DEATH fires (R-FX-ANCIENT-PROC-01)
      if (open.length === 0) continue;
      const m = open[draw.int(open.length)]!;
      m.divineShield = true;
      if (!m.keywords.includes('DS')) m.keywords.push('DS');
      emit({ type: 'shieldUp', target: m.uid });
    }
  });
  // CINDY × ANCIENT OF DEATH (Duos only, owner 2026-11-14, R-ANCCINDY-01; R-ANCIENT-CARRYOVER-01 2026-11-19: now "When 15
  // friendly minions die", `carry`, the tick counts and Fury does not repeat it): was "Avenge (15): give your teammate a
  // Goldcrafter." The Xerox Death running count; each fire sends the gift to the TEAMMATE at once (`sendTeam`: a
  // `teamSend` event on the death that paid it, so the stream leaves that body in real time). Rune of Fury repeats.
  bus.on('avenge', (payload) => {
    const { side, count, victim } = payload as { side: Side; count: number; victim?: Minion };
    const mg = modsFor(side).ancientMateGiftAvenge;
    if (!mg || !(mg.carry ? carriedDue(mg.every, mg.tick, count) : avengeDue(mg.every, count))) return;
    const fires = 1 + (!mg.carry && modsFor(side).runeFury ? flagCopiesOf(side, 'runeFury') : 0);
    for (let k = 0; k < fires; k++) {
      ancientProc(side); // CINDY × DEATH fires (Rune of Fury repeats included) (R-FX-ANCIENT-PROC-01)
      if (victim) emit({ type: 'sc', source: victim.uid, text: `${mg.label}: ${(mg.gift.kind === 'gift' && mg.gift.cardId ? cards[mg.gift.cardId]?.name : undefined) ?? 'a gift'} for your teammate`, side, heroPower: true });
      ctx.sendTeam?.({ ...mg.gift }, false, true, side, victim?.uid);
    }
  });
  // ANCIENT OF DEATH × Braum (owner 2026-10-06): "When 16 friendly minions die, get a random Gilded minion." The Rune of
  // Body Counting shape (a running count carried in, NOT an Avenge, so Rune of Fury does not repeat it): every Nth death
  // sends a random minion at or below the side's tier to hand, live; settle gilds it (`handGilds`).
  bus.on('avenge', (payload) => {
    const { side, count, victim } = payload as { side: Side; count: number; victim?: Minion };
    const bd = modsFor(side).ancientBramDeaths;
    if (!bd || !carriedDue(bd.every, bd.tick, count)) return;
    ancientProc(side); // Braum × Death fired (R-FX-ANCIENT-PROC-01)
    const idx = handGrants[side].length;
    nextStep();
    ctx.grantRandomMinion(1, undefined, side, undefined, victim?.uid);
    if (handGrants[side].length > idx) {
      (shoutCarry[side].handGilds ??= []).push(idx);
      // The combat hand entry is gilded the way settle gilds it (`gildMinion`: + the printed stats, Gilded).
      const e = grantedEntry(side, idx);
      const def = e ? cards[e.cardId] : undefined;
      if (e && def && !e.golden && canBeGilded(def)) { const own = gildEnchantGain(def, stateOf(side).cardBuffs?.[def.id]); e.attack += def.attack + own.attack; e.health += def.health + own.health; e.golden = true; }
    }
  });
  // ANCIENT OF DEATH × Brackus (owner 2026-10-06): "Avenge (3) Give all Tier 7 minions +6/+6." (owner: "this works in
  // hand/shop"). The Xerox Death running count. Each fire: the living Tier 7 bodies gain it PERMANENTLY (`permaGain`, the
  // Indy War carry-back), and a `questTrigger` pulse that settle counts to pay the hand and the Shop (so it pulses with
  // no Tier 7 on the board too). Rune of Fury fires it again.
  bus.on('avenge', (payload) => {
    const { side, count } = payload as { side: Side; count: number };
    const ba = modsFor(side).ancientBrackusAvenge;
    if (!ba || !avengeDue(ba.every, count)) return;
    const fires = 1 + (modsFor(side).runeFury ? flagCopiesOf(side, 'runeFury') : 0);
    for (let k = 0; k < fires; k++) {
      nextStep();
      fireTrigger(ba.flag, side);
      for (const m of boards[side]) {
        const d = cards[m.cardId];
        if (m.dead || m.health <= 0 || !d || d.spell || !(ba.tiers ?? [7]).includes(d.tier)) continue; // ancient pass 1: Tiers 5 and 6
        ctx.buffForGood(m, ba.attack, ba.health, ba.label); // booked home under its giver's own name (R-PERMA-LABEL-01)
      }
    }
  });
  // ANCIENT OF DEATH × Rayse (owner 2026-10-09): "Avenge (4): Summon a 1/1 Sprout and improve this." The Xerox Death
  // running count. Each fire summons the Sprout at the CURRENT size (a real combat summon, so Empowering Vines' +2/+3
  // and Taunt land on it), then the size grows by 1; the `questTrigger` pulse is what settle counts to bank the growth.
  // Rune of Fury fires it again, like every hero Avenge.
  const sproutSize: Record<Side, number> = sideReset(() => ({
    player: modsFor('player').ancientSproutAvenge?.size ?? 1,
    enemy: modsFor('enemy').ancientSproutAvenge?.size ?? 1,
  }));
  bus.on('avenge', (payload) => {
    const { side, count, victim } = payload as { side: Side; count: number; victim?: Minion };
    const sp = modsFor(side).ancientSproutAvenge;
    if (!sp || !avengeDue(sp.every, count)) return;
    const def = cards[sp.cardId];
    if (!def) return;
    const fires = 1 + (modsFor(side).runeFury ? flagCopiesOf(side, 'runeFury') : 0);
    for (let k = 0; k < fires; k++) {
      const n = Math.max(1, sproutSize[side]);
      nextStep();
      fireTrigger(sp.flag, side);
      if (victim) emit({ type: 'sc', source: victim.uid, text: `${sp.label}: a ${n}/${n} ${def.name}`, side, heroPower: true });
      summonMinion(side, def, undefined, undefined, false, false, { attack: n, health: n, maxHealth: n });
      sproutSize[side] = n + 1;
    }
  });
  // ANCIENT OF DEATH × Cassen (owner 2026-10-09; Avenge (5) since 2026-11-19): "Avenge (7): advance your commission 1 turn." The Xerox Death running
  // count; each fire (Rune of Fury repeats) is a `questTrigger` pulse, counted at settle to move the commission.
  bus.on('avenge', (payload) => {
    const { side, count, victim } = payload as { side: Side; count: number; victim?: Minion };
    const ap = modsFor(side).ancientAvengePulse;
    if (!ap || !avengeDue(ap.every, count)) return;
    const fires = 1 + (modsFor(side).runeFury ? flagCopiesOf(side, 'runeFury') : 0);
    for (let k = 0; k < fires; k++) {
      nextStep();
      fireTrigger(ap.flag, side);
      if (victim) emit({ type: 'sc', source: victim.uid, text: ap.label, side, heroPower: true });
    }
  });
  // ROSSLER — HANDSOME (owner 2026-12-03, R-HERO-ROSSLER-02): "Avenge (3): Fully heal all damaged Allies in combat. (2
  // times per combat)". A per-combat hero Avenge (R-AVENGE-PER-COMBAT-01): every `every`th friendly death this fight
  // restores each living friendly minion below its max Health to that max, one `heal` event per body (the bespoke FX
  // binds to it). Rune of Fury repeats a fire, like every hero Avenge, and every fire (a repeat included, and one that
  // found nobody hurt) spends one of the `perCombat` charges. Each fire pulses `flag` so the replay counts it live.
  const handsomeFired: Record<Side, number> = sideReset(() => ({ player: 0, enemy: 0 }));
  bus.on('avenge', (payload) => {
    const { side, count } = payload as { side: Side; count: number };
    const hs = modsFor(side).rosslerHandsome;
    if (!hs || !avengeDue(hs.every, count)) return;
    const fires = 1 + (modsFor(side).runeFury ? flagCopiesOf(side, 'runeFury') : 0);
    for (let k = 0; k < fires; k++) {
      if (handsomeFired[side] >= Math.max(0, hs.perCombat)) return;
      handsomeFired[side] += 1;
      nextStep(); // its own beat, after the death that paid it
      fireTrigger(hs.flag, side);
      const heals: { target: string; health: number; amount: number }[] = [];
      for (const m of boards[side]) {
        if (m.dead || m.health <= 0) continue;
        const max = m.maxHealth ?? m.health;
        if (m.health >= max) continue;
        heals.push({ target: m.uid, health: max, amount: max - m.health });
        m.health = max;
      }
      if (heals.length > 0) emit({ type: 'heal', side, label: hs.label, heals });
    }
  });
  // UNITED FRONT's grant (Emissary), the one entry point: one random living friendly minion of each type gains +n/+n, the
  // Five Banners rule (an All-types body always collects; every other body, in random order, claims the first type nobody
  // has claimed yet, R-ONE-PER-TRIBE-RANDOM-01). Returned in board order.
  // `all` (Emissary × Ancient of Bonds): every living friendly minion collects instead. Returns false when nobody did.
  function unitedFrontRecipients(side: Side, all?: boolean): Minion[] {
    const alive = boards[side].filter((m) => !m.dead && m.health > 0);
    if (all) return alive;
    const recipients = new Set<Minion>();
    const taken = new Set<string>();
    for (const m of randomClaimOrder(rng, alive)) {
      if (cards[m.cardId]?.universalTribe) { recipients.add(m); continue; }
      for (const t of [m.tribe, m.tribe2]) {
        if (!t || t === 'neutral' || taken.has(t)) continue;
        taken.add(t);
        recipients.add(m);
        break;
      }
    }
    return alive.filter((m) => recipients.has(m));
  }
  function fireUnitedFront(side: Side, n: number, all?: boolean): boolean {
    const recipients = n > 0 ? unitedFrontRecipients(side, all) : [];
    if (recipients.length === 0) return false;
    nextStep(); fireTrigger('unitedFront', side);
    for (const m of recipients) ctx.buff(m, n, n, 'United Front');
    return true;
  }
  // ANCIENT OF DEATH × Emissary (owner 2026-11-10): "Avenge (4): Trigger United Front." A hero Avenge on ONE running count
  // across Shop and combat (`tick` carried in, the Xerox Death shape). Each fire is a full United Front at the LIVE spell
  // count (spells cast this game, this fight's included). Rune of Fury fires it again, like every hero Avenge.
  bus.on('avenge', (payload) => {
    const { side, count } = payload as { side: Side; count: number };
    const uf = modsFor(side).ancientFrontShape;
    const av = uf?.avenge;
    if (!uf || !av || !avengeDue(av.every, count)) return;
    const fires = 1 + (modsFor(side).runeFury ? flagCopiesOf(side, 'runeFury') : 0);
    for (let k = 0; k < fires; k++) { ancientProc(side); fireUnitedFront(side, spellTotals[side] * Math.max(1, av.mult), uf.all); } // EMISSARY × DEATH fires (R-FX-ANCIENT-PROC-01)
  });
  // ANCIENT OF DEATH × Tradesman (owner 2026-10-02): "Avenge (3): Gain a free Refresh." A hero Avenge on ONE running
  // count across Shop and combat (`tick` carried in, the Xerox Death shape). Each fire banks a free Refresh right then
  // (`grantFreeRolls`, the Gryphon carry-back) and pulses a `questTrigger` the replay counts for the live text. Rune of
  // Fury fires it again, like every hero Avenge.
  bus.on('avenge', (payload) => {
    const { side, count } = payload as { side: Side; count: number };
    const ra = modsFor(side).ancientRefreshAvenge;
    if (!ra || !avengeDue(ra.every, count)) return;
    const fires = 1 + (modsFor(side).runeFury ? flagCopiesOf(side, 'runeFury') : 0);
    for (let k = 0; k < fires; k++) {
      ctx.grantFreeRolls(1, side);
      fireTrigger(ra.flag, side);
    }
  });
  // ANCIENT OF DEATH × Re-Pete (owner 2026-10-02): "Get a copy of the last minion that died in combat." The avenge bus
  // emits once per friendly death (a Rise / Rebirth return still died), so the latest emission is the last death. Paid
  // as the fight ends (below the attack loop).
  const lastFriendlyDeath: Record<Side, { cardId: string; uid: string } | undefined> = sideReset(() => ({ player: undefined, enemy: undefined }));
  bus.on('avenge', (payload) => {
    const { side, victim } = payload as { side: Side; victim?: Minion };
    if (victim && modsFor(side).ancientLastDeathCopy) lastFriendlyDeath[side] = { cardId: victim.cardId, uid: victim.uid };
  });
  // Combat avenge runes — PER SIDE (a served enemy runs its own): Broodpit + Spearline summon to their own side.
  runeAvenge(BROODPIT_AVENGE, 'runeBroodpit', (m) => !!m.runeBroodpit, (side) => { // Avenge (5): summon 2 Imps with Taunt (owner 2026-12-03, was 4)
    const imp = cards['impscrap'];
    if (imp) { nextStep(); for (let i = 0; i < 2; i++) summonMinion(side, imp, undefined, ['T']); }
  });
  // CINDARA — HOARD. Avenge (4): summon a Whelp that strikes immediately, then improve every Whelp on that
  // side by +2/+2. Registered through `runeAvenge` like the rune Avenges, so it inherits the modulo, the
  // per-side mask and the Rune of Fury re-fire for free.
  //
  // ORDER IS LOAD-BEARING (owner ruling 2026-08-23: "both whelps would be 5/5"). Summon at the CURRENT level,
  // then buff the Whelps that were ALREADY out, then raise the level. The new Whelp defers onto the
  // immediate-attack queue and is not on the board yet, so it cannot receive the retroactive buff — but it was
  // minted at the level the buff brings everyone else up TO, so they converge exactly. Walk it through:
  //   fire 1 → level 0: Whelp A lands 1/1, nobody to buff, level → 2
  //   fire 2 → level 2: Whelp B lands 3/3, A buffed to 3/3, level → 4   (both 3/3 ✓)
  //   fire 3 → level 4: Whelp C lands 5/5, A+B buffed to 5/5, level → 6 (all 5/5 ✓)
  // The base stats ride on a CLONED def rather than `copyStats`, because `placeSummon` skips `applyAuras` for
  // an exact copy — a copyStats Whelp would silently miss the side's Dragon auras.
  //
  // CINDARA'S ANCIENTS (owner 2026-12-05) all go through `hoardFire`, the one body: Bonds widens the step, War widens who is
  // buffed, Genesis hands a Whelp out on the fight's first fire and grows the Whelps in hand, Time fires it at Start of
  // Combat. Death and Fortune hang off the Whelps themselves (below, and in `placeSummon`).
  // A hoisted declaration, not a const: Time calls it from Start of Combat, which runs before this line is reached.
  function hoardFire(side: Side): void {
    const base = cards['cindarawhelp'];
    if (!base) return;
    const lvl = hoardLevel[side];
    const ah = modsFor(side).ancientHoard;
    const step = Math.max(0, ah?.step ?? 2);
    nextStep();
    if (ah?.step !== undefined || ah?.allDragons) ancientProc(side); // CINDARA × BONDS / WAR shapes this fire (R-FX-ANCIENT-PROC-01)
    summonMinion(side, { ...base, attack: base.attack + lvl.attack, health: base.health + lvl.health }, undefined, undefined, false, true);
    for (const m of boards[side]) {
      if (m.dead || m.health <= 0) continue;
      if (ah?.allDragons ? !isTribeOf(m, 'dragon', cards) : m.cardId !== 'cindarawhelp') continue;
      ctx.buff(m, step, step, 'Hoard');
    }
    // A Cindara Whelp in hand (Genesis put it there) keeps growing with Hoard: permanent, like every combat hand gain.
    for (const h of ctx.handHeldFor(side)) if (h.cardId === 'cindarawhelp') ctx.buffHand(h.uid, step, step, side);
    lvl.attack += step; lvl.health += step;
    hoardFires[side] += 1;
    if (ah?.genesis && hoardFires[side] === 1) {
      ancientProc(side); // CINDARA × GENESIS fires
      const idx = handGrants[side].length;
      ctx.grantToHand('cindarawhelp', side);
      // Minted at the 1/1 base: lift it to the size Hoard is at now, so it matches the Whelps on the board.
      if (handGrants[side].length > idx) ctx.buffHand(handGrantUid(idx), lvl.attack, lvl.health, side);
    }
  }
  runeAvenge(4, 'hoard', (m) => !!m.hoard, (side) => { hoardFire(side); });
  // CINDARA × DEATH: the side's first Cindara Whelp to die this fight comes back at the current Hoard size, full Health,
  // where it died, and attacks at once. Once per combat per side; the returned Whelp is a fresh summon (Fortune pays it).
  bus.on('avenge', (payload) => {
    const { side, victim } = payload as { side: Side; count: number; victim?: Minion };
    if (!victim || victim.cardId !== 'cindarawhelp' || hoardRiseUsed[side] || !modsFor(side).ancientHoard?.rise) return;
    const base = cards['cindarawhelp'];
    if (!base) return;
    hoardRiseUsed[side] = true;
    const lvl = hoardLevel[side];
    nextStep();
    ancientProc(side); // CINDARA × DEATH fires
    summonMinion(side, { ...base, attack: base.attack + lvl.attack, health: base.health + lvl.health }, victim.uid, undefined, false, true);
  });
  // RUNE OF THE SOUL TOLL (Set 3 design pass, owner 2026-09-27): Avenge (4) raises the Undead Aura +1 Attack.
  runeAvenge(4, 'runeSoulToll', (m) => !!m.runeSoulToll, (side) => { nextStep(); raiseUndeadAura(side, 1, 'Soul Toll'); });
  // FINAL UTTERANCE (Set 3 Dragon runes, owner 2026-10-21): Avenge (4), a random Whisper (the gated pool: your tier and
  // below, owners in your set) and a random Shop Spell (the side's pool at its tier), both to hand at settle.
  runeAvenge(4, 'runeFinalUtterance', (m) => !!m.runeFinalUtterance, (side) => {
    nextStep();
    ctx.grantRandomWhispers?.(1, side, 1, undefined);
    ctx.grantRandomSpell(1, side, undefined);
  });
  // EMBER INHERITANCE (Set 3 Dragon runes, owner 2026-10-21): the side's FIRST friendly Dragon with an Echo to die this
  // fight gives its Attack at death to the left-most living friendly Dragon, once per copy (a combat buff). The latch
  // is spent by that first death even when no Dragon is left to inherit.
  bus.on('avenge', (payload) => {
    const { side, victim } = payload as { side: Side; count: number; victim?: Minion };
    if (!victim || emberInheritanceUsed[side] || !modsFor(side).runeEmberInheritance) return;
    if (!isTribeOf(victim, 'dragon', cards) || !victim.effects.some(isEchoEffect)) return;
    emberInheritanceUsed[side] = true;
    const heir = living(side).find((m) => m !== victim && isTribeOf(m, 'dragon', cards));
    const atk = Math.max(0, victim.attack);
    if (!heir || atk <= 0) return;
    nextStep();
    fireTrigger('runeEmberInheritance', side);
    ctx.buff(heir, atk * flagCopiesOf(side, 'runeEmberInheritance'), 0, victim.uid);
  });
  runeAvenge(4, 'runeSpearline', (m) => !!m.runeSpearline, (side) => { // summon a Spear Warden that attacks immediately
    const knit = cards['knit'];
    if (knit) { nextStep(); summonMinion(side, knit, undefined, undefined, false, true); }
  });
  // GOLEMING (Set 3 Kobold rune, owner 2026-10-22): "Avenge (5): Summon a Gemheart Golem and cast 6 Rubies on it." A PLAIN
  // summon of the printed token (not a "when you have space" queue): a full board loses the Golem, and the Rubies with
  // it. The 6 plain Rubies go through `playRubyOn` (the Golem casts them on itself), so the side's Ruby strength, the
  // Paragon, Rosey / Rosey's Garden and every Ruby watcher see real casts. A Golem whose landing is deferred (it attacks
  // immediately) gets them as it lands (`rubiesOnLanding`). Combat-only: the Golem and its Rubies last the fight.
  // UNDYING LEGION (Set 3 Undead rune, owner rework 2026-11-23): "Avenge (5): get a random Undead minion and summon it
  // from hand." The Body Counting grant (`grantRandomMinion`: a random Undead from the side's pool at or below its tier,
  // through the hand carry-back), then the Spirit hand-summon path (`summonCopyFromHand`): a copy lands at the card's
  // hand stats and the card stays in hand. A full hand (the grant does not enter the combat hand) or a full board: the
  // card is still granted, nothing is summoned. A `runeAvenge`, so Rune of Fury repeats it.
  runeAvenge(SET3_UNDEAD_RUNES.undyingLegionAvenge, 'runeUndyingLegion', (m) => !!m.runeUndyingLegion, (side, victim) => {
    const before = grantedHand[side].length;
    nextStep();
    ctx.grantRandomMinion(1, 'undead', side, undefined, victim?.uid);
    const entry = grantedHand[side].length > before ? grantedHand[side][grantedHand[side].length - 1] : undefined;
    if (entry) { nextStep(); ctx.summonCopyFromHand(side, entry.uid, undefined); }
  });
  runeAvenge(GOLEMING_AVENGE, 'runeGoleming', (m) => !!m.runeGoleming, (side) => {
    const golemDef = cards['gemheart-shard'];
    if (!golemDef) return;
    nextStep();
    const golem = summonMinion(side, golemDef, undefined);
    if (boards[side].includes(golem)) { nextStep(); playRubyOn(ctx, golem, golem, GOLEMING_RUBIES); }
    else if (pendingAttackOnSummon.some((p) => p.summon?.minion === golem)) rubiesOnLanding.set(golem, GOLEMING_RUBIES);
  });
  // Economy avenge runes — the payoff is RUN state (spell power / max Gold / a hand card / Fodder). The player's
  // fires as always; the enemy's fires silently into `enemyCarry` (see `runeAvenge`'s `economy` flag).
  // ANCIENT OF DEATH × Hunch (owner 2026-09-30): "Avenge (4) Improve your spells by +1/+1." The Rune of Appraisal
  // shape through the same Avenge bus: every `every`th friendly death this fight, Rune of Mastery's improve reps and
  // one extra fire per Rune of Fury copy. Sourced at the death that completed the count, so the replay's
  // "+A/+H Spell Power" narration (and every live spell number) ticks on that beat (R-REALTIME-01). Owner 2026-09-30:
  // the flourish plays AT THE HERO POWER, not on the board, so the narration is stamped `heroPower` and the grant
  // itself goes through silently (no body-anchored narration).
  bus.on('avenge', (payload) => {
    const { side, count, victim } = payload as { side: Side; count: number; victim?: Minion };
    const d = modsFor(side).ancientAvengeSpells;
    if (!d || !avengeDue(d.every, count)) return; // per combat (R-AVENGE-PER-COMBAT-01)
    const fires = 1 + (modsFor(side).runeFury ? flagCopiesOf(side, 'runeFury') : 0);
    for (let k = 0; k < fires; k++) {
      ancientProc(side); // HUNCH × DEATH fires (R-FX-ANCIENT-PROC-01)
      const r = ctx.improveRepsFor(side);
      const a = d.attack * r, h = d.health * r;
      ancientSpellImproved[side].attack += a;
      ancientSpellImproved[side].health += h;
      ctx.grantSpellPower(a, h, side, undefined);
      emit({ type: 'sc', source: victim?.uid ?? '', text: `+${a}/+${h} Spell Power`, side, heroPower: true });
    }
  });
  runeAvenge(3, 'runeAppraisal', (m) => !!m.runeAppraisal, (side) => { const r = ctx.improveRepsFor(side); ctx.grantSpellPower(r, r, side, undefined, 'rune_appraisal'); }, true); // "improve your spells +1/+1" — ×2 under Rune of Mastery
  // Batch 5 (owner sheet 2026-07-30). All three go through `runeAvenge`, which already owns the modulo, the
  // per-side mask and the Rune of Fury re-fire — so these are registrations, not new machinery.
  runeAvenge(4, 'runeLastCall', (m) => !!m.runeLastCall, (side) => {
    // A set without the Ales grants nothing rather than injecting cards the run could never otherwise see.
    // Owner 2026-08-11: Avenge(4), TWO Ales. The enemy's picks come off its side stream (`grantRngFor`).
    const ales = ctx.poolCards(side).filter((c) => ALE_IDS.includes(c.id));
    if (ales.length > 0) for (let i = 0; i < 2; i++) ctx.grantToHand(grantRngFor(side).pick(ales).id, side, undefined);
  }, true);
  runeAvenge(3, 'runeCinderLedger', (m) => !!m.runeCinderLedger, (side) => {
    const n = modsFor(side).runeCinderLedger ?? 6;
    // Run-wide + carried back, the same channel Imp King uses — either side, live (R-SYMMETRY-01: the enemy's
    // Imp Aura used to stay frozen while only its carry-back grew).
    ctx.grantImpBuff(n, n, side);
  }, true);
  // Rune of Counterpoint — Avenge (1), i.e. EVERY friendly death, sends your left-most in for a free swing.
  //
  // Routed through `runeAvenge` + `ctx.attackNow` deliberately. An earlier cut queued the strike straight from
  // the death handler and it never resolved into an attack: measured identical to baseline across two board
  // shapes, through three different queueing attempts. Solaris Fang has done exactly this from an Avenge for
  // ages, so the working path was the avenge dispatch, not the raw death site — this uses that.
  runeAvenge(1, 'runeCounterpoint', (m) => !!m.runeCounterpoint, (side) => {
    const lead = boards[side].find((m) => !m.dead && m.health > 0 && m.attack > 0);
    if (lead) ctx.attackNow?.(lead, false);
  });
  runeAvenge(3, 'runeHuntingBell', (m) => !!m.runeHuntingBell, (side) => {
    // Left-MOST rally-capable body, so which minion answers the bell is a seating decision rather than RNG.
    const lead = boards[side].find(canRally);
    if (!lead) return;
    nextStep();
    fireFreeRally(lead, side);
  });
  runeAvenge(3, 'runeCarrionCoin', (m) => !!m.runeCarrionCoin, (side) => {
    // Rune of Carrion Coin: every 3rd friendly death (balance 9/23, was 4th) hands over a random Shop spell. `grantRandomSpell` is
    // the shared grant Badgington's Rally uses — it already picks from the run's pinned pool, respects the
    // hand cap and carries back at settle, for either side.
    nextStep();
    ctx.grantRandomSpell(1, side, undefined);
  });
  runeAvenge(3, 'runeEngraving', (m) => !!m.runeEngraving, (side) => {
    // Rune of Engraving: the side's Rubies permanently give +1 more Health. Routed through gainRubyBonus —
    // the same channel Veinbreaker uses — so the "+0/+1 Ruby Power" narration, the live flourish and the
    // permanent carry-back all ride for free.
    nextStep();
    ctx.gainRubyBonus(0, 1, side, undefined);
  });
  // RUNE OF SHIFTING FACETS: the Engraving's Avenge with a MOVING axis. The axis in force is decided in the
  // shop (it alternates at every turn setup) and rides in on the mod, so a fight always resolves the half the
  // rune card was advertising. Same `gainRubyBonus` channel, so the narration, flourish and carry-back are free.
  runeAvenge(3, 'runeShiftingFacets', (m) => !!m.runeShiftingFacets, (side) => {
    const axis = modsFor(side).runeShiftingFacets;
    if (!axis) return;
    nextStep();
    ctx.gainRubyBonus(axis === 'attack' ? 1 : 0, axis === 'health' ? 1 : 0, side, undefined);
  });
  // RUNE OF THE DEEPENING VEIN: Engraving + Gemstorm in one Avenge — improve Rubies on BOTH axes, then play a
  // real Ruby on every friendly Kobold (the `playRubyOn` primitive, so the Paragon multiplier, the target's
  // on-Ruby watchers both fire). Improving FIRST is deliberate: the Rubies it
  // plays are worth the new, larger line.
  runeAvenge(3, 'runeDeepeningVein', (m) => !!m.runeDeepeningVein, (side) => {
    nextStep();
    ctx.gainRubyBonus(1, 1, side, undefined);
    const kobolds = boards[side].filter((m) => !m.dead && m.health > 0 && (m.tribe === 'kobold' || m.tribe2 === 'kobold' || (!!m.universalTribe || !!cards[m.cardId]?.universalTribe)));
    for (const k of kobolds) playRubyOn(ctx, k, k, 1);
  });
  runeAvenge(2, 'runeGemstorm', (m) => !!m.runeGemstorm, (side) => {
    // "PLAY 2 Rubies", so it goes through the real Ruby-play primitive — which folds in the side's Ruby
    // strength (a late-run Gemstorm pays full value rather than 1/1s), Deepdelve Paragon's multiplier, the
    // target's `onRubyPlayed` listeners and the `rubyGain` ledger. The original
    // hand-rolled `ctx.buff` here carried only the first of those, which is why the Paragon was silently not
    // amplifying Gemstorm's Rubies (owner report 2026-08-06). Each Kobold is the play's own source: the rune
    // has no body on the board, and the side/attribution are what the primitive actually reads.
    const n = modsFor(side).runeGemstorm ?? 2;
    const kobolds = boards[side].filter((m) => !m.dead && m.health > 0 && isTribeOf(m, 'kobold', cards)); // R-ALL-TYPES-EVERYWHERE-01
    if (kobolds.length === 0) return;
    nextStep();
    for (const k of kobolds) playRubyOn(ctx, k, k, n);
  });
  runeAvenge(4, 'runeProcession', (m) => !!m.runeProcession, (side) => {
    // Right-most LIVING body: doubling a corpse would read as the rune doing nothing.
    const living = boards[side].filter((m) => !m.dead && m.health > 0);
    const tail = living[living.length - 1];
    if (!tail) return;
    nextStep();
    ctx.buff(tail, tail.attack, tail.health, 'Procession');
  });
  // +1 max Gold, logged as a `maxGold` on the death that paid it (R-COMBAT-GOLD-EVENT-01: the forecast ticks now).
  runeAvenge(4, 'runeSoulTaxes', (m) => !!m.runeSoulTaxes, (side, victim) => {
    ctx.grantMaxGold(1, side);
    if (victim) emit({ type: 'maxGold', target: victim.uid, side, amount: 1 });
  }, true);
  // Deep Hunger (Demon capstone, reworked 2026-07-21): Avenge (3) → add 2 Fodder to your next shop. Was "the
  // leftmost Demon gains Slaughter: add 3 Fodder".
  runeAvenge(3, 'deepHunger', (m) => !!m.deepHunger, (side) => { fodderGrants[side] += 2; }, true);

  // Rune of Packcraft (owner rework 2026-08-04): the BODY YOU SUMMON comes in +6/+6. It used to be an
  // `onSummon` listener that buffed your whole Beast line whenever a Beast was summoned; it is now applied at
  // the summon SITE beside Rune of the Hatchery — see the grant there. Kept as an empty branch-free note so
  // the rune reads in one place: nothing subscribes to the bus for Packcraft any more.
  // ANCIENT OF WAR (proof of concept, owner 2026-09-25): whenever a friendly minion dies (a Rise death included —
  // it is a real death), this side's living GILDED minions gain +a/+h PERMANENTLY — recorded as `permaGain`, the
  // channel settle carries back (the arena's `buffPermanent` contract), so the Shop board keeps it.
  if (playerState.questMods.ancientWar || enemyState.questMods.ancientWar || reserveHas((m) => !!m.ancientWar)) {
    bus.on('onDeath', (payload) => {
      const { minion, side } = payload as { minion: Minion; side: Side };
      const war = modsFor(side).ancientWar;
      if (!war) return;
      const gilded = boards[side].filter((m) => m !== minion && !m.dead && m.health > 0 && m.golden);
      if (gilded.length === 0) return;
      nextStep(); // its own beat, not the death's
      ancientProc(side); // INDY × WAR fires (R-FX-ANCIENT-PROC-01)
      for (const m of gilded) {
        ctx.buffForGood(m, war.attack, war.health, war.label); // booked home under its giver's own name (R-PERMA-LABEL-01)
      }
    });
  }
  // Rune of Inheritance: when your LEFT-MOST living minion dies, your right-most living minion gains its stats. Per side.
  if (playerState.questMods.runeInheritance || enemyState.questMods.runeInheritance || reserveHas((m) => !!m.runeInheritance)) {
    bus.on('onDeath', (payload) => {
      const { minion, side } = payload as { minion: Minion; side: Side };
      if (!modsFor(side).runeInheritance) return;
      const idx = boards[side].indexOf(minion);
      if (idx < 0 || boards[side].slice(0, idx).some((m) => !m.dead && m.health > 0)) return; // not the leftmost
      const right = [...boards[side]].reverse().find((m) => !m.dead && m.health > 0 && m !== minion);
      // The stats land once per copy held (boolean-flag family, owner 2026-08-27).
      const ih = flagCopiesOf(side, 'runeInheritance');
      if (right) { fireTrigger('runeInheritance', side); ctx.buff(right, minion.attack * ih, minion.maxHealth * ih, 'Inheritance'); }
    });
  }
  // Passing Spears: your Spear Wardens gain "Echo: when this dies, give its stats to a friendly minion" — on a
  // Spear Warden's death, hand its full stats (attack + max Health) to your strongest OTHER living minion. Per side.
  if (playerState.questMods.passingSpears || enemyState.questMods.passingSpears || reserveHas((m) => !!m.passingSpears)) {
    bus.on('onDeath', (payload) => {
      const { minion, side } = payload as { minion: Minion; side: Side };
      if (minion.cardId !== 'knit' || !modsFor(side).passingSpears) return;
      let best: Minion | undefined;
      for (const m of boards[side]) {
        if (m === minion || m.dead || m.health <= 0) continue;
        if (!best || m.attack + m.maxHealth > best.attack + best.maxHealth) best = m;
      }
      if (best) { nextStep(); fireTrigger('passingSpears', side); ctx.buff(best, minion.attack, minion.maxHealth, 'Passing Spears'); } // its own beat, not the death's
    });
  }
  // Rune of Salvage: a friendly Mech losing its Ward drops a random Attachment into your hand next shop —
  // Either side (the enemy draws off its side stream and lands on `enemyCarry`).
  // TAG-TEAM: registered per board (`member`); a reserve that steps in registers its own (see `stepIn`).
  const registerSalvage = (sside: Side, member: number): void => {
    if (!modsFor(sside).runeSalvage) return;
    fireTrigger('runeSalvage', sside); // pulse the badge when the Attachment is actually banked
    const magnetics = ctx.poolCards(sside).filter((c) => defIsTribe(c, 'mech') && c.keywords.includes('M')
      && isLegalRandomMinion(c, combatTierCeiling(ctx.tierFor(sside)))); // R-RANDOM-POOL-01
    if (magnetics.length > 0) {
      bus.on('onLoseDivineShield', (payload) => {
        const { minion, side } = payload as { minion: Minion; side: Side };
        if (side !== sside || activeMember[sside] !== member || !isTribeOf(minion, 'mech', cards)) return;
        // One Attachment per copy held (boolean-flag family, owner 2026-08-27). The enemy draws off its side stream.
        const draw = grantRngFor(sside);
        for (let k = 0; k < flagCopiesOf(sside, 'runeSalvage'); k++) ctx.grantToHand(magnetics[draw.int(magnetics.length)]!.id, sside, minion.uid);
      });
    }
  };
  for (const sside of SIDES) registerSalvage(sside, 0);
  // RUNE OF UNBROKEN SCALES (owner 2026-10-21): "The first 2 times your Dragons lose Ward each combat, give it +10/+10
  // and Ward." A SIDE-WIDE budget of 2 per fight across every friendly Dragon (not per body, so a Rise / Rebirth return
  // does not refill it; R-RETURN-RESET-01 covers per-body limits only). Each fire: the +10/+10 (x copies held, a combat
  // buff, R-BUFF-PERM) then the Ward re-forms. The re-formed Ward's `shieldUp` carries the rune's key, so the replay
  // plays Foamguard's three beats (R-DWARF-1021-03): the break, the buff, the Ward coming back.
  const registerUnbrokenScales = (uside: Side, member: number): void => {
    if (!modsFor(uside).runeUnbrokenScales) return;
    let left = UNBROKEN_SCALES_PER_COMBAT;
    bus.on('onLoseDivineShield', (payload) => {
      const { minion, side } = payload as { minion: Minion; side: Side };
      if (side !== uside || activeMember[uside] !== member || left <= 0 || minion.dead || minion.health <= 0 || !isTribeOf(minion, 'dragon', cards)) return;
      left--;
      fireTrigger('runeUnbrokenScales', uside);
      const n = 10 * flagCopiesOf(uside, 'runeUnbrokenScales');
      ctx.buff(minion, n, n, 'Unbroken Scales');
      if (minion.dead || minion.health <= 0 || minion.divineShield) return;
      minion.divineShield = true;
      if (!minion.keywords.includes('DS')) minion.keywords.push('DS');
      emit({ type: 'shieldUp', target: minion.uid, key: UNBROKEN_SCALES_KEY });
    });
  };
  for (const uside of SIDES) registerUnbrokenScales(uside, 0);
  // SHATTERPROOF (Set 2 batch, owner 2026-11-12): "When a minion of yours loses Ward, give it +5/+5 permanently." EVERY
  // Ward loss, no per-combat limit (owner ruling), per copy held. Permanent: booked as `permaGain` (the carry-back the
  // Shop board keeps), unless an Engrave already kept it (R-ENGRAVE-05). A Ward that comes back (Unbroken Scales, a
  // Bastion) and breaks again pays again. Registered per board (`member`), like Unbroken Scales.
  const registerShatterproof = (uside: Side, member: number): void => {
    if (!modsFor(uside).runeShatterproof) return;
    bus.on('onLoseDivineShield', (payload) => {
      const { minion, side } = payload as { minion: Minion; side: Side };
      if (side !== uside || activeMember[uside] !== member || minion.dead || minion.health <= 0) return;
      const k = flagCopiesOf(uside, 'runeShatterproof');
      const a = SET2_BASIC_NEUTRAL.shatterproof.attack * k;
      const h = SET2_BASIC_NEUTRAL.shatterproof.health * k;
      nextStep(); // its own beat, after the break
      fireTrigger('runeShatterproof', uside);
      ctx.buffForGood(minion, a, h, 'Shatterproof'); // booked home under its giver's own name (R-PERMA-LABEL-01)
    });
  };
  for (const uside of SIDES) registerShatterproof(uside, 0);

  // ── SET 2 RUNE BATCH, EPIC NEUTRAL (owner 2026-11-12): the two Ward-loss runes, registered per board like the above. ──
  // BASTION: "The first minion of yours to lose Ward each combat gains Ward." A SIDE-WIDE budget (one per copy held) per
  // fight. The Ward comes back AT ONCE as a normal Ward (owner 2026-11-12), so a later hit pops it again and every
  // Ward-loss trigger (Mirror Sheen, Shatterproof) hears that second loss too. Registered BEFORE Mirror Sheen so the Ward
  // is already back when the reflected damage lands. The keyed `shieldUp` plays as a Ward re-form (clashOrder.ts).
  // MIRROR SHEEN: "When a minion of yours loses Ward, it deals damage equal to its Attack to a random enemy." Every loss,
  // no cap (each loss spends a Ward, so a chain is bounded by the Wards on the table); one hit per copy held, each a
  // fresh seeded pick. The minion is the damage source (kill credit, "a friendly minion dealt damage" watchers).
  const BASTION_KEY = 'rune:runeBastion';
  const registerWardRunes = (wside: Side, member: number): void => {
    // BULWARK LINE, Season 1: "When a minion loses Ward, give another friendly minion Ward. (3 times per turn.)" A random
    // OTHER living friend without a Ward (one per copy held). A use is spent only when a Ward lands. Ward is only ever lost
    // in combat, so the turn's 3 are the fight's 3.
    if (modsFor(wside).runeBulwarkLine && s1Rune(wside, 'runeBulwarkLine')) {
      let left: number = SEASON1_RUNES.bulwarkLinePerTurn;
      bus.on('onLoseDivineShield', (payload) => {
        const { minion, side } = payload as { minion: Minion; side: Side };
        if (side !== wside || activeMember[wside] !== member || left <= 0) return;
        const pool = living(wside).filter((m) => m !== minion && m.health > 0 && !m.divineShield);
        if (pool.length === 0) return;
        left--;
        fireTrigger('runeBulwarkLine', wside);
        for (let k = 0; k < flagCopiesOf(wside, 'runeBulwarkLine') && pool.length > 0; k++) {
          const got = pool.splice(rng.int(pool.length), 1)[0]!;
          got.divineShield = true;
          if (!got.keywords.includes('DS')) got.keywords.push('DS');
          emit({ type: 'shieldUp', target: got.uid });
        }
      });
    }
    if (modsFor(wside).runeBastion && !s1Rune(wside, 'runeBastion')) {
      let left = flagCopiesOf(wside, 'runeBastion');
      bus.on('onLoseDivineShield', (payload) => {
        const { minion, side } = payload as { minion: Minion; side: Side };
        if (side !== wside || activeMember[wside] !== member || left <= 0 || minion.dead || minion.health <= 0 || minion.divineShield) return;
        left--;
        fireTrigger('runeBastion', wside);
        minion.divineShield = true;
        if (!minion.keywords.includes('DS')) minion.keywords.push('DS');
        emit({ type: 'shieldUp', target: minion.uid, key: BASTION_KEY });
      });
    }
    if (modsFor(wside).runeMirrorSheen) {
      bus.on('onLoseDivineShield', (payload) => {
        const { minion, side } = payload as { minion: Minion; side: Side };
        if (side !== wside || activeMember[wside] !== member || minion.dead || minion.health <= 0 || minion.attack <= 0) return;
        const foe: Side = wside === 'player' ? 'enemy' : 'player';
        if (living(foe).length === 0) return;
        fireTrigger('runeMirrorSheen', wside, minion.uid);
        for (let k = 0; k < flagCopiesOf(wside, 'runeMirrorSheen'); k++) {
          const targets = living(foe).filter((t) => t.health > 0);
          if (targets.length === 0 || minion.dead || minion.health <= 0) break;
          const t = targets[rng.int(targets.length)]!;
          const at = events.length;
          ctx.damage(t, minion.attack, false, false, minion);
          tagRuneHit('rune_mirror_sheen', t, at);
        }
      });
    }
  };
  // ARMORED HIDE (Season 1): "When a friendly Beast takes damage, give it +2/+2." Any landed hit on a living Beast (one at 0
  // Health answers only inside a never-lethal self-damage step, R-WOUND-01). This fight only, per copy held.
  bus.on('onDamaged', (payload) => {
    const { minion, side, amount } = payload as { minion: Minion; side: Side; amount?: number };
    if (!modsFor(side).runeArmoredHide || (amount ?? 1) <= 0 || minion.dead || (minion.health <= 0 && !woundActive()) || !isTribeOf(minion, 'beast', cards)) return;
    const k = flagCopiesOf(side, 'runeArmoredHide');
    fireTrigger('runeArmoredHide', side, minion.uid);
    ctx.buff(minion, SEASON1_RUNES.armoredHide.attack * k, SEASON1_RUNES.armoredHide.health * k, 'Armored Hide');
  });
  for (const wside of SIDES) registerWardRunes(wside, 0);
  // Rune of First Claws: at Start of Combat, the left-most + right-most Beasts attack immediately. Per side. It
  // stays at THIS site (after the Avenge / Inheritance / Passing Spears listeners exist, so its kills feed them)
  // and repeats its own Twilight passes here: a "Start of Combat:" rune, so each extra pass re-picks the living
  // Beasts and strikes again (a Beast the first pass lost is simply not there to pick).
  const socFirstClaws = (sides: readonly Side[]): void => {
    for (const fside of sides) {
      if (!modsFor(fside).runeFirstClaws) continue;
      for (let pass = 0; pass <= socTwilightExtraFires(modsFor(fside)); pass++) {
        const beasts = boards[fside].filter((m) => !m.dead && m.health > 0 && m.attack > 0 && isBeast(m));
        const targets = beasts.length <= 2 ? beasts : [beasts[0]!, beasts[beasts.length - 1]!];
        if (targets.length === 0) continue;
        nextStep(); twilightPulse(fside, pass); fireTrigger('runeFirstClaws', fside);
        // One immediate attack each per copy held (boolean-flag family, owner 2026-08-27).
        for (let k = 0; k < flagCopiesOf(fside, 'runeFirstClaws'); k++) {
          for (const m of targets) if (!m.dead && m.health > 0) ctx.attackNow?.(m, false);
          flushImmediateAttacks();
        }
      }
    }
  };
  socFirstClaws(SIDES);

  // --- First attacker: more living minions goes first; tie → seeded (A.3 step 2).
  //     Pre-emptive Assault overrides the whole rule: the side holding it strikes first, period (one fight —
  //     the run loop clears the flag at settle). It is a PER-SIDE option (R-SYMMETRY-01): `playerAttacksFirst`
  //     or `enemyAttacksFirst`. Both at once cancel out and the normal rule decides. No tie roll is consumed on an
  //     override. The seeded tie roll maps "heads" to `firstSide` (the player by default, as always). ---
  const playerCount = living('player').length;
  const enemyCount = living('enemy').length;
  const forcedFirst: Side | undefined = playerAttacksFirst && !enemyAttacksFirst ? 'player'
    : enemyAttacksFirst && !playerAttacksFirst ? 'enemy' : undefined;
  let turn: Side = forcedFirst
    ?? (playerCount > enemyCount
      ? 'player'
      : enemyCount > playerCount
        ? 'enemy'
        : rng.next() < 0.5
          ? firstSide
          : OTHER[firstSide]);

  // --- Attack loop: each side cycles its minions left→right; sides alternate ---
  // Track the next attacker by *identity*, not by an index into the living list: a dead
  // minion stays in the board array but drops out of living(), which re-indexes — indexing
  // into living() would skip the minion to the right of one that just died. Resuming from
  // the last attacker's position in the full board array keeps the order stable across
  // deaths and mid-combat summons.
  const lastAttacker: Record<Side, Minion | null> = sideReset(() => ({ player: null, enemy: null }));
  const nextAttacker = (side: Side): Minion | undefined => {
    const arr = boards[side];
    const last = lastAttacker[side];
    const start = last ? arr.indexOf(last) + 1 : 0;
    for (let k = 0; k < arr.length; k++) {
      const m = arr[(start + k) % arr.length];
      if (m && !m.dead && m.health > 0 && m.attack > 0) {
        lastAttacker[side] = m;
        return m;
      }
    }
    return undefined;
  };
  // A 0-Attack minion can't attack — it's skipped in the rotation (above). If neither side has a
  // minion that can attack, the fight is a stalemate (a draw) rather than spinning the iteration guard.
  const canAttack = (side: Side): boolean => boards[side].some((m) => !m.dead && m.health > 0 && m.attack > 0);
  // Bloodlust: each spell-marked minion takes an immediate out-of-turn attack now, immune to retaliation for
  // that swing ("cannot die from that attack"). Queued like a Whelp strike → drained by flushImmediateAttacks.
  // BOTH sides: a served opponent board captured with a pending Bloodlust must fire it too (fidelity), and
  // flushImmediateAttacks strikes `OTHER[m.side]` — so an enemy Bloodlust correctly swings at the player.
  // First side first (the player by default: unchanged order → determinism preserved).
  const bloodlustFor = (side: Side): void => {
    for (const m of boards[side]) {
      if (!m.bloodlust || m.dead || m.health <= 0 || m.attack <= 0) continue;
      m.attackImmuneLeft = Math.max(m.attackImmuneLeft ?? 0, 1); // no retaliation on the Bloodlust swing
      pendingAttackOnSummon.push({ minion: m });
    }
  };
  for (const side of SIDES) bloodlustFor(side);
  // A board that BEGINS combat with room (fewer than 7) fills its "while you have space" summons NOW, before any
  // attacks — Rune of the Brood / Living Echoes / Decoy Sigil used to wait for the first attack's cascade to free
  // a slot (the only place fillFreeSlots ran), so on an already-short board they fired a beat late, after the
  // opponent had already swung (owner bug 2026-08-11). The bounded per-combat counters (broodSpent/echoesSpent/
  // decoysSpent) keep this from double-firing with the in-loop call below.
  fillFreeSlots();
  settleBetweenAttacks(); // Whelps summoned during Start-of-Combat / Reclaimer / the fills above strike before the rotation begins
  flushAscensions(); // a Start-of-Combat buff/cast can already push Tara/Spirit Pup over the line — transform before round 1
  // Rouge Rogue's escalation is "this combat" BY RULE — it rides `summonBonus` like the permanent improvers
  // (Kennelmaster, Oona, Broodwright) but must NOT persist, or three fights of Imp attacks would compound into
  // a permanent aura the card never printed. Excluded here, at the single point deciding what persists.
  const COMBAT_ONLY_SUMMON_BONUS = new Set(['dm_chancellor']);

  /**
   * THE carry-back surface, computed by ONE code path for either side. The player's half is spread onto the
   * legacy `player*` fields below (byte-identical to what they always were); the enemy's half is reported whole
   * on `enemyCarry`. Anything a side did not earn is `undefined` (or 0 for the always-present counters). Since
   * R-SYMMETRY-01 (2026-10-13) there are no kept asymmetries: both halves are the same live computation.
   */
  const carryBacksFor = (side: Side): CombatCarryBacks => {
    const board = boards[side];
    const foe: Side = side === 'player' ? 'enemy' : 'player';
    // Per-instance state to carry back to the run board: a Kennelmaster whose Avenge improved its summon buff
    // this combat keeps the higher bonus for the run.
    //
    // RISE KEEPS THE BOARD CARD'S STACKS (owner 2026-10-12, R-RISE-06): a body that Rose reports through `riseCarry`,
    // the ORIGINAL copy's fields frozen at its first Rise, never the risen fresh copy's (reset or regrown) values. So
    // every per-instance channel below gives the board card what the original had when it died: its pre-fight stacks
    // plus the growth it earned in this fight before dying. This replaces the 2026-10-08 carry-back of the risen
    // body's reset count (old R-FLORIDA-01). ONE code path for both sides, so `enemyCarry` (lobby snapshots) matches.
    const view = (m: Minion) => riseCarry.get(m.uid) ?? {
      summonBonus: m.summonBonus,
      hpGrantBonus: m.hpGrantBonus,
      spellProgress: m.spellProgress,
      buffCount: buffCounts.get(m.uid) ?? 0,
      permaGain: m.permaGain,
      permaRuby: m.permaRuby,
      permaRows: m.permaRows,
      permaGifts: m.permaGifts,
      engraved: m.keywords.includes('EG') || !!m.auraEngraved,
    };
    const carriers = board.filter((m) => m.sourceUid !== undefined).map((m) => ({ m, v: view(m) }));
    const summonBonus = carriers
      .filter(({ m, v }) => v.summonBonus > 0 && !COMBAT_ONLY_SUMMON_BONUS.has(m.cardId))
      .map(({ m, v }) => ({ sourceUid: m.sourceUid!, bonus: v.summonBonus }));
    // Sergeant: the Deathrattle HP-grant accrual (seeded from the run board + any improvements from Attack
    // gained this combat) carries back so the improvement is permanent — keyed to the originating board card.
    const hpGrantBonus = carriers
      .filter(({ v }) => (v.hpGrantBonus ?? 0) > 0)
      .map(({ m, v }) => ({ sourceUid: m.sourceUid!, bonus: v.hpGrantBonus! }));
    // Archmagus Guel: his on-board spell tally (seeded + this combat's casts) carries back so combat casts count
    // permanently toward his per-instance improvement — keyed to the originating board card.
    const spellProgress = carriers
      .filter(({ v }) => (v.spellProgress ?? 0) > 0)
      .map(({ m, v }) => ({ sourceUid: m.sourceUid!, progress: v.spellProgress! }));
    // Pummel (Han Gover, Goldvein): the LIFETIME damage tally (seeded + this fight's hits) carries back whole per
    // body, so the meter persists shop → combat → shop (carry-over ruling 2026-09-21) and the shop reads
    // `total mod X`. `boards[side]` still holds a body that died this fight, so its hits carry too — the run
    // card outlives the combat death. NOT read through `riseCarry`: R-PUMMEL-01 makes the tally LIFETIME and says a Rise
    // return keeps it (the Rise does not reset it in combat either), so the risen body's hits are the same tally.
    const damageMeters = carriers
      .filter(({ m }) => (m.damageDealt ?? 0) > 0 && damageMeterOf(cards[m.cardId]))
      .map(({ m }) => ({ sourceUid: m.sourceUid!, total: m.damageDealt! }));
    // Tara's stat-grant tally this combat, per board card (for the ascend-at-settle accumulation).
    const ascendCount = carriers
      .filter(({ v }) => v.buffCount > 0)
      .map(({ m, v }) => ({ sourceUid: m.sourceUid!, count: v.buffCount }));
    // QUEST (minion keyword): every body that tracked reports its counter (frozen at its death, so never the
    // returned body's). The run writes it back and pays what is due. `died`: it is no longer live and did not complete, so it
    // died this fight, a Rise included ("survive a turn" reads it, R-MINIONQUEST-SURVIVE-01).
    const minionQuests = minionQuestTracked
      .filter((m) => m.side === side && m.sourceUid !== undefined)
      .map((m) => ({ sourceUid: m.sourceUid!, progress: m.minionQuestProgress ?? 0, ...(minionQuestLive.has(m) || m.minionQuestDone ? {} : { died: true as const }) }));
    // Permanent gains carry back to the run board (only real minions — summoned tokens have no sourceUid
    // and are gone after combat). Two flavors, both recorded as `permaGain`: an Engraved minion keeps the
    // stats it gained this fight (native EG, or EG granted at Start of Combat by Taurus), and Flowing Monk's
    // overflow gift sticks to a non-EG recipient. The `engraved` flag is read off the *combat Minion's* live
    // keywords (so a Taurus-granted EG counts), and only steers the run-board inspect label — never gates the
    // carry-back, which the reducer applies regardless.
    const permaBuffs = carriers
      .filter(({ v }) => v.permaGain && (v.permaGain.attack > 0 || v.permaGain.health > 0))
      .flatMap(({ m, v }) => {
        // Split the permanent gain into its RUBY share and the rest, so each carries its own label. Before this
        // every non-Engraved permaGain was attributed to Flowing Monk, which made a combat Ruby show up on the
        // run board as a Flowing Monk gift (owner report 2026-07-25).
        // R-ENGRAVE-05 (owner ruling 2026-11-03): an Engraved body's kept gains go home AS THEMSELVES, one row per
        // original source label (`permaRows`: Growth stays Growth, a Ruby stays a Ruby). Engraved is never a label of
        // its own. Whatever `permaGain` holds beyond those rows is an explicit permanent gift (a permanent Ruby, Flowing
        // Monk, Kindled Sprite...) and keeps the older split below. Gains are booked before losses so the run card's
        // Attack floor never clips a gain that a later debuff only partly undoes.
        const keptRows = v.permaRows ?? [];
        // SUBJECT 1 (owner ruling 2026-12-21): only what it KEPT by being Engraved comes home (its copies of its neighbours'
        // gains, one row per source). Every other permanent gift aimed at it was gated, so none of it carries.
        if (isSubjectMinion(m)) {
          const home: { sourceUid: string; attack: number; health: number; engraved: boolean; ruby?: boolean; label?: string }[] = keptRows
            .filter((r) => r.attack !== 0 || r.health !== 0)
            .map((r) => ({ sourceUid: m.sourceUid!, attack: r.attack, health: r.health, engraved: true, label: r.label }));
          return home;
        }
        let keptA = 0;
        let keptH = 0;
        for (const r of keptRows) { keptA += r.attack; keptH += r.health; }
        const rubyRes = v.permaRuby ?? { attack: 0, health: 0 };
        const keptRuby = keptRows.find((r) => r.label === 'Ruby');
        const ruby = { attack: rubyRes.attack + (keptRuby?.attack ?? 0), health: rubyRes.health + (keptRuby?.health ?? 0) };
        // R-PERMA-LABEL-01: every other permanent gift goes home under its giver's name, one row per giver.
        const gifts = (v.permaGifts ?? []).filter((r) => r.attack !== 0 || r.health !== 0);
        let restA = v.permaGain!.attack - keptA - rubyRes.attack;
        let restH = v.permaGain!.health - keptH - rubyRes.health;
        for (const r of gifts) { restA -= r.attack; restH -= r.health; }
        const out: { sourceUid: string; attack: number; health: number; engraved: boolean; ruby?: boolean; label?: string }[] = [];
        if (ruby.attack > 0 || ruby.health > 0) {
          out.push({ sourceUid: m.sourceUid!, attack: ruby.attack, health: ruby.health, engraved: false, ruby: true });
        }
        const gainFirst = [...keptRows.filter((r) => r.attack >= 0 && r.health >= 0), ...keptRows.filter((r) => r.attack < 0 || r.health < 0)];
        for (const r of gainFirst) {
          if (r.label === 'Ruby' || (r.attack === 0 && r.health === 0)) continue;
          out.push({ sourceUid: m.sourceUid!, attack: r.attack, health: r.health, engraved: true, label: r.label });
        }
        for (const r of gifts) out.push({ sourceUid: m.sourceUid!, attack: r.attack, health: r.health, engraved: v.engraved, label: r.label });
        if (restA > 0 || restH > 0) out.push({ sourceUid: m.sourceUid!, attack: restA, health: restH, engraved: v.engraved }); // nothing named it: not expected
        return out;
      });
    // ENGRAVED COPY FROM HAND (owner 2026-12-04, R-GRIFF-ENGRAVED-01: Griff is Engraved). A body summoned as a COPY of a
    // hand card (`summonCopyFromHand`) has no run board card to go home to, so the gains its Engraved kept this fight
    // (`permaRows`, one row per original source) carry back to THAT hand card instead, through the hand carry-back
    // (R-HAND-02), each under its own label (R-ENGRAVE-05). Two copies of one card (Griff's Nest) both carry. Only the
    // Engraved-kept rows ride: an explicit permanent gift to a copy stays combat-only, as it always was for a token.
    const engravedHandCopy = board
      .filter((m) => m.fromHandUid !== undefined && m.sourceUid === undefined)
      .flatMap((m) => [...(view(m).permaRows ?? [])]
        .filter((r) => r.attack !== 0 || r.health !== 0)
        .sort((a, b) => Number(a.attack < 0 || a.health < 0) - Number(b.attack < 0 || b.health < 0)) // gains before losses, as on the board
        .map((r) => ({ uid: m.fromHandUid!, attack: r.attack, health: r.health, label: r.label })));
    const handBuffsOut = [...handBuffs[side], ...engravedHandCopy];
    // ENGRAVED KEYWORDS (R-ENGRAVE-03): one last sample (a grant with no event after it), then the primary bodies' gains.
    engraveKwScan?.();
    const permaKeywords = [...engraveKwGained[side]].map(([sourceUid, keywords]) => ({ sourceUid, keywords: [...keywords] }));
    const qt = questTallies[side];
    const qe = questEventsFor[side];
    const tbg = tavernBuyGain[side];
    const nsb = nextShopBuffGain[side];
    const seg = spellEscalationGain[side];
    const rsg = rightmostSlotGain[side];
    const bbg = boardBuffGain[side];
    const alive = board.filter((m) => !m.dead && m.health > 0).map((m) => m.cardId);
    return {
      deathrattles: deathrattlesFired[side],
      rallies: ralliesFired[side] > 0 ? ralliesFired[side] : undefined,
      shoutFires: shoutFires[side] > 0 ? shoutFires[side] : undefined,
      shoutMeters: shoutMeters[side].length > 0 ? shoutMeters[side].map((m) => ({ sourceId: m.sourceId, tick: m.tick })) : undefined,
      impsSummoned: impsSummoned[side] > 0 ? impsSummoned[side] : undefined,
      deaths: deaths[side],
      survivorCardIds: alive.length > 0 ? alive : undefined,
      foeDeaths: deaths[foe],
      firstKill: kills[side].first,
      lastKill: kills[side].last,
      questTally: (qt.attack > 0 || qt.summonCombat > 0 || qt.slaughter > 0 || qt.slaughterKeyword > 0 || Object.keys(qt.statGainByTribe).length > 0) ? qt : undefined,
      questEvents: qe.length > 0 ? qe : undefined,
      beastBuyAtkGain: beastBuyAtkGain[side] > 0 ? beastBuyAtkGain[side] : undefined,
      beastBuyHpGain: beastBuyHpGain[side] > 0 ? beastBuyHpGain[side] : undefined,
      beastScaleProgress: beastScaleFor[side] ? beastScaleProgress[side] : undefined,
      summonBonus,
      hpGrantBonus: hpGrantBonus.length > 0 ? hpGrantBonus : undefined,
      spellProgress: spellProgress.length > 0 ? spellProgress : undefined,
      damageMeters: damageMeters.length > 0 ? damageMeters : undefined,
      ascendCount: ascendCount.length > 0 ? ascendCount : undefined,
      minionQuests: minionQuests.length > 0 ? minionQuests : undefined,
      permaBuffs: permaBuffs.length > 0 ? permaBuffs : undefined,
      permaKeywords: permaKeywords.length > 0 ? permaKeywords : undefined,
      handGrants: handGrants[side].length > 0 ? handGrants[side] : undefined,
      handBuffs: handBuffsOut.length > 0 ? handBuffsOut : undefined,
      rubyGrants: rubyGrants[side].n > 0 ? rubyGrants[side].n : undefined,
      rubyGrantIds: rubyGrantIds[side].length > 0 ? [...rubyGrantIds[side]] : undefined,
      nextTurnSpellCopies: nextTurnSpellCopies[side].n > 0 ? nextTurnSpellCopies[side].n : undefined,
      rubyBonusGain: (rubyBonusGain[side].attack > 0 || rubyBonusGain[side].health > 0) ? { ...rubyBonusGain[side] } : undefined,
      rubyMints: rubyMintCount[side] > 0 ? rubyMintCount[side] : undefined,
      handSummoned: handSummoned[side].length > 0 ? handSummoned[side] : undefined,
      beastExtraGain: (beastExtraGain[side].hunt > 0 || beastExtraGain[side].ritual > 0) ? { ...beastExtraGain[side] } : undefined,
      tavernBuyGain: (tbg.attack > 0 || tbg.health > 0) ? { ...tbg } : undefined,
      tavernBuyGainSources: Object.keys(tavernBuyGainSources[side]).length > 0 ? { ...tavernBuyGainSources[side] } : undefined,
      wildHuntGrown: wildHuntGrown[side] > 0 ? wildHuntGrown[side] : undefined,
      spellPower: spellPowerGain[side].attack !== 0 || spellPowerGain[side].health !== 0 ? spellPowerGain[side] : undefined,
      cardBuffs: cardBuffGains[side].length > 0 ? cardBuffGains[side] : undefined,
      fodderGrants: fodderGrants[side] > 0 ? fodderGrants[side] : undefined,
      fodderSchedule: fodderSchedule[side].some((n) => n > 0) ? fodderSchedule[side] : undefined,
      deferredBattlecries: deferredBattlecries[side].length > 0 ? deferredBattlecries[side] : undefined,
      shoutCarry: Object.keys(shoutCarry[side]).length > 0 || duosMeters[side].length > 0
        ? { ...shoutCarry[side], ...(duosMeters[side].length > 0 ? { duosMeters: duosMeters[side].map((m) => ({ sourceId: m.sourceId, tick: m.tick, paid: m.paid })) } : {}) }
        : undefined,
      maxGoldGain: maxGoldGain[side] > 0 ? maxGoldGain[side] : undefined,
      bonusGold: bonusGoldGain[side] > 0 ? bonusGoldGain[side] : undefined,
      freeRolls: freeRollGrants[side] > 0 ? freeRollGrants[side] : undefined,
      guaranteedAttachments: attachmentShopGrants[side] > 0 ? attachmentShopGrants[side] : undefined,
      spellsCast: combatSpells[side] > 0 ? combatSpells[side] : undefined,
      spellEscalationGain: (seg.attack > 0 || seg.health > 0) ? { ...seg } : undefined,
      discoverCasts: discoverCasts[side].length > 0 ? discoverCasts[side] : undefined,
      nextShopBuff: (nsb.attack > 0 || nsb.health > 0) ? { ...nsb } : undefined,
      undeadBuyAtkGain: undeadBuyAtkGain[side] > 0 ? undeadBuyAtkGain[side] : undefined,
      slaughterCopy: slaughterCopyId[side],
      undeadAuraGain: undeadAuraGain[side].attack > 0 || undeadAuraGain[side].health > 0 ? undeadAuraGain[side] : undefined,
      starformGain: starformGain[side].length > 0 ? starformGain[side] : undefined,
      impBuffGain: impBuffGain[side].attack > 0 || impBuffGain[side].health > 0 ? impBuffGain[side] : undefined,
      // Cindara: only the GROWTH, not the level — settle adds it to the run's banked total, so a re-simulated
      // combat cannot double-count the improvement it started with.
      hoardGain: hoardLevel[side].attack > hoardStart[side].attack
        ? { attack: hoardLevel[side].attack - hoardStart[side].attack, health: hoardLevel[side].health - hoardStart[side].health }
        : undefined,
      rightmostSlotBuff: rsg.attack > 0 || rsg.health > 0 ? { ...rsg } : undefined,
      beastialSwarmLevel: beastialLevel[side] > beastialStart[side] ? beastialLevel[side] : undefined,
      // Packcraft: the grown level, only when a summon actually grew it (an unchanged level carries nothing, so a
      // re-simulated fight cannot re-persist what it started with).
      packcraftLevel: packcraftLevel[side].attack > packcraftStart[side].attack ? { ...packcraftLevel[side] } : undefined,
      boardBuffGain: bbg.attack > 0 || bbg.health > 0 ? { ...bbg } : undefined,
      magneticBuffGain: magneticBuffGain[side].attack > 0 || magneticBuffGain[side].health > 0 ? magneticBuffGain[side] : undefined,
      fodderBuffGain: fodderBuffGain[side].attack > 0 || fodderBuffGain[side].health > 0 ? fodderBuffGain[side] : undefined,
      wardBreaks: wardBreakLog[side].length > 0 ? [...wardBreakLog[side]] : undefined,
      wardWindow: modsFor(side).ancientWardCopy ? [...wardWindow[side]] : undefined,
      rises: modsFor(side).ancientCountRises ? riseLog[side] : undefined,
      summonsMade: modsFor(side).ancientCountSummons ? summonLog[side] : undefined,
      ancientPummelDealt: modsFor(side).ancientPummel || modsFor(side).ancientPummelCopy || modsFor(side).ancientPummelCharge || modsFor(side).ancientFlash?.pummel ? ancientPummelDealt[side] : undefined,
      ancientSpellImproved: modsFor(side).ancientAvengeSpells ? { ...ancientSpellImproved[side] } : undefined,
      ancientClearanceStacks: modsFor(side).ancientClearanceStacks ? clearanceStacksGained[side] : undefined,
      ancientMaxGoldFires: modsFor(side).ancientMaxGoldAvenge ? maxGoldAvengeFires[side] : undefined,
      ancientGraves: modsFor(side).ancientGraves
        ? ancientGraveLog.map((g): AncientGrave => ({ cardId: g.cardId, own: g.side === side, attack: g.attack, health: g.health, keywords: [...g.keywords] }))
        : undefined,
      ancientAttackGoldTick: modsFor(side).ancientAttackGold ? (modsFor(side).ancientAttackGold!.tick + ancientAttackCount[side]) % Math.max(1, modsFor(side).ancientAttackGold!.every) : undefined,
      ancientGildKept: gildKeptLog[side].length > 0 ? [...gildKeptLog[side]] : undefined,
    };
  };
  // ── THE END-OF-FIGHT PER-SIDE CLAIMS, as functions: the fight's end runs them for both sides (in the order they always
  // ran), and a TAG-TEAM step-in runs them for the board that just fell (its fight is over), before its carry-backs.
  // ANCIENT OF DEATH × Re-Pete: the last friendly death comes home as a plain copy (live `toHand`).
  const finishLastDeathCopy = (side: Side): void => {
    // ANCIENT OF TIME × Underdweller: "After combat: get a plain copy of the first enemy minion that died."
    const ff = firstFoeDeath[side];
    if (modsFor(side).ancientFirstFoeDeathCopy && ff) {
      firstFoeDeath[side] = undefined; // once (a tag-team step-in already claimed it)
      nextStep();
      ancientProc(side); // UNDERDWELLER × TIME fires (R-FX-ANCIENT-PROC-01)
      ctx.grantToHand(ff.cardId, side, ff.uid);
    }
    const ld = modsFor(side).ancientLastDeathCopy;
    const last = lastFriendlyDeath[side];
    if (!ld || !last) return;
    nextStep();
    ancientProc(side); // RE-PETE × DEATH fires (R-FX-ANCIENT-PROC-01)
    ctx.grantToHand(last.cardId, side, last.uid);
  };
  // Rune of Reinvestment: pays ONCE when the fight settles, scaled by how many bodies you put on the board.
  // Paid here rather than per summon so the Shop sees a single combined buff instead of a drip. Both sides
  // bank it; only the player's payout pulses the badge (the enemy half is a silent carry-back).
  // (The badge pulses per SUMMON at the summon chokepoint since 2026-09-23 — "When you summon a minion in
  // combat…" — so nothing fires here; this is the silent settle payout.)
  const finishReinvestment = (side: Side): void => {
    const reinvest = modsFor(side).runeReinvestment;
    if (reinvest && summonCount[side] > 0) {
      const a = reinvest.attack * summonCount[side];
      const h = reinvest.health * summonCount[side];
      tavernBuyGain[side].attack += a;
      tavernBuyGain[side].health += h;
      creditTavern(side, 'Reinvestment', a, h);
    }
  };
  // Flash's LAST claim: only knowable now the fight is over. Granted here rather than at settle so it still
  // rides `playerHandGrants` and flies to hand in the replay, exactly like the `first` branch does live.
  // The enemy's claim is a silent carry-back (its `grantToHand` records without emitting).
  const finishFlashLast = (side: Side): void => {
    const last = kills[side].last;
    const lastBody = lastKillBody[side];
    if (flashPickFor[side] === 'last' && !flashDone[side] && last && lastBody) {
      const lastDef = cards[last];
      if (lastDef && !lastDef.spell && !lastDef.ruby) {
        flashDone[side] = true;
        const holder = boards[side].find((m) => !m.dead)?.uid;
        for (let i = 0; i < flashCopiesFor[side]; i++) flashToHand(side, lastBody, holder, true);
      }
    }
  };

  // ── TAG-TEAM STEP-IN (Versus Duos, owner 2026-10-25, R-DUOS-TAGTEAM-01) ─────────────────────────────────────────
  // "when it is wiped, your teammate's board steps in against whatever survived on the other side." Owner rulings
  // (2026-10-25): the second board's Start of Combat, hero effects and rune/quest mods fire on step-in; the turn order
  // carries on and the incoming board starts from its left-most. Runs only from the loop head (a settled moment), only
  // with a reserve, so an ordinary fight never reaches it.
  const memberCarries: Partial<Record<Side, CombatCarryBacks[]>> = {};
  /** The foe's death count when each side's reserve stepped in: the reserve's `foeDeaths` counts only its own kills. */
  const foeDeathsAtTag: Record<Side, number> = { player: 0, enemy: 0 };
  const stepIn = (s: Side): void => {
    const res = reserveOf[s]!;
    reserveOf[s] = undefined; // spent: a side steps in once
    // The reserve's board with its next-combat banks applied (pure: Open the Gates can fill an empty board). Nothing
    // to bring = no step-in: the side is simply out of boards.
    const other = OTHER[s];
    const sideBoards = { [s]: res.board, [other]: [] } as unknown as Record<Side, BoardMinion[]>;
    const sideMods = { [s]: res.state.questMods ?? {}, [other]: {} } as unknown as Record<Side, QuestCombatMods>;
    const imps = { [s]: { attack: res.state.impAtk, health: res.state.impHp }, [other]: { attack: 0, health: 0 } } as unknown as Record<Side, { attack: number; health: number }>;
    sideBoards[s] = megamimicBoard(sideBoards[s], lockedFirst[s], rng, cards); // Megamimic: the teammate's locked board
    const open = applyBankedOpeners(sideBoards, sideMods, imps, cards);
    if (open.boards[s].length === 0) return;
    const fallen = activeMember[s];
    // 1. The fallen board's fight is over: its end-of-fight claims, then its carry-backs, frozen now.
    finishLastDeathCopy(s);
    finishReinvestment(s);
    finishFlashLast(s);
    (memberCarries[s] ??= []).push(carryBacksFor(s));
    nextStep();
    emit({ type: 'boardFallen', side: s, member: fallen });
    // 2. The side's run context becomes the reserve's (a per-fight copy, as the opening does for both sides).
    const st: CombatSideState = { ...res.state, questMods: { ...res.state.questMods }, handMinions: cloneHand(res.state) };
    // The first board's team-tally deaths (Salandaman): the reserve's run context carries them from here on, so a body
    // built from base (a summon, a Rise) inherits them through `applyAuras`, like any prior per-card enchant.
    const mateGains = mateCardGains[s];
    mateCardGains[s] = {};
    if (Object.keys(mateGains).length > 0) {
      const cb: Record<string, { attack: number; health: number }> = { ...(st.cardBuffs ?? {}) };
      for (const [id, g] of Object.entries(mateGains)) {
        const cur = cb[id];
        cb[id] = { attack: (cur?.attack ?? 0) + g.attack, health: (cur?.health ?? 0) + g.health };
      }
      st.cardBuffs = cb;
    }
    if (s === 'player') playerState = st; else enemyState = st;
    activeMember[s] = fallen + 1;
    foeDeathsAtTag[s] = deaths[OTHER[s]];
    // 3. Every per-side value from scratch, read from the reserve's context.
    for (const reset of sideResetters) reset(s);
    startCount[s] = res.board.length;
    spellPowerOf[s] = { attack: st.spellPowerAtk, health: st.spellPowerHp };
    const legacy = ctx as { spellPower: { attack: number; health: number }; enemySpellPower: { attack: number; health: number }; spellsThisTurn: number; beastsPlayedThisTurn: number; spiritsPlayedThisTurn: number };
    if (s === 'player') {
      legacy.spellPower = spellPowerOf.player;
      legacy.spellsThisTurn = st.spellsThisTurn;
      legacy.beastsPlayedThisTurn = st.beastsPlayed;
      legacy.spiritsPlayedThisTurn = st.spiritsPlayed;
    } else legacy.enemySpellPower = spellPowerOf.enemy;
    handRoomAtStart[s] = Math.max(0, st.handRoom ?? 10 - (st.handMinions?.length ?? 0) - (st.handSpellIds?.length ?? 0));
    for (const key of [...handSummonedUids]) if (key.startsWith(`${s}:`)) handSummonedUids.delete(key);
    for (const key of [...handCopiedUids]) if (key.startsWith(`${s}:`)) handCopiedUids.delete(key);
    for (const key of [...handDeathSummons.keys()]) if (key.startsWith(`${s}:`)) handDeathSummons.delete(key);
    for (let i = tribeAuras.length - 1; i >= 0; i--) if (tribeAuras[i]!.side === s) tribeAuras.splice(i, 1);
    for (let i = spaceQueue.length - 1; i >= 0; i--) if (spaceQueue[i]!.side === s) spaceQueue.splice(i, 1);
    // 4. The board: the reserve's next-combat banks, then its bodies, as the opening builds a board.
    boards[s].length = 0;
    for (const b of open.boards[s]) boards[s].push(instantiate(b, s, cards, mkUid));
    for (const m of boards[s]) applyAuras(m, false);
    // Its run-board bodies already wear its OWN prior enchant; the first board's team-tally deaths go on top.
    for (const m of boards[s]) {
      const g = mateGains[m.cardId];
      if (!g) continue;
      if (g.attack > 0) m.attack += g.attack;
      if (g.health > 0) { m.health += g.health; m.maxHealth += g.health; }
    }
    syncUnityCombat(s, true);
    for (const m of boards[s]) if (m.sourceUid !== undefined) engraveKwStart[s].set(m.sourceUid, new Set(m.keywords));
    if (engraveKwStart[s].size > 0) {
      for (const b of res.board) {
        if (b.sourceUid === undefined) continue;
        const temp = b.tempKeywords;
        const own = b.keywords ?? cards[b.cardId]?.keywords ?? [];
        engraveKwPerm[s].set(b.sourceUid, new Set(temp?.length ? own.filter((k) => !temp.includes(k)) : own));
      }
      engraveKwScan = scanEngravedKeywords;
    }
    const undying = modsFor(s).ancientUndying;
    if (undying) {
      for (const m of boards[s]) {
        if (!m.sourceUid || !undying.uids.includes(m.sourceUid)) continue;
        undyingUids.add(m.uid);
        if (undying.war && m.rebornAvailable) riseTint.set(m.uid, 'red');
        else if (undying.regainRise && m.rebornAvailable) riseTint.set(m.uid, 'blue');
      }
    }
    for (const m of boards[s]) registerEffects(m);
    // 5. The step-in beat: the board as it enters (rewound to before its next-combat banks), then those banks' casts.
    const snap = { [s]: boards[s].map(snapshot), [other]: [] } as unknown as Record<Side, MinionSnapshot[]>;
    const opening = openingEvents(snap, open.records, sideMods, sideBoards, { player: false, enemy: false }, [s]);
    forkBankedCasts(opening);
    nextStep();
    emit({ type: 'tagIn', side: s, member: activeMember[s], minions: snap[s] });
    for (const e of opening) emit(e);
    // 6. Its Start of Combat, against the survivors (the same passes, in the same order, as the opening).
    socReclaim([s]);
    socCasket([s]);
    socRunLevel([s]);
    socMinions([s]);
    socRunes([s]);
    registerSalvage(s, activeMember[s]);
    registerUnbrokenScales(s, activeMember[s]);
    registerShatterproof(s, activeMember[s]); // Shatterproof (Set 2 batch): the stepped-in board hears its Ward losses
    registerWardRunes(s, activeMember[s]);
    socFirstClaws([s]);
    bloodlustFor(s);
    fillFreeSlots();
    settleBetweenAttacks();
    flushAscensions();
  };
  let guard = 0;
  // A tag-team fight can hold two boards a side, so it gets twice the attack budget (unchanged otherwise).
  const iterationGuard = hasReserve ? ITERATION_GUARD * 2 : ITERATION_GUARD;
  for (;;) {
    // TAG-TEAM: a wiped side whose reserve is still waiting steps in here, at a settled moment (the first side first).
    if (hasReserve) for (const s of SIDES) if (reserveOf[s] && countLiving(s) === 0) stepIn(s);
    if (!(countLiving('player') > 0 && countLiving('enemy') > 0 && guard++ < iterationGuard)) break;
    const defenderSide = OTHER[turn];
    const attacker = nextAttacker(turn);
    if (!attacker) {
      if (!canAttack(defenderSide)) break; // neither side can attack → end the fight
      turn = defenderSide;
      continue;
    }
    const risesBefore = risesOf(attacker);
    const rebirthBefore = attacker.keywords.includes('RB');
    // What stood to the attacker's LEFT before the swing (dead bodies stay in the board array, so this
    // reference stays put whatever the swing does). Read by the return rewind below.
    const leftBeforeSwing: Minion | null = boards[turn][boards[turn].indexOf(attacker) - 1] ?? null;
    resolveAttack(attacker, defenderSide, 0);
    // Reborn-on-attack: a minion that died to retaliation and Reborned keeps its place — it's next to
    // attack again for its side rather than going to the back.
    // A REBIRTH return gets the same rewind (owner 2026-09-16: "it acts like rise, so copy that" — pinned by
    // the Rise/Rebirth parity test in `rebirth.test.ts`): `RB` was on the body before the swing and is spent
    // by the return, so a body standing without it came back this swing.
    // ECHO TOKENS IN ITS SLOT GO FIRST (owner 2026-10-23, R-ORD-RISE-ECHO-01): "the dawnclaw would attack next,
    // then the bullseye etc." Its Echo lands its bodies in the slot and the body returns to their RIGHT, so the
    // pointer rewinds to whatever was LEFT of the attacker before the swing: the slot's new occupants attack next
    // in normal left-to-right order (each token, as it would without Rise), then the returned body, then the rest.
    // With no Echo summon in the slot this is the old rewind exactly (the body is next again).
    if ((risesOf(attacker) !== risesBefore && !attacker.dead && attacker.health > 0)
      || (rebirthBefore && !attacker.keywords.includes('RB') && !attacker.dead && attacker.health > 0)) {
      lastAttacker[turn] = leftBeforeSwing;
    }
    // Whelps summoned by this attack's death cascade strike immediately, out of turn order; freed slots are
    // reclaimed / refilled, and anything THAT summons to attack immediately strikes too — all before the next
    // normal attacker is chosen. See `settleBetweenAttacks`.
    settleBetweenAttacks();
    flushAscensions(); // a Tara/Spirit Pup that crossed its threshold this attack transforms now (between actions)
    turn = defenderSide;
  }

  // ANCIENT OF DEATH × Re-Pete: the fight is over; the last friendly death comes home as a plain copy (live `toHand`).
  for (const side of SIDES) finishLastDeathCopy(side);

  // TAG-TEAM FLY-IN (owner ruling 2026-11-02, R-DUOS-FLYIN-01): "the team flies in and fills the 7 slots from left to
  // right. if there's no room, there's no fly in. flying in after combat does NOT trigger start of combats or anything,
  // but it DOES deal more dmg to opponents as the filled in slots tally up for damage". The WINNING side's teammate
  // board that never fought (its reserve still waiting: the first board won) flies in after the last kill: its bodies,
  // left to right, fill the empty slots up to 7. They are instantiated only for their identity and stats (no effect
  // registration, no auras, no Start of Combat, no summon triggers) and are NOT on the fighting board, so no carry-back
  // (survivors, tallies) ever counts them; they only join the survivors the damage below sums. A side whose first
  // board fell and whose reserve won flies nothing in (both boards fought). A draw flies nothing in.
  const flownIn: Record<Side, Minion[]> = { player: [], enemy: [] };
  if (hasReserve) {
    for (const s of SIDES) {
      const res = reserveOf[s];
      if (!res || activeMember[s] !== 0 || res.board.length === 0) continue;
      const standing = countLiving(s);
      if (standing === 0 || countLiving(OTHER[s]) > 0) continue; // only the winner
      const room = 7 - standing;
      if (room <= 0) continue; // a full board: no fly-in
      flownIn[s] = res.board.slice(0, room).map((b) => instantiate(structuredClone(b), s, cards, mkUid));
      nextStep();
      emit({ type: 'flyIn', side: s, member: 1, index: standing, minions: flownIn[s].map(snapshot) });
    }
  }

  // --- Outcome (A.3 step 8) ---
  const survivorsP = flownIn.player.length ? [...living('player'), ...flownIn.player] : living('player');
  const survivorsE = flownIn.enemy.length ? [...living('enemy'), ...flownIn.enemy] : living('enemy');
  const result: CombatOutcome =
    survivorsP.length > 0 && survivorsE.length > 0
      ? 'draw' // iteration guard reached with both sides alive
      : survivorsE.length === 0 && survivorsP.length > 0
        ? 'win'
        : survivorsP.length === 0 && survivorsE.length === 0
          ? 'draw'
          : 'lose';

  // Player damage on loss (A.3 step 9) — Battlegrounds-style: the opponent's tavern tier + the SUM of the
  // tiers of their minions still standing (a tier-4 board surviving with a T4 + T3 → 4 + 4 + 3 = 11). The
  // run loop caps this per round. `enemyTier` is the served board's tavern tier (or the player's tier for
  // the procedural fallback); a token / unknown survivor counts as tier 1.
  const playerDamage =
    result === 'lose'
      ? enemyState.tier + survivorsE.reduce((sum, m) => sum + (cards[m.cardId]?.tier ?? 1), 0)
      : 0;
  // The SAME numbers, itemized, so the defeat animation can tally the real contributions instead of
  // recomputing them from its own inputs. It used to derive the counter from `nextOpponent()?.tier` and the
  // replay's final frame — two sources that can disagree with what the fight actually used (a procedural
  // fallback, a snapshot without a tier, a body still shown mid-death), and any disagreement read as the
  // counter saying one number while Resolve dropped by another (owner report 2026-08-08). Sums to
  // `playerDamage` by construction; the run loop's round cap is applied on top, by the caller.
  const damageBreakdown =
    result === 'lose'
      ? { oppTier: enemyState.tier, survivorTiers: survivorsE.map((m) => cards[m.cardId]?.tier ?? 1), survivorUids: survivorsE.map((m) => m.uid) }
      : undefined;
  // The MIRROR: what the enemy side would take, by the identical formula. A single-run fight never needed it
  // (only the player has a Resolve pool), but a lobby round has two sides that both take damage from ONE
  // authoritative combat — resolving the same fight twice with the sides swapped can disagree, so the number
  // has to come out of this call. Deliberately just the mirror: no per-side carry-backs, because a lobby seat
  // backed by a RECORDED run does not progress — its next board is already on disk.
  const enemyDamage =
    result === 'win'
      ? playerState.tier + survivorsP.reduce((sum, m) => sum + (cards[m.cardId]?.tier ?? 1), 0)
      : 0;
  // ...itemized the same way (the hero damage formation shows these, owner ask 2026-09-28). Sums to `enemyDamage`.
  const enemyDamageBreakdown =
    result === 'win'
      ? { oppTier: playerState.tier, survivorTiers: survivorsP.map((m) => cards[m.cardId]?.tier ?? 1), survivorUids: survivorsP.map((m) => m.uid) }
      : undefined;

  // Rune of Reinvestment: pays ONCE when the fight settles (see `finishReinvestment`).
  for (const side of SIDES) finishReinvestment(side);
  // Flash's LAST claim (see `finishFlashLast`).
  for (const side of SIDES) finishFlashLast(side);
  // ANCIENT OF FORTUNE × Flash (ancient pass 2, owner 2026-11-16): "The minion you get from First or Last is Gilded if you
  // lose the combat." Only now is the outcome known: a side that LOST (never a draw) has its claimed copies gilded as they
  // land (`ShoutCarry.handGilds`, the Braum channel), and the combat hand entry shows it the same way.
  for (const side of SIDES) {
    const lost = side === 'player' ? result === 'lose' : result === 'win';
    if (!lost || !modsFor(side).ancientFlash?.gildOnLoss) continue;
    for (const idx of flashClaimIdx[side]) {
      (shoutCarry[side].handGilds ??= []).push(idx);
      const e = grantedEntry(side, idx);
      const def = e ? cards[e.cardId] : undefined;
      if (e && def && !e.golden && canBeGilded(def)) { const own = gildEnchantGain(def, stateOf(side).cardBuffs?.[def.id]); e.attack += def.attack + own.attack; e.health += def.health + own.health; e.golden = true; }
    }
  }

  const pc = carryBacksFor('player');

  // THE START OF COMBAT CAST BEATS (owner ask 2026-10-07): rewind the starting snapshots to the board before each
  // banked next-combat spell and open the log with its cast + effect. Presentation only — the fight above already
  // resolved from the banked board — and unshifted at the very end, exactly where `enterCombat` used to put
  // Fleeting Vigor's surge, so no event the fight emitted moves relative to another.
  if (probeArmed) probe!(events.length, boards); // the resting end state
  const opening = openingEvents(
    initial,
    opened.records,
    armedMods,
    inputBoards,
    { player: playerAttacksFirst && !enemyAttacksFirst, enemy: enemyAttacksFirst && !playerAttacksFirst },
    SIDES,
  );
  forkBankedCasts(opening);
  if (opening.length) events.unshift(...opening);

  /** TAG-TEAM: per side that HAD a reserve, every member's carry-backs in order (the fallen board's, frozen when it
   *  fell, then the board that ended the fight; a reserve that never stepped in has none), and where each `tagIn` sits
   *  in the final log. A member after a step-in counts only its own kills (`foeDeaths`). */
  function tagTeamResult(playerFinal: CombatCarryBacks): CombatTagTeam {
    const members: CombatTagTeam['members'] = {};
    const tagInAt: CombatTagTeam['tagInAt'] = {};
    for (const s of ['player', 'enemy'] as const) {
      if (!config.reserve?.[s]) continue;
      const fin = s === 'player' ? playerFinal : carryBacksFor('enemy');
      members[s] = [...(memberCarries[s] ?? []), activeMember[s] > 0 ? { ...fin, foeDeaths: fin.foeDeaths - foeDeathsAtTag[s] } : fin];
    }
    events.forEach((e, i) => { if (e.type === 'tagIn') tagInAt[e.side] = i; });
    return { members, tagInAt };
  }

  return {
    events,
    result,
    playerDamage,
    ...(damageBreakdown ? { damageBreakdown } : {}),
    ...(enemyDamageBreakdown ? { enemyDamageBreakdown } : {}),
    enemyDamage,
    playerDeathrattles: pc.deathrattles,
    playerRallies: pc.rallies,
    playerShoutFires: pc.shoutFires,
    playerShoutMeters: pc.shoutMeters,
    playerImpsSummoned: pc.impsSummoned,
    playerDeaths: pc.deaths,
    playerSurvivorCardIds: pc.survivorCardIds,
    enemyDeaths,
    playerFirstKill: pc.firstKill,
    playerLastKill: pc.lastKill,
    playerQuestTally: pc.questTally,
    playerQuestEvents: pc.questEvents,
    playerBeastBuyAtkGain: pc.beastBuyAtkGain,
    playerBeastBuyHpGain: pc.beastBuyHpGain,
    playerBeastScaleProgress: pc.beastScaleProgress,
    initial,
    playerSummonBonus: pc.summonBonus,
    playerHpGrantBonus: pc.hpGrantBonus,
    playerSpellProgress: pc.spellProgress,
    playerDamageMeters: pc.damageMeters,
    playerAscendCount: pc.ascendCount,
    playerMinionQuests: pc.minionQuests,
    playerPermaBuffs: pc.permaBuffs,
    playerPermaKeywords: pc.permaKeywords,
    playerHandGrants: pc.handGrants,
    playerHandBuffs: pc.handBuffs,
    playerRubyGrants: pc.rubyGrants,
    playerRubyGrantIds: pc.rubyGrantIds,
    playerNextTurnSpellCopies: pc.nextTurnSpellCopies,
    playerRubyBonusGain: pc.rubyBonusGain,
    playerRubyMints: pc.rubyMints,
    playerHandSummoned: pc.handSummoned,
    playerBeastExtraGain: pc.beastExtraGain,
    playerTavernBuyGain: pc.tavernBuyGain,
    playerTavernBuyGainSources: pc.tavernBuyGainSources,
    playerWildHuntGrown: pc.wildHuntGrown,
    playerSpellPower: pc.spellPower,
    playerCardBuffs: pc.cardBuffs,
    playerFodderGrants: pc.fodderGrants,
    playerFodderSchedule: pc.fodderSchedule,
    playerDeferredBattlecries: pc.deferredBattlecries,
    playerShoutCarry: pc.shoutCarry,
    playerMaxGoldGain: pc.maxGoldGain,
    playerBonusGold: pc.bonusGold,
    playerFreeRolls: pc.freeRolls,
    playerGuaranteedAttachments: pc.guaranteedAttachments,
    playerSpellsCast: pc.spellsCast,
    playerSpellEscalationGain: pc.spellEscalationGain,
    playerDiscoverCasts: pc.discoverCasts,
    playerNextShopBuff: pc.nextShopBuff,
    playerUndeadBuyAtkGain: pc.undeadBuyAtkGain,
    playerSlaughterCopy: pc.slaughterCopy,
    playerUndeadAuraGain: pc.undeadAuraGain,
    playerStarformGain: pc.starformGain,
    playerImpBuffGain: pc.impBuffGain,
    playerHoardGain: pc.hoardGain,
    playerRightmostSlotBuff: pc.rightmostSlotBuff,
    playerBeastialSwarmLevel: pc.beastialSwarmLevel,
    playerPackcraftLevel: pc.packcraftLevel,
    playerBoardBuffGain: pc.boardBuffGain,
    playerMagneticBuffGain: pc.magneticBuffGain,
    playerFodderBuffGain: pc.fodderBuffGain,
    ...(pc.wardBreaks ? { playerWardBreaks: pc.wardBreaks } : {}),
    ...(pc.wardWindow ? { playerWardWindow: pc.wardWindow } : {}),
    ...(pc.rises !== undefined ? { playerRises: pc.rises } : {}),
    ...(pc.summonsMade !== undefined ? { playerSummonsMade: pc.summonsMade } : {}),
    ...(pc.ancientPummelDealt !== undefined ? { playerAncientPummelDealt: pc.ancientPummelDealt } : {}),
    ...(pc.ancientSpellImproved !== undefined ? { playerAncientSpellImproved: pc.ancientSpellImproved } : {}),
    ...(pc.ancientClearanceStacks !== undefined ? { playerAncientClearanceStacks: pc.ancientClearanceStacks } : {}),
    ...(pc.ancientMaxGoldFires !== undefined ? { playerAncientMaxGoldFires: pc.ancientMaxGoldFires } : {}),
    ...(pc.ancientGraves !== undefined ? { playerAncientGraves: pc.ancientGraves } : {}),
    ...(pc.ancientAttackGoldTick !== undefined ? { playerAncientAttackGoldTick: pc.ancientAttackGoldTick } : {}),
    ...(pc.ancientGildKept ? { playerAncientGildKept: pc.ancientGildKept } : {}),
    // Enemy run-level scalers so the UI can render an enemy Grim/Taragosa/Pack Leader/Runescale at the
    // OPPONENT's value. Present only when the enemy actually had a nonzero scaler (else the card's base text
    // is already accurate → the UI's player-side fallback is fine).
    enemyScalers: enemyScalersOf(enemyState),
    // The ENEMY side's carry-backs — the same computation, mirrored (balance bot self-play, 2026-09-15). The
    // shipped run loop never reads it; a lobby seat that fought as `enemy` settles from it.
    enemyCarry: carryBacksFor('enemy'),
    ...(hasReserve ? { tagTeam: tagTeamResult(pc) } : {}),
  };
}
